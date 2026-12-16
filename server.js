// server.ts
import dotenv from "dotenv";
import express from "express";
import crypto3 from "node:crypto";
import fs3 from "node:fs";
import path3 from "node:path";
import { fileURLToPath } from "node:url";

// server/auth.ts
import crypto from "node:crypto";
var SESSION_COOKIE_NAME = "mm_admin_sid";
var CUSTOMER_SESSION_COOKIE_NAME = "mm_customer_sid";
var SESSION_TTL_MS = 8 * 60 * 60 * 1e3;
var CUSTOMER_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1e3;
var MAX_LOGIN_ATTEMPTS = 5;
var RATE_LIMIT_WINDOW_MS = 15 * 60 * 1e3;
var DUMMY_PASSWORD_HASH = hashPassword(crypto.randomBytes(24).toString("hex"));
function hashPassword(password, saltHex) {
  const salt = saltHex ?? crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}
function verifyPassword(password, storedHash) {
  const parts = storedHash.split("$");
  if (parts.length === 4 && parts[0] === "pbkdf2") {
    const [, saltHex, iterStr, expectedHex2] = parts;
    const iterations = Number(iterStr) || 1e5;
    try {
      const expectedBuf = Buffer.from(expectedHex2, "hex");
      const derivedBuf = crypto.pbkdf2Sync(
        password,
        Buffer.from(saltHex, "hex"),
        iterations,
        expectedBuf.length || 32,
        "sha256"
      );
      return expectedBuf.length > 0 && crypto.timingSafeEqual(expectedBuf, derivedBuf);
    } catch {
      return false;
    }
  }
  if (parts.length !== 3 || parts[0] !== "scrypt") {
    return false;
  }
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) {
    return false;
  }
  try {
    const expectedBuf = Buffer.from(expectedHex, "hex");
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    if (expectedBuf.length === 0 || expectedBuf.length !== derivedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(expectedBuf, derivedBuf);
  } catch {
    return false;
  }
}
function constantTimeEqualString(a, b) {
  const hashA = crypto.createHash("sha256").update(a, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}
function loadAdminAuthConfig(env = process.env) {
  const username = (env.ADMIN_USERNAME ?? "").trim();
  const envHash = (env.ADMIN_PASSWORD_HASH ?? "").trim();
  const envPlain = env.ADMIN_PASSWORD ?? "";
  let passwordHash = "";
  if (envHash.startsWith("scrypt$") && envHash.split("$").length === 3) {
    passwordHash = envHash;
  } else if (envPlain.length > 0) {
    passwordHash = hashPassword(envPlain);
  }
  const rawSecret = (env.ADMIN_SESSION_SECRET ?? "").trim();
  const sessionSecret = rawSecret.length >= 16 ? rawSecret : crypto.randomBytes(32).toString("hex");
  return {
    username,
    passwordHash,
    sessionSecret,
    isConfigured: Boolean(username && passwordHash)
  };
}
function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;
  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const idx = pair.indexOf("=");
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
function isHttpsRequest(req) {
  if (req.secure) return true;
  const proto = req.headers["x-forwarded-proto"];
  if (typeof proto === "string") {
    return proto.split(",")[0].trim().toLowerCase() === "https";
  }
  return false;
}
var AdminAuthManager = class {
  constructor(config) {
    this.sessions = /* @__PURE__ */ new Map();
    this.loginFailures = /* @__PURE__ */ new Map();
    this.requireAdminAuth = (req, res, next) => {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
      const session = this.getSessionFromRequest(req);
      if (!session) {
        res.status(401).json({ error: "Authentication required. Please log in as admin." });
        return;
      }
      req.adminSession = session;
      next();
    };
    this.config = config ?? loadAdminAuthConfig();
  }
  get isConfigured() {
    return this.config.isConfigured;
  }
  signSessionId(sessionId) {
    return crypto.createHmac("sha256", this.config.sessionSecret).update(sessionId).digest("hex");
  }
  pruneExpiredSessions(now) {
    for (const [id, session] of this.sessions.entries()) {
      if (session.expiresAt <= now) {
        this.sessions.delete(id);
      }
    }
  }
  checkRateLimit(clientKey, now = Date.now()) {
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
        retryAfterSeconds: Math.max(1, Math.ceil(remainingMs / 1e3))
      };
    }
    return { allowed: true, retryAfterSeconds: 0 };
  }
  recordLoginFailure(clientKey, now = Date.now()) {
    const existing = this.loginFailures.get(clientKey);
    if (!existing || now - existing.windowStart >= RATE_LIMIT_WINDOW_MS) {
      this.loginFailures.set(clientKey, { failures: 1, windowStart: now });
      return;
    }
    existing.failures += 1;
  }
  clearLoginFailures(clientKey) {
    this.loginFailures.delete(clientKey);
  }
  verifyCredentials(usernameInput, passwordInput) {
    if (!this.config.isConfigured) {
      return { ok: false, reason: "not_configured" };
    }
    const normalizedUser = usernameInput.trim();
    const userMatches = constantTimeEqualString(normalizedUser, this.config.username);
    const hashToCheck = userMatches ? this.config.passwordHash : DUMMY_PASSWORD_HASH;
    const passwordMatches = verifyPassword(passwordInput, hashToCheck);
    if (userMatches && passwordMatches) {
      return { ok: true, username: this.config.username };
    }
    return { ok: false, reason: "invalid" };
  }
  createSession(username, now = Date.now()) {
    this.pruneExpiredSessions(now);
    const id = crypto.randomBytes(32).toString("hex");
    const session = {
      id,
      username,
      createdAt: now,
      expiresAt: now + SESSION_TTL_MS,
      lastSeenAt: now
    };
    this.sessions.set(id, session);
    const token = `${id}.${this.signSessionId(id)}`;
    return { token, session };
  }
  verifySessionToken(token, now = Date.now()) {
    if (!token) return null;
    const dotIndex = token.indexOf(".");
    if (dotIndex <= 0) return null;
    const sessionId = token.slice(0, dotIndex);
    const providedSig = token.slice(dotIndex + 1);
    if (!/^[a-f0-9]{64}$/i.test(sessionId) || !/^[a-f0-9]{64}$/i.test(providedSig)) {
      return null;
    }
    const expectedSig = this.signSessionId(sessionId);
    const expectedBuf = Buffer.from(expectedSig, "hex");
    const providedBuf = Buffer.from(providedSig, "hex");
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
  destroySessionToken(token) {
    if (!token) return;
    const dotIndex = token.indexOf(".");
    const sessionId = dotIndex > 0 ? token.slice(0, dotIndex) : token;
    this.sessions.delete(sessionId);
  }
  getSessionFromRequest(req) {
    const headerToken = req.headers["x-admin-token"];
    if (typeof headerToken === "string" && headerToken.trim()) {
      const fromHeader = this.verifySessionToken(headerToken.trim());
      if (fromHeader) return fromHeader;
    }
    const cookies = parseCookies(req.headers.cookie);
    return this.verifySessionToken(cookies[SESSION_COOKIE_NAME]);
  }
  setSessionCookie(res, token, req) {
    const maxAgeSec = Math.floor(SESSION_TTL_MS / 1e3);
    const parts = [
      `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
      "Path=/",
      "HttpOnly",
      "SameSite=Lax",
      `Max-Age=${maxAgeSec}`
    ];
    if (isHttpsRequest(req)) {
      parts.push("Secure");
    }
    res.setHeader("Set-Cookie", parts.join("; "));
  }
  clearSessionCookie(res, req) {
    const parts = [
      `${SESSION_COOKIE_NAME}=`,
      "Path=/",
      "HttpOnly",
      "SameSite=Lax",
      "Max-Age=0",
      "Expires=Thu, 01 Jan 1970 00:00:00 GMT"
    ];
    if (isHttpsRequest(req)) {
      parts.push("Secure");
    }
    res.setHeader("Set-Cookie", parts.join("; "));
  }
};
var CustomerAuthManager = class {
  constructor(sessionSecret) {
    this.requireCustomerAuth = (req, res, next) => {
      res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
      const session = this.getSessionFromRequest(req);
      if (!session) {
        res.status(401).json({ error: "Please sign in or create an account to continue booking." });
        return;
      }
      req.customerSession = session;
      next();
    };
    const clean = (sessionSecret ?? "").trim();
    this.sessionSecret = clean.length >= 16 ? clean : crypto.randomBytes(32).toString("hex");
  }
  signPayload(encodedPayload) {
    return crypto.createHmac("sha256", this.sessionSecret).update(`customer:${encodedPayload}`).digest("hex");
  }
  createSessionToken(user, now = Date.now()) {
    const session = {
      userId: user.id,
      email: user.email,
      name: user.name,
      expiresAt: now + CUSTOMER_SESSION_TTL_MS
    };
    const encoded = Buffer.from(JSON.stringify(session), "utf8").toString("base64url");
    const token = `${encoded}.${this.signPayload(encoded)}`;
    return { token, session };
  }
  verifySessionToken(token, now = Date.now()) {
    if (!token) return null;
    const dotIndex = token.indexOf(".");
    if (dotIndex <= 0) return null;
    const encoded = token.slice(0, dotIndex);
    const providedSig = token.slice(dotIndex + 1);
    if (!encoded || !/^[a-f0-9]{64}$/i.test(providedSig)) {
      return null;
    }
    const expectedSig = this.signPayload(encoded);
    const expectedBuf = Buffer.from(expectedSig, "hex");
    const providedBuf = Buffer.from(providedSig, "hex");
    if (expectedBuf.length !== providedBuf.length || !crypto.timingSafeEqual(expectedBuf, providedBuf)) {
      return null;
    }
    try {
      const parsed = JSON.parse(
        Buffer.from(encoded, "base64url").toString("utf8")
      );
      if (typeof parsed.userId !== "string" || typeof parsed.email !== "string" || typeof parsed.name !== "string" || typeof parsed.expiresAt !== "number" || parsed.expiresAt <= now) {
        return null;
      }
      return {
        userId: parsed.userId,
        email: parsed.email,
        name: parsed.name,
        expiresAt: parsed.expiresAt
      };
    } catch {
      return null;
    }
  }
  getSessionFromRequest(req) {
    const headerToken = req.headers["x-customer-token"];
    if (typeof headerToken === "string" && headerToken.trim()) {
      const fromHeader = this.verifySessionToken(headerToken.trim());
      if (fromHeader) return fromHeader;
    }
    const cookies = parseCookies(req.headers.cookie);
    return this.verifySessionToken(cookies[CUSTOMER_SESSION_COOKIE_NAME]);
  }
  setSessionCookie(res, token, req) {
    const maxAgeSec = Math.floor(CUSTOMER_SESSION_TTL_MS / 1e3);
    const parts = [
      `${CUSTOMER_SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
      "Path=/",
      "HttpOnly",
      "SameSite=Lax",
      `Max-Age=${maxAgeSec}`
    ];
    if (isHttpsRequest(req)) {
      parts.push("Secure");
    }
    res.setHeader("Set-Cookie", parts.join("; "));
  }
  clearSessionCookie(res, req) {
    const parts = [
      `${CUSTOMER_SESSION_COOKIE_NAME}=`,
      "Path=/",
      "HttpOnly",
      "SameSite=Lax",
      "Max-Age=0",
      "Expires=Thu, 01 Jan 1970 00:00:00 GMT"
    ];
    if (isHttpsRequest(req)) {
      parts.push("Secure");
    }
    res.setHeader("Set-Cookie", parts.join("; "));
  }
};
function verifySameOrigin(req, res, next) {
  const host = req.headers.host;
  const origin = req.headers.origin;
  const referer = req.headers.referer;
  if (origin && host) {
    try {
      const parsed = new URL(origin);
      if (parsed.host !== host) {
        res.status(403).json({ error: "Cross-origin request rejected." });
        return;
      }
    } catch {
      res.status(403).json({ error: "Invalid origin header." });
      return;
    }
  } else if (referer && host) {
    try {
      const parsed = new URL(referer);
      if (parsed.host !== host) {
        res.status(403).json({ error: "Cross-origin request rejected." });
        return;
      }
    } catch {
      res.status(403).json({ error: "Invalid referer header." });
      return;
    }
  }
  next();
}

// server/store.ts
import fs from "node:fs";
import path from "node:path";

// src/data/mockData.ts
var IMAGES = {
  heroGala: "/src/assets/images/hero_luxury_gala_1796882841312.jpg",
  wedding: "/src/assets/images/service_wedding_decor_1796882842968.jpg",
  travel: "/src/assets/images/destinations/munnar.jpg",
  concert: "/src/assets/images/service_music_concert_1796882845092.jpg",
  party: "/src/assets/images/service_corporate_party_1796882845202.jpg",
  photography: "/src/assets/images/service_photography_cinema_1796882845518.jpg"
};
var INITIAL_SERVICES = [
  {
    id: "wedding",
    title: "Wedding Event Decoration",
    shortTitle: "Wedding Decoration",
    category: "Weddings",
    tagline: "Timeless floral architecture & regal mandap artistry",
    description: "Bespoke floral mandaps, reception stages, and venue styling crafted for unforgettable wedding celebrations.",
    longDescription: "From intimate heritage courtyards to grand designer mandaps, our floral decorators and lighting specialists transform wedding venues with curated stage themes, entrance arches, walkways, and elegant seating.",
    image: IMAGES.wedding,
    images: [IMAGES.wedding],
    iconName: "Heart",
    startingPrice: 19999,
    availabilityStatus: "Accepting Bookings",
    availabilityNote: "Floral & mandap styling teams available for 2026-2027 dates.",
    additionalServices: [
      {
        id: "wed-addon-flowers",
        name: "Additional Flower Arrangements",
        description: "Fresh floral clusters for stage corners, pillars, and ceremony tables.",
        price: 6500,
        unitLabel: "per setup",
        requiresQuote: false,
        available: true
      },
      {
        id: "wed-addon-mandap",
        name: "Custom Mandap Designs",
        description: "Architectural 4-pillar or dome mandap styling with floral draping.",
        price: 18e3,
        unitLabel: "per mandap",
        requiresQuote: false,
        available: true
      },
      {
        id: "wed-addon-entrance",
        name: "Entrance Decoration",
        description: "Grand floral gate arch, welcome boards, and pathway accents.",
        price: 8500,
        unitLabel: "per venue",
        requiresQuote: false,
        available: true
      },
      {
        id: "wed-addon-lighting",
        name: "Lighting Arrangements",
        description: "Warm chandelier accents, fairy-light drapes, and stage uplighting.",
        price: 7500,
        unitLabel: "per event",
        requiresQuote: false,
        available: true
      },
      {
        id: "wed-addon-stage-theme",
        name: "Custom Stage Themes (3D Bespoke)",
        description: "Custom-built stage concepts requiring venue inspection & quotation.",
        price: null,
        unitLabel: "custom quote",
        requiresQuote: true,
        available: true
      }
    ],
    plans: [
      {
        id: "wed-basic",
        name: "Basic",
        subtitle: "Elegant Beginnings",
        price: 19999,
        unitLabel: "per event",
        description: "Simple and beautiful wedding stage decoration with artificial flower arrangements, elegant fabric backdrop, basic lighting and traditional decorative elements. Perfect for small and intimate weddings.",
        features: [
          "Artificial flower stage arrangements",
          "Elegant draped fabric backdrop",
          "Basic warm stage lighting",
          "Traditional decorative elements",
          "On-site setup & decor coordination"
        ]
      },
      {
        id: "wed-premium",
        name: "Premium",
        subtitle: "Signature Celebration",
        price: 49999,
        unitLabel: "per event",
        isPopular: true,
        description: "Beautiful themed wedding stage with premium floral arrangements, decorative entrance arch, elegant lighting, stylish couple seating and matching venue decorations. Perfect for grand wedding celebrations.",
        features: [
          "Themed wedding stage with premium floral arrangements",
          "Decorative entrance arch styling",
          "Elegant ambient & stage lighting",
          "Stylish couple seating set",
          "Matching hall & aisle venue decorations"
        ]
      },
      {
        id: "wed-royal",
        name: "Royal",
        subtitle: "Royal Wedding Experience",
        price: 99999,
        unitLabel: "per event",
        description: "Luxurious wedding decoration featuring a grand designer stage, premium floral mandap, spectacular entrance decoration, decorative walkway, chandelier-style lighting and customized wedding themes.",
        features: [
          "Grand designer wedding stage & floral mandap",
          "Spectacular custom entrance decoration",
          "Decorative floral & lighted walkway",
          "Chandelier-style venue lighting",
          "Customized luxury wedding themes"
        ]
      }
    ]
  },
  {
    id: "travel",
    title: "Travelling Package",
    shortTitle: "Travel Packages",
    category: "Travel",
    tagline: "10 curated destinations across South India & Goa",
    description: "Explore 10 handpicked destinations\u2014from Ooty, Kodaikanal, and Munnar to Alleppey, Goa, Coorg, Wayanad, Mysore, Rameswaram, and Kanyakumari.",
    longDescription: "Discover 10 signature travel destinations, each offering Economy, Standard, and Luxury packages with transparent per-person pricing and full custom trip options.",
    image: IMAGES.travel,
    images: [IMAGES.travel],
    iconName: "Compass",
    isPerPerson: true,
    startingPrice: 3800,
    plans: []
  },
  {
    id: "concert",
    title: "Music Concert",
    shortTitle: "Music Concerts",
    category: "Concerts",
    tagline: "Live bands, sound engineering, artist coordination & concert ticketing",
    description: "Complete live music concert production from acoustic college shows and orchestra concerts to celebrity show coordination and arena ticketing.",
    longDescription: "Whether organizing an intimate campus music evening, a high-energy live band festival, or a large-scale celebration with celebrity singers and playback artists, MM EventNest coordinates stage production, sound, LED walls, lighting, and audience QR ticketing.",
    image: IMAGES.concert,
    images: [IMAGES.concert],
    iconName: "Music",
    startingPrice: 25e3,
    disclaimer: "Celebrity artist and music director fees, travel, accommodation and technical requirements must be quoted separately based on actual availability and contracts. Celebrity appearances are not guaranteed at the displayed package price.",
    availabilityStatus: "Artists & Production Active",
    availabilityNote: "Local bands & technical crews confirmed within 24 hrs; playback singers & celebrity artists quoted strictly subject to contract & date availability.",
    additionalServices: [
      {
        id: "con-addon-singer",
        name: "Request Specific Local / Emerging Singers",
        description: "Solo vocalist or acoustic duo subject to artist availability.",
        price: 12e3,
        unitLabel: "per artist slot",
        requiresQuote: false,
        available: true
      },
      {
        id: "con-addon-band",
        name: "Request Live Music Band / Orchestra",
        description: "Established regional live band or orchestra ensemble (subject to availability).",
        price: 28e3,
        unitLabel: "per band",
        requiresQuote: false,
        available: true
      },
      {
        id: "con-addon-playback",
        name: "Request Playback Singer Booking",
        description: "Quoted separately per artist availability, travel, and contract riders.",
        price: null,
        unitLabel: "separate quote",
        requiresQuote: true,
        available: true
      },
      {
        id: "con-addon-director",
        name: "Request Famous Music Director",
        description: "Contract, travel, hospitality, and rider costs quoted separately.",
        price: null,
        unitLabel: "separate quote",
        requiresQuote: true,
        available: true
      },
      {
        id: "con-addon-celebrity",
        name: "Request Celebrity Artist Booking",
        description: "Availability and contract quotation handled directly by admin desk.",
        price: null,
        unitLabel: "separate quote",
        requiresQuote: true,
        available: true
      }
    ],
    plans: [
      {
        id: "con-basic",
        name: "Basic",
        subtitle: "Acoustic & Live Music Experience",
        price: 25e3,
        unitLabel: "organizer plan",
        description: "A small-scale music event featuring local singers, emerging artists, acoustic performances, small live bands, basic stage setup, professional sound systems, microphones and stage lighting. Suitable for college cultural events, small music shows and private gatherings.",
        features: [
          "Local singers or emerging performers (subject to availability)",
          "Basic stage setup",
          "Professional sound system",
          "Microphones and speakers",
          "Basic stage lighting",
          "Event technical coordination"
        ]
      },
      {
        id: "con-premium",
        name: "Premium",
        subtitle: "Live Band & Musical Celebration",
        price: 65e3,
        unitLabel: "organizer plan",
        isPopular: true,
        description: "An exciting live music concert featuring professional singers, established local bands, orchestra performances and energetic musical shows. Includes an attractive concert stage, LED screen, advanced lighting, professional sound engineering and event coordination.",
        features: [
          "Professional live band or orchestra",
          "Established regional singers (subject to availability)",
          "Advanced stage setup",
          "LED backdrop",
          "Moving-head lighting",
          "Professional sound engineering",
          "Event management and coordination"
        ]
      },
      {
        id: "con-royal",
        name: "Royal",
        subtitle: "Celebrity Concert & Grand Music Show",
        price: 15e4,
        unitLabel: "organizer plan",
        description: "A grand music concert experience designed for large celebrations and special events. Suitable for celebrity singers, renowned playback singers, popular music directors and large-scale live musical performances.",
        features: [
          "Celebrity artist or music director booking coordination",
          "Popular playback singer or established musical performer (subject to availability and contract)",
          "Grand concert stage",
          "Large LED video wall",
          "Advanced concert lighting",
          "Professional sound engineering",
          "Backstage and artist coordination",
          "Complete event management"
        ]
      }
    ],
    audienceTiers: [
      {
        zone: "vip",
        name: "VIP Front Stage",
        price: 1500,
        perks: [
          "Front rows A\u2013B directly facing main stage",
          "Express VIP red-carpet gate entry",
          "Complimentary lounge refreshment voucher"
        ]
      },
      {
        zone: "gold",
        name: "Gold Enclosure",
        price: 800,
        perks: [
          "Prime centered acoustics in rows C\u2013E",
          "Dedicated Gold arena seating & sightlines",
          "Priority merchandise counter access"
        ]
      },
      {
        zone: "regular",
        name: "Regular Gallery",
        price: 499,
        perks: [
          "Reserved arena seating in rows F\u2013H",
          "Full view of main stage & IMAG LED screens",
          "Instant digital QR pass delivery"
        ]
      }
    ]
  },
  {
    id: "party",
    title: "Birthday & Corporate Party Planning",
    shortTitle: "Birthday & Corporate",
    category: "Parties",
    tagline: "Milestone soir\xE9es, themed celebrations & corporate galas",
    description: "Thoughtfully crafted birthday parties, family gatherings, annual corporate nights, and grand milestone celebrations.",
    longDescription: "From cheerful family birthday setups with balloon themes to full corporate gala stages with LED walls, DJ production, photo booths, and live entertainment, we orchestrate every celebration seamlessly.",
    image: IMAGES.party,
    images: [IMAGES.party],
    iconName: "Sparkles",
    startingPrice: 15e3,
    availabilityStatus: "Accepting Bookings",
    availabilityNote: "Themed decor crews, DJs & hosts available for weekend & weekday bookings.",
    additionalServices: [
      {
        id: "pty-addon-theme",
        name: "Customized Party Themes",
        description: "Bespoke color palette, cutout props, and personalized party backdrops.",
        price: 7500,
        unitLabel: "per event",
        requiresQuote: false,
        available: true
      },
      {
        id: "pty-addon-dj",
        name: "DJ & Live Entertainment",
        description: "Live DJ console, dance floor lighting, or anchor/emcee entertainment.",
        price: 12e3,
        unitLabel: "per event",
        requiresQuote: false,
        available: true
      },
      {
        id: "pty-addon-photo",
        name: "Event Photography Add-On",
        description: "Dedicated candid photographer with edited digital highlights.",
        price: 1e4,
        unitLabel: "per event",
        requiresQuote: false,
        available: true
      },
      {
        id: "pty-addon-decor",
        name: "Additional Decorations",
        description: "Extra balloon columns, selfie corner, and table centerpieces.",
        price: 5500,
        unitLabel: "per setup",
        requiresQuote: false,
        available: true
      },
      {
        id: "pty-addon-corporate",
        name: "Corporate Event Arrangements",
        description: "Custom branding walls, awards AV, executive seating & hospitality.",
        price: null,
        unitLabel: "custom quote",
        requiresQuote: true,
        available: true
      }
    ],
    plans: [
      {
        id: "pty-basic",
        name: "Basic",
        subtitle: "Simple & Happy Moments",
        price: 15e3,
        unitLabel: "per event",
        description: "Beautiful and affordable birthday or corporate party arrangements with balloon decorations, themed backdrop, welcome board, cake table setup and basic event coordination. Perfect for small birthday celebrations, family gatherings and office parties.",
        features: [
          "Basic balloon decoration",
          "Themed backdrop",
          "Cake table decoration",
          "Welcome signage",
          "Basic lighting",
          "Event coordination"
        ]
      },
      {
        id: "pty-premium",
        name: "Premium",
        subtitle: "Signature Party Celebration",
        price: 45e3,
        unitLabel: "per event",
        isPopular: true,
        description: "A stylish party experience with customized theme decorations, premium photo booth, DJ setup, attractive lighting, entertainment arrangements and professional event coordination.",
        features: [
          "Customized theme decoration",
          "Premium stage backdrop",
          "DJ and music setup",
          "Photo booth",
          "LED lighting",
          "Welcome entrance decoration",
          "Entertainment arrangements",
          "Event coordination"
        ]
      },
      {
        id: "pty-royal",
        name: "Royal",
        subtitle: "Grand Celebration Experience",
        price: 99999,
        unitLabel: "per event",
        description: "A luxury celebration experience with grand stage production, customized decorations, premium lighting, professional photography, live entertainment and complete event management.",
        features: [
          "Luxury customized stage design",
          "Grand entrance decoration",
          "Premium lighting and LED screens",
          "Professional photography and videography",
          "Live entertainment arrangements",
          "DJ or live music setup",
          "Guest welcome arrangements",
          "Complete event management"
        ]
      }
    ]
  },
  {
    id: "photography",
    title: "Photography & Videography",
    shortTitle: "Photo & Cinema",
    category: "Photography",
    tagline: "Candid moments, cinematic films & luxury signature stories",
    description: "Complete event photography and cinematic videography for weddings, engagements, birthdays, and corporate celebrations.",
    longDescription: "Our visual storytellers craft authentic candid stills, traditional event albums, multi-camera cinematic films, pre-event shoots, and legally permitted aerial drone footage with curated digital gallery delivery.",
    image: IMAGES.photography,
    images: [IMAGES.photography],
    iconName: "Camera",
    startingPrice: 15e3,
    availabilityStatus: "Teams Available",
    availabilityNote: "Lead photographers, cinema editors & drone pilots available for booking.",
    additionalServices: [
      {
        id: "pho-addon-photographer",
        name: "Additional Photographer",
        description: "Extra candid or traditional photographer for multi-zone coverage.",
        price: 6e3,
        unitLabel: "per event",
        requiresQuote: false,
        available: true
      },
      {
        id: "pho-addon-videographer",
        name: "Additional Videographer",
        description: "Extra cinema camera operator for multi-angle filming.",
        price: 7500,
        unitLabel: "per event",
        requiresQuote: false,
        available: true
      },
      {
        id: "pho-addon-prewedding",
        name: "Pre-Wedding Photoshoot",
        description: "Outdoor or studio pre-event couple portrait session & highlights.",
        price: 15e3,
        unitLabel: "per session",
        requiresQuote: false,
        available: true
      },
      {
        id: "pho-addon-drone",
        name: "Drone Coverage (Where Permitted)",
        description: "Aerial photography & 4K drone footage subject to local venue permissions.",
        price: 1e4,
        unitLabel: "per event",
        requiresQuote: false,
        available: true
      },
      {
        id: "pho-addon-streaming",
        name: "Live Event Streaming",
        description: "Private HD webcast link for remote guests & family worldwide.",
        price: 9e3,
        unitLabel: "per event",
        requiresQuote: false,
        available: true
      },
      {
        id: "pho-addon-sameday",
        name: "Same-Day Photo Editing",
        description: "Instant curated photo highlights & teaser edit before event wrap.",
        price: 8e3,
        unitLabel: "per event",
        requiresQuote: false,
        available: true
      },
      {
        id: "pho-addon-albums",
        name: "Additional Photo Albums",
        description: "Handcrafted hardcover lay-flat luxury photo album.",
        price: 6500,
        unitLabel: "per album",
        requiresQuote: false,
        available: true
      },
      {
        id: "pho-addon-extended",
        name: "Extended Event Coverage",
        description: "Extra coverage hours or multi-day schedule (quoted by duration).",
        price: null,
        unitLabel: "custom quote",
        requiresQuote: true,
        available: true
      }
    ],
    plans: [
      {
        id: "pho-basic",
        name: "Basic",
        subtitle: "Beautiful Moments",
        price: 15e3,
        unitLabel: "per event",
        description: "Professional photography and basic video coverage for small events, birthdays and intimate weddings. Capture memorable moments with edited digital photographs, candid photography and a short highlight video.",
        features: [
          "Professional event photographer",
          "Basic videography coverage",
          "Candid event photographs",
          "Edited digital photographs",
          "Short highlight video",
          "Digital photo delivery"
        ]
      },
      {
        id: "pho-premium",
        name: "Premium",
        subtitle: "Cinematic Memories",
        price: 35e3,
        unitLabel: "per event",
        isPopular: true,
        description: "A complete photography and videography experience with candid photography, traditional event coverage, cinematic highlight videos and professional editing. Perfect for weddings, engagements, birthday celebrations and corporate events.",
        features: [
          "Professional photography team",
          "Candid photography",
          "Traditional photography",
          "Full event videography",
          "Cinematic highlight video",
          "Professional photo editing",
          "Premium photo album",
          "Digital photo gallery"
        ]
      },
      {
        id: "pho-royal",
        name: "Royal",
        subtitle: "Luxury Signature Stories",
        price: 75e3,
        unitLabel: "per event",
        description: "A premium cinematic photography and videography experience designed for grand weddings and special celebrations. Includes multiple-camera coverage, advanced cinematic filming, pre-event photoshoot, drone footage where legally permitted, luxury photo albums and professionally edited cinematic films.",
        features: [
          "Multiple professional photographers",
          "Multiple-camera videography",
          "Candid and traditional photography",
          "Pre-wedding or pre-event photoshoot",
          "Cinematic wedding or event film",
          "Drone photography and videography where permitted",
          "Premium wedding photo albums",
          "Advanced video editing and colour grading",
          "Complete digital photo and video delivery"
        ]
      }
    ]
  }
];
function generateConcertSeats(tierPrices, bookedIds = []) {
  const bookedSet = new Set(bookedIds);
  const rows = [
    { row: "A", zone: "vip" },
    { row: "B", zone: "vip" },
    { row: "C", zone: "gold" },
    { row: "D", zone: "gold" },
    { row: "E", zone: "gold" },
    { row: "F", zone: "regular" },
    { row: "G", zone: "regular" },
    { row: "H", zone: "regular" }
  ];
  const seats = [];
  for (const { row, zone } of rows) {
    for (let num = 1; num <= 10; num++) {
      const id = `${row}${num}`;
      seats.push({
        id,
        row,
        number: num,
        zone,
        price: tierPrices[zone],
        status: bookedSet.has(id) ? "booked" : "available"
      });
    }
  }
  return seats;
}
var GALLERY_ITEMS = [
  {
    id: "g1",
    title: "Royal Gala Courtyard",
    category: "Weddings",
    location: "Bespoke Decor",
    image: IMAGES.heroGala,
    span: "md:col-span-2 md:row-span-2"
  },
  {
    id: "g2",
    title: "Floral Mandap Architecture",
    category: "Wedding Decor",
    location: "Ceremony Styling",
    image: IMAGES.wedding,
    span: ""
  },
  {
    id: "g3",
    title: "Arena Concert Production",
    category: "Music Concerts",
    location: "Live Stage & Lighting",
    image: IMAGES.concert,
    span: ""
  },
  {
    id: "g4",
    title: "Curated Hill & Coastal Retreats",
    category: "Curated Travel",
    location: "Group Packages",
    image: IMAGES.travel,
    span: ""
  },
  {
    id: "g5",
    title: "Executive Ballroom Styling",
    category: "Corporate & Parties",
    location: "Gala Production",
    image: IMAGES.party,
    span: ""
  },
  {
    id: "g6",
    title: "4K Cinema Storytelling",
    category: "Photography & Film",
    location: "Photo & Drone",
    image: IMAGES.photography,
    span: "md:col-span-2"
  }
];

// src/utils/phone.ts
function isStrictTenDigitPhone(value) {
  return /^\d{10}$/.test(value.trim());
}

// src/utils/bookingLogic.ts
function extractPassCode(rawCode) {
  const trimmed = rawCode.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed);
      const candidate = parsed.code || parsed.ticketCode || parsed.id;
      if (typeof candidate === "string" && candidate.trim()) {
        return candidate.trim().toUpperCase();
      }
    } catch {
    }
  }
  const pipeMatch = trimmed.match(/(MM[TB]-[A-Z0-9-]+)/i);
  if (pipeMatch?.[1]) {
    return pipeMatch[1].toUpperCase();
  }
  return trimmed.toUpperCase();
}
function verifyTicketScan(rawCode, tickets) {
  const normalized = extractPassCode(rawCode);
  if (!normalized) {
    return {
      status: "not_found",
      message: "Please enter or scan a ticket code."
    };
  }
  const found = tickets.find(
    (t) => t.ticketCode.toUpperCase() === normalized || t.id.toUpperCase() === normalized
  );
  if (!found) {
    return {
      status: "not_found",
      message: `No valid concert ticket matches "${normalized}".`
    };
  }
  if (found.scanned) {
    return {
      status: "already_used",
      kind: "ticket",
      ticket: found,
      message: `Already Used \u2014 Checked in at ${found.scannedAt ?? "earlier today"}.`
    };
  }
  return {
    status: "allowed",
    kind: "ticket",
    ticket: found,
    message: "Entry Allowed \u2014 Valid concert ticket verified for gate admission."
  };
}
function verifyPassScan(rawCode, tickets, bookings) {
  const normalized = extractPassCode(rawCode);
  if (!normalized) {
    return {
      status: "not_found",
      message: "Please enter or scan a ticket or booking QR code."
    };
  }
  const foundTicket = tickets.find(
    (t) => t.ticketCode.toUpperCase() === normalized || t.id.toUpperCase() === normalized
  );
  if (foundTicket) {
    return verifyTicketScan(normalized, tickets);
  }
  const foundBooking = bookings.find((b) => b.id.toUpperCase() === normalized);
  if (!foundBooking) {
    return {
      status: "not_found",
      message: `No valid ticket or event booking pass matches "${normalized}".`
    };
  }
  if (foundBooking.status === "cancelled") {
    return {
      status: "not_found",
      kind: "booking",
      booking: foundBooking,
      message: `Booking "${foundBooking.id}" was cancelled and is not valid for check-in.`
    };
  }
  if (foundBooking.checkedIn) {
    return {
      status: "already_used",
      kind: "booking",
      booking: foundBooking,
      message: `Already Checked In \u2014 ${foundBooking.serviceTitle} pass checked in at ${foundBooking.checkedInAt ?? "earlier today"}.`
    };
  }
  return {
    status: "allowed",
    kind: "booking",
    booking: foundBooking,
    message: `Entry Allowed \u2014 Valid ${foundBooking.serviceTitle} booking verified (${foundBooking.city}).`
  };
}
var ACCOMMODATION_RANK = {
  budget: 1,
  standard: 2,
  luxury: 3
};
function inferPackageRank(packageName) {
  const lower = packageName.trim().toLowerCase();
  if (lower.includes("luxury") || lower.includes("royal")) return 3;
  if (lower.includes("standard") || lower.includes("premium")) return 2;
  return 1;
}
function calculateServiceCustomizationEstimate(input) {
  const basePackagePrice = Math.max(0, Math.round(Number(input.basePackagePrice) || 0));
  let additionalChargesTotal = 0;
  let requiresAdminApproval = false;
  const quoteReasons = [];
  for (const addon of input.selectedAddons) {
    if (addon.requiresQuote || addon.price === null || !Number.isFinite(Number(addon.price))) {
      requiresAdminApproval = true;
      quoteReasons.push(addon.name);
    } else {
      additionalChargesTotal += Math.max(0, Math.round(Number(addon.price)));
    }
  }
  if (input.requestedArtistOrDirector?.trim()) {
    requiresAdminApproval = true;
    quoteReasons.push("Artist / Music Director booking request");
  }
  if (input.coverageDuration === "Multi-Day Coverage") {
    requiresAdminApproval = true;
    quoteReasons.push("Multi-day coverage schedule");
  }
  if (input.customNotes?.trim()) {
    requiresAdminApproval = true;
    quoteReasons.push("Custom requirements note");
  }
  const knownSubtotal = basePackagePrice + additionalChargesTotal;
  return {
    basePackagePrice,
    additionalChargesTotal,
    estimatedPrice: requiresAdminApproval ? null : knownSubtotal,
    requiresAdminApproval,
    pricingReason: requiresAdminApproval ? `${quoteReasons.join(", ")} require separate admin quotation & availability verification (published base + fixed add-ons subtotal: \u20B9${knownSubtotal.toLocaleString("en-IN")}).` : "Valid instant estimate calculated from published package rate and fixed additional services."
  };
}
function calculateTravelCustomizationEstimate(input) {
  const travellers = Math.max(1, Math.floor(Number(input.travellers) || 1));
  const baseTotal = Math.max(0, Math.round(input.basePackagePrice * travellers));
  const pkgRank = inferPackageRank(input.packageName);
  const accRank = ACCOMMODATION_RANK[input.accommodation];
  let accommodationAdjustment = 0;
  let requiresAdminApproval = false;
  const reasons = [];
  if (accRank > pkgRank) {
    const perPersonUpgrade = accRank === 3 && pkgRank === 1 ? 5e3 : accRank === 3 ? 3500 : 2e3;
    accommodationAdjustment = perPersonUpgrade * travellers;
  } else if (accRank < pkgRank) {
    requiresAdminApproval = true;
    reasons.push("Custom accommodation tier change");
  }
  let transportAdjustment = 0;
  if (input.transportation === "private-sedan") {
    transportAdjustment = pkgRank >= 2 ? 0 : 3500;
  } else if (input.transportation === "luxury-suv") {
    transportAdjustment = pkgRank === 3 ? 0 : 7500;
  } else if (input.transportation === "custom-transfer") {
    requiresAdminApproval = true;
    reasons.push("Custom transport arrangement");
  }
  if (input.additionalSightseeing.trim().length > 0) {
    requiresAdminApproval = true;
    reasons.push("Additional sightseeing spots");
  }
  const calculatedTotal = baseTotal + accommodationAdjustment + transportAdjustment;
  return {
    baseTotal,
    accommodationAdjustment,
    transportAdjustment,
    estimatedPrice: requiresAdminApproval ? null : calculatedTotal,
    requiresAdminApproval,
    pricingReason: requiresAdminApproval ? `${reasons.join(" + ")} require admin quotation approval (base estimate ${calculatedTotal.toLocaleString("en-IN")}).` : "Instant estimated package total calculated from published rates."
  };
}

