import { useState } from 'react';
import { Pencil, Plus, Star, Trash2, X } from 'lucide-react';
import type { ServiceId, ServiceItem, ServicePlan } from '../../types';
import { formatINR } from '../../utils/format';

interface AdminServicesProps {
  services: ServiceItem[];
  onOpenTravelTab?: () => void;
  onAddPlan: (
    serviceId: ServiceId,
    plan: {
      name: string;
      subtitle?: string;
      price: number;
      description: string;
      isPopular?: boolean;
    }
  ) => void;
  onUpdatePlan: (serviceId: ServiceId, plan: ServicePlan) => void;
  onDeletePlan: (serviceId: ServiceId, planId: string) => void;
}

export function AdminServices({
  services,
  onOpenTravelTab,
  onAddPlan,
  onUpdatePlan,
  onDeletePlan,
}: AdminServicesProps) {
  const [editing, setEditing] = useState<{ serviceId: ServiceId; plan: ServicePlan } | null>(null);
  const [addingForService, setAddingForService] = useState<ServiceItem | null>(null);

  const [nameInput, setNameInput] = useState('');
  const [subtitleInput, setSubtitleInput] = useState('');
  const [priceInput, setPriceInput] = useState('');
  const [descInput, setDescInput] = useState('');
  const [popularInput, setPopularInput] = useState(false);

  const openEditor = (serviceId: ServiceId, plan: ServicePlan) => {
    setAddingForService(null);
    setEditing({ serviceId, plan });
    setNameInput(plan.name);
    setSubtitleInput(plan.subtitle || '');
    setPriceInput(String(plan.price));
    setDescInput(plan.description);
    setPopularInput(Boolean(plan.isPopular));
  };

  const openAddPlan = (service: ServiceItem) => {
    setEditing(null);
    setAddingForService(service);
    setNameInput('');
    setSubtitleInput('');
    setPriceInput(String(service.startingPrice || 10000));
    setDescInput('');
    setPopularInput(false);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const numericPrice = Math.max(500, Math.round(Number(priceInput) || editing.plan.price));
    onUpdatePlan(editing.serviceId, {
      ...editing.plan,
      name: nameInput.trim() || editing.plan.name,
      subtitle: subtitleInput.trim() || undefined,
      price: numericPrice,
      description: descInput.trim() || editing.plan.description,
      isPopular: popularInput,
    });
    setEditing(null);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!addingForService || !nameInput.trim()) return;
    const numericPrice = Math.max(500, Math.round(Number(priceInput) || 5000));
    onAddPlan(addingForService.id, {
      name: nameInput.trim(),
      subtitle: subtitleInput.trim() || undefined,
      price: numericPrice,
      description: descInput.trim() || `${nameInput.trim()} curated package.`,
      isPopular: popularInput,
    });
    setAddingForService(null);
  };

  return (
    <div className="space-y-6">
      {services.map((service) => (
        <div
          key={service.id}
          className="bg-white rounded-3xl p-6 luxury-shadow border border-[#1E1B4B]/8 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#1E1B4B]/8">
            <div>
              <p className="text-xs font-semibold text-[#4C1D95]">{service.category}</p>
              <h2 className="font-serif text-2xl font-bold text-[#1E1B4B]">{service.title}</h2>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs text-[#64748B] tabular-nums">
                {service.id === 'travel'
                  ? `Starting at ${formatINR(service.startingPrice)} / person`
                  : service.plans.length > 0
                  ? `Starting at ${formatINR(service.startingPrice)}`
                  : 'No plans'}
              </span>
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

          {service.id === 'travel' ? (
            <p className="text-xs text-[#64748B] py-4 px-4 bg-[#FAF8F5] rounded-2xl">
              Travel Packages are organized per destination (Economy, Standard, and Luxury tiers plus custom quotations) under the <strong>Travel Destinations</strong> tab.
            </p>
          ) : service.plans.length === 0 ? (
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
                      <h3 className="font-serif text-lg font-bold text-[#1E1B4B]">{plan.name}</h3>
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
                    <p className="text-xs text-[#1E293B] mt-3 leading-relaxed">{plan.description}</p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEditor(service.id, plan)}
                      className="flex-1 py-2.5 px-3 rounded-xl text-xs font-semibold text-[#1E1B4B] border border-[#1E1B4B]/15 hover:bg-[#1E1B4B] hover:text-white transition-colors inline-flex items-center justify-center gap-1.5"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      Edit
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
        </div>
      ))}

      {(editing || addingForService) && (
        <div
          className="fixed inset-0 z-50 bg-[#1E1B4B]/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editing ? `Edit ${editing.plan.name} plan` : 'Add new plan'}
        >
          <form
            onSubmit={editing ? handleSave : handleCreate}
            className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-2xl font-bold text-[#1E1B4B]">
                {editing ? `Edit ${editing.plan.name} Plan` : `Add Plan · ${addingForService?.shortTitle}`}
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
                  placeholder="e.g. Platinum"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B]"
                />
              </div>
              <div>
                <label htmlFor="plan-subtitle" className="block text-xs font-medium text-[#1E1B4B] mb-1">
                  Subtitle
                </label>
                <input
                  id="plan-subtitle"
                  type="text"
                  value={subtitleInput}
                  onChange={(e) => setSubtitleInput(e.target.value)}
                  placeholder="e.g. Bespoke Edition"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#1E1B4B]/15 text-sm text-[#1E1B4B]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="edit-plan-price" className="block text-sm font-medium text-[#1E1B4B] mb-1.5">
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
              <label htmlFor="edit-plan-desc" className="block text-sm font-medium text-[#1E1B4B] mb-1.5">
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
    </div>
  );
}
