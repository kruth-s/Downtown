import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  CloudRain,
  Leaf,
  ShieldCheck,
  Sparkles,
  Timer,
  TrendingDown,
  Wallet,
} from 'lucide-react';
import { SpellBadge, TiltCard } from '@/components/ui/SpellUI';
import { FEATURED_CORRIDORS, getPlaceById } from '@/data/bengaluruData';
import { computeCommuteOptions, computeHourlyForecast } from '@/lib/routingEngine';
import { formatCO2, formatINR, formatMin } from '@/lib/utils';
import type { ParetoWeights, Place, RateCard, WeatherState } from '@/types/commute';

interface InsightsViewProps {
  origin: Place;
  destination: Place;
  weather: WeatherState;
  hour: number;
  rateCard: RateCard;
  weights: ParetoWeights;
  onChangeWeights: (w: ParetoWeights) => void;
  onSelectCorridor: (originId: string, destId: string) => void;
}

const PRESETS: { label: string; icon: React.ReactNode; weights: ParetoWeights }[] = [
  { label: 'Save Max ₹', icon: <Wallet className="h-3.5 w-3.5" />, weights: { cost: 95, time: 25, co2: 30, surge: 55 } },
  { label: 'Balanced', icon: <Sparkles className="h-3.5 w-3.5" />, weights: { cost: 65, time: 65, co2: 45, surge: 55 } },
  { label: 'Fastest', icon: <Timer className="h-3.5 w-3.5" />, weights: { cost: 20, time: 98, co2: 15, surge: 35 } },
  { label: 'Low Carbon', icon: <Leaf className="h-3.5 w-3.5" />, weights: { cost: 40, time: 35, co2: 98, surge: 50 } },
  { label: 'Surge-Proof', icon: <ShieldCheck className="h-3.5 w-3.5" />, weights: { cost: 50, time: 45, co2: 40, surge: 98 } },
];

const WEIGHT_SLIDERS = [
  { key: 'cost' as const, label: 'Cost (₹)', color: 'text-emerald-300' },
  { key: 'time' as const, label: 'Speed (min)', color: 'text-sky-300' },
  { key: 'co2' as const, label: 'Carbon (CO₂)', color: 'text-teal-300' },
  { key: 'surge' as const, label: 'Surge-Avoidance', color: 'text-purple-300' },
];

