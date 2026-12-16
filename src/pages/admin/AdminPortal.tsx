import { useState } from 'react';
import {
  ArrowLeft,
  Building2,
  CalendarCheck2,
  Compass,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  Music,
  QrCode,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  AdminTab,
  Booking,
  BookingStatus,
  CityRecord,
  ConcertEvent,
  ContactInquiry,
  OfficeSettings,
  ScanLogEntry,
  SeatZone,
  ServiceCustomizationRequest,
  ServiceId,
  ServiceItem,
  ServicePlan,
  TicketOrder,
  TravelCustomizationRequest,
  TravelDestination,
} from '../../types';
import type { ScanVerificationResult } from '../../utils/bookingLogic';
import { BrandLogo } from '../../components/BrandLogo';
import { AdminOverview } from './AdminOverview';
import { AdminBookings } from './AdminBookings';
import { AdminServices } from './AdminServices';
import { AdminTravel } from './AdminTravel';
import { AdminConcerts } from './AdminConcerts';
import { AdminCities } from './AdminCities';
import { AdminQRScanner } from './AdminQRScanner';
import { AdminOffice } from './AdminOffice';
import { AdminInquiries } from './AdminInquiries';
import { DEFAULT_OFFICE_SETTINGS } from '../../utils/contactInfo';

