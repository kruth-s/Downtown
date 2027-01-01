import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  ChevronUp,
  ExternalLink,
  Flag,
  Navigation,
  Pause,
  Play,
  X,
} from 'lucide-react';
import type { LiveTripState } from '@/hooks/useLiveTrip';
import { cn, formatINR } from '@/lib/utils';
import type { RouteLeg } from '@/types/commute';

interface LiveTripBarProps {
  trip: LiveTripState | null;
  telemetry: {
    totalDurationSec: number;
    remainingSec: number;
    progressPct: number;
    etaClock: string;
    activeLeg: RouteLeg;
    remainingLegsMin: number;
  } | null;
  onTogglePause: () => void;
  onCompleteLeg: () => void;
  onJumpToLeg: (index: number) => void;
  onEndTrip: () => void;
}

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function LiveTripBar({
  trip,
  telemetry,
  onTogglePause,
  onCompleteLeg,
  onJumpToLeg,
  onEndTrip,
}: LiveTripBarProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <AnimatePresence>
      {trip && telemetry && (
        <motion.div
          initial={{ opacity: 0, y: 80 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 80 }}
          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-3xl sm:inset-x-6 sm:bottom-4"
        >
          <div className="overflow-hidden rounded-2xl border border-emerald-400/35 bg-[#090d16]/95 shadow-[0_24px_70px_-10px_rgba(0,0,0,0.85)] backdrop-blur-2xl">
            {/* Live Progress Bar */}
            <div className="h-1 w-full bg-white/10">
              <div
                className={cn(
                  'h-full transition-all duration-700',
                  trip.isFinished
                    ? 'bg-emerald-400'
                    : 'bg-gradient-to-r from-emerald-400 via-sky-400 to-violet-400'
                )}
                style={{ width: `${trip.isFinished ? 100 : telemetry.progressPct}%` }}
              />
            </div>

            {/* Expandable Step-by-Step Sheet */}
            <AnimatePresence>
              {expanded && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="overflow-hidden border-b border-white/[0.08]"
                >
                  <div className="max-h-[240px] space-y-1.5 overflow-y-auto p-3.5">
                    <div className="mb-1 flex items-center justify-between text-[11px] text-zinc-400">
                      <span className="font-semibold text-white">{trip.option.title}</span>
                      <span className="font-mono">
                        Total {formatINR(trip.option.totalCostINR)} · Elapsed{' '}
                        {formatTimer(trip.elapsedSec)}
                      </span>
                    </div>
                    {trip.option.legs.map((leg, idx) => {
                      const done = trip.completedLegIds.includes(leg.id);
                      const active = idx === trip.currentLegIndex && !trip.isFinished;
                      return (
                        <button
                          key={leg.id}
                          type="button"
                          onClick={() => onJumpToLeg(idx)}
                          className={cn(
                            'flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs transition cursor-pointer',
                            active
                              ? 'border-emerald-400/40 bg-emerald-500/15 text-white'
                              : done
                              ? 'border-white/[0.06] bg-white/[0.02] text-zinc-500 line-through'
                              : 'border-white/[0.06] bg-white/[0.03] text-zinc-300 hover:bg-white/[0.07]'
                          )}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="h-2 w-2 shrink-0 rounded-full"
                              style={{ backgroundColor: done ? '#10b981' : leg.lineColor }}
                            />
                            <span className="truncate font-medium">
                              {idx + 1}. {leg.providerLabel}: {leg.fromName} → {leg.toName}
                            </span>
                          </div>
                          <span className="shrink-0 font-mono text-[11px]">
                            {leg.durationMin}m
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Compact Live Dock */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 sm:px-4">
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="flex min-w-0 flex-1 items-center gap-2.5 text-left cursor-pointer"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-400/35 bg-emerald-500/20 text-emerald-300">
                  {trip.isFinished ? (
                    <Flag className="h-4 w-4" />
                  ) : (
                    <Navigation className="h-4 w-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                    <span className="truncate">
                      {trip.isFinished
                        ? 'Trip Completed'
                        : `Leg ${trip.currentLegIndex + 1}/${trip.option.legs.length}: ${telemetry.activeLeg.providerLabel}`}
                    </span>
                    <ChevronUp
                      className={cn(
                        'h-3.5 w-3.5 shrink-0 text-zinc-400 transition-transform',
                        expanded && 'rotate-180'
                      )}
                    />
                  </div>
                  <div className="flex items-center gap-2 font-mono text-[10px] text-zinc-400">
                    {trip.isFinished ? (
                      <span className="text-emerald-300">
                        Finished in {formatTimer(trip.elapsedSec)}
                      </span>
                    ) : (
                      <>
                        <span className="text-emerald-300 font-semibold">
                          ETA {telemetry.etaClock}
                        </span>
                        <span>·</span>
                        <span>{formatTimer(telemetry.remainingSec)} left</span>
                        <span className="hidden sm:inline">·</span>
                        <span className="hidden sm:inline truncate">
                          → {telemetry.activeLeg.toName}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </button>

              <div className="flex items-center gap-1.5 shrink-0">
                {!trip.isFinished && (
                  <>
                    <a
                      href={telemetry.activeLeg.webFallbackUrl}
                      target="_blank"
                      rel="noreferrer"
                      title="Open active leg in provider app"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-white/[0.06] text-zinc-200 hover:bg-white/[0.12]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={onTogglePause}
                      aria-label={trip.isPaused ? 'Resume trip' : 'Pause trip'}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 bg-white/[0.06] text-zinc-200 hover:bg-white/[0.12] cursor-pointer"
                    >
                      {trip.isPaused ? (
                        <Play className="h-3.5 w-3.5 text-emerald-300" />
                      ) : (
                        <Pause className="h-3.5 w-3.5 text-amber-300" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={onCompleteLeg}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/20 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-100 hover:bg-emerald-500/30 cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>
                        {trip.currentLegIndex === trip.option.legs.length - 1
                          ? 'Finish'
                          : 'Next Leg'}
                      </span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setExpanded(false);
                    onEndTrip();
                  }}
                  aria-label="Close live trip"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-zinc-400 hover:bg-rose-500/20 hover:text-rose-200 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
