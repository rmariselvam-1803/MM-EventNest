import { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ImagePlus,
  MapPin,
  Pencil,
  Plus,
  SlidersHorizontal,
  Star,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type {
  TravelCustomizationRequest,
  TravelDestination,
  TravelPackage,
} from '../../types';
import { formatDisplayDate, formatINR } from '../../utils/format';
import { SmartImage } from '../../components/SmartImage';

interface AdminTravelProps {
  destinations: TravelDestination[];
  customizations: TravelCustomizationRequest[];
  onUploadImage: (dataUrl: string) => Promise<string>;
  onAddDestination: (input: {
    name: string;
    duration: string;
    region?: string;
    tagline?: string;
    description?: string;
    image?: string;
  }) => Promise<void> | void;
  onUpdateDestination: (
    id: string,
    updates: {
      name?: string;
      duration?: string;
      region?: string;
      tagline?: string;
      description?: string;
      image?: string;
    }
  ) => Promise<void> | void;
  onDeleteDestination: (id: string) => Promise<void> | void;
  onAddPackage: (
    destId: string,
    pkg: {
      name: string;
      subtitle?: string;
      price: number;
      duration?: string;
      description: string;
      features?: string[];
      isPopular?: boolean;
    }
  ) => Promise<void> | void;
  onUpdatePackage: (
    destId: string,
    pkgId: string,
    updates: {
      name?: string;
      subtitle?: string;
      price?: number;
      duration?: string;
      description?: string;
      features?: string[];
      isPopular?: boolean;
    }
  ) => Promise<void> | void;
  onDeletePackage: (destId: string, pkgId: string) => Promise<void> | void;
  onReviewCustomization: (
    id: string,
    status: 'approved' | 'rejected',
    quotedPrice?: number,
    adminNote?: string
  ) => Promise<void> | void;
}

export function AdminTravel({
  destinations,
  customizations,
  onUploadImage,
  onAddDestination,
  onUpdateDestination,
  onDeleteDestination,
  onAddPackage,
  onUpdatePackage,
  onDeletePackage,
  onReviewCustomization,
}: AdminTravelProps) {
  const [subTab, setSubTab] = useState<'destinations' | 'customizations'>('destinations');

  // Destination modal state
  const [destModalMode, setDestModalMode] = useState<'add' | 'edit' | null>(null);
  const [editingDestId, setEditingDestId] = useState<string | null>(null);
  const [destName, setDestName] = useState('');
  const [destDuration, setDestDuration] = useState('');
  const [destRegion, setDestRegion] = useState('Tamil Nadu');
  const [destTagline, setDestTagline] = useState('');
  const [destDesc, setDestDesc] = useState('');
  const [destImage, setDestImage] = useState('');
  const [isUploadingImg, setIsUploadingImg] = useState(false);

  // Package modal state
  const [pkgModal, setPkgModal] = useState<{
    mode: 'add' | 'edit';
    destId: string;
    destName: string;
    pkgId?: string;
  } | null>(null);
  const [pkgName, setPkgName] = useState('');
  const [pkgSubtitle, setPkgSubtitle] = useState('');
  const [pkgPrice, setPkgPrice] = useState('');
  const [pkgDuration, setPkgDuration] = useState('');
  const [pkgDesc, setPkgDesc] = useState('');
  const [pkgFeaturesText, setPkgFeaturesText] = useState('');
  const [pkgPopular, setPkgPopular] = useState(false);

  // Quotation approval inputs keyed by customization ID
  const [quotePrices, setQuotePrices] = useState<Record<string, string>>({});
  const [quoteNotes, setQuoteNotes] = useState<Record<string, string>>({});

  const pendingCount = customizations.filter((c) => c.status === 'pending_quote').length;

  const openAddDestination = () => {
    setDestModalMode('add');
    setEditingDestId(null);
    setDestName('');
    setDestDuration('3 Days / 2 Nights');
    setDestRegion('Tamil Nadu');
    setDestTagline('');
    setDestDesc('');
    setDestImage('');
  };

  const openEditDestination = (dest: TravelDestination) => {
    setDestModalMode('edit');
    setEditingDestId(dest.id);
    setDestName(dest.name);
    setDestDuration(dest.duration);
    setDestRegion(dest.region);
    setDestTagline(dest.tagline);
    setDestDesc(dest.description);
    setDestImage(dest.image);
  };

  const handleImageFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingImg(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read image file.'));
        reader.readAsDataURL(file);
      });
      const uploadedUrl = await onUploadImage(dataUrl);
      setDestImage(uploadedUrl);
    } finally {
      setIsUploadingImg(false);
    }
  };

  const handleSaveDestination = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!destName.trim() || !destDuration.trim()) return;

    if (destModalMode === 'edit' && editingDestId) {
      await onUpdateDestination(editingDestId, {
        name: destName.trim(),
        duration: destDuration.trim(),
        region: destRegion.trim(),
        tagline: destTagline.trim(),
        description: destDesc.trim(),
        image: destImage.trim() || undefined,
      });
    } else {
      await onAddDestination({
        name: destName.trim(),
        duration: destDuration.trim(),
        region: destRegion.trim(),
        tagline: destTagline.trim(),
        description: destDesc.trim(),
        image: destImage.trim() || undefined,
      });
    }
    setDestModalMode(null);
  };

  const openAddPackage = (dest: TravelDestination) => {
    setPkgModal({ mode: 'add', destId: dest.id, destName: dest.name });
    setPkgName('');
    setPkgSubtitle('');
    setPkgPrice('8500');
    setPkgDuration(dest.duration);
    setPkgDesc('');
    setPkgFeaturesText('Curated stay\nDaily breakfast\nSightseeing transfers');
    setPkgPopular(false);
  };

  const openEditPackage = (dest: TravelDestination, pkg: TravelPackage) => {
    setPkgModal({ mode: 'edit', destId: dest.id, destName: dest.name, pkgId: pkg.id });
    setPkgName(pkg.name);
    setPkgSubtitle(pkg.subtitle);
    setPkgPrice(String(pkg.price));
    setPkgDuration(pkg.duration);
    setPkgDesc(pkg.description);
    setPkgFeaturesText(pkg.features.join('\n'));
    setPkgPopular(Boolean(pkg.isPopular));
  };

  const handleSavePackage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pkgModal || !pkgName.trim()) return;
    const features = pkgFeaturesText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    const price = Math.max(500, Math.round(Number(pkgPrice) || 5000));

    if (pkgModal.mode === 'edit' && pkgModal.pkgId) {
      await onUpdatePackage(pkgModal.destId, pkgModal.pkgId, {
        name: pkgName.trim(),
        subtitle: pkgSubtitle.trim(),
        price,
        duration: pkgDuration.trim(),
        description: pkgDesc.trim(),
        features,
        isPopular: pkgPopular,
      });
    } else {
      await onAddPackage(pkgModal.destId, {
        name: pkgName.trim(),
        subtitle: pkgSubtitle.trim() || undefined,
        price,
        duration: pkgDuration.trim() || undefined,
        description: pkgDesc.trim() || `${pkgName.trim()} package`,
        features,
        isPopular: pkgPopular,
      });
    }
    setPkgModal(null);
  };

  return (
    <div className="space-y-6">
      {/* Top Sub-Tabs & Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Travel management views">
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'destinations'}
            onClick={() => setSubTab('destinations')}
            className={`px-4 py-2.5 rounded-xl text-xs font-semibold transition-colors ${
              subTab === 'destinations'
                ? 'bg-[#1E1B4B] text-[#F5B841]'
                : 'bg-white text-[#64748B] border border-[#1E1B4B]/10 hover:text-[#1E1B4B]'
            }`}
          >
            Destinations &amp; Packages ({destinations.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'customizations'}
            onClick={() => setSubTab('customizations')}
            className={`px-4 py-2.5 rounded-xl text-xs font-semibold transition-colors inline-flex items-center gap-1.5 ${
              subTab === 'customizations'
                ? 'bg-[#1E1B4B] text-[#F5B841]'
                : 'bg-white text-[#64748B] border border-[#1E1B4B]/10 hover:text-[#1E1B4B]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            Customization Quotations ({customizations.length})
            {pendingCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-[#F5B841] text-[#1E1B4B] text-[10px] font-bold">
                {pendingCount}
              </span>
            )}
          </button>
        </div>

        {subTab === 'destinations' && (
          <button
            type="button"
            onClick={openAddDestination}
            className="btn-gold px-5 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Add New Destination
          </button>
        )}
      </div>

      {/* Sub-Tab 1: Destinations & Packages */}
      {subTab === 'destinations' && (
        <div className="space-y-6">
          {destinations.map((dest) => (
            <div
              key={dest.id}
              className="bg-white rounded-3xl overflow-hidden luxury-shadow border border-[#1E1B4B]/8"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 border-b border-[#1E1B4B]/8">
                <div className="lg:col-span-3 relative min-h-[170px]">
                  <SmartImage
                    src={dest.image}
                    alt={dest.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="lg:col-span-9 p-5 sm:p-6 flex flex-col justify-between gap-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#4C1D95] font-semibold">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                          {dest.region}
                        </span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          {dest.duration}
                        </span>
                      </div>
                      <h3 className="font-serif text-2xl font-bold text-[#1E1B4B] mt-1">
                        {dest.name}
                      </h3>
                      <p className="text-xs text-[#64748B] mt-1">{dest.description}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditDestination(dest)}
                        className="px-3 py-2 rounded-xl text-xs font-semibold text-[#1E1B4B] border border-[#1E1B4B]/15 hover:bg-[#FAF8F5] inline-flex items-center gap-1"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        Edit / Image
                      </button>
                      <button
                        type="button"
                        onClick={() => openAddPackage(dest)}
                        className="px-3 py-2 rounded-xl text-xs font-semibold bg-[#1E1B4B] text-[#F5B841] hover:bg-[#4C1D95] inline-flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        Add Tier
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteDestination(dest.id)}
                        aria-label={`Delete destination ${dest.name}`}
                        className="p-2 rounded-xl text-xs font-semibold text-[#DC2626] bg-[#DC2626]/10 hover:bg-[#DC2626] hover:text-white"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-5 sm:p-6 bg-[#FAF8F5]/60">
                {dest.packages.length === 0 ? (
                  <p className="text-xs text-[#64748B] text-center py-4">
                    No packages for {dest.name}. Click “Add Tier” to create Economy, Standard, or Luxury packages.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {dest.packages.map((pkg) => (
                      <div
                        key={pkg.id}
                        className={`rounded-2xl p-4 border flex flex-col justify-between gap-3 ${
                          pkg.isPopular
                            ? 'border-[#F5B841] bg-white shadow-sm'
                            : 'border-[#1E1B4B]/10 bg-white'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="font-serif text-lg font-bold text-[#1E1B4B]">
                              {pkg.name}
                            </h4>
                            {pkg.isPopular && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#1E1B4B] bg-[#F5B841] px-2 py-0.5 rounded-full">
                                <Star className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                                Popular
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#64748B] mt-0.5">{pkg.subtitle}</p>
                          <p className="font-serif text-2xl font-bold text-[#4C1D95] mt-2 tabular-nums">
                            {formatINR(pkg.price)}
                          </p>
                          <p className="text-[11px] text-[#64748B]">{pkg.duration} · per person</p>
                          <p className="text-xs text-[#1E293B] mt-2 leading-relaxed">
                            {pkg.description}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 pt-2 border-t border-[#1E1B4B]/8">
                          <button
                            type="button"
                            onClick={() => openEditPackage(dest, pkg)}
                            className="flex-1 py-2 px-3 rounded-xl text-xs font-semibold text-[#1E1B4B] border border-[#1E1B4B]/15 hover:bg-[#1E1B4B] hover:text-white transition-colors inline-flex items-center justify-center gap-1"
                          >
                            <Pencil className="w-3 h-3" aria-hidden="true" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeletePackage(dest.id, pkg.id)}
                            aria-label={`Delete ${dest.name} ${pkg.name}`}
                            className="py-2 px-3 rounded-xl text-xs font-semibold text-[#DC2626] bg-[#DC2626]/10 hover:bg-[#DC2626] hover:text-white transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Sub-Tab 2: Customer Customization Quotations */}
      {subTab === 'customizations' && (
        <div className="space-y-4">
          {customizations.length === 0 ? (
            <div className="bg-white rounded-3xl p-12 text-center luxury-shadow border border-[#1E1B4B]/8 space-y-2">
              <SlidersHorizontal className="w-10 h-10 text-[#4C1D95]/40 mx-auto" aria-hidden="true" />
              <h3 className="font-serif text-2xl font-bold text-[#1E1B4B]">
                No Customization Requests Yet
              </h3>
              <p className="text-sm text-[#64748B] max-w-md mx-auto">
                Customer trip customization and quotation requests submitted on the storefront will appear here for approval or rejection.
              </p>
            </div>
          ) : (
            customizations.map((req) => {
              const defaultQuote =
                quotePrices[req.id] ??
                String(req.quotedPrice ?? req.estimatedPrice ?? req.basePackagePrice * req.travellers);
              const noteVal = quoteNotes[req.id] ?? req.adminNote ?? '';

              return (
                <article
                  key={req.id}
                  className="bg-white rounded-3xl p-6 luxury-shadow border border-[#1E1B4B]/8 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-[#64748B]">{req.id}</span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${
                            req.status === 'approved'
                              ? 'bg-[#16A34A]/12 text-[#16A34A]'
                              : req.status === 'rejected'
                              ? 'bg-[#DC2626]/12 text-[#DC2626]'
                              : 'bg-[#F59E0B]/15 text-[#B45309]'
                          }`}
                        >
                          {req.status === 'pending_quote' ? 'Pending Quote' : req.status}
                        </span>
                      </div>
                      <h3 className="font-serif text-xl font-bold text-[#1E1B4B] mt-1">
                        {req.destinationName} · {req.packageName} ({req.travellers} travellers)
                      </h3>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        {req.customerName} · {req.customerEmail} · {req.customerPhone}
                      </p>
                    </div>

                    <div className="text-left sm:text-right">
                      <p className="text-xs text-[#64748B]">
                        {req.quotedPrice
                          ? 'Approved Quotation'
                          : req.estimatedPrice !== null
                          ? 'System Estimate'
                          : 'Custom Quote Needed'}
                      </p>
                      <p className="font-serif text-2xl font-bold text-[#4C1D95] tabular-nums">
                        {req.quotedPrice
                          ? formatINR(req.quotedPrice)
                          : req.estimatedPrice !== null
                          ? formatINR(req.estimatedPrice)
                          : 'Awaiting Price'}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#FAF8F5] rounded-2xl p-4 text-xs">
                    <div>
                      <span className="text-[#64748B]">Preferred Date</span>
                      <p className="font-semibold text-[#1E1B4B] mt-0.5">
                        {formatDisplayDate(req.preferredDate)}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#64748B]">Accommodation</span>
                      <p className="font-semibold text-[#1E1B4B] capitalize mt-0.5">
                        {req.accommodation}
                      </p>
                    </div>
                    <div>
                      <span className="text-[#64748B]">Transportation</span>
                      <p className="font-semibold text-[#1E1B4B] capitalize mt-0.5">
                        {req.transportation.replace('-', ' ')}
                      </p>
                    </div>
                  </div>

                  {(req.additionalSightseeing || req.notes) && (
                    <div className="text-xs text-[#1E293B] space-y-1 bg-[#FAF8F5]/60 rounded-xl p-3">
                      {req.additionalSightseeing && (
                        <p>
                          <strong>Extra Sightseeing:</strong> {req.additionalSightseeing}
                        </p>
                      )}
                      {req.notes && (
                        <p>
                          <strong>Customer Notes:</strong> {req.notes}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="pt-2 border-t border-[#1E1B4B]/8 flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5 flex-1">
                      <input
                        type="number"
                        min={500}
                        aria-label={`Quoted price for ${req.id}`}
                        value={defaultQuote}
                        onChange={(e) =>
                          setQuotePrices((prev) => ({ ...prev, [req.id]: e.target.value }))
                        }
                        placeholder="Final Quote INR"
                        className="w-36 px-3 py-2 rounded-xl border border-[#1E1B4B]/15 text-xs tabular-nums"
                      />
                      <input
                        type="text"
                        aria-label={`Admin note for ${req.id}`}
                        value={noteVal}
                        onChange={(e) =>
                          setQuoteNotes((prev) => ({ ...prev, [req.id]: e.target.value }))
                        }
                        placeholder="Optional admin note..."
                        className="flex-1 min-w-[180px] px-3 py-2 rounded-xl border border-[#1E1B4B]/15 text-xs"
                      />
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void onReviewCustomization(
                            req.id,
                            'approved',
                            Number(defaultQuote) || undefined,
                            noteVal
                          )
                        }
                        className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#16A34A] text-white hover:bg-[#15803D] inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Approve Quote
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void onReviewCustomization(req.id, 'rejected', undefined, noteVal)
                        }
                        className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#DC2626]/10 text-[#DC2626] hover:bg-[#DC2626] hover:text-white inline-flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        Reject
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}

      {/* Add / Edit Destination Modal */}
      {destModalMode && (
        <div
          className="fixed inset-0 z-50 bg-[#1E1B4B]/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={destModalMode === 'edit' ? 'Edit Destination' : 'Add Destination'}
        >
          <form
            onSubmit={handleSaveDestination}
            className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl space-y-4 my-8"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-2xl font-bold text-[#1E1B4B]">
                {destModalMode === 'edit' ? `Edit ${destName}` : 'Add New Destination'}
              </h3>
              <button
                type="button"
                onClick={() => setDestModalMode(null)}
                aria-label="Close destination modal"
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#FAF8F5]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="dest-name" className="block text-xs font-medium text-[#1E1B4B] mb-1">
                  Destination Name *
                </label>
                <input
                  id="dest-name"
                  required
                  type="text"
                  value={destName}
                  onChange={(e) => setDestName(e.target.value)}
                  placeholder="e.g. Pondicherry"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
                />
              </div>
              <div>
                <label htmlFor="dest-duration" className="block text-xs font-medium text-[#1E1B4B] mb-1">
                  Duration *
                </label>
                <input
                  id="dest-duration"
                  required
                  type="text"
                  value={destDuration}
                  onChange={(e) => setDestDuration(e.target.value)}
                  placeholder="e.g. 3 Days / 2 Nights"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="dest-region" className="block text-xs font-medium text-[#1E1B4B] mb-1">
                  Region / State
                </label>
                <input
                  id="dest-region"
                  type="text"
                  value={destRegion}
                  onChange={(e) => setDestRegion(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
                />
              </div>
              <div>
                <label htmlFor="dest-tagline" className="block text-xs font-medium text-[#1E1B4B] mb-1">
                  Tagline
                </label>
                <input
                  id="dest-tagline"
                  type="text"
                  value={destTagline}
                  onChange={(e) => setDestTagline(e.target.value)}
                  placeholder="Short highlight"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="dest-desc" className="block text-xs font-medium text-[#1E1B4B] mb-1">
                Description
              </label>
              <textarea
                id="dest-desc"
                rows={2}
                value={destDesc}
                onChange={(e) => setDestDesc(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#1E1B4B]/15 text-sm"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="dest-img-url" className="block text-xs font-medium text-[#1E1B4B]">
                Destination Image (Upload File or Path)
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="dest-img-url"
                  type="text"
                  value={destImage}
                  onChange={(e) => setDestImage(e.target.value)}
                  placeholder="/src/assets/images/destinations/..."
                  className="flex-1 px-3 py-2 rounded-xl border border-[#1E1B4B]/15 text-xs"
                />
                <label className="px-3.5 py-2 rounded-xl bg-[#FAF8F5] border border-[#1E1B4B]/15 text-xs font-semibold text-[#1E1B4B] hover:bg-[#1E1B4B] hover:text-white cursor-pointer inline-flex items-center gap-1.5 shrink-0">
                  <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
                  {isUploadingImg ? 'Uploading…' : 'Upload Image'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleImageFileSelect}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDestModalMode(null)}
                className="px-4 py-2.5 rounded-xl text-sm text-[#64748B]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isUploadingImg}
                className="btn-gold px-6 py-2.5 rounded-xl text-sm font-semibold"
              >
                {destModalMode === 'edit' ? 'Save Destination' : 'Create Destination'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add / Edit Package Modal */}
      {pkgModal && (
        <div
          className="fixed inset-0 z-50 bg-[#1E1B4B]/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Manage Travel Package"
        >
          <form
            onSubmit={handleSavePackage}
            className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl space-y-4 my-8"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-2xl font-bold text-[#1E1B4B]">
                {pkgModal.mode === 'edit'
                  ? `Edit ${pkgModal.destName} · ${pkgName}`
                  : `Add Package · ${pkgModal.destName}`}
              </h3>
              <button
                type="button"
                onClick={() => setPkgModal(null)}
                aria-label="Close package modal"
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#FAF8F5]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="pkg-name" className="block text-xs font-medium text-[#1E1B4B] mb-1">
                  Package Name *
                </label>
                <input
                  id="pkg-name"
                  required
                  type="text"
                  value={pkgName}
                  onChange={(e) => setPkgName(e.target.value)}
                  placeholder="Economy / Standard / Luxury"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
                />
              </div>
              <div>
                <label htmlFor="pkg-price" className="block text-xs font-medium text-[#1E1B4B] mb-1">
                  Price (INR) *
                </label>
                <input
                  id="pkg-price"
                  required
                  type="number"
                  min={500}
                  value={pkgPrice}
                  onChange={(e) => setPkgPrice(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="pkg-subtitle" className="block text-xs font-medium text-[#1E1B4B] mb-1">
                  Subtitle
                </label>
                <input
                  id="pkg-subtitle"
                  type="text"
                  value={pkgSubtitle}
                  onChange={(e) => setPkgSubtitle(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
                />
              </div>
              <div>
                <label htmlFor="pkg-duration" className="block text-xs font-medium text-[#1E1B4B] mb-1">
                  Duration
                </label>
                <input
                  id="pkg-duration"
                  type="text"
                  value={pkgDuration}
                  onChange={(e) => setPkgDuration(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="pkg-desc" className="block text-xs font-medium text-[#1E1B4B] mb-1">
                Package Description
              </label>
              <textarea
                id="pkg-desc"
                rows={2}
                value={pkgDesc}
                onChange={(e) => setPkgDesc(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#1E1B4B]/15 text-sm"
              />
            </div>

            <div>
              <label htmlFor="pkg-features" className="block text-xs font-medium text-[#1E1B4B] mb-1">
                Included Services (one per line)
              </label>
              <textarea
                id="pkg-features"
                rows={4}
                value={pkgFeaturesText}
                onChange={(e) => setPkgFeaturesText(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[#1E1B4B]/15 text-xs"
              />
            </div>

            <label className="flex items-center gap-2 text-sm text-[#1E1B4B] cursor-pointer">
              <input
                type="checkbox"
                checked={pkgPopular}
                onChange={(e) => setPkgPopular(e.target.checked)}
                className="w-4 h-4 accent-[#4C1D95]"
              />
              Highlight as “Most Popular”
            </label>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setPkgModal(null)}
                className="px-4 py-2.5 rounded-xl text-sm text-[#64748B]"
              >
                Cancel
              </button>
              <button type="submit" className="btn-gold px-6 py-2.5 rounded-xl text-sm font-semibold">
                {pkgModal.mode === 'edit' ? 'Save Package' : 'Add Package'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
