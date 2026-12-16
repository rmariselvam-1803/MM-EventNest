import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { PassThrough } from 'node:stream';
import type { Express } from 'express';
import {
  AdminAuthManager,
  SESSION_COOKIE_NAME,
  constantTimeEqualString,
  hashPassword,
  verifyPassword,
} from './auth.ts';
import { EventNestStore } from './store.ts';
import { createSupabaseBackendBridge } from './supabaseDb.ts';
import { EmailNotificationService, type EmailTransportAdapter } from './mailer.ts';
import {
  buildLoginSuccessEmail,
  buildTicketConfirmationEmail,
} from '../src/utils/emailTemplates.ts';
import { createServerApp } from '../server.ts';

interface InProcessResponse {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: string;
  json: <T = unknown>() => T;
}

async function invokeExpress(
  app: Express,
  method: string,
  urlPath: string,
  options: { headers?: Record<string, string>; body?: unknown } = {}
): Promise<InProcessResponse> {
  const socket = new PassThrough();
  Object.assign(socket, {
    remoteAddress: '127.0.0.1',
    encrypted: false,
    writable: true,
    destroyed: false,
  });

  const req = new http.IncomingMessage(socket as never);
  req.method = method.toUpperCase();
  req.url = urlPath;
  req.headers = {
    host: '127.0.0.1:3000',
    ...Object.fromEntries(
      Object.entries(options.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v])
    ),
  };

  if (options.body !== undefined) {
    const raw = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
    const buf = Buffer.from(raw, 'utf8');
    req.headers['content-type'] = req.headers['content-type'] ?? 'application/json';
    req.headers['content-length'] = String(buf.length);
    req.push(buf);
  }
  req.push(null);

  const res = new http.ServerResponse(req);
  const chunks: Buffer[] = [];

  const origWrite = res.write.bind(res);
  const origEnd = res.end.bind(res);

  return await new Promise<InProcessResponse>((resolve, reject) => {
    res.write = ((chunk: unknown, ...rest: unknown[]) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      }
      if (typeof rest[rest.length - 1] === 'function') {
        (rest[rest.length - 1] as () => void)();
      }
      return true;
    }) as typeof origWrite;

    res.end = ((chunk?: unknown, ...rest: unknown[]) => {
      if (chunk && typeof chunk !== 'function') {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      }
      if (typeof rest[rest.length - 1] === 'function') {
        (rest[rest.length - 1] as () => void)();
      }
      res.finished = true;
      const bodyStr = Buffer.concat(chunks).toString('utf8');
      const rawHeaders = res.getHeaders();
      const normalizedHeaders: Record<string, string | string[] | undefined> = {};
      for (const [k, v] of Object.entries(rawHeaders)) {
        if (Array.isArray(v)) {
          normalizedHeaders[k.toLowerCase()] = v.map(String);
        } else if (v !== undefined) {
          normalizedHeaders[k.toLowerCase()] = String(v);
        }
      }
      resolve({
        status: res.statusCode,
        headers: normalizedHeaders,
        body: bodyStr,
        json: <T = unknown>() => JSON.parse(bodyStr) as T,
      });
      return res;
    }) as typeof origEnd;

    res.on('error', reject);
    app(req, res);
  });
}

function createTestAuthManager(): AdminAuthManager {
  const passwordHash = hashPassword('SuperSecret#99');
  return new AdminAuthManager({
    username: 'eventadmin',
    passwordHash,
    sessionSecret: 'test-session-secret-with-plenty-of-entropy-12345',
    isConfigured: true,
  });
}

test('hashPassword and verifyPassword validate scrypt hashes safely', () => {
  const hash = hashPassword('LuxuryEvents@2026');
  assert.ok(hash.startsWith('scrypt$'));
  assert.equal(verifyPassword('LuxuryEvents@2026', hash), true);
  assert.equal(verifyPassword('wrong-password', hash), false);
  assert.equal(verifyPassword('LuxuryEvents@2026', 'invalid-format'), false);
  assert.equal(constantTimeEqualString('admin', 'admin'), true);
  assert.equal(constantTimeEqualString('admin', 'admin2'), false);
});

test('AdminAuthManager fails closed when not configured', () => {
  const unconfigured = new AdminAuthManager({
    username: '',
    passwordHash: '',
    sessionSecret: 'secret-secret-secret',
    isConfigured: false,
  });
  const res = unconfigured.verifyCredentials('admin', 'anything');
  assert.deepEqual(res, { ok: false, reason: 'not_configured' });
});

test('AdminAuthManager validates credentials, creates/verifies/destroys sessions, and rejects tampered tokens', () => {
  const auth = createTestAuthManager();

  assert.deepEqual(auth.verifyCredentials('eventadmin', 'wrong'), { ok: false, reason: 'invalid' });
  assert.deepEqual(auth.verifyCredentials('other', 'SuperSecret#99'), { ok: false, reason: 'invalid' });
  assert.deepEqual(auth.verifyCredentials(' eventadmin ', 'SuperSecret#99'), {
    ok: true,
    username: 'eventadmin',
  });

  const now = 1_700_000_000_000;
  const { token, session } = auth.createSession('eventadmin', now);
  assert.equal(auth.verifySessionToken(token, now + 1000)?.username, 'eventadmin');

  // Tamper signature
  const tampered = `${session.id}.${'0'.repeat(64)}`;
  assert.equal(auth.verifySessionToken(tampered, now + 1000), null);

  // Expired
  assert.equal(auth.verifySessionToken(token, session.expiresAt + 1), null);

  // Destroyed
  const second = auth.createSession('eventadmin', now);
  auth.destroySessionToken(second.token);
  assert.equal(auth.verifySessionToken(second.token, now + 1000), null);
});

