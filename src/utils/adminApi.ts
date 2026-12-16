import type {
  Booking,
  BookingStatus,
  CityRecord,
  ConcertEvent,
  ContactInquiry,
  OfficeSettings,
  ScanLogEntry,
  SeatZone,
  ServiceCustomizationRequest,
  ServiceId,
  ServiceItem,
  ServicePlan,
  TicketOrder,
  TravelAccommodationTier,
  TravelCustomizationRequest,
  TravelDestination,
  TravelTransportPreference,
  UserAccount,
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

const DEFAULT_REMOTE_API_BASE = 'https://brgfghwihbrsbgxpacnf.supabase.co/functions/v1/api';
const CUSTOMER_TOKEN_KEY = 'mm_customer_token';
const ADMIN_TOKEN_KEY = 'mm_admin_token';

export function getApiBaseUrl(): string {
  const envBase = (import.meta as unknown as { env?: Record<string, string> }).env
    ?.VITE_API_BASE_URL;
  if (envBase && envBase.trim()) {
    return envBase.trim().replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    const h = window.location.hostname;
    if (h === 'localhost' || h === '127.0.0.1') {
      return '';
    }
  }
  return DEFAULT_REMOTE_API_BASE;
}

function getStoredToken(storage: 'local' | 'session', key: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return (storage === 'local' ? window.localStorage : window.sessionStorage).getItem(key);
  } catch {
    return null;
  }
}

function setStoredToken(storage: 'local' | 'session', key: string, token: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    const store = storage === 'local' ? window.localStorage : window.sessionStorage;
    if (token) {
      store.setItem(key, token);
    } else {
      store.removeItem(key);
    }
  } catch {
    // Ignore storage errors in restricted browsing contexts
  }
}

async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const base = getApiBaseUrl();
  const url = `${base}${path}`;
  const headers = new Headers(init.headers || {});
  const customerToken = getStoredToken('local', CUSTOMER_TOKEN_KEY);
  const adminToken = getStoredToken('session', ADMIN_TOKEN_KEY);
  if (customerToken && !headers.has('X-Customer-Token')) {
    headers.set('X-Customer-Token', customerToken);
  }
  if (adminToken && !headers.has('X-Admin-Token')) {
    headers.set('X-Admin-Token', adminToken);
  }
  const res = await fetch(url, {
    ...init,
    headers,
    credentials: base ? 'omit' : 'include',
  });
  if (res.status === 401 && path.startsWith('/api/admin') && !path.startsWith('/api/admin/login')) {
    setStoredToken('session', ADMIN_TOKEN_KEY, null);
  }
  return res;
}

export interface StorefrontPayload {
  services: ServiceItem[];
  destinations: TravelDestination[];
  cities?: CityRecord[];
  concerts: ConcertEvent[];
  bookings: Booking[];
  tickets: TicketOrder[];
  officeSettings?: OfficeSettings;
  stats?: {
    activeBookingsCount: number;
    bookedSeatsCount: number;
  };
}

export interface AdminDashboardPayload extends StorefrontPayload {
  cities: CityRecord[];
  customizations: TravelCustomizationRequest[];
  serviceCustomizations: ServiceCustomizationRequest[];
  inquiries: ContactInquiry[];
  scanLogs: ScanLogEntry[];
  officeSettings: OfficeSettings;
}

export interface EmailNotificationResult {
  sent: boolean;
  provider: string;
  recipient: string;
  subject: string;
  kind: string;
  messageId?: string;
  error?: string;
  sentAt: string;
}

export interface CustomerSessionPayload {
  authenticated: boolean;
  user: UserAccount | null;
  emailNotification?: EmailNotificationResult;
}

export interface CustomerOrdersPayload {
  bookings: Booking[];
  tickets: TicketOrder[];
  customizations: TravelCustomizationRequest[];
  serviceCustomizations: ServiceCustomizationRequest[];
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
  const res = await apiFetch('/api/storefront', {
    cache: 'no-store',
  });
  return parseJsonResponse<StorefrontPayload>(res);
}

export async function fetchCustomerSession(): Promise<CustomerSessionPayload> {
  const res = await apiFetch('/api/auth/session', {
    cache: 'no-store',
  });
  return parseJsonResponse<CustomerSessionPayload>(res);
}

