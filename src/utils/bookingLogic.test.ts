import test from 'node:test';
import assert from 'node:assert/strict';
import { formatINR, calculateCountdown } from './format';
import {
  calculateBookingTotals,
  calculateSeatsSummary,
  calculateServiceCustomizationEstimate,
  calculateTravelCustomizationEstimate,
  extractPassCode,
  validateBookingStep,
  validateCheckoutPayment,
  verifyPassScan,
  verifyTicketScan,
} from './bookingLogic';
import type { Booking, Seat, TicketOrder } from '../types';

test('formatINR formats Indian currency groupings accurately', () => {
  assert.equal(formatINR(499), '₹499');
  assert.equal(formatINR(4500), '₹4,500');
  assert.equal(formatINR(12500), '₹12,500');
  assert.equal(formatINR(30000), '₹30,000');
  assert.equal(formatINR(80000), '₹80,000');
  assert.equal(formatINR(200000), '₹2,00,000');
  assert.equal(formatINR(1250000), '₹12,50,000');
});

test('calculateBookingTotals calculates exact 30% advance for flat and per-person plans', () => {
  const wedding = calculateBookingTotals(80000, 250, false);
  assert.equal(wedding.subtotal, 80000);
  assert.equal(wedding.advanceAmount, 24000);
  assert.equal(wedding.balanceAmount, 56000);

  const travel = calculateBookingTotals(12500, 4, true);
  assert.equal(travel.subtotal, 50000);
  assert.equal(travel.advanceAmount, 15000);
  assert.equal(travel.balanceAmount, 35000);
});

test('calculateSeatsSummary aggregates VIP, Gold, and Regular seats with 5% fee', () => {
  const seats: Seat[] = [
    { id: 'A1', row: 'A', number: 1, zone: 'vip', price: 1500, status: 'available' },
    { id: 'C2', row: 'C', number: 2, zone: 'gold', price: 800, status: 'available' },
    { id: 'F4', row: 'F', number: 4, zone: 'regular', price: 499, status: 'available' },
  ];

  const summary = calculateSeatsSummary(['A1', 'C2'], seats);
  assert.equal(summary.count, 2);
  assert.equal(summary.subtotal, 2300);
  assert.equal(summary.convenienceFee, 115);
  assert.equal(summary.total, 2415);
  assert.equal(summary.byZone.vip, 1);
  assert.equal(summary.byZone.gold, 1);
  assert.equal(summary.byZone.regular, 0);
});

test('validateBookingStep catches missing required inputs and passes valid drafts', () => {
  const invalidStep2 = validateBookingStep(2, {
    serviceId: 'wedding',
    planId: 'wed-premium',
    eventDate: '',
    city: '',
    venue: '',
    guestCount: 0,
    customerName: '',
    customerEmail: '',
    customerPhone: '',
    notes: '',
  });
  assert.ok(invalidStep2.eventDate);
  assert.ok(invalidStep2.city);
  assert.ok(invalidStep2.venue);
  assert.ok(invalidStep2.guestCount);

  const invalidPhoneShort = validateBookingStep(3, {
    serviceId: 'wedding',
    planId: 'wed-premium',
    eventDate: '2027-02-14',
    city: 'Chennai',
    venue: 'Taj Coromandel',
    guestCount: 300,
    customerName: 'Ananya Krishnan',
    customerEmail: 'ananya@example.com',
    customerPhone: '984012233',
    notes: '',
  });
  assert.ok(invalidPhoneShort.customerPhone);

  const invalidPhoneLong = validateBookingStep(3, {
    serviceId: 'wedding',
    planId: 'wed-premium',
    eventDate: '2027-02-14',
    city: 'Chennai',
    venue: 'Taj Coromandel',
    guestCount: 300,
    customerName: 'Ananya Krishnan',
    customerEmail: 'ananya@example.com',
    customerPhone: '98401223345',
    notes: '',
  });
  assert.ok(invalidPhoneLong.customerPhone);

  const invalidPhonePrefix = validateBookingStep(3, {
    serviceId: 'wedding',
    planId: 'wed-premium',
    eventDate: '2027-02-14',
    city: 'Chennai',
    venue: 'Taj Coromandel',
    guestCount: 300,
    customerName: 'Ananya Krishnan',
    customerEmail: 'ananya@example.com',
    customerPhone: '+91 98401 22334',
    notes: '',
  });
  assert.ok(invalidPhonePrefix.customerPhone);

  const validStep3 = validateBookingStep(3, {
    serviceId: 'wedding',
    planId: 'wed-premium',
    eventDate: '2027-02-14',
    city: 'Chennai',
    venue: 'Taj Coromandel',
    guestCount: 300,
    customerName: 'Ananya Krishnan',
    customerEmail: 'ananya@example.com',
    customerPhone: '9840122334',
    notes: '',
  });
  assert.deepEqual(validStep3, {});
});

