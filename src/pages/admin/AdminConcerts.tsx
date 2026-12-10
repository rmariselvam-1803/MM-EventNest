import { useState } from 'react';
import { Calendar, MapPin, Pencil, Plus, X } from 'lucide-react';
import type { ConcertEvent, SeatZone } from '../../types';
import { generateConcertSeats, IMAGES } from '../../data/mockData';
import { formatDisplayDate, formatINR } from '../../utils/format';

interface AdminConcertsProps {
  concerts: ConcertEvent[];
  onUpdateConcertPrices: (concertId: string, tierPrices: Record<SeatZone, number>) => void;
  onAddConcert: (concert: ConcertEvent) => void;
}

export function AdminConcerts({
  concerts,
  onUpdateConcertPrices,
  onAddConcert,
}: AdminConcertsProps) {
  const [editingConcert, setEditingConcert] = useState<ConcertEvent | null>(null);
  const [vipPrice, setVipPrice] = useState('');
  const [goldPrice, setGoldPrice] = useState('');
  const [regPrice, setRegPrice] = useState('');

  const [addingNew, setAddingNew] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newArtist, setNewArtist] = useState('');
  const [newDate, setNewDate] = useState('2027-04-12');
  const [newVenue, setNewVenue] = useState('');
  const [newCity, setNewCity] = useState('Chennai');

  const openPriceEditor = (concert: ConcertEvent) => {
    setEditingConcert(concert);
    setVipPrice(String(concert.tierPrices.vip));
    setGoldPrice(String(concert.tierPrices.gold));
    setRegPrice(String(concert.tierPrices.regular));
  };

  const handleSavePrices = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingConcert) return;
    onUpdateConcertPrices(editingConcert.id, {
      vip: Math.max(100, Math.round(Number(vipPrice) || editingConcert.tierPrices.vip)),
      gold: Math.max(100, Math.round(Number(goldPrice) || editingConcert.tierPrices.gold)),
      regular: Math.max(100, Math.round(Number(regPrice) || editingConcert.tierPrices.regular)),
    });
    setEditingConcert(null);
  };

  const handleCreateConcert = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newArtist.trim() || !newVenue.trim()) return;
    const tierPrices: Record<SeatZone, number> = { vip: 1500, gold: 800, regular: 499 };
    const created: ConcertEvent = {
      id: `con-${Date.now().toString().slice(-5)}`,
      title: newTitle.trim(),
      artist: newArtist.trim(),
      genre: 'Live Arena Concert',
      date: newDate || '2027-04-12',
      time: '7:00 PM',
      venue: newVenue.trim(),
      city: newCity.trim() || 'Chennai',
      image: IMAGES.concert,
      description: 'Newly scheduled MM EventNest live arena performance with VIP, Gold, and Regular seating.',
      tierPrices,
      seats: generateConcertSeats(tierPrices, ['A5', 'B4', 'C3']),
    };
    onAddConcert(created);
    setAddingNew(false);
    setNewTitle('');
    setNewArtist('');
    setNewVenue('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl font-bold text-[#1E1B4B]">
            Concerts &amp; Ticket Types
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Monitor live seat occupancy and adjust VIP, Gold, and Regular zone pricing.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAddingNew(true)}
          className="btn-gold px-5 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          Add New Concert
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {concerts.map((concert) => {
          const bookedCount = concert.seats.filter((s) => s.status === 'booked').length;
          const totalCount = concert.seats.length;
          const occupancyPct = Math.round((bookedCount / totalCount) * 100);

          return (
            <div
              key={concert.id}
              className="bg-white rounded-3xl p-6 luxury-shadow border border-[#1E1B4B]/8 space-y-5"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-[#4C1D95]">{concert.artist}</p>
                  <h3 className="font-serif text-xl font-bold text-[#1E1B4B] mt-0.5">
                    {concert.title}
                  </h3>
                  <div className="flex flex-wrap gap-4 text-xs text-[#64748B] mt-2">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                      {formatDisplayDate(concert.date)} · {concert.time}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                      {concert.venue}, {concert.city}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openPriceEditor(concert)}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-[#1E1B4B] border border-[#1E1B4B]/15 hover:bg-[#1E1B4B] hover:text-white transition-colors inline-flex items-center gap-1.5 shrink-0"
                >
                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                  Edit Pricing
                </button>
              </div>

              {/* Ticket Types Strip */}
              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-2xl p-3.5 bg-[#F5B841]/15 border border-[#F5B841]/40">
                  <p className="text-[11px] font-semibold text-[#1E1B4B]">VIP Zone</p>
                  <p className="font-serif text-xl font-bold text-[#1E1B4B] mt-1 tabular-nums">
                    {formatINR(concert.tierPrices.vip)}
                  </p>
                </div>
                <div className="rounded-2xl p-3.5 bg-[#F59E0B]/10 border border-[#F59E0B]/30">
                  <p className="text-[11px] font-semibold text-[#92400E]">Gold Zone</p>
                  <p className="font-serif text-xl font-bold text-[#1E1B4B] mt-1 tabular-nums">
                    {formatINR(concert.tierPrices.gold)}
                  </p>
                </div>
                <div className="rounded-2xl p-3.5 bg-[#1E1B4B]/8 border border-[#1E1B4B]/15">
                  <p className="text-[11px] font-semibold text-[#1E1B4B]">Regular Zone</p>
                  <p className="font-serif text-xl font-bold text-[#1E1B4B] mt-1 tabular-nums">
                    {formatINR(concert.tierPrices.regular)}
                  </p>
                </div>
              </div>

              {/* Occupancy Progress */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-[#64748B]">Arena Occupancy</span>
                  <span className="font-semibold text-[#1E1B4B] tabular-nums">
                    {bookedCount} / {totalCount} seats ({occupancyPct}%)
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-[#FAF8F5] overflow-hidden">
                  <div
                    style={{ width: `${occupancyPct}%` }}
                    className="h-full rounded-full bg-gradient-to-r from-[#1E1B4B] via-[#4C1D95] to-[#F5B841]"
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Edit Tier Pricing Modal */}
      {editingConcert && (
        <div
          className="fixed inset-0 z-50 bg-[#1E1B4B]/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Edit concert ticket prices"
        >
          <form
            onSubmit={handleSavePrices}
            className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl space-y-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-2xl font-bold text-[#1E1B4B]">
                Edit Ticket Pricing
              </h3>
              <button
                type="button"
                onClick={() => setEditingConcert(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#FAF8F5]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#64748B]">{editingConcert.title}</p>

            <div className="space-y-3">
              <div>
                <label htmlFor="tier-vip" className="block text-sm font-medium text-[#1E1B4B] mb-1">
                  VIP Seat Price (INR)
                </label>
                <input
                  id="tier-vip"
                  type="number"
                  value={vipPrice}
                  onChange={(e) => setVipPrice(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="tier-gold" className="block text-sm font-medium text-[#1E1B4B] mb-1">
                  Gold Seat Price (INR)
                </label>
                <input
                  id="tier-gold"
                  type="number"
                  value={goldPrice}
                  onChange={(e) => setGoldPrice(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="tier-reg" className="block text-sm font-medium text-[#1E1B4B] mb-1">
                  Regular Seat Price (INR)
                </label>
                <input
                  id="tier-reg"
                  type="number"
                  value={regPrice}
                  onChange={(e) => setRegPrice(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditingConcert(null)}
                className="px-4 py-2.5 rounded-xl text-sm text-[#64748B]"
              >
                Cancel
              </button>
              <button type="submit" className="btn-gold px-6 py-2.5 rounded-xl text-sm font-semibold">
                Update Prices
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add New Concert Modal */}
      {addingNew && (
        <div
          className="fixed inset-0 z-50 bg-[#1E1B4B]/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Add new concert"
        >
          <form
            onSubmit={handleCreateConcert}
            className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-2xl font-bold text-[#1E1B4B]">Add Live Concert</h3>
              <button
                type="button"
                onClick={() => setAddingNew(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#FAF8F5]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label htmlFor="new-con-title" className="block text-xs font-medium text-[#1E1B4B] mb-1">
                Concert Title *
              </label>
              <input
                id="new-con-title"
                required
                type="text"
                placeholder="e.g. Monsoon Acoustic Live"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
              />
            </div>

            <div>
              <label htmlFor="new-con-artist" className="block text-xs font-medium text-[#1E1B4B] mb-1">
                Headline Artist *
              </label>
              <input
                id="new-con-artist"
                required
                type="text"
                placeholder="e.g. Karthik & Ensemble"
                value={newArtist}
                onChange={(e) => setNewArtist(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="new-con-date" className="block text-xs font-medium text-[#1E1B4B] mb-1">
                  Date
                </label>
                <input
                  id="new-con-date"
                  type="date"
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
                />
              </div>
              <div>
                <label htmlFor="new-con-city" className="block text-xs font-medium text-[#1E1B4B] mb-1">
                  City
                </label>
                <input
                  id="new-con-city"
                  type="text"
                  value={newCity}
                  onChange={(e) => setNewCity(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="new-con-venue" className="block text-xs font-medium text-[#1E1B4B] mb-1">
                Venue *
              </label>
              <input
                id="new-con-venue"
                required
                type="text"
                placeholder="e.g. Music Academy Auditorium"
                value={newVenue}
                onChange={(e) => setNewVenue(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setAddingNew(false)}
                className="px-4 py-2.5 rounded-xl text-sm text-[#64748B]"
              >
                Cancel
              </button>
              <button type="submit" className="btn-gold px-6 py-2.5 rounded-xl text-sm font-semibold">
                Publish Concert
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
