import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeftRight,
  ArrowRight,
  Box,
  Building2,
  CloudRain,
  Code2,
  Compass,
  Leaf,
  LineChart,
  Radio,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Timer,
  TrainFront,
  TrendingDown,
  Wallet,
  Zap,
} from 'lucide-react';
import { BookingHandoffModal } from '@/components/BookingHandoffModal';
import { BecknCalibrationView } from '@/components/BecknCalibrationView';
import { CatchTrainView } from '@/components/CatchTrainView';
import { CoachExitCard } from '@/components/CoachExitCard';
import { BengaluruMap } from '@/components/map/BengaluruMap';
import { LiveMetroView } from '@/components/LiveMetroView';
import { LocationPicker } from '@/components/LocationPicker';
import { MetroFlipView } from '@/components/MetroFlipView';
import { ParetoLabView } from '@/components/ParetoLabView';
import { PersonalVehiclePanel } from '@/components/PersonalVehiclePanel';
import { RouteCard } from '@/components/RouteCard';
import { TechParksView } from '@/components/TechParksView';
import { TransitTwin3DView } from '@/components/TransitTwin3DView';
import type { MapPinMode } from '@/components/map/BengaluruMap';
import { CommandPalette, SegmentedTabs, type TabItem } from '@/components/ui/PlanesUI';
import { ShaderBackground } from '@/components/ui/ShaderBackground';
import {
  BlurReveal,
  FlowButton,
  GradientWaveText,
  LightRays,
  Marquee,
  PopButton,
  ShimmerText,
  SpellBadge,
} from '@/components/ui/SpellUI';
import {
  DEFAULT_PERSONAL_VEHICLE,
  DEFAULT_RATE_CARD,
  FEATURED_CORRIDORS,
  PLACES,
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
import { cn, formatCO2, formatINR, formatMin } from '@/lib/utils';
import type {
  CommuteOption,
  ParetoWeights,
  PersonalVehicleConfig,
  Place,
  RateCard,
  WeatherCondition,
  WeatherState,
} from '@/types/commute';

type WorkspaceTab = 'compare' | 'twin3d' | 'catchtrain' | 'livemetro' | 'metroflip' | 'pareto' | 'techparks' | 'beckn';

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

const WEATHER_PRESETS: { id: WeatherCondition; label: string }[] = [
  { id: 'live', label: 'Live' },
  { id: 'clear', label: 'Clear' },
  { id: 'light-rain', label: 'Drizzle' },
  { id: 'heavy-rain', label: 'Downpour' },
  { id: 'peak-rush', label: 'ORR Rush' },
];

const PV_STORAGE_KEY = 'nammasplit:personalVehicle';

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

export default function App() {
  const [originId, setOriginId] = useState('nb-koramangala');
  const [destId, setDestId] = useState('tp-ecospace');
  const [customPlaces, setCustomPlaces] = useState<Record<string, Place>>({});
  const [pinMode, setPinMode] = useState<MapPinMode>('none');
  const [isGeocodingPin, setIsGeocodingPin] = useState(false);
  const [hour, setHour] = useState(18);
  const [condition, setCondition] = useState<WeatherCondition>('live');
  const [liveWeather, setLiveWeather] = useState<WeatherState>(INITIAL_WEATHER);
  const [rateCard, setRateCard] = useState<RateCard>(DEFAULT_RATE_CARD);
  const [personalVehicle, setPersonalVehicle] = useState<PersonalVehicleConfig>(
    loadInitialPersonalVehicle
  );
  const [weights, setWeights] = useState<ParetoWeights>({
    cost: 65,
    time: 65,
    co2: 45,
    surge: 55,
  });
  const [activeTab, setActiveTab] = useState<WorkspaceTab>(() => {
    const h = window.location.hash;
    if (h === '#live-metro') return 'livemetro';
    if (h === '#3d-twin') return 'twin3d';
    if (h === '#catch-train') return 'catchtrain';
    return 'compare';
  });
  const [selectedRouteId, setSelectedRouteId] = useState<string>('opt-hybrid-fast');
  const [filterKind, setFilterKind] = useState<'all' | 'hybrid' | 'direct' | 'personal'>('all');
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

  // Suggest destination tech-park average parking fee whenever destination changes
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

  const weather = useMemo<WeatherState>(() => {
    if (condition === 'live') return liveWeather;
    return getSimulatedWeather(condition);
  }, [condition, liveWeather]);

  // Fetch live Bengaluru weather from Open-Meteo API
  useEffect(() => {
    let alive = true;
    fetchLiveBengaluruWeather().then((w) => {
      if (alive) setLiveWeather(w);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Fetch live OSRM road route geometry when origin/destination change
  useEffect(() => {
    let alive = true;
    fetchRoadRoute([origin.lng, origin.lat], [destination.lng, destination.lat]).then((res) => {
      if (alive) setRoadRoute(res);
    });
    return () => {
      alive = false;
    };
  }, [origin.lat, origin.lng, destination.lat, destination.lng]);

  // Ctrl+K / Cmd+K shortcut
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

  const options = useMemo(
    () =>
      computeCommuteOptions({
        origin,
        destination,
        weather,
        hour,
        rateCard,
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
    [origin, destination, weather, hour, rateCard, weights, personalVehicle, roadRoute]
  );

  // Keep selected option valid
  const selectedOption = useMemo(
    () => options.find((o) => o.id === selectedRouteId) ?? options[0] ?? null,
    [options, selectedRouteId]
  );

  const filteredOptions = useMemo(
    () => (filterKind === 'all' ? options : options.filter((o) => o.kind === filterKind)),
    [options, filterKind]
  );

  // Hero highlight metrics (Best Hybrid vs Direct Uber Cab)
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
  const savingsINR = cabRef && bestHybrid ? Math.max(0, cabRef.totalCostINR - bestHybrid.totalCostINR) : 0;
  const savingsPct =
    cabRef && cabRef.totalCostINR > 0 ? Math.round((savingsINR / cabRef.totalCostINR) * 100) : 0;
  const co2SavedPct =
    cabRef && bestHybrid && cabRef.totalCo2Grams > 0
      ? Math.round(((cabRef.totalCo2Grams - bestHybrid.totalCo2Grams) / cabRef.totalCo2Grams) * 100)
      : 0;
  const peakProfile = getHourPeakProfile(hour);

  // Marquee items computed from featured corridors
  const marqueeItems = useMemo(() => {
    return FEATURED_CORRIDORS.map((c) => {
      const o = getPlaceById(c.originId);
      const d = getPlaceById(c.destId);
      const list = computeCommuteOptions({
        origin: o,
        destination: d,
        weather,
        hour,
        rateCard,
        weights,
        personalVehicle,
      });
      const cab = list.find((x) => x.id === 'opt-uber-go');
      const hy = list.filter((x) => x.kind === 'hybrid').sort((a, b) => a.totalCostINR - b.totalCostINR)[0];
      const save = cab && hy ? Math.max(0, cab.totalCostINR - hy.totalCostINR) : 0;
      return (
        <button
          key={c.label}
          type="button"
          onClick={() => {
            setOriginId(c.originId);
            setDestId(c.destId);
            setActiveTab('compare');
            workspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
          className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-xs text-zinc-200 backdrop-blur-md transition hover:border-emerald-400/40 hover:bg-emerald-500/10 cursor-pointer"
        >
          <TrainFront className="h-3.5 w-3.5 text-purple-300" />
          <span className="font-medium">{c.label}</span>
          <span className="font-mono text-emerald-300 font-semibold">Save {formatINR(save)}</span>
        </button>
      );
    });
  }, [weather, hour, rateCard, weights, personalVehicle]);

  const handleSelectOriginPlace = (place: Place) => {
    if (place.isCustom) {
      setCustomPlaces((prev) => ({ ...prev, [place.id]: place }));
    }
    setOriginId(place.id);
    setPinMode('none');
  };

  const handleSelectDestPlace = (place: Place) => {
    if (place.isCustom) {
      setCustomPlaces((prev) => ({ ...prev, [place.id]: place }));
    }
    setDestId(place.id);
    setPinMode('none');
  };

  const handleMapPin = (coords: { lat: number; lng: number }, target: 'origin' | 'destination') => {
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
  };

  const handleRequestPin = (target: 'origin' | 'destination') => {
    setPinMode(target);
    setActiveTab('compare');
    setTimeout(() => {
      workspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const handleSwap = () => {
    setOriginId(destId);
    setDestId(originId);
  };

  const handleSelectCorridor = (oId: string, dId: string) => {
    setOriginId(oId);
    setDestId(dId);
    setActiveTab('compare');
    setSelectedRouteId('opt-hybrid-fast');
    setTimeout(() => {
      workspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleSelectDestFromCmd = (place: Place) => {
    setDestId(place.id);
    if (place.id === originId) {
      setOriginId(place.id === 'nb-koramangala' ? 'nb-indiranagar' : 'nb-koramangala');
    }
    setActiveTab('compare');
    workspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleModePreset = (preset: 'save' | 'balanced' | 'fast' | 'eco') => {
    if (preset === 'save') setWeights({ cost: 95, time: 25, co2: 35, surge: 60 });
    if (preset === 'balanced') setWeights({ cost: 65, time: 65, co2: 45, surge: 55 });
    if (preset === 'fast') setWeights({ cost: 20, time: 98, co2: 15, surge: 35 });
    if (preset === 'eco') setWeights({ cost: 40, time: 35, co2: 98, surge: 55 });
  };

  const navTabs: TabItem<WorkspaceTab>[] = [
    { id: 'compare', label: 'Compare', icon: <Compass className="h-3.5 w-3.5" />, badge: `${options.length}` },
    { id: 'twin3d', label: '3D Twin', icon: <Box className="h-3.5 w-3.5" />, badge: '3D' },
    { id: 'catchtrain', label: 'Catch Train', icon: <Timer className="h-3.5 w-3.5" /> },
    { id: 'livemetro', label: 'Live Metro', icon: <Radio className="h-3.5 w-3.5" /> },
    { id: 'metroflip', label: 'Metro Flip', icon: <CloudRain className="h-3.5 w-3.5" /> },
    { id: 'pareto', label: 'Pareto Lab', icon: <LineChart className="h-3.5 w-3.5" /> },
    { id: 'techparks', label: 'Tech Parks', icon: <Building2 className="h-3.5 w-3.5" /> },
    { id: 'beckn', label: 'Beckn', icon: <Code2 className="h-3.5 w-3.5" /> },
  ];

  return (
    <div className="min-h-screen bg-[#05060a] text-zinc-100">
      {/* Top Sticky Navbar */}
      <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-[#05060a]/72 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-violet-400/35 bg-gradient-to-br from-purple-600/40 via-violet-500/20 to-emerald-500/30 shadow-[0_0_24px_rgba(168,85,247,0.3)]">
              <TrainFront className="h-4.5 w-4.5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display text-base font-bold tracking-tight text-white">
                  NammaSplit
                </span>
                <span className="hidden sm:inline-flex rounded-md border border-white/10 bg-white/[0.05] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                  BLR-Move
                </span>
              </div>
              <p className="hidden sm:block text-[10px] text-zinc-500">
                Multimodal Commute & Surge-Avoidance Engine
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setActiveTab('twin3d');
                window.location.hash = '3d-twin';
                workspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className="hidden lg:inline-flex items-center gap-1.5 rounded-full border border-purple-400/35 bg-purple-500/15 px-3 py-1.5 text-xs font-semibold text-purple-200 transition hover:bg-purple-500/25 cursor-pointer"
            >
              <Box className="h-3.5 w-3.5" />
              <span>3D Twin</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('livemetro');
                window.location.hash = 'live-metro';
                workspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25 cursor-pointer"
            >
              <Radio className="h-3.5 w-3.5 animate-pulse" />
              <span>Live Metro</span>
            </button>

            {/* Live Weather Pill */}
            <div
              title={`${weather.description} · ${weather.windKmh} km/h wind`}
              className={cn(
                'hidden md:flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium backdrop-blur-md',
                weather.isRaining
                  ? 'border-sky-400/35 bg-sky-500/15 text-sky-200'
                  : 'border-white/10 bg-white/[0.04] text-zinc-300'
              )}
            >
              {weather.isRaining ? (
                <CloudRain className="h-3.5 w-3.5 text-sky-300" />
              ) : (
                <Sun className="h-3.5 w-3.5 text-amber-300" />
              )}
              <span className="font-mono">{weather.temperatureC}°C</span>
              <span className="text-zinc-500">·</span>
              <span>
                {weather.isRaining ? `${weather.rainMmPerHr} mm/hr` : 'Bengaluru'}
              </span>
              {weather.source === 'open-meteo-live' && (
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
              )}
            </div>

            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-white/12 bg-white/[0.05] px-3 py-1.5 text-xs text-zinc-300 transition hover:border-violet-400/40 hover:bg-white/[0.09] cursor-pointer"
            >
              <Search className="h-3.5 w-3.5 text-zinc-400" />
              <span className="hidden sm:inline">Jump corridor</span>
              <kbd className="hidden sm:inline rounded border border-white/15 bg-black/40 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                Ctrl K
              </kbd>
            </button>
          </div>
        </div>
      </header>

      {/* HERO SECTION with WebGL Shader Gradient + Spell UI LightRays & BlurReveal */}
      <section className="relative border-b border-white/[0.06] pb-10 pt-10 sm:pt-14">
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <ShaderBackground isRaining={weather.isRaining} />
          <LightRays />
        </div>

        <div className="relative z-20 mx-auto max-w-[1440px] px-4 sm:px-6">
          <div className="mx-auto max-w-3xl text-center">
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/45 px-3.5 py-1.5 text-xs backdrop-blur-xl"
            >
              <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_10px_#34d399]" />
              <ShimmerText className="font-medium">
                ONDC / Beckn v2.0 · MapLibre + OSRM · Open-Meteo Live
              </ShimmerText>
            </motion.div>

            <h1 className="font-display text-4xl font-bold tracking-tight text-white sm:text-6xl leading-[1.06]">
              <BlurReveal as="span" speedReveal={1.45} className="block">
                Skip the Surge.
              </BlurReveal>
              <motion.span
                initial={{ opacity: 0, filter: 'blur(12px)', y: 12 }}
                animate={{ opacity: 1, filter: 'blur(0px)', y: 0 }}
                transition={{ duration: 0.7, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
                className="block mt-1"
              >
                <GradientWaveText>Split the City.</GradientWaveText>
              </motion.span>
            </h1>

            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.36 }}
              className="mx-auto mt-4 max-w-2xl text-sm sm:text-base text-zinc-300/90 leading-relaxed"
            >
              Bengaluru&apos;s unified multimodal commute engine — compare direct Uber, Ola, Rapido
              &amp; Namma Yatri quotes against smart{' '}
              <span className="text-purple-200 font-medium">Namma Metro + last-mile splits</span>,
              Pareto-ranked on cost, time, CO₂, and live rain surge.
            </motion.p>
          </div>

          {/* Floating Route Planner Console */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.44 }}
            className="glass-panel relative z-30 mx-auto mt-8 max-w-5xl rounded-3xl p-4 sm:p-5"
          >
            <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_auto_1fr_auto] md:items-end">
              {/* Origin Picker (Presets + OSM Search + Map Pin) */}
              <LocationPicker
                label="Pickup Location"
                accent="emerald"
                selectedPlace={origin}
                presets={PLACES}
                groupOrder="neighborhood-first"
                isPinActive={pinMode === 'origin'}
                onSelect={handleSelectOriginPlace}
                onRequestPin={() => handleRequestPin('origin')}
              />

              {/* Swap button */}
              <button
                type="button"
                onClick={handleSwap}
                title="Swap pickup and drop"
                className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-white/[0.06] text-zinc-200 transition hover:rotate-180 hover:border-violet-400/50 hover:bg-violet-500/15 cursor-pointer"
              >
                <ArrowLeftRight className="h-4 w-4" />
              </button>

              {/* Destination Picker (Presets + OSM Search + Map Pin) */}
              <LocationPicker
                label="Destination Tech Park / Area"
                accent="purple"
                selectedPlace={destination}
                presets={PLACES}
                groupOrder="techpark-first"
                isPinActive={pinMode === 'destination'}
                onSelect={handleSelectDestPlace}
                onRequestPin={() => handleRequestPin('destination')}
              />

              {/* CTA Buttons */}
              <div className="flex items-center gap-2">
                <FlowButton
                  onClick={() => {
                    setActiveTab('compare');
                    workspaceRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }}
                >
                  <Sparkles className="h-4 w-4 text-emerald-300" />
                  <span>Compare</span>
                </FlowButton>
                <PopButton onClick={() => setCmdOpen(true)} className="hidden sm:inline-flex">
                  <Search className="h-4 w-4" />
                </PopButton>
              </div>
            </div>

            {/* Bottom Controls: Hour + Weather Surge Simulator */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-white/[0.07] pt-3.5">
              <div className="flex items-center gap-3 min-w-[230px] flex-1 max-w-sm">
                <span className="text-[11px] font-medium text-zinc-400 whitespace-nowrap">
                  Time: <strong className="font-mono text-white">{String(hour).padStart(2, '0')}:00</strong>
                </span>
                <input
                  type="range"
                  min={6}
                  max={23}
                  value={hour}
                  onChange={(e) => setHour(Number(e.target.value))}
                  className="namma-slider"
                />
                <SpellBadge variant={peakProfile.surgeBase >= 1.25 ? 'rose' : 'neutral'} className="shrink-0">
                  {peakProfile.label}
                </SpellBadge>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] uppercase tracking-wider text-zinc-500 mr-1">
                  Conditions:
                </span>
                {WEATHER_PRESETS.map((wp) => (
                  <button
                    key={wp.id}
                    type="button"
                    onClick={() => {
                      setCondition(wp.id);
                      if (wp.id === 'peak-rush') setHour(18);
                    }}
                    className={cn(
                      'rounded-full border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer',
                      condition === wp.id
                        ? 'border-violet-400/50 bg-violet-500/20 text-violet-100'
                        : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:text-zinc-200'
                    )}
                  >
                    {wp.label}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>

          {/* Infinite Spell UI Marquee of Live Corridor Savings */}
          <div className="mt-7">
            <Marquee items={marqueeItems} />
          </div>
        </div>
      </section>

      {/* MAIN WORKSPACE */}
      <main ref={workspaceRef} className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6">
        {/* Workspace Navigation Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div className="overflow-x-auto max-w-full pb-1">
            <SegmentedTabs
              tabs={navTabs}
              active={activeTab}
              onChange={(tab) => {
                setActiveTab(tab);
                if (tab === 'twin3d') window.location.hash = '3d-twin';
                else if (tab === 'catchtrain') window.location.hash = 'catch-train';
                else if (tab === 'livemetro') window.location.hash = 'live-metro';
                else if (window.location.hash) window.history.replaceState(null, '', window.location.pathname);
              }}
              layoutId="main-workspace-tabs"
            />
          </div>

          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <span className="font-medium text-zinc-200">{origin.shortName}</span>
            <ArrowRight className="h-3.5 w-3.5 text-zinc-600" />
            <span className="font-medium text-violet-200">{destination.shortName}</span>
            <span className="text-zinc-600">·</span>
            <span className="font-mono">{(cabRef?.totalDistanceKm ?? 0).toFixed(1)} km</span>
          </div>
        </div>

        <AnimatePresence mode="wait">
          {activeTab === 'compare' && (
            <motion.div
              key="compare"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="space-y-6"
            >
              {/* Differentiator Banner: Hybrid Split vs Direct Cab */}
              {cabRef && bestHybrid && (
                <div className="relative overflow-hidden rounded-3xl border border-emerald-400/25 bg-gradient-to-r from-emerald-500/[0.11] via-violet-500/[0.08] to-transparent p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-emerald-400/35 bg-emerald-500/20">
                        <TrendingDown className="h-5 w-5 text-emerald-300" />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-base sm:text-lg font-bold text-white">
                            Split &amp; Save {formatINR(savingsINR)}{' '}
                            <span className="text-emerald-300">({savingsPct}% cheaper)</span>
                          </span>
                          <SpellBadge variant="emerald">
                            <Leaf className="h-3 w-3" />
                            -{co2SavedPct}% CO₂
                          </SpellBadge>
                        </div>
                        <p className="text-xs text-zinc-300 mt-0.5">
                          <strong className="text-emerald-200">{bestHybrid.title}</strong> ({formatINR(bestHybrid.totalCostINR)},{' '}
                          {formatMin(bestHybrid.totalDurationMin)}) vs. Direct Uber Go ({formatINR(cabRef.totalCostINR)},{' '}
                          {formatMin(cabRef.totalDurationMin)})
                          {weather.isRaining && ' · Rain surge avoided on Metro leg'}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSelectedRouteId(bestHybrid.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-3.5 py-2 text-xs font-semibold text-emerald-100 transition hover:bg-emerald-500/30 cursor-pointer"
                    >
                      <Zap className="h-3.5 w-3.5" />
                      <span>Preview Hybrid on Map</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Split-Pane: Route List (Left) + Sticky MapLibre Map (Right) */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Left column: Quick Pareto presets + Route cards */}
                <div className="lg:col-span-5 space-y-4">
                  {/* Preference Slider + Kind Filter */}
                  <div className="glass-card rounded-2xl p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                        Pareto Priority
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { id: 'save' as const, label: 'Cheapest', icon: <Wallet className="h-3 w-3" /> },
                          { id: 'balanced' as const, label: 'Balanced', icon: <Sparkles className="h-3 w-3" /> },
                          { id: 'fast' as const, label: 'Fastest', icon: <Timer className="h-3 w-3" /> },
                          { id: 'eco' as const, label: 'Greenest', icon: <Leaf className="h-3 w-3" /> },
                        ].map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => handleModePreset(b.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-zinc-200 transition hover:border-violet-400/45 hover:bg-violet-500/15 cursor-pointer"
                          >
                            {b.icon}
                            <span>{b.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {(['all', 'hybrid', 'direct', 'personal'] as const).map((k) => (
                        <button
                          key={k}
                          type="button"
                          onClick={() => setFilterKind(k)}
                          className={cn(
                            'flex-1 rounded-xl py-1.5 px-2 text-xs font-medium transition cursor-pointer border whitespace-nowrap',
                            filterKind === k
                              ? 'border-white/20 bg-white/[0.1] text-white'
                              : 'border-transparent bg-transparent text-zinc-400 hover:text-zinc-200'
                          )}
                        >
                          {k === 'all'
                            ? `All (${options.length})`
                            : k === 'hybrid'
                            ? 'Metro Split'
                            : k === 'personal'
                            ? 'My Vehicle'
                            : 'Direct Rides'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Personal Bike / Car Fuel + Parking Panel */}
                  <PersonalVehiclePanel
                    config={personalVehicle}
                    onChange={setPersonalVehicle}
                    destination={destination}
                    bestHybrid={bestHybrid}
                    ownCar={ownCarOpt}
                    ownBike={ownBikeOpt}
                    isRaining={weather.isRaining}
                  />

                  {/* Route Cards Stack */}
                  <div className="space-y-3">
                    {filteredOptions.map((opt, idx) => (
                      <RouteCard
                        key={opt.id}
                        option={opt}
                        rank={idx + 1}
                        selected={selectedOption?.id === opt.id}
                        onSelect={() => setSelectedRouteId(opt.id)}
                        onBook={() => setHandoffOption(opt)}
                      />
                    ))}
                    {filterKind === 'personal' && filteredOptions.length === 0 && (
                      <div className="glass-card rounded-2xl p-5 text-center text-xs text-zinc-400">
                        Turn <strong className="text-cyan-300">My Vehicle</strong> on above to compare your own bike &amp; car with fuel + parking.
                      </div>
                    )}
                  </div>
                </div>

                {/* Right column: Sticky MapLibre GL Canvas */}
                <div className="lg:col-span-7 lg:sticky lg:top-[76px] space-y-3">
                  <BengaluruMap
                    origin={origin}
                    destination={destination}
                    selectedOption={selectedOption}
                    roadSource={roadRoute?.source ?? 'estimated'}
                    pinMode={pinMode}
                    isGeocodingPin={isGeocodingPin}
                    onChangePinMode={setPinMode}
                    onMapPinSelect={handleMapPin}
                    onPinDrag={handleMapPin}
                    className="h-[540px] lg:h-[650px] w-full shadow-2xl"
                  />

                  {/* Active Route Mini Telemetry Bar */}
                  {selectedOption && (
                    <div className="space-y-3">
                      <div className="glass-card rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-3">
                          <SpellBadge
                            variant={
                              selectedOption.kind === 'hybrid'
                                ? 'emerald'
                                : selectedOption.kind === 'personal'
                                ? 'sky'
                                : 'purple'
                            }
                          >
                            {selectedOption.kind === 'hybrid'
                              ? 'Hybrid Split'
                              : selectedOption.kind === 'personal'
                              ? 'My Vehicle'
                              : 'Direct'}
                          </SpellBadge>
                          <span className="font-semibold text-white">{selectedOption.title}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] text-zinc-300">
                          <span>{formatINR(selectedOption.totalCostINR)}</span>
                          <span className="text-sky-300">{formatMin(selectedOption.totalDurationMin)}</span>
                          <span className="text-emerald-300">{formatCO2(selectedOption.totalCo2Grams)}</span>
                          <span className="flex items-center gap-1 text-violet-300">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            {selectedOption.reliabilityScore}% reliable
                          </span>
                        </div>
                      </div>

                      {/* Coach & Exit-Gate Optimizer Panel for selected Hybrid route */}
                      {selectedOption.legs.some((l) => l.coachHint) && (
                        <div className="glass-card rounded-2xl p-4 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-xs font-display font-bold text-white">
                              <TrainFront className="h-4 w-4 text-purple-300" />
                              <span>Metro Coach &amp; Exit-Gate Optimizer</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setActiveTab('metroflip')}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-300 hover:text-sky-200 cursor-pointer"
                            >
                              <CloudRain className="h-3 w-3" />
                              <span>Open Rain Flip Map</span>
                            </button>
                          </div>
                          <div className="grid grid-cols-1 gap-2.5">
                            {selectedOption.legs
                              .filter((l) => l.coachHint)
                              .map((l) => (
                                <CoachExitCard
                                  key={l.id}
                                  hint={l.coachHint!}
                                  lineColor={l.lineColor}
                                />
                              ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          )}

          {activeTab === 'twin3d' && (
            <motion.div
              key="twin3d"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
            >
              <TransitTwin3DView />
            </motion.div>
          )}

          {activeTab === 'catchtrain' && (
            <motion.div
              key="catchtrain"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
            >
              <CatchTrainView
                defaultOriginId={originId}
                weather={weather}
                hour={hour}
              />
            </motion.div>
          )}

          {activeTab === 'livemetro' && (
            <motion.div
              key="livemetro"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
            >
              <LiveMetroView />
            </motion.div>
          )}

          {activeTab === 'metroflip' && (
            <motion.div
              key="metroflip"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
            >
              <MetroFlipView
                destId={destId}
                onChangeDestId={(id) => {
                  setDestId(id);
                  if (id === originId) {
                    setOriginId(id === 'nb-koramangala' ? 'nb-indiranagar' : 'nb-koramangala');
                  }
                }}
                hour={hour}
                onChangeHour={setHour}
                onInspectCorridor={handleSelectCorridor}
              />
            </motion.div>
          )}

          {activeTab === 'pareto' && (
            <motion.div
              key="pareto"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
            >
              <ParetoLabView
                origin={origin}
                destination={destination}
                options={options}
                weather={weather}
                hour={hour}
                rateCard={rateCard}
                weights={weights}
                onChangeWeights={setWeights}
                onSelectRoute={(id) => {
                  setSelectedRouteId(id);
                  setActiveTab('compare');
                }}
              />
            </motion.div>
          )}

          {activeTab === 'techparks' && (
            <motion.div
              key="techparks"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
            >
              <TechParksView
                weather={weather}
                hour={hour}
                rateCard={rateCard}
                weights={weights}
                onSelectCorridor={handleSelectCorridor}
              />
            </motion.div>
          )}

          {activeTab === 'beckn' && (
            <motion.div
              key="beckn"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
            >
              <BecknCalibrationView
                origin={origin}
                destination={destination}
                options={options}
                weather={weather}
                rateCard={rateCard}
                onChangeRateCard={setRateCard}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Footer */}
      <footer className="mt-12 border-t border-white/[0.06] bg-black/30 py-8">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-4 px-4 text-xs text-zinc-500 sm:px-6">
          <div>
            <span className="font-display font-semibold text-zinc-300">NammaSplit (BLR-Move)</span> ·
            Open-source capstone architecture · No fragile scraping, clean API &amp; deep-link handoff.
          </div>
          <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
            <span>Beckn/ONDC TRV10+11</span>
            <span>·</span>
            <span>MapLibre + Leaflet + Three.js</span>
            <span>·</span>
            <span>Open-Meteo</span>
            <span>·</span>
            <span className="text-zinc-400">{weather.description}</span>
          </div>
        </div>
      </footer>

      {/* Modals */}
      <BookingHandoffModal option={handoffOption} onClose={() => setHandoffOption(null)} />
      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        onSelectCorridor={handleSelectCorridor}
        onSelectDest={handleSelectDestFromCmd}
      />
    </div>
  );
}
