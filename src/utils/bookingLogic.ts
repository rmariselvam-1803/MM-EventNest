import type {
  Booking,
  BookingDraft,
  PaymentInput,
  Seat,
  SeatZone,
  TicketOrder,
  TravelAccommodationTier,
  TravelTransportPreference,
} from '../types';

export interface BookingTotals {
  subtotal: number;
  advanceAmount: number;
  balanceAmount: number;
}

export function calculateBookingTotals(
  planPrice: number,
  guestCount: number,
  isPerPerson: boolean = false,
  additionalCharges: number = 0
): BookingTotals {
  const multiplier = isPerPerson ? Math.max(1, Math.floor(guestCount || 1)) : 1;
  const base = Math.max(0, Math.round(planPrice * multiplier));
  const extras = Math.max(0, Math.round(additionalCharges || 0));
  const subtotal = base + extras;
  const advanceAmount = Math.round(subtotal * 0.3);
  const balanceAmount = subtotal - advanceAmount;
  return { subtotal, advanceAmount, balanceAmount };
}

export interface SeatSummary {
  count: number;
  subtotal: number;
  convenienceFee: number;
  total: number;
  byZone: Record<SeatZone, number>;
}

export function calculateSeatsSummary(
  selectedSeatIds: string[],
  seats: Seat[]
): SeatSummary {
  const seatMap = new Map(seats.map((s) => [s.id, s]));
  const byZone: Record<SeatZone, number> = { vip: 0, gold: 0, regular: 0 };
  let subtotal = 0;
  let count = 0;

  for (const id of selectedSeatIds) {
    const seat = seatMap.get(id);
    if (!seat) continue;
    subtotal += seat.price;
    byZone[seat.zone] += 1;
    count += 1;
  }

  const convenienceFee = count > 0 ? Math.round(subtotal * 0.05) : 0;
  return {
    count,
    subtotal,
    convenienceFee,
    total: subtotal + convenienceFee,
    byZone,
  };
}

export function validateBookingStep(
  step: number,
  draft: BookingDraft
): Record<string, string> {
  const errors: Record<string, string> = {};

  if (step === 1) {
    if (!draft.serviceId) errors.serviceId = 'Please choose a service.';
    if (!draft.planId) errors.planId = 'Please choose a plan.';
  }

  if (step === 2) {
    if (!draft.eventDate.trim()) {
      errors.eventDate = 'Please select an event date.';
    }
    if (!draft.city.trim() || draft.city.trim().length < 2) {
      errors.city = 'Please enter the event city.';
    }
    if (!draft.venue.trim() || draft.venue.trim().length < 3) {
      errors.venue = 'Please specify a venue or preferred destination.';
    }
    if (!Number.isFinite(draft.guestCount) || draft.guestCount < 1) {
      errors.guestCount = 'Please enter at least 1 guest or traveler.';
    }
  }

  if (step === 3) {
    if (!draft.customerName.trim() || draft.customerName.trim().length < 2) {
      errors.customerName = 'Please enter your full name.';
    }
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailPattern.test(draft.customerEmail.trim())) {
      errors.customerEmail = 'Please enter a valid email address.';
    }
    const phoneTrimmed = draft.customerPhone.trim();
    if (!/^\d{10}$/.test(phoneTrimmed)) {
      errors.customerPhone = 'Please enter a valid 10-digit phone number (10 digits only).';
    }
  }

  return errors;
}

export function validateCheckoutPayment(
  method: 'upi' | 'card',
  input: PaymentInput
): Record<string, string> {
  const errors: Record<string, string> = {};
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!input.holderName.trim() || input.holderName.trim().length < 2) {
    errors.holderName = 'Please enter attendee full name.';
  }
  if (!emailPattern.test(input.holderEmail.trim())) {
    errors.holderEmail = 'Please enter a valid email for e-ticket delivery.';
  }

  if (method === 'upi') {
    const upiPattern = /^[a-zA-Z0-9._-]{2,}@[a-zA-Z]{2,}$/;
    if (!upiPattern.test(input.upiId.trim())) {
      errors.upiId = 'Enter a valid UPI ID (e.g. priya@okicici).';
    }
  } else {
    if (!input.cardName.trim() || input.cardName.trim().length < 2) {
      errors.cardName = 'Enter the name printed on the card.';
    }
    const cardDigits = input.cardNumber.replace(/\D/g, '');
    if (cardDigits.length < 12 || cardDigits.length > 19) {
      errors.cardNumber = 'Enter a valid 16-digit card number.';
    }
    if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(input.cardExpiry.trim())) {
      errors.cardExpiry = 'Use MM/YY format.';
    }
    if (!/^\d{3,4}$/.test(input.cardCvv.trim())) {
      errors.cardCvv = 'Enter 3 or 4 digit CVV.';
    }
  }

  return errors;
}