test('validateCheckoutPayment validates UPI and Card payment methods strictly', () => {
  const badUpi = validateCheckoutPayment('upi', {
    holderName: 'Karthik Rao',
    holderEmail: 'karthik@example.com',
    upiId: 'invalid-upi',
    cardName: '',
    cardNumber: '',
    cardExpiry: '',
    cardCvv: '',
  });
  assert.ok(badUpi.upiId);

  const goodUpi = validateCheckoutPayment('upi', {
    holderName: 'Karthik Rao',
    holderEmail: 'karthik@example.com',
    upiId: 'karthik@okhdfcbank',
    cardName: '',
    cardNumber: '',
    cardExpiry: '',
    cardCvv: '',
  });
  assert.deepEqual(goodUpi, {});
});

test('verifyTicketScan returns Entry Allowed then Already Used and handles unknown codes', () => {
  const sampleTickets: TicketOrder[] = [
    {
      id: 'ORD-1',
      ticketCode: 'MMT-2026-8841',
      concertId: 'con-1',
      concertTitle: 'A.R. Rahman Symphony Live',
      artist: 'A.R. Rahman',
      concertDate: '2027-01-24',
      concertTime: '7:00 PM',
      venue: 'Nehru Indoor Stadium',
      city: 'Chennai',
      image: '',
      seatIds: ['A1', 'A2'],
      zones: ['vip'],
      holderName: 'Meera Sundaram',
      holderEmail: 'meera@example.com',
      paymentMethod: 'upi',
      totalPaid: 3150,
      purchasedAt: '2026-12-01',
      scanned: false,
    },
    {
      id: 'ORD-2',
      ticketCode: 'MMT-2026-5102',
      concertId: 'con-1',
      concertTitle: 'A.R. Rahman Symphony Live',
      artist: 'A.R. Rahman',
      concertDate: '2027-01-24',
      concertTime: '7:00 PM',
      venue: 'Nehru Indoor Stadium',
      city: 'Chennai',
      image: '',
      seatIds: ['C4'],
      zones: ['gold'],
      holderName: 'Vikram Nair',
      holderEmail: 'vikram@example.com',
      paymentMethod: 'card',
      totalPaid: 840,
      purchasedAt: '2026-12-02',
      scanned: true,
      scannedAt: '06:42 PM',
    },
  ];

  assert.equal(verifyTicketScan('MMT-2026-8841', sampleTickets).status, 'allowed');
  assert.equal(verifyTicketScan('mmt-2026-5102', sampleTickets).status, 'already_used');
  assert.equal(verifyTicketScan('MMT-9999-0000', sampleTickets).status, 'not_found');
});

test('calculateCountdown breaks remaining time into days, hours, minutes, seconds', () => {
  const now = 1_700_000_000_000;
  const target = now + (2 * 86400 + 3 * 3600 + 15 * 60 + 42) * 1000;
  const parts = calculateCountdown(target, now);
  assert.equal(parts.days, 2);
  assert.equal(parts.hours, 3);
  assert.equal(parts.minutes, 15);
  assert.equal(parts.seconds, 42);
  assert.equal(parts.isExpired, false);
});

test('calculateTravelCustomizationEstimate computes deterministic prices and flags quotation requests', () => {
  const deterministic = calculateTravelCustomizationEstimate({
    basePackagePrice: 5500,
    packageName: 'Economy',
    travellers: 2,
    accommodation: 'standard',
    transportation: 'private-sedan',
    additionalSightseeing: '',
  });
  assert.equal(deterministic.requiresAdminApproval, false);
  assert.equal(deterministic.estimatedPrice, 5500 * 2 + 2000 * 2 + 3500);

  const quotationNeeded = calculateTravelCustomizationEstimate({
    basePackagePrice: 10500,
    packageName: 'Standard',
    travellers: 3,
    accommodation: 'standard',
    transportation: 'private-sedan',
    additionalSightseeing: 'Mudumalai Wildlife Safari',
  });
  assert.equal(quotationNeeded.requiresAdminApproval, true);
  assert.equal(quotationNeeded.estimatedPrice, null);
});

