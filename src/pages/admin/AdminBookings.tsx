import { useState } from 'react';
import { CalendarCheck2, Check, Music, QrCode, Search, Ticket, Trash2, X } from 'lucide-react';
import type { Booking, BookingStatus, TicketOrder } from '../../types';
import { formatDisplayDate, formatINR } from '../../utils/format';

interface AdminBookingsProps {
  bookings: Booking[];
  tickets?: TicketOrder[];
  onUpdateStatus: (bookingId: string, status: BookingStatus) => void;
  onDeleteBooking: (bookingId: string) => void;
  onDeleteTicket?: (ticketId: string) => void;
  onCheckInTicket?: (ticketCode: string) => void;
}

export function AdminBookings({
  bookings,
  tickets = [],
  onUpdateStatus,
  onDeleteBooking,
  onDeleteTicket = () => {},
  onCheckInTicket,
}: AdminBookingsProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'services' | 'concerts'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | BookingStatus>('all');

  const q = search.trim().toLowerCase();

  const filteredBookings = bookings.filter((b) => {
    const matchesStatus = statusFilter === 'all' || b.status === statusFilter;
    const matchesSearch =
      !q ||
      b.id.toLowerCase().includes(q) ||
      b.customerName.toLowerCase().includes(q) ||
      b.customerEmail.toLowerCase().includes(q) ||
      b.serviceTitle.toLowerCase().includes(q) ||
      b.city.toLowerCase().includes(q) ||
      b.venue.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  const filteredTickets = tickets.filter((t) => {
    const matchesSearch =
      !q ||
      t.id.toLowerCase().includes(q) ||
      t.ticketCode.toLowerCase().includes(q) ||
      t.holderName.toLowerCase().includes(q) ||
      t.holderEmail.toLowerCase().includes(q) ||
      t.concertTitle.toLowerCase().includes(q) ||
      t.artist.toLowerCase().includes(q) ||
      t.city.toLowerCase().includes(q) ||
      t.venue.toLowerCase().includes(q);
    return matchesSearch;
  });

  const showServicesSection = categoryFilter === 'all' || categoryFilter === 'services';
  const showConcertsSection = categoryFilter === 'all' || categoryFilter === 'concerts';

  return (
    <div className="space-y-6">
      {/* Category & Status Filters + Unified Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex flex-wrap gap-1.5 bg-white p-1.5 rounded-2xl border border-[#1E1B4B]/10"
            role="tablist"
            aria-label="Booking type filter"
          >
            <button
              type="button"
              role="tab"
              aria-selected={categoryFilter === 'all'}
              onClick={() => setCategoryFilter('all')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                categoryFilter === 'all'
                  ? 'bg-[#1E1B4B] text-[#F5B841]'
                  : 'text-[#64748B] hover:text-[#1E1B4B]'
              }`}
            >
              All Bookings ({bookings.length + tickets.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={categoryFilter === 'concerts'}
              onClick={() => setCategoryFilter('concerts')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                categoryFilter === 'concerts'
                  ? 'bg-[#1E1B4B] text-[#F5B841]'
                  : 'text-[#64748B] hover:text-[#1E1B4B]'
              }`}
            >
              <Ticket className="w-3.5 h-3.5" aria-hidden="true" />
              Concert Tickets ({tickets.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={categoryFilter === 'services'}
              onClick={() => setCategoryFilter('services')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                categoryFilter === 'services'
                  ? 'bg-[#1E1B4B] text-[#F5B841]'
                  : 'text-[#64748B] hover:text-[#1E1B4B]'
              }`}
            >
              <CalendarCheck2 className="w-3.5 h-3.5" aria-hidden="true" />
              Event Services ({bookings.length})
            </button>
          </div>

          {showServicesSection && (
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter service booking status">
              {(['all', 'pending', 'confirmed', 'cancelled'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={statusFilter === tab}
                  onClick={() => setStatusFilter(tab)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold capitalize transition-colors ${
                    statusFilter === tab
                      ? 'bg-[#4C1D95] text-white'
                      : 'bg-white text-[#64748B] border border-[#1E1B4B]/10 hover:text-[#1E1B4B]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="relative w-full lg:w-72">
          <Search
            className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <label htmlFor="admin-booking-search" className="sr-only">
            Search bookings and concert tickets
          </label>
          <input
            id="admin-booking-search"
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search client, ticket code, city..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-[#1E1B4B]/15 text-sm text-[#1E1B4B] focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
          />
        </div>
      </div>

      {/* Concert Ticket Bookings Table */}
      {showConcertsSection && (
        <div className="bg-white rounded-3xl luxury-shadow border border-[#1E1B4B]/8 overflow-hidden">
          <div className="px-6 py-4 bg-[#FAF8F5] border-b border-[#1E1B4B]/10 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-[#4C1D95]/10 text-[#4C1D95] flex items-center justify-center">
                <Music className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-serif text-base font-bold text-[#1E1B4B]">
                  Concert Ticket Bookings
                </h2>
                <p className="text-xs text-[#64748B]">
                  Live arena passes issued from Concert Seat Checkout
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold text-[#4C1D95] bg-[#EDE9FE] px-3 py-1 rounded-full">
              {filteredTickets.length} Ticket {filteredTickets.length === 1 ? 'Order' : 'Orders'}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#FAF8F5]/70 border-b border-[#1E1B4B]/10 text-xs text-[#64748B]">
                  <th className="py-3.5 px-5 font-semibold">Ticket Code / ID</th>
                  <th className="py-3.5 px-4 font-semibold">Attendee</th>
                  <th className="py-3.5 px-4 font-semibold">Concert &amp; Seats</th>
                  <th className="py-3.5 px-4 font-semibold">Show Date &amp; Venue</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Amount Paid</th>
                  <th className="py-3.5 px-4 font-semibold">Gate Status</th>
                  <th className="py-3.5 px-5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E1B4B]/8">
                {filteredTickets.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-sm text-[#64748B]">
                      {tickets.length === 0
                        ? 'No concert ticket bookings yet. Concert tickets booked by guests will appear here.'
                        : 'No concert tickets match your current search.'}
                    </td>
                  </tr>
                ) : (
                  filteredTickets.map((t) => (
                    <tr key={t.id} className="hover:bg-[#FAF8F5]/60">
                      <td className="py-4 px-5 whitespace-nowrap">
                        <p className="font-mono text-xs font-bold text-[#4C1D95]">{t.ticketCode}</p>
                        <p className="font-mono text-[11px] text-[#64748B]">{t.id}</p>
                      </td>
                      <td className="py-4 px-4">
                        <p className="font-semibold text-[#1E1B4B]">{t.holderName}</p>
                        <p className="text-xs text-[#64748B]">{t.holderEmail}</p>
                      </td>
                      <td className="py-4 px-4">
                        <p className="font-medium text-[#1E293B]">{t.concertTitle}</p>
                        <p className="text-xs text-[#4C1D95] font-medium">
                          Seats: {t.seatIds.join(', ')} ({t.zones.map((z) => z.toUpperCase()).join('/')})
                        </p>
                      </td>
                      <td className="py-4 px-4">
                        <p className="text-xs font-medium text-[#1E1B4B] whitespace-nowrap">
                          {formatDisplayDate(t.concertDate)} · {t.concertTime}
                        </p>
                        <p className="text-xs text-[#64748B]">
                          {t.venue}, {t.city}
                        </p>
                      </td>
                      <td className="py-4 px-4 text-right tabular-nums whitespace-nowrap">
                        <p className="font-semibold text-[#1E1B4B]">{formatINR(t.totalPaid)}</p>
                        <p className="text-[11px] uppercase text-[#64748B]">{t.paymentMethod}</p>
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        <span
                          className={`inline-block px-3 py-1 rounded-full text-xs font-semibold ${
                            t.scanned
                              ? 'bg-[#16A34A]/12 text-[#16A34A]'
                              : 'bg-[#EDE9FE] text-[#4C1D95]'
                          }`}
                        >
                          {t.scanned ? `Checked-In (${t.scannedAt || 'Gate'})` : 'Confirmed Pass'}
                        </span>
                      </td>
                      <td className="py-4 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {onCheckInTicket && (
                            <button
                              type="button"
                              disabled={t.scanned}
                              onClick={() => onCheckInTicket(t.ticketCode)}
                              aria-label={`Check in ticket ${t.ticketCode}`}
                              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#4C1D95] text-white hover:bg-[#3B0764] disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center gap-1 transition-colors"
                            >
                              <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                              {t.scanned ? 'Checked-In' : 'Check In'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteTicket(t.id)}
                            aria-label={`Delete ticket ${t.id}`}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#DC2626]/10 text-[#DC2626] hover:bg-[#DC2626] hover:text-white inline-flex items-center gap-1 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Event Service Bookings Table */}
      {showServicesSection && (
        <div className="bg-white rounded-3xl luxury-shadow border border-[#1E1B4B]/8 overflow-hidden">
          <div className="px-6 py-4 bg-[#FAF8F5] border-b border-[#1E1B4B]/10 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-[#1E1B4B]/10 text-[#1E1B4B] flex items-center justify-center">
                <CalendarCheck2 className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-serif text-base font-bold text-[#1E1B4B]">
                  Event &amp; Service Bookings
                </h2>
                <p className="text-xs text-[#64748B]">
                  Weddings, parties, photography, corporate events &amp; curated travel bookings
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold text-[#1E1B4B] bg-white border border-[#1E1B4B]/10 px-3 py-1 rounded-full">
              {filteredBookings.length} {filteredBookings.length === 1 ? 'Booking' : 'Bookings'}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#FAF8F5]/70 border-b border-[#1E1B4B]/10 text-xs text-[#64748B]">
                  <th className="py-3.5 px-5 font-semibold">Booking ID</th>
                  <th className="py-3.5 px-4 font-semibold">Customer</th>
                  <th className="py-3.5 px-4 font-semibold">Service &amp; Plan</th>
                  <th className="py-3.5 px-4 font-semibold">Event &amp; Venue</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Total / Advance</th>
                  <th className="py-3.5 px-4 font-semibold">Status</th>
                  <th className="py-3.5 px-5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E1B4B]/8">
                {filteredBookings.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-sm text-[#64748B]">
                      {bookings.length === 0
                        ? 'No event service bookings yet. Bookings placed on the website will appear here.'
                        : 'No event bookings match your current filter.'}
                    </td>
                  </tr>
                ) : (
                  filteredBookings.map((b) => (
                    <tr key={b.id} className="hover:bg-[#FAF8F5]/60">
                      <td className="py-4 px-5 font-mono text-xs text-[#64748B] whitespace-nowrap">
                        {b.id}
                      </td>
                      <td className="py-4 px-4">
                        <p className="font-semibold text-[#1E1B4B]">{b.customerName}</p>
                        <p className="text-xs text-[#64748B]">
                          {b.customerPhone}
                          {b.customerEmail ? ` · ${b.customerEmail}` : ''}
                        </p>
                      </td>
                      <td className="py-4 px-4">
                        <p className="font-medium text-[#1E293B]">{b.serviceTitle}</p>
                        <p className="text-xs text-[#4C1D95] font-medium">{b.planName}</p>
                      </td>
                      <td className="py-4 px-4">
                        <p className="text-xs font-medium text-[#1E1B4B] whitespace-nowrap">
                          {formatDisplayDate(b.eventDate)}
                        </p>
                        <p className="text-xs text-[#64748B]">
                          {b.venue}, {b.city}
                        </p>
                      </td>
                      <td className="py-4 px-4 text-right tabular-nums whitespace-nowrap">
                        <p className="font-semibold text-[#1E1B4B]">{formatINR(b.totalAmount)}</p>
                        <p className="text-xs text-[#16A34A]">Adv: {formatINR(b.advanceAmount)}</p>
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        <span
                          className={`inline-block px-3 py-1 rounded-full text-xs font-semibold capitalize ${
                            b.status === 'confirmed'
                              ? 'bg-[#16A34A]/12 text-[#16A34A]'
                              : b.status === 'pending'
                              ? 'bg-[#F59E0B]/15 text-[#B45309]'
                              : 'bg-[#DC2626]/12 text-[#DC2626]'
                          }`}
                        >
                          {b.status}
                        </span>
                      </td>
                      <td className="py-4 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={b.status === 'confirmed'}
                            onClick={() => onUpdateStatus(b.id, 'confirmed')}
                            aria-label={`Confirm booking ${b.id}`}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#16A34A] text-white hover:bg-[#15803D] disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center gap-1 transition-colors"
                          >
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            Confirm
                          </button>
                          <button
                            type="button"
                            disabled={b.status === 'cancelled'}
                            onClick={() => onUpdateStatus(b.id, 'cancelled')}
                            aria-label={`Cancel booking ${b.id}`}
                            className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#F59E0B]/12 text-[#B45309] hover:bg-[#F59E0B] hover:text-white disabled:opacity-35 disabled:cursor-not-allowed inline-flex items-center gap-1 transition-colors"
                          >
                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteBooking(b.id)}
                            aria-label={`Delete booking ${b.id}`}
                            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#DC2626]/10 text-[#DC2626] hover:bg-[#DC2626] hover:text-white inline-flex items-center gap-1 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
