export type LocationKind = 'neighborhood' | 'techpark' | 'hub' | 'custom';

export interface Place {
  id: string;
  name: string;
  shortName: string;
  kind: LocationKind;
  area: string;
  lat: number;
  lng: number;
  tagline?: string;
  companies?: string[];
  avgDailyCommuters?: string;
  isCustom?: boolean;
}

export type MetroLineId = 'purple' | 'green' | 'yellow';

export interface MetroStation {
  id: string;
  name: string;
  shortName: string;
  lat: number;
  lng: number;
  lines: MetroLineId[];
  isInterchange?: boolean;
}

export type ProviderId =
  | 'namma-yatri'
  | 'uber'
  | 'ola'
  | 'rapido'
  | 'bmtc'
  | 'namma-metro'
  | 'walk'
  | 'own-bike'
  | 'own-car';

export type ModeType = 'cab' | 'auto' | 'bike' | 'metro' | 'feeder' | 'walk';

export interface CoachExitHint {
  stationId: string;
  stationName: string;
  position: 'Front' | 'Middle' | 'Rear';
  coaches: number[]; // 1-indexed out of 6 coaches (1 = front/driver, 6 = rear)
  gateLabel: string;
  landmark: string;
  facility: 'Escalator' | 'Lift + Escalator' | 'Skywalk' | 'Underpass';
  timeSavedMin: number;
  tip: string;
}

export interface RouteLeg {
  id: string;
  provider: ProviderId;
  providerLabel: string;
  mode: ModeType;
  label: string;
  fromName: string;
  toName: string;
  fromCoords: [number, number]; // [lng, lat]
  toCoords: [number, number];   // [lng, lat]
  distanceKm: number;
  durationMin: number;
  costINR: number;
  baseFareINR: number;
  surgeMultiplier: number;
  co2Grams: number;
  lineColor: string;
  metroLine?: MetroLineId;
  stations?: MetroStation[];
  coachHint?: CoachExitHint;
  geometry?: [number, number][]; // [lng, lat][]
  deepLink: string;
  webFallbackUrl: string;
  apiSource: 'beckn-ondc' | 'rate-card' | 'bmrcl-slab' | 'bmtc-slab' | 'human' | 'personal';
  notes?: string;
}

export type RouteTag =
  | 'Pareto Optimal'
  | 'Best Hybrid'
  | 'Cheapest'
  | 'Fastest'
  | 'Greenest'
  | 'Surge-Proof'
  | 'ONDC Direct'
  | 'Own Vehicle';

export interface CommuteOption {
  id: string;
  kind: 'direct' | 'hybrid' | 'personal';
  title: string;
  subtitle: string;
  primaryProvider: ProviderId;
  legs: RouteLeg[];
  totalDistanceKm: number;
  totalDurationMin: number;
  totalCostINR: number;
  baseCostINR: number;
  surgeExtraINR: number;
  fuelCostINR?: number;
  parkingCostINR?: number;
  avgSurgeMultiplier: number;
  totalCo2Grams: number;
  surgeRiskPct: number; // 0 - 100
  reliabilityScore: number; // 0 - 100
  paretoScore: number; // 0 - 100 weighted composite
  isParetoOptimal: boolean;
  tags: RouteTag[];
  savingsVsDirectCabINR?: number;
  timeDeltaVsDirectCabMin?: number;
  co2SavedVsDirectCabPct?: number;
  apiBadge: 'ONDC / Beckn Sandbox' | 'Calibrated Rate Model' | 'Hybrid Multi-API' | 'Personal Fuel + Parking';
}

export interface PersonalVehicleConfig {
  enabled: boolean;
  fuelPricePerL: number;
  bikeMileageKmpl: number;
  carMileageKmpl: number;
  bikeParkingINR: number;
  carParkingINR: number;
  evBike: boolean;
  evCar: boolean;
}

export type WeatherCondition = 'live' | 'clear' | 'light-rain' | 'heavy-rain' | 'peak-rush';

export interface WeatherState {
  source: 'open-meteo-live' | 'simulated' | 'fallback';
  temperatureC: number;
  rainMmPerHr: number;
  windKmh: number;
  weatherCode: number;
  description: string;
  isRaining: boolean;
  surgeRainBoost: number;
  fetchedAt: string;
}

export interface ParetoWeights {
  cost: number;   // 0 - 100
  time: number;   // 0 - 100
  co2: number;    // 0 - 100
  surge: number;  // 0 - 100
}

export interface RateCard {
  uberGoBase: number;
  uberGoPerKm: number;
  olaMiniBase: number;
  olaMiniPerKm: number;
  rapidoBikeBase: number;
  rapidoBikePerKm: number;
  autoBase: number;
  autoPerKm: number;
  peakMultiplierCap: number;
  rainBoostScale: number;
}

export interface CalibrationSample {
  id: string;
  routeLabel: string;
  provider: 'uber' | 'ola' | 'rapido' | 'namma-yatri';
  mode: 'cab' | 'auto' | 'bike';
  distanceKm: number;
  hour: number;
  rainMm: number;
  observedFareINR: number;
  predictedFareINR: number;
  timestamp: string;
}