interface AdminPortalProps {
  bookings: Booking[];
  services: ServiceItem[];
  destinations?: TravelDestination[];
  cities?: CityRecord[];
  customizations?: TravelCustomizationRequest[];
  serviceCustomizations?: ServiceCustomizationRequest[];
  concerts: ConcertEvent[];
  tickets: TicketOrder[];
  inquiries?: ContactInquiry[];
  scanLogs: ScanLogEntry[];
  officeSettings?: OfficeSettings;
  adminUsername?: string;
  onSaveOffice?: (updates: Partial<OfficeSettings>) => Promise<void> | void;
  onUpdateBookingStatus: (bookingId: string, status: BookingStatus) => void;
  onDeleteBooking?: (bookingId: string) => void;
  onDeleteTicket?: (ticketId: string) => void;
  onAddServicePlan?: (
    serviceId: ServiceId,
    plan: {
      name: string;
      subtitle?: string;
      price: number;
      description: string;
      features?: string[];
      isPopular?: boolean;
    }
  ) => void;
  onUpdateServicePlan: (serviceId: ServiceId, plan: ServicePlan) => void;
  onDeleteServicePlan?: (serviceId: ServiceId, planId: string) => void;
  onAddServiceAddon?: (
    serviceId: ServiceId,
    addon: {
      name: string;
      description?: string;
      price?: number | null;
      unitLabel?: string;
      requiresQuote?: boolean;
      available?: boolean;
    }
  ) => void;
  onUpdateServiceAddon?: (
    serviceId: ServiceId,
    addonId: string,
    updates: {
      name?: string;
      description?: string;
      price?: number | null;
      unitLabel?: string;
      requiresQuote?: boolean;
      available?: boolean;
    }
  ) => void;
  onDeleteServiceAddon?: (serviceId: ServiceId, addonId: string) => void;
  onUpdateServiceAvailability?: (
    serviceId: ServiceId,
    updates: { availabilityStatus?: string; availabilityNote?: string; disclaimer?: string }
  ) => void;
  onReviewServiceCustomization?: (
    id: string,
    status: 'approved' | 'rejected',
    quotedPrice?: number,
    adminNote?: string
  ) => Promise<void> | void;
  onUploadServiceImage?: (dataUrl: string) => Promise<string>;
  onAddServiceImage?: (
    serviceId: ServiceId,
    imageUrl: string,
    makeCover?: boolean
  ) => Promise<void> | void;
  onReplaceServiceImage?: (
    serviceId: ServiceId,
    payload: { oldUrl?: string; newUrl?: string; setAsCover?: boolean }
  ) => Promise<void> | void;
  onDeleteServiceImage?: (serviceId: ServiceId, imageUrl: string) => Promise<void> | void;
  onUpdateServiceDetails?: (
    serviceId: ServiceId,
    updates: { title?: string; tagline?: string; description?: string; image?: string }
  ) => Promise<void> | void;
  onAddCity?: (input: { name: string; state?: string }) => Promise<void> | void;
  onUpdateCity?: (cityId: string, updates: { name?: string; state?: string }) => Promise<void> | void;
  onDeleteCity?: (cityId: string) => Promise<void> | void;
  onAddCityVenue?: (
    cityId: string,
    input: { name: string; type?: string; address?: string }
  ) => Promise<void> | void;
  onUpdateCityVenue?: (
    cityId: string,
    venueId: string,
    updates: { name?: string; type?: string; address?: string }
  ) => Promise<void> | void;
  onDeleteCityVenue?: (cityId: string, venueId: string) => Promise<void> | void;
  onUploadTravelImage?: (dataUrl: string) => Promise<string>;
  onAddDestination?: (input: {
    name: string;
    duration: string;
    region?: string;
    tagline?: string;
    description?: string;
    image?: string;
  }) => Promise<void> | void;
  onUpdateDestination?: (
    id: string,
    updates: {
      name?: string;
      duration?: string;
      region?: string;
      tagline?: string;
      description?: string;
      image?: string;
    }
  ) => Promise<void> | void;
  onDeleteDestination?: (id: string) => Promise<void> | void;
  onAddDestinationPackage?: (
    destId: string,
    pkg: {
      name: string;
      subtitle?: string;
      price: number;
      duration?: string;
      description: string;
      features?: string[];
      isPopular?: boolean;
    }
  ) => Promise<void> | void;
  onUpdateDestinationPackage?: (
    destId: string,
    pkgId: string,
    updates: {
      name?: string;
      subtitle?: string;
      price?: number;
      duration?: string;
      description?: string;
      features?: string[];
      isPopular?: boolean;
    }
  ) => Promise<void> | void;
  onDeleteDestinationPackage?: (destId: string, pkgId: string) => Promise<void> | void;
  onReviewCustomization?: (
    id: string,
    status: 'approved' | 'rejected',
    quotedPrice?: number,
    adminNote?: string
  ) => Promise<void> | void;
  onUpdateConcertPrices: (concertId: string, tierPrices: Record<SeatZone, number>) => void;
  onUpdateConcert?: (
    concertId: string,
    updates: {
      title: string;
      artist: string;
      date: string;
      time?: string;
      city: string;
      venue: string;
      genre?: string;
      description?: string;
      image?: string;
      isFeatured?: boolean;
    }
  ) => void;
  onDeleteConcert?: (concertId: string) => void;
  onAddConcert: (concert: ConcertEvent) => void;
  onVerifyTicket: (code: string) => Promise<ScanVerificationResult> | ScanVerificationResult;
  onUpdateInquiryStatus?: (id: string, status: 'new' | 'resolved') => void;
  onDeleteInquiry?: (id: string) => void;
  onExitAdmin: () => void;
  onLogout?: () => void;
}

const ADMIN_TABS: { id: AdminTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'overview', label: 'Dashboard Overview', icon: LayoutDashboard },
  { id: 'bookings', label: 'Bookings Management', icon: CalendarCheck2 },
  { id: 'services', label: 'Services & Images', icon: Sparkles },
  { id: 'travel', label: 'Travel Destinations', icon: Compass },
  { id: 'concerts', label: 'Concerts & Tickets', icon: Music },
  { id: 'cities', label: 'Cities & Venues', icon: MapPin },
  { id: 'scanner', label: 'QR Gate Scanner', icon: QrCode },
  { id: 'office', label: 'Office & Location', icon: Building2 },
  { id: 'inquiries', label: 'Contact Inquiries', icon: MessageSquare },
];