// src/utils/contactInfo.ts
var DEFAULT_OFFICE_SETTINGS = {
  officeName: "MM EventNest Studio & Office",
  address: "Chennai, Tamil Nadu, India",
  latitude: 13.0827,
  longitude: 80.2707,
  phone: "+91 8270365531",
  email: "rmariselvam1803@gmail.com",
  hours: "Mon - Sun \xB7 9:00 AM - 8:30 PM",
  updatedAt: "2026-01-01T00:00:00.000Z"
};

// server/travelSeed.ts
var INITIAL_TRAVEL_DESTINATIONS = [
  {
    id: "dest-ooty",
    name: "Ooty",
    duration: "3 Days / 2 Nights",
    region: "Tamil Nadu",
    tagline: "Queen of the Nilgiris, heritage toy train & emerald tea estates",
    description: "Unwind amidst cool Nilgiri eucalyptus slopes, heritage railway bridges, misty Doddabetta viewpoints, and tranquil botanical gardens.",
    image: "/src/assets/images/destinations/ooty.jpg",
    packages: [
      {
        id: "ooty-economy",
        name: "Economy",
        subtitle: "Cozy Hill Stay \xB7 3 Days / 2 Nights",
        price: 5500,
        duration: "3 Days / 2 Nights",
        description: "Comfortable hill-view cottage stay near Ooty Lake with daily breakfast and guided Nilgiri sightseeing.",
        features: [
          "2 nights in curated Ooty budget resort",
          "Daily South Indian & continental breakfast",
          "Shared AC coach sightseeing (Ooty Lake, Botanical Garden)",
          "Rose Garden & Tea Factory visit passes",
          "Dedicated trip coordinator support"
        ]
      },
      {
        id: "ooty-standard",
        name: "Standard",
        subtitle: "Tea Hills & Toy Train \xB7 3 Days / 2 Nights",
        price: 10500,
        duration: "3 Days / 2 Nights",
        isPopular: true,
        description: "3-star hillside tea-estate resort with private AC sedan, Nilgiri Mountain Railway ride, and evening bonfire.",
        features: [
          "2 nights at 3-star estate resort with valley balcony",
          "Daily breakfast & bonfire buffet dinner",
          "Private AC sedan transfers & local chauffeur",
          "Nilgiri Toy Train experience & Doddabetta Peak tour",
          "Pykara Lake & waterfalls excursion"
        ]
      },
      {
        id: "ooty-luxury",
        name: "Luxury",
        subtitle: "Heritage Manor Retreat \xB7 3 Days / 2 Nights",
        price: 19500,
        duration: "3 Days / 2 Nights",
        description: "Five-star colonial heritage manor stay with chauffeured luxury SUV, private tea-tasting, and curated gourmet dining.",
        features: [
          "2 nights in 5-star heritage suite / luxury tea bungalow",
          "All-inclusive breakfast, high tea & chef-curated dinners",
          "Chauffeured luxury SUV throughout the itinerary",
          "Private Nilgiri tea-estate tasting & Coonoor heritage tour",
          "Private boat ride & couple/family spa session"
        ]
      }
    ]
  },
  {
    id: "dest-kodaikanal",
    name: "Kodaikanal",
    duration: "3 Days / 2 Nights",
    region: "Tamil Nadu",
    tagline: "Misty pine forests, star-shaped lake & dramatic valley cliffs",
    description: "Escape to serene Kodaikanal Lake, fragrant pine woods, Coaker\u2019s Walk cloud views, and tranquil hillside resorts.",
    image: "/src/assets/images/destinations/kodaikanal.jpg",
    packages: [
      {
        id: "kodaikanal-economy",
        name: "Economy",
        subtitle: "Pine Valley Stay \xB7 3 Days / 2 Nights",
        price: 5200,
        duration: "3 Days / 2 Nights",
        description: "Clean valley-facing hotel near Kodai Lake with daily breakfast and scenic lakefront sightseeing.",
        features: [
          "2 nights in comfortable Kodai valley hotel",
          "Daily breakfast & evening tea",
          "Shared AC sightseeing (Coaker\u2019s Walk, Bryant Park)",
          "Kodaikanal Lake rowboat pass",
          "24/7 trip assistance"
        ]
      },
      {
        id: "kodaikanal-standard",
        name: "Standard",
        subtitle: "Misty Lake Escape \xB7 3 Days / 2 Nights",
        price: 9800,
        duration: "3 Days / 2 Nights",
        isPopular: true,
        description: "Boutique pine-forest resort with private AC cab, Pillar Rocks excursion, and cozy campfire dinners.",
        features: [
          "2 nights in boutique hillside resort",
          "Daily breakfast & campfire dinner",
          "Private AC sedan transfers & local sightseeing",
          "Pillar Rocks, Pine Forest & Guna Caves circuit",
          "Silver Cascade Falls & cycling by the lake"
        ]
      },
      {
        id: "kodaikanal-luxury",
        name: "Luxury",
        subtitle: "Cliffside Luxury Villa \xB7 3 Days / 2 Nights",
        price: 18500,
        duration: "3 Days / 2 Nights",
        description: "Luxury cliffside cottage suite overlooking the Palani hills with gourmet dining, SUV transfers, and wellness spa.",
        features: [
          "2 nights in 5-star cliffside luxury villa",
          "All meals with private terrace candlelit dinner",
          "Chauffeured luxury SUV & express check-in",
          "Private guided valley trek & Berijam forest permit tour",
          "Rejuvenating mountain spa & bonfire lounge"
        ]
      }
    ]
  },
  {
    id: "dest-munnar",
    name: "Munnar",
    duration: "4 Days / 3 Nights",
    region: "Kerala",
    tagline: "Rolling emerald tea carpets, misty peaks & spice valleys",
    description: "Spend four refreshing days amid velvety Munnar tea plantations, cascading waterfalls, and cloud-kissed mountain passes.",
    image: "/src/assets/images/destinations/munnar.jpg",
    packages: [
      {
        id: "munnar-economy",
        name: "Economy",
        subtitle: "Tea Garden Budget \xB7 4 Days / 3 Nights",
        price: 7500,
        duration: "4 Days / 3 Nights",
        description: "Scenic hill homestay and budget resort stay with breakfast and key Munnar tea-country highlights.",
        features: [
          "3 nights in curated Munnar hill resort",
          "Daily breakfast",
          "Shared coach sightseeing (Tea Museum, Mattupetty Dam)",
          "Echo Point & Blossom Park entry passes",
          "Trip captain coordination"
        ]
      },
      {
        id: "munnar-standard",
        name: "Standard",
        subtitle: "Emerald Estates Retreat \xB7 4 Days / 3 Nights",
        price: 14200,
        duration: "4 Days / 3 Nights",
        isPopular: true,
        description: "4-star tea-valley resort with private AC cab, spice garden tour, Eravikulam National Park, and daily dinner.",
        features: [
          "3 nights at 4-star plantation-view resort",
          "Daily breakfast & Kerala-style dinner",
          "Private AC sedan with chauffeur from Kochi/Coimbatore",
          "Eravikulam National Park, Kundala Lake & Top Station",
          "Guided spice plantation & waterfall walk"
        ]
      },
      {
        id: "munnar-luxury",
        name: "Luxury",
        subtitle: "Mist Canopy Luxury \xB7 4 Days / 3 Nights",
        price: 26e3,
        duration: "4 Days / 3 Nights",
        description: "Five-star mountain sanctuary with infinity valley views, Kolukkumalai sunrise jeep safari, and Ayurvedic spa.",
        features: [
          "3 nights in 5-star luxury tea-estate pool villa",
          "All meals including private estate candlelit dinner",
          "Chauffeured luxury SUV transfers",
          "Kolukkumalai world\u2019s highest tea-estate sunrise 4x4 safari",
          "Traditional Ayurvedic spa therapy & private tea sommelier"
        ]
      }
    ]
  },
  {
    id: "dest-alleppey",
    name: "Alleppey",
    duration: "3 Days / 2 Nights",
    region: "Kerala",
    tagline: "Iconic Kettuvallam houseboats & palm-fringed backwaters",
    description: "Glide across tranquil Vembanad lagoons aboard handcrafted wooden houseboats paired with authentic Kerala hospitality.",
    image: "/src/assets/images/destinations/alleppey.jpg",
    packages: [
      {
        id: "alleppey-economy",
        name: "Economy",
        subtitle: "Backwater Classic \xB7 3 Days / 2 Nights",
        price: 6500,
        duration: "3 Days / 2 Nights",
        description: "Canal-side boutique stay paired with a scenic daytime shikara cruise through narrow Alleppey backwaters.",
        features: [
          "2 nights in Alleppey canal-side resort",
          "Daily traditional Kerala breakfast",
          "3-hour guided daytime shikara backwater cruise",
          "Alleppey Beach sunset & lighthouse visit",
          "Local coordinator support"
        ]
      },
      {
        id: "alleppey-standard",
        name: "Standard",
        subtitle: "Private Houseboat Cruise \xB7 3 Days / 2 Nights",
        price: 13500,
        duration: "3 Days / 2 Nights",
        isPopular: true,
        description: "One night aboard a private AC Kettuvallam houseboat plus one night at a serene backwater resort.",
        features: [
          "1 night private AC Deluxe Houseboat + 1 night lagoon resort",
          "All meals on houseboat including authentic Kerala Sadhya",
          "Private AC sedan pickup & drop transfers",
          "Evening sunset tea & village canal walk",
          "Coir village & Kuttanad paddy-field tour"
        ]
      },
      {
        id: "alleppey-luxury",
        name: "Luxury",
        subtitle: "Royal Lake Houseboat \xB7 3 Days / 2 Nights",
        price: 24500,
        duration: "3 Days / 2 Nights",
        description: "Ultra-luxury upper-deck suite houseboat and 5-star Vembanad lakefront resort with onboard private chef.",
        features: [
          "1 night Premium Glass-Front Suite Houseboat + 1 night 5-star lake resort",
          "Private onboard chef with coastal seafood & gourmet menu",
          "Chauffeured luxury SUV transfers from Kochi airport",
          "Private sunrise kayaking & cultural Kathakali evening",
          "Couple/guest Ayurvedic massage at lakefront spa"
        ]
      }
    ]
  },
  {
    id: "dest-goa",
    name: "Goa",
    duration: "5 Days / 4 Nights",
    region: "Goa",
    tagline: "Golden sunset beaches, Portuguese heritage & coastal luxury",
    description: "Five sun-soaked days balancing vibrant North Goa beaches, historic Old Goa churches, Mandovi cruises, and serene South Goa resorts.",
    image: "/src/assets/images/destinations/goa.jpg",
    packages: [
      {
        id: "goa-economy",
        name: "Economy",
        subtitle: "Coastal Essential \xB7 5 Days / 4 Nights",
        price: 9500,
        duration: "5 Days / 4 Nights",
        description: "Welcoming beach-lane hotel near Calangute/Baga with daily breakfast and North & South Goa sightseeing.",
        features: [
          "4 nights in clean beach-access hotel",
          "Daily breakfast",
          "AC coach North Goa & South Goa full-day tours",
          "Fort Aguada, Baga, Calangute & Basilica of Bom Jesus",
          "Airport/station group transfer"
        ]
      },
      {
        id: "goa-standard",
        name: "Standard",
        subtitle: "Sun & Shore Boutique \xB7 5 Days / 4 Nights",
        price: 18e3,
        duration: "5 Days / 4 Nights",
        isPopular: true,
        description: "4-star boutique beach resort with private AC cab transfers, Mandovi sunset river cruise, and Fontainhas walk.",
        features: [
          "4 nights in 4-star boutique beach resort with pool",
          "Daily breakfast & dinner",
          "Private AC sedan airport transfers & sightseeing",
          "Mandovi River sunset cruise & Old Goa heritage trail",
          "Dudhsagar spice plantation excursion option"
        ]
      },
      {
        id: "goa-luxury",
        name: "Luxury",
        subtitle: "South Goa 5-Star Villa \xB7 5 Days / 4 Nights",
        price: 34e3,
        duration: "5 Days / 4 Nights",
        description: "Five-star beachfront resort in South Goa featuring a private sunset yacht charter, luxury SUV, and beach cabana dining.",
        features: [
          "4 nights at 5-star beachfront resort in South Goa",
          "All-inclusive gourmet breakfast, dining & sunset cocktails",
          "Chauffeured luxury SUV airport & private sightseeing transit",
          "Private 2-hour sunset yacht charter with curated menu",
          "Luxury spa session & reserved beachfront cabana"
        ]
      }
    ]
  },
  {
    id: "dest-coorg",
    name: "Coorg",
    duration: "3 Days / 2 Nights",
    region: "Karnataka",
    tagline: "Misty coffee plantations, Abbey Falls & Kodava hospitality",
    description: "Breathe in aromatic arabica coffee estates, roaring rainforest waterfalls, and golden viewpoints across Karnataka\u2019s Scotland.",
    image: "/src/assets/images/destinations/coorg.jpg",
    packages: [
      {
        id: "coorg-economy",
        name: "Economy",
        subtitle: "Coffee Trail Stay \xB7 3 Days / 2 Nights",
        price: 5800,
        duration: "3 Days / 2 Nights",
        description: "Authentic Coorg coffee-estate homestay in Madikeri with home-style Kodava breakfast and local sightseeing.",
        features: [
          "2 nights in scenic Madikeri estate stay",
          "Daily home-cooked Kodava breakfast",
          "Shared sightseeing (Raja\u2019s Seat, Abbey Falls, Madikeri Fort)",
          "Omkareshwara Temple & local spice market visit",
          "Trip coordinator assistance"
        ]
      },
      {
        id: "coorg-standard",
        name: "Standard",
        subtitle: "Plantation Mist Resort \xB7 3 Days / 2 Nights",
        price: 11200,
        duration: "3 Days / 2 Nights",
        isPopular: true,
        description: "Boutique coffee-plantation resort with private AC cab, Dubare Elephant Camp, Talacauvery, and bonfire evenings.",
        features: [
          "2 nights in boutique plantation resort",
          "Daily breakfast & Kodava bonfire dinner",
          "Private AC sedan transfers & chauffeur",
          "Dubare Elephant Camp, Namdroling Monastery & Abbey Falls",
          "Guided coffee-estate & pepper-vine walk"
        ]
      },
      {
        id: "coorg-luxury",
        name: "Luxury",
        subtitle: "Kodagu Luxury Pool Villa \xB7 3 Days / 2 Nights",
        price: 21500,
        duration: "3 Days / 2 Nights",
        description: "Five-star rainforest & coffee estate pool villa with private Mandalpatti 4x4 jeep expedition and wellness spa.",
        features: [
          "2 nights in 5-star coffee-estate private pool villa",
          "All-inclusive gourmet Kodava & continental dining",
          "Chauffeured luxury SUV transit",
          "Mandalpatti ridge 4x4 sunrise expedition & private plantation tour",
          "Signature wellness spa therapy & riverside picnic"
        ]
      }
    ]
  },
  {
    id: "dest-wayanad",
    name: "Wayanad",
    duration: "3 Days / 2 Nights",
    region: "Kerala",
    tagline: "Emerald rainforest peaks, ancient caves & mist-filled valleys",
    description: "Discover Chembra\u2019s misty heights, prehistoric Edakkal Caves, Soochipara waterfalls, and serene forest hideaways.",
    image: "/src/assets/images/destinations/wayanad.jpg",
    packages: [
      {
        id: "wayanad-economy",
        name: "Economy",
        subtitle: "Forest Foothills Stay \xB7 3 Days / 2 Nights",
        price: 5600,
        duration: "3 Days / 2 Nights",
        description: "Cozy green eco-lodge near Kalpetta with daily breakfast and Wayanad\u2019s signature lakes and viewpoints.",
        features: [
          "2 nights in curated Wayanad eco-lodge",
          "Daily Kerala breakfast",
          "Shared sightseeing (Pookode Lake, Banasura Sagar Dam)",
          "Lakkidi Viewpoint sunset stop",
          "Dedicated trip support"
        ]
      },
      {
        id: "wayanad-standard",
        name: "Standard",
        subtitle: "Chembra Valley Resort \xB7 3 Days / 2 Nights",
        price: 10800,
        duration: "3 Days / 2 Nights",
        isPopular: true,
        description: "Boutique valley-view resort with private AC cab, Edakkal Caves heritage trek, Soochipara Falls, and dinner.",
        features: [
          "2 nights in boutique mountain-view resort",
          "Daily breakfast & regional dinner",
          "Private AC sedan transfers & local sightseeing",
          "Edakkal Caves, Soochipara Waterfalls & Banasura boating",
          "Tea & spice garden guided visit"
        ]
      },
      {
        id: "wayanad-luxury",
        name: "Luxury",
        subtitle: "Rainforest Treehouse Villa \xB7 3 Days / 2 Nights",
        price: 20500,
        duration: "3 Days / 2 Nights",
        description: "Five-star forest treehouse / infinity valley resort with wildlife safari, guided peak trek, and Ayurvedic spa.",
        features: [
          "2 nights in 5-star luxury rainforest treehouse or pool villa",
          "All meals with private lantern forest dining",
          "Chauffeured luxury SUV transfers",
          "Muthanga Wildlife Sanctuary safari & guided nature trail",
          "Private Ayurvedic spa & mist-deck yoga session"
        ]
      }
    ]
  },
  {
    id: "dest-mysore",
    name: "Mysore",
    duration: "2 Days / 1 Night",
    region: "Karnataka",
    tagline: "Illuminated royal palaces, silk heritage & musical fountains",
    description: "Step into royal Wodeyar grandeur with the illuminated Mysore Palace, Chamundi Hills panorama, and Brindavan Gardens.",
    image: "/src/assets/images/destinations/mysore.jpg",
    packages: [
      {
        id: "mysore-economy",
        name: "Economy",
        subtitle: "Heritage City Essential \xB7 2 Days / 1 Night",
        price: 3800,
        duration: "2 Days / 1 Night",
        description: "Clean central hotel stay near Mysore Palace with breakfast and essential royal heritage sightseeing.",
        features: [
          "1 night in central Mysore heritage-zone hotel",
          "Daily South Indian breakfast",
          "Mysore Palace & Chamundi Hill Temple tour",
          "St. Philomena\u2019s Cathedral & Devaraja Market walk",
          "Local coordinator support"
        ]
      },
      {
        id: "mysore-standard",
        name: "Standard",
        subtitle: "Royal Palace & Brindavan \xB7 2 Days / 1 Night",
        price: 7200,
        duration: "2 Days / 1 Night",
        isPopular: true,
        description: "4-star boutique stay with private AC cab, illuminated Palace evening tour, Mysore Zoo, and Brindavan Gardens.",
        features: [
          "1 night in 4-star boutique hotel",
          "Breakfast & royal Mysore thali dinner",
          "Private AC sedan for full 2-day heritage circuit",
          "Mysore Palace, Brindavan Musical Fountains & Mysore Zoo",
          "Mysore silk & sandalwood craft showroom visit"
        ]
      },
      {
        id: "mysore-luxury",
        name: "Luxury",
        subtitle: "Maharaja Pavilion Stay \xB7 2 Days / 1 Night",
        price: 14500,
        duration: "2 Days / 1 Night",
        description: "Heritage luxury palace-hotel suite with private historian guide, chauffeured SUV, and Srirangapatna royal excursion.",
        features: [
          "1 night in 5-star heritage palace hotel",
          "Royal gourmet dining & high tea overlooking palace lawns",
          "Chauffeured luxury SUV throughout stay",
          "Private licensed heritage curator at Mysore Palace & Srirangapatna",
          "VIP seating at Brindavan evening fountain show"
        ]
      }
    ]
  },
  {
    id: "dest-rameswaram",
    name: "Rameswaram",
    duration: "2 Days / 1 Night",
    region: "Tamil Nadu",
    tagline: "Sacred temple corridors, Pamban sea bridge & Dhanushkodi sands",
    description: "Journey across the iconic Pamban sea bridge to sacred Ramanathaswamy corridors, tranquil lagoons, and Land\u2019s End at Dhanushkodi.",
    image: "/src/assets/images/destinations/rameswaram.jpg",
    packages: [
      {
        id: "rameswaram-economy",
        name: "Economy",
        subtitle: "Pilgrim Comfort Stay \xB7 2 Days / 1 Night",
        price: 3900,
        duration: "2 Days / 1 Night",
        description: "Clean pilgrim-friendly hotel near the temple with morning breakfast and guided temple & Pamban visit.",
        features: [
          "1 night near Ramanathaswamy Temple",
          "Daily pure vegetarian breakfast",
          "Agni Theertham & 22-well temple visit assistance",
          "Pamban Bridge photo-point & Dr. Kalam Memorial transfer",
          "Local trip captain support"
        ]
      },
      {
        id: "rameswaram-standard",
        name: "Standard",
        subtitle: "Pamban & Dhanushkodi \xB7 2 Days / 1 Night",
        price: 7500,
        duration: "2 Days / 1 Night",
        isPopular: true,
        description: "3-star sea-view hotel with private AC cab, Dhanushkodi Ram Setu sunset excursion, and comfortable temple darshan.",
        features: [
          "1 night in 3-star sea-breeze hotel",
          "Daily breakfast & regional dinner",
          "Private AC sedan transfers & local sightseeing",
          "Dhanushkodi Arichal Munai excursion & Pamban Bridge tour",
          "Ramanathaswamy Temple, Gandhamadhana Parvatham & Kalam Memorial"
        ]
      },
      {
        id: "rameswaram-luxury",
        name: "Luxury",
        subtitle: "Coastal Sanctuary Retreat \xB7 2 Days / 1 Night",
        price: 14800,
        duration: "2 Days / 1 Night",
        description: "Luxury oceanfront island resort with VIP temple escort, private luxury SUV, and serene Gulf of Mannar sunset dining.",
        features: [
          "1 night in luxury beachfront island resort",
          "All meals with bespoke coastal & satvik dining options",
          "Chauffeured luxury SUV transfers",
          "Dedicated priority darshan coordinator & temple historian",
          "Private sunrise/sunset Dhanushkodi & coral-coast tour"
        ]
      }
    ]
  },
  {
    id: "dest-kanyakumari",
    name: "Kanyakumari",
    duration: "2 Days / 1 Night",
    region: "Tamil Nadu",
    tagline: "Tri-ocean sunrise confluence, Vivekananda Rock & coastal forts",
    description: "Witness sunrise and sunset over the confluence of three seas, ferry to Vivekananda Rock Memorial, and explore coastal heritage.",
    image: "/src/assets/images/destinations/kanyakumari.jpg",
    packages: [
      {
        id: "kanyakumari-economy",
        name: "Economy",
        subtitle: "Sunrise Shore Stay \xB7 2 Days / 1 Night",
        price: 3900,
        duration: "2 Days / 1 Night",
        description: "Coastal hotel within walking distance of Triveni Sangam sunrise point with breakfast and ferry assistance.",
        features: [
          "1 night in clean coastal hotel near Sunrise Point",
          "Daily South Indian breakfast",
          "Vivekananda Rock Memorial & Thiruvalluvar Statue ferry guidance",
          "Triveni Sangam, Gandhi Mandapam & Sunset Point visit",
          "Trip support desk"
        ]
      },
      {
        id: "kanyakumari-standard",
        name: "Standard",
        subtitle: "Oceanfront Confluence \xB7 2 Days / 1 Night",
        price: 7600,
        duration: "2 Days / 1 Night",
        isPopular: true,
        description: "Sea-facing boutique hotel with private AC cab, Padmanabhapuram wooden palace tour, and sunrise sea-deck breakfast.",
        features: [
          "1 night in sea-facing boutique hotel",
          "Daily breakfast & coastal dinner",
          "Private AC sedan transfers & sightseeing",
          "Vivekananda Rock ferry + Padmanabhapuram Palace & Vattakottai Fort",
          "Sunset Viewpoint & Suchindram Temple excursion"
        ]
      },
      {
        id: "kanyakumari-luxury",
        name: "Luxury",
        subtitle: "Cape Comorin Luxury Suite \xB7 2 Days / 1 Night",
        price: 15200,
        duration: "2 Days / 1 Night",
        description: "Oceanfront luxury suite overlooking the Indian Ocean with chauffeured SUV, priority ferry, and private sunrise dining.",
        features: [
          "1 night in luxury oceanfront suite",
          "All meals with private sunrise sea-terrace breakfast",
          "Chauffeured luxury SUV transfers",
          "Priority Vivekananda Rock boat tickets & private heritage guide",
          "Vattakottai coastal fort & Muttom beach sunset experience"
        ]
      }
    ]
  }
];

