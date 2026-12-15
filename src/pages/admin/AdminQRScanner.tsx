import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import jsQR from 'jsqr';
import {
  AlertTriangle,
  Calendar,
  Camera,
  CheckCircle2,
  History,
  MapPin,
  QrCode,
  ScanLine,
  Upload,
  XCircle,
} from 'lucide-react';
import type { Booking, ScanLogEntry, TicketOrder } from '../../types';
import type { ScanVerificationResult } from '../../utils/bookingLogic';
import { VenueMapModal } from '../../components/VenueMapModal';

interface AdminQRScannerProps {
  tickets: TicketOrder[];
  bookings?: Booking[];
  scanLogs: ScanLogEntry[];
  onVerifyTicket: (code: string) => Promise<ScanVerificationResult> | ScanVerificationResult;
}

export function AdminQRScanner({
  tickets,
  bookings = [],
  scanLogs,
  onVerifyTicket,
}: AdminQRScannerProps) {
  const [codeInput, setCodeInput] = useState('');
  const [lastResult, setLastResult] = useState<ScanVerificationResult | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);
  const [mapTarget, setMapTarget] = useState<{
    title: string;
    subtitle: string;
    query: string;
  } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastDecodedRef = useRef<{ code: string; time: number }>({ code: '', time: 0 });

  const stopCamera = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const verifyCode = async (rawCode: string) => {
    const clean = rawCode.trim();
    if (!clean) return;
    setIsVerifying(true);
    try {
      const outcome = await onVerifyTicket(clean);
      setLastResult(outcome);
    } finally {
      setIsVerifying(false);
    }
  };

  const handleScan = async (e: FormEvent) => {
    e.preventDefault();
    await verifyCode(codeInput);
  };

  const startCamera = async () => {
    setCameraError(null);
    setUploadNotice(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setCameraError(
        'Live camera scanning is not supported in this browser. Upload a QR screenshot or enter the code manually.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);

      requestAnimationFrame(() => {
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        void video.play();

        const scanFrame = () => {
          const activeVideo = videoRef.current;
          const canvas = canvasRef.current;
          if (!activeVideo || !canvas || !streamRef.current) return;

          if (activeVideo.readyState === activeVideo.HAVE_ENOUGH_DATA) {
            const width = activeVideo.videoWidth;
            const height = activeVideo.videoHeight;
            if (width > 0 && height > 0) {
              canvas.width = width;
              canvas.height = height;
              const ctx = canvas.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(activeVideo, 0, 0, width, height);
                const imgData = ctx.getImageData(0, 0, width, height);
                const decoded = jsQR(imgData.data, width, height, {
                  inversionAttempts: 'dontInvert',
                });
                if (decoded?.data) {
                  const now = Date.now();
                  if (
                    decoded.data !== lastDecodedRef.current.code ||
                    now - lastDecodedRef.current.time > 3000
                  ) {
                    lastDecodedRef.current = { code: decoded.data, time: now };
                    setCodeInput(decoded.data);
                    stopCamera();
                    void verifyCode(decoded.data);
                    return;
                  }
                }
              }
            }
          }
          rafRef.current = requestAnimationFrame(scanFrame);
        };
        rafRef.current = requestAnimationFrame(scanFrame);
      });
    } catch {
      setCameraError(
        'Camera permission was denied or no webcam was found. Upload a QR code image or type the pass code.'
      );
      stopCamera();
    }
  };

  const handleUploadQrImage = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCameraError(null);
    setUploadNotice('Decoding uploaded QR code image...');

    const reader = new FileReader();
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        setUploadNotice('Unable to read the selected image file.');
        return;
      }
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setUploadNotice('Canvas decoding unavailable in this browser.');
          return;
        }
        ctx.drawImage(img, 0, 0, img.width, img.height);
        const imageData = ctx.getImageData(0, 0, img.width, img.height);
        const decoded = jsQR(imageData.data, img.width, img.height, {
          inversionAttempts: 'attemptBoth',
        });
        if (!decoded?.data) {
          setUploadNotice(
            'No readable QR code was detected in that image. Try cropping closer or uploading the downloaded PNG pass.'
          );
          return;
        }
        setUploadNotice(`Decoded QR Pass: ${decoded.data}`);
        setCodeInput(decoded.data);
        void verifyCode(decoded.data);
      };
      img.onerror = () => setUploadNotice('Invalid image file selected.');
      img.src = src;
    };
    reader.readAsDataURL(file);
  };

  const unscannedTickets = tickets.filter((t) => !t.scanned);
  const activeBookings = bookings.filter((b) => b.status !== 'cancelled' && !b.checkedIn);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif text-2xl font-bold text-[#1E1B4B]">
          QR Check-In Scanner (All Services & Concerts)
        </h2>
        <p className="text-sm text-[#6B7280] mt-1">
          Verify Concert Tickets (MMT-...) as well as Wedding Decoration, Party, Travelling & Photography Booking Passes (MMB-...) using your live camera, QR image upload, or manual code entry.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 rounded-3xl bg-white border border-[#1E1B4B]/10 p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#1E1B4B] text-[#F5B841] flex items-center justify-center">
                <QrCode className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-serif text-lg font-bold text-[#1E1B4B]">Gate & Event Verification</h3>
                <p className="text-xs text-[#6B7280]">
                  Prevents duplicate entry and verifies pass location details
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {!cameraActive ? (
                <button
                  type="button"
                  onClick={startCamera}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#1E1B4B] text-white px-3.5 py-2 text-xs font-semibold hover:bg-[#312E81] transition-colors"
                >
                  <Camera className="w-3.5 h-3.5 text-[#F5B841]" />
                  Camera Scan
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#DC2626] text-white px-3.5 py-2 text-xs font-semibold hover:bg-[#B91C1C] transition-colors"
                >
                  Stop Camera
                </button>
              )}

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#1E1B4B]/15 bg-[#FAF8F5] px-3.5 py-2 text-xs font-semibold text-[#1E1B4B] hover:border-[#4C1D95] hover:text-[#4C1D95] transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                Scan QR Image
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleUploadQrImage}
                className="hidden"
              />
            </div>
          </div>

          {cameraActive && (
            <div className="rounded-2xl overflow-hidden bg-black relative border border-[#4C1D95]/30">
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full h-56 object-cover"
              />
              <canvas ref={canvasRef} className="hidden" />
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div className="w-44 h-44 rounded-2xl border-2 border-[#F5B841] shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
              </div>
              <p className="text-[11px] text-center text-white bg-black/75 py-1.5">
                Align customer Ticket QR or Booking Pass QR inside the gold frame...
              </p>
            </div>
          )}

          {cameraError && (
            <div className="rounded-2xl bg-[#FFFBEB] border border-[#D97706]/30 px-4 py-3 text-xs text-[#92400E]">
              {cameraError}
            </div>
          )}

          {uploadNotice && (
            <div className="rounded-2xl bg-[#FAF8F5] border border-[#1E1B4B]/10 px-4 py-2.5 text-xs text-[#1E1B4B]">
              {uploadNotice}
            </div>
          )}

          <form onSubmit={handleScan} className="space-y-3">
            <label htmlFor="qr-code-input" className="block text-xs font-semibold text-[#6B7280]">
              Ticket Code (`MMT-...`) or Service Booking ID (`MMB-...`)
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                id="qr-code-input"
                type="text"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder="e.g. MMT-AR26-9941 or MMB-..."
                className="flex-1 rounded-xl border border-gray-200 px-4 py-3 text-sm font-mono uppercase focus:outline-none focus:border-[#4C1D95]"
              />
              <button
                type="submit"
                disabled={isVerifying}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#4C1D95] text-white px-5 py-3 text-sm font-semibold hover:bg-[#3B0764] transition-colors shrink-0 disabled:opacity-60"
              >
                <ScanLine className="w-4 h-4" />
                {isVerifying ? 'Checking...' : 'Verify Pass'}
              </button>
            </div>
          </form>

          {lastResult && (
            <div
              className={`rounded-2xl p-5 border ${
                lastResult.status === 'allowed'
                  ? 'bg-[#ECFDF5] border-[#059669]/30 text-[#065F46]'
                  : lastResult.status === 'already_used'
                  ? 'bg-[#FFFBEB] border-[#D97706]/30 text-[#92400E]'
                  : 'bg-[#FEF2F2] border-[#DC2626]/30 text-[#991B1B]'
              }`}
            >
              <div className="flex items-start gap-3">
                {lastResult.status === 'allowed' && (
                  <CheckCircle2 className="w-6 h-6 text-[#059669] shrink-0 mt-0.5" />
                )}
                {lastResult.status === 'already_used' && (
                  <AlertTriangle className="w-6 h-6 text-[#D97706] shrink-0 mt-0.5" />
                )}
                {lastResult.status === 'not_found' && (
                  <XCircle className="w-6 h-6 text-[#DC2626] shrink-0 mt-0.5" />
                )}
                <div className="flex-1">
                  <p className="font-bold text-base">
                    {lastResult.status === 'allowed' && 'Entry Allowed — Verified'}
                    {lastResult.status === 'already_used' && 'Already Used / Checked In'}
                    {lastResult.status === 'not_found' && 'Invalid Pass Code'}
                  </p>
                  <p className="text-sm mt-1">{lastResult.message}</p>

                  {lastResult.ticket && (
                    <div className="mt-3 pt-3 border-t border-black/10 text-xs space-y-1.5">
                      <p>
                        <strong>Type:</strong> Concert Ticket &bull; <strong>Holder:</strong>{' '}
                        {lastResult.ticket.holderName}
                      </p>
                      <p>
                        <strong>Event:</strong> {lastResult.ticket.concertTitle} &bull;{' '}
                        <strong>Seats:</strong> {lastResult.ticket.seatIds.join(', ')}
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span>
                          <strong>Venue:</strong> {lastResult.ticket.venue}, {lastResult.ticket.city}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setMapTarget({
                              title: lastResult.ticket!.venue,
                              subtitle: `${lastResult.ticket!.concertTitle} • ${lastResult.ticket!.city}`,
                              query: `${lastResult.ticket!.venue}, ${lastResult.ticket!.city}`,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-[#1E1B4B] hover:bg-white transition-colors"
                        >
                          <MapPin className="w-3 h-3 text-[#4C1D95]" />
                          View Venue Map
                        </button>
                      </div>
                    </div>
                  )}

                  {lastResult.booking && (
                    <div className="mt-3 pt-3 border-t border-black/10 text-xs space-y-1.5">
                      <p>
                        <strong>Service:</strong> {lastResult.booking.serviceTitle} ({lastResult.booking.planName})
                      </p>
                      <p>
                        <strong>Client:</strong> {lastResult.booking.customerName} &bull;{' '}
                        <strong>Date:</strong> {lastResult.booking.eventDate} &bull;{' '}
                        <strong>Guests:</strong> {lastResult.booking.guestCount}
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span>
                          <strong>Location:</strong> {lastResult.booking.venue}, {lastResult.booking.city}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setMapTarget({
                              title: lastResult.booking!.venue,
                              subtitle: `${lastResult.booking!.serviceTitle} • ${lastResult.booking!.city}`,
                              query: `${lastResult.booking!.venue}, ${lastResult.booking!.city}`,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-[#1E1B4B] hover:bg-white transition-colors"
                        >
                          <MapPin className="w-3 h-3 text-[#4C1D95]" />
                          View Event Location
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="rounded-2xl bg-[#FAF8F5] border border-[#1E1B4B]/10 p-4 space-y-3">
            <div>
              <p className="text-xs font-semibold text-[#1E1B4B] mb-2">
                Pending Concert Tickets ({unscannedTickets.length} waiting)
              </p>
              <div className="flex flex-wrap gap-2">
                {tickets.length === 0 ? (
                  <p className="text-xs text-[#6B7280]">No concert tickets issued yet.</p>
                ) : (
                  tickets.slice(0, 6).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setCodeInput(t.ticketCode);
                        void verifyCode(t.ticketCode);
                      }}
                      className={`text-xs font-mono px-3 py-1.5 rounded-full border transition-colors ${
                        t.scanned
                          ? 'bg-gray-100 text-gray-500 border-gray-200'
                          : 'bg-white text-[#4C1D95] border-[#4C1D95]/30 hover:bg-[#4C1D95] hover:text-white'
                      }`}
                    >
                      {t.ticketCode} {t.scanned ? '(Used)' : '(Ready)'}
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="pt-2 border-t border-[#1E1B4B]/10">
              <p className="text-xs font-semibold text-[#1E1B4B] mb-2 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#4C1D95]" />
                Event Bookings: Wedding, Party, Travel & Photography ({activeBookings.length} ready)
              </p>
              <div className="flex flex-wrap gap-2">
                {bookings.length === 0 ? (
                  <p className="text-xs text-[#6B7280]">No event booking passes issued yet.</p>
                ) : (
                  bookings
                    .filter((b) => b.status !== 'cancelled')
                    .slice(0, 6)
                    .map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => {
                          setCodeInput(b.id);
                          void verifyCode(b.id);
                        }}
                        className={`text-xs font-mono px-3 py-1.5 rounded-full border transition-colors ${
                          b.checkedIn
                            ? 'bg-gray-100 text-gray-500 border-gray-200'
                            : 'bg-white text-[#1E1B4B] border-[#1E1B4B]/20 hover:bg-[#1E1B4B] hover:text-white'
                        }`}
                      >
                        {b.id} &bull; {b.serviceId} {b.checkedIn ? '(Checked In)' : '(Ready)'}
                      </button>
                    ))
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 rounded-3xl bg-white border border-[#1E1B4B]/10 p-6 shadow-sm">
          <div className="flex items-center gap-2.5 mb-5">
            <History className="w-5 h-5 text-[#4C1D95]" />
            <h3 className="font-serif text-lg font-bold text-[#1E1B4B]">
              Recent Gate & Service Scan Log ({scanLogs.length})
            </h3>
          </div>

          {scanLogs.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#6B7280]">
              No passes scanned yet in this session. Scan a QR code or select one of the ticket/booking passes to test check-in verification.
            </div>
          ) : (
            <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
              {scanLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-start justify-between gap-3 rounded-2xl bg-[#FAF8F5] border border-[#1E1B4B]/10 p-4"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#1E1B4B]">
                        {log.ticketCode}
                      </span>
                      {log.passKind && (
                        <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white border border-[#1E1B4B]/10 text-[#6B7280]">
                          {log.passKind === 'booking' ? 'Event Pass' : 'Concert Ticket'}
                        </span>
                      )}
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                          log.status === 'allowed'
                            ? 'bg-[#059669]/15 text-[#059669]'
                            : log.status === 'already_used'
                            ? 'bg-[#D97706]/15 text-[#D97706]'
                            : 'bg-[#DC2626]/15 text-[#DC2626]'
                        }`}
                      >
                        {log.status === 'allowed'
                          ? 'Allowed'
                          : log.status === 'already_used'
                          ? 'Duplicate'
                          : 'Invalid'}
                      </span>
                    </div>
                    {log.holderName && (
                      <p className="text-xs text-[#6B7280] mt-1">
                        {log.holderName} &bull; {log.concertTitle} ({log.seats})
                      </p>
                    )}
                  </div>
                  <span className="text-[11px] text-[#6B7280] shrink-0">{log.timestamp}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <VenueMapModal
        isOpen={Boolean(mapTarget)}
        title={mapTarget?.title || 'Event Location'}
        subtitle={mapTarget?.subtitle}
        query={mapTarget?.query || ''}
        onClose={() => setMapTarget(null)}
      />
    </div>
  );
}
