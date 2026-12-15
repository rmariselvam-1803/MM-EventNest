import { useMemo, useState } from 'react';
import { CalendarCheck2, IndianRupee, Music, Ticket } from 'lucide-react';
import type { Booking, ConcertEvent, ServiceItem, TicketOrder } from '../../types';
import { formatDisplayDate, formatINR } from '../../utils/format';

interface AdminOverviewProps {
  bookings: Booking[];
  tickets: TicketOrder[];
  concerts: ConcertEvent[];
  services: ServiceItem[];
  onGoToBookings: () => void;
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function AdminOverview({
  bookings,
  tickets,
  concerts,
  services,
  onGoToBookings,
}: AdminOverviewProps) {
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);

  const activeBookingsRevenue = bookings
    .filter((b) => b.status !== 'cancelled')
    .reduce((sum, b) => sum + b.totalAmount, 0);
  const ticketRevenue = tickets.reduce((sum, t) => sum + t.totalPaid, 0);
  const totalRevenue = activeBookingsRevenue + ticketRevenue;

  const confirmedCount = bookings.filter((b) => b.status === 'confirmed').length;
  const pendingCount = bookings.filter((b) => b.status === 'pending').length;
  const totalSeatsSold = tickets.reduce((sum, t) => sum + t.seatIds.length, 0);

  const monthlyRevenueData = useMemo(() => {
    const byMonth = new Map<string, { key: string; month: string; revenue: number; count: number }>();

    const addEntry = (isoDate: string, amount: number) => {
      const prefix = (isoDate || '').slice(0, 7);
      const parts = prefix.split('-');
      const monthIdx = Number(parts[1]) - 1;
      const label =
        parts.length === 2 && monthIdx >= 0 && monthIdx < 12
          ? `${MONTH_NAMES[monthIdx]} ${parts[0].slice(-2)}`
          : 'Current';
      const key = parts.length === 2 ? prefix : '0000-00';
      const existing = byMonth.get(key) ?? { key, month: label, revenue: 0, count: 0 };
      existing.revenue += amount;
      existing.count += 1;
      byMonth.set(key, existing);
    };

    for (const b of bookings) {
      if (b.status !== 'cancelled') {
        addEntry(b.createdAt, b.totalAmount);
      }
    }
    for (const t of tickets) {
      addEntry(t.purchasedAt, t.totalPaid);
    }

    return Array.from(byMonth.values()).sort((a, b) => a.key.localeCompare(b.key)).slice(-6);
  }, [bookings, tickets]);

  const maxMonthlyRevenue = Math.max(...monthlyRevenueData.map((d) => d.revenue), 1);

  const serviceBreakdown = services.map((svc) => {
    const rev = bookings
      .filter((b) => b.serviceId === svc.id && b.status !== 'cancelled')
      .reduce((s, b) => s + b.totalAmount, 0);
    return { id: svc.id, name: svc.shortTitle, revenue: rev };
  });
  const maxServiceRev = Math.max(...serviceBreakdown.map((s) => s.revenue), 1);

  const statCards = [
    {
      label: 'Gross Platform Revenue',
      value: formatINR(totalRevenue),
      sub: `${formatINR(ticketRevenue)} from live concerts`,
      icon: IndianRupee,
    },
    {
      label: 'Event Bookings',
      value: String(bookings.length),
      sub: `${confirmedCount} confirmed · ${pendingCount} pending`,
      icon: CalendarCheck2,
    },
    {
      label: 'Concert Seats Issued',
      value: String(totalSeatsSold),
      sub: `${tickets.length} digital QR orders`,
      icon: Ticket,
    },
    {
      label: 'Active Concerts',
      value: String(concerts.length),
      sub: `${services.length} service divisions live`,
      icon: Music,
    },
  ];