export function InsightsView({
  origin,
  destination,
  weather,
  hour,
  rateCard,
  weights,
  onChangeWeights,
  onSelectCorridor,
}: InsightsViewProps) {
  const hourly = useMemo(
    () => computeHourlyForecast({ origin, destination, weather, rateCard, weights }),
    [origin, destination, weather, rateCard, weights]
  );

  const maxSurgeHour = useMemo(
    () => hourly.reduce((best, cur) => (cur.cabCost > best.cabCost ? cur : best), hourly[0]),
    [hourly]
  );

  const bestWindow = useMemo(
    () => hourly.reduce((best, cur) => (cur.cabCost < best.cabCost ? cur : best), hourly[0]),
    [hourly]
  );

  const corridorBenchmarks = useMemo(() => {
    return FEATURED_CORRIDORS.map((c) => {
      const o = getPlaceById(c.originId);
      const d = getPlaceById(c.destId);
      const opts = computeCommuteOptions({
        origin: o,
        destination: d,
        weather,
        hour,
        rateCard,
        weights,
      });
      const cab = opts.find((x) => x.id === 'opt-uber-go');
      const hybrid = opts
        .filter((x) => x.kind === 'hybrid')
        .sort((a, b) => a.totalCostINR - b.totalCostINR)[0];
      const savings = cab && hybrid ? Math.max(0, cab.totalCostINR - hybrid.totalCostINR) : 0;
      const monthlySavings = savings * 44; // 22 workdays × 2 trips
      const co2Saved = cab && hybrid ? Math.max(0, cab.totalCo2Grams - hybrid.totalCo2Grams) : 0;
      return { ...c, origin: o, dest: d, cab, hybrid, savings, monthlySavings, co2Saved };
    }).sort((a, b) => b.savings - a.savings);
  }, [weather, hour, rateCard, weights]);

  const currentHourLabel = hour === 12 ? '12p' : hour > 12 ? `${hour - 12}p` : `${hour}a`;

  return (
    <div className="space-y-6">
      {/* Ranking Weights Tuner */}
      <TiltCard maxTilt={1.2} className="glass-panel rounded-3xl p-5 sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <SpellBadge variant="purple" className="mb-1.5">
              Smart Ranking Controls
            </SpellBadge>
            <h2 className="font-display text-xl font-bold text-white">
              Tune Your Commute Priorities
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              Adjust weights below to re-rank routes in the Compare tab for{' '}
              <strong className="text-zinc-200">
                {origin.shortName} → {destination.shortName}
              </strong>
              .
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => onChangeWeights(p.weights)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-violet-400/45 hover:bg-violet-500/15 cursor-pointer"
              >
                {p.icon}
                <span>{p.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {WEIGHT_SLIDERS.map((item) => (
            <div
              key={item.key}
              className="rounded-2xl border border-white/[0.07] bg-black/30 p-3.5"
            >
              <div className="mb-2.5 flex items-center justify-between text-xs">
                <span className="font-medium text-zinc-300">{item.label}</span>
                <span className={`font-mono font-bold ${item.color}`}>{weights[item.key]}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={weights[item.key]}
                onChange={(e) => onChangeWeights({ ...weights, [item.key]: Number(e.target.value) })}
                className="namma-slider"
                aria-label={`${item.label} weight`}
              />
            </div>
          ))}
        </div>
      </TiltCard>

      {/* Hourly Fare & Surge Forecast */}
      <div className="glass-panel rounded-3xl p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-bold text-white">
              Best Time to Leave — Hourly Fare Forecast
            </h3>
            <p className="mt-0.5 text-xs text-zinc-400">
              Cab peaks around{' '}
              <strong className="text-rose-300">
                {maxSurgeHour?.label} ({formatINR(maxSurgeHour?.cabCost ?? 0)})
              </strong>{' '}
              · lowest near{' '}
              <strong className="text-emerald-300">
                {bestWindow?.label} ({formatINR(bestWindow?.cabCost ?? 0)})
              </strong>
              .
            </p>
          </div>
          {weather.isRaining && (
            <SpellBadge variant="sky">
              <CloudRain className="h-3 w-3" />
              Rain Surge Active
            </SpellBadge>
          )}
        </div>

        <div className="h-[280px] sm:h-[320px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={hourly} margin={{ top: 14, right: 12, bottom: 6, left: 0 }}>
              <defs>
                <linearGradient id="insightsCabGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="insightsHybridGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
              <XAxis dataKey="label" stroke="#71717a" tick={{ fill: '#a1a1aa', fontSize: 11 }} />
              <YAxis stroke="#71717a" tick={{ fill: '#a1a1aa', fontSize: 11 }} unit="₹" />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'rgba(11,14,24,0.95)',
                  border: '1px solid rgba(255,255,255,0.14)',
                  borderRadius: '12px',
                  fontSize: '12px',
                }}
              />
              <ReferenceLine
                x={currentHourLabel}
                stroke="#a855f7"
                strokeDasharray="4 4"
                label={{ value: 'Now', fill: '#d8b4fe', fontSize: 10, position: 'top' }}
              />
              <Area
                type="monotone"
                dataKey="cabCost"
                name="Direct Cab (₹)"
                stroke="#f43f5e"
                strokeWidth={2.2}
                fill="url(#insightsCabGrad)"
              />
              <Area
                type="monotone"
                dataKey="hybridCost"
                name="Metro Split (₹)"
                stroke="#10b981"
                strokeWidth={2.2}
                fill="url(#insightsHybridGrad)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Popular Tech Park Corridors Leaderboard */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <SpellBadge variant="emerald" className="mb-1.5">
              Monthly Commute Savings
            </SpellBadge>
            <h3 className="font-display text-lg sm:text-xl font-bold text-white">
              Top Tech Park Corridors
            </h3>
            <p className="text-xs text-zinc-400">
              Tap any corridor to load its live split route on the map.
            </p>
          </div>
          <span className="font-mono text-[11px] text-zinc-500">
            At {String(hour).padStart(2, '0')}:00 IST · 22 workdays × 2 trips
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {corridorBenchmarks.map((item, i) => (
            <TiltCard
              key={item.label}
              className="glass-card rounded-2xl border border-white/10 p-4 transition hover:border-emerald-400/40"
            >
              <button
                type="button"
                onClick={() => onSelectCorridor(item.originId, item.destId)}
                className="w-full text-left cursor-pointer"
              >
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold text-zinc-500">#{i + 1}</span>
                  <SpellBadge variant="emerald">
                    <TrendingDown className="h-3 w-3" />
                    Save {formatINR(item.savings)}
                  </SpellBadge>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 font-display text-sm font-bold text-white">
                  <span>{item.origin.shortName}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-zinc-500" />
                  <span className="text-violet-200">{item.dest.shortName}</span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-black/35 p-2.5 font-mono text-[11px]">
                  <div>
                    <div className="text-[9px] uppercase text-zinc-500">Direct Cab</div>
                    <div className="font-semibold text-rose-300">
                      {formatINR(item.cab?.totalCostINR ?? 0)}
                    </div>
                    <div className="text-[10px] text-zinc-500">
                      {formatMin(item.cab?.totalDurationMin ?? 0)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[9px] uppercase text-zinc-500">Metro Split</div>
                    <div className="font-semibold text-emerald-300">
                      {formatINR(item.hybrid?.totalCostINR ?? 0)}
                    </div>
                    <div className="text-[10px] text-zinc-500">
                      {formatMin(item.hybrid?.totalDurationMin ?? 0)}
                    </div>
                  </div>
                </div>
                <div className="mt-2.5 flex items-center justify-between text-[10px] text-zinc-400">
                  <span className="flex items-center gap-1 text-teal-300">
                    <Leaf className="h-3 w-3" />
                    -{formatCO2(item.co2Saved)}
                  </span>
                  <span className="font-mono text-zinc-300">
                    {formatINR(item.monthlySavings)}/mo
                  </span>
                </div>
              </button>
            </TiltCard>
          ))}
        </div>
      </div>
    </div>
  );
}
