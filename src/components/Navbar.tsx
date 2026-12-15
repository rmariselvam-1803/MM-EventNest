import { useState } from 'react';
import { Menu, X, User, LogOut } from 'lucide-react';
import type { RoutePage } from '../types';
import { BrandLogo } from './BrandLogo';

interface NavbarProps {
  currentPage: RoutePage;
  onNavigate: (page: RoutePage) => void;
  userName: string | null;
  onLogout?: () => void;
  bookingsCount: number;
  ticketsCount: number;
}

const NAV_LINKS: { label: string; page: RoutePage }[] = [
  { label: 'Home', page: 'home' },
  { label: 'About', page: 'about' },
  { label: 'Concerts', page: 'concerts' },
  { label: 'My Bookings', page: 'my-bookings' },
  { label: 'My Tickets', page: 'my-tickets' },
  { label: 'Services', page: 'services' },
  { label: 'Contact', page: 'contact' },
];

export function Navbar({
  currentPage,
  onNavigate,
  userName,
  onLogout,
  bookingsCount,
  ticketsCount,
}: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (page: RoutePage) => {
    setMobileOpen(false);
    onNavigate(page);
  };

  return (
    <header className="sticky top-0 z-40 glass-nav border-b border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-[72px] flex items-center justify-between gap-6">
        {/* Zone 1: Brand Logo */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B841] rounded-xl py-1 shrink-0"
          aria-label="MM EventNest Home"
        >
          <BrandLogo variant="light" size="md" />
        </button>

        {/* Zone 2: Clean Single-Line Nav Links */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-5 xl:gap-7"
        >
          {NAV_LINKS.map((item) => {
            const isActive =
              currentPage === item.page ||
              (item.page === 'services' &&
                (currentPage === 'service-detail' || currentPage === 'book')) ||
              (item.page === 'concerts' &&
                (currentPage === 'concert-seats' || currentPage === 'checkout'));
            return (
              <button
                key={item.page}
                type="button"
                onClick={() => handleNav(item.page)}
                className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B841] rounded-md ${
                  isActive
                    ? 'text-[#F5B841]'
                    : 'text-white/85 hover:text-white'
                }`}
              >
                {item.label}
                {item.page === 'my-tickets' && ticketsCount > 0 && (
                  <span className="ml-1.5 text-xs text-[#F5B841] tabular-nums">
                    ({ticketsCount})
                  </span>
                )}
                {item.page === 'my-bookings' && bookingsCount > 0 && (
                  <span className="ml-1.5 text-xs text-white/60 tabular-nums">
                    ({bookingsCount})
                  </span>
                )}
                {isActive && (
                  <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#F5B841] rounded-full" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Actions */}
        <div className="hidden lg:flex items-center gap-2.5 shrink-0">
          {userName ? (
            <>
              <button
                type="button"
                onClick={() => handleNav('my-tickets')}
                className="btn-gold px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <User className="w-4 h-4" aria-hidden="true" />
                {userName.split(' ')[0]}
              </button>
              {onLogout && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onLogout();
                  }}
                  title="Sign out"
                  aria-label="Sign out"
                  className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors"
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={() => handleNav('auth')}
              className="btn-gold px-5 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <User className="w-4 h-4" aria-hidden="true" />
              Sign In
            </button>
          )}
        </div>

        {/* Mobile Hamburger */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="lg:hidden p-2.5 rounded-xl text-white hover:bg-white/10 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
        >
          {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden bg-[#1E1B4B] border-t border-white/10 px-4 pt-3 pb-6 space-y-1 shadow-2xl">
          {NAV_LINKS.map((item) => {
            const isActive =
              currentPage === item.page ||
              (item.page === 'services' &&
                (currentPage === 'service-detail' || currentPage === 'book')) ||
              (item.page === 'concerts' &&
                (currentPage === 'concert-seats' || currentPage === 'checkout'));
            return (
              <button
                key={item.page}
                type="button"
                onClick={() => handleNav(item.page)}
                className={`w-full text-left px-4 py-3 rounded-xl text-sm font-medium transition-colors flex items-center justify-between ${
                  isActive
                    ? 'bg-white/12 text-[#F5B841]'
                    : 'text-white/90 hover:bg-white/8'
                }`}
              >
                <span>{item.label}</span>
                {item.page === 'my-tickets' && (
                  <span className="text-xs text-[#F5B841] tabular-nums">{ticketsCount}</span>
                )}
                {item.page === 'my-bookings' && (
                  <span className="text-xs text-white/60 tabular-nums">{bookingsCount}</span>
                )}
              </button>
            );
          })}
          <div className="pt-3 mt-3 border-t border-white/10 space-y-2">
            {userName ? (
              <>
                <button
                  type="button"
                  onClick={() => handleNav('my-tickets')}
                  className="w-full btn-gold px-4 py-3 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2"
                >
                  <User className="w-4 h-4" aria-hidden="true" />
                  {userName.split(' ')[0]}
                </button>
                {onLogout && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      onLogout();
                    }}
                    className="w-full px-4 py-2.5 rounded-xl bg-white/10 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
                  >
                    <LogOut className="w-4 h-4" aria-hidden="true" />
                    Sign Out
                  </button>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={() => handleNav('auth')}
                className="w-full btn-gold px-4 py-3 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <User className="w-4 h-4" aria-hidden="true" />
                Sign In
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
