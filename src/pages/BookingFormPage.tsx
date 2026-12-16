import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  Download,
  MapPin,
  QrCode,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { QRCodeGraphic, downloadQRCodePng } from '../components/QRCodeGraphic';
import { VenueMapModal } from '../components/VenueMapModal';
import { sanitizePhoneInput } from '../utils/phone';
import type {
  Booking,
  BookingDraft,
  CityRecord,
  RoutePage,
  ServiceId,
  ServiceItem,
  TravelDestination,
  UserAccount,
} from '../types';
import { calculateBookingTotals, validateBookingStep } from '../utils/bookingLogic';
import { formatDisplayDate, formatINR } from '../utils/format';

interface BookingFormPageProps {
  services: ServiceItem[];
  destinations?: TravelDestination[];
  cities?: CityRecord[];
  currentUser?: UserAccount | null;
  onRequireAuth?: (contextLabel: string, onSuccess: (user: UserAccount) => void) => void;
  initialServiceId: ServiceId;
  initialPlanId?: string;
  onCompleteBooking: (booking: Booking) => void;
  onNavigate: (page: RoutePage) => void;
}

const STEPS = [
  { num: 1, label: 'Select Plan' },
  { num: 2, label: 'Event Details' },
  { num: 3, label: 'Customer Info' },
  { num: 4, label: 'Summary & Advance' },
];

