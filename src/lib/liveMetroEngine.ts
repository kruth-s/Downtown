import { METRO_LINE_META, METRO_LINE_PATHS, METRO_STATIONS } from '@/data/bengaluruData';
import { haversineKm } from './metroGraph';
import type { MetroLineId, MetroStation } from '@/types/commute';

export interface LineTimetable {
  line: MetroLineId;
  firstTrainTime: string;     // "05:00"
  lastTrainTime: string;      // "23:00"
  peakHeadwaySec: number;     // e.g. 300s (5 min)
  offPeakHeadwaySec: number;  // e.g. 480s (8 min)
  dwellSec: number;           // seconds stopped at each station (e.g. 25s)
  avgSpeedKmh: number;        // cruising speed between stations (e.g. 38-45 km/h)
  trainsPerDirection?: number; // optional explicit fleet cap
}

export interface CustomTripTiming {
  trainId: string;
  line: MetroLineId;
  direction: 'forward' | 'reverse';
  departureSec: number; // seconds from midnight
  stopOffsetsSec?: number[]; // optional per-station offsets from departure
}

export interface NextStationETA {
  station: MetroStation;
  etaSec: number;
  etaClock: string;
  distanceKm: number;
  stopIndex: number;
  isCurrentStop: boolean;
}

export interface LiveTrainState {
  id: string;
  code: string; // e.g. P-104
  line: MetroLineId;
  lineName: string;
  color: string;
  direction: 'forward' | 'reverse';
  headsign: string; // e.g. "Whitefield (Kadugodi)"
  originName: string;
  lat: number;
  lng: number;
  bearingDeg: number;
  status: 'boarding' | 'moving' | 'approaching';
  speedKmh: number;
  occupancyPct: number; // 0..100 estimated load
  coachLoads: number[]; // 6 coaches, 0..100 each
  currentStation: MetroStation;
  nextStation: MetroStation;
  progressPct: number; // 0..100 along full route
  dwellRemainingSec: number;
  upcomingStops: NextStationETA[];
}

export const DEFAULT_TIMETABLES: Record<MetroLineId, LineTimetable> = {
  purple: {
    line: 'purple',
    firstTrainTime: '05:00',
    lastTrainTime: '23:30',
    peakHeadwaySec: 300,     // 5 min peak
    offPeakHeadwaySec: 480,  // 8 min off-peak
    dwellSec: 28,
    avgSpeedKmh: 38,
    trainsPerDirection: 6,
  },
  green: {
    line: 'green',
    firstTrainTime: '05:00',
    lastTrainTime: '23:30',
    peakHeadwaySec: 320,     // ~5.3 min peak
    offPeakHeadwaySec: 510,  // 8.5 min off-peak
    dwellSec: 26,
    avgSpeedKmh: 37,
    trainsPerDirection: 5,
  },
  yellow: {
    line: 'yellow',
    firstTrainTime: '06:00',
    lastTrainTime: '22:30',
    peakHeadwaySec: 420,     // 7 min peak
    offPeakHeadwaySec: 600,  // 10 min off-peak
    dwellSec: 24,
    avgSpeedKmh: 40,
    trainsPerDirection: 4,
  },
};

const stationMap = new Map<string, MetroStation>(METRO_STATIONS.map((s) => [s.id, s]));

interface LineTrackCache {
  stations: MetroStation[];
  segDistKm: number[];
  segRunSec: number[];
  cumStopStartSec: number[]; // arrival time at station i from t=0 departure
  totalTripSec: number;
}

function parseClockToSec(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => Number(n) || 0);
  return h * 3600 + m * 60;
}