// server/citySeed.ts
var INITIAL_CITIES = [
  {
    id: "city-chennai",
    name: "Chennai",
    state: "Tamil Nadu",
    venues: [
      { id: "ven-ch-1", name: "ITC Grand Chola", type: "Luxury Hotel & Ballroom", address: "Guindy, Chennai" },
      { id: "ven-ch-2", name: "Taj Coromandel", type: "Five-Star Heritage Hotel", address: "Nungambakkam, Chennai" },
      { id: "ven-ch-3", name: "The Leela Palace Chennai", type: "Seafront Luxury Palace", address: "Adyar Seaface, Chennai" },
      { id: "ven-ch-4", name: "Chennai Trade Centre", type: "Grand Convention Centre", address: "Nandambakkam, Chennai" },
      { id: "ven-ch-5", name: "Nehru Indoor Stadium", type: "Concert & Arena Venue", address: "Periyamet, Chennai" },
      { id: "ven-ch-6", name: "Confluence Banquets & Resort", type: "Wedding & Resort Lawn", address: "ECR, Chennai" }
    ]
  },
  {
    id: "city-coimbatore",
    name: "Coimbatore",
    state: "Tamil Nadu",
    venues: [
      { id: "ven-cb-1", name: "Le Meridien Coimbatore", type: "Luxury Hotel & Convention", address: "Neelambur, Coimbatore" },
      { id: "ven-cb-2", name: "Vivanta Coimbatore", type: "Upscale Hotel & Banquet", address: "Race Course Road, Coimbatore" },
      { id: "ven-cb-3", name: "CODISSIA Trade Fair Complex", type: "Mega Exhibition & Concert Hall", address: "Avinashi Road, Coimbatore" },
      { id: "ven-cb-4", name: "The Residency Towers", type: "Ballroom & Corporate Gala", address: "Avinashi Road, Coimbatore" },
      { id: "ven-cb-5", name: "Jenneys Residency", type: "Wedding & Reception Hall", address: "Peelamedu, Coimbatore" }
    ]
  },
  {
    id: "city-bangalore",
    name: "Bangalore",
    state: "Karnataka",
    venues: [
      { id: "ven-bl-1", name: "Taj West End", type: "Heritage Garden Luxury", address: "Race Course Road, Bengaluru" },
      { id: "ven-bl-2", name: "The Leela Palace Bengaluru", type: "Royal Ballroom", address: "HAL Old Airport Road, Bengaluru" },
      { id: "ven-bl-3", name: "Palace Grounds Royal Pavilions", type: "Grand Wedding & Music Grounds", address: "Sadashivanagar, Bengaluru" },
      { id: "ven-bl-4", name: "Sheraton Grand Whitefield", type: "Convention & Gala Centre", address: "Whitefield, Bengaluru" },
      { id: "ven-bl-5", name: "Jayamahal Palace Hotel", type: "Heritage Lawn & Celebrations", address: "Jayamahal Road, Bengaluru" }
    ]
  },
  {
    id: "city-hyderabad",
    name: "Hyderabad",
    state: "Telangana",
    venues: [
      { id: "ven-hy-1", name: "Taj Falaknuma Palace", type: "Royal Heritage Palace", address: "Falaknuma, Hyderabad" },
      { id: "ven-hy-2", name: "HICC Novotel Convention Centre", type: "International Arena & Gala", address: "Madhapur, Hyderabad" },
      { id: "ven-hy-3", name: "Park Hyatt Hyderabad", type: "Luxury Ballroom", address: "Banjara Hills, Hyderabad" },
      { id: "ven-hy-4", name: "The Golkonda Resorts & Spa", type: "Outdoor Garden Resort", address: "Gandipet, Hyderabad" },
      { id: "ven-hy-5", name: "Hitex Exhibition Centre", type: "Large Concert & Trade Venue", address: "Izzat Nagar, Hyderabad" }
    ]
  },
  {
    id: "city-mumbai",
    name: "Mumbai",
    state: "Maharashtra",
    venues: [
      { id: "ven-mu-1", name: "Taj Lands End", type: "Seafront Luxury Ballroom", address: "Bandra West, Mumbai" },
      { id: "ven-mu-2", name: "Jio World Convention Centre", type: "Mega Convention & Concert Hall", address: "BKC, Mumbai" },
      { id: "ven-mu-3", name: "The Taj Mahal Palace", type: "Heritage Luxury Icon", address: "Colaba, Mumbai" },
      { id: "ven-mu-4", name: "Royal Western India Turf Club", type: "Open-Air Gala Lawns", address: "Mahalaxmi, Mumbai" },
      { id: "ven-mu-5", name: "Four Seasons Hotel Worli", type: "Intimate Luxury Celebration", address: "Worli, Mumbai" }
    ]
  },
  {
    id: "city-delhi",
    name: "Delhi",
    state: "Delhi NCR",
    venues: [
      { id: "ven-dl-1", name: "Taj Palace New Delhi", type: "Diplomatic Luxury Ballroom", address: "Chanakyapuri, New Delhi" },
      { id: "ven-dl-2", name: "The Leela Ambience Convention Hotel", type: "Grand Wedding & Expo Hall", address: "CBD Shahdara, Delhi" },
      { id: "ven-dl-3", name: "Chhatarpur Heritage Farmhouses", type: "Designer Outdoor Wedding Lawns", address: "Chhatarpur, New Delhi" },
      { id: "ven-dl-4", name: "Indira Gandhi Arena", type: "Large-Scale Music Concert Arena", address: "ITO, New Delhi" },
      { id: "ven-dl-5", name: "Roseate House Aerocity", type: "Boutique Ballroom & Rooftop", address: "Aerocity, New Delhi" }
    ]
  },
  {
    id: "city-madurai",
    name: "Madurai",
    state: "Tamil Nadu",
    venues: [
      { id: "ven-md-1", name: "Heritage Madurai", type: "Luxury Courtyard Resort", address: "Melakkal Main Road, Madurai" },
      { id: "ven-md-2", name: "Courtyard by Marriott Madurai", type: "Upscale Banquet & Gala", address: "Alagar Kovil Main Road, Madurai" },
      { id: "ven-md-3", name: "Tamukkam Convention Grounds", type: "Concert & Cultural Grounds", address: "Tallakulam, Madurai" },
      { id: "ven-md-4", name: "Velammal Convention Centre", type: "Grand Wedding Hall", address: "Ring Road, Madurai" },
      { id: "ven-md-5", name: "Poppys Hotel Convention Hall", type: "Executive Banquet Hall", address: "Mattuthavani, Madurai" }
    ]
  },
  {
    id: "city-trichy",
    name: "Trichy",
    state: "Tamil Nadu",
    venues: [
      { id: "ven-tr-1", name: "Courtyard by Marriott Tiruchirappalli", type: "Luxury Hotel & Ballroom", address: "Collector Office Road, Trichy" },
      { id: "ven-tr-2", name: "Sangam Hotel Lawn & Hall", type: "Classic Heritage Garden Venue", address: "Cantonment, Trichy" },
      { id: "ven-tr-3", name: "SRM Hotel Convention Centre", type: "Grand Event & Banquet Hall", address: "Khajamalai, Trichy" },
      { id: "ven-tr-4", name: "Kalaiarangam Auditorium", type: "Concert & Stage Auditorium", address: "Cantonment, Trichy" },
      { id: "ven-tr-5", name: "Grand Gardenia Banquet", type: "Wedding & Party Hall", address: "Mannarpuram, Trichy" }
    ]
  },
  {
    id: "city-kochi",
    name: "Kochi",
    state: "Kerala",
    venues: [
      { id: "ven-ko-1", name: "Grand Hyatt Kochi Bolgatty", type: "Backwater Luxury Convention", address: "Bolgatty Island, Kochi" },
      { id: "ven-ko-2", name: "Le Meridien Kochi", type: "Waterfront Ballroom & Grounds", address: "Maradu, Kochi" },
      { id: "ven-ko-3", name: "Taj Malabar Resort & Spa", type: "Heritage Harbour Venue", address: "Willingdon Island, Kochi" }
    ]
  },
  {
    id: "city-goa",
    name: "Goa",
    state: "Goa",
    venues: [
      { id: "ven-ga-1", name: "Taj Exotica Resort & Spa", type: "Beachfront Wedding Resort", address: "Benaulim, South Goa" },
      { id: "ven-ga-2", name: "W Goa Vagator Cliffs", type: "Sunset Party & Concert Deck", address: "Vagator, North Goa" },
      { id: "ven-ga-3", name: "ITC Grand Goa Resort & Spa", type: "Coastal Village Luxury Lawns", address: "Arossim Beach, Goa" }
    ]
  }
];

