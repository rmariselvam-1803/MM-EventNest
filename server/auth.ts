import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export const SESSION_COOKIE_NAME = 'mm_admin_sid';
export const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const MAX_LOGIN_ATTEMPTS = 5;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

export interface AdminSession {
  id: string;
  username: string;
  createdAt: number;
  expiresAt: number;
  lastSeenAt: number;
}

export interface AdminAuthRequest extends Request {
  adminSession?: AdminSession;
}

export interface AdminAuthConfig {
  username: string;
  passwordHash: string;
  sessionSecret: string;
  isConfigured: boolean;
}

interface RateLimitEntry {
  failures: number;
  windowStart: number;
}

const DUMMY_PASSWORD_HASH = hashPassword(crypto.randomBytes(24).toString('hex'));

export function hashPassword(password: string, saltHex?: string): string {
  const salt = saltHex ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) {
    return false;
  }
  try {
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    if (expectedBuf.length === 0 || expectedBuf.length !== derivedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(expectedBuf, derivedBuf);
  } catch {
    return false;
  }
}

export function constantTimeEqualString(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export function loadAdminAuthConfig(env: NodeJS.ProcessEnv = process.env): AdminAuthConfig {
  const username = (env.ADMIN_USERNAME ?? '').trim();
  const envHash = (env.ADMIN_PASSWORD_HASH ?? '').trim();
  const envPlain = env.ADMIN_PASSWORD ?? '';

  let passwordHash = '';
  if (envHash.startsWith('scrypt$') && envHash.split('$').length === 3) {
    passwordHash = envHash;
  } else if (envPlain.length > 0) {
    passwordHash = hashPassword(envPlain);
  }

  const rawSecret = (env.ADMIN_SESSION_SECRET ?? '').trim();
  const sessionSecret =
    rawSecret.length >= 16 ? rawSecret : crypto.randomBytes(32).toString('hex');

  return {
    username,
    passwordHash,
    sessionSecret,
    isConfigured: Boolean(username && passwordHash),
  };
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;

  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx <= 0) continue;
    const name = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    try {
      cookies[name] = decodeURIComponent(val);
    } catch {
      cookies[name] = val;
    }
  }
  return cookies;
}

export function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string') {
    return proto.split(',')[0].trim().toLowerCase() === 'https';
  }
  return false;
}

export class AdminAuthManager {
  private readonly sessions = new Map<string, AdminSession>();
  private readonly loginFailures = new Map<string, RateLimitEntry>();
  private readonly config: AdminAuthConfig;

  constructor(config?: AdminAuthConfig) {
    this.config = config ?? loadAdminAuthConfig();
  }

  get isConfigured(): boolean {
    return this.config.isConfigured;
  }

  private signSessionId(sessionId: string): string {
    return crypto
      .createHmac('sha256', this.config.sessionSecret)
      .update(sessionId)
      .digest('hex');
  }

  private pruneExpiredSessions(now: number): void {
    for (const [id, session] of this.sessions.entries()) {
      if (session.expiresAt <= now) {
        this.sessions.delete(id);
      }
    }
  }

