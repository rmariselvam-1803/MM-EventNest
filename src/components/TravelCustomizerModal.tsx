import { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Compass,
  FileText,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type {
  TravelAccommodationTier,
  TravelCustomizationRequest,
  TravelDestination,
  TravelTransportPreference,
} from '../types';
import { calculateTravelCustomizationEstimate } from '../utils/bookingLogic';
import { formatINR } from '../utils/format';
import { isStrictTenDigitPhone, sanitizePhoneInput } from '../utils/phone';

interface TravelCustomizerModalProps {
  destinations: TravelDestination[];
  initialDestinationId?: string;
  initialPackageId?: string;
  onClose: () => void;
  onSubmitCustomization: (input: {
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
}

const ACCOMMODATION_OPTIONS: { value: TravelAccommodationTier; label: string; hint: string }[] = [
  { value: 'budget', label: 'Budget', hint: 'Clean homestay / 2-star stay' },
  { value: 'standard', label: 'Standard', hint: '3-star / 4-star boutique resort' },
  { value: 'luxury', label: 'Luxury', hint: '5-star / heritage pool villa' },
];

const TRANSPORT_OPTIONS: { value: TravelTransportPreference; label: string }[] = [
  { value: 'shared-coach', label: 'Shared AC Coach / Group Transfer' },
  { value: 'private-sedan', label: 'Private AC Sedan with Chauffeur' },
  { value: 'luxury-suv', label: 'Chauffeured Luxury SUV (Innova Crysta / Equivalent)' },
  { value: 'custom-transfer', label: 'Custom Transfer (Train / Flight / Special Assist)' },
];

export function TravelCustomizerModal({
  destinations,
  initialDestinationId,
  initialPackageId,
  onClose,
  onSubmitCustomization,
}: TravelCustomizerModalProps) {
  const defaultDest =
    destinations.find((d) => d.id === initialDestinationId) || destinations[0];
  const defaultPkg =
    defaultDest?.packages.find((p) => p.id === initialPackageId) ||
    defaultDest?.packages.find((p) => p.isPopular) ||
    defaultDest?.packages[0];

  const [destinationId, setDestinationId] = useState(defaultDest?.id || '');
  const [packageId, setPackageId] = useState(defaultPkg?.id || '');
  const [travellers, setTravellers] = useState(2);
  const [accommodation, setAccommodation] = useState<TravelAccommodationTier>(() => {
    const lower = (defaultPkg?.name || '').toLowerCase();
    if (lower.includes('luxury')) return 'luxury';
    if (lower.includes('standard')) return 'standard';
    return 'budget';
  });
  const [transportation, setTransportation] = useState<TravelTransportPreference>('private-sedan');
  const [preferredDate, setPreferredDate] = useState('');
  const [additionalSightseeing, setAdditionalSightseeing] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedRequest, setSubmittedRequest] = useState<TravelCustomizationRequest | null>(null);

  const selectedDestination = useMemo(
    () => destinations.find((d) => d.id === destinationId) || destinations[0],
    [destinations, destinationId]
  );

  const selectedPackage = useMemo(
    () =>
      selectedDestination?.packages.find((p) => p.id === packageId) ||
      selectedDestination?.packages[0],
    [selectedDestination, packageId]
  );

  const estimate = useMemo(
    () =>
      calculateTravelCustomizationEstimate({
        basePackagePrice: selectedPackage?.price || 0,
        packageName: selectedPackage?.name || 'Economy',
        travellers,
        accommodation,
        transportation,
        additionalSightseeing,
      }),
    [
      selectedPackage?.price,
      selectedPackage?.name,
      travellers,
      accommodation,
      transportation,
      additionalSightseeing,
    ]
  );

  const handleDestinationChange = (nextDestId: string) => {
    setDestinationId(nextDestId);
    const nextDest = destinations.find((d) => d.id === nextDestId);
    const nextPkg = nextDest?.packages.find((p) => p.isPopular) || nextDest?.packages[0];
    if (nextPkg) {
      setPackageId(nextPkg.id);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDestination || !selectedPackage) return;

    if (!preferredDate) {
      setError('Please choose your preferred travel date.');
      return;
    }
    if (customerName.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!isStrictTenDigitPhone(customerPhone)) {
      setError('Please enter a strict 10-digit phone number (10 digits only).');
      return;
    }

    setError('');
    setIsSubmitting(true);
    try {
      const saved = await onSubmitCustomization({
        destinationId: selectedDestination.id,
        packageId: selectedPackage.id,
        travellers: Math.max(1, Math.floor(travellers || 1)),
        accommodation,
        transportation,
        additionalSightseeing: additionalSightseeing.trim(),
        preferredDate,
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim(),
        customerPhone: customerPhone.trim(),
        notes: notes.trim() || undefined,
      });
      setSubmittedRequest(saved);
    } catch (err) {
      setError(
        err instanceof Error && err.message
          ? err.message
          : 'Unable to submit customization request. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!selectedDestination || !selectedPackage) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1E1B4B]/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Customize Travel Package"
    >
      <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl overflow-hidden my-8">
        <div className="hero-gradient px-6 py-5 text-white flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#F5B841] inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              Tailored Itinerary &amp; Quotation
            </p>
            <h2 className="font-serif text-2xl font-bold mt-1">
              Customize {selectedDestination.name} Package
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close customization modal"
            className="p-1.5 rounded-lg hover:bg-white/15"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {submittedRequest ? (
          <div className="p-7 sm:p-8 text-center space-y-5">
            <div className="w-14 h-14 rounded-full bg-[#16A34A]/12 text-[#16A34A] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-semibold text-[#16A34A]">
                {submittedRequest.requiresAdminApproval
                  ? 'Quotation Request Submitted'
                  : 'Custom Trip Request Submitted'}
              </p>
              <h3 className="font-serif text-2xl font-bold text-[#1E1B4B] mt-1">
                Request {submittedRequest.id} Received
              </h3>
              <p className="text-sm text-[#64748B] mt-2 max-w-md mx-auto">
                Our travel director will review your {submittedRequest.destinationName} (
                {submittedRequest.packageName}) customization for {submittedRequest.travellers}{' '}
                traveller{submittedRequest.travellers > 1 ? 's' : ''} and confirm your quotation.
              </p>
            </div>
            <div className="bg-[#FAF8F5] rounded-2xl p-4 text-left text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-[#64748B]">Destination &amp; Tier</span>
                <span className="font-semibold text-[#1E1B4B]">
                  {submittedRequest.destinationName} · {submittedRequest.packageName}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Accommodation &amp; Transport</span>
                <span className="font-semibold text-[#1E1B4B] capitalize">
                  {submittedRequest.accommodation} · {submittedRequest.transportation.replace('-', ' ')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">Pricing Status</span>
                <span className="font-semibold text-[#4C1D95] tabular-nums">
                  {submittedRequest.estimatedPrice !== null
                    ? `Estimated ${formatINR(submittedRequest.estimatedPrice)}`
                    : 'Quotation Pending Admin Approval'}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="btn-gold px-7 py-3 rounded-xl text-sm font-semibold"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="p-6 sm:p-7 space-y-5 max-h-[82vh] overflow-y-auto">
            {/* Destination & Package */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="cust-dest" className="block text-xs font-medium text-[#1E1B4B] mb-1">
                  Destination
                </label>
                <select
                  id="cust-dest"
                  value={selectedDestination.id}
                  onChange={(e) => handleDestinationChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#1E1B4B]/15 bg-[#FAF8F5] text-sm text-[#1E1B4B]"
                >
                  {destinations.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.duration})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="cust-pkg" className="block text-xs font-medium text-[#1E1B4B] mb-1">
                  Base Package Tier
                </label>
                <select
                  id="cust-pkg"
                  value={selectedPackage.id}
                  onChange={(e) => setPackageId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#1E1B4B]/15 bg-[#FAF8F5] text-sm text-[#1E1B4B]"
                >
                  {selectedDestination.packages.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {formatINR(p.price)} / person
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Travellers & Date */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="cust-travellers" className="block text-xs font-medium text-[#1E1B4B] mb-1">
                  <Users className="w-3.5 h-3.5 inline mr-1 text-[#4C1D95]" aria-hidden="true" />
                  Number of Travellers *
                </label>
                <input
                  id="cust-travellers"
                  type="number"
                  min={1}
                  max={60}
                  value={travellers}
                  onChange={(e) => setTravellers(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B] tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="cust-date" className="block text-xs font-medium text-[#1E1B4B] mb-1">
                  <Calendar className="w-3.5 h-3.5 inline mr-1 text-[#4C1D95]" aria-hidden="true" />
                  Preferred Travel Date *
                </label>
                <input
                  id="cust-date"
                  type="date"
                  value={preferredDate}
                  onChange={(e) => setPreferredDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B]"
                />
              </div>
            </div>

            {/* Accommodation Preference */}
            <div>
              <span className="block text-xs font-medium text-[#1E1B4B] mb-2">
                Accommodation Preference
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {ACCOMMODATION_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setAccommodation(opt.value)}
                    className={`p-3 rounded-xl border-2 text-left transition-all ${
                      accommodation === opt.value
                        ? 'border-[#4C1D95] bg-[#4C1D95]/6'
                        : 'border-[#1E1B4B]/10 hover:border-[#4C1D95]/35'
                    }`}
                  >
                    <p className="text-xs font-bold text-[#1E1B4B]">{opt.label}</p>
                    <p className="text-[11px] text-[#64748B] mt-0.5">{opt.hint}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Transportation Preference */}
            <div>
              <label htmlFor="cust-transport" className="block text-xs font-medium text-[#1E1B4B] mb-1">
                <Compass className="w-3.5 h-3.5 inline mr-1 text-[#4C1D95]" aria-hidden="true" />
                Transportation Preference
              </label>
              <select
                id="cust-transport"
                value={transportation}
                onChange={(e) => setTransportation(e.target.value as TravelTransportPreference)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#1E1B4B]/15 bg-[#FAF8F5] text-sm text-[#1E1B4B]"
              >
                {TRANSPORT_OPTIONS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Additional Sightseeing */}
            <div>
              <label htmlFor="cust-sightseeing" className="block text-xs font-medium text-[#1E1B4B] mb-1">
                Additional Sightseeing Places (Optional)
              </label>
              <textarea
                id="cust-sightseeing"
                rows={2}
                value={additionalSightseeing}
                onChange={(e) => setAdditionalSightseeing(e.target.value)}
                placeholder="e.g. Mudumalai Safari, Kolukkumalai Sunrise Jeep, or custom stopovers..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B]"
              />
            </div>

            {/* Customer Details */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="cust-name" className="block text-xs font-medium text-[#1E1B4B] mb-1">
                  Your Name *
                </label>
                <input
                  id="cust-name"
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Full name"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
                />
              </div>
              <div>
                <label htmlFor="cust-email" className="block text-xs font-medium text-[#1E1B4B] mb-1">
                  Email *
                </label>
                <input
                  id="cust-email"
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
                />
              </div>
              <div>
                <label htmlFor="cust-phone" className="block text-xs font-medium text-[#1E1B4B] mb-1">
                  Phone * (10 digits)
                </label>
                <input
                  id="cust-phone"
                  type="tel"
                  inputMode="numeric"
                  pattern="[0-9]{10}"
                  maxLength={10}
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(sanitizePhoneInput(e.target.value))}
                  placeholder="8270365531"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="cust-notes" className="block text-xs font-medium text-[#1E1B4B] mb-1">
                Special Notes (Optional)
              </label>
              <input
                id="cust-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Dietary preferences, senior-friendly room, honeymoon setup..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
              />
            </div>

            {/* Live Pricing / Quotation Box */}
            <div className="rounded-2xl bg-[#1E1B4B] text-white p-4 sm:p-5 space-y-2">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-[#F5B841] inline-flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                    {estimate.requiresAdminApproval
                      ? 'Quotation Request Mode'
                      : 'Updated Estimated Price'}
                  </p>
                  <p className="text-xs text-white/75 mt-0.5">{estimate.pricingReason}</p>
                </div>
                <div className="text-right shrink-0">
                  {estimate.estimatedPrice !== null ? (
                    <p className="font-serif text-2xl font-bold text-[#F5B841] tabular-nums">
                      {formatINR(estimate.estimatedPrice)}
                    </p>
                  ) : (
                    <span className="inline-block px-3 py-1 rounded-full bg-[#F5B841]/20 border border-[#F5B841]/40 text-[#F5B841] text-xs font-semibold">
                      Admin Quote Required
                    </span>
                  )}
                </div>
              </div>
            </div>

            {error && (
              <p role="alert" className="text-xs text-[#DC2626] bg-[#DC2626]/8 px-3.5 py-2.5 rounded-xl">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl text-sm font-medium text-[#64748B] hover:bg-[#FAF8F5]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="btn-gold px-6 py-2.5 rounded-xl text-sm font-semibold disabled:opacity-60"
              >
                {isSubmitting
                  ? 'Submitting…'
                  : estimate.requiresAdminApproval
                  ? 'Submit Quotation Request'
                  : 'Submit Custom Package Request'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
