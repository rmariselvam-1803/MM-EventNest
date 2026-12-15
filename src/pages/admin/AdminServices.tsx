import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  ImagePlus,
  Images,
  Pencil,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Star,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import type {
  ServiceAddon,
  ServiceCustomizationRequest,
  ServiceId,
  ServiceItem,
  ServicePlan,
} from '../../types';
import { formatDisplayDate, formatINR } from '../../utils/format';
import { SmartImage } from '../../components/SmartImage';

interface AdminServicesProps {
  services: ServiceItem[];
  serviceCustomizations?: ServiceCustomizationRequest[];
  onOpenTravelTab?: () => void;
  onAddPlan: (
    serviceId: ServiceId,
    plan: {
      name: string;
      subtitle?: string;
      price: number;
      description: string;
      features?: string[];
      isPopular?: boolean;
    }
  ) => void;
  onUpdatePlan: (serviceId: ServiceId, plan: ServicePlan) => void;
  onDeletePlan: (serviceId: ServiceId, planId: string) => void;
  onAddAddon?: (
    serviceId: ServiceId,
    addon: {
      name: string;
      description?: string;
      price?: number | null;
      unitLabel?: string;
      requiresQuote?: boolean;
      available?: boolean;
    }
  ) => void;
  onUpdateAddon?: (
    serviceId: ServiceId,
    addonId: string,
    updates: {
      name?: string;
      description?: string;
      price?: number | null;
      unitLabel?: string;
      requiresQuote?: boolean;
      available?: boolean;
    }
  ) => void;
  onDeleteAddon?: (serviceId: ServiceId, addonId: string) => void;
  onUpdateAvailability?: (
    serviceId: ServiceId,
    updates: { availabilityStatus?: string; availabilityNote?: string; disclaimer?: string }
  ) => void;
  onReviewCustomization?: (
    id: string,
    status: 'approved' | 'rejected',
    quotedPrice?: number,
    adminNote?: string
  ) => Promise<void> | void;
  onUploadImage?: (dataUrl: string) => Promise<string>;
  onAddServiceImage?: (
    serviceId: ServiceId,
    imageUrl: string,
    makeCover?: boolean
  ) => Promise<void> | void;
  onReplaceServiceImage?: (
    serviceId: ServiceId,
    payload: { oldUrl?: string; newUrl?: string; setAsCover?: boolean }
  ) => Promise<void> | void;
  onDeleteServiceImage?: (serviceId: ServiceId, imageUrl: string) => Promise<void> | void;
  onUpdateServiceDetails?: (
    serviceId: ServiceId,
    updates: { title?: string; tagline?: string; description?: string; image?: string }
  ) => Promise<void> | void;
}

