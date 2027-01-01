import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Bike,
  Bus,
  Car,
  ChevronDown,
  Clock,
  ExternalLink,
  Footprints,
  Leaf,
  Navigation,
  ShieldCheck,
  Sparkles,
  TrainFront,
  Zap,
} from 'lucide-react';
import { CoachExitCard } from '@/components/CoachExitCard';
import { SpellBadge, TiltCard } from '@/components/ui/SpellUI';
import { cn, formatCO2, formatINR, formatMin } from '@/lib/utils';
import type { CommuteOption, ModeType, RouteTag } from '@/types/commute';

function ModeIcon({ mode, className = 'h-3.5 w-3.5' }: { mode: ModeType; className?: string }) {
  switch (mode) {
    case 'metro':
      return <TrainFront className={className} />;
    case 'bike':
      return <Bike className={className} />;
    case 'feeder':
      return <Bus className={className} />;
    case 'walk':
      return <Footprints className={className} />;
    case 'auto':
      return <Zap className={className} />;
    default:
      return <Car className={className} />;
  }
}

function tagVariant(tag: RouteTag): 'purple' | 'emerald' | 'amber' | 'rose' | 'sky' | 'neutral' {
  switch (tag) {
    case 'Best Hybrid':
      return 'emerald';
    case 'Pareto Optimal':
      return 'purple';
    case 'Cheapest':
      return 'emerald';
    case 'Fastest':
      return 'sky';
    case 'Greenest':
      return 'emerald';
    case 'Surge-Proof':
      return 'purple';
    case 'ONDC Direct':
      return 'amber';
    case 'Own Vehicle':
      return 'sky';
    default:
      return 'neutral';
  }
}

interface RouteCardProps {
  option: CommuteOption;
  selected: boolean;
  rank: number;
  onSelect: () => void;
  onBook: () => void;
  onStartTrip?: () => void;
}

