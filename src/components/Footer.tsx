import { Mail, MapPin, Phone } from 'lucide-react';
import type { CityRecord, OfficeSettings, RoutePage, ServiceId, ServiceItem } from '../types';
import { DEFAULT_OFFICE_SETTINGS } from '../utils/contactInfo';
import { BrandLogo } from './BrandLogo';

interface FooterProps {
  onNavigate: (page: RoutePage) => void;
  onSelectService: (serviceId: ServiceId) => void;
  officeSettings?: OfficeSettings;
  services?: ServiceItem[];
  cities?: CityRecord[];
}

export function Footer({
  onNavigate,
  onSelectService,
  officeSettings = DEFAULT_OFFICE_SETTINGS,
  services = [],
  cities = [],
}: FooterProps) {
  const cleanPhoneHref = `tel:${officeSettings.phone.replace(/[^+\d]/g, '')}`;
  const cleanEmailHref = `mailto:${officeSettings.email.trim()}`;
  return (
    <footer className="bg-[#1E1B4B] text-white/80 border-t border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          {/* Brand Column */}
          <div className="space-y-4">
            <BrandLogo variant="light" size="md" />
            <p className="text-[#F5B841] font-serif italic text-base">
              Celebrate Every Moment
            </p>
            <p className="text-sm text-white/70 leading-relaxed">
              Luxury event architecture, destination retreats, arena concert ticketing, and cinematic
              storytelling curated across India.
            </p>
          </div>

          {/* Services */}
          <div>
            <h3 className="font-serif text-lg font-semibold text-white mb-4">
              Signature Services
            </h3>
            <ul className="space-y-2.5 text-sm">
              {(services.length > 0
                ? services.map((svc) => ({ id: svc.id, label: svc.title }))
                : [
                    { id: 'wedding' as ServiceId, label: 'Wedding Event Decoration' },
                    { id: 'travel' as ServiceId, label: 'Curated Travelling Packages' },
                    { id: 'concert' as ServiceId, label: 'Music Concerts & Ticketing' },
                    { id: 'party' as ServiceId, label: 'Birthday & Corporate Galas' },
                    { id: 'photography' as ServiceId, label: 'Photography & Videography' },
                  ]
              ).map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => onSelectService(s.id)}
                    className="text-white/75 hover:text-[#F5B841] transition-colors text-left"
                  >
                    {s.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Quick Links */}
          <div>
            <h3 className="font-serif text-lg font-semibold text-white mb-4">
              Explore
            </h3>
            <ul className="space-y-2.5 text-sm">
              {[
                { page: 'concerts' as RoutePage, label: 'Upcoming Live Concerts' },
                { page: 'my-bookings' as RoutePage, label: 'My Event Bookings' },
                { page: 'my-tickets' as RoutePage, label: 'My Concert Tickets' },
                { page: 'about' as RoutePage, label: 'About MM EventNest' },
                { page: 'contact' as RoutePage, label: 'Contact Concierge' },
              ].map((link) => (
                <li key={link.page}>
                  <button
                    type="button"
                    onClick={() => onNavigate(link.page)}
                    className="text-white/75 hover:text-[#F5B841] transition-colors text-left"
                  >
                    {link.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Concierge Office */}
          <div>
            <h3 className="font-serif text-lg font-semibold text-white mb-4">
              Concierge Desk
            </h3>
            <ul className="space-y-3 text-sm text-white/75">
              <li className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#F5B841] mt-0.5 shrink-0" aria-hidden="true" />
                <span>{officeSettings.address}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-[#F5B841] shrink-0" aria-hidden="true" />
                <a
                  href={cleanPhoneHref}
                  className="tabular-nums hover:text-[#F5B841] transition-colors"
                >
                  {officeSettings.phone}
                </a>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-[#F5B841] shrink-0" aria-hidden="true" />
                <a
                  href={cleanEmailHref}
                  className="hover:text-[#F5B841] transition-colors break-all"
                >
                  {officeSettings.email}
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-8 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-white/55">
          <p>© {new Date().getFullYear()} MM EventNest Hospitality & Live Events Pvt. Ltd. All rights reserved.</p>
          <p>
            {cities.length > 0
              ? cities.slice(0, 6).map((c) => c.name).join(' · ')
              : 'Chennai · Coimbatore · Bengaluru · Mumbai · Kochi'}
          </p>
        </div>
      </div>
    </footer>
  );
}