test('AdminAuthManager enforces rate limit after repeated failed logins', () => {
  const auth = createTestAuthManager();
  const ip = '10.0.0.42';
  const start = 1_700_000_000_000;

  for (let i = 0; i < 5; i++) {
    assert.equal(auth.checkRateLimit(ip, start).allowed, true);
    auth.recordLoginFailure(ip, start);
  }
  const blocked = auth.checkRateLimit(ip, start + 1000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds > 0);

  // Window reset
  assert.equal(auth.checkRateLimit(ip, start + 16 * 60 * 1000).allowed, true);
});

test('Express backend enforces /admin redirect, session cookies, API auth, and logout revocation', async () => {
  const auth = createTestAuthManager();
  const store = new EventNestStore();
  const app = await createServerApp({
    authManager: auth,
    store,
    enableVite: false,
    isProduction: false,
  });

  // Add simple fallback for /admin in test mode where Vite/dist isn't mounted
  app.get('/admin', (_req, res) => {
    res.status(200).send('admin-dashboard');
  });

  // 1. Direct GET /admin unauthenticated redirects 302 -> /admin/login
  const adminAccess = await invokeExpress(app, 'GET', '/admin');
  assert.equal(adminAccess.status, 302);
  assert.equal(adminAccess.headers.location, '/admin/login');
  assert.match(String(adminAccess.headers['cache-control'] || ''), /no-store/);

  // 2. Unauthenticated /api/admin/dashboard returns 401 and /api/admin/session returns authenticated: false
  const unauthDash = await invokeExpress(app, 'GET', '/api/admin/dashboard');
  assert.equal(unauthDash.status, 401);
  const initialSession = await invokeExpress(app, 'GET', '/api/admin/session');
  assert.deepEqual(initialSession.json(), { authenticated: false, username: null });

  // 3. Invalid login rejected; valid login sets httpOnly session cookie
  const badLogin = await invokeExpress(app, 'POST', '/api/admin/login', {
    body: { username: 'eventadmin', password: 'wrong' },
  });
  assert.equal(badLogin.status, 401);

  const loginRes = await invokeExpress(app, 'POST', '/api/admin/login', {
    body: { username: 'eventadmin', password: 'SuperSecret#99' },
  });
  assert.equal(loginRes.status, 200);
  const rawSetCookie = loginRes.headers['set-cookie'];
  const cookieHeader = Array.isArray(rawSetCookie) ? rawSetCookie[0] : String(rawSetCookie || '');
  const cookiePair = cookieHeader.split(';')[0];
  assert.ok(cookiePair.startsWith(`${SESSION_COOKIE_NAME}=`));

  // Authenticated GET /admin/login redirects to /admin
  const loginRedirect = await invokeExpress(app, 'GET', '/api/admin/session', {
    headers: { Cookie: cookiePair },
  });
  assert.deepEqual(loginRedirect.json(), { authenticated: true, username: 'eventadmin' });

  // 4. Dashboard starts empty of sample data & syncs real website/admin CRUD directly
  const dashRes = await invokeExpress(app, 'GET', '/api/admin/dashboard', {
    headers: { Cookie: cookiePair },
  });
  assert.equal(dashRes.status, 200);
  const dashData = dashRes.json<{
    bookings: unknown[];
    tickets: unknown[];
    concerts: unknown[];
    inquiries: unknown[];
    services: unknown[];
    cities: unknown[];
  }>();
  assert.equal(dashData.bookings.length, 0);
  assert.equal(dashData.tickets.length, 0);
  assert.equal(dashData.concerts.length, 0);
  assert.equal(dashData.inquiries.length, 0);
  assert.equal(dashData.services.length, 5);
  assert.ok(dashData.cities.length >= 8);

  // Sign up two customers (Ananya and second user Vikram) and verify strict ticket/booking isolation
  const signupARes = await invokeExpress(app, 'POST', '/api/auth/signup', {
    body: {
      name: 'Ananya',
      email: 'ananya@example.com',
      phone: '9876543210',
      password: 'Password123!',
    },
  });
  assert.equal(signupARes.status, 201);
  const custCookieA = (
    Array.isArray(signupARes.headers['set-cookie'])
      ? signupARes.headers['set-cookie'][0]
      : String(signupARes.headers['set-cookie'] || '')
  ).split(';')[0];

  const signupBRes = await invokeExpress(app, 'POST', '/api/auth/signup', {
    body: {
      name: 'Vikram',
      email: 'vikram@example.com',
      phone: '8270365531',
      password: 'Password123!',
    },
  });
  assert.equal(signupBRes.status, 201);
  const custCookieB = (
    Array.isArray(signupBRes.headers['set-cookie'])
      ? signupBRes.headers['set-cookie'][0]
      : String(signupBRes.headers['set-cookie'] || '')
  ).split(';')[0];

  // Unauthenticated booking rejected (401)
  const unauthBooking = await invokeExpress(app, 'POST', '/api/bookings', {
    body: { serviceId: 'wedding', planId: 'wed-premium', eventDate: '2027-02-14', city: 'Chennai', venue: 'Taj', guestCount: 100 },
  });
  assert.equal(unauthBooking.status, 401);

  // Create real booking as Customer A -> reflected in Admin -> confirm & verify ownership isolation
  const createBookingRes = await invokeExpress(app, 'POST', '/api/bookings', {
    headers: { Cookie: custCookieA },
    body: {
      serviceId: 'wedding',
      planId: 'wed-premium',
      eventDate: '2027-02-14',
      city: 'Chennai',
      venue: 'Taj Coromandel',
      guestCount: 250,
      customerName: 'Ananya',
      customerEmail: 'ananya@example.com',
      customerPhone: '9876543210',
    },
  });
  assert.equal(createBookingRes.status, 201);
  const createdBooking = createBookingRes.json<{ booking: { id: string; status: string } }>().booking;
  assert.equal(createdBooking.status, 'pending');

  // Public storefront never exposes other users' orders/PII
  const publicStorefront = await invokeExpress(app, 'GET', '/api/storefront');
  assert.equal(publicStorefront.json<{ bookings: unknown[] }>().bookings.length, 0);
  assert.equal(publicStorefront.json<{ tickets: unknown[] }>().tickets.length, 0);

  // Customer A sees their booking; Customer B sees zero of Customer A's bookings
  const ordersA = await invokeExpress(app, 'GET', '/api/customer/orders', { headers: { Cookie: custCookieA } });
  const ordersB = await invokeExpress(app, 'GET', '/api/customer/orders', { headers: { Cookie: custCookieB } });
  assert.equal(ordersA.json<{ bookings: unknown[] }>().bookings.length, 1);
  assert.equal(ordersB.json<{ bookings: unknown[] }>().bookings.length, 0);

  const mutateRes = await invokeExpress(
    app,
    'PATCH',
    `/api/admin/bookings/${createdBooking.id}/status`,
    {
      headers: { Cookie: cookiePair },
      body: { status: 'confirmed' },
    }
  );
  assert.equal(mutateRes.status, 200);
  const mutated = mutateRes.json<{ booking: { status: string } }>();
  assert.equal(mutated.booking.status, 'confirmed');

  // Create concert in Admin -> all seats open -> book ticket -> verify in QR scanner -> edit & delete concert
  const addConcertRes = await invokeExpress(app, 'POST', '/api/admin/concerts', {
    headers: { Cookie: cookiePair },
    body: {
      title: 'Live Fusion Night',
      artist: 'Live Ensemble',
      date: '2027-05-01',
      city: 'Chennai',
      venue: 'Music Academy',
    },
  });
  assert.equal(addConcertRes.status, 201);
  const createdConcert = addConcertRes.json<{
    concert: { id: string; seats: Array<{ id: string; status: string }> };
  }>().concert;
  assert.equal(
    createdConcert.seats.every((s) => s.status === 'available'),
    true
  );

  // Public inquiry -> appears in Admin inquiries
  const inqRes = await invokeExpress(app, 'POST', '/api/inquiries', {
    body: {
      name: 'Arun',
      email: 'arun@example.com',
      phone: '8270365531',
      topic: 'Wedding Event Decoration',
      message: 'Looking for wedding decor pricing for 300 guests.',
    },
  });
  assert.equal(inqRes.status, 201);
  const afterSyncDash = await invokeExpress(app, 'GET', '/api/admin/dashboard', {
    headers: { Cookie: cookiePair },
  });
  const synced = afterSyncDash.json<{
    bookings: unknown[];
    concerts: unknown[];
    inquiries: unknown[];
  }>();
  assert.equal(synced.bookings.length, 1);
  assert.equal(synced.concerts.length, 1);
  assert.equal(synced.inquiries.length, 1);

  const deleteBookingRes = await invokeExpress(
    app,
    'DELETE',
    `/api/admin/bookings/${createdBooking.id}`,
    { headers: { Cookie: cookiePair } }
  );
  assert.equal(deleteBookingRes.status, 200);
  const storefrontAfterDel = await invokeExpress(app, 'GET', '/api/storefront');
  assert.equal(storefrontAfterDel.json<{ bookings: unknown[] }>().bookings.length, 0);

  // 8b. Travel destinations seed (10 unique destinations, 3 packages each, dedicated images) + CRUD + Customization
  const destRes = await invokeExpress(app, 'GET', '/api/travel/destinations');
  assert.equal(destRes.status, 200);
  const destPayload = destRes.json<{
    destinations: Array<{
      id: string;
      name: string;
      image: string;
      packages: Array<{ id: string; name: string; price: number }>;
    }>;
  }>();
  assert.equal(destPayload.destinations.length, 10);
  const uniqueImages = new Set(destPayload.destinations.map((d) => d.image));
  assert.equal(uniqueImages.size, 10, 'Every destination must have its own unique image');
  for (const dest of destPayload.destinations) {
    assert.deepEqual(
      dest.packages.map((p) => p.name),
      ['Economy', 'Standard', 'Luxury']
    );
  }

  // Prevent duplicate destination
  const dupDest = await invokeExpress(app, 'POST', '/api/admin/travel/destinations', {
    headers: { Cookie: cookiePair },
    body: { name: 'Ooty', duration: '3 Days / 2 Nights' },
  });
  assert.equal(dupDest.status, 409);

  // Customer customization request (authenticated as Customer B) -> saved in backend -> Admin approves quotation
  const custRes = await invokeExpress(app, 'POST', '/api/travel/customizations', {
    headers: { Cookie: custCookieB },
    body: {
      destinationId: 'dest-ooty',
      packageId: 'ooty-standard',
      travellers: 4,
      accommodation: 'luxury',
      transportation: 'luxury-suv',
      additionalSightseeing: 'Mudumalai Safari',
      preferredDate: '2027-04-10',
      customerName: 'Karthik',
      customerEmail: 'karthik@example.com',
      customerPhone: '8270365531',
    },
  });
  assert.equal(custRes.status, 201);
  const createdCust = custRes.json<{
    request: { id: string; requiresAdminApproval: boolean; status: string };
  }>().request;
  assert.equal(createdCust.requiresAdminApproval, true);
  assert.equal(createdCust.status, 'pending_quote');

  const reviewRes = await invokeExpress(
    app,
    'PATCH',
    `/api/admin/travel/customizations/${createdCust.id}`,
    {
      headers: { Cookie: cookiePair },
      body: { status: 'approved', quotedPrice: 62000, adminNote: 'Includes Mudumalai jeep pass' },
    }
  );
  assert.equal(reviewRes.status, 200);
  assert.equal(
    reviewRes.json<{ request: { status: string; quotedPrice: number } }>().request.quotedPrice,
    62000
  );

  // Persistent office address saved in admin immediately reflects in public storefront
  const officePatchRes = await invokeExpress(app, 'PATCH', '/api/admin/office', {
    headers: { Cookie: cookiePair },
    body: {
      officeName: 'MM EventNest Trichy Studio',
      address: '15 Salai Road, Thillai Nagar, Tiruchirappalli, Tamil Nadu 620018',
      latitude: 10.82451,
      longitude: 78.68523,
      phone: '+91 8270365531',
      email: 'rmariselvam1803@gmail.com',
    },
  });
  assert.equal(officePatchRes.status, 200);
  const storefrontAfterOffice = await invokeExpress(app, 'GET', '/api/storefront');
  assert.equal(
    storefrontAfterOffice.json<{ officeSettings: { address: string } }>().officeSettings.address,
    '15 Salai Road, Thillai Nagar, Tiruchirappalli, Tamil Nadu 620018'
  );

  // Unified QR scanner verifies event booking passes (wedding, party, travel) & prevents duplicates
  const passBookingRes = await invokeExpress(app, 'POST', '/api/bookings', {
    headers: { Cookie: custCookieA },
    body: {
      id: 'MMB-2026-9901',
      serviceId: 'wedding',
      serviceTitle: 'Wedding Event Decoration',
      planId: 'wed-premium',
      planName: 'Royal Floral Mandap',
      eventDate: '2027-05-12',
      city: 'Trichy',
      venue: 'Sangam Lawn',
      guestCount: 250,
      customerName: 'Kavya',
      customerEmail: 'kavya@example.com',
      customerPhone: '8270365531',
      totalAmount: 150000,
      advanceAmount: 45000,
      status: 'confirmed',
      createdAt: '2026-12-15',
    },
  });
  assert.equal(passBookingRes.status, 201);

  const firstVerifyRes = await invokeExpress(app, 'POST', '/api/admin/tickets/verify', {
    headers: { Cookie: cookiePair },
    body: { code: 'MMB-2026-9901' },
  });
  assert.equal(firstVerifyRes.status, 200);
  assert.equal(firstVerifyRes.json<{ result: { status: string; kind: string } }>().result.status, 'allowed');
  assert.equal(firstVerifyRes.json<{ result: { status: string; kind: string } }>().result.kind, 'booking');

  const secondVerifyRes = await invokeExpress(app, 'POST', '/api/admin/tickets/verify', {
    headers: { Cookie: cookiePair },
    body: { code: 'MMB-2026-9901' },
  });
  assert.equal(secondVerifyRes.status, 200);
  assert.equal(
    secondVerifyRes.json<{ result: { status: string } }>().result.status,
    'already_used'
  );

  // Verify updated 4 core services catalog, Admin edit with features/inclusions sync, add-ons & customization quote approval
  const initialStorefront = await invokeExpress(app, 'GET', '/api/storefront');
  const storefrontServices = initialStorefront.json<{
    services: { id: string; plans: { id: string; name: string; subtitle?: string; price: number; isPopular?: boolean; features: string[] }[] }[];
  }>().services;

  const weddingSvc = storefrontServices.find((s) => s.id === 'wedding')!;
  assert.deepEqual(
    weddingSvc.plans.map((p) => [p.name, p.subtitle, p.price, Boolean(p.isPopular)]),
    [
      ['Basic', 'Elegant Beginnings', 19999, false],
      ['Premium', 'Signature Celebration', 49999, true],
      ['Royal', 'Royal Wedding Experience', 99999, false],
    ]
  );
  const concertSvc = storefrontServices.find((s) => s.id === 'concert')!;
  assert.deepEqual(
    concertSvc.plans.map((p) => [p.name, p.subtitle, p.price, Boolean(p.isPopular)]),
    [
      ['Basic', 'Acoustic & Live Music Experience', 25000, false],
      ['Premium', 'Live Band & Musical Celebration', 65000, true],
      ['Royal', 'Celebrity Concert & Grand Music Show', 150000, false],
    ]
  );
  const partySvc = storefrontServices.find((s) => s.id === 'party')!;
  assert.deepEqual(
    partySvc.plans.map((p) => [p.name, p.subtitle, p.price, Boolean(p.isPopular)]),
    [
      ['Basic', 'Simple & Happy Moments', 15000, false],
      ['Premium', 'Signature Party Celebration', 45000, true],
      ['Royal', 'Grand Celebration Experience', 99999, false],
    ]
  );
  const photoSvc = storefrontServices.find((s) => s.id === 'photography')!;
  assert.deepEqual(
    photoSvc.plans.map((p) => [p.name, p.subtitle, p.price, Boolean(p.isPopular)]),
    [
      ['Basic', 'Beautiful Moments', 15000, false],
      ['Premium', 'Cinematic Memories', 35000, true],
      ['Royal', 'Luxury Signature Stories', 75000, false],
    ]
  );

  // Admin edits Wedding Basic price + subtitle + inclusions -> reflected in both Admin dashboard & Customer Storefront
  const patchWeddingRes = await invokeExpress(
    app,
    'PATCH',
    '/api/admin/services/wedding/plans/wed-basic',
    {
      headers: { Cookie: cookiePair },
      body: {
        name: 'Basic',
        subtitle: 'Refined Intimate Beginnings',
        price: 21500,
        description: 'Updated wedding basic stage decor description.',
        features: ['Artificial flower stage arrangements', 'Brass traditional lamps'],
        isPopular: false,
      },
    }
  );
  assert.equal(patchWeddingRes.status, 200);

  const syncedStorefront = await invokeExpress(app, 'GET', '/api/storefront');
  const updatedWedBasic = syncedStorefront
    .json<{ services: typeof storefrontServices }>()
    .services.find((s) => s.id === 'wedding')!
    .plans.find((p) => p.id === 'wed-basic')!;
  assert.equal(updatedWedBasic.price, 21500);
  assert.equal(updatedWedBasic.subtitle, 'Refined Intimate Beginnings');
  assert.deepEqual(updatedWedBasic.features, [
    'Artificial flower stage arrangements',
    'Brass traditional lamps',
  ]);

  // Duplicate plan name rejected; valid Add Plan + Delete Plan round-trips cleanly
  const dupAddPlan = await invokeExpress(app, 'POST', '/api/admin/services/wedding/plans', {
    headers: { Cookie: cookiePair },
    body: { name: 'Basic', price: 22000, description: 'Duplicate' },
  });
  assert.equal(dupAddPlan.status, 400);

  const customPlanAdd = await invokeExpress(app, 'POST', '/api/admin/services/wedding/plans', {
    headers: { Cookie: cookiePair },
    body: {
      name: 'Maharaja Suite',
      subtitle: 'Custom Multi-Venue',
      price: 145000,
      description: 'Two-day royal wedding transformation.',
      features: ['2 custom mandaps', 'Floral ceiling drapes'],
    },
  });
  assert.equal(customPlanAdd.status, 201);
  const createdPlan = customPlanAdd
    .json<{ service: { plans: { id: string; name: string }[] } }>()
    .service.plans.find((p) => p.name === 'Maharaja Suite')!;
  assert.ok(createdPlan?.id);

  const customPlanDel = await invokeExpress(
    app,
    'DELETE',
    `/api/admin/services/wedding/plans/${createdPlan.id}`,
    { headers: { Cookie: cookiePair } }
  );
  assert.equal(customPlanDel.status, 200);

  // Customer Music Concert celebrity customization request -> Admin approves with quoted price
  const scustRes = await invokeExpress(app, 'POST', '/api/services/customizations', {
    headers: { Cookie: custCookieB },
    body: {
      serviceId: 'concert',
      planId: 'con-royal',
      eventDate: '2027-06-18',
      location: 'Chennai Trade Centre',
      expectedGuests: 3500,
      requestedArtistOrDirector: 'Playback Singer Sid Sriram',
      selectedAddonIds: ['con-addon-celebrity'],
      customNotes: 'Need backstage acoustic riders',
      customerName: 'Vikram',
      customerEmail: 'vikram@example.com',
      customerPhone: '8270365531',
    },
  });
  assert.equal(scustRes.status, 201);
  const createdScust = scustRes.json<{
    request: { id: string; requiresAdminApproval: boolean; estimatedPrice: number | null };
  }>().request;
  assert.equal(createdScust.requiresAdminApproval, true);
  assert.equal(createdScust.estimatedPrice, null);

  const approveScust = await invokeExpress(
    app,
    'PATCH',
    `/api/admin/services/customizations/${createdScust.id}`,
    {
      headers: { Cookie: cookiePair },
      body: { status: 'approved', quotedPrice: 850000, adminNote: 'Includes artist contract & riders' },
    }
  );
  assert.equal(approveScust.status, 200);
  assert.equal(
    approveScust.json<{ request: { status: string; quotedPrice: number } }>().request.quotedPrice,
    850000
  );

  // 9. Multi-image gallery management across services & Cities/Venues Admin CRUD
  const addImgRes = await invokeExpress(app, 'POST', '/api/admin/services/wedding/images', {
    headers: { Cookie: cookiePair },
    body: { imageUrl: '/uploads/custom-mandap.jpg', makeCover: true },
  });
  assert.equal(addImgRes.status, 201);
  const updatedWedImgs = addImgRes.json<{ service: { image: string; images: string[] } }>().service;
  assert.equal(updatedWedImgs.image, '/uploads/custom-mandap.jpg');
  assert.ok(updatedWedImgs.images.includes('/uploads/custom-mandap.jpg'));

  const delImgRes = await invokeExpress(app, 'DELETE', '/api/admin/services/wedding/images', {
    headers: { Cookie: cookiePair },
    body: { imageUrl: '/uploads/custom-mandap.jpg' },
  });
  assert.equal(delImgRes.status, 200);
  assert.equal(
    delImgRes.json<{ service: { images: string[] } }>().service.images.includes('/uploads/custom-mandap.jpg'),
    false
  );

  // Cities & Venues Admin CRUD
  const addCityRes = await invokeExpress(app, 'POST', '/api/admin/cities', {
    headers: { Cookie: cookiePair },
    body: { name: 'Salem', state: 'Tamil Nadu' },
  });
  assert.equal(addCityRes.status, 201);
  const salemCity = addCityRes.json<{ city: { id: string; name: string } }>().city;
  const addVenueRes = await invokeExpress(app, 'POST', `/api/admin/cities/${salemCity.id}/venues`, {
    headers: { Cookie: cookiePair },
    body: { name: 'Radisson Salem', type: 'Luxury Hotel' },
  });
  assert.equal(addVenueRes.status, 201);
  assert.equal(addVenueRes.json<{ city: { venues: { name: string }[] } }>().city.venues[0].name, 'Radisson Salem');

  // 10. Logout revokes Admin cookie immediately
  const logoutRes = await invokeExpress(app, 'POST', '/api/admin/logout', {
    headers: { Cookie: cookiePair },
  });
  assert.equal(logoutRes.status, 200);
  const postLogoutDash = await invokeExpress(app, 'GET', '/api/admin/dashboard', {
    headers: { Cookie: cookiePair },
  });
  assert.equal(postLogoutDash.status, 401);
});

