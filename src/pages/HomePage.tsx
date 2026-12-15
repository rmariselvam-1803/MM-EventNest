import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  ShieldCheck,
  Award,
  Users,
  Headphones,
  X,
} from 'lucide-react';
import type { ConcertEvent, RoutePage, ServiceId, ServiceItem, TravelDestination } from '../types';
import { IMAGES } from '../data/mockData';
import { calculateCountdown, formatDisplayDate, formatINR } from '../utils/format';
import { SmartImage } from '../components/SmartImage';
import { ServiceIcon } from '../components/ServiceIcon';

interface HomePageProps {
  services: ServiceItem[];
  destinations?: TravelDestination[];
  concerts: ConcertEvent[];
  activeBookingsCount?: number;
  bookedSeatsCount?: number;
  onNavigate: (page: RoutePage) => void;
  onSelectService: (serviceId: ServiceId) => void;
  onSelectConcert: (concertId: string) => void;
  onStartBooking: (serviceId: ServiceId, planId?: string) => void;
}

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Explore Curated Experiences',
    desc: 'Browse signature weddings, curated retreats, live arena concerts, corporate galas, and cinema photography.',
  },
  {
    step: '02',
    title: 'Select Your Ideal Tier',
    desc: 'Compare transparent Basic, Premium, and Royal packages—or pick your exact concert seat on our interactive map.',
  },
  {
    step: '03',
    title: 'Reserve with 30% Advance',
    desc: 'Lock in your date instantly with a simple 30% booking advance and clear itemized INR pricing.',
  },
  {
    step: '04',
    title: 'Celebrate Effortlessly',
    desc: 'Our dedicated event directors and QR gate teams handle every cue so you savor every moment.',
  },
];

const WHY_CHOOSE_US = [
  {
    icon: Award,
    title: 'Architectural Event Craft',
    desc: 'In-house floral sculptors, lighting designers, and acoustic engineers deliver five-star hospitality standards.',
  },
  {
    icon: ShieldCheck,
    title: 'Transparent Indian Rupee Pricing',
    desc: 'Zero hidden surcharges. Every package shows exact inclusions, 30% advance terms, and clear timelines upfront.',
  },
  {
    icon: Users,
    title: 'Dedicated Production Director',
    desc: 'A single senior point of contact orchestrates vendors, timelines, and hospitality from first consult to final toast.',
  },
  {
    icon: Headphones,
    title: 'Instant Digital Ticketing & Support',
    desc: 'Real-time concert seat selection, instant QR gate passes, and responsive WhatsApp concierge support.',
  },
];

