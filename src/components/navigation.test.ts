import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Navbar } from './Navbar.tsx';
import { Footer } from './Footer.tsx';
import { FloatingWhatsApp } from './FloatingWhatsApp.tsx';
import { ContactPage } from '../pages/ContactPage.tsx';
import { ServiceDetailPage } from '../pages/ServiceDetailPage.tsx';
import { AdminLoginPage } from '../pages/admin/AdminLoginPage.tsx';
import { AdminPortal } from '../pages/admin/AdminPortal.tsx';
import { INITIAL_SERVICES } from '../data/mockData.ts';
import { INITIAL_TRAVEL_DESTINATIONS } from '../../server/travelSeed.ts';
import { getPageFromPathname, getPathForPage, isAdminRoutePath } from '../utils/routing.ts';
import { QRCodeGraphic } from './QRCodeGraphic.tsx';

test('Navbar renders Home first, keeps customer nav order, and has zero Admin buttons', () => {
  const html = renderToStaticMarkup(
    createElement(Navbar, {
      currentPage: 'home',
      onNavigate: () => {},
      userName: null,
      bookingsCount: 5,
      ticketsCount: 2,
    })
  );

  // Extract desktop nav text labels inside <nav aria-label="Primary navigation">...</nav>
  const navMatch = html.match(/<nav aria-label="Primary navigation"[^>]*>([\s\S]*?)<\/nav>/);
  assert.ok(navMatch, 'Primary navigation element must exist');
  const buttonMatches = Array.from(navMatch[1].matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)).map((m) =>
    m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  );

  assert.deepEqual(buttonMatches, [
    'Home',
    'About',
    'Concerts',
    'My Bookings (5)',
    'My Tickets (2)',
    'Services',
    'Contact',
  ]);

  assert.equal(/admin/i.test(html), false, 'Navbar must not contain any Admin link or button');
});

test('Footer has zero visible Admin links', () => {
  const html = renderToStaticMarkup(
    createElement(Footer, {
      onNavigate: () => {},
      onSelectService: () => {},
    })
  );

  assert.equal(/admin/i.test(html), false, 'Footer must not expose any Admin Console link');
  assert.ok(html.includes('About MM EventNest'));
  assert.ok(html.includes('Contact Concierge'));
  assert.ok(html.includes('8270365531'));
  assert.ok(html.includes('rmariselvam1803@gmail.com'));
});

test('ContactPage and FloatingWhatsApp render permanent admin office details without public visitor live-location override', () => {
  const customOffice = {
    officeName: 'MM EventNest Madurai HQ',
    address: '42 KK Nagar Main Road, Madurai, Tamil Nadu 625020',
    latitude: 9.93909,
    longitude: 78.12172,
    phone: '+91 8270365531',
    email: 'rmariselvam1803@gmail.com',
    hours: 'Mon - Sun · 9:00 AM - 8:30 PM',
    updatedAt: '2026-12-15T00:00:00.000Z',
  };
  const contactHtml = renderToStaticMarkup(
    createElement(ContactPage, {
      onSendInquiry: () => {},
      officeSettings: customOffice,
    })
  );
  assert.ok(contactHtml.includes('8270365531'));
  assert.ok(contactHtml.includes('rmariselvam1803@gmail.com'));
  assert.ok(contactHtml.includes('42 KK Nagar Main Road, Madurai, Tamil Nadu 625020'));
  assert.ok(contactHtml.includes('Where Our Office Is Located'));
  assert.ok(contactHtml.includes('MM EventNest Office Location Map'));
  assert.ok(contactHtml.includes('maps.google.com/maps'));
  assert.equal(contactHtml.includes('Use My Live Location'), false);
  const iframeCount = (contactHtml.match(/<iframe\b/g) || []).length;
  assert.equal(iframeCount, 1, 'ContactPage should render exactly one office location map');

  const waHtml = renderToStaticMarkup(
    createElement(FloatingWhatsApp, {
      onSendQuickMessage: () => {},
    })
  );
  assert.ok(waHtml.includes('WhatsApp'));
});

