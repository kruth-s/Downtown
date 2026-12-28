import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Bike,
  CheckCircle2,
  Clock,
  ExternalLink,
  Footprints,
  MapPin,
  Pause,
  Play,
  Radio,
  ShieldCheck,
  Sparkles,
  TrainFront,
  XCircle,
  Zap,
} from 'lucide-react';
import { CoachExitCard } from '@/components/CoachExitCard';
import { SpellBadge, TiltCard } from '@/components/ui/SpellUI';
import { METRO_LINE_META, METRO_STATIONS, PLACES, getPlaceById } from '@/data/bengaluruData';
import { getCoachExitHint } from '@/data/stationExitData';
import {
  DEFAULT_TIMETABLES,
  computeLiveTrains,
  formatClockFromSec,
  formatCountdown,
  type LiveTrainState,
} from '@/lib/liveMetroEngine';
import { findNearestStations, haversineKm } from '@/lib/metroGraph';
import { buildDeepLink } from '@/lib/routingEngine';
import { getHourPeakProfile } from '@/lib/weatherService';
import { cn } from '@/lib/utils';
import type { MetroLineId, WeatherState } from '@/types/commute';

type FirstMileMode = 'walk' | 'bike' | 'auto';

function getNowSecOfDay(): number {
  const now = new Date();
  return now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
}

interface SyncEvaluation {
  train: LiveTrainState;
  trainEtaSec: number;
  arrivalClock: string;
  bufferSec: number; // trainEtaSec - totalReachSec (positive = you beat the train!)
  status: 'make' | 'tight' | 'miss';
}

interface CatchTrainViewProps {
  defaultOriginId: string;
  weather: WeatherState;
  hour: number;
}

const MODE_META: Record<
  FirstMileMode,
  { label: string; icon: React.ReactNode; speedKmh: number; securityBufferSec: number; color: string }
> = {
  walk: {
    label: 'Walk',
    icon: <Footprints className="h-4 w-4" />,
    speedKmh: 4.8,
    securityBufferSec: 75,
    color: '#94a3b8',
  },
  bike: {
    label: 'Rapido Bike',
    icon: <Bike className="h-4 w-4" />,
    speedKmh: 24,
    securityBufferSec: 120, // pickup wait + gate scan
    color: '#facc15',
  },
  auto: {
    label: 'Namma Yatri Auto',
    icon: <Zap className="h-4 w-4" />,
    speedKmh: 18,
    securityBufferSec: 150, // auto arrival + gate scan
    color: '#f59e0b',
  },
};

