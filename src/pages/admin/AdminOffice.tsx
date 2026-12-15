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

interface AdminOfficeProps {
  officeSettings: OfficeSettings;
  onSaveOffice: (updates: Partial<OfficeSettings>) => Promise<void> | void;
}

export function AdminOffice({ officeSettings, onSaveOffice }: AdminOfficeProps) {
  const [officeName, setOfficeName] = useState(officeSettings.officeName);
  const [address, setAddress] = useState(officeSettings.address);
  const [latitude, setLatitude] = useState(String(officeSettings.latitude));
  const [longitude, setLongitude] = useState(String(officeSettings.longitude));
  const [phone, setPhone] = useState(officeSettings.phone);
  const [email, setEmail] = useState(officeSettings.email);
  const [hours, setHours] = useState(officeSettings.hours);

  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  useEffect(() => {
    setOfficeName(officeSettings.officeName);
    setAddress(officeSettings.address);
    setLatitude(String(officeSettings.latitude));
    setLongitude(String(officeSettings.longitude));
    setPhone(officeSettings.phone);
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
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 8270365531"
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
    </div>
  );
}
