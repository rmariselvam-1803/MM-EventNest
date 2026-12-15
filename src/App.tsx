/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import type {
  Booking,
  BookingStatus,
  ConcertEvent,
  ContactInquiry,
  OfficeSettings,
  RoutePage,
  ScanLogEntry,
  SeatZone,
  ServiceCustomizationRequest,
  ServiceId,
  ServiceItem,
  ServicePlan,
  TicketOrder,
  ToastMessage,
  TravelAccommodationTier,
  TravelCustomizationRequest,
  TravelDestination,
  TravelTransportPreference,
} from './types';
import { INITIAL_SERVICES } from './data/mockData';
import { INITIAL_TRAVEL_DESTINATIONS } from '../server/travelSeed';
import type { ScanVerificationResult } from './utils/bookingLogic';
import {
  AdminUnauthorizedError,
  BackendUnavailableError,
  cancelCustomerBooking,
  createAdminConcert,
  createAdminDestination,
  createAdminDestinationPackage,
  createAdminServiceAddon,
  createAdminServicePlan,
  createContactInquiry,
  createCustomerBooking,
  createServiceCustomization,
  createTravelCustomization,
  deleteAdminBooking,
  deleteAdminConcert,
  deleteAdminDestination,
  deleteAdminDestinationPackage,
  deleteAdminInquiry,
  deleteAdminServiceAddon,
  deleteAdminServicePlan,
  fetchAdminDashboard,
  fetchAdminSession,
  fetchStorefront,
  loginAdmin,
  logoutAdmin,
  purchaseConcertTickets,
  reviewAdminServiceCustomization,
  reviewAdminTravelCustomization,
  updateAdminBookingStatus,
  updateAdminConcert,
  updateAdminConcertPrices,
  updateAdminDestination,
  updateAdminDestinationPackage,
  updateAdminInquiryStatus,
  updateAdminOfficeSettings,
  updateAdminServiceAddon,
  updateAdminServiceAvailability,
  updateAdminServicePlan,
  uploadTravelDestinationImage,
  verifyAdminTicket,
} from './utils/adminApi';
import { getPageFromPathname, getPathForPage, normalizePathname } from './utils/routing';
import { DEFAULT_OFFICE_SETTINGS } from './utils/contactInfo';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { FloatingWhatsApp } from './components/FloatingWhatsApp';
import { ToastContainer } from './components/ToastContainer';
import { SkeletonLoader } from './components/SkeletonLoader';
import { HomePage } from './pages/HomePage';
import { ServicesPage } from './pages/ServicesPage';
import { ServiceDetailPage } from './pages/ServiceDetailPage';
import { BookingFormPage } from './pages/BookingFormPage';
import { ConcertsPage } from './pages/ConcertsPage';
import { ConcertSeatSelectionPage } from './pages/ConcertSeatSelectionPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { MyTicketsPage } from './pages/MyTicketsPage';
import { MyBookingsPage } from './pages/MyBookingsPage';
import { AuthPage } from './pages/AuthPage';
import { AboutPage } from './pages/AboutPage';
import { ContactPage, type ContactInquiryPayload } from './pages/ContactPage';
import { AdminLoginPage } from './pages/admin/AdminLoginPage';

const AdminPortal = lazy(() =>
  import('./pages/admin/AdminPortal').then((mod) => ({ default: mod.AdminPortal }))
);

interface AdminAuthState {
  checked: boolean;
  authenticated: boolean;
  username?: string;
}

