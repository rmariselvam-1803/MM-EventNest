import { ArrowLeft, ArrowRight, Check, Star, Ticket } from 'lucide-react';
import type { RoutePage, ServiceId, ServiceItem } from '../types';
import { formatINR } from '../utils/format';
import { SmartImage } from '../components/SmartImage';
import { ServiceIcon } from '../components/ServiceIcon';

interface ServiceDetailPageProps {
  service: ServiceItem;
  onBack: () => void;
  onBookPlan: (serviceId: ServiceId, planId: string) => void;
  onNavigate: (page: RoutePage) => void;
}

export function ServiceDetailPage({
  service,
  onBack,
  onBookPlan,
  onNavigate,
}: ServiceDetailPageProps) {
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

      {/* 3 Plan Cards */}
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

                <button
                  type="button"
                  onClick={() => onBookPlan(service.id, plan.id)}
                  className={`mt-8 w-full py-3.5 px-6 rounded-2xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all ${
                    isPopular
                      ? 'btn-gold'
                      : 'bg-[#1E1B4B] text-white hover:bg-[#4C1D95]'
                  }`}
                >
                  Book {plan.name} Plan
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      </section>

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
    </div>
  );
}
