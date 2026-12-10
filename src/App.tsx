/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import type {
  Booking,
  BookingStatus,
  ConcertEvent,
  RoutePage,
  ScanLogEntry,
  SeatZone,
  ServiceId,
  ServiceItem,
  ServicePlan,
  TicketOrder,
  ToastMessage,
} from './types';
import {
  INITIAL_BOOKINGS,
  INITIAL_CONCERTS,
  INITIAL_SERVICES,
  INITIAL_TICKETS,
} from './data/mockData';
import { verifyTicketScan, type ScanVerificationResult } from './utils/bookingLogic';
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
import { ContactPage } from './pages/ContactPage';
import { AdminPortal } from './pages/admin/AdminPortal';

export default function App() {
  const [currentPage, setCurrentPage] = useState<RoutePage>('home');
  const [isTransitioning, setIsTransitioning] = useState(false);

  const [services, setServices] = useState<ServiceItem[]>(INITIAL_SERVICES);
  const [concerts, setConcerts] = useState<ConcertEvent[]>(INITIAL_CONCERTS);
  const [bookings, setBookings] = useState<Booking[]>(INITIAL_BOOKINGS);
  const [tickets, setTickets] = useState<TicketOrder[]>(INITIAL_TICKETS);
  const [scanLogs, setScanLogs] = useState<ScanLogEntry[]>([]);
  const [userName, setUserName] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [selectedServiceId, setSelectedServiceId] = useState<ServiceId>('wedding');
  const [bookingInit, setBookingInit] = useState<{ serviceId: ServiceId; planId?: string }>({
    serviceId: 'wedding',
    planId: 'wed-premium',
  });
  const [selectedConcertId, setSelectedConcertId] = useState<string>(INITIAL_CONCERTS[0].id);
  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);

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

  const navigateTo = useCallback((page: RoutePage, withSkeleton = false) => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (withSkeleton) {
      setIsTransitioning(true);
      setCurrentPage(page);
      window.setTimeout(() => setIsTransitioning(false), 180);
    } else {
      setCurrentPage(page);
    }
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [currentPage]);

  const handleSelectService = (serviceId: ServiceId) => {
    setSelectedServiceId(serviceId);
    navigateTo('service-detail', true);
  };

  const handleStartBooking = (serviceId: ServiceId, planId?: string) => {
    setBookingInit({ serviceId, planId });
    navigateTo('book');
  };

  const handleCompleteBooking = (newBooking: Booking) => {
    setBookings((prev) => [newBooking, ...prev]);
    addToast(
      'success',
      'Event Booking Reserved',
      `${newBooking.id} — 30% advance recorded for ${newBooking.serviceTitle}.`
    );
  };

  const handleUpdateBookingStatus = (bookingId: string, status: BookingStatus) => {
    setBookings((prev) =>
      prev.map((b) => (b.id === bookingId ? { ...b, status } : b))
    );
    addToast(
      status === 'confirmed' ? 'success' : 'warning',
      status === 'confirmed' ? 'Booking Confirmed' : 'Booking Cancelled',
      `Reservation ${bookingId} marked as ${status}.`
    );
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

  const handleCompleteTicketPurchase = (order: TicketOrder) => {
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
  };

  const handleUpdateServicePlan = (serviceId: ServiceId, updatedPlan: ServicePlan) => {
    setServices((prev) =>
      prev.map((svc) => {
        if (svc.id !== serviceId) return svc;
        const nextPlans = svc.plans.map((p) => {
          if (p.id === updatedPlan.id) return updatedPlan;
          return updatedPlan.isPopular ? { ...p, isPopular: false } : p;
        });
        const minPrice = Math.min(...nextPlans.map((p) => p.price));
        return { ...svc, plans: nextPlans, startingPrice: minPrice };
      })
    );
    addToast('success', 'Service Plan Updated', `${updatedPlan.name} plan changes are live.`);
  };

  const handleUpdateConcertPrices = (
    concertId: string,
    tierPrices: Record<SeatZone, number>
  ) => {
    setConcerts((prev) =>
      prev.map((c) => {
        if (c.id !== concertId) return c;
        return {
          ...c,
          tierPrices,
          seats: c.seats.map((s) => ({ ...s, price: tierPrices[s.zone] })),
        };
      })
    );
    addToast('success', 'Ticket Pricing Updated', 'New VIP, Gold, and Regular prices applied.');
  };

  const handleAddConcert = (concert: ConcertEvent) => {
    setConcerts((prev) => [concert, ...prev]);
    addToast('success', 'Concert Published', `${concert.title} is now open for seat booking.`);
  };

  const handleVerifyTicket = (rawCode: string): ScanVerificationResult => {
    const result = verifyTicketScan(rawCode, tickets);
    const nowTime = new Date().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });

    if (result.status === 'allowed' && result.ticket) {
      const targetId = result.ticket.id;
      setTickets((prev) =>
        prev.map((t) =>
          t.id === targetId ? { ...t, scanned: true, scannedAt: nowTime } : t
        )
      );
      addToast('success', 'Entry Allowed', `${result.ticket.holderName} checked in.`);
    } else if (result.status === 'already_used') {
      addToast('error', 'Already Used', `Ticket ${rawCode.toUpperCase()} was scanned previously.`);
    } else {
      addToast('warning', 'Invalid Ticket', 'No matching concert pass found.');
    }

    setScanLogs((prev) => [
      {
        id: `${Date.now()}-${Math.random()}`,
        ticketCode: rawCode.trim().toUpperCase() || 'EMPTY',
        status: result.status,
        holderName: result.ticket?.holderName,
        concertTitle: result.ticket?.concertTitle,
        seats: result.ticket?.seatIds.join(', '),
        timestamp: nowTime,
      },
      ...prev,
    ]);

    return result;
  };

  const activeService = services.find((s) => s.id === selectedServiceId) || services[0];
  const activeConcert = concerts.find((c) => c.id === selectedConcertId) || concerts[0];

  if (currentPage === 'admin') {
    return (
      <>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        <AdminPortal
          bookings={bookings}
          services={services}
          concerts={concerts}
          tickets={tickets}
          scanLogs={scanLogs}
          onUpdateBookingStatus={handleUpdateBookingStatus}
          onUpdateServicePlan={handleUpdateServicePlan}
          onUpdateConcertPrices={handleUpdateConcertPrices}
          onAddConcert={handleAddConcert}
          onVerifyTicket={handleVerifyTicket}
          onExitAdmin={() => navigateTo('home')}
        />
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
                concerts={concerts}
                onNavigate={(page) => navigateTo(page)}
                onSelectService={handleSelectService}
                onSelectConcert={handleSelectConcert}
                onStartBooking={handleStartBooking}
              />
            )}

            {currentPage === 'services' && (
              <ServicesPage
                services={services}
                onSelectService={handleSelectService}
                onStartBooking={handleStartBooking}
              />
            )}

            {currentPage === 'service-detail' && (
              <ServiceDetailPage
                service={activeService}
                onBack={() => navigateTo('services')}
                onBookPlan={handleStartBooking}
                onNavigate={(page) => navigateTo(page)}
              />
            )}

            {currentPage === 'book' && (
              <BookingFormPage
                services={services}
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

            {currentPage === 'concert-seats' && (
              <ConcertSeatSelectionPage
                concert={activeConcert}
                selectedSeatIds={selectedSeatIds}
                onToggleSeat={handleToggleSeat}
                onClearSeats={() => setSelectedSeatIds([])}
                onBack={() => navigateTo('concerts')}
                onProceedToCheckout={() => navigateTo('checkout')}
              />
            )}

            {currentPage === 'checkout' && (
              <CheckoutPage
                concert={activeConcert}
                selectedSeatIds={selectedSeatIds}
                onBackToSeats={() => navigateTo('concert-seats')}
                onCompletePurchase={handleCompleteTicketPurchase}
              />
            )}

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
                    `${code} copied — test it in Admin QR Scanner!`
                  );
                }}
              />
            )}

            {currentPage === 'my-bookings' && (
              <MyBookingsPage
                bookings={bookings}
                onCancelBooking={(id) => handleUpdateBookingStatus(id, 'cancelled')}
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
              <AboutPage onNavigate={(page) => navigateTo(page)} />
            )}

            {currentPage === 'contact' && (
              <ContactPage
                onSendInquiry={(name, topic) =>
                  addToast(
                    'success',
                    'Concierge Inquiry Received',
                    `Thank you ${name} — our ${topic} director will contact you shortly.`
                  )
                }
              />
            )}
          </>
        )}
      </main>

      <Footer
        onNavigate={(page) => navigateTo(page)}
        onSelectService={handleSelectService}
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
