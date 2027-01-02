import { useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeftRight,
  Clock,
  Loader2,
  LocateFixed,
  Search,
  Sparkles,
  TrainFront,
} from 'lucide-react';
import { QuickPlacesBar } from '@/components/features/QuickPlacesBar';
import { LocationPicker } from '@/components/LocationPicker';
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
import { FEATURED_CORRIDORS, PLACES, getPlaceById } from '@/data/bengaluruData';
import { WEATHER_PRESETS } from '@/hooks/useCommuteState';
import type { RecentTrip, SavedRoute } from '@/hooks/useSavedCommutes';
import { computeCommuteOptions } from '@/lib/routingEngine';
import { cn, formatINR } from '@/lib/utils';
import type {
  ParetoWeights,
  PersonalVehicleConfig,
  Place,
  RateCard,
  WeatherCondition,
  WeatherState,
} from '@/types/commute';

interface HeroPlannerProps {
  origin: Place;
  destination: Place;
  pinMode: 'none' | 'origin' | 'destination';
  locatingGps: boolean;
  hour: number;
  isLiveClock: boolean;
  condition: WeatherCondition;
  weather: WeatherState;
  peakProfile: { label: string; surgeBase: number };
  rateCard: RateCard;
  weights: ParetoWeights;
  personalVehicle: PersonalVehicleConfig;
  home: Place | null;
  work: Place | null;
  savedRoutes: SavedRoute[];
  recents: RecentTrip[];
  isCurrentSaved: boolean;
  onSelectOrigin: (place: Place) => void;
  onSelectDest: (place: Place) => void;
  onRequestPin: (target: 'origin' | 'destination') => void;
  onUseMyLocation: () => void;
  onSwap: () => void;
  onHourChange: (hour: number) => void;
  onSyncNow: () => void;
  onConditionChange: (condition: WeatherCondition) => void;
  onCompare: () => void;
  onOpenCommand: () => void;
  onSelectCorridor: (originId: string, destId: string) => void;
  onSetHome: () => void;
  onSetWork: () => void;
  onApplyHome: () => void;
  onApplyWork: () => void;
  onToggleSaveCurrent: () => void;
  onLoadPair: (origin: Place, destination: Place) => void;
  onRemoveSaved: (id: string) => void;
}

