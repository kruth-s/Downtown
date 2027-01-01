import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MapPinMode } from '@/components/map/BengaluruMap';
import {
  DEFAULT_PERSONAL_VEHICLE,
  DEFAULT_RATE_CARD,
  getParkingFeeForPlace,
  getPlaceById,
} from '@/data/bengaluruData';
import { createFallbackPinPlace, reverseGeocodeBengaluru } from '@/lib/geocodingService';
import { fetchRoadRoute, type RoadRouteResult } from '@/lib/osrmService';
import { computeCommuteOptions } from '@/lib/routingEngine';
import {
  fetchLiveBengaluruWeather,
  getHourPeakProfile,
  getSimulatedWeather,
} from '@/lib/weatherService';
import type {
  CommuteOption,
  ParetoWeights,
  PersonalVehicleConfig,
  Place,
  WeatherCondition,
  WeatherState,
} from '@/types/commute';

export type WorkspaceTab = 'compare' | 'livemetro' | 'catchtrain' | 'twin3d' | 'insights';
export type RouteFilterKind = 'all' | 'hybrid' | 'direct' | 'personal';
export type PriorityPreset = 'save' | 'balanced' | 'fast' | 'eco';

export const WEATHER_PRESETS: { id: WeatherCondition; label: string }[] = [
  { id: 'live', label: 'Live' },
  { id: 'clear', label: 'Clear' },
  { id: 'light-rain', label: 'Drizzle' },
  { id: 'heavy-rain', label: 'Downpour' },
  { id: 'peak-rush', label: 'ORR Rush' },
];

const INITIAL_WEATHER: WeatherState = {
  source: 'fallback',
  temperatureC: 25,
  rainMmPerHr: 0,
  windKmh: 12,
  weatherCode: 2,
  description: 'Connecting to Open-Meteo…',
  isRaining: false,
  surgeRainBoost: 0,
  fetchedAt: '--:--',
};

const PV_STORAGE_KEY = 'nammasplit:personalVehicle';

const PRIORITY_PRESETS: Record<PriorityPreset, ParetoWeights> = {
  save: { cost: 95, time: 25, co2: 35, surge: 60 },
  balanced: { cost: 65, time: 65, co2: 45, surge: 55 },
  fast: { cost: 20, time: 98, co2: 15, surge: 35 },
  eco: { cost: 40, time: 35, co2: 98, surge: 55 },
};

const TAB_HASHES: Partial<Record<WorkspaceTab, string>> = {
  livemetro: 'live-metro',
  catchtrain: 'catch-train',
  twin3d: '3d-twin',
  insights: 'insights',
};

function readInitialTab(): WorkspaceTab {
  const hash = window.location.hash;
  if (hash === '#live-metro') return 'livemetro';
  if (hash === '#catch-train') return 'catchtrain';
  if (hash === '#3d-twin') return 'twin3d';
  if (hash === '#insights') return 'insights';
  return 'compare';
}

function loadInitialPersonalVehicle(): PersonalVehicleConfig {
  try {
    const raw = window.localStorage.getItem(PV_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersonalVehicleConfig>;
      return { ...DEFAULT_PERSONAL_VEHICLE, ...parsed };
    }
  } catch {
    // ignore storage errors
  }
  const destParking = getParkingFeeForPlace('tp-ecospace');
  return {
    ...DEFAULT_PERSONAL_VEHICLE,
    bikeParkingINR: destParking.bikeINR,
    carParkingINR: destParking.carINR,
  };
}