export function AdminPortal({
  bookings,
  services,
  destinations = [],
  cities = [],
  customizations = [],
  serviceCustomizations = [],
  concerts,
  tickets,
  inquiries = [],
  scanLogs,
  officeSettings = DEFAULT_OFFICE_SETTINGS,
  adminUsername,
  onSaveOffice = () => {},
  onUpdateBookingStatus,
  onDeleteBooking = () => {},
  onDeleteTicket = () => {},
  onAddServicePlan = () => {},
  onUpdateServicePlan,
  onDeleteServicePlan = () => {},
  onAddServiceAddon = () => {},
  onUpdateServiceAddon = () => {},
  onDeleteServiceAddon = () => {},
  onUpdateServiceAvailability = () => {},
  onReviewServiceCustomization = () => {},
  onUploadServiceImage = async (d) => d,
  onAddServiceImage = () => {},
  onReplaceServiceImage = () => {},
  onDeleteServiceImage = () => {},
  onUpdateServiceDetails = () => {},
  onAddCity = () => {},
  onUpdateCity = () => {},
  onDeleteCity = () => {},
  onAddCityVenue = () => {},
  onUpdateCityVenue = () => {},
  onDeleteCityVenue = () => {},
  onUploadTravelImage = async (d) => d,
  onAddDestination = () => {},
  onUpdateDestination = () => {},
  onDeleteDestination = () => {},
  onAddDestinationPackage = () => {},
  onUpdateDestinationPackage = () => {},
  onDeleteDestinationPackage = () => {},
  onReviewCustomization = () => {},
  onUpdateConcertPrices,
  onUpdateConcert = () => {},
  onDeleteConcert = () => {},
  onAddConcert,
  onVerifyTicket,
  onUpdateInquiryStatus = () => {},
  onDeleteInquiry = () => {},
  onExitAdmin,
  onLogout,
}: AdminPortalProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const currentTabMeta = ADMIN_TABS.find((t) => t.id === activeTab) || ADMIN_TABS[0];

  const renderSidebarNav = () => (
    <div className="flex flex-col h-full justify-between p-5">
      <div className="space-y-8">
        <div className="flex items-center justify-between">
          <BrandLogo variant="light" size="sm" />
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close admin sidebar"
            className="lg:hidden p-1.5 rounded-lg text-white/75 hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav aria-label="Admin navigation" className="space-y-1.5">
          {ADMIN_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-colors text-left ${
                  active
                    ? 'bg-[#F5B841] text-[#1E1B4B] font-semibold shadow-sm'
                    : 'text-white/80 hover:text-white hover:bg-white/10'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="pt-6 border-t border-white/10 space-y-2.5">
        <button
          type="button"
          onClick={onExitAdmin}
          className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-xs font-semibold text-white bg-white/10 hover:bg-white/18 transition-colors"
        >
          <ArrowLeft className="w-4 h-4 text-[#F5B841]" aria-hidden="true" />
          Return to Customer Site
        </button>
        {onLogout && (
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold text-rose-200 bg-rose-500/15 hover:bg-rose-500/25 transition-colors"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            Sign Out ({adminUsername || 'admin'})
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 bg-[#1E1B4B] text-white shrink-0 sticky top-0 h-screen">
        {renderSidebarNav()}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 bg-[#1E1B4B] text-white h-full shadow-2xl">
            {renderSidebarNav()}
          </div>
          <button
            type="button"
            aria-label="Dismiss sidebar overlay"
            onClick={() => setSidebarOpen(false)}
            className="flex-1 bg-black/50"
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-white/92 backdrop-blur-md border-b border-[#1E1B4B]/10 px-4 sm:px-8 h-[72px] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open admin menu"
              className="lg:hidden p-2 rounded-xl text-[#1E1B4B] hover:bg-[#FAF8F5]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="text-xs text-[#64748B]">MM EventNest Admin Console</p>
              <h1 className="font-serif text-xl sm:text-2xl font-bold text-[#1E1B4B] truncate">
                {currentTabMeta.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onExitAdmin}
              className="inline-flex px-4 py-2 rounded-xl text-xs font-semibold text-[#1E1B4B] border border-[#1E1B4B]/15 hover:bg-[#FAF8F5] whitespace-nowrap"
            >
              Customer Storefront
            </button>
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold text-[#DC2626] bg-[#DC2626]/10 hover:bg-[#DC2626] hover:text-white transition-colors whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                Logout
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'overview' && (
            <AdminOverview
              bookings={bookings}
              tickets={tickets}
              concerts={concerts}
              services={services}
              onGoToBookings={() => setActiveTab('bookings')}
            />
          )}
          {activeTab === 'bookings' && (
            <AdminBookings
              bookings={bookings}
              tickets={tickets}
              onUpdateStatus={onUpdateBookingStatus}
              onDeleteBooking={onDeleteBooking}
              onDeleteTicket={onDeleteTicket}
              onCheckInTicket={onVerifyTicket}
            />
          )}
          {activeTab === 'services' && (
            <AdminServices
              services={services}
              serviceCustomizations={serviceCustomizations}
              onOpenTravelTab={() => setActiveTab('travel')}
              onAddPlan={onAddServicePlan}
              onUpdatePlan={onUpdateServicePlan}
              onDeletePlan={onDeleteServicePlan}
              onAddAddon={onAddServiceAddon}
              onUpdateAddon={onUpdateServiceAddon}
              onDeleteAddon={onDeleteServiceAddon}
              onUpdateAvailability={onUpdateServiceAvailability}
              onReviewCustomization={onReviewServiceCustomization}
              onUploadImage={onUploadServiceImage}
              onAddServiceImage={onAddServiceImage}
              onReplaceServiceImage={onReplaceServiceImage}
              onDeleteServiceImage={onDeleteServiceImage}
              onUpdateServiceDetails={onUpdateServiceDetails}
            />
          )}
          {activeTab === 'cities' && (
            <AdminCities
              cities={cities}
              onAddCity={onAddCity}
              onUpdateCity={onUpdateCity}
              onDeleteCity={onDeleteCity}
              onAddVenue={onAddCityVenue}
              onUpdateVenue={onUpdateCityVenue}
              onDeleteVenue={onDeleteCityVenue}
            />
          )}
          {activeTab === 'travel' && (
            <AdminTravel
              destinations={destinations}
              customizations={customizations}
              onUploadImage={onUploadTravelImage}
              onAddDestination={onAddDestination}
              onUpdateDestination={onUpdateDestination}
              onDeleteDestination={onDeleteDestination}
              onAddPackage={onAddDestinationPackage}
              onUpdatePackage={onUpdateDestinationPackage}
              onDeletePackage={onDeleteDestinationPackage}
              onReviewCustomization={onReviewCustomization}
            />
          )}
          {activeTab === 'concerts' && (
            <AdminConcerts
              concerts={concerts}
              onUpdateConcertPrices={onUpdateConcertPrices}
              onUpdateConcert={onUpdateConcert}
              onDeleteConcert={onDeleteConcert}
              onAddConcert={onAddConcert}
              onUploadImage={onUploadServiceImage}
            />
          )}
          {activeTab === 'scanner' && (
            <AdminQRScanner
              tickets={tickets}
              bookings={bookings}
              scanLogs={scanLogs}
              onVerifyTicket={onVerifyTicket}
            />
          )}
          {activeTab === 'office' && (
            <AdminOffice
              officeSettings={officeSettings}
              onSaveOffice={onSaveOffice}
            />
          )}
          {activeTab === 'inquiries' && (
            <AdminInquiries
              inquiries={inquiries}
              onUpdateStatus={onUpdateInquiryStatus}
              onDeleteInquiry={onDeleteInquiry}
            />
          )}
        </main>
      </div>
    </div>
  );
}