export function HeroPlanner({
  origin,
  destination,
  pinMode,
  locatingGps,
  hour,
  isLiveClock,
  condition,
  weather,
  peakProfile,
  rateCard,
  weights,
  personalVehicle,
  home,
  work,
  savedRoutes,
  recents,
  isCurrentSaved,
  onSelectOrigin,
  onSelectDest,
  onRequestPin,
  onUseMyLocation,
  onSwap,
  onHourChange,
  onSyncNow,
  onConditionChange,
  onCompare,
  onOpenCommand,
  onSelectCorridor,
  onSetHome,
  onSetWork,
  onApplyHome,
  onApplyWork,
  onToggleSaveCurrent,
  onLoadPair,
  onRemoveSaved,
}: HeroPlannerProps) {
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
      const hy = list
        .filter((x) => x.kind === 'hybrid')
        .sort((a, b) => a.totalCostINR - b.totalCostINR)[0];
      const save = cab && hy ? Math.max(0, cab.totalCostINR - hy.totalCostINR) : 0;

      return (
        <button
          key={c.label}
          type="button"
          onClick={() => onSelectCorridor(c.originId, c.destId)}
          className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-xs text-zinc-200 backdrop-blur-md transition hover:border-emerald-400/40 hover:bg-emerald-500/10 cursor-pointer"
        >
          <TrainFront className="h-3.5 w-3.5 text-purple-300" />
          <span className="font-medium">{c.label}</span>
          <span className="font-mono font-semibold text-emerald-300">Save {formatINR(save)}</span>
        </button>
      );
    });
  }, [weather, hour, rateCard, weights, personalVehicle, onSelectCorridor]);

  return (
    <section className="relative border-b border-white/[0.06] pb-8 pt-8 sm:pb-10 sm:pt-12">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <ShaderBackground isRaining={weather.isRaining} />
        <LightRays />
      </div>

      <div className="relative z-20 mx-auto max-w-[1440px] px-4 sm:px-6">
        <div className="mx-auto max-w-3xl text-center">
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/45 px-3 py-1.5 text-[11px] sm:text-xs backdrop-blur-xl"
          >
            <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_10px_#34d399]" />
            <ShimmerText className="font-medium">
              MapLibre · OSRM Routing · Open-Meteo Live Weather
            </ShimmerText>
          </motion.div>

          <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-5xl lg:text-6xl leading-[1.06]">
            <BlurReveal as="span" speedReveal={1.45} className="block">
              Skip the Surge.
            </BlurReveal>
            <motion.span
              initial={{ opacity: 0, filter: 'blur(12px)', y: 12 }}
              animate={{ opacity: 1, filter: 'blur(0px)', y: 0 }}
              transition={{ duration: 0.65, delay: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="mt-1 block"
            >
              <GradientWaveText>Split the City.</GradientWaveText>
            </motion.span>
          </h1>

          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.34 }}
            className="mx-auto mt-3.5 max-w-2xl text-xs sm:text-sm md:text-base text-zinc-300/90 leading-relaxed"
          >
            Compare direct cabs, autos, bikes, and your own vehicle against smart{' '}
            <span className="font-medium text-purple-200">Namma Metro + last-mile splits</span> —
            ranked live on cost, time, CO₂, and rain surge.
          </motion.p>
        </div>

        {/* Floating Route Planner Console */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.4 }}
          className="glass-panel relative z-30 mx-auto mt-7 max-w-5xl rounded-2xl sm:rounded-3xl p-3.5 sm:p-5"
        >
          <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_auto_1fr_auto] md:items-end">
            <div className="flex items-end gap-1.5 min-w-0">
              <div className="min-w-0 flex-1">
                <LocationPicker
                  label="Pickup Location"
                  accent="emerald"
                  selectedPlace={origin}
                  presets={PLACES}
                  groupOrder="neighborhood-first"
                  isPinActive={pinMode === 'origin'}
                  onSelect={onSelectOrigin}
                  onRequestPin={() => onRequestPin('origin')}
                />
              </div>
              <button
                type="button"
                onClick={onUseMyLocation}
                disabled={locatingGps}
                title="Use my current GPS location"
                aria-label="Use my current GPS location"
                className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border border-emerald-400/25 bg-emerald-500/10 text-emerald-300 transition hover:border-emerald-400/55 hover:bg-emerald-500/20 disabled:opacity-60 cursor-pointer"
              >
                {locatingGps ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <LocateFixed className="h-4 w-4" />
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={onSwap}
              title="Swap pickup and drop"
              aria-label="Swap pickup and destination"
              className="mx-auto flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl border border-white/12 bg-white/[0.06] text-zinc-200 transition hover:rotate-180 hover:border-violet-400/50 hover:bg-violet-500/15 cursor-pointer"
            >
              <ArrowLeftRight className="h-4 w-4" />
            </button>

            <LocationPicker
              label="Destination"
              accent="purple"
              selectedPlace={destination}
              presets={PLACES}
              groupOrder="techpark-first"
              isPinActive={pinMode === 'destination'}
              onSelect={onSelectDest}
              onRequestPin={() => onRequestPin('destination')}
            />

            <div className="flex items-center gap-2">
              <FlowButton onClick={onCompare} className="w-full md:w-auto">
                <Sparkles className="h-4 w-4 text-emerald-300" />
                <span>Compare</span>
              </FlowButton>
              <PopButton
                onClick={onOpenCommand}
                aria-label="Open corridor search"
                className="hidden sm:inline-flex"
              >
                <Search className="h-4 w-4" />
              </PopButton>
            </div>
          </div>

          {/* Time + Weather Controls */}
          <div className="mt-4 flex flex-col gap-3 border-t border-white/[0.07] pt-3.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5 flex-1 min-w-0 sm:max-w-md">
              <button
                type="button"
                onClick={onSyncNow}
                title="Sync departure time to current IST hour"
                className={cn(
                  'inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold transition cursor-pointer',
                  isLiveClock
                    ? 'border-emerald-400/45 bg-emerald-500/20 text-emerald-200'
                    : 'border-white/10 bg-white/[0.04] text-zinc-400 hover:text-zinc-200'
                )}
              >
                <Clock className="h-2.5 w-2.5" />
                <span>{isLiveClock ? 'Now' : 'Sync'}</span>
              </button>
              <span className="whitespace-nowrap font-mono text-[11px] font-semibold text-white">
                {String(hour).padStart(2, '0')}:00
              </span>
              <input
                type="range"
                min={6}
                max={23}
                value={hour}
                onChange={(e) => onHourChange(Number(e.target.value))}
                className="namma-slider"
                aria-label="Departure hour"
              />
              <SpellBadge
                variant={peakProfile.surgeBase >= 1.25 ? 'rose' : 'neutral'}
                className="shrink-0"
              >
                {peakProfile.label}
              </SpellBadge>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[10px] uppercase tracking-wider text-zinc-500">
                Weather:
              </span>
              {WEATHER_PRESETS.map((wp) => (
                <button
                  key={wp.id}
                  type="button"
                  onClick={() => onConditionChange(wp.id)}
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

          {/* Saved Home / Work / Favorites / Recent Trips */}
          <QuickPlacesBar
            origin={origin}
            destination={destination}
            home={home}
            work={work}
            savedRoutes={savedRoutes}
            recents={recents}
            isCurrentSaved={isCurrentSaved}
            onSetHome={onSetHome}
            onSetWork={onSetWork}
            onApplyHome={onApplyHome}
            onApplyWork={onApplyWork}
            onToggleSaveCurrent={onToggleSaveCurrent}
            onLoadPair={onLoadPair}
            onRemoveSaved={onRemoveSaved}
          />
        </motion.div>

        {/* Live Corridor Savings Marquee */}
        <div className="mt-6">
          <Marquee items={marqueeItems} />
        </div>
      </div>
    </section>
  );
}
