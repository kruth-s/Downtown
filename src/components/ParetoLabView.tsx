import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { CloudRain, Leaf, ShieldCheck, Sparkles, Timer, Wallet } from 'lucide-react';
import { SpellBadge, TiltCard } from '@/components/ui/SpellUI';
import { computeHourlyForecast } from '@/lib/routingEngine';
import { formatCO2, formatINR, formatMin } from '@/lib/utils';
import type { CommuteOption, ParetoWeights, Place, RateCard, WeatherState } from '@/types/commute';

interface ParetoLabViewProps {
  origin: Place;
  destination: Place;
  options: CommuteOption[];
  weather: WeatherState;
  hour: number;
  rateCard: RateCard;
  weights: ParetoWeights;
  onChangeWeights: (w: ParetoWeights) => void;
  onSelectRoute: (id: string) => void;
}

const PRESETS: { label: string; icon: React.ReactNode; weights: ParetoWeights }[] = [
  { label: 'Save Max ₹', icon: <Wallet className="h-3.5 w-3.5" />, weights: { cost: 95, time: 25, co2: 30, surge: 55 } },
  { label: 'Balanced', icon: <Sparkles className="h-3.5 w-3.5" />, weights: { cost: 65, time: 65, co2: 45, surge: 55 } },
  { label: "I'm Late", icon: <Timer className="h-3.5 w-3.5" />, weights: { cost: 20, time: 98, co2: 15, surge: 35 } },
  { label: 'Low Carbon', icon: <Leaf className="h-3.5 w-3.5" />, weights: { cost: 40, time: 35, co2: 98, surge: 50 } },
  { label: 'Surge-Proof', icon: <ShieldCheck className="h-3.5 w-3.5" />, weights: { cost: 50, time: 45, co2: 40, surge: 98 } },
];

