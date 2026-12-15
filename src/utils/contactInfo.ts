import type { OfficeSettings } from '../types';

export interface OfficeLocation {
  label: string;
  address: string;
  latitude: number;
  longitude: number;
  isLive: boolean;
}

export const OFFICE_CONTACT = {
  phoneRaw: '8270365531',
  phoneDisplay: '+91 8270365531',
  phoneHref: 'tel:+918270365531',
  email: 'rmariselvam1803@gmail.com',
  emailHref: 'mailto:rmariselvam1803@gmail.com',
} as const;

export const DEFAULT_OFFICE_LOCATION: OfficeLocation = {
  label: 'MM EventNest Office',
  address: 'Chennai, Tamil Nadu, India',
  latitude: 13.0827,
  longitude: 80.2707,
  isLive: false,
};

export const DEFAULT_OFFICE_SETTINGS: OfficeSettings = {
  officeName: 'MM EventNest Studio & Office',
  address: 'Chennai, Tamil Nadu, India',
  latitude: 13.0827,
  longitude: 80.2707,
  phone: '+91 8270365531',
  email: 'rmariselvam1803@gmail.com',
  hours: 'Mon - Sun · 9:00 AM - 8:30 PM',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

export function buildGoogleMapsEmbedUrl(latitude: number, longitude: number): string {
  return `https://maps.google.com/maps?q=${encodeURIComponent(`${latitude},${longitude}`)}&z=15&output=embed`;
}

export function buildGoogleMapsLinkUrl(latitude: number, longitude: number): string {
  return `https://www.google.com/maps?q=${encodeURIComponent(`${latitude},${longitude}`)}`;
}

export function buildGoogleMapsSearchUrl(query: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query.trim())}`;
}

export function buildGoogleMapsQueryEmbedUrl(query: string): string {
  return `https://maps.google.com/maps?q=${encodeURIComponent(query.trim())}&z=15&output=embed`;
}

export async function geocodeAddressQuery(query: string): Promise<{
  latitude: number;
  longitude: number;
  displayName: string;
} | null> {
  const trimmed = query.trim();
  if (!trimmed) return null;
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(
      trimmed
    )}`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{
      lat?: string;
      lon?: string;
      display_name?: string;
    }>;
    const first = rows?.[0];
    if (!first?.lat || !first?.lon) return null;
    const latitude = Number(first.lat);
    const longitude = Number(first.lon);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
    return {
      latitude,
      longitude,
      displayName: first.display_name?.trim() || trimmed,
    };
  } catch {
    return null;
  }
}

export async function reverseGeocodeCoordinates(
  latitude: number,
  longitude: number
): Promise<string> {
  const fallback = `Live Location (${latitude.toFixed(5)}, ${longitude.toFixed(5)})`;
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      String(latitude)
    )}&lon=${encodeURIComponent(String(longitude))}`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return fallback;
    const data = (await res.json()) as {
      display_name?: string;
      address?: {
        road?: string;
        neighbourhood?: string;
        suburb?: string;
        city?: string;
        town?: string;
        village?: string;
        state_district?: string;
        state?: string;
        postcode?: string;
        country?: string;
      };
    };
    if (data.address) {
      const locality =
        data.address.city ||
        data.address.town ||
        data.address.village ||
        data.address.state_district;
      const parts = [
        data.address.road || data.address.neighbourhood || data.address.suburb,
        locality,
        data.address.state,
        data.address.postcode,
      ].filter((part): part is string => Boolean(part && part.trim()));
      if (parts.length > 0) {
        return parts.join(', ');
      }
    }
    if (typeof data.display_name === 'string' && data.display_name.trim()) {
      return data.display_name.trim();
    }
    return fallback;
  } catch {
    return fallback;
  }
}