export async function signupCustomer(input: {
  name: string;
  email: string;
  phone?: string;
  password: string;
}): Promise<CustomerSessionPayload> {
  const res = await apiFetch('/api/auth/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const payload = await parseJsonResponse<CustomerSessionPayload & { token?: string }>(res);
  if (payload.token) {
    setStoredToken('local', CUSTOMER_TOKEN_KEY, payload.token);
  }
  return payload;
}

export async function loginCustomer(input: {
  email: string;
  password: string;
}): Promise<CustomerSessionPayload> {
  const res = await apiFetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const payload = await parseJsonResponse<CustomerSessionPayload & { token?: string }>(res);
  if (payload.token) {
    setStoredToken('local', CUSTOMER_TOKEN_KEY, payload.token);
  }
  return payload;
}

export async function logoutCustomer(): Promise<void> {
  setStoredToken('local', CUSTOMER_TOKEN_KEY, null);
  await apiFetch('/api/auth/logout', {
    method: 'POST',
  }).catch(() => {});
}

export async function fetchCustomerOrders(): Promise<CustomerOrdersPayload> {
  const res = await apiFetch('/api/customer/orders', {
    cache: 'no-store',
  });
  return parseJsonResponse<CustomerOrdersPayload>(res);
}

export async function createCustomerBooking(
  booking: Booking
): Promise<{ booking: Booking; emailNotification?: EmailNotificationResult }> {
  const res = await apiFetch('/api/bookings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(booking),
  });
  return parseJsonResponse<{ booking: Booking; emailNotification?: EmailNotificationResult }>(res);
}

export async function cancelCustomerBooking(bookingId: string): Promise<{ booking: Booking }> {
  const res = await apiFetch(`/api/bookings/${encodeURIComponent(bookingId)}/cancel`, {
    method: 'POST',
  });
  return parseJsonResponse<{ booking: Booking }>(res);
}

export async function purchaseConcertTickets(
  order: TicketOrder
): Promise<{
  order: TicketOrder;
  concert: ConcertEvent;
  emailNotification?: EmailNotificationResult;
}> {
  const res = await apiFetch('/api/tickets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(order),
  });
  return parseJsonResponse<{
    order: TicketOrder;
    concert: ConcertEvent;
    emailNotification?: EmailNotificationResult;
  }>(res);
}

