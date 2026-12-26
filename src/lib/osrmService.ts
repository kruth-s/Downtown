import { haversineKm } from './metroGraph';

export interface RoadRouteResult {
  distanceKm: number;
  baseDurationMin: number;
  geometry: [number, number][]; // [lng, lat][]
  source: 'osrm-live' | 'estimated';
}

const routeCache = new Map<string, RoadRouteResult>();

function makeKey(a: [number, number], b: [number, number]): string {
  return `${a[0].toFixed(4)},${a[1].toFixed(4)}->${b[0].toFixed(4)},${b[1].toFixed(4)}`;
}

/**
 * Generates a realistic gently-curved fallback road polyline when OSRM is unreachable
 */
function buildCurvedFallback(from: [number, number], to: [number, number]): RoadRouteResult {
  const straightKm = haversineKm(from[1], from[0], to[1], to[0]);
  // Bengaluru urban road tortuosity ~ 1.34x
  const distanceKm = Number(Math.max(0.4, straightKm * 1.34).toFixed(2));
  const baseDurationMin = Math.max(3, Math.round((distanceKm / 26) * 60));

  const steps = 14;
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const len = Math.hypot(dx, dy) || 1;
  // gentle perpendicular arc so parallel segments stay visually distinguishable
  const nx = -dy / len;
  const ny = dx / len;
  const bow = Math.min(0.012, len * 0.14);

  const geometry: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const offset = Math.sin(t * Math.PI) * bow;
    geometry.push([from[0] + dx * t + nx * offset, from[1] + dy * t + ny * offset]);
  }

  return { distanceKm, baseDurationMin, geometry, source: 'estimated' };
}

export async function fetchRoadRoute(
  from: [number, number], // [lng, lat]
  to: [number, number]
): Promise<RoadRouteResult> {
  const key = makeKey(from, to);
  const cached = routeCache.get(key);
  if (cached) return cached;

  const fallback = buildCurvedFallback(from, to);

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3800);
    const url = `https://router.project-osrm.org/route/v1/driving/${from[0]},${from[1]};${to[0]},${to[1]}?overview=simplified&geometries=geojson`;
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error('OSRM non-200');
    const data = await res.json();
    const route = data?.routes?.[0];
    if (!route?.geometry?.coordinates?.length) throw new Error('No coords');

    const result: RoadRouteResult = {
      distanceKm: Number(Math.max(0.3, route.distance / 1000).toFixed(2)),
      baseDurationMin: Math.max(2, Math.round(route.duration / 60)),
      geometry: route.geometry.coordinates as [number, number][],
      source: 'osrm-live',
    };
    routeCache.set(key, result);
    return result;
  } catch {
    routeCache.set(key, fallback);
    return fallback;
  }
}

export function getCachedOrEstimatedRoad(from: [number, number], to: [number, number]): RoadRouteResult {
  const key = makeKey(from, to);
  return routeCache.get(key) ?? buildCurvedFallback(from, to);
}
