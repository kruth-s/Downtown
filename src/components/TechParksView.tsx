import { useMemo } from 'react';
import { ArrowRight, Building2, Leaf, TrendingDown, Users } from 'lucide-react';
import { SpellBadge, TiltCard } from '@/components/ui/SpellUI';
import { FEATURED_CORRIDORS, PLACES, getPlaceById } from '@/data/bengaluruData';
import { computeCommuteOptions } from '@/lib/routingEngine';
import { formatCO2, formatINR, formatMin } from '@/lib/utils';
import type { ParetoWeights, RateCard, WeatherState } from '@/types/commute';

interface TechParksViewProps {
  weather: WeatherState;
  hour: number;
  rateCard: RateCard;
  weights: ParetoWeights;
  onSelectCorridor: (originId: string, destId: string) => void;
}

export function TechParksView({
  weather,
  hour,
  rateCard,
  weights,
  onSelectCorridor,
}: TechParksViewProps) {
  const techParks = PLACES.filter((p) => p.kind === 'techpark');

  const corridorBenchmarks = useMemo(() => {
    return FEATURED_CORRIDORS.map((c) => {
      const origin = getPlaceById(c.originId);
      const dest = getPlaceById(c.destId);
      const opts = computeCommuteOptions({ origin, destination: dest, weather, hour, rateCard, weights });
      const cab = opts.find((o) => o.id === 'opt-uber-go');
      const hybrid = opts
        .filter((o) => o.kind === 'hybrid')
        .sort((a, b) => a.totalCostINR - b.totalCostINR)[0];
      const savings = cab && hybrid ? Math.max(0, cab.totalCostINR - hybrid.totalCostINR) : 0;
      const monthlySavings = savings * 44; // 22 office days × 2 trips
      const co2Saved = cab && hybrid ? Math.max(0, cab.totalCo2Grams - hybrid.totalCo2Grams) : 0;
      return {
        ...c,
        origin,
        dest,
        cab,
        hybrid,
        savings,
        monthlySavings,
        co2Saved,
      };
    }).sort((a, b) => b.savings - a.savings);
  }, [weather, hour, rateCard, weights]);

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <SpellBadge variant="emerald" className="mb-2">
              Bengaluru IT Corridor Intelligence
            </SpellBadge>
            <h2 className="font-display text-2xl font-bold text-white">
              Tech Park Hybrid Savings Leaderboard
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 mt-1">
              Click any corridor or campus card to load the live multimodal route on the MapLibre canvas.
            </p>
          </div>
          <div className="text-right font-mono text-xs text-zinc-400">
            <div>Evaluated at {hour}:00 IST</div>
            <div className="text-emerald-400">22 workdays × 2 trips / mo</div>
          </div>
        </div>
      </div>

      {/* Corridor ranking cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {corridorBenchmarks.map((item, i) => (
          <TiltCard
            key={item.label}
            className="glass-card rounded-2xl border border-white/10 p-4 hover:border-emerald-400/40 transition cursor-pointer"
          >
            <button
              type="button"
              onClick={() => onSelectCorridor(item.originId, item.destId)}
              className="w-full text-left cursor-pointer"
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono text-[10px] font-bold text-zinc-500">#{i + 1}</span>
                <SpellBadge variant="emerald">
                  <TrendingDown className="h-3 w-3" />
                  Save {formatINR(item.savings)}
                </SpellBadge>
              </div>
              <div className="font-display text-sm font-bold text-white flex items-center gap-1.5 flex-wrap">
                <span>{item.origin.shortName}</span>
                <ArrowRight className="h-3.5 w-3.5 text-zinc-500" />
                <span className="text-violet-200">{item.dest.shortName}</span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-black/35 p-2.5 text-[11px] font-mono">
                <div>
                  <div className="text-[9px] text-zinc-500 uppercase">Direct Cab</div>
                  <div className="text-rose-300 font-semibold">{formatINR(item.cab?.totalCostINR ?? 0)}</div>
                  <div className="text-[10px] text-zinc-500">{formatMin(item.cab?.totalDurationMin ?? 0)}</div>
                </div>
                <div>
                  <div className="text-[9px] text-zinc-500 uppercase">Metro Split</div>
                  <div className="text-emerald-300 font-semibold">{formatINR(item.hybrid?.totalCostINR ?? 0)}</div>
                  <div className="text-[10px] text-zinc-500">{formatMin(item.hybrid?.totalDurationMin ?? 0)}</div>
                </div>
              </div>
              <div className="mt-2.5 flex items-center justify-between text-[10px] text-zinc-400">
                <span className="flex items-center gap-1 text-teal-300">
                  <Leaf className="h-3 w-3" />
                  -{formatCO2(item.co2Saved)}
                </span>
                <span className="font-mono text-zinc-300">{formatINR(item.monthlySavings)}/mo</span>
              </div>
            </button>
          </TiltCard>
        ))}
      </div>

      {/* Campus Directory */}
      <div className="glass-panel rounded-3xl p-5 sm:p-6">
        <h3 className="font-display text-lg font-bold text-white mb-4 flex items-center gap-2">
          <Building2 className="h-5 w-5 text-purple-400" />
          Major Bengaluru Tech Parks Covered
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {techParks.map((tp) => (
            <div
              key={tp.id}
              onClick={() => onSelectCorridor('nb-koramangala', tp.id)}
              className="group rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 transition hover:border-violet-400/40 hover:bg-violet-500/[0.07] cursor-pointer"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="font-display text-sm font-semibold text-white group-hover:text-violet-200 transition">
                  {tp.shortName}
                </div>
                <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[9px] text-zinc-400">
                  {tp.area}
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 mt-1">{tp.tagline}</p>
              {tp.companies && (
                <div className="mt-3 flex flex-wrap gap-1">
                  {tp.companies.map((co) => (
                    <span
                      key={co}
                      className="rounded-md border border-white/[0.08] bg-black/30 px-1.5 py-0.5 text-[10px] text-zinc-300"
                    >
                      {co}
                    </span>
                  ))}
                </div>
              )}
              {tp.avgDailyCommuters && (
                <div className="mt-3 flex items-center gap-1.5 text-[10px] font-mono text-zinc-500">
                  <Users className="h-3 w-3 text-emerald-400" />
                  <span>{tp.avgDailyCommuters} daily commuters</span>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