export function ParetoLabView({
  origin,
  destination,
  options,
  weather,
  hour,
  rateCard,
  weights,
  onChangeWeights,
  onSelectRoute,
}: ParetoLabViewProps) {
  const hourly = useMemo(
    () => computeHourlyForecast({ origin, destination, weather, rateCard, weights }),
    [origin, destination, weather, rateCard, weights]
  );

  const scatterData = useMemo(
    () =>
      options.map((o) => ({
        id: o.id,
        name: o.title,
        kind: o.kind,
        cost: o.totalCostINR,
        time: o.totalDurationMin,
        co2: Math.max(40, Math.round(o.totalCo2Grams / 12)),
        rawCo2: o.totalCo2Grams,
        surgeRisk: o.surgeRiskPct,
        isPareto: o.isParetoOptimal,
        score: o.paretoScore,
      })),
    [options]
  );

  const paretoCount = options.filter((o) => o.isParetoOptimal).length;
  const maxSurgeHour = hourly.reduce((best, cur) => (cur.cabCost > best.cabCost ? cur : best), hourly[0]);

  return (
    <div className="space-y-6">
      {/* Top interactive preference strip */}
      <TiltCard maxTilt={1.4} className="glass-panel rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <SpellBadge variant="purple">Multi-Objective Optimization</SpellBadge>
              <SpellBadge variant="emerald">{paretoCount} Pareto-Optimal</SpellBadge>
            </div>
            <h2 className="font-display text-xl font-bold text-white">
              Pareto-Optimal Ranking Lab — {origin.shortName} → {destination.shortName}
            </h2>
            <p className="text-xs text-zinc-400 mt-1">
              Tune objective weights to re-rank direct rides and hybrid splits in real time. Bubble size reflects CO₂ footprint.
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

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            { key: 'cost' as const, label: 'Cost Priority (₹)', color: 'text-emerald-300' },
            { key: 'time' as const, label: 'Speed Priority (min)', color: 'text-sky-300' },
            { key: 'co2' as const, label: 'Carbon Priority (CO₂)', color: 'text-teal-300' },
            { key: 'surge' as const, label: 'Surge-Avoidance', color: 'text-purple-300' },
          ].map((item) => (
            <div key={item.key} className="rounded-2xl border border-white/[0.07] bg-black/30 p-3.5">
              <div className="flex items-center justify-between text-xs mb-2.5">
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
              />
            </div>
          ))}
        </div>
      </TiltCard>

      {/* Two primary charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Cost vs Time Pareto Scatter */}
        <div className="glass-panel rounded-3xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="font-display text-base font-bold text-white">
                Cost vs. Time Pareto Frontier
              </h3>
              <p className="text-[11px] text-zinc-400">
                Bottom-left = optimal. Click any dot to inspect on map.
              </p>
            </div>
            <div className="flex items-center gap-3 text-[10px] text-zinc-400">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                Hybrid
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                Direct
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-cyan-400" />
                My Vehicle
              </span>
            </div>
          </div>

          <div className="h-[310px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 16, right: 20, bottom: 16, left: 6 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                <XAxis
                  type="number"
                  dataKey="time"
                  name="Time"
                  unit="m"
                  stroke="#71717a"
                  tick={{ fill: '#a1a1aa', fontSize: 11 }}
                  label={{ value: 'Duration (mins)', position: 'insideBottom', offset: -8, fill: '#71717a', fontSize: 11 }}
                />
                <YAxis
                  type="number"
                  dataKey="cost"
                  name="Fare"
                  unit="₹"
                  stroke="#71717a"
                  tick={{ fill: '#a1a1aa', fontSize: 11 }}
                />
                <ZAxis type="number" dataKey="co2" range={[110, 460]} />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3', stroke: 'rgba(168,85,247,0.4)' }}
                  content={({ payload }) => {
                    if (!payload?.length) return null;
                    const d = payload[0].payload;
                    return (
                      <div className="rounded-xl border border-white/15 bg-[#0b0e18]/95 p-3 text-xs shadow-2xl">
                        <div className="font-semibold text-white">{d.name}</div>
                        <div className="mt-1 space-y-0.5 font-mono text-[11px] text-zinc-300">
                          <div>Fare: <span className="text-emerald-300">{formatINR(d.cost)}</span></div>
                          <div>Time: <span className="text-sky-300">{formatMin(d.time)}</span></div>
                          <div>CO₂: <span className="text-teal-300">{formatCO2(d.rawCo2)}</span></div>
                          <div>Score: <span className="text-violet-300">{d.score}/100</span></div>
                        </div>
                      </div>
                    );
                  }}
                />
                <Scatter
                  data={scatterData}
                  onClick={(point) => {
                    if (point?.id) onSelectRoute(point.id);
                  }}
                  className="cursor-pointer"
                >
                  {scatterData.map((entry) => (
                    <Cell
                      key={entry.id}
                      fill={
                        entry.kind === 'hybrid'
                          ? '#10b981'
                          : entry.kind === 'personal'
                          ? '#22d3ee'
                          : '#f43f5e'
                      }
                      stroke={entry.isPareto ? '#fef08a' : 'rgba(255,255,255,0.2)'}
                      strokeWidth={entry.isPareto ? 2.5 : 1}
                      fillOpacity={0.85}
                    />
                  ))}
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 24-Hour Dynamic Fare & Surge Curve */}
        <div className="glass-panel rounded-3xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="font-display text-base font-bold text-white">
                24-Hour Surge vs. Hybrid Split Curve
              </h3>
              <p className="text-[11px] text-zinc-400">
                Peak cab spike at {maxSurgeHour?.label} ({formatINR(maxSurgeHour?.cabCost ?? 0)}) vs. stable Metro split.
              </p>
            </div>
            {weather.isRaining && (
              <SpellBadge variant="sky">
                <CloudRain className="h-3 w-3" />
                Rain Active
              </SpellBadge>
            )}
          </div>

          <div className="h-[310px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={hourly} margin={{ top: 16, right: 12, bottom: 8, left: 0 }}>
                <defs>
                  <linearGradient id="cabGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="hybridGrad" x1="0" y1="0" x2="0" y2="1">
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
                  x={hour === 12 ? '12p' : hour > 12 ? `${hour - 12}p` : `${hour}a`}
                  stroke="#a855f7"
                  strokeDasharray="4 4"
                  label={{ value: 'Now', fill: '#d8b4fe', fontSize: 10, position: 'top' }}
                />
                <Area
                  type="monotone"
                  dataKey="cabCost"
                  name="Uber Go Cab (₹)"
                  stroke="#f43f5e"
                  strokeWidth={2.2}
                  fill="url(#cabGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="autoCost"
                  name="Namma Yatri Auto (₹)"
                  stroke="#f59e0b"
                  strokeWidth={1.8}
                  fill="transparent"
                  strokeDasharray="4 3"
                />
                <Area
                  type="monotone"
                  dataKey="hybridCost"
                  name="Metro Split (₹)"
                  stroke="#10b981"
                  strokeWidth={2.4}
                  fill="url(#hybridGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Full Pareto Ranking Matrix Table */}
      <div className="glass-panel rounded-3xl overflow-hidden">
        <div className="border-b border-white/[0.08] px-5 py-4">
          <h3 className="font-display text-base font-bold text-white">Complete Multi-Objective Matrix</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-white/[0.03] text-[10px] uppercase tracking-wider text-zinc-400">
              <tr>
                <th className="px-5 py-3">Rank</th>
                <th className="px-4 py-3">Option</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3 text-right">Fare</th>
                <th className="px-4 py-3 text-right">Time</th>
                <th className="px-4 py-3 text-right">CO₂</th>
                <th className="px-4 py-3 text-right">Surge Risk</th>
                <th className="px-4 py-3 text-right">Pareto Score</th>
                <th className="px-5 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {options.map((opt, idx) => (
                <tr
                  key={opt.id}
                  onClick={() => onSelectRoute(opt.id)}
                  className="hover:bg-white/[0.04] transition cursor-pointer"
                >
                  <td className="px-5 py-3 font-mono text-zinc-400">#{idx + 1}</td>
                  <td className="px-4 py-3 font-semibold text-white">{opt.title}</td>
                  <td className="px-4 py-3">
                    <SpellBadge
                      variant={
                        opt.kind === 'hybrid'
                          ? 'emerald'
                          : opt.kind === 'personal'
                          ? 'sky'
                          : 'rose'
                      }
                    >
                      {opt.kind === 'hybrid'
                        ? 'Split-Mode'
                        : opt.kind === 'personal'
                        ? 'My Vehicle'
                        : 'Direct'}
                    </SpellBadge>
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-white">{formatINR(opt.totalCostINR)}</td>
                  <td className="px-4 py-3 text-right font-mono text-sky-300">{formatMin(opt.totalDurationMin)}</td>
                  <td className="px-4 py-3 text-right font-mono text-emerald-300">{formatCO2(opt.totalCo2Grams)}</td>
                  <td className="px-4 py-3 text-right font-mono text-zinc-300">{opt.surgeRiskPct}%</td>
                  <td className="px-4 py-3 text-right font-mono font-bold text-violet-300">{opt.paretoScore}</td>
                  <td className="px-5 py-3">
                    {opt.isParetoOptimal ? (
                      <SpellBadge variant="purple">Optimal</SpellBadge>
                    ) : (
                      <span className="text-[11px] text-zinc-500">Dominated</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