export interface ScanVerificationResult {
  status: 'allowed' | 'already_used' | 'not_found';
  kind?: 'ticket' | 'booking';
  ticket?: TicketOrder;
  booking?: Booking;
  message: string;
}

/** Extracts normalized pass code from raw manual input or structured QR payload text. */
export function extractPassCode(rawCode: string): string {
  const trimmed = rawCode.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as { code?: string; ticketCode?: string; id?: string };
      const candidate = parsed.code || parsed.ticketCode || parsed.id;
      if (typeof candidate === 'string' && candidate.trim()) {
        return candidate.trim().toUpperCase();
      }
    } catch {
      // Fall through to plain-text parsing
    }
  }
  const pipeMatch = trimmed.match(/(MM[TB]-[A-Z0-9-]+)/i);
  if (pipeMatch?.[1]) {
    return pipeMatch[1].toUpperCase();
  }
  return trimmed.toUpperCase();
}

export function verifyTicketScan(
  rawCode: string,
  tickets: TicketOrder[]
): ScanVerificationResult {
  const normalized = extractPassCode(rawCode);
  if (!normalized) {
    return {
      status: 'not_found',
      message: 'Please enter or scan a ticket code.',
    };
  }

  const found = tickets.find(
    (t) => t.ticketCode.toUpperCase() === normalized || t.id.toUpperCase() === normalized
  );

  if (!found) {
    return {
      status: 'not_found',
      message: `No valid concert ticket matches "${normalized}".`,
    };
  }

  if (found.scanned) {
    return {
      status: 'already_used',
      kind: 'ticket',
      ticket: found,
      message: `Already Used — Checked in at ${found.scannedAt ?? 'earlier today'}.`,
    };
  }

  return {
    status: 'allowed',
    kind: 'ticket',
    ticket: found,
    message: 'Entry Allowed — Valid concert ticket verified for gate admission.',
  };
}

/** Verifies either a concert ticket (MMT-...) or a service booking pass (MMB-...). */
export function verifyPassScan(
  rawCode: string,
  tickets: TicketOrder[],
  bookings: Booking[]
): ScanVerificationResult {
  const normalized = extractPassCode(rawCode);
  if (!normalized) {
    return {
      status: 'not_found',
      message: 'Please enter or scan a ticket or booking QR code.',
    };
  }

  const foundTicket = tickets.find(
    (t) => t.ticketCode.toUpperCase() === normalized || t.id.toUpperCase() === normalized
  );
  if (foundTicket) {
    return verifyTicketScan(normalized, tickets);
  }

  const foundBooking = bookings.find((b) => b.id.toUpperCase() === normalized);
  if (!foundBooking) {
    return {
      status: 'not_found',
      message: `No valid ticket or event booking pass matches "${normalized}".`,
    };
  }

  if (foundBooking.status === 'cancelled') {
    return {
      status: 'not_found',
      kind: 'booking',
      booking: foundBooking,
      message: `Booking "${foundBooking.id}" was cancelled and is not valid for check-in.`,
    };
  }

  if (foundBooking.checkedIn) {
    return {
      status: 'already_used',
      kind: 'booking',
      booking: foundBooking,
      message: `Already Checked In — ${foundBooking.serviceTitle} pass checked in at ${
        foundBooking.checkedInAt ?? 'earlier today'
      }.`,
    };
  }

  return {
    status: 'allowed',
    kind: 'booking',
    booking: foundBooking,
    message: `Entry Allowed — Valid ${foundBooking.serviceTitle} booking verified (${foundBooking.city}).`,
  };
}

export interface TravelCustomizationEstimate {
  baseTotal: number;
  accommodationAdjustment: number;
  transportAdjustment: number;
  estimatedPrice: number | null;
  requiresAdminApproval: boolean;
  pricingReason: string;
}

const ACCOMMODATION_RANK: Record<TravelAccommodationTier, number> = {
  budget: 1,
  standard: 2,
  luxury: 3,
};

function inferPackageRank(packageName: string): number {
  const lower = packageName.trim().toLowerCase();
  if (lower.includes('luxury') || lower.includes('royal')) return 3;
  if (lower.includes('standard') || lower.includes('premium')) return 2;
  return 1;
}

