import { useState } from 'react';
import { ExternalLink, MessageCircle, Send, X } from 'lucide-react';
import { OFFICE_CONTACT } from '../utils/contactInfo';

interface FloatingWhatsAppProps {
  onSendQuickMessage: (msg: string) => void;
  phone?: string;
}

function buildWhatsAppUrl(phoneRaw: string, message?: string): string {
  const digits = phoneRaw.replace(/\D/g, '');
  const normalized = digits.length === 10 ? `91${digits}` : digits || `91${OFFICE_CONTACT.phoneRaw}`;
  const base = `https://wa.me/${normalized}`;
  return message?.trim() ? `${base}?text=${encodeURIComponent(message.trim())}` : base;
}

export function FloatingWhatsApp({
  onSendQuickMessage,
  phone = OFFICE_CONTACT.phoneDisplay,
}: FloatingWhatsAppProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');

  const directChatUrl = buildWhatsAppUrl(
    phone,
    'Hello MM EventNest, I would like assistance with concert tickets or event bookings.'
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    if (typeof window !== 'undefined') {
      window.open(buildWhatsAppUrl(phone, clean), '_blank', 'noopener,noreferrer');
    }
    onSendQuickMessage(clean);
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
              <p className="text-xs text-white/85">Direct support · {phone}</p>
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
              Hello! Need help booking concert tickets, wedding decor, travel packages, or party planning? Chat directly with MM EventNest on WhatsApp ({phone}).
            </div>
            <a
              href={directChatUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#16A34A] text-white py-2.5 px-4 text-xs font-semibold hover:bg-[#15803D] transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              Chat Directly on WhatsApp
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
                placeholder="Or type your message to send..."
                className="flex-1 px-3 py-2 text-xs bg-white rounded-xl border border-[#1E1B4B]/15 text-[#1E293B] focus:outline-none focus:ring-2 focus:ring-[#16A34A]"
              />
              <button
                type="submit"
                aria-label="Send WhatsApp inquiry"
                className="p-2.5 rounded-xl bg-[#1E1B4B] text-[#F5B841] hover:bg-[#312E81] transition-colors shrink-0"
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
