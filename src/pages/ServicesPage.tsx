import { useState } from 'react';
import { ArrowRight, Check, MapPin } from 'lucide-react';
import type { ServiceId, ServiceItem, TravelDestination } from '../types';
import { formatINR } from '../utils/format';
import { SmartImage } from '../components/SmartImage';
import { ServiceIcon } from '../components/ServiceIcon';

interface ServicesPageProps {
  services: ServiceItem[];
  destinations?: TravelDestination[];
  onSelectService: (serviceId: ServiceId) => void;
  onStartBooking: (serviceId: ServiceId, planId?: string) => void;
}

const CATEGORIES = ['All', 'Weddings', 'Travel', 'Concerts', 'Parties', 'Photography'];

export function ServicesPage({
  services,
  destinations = [],
  onSelectService,
  onStartBooking,
}: ServicesPageProps) {
  const [activeCategory, setActiveCategory] = useState('All');

  const filtered =
    activeCategory === 'All'
      ? services
      : services.filter((s) => s.category === activeCategory);

  return (
    <div className="bg-[#FAF8F5] min-h-screen">
      {/* Header Banner */}
      <section className="hero-gradient text-white py-16 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <p className="text-sm font-semibold text-[#F5B841]">Curated Event Catalog</p>
          <h1 className="font-serif text-4xl sm:text-5xl font-bold mt-2 max-w-3xl">
            Luxury Services &amp; Transparent Packages
          </h1>
          <p className="text-base text-white/80 mt-4 max-w-2xl leading-relaxed">
            Explore our five signature divisions—each available in three thoughtfully crafted tiers
            with clear Indian rupee pricing and 30% booking advance.
          </p>

          {/* Interactive Category Filter */}
          <div className="flex flex-wrap items-center gap-2 mt-8" role="tablist" aria-label="Filter services by category">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={activeCategory === cat}
                onClick={() => setActiveCategory(cat)}
                className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  activeCategory === cat
                    ? 'bg-[#F5B841] text-[#1E1B4B] font-semibold'
                    : 'bg-white/10 text-white/85 hover:bg-white/20'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Services List */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-10">
        {filtered.length === 0 ? (
          <div className="bg-white rounded-3xl p-12 text-center luxury-shadow border border-[#1E1B4B]/8">
            <p className="font-serif text-2xl font-bold text-[#1E1B4B]">
              No Services Available in This Category
            </p>
            <p className="text-sm text-[#64748B] mt-2">
              Services published from the Admin Console will appear here automatically.
            </p>
          </div>
        ) : (
          filtered.map((service) => (
          <article
            key={service.id}
            className="bg-white rounded-3xl overflow-hidden luxury-shadow border border-[#1E1B4B]/8 grid grid-cols-1 lg:grid-cols-12"
          >
            <div className="lg:col-span-5 relative min-h-[260px]">
              <SmartImage
                src={service.image}
                alt={service.title}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#1E1B4B]/70 via-transparent to-transparent" />
              <div className="absolute bottom-4 left-5 flex items-center gap-2.5 text-white">
                <span className="w-10 h-10 rounded-xl bg-[#1E1B4B]/85 border border-[#F5B841]/40 text-[#F5B841] flex items-center justify-center">
                  <ServiceIcon name={service.iconName} className="w-5 h-5" />
                </span>
                <div>
                  <p className="text-xs text-[#F5B841] font-medium">{service.category}</p>
                  <p className="text-sm font-semibold tabular-nums">
                    Starting {formatINR(service.startingPrice)}
                    {service.isPerPerson ? ' / person' : ''}
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div>
                <h2 className="font-serif text-2xl sm:text-3xl font-bold text-[#1E1B4B]">
                  {service.title}
                </h2>
                <p className="text-sm sm:text-base text-[#64748B] mt-2 leading-relaxed">
                  {service.description}
                </p>

                {/* Quick 3-plan summary strip OR 10 Travel Destinations Preview */}
                {service.id === 'travel' ? (
                  <div className="space-y-4 mt-6">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {destinations.slice(0, 3).map((dest) => {
                        const starting =
                          dest.packages.length > 0
                            ? Math.min(...dest.packages.map((p) => p.price))
                            : 0;
                        return (
                          <div
                            key={dest.id}
                            className="rounded-2xl p-3.5 border border-[#1E1B4B]/10 bg-[#FAF8F5] flex items-center gap-3"
                          >
                            <SmartImage
                              src={dest.image}
                              alt={dest.name}
                              className="w-12 h-12 rounded-xl object-cover shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[#1E1B4B] truncate">
                                {dest.name}
                              </p>
                              <p className="text-[11px] text-[#64748B] truncate">{dest.duration}</p>
                              <p className="text-xs font-bold text-[#4C1D95] tabular-nums">
                                From {formatINR(starting)}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {destinations.map((dest) => (
                        <span
                          key={dest.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#1E1B4B]/6 text-xs font-medium text-[#1E1B4B]"
                        >
                          <MapPin className="w-3 h-3 text-[#4C1D95]" aria-hidden="true" />
                          {dest.name}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-6">
                      {service.plans.map((plan) => (
                        <div
                          key={plan.id}
                          className={`rounded-2xl p-4 border ${
                            plan.isPopular
                              ? 'border-[#F5B841] bg-[#FAF8F5]'
                              : 'border-[#1E1B4B]/10 bg-white'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-[#1E1B4B]">{plan.name}</span>
                            {plan.isPopular && (
                              <span className="text-[11px] font-semibold text-[#4C1D95]">
                                Most Popular
                              </span>
                            )}
                          </div>
                          <p className="font-serif text-xl font-bold text-[#1E1B4B] mt-1 tabular-nums">
                            {formatINR(plan.price)}
                          </p>
                          <p className="text-xs text-[#64748B] mt-0.5 truncate">
                            {plan.subtitle || plan.unitLabel}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#64748B]">
                      {service.plans[1]?.features.slice(0, 3).map((feat) => (
                        <span key={feat} className="inline-flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5 text-[#16A34A] shrink-0" aria-hidden="true" />
                          {feat}
                        </span>
                      ))}
                    </div>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-[#1E1B4B]/8">
                <button
                  type="button"
                  onClick={() => onSelectService(service.id)}
                  className="btn-gold px-6 py-3 rounded-xl text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap"
                >
                  {service.id === 'travel'
                    ? `Explore ${destinations.length || 10} Destinations`
                    : 'View All 3 Plans'}
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                {service.id !== 'travel' && (
                  <button
                    type="button"
                    onClick={() => onStartBooking(service.id, service.plans[1]?.id)}
                    className="px-5 py-3 rounded-xl text-sm font-semibold text-[#1E1B4B] border border-[#1E1B4B]/15 hover:bg-[#FAF8F5] transition-colors whitespace-nowrap"
                  >
                    Book Popular Plan
                  </button>
                )}
              </div>
            </div>
          </article>
          ))
        )}
      </section>
    </div>
  );
}
