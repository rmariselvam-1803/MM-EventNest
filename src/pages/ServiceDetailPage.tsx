import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Images,
  MapPin,
  Search,
  SlidersHorizontal,
  Star,
  Ticket,
  X,
} from 'lucide-react';
import type {
  RoutePage,
  ServiceCustomizationRequest,
  ServiceId,
  ServiceItem,
  TravelAccommodationTier,
  TravelCustomizationRequest,
  TravelDestination,
  TravelTransportPreference,
} from '../types';
import { formatINR } from '../utils/format';
import { SmartImage } from '../components/SmartImage';
import { ServiceIcon } from '../components/ServiceIcon';
import { ServiceCustomizerModal } from '../components/ServiceCustomizerModal';
import { TravelCustomizerModal } from '../components/TravelCustomizerModal';
import { VenueMapModal } from '../components/VenueMapModal';

interface ServiceDetailPageProps {
  service: ServiceItem;
  destinations?: TravelDestination[];
  onBack: () => void;
  onBookPlan: (serviceId: ServiceId, planId: string) => void;
  onNavigate: (page: RoutePage) => void;
  onSubmitTravelCustomization?: (input: {
    destinationId: string;
    packageId: string;
    travellers: number;
    accommodation: TravelAccommodationTier;
    transportation: TravelTransportPreference;
    additionalSightseeing: string;
    preferredDate: string;
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    notes?: string;
  }) => Promise<TravelCustomizationRequest>;
  onSubmitServiceCustomization?: (input: {
    serviceId: ServiceId;
    planId: string;
    eventDate: string;
    location: string;
    expectedGuests: number;
    eventType?: string;
    coverageDuration?: string;
    requestedArtistOrDirector?: string;
    selectedAddonIds?: string[];
    customNotes?: string;
    customerName: string;
    customerEmail: string;
    customerPhone: string;
  }) => Promise<ServiceCustomizationRequest>;
}