export default function App() {
  const [currentPage, setCurrentPage] = useState<RoutePage>(() =>
    typeof window !== 'undefined' ? getPageFromPathname(window.location.pathname) : 'home'
  );
  const [isTransitioning, setIsTransitioning] = useState(false);

  const [services, setServices] = useState<ServiceItem[]>(INITIAL_SERVICES);
  const [destinations, setDestinations] = useState<TravelDestination[]>(INITIAL_TRAVEL_DESTINATIONS);
  const [customizations, setCustomizations] = useState<TravelCustomizationRequest[]>([]);
  const [serviceCustomizations, setServiceCustomizations] = useState<ServiceCustomizationRequest[]>([]);
  const [concerts, setConcerts] = useState<ConcertEvent[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [tickets, setTickets] = useState<TicketOrder[]>([]);
  const [inquiries, setInquiries] = useState<ContactInquiry[]>([]);
  const [scanLogs, setScanLogs] = useState<ScanLogEntry[]>([]);
  const [userName, setUserName] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [adminAuth, setAdminAuth] = useState<AdminAuthState>({
    checked: false,
    authenticated: false,
  });
  const [adminLoginError, setAdminLoginError] = useState('');
  const [adminDashboardLoaded, setAdminDashboardLoaded] = useState(false);

  const [selectedServiceId, setSelectedServiceId] = useState<ServiceId>('wedding');
  const [bookingInit, setBookingInit] = useState<{ serviceId: ServiceId; planId?: string }>({
    serviceId: 'wedding',
    planId: 'wed-premium',
  });
  const [selectedConcertId, setSelectedConcertId] = useState<string>('');
  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
  const [officeSettings, setOfficeSettings] = useState<OfficeSettings>(DEFAULT_OFFICE_SETTINGS);

  const addToast = useCallback(
    (type: ToastMessage['type'], title: string, description?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-1), { id, type, title, description }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const syncHistoryUrl = useCallback((page: RoutePage, replace = false) => {
    if (typeof window === 'undefined') return;
    const targetPath = getPathForPage(page);
    if (normalizePathname(window.location.pathname) !== targetPath) {
      if (replace) {
        window.history.replaceState(null, '', targetPath);
      } else {
        window.history.pushState(null, '', targetPath);
      }
    }
  }, []);

  const loadProtectedAdminDashboard = useCallback(async () => {
    try {
      const data = await fetchAdminDashboard();
      setServices(data.services);
      setDestinations(data.destinations ?? []);
      setCustomizations(data.customizations ?? []);
      setServiceCustomizations(data.serviceCustomizations ?? []);
      setConcerts(data.concerts);
      setBookings(data.bookings);
      setTickets(data.tickets);
      setInquiries(data.inquiries ?? []);
      setScanLogs(data.scanLogs);
      if (data.officeSettings) {
        setOfficeSettings(data.officeSettings);
      }
      setAdminDashboardLoaded(true);
      return true;
    } catch (err) {
      setAdminDashboardLoaded(false);
      if (err instanceof AdminUnauthorizedError) {
        setAdminAuth({ checked: true, authenticated: false });
        setScanLogs([]);
        setAdminLoginError('Please log in to access the admin dashboard.');
        setCurrentPage('admin-login');
        syncHistoryUrl('admin-login', true);
      } else {
        addToast('error', 'Failed to Load Dashboard', 'Unable to connect to the backend server.');
      }
      return false;
    }
  }, [addToast, syncHistoryUrl]);

  const verifyAdminRouteAccess = useCallback(
    async (targetPage: RoutePage) => {
      if (targetPage !== 'admin' && targetPage !== 'admin-login') {
        return;
      }

      try {
        const session = await fetchAdminSession();
        if (session.authenticated) {
          setAdminAuth({
            checked: true,
            authenticated: true,
            username: session.username,
          });
          setAdminLoginError('');
          if (targetPage === 'admin-login') {
            setCurrentPage('admin');
            syncHistoryUrl('admin', true);
          }
          await loadProtectedAdminDashboard();
        } else {
          setAdminAuth({ checked: true, authenticated: false });
          setAdminDashboardLoaded(false);
          setScanLogs([]);
          if (targetPage === 'admin') {
            setCurrentPage('admin-login');
            syncHistoryUrl('admin-login', true);
          }
        }
      } catch {
        setAdminAuth({ checked: true, authenticated: false });
        setAdminDashboardLoaded(false);
        if (targetPage === 'admin') {
          setCurrentPage('admin-login');
          syncHistoryUrl('admin-login', true);
        }
      }
    },
    [loadProtectedAdminDashboard, syncHistoryUrl]
  );

  const refreshStorefront = useCallback(async () => {
    try {
      const data = await fetchStorefront();
      if (
        Array.isArray(data.services) &&
        Array.isArray(data.concerts) &&
        Array.isArray(data.bookings) &&
        Array.isArray(data.tickets)
      ) {
        setServices(data.services);
        if (Array.isArray(data.destinations)) {
          setDestinations(data.destinations);
        }
        setConcerts(data.concerts);
        setBookings(data.bookings);
        setTickets(data.tickets);
        if (data.officeSettings) {
          setOfficeSettings(data.officeSettings);
        }
      }
    } catch {
      // Fallback smoothly if offline or static hosting
    }
  }, []);

  // Sync storefront state from backend on mount and whenever returning to a public tab
  useEffect(() => {
    void refreshStorefront();
    const handleSyncOnFocus = () => {
      if (document.visibilityState === 'visible') {
        void refreshStorefront();
      }
    };
    window.addEventListener('focus', handleSyncOnFocus);
    document.addEventListener('visibilitychange', handleSyncOnFocus);
    return () => {
      window.removeEventListener('focus', handleSyncOnFocus);
      document.removeEventListener('visibilitychange', handleSyncOnFocus);
    };
  }, [refreshStorefront]);

  // Verify admin session whenever visiting /admin or /admin/login
  useEffect(() => {
    if (currentPage === 'admin' && !(adminAuth.checked && adminAuth.authenticated && adminDashboardLoaded)) {
      void verifyAdminRouteAccess('admin');
    } else if (currentPage === 'admin-login' && !adminAuth.checked) {
      void verifyAdminRouteAccess('admin-login');
    }
  }, [adminAuth.authenticated, adminAuth.checked, adminDashboardLoaded, currentPage, verifyAdminRouteAccess]);

  // Listen to browser Back/Forward & bfcache restore so logout cannot be bypassed via history
  useEffect(() => {
    const handleLocationSync = () => {
      const nextPage = getPageFromPathname(window.location.pathname);
      setCurrentPage(nextPage);
      if (nextPage === 'admin' || nextPage === 'admin-login') {
        void verifyAdminRouteAccess(nextPage);
      }
    };

    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        handleLocationSync();
      }
    };

    window.addEventListener('popstate', handleLocationSync);
    window.addEventListener('pageshow', handlePageShow);
    return () => {
      window.removeEventListener('popstate', handleLocationSync);
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, [verifyAdminRouteAccess]);

  const navigateTo = useCallback(
    (page: RoutePage, withSkeleton = false) => {
      const resolvedPage =
        page === 'admin' && !adminAuth.authenticated ? 'admin-login' : page;

      window.scrollTo({ top: 0, behavior: 'smooth' });
      syncHistoryUrl(resolvedPage, false);
      if (resolvedPage !== 'admin' && resolvedPage !== 'admin-login') {
        void refreshStorefront();
      }

      if (withSkeleton) {
        setIsTransitioning(true);
        setCurrentPage(resolvedPage);
        window.setTimeout(() => setIsTransitioning(false), 180);
      } else {
        setCurrentPage(resolvedPage);
      }
    },
    [adminAuth.authenticated, refreshStorefront, syncHistoryUrl]
  );

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [currentPage]);

  const handleAdminApiError = useCallback(
    (err: unknown, fallbackTitle: string) => {
      if (err instanceof AdminUnauthorizedError) {
        setAdminAuth({ checked: true, authenticated: false });
        setAdminDashboardLoaded(false);
        setScanLogs([]);
        setAdminLoginError('Your session expired. Please log in again.');
        setCurrentPage('admin-login');
        syncHistoryUrl('admin-login', true);
        addToast('warning', 'Session Expired', 'Please sign in again to continue.');
        return;
      }
      const message = err instanceof Error ? err.message : 'Please try again.';
      addToast('error', fallbackTitle, message);
    },
    [addToast, syncHistoryUrl]
  );

  const handleSelectService = (serviceId: ServiceId) => {
    setSelectedServiceId(serviceId);
    navigateTo('service-detail', true);
  };

  const handleStartBooking = (serviceId: ServiceId, planId?: string) => {
    setBookingInit({ serviceId, planId });
    navigateTo('book');
  };

  const handleCompleteBooking = async (newBooking: Booking) => {
    try {
      const { booking } = await createCustomerBooking(newBooking);
      setBookings((prev) => [booking, ...prev]);
      addToast(
        'success',
        'Event Booking Reserved',
        `${booking.id} — 30% advance recorded for ${booking.serviceTitle}.`
      );
    } catch {
      setBookings((prev) => [newBooking, ...prev]);
      addToast(
        'success',
        'Event Booking Reserved',
        `${newBooking.id} — 30% advance recorded for ${newBooking.serviceTitle}.`
      );
    }
  };

  const handleCancelCustomerBooking = async (bookingId: string) => {
    try {
      const { booking } = await cancelCustomerBooking(bookingId);
      setBookings((prev) => prev.map((b) => (b.id === bookingId ? booking : b)));
      addToast('warning', 'Booking Cancelled', `Reservation ${bookingId} marked as cancelled.`);
    } catch (err) {
      if (err instanceof BackendUnavailableError) {
        setBookings((prev) =>
          prev.map((b) => (b.id === bookingId ? { ...b, status: 'cancelled' } : b))
        );
        addToast('warning', 'Booking Cancelled', `Reservation ${bookingId} marked as cancelled.`);
        return;
      }
      const message = err instanceof Error ? err.message : 'Could not cancel booking.';
      addToast('error', 'Cancellation Failed', message);
    }
  };

  const handleUpdateBookingStatus = async (bookingId: string, status: BookingStatus) => {
    try {
      const { booking } = await updateAdminBookingStatus(bookingId, status);
      setBookings((prev) => prev.map((b) => (b.id === bookingId ? booking : b)));
      addToast(
        status === 'confirmed' ? 'success' : 'warning',
        status === 'confirmed' ? 'Booking Confirmed' : 'Booking Cancelled',
        `Reservation ${bookingId} marked as ${status}.`
      );
    } catch (err) {
      handleAdminApiError(err, 'Unable to Update Booking');
    }
  };

  const handleDeleteBooking = async (bookingId: string) => {
    try {
      await deleteAdminBooking(bookingId);
      setBookings((prev) => prev.filter((b) => b.id !== bookingId));
      addToast('info', 'Booking Deleted', `Reservation ${bookingId} removed.`);
    } catch (err) {
      handleAdminApiError(err, 'Unable to Delete Booking');
    }
  };

  const handleSelectConcert = (concertId: string) => {
    setSelectedConcertId(concertId);
    setSelectedSeatIds([]);
    navigateTo('concert-seats', true);
  };

  const handleToggleSeat = (seatId: string) => {
    setSelectedSeatIds((prev) => {
      if (prev.includes(seatId)) {
        return prev.filter((id) => id !== seatId);
      }
      if (prev.length >= 8) {
        addToast('warning', 'Seat Limit Reached', 'You can select up to 8 seats per transaction.');
        return prev;
      }
      return [...prev, seatId];
    });
  };

  const handleCompleteTicketPurchase = async (order: TicketOrder) => {
    try {
      const res = await purchaseConcertTickets(order);
      setTickets((prev) => [res.order, ...prev]);
      setConcerts((prev) => prev.map((c) => (c.id === res.concert.id ? res.concert : c)));
      setSelectedSeatIds([]);
      addToast(
        'success',
        'Concert Tickets Issued',
        `Pass ${res.order.ticketCode} for seats ${res.order.seatIds.join(', ')} is ready.`
      );
      navigateTo('my-tickets');
    } catch (err) {
      if (err instanceof BackendUnavailableError) {
        setTickets((prev) => [order, ...prev]);
        setConcerts((prev) =>
          prev.map((c) => {
            if (c.id !== order.concertId) return c;
            const bookedNow = new Set(order.seatIds);
            return {
              ...c,
              seats: c.seats.map((s) =>
                bookedNow.has(s.id) ? { ...s, status: 'booked' as const } : s
              ),
            };
          })
        );
        setSelectedSeatIds([]);
        addToast(
          'success',
          'Concert Tickets Issued',
          `Pass ${order.ticketCode} for seats ${order.seatIds.join(', ')} is ready.`
        );
        navigateTo('my-tickets');
        return;
      }
      const message = err instanceof Error ? err.message : 'Unable to complete purchase.';
      addToast('error', 'Ticket Purchase Failed', message);
    }
  };

  const handleAddServicePlan = async (
    serviceId: ServiceId,
    plan: {
      name: string;
      subtitle?: string;
      price: number;
      description: string;
      features?: string[];
      isPopular?: boolean;
    }
  ) => {
    try {
      const { service } = await createAdminServicePlan(serviceId, plan);
      setServices((prev) => prev.map((svc) => (svc.id === serviceId ? service : svc)));
      addToast('success', 'Service Plan Added', `${plan.name} plan is now live.`);
    } catch (err) {
      handleAdminApiError(err, 'Unable to Add Service Plan');
    }
  };

  const handleUpdateServicePlan = async (serviceId: ServiceId, updatedPlan: ServicePlan) => {
    try {
      const { service } = await updateAdminServicePlan(serviceId, updatedPlan);
      setServices((prev) => prev.map((svc) => (svc.id === serviceId ? service : svc)));
      addToast('success', 'Service Plan Updated', `${updatedPlan.name} plan changes are live.`);
    } catch (err) {
      handleAdminApiError(err, 'Unable to Update Service Plan');
    }
  };

  const handleDeleteServicePlan = async (serviceId: ServiceId, planId: string) => {
    try {
      const { service } = await deleteAdminServicePlan(serviceId, planId);
      setServices((prev) => prev.map((svc) => (svc.id === serviceId ? service : svc)));
      addToast('info', 'Service Plan Deleted', 'Plan removed from storefront.');
    } catch (err) {
      handleAdminApiError(err, 'Unable to Delete Service Plan');
    }
  };

  const handleAddServiceAddon = async (
    serviceId: ServiceId,
    addon: {
      name: string;
      description?: string;
      price?: number | null;
      unitLabel?: string;
      requiresQuote?: boolean;
      available?: boolean;
    }
  ) => {
    try {
      const { service } = await createAdminServiceAddon(serviceId, addon);
      setServices((prev) => prev.map((svc) => (svc.id === serviceId ? service : svc)));
      addToast('success', 'Additional Service Added', `${addon.name} synced to storefront.`);
    } catch (err) {
      handleAdminApiError(err, 'Unable to Add Additional Service');
    }
  };

  const handleUpdateServiceAddon = async (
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
  ) => {
    try {
      const { service } = await updateAdminServiceAddon(serviceId, addonId, updates);
      setServices((prev) => prev.map((svc) => (svc.id === serviceId ? service : svc)));
      addToast('success', 'Additional Service Updated', 'Changes synced to database and storefront.');
    } catch (err) {
      handleAdminApiError(err, 'Unable to Update Additional Service');
    }
  };

  const handleDeleteServiceAddon = async (serviceId: ServiceId, addonId: string) => {
    try {
      const { service } = await deleteAdminServiceAddon(serviceId, addonId);
      setServices((prev) => prev.map((svc) => (svc.id === serviceId ? service : svc)));
      addToast('info', 'Additional Service Removed', 'Item deleted from database.');
    } catch (err) {
      handleAdminApiError(err, 'Unable to Delete Additional Service');
    }
  };

  const handleUpdateServiceAvailability = async (
    serviceId: ServiceId,
    updates: { availabilityStatus?: string; availabilityNote?: string; disclaimer?: string }
  ) => {
    try {
      const { service } = await updateAdminServiceAvailability(serviceId, updates);
      setServices((prev) => prev.map((svc) => (svc.id === serviceId ? service : svc)));
      addToast('success', 'Availability Saved', `${service.shortTitle} status updated.`);
    } catch (err) {
      handleAdminApiError(err, 'Unable to Update Availability');
    }
  };

  const handleSubmitServiceCustomization = async (input: {
    serviceId: ServiceId;
    planId: string;
    eventDate: string;
    location: string;
    expectedGuests: number;
    eventType?: string;
    coverageDuration?: string;
    requestedArtistOrDirector?: string;
    selectedAddonIds?: string[];
    customNotes?: string;
    customerName: string;
    customerEmail: string;
    customerPhone: string;
  }): Promise<ServiceCustomizationRequest> => {
    const { request } = await createServiceCustomization(input);
    setServiceCustomizations((prev) => [request, ...prev]);
    addToast(
      'success',
      request.requiresAdminApproval ? 'Quotation Request Submitted' : 'Custom Request Submitted',
      `${request.id} — ${request.serviceTitle} (${request.planName})`
    );
    return request;
  };

  const handleReviewServiceCustomization = async (
    id: string,
    status: 'approved' | 'rejected',
    quotedPrice?: number,
    adminNote?: string
  ) => {
    try {
      const { request } = await reviewAdminServiceCustomization(id, status, quotedPrice, adminNote);
      setServiceCustomizations((prev) => prev.map((r) => (r.id === id ? request : r)));
      addToast(
        status === 'approved' ? 'success' : 'warning',
        status === 'approved' ? 'Quotation Approved' : 'Quotation Rejected',
        `Request ${id} updated in database.`
      );
    } catch (err) {
      handleAdminApiError(err, 'Unable to Update Quotation');
    }
  };

  const handleUpdateConcertPrices = async (
    concertId: string,
    tierPrices: Record<SeatZone, number>
  ) => {
    try {
      const { concert } = await updateAdminConcertPrices(concertId, tierPrices);
      setConcerts((prev) => prev.map((c) => (c.id === concertId ? concert : c)));
      addToast('success', 'Ticket Pricing Updated', 'New VIP, Gold, and Regular prices applied.');
    } catch (err) {
      handleAdminApiError(err, 'Unable to Update Concert Pricing');
    }
  };

  const handleUpdateConcert = async (
    concertId: string,
    updates: {
      title: string;
      artist: string;
      date: string;
      city: string;
      venue: string;
    }
  ) => {
    try {
      const { concert } = await updateAdminConcert(concertId, updates);
      setConcerts((prev) => prev.map((c) => (c.id === concertId ? concert : c)));
      addToast('success', 'Concert Updated', `${concert.title} changes are live.`);
    } catch (err) {
      handleAdminApiError(err, 'Unable to Update Concert');
    }
  };

  const handleDeleteConcert = async (concertId: string) => {
    try {
      await deleteAdminConcert(concertId);
      setConcerts((prev) => prev.filter((c) => c.id !== concertId));
      addToast('info', 'Concert Deleted', 'Concert removed from storefront.');
    } catch (err) {
      handleAdminApiError(err, 'Unable to Delete Concert');
    }
  };

  const handleAddConcert = async (concert: ConcertEvent) => {
    try {
      const { concert: created } = await createAdminConcert({
        title: concert.title,
        artist: concert.artist,
        date: concert.date,
        city: concert.city,
        venue: concert.venue,
      });
      setConcerts((prev) => [created, ...prev]);
      addToast('success', 'Concert Published', `${created.title} is now open for seat booking.`);
    } catch (err) {
      handleAdminApiError(err, 'Unable to Publish Concert');
    }
  };

  const handleSendContactInquiry = async (payload: ContactInquiryPayload) => {
    try {
      const { inquiry } = await createContactInquiry(payload);
      setInquiries((prev) => [inquiry, ...prev]);
    } catch {
      // Static fallback still confirms receipt to user
    }
    addToast(
      'success',
      'Concierge Inquiry Received',
      `Thank you ${payload.name} — our ${payload.topic} director will contact you shortly.`
    );
  };

  const handleUpdateInquiryStatus = async (id: string, status: 'new' | 'resolved') => {
    try {
      const { inquiry } = await updateAdminInquiryStatus(id, status);
      setInquiries((prev) => prev.map((i) => (i.id === id ? inquiry : i)));
      addToast('success', 'Inquiry Updated', `Marked as ${status}.`);
    } catch (err) {
      handleAdminApiError(err, 'Unable to Update Inquiry');
    }
  };

  const handleDeleteInquiry = async (id: string) => {
    try {
      await deleteAdminInquiry(id);
      setInquiries((prev) => prev.filter((i) => i.id !== id));
      addToast('info', 'Inquiry Deleted', `Inquiry ${id} removed.`);
    } catch (err) {
      handleAdminApiError(err, 'Unable to Delete Inquiry');
    }
  };

  // --- Travel Destinations, Packages & Customizations Handlers ---
  const handleSubmitTravelCustomization = async (input: {
    destinationId: string;
    packageId: string;
    travellers: number;
    accommodation: TravelAccommodationTier;
    transportation: TravelTransportPreference;
    additionalSightseeing: string;
    preferredDate: string;
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    notes?: string;
  }): Promise<TravelCustomizationRequest> => {
    const { request } = await createTravelCustomization(input);
    setCustomizations((prev) => [request, ...prev]);
    addToast(
      'success',
      request.requiresAdminApproval ? 'Quotation Request Submitted' : 'Custom Package Submitted',
      `${request.id} — ${request.destinationName} (${request.packageName})`
    );
    return request;
  };

  const handleUploadTravelImage = async (dataUrl: string): Promise<string> => {
    try {
      const { imageUrl } = await uploadTravelDestinationImage(dataUrl);
      addToast('success', 'Image Uploaded', 'Destination image uploaded successfully.');
      return imageUrl;
    } catch (err) {
      handleAdminApiError(err, 'Image Upload Failed');
      throw err;
    }
  };

  const handleAddDestination = async (input: {
    name: string;
    duration: string;
    region?: string;
    tagline?: string;
    description?: string;
    image?: string;
  }) => {
    try {
      const { destination } = await createAdminDestination(input);
      setDestinations((prev) => [...prev, destination]);
      addToast('success', 'Destination Added', `${destination.name} is now live.`);
    } catch (err) {
      handleAdminApiError(err, 'Unable to Add Destination');
    }
  };

  const handleUpdateDestination = async (
    id: string,
    updates: {
      name?: string;
      duration?: string;
      region?: string;
      tagline?: string;
      description?: string;
      image?: string;
    }
  ) => {
    try {
      const { destination } = await updateAdminDestination(id, updates);
      setDestinations((prev) => prev.map((d) => (d.id === id ? destination : d)));
      addToast('success', 'Destination Updated', `${destination.name} changes are live.`);
    } catch (err) {
      handleAdminApiError(err, 'Unable to Update Destination');
    }
  };

  const handleDeleteDestination = async (id: string) => {
    try {
      await deleteAdminDestination(id);
      setDestinations((prev) => prev.filter((d) => d.id !== id));
      addToast('info', 'Destination Removed', 'Destination deleted from storefront.');
    } catch (err) {
      handleAdminApiError(err, 'Unable to Delete Destination');
    }
  };

  const handleAddDestinationPackage = async (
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
  ) => {
    try {
      const { destination } = await createAdminDestinationPackage(destId, pkg);
      setDestinations((prev) => prev.map((d) => (d.id === destId ? destination : d)));
      addToast('success', 'Package Added', `${pkg.name} package added to ${destination.name}.`);
    } catch (err) {
      handleAdminApiError(err, 'Unable to Add Package');
    }
  };

  const handleUpdateDestinationPackage = async (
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
  ) => {
    try {
      const { destination } = await updateAdminDestinationPackage(destId, pkgId, updates);
      setDestinations((prev) => prev.map((d) => (d.id === destId ? destination : d)));
      addToast('success', 'Package Updated', `${destination.name} package pricing updated.`);
    } catch (err) {
      handleAdminApiError(err, 'Unable to Update Package');
    }
  };

  const handleDeleteDestinationPackage = async (destId: string, pkgId: string) => {
    try {
      const { destination } = await deleteAdminDestinationPackage(destId, pkgId);
      setDestinations((prev) => prev.map((d) => (d.id === destId ? destination : d)));
      addToast('info', 'Package Deleted', `Package removed from ${destination.name}.`);
    } catch (err) {
      handleAdminApiError(err, 'Unable to Delete Package');
    }
  };

  const handleReviewCustomization = async (
    id: string,
    status: 'approved' | 'rejected',
    quotedPrice?: number,
    adminNote?: string
  ) => {
    try {
      const { request } = await reviewAdminTravelCustomization(id, status, quotedPrice, adminNote);
      setCustomizations((prev) => prev.map((c) => (c.id === id ? request : c)));
      addToast(
        status === 'approved' ? 'success' : 'warning',
        status === 'approved' ? 'Quotation Approved' : 'Quotation Rejected',
        `Request ${id} marked as ${status}.`
      );
    } catch (err) {
      handleAdminApiError(err, 'Unable to Update Quotation');
    }
  };

  const handleSaveOffice = async (updates: Partial<OfficeSettings>) => {
    try {
      const { officeSettings: saved } = await updateAdminOfficeSettings(updates);
      setOfficeSettings(saved);
      addToast(
        'success',
        'Office Location Saved',
        `Updated public studio location to ${saved.address}.`
      );
    } catch (err) {
      handleAdminApiError(err, 'Unable to Save Office Location');
      throw err;
    }
  };

  const handleVerifyTicket = async (rawCode: string): Promise<ScanVerificationResult> => {
    try {
      const data = await verifyAdminTicket(rawCode);
      setTickets(data.tickets);
      if (Array.isArray(data.bookings)) {
        setBookings(data.bookings);
      }
      setScanLogs(data.scanLogs);

      if (data.result.status === 'allowed' && data.result.ticket) {
        addToast('success', 'Entry Allowed', `${data.result.ticket.holderName} checked in.`);
      } else if (data.result.status === 'allowed' && data.result.booking) {
        addToast(
          'success',
          'Booking Pass Verified',
          `${data.result.booking.customerName} (${data.result.booking.serviceTitle}) checked in.`
        );
      } else if (data.result.status === 'already_used') {
        addToast('error', 'Already Used', `Pass ${rawCode.toUpperCase()} was checked in previously.`);
      } else {
        addToast('warning', 'Invalid Pass', 'No matching concert ticket or event booking found.');
      }
      return data.result;
    } catch (err) {
      handleAdminApiError(err, 'Pass Verification Failed');
      return {
        status: 'not_found',
        message: 'Unable to verify pass with backend server.',
      };
    }
  };

  const handleAdminLoginSuccess = async (username: string) => {
    setAdminAuth({ checked: true, authenticated: true, username });
    setAdminLoginError('');
    const loaded = await loadProtectedAdminDashboard();
    if (loaded) {
      syncHistoryUrl('admin', true);
      setCurrentPage('admin');
      addToast('success', 'Admin Session Verified', `Signed in as ${username}.`);
    }
  };

  const handleAdminLogout = async () => {
    await logoutAdmin().catch(() => {});
    setAdminAuth({ checked: true, authenticated: false });
    setAdminDashboardLoaded(false);
    setScanLogs([]);
    setAdminLoginError('');
    syncHistoryUrl('admin-login', true);
    setCurrentPage('admin-login');
    addToast('info', 'Logged Out', 'Your admin session has been securely closed.');
  };

  const activeService = services.find((s) => s.id === selectedServiceId) || services[0];
  const activeConcert = concerts.find((c) => c.id === selectedConcertId) || concerts[0];

  if (currentPage === 'admin-login') {
    return (
      <>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        <AdminLoginPage
          onSubmitCredentials={loginAdmin}
          onLoginSuccess={handleAdminLoginSuccess}
          onBackToSite={() => navigateTo('home')}
          initialError={adminLoginError}
        />
      </>
    );
  }

  if (currentPage === 'admin') {
    if (!adminAuth.checked || !adminAuth.authenticated || !adminDashboardLoaded) {
      return (
        <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6">
          <ToastContainer toasts={toasts} onDismiss={dismissToast} />
          <div className="bg-white rounded-3xl p-8 luxury-shadow border border-[#1E1B4B]/10 text-center space-y-3 max-w-sm w-full">
            <div className="w-10 h-10 rounded-full border-2 border-[#1E1B4B]/20 border-t-[#F5B841] animate-spin mx-auto" />
            <p className="font-serif text-lg font-semibold text-[#1E1B4B]">
              Verifying Admin Session
            </p>
            <p className="text-xs text-[#64748B]">
              Confirming backend authorization before opening the dashboard...
            </p>
          </div>
        </div>
      );
    }

    return (
      <>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        <Suspense
          fallback={
            <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6">
              <p className="text-sm font-medium text-[#1E1B4B]">Loading Admin Console…</p>
            </div>
          }
        >
          <AdminPortal
            bookings={bookings}
            services={services}
            destinations={destinations}
            customizations={customizations}
            serviceCustomizations={serviceCustomizations}
            concerts={concerts}
            tickets={tickets}
            inquiries={inquiries}
            scanLogs={scanLogs}
            officeSettings={officeSettings}
            adminUsername={adminAuth.username}
            onSaveOffice={handleSaveOffice}
            onUpdateBookingStatus={handleUpdateBookingStatus}
            onDeleteBooking={handleDeleteBooking}
            onAddServicePlan={handleAddServicePlan}
            onUpdateServicePlan={handleUpdateServicePlan}
            onDeleteServicePlan={handleDeleteServicePlan}
            onAddServiceAddon={handleAddServiceAddon}
            onUpdateServiceAddon={handleUpdateServiceAddon}
            onDeleteServiceAddon={handleDeleteServiceAddon}
            onUpdateServiceAvailability={handleUpdateServiceAvailability}
            onReviewServiceCustomization={handleReviewServiceCustomization}
            onUploadTravelImage={handleUploadTravelImage}
            onAddDestination={handleAddDestination}
            onUpdateDestination={handleUpdateDestination}
            onDeleteDestination={handleDeleteDestination}
            onAddDestinationPackage={handleAddDestinationPackage}
            onUpdateDestinationPackage={handleUpdateDestinationPackage}
            onDeleteDestinationPackage={handleDeleteDestinationPackage}
            onReviewCustomization={handleReviewCustomization}
            onUpdateConcertPrices={handleUpdateConcertPrices}
            onUpdateConcert={handleUpdateConcert}
            onDeleteConcert={handleDeleteConcert}
            onAddConcert={handleAddConcert}
            onVerifyTicket={handleVerifyTicket}
            onUpdateInquiryStatus={handleUpdateInquiryStatus}
            onDeleteInquiry={handleDeleteInquiry}
            onExitAdmin={() => navigateTo('home')}
            onLogout={handleAdminLogout}
          />
        </Suspense>
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] text-[#1E293B]">
      <Navbar
        currentPage={currentPage}
        onNavigate={(page) => navigateTo(page)}
        userName={userName}
        bookingsCount={bookings.length}
        ticketsCount={tickets.length}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      <main className="flex-1">
        {isTransitioning ? (
          <SkeletonLoader
            variant={currentPage === 'service-detail' ? 'detail' : 'grid'}
          />
        ) : (
          <>
            {currentPage === 'home' && (
              <HomePage
                services={services}
                destinations={destinations}
                concerts={concerts}
                activeBookingsCount={bookings.filter((b) => b.status !== 'cancelled').length}
                bookedSeatsCount={tickets.reduce((sum, t) => sum + t.seatIds.length, 0)}
                onNavigate={(page) => navigateTo(page)}
                onSelectService={handleSelectService}
                onSelectConcert={handleSelectConcert}
                onStartBooking={handleStartBooking}
              />
            )}

            {currentPage === 'services' && (
              <ServicesPage
                services={services}
                destinations={destinations}
                onSelectService={handleSelectService}
                onStartBooking={handleStartBooking}
              />
            )}

            {currentPage === 'service-detail' && (
              <ServiceDetailPage
                service={activeService}
                destinations={destinations}
                onBack={() => navigateTo('services')}
                onBookPlan={handleStartBooking}
                onNavigate={(page) => navigateTo(page)}
                onSubmitTravelCustomization={handleSubmitTravelCustomization}
                onSubmitServiceCustomization={handleSubmitServiceCustomization}
              />
            )}

            {currentPage === 'book' && (
              <BookingFormPage
                services={services}
                destinations={destinations}
                initialServiceId={bookingInit.serviceId}
                initialPlanId={bookingInit.planId}
                onCompleteBooking={handleCompleteBooking}
                onNavigate={(page) => navigateTo(page)}
              />
            )}

            {currentPage === 'concerts' && (
              <ConcertsPage
                concerts={concerts}
                onSelectConcert={handleSelectConcert}
              />
            )}

            {currentPage === 'concert-seats' &&
              (activeConcert ? (
                <ConcertSeatSelectionPage
                  concert={activeConcert}
                  selectedSeatIds={selectedSeatIds}
                  onToggleSeat={handleToggleSeat}
                  onClearSeats={() => setSelectedSeatIds([])}
                  onBack={() => navigateTo('concerts')}
                  onProceedToCheckout={() => navigateTo('checkout')}
                />
              ) : (
                <ConcertsPage
                  concerts={concerts}
                  onSelectConcert={handleSelectConcert}
                />
              ))}

            {currentPage === 'checkout' &&
              (activeConcert ? (
                <CheckoutPage
                  concert={activeConcert}
                  selectedSeatIds={selectedSeatIds}
                  onBackToSeats={() => navigateTo('concert-seats')}
                  onCompletePurchase={handleCompleteTicketPurchase}
                />
              ) : (
                <ConcertsPage
                  concerts={concerts}
                  onSelectConcert={handleSelectConcert}
                />
              ))}

            {currentPage === 'my-tickets' && (
              <MyTicketsPage
                tickets={tickets}
                onNavigate={(page) => navigateTo(page)}
                onCopyCode={(code) => {
                  if (navigator.clipboard?.writeText) {
                    navigator.clipboard.writeText(code).catch(() => {});
                  }
                  addToast(
                    'info',
                    'Ticket Code Copied',
                    `${code} copied — present this code at the concert venue gate.`
                  );
                }}
              />
            )}

            {currentPage === 'my-bookings' && (
              <MyBookingsPage
                bookings={bookings}
                onCancelBooking={handleCancelCustomerBooking}
                onNavigate={(page) => navigateTo(page)}
              />
            )}

            {currentPage === 'auth' && (
              <AuthPage
                onSuccessAuth={(name, mode) => {
                  setUserName(name);
                  addToast(
                    'success',
                    mode === 'login' ? `Welcome back, ${name}` : `Account created for ${name}`,
                    'Your MM EventNest client lounge is ready.'
                  );
                  navigateTo('home');
                }}
              />
            )}

            {currentPage === 'about' && (
              <AboutPage
                onNavigate={(page) => navigateTo(page)}
                stats={{
                  bookingsCount: bookings.length,
                  seatsCount: tickets.reduce((sum, t) => sum + t.seatIds.length, 0),
                  concertsCount: concerts.length,
                  servicesCount: services.length,
                }}
              />
            )}

            {currentPage === 'contact' && (
              <ContactPage
                officeSettings={officeSettings}
                onSendInquiry={handleSendContactInquiry}
              />
            )}
          </>
        )}
      </main>

      <Footer
        onNavigate={(page) => navigateTo(page)}
        onSelectService={handleSelectService}
        officeSettings={officeSettings}
      />

      <FloatingWhatsApp
        onSendQuickMessage={(msg) =>
          addToast(
            'success',
            'WhatsApp Concierge Notified',
            `Message sent: "${msg.slice(0, 60)}${msg.length > 60 ? '…' : ''}"`
          )
        }
      />
    </div>
  );
}