function AnimatedCounter({ target, suffix }: { target: number; suffix: string }) {
  const [val, setVal] = useState(target);

  useEffect(() => {
    let frameId = 0;
    let start: number | null = null;
    const duration = 750;

    const tick = (now: number) => {
      if (start === null) start = now;
      const progress = Math.max(0, Math.min(1, (now - start) / duration));
      const eased = 1 - Math.pow(1 - progress, 3);
      setVal(Math.round(target * eased));
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      }
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [target]);

  return (
    <span className="tabular-nums">
      {val.toLocaleString('en-IN')}
      {suffix}
    </span>
  );
}

export function HomePage({
  services,
  destinations = [],
  concerts,
  activeBookingsCount = 0,
  bookedSeatsCount = 0,
  onNavigate,
  onSelectService,
  onSelectConcert,
  onStartBooking,
}: HomePageProps) {
  const featuredConcert = concerts.find((c) => c.isFeatured) || concerts[0];
  const defaultService = services[0];
  const defaultPlan =
    defaultService?.plans.find((p) => p.isPopular) || defaultService?.plans[0];
  const liveStats = [
    { target: activeBookingsCount, suffix: '', label: 'Active Event Bookings' },
    { target: bookedSeatsCount, suffix: '', label: 'Concert Seats Booked' },
    { target: concerts.length, suffix: '', label: 'Upcoming Live Concerts' },
    { target: services.length, suffix: '', label: 'Service Divisions Live' },
  ];

  // Target countdown 14 days ahead from mount for lively visual ticker
  const targetTimestamp = useMemo(() => Date.now() + (14 * 86400 + 7 * 3600 + 42 * 60 + 18) * 1000, []);
  const [countdown, setCountdown] = useState(() => calculateCountdown(targetTimestamp));
  const [lightboxItem, setLightboxItem] = useState<{
    id: string;
    title: string;
    category: string;
    location: string;
    image: string;
    span: string;
  } | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCountdown(calculateCountdown(targetTimestamp, Date.now()));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [targetTimestamp]);

  return (
    <div className="bg-[#FAF8F5]">
      {/* 1. Full-Screen Luxury Hero */}
      <section className="relative min-h-[82vh] flex items-center overflow-hidden">
        <div className="absolute inset-0">
          <SmartImage
            src={IMAGES.heroGala}
            alt="Luxury Indian royal evening gala courtyard with golden chandeliers"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#1E1B4B]/92 via-[#1E1B4B]/76 to-[#4C1D95]/62" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#1E1B4B]/80 via-transparent to-[#1E1B4B]/30" />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-24 w-full">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-7 space-y-6">
              <p className="text-sm font-medium tracking-wide text-[#F5B841]">
                MM EventNest · Celebrate Every Moment
              </p>
              <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-bold text-white leading-[1.1] tracking-tight">
                Bespoke Celebrations &amp; Live Arena Experiences
              </h1>
              <p className="text-base sm:text-lg text-white/85 max-w-xl leading-relaxed">
                From palatial floral weddings and South Indian luxury retreats to reserved-seat
                music concerts and 4K cinema storytelling—orchestrated under one roof.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('services')}
                  className="btn-gold px-7 py-3.5 rounded-2xl text-sm sm:text-base font-semibold inline-flex items-center gap-2 whitespace-nowrap"
                >
                  Explore Event Services
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('concerts')}
                  className="px-7 py-3.5 rounded-2xl text-sm sm:text-base font-semibold text-white bg-white/12 hover:bg-white/20 border border-white/25 backdrop-blur-md transition-colors whitespace-nowrap"
                >
                  Book Concert Seats
                </button>
              </div>
            </div>

            {/* Hero Glassmorphism Concierge Spotlight Card */}
            <div className="lg:col-span-5">
              <div className="glass-card-dark rounded-3xl p-6 sm:p-7 text-white space-y-5 shadow-2xl">
                <div className="flex items-center justify-between border-b border-white/15 pb-4">
                  <div>
                    <p className="text-xs text-[#F5B841] font-medium">Signature Starting Rates</p>
                    <h2 className="font-serif text-xl font-semibold text-white mt-0.5">
                      Curated Event Packages
                    </h2>
                  </div>
                  <span className="text-xs text-white/75">30% Advance</span>
                </div>

                <div className="space-y-3">
                  {services.slice(0, 4).map((svc) => (
                    <button
                      key={svc.id}
                      type="button"
                      onClick={() => onSelectService(svc.id)}
                      className="w-full flex items-center justify-between gap-3 p-3 rounded-2xl bg-white/8 hover:bg-white/16 border border-white/10 transition-colors text-left"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-9 h-9 rounded-xl bg-[#F5B841]/20 text-[#F5B841] flex items-center justify-center shrink-0">
                          <ServiceIcon name={svc.iconName} className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white truncate">{svc.shortTitle}</p>
                          <p className="text-xs text-white/65 truncate">
                            {svc.id === 'travel'
                              ? `${destinations.length || 10} destinations · 3 tiers each`
                              : `${svc.plans.length} curated tiers`}
                          </p>
                        </div>
                      </div>
                      <span className="text-sm font-semibold text-[#F5B841] tabular-nums shrink-0">
                        {formatINR(svc.startingPrice)}
                      </span>
                    </button>
                  ))}
                </div>

                {defaultService && (
                  <button
                    type="button"
                    onClick={() => onStartBooking(defaultService.id, defaultPlan?.id)}
                    className="w-full py-3 rounded-xl bg-white text-[#1E1B4B] hover:bg-[#FAF8F5] font-semibold text-sm transition-colors"
                  >
                    Start Custom Event Booking
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Live Platform Stats Strip */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-10 relative z-20">
        <div className="bg-white rounded-3xl luxury-shadow border border-[#1E1B4B]/8 p-6 sm:p-8 grid grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
          {liveStats.map((stat) => (
            <div key={stat.label} className="text-center lg:text-left">
              <p className="font-serif text-3xl sm:text-4xl font-bold text-[#1E1B4B]">
                <AnimatedCounter target={stat.target} suffix={stat.suffix} />
              </p>
              <p className="text-xs sm:text-sm text-[#64748B] mt-1">{stat.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Five Signature Services */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-24">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-12">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold text-[#4C1D95]">Signature Offerings</p>
            <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#1E1B4B] mt-2">
              Five Experiences Crafted for Life’s Finest Milestones
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('services')}
            className="text-sm font-semibold text-[#4C1D95] hover:text-[#1E1B4B] inline-flex items-center gap-1.5 self-start md:self-auto whitespace-nowrap"
          >
            Compare All Packages
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
          {services.map((service, idx) => (
            <article
              key={service.id}
              className={`bg-white rounded-3xl overflow-hidden luxury-shadow luxury-shadow-hover border border-[#1E1B4B]/6 flex flex-col ${
                idx === 0 ? 'lg:col-span-2' : ''
              }`}
            >
              <div className={`relative overflow-hidden ${idx === 0 ? 'h-64 sm:h-72' : 'h-56'}`}>
                <SmartImage
                  src={service.image}
                  alt={service.title}
                  className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#1E1B4B]/75 via-[#1E1B4B]/15 to-transparent" />
                <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between gap-3 text-white">
                  <div className="flex items-center gap-2.5">
                    <span className="w-9 h-9 rounded-xl bg-[#1E1B4B]/80 backdrop-blur-md border border-[#F5B841]/40 text-[#F5B841] flex items-center justify-center shrink-0">
                      <ServiceIcon name={service.iconName} className="w-4 h-4" />
                    </span>
                    <span className="text-xs font-medium text-white/90">
                      {service.id === 'travel'
                        ? `${service.category} · ${destinations.length || 10} Destinations`
                        : `${service.category} · ${service.plans.length} Plans`}
                    </span>
                  </div>
                  <span className="text-sm font-semibold text-[#F5B841] tabular-nums">
                    From {formatINR(service.startingPrice)}
                  </span>
                </div>
              </div>

              <div className="p-6 flex flex-col flex-1 justify-between gap-5">
                <div>
                  <h3 className="font-serif text-xl sm:text-2xl font-bold text-[#1E1B4B]">
                    {service.title}
                  </h3>
                  <p className="text-sm text-[#64748B] mt-2 leading-relaxed">
                    {service.description}
                  </p>
                </div>

                <div className="pt-4 border-t border-[#1E1B4B]/8 flex items-center justify-between gap-4">
                  <span className="text-xs text-[#64748B] tabular-nums">
                    {service.id === 'travel'
                      ? 'Economy · Standard · Luxury'
                      : service.plans.map((p) => p.name).join(' · ')}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectService(service.id)}
                    className="text-sm font-semibold text-[#1E1B4B] hover:text-[#4C1D95] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    {service.id === 'travel' ? 'Explore Destinations' : 'View Plans'}
                    <ArrowRight className="w-4 h-4 text-[#F5B841]" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* 4. Upcoming Concert Banner with Live Countdown */}
      {featuredConcert && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-20">
          <div className="relative rounded-3xl overflow-hidden hero-gradient text-white luxury-shadow">
            <div className="absolute inset-0 opacity-35">
              <SmartImage
                src={featuredConcert.image}
                alt={featuredConcert.title}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="absolute inset-0 bg-gradient-to-r from-[#1E1B4B]/95 via-[#1E1B4B]/82 to-[#4C1D95]/72" />

            <div className="relative z-10 p-8 sm:p-12 lg:p-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7 space-y-4">
                <p className="text-sm font-semibold text-[#F5B841]">
                  Upcoming Headline Concert · Live Seat Map Open
                </p>
                <h2 className="font-serif text-3xl sm:text-4xl font-bold text-white leading-tight">
                  {featuredConcert.title}
                </h2>
                <p className="text-base text-white/85">{featuredConcert.artist}</p>
                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-white/80 pt-1">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-[#F5B841]" aria-hidden="true" />
                    {formatDisplayDate(featuredConcert.date)}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-[#F5B841]" aria-hidden="true" />
                    {featuredConcert.time}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-[#F5B841]" aria-hidden="true" />
                    {featuredConcert.venue}, {featuredConcert.city}
                  </span>
                </div>
                <p className="text-xs text-white/75 pt-1 tabular-nums">
                  Audience Tickets: VIP {formatINR(featuredConcert.tierPrices.vip)} · Gold{' '}
                  {formatINR(featuredConcert.tierPrices.gold)} · Regular{' '}
                  {formatINR(featuredConcert.tierPrices.regular)}
                </p>
              </div>

              <div className="lg:col-span-5 flex flex-col items-start lg:items-end gap-6">
                <div className="grid grid-cols-4 gap-3 w-full max-w-sm">
                  {[
                    { value: countdown.days, label: 'Days' },
                    { value: countdown.hours, label: 'Hours' },
                    { value: countdown.minutes, label: 'Mins' },
                    { value: countdown.seconds, label: 'Secs' },
                  ].map((unit) => (
                    <div
                      key={unit.label}
                      className="glass-card-dark rounded-2xl py-3.5 px-2 text-center"
                    >
                      <p className="font-serif text-2xl sm:text-3xl font-bold text-[#F5B841] tabular-nums">
                        {String(unit.value).padStart(2, '0')}
                      </p>
                      <p className="text-xs text-white/75 mt-1">{unit.label}</p>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => onSelectConcert(featuredConcert.id)}
                    className="btn-gold px-7 py-3.5 rounded-2xl text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap"
                  >
                    Book Tickets
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('concerts')}
                    className="px-5 py-3.5 rounded-2xl text-sm font-medium text-white border border-white/25 hover:bg-white/10 transition-colors whitespace-nowrap"
                  >
                    All Concerts
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 5. How It Works in 4 Steps */}
      <section className="bg-white border-y border-[#1E1B4B]/6 py-20 lg:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-14">
            <p className="text-sm font-semibold text-[#4C1D95]">Seamless Process</p>
            <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#1E1B4B] mt-2">
              From Vision to Celebration in Four Clear Steps
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {HOW_IT_WORKS.map((item) => (
              <div key={item.step} className="space-y-3">
                <span className="font-serif text-4xl font-bold text-[#F5B841] tabular-nums">
                  {item.step}
                </span>
                <h3 className="font-serif text-xl font-bold text-[#1E1B4B]">{item.title}</h3>
                <p className="text-sm text-[#64748B] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Why Choose MM EventNest */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-5 space-y-5">
            <p className="text-sm font-semibold text-[#4C1D95]">Why MM EventNest</p>
            <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#1E1B4B]">
              White-Glove Hospitality Meets Modern Ticketing Precision
            </h2>
            <p className="text-base text-[#64748B] leading-relaxed">
              Every milestone deserves calm, meticulous planning. We pair senior South Indian event
              designers with transparent digital booking, 30% advance protection, and instant QR
              check-in technology.
            </p>
            <div className="pt-2 space-y-2.5 text-sm text-[#1E293B]">
              {[
                'Verified luxury venue & floral partner network across 18 cities',
                'Instant booking receipts & live status tracking in My Bookings',
                'Dedicated gate check-in scanner for zero-queue concert admissions',
              ].map((line) => (
                <p key={line} className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#16A34A] mt-0.5 shrink-0" aria-hidden="true" />
                  <span>{line}</span>
                </p>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6">
            {WHY_CHOOSE_US.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div
                  key={pillar.title}
                  className="bg-white rounded-3xl p-6 luxury-shadow border border-[#1E1B4B]/6 space-y-3"
                >
                  <span className="w-11 h-11 rounded-2xl bg-[#1E1B4B] text-[#F5B841] flex items-center justify-center">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <h3 className="font-serif text-xl font-bold text-[#1E1B4B]">{pillar.title}</h3>
                  <p className="text-sm text-[#64748B] leading-relaxed">{pillar.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 7. Curated Event Gallery */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-24">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-12">
          <div>
            <p className="text-sm font-semibold text-[#4C1D95]">Event Portfolio</p>
            <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#1E1B4B] mt-2">
              Moments Captured Across India
            </h2>
          </div>
          <p className="text-sm text-[#64748B]">Click any photograph to inspect full view</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-5 auto-rows-[230px]">
          {(() => {
            const dynamicItems: {
              id: string;
              title: string;
              category: string;
              location: string;
              image: string;
              span: string;
            }[] = [];
            const seen = new Set<string>();
            services.forEach((svc) => {
              const urls = Array.from(
                new Set([...(svc.images ?? []), svc.image].filter(Boolean))
              );
              urls.forEach((url, i) => {
                if (seen.has(url) || dynamicItems.length >= 6) return;
                seen.add(url);
                dynamicItems.push({
                  id: `gal-svc-${svc.id}-${i}`,
                  title: svc.title,
                  category: svc.category,
                  location: 'Curated Portfolio',
                  image: url,
                  span:
                    dynamicItems.length === 0
                      ? 'md:col-span-2 md:row-span-2'
                      : dynamicItems.length === 3
                      ? 'md:col-span-2 md:row-span-1'
                      : 'md:col-span-1 md:row-span-1',
                });
              });
            });
            destinations.forEach((dest) => {
              if (!dest.image || seen.has(dest.image) || dynamicItems.length >= 6) return;
              seen.add(dest.image);
              dynamicItems.push({
                id: `gal-dest-${dest.id}`,
                title: dest.name,
                category: dest.region,
                location: dest.name,
                image: dest.image,
                span: 'md:col-span-1 md:row-span-1',
              });
            });
            concerts.forEach((c) => {
              if (!c.image || seen.has(c.image) || dynamicItems.length >= 6) return;
              seen.add(c.image);
              dynamicItems.push({
                id: `gal-con-${c.id}`,
                title: c.title,
                category: c.genre || 'Live Concert',
                location: c.city,
                image: c.image,
                span: 'md:col-span-1 md:row-span-1',
              });
            });

            if (dynamicItems.length === 0) {
              return (
                <div className="md:col-span-4 bg-white rounded-3xl p-10 text-center border border-[#1E1B4B]/8">
                  <p className="font-serif text-xl font-bold text-[#1E1B4B]">
                    Portfolio Gallery Awaits Uploads
                  </p>
                  <p className="text-sm text-[#64748B] mt-1">
                    Upload service, travel, or concert showcase images from the Admin Console to feature them here.
                  </p>
                </div>
              );
            }

            return dynamicItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setLightboxItem(item)}
                className={`group relative rounded-3xl overflow-hidden luxury-shadow text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B841] ${item.span}`}
              >
                <SmartImage
                  src={item.image}
                  alt={item.title}
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#1E1B4B]/85 via-[#1E1B4B]/20 to-transparent" />
                <div className="absolute bottom-4 left-5 right-5 text-white">
                  <p className="text-xs text-[#F5B841] font-medium">
                    {item.category} · {item.location}
                  </p>
                  <p className="font-serif text-lg font-semibold mt-0.5">{item.title}</p>
                </div>
              </button>
            ));
          })()}
        </div>
      </section>

      {/* Gallery Lightbox Modal */}
      {lightboxItem && (
        <div
          className="fixed inset-0 z-50 bg-[#1E1B4B]/85 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={lightboxItem.title}
        >
          <div className="bg-white rounded-3xl overflow-hidden max-w-4xl w-full shadow-2xl">
            <div className="relative h-[55vh] max-h-[540px]">
              <SmartImage
                src={lightboxItem.image}
                alt={lightboxItem.title}
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => setLightboxItem(null)}
                aria-label="Close gallery preview"
                className="absolute top-4 right-4 w-10 h-10 rounded-full bg-[#1E1B4B]/85 text-white flex items-center justify-center hover:bg-[#1E1B4B] transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-[#4C1D95]">
                  {lightboxItem.category} · {lightboxItem.location}
                </p>
                <h3 className="font-serif text-2xl font-bold text-[#1E1B4B] mt-1">
                  {lightboxItem.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setLightboxItem(null);
                  onNavigate('services');
                }}
                className="btn-gold px-6 py-3 rounded-xl text-sm font-semibold whitespace-nowrap"
              >
                Plan Similar Event
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