// server/store.ts
function cloneData(value) {
  return structuredClone(value);
}
var CURRENT_CATALOG_VERSION = 2;
function deduplicatePlans(plans) {
  const seenIds = /* @__PURE__ */ new Set();
  const seenNames = /* @__PURE__ */ new Set();
  const unique = [];
  for (const plan of plans) {
    const normId = (plan.id || "").trim().toLowerCase();
    const normName = (plan.name || "").trim().toLowerCase();
    if (!normId || !normName || seenIds.has(normId) || seenNames.has(normName)) {
      continue;
    }
    seenIds.add(normId);
    seenNames.add(normName);
    unique.push(plan);
  }
  return unique;
}
function deduplicateDestinations(list) {
  const seenIds = /* @__PURE__ */ new Set();
  const seenNames = /* @__PURE__ */ new Set();
  const unique = [];
  for (const dest of list) {
    const normId = dest.id.trim().toLowerCase();
    const normName = dest.name.trim().toLowerCase();
    if (!normId || !normName || seenIds.has(normId) || seenNames.has(normName)) {
      continue;
    }
    seenIds.add(normId);
    seenNames.add(normName);
    unique.push(dest);
  }
  return unique;
}
var EventNestStore = class {
  constructor(options = {}) {
    this.supabaseConnected = false;
    this.supabaseError = null;
    this.dbPath = options.dbPath === void 0 ? null : options.dbPath;
    this.supabase = options.supabase ?? null;
    this.catalogVersion = CURRENT_CATALOG_VERSION;
    this.services = cloneData(INITIAL_SERVICES);
    this.destinations = deduplicateDestinations(cloneData(INITIAL_TRAVEL_DESTINATIONS));
    this.cities = cloneData(INITIAL_CITIES);
    this.users = [];
    this.customizations = [];
    this.serviceCustomizations = [];
    this.concerts = [];
    this.bookings = [];
    this.tickets = [];
    this.inquiries = [];
    this.scanLogs = [];
    this.officeSettings = cloneData(DEFAULT_OFFICE_SETTINGS);
    if (this.dbPath) {
      this.loadFromDisk();
    }
    this.syncTravelServiceSummary();
  }
  loadFromDisk() {
    if (!this.dbPath) return;
    try {
      if (!fs.existsSync(this.dbPath)) {
        this.persistToDisk();
        return;
      }
      const raw = fs.readFileSync(this.dbPath, "utf8");
      const parsed = JSON.parse(raw);
      const diskVersion = typeof parsed.catalogVersion === "number" ? parsed.catalogVersion : 1;
      if (Array.isArray(parsed.destinations) && parsed.destinations.length > 0) {
        this.destinations = deduplicateDestinations(parsed.destinations);
      }
      if (Array.isArray(parsed.cities) && parsed.cities.length > 0) {
        this.cities = parsed.cities;
      }
      if (Array.isArray(parsed.users)) {
        this.users = parsed.users;
      }
      if (Array.isArray(parsed.customizations)) {
        this.customizations = parsed.customizations;
      }
      if (Array.isArray(parsed.serviceCustomizations)) {
        this.serviceCustomizations = parsed.serviceCustomizations;
      }
      if (Array.isArray(parsed.concerts)) {
        this.concerts = parsed.concerts;
      }
      if (Array.isArray(parsed.bookings)) {
        this.bookings = parsed.bookings;
      }
      if (Array.isArray(parsed.tickets)) {
        this.tickets = parsed.tickets;
      }
      if (Array.isArray(parsed.inquiries)) {
        this.inquiries = parsed.inquiries;
      }
      if (Array.isArray(parsed.scanLogs)) {
        this.scanLogs = parsed.scanLogs;
      }
      if (parsed.officeSettings && typeof parsed.officeSettings === "object") {
        this.officeSettings = {
          ...DEFAULT_OFFICE_SETTINGS,
          ...parsed.officeSettings,
          latitude: Number.isFinite(Number(parsed.officeSettings.latitude)) ? Number(parsed.officeSettings.latitude) : DEFAULT_OFFICE_SETTINGS.latitude,
          longitude: Number.isFinite(Number(parsed.officeSettings.longitude)) ? Number(parsed.officeSettings.longitude) : DEFAULT_OFFICE_SETTINGS.longitude
        };
      }
      if (diskVersion >= CURRENT_CATALOG_VERSION && Array.isArray(parsed.services) && parsed.services.length > 0) {
        this.services = parsed.services.map((svc) => {
          const imgs = Array.isArray(svc.images) && svc.images.length > 0 ? svc.images : [svc.image];
          return {
            ...svc,
            image: svc.image || imgs[0] || "",
            images: imgs.filter(Boolean),
            plans: deduplicatePlans(Array.isArray(svc.plans) ? svc.plans : [])
          };
        });
        this.catalogVersion = diskVersion;
      } else {
        const existingTravel = Array.isArray(parsed.services) ? parsed.services.find((s) => s.id === "travel") : void 0;
        this.services = cloneData(INITIAL_SERVICES).map(
          (svc) => svc.id === "travel" && existingTravel ? { ...svc, ...existingTravel } : svc
        );
        this.catalogVersion = CURRENT_CATALOG_VERSION;
        this.persistToDisk();
      }
    } catch {
      this.persistToDisk();
    }
  }
  buildSnapshot() {
    return {
      services: cloneData(this.services),
      destinations: cloneData(this.destinations),
      cities: cloneData(this.cities),
      users: cloneData(this.users),
      customizations: cloneData(this.customizations),
      serviceCustomizations: cloneData(this.serviceCustomizations),
      concerts: cloneData(this.concerts),
      bookings: cloneData(this.bookings),
      tickets: cloneData(this.tickets),
      inquiries: cloneData(this.inquiries),
      scanLogs: cloneData(this.scanLogs),
      officeSettings: cloneData(this.officeSettings)
    };
  }
  getDatabaseStatus() {
    return {
      mode: this.supabase?.mode ?? "local-only",
      connected: this.supabaseConnected,
      canWrite: Boolean(this.supabase?.canWrite),
      supabaseUrl: this.supabase?.url ?? null,
      lastError: this.supabaseError
    };
  }
  async initFromSupabase() {
    if (!this.supabase || !this.supabase.isConfigured) {
      return;
    }
    try {
      const loaded = await this.supabase.loadSnapshot();
      if (loaded.services && loaded.services.length > 0) {
        this.services = loaded.services.map((svc) => {
          const imgs = Array.isArray(svc.images) && svc.images.length > 0 ? svc.images : [svc.image];
          return {
            ...svc,
            image: svc.image || imgs[0] || "",
            images: imgs.filter(Boolean),
            plans: deduplicatePlans(Array.isArray(svc.plans) ? svc.plans : [])
          };
        });
      }
      if (loaded.destinations && loaded.destinations.length > 0) {
        this.destinations = deduplicateDestinations(loaded.destinations);
      }
      if (loaded.cities && loaded.cities.length > 0) {
        this.cities = loaded.cities;
      }
      if (loaded.concerts) {
        this.concerts = loaded.concerts;
      }
      if (loaded.officeSettings) {
        this.officeSettings = loaded.officeSettings;
      }
      if (this.supabase.canWrite) {
        if (loaded.users) this.users = loaded.users;
        if (loaded.bookings) this.bookings = loaded.bookings;
        if (loaded.tickets) this.tickets = loaded.tickets;
        if (loaded.inquiries) this.inquiries = loaded.inquiries;
        if (loaded.customizations) this.customizations = loaded.customizations;
        if (loaded.serviceCustomizations) {
          this.serviceCustomizations = loaded.serviceCustomizations;
        }
        if (loaded.scanLogs) this.scanLogs = loaded.scanLogs;
      }
      this.syncTravelServiceSummary();
      this.supabaseConnected = true;
      this.supabaseError = null;
      this.writeDiskOnly();
    } catch (err) {
      this.supabaseConnected = false;
      this.supabaseError = err instanceof Error ? err.message : "Unable to connect to Supabase.";
      console.error("Supabase initial sync warning:", this.supabaseError);
    }
  }
  writeDiskOnly() {
    if (!this.dbPath) return;
    try {
      fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
      const payload = {
        catalogVersion: this.catalogVersion,
        ...this.buildSnapshot()
      };
      fs.writeFileSync(this.dbPath, JSON.stringify(payload, null, 2), "utf8");
    } catch {
    }
  }
  persistToDisk() {
    this.writeDiskOnly();
    if (this.supabase?.canWrite) {
      void this.supabase.persistSnapshot(this.buildSnapshot()).then(() => {
        this.supabaseConnected = true;
        this.supabaseError = null;
      }).catch((err) => {
        this.supabaseError = err instanceof Error ? err.message : "Supabase write sync failed.";
        console.error("Supabase background sync error:", this.supabaseError);
      });
    }
  }
  syncTravelServiceSummary() {
    const allPrices = this.destinations.flatMap((d) => d.packages.map((p) => p.price));
    const minPrice = allPrices.length > 0 ? Math.min(...allPrices) : 0;
    this.services = this.services.map(
      (svc) => svc.id === "travel" ? {
        ...svc,
        plans: [],
        startingPrice: minPrice,
        image: this.destinations[0]?.image || IMAGES.travel
      } : svc
    );
  }
  getPublicStorefront() {
    return {
      services: cloneData(this.services),
      destinations: cloneData(this.destinations),
      cities: cloneData(this.cities),
      concerts: cloneData(this.concerts),
      // Never expose other customers' bookings or tickets on unauthenticated public endpoints
      bookings: [],
      tickets: [],
      officeSettings: cloneData(this.officeSettings),
      stats: {
        activeBookingsCount: this.bookings.filter((b) => b.status !== "cancelled").length,
        bookedSeatsCount: this.tickets.reduce((sum, t) => sum + t.seatIds.length, 0)
      }
    };
  }
  getAdminDashboard() {
    return {
      services: cloneData(this.services),
      destinations: cloneData(this.destinations),
      cities: cloneData(this.cities),
      customizations: cloneData(this.customizations),
      serviceCustomizations: cloneData(this.serviceCustomizations),
      concerts: cloneData(this.concerts),
      bookings: cloneData(this.bookings),
      tickets: cloneData(this.tickets),
      inquiries: cloneData(this.inquiries),
      scanLogs: cloneData(this.scanLogs),
      officeSettings: cloneData(this.officeSettings)
    };
  }
  // --- Customer Auth & Strictly Scoped User Orders ---
  registerCustomer(input) {
    const cleanName = input.name?.trim() || "";
    const cleanEmail = input.email?.trim().toLowerCase() || "";
    const cleanPhone = input.phone?.trim() || "";
    const password = input.password || "";
    if (cleanName.length < 2) {
      return { ok: false, error: "Please enter your full name.", statusCode: 400 };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { ok: false, error: "Please enter a valid email address.", statusCode: 400 };
    }
    if (cleanPhone && !isStrictTenDigitPhone(cleanPhone)) {
      return { ok: false, error: "Phone number must be strictly 10 digits.", statusCode: 400 };
    }
    if (password.length < 6) {
      return { ok: false, error: "Password must be at least 6 characters.", statusCode: 400 };
    }
    if (this.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
      return {
        ok: false,
        error: "An account with this email already exists. Please sign in instead.",
        statusCode: 409
      };
    }
    const userRecord = {
      id: `USR-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5)}`,
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      passwordHash: hashPassword(password),
      createdAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    this.users = [userRecord, ...this.users];
    this.persistToDisk();
    const { passwordHash: _omitted, ...publicUser } = userRecord;
    return { ok: true, user: cloneData(publicUser) };
  }
  authenticateCustomer(input) {
    const cleanEmail = input.email?.trim().toLowerCase() || "";
    const password = input.password || "";
    if (!cleanEmail || !password) {
      return { ok: false, error: "Email and password are required.", statusCode: 400 };
    }
    const found = this.users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (!found || !verifyPassword(password, found.passwordHash)) {
      return { ok: false, error: "Invalid email or password.", statusCode: 401 };
    }
    const { passwordHash: _omitted, ...publicUser } = found;
    return { ok: true, user: cloneData(publicUser) };
  }
  findCustomerById(userId) {
    const found = this.users.find((u) => u.id === userId);
    if (!found) return null;
    const { passwordHash: _omitted, ...publicUser } = found;
    return cloneData(publicUser);
  }
  getCustomerOrders(userId, email) {
    const normEmail = email.trim().toLowerCase();
    return {
      bookings: cloneData(
        this.bookings.filter(
          (b) => b.userId === userId || b.customerEmail.trim().toLowerCase() === normEmail
        )
      ),
      tickets: cloneData(
        this.tickets.filter(
          (t) => t.userId === userId || t.holderEmail.trim().toLowerCase() === normEmail
        )
      ),
      customizations: cloneData(
        this.customizations.filter(
          (c) => c.userId === userId || c.customerEmail.trim().toLowerCase() === normEmail
        )
      ),
      serviceCustomizations: cloneData(
        this.serviceCustomizations.filter(
          (c) => c.userId === userId || c.customerEmail.trim().toLowerCase() === normEmail
        )
      )
    };
  }
  // --- Cities & Venue Suggestions Management ---
  getCities() {
    return cloneData(this.cities);
  }
  addCity(input) {
    const name = input.name?.trim() || "";
    if (name.length < 2) {
      return { ok: false, error: "City name must be at least 2 characters.", statusCode: 400 };
    }
    if (this.cities.some((c) => c.name.trim().toLowerCase() === name.toLowerCase())) {
      return { ok: false, error: `City "${name}" already exists.`, statusCode: 409 };
    }
    const created = {
      id: `city-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}-${Date.now().toString().slice(-3)}`,
      name,
      state: input.state?.trim() || "India",
      venues: []
    };
    this.cities = [...this.cities, created];
    this.persistToDisk();
    return { ok: true, city: cloneData(created) };
  }
  updateCity(cityId, updates) {
    const city = this.cities.find((c) => c.id === cityId);
    if (!city) return { ok: false, error: "City not found.", statusCode: 404 };
    if (typeof updates.name === "string" && updates.name.trim()) {
      const nextName = updates.name.trim();
      if (this.cities.some(
        (c) => c.id !== cityId && c.name.trim().toLowerCase() === nextName.toLowerCase()
      )) {
        return { ok: false, error: `City "${nextName}" already exists.`, statusCode: 409 };
      }
      city.name = nextName;
    }
    if (typeof updates.state === "string") {
      city.state = updates.state.trim() || city.state;
    }
    this.persistToDisk();
    return { ok: true, city: cloneData(city) };
  }
  deleteCity(cityId) {
    const prev = this.cities.length;
    this.cities = this.cities.filter((c) => c.id !== cityId);
    if (this.cities.length < prev) {
      this.persistToDisk();
      return true;
    }
    return false;
  }
  addVenueToCity(cityId, input) {
    const city = this.cities.find((c) => c.id === cityId);
    if (!city) return { ok: false, error: "City not found.", statusCode: 404 };
    const name = input.name?.trim() || "";
    if (name.length < 2) {
      return { ok: false, error: "Venue name is required.", statusCode: 400 };
    }
    if (city.venues.some((v) => v.name.trim().toLowerCase() === name.toLowerCase())) {
      return { ok: false, error: `Venue "${name}" already exists in ${city.name}.`, statusCode: 409 };
    }
    const venue = {
      id: `ven-${Date.now().toString().slice(-6)}`,
      name,
      type: input.type?.trim() || "Event Venue",
      address: input.address?.trim() || city.name
    };
    city.venues = [...city.venues, venue];
    this.persistToDisk();
    return { ok: true, city: cloneData(city) };
  }
  updateVenueInCity(cityId, venueId, updates) {
    const city = this.cities.find((c) => c.id === cityId);
    if (!city) return { ok: false, error: "City not found.", statusCode: 404 };
    if (!city.venues.some((v) => v.id === venueId)) {
      return { ok: false, error: "Venue not found.", statusCode: 404 };
    }
    city.venues = city.venues.map(
      (v) => v.id === venueId ? {
        ...v,
        name: typeof updates.name === "string" && updates.name.trim() ? updates.name.trim() : v.name,
        type: typeof updates.type === "string" && updates.type.trim() ? updates.type.trim() : v.type,
        address: typeof updates.address === "string" ? updates.address.trim() || void 0 : v.address
      } : v
    );
    this.persistToDisk();
    return { ok: true, city: cloneData(city) };
  }
  deleteVenueFromCity(cityId, venueId) {
    const city = this.cities.find((c) => c.id === cityId);
    if (!city) return null;
    const prev = city.venues.length;
    city.venues = city.venues.filter((v) => v.id !== venueId);
    if (city.venues.length === prev) return null;
    this.persistToDisk();
    return cloneData(city);
  }
  getOfficeSettings() {
    return cloneData(this.officeSettings);
  }
  updateOfficeSettings(input) {
    const nextLat = Number(input.latitude);
    const nextLng = Number(input.longitude);
    this.officeSettings = {
      officeName: typeof input.officeName === "string" && input.officeName.trim() ? input.officeName.trim() : this.officeSettings.officeName,
      address: typeof input.address === "string" && input.address.trim() ? input.address.trim() : this.officeSettings.address,
      latitude: Number.isFinite(nextLat) && nextLat >= -90 && nextLat <= 90 ? Number(nextLat.toFixed(6)) : this.officeSettings.latitude,
      longitude: Number.isFinite(nextLng) && nextLng >= -180 && nextLng <= 180 ? Number(nextLng.toFixed(6)) : this.officeSettings.longitude,
      phone: typeof input.phone === "string" && input.phone.trim() ? input.phone.trim() : this.officeSettings.phone,
      email: typeof input.email === "string" && input.email.trim() ? input.email.trim() : this.officeSettings.email,
      hours: typeof input.hours === "string" && input.hours.trim() ? input.hours.trim() : this.officeSettings.hours,
      updatedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    this.persistToDisk();
    return cloneData(this.officeSettings);
  }
  // --- Travel Destinations & Packages CRUD ---
  getDestinations() {
    return cloneData(this.destinations);
  }
  addDestination(input) {
    const name = input?.name?.trim();
    const duration = input?.duration?.trim();
    if (!name || !duration) {
      return { ok: false, error: "Destination name and duration are required.", statusCode: 400 };
    }
    const exists = this.destinations.some(
      (d) => d.name.trim().toLowerCase() === name.toLowerCase()
    );
    if (exists) {
      return {
        ok: false,
        error: `Destination "${name}" already exists. Duplicate destinations are not allowed.`,
        statusCode: 409
      };
    }
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const id = `dest-${slug || Date.now()}`;
    const image = input.image?.trim() || IMAGES.travel;
    const destination = {
      id,
      name,
      duration,
      region: input.region?.trim() || "South India",
      tagline: input.tagline?.trim() || `Curated ${name} getaway (${duration})`,
      description: input.description?.trim() || `Explore ${name} across ${duration} with curated stays, transfers, and sightseeing.`,
      image,
      packages: [
        {
          id: `${slug}-economy`,
          name: "Economy",
          subtitle: `${name} Essential \xB7 ${duration}`,
          price: 5500,
          duration,
          description: `Comfortable budget stay in ${name} with daily breakfast and guided local sightseeing.`,
          features: ["Curated budget stay", "Daily breakfast", "Local sightseeing tour"]
        },
        {
          id: `${slug}-standard`,
          name: "Standard",
          subtitle: `${name} Boutique \xB7 ${duration}`,
          price: 10500,
          duration,
          isPopular: true,
          description: `Boutique resort stay in ${name} with breakfast, dinner, and private AC transfers.`,
          features: ["Boutique resort stay", "Breakfast & dinner", "Private AC sedan transfers"]
        },
        {
          id: `${slug}-luxury`,
          name: "Luxury",
          subtitle: `${name} Royal Retreat \xB7 ${duration}`,
          price: 19500,
          duration,
          description: `Five-star luxury retreat in ${name} with gourmet dining and chauffeured SUV.`,
          features: ["5-star luxury resort", "All-inclusive gourmet meals", "Chauffeured luxury SUV"]
        }
      ]
    };
    this.destinations = [...this.destinations, destination];
    this.syncTravelServiceSummary();
    this.persistToDisk();
    return { ok: true, destination: cloneData(destination) };
  }
  updateDestination(destinationId, updates) {
    const dest = this.destinations.find((d) => d.id === destinationId);
    if (!dest) {
      return { ok: false, error: "Destination not found.", statusCode: 404 };
    }
    if (typeof updates.name === "string" && updates.name.trim()) {
      const nextName = updates.name.trim();
      const duplicate = this.destinations.some(
        (d) => d.id !== destinationId && d.name.trim().toLowerCase() === nextName.toLowerCase()
      );
      if (duplicate) {
        return {
          ok: false,
          error: `Another destination named "${nextName}" already exists.`,
          statusCode: 409
        };
      }
      dest.name = nextName;
    }
    if (typeof updates.duration === "string" && updates.duration.trim()) {
      dest.duration = updates.duration.trim();
    }
    if (typeof updates.region === "string" && updates.region.trim()) {
      dest.region = updates.region.trim();
    }
    if (typeof updates.tagline === "string" && updates.tagline.trim()) {
      dest.tagline = updates.tagline.trim();
    }
    if (typeof updates.description === "string" && updates.description.trim()) {
      dest.description = updates.description.trim();
    }
    if (typeof updates.image === "string" && updates.image.trim()) {
      dest.image = updates.image.trim();
    }
    this.syncTravelServiceSummary();
    this.persistToDisk();
    return { ok: true, destination: cloneData(dest) };
  }
  deleteDestination(destinationId) {
    const prevLen = this.destinations.length;
    this.destinations = this.destinations.filter((d) => d.id !== destinationId);
    if (this.destinations.length < prevLen) {
      this.syncTravelServiceSummary();
      this.persistToDisk();
      return true;
    }
    return false;
  }
  addDestinationPackage(destinationId, input) {
    const dest = this.destinations.find((d) => d.id === destinationId);
    if (!dest || !input.name?.trim()) return null;
    const newPkg = {
      id: `${destinationId.replace(/^dest-/, "")}-${Date.now().toString().slice(-5)}`,
      name: input.name.trim(),
      subtitle: input.subtitle?.trim() || `${dest.name} \xB7 ${input.duration?.trim() || dest.duration}`,
      price: Math.max(500, Math.round(Number(input.price) || 5e3)),
      duration: input.duration?.trim() || dest.duration,
      isPopular: Boolean(input.isPopular),
      description: input.description?.trim() || `${input.name.trim()} package for ${dest.name}.`,
      features: Array.isArray(input.features) && input.features.length > 0 ? input.features.map((f) => f.trim()).filter(Boolean) : ["Curated stay & breakfast", "Local sightseeing transfers"]
    };
    if (newPkg.isPopular) {
      dest.packages = dest.packages.map((p) => ({ ...p, isPopular: false }));
    }
    dest.packages = [...dest.packages, newPkg];
    this.syncTravelServiceSummary();
    this.persistToDisk();
    return cloneData(dest);
  }
  updateDestinationPackage(destinationId, packageId, updates) {
    const dest = this.destinations.find((d) => d.id === destinationId);
    if (!dest) return null;
    if (!dest.packages.some((p) => p.id === packageId)) return null;
    dest.packages = dest.packages.map((pkg) => {
      if (pkg.id === packageId) {
        return {
          ...pkg,
          name: typeof updates.name === "string" && updates.name.trim() ? updates.name.trim() : pkg.name,
          subtitle: typeof updates.subtitle === "string" && updates.subtitle.trim() ? updates.subtitle.trim() : pkg.subtitle,
          price: typeof updates.price === "number" && Number.isFinite(updates.price) ? Math.max(500, Math.round(updates.price)) : pkg.price,
          duration: typeof updates.duration === "string" && updates.duration.trim() ? updates.duration.trim() : pkg.duration,
          description: typeof updates.description === "string" && updates.description.trim() ? updates.description.trim() : pkg.description,
          isPopular: typeof updates.isPopular === "boolean" ? updates.isPopular : pkg.isPopular,
          features: Array.isArray(updates.features) && updates.features.length > 0 ? updates.features.map((f) => f.trim()).filter(Boolean) : pkg.features
        };
      }
      return updates.isPopular ? { ...pkg, isPopular: false } : pkg;
    });
    this.syncTravelServiceSummary();
    this.persistToDisk();
    return cloneData(dest);
  }
  deleteDestinationPackage(destinationId, packageId) {
    const dest = this.destinations.find((d) => d.id === destinationId);
    if (!dest) return null;
    const prevLen = dest.packages.length;
    dest.packages = dest.packages.filter((p) => p.id !== packageId);
    if (dest.packages.length === prevLen) return null;
    this.syncTravelServiceSummary();
    this.persistToDisk();
    return cloneData(dest);
  }
  // --- Travel Customization Requests ---
  addTravelCustomization(input) {
    if (!input?.destinationId || !input?.packageId || !input?.preferredDate?.trim() || !input?.customerName?.trim() || !input?.customerEmail?.trim() || !input?.customerPhone?.trim()) {
      return {
        ok: false,
        error: "Destination, package, travel date, and customer contact details are required.",
        statusCode: 400
      };
    }
    if (!isStrictTenDigitPhone(input.customerPhone)) {
      return {
        ok: false,
        error: "Mobile number must be strictly 10 digits.",
        statusCode: 400
      };
    }
    const dest = this.destinations.find((d) => d.id === input.destinationId);
    if (!dest) {
      return { ok: false, error: "Selected travel destination not found.", statusCode: 404 };
    }
    const pkg = dest.packages.find((p) => p.id === input.packageId);
    if (!pkg) {
      return { ok: false, error: "Selected travel package not found.", statusCode: 404 };
    }
    const travellers = Math.max(1, Math.floor(Number(input.travellers) || 1));
    const estimate = calculateTravelCustomizationEstimate({
      basePackagePrice: pkg.price,
      packageName: pkg.name,
      travellers,
      accommodation: input.accommodation,
      transportation: input.transportation,
      additionalSightseeing: input.additionalSightseeing ?? ""
    });
    const request = {
      id: `TRV-Q-${Date.now().toString().slice(-5)}`,
      userId: input.userId || void 0,
      destinationId: dest.id,
      destinationName: dest.name,
      packageId: pkg.id,
      packageName: pkg.name,
      basePackagePrice: pkg.price,
      travellers,
      accommodation: input.accommodation,
      transportation: input.transportation,
      additionalSightseeing: (input.additionalSightseeing ?? "").trim(),
      preferredDate: input.preferredDate.trim(),
      customerName: input.customerName.trim(),
      customerEmail: input.customerEmail.trim(),
      customerPhone: input.customerPhone.trim(),
      notes: input.notes?.trim() || void 0,
      estimatedPrice: estimate.estimatedPrice,
      requiresAdminApproval: estimate.requiresAdminApproval,
      status: "pending_quote",
      createdAt: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)
    };
    this.customizations = [request, ...this.customizations];
    this.persistToDisk();
    return { ok: true, request: cloneData(request) };
  }
  reviewTravelCustomization(id, status, quotedPrice, adminNote) {
    const req = this.customizations.find((c) => c.id === id);
    if (!req) return null;
    req.status = status;
    if (typeof quotedPrice === "number" && Number.isFinite(quotedPrice) && quotedPrice > 0) {
      req.quotedPrice = Math.round(quotedPrice);
    } else if (status === "approved" && req.estimatedPrice) {
      req.quotedPrice = req.estimatedPrice;
    }
    if (typeof adminNote === "string") {
      req.adminNote = adminNote.trim() || void 0;
    }
    this.persistToDisk();
    return cloneData(req);
  }
  // --- Bookings (supports both non-travel services & travel destination packages) ---
  addBooking(input) {
    if (!input || !input.serviceId || !input.planId || !input.customerName?.trim()) {
      return { ok: false, error: "Invalid booking payload." };
    }
    if (!isStrictTenDigitPhone(input.customerPhone || "")) {
      return { ok: false, error: "Mobile number must be strictly 10 digits (10 digits only)." };
    }
    const service = this.services.find((s) => s.id === input.serviceId);
    if (!service) {
      return { ok: false, error: "Selected service does not exist." };
    }
    let planName = input.planName;
    let unitPrice = 0;
    if (service.id === "travel") {
      const destPkg = this.destinations.flatMap((d) => d.packages.map((p) => ({ dest: d, pkg: p }))).find((entry) => entry.pkg.id === input.planId);
      if (!destPkg) {
        return { ok: false, error: "Selected travel destination package does not exist." };
      }
      unitPrice = destPkg.pkg.price;
      planName = input.planName || `${destPkg.dest.name} \xB7 ${destPkg.pkg.name}`;
    } else {
      const plan = service.plans.find((p) => p.id === input.planId);
      if (!plan) {
        return { ok: false, error: "Selected service plan does not exist." };
      }
      unitPrice = plan.price;
      planName = input.planName || plan.name;
    }
    const guestCount = Math.max(1, Math.floor(Number(input.guestCount) || 1));
    const baseTotal = service.isPerPerson ? unitPrice * guestCount : unitPrice;
    const requestedAddonIds = Array.isArray(input.selectedAddonIds) ? Array.from(new Set(input.selectedAddonIds.map((id) => String(id).trim()).filter(Boolean))) : [];
    const availableAddons = service.additionalServices ?? [];
    const matchedAddons = [];
    for (const addonId of requestedAddonIds) {
      const foundAddon = availableAddons.find((a) => a.id === addonId);
      if (foundAddon && !foundAddon.requiresQuote && typeof foundAddon.price === "number" && Number.isFinite(foundAddon.price)) {
        matchedAddons.push({
          id: foundAddon.id,
          name: foundAddon.name,
          price: Math.max(0, Math.round(foundAddon.price))
        });
      }
    }
    const additionalCharges = matchedAddons.reduce((sum, item) => sum + item.price, 0);
    const totalAmount = baseTotal + additionalCharges;
    const advanceAmount = Math.round(totalAmount * 0.3);
    const booking = {
      id: input.id || `MMB-${(/* @__PURE__ */ new Date()).getFullYear()}-${Math.floor(4200 + Math.random() * 5700)}`,
      userId: input.userId || void 0,
      serviceId: service.id,
      serviceTitle: service.title,
      planId: input.planId,
      planName,
      eventDate: input.eventDate,
      city: input.city.trim(),
      venue: input.venue.trim(),
      guestCount,
      customerName: input.customerName.trim(),
      customerEmail: input.customerEmail.trim(),
      customerPhone: input.customerPhone.trim(),
      notes: input.notes?.trim() || void 0,
      selectedAddons: matchedAddons.length > 0 ? matchedAddons : void 0,
      additionalCharges: additionalCharges > 0 ? additionalCharges : void 0,
      eventType: typeof input.eventType === "string" && input.eventType.trim() ? input.eventType.trim() : void 0,
      coverageDuration: typeof input.coverageDuration === "string" && input.coverageDuration.trim() ? input.coverageDuration.trim() : void 0,
      totalAmount,
      advanceAmount,
      status: "pending",
      createdAt: input.createdAt || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)
    };
    this.bookings = [booking, ...this.bookings];
    this.persistToDisk();
    return { ok: true, booking: cloneData(booking) };
  }
  cancelCustomerBooking(bookingId, owner) {
    const target = this.bookings.find((b) => b.id === bookingId);
    if (!target) {
      return { ok: false, error: "Booking not found.", statusCode: 404 };
    }
    if (owner) {
      const ownsRecord = target.userId === owner.userId || target.customerEmail.trim().toLowerCase() === owner.email.trim().toLowerCase();
      if (!ownsRecord) {
        return {
          ok: false,
          error: "You are not authorized to cancel another user\u2019s booking.",
          statusCode: 403
        };
      }
    }
    if (target.status !== "pending") {
      return {
        ok: false,
        error: "Only pending bookings can be cancelled by customer.",
        statusCode: 400
      };
    }
    target.status = "cancelled";
    this.persistToDisk();
    return { ok: true, booking: cloneData(target) };
  }
  updateBookingStatus(bookingId, status) {
    const target = this.bookings.find((b) => b.id === bookingId);
    if (!target) return null;
    target.status = status;
    this.persistToDisk();
    return cloneData(target);
  }
  deleteBooking(bookingId) {
    const prevLen = this.bookings.length;
    this.bookings = this.bookings.filter((b) => b.id !== bookingId);
    if (this.bookings.length < prevLen) {
      this.persistToDisk();
      return true;
    }
    return false;
  }
  addTicketOrder(input) {
    if (!input || !input.concertId || !Array.isArray(input.seatIds) || input.seatIds.length === 0) {
      return { ok: false, error: "Invalid ticket order payload.", statusCode: 400 };
    }
    const concert = this.concerts.find((c) => c.id === input.concertId);
    if (!concert) {
      return { ok: false, error: "Concert not found.", statusCode: 404 };
    }
    const seatMap = new Map(concert.seats.map((s) => [s.id, s]));
    const requested = Array.from(new Set(input.seatIds));
    let subtotal = 0;
    const zones = /* @__PURE__ */ new Set();
    for (const seatId of requested) {
      const seat = seatMap.get(seatId);
      if (!seat) {
        return { ok: false, error: `Seat ${seatId} does not exist.`, statusCode: 400 };
      }
      if (seat.status === "booked") {
        return { ok: false, error: `Seat ${seatId} is already booked.`, statusCode: 409 };
      }
      subtotal += seat.price;
      zones.add(seat.zone);
    }
    const convenienceFee = Math.round(subtotal * 0.05);
    const totalPaid = subtotal + convenienceFee;
    const bookedSet = new Set(requested);
    concert.seats = concert.seats.map(
      (s) => bookedSet.has(s.id) ? { ...s, status: "booked" } : s
    );
    const order = {
      id: input.id || `TKT-${Date.now().toString().slice(-4)}`,
      userId: input.userId || void 0,
      ticketCode: input.ticketCode || `MMT-${(/* @__PURE__ */ new Date()).getFullYear()}-${Math.floor(1e3 + Math.random() * 8999)}`,
      concertId: concert.id,
      concertTitle: concert.title,
      artist: concert.artist,
      concertDate: concert.date,
      concertTime: concert.time,
      venue: concert.venue,
      city: concert.city,
      image: concert.image,
      seatIds: requested,
      zones: Array.from(zones),
      holderName: input.holderName.trim(),
      holderEmail: input.holderEmail.trim(),
      paymentMethod: input.paymentMethod === "card" ? "card" : "upi",
      totalPaid,
      purchasedAt: input.purchasedAt || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
      scanned: false
    };
    this.tickets = [order, ...this.tickets];
    this.persistToDisk();
    return { ok: true, order: cloneData(order), concert: cloneData(concert) };
  }
  deleteTicketOrder(ticketId) {
    const target = this.tickets.find((t) => t.id === ticketId);
    if (!target) return { deleted: false };
    let updatedConcert;
    const concert = this.concerts.find((c) => c.id === target.concertId);
    if (concert && Array.isArray(target.seatIds) && target.seatIds.length > 0) {
      const releaseSet = new Set(target.seatIds);
      concert.seats = concert.seats.map(
        (s) => releaseSet.has(s.id) ? { ...s, status: "available" } : s
      );
      updatedConcert = cloneData(concert);
    }
    this.tickets = this.tickets.filter((t) => t.id !== ticketId);
    this.persistToDisk();
    return { deleted: true, concert: updatedConcert };
  }
  addServicePlan(serviceId, input) {
    const svc = this.services.find((s) => s.id === serviceId);
    if (!svc || !input.name?.trim()) return null;
    const cleanName = input.name.trim();
    const duplicate = svc.plans.some(
      (p) => p.name.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) return null;
    const newPlan = {
      id: `${serviceId.slice(0, 3)}-${Date.now().toString().slice(-5)}`,
      name: cleanName,
      subtitle: input.subtitle?.trim() || void 0,
      price: Math.max(500, Math.round(Number(input.price) || 5e3)),
      unitLabel: input.unitLabel?.trim() || (svc.isPerPerson ? "per person" : "per event"),
      isPopular: Boolean(input.isPopular),
      description: input.description?.trim() || `${cleanName} event package.`,
      features: Array.isArray(input.features) && input.features.length > 0 ? input.features.map((f) => String(f).trim()).filter(Boolean) : ["Dedicated event coordinator", "Transparent INR pricing"]
    };
    if (newPkgOrPlanIsPopular(newPlan)) {
      svc.plans = svc.plans.map((p) => ({ ...p, isPopular: false }));
    }
    svc.plans = [...svc.plans, newPlan];
    svc.startingPrice = Math.min(...svc.plans.map((p) => p.price));
    this.persistToDisk();
    return cloneData(svc);
  }
  updateServicePlan(serviceId, planId, updates) {
    const svc = this.services.find((s) => s.id === serviceId);
    if (!svc) return null;
    const exists = svc.plans.some((p) => p.id === planId);
    if (!exists) return null;
    svc.plans = svc.plans.map((p) => {
      if (p.id === planId) {
        const sanitizedFeatures = Array.isArray(updates.features) ? updates.features.map((f) => String(f).trim()).filter(Boolean) : p.features;
        return {
          ...p,
          name: typeof updates.name === "string" && updates.name.trim() ? updates.name.trim() : p.name,
          subtitle: typeof updates.subtitle === "string" ? updates.subtitle.trim() || void 0 : p.subtitle,
          price: typeof updates.price === "number" && Number.isFinite(updates.price) ? Math.max(500, Math.round(updates.price)) : p.price,
          description: typeof updates.description === "string" && updates.description.trim() ? updates.description.trim() : p.description,
          features: sanitizedFeatures.length > 0 ? sanitizedFeatures : p.features,
          isPopular: typeof updates.isPopular === "boolean" ? updates.isPopular : p.isPopular
        };
      }
      return updates.isPopular ? { ...p, isPopular: false } : p;
    });
    svc.startingPrice = Math.min(...svc.plans.map((p) => p.price));
    this.persistToDisk();
    return cloneData(svc);
  }
  deleteServicePlan(serviceId, planId) {
    const svc = this.services.find((s) => s.id === serviceId);
    if (!svc) return null;
    const prevLen = svc.plans.length;
    svc.plans = svc.plans.filter((p) => p.id !== planId);
    if (svc.plans.length === prevLen) return null;
    svc.startingPrice = svc.plans.length > 0 ? Math.min(...svc.plans.map((p) => p.price)) : 0;
    this.persistToDisk();
    return cloneData(svc);
  }
  // --- Service Details & Multi-Image Management (ALL Services) ---
  updateServiceDetails(serviceId, updates) {
    const svc = this.services.find((s) => s.id === serviceId);
    if (!svc) return null;
    if (typeof updates.title === "string" && updates.title.trim()) svc.title = updates.title.trim();
    if (typeof updates.shortTitle === "string" && updates.shortTitle.trim()) {
      svc.shortTitle = updates.shortTitle.trim();
    }
    if (typeof updates.tagline === "string" && updates.tagline.trim()) {
      svc.tagline = updates.tagline.trim();
    }
    if (typeof updates.description === "string" && updates.description.trim()) {
      svc.description = updates.description.trim();
    }
    if (typeof updates.longDescription === "string" && updates.longDescription.trim()) {
      svc.longDescription = updates.longDescription.trim();
    }
    this.persistToDisk();
    return cloneData(svc);
  }
  addServiceImage(serviceId, imageUrl, makeCover = false) {
    const cleanUrl = imageUrl?.trim();
    const svc = this.services.find((s) => s.id === serviceId);
    if (!svc || !cleanUrl) return null;
    const current = Array.isArray(svc.images) && svc.images.length > 0 ? svc.images : [svc.image].filter(Boolean);
    const deduped = current.includes(cleanUrl) ? current : makeCover ? [cleanUrl, ...current] : [...current, cleanUrl];
    svc.images = deduped;
    if (makeCover || !svc.image) {
      svc.image = cleanUrl;
    }
    this.persistToDisk();
    return cloneData(svc);
  }
  replaceServiceImage(serviceId, input) {
    const svc = this.services.find((s) => s.id === serviceId);
    if (!svc) return null;
    const current = Array.isArray(svc.images) && svc.images.length > 0 ? [...svc.images] : [svc.image].filter(Boolean);
    if (input.setAsCover && input.oldUrl?.trim()) {
      const targetUrl = input.oldUrl.trim();
      const filtered = current.filter((u) => u !== targetUrl);
      svc.images = [targetUrl, ...filtered];
      svc.image = targetUrl;
      this.persistToDisk();
      return cloneData(svc);
    }
    const oldUrl = input.oldUrl?.trim();
    const newUrl = input.newUrl?.trim();
    if (!newUrl) return null;
    if (oldUrl && current.includes(oldUrl)) {
      svc.images = current.map((u) => u === oldUrl ? newUrl : u);
      if (svc.image === oldUrl) {
        svc.image = newUrl;
      }
    } else {
      svc.images = current.includes(newUrl) ? current : [newUrl, ...current];
      svc.image = newUrl;
    }
    this.persistToDisk();
    return cloneData(svc);
  }
  deleteServiceImage(serviceId, imageUrl) {
    const svc = this.services.find((s) => s.id === serviceId);
    const cleanUrl = imageUrl?.trim();
    if (!svc || !cleanUrl) return null;
    const current = Array.isArray(svc.images) && svc.images.length > 0 ? svc.images : [svc.image].filter(Boolean);
    const next = current.filter((u) => u !== cleanUrl);
    if (next.length === current.length) return null;
    svc.images = next;
    if (svc.image === cleanUrl) {
      svc.image = next[0] || "";
    }
    this.persistToDisk();
    return cloneData(svc);
  }
  addServiceAddon(serviceId, input) {
    const svc = this.services.find((s) => s.id === serviceId);
    if (!svc || !input.name?.trim()) return null;
    const requiresQuote = Boolean(input.requiresQuote) || input.price === null || input.price === void 0;
    const addon = {
      id: `${serviceId.slice(0, 3)}-addon-${Date.now().toString().slice(-5)}`,
      name: input.name.trim(),
      description: input.description?.trim() || void 0,
      price: requiresQuote ? null : Math.max(500, Math.round(Number(input.price) || 0)),
      unitLabel: input.unitLabel?.trim() || (requiresQuote ? "custom quote" : "per event"),
      requiresQuote,
      available: input.available !== false
    };
    svc.additionalServices = [...svc.additionalServices ?? [], addon];
    this.persistToDisk();
    return cloneData(svc);
  }
  updateServiceAddon(serviceId, addonId, updates) {
    const svc = this.services.find((s) => s.id === serviceId);
    if (!svc) return null;
    const addons = svc.additionalServices ?? [];
    if (!addons.some((a) => a.id === addonId)) return null;
    svc.additionalServices = addons.map((addon) => {
      if (addon.id !== addonId) return addon;
      const nextRequiresQuote = typeof updates.requiresQuote === "boolean" ? updates.requiresQuote : Boolean(addon.requiresQuote);
      return {
        ...addon,
        name: typeof updates.name === "string" && updates.name.trim() ? updates.name.trim() : addon.name,
        description: typeof updates.description === "string" ? updates.description.trim() || void 0 : addon.description,
        price: nextRequiresQuote ? null : typeof updates.price === "number" && Number.isFinite(updates.price) ? Math.max(500, Math.round(updates.price)) : addon.price,
        unitLabel: typeof updates.unitLabel === "string" && updates.unitLabel.trim() ? updates.unitLabel.trim() : addon.unitLabel,
        requiresQuote: nextRequiresQuote,
        available: typeof updates.available === "boolean" ? updates.available : addon.available
      };
    });
    this.persistToDisk();
    return cloneData(svc);
  }
  deleteServiceAddon(serviceId, addonId) {
    const svc = this.services.find((s) => s.id === serviceId);
    if (!svc) return null;
    const prev = svc.additionalServices ?? [];
    const next = prev.filter((a) => a.id !== addonId);
    if (next.length === prev.length) return null;
    svc.additionalServices = next;
    this.persistToDisk();
    return cloneData(svc);
  }
  updateServiceAvailability(serviceId, updates) {
    const svc = this.services.find((s) => s.id === serviceId);
    if (!svc) return null;
    if (typeof updates.availabilityStatus === "string") {
      svc.availabilityStatus = updates.availabilityStatus.trim() || void 0;
    }
    if (typeof updates.availabilityNote === "string") {
      svc.availabilityNote = updates.availabilityNote.trim() || void 0;
    }
    if (typeof updates.disclaimer === "string") {
      svc.disclaimer = updates.disclaimer.trim() || void 0;
    }
    this.persistToDisk();
    return cloneData(svc);
  }
  addServiceCustomization(input) {
    if (!input?.serviceId || !input.planId || !input.customerName?.trim() || !input.customerEmail?.trim() || !input.location?.trim() || !input.eventDate?.trim()) {
      return {
        ok: false,
        error: "Service, plan, event date, location, customer name and email are required.",
        statusCode: 400
      };
    }
    if (input.customerPhone?.trim() && !isStrictTenDigitPhone(input.customerPhone)) {
      return {
        ok: false,
        error: "Phone number must be strictly 10 digits (10 digits only).",
        statusCode: 400
      };
    }
    const service = this.services.find((s) => s.id === input.serviceId);
    if (!service) {
      return { ok: false, error: "Selected service does not exist.", statusCode: 404 };
    }
    const plan = service.plans.find((p) => p.id === input.planId);
    if (!plan) {
      return { ok: false, error: "Selected plan does not exist.", statusCode: 404 };
    }
    const addonMap = new Map((service.additionalServices ?? []).map((a) => [a.id, a]));
    const selectedAddons = Array.from(new Set(input.selectedAddonIds ?? [])).map((id) => addonMap.get(id)).filter((a) => Boolean(a)).map((a) => ({
      id: a.id,
      name: a.name,
      price: a.requiresQuote ? null : a.price,
      requiresQuote: Boolean(a.requiresQuote || a.price === null)
    }));
    const estimate = calculateServiceCustomizationEstimate({
      basePackagePrice: plan.price,
      selectedAddons,
      customNotes: input.customNotes || "",
      requestedArtistOrDirector: input.requestedArtistOrDirector || "",
      coverageDuration: input.coverageDuration || ""
    });
    const request = {
      id: `SCUST-${Date.now().toString().slice(-6)}`,
      userId: input.userId || void 0,
      serviceId: service.id,
      serviceTitle: service.title,
      planId: plan.id,
      planName: plan.name,
      basePackagePrice: plan.price,
      eventDate: input.eventDate.trim(),
      location: input.location.trim(),
      expectedGuests: Math.max(1, Math.floor(Number(input.expectedGuests) || 50)),
      eventType: input.eventType?.trim() || void 0,
      coverageDuration: input.coverageDuration?.trim() || void 0,
      requestedArtistOrDirector: input.requestedArtistOrDirector?.trim() || void 0,
      selectedAddons,
      additionalChargesTotal: estimate.additionalChargesTotal,
      customNotes: input.customNotes?.trim() || "",
      estimatedPrice: estimate.estimatedPrice,
      requiresAdminApproval: estimate.requiresAdminApproval,
      customerName: input.customerName.trim(),
      customerEmail: input.customerEmail.trim(),
      customerPhone: input.customerPhone?.trim() || "",
      status: "pending_quote",
      createdAt: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)
    };
    this.serviceCustomizations = [request, ...this.serviceCustomizations];
    this.persistToDisk();
    return { ok: true, request: cloneData(request) };
  }
  reviewServiceCustomization(id, status, quotedPrice, adminNote) {
    const req = this.serviceCustomizations.find((c) => c.id === id);
    if (!req) return null;
    req.status = status;
    if (typeof quotedPrice === "number" && Number.isFinite(quotedPrice) && quotedPrice > 0) {
      req.quotedPrice = Math.round(quotedPrice);
    } else if (status === "approved" && req.estimatedPrice) {
      req.quotedPrice = req.estimatedPrice;
    }
    if (typeof adminNote === "string") {
      req.adminNote = adminNote.trim() || void 0;
    }
    this.persistToDisk();
    return cloneData(req);
  }
  updateConcertPrices(concertId, tierPrices) {
    const concert = this.concerts.find((c) => c.id === concertId);
    if (!concert) return null;
    const sanitized = {
      vip: Math.max(100, Math.round(Number(tierPrices.vip) || concert.tierPrices.vip)),
      gold: Math.max(100, Math.round(Number(tierPrices.gold) || concert.tierPrices.gold)),
      regular: Math.max(100, Math.round(Number(tierPrices.regular) || concert.tierPrices.regular))
    };
    concert.tierPrices = sanitized;
    concert.seats = concert.seats.map((s) => ({
      ...s,
      price: sanitized[s.zone]
    }));
    this.persistToDisk();
    return cloneData(concert);
  }
  updateConcert(concertId, updates) {
    const concert = this.concerts.find((c) => c.id === concertId);
    if (!concert) return null;
    if (typeof updates.title === "string" && updates.title.trim()) {
      concert.title = updates.title.trim();
    }
    if (typeof updates.artist === "string" && updates.artist.trim()) {
      concert.artist = updates.artist.trim();
    }
    if (typeof updates.genre === "string" && updates.genre.trim()) {
      concert.genre = updates.genre.trim();
    }
    if (typeof updates.date === "string" && updates.date.trim()) {
      concert.date = updates.date.trim();
    }
    if (typeof updates.time === "string" && updates.time.trim()) {
      concert.time = updates.time.trim();
    }
    if (typeof updates.city === "string" && updates.city.trim()) {
      concert.city = updates.city.trim();
    }
    if (typeof updates.venue === "string" && updates.venue.trim()) {
      concert.venue = updates.venue.trim();
    }
    if (typeof updates.description === "string" && updates.description.trim()) {
      concert.description = updates.description.trim();
    }
    if (typeof updates.image === "string" && updates.image.trim()) {
      concert.image = updates.image.trim();
    }
    if (typeof updates.isFeatured === "boolean") {
      if (updates.isFeatured) {
        this.concerts = this.concerts.map((c) => ({ ...c, isFeatured: c.id === concertId }));
      } else {
        concert.isFeatured = false;
      }
    }
    this.persistToDisk();
    return cloneData(concert);
  }
  deleteConcert(concertId) {
    const prevLen = this.concerts.length;
    this.concerts = this.concerts.filter((c) => c.id !== concertId);
    if (this.concerts.length < prevLen) {
      this.persistToDisk();
      return true;
    }
    return false;
  }
  addConcert(input) {
    if (!input.title?.trim() || !input.artist?.trim() || !input.venue?.trim()) {
      return null;
    }
    const tierPrices = {
      vip: Math.max(100, Math.round(Number(input.tierPrices?.vip) || 1500)),
      gold: Math.max(100, Math.round(Number(input.tierPrices?.gold) || 800)),
      regular: Math.max(100, Math.round(Number(input.tierPrices?.regular) || 499))
    };
    const isFeatured = Boolean(input.isFeatured ?? this.concerts.length === 0);
    if (isFeatured) {
      this.concerts = this.concerts.map((c) => ({ ...c, isFeatured: false }));
    }
    const created = {
      id: `con-${Date.now().toString().slice(-5)}`,
      title: input.title.trim(),
      artist: input.artist.trim(),
      genre: input.genre?.trim() || "Live Arena Concert",
      date: input.date?.trim() || (/* @__PURE__ */ new Date()).toISOString().slice(0, 10),
      time: input.time?.trim() || "7:00 PM",
      venue: input.venue.trim(),
      city: input.city?.trim() || "Chennai",
      image: input.image?.trim() || IMAGES.concert,
      description: input.description?.trim() || "Live arena performance with VIP, Gold, and Regular reserved seating.",
      isFeatured,
      tierPrices,
      seats: generateConcertSeats(tierPrices, [])
    };
    this.concerts = [created, ...this.concerts];
    this.persistToDisk();
    return cloneData(created);
  }
  verifyAndScanTicket(rawCode) {
    const result = verifyPassScan(rawCode, this.tickets, this.bookings);
    const nowTime = (/* @__PURE__ */ new Date()).toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit"
    });
    if (result.status === "allowed" && result.ticket) {
      const targetId = result.ticket.id;
      this.tickets = this.tickets.map(
        (t) => t.id === targetId ? { ...t, scanned: true, scannedAt: nowTime } : t
      );
    } else if (result.status === "allowed" && result.booking) {
      const targetBookingId = result.booking.id;
      this.bookings = this.bookings.map(
        (b) => b.id === targetBookingId ? { ...b, checkedIn: true, checkedInAt: nowTime } : b
      );
    }
    const entry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      ticketCode: rawCode.trim().toUpperCase() || "EMPTY",
      passKind: result.kind ?? (result.booking ? "booking" : "ticket"),
      status: result.status,
      holderName: result.ticket?.holderName ?? result.booking?.customerName,
      concertTitle: result.ticket?.concertTitle ?? (result.booking ? `${result.booking.serviceTitle} (${result.booking.planName})` : void 0),
      seats: result.ticket?.seatIds.join(", ") ?? (result.booking ? `${result.booking.city} \u2022 ${result.booking.venue}` : void 0),
      timestamp: nowTime
    };
    this.scanLogs = [entry, ...this.scanLogs];
    this.persistToDisk();
    return {
      result: cloneData(result),
      tickets: cloneData(this.tickets),
      bookings: cloneData(this.bookings),
      scanLogs: cloneData(this.scanLogs)
    };
  }
  addInquiry(input) {
    if (!input?.name?.trim() || !input?.email?.trim() || !input?.message?.trim()) {
      return { ok: false, error: "Name, email, and message are required." };
    }
    if (input.phone?.trim() && !isStrictTenDigitPhone(input.phone)) {
      return { ok: false, error: "Phone number must be strictly 10 digits (10 digits only)." };
    }
    const inquiry = {
      id: `INQ-${Date.now().toString().slice(-5)}`,
      name: input.name.trim(),
      email: input.email.trim(),
      phone: input.phone?.trim() || "",
      topic: input.topic?.trim() || "General Inquiry",
      message: input.message.trim(),
      status: "new",
      createdAt: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)
    };
    this.inquiries = [inquiry, ...this.inquiries];
    this.persistToDisk();
    return { ok: true, inquiry: cloneData(inquiry) };
  }
  updateInquiryStatus(id, status) {
    const target = this.inquiries.find((i) => i.id === id);
    if (!target) return null;
    target.status = status;
    this.persistToDisk();
    return cloneData(target);
  }
  deleteInquiry(id) {
    const prevLen = this.inquiries.length;
    this.inquiries = this.inquiries.filter((i) => i.id !== id);
    if (this.inquiries.length < prevLen) {
      this.persistToDisk();
      return true;
    }
    return false;
  }
};
function newPkgOrPlanIsPopular(plan) {
  return Boolean(plan.isPopular);
}

