import { CheckCircle2, Mail, MessageSquare, Phone, RotateCcw, Trash2 } from 'lucide-react';
import type { ContactInquiry } from '../../types';
import { formatDisplayDate } from '../../utils/format';

interface AdminInquiriesProps {
  inquiries: ContactInquiry[];
  onUpdateStatus: (id: string, status: 'new' | 'resolved') => void;
  onDeleteInquiry: (id: string) => void;
}

export function AdminInquiries({
  inquiries,
  onUpdateStatus,
  onDeleteInquiry,
}: AdminInquiriesProps) {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif text-2xl font-bold text-[#1E1B4B]">
          Contact Inquiries
        </h2>
        <p className="text-xs text-[#64748B] mt-0.5">
          Messages submitted through the website Contact page appear here in real time.
        </p>
      </div>

      {inquiries.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center luxury-shadow border border-[#1E1B4B]/8 space-y-3">
          <MessageSquare className="w-10 h-10 text-[#4C1D95]/40 mx-auto" aria-hidden="true" />
          <h3 className="font-serif text-2xl font-bold text-[#1E1B4B]">No Contact Inquiries Yet</h3>
          <p className="text-sm text-[#64748B] max-w-md mx-auto">
            Inquiries sent via the public Contact form will appear here for follow-up.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {inquiries.map((inq) => (
            <article
              key={inq.id}
              className="bg-white rounded-3xl p-6 luxury-shadow border border-[#1E1B4B]/8 space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs text-[#64748B]">{inq.id}</span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${
                        inq.status === 'resolved'
                          ? 'bg-[#16A34A]/12 text-[#16A34A]'
                          : 'bg-[#F59E0B]/15 text-[#B45309]'
                      }`}
                    >
                      {inq.status}
                    </span>
                  </div>
                  <h3 className="font-serif text-xl font-bold text-[#1E1B4B] mt-1">
                    {inq.name} · <span className="text-[#4C1D95] font-normal">{inq.topic}</span>
                  </h3>
                  <p className="text-xs text-[#64748B] mt-1">
                    Received {formatDisplayDate(inq.createdAt)}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {inq.status === 'new' ? (
                    <button
                      type="button"
                      onClick={() => onUpdateStatus(inq.id, 'resolved')}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#16A34A] text-white hover:bg-[#15803D] inline-flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Mark Resolved
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onUpdateStatus(inq.id, 'new')}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#FAF8F5] text-[#1E1B4B] border border-[#1E1B4B]/15 hover:bg-[#1E1B4B] hover:text-white inline-flex items-center gap-1"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      Reopen
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDeleteInquiry(inq.id)}
                    aria-label={`Delete inquiry ${inq.id}`}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[#DC2626]/10 text-[#DC2626] hover:bg-[#DC2626] hover:text-white inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Delete
                  </button>
                </div>
              </div>

              <p className="text-sm text-[#1E293B] bg-[#FAF8F5] rounded-2xl p-4 leading-relaxed">
                {inq.message}
              </p>

              <div className="flex flex-wrap gap-5 text-xs text-[#64748B]">
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-[#4C1D95]" aria-hidden="true" />
                  {inq.email}
                </span>
                {inq.phone && (
                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                    <Phone className="w-3.5 h-3.5 text-[#4C1D95]" aria-hidden="true" />
                    {inq.phone}
                  </span>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
