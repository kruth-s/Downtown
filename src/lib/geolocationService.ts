import { createFallbackPinPlace, reverseGeocodeBengaluru } from '@/lib/geocodingService';
import type { Place } from '@/types/commute';

export interface GeolocationResult {
  place: Place;
  accuracyMeters: number;
  inBengaluru: boolean;
}

export class GeolocationServiceError extends Error {
  code: 'unsupported' | 'denied' | 'unavailable' | 'timeout';

  constructor(code: GeolocationServiceError['code'], message: string) {
    super(message);
    this.name = 'GeolocationServiceError';
    this.code = code;
  }
}

const BLR_BOUNDS = {
  minLat: 12.65,
  maxLat: 13.25,
  minLng: 77.3,
  maxLng: 77.95,
};

export function isWithinBengaluru(lat: number, lng: number): boolean {
  return (
    lat >= BLR_BOUNDS.minLat &&
    lat <= BLR_BOUNDS.maxLat &&
    lng >= BLR_BOUNDS.minLng &&
    lng <= BLR_BOUNDS.maxLng
  );
}

/**
 * Fetches the user's current GPS position via the browser Geolocation API
 * and resolves a human-readable Bengaluru pickup place via Nominatim.
 */
export function getCurrentPositionAsync(options?: PositionOptions): Promise<GeolocationPosition> {
  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
    return Promise.reject(
      new GeolocationServiceError('unsupported', 'Geolocation is not supported in this browser.')
    );
  }

  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      resolve,
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(
            new GeolocationServiceError(
              'denied',
              'Location permission denied. Enable GPS access or drop a pin on the map.'
            )
          );
        } else if (err.code === err.TIMEOUT) {
          reject(
            new GeolocationServiceError(
              'timeout',
              'GPS lookup timed out. Try again or pick a spot manually.'
            )
          );
        } else {
          reject(
            new GeolocationServiceError(
              'unavailable',
              'Could not determine your location right now.'
            )
          );
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 9000,
        maximumAge: 30000,
        ...options,
      }
    );
  });
}

export async function resolveCurrentBengaluruPlace(): Promise<GeolocationResult> {
  const pos = await getCurrentPositionAsync();
  const { latitude: lat, longitude: lng, accuracy } = pos.coords;
  const inBengaluru = isWithinBengaluru(lat, lng);

  let place: Place;
  try {
    place = await reverseGeocodeBengaluru(lat, lng, 'origin');
  } catch {
    place = createFallbackPinPlace(lat, lng, 'origin');
  }

  return {
    place: {
      ...place,
      id: `gps-${lat.toFixed(4)}-${lng.toFixed(4)}`,
      shortName: place.shortName || 'My Location',
      tagline: inBengaluru
        ? `Current GPS location (±${Math.round(accuracy)}m)`
        : `Outside Bengaluru bounds (±${Math.round(accuracy)}m)`,
      isCustom: true,
    },
    accuracyMeters: Math.round(accuracy),
    inBengaluru,
  };
}
