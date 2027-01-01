import { DEFAULT_PERSONAL_VEHICLE, METRO_LINE_META, getParkingFeeForPlace } from '@/data/bengaluruData';
import { getCoachExitHint } from '@/data/stationExitData';
import { findMetroPath, findNearestStations, haversineKm } from './metroGraph';
import { getCachedOrEstimatedRoad } from './osrmService';
import { getHourPeakProfile } from './weatherService';
import type {
  CommuteOption,
  ModeType,
  ParetoWeights,
  PersonalVehicleConfig,
  Place,
  ProviderId,
  RateCard,
  RouteLeg,
  RouteTag,
  WeatherState,
} from '@/types/commute';

const CO2_PER_KM: Record<ModeType, number> = {
  cab: 162,     // g CO2 / passenger-km (petrol hatchback/sedan BLR traffic)
  auto: 76,     // g CO2 / km (CNG/LPG auto-rickshaw)
  bike: 48,     // g CO2 / km (petrol 2-wheeler / lower for EV)
  metro: 14,    // g CO2 / passenger-km (BMRCL electric rail)
  feeder: 28,   // g CO2 / passenger-km (BMTC electric / shared bus)
  walk: 0,
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function buildDeepLink(
  provider: ProviderId,
  fromLat: number,
  fromLng: number,
  fromName: string,
  toLat: number,
  toLng: string | number,
  toName: string
): { deepLink: string; webFallbackUrl: string } {
  const encFrom = encodeURIComponent(fromName);
  const encTo = encodeURIComponent(toName);
  switch (provider) {
    case 'uber':
      return {
        deepLink: `uber://?action=setPickup&pickup[latitude]=${fromLat.toFixed(5)}&pickup[longitude]=${fromLng.toFixed(5)}&pickup[nickname]=${encFrom}&dropoff[latitude]=${toLat.toFixed(5)}&dropoff[longitude]=${Number(toLng).toFixed(5)}&dropoff[nickname]=${encTo}`,
        webFallbackUrl: `https://m.uber.com/ul/?action=setPickup&pickup[latitude]=${fromLat}&pickup[longitude]=${fromLng}&dropoff[latitude]=${toLat}&dropoff[longitude]=${toLng}`,
      };
    case 'ola':
      return {
        deepLink: `olacabs://app/launch?lat=${fromLat.toFixed(5)}&lng=${fromLng.toFixed(5)}&drop_lat=${toLat.toFixed(5)}&drop_lng=${Number(toLng).toFixed(5)}&category=mini`,
        webFallbackUrl: `https://book.olacabs.com/?pickup_lat=${fromLat}&pickup_lng=${fromLng}&drop_lat=${toLat}&drop_lng=${toLng}`,
      };
    case 'namma-yatri':
      return {
        deepLink: `nammayatri://open?pickup_lat=${fromLat.toFixed(5)}&pickup_lng=${fromLng.toFixed(5)}&drop_lat=${toLat.toFixed(5)}&drop_lng=${Number(toLng).toFixed(5)}`,
        webFallbackUrl: `https://www.nammayatri.in/`,
      };
    case 'rapido':
      return {
        deepLink: `rapido://book?pickupLat=${fromLat.toFixed(5)}&pickupLng=${fromLng.toFixed(5)}&dropLat=${toLat.toFixed(5)}&dropLng=${Number(toLng).toFixed(5)}`,
        webFallbackUrl: `https://www.rapido.bike/`,
      };
    case 'namma-metro':
      return {
        deepLink: `https://english.bmrc.co.in/route-planner/`,
        webFallbackUrl: `https://english.bmrc.co.in/`,
      };
    case 'bmtc':
      return {
        deepLink: `https://mybmtc.karnataka.gov.in/`,
        webFallbackUrl: `https://mybmtc.karnataka.gov.in/`,
      };
    case 'own-bike':
    case 'own-car':
      return {
        deepLink: `https://www.google.com/maps/dir/?api=1&origin=${fromLat.toFixed(5)},${fromLng.toFixed(5)}&destination=${toLat.toFixed(5)},${Number(toLng).toFixed(5)}&travelmode=driving`,
        webFallbackUrl: `https://www.google.com/maps/dir/?api=1&origin=${fromLat},${fromLng}&destination=${toLat},${toLng}&travelmode=driving`,
      };
    default:
      return {
        deepLink: `https://www.google.com/maps/dir/?api=1&origin=${fromLat},${fromLng}&destination=${toLat},${toLng}&travelmode=walking`,
        webFallbackUrl: `https://www.google.com/maps/dir/?api=1&origin=${fromLat},${fromLng}&destination=${toLat},${toLng}&travelmode=walking`,
      };
  }
}

function makeDirectLeg(params: {
  id: string;
  provider: ProviderId;
  providerLabel: string;
  mode: ModeType;
  label: string;
  origin: Place;
  dest: Place;
  distanceKm: number;
  baseDurationMin: number;
  geometry: [number, number][];
  baseFareINR: number;
  surgeMultiplier: number;
  congestionFactor: number;
  speedBoost: number; // bikes weave through BLR traffic faster!
  lineColor: string;
  apiSource: RouteLeg['apiSource'];
  notes?: string;
}): RouteLeg {
  const effectiveDuration = Math.max(
    4,
    Math.round(params.baseDurationMin * params.congestionFactor * params.speedBoost)
  );
  const costINR = Math.round(params.baseFareINR * params.surgeMultiplier);
  const links = buildDeepLink(
    params.provider,
    params.origin.lat,
    params.origin.lng,
    params.origin.shortName,
    params.dest.lat,
    params.dest.lng,
    params.dest.shortName
  );
  return {
    id: params.id,
    provider: params.provider,
    providerLabel: params.providerLabel,
    mode: params.mode,
    label: params.label,
    fromName: params.origin.shortName,
    toName: params.dest.shortName,
    fromCoords: [params.origin.lng, params.origin.lat],
    toCoords: [params.dest.lng, params.dest.lat],
    distanceKm: params.distanceKm,
    durationMin: effectiveDuration,
    costINR,
    baseFareINR: Math.round(params.baseFareINR),
    surgeMultiplier: Number(params.surgeMultiplier.toFixed(2)),
    co2Grams: Math.round(params.distanceKm * CO2_PER_KM[params.mode]),
    lineColor: params.lineColor,
    geometry: params.geometry,
    deepLink: links.deepLink,
    webFallbackUrl: links.webFallbackUrl,
    apiSource: params.apiSource,
    notes: params.notes,
  };
}

function makeShortLeg(params: {
  id: string;
  provider: ProviderId;
  providerLabel: string;
  mode: ModeType;
  label: string;
  fromName: string;
  toName: string;
  fromCoords: [number, number];
  toCoords: [number, number];
  distanceKm: number;
  surgeMultiplier: number;
  rateCard: RateCard;
  lineColor: string;
  congestionFactor: number;
}): RouteLeg {
  const d = Math.max(0.2, Number(params.distanceKm.toFixed(2)));
  let baseFare = 0;
  let durationMin = 4;
  let effectiveSurge = 1;
  let apiSource: RouteLeg['apiSource'] = 'rate-card';

  if (params.mode === 'walk') {
    baseFare = 0;
    durationMin = Math.max(2, Math.round((d / 4.6) * 60));
    apiSource = 'human';
  } else if (params.mode === 'feeder') {
    baseFare = d <= 3 ? 10 : d <= 6 ? 15 : 20;
    durationMin = Math.max(6, Math.round(((d / 16) * 60) * Math.min(1.35, params.congestionFactor * 0.85) + 4));
    apiSource = 'bmtc-slab';
  } else if (params.mode === 'bike') {
    baseFare = params.rateCard.rapidoBikeBase + Math.max(0, d - 1) * params.rateCard.rapidoBikePerKm;
    effectiveSurge = Math.min(1.55, 1 + (params.surgeMultiplier - 1) * 0.6);
    durationMin = Math.max(3, Math.round(((d / 24) * 60) * Math.min(1.25, params.congestionFactor * 0.72) + 2));
    apiSource = 'rate-card';
  } else {
    // auto / Namma Yatri
    baseFare = params.rateCard.autoBase + Math.max(0, d - 2) * params.rateCard.autoPerKm;
    effectiveSurge = Math.min(1.4, 1 + (params.surgeMultiplier - 1) * 0.45);
    durationMin = Math.max(4, Math.round(((d / 19) * 60) * Math.min(1.4, params.congestionFactor * 0.82) + 3));
    apiSource = params.provider === 'namma-yatri' ? 'beckn-ondc' : 'rate-card';
  }

  const road = getCachedOrEstimatedRoad(params.fromCoords, params.toCoords);
  const links = buildDeepLink(
    params.provider,
    params.fromCoords[1],
    params.fromCoords[0],
    params.fromName,
    params.toCoords[1],
    params.toCoords[0],
    params.toName
  );

  return {
    id: params.id,
    provider: params.provider,
    providerLabel: params.providerLabel,
    mode: params.mode,
    label: params.label,
    fromName: params.fromName,
    toName: params.toName,
    fromCoords: params.fromCoords,
    toCoords: params.toCoords,
    distanceKm: d,
    durationMin,
    costINR: Math.round(baseFare * effectiveSurge),
    baseFareINR: Math.round(baseFare),
    surgeMultiplier: Number(effectiveSurge.toFixed(2)),
    co2Grams: Math.round(d * CO2_PER_KM[params.mode]),
    lineColor: params.lineColor,
    geometry: road.geometry,
    deepLink: links.deepLink,
    webFallbackUrl: links.webFallbackUrl,
    apiSource,
  };
}

/**
 * Checks if option A strictly dominates option B on Cost, Time, CO2, and Surge Risk
 */
function dominates(a: CommuteOption, b: CommuteOption): boolean {
  const noWorse =
    a.totalCostINR <= b.totalCostINR &&
    a.totalDurationMin <= b.totalDurationMin &&
    a.totalCo2Grams <= b.totalCo2Grams &&
    a.surgeRiskPct <= b.surgeRiskPct;
  const strictlyBetter =
    a.totalCostINR < b.totalCostINR ||
    a.totalDurationMin < b.totalDurationMin ||
    a.totalCo2Grams < b.totalCo2Grams ||
    a.surgeRiskPct < b.surgeRiskPct;
  return noWorse && strictlyBetter;
}

export function rankParetoOptions(options: CommuteOption[], weights: ParetoWeights): CommuteOption[] {
  if (options.length === 0) return [];

  const maxCost = Math.max(...options.map((o) => o.totalCostINR), 1);
  const minCost = Math.min(...options.map((o) => o.totalCostINR));
  const maxTime = Math.max(...options.map((o) => o.totalDurationMin), 1);
  const minTime = Math.min(...options.map((o) => o.totalDurationMin));
  const maxCo2 = Math.max(...options.map((o) => o.totalCo2Grams), 1);
  const minCo2 = Math.min(...options.map((o) => o.totalCo2Grams));
  const maxSurge = Math.max(...options.map((o) => o.surgeRiskPct), 1);
  const minSurge = Math.min(...options.map((o) => o.surgeRiskPct));

  const wSum = Math.max(1, weights.cost + weights.time + weights.co2 + weights.surge);
  const norm = (val: number, min: number, max: number) =>
    max === min ? 1 : 1 - (val - min) / (max - min);

  const cheapest = [...options].sort((a, b) => a.totalCostINR - b.totalCostINR)[0]?.id;
  const fastest = [...options].sort((a, b) => a.totalDurationMin - b.totalDurationMin)[0]?.id;
  const greenest = [...options].sort((a, b) => a.totalCo2Grams - b.totalCo2Grams)[0]?.id;
  const lowestSurge = [...options].sort((a, b) => a.surgeRiskPct - b.surgeRiskPct)[0]?.id;
  const bestHybridId = options
    .filter((o) => o.kind === 'hybrid')
    .sort((a, b) => a.totalCostINR + a.totalDurationMin * 3.5 - (b.totalCostINR + b.totalDurationMin * 3.5))[0]?.id;

  const enriched = options.map((opt) => {
    const isParetoOptimal = !options.some((other) => other.id !== opt.id && dominates(other, opt));
    const score =
      ((norm(opt.totalCostINR, minCost, maxCost) * weights.cost +
        norm(opt.totalDurationMin, minTime, maxTime) * weights.time +
        norm(opt.totalCo2Grams, minCo2, maxCo2) * weights.co2 +
        norm(opt.surgeRiskPct, minSurge, maxSurge) * weights.surge) /
        wSum) *
      100;

    const tags: RouteTag[] = [];
    if (opt.id === bestHybridId) tags.push('Best Hybrid');
    if (isParetoOptimal) tags.push('Pareto Optimal');
    if (opt.id === cheapest) tags.push('Cheapest');
    if (opt.id === fastest) tags.push('Fastest');
    if (opt.id === greenest) tags.push('Greenest');
    if (opt.id === lowestSurge && opt.surgeRiskPct <= 20) tags.push('Surge-Proof');
    if (opt.primaryProvider === 'namma-yatri' && opt.kind === 'direct') tags.push('ONDC Direct');
    if (opt.kind === 'personal') tags.push('Own Vehicle');

    return {
      ...opt,
      isParetoOptimal,
      paretoScore: Math.round(score),
      tags: Array.from(new Set(tags)).slice(0, 3),
    };
  });

  return enriched.sort((a, b) => b.paretoScore - a.paretoScore);
}

export function computeCommuteOptions(params: {
  origin: Place;
  destination: Place;
  weather: WeatherState;
  hour: number;
  rateCard: RateCard;
  weights: ParetoWeights;
  personalVehicle?: PersonalVehicleConfig;
  roadOverride?: { distanceKm: number; baseDurationMin: number; geometry: [number, number][] };
}): CommuteOption[] {
  const { origin, destination, weather, hour, rateCard, weights } = params;
  const pv = params.personalVehicle ?? DEFAULT_PERSONAL_VEHICLE;
  const road =
    params.roadOverride ??
    getCachedOrEstimatedRoad([origin.lng, origin.lat], [destination.lng, destination.lat]);

  const peak = getHourPeakProfile(hour);
  const rainBoost = weather.surgeRainBoost * rateCard.rainBoostScale;
  const rawCabSurge = clamp(peak.surgeBase + rainBoost, 1.0, rateCard.peakMultiplierCap + 0.35);
  const autoSurge = clamp(1 + (rawCabSurge - 1) * 0.42, 1.0, 1.48);
  const bikeSurge = clamp(1 + (rawCabSurge - 1) * 0.56, 1.0, 1.65);
  const rainTimePenalty = weather.isRaining ? 1 + Math.min(0.32, weather.rainMmPerHr * 0.032) : 1;
  const congestionFactor = peak.congestionFactor * rainTimePenalty;

  const d = road.distanceKm;
  const options: CommuteOption[] = [];

  // 1. Uber Go Direct
  const uberBase = rateCard.uberGoBase + Math.max(0, d - 1.5) * rateCard.uberGoPerKm;
  const uberLeg = makeDirectLeg({
    id: 'leg-uber-go',
    provider: 'uber',
    providerLabel: 'Uber Go',
    mode: 'cab',
    label: 'Direct AC Cab',
    origin,
    dest: destination,
    distanceKm: d,
    baseDurationMin: road.baseDurationMin,
    geometry: road.geometry,
    baseFareINR: uberBase,
    surgeMultiplier: rawCabSurge * 1.04,
    congestionFactor,
    speedBoost: 1.0,
    lineColor: '#f43f5e',
    apiSource: 'rate-card',
    notes: 'Calibrated BLR Uber Go rate card + peak & Open-Meteo rain surge.',
  });
  options.push({
    id: 'opt-uber-go',
    kind: 'direct',
    title: 'Uber Go',
    subtitle: `Direct AC Cab · ${peak.label}${weather.isRaining ? ' + Rain Surge' : ''}`,
    primaryProvider: 'uber',
    legs: [uberLeg],
    totalDistanceKm: uberLeg.distanceKm,
    totalDurationMin: uberLeg.durationMin,
    totalCostINR: uberLeg.costINR,
    baseCostINR: uberLeg.baseFareINR,
    surgeExtraINR: Math.max(0, uberLeg.costINR - uberLeg.baseFareINR),
    avgSurgeMultiplier: uberLeg.surgeMultiplier,
    totalCo2Grams: uberLeg.co2Grams,
    surgeRiskPct: Math.round(clamp((uberLeg.surgeMultiplier - 0.92) * 82, 22, 98)),
    reliabilityScore: 76,
    paretoScore: 0,
    isParetoOptimal: false,
    tags: [],
    apiBadge: 'Calibrated Rate Model',
  });

  // 2. Ola Mini Direct
  const olaBase = rateCard.olaMiniBase + Math.max(0, d - 1.5) * rateCard.olaMiniPerKm;
  const olaLeg = makeDirectLeg({
    id: 'leg-ola-mini',
    provider: 'ola',
    providerLabel: 'Ola Mini',
    mode: 'cab',
    label: 'Direct Hatchback',
    origin,
    dest: destination,
    distanceKm: d,
    baseDurationMin: road.baseDurationMin,
    geometry: road.geometry,
    baseFareINR: olaBase,
    surgeMultiplier: rawCabSurge * 0.97,
    congestionFactor,
    speedBoost: 1.02,
    lineColor: '#fb7185',
    apiSource: 'rate-card',
    notes: 'Calibrated Bengaluru Ola Mini slab with dynamic surge curve.',
  });
  options.push({
    id: 'opt-ola-mini',
    kind: 'direct',
    title: 'Ola Mini',
    subtitle: `Direct Cab · Public rate card model`,
    primaryProvider: 'ola',
    legs: [olaLeg],
    totalDistanceKm: olaLeg.distanceKm,
    totalDurationMin: olaLeg.durationMin,
    totalCostINR: olaLeg.costINR,
    baseCostINR: olaLeg.baseFareINR,
    surgeExtraINR: Math.max(0, olaLeg.costINR - olaLeg.baseFareINR),
    avgSurgeMultiplier: olaLeg.surgeMultiplier,
    totalCo2Grams: olaLeg.co2Grams,
    surgeRiskPct: Math.round(clamp((olaLeg.surgeMultiplier - 0.94) * 78, 20, 95)),
    reliabilityScore: 72,
    paretoScore: 0,
    isParetoOptimal: false,
    tags: [],
    apiBadge: 'Calibrated Rate Model',
  });

  // 3. Namma Yatri Auto (ONDC / Beckn)
  const nyBase = rateCard.autoBase + Math.max(0, d - 2) * rateCard.autoPerKm;
  const nyLeg = makeDirectLeg({
    id: 'leg-ny-auto',
    provider: 'namma-yatri',
    providerLabel: 'Namma Yatri',
    mode: 'auto',
    label: 'ONDC Zero-Commission Auto',
    origin,
    dest: destination,
    distanceKm: d,
    baseDurationMin: road.baseDurationMin,
    geometry: road.geometry,
    baseFareINR: nyBase,
    surgeMultiplier: autoSurge * (hour >= 22 || hour <= 5 ? 1.18 : 1.0),
    congestionFactor,
    speedBoost: 0.93,
    lineColor: '#f59e0b',
    apiSource: 'beckn-ondc',
    notes: 'Standardized Beckn v1.2 / ONDC TRV10 quote payload (zero commission).',
  });
  options.push({
    id: 'opt-namma-yatri',
    kind: 'direct',
    title: 'Namma Yatri Auto',
    subtitle: `Direct Auto · ONDC / Beckn open quote`,
    primaryProvider: 'namma-yatri',
    legs: [nyLeg],
    totalDistanceKm: nyLeg.distanceKm,
    totalDurationMin: nyLeg.durationMin,
    totalCostINR: nyLeg.costINR,
    baseCostINR: nyLeg.baseFareINR,
    surgeExtraINR: Math.max(0, nyLeg.costINR - nyLeg.baseFareINR),
    avgSurgeMultiplier: nyLeg.surgeMultiplier,
    totalCo2Grams: nyLeg.co2Grams,
    surgeRiskPct: Math.round(clamp((nyLeg.surgeMultiplier - 0.9) * 52, 12, 68)),
    reliabilityScore: 84,
    paretoScore: 0,
    isParetoOptimal: false,
    tags: [],
    apiBadge: 'ONDC / Beckn Sandbox',
  });

  // 4. Rapido Bike Direct (if distance reasonable < 24 km and not heavy rain)
  if (d <= 24) {
    const rapBase = rateCard.rapidoBikeBase + Math.max(0, d - 1) * rateCard.rapidoBikePerKm;
    const rapLeg = makeDirectLeg({
      id: 'leg-rapido-bike',
      provider: 'rapido',
      providerLabel: 'Rapido Bike',
      mode: 'bike',
      label: 'Bike Taxi (Weaves Traffic)',
      origin,
      dest: destination,
      distanceKm: d,
      baseDurationMin: road.baseDurationMin,
      geometry: road.geometry,
      baseFareINR: rapBase,
      surgeMultiplier: bikeSurge,
      congestionFactor,
      speedBoost: weather.rainMmPerHr >= 5 ? 0.94 : 0.72,
      lineColor: '#facc15',
      apiSource: 'rate-card',
      notes: weather.isRaining
        ? 'Caution: Rain active — consider Metro split for dry commute.'
        : 'Fastest road-lane filter during Silk Board & ORR peak rush.',
    });
    options.push({
      id: 'opt-rapido-bike',
      kind: 'direct',
      title: 'Rapido Bike',
      subtitle: weather.isRaining ? 'Direct Bike · Rain comfort penalty' : 'Direct Bike · Traffic-filter speed',
      primaryProvider: 'rapido',
      legs: [rapLeg],
      totalDistanceKm: rapLeg.distanceKm,
      totalDurationMin: rapLeg.durationMin,
      totalCostINR: rapLeg.costINR,
      baseCostINR: rapLeg.baseFareINR,
      surgeExtraINR: Math.max(0, rapLeg.costINR - rapLeg.baseFareINR),
      avgSurgeMultiplier: rapLeg.surgeMultiplier,
      totalCo2Grams: rapLeg.co2Grams,
      surgeRiskPct: weather.isRaining ? 56 : Math.round(clamp((rapLeg.surgeMultiplier - 0.9) * 58, 15, 72)),
      reliabilityScore: weather.isRaining ? 54 : 80,
      paretoScore: 0,
      isParetoOptimal: false,
      tags: [],
      apiBadge: 'Calibrated Rate Model',
    });
  }

  // 5. Hybrid Split-Mode Engine (find best origin & destination Metro stations)
  const originCandidates = findNearestStations(origin.lat, origin.lng, 2);
  const destCandidates = findNearestStations(destination.lat, destination.lng, 2);

  let bestCombo: {
    startStation: (typeof originCandidates)[0];
    endStation: (typeof destCandidates)[0];
    metro: NonNullable<ReturnType<typeof findMetroPath>>;
    score: number;
  } | null = null;

  for (const sc of originCandidates) {
    for (const dc of destCandidates) {
      if (sc.station.id === dc.station.id) continue;
      const metro = findMetroPath(sc.station.id, dc.station.id);
      if (!metro) continue;
      // Score favors shorter first/last-mile relative to metro spine
      const score = sc.distKm * 2.2 + dc.distKm * 2.2 + metro.totalDurationMin * 0.45 + metro.interchanges.length * 4;
      if (!bestCombo || score < bestCombo.score) {
        bestCombo = { startStation: sc, endStation: dc, metro, score };
      }
    }
  }

  if (bestCombo) {
    const { startStation, endStation, metro } = bestCombo;
    const firstKm = Math.max(0.2, startStation.distKm * 1.26);
    const lastKm = Math.max(0.2, endStation.distKm * 1.26);

    const buildHybridVariant = (
      id: string,
      title: string,
      firstMode: ModeType,
      lastMode: ModeType,
      firstProvider: ProviderId,
      lastProvider: ProviderId,
      subtitle: string
    ): CommuteOption => {
      const legs: RouteLeg[] = [];

      // First mile
      legs.push(
        makeShortLeg({
          id: `${id}-first`,
          provider: firstProvider,
          providerLabel:
            firstMode === 'walk'
              ? 'Walk'
              : firstProvider === 'rapido'
              ? 'Rapido Bike'
              : 'Namma Yatri Auto',
          mode: firstMode,
          label: `First Mile → ${startStation.station.shortName}`,
          fromName: origin.shortName,
          toName: startStation.station.shortName,
          fromCoords: [origin.lng, origin.lat],
          toCoords: [startStation.station.lng, startStation.station.lat],
          distanceKm: firstKm,
          surgeMultiplier: rawCabSurge,
          rateCard,
          lineColor: firstMode === 'walk' ? '#94a3b8' : firstMode === 'bike' ? '#facc15' : '#f59e0b',
          congestionFactor,
        })
      );

      // Metro segments (one per line for authentic multi-color map rendering!)
      metro.segments.forEach((seg, idx) => {
        const meta = METRO_LINE_META[seg.line];
        const segFare =
          metro.segments.length === 1
            ? metro.fareINR
            : Math.round((metro.fareINR * seg.distanceKm) / metro.totalDistanceKm);
        const startS = seg.stations[0];
        const endS = seg.stations[seg.stations.length - 1];
        legs.push({
          id: `${id}-metro-${idx}`,
          provider: 'namma-metro',
          providerLabel: `Namma Metro · ${meta.name}`,
          mode: 'metro',
          label: `${startS.shortName} → ${endS.shortName} (${seg.stations.length - 1} stops)`,
          fromName: startS.shortName,
          toName: endS.shortName,
          fromCoords: [startS.lng, startS.lat],
          toCoords: [endS.lng, endS.lat],
          distanceKm: seg.distanceKm,
          durationMin: seg.durationMin + (idx === 0 ? 3 : 4), // platform wait / interchange walk
          costINR: idx === metro.segments.length - 1 ? Math.max(0, metro.fareINR - metro.segments.slice(0, -1).reduce((s, x) => s + Math.round((metro.fareINR * x.distanceKm) / metro.totalDistanceKm), 0)) : segFare,
          baseFareINR: segFare,
          surgeMultiplier: 1.0,
          co2Grams: Math.round(seg.distanceKm * CO2_PER_KM.metro),
          lineColor: meta.color,
          metroLine: seg.line,
          stations: seg.stations,
          coachHint: getCoachExitHint(
            endS.id,
            endS.shortName,
            seg.line,
            Boolean(endS.isInterchange)
          ),
          geometry: seg.stations.map((s) => [s.lng, s.lat] as [number, number]),
          deepLink: 'https://english.bmrc.co.in/route-planner/',
          webFallbackUrl: 'https://english.bmrc.co.in/',
          apiSource: 'bmrcl-slab',
          notes: 'Fixed BMRCL slab fare · Zero rain/traffic surge!',
        });
      });

      // Last mile
      legs.push(
        makeShortLeg({
          id: `${id}-last`,
          provider: lastProvider,
          providerLabel:
            lastMode === 'walk'
              ? 'Walk'
              : lastMode === 'feeder'
              ? 'BMTC Feeder'
              : lastProvider === 'rapido'
              ? 'Rapido Bike'
              : 'Namma Yatri Auto',
          mode: lastMode,
          label: `Last Mile → ${destination.shortName}`,
          fromName: endStation.station.shortName,
          toName: destination.shortName,
          fromCoords: [endStation.station.lng, endStation.station.lat],
          toCoords: [destination.lng, destination.lat],
          distanceKm: lastKm,
          surgeMultiplier: rawCabSurge,
          rateCard,
          lineColor: lastMode === 'walk' ? '#94a3b8' : lastMode === 'feeder' ? '#2dd4bf' : '#38bdf8',
          congestionFactor,
        })
      );

      const totalDistanceKm = Number(legs.reduce((s, l) => s + l.distanceKm, 0).toFixed(1));
      const totalDurationMin = legs.reduce((s, l) => s + l.durationMin, 0);
      const totalCostINR = legs.reduce((s, l) => s + l.costINR, 0);
      const baseCostINR = legs.reduce((s, l) => s + l.baseFareINR, 0);
      const totalCo2Grams = legs.reduce((s, l) => s + l.co2Grams, 0);
      const metroRatio = metro.totalDistanceKm / Math.max(1, totalDistanceKm);
      const surgeRiskPct = Math.round(clamp((1 - metroRatio) * 34 + (weather.isRaining ? 8 : 0), 4, 34));

      return {
        id,
        kind: 'hybrid',
        title,
        subtitle,
        primaryProvider: 'namma-metro',
        legs,
        totalDistanceKm,
        totalDurationMin,
        totalCostINR,
        baseCostINR,
        surgeExtraINR: Math.max(0, totalCostINR - baseCostINR),
        avgSurgeMultiplier: Number((totalCostINR / Math.max(1, baseCostINR)).toFixed(2)),
        totalCo2Grams,
        surgeRiskPct,
        reliabilityScore: Math.round(86 + metroRatio * 12),
        paretoScore: 0,
        isParetoOptimal: false,
        tags: [],
        apiBadge: 'Hybrid Multi-API',
      };
    };

    const primaryLineName = metro.segments
      .map((s) => METRO_LINE_META[s.line].name.replace(' Line', ''))
      .join(' → ');

    // Variant A: Smart Fast Hybrid (Bike/Walk -> Metro -> Feeder/Walk/Bike)
    options.push(
      buildHybridVariant(
        'opt-hybrid-fast',
        `Metro Split · Fast`,
        firstKm <= 1.1 ? 'walk' : 'bike',
        lastKm <= 1.2 ? 'walk' : 'feeder',
        firstKm <= 1.1 ? 'walk' : 'rapido',
        lastKm <= 1.2 ? 'walk' : 'bmtc',
        `${firstKm <= 1.1 ? 'Walk' : 'Rapido'} → ${primaryLineName} Line → ${lastKm <= 1.2 ? 'Walk' : 'BMTC Feeder'}`
      )
    );

    // Variant B: Comfort Auto + Metro Split (great during rain!)
    options.push(
      buildHybridVariant(
        'opt-hybrid-comfort',
        `Metro Split · Rain-Safe`,
        firstKm <= 0.9 ? 'walk' : 'auto',
        lastKm <= 0.9 ? 'walk' : 'auto',
        firstKm <= 0.9 ? 'walk' : 'namma-yatri',
        lastKm <= 0.9 ? 'walk' : 'namma-yatri',
        `${firstKm <= 0.9 ? 'Walk' : 'Namma Yatri'} → ${primaryLineName} Line → ${lastKm <= 0.9 ? 'Walk' : 'Auto'}`
      )
    );

    // Variant C: Ultra Eco (Walk/Feeder if reasonable)
    if (firstKm <= 2.6 && lastKm <= 2.6) {
      options.push(
        buildHybridVariant(
          'opt-hybrid-eco',
          `Metro Split · Max Save`,
          firstKm <= 1.4 ? 'walk' : 'feeder',
          lastKm <= 1.4 ? 'walk' : 'feeder',
          firstKm <= 1.4 ? 'walk' : 'bmtc',
          lastKm <= 1.4 ? 'walk' : 'bmtc',
          `Lowest ₹ & CO₂ via ${primaryLineName} Line`
        )
      );
    }
  }

  // 6. Personal Vehicles (Own Bike & Own Car: Fuel/EV + Tech-Park Parking)
  if (pv.enabled) {
    const destParking = getParkingFeeForPlace(destination.id);
    const carIdlePenalty = pv.evCar ? 1.0 : 1 + Math.max(0, congestionFactor - 1) * 0.25;
    const bikeIdlePenalty = pv.evBike ? 1.0 : 1 + Math.max(0, congestionFactor - 1) * 0.12;

    const carFuelCost = Math.round(
      pv.evCar
        ? d * 1.4
        : (d / Math.max(4, pv.carMileageKmpl)) * pv.fuelPricePerL * carIdlePenalty
    );
    const carParkingCost = Math.max(0, Math.round(pv.carParkingINR));
    const carTotalCost = carFuelCost + carParkingCost;
    const carDuration = Math.max(6, Math.round(road.baseDurationMin * congestionFactor) + 4);
    const carCo2 = Math.round(d * (pv.evCar ? 42 : 168));
    const carLinks = buildDeepLink(
      'own-car',
      origin.lat,
      origin.lng,
      origin.shortName,
      destination.lat,
      destination.lng,
      destination.shortName
    );
    options.push({
      id: 'opt-own-car',
      kind: 'personal',
      title: pv.evCar ? 'Own Car (EV)' : 'Own Car',
      subtitle: `${pv.evCar ? 'Charging' : 'Fuel'} ₹${carFuelCost} + Parking ₹${carParkingCost} · ${destParking.note}`,
      primaryProvider: 'own-car',
      legs: [
        {
          id: 'leg-own-car',
          provider: 'own-car',
          providerLabel: pv.evCar ? 'Own Car (EV)' : 'Own Car (Petrol)',
          mode: 'cab',
          label: 'Drive + Park',
          fromName: origin.shortName,
          toName: destination.shortName,
          fromCoords: [origin.lng, origin.lat],
          toCoords: [destination.lng, destination.lat],
          distanceKm: d,
          durationMin: carDuration,
          costINR: carTotalCost,
          baseFareINR: carTotalCost,
          surgeMultiplier: 1.0,
          co2Grams: carCo2,
          lineColor: '#f97316',
          geometry: road.geometry,
          deepLink: carLinks.deepLink,
          webFallbackUrl: carLinks.webFallbackUrl,
          apiSource: 'personal',
          notes: pv.evCar
            ? `EV charging ₹${carFuelCost} (₹1.4/km) + ₹${carParkingCost} parking + 4m MLCP entry.`
            : `Petrol ₹${carFuelCost} (${pv.carMileageKmpl} km/L @ ₹${pv.fuelPricePerL}/L incl. traffic idling) + ₹${carParkingCost} parking + 4m MLCP entry.`,
        },
      ],
      totalDistanceKm: d,
      totalDurationMin: carDuration,
      totalCostINR: carTotalCost,
      baseCostINR: carTotalCost,
      surgeExtraINR: 0,
      fuelCostINR: carFuelCost,
      parkingCostINR: carParkingCost,
      avgSurgeMultiplier: 1.0,
      totalCo2Grams: carCo2,
      surgeRiskPct: 8,
      reliabilityScore: weather.isRaining ? 78 : 82,
      paretoScore: 0,
      isParetoOptimal: false,
      tags: [],
      apiBadge: 'Personal Fuel + Parking',
    });

    const bikeFuelCost = Math.round(
      pv.evBike
        ? d * 0.35
        : (d / Math.max(10, pv.bikeMileageKmpl)) * pv.fuelPricePerL * bikeIdlePenalty
    );
    const bikeParkingCost = Math.max(0, Math.round(pv.bikeParkingINR));
    const bikeTotalCost = bikeFuelCost + bikeParkingCost;
    const bikeDuration = Math.max(
      5,
      Math.round(road.baseDurationMin * congestionFactor * (weather.rainMmPerHr >= 5 ? 0.94 : 0.72)) + 2
    );
    const bikeCo2 = Math.round(d * (pv.evBike ? 14 : 48));
    const bikeLinks = buildDeepLink(
      'own-bike',
      origin.lat,
      origin.lng,
      origin.shortName,
      destination.lat,
      destination.lng,
      destination.shortName
    );
    options.push({
      id: 'opt-own-bike',
      kind: 'personal',
      title: pv.evBike ? 'Own Bike (EV)' : 'Own Bike',
      subtitle: `${pv.evBike ? 'Charging' : 'Fuel'} ₹${bikeFuelCost} + Parking ₹${bikeParkingCost}${weather.isRaining ? ' · Rain exposure' : ' · Filters traffic'}`,
      primaryProvider: 'own-bike',
      legs: [
        {
          id: 'leg-own-bike',
          provider: 'own-bike',
          providerLabel: pv.evBike ? 'Own Two-Wheeler (EV)' : 'Own Two-Wheeler',
          mode: 'bike',
          label: 'Ride + Park',
          fromName: origin.shortName,
          toName: destination.shortName,
          fromCoords: [origin.lng, origin.lat],
          toCoords: [destination.lng, destination.lat],
          distanceKm: d,
          durationMin: bikeDuration,
          costINR: bikeTotalCost,
          baseFareINR: bikeTotalCost,
          surgeMultiplier: 1.0,
          co2Grams: bikeCo2,
          lineColor: '#22d3ee',
          geometry: road.geometry,
          deepLink: bikeLinks.deepLink,
          webFallbackUrl: bikeLinks.webFallbackUrl,
          apiSource: 'personal',
          notes: pv.evBike
            ? `EV charging ₹${bikeFuelCost} (₹0.35/km) + ₹${bikeParkingCost} parking + 2m bay park.`
            : `Petrol ₹${bikeFuelCost} (${pv.bikeMileageKmpl} km/L @ ₹${pv.fuelPricePerL}/L incl. traffic idling) + ₹${bikeParkingCost} parking + 2m bay park.`,
        },
      ],
      totalDistanceKm: d,
      totalDurationMin: bikeDuration,
      totalCostINR: bikeTotalCost,
      baseCostINR: bikeTotalCost,
      surgeExtraINR: 0,
      fuelCostINR: bikeFuelCost,
      parkingCostINR: bikeParkingCost,
      avgSurgeMultiplier: 1.0,
      totalCo2Grams: bikeCo2,
      surgeRiskPct: weather.isRaining ? 24 : 6,
      reliabilityScore: weather.isRaining ? 56 : 86,
      paretoScore: 0,
      isParetoOptimal: false,
      tags: [],
      apiBadge: 'Personal Fuel + Parking',
    });
  }

  // Compute comparison deltas vs Direct Uber Go Cab
  const refCab = options.find((o) => o.id === 'opt-uber-go') ?? options[0];
  const withDeltas = options.map((opt) => ({
    ...opt,
    savingsVsDirectCabINR: refCab ? refCab.totalCostINR - opt.totalCostINR : 0,
    timeDeltaVsDirectCabMin: refCab ? opt.totalDurationMin - refCab.totalDurationMin : 0,
    co2SavedVsDirectCabPct:
      refCab && refCab.totalCo2Grams > 0
        ? Math.round(((refCab.totalCo2Grams - opt.totalCo2Grams) / refCab.totalCo2Grams) * 100)
        : 0,
  }));

  return rankParetoOptions(withDeltas, weights);
}

/**
 * Generates 24-hour comparison series (Direct Uber Cab vs Best Hybrid Split)
 */
export function computeHourlyForecast(params: {
  origin: Place;
  destination: Place;
  weather: WeatherState;
  rateCard: RateCard;
  weights: ParetoWeights;
  personalVehicle?: PersonalVehicleConfig;
}) {
  const hours = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23];
  return hours.map((h) => {
    const opts = computeCommuteOptions({ ...params, hour: h });
    const cab = opts.find((o) => o.id === 'opt-uber-go');
    const ny = opts.find((o) => o.id === 'opt-namma-yatri');
    const hybrid = opts
      .filter((o) => o.kind === 'hybrid')
      .sort((a, b) => a.totalCostINR - b.totalCostINR)[0];
    const hourLabel = h === 12 ? '12p' : h > 12 ? `${h - 12}p` : `${h}a`;
    return {
      hour: h,
      label: hourLabel,
      cabCost: cab?.totalCostINR ?? 0,
      autoCost: ny?.totalCostINR ?? 0,
      hybridCost: hybrid?.totalCostINR ?? 0,
      cabTime: cab?.totalDurationMin ?? 0,
      hybridTime: hybrid?.totalDurationMin ?? 0,
      surge: cab?.avgSurgeMultiplier ?? 1,
    };
  });
}

export function getHaversineEstimate(a: Place, b: Place): number {
  return Number((haversineKm(a.lat, a.lng, b.lat, b.lng) * 1.34).toFixed(1));
}