export async function createContactInquiry(input: {
  name: string;
  email: string;
  phone: string;
  topic: string;
  message: string;
}): Promise<{ inquiry: ContactInquiry }> {
  const res = await apiFetch('/api/inquiries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonResponse<{ inquiry: ContactInquiry }>(res);
}

export async function createTravelCustomization(input: {
  destinationId: string;
  packageId: string;
  travellers: number;
  accommodation: TravelAccommodationTier;
  transportation: TravelTransportPreference;
  additionalSightseeing: string;
  preferredDate: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  notes?: string;
}): Promise<{ request: TravelCustomizationRequest; emailNotification?: EmailNotificationResult }> {
  const res = await apiFetch('/api/travel/customizations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonResponse<{
    request: TravelCustomizationRequest;
    emailNotification?: EmailNotificationResult;
  }>(res);
}

export async function createServiceCustomization(input: {
  serviceId: ServiceId;
  planId: string;
  eventDate: string;
  location: string;
  expectedGuests: number;
  eventType?: string;
  coverageDuration?: string;
  requestedArtistOrDirector?: string;
  selectedAddonIds?: string[];
  customNotes?: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
}): Promise<{ request: ServiceCustomizationRequest; emailNotification?: EmailNotificationResult }> {
  const res = await apiFetch('/api/services/customizations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonResponse<{
    request: ServiceCustomizationRequest;
    emailNotification?: EmailNotificationResult;
  }>(res);
}

export async function fetchAdminSession(): Promise<AdminSessionPayload> {
  const res = await apiFetch('/api/admin/session', {
    cache: 'no-store',
  });
  return parseJsonResponse<AdminSessionPayload>(res);
}

export async function loginAdmin(
  username: string,
  password: string
): Promise<AdminSessionPayload> {
  const res = await apiFetch('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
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
      'Unable to reach EventNest authentication service. Please try again.'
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
  if (typeof data.token === 'string' && data.token) {
    setStoredToken('session', ADMIN_TOKEN_KEY, data.token);
  }
  return data as unknown as AdminSessionPayload;
}

export async function logoutAdmin(): Promise<void> {
  setStoredToken('session', ADMIN_TOKEN_KEY, null);
  await apiFetch('/api/admin/logout', {
    method: 'POST',
  }).catch(() => {});
}

export async function fetchAdminDashboard(): Promise<AdminDashboardPayload> {
  const res = await apiFetch('/api/admin/dashboard', {
    cache: 'no-store',
  });
  return parseJsonResponse<AdminDashboardPayload>(res);
}

export async function updateAdminBookingStatus(
  bookingId: string,
  status: BookingStatus
): Promise<{ booking: Booking }> {
  const res = await apiFetch(`/api/admin/bookings/${encodeURIComponent(bookingId)}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ status }),
  });
  return parseJsonResponse<{ booking: Booking }>(res);
}

export async function deleteAdminBooking(bookingId: string): Promise<{ deleted: boolean; id: string }> {
  const res = await apiFetch(`/api/admin/bookings/${encodeURIComponent(bookingId)}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseJsonResponse<{ deleted: boolean; id: string }>(res);
}

export async function deleteAdminTicket(
  ticketId: string
): Promise<{ deleted: boolean; id: string; concert?: ConcertEvent }> {
  const res = await apiFetch(`/api/admin/tickets/${encodeURIComponent(ticketId)}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseJsonResponse<{ deleted: boolean; id: string; concert?: ConcertEvent }>(res);
}

export async function createAdminServicePlan(
  serviceId: ServiceId,
  plan: {
    name: string;
    subtitle?: string;
    price: number;
    description: string;
    features?: string[];
    isPopular?: boolean;
  }
): Promise<{ service: ServiceItem }> {
  const res = await apiFetch(`/api/admin/services/${encodeURIComponent(serviceId)}/plans`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(plan),
  });
  return parseJsonResponse<{ service: ServiceItem }>(res);
}

export async function updateAdminServicePlan(
  serviceId: ServiceId,
  plan: ServicePlan
): Promise<{ service: ServiceItem }> {
  const res = await apiFetch(
    `/api/admin/services/${encodeURIComponent(serviceId)}/plans/${encodeURIComponent(plan.id)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        name: plan.name,
        subtitle: plan.subtitle,
        price: plan.price,
        description: plan.description,
        features: plan.features,
        isPopular: plan.isPopular,
      }),
    }
  );
  return parseJsonResponse<{ service: ServiceItem }>(res);
}

export async function createAdminServiceAddon(
  serviceId: ServiceId,
  addon: {
    name: string;
    description?: string;
    price?: number | null;
    unitLabel?: string;
    requiresQuote?: boolean;
    available?: boolean;
  }
): Promise<{ service: ServiceItem }> {
  const res = await apiFetch(`/api/admin/services/${encodeURIComponent(serviceId)}/addons`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(addon),
  });
  return parseJsonResponse<{ service: ServiceItem }>(res);
}

export async function updateAdminServiceAddon(
  serviceId: ServiceId,
  addonId: string,
  updates: {
    name?: string;
    description?: string;
    price?: number | null;
    unitLabel?: string;
    requiresQuote?: boolean;
    available?: boolean;
  }
): Promise<{ service: ServiceItem }> {
  const res = await apiFetch(
    `/api/admin/services/${encodeURIComponent(serviceId)}/addons/${encodeURIComponent(addonId)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(updates),
    }
  );
  return parseJsonResponse<{ service: ServiceItem }>(res);
}

export async function deleteAdminServiceAddon(
  serviceId: ServiceId,
  addonId: string
): Promise<{ service: ServiceItem }> {
  const res = await apiFetch(
    `/api/admin/services/${encodeURIComponent(serviceId)}/addons/${encodeURIComponent(addonId)}`,
    {
      method: 'DELETE',
      credentials: 'include',
    }
  );
  return parseJsonResponse<{ service: ServiceItem }>(res);
}

export async function updateAdminServiceAvailability(
  serviceId: ServiceId,
  updates: { availabilityStatus?: string; availabilityNote?: string; disclaimer?: string }
): Promise<{ service: ServiceItem }> {
  const res = await apiFetch(`/api/admin/services/${encodeURIComponent(serviceId)}/availability`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(updates),
  });
  return parseJsonResponse<{ service: ServiceItem }>(res);
}

export async function reviewAdminServiceCustomization(
  id: string,
  status: 'approved' | 'rejected',
  quotedPrice?: number,
  adminNote?: string
): Promise<{ request: ServiceCustomizationRequest }> {
  const res = await apiFetch(`/api/admin/services/customizations/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ status, quotedPrice, adminNote }),
  });
  return parseJsonResponse<{ request: ServiceCustomizationRequest }>(res);
}

