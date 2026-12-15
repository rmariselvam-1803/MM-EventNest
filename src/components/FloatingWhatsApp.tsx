import { useState } from 'react';
import { MessageCircle, X, Send, ExternalLink } from 'lucide-react';
import { OFFICE_CONTACT } from '../utils/contactInfo';

interface FloatingWhatsAppProps {
  onSendQuickMessage: (msg: string) => void;
  phoneNumber?: string;
}

export function buildWhatsAppUrl(phoneNumber?: string, message?: string): string {
  const digitsOnly = (phoneNumber || OFFICE_CONTACT.phoneDisplay).replace(/\D/g, '');
  const normalized =
    digitsOnly.length === 10
      ? `91${digitsOnly}`
      : digitsOnly.startsWith('0') && digitsOnly.length === 11
      ? `91${digitsOnly.slice(1)}`
      : digitsOnly || '918270365531';
  const text = encodeURIComponent(
    message?.trim() || 'Hello MM EventNest! I would like to inquire about event planning or concert tickets.'
  );
  return `https://wa.me/${normalized}?text=${text}`;
}

export function FloatingWhatsApp({ onSendQuickMessage, phoneNumber }: FloatingWhatsAppProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const displayPhone = phoneNumber?.trim() || OFFICE_CONTACT.phoneDisplay;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    const message = draft.trim();
    window.open(buildWhatsAppUrl(displayPhone, message), '_blank', 'noopener,noreferrer');
    onSendQuickMessage(message);
    setDraft('');
    setOpen(false);
  };

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3">
      {open && (
        <div className="w-80 rounded-2xl bg-white border border-[#1E1B4B]/10 luxury-shadow overflow-hidden">
          <div className="bg-[#16A34A] text-white px-4 py-3.5 flex items-center justify-between">
            <div>
              <p className="font-semibold text-sm">WhatsApp Event Concierge</p>
              <p className="text-xs text-white/85">Typically replies within 5 minutes</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close WhatsApp chat"
              className="p-1.5 rounded-lg hover:bg-white/15 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-4 bg-[#FAF8F5] space-y-3">
            <div className="rounded-2xl bg-white p-3 text-xs text-[#1E293B] border border-[#1E1B4B]/8 leading-relaxed">
              Hello! Planning a wedding, trip, concert, or gala? Chat with our MM EventNest concierge directly on WhatsApp ({displayPhone}).
            </div>
            <a
              href={buildWhatsAppUrl(displayPhone)}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-2.5 px-3.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              Open WhatsApp Chat
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <label htmlFor="wa-concierge-input" className="sr-only">
                Write a WhatsApp message
              </label>
              <input
                id="wa-concierge-input"
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Ask about dates or packages..."
                className="flex-1 px-3 py-2 text-xs bg-white rounded-xl border border-[#1E1B4B]/15 text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#16A34A]"
              />
              <button
                type="submit"
                aria-label="Send WhatsApp inquiry"
                className="p-2.5 rounded-xl bg-[#16A34A] text-white hover:bg-[#15803D] transition-colors shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label="Chat with MM EventNest on WhatsApp"
        className="h-12 px-4 rounded-full bg-[#16A34A] hover:bg-[#15803D] text-white font-medium text-sm shadow-lg hover:shadow-xl transition-all inline-flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B841]"
      >
        <MessageCircle className="w-5 h-5" aria-hidden="true" />
        <span className="hidden sm:inline whitespace-nowrap">WhatsApp</span>
      </button>
    </div>
  );
}