  checkRateLimit(clientKey: string, now = Date.now()): {
    allowed: boolean;
    retryAfterSeconds: number;
  } {
    const entry = this.loginFailures.get(clientKey);
    if (!entry) {
      return { allowed: true, retryAfterSeconds: 0 };
    }
    if (now - entry.windowStart >= RATE_LIMIT_WINDOW_MS) {
      this.loginFailures.delete(clientKey);
      return { allowed: true, retryAfterSeconds: 0 };
    }
    if (entry.failures >= MAX_LOGIN_ATTEMPTS) {
      const remainingMs = RATE_LIMIT_WINDOW_MS - (now - entry.windowStart);
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil(remainingMs / 1000)),
      };
    }
    return { allowed: true, retryAfterSeconds: 0 };
  }

  recordLoginFailure(clientKey: string, now = Date.now()): void {
    const existing = this.loginFailures.get(clientKey);
    if (!existing || now - existing.windowStart >= RATE_LIMIT_WINDOW_MS) {
      this.loginFailures.set(clientKey, { failures: 1, windowStart: now });
      return;
    }
    existing.failures += 1;
  }

  clearLoginFailures(clientKey: string): void {
    this.loginFailures.delete(clientKey);
  }

  verifyCredentials(
    usernameInput: string,
    passwordInput: string
  ): { ok: true; username: string } | { ok: false; reason: 'not_configured' | 'invalid' } {
    if (!this.config.isConfigured) {
      return { ok: false, reason: 'not_configured' };
    }

    const normalizedUser = usernameInput.trim();
    const userMatches = constantTimeEqualString(normalizedUser, this.config.username);
    const hashToCheck = userMatches ? this.config.passwordHash : DUMMY_PASSWORD_HASH;
    const passwordMatches = verifyPassword(passwordInput, hashToCheck);

    if (userMatches && passwordMatches) {
      return { ok: true, username: this.config.username };
    }
    return { ok: false, reason: 'invalid' };
  }

  createSession(username: string, now = Date.now()): { token: string; session: AdminSession } {
    this.pruneExpiredSessions(now);
    const id = crypto.randomBytes(32).toString('hex');
    const session: AdminSession = {
      id,
      username,
      createdAt: now,
      expiresAt: now + SESSION_TTL_MS,
      lastSeenAt: now,
    };
    this.sessions.set(id, session);
    const token = `${id}.${this.signSessionId(id)}`;
    return { token, session };
  }

  verifySessionToken(token: string | undefined, now = Date.now()): AdminSession | null {
    if (!token) return null;
    const dotIndex = token.indexOf('.');
    if (dotIndex <= 0) return null;

    const sessionId = token.slice(0, dotIndex);
    const providedSig = token.slice(dotIndex + 1);
    if (!/^[a-f0-9]{64}$/i.test(sessionId) || !/^[a-f0-9]{64}$/i.test(providedSig)) {
      return null;
    }

    const expectedSig = this.signSessionId(sessionId);
    const expectedBuf = Buffer.from(expectedSig, 'hex');
    const providedBuf = Buffer.from(providedSig, 'hex');
    if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
      return null;
    }

    const session = this.sessions.get(sessionId);
    if (!session) return null;

    if (session.expiresAt <= now) {
      this.sessions.delete(sessionId);
      return null;
    }

    session.lastSeenAt = now;
    return session;
  }

  destroySessionToken(token: string | undefined): void {
    if (!token) return;
    const dotIndex = token.indexOf('.');
    const sessionId = dotIndex > 0 ? token.slice(0, dotIndex) : token;
    this.sessions.delete(sessionId);
  }

  getSessionFromRequest(req: Request): AdminSession | null {
    const cookies = parseCookies(req.headers.cookie);
    return this.verifySessionToken(cookies[SESSION_COOKIE_NAME]);
  }

  setSessionCookie(res: Response, token: string, req: Request): void {
    const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
    const parts = [
      `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
      'Path=/',
      'HttpOnly',
      'SameSite=Lax',
      `Max-Age=${maxAgeSec}`,
    ];
    if (isHttpsRequest(req)) {
      parts.push('Secure');
    }
    res.setHeader('Set-Cookie', parts.join('; '));
  }

  clearSessionCookie(res: Response, req: Request): void {
    const parts = [
      `${SESSION_COOKIE_NAME}=`,
      'Path=/',
      'HttpOnly',
      'SameSite=Lax',
      'Max-Age=0',
      'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    ];
    if (isHttpsRequest(req)) {
      parts.push('Secure');
    }
    res.setHeader('Set-Cookie', parts.join('; '));
  }

  requireAdminAuth = (req: AdminAuthRequest, res: Response, next: NextFunction): void => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const session = this.getSessionFromRequest(req);
    if (!session) {
      res.status(401).json({ error: 'Authentication required. Please log in as admin.' });
      return;
    }
    req.adminSession = session;
    next();
  };
}

export function verifySameOrigin(req: Request, res: Response, next: NextFunction): void {
  const host = req.headers.host;
  const origin = req.headers.origin;
  const referer = req.headers.referer;

  if (origin && host) {
    try {
      const parsed = new URL(origin);
      if (parsed.host !== host) {
        res.status(403).json({ error: 'Cross-origin request rejected.' });
        return;
      }
    } catch {
      res.status(403).json({ error: 'Invalid origin header.' });
      return;
    }
  } else if (referer && host) {
    try {
      const parsed = new URL(referer);
      if (parsed.host !== host) {
        res.status(403).json({ error: 'Cross-origin request rejected.' });
        return;
      }
    } catch {
      res.status(403).json({ error: 'Invalid referer header.' });
      return;
    }
  }

  next();
}

export const CUSTOMER_COOKIE_NAME = 'mm_customer_sid';
export const CUSTOMER_SESSION_TTL_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

export interface CustomerSessionPayload {
  id: string;
  name: string;
  email: string;
  exp: number;
}

export class CustomerAuthManager {
  private readonly secret: string;

  constructor(secret?: string) {
    const cleaned = (secret ?? '').trim();
    this.secret = cleaned.length >= 16 ? cleaned : crypto.randomBytes(32).toString('hex');
  }

  private sign(encodedPayload: string): string {
    return crypto.createHmac('sha256', this.secret).update(encodedPayload).digest('base64url');
  }

  createToken(user: { id: string; name: string; email: string }, now = Date.now()): string {
    const payload: CustomerSessionPayload = {
      id: user.id,
      name: user.name,
      email: user.email,
      exp: now + CUSTOMER_SESSION_TTL_MS,
    };
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    return `${encoded}.${this.sign(encoded)}`;
  }

  verifyToken(token: string | undefined, now = Date.now()): CustomerSessionPayload | null {
    if (!token) return null;
    const dotIndex = token.indexOf('.');
    if (dotIndex <= 0) return null;
    const encoded = token.slice(0, dotIndex);
    const sig = token.slice(dotIndex + 1);
    if (!encoded || !sig) return null;

    const expectedSig = this.sign(encoded);
    const bufA = Buffer.from(sig, 'utf8');
    const bufB = Buffer.from(expectedSig, 'utf8');
    if (bufA.length !== bufB.length || !crypto.timingSafeEqual(bufA, bufB)) {
      return null;
    }

    try {
      const parsed = JSON.parse(
        Buffer.from(encoded, 'base64url').toString('utf8')
      ) as Partial<CustomerSessionPayload>;
      if (
        !parsed.id ||
        !parsed.email ||
        !parsed.name ||
        typeof parsed.exp !== 'number' ||
        parsed.exp <= now
      ) {
        return null;
      }
      return {
        id: parsed.id,
        name: parsed.name,
        email: parsed.email,
        exp: parsed.exp,
      };
    } catch {
      return null;
    }
  }

  getSessionFromRequest(req: Request): CustomerSessionPayload | null {
    const cookies = parseCookies(req.headers.cookie);
    return this.verifyToken(cookies[CUSTOMER_COOKIE_NAME]);
  }

  setSessionCookie(res: Response, token: string, req: Request): void {
    const maxAgeSec = Math.floor(CUSTOMER_SESSION_TTL_MS / 1000);
    const parts = [
      `${CUSTOMER_COOKIE_NAME}=${encodeURIComponent(token)}`,
      'Path=/',
      'HttpOnly',
      'SameSite=Lax',
      `Max-Age=${maxAgeSec}`,
    ];
    if (isHttpsRequest(req)) {
      parts.push('Secure');
    }
    res.setHeader('Set-Cookie', parts.join('; '));
  }

  clearSessionCookie(res: Response, req: Request): void {
    const parts = [
      `${CUSTOMER_COOKIE_NAME}=`,
      'Path=/',
      'HttpOnly',
      'SameSite=Lax',
      'Max-Age=0',
      'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    ];
    if (isHttpsRequest(req)) {
      parts.push('Secure');
    }
    res.setHeader('Set-Cookie', parts.join('; '));
  }
}