test('verifyPassScan validates both concert tickets and wedding/party/travel event bookings', () => {
  const sampleTickets: TicketOrder[] = [
    {
      id: 'ord-1',
      ticketCode: 'MMT-2026-8841',
      concertId: 'con-ar',
      concertTitle: 'Anirudh Live Arena',
      artist: 'Anirudh Ravichander',
      concertDate: '2026-10-18',
      concertTime: '7:00 PM',
      venue: 'Nehru Indoor Stadium',
      city: 'Chennai',
      image: '/images/service_concert_stage_1796882860812.jpg',
      seatIds: ['A1'],
      zones: ['vip'],
      holderName: 'Aarav',
      holderEmail: 'aarav@example.com',
      paymentMethod: 'upi',
      totalPaid: 2500,
      purchasedAt: '2026-09-01',
      scanned: false,
    },
  ];
  const sampleBookings: Booking[] = [
    {
      id: 'MMB-2026-4201',
      serviceId: 'wedding',
      serviceTitle: 'Wedding Event Decoration',
      planId: 'wed-premium',
      planName: 'Royal Heritage Stage',
      eventDate: '2027-02-14',
      city: 'Madurai',
      venue: 'Meenakshi Convention Palace',
      guestCount: 300,
      customerName: 'Divya',
      customerEmail: 'divya@example.com',
      customerPhone: '8270365531',
      totalAmount: 185000,
      advanceAmount: 55500,
      status: 'confirmed',
      createdAt: '2026-12-10',
    },
    {
      id: 'MMB-2026-4202',
      serviceId: 'travel',
      serviceTitle: 'Curated Travelling Packages',
      planId: 'ooty-luxury',
      planName: 'Ooty · Luxury',
      eventDate: '2027-03-01',
      city: 'Ooty',
      venue: 'Ooty Heritage Resort',
      guestCount: 4,
      customerName: 'Surya',
      customerEmail: 'surya@example.com',
      customerPhone: '8270365531',
      totalAmount: 66000,
      advanceAmount: 19800,
      status: 'confirmed',
      createdAt: '2026-12-10',
      checkedIn: true,
      checkedInAt: '10:15 AM',
    },
  ];

  assert.equal(extractPassCode('{"code":"mmb-2026-4201"}'), 'MMB-2026-4201');
  const ticketRes = verifyPassScan('MMT-2026-8841', sampleTickets, sampleBookings);
  assert.equal(ticketRes.status, 'allowed');
  assert.equal(ticketRes.kind, 'ticket');

  const bookingRes = verifyPassScan('mmb-2026-4201', sampleTickets, sampleBookings);
  assert.equal(bookingRes.status, 'allowed');
  assert.equal(bookingRes.kind, 'booking');
  assert.equal(bookingRes.booking?.city, 'Madurai');

  const duplicateBookingRes = verifyPassScan('MMB-2026-4202', sampleTickets, sampleBookings);
  assert.equal(duplicateBookingRes.status, 'already_used');
  assert.equal(duplicateBookingRes.kind, 'booking');
});

test('calculateServiceCustomizationEstimate separates fixed additional charges and requires quote for celebrity/custom specs', () => {
  const deterministic = calculateServiceCustomizationEstimate({
    basePackagePrice: 19999,
    selectedAddons: [
      { id: 'wed-addon-flowers', name: 'Additional Flower Arrangements', price: 6500, requiresQuote: false },
      { id: 'wed-addon-lighting', name: 'Lighting Arrangements', price: 7500, requiresQuote: false },
    ],
    customNotes: '',
  });
  assert.equal(deterministic.additionalChargesTotal, 14000);
  assert.equal(deterministic.requiresAdminApproval, false);
  assert.equal(deterministic.estimatedPrice, 33999);

  const celebrityQuote = calculateServiceCustomizationEstimate({
    basePackagePrice: 150000,
    selectedAddons: [
      { id: 'con-addon-band', name: 'Request Live Music Band', price: 28000, requiresQuote: false },
      { id: 'con-addon-celebrity', name: 'Celebrity Artist', price: null, requiresQuote: true },
    ],
    requestedArtistOrDirector: 'A.R. Rahman',
  });
  assert.equal(celebrityQuote.additionalChargesTotal, 28000);
  assert.equal(celebrityQuote.requiresAdminApproval, true);
  assert.equal(celebrityQuote.estimatedPrice, null);
});
