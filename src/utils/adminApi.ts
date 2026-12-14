import type {
  Booking,
  BookingStatus,
  ConcertEvent,
  ScanLogEntry,
  SeatZone,
  ServiceId,
  ServiceItem,
  ServicePlan,
  TicketOrder,
} from '../types';
import type { ScanVerificationResult } from './bookingLogic';

export class AdminUnauthorizedError extends Error {
  constructor(message = 'Session expired. Please log in again.') {
    super(message);
    this.name = 'AdminUnauthorizedError';
  }
}

export class BackendUnavailableError extends Error {
  constructor(message = 'Backend server is not connected on this hosting environment.') {
    super(message);
    this.name = 'BackendUnavailableError';
  }
}

export interface StorefrontPayload {
  services: ServiceItem[];
  concerts: ConcertEvent[];
  bookings: Booking[];
  tickets: TicketOrder[];
}

export interface AdminDashboardPayload extends StorefrontPayload {
  scanLogs: ScanLogEntry[];
}

export interface AdminSessionPayload {
  authenticated: boolean;
  username?: string;
}

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const rawText = await res.text();
  let data: Record<string, unknown> | null = null;
  try {
    data = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : null;
  } catch {
    data = null;
  }

  if (res.status === 401) {
    throw new AdminUnauthorizedError(
      typeof data?.error === 'string' ? data.error : 'Authentication required.'
    );
  }
  if (!data || typeof data !== 'object') {
    throw new BackendUnavailableError();
  }
  if (!res.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : 'Request failed.');
  }
  return data as T;
}

export async function fetchStorefront(): Promise<StorefrontPayload> {
  const res = await fetch('/api/storefront', {
    credentials: 'include',
    cache: 'no-store',
  });
  return parseJsonResponse<StorefrontPayload>(res);
}

export async function createCustomerBooking(booking: Booking): Promise<{ booking: Booking }> {
  const res = await fetch('/api/bookings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(booking),
  });
  return parseJsonResponse<{ booking: Booking }>(res);
}

export async function cancelCustomerBooking(bookingId: string): Promise<{ booking: Booking }> {
  const res = await fetch(`/api/bookings/${encodeURIComponent(bookingId)}/cancel`, {
    method: 'POST',
    credentials: 'include',
  });
  return parseJsonResponse<{ booking: Booking }>(res);
}

export async function purchaseConcertTickets(
  order: TicketOrder
): Promise<{ order: TicketOrder; concert: ConcertEvent }> {
  const res = await fetch('/api/tickets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(order),
  });
  return parseJsonResponse<{ order: TicketOrder; concert: ConcertEvent }>(res);
}

export async function fetchAdminSession(): Promise<AdminSessionPayload> {
  const res = await fetch('/api/admin/session', {
    credentials: 'include',
    cache: 'no-store',
  });
  return parseJsonResponse<AdminSessionPayload>(res);
}

export async function loginAdmin(
  username: string,
  password: string
): Promise<AdminSessionPayload> {
  const res = await fetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ username, password }),
  });
  const rawText = await res.text();
  let data: Record<string, unknown> | null = null;
  try {
    data = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : null;
  } catch {
    data = null;
  }
  if (!data || typeof data !== 'object') {
    throw new BackendUnavailableError(
      'Admin login requires the backend server (not available on static-only hosting).'
    );
  }
  if (!res.ok) {
    throw new Error(
      typeof data.error === 'string' ? data.error : 'Invalid username or password.'
    );
  }
  if (data.authenticated !== true) {
    throw new Error('Authentication failed.');
  }
  return data as unknown as AdminSessionPayload;
}

export async function logoutAdmin(): Promise<void> {
  await fetch('/api/admin/logout', {
    method: 'POST',
    credentials: 'include',
  });
}

export async function fetchAdminDashboard(): Promise<AdminDashboardPayload> {
  const res = await fetch('/api/admin/dashboard', {
    credentials: 'include',
    cache: 'no-store',
  });
  return parseJsonResponse<AdminDashboardPayload>(res);
}

export async function updateAdminBookingStatus(
  bookingId: string,
  status: BookingStatus
): Promise<{ booking: Booking }> {
  const res = await fetch(`/api/admin/bookings/${encodeURIComponent(bookingId)}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ status }),
  });
  return parseJsonResponse<{ booking: Booking }>(res);
}

export async function updateAdminServicePlan(
  serviceId: ServiceId,
  plan: ServicePlan
): Promise<{ service: ServiceItem }> {
  const res = await fetch(
    `/api/admin/services/${encodeURIComponent(serviceId)}/plans/${encodeURIComponent(plan.id)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        price: plan.price,
        description: plan.description,
        isPopular: plan.isPopular,
      }),
    }
  );
  return parseJsonResponse<{ service: ServiceItem }>(res);
}

export async function updateAdminConcertPrices(
  concertId: string,
  tierPrices: Record<SeatZone, number>
): Promise<{ concert: ConcertEvent }> {
  const res = await fetch(`/api/admin/concerts/${encodeURIComponent(concertId)}/prices`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ tierPrices }),
  });
  return parseJsonResponse<{ concert: ConcertEvent }>(res);
}

export async function createAdminConcert(concert: {
  title: string;
  artist: string;
  date: string;
  city: string;
  venue: string;
}): Promise<{ concert: ConcertEvent }> {
  const res = await fetch('/api/admin/concerts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(concert),
  });
  return parseJsonResponse<{ concert: ConcertEvent }>(res);
}

export async function verifyAdminTicket(code: string): Promise<{
  result: ScanVerificationResult;
  tickets: TicketOrder[];
  scanLogs: ScanLogEntry[];
}> {
  const res = await fetch('/api/admin/tickets/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ code }),
  });
  return parseJsonResponse<{
    result: ScanVerificationResult;
    tickets: TicketOrder[];
    scanLogs: ScanLogEntry[];
  }>(res);
}
