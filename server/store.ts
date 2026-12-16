import fs from 'node:fs';
import path from 'node:path';
import {
  generateConcertSeats,
  IMAGES,
  INITIAL_SERVICES,
} from '../src/data/mockData.ts';
import type {
  Booking,
  BookingStatus,
  CityRecord,
  CityVenue,
  ConcertEvent,
  ContactInquiry,
  OfficeSettings,
  ScanLogEntry,
  SeatZone,
  ServiceAddon,
  ServiceCustomizationRequest,
  ServiceId,
  ServiceItem,
  ServicePlan,
  TicketOrder,
  TravelAccommodationTier,
  TravelCustomizationRequest,
  TravelDestination,
  TravelPackage,
  TravelTransportPreference,
  UserAccount,
} from '../src/types.ts';
import { isStrictTenDigitPhone } from '../src/utils/phone.ts';
import {
  calculateServiceCustomizationEstimate,
  calculateTravelCustomizationEstimate,
  verifyPassScan,
  type ScanVerificationResult,
} from '../src/utils/bookingLogic.ts';
import { DEFAULT_OFFICE_SETTINGS } from '../src/utils/contactInfo.ts';
import { INITIAL_TRAVEL_DESTINATIONS } from './travelSeed.ts';
import { INITIAL_CITIES } from './citySeed.ts';
import { hashPassword, verifyPassword } from './auth.ts';
import type { StoreSnapshot, StoredUserRecord, SupabaseBackendBridge } from './supabaseDb.ts';

function cloneData<T>(value: T): T {
  return structuredClone(value);
}

export interface NewConcertInput {
  title: string;
  artist: string;
  genre?: string;
  date?: string;
  time?: string;
  city?: string;
  venue: string;
  image?: string;
  description?: string;
  isFeatured?: boolean;
  tierPrices?: Record<SeatZone, number>;
}

export interface UpdateConcertInput {
  title?: string;
  artist?: string;
  genre?: string;
  date?: string;
  time?: string;
  city?: string;
  venue?: string;
  image?: string;
  description?: string;
  isFeatured?: boolean;
}

export interface NewServicePlanInput {
  name: string;
  subtitle?: string;
  price: number;
  unitLabel?: string;
  isPopular?: boolean;
  description: string;
  features?: string[];
}

export interface NewInquiryInput {
  name: string;
  email: string;
  phone?: string;
  topic: string;
  message: string;
}

export interface NewDestinationInput {
  name: string;
  duration: string;
  region?: string;
  tagline?: string;
  description?: string;
  image?: string;
}

export interface NewTravelPackageInput {
  name: string;
  subtitle?: string;
  price: number;
  duration?: string;
  isPopular?: boolean;
  description: string;
  features?: string[];
}

export interface NewTravelCustomizationInput {
  userId?: string;
  destinationId: string;
  packageId: string;
  travellers: number;
  accommodation: TravelAccommodationTier;
  transportation: TravelTransportPreference;
  additionalSightseeing?: string;
  preferredDate: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  notes?: string;
}

export interface NewServiceAddonInput {
  name: string;
  description?: string;
  price?: number | null;
  unitLabel?: string;
  requiresQuote?: boolean;
  available?: boolean;
}

export interface NewServiceCustomizationInput {
  userId?: string;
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
}

const CURRENT_CATALOG_VERSION = 2;

interface PersistedDatabase {
  catalogVersion?: number;
  services: ServiceItem[];
  destinations: TravelDestination[];
  cities?: CityRecord[];
  users?: StoredUserRecord[];
  customizations: TravelCustomizationRequest[];
  serviceCustomizations?: ServiceCustomizationRequest[];
  concerts: ConcertEvent[];
  bookings: Booking[];
  tickets: TicketOrder[];
  inquiries: ContactInquiry[];
  scanLogs: ScanLogEntry[];
  officeSettings?: OfficeSettings;
}

function deduplicatePlans(plans: ServicePlan[]): ServicePlan[] {
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const unique: ServicePlan[] = [];
  for (const plan of plans) {
    const normId = (plan.id || '').trim().toLowerCase();
    const normName = (plan.name || '').trim().toLowerCase();
    if (!normId || !normName || seenIds.has(normId) || seenNames.has(normName)) {
      continue;
    }
    seenIds.add(normId);
    seenNames.add(normName);
    unique.push(plan);
  }
  return unique;
}