// server/mailer.ts
import nodemailer from "nodemailer";

// src/utils/emailTemplates.ts
function escapeHtml(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function formatInrPlain(amount) {
  return `\u20B9${Math.round(Number(amount) || 0).toLocaleString("en-IN")}`;
}
function wrapEmailShell(title, preheader, bodyHtml) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#FAF8F5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1E293B;">
  <span style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</span>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#FAF8F5;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#FFFFFF;border-radius:24px;overflow:hidden;border:1px solid #E9E4F5;box-shadow:0 12px 32px rgba(30,27,75,0.08);">
          <tr>
            <td style="background:linear-gradient(135deg,#1E1B4B 0%,#4C1D95 100%);padding:28px 32px;">
              <div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#F5B841;font-weight:700;">
                MM EventNest \xB7 Celebrate Every Moment
              </div>
              <h1 style="margin:10px 0 0 0;font-family:Georgia,'Times New Roman',serif;font-size:24px;line-height:1.3;color:#FFFFFF;font-weight:700;">
                ${escapeHtml(title)}
              </h1>
            </td>
          </tr>
          <tr>
            <td style="padding:30px 32px;">
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="background-color:#1E1B4B;padding:20px 32px;text-align:center;">
              <p style="margin:0;font-size:12px;color:#F5B841;font-weight:600;">
                MM EventNest Hospitality &amp; Live Events
              </p>
              <p style="margin:6px 0 0 0;font-size:11px;color:rgba(255,255,255,0.72);">
                Automated confirmation email \xB7 Please do not reply directly if using an automated sender.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
function buildTicketConfirmationEmail(input) {
  const safeName = escapeHtml(input.holderName || "Guest");
  const safeEmail = escapeHtml(input.recipientEmail);
  const safeCode = escapeHtml(input.ticketCode);
  const safeBookingId = escapeHtml(input.bookingId);
  const safeTitle = escapeHtml(input.concertTitle);
  const safeArtist = escapeHtml(input.artist);
  const safeDate = escapeHtml(input.concertDate);
  const safeTime = escapeHtml(input.concertTime);
  const safeVenue = escapeHtml(`${input.venue}, ${input.city}`);
  const safeSeats = escapeHtml(input.seatIds.join(", "));
  const safeZones = escapeHtml(input.zones.map((z) => z.toUpperCase()).join(", ") || "STANDARD");
  const safeTotal = escapeHtml(formatInrPlain(input.totalPaid));
  const safeMethod = escapeHtml(input.paymentMethod.toUpperCase());
  const subject = `Ticket Booking Confirmed \xB7 ${input.concertTitle} (${input.ticketCode})`;
  const bodyHtml = `
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#1E293B;">
      Dear <strong>${safeName}</strong>,
    </p>
    <p style="margin:0 0 22px 0;font-size:14px;line-height:1.65;color:#475569;">
      Your concert ticket booking with <strong>MM EventNest</strong> is confirmed. Keep this email and your ticket code ready for express QR gate check-in at the venue.
    </p>

    <div style="background-color:#FAF8F5;border:2px dashed #4C1D95;border-radius:16px;padding:18px 20px;margin-bottom:22px;text-align:center;">
      <div style="font-size:11px;text-transform:uppercase;letter-spacing:1.5px;color:#64748B;font-weight:700;">
        Digital Gate Pass Code
      </div>
      <div style="margin-top:6px;font-family:'Courier New',monospace;font-size:24px;font-weight:800;letter-spacing:2px;color:#1E1B4B;">
        ${safeCode}
      </div>
      <div style="margin-top:4px;font-size:12px;color:#4C1D95;font-weight:600;">
        Booking Reference: ${safeBookingId}
      </div>
    </div>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin-bottom:22px;">
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#64748B;">Concert</td>
        <td align="right" style="padding:10px 0;border-bottom:1px solid #EDE9FE;font-size:13px;font-weight:700;color:#1E1B4B;">${safeTitle}</td>
      </tr>
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#64748B;">Artist</td>
        <td align="right" style="padding:10px 0;border-bottom:1px solid #EDE9FE;font-size:13px;font-weight:600;color:#4C1D95;">${safeArtist}</td>
      </tr>
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#64748B;">Date &amp; Time</td>
        <td align="right" style="padding:10px 0;border-bottom:1px solid #EDE9FE;font-size:13px;font-weight:600;color:#1E1B4B;">${safeDate} \xB7 ${safeTime}</td>
      </tr>
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#64748B;">Venue</td>
        <td align="right" style="padding:10px 0;border-bottom:1px solid #EDE9FE;font-size:13px;font-weight:600;color:#1E1B4B;">${safeVenue}</td>
      </tr>
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#64748B;">Reserved Seats</td>
        <td align="right" style="padding:10px 0;border-bottom:1px solid #EDE9FE;font-size:13px;font-weight:700;color:#4C1D95;">${safeSeats} (${safeZones})</td>
      </tr>
      <tr>
        <td style="padding:10px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#64748B;">Attendee Email</td>
        <td align="right" style="padding:10px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#1E1B4B;">${safeEmail}</td>
      </tr>
      <tr>
        <td style="padding:12px 0 4px 0;font-size:14px;font-weight:700;color:#1E1B4B;">Total Paid (${safeMethod})</td>
        <td align="right" style="padding:12px 0 4px 0;font-size:18px;font-weight:800;color:#16A34A;">${safeTotal}</td>
      </tr>
    </table>

    <p style="margin:0;font-size:13px;line-height:1.6;color:#64748B;">
      You can also inspect and download your QR pass anytime from <strong>Concerts &rarr; My Tickets</strong> on MM EventNest.
    </p>`;
  const html = wrapEmailShell(
    "Concert Ticket Booking Confirmed",
    `Your seats (${input.seatIds.join(", ")}) for ${input.concertTitle} are confirmed. Pass ${input.ticketCode}.`,
    bodyHtml
  );
  const text = [
    `MM EventNest - Concert Ticket Booking Confirmed`,
    ``,
    `Dear ${input.holderName || "Guest"},`,
    `Your concert tickets are confirmed.`,
    ``,
    `Ticket Code: ${input.ticketCode}`,
    `Booking ID: ${input.bookingId}`,
    `Concert: ${input.concertTitle} (${input.artist})`,
    `Date & Time: ${input.concertDate} at ${input.concertTime}`,
    `Venue: ${input.venue}, ${input.city}`,
    `Seats: ${input.seatIds.join(", ")} (${input.zones.join(", ").toUpperCase()})`,
    `Total Paid: ${formatInrPlain(input.totalPaid)} via ${input.paymentMethod.toUpperCase()}`,
    `Attendee Email: ${input.recipientEmail}`,
    ``,
    `Present Ticket Code ${input.ticketCode} at the venue gate.`
  ].join("\n");
  return { subject, html, text };
}
function buildEventBookingConfirmationEmail(input) {
  const safeName = escapeHtml(input.customerName || "Guest");
  const safeBookingId = escapeHtml(input.bookingId);
  const safeService = escapeHtml(input.serviceTitle);
  const safePlan = escapeHtml(input.planName);
  const safeDate = escapeHtml(input.eventDate);
  const safeLocation = escapeHtml(`${input.venue}, ${input.city}`);
  const subject = `Event Booking Received \xB7 ${input.serviceTitle} (${input.bookingId})`;
  const bodyHtml = `
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#1E293B;">
      Dear <strong>${safeName}</strong>,
    </p>
    <p style="margin:0 0 20px 0;font-size:14px;line-height:1.65;color:#475569;">
      Thank you for reserving with <strong>MM EventNest</strong>. Your booking request details have been recorded and can also be scanned using reference <strong>${safeBookingId}</strong>.
    </p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin-bottom:20px;">
      <tr>
        <td style="padding:9px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#64748B;">Booking ID</td>
        <td align="right" style="padding:9px 0;border-bottom:1px solid #EDE9FE;font-size:13px;font-weight:700;color:#4C1D95;">${safeBookingId}</td>
      </tr>
      <tr>
        <td style="padding:9px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#64748B;">Service &amp; Package</td>
        <td align="right" style="padding:9px 0;border-bottom:1px solid #EDE9FE;font-size:13px;font-weight:700;color:#1E1B4B;">${safeService} (${safePlan})</td>
      </tr>
      <tr>
        <td style="padding:9px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#64748B;">Event Date</td>
        <td align="right" style="padding:9px 0;border-bottom:1px solid #EDE9FE;font-size:13px;font-weight:600;color:#1E1B4B;">${safeDate}</td>
      </tr>
      <tr>
        <td style="padding:9px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#64748B;">Venue &amp; City</td>
        <td align="right" style="padding:9px 0;border-bottom:1px solid #EDE9FE;font-size:13px;font-weight:600;color:#1E1B4B;">${safeLocation}</td>
      </tr>
      <tr>
        <td style="padding:9px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#64748B;">Guests / Travellers</td>
        <td align="right" style="padding:9px 0;border-bottom:1px solid #EDE9FE;font-size:13px;font-weight:600;color:#1E1B4B;">${input.guestCount}</td>
      </tr>
      <tr>
        <td style="padding:9px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#64748B;">Total Value</td>
        <td align="right" style="padding:9px 0;border-bottom:1px solid #EDE9FE;font-size:13px;font-weight:700;color:#1E1B4B;">${escapeHtml(formatInrPlain(input.totalAmount))}</td>
      </tr>
      <tr>
        <td style="padding:11px 0 4px 0;font-size:14px;font-weight:700;color:#1E1B4B;">30% Advance Amount</td>
        <td align="right" style="padding:11px 0 4px 0;font-size:16px;font-weight:800;color:#16A34A;">${escapeHtml(formatInrPlain(input.advanceAmount))}</td>
      </tr>
    </table>`;
  const html = wrapEmailShell(
    "Event Booking Confirmation",
    `Reservation ${input.bookingId} received for ${input.serviceTitle}.`,
    bodyHtml
  );
  const text = [
    `MM EventNest - Event Booking Confirmation`,
    ``,
    `Dear ${input.customerName || "Guest"},`,
    `Booking ID: ${input.bookingId}`,
    `Service: ${input.serviceTitle} (${input.planName})`,
    `Date: ${input.eventDate}`,
    `Location: ${input.venue}, ${input.city}`,
    `Guests: ${input.guestCount}`,
    `Total Package: ${formatInrPlain(input.totalAmount)}`,
    `30% Advance: ${formatInrPlain(input.advanceAmount)}`
  ].join("\n");
  return { subject, html, text };
}
function buildLoginSuccessEmail(input) {
  const safeName = escapeHtml(input.userName || "Guest");
  const safeEmail = escapeHtml(input.recipientEmail);
  const formattedTime = (() => {
    try {
      return new Date(input.loginTimestampIso).toLocaleString("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Kolkata"
      });
    } catch {
      return input.loginTimestampIso;
    }
  })();
  const channelLabel = escapeHtml(input.loginChannel || "Account Sign-In");
  const subject = "MM EventNest \xB7 Login Successful Notification";
  const bodyHtml = `
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#1E293B;">
      Hello <strong>${safeName}</strong>,
    </p>
    <p style="margin:0 0 20px 0;font-size:14px;line-height:1.65;color:#475569;">
      Your MM EventNest account was just signed in successfully.
    </p>
    <div style="background-color:#FAF8F5;border-radius:16px;border:1px solid #EDE9FE;padding:18px 20px;margin-bottom:20px;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;">
        <tr>
          <td style="padding:6px 0;font-size:13px;color:#64748B;">Account Email</td>
          <td align="right" style="padding:6px 0;font-size:13px;font-weight:700;color:#1E1B4B;">${safeEmail}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;font-size:13px;color:#64748B;">Activity</td>
          <td align="right" style="padding:6px 0;font-size:13px;font-weight:600;color:#1E1B4B;">${channelLabel}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;font-size:13px;color:#64748B;">Sign-In Time (IST)</td>
          <td align="right" style="padding:6px 0;font-size:13px;font-weight:600;color:#4C1D95;">${escapeHtml(formattedTime)}</td>
        </tr>
        <tr>
          <td style="padding:6px 0;font-size:13px;color:#64748B;">Status</td>
          <td align="right" style="padding:6px 0;font-size:13px;font-weight:700;color:#16A34A;">Verified Session</td>
        </tr>
      </table>
    </div>
    <p style="margin:0;font-size:13px;line-height:1.6;color:#64748B;">
      If this was you, no further action is needed. If you did not authorize this sign-in, please contact our concierge team immediately.
    </p>`;
  const html = wrapEmailShell(
    "Login Successful",
    `New sign-in detected for your MM EventNest account (${input.recipientEmail}).`,
    bodyHtml
  );
  const text = [
    `MM EventNest - Login Successful`,
    ``,
    `Hello ${input.userName || "Guest"},`,
    `Your MM EventNest account (${input.recipientEmail}) was just signed in successfully (${input.loginChannel || "Account Sign-In"}).`,
    `Sign-In Time (IST): ${formattedTime}`,
    ``,
    `If this wasn't you, please contact EventNest support immediately.`
  ].join("\n");
  return { subject, html, text };
}
function buildCustomizationConfirmationEmail(input) {
  const safeName = escapeHtml(input.customerName || "Guest");
  const safeReqId = escapeHtml(input.requestId);
  const safeCategory = escapeHtml(input.categoryLabel);
  const safePkg = escapeHtml(input.packageTitle);
  const safeDate = escapeHtml(input.eventDate);
  const safeLoc = escapeHtml(input.location);
  const safeNotes = input.notes ? escapeHtml(input.notes) : "";
  const subject = `Custom Booking Request Confirmed \xB7 ${input.categoryLabel} (${input.requestId})`;
  const bodyHtml = `
    <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#1E293B;">
      Dear <strong>${safeName}</strong>,
    </p>
    <p style="margin:0 0 20px 0;font-size:14px;line-height:1.65;color:#475569;">
      Your customized booking request has been registered with MM EventNest. Our concierge team will follow up promptly with your tailored schedule and quotation.
    </p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#FAF8F5;border-radius:16px;border:1px solid #EDE9FE;padding:18px 20px;">
      <tr>
        <td style="padding:7px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#64748B;">Request Reference</td>
        <td align="right" style="padding:7px 0;border-bottom:1px solid #EDE9FE;font-size:13px;font-weight:700;color:#4C1D95;">${safeReqId}</td>
      </tr>
      <tr>
        <td style="padding:7px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#64748B;">Category</td>
        <td align="right" style="padding:7px 0;border-bottom:1px solid #EDE9FE;font-size:13px;font-weight:600;color:#1E1B4B;">${safeCategory}</td>
      </tr>
      <tr>
        <td style="padding:7px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#64748B;">Selection</td>
        <td align="right" style="padding:7px 0;border-bottom:1px solid #EDE9FE;font-size:13px;font-weight:600;color:#1E1B4B;">${safePkg}</td>
      </tr>
      <tr>
        <td style="padding:7px 0;border-bottom:1px solid #EDE9FE;font-size:13px;color:#64748B;">Preferred Date</td>
        <td align="right" style="padding:7px 0;border-bottom:1px solid #EDE9FE;font-size:13px;font-weight:600;color:#1E1B4B;">${safeDate}</td>
      </tr>
      <tr>
        <td style="padding:7px 0;font-size:13px;color:#64748B;">Destination / Venue</td>
        <td align="right" style="padding:7px 0;font-size:13px;font-weight:600;color:#1E1B4B;">${safeLoc}</td>
      </tr>
      ${safeNotes ? `<tr><td colspan="2" style="padding-top:10px;font-size:12px;color:#475569;"><strong>Notes:</strong> ${safeNotes}</td></tr>` : ""}
    </table>`;
  const html = wrapEmailShell(
    "Custom Booking Request Received",
    `Request ${input.requestId} for ${input.categoryLabel} recorded.`,
    bodyHtml
  );
  const text = [
    `MM EventNest - Custom Booking Request Received`,
    ``,
    `Dear ${input.customerName || "Guest"},`,
    `Reference: ${input.requestId}`,
    `Service / Destination: ${input.categoryLabel} (${input.packageTitle})`,
    `Date: ${input.eventDate}`,
    `Location: ${input.location}`,
    input.notes ? `Notes: ${input.notes}` : ""
  ].filter(Boolean).join("\n");
  return { subject, html, text };
}

