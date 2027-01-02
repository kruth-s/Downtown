import {
  Leaf,
  Navigation,
  ShieldCheck,
  Sparkles,
  Timer,
  TrainFront,
  TrendingDown,
  Wallet,
  Zap,
} from 'lucide-react';
import { CoachExitCard } from '@/components/CoachExitCard';
import { ServiceAlertsBanner } from '@/components/features/ServiceAlertsBanner';
import { BengaluruMap, type MapPinMode } from '@/components/map/BengaluruMap';
import { PersonalVehiclePanel } from '@/components/PersonalVehiclePanel';
import { RouteCard } from '@/components/RouteCard';
import { SpellBadge } from '@/components/ui/SpellUI';
import type { PriorityPreset, RouteFilterKind } from '@/hooks/useCommuteState';
import type { LiveServiceAlert } from '@/lib/liveAlerts';
import { cn, formatCO2, formatINR, formatMin } from '@/lib/utils';
import type {
  CommuteOption,
  PersonalVehicleConfig,
  Place,
  WeatherState,
} from '@/types/commute';

interface CompareViewProps {
  origin: Place;
  destination: Place;
  options: CommuteOption[];
  filteredOptions: CommuteOption[];
  selectedOption: CommuteOption | null;
  cabRef: CommuteOption | undefined;
  bestHybrid: CommuteOption | undefined;
  ownCarOpt: CommuteOption | undefined;
  ownBikeOpt: CommuteOption | undefined;
  savingsINR: number;
  savingsPct: number;
  co2SavedPct: number;
  weather: WeatherState;
  roadSource: 'osrm-live' | 'estimated';
  pinMode: MapPinMode;
  isGeocodingPin: boolean;
  filterKind: RouteFilterKind;
  personalVehicle: PersonalVehicleConfig;
  alerts: LiveServiceAlert[];
  onAlertAction: (tab: NonNullable<LiveServiceAlert['actionTab']>) => void;
  onChangePersonalVehicle: (next: PersonalVehicleConfig) => void;
  onChangeFilterKind: (kind: RouteFilterKind) => void;
  onModePreset: (preset: PriorityPreset) => void;
  onSelectRoute: (id: string) => void;
  onBookRoute: (option: CommuteOption) => void;
  onStartTrip: (option: CommuteOption) => void;
  onChangePinMode: (mode: MapPinMode) => void;
  onMapPin: (coords: { lat: number; lng: number }, target: 'origin' | 'destination') => void;
}

const PRIORITY_BUTTONS: { id: PriorityPreset; label: string; icon: React.ReactNode }[] = [
  { id: 'save', label: 'Cheapest', icon: <Wallet className="h-3 w-3" /> },
  { id: 'balanced', label: 'Balanced', icon: <Sparkles className="h-3 w-3" /> },
  { id: 'fast', label: 'Fastest', icon: <Timer className="h-3 w-3" /> },
  { id: 'eco', label: 'Greenest', icon: <Leaf className="h-3 w-3" /> },
];