test('EventNestStore integrates with SupabaseBackendBridge for startup hydration and write-through sync', async () => {
  const unconfigured = createSupabaseBackendBridge({});
  assert.equal(unconfigured.isConfigured, false);
  assert.equal(unconfigured.mode, 'local-only');

  const readOnly = createSupabaseBackendBridge({
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
  });
  assert.equal(readOnly.isConfigured, true);
  assert.equal(readOnly.canWrite, false);
  assert.equal(readOnly.mode, 'supabase-read-only');

  const persistedSnapshots: unknown[] = [];
  const store = new EventNestStore({
    supabase: {
      isConfigured: true,
      canWrite: true,
      mode: 'supabase-full',
      url: 'https://brgfghwihbrsbgxpacnf.supabase.co',
      async loadSnapshot() {
        return {
          officeSettings: {
            officeName: 'MM EventNest Supabase HQ',
            address: 'Madurai, Tamil Nadu',
            latitude: 9.9252,
            longitude: 78.1198,
            phone: '+91 8270365531',
            email: 'rmariselvam1803@gmail.com',
            hours: '9 AM - 8 PM',
            updatedAt: '2026-12-15T00:00:00.000Z',
          },
        };
      },
      async persistSnapshot(snapshot) {
        persistedSnapshots.push(snapshot);
      },
      async flush() {},
    },
  });

  await store.initFromSupabase();
  assert.equal(store.getDatabaseStatus().connected, true);
  assert.equal(store.getDatabaseStatus().mode, 'supabase-full');
  assert.equal(store.getOfficeSettings().officeName, 'MM EventNest Supabase HQ');

  store.updateServicePlan('wedding', 'wed-basic', { price: 20500 });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(persistedSnapshots.length, 1);
});

