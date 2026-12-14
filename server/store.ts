import {
  generateConcertSeats,
  IMAGES,
  INITIAL_BOOKINGS,
  INITIAL_CONCERTS,
  INITIAL_SERVICES,
  INITIAL_TICKETS,
} from '../src/data/mockData.ts';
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
} from '../src/types.ts';
import { verifyTicketScan, type ScanVerificationResult } from '../src/utils/bookingLogic.ts';

function cloneData<T>(value: T): T {
  return structuredClone(value);
}

export interface NewConcertInput {
  title: string;
  artist: string;
  date?: string;
  city?: string;
  venue: string;
}

export class EventNestStore {
  private services: ServiceItem[];
  private concerts: ConcertEvent[];
  private bookings: Booking[];
  private tickets: TicketOrder[];
  private scanLogs: ScanLogEntry[];

  constructor() {
    this.services = cloneData(INITIAL_SERVICES);
    this.concerts = cloneData(INITIAL_CONCERTS);
    this.bookings = cloneData(INITIAL_BOOKINGS);
    this.tickets = cloneData(INITIAL_TICKETS);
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
    scanLogs: ScanLogEntry[];
  } {
    return {
      services: cloneData(this.services),
      concerts: cloneData(this.concerts),
      bookings: cloneData(this.bookings),
      tickets: cloneData(this.tickets),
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
      id: input.id || `MMB-2026-${Math.floor(4200 + Math.random() * 5700)}`,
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

  cancelCustomerBooking(bookingId: string): { ok: true; booking: Booking } | { ok: false; error: string; statusCode: number } {
    const target = this.bookings.find((b) => b.id === bookingId);
    if (!target) {
      return { ok: false, error: 'Booking not found.', statusCode: 404 };
    }
    if (target.status !== 'pending') {
      return { ok: false, error: 'Only pending bookings can be cancelled by customer.', statusCode: 400 };
    }
    target.status = 'cancelled';
    return { ok: true, booking: cloneData(target) };
  }

  addTicketOrder(input: TicketOrder): { ok: true; order: TicketOrder; concert: ConcertEvent } | { ok: false; error: string; statusCode: number } {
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
      ticketCode: input.ticketCode || `MMT-2026-${Math.floor(1000 + Math.random() * 8999)}`,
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

  updateBookingStatus(bookingId: string, status: BookingStatus): Booking | null {
    const target = this.bookings.find((b) => b.id === bookingId);
    if (!target) return null;
    target.status = status;
    return cloneData(target);
  }

  updateServicePlan(
    serviceId: ServiceId,
    planId: string,
    updates: Partial<Pick<ServicePlan, 'price' | 'description' | 'isPopular'>>
  ): ServiceItem | null {
    const svc = this.services.find((s) => s.id === serviceId);
    if (!svc) return null;

    const exists = svc.plans.some((p) => p.id === planId);
    if (!exists) return null;

    svc.plans = svc.plans.map((p) => {
      if (p.id === planId) {
        return {
          ...p,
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

  addConcert(input: NewConcertInput): ConcertEvent | null {
    if (!input.title?.trim() || !input.artist?.trim() || !input.venue?.trim()) {
      return null;
    }

    const tierPrices: Record<SeatZone, number> = { vip: 1500, gold: 800, regular: 499 };
    const created: ConcertEvent = {
      id: `con-${Date.now().toString().slice(-5)}`,
      title: input.title.trim(),
      artist: input.artist.trim(),
      genre: 'Live Arena Concert',
      date: input.date?.trim() || '2027-04-12',
      time: '7:00 PM',
      venue: input.venue.trim(),
      city: input.city?.trim() || 'Chennai',
      image: IMAGES.concert,
      description:
        'Newly scheduled MM EventNest live arena performance with VIP, Gold, and Regular seating.',
      tierPrices,
      seats: generateConcertSeats(tierPrices, ['A5', 'B4', 'C3']),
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
}