  return (
    <div className="space-y-8">
      {/* KPI Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white rounded-3xl p-6 luxury-shadow border border-[#1E1B4B]/8 space-y-3"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#64748B]">{card.label}</p>
                <span className="w-9 h-9 rounded-xl bg-[#1E1B4B] text-[#F5B841] flex items-center justify-center">
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </span>
              </div>
              <p className="font-serif text-3xl font-bold text-[#1E1B4B] tabular-nums">
                {card.value}
              </p>
              <p className="text-xs text-[#64748B]">{card.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Monthly Revenue Bar Chart */}
        <div className="lg:col-span-7 bg-white rounded-3xl p-6 sm:p-7 luxury-shadow border border-[#1E1B4B]/8">
          <div className="flex items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="font-serif text-xl font-bold text-[#1E1B4B]">
                Monthly Revenue Trajectory
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Live event &amp; concert transaction totals (INR)
              </p>
            </div>
            {hoveredMonth && (
              <span className="text-xs font-semibold text-[#4C1D95] bg-[#FAF8F5] px-3 py-1.5 rounded-xl tabular-nums">
                {hoveredMonth}
              </span>
            )}
          </div>

          {monthlyRevenueData.length === 0 ? (
            <div className="h-56 flex flex-col items-center justify-center text-center px-4 rounded-2xl bg-[#FAF8F5]">
              <p className="text-sm font-semibold text-[#1E1B4B]">No Revenue Recorded Yet</p>
              <p className="text-xs text-[#64748B] mt-1 max-w-sm">
                Monthly revenue bars will update automatically as real event bookings and concert ticket orders are placed.
              </p>
            </div>
          ) : (
            <div className="h-56 flex items-end justify-between gap-3 pt-4">
              {monthlyRevenueData.map((item, idx) => {
                const heightPct = Math.max(14, Math.round((item.revenue / maxMonthlyRevenue) * 100));
                const isPeak = idx === monthlyRevenueData.length - 1;
                return (
                  <div
                    key={item.key}
                    onMouseEnter={() =>
                      setHoveredMonth(
                        `${item.month}: ${formatINR(item.revenue)} (${item.count} orders)`
                      )
                    }
                    onMouseLeave={() => setHoveredMonth(null)}
                    className="flex-1 flex flex-col items-center gap-2 h-full justify-end group"
                  >
                    <span className="text-[11px] font-semibold text-[#1E1B4B] opacity-0 group-hover:opacity-100 transition-opacity tabular-nums">
                      {formatINR(item.revenue)}
                    </span>
                    <div className="w-full max-w-[54px] flex-1 flex items-end">
                      <div
                        style={{ height: `${heightPct}%` }}
                        className={`w-full rounded-t-xl transition-all duration-300 ${
                          isPeak
                            ? 'bg-gradient-to-t from-[#1E1B4B] via-[#4C1D95] to-[#F5B841]'
                            : 'bg-gradient-to-t from-[#1E1B4B] to-[#4C1D95] group-hover:from-[#4C1D95] group-hover:to-[#F5B841]'
                        }`}
                      />
                    </div>
                    <span className="text-xs font-medium text-[#64748B]">{item.month}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Service Division Breakdown */}
        <div className="lg:col-span-5 bg-white rounded-3xl p-6 sm:p-7 luxury-shadow border border-[#1E1B4B]/8 flex flex-col justify-between">
          <div>
            <h2 className="font-serif text-xl font-bold text-[#1E1B4B]">
              Revenue by Service Division
            </h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Active non-cancelled bookings breakdown
            </p>

            <div className="space-y-4 mt-6">
              {serviceBreakdown.map((item) => {
                const widthPct =
                  item.revenue > 0 ? Math.max(10, Math.round((item.revenue / maxServiceRev) * 100)) : 4;
                return (
                  <div key={item.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#1E293B]">{item.name}</span>
                      <span className="font-semibold text-[#1E1B4B] tabular-nums">
                        {formatINR(item.revenue)}
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-[#FAF8F5] overflow-hidden">
                      <div
                        style={{ width: `${widthPct}%` }}
                        className="h-full rounded-full bg-gradient-to-r from-[#1E1B4B] via-[#4C1D95] to-[#F5B841]"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-[#1E1B4B]/8 flex items-center justify-between text-xs">
            <span className="text-[#64748B]">30% Advances Collected</span>
            <span className="font-bold text-[#16A34A] tabular-nums">
              {formatINR(
                bookings
                  .filter((b) => b.status !== 'cancelled')
                  .reduce((s, b) => s + b.advanceAmount, 0)
              )}
            </span>
          </div>
        </div>
      </div>

      {/* Recent Bookings Quick Table */}
      <div className="bg-white rounded-3xl p-6 sm:p-7 luxury-shadow border border-[#1E1B4B]/8">
        <div className="flex items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="font-serif text-xl font-bold text-[#1E1B4B]">Latest Booking Requests</h2>
            <p className="text-xs text-[#64748B] mt-0.5">
              Jump to Bookings Management to confirm, cancel, or delete events
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToBookings}
            className="text-xs font-semibold text-[#4C1D95] hover:text-[#1E1B4B] whitespace-nowrap"
          >
            Manage All Bookings →
          </button>
        </div>

        {bookings.length === 0 ? (
          <p className="py-8 text-center text-sm text-[#64748B] bg-[#FAF8F5] rounded-2xl">
            No booking requests yet. New customer bookings made on the website will appear here immediately.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#1E1B4B]/10 text-xs text-[#64748B]">
                  <th className="py-3 pr-4 font-semibold">Ref ID</th>
                  <th className="py-3 pr-4 font-semibold">Client</th>
                  <th className="py-3 pr-4 font-semibold">Service &amp; Plan</th>
                  <th className="py-3 pr-4 font-semibold">Event Date</th>
                  <th className="py-3 pr-4 font-semibold text-right">Total</th>
                  <th className="py-3 font-semibold text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E1B4B]/6">
                {bookings.slice(0, 5).map((b) => (
                  <tr key={b.id} className="hover:bg-[#FAF8F5]/70">
                    <td className="py-3.5 pr-4 font-mono text-xs text-[#64748B] whitespace-nowrap">
                      {b.id}
                    </td>
                    <td className="py-3.5 pr-4 font-medium text-[#1E1B4B] whitespace-nowrap">
                      {b.customerName}
                    </td>
                    <td className="py-3.5 pr-4 text-[#1E293B]">
                      {b.serviceTitle} · <span className="text-[#4C1D95]">{b.planName}</span>
                    </td>
                    <td className="py-3.5 pr-4 text-xs text-[#64748B] whitespace-nowrap">
                      {formatDisplayDate(b.eventDate)}
                    </td>
                    <td className="py-3.5 pr-4 font-semibold text-[#1E1B4B] text-right tabular-nums whitespace-nowrap">
                      {formatINR(b.totalAmount)}
                    </td>
                    <td className="py-3.5 text-right whitespace-nowrap">
                      <span
                        className={`inline-block px-2.5 py-1 rounded-full text-xs font-semibold capitalize ${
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