export async function deleteAdminServicePlan(
  serviceId: ServiceId,
  planId: string
): Promise<{ service: ServiceItem }> {
  const res = await apiFetch(
    `/api/admin/services/${encodeURIComponent(serviceId)}/plans/${encodeURIComponent(planId)}`,
    {
      method: 'DELETE',
      credentials: 'include',
    }
  );
  return parseJsonResponse<{ service: ServiceItem }>(res);
}

export async function updateAdminConcertPrices(
  concertId: string,
  tierPrices: Record<SeatZone, number>
): Promise<{ concert: ConcertEvent }> {
  const res = await apiFetch(`/api/admin/concerts/${encodeURIComponent(concertId)}/prices`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ tierPrices }),
  });
  return parseJsonResponse<{ concert: ConcertEvent }>(res);
}

export async function updateAdminConcert(
  concertId: string,
  updates: {
    title?: string;
    artist?: string;
    date?: string;
    time?: string;
    city?: string;
    venue?: string;
    description?: string;
    genre?: string;
    image?: string;
    isFeatured?: boolean;
  }
): Promise<{ concert: ConcertEvent }> {
  const res = await apiFetch(`/api/admin/concerts/${encodeURIComponent(concertId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(updates),
  });
  return parseJsonResponse<{ concert: ConcertEvent }>(res);
}

export async function deleteAdminConcert(concertId: string): Promise<{ deleted: boolean; id: string }> {
  const res = await apiFetch(`/api/admin/concerts/${encodeURIComponent(concertId)}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseJsonResponse<{ deleted: boolean; id: string }>(res);
}

export async function createAdminConcert(concert: {
  title: string;
  artist: string;
  date: string;
  time?: string;
  city: string;
  venue: string;
  genre?: string;
  description?: string;
  image?: string;
  isFeatured?: boolean;
  tierPrices?: Record<SeatZone, number>;
}): Promise<{ concert: ConcertEvent }> {
  const res = await apiFetch('/api/admin/concerts', {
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
  bookings?: Booking[];
  scanLogs: ScanLogEntry[];
}> {
  const res = await apiFetch('/api/admin/tickets/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ code }),
  });
  return parseJsonResponse<{
    result: ScanVerificationResult;
    tickets: TicketOrder[];
    bookings?: Booking[];
    scanLogs: ScanLogEntry[];
  }>(res);
}

export async function updateAdminOfficeSettings(
  updates: Partial<OfficeSettings>
): Promise<{ officeSettings: OfficeSettings }> {
  const res = await apiFetch('/api/admin/office', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(updates),
  });
  return parseJsonResponse<{ officeSettings: OfficeSettings }>(res);
}

export async function updateAdminInquiryStatus(
  id: string,
  status: 'new' | 'resolved'
): Promise<{ inquiry: ContactInquiry }> {
  const res = await apiFetch(`/api/admin/inquiries/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ status }),
  });
  return parseJsonResponse<{ inquiry: ContactInquiry }>(res);
}

export async function deleteAdminInquiry(id: string): Promise<{ deleted: boolean; id: string }> {
  const res = await apiFetch(`/api/admin/inquiries/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseJsonResponse<{ deleted: boolean; id: string }>(res);
}

export async function uploadAdminMediaImage(dataUrl: string): Promise<{ imageUrl: string }> {
  const res = await apiFetch('/api/admin/upload-image', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ dataUrl }),
  });
  return parseJsonResponse<{ imageUrl: string }>(res);
}

