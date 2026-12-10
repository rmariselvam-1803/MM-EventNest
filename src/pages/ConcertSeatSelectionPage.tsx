import { useMemo } from 'react';
import { ArrowLeft, ArrowRight, Calendar, MapPin, Ticket, Check } from 'lucide-react';
import type { ConcertEvent, Seat, SeatZone } from '../types';
import { calculateSeatsSummary } from '../utils/bookingLogic';
import { formatDisplayDate, formatINR } from '../utils/format';

interface ConcertSeatSelectionPageProps {
  concert: ConcertEvent;
  selectedSeatIds: string[];
  onToggleSeat: (seatId: string) => void;
  onClearSeats: () => void;
  onBack: () => void;
  onProceedToCheckout: () => void;
}

const ZONE_META: Record<SeatZone, { label: string; rows: string; swatch: string; seatClass: string }> = {
  vip: {
    label: 'VIP Zone',
    rows: 'Rows A–B',
    swatch: 'bg-[#F5B841] border-[#D99B1C]',
    seatClass:
      'bg-[#F5B841]/25 border-[#F5B841] text-[#1E1B4B] hover:bg-[#F5B841]/55',
  },
  gold: {
    label: 'Gold Zone',
    rows: 'Rows C–E',
    swatch: 'bg-[#F59E0B] border-[#D97706]',
    seatClass:
      'bg-[#F59E0B]/20 border-[#F59E0B] text-[#92400E] hover:bg-[#F59E0B]/45',
  },
  regular: {
    label: 'Regular Zone',
    rows: 'Rows F–H',
    swatch: 'bg-[#1E1B4B] border-[#1E1B4B]',
    seatClass:
      'bg-[#1E1B4B]/12 border-[#1E1B4B]/55 text-[#1E1B4B] hover:bg-[#1E1B4B]/25',
  },
};

