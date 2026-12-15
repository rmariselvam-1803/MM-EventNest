import { useState } from 'react';
import { Calendar, MapPin, Music, Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import type { ConcertEvent, SeatZone } from '../../types';
import { generateConcertSeats, IMAGES } from '../../data/mockData';
import { formatDisplayDate, formatINR } from '../../utils/format';
import { SmartImage } from '../../components/SmartImage';

interface AdminConcertsProps {
  concerts: ConcertEvent[];
  onUpdateConcertPrices: (concertId: string, tierPrices: Record<SeatZone, number>) => void;
  onUpdateConcert: (
    concertId: string,
    updates: {
      title: string;
      artist: string;
      date: string;
      time?: string;
      city: string;
      venue: string;
      genre?: string;
      description?: string;
      image?: string;
      isFeatured?: boolean;
    }
  ) => void;
  onDeleteConcert: (concertId: string) => void;
  onAddConcert: (concert: ConcertEvent) => void;
  onUploadImage?: (dataUrl: string) => Promise<string>;
}

export function AdminConcerts({
  concerts,
  onUpdateConcertPrices,
  onUpdateConcert,
  onDeleteConcert,
  onAddConcert,
  onUploadImage = async (d) => d,
}: AdminConcertsProps) {
  const [editingPricing, setEditingPricing] = useState<ConcertEvent | null>(null);
  const [vipPrice, setVipPrice] = useState('');
  const [goldPrice, setGoldPrice] = useState('');
  const [regPrice, setRegPrice] = useState('');

  const [editingDetails, setEditingDetails] = useState<ConcertEvent | null>(null);
  const [addingNew, setAddingNew] = useState(false);
  const [formTitle, setFormTitle] = useState('');
  const [formArtist, setFormArtist] = useState('');
  const [formDate, setFormDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [formTime, setFormTime] = useState('7:00 PM');
  const [formVenue, setFormVenue] = useState('');
  const [formCity, setFormCity] = useState('Chennai');
  const [formGenre, setFormGenre] = useState('Live Arena Concert');
  const [formDesc, setFormDesc] = useState(
    'Live arena performance with VIP, Gold, and Regular reserved seating.'
  );
  const [formImage, setFormImage] = useState(IMAGES.concert);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageError, setImageError] = useState('');

  const openPriceEditor = (concert: ConcertEvent) => {
    setEditingPricing(concert);
    setVipPrice(String(concert.tierPrices.vip));
    setGoldPrice(String(concert.tierPrices.gold));
    setRegPrice(String(concert.tierPrices.regular));
  };

  const openDetailsEditor = (concert: ConcertEvent) => {
    setAddingNew(false);
    setEditingDetails(concert);
    setFormTitle(concert.title);
    setFormArtist(concert.artist);
    setFormDate(concert.date);
    setFormTime(concert.time || '7:00 PM');
    setFormVenue(concert.venue);
    setFormCity(concert.city);
    setFormGenre(concert.genre || 'Live Arena Concert');
    setFormDesc(concert.description || '');
    setFormImage(concert.image || IMAGES.concert);
    setImageError('');
  };

  const openAddConcert = () => {
    setEditingDetails(null);
    setAddingNew(true);
    setFormTitle('');
    setFormArtist('');
    setFormDate(new Date().toISOString().slice(0, 10));
    setFormTime('7:00 PM');
    setFormVenue('');
    setFormCity('Chennai');
    setFormGenre('Live Arena Concert');
    setFormDesc('Live arena performance with VIP, Gold, and Regular reserved seating.');
    setFormImage(IMAGES.concert);
    setImageError('');
  };

  const handlePosterUpload = async (file: File) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setImageError('Please select a JPG, PNG, or WebP image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setImageError('Poster image must be under 5 MB.');
      return;
    }
    setImageError('');
    setUploadingImage(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read image.'));
        reader.readAsDataURL(file);
      });
      const url = await onUploadImage(dataUrl);
      setFormImage(url);
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'Poster upload failed.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSavePrices = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPricing) return;
    onUpdateConcertPrices(editingPricing.id, {
      vip: Math.max(100, Math.round(Number(vipPrice) || editingPricing.tierPrices.vip)),
      gold: Math.max(100, Math.round(Number(goldPrice) || editingPricing.tierPrices.gold)),
      regular: Math.max(100, Math.round(Number(regPrice) || editingPricing.tierPrices.regular)),
    });
    setEditingPricing(null);
  };

  const handleSaveDetails = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || !formArtist.trim() || !formVenue.trim()) return;

    if (editingDetails) {
      onUpdateConcert(editingDetails.id, {
        title: formTitle.trim(),
        artist: formArtist.trim(),
        date: formDate || editingDetails.date,
        time: formTime.trim() || editingDetails.time,
        city: formCity.trim() || 'Chennai',
        venue: formVenue.trim(),
        genre: formGenre.trim() || editingDetails.genre,
        description: formDesc.trim() || editingDetails.description,
        image: formImage.trim() || editingDetails.image,
      });
      setEditingDetails(null);
      return;
    }

    const tierPrices: Record<SeatZone, number> = { vip: 1500, gold: 800, regular: 499 };
    const created: ConcertEvent = {
      id: `con-${Date.now().toString().slice(-5)}`,
      title: formTitle.trim(),
      artist: formArtist.trim(),
      genre: formGenre.trim() || 'Live Arena Concert',
      date: formDate || new Date().toISOString().slice(0, 10),
      time: formTime.trim() || '7:00 PM',
      venue: formVenue.trim(),
      city: formCity.trim() || 'Chennai',
      image: formImage.trim() || IMAGES.concert,
      description:
        formDesc.trim() || 'Live arena performance with VIP, Gold, and Regular reserved seating.',
      tierPrices,
      seats: generateConcertSeats(tierPrices, []),
    };
    onAddConcert(created);
    setAddingNew(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl font-bold text-[#1E1B4B]">
            Concerts &amp; Ticket Types
          </h2>
          <p className="text-xs text-[#64748B] mt-0.5">
            Publish, edit, reprice, or remove live concerts synchronized with the storefront.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddConcert}
          className="btn-gold px-5 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          Add New Concert
        </button>
      </div>

      {concerts.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center luxury-shadow border border-[#1E1B4B]/8 space-y-3">
          <Music className="w-10 h-10 text-[#4C1D95]/40 mx-auto" aria-hidden="true" />
          <h3 className="font-serif text-2xl font-bold text-[#1E1B4B]">No Concerts Published Yet</h3>
          <p className="text-sm text-[#64748B] max-w-md mx-auto">
            Click “Add New Concert” above to schedule a live concert. All seats begin open and sync directly with the public website.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {concerts.map((concert) => {
            const bookedCount = concert.seats.filter((s) => s.status === 'booked').length;
            const totalCount = concert.seats.length;
            const occupancyPct = totalCount > 0 ? Math.round((bookedCount / totalCount) * 100) : 0;

            return (
              <div
                key={concert.id}
                className="bg-white rounded-3xl p-6 luxury-shadow border border-[#1E1B4B]/8 space-y-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <SmartImage
                      src={concert.image}
                      alt={concert.title}
                      className="w-16 h-16 rounded-2xl object-cover shrink-0 border border-[#1E1B4B]/10"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#4C1D95]">{concert.artist}</p>
                      <h3 className="font-serif text-xl font-bold text-[#1E1B4B] mt-0.5 truncate">
                        {concert.title}
                      </h3>
                      <div className="flex flex-wrap gap-3 text-xs text-[#64748B] mt-1.5">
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
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openDetailsEditor(concert)}
                      className="px-3 py-2 rounded-xl text-xs font-semibold text-[#1E1B4B] border border-[#1E1B4B]/15 hover:bg-[#FAF8F5] transition-colors inline-flex items-center gap-1"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => openPriceEditor(concert)}
                      className="px-3 py-2 rounded-xl text-xs font-semibold text-[#1E1B4B] border border-[#1E1B4B]/15 hover:bg-[#1E1B4B] hover:text-white transition-colors"
                    >
                      Pricing
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteConcert(concert.id)}
                      aria-label={`Delete concert ${concert.title}`}
                      className="p-2 rounded-xl text-xs font-semibold text-[#DC2626] bg-[#DC2626]/10 hover:bg-[#DC2626] hover:text-white transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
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
      )}

      {/* Edit Tier Pricing Modal */}
      {editingPricing && (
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
                onClick={() => setEditingPricing(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#FAF8F5]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#64748B]">{editingPricing.title}</p>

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
                onClick={() => setEditingPricing(null)}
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

      {/* Add / Edit Concert Modal */}
      {(addingNew || editingDetails) && (
        <div
          className="fixed inset-0 z-50 bg-[#1E1B4B]/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingDetails ? 'Edit concert' : 'Add new concert'}
        >
          <form
            onSubmit={handleSaveDetails}
            className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-2xl font-bold text-[#1E1B4B]">
                {editingDetails ? 'Edit Concert' : 'Add Live Concert'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setAddingNew(false);
                  setEditingDetails(null);
                }}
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
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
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
                value={formArtist}
                onChange={(e) => setFormArtist(e.target.value)}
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
                  value={formDate}
                  onChange={(e) => setFormDate(e.target.value)}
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
                  value={formCity}
                  onChange={(e) => setFormCity(e.target.value)}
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
                value={formVenue}
                onChange={(e) => setFormVenue(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#1E1B4B] mb-1">Time</label>
                <input
                  type="text"
                  value={formTime}
                  onChange={(e) => setFormTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#1E1B4B]/15 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#1E1B4B] mb-1">Category / Genre</label>
                <input
                  type="text"
                  value={formGenre}
                  onChange={(e) => setFormGenre(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#1E1B4B]/15 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E1B4B] mb-1">Poster Image</label>
              <div className="flex items-center gap-2">
                <input
                  type="url"
                  value={formImage}
                  onChange={(e) => setFormImage(e.target.value)}
                  placeholder="https://... or upload image"
                  className="flex-1 px-3 py-2 rounded-xl border border-[#1E1B4B]/15 text-xs"
                />
                <label className="cursor-pointer px-3 py-2 rounded-xl bg-[#1E1B4B] text-[#F5B841] text-xs font-semibold inline-flex items-center gap-1 shrink-0">
                  <Upload className="w-3.5 h-3.5" />
                  {uploadingImage ? '...' : 'Upload'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    disabled={uploadingImage}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handlePosterUpload(f);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
              {imageError && <p className="text-[11px] text-[#DC2626] mt-1">{imageError}</p>}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E1B4B] mb-1">Description</label>
              <textarea
                rows={2}
                value={formDesc}
                onChange={(e) => setFormDesc(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#1E1B4B]/15 text-xs"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setAddingNew(false);
                  setEditingDetails(null);
                }}
                className="px-4 py-2.5 rounded-xl text-sm text-[#64748B]"
              >
                Cancel
              </button>
              <button type="submit" className="btn-gold px-6 py-2.5 rounded-xl text-sm font-semibold">
                {editingDetails ? 'Save Changes' : 'Publish Concert'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