export async function updateAdminServiceDetails(
  serviceId: ServiceId,
  updates: { title?: string; tagline?: string; description?: string; image?: string }
): Promise<{ service: ServiceItem }> {
  const res = await apiFetch(`/api/admin/services/${encodeURIComponent(serviceId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(updates),
  });
  return parseJsonResponse<{ service: ServiceItem }>(res);
}

export async function addAdminServiceImage(
  serviceId: ServiceId,
  imageUrl: string,
  makeCover = false
): Promise<{ service: ServiceItem }> {
  const res = await apiFetch(`/api/admin/services/${encodeURIComponent(serviceId)}/images`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ imageUrl, makeCover }),
  });
  return parseJsonResponse<{ service: ServiceItem }>(res);
}

export async function replaceAdminServiceImage(
  serviceId: ServiceId,
  payload: { oldUrl?: string; newUrl?: string; setAsCover?: boolean }
): Promise<{ service: ServiceItem }> {
  const res = await apiFetch(`/api/admin/services/${encodeURIComponent(serviceId)}/images`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(payload),
  });
  return parseJsonResponse<{ service: ServiceItem }>(res);
}

export async function deleteAdminServiceImage(
  serviceId: ServiceId,
  imageUrl: string
): Promise<{ service: ServiceItem }> {
  const res = await apiFetch(`/api/admin/services/${encodeURIComponent(serviceId)}/images`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ imageUrl }),
  });
  return parseJsonResponse<{ service: ServiceItem }>(res);
}

export async function createAdminCity(input: {
  name: string;
  state?: string;
}): Promise<{ city: CityRecord }> {
  const res = await apiFetch('/api/admin/cities', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(input),
  });
  return parseJsonResponse<{ city: CityRecord }>(res);
}

export async function updateAdminCity(
  cityId: string,
  updates: { name?: string; state?: string }
): Promise<{ city: CityRecord }> {
  const res = await apiFetch(`/api/admin/cities/${encodeURIComponent(cityId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(updates),
  });
  return parseJsonResponse<{ city: CityRecord }>(res);
}

export async function deleteAdminCity(cityId: string): Promise<{ deleted: boolean; id: string }> {
  const res = await apiFetch(`/api/admin/cities/${encodeURIComponent(cityId)}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseJsonResponse<{ deleted: boolean; id: string }>(res);
}

export async function createAdminCityVenue(
  cityId: string,
  input: { name: string; type?: string; address?: string }
): Promise<{ city: CityRecord }> {
  const res = await apiFetch(`/api/admin/cities/${encodeURIComponent(cityId)}/venues`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(input),
  });
  return parseJsonResponse<{ city: CityRecord }>(res);
}

export async function updateAdminCityVenue(
  cityId: string,
  venueId: string,
  updates: { name?: string; type?: string; address?: string }
): Promise<{ city: CityRecord }> {
  const res = await apiFetch(
    `/api/admin/cities/${encodeURIComponent(cityId)}/venues/${encodeURIComponent(venueId)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(updates),
    }
  );
  return parseJsonResponse<{ city: CityRecord }>(res);
}

export async function deleteAdminCityVenue(
  cityId: string,
  venueId: string
): Promise<{ city: CityRecord }> {
  const res = await apiFetch(
    `/api/admin/cities/${encodeURIComponent(cityId)}/venues/${encodeURIComponent(venueId)}`,
    {
      method: 'DELETE',
      credentials: 'include',
    }
  );
  return parseJsonResponse<{ city: CityRecord }>(res);
}

export async function uploadTravelDestinationImage(dataUrl: string): Promise<{ imageUrl: string }> {
  const res = await apiFetch('/api/admin/travel/upload-image', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ dataUrl }),
  });
  return parseJsonResponse<{ imageUrl: string }>(res);
}

export async function createAdminDestination(input: {
  name: string;
  duration: string;
  region?: string;
  tagline?: string;
  description?: string;
  image?: string;
}): Promise<{ destination: TravelDestination }> {
  const res = await apiFetch('/api/admin/travel/destinations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(input),
  });
  return parseJsonResponse<{ destination: TravelDestination }>(res);
}

