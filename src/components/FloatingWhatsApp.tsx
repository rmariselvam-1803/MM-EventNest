import { useState } from 'react';
import { MessageCircle, X, Send } from 'lucide-react';
import { OFFICE_CONTACT } from '../utils/contactInfo';

interface FloatingWhatsAppProps {
  onSendQuickMessage: (msg: string) => void;
}

export function FloatingWhatsApp({ onSendQuickMessage }: FloatingWhatsAppProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    onSendQuickMessage(draft.trim());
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
              Hello! Planning a wedding, trip, concert, or gala? Message our MM EventNest concierge directly on WhatsApp ({OFFICE_CONTACT.phoneDisplay}).
            </div>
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
