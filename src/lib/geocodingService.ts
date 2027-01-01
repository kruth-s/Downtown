import type { Place } from '@/types/commute';

const NOMINATIM_BASE = 'https://nominatim.openstreetmap.org';

// Bounding box covering Greater Bengaluru (west, north, east, south)
const BLR_VIEWBOX = '77.35,13.20,77.90,12.70';

interface NominatimItem {
  place_id: number;
  osm_id?: number;
  lat: string;
  lon: string;
  name?: string;
  display_name: string;
  type?: string;
  address?: {
    amenity?: string;
    building?: string;
    road?: string;
    neighbourhood?: string;
    suburb?: string;
    quarter?: string;
    city_district?: string;
    village?: string;
    town?: string;
    city?: string;
  };
}

function deriveShortName(item: NominatimItem): string {
  if (item.name && item.name.trim().length > 0) {
    return item.name.trim().slice(0, 28);
  }
  const addr = item.address;
  const candidate =
    addr?.amenity ||
    addr?.building ||
    addr?.road ||
    addr?.neighbourhood ||
    addr?.suburb ||
    item.display_name.split(',')[0];
  return (candidate || 'Custom Pin').trim().slice(0, 28);
}

function deriveArea(item: NominatimItem): string {
  const addr = item.address;
  const area =
    addr?.suburb ||
    addr?.neighbourhood ||
    addr?.quarter ||
    addr?.city_district ||
    addr?.town ||
    addr?.village ||
    'Bengaluru';
  return area.trim();
}

function toPlace(item: NominatimItem, prefix = 'custom-osm'): Place {
  const lat = Number(item.lat);
  const lng = Number(item.lon);
  const shortName = deriveShortName(item);
  const area = deriveArea(item);
  return {
    id: `${prefix}-${item.place_id ?? `${lat.toFixed(4)}-${lng.toFixed(4)}`}`,
    name: item.display_name,
    shortName,
    kind: 'custom',
    area,
    lat,
    lng,
    tagline: `Pinned via OpenStreetMap · ${area}`,
    isCustom: true,
  };
}

export async function searchBengaluruPlaces(
  query: string,
  signal?: AbortSignal
): Promise<Place[]> {
  const trimmed = query.trim();
  if (trimmed.length < 3) return [];

  const params = new URLSearchParams({
    q: trimmed,
    format: 'jsonv2',
    addressdetails: '1',
    limit: '6',
    countrycodes: 'in',
    viewbox: BLR_VIEWBOX,
    bounded: '1',
  });

  try {
    const res = await fetch(`${NOMINATIM_BASE}/search?${params.toString()}`, {
      signal,
      headers: {
        Accept: 'application/json',
      },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as NominatimItem[];
    if (!Array.isArray(data)) return [];
    return data
      .filter((item) => {
        const lat = Number(item.lat);
        const lng = Number(item.lon);
        return Number.isFinite(lat) && Number.isFinite(lng);
      })
      .map((item) => toPlace(item, 'custom-osm'));
  } catch {
    return [];
  }
}

export function createFallbackPinPlace(
  lat: number,
  lng: number,
  role: 'origin' | 'destination'
): Place {
  const short = `${role === 'origin' ? 'Pickup' : 'Drop'} (${lat.toFixed(3)}, ${lng.toFixed(3)})`;
  return {
    id: `custom-pin-${role}-${lat.toFixed(5)}-${lng.toFixed(5)}`,
    name: `Dropped Pin · ${lat.toFixed(5)}, ${lng.toFixed(5)}, Bengaluru`,
    shortName: short,
    kind: 'custom',
    area: 'Custom Map Pin',
    lat,
    lng,
    tagline: 'Exact coordinates pinned on map',
    isCustom: true,
  };
}

export async function reverseGeocodeBengaluru(
  lat: number,
  lng: number,
  role: 'origin' | 'destination'
): Promise<Place> {
  const params = new URLSearchParams({
    lat: lat.toFixed(6),
    lon: lng.toFixed(6),
    format: 'jsonv2',
    zoom: '17',
    addressdetails: '1',
  });

  try {
    const res = await fetch(`${NOMINATIM_BASE}/reverse?${params.toString()}`, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return createFallbackPinPlace(lat, lng, role);
    const data = (await res.json()) as NominatimItem;
    if (!data || !data.display_name) return createFallbackPinPlace(lat, lng, role);
    const place = toPlace(data, `custom-pin-${role}`);
    // Override exact coordinates so marker stays where user dropped it
    return {
      ...place,
      id: `custom-pin-${role}-${lat.toFixed(5)}-${lng.toFixed(5)}`,
      lat,
      lng,
    };
  } catch {
    return createFallbackPinPlace(lat, lng, role);
  }
}