export function AdminServices({
  services,
  serviceCustomizations = [],
  onOpenTravelTab,
  onAddPlan,
  onUpdatePlan,
  onDeletePlan,
  onAddAddon = () => {},
  onUpdateAddon = () => {},
  onDeleteAddon = () => {},
  onUpdateAvailability = () => {},
  onReviewCustomization = () => {},
  onUploadImage = async (d) => d,
  onAddServiceImage = () => {},
  onReplaceServiceImage = () => {},
  onDeleteServiceImage = () => {},
  onUpdateServiceDetails = () => {},
}: AdminServicesProps) {
  const [subTab, setSubTab] = useState<'catalog' | 'customizations'>('catalog');

  // Plan editor state
  const [editing, setEditing] = useState<{ serviceId: ServiceId; plan: ServicePlan } | null>(null);
  const [addingForService, setAddingForService] = useState<ServiceItem | null>(null);
  const [nameInput, setNameInput] = useState('');
  const [subtitleInput, setSubtitleInput] = useState('');
  const [priceInput, setPriceInput] = useState('');
  const [descInput, setDescInput] = useState('');
  const [featuresList, setFeaturesList] = useState<string[]>([]);
  const [newFeatureInput, setNewFeatureInput] = useState('');
  const [popularInput, setPopularInput] = useState(false);

  // Additional service (addon) modal state
  const [addonModal, setAddonModal] = useState<{
    mode: 'add' | 'edit';
    serviceId: ServiceId;
    serviceTitle: string;
    addonId?: string;
  } | null>(null);
  const [addonName, setAddonName] = useState('');
  const [addonDesc, setAddonDesc] = useState('');
  const [addonPrice, setAddonPrice] = useState('5000');
  const [addonUnit, setAddonUnit] = useState('per event');
  const [addonQuoteOnly, setAddonQuoteOnly] = useState(false);
  const [addonAvailable, setAddonAvailable] = useState(true);

  // Availability editor modal
  const [availModal, setAvailModal] = useState<ServiceItem | null>(null);
  const [availStatus, setAvailStatus] = useState('');
  const [availNote, setAvailNote] = useState('');
  const [availDisclaimer, setAvailDisclaimer] = useState('');

  // Quote review inputs
  const [quoteAmounts, setQuoteAmounts] = useState<Record<string, string>>({});
  const [quoteNotes, setQuoteNotes] = useState<Record<string, string>>({});

  // Service Image & Details states
  const [uploadingServiceId, setUploadingServiceId] = useState<ServiceId | null>(null);
  const [urlInputs, setUrlInputs] = useState<Record<string, string>>({});
  const [imageErrors, setImageErrors] = useState<Record<string, string>>({});
  const [detailsModal, setDetailsModal] = useState<ServiceItem | null>(null);
  const [detailsTitle, setDetailsTitle] = useState('');
  const [detailsTagline, setDetailsTagline] = useState('');
  const [detailsDesc, setDetailsDesc] = useState('');

  const readFileAndUpload = async (file: File): Promise<string> => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      throw new Error('Unsupported format. Please choose JPG, PNG, or WebP.');
    }
    if (file.size > 5 * 1024 * 1024) {
      throw new Error('Image size must be under 5 MB.');
    }
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read selected image.'));
      reader.readAsDataURL(file);
    });
    return onUploadImage(dataUrl);
  };

  const handleUploadNewImage = async (serviceId: ServiceId, file: File) => {
    setImageErrors((prev) => ({ ...prev, [serviceId]: '' }));
    setUploadingServiceId(serviceId);
    try {
      const imageUrl = await readFileAndUpload(file);
      await onAddServiceImage(serviceId, imageUrl, false);
    } catch (err) {
      setImageErrors((prev) => ({
        ...prev,
        [serviceId]: err instanceof Error ? err.message : 'Upload failed.',
      }));
    } finally {
      setUploadingServiceId(null);
    }
  };

  const handleReplaceImageFile = async (serviceId: ServiceId, oldUrl: string, file: File) => {
    setImageErrors((prev) => ({ ...prev, [serviceId]: '' }));
    setUploadingServiceId(serviceId);
    try {
      const newUrl = await readFileAndUpload(file);
      await onReplaceServiceImage(serviceId, { oldUrl, newUrl });
    } catch (err) {
      setImageErrors((prev) => ({
        ...prev,
        [serviceId]: err instanceof Error ? err.message : 'Replace failed.',
      }));
    } finally {
      setUploadingServiceId(null);
    }
  };

  const openDetailsModal = (svc: ServiceItem) => {
    setDetailsModal(svc);
    setDetailsTitle(svc.title);
    setDetailsTagline(svc.tagline);
    setDetailsDesc(svc.description);
  };

  const handleSaveDetailsModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailsModal) return;
    await onUpdateServiceDetails(detailsModal.id, {
      title: detailsTitle.trim() || detailsModal.title,
      tagline: detailsTagline.trim() || detailsModal.tagline,
      description: detailsDesc.trim() || detailsModal.description,
    });
    setDetailsModal(null);
  };

  const pendingQuoteCount = serviceCustomizations.filter((r) => r.status === 'pending_quote').length;

  const openEditor = (serviceId: ServiceId, plan: ServicePlan) => {
    setAddingForService(null);
    setEditing({ serviceId, plan });
    setNameInput(plan.name);
    setSubtitleInput(plan.subtitle || '');
    setPriceInput(String(plan.price));
    setDescInput(plan.description);
    setFeaturesList([...(plan.features || [])]);
    setNewFeatureInput('');
    setPopularInput(Boolean(plan.isPopular));
  };

  const openAddPlan = (service: ServiceItem) => {
    setEditing(null);
    setAddingForService(service);
    setNameInput('');
    setSubtitleInput('');
    setPriceInput(String(service.startingPrice || 15000));
    setDescInput('');
    setFeaturesList(['Dedicated event coordination', 'Professional setup & execution']);
    setNewFeatureInput('');
    setPopularInput(false);
  };

  const handleAddFeatureItem = () => {
    const clean = newFeatureInput.trim();
    if (!clean) return;
    setFeaturesList((prev) => [...prev, clean]);
    setNewFeatureInput('');
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const numericPrice = Math.max(500, Math.round(Number(priceInput) || editing.plan.price));
    const finalFeatures = featuresList.map((f) => f.trim()).filter(Boolean);
    onUpdatePlan(editing.serviceId, {
      ...editing.plan,
      name: nameInput.trim() || editing.plan.name,
      subtitle: subtitleInput.trim() || undefined,
      price: numericPrice,
      description: descInput.trim() || editing.plan.description,
      features: finalFeatures.length > 0 ? finalFeatures : editing.plan.features,
      isPopular: popularInput,
    });
    setEditing(null);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!addingForService || !nameInput.trim()) return;
    const numericPrice = Math.max(500, Math.round(Number(priceInput) || 5000));
    const finalFeatures = featuresList.map((f) => f.trim()).filter(Boolean);
    onAddPlan(addingForService.id, {
      name: nameInput.trim(),
      subtitle: subtitleInput.trim() || undefined,
      price: numericPrice,
      description: descInput.trim() || `${nameInput.trim()} curated package.`,
      features: finalFeatures,
      isPopular: popularInput,
    });
    setAddingForService(null);
  };

  const openAddAddon = (service: ServiceItem) => {
    setAddonModal({ mode: 'add', serviceId: service.id, serviceTitle: service.shortTitle });
    setAddonName('');
    setAddonDesc('');
    setAddonPrice('7500');
    setAddonUnit('per event');
    setAddonQuoteOnly(false);
    setAddonAvailable(true);
  };

  const openEditAddon = (service: ServiceItem, addon: ServiceAddon) => {
    setAddonModal({
      mode: 'edit',
      serviceId: service.id,
      serviceTitle: service.shortTitle,
      addonId: addon.id,
    });
    setAddonName(addon.name);
    setAddonDesc(addon.description || '');
    setAddonPrice(addon.price !== null ? String(addon.price) : '5000');
    setAddonUnit(addon.unitLabel || 'per event');
    setAddonQuoteOnly(Boolean(addon.requiresQuote || addon.price === null));
    setAddonAvailable(addon.available !== false);
  };

  const handleSaveAddon = (e: React.FormEvent) => {
    e.preventDefault();
    if (!addonModal || !addonName.trim()) return;
    const payload = {
      name: addonName.trim(),
      description: addonDesc.trim() || undefined,
      price: addonQuoteOnly ? null : Math.max(500, Math.round(Number(addonPrice) || 500)),
      unitLabel: addonUnit.trim() || (addonQuoteOnly ? 'custom quote' : 'per event'),
      requiresQuote: addonQuoteOnly,
      available: addonAvailable,
    };
    if (addonModal.mode === 'add') {
      onAddAddon(addonModal.serviceId, payload);
    } else if (addonModal.addonId) {
      onUpdateAddon(addonModal.serviceId, addonModal.addonId, payload);
    }
    setAddonModal(null);
  };

  const openAvailabilityModal = (service: ServiceItem) => {
    setAvailModal(service);
    setAvailStatus(service.availabilityStatus || 'Accepting Bookings');
    setAvailNote(service.availabilityNote || '');
    setAvailDisclaimer(service.disclaimer || '');
  };

  const handleSaveAvailability = (e: React.FormEvent) => {
    e.preventDefault();
    if (!availModal) return;
    onUpdateAvailability(availModal.id, {
      availabilityStatus: availStatus,
      availabilityNote: availNote,
      disclaimer: availDisclaimer,
    });
    setAvailModal(null);
  };

  return (
    <div className="space-y-6">
      {/* Top Sub-Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-2xl p-3 border border-[#1E1B4B]/10 shadow-sm">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSubTab('catalog')}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
              subTab === 'catalog'
                ? 'bg-[#1E1B4B] text-[#F5B841]'
                : 'bg-[#FAF8F5] text-[#64748B] hover:text-[#1E1B4B]'
            }`}
          >
            Packages, Inclusions &amp; Add-ons ({services.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('customizations')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors ${
              subTab === 'customizations'
                ? 'bg-[#1E1B4B] text-[#F5B841]'
                : 'bg-[#FAF8F5] text-[#64748B] hover:text-[#1E1B4B]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Customization &amp; Artist Quote Requests ({serviceCustomizations.length})
            {pendingQuoteCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#F5B841] text-[#1E1B4B] text-[10px] font-bold">
                {pendingQuoteCount} Pending
              </span>
            )}
          </button>
        </div>
      </div>

      {subTab === 'catalog' ? (
        <div className="space-y-6">
          {services.map((service) => (
            <div
              key={service.id}
              className="bg-white rounded-3xl p-6 luxury-shadow border border-[#1E1B4B]/8 space-y-5"
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-[#1E1B4B]/8">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-semibold text-[#4C1D95]">{service.category}</p>
                    {service.availabilityStatus && (
                      <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#16A34A]/10 text-[#16A34A]">
                        {service.availabilityStatus}
                      </span>
                    )}
                  </div>
                  <h2 className="font-serif text-2xl font-bold text-[#1E1B4B] mt-0.5">
                    {service.title}
                  </h2>
                  {service.availabilityNote && (
                    <p className="text-xs text-[#64748B] mt-1">{service.availabilityNote}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-xs text-[#64748B] tabular-nums mr-1">
                    {service.id === 'travel'
                      ? `Starting at ${formatINR(service.startingPrice)} / person`
                      : service.plans.length > 0
                      ? `Starting at ${formatINR(service.startingPrice)}`
                      : 'No plans'}
                  </span>
                  {service.id !== 'travel' && (
                    <button
                      type="button"
                      onClick={() => openAvailabilityModal(service)}
                      className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-[#1E1B4B]/15 text-[#1E1B4B] hover:border-[#4C1D95] hover:text-[#4C1D95] transition-colors"
                    >
                      Availability &amp; Policy
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openDetailsModal(service)}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-[#1E1B4B]/15 text-[#1E1B4B] hover:border-[#4C1D95] hover:text-[#4C1D95] transition-colors inline-flex items-center gap-1"
                  >
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    Edit Title &amp; Info
                  </button>
                  {/* Service Multi-Image Gallery Manager (Available for EVERY Service including Travel) */}
              <div className="rounded-2xl bg-[#FAF8F5] border border-[#1E1B4B]/8 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#4C1D95] inline-flex items-center gap-1.5">
                      <Images className="w-3.5 h-3.5" aria-hidden="true" />
                      Service Images Gallery ({(service.images?.length ? service.images : service.image ? [service.image] : []).length})
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      Upload, replace, set cover, or delete photos for {service.shortTitle} (JPG, PNG, WebP up to 5 MB).
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1E1B4B] text-[#F5B841] text-xs font-semibold hover:bg-[#4C1D95] transition-colors">
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      {uploadingServiceId === service.id ? 'Uploading...' : 'Upload Image'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        disabled={uploadingServiceId === service.id}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleUploadNewImage(service.id, f);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="url"
                    value={urlInputs[service.id] || ''}
                    onChange={(e) =>
                      setUrlInputs((prev) => ({ ...prev, [service.id]: e.target.value }))
                    }
                    placeholder="Or paste image URL (https://... or /uploads/...)"
                    className="flex-1 min-w-[200px] px-3 py-1.5 rounded-xl border border-[#1E1B4B]/15 bg-white text-xs text-[#1E1B4B]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const nextUrl = (urlInputs[service.id] || '').trim();
                      if (!nextUrl) return;
                      void onAddServiceImage(service.id, nextUrl, false);
                      setUrlInputs((prev) => ({ ...prev, [service.id]: '' }));
                    }}
                    className="px-3 py-1.5 rounded-xl border border-[#4C1D95]/25 bg-white text-xs font-semibold text-[#4C1D95] hover:bg-[#4C1D95] hover:text-white inline-flex items-center gap-1"
                  >
                    <ImagePlus className="w-3.5 h-3.5" /> Add URL
                  </button>
                </div>

                {imageErrors[service.id] && (
                  <p className="text-xs text-[#DC2626] bg-[#DC2626]/8 px-3 py-1.5 rounded-lg">
                    {imageErrors[service.id]}
                  </p>
                )}

                {(() => {
                  const imgs = Array.from(
                    new Set([...(service.images ?? []), service.image].filter(Boolean))
                  );
                  if (imgs.length === 0) {
                    return (
                      <p className="text-xs text-[#64748B] py-3 text-center">
                        No images uploaded for this service yet.
                      </p>
                    );
                  }
                  return (
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                      {imgs.map((imgUrl, idx) => {
                        const isCover = imgUrl === service.image || idx === 0;
                        return (
                          <div
                            key={`${imgUrl}-${idx}`}
                            className={`rounded-xl overflow-hidden bg-white border ${
                              isCover ? 'border-[#F5B841] ring-1 ring-[#F5B841]' : 'border-[#1E1B4B]/10'
                            }`}
                          >
                            <div className="relative aspect-[16/10] bg-[#1E1B4B]/5">
                              <SmartImage
                                src={imgUrl}
                                alt={`${service.title} photo ${idx + 1}`}
                                className="w-full h-full object-cover"
                              />
                              {isCover && (
                                <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-[#1E1B4B]/90 text-[#F5B841] text-[10px] font-bold">
                                  Cover
                                </span>
                              )}
                            </div>
                            <div className="p-2 flex flex-wrap items-center justify-between gap-1 text-[11px]">
                              {!isCover && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void onReplaceServiceImage(service.id, {
                                      oldUrl: imgUrl,
                                      setAsCover: true,
                                    })
                                  }
                                  className="px-2 py-1 rounded-lg bg-[#FAF8F5] text-[#4C1D95] font-semibold hover:bg-[#4C1D95] hover:text-white transition-colors"
                                >
                                  Set Cover
                                </button>
                              )}
                              <label className="cursor-pointer px-2 py-1 rounded-lg bg-[#FAF8F5] text-[#1E1B4B] font-semibold hover:bg-[#1E1B4B] hover:text-white transition-colors inline-flex items-center gap-1">
                                <RefreshCw className="w-3 h-3" />
                                Replace
                                <input
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp"
                                  className="hidden"
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if (f) void handleReplaceImageFile(service.id, imgUrl, f);
                                    e.target.value = '';
                                  }}
                                />
                              </label>
                              <button
                                type="button"
                                onClick={() => void onDeleteServiceImage(service.id, imgUrl)}
                                aria-label="Delete service image"
                                className="p-1 rounded-lg text-[#DC2626] hover:bg-[#DC2626]/10"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>

              {service.id === 'travel' ? (
                    onOpenTravelTab && (
                      <button
                        type="button"
                        onClick={onOpenTravelTab}
                        className="btn-gold px-4 py-2 rounded-xl text-xs font-semibold"
                      >
                        Manage Travel Destinations →
                      </button>
                    )
                  ) : (
                    <button
                      type="button"
                      onClick={() => openAddPlan(service)}
                      className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#1E1B4B] text-[#F5B841] hover:bg-[#4C1D95] transition-colors inline-flex items-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      Add Plan
                    </button>
                  )}
                </div>
              </div>

              {/* Service Multi-Image Gallery Manager (Available for EVERY Service including Travel) */}
              <div className="rounded-2xl bg-[#FAF8F5] border border-[#1E1B4B]/8 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#4C1D95] inline-flex items-center gap-1.5">
                      <Images className="w-3.5 h-3.5" aria-hidden="true" />
                      Service Images Gallery ({(service.images?.length ? service.images : service.image ? [service.image] : []).length})
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      Upload, replace, set cover, or delete photos for {service.shortTitle} (JPG, PNG, WebP up to 5 MB).
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1E1B4B] text-[#F5B841] text-xs font-semibold hover:bg-[#4C1D95] transition-colors">
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      {uploadingServiceId === service.id ? 'Uploading...' : 'Upload Image'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        disabled={uploadingServiceId === service.id}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleUploadNewImage(service.id, f);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="url"
                    value={urlInputs[service.id] || ''}
                    onChange={(e) =>
                      setUrlInputs((prev) => ({ ...prev, [service.id]: e.target.value }))
                    }
                    placeholder="Or paste image URL (https://... or /uploads/...)"
                    className="flex-1 min-w-[200px] px-3 py-1.5 rounded-xl border border-[#1E1B4B]/15 bg-white text-xs text-[#1E1B4B]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const nextUrl = (urlInputs[service.id] || '').trim();
                      if (!nextUrl) return;
                      void onAddServiceImage(service.id, nextUrl, false);
                      setUrlInputs((prev) => ({ ...prev, [service.id]: '' }));
                    }}
                    className="px-3 py-1.5 rounded-xl border border-[#4C1D95]/25 bg-white text-xs font-semibold text-[#4C1D95] hover:bg-[#4C1D95] hover:text-white inline-flex items-center gap-1"
                  >
                    <ImagePlus className="w-3.5 h-3.5" /> Add URL
                  </button>
                </div>

                {imageErrors[service.id] && (
                  <p className="text-xs text-[#DC2626] bg-[#DC2626]/8 px-3 py-1.5 rounded-lg">
                    {imageErrors[service.id]}
                  </p>
                )}

                {(() => {
                  const imgs = Array.from(
                    new Set([...(service.images ?? []), service.image].filter(Boolean))
                  );
                  if (imgs.length === 0) {
                    return (
                      <p className="text-xs text-[#64748B] py-3 text-center">
                        No images uploaded for this service yet.
                      </p>
                    );
                  }
                  return (
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                      {imgs.map((imgUrl, idx) => {
                        const isCover = imgUrl === service.image || idx === 0;
                        return (
                          <div
                            key={`${imgUrl}-${idx}`}
                            className={`rounded-xl overflow-hidden bg-white border ${
                              isCover ? 'border-[#F5B841] ring-1 ring-[#F5B841]' : 'border-[#1E1B4B]/10'
                            }`}
                          >
                            <div className="relative aspect-[16/10] bg-[#1E1B4B]/5">
                              <SmartImage
                                src={imgUrl}
                                alt={`${service.title} photo ${idx + 1}`}
                                className="w-full h-full object-cover"
                              />
                              {isCover && (
                                <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-[#1E1B4B]/90 text-[#F5B841] text-[10px] font-bold">
                                  Cover
                                </span>
                              )}
                            </div>
                            <div className="p-2 flex flex-wrap items-center justify-between gap-1 text-[11px]">
                              {!isCover && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void onReplaceServiceImage(service.id, {
                                      oldUrl: imgUrl,
                                      setAsCover: true,
                                    })
                                  }
                                  className="px-2 py-1 rounded-lg bg-[#FAF8F5] text-[#4C1D95] font-semibold hover:bg-[#4C1D95] hover:text-white transition-colors"
                                >
                                  Set Cover
                                </button>
                              )}
                              <label className="cursor-pointer px-2 py-1 rounded-lg bg-[#FAF8F5] text-[#1E1B4B] font-semibold hover:bg-[#1E1B4B] hover:text-white transition-colors inline-flex items-center gap-1">
                                <RefreshCw className="w-3 h-3" />
                                Replace
                                <input
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp"
                                  className="hidden"
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if (f) void handleReplaceImageFile(service.id, imgUrl, f);
                                    e.target.value = '';
                                  }}
                                />
                              </label>
                              <button
                                type="button"
                                onClick={() => void onDeleteServiceImage(service.id, imgUrl)}
                                aria-label="Delete service image"
                                className="p-1 rounded-lg text-[#DC2626] hover:bg-[#DC2626]/10"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>

              {service.id === 'travel' ? (
                <p className="text-xs text-[#64748B] py-4 px-4 bg-[#FAF8F5] rounded-2xl">
                  Travel Packages are organized per destination (Economy, Standard, and Luxury tiers plus custom quotations) under the <strong>Travel Destinations</strong> tab.
                </p>
              ) : (
                <>
                  {service.disclaimer && (
                    <div className="rounded-2xl bg-[#FFFBEB] border border-[#D97706]/25 px-4 py-3 text-xs text-[#92400E] flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706]" />
                      <span>{service.disclaimer}</span>
                    </div>
                  )}

                  {service.plans.length === 0 ? (
                    <p className="text-xs text-[#64748B] py-4 text-center bg-[#FAF8F5] rounded-2xl">
                      No plans configured for {service.title}. Click “Add Plan” to create one.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {service.plans.map((plan) => (
                        <div
                          key={plan.id}
                          className={`rounded-2xl p-5 border flex flex-col justify-between gap-4 ${
                            plan.isPopular
                              ? 'border-[#F5B841] bg-[#FAF8F5]'
                              : 'border-[#1E1B4B]/10 bg-white'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="font-serif text-lg font-bold text-[#1E1B4B]">
                                {plan.name}
                              </h3>
                              {plan.isPopular && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1E1B4B] bg-[#F5B841] px-2.5 py-0.5 rounded-full">
                                  <Star className="w-3 h-3 fill-current" aria-hidden="true" />
                                  Most Popular
                                </span>
                              )}
                            </div>
                            <p className="font-serif text-2xl font-bold text-[#4C1D95] mt-2 tabular-nums">
                              {formatINR(plan.price)}
                            </p>
                            <p className="text-xs text-[#64748B] mt-0.5">
                              {plan.subtitle || plan.unitLabel}
                            </p>
                            <p className="text-xs text-[#1E293B] mt-3 leading-relaxed">
                              {plan.description}
                            </p>
                            {plan.features.length > 0 && (
                              <ul className="mt-3 pt-3 border-t border-[#1E1B4B]/8 space-y-1.5">
                                {plan.features.map((feat) => (
                                  <li
                                    key={feat}
                                    className="text-[11px] text-[#475569] flex items-start gap-1.5"
                                  >
                                    <Check className="w-3.5 h-3.5 text-[#16A34A] shrink-0 mt-0.5" />
                                    <span>{feat}</span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEditor(service.id, plan)}
                              className="flex-1 py-2.5 px-3 rounded-xl text-xs font-semibold text-[#1E1B4B] border border-[#1E1B4B]/15 hover:bg-[#1E1B4B] hover:text-white transition-colors inline-flex items-center justify-center gap-1.5"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                              Edit Plan &amp; Inclusions
                            </button>
                            {service.plans.length > 1 && (
                              <button
                                type="button"
                                onClick={() => onDeletePlan(service.id, plan.id)}
                                aria-label={`Delete ${plan.name} plan`}
                                className="py-2.5 px-3 rounded-xl text-xs font-semibold text-[#DC2626] bg-[#DC2626]/10 hover:bg-[#DC2626] hover:text-white transition-colors inline-flex items-center justify-center"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Additional Services Management Section */}
                  <div className="pt-4 border-t border-[#1E1B4B]/8 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-[#4C1D95]">
                          Additional Services &amp; Custom Options
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          Shown to customers during customization &amp; booking requests.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openAddAddon(service)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#4C1D95]/25 bg-[#FAF8F5] px-3 py-1.5 text-xs font-semibold text-[#4C1D95] hover:bg-[#4C1D95] hover:text-white transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Additional Service
                      </button>
                    </div>

                    {(service.additionalServices ?? []).length === 0 ? (
                      <p className="text-xs text-[#64748B] bg-[#FAF8F5] rounded-xl px-4 py-3">
                        No additional services configured yet.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {(service.additionalServices ?? []).map((addon) => (
                          <div
                            key={addon.id}
                            className={`rounded-2xl border p-3.5 flex items-start justify-between gap-2 ${
                              addon.available === false
                                ? 'bg-gray-50 border-gray-200 opacity-70'
                                : 'bg-[#FAF8F5] border-[#1E1B4B]/10'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#1E1B4B] truncate">
                                {addon.name}
                              </p>
                              <p className="text-[11px] font-semibold text-[#4C1D95] mt-0.5">
                                {addon.requiresQuote || addon.price === null
                                  ? 'Custom Quote Required'
                                  : `${formatINR(addon.price)} (${addon.unitLabel || 'add-on'})`}
                              </p>
                              {addon.available === false && (
                                <span className="inline-block mt-1 text-[10px] font-semibold text-[#DC2626]">
                                  Temporarily Unavailable
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => openEditAddon(service, addon)}
                                aria-label={`Edit ${addon.name}`}
                                className="p-1.5 rounded-lg text-[#1E1B4B] hover:bg-white transition-colors"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteAddon(service.id, addon.id)}
                                aria-label={`Delete ${addon.name}`}
                                className="p-1.5 rounded-lg text-[#DC2626] hover:bg-white transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {serviceCustomizations.length === 0 ? (
            <div className="bg-white rounded-3xl p-12 text-center border border-[#1E1B4B]/10">
              <p className="font-serif text-2xl font-bold text-[#1E1B4B]">
                No Service Customization or Artist Quote Requests Yet
              </p>
              <p className="text-sm text-[#64748B] mt-2">
                When customers request bespoke wedding themes, playback singers, music directors, celebrity bookings, custom parties, or photography coverage, they appear here for quotation approval.
              </p>
            </div>
          ) : (
            serviceCustomizations.map((req) => (
              <div
                key={req.id}
                className="bg-white rounded-3xl p-6 luxury-shadow border border-[#1E1B4B]/10 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#4C1D95]">{req.id}</span>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                          req.status === 'approved'
                            ? 'bg-[#16A34A]/15 text-[#16A34A]'
                            : req.status === 'rejected'
                            ? 'bg-[#DC2626]/15 text-[#DC2626]'
                            : 'bg-[#D97706]/15 text-[#B45309]'
                        }`}
                      >
                        {req.status === 'approved' && <CheckCircle2 className="w-3 h-3" />}
                        {req.status === 'rejected' && <XCircle className="w-3 h-3" />}
                        {req.status === 'pending_quote' && <Clock className="w-3 h-3" />}
                        {req.status === 'pending_quote'
                          ? 'Awaiting Admin Quotation'
                          : req.status === 'approved'
                          ? 'Approved Quotation'
                          : 'Rejected'}
                      </span>
                    </div>
                    <h3 className="font-serif text-xl font-bold text-[#1E1B4B] mt-1">
                      {req.serviceTitle} · {req.planName}
                    </h3>
                    <p className="text-xs text-[#64748B] mt-1">
                      Client: <strong className="text-[#1E1B4B]">{req.customerName}</strong> ({req.customerEmail}
                      {req.customerPhone ? `, ${req.customerPhone}` : ''}) &bull; Date:{' '}
                      {formatDisplayDate(req.eventDate)} &bull; Location: {req.location} &bull; Guests:{' '}
                      {req.expectedGuests}
                    </p>
                  </div>

                  <div className="text-left sm:text-right shrink-0">
                    <p className="text-xs text-[#64748B]">Base + Fixed Add-ons</p>
                    <p className="font-serif text-lg font-bold text-[#1E1B4B] tabular-nums">
                      {formatINR(req.basePackagePrice + req.additionalChargesTotal)}
                    </p>
                    {req.quotedPrice && (
                      <p className="text-xs font-bold text-[#16A34A] mt-0.5 tabular-nums">
                        Quoted: {formatINR(req.quotedPrice)}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs bg-[#FAF8F5] rounded-2xl p-4">
                  <div>
                    <p className="font-semibold text-[#1E1B4B] mb-1">Selected Add-ons &amp; Specs</p>
                    {req.selectedAddons.length === 0 ? (
                      <p className="text-[#64748B]">None selected</p>
                    ) : (
                      <ul className="space-y-1 text-[#475569]">
                        {req.selectedAddons.map((a) => (
                          <li key={a.id}>
                            • {a.name} ({a.requiresQuote || a.price === null ? 'Custom Quote' : formatINR(a.price)})
                          </li>
                        ))}
                      </ul>
                    )}
                    {req.eventType && (
                      <p className="mt-1.5 text-[#1E1B4B]">
                        <strong>Event Type:</strong> {req.eventType}{' '}
                        {req.coverageDuration ? `(${req.coverageDuration})` : ''}
                      </p>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    {req.requestedArtistOrDirector && (
                      <p className="text-[#1E1B4B]">
                        <strong>Requested Singer / Band / Music Director:</strong>{' '}
                        {req.requestedArtistOrDirector}
                      </p>
                    )}
                    {req.customNotes && (
                      <p className="text-[#475569]">
                        <strong>Custom Request Notes:</strong> {req.customNotes}
                      </p>
                    )}
                    {req.adminNote && (
                      <p className="text-[#4C1D95] font-medium">
                        <strong>Admin Note:</strong> {req.adminNote}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-2 border-t border-[#1E1B4B]/8">
                  <input
                    type="number"
                    min={500}
                    placeholder="Quoted Total INR (optional)"
                    value={quoteAmounts[req.id] ?? (req.quotedPrice ? String(req.quotedPrice) : '')}
                    onChange={(e) =>
                      setQuoteAmounts((prev) => ({ ...prev, [req.id]: e.target.value }))
                    }
                    className="sm:w-52 px-3 py-2 rounded-xl border border-[#1E1B4B]/15 text-xs tabular-nums"
                  />
                  <input
                    type="text"
                    placeholder="Availability / contract note for customer..."
                    value={quoteNotes[req.id] ?? req.adminNote ?? ''}
                    onChange={(e) =>
                      setQuoteNotes((prev) => ({ ...prev, [req.id]: e.target.value }))
                    }
                    className="flex-1 px-3 py-2 rounded-xl border border-[#1E1B4B]/15 text-xs"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const rawAmt = quoteAmounts[req.id];
                        const parsed = rawAmt ? Number(rawAmt) : req.quotedPrice;
                        void onReviewCustomization(
                          req.id,
                          'approved',
                          parsed && Number.isFinite(parsed) ? parsed : undefined,
                          quoteNotes[req.id] ?? req.adminNote
                        );
                      }}
                      className="px-4 py-2 rounded-xl bg-[#16A34A] text-white text-xs font-semibold hover:bg-[#15803D]"
                    >
                      Approve Quote
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void onReviewCustomization(
                          req.id,
                          'rejected',
                          undefined,
                          quoteNotes[req.id] ?? req.adminNote
                        )
                      }
                      className="px-4 py-2 rounded-xl bg-[#DC2626]/10 text-[#DC2626] text-xs font-semibold hover:bg-[#DC2626] hover:text-white"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Edit / Add Plan Modal */}
      {(editing || addingForService) && (
        <div
          className="fixed inset-0 z-50 bg-[#1E1B4B]/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editing ? `Edit ${editing.plan.name} plan` : 'Add new plan'}
        >
          <form
            onSubmit={editing ? handleSave : handleCreate}
            className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-6 sm:p-7 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-2xl font-bold text-[#1E1B4B]">
                {editing
                  ? `Edit ${editing.plan.name} Plan`
                  : `Add Plan · ${addingForService?.shortTitle}`}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEditing(null);
                  setAddingForService(null);
                }}
                aria-label="Close plan modal"
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#FAF8F5]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="plan-name" className="block text-xs font-medium text-[#1E1B4B] mb-1">
                  Plan Name *
                </label>
                <input
                  id="plan-name"
                  required
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="e.g. Premium"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B]"
                />
              </div>
              <div>
                <label
                  htmlFor="plan-subtitle"
                  className="block text-xs font-medium text-[#1E1B4B] mb-1"
                >
                  Subtitle
                </label>
                <input
                  id="plan-subtitle"
                  type="text"
                  value={subtitleInput}
                  onChange={(e) => setSubtitleInput(e.target.value)}
                  placeholder="e.g. Signature Celebration"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="edit-plan-price"
                className="block text-sm font-medium text-[#1E1B4B] mb-1.5"
              >
                Package Price (INR)
              </label>
              <input
                id="edit-plan-price"
                type="number"
                min={500}
                value={priceInput}
                onChange={(e) => setPriceInput(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
              />
            </div>

            <div>
              <label
                htmlFor="edit-plan-desc"
                className="block text-sm font-medium text-[#1E1B4B] mb-1.5"
              >
                Plan Description
              </label>
              <textarea
                id="edit-plan-desc"
                rows={3}
                value={descInput}
                onChange={(e) => setDescInput(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B] focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
              />
            </div>

            {/* Package Inclusions Editor */}
            <div className="space-y-2">
              <label className="block text-sm font-medium text-[#1E1B4B]">
                Package Inclusions ({featuresList.length})
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newFeatureInput}
                  onChange={(e) => setNewFeatureInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddFeatureItem();
                    }
                  }}
                  placeholder="Add inclusion item and click +"
                  className="flex-1 px-3 py-2 rounded-xl border border-[#1E1B4B]/15 text-xs text-[#1E1B4B]"
                />
                <button
                  type="button"
                  onClick={handleAddFeatureItem}
                  className="px-3 py-2 rounded-xl bg-[#4C1D95] text-white text-xs font-semibold hover:bg-[#3B0764]"
                >
                  + Add
                </button>
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {featuresList.map((feat, idx) => (
                  <div
                    key={`${idx}-${feat.slice(0, 12)}`}
                    className="flex items-center gap-2 bg-[#FAF8F5] rounded-xl px-3 py-1.5 border border-[#1E1B4B]/10"
                  >
                    <input
                      type="text"
                      value={feat}
                      onChange={(e) =>
                        setFeaturesList((prev) =>
                          prev.map((item, i) => (i === idx ? e.target.value : item))
                        )
                      }
                      className="flex-1 bg-transparent text-xs text-[#1E1B4B] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setFeaturesList((prev) => prev.filter((_, i) => i !== idx))
                      }
                      aria-label={`Remove inclusion ${feat}`}
                      className="text-[#DC2626] hover:bg-white rounded-md p-1"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-sm text-[#1E1B4B] cursor-pointer">
              <input
                type="checkbox"
                checked={popularInput}
                onChange={(e) => setPopularInput(e.target.checked)}
                className="w-4 h-4 accent-[#4C1D95]"
              />
              Highlight as “Most Popular” plan
            </label>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setEditing(null);
                  setAddingForService(null);
                }}
                className="px-4 py-2.5 rounded-xl text-sm font-medium text-[#64748B] hover:bg-[#FAF8F5]"
              >
                Cancel
              </button>
              <button type="submit" className="btn-gold px-6 py-2.5 rounded-xl text-sm font-semibold">
                {editing ? 'Save Changes' : 'Create Plan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Additional Service Modal */}
      {addonModal && (
        <div
          className="fixed inset-0 z-50 bg-[#1E1B4B]/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Additional Service Modal"
        >
          <form
            onSubmit={handleSaveAddon}
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-xl font-bold text-[#1E1B4B]">
                {addonModal.mode === 'add' ? 'Add Additional Service' : 'Edit Additional Service'} ·{' '}
                {addonModal.serviceTitle}
              </h3>
              <button
                type="button"
                onClick={() => setAddonModal(null)}
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#FAF8F5]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E1B4B] mb-1">
                Additional Service Name *
              </label>
              <input
                type="text"
                required
                value={addonName}
                onChange={(e) => setAddonName(e.target.value)}
                placeholder="e.g. Drone Coverage / Live DJ / Floral Arch"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E1B4B] mb-1">Description</label>
              <input
                type="text"
                value={addonDesc}
                onChange={(e) => setAddonDesc(e.target.value)}
                placeholder="Short customer note"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B]"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-[#1E1B4B] cursor-pointer">
              <input
                type="checkbox"
                checked={addonQuoteOnly}
                onChange={(e) => setAddonQuoteOnly(e.target.checked)}
                className="w-4 h-4 accent-[#4C1D95]"
              />
              Requires Custom Admin Quotation (no fixed add-on rate)
            </label>

            {!addonQuoteOnly && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#1E1B4B] mb-1">Price (INR)</label>
                  <input
                    type="number"
                    min={500}
                    value={addonPrice}
                    onChange={(e) => setAddonPrice(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#1E1B4B]/15 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1E1B4B] mb-1">Unit Label</label>
                  <input
                    type="text"
                    value={addonUnit}
                    onChange={(e) => setAddonUnit(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-[#1E1B4B]/15 text-sm"
                  />
                </div>
              </div>
            )}

            <label className="flex items-center gap-2 text-xs text-[#1E1B4B] cursor-pointer">
              <input
                type="checkbox"
                checked={addonAvailable}
                onChange={(e) => setAddonAvailable(e.target.checked)}
                className="w-4 h-4 accent-[#4C1D95]"
              />
              Currently Available for Customer Selection
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddonModal(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#64748B]"
              >
                Cancel
              </button>
              <button type="submit" className="btn-gold px-5 py-2 rounded-xl text-xs font-semibold">
                Save Add-on
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Availability & Disclaimer Modal */}
      {availModal && (
        <div
          className="fixed inset-0 z-50 bg-[#1E1B4B]/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Manage availability for ${availModal.title}`}
        >
          <form
            onSubmit={handleSaveAvailability}
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-xl font-bold text-[#1E1B4B]">
                Team &amp; Artist Availability · {availModal.shortTitle}
              </h3>
              <button
                type="button"
                onClick={() => setAvailModal(null)}
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#FAF8F5]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E1B4B] mb-1">
                Availability Badge Status
              </label>
              <input
                type="text"
                value={availStatus}
                onChange={(e) => setAvailStatus(e.target.value)}
                placeholder="e.g. Teams Available / Artists Booking Open"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E1B4B] mb-1">
                Availability / Scheduling Note
              </label>
              <textarea
                rows={2}
                value={availNote}
                onChange={(e) => setAvailNote(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#1E1B4B] mb-1">
                Contract / Fee Disclaimer (shown on storefront)
              </label>
              <textarea
                rows={3}
                value={availDisclaimer}
                onChange={(e) => setAvailDisclaimer(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAvailModal(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#64748B]"
              >
                Cancel
              </button>
              <button type="submit" className="btn-gold px-5 py-2 rounded-xl text-xs font-semibold">
                Save Availability
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Service Details Editor Modal */}
      {detailsModal && (
        <div
          className="fixed inset-0 z-50 bg-[#1E1B4B]/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Edit ${detailsModal.title} details`}
        >
          <form
            onSubmit={handleSaveDetailsModal}
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-xl font-bold text-[#1E1B4B]">
                Edit {detailsModal.shortTitle} Details
              </h3>
              <button
                type="button"
                onClick={() => setDetailsModal(null)}
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#FAF8F5]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E1B4B] mb-1">Service Title</label>
              <input
                type="text"
                required
                value={detailsTitle}
                onChange={(e) => setDetailsTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E1B4B] mb-1">Tagline</label>
              <input
                type="text"
                value={detailsTagline}
                onChange={(e) => setDetailsTagline(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#1E1B4B] mb-1">Description</label>
              <textarea
                rows={3}
                value={detailsDesc}
                onChange={(e) => setDetailsDesc(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDetailsModal(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-[#64748B]"
              >
                Cancel
              </button>
              <button type="submit" className="btn-gold px-5 py-2 rounded-xl text-xs font-semibold">
                Save Details
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