export function RouteCard({ option, selected, rank, onSelect, onBook, onStartTrip }: RouteCardProps) {
  const [expanded, setExpanded] = useState(false);

  const isHybrid = option.kind === 'hybrid';
  const isPersonal = option.kind === 'personal';
  const savings = option.savingsVsDirectCabINR ?? 0;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 360, damping: 32 }}
    >
      <TiltCard
        maxTilt={2.8}
        className={cn(
          'rounded-2xl border transition-all duration-200 cursor-pointer',
          selected
            ? 'border-violet-400/55 bg-gradient-to-br from-[#16192a]/95 via-[#101320]/95 to-[#0c111b]/95 shadow-[0_14px_40px_-14px_rgba(168,85,247,0.45)]'
            : 'border-white/[0.08] bg-[#0d1019]/80 hover:border-white/20 hover:bg-[#111524]/85'
        )}
      >
        <div onClick={onSelect} className="p-4">
          {/* Top row: Rank + Title + Price */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                <span
                  className={cn(
                    'inline-flex h-5 w-5 items-center justify-center rounded-md text-[10px] font-bold font-mono',
                    rank === 1
                      ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/35'
                      : 'bg-white/[0.06] text-zinc-400 border border-white/10'
                  )}
                >
                  #{rank}
                </span>
                <span className="font-display text-sm font-semibold text-white truncate">
                  {option.title}
                </span>
                {option.tags.slice(0, 2).map((tag) => (
                  <SpellBadge key={tag} variant={tagVariant(tag)}>
                    {tag === 'Best Hybrid' && <Sparkles className="h-2.5 w-2.5" />}
                    {tag}
                  </SpellBadge>
                ))}
              </div>
              <p className="text-[11px] text-zinc-400 truncate">{option.subtitle}</p>
            </div>

            <div className="text-right shrink-0">
              <div className="font-mono text-xl font-bold tracking-tight text-white">
                {formatINR(option.totalCostINR)}
              </div>
              {savings > 15 ? (
                <div className="text-[10px] font-semibold text-emerald-400">
                  Save {formatINR(savings)} vs cab
                </div>
              ) : option.avgSurgeMultiplier > 1.08 ? (
                <div className="text-[10px] font-medium text-rose-400">
                  {option.avgSurgeMultiplier.toFixed(2)}× surge
                </div>
              ) : (
                <div className="text-[10px] font-medium text-zinc-500">Zero surge</div>
              )}
            </div>
          </div>

          {/* Leg flow pills */}
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {option.legs.map((leg, i) => (
              <div key={leg.id} className="flex items-center gap-1.5">
                <span
                  className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-medium text-zinc-100"
                  style={{
                    borderColor: `${leg.lineColor}45`,
                    backgroundColor: `${leg.lineColor}14`,
                  }}
                >
                  <span style={{ color: leg.lineColor }}>
                    <ModeIcon mode={leg.mode} className="h-3 w-3" />
                  </span>
                  <span>
                    {leg.mode === 'metro'
                      ? `${leg.metroLine?.toUpperCase()}`
                      : leg.mode === 'walk'
                      ? 'Walk'
                      : leg.providerLabel.split(' ')[0]}
                  </span>
                  <span className="font-mono text-zinc-400">
                    {leg.costINR > 0 ? formatINR(leg.costINR) : `${leg.durationMin}m`}
                  </span>
                </span>
                {i < option.legs.length - 1 && (
                  <ArrowRight className="h-3 w-3 text-zinc-600" />
                )}
              </div>
            ))}
          </div>

          {/* Key metrics strip */}
          <div className="mt-3 grid grid-cols-4 gap-2 rounded-xl border border-white/[0.06] bg-black/30 px-2.5 py-2 text-[11px]">
            <div className="flex items-center gap-1 text-zinc-200">
              <Clock className="h-3 w-3 text-sky-400 shrink-0" />
              <span className="font-mono font-medium">{formatMin(option.totalDurationMin)}</span>
            </div>
            <div className="flex items-center gap-1 text-zinc-200">
              <Leaf className="h-3 w-3 text-emerald-400 shrink-0" />
              <span className="font-mono">{formatCO2(option.totalCo2Grams)}</span>
            </div>
            <div className="flex items-center gap-1 text-zinc-200">
              <ShieldCheck
                className={cn(
                  'h-3 w-3 shrink-0',
                  option.surgeRiskPct <= 25
                    ? 'text-emerald-400'
                    : option.surgeRiskPct <= 55
                    ? 'text-amber-400'
                    : 'text-rose-400'
                )}
              />
              <span className="font-mono">{option.surgeRiskPct}% risk</span>
            </div>
            <div className="text-right">
              <span className="font-mono text-[10px] font-semibold text-violet-300">
                Pareto {option.paretoScore}
              </span>
            </div>
          </div>

          {/* Actions footer */}
          <div className="mt-3 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setExpanded((v) => !v);
              }}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 hover:text-zinc-200 cursor-pointer"
            >
              <span>{expanded ? 'Hide legs' : 'Leg breakdown'}</span>
              <ChevronDown
                className={cn('h-3.5 w-3.5 transition-transform', expanded && 'rotate-180')}
              />
            </button>

            <div className="flex items-center gap-2">
              <span className="hidden sm:inline text-[10px] text-zinc-500">
                {option.apiBadge}
              </span>
              {onStartTrip && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onStartTrip();
                  }}
                  title="Start live step-by-step trip tracker"
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2 py-1.5 text-[11px] font-bold text-emerald-200 transition hover:bg-emerald-500/25 cursor-pointer"
                >
                  <Navigation className="h-3 w-3" />
                  <span>GO</span>
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onBook();
                }}
                className={cn(
                  'inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition cursor-pointer',
                  isHybrid
                    ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/35 hover:bg-emerald-500/30'
                    : isPersonal
                    ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/35 hover:bg-cyan-500/30'
                    : 'bg-violet-500/20 text-violet-200 border border-violet-400/35 hover:bg-violet-500/30'
                )}
              >
                <span>{isPersonal ? 'Navigate' : 'Handoff'}</span>
                <ExternalLink className="h-3 w-3" />
              </button>
            </div>
          </div>

          {/* Expandable legs */}
          <AnimatePresence>
            {expanded && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.22 }}
                className="overflow-hidden"
              >
                <div className="mt-3 space-y-2 border-t border-white/[0.08] pt-3">
                  {option.legs.map((leg, i) => (
                    <div key={leg.id} className="space-y-1.5">
                      <div
                        className="flex items-center justify-between gap-2 rounded-xl bg-white/[0.03] px-3 py-2 text-[11px]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border"
                            style={{
                              borderColor: `${leg.lineColor}50`,
                              backgroundColor: `${leg.lineColor}18`,
                              color: leg.lineColor,
                            }}
                          >
                            <ModeIcon mode={leg.mode} className="h-3.5 w-3.5" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-medium text-zinc-100 truncate">
                              {i + 1}. {leg.providerLabel}
                            </div>
                            <div className="text-[10px] text-zinc-400 truncate">
                              {leg.fromName} → {leg.toName} · {leg.distanceKm.toFixed(1)} km
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0 font-mono">
                          <div className="font-semibold text-zinc-100">{formatINR(leg.costINR)}</div>
                          <div className="text-[10px] text-zinc-500">{leg.durationMin}m</div>
                        </div>
                      </div>
                      {leg.apiSource === 'personal' && leg.notes && (
                        <div className="rounded-lg border border-cyan-400/15 bg-cyan-500/[0.06] px-2.5 py-1.5 text-[10px] text-cyan-100/90">
                          {leg.notes}
                        </div>
                      )}
                      {leg.coachHint && (
                        <CoachExitCard hint={leg.coachHint} lineColor={leg.lineColor} compact />
                      )}
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </TiltCard>
    </motion.div>
  );
}