test('AdminLoginPage renders Username, Password, and Login button without leaked credentials', () => {
  const html = renderToStaticMarkup(
    createElement(AdminLoginPage, {
      onLoginSuccess: () => {},
      onSubmitCredentials: async () => ({ username: 'admin' }),
      onBackToSite: () => {},
    })
  );

  assert.ok(html.includes('Admin Login'));
  assert.ok(html.includes('id="admin-username"'));
  assert.ok(html.includes('id="admin-password"'));
  assert.ok(html.includes('>Login<') || html.includes('Login</button>'));
  assert.equal(html.includes('EventNest@2026!'), false);
});

test('AdminPortal renders admin tabs, empty real-data states, and secure Logout option', () => {
  const html = renderToStaticMarkup(
    createElement(AdminPortal, {
      bookings: [],
      services: INITIAL_SERVICES,
      concerts: [],
      tickets: [],
      inquiries: [],
      scanLogs: [],
      adminUsername: 'admin',
      onUpdateBookingStatus: () => {},
      onUpdateServicePlan: () => {},
      onUpdateConcertPrices: () => {},
      onAddConcert: () => {},
      onVerifyTicket: () => ({ status: 'not_found' as const, message: '' }),
      onExitAdmin: () => {},
      onLogout: () => {},
    })
  );

  assert.ok(html.includes('Dashboard Overview'));
  assert.ok(html.includes('Bookings Management'));
  assert.ok(html.includes('Services &amp; Plans'));
  assert.ok(html.includes('Travel Destinations'));
  assert.ok(html.includes('Concerts &amp; Tickets'));
  assert.ok(html.includes('QR Gate Scanner'));
  assert.ok(html.includes('Office &amp; Location'));
  assert.ok(html.includes('Contact Inquiries'));
  assert.ok(html.includes('No Revenue Recorded Yet'));
  assert.ok(html.includes('Logout'));
});

test('Travel ServiceDetailPage renders all 10 unique destinations with dedicated images and packages', () => {
  const travelService = INITIAL_SERVICES.find((s) => s.id === 'travel')!;
  const html = renderToStaticMarkup(
    createElement(ServiceDetailPage, {
      service: travelService,
      destinations: INITIAL_TRAVEL_DESTINATIONS,
      onBack: () => {},
      onBookPlan: () => {},
      onNavigate: () => {},
      onSubmitTravelCustomization: async () => {
        throw new Error('not called');
      },
    })
  );

  for (const dest of INITIAL_TRAVEL_DESTINATIONS) {
    assert.ok(html.includes(dest.name), `Missing destination ${dest.name}`);
    assert.ok(html.includes(dest.image), `Missing dedicated image ${dest.image}`);
  }
  assert.ok(html.includes('Economy'));
  assert.ok(html.includes('Standard'));
  assert.ok(html.includes('Luxury'));
  assert.ok(html.includes('Customize Package'));
  assert.equal(html.includes('service_travel_retreat_1796882842571.jpg'), false);
});

test('routing helpers map public and admin paths accurately', () => {
  assert.equal(getPageFromPathname('/'), 'home');
  assert.equal(getPageFromPathname('/services'), 'services');
  assert.equal(getPageFromPathname('/about'), 'about');
  assert.equal(getPageFromPathname('/contact'), 'contact');
  assert.equal(getPageFromPathname('/admin'), 'admin');
  assert.equal(getPageFromPathname('/admin/'), 'admin');
  assert.equal(getPageFromPathname('/admin/login'), 'admin-login');
  assert.equal(getPageFromPathname('/unknown-route'), 'home');
  assert.equal(getPathForPage('home'), '/');
  assert.equal(getPathForPage('admin'), '/admin');
  assert.equal(getPathForPage('admin-login'), '/admin/login');
  assert.equal(isAdminRoutePath('/admin'), true);
  assert.equal(isAdminRoutePath('/admin/login'), true);
  assert.equal(isAdminRoutePath('/services'), false);
});

test('QRCodeGraphic renders deterministic scannable ISO QR SVG paths for tickets and bookings', () => {
  const ticketQr = renderToStaticMarkup(createElement(QRCodeGraphic, { value: 'MMT-2026-9912', size: 120 }));
  const bookingQr = renderToStaticMarkup(createElement(QRCodeGraphic, { value: 'MMB-2026-4401', size: 120 }));
  assert.ok(ticketQr.includes('<path d="M'));
  assert.ok(bookingQr.includes('<path d="M'));
  assert.notEqual(ticketQr, bookingQr);
  assert.ok(ticketQr.includes('Scannable QR pass for MMT-2026-9912'));
});
