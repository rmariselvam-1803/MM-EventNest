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
  type CustomerAuthRequest,
} from './server/auth.ts';
import { EventNestStore } from './server/store.ts';
import { EmailNotificationService } from './server/mailer.ts';
import { createSupabaseBackendBridge } from './server/supabaseDb.ts';
import { resolvePlaceImage } from './server/imageResolver.ts';
import type { BookingStatus, SeatZone, ServiceId } from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '.env') });

function saveUploadedBase64Image(
  req: Request,
  res: Response,
  uploadsDir: string,
  prefix = 'media'
): void {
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
  const filename = `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(uploadsDir, filename), buffer);
  res.status(201).json({ imageUrl: `/uploads/${filename}` });
}

export interface ServerOptions {
  authManager?: AdminAuthManager;
  customerAuthManager?: CustomerAuthManager;
  emailService?: EmailNotificationService;
  store?: EventNestStore;
  enableVite?: boolean;
  isProduction?: boolean;
}

export async function createServerApp(options: ServerOptions = {}): Promise<Express> {
  const app = express();
  const auth = options.authManager ?? new AdminAuthManager(loadAdminAuthConfig(process.env));
  const customerAuth =
    options.customerAuthManager ??
    new CustomerAuthManager(process.env.SESSION_SECRET || process.env.ADMIN_SESSION_SECRET);
  const emailService =
    options.emailService ?? new EmailNotificationService(undefined, process.env);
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

  app.get('/api/cities', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ cities: store.getCities() });
  });

  app.get('/api/office', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ officeSettings: store.getOfficeSettings() });
  });

  // Customer Auth & Session APIs
  app.get('/api/auth/session', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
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
        phone: '',
        createdAt: new Date(session.expiresAt).toISOString(),
      },
    });
  });

  app.post('/api/auth/signup', verifySameOrigin, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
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
      loginTimestampIso: new Date().toISOString(),
      loginChannel: 'New Account Registration & Sign-In',
    });
    res.status(201).json({ authenticated: true, user: result.user, token, emailNotification });
  });

  app.post('/api/auth/login', verifySameOrigin, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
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
      loginTimestampIso: new Date().toISOString(),
    });
    res.json({ authenticated: true, user: result.user, token, emailNotification });
  });

  app.post('/api/auth/logout', verifySameOrigin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    customerAuth.clearSessionCookie(res, req);
    res.json({ authenticated: false, user: null });
  });

  app.get('/api/customer/orders', customerAuth.requireCustomerAuth, (req: CustomerAuthRequest, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const session = req.customerSession!;
    res.json(store.getCustomerOrders(session.userId, session.email));
  });

  app.post(
    '/api/bookings',
    verifySameOrigin,
    customerAuth.requireCustomerAuth,
    async (req: CustomerAuthRequest, res) => {
      const session = req.customerSession!;
      const result = store.addBooking({
        ...(req.body ?? {}),
        userId: session.userId,
        customerEmail: req.body?.customerEmail || session.email,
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
        advanceAmount: result.booking.advanceAmount,
      });
      res.status(201).json({ booking: result.booking, emailNotification });
    }
  );

  app.post(
    '/api/bookings/:id/cancel',
    verifySameOrigin,
    customerAuth.requireCustomerAuth,
    (req: CustomerAuthRequest, res) => {
      const session = req.customerSession!;
      const result = store.cancelCustomerBooking(req.params.id, {
        userId: session.userId,
        email: session.email,
      });
      if (!result.ok) {
        res.status(result.statusCode).json({ error: result.error });
        return;
      }
      res.json({ booking: result.booking });
    }
  );

  app.post(
    '/api/tickets',
    verifySameOrigin,
    customerAuth.requireCustomerAuth,
    async (req: CustomerAuthRequest, res) => {
      const session = req.customerSession!;
      const result = store.addTicketOrder({
        ...(req.body ?? {}),
        userId: session.userId,
        holderEmail: req.body?.holderEmail || session.email,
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
        purchasedAt: result.order.purchasedAt,
      });
      res.status(201).json({ order: result.order, concert: result.concert, emailNotification });
    }
  );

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

  app.post(
    '/api/travel/customizations',
    verifySameOrigin,
    customerAuth.requireCustomerAuth,
    async (req: CustomerAuthRequest, res) => {
      const session = req.customerSession!;
      const result = store.addTravelCustomization({
        ...(req.body ?? {}),
        userId: session.userId,
        customerEmail: req.body?.customerEmail || session.email,
      });
      if (!result.ok) {
        res.status(result.statusCode).json({ error: result.error });
        return;
      }
      const emailNotification = await emailService.sendCustomizationConfirmation({
        recipientEmail: result.request.customerEmail,
        customerName: result.request.customerName,
        requestId: result.request.id,
        categoryLabel: `Travel · ${result.request.destinationName}`,
        packageTitle: `${result.request.packageName} (${result.request.travellers} travellers)`,
        eventDate: result.request.preferredDate,
        location: result.request.destinationName,
        notes: result.request.notes,
      });
      res.status(201).json({ request: result.request, emailNotification });
    }
  );

  app.post(
    '/api/services/customizations',
    verifySameOrigin,
    customerAuth.requireCustomerAuth,
    async (req: CustomerAuthRequest, res) => {
      const session = req.customerSession!;
      const result = store.addServiceCustomization({
        ...(req.body ?? {}),
        userId: session.userId,
        customerEmail: req.body?.customerEmail || session.email,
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
        notes: result.request.customNotes,
      });
      res.status(201).json({ request: result.request, emailNotification });
    }
  );

  // Admin Auth APIs
  app.get('/api/admin/session', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const session = auth.getSessionFromRequest(req);
    if (!session) {
      res.json({ authenticated: false, username: null });
      return;
    }
    res.json({ authenticated: true, username: session.username });
  });

  app.post('/api/admin/login', verifySameOrigin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const clientIp = req.ip || req.socket.remoteAddress || 'local';
    const rate = auth.checkRateLimit(clientIp);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Too many login attempts. Please retry in ${rate.retryAfterSeconds}s.`,
      });
      return;
    }
    const username = typeof req.body?.username === 'string' ? req.body.username : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const check = auth.verifyCredentials(username, password);
    if (!check.ok) {
      auth.recordLoginFailure(clientIp);
      res.status(401).json({
        error:
          check.reason === 'not_configured'
            ? 'Admin credentials are not configured on the server.'
            : 'Invalid admin username or password.',
      });
      return;
    }
    auth.clearLoginFailures(clientIp);
    const { token } = auth.createSession(check.username);
    auth.setSessionCookie(res, token, req);
    res.json({ authenticated: true, username: check.username, token });
  });

  app.post('/api/admin/logout', verifySameOrigin, (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const cookies = parseCookies(req.headers.cookie);
    auth.destroySessionToken(cookies[SESSION_COOKIE_NAME]);
    auth.clearSessionCookie(res, req);
    res.json({ authenticated: false, username: null });
  });

  // Protect all remaining /api/admin/* endpoints
  app.use('/api/admin', auth.requireAdminAuth);

  app.get('/api/admin/email-logs', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.json({
      configured: emailService.isConfigured,
      provider: emailService.provider,
      emailFrom: emailService.fromAddress,
      logs: emailService.history,
    });
  });

  app.get('/api/admin/email-settings', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.json({
      configured: emailService.isConfigured,
      provider: emailService.provider,
      emailFrom: emailService.fromAddress,
      hasResendKey: Boolean((process.env.RESEND_API_KEY || '').trim()),
      hasBrevoKey: Boolean((process.env.BREVO_API_KEY || '').trim()),
      hasGmailSmtp: Boolean(
        (process.env.GMAIL_USER || '').trim() && (process.env.GMAIL_APP_PASSWORD || '').trim()
      ),
    });
  });

  app.patch('/api/admin/email-settings', verifySameOrigin, (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const body = (req.body ?? {}) as {
      resendApiKey?: string;
      brevoApiKey?: string;
      gmailUser?: string;
      gmailAppPassword?: string;
      emailFrom?: string;
    };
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
      emailFrom: emailService.fromAddress,
    });
  });

  app.post('/api/admin/email-test', verifySameOrigin, async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    const recipientEmail =
      typeof req.body?.recipientEmail === 'string'
        ? req.body.recipientEmail.trim()
        : store.getOfficeSettings().email;
    const emailNotification = await emailService.sendTestEmail(recipientEmail);
    res.status(emailNotification.sent ? 200 : 400).json({ emailNotification });
  });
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

  app.delete(
    '/api/admin/tickets/:id',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const outcome = store.deleteTicketOrder(req.params.id);
      if (!outcome.deleted) {
        res.status(404).json({ error: 'Ticket order not found.' });
        return;
      }
      res.json({ deleted: true, id: req.params.id, concert: outcome.concert });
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

  // Admin Service Details, Images & Media Upload
  app.post(
    '/api/admin/upload-image',
    verifySameOrigin,
    (req: Request, res: Response) => {
      saveUploadedBase64Image(req, res, uploadsDir, 'media');
    }
  );

  app.patch(
    '/api/admin/services/:serviceId',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const updated = store.updateServiceDetails(req.params.serviceId as ServiceId, req.body ?? {});
      if (!updated) {
        res.status(404).json({ error: 'Service not found.' });
        return;
      }
      res.json({ service: updated });
    }
  );

  app.post(
    '/api/admin/services/:serviceId/images',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const imageUrl = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';
      if (!imageUrl) {
        res.status(400).json({ error: 'Valid imageUrl is required.' });
        return;
      }
      const updated = store.addServiceImage(
        req.params.serviceId as ServiceId,
        imageUrl,
        Boolean(req.body?.makeCover)
      );
      if (!updated) {
        res.status(404).json({ error: 'Service not found or invalid image URL.' });
        return;
      }
      res.status(201).json({ service: updated });
    }
  );

  app.patch(
    '/api/admin/services/:serviceId/images',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const updated = store.replaceServiceImage(req.params.serviceId as ServiceId, {
        oldUrl: typeof req.body?.oldUrl === 'string' ? req.body.oldUrl : undefined,
        newUrl: typeof req.body?.newUrl === 'string' ? req.body.newUrl : undefined,
        setAsCover: typeof req.body?.setAsCover === 'boolean' ? req.body.setAsCover : undefined,
      });
      if (!updated) {
        res.status(404).json({ error: 'Service or image not found.' });
        return;
      }
      res.json({ service: updated });
    }
  );

  app.delete(
    '/api/admin/services/:serviceId/images',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const imageUrl = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl : '';
      if (!imageUrl) {
        res.status(400).json({ error: 'imageUrl is required.' });
        return;
      }
      const updated = store.deleteServiceImage(req.params.serviceId as ServiceId, imageUrl);
      if (!updated) {
        res.status(404).json({ error: 'Service or image not found.' });
        return;
      }
      res.json({ service: updated });
    }
  );

  // Admin Cities & Venue Suggestions
  app.post(
    '/api/admin/cities',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const result = store.addCity(req.body ?? {});
      if (!result.ok) {
        res.status(result.statusCode).json({ error: result.error });
        return;
      }
      res.status(201).json({ city: result.city });
    }
  );

  app.patch(
    '/api/admin/cities/:cityId',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const result = store.updateCity(req.params.cityId, req.body ?? {});
      if (!result.ok) {
        res.status(result.statusCode).json({ error: result.error });
        return;
      }
      res.json({ city: result.city });
    }
  );

  app.delete(
    '/api/admin/cities/:cityId',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const deleted = store.deleteCity(req.params.cityId);
      if (!deleted) {
        res.status(404).json({ error: 'City not found.' });
        return;
      }
      res.json({ deleted: true, id: req.params.cityId });
    }
  );

  app.post(
    '/api/admin/cities/:cityId/venues',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const result = store.addVenueToCity(req.params.cityId, req.body ?? {});
      if (!result.ok) {
        res.status(result.statusCode).json({ error: result.error });
        return;
      }
      res.status(201).json({ city: result.city });
    }
  );

  app.patch(
    '/api/admin/cities/:cityId/venues/:venueId',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const result = store.updateVenueInCity(req.params.cityId, req.params.venueId, req.body ?? {});
      if (!result.ok) {
        res.status(result.statusCode).json({ error: result.error });
        return;
      }
      res.json({ city: result.city });
    }
  );

  app.delete(
    '/api/admin/cities/:cityId/venues/:venueId',
    verifySameOrigin,
    (req: Request, res: Response) => {
      const updated = store.deleteVenueFromCity(req.params.cityId, req.params.venueId);
      if (!updated) {
        res.status(404).json({ error: 'City or venue not found.' });
        return;
      }
      res.json({ city: updated });
    }
  );

  // Admin Travel Destinations, Packages, Image Upload & Quotations
  app.post(
    '/api/admin/travel/upload-image',
    verifySameOrigin,
    (req: Request, res: Response) => {
      saveUploadedBase64Image(req, res, uploadsDir, 'dest');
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

  // Server-side route protection for /admin and /admin/*
  app.use('/admin', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    const subPath = req.path.replace(/\/+$/, '') || '/';
    const session = auth.getSessionFromRequest(req);

    if (subPath === '/login') {
      if (session && (req.method === 'GET' || req.method === 'HEAD')) {
        res.redirect(302, '/admin');
        return;
      }
      next();
      return;
    }

    if (!session) {
      if (req.method === 'GET' || req.method === 'HEAD') {
        res.redirect(302, '/admin/login');
        return;
      }
      res.status(401).json({ error: 'Admin authentication required.' });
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
