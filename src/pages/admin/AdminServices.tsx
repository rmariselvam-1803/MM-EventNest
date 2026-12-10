import { useState } from 'react';
import { Pencil, Star, X } from 'lucide-react';
import type { ServiceId, ServiceItem, ServicePlan } from '../../types';
import { formatINR } from '../../utils/format';

interface AdminServicesProps {
  services: ServiceItem[];
  onUpdatePlan: (serviceId: ServiceId, plan: ServicePlan) => void;
}

export function AdminServices({ services, onUpdatePlan }: AdminServicesProps) {
  const [editing, setEditing] = useState<{ serviceId: ServiceId; plan: ServicePlan } | null>(null);
  const [priceInput, setPriceInput] = useState('');
  const [descInput, setDescInput] = useState('');
  const [popularInput, setPopularInput] = useState(false);

  const openEditor = (serviceId: ServiceId, plan: ServicePlan) => {
    setEditing({ serviceId, plan });
    setPriceInput(String(plan.price));
    setDescInput(plan.description);
    setPopularInput(Boolean(plan.isPopular));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const numericPrice = Math.max(500, Math.round(Number(priceInput) || editing.plan.price));
    onUpdatePlan(editing.serviceId, {
      ...editing.plan,
      price: numericPrice,
      description: descInput.trim() || editing.plan.description,
      isPopular: popularInput,
    });
    setEditing(null);
  };

  return (
    <div className="space-y-6">
      {services.map((service) => (
        <div
          key={service.id}
          className="bg-white rounded-3xl p-6 luxury-shadow border border-[#1E1B4B]/8 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#1E1B4B]/8">
            <div>
              <p className="text-xs font-semibold text-[#4C1D95]">{service.category}</p>
              <h2 className="font-serif text-2xl font-bold text-[#1E1B4B]">{service.title}</h2>
            </div>
            <span className="text-xs text-[#64748B] tabular-nums">
              Starting at {formatINR(service.startingPrice)}
            </span>
          </div>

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

                <button
                  type="button"
                  onClick={() => openEditor(service.id, plan)}
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold text-[#1E1B4B] border border-[#1E1B4B]/15 hover:bg-[#1E1B4B] hover:text-white transition-colors inline-flex items-center justify-center gap-1.5"
                >
                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                  Edit Plan Details
                </button>
              </div>
            ))}
          </div>
        </div>
      ))}

      {editing && (
        <div
          className="fixed inset-0 z-50 bg-[#1E1B4B]/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Edit ${editing.plan.name} plan`}
        >
          <form
            onSubmit={handleSave}
            className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl space-y-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-2xl font-bold text-[#1E1B4B]">
                Edit {editing.plan.name} Plan
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label="Close plan editor"
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#FAF8F5]"
              >
                <X className="w-5 h-5" />
              </button>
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
                onClick={() => setEditing(null)}
                className="px-4 py-2.5 rounded-xl text-sm font-medium text-[#64748B] hover:bg-[#FAF8F5]"
              >
                Cancel
              </button>
              <button type="submit" className="btn-gold px-6 py-2.5 rounded-xl text-sm font-semibold">
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
