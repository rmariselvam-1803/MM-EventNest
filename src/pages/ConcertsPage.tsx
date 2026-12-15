import { useState } from 'react';
import { Calendar, Clock, MapPin, Search, Ticket, ArrowRight } from 'lucide-react';
import type { ConcertEvent } from '../types';
import { formatDisplayDate, formatINR } from '../utils/format';
import { SmartImage } from '../components/SmartImage';
import { VenueMapModal } from '../components/VenueMapModal';

interface ConcertsPageProps {
  concerts: ConcertEvent[];
  ticketsCount?: number;
  onSelectConcert: (concertId: string) => void;
  onOpenMyTickets?: () => void;
}

export function ConcertsPage({
  concerts,
  ticketsCount = 0,
  onSelectConcert,
  onOpenMyTickets,
}: ConcertsPageProps) {
  const [genreFilter, setGenreFilter] = useState('All');
  const [cityFilter, setCityFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [mapConcert, setMapConcert] = useState<ConcertEvent | null>(null);

  const genres = ['All', ...Array.from(new Set(concerts.map((c) => c.genre).filter(Boolean)))];
  const cities = ['All', ...Array.from(new Set(concerts.map((c) => c.city).filter(Boolean)))];

  const filtered = concerts.filter((c) => {
    const matchesGenre = genreFilter === 'All' || c.genre === genreFilter;
    const matchesCity = cityFilter === 'All' || c.city === cityFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      c.title.toLowerCase().includes(q) ||
      c.artist.toLowerCase().includes(q) ||
      c.venue.toLowerCase().includes(q) ||
      c.city.toLowerCase().includes(q) ||
      c.genre.toLowerCase().includes(q);
    return matchesGenre && matchesCity && matchesQuery;
  });

  return (
    <div className="bg-[#FAF8F5] min-h-screen pb-20">
      <section className="hero-gradient text-white py-16 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-[#F5B841]">Live Arena Experiences</p>
              <h1 className="font-serif text-4xl sm:text-5xl font-bold mt-2 max-w-3xl">
                Upcoming Music Concerts &amp; Reserved Seating
              </h1>
              <p className="text-base text-white/80 mt-4 max-w-2xl leading-relaxed">
                Pick your exact seats in our VIP Front Stage, Gold Enclosure, or Regular Gallery zones
                with instant digital QR passes.
              </p>
            </div>
            {onOpenMyTickets && (
              <button
                type="button"
                onClick={onOpenMyTickets}
                className="btn-gold px-5 py-3 rounded-xl text-sm font-semibold inline-flex items-center gap-2 self-start sm:self-auto whitespace-nowrap shadow-lg"
              >
                <Ticket className="w-4 h-4" aria-hidden="true" />
                My Tickets
                {ticketsCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-[#1E1B4B] text-[#F5B841] text-xs font-bold tabular-nums">
                    {ticketsCount}
                  </span>
                )}
              </button>
            )}
          </div>

          <div className="mt-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter concerts by category">
                {genres.map((genre) => (
                  <button
                    key={genre}
                    type="button"
                    role="tab"
                    aria-selected={genreFilter === genre}
                    onClick={() => setGenreFilter(genre)}
                    className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                      genreFilter === genre
                        ? 'bg-[#F5B841] text-[#1E1B4B] font-semibold'
                        : 'bg-white/10 text-white/85 hover:bg-white/20'
                    }`}
                  >
                    {genre}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Filter concerts by city">
                {cities.map((city) => (
                  <button
                    key={city}
                    type="button"
                    role="tab"
                    aria-selected={cityFilter === city}
                    onClick={() => setCityFilter(city)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      cityFilter === city
                        ? 'bg-white text-[#1E1B4B] font-semibold'
                        : 'bg-white/10 text-white/75 hover:bg-white/20'
                    }`}
                  >
                    {city === 'All' ? 'All Cities' : city}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative w-full md:w-72">
              <Search
                className="w-4 h-4 text-white/60 absolute left-3.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <label htmlFor="concert-search" className="sr-only">
                Search concerts or artists
              </label>
              <input
                id="concert-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search artist or venue..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white/12 border border-white/20 text-sm text-white placeholder:text-white/60 focus:outline-none focus:ring-2 focus:ring-[#F5B841]"
              />
            </div>
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        {concerts.length === 0 ? (
          <div className="bg-white rounded-3xl p-12 text-center luxury-shadow border border-[#1E1B4B]/8">
            <p className="font-serif text-2xl font-bold text-[#1E1B4B]">
              No Live Concerts Scheduled Yet
            </p>
            <p className="text-sm text-[#64748B] mt-2">
              Upcoming arena shows and reserved-seat releases published in the Admin Console will appear here automatically.
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-white rounded-3xl p-12 text-center luxury-shadow border border-[#1E1B4B]/8">
            <p className="font-serif text-2xl font-bold text-[#1E1B4B]">No matching concerts</p>
            <p className="text-sm text-[#64748B] mt-2">
              Try clearing your search or viewing all cities.
            </p>
            <button
              type="button"
              onClick={() => {
                setGenreFilter('All');
                setCityFilter('All');
                setSearchQuery('');
              }}
              className="mt-5 btn-gold px-6 py-2.5 rounded-xl text-sm font-semibold"
            >
              Show All Concerts
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {filtered.map((concert) => {
              const availableSeats = concert.seats.filter((s) => s.status === 'available').length;
              return (
                <article
                  key={concert.id}
                  className="bg-white rounded-3xl overflow-hidden luxury-shadow luxury-shadow-hover border border-[#1E1B4B]/8 flex flex-col justify-between"
                >
                  <div>
                    <div className="relative h-60 overflow-hidden">
                      <SmartImage
                        src={concert.image}
                        alt={concert.title}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#1E1B4B]/85 via-[#1E1B4B]/25 to-transparent" />
                      <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between text-white">
                        <div>
                          <p className="text-xs font-semibold text-[#F5B841]">
                            {concert.genre} · {concert.city}
                          </p>
                          <h2 className="font-serif text-2xl font-bold mt-0.5">{concert.title}</h2>
                        </div>
                      </div>
                    </div>

                    <div className="p-6 space-y-4">
                      <p className="text-sm font-semibold text-[#4C1D95]">{concert.artist}</p>
                      <p className="text-sm text-[#64748B] leading-relaxed">{concert.description}</p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-[#1E293B] pt-1">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="w-4 h-4 text-[#4C1D95]" aria-hidden="true" />
                          {formatDisplayDate(concert.date)}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Clock className="w-4 h-4 text-[#4C1D95]" aria-hidden="true" />
                          {concert.time}
                        </span>
                        <span className="inline-flex flex-wrap items-center gap-2 sm:col-span-2">
                          <MapPin className="w-4 h-4 text-[#4C1D95] shrink-0" aria-hidden="true" />
                          <span>
                            {concert.venue}, {concert.city}
                          </span>
                          <button
                            type="button"
                            onClick={() => setMapConcert(concert)}
                            className="text-[11px] font-semibold text-[#4C1D95] underline hover:text-[#1E1B4B]"
                          >
                            View Venue Map
                          </button>
                        </span>
                      </div>

                      <div className="pt-4 border-t border-[#1E1B4B]/8 flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B] tabular-nums">
                        <span>
                          VIP {formatINR(concert.tierPrices.vip)} · Gold{' '}
                          {formatINR(concert.tierPrices.gold)} · Regular{' '}
                          {formatINR(concert.tierPrices.regular)}
                        </span>
                        <span className="font-semibold text-[#16A34A]">
                          {availableSeats} seats open
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="px-6 pb-6">
                    <button
                      type="button"
                      onClick={() => onSelectConcert(concert.id)}
                      className="w-full btn-gold py-3.5 px-6 rounded-2xl text-sm font-semibold inline-flex items-center justify-center gap-2"
                    >
                      <Ticket className="w-4 h-4" aria-hidden="true" />
                      Book Tickets (From {formatINR(concert.tierPrices.regular)})
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <VenueMapModal
        isOpen={Boolean(mapConcert)}
        title={mapConcert?.venue || 'Concert Venue'}
        subtitle={mapConcert ? `${mapConcert.title} • ${mapConcert.city}` : undefined}
        query={mapConcert ? `${mapConcert.venue}, ${mapConcert.city}` : ''}
        onClose={() => setMapConcert(null)}
      />
    </div>
  );
}