export interface ServiceCustomizationEstimate {
  basePackagePrice: number;
  additionalChargesTotal: number;
  estimatedPrice: number | null;
  requiresAdminApproval: boolean;
  pricingReason: string;
}

export function calculateServiceCustomizationEstimate(input: {
  basePackagePrice: number;
  selectedAddons: {
    id: string;
    name: string;
    price: number | null;
    requiresQuote?: boolean;
  }[];
  customNotes?: string;
  requestedArtistOrDirector?: string;
  coverageDuration?: string;
}): ServiceCustomizationEstimate {
  const basePackagePrice = Math.max(0, Math.round(Number(input.basePackagePrice) || 0));
  let additionalChargesTotal = 0;
  let requiresAdminApproval = false;
  const quoteReasons: string[] = [];

  for (const addon of input.selectedAddons) {
    if (addon.requiresQuote || addon.price === null || !Number.isFinite(Number(addon.price))) {
      requiresAdminApproval = true;
      quoteReasons.push(addon.name);
    } else {
      additionalChargesTotal += Math.max(0, Math.round(Number(addon.price)));
    }
  }

  if (input.requestedArtistOrDirector?.trim()) {
    requiresAdminApproval = true;
    quoteReasons.push('Artist / Music Director booking request');
  }
  if (input.coverageDuration === 'Multi-Day Coverage') {
    requiresAdminApproval = true;
    quoteReasons.push('Multi-day coverage schedule');
  }
  if (input.customNotes?.trim()) {
    requiresAdminApproval = true;
    quoteReasons.push('Custom requirements note');
  }

  const knownSubtotal = basePackagePrice + additionalChargesTotal;

  return {
    basePackagePrice,
    additionalChargesTotal,
    estimatedPrice: requiresAdminApproval ? null : knownSubtotal,
    requiresAdminApproval,
    pricingReason: requiresAdminApproval
      ? `${quoteReasons.join(', ')} require separate admin quotation & availability verification (published base + fixed add-ons subtotal: ₹${knownSubtotal.toLocaleString('en-IN')}).`
      : 'Valid instant estimate calculated from published package rate and fixed additional services.',
  };
}

export function calculateTravelCustomizationEstimate(input: {
  basePackagePrice: number;
  packageName: string;
  travellers: number;
  accommodation: TravelAccommodationTier;
  transportation: TravelTransportPreference;
  additionalSightseeing: string;
}): TravelCustomizationEstimate {
  const travellers = Math.max(1, Math.floor(Number(input.travellers) || 1));
  const baseTotal = Math.max(0, Math.round(input.basePackagePrice * travellers));
  const pkgRank = inferPackageRank(input.packageName);
  const accRank = ACCOMMODATION_RANK[input.accommodation];

  let accommodationAdjustment = 0;
  let requiresAdminApproval = false;
  const reasons: string[] = [];

  if (accRank > pkgRank) {
    const perPersonUpgrade = accRank === 3 && pkgRank === 1 ? 5000 : accRank === 3 ? 3500 : 2000;
    accommodationAdjustment = perPersonUpgrade * travellers;
  } else if (accRank < pkgRank) {
    requiresAdminApproval = true;
    reasons.push('Custom accommodation tier change');
  }

  let transportAdjustment = 0;
  if (input.transportation === 'private-sedan') {
    transportAdjustment = pkgRank >= 2 ? 0 : 3500;
  } else if (input.transportation === 'luxury-suv') {
    transportAdjustment = pkgRank === 3 ? 0 : 7500;
  } else if (input.transportation === 'custom-transfer') {
    requiresAdminApproval = true;
    reasons.push('Custom transport arrangement');
  }

  if (input.additionalSightseeing.trim().length > 0) {
    requiresAdminApproval = true;
    reasons.push('Additional sightseeing spots');
  }

  const calculatedTotal = baseTotal + accommodationAdjustment + transportAdjustment;

  return {
    baseTotal,
    accommodationAdjustment,
    transportAdjustment,
    estimatedPrice: requiresAdminApproval ? null : calculatedTotal,
    requiresAdminApproval,
    pricingReason: requiresAdminApproval
      ? `${reasons.join(' + ')} require admin quotation approval (base estimate ${calculatedTotal.toLocaleString('en-IN')}).`
      : 'Instant estimated package total calculated from published rates.',
  };
}