export function useCommuteState() {
  const [originId, setOriginId] = useState('nb-koramangala');
  const [destId, setDestId] = useState('tp-ecospace');
  const [customPlaces, setCustomPlaces] = useState<Record<string, Place>>({});
  const [pinMode, setPinMode] = useState<MapPinMode>('none');
  const [isGeocodingPin, setIsGeocodingPin] = useState(false);
  const [hour, setHour] = useState(18);
  const [condition, setCondition] = useState<WeatherCondition>('live');
  const [liveWeather, setLiveWeather] = useState<WeatherState>(INITIAL_WEATHER);
  const [personalVehicle, setPersonalVehicle] = useState<PersonalVehicleConfig>(
    loadInitialPersonalVehicle
  );
  const [weights, setWeights] = useState<ParetoWeights>(PRIORITY_PRESETS.balanced);
  const [activeTab, setActiveTabState] = useState<WorkspaceTab>(readInitialTab);
  const [selectedRouteId, setSelectedRouteId] = useState<string>('opt-hybrid-fast');
  const [filterKind, setFilterKind] = useState<RouteFilterKind>('all');
  const [handoffOption, setHandoffOption] = useState<CommuteOption | null>(null);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [roadRoute, setRoadRoute] = useState<RoadRouteResult | null>(null);

  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const prevDestIdRef = useRef(destId);

  const origin = useMemo(
    () => customPlaces[originId] ?? getPlaceById(originId),
    [customPlaces, originId]
  );
  const destination = useMemo(
    () => customPlaces[destId] ?? getPlaceById(destId),
    [customPlaces, destId]
  );

  // Persist personal vehicle settings locally
  useEffect(() => {
    try {
      window.localStorage.setItem(PV_STORAGE_KEY, JSON.stringify(personalVehicle));
    } catch {
      // ignore storage quota errors
    }
  }, [personalVehicle]);

  // Suggest destination tech-park parking fee whenever destination changes
  useEffect(() => {
    if (prevDestIdRef.current === destId) return;
    prevDestIdRef.current = destId;
    const fee = getParkingFeeForPlace(destId);
    setPersonalVehicle((prev) => ({
      ...prev,
      bikeParkingINR: fee.bikeINR,
      carParkingINR: fee.carINR,
    }));
  }, [destId]);

  // Fetch live Bengaluru weather from Open-Meteo once on mount
  useEffect(() => {
    let alive = true;
    fetchLiveBengaluruWeather().then((w) => {
      if (alive) setLiveWeather(w);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Fetch live OSRM road route geometry when endpoints change
  useEffect(() => {
    let alive = true;
    fetchRoadRoute([origin.lng, origin.lat], [destination.lng, destination.lat]).then((res) => {
      if (alive) setRoadRoute(res);
    });
    return () => {
      alive = false;
    };
  }, [origin.lat, origin.lng, destination.lat, destination.lng]);

  // Ctrl+K / Cmd+K corridor jump shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const weather = useMemo<WeatherState>(
    () => (condition === 'live' ? liveWeather : getSimulatedWeather(condition)),
    [condition, liveWeather]
  );

  const options = useMemo(
    () =>
      computeCommuteOptions({
        origin,
        destination,
        weather,
        hour,
        rateCard: DEFAULT_RATE_CARD,
        weights,
        personalVehicle,
        roadOverride: roadRoute
          ? {
              distanceKm: roadRoute.distanceKm,
              baseDurationMin: roadRoute.baseDurationMin,
              geometry: roadRoute.geometry,
            }
          : undefined,
      }),
    [origin, destination, weather, hour, weights, personalVehicle, roadRoute]
  );

  const selectedOption = useMemo(
    () => options.find((o) => o.id === selectedRouteId) ?? options[0] ?? null,
    [options, selectedRouteId]
  );

  const filteredOptions = useMemo(
    () => (filterKind === 'all' ? options : options.filter((o) => o.kind === filterKind)),
    [options, filterKind]
  );

  const cabRef = useMemo(() => options.find((o) => o.id === 'opt-uber-go'), [options]);
  const ownCarOpt = useMemo(() => options.find((o) => o.id === 'opt-own-car'), [options]);
  const ownBikeOpt = useMemo(() => options.find((o) => o.id === 'opt-own-bike'), [options]);
  const bestHybrid = useMemo(
    () =>
      options
        .filter((o) => o.kind === 'hybrid')
        .sort((a, b) => a.totalCostINR - b.totalCostINR)[0],
    [options]
  );

  const savingsINR =
    cabRef && bestHybrid ? Math.max(0, cabRef.totalCostINR - bestHybrid.totalCostINR) : 0;
  const savingsPct =
    cabRef && cabRef.totalCostINR > 0 ? Math.round((savingsINR / cabRef.totalCostINR) * 100) : 0;
  const co2SavedPct =
    cabRef && bestHybrid && cabRef.totalCo2Grams > 0
      ? Math.round(((cabRef.totalCo2Grams - bestHybrid.totalCo2Grams) / cabRef.totalCo2Grams) * 100)
      : 0;
  const peakProfile = useMemo(() => getHourPeakProfile(hour), [hour]);

  const scrollToWorkspace = useCallback(() => {
    workspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const setActiveTab = useCallback((tab: WorkspaceTab) => {
    setActiveTabState(tab);
    const hash = TAB_HASHES[tab];
    if (hash) {
      window.location.hash = hash;
    } else if (window.location.hash) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  const jumpToTab = useCallback(
    (tab: WorkspaceTab) => {
      setActiveTab(tab);
      window.setTimeout(scrollToWorkspace, 50);
    },
    [setActiveTab, scrollToWorkspace]
  );

  const handleSelectOriginPlace = useCallback((place: Place) => {
    if (place.isCustom) {
      setCustomPlaces((prev) => ({ ...prev, [place.id]: place }));
    }
    setOriginId(place.id);
    setPinMode('none');
  }, []);

  const handleSelectDestPlace = useCallback((place: Place) => {
    if (place.isCustom) {
      setCustomPlaces((prev) => ({ ...prev, [place.id]: place }));
    }
    setDestId(place.id);
    setPinMode('none');
  }, []);

  const handleMapPin = useCallback(
    (coords: { lat: number; lng: number }, target: 'origin' | 'destination') => {
      const tempPin = createFallbackPinPlace(coords.lat, coords.lng, target);
      setCustomPlaces((prev) => ({ ...prev, [tempPin.id]: tempPin }));
      if (target === 'origin') setOriginId(tempPin.id);
      else setDestId(tempPin.id);
      setPinMode('none');

      setIsGeocodingPin(true);
      reverseGeocodeBengaluru(coords.lat, coords.lng, target)
        .then((resolved) => {
          setCustomPlaces((prev) => ({ ...prev, [resolved.id]: resolved }));
          if (target === 'origin') setOriginId(resolved.id);
          else setDestId(resolved.id);
        })
        .finally(() => setIsGeocodingPin(false));
    },
    []
  );

  const handleRequestPin = useCallback(
    (target: 'origin' | 'destination') => {
      setPinMode(target);
      setActiveTab('compare');
      window.setTimeout(scrollToWorkspace, 50);
    },
    [setActiveTab, scrollToWorkspace]
  );

  const handleSwap = useCallback(() => {
    setOriginId(destId);
    setDestId(originId);
  }, [originId, destId]);

  const handleSelectCorridor = useCallback(
    (oId: string, dId: string) => {
      setOriginId(oId);
      setDestId(dId);
      setActiveTab('compare');
      setSelectedRouteId('opt-hybrid-fast');
      window.setTimeout(scrollToWorkspace, 60);
    },
    [setActiveTab, scrollToWorkspace]
  );

  const handleSelectDestFromCmd = useCallback(
    (place: Place) => {
      setDestId(place.id);
      if (place.id === originId) {
        setOriginId(place.id === 'nb-koramangala' ? 'nb-indiranagar' : 'nb-koramangala');
      }
      setActiveTab('compare');
      scrollToWorkspace();
    },
    [originId, setActiveTab, scrollToWorkspace]
  );

  const handleModePreset = useCallback((preset: PriorityPreset) => {
    setWeights(PRIORITY_PRESETS[preset]);
  }, []);

  const handleConditionChange = useCallback((next: WeatherCondition) => {
    setCondition(next);
    if (next === 'peak-rush') setHour(18);
  }, []);

  return {
    originId,
    destId,
    origin,
    destination,
    pinMode,
    setPinMode,
    isGeocodingPin,
    hour,
    setHour,
    condition,
    handleConditionChange,
    weather,
    peakProfile,
    rateCard: DEFAULT_RATE_CARD,
    personalVehicle,
    setPersonalVehicle,
    weights,
    setWeights,
    handleModePreset,
    activeTab,
    setActiveTab,
    jumpToTab,
    selectedRouteId,
    setSelectedRouteId,
    filterKind,
    setFilterKind,
    handoffOption,
    setHandoffOption,
    cmdOpen,
    setCmdOpen,
    roadRoute,
    workspaceRef,
    scrollToWorkspace,
    options,
    selectedOption,
    filteredOptions,
    cabRef,
    ownCarOpt,
    ownBikeOpt,
    bestHybrid,
    savingsINR,
    savingsPct,
    co2SavedPct,
    handleSelectOriginPlace,
    handleSelectDestPlace,
    handleMapPin,
    handleRequestPin,
    handleSwap,
    handleSelectCorridor,
    handleSelectDestFromCmd,
  };
}
