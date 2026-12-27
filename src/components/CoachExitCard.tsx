import { motion } from 'framer-motion';
import { ArrowUpRight, Footprints, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { CoachExitHint } from '@/types/commute';

interface CoachExitCardProps {
  hint: CoachExitHint;
  lineColor?: string;
  compact?: boolean;
  className?: string;
}

const COACHES = [1, 2, 3, 4, 5, 6];

export function CoachExitCard({
  hint,
  lineColor = '#a855f7',
  compact = false,
  className,
}: CoachExitCardProps) {
  return (
    <div
      className={cn(
        'rounded-xl border bg-black/40 p-3 text-left',
        className
      )}
      style={{ borderColor: `${lineColor}38` }}
    >
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className="inline-flex h-5 items-center gap-1 rounded-md px-1.5 text-[10px] font-bold uppercase tracking-wide"
            style={{ backgroundColor: `${lineColor}24`, color: lineColor }}
          >
            <Sparkles className="h-2.5 w-2.5" />
            Board {hint.position}
          </span>
          <span className="truncate text-[11px] font-semibold text-zinc-100">
            {hint.stationName}
          </span>
        </div>

        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300 shrink-0">
          <Footprints className="h-2.5 w-2.5" />
          Saves ~{hint.timeSavedMin} min
        </span>
      </div>

      {/* 6-Coach Train Schematic */}
      <div className="flex items-center gap-1.5 my-2">
        <span className="text-[9px] font-mono uppercase tracking-wider text-zinc-500 shrink-0">
          Front
        </span>
        <div className="grid grid-cols-6 gap-1 flex-1">
          {COACHES.map((num, idx) => {
            const active = hint.coaches.includes(num);
            const isFirst = idx === 0;
            const isLast = idx === 5;
            return (
              <motion.div
                key={num}
                initial={{ opacity: 0.5, scale: 0.94 }}
                animate={{
                  opacity: 1,
                  scale: active ? 1.03 : 1,
                }}
                transition={{ delay: idx * 0.03, duration: 0.2 }}
                className={cn(
                  'relative flex h-7 items-center justify-center border font-mono text-[10px] font-bold transition-all',
                  isFirst ? 'rounded-l-lg rounded-r-sm' : isLast ? 'rounded-r-lg rounded-l-sm' : 'rounded-sm',
                  active
                    ? 'text-white shadow-lg'
                    : 'border-white/10 bg-white/[0.04] text-zinc-500'
                )}
                style={
                  active
                    ? {
                        backgroundColor: `${lineColor}38`,
                        borderColor: lineColor,
                        boxShadow: `0 0 12px ${lineColor}55`,
                      }
                    : undefined
                }
              >
                C{num}
                {active && (
                  <span
                    className="absolute -top-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full"
                    style={{ backgroundColor: lineColor }}
                  />
                )}
              </motion.div>
            );
          })}
        </div>
        <span className="text-[9px] font-mono uppercase tracking-wider text-zinc-500 shrink-0">
          Rear
        </span>
      </div>

      {/* Exit Gate details */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
        <div className="flex items-center gap-1.5 font-medium text-zinc-200 min-w-0">
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0" style={{ color: lineColor }} />
          <span className="truncate">{hint.gateLabel}</span>
        </div>
        <span className="rounded-md border border-white/10 bg-white/[0.05] px-1.5 py-0.5 text-[9px] font-medium text-zinc-300 shrink-0">
          {hint.facility}
        </span>
      </div>

      {!compact && (
        <div className="mt-1.5 space-y-1 text-[10px] text-zinc-400">
          <div className="text-zinc-300">{hint.landmark}</div>
          <div className="italic text-zinc-500">{hint.tip}</div>
        </div>
      )}
    </div>
  );
}
