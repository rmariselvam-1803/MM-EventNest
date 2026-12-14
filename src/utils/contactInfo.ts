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

export function buildGoogleMapsEmbedUrl(latitude: number, longitude: number): string {
  return `https://maps.google.com/maps?q=${encodeURIComponent(`${latitude},${longitude}`)}&z=15&output=embed`;
}

export function buildGoogleMapsLinkUrl(latitude: number, longitude: number): string {
  return `https://www.google.com/maps?q=${encodeURIComponent(`${latitude},${longitude}`)}`;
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
