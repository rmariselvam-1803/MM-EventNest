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
  ScanLogEntry,
  SeatZone,
  ServiceId,
  ServiceItem,
  ServicePlan,
  TicketOrder,
} from '../src/types.ts';
import { verifyTicketScan, type ScanVerificationResult } from '../src/utils/bookingLogic.ts';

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

export class EventNestStore {
  private services: ServiceItem[];
  private concerts: ConcertEvent[];
  private bookings: Booking[];
  private tickets: TicketOrder[];
  private inquiries: ContactInquiry[];
  private scanLogs: ScanLogEntry[];

  constructor() {
    this.services = cloneData(INITIAL_SERVICES);
    this.concerts = [];
    this.bookings = [];
    this.tickets = [];
    this.inquiries = [];
    this.scanLogs = [];
  }

  getPublicStorefront(): {
    services: ServiceItem[];
    concerts: ConcertEvent[];
    bookings: Booking[];
    tickets: TicketOrder[];
  } {
    return {
      services: cloneData(this.services),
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
    };
  }

  getAdminDashboard(): {
    services: ServiceItem[];
    concerts: ConcertEvent[];
    bookings: Booking[];
    tickets: TicketOrder[];
    inquiries: ContactInquiry[];
    scanLogs: ScanLogEntry[];
  } {
    return {
      services: cloneData(this.services),
      concerts: cloneData(this.concerts),
      bookings: cloneData(this.bookings),
      tickets: cloneData(this.tickets),
      inquiries: cloneData(this.inquiries),
      scanLogs: cloneData(this.scanLogs),
    };
  }

  addBooking(input: Booking): { ok: true; booking: Booking } | { ok: false; error: string } {
    if (!input || !input.serviceId || !input.planId || !input.customerName?.trim()) {
      return { ok: false, error: 'Invalid booking payload.' };
    }

    const service = this.services.find((s) => s.id === input.serviceId);
    if (!service) {
      return { ok: false, error: 'Selected service does not exist.' };
    }
    const plan = service.plans.find((p) => p.id === input.planId);
    if (!plan) {
      return { ok: false, error: 'Selected service plan does not exist.' };
    }

    const guestCount = Math.max(1, Math.floor(Number(input.guestCount) || 1));
    const totalAmount = service.isPerPerson ? plan.price * guestCount : plan.price;
    const advanceAmount = Math.round(totalAmount * 0.3);

    const booking: Booking = {
      id: input.id || `MMB-${new Date().getFullYear()}-${Math.floor(4200 + Math.random() * 5700)}`,
      serviceId: service.id,
      serviceTitle: service.title,
      planId: plan.id,
      planName: input.planName || plan.name,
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
    return { ok: true, booking: cloneData(target) };
  }

  updateBookingStatus(bookingId: string, status: BookingStatus): Booking | null {
    const target = this.bookings.find((b) => b.id === bookingId);
    if (!target) return null;
    target.status = status;
    return cloneData(target);
  }

  deleteBooking(bookingId: string): boolean {
    const prevLen = this.bookings.length;
    this.bookings = this.bookings.filter((b) => b.id !== bookingId);
    return this.bookings.length < prevLen;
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

    if (newPlan.isPopular) {
      svc.plans = svc.plans.map((p) => ({ ...p, isPopular: false }));
    }
    svc.plans = [...svc.plans, newPlan];
    svc.startingPrice = Math.min(...svc.plans.map((p) => p.price));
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

    return cloneData(concert);
  }

  deleteConcert(concertId: string): boolean {
    const prevLen = this.concerts.length;
    this.concerts = this.concerts.filter((c) => c.id !== concertId);
    return this.concerts.length < prevLen;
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
    return cloneData(created);
  }

  verifyAndScanTicket(rawCode: string): {
    result: ScanVerificationResult;
    tickets: TicketOrder[];
    scanLogs: ScanLogEntry[];
  } {
    const result = verifyTicketScan(rawCode, this.tickets);
    const nowTime = new Date().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });

    if (result.status === 'allowed' && result.ticket) {
      const targetId = result.ticket.id;
      this.tickets = this.tickets.map((t) =>
        t.id === targetId ? { ...t, scanned: true, scannedAt: nowTime } : t
      );
    }

    const entry: ScanLogEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      ticketCode: rawCode.trim().toUpperCase() || 'EMPTY',
      status: result.status,
      holderName: result.ticket?.holderName,
      concertTitle: result.ticket?.concertTitle,
      seats: result.ticket?.seatIds.join(', '),
      timestamp: nowTime,
    };

    this.scanLogs = [entry, ...this.scanLogs];

    return {
      result: cloneData(result),
      tickets: cloneData(this.tickets),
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
    return { ok: true, inquiry: cloneData(inquiry) };
  }

  updateInquiryStatus(id: string, status: 'new' | 'resolved'): ContactInquiry | null {
    const target = this.inquiries.find((i) => i.id === id);
    if (!target) return null;
    target.status = status;
    return cloneData(target);
  }

  deleteInquiry(id: string): boolean {
    const prevLen = this.inquiries.length;
    this.inquiries = this.inquiries.filter((i) => i.id !== id);
    return this.inquiries.length < prevLen;
  }
}
