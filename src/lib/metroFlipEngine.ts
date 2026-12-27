import { PLACES } from '@/data/bengaluruData';
import { findMetroPath, findNearestStations, haversineKm } from './metroGraph';
import { getHourPeakProfile } from './weatherService';
import type { Place } from '@/types/commute';

export interface FloodChokepoint {
  id: string;
  name: string;
  lat: number;
  lng: number;
  baseRadiusKm: number;
  rainSensitivity: number; // higher = floods faster
  note: string;
}

export const BLR_CHOKEPOINTS: FloodChokepoint[] = [
  {
    id: 'cp-silk-board',
    name: 'Silk Board Junction',
    lat: 12.9177,
    lng: 77.6238,
    baseRadiusKm: 1.4,
    rainSensitivity: 1.25,
    note: 'Yellow Line skywalk bypasses severe rain gridlock.',
  },
  {
    id: 'cp-ecospace',
    name: 'Bellandur / Ecospace ORR',
    lat: 12.9278,
    lng: 77.6752,
    baseRadiusKm: 1.5,
    rainSensitivity: 1.45,
    note: 'Frequent surface waterlogging slows direct cabs drastically.',
  },
  {
    id: 'cp-panathur',
    name: 'Panathur / Marathahalli',
    lat: 12.9502,
    lng: 77.7025,
    baseRadiusKm: 1.35,
    rainSensitivity: 1.35,
    note: 'Railway underpass bottleneck during >3 mm/hr rain.',
  },
  {
    id: 'cp-krpura',
    name: 'KR Pura Hanging Bridge',
    lat: 13.0006,
    lng: 77.6778,
    baseRadiusKm: 1.25,
    rainSensitivity: 1.15,
    note: 'Purple Line terminal bridge avoids merge backups.',
  },
  {
    id: 'cp-hebbal',
    name: 'Hebbal Flyover',
    lat: 13.0358,
    lng: 77.597,
    baseRadiusKm: 1.2,
    rainSensitivity: 1.05,
    note: 'North ORR choke point on rainy evenings.',
  },
];

export interface GridFlipCell {
  id: string;
  lng: number;
  lat: number;
  cabMin: number;
  hybridMin: number;
  deltaMin: number; // positive => Metro Split FASTER than Direct Cab
  winner: 'metro' | 'tie' | 'cab';
  entryStation: string;
  exitStation: string;
}

export interface NeighborhoodFlipResult {
  place: Place;
  cabMin: number;
  hybridMin: number;
  deltaMin: number; // cabMin - hybridMin
  winner: 'metro' | 'tie' | 'cab';
  flipRainMm: number | null; // rain mm/hr where Metro Split becomes faster (0 = already faster, null = never)
  entryStation: string;
  exitStation: string;
}

// Compute chokepoint delay penalty for a road segment crossing near Bengaluru flood zones
function chokepointRainPenalty(
  fromLat: number,
  fromLng: number,
  toLat: number,
  toLng: number,
  rainMm: number
): number {
  if (rainMm <= 0.2) return 0;
  let penalty = 0;
  const midLat = (fromLat + toLat) / 2;
  const midLng = (fromLng + toLng) / 2;

  for (const cp of BLR_CHOKEPOINTS) {
    const d1 = haversineKm(fromLat, fromLng, cp.lat, cp.lng);
    const d2 = haversineKm(midLat, midLng, cp.lat, cp.lng);
    const d3 = haversineKm(toLat, toLng, cp.lat, cp.lng);
    const minDist = Math.min(d1, d2, d3);
    const impactRadius = cp.baseRadiusKm + rainMm * 0.14;
    if (minDist < impactRadius) {
      const proximity = 1 - minDist / impactRadius;
      penalty += proximity * rainMm * cp.rainSensitivity * 0.85;
    }
  }
  return Math.min(28, penalty);
}

/**
 * Evaluates Direct Cab vs Best Metro Split travel time from an arbitrary (lat, lng)
 * to a destination Tech Park at a given hour and rain intensity (0..15 mm/hr).
 */
