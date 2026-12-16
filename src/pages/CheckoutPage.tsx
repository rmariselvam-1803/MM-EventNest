import { useMemo, useState } from 'react';
import { ArrowLeft, CreditCard, Lock, Smartphone, CheckCircle2 } from 'lucide-react';
import type { ConcertEvent, PaymentInput, SeatZone, TicketOrder } from '../types';
import { calculateSeatsSummary, validateCheckoutPayment } from '../utils/bookingLogic';
import { formatDisplayDate, formatINR } from '../utils/format';

interface CheckoutPageProps {
  concert: ConcertEvent;
  selectedSeatIds: string[];
  defaultHolderName?: string;
  defaultHolderEmail?: string;
  onBackToSeats: () => void;
  onCompletePurchase: (order: TicketOrder) => void;
}

const UPI_APPS = [
  { name: 'Google Pay', suffix: '@okicici' },
  { name: 'PhonePe', suffix: '@ybl' },
  { name: 'Paytm UPI', suffix: '@paytm' },
];

export function CheckoutPage({
  concert,
  selectedSeatIds,
  defaultHolderName = '',
  defaultHolderEmail = '',
  onBackToSeats,
  onCompletePurchase,
}: CheckoutPageProps) {
  const [method, setMethod] = useState<'upi' | 'card'>('upi');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [form, setForm] = useState<PaymentInput>({
    holderName: defaultHolderName,
    holderEmail: defaultHolderEmail,
    upiId: '',
    cardName: '',
    cardNumber: '',
    cardExpiry: '',
    cardCvv: '',
  });

  const summary = useMemo(
    () => calculateSeatsSummary(selectedSeatIds, concert.seats),
    [selectedSeatIds, concert.seats]
  );

  const handlePay = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateCheckoutPayment(method, form);
    if (Object.keys(validation).length > 0) {
      setErrors(validation);
      return;
    }
    setErrors({});

    const seatMap = new Map(concert.seats.map((s) => [s.id, s]));
    const zones = Array.from(
      new Set(
        selectedSeatIds
          .map((id) => seatMap.get(id)?.zone)
          .filter((z): z is SeatZone => Boolean(z))
      )
    );

    const codeNum = Math.floor(1000 + Math.random() * 8999);
    const order: TicketOrder = {
      id: `TKT-${Date.now().toString().slice(-4)}`,
      ticketCode: `MMT-2026-${codeNum}`,
      concertId: concert.id,
      concertTitle: concert.title,
      artist: concert.artist,
      concertDate: concert.date,
      concertTime: concert.time,
      venue: concert.venue,
      city: concert.city,
      image: concert.image,
      seatIds: [...selectedSeatIds],
      zones,
      holderName: form.holderName.trim(),
      holderEmail: form.holderEmail.trim(),
      paymentMethod: method,
      totalPaid: summary.total,
      purchasedAt: new Date().toISOString().slice(0, 10),
      scanned: false,
    };

    onCompletePurchase(order);
  };

  return (
    <div className="bg-[#FAF8F5] min-h-screen pb-20">
      <section className="hero-gradient text-white py-10">
        <div className="max-w-5xl mx-auto px-4 sm:px-6">
          <button
            type="button"
            onClick={onBackToSeats}
            className="inline-flex items-center gap-2 text-sm text-white/80 hover:text-[#F5B841] mb-3 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Modify Seats
          </button>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold">Secure Ticket Checkout</h1>
          <p className="text-sm text-white/80 mt-1">
            Instant QR pass generation upon completion · {concert.title}
          </p>
        </div>
      </section>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Payment Form */}
          <form
            onSubmit={handlePay}
            noValidate
            className="lg:col-span-7 bg-white rounded-3xl p-6 sm:p-8 luxury-shadow border border-[#1E1B4B]/8 space-y-6"
          >
            {/* Attendee Info */}
            <div className="space-y-4">
              <h2 className="font-serif text-xl font-bold text-[#1E1B4B]">
                Attendee Details
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="holder-name"
                    className="block text-sm font-medium text-[#1E1B4B] mb-1.5"
                  >
                    Attendee Full Name *
                  </label>
                  <input
                    id="holder-name"
                    type="text"
                    placeholder="e.g. Aarav Subramanian"
                    value={form.holderName}
                    onChange={(e) => setForm((p) => ({ ...p, holderName: e.target.value }))}
                    className="w-full px-4 py-3 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B] focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
                  />
                  {errors.holderName && (
                    <p className="text-xs text-[#DC2626] mt-1">{errors.holderName}</p>
                  )}
                </div>
                <div>
                  <label
                    htmlFor="holder-email"
                    className="block text-sm font-medium text-[#1E1B4B] mb-1.5"
                  >
                    Email for E-Ticket *
                  </label>
                  <input
                    id="holder-email"
                    type="email"
                    placeholder="aarav@example.com"
                    value={form.holderEmail}
                    onChange={(e) => setForm((p) => ({ ...p, holderEmail: e.target.value }))}
                    className="w-full px-4 py-3 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B] focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
                  />
                  {errors.holderEmail && (
                    <p className="text-xs text-[#DC2626] mt-1">{errors.holderEmail}</p>
                  )}
                </div>
              </div>
            </div>

            {/* Payment Method Tabs */}
            <div className="pt-4 border-t border-[#1E1B4B]/8 space-y-5">
              <h2 className="font-serif text-xl font-bold text-[#1E1B4B]">
                Select Payment Method
              </h2>

              <div
                className="grid grid-cols-2 gap-3 p-1.5 rounded-2xl bg-[#FAF8F5] border border-[#1E1B4B]/10"
                role="tablist"
                aria-label="Payment method"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={method === 'upi'}
                  onClick={() => {
                    setMethod('upi');
                    setErrors({});
                  }}
                  className={`py-3 px-4 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all ${
                    method === 'upi'
                      ? 'bg-[#1E1B4B] text-[#F5B841] shadow-sm'
                      : 'text-[#64748B] hover:text-[#1E1B4B]'
                  }`}
                >
                  <Smartphone className="w-4 h-4" aria-hidden="true" />
                  UPI Instant Pay
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={method === 'card'}
                  onClick={() => {
                    setMethod('card');
                    setErrors({});
                  }}
                  className={`py-3 px-4 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all ${
                    method === 'card'
                      ? 'bg-[#1E1B4B] text-[#F5B841] shadow-sm'
                      : 'text-[#64748B] hover:text-[#1E1B4B]'
                  }`}
                >
                  <CreditCard className="w-4 h-4" aria-hidden="true" />
                  Credit / Debit Card
                </button>
              </div>

              {method === 'upi' ? (
                <div className="space-y-4">
                  <div>
                    <label
                      htmlFor="upi-id"
                      className="block text-sm font-medium text-[#1E1B4B] mb-1.5"
                    >
                      UPI ID *
                    </label>
                    <input
                      id="upi-id"
                      type="text"
                      placeholder="yourname@okicici"
                      value={form.upiId}
                      onChange={(e) => setForm((p) => ({ ...p, upiId: e.target.value }))}
                      className="w-full px-4 py-3 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B] focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
                    />
                    {errors.upiId && <p className="text-xs text-[#DC2626] mt-1">{errors.upiId}</p>}
                  </div>

                  <div>
                    <p className="text-xs text-[#64748B] mb-2">Quick-fill UPI handle:</p>
                    <div className="flex flex-wrap gap-2">
                      {UPI_APPS.map((app) => (
                        <button
                          key={app.name}
                          type="button"
                          onClick={() => {
                            const handleBase =
                              form.holderName.trim().toLowerCase().replace(/\s+/g, '') || 'guest';
                            setForm((p) => ({ ...p, upiId: `${handleBase}${app.suffix}` }));
                          }}
                          className="px-3.5 py-2 rounded-xl border border-[#1E1B4B]/12 bg-[#FAF8F5] hover:border-[#4C1D95] text-xs font-medium text-[#1E1B4B] transition-colors"
                        >
                          {app.name} ({app.suffix})
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <label
                      htmlFor="card-name"
                      className="block text-sm font-medium text-[#1E1B4B] mb-1.5"
                    >
                      Name on Card *
                    </label>
                    <input
                      id="card-name"
                      type="text"
                      placeholder="AARAV SUBRAMANIAN"
                      value={form.cardName}
                      onChange={(e) => setForm((p) => ({ ...p, cardName: e.target.value }))}
                      className="w-full px-4 py-3 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B] focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
                    />
                    {errors.cardName && (
                      <p className="text-xs text-[#DC2626] mt-1">{errors.cardName}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="card-number"
                      className="block text-sm font-medium text-[#1E1B4B] mb-1.5"
                    >
                      Card Number *
                    </label>
                    <input
                      id="card-number"
                      type="text"
                      inputMode="numeric"
                      placeholder="4532 1190 8821 4012"
                      value={form.cardNumber}
                      onChange={(e) => setForm((p) => ({ ...p, cardNumber: e.target.value }))}
                      className="w-full px-4 py-3 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
                    />
                    {errors.cardNumber && (
                      <p className="text-xs text-[#DC2626] mt-1">{errors.cardNumber}</p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="card-expiry"
                        className="block text-sm font-medium text-[#1E1B4B] mb-1.5"
                      >
                        Expiry (MM/YY) *
                      </label>
                      <input
                        id="card-expiry"
                        type="text"
                        placeholder="08/29"
                        value={form.cardExpiry}
                        onChange={(e) => setForm((p) => ({ ...p, cardExpiry: e.target.value }))}
                        className="w-full px-4 py-3 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
                      />
                      {errors.cardExpiry && (
                        <p className="text-xs text-[#DC2626] mt-1">{errors.cardExpiry}</p>
                      )}
                    </div>
                    <div>
                      <label
                        htmlFor="card-cvv"
                        className="block text-sm font-medium text-[#1E1B4B] mb-1.5"
                      >
                        CVV *
                      </label>
                      <input
                        id="card-cvv"
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        placeholder="•••"
                        value={form.cardCvv}
                        onChange={(e) => setForm((p) => ({ ...p, cardCvv: e.target.value }))}
                        className="w-full px-4 py-3 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
                      />
                      {errors.cardCvv && (
                        <p className="text-xs text-[#DC2626] mt-1">{errors.cardCvv}</p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <button
              type="submit"
              className="w-full btn-gold py-4 px-6 rounded-2xl text-base font-semibold inline-flex items-center justify-center gap-2"
            >
              <Lock className="w-4 h-4" aria-hidden="true" />
              Pay {formatINR(summary.total)} &amp; Issue QR Tickets
            </button>
          </form>

          {/* Order Summary Sidebar */}
          <aside className="lg:col-span-5 bg-white rounded-3xl p-6 luxury-shadow border border-[#1E1B4B]/8 space-y-5">
            <div className="pb-4 border-b border-[#1E1B4B]/8">
              <p className="text-xs font-semibold text-[#4C1D95]">Order Summary</p>
              <h3 className="font-serif text-xl font-bold text-[#1E1B4B] mt-1">
                {concert.title}
              </h3>
              <p className="text-xs text-[#64748B] mt-1">
                {formatDisplayDate(concert.date)} · {concert.time} · {concert.venue}
              </p>
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Selected Seats</span>
                <span className="font-semibold text-[#1E1B4B]">{selectedSeatIds.join(', ')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Seat Subtotal ({summary.count})</span>
                <span className="tabular-nums text-[#1E1B4B]">{formatINR(summary.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Convenience Fee</span>
                <span className="tabular-nums text-[#1E1B4B]">
                  {formatINR(summary.convenienceFee)}
                </span>
              </div>
              <div className="pt-3 border-t border-[#1E1B4B]/10 flex justify-between items-baseline">
                <span className="font-semibold text-[#1E1B4B]">Grand Total</span>
                <span className="font-serif text-3xl font-bold text-[#1E1B4B] tabular-nums">
                  {formatINR(summary.total)}
                </span>
              </div>
            </div>

            <div className="rounded-2xl bg-[#FAF8F5] p-4 flex items-start gap-2.5 text-xs text-[#64748B]">
              <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Your scannable QR e-tickets will appear immediately in <strong>My Tickets</strong>{' '}
                and can be verified at the venue gate.
              </span>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
