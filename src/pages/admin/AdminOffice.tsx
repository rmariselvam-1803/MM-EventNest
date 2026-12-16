import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  LocateFixed,
  Mail,
  MapPin,
  Phone,
  Save,
  Search,
} from 'lucide-react';
import type { OfficeSettings } from '../../types';
import {
  buildGoogleMapsEmbedUrl,
  buildGoogleMapsLinkUrl,
  geocodeAddressQuery,
  reverseGeocodeCoordinates,
} from '../../utils/contactInfo';
import { isStrictTenDigitPhone, sanitizePhoneInput } from '../../utils/phone';
import {
  fetchAdminEmailLogs,
  fetchAdminEmailSettings,
  saveAdminEmailSettings,
  sendAdminTestEmail,
  type AdminEmailSettingsPayload,
  type EmailNotificationResult,
} from '../../utils/adminApi';

interface AdminOfficeProps {
  officeSettings: OfficeSettings;
  onSaveOffice: (updates: Partial<OfficeSettings>) => Promise<void> | void;
}

export function AdminOffice({ officeSettings, onSaveOffice }: AdminOfficeProps) {
  const [officeName, setOfficeName] = useState(officeSettings.officeName);
  const [address, setAddress] = useState(officeSettings.address);
  const [latitude, setLatitude] = useState(String(officeSettings.latitude));
  const [longitude, setLongitude] = useState(String(officeSettings.longitude));
  const [phone, setPhone] = useState(sanitizePhoneInput((officeSettings.phone || '').slice(-10)));
  const [email, setEmail] = useState(officeSettings.email);
  const [hours, setHours] = useState(officeSettings.hours);

  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [emailSettings, setEmailSettings] = useState<AdminEmailSettingsPayload | null>(null);
  const [emailLogs, setEmailLogs] = useState<EmailNotificationResult[]>([]);
  const [brevoKeyInput, setBrevoKeyInput] = useState('');
  const [resendKeyInput, setResendKeyInput] = useState('');
  const [emailFromInput, setEmailFromInput] = useState('MM EventNest <rmariselvam2007@gmail.com>');
  const [testRecipient, setTestRecipient] = useState(officeSettings.email);
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailStatusMsg, setEmailStatusMsg] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const loadEmailDiagnostics = async () => {
    try {
      const [settingsRes, logsRes] = await Promise.all([
        fetchAdminEmailSettings(),
        fetchAdminEmailLogs(),
      ]);
      setEmailSettings(settingsRes);
      if (settingsRes.emailFrom) setEmailFromInput(settingsRes.emailFrom);
      setEmailLogs(logsRes.logs || []);
    } catch {
      // Ignore quietly if session expired
    }
  };

  useEffect(() => {
    void loadEmailDiagnostics();
  }, []);

  useEffect(() => {
    setOfficeName(officeSettings.officeName);
    setAddress(officeSettings.address);
    setLatitude(String(officeSettings.latitude));
    setLongitude(String(officeSettings.longitude));
    setPhone(sanitizePhoneInput((officeSettings.phone || '').slice(-10)));
    setEmail(officeSettings.email);
    setHours(officeSettings.hours);
  }, [officeSettings]);

  const numericLat = Number.isFinite(Number(latitude))
    ? Number(latitude)
    : officeSettings.latitude;
  const numericLng = Number.isFinite(Number(longitude))
    ? Number(longitude)
    : officeSettings.longitude;

  const handleFindAddress = async () => {
    if (!address.trim()) {
      setFeedback({ type: 'error', text: 'Enter an office address or city first.' });
      return;
    }
    setGeocoding(true);
    setFeedback(null);
    const match = await geocodeAddressQuery(address);
    setGeocoding(false);
    if (!match) {
      setFeedback({
        type: 'error',
        text: 'Could not resolve coordinates automatically. You can enter Latitude and Longitude manually or use Current Location.',
      });
      return;
    }
    setLatitude(match.latitude.toFixed(6));
    setLongitude(match.longitude.toFixed(6));
    setFeedback({
      type: 'success',
      text: `Map pin matched to ${match.displayName}. Click Save Office Location to publish.`,
    });
  };

  const handleCaptureCurrentLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setFeedback({
        type: 'error',
        text: 'Browser geolocation is not available on this device.',
      });
      return;
    }
    setLocating(true);
    setFeedback(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const resolved = await reverseGeocodeCoordinates(lat, lng);
        setLatitude(String(lat));
        setLongitude(String(lng));
        if (resolved && !resolved.startsWith('Live Location (')) {
          setAddress(resolved);
        }
        setLocating(false);
        setFeedback({
          type: 'success',
          text: 'Captured current coordinates. Click Save Office Location to lock this address permanently.',
        });
      },
      () => {
        setLocating(false);
        setFeedback({
          type: 'error',
          text: 'Location access denied or unavailable. Enter your office address or coordinates manually.',
        });
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!address.trim()) {
      setFeedback({ type: 'error', text: 'Office address cannot be empty.' });
      return;
    }
    if (!isStrictTenDigitPhone(phone)) {
      setFeedback({ type: 'error', text: 'Official phone number must be strictly 10 digits.' });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      await onSaveOffice({
        officeName: officeName.trim() || 'MM EventNest Office',
        address: address.trim(),
        latitude: numericLat,
        longitude: numericLng,
        phone: phone.trim(),
        email: email.trim(),
        hours: hours.trim(),
      });
      setFeedback({
        type: 'success',
        text: 'Permanent office location and contact details saved and synced to the public website.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save office settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif text-2xl font-bold text-[#1E1B4B]">
          Permanent Office Location & Contact
        </h2>
        <p className="text-sm text-[#6B7280] mt-1">
          Set the official MM EventNest office address and map pin once. Visitors always see this saved location on the Contact page and Footer — it never changes with visitor devices.
        </p>
      </div>

      {feedback && (
        <div
          className={`rounded-2xl px-4 py-3 text-sm font-medium border flex items-center gap-2.5 ${
            feedback.type === 'success'
              ? 'bg-[#ECFDF5] border-[#059669]/25 text-[#065F46]'
              : 'bg-[#FEF2F2] border-[#DC2626]/25 text-[#991B1B]'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-6 rounded-3xl bg-white border border-[#1E1B4B]/10 p-6 shadow-sm space-y-4"
        >
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280] mb-1.5">
              Office / Studio Name
            </label>
            <input
              type="text"
              value={officeName}
              onChange={(e) => setOfficeName(e.target.value)}
              placeholder="MM EventNest Studio & Office"
              className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm text-[#1E1B4B] focus:outline-none focus:border-[#4C1D95]"
            />
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
                Full Office Address
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleFindAddress}
                  disabled={geocoding}
                  className="inline-flex items-center gap-1 rounded-full border border-[#4C1D95]/20 bg-[#FAF8F5] px-2.5 py-1 text-[11px] font-semibold text-[#4C1D95] hover:bg-[#4C1D95] hover:text-white transition-colors disabled:opacity-60"
                >
                  <Search className="w-3 h-3" />
                  {geocoding ? 'Locating...' : 'Pin Address on Map'}
                </button>
                <button
                  type="button"
                  onClick={handleCaptureCurrentLocation}
                  disabled={locating}
                  className="inline-flex items-center gap-1 rounded-full border border-[#1E1B4B]/15 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1E1B4B] hover:border-[#4C1D95] hover:text-[#4C1D95] transition-colors disabled:opacity-60"
                >
                  <LocateFixed className="w-3 h-3" />
                  {locating ? 'Capturing...' : 'Use My Current Location'}
                </button>
              </div>
            </div>
            <textarea
              rows={2}
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Door No, Street, Area, City, State, PIN"
              className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm text-[#1E1B4B] focus:outline-none focus:border-[#4C1D95]"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280] mb-1.5">
                Latitude
              </label>
              <input
                type="number"
                step="0.000001"
                value={latitude}
                onChange={(e) => setLatitude(e.target.value)}
                className="w-full rounded-xl border border-gray-200 px-3.5 py-2 text-sm font-mono text-[#1E1B4B] focus:outline-none focus:border-[#4C1D95]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280] mb-1.5">
                Longitude
              </label>
              <input
                type="number"
                step="0.000001"
                value={longitude}
                onChange={(e) => setLongitude(e.target.value)}
                className="w-full rounded-xl border border-gray-200 px-3.5 py-2 text-sm font-mono text-[#1E1B4B] focus:outline-none focus:border-[#4C1D95]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280] mb-1.5">
                <span className="inline-flex items-center gap-1">
                  <Phone className="w-3 h-3" /> Official Phone
                </span>
              </label>
              <input
                type="tel"
                inputMode="numeric"
                pattern="[0-9]{10}"
                maxLength={10}
                value={phone}
                onChange={(e) => setPhone(sanitizePhoneInput(e.target.value))}
                placeholder="8270365531"
                className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm text-[#1E1B4B] focus:outline-none focus:border-[#4C1D95]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280] mb-1.5">
                <span className="inline-flex items-center gap-1">
                  <Mail className="w-3 h-3" /> Official Email
                </span>
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="rmariselvam1803@gmail.com"
                className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm text-[#1E1B4B] focus:outline-none focus:border-[#4C1D95]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280] mb-1.5">
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3 h-3" /> Office Hours
              </span>
            </label>
            <input
              type="text"
              value={hours}
              onChange={(e) => setHours(e.target.value)}
              placeholder="Mon - Sun · 9:00 AM - 8:30 PM"
              className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm text-[#1E1B4B] focus:outline-none focus:border-[#4C1D95]"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#4C1D95] text-white px-6 py-3 text-sm font-semibold hover:bg-[#3B0764] transition-colors disabled:opacity-60"
          >
            <Save className="w-4 h-4 text-[#F5B841]" />
            {saving ? 'Saving Permanent Office...' : 'Save Office Location & Sync Website'}
          </button>
        </form>

        <div className="lg:col-span-6 rounded-3xl bg-white border border-[#1E1B4B]/10 overflow-hidden shadow-sm">
          <div className="px-6 py-4 bg-[#FAF8F5] border-b border-[#1E1B4B]/10 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#4C1D95] flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" />
                Live Public Website Map Preview
              </p>
              <p className="text-xs text-[#6B7280] mt-0.5">{address || 'Office Location'}</p>
            </div>
            <a
              href={buildGoogleMapsLinkUrl(numericLat, numericLng)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4C1D95] hover:underline"
            >
              Open in Google Maps
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
          <div className="h-[340px] bg-gray-100">
            <iframe
              title="Saved Office Map Preview"
              src={buildGoogleMapsEmbedUrl(numericLat, numericLng)}
              className="w-full h-full border-0"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          </div>
          <div className="px-6 py-3 bg-[#FAF8F5] border-t border-[#1E1B4B]/10 flex items-center justify-between text-xs text-[#6B7280]">
            <span>
              Coordinates: <strong className="text-[#1E1B4B] font-mono">{numericLat.toFixed(5)}, {numericLng.toFixed(5)}</strong>
            </span>
            <span>
              Last saved: {new Date(officeSettings.updatedAt).toLocaleDateString('en-IN')}
            </span>
          </div>
        </div>
      </div>

      {/* Automated Email Delivery & Logs */}
      <div className="rounded-3xl bg-white border border-[#1E1B4B]/10 p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E1B4B]/10 pb-4">
          <div>
            <h2 className="font-serif text-xl font-bold text-[#1E1B4B] flex items-center gap-2">
              <Mail className="w-5 h-5 text-[#4C1D95]" />
              Automated Email Notifications (Tickets, Bookings &amp; Logins)
            </h2>
            <p className="text-xs text-[#6B7280] mt-1">
              Automatically dispatches confirmation emails for concert tickets, event bookings, and
              customer sign-ins using their entered email address.
            </p>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-semibold ${
              emailSettings?.configured
                ? 'bg-[#DCFCE7] text-[#166534]'
                : 'bg-[#FEF3C7] text-[#92400E]'
            }`}
          >
            {emailSettings?.configured
              ? `Live Delivery Active (${emailSettings.provider})`
              : 'Waiting for Email Provider Key'}
          </span>
        </div>

        {emailStatusMsg && (
          <div
            className={`rounded-2xl px-4 py-3 text-sm font-medium ${
              emailStatusMsg.type === 'success'
                ? 'bg-[#DCFCE7] text-[#166534] border border-[#16A34A]/20'
                : 'bg-[#FEE2E2] text-[#991B1B] border border-[#DC2626]/20'
            }`}
          >
            {emailStatusMsg.text}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 space-y-3">
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
              Brevo API Key (Recommended · Sends via Gmail to Any Email)
            </label>
            <input
              type="password"
              value={brevoKeyInput}
              onChange={(e) => setBrevoKeyInput(e.target.value)}
              placeholder={
                emailSettings?.hasBrevoKey ? '•••••••• (Brevo configured — paste to replace)' : 'xkeysib-xxxxxxxxx'
              }
              className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm text-[#1E1B4B] focus:outline-none focus:border-[#4C1D95]"
            />
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280] pt-1">
              Resend API Key (Optional Alternative)
            </label>
            <input
              type="password"
              value={resendKeyInput}
              onChange={(e) => setResendKeyInput(e.target.value)}
              placeholder={
                emailSettings?.hasResendKey ? '•••••••• (Resend configured — paste to replace)' : 're_xxxxxxxxx'
              }
              className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm text-[#1E1B4B] focus:outline-none focus:border-[#4C1D95]"
            />
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280] pt-1">
              Sender Email / From Header
            </label>
            <input
              type="text"
              value={emailFromInput}
              onChange={(e) => setEmailFromInput(e.target.value)}
              placeholder="MM EventNest <rmariselvam2007@gmail.com>"
              className="w-full rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm text-[#1E1B4B] focus:outline-none focus:border-[#4C1D95]"
            />
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={emailBusy}
                onClick={async () => {
                  setEmailBusy(true);
                  setEmailStatusMsg(null);
                  try {
                    const updated = await saveAdminEmailSettings({
                      brevoApiKey: brevoKeyInput.trim() || undefined,
                      resendApiKey: resendKeyInput.trim() || undefined,
                      emailFrom: emailFromInput.trim() || undefined,
                    });
                    setBrevoKeyInput('');
                    setResendKeyInput('');
                    setEmailStatusMsg({
                      type: 'success',
                      text: updated.configured
                        ? `Email provider (${updated.provider}) saved and activated.`
                        : 'Saved sender header. Add a Brevo or Resend API Key to deliver external mail.',
                    });
                    await loadEmailDiagnostics();
                  } catch (err) {
                    setEmailStatusMsg({
                      type: 'error',
                      text: err instanceof Error ? err.message : 'Unable to save email settings.',
                    });
                  } finally {
                    setEmailBusy(false);
                  }
                }}
                className="inline-flex items-center gap-2 rounded-full bg-[#4C1D95] text-white px-5 py-2.5 text-xs font-semibold hover:bg-[#3B0764] transition-colors disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5 text-[#F5B841]" />
                Save Email Provider
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-3">
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B7280]">
              Send Verification Test Email
            </label>
            <div className="flex gap-2">
              <input
                type="email"
                value={testRecipient}
                onChange={(e) => setTestRecipient(e.target.value)}
                placeholder="recipient@example.com"
                className="flex-1 rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm text-[#1E1B4B] focus:outline-none focus:border-[#4C1D95]"
              />
              <button
                type="button"
                disabled={emailBusy || !testRecipient.trim()}
                onClick={async () => {
                  setEmailBusy(true);
                  setEmailStatusMsg(null);
                  try {
                    const { emailNotification } = await sendAdminTestEmail(testRecipient.trim());
                    setEmailStatusMsg({
                      type: emailNotification.sent ? 'success' : 'error',
                      text: emailNotification.sent
                        ? `Test confirmation email delivered to ${emailNotification.recipient}.`
                        : emailNotification.error || 'Delivery failed.',
                    });
                    await loadEmailDiagnostics();
                  } catch (err) {
                    setEmailStatusMsg({
                      type: 'error',
                      text: err instanceof Error ? err.message : 'Test email failed.',
                    });
                  } finally {
                    setEmailBusy(false);
                  }
                }}
                className="rounded-xl bg-[#F5B841] text-[#1E1B4B] px-4 py-2.5 text-xs font-bold hover:bg-[#eab308] transition-colors disabled:opacity-50"
              >
                Send Test Email
              </button>
            </div>

            <div className="rounded-2xl border border-[#EDE9FE] bg-[#FAF8F5] p-3.5 max-h-44 overflow-y-auto space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#4C1D95]">
                Recent Dispatches ({emailLogs.length})
              </p>
              {emailLogs.length === 0 ? (
                <p className="text-xs text-[#6B7280]">
                  No email attempts recorded yet. Customer logins, concert tickets, and event
                  bookings will appear here.
                </p>
              ) : (
                emailLogs.slice(0, 6).map((entry, idx) => (
                  <div
                    key={`${entry.sentAt}-${idx}`}
                    className="flex items-center justify-between gap-2 text-xs bg-white rounded-xl px-3 py-2 border border-[#1E1B4B]/5"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#1E1B4B] truncate">{entry.recipient}</p>
                      <p className="text-[11px] text-[#6B7280] truncate">{entry.subject}</p>
                    </div>
                    <span
                      className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        entry.sent
                          ? 'bg-[#DCFCE7] text-[#166534]'
                          : 'bg-[#FEE2E2] text-[#991B1B]'
                      }`}
                    >
                      {entry.sent ? 'Sent' : entry.provider === 'unconfigured' ? 'Unconfigured' : 'Failed'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
