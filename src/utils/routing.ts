import type { RoutePage } from '../types';

const PAGE_TO_PATH: Record<RoutePage, string> = {
  home: '/',
  services: '/services',
  'service-detail': '/service-detail',
  book: '/book',
  concerts: '/concerts',
  'concert-seats': '/concert-seats',
  checkout: '/checkout',
  'my-tickets': '/my-tickets',
  'my-bookings': '/my-bookings',
  auth: '/auth',
  about: '/about',
  contact: '/contact',
  'admin-login': '/admin/login',
  admin: '/admin',
};

const PATH_TO_PAGE = new Map<string, RoutePage>(
  Object.entries(PAGE_TO_PATH).map(([page, path]) => [path, page as RoutePage])
);

export function normalizePathname(pathname: string): string {
  if (!pathname) return '/';
  const cleaned = pathname.replace(/\/+$/, '');
  return cleaned === '' ? '/' : cleaned;
}

export function getPathForPage(page: RoutePage): string {
  return PAGE_TO_PATH[page] ?? '/';
}

export function getPageFromPathname(pathname: string): RoutePage {
  const normalized = normalizePathname(pathname);
  if (normalized === '/admin/login') {
    return 'admin-login';
  }
  if (normalized === '/admin' || normalized.startsWith('/admin/')) {
    return 'admin';
  }
  return PATH_TO_PAGE.get(normalized) ?? 'home';
}

export function isAdminRoutePath(pathname: string): boolean {
  const normalized = normalizePathname(pathname);
  return normalized === '/admin' || normalized.startsWith('/admin/');
}
