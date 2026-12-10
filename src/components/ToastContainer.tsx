import { CheckCircle2, AlertTriangle, XCircle, Info, X } from 'lucide-react';
import type { ToastMessage } from '../types';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  const styles = {
    success: {
      icon: CheckCircle2,
      ring: 'border-[#16A34A]/25 bg-white',
      iconColor: 'text-[#16A34A]',
    },
    warning: {
      icon: AlertTriangle,
      ring: 'border-[#F59E0B]/30 bg-white',
      iconColor: 'text-[#F59E0B]',
    },
    error: {
      icon: XCircle,
      ring: 'border-[#DC2626]/25 bg-white',
      iconColor: 'text-[#DC2626]',
    },
    info: {
      icon: Info,
      ring: 'border-[#4C1D95]/20 bg-white',
      iconColor: 'text-[#4C1D95]',
    },
  };

  return (
    <div
      className="fixed bottom-5 left-4 sm:left-6 z-50 flex flex-col gap-2.5 w-[calc(100vw-6rem)] max-w-xs pointer-events-none"
      role="region"
      aria-label="Notifications"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const cfg = styles[toast.type];
        const Icon = cfg.icon;
        return (
          <div
            key={toast.id}
            className={`pointer-events-auto rounded-2xl border ${cfg.ring} px-3.5 py-3 luxury-shadow flex items-start gap-2.5`}
          >
            <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${cfg.iconColor}`} aria-hidden="true" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-[#1E1B4B] leading-snug">{toast.title}</p>
              {toast.description && (
                <p className="text-[11px] text-[#64748B] mt-0.5 leading-relaxed">
                  {toast.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label={`Dismiss ${toast.title}`}
              className="p-1 rounded-lg text-[#64748B] hover:text-[#1E1B4B] hover:bg-[#FAF8F5] transition-colors shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