// server/mailer.ts
var EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function isValidRecipientEmail(email) {
  return EMAIL_REGEX.test(email.trim());
}
function createEnvEmailTransport(env = process.env) {
  const brevoKey = (env.BREVO_API_KEY || "").trim();
  const resendKey = (env.RESEND_API_KEY || "").trim();
  const explicitFrom = (env.EMAIL_FROM || "").trim();
  if (brevoKey) {
    const emailMatch = explicitFrom.match(/<([^>]+)>/);
    const senderEmail = emailMatch ? emailMatch[1].trim() : explicitFrom || "rmariselvam2007@gmail.com";
    const senderName = explicitFrom.replace(/<[^>]+>/, "").trim() || "MM EventNest";
    return {
      provider: "brevo",
      async send({ to, subject, html, text }) {
        const res = await fetch("https://api.brevo.com/v3/smtp/email", {
          method: "POST",
          headers: {
            "api-key": brevoKey,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            sender: { name: senderName, email: senderEmail },
            to: [{ email: to }],
            subject,
            htmlContent: html,
            textContent: text
          })
        });
        const payload = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(payload.message || `Brevo HTTP ${res.status}`);
        }
        return { messageId: payload.messageId };
      }
    };
  }
  if (resendKey) {
    const fromHeader = explicitFrom || "MM EventNest <onboarding@resend.dev>";
    return {
      provider: "resend",
      async send({ to, subject, html, text }) {
        const res = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendKey}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ from: fromHeader, to: [to], subject, html, text })
        });
        const payload = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(payload.message || `Resend HTTP ${res.status}`);
        }
        return { messageId: payload.id };
      }
    };
  }
  const gmailUser = (env.GMAIL_USER || "").trim();
  const gmailPass = (env.GMAIL_APP_PASSWORD || "").trim();
  const smtpHost = (env.SMTP_HOST || "").trim() || (gmailUser && gmailPass ? "smtp.gmail.com" : "");
  const smtpUser = (env.SMTP_USER || "").trim() || gmailUser;
  const smtpPass = (env.SMTP_PASS || "").trim() || gmailPass;
  if (smtpHost && smtpUser && smtpPass) {
    const port = Number(env.SMTP_PORT) || (smtpHost === "smtp.gmail.com" ? 465 : 587);
    const secure = env.SMTP_SECURE !== void 0 ? env.SMTP_SECURE === "true" : port === 465;
    const fromHeader = explicitFrom || `MM EventNest <${smtpUser}>`;
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port,
      secure,
      auth: {
        user: smtpUser,
        pass: smtpPass
      }
    });
    return {
      provider: "smtp",
      async send({ to, subject, html, text }) {
        const info = await transporter.sendMail({
          from: fromHeader,
          to,
          subject,
          html,
          text
        });
        return { messageId: info.messageId };
      }
    };
  }
  return null;
}
var EmailNotificationService = class {
  constructor(transport, env = process.env) {
    this.history = [];
    this.transport = transport === void 0 ? createEnvEmailTransport(env) : transport;
    this.emailFrom = (env.EMAIL_FROM || "").trim() || "MM EventNest <onboarding@resend.dev>";
  }
  get isConfigured() {
    return Boolean(this.transport);
  }
  get provider() {
    return this.transport?.provider ?? "unconfigured";
  }
  get fromAddress() {
    return this.emailFrom;
  }
  configureFromCredentials(config) {
    const nextEnv = {
      BREVO_API_KEY: config.brevoApiKey?.trim() || process.env.BREVO_API_KEY,
      RESEND_API_KEY: config.resendApiKey?.trim() || process.env.RESEND_API_KEY,
      GMAIL_USER: config.gmailUser?.trim() || process.env.GMAIL_USER,
      GMAIL_APP_PASSWORD: config.gmailAppPassword?.trim() || process.env.GMAIL_APP_PASSWORD,
      SMTP_HOST: process.env.SMTP_HOST,
      SMTP_PORT: process.env.SMTP_PORT,
      SMTP_USER: process.env.SMTP_USER,
      SMTP_PASS: process.env.SMTP_PASS,
      EMAIL_FROM: config.emailFrom?.trim() || process.env.EMAIL_FROM || this.emailFrom
    };
    this.emailFrom = nextEnv.EMAIL_FROM || this.emailFrom;
    this.transport = createEnvEmailTransport(nextEnv);
  }
  async dispatch(kind, recipientEmail, template) {
    const cleanRecipient = recipientEmail.trim();
    const sentAt = (/* @__PURE__ */ new Date()).toISOString();
    if (!isValidRecipientEmail(cleanRecipient)) {
      const invalidResult = {
        sent: false,
        provider: this.transport?.provider ?? "unconfigured",
        recipient: cleanRecipient,
        subject: template.subject,
        kind,
        error: "Recipient email address is missing or invalid.",
        sentAt
      };
      this.history.unshift(invalidResult);
      return invalidResult;
    }
    if (!this.transport) {
      const skipped = {
        sent: false,
        provider: "unconfigured",
        recipient: cleanRecipient,
        subject: template.subject,
        kind,
        error: "Email provider not configured. Set RESEND_API_KEY or SMTP_HOST/SMTP_USER/SMTP_PASS (or GMAIL_USER/GMAIL_APP_PASSWORD).",
        sentAt
      };
      this.history.unshift(skipped);
      return skipped;
    }
    try {
      const sentInfo = await this.transport.send({
        to: cleanRecipient,
        subject: template.subject,
        html: template.html,
        text: template.text
      });
      const result = {
        sent: true,
        provider: this.transport.provider,
        recipient: cleanRecipient,
        subject: template.subject,
        kind,
        messageId: sentInfo.messageId,
        sentAt
      };
      this.history.unshift(result);
      return result;
    } catch (err) {
      const failed = {
        sent: false,
        provider: this.transport.provider,
        recipient: cleanRecipient,
        subject: template.subject,
        kind,
        error: err instanceof Error ? err.message : "Failed to send email.",
        sentAt
      };
      console.error(`[MM EventNest Mailer] ${kind} to ${cleanRecipient} failed:`, failed.error);
      this.history.unshift(failed);
      return failed;
    }
  }
  async sendTicketConfirmation(input) {
    return this.dispatch(
      "ticket_confirmation",
      input.recipientEmail,
      buildTicketConfirmationEmail(input)
    );
  }
  async sendEventBookingConfirmation(input) {
    return this.dispatch(
      "booking_confirmation",
      input.recipientEmail,
      buildEventBookingConfirmationEmail(input)
    );
  }
  async sendLoginSuccessNotification(input) {
    return this.dispatch(
      "login_notification",
      input.recipientEmail,
      buildLoginSuccessEmail(input)
    );
  }
  async sendCustomizationConfirmation(input) {
    return this.dispatch(
      "customization_confirmation",
      input.recipientEmail,
      buildCustomizationConfirmationEmail(input)
    );
  }
  async sendTestEmail(recipientEmail) {
    const template = buildLoginSuccessEmail({
      recipientEmail,
      userName: "EventNest Admin Test",
      loginTimestampIso: (/* @__PURE__ */ new Date()).toISOString(),
      loginChannel: "SMTP / Email Delivery Verification"
    });
    return this.dispatch("test_notification", recipientEmail, {
      ...template,
      subject: "MM EventNest \xB7 Automated Email Delivery Verified"
    });
  }
};

