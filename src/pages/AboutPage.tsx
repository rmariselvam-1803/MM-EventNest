import { Award, Compass, Heart, Music, ArrowRight } from 'lucide-react';
import type { RoutePage } from '../types';
import { IMAGES } from '../data/mockData';
import { SmartImage } from '../components/SmartImage';

interface AboutPageProps {
  onNavigate: (page: RoutePage) => void;
  stats?: {
    bookingsCount: number;
    seatsCount: number;
    concertsCount: number;
    servicesCount: number;
  };
}

export function AboutPage({
  onNavigate,
  stats = { bookingsCount: 0, seatsCount: 0, concertsCount: 0, servicesCount: 5 },
}: AboutPageProps) {
  return (
    <div className="bg-[#FAF8F5] min-h-screen pb-20">
      <section className="hero-gradient text-white py-16 sm:py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <p className="text-sm font-semibold text-[#F5B841]">Our Story · Celebrate Every Moment</p>
          <h1 className="font-serif text-4xl sm:text-5xl font-bold mt-2 max-w-3xl">
            Crafting India’s Most Memorable Weddings, Concerts &amp; Retreats
          </h1>
          <p className="text-base text-white/80 mt-4 max-w-2xl leading-relaxed">
            Founded in Chennai with studios across Bengaluru, Mumbai, and Kochi, MM EventNest unites
            fine architectural event design with modern, transparent ticket booking.
          </p>
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-16 space-y-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 rounded-3xl overflow-hidden luxury-shadow min-h-[340px]">
            <SmartImage
              src={IMAGES.wedding}
              alt="MM EventNest architectural floral design"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
            <p className="text-sm font-semibold text-[#4C1D95]">Our Philosophy</p>
            <h2 className="font-serif text-3xl font-bold text-[#1E1B4B]">
              Hospitality Rooted in Precision, Warmth &amp; Visual Poetry
            </h2>
            <p className="text-sm sm:text-base text-[#64748B] leading-relaxed">
              We founded MM EventNest to remove the stress and guesswork from milestone planning.
              Whether orchestrating a 500-guest royal mandap, a 4-day Kerala backwater retreat, or
              an arena concert for thousands, our teams hold every cue to hotel-concierge rigor.
            </p>
            <p className="text-sm sm:text-base text-[#64748B] leading-relaxed">
              Every package carries upfront Indian rupee pricing, clear deliverables, and a simple
              30% advance reservation model—backed by our live client portal.
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('services')}
                className="btn-gold px-6 py-3 rounded-xl text-sm font-semibold inline-flex items-center gap-2"
              >
                Explore Services
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('contact')}
                className="px-6 py-3 rounded-xl text-sm font-semibold text-[#1E1B4B] border border-[#1E1B4B]/15 hover:bg-white transition-colors"
              >
                Speak with Concierge
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            {
              icon: Heart,
              metric: String(stats.bookingsCount),
              title: 'Event Bookings Recorded',
              desc: 'Real-time event reservations tracked directly through our platform.',
            },
            {
              icon: Music,
              metric: String(stats.seatsCount),
              title: 'Concert Seats Issued',
              desc: 'Interactive arena seat selection and instant digital QR gate passes.',
            },
            {
              icon: Compass,
              metric: String(stats.concertsCount),
              title: 'Live Concerts Active',
              desc: 'Upcoming music concerts published and synchronized live.',
            },
            {
              icon: Award,
              metric: String(stats.servicesCount),
              title: 'Signature Service Divisions',
              desc: 'Weddings, curated travel, concerts, parties, and cinema coverage.',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="bg-white rounded-3xl p-6 luxury-shadow border border-[#1E1B4B]/8 space-y-3"
              >
                <span className="w-10 h-10 rounded-xl bg-[#1E1B4B] text-[#F5B841] flex items-center justify-center">
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </span>
                <p className="font-serif text-3xl font-bold text-[#1E1B4B] tabular-nums">
                  {item.metric}
                </p>
                <h3 className="font-serif text-lg font-bold text-[#1E1B4B]">{item.title}</h3>
                <p className="text-xs text-[#64748B] leading-relaxed">{item.desc}</p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
