import { ExternalLink, MapPin, Navigation, X } from 'lucide-react';
import {
  buildGoogleMapsEmbedUrl,
  buildGoogleMapsLinkUrl,
  buildGoogleMapsQueryEmbedUrl,
  buildGoogleMapsSearchUrl,
} from '../utils/contactInfo';

interface VenueMapModalProps {
  isOpen: boolean;
  title: string;
  subtitle?: string;
  query: string;
  latitude?: number;
  longitude?: number;
  onClose: () => void;
}

/** Displays an interactive embedded Google Map for any concert venue, event site, travel place, or office. */
export function VenueMapModal({
  isOpen,
  title,
  subtitle,
  query,
  latitude,
  longitude,
  onClose,
}: VenueMapModalProps) {
  if (!isOpen) return null;

  const hasCoordinates =
    typeof latitude === 'number' &&
    typeof longitude === 'number' &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude);

  const embedUrl = hasCoordinates
    ? buildGoogleMapsEmbedUrl(latitude, longitude)
    : buildGoogleMapsQueryEmbedUrl(query);

  const externalUrl = hasCoordinates
    ? buildGoogleMapsLinkUrl(latitude, longitude)
    : buildGoogleMapsSearchUrl(query);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-3xl bg-white border border-[#1E1B4B]/10 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-5 bg-[#1E1B4B] text-white">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#F5B841]/20 text-[#F5B841] flex items-center justify-center shrink-0 mt-0.5">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-widest text-[#F5B841] font-semibold">
                Verified Map Location
              </p>
              <h3 className="font-serif text-xl font-bold mt-0.5">{title}</h3>
              {subtitle && <p className="text-xs text-white/75 mt-1">{subtitle}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close location map"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-[#FAF8F5] p-4 sm:p-5 space-y-4">
          <div className="rounded-2xl overflow-hidden border border-[#1E1B4B]/10 bg-white shadow-inner h-[320px] sm:h-[360px]">
            <iframe
              title={`Map for ${title}`}
              src={embedUrl}
              className="w-full h-full border-0"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#6B7280] flex items-center gap-1.5">
              <Navigation className="w-3.5 h-3.5 text-[#4C1D95] shrink-0" />
              <span>{query}</span>
            </p>
            <div className="flex items-center gap-2.5">
              <a
                href={externalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-full bg-[#4C1D95] text-white px-4 py-2 text-xs font-semibold hover:bg-[#3B0764] transition-colors"
              >
                Open in Google Maps
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center rounded-full border border-[#1E1B4B]/15 bg-white px-4 py-2 text-xs font-semibold text-[#1E1B4B] hover:bg-gray-50 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