export function CatchTrainView({ defaultOriginId, weather, hour }: CatchTrainViewProps) {
  const neighborhoods = useMemo(() => PLACES.filter((p) => p.kind !== 'techpark'), []);
  const [originId, setOriginId] = useState(
    neighborhoods.some((p) => p.id === defaultOriginId) ? defaultOriginId : 'nb-indiranagar'
  );
  const origin = useMemo(() => getPlaceById(originId), [originId]);

  const nearestList = useMemo(
    () => findNearestStations(origin.lat, origin.lng, 4),
    [origin.lat, origin.lng]
  );

  const [stationId, setStationId] = useState<string>(() => nearestList[0]?.station.id ?? 'ms-indiranagar');
  const [mode, setMode] = useState<FirstMileMode>('bike');
  const [lineFilter, setLineFilter] = useState<'all' | MetroLineId>('all');
  const [directionFilter, setDirectionFilter] = useState<'all' | 'forward' | 'reverse'>('all');
  const [isPlaying, setIsPlaying] = useState(true);
  const [simSec, setSimSec] = useState<number>(() => {
    const now = getNowSecOfDay();
    if (now < 5.2 * 3600 || now > 23.2 * 3600) return 18 * 3600 + 30 * 60;
    return now;
  });

  // Auto-snap target station when origin changes if current isn't within top 4
  useEffect(() => {
    if (!nearestList.some((n) => n.station.id === stationId)) {
      setStationId(nearestList[0]?.station.id ?? 'ms-majestic');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [originId]);

  // Live 1-second tick synchronized with Live Metro engine
  useEffect(() => {
    if (!isPlaying) return;
    const t = window.setInterval(() => {
      setSimSec((prev) => (prev + 1) % 86400);
    }, 1000);
    return () => window.clearInterval(t);
  }, [isPlaying]);

  const targetStation = useMemo(
    () => METRO_STATIONS.find((s) => s.id === stationId) ?? METRO_STATIONS[0],
    [stationId]
  );

  const roadDistKm = useMemo(
    () => Math.max(0.25, Number((haversineKm(origin.lat, origin.lng, targetStation.lat, targetStation.lng) * 1.28).toFixed(2))),
    [origin.lat, origin.lng, targetStation.lat, targetStation.lng]
  );

  const peak = useMemo(() => getHourPeakProfile(hour), [hour]);

  const computeReachSec = (m: FirstMileMode): { travelSec: number; bufferSec: number; totalSec: number } => {
    const meta = MODE_META[m];
    const rainPenalty =
      m === 'walk'
        ? weather.isRaining ? 1.18 : 1.0
        : weather.isRaining ? 1.25 : 1.0;
    const trafficPenalty =
      m === 'walk' ? 1.0 : Math.min(1.5, peak.congestionFactor * (m === 'bike' ? 0.72 : 0.88));
    const travelSec = Math.round(((roadDistKm / meta.speedKmh) * 3600) * trafficPenalty * rainPenalty);
    return {
      travelSec,
      bufferSec: meta.securityBufferSec,
      totalSec: travelSec + meta.securityBufferSec,
    };
  };

  const reach = useMemo(() => computeReachSec(mode), [mode, roadDistKm, weather.isRaining, peak.congestionFactor]);

  // Pull real moving trains from the shared Live Metro simulation engine
  const liveTrains = useMemo(
    () => computeLiveTrains({ simSecOfDay: simSec, timetables: DEFAULT_TIMETABLES }),
    [simSec]
  );

  const evaluations = useMemo<SyncEvaluation[]>(() => {
    const list: SyncEvaluation[] = [];
    for (const train of liveTrains) {
      if (lineFilter !== 'all' && train.line !== lineFilter) continue;
      if (directionFilter !== 'all' && train.direction !== directionFilter) continue;
      const stopMatch = train.upcomingStops.find((s) => s.station.id === targetStation.id);
      if (!stopMatch) continue;
      const trainEtaSec = stopMatch.isCurrentStop ? Math.max(0, train.dwellRemainingSec) : stopMatch.etaSec;
      const bufferSec = Math.round(trainEtaSec - reach.totalSec);
      const status: SyncEvaluation['status'] =
        bufferSec >= 75 ? 'make' : bufferSec >= 0 ? 'tight' : 'miss';
      list.push({
        train,
        trainEtaSec,
        arrivalClock: stopMatch.etaClock,
        bufferSec,
        status,
      });
    }
    return list.sort((a, b) => a.trainEtaSec - b.trainEtaSec).slice(0, 6);
  }, [liveTrains, targetStation.id, lineFilter, directionFilter, reach.totalSec]);

  // Pick the primary "recommended" train (first catchable or tightest next train) and immediate next train
  const catchableIdx = evaluations.findIndex((e) => e.status !== 'miss');
  const nextImmediate = evaluations[0] ?? null;
  const bestCatchable = catchableIdx >= 0 ? evaluations[catchableIdx] : null;
  const missedBeforeBest = catchableIdx > 0 ? evaluations[0] : null;

  // Check if switching to Rapido Bike rescues a missed train!
  const bikeRescues = useMemo(() => {
    if (mode === 'bike' || !missedBeforeBest) return null;
    const bikeReach = computeReachSec('bike');
    const bikeBuffer = Math.round(missedBeforeBest.trainEtaSec - bikeReach.totalSec);
    if (bikeBuffer >= 10) {
      return { trainCode: missedBeforeBest.train.code, bufferSec: bikeBuffer };
    }
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, missedBeforeBest, roadDistKm, weather.isRaining, peak.congestionFactor]);

  const activeRingEval = bestCatchable ?? nextImmediate;
  const ringTone = !activeRingEval
    ? { stroke: '#64748b', bg: 'rgba(100,116,139,0.12)', text: 'text-zinc-300', label: 'WAITING', badge: 'neutral' as const }
    : activeRingEval.status === 'make' && !missedBeforeBest
    ? { stroke: '#10b981', bg: 'rgba(16,185,129,0.15)', text: 'text-emerald-300', label: 'MAKE IT', badge: 'emerald' as const }
    : activeRingEval.status === 'tight' && !missedBeforeBest
    ? { stroke: '#f59e0b', bg: 'rgba(245,158,11,0.16)', text: 'text-amber-300', label: 'TIGHT WINDOW', badge: 'amber' as const }
    : missedBeforeBest
    ? { stroke: '#f43f5e', bg: 'rgba(244,63,94,0.16)', text: 'text-rose-300', label: `SKIP ${missedBeforeBest.train.code}`, badge: 'rose' as const }
    : { stroke: '#f43f5e', bg: 'rgba(244,63,94,0.16)', text: 'text-rose-300', label: 'NO TRAIN SOON', badge: 'rose' as const };

  // SVG progress fraction (0..1)
  const ringProgress = activeRingEval
    ? Math.max(0.08, Math.min(1, activeRingEval.trainEtaSec / Math.max(1, reach.totalSec * 1.65)))
    : 0.15;
  const R = 84;
  const CIRC = 2 * Math.PI * R;

  const deepLinks = buildDeepLink(
    mode === 'walk' ? 'walk' : mode === 'bike' ? 'rapido' : 'namma-yatri',
    origin.lat,
    origin.lng,
    origin.shortName,
    targetStation.lat,
    targetStation.lng,
    targetStation.shortName
  );

  const coachHint = useMemo(
    () =>
      getCoachExitHint(
        targetStation.id,
        targetStation.shortName,
        targetStation.lines[0],
        Boolean(targetStation.isInterchange)
      ),
    [targetStation]
  );

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <TiltCard maxTilt={0.8} className="glass-panel rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <SpellBadge variant="emerald">
                <Radio className="h-3 w-3 animate-pulse" />
                Live Train Sync
              </SpellBadge>
              <SpellBadge variant="purple">Door-to-Platform Go/No-Go</SpellBadge>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
              “Catch This Train” Live Transfer Sync Board
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 mt-1">
              Pairs your live <strong className="text-zinc-200">Walk / Rapido / Auto ETA</strong> (plus station security gate buffer) with actual moving trains from the Live Metro engine.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-black/55 px-3 py-2 font-mono text-sm font-bold text-emerald-300">
              <Clock className="h-4 w-4 text-emerald-400" />
              <span>{formatClockFromSec(simSec)} IST</span>
            </div>
            <button
              type="button"
              onClick={() => setIsPlaying((v) => !v)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer transition',
                isPlaying
                  ? 'border-amber-400/40 bg-amber-500/20 text-amber-100'
                  : 'border-emerald-400/40 bg-emerald-500/20 text-emerald-100'
              )}
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{isPlaying ? 'Live' : 'Paused'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Origin */}
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
              <MapPin className="h-3 w-3" />
              Your Starting Point
            </label>
            <select
              value={originId}
              onChange={(e) => setOriginId(e.target.value)}
              className="w-full rounded-xl border border-white/12 bg-black/60 px-3 py-2.5 text-sm font-medium text-white focus:border-emerald-400/60 focus:outline-none"
            >
              {neighborhoods.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.shortName} — {p.area}
                </option>
              ))}
            </select>
          </div>

          {/* Target Metro Station */}
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-purple-300">
              <TrainFront className="h-3 w-3" />
              Target Metro Station
            </label>
            <select
              value={stationId}
              onChange={(e) => setStationId(e.target.value)}
              className="w-full rounded-xl border border-white/12 bg-black/60 px-3 py-2.5 text-sm font-medium text-white focus:border-purple-400/60 focus:outline-none"
            >
              <optgroup label="Nearest to Pickup">
                {nearestList.map((n) => (
                  <option key={n.station.id} value={n.station.id}>
                    {n.station.name} ({n.distKm.toFixed(1)} km)
                  </option>
                ))}
              </optgroup>
              <optgroup label="All Stations">
                {METRO_STATIONS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          {/* First-Mile Mode */}
          <div>
            <label className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wider text-sky-300">
              First-Mile Mode ({roadDistKm.toFixed(1)} km)
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {(['walk', 'bike', 'auto'] as FirstMileMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMode(m)}
                  className={cn(
                    'flex items-center justify-center gap-1.5 rounded-xl border py-2.5 text-xs font-semibold transition cursor-pointer',
                    mode === m
                      ? 'border-violet-400/60 bg-violet-500/20 text-white shadow-[0_0_14px_rgba(168,85,247,0.3)]'
                      : 'border-white/10 bg-black/40 text-zinc-400 hover:text-zinc-200'
                  )}
                >
                  {MODE_META[m].icon}
                  <span className="hidden sm:inline">{m === 'bike' ? 'Bike' : m === 'auto' ? 'Auto' : 'Walk'}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </TiltCard>

      {/* Main Sync Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Giant Animated Go / No-Go Sync Ring */}
        <div className="lg:col-span-5 glass-panel rounded-3xl p-6 flex flex-col items-center text-center">
          <SpellBadge variant={ringTone.badge} className="mb-4">
            {ringTone.label}
          </SpellBadge>

          <div className="relative flex h-[216px] w-[216px] items-center justify-center">
            <svg viewBox="0 0 210 210" className="h-full w-full -rotate-90">
              <circle
                cx="105"
                cy="105"
                r={R}
                fill="none"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="12"
              />
              <motion.circle
                cx="105"
                cy="105"
                r={R}
                fill="none"
                stroke={ringTone.stroke}
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={CIRC}
                animate={{ strokeDashoffset: CIRC * (1 - ringProgress) }}
                transition={{ duration: 0.55, ease: 'easeOut' }}
                style={{ filter: `drop-shadow(0 0 12px ${ringTone.stroke}88)` }}
              />
            </svg>

            <div
              className="absolute inset-8 flex flex-col items-center justify-center rounded-full border border-white/10"
              style={{ backgroundColor: ringTone.bg }}
            >
              {activeRingEval ? (
                <>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                    {bestCatchable ? `Target ${bestCatchable.train.code}` : 'Next Train'}
                  </span>
                  <span className={cn('font-mono text-3xl font-bold tracking-tight mt-0.5', ringTone.text)}>
                    {formatCountdown(activeRingEval.trainEtaSec)}
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-zinc-200 mt-1">
                    {activeRingEval.bufferSec >= 0
                      ? `+${formatCountdown(activeRingEval.bufferSec)} buffer`
                      : `${formatCountdown(Math.abs(activeRingEval.bufferSec))} short`}
                  </span>
                </>
              ) : (
                <span className="text-xs text-zinc-400">No active trains</span>
              )}
            </div>
          </div>

          {/* Smart Verdict Copy */}
          <div className="mt-4 max-w-sm space-y-2">
            {missedBeforeBest && bestCatchable ? (
              <p className="text-sm font-medium text-zinc-200">
                <span className="text-rose-300 font-semibold">
                  Skip {missedBeforeBest.train.code}
                </span>{' '}
                → target{' '}
                <span className="text-emerald-300 font-semibold">
                  {bestCatchable.train.code}
                </span>{' '}
                (arrives in {formatCountdown(bestCatchable.trainEtaSec)},{' '}
                <span className="font-mono">+{formatCountdown(bestCatchable.bufferSec)}</span> buffer).
              </p>
            ) : bestCatchable && bestCatchable.status === 'make' ? (
              <p className="text-sm font-medium text-zinc-200">
                Make{' '}
                <span className="text-emerald-300 font-semibold">{bestCatchable.train.code}</span>{' '}
                comfortably —{' '}
                <span className="font-mono text-emerald-200">
                  +{formatCountdown(bestCatchable.bufferSec)}
                </span>{' '}
                spare before doors close.
              </p>
            ) : bestCatchable ? (
              <p className="text-sm font-medium text-zinc-200">
                Tight catch for{' '}
                <span className="text-amber-300 font-semibold">{bestCatchable.train.code}</span> — move
                briskly ({formatCountdown(bestCatchable.bufferSec)} margin).
              </p>
            ) : (
              <p className="text-sm text-zinc-400">
                Waiting for the next approaching train inside the live timetable window.
              </p>
            )}

            {/* Breakdown pill */}
            <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-mono text-zinc-400 pt-1">
              <span>{MODE_META[mode].label}: {formatCountdown(reach.travelSec)}</span>
              <span>+</span>
              <span>Gate/Security: {formatCountdown(reach.bufferSec)}</span>
              <span>=</span>
              <span className="text-white font-semibold">{formatCountdown(reach.totalSec)} total</span>
            </div>
          </div>

          {/* Smart Bike Rescue Banner */}
          {bikeRescues && (
            <button
              type="button"
              onClick={() => setMode('bike')}
              className="mt-4 w-full rounded-2xl border border-amber-400/35 bg-amber-500/15 px-4 py-2.5 text-left text-xs text-amber-100 transition hover:bg-amber-500/25 cursor-pointer flex items-center justify-between gap-2"
            >
              <span className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-amber-300 shrink-0" />
                <span>
                  Switch to <strong>Rapido Bike</strong> to catch{' '}
                  <strong>{bikeRescues.trainCode}</strong> (+{formatCountdown(bikeRescues.bufferSec)} buffer)!
                </span>
              </span>
              <Bike className="h-4 w-4 shrink-0" />
            </button>
          )}

          {/* One-Tap Deep Link Handoff */}
          <a
            href={deepLinks.webFallbackUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-4 py-2.5 text-xs font-semibold text-emerald-100 transition hover:bg-emerald-500/30"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>
              Launch {MODE_META[mode].label} to {targetStation.shortName}
            </span>
          </a>
        </div>

        {/* Right: Upcoming Approaching Trains Live Board + Coach Exit Hint */}
        <div className="lg:col-span-7 space-y-5">
          <div className="glass-panel rounded-3xl overflow-hidden">
            <div className="border-b border-white/[0.08] px-5 py-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-white">
                  Live Approach Board — {targetStation.name}
                </h3>
                <p className="text-[11px] text-zinc-400">
                  Real-time countdown comparing each arriving train against your {formatCountdown(reach.totalSec)} platform ETA.
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(['all', ...targetStation.lines] as ('all' | MetroLineId)[]).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setLineFilter(l)}
                    className={cn(
                      'rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase cursor-pointer transition',
                      lineFilter === l
                        ? 'border-white/25 bg-white/15 text-white'
                        : 'border-white/10 bg-black/30 text-zinc-400'
                    )}
                  >
                    {l === 'all' ? 'All Lines' : METRO_LINE_META[l].name.replace(' Line', '')}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    setDirectionFilter((d) => (d === 'all' ? 'forward' : d === 'forward' ? 'reverse' : 'all'))
                  }
                  className="rounded-full border border-white/10 bg-black/30 px-2.5 py-1 text-[10px] font-semibold text-zinc-300 hover:text-white cursor-pointer"
                >
                  Dir: {directionFilter === 'all' ? 'Both' : directionFilter === 'forward' ? 'Fwd' : 'Rev'}
                </button>
              </div>
            </div>

            <div className="divide-y divide-white/[0.06]">
              {evaluations.length === 0 ? (
                <div className="p-8 text-center text-sm text-zinc-500">
                  No matching trains approaching in the current filter.
                </div>
              ) : (
                evaluations.map((ev) => {
                  const Icon =
                    ev.status === 'make'
                      ? CheckCircle2
                      : ev.status === 'tight'
                      ? AlertTriangle
                      : XCircle;
                  return (
                    <div
                      key={`${ev.train.id}-${ev.arrivalClock}`}
                      className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-white/[0.03] transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="rounded-lg px-2.5 py-1 font-mono text-xs font-bold text-white shrink-0"
                          style={{ backgroundColor: ev.train.color }}
                        >
                          {ev.train.code}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white truncate">
                            To {ev.train.headsign}
                          </div>
                          <div className="text-[11px] font-mono text-zinc-400">
                            {ev.train.lineName} · Arrives {ev.arrivalClock} · Load {ev.train.occupancyPct}%
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        <div className="text-right font-mono">
                          <div className="text-sm font-bold text-white">
                            {formatCountdown(ev.trainEtaSec)}
                          </div>
                          <div className="text-[10px] text-zinc-500">train ETA</div>
                        </div>

                        <div
                          className={cn(
                            'inline-flex min-w-[116px] items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold font-mono',
                            ev.status === 'make'
                              ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-300'
                              : ev.status === 'tight'
                              ? 'border-amber-400/35 bg-amber-500/15 text-amber-300'
                              : 'border-rose-400/35 bg-rose-500/15 text-rose-300'
                          )}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            {ev.bufferSec >= 0
                              ? `+${formatCountdown(ev.bufferSec)}`
                              : `-${formatCountdown(Math.abs(ev.bufferSec))}`}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Pre-Arrival Coach & Gate Hint */}
          <div className="glass-panel rounded-3xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-display text-sm font-bold text-white">
                <ShieldCheck className="h-4 w-4 text-purple-300" />
                <span>Recommended Boarding Coach at {targetStation.shortName}</span>
              </div>
              <SpellBadge variant="purple">Smart Position</SpellBadge>
            </div>
            <CoachExitCard
              hint={coachHint}
              lineColor={METRO_LINE_META[targetStation.lines[0]].color}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
