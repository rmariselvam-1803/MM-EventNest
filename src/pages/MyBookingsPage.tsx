import { useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  Users,
  XCircle,
} from 'lucide-react';
import type { Booking, BookingStatus, RoutePage } from '../types';
import { formatDisplayDate, formatINR } from '../utils/format';

interface MyBookingsPageProps {
  bookings: Booking[];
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
  onCancelBooking,
  onNavigate,
}: MyBookingsPageProps) {
  const [filter, setFilter] = useState<'all' | BookingStatus>('all');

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
      </section>

      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 space-y-6">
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

                    {booking.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => onCancelBooking(booking.id)}
                        className="px-4 py-2 rounded-xl text-xs font-semibold text-[#DC2626] border border-[#DC2626]/25 hover:bg-[#DC2626]/8 transition-colors self-start sm:self-auto"
                      >
                        Cancel Request
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
