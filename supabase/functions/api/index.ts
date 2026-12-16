import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') || '';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, apikey, X-Admin-Token, X-Customer-Token',
  'Access-Control-Max-Age': '86400',
};

const json = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
    },
  });

const errJson = (error: string, status = 400): Response => json({ error }, status);

const textEncoder = new TextEncoder();

function toHex(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function fromHex(hex: string): Uint8Array {
  const clean = hex.trim();
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function hashPasswordPbkdf2(password: string, saltHex?: string): Promise<string> {
  const salt = saltHex ? fromHex(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return `pbkdf2$${toHex(salt)}$100000$${toHex(derived)}`;
}

async function verifyPasswordHash(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length === 4 && parts[0] === 'pbkdf2') {
    const [, saltHex, iterStr, expectedHex] = parts;
    const iterations = Number(iterStr) || 100000;
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      textEncoder.encode(password),
      'PBKDF2',
      false,
      ['deriveBits']
    );
    const derived = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt: fromHex(saltHex), iterations, hash: 'SHA-256' },
      keyMaterial,
      256
    );
    return constantTimeEqual(toHex(derived), expectedHex);
  }
  return false;
}

function base64UrlEncode(str: string): string {
  const bytes = textEncoder.encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(b64: string): string {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

async function signHmac(payload: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    textEncoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, textEncoder.encode(payload));
  return toHex(sig);
}

async function createSignedToken(data: Record<string, unknown>, secret: string): Promise<string> {
  const encoded = base64UrlEncode(JSON.stringify(data));
  const sig = await signHmac(encoded, secret);
  return `${encoded}.${sig}`;
}

async function verifySignedToken<T extends Record<string, unknown>>(
  token: string | null,
  secret: string
): Promise<T | null> {
  if (!token) return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!encoded || !/^[a-f0-9]{64}$/i.test(sig)) return null;
  const expected = await signHmac(encoded, secret);
  if (!constantTimeEqual(sig.toLowerCase(), expected.toLowerCase())) return null;
  try {
    const parsed = JSON.parse(base64UrlDecode(encoded)) as T & { expiresAt?: number };
    if (typeof parsed.expiresAt === 'number' && parsed.expiresAt <= Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function getAuthSecrets() {
  const { data, error } = await supabase
    .from('app_auth_secrets')
    .select('*')
    .eq('id', 'primary')
    .maybeSingle();
  if (error || !data) {
    throw new Error('Server authentication configuration not initialized.');
  }
  return {
    adminUsername: String(data.admin_username),
    adminPasswordHash: String(data.admin_password_hash),
    sessionSecret: String(data.session_secret),
    emailFrom: data.email_from ? String(data.email_from) : '',
    resendApiKey: data.resend_api_key ? String(data.resend_api_key) : '',
    brevoApiKey: data.brevo_api_key ? String(data.brevo_api_key) : '',
  };
}

function escapeHtmlStr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapEmailHtml(title: string, preheader: string, bodyHtml: string): string {
  return `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#FAF8F5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#1E293B;"><span style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtmlStr(preheader)}</span><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;background:#FAF8F5;"><tr><td align="center"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#FFFFFF;border-radius:24px;overflow:hidden;border:1px solid #E9E4F5;"><tr><td style="background:linear-gradient(135deg,#1E1B4B 0%,#4C1D95 100%);padding:28px 32px;"><div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#F5B841;font-weight:700;">MM EventNest · Celebrate Every Moment</div><h1 style="margin:10px 0 0 0;font-family:Georgia,serif;font-size:24px;color:#FFFFFF;">${escapeHtmlStr(title)}</h1></td></tr><tr><td style="padding:28px 32px;">${bodyHtml}</td></tr><tr><td style="background:#1E1B4B;padding:18px 32px;text-align:center;"><p style="margin:0;font-size:12px;color:#F5B841;font-weight:600;">MM EventNest Hospitality &amp; Live Events</p></td></tr></table></td></tr></table></body></html>`;
}

function formatInrEdge(amount: number): string {
  return `₹${Math.round(Number(amount) || 0).toLocaleString('en-IN')}`;
}

function isStrictTenDigitPhone(value: string): boolean {
  return /^\d{10}$/.test(value.trim());
}

async function dispatchEdgeEmail(params: {
  kind:
    | 'ticket_confirmation'
    | 'booking_confirmation'
    | 'customization_confirmation'
    | 'login_notification'
    | 'test_notification';
  recipientEmail: string;
  subject: string;
  html: string;
  text: string;
  relatedId?: string;
  secrets: { emailFrom?: string; resendApiKey?: string; brevoApiKey?: string };
}) {
  const recipient = params.recipientEmail.trim();
  const sentAt = new Date().toISOString();
  const brevoKey = (Deno.env.get('BREVO_API_KEY') || params.secrets.brevoApiKey || '').trim();
  const resendKey = (Deno.env.get('RESEND_API_KEY') || params.secrets.resendApiKey || '').trim();
  const fromEmail =
    (Deno.env.get('EMAIL_FROM') || params.secrets.emailFrom || '').trim() ||
    'MM EventNest <onboarding@resend.dev>';

  let sent = false;
  let provider = 'unconfigured';
  let messageId: string | undefined;
  let errorMsg: string | undefined;

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    errorMsg = 'Invalid recipient email address.';
  } else if (brevoKey) {
    provider = 'brevo';
    try {
      const emailMatch = fromEmail.match(/<([^>]+)>/);
      const senderEmail = emailMatch ? emailMatch[1].trim() : fromEmail.includes('@') ? fromEmail : 'rmariselvam2007@gmail.com';
      const senderName = fromEmail.replace(/<[^>]+>/, '').trim() || 'MM EventNest';
      const resp = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': brevoKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          sender: { name: senderName, email: senderEmail },
          to: [{ email: recipient }],
          subject: params.subject,
          htmlContent: params.html,
          textContent: params.text,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as { messageId?: string; message?: string };
      if (!resp.ok) {
        errorMsg = data.message || `Brevo HTTP ${resp.status}`;
      } else {
        sent = true;
        messageId = data.messageId;
      }
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Brevo delivery error';
    }
  } else if (resendKey) {
    provider = 'resend';
    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [recipient],
          subject: params.subject,
          html: params.html,
          text: params.text,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as { id?: string; message?: string };
      if (!resp.ok) {
        errorMsg = data.message || `Resend HTTP ${resp.status}`;
      } else {
        sent = true;
        messageId = data.id;
      }
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : 'Email delivery error';
    }
  } else {
    errorMsg =
      'Email provider not configured. Add a Brevo API Key or Resend API Key in Admin -> Office & Location.';
  }

  await supabase.from('email_logs').insert({
    id: `EML-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    kind: params.kind,
    recipient_email: recipient,
    subject: params.subject,
    status: sent ? 'sent' : provider === 'unconfigured' ? 'unconfigured' : 'failed',
    provider,
    message_id: messageId ?? null,
    error_message: errorMsg ?? null,
    related_id: params.relatedId ?? null,
    created_at: sentAt,
  });

  return {
    sent,
    provider,
    recipient,
    subject: params.subject,
    kind: params.kind,
    messageId,
    error: errorMsg,
    sentAt,
  };
}

function mapServiceRow(row: Record<string, unknown>) {
  const imgs =
    Array.isArray(row.images) && row.images.length > 0
      ? row.images
      : row.image
      ? [row.image]
      : [];
  const plans = Array.isArray(row.plans) ? (row.plans as { price?: number }[]) : [];
  const computedStart =
    plans.length > 0
      ? Math.min(...plans.map((p) => Number(p.price) || 0))
      : Number(row.starting_price) || 0;
  return {
    id: row.id,
    title: row.title,
    shortTitle: row.short_title,
    category: row.category,
    tagline: row.tagline,
    description: row.description,
    longDescription: row.long_description,
    image: row.image || imgs[0] || '',
    images: imgs,
    iconName: row.icon_name,
    isPerPerson: Boolean(row.is_per_person),
    startingPrice: row.id === 'travel' ? Number(row.starting_price) || 0 : computedStart,
    disclaimer: row.disclaimer || undefined,
    availabilityStatus: row.availability_status || undefined,
    availabilityNote: row.availability_note || undefined,
    additionalServices: Array.isArray(row.additional_services) ? row.additional_services : [],
    plans,
    audienceTiers: Array.isArray(row.audience_tiers) ? row.audience_tiers : undefined,
  };
}

function mapDestinationRow(row: Record<string, unknown>) {
  return {
    id: row.id,
    name: row.name,
    duration: row.duration,
    region: row.region,
    tagline: row.tagline,
    description: row.description,
    image: row.image,
    packages: Array.isArray(row.packages) ? row.packages : [],
  };
}

function mapCityRow(row: Record<string, unknown>) {
  return {
    id: row.id,
    name: row.name,
    state: row.state || '',
    venues: Array.isArray(row.venues) ? row.venues : [],
  };
}

function mapConcertRow(row: Record<string, unknown>) {
  return {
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
    seats: Array.isArray(row.seats) ? row.seats : [],
  };
}

function mapBookingRow(row: Record<string, unknown>) {
  return {
    id: row.id,
    userId: row.user_id || undefined,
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
    notes: row.notes || undefined,
    selectedAddons: Array.isArray(row.selected_addons) ? row.selected_addons : undefined,
    additionalCharges:
      row.additional_charges !== null && row.additional_charges !== undefined
        ? Number(row.additional_charges)
        : undefined,
    eventType: row.event_type || undefined,
    coverageDuration: row.coverage_duration || undefined,
    totalAmount: Number(row.total_amount) || 0,
    advanceAmount: Number(row.advance_amount) || 0,
    status: row.status,
    checkedIn: Boolean(row.checked_in),
    checkedInAt: row.checked_in_at || undefined,
    createdAt: row.created_at,
  };
}

function mapTicketRow(row: Record<string, unknown>) {
  return {
    id: row.id,
    userId: row.user_id || undefined,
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
    scannedAt: row.scanned_at || undefined,
  };
}

function mapTravelCustRow(row: Record<string, unknown>) {
  return {
    id: row.id,
    userId: row.user_id || undefined,
    destinationId: row.destination_id,
    destinationName: row.destination_name,
    packageId: row.package_id,
    packageName: row.package_name,
    basePackagePrice: Number(row.base_package_price) || 0,
    travellers: Number(row.travellers) || 1,
    accommodation: row.accommodation,
    transportation: row.transportation,
    additionalSightseeing: row.additional_sightseeing || '',
    preferredDate: row.preferred_date,
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    customerPhone: row.customer_phone || '',
    notes: row.notes || undefined,
    estimatedPrice:
      row.estimated_price !== null && row.estimated_price !== undefined
        ? Number(row.estimated_price)
        : null,
    requiresAdminApproval: Boolean(row.requires_admin_approval),
    quotedPrice:
      row.quoted_price !== null && row.quoted_price !== undefined
        ? Number(row.quoted_price)
        : undefined,
    adminNote: row.admin_note || undefined,
    status: row.status,
    createdAt: row.created_at,
  };
}

function mapServiceCustRow(row: Record<string, unknown>) {
  return {
    id: row.id,
    userId: row.user_id || undefined,
    serviceId: row.service_id,
    serviceTitle: row.service_title,
    planId: row.plan_id,
    planName: row.plan_name,
    basePackagePrice: Number(row.base_package_price) || 0,
    eventDate: row.event_date,
    location: row.location,
    expectedGuests: Number(row.expected_guests) || 1,
    eventType: row.event_type || undefined,
    coverageDuration: row.coverage_duration || undefined,
    requestedArtistOrDirector: row.requested_artist_or_director || undefined,
    selectedAddons: Array.isArray(row.selected_addons) ? row.selected_addons : [],
    additionalChargesTotal: Number(row.additional_charges_total) || 0,
    customNotes: row.custom_notes || '',
    estimatedPrice:
      row.estimated_price !== null && row.estimated_price !== undefined
        ? Number(row.estimated_price)
        : null,
    requiresAdminApproval: Boolean(row.requires_admin_approval),
    quotedPrice:
      row.quoted_price !== null && row.quoted_price !== undefined
        ? Number(row.quoted_price)
        : undefined,
    adminNote: row.admin_note || undefined,
    customerName: row.customer_name,
    customerEmail: row.customer_email,
    customerPhone: row.customer_phone || '',
    status: row.status,
    createdAt: row.created_at,
  };
}

function mapOfficeRow(row: Record<string, unknown> | null) {
  if (!row) {
    return {
      officeName: 'MM EventNest Flagship Studio',
      address: 'Chennai, Tamil Nadu, India',
      latitude: 13.0827,
      longitude: 80.2707,
      phone: '+91 8270365531',
      email: 'rmariselvam1803@gmail.com',
      hours: 'Mon - Sun · 9:00 AM - 8:30 PM',
      updatedAt: new Date().toISOString(),
    };
  }
  return {
    officeName: row.office_name,
    address: row.address,
    latitude: Number(row.latitude),
    longitude: Number(row.longitude),
    phone: row.phone,
    email: row.email,
    hours: row.hours,
    updatedAt: row.updated_at || new Date().toISOString(),
  };
}

function generateConcertSeats(
  tierPrices: { vip: number; gold: number; regular: number },
  bookedIds: string[] = []
) {
  const bookedSet = new Set(bookedIds);
  const seats: Record<string, unknown>[] = [];
  const rows: { row: string; zone: 'vip' | 'gold' | 'regular' }[] = [
    { row: 'A', zone: 'vip' },
    { row: 'B', zone: 'vip' },
    { row: 'C', zone: 'gold' },
    { row: 'D', zone: 'gold' },
    { row: 'E', zone: 'regular' },
    { row: 'F', zone: 'regular' },
    { row: 'G', zone: 'regular' },
  ];
  for (const r of rows) {
    for (let num = 1; num <= 10; num++) {
      const id = `${r.row}${num}`;
      seats.push({
        id,
        row: r.row,
        number: num,
        zone: r.zone,
        price: tierPrices[r.zone],
        status: bookedSet.has(id) ? 'booked' : 'available',
      });
    }
  }
  return seats;
}

function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32);
}

function sanitizeImageUrl(url: unknown): string {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/uploads/')
  ) {
    return trimmed;
  }
  return '';
}

function extractApiPath(url: URL): string {
  let p = url.pathname;
  if (p.startsWith('/functions/v1/api')) {
    p = p.slice('/functions/v1/api'.length) || '/';
  } else if (p === '/api/api' || p.startsWith('/api/api/')) {
    p = p.slice('/api'.length);
  }
  if (!p.startsWith('/api')) {
    p = `/api${p.startsWith('/') ? p : `/${p}`}`;
  }
  return p;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  try {
    const url = new URL(req.url);
    const apiPath = extractApiPath(url).replace(/\/+$/, '') || '/api';
    const method = req.method.toUpperCase();
    const secrets = await getAuthSecrets();

    const getCustomerSession = async () => {
      const token = req.headers.get('x-customer-token');
      return await verifySignedToken<{
        kind: 'customer';
        userId: string;
        email: string;
        name: string;
        expiresAt: number;
      }>(token, secrets.sessionSecret);
    };

    const getAdminSession = async () => {
      const token = req.headers.get('x-admin-token');
      const parsed = await verifySignedToken<{
        kind: 'admin';
        username: string;
        expiresAt: number;
      }>(token, secrets.sessionSecret);
      return parsed?.kind === 'admin' ? parsed : null;
    };

    const bodyJson = async () => {
      try {
        return (await req.json()) as Record<string, unknown>;
      } catch {
        return {};
      }
    };

    // Public Health & Storefront
    if (method === 'GET' && apiPath === '/api/health') {
      return json({
        ok: true,
        database: { connected: true, mode: 'supabase-edge', url: SUPABASE_URL },
      });
    }

    if (method === 'GET' && apiPath === '/api/storefront') {
      const [svcRes, destRes, cityRes, conRes, offRes, bRes, tRes] = await Promise.all([
        supabase.from('services').select('*').order('sort_order', { ascending: true }),
        supabase.from('travel_destinations').select('*').order('sort_order', { ascending: true }),
        supabase.from('cities').select('*').order('sort_order', { ascending: true }),
        supabase.from('concerts').select('*').order('created_at', { ascending: false }),
        supabase.from('office_settings').select('*').eq('id', 1).maybeSingle(),
        supabase.from('bookings').select('status'),
        supabase.from('ticket_orders').select('seat_ids'),
      ]);
      const activeBookingsCount = (bRes.data ?? []).filter((b) => b.status !== 'cancelled').length;
      const bookedSeatsCount = (tRes.data ?? []).reduce(
        (sum, t) => sum + (Array.isArray(t.seat_ids) ? t.seat_ids.length : 0),
        0
      );
      return json({
        services: (svcRes.data ?? []).map(mapServiceRow),
        destinations: (destRes.data ?? []).map(mapDestinationRow),
        cities: (cityRes.data ?? []).map(mapCityRow),
        concerts: (conRes.data ?? []).map(mapConcertRow),
        bookings: [],
        tickets: [],
        officeSettings: mapOfficeRow(offRes.data),
        stats: { activeBookingsCount, bookedSeatsCount },
      });
    }

    if (method === 'GET' && apiPath === '/api/cities') {
      const { data } = await supabase.from('cities').select('*').order('sort_order', { ascending: true });
      return json({ cities: (data ?? []).map(mapCityRow) });
    }

    if (method === 'GET' && apiPath === '/api/office') {
      const { data } = await supabase.from('office_settings').select('*').eq('id', 1).maybeSingle();
      return json({ officeSettings: mapOfficeRow(data) });
    }

    if (method === 'GET' && apiPath === '/api/travel/destinations') {
      const { data } = await supabase
        .from('travel_destinations')
        .select('*')
        .order('sort_order', { ascending: true });
      return json({ destinations: (data ?? []).map(mapDestinationRow) });
    }

    // Customer Auth
    if (method === 'GET' && apiPath === '/api/auth/session') {
      const session = await getCustomerSession();
      if (!session || session.kind !== 'customer') {
        return json({ authenticated: false, user: null });
      }
      const { data: userRow } = await supabase
        .from('users')
        .select('id, name, email, phone, created_at')
        .eq('id', session.userId)
        .maybeSingle();
      return json({
        authenticated: true,
        user: userRow
          ? {
              id: userRow.id,
              name: userRow.name,
              email: userRow.email,
              phone: userRow.phone || '',
              createdAt: userRow.created_at,
            }
          : {
              id: session.userId,
              name: session.name,
              email: session.email,
              phone: '',
              createdAt: new Date().toISOString(),
            },
      });
    }

    if (method === 'POST' && apiPath === '/api/auth/signup') {
      const body = await bodyJson();
      const name = String(body.name || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const phone = String(body.phone || '').trim();
      const password = String(body.password || '');
      if (name.length < 2) return errJson('Please enter your full name.', 400);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return errJson('Please enter a valid email address.', 400);
      if (phone && !isStrictTenDigitPhone(phone)) return errJson('Phone number must be strictly 10 digits.', 400);
      if (password.length < 6) return errJson('Password must be at least 6 characters.', 400);

      const { data: existing } = await supabase
        .from('users')
        .select('id')
        .ilike('email', email)
        .maybeSingle();
      if (existing) {
        return errJson('An account with this email already exists. Please sign in instead.', 409);
      }

      const id = `usr-${crypto.randomUUID().slice(0, 8)}`;
      const createdAt = new Date().toISOString();
      const passwordHash = await hashPasswordPbkdf2(password);
      const { error } = await supabase.from('users').insert({
        id,
        name,
        email,
        phone,
        password_hash: passwordHash,
        created_at: createdAt,
      });
      if (error) return errJson(error.message, 500);

      const user = { id, name, email, phone, createdAt };
      const token = await createSignedToken(
        { kind: 'customer', userId: id, email, name, expiresAt: Date.now() + 7 * 86400 * 1000 },
        secrets.sessionSecret
      );
      const signupTimeIst = new Date().toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Asia/Kolkata',
      });
      const emailNotification = await dispatchEdgeEmail({
        kind: 'login_notification',
        recipientEmail: email,
        subject: 'MM EventNest · Account Created & Login Successful',
        html: wrapEmailHtml(
          'Welcome to MM EventNest',
          `Account created and signed in (${email}).`,
          `<p style="font-size:15px;margin:0 0 14px 0;">Hello <strong>${escapeHtmlStr(name)}</strong>,</p><p style="font-size:14px;color:#475569;margin:0 0 18px 0;">Your MM EventNest account has been created and signed in successfully.</p><div style="background:#FAF8F5;border:1px solid #EDE9FE;border-radius:14px;padding:16px;font-size:13px;"><div><strong>Email:</strong> ${escapeHtmlStr(email)}</div><div style="margin-top:6px;"><strong>Sign-In Time (IST):</strong> ${escapeHtmlStr(signupTimeIst)}</div></div>`
        ),
        text: `Welcome ${name}! Your MM EventNest account (${email}) is created and signed in (${signupTimeIst}).`,
        relatedId: id,
        secrets,
      });
      return json({ authenticated: true, user, token, emailNotification }, 201);
    }

    if (method === 'POST' && apiPath === '/api/auth/login') {
      const body = await bodyJson();
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      if (!email || !password) return errJson('Email and password are required.', 400);

      const { data: row } = await supabase
        .from('users')
        .select('*')
        .ilike('email', email)
        .maybeSingle();
      if (!row || !(await verifyPasswordHash(password, String(row.password_hash || '')))) {
        return errJson('Invalid email address or password.', 401);
      }
      const user = {
        id: row.id,
        name: row.name,
        email: row.email,
        phone: row.phone || '',
        createdAt: row.created_at,
      };
      const token = await createSignedToken(
        {
          kind: 'customer',
          userId: row.id,
          email: row.email,
          name: row.name,
          expiresAt: Date.now() + 7 * 86400 * 1000,
        },
        secrets.sessionSecret
      );
      const loginTimeIst = new Date().toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone: 'Asia/Kolkata',
      });
      const emailNotification = await dispatchEdgeEmail({
        kind: 'login_notification',
        recipientEmail: row.email,
        subject: 'MM EventNest · Login Successful Notification',
        html: wrapEmailHtml(
          'Login Successful',
          `New sign-in to MM EventNest (${row.email}).`,
          `<p style="font-size:15px;margin:0 0 14px 0;">Hello <strong>${escapeHtmlStr(row.name)}</strong>,</p><p style="font-size:14px;color:#475569;margin:0 0 18px 0;">Your MM EventNest account was just signed in successfully.</p><div style="background:#FAF8F5;border:1px solid #EDE9FE;border-radius:14px;padding:16px;font-size:13px;"><div><strong>Email:</strong> ${escapeHtmlStr(row.email)}</div><div style="margin-top:6px;"><strong>Sign-In Time (IST):</strong> ${escapeHtmlStr(loginTimeIst)}</div></div><p style="font-size:12px;color:#64748B;margin:16px 0 0 0;">If this wasn't you, please contact EventNest support immediately.</p>`
        ),
        text: `Hello ${row.name}, your MM EventNest account (${row.email}) was signed in on ${loginTimeIst}.`,
        relatedId: row.id,
        secrets,
      });
      return json({ authenticated: true, user, token, emailNotification });
    }

    if (method === 'POST' && apiPath === '/api/auth/logout') {
      return json({ authenticated: false, user: null });
    }

    if (method === 'GET' && apiPath === '/api/customer/orders') {
      const session = await getCustomerSession();
      if (!session || session.kind !== 'customer') {
        return errJson('Please sign in to view your orders and tickets.', 401);
      }
      const [bRes, tRes, tcRes, scRes] = await Promise.all([
        supabase.from('bookings').select('*').order('created_ts', { ascending: false }),
        supabase.from('ticket_orders').select('*').order('created_ts', { ascending: false }),
        supabase.from('travel_customizations').select('*').order('created_ts', { ascending: false }),
        supabase.from('service_customizations').select('*').order('created_ts', { ascending: false }),
      ]);
      const emailLower = session.email.trim().toLowerCase();
      return json({
        bookings: (bRes.data ?? [])
          .filter(
            (b) =>
              b.user_id === session.userId ||
              (!b.user_id && String(b.customer_email || '').trim().toLowerCase() === emailLower)
          )
          .map(mapBookingRow),
        tickets: (tRes.data ?? [])
          .filter(
            (t) =>
              t.user_id === session.userId ||
              (!t.user_id && String(t.holder_email || '').trim().toLowerCase() === emailLower)
          )
          .map(mapTicketRow),
        customizations: (tcRes.data ?? [])
          .filter(
            (c) =>
              c.user_id === session.userId ||
              (!c.user_id && String(c.customer_email || '').trim().toLowerCase() === emailLower)
          )
          .map(mapTravelCustRow),
        serviceCustomizations: (scRes.data ?? [])
          .filter(
            (c) =>
              c.user_id === session.userId ||
              (!c.user_id && String(c.customer_email || '').trim().toLowerCase() === emailLower)
          )
          .map(mapServiceCustRow),
      });
    }

    // Bookings & Tickets (require Customer Auth)
    if (method === 'POST' && apiPath === '/api/bookings') {
      const session = await getCustomerSession();
      if (!session || session.kind !== 'customer') {
        return errJson('Please sign in or create an account to continue booking.', 401);
      }
      const body = await bodyJson();
      const serviceId = String(body.serviceId || '');
      const eventDate = String(body.eventDate || '').trim();
      const city = String(body.city || '').trim();
      const venue = String(body.venue || '').trim();
      const customerPhone = String(body.customerPhone || '').trim();
      if (!serviceId || !eventDate || !city || !venue) {
        return errJson('Service, event date, city, and venue are required.', 400);
      }
      if (!isStrictTenDigitPhone(customerPhone)) {
        return errJson('Mobile number must be strictly 10 digits (10 digits only).', 400);
      }
      const { data: svcRow } = await supabase.from('services').select('*').eq('id', serviceId).maybeSingle();
      if (!svcRow) return errJson('Selected service does not exist.', 400);
      const guestCount = Math.max(1, Math.floor(Number(body.guestCount) || 1));
      const totalAmount = Math.max(0, Math.round(Number(body.totalAmount) || 0));
      const advanceAmount = Math.max(0, Math.round(Number(body.advanceAmount) || Math.round(totalAmount * 0.3)));
      const id = String(body.id || `MMB-2026-${Math.floor(4200 + Math.random() * 5700)}`);
      const createdAt = new Date().toISOString().slice(0, 10);

      const row = {
        id,
        user_id: session.userId,
        service_id: serviceId,
        service_title: String(body.serviceTitle || svcRow.title),
        plan_id: String(body.planId || ''),
        plan_name: String(body.planName || 'Selected Plan'),
        event_date: eventDate,
        city,
        venue,
        guest_count: guestCount,
        customer_name: String(body.customerName || session.name).trim(),
        customer_email: String(body.customerEmail || session.email).trim(),
        customer_phone: String(body.customerPhone || '').trim(),
        notes: body.notes ? String(body.notes) : null,
        selected_addons: Array.isArray(body.selectedAddons) ? body.selectedAddons : null,
        additional_charges: body.additionalCharges !== undefined ? Number(body.additionalCharges) : null,
        event_type: body.eventType ? String(body.eventType) : null,
        coverage_duration: body.coverageDuration ? String(body.coverageDuration) : null,
        total_amount: totalAmount,
        advance_amount: advanceAmount,
        status: 'pending',
        checked_in: false,
        created_at: createdAt,
      };
      const { error } = await supabase.from('bookings').insert(row);
      if (error) return errJson(error.message, 500);
      const emailNotification = await dispatchEdgeEmail({
        kind: 'booking_confirmation',
        recipientEmail: row.customer_email,
        subject: `Event Booking Received · ${row.service_title} (${row.id})`,
        html: wrapEmailHtml(
          'Event Booking Confirmation',
          `Reservation ${row.id} received for ${row.service_title}.`,
          `<p style="font-size:15px;margin:0 0 14px 0;">Dear <strong>${escapeHtmlStr(row.customer_name)}</strong>,</p><p style="font-size:14px;color:#475569;margin:0 0 18px 0;">Your event booking request has been recorded with reference <strong>${escapeHtmlStr(row.id)}</strong>.</p><div style="background:#FAF8F5;border:1px solid #EDE9FE;border-radius:14px;padding:16px;font-size:13px;line-height:1.8;"><div><strong>Service:</strong> ${escapeHtmlStr(row.service_title)} (${escapeHtmlStr(row.plan_name)})</div><div><strong>Date:</strong> ${escapeHtmlStr(row.event_date)}</div><div><strong>Venue:</strong> ${escapeHtmlStr(row.venue)}, ${escapeHtmlStr(row.city)}</div><div><strong>Guests:</strong> ${row.guest_count}</div><div><strong>Total Value:</strong> ${escapeHtmlStr(formatInrEdge(row.total_amount))}</div><div><strong>30% Advance:</strong> ${escapeHtmlStr(formatInrEdge(row.advance_amount))}</div></div>`
        ),
        text: `Dear ${row.customer_name}, booking ${row.id} for ${row.service_title} (${row.plan_name}) on ${row.event_date} at ${row.venue}, ${row.city} is recorded.`,
        relatedId: row.id,
        secrets,
      });
      return json({ booking: mapBookingRow(row), emailNotification }, 201);
    }

    const cancelMatch = apiPath.match(/^\/api\/bookings\/([^/]+)\/cancel$/);
    if (method === 'POST' && cancelMatch) {
      const session = await getCustomerSession();
      if (!session || session.kind !== 'customer') return errJson('Authentication required.', 401);
      const id = decodeURIComponent(cancelMatch[1]);
      const { data: bRow } = await supabase.from('bookings').select('*').eq('id', id).maybeSingle();
      if (!bRow) return errJson('Booking not found.', 404);
      const emailLower = session.email.trim().toLowerCase();
      if (bRow.user_id !== session.userId && String(bRow.customer_email || '').toLowerCase() !== emailLower) {
        return errJson('You are not authorized to modify this booking.', 403);
      }
      const { data: updated, error } = await supabase
        .from('bookings')
        .update({ status: 'cancelled' })
        .eq('id', id)
        .select('*')
        .single();
      if (error) return errJson(error.message, 500);
      return json({ booking: mapBookingRow(updated) });
    }

    if (method === 'POST' && apiPath === '/api/tickets') {
      const session = await getCustomerSession();
      if (!session || session.kind !== 'customer') {
        return errJson('Please sign in or create an account to purchase concert tickets.', 401);
      }
      const body = await bodyJson();
      const concertId = String(body.concertId || '');
      const seatIds = Array.isArray(body.seatIds) ? body.seatIds.map(String) : [];
      if (!concertId || seatIds.length === 0) return errJson('Select at least one seat.', 400);

      const { data: conRow } = await supabase.from('concerts').select('*').eq('id', concertId).maybeSingle();
      if (!conRow) return errJson('Concert not found.', 404);
      const seats = Array.isArray(conRow.seats) ? [...conRow.seats] : [];
      const wanted = new Set(seatIds);
      const conflict = seats.find(
        (s: { id: string; status: string }) => wanted.has(s.id) && s.status !== 'available'
      );
      if (conflict) return errJson(`Seat ${conflict.id} is no longer available.`, 409);

      const nextSeats = seats.map((s: { id: string; status: string }) =>
        wanted.has(s.id) ? { ...s, status: 'booked' } : s
      );
      await supabase.from('concerts').update({ seats: nextSeats }).eq('id', concertId);

      const ticketCode = String(
        body.ticketCode || `MMT-2026-${Math.floor(1000 + Math.random() * 9000)}`
      );
      const orderRow = {
        id: String(body.id || `TKT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`),
        user_id: session.userId,
        ticket_code: ticketCode,
        concert_id: conRow.id,
        concert_title: conRow.title,
        artist: conRow.artist,
        concert_date: conRow.date,
        concert_time: conRow.time,
        venue: conRow.venue,
        city: conRow.city,
        image: conRow.image,
        seat_ids: seatIds,
        zones: Array.isArray(body.zones) ? body.zones : ['regular'],
        holder_name: String(body.holderName || session.name),
        holder_email: String(body.holderEmail || session.email),
        payment_method: body.paymentMethod === 'card' ? 'card' : 'upi',
        total_paid: Math.max(0, Math.round(Number(body.totalPaid) || 0)),
        purchased_at: new Date().toISOString().slice(0, 10),
        scanned: false,
      };
      const { error } = await supabase.from('ticket_orders').insert(orderRow);
      if (error) return errJson(error.message, 500);
      const emailNotification = await dispatchEdgeEmail({
        kind: 'ticket_confirmation',
        recipientEmail: orderRow.holder_email,
        subject: `Ticket Booking Confirmed · ${orderRow.concert_title} (${orderRow.ticket_code})`,
        html: wrapEmailHtml(
          'Concert Ticket Booking Confirmed',
          `Your seats (${seatIds.join(', ')}) for ${orderRow.concert_title} are confirmed.`,
          `<p style="font-size:15px;margin:0 0 14px 0;">Dear <strong>${escapeHtmlStr(orderRow.holder_name)}</strong>,</p><p style="font-size:14px;color:#475569;margin:0 0 18px 0;">Your concert ticket booking is confirmed. Present your Ticket Code below at the venue gate.</p><div style="background:#FAF8F5;border:2px dashed #4C1D95;border-radius:16px;padding:16px;text-align:center;margin-bottom:18px;"><div style="font-size:11px;color:#64748B;font-weight:700;">DIGITAL GATE PASS</div><div style="font-family:monospace;font-size:22px;font-weight:800;color:#1E1B4B;margin-top:4px;">${escapeHtmlStr(orderRow.ticket_code)}</div><div style="font-size:12px;color:#4C1D95;margin-top:4px;">Booking ID: ${escapeHtmlStr(orderRow.id)}</div></div><div style="font-size:13px;line-height:1.9;"><div><strong>Concert:</strong> ${escapeHtmlStr(orderRow.concert_title)} (${escapeHtmlStr(orderRow.artist)})</div><div><strong>Date &amp; Time:</strong> ${escapeHtmlStr(orderRow.concert_date)} · ${escapeHtmlStr(orderRow.concert_time)}</div><div><strong>Venue:</strong> ${escapeHtmlStr(orderRow.venue)}, ${escapeHtmlStr(orderRow.city)}</div><div><strong>Seats:</strong> ${escapeHtmlStr(seatIds.join(', '))}</div><div><strong>Total Paid (${escapeHtmlStr(orderRow.payment_method.toUpperCase())}):</strong> ${escapeHtmlStr(formatInrEdge(orderRow.total_paid))}</div></div>`
        ),
        text: `Concert Ticket Confirmed! Code: ${orderRow.ticket_code} | Concert: ${orderRow.concert_title} (${orderRow.concert_date} ${orderRow.concert_time}) | Venue: ${orderRow.venue}, ${orderRow.city} | Seats: ${seatIds.join(', ')} | Paid: ${formatInrEdge(orderRow.total_paid)}.`,
        relatedId: orderRow.ticket_code,
        secrets,
      });
      return json(
        {
          order: mapTicketRow(orderRow),
          concert: mapConcertRow({ ...conRow, seats: nextSeats }),
          emailNotification,
        },
        201
      );
    }

    if (method === 'POST' && apiPath === '/api/inquiries') {
      const body = await bodyJson();
      const name = String(body.name || '').trim();
      const email = String(body.email || '').trim();
      const phone = String(body.phone || '').trim();
      const message = String(body.message || '').trim();
      if (!name || !email || !message) return errJson('Name, email, and message are required.', 400);
      if (phone && !isStrictTenDigitPhone(phone)) {
        return errJson('Phone number must be strictly 10 digits (10 digits only).', 400);
      }
      const row = {
        id: `INQ-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
        name,
        email,
        phone: String(body.phone || '').trim(),
        topic: String(body.topic || 'General Inquiry').trim(),
        message,
        status: 'new',
        created_at: new Date().toISOString().slice(0, 10),
      };
      const { error } = await supabase.from('contact_inquiries').insert(row);
      if (error) return errJson(error.message, 500);
      return json(
        {
          inquiry: {
            id: row.id,
            name: row.name,
            email: row.email,
            phone: row.phone,
            topic: row.topic,
            message: row.message,
            status: row.status,
            createdAt: row.created_at,
          },
        },
        201
      );
    }

    if (method === 'POST' && apiPath === '/api/travel/customizations') {
      const session = await getCustomerSession();
      if (!session || session.kind !== 'customer') return errJson('Please sign in first.', 401);
      const body = await bodyJson();
      const customerPhone = String(body.customerPhone || '').trim();
      if (!isStrictTenDigitPhone(customerPhone)) {
        return errJson('Mobile number must be strictly 10 digits (10 digits only).', 400);
      }
      const { data: dest } = await supabase
        .from('travel_destinations')
        .select('*')
        .eq('id', String(body.destinationId || ''))
        .maybeSingle();
      if (!dest) return errJson('Destination not found.', 404);
      const pkgs = Array.isArray(dest.packages) ? dest.packages : [];
      const pkg = pkgs.find((p: { id: string }) => p.id === body.packageId) || pkgs[0];
      const basePrice = Number(pkg?.price || 0);
      const travellers = Math.max(1, Math.floor(Number(body.travellers) || 1));
      const row = {
        id: `TRQ-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
        user_id: session.userId,
        destination_id: dest.id,
        destination_name: dest.name,
        package_id: pkg?.id || String(body.packageId || ''),
        package_name: pkg?.name || 'Custom',
        base_package_price: basePrice,
        travellers,
        accommodation: String(body.accommodation || 'standard'),
        transportation: String(body.transportation || 'ac-coach'),
        additional_sightseeing: String(body.additionalSightseeing || ''),
        preferred_date: String(body.preferredDate || ''),
        customer_name: String(body.customerName || session.name),
        customer_email: String(body.customerEmail || session.email),
        customer_phone: customerPhone,
        notes: body.notes ? String(body.notes) : null,
        estimated_price: null,
        requires_admin_approval: true,
        status: 'pending_quote',
        created_at: new Date().toISOString().slice(0, 10),
      };
      const { error } = await supabase.from('travel_customizations').insert(row);
      if (error) return errJson(error.message, 500);
      const emailNotification = await dispatchEdgeEmail({
        kind: 'customization_confirmation',
        recipientEmail: row.customer_email,
        subject: `Travel Customization Received · ${row.destination_name} (${row.id})`,
        html: wrapEmailHtml(
          'Custom Travel Request Received',
          `Request ${row.id} recorded for ${row.destination_name}.`,
          `<p style="font-size:15px;margin:0 0 14px 0;">Dear <strong>${escapeHtmlStr(row.customer_name)}</strong>,</p><p style="font-size:14px;color:#475569;margin:0 0 18px 0;">Your customized travel itinerary request <strong>${escapeHtmlStr(row.id)}</strong> for <strong>${escapeHtmlStr(row.destination_name)}</strong> (${escapeHtmlStr(row.package_name)}) on <strong>${escapeHtmlStr(row.preferred_date)}</strong> has been received.</p>`
        ),
        text: `Dear ${row.customer_name}, your custom travel request ${row.id} for ${row.destination_name} (${row.package_name}) on ${row.preferred_date} is received.`,
        relatedId: row.id,
        secrets,
      });
      return json({ request: mapTravelCustRow(row), emailNotification }, 201);
    }

    if (method === 'POST' && apiPath === '/api/services/customizations') {
      const session = await getCustomerSession();
      if (!session || session.kind !== 'customer') return errJson('Please sign in first.', 401);
      const body = await bodyJson();
      const customerPhone = String(body.customerPhone || '').trim();
      if (customerPhone && !isStrictTenDigitPhone(customerPhone)) {
        return errJson('Phone number must be strictly 10 digits (10 digits only).', 400);
      }
      const { data: svc } = await supabase
        .from('services')
        .select('*')
        .eq('id', String(body.serviceId || ''))
        .maybeSingle();
      if (!svc) return errJson('Service not found.', 404);
      const plans = Array.isArray(svc.plans) ? svc.plans : [];
      const plan = plans.find((p: { id: string }) => p.id === body.planId) || plans[0];
      const row = {
        id: `SCQ-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
        user_id: session.userId,
        service_id: svc.id,
        service_title: svc.title,
        plan_id: plan?.id || String(body.planId || ''),
        plan_name: plan?.name || 'Custom',
        base_package_price: Number(plan?.price || 0),
        event_date: String(body.eventDate || ''),
        location: String(body.location || ''),
        expected_guests: Math.max(1, Math.floor(Number(body.expectedGuests) || 1)),
        event_type: body.eventType ? String(body.eventType) : null,
        coverage_duration: body.coverageDuration ? String(body.coverageDuration) : null,
        requested_artist_or_director: body.requestedArtistOrDirector
          ? String(body.requestedArtistOrDirector)
          : null,
        selected_addons: [],
        additional_charges_total: 0,
        custom_notes: String(body.customNotes || ''),
        estimated_price: null,
        requires_admin_approval: true,
        customer_name: String(body.customerName || session.name),
        customer_email: String(body.customerEmail || session.email),
        customer_phone: customerPhone,
        status: 'pending_quote',
        created_at: new Date().toISOString().slice(0, 10),
      };
      const { error } = await supabase.from('service_customizations').insert(row);
      if (error) return errJson(error.message, 500);
      const emailNotification = await dispatchEdgeEmail({
        kind: 'customization_confirmation',
        recipientEmail: row.customer_email,
        subject: `Custom Service Request Received · ${row.service_title} (${row.id})`,
        html: wrapEmailHtml(
          'Custom Event Request Received',
          `Request ${row.id} recorded for ${row.service_title}.`,
          `<p style="font-size:15px;margin:0 0 14px 0;">Dear <strong>${escapeHtmlStr(row.customer_name)}</strong>,</p><p style="font-size:14px;color:#475569;margin:0 0 18px 0;">Your custom booking request <strong>${escapeHtmlStr(row.id)}</strong> for <strong>${escapeHtmlStr(row.service_title)}</strong> (${escapeHtmlStr(row.plan_name)}) on <strong>${escapeHtmlStr(row.event_date)}</strong> at <strong>${escapeHtmlStr(row.location)}</strong> is confirmed.</p>`
        ),
        text: `Dear ${row.customer_name}, your custom booking request ${row.id} for ${row.service_title} (${row.plan_name}) on ${row.event_date} at ${row.location} is confirmed.`,
        relatedId: row.id,
        secrets,
      });
      return json({ request: mapServiceCustRow(row), emailNotification }, 201);
    }

    // Admin Auth
    if (method === 'GET' && apiPath === '/api/admin/session') {
      const admin = await getAdminSession();
      if (!admin) return json({ authenticated: false, username: null });
      return json({ authenticated: true, username: admin.username });
    }

    if (method === 'POST' && apiPath === '/api/admin/login') {
      const body = await bodyJson();
      const username = String(body.username || '').trim();
      const password = String(body.password || '');
      if (
        !constantTimeEqual(username, secrets.adminUsername) ||
        !(await verifyPasswordHash(password, secrets.adminPasswordHash))
      ) {
        return errJson('Invalid admin username or password.', 401);
      }
      const token = await createSignedToken(
        { kind: 'admin', username: secrets.adminUsername, expiresAt: Date.now() + 8 * 3600 * 1000 },
        secrets.sessionSecret
      );
      return json({ authenticated: true, username: secrets.adminUsername, token });
    }

    if (method === 'POST' && apiPath === '/api/admin/logout') {
      return json({ authenticated: false, username: null });
    }

    // All remaining /api/admin/* endpoints require valid Admin Token
    if (apiPath.startsWith('/api/admin')) {
      const admin = await getAdminSession();
      if (!admin) return errJson('Authentication required. Please log in as admin.', 401);

      if (method === 'GET' && apiPath === '/api/admin/email-logs') {
        const { data: logs } = await supabase
          .from('email_logs')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(100);
        const activeBrevoKey = (Deno.env.get('BREVO_API_KEY') || secrets.brevoApiKey || '').trim();
        const activeResendKey = (Deno.env.get('RESEND_API_KEY') || secrets.resendApiKey || '').trim();
        const activeProvider = activeBrevoKey ? 'brevo' : activeResendKey ? 'resend' : 'unconfigured';
        return json({
          configured: Boolean(activeBrevoKey || activeResendKey),
          provider: activeProvider,
          emailFrom:
            (Deno.env.get('EMAIL_FROM') || secrets.emailFrom || '').trim() ||
            'MM EventNest <onboarding@resend.dev>',
          logs: (logs ?? []).map((l) => ({
            id: l.id,
            kind: l.kind,
            recipient: l.recipient_email,
            subject: l.subject,
            sent: l.status === 'sent',
            provider: l.provider,
            messageId: l.message_id || undefined,
            error: l.error_message || undefined,
            sentAt: l.created_at,
          })),
        });
      }

      if (method === 'GET' && apiPath === '/api/admin/email-settings') {
        const hasBrevoKey = Boolean((Deno.env.get('BREVO_API_KEY') || secrets.brevoApiKey || '').trim());
        const hasResendKey = Boolean((Deno.env.get('RESEND_API_KEY') || secrets.resendApiKey || '').trim());
        return json({
          configured: hasBrevoKey || hasResendKey,
          provider: hasBrevoKey ? 'brevo' : hasResendKey ? 'resend' : 'unconfigured',
          emailFrom:
            (Deno.env.get('EMAIL_FROM') || secrets.emailFrom || '').trim() ||
            'MM EventNest <onboarding@resend.dev>',
          hasResendKey,
          hasBrevoKey,
          hasGmailSmtp: false,
        });
      }

      if (method === 'PATCH' && apiPath === '/api/admin/email-settings') {
        const body = await bodyJson();
        const patch: Record<string, unknown> = {};
        if (typeof body.brevoApiKey === 'string' && body.brevoApiKey.trim()) {
          patch.brevo_api_key = body.brevoApiKey.trim();
        }
        if (typeof body.resendApiKey === 'string' && body.resendApiKey.trim()) {
          patch.resend_api_key = body.resendApiKey.trim();
        }
        if (typeof body.emailFrom === 'string' && body.emailFrom.trim()) {
          patch.email_from = body.emailFrom.trim();
        }
        if (Object.keys(patch).length > 0) {
          await supabase.from('app_auth_secrets').update(patch).eq('id', 'primary');
        }
        const nextBrevo = String(patch.brevo_api_key || Deno.env.get('BREVO_API_KEY') || secrets.brevoApiKey || '').trim();
        const nextResend = String(patch.resend_api_key || Deno.env.get('RESEND_API_KEY') || secrets.resendApiKey || '').trim();
        const nextFrom =
          String(patch.email_from || Deno.env.get('EMAIL_FROM') || secrets.emailFrom || '').trim() ||
          'MM EventNest <onboarding@resend.dev>';
        return json({
          configured: Boolean(nextBrevo || nextResend),
          provider: nextBrevo ? 'brevo' : nextResend ? 'resend' : 'unconfigured',
          emailFrom: nextFrom,
        });
      }

      if (method === 'POST' && apiPath === '/api/admin/email-test') {
        const body = await bodyJson();
        const { data: off } = await supabase.from('office_settings').select('email').eq('id', 1).maybeSingle();
        const recipient = String(body.recipientEmail || off?.email || '').trim();
        const emailNotification = await dispatchEdgeEmail({
          kind: 'test_notification',
          recipientEmail: recipient,
          subject: 'MM EventNest · Automated Email Delivery Verified',
          html: wrapEmailHtml(
            'Email Delivery Verified',
            `Live automated email test to ${recipient}.`,
            `<p style="font-size:15px;margin:0 0 12px 0;">Hello <strong>MM EventNest Team</strong>,</p><p style="font-size:14px;color:#475569;margin:0;">This confirms that automated customer emails for concert tickets, service bookings, and logins are actively delivering from your live Supabase Edge backend to <strong>${escapeHtmlStr(recipient)}</strong>.</p>`
          ),
          text: `MM EventNest automated email test succeeded for ${recipient}.`,
          secrets,
        });
        return json({ emailNotification }, emailNotification.sent ? 200 : 400);
      }

      if (method === 'GET' && apiPath === '/api/admin/dashboard') {
        const [svcR, destR, cityR, conR, bR, tR, inqR, tcR, scR, logR, offR] = await Promise.all([
          supabase.from('services').select('*').order('sort_order', { ascending: true }),
          supabase.from('travel_destinations').select('*').order('sort_order', { ascending: true }),
          supabase.from('cities').select('*').order('sort_order', { ascending: true }),
          supabase.from('concerts').select('*').order('created_at', { ascending: false }),
          supabase.from('bookings').select('*').order('created_ts', { ascending: false }),
          supabase.from('ticket_orders').select('*').order('created_ts', { ascending: false }),
          supabase.from('contact_inquiries').select('*').order('created_ts', { ascending: false }),
          supabase.from('travel_customizations').select('*').order('created_ts', { ascending: false }),
          supabase.from('service_customizations').select('*').order('created_ts', { ascending: false }),
          supabase.from('scan_logs').select('*').order('created_ts', { ascending: false }),
          supabase.from('office_settings').select('*').eq('id', 1).maybeSingle(),
        ]);
        return json({
          services: (svcR.data ?? []).map(mapServiceRow),
          destinations: (destR.data ?? []).map(mapDestinationRow),
          cities: (cityR.data ?? []).map(mapCityRow),
          concerts: (conR.data ?? []).map(mapConcertRow),
          bookings: (bR.data ?? []).map(mapBookingRow),
          tickets: (tR.data ?? []).map(mapTicketRow),
          inquiries: (inqR.data ?? []).map((r) => ({
            id: r.id,
            name: r.name,
            email: r.email,
            phone: r.phone || '',
            topic: r.topic,
            message: r.message,
            status: r.status,
            createdAt: r.created_at,
          })),
          customizations: (tcR.data ?? []).map(mapTravelCustRow),
          serviceCustomizations: (scR.data ?? []).map(mapServiceCustRow),
          scanLogs: (logR.data ?? []).map((l) => ({
            id: l.id,
            ticketCode: l.ticket_code,
            passKind: l.pass_kind || undefined,
            status: l.status,
            holderName: l.holder_name || undefined,
            concertTitle: l.concert_title || undefined,
            seats: l.seats || undefined,
            timestamp: l.timestamp,
          })),
          officeSettings: mapOfficeRow(offR.data),
        });
      }

      // Image upload to Supabase Storage public bucket `eventnest-media`
      if (
        method === 'POST' &&
        (apiPath === '/api/admin/upload-image' || apiPath === '/api/admin/travel/upload-image')
      ) {
        const body = await bodyJson();
        const dataUrl = String(body.dataUrl || '');
        const match = dataUrl.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
        if (!match) return errJson('Please upload a valid JPG, PNG, or WebP image.', 400);
        const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
        const binStr = atob(match[2]);
        if (binStr.length === 0 || binStr.length > 5 * 1024 * 1024) {
          return errJson('Image size must be under 5 MB.', 400);
        }
        const bytes = new Uint8Array(binStr.length);
        for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
        const filePath = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
        const contentType = ext === 'jpg' ? 'image/jpeg' : `image/${ext}`;
        const { error: upErr } = await supabase.storage
          .from('eventnest-media')
          .upload(filePath, bytes, { contentType, upsert: false });
        if (upErr) return errJson(upErr.message, 500);
        const { data: pubData } = supabase.storage.from('eventnest-media').getPublicUrl(filePath);
        return json({ imageUrl: pubData.publicUrl }, 201);
      }

      // Office Settings
      if (method === 'PATCH' && apiPath === '/api/admin/office') {
        const body = await bodyJson();
        const address = String(body.address || '').trim();
        if (!address) return errJson('Office address is required.', 400);
        const { data: cur } = await supabase.from('office_settings').select('*').eq('id', 1).maybeSingle();
        const nextRow = {
          id: 1,
          office_name: String(body.officeName ?? cur?.office_name ?? 'MM EventNest Studio'),
          address,
          latitude: body.latitude !== undefined ? Number(body.latitude) : Number(cur?.latitude ?? 13.0827),
          longitude: body.longitude !== undefined ? Number(body.longitude) : Number(cur?.longitude ?? 80.2707),
          phone: String(body.phone ?? cur?.phone ?? '+91 8270365531'),
          email: String(body.email ?? cur?.email ?? 'rmariselvam1803@gmail.com'),
          hours: String(body.hours ?? cur?.hours ?? 'Mon - Sun · 9:00 AM - 8:30 PM'),
          updated_at: new Date().toISOString(),
        };
        const { error } = await supabase.from('office_settings').upsert(nextRow, { onConflict: 'id' });
        if (error) return errJson(error.message, 500);
        return json({ officeSettings: mapOfficeRow(nextRow) });
      }

      // Booking status / delete
      const bookStatusMatch = apiPath.match(/^\/api\/admin\/bookings\/([^/]+)\/status$/);
      if (method === 'PATCH' && bookStatusMatch) {
        const body = await bodyJson();
        const status = body.status;
        if (status !== 'confirmed' && status !== 'cancelled' && status !== 'pending') {
          return errJson('Invalid booking status.', 400);
        }
        const { data: updated, error } = await supabase
          .from('bookings')
          .update({ status })
          .eq('id', decodeURIComponent(bookStatusMatch[1]))
          .select('*')
          .maybeSingle();
        if (error || !updated) return errJson('Booking not found.', 404);
        return json({ booking: mapBookingRow(updated) });
      }

      const bookDelMatch = apiPath.match(/^\/api\/admin\/bookings\/([^/]+)$/);
      if (method === 'DELETE' && bookDelMatch) {
        const id = decodeURIComponent(bookDelMatch[1]);
        const { error } = await supabase.from('bookings').delete().eq('id', id);
        if (error) return errJson(error.message, 500);
        return json({ deleted: true, id });
      }

      const ticketDelMatch = apiPath.match(/^\/api\/admin\/tickets\/([^/]+)$/);
      if (method === 'DELETE' && ticketDelMatch) {
        const id = decodeURIComponent(ticketDelMatch[1]);
        const { data: tRow } = await supabase.from('ticket_orders').select('*').eq('id', id).maybeSingle();
        if (!tRow) return errJson('Ticket order not found.', 404);
        let updatedConcert: Record<string, unknown> | undefined;
        if (tRow.concert_id && Array.isArray(tRow.seat_ids) && tRow.seat_ids.length > 0) {
          const { data: conRow } = await supabase
            .from('concerts')
            .select('*')
            .eq('id', tRow.concert_id)
            .maybeSingle();
          if (conRow && Array.isArray(conRow.seats)) {
            const releaseSet = new Set(tRow.seat_ids.map(String));
            const nextSeats = conRow.seats.map((s: { id: string; status: string }) =>
              releaseSet.has(s.id) ? { ...s, status: 'available' } : s
            );
            const { data: upCon } = await supabase
              .from('concerts')
              .update({ seats: nextSeats })
              .eq('id', conRow.id)
              .select('*')
              .single();
            if (upCon) updatedConcert = mapConcertRow(upCon);
          }
        }
        const { error } = await supabase.from('ticket_orders').delete().eq('id', id);
        if (error) return errJson(error.message, 500);
        return json({ deleted: true, id, concert: updatedConcert });
      }

      // Service details & multi-image CRUD
      const svcDetailMatch = apiPath.match(/^\/api\/admin\/services\/([^/]+)$/);
      if (method === 'PATCH' && svcDetailMatch) {
        const serviceId = decodeURIComponent(svcDetailMatch[1]);
        const body = await bodyJson();
        const { data: cur } = await supabase.from('services').select('*').eq('id', serviceId).maybeSingle();
        if (!cur) return errJson('Service not found.', 404);
        const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
        if (typeof body.title === 'string' && body.title.trim()) patch.title = body.title.trim();
        if (typeof body.tagline === 'string' && body.tagline.trim()) patch.tagline = body.tagline.trim();
        if (typeof body.description === 'string' && body.description.trim()) patch.description = body.description.trim();
        const safeImg = sanitizeImageUrl(body.image);
        if (safeImg) patch.image = safeImg;
        const { data: updated, error } = await supabase
          .from('services')
          .update(patch)
          .eq('id', serviceId)
          .select('*')
          .single();
        if (error) return errJson(error.message, 500);
        return json({ service: mapServiceRow(updated) });
      }

      const svcImgMatch = apiPath.match(/^\/api\/admin\/services\/([^/]+)\/images$/);
      if (svcImgMatch) {
        const serviceId = decodeURIComponent(svcImgMatch[1]);
        const body = await bodyJson();
        const { data: cur } = await supabase.from('services').select('*').eq('id', serviceId).maybeSingle();
        if (!cur) return errJson('Service not found.', 404);
        const curImgs = Array.from(
          new Set([...(Array.isArray(cur.images) ? cur.images : []), cur.image].filter(Boolean))
        ) as string[];
        let nextImgs = [...curImgs];
        let nextCover = String(cur.image || curImgs[0] || '');

        if (method === 'POST') {
          const clean = sanitizeImageUrl(body.imageUrl);
          if (!clean) return errJson('Valid imageUrl is required.', 400);
          if (body.makeCover) {
            nextImgs = [clean, ...nextImgs.filter((u) => u !== clean)];
            nextCover = clean;
          } else {
            nextImgs = [...nextImgs.filter((u) => u !== clean), clean];
            if (!nextCover) nextCover = clean;
          }
        } else if (method === 'PATCH') {
          const oldUrl = String(body.oldUrl || '').trim();
          const newUrl = sanitizeImageUrl(body.newUrl);
          if (newUrl && oldUrl) {
            nextImgs = nextImgs.map((u) => (u === oldUrl ? newUrl : u));
            if (nextCover === oldUrl) nextCover = newUrl;
          }
          if (body.setAsCover && (newUrl || oldUrl)) {
            const target = newUrl || oldUrl;
            nextImgs = [target, ...nextImgs.filter((u) => u !== target)];
            nextCover = target;
          }
        } else if (method === 'DELETE') {
          const remUrl = String(body.imageUrl || '').trim();
          nextImgs = nextImgs.filter((u) => u !== remUrl);
          if (nextCover === remUrl) nextCover = nextImgs[0] || '';
        }

        const { data: updated, error } = await supabase
          .from('services')
          .update({ image: nextCover, images: nextImgs, updated_at: new Date().toISOString() })
          .eq('id', serviceId)
          .select('*')
          .single();
        if (error) return errJson(error.message, 500);
        return json({ service: mapServiceRow(updated) }, method === 'POST' ? 201 : 200);
      }

      // Service Plans & Addons & Availability
      const svcPlansMatch = apiPath.match(/^\/api\/admin\/services\/([^/]+)\/plans$/);
      if (method === 'POST' && svcPlansMatch) {
        const serviceId = decodeURIComponent(svcPlansMatch[1]);
        const body = await bodyJson();
        const name = String(body.name || '').trim();
        if (!name) return errJson('Plan name is required.', 400);
        const { data: cur } = await supabase.from('services').select('*').eq('id', serviceId).maybeSingle();
        if (!cur) return errJson('Service not found.', 404);
        const plans = Array.isArray(cur.plans) ? [...cur.plans] : [];
        if (plans.some((p: { name: string }) => p.name.toLowerCase() === name.toLowerCase())) {
          return errJson('Plan name already exists.', 400);
        }
        plans.push({
          id: `${serviceId}-${slugify(name)}-${Date.now().toString().slice(-4)}`,
          name,
          subtitle: body.subtitle ? String(body.subtitle).trim() : undefined,
          price: Math.max(500, Math.round(Number(body.price) || 15000)),
          unitLabel: cur.is_per_person ? 'per person' : 'per event',
          isPopular: Boolean(body.isPopular),
          description: String(body.description || `${name} curated package.`),
          features: Array.isArray(body.features) ? body.features : [],
        });
        const { data: updated } = await supabase
          .from('services')
          .update({ plans, updated_at: new Date().toISOString() })
          .eq('id', serviceId)
          .select('*')
          .single();
        return json({ service: mapServiceRow(updated) }, 201);
      }

      const svcPlanItemMatch = apiPath.match(/^\/api\/admin\/services\/([^/]+)\/plans\/([^/]+)$/);
      if (svcPlanItemMatch) {
        const serviceId = decodeURIComponent(svcPlanItemMatch[1]);
        const planId = decodeURIComponent(svcPlanItemMatch[2]);
        const { data: cur } = await supabase.from('services').select('*').eq('id', serviceId).maybeSingle();
        if (!cur) return errJson('Service not found.', 404);
        let plans = Array.isArray(cur.plans) ? [...cur.plans] : [];
        if (method === 'PATCH') {
          const body = await bodyJson();
          plans = plans.map((p: Record<string, unknown>) =>
            p.id === planId
              ? {
                  ...p,
                  name: typeof body.name === 'string' && body.name.trim() ? body.name.trim() : p.name,
                  subtitle: typeof body.subtitle === 'string' ? body.subtitle.trim() : p.subtitle,
                  price: body.price !== undefined ? Math.max(500, Math.round(Number(body.price) || 0)) : p.price,
                  description:
                    typeof body.description === 'string' ? body.description.trim() : p.description,
                  features: Array.isArray(body.features) ? body.features : p.features,
                  isPopular: typeof body.isPopular === 'boolean' ? body.isPopular : p.isPopular,
                }
              : p
          );
        } else if (method === 'DELETE') {
          plans = plans.filter((p: Record<string, unknown>) => p.id !== planId);
        }
        const { data: updated } = await supabase
          .from('services')
          .update({ plans, updated_at: new Date().toISOString() })
          .eq('id', serviceId)
          .select('*')
          .single();
        return json({ service: mapServiceRow(updated) });
      }

      const svcAvailMatch = apiPath.match(/^\/api\/admin\/services\/([^/]+)\/availability$/);
      if (method === 'PATCH' && svcAvailMatch) {
        const serviceId = decodeURIComponent(svcAvailMatch[1]);
        const body = await bodyJson();
        const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
        if (typeof body.availabilityStatus === 'string') patch.availability_status = body.availabilityStatus;
        if (typeof body.availabilityNote === 'string') patch.availability_note = body.availabilityNote;
        if (typeof body.disclaimer === 'string') patch.disclaimer = body.disclaimer;
        const { data: updated } = await supabase
          .from('services')
          .update(patch)
          .eq('id', serviceId)
          .select('*')
          .maybeSingle();
        if (!updated) return errJson('Service not found.', 404);
        return json({ service: mapServiceRow(updated) });
      }

      // Service Addons CRUD
      const svcAddonsMatch = apiPath.match(/^\/api\/admin\/services\/([^/]+)\/addons$/);
      if (method === 'POST' && svcAddonsMatch) {
        const serviceId = decodeURIComponent(svcAddonsMatch[1]);
        const body = await bodyJson();
        const name = String(body.name || '').trim();
        if (!name) return errJson('Addon name required.', 400);
        const { data: cur } = await supabase.from('services').select('*').eq('id', serviceId).maybeSingle();
        if (!cur) return errJson('Service not found.', 404);
        const addons = Array.isArray(cur.additional_services) ? [...cur.additional_services] : [];
        addons.push({
          id: `${serviceId}-addon-${Date.now().toString().slice(-4)}`,
          name,
          description: body.description ? String(body.description) : undefined,
          price: body.requiresQuote ? null : body.price !== undefined ? Number(body.price) : 5000,
          unitLabel: String(body.unitLabel || 'per event'),
          requiresQuote: Boolean(body.requiresQuote),
          available: body.available !== false,
        });
        const { data: updated } = await supabase
          .from('services')
          .update({ additional_services: addons, updated_at: new Date().toISOString() })
          .eq('id', serviceId)
          .select('*')
          .single();
        return json({ service: mapServiceRow(updated) }, 201);
      }

      const svcAddonItemMatch = apiPath.match(/^\/api\/admin\/services\/([^/]+)\/addons\/([^/]+)$/);
      if (svcAddonItemMatch) {
        const serviceId = decodeURIComponent(svcAddonItemMatch[1]);
        const addonId = decodeURIComponent(svcAddonItemMatch[2]);
        const { data: cur } = await supabase.from('services').select('*').eq('id', serviceId).maybeSingle();
        if (!cur) return errJson('Service not found.', 404);
        let addons = Array.isArray(cur.additional_services) ? [...cur.additional_services] : [];
        if (method === 'PATCH') {
          const body = await bodyJson();
          addons = addons.map((a: Record<string, unknown>) =>
            a.id === addonId ? { ...a, ...body } : a
          );
        } else if (method === 'DELETE') {
          addons = addons.filter((a: Record<string, unknown>) => a.id !== addonId);
        }
        const { data: updated } = await supabase
          .from('services')
          .update({ additional_services: addons, updated_at: new Date().toISOString() })
          .eq('id', serviceId)
          .select('*')
          .single();
        return json({ service: mapServiceRow(updated) });
      }

      // Cities & Venues CRUD
      if (method === 'POST' && apiPath === '/api/admin/cities') {
        const body = await bodyJson();
        const name = String(body.name || '').trim();
        if (!name) return errJson('City name is required.', 400);
        const { data: allCities } = await supabase.from('cities').select('id, name, sort_order');
        if ((allCities ?? []).some((c) => c.name.toLowerCase() === name.toLowerCase())) {
          return errJson(`${name} already exists.`, 409);
        }
        const row = {
          id: `city-${slugify(name)}-${Date.now().toString().slice(-3)}`,
          sort_order: allCities?.length ?? 0,
          name,
          state: String(body.state || '').trim(),
          venues: [],
          updated_at: new Date().toISOString(),
        };
        await supabase.from('cities').insert(row);
        return json({ city: mapCityRow(row) }, 201);
      }

      const cityItemMatch = apiPath.match(/^\/api\/admin\/cities\/([^/]+)$/);
      if (cityItemMatch) {
        const cityId = decodeURIComponent(cityItemMatch[1]);
        if (method === 'PATCH') {
          const body = await bodyJson();
          const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
          if (typeof body.name === 'string' && body.name.trim()) patch.name = body.name.trim();
          if (typeof body.state === 'string') patch.state = body.state.trim();
          const { data: updated } = await supabase
            .from('cities')
            .update(patch)
            .eq('id', cityId)
            .select('*')
            .maybeSingle();
          if (!updated) return errJson('City not found.', 404);
          return json({ city: mapCityRow(updated) });
        }
        if (method === 'DELETE') {
          await supabase.from('cities').delete().eq('id', cityId);
          return json({ deleted: true, id: cityId });
        }
      }

      const cityVenuesMatch = apiPath.match(/^\/api\/admin\/cities\/([^/]+)\/venues$/);
      if (method === 'POST' && cityVenuesMatch) {
        const cityId = decodeURIComponent(cityVenuesMatch[1]);
        const body = await bodyJson();
        const vName = String(body.name || '').trim();
        if (!vName) return errJson('Venue name is required.', 400);
        const { data: cur } = await supabase.from('cities').select('*').eq('id', cityId).maybeSingle();
        if (!cur) return errJson('City not found.', 404);
        const venues = Array.isArray(cur.venues) ? [...cur.venues] : [];
        venues.push({
          id: `ven-${slugify(vName)}-${Date.now().toString().slice(-4)}`,
          name: vName,
          type: String(body.type || 'Venue'),
          address: String(body.address || ''),
        });
        const { data: updated } = await supabase
          .from('cities')
          .update({ venues, updated_at: new Date().toISOString() })
          .eq('id', cityId)
          .select('*')
          .single();
        return json({ city: mapCityRow(updated) }, 201);
      }

      const cityVenueItemMatch = apiPath.match(/^\/api\/admin\/cities\/([^/]+)\/venues\/([^/]+)$/);
      if (cityVenueItemMatch) {
        const cityId = decodeURIComponent(cityVenueItemMatch[1]);
        const venueId = decodeURIComponent(cityVenueItemMatch[2]);
        const { data: cur } = await supabase.from('cities').select('*').eq('id', cityId).maybeSingle();
        if (!cur) return errJson('City not found.', 404);
        let venues = Array.isArray(cur.venues) ? [...cur.venues] : [];
        if (method === 'PATCH') {
          const body = await bodyJson();
          venues = venues.map((v: Record<string, unknown>) =>
            v.id === venueId
              ? {
                  ...v,
                  name: typeof body.name === 'string' && body.name.trim() ? body.name.trim() : v.name,
                  type: typeof body.type === 'string' ? body.type.trim() : v.type,
                  address: typeof body.address === 'string' ? body.address.trim() : v.address,
                }
              : v
          );
        } else if (method === 'DELETE') {
          venues = venues.filter((v: Record<string, unknown>) => v.id !== venueId);
        }
        const { data: updated } = await supabase
          .from('cities')
          .update({ venues, updated_at: new Date().toISOString() })
          .eq('id', cityId)
          .select('*')
          .single();
        return json({ city: mapCityRow(updated) });
      }

      // Concerts CRUD & Pricing
      if (method === 'POST' && apiPath === '/api/admin/concerts') {
        const body = await bodyJson();
        const title = String(body.title || '').trim();
        const artist = String(body.artist || '').trim();
        const venue = String(body.venue || '').trim();
        if (!title || !artist || !venue) {
          return errJson('Concert title, artist, and venue are required.', 400);
        }
        const tp = (body.tierPrices as { vip?: number; gold?: number; regular?: number }) || {};
        const tierPrices = {
          vip: Math.max(100, Math.round(Number(tp.vip) || 1500)),
          gold: Math.max(100, Math.round(Number(tp.gold) || 800)),
          regular: Math.max(100, Math.round(Number(tp.regular) || 499)),
        };
        const row = {
          id: `con-${Date.now().toString().slice(-6)}`,
          title,
          artist,
          genre: String(body.genre || 'Live Arena Concert').trim(),
          date: String(body.date || new Date().toISOString().slice(0, 10)),
          time: String(body.time || '7:00 PM'),
          venue,
          city: String(body.city || 'Chennai').trim(),
          image:
            sanitizeImageUrl(body.image) ||
            'https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=1200&q=80',
          description: String(
            body.description || 'Live arena performance with VIP, Gold, and Regular reserved seating.'
          ),
          is_featured: Boolean(body.isFeatured),
          tier_prices: tierPrices,
          seats: generateConcertSeats(tierPrices, []),
        };
        const { error } = await supabase.from('concerts').insert(row);
        if (error) return errJson(error.message, 500);
        return json({ concert: mapConcertRow(row) }, 201);
      }

      const conPriceMatch = apiPath.match(/^\/api\/admin\/concerts\/([^/]+)\/prices$/);
      if (method === 'PATCH' && conPriceMatch) {
        const concertId = decodeURIComponent(conPriceMatch[1]);
        const body = await bodyJson();
        const tp = (body.tierPrices as { vip?: number; gold?: number; regular?: number }) || {};
        const { data: cur } = await supabase.from('concerts').select('*').eq('id', concertId).maybeSingle();
        if (!cur) return errJson('Concert not found.', 404);
        const nextPrices = {
          vip: Math.max(100, Math.round(Number(tp.vip ?? cur.tier_prices?.vip) || 1500)),
          gold: Math.max(100, Math.round(Number(tp.gold ?? cur.tier_prices?.gold) || 800)),
          regular: Math.max(100, Math.round(Number(tp.regular ?? cur.tier_prices?.regular) || 499)),
        };
        const nextSeats = (Array.isArray(cur.seats) ? cur.seats : []).map(
          (s: { zone: 'vip' | 'gold' | 'regular' }) => ({
            ...s,
            price: nextPrices[s.zone] ?? 499,
          })
        );
        const { data: updated } = await supabase
          .from('concerts')
          .update({ tier_prices: nextPrices, seats: nextSeats })
          .eq('id', concertId)
          .select('*')
          .single();
        return json({ concert: mapConcertRow(updated) });
      }

      const conItemMatch = apiPath.match(/^\/api\/admin\/concerts\/([^/]+)$/);
      if (conItemMatch) {
        const concertId = decodeURIComponent(conItemMatch[1]);
        if (method === 'PATCH') {
          const body = await bodyJson();
          const patch: Record<string, unknown> = {};
          if (typeof body.title === 'string' && body.title.trim()) patch.title = body.title.trim();
          if (typeof body.artist === 'string' && body.artist.trim()) patch.artist = body.artist.trim();
          if (typeof body.date === 'string' && body.date.trim()) patch.date = body.date.trim();
          if (typeof body.time === 'string' && body.time.trim()) patch.time = body.time.trim();
          if (typeof body.city === 'string' && body.city.trim()) patch.city = body.city.trim();
          if (typeof body.venue === 'string' && body.venue.trim()) patch.venue = body.venue.trim();
          if (typeof body.genre === 'string' && body.genre.trim()) patch.genre = body.genre.trim();
          if (typeof body.description === 'string') patch.description = body.description;
          const img = sanitizeImageUrl(body.image);
          if (img) patch.image = img;
          const { data: updated } = await supabase
            .from('concerts')
            .update(patch)
            .eq('id', concertId)
            .select('*')
            .maybeSingle();
          if (!updated) return errJson('Concert not found.', 404);
          return json({ concert: mapConcertRow(updated) });
        }
        if (method === 'DELETE') {
          await supabase.from('concerts').delete().eq('id', concertId);
          return json({ deleted: true, id: concertId });
        }
      }

      // QR Ticket & Booking Pass Verification
      if (method === 'POST' && apiPath === '/api/admin/tickets/verify') {
        const body = await bodyJson();
        const code = String(body.code || '').trim().toUpperCase();
        const nowLabel = new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
        });

        const [{ data: tRow }, { data: bRow }] = await Promise.all([
          supabase.from('ticket_orders').select('*').ilike('ticket_code', code).maybeSingle(),
          supabase.from('bookings').select('*').ilike('id', code).maybeSingle(),
        ]);

        let result: Record<string, unknown>;
        if (tRow) {
          if (tRow.scanned) {
            result = {
              status: 'already_used',
              kind: 'ticket',
              message: `Ticket ${code} was already checked in (${tRow.scanned_at || 'earlier'}).`,
              ticket: mapTicketRow(tRow),
            };
          } else {
            const { data: upT } = await supabase
              .from('ticket_orders')
              .update({ scanned: true, scanned_at: nowLabel })
              .eq('id', tRow.id)
              .select('*')
              .single();
            result = {
              status: 'allowed',
              kind: 'ticket',
              message: 'Valid concert pass — Entry Allowed.',
              ticket: mapTicketRow(upT),
            };
          }
        } else if (bRow) {
          if (bRow.checked_in) {
            result = {
              status: 'already_used',
              kind: 'booking',
              message: `Event pass ${code} already checked in.`,
              booking: mapBookingRow(bRow),
            };
          } else {
            const { data: upB } = await supabase
              .from('bookings')
              .update({ checked_in: true, checked_in_at: nowLabel })
              .eq('id', bRow.id)
              .select('*')
              .single();
            result = {
              status: 'allowed',
              kind: 'booking',
              message: 'Valid event pass — Check-in Verified.',
              booking: mapBookingRow(upB),
            };
          }
        } else {
          result = {
            status: 'not_found',
            message: `No valid concert ticket or event pass found matching "${code}".`,
          };
        }

        await supabase.from('scan_logs').insert({
          id: `SCAN-${Date.now()}`,
          ticket_code: code || 'EMPTY',
          pass_kind: (result.kind as string) || null,
          status: result.status as string,
          holder_name:
            (result.ticket as { holderName?: string })?.holderName ||
            (result.booking as { customerName?: string })?.customerName ||
            null,
          concert_title:
            (result.ticket as { concertTitle?: string })?.concertTitle ||
            (result.booking as { serviceTitle?: string })?.serviceTitle ||
            null,
          seats: (result.ticket as { seatIds?: string[] })?.seatIds?.join(', ') || null,
          timestamp: nowLabel,
        });

        const [allT, allB, allLogs] = await Promise.all([
          supabase.from('ticket_orders').select('*').order('created_ts', { ascending: false }),
          supabase.from('bookings').select('*').order('created_ts', { ascending: false }),
          supabase.from('scan_logs').select('*').order('created_ts', { ascending: false }),
        ]);

        return json({
          result,
          tickets: (allT.data ?? []).map(mapTicketRow),
          bookings: (allB.data ?? []).map(mapBookingRow),
          scanLogs: (allLogs.data ?? []).map((l) => ({
            id: l.id,
            ticketCode: l.ticket_code,
            passKind: l.pass_kind || undefined,
            status: l.status,
            holderName: l.holder_name || undefined,
            concertTitle: l.concert_title || undefined,
            seats: l.seats || undefined,
            timestamp: l.timestamp,
          })),
        });
      }

      // Inquiries, Customizations, Travel Destinations CRUD
      const inqStatusMatch = apiPath.match(/^\/api\/admin\/inquiries\/([^/]+)\/status$/);
      if (method === 'PATCH' && inqStatusMatch) {
        const body = await bodyJson();
        const status = body.status === 'resolved' ? 'resolved' : 'new';
        const { data: updated } = await supabase
          .from('contact_inquiries')
          .update({ status })
          .eq('id', decodeURIComponent(inqStatusMatch[1]))
          .select('*')
          .maybeSingle();
        if (!updated) return errJson('Inquiry not found.', 404);
        return json({
          inquiry: {
            id: updated.id,
            name: updated.name,
            email: updated.email,
            phone: updated.phone || '',
            topic: updated.topic,
            message: updated.message,
            status: updated.status,
            createdAt: updated.created_at,
          },
        });
      }

      const inqDelMatch = apiPath.match(/^\/api\/admin\/inquiries\/([^/]+)$/);
      if (method === 'DELETE' && inqDelMatch) {
        const id = decodeURIComponent(inqDelMatch[1]);
        await supabase.from('contact_inquiries').delete().eq('id', id);
        return json({ deleted: true, id });
      }

      const travelCustMatch = apiPath.match(/^\/api\/admin\/travel\/customizations\/([^/]+)$/);
      if (method === 'PATCH' && travelCustMatch) {
        const body = await bodyJson();
        const { data: updated } = await supabase
          .from('travel_customizations')
          .update({
            status: body.status === 'approved' ? 'approved' : 'rejected',
            quoted_price: body.quotedPrice !== undefined ? Number(body.quotedPrice) : null,
            admin_note: body.adminNote ? String(body.adminNote) : null,
          })
          .eq('id', decodeURIComponent(travelCustMatch[1]))
          .select('*')
          .maybeSingle();
        if (!updated) return errJson('Request not found.', 404);
        return json({ request: mapTravelCustRow(updated) });
      }

      const svcCustMatch = apiPath.match(/^\/api\/admin\/services\/customizations\/([^/]+)$/);
      if (method === 'PATCH' && svcCustMatch) {
        const body = await bodyJson();
        const { data: updated } = await supabase
          .from('service_customizations')
          .update({
            status: body.status === 'approved' ? 'approved' : 'rejected',
            quoted_price: body.quotedPrice !== undefined ? Number(body.quotedPrice) : null,
            admin_note: body.adminNote ? String(body.adminNote) : null,
          })
          .eq('id', decodeURIComponent(svcCustMatch[1]))
          .select('*')
          .maybeSingle();
        if (!updated) return errJson('Request not found.', 404);
        return json({ request: mapServiceCustRow(updated) });
      }

      if (method === 'POST' && apiPath === '/api/admin/travel/destinations') {
        const body = await bodyJson();
        const name = String(body.name || '').trim();
        const duration = String(body.duration || '').trim();
        if (!name || !duration) return errJson('Name and duration required.', 400);
        const { data: allDests } = await supabase.from('travel_destinations').select('id, name, sort_order');
        if ((allDests ?? []).some((d) => d.name.toLowerCase() === name.toLowerCase())) {
          return errJson(`${name} already exists.`, 409);
        }
        const id = `dest-${slugify(name)}-${Date.now().toString().slice(-3)}`;
        const row = {
          id,
          sort_order: allDests?.length ?? 0,
          name,
          duration,
          region: String(body.region || 'South India').trim(),
          tagline: String(body.tagline || 'Curated Getaway').trim(),
          description: String(body.description || `Guided tour across ${name}.`).trim(),
          image: sanitizeImageUrl(body.image) || 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1200&q=80',
          packages: [
            { id: `${id}-economy`, name: 'Economy', subtitle: 'Value Escape', price: 8999, duration, description: 'Budget comfort package', features: ['Hotel stay', 'Sightseeing'], isPopular: false },
            { id: `${id}-standard`, name: 'Standard', subtitle: 'Signature Stay', price: 14999, duration, description: 'Boutique resort package', features: ['Resort stay', 'Private AC Cab'], isPopular: true },
            { id: `${id}-luxury`, name: 'Luxury', subtitle: 'Royal Retreat', price: 25999, duration, description: 'Five-star retreat', features: ['Luxury Suite', 'Chauffeur SUV'], isPopular: false },
          ],
          updated_at: new Date().toISOString(),
        };
        await supabase.from('travel_destinations').insert(row);
        return json({ destination: mapDestinationRow(row) }, 201);
      }

      const destItemMatch = apiPath.match(/^\/api\/admin\/travel\/destinations\/([^/]+)$/);
      if (destItemMatch) {
        const destId = decodeURIComponent(destItemMatch[1]);
        if (method === 'PATCH') {
          const body = await bodyJson();
          const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
          if (typeof body.name === 'string' && body.name.trim()) patch.name = body.name.trim();
          if (typeof body.duration === 'string' && body.duration.trim()) patch.duration = body.duration.trim();
          if (typeof body.region === 'string' && body.region.trim()) patch.region = body.region.trim();
          if (typeof body.tagline === 'string') patch.tagline = body.tagline.trim();
          if (typeof body.description === 'string') patch.description = body.description.trim();
          const img = sanitizeImageUrl(body.image);
          if (img) patch.image = img;
          const { data: updated } = await supabase
            .from('travel_destinations')
            .update(patch)
            .eq('id', destId)
            .select('*')
            .maybeSingle();
          if (!updated) return errJson('Destination not found.', 404);
          return json({ destination: mapDestinationRow(updated) });
        }
        if (method === 'DELETE') {
          await supabase.from('travel_destinations').delete().eq('id', destId);
          return json({ deleted: true, id: destId });
        }
      }

      const destPkgsMatch = apiPath.match(/^\/api\/admin\/travel\/destinations\/([^/]+)\/packages$/);
      if (method === 'POST' && destPkgsMatch) {
        const destId = decodeURIComponent(destPkgsMatch[1]);
        const body = await bodyJson();
        const name = String(body.name || '').trim();
        if (!name) return errJson('Package name required.', 400);
        const { data: cur } = await supabase.from('travel_destinations').select('*').eq('id', destId).maybeSingle();
        if (!cur) return errJson('Destination not found.', 404);
        const pkgs = Array.isArray(cur.packages) ? [...cur.packages] : [];
        pkgs.push({
          id: `${destId}-${slugify(name)}-${Date.now().toString().slice(-4)}`,
          name,
          subtitle: body.subtitle ? String(body.subtitle) : undefined,
          price: Math.max(500, Math.round(Number(body.price) || 9999)),
          duration: body.duration ? String(body.duration) : cur.duration,
          description: String(body.description || `${name} getaway package.`),
          features: Array.isArray(body.features) ? body.features : [],
          isPopular: Boolean(body.isPopular),
        });
        const { data: updated } = await supabase
          .from('travel_destinations')
          .update({ packages: pkgs, updated_at: new Date().toISOString() })
          .eq('id', destId)
          .select('*')
          .single();
        return json({ destination: mapDestinationRow(updated) }, 201);
      }

      const destPkgItemMatch = apiPath.match(
        /^\/api\/admin\/travel\/destinations\/([^/]+)\/packages\/([^/]+)$/
      );
      if (destPkgItemMatch) {
        const destId = decodeURIComponent(destPkgItemMatch[1]);
        const pkgId = decodeURIComponent(destPkgItemMatch[2]);
        const { data: cur } = await supabase.from('travel_destinations').select('*').eq('id', destId).maybeSingle();
        if (!cur) return errJson('Destination not found.', 404);
        let pkgs = Array.isArray(cur.packages) ? [...cur.packages] : [];
        if (method === 'PATCH') {
          const body = await bodyJson();
          pkgs = pkgs.map((p: Record<string, unknown>) =>
            p.id === pkgId ? { ...p, ...body } : p
          );
        } else if (method === 'DELETE') {
          pkgs = pkgs.filter((p: Record<string, unknown>) => p.id !== pkgId);
        }
        const { data: updated } = await supabase
          .from('travel_destinations')
          .update({ packages: pkgs, updated_at: new Date().toISOString() })
          .eq('id', destId)
          .select('*')
          .single();
        return json({ destination: mapDestinationRow(updated) });
      }
    }

    return errJson(`API endpoint not found: ${method} ${apiPath}`, 404);
  } catch (err) {
    console.error('Edge API error:', err);
    return errJson(err instanceof Error ? err.message : 'Internal server error.', 500);
  }
});