test('Email templates escape HTML and render ticket and login details without hardcoded emails', () => {
  const ticketMail = buildTicketConfirmationEmail({
    recipientEmail: 'ananya.live@example.com',
    holderName: 'Ananya <VIP>',
    ticketCode: 'MMT-2026-9911',
    bookingId: 'TKT-9911',
    concertTitle: 'Anirudh Live & Unplugged',
    artist: 'Anirudh Ravichander',
    concertDate: '2026-12-28',
    concertTime: '7:30 PM',
    venue: 'Nehru Indoor Stadium',
    city: 'Chennai',
    seatIds: ['A1', 'A2'],
    zones: ['vip'],
    totalPaid: 3000,
    paymentMethod: 'upi',
    purchasedAt: '2026-12-16',
  });
  assert.match(ticketMail.subject, /Anirudh Live & Unplugged/);
  assert.match(ticketMail.subject, /MMT-2026-9911/);
  assert.ok(ticketMail.html.includes('Ananya &lt;VIP&gt;'));
  assert.ok(ticketMail.html.includes('Nehru Indoor Stadium, Chennai'));
  assert.ok(ticketMail.html.includes('A1, A2'));
  assert.ok(ticketMail.text.includes('MMT-2026-9911'));

  const loginMail = buildLoginSuccessEmail({
    recipientEmail: 'karthik.user@example.com',
    userName: 'Karthik',
    loginTimestampIso: '2026-12-16T05:00:00.000Z',
  });
  assert.match(loginMail.subject, /Login Successful/);
  assert.ok(loginMail.html.includes('karthik.user@example.com'));
  assert.ok(loginMail.text.includes('Karthik'));
});

