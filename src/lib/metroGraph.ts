import { METRO_LINE_PATHS, METRO_STATIONS } from '@/data/bengaluruData';
import type { MetroLineId, MetroStation } from '@/types/commute';

export interface MetroPathResult {
  stations: MetroStation[];
  segments: {
    line: MetroLineId;
    stations: MetroStation[];
    distanceKm: number;
    durationMin: number;
  }[];
  totalDistanceKm: number;
  totalDurationMin: number;
  fareINR: number;
  interchanges: MetroStation[];
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const stationMap = new Map<string, MetroStation>(METRO_STATIONS.map((s) => [s.id, s]));

interface GraphEdge {
  to: string;
  line: MetroLineId;
  distKm: number;
}

const adjacency = new Map<string, GraphEdge[]>();
for (const [line, ids] of Object.entries(METRO_LINE_PATHS) as [MetroLineId, string[]][]) {
  for (let i = 0; i < ids.length - 1; i++) {
    const a = stationMap.get(ids[i]);
    const b = stationMap.get(ids[i + 1]);
    if (!a || !b) continue;
    const distKm = Math.max(0.7, haversineKm(a.lat, a.lng, b.lat, b.lng) * 1.12);
    if (!adjacency.has(a.id)) adjacency.set(a.id, []);
    if (!adjacency.has(b.id)) adjacency.set(b.id, []);
    adjacency.get(a.id)!.push({ to: b.id, line, distKm });
    adjacency.get(b.id)!.push({ to: a.id, line, distKm });
  }
}

export function findNearestStations(lat: number, lng: number, limit = 3): { station: MetroStation; distKm: number }[] {
  return METRO_STATIONS.map((station) => ({
    station,
    distKm: haversineKm(lat, lng, station.lat, station.lng),
  }))
    .sort((a, b) => a.distKm - b.distKm)
    .slice(0, limit);
}

/**
 * BMRCL-inspired distance slab fare model (INR, NCMC/QR smart card baseline)
 */
export function computeMetroFareINR(distanceKm: number): number {
  if (distanceKm <= 2) return 10;
  if (distanceKm <= 4) return 20;
  if (distanceKm <= 6) return 30;
  if (distanceKm <= 8) return 40;
  if (distanceKm <= 10) return 50;
  if (distanceKm <= 15) return 60;
  if (distanceKm <= 20) return 70;
  if (distanceKm <= 25) return 80;
  return 90;
}

/**
 * Dijkstra shortest-time path across Purple, Green, and Yellow lines with interchange penalty
 */
export function findMetroPath(startId: string, endId: string): MetroPathResult | null {
  if (startId === endId) return null;

  interface NodeState {
    key: string;
    stationId: string;
    line: MetroLineId | null;
    costMin: number;
    distKm: number;
    path: { stationId: string; line: MetroLineId | null }[];
  }

  const best = new Map<string, number>();
  const pq: NodeState[] = [{ key: `${startId}|none`, stationId: startId, line: null, costMin: 0, distKm: 0, path: [{ stationId: startId, line: null }] }];
  best.set(`${startId}|none`, 0);

  let winner: NodeState | null = null;

  while (pq.length > 0) {
    pq.sort((a, b) => a.costMin - b.costMin);
    const cur = pq.shift()!;
    if (cur.stationId === endId) {
      winner = cur;
      break;
    }
    const edges = adjacency.get(cur.stationId) ?? [];
    for (const edge of edges) {
      // Average Metro speed ~34 km/h + ~0.6 min dwell per stop
      const hopMin = (edge.distKm / 34) * 60 + 0.65;
      const transferPenalty = cur.line && cur.line !== edge.line ? 4.5 : 0;
      const nextCost = cur.costMin + hopMin + transferPenalty;
      const nextKey = `${edge.to}|${edge.line}`;
      if (nextCost < (best.get(nextKey) ?? Infinity)) {
        best.set(nextKey, nextCost);
        pq.push({
          key: nextKey,
          stationId: edge.to,
          line: edge.line,
          costMin: nextCost,
          distKm: cur.distKm + edge.distKm,
          path: [...cur.path, { stationId: edge.to, line: edge.line }],
        });
      }
    }
  }

  if (!winner || winner.path.length < 2) return null;

  const stations = winner.path.map((p) => stationMap.get(p.stationId)!).filter(Boolean);
  const segments: MetroPathResult['segments'] = [];
  const interchanges: MetroStation[] = [];

  let currentLine = winner.path[1].line!;
  let segStations: MetroStation[] = [stations[0]];
  let segDist = 0;

  for (let i = 1; i < winner.path.length; i++) {
    const prev = stations[i - 1];
    const curr = stations[i];
    const line = winner.path[i].line!;
    const hopDist = Math.max(0.7, haversineKm(prev.lat, prev.lng, curr.lat, curr.lng) * 1.12);

    if (line !== currentLine) {
      segments.push({
        line: currentLine,
        stations: segStations,
        distanceKm: Number(segDist.toFixed(2)),
        durationMin: Math.round((segDist / 34) * 60 + (segStations.length - 1) * 0.65),
      });
      interchanges.push(prev);
      currentLine = line;
      segStations = [prev, curr];
      segDist = hopDist;
    } else {
      segStations.push(curr);
      segDist += hopDist;
    }
  }

  segments.push({
    line: currentLine,
    stations: segStations,
    distanceKm: Number(segDist.toFixed(2)),
    durationMin: Math.round((segDist / 34) * 60 + (segStations.length - 1) * 0.65),
  });

  const totalDistanceKm = Number(winner.distKm.toFixed(2));
  const totalDurationMin = Math.max(4, Math.round(winner.costMin));
  return {
    stations,
    segments,
    totalDistanceKm,
    totalDurationMin,
    fareINR: computeMetroFareINR(totalDistanceKm),
    interchanges,
  };
}
