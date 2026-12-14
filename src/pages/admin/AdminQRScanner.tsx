import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  QrCode,
  ScanLine,
  XCircle,
} from 'lucide-react';
import type { ScanLogEntry, TicketOrder } from '../../types';
import type { ScanVerificationResult } from '../../utils/bookingLogic';

interface AdminQRScannerProps {
  tickets: TicketOrder[];
  scanLogs: ScanLogEntry[];
  onVerifyTicket: (code: string) => Promise<ScanVerificationResult> | ScanVerificationResult;
}

export function AdminQRScanner({
  tickets,
  scanLogs,
  onVerifyTicket,
}: AdminQRScannerProps) {
  const [codeInput, setCodeInput] = useState('');
  const [lastResult, setLastResult] = useState<ScanVerificationResult | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  const runScan = async (code: string) => {
    if (isVerifying) return;
    setIsVerifying(true);
    setCodeInput(code);
    try {
      const res = await onVerifyTicket(code);
      setLastResult(res);
    } finally {
      setIsVerifying(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runScan(codeInput);
  };

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Scanner Panel */}
        <div className="lg:col-span-6 bg-white rounded-3xl p-6 sm:p-8 luxury-shadow border border-[#1E1B4B]/8 space-y-6">
          <div>
            <h2 className="font-serif text-2xl font-bold text-[#1E1B4B]">
              Gate QR Ticket Scanner
            </h2>
            <p className="text-xs text-[#64748B] mt-1">
              Scan a guest QR pass or enter the ticket code to verify real-time admission.
            </p>
          </div>

          {/* Animated Luxury Scanner Viewfinder */}
          <div className="relative h-60 rounded-2xl hero-gradient overflow-hidden flex items-center justify-center border border-[#F5B841]/30">
            <div className="relative w-44 h-44 border-2 border-white/25 rounded-2xl flex items-center justify-center">
              {/* Corner brackets */}
              <span className="absolute -top-0.5 -left-0.5 w-6 h-6 border-t-4 border-l-4 border-[#F5B841] rounded-tl-lg" />
              <span className="absolute -top-0.5 -right-0.5 w-6 h-6 border-t-4 border-r-4 border-[#F5B841] rounded-tr-lg" />
              <span className="absolute -bottom-0.5 -left-0.5 w-6 h-6 border-b-4 border-l-4 border-[#F5B841] rounded-bl-lg" />
              <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 border-b-4 border-r-4 border-[#F5B841] rounded-br-lg" />

              <QrCode className="w-20 h-20 text-white/30" aria-hidden="true" />
            </div>
            <div className="absolute top-2 left-8 right-8 h-0.5 bg-[#F5B841] shadow-[0_0_12px_#F5B841] animate-scanline" />
            <span className="absolute bottom-3 text-xs text-white/80 font-medium">
              Align ticket QR code inside frame
            </span>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
            <label htmlFor="qr-code-input" className="sr-only">
              Enter Ticket Code
            </label>
            <input
              id="qr-code-input"
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="e.g. MMT-2026-8841"
              className="flex-1 px-4 py-3 rounded-xl border border-[#1E1B4B]/15 text-sm font-mono text-[#1E1B4B] uppercase focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
            />
            <button
              type="submit"
              disabled={isVerifying}
              className="btn-gold px-6 py-3 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-60"
            >
              <ScanLine className="w-4 h-4" aria-hidden="true" />
              {isVerifying ? 'Verifying…' : 'Scan & Verify'}
            </button>
          </form>

          {/* Quick-Test Live Passes */}
          <div className="pt-4 border-t border-[#1E1B4B]/8 space-y-2.5">
            <p className="text-xs font-semibold text-[#64748B]">
              Quick Simulate Gate Scan (Click any issued ticket):
            </p>
            <div className="flex flex-wrap gap-2">
              {tickets.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  disabled={isVerifying}
                  onClick={() => void runScan(t.ticketCode)}
                  className={`px-3 py-2 rounded-xl text-xs font-mono font-semibold border ${
                    t.scanned
                      ? 'bg-[#DC2626]/10 border-[#DC2626]/30 text-[#DC2626] hover:bg-[#DC2626]/18'
                      : 'bg-[#16A34A]/10 border-[#16A34A]/30 text-[#16A34A] hover:bg-[#16A34A]/18'
                  }`}
                >
                  {t.ticketCode} ({t.scanned ? 'Used' : 'Unused'})
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Live Verification Outcome Card */}
        <div className="lg:col-span-6 space-y-6">
          {!lastResult ? (
            <div className="bg-white rounded-3xl p-10 luxury-shadow border border-[#1E1B4B]/8 text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-[#FAF8F5] text-[#4C1D95] flex items-center justify-center mx-auto">
                <ScanLine className="w-7 h-7" aria-hidden="true" />
              </div>
              <h3 className="font-serif text-2xl font-bold text-[#1E1B4B]">
                Ready for Gate Verification
              </h3>
              <p className="text-sm text-[#64748B] max-w-sm mx-auto">
                Enter a ticket code or tap a quick-test ticket on the left to inspect “Entry
                Allowed” and “Already Used” gate outcomes.
              </p>
            </div>
          ) : lastResult.status === 'allowed' ? (
            <div
              className="rounded-3xl p-8 bg-[#16A34A] text-white shadow-xl space-y-4"
              role="status"
            >
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-10 h-10 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-white/85">
                    Gate Verification Passed
                  </p>
                  <h3 className="font-serif text-3xl font-bold">Entry Allowed</h3>
                </div>
              </div>
              <p className="text-sm text-white/95">{lastResult.message}</p>
              {lastResult.ticket && (
                <div className="rounded-2xl bg-white/15 p-4 space-y-1.5 text-sm">
                  <p>
                    <strong>Attendee:</strong> {lastResult.ticket.holderName}
                  </p>
                  <p>
                    <strong>Concert:</strong> {lastResult.ticket.concertTitle}
                  </p>
                  <p>
                    <strong>Seats:</strong> {lastResult.ticket.seatIds.join(', ')} (
                    {lastResult.ticket.zones.map((z) => z.toUpperCase()).join(' / ')})
                  </p>
                </div>
              )}
            </div>
          ) : lastResult.status === 'already_used' ? (
            <div
              className="rounded-3xl p-8 bg-[#DC2626] text-white shadow-xl space-y-4"
              role="alert"
            >
              <div className="flex items-center gap-3">
                <AlertTriangle className="w-10 h-10 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-white/85">
                    Duplicate Scan Detected
                  </p>
                  <h3 className="font-serif text-3xl font-bold">Already Used</h3>
                </div>
              </div>
              <p className="text-sm text-white/95">{lastResult.message}</p>
              {lastResult.ticket && (
                <div className="rounded-2xl bg-white/15 p-4 space-y-1.5 text-sm">
                  <p>
                    <strong>Attendee:</strong> {lastResult.ticket.holderName}
                  </p>
                  <p>
                    <strong>Ticket Code:</strong> {lastResult.ticket.ticketCode}
                  </p>
                  <p>
                    <strong>Seats:</strong> {lastResult.ticket.seatIds.join(', ')}
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div
              className="rounded-3xl p-8 bg-[#F59E0B] text-[#1E1B4B] shadow-xl space-y-3"
              role="alert"
            >
              <div className="flex items-center gap-3">
                <XCircle className="w-9 h-9 shrink-0" aria-hidden="true" />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider">Verification Failed</p>
                  <h3 className="font-serif text-3xl font-bold">Invalid Ticket Code</h3>
                </div>
              </div>
              <p className="text-sm font-medium">{lastResult.message}</p>
            </div>
          )}

          {/* Check-In Log */}
          <div className="bg-white rounded-3xl p-6 luxury-shadow border border-[#1E1B4B]/8">
            <h3 className="font-serif text-lg font-bold text-[#1E1B4B] mb-4">
              Recent Gate Scan Log
            </h3>
            {scanLogs.length === 0 ? (
              <p className="text-xs text-[#64748B]">No gate scans recorded in this session yet.</p>
            ) : (
              <ul className="space-y-2.5 text-xs">
                {scanLogs.slice(0, 6).map((log) => (
                  <li
                    key={log.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#FAF8F5]"
                  >
                    <div>
                      <span className="font-mono font-bold text-[#1E1B4B]">{log.ticketCode}</span>
                      {log.holderName && (
                        <span className="text-[#64748B] ml-2">· {log.holderName}</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`font-semibold ${
                          log.status === 'allowed'
                            ? 'text-[#16A34A]'
                            : log.status === 'already_used'
                            ? 'text-[#DC2626]'
                            : 'text-[#B45309]'
                        }`}
                      >
                        {log.status === 'allowed'
                          ? 'Entry Allowed'
                          : log.status === 'already_used'
                          ? 'Already Used'
                          : 'Invalid'}
                      </span>
                      <span className="text-[#64748B] tabular-nums">{log.timestamp}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