export function evaluateFlipPoint(
  originLat: number,
  originLng: number,
  dest: Place,
  hour: number,
  rainMm: number
): {
  cabMin: number;
  hybridMin: number;
  deltaMin: number;
  winner: 'metro' | 'tie' | 'cab';
  entryStation: string;
  exitStation: string;
} {
  const peak = getHourPeakProfile(hour);
  // Rain sharply slows surface cabs (waterlogging, low visibility, extra brake-waves)
  const rainSurfaceFactor = 1 + Math.min(1.05, rainMm * 0.068);
  const directDistKm = Math.max(0.6, haversineKm(originLat, originLng, dest.lat, dest.lng) * 1.34);
  const baseCabFreeFlowMin = (directDistKm / 26) * 60;
  const cpDelay = chokepointRainPenalty(originLat, originLng, dest.lat, dest.lng, rainMm);
  const cabMin = Math.max(6, Math.round(baseCabFreeFlowMin * peak.congestionFactor * rainSurfaceFactor + cpDelay));

  // Best Metro Split path
  const startCands = findNearestStations(originLat, originLng, 2);
  const endCands = findNearestStations(dest.lat, dest.lng, 2);

  let bestHybrid = Infinity;
  let entryStation = '—';
  let exitStation = '—';

  // Rain affects only short first/last mile road links; elevated/underground Metro is 100% weather-proof!
  const shortRoadFactor = Math.min(1.75, 1 + rainMm * 0.032) * Math.min(1.45, peak.congestionFactor * 0.78);

  for (const sc of startCands) {
    for (const dc of endCands) {
      if (sc.station.id === dc.station.id) continue;
      const metro = findMetroPath(sc.station.id, dc.station.id);
      if (!metro) continue;
      const firstKm = Math.max(0.2, sc.distKm * 1.25);
      const lastKm = Math.max(0.2, dc.distKm * 1.25);
      const firstMin = firstKm <= 0.9 ? (firstKm / 4.5) * 60 : ((firstKm / 22) * 60) * shortRoadFactor + 2;
      const lastMin = lastKm <= 0.9 ? (lastKm / 4.5) * 60 : ((lastKm / 21) * 60) * shortRoadFactor + 2;
      const waitTransferMin = 3 + metro.interchanges.length * 3.5;
      const total = firstMin + metro.totalDurationMin + lastMin + waitTransferMin;
      if (total < bestHybrid) {
        bestHybrid = total;
        entryStation = sc.station.shortName;
        exitStation = dc.station.shortName;
      }
    }
  }

  const hybridMin = Number.isFinite(bestHybrid) ? Math.round(bestHybrid) : cabMin + 12;
  const deltaMin = cabMin - hybridMin;
  const winner: 'metro' | 'tie' | 'cab' =
    deltaMin >= 2 ? 'metro' : deltaMin <= -2 ? 'cab' : 'tie';

  return { cabMin, hybridMin, deltaMin, winner, entryStation, exitStation };
}

// Precomputed Bengaluru grid coordinates covering major IT & residential corridors
const LNG_MIN = 77.49;
const LNG_MAX = 77.77;
const LAT_MIN = 12.83;
const LAT_MAX = 13.09;
const COLS = 17;
const ROWS = 15;

export const GRID_STEP_LNG = (LNG_MAX - LNG_MIN) / COLS;
export const GRID_STEP_LAT = (LAT_MAX - LAT_MIN) / ROWS;

const GRID_CENTERS: { id: string; lng: number; lat: number }[] = [];
for (let r = 0; r < ROWS; r++) {
  for (let c = 0; c < COLS; c++) {
    GRID_CENTERS.push({
      id: `g-${r}-${c}`,
      lng: LNG_MIN + (c + 0.5) * GRID_STEP_LNG,
      lat: LAT_MIN + (r + 0.5) * GRID_STEP_LAT,
    });
  }
}

export function computeGridFlipCells(dest: Place, hour: number, rainMm: number): GridFlipCell[] {
  return GRID_CENTERS.map((cell) => {
    const res = evaluateFlipPoint(cell.lat, cell.lng, dest, hour, rainMm);
    return {
      ...cell,
      ...res,
    };
  });
}

export function buildGridGeoJSON(cells: GridFlipCell[]) {
  const halfLng = GRID_STEP_LNG * 0.5;
  const halfLat = GRID_STEP_LAT * 0.5;

  return {
    type: 'FeatureCollection' as const,
    features: cells.map((cell) => {
      // Normalized intensity for smooth visual shading
      const clampedDelta = Math.max(-22, Math.min(28, cell.deltaMin));
      return {
        type: 'Feature' as const,
        properties: {
          id: cell.id,
          deltaMin: cell.deltaMin,
          cabMin: cell.cabMin,
          hybridMin: cell.hybridMin,
          winner: cell.winner,
          norm: clampedDelta,
        },
        geometry: {
          type: 'Polygon' as const,
          coordinates: [
            [
              [cell.lng - halfLng, cell.lat - halfLat],
              [cell.lng + halfLng, cell.lat - halfLat],
              [cell.lng + halfLng, cell.lat + halfLat],
              [cell.lng - halfLng, cell.lat + halfLat],
              [cell.lng - halfLng, cell.lat - halfLat],
            ],
          ],
        },
      };
    }),
  };
}

export function computeNeighborhoodFlips(
  dest: Place,
  hour: number,
  rainMm: number
): NeighborhoodFlipResult[] {
  const origins = PLACES.filter((p) => p.id !== dest.id && p.kind !== 'techpark');

  return origins
    .map((place) => {
      const current = evaluateFlipPoint(place.lat, place.lng, dest, hour, rainMm);

      // Find exact flip rain threshold between 0..15 mm/hr (step 0.5)
      let flipRainMm: number | null = null;
      for (let r = 0; r <= 15; r += 0.5) {
        const probe = evaluateFlipPoint(place.lat, place.lng, dest, hour, r);
        if (probe.deltaMin >= 1) {
          flipRainMm = r;
          break;
        }
      }

      return {
        place,
        ...current,
        flipRainMm,
      };
    })
    .sort((a, b) => b.deltaMin - a.deltaMin);
}

/**
 * Generates curve data of "% of Bengaluru cells where Metro Split is faster" vs Rain mm/hr (0..15)
 */
export function computeFlipCurve(dest: Place, hour: number) {
  const points: { rain: number; metroWinPct: number; flippedCount: number }[] = [];
  const total = GRID_CENTERS.length || 1;
  for (let r = 0; r <= 15; r += 1) {
    let wins = 0;
    for (const cell of GRID_CENTERS) {
      const res = evaluateFlipPoint(cell.lat, cell.lng, dest, hour, r);
      if (res.deltaMin >= 1) wins++;
    }
    points.push({
      rain: r,
      metroWinPct: Math.round((wins / total) * 100),
      flippedCount: wins,
    });
  }
  return points;
}
