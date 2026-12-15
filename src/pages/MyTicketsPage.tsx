import { useState } from 'react';
import { Calendar, Clock, Copy, Download, Lock, MapPin, Ticket, CheckCircle2, AlertCircle, X } from 'lucide-react';
import type { RoutePage, TicketOrder, UserAccount } from '../types';
import { formatDisplayDate, formatINR } from '../utils/format';
import { QRCodeGraphic, downloadQRCodePng } from '../components/QRCodeGraphic';
import { SmartImage } from '../components/SmartImage';
import { VenueMapModal } from '../components/VenueMapModal';

interface MyTicketsPageProps {
  tickets: TicketOrder[];
  currentUser?: UserAccount | null;
  onNavigate: (page: RoutePage) => void;
  onCopyCode: (code: string) => void;
}

export function MyTicketsPage({ tickets, currentUser = null, onNavigate, onCopyCode }: MyTicketsPageProps) {
  const [inspectTicket, setInspectTicket] = useState<TicketOrder | null>(null);
  const [mapTicket, setMapTicket] = useState<TicketOrder | null>(null);

  return (
    <div className="bg-[#FAF8F5] min-h-screen pb-20">
      <section className="hero-gradient text-white py-14">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-[#F5B841]">Digital Gate Passes</p>
            <h1 className="font-serif text-4xl font-bold mt-1">My Concert Tickets</h1>
            <p className="text-sm text-white/80 mt-2">
              Present the QR code at the venue gate for express check-in.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => onNavigate('concerts')}
              className="px-5 py-3 rounded-xl border border-white/25 text-white text-sm font-semibold hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              ← Upcoming Concerts
            </button>
            <button
              type="button"
              onClick={() => onNavigate('concerts')}
              className="btn-gold px-6 py-3 rounded-xl text-sm font-semibold whitespace-nowrap"
            >
              Book Another Concert
            </button>
          </div>
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 space-y-6">
        {!currentUser ? (
          <div className="bg-white rounded-3xl p-12 text-center luxury-shadow border border-[#1E1B4B]/8 space-y-4">
            <Lock className="w-10 h-10 text-[#4C1D95]/60 mx-auto" aria-hidden="true" />
            <h2 className="font-serif text-2xl font-bold text-[#1E1B4B]">
              Sign In to View Your Concert Tickets
            </h2>
            <p className="text-sm text-[#64748B] max-w-md mx-auto">
              Your digital QR passes are protected and linked exclusively to your MM EventNest account.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('auth')}
                className="btn-gold px-7 py-3 rounded-xl text-sm font-semibold"
              >
                Sign In / Create Account
              </button>
              <button
                type="button"
                onClick={() => onNavigate('concerts')}
                className="px-6 py-3 rounded-xl border border-[#1E1B4B]/15 text-sm font-semibold text-[#1E1B4B] hover:bg-[#FAF8F5]"
              >
                Browse Concerts
              </button>
            </div>
          </div>
        ) : tickets.length === 0 ? (
          <div className="bg-white rounded-3xl p-12 text-center luxury-shadow border border-[#1E1B4B]/8 space-y-4">
            <Ticket className="w-10 h-10 text-[#4C1D95]/40 mx-auto" aria-hidden="true" />
            <h2 className="font-serif text-2xl font-bold text-[#1E1B4B]">No Concert Tickets Yet</h2>
            <p className="text-sm text-[#64748B] max-w-md mx-auto">
              Reserve your VIP, Gold, or Regular seats on our live arena map to receive instant QR
              passes.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('concerts')}
              className="btn-gold px-7 py-3 rounded-xl text-sm font-semibold"
            >
              Explore Concerts
            </button>
          </div>
        ) : (
          tickets.map((ticket) => (
            <article
              key={ticket.id}
              className="bg-white rounded-3xl overflow-hidden luxury-shadow border border-[#1E1B4B]/10 grid grid-cols-1 lg:grid-cols-12"
            >
              {/* Left Thumbnail */}
              <div className="lg:col-span-3 relative min-h-[190px]">
                <SmartImage
                  src={ticket.image}
                  alt={ticket.concertTitle}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#1E1B4B]/80 via-transparent to-transparent" />
                <div className="absolute bottom-3 left-4 right-4 text-white">
                  <p className="text-xs font-semibold text-[#F5B841] uppercase tracking-wider">
                    {ticket.zones.map((z) => z.toUpperCase()).join(' / ')} Pass
                  </p>
                  <p className="text-xs text-white/80 tabular-nums mt-0.5">
                    Paid {formatINR(ticket.totalPaid)} ({ticket.paymentMethod.toUpperCase()})
                  </p>
                </div>
              </div>

              {/* Center Details */}
              <div className="lg:col-span-6 p-6 sm:p-7 flex flex-col justify-between gap-4 border-b lg:border-b-0 lg:border-r border-dashed border-[#1E1B4B]/18">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#4C1D95]">{ticket.artist}</span>
                    {ticket.scanned ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#DC2626] bg-[#DC2626]/10 px-3 py-1 rounded-full">
                        <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        Already Used {ticket.scannedAt ? `· ${ticket.scannedAt}` : ''}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16A34A] bg-[#16A34A]/10 px-3 py-1 rounded-full">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Valid for Entry
                      </span>
                    )}
                  </div>

                  <h2 className="font-serif text-2xl font-bold text-[#1E1B4B] mt-1.5">
                    {ticket.concertTitle}
                  </h2>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-[#64748B] mt-4">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-[#4C1D95]" aria-hidden="true" />
                      {formatDisplayDate(ticket.concertDate)}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-[#4C1D95]" aria-hidden="true" />
                      {ticket.concertTime}
                    </span>
                    <span className="inline-flex flex-wrap items-center gap-2 sm:col-span-2">
                      <MapPin className="w-4 h-4 text-[#4C1D95] shrink-0" aria-hidden="true" />
                      <span>
                        {ticket.venue}, {ticket.city}
                      </span>
                      <button
                        type="button"
                        onClick={() => setMapTicket(ticket)}
                        className="text-[11px] font-semibold text-[#4C1D95] underline hover:text-[#1E1B4B]"
                      >
                        View Map
                      </button>
                    </span>
                  </div>
                </div>

                <div className="pt-4 border-t border-[#1E1B4B]/8 flex flex-wrap items-center justify-between gap-4 text-sm">
                  <div>
                    <p className="text-xs text-[#64748B]">Attendee</p>
                    <p className="font-semibold text-[#1E1B4B]">{ticket.holderName}</p>
                  </div>
                  <div>
                    <p className="text-xs text-[#64748B]">Reserved Seats</p>
                    <p className="font-bold text-[#4C1D95]">{ticket.seatIds.join(', ')}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setInspectTicket(ticket)}
                    className="text-xs font-semibold text-[#1E1B4B] underline hover:text-[#4C1D95]"
                  >
                    Expand Gate Pass
                  </button>
                </div>
              </div>

              {/* Right QR Stub */}
              <div className="lg:col-span-3 p-6 bg-[#FAF8F5] flex flex-col items-center justify-center gap-3 text-center">
                <QRCodeGraphic value={ticket.ticketCode} size={118} className="shadow-sm border border-[#1E1B4B]/10" />
                <div>
                  <p className="text-[11px] text-[#64748B]">Ticket Code</p>
                  <p className="font-mono text-sm font-bold text-[#1E1B4B] tracking-wider">
                    {ticket.ticketCode}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onCopyCode(ticket.ticketCode)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4C1D95] hover:text-[#1E1B4B]"
                  >
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    Copy
                  </button>
                  <button
                    type="button"
                    onClick={() => void downloadQRCodePng(ticket.ticketCode, `${ticket.ticketCode}.png`)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E1B4B] hover:text-[#4C1D95]"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    Save QR
                  </button>
                </div>
              </div>
            </article>
          ))
        )}
      </section>

      {/* Full Pass Modal */}
      {inspectTicket && (
        <div
          className="fixed inset-0 z-50 bg-[#1E1B4B]/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Gate pass ${inspectTicket.ticketCode}`}
        >
          <div className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl">
            <div className="hero-gradient p-6 text-white flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-[#F5B841]">MM EventNest Gate Pass</p>
                <h3 className="font-serif text-2xl font-bold mt-1">{inspectTicket.concertTitle}</h3>
                <p className="text-xs text-white/80 mt-1">
                  {formatDisplayDate(inspectTicket.concertDate)} · {inspectTicket.concertTime}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectTicket(null)}
                aria-label="Close pass modal"
                className="p-1.5 rounded-lg hover:bg-white/15"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 flex flex-col items-center text-center space-y-4">
              <QRCodeGraphic value={inspectTicket.ticketCode} size={184} className="border border-[#1E1B4B]/12" />
              <p className="font-mono text-lg font-bold text-[#1E1B4B] tracking-widest">
                {inspectTicket.ticketCode}
              </p>
              <div className="w-full rounded-2xl bg-[#FAF8F5] p-4 text-left text-xs space-y-2">
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Holder</span>
                  <span className="font-semibold text-[#1E1B4B]">{inspectTicket.holderName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Seats</span>
                  <span className="font-semibold text-[#4C1D95]">
                    {inspectTicket.seatIds.join(', ')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#64748B]">Venue</span>
                  <span className="font-medium text-[#1E1B4B]">{inspectTicket.venue}</span>
                </div>
              </div>
              <div className="w-full flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    void downloadQRCodePng(inspectTicket.ticketCode, `${inspectTicket.ticketCode}.png`)
                  }
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#1E1B4B]/15 bg-[#FAF8F5] py-3 text-xs font-semibold text-[#1E1B4B] hover:border-[#4C1D95]"
                >
                  <Download className="w-4 h-4" />
                  Download PNG
                </button>
                <button
                  type="button"
                  onClick={() => setInspectTicket(null)}
                  className="flex-1 btn-gold py-3 rounded-xl text-xs font-semibold"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <VenueMapModal
        isOpen={Boolean(mapTicket)}
        title={mapTicket?.venue || 'Concert Venue'}
        subtitle={mapTicket ? `${mapTicket.concertTitle} • ${mapTicket.city}` : undefined}
        query={mapTicket ? `${mapTicket.venue}, ${mapTicket.city}` : ''}
        onClose={() => setMapTicket(null)}
      />
    </div>
  );
}