export async function updateAdminDestination(
  id: string,
  updates: {
    name?: string;
    duration?: string;
    region?: string;
    tagline?: string;
    description?: string;
    image?: string;
  }
): Promise<{ destination: TravelDestination }> {
  const res = await apiFetch(`/api/admin/travel/destinations/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(updates),
  });
  return parseJsonResponse<{ destination: TravelDestination }>(res);
}

export async function deleteAdminDestination(id: string): Promise<{ deleted: boolean; id: string }> {
  const res = await apiFetch(`/api/admin/travel/destinations/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  return parseJsonResponse<{ deleted: boolean; id: string }>(res);
}

export async function createAdminDestinationPackage(
  destinationId: string,
  pkg: {
    name: string;
    subtitle?: string;
    price: number;
    duration?: string;
    description: string;
    features?: string[];
    isPopular?: boolean;
  }
): Promise<{ destination: TravelDestination }> {
  const res = await apiFetch(
    `/api/admin/travel/destinations/${encodeURIComponent(destinationId)}/packages`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(pkg),
    }
  );
  return parseJsonResponse<{ destination: TravelDestination }>(res);
}

export async function updateAdminDestinationPackage(
  destinationId: string,
  packageId: string,
  updates: {
    name?: string;
    subtitle?: string;
    price?: number;
    duration?: string;
    description?: string;
    features?: string[];
    isPopular?: boolean;
  }
): Promise<{ destination: TravelDestination }> {
  const res = await apiFetch(
    `/api/admin/travel/destinations/${encodeURIComponent(destinationId)}/packages/${encodeURIComponent(packageId)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(updates),
    }
  );
  return parseJsonResponse<{ destination: TravelDestination }>(res);
}

export async function deleteAdminDestinationPackage(
  destinationId: string,
  packageId: string
): Promise<{ destination: TravelDestination }> {
  const res = await apiFetch(
    `/api/admin/travel/destinations/${encodeURIComponent(destinationId)}/packages/${encodeURIComponent(packageId)}`,
    {
      method: 'DELETE',
      credentials: 'include',
    }
  );
  return parseJsonResponse<{ destination: TravelDestination }>(res);
}

export async function reviewAdminTravelCustomization(
  id: string,
  status: 'approved' | 'rejected',
  quotedPrice?: number,
  adminNote?: string
): Promise<{ request: TravelCustomizationRequest }> {
  const res = await apiFetch(`/api/admin/travel/customizations/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ status, quotedPrice, adminNote }),
  });
  return parseJsonResponse<{ request: TravelCustomizationRequest }>(res);
}

export interface AdminEmailSettingsPayload {
  configured: boolean;
  provider: string;
  emailFrom: string;
  hasResendKey: boolean;
  hasBrevoKey?: boolean;
  hasGmailSmtp: boolean;
}

export async function fetchAdminEmailSettings(): Promise<AdminEmailSettingsPayload> {
  const res = await apiFetch('/api/admin/email-settings', { cache: 'no-store' });
  return parseJsonResponse<AdminEmailSettingsPayload>(res);
}

export async function saveAdminEmailSettings(input: {
  resendApiKey?: string;
  brevoApiKey?: string;
  gmailUser?: string;
  gmailAppPassword?: string;
  emailFrom?: string;
}): Promise<{ configured: boolean; provider: string; emailFrom: string }> {
  const res = await apiFetch('/api/admin/email-settings', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return parseJsonResponse<{ configured: boolean; provider: string; emailFrom: string }>(res);
}

export async function fetchAdminEmailLogs(): Promise<{
  configured: boolean;
  provider?: string;
  emailFrom?: string;
  logs: EmailNotificationResult[];
}> {
  const res = await apiFetch('/api/admin/email-logs', { cache: 'no-store' });
  return parseJsonResponse<{
    configured: boolean;
    provider?: string;
    emailFrom?: string;
    logs: EmailNotificationResult[];
  }>(res);
}

export async function sendAdminTestEmail(
  recipientEmail: string
): Promise<{ emailNotification: EmailNotificationResult }> {
  const res = await apiFetch('/api/admin/email-test', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ recipientEmail }),
  });
  return parseJsonResponse<{ emailNotification: EmailNotificationResult }>(res);
}