function deduplicateDestinations(list: TravelDestination[]): TravelDestination[] {
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const unique: TravelDestination[] = [];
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

export class EventNestStore {
  private services: ServiceItem[];
  private destinations: TravelDestination[];
  private cities: CityRecord[];
  private users: StoredUserRecord[];
  private customizations: TravelCustomizationRequest[];
  private serviceCustomizations: ServiceCustomizationRequest[];
  private concerts: ConcertEvent[];
  private bookings: Booking[];
  private tickets: TicketOrder[];
  private inquiries: ContactInquiry[];
  private scanLogs: ScanLogEntry[];
  private officeSettings: OfficeSettings;
  private catalogVersion: number;
  private readonly dbPath: string | null;
  private readonly supabase: SupabaseBackendBridge | null;
  private supabaseConnected = false;
  private supabaseError: string | null = null;

  constructor(options: { dbPath?: string | null; supabase?: SupabaseBackendBridge | null } = {}) {
    this.dbPath = options.dbPath === undefined ? null : options.dbPath;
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

  private loadFromDisk(): void {
    if (!this.dbPath) return;
    try {
      if (!fs.existsSync(this.dbPath)) {
        this.persistToDisk();
        return;
      }
      const raw = fs.readFileSync(this.dbPath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedDatabase>;
      const diskVersion = typeof parsed.catalogVersion === 'number' ? parsed.catalogVersion : 1;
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
      if (parsed.officeSettings && typeof parsed.officeSettings === 'object') {
        this.officeSettings = {
          ...DEFAULT_OFFICE_SETTINGS,
          ...parsed.officeSettings,
          latitude: Number.isFinite(Number(parsed.officeSettings.latitude))
            ? Number(parsed.officeSettings.latitude)
            : DEFAULT_OFFICE_SETTINGS.latitude,
          longitude: Number.isFinite(Number(parsed.officeSettings.longitude))
            ? Number(parsed.officeSettings.longitude)
            : DEFAULT_OFFICE_SETTINGS.longitude,
        };
      }

      if (diskVersion >= CURRENT_CATALOG_VERSION && Array.isArray(parsed.services) && parsed.services.length > 0) {
        this.services = parsed.services.map((svc) => {
          const imgs = Array.isArray(svc.images) && svc.images.length > 0 ? svc.images : [svc.image];
          return {
            ...svc,
            image: svc.image || imgs[0] || '',
            images: imgs.filter(Boolean),
            plans: deduplicatePlans(Array.isArray(svc.plans) ? svc.plans : []),
          };
        });
        this.catalogVersion = diskVersion;
      } else {
        // Upgrade outdated pre-v2 sample services cleanly while preserving custom travel destinations/bookings
        const existingTravel = Array.isArray(parsed.services)
          ? parsed.services.find((s) => s.id === 'travel')
          : undefined;
        this.services = cloneData(INITIAL_SERVICES).map((svc) =>
          svc.id === 'travel' && existingTravel ? { ...svc, ...existingTravel } : svc
        );
        this.catalogVersion = CURRENT_CATALOG_VERSION;
        this.persistToDisk();
      }
    } catch {
      this.persistToDisk();
    }
  }

  private buildSnapshot(): StoreSnapshot {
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
      officeSettings: cloneData(this.officeSettings),
    };
  }

  getDatabaseStatus(): {
    mode: 'supabase-full' | 'supabase-read-only' | 'local-only';
    connected: boolean;
    canWrite: boolean;
    supabaseUrl: string | null;
    lastError: string | null;
  } {
    return {
      mode: this.supabase?.mode ?? 'local-only',
      connected: this.supabaseConnected,
      canWrite: Boolean(this.supabase?.canWrite),
      supabaseUrl: this.supabase?.url ?? null,
      lastError: this.supabaseError,
    };
  }

  async initFromSupabase(): Promise<void> {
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
            image: svc.image || imgs[0] || '',
            images: imgs.filter(Boolean),
            plans: deduplicatePlans(Array.isArray(svc.plans) ? svc.plans : []),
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
      this.supabaseError = err instanceof Error ? err.message : 'Unable to connect to Supabase.';
      console.error('Supabase initial sync warning:', this.supabaseError);
    }
  }

  private writeDiskOnly(): void {
    if (!this.dbPath) return;
    try {
      fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
      const payload: PersistedDatabase = {
        catalogVersion: this.catalogVersion,
        ...this.buildSnapshot(),
      };
      fs.writeFileSync(this.dbPath, JSON.stringify(payload, null, 2), 'utf8');
    } catch {
      // Ignore write failures in read-only test contexts
    }
  }

  private persistToDisk(): void {
    this.writeDiskOnly();
    if (this.supabase?.canWrite) {
      void this.supabase
        .persistSnapshot(this.buildSnapshot())
        .then(() => {
          this.supabaseConnected = true;
          this.supabaseError = null;
        })
        .catch((err) => {
          this.supabaseError = err instanceof Error ? err.message : 'Supabase write sync failed.';
          console.error('Supabase background sync error:', this.supabaseError);
        });
    }
  }

  private syncTravelServiceSummary(): void {
    const allPrices = this.destinations.flatMap((d) => d.packages.map((p) => p.price));
    const minPrice = allPrices.length > 0 ? Math.min(...allPrices) : 0;
    this.services = this.services.map((svc) =>
      svc.id === 'travel'
        ? {
            ...svc,
            plans: [],
            startingPrice: minPrice,
            image: this.destinations[0]?.image || IMAGES.travel,
          }
        : svc
    );
  }

  getPublicStorefront(): {
    services: ServiceItem[];
    destinations: TravelDestination[];
    cities: CityRecord[];
    concerts: ConcertEvent[];
    bookings: Booking[];
    tickets: TicketOrder[];
    officeSettings: OfficeSettings;
    stats: { activeBookingsCount: number; bookedSeatsCount: number };
  } {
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
        activeBookingsCount: this.bookings.filter((b) => b.status !== 'cancelled').length,
        bookedSeatsCount: this.tickets.reduce((sum, t) => sum + t.seatIds.length, 0),
      },
    };
  }

  getAdminDashboard(): {
    services: ServiceItem[];
    destinations: TravelDestination[];
    cities: CityRecord[];
    customizations: TravelCustomizationRequest[];
    serviceCustomizations: ServiceCustomizationRequest[];
    concerts: ConcertEvent[];
    bookings: Booking[];
    tickets: TicketOrder[];
    inquiries: ContactInquiry[];
    scanLogs: ScanLogEntry[];
    officeSettings: OfficeSettings;
  } {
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
      officeSettings: cloneData(this.officeSettings),
    };
  }

  // --- Customer Auth & Strictly Scoped User Orders ---
  registerCustomer(input: {
    name: string;
    email: string;
    phone?: string;
    password: string;
  }): { ok: true; user: UserAccount } | { ok: false; error: string; statusCode: number } {
    const cleanName = input.name?.trim() || '';
    const cleanEmail = input.email?.trim().toLowerCase() || '';
    const cleanPhone = input.phone?.trim() || '';
    const password = input.password || '';

    if (cleanName.length < 2) {
      return { ok: false, error: 'Please enter your full name.', statusCode: 400 };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { ok: false, error: 'Please enter a valid email address.', statusCode: 400 };
    }
    if (cleanPhone && !isStrictTenDigitPhone(cleanPhone)) {
      return { ok: false, error: 'Phone number must be strictly 10 digits.', statusCode: 400 };
    }
    if (password.length < 6) {
      return { ok: false, error: 'Password must be at least 6 characters.', statusCode: 400 };
    }
    if (this.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
      return {
        ok: false,
        error: 'An account with this email already exists. Please sign in instead.',
        statusCode: 409,
      };
    }

    const userRecord: StoredUserRecord = {
      id: `USR-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5)}`,
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
    };
    this.users = [userRecord, ...this.users];
    this.persistToDisk();

    const { passwordHash: _omitted, ...publicUser } = userRecord;
    return { ok: true, user: cloneData(publicUser) };
  }

  authenticateCustomer(input: {
    email: string;
    password: string;
  }): { ok: true; user: UserAccount } | { ok: false; error: string; statusCode: number } {
    const cleanEmail = input.email?.trim().toLowerCase() || '';
    const password = input.password || '';
    if (!cleanEmail || !password) {
      return { ok: false, error: 'Email and password are required.', statusCode: 400 };
    }

    const found = this.users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (!found || !verifyPassword(password, found.passwordHash)) {
      return { ok: false, error: 'Invalid email or password.', statusCode: 401 };
    }

    const { passwordHash: _omitted, ...publicUser } = found;
    return { ok: true, user: cloneData(publicUser) };
  }

  findCustomerById(userId: string): UserAccount | null {
    const found = this.users.find((u) => u.id === userId);
    if (!found) return null;
    const { passwordHash: _omitted, ...publicUser } = found;
    return cloneData(publicUser);
  }

  getCustomerOrders(
    userId: string,
    email: string
  ): {
    bookings: Booking[];
    tickets: TicketOrder[];
    customizations: TravelCustomizationRequest[];
    serviceCustomizations: ServiceCustomizationRequest[];
  } {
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
      ),
    };
  }

  // --- Cities & Venue Suggestions Management ---
  getCities(): CityRecord[] {
    return cloneData(this.cities);
  }

  addCity(input: {
    name: string;
    state?: string;
  }): { ok: true; city: CityRecord } | { ok: false; error: string; statusCode: number } {
    const name = input.name?.trim() || '';
    if (name.length < 2) {
      return { ok: false, error: 'City name must be at least 2 characters.', statusCode: 400 };
    }
    if (this.cities.some((c) => c.name.trim().toLowerCase() === name.toLowerCase())) {
      return { ok: false, error: `City "${name}" already exists.`, statusCode: 409 };
    }
    const created: CityRecord = {
      id: `city-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}-${Date.now().toString().slice(-3)}`,
      name,
      state: input.state?.trim() || 'India',
      venues: [],
    };
    this.cities = [...this.cities, created];
    this.persistToDisk();
    return { ok: true, city: cloneData(created) };
  }

  updateCity(
    cityId: string,
    updates: { name?: string; state?: string }
  ): { ok: true; city: CityRecord } | { ok: false; error: string; statusCode: number } {
    const city = this.cities.find((c) => c.id === cityId);
    if (!city) return { ok: false, error: 'City not found.', statusCode: 404 };
    if (typeof updates.name === 'string' && updates.name.trim()) {
      const nextName = updates.name.trim();
      if (
        this.cities.some(
          (c) => c.id !== cityId && c.name.trim().toLowerCase() === nextName.toLowerCase()
        )
      ) {
        return { ok: false, error: `City "${nextName}" already exists.`, statusCode: 409 };
      }
      city.name = nextName;
    }
    if (typeof updates.state === 'string') {
      city.state = updates.state.trim() || city.state;
    }
    this.persistToDisk();
    return { ok: true, city: cloneData(city) };
  }

  deleteCity(cityId: string): boolean {
    const prev = this.cities.length;
    this.cities = this.cities.filter((c) => c.id !== cityId);
    if (this.cities.length < prev) {
      this.persistToDisk();
      return true;
    }
    return false;
  }

  addVenueToCity(
    cityId: string,
    input: { name: string; type?: string; address?: string }
  ): { ok: true; city: CityRecord } | { ok: false; error: string; statusCode: number } {
    const city = this.cities.find((c) => c.id === cityId);
    if (!city) return { ok: false, error: 'City not found.', statusCode: 404 };
    const name = input.name?.trim() || '';
    if (name.length < 2) {
      return { ok: false, error: 'Venue name is required.', statusCode: 400 };
    }
    if (city.venues.some((v) => v.name.trim().toLowerCase() === name.toLowerCase())) {
      return { ok: false, error: `Venue "${name}" already exists in ${city.name}.`, statusCode: 409 };
    }
    const venue: CityVenue = {
      id: `ven-${Date.now().toString().slice(-6)}`,
      name,
      type: input.type?.trim() || 'Event Venue',
      address: input.address?.trim() || city.name,
    };
    city.venues = [...city.venues, venue];
    this.persistToDisk();
    return { ok: true, city: cloneData(city) };
  }

  updateVenueInCity(
    cityId: string,
    venueId: string,
    updates: { name?: string; type?: string; address?: string }
  ): { ok: true; city: CityRecord } | { ok: false; error: string; statusCode: number } {
    const city = this.cities.find((c) => c.id === cityId);
    if (!city) return { ok: false, error: 'City not found.', statusCode: 404 };
    if (!city.venues.some((v) => v.id === venueId)) {
      return { ok: false, error: 'Venue not found.', statusCode: 404 };
    }
    city.venues = city.venues.map((v) =>
      v.id === venueId
        ? {
            ...v,
            name: typeof updates.name === 'string' && updates.name.trim() ? updates.name.trim() : v.name,
            type: typeof updates.type === 'string' && updates.type.trim() ? updates.type.trim() : v.type,
            address: typeof updates.address === 'string' ? updates.address.trim() || undefined : v.address,
          }
        : v
    );
    this.persistToDisk();
    return { ok: true, city: cloneData(city) };
  }

  deleteVenueFromCity(cityId: string, venueId: string): CityRecord | null {
    const city = this.cities.find((c) => c.id === cityId);
    if (!city) return null;
    const prev = city.venues.length;
    city.venues = city.venues.filter((v) => v.id !== venueId);
    if (city.venues.length === prev) return null;
    this.persistToDisk();
    return cloneData(city);
  }

  getOfficeSettings(): OfficeSettings {
    return cloneData(this.officeSettings);
  }

  updateOfficeSettings(input: Partial<OfficeSettings>): OfficeSettings {
    const nextLat = Number(input.latitude);
    const nextLng = Number(input.longitude);
    this.officeSettings = {
      officeName:
        typeof input.officeName === 'string' && input.officeName.trim()
          ? input.officeName.trim()
          : this.officeSettings.officeName,
      address:
        typeof input.address === 'string' && input.address.trim()
          ? input.address.trim()
          : this.officeSettings.address,
      latitude:
        Number.isFinite(nextLat) && nextLat >= -90 && nextLat <= 90
          ? Number(nextLat.toFixed(6))
          : this.officeSettings.latitude,
      longitude:
        Number.isFinite(nextLng) && nextLng >= -180 && nextLng <= 180
          ? Number(nextLng.toFixed(6))
          : this.officeSettings.longitude,
      phone:
        typeof input.phone === 'string' && input.phone.trim()
          ? input.phone.trim()
          : this.officeSettings.phone,
      email:
        typeof input.email === 'string' && input.email.trim()
          ? input.email.trim()
          : this.officeSettings.email,
      hours:
        typeof input.hours === 'string' && input.hours.trim()
          ? input.hours.trim()
          : this.officeSettings.hours,
      updatedAt: new Date().toISOString(),
    };
    this.persistToDisk();
    return cloneData(this.officeSettings);
  }

  // --- Travel Destinations & Packages CRUD ---
  getDestinations(): TravelDestination[] {
    return cloneData(this.destinations);
  }

  addDestination(
    input: NewDestinationInput
  ): { ok: true; destination: TravelDestination } | { ok: false; error: string; statusCode: number } {
    const name = input?.name?.trim();
    const duration = input?.duration?.trim();
    if (!name || !duration) {
      return { ok: false, error: 'Destination name and duration are required.', statusCode: 400 };
    }

    const exists = this.destinations.some(
      (d) => d.name.trim().toLowerCase() === name.toLowerCase()
    );
    if (exists) {
      return {
        ok: false,
        error: `Destination "${name}" already exists. Duplicate destinations are not allowed.`,
        statusCode: 409,
      };
    }

    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const id = `dest-${slug || Date.now()}`;
    const image = input.image?.trim() || IMAGES.travel;

    const destination: TravelDestination = {
      id,
      name,
      duration,
      region: input.region?.trim() || 'South India',
      tagline: input.tagline?.trim() || `Curated ${name} getaway (${duration})`,
      description:
        input.description?.trim() ||
        `Explore ${name} across ${duration} with curated stays, transfers, and sightseeing.`,
      image,
      packages: [
        {
          id: `${slug}-economy`,
          name: 'Economy',
          subtitle: `${name} Essential · ${duration}`,
          price: 5500,
          duration,
          description: `Comfortable budget stay in ${name} with daily breakfast and guided local sightseeing.`,
          features: ['Curated budget stay', 'Daily breakfast', 'Local sightseeing tour'],
        },
        {
          id: `${slug}-standard`,
          name: 'Standard',
          subtitle: `${name} Boutique · ${duration}`,
          price: 10500,
          duration,
          isPopular: true,
          description: `Boutique resort stay in ${name} with breakfast, dinner, and private AC transfers.`,
          features: ['Boutique resort stay', 'Breakfast & dinner', 'Private AC sedan transfers'],
        },
        {
          id: `${slug}-luxury`,
          name: 'Luxury',
          subtitle: `${name} Royal Retreat · ${duration}`,
          price: 19500,
          duration,
          description: `Five-star luxury retreat in ${name} with gourmet dining and chauffeured SUV.`,
          features: ['5-star luxury resort', 'All-inclusive gourmet meals', 'Chauffeured luxury SUV'],
        },
      ],
    };

    this.destinations = [...this.destinations, destination];
    this.syncTravelServiceSummary();
    this.persistToDisk();
    return { ok: true, destination: cloneData(destination) };
  }

  updateDestination(
    destinationId: string,
    updates: Partial<NewDestinationInput>
  ): { ok: true; destination: TravelDestination } | { ok: false; error: string; statusCode: number } {
    const dest = this.destinations.find((d) => d.id === destinationId);
    if (!dest) {
      return { ok: false, error: 'Destination not found.', statusCode: 404 };
    }

    if (typeof updates.name === 'string' && updates.name.trim()) {
      const nextName = updates.name.trim();
      const duplicate = this.destinations.some(
        (d) => d.id !== destinationId && d.name.trim().toLowerCase() === nextName.toLowerCase()
      );
      if (duplicate) {
        return {
          ok: false,
          error: `Another destination named "${nextName}" already exists.`,
          statusCode: 409,
        };
      }
      dest.name = nextName;
    }
    if (typeof updates.duration === 'string' && updates.duration.trim()) {
      dest.duration = updates.duration.trim();
    }
    if (typeof updates.region === 'string' && updates.region.trim()) {
      dest.region = updates.region.trim();
    }
    if (typeof updates.tagline === 'string' && updates.tagline.trim()) {
      dest.tagline = updates.tagline.trim();
    }
    if (typeof updates.description === 'string' && updates.description.trim()) {
      dest.description = updates.description.trim();
    }
    if (typeof updates.image === 'string' && updates.image.trim()) {
      dest.image = updates.image.trim();
    }

    this.syncTravelServiceSummary();
    this.persistToDisk();
    return { ok: true, destination: cloneData(dest) };
  }

  deleteDestination(destinationId: string): boolean {
    const prevLen = this.destinations.length;
    this.destinations = this.destinations.filter((d) => d.id !== destinationId);
    if (this.destinations.length < prevLen) {
      this.syncTravelServiceSummary();
      this.persistToDisk();
      return true;
    }
    return false;
  }

  addDestinationPackage(
    destinationId: string,
    input: NewTravelPackageInput
  ): TravelDestination | null {
    const dest = this.destinations.find((d) => d.id === destinationId);
    if (!dest || !input.name?.trim()) return null;

    const newPkg: TravelPackage = {
      id: `${destinationId.replace(/^dest-/, '')}-${Date.now().toString().slice(-5)}`,
      name: input.name.trim(),
      subtitle: input.subtitle?.trim() || `${dest.name} · ${input.duration?.trim() || dest.duration}`,
      price: Math.max(500, Math.round(Number(input.price) || 5000)),
      duration: input.duration?.trim() || dest.duration,
      isPopular: Boolean(input.isPopular),
      description: input.description?.trim() || `${input.name.trim()} package for ${dest.name}.`,
      features:
        Array.isArray(input.features) && input.features.length > 0
          ? input.features.map((f) => f.trim()).filter(Boolean)
          : ['Curated stay & breakfast', 'Local sightseeing transfers'],
    };

    if (newPkg.isPopular) {
      dest.packages = dest.packages.map((p) => ({ ...p, isPopular: false }));
    }
    dest.packages = [...dest.packages, newPkg];
    this.syncTravelServiceSummary();
    this.persistToDisk();
    return cloneData(dest);
  }

  updateDestinationPackage(
    destinationId: string,
    packageId: string,
    updates: Partial<NewTravelPackageInput>
  ): TravelDestination | null {
    const dest = this.destinations.find((d) => d.id === destinationId);
    if (!dest) return null;
    if (!dest.packages.some((p) => p.id === packageId)) return null;

    dest.packages = dest.packages.map((pkg) => {
      if (pkg.id === packageId) {
        return {
          ...pkg,
          name:
            typeof updates.name === 'string' && updates.name.trim()
              ? updates.name.trim()
              : pkg.name,
          subtitle:
            typeof updates.subtitle === 'string' && updates.subtitle.trim()
              ? updates.subtitle.trim()
              : pkg.subtitle,
          price:
            typeof updates.price === 'number' && Number.isFinite(updates.price)
              ? Math.max(500, Math.round(updates.price))
              : pkg.price,
          duration:
            typeof updates.duration === 'string' && updates.duration.trim()
              ? updates.duration.trim()
              : pkg.duration,
          description:
            typeof updates.description === 'string' && updates.description.trim()
              ? updates.description.trim()
              : pkg.description,
          isPopular:
            typeof updates.isPopular === 'boolean' ? updates.isPopular : pkg.isPopular,
          features:
            Array.isArray(updates.features) && updates.features.length > 0
              ? updates.features.map((f) => f.trim()).filter(Boolean)
              : pkg.features,
        };
      }
      return updates.isPopular ? { ...pkg, isPopular: false } : pkg;
    });

    this.syncTravelServiceSummary();
    this.persistToDisk();
    return cloneData(dest);
  }

  deleteDestinationPackage(destinationId: string, packageId: string): TravelDestination | null {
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
  addTravelCustomization(
    input: NewTravelCustomizationInput
  ):
    | { ok: true; request: TravelCustomizationRequest }
    | { ok: false; error: string; statusCode: number } {
    if (
      !input?.destinationId ||
      !input?.packageId ||
      !input?.preferredDate?.trim() ||
      !input?.customerName?.trim() ||
      !input?.customerEmail?.trim() ||
      !input?.customerPhone?.trim()
    ) {
      return {
        ok: false,
        error: 'Destination, package, travel date, and customer contact details are required.',
        statusCode: 400,
      };
    }
    if (!isStrictTenDigitPhone(input.customerPhone)) {
      return {
        ok: false,
        error: 'Mobile number must be strictly 10 digits.',
        statusCode: 400,
      };
    }

    const dest = this.destinations.find((d) => d.id === input.destinationId);
    if (!dest) {
      return { ok: false, error: 'Selected travel destination not found.', statusCode: 404 };
    }
    const pkg = dest.packages.find((p) => p.id === input.packageId);
    if (!pkg) {
      return { ok: false, error: 'Selected travel package not found.', statusCode: 404 };
    }

    const travellers = Math.max(1, Math.floor(Number(input.travellers) || 1));
    const estimate = calculateTravelCustomizationEstimate({
      basePackagePrice: pkg.price,
      packageName: pkg.name,
      travellers,
      accommodation: input.accommodation,
      transportation: input.transportation,
      additionalSightseeing: input.additionalSightseeing ?? '',
    });

    const request: TravelCustomizationRequest = {
      id: `TRV-Q-${Date.now().toString().slice(-5)}`,
      userId: input.userId || undefined,
      destinationId: dest.id,
      destinationName: dest.name,
      packageId: pkg.id,
      packageName: pkg.name,
      basePackagePrice: pkg.price,
      travellers,
      accommodation: input.accommodation,
      transportation: input.transportation,
      additionalSightseeing: (input.additionalSightseeing ?? '').trim(),
      preferredDate: input.preferredDate.trim(),
      customerName: input.customerName.trim(),
      customerEmail: input.customerEmail.trim(),
      customerPhone: input.customerPhone.trim(),
      notes: input.notes?.trim() || undefined,
      estimatedPrice: estimate.estimatedPrice,
      requiresAdminApproval: estimate.requiresAdminApproval,
      status: 'pending_quote',
      createdAt: new Date().toISOString().slice(0, 10),
    };

    this.customizations = [request, ...this.customizations];
    this.persistToDisk();
    return { ok: true, request: cloneData(request) };
  }

  reviewTravelCustomization(
    id: string,
    status: 'approved' | 'rejected',
    quotedPrice?: number,
    adminNote?: string
  ): TravelCustomizationRequest | null {
    const req = this.customizations.find((c) => c.id === id);
    if (!req) return null;

    req.status = status;
    if (typeof quotedPrice === 'number' && Number.isFinite(quotedPrice) && quotedPrice > 0) {
      req.quotedPrice = Math.round(quotedPrice);
    } else if (status === 'approved' && req.estimatedPrice) {
      req.quotedPrice = req.estimatedPrice;
    }
    if (typeof adminNote === 'string') {
      req.adminNote = adminNote.trim() || undefined;
    }

    this.persistToDisk();
    return cloneData(req);
  }

  // --- Bookings (supports both non-travel services & travel destination packages) ---
  addBooking(input: Booking): { ok: true; booking: Booking } | { ok: false; error: string } {
    if (!input || !input.serviceId || !input.planId || !input.customerName?.trim()) {
      return { ok: false, error: 'Invalid booking payload.' };
    }
    if (!isStrictTenDigitPhone(input.customerPhone || '')) {
      return { ok: false, error: 'Mobile number must be strictly 10 digits (10 digits only).' };
    }

    const service = this.services.find((s) => s.id === input.serviceId);
    if (!service) {
      return { ok: false, error: 'Selected service does not exist.' };
    }

    let planName = input.planName;
    let unitPrice = 0;

    if (service.id === 'travel') {
      const destPkg = this.destinations
        .flatMap((d) => d.packages.map((p) => ({ dest: d, pkg: p })))
        .find((entry) => entry.pkg.id === input.planId);
      if (!destPkg) {
        return { ok: false, error: 'Selected travel destination package does not exist.' };
      }
      unitPrice = destPkg.pkg.price;
      planName = input.planName || `${destPkg.dest.name} · ${destPkg.pkg.name}`;
    } else {
      const plan = service.plans.find((p) => p.id === input.planId);
      if (!plan) {
        return { ok: false, error: 'Selected service plan does not exist.' };
      }
      unitPrice = plan.price;
      planName = input.planName || plan.name;
    }

    const guestCount = Math.max(1, Math.floor(Number(input.guestCount) || 1));
    const baseTotal = service.isPerPerson ? unitPrice * guestCount : unitPrice;

    const requestedAddonIds = Array.isArray(input.selectedAddonIds)
      ? Array.from(new Set(input.selectedAddonIds.map((id) => String(id).trim()).filter(Boolean)))
      : [];
    const availableAddons = service.additionalServices ?? [];
    const matchedAddons: { id: string; name: string; price: number }[] = [];
    for (const addonId of requestedAddonIds) {
      const foundAddon = availableAddons.find((a) => a.id === addonId);
      if (
        foundAddon &&
        !foundAddon.requiresQuote &&
        typeof foundAddon.price === 'number' &&
        Number.isFinite(foundAddon.price)
      ) {
        matchedAddons.push({
          id: foundAddon.id,
          name: foundAddon.name,
          price: Math.max(0, Math.round(foundAddon.price)),
        });
      }
    }
    const additionalCharges = matchedAddons.reduce((sum, item) => sum + item.price, 0);
    const totalAmount = baseTotal + additionalCharges;
    const advanceAmount = Math.round(totalAmount * 0.3);

    const booking: Booking = {
      id: input.id || `MMB-${new Date().getFullYear()}-${Math.floor(4200 + Math.random() * 5700)}`,
      userId: input.userId || undefined,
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
      notes: input.notes?.trim() || undefined,
      selectedAddons: matchedAddons.length > 0 ? matchedAddons : undefined,
      additionalCharges: additionalCharges > 0 ? additionalCharges : undefined,
      eventType: typeof input.eventType === 'string' && input.eventType.trim() ? input.eventType.trim() : undefined,
      coverageDuration:
        typeof input.coverageDuration === 'string' && input.coverageDuration.trim()
          ? input.coverageDuration.trim()
          : undefined,
      totalAmount,
      advanceAmount,
      status: 'pending',
      createdAt: input.createdAt || new Date().toISOString().slice(0, 10),
    };

    this.bookings = [booking, ...this.bookings];
    this.persistToDisk();
    return { ok: true, booking: cloneData(booking) };
  }

  cancelCustomerBooking(
    bookingId: string,
    owner?: { userId: string; email: string }
  ): { ok: true; booking: Booking } | { ok: false; error: string; statusCode: number } {
    const target = this.bookings.find((b) => b.id === bookingId);
    if (!target) {
      return { ok: false, error: 'Booking not found.', statusCode: 404 };
    }
    if (owner) {
      const ownsRecord =
        target.userId === owner.userId ||
        target.customerEmail.trim().toLowerCase() === owner.email.trim().toLowerCase();
      if (!ownsRecord) {
        return {
          ok: false,
          error: 'You are not authorized to cancel another user’s booking.',
          statusCode: 403,
        };
      }
    }
    if (target.status !== 'pending') {
      return {
        ok: false,
        error: 'Only pending bookings can be cancelled by customer.',
        statusCode: 400,
      };
    }
    target.status = 'cancelled';
    this.persistToDisk();
    return { ok: true, booking: cloneData(target) };
  }

  updateBookingStatus(bookingId: string, status: BookingStatus): Booking | null {
    const target = this.bookings.find((b) => b.id === bookingId);
    if (!target) return null;
    target.status = status;
    this.persistToDisk();
    return cloneData(target);
  }

  deleteBooking(bookingId: string): boolean {
    const prevLen = this.bookings.length;
    this.bookings = this.bookings.filter((b) => b.id !== bookingId);
    if (this.bookings.length < prevLen) {
      this.persistToDisk();
      return true;
    }
    return false;
  }

  addTicketOrder(
    input: TicketOrder
  ):
    | { ok: true; order: TicketOrder; concert: ConcertEvent }
    | { ok: false; error: string; statusCode: number } {
    if (!input || !input.concertId || !Array.isArray(input.seatIds) || input.seatIds.length === 0) {
      return { ok: false, error: 'Invalid ticket order payload.', statusCode: 400 };
    }

    const concert = this.concerts.find((c) => c.id === input.concertId);
    if (!concert) {
      return { ok: false, error: 'Concert not found.', statusCode: 404 };
    }

    const seatMap = new Map(concert.seats.map((s) => [s.id, s]));
    const requested = Array.from(new Set(input.seatIds));
    let subtotal = 0;
    const zones = new Set<SeatZone>();

    for (const seatId of requested) {
      const seat = seatMap.get(seatId);
      if (!seat) {
        return { ok: false, error: `Seat ${seatId} does not exist.`, statusCode: 400 };
      }
      if (seat.status === 'booked') {
        return { ok: false, error: `Seat ${seatId} is already booked.`, statusCode: 409 };
      }
      subtotal += seat.price;
      zones.add(seat.zone);
    }

    const convenienceFee = Math.round(subtotal * 0.05);
    const totalPaid = subtotal + convenienceFee;

    const bookedSet = new Set(requested);
    concert.seats = concert.seats.map((s) =>
      bookedSet.has(s.id) ? { ...s, status: 'booked' } : s
    );

    const order: TicketOrder = {
      id: input.id || `TKT-${Date.now().toString().slice(-4)}`,
      userId: input.userId || undefined,
      ticketCode:
        input.ticketCode ||
        `MMT-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 8999)}`,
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
      paymentMethod: input.paymentMethod === 'card' ? 'card' : 'upi',
      totalPaid,
      purchasedAt: input.purchasedAt || new Date().toISOString().slice(0, 10),
      scanned: false,
    };

    this.tickets = [order, ...this.tickets];
    this.persistToDisk();
    return { ok: true, order: cloneData(order), concert: cloneData(concert) };
  }

  deleteTicketOrder(
    ticketId: string
  ): { deleted: boolean; concert?: ConcertEvent } {
    const target = this.tickets.find((t) => t.id === ticketId);
    if (!target) return { deleted: false };

    let updatedConcert: ConcertEvent | undefined;
    const concert = this.concerts.find((c) => c.id === target.concertId);
    if (concert && Array.isArray(target.seatIds) && target.seatIds.length > 0) {
      const releaseSet = new Set(target.seatIds);
      concert.seats = concert.seats.map((s) =>
        releaseSet.has(s.id) ? { ...s, status: 'available' } : s
      );
      updatedConcert = cloneData(concert);
    }

    this.tickets = this.tickets.filter((t) => t.id !== ticketId);
    this.persistToDisk();
    return { deleted: true, concert: updatedConcert };
  }

  addServicePlan(serviceId: ServiceId, input: NewServicePlanInput): ServiceItem | null {
    const svc = this.services.find((s) => s.id === serviceId);
    if (!svc || !input.name?.trim()) return null;

    const cleanName = input.name.trim();
    const duplicate = svc.plans.some(
      (p) => p.name.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) return null;

    const newPlan: ServicePlan = {
      id: `${serviceId.slice(0, 3)}-${Date.now().toString().slice(-5)}`,
      name: cleanName,
      subtitle: input.subtitle?.trim() || undefined,
      price: Math.max(500, Math.round(Number(input.price) || 5000)),
      unitLabel: input.unitLabel?.trim() || (svc.isPerPerson ? 'per person' : 'per event'),
      isPopular: Boolean(input.isPopular),
      description: input.description?.trim() || `${cleanName} event package.`,
      features:
        Array.isArray(input.features) && input.features.length > 0
          ? input.features.map((f) => String(f).trim()).filter(Boolean)
          : ['Dedicated event coordinator', 'Transparent INR pricing'],
    };

    if (newPkgOrPlanIsPopular(newPlan)) {
      svc.plans = svc.plans.map((p) => ({ ...p, isPopular: false }));
    }
    svc.plans = [...svc.plans, newPlan];
    svc.startingPrice = Math.min(...svc.plans.map((p) => p.price));
    this.persistToDisk();
    return cloneData(svc);
  }

  updateServicePlan(
    serviceId: ServiceId,
    planId: string,
    updates: Partial<
      Pick<ServicePlan, 'name' | 'subtitle' | 'price' | 'description' | 'features' | 'isPopular'>
    >
  ): ServiceItem | null {
    const svc = this.services.find((s) => s.id === serviceId);
    if (!svc) return null;

    const exists = svc.plans.some((p) => p.id === planId);
    if (!exists) return null;

    svc.plans = svc.plans.map((p) => {
      if (p.id === planId) {
        const sanitizedFeatures = Array.isArray(updates.features)
          ? updates.features.map((f) => String(f).trim()).filter(Boolean)
          : p.features;
        return {
          ...p,
          name:
            typeof updates.name === 'string' && updates.name.trim()
              ? updates.name.trim()
              : p.name,
          subtitle:
            typeof updates.subtitle === 'string'
              ? updates.subtitle.trim() || undefined
              : p.subtitle,
          price:
            typeof updates.price === 'number' && Number.isFinite(updates.price)
              ? Math.max(500, Math.round(updates.price))
              : p.price,
          description:
            typeof updates.description === 'string' && updates.description.trim()
              ? updates.description.trim()
              : p.description,
          features: sanitizedFeatures.length > 0 ? sanitizedFeatures : p.features,
          isPopular:
            typeof updates.isPopular === 'boolean' ? updates.isPopular : p.isPopular,
        };
      }
      return updates.isPopular ? { ...p, isPopular: false } : p;
    });

    svc.startingPrice = Math.min(...svc.plans.map((p) => p.price));
    this.persistToDisk();
    return cloneData(svc);
  }

  deleteServicePlan(serviceId: ServiceId, planId: string): ServiceItem | null {
    const svc = this.services.find((s) => s.id === serviceId);
    if (!svc) return null;
    const prevLen = svc.plans.length;
    svc.plans = svc.plans.filter((p) => p.id !== planId);
    if (svc.plans.length === prevLen) return null;

    svc.startingPrice =
      svc.plans.length > 0 ? Math.min(...svc.plans.map((p) => p.price)) : 0;
    this.persistToDisk();
    return cloneData(svc);
  }

  // --- Service Details & Multi-Image Management (ALL Services) ---
  updateServiceDetails(
    serviceId: ServiceId,
    updates: {
      title?: string;
      shortTitle?: string;
      tagline?: string;
      description?: string;
      longDescription?: string;
    }
  ): ServiceItem | null {
    const svc = this.services.find((s) => s.id === serviceId);
    if (!svc) return null;
    if (typeof updates.title === 'string' && updates.title.trim()) svc.title = updates.title.trim();
    if (typeof updates.shortTitle === 'string' && updates.shortTitle.trim()) {
      svc.shortTitle = updates.shortTitle.trim();
    }
    if (typeof updates.tagline === 'string' && updates.tagline.trim()) {
      svc.tagline = updates.tagline.trim();
    }
    if (typeof updates.description === 'string' && updates.description.trim()) {
      svc.description = updates.description.trim();
    }
    if (typeof updates.longDescription === 'string' && updates.longDescription.trim()) {
      svc.longDescription = updates.longDescription.trim();
    }
    this.persistToDisk();
    return cloneData(svc);
  }

  addServiceImage(serviceId: ServiceId, imageUrl: string, makeCover = false): ServiceItem | null {
    const cleanUrl = imageUrl?.trim();
    const svc = this.services.find((s) => s.id === serviceId);
    if (!svc || !cleanUrl) return null;

    const current = Array.isArray(svc.images) && svc.images.length > 0 ? svc.images : [svc.image].filter(Boolean);
    const deduped = current.includes(cleanUrl)
      ? current
      : makeCover
      ? [cleanUrl, ...current]
      : [...current, cleanUrl];
    svc.images = deduped;
    if (makeCover || !svc.image) {
      svc.image = cleanUrl;
    }
    this.persistToDisk();
    return cloneData(svc);
  }

  replaceServiceImage(
    serviceId: ServiceId,
    input: { oldUrl?: string; newUrl?: string; setAsCover?: boolean }
  ): ServiceItem | null {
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
      svc.images = current.map((u) => (u === oldUrl ? newUrl : u));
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

  deleteServiceImage(serviceId: ServiceId, imageUrl: string): ServiceItem | null {
    const svc = this.services.find((s) => s.id === serviceId);
    const cleanUrl = imageUrl?.trim();
    if (!svc || !cleanUrl) return null;
    const current = Array.isArray(svc.images) && svc.images.length > 0 ? svc.images : [svc.image].filter(Boolean);
    const next = current.filter((u) => u !== cleanUrl);
    if (next.length === current.length) return null;

    svc.images = next;
    if (svc.image === cleanUrl) {
      svc.image = next[0] || '';
    }
    this.persistToDisk();
    return cloneData(svc);
  }

  addServiceAddon(serviceId: ServiceId, input: NewServiceAddonInput): ServiceItem | null {
    const svc = this.services.find((s) => s.id === serviceId);
    if (!svc || !input.name?.trim()) return null;
    const requiresQuote = Boolean(input.requiresQuote) || input.price === null || input.price === undefined;
    const addon: ServiceAddon = {
      id: `${serviceId.slice(0, 3)}-addon-${Date.now().toString().slice(-5)}`,
      name: input.name.trim(),
      description: input.description?.trim() || undefined,
      price: requiresQuote ? null : Math.max(500, Math.round(Number(input.price) || 0)),
      unitLabel: input.unitLabel?.trim() || (requiresQuote ? 'custom quote' : 'per event'),
      requiresQuote,
      available: input.available !== false,
    };
    svc.additionalServices = [...(svc.additionalServices ?? []), addon];
    this.persistToDisk();
    return cloneData(svc);
  }

  updateServiceAddon(
    serviceId: ServiceId,
    addonId: string,
    updates: Partial<NewServiceAddonInput>
  ): ServiceItem | null {
    const svc = this.services.find((s) => s.id === serviceId);
    if (!svc) return null;
    const addons = svc.additionalServices ?? [];
    if (!addons.some((a) => a.id === addonId)) return null;
    svc.additionalServices = addons.map((addon) => {
      if (addon.id !== addonId) return addon;
      const nextRequiresQuote =
        typeof updates.requiresQuote === 'boolean' ? updates.requiresQuote : Boolean(addon.requiresQuote);
      return {
        ...addon,
        name:
          typeof updates.name === 'string' && updates.name.trim()
            ? updates.name.trim()
            : addon.name,
        description:
          typeof updates.description === 'string'
            ? updates.description.trim() || undefined
            : addon.description,
        price: nextRequiresQuote
          ? null
          : typeof updates.price === 'number' && Number.isFinite(updates.price)
          ? Math.max(500, Math.round(updates.price))
          : addon.price,
        unitLabel:
          typeof updates.unitLabel === 'string' && updates.unitLabel.trim()
            ? updates.unitLabel.trim()
            : addon.unitLabel,
        requiresQuote: nextRequiresQuote,
        available: typeof updates.available === 'boolean' ? updates.available : addon.available,
      };
    });
    this.persistToDisk();
    return cloneData(svc);
  }

  deleteServiceAddon(serviceId: ServiceId, addonId: string): ServiceItem | null {
    const svc = this.services.find((s) => s.id === serviceId);
    if (!svc) return null;
    const prev = svc.additionalServices ?? [];
    const next = prev.filter((a) => a.id !== addonId);
    if (next.length === prev.length) return null;
    svc.additionalServices = next;
    this.persistToDisk();
    return cloneData(svc);
  }

  updateServiceAvailability(
    serviceId: ServiceId,
    updates: { availabilityStatus?: string; availabilityNote?: string; disclaimer?: string }
  ): ServiceItem | null {
    const svc = this.services.find((s) => s.id === serviceId);
    if (!svc) return null;
    if (typeof updates.availabilityStatus === 'string') {
      svc.availabilityStatus = updates.availabilityStatus.trim() || undefined;
    }
    if (typeof updates.availabilityNote === 'string') {
      svc.availabilityNote = updates.availabilityNote.trim() || undefined;
    }
    if (typeof updates.disclaimer === 'string') {
      svc.disclaimer = updates.disclaimer.trim() || undefined;
    }
    this.persistToDisk();
    return cloneData(svc);
  }

  addServiceCustomization(
    input: NewServiceCustomizationInput
  ):
    | { ok: true; request: ServiceCustomizationRequest }
    | { ok: false; error: string; statusCode: number } {
    if (
      !input?.serviceId ||
      !input.planId ||
      !input.customerName?.trim() ||
      !input.customerEmail?.trim() ||
      !input.location?.trim() ||
      !input.eventDate?.trim()
    ) {
      return {
        ok: false,
        error: 'Service, plan, event date, location, customer name and email are required.',
        statusCode: 400,
      };
    }
    if (input.customerPhone?.trim() && !isStrictTenDigitPhone(input.customerPhone)) {
      return {
        ok: false,
        error: 'Phone number must be strictly 10 digits (10 digits only).',
        statusCode: 400,
      };
    }

    const service = this.services.find((s) => s.id === input.serviceId);
    if (!service) {
      return { ok: false, error: 'Selected service does not exist.', statusCode: 404 };
    }
    const plan = service.plans.find((p) => p.id === input.planId);
    if (!plan) {
      return { ok: false, error: 'Selected plan does not exist.', statusCode: 404 };
    }

    const addonMap = new Map((service.additionalServices ?? []).map((a) => [a.id, a]));
    const selectedAddons = Array.from(new Set(input.selectedAddonIds ?? []))
      .map((id) => addonMap.get(id))
      .filter((a): a is ServiceAddon => Boolean(a))
      .map((a) => ({
        id: a.id,
        name: a.name,
        price: a.requiresQuote ? null : a.price,
        requiresQuote: Boolean(a.requiresQuote || a.price === null),
      }));

    const estimate = calculateServiceCustomizationEstimate({
      basePackagePrice: plan.price,
      selectedAddons,
      customNotes: input.customNotes || '',
      requestedArtistOrDirector: input.requestedArtistOrDirector || '',
      coverageDuration: input.coverageDuration || '',
    });

    const request: ServiceCustomizationRequest = {
      id: `SCUST-${Date.now().toString().slice(-6)}`,
      userId: input.userId || undefined,
      serviceId: service.id,
      serviceTitle: service.title,
      planId: plan.id,
      planName: plan.name,
      basePackagePrice: plan.price,
      eventDate: input.eventDate.trim(),
      location: input.location.trim(),
      expectedGuests: Math.max(1, Math.floor(Number(input.expectedGuests) || 50)),
      eventType: input.eventType?.trim() || undefined,
      coverageDuration: input.coverageDuration?.trim() || undefined,
      requestedArtistOrDirector: input.requestedArtistOrDirector?.trim() || undefined,
      selectedAddons,
      additionalChargesTotal: estimate.additionalChargesTotal,
      customNotes: input.customNotes?.trim() || '',
      estimatedPrice: estimate.estimatedPrice,
      requiresAdminApproval: estimate.requiresAdminApproval,
      customerName: input.customerName.trim(),
      customerEmail: input.customerEmail.trim(),
      customerPhone: input.customerPhone?.trim() || '',
      status: 'pending_quote',
      createdAt: new Date().toISOString().slice(0, 10),
    };

    this.serviceCustomizations = [request, ...this.serviceCustomizations];
    this.persistToDisk();
    return { ok: true, request: cloneData(request) };
  }

  reviewServiceCustomization(
    id: string,
    status: 'approved' | 'rejected',
    quotedPrice?: number,
    adminNote?: string
  ): ServiceCustomizationRequest | null {
    const req = this.serviceCustomizations.find((c) => c.id === id);
    if (!req) return null;

    req.status = status;
    if (typeof quotedPrice === 'number' && Number.isFinite(quotedPrice) && quotedPrice > 0) {
      req.quotedPrice = Math.round(quotedPrice);
    } else if (status === 'approved' && req.estimatedPrice) {
      req.quotedPrice = req.estimatedPrice;
    }
    if (typeof adminNote === 'string') {
      req.adminNote = adminNote.trim() || undefined;
    }

    this.persistToDisk();
    return cloneData(req);
  }

  updateConcertPrices(
    concertId: string,
    tierPrices: Record<SeatZone, number>
  ): ConcertEvent | null {
    const concert = this.concerts.find((c) => c.id === concertId);
    if (!concert) return null;

    const sanitized: Record<SeatZone, number> = {
      vip: Math.max(100, Math.round(Number(tierPrices.vip) || concert.tierPrices.vip)),
      gold: Math.max(100, Math.round(Number(tierPrices.gold) || concert.tierPrices.gold)),
      regular: Math.max(100, Math.round(Number(tierPrices.regular) || concert.tierPrices.regular)),
    };

    concert.tierPrices = sanitized;
    concert.seats = concert.seats.map((s) => ({
      ...s,
      price: sanitized[s.zone],
    }));

    this.persistToDisk();
    return cloneData(concert);
  }

  updateConcert(concertId: string, updates: UpdateConcertInput): ConcertEvent | null {
    const concert = this.concerts.find((c) => c.id === concertId);
    if (!concert) return null;

    if (typeof updates.title === 'string' && updates.title.trim()) {
      concert.title = updates.title.trim();
    }
    if (typeof updates.artist === 'string' && updates.artist.trim()) {
      concert.artist = updates.artist.trim();
    }
    if (typeof updates.genre === 'string' && updates.genre.trim()) {
      concert.genre = updates.genre.trim();
    }
    if (typeof updates.date === 'string' && updates.date.trim()) {
      concert.date = updates.date.trim();
    }
    if (typeof updates.time === 'string' && updates.time.trim()) {
      concert.time = updates.time.trim();
    }
    if (typeof updates.city === 'string' && updates.city.trim()) {
      concert.city = updates.city.trim();
    }
    if (typeof updates.venue === 'string' && updates.venue.trim()) {
      concert.venue = updates.venue.trim();
    }
    if (typeof updates.description === 'string' && updates.description.trim()) {
      concert.description = updates.description.trim();
    }
    if (typeof updates.image === 'string' && updates.image.trim()) {
      concert.image = updates.image.trim();
    }
    if (typeof updates.isFeatured === 'boolean') {
      if (updates.isFeatured) {
        this.concerts = this.concerts.map((c) => ({ ...c, isFeatured: c.id === concertId }));
      } else {
        concert.isFeatured = false;
      }
    }

    this.persistToDisk();
    return cloneData(concert);
  }

  deleteConcert(concertId: string): boolean {
    const prevLen = this.concerts.length;
    this.concerts = this.concerts.filter((c) => c.id !== concertId);
    if (this.concerts.length < prevLen) {
      this.persistToDisk();
      return true;
    }
    return false;
  }

  addConcert(input: NewConcertInput): ConcertEvent | null {
    if (!input.title?.trim() || !input.artist?.trim() || !input.venue?.trim()) {
      return null;
    }

    const tierPrices: Record<SeatZone, number> = {
      vip: Math.max(100, Math.round(Number(input.tierPrices?.vip) || 1500)),
      gold: Math.max(100, Math.round(Number(input.tierPrices?.gold) || 800)),
      regular: Math.max(100, Math.round(Number(input.tierPrices?.regular) || 499)),
    };
    const isFeatured = Boolean(input.isFeatured ?? this.concerts.length === 0);
    if (isFeatured) {
      this.concerts = this.concerts.map((c) => ({ ...c, isFeatured: false }));
    }

    const created: ConcertEvent = {
      id: `con-${Date.now().toString().slice(-5)}`,
      title: input.title.trim(),
      artist: input.artist.trim(),
      genre: input.genre?.trim() || 'Live Arena Concert',
      date: input.date?.trim() || new Date().toISOString().slice(0, 10),
      time: input.time?.trim() || '7:00 PM',
      venue: input.venue.trim(),
      city: input.city?.trim() || 'Chennai',
      image: input.image?.trim() || IMAGES.concert,
      description:
        input.description?.trim() ||
        'Live arena performance with VIP, Gold, and Regular reserved seating.',
      isFeatured,
      tierPrices,
      seats: generateConcertSeats(tierPrices, []),
    };

    this.concerts = [created, ...this.concerts];
    this.persistToDisk();
    return cloneData(created);
  }

  verifyAndScanTicket(rawCode: string): {
    result: ScanVerificationResult;
    tickets: TicketOrder[];
    bookings: Booking[];
    scanLogs: ScanLogEntry[];
  } {
    const result = verifyPassScan(rawCode, this.tickets, this.bookings);
    const nowTime = new Date().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });

    if (result.status === 'allowed' && result.ticket) {
      const targetId = result.ticket.id;
      this.tickets = this.tickets.map((t) =>
        t.id === targetId ? { ...t, scanned: true, scannedAt: nowTime } : t
      );
    } else if (result.status === 'allowed' && result.booking) {
      const targetBookingId = result.booking.id;
      this.bookings = this.bookings.map((b) =>
        b.id === targetBookingId ? { ...b, checkedIn: true, checkedInAt: nowTime } : b
      );
    }

    const entry: ScanLogEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      ticketCode: rawCode.trim().toUpperCase() || 'EMPTY',
      passKind: result.kind ?? (result.booking ? 'booking' : 'ticket'),
      status: result.status,
      holderName: result.ticket?.holderName ?? result.booking?.customerName,
      concertTitle:
        result.ticket?.concertTitle ??
        (result.booking ? `${result.booking.serviceTitle} (${result.booking.planName})` : undefined),
      seats:
        result.ticket?.seatIds.join(', ') ??
        (result.booking ? `${result.booking.city} • ${result.booking.venue}` : undefined),
      timestamp: nowTime,
    };

    this.scanLogs = [entry, ...this.scanLogs];
    this.persistToDisk();

    return {
      result: cloneData(result),
      tickets: cloneData(this.tickets),
      bookings: cloneData(this.bookings),
      scanLogs: cloneData(this.scanLogs),
    };
  }

  addInquiry(input: NewInquiryInput): { ok: true; inquiry: ContactInquiry } | { ok: false; error: string } {
    if (!input?.name?.trim() || !input?.email?.trim() || !input?.message?.trim()) {
      return { ok: false, error: 'Name, email, and message are required.' };
    }
    if (input.phone?.trim() && !isStrictTenDigitPhone(input.phone)) {
      return { ok: false, error: 'Phone number must be strictly 10 digits (10 digits only).' };
    }
    const inquiry: ContactInquiry = {
      id: `INQ-${Date.now().toString().slice(-5)}`,
      name: input.name.trim(),
      email: input.email.trim(),
      phone: input.phone?.trim() || '',
      topic: input.topic?.trim() || 'General Inquiry',
      message: input.message.trim(),
      status: 'new',
      createdAt: new Date().toISOString().slice(0, 10),
    };
    this.inquiries = [inquiry, ...this.inquiries];
    this.persistToDisk();
    return { ok: true, inquiry: cloneData(inquiry) };
  }

  updateInquiryStatus(id: string, status: 'new' | 'resolved'): ContactInquiry | null {
    const target = this.inquiries.find((i) => i.id === id);
    if (!target) return null;
    target.status = status;
    this.persistToDisk();
    return cloneData(target);
  }

  deleteInquiry(id: string): boolean {
    const prevLen = this.inquiries.length;
    this.inquiries = this.inquiries.filter((i) => i.id !== id);
    if (this.inquiries.length < prevLen) {
      this.persistToDisk();
      return true;
    }
    return false;
  }
}

function newPkgOrPlanIsPopular(plan: ServicePlan): boolean {
  return Boolean(plan.isPopular);
}