export function BookingFormPage({
  services,
  destinations = [],
  cities = [],
  currentUser = null,
  onRequireAuth,
  initialServiceId,
  initialPlanId,
  onCompleteBooking,
  onNavigate,
}: BookingFormPageProps) {
  const defaultService = services.find((s) => s.id === initialServiceId) || services[0];
  const matchedDestFromInit = destinations.find((d) =>
    d.packages.some((p) => p.id === initialPlanId)
  );
  const defaultDest = matchedDestFromInit || destinations[0];
  const defaultTravelPkg =
    defaultDest?.packages.find((p) => p.id === initialPlanId) ||
    defaultDest?.packages.find((p) => p.isPopular) ||
    defaultDest?.packages[0];

  const defaultPlan =
    defaultService.id === 'travel'
      ? defaultTravelPkg
      : defaultService.plans.find((p) => p.id === initialPlanId) ||
        defaultService.plans.find((p) => p.isPopular) ||
        defaultService.plans[0];

  const [selectedDestId, setSelectedDestId] = useState<string>(defaultDest?.id || '');
  const [citySearch, setCitySearch] = useState('');
  const [step, setStep] = useState(1);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmedBooking, setConfirmedBooking] = useState<Booking | null>(null);
  const [showSuccessMap, setShowSuccessMap] = useState(false);

  const [draft, setDraft] = useState<BookingDraft>({
    serviceId: defaultService.id,
    planId: defaultPlan?.id || '',
    eventDate: '',
    city: defaultService.id === 'travel' && defaultDest ? defaultDest.name : '',
    venue: defaultService.id === 'travel' && defaultDest ? `${defaultDest.name} Curated Stay` : '',
    guestCount: defaultService.isPerPerson ? 4 : 150,
    customerName: currentUser?.name || '',
    customerEmail: currentUser?.email || '',
    customerPhone: sanitizePhoneInput((currentUser?.phone || '').slice(-10)),
    notes: '',
    selectedAddonIds: [],
    eventType: 'Wedding',
    coverageDuration: 'Full Day (8 hrs)',
  });

  useEffect(() => {
    if (!currentUser) return;
    setDraft((prev) => ({
      ...prev,
      customerName: prev.customerName || currentUser.name,
      customerEmail: prev.customerEmail || currentUser.email,
      customerPhone:
        prev.customerPhone || sanitizePhoneInput((currentUser.phone || '').slice(-10)),
    }));
  }, [currentUser]);

  const filteredCities = useMemo(() => {
    const q = citySearch.trim().toLowerCase();
    if (!q) return cities;
    return cities.filter(
      (c) => c.name.toLowerCase().includes(q) || (c.state || '').toLowerCase().includes(q)
    );
  }, [cities, citySearch]);

  const selectedCityRecord = useMemo(
    () =>
      cities.find((c) => c.name.trim().toLowerCase() === draft.city.trim().toLowerCase()) || null,
    [cities, draft.city]
  );

  const citySuggestedVenues = useMemo(
    () => selectedCityRecord?.venues ?? [],
    [selectedCityRecord]
  );

  const activeService = useMemo(
    () => services.find((s) => s.id === draft.serviceId) || services[0],
    [services, draft.serviceId]
  );

  const activeDestination = useMemo(
    () => destinations.find((d) => d.id === selectedDestId) || destinations[0],
    [destinations, selectedDestId]
  );

  const activePlansList = useMemo(() => {
    if (activeService.id === 'travel' && activeDestination) {
      return activeDestination.packages.map((p) => ({
        id: p.id,
        name: p.name,
        subtitle: p.subtitle,
        price: p.price,
        unitLabel: 'per person',
        isPopular: p.isPopular,
        description: p.description,
        features: p.features,
      }));
    }
    return activeService.plans;
  }, [activeService, activeDestination]);

  const activePlan = useMemo(
    () =>
      activePlansList.find((p) => p.id === draft.planId) ||
      activePlansList[0] || {
        id: '',
        name: 'Custom',
        subtitle: '',
        price: activeService.startingPrice,
        unitLabel: 'per event',
        description: '',
        features: [],
      },
    [activePlansList, draft.planId, activeService.startingPrice]
  );

  const selectedAddons = useMemo(() => {
    const ids = new Set(draft.selectedAddonIds ?? []);
    return (activeService.additionalServices ?? []).filter(
      (a) =>
        ids.has(a.id) &&
        !a.requiresQuote &&
        typeof a.price === 'number' &&
        Number.isFinite(a.price)
    );
  }, [activeService.additionalServices, draft.selectedAddonIds]);

  const additionalCharges = useMemo(
    () => selectedAddons.reduce((sum, a) => sum + Math.round(Number(a.price) || 0), 0),
    [selectedAddons]
  );

  const totals = useMemo(
    () =>
      calculateBookingTotals(
        activePlan.price,
        draft.guestCount,
        Boolean(activeService.isPerPerson),
        additionalCharges
      ),
    [activePlan.price, draft.guestCount, activeService.isPerPerson, additionalCharges]
  );

  const handleServiceChange = (newServiceId: ServiceId) => {
    const svc = services.find((s) => s.id === newServiceId) || services[0];
    if (svc.id === 'travel' && activeDestination) {
      const popularPkg =
        activeDestination.packages.find((p) => p.isPopular) || activeDestination.packages[0];
      setDraft((prev) => ({
        ...prev,
        serviceId: svc.id,
        planId: popularPkg?.id || '',
        city: activeDestination.name,
        venue: `${activeDestination.name} Curated Stay`,
        guestCount: 4,
        selectedAddonIds: [],
      }));
    } else {
      const popular = svc.plans.find((p) => p.isPopular) || svc.plans[0];
      setDraft((prev) => ({
        ...prev,
        serviceId: svc.id,
        planId: popular?.id || '',
        guestCount: svc.isPerPerson ? 4 : 150,
        selectedAddonIds: [],
      }));
    }
    setErrors({});
  };

  const handleDestinationChange = (nextDestId: string) => {
    setSelectedDestId(nextDestId);
    const dest = destinations.find((d) => d.id === nextDestId);
    if (!dest) return;
    const popularPkg = dest.packages.find((p) => p.isPopular) || dest.packages[0];
    setDraft((prev) => ({
      ...prev,
      planId: popularPkg?.id || '',
      city: dest.name,
      venue: `${dest.name} Curated Stay`,
    }));
  };

  const handleNext = () => {
    const stepErrors = validateBookingStep(step, draft);
    if (Object.keys(stepErrors).length > 0) {
      setErrors(stepErrors);
      return;
    }
    setErrors({});
    setStep((s) => Math.min(4, s + 1));
  };

  const handleSubmitBooking = () => {
    const step2Errors = validateBookingStep(2, draft);
    const step3Errors = validateBookingStep(3, draft);
    if (Object.keys(step2Errors).length > 0 || Object.keys(step3Errors).length > 0) {
      setErrors({ ...step2Errors, ...step3Errors });
      setStep(Object.keys(step2Errors).length > 0 ? 2 : 3);
      return;
    }

    const newBooking: Booking = {
      id: `MMB-2026-${Math.floor(4200 + Math.random() * 5700)}`,
      userId: currentUser?.id,
      serviceId: activeService.id,
      serviceTitle: activeService.title,
      planId: activePlan.id,
      planName:
        activeService.id === 'travel' && activeDestination
          ? `${activeDestination.name} · ${activePlan.name}`
          : activePlan.subtitle && activeService.isPerPerson
          ? `${activePlan.name} (${activePlan.subtitle.split('·')[0].trim()})`
          : activePlan.name,
      eventDate: draft.eventDate,
      city: draft.city.trim(),
      venue: draft.venue.trim(),
      guestCount: Math.max(1, Math.floor(draft.guestCount)),
      customerName: draft.customerName.trim(),
      customerEmail: draft.customerEmail.trim(),
      customerPhone: draft.customerPhone.trim(),
      notes: draft.notes.trim(),
      selectedAddonIds: draft.selectedAddonIds,
      selectedAddons: selectedAddons.map((a) => ({
        id: a.id,
        name: a.name,
        price: Number(a.price) || 0,
      })),
      additionalCharges: additionalCharges > 0 ? additionalCharges : undefined,
      eventType: activeService.id === 'photography' ? draft.eventType : undefined,
      coverageDuration: activeService.id === 'photography' ? draft.coverageDuration : undefined,
      totalAmount: totals.subtotal,
      advanceAmount: totals.advanceAmount,
      status: 'pending',
      createdAt: new Date().toISOString().slice(0, 10),
    } as Booking & { selectedAddonIds?: string[] };

    if (!currentUser && onRequireAuth) {
      onRequireAuth(`Complete ${activeService.title} (${activePlan.name})`, (authedUser) => {
        const finalized: Booking = {
          ...newBooking,
          userId: authedUser.id,
          customerName: newBooking.customerName || authedUser.name,
          customerEmail: newBooking.customerEmail || authedUser.email,
          customerPhone: newBooking.customerPhone || authedUser.phone,
        };
        onCompleteBooking(finalized);
        setConfirmedBooking(finalized);
      });
      return;
    }

    onCompleteBooking(newBooking);
    setConfirmedBooking(newBooking);
  };

  // Success Screen
  if (confirmedBooking) {
    return (
      <div className="bg-[#FAF8F5] min-h-screen py-16 px-4 sm:px-6">
        <div className="max-w-2xl mx-auto bg-white rounded-3xl p-8 sm:p-10 luxury-shadow border border-[#1E1B4B]/8 text-center space-y-6">
          <div className="w-16 h-16 rounded-full bg-[#16A34A]/12 text-[#16A34A] flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-9 h-9" aria-hidden="true" />
          </div>

          <div>
            <p className="text-sm font-semibold text-[#16A34A]">Booking Request Confirmed</p>
            <h1 className="font-serif text-3xl sm:text-4xl font-bold text-[#1E1B4B] mt-1">
              Your Celebration Date is Reserved
            </h1>
            <p className="text-sm text-[#64748B] mt-2">
              Pass Reference{' '}
              <strong className="text-[#1E1B4B] font-mono tabular-nums">{confirmedBooking.id}</strong>{' '}
              · Confirmation details sent to{' '}
              <strong className="text-[#1E1B4B]">{confirmedBooking.customerEmail}</strong>.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-6 rounded-2xl bg-[#FAF8F5] border border-[#1E1B4B]/10 p-6 text-left">
            <div className="flex flex-col items-center shrink-0">
              <QRCodeGraphic value={confirmedBooking.id} size={136} className="shadow-sm" />
              <span className="mt-2 font-mono text-xs font-bold text-[#1E1B4B] inline-flex items-center gap-1">
                <QrCode className="w-3.5 h-3.5 text-[#4C1D95]" />
                {confirmedBooking.id}
              </span>
            </div>

            <div className="flex-1 w-full space-y-2.5 text-sm">
              <div className="flex justify-between gap-4">
                <span className="text-[#64748B]">Service &amp; Plan</span>
                <span className="font-semibold text-[#1E1B4B] text-right">
                  {confirmedBooking.serviceTitle} — {confirmedBooking.planName}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#64748B]">Event Date &amp; Location</span>
                <span className="font-medium text-[#1E1B4B] text-right">
                  {formatDisplayDate(confirmedBooking.eventDate)} · {confirmedBooking.venue},{' '}
                  {confirmedBooking.city}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#64748B]">Customer</span>
                <span className="font-medium text-[#1E1B4B]">{confirmedBooking.customerName}</span>
              </div>
              <div className="pt-2 border-t border-[#1E1B4B]/10 flex justify-between gap-4">
                <span className="text-[#64748B]">Package Total</span>
                <span className="font-semibold text-[#1E1B4B] tabular-nums">
                  {formatINR(confirmedBooking.totalAmount)}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="font-semibold text-[#16A34A]">30% Advance Recorded</span>
                <span className="font-bold text-[#16A34A] tabular-nums">
                  {formatINR(confirmedBooking.advanceAmount)}
                </span>
              </div>
              <div className="pt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void downloadQRCodePng(confirmedBooking.id, `${confirmedBooking.id}.png`)
                  }
                  className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#1E1B4B]/15 px-3 py-1.5 text-xs font-semibold text-[#1E1B4B] hover:border-[#4C1D95] hover:text-[#4C1D95] transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download QR Pass
                </button>
                <button
                  type="button"
                  onClick={() => setShowSuccessMap(true)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#1E1B4B]/15 px-3 py-1.5 text-xs font-semibold text-[#4C1D95] hover:bg-[#4C1D95] hover:text-white transition-colors"
                >
                  <MapPin className="w-3.5 h-3.5" />
                  View Venue Map
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('my-bookings')}
              className="btn-gold px-7 py-3.5 rounded-2xl text-sm font-semibold"
            >
              View My Bookings
            </button>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="px-6 py-3.5 rounded-2xl text-sm font-semibold text-[#1E1B4B] border border-[#1E1B4B]/15 hover:bg-[#FAF8F5] transition-colors"
            >
              Return Home
            </button>
          </div>
        </div>

        <VenueMapModal
          isOpen={showSuccessMap}
          title={confirmedBooking.venue}
          subtitle={`${confirmedBooking.serviceTitle} • ${confirmedBooking.city}`}
          query={`${confirmedBooking.venue}, ${confirmedBooking.city}`}
          onClose={() => setShowSuccessMap(false)}
        />
      </div>
    );
  }

  return (
    <div className="bg-[#FAF8F5] min-h-screen pb-20">
      <section className="hero-gradient text-white py-12 sm:py-14">
        <div className="max-w-5xl mx-auto px-4 sm:px-6">
          <p className="text-sm font-semibold text-[#F5B841]">Event Reservation</p>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold mt-1">
            Reserve Your Experience
          </h1>

          {/* Stepper */}
          <ol className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-8">
            {STEPS.map((s) => {
              const active = s.num === step;
              const done = s.num < step;
              return (
                <li
                  key={s.num}
                  className={`rounded-2xl px-4 py-3 border transition-colors flex items-center gap-3 ${
                    active
                      ? 'bg-white/15 border-[#F5B841] text-white'
                      : done
                      ? 'bg-[#16A34A]/20 border-[#16A34A]/50 text-white'
                      : 'bg-white/5 border-white/15 text-white/60'
                  }`}
                >
                  <span
                    className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center shrink-0 tabular-nums ${
                      active
                        ? 'bg-[#F5B841] text-[#1E1B4B]'
                        : done
                        ? 'bg-[#16A34A] text-white'
                        : 'bg-white/15 text-white'
                    }`}
                  >
                    {done ? '✓' : s.num}
                  </span>
                  <span className="text-xs sm:text-sm font-medium whitespace-nowrap truncate">
                    {s.label}
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 -mt-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Main Form Card */}
          <div className="lg:col-span-8 bg-white rounded-3xl p-6 sm:p-8 luxury-shadow border border-[#1E1B4B]/8">
            {step === 1 && (
              <div className="space-y-6">
                <div>
                  <h2 className="font-serif text-2xl font-bold text-[#1E1B4B]">
                    Step 1: Choose Service &amp; Package Plan
                  </h2>
                  <p className="text-sm text-[#64748B] mt-1">
                    Select your event division and preferred tier.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="booking-service"
                    className="block text-sm font-medium text-[#1E1B4B] mb-2"
                  >
                    Event Service
                  </label>
                  <select
                    id="booking-service"
                    value={draft.serviceId}
                    onChange={(e) => handleServiceChange(e.target.value as ServiceId)}
                    className="w-full px-4 py-3 rounded-xl border border-[#1E1B4B]/15 bg-[#FAF8F5] text-sm font-medium text-[#1E1B4B] focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
                  >
                    {services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                </div>

                {activeService.id === 'travel' && destinations.length > 0 && (
                  <div>
                    <label
                      htmlFor="booking-destination"
                      className="block text-sm font-medium text-[#1E1B4B] mb-2"
                    >
                      Travel Destination
                    </label>
                    <select
                      id="booking-destination"
                      value={activeDestination?.id || ''}
                      onChange={(e) => handleDestinationChange(e.target.value)}
                      className="w-full px-4 py-3 rounded-xl border border-[#1E1B4B]/15 bg-[#FAF8F5] text-sm font-medium text-[#1E1B4B] focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
                    >
                      {destinations.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.duration})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="space-y-3">
                  <span className="block text-sm font-medium text-[#1E1B4B]">Select Plan Tier</span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {activePlansList.map((plan) => {
                      const selected = draft.planId === plan.id;
                      return (
                        <button
                          key={plan.id}
                          type="button"
                          onClick={() => setDraft((prev) => ({ ...prev, planId: plan.id }))}
                          className={`text-left rounded-2xl p-4 border-2 transition-all ${
                            selected
                              ? 'border-[#4C1D95] bg-[#4C1D95]/5'
                              : 'border-[#1E1B4B]/10 hover:border-[#4C1D95]/40'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-sm text-[#1E1B4B]">
                              {plan.name}
                            </span>
                            {plan.isPopular && (
                              <span className="text-[10px] font-bold text-[#4C1D95] bg-[#F5B841]/30 px-2 py-0.5 rounded-full">
                                Popular
                              </span>
                            )}
                          </div>
                          <p className="font-serif text-2xl font-bold text-[#1E1B4B] mt-2 tabular-nums">
                            {formatINR(plan.price)}
                          </p>
                          <p className="text-xs text-[#64748B] mt-1">
                            {plan.subtitle || plan.unitLabel}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {activeService.id !== 'travel' && (activePlan.description || activePlan.features.length > 0) && (
                  <div className="rounded-2xl bg-[#FAF8F5] border border-[#1E1B4B]/10 p-4 space-y-2 text-xs">
                    <p className="font-semibold text-[#1E1B4B]">
                      {activePlan.name} Inclusions
                    </p>
                    {activePlan.description && (
                      <p className="text-[#64748B] leading-relaxed">{activePlan.description}</p>
                    )}
                    {activePlan.features.length > 0 && (
                      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 text-[#1E293B]">
                        {activePlan.features.map((f) => (
                          <li key={f} className="flex items-start gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A] shrink-0 mt-0.5" />
                            <span>{f}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {activeService.id !== 'travel' &&
                  (activeService.additionalServices ?? []).filter(
                    (a) => a.available !== false && !a.requiresQuote && a.price !== null
                  ).length > 0 && (
                    <div className="space-y-2.5">
                      <span className="block text-sm font-medium text-[#1E1B4B]">
                        Optional Additional Services (Shown Separately)
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {(activeService.additionalServices ?? [])
                          .filter(
                            (a) => a.available !== false && !a.requiresQuote && a.price !== null
                          )
                          .map((addon) => {
                            const selected = (draft.selectedAddonIds ?? []).includes(addon.id);
                            return (
                              <label
                                key={addon.id}
                                className={`rounded-xl p-3 border text-xs cursor-pointer flex items-start gap-2.5 transition-colors ${
                                  selected
                                    ? 'border-[#4C1D95] bg-[#4C1D95]/5'
                                    : 'border-[#1E1B4B]/10 hover:bg-[#FAF8F5]'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={selected}
                                  onChange={() =>
                                    setDraft((prev) => {
                                      const cur = prev.selectedAddonIds ?? [];
                                      return {
                                        ...prev,
                                        selectedAddonIds: cur.includes(addon.id)
                                          ? cur.filter((x) => x !== addon.id)
                                          : [...cur, addon.id],
                                      };
                                    })
                                  }
                                  className="mt-0.5 accent-[#4C1D95]"
                                />
                                <div className="flex-1 flex items-center justify-between gap-2">
                                  <span className="font-semibold text-[#1E1B4B]">{addon.name}</span>
                                  <span className="font-bold text-[#4C1D95] tabular-nums shrink-0">
                                    +{formatINR(Number(addon.price) || 0)}
                                  </span>
                                </div>
                              </label>
                            );
                          })}
                      </div>
                    </div>
                  )}

                {activeService.disclaimer && (
                  <p className="text-xs text-[#92400E] bg-[#FFFBEB] border border-[#D97706]/30 rounded-xl px-4 py-3">
                    {activeService.disclaimer}
                  </p>
                )}

                {activeService.isPerPerson && (
                  <div>
                    <label
                      htmlFor="travelers-count"
                      className="block text-sm font-medium text-[#1E1B4B] mb-2"
                    >
                      Number of Travelers (Per-Person Pricing)
                    </label>
                    <input
                      id="travelers-count"
                      type="number"
                      min={1}
                      max={100}
                      value={draft.guestCount}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          guestCount: Math.max(1, Number(e.target.value) || 1),
                        }))
                      }
                      className="w-40 px-4 py-3 rounded-xl border border-[#1E1B4B]/15 text-sm font-medium text-[#1E1B4B] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
                    />
                  </div>
                )}
              </div>
            )}

            {step === 2 && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-serif text-2xl font-bold text-[#1E1B4B]">
                    Step 2: Event Schedule &amp; Venue
                  </h2>
                  <p className="text-sm text-[#64748B] mt-1">
                    Tell us when and where you would like to celebrate.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div>
                    <label
                      htmlFor="event-date"
                      className="block text-sm font-medium text-[#1E1B4B] mb-1.5"
                    >
                      Event Date *
                    </label>
                    <input
                      id="event-date"
                      type="date"
                      value={draft.eventDate}
                      onChange={(e) => setDraft((prev) => ({ ...prev, eventDate: e.target.value }))}
                      className="w-full px-4 py-3 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B] focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
                    />
                    {errors.eventDate && (
                      <p className="text-xs text-[#DC2626] mt-1">{errors.eventDate}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="event-city"
                      className="block text-sm font-medium text-[#1E1B4B] mb-1.5"
                    >
                      {activeService.id === 'travel' ? 'Destination *' : 'City *'}
                    </label>
                    {activeService.id !== 'travel' && cities.length > 0 ? (
                      <div className="space-y-2">
                        <div className="relative">
                          <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                          <input
                            type="text"
                            value={citySearch}
                            onChange={(e) => setCitySearch(e.target.value)}
                            placeholder="Search Chennai, Coimbatore, Bangalore, Mumbai..."
                            aria-label="Search cities"
                            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-xs text-[#1E1B4B] bg-[#FAF8F5] focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
                          />
                        </div>
                        <select
                          id="event-city"
                          value={selectedCityRecord?.name || draft.city}
                          onChange={(e) => {
                            const nextCity = e.target.value;
                            setDraft((prev) => {
                              const nextCityObj = cities.find(
                                (c) => c.name.toLowerCase() === nextCity.toLowerCase()
                              );
                              const venueStillValid = nextCityObj?.venues.some(
                                (v) => v.name.toLowerCase() === prev.venue.trim().toLowerCase()
                              );
                              return {
                                ...prev,
                                city: nextCity,
                                venue: venueStillValid ? prev.venue : '',
                              };
                            });
                          }}
                          className="w-full px-4 py-3 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B] bg-white focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
                        >
                          <option value="">Select a city...</option>
                          {(filteredCities.length > 0 ? filteredCities : cities).map((c) => (
                            <option key={c.id} value={c.name}>
                              {c.name}
                              {c.state ? `, ${c.state}` : ''} ({c.venues.length} venues)
                            </option>
                          ))}
                          {draft.city &&
                            !cities.some(
                              (c) => c.name.toLowerCase() === draft.city.trim().toLowerCase()
                            ) && <option value={draft.city}>{draft.city}</option>}
                        </select>
                      </div>
                    ) : (
                      <input
                        id="event-city"
                        type="text"
                        placeholder="e.g. Chennai, Bengaluru, Goa"
                        value={draft.city}
                        onChange={(e) => setDraft((prev) => ({ ...prev, city: e.target.value }))}
                        className="w-full px-4 py-3 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B] focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
                      />
                    )}
                    {errors.city && <p className="text-xs text-[#DC2626] mt-1">{errors.city}</p>}
                  </div>
                </div>

                {activeService.id !== 'travel' && selectedCityRecord && (
                  <div className="rounded-2xl bg-[#FAF8F5] border border-[#1E1B4B]/10 p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#4C1D95] inline-flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Suggested Venues in {selectedCityRecord.name}
                      </span>
                      <span className="text-[11px] text-[#64748B]">
                        Click to select or enter custom venue below
                      </span>
                    </div>
                    {citySuggestedVenues.length === 0 ? (
                      <p className="text-xs text-[#64748B]">
                        No preset venues added for {selectedCityRecord.name} yet — enter your preferred venue below.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {citySuggestedVenues.map((venue) => {
                          const isChosen =
                            draft.venue.trim().toLowerCase() === venue.name.trim().toLowerCase();
                          return (
                            <button
                              key={venue.id}
                              type="button"
                              onClick={() =>
                                setDraft((prev) => ({
                                  ...prev,
                                  city: selectedCityRecord.name,
                                  venue: venue.name,
                                }))
                              }
                              className={`px-3 py-2 rounded-xl border text-left text-xs transition-all ${
                                isChosen
                                  ? 'border-[#4C1D95] bg-[#4C1D95] text-white shadow-sm'
                                  : 'border-[#1E1B4B]/12 bg-white text-[#1E1B4B] hover:border-[#4C1D95]/50'
                              }`}
                            >
                              <span className="font-semibold block">{venue.name}</span>
                              {venue.type && (
                                <span
                                  className={`text-[10px] ${
                                    isChosen ? 'text-white/80' : 'text-[#64748B]'
                                  }`}
                                >
                                  {venue.type}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="event-venue"
                      className="block text-sm font-medium text-[#1E1B4B] mb-1.5"
                    >
                      Preferred Venue / Resort *
                    </label>
                    <input
                      id="event-venue"
                      type="text"
                      placeholder={
                        selectedCityRecord
                          ? `Select a ${selectedCityRecord.name} venue above or enter your preferred venue`
                          : 'Select a city first or enter preferred venue'
                      }
                      value={draft.venue}
                      onChange={(e) => setDraft((prev) => ({ ...prev, venue: e.target.value }))}
                      className="w-full px-4 py-3 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B] focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
                    />
                    {errors.venue && <p className="text-xs text-[#DC2626] mt-1">{errors.venue}</p>}
                  </div>

                  <div>
                    <label
                      htmlFor="event-guests"
                      className="block text-sm font-medium text-[#1E1B4B] mb-1.5"
                    >
                      {activeService.isPerPerson ? 'Travelers *' : 'Expected Guests *'}
                    </label>
                    <input
                      id="event-guests"
                      type="number"
                      min={1}
                      value={draft.guestCount}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, guestCount: Number(e.target.value) || 0 }))
                      }
                      className="w-full px-4 py-3 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
                    />
                    {errors.guestCount && (
                      <p className="text-xs text-[#DC2626] mt-1">{errors.guestCount}</p>
                    )}
                  </div>
                </div>

                {activeService.id === 'photography' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div>
                      <label className="block text-sm font-medium text-[#1E1B4B] mb-1.5">
                        Event Type
                      </label>
                      <select
                        value={draft.eventType || 'Wedding'}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, eventType: e.target.value }))
                        }
                        className="w-full px-4 py-3 rounded-xl border border-[#1E1B4B]/15 bg-[#FAF8F5] text-sm text-[#1E1B4B]"
                      >
                        {['Wedding', 'Engagement', 'Birthday', 'Corporate', 'Other'].map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-[#1E1B4B] mb-1.5">
                        Photography Coverage Duration
                      </label>
                      <select
                        value={draft.coverageDuration || 'Full Day (8 hrs)'}
                        onChange={(e) =>
                          setDraft((prev) => ({ ...prev, coverageDuration: e.target.value }))
                        }
                        className="w-full px-4 py-3 rounded-xl border border-[#1E1B4B]/15 bg-[#FAF8F5] text-sm text-[#1E1B4B]"
                      >
                        {[
                          'Half Day (4 hrs)',
                          'Full Day (8 hrs)',
                          'Extended (12 hrs)',
                          'Multi-Day Coverage',
                        ].map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="event-notes"
                    className="block text-sm font-medium text-[#1E1B4B] mb-1.5"
                  >
                    Theme Preferences or Special Requests (Optional)
                  </label>
                  <textarea
                    id="event-notes"
                    rows={3}
                    placeholder="Share color palettes, floral preferences, dietary notes, or acoustic needs..."
                    value={draft.notes}
                    onChange={(e) => setDraft((prev) => ({ ...prev, notes: e.target.value }))}
                    className="w-full px-4 py-3 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B] focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
                  />
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-5">
                <div>
                  <h2 className="font-serif text-2xl font-bold text-[#1E1B4B]">
                    Step 3: Customer Contact Details
                  </h2>
                  <p className="text-sm text-[#64748B] mt-1">
                    We will send your itemized proposal and booking receipt here.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="customer-name"
                    className="block text-sm font-medium text-[#1E1B4B] mb-1.5"
                  >
                    Full Name *
                  </label>
                  <input
                    id="customer-name"
                    type="text"
                    placeholder="e.g. Ananya Krishnan"
                    value={draft.customerName}
                    onChange={(e) => setDraft((prev) => ({ ...prev, customerName: e.target.value }))}
                    className="w-full px-4 py-3 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B] focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
                  />
                  {errors.customerName && (
                    <p className="text-xs text-[#DC2626] mt-1">{errors.customerName}</p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div>
                    <label
                      htmlFor="customer-email"
                      className="block text-sm font-medium text-[#1E1B4B] mb-1.5"
                    >
                      Email Address *
                    </label>
                    <input
                      id="customer-email"
                      type="email"
                      placeholder="ananya@example.com"
                      value={draft.customerEmail}
                      onChange={(e) =>
                        setDraft((prev) => ({ ...prev, customerEmail: e.target.value }))
                      }
                      className="w-full px-4 py-3 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B] focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
                    />
                    {errors.customerEmail && (
                      <p className="text-xs text-[#DC2626] mt-1">{errors.customerEmail}</p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="customer-phone"
                      className="block text-sm font-medium text-[#1E1B4B] mb-1.5"
                    >
                      Mobile / WhatsApp Number *
                    </label>
                    <input
                      id="customer-phone"
                      type="tel"
                      inputMode="numeric"
                      pattern="[0-9]{10}"
                      maxLength={10}
                      placeholder="9840122334"
                      value={draft.customerPhone}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          customerPhone: sanitizePhoneInput(e.target.value),
                        }))
                      }
                      className="w-full px-4 py-3 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B] focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
                    />
                    <p className="text-[11px] text-[#64748B] mt-1">
                      Strict 10-digit mobile number ({draft.customerPhone.length}/10 digits).
                    </p>
                    {errors.customerPhone && (
                      <p className="text-xs text-[#DC2626] mt-1">{errors.customerPhone}</p>
                    )}
                  </div>
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="space-y-6">
                <div>
                  <h2 className="font-serif text-2xl font-bold text-[#1E1B4B]">
                    Step 4: Review Summary &amp; 30% Advance
                  </h2>
                  <p className="text-sm text-[#64748B] mt-1">
                    Confirm your event details and lock in your date with a 30% booking advance.
                  </p>
                </div>

                <div className="rounded-2xl bg-[#FAF8F5] p-5 space-y-3 text-sm border border-[#1E1B4B]/8">
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B]">Service</span>
                    <span className="font-semibold text-[#1E1B4B]">{activeService.title}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B]">Selected Plan</span>
                    <span className="font-semibold text-[#4C1D95]">
                      {activePlan.name} ({formatINR(activePlan.price)} {activePlan.unitLabel})
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B] inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5" aria-hidden="true" /> Event Date
                    </span>
                    <span className="font-medium text-[#1E1B4B]">
                      {formatDisplayDate(draft.eventDate)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B] inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5" aria-hidden="true" /> Venue &amp; City
                    </span>
                    <span className="font-medium text-[#1E1B4B]">
                      {draft.venue}, {draft.city}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#64748B] inline-flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5" aria-hidden="true" />{' '}
                      {activeService.isPerPerson ? 'Travelers' : 'Expected Guests'}
                    </span>
                    <span className="font-medium text-[#1E1B4B] tabular-nums">
                      {draft.guestCount}
                    </span>
                  </div>
                  <div className="pt-3 border-t border-[#1E1B4B]/10 flex items-center justify-between">
                    <span className="text-[#64748B]">Client</span>
                    <span className="font-medium text-[#1E1B4B]">
                      {draft.customerName} · {draft.customerPhone}
                    </span>
                  </div>
                </div>

                <div className="rounded-2xl bg-[#1E1B4B] text-white p-6 space-y-3">
                  <div className="flex justify-between text-sm text-white/80">
                    <span>
                      Total Package Value
                      {activeService.isPerPerson ? ` (${draft.guestCount} travelers)` : ''}
                    </span>
                    <span className="tabular-nums font-medium">{formatINR(totals.subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-sm text-white/80">
                    <span>Remaining 70% Balance (Due 7 days prior)</span>
                    <span className="tabular-nums">{formatINR(totals.balanceAmount)}</span>
                  </div>
                  <div className="pt-3 border-t border-white/15 flex justify-between items-baseline">
                    <span className="font-semibold text-base text-[#F5B841]">
                      30% Advance Payable Now
                    </span>
                    <span className="font-serif text-3xl font-bold text-[#F5B841] tabular-nums">
                      {formatINR(totals.advanceAmount)}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Navigation Buttons */}
            <div className="mt-8 pt-6 border-t border-[#1E1B4B]/8 flex items-center justify-between gap-4">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    setErrors({});
                    setStep((s) => s - 1);
                  }}
                  className="px-5 py-3 rounded-xl text-sm font-semibold text-[#1E1B4B] border border-[#1E1B4B]/15 hover:bg-[#FAF8F5] inline-flex items-center gap-2 transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  Previous Step
                </button>
              ) : (
                <div />
              )}

              {step < 4 ? (
                <button
                  type="button"
                  onClick={handleNext}
                  className="btn-gold px-7 py-3 rounded-xl text-sm font-semibold inline-flex items-center gap-2"
                >
                  Continue
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSubmitBooking}
                  className="btn-gold px-7 py-3.5 rounded-xl text-sm font-semibold inline-flex items-center gap-2"
                >
                  Confirm &amp; Pay 30% Advance ({formatINR(totals.advanceAmount)})
                </button>
              )}
            </div>
          </div>

          {/* Sticky Live Cost Sidebar */}
          <aside className="lg:col-span-4 bg-white rounded-3xl p-6 luxury-shadow border border-[#1E1B4B]/8 space-y-5 lg:sticky lg:top-24">
            <div className="pb-4 border-b border-[#1E1B4B]/8">
              <p className="text-xs font-semibold text-[#4C1D95]">Booking Summary</p>
              <h3 className="font-serif text-xl font-bold text-[#1E1B4B] mt-1">
                {activeService.title}
              </h3>
              <p className="text-sm text-[#64748B] mt-0.5">
                {activePlan.name} Plan{activePlan.subtitle ? ` · ${activePlan.subtitle}` : ''}
              </p>
            </div>

            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Base Rate</span>
                <span className="font-medium text-[#1E1B4B] tabular-nums">
                  {formatINR(activePlan.price)}
                </span>
              </div>
              {activeService.isPerPerson && (
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Travelers</span>
                  <span className="font-medium text-[#1E1B4B] tabular-nums">
                    × {Math.max(1, draft.guestCount)}
                  </span>
                </div>
              )}
              {additionalCharges > 0 && (
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Additional Services ({selectedAddons.length})</span>
                  <span className="font-medium text-[#4C1D95] tabular-nums">
                    +{formatINR(additionalCharges)}
                  </span>
                </div>
              )}
              <div className="flex justify-between pt-2.5 border-t border-[#1E1B4B]/8">
                <span className="font-semibold text-[#1E1B4B]">Total Estimate</span>
                <span className="font-bold text-[#1E1B4B] tabular-nums">
                  {formatINR(totals.subtotal)}
                </span>
              </div>
              <div className="flex justify-between text-[#4C1D95] font-semibold">
                <span>30% Advance Today</span>
                <span className="tabular-nums">{formatINR(totals.advanceAmount)}</span>
              </div>
            </div>

            <div className="rounded-2xl bg-[#FAF8F5] p-4 flex items-start gap-2.5 text-xs text-[#64748B] leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Free date rescheduling up to 14 days before your event. Dedicated MM EventNest
                coordinator assigned immediately.
              </span>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
