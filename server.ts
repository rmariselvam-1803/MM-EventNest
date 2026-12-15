import dotenv from 'dotenv';
import express, { type Express, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  AdminAuthManager,
  CustomerAuthManager,
  SESSION_COOKIE_NAME,
  loadAdminAuthConfig,
  parseCookies,
  verifySameOrigin,
} from './server/auth.ts';
import { EventNestStore } from './server/store.ts';
import { createSupabaseBackendBridge } from './server/supabaseDb.ts';
import { resolvePlaceImage } from './server/imageResolver.ts';
import type { BookingStatus, SeatZone, ServiceId } from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '.env') });

export interface ServerOptions {
  authManager?: AdminAuthManager;
  store?: EventNestStore;
  enableVite?: boolean;
  isProduction?: boolean;
}

export async function createServerApp(options: ServerOptions = {}): Promise<Express> {
  const app = express();
  const auth = options.authManager ?? new AdminAuthManager(loadAdminAuthConfig(process.env));
  const customerAuth = new CustomerAuthManager(process.env.ADMIN_SESSION_SECRET);
  const supabase = options.store ? null : createSupabaseBackendBridge(process.env);
  const store =
    options.store ??
    new EventNestStore({
      dbPath: path.resolve(__dirname, 'server/database.json'),
      supabase,
    });
  if (!options.store) {
    await store.initFromSupabase();
  }
  const uploadsDir = path.resolve(__dirname, 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });
  const isProd =
    options.isProduction ??
    (process.env.NODE_ENV === 'production' || process.argv.includes('--prod'));
  const enableVite = options.enableVite ?? !isProd;

  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'same-origin');
    next();
  });

  app.use(express.json({ limit: '8mb' }));
  app.use('/uploads', express.static(uploadsDir));

  // Health & Public Storefront APIs
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, database: store.getDatabaseStatus() });
  });

  app.get('/api/storefront', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json(store.getPublicStorefront());
  });

  app.get('/api/office', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ officeSettings: store.getOfficeSettings() });
  });

  // Real-time Server-Sent Events stream notifying open storefront/admin clients of DB changes
  app.get('/api/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (type: string) => {
      res.write(`data: ${JSON.stringify({ type, ts: Date.now() })}\n\n`);
    };

    sendEvent('connected');
    const unsubscribe = store.subscribe(() => sendEvent('store-updated'));
    const heartbeat = setInterval(() => {
      res.write(': heartbeat\n\n');
    }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  });

  // Customer Authentication APIs
  app.get('/api/auth/session', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const session = customerAuth.getSessionFromRequest(req);
    if (!session) {
      res.json({ authenticated: false });
      return;
    }
    const existing = store.getCustomerById(session.id);
    const user = existing ?? {
      id: session.id,
      name: session.name,
      email: session.email,
      createdAt: '',
    };
    res.json({ authenticated: true, user });
  });

  app.post('/api/auth/signup', verifySameOrigin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const outcome = store.registerCustomer({
      name: String(req.body?.name || ''),
      email: String(req.body?.email || ''),
      password: String(req.body?.password || ''),
      phone: typeof req.body?.phone === 'string' ? req.body.phone : '',
    });
    if (!outcome.ok) {
      res.status(outcome.statusCode).json({ error: outcome.error });
      return;
    }
    const token = customerAuth.createToken(outcome.user);
    customerAuth.setSessionCookie(res, token, req);
    res.status(201).json({ authenticated: true, user: outcome.user });
  });

  app.post('/api/auth/login', verifySameOrigin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const outcome = store.authenticateCustomer({
      email: String(req.body?.email || ''),
      password: String(req.body?.password || ''),
    });
    if (!outcome.ok) {
      res.status(401).json({ error: outcome.error });
      return;
    }
    const token = customerAuth.createToken(outcome.user);
    customerAuth.setSessionCookie(res, token, req);
    res.json({ authenticated: true, user: outcome.user });
  });

  app.post('/api/auth/logout', verifySameOrigin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    customerAuth.clearSessionCookie(res, req);
    res.json({ authenticated: false });
  });

  app.get('/api/my-tickets', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const session = customerAuth.getSessionFromRequest(req);
    if (!session) {
      res.status(401).json({ error: 'Please sign in to view your purchased tickets.' });
      return;
    }
    res.json({ tickets: store.getTicketsForUser(session.id, session.email) });
  });

  app.get('/api/my-bookings', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const session = customerAuth.getSessionFromRequest(req);
    if (!session) {
      res.status(401).json({ error: 'Please sign in to view your event bookings.' });
      return;
    }
    res.json({ bookings: store.getBookingsForUser(session.id, session.email) });
  });

  app.post('/api/bookings', verifySameOrigin, (req, res) => {
    const session = customerAuth.getSessionFromRequest(req);
    if (!session) {
      res.status(401).json({ error: 'Please sign in or create an account to confirm your booking.' });
      return;
    }
    const result = store.addBooking(req.body, { id: session.id, email: session.email });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json({ booking: result.booking });
  });

  app.post('/api/bookings/:id/cancel', verifySameOrigin, (req, res) => {
    const session = customerAuth.getSessionFromRequest(req);
    if (!session) {
      res.status(401).json({ error: 'Please sign in to manage your booking.' });
      return;
    }
    const result = store.cancelCustomerBooking(req.params.id, {
      id: session.id,
      email: session.email,
    });
    if (!result.ok) {
      res.status(result.statusCode).json({ error: result.error });
      return;
    }
    res.json({ booking: result.booking });
  });

  app.post('/api/tickets', verifySameOrigin, (req, res) => {
    const session = customerAuth.getSessionFromRequest(req);
    if (!session) {
      res.status(401).json({ error: 'Please sign in or create an account to book concert tickets.' });
      return;
    }
    const result = store.addTicketOrder(req.body, { id: session.id, email: session.email });
    if (!result.ok) {
      res.status(result.statusCode).json({ error: result.error });
      return;
    }
    res.status(201).json({ order: result.order, concert: result.concert });
  });

  app.post('/api/inquiries', (req, res) => {
    const result = store.addInquiry(req.body);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json({ inquiry: result.inquiry });
  });

  app.get('/api/travel/destinations', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ destinations: store.getDestinations() });
  });

  app.post('/api/travel/customizations', (req, res) => {
    const result = store.addTravelCustomization(req.body);
    if (!result.ok) {
      res.status(result.statusCode).json({ error: result.error });
      return;
    }
    res.status(201).json({ request: result.request });
  });

  app.post('/api/services/customizations', (req, res) => {
    const result = store.addServiceCustomization(req.body);
    if (!result.ok) {
      res.status(result.statusCode).json({ error: result.error });
      return;
    }
    res.status(201).json({ request: result.request });
  });

  // Direct Admin session endpoint (login screen removed per owner request)
  app.get('/api/admin/session', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.json({
      authenticated: true,
      username: 'admin',
    });
  });

  app.post('/api/admin/login', verifySameOrigin, (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.json({
      authenticated: true,
      username: 'admin',
    });
  });

  app.post('/api/admin/logout', verifySameOrigin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const cookies = parseCookies(req.headers.cookie);
    auth.destroySessionToken(cookies[SESSION_COOKIE_NAME]);
    auth.clearSessionCookie(res, req);
    res.json({ authenticated: true, username: 'admin' });
  });

  // Admin Data & Action APIs (open directly without login page)
  app.get('/api/admin/dashboard', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.json(store.getAdminDashboard());
  });

  app.get('/api/admin/office', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.json({ officeSettings: store.getOfficeSettings() });
  });

  app.patch(
    '/api/admin/office',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const body = req.body ?? {};
      if (typeof body.address !== 'string' || !body.address.trim()) {
        res.status(400).json({ error: 'Office address is required.' });
        return;
      }
      const officeSettings = store.updateOfficeSettings({
        officeName: typeof body.officeName === 'string' ? body.officeName : undefined,
        address: body.address,
        latitude: body.latitude !== undefined ? Number(body.latitude) : undefined,
        longitude: body.longitude !== undefined ? Number(body.longitude) : undefined,
        phone: typeof body.phone === 'string' ? body.phone : undefined,
        email: typeof body.email === 'string' ? body.email : undefined,
        hours: typeof body.hours === 'string' ? body.hours : undefined,
      });
      res.json({ officeSettings });
    }
  );

  app.patch(
    '/api/admin/bookings/:id/status',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const status = req.body?.status as BookingStatus | undefined;
      if (status !== 'confirmed' && status !== 'cancelled' && status !== 'pending') {
        res.status(400).json({ error: 'Invalid booking status.' });
        return;
      }
      const updated = store.updateBookingStatus(req.params.id, status);
      if (!updated) {
        res.status(404).json({ error: 'Booking not found.' });
        return;
      }
      res.json({ booking: updated });
    }
  );

  app.delete(
    '/api/admin/bookings/:id',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const deleted = store.deleteBooking(req.params.id);
      if (!deleted) {
        res.status(404).json({ error: 'Booking not found.' });
        return;
      }
      res.json({ deleted: true, id: req.params.id });
    }
  );

  app.post(
    '/api/admin/services/:serviceId/plans',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const serviceId = req.params.serviceId as ServiceId;
      const updated = store.addServicePlan(serviceId, req.body);
      if (!updated) {
        res.status(400).json({ error: 'Unable to add service plan (check name or duplicates).' });
        return;
      }
      res.status(201).json({ service: updated });
    }
  );

  app.patch(
    '/api/admin/services/:serviceId/plans/:planId',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const serviceId = req.params.serviceId as ServiceId;
      const planId = req.params.planId;
      const updated = store.updateServicePlan(serviceId, planId, {
        name: req.body?.name,
        subtitle: req.body?.subtitle,
        price: req.body?.price,
        description: req.body?.description,
        features: req.body?.features,
        isPopular: req.body?.isPopular,
      });
      if (!updated) {
        res.status(404).json({ error: 'Service or plan not found.' });
        return;
      }
      res.json({ service: updated });
    }
  );

  app.delete(
    '/api/admin/services/:serviceId/plans/:planId',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const serviceId = req.params.serviceId as ServiceId;
      const planId = req.params.planId;
      const updated = store.deleteServicePlan(serviceId, planId);
      if (!updated) {
        res.status(404).json({ error: 'Service or plan not found.' });
        return;
      }
      res.json({ service: updated });
    }
  );

  app.post(
    '/api/admin/services/:serviceId/addons',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const updated = store.addServiceAddon(req.params.serviceId as ServiceId, req.body);
      if (!updated) {
        res.status(400).json({ error: 'Unable to add additional service item.' });
        return;
      }
      res.status(201).json({ service: updated });
    }
  );

  app.patch(
    '/api/admin/services/:serviceId/addons/:addonId',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const updated = store.updateServiceAddon(
        req.params.serviceId as ServiceId,
        req.params.addonId,
        req.body ?? {}
      );
      if (!updated) {
        res.status(404).json({ error: 'Additional service item not found.' });
        return;
      }
      res.json({ service: updated });
    }
  );

  app.delete(
    '/api/admin/services/:serviceId/addons/:addonId',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const updated = store.deleteServiceAddon(
        req.params.serviceId as ServiceId,
        req.params.addonId
      );
      if (!updated) {
        res.status(404).json({ error: 'Additional service item not found.' });
        return;
      }
      res.json({ service: updated });
    }
  );

  app.patch(
    '/api/admin/services/:serviceId/availability',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const updated = store.updateServiceAvailability(
        req.params.serviceId as ServiceId,
        req.body ?? {}
      );
      if (!updated) {
        res.status(404).json({ error: 'Service not found.' });
        return;
      }
      res.json({ service: updated });
    }
  );

  app.patch(
    '/api/admin/services/customizations/:id',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const status = req.body?.status;
      if (status !== 'approved' && status !== 'rejected') {
        res.status(400).json({ error: 'Status must be approved or rejected.' });
        return;
      }
      const updated = store.reviewServiceCustomization(
        req.params.id,
        status,
        req.body?.quotedPrice,
        req.body?.adminNote
      );
      if (!updated) {
        res.status(404).json({ error: 'Service customization request not found.' });
        return;
      }
      res.json({ request: updated });
    }
  );

  app.patch(
    '/api/admin/concerts/:concertId',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const updated = store.updateConcert(req.params.concertId, req.body);
      if (!updated) {
        res.status(404).json({ error: 'Concert not found.' });
        return;
      }
      res.json({ concert: updated });
    }
  );

  app.delete(
    '/api/admin/concerts/:concertId',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const deleted = store.deleteConcert(req.params.concertId);
      if (!deleted) {
        res.status(404).json({ error: 'Concert not found.' });
        return;
      }
      res.json({ deleted: true, id: req.params.concertId });
    }
  );

  app.patch(
    '/api/admin/concerts/:concertId/prices',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const tierPrices = req.body?.tierPrices as Record<SeatZone, number> | undefined;
      if (!tierPrices) {
        res.status(400).json({ error: 'Missing tierPrices payload.' });
        return;
      }
      const updated = store.updateConcertPrices(req.params.concertId, tierPrices);
      if (!updated) {
        res.status(404).json({ error: 'Concert not found.' });
        return;
      }
      res.json({ concert: updated });
    }
  );

  app.post(
    '/api/admin/concerts',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const created = store.addConcert(req.body);
      if (!created) {
        res.status(400).json({ error: 'Concert title, artist, and venue are required.' });
        return;
      }
      res.status(201).json({ concert: created });
    }
  );

  app.post(
    '/api/admin/tickets/verify',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const code = typeof req.body?.code === 'string' ? req.body.code : '';
      const outcome = store.verifyAndScanTicket(code);
      res.json(outcome);
    }
  );

  app.patch(
    '/api/admin/inquiries/:id/status',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const status = req.body?.status;
      if (status !== 'new' && status !== 'resolved') {
        res.status(400).json({ error: 'Invalid inquiry status.' });
        return;
      }
      const updated = store.updateInquiryStatus(req.params.id, status);
      if (!updated) {
        res.status(404).json({ error: 'Inquiry not found.' });
        return;
      }
      res.json({ inquiry: updated });
    }
  );

  app.delete(
    '/api/admin/inquiries/:id',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const deleted = store.deleteInquiry(req.params.id);
      if (!deleted) {
        res.status(404).json({ error: 'Inquiry not found.' });
        return;
      }
      res.json({ deleted: true, id: req.params.id });
    }
  );

  // Admin Travel Destinations, Packages, Image Upload & Quotations
  app.post(
    '/api/admin/travel/upload-image',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
      const match = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
      if (!match) {
        res.status(400).json({ error: 'Please upload a valid JPG, PNG, or WebP image.' });
        return;
      }
      const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
      const buffer = Buffer.from(match[2], 'base64');
      if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
        res.status(400).json({ error: 'Image size must be under 5 MB.' });
        return;
      }
      const filename = `dest-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
      fs.writeFileSync(path.join(uploadsDir, filename), buffer);
      res.status(201).json({ imageUrl: `/uploads/${filename}` });
    }
  );

  app.post(
    '/api/admin/travel/destinations',
    verifySameOrigin,
    async (req: Request, res: Response) => {
      const payload = { ...(req.body ?? {}) };
      if (!String(payload.image || '').trim() && typeof payload.name === 'string') {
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
    '/api/admin/travel/destinations/:id',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const result = store.updateDestination(req.params.id, req.body);
      if (!result.ok) {
        res.status(result.statusCode).json({ error: result.error });
        return;
      }
      res.json({ destination: result.destination });
    }
  );

  app.delete(
    '/api/admin/travel/destinations/:id',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const deleted = store.deleteDestination(req.params.id);
      if (!deleted) {
        res.status(404).json({ error: 'Destination not found.' });
        return;
      }
      res.json({ deleted: true, id: req.params.id });
    }
  );

  app.post(
    '/api/admin/travel/destinations/:id/packages',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const updated = store.addDestinationPackage(req.params.id, req.body);
      if (!updated) {
        res.status(400).json({ error: 'Unable to add package to destination.' });
        return;
      }
      res.status(201).json({ destination: updated });
    }
  );

  app.patch(
    '/api/admin/travel/destinations/:id/packages/:pkgId',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const updated = store.updateDestinationPackage(req.params.id, req.params.pkgId, req.body);
      if (!updated) {
        res.status(404).json({ error: 'Destination or package not found.' });
        return;
      }
      res.json({ destination: updated });
    }
  );

  app.delete(
    '/api/admin/travel/destinations/:id/packages/:pkgId',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const updated = store.deleteDestinationPackage(req.params.id, req.params.pkgId);
      if (!updated) {
        res.status(404).json({ error: 'Destination or package not found.' });
        return;
      }
      res.json({ destination: updated });
    }
  );

  app.patch(
    '/api/admin/travel/customizations/:id',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const status = req.body?.status;
      if (status !== 'approved' && status !== 'rejected') {
        res.status(400).json({ error: 'Status must be approved or rejected.' });
        return;
      }
      const updated = store.reviewTravelCustomization(
        req.params.id,
        status,
        req.body?.quotedPrice,
        req.body?.adminNote
      );
      if (!updated) {
        res.status(404).json({ error: 'Customization request not found.' });
        return;
      }
      res.json({ request: updated });
    }
  );

  // Reject any unknown /api/* requests cleanly
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Server-side route handler for /admin and /admin/* (no login page redirect)
  app.use('/admin', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    const subPath = req.path.replace(/\/+$/, '') || '/';
    if (subPath === '/login' && (req.method === 'GET' || req.method === 'HEAD')) {
      res.redirect(302, '/admin');
      return;
    }

    next();
  });

  if (enableVite) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      root: __dirname,
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtml = path.join(distDir, 'index.html');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir, { index: false }));
      app.get('*', (_req, res) => {
        res.sendFile(indexHtml);
      });
    } else {
      app.get('*', (_req, res) => {
        res.status(503).send('Application build not found. Run npm run build first.');
      });
    }
  }

  return app;
}

const isMainEntry =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainEntry) {
  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || '0.0.0.0';

  createServerApp()
    .then((app) => {
      app.listen(port, host, () => {
        console.log(`MM EventNest server running at http://localhost:${port}`);
      });
    })
    .catch((err) => {
      console.error('Failed to start MM EventNest server:', err);
      process.exit(1);
    });
}
