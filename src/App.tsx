/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import type {
  Booking,
  BookingStatus,
  CityRecord,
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
  UserAccount,
} from './types';
import { INITIAL_SERVICES } from './data/mockData';
import { INITIAL_TRAVEL_DESTINATIONS } from '../server/travelSeed';
import { INITIAL_CITIES } from '../server/citySeed';
import type { ScanVerificationResult } from './utils/bookingLogic';
import {
  addAdminServiceImage,
  AdminUnauthorizedError,
  BackendUnavailableError,
  cancelCustomerBooking,
  createAdminCity,
  createAdminCityVenue,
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
  deleteAdminTicket,
  deleteAdminCity,
  deleteAdminCityVenue,
  deleteAdminConcert,
  deleteAdminDestination,
  deleteAdminDestinationPackage,
  deleteAdminInquiry,
  deleteAdminServiceAddon,
  deleteAdminServiceImage,
  deleteAdminServicePlan,
  fetchAdminDashboard,
  fetchAdminSession,
  fetchCustomerOrders,
  fetchCustomerSession,
  fetchStorefront,
  loginAdmin,
  logoutAdmin,
  logoutCustomer,
  purchaseConcertTickets,
  replaceAdminServiceImage,
  reviewAdminServiceCustomization,
  reviewAdminTravelCustomization,
  updateAdminBookingStatus,
  updateAdminCity,
  updateAdminCityVenue,
  updateAdminConcert,
  updateAdminConcertPrices,
  updateAdminDestination,
  updateAdminDestinationPackage,
  updateAdminInquiryStatus,
  updateAdminOfficeSettings,
  updateAdminServiceAddon,
  updateAdminServiceAvailability,
  updateAdminServiceDetails,
  updateAdminServicePlan,
  uploadAdminMediaImage,
  uploadTravelDestinationImage,
  verifyAdminTicket,
} from './utils/adminApi';
import { getPageFromPathname, getPathForPage, normalizePathname } from './utils/routing';
import { DEFAULT_OFFICE_SETTINGS } from './utils/contactInfo';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { FloatingWhatsApp } from './components/FloatingWhatsApp';
import { CustomerAuthModal } from './components/CustomerAuthModal';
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

const AdminPortal = lazy(() =>
  import('./pages/admin/AdminPortal').then((mod) => ({ default: mod.AdminPortal }))
);
const AdminLoginPage = lazy(() =>
  import('./pages/admin/AdminLoginPage').then((mod) => ({ default: mod.AdminLoginPage }))
);

