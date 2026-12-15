import { useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Lock,
  MapPin,
  QrCode,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import type { Booking, BookingStatus, RoutePage, UserAccount } from '../types';
import { formatDisplayDate, formatINR } from '../utils/format';
import { QRCodeGraphic, downloadQRCodePng } from '../components/QRCodeGraphic';
import { VenueMapModal } from '../components/VenueMapModal';

interface MyBookingsPageProps {
  bookings: Booking[];
  currentUser?: UserAccount | null;
  onCancelBooking: (bookingId: string) => void;
  onNavigate: (page: RoutePage) => void;
}

const STATUS_STYLE: Record<
  BookingStatus,
  { label: string; badgeClass: string; Icon: typeof CheckCircle2 }
> = {
  confirmed: {
    label: 'Confirmed',
    badgeClass: 'bg-[#16A34A]/12 text-[#16A34A] border-[#16A34A]/25',
    Icon: CheckCircle2,
  },
  pending: {
    label: 'Pending Approval',
    badgeClass: 'bg-[#F59E0B]/15 text-[#B45309] border-[#F59E0B]/30',
    Icon: Clock,
  },
  cancelled: {
    label: 'Cancelled',
    badgeClass: 'bg-[#DC2626]/12 text-[#DC2626] border-[#DC2626]/25',
    Icon: XCircle,
  },
};

export function MyBookingsPage({
  bookings,
  currentUser = null,
  onCancelBooking,
  onNavigate,
}: MyBookingsPageProps) {
  const [filter, setFilter] = useState<'all' | BookingStatus>('all');
  const [inspectBooking, setInspectBooking] = useState<Booking | null>(null);
  const [mapBooking, setMapBooking] = useState<Booking | null>(null);

  const filtered =
    filter === 'all' ? bookings : bookings.filter((b) => b.status === filter);

  return (
    <div className="bg-[#FAF8F5] min-h-screen pb-20">
      <section className="hero-gradient text-white py-14">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-[#F5B841]">Reservation History</p>
            <h1 className="font-serif text-4xl font-bold mt-1">My Event Bookings</h1>
            <p className="text-sm text-white/80 mt-2">
              Track confirmation statuses, 30% advance receipts, and event timelines.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('book')}
            className="btn-gold px-6 py-3 rounded-xl text-sm font-semibold whitespace-nowrap self-start sm:self-auto"
          >
            New Event Booking
          </button>
        </div>
        {inspectBooking && (
          <>
            {/* existing modal rendered below */}
          </>
        )}
          </>
        )}
      </section>

      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 space-y-6">
        {!currentUser ? (
          <div className="bg-white rounded-3xl p-12 text-center luxury-shadow border border-[#1E1B4B]/8 space-y-4">
            <Lock className="w-10 h-10 text-[#4C1D95]/60 mx-auto" aria-hidden="true" />
            <h2 className="font-serif text-2xl font-bold text-[#1E1B4B]">
              Sign In to View Your Event Bookings
            </h2>
            <p className="text-sm text-[#64748B] max-w-md mx-auto">
              Sign in with your guest email to track reservations, advance receipts, and event QR passes.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('auth')}
                className="btn-gold px-7 py-3 rounded-xl text-sm font-semibold"
              >
                Sign In / Create Account
              </button>
              <button
                type="button"
                onClick={() => onNavigate('services')}
                className="px-6 py-3 rounded-xl border border-[#1E1B4B]/15 text-sm font-semibold text-[#1E1B4B] hover:bg-[#FAF8F5]"
              >
                Explore Services
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Filter Tabs */}
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter bookings by status">
          {(['all', 'confirmed', 'pending', 'cancelled'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={filter === tab}
              onClick={() => setFilter(tab)}
              className={`px-4 py-2 rounded-xl text-sm font-medium capitalize transition-colors ${
                filter === tab
                  ? 'bg-[#1E1B4B] text-[#F5B841]'
                  : 'bg-white text-[#64748B] border border-[#1E1B4B]/10 hover:text-[#1E1B4B]'
              }`}
            >
              {tab === 'all' ? `All (${bookings.length})` : tab}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <div className="bg-white rounded-3xl p-12 text-center luxury-shadow border border-[#1E1B4B]/8">
            <h2 className="font-serif text-2xl font-bold text-[#1E1B4B]">No bookings found</h2>
            <p className="text-sm text-[#64748B] mt-2">
              Explore our wedding, travel, concert, party, and photography packages to reserve your
              event.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('services')}
              className="mt-5 btn-gold px-6 py-3 rounded-xl text-sm font-semibold"
            >
              Explore Services
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            {filtered.map((booking) => {
              const statusMeta = STATUS_STYLE[booking.status];
              const StatusIcon = statusMeta.Icon;

              return (
                <article
                  key={booking.id}
                  className="bg-white rounded-3xl p-6 sm:p-7 luxury-shadow border border-[#1E1B4B]/8 space-y-5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-mono text-[#64748B]">{booking.id}</p>
                      <h2 className="font-serif text-2xl font-bold text-[#1E1B4B] mt-0.5">
                        {booking.serviceTitle}{' '}
                        <span className="text-[#4C1D95] font-normal">· {booking.planName}</span>
                      </h2>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold border self-start whitespace-nowrap ${statusMeta.badgeClass}`}
                    >
                      <StatusIcon className="w-3.5 h-3.5" aria-hidden="true" />
                      {statusMeta.label}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm text-[#1E293B] bg-[#FAF8F5] rounded-2xl p-4">
                    <div className="flex items-start gap-2.5">
                      <Calendar className="w-4 h-4 text-[#4C1D95] mt-0.5 shrink-0" aria-hidden="true" />
                      <div>
                        <p className="text-xs text-[#64748B]">Event Date</p>
                        <p className="font-medium">{formatDisplayDate(booking.eventDate)}</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <MapPin className="w-4 h-4 text-[#4C1D95] mt-0.5 shrink-0" aria-hidden="true" />
                      <div>
                        <p className="text-xs text-[#64748B]">Venue &amp; City</p>
                        <p className="font-medium">
                          {booking.venue}, {booking.city}
                        </p>
                        <button
                          type="button"
                          onClick={() => setMapBooking(booking)}
                          className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[#4C1D95] hover:underline"
                        >
                          View Location on Map
                        </button>
                      </div>
                    </div>
                    <div className="flex items-start gap-2.5">
                      <Users className="w-4 h-4 text-[#4C1D95] mt-0.5 shrink-0" aria-hidden="true" />
                      <div>
                        <p className="text-xs text-[#64748B]">Guests / Travelers</p>
                        <p className="font-medium tabular-nums">{booking.guestCount}</p>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-[#1E1B4B]/8">
                    <div className="flex flex-wrap items-center gap-6 text-sm">
                      <div>
                        <p className="text-xs text-[#64748B]">Total Package</p>
                        <p className="font-serif text-xl font-bold text-[#1E1B4B] tabular-nums">
                          {formatINR(booking.totalAmount)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-[#64748B]">30% Advance</p>
                        <p className="font-semibold text-[#16A34A] tabular-nums">
                          {formatINR(booking.advanceAmount)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-[#64748B]">Booked By</p>
                        <p className="font-medium text-[#1E293B]">{booking.customerName}</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
                      {booking.checkedIn && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#059669]/12 px-3 py-1.5 text-xs font-semibold text-[#059669]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Checked In {booking.checkedInAt ? `· ${booking.checkedInAt}` : ''}
                        </span>
                      )}
                      {booking.status !== 'cancelled' && (
                        <button
                          type="button"
                          onClick={() => setInspectBooking(booking)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#1E1B4B] text-[#F5B841] hover:bg-[#312E81] transition-colors"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          QR Check-In Pass
                        </button>
                      )}
                      {booking.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => onCancelBooking(booking.id)}
                          className="px-4 py-2 rounded-xl text-xs font-semibold text-[#DC2626] border border-[#DC2626]/25 hover:bg-[#DC2626]/8 transition-colors"
                        >
                          Cancel Request
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
          </>
        )}
      </section>

      {inspectBooking && (
        <div
          className="fixed inset-0 z-50 bg-[#1E1B4B]/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Booking QR Pass ${inspectBooking.id}`}
          onClick={() => setInspectBooking(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="hero-gradient p-6 text-white flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-[#F5B841]">MM EventNest Event Pass</p>
                <h3 className="font-serif text-2xl font-bold mt-1">{inspectBooking.serviceTitle}</h3>
                <p className="text-xs text-white/80 mt-1">
                  {inspectBooking.planName} &bull; {formatDisplayDate(inspectBooking.eventDate)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectBooking(null)}
                aria-label="Close booking QR pass"
                className="p-1.5 rounded-lg hover:bg-white/15"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 flex flex-col items-center text-center space-y-4">
              <QRCodeGraphic value={inspectBooking.id} size={184} className="shadow-sm" />
              <p className="font-mono text-lg font-bold text-[#1E1B4B] tracking-wider">
                {inspectBooking.id}
              </p>
              <div className="w-full rounded-2xl bg-[#FAF8F5] p-4 text-left text-xs space-y-2">
                <div className="flex justify-between gap-3">
                  <span className="text-[#64748B]">Client</span>
                  <span className="font-semibold text-[#1E1B4B]">{inspectBooking.customerName}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-[#64748B]">Guests / Travellers</span>
                  <span className="font-semibold text-[#4C1D95]">{inspectBooking.guestCount}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-[#64748B]">Location</span>
                  <span className="font-medium text-[#1E1B4B] text-right">
                    {inspectBooking.venue}, {inspectBooking.city}
                  </span>
                </div>
              </div>
              <div className="w-full flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    void downloadQRCodePng(inspectBooking.id, `${inspectBooking.id}.png`)
                  }
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#1E1B4B]/15 bg-[#FAF8F5] py-3 text-xs font-semibold text-[#1E1B4B] hover:border-[#4C1D95]"
                >
                  <Download className="w-4 h-4" />
                  Download PNG
                </button>
                <button
                  type="button"
                  onClick={() => setInspectBooking(null)}
                  className="flex-1 btn-gold py-3 rounded-xl text-xs font-semibold"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <VenueMapModal
        isOpen={Boolean(mapBooking)}
        title={mapBooking?.venue || 'Event Venue'}
        subtitle={mapBooking ? `${mapBooking.serviceTitle} • ${mapBooking.city}` : undefined}
        query={mapBooking ? `${mapBooking.venue}, ${mapBooking.city}` : ''}
        onClose={() => setMapBooking(null)}
      />
    </div>
  );
}
