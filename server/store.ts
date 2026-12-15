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
  ConcertEvent,
  ContactInquiry,
  OfficeSettings,
  ScanLogEntry,
  SeatZone,
  ServiceId,
  ServiceItem,
  ServicePlan,
  TicketOrder,
  TravelAccommodationTier,
  TravelCustomizationRequest,
  TravelDestination,
  TravelPackage,
  TravelTransportPreference,
} from '../src/types.ts';
import {
  calculateTravelCustomizationEstimate,
  verifyPassScan,
  type ScanVerificationResult,
} from '../src/utils/bookingLogic.ts';
import { DEFAULT_OFFICE_SETTINGS } from '../src/utils/contactInfo.ts';
import { INITIAL_TRAVEL_DESTINATIONS } from './travelSeed.ts';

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

interface PersistedDatabase {
  services: ServiceItem[];
  destinations: TravelDestination[];
  customizations: TravelCustomizationRequest[];
  concerts: ConcertEvent[];
  bookings: Booking[];
  tickets: TicketOrder[];
  inquiries: ContactInquiry[];
  scanLogs: ScanLogEntry[];
  officeSettings?: OfficeSettings;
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
  private customizations: TravelCustomizationRequest[];
  private concerts: ConcertEvent[];
  private bookings: Booking[];
  private tickets: TicketOrder[];
  private inquiries: ContactInquiry[];
  private scanLogs: ScanLogEntry[];
  private officeSettings: OfficeSettings;
  private readonly dbPath: string | null;

  constructor(options: { dbPath?: string | null } = {}) {
    this.dbPath = options.dbPath === undefined ? null : options.dbPath;

    this.services = cloneData(INITIAL_SERVICES);
    this.destinations = deduplicateDestinations(cloneData(INITIAL_TRAVEL_DESTINATIONS));
    this.customizations = [];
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
      if (Array.isArray(parsed.services) && parsed.services.length > 0) {
        this.services = parsed.services;
      }
      if (Array.isArray(parsed.destinations) && parsed.destinations.length > 0) {
        this.destinations = deduplicateDestinations(parsed.destinations);
      }
      if (Array.isArray(parsed.customizations)) {
        this.customizations = parsed.customizations;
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
    } catch {
      this.persistToDisk();
    }
  }

  private persistToDisk(): void {
    if (!this.dbPath) return;
    try {
      fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
      const payload: PersistedDatabase = {
        services: this.services,
        destinations: this.destinations,
        customizations: this.customizations,
        concerts: this.concerts,
        bookings: this.bookings,
        tickets: this.tickets,
        inquiries: this.inquiries,
        scanLogs: this.scanLogs,
        officeSettings: this.officeSettings,
      };
      fs.writeFileSync(this.dbPath, JSON.stringify(payload, null, 2), 'utf8');
    } catch {
      // Ignore write failures in read-only test contexts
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
    concerts: ConcertEvent[];
    bookings: Booking[];
    tickets: TicketOrder[];
    officeSettings: OfficeSettings;
  } {
    return {
      services: cloneData(this.services),
      destinations: cloneData(this.destinations),
      concerts: cloneData(this.concerts),
      bookings: this.bookings.map((b) => ({
        ...b,
        customerEmail: '',
        customerPhone: '',
        notes: undefined,
      })),
      tickets: this.tickets.map((t) => ({
        ...t,
        holderEmail: '',
      })),
      officeSettings: cloneData(this.officeSettings),
    };
  }

  getAdminDashboard(): {
    services: ServiceItem[];
    destinations: TravelDestination[];
    customizations: TravelCustomizationRequest[];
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
      customizations: cloneData(this.customizations),
      concerts: cloneData(this.concerts),
      bookings: cloneData(this.bookings),
      tickets: cloneData(this.tickets),
      inquiries: cloneData(this.inquiries),
      scanLogs: cloneData(this.scanLogs),
      officeSettings: cloneData(this.officeSettings),
    };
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
    const totalAmount = service.isPerPerson ? unitPrice * guestCount : unitPrice;
    const advanceAmount = Math.round(totalAmount * 0.3);

    const booking: Booking = {
      id: input.id || `MMB-${new Date().getFullYear()}-${Math.floor(4200 + Math.random() * 5700)}`,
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
    bookingId: string
  ): { ok: true; booking: Booking } | { ok: false; error: string; statusCode: number } {
    const target = this.bookings.find((b) => b.id === bookingId);
    if (!target) {
      return { ok: false, error: 'Booking not found.', statusCode: 404 };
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

  addServicePlan(serviceId: ServiceId, input: NewServicePlanInput): ServiceItem | null {
    const svc = this.services.find((s) => s.id === serviceId);
    if (!svc || !input.name?.trim()) return null;

    const newPlan: ServicePlan = {
      id: `${serviceId.slice(0, 3)}-${Date.now().toString().slice(-5)}`,
      name: input.name.trim(),
      subtitle: input.subtitle?.trim() || undefined,
      price: Math.max(500, Math.round(Number(input.price) || 5000)),
      unitLabel: input.unitLabel?.trim() || (svc.isPerPerson ? 'per person' : 'per event'),
      isPopular: Boolean(input.isPopular),
      description: input.description?.trim() || `${input.name.trim()} event package.`,
      features:
        Array.isArray(input.features) && input.features.length > 0
          ? input.features.map((f) => f.trim()).filter(Boolean)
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
    updates: Partial<Pick<ServicePlan, 'name' | 'subtitle' | 'price' | 'description' | 'isPopular'>>
  ): ServiceItem | null {
    const svc = this.services.find((s) => s.id === serviceId);
    if (!svc) return null;

    const exists = svc.plans.some((p) => p.id === planId);
    if (!exists) return null;

    svc.plans = svc.plans.map((p) => {
      if (p.id === planId) {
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
      image: IMAGES.concert,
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