export function ServiceDetailPage({
  service,
  destinations = [],
  onBack,
  onBookPlan,
  onNavigate,
  onSubmitTravelCustomization,
  onSubmitServiceCustomization,
}: ServiceDetailPageProps) {
  const [regionFilter, setRegionFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [customizerTarget, setCustomizerTarget] = useState<{
    destinationId: string;
    packageId: string;
  } | null>(null);
  const [serviceCustomizerPlanId, setServiceCustomizerPlanId] = useState<string | null>(null);
  const [mapDestination, setMapDestination] = useState<TravelDestination | null>(null);
  const [previewGalleryImg, setPreviewGalleryImg] = useState<string | null>(null);

  const galleryImages = Array.from(
    new Set(
      [...(Array.isArray(service.images) ? service.images : []), service.image].filter(
        (u): u is string => Boolean(u && u.trim())
      )
    )
  );

  const regions = ['All', ...Array.from(new Set(destinations.map((d) => d.region)))];
  const filteredDestinations = destinations.filter((dest) => {
    const matchesRegion = regionFilter === 'All' || dest.region === regionFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      dest.name.toLowerCase().includes(q) ||
      dest.region.toLowerCase().includes(q) ||
      dest.tagline.toLowerCase().includes(q);
    return matchesRegion && matchesSearch;
  });

  return (
    <div className="bg-[#FAF8F5] min-h-screen pb-20">
      {/* Hero Banner */}
      <section className="relative min-h-[420px] flex items-end overflow-hidden">
        <div className="absolute inset-0">
          <SmartImage
            src={service.image}
            alt={service.title}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#1E1B4B] via-[#1E1B4B]/70 to-[#4C1D95]/40" />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 w-full text-white">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm text-white/80 hover:text-[#F5B841] mb-6 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            All Services
          </button>

          <div className="flex items-center gap-3 mb-3">
            <span className="w-11 h-11 rounded-2xl bg-[#F5B841]/20 border border-[#F5B841]/50 text-[#F5B841] flex items-center justify-center">
              <ServiceIcon name={service.iconName} className="w-5 h-5" />
            </span>
            <span className="text-sm font-medium text-[#F5B841]">
              {service.category} · {service.tagline}
            </span>
          </div>

          <h1 className="font-serif text-4xl sm:text-5xl font-bold max-w-3xl">
            {service.title}
          </h1>
          <p className="text-base text-white/85 max-w-2xl mt-4 leading-relaxed">
            {service.longDescription}
          </p>
        </div>
      </section>

      {/* Admin-Managed Service Image Showcase Gallery */}
      {galleryImages.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10">
          <div className="flex items-center justify-between gap-4 mb-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#4C1D95] inline-flex items-center gap-1.5">
              <Images className="w-4 h-4" aria-hidden="true" />
              {service.title} Gallery ({galleryImages.length})
            </p>
            <p className="text-xs text-[#64748B]">Click any photo to view full size</p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {galleryImages.map((imgUrl, idx) => (
              <button
                key={`${imgUrl}-${idx}`}
                type="button"
                onClick={() => setPreviewGalleryImg(imgUrl)}
                className="group relative aspect-[16/10] rounded-2xl overflow-hidden luxury-shadow border border-[#1E1B4B]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B841]"
              >
                <SmartImage
                  src={imgUrl}
                  alt={`${service.title} showcase ${idx + 1}`}
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                {idx === 0 && (
                  <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-[#1E1B4B]/85 text-[#F5B841] text-[10px] font-semibold">
                    Cover
                  </span>
                )}
              </button>
            ))}
          </div>
        </section>
      )}

      {previewGalleryImg && (
        <div
          className="fixed inset-0 z-50 bg-[#1E1B4B]/85 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setPreviewGalleryImg(null)}
        >
          <div
            className="relative max-w-4xl w-full rounded-3xl overflow-hidden bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewGalleryImg(null)}
              aria-label="Close image preview"
              className="absolute top-4 right-4 z-10 w-10 h-10 rounded-full bg-[#1E1B4B]/85 text-white flex items-center justify-center hover:bg-[#1E1B4B]"
            >
              <X className="w-5 h-5" />
            </button>
            <SmartImage
              src={previewGalleryImg}
              alt={service.title}
              className="w-full max-h-[80vh] object-contain bg-[#1E1B4B]"
            />
          </div>
        </div>
      )}

      {/* Travel Destinations Grid (for Travel Service) */}
      {service.id === 'travel' ? (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 space-y-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div>
              <p className="text-sm font-semibold text-[#4C1D95]">
                {destinations.length} Curated Destinations · Economy, Standard &amp; Luxury
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#1E1B4B] mt-1">
                Choose Your Destination &amp; Package
              </h2>
              <p className="text-sm text-[#64748B] mt-1.5 max-w-2xl">
                Every destination offers Economy, Standard, and Luxury packages per person, or customize any trip with your preferred stay, transport, and extra sightseeing.
              </p>
            </div>

            {onSubmitTravelCustomization && destinations.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setCustomizerTarget({
                    destinationId: destinations[0].id,
                    packageId:
                      destinations[0].packages.find((p) => p.isPopular)?.id ||
                      destinations[0].packages[0]?.id ||
                      '',
                  })
                }
                className="btn-gold px-5 py-3 rounded-xl text-sm font-semibold inline-flex items-center gap-2 self-start lg:self-auto whitespace-nowrap"
              >
                <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                Customize Any Package
              </button>
            )}
          </div>

          {/* Filter & Search Bar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white rounded-2xl p-4 luxury-shadow border border-[#1E1B4B]/8">
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter destinations by region">
              {regions.map((region) => (
                <button
                  key={region}
                  type="button"
                  role="tab"
                  aria-selected={regionFilter === region}
                  onClick={() => setRegionFilter(region)}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
                    regionFilter === region
                      ? 'bg-[#1E1B4B] text-[#F5B841]'
                      : 'bg-[#FAF8F5] text-[#64748B] hover:text-[#1E1B4B]'
                  }`}
                >
                  {region}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-72">
              <Search
                className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <label htmlFor="dest-search" className="sr-only">
                Search destinations
              </label>
              <input
                id="dest-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Ooty, Goa, Munnar..."
                className="w-full pl-10 pr-4 py-2 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B] focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
              />
            </div>
          </div>

          {filteredDestinations.length === 0 ? (
            <div className="bg-white rounded-3xl p-12 text-center luxury-shadow border border-[#1E1B4B]/8">
              <p className="font-serif text-2xl font-bold text-[#1E1B4B]">
                No destinations match your filter
              </p>
              <button
                type="button"
                onClick={() => {
                  setRegionFilter('All');
                  setSearchQuery('');
                }}
                className="mt-4 btn-gold px-6 py-2.5 rounded-xl text-sm font-semibold"
              >
                Show All Destinations
              </button>
            </div>
          ) : (
            <div className="space-y-10">
              {filteredDestinations.map((dest) => {
                const starting =
                  dest.packages.length > 0
                    ? Math.min(...dest.packages.map((p) => p.price))
                    : 0;
                return (
                  <article
                    key={dest.id}
                    className="bg-white rounded-3xl overflow-hidden luxury-shadow border border-[#1E1B4B]/8"
                  >
                    {/* Destination Header Split */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 border-b border-[#1E1B4B]/8">
                      <div className="lg:col-span-5 relative min-h-[260px]">
                        <SmartImage
                          src={dest.image}
                          alt={`${dest.name} travel destination`}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#1E1B4B]/85 via-[#1E1B4B]/20 to-transparent" />
                        <div className="absolute bottom-4 left-5 right-5 flex items-end justify-between gap-3 text-white">
                          <div>
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#F5B841]">
                              <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                              {dest.region}
                            </span>
                            <h3 className="font-serif text-3xl font-bold mt-0.5">{dest.name}</h3>
                          </div>
                          <span className="px-3 py-1 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-xs font-semibold inline-flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-[#F5B841]" aria-hidden="true" />
                            {dest.duration}
                          </span>
                        </div>
                      </div>

                      <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-4">
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-[#4C1D95]">{dest.tagline}</p>
                            {starting > 0 && (
                              <span className="text-xs font-bold text-[#1E1B4B] bg-[#F5B841]/25 px-3 py-1 rounded-full tabular-nums">
                                Starting {formatINR(starting)} / person
                              </span>
                            )}
                          </div>
                          <p className="text-sm sm:text-base text-[#64748B] mt-3 leading-relaxed">
                            {dest.description}
                          </p>
                        </div>

                        {dest.packages.length > 0 && (
                          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex flex-wrap items-center gap-3">
                              <span className="text-xs text-[#64748B]">
                                {dest.packages.length} curated tiers · 30% booking advance
                              </span>
                              <button
                                type="button"
                                onClick={() => setMapDestination(dest)}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[#4C1D95] underline hover:text-[#1E1B4B]"
                              >
                                <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                                View Location Map
                              </button>
                            </div>
                            {onSubmitTravelCustomization && (
                              <button
                                type="button"
                                onClick={() =>
                                  setCustomizerTarget({
                                    destinationId: dest.id,
                                    packageId:
                                      dest.packages.find((p) => p.isPopular)?.id ||
                                      dest.packages[0].id,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4C1D95] hover:text-[#1E1B4B]"
                              >
                                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                                Customize {dest.name} Trip →
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* 3 Packages Grid: Economy, Standard, Luxury */}
                    <div className="p-6 sm:p-8 bg-[#FAF8F5]/60">
                      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
                        {dest.packages.map((pkg) => {
                          const isPopular = Boolean(pkg.isPopular);
                          return (
                            <div
                              key={pkg.id}
                              className={`relative rounded-2xl p-6 flex flex-col justify-between transition-all ${
                                isPopular
                                  ? 'bg-[#1E1B4B] text-white ring-2 ring-[#F5B841] shadow-xl'
                                  : 'bg-white text-[#1E293B] border border-[#1E1B4B]/10 shadow-sm'
                              }`}
                            >
                              {isPopular && (
                                <div className="absolute -top-3 left-6 px-3 py-0.5 rounded-full bg-[#F5B841] text-[#1E1B4B] text-[11px] font-bold inline-flex items-center gap-1 shadow">
                                  <Star className="w-3 h-3 fill-current" aria-hidden="true" />
                                  Most Popular
                                </div>
                              )}

                              <div>
                                <div className="flex items-center justify-between gap-2">
                                  <h4
                                    className={`font-serif text-xl font-bold ${
                                      isPopular ? 'text-white' : 'text-[#1E1B4B]'
                                    }`}
                                  >
                                    {pkg.name}
                                  </h4>
                                  <span
                                    className={`text-[11px] font-medium ${
                                      isPopular ? 'text-[#F5B841]' : 'text-[#4C1D95]'
                                    }`}
                                  >
                                    {pkg.duration}
                                  </span>
                                </div>
                                <p
                                  className={`text-xs mt-0.5 ${
                                    isPopular ? 'text-white/75' : 'text-[#64748B]'
                                  }`}
                                >
                                  {pkg.subtitle}
                                </p>

                                <div className="mt-4 pb-4 border-b border-current/10">
                                  <p
                                    className={`font-serif text-3xl font-bold tabular-nums ${
                                      isPopular ? 'text-[#F5B841]' : 'text-[#1E1B4B]'
                                    }`}
                                  >
                                    {formatINR(pkg.price)}
                                  </p>
                                  <p
                                    className={`text-[11px] mt-0.5 ${
                                      isPopular ? 'text-white/70' : 'text-[#64748B]'
                                    }`}
                                  >
                                    per person · 30% advance ({formatINR(Math.round(pkg.price * 0.3))})
                                  </p>
                                </div>

                                <p
                                  className={`text-xs mt-4 leading-relaxed ${
                                    isPopular ? 'text-white/85' : 'text-[#64748B]'
                                  }`}
                                >
                                  {pkg.description}
                                </p>

                                <ul className="mt-4 space-y-2">
                                  {pkg.features.map((feat) => (
                                    <li key={feat} className="flex items-start gap-2 text-xs">
                                      <Check
                                        className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                                          isPopular ? 'text-[#F5B841]' : 'text-[#16A34A]'
                                        }`}
                                        aria-hidden="true"
                                      />
                                      <span className={isPopular ? 'text-white/90' : 'text-[#1E293B]'}>
                                        {feat}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              </div>

                              <div className="mt-6 space-y-2">
                                <button
                                  type="button"
                                  onClick={() => onBookPlan('travel', pkg.id)}
                                  className={`w-full py-3 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                                    isPopular
                                      ? 'btn-gold'
                                      : 'bg-[#1E1B4B] text-white hover:bg-[#4C1D95]'
                                  }`}
                                >
                                  Book {pkg.name}
                                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                                {onSubmitTravelCustomization && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setCustomizerTarget({
                                        destinationId: dest.id,
                                        packageId: pkg.id,
                                      })
                                    }
                                    className={`w-full py-2.5 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 border transition-colors ${
                                      isPopular
                                        ? 'border-white/25 text-white hover:bg-white/10'
                                        : 'border-[#1E1B4B]/15 text-[#1E1B4B] hover:bg-[#FAF8F5]'
                                    }`}
                                  >
                                    <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                                    Customize Package
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        /* Non-travel services: exact existing 3-plan cards */
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <p className="text-sm font-semibold text-[#4C1D95]">
              {service.id === 'concert' ? 'Organizer Production Plans' : 'Tailored Packages'}
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#1E1B4B] mt-2">
              Choose Your Preferred Plan
            </h2>
            <p className="text-sm text-[#64748B] mt-2">
              Reserve any plan with just a 30% booking advance. Balance payable 7 days prior to the
              event.
            </p>
          </div>

          {service.plans.length === 0 ? (
            <div className="bg-white rounded-3xl p-12 text-center luxury-shadow border border-[#1E1B4B]/8">
              <p className="font-serif text-2xl font-bold text-[#1E1B4B]">No plans published yet</p>
              <p className="text-sm text-[#64748B] mt-2">
                Add Basic, Premium, or Royal packages for {service.title} in the Admin Console.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-stretch">
              {service.plans.map((plan) => {
              const isPopular = Boolean(plan.isPopular);
              return (
                <div
                  key={plan.id}
                  className={`relative rounded-3xl p-7 sm:p-8 flex flex-col justify-between transition-all ${
                    isPopular
                      ? 'bg-[#1E1B4B] text-white ring-2 ring-[#F5B841] shadow-2xl lg:-translate-y-2'
                      : 'bg-white text-[#1E293B] luxury-shadow border border-[#1E1B4B]/8'
                  }`}
                >
                  {isPopular && (
                    <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-[#F5B841] text-[#1E1B4B] text-xs font-bold inline-flex items-center gap-1 shadow-md whitespace-nowrap">
                      <Star className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                      Most Popular
                    </div>
                  )}

                  <div>
                    <p
                      className={`text-xs font-semibold ${
                        isPopular ? 'text-[#F5B841]' : 'text-[#4C1D95]'
                      }`}
                    >
                      {plan.subtitle || service.category}
                    </p>
                    <h3
                      className={`font-serif text-2xl font-bold mt-1 ${
                        isPopular ? 'text-white' : 'text-[#1E1B4B]'
                      }`}
                    >
                      {plan.name}
                    </h3>

                    <div className="mt-5 pb-5 border-b border-current/10">
                      <p className="font-serif text-4xl font-bold tabular-nums">
                        <span className={isPopular ? 'text-[#F5B841]' : 'text-[#1E1B4B]'}>
                          {formatINR(plan.price)}
                        </span>
                      </p>
                      <p className={`text-xs mt-1 ${isPopular ? 'text-white/70' : 'text-[#64748B]'}`}>
                        {plan.unitLabel} · 30% advance ({formatINR(Math.round(plan.price * 0.3))})
                      </p>
                    </div>

                    <p
                      className={`text-sm mt-5 leading-relaxed ${
                        isPopular ? 'text-white/85' : 'text-[#64748B]'
                      }`}
                    >
                      {plan.description}
                    </p>

                    <ul className="mt-6 space-y-3">
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2.5 text-sm">
                          <Check
                            className={`w-4 h-4 mt-0.5 shrink-0 ${
                              isPopular ? 'text-[#F5B841]' : 'text-[#16A34A]'
                            }`}
                            aria-hidden="true"
                          />
                          <span className={isPopular ? 'text-white/90' : 'text-[#1E293B]'}>
                            {feat}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-8 space-y-2.5">
                    <button
                      type="button"
                      onClick={() => onBookPlan(service.id, plan.id)}
                      className={`w-full py-3.5 px-6 rounded-2xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all ${
                        isPopular
                          ? 'btn-gold'
                          : 'bg-[#1E1B4B] text-white hover:bg-[#4C1D95]'
                      }`}
                    >
                      Book {plan.name} Plan
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                    {onSubmitServiceCustomization && (
                      <button
                        type="button"
                        onClick={() => setServiceCustomizerPlanId(plan.id)}
                        className={`w-full py-2.5 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 border transition-colors ${
                          isPopular
                            ? 'border-white/25 text-white hover:bg-white/10'
                            : 'border-[#1E1B4B]/15 text-[#1E1B4B] hover:bg-[#FAF8F5]'
                        }`}
                      >
                        <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                        Customize / Request Quote
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            </div>
          )}

          {service.disclaimer && (
            <div className="mt-8 rounded-2xl bg-[#FFFBEB] border border-[#D97706]/30 p-5 text-xs sm:text-sm text-[#92400E] leading-relaxed">
              <strong className="font-bold text-[#78350F]">Important Celebrity &amp; Artist Notice: </strong>
              {service.disclaimer}
            </div>
          )}

          {(service.additionalServices ?? []).filter((a) => a.available !== false).length > 0 && (
            <div className="mt-12 bg-white rounded-3xl p-7 sm:p-9 luxury-shadow border border-[#1E1B4B]/8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#4C1D95]">
                    Additional Services &amp; Custom Options
                  </p>
                  <h3 className="font-serif text-2xl sm:text-3xl font-bold text-[#1E1B4B] mt-1">
                    Enhance Your {service.shortTitle} Experience
                  </h3>
                  {service.availabilityNote && (
                    <p className="text-xs text-[#64748B] mt-1">{service.availabilityNote}</p>
                  )}
                </div>
                {onSubmitServiceCustomization && (
                  <button
                    type="button"
                    onClick={() =>
                      setServiceCustomizerPlanId(
                        service.plans.find((p) => p.isPopular)?.id || service.plans[0]?.id || ''
                      )
                    }
                    className="btn-gold px-5 py-3 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 shrink-0 self-start sm:self-auto"
                  >
                    <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                    Customize &amp; Request Quote
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {(service.additionalServices ?? [])
                  .filter((a) => a.available !== false)
                  .map((addon) => (
                    <div
                      key={addon.id}
                      className="rounded-2xl bg-[#FAF8F5] border border-[#1E1B4B]/10 p-4 flex flex-col justify-between gap-2"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-bold text-[#1E1B4B]">{addon.name}</p>
                          <span className="text-xs font-bold text-[#4C1D95] shrink-0 tabular-nums">
                            {addon.requiresQuote || addon.price === null
                              ? 'Custom Quote'
                              : formatINR(addon.price)}
                          </span>
                        </div>
                        {addon.description && (
                          <p className="text-xs text-[#64748B] mt-1.5 leading-relaxed">
                            {addon.description}
                          </p>
                        )}
                      </div>
                      <span className="text-[11px] font-medium text-[#475569]">
                        {addon.unitLabel || (addon.requiresQuote ? 'Quoted separately' : 'Add-on service')}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Audience Ticket Tiers Section (Music Concert) */}
      {service.audienceTiers && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-20">
          <div className="bg-white rounded-3xl p-8 sm:p-10 luxury-shadow border border-[#1E1B4B]/8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
              <div>
                <p className="text-sm font-semibold text-[#4C1D95]">
                  Live Audience Concert Passes
                </p>
                <h2 className="font-serif text-3xl font-bold text-[#1E1B4B] mt-1">
                  Reserved Audience Seating Tiers
                </h2>
                <p className="text-sm text-[#64748B] mt-1">
                  Attending one of our live concerts? Choose your zone and reserve seats directly on
                  the interactive arena map.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('concerts')}
                className="btn-gold px-6 py-3 rounded-xl text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap self-start md:self-auto"
              >
                <Ticket className="w-4 h-4" aria-hidden="true" />
                Browse Live Concerts
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {service.audienceTiers.map((tier) => {
                const accent =
                  tier.zone === 'vip'
                    ? 'border-[#F5B841] bg-[#F5B841]/8'
                    : tier.zone === 'gold'
                    ? 'border-[#F59E0B]/40 bg-[#F59E0B]/5'
                    : 'border-[#1E1B4B]/15 bg-[#FAF8F5]';
                return (
                  <div key={tier.zone} className={`rounded-2xl p-6 border ${accent} space-y-4`}>
                    <div className="flex items-center justify-between">
                      <h3 className="font-serif text-xl font-bold text-[#1E1B4B]">{tier.name}</h3>
                      <span className="font-serif text-2xl font-bold text-[#1E1B4B] tabular-nums">
                        {formatINR(tier.price)}
                      </span>
                    </div>
                    <ul className="space-y-2 text-sm text-[#64748B]">
                      {tier.perks.map((perk) => (
                        <li key={perk} className="flex items-start gap-2">
                          <Check className="w-4 h-4 text-[#16A34A] mt-0.5 shrink-0" aria-hidden="true" />
                          <span>{perk}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {serviceCustomizerPlanId && onSubmitServiceCustomization && (
        <ServiceCustomizerModal
          service={service}
          initialPlanId={serviceCustomizerPlanId}
          onClose={() => setServiceCustomizerPlanId(null)}
          onSubmitCustomization={onSubmitServiceCustomization}
        />
      )}

      {customizerTarget && onSubmitTravelCustomization && (
        <TravelCustomizerModal
          destinations={destinations}
          initialDestinationId={customizerTarget.destinationId}
          initialPackageId={customizerTarget.packageId}
          onClose={() => setCustomizerTarget(null)}
          onSubmitCustomization={onSubmitTravelCustomization}
        />
      )}

      <VenueMapModal
        isOpen={Boolean(mapDestination)}
        title={mapDestination?.name || 'Travel Destination'}
        subtitle={
          mapDestination ? `${mapDestination.region} · ${mapDestination.duration}` : undefined
        }
        query={
          mapDestination ? `${mapDestination.name}, ${mapDestination.region}, India` : ''
        }
        onClose={() => setMapDestination(null)}
      />
    </div>
  );
}