export function ConcertSeatSelectionPage({
  concert,
  selectedSeatIds,
  onToggleSeat,
  onClearSeats,
  onBack,
  onProceedToCheckout,
}: ConcertSeatSelectionPageProps) {
  const selectedSet = useMemo(() => new Set(selectedSeatIds), [selectedSeatIds]);

  const rowsGrouped = useMemo(() => {
    const map = new Map<string, { zone: SeatZone; seats: Seat[] }>();
    for (const seat of concert.seats) {
      const existing = map.get(seat.row);
      if (existing) {
        existing.seats.push(seat);
      } else {
        map.set(seat.row, { zone: seat.zone, seats: [seat] });
      }
    }
    return Array.from(map.entries());
  }, [concert.seats]);

  const summary = useMemo(
    () => calculateSeatsSummary(selectedSeatIds, concert.seats),
    [selectedSeatIds, concert.seats]
  );

  return (
    <div className="bg-[#FAF8F5] min-h-screen pb-20">
      {/* Concert Strip */}
      <section className="hero-gradient text-white py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm text-white/80 hover:text-[#F5B841] mb-4 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            All Concerts
          </button>

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-[#F5B841]">{concert.artist}</p>
              <h1 className="font-serif text-3xl sm:text-4xl font-bold mt-1">{concert.title}</h1>
              <div className="flex flex-wrap items-center gap-5 text-xs sm:text-sm text-white/80 mt-3">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-[#F5B841]" aria-hidden="true" />
                  {formatDisplayDate(concert.date)} · {concert.time}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[#F5B841]" aria-hidden="true" />
                  {concert.venue}, {concert.city}
                </span>
              </div>
            </div>
            <p className="text-xs text-white/75">Select up to 8 seats per booking</p>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Interactive Seat Map */}
          <div className="lg:col-span-8 bg-white rounded-3xl p-6 sm:p-8 luxury-shadow border border-[#1E1B4B]/8">
            {/* Curved Main Stage */}
            <div className="mb-10 flex flex-col items-center">
              <div className="w-full max-w-xl h-14 rounded-t-[100%] hero-gradient border-b-4 border-[#F5B841] flex items-center justify-center shadow-lg">
                <span className="font-serif text-sm sm:text-base font-bold tracking-[0.25em] text-[#F5B841] uppercase">
                  Main Stage
                </span>
              </div>
              <p className="text-xs text-[#64748B] mt-2">All seats face directly toward the stage</p>
            </div>

            {/* Zone & State Legend */}
            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2.5 pb-6 mb-6 border-b border-[#1E1B4B]/8 text-xs text-[#1E293B]">
              {(['vip', 'gold', 'regular'] as SeatZone[]).map((z) => (
                <span key={z} className="inline-flex items-center gap-2">
                  <span className={`w-4 h-4 rounded-md border ${ZONE_META[z].swatch}`} />
                  <span className="font-medium">
                    {ZONE_META[z].label} ({formatINR(concert.tierPrices[z])})
                  </span>
                </span>
              ))}
              <span className="inline-flex items-center gap-2">
                <span className="w-4 h-4 rounded-md bg-[#4C1D95] border border-[#4C1D95]" />
                <span className="font-medium">Selected</span>
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-4 h-4 rounded-md bg-slate-200 border border-slate-300" />
                <span className="text-[#64748B]">Booked</span>
              </span>
            </div>

            {/* Rows */}
            <div className="overflow-x-auto pb-2">
              <div className="min-w-[540px] space-y-3">
                {rowsGrouped.map(([rowLetter, group], rowIdx) => {
                  const showZoneHeader =
                    rowIdx === 0 || rowsGrouped[rowIdx - 1][1].zone !== group.zone;
                  return (
                    <div key={rowLetter}>
                      {showZoneHeader && (
                        <div className="flex items-center justify-between pt-3 pb-1.5 mb-1 border-b border-[#1E1B4B]/6">
                          <span className="text-xs font-semibold text-[#1E1B4B]">
                            {ZONE_META[group.zone].label} · {ZONE_META[group.zone].rows}
                          </span>
                          <span className="text-xs font-bold text-[#4C1D95] tabular-nums">
                            {formatINR(concert.tierPrices[group.zone])} / seat
                          </span>
                        </div>
                      )}
                      <div className="flex items-center gap-3">
                        <span className="w-6 text-xs font-bold text-[#64748B] text-center shrink-0">
                          {rowLetter}
                        </span>
                        <div className="flex-1 grid grid-cols-10 gap-2">
                          {group.seats.map((seat, seatIndex) => {
                            const isBooked = seat.status === 'booked';
                            const isSelected = selectedSet.has(seat.id);
                            const aisleGap = seatIndex === 4 ? 'mr-2' : '';

                            let buttonStyle = ZONE_META[seat.zone].seatClass;
                            if (isBooked) {
                              buttonStyle =
                                'bg-slate-200 border-slate-300 text-slate-400 cursor-not-allowed';
                            } else if (isSelected) {
                              buttonStyle =
                                'bg-[#4C1D95] border-[#F5B841] text-white ring-2 ring-[#F5B841]/70 shadow-md';
                            }

                            return (
                              <button
                                key={seat.id}
                                type="button"
                                disabled={isBooked}
                                onClick={() => onToggleSeat(seat.id)}
                                aria-pressed={isSelected}
                                aria-label={`Seat ${seat.id}, ${ZONE_META[seat.zone].label}, ${formatINR(
                                  seat.price
                                )}, ${
                                  isBooked ? 'Booked' : isSelected ? 'Selected' : 'Available'
                                }`}
                                className={`h-10 rounded-xl border text-xs font-semibold transition-transform duration-100 flex items-center justify-center gap-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B841] ${buttonStyle} ${aisleGap}`}
                              >
                                {isSelected && <Check className="w-3 h-3 shrink-0" aria-hidden="true" />}
                                <span>{seat.id}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Sticky Price Summary Sidebar */}
          <aside className="lg:col-span-4 bg-white rounded-3xl p-6 luxury-shadow border border-[#1E1B4B]/8 space-y-6 lg:sticky lg:top-24">
            <div className="flex items-center justify-between pb-4 border-b border-[#1E1B4B]/8">
              <div>
                <p className="text-xs font-semibold text-[#4C1D95]">Ticket Summary</p>
                <h2 className="font-serif text-xl font-bold text-[#1E1B4B] mt-0.5">
                  Your Selected Seats
                </h2>
              </div>
              {selectedSeatIds.length > 0 && (
                <button
                  type="button"
                  onClick={onClearSeats}
                  className="text-xs font-medium text-[#DC2626] hover:underline"
                >
                  Clear all
                </button>
              )}
            </div>

            {selectedSeatIds.length === 0 ? (
              <div className="rounded-2xl bg-[#FAF8F5] p-6 text-center space-y-2">
                <Ticket className="w-8 h-8 text-[#4C1D95]/40 mx-auto" aria-hidden="true" />
                <p className="text-sm font-semibold text-[#1E1B4B]">No seats selected yet</p>
                <p className="text-xs text-[#64748B]">
                  Tap any available seat in the VIP, Gold, or Regular zone to begin.
                </p>
              </div>
            ) : (
              <>
                <div className="space-y-2.5">
                  <p className="text-xs font-medium text-[#64748B]">
                    Seats ({summary.count}):{' '}
                    <strong className="text-[#1E1B4B]">{selectedSeatIds.join(', ')}</strong>
                  </p>

                  <div className="space-y-2 text-sm pt-2">
                    {summary.byZone.vip > 0 && (
                      <div className="flex justify-between">
                        <span className="text-[#64748B]">
                          VIP × {summary.byZone.vip}
                        </span>
                        <span className="font-medium text-[#1E1B4B] tabular-nums">
                          {formatINR(summary.byZone.vip * concert.tierPrices.vip)}
                        </span>
                      </div>
                    )}
                    {summary.byZone.gold > 0 && (
                      <div className="flex justify-between">
                        <span className="text-[#64748B]">
                          Gold × {summary.byZone.gold}
                        </span>
                        <span className="font-medium text-[#1E1B4B] tabular-nums">
                          {formatINR(summary.byZone.gold * concert.tierPrices.gold)}
                        </span>
                      </div>
                    )}
                    {summary.byZone.regular > 0 && (
                      <div className="flex justify-between">
                        <span className="text-[#64748B]">
                          Regular × {summary.byZone.regular}
                        </span>
                        <span className="font-medium text-[#1E1B4B] tabular-nums">
                          {formatINR(summary.byZone.regular * concert.tierPrices.regular)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-4 border-t border-[#1E1B4B]/10 space-y-2 text-sm">
                  <div className="flex justify-between text-[#64748B]">
                    <span>Tickets Subtotal</span>
                    <span className="tabular-nums">{formatINR(summary.subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-[#64748B]">
                    <span>Booking Convenience Fee (5%)</span>
                    <span className="tabular-nums">{formatINR(summary.convenienceFee)}</span>
                  </div>
                  <div className="pt-3 border-t border-[#1E1B4B]/10 flex justify-between items-baseline">
                    <span className="font-semibold text-[#1E1B4B]">Total Payable</span>
                    <span className="font-serif text-3xl font-bold text-[#1E1B4B] tabular-nums">
                      {formatINR(summary.total)}
                    </span>
                  </div>
                </div>
              </>
            )}

            <button
              type="button"
              disabled={selectedSeatIds.length === 0}
              onClick={onProceedToCheckout}
              className="w-full btn-gold disabled:opacity-45 disabled:cursor-not-allowed py-3.5 px-6 rounded-2xl text-sm font-semibold inline-flex items-center justify-center gap-2"
            >
              Proceed to Checkout
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </aside>
        </div>
      </div>
    </div>
  );
}