// server/supabaseDb.ts
import { createClient } from "@supabase/supabase-js";
async function syncTableRows(client, table, rows, preserveMissing = false) {
  if (rows.length > 0) {
    const { error: upsertError } = await client.from(table).upsert(rows, { onConflict: "id" });
    if (upsertError) {
      throw new Error(`Supabase upsert on ${table} failed: ${upsertError.message}`);
    }
  }
  if (!preserveMissing) {
    const { data: existingRows, error: selectError } = await client.from(table).select("id");
    if (selectError) {
      throw new Error(`Supabase id check on ${table} failed: ${selectError.message}`);
    }
    const keepIds = new Set(rows.map((r) => String(r.id)));
    const deleteIds = (existingRows ?? []).map((r) => String(r.id)).filter((id) => !keepIds.has(id));
    if (deleteIds.length > 0) {
      const { error: delError } = await client.from(table).delete().in("id", deleteIds);
      if (delError) {
        throw new Error(`Supabase delete on ${table} failed: ${delError.message}`);
      }
    }
  }
}
function createSupabaseBackendBridge(env = process.env) {
  const url = (env.SUPABASE_URL || "").trim() || null;
  const serviceKey = (env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY || "").trim();
  const publishableKey = (env.SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY || "").trim();
  const activeKey = serviceKey || publishableKey;
  if (!url || !activeKey) {
    return {
      isConfigured: false,
      canWrite: false,
      mode: "local-only",
      url,
      async loadSnapshot() {
        return {};
      },
      async persistSnapshot() {
      },
      async flush() {
      }
    };
  }
  const canWrite = Boolean(serviceKey);
  const mode = canWrite ? "supabase-full" : "supabase-read-only";
  const client = createClient(url, activeKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  let syncQueue = Promise.resolve();
  const loadSnapshot = async () => {
    const out = {};
    const [servicesRes, destRes, concertRes, officeRes, citiesRes] = await Promise.all([
      client.from("services").select("*").order("sort_order", { ascending: true }),
      client.from("travel_destinations").select("*").order("sort_order", { ascending: true }),
      client.from("concerts").select("*").order("created_at", { ascending: false }),
      client.from("office_settings").select("*").eq("id", 1).maybeSingle(),
      client.from("cities").select("*").order("sort_order", { ascending: true })
    ]);
    if (servicesRes.error) throw new Error(`services load: ${servicesRes.error.message}`);
    if (destRes.error) throw new Error(`travel_destinations load: ${destRes.error.message}`);
    if (concertRes.error) throw new Error(`concerts load: ${concertRes.error.message}`);
    if (officeRes.error) throw new Error(`office_settings load: ${officeRes.error.message}`);
    if (citiesRes.error) throw new Error(`cities load: ${citiesRes.error.message}`);
    if (servicesRes.data && servicesRes.data.length > 0) {
      out.services = servicesRes.data.map((row) => {
        const imgs = Array.isArray(row.images) && row.images.length > 0 ? row.images : [row.image];
        return {
          id: row.id,
          title: row.title,
          shortTitle: row.short_title,
          category: row.category,
          tagline: row.tagline,
          description: row.description,
          longDescription: row.long_description,
          image: row.image || imgs[0] || "",
          images: imgs.filter(Boolean),
          iconName: row.icon_name,
          isPerPerson: Boolean(row.is_per_person),
          startingPrice: Number(row.starting_price) || 0,
          disclaimer: row.disclaimer || void 0,
          availabilityStatus: row.availability_status || void 0,
          availabilityNote: row.availability_note || void 0,
          additionalServices: Array.isArray(row.additional_services) ? row.additional_services : [],
          plans: Array.isArray(row.plans) ? row.plans : [],
          audienceTiers: Array.isArray(row.audience_tiers) ? row.audience_tiers : void 0
        };
      });
    }
    if (citiesRes.data && citiesRes.data.length > 0) {
      out.cities = citiesRes.data.map((row) => ({
        id: row.id,
        name: row.name,
        state: row.state || "",
        venues: Array.isArray(row.venues) ? row.venues : []
      }));
    }
    if (destRes.data && destRes.data.length > 0) {
      out.destinations = destRes.data.map((row) => ({
        id: row.id,
        name: row.name,
        duration: row.duration,
        region: row.region,
        tagline: row.tagline,
        description: row.description,
        image: row.image,
        packages: Array.isArray(row.packages) ? row.packages : []
      }));
    }
    if (concertRes.data) {
      out.concerts = concertRes.data.map((row) => ({
        id: row.id,
        title: row.title,
        artist: row.artist,
        genre: row.genre,
        date: row.date,
        time: row.time,
        venue: row.venue,
        city: row.city,
        image: row.image,
        description: row.description,
        isFeatured: Boolean(row.is_featured),
        tierPrices: row.tier_prices || { vip: 1500, gold: 800, regular: 499 },
        seats: Array.isArray(row.seats) ? row.seats : []
      }));
    }
    if (officeRes.data) {
      out.officeSettings = {
        officeName: officeRes.data.office_name,
        address: officeRes.data.address,
        latitude: Number(officeRes.data.latitude),
        longitude: Number(officeRes.data.longitude),
        phone: officeRes.data.phone,
        email: officeRes.data.email,
        hours: officeRes.data.hours,
        updatedAt: officeRes.data.updated_at || (/* @__PURE__ */ new Date()).toISOString()
      };
    }
    if (canWrite) {
      const [usersRes, bookingsRes, ticketsRes, inqRes, travelCustRes, svcCustRes, scanRes] = await Promise.all([
        client.from("users").select("*").order("created_at", { ascending: false }),
        client.from("bookings").select("*").order("created_ts", { ascending: false }),
        client.from("ticket_orders").select("*").order("created_ts", { ascending: false }),
        client.from("contact_inquiries").select("*").order("created_ts", { ascending: false }),
        client.from("travel_customizations").select("*").order("created_ts", { ascending: false }),
        client.from("service_customizations").select("*").order("created_ts", { ascending: false }),
        client.from("scan_logs").select("*").order("created_ts", { ascending: false })
      ]);
      if (usersRes.error) throw new Error(`users load: ${usersRes.error.message}`);
      if (bookingsRes.error) throw new Error(`bookings load: ${bookingsRes.error.message}`);
      if (ticketsRes.error) throw new Error(`ticket_orders load: ${ticketsRes.error.message}`);
      if (inqRes.error) throw new Error(`contact_inquiries load: ${inqRes.error.message}`);
      if (travelCustRes.error) throw new Error(`travel_customizations load: ${travelCustRes.error.message}`);
      if (svcCustRes.error) throw new Error(`service_customizations load: ${svcCustRes.error.message}`);
      if (scanRes.error) throw new Error(`scan_logs load: ${scanRes.error.message}`);
      out.users = (usersRes.data ?? []).map((row) => ({
        id: row.id,
        name: row.name,
        email: row.email,
        phone: row.phone || "",
        passwordHash: row.password_hash,
        createdAt: row.created_at || (/* @__PURE__ */ new Date()).toISOString()
      }));
      out.bookings = (bookingsRes.data ?? []).map((row) => ({
        id: row.id,
        userId: row.user_id || void 0,
        serviceId: row.service_id,
        serviceTitle: row.service_title,
        planId: row.plan_id,
        planName: row.plan_name,
        eventDate: row.event_date,
        city: row.city,
        venue: row.venue,
        guestCount: Number(row.guest_count) || 1,
        customerName: row.customer_name,
        customerEmail: row.customer_email,
        customerPhone: row.customer_phone,
        notes: row.notes || void 0,
        selectedAddons: Array.isArray(row.selected_addons) ? row.selected_addons : void 0,
        additionalCharges: row.additional_charges !== null && row.additional_charges !== void 0 ? Number(row.additional_charges) : void 0,
        eventType: row.event_type || void 0,
        coverageDuration: row.coverage_duration || void 0,
        totalAmount: Number(row.total_amount) || 0,
        advanceAmount: Number(row.advance_amount) || 0,
        status: row.status,
        checkedIn: Boolean(row.checked_in),
        checkedInAt: row.checked_in_at || void 0,
        createdAt: row.created_at
      }));
      out.tickets = (ticketsRes.data ?? []).map((row) => ({
        id: row.id,
        userId: row.user_id || void 0,
        ticketCode: row.ticket_code,
        concertId: row.concert_id,
        concertTitle: row.concert_title,
        artist: row.artist,
        concertDate: row.concert_date,
        concertTime: row.concert_time,
        venue: row.venue,
        city: row.city,
        image: row.image,
        seatIds: Array.isArray(row.seat_ids) ? row.seat_ids : [],
        zones: Array.isArray(row.zones) ? row.zones : [],
        holderName: row.holder_name,
        holderEmail: row.holder_email,
        paymentMethod: row.payment_method,
        totalPaid: Number(row.total_paid) || 0,
        purchasedAt: row.purchased_at,
        scanned: Boolean(row.scanned),
        scannedAt: row.scanned_at || void 0
      }));
      out.inquiries = (inqRes.data ?? []).map((row) => ({
        id: row.id,
        name: row.name,
        email: row.email,
        phone: row.phone || "",
        topic: row.topic,
        message: row.message,
        status: row.status,
        createdAt: row.created_at
      }));
      out.customizations = (travelCustRes.data ?? []).map((row) => ({
        id: row.id,
        userId: row.user_id || void 0,
        destinationId: row.destination_id,
        destinationName: row.destination_name,
        packageId: row.package_id,
        packageName: row.package_name,
        basePackagePrice: Number(row.base_package_price) || 0,
        travellers: Number(row.travellers) || 1,
        accommodation: row.accommodation,
        transportation: row.transportation,
        additionalSightseeing: row.additional_sightseeing || "",
        preferredDate: row.preferred_date,
        customerName: row.customer_name,
        customerEmail: row.customer_email,
        customerPhone: row.customer_phone || "",
        notes: row.notes || void 0,
        estimatedPrice: row.estimated_price !== null && row.estimated_price !== void 0 ? Number(row.estimated_price) : null,
        requiresAdminApproval: Boolean(row.requires_admin_approval),
        quotedPrice: row.quoted_price !== null && row.quoted_price !== void 0 ? Number(row.quoted_price) : void 0,
        adminNote: row.admin_note || void 0,
        status: row.status,
        createdAt: row.created_at
      }));
      out.serviceCustomizations = (svcCustRes.data ?? []).map((row) => ({
        id: row.id,
        userId: row.user_id || void 0,
        serviceId: row.service_id,
        serviceTitle: row.service_title,
        planId: row.plan_id,
        planName: row.plan_name,
        basePackagePrice: Number(row.base_package_price) || 0,
        eventDate: row.event_date,
        location: row.location,
        expectedGuests: Number(row.expected_guests) || 1,
        eventType: row.event_type || void 0,
        coverageDuration: row.coverage_duration || void 0,
        requestedArtistOrDirector: row.requested_artist_or_director || void 0,
        selectedAddons: Array.isArray(row.selected_addons) ? row.selected_addons : [],
        additionalChargesTotal: Number(row.additional_charges_total) || 0,
        customNotes: row.custom_notes || "",
        estimatedPrice: row.estimated_price !== null && row.estimated_price !== void 0 ? Number(row.estimated_price) : null,
        requiresAdminApproval: Boolean(row.requires_admin_approval),
        quotedPrice: row.quoted_price !== null && row.quoted_price !== void 0 ? Number(row.quoted_price) : void 0,
        adminNote: row.admin_note || void 0,
        customerName: row.customer_name,
        customerEmail: row.customer_email,
        customerPhone: row.customer_phone || "",
        status: row.status,
        createdAt: row.created_at
      }));
      out.scanLogs = (scanRes.data ?? []).map((row) => ({
        id: row.id,
        ticketCode: row.ticket_code,
        passKind: row.pass_kind || void 0,
        status: row.status,
        holderName: row.holder_name || void 0,
        concertTitle: row.concert_title || void 0,
        seats: row.seats || void 0,
        timestamp: row.timestamp
      }));
    }
    return out;
  };
  const persistSnapshot = (snapshot) => {
    if (!canWrite) return Promise.resolve();
    const task = async () => {
      await syncTableRows(
        client,
        "services",
        snapshot.services.map((s, idx) => ({
          id: s.id,
          sort_order: idx,
          title: s.title,
          short_title: s.shortTitle,
          category: s.category,
          tagline: s.tagline,
          description: s.description,
          long_description: s.longDescription,
          image: s.image,
          images: s.images ?? [s.image].filter(Boolean),
          icon_name: s.iconName,
          is_per_person: Boolean(s.isPerPerson),
          starting_price: s.startingPrice,
          disclaimer: s.disclaimer ?? null,
          availability_status: s.availabilityStatus ?? null,
          availability_note: s.availabilityNote ?? null,
          additional_services: s.additionalServices ?? [],
          plans: s.plans,
          audience_tiers: s.audienceTiers ?? null,
          updated_at: (/* @__PURE__ */ new Date()).toISOString()
        }))
      );
      await syncTableRows(
        client,
        "travel_destinations",
        snapshot.destinations.map((d, idx) => ({
          id: d.id,
          sort_order: idx,
          name: d.name,
          duration: d.duration,
          region: d.region,
          tagline: d.tagline,
          description: d.description,
          image: d.image,
          packages: d.packages,
          updated_at: (/* @__PURE__ */ new Date()).toISOString()
        }))
      );
      await syncTableRows(
        client,
        "cities",
        snapshot.cities.map((c, idx) => ({
          id: c.id,
          sort_order: idx,
          name: c.name,
          state: c.state,
          venues: c.venues,
          updated_at: (/* @__PURE__ */ new Date()).toISOString()
        }))
      );
      await syncTableRows(
        client,
        "users",
        snapshot.users.map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          phone: u.phone,
          password_hash: u.passwordHash,
          created_at: u.createdAt
        }))
      );
      await syncTableRows(
        client,
        "concerts",
        snapshot.concerts.map((c) => ({
          id: c.id,
          title: c.title,
          artist: c.artist,
          genre: c.genre,
          date: c.date,
          time: c.time,
          venue: c.venue,
          city: c.city,
          image: c.image,
          description: c.description,
          is_featured: Boolean(c.isFeatured),
          tier_prices: c.tierPrices,
          seats: c.seats
        }))
      );
      await syncTableRows(
        client,
        "bookings",
        snapshot.bookings.map((b) => ({
          id: b.id,
          user_id: b.userId ?? null,
          service_id: b.serviceId,
          service_title: b.serviceTitle,
          plan_id: b.planId,
          plan_name: b.planName,
          event_date: b.eventDate,
          city: b.city,
          venue: b.venue,
          guest_count: b.guestCount,
          customer_name: b.customerName,
          customer_email: b.customerEmail,
          customer_phone: b.customerPhone,
          notes: b.notes ?? null,
          selected_addons: b.selectedAddons ?? null,
          additional_charges: b.additionalCharges ?? null,
          event_type: b.eventType ?? null,
          coverage_duration: b.coverageDuration ?? null,
          total_amount: b.totalAmount,
          advance_amount: b.advanceAmount,
          status: b.status,
          checked_in: Boolean(b.checkedIn),
          checked_in_at: b.checkedInAt ?? null,
          created_at: b.createdAt
        }))
      );
      await syncTableRows(
        client,
        "ticket_orders",
        snapshot.tickets.map((t) => ({
          id: t.id,
          user_id: t.userId ?? null,
          ticket_code: t.ticketCode,
          concert_id: t.concertId,
          concert_title: t.concertTitle,
          artist: t.artist,
          concert_date: t.concertDate,
          concert_time: t.concertTime,
          venue: t.venue,
          city: t.city,
          image: t.image,
          seat_ids: t.seatIds,
          zones: t.zones,
          holder_name: t.holderName,
          holder_email: t.holderEmail,
          payment_method: t.paymentMethod,
          total_paid: t.totalPaid,
          purchased_at: t.purchasedAt,
          scanned: Boolean(t.scanned),
          scanned_at: t.scannedAt ?? null
        }))
      );
      await syncTableRows(
        client,
        "contact_inquiries",
        snapshot.inquiries.map((inq) => ({
          id: inq.id,
          name: inq.name,
          email: inq.email,
          phone: inq.phone,
          topic: inq.topic,
          message: inq.message,
          status: inq.status,
          created_at: inq.createdAt
        }))
      );
      await syncTableRows(
        client,
        "travel_customizations",
        snapshot.customizations.map((c) => ({
          id: c.id,
          user_id: c.userId ?? null,
          destination_id: c.destinationId,
          destination_name: c.destinationName,
          package_id: c.packageId,
          package_name: c.packageName,
          base_package_price: c.basePackagePrice,
          travellers: c.travellers,
          accommodation: c.accommodation,
          transportation: c.transportation,
          additional_sightseeing: c.additionalSightseeing,
          preferred_date: c.preferredDate,
          customer_name: c.customerName,
          customer_email: c.customerEmail,
          customer_phone: c.customerPhone,
          notes: c.notes ?? null,
          estimated_price: c.estimatedPrice,
          requires_admin_approval: c.requiresAdminApproval,
          quoted_price: c.quotedPrice ?? null,
          admin_note: c.adminNote ?? null,
          status: c.status,
          created_at: c.createdAt
        }))
      );
      await syncTableRows(
        client,
        "service_customizations",
        snapshot.serviceCustomizations.map((c) => ({
          id: c.id,
          user_id: c.userId ?? null,
          service_id: c.serviceId,
          service_title: c.serviceTitle,
          plan_id: c.planId,
          plan_name: c.planName,
          base_package_price: c.basePackagePrice,
          event_date: c.eventDate,
          location: c.location,
          expected_guests: c.expectedGuests,
          event_type: c.eventType ?? null,
          coverage_duration: c.coverageDuration ?? null,
          requested_artist_or_director: c.requestedArtistOrDirector ?? null,
          selected_addons: c.selectedAddons,
          additional_charges_total: c.additionalChargesTotal,
          custom_notes: c.customNotes,
          estimated_price: c.estimatedPrice,
          requires_admin_approval: c.requiresAdminApproval,
          quoted_price: c.quotedPrice ?? null,
          admin_note: c.adminNote ?? null,
          customer_name: c.customerName,
          customer_email: c.customerEmail,
          customer_phone: c.customerPhone,
          status: c.status,
          created_at: c.createdAt
        }))
      );
      await syncTableRows(
        client,
        "scan_logs",
        snapshot.scanLogs.map((l) => ({
          id: l.id,
          ticket_code: l.ticketCode,
          pass_kind: l.passKind ?? null,
          status: l.status,
          holder_name: l.holderName ?? null,
          concert_title: l.concertTitle ?? null,
          seats: l.seats ?? null,
          timestamp: l.timestamp
        }))
      );
      const { error: officeErr } = await client.from("office_settings").upsert(
        {
          id: 1,
          office_name: snapshot.officeSettings.officeName,
          address: snapshot.officeSettings.address,
          latitude: snapshot.officeSettings.latitude,
          longitude: snapshot.officeSettings.longitude,
          phone: snapshot.officeSettings.phone,
          email: snapshot.officeSettings.email,
          hours: snapshot.officeSettings.hours,
          updated_at: snapshot.officeSettings.updatedAt || (/* @__PURE__ */ new Date()).toISOString()
        },
        { onConflict: "id" }
      );
      if (officeErr) {
        throw new Error(`Supabase upsert on office_settings failed: ${officeErr.message}`);
      }
    };
    syncQueue = syncQueue.then(task, task);
    return syncQueue;
  };
  return {
    isConfigured: true,
    canWrite,
    mode,
    url,
    loadSnapshot,
    persistSnapshot,
    async flush() {
      await syncQueue;
    }
  };
}

