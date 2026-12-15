export type ServiceId =
  | 'wedding'
  | 'travel'
  | 'concert'
  | 'party'
  | 'photography';

export type SeatZone = 'vip' | 'gold' | 'regular';

export type BookingStatus = 'confirmed' | 'pending' | 'cancelled';

export type AdminTab =
  | 'overview'
  | 'bookings'
  | 'services'
  | 'travel'
  | 'concerts'
  | 'cities'
  | 'scanner'
  | 'office'
  | 'inquiries';

export interface CityVenue {
  id: string;
  name: string;
  type: string;
  address?: string;
}

export interface CityRecord {
  id: string;
  name: string;
  state: string;
  venues: CityVenue[];
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  phone: string;
  createdAt: string;
}

export interface OfficeSettings {
  officeName: string;
  address: string;
  latitude: number;
  longitude: number;
  phone: string;
  email: string;
  hours: string;
  updatedAt: string;
}

export type TravelAccommodationTier = 'budget' | 'standard' | 'luxury';

export type TravelTransportPreference =
  | 'shared-coach'
  | 'private-sedan'
  | 'luxury-suv'
  | 'custom-transfer';

export type TravelQuotationStatus = 'pending_quote' | 'approved' | 'rejected';

export interface TravelPackage {
  id: string;
  name: string;
  subtitle: string;
  price: number;
  duration: string;
  isPopular?: boolean;
  description: string;
  features: string[];
}

export interface TravelDestination {
  id: string;
  name: string;
  duration: string;
  region: string;
  tagline: string;
  description: string;
  image: string;
  packages: TravelPackage[];
}

export interface TravelCustomizationRequest {
  id: string;
  userId?: string;
  destinationId: string;
  destinationName: string;
  packageId: string;
  packageName: string;
  basePackagePrice: number;
  travellers: number;
  accommodation: TravelAccommodationTier;
  transportation: TravelTransportPreference;
  additionalSightseeing: string;
  preferredDate: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  notes?: string;
  estimatedPrice: number | null;
  requiresAdminApproval: boolean;
  quotedPrice?: number;
  adminNote?: string;
  status: TravelQuotationStatus;
  createdAt: string;
}

export interface ContactInquiry {
  id: string;
  name: string;
  email: string;
  phone: string;
  topic: string;
  message: string;
  status: 'new' | 'resolved';
  createdAt: string;
}

export type RoutePage =
  | 'home'
  | 'services'
  | 'service-detail'
  | 'book'
  | 'concerts'
  | 'concert-seats'
  | 'checkout'
  | 'my-tickets'
  | 'my-bookings'
  | 'auth'
  | 'about'
  | 'contact'
  | 'admin-login'
  | 'admin';

export interface ServicePlan {
  id: string;
  name: string;
  subtitle?: string;
  price: number;
  unitLabel: string;
  isPopular?: boolean;
  description: string;
  features: string[];
}

export interface ServiceAddon {
  id: string;
  name: string;
  description?: string;
  price: number | null;
  unitLabel?: string;
  requiresQuote?: boolean;
  available?: boolean;
}

export interface ServiceCustomizationRequest {
  id: string;
  userId?: string;
  serviceId: ServiceId;
  serviceTitle: string;
  planId: string;
  planName: string;
  basePackagePrice: number;
  eventDate: string;
  location: string;
  expectedGuests: number;
  eventType?: string;
  coverageDuration?: string;
  requestedArtistOrDirector?: string;
  selectedAddons: {
    id: string;
    name: string;
    price: number | null;
    requiresQuote: boolean;
  }[];
  additionalChargesTotal: number;
  customNotes: string;
  estimatedPrice: number | null;
  requiresAdminApproval: boolean;
  quotedPrice?: number;
  adminNote?: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  status: TravelQuotationStatus;
  createdAt: string;
}

export interface AudienceTicketTier {
  zone: SeatZone;
  name: string;
  price: number;
  perks: string[];
}

export interface ServiceItem {
  id: ServiceId;
  title: string;
  shortTitle: string;
  category: string;
  tagline: string;
  description: string;
  longDescription: string;
  image: string;
  images?: string[];
  iconName: 'Heart' | 'Compass' | 'Music' | 'Sparkles' | 'Camera';
  isPerPerson?: boolean;
  startingPrice: number;
  disclaimer?: string;
  availabilityStatus?: string;
  availabilityNote?: string;
  additionalServices?: ServiceAddon[];
  plans: ServicePlan[];
  audienceTiers?: AudienceTicketTier[];
}

export interface Seat {
  id: string;
  row: string;
  number: number;
  zone: SeatZone;
  price: number;
  status: 'available' | 'booked';
}

export interface ConcertEvent {
  id: string;
  title: string;
  artist: string;
  genre: string;
  date: string;
  time: string;
  venue: string;
  city: string;
  image: string;
  description: string;
  isFeatured?: boolean;
  tierPrices: Record<SeatZone, number>;
  seats: Seat[];
}

export interface Booking {
  id: string;
  userId?: string;
  serviceId: ServiceId;
  serviceTitle: string;
  planId: string;
  planName: string;
  eventDate: string;
  city: string;
  venue: string;
  guestCount: number;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  notes?: string;
  totalAmount: number;
  additionalCharges?: number;
  selectedAddonIds?: string[];
  selectedAddons?: { id: string; name: string; price: number }[];
  eventType?: string;
  coverageDuration?: string;
  advanceAmount: number;
  status: BookingStatus;
  createdAt: string;
  checkedIn?: boolean;
  checkedInAt?: string;
}

export interface TicketOrder {
  id: string;
  userId?: string;
  ticketCode: string;
  concertId: string;
  concertTitle: string;
  artist: string;
  concertDate: string;
  concertTime: string;
  venue: string;
  city: string;
  image: string;
  seatIds: string[];
  zones: SeatZone[];
  holderName: string;
  holderEmail: string;
  paymentMethod: 'upi' | 'card';
  totalPaid: number;
  purchasedAt: string;
  scanned: boolean;
  scannedAt?: string;
}

export interface ScanLogEntry {
  id: string;
  ticketCode: string;
  passKind?: 'ticket' | 'booking';
  status: 'allowed' | 'already_used' | 'not_found';
  holderName?: string;
  concertTitle?: string;
  seats?: string;
  timestamp: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'warning' | 'error' | 'info';
  title: string;
  description?: string;
}

export interface BookingDraft {
  serviceId: ServiceId;
  planId: string;
  eventDate: string;
  city: string;
  venue: string;
  guestCount: number;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  notes: string;
  selectedAddonIds?: string[];
  eventType?: string;
  coverageDuration?: string;
}

export interface PaymentInput {
  upiId: string;
  cardName: string;
  cardNumber: string;
  cardExpiry: string;
  cardCvv: string;
  holderName: string;
  holderEmail: string;
}

export type PendingAuthAction =
  | { type: 'concert'; concertId: string }
  | { type: 'booking'; serviceId: ServiceId; planId?: string }
  | { type: 'confirm-booking' }
  | { type: 'complete-ticket-checkout' }
  | { type: 'my-tickets' }
  | { type: 'my-bookings' };
