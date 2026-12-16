import { useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, CheckCircle2, Info, SlidersHorizontal, X } from 'lucide-react';
import type { ServiceCustomizationRequest, ServiceId, ServiceItem } from '../types';
import { calculateServiceCustomizationEstimate } from '../utils/bookingLogic';
import { formatINR } from '../utils/format';
import { isStrictTenDigitPhone, sanitizePhoneInput } from '../utils/phone';

interface ServiceCustomizerModalProps {
  service: ServiceItem;
  initialPlanId?: string;
  onClose: () => void;
  onSubmitCustomization: (input: {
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

const PHOTOGRAPHY_EVENT_TYPES = ['Wedding', 'Engagement', 'Birthday', 'Corporate', 'Other'];
const COVERAGE_DURATIONS = [
  'Half Day (4 hrs)',
  'Full Day (8 hrs)',
  'Extended (12 hrs)',
  'Multi-Day Coverage',
];

export function ServiceCustomizerModal({
  service,
  initialPlanId,
  onClose,
  onSubmitCustomization,
}: ServiceCustomizerModalProps) {
  const defaultPlan =
    service.plans.find((p) => p.id === initialPlanId) ||
    service.plans.find((p) => p.isPopular) ||
    service.plans[0];

  const [planId, setPlanId] = useState(defaultPlan?.id || '');
  const [eventDate, setEventDate] = useState('');
  const [location, setLocation] = useState('');
  const [expectedGuests, setExpectedGuests] = useState(150);
  const [eventType, setEventType] = useState('Wedding');
  const [coverageDuration, setCoverageDuration] = useState('Full Day (8 hrs)');
  const [requestedArtistOrDirector, setRequestedArtistOrDirector] = useState('');
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [customNotes, setCustomNotes] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submittedRequest, setSubmittedRequest] = useState<ServiceCustomizationRequest | null>(
    null
  );

  const selectedPlan = useMemo(
    () => service.plans.find((p) => p.id === planId) || defaultPlan,
    [service.plans, planId, defaultPlan]
  );

  const availableAddons = useMemo(
    () => (service.additionalServices ?? []).filter((a) => a.available !== false),
    [service.additionalServices]
  );

  const selectedAddons = useMemo(
    () => availableAddons.filter((a) => selectedAddonIds.includes(a.id)),
    [availableAddons, selectedAddonIds]
  );

  const estimate = useMemo(
    () =>
      calculateServiceCustomizationEstimate({
        basePackagePrice: selectedPlan?.price ?? service.startingPrice,
        selectedAddons: selectedAddons.map((a) => ({
          id: a.id,
          name: a.name,
          price: a.price,
          requiresQuote: a.requiresQuote,
        })),
        customNotes,
        requestedArtistOrDirector:
          service.id === 'concert' ? requestedArtistOrDirector : undefined,
        coverageDuration: service.id === 'photography' ? coverageDuration : undefined,
      }),
    [
      selectedPlan,
      service.startingPrice,
      service.id,
      selectedAddons,
      customNotes,
      requestedArtistOrDirector,
      coverageDuration,
    ]
  );

  const toggleAddon = (id: string) => {
    setSelectedAddonIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!eventDate || !location.trim() || !customerName.trim() || !customerEmail.trim()) {
      setError('Please complete event date, location, customer name, and email.');
      return;
    }
    if (!isStrictTenDigitPhone(customerPhone)) {
      setError('Please enter a strict 10-digit phone number (10 digits only).');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const created = await onSubmitCustomization({
        serviceId: service.id,
        planId: selectedPlan?.id || planId,
        eventDate,
        location: location.trim(),
        expectedGuests: Math.max(1, Math.floor(Number(expectedGuests) || 50)),
        eventType: service.id === 'photography' ? eventType : undefined,
        coverageDuration: service.id === 'photography' ? coverageDuration : undefined,
        requestedArtistOrDirector:
          service.id === 'concert' ? requestedArtistOrDirector.trim() : undefined,
        selectedAddonIds,
        customNotes: customNotes.trim(),
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim(),
        customerPhone: customerPhone.trim(),
      });
      setSubmittedRequest(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit customization request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1E1B4B]/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Customize ${service.title}`}
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="hero-gradient p-6 text-white flex items-start justify-between gap-4 sticky top-0 z-10">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#F5B841]/20 text-[#F5B841] flex items-center justify-center shrink-0">
              <SlidersHorizontal className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#F5B841]">Custom Package &amp; Quotation</p>
              <h3 className="font-serif text-2xl font-bold mt-0.5">{service.title}</h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close service customizer"
            className="p-1.5 rounded-lg hover:bg-white/15"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {submittedRequest ? (
          <div className="p-7 text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-[#16A34A]/15 text-[#16A34A] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h4 className="font-serif text-2xl font-bold text-[#1E1B4B]">
              {submittedRequest.requiresAdminApproval
                ? 'Quotation Request Submitted for Admin Review'
                : 'Custom Request Received'}
            </h4>
            <p className="text-sm text-[#64748B] max-w-lg mx-auto">
              Reference <strong className="font-mono text-[#1E1B4B]">{submittedRequest.id}</strong> ·
              Base {submittedRequest.planName} ({formatINR(submittedRequest.basePackagePrice)}) + Fixed Add-ons ({formatINR(submittedRequest.additionalChargesTotal)}).{' '}
              {submittedRequest.requiresAdminApproval
                ? 'Our team will review custom requirements, artist/crew contracts & availability and share your finalized quotation.'
                : `Total Valid Estimate: ${formatINR(submittedRequest.estimatedPrice || 0)}.`}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="btn-gold px-7 py-3 rounded-xl text-sm font-semibold"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-5">
            {service.disclaimer && (
              <div className="rounded-2xl bg-[#FFFBEB] border border-[#D97706]/30 p-3.5 text-xs text-[#92400E] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706]" />
                <span>{service.disclaimer}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#1E1B4B] mb-2">
                Select Base Package Tier *
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {service.plans.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPlanId(p.id)}
                    className={`rounded-2xl p-3.5 border-2 text-left transition-all ${
                      planId === p.id
                        ? 'border-[#4C1D95] bg-[#4C1D95]/5'
                        : 'border-[#1E1B4B]/10 hover:border-[#4C1D95]/30'
                    }`}
                  >
                    <p className="font-semibold text-sm text-[#1E1B4B]">{p.name}</p>
                    <p className="font-serif text-lg font-bold text-[#4C1D95] tabular-nums mt-0.5">
                      {formatINR(p.price)}
                    </p>
                    {p.subtitle && <p className="text-[11px] text-[#64748B]">{p.subtitle}</p>}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">
                  Event Date *
                </label>
                <input
                  type="date"
                  required
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">
                  Event Location / Venue *
                </label>
                <input
                  type="text"
                  required
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="City & Venue"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">
                  Expected Guests *
                </label>
                <input
                  type="number"
                  min={1}
                  value={expectedGuests}
                  onChange={(e) => setExpectedGuests(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm tabular-nums"
                />
              </div>
            </div>

            {service.id === 'photography' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl bg-[#FAF8F5] p-4 border border-[#1E1B4B]/8">
                <div>
                  <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">
                    Event Type
                  </label>
                  <select
                    value={eventType}
                    onChange={(e) => setEventType(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#1E1B4B]/15 bg-white text-sm"
                  >
                    {PHOTOGRAPHY_EVENT_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">
                    Coverage Duration
                  </label>
                  <select
                    value={coverageDuration}
                    onChange={(e) => setCoverageDuration(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#1E1B4B]/15 bg-white text-sm"
                  >
                    {COVERAGE_DURATIONS.map((dur) => (
                      <option key={dur} value={dur}>
                        {dur}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {service.id === 'concert' && (
              <div className="rounded-2xl bg-[#FAF8F5] p-4 border border-[#1E1B4B]/8 space-y-2">
                <label className="block text-xs font-semibold text-[#1E1B4B]">
                  Request Specific Singers / Music Bands / Playback Singers / Music Director / Celebrity Artist
                </label>
                <input
                  type="text"
                  value={requestedArtistOrDirector}
                  onChange={(e) => setRequestedArtistOrDirector(e.target.value)}
                  placeholder="Enter preferred artist, band, playback singer or music director (quoted separately)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#1E1B4B]/15 bg-white text-sm"
                />
              </div>
            )}

            {availableAddons.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-[#1E1B4B] mb-2">
                  Additional Services &amp; Upgrades
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {availableAddons.map((addon) => {
                    const checked = selectedAddonIds.includes(addon.id);
                    return (
                      <label
                        key={addon.id}
                        className={`rounded-xl p-3 border text-xs cursor-pointer flex items-start gap-2.5 transition-colors ${
                          checked
                            ? 'border-[#4C1D95] bg-[#4C1D95]/5'
                            : 'border-[#1E1B4B]/10 hover:bg-[#FAF8F5]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleAddon(addon.id)}
                          className="mt-0.5 accent-[#4C1D95]"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#1E1B4B]">{addon.name}</span>
                            <span className="font-bold text-[#4C1D95] shrink-0 tabular-nums">
                              {addon.requiresQuote || addon.price === null
                                ? 'Quote'
                                : `+${formatINR(addon.price)}`}
                            </span>
                          </div>
                          {addon.description && (
                            <p className="text-[11px] text-[#64748B] mt-0.5">{addon.description}</p>
                          )}
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">
                Custom Requests / Notes (triggers quotation verification if filled)
              </label>
              <textarea
                rows={2}
                value={customNotes}
                onChange={(e) => setCustomNotes(e.target.value)}
                placeholder="Describe stage colors, mandap styles, lighting preferences, multi-day plans..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">Your Name *</label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">Email *</label>
                <input
                  type="email"
                  required
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#1E1B4B] mb-1">Phone * (10 digits)</label>
                <input
                  type="tel"
                  required
                  inputMode="numeric"
                  pattern="[0-9]{10}"
                  maxLength={10}
                  placeholder="9876543210"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(sanitizePhoneInput(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
                />
              </div>
            </div>

            {/* Pricing Breakdown Banner */}
            <div className="rounded-2xl bg-[#1E1B4B] text-white p-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-white/75">Base Package ({selectedPlan?.name})</span>
                <span className="font-semibold tabular-nums">
                  {formatINR(estimate.basePackagePrice)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/75">Additional Fixed Services</span>
                <span className="font-semibold tabular-nums">
                  {formatINR(estimate.additionalChargesTotal)}
                </span>
              </div>
              <div className="pt-2 border-t border-white/15 flex justify-between items-baseline">
                <span className="font-semibold text-[#F5B841]">
                  {estimate.requiresAdminApproval ? 'Quotation Status' : 'Valid Total Estimate'}
                </span>
                <span className="font-serif text-lg font-bold text-[#F5B841] tabular-nums">
                  {estimate.requiresAdminApproval
                    ? 'Admin Approval Required'
                    : formatINR(estimate.estimatedPrice || 0)}
                </span>
              </div>
              <p className="text-[11px] text-white/75 flex items-start gap-1.5 pt-1">
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#F5B841]" />
                <span>{estimate.pricingReason}</span>
              </p>
            </div>

            {error && (
              <p className="text-xs text-[#DC2626] bg-[#DC2626]/10 px-3 py-2 rounded-xl">{error}</p>
            )}

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold text-[#64748B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="btn-gold px-6 py-2.5 rounded-xl text-sm font-semibold disabled:opacity-60"
              >
                {submitting
                  ? 'Submitting...'
                  : estimate.requiresAdminApproval
                  ? 'Submit Custom Quotation Request'
                  : 'Submit Customized Request'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