// server/imageResolver.ts
import crypto2 from "node:crypto";
import fs2 from "node:fs";
import path2 from "node:path";
var USER_AGENT = "MMEventNest/1.0 (https://mm-eventnest.web.app)";
async function fetchWikipediaSummaryImage(title) {
  const clean = title.trim();
  if (!clean) return null;
  const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
    clean.replace(/\s+/g, "_")
  )}`;
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    signal: AbortSignal.timeout(4e3)
  });
  if (!res.ok) return null;
  const data = await res.json();
  if (data.type === "disambiguation") return null;
  const imgUrl = data.thumbnail?.source || data.originalimage?.source;
  if (!imgUrl || !imgUrl.startsWith("http")) return null;
  return imgUrl.replace(/\/(\d+)px-/, "/1280px-");
}
async function fetchWikipediaSearchImage(query) {
  const url = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
    query
  )}&gsrlimit=1&prop=pageimages&pithumbsize=1280&format=json`;
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    signal: AbortSignal.timeout(4e3)
  });
  if (!res.ok) return null;
  const data = await res.json();
  const pages = data.query?.pages ? Object.values(data.query.pages) : [];
  const src = pages[0]?.thumbnail?.source;
  return src && src.startsWith("http") ? src : null;
}
async function resolvePlaceImage(placeName, region, uploadsDir) {
  try {
    let remoteUrl = await fetchWikipediaSummaryImage(placeName);
    if (!remoteUrl) {
      remoteUrl = await fetchWikipediaSearchImage(
        `${placeName.trim()} ${region?.trim() || ""} India`.trim()
      );
    }
    if (!remoteUrl) return null;
    const imgRes = await fetch(remoteUrl, {
      headers: { "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(5e3)
    });
    if (!imgRes.ok) return null;
    const ct = (imgRes.headers.get("content-type") || "").toLowerCase();
    if (!ct.startsWith("image/")) return null;
    const buf = Buffer.from(await imgRes.arrayBuffer());
    if (buf.length === 0 || buf.length > 5 * 1024 * 1024) return null;
    const ext = ct.includes("png") ? "png" : ct.includes("webp") ? "webp" : "jpg";
    const slug = placeName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "place";
    const filename = `place-${slug}-${crypto2.randomBytes(3).toString("hex")}.${ext}`;
    fs2.mkdirSync(uploadsDir, { recursive: true });
    fs2.writeFileSync(path2.join(uploadsDir, filename), buf);
    return `/uploads/${filename}`;
  } catch {
    return null;
  }
}

// server.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = path3.dirname(__filename);
dotenv.config({ path: path3.resolve(__dirname, ".env") });
function saveUploadedBase64Image(req, res, uploadsDir, prefix = "media") {
  const dataUrl = typeof req.body?.dataUrl === "string" ? req.body.dataUrl : "";
  const match = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    res.status(400).json({ error: "Please upload a valid JPG, PNG, or WebP image." });
    return;
  }
  const ext = match[1] === "jpeg" ? "jpg" : match[1];
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
    res.status(400).json({ error: "Image size must be under 5 MB." });
    return;
  }
  const filename = `${prefix}-${Date.now()}-${crypto3.randomBytes(4).toString("hex")}.${ext}`;
  fs3.writeFileSync(path3.join(uploadsDir, filename), buffer);
  res.status(201).json({ imageUrl: `/uploads/${filename}` });
}
async function createServerApp(options = {}) {
  const app = express();
  const auth = options.authManager ?? new AdminAuthManager(loadAdminAuthConfig(process.env));
  const customerAuth = options.customerAuthManager ?? new CustomerAuthManager(process.env.SESSION_SECRET || process.env.ADMIN_SESSION_SECRET);
  const emailService = options.emailService ?? new EmailNotificationService(void 0, process.env);
  const supabase = options.store ? null : createSupabaseBackendBridge(process.env);
  const store = options.store ?? new EventNestStore({
    dbPath: path3.resolve(__dirname, "server/database.json"),
    supabase
  });
  if (!options.store) {
    await store.initFromSupabase();
  }
  const uploadsDir = path3.resolve(__dirname, "uploads");
  fs3.mkdirSync(uploadsDir, { recursive: true });
  const isProd = options.isProduction ?? (process.env.NODE_ENV === "production" || process.argv.includes("--prod"));
  const enableVite = options.enableVite ?? !isProd;
  app.disable("x-powered-by");
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "same-origin");
    next();
  });
  app.use(express.json({ limit: "8mb" }));
  app.use("/uploads", express.static(uploadsDir));
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, database: store.getDatabaseStatus() });
  });
  app.get("/api/storefront", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json(store.getPublicStorefront());
  });
  app.get("/api/cities", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ cities: store.getCities() });
  });
  app.get("/api/office", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ officeSettings: store.getOfficeSettings() });
  });
  app.get("/api/auth/session", (req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    const session = customerAuth.getSessionFromRequest(req);
    if (!session) {
      res.json({ authenticated: false, user: null });
      return;
    }
    const existing = store.findCustomerById(session.userId);
    res.json({
      authenticated: true,
      user: existing ?? {
        id: session.userId,
        name: session.name,
        email: session.email,
        phone: "",
        createdAt: new Date(session.expiresAt).toISOString()
      }
    });
  });
  app.post("/api/auth/signup", verifySameOrigin, async (req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    const result = store.registerCustomer(req.body ?? {});
    if (!result.ok) {
      res.status(result.statusCode).json({ error: result.error });
      return;
    }
    const { token } = customerAuth.createSessionToken(result.user);
    customerAuth.setSessionCookie(res, token, req);
    const emailNotification = await emailService.sendLoginSuccessNotification({
      recipientEmail: result.user.email,
      userName: result.user.name,
      loginTimestampIso: (/* @__PURE__ */ new Date()).toISOString(),
      loginChannel: "New Account Registration & Sign-In"
    });
    res.status(201).json({ authenticated: true, user: result.user, token, emailNotification });
  });
  app.post("/api/auth/login", verifySameOrigin, async (req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    const result = store.authenticateCustomer(req.body ?? {});
    if (!result.ok) {
      res.status(result.statusCode).json({ error: result.error });
      return;
    }
    const { token } = customerAuth.createSessionToken(result.user);
    customerAuth.setSessionCookie(res, token, req);
    const emailNotification = await emailService.sendLoginSuccessNotification({
      recipientEmail: result.user.email,
      userName: result.user.name,
      loginTimestampIso: (/* @__PURE__ */ new Date()).toISOString()
    });
    res.json({ authenticated: true, user: result.user, token, emailNotification });
  });
  app.post("/api/auth/logout", verifySameOrigin, (req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    customerAuth.clearSessionCookie(res, req);
    res.json({ authenticated: false, user: null });
  });
  app.get("/api/customer/orders", customerAuth.requireCustomerAuth, (req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    const session = req.customerSession;
    res.json(store.getCustomerOrders(session.userId, session.email));
  });
  app.post(
    "/api/bookings",
    verifySameOrigin,
    customerAuth.requireCustomerAuth,
    async (req, res) => {
      const session = req.customerSession;
      const result = store.addBooking({
        ...req.body ?? {},
        userId: session.userId,
        customerEmail: req.body?.customerEmail || session.email
      });
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      const emailNotification = await emailService.sendEventBookingConfirmation({
        recipientEmail: result.booking.customerEmail,
        customerName: result.booking.customerName,
        bookingId: result.booking.id,
        serviceTitle: result.booking.serviceTitle,
        planName: result.booking.planName,
        eventDate: result.booking.eventDate,
        venue: result.booking.venue,
        city: result.booking.city,
        guestCount: result.booking.guestCount,
        totalAmount: result.booking.totalAmount,
        advanceAmount: result.booking.advanceAmount
      });
      res.status(201).json({ booking: result.booking, emailNotification });
    }
  );
  app.post(
    "/api/bookings/:id/cancel",
    verifySameOrigin,
    customerAuth.requireCustomerAuth,
    (req, res) => {
      const session = req.customerSession;
      const result = store.cancelCustomerBooking(req.params.id, {
        userId: session.userId,
        email: session.email
      });
      if (!result.ok) {
        res.status(result.statusCode).json({ error: result.error });
        return;
      }
      res.json({ booking: result.booking });
    }
  );
  app.post(
    "/api/tickets",
    verifySameOrigin,
    customerAuth.requireCustomerAuth,
    async (req, res) => {
      const session = req.customerSession;
      const result = store.addTicketOrder({
        ...req.body ?? {},
        userId: session.userId,
        holderEmail: req.body?.holderEmail || session.email
      });
      if (!result.ok) {
        res.status(result.statusCode).json({ error: result.error });
        return;
      }
      const emailNotification = await emailService.sendTicketConfirmation({
        recipientEmail: result.order.holderEmail,
        holderName: result.order.holderName,
        ticketCode: result.order.ticketCode,
        bookingId: result.order.id,
        concertTitle: result.order.concertTitle,
        artist: result.order.artist,
        concertDate: result.order.concertDate,
        concertTime: result.order.concertTime,
        venue: result.order.venue,
        city: result.order.city,
        seatIds: result.order.seatIds,
        zones: result.order.zones,
        totalPaid: result.order.totalPaid,
        paymentMethod: result.order.paymentMethod,
        purchasedAt: result.order.purchasedAt
      });
      res.status(201).json({ order: result.order, concert: result.concert, emailNotification });
    }
  );
  app.post("/api/inquiries", (req, res) => {
    const result = store.addInquiry(req.body);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json({ inquiry: result.inquiry });
  });
  app.get("/api/travel/destinations", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ destinations: store.getDestinations() });
  });
  app.post(
    "/api/travel/customizations",
    verifySameOrigin,
    customerAuth.requireCustomerAuth,
    async (req, res) => {
      const session = req.customerSession;
      const result = store.addTravelCustomization({
        ...req.body ?? {},
        userId: session.userId,
        customerEmail: req.body?.customerEmail || session.email
      });
      if (!result.ok) {
        res.status(result.statusCode).json({ error: result.error });
        return;
      }
      const emailNotification = await emailService.sendCustomizationConfirmation({
        recipientEmail: result.request.customerEmail,
        customerName: result.request.customerName,
        requestId: result.request.id,
        categoryLabel: `Travel \xB7 ${result.request.destinationName}`,
        packageTitle: `${result.request.packageName} (${result.request.travellers} travellers)`,
        eventDate: result.request.preferredDate,
        location: result.request.destinationName,
        notes: result.request.notes
      });
      res.status(201).json({ request: result.request, emailNotification });
    }
  );
  app.post(
    "/api/services/customizations",
    verifySameOrigin,
    customerAuth.requireCustomerAuth,
    async (req, res) => {
      const session = req.customerSession;
      const result = store.addServiceCustomization({
        ...req.body ?? {},
        userId: session.userId,
        customerEmail: req.body?.customerEmail || session.email
      });
      if (!result.ok) {
        res.status(result.statusCode).json({ error: result.error });
        return;
      }
      const emailNotification = await emailService.sendCustomizationConfirmation({
        recipientEmail: result.request.customerEmail,
        customerName: result.request.customerName,
        requestId: result.request.id,
        categoryLabel: result.request.serviceTitle,
        packageTitle: result.request.planName,
        eventDate: result.request.eventDate,
        location: result.request.location,
        notes: result.request.customNotes
      });
      res.status(201).json({ request: result.request, emailNotification });
    }
  );
  app.get("/api/admin/session", (req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    const session = auth.getSessionFromRequest(req);
    if (!session) {
      res.json({ authenticated: false, username: null });
      return;
    }
    res.json({ authenticated: true, username: session.username });
  });
  app.post("/api/admin/login", verifySameOrigin, (req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    const clientIp = req.ip || req.socket.remoteAddress || "local";
    const rate = auth.checkRateLimit(clientIp);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Too many login attempts. Please retry in ${rate.retryAfterSeconds}s.`
      });
      return;
    }
    const username = typeof req.body?.username === "string" ? req.body.username : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    const check = auth.verifyCredentials(username, password);
    if (!check.ok) {
      auth.recordLoginFailure(clientIp);
      res.status(401).json({
        error: check.reason === "not_configured" ? "Admin credentials are not configured on the server." : "Invalid admin username or password."
      });
      return;
    }
    auth.clearLoginFailures(clientIp);
    const { token } = auth.createSession(check.username);
    auth.setSessionCookie(res, token, req);
    res.json({ authenticated: true, username: check.username, token });
  });
  app.post("/api/admin/logout", verifySameOrigin, (req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    const cookies = parseCookies(req.headers.cookie);
    auth.destroySessionToken(cookies[SESSION_COOKIE_NAME]);
    auth.clearSessionCookie(res, req);
    res.json({ authenticated: false, username: null });
  });
  app.use("/api/admin", auth.requireAdminAuth);
  app.get("/api/admin/email-logs", (_req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.json({
      configured: emailService.isConfigured,
      provider: emailService.provider,
      emailFrom: emailService.fromAddress,
      logs: emailService.history
    });
  });
  app.get("/api/admin/email-settings", (_req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.json({
      configured: emailService.isConfigured,
      provider: emailService.provider,
      emailFrom: emailService.fromAddress,
      hasResendKey: Boolean((process.env.RESEND_API_KEY || "").trim()),
      hasBrevoKey: Boolean((process.env.BREVO_API_KEY || "").trim()),
      hasGmailSmtp: Boolean(
        (process.env.GMAIL_USER || "").trim() && (process.env.GMAIL_APP_PASSWORD || "").trim()
      )
    });
  });
  app.patch("/api/admin/email-settings", verifySameOrigin, (req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    const body = req.body ?? {};
    emailService.configureFromCredentials(body);
    if (!options.emailService) {
      if (body.brevoApiKey?.trim()) process.env.BREVO_API_KEY = body.brevoApiKey.trim();
      if (body.resendApiKey?.trim()) process.env.RESEND_API_KEY = body.resendApiKey.trim();
      if (body.gmailUser?.trim()) process.env.GMAIL_USER = body.gmailUser.trim();
      if (body.gmailAppPassword?.trim()) process.env.GMAIL_APP_PASSWORD = body.gmailAppPassword.trim();
      if (body.emailFrom?.trim()) process.env.EMAIL_FROM = body.emailFrom.trim();
    }
    res.json({
      configured: emailService.isConfigured,
      provider: emailService.provider,
      emailFrom: emailService.fromAddress
    });
  });
  app.post("/api/admin/email-test", verifySameOrigin, async (req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    const recipientEmail = typeof req.body?.recipientEmail === "string" ? req.body.recipientEmail.trim() : store.getOfficeSettings().email;
    const emailNotification = await emailService.sendTestEmail(recipientEmail);
    res.status(emailNotification.sent ? 200 : 400).json({ emailNotification });
  });
  app.get("/api/admin/dashboard", (_req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.json(store.getAdminDashboard());
  });
  app.get("/api/admin/office", (_req, res) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.json({ officeSettings: store.getOfficeSettings() });
  });
  app.patch(
    "/api/admin/office",
    verifySameOrigin,
    (req, res) => {
      const body = req.body ?? {};
      if (typeof body.address !== "string" || !body.address.trim()) {
        res.status(400).json({ error: "Office address is required." });
        return;
      }
      const officeSettings = store.updateOfficeSettings({
        officeName: typeof body.officeName === "string" ? body.officeName : void 0,
        address: body.address,
        latitude: body.latitude !== void 0 ? Number(body.latitude) : void 0,
        longitude: body.longitude !== void 0 ? Number(body.longitude) : void 0,
        phone: typeof body.phone === "string" ? body.phone : void 0,
        email: typeof body.email === "string" ? body.email : void 0,
        hours: typeof body.hours === "string" ? body.hours : void 0
      });
      res.json({ officeSettings });
    }
  );
  app.patch(
    "/api/admin/bookings/:id/status",
    verifySameOrigin,
    (req, res) => {
      const status = req.body?.status;
      if (status !== "confirmed" && status !== "cancelled" && status !== "pending") {
        res.status(400).json({ error: "Invalid booking status." });
        return;
      }
      const updated = store.updateBookingStatus(req.params.id, status);
      if (!updated) {
        res.status(404).json({ error: "Booking not found." });
        return;
      }
      res.json({ booking: updated });
    }
  );
  app.delete(
    "/api/admin/bookings/:id",
    verifySameOrigin,
    (req, res) => {
      const deleted = store.deleteBooking(req.params.id);
      if (!deleted) {
        res.status(404).json({ error: "Booking not found." });
        return;
      }
      res.json({ deleted: true, id: req.params.id });
    }
  );
  app.delete(
    "/api/admin/tickets/:id",
    verifySameOrigin,
    (req, res) => {
      const outcome = store.deleteTicketOrder(req.params.id);
      if (!outcome.deleted) {
        res.status(404).json({ error: "Ticket order not found." });
        return;
      }
      res.json({ deleted: true, id: req.params.id, concert: outcome.concert });
    }
  );
  app.post(
    "/api/admin/services/:serviceId/plans",
    verifySameOrigin,
    (req, res) => {
      const serviceId = req.params.serviceId;
      const updated = store.addServicePlan(serviceId, req.body);
      if (!updated) {
        res.status(400).json({ error: "Unable to add service plan (check name or duplicates)." });
        return;
      }
      res.status(201).json({ service: updated });
    }
  );
  app.patch(
    "/api/admin/services/:serviceId/plans/:planId",
    verifySameOrigin,
    (req, res) => {
      const serviceId = req.params.serviceId;
      const planId = req.params.planId;
      const updated = store.updateServicePlan(serviceId, planId, {
        name: req.body?.name,
        subtitle: req.body?.subtitle,
        price: req.body?.price,
        description: req.body?.description,
        features: req.body?.features,
        isPopular: req.body?.isPopular
      });
      if (!updated) {
        res.status(404).json({ error: "Service or plan not found." });
        return;
      }
      res.json({ service: updated });
    }
  );
  app.delete(
    "/api/admin/services/:serviceId/plans/:planId",
    verifySameOrigin,
    (req, res) => {
      const serviceId = req.params.serviceId;
      const planId = req.params.planId;
      const updated = store.deleteServicePlan(serviceId, planId);
      if (!updated) {
        res.status(404).json({ error: "Service or plan not found." });
        return;
      }
      res.json({ service: updated });
    }
  );
  app.post(
    "/api/admin/services/:serviceId/addons",
    verifySameOrigin,
    (req, res) => {
      const updated = store.addServiceAddon(req.params.serviceId, req.body);
      if (!updated) {
        res.status(400).json({ error: "Unable to add additional service item." });
        return;
      }
      res.status(201).json({ service: updated });
    }
  );
  app.patch(
    "/api/admin/services/:serviceId/addons/:addonId",
    verifySameOrigin,
    (req, res) => {
      const updated = store.updateServiceAddon(
        req.params.serviceId,
        req.params.addonId,
        req.body ?? {}
      );
      if (!updated) {
        res.status(404).json({ error: "Additional service item not found." });
        return;
      }
      res.json({ service: updated });
    }
  );
  app.delete(
    "/api/admin/services/:serviceId/addons/:addonId",
    verifySameOrigin,
    (req, res) => {
      const updated = store.deleteServiceAddon(
        req.params.serviceId,
        req.params.addonId
      );
      if (!updated) {
        res.status(404).json({ error: "Additional service item not found." });
        return;
      }
      res.json({ service: updated });
    }
  );
  app.patch(
    "/api/admin/services/:serviceId/availability",
    verifySameOrigin,
    (req, res) => {
      const updated = store.updateServiceAvailability(
        req.params.serviceId,
        req.body ?? {}
      );
      if (!updated) {
        res.status(404).json({ error: "Service not found." });
        return;
      }
      res.json({ service: updated });
    }
  );
  app.patch(
    "/api/admin/services/customizations/:id",
    verifySameOrigin,
    (req, res) => {
      const status = req.body?.status;
      if (status !== "approved" && status !== "rejected") {
        res.status(400).json({ error: "Status must be approved or rejected." });
        return;
      }
      const updated = store.reviewServiceCustomization(
        req.params.id,
        status,
        req.body?.quotedPrice,
        req.body?.adminNote
      );
      if (!updated) {
        res.status(404).json({ error: "Service customization request not found." });
        return;
      }
      res.json({ request: updated });
    }
  );
  app.patch(
    "/api/admin/concerts/:concertId",
    verifySameOrigin,
    (req, res) => {
      const updated = store.updateConcert(req.params.concertId, req.body);
      if (!updated) {
        res.status(404).json({ error: "Concert not found." });
        return;
      }
      res.json({ concert: updated });
    }
  );
  app.delete(
    "/api/admin/concerts/:concertId",
    verifySameOrigin,
    (req, res) => {
      const deleted = store.deleteConcert(req.params.concertId);
      if (!deleted) {
        res.status(404).json({ error: "Concert not found." });
        return;
      }
      res.json({ deleted: true, id: req.params.concertId });
    }
  );
  app.patch(
    "/api/admin/concerts/:concertId/prices",
    verifySameOrigin,
    (req, res) => {
      const tierPrices = req.body?.tierPrices;
      if (!tierPrices) {
        res.status(400).json({ error: "Missing tierPrices payload." });
        return;
      }
      const updated = store.updateConcertPrices(req.params.concertId, tierPrices);
      if (!updated) {
        res.status(404).json({ error: "Concert not found." });
        return;
      }
      res.json({ concert: updated });
    }
  );
  app.post(
    "/api/admin/concerts",
    verifySameOrigin,
    (req, res) => {
      const created = store.addConcert(req.body);
      if (!created) {
        res.status(400).json({ error: "Concert title, artist, and venue are required." });
        return;
      }
      res.status(201).json({ concert: created });
    }
  );
  app.post(
    "/api/admin/tickets/verify",
    verifySameOrigin,
    (req, res) => {
      const code = typeof req.body?.code === "string" ? req.body.code : "";
      const outcome = store.verifyAndScanTicket(code);
      res.json(outcome);
    }
  );
  app.patch(
    "/api/admin/inquiries/:id/status",
    verifySameOrigin,
    (req, res) => {
      const status = req.body?.status;
      if (status !== "new" && status !== "resolved") {
        res.status(400).json({ error: "Invalid inquiry status." });
        return;
      }
      const updated = store.updateInquiryStatus(req.params.id, status);
      if (!updated) {
        res.status(404).json({ error: "Inquiry not found." });
        return;
      }
      res.json({ inquiry: updated });
    }
  );
  app.delete(
    "/api/admin/inquiries/:id",
    verifySameOrigin,
    (req, res) => {
      const deleted = store.deleteInquiry(req.params.id);
      if (!deleted) {
        res.status(404).json({ error: "Inquiry not found." });
        return;
      }
      res.json({ deleted: true, id: req.params.id });
    }
  );
  app.post(
    "/api/admin/upload-image",
    verifySameOrigin,
    (req, res) => {
      saveUploadedBase64Image(req, res, uploadsDir, "media");
    }
  );
  app.patch(
    "/api/admin/services/:serviceId",
    verifySameOrigin,
    (req, res) => {
      const updated = store.updateServiceDetails(req.params.serviceId, req.body ?? {});
      if (!updated) {
        res.status(404).json({ error: "Service not found." });
        return;
      }
      res.json({ service: updated });
    }
  );
  app.post(
    "/api/admin/services/:serviceId/images",
    verifySameOrigin,
    (req, res) => {
      const imageUrl = typeof req.body?.imageUrl === "string" ? req.body.imageUrl.trim() : "";
      if (!imageUrl) {
        res.status(400).json({ error: "Valid imageUrl is required." });
        return;
      }
      const updated = store.addServiceImage(
        req.params.serviceId,
        imageUrl,
        Boolean(req.body?.makeCover)
      );
      if (!updated) {
        res.status(404).json({ error: "Service not found or invalid image URL." });
        return;
      }
      res.status(201).json({ service: updated });
    }
  );
  app.patch(
    "/api/admin/services/:serviceId/images",
    verifySameOrigin,
    (req, res) => {
      const updated = store.replaceServiceImage(req.params.serviceId, {
        oldUrl: typeof req.body?.oldUrl === "string" ? req.body.oldUrl : void 0,
        newUrl: typeof req.body?.newUrl === "string" ? req.body.newUrl : void 0,
        setAsCover: typeof req.body?.setAsCover === "boolean" ? req.body.setAsCover : void 0
      });
      if (!updated) {
        res.status(404).json({ error: "Service or image not found." });
        return;
      }
      res.json({ service: updated });
    }
  );
  app.delete(
    "/api/admin/services/:serviceId/images",
    verifySameOrigin,
    (req, res) => {
      const imageUrl = typeof req.body?.imageUrl === "string" ? req.body.imageUrl : "";
      if (!imageUrl) {
        res.status(400).json({ error: "imageUrl is required." });
        return;
      }
      const updated = store.deleteServiceImage(req.params.serviceId, imageUrl);
      if (!updated) {
        res.status(404).json({ error: "Service or image not found." });
        return;
      }
      res.json({ service: updated });
    }
  );
  app.post(
    "/api/admin/cities",
    verifySameOrigin,
    (req, res) => {
      const result = store.addCity(req.body ?? {});
      if (!result.ok) {
        res.status(result.statusCode).json({ error: result.error });
        return;
      }
      res.status(201).json({ city: result.city });
    }
  );
  app.patch(
    "/api/admin/cities/:cityId",
    verifySameOrigin,
    (req, res) => {
      const result = store.updateCity(req.params.cityId, req.body ?? {});
      if (!result.ok) {
        res.status(result.statusCode).json({ error: result.error });
        return;
      }
      res.json({ city: result.city });
    }
  );
  app.delete(
    "/api/admin/cities/:cityId",
    verifySameOrigin,
    (req, res) => {
      const deleted = store.deleteCity(req.params.cityId);
      if (!deleted) {
        res.status(404).json({ error: "City not found." });
        return;
      }
      res.json({ deleted: true, id: req.params.cityId });
    }
  );
  app.post(
    "/api/admin/cities/:cityId/venues",
    verifySameOrigin,
    (req, res) => {
      const result = store.addVenueToCity(req.params.cityId, req.body ?? {});
      if (!result.ok) {
        res.status(result.statusCode).json({ error: result.error });
        return;
      }
      res.status(201).json({ city: result.city });
    }
  );
  app.patch(
    "/api/admin/cities/:cityId/venues/:venueId",
    verifySameOrigin,
    (req, res) => {
      const result = store.updateVenueInCity(req.params.cityId, req.params.venueId, req.body ?? {});
      if (!result.ok) {
        res.status(result.statusCode).json({ error: result.error });
        return;
      }
      res.json({ city: result.city });
    }
  );
  app.delete(
    "/api/admin/cities/:cityId/venues/:venueId",
    verifySameOrigin,
    (req, res) => {
      const updated = store.deleteVenueFromCity(req.params.cityId, req.params.venueId);
      if (!updated) {
        res.status(404).json({ error: "City or venue not found." });
        return;
      }
      res.json({ city: updated });
    }
  );
  app.post(
    "/api/admin/travel/upload-image",
    verifySameOrigin,
    (req, res) => {
      saveUploadedBase64Image(req, res, uploadsDir, "dest");
    }
  );
  app.post(
    "/api/admin/travel/destinations",
    verifySameOrigin,
    async (req, res) => {
      const payload = { ...req.body ?? {} };
      if (!String(payload.image || "").trim() && typeof payload.name === "string") {
        const fetchedImage = await resolvePlaceImage(payload.name, payload.region, uploadsDir);
        if (fetchedImage) {
          payload.image = fetchedImage;
        }
      }
      const result = store.addDestination(payload);
      if (!result.ok) {
        res.status(result.statusCode).json({ error: result.error });
        return;
      }
      res.status(201).json({ destination: result.destination });
    }
  );
  app.patch(
    "/api/admin/travel/destinations/:id",
    verifySameOrigin,
    (req, res) => {
      const result = store.updateDestination(req.params.id, req.body);
      if (!result.ok) {
        res.status(result.statusCode).json({ error: result.error });
        return;
      }
      res.json({ destination: result.destination });
    }
  );
  app.delete(
    "/api/admin/travel/destinations/:id",
    verifySameOrigin,
    (req, res) => {
      const deleted = store.deleteDestination(req.params.id);
      if (!deleted) {
        res.status(404).json({ error: "Destination not found." });
        return;
      }
      res.json({ deleted: true, id: req.params.id });
    }
  );
  app.post(
    "/api/admin/travel/destinations/:id/packages",
    verifySameOrigin,
    (req, res) => {
      const updated = store.addDestinationPackage(req.params.id, req.body);
      if (!updated) {
        res.status(400).json({ error: "Unable to add package to destination." });
        return;
      }
      res.status(201).json({ destination: updated });
    }
  );
  app.patch(
    "/api/admin/travel/destinations/:id/packages/:pkgId",
    verifySameOrigin,
    (req, res) => {
      const updated = store.updateDestinationPackage(req.params.id, req.params.pkgId, req.body);
      if (!updated) {
        res.status(404).json({ error: "Destination or package not found." });
        return;
      }
      res.json({ destination: updated });
    }
  );
  app.delete(
    "/api/admin/travel/destinations/:id/packages/:pkgId",
    verifySameOrigin,
    (req, res) => {
      const updated = store.deleteDestinationPackage(req.params.id, req.params.pkgId);
      if (!updated) {
        res.status(404).json({ error: "Destination or package not found." });
        return;
      }
      res.json({ destination: updated });
    }
  );
  app.patch(
    "/api/admin/travel/customizations/:id",
    verifySameOrigin,
    (req, res) => {
      const status = req.body?.status;
      if (status !== "approved" && status !== "rejected") {
        res.status(400).json({ error: "Status must be approved or rejected." });
        return;
      }
      const updated = store.reviewTravelCustomization(
        req.params.id,
        status,
        req.body?.quotedPrice,
        req.body?.adminNote
      );
      if (!updated) {
        res.status(404).json({ error: "Customization request not found." });
        return;
      }
      res.json({ request: updated });
    }
  );
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API endpoint not found." });
  });
  app.use("/admin", (req, res, next) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
    const subPath = req.path.replace(/\/+$/, "") || "/";
    const session = auth.getSessionFromRequest(req);
    if (subPath === "/login") {
      if (session && (req.method === "GET" || req.method === "HEAD")) {
        res.redirect(302, "/admin");
        return;
      }
      next();
      return;
    }
    if (!session) {
      if (req.method === "GET" || req.method === "HEAD") {
        res.redirect(302, "/admin/login");
        return;
      }
      res.status(401).json({ error: "Admin authentication required." });
      return;
    }
    next();
  });
  if (enableVite) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      root: __dirname,
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path3.resolve(__dirname, "dist");
    const indexHtml = path3.join(distDir, "index.html");
    if (fs3.existsSync(distDir)) {
      app.use(express.static(distDir, { index: false }));
      app.get("*", (_req, res) => {
        res.sendFile(indexHtml);
      });
    } else {
      app.get("*", (_req, res) => {
        res.status(503).send("Application build not found. Run npm run build first.");
      });
    }
  }
  return app;
}
var isMainEntry = Boolean(process.argv[1]) && path3.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMainEntry) {
  const port = Number(process.env.PORT) || 3e3;
  const host = process.env.HOST || "0.0.0.0";
  createServerApp().then((app) => {
    app.listen(port, host, () => {
      console.log(`MM EventNest server running at http://localhost:${port}`);
    });
  }).catch((err) => {
    console.error("Failed to start MM EventNest server:", err);
    process.exit(1);
  });
}
export {
  createServerApp
};