export function CompareView({
  origin,
  destination,
  options,
  filteredOptions,
  selectedOption,
  cabRef,
  bestHybrid,
  ownCarOpt,
  ownBikeOpt,
  savingsINR,
  savingsPct,
  co2SavedPct,
  weather,
  roadSource,
  pinMode,
  isGeocodingPin,
  filterKind,
  personalVehicle,
  alerts,
  onAlertAction,
  onChangePersonalVehicle,
  onChangeFilterKind,
  onModePreset,
  onSelectRoute,
  onBookRoute,
  onStartTrip,
  onChangePinMode,
  onMapPin,
}: CompareViewProps) {
  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Real-time Service, Weather & Surge Alerts */}
      <ServiceAlertsBanner alerts={alerts} onAction={onAlertAction} />

      {/* Savings Banner: Hybrid Split vs Direct Cab */}
      {cabRef && bestHybrid && (
        <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl border border-emerald-400/25 bg-gradient-to-r from-emerald-500/[0.11] via-violet-500/[0.08] to-transparent p-4 sm:p-5">
          <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start sm:items-center gap-3">
              <div className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-2xl border border-emerald-400/35 bg-emerald-500/20">
                <TrendingDown className="h-5 w-5 text-emerald-300" />
              </div>
              <div className="min-w-0">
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
                <p className="mt-0.5 text-xs text-zinc-300">
                  <strong className="text-emerald-200">{bestHybrid.title}</strong> (
                  {formatINR(bestHybrid.totalCostINR)}, {formatMin(bestHybrid.totalDurationMin)})
                  vs. Direct Uber Go ({formatINR(cabRef.totalCostINR)},{' '}
                  {formatMin(cabRef.totalDurationMin)})
                  {weather.isRaining && ' · Rain surge avoided on Metro leg'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onSelectRoute(bestHybrid.id)}
              className="inline-flex w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-3.5 py-2 text-xs font-semibold text-emerald-100 transition hover:bg-emerald-500/30 cursor-pointer shrink-0"
            >
              <Zap className="h-3.5 w-3.5" />
              <span>Preview on Map</span>
            </button>
          </div>
        </div>
      )}

      {/* Split-Pane: Route List + Sticky MapLibre Map */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* Left: Priority + Personal Vehicle + Route Cards */}
        <div className="lg:col-span-5 space-y-4">
          <div className="glass-card rounded-2xl p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Rank Priority
              </span>
              <div className="flex flex-wrap gap-1.5">
                {PRIORITY_BUTTONS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onModePreset(b.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-zinc-200 transition hover:border-violet-400/45 hover:bg-violet-500/15 cursor-pointer"
                  >
                    {b.icon}
                    <span>{b.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {(['all', 'hybrid', 'direct', 'personal'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => onChangeFilterKind(k)}
                  className={cn(
                    'rounded-xl border px-1.5 py-1.5 text-[11px] sm:text-xs font-medium transition cursor-pointer whitespace-nowrap truncate',
                    filterKind === k
                      ? 'border-white/20 bg-white/[0.1] text-white'
                      : 'border-transparent bg-transparent text-zinc-400 hover:text-zinc-200'
                  )}
                >
                  {k === 'all'
                    ? `All (${options.length})`
                    : k === 'hybrid'
                    ? 'Split'
                    : k === 'personal'
                    ? 'My Ride'
                    : 'Direct'}
                </button>
              ))}
            </div>
          </div>

          <PersonalVehiclePanel
            config={personalVehicle}
            onChange={onChangePersonalVehicle}
            destination={destination}
            bestHybrid={bestHybrid}
            ownCar={ownCarOpt}
            ownBike={ownBikeOpt}
            isRaining={weather.isRaining}
          />

          <div className="space-y-3">
            {filteredOptions.map((opt, idx) => (
              <RouteCard
                key={opt.id}
                option={opt}
                rank={idx + 1}
                selected={selectedOption?.id === opt.id}
                onSelect={() => onSelectRoute(opt.id)}
                onBook={() => onBookRoute(opt)}
                onStartTrip={() => onStartTrip(opt)}
              />
            ))}
            {filterKind === 'personal' && filteredOptions.length === 0 && (
              <div className="glass-card rounded-2xl p-5 text-center text-xs text-zinc-400">
                Toggle <strong className="text-cyan-300">My Vehicle</strong> on above to compare
                your own bike &amp; car with fuel + parking.
              </div>
            )}
          </div>
        </div>

        {/* Right: Sticky MapLibre Canvas + Telemetry + Coach Exit Card */}
        <div className="lg:col-span-7 lg:sticky lg:top-[76px] space-y-3">
          <BengaluruMap
            origin={origin}
            destination={destination}
            selectedOption={selectedOption}
            roadSource={roadSource}
            pinMode={pinMode}
            isGeocodingPin={isGeocodingPin}
            onChangePinMode={onChangePinMode}
            onMapPinSelect={onMapPin}
            onPinDrag={onMapPin}
            className="h-[380px] sm:h-[480px] lg:h-[640px] w-full shadow-2xl"
          />

          {selectedOption && (
            <div className="space-y-3">
              <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 text-xs">
                <div className="flex items-center gap-2.5 min-w-0">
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
                      ? 'Metro Split'
                      : selectedOption.kind === 'personal'
                      ? 'My Vehicle'
                      : 'Direct'}
                  </SpellBadge>
                  <span className="truncate font-semibold text-white">{selectedOption.title}</span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-zinc-300">
                  <span>{formatINR(selectedOption.totalCostINR)}</span>
                  <span className="text-sky-300">{formatMin(selectedOption.totalDurationMin)}</span>
                  <span className="text-emerald-300">{formatCO2(selectedOption.totalCo2Grams)}</span>
                  <span className="flex items-center gap-1 text-violet-300">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {selectedOption.reliabilityScore}% reliable
                  </span>
                  <button
                    type="button"
                    onClick={() => onStartTrip(selectedOption)}
                    className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/20 px-2.5 py-1 font-sans text-[11px] font-semibold text-emerald-100 transition hover:bg-emerald-500/30 cursor-pointer"
                  >
                    <Navigation className="h-3 w-3" />
                    <span>Start Trip</span>
                  </button>
                </div>
              </div>

              {selectedOption.legs.some((l) => l.coachHint) && (
                <div className="glass-card rounded-2xl p-4 space-y-2.5">
                  <div className="flex items-center gap-2 font-display text-xs font-bold text-white">
                    <TrainFront className="h-4 w-4 text-purple-300" />
                    <span>Best Metro Coach &amp; Exit Gate</span>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5">
                    {selectedOption.legs
                      .filter((l) => l.coachHint)
                      .map((l) => (
                        <CoachExitCard key={l.id} hint={l.coachHint!} lineColor={l.lineColor} />
                      ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