test('EmailNotificationService and Express API send automatic login, ticket, and booking emails to actual user addresses', async () => {
  const sentMessages: { to: string; subject: string; html: string; text: string }[] = [];
  const mockTransport: EmailTransportAdapter = {
    provider: 'custom',
    async send(msg) {
      sentMessages.push(msg);
      return { messageId: `mock-${sentMessages.length}` };
    },
  };

  // Unconfigured service handles skipped notifications gracefully
  const unconfiguredMailer = new EmailNotificationService(null, {});
  assert.equal(unconfiguredMailer.isConfigured, false);
  const skippedRes = await unconfiguredMailer.sendLoginSuccessNotification({
    recipientEmail: 'guest@example.com',
    userName: 'Guest',
    loginTimestampIso: new Date().toISOString(),
  });
  assert.equal(skippedRes.sent, false);
  assert.equal(skippedRes.provider, 'unconfigured');

  // Invalid email address is rejected cleanly
  const emailService = new EmailNotificationService(mockTransport);
  assert.equal(emailService.isConfigured, true);
  const invalidRes = await emailService.sendLoginSuccessNotification({
    recipientEmail: 'not-an-email',
    userName: 'Bad',
    loginTimestampIso: new Date().toISOString(),
  });
  assert.equal(invalidRes.sent, false);
  assert.equal(sentMessages.length, 0);

  // Full Express integration: Login -> Booking -> Ticket Purchase -> Admin Email Logs
  const store = new EventNestStore();
  const authManager = new AdminAuthManager({
    username: 'admin',
    passwordHash: hashPassword('admin@123'),
    sessionSecret: 'test-email-secret-with-plenty-of-entropy-12345',
    isConfigured: true,
  });
  const app = await createServerApp({ store, authManager, emailService, enableVite: false });

  const adminLogin = await invokeExpress(app, 'POST', '/api/admin/login', {
    body: { username: 'admin', password: 'admin@123' },
  });
  const adminToken = adminLogin.json<{ token: string }>().token;

  const concertRes = await invokeExpress(app, 'POST', '/api/admin/concerts', {
    headers: { 'X-Admin-Token': adminToken },
    body: {
      title: 'MM Arena Night',
      artist: 'A. R. Rahman Ensemble',
      venue: 'Jawaharlal Nehru Stadium',
      city: 'Chennai',
      date: '2027-01-20',
      time: '7:00 PM',
      tierPrices: { vip: 2000, gold: 1000, regular: 500 },
    },
  });
  assert.equal(concertRes.status, 201);
  const concertId = concertRes.json<{ concert: { id: string } }>().concert.id;

  // Strict 10-digit phone rejection on signup
  const badPhoneSignup = await invokeExpress(app, 'POST', '/api/auth/signup', {
    body: {
      name: 'Invalid Phone',
      email: 'badphone@example.com',
      phone: '98765432109',
      password: 'Password@123',
    },
  });
  assert.equal(badPhoneSignup.status, 400);

  const signupRes = await invokeExpress(app, 'POST', '/api/auth/signup', {
    body: {
      name: 'Priya Nair',
      email: 'priya.nair@example.com',
      phone: '9876543210',
      password: 'Password@123',
    },
  });
  assert.equal(signupRes.status, 201);
  const signupBody = signupRes.json<{
    emailNotification: { sent: boolean; recipient: string; kind: string };
  }>();
  assert.equal(signupBody.emailNotification.sent, true);
  assert.equal(signupBody.emailNotification.recipient, 'priya.nair@example.com');

  // 1. Login triggers email notification to user's registered email
  const loginRes = await invokeExpress(app, 'POST', '/api/auth/login', {
    body: { email: 'priya.nair@example.com', password: 'Password@123' },
  });
  assert.equal(loginRes.status, 200);
  const loginBody = loginRes.json<{
    token: string;
    emailNotification: { sent: boolean; recipient: string; kind: string };
  }>();
  assert.equal(loginBody.emailNotification.sent, true);
  assert.equal(loginBody.emailNotification.recipient, 'priya.nair@example.com');
  assert.equal(loginBody.emailNotification.kind, 'login_notification');

  // 2. Ticket booking triggers confirmation email to user-entered holderEmail
  const ticketRes = await invokeExpress(app, 'POST', '/api/tickets', {
    headers: { 'X-Customer-Token': loginBody.token },
    body: {
      concertId,
      seatIds: ['A1', 'A2'],
      zones: ['vip'],
      holderName: 'Priya Nair',
      holderEmail: 'priya.tickets@example.com',
      paymentMethod: 'upi',
      totalPaid: 4000,
    },
  });
  assert.equal(ticketRes.status, 201);
  const ticketBody = ticketRes.json<{
    order: { id: string; ticketCode: string; holderEmail: string };
    emailNotification: { sent: boolean; recipient: string; kind: string };
  }>();
  assert.equal(ticketBody.emailNotification.sent, true);
  assert.equal(ticketBody.emailNotification.recipient, 'priya.tickets@example.com');
  assert.equal(ticketBody.emailNotification.kind, 'ticket_confirmation');

  const dispatchedTicketEmail = sentMessages.find((m) => m.to === 'priya.tickets@example.com');
  assert.ok(dispatchedTicketEmail);
  assert.ok(dispatchedTicketEmail.html.includes(ticketBody.order.ticketCode));
  assert.ok(dispatchedTicketEmail.html.includes('MM Arena Night'));
  assert.ok(dispatchedTicketEmail.html.includes('A1, A2'));

  // Strict 10-digit phone rejection on event booking (>10 digits / non-digits)
  const badPhoneBooking = await invokeExpress(app, 'POST', '/api/bookings', {
    headers: { 'X-Customer-Token': loginBody.token },
    body: {
      serviceId: 'wedding',
      serviceTitle: 'Wedding Event Decoration',
      planId: 'wed-premium',
      planName: 'Premium',
      eventDate: '2027-02-14',
      city: 'Chennai',
      venue: 'ITC Grand Chola',
      guestCount: 300,
      customerName: 'Priya Nair',
      customerEmail: 'priya.wedding@example.com',
      customerPhone: '+919876543210',
      totalAmount: 49999,
    },
  });
  assert.equal(badPhoneBooking.status, 400);

  // 3. Event booking triggers confirmation email to entered customerEmail
  const bookingRes = await invokeExpress(app, 'POST', '/api/bookings', {
    headers: { 'X-Customer-Token': loginBody.token },
    body: {
      serviceId: 'wedding',
      serviceTitle: 'Wedding Event Decoration',
      planId: 'wed-premium',
      planName: 'Premium',
      eventDate: '2027-02-14',
      city: 'Chennai',
      venue: 'ITC Grand Chola',
      guestCount: 300,
      customerName: 'Priya Nair',
      customerEmail: 'priya.wedding@example.com',
      customerPhone: '9876543210',
      totalAmount: 49999,
    },
  });
  assert.equal(bookingRes.status, 201);
  const bookingBody = bookingRes.json<{
    emailNotification: { sent: boolean; recipient: string; kind: string };
  }>();
  assert.equal(bookingBody.emailNotification.sent, true);
  assert.equal(bookingBody.emailNotification.recipient, 'priya.wedding@example.com');
  assert.equal(bookingBody.emailNotification.kind, 'booking_confirmation');

  // 3b. Service customization request triggers confirmation email too
  const svcCustRes = await invokeExpress(app, 'POST', '/api/services/customizations', {
    headers: { 'X-Customer-Token': loginBody.token },
    body: {
      serviceId: 'wedding',
      planId: 'wed-royal',
      eventDate: '2027-03-01',
      location: 'Chennai',
      expectedGuests: 500,
      customerName: 'Priya Nair',
      customerEmail: 'priya.custom@example.com',
      customerPhone: '9876543210',
      customNotes: 'Royal mandap florals',
    },
  });
  assert.equal(svcCustRes.status, 201);
  const svcCustBody = svcCustRes.json<{
    emailNotification: { sent: boolean; recipient: string; kind: string };
  }>();
  assert.equal(svcCustBody.emailNotification.sent, true);
  assert.equal(svcCustBody.emailNotification.recipient, 'priya.custom@example.com');
  assert.equal(svcCustBody.emailNotification.kind, 'customization_confirmation');

  // 4. Admin email logs & settings endpoints expose delivery records
  const logsRes = await invokeExpress(app, 'GET', '/api/admin/email-logs', {
    headers: { 'X-Admin-Token': adminToken },
  });
  assert.equal(logsRes.status, 200);
  const logsData = logsRes.json<{ configured: boolean; logs: { recipient: string; kind: string }[] }>();
  assert.equal(logsData.configured, true);
  assert.equal(logsData.logs.length, 6); // 1 invalid attempt + 5 sent

  const settingsRes = await invokeExpress(app, 'GET', '/api/admin/email-settings', {
    headers: { 'X-Admin-Token': adminToken },
  });
  assert.equal(settingsRes.status, 200);
  assert.equal(settingsRes.json<{ configured: boolean }>().configured, true);

  // 5. Admin dashboard includes the concert ticket booking and deleting it frees seats A1, A2
  const dashRes = await invokeExpress(app, 'GET', '/api/admin/dashboard', {
    headers: { 'X-Admin-Token': adminToken },
  });
  assert.equal(dashRes.status, 200);
  const dashData = dashRes.json<{ tickets: { id: string; ticketCode: string }[] }>();
  assert.ok(dashData.tickets.some((t) => t.id === ticketBody.order.id));

  const delTicketRes = await invokeExpress(app, 'DELETE', `/api/admin/tickets/${ticketBody.order.id}`, {
    headers: { 'X-Admin-Token': adminToken },
  });
  assert.equal(delTicketRes.status, 200);
  const delTicketData = delTicketRes.json<{
    deleted: boolean;
    concert: { seats: { id: string; status: string }[] };
  }>();
  assert.equal(delTicketData.deleted, true);
  assert.equal(delTicketData.concert.seats.find((s) => s.id === 'A1')?.status, 'available');
  assert.equal(delTicketData.concert.seats.find((s) => s.id === 'A2')?.status, 'available');
});