export default function App() {
  const [currentPage, setCurrentPage] = useState<RoutePage>(() =>
    typeof window !== 'undefined' ? getPageFromPathname(window.location.pathname) : 'home'
  );
  const [isTransitioning, setIsTransitioning] = useState(false);

  const [services, setServices] = useState<ServiceItem[]>(INITIAL_SERVICES);
  const [destinations, setDestinations] = useState<TravelDestination[]>(INITIAL_TRAVEL_DESTINATIONS);
  const [cities, setCities] = useState<CityRecord[]>(INITIAL_CITIES);
  const [customizations, setCustomizations] = useState<TravelCustomizationRequest[]>([]);
  const [serviceCustomizations, setServiceCustomizations] = useState<ServiceCustomizationRequest[]>([]);
  const [concerts, setConcerts] = useState<ConcertEvent[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [tickets, setTickets] = useState<TicketOrder[]>([]);
  const [inquiries, setInquiries] = useState<ContactInquiry[]>([]);
  const [scanLogs, setScanLogs] = useState<ScanLogEntry[]>([]);
  const [storeStats, setStoreStats] = useState({ activeBookingsCount: 0, bookedSeatsCount: 0 });

  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [pendingAuthAction, setPendingAuthAction] = useState<{
    contextLabel: string;
    onAuthenticated: (user: UserAccount) => void | Promise<void>;
  } | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [adminAuthChecked, setAdminAuthChecked] = useState(false);
  const [adminAuthenticated, setAdminAuthenticated] = useState(false);
  const [adminUsername, setAdminUsername] = useState<string>('admin');
  const [adminDashboardLoaded, setAdminDashboardLoaded] = useState(false);

  const userName = currentUser?.name ?? null;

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
      if (Array.isArray(data.cities)) {
        setCities(data.cities);
      }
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
      setAdminAuthenticated(true);
      setAdminDashboardLoaded(true);
      return true;
    } catch (err) {
      if (err instanceof AdminUnauthorizedError) {
        setAdminAuthenticated(false);
        setAdminDashboardLoaded(false);
        return false;
      }
      setAdminDashboardLoaded(true);
      return true;
    }
  }, []);

  const verifyAdminRouteAccess = useCallback(
    async (targetPage: RoutePage) => {
      if (targetPage !== 'admin' && targetPage !== 'admin-login') {
        return;
      }
      try {
        const session = await fetchAdminSession();
        setAdminAuthChecked(true);
        if (session.authenticated) {
          setAdminAuthenticated(true);
          setAdminUsername(session.username || 'admin');
          if (targetPage === 'admin-login') {
            setCurrentPage('admin');
            syncHistoryUrl('admin', true);
          }
          await loadProtectedAdminDashboard();
        } else {
          setAdminAuthenticated(false);
          setAdminDashboardLoaded(false);
          if (targetPage === 'admin') {
            setCurrentPage('admin-login');
            syncHistoryUrl('admin-login', true);
          }
        }
      } catch {
        setAdminAuthChecked(true);
        setAdminAuthenticated(false);
      }
    },
    [loadProtectedAdminDashboard, syncHistoryUrl]
  );

  const loadCustomerOrdersForSession = useCallback(async () => {
    try {
      const orders = await fetchCustomerOrders();
      setBookings(orders.bookings ?? []);
      setTickets(orders.tickets ?? []);
      setCustomizations(orders.customizations ?? []);
      setServiceCustomizations(orders.serviceCustomizations ?? []);
    } catch {
      // Keep current list on transient offline error
    }
  }, []);

  const refreshStorefront = useCallback(async () => {
    try {
      const [data, customerSession] = await Promise.all([
        fetchStorefront(),
        fetchCustomerSession().catch(() => ({ authenticated: false, user: null })),
      ]);

      if (Array.isArray(data.services) && Array.isArray(data.concerts)) {
        setServices(data.services);
        if (Array.isArray(data.destinations)) {
          setDestinations(data.destinations);
        }
        if (Array.isArray(data.cities)) {
          setCities(data.cities);
        }
        setConcerts(data.concerts);
        if (data.officeSettings) {
          setOfficeSettings(data.officeSettings);
        }
        if (data.stats) {
          setStoreStats(data.stats);
        } else {
          setStoreStats({
            activeBookingsCount: (data.bookings ?? []).filter((b) => b.status !== 'cancelled').length,
            bookedSeatsCount: (data.tickets ?? []).reduce((sum, t) => sum + t.seatIds.length, 0),
          });
        }
      }

      if (customerSession.authenticated && customerSession.user) {
        setCurrentUser(customerSession.user);
        await loadCustomerOrdersForSession();
      } else {
        setCurrentUser(null);
        // Never leak other users' orders into public state
        setBookings([]);
        setTickets([]);
      }
    } catch {
      // Fallback smoothly if offline or static hosting
    }
  }, [loadCustomerOrdersForSession]);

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

  // Load Admin dashboard data whenever visiting /admin
  useEffect(() => {
    if ((currentPage === 'admin' || currentPage === 'admin-login') && !adminDashboardLoaded) {
      void verifyAdminRouteAccess(currentPage);
    }
  }, [adminDashboardLoaded, currentPage, verifyAdminRouteAccess]);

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
        page === 'admin' && !adminAuthenticated ? ('admin-login' as RoutePage) : page;

      window.scrollTo({ top: 0, behavior: 'smooth' });
      syncHistoryUrl(resolvedPage, false);
      if (resolvedPage !== 'admin' && resolvedPage !== 'admin-login') {
        void refreshStorefront();
      } else {
        void verifyAdminRouteAccess(resolvedPage);
      }

      if (withSkeleton) {
        setIsTransitioning(true);
        setCurrentPage(resolvedPage);
        window.setTimeout(() => setIsTransitioning(false), 180);
      } else {
        setCurrentPage(resolvedPage);
      }
    },
    [adminAuthenticated, refreshStorefront, syncHistoryUrl, verifyAdminRouteAccess]
  );

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [currentPage]);

  const handleAdminApiError = useCallback(
    (err: unknown, fallbackTitle: string) => {
      if (err instanceof AdminUnauthorizedError) {
        setAdminAuthenticated(false);
        setAdminDashboardLoaded(false);
        setCurrentPage('admin-login');
        syncHistoryUrl('admin-login', true);
        addToast('warning', 'Session Expired', 'Please sign in again to continue managing Admin Console.');
        return;
      }
      const message = err instanceof Error ? err.message : 'Please try again.';
      addToast('error', fallbackTitle, message);
    },
    [addToast, syncHistoryUrl]
  );

  const requireCustomerAuth = useCallback(
    (contextLabel: string, onAuthenticated: (user: UserAccount) => void | Promise<void>) => {
      if (currentUser) {
        void onAuthenticated(currentUser);
        return;
      }
      setPendingAuthAction({ contextLabel, onAuthenticated });
    },
    [currentUser]
  );

  const handleCustomerAuthenticated = useCallback(
    async (
      user: UserAccount,
      emailNotification?: { sent: boolean; recipient: string; provider?: string; error?: string }
    ) => {
      setCurrentUser(user);
      await loadCustomerOrdersForSession();
      const pending = pendingAuthAction;
      setPendingAuthAction(null);
      addToast(
        'success',
        `Signed in as ${user.name}`,
        emailNotification?.sent
          ? `Login notification emailed to ${emailNotification.recipient}.`
          : emailNotification?.error
          ? `Signed in cleanly. Email notification pending: ${emailNotification.error}`
          : 'Your bookings and passes are linked to your account.'
      );
      if (pending) {
        await pending.onAuthenticated(user);
      }
    },
    [addToast, loadCustomerOrdersForSession, pendingAuthAction]
  );

  const handleCustomerLogout = useCallback(async () => {
    await logoutCustomer().catch(() => {});
    setCurrentUser(null);
    setBookings([]);
    setTickets([]);
    setCustomizations([]);
    setServiceCustomizations([]);
    addToast('info', 'Signed Out', 'You have securely signed out of MM EventNest.');
  }, [addToast]);

  const handleAdminLogout = useCallback(async () => {
    await logoutAdmin().catch(() => {});
    setAdminAuthenticated(false);
    setAdminDashboardLoaded(false);
    setCurrentPage('admin-login');
    syncHistoryUrl('admin-login', true);
    addToast('info', 'Admin Signed Out', 'Protected console locked.');
  }, [addToast, syncHistoryUrl]);

  const handleSelectService = (serviceId: ServiceId) => {
    setSelectedServiceId(serviceId);
    navigateTo('service-detail', true);
  };

  const handleStartBooking = (serviceId: ServiceId, planId?: string) => {
    const proceed = () => {
      setBookingInit({ serviceId, planId });
      navigateTo('book');
    };
    if (!currentUser) {
      const svcTitle = services.find((s) => s.id === serviceId)?.shortTitle || 'Event Booking';
      requireCustomerAuth(`Sign in to reserve ${svcTitle}`, proceed);
      return;
    }
    proceed();
  };

  const handleCompleteBooking = async (newBooking: Booking) => {
    try {
      const { booking, emailNotification } = await createCustomerBooking(newBooking);
      setBookings((prev) => [booking, ...prev]);
      addToast(
        emailNotification?.sent ? 'success' : 'info',
        'Event Booking Reserved',
        emailNotification?.sent
          ? `${booking.id} confirmed — confirmation email sent to ${emailNotification.recipient}.`
          : `${booking.id} saved (${booking.serviceTitle}). Confirmation email could not be sent: ${emailNotification?.error || 'email provider not configured in Admin.'}`
      );
    } catch (err) {
      if (err instanceof BackendUnavailableError) {
        setBookings((prev) => [newBooking, ...prev]);
        addToast(
          'success',
          'Event Booking Reserved',
          `${newBooking.id} — 30% advance recorded for ${newBooking.serviceTitle}.`
        );
        return;
      }
      const message = err instanceof Error ? err.message : 'Unable to save booking.';
      addToast('error', 'Booking Failed', message);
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

  const handleDeleteTicket = async (ticketId: string) => {
    try {
      const { concert } = await deleteAdminTicket(ticketId);
      setTickets((prev) => prev.filter((t) => t.id !== ticketId));
      if (concert) {
        setConcerts((prev) => prev.map((c) => (c.id === concert.id ? concert : c)));
      }
      addToast('info', 'Ticket Order Deleted', `Concert ticket ${ticketId} removed and seats freed.`);
    } catch (err) {
      handleAdminApiError(err, 'Unable to Delete Ticket Order');
    }
  };

  const handleSelectConcert = (concertId: string) => {
    const proceed = () => {
      setSelectedConcertId(concertId);
      setSelectedSeatIds([]);
      navigateTo('concert-seats', true);
    };
    if (!currentUser) {
      const concertTitle = concerts.find((c) => c.id === concertId)?.title || 'Live Concert';
      requireCustomerAuth(`Book Tickets for ${concertTitle}`, proceed);
      return;
    }
    proceed();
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
    const submitPurchase = async (ownerUser?: UserAccount) => {
      const enrichedOrder: TicketOrder = ownerUser
        ? {
            ...order,
            userId: ownerUser.id,
            holderName: order.holderName || ownerUser.name,
            holderEmail: order.holderEmail || ownerUser.email,
          }
        : order;
      try {
        const res = await purchaseConcertTickets(enrichedOrder);
        setTickets((prev) => [res.order, ...prev]);
        setConcerts((prev) => prev.map((c) => (c.id === res.concert.id ? res.concert : c)));
        setSelectedSeatIds([]);
        addToast(
          res.emailNotification?.sent ? 'success' : 'info',
          'Concert Tickets Issued',
          res.emailNotification?.sent
            ? `Pass ${res.order.ticketCode} issued and emailed to ${res.emailNotification.recipient}.`
            : `Pass ${res.order.ticketCode} issued for seats ${res.order.seatIds.join(', ')}. Confirmation email pending: ${res.emailNotification?.error || 'configure email sender in Admin -> Office & Location.'}`
        );
        navigateTo('my-tickets');
      } catch (err) {
        if (err instanceof BackendUnavailableError) {
          setTickets((prev) => [enrichedOrder, ...prev]);
          setConcerts((prev) =>
            prev.map((c) => {
              if (c.id !== enrichedOrder.concertId) return c;
              const bookedNow = new Set(enrichedOrder.seatIds);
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
            `Pass ${enrichedOrder.ticketCode} for seats ${enrichedOrder.seatIds.join(', ')} is ready.`
          );
          navigateTo('my-tickets');
          return;
        }
        const message = err instanceof Error ? err.message : 'Unable to complete purchase.';
        addToast('error', 'Ticket Purchase Failed', message);
      }
    };

    if (!currentUser) {
      requireCustomerAuth(`Confirm seats (${order.seatIds.join(', ')}) for ${order.concertTitle}`, (authedUser) =>
        submitPurchase(authedUser)
      );
      return;
    }

    await submitPurchase(currentUser);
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
    const { request, emailNotification } = await createServiceCustomization(input);
    setServiceCustomizations((prev) => [request, ...prev]);
    addToast(
      'success',
      request.requiresAdminApproval ? 'Quotation Request Submitted' : 'Custom Request Submitted',
      emailNotification?.sent
        ? `${request.id} submitted & confirmation emailed to ${emailNotification.recipient}.`
        : `${request.id} — ${request.serviceTitle} (${request.planName})`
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
      time?: string;
      city: string;
      venue: string;
      genre?: string;
      description?: string;
      image?: string;
      isFeatured?: boolean;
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
        time: concert.time,
        city: concert.city,
        venue: concert.venue,
        genre: concert.genre,
        description: concert.description,
        image: concert.image,
        isFeatured: concert.isFeatured,
        tierPrices: concert.tierPrices,
      });
      setConcerts((prev) => [created, ...prev]);
      addToast('success', 'Concert Published', `${created.title} is now open for seat booking.`);
    } catch (err) {
      handleAdminApiError(err, 'Unable to Publish Concert');
    }
  };

  // --- Service Multi-Image, Details, and City/Venue Admin Handlers ---
  const handleUploadServiceImage = async (dataUrl: string): Promise<string> => {
    const { imageUrl } = await uploadAdminMediaImage(dataUrl);
    return imageUrl;
  };

  const handleUpdateServiceDetails = async (
    serviceId: ServiceId,
    updates: { title?: string; tagline?: string; description?: string; image?: string }
  ) => {
    try {
      const { service } = await updateAdminServiceDetails(serviceId, updates);
      setServices((prev) => prev.map((s) => (s.id === serviceId ? service : s)));
      addToast('success', 'Service Updated', `${service.shortTitle} information saved.`);
    } catch (err) {
      handleAdminApiError(err, 'Unable to Update Service Details');
    }
  };

  const handleAddServiceImage = async (
    serviceId: ServiceId,
    imageUrl: string,
    makeCover = false
  ) => {
    try {
      const { service } = await addAdminServiceImage(serviceId, imageUrl, makeCover);
      setServices((prev) => prev.map((s) => (s.id === serviceId ? service : s)));
      addToast('success', 'Service Image Added', `${service.shortTitle} gallery updated.`);
    } catch (err) {
      handleAdminApiError(err, 'Unable to Add Image');
    }
  };

  const handleReplaceServiceImage = async (
    serviceId: ServiceId,
    payload: { oldUrl?: string; newUrl?: string; setAsCover?: boolean }
  ) => {
    try {
      const { service } = await replaceAdminServiceImage(serviceId, payload);
      setServices((prev) => prev.map((s) => (s.id === serviceId ? service : s)));
      addToast('success', 'Service Image Updated', `${service.shortTitle} cover/photo updated.`);
    } catch (err) {
      handleAdminApiError(err, 'Unable to Update Image');
    }
  };

  const handleDeleteServiceImage = async (serviceId: ServiceId, imageUrl: string) => {
    try {
      const { service } = await deleteAdminServiceImage(serviceId, imageUrl);
      setServices((prev) => prev.map((s) => (s.id === serviceId ? service : s)));
      addToast('info', 'Image Removed', `${service.shortTitle} gallery photo deleted.`);
    } catch (err) {
      handleAdminApiError(err, 'Unable to Remove Image');
    }
  };

  const handleAddCity = async (input: { name: string; state?: string }) => {
    try {
      const { city } = await createAdminCity(input);
      setCities((prev) => [...prev, city]);
      addToast('success', 'City Added', `${city.name} added to booking selector.`);
    } catch (err) {
      handleAdminApiError(err, 'Unable to Add City');
    }
  };

  const handleUpdateCity = async (cityId: string, updates: { name?: string; state?: string }) => {
    try {
      const { city } = await updateAdminCity(cityId, updates);
      setCities((prev) => prev.map((c) => (c.id === cityId ? city : c)));
      addToast('success', 'City Updated', `${city.name} updated.`);
    } catch (err) {
      handleAdminApiError(err, 'Unable to Update City');
    }
  };

  const handleDeleteCity = async (cityId: string) => {
    try {
      await deleteAdminCity(cityId);
      setCities((prev) => prev.filter((c) => c.id !== cityId));
      addToast('info', 'City Deleted', 'City and its venue list removed.');
    } catch (err) {
      handleAdminApiError(err, 'Unable to Delete City');
    }
  };

  const handleAddCityVenue = async (
    cityId: string,
    input: { name: string; type?: string; address?: string }
  ) => {
    try {
      const { city } = await createAdminCityVenue(cityId, input);
      setCities((prev) => prev.map((c) => (c.id === cityId ? city : c)));
      addToast('success', 'Venue Added', `${input.name} added to ${city.name}.`);
    } catch (err) {
      handleAdminApiError(err, 'Unable to Add Venue');
    }
  };

  const handleUpdateCityVenue = async (
    cityId: string,
    venueId: string,
    updates: { name?: string; type?: string; address?: string }
  ) => {
    try {
      const { city } = await updateAdminCityVenue(cityId, venueId, updates);
      setCities((prev) => prev.map((c) => (c.id === cityId ? city : c)));
      addToast('success', 'Venue Updated', `Venue updated in ${city.name}.`);
    } catch (err) {
      handleAdminApiError(err, 'Unable to Update Venue');
    }
  };

  const handleDeleteCityVenue = async (cityId: string, venueId: string) => {
    try {
      const { city } = await deleteAdminCityVenue(cityId, venueId);
      setCities((prev) => prev.map((c) => (c.id === cityId ? city : c)));
      addToast('info', 'Venue Deleted', `Venue removed from ${city.name}.`);
    } catch (err) {
      handleAdminApiError(err, 'Unable to Delete Venue');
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
    const { request, emailNotification } = await createTravelCustomization(input);
    setCustomizations((prev) => [request, ...prev]);
    addToast(
      'success',
      request.requiresAdminApproval ? 'Quotation Request Submitted' : 'Custom Package Submitted',
      emailNotification?.sent
        ? `${request.id} submitted & confirmation emailed to ${emailNotification.recipient}.`
        : `${request.id} — ${request.destinationName} (${request.packageName})`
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

  const activeService = services.find((s) => s.id === selectedServiceId) || services[0];
  const activeConcert = concerts.find((c) => c.id === selectedConcertId) || concerts[0];

  if (currentPage === 'admin' || currentPage === 'admin-login') {
    if (!adminAuthChecked) {
      return (
        <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6">
          <p className="text-sm font-medium text-[#1E1B4B]">Verifying Admin Security Session…</p>
        </div>
      );
    }

    if (!adminAuthenticated || currentPage === 'admin-login') {
      return (
        <>
          <ToastContainer toasts={toasts} onDismiss={dismissToast} />
          <Suspense
            fallback={
              <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-6">
                <p className="text-sm font-medium text-[#1E1B4B]">Loading Admin Login…</p>
              </div>
            }
          >
            <AdminLoginPage
              onSubmitCredentials={async (username, password) => {
                const res = await loginAdmin(username, password);
                return { username: res.username };
              }}
              onLoginSuccess={async (username) => {
                setAdminAuthenticated(true);
                setAdminUsername(username || 'admin');
                setCurrentPage('admin');
                syncHistoryUrl('admin', true);
                await loadProtectedAdminDashboard();
                addToast('success', 'Admin Signed In', `Welcome back, ${username || 'admin'}.`);
              }}
              onBackToSite={() => navigateTo('home')}
            />
          </Suspense>
        </>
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
            cities={cities}
            customizations={customizations}
            serviceCustomizations={serviceCustomizations}
            concerts={concerts}
            tickets={tickets}
            inquiries={inquiries}
            scanLogs={scanLogs}
            officeSettings={officeSettings}
            adminUsername={adminUsername}
            onSaveOffice={handleSaveOffice}
            onUpdateBookingStatus={handleUpdateBookingStatus}
            onDeleteBooking={handleDeleteBooking}
            onDeleteTicket={handleDeleteTicket}
            onAddServicePlan={handleAddServicePlan}
            onUpdateServicePlan={handleUpdateServicePlan}
            onDeleteServicePlan={handleDeleteServicePlan}
            onAddServiceAddon={handleAddServiceAddon}
            onUpdateServiceAddon={handleUpdateServiceAddon}
            onDeleteServiceAddon={handleDeleteServiceAddon}
            onUpdateServiceAvailability={handleUpdateServiceAvailability}
            onReviewServiceCustomization={handleReviewServiceCustomization}
            onUploadServiceImage={handleUploadServiceImage}
            onAddServiceImage={handleAddServiceImage}
            onReplaceServiceImage={handleReplaceServiceImage}
            onDeleteServiceImage={handleDeleteServiceImage}
            onUpdateServiceDetails={handleUpdateServiceDetails}
            onAddCity={handleAddCity}
            onUpdateCity={handleUpdateCity}
            onDeleteCity={handleDeleteCity}
            onAddCityVenue={handleAddCityVenue}
            onUpdateCityVenue={handleUpdateCityVenue}
            onDeleteCityVenue={handleDeleteCityVenue}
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
        onLogout={handleCustomerLogout}
        bookingsCount={bookings.length}
        ticketsCount={tickets.length}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      <CustomerAuthModal
        isOpen={Boolean(pendingAuthAction)}
        contextLabel={pendingAuthAction?.contextLabel}
        onClose={() => setPendingAuthAction(null)}
        onAuthenticated={handleCustomerAuthenticated}
      />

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
                activeBookingsCount={storeStats.activeBookingsCount}
                bookedSeatsCount={storeStats.bookedSeatsCount}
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
                cities={cities}
                currentUser={currentUser}
                onRequireAuth={requireCustomerAuth}
                initialServiceId={bookingInit.serviceId}
                initialPlanId={bookingInit.planId}
                onCompleteBooking={handleCompleteBooking}
                onNavigate={(page) => navigateTo(page)}
              />
            )}

            {currentPage === 'concerts' && (
              <ConcertsPage
                concerts={concerts}
                ticketsCount={tickets.length}
                onSelectConcert={handleSelectConcert}
                onOpenMyTickets={() => navigateTo('my-tickets')}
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
                  ticketsCount={tickets.length}
                  onSelectConcert={handleSelectConcert}
                  onOpenMyTickets={() => navigateTo('my-tickets')}
                />
              ))}

            {currentPage === 'checkout' &&
              (activeConcert ? (
                <CheckoutPage
                  concert={activeConcert}
                  selectedSeatIds={selectedSeatIds}
                  defaultHolderName={currentUser?.name || ''}
                  defaultHolderEmail={currentUser?.email || ''}
                  onBackToSeats={() => navigateTo('concert-seats')}
                  onCompletePurchase={handleCompleteTicketPurchase}
                />
              ) : (
                <ConcertsPage
                  concerts={concerts}
                  ticketsCount={tickets.length}
                  onSelectConcert={handleSelectConcert}
                  onOpenMyTickets={() => navigateTo('my-tickets')}
                />
              ))}

            {currentPage === 'my-tickets' && (
              <MyTicketsPage
                tickets={tickets}
                currentUser={currentUser}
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
                currentUser={currentUser}
                onCancelBooking={handleCancelCustomerBooking}
                onNavigate={(page) => navigateTo(page)}
              />
            )}

            {currentPage === 'auth' && (
              <AuthPage
                onSuccessAuth={(user, _mode, emailNotification) => {
                  void handleCustomerAuthenticated(user, emailNotification);
                  navigateTo('home');
                }}
              />
            )}

            {currentPage === 'about' && (
              <AboutPage
                onNavigate={(page) => navigateTo(page)}
                stats={{
                  bookingsCount: storeStats.activeBookingsCount,
                  seatsCount: storeStats.bookedSeatsCount,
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
        services={services}
        cities={cities}
      />

      <FloatingWhatsApp
        phoneNumber={officeSettings.phone}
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