export function formatClockFromSec(totalSec: number): string {
  const norm = ((Math.floor(totalSec) % 86400) + 86400) % 86400;
  const h = Math.floor(norm / 3600);
  const m = Math.floor((norm % 3600) / 60);
  const s = norm % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatCountdown(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return rem === 0 ? `${m}m` : `${m}m ${String(rem).padStart(2, '0')}s`;
}

function computeBearingDeg(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = Math.PI / 180;
  const dLng = (lng2 - lng1) * toRad;
  const y = Math.sin(dLng) * Math.cos(lat2 * toRad);
  const x =
    Math.cos(lat1 * toRad) * Math.sin(lat2 * toRad) -
    Math.sin(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

function buildTrack(line: MetroLineId, tt: LineTimetable, reverse: boolean): LineTrackCache {
  const ids = METRO_LINE_PATHS[line];
  const orderedIds = reverse ? [...ids].reverse() : ids;
  const stations = orderedIds.map((id) => stationMap.get(id)!).filter(Boolean);

  const segDistKm: number[] = [];
  const segRunSec: number[] = [];
  const cumStopStartSec: number[] = [0];

  let elapsed = 0;
  for (let i = 0; i < stations.length - 1; i++) {
    const a = stations[i];
    const b = stations[i + 1];
    const dKm = Math.max(0.65, haversineKm(a.lat, a.lng, b.lat, b.lng) * 1.12);
    const runSec = Math.max(48, Math.round((dKm / Math.max(20, tt.avgSpeedKmh)) * 3600) + 18);
    segDistKm.push(dKm);
    segRunSec.push(runSec);
    elapsed += tt.dwellSec + runSec;
    cumStopStartSec.push(elapsed);
  }

  return {
    stations,
    segDistKm,
    segRunSec,
    cumStopStartSec,
    totalTripSec: elapsed + tt.dwellSec,
  };
}

function deterministicHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function buildCoachLoads(baseLoad: number, seed: string): number[] {
  const h = deterministicHash(seed);
  return [0, 1, 2, 3, 4, 5].map((idx) => {
    const centerBias = idx === 2 || idx === 3 ? 12 : idx === 0 ? -10 : 0;
    const jitter = ((h >> (idx * 3)) % 17) - 8;
    return Math.max(12, Math.min(98, Math.round(baseLoad + centerBias + jitter)));
  });
}

function isPeakTime(secOfDay: number): boolean {
  const hour = (secOfDay % 86400) / 3600;
  return (hour >= 8.25 && hour <= 11.0) || (hour >= 17.25 && hour <= 21.0);
}

/**
 * Computes every live active Namma Metro train position, speed, occupancy,
 * bearing angle, and exact next-station ETAs at the given simulation clock (seconds since midnight).
 */
export function computeLiveTrains(params: {
  simSecOfDay: number;
  timetables: Record<MetroLineId, LineTimetable>;
  customTrips?: CustomTripTiming[];
}): LiveTrainState[] {
  const { simSecOfDay, timetables, customTrips } = params;
  const nowSec = ((simSecOfDay % 86400) + 86400) % 86400;
  const peak = isPeakTime(nowSec);
  const trains: LiveTrainState[] = [];

  const evalSingleTrain = (
    id: string,
    code: string,
    line: MetroLineId,
    direction: 'forward' | 'reverse',
    tt: LineTimetable,
    track: LineTrackCache,
    tripElapsedSec: number
  ) => {
    const { stations, segDistKm, segRunSec, cumStopStartSec, totalTripSec } = track;
    if (tripElapsedSec < 0 || tripElapsedSec > totalTripSec || stations.length < 2) return;

    // Locate which station / segment the train occupies
    let segIdx = 0;
    let status: LiveTrainState['status'] = 'moving';
    let dwellRemainingSec = 0;
    let lat = stations[0].lat;
    let lng = stations[0].lng;
    let bearingDeg = 0;
    let speedKmh = tt.avgSpeedKmh;
    let currentStation = stations[0];
    let nextStation = stations[1];
    let upcomingStartIdx = 1;
    let distRemainingOnSegKm = 0;
    let timeRemainingOnSegSec = 0;

    let found = false;
    for (let i = 0; i < stations.length - 1; i++) {
      const stopArrive = cumStopStartSec[i];
      const depart = stopArrive + tt.dwellSec;
      const nextArrive = cumStopStartSec[i + 1];

      if (tripElapsedSec >= stopArrive && tripElapsedSec < depart) {
        // Dwelling / boarding at station i
        segIdx = i;
        status = 'boarding';
        dwellRemainingSec = Math.ceil(depart - tripElapsedSec);
        lat = stations[i].lat;
        lng = stations[i].lng;
        bearingDeg = computeBearingDeg(
          stations[i].lat,
          stations[i].lng,
          stations[i + 1].lat,
          stations[i + 1].lng
        );
        speedKmh = 0;
        currentStation = stations[i];
        nextStation = stations[i + 1];
        upcomingStartIdx = i;
        distRemainingOnSegKm = 0;
        timeRemainingOnSegSec = 0;
        found = true;
        break;
      }

      if (tripElapsedSec >= depart && tripElapsedSec < nextArrive) {
        // Moving between station i and station i+1
        segIdx = i;
        const frac = (tripElapsedSec - depart) / Math.max(1, segRunSec[i]);
        // Smooth acceleration / deceleration ease curve
        const eased = frac < 0.12
          ? (frac / 0.12) * 0.08
          : frac > 0.88
          ? 0.92 + ((frac - 0.88) / 0.12) * 0.08
          : 0.08 + ((frac - 0.12) / 0.76) * 0.84;

        lat = stations[i].lat + (stations[i + 1].lat - stations[i].lat) * eased;
        lng = stations[i].lng + (stations[i + 1].lng - stations[i].lng) * eased;
        bearingDeg = computeBearingDeg(
          stations[i].lat,
          stations[i].lng,
          stations[i + 1].lat,
          stations[i + 1].lng
        );

        const speedCurve = Math.sin(Math.min(1, Math.max(0, frac)) * Math.PI);
        speedKmh = Math.max(14, Math.round(tt.avgSpeedKmh * 1.48 * (0.4 + 0.6 * speedCurve)));
        status = frac > 0.78 ? 'approaching' : 'moving';
        currentStation = stations[i];
        nextStation = stations[i + 1];
        upcomingStartIdx = i + 1;
        distRemainingOnSegKm = segDistKm[i] * (1 - eased);
        timeRemainingOnSegSec = nextArrive - tripElapsedSec;
        found = true;
        break;
      }
    }

    if (!found) return;

    // Build exact upcoming station ETA list (next 8 stops)
    const upcomingStops: NextStationETA[] = [];
    if (status === 'boarding') {
      upcomingStops.push({
        station: stations[upcomingStartIdx],
        etaSec: 0,
        etaClock: formatClockFromSec(nowSec),
        distanceKm: 0,
        stopIndex: upcomingStartIdx,
        isCurrentStop: true,
      });
      let accDist = 0;
      for (let k = upcomingStartIdx + 1; k < Math.min(stations.length, upcomingStartIdx + 8); k++) {
        accDist += segDistKm[k - 1] ?? 1;
        const etaSec = Math.max(0, cumStopStartSec[k] - tripElapsedSec);
        upcomingStops.push({
          station: stations[k],
          etaSec,
          etaClock: formatClockFromSec(nowSec + etaSec),
          distanceKm: Number(accDist.toFixed(2)),
          stopIndex: k,
          isCurrentStop: false,
        });
      }
    } else {
      let accDist = distRemainingOnSegKm;
      for (let k = upcomingStartIdx; k < Math.min(stations.length, upcomingStartIdx + 8); k++) {
        if (k > upcomingStartIdx) accDist += segDistKm[k - 1] ?? 1;
        const etaSec = Math.max(1, k === upcomingStartIdx ? timeRemainingOnSegSec : cumStopStartSec[k] - tripElapsedSec);
        upcomingStops.push({
          station: stations[k],
          etaSec,
          etaClock: formatClockFromSec(nowSec + etaSec),
          distanceKm: Number(accDist.toFixed(2)),
          stopIndex: k,
          isCurrentStop: false,
        });
      }
    }

    // Realistic occupancy based on peak hours + mid-corridor density
    const midFactor = Math.sin((segIdx / Math.max(1, stations.length - 1)) * Math.PI);
    const baseOcc = (peak ? 62 : 34) + midFactor * (peak ? 28 : 18);
    const jitter = (deterministicHash(code) % 13) - 6;
    const occupancyPct = Math.max(16, Math.min(96, Math.round(baseOcc + jitter)));

    trains.push({
      id,
      code,
      line,
      lineName: METRO_LINE_META[line].name,
      color: METRO_LINE_META[line].color,
      direction,
      headsign: stations[stations.length - 1].name,
      originName: stations[0].name,
      lat,
      lng,
      bearingDeg,
      status,
      speedKmh,
      occupancyPct,
      coachLoads: buildCoachLoads(occupancyPct, code),
      currentStation,
      nextStation,
      progressPct: Math.round((tripElapsedSec / Math.max(1, totalTripSec)) * 100),
      dwellRemainingSec,
      upcomingStops,
    });
  };

  // Evaluate custom imported trips first if supplied
  if (customTrips && customTrips.length > 0) {
    for (const trip of customTrips) {
      const tt = timetables[trip.line] ?? DEFAULT_TIMETABLES[trip.line];
      const track = buildTrack(trip.line, tt, trip.direction === 'reverse');
      const elapsed = nowSec - trip.departureSec;
      if (elapsed >= 0 && elapsed <= track.totalTripSec) {
        evalSingleTrain(
          `custom-${trip.trainId}`,
          trip.trainId,
          trip.line,
          trip.direction,
          tt,
          track,
          elapsed
        );
      }
    }
  }

  // Always run headway-driven timetable fleet for lines without overriding custom trips
  (['purple', 'green', 'yellow'] as MetroLineId[]).forEach((line) => {
    const hasCustomForLine = customTrips?.some((c) => c.line === line) ?? false;
    if (hasCustomForLine) return;

    const tt = timetables[line];
    const startSec = parseClockToSec(tt.firstTrainTime);
    const endSec = parseClockToSec(tt.lastTrainTime);
    if (nowSec < startSec || nowSec > endSec + 3600) return;

    const headway = peak ? tt.peakHeadwaySec : tt.offPeakHeadwaySec;
    const prefix = line === 'purple' ? 'P' : line === 'green' ? 'G' : 'Y';

    (['forward', 'reverse'] as const).forEach((dir) => {
      const track = buildTrack(line, tt, dir === 'reverse');
      const fleetCount = tt.trainsPerDirection ?? Math.max(3, Math.ceil(track.totalTripSec / headway));
      // Spread trains evenly around the trip duration using exact modulo against simulation clock
      const phaseOffset = dir === 'reverse' ? headway * 0.45 : 0;
      const spacing = Math.max(headway, track.totalTripSec / fleetCount);

      for (let i = 0; i < fleetCount; i++) {
        const rawPos = (nowSec - startSec + phaseOffset + i * spacing) % (fleetCount * spacing);
        if (rawPos <= track.totalTripSec) {
          const trainNum = (dir === 'forward' ? 101 : 201) + i;
          const code = `${prefix}-${trainNum}`;
          evalSingleTrain(`${line}-${dir}-${i}`, code, line, dir, tt, track, rawPos);
        }
      }
    });
  });

  return trains;
}

/**
 * Parses user-provided JSON or CSV timetable data into CustomTripTiming entries.
 * Supports:
 * - JSON array: [{ "trainId": "P-901", "line": "purple", "direction": "forward", "departure": "09:15" }]
 * - CSV lines:  trainId,line,direction,departure
 */
export function parseTimetableImport(rawText: string): {
  trips: CustomTripTiming[];
  error?: string;
} {
  const trimmed = rawText.trim();
  if (!trimmed) return { trips: [], error: 'Paste JSON or CSV timetable data first.' };

  const validLines = new Set<MetroLineId>(['purple', 'green', 'yellow']);

  try {
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      const parsed = JSON.parse(trimmed);
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      const trips: CustomTripTiming[] = arr
        .filter((row) => row && row.line && row.departure)
        .map((row, idx) => {
          const line = String(row.line).toLowerCase() as MetroLineId;
          if (!validLines.has(line)) throw new Error(`Unknown line "${row.line}" — use purple, green, or yellow.`);
          const dirRaw = String(row.direction ?? 'forward').toLowerCase();
          return {
            trainId: String(row.trainId ?? `${line[0].toUpperCase()}-C${idx + 1}`),
            line,
            direction: dirRaw.startsWith('rev') || dirRaw.startsWith('west') || dirRaw.startsWith('north')
              ? 'reverse'
              : 'forward',
            departureSec: parseClockToSec(String(row.departure)),
          };
        });
      if (trips.length === 0) return { trips: [], error: 'No valid trips found in JSON.' };
      return { trips };
    }

    // CSV mode
    const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const dataLines = lines[0].toLowerCase().includes('line') ? lines.slice(1) : lines;
    const trips: CustomTripTiming[] = dataLines.map((row, idx) => {
      const parts = row.split(',').map((s) => s.trim());
      if (parts.length < 4) {
        throw new Error(`Row ${idx + 1} needs 4 columns: trainId,line,direction,departure`);
      }
      const line = parts[1].toLowerCase() as MetroLineId;
      if (!validLines.has(line)) throw new Error(`Unknown line "${parts[1]}" on row ${idx + 1}.`);
      const dir = parts[2].toLowerCase().startsWith('rev') ? 'reverse' : 'forward';
      return {
        trainId: parts[0] || `${line[0].toUpperCase()}-C${idx + 1}`,
        line,
        direction: dir,
        departureSec: parseClockToSec(parts[3]),
      };
    });
    if (trips.length === 0) return { trips: [], error: 'No valid rows found in CSV.' };
    return { trips };
  } catch (err) {
    return {
      trips: [],
      error: err instanceof Error ? err.message : 'Could not parse timetable data.',
    };
  }
}

export const SAMPLE_TIMETABLE_CSV = `trainId,line,direction,departure
P-901,purple,forward,19:00
P-902,purple,forward,19:06
P-903,purple,reverse,19:02
G-801,green,forward,19:01
G-802,green,reverse,19:04
Y-701,yellow,forward,19:03
Y-702,yellow,reverse,19:08`;
