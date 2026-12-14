import { useState } from 'react';
import { Check, Search, Trash2, X } from 'lucide-react';
import type { Booking, BookingStatus } from '../../types';
import { formatDisplayDate, formatINR } from '../../utils/format';

interface AdminBookingsProps {
  bookings: Booking[];
  onUpdateStatus: (bookingId: string, status: BookingStatus) => void;
  onDeleteBooking: (bookingId: string) => void;
}

export function AdminBookings({ bookings, onUpdateStatus, onDeleteBooking }: AdminBookingsProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | BookingStatus>('all');

  const filtered = bookings.filter((b) => {
    const matchesStatus = statusFilter === 'all' || b.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      b.id.toLowerCase().includes(q) ||
      b.customerName.toLowerCase().includes(q) ||
      b.serviceTitle.toLowerCase().includes(q) ||
      b.city.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter admin bookings">
          {(['all', 'pending', 'confirmed', 'cancelled'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={statusFilter === tab}
              onClick={() => setStatusFilter(tab)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold capitalize transition-colors ${
                statusFilter === tab
                  ? 'bg-[#1E1B4B] text-[#F5B841]'
                  : 'bg-white text-[#64748B] border border-[#1E1B4B]/10 hover:text-[#1E1B4B]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <label htmlFor="admin-booking-search" className="sr-only">
            Search bookings
          </label>
          <input
            id="admin-booking-search"
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search client, ID, city..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-[#1E1B4B]/15 text-sm text-[#1E1B4B] focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
          />
        </div>
      </div>

      <div className="bg-white rounded-3xl luxury-shadow border border-[#1E1B4B]/8 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#FAF8F5] border-b border-[#1E1B4B]/10 text-xs text-[#64748B]">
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
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-sm text-[#64748B]">
                    {bookings.length === 0
                      ? 'No event bookings yet. Bookings placed on the website will appear here.'
                      : 'No bookings match your current filter.'}
                  </td>
                </tr>
              ) : (
                filtered.map((b) => (
                  <tr key={b.id} className="hover:bg-[#FAF8F5]/60">
                    <td className="py-4 px-5 font-mono text-xs text-[#64748B] whitespace-nowrap">
                      {b.id}
                    </td>
                    <td className="py-4 px-4">
                      <p className="font-semibold text-[#1E1B4B]">{b.customerName}</p>
                      <p className="text-xs text-[#64748B]">{b.customerPhone}</p>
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
    </div>
  );
}
