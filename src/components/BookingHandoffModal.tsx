import { AnimatePresence, motion } from 'framer-motion';
import {
  Bike,
  Bus,
  Car,
  CheckCircle2,
  ExternalLink,
  Footprints,
  QrCode,
  TrainFront,
  X,
  Zap,
} from 'lucide-react';
import { CoachExitCard } from '@/components/CoachExitCard';
import { CopyButton, SpellBadge } from '@/components/ui/SpellUI';
import { formatCO2, formatINR, formatMin } from '@/lib/utils';
import type { CommuteOption, ModeType } from '@/types/commute';

function LegIcon({ mode }: { mode: ModeType }) {
  const cls = 'h-4 w-4';
  if (mode === 'metro') return <TrainFront className={cls} />;
  if (mode === 'bike') return <Bike className={cls} />;
  if (mode === 'feeder') return <Bus className={cls} />;
  if (mode === 'walk') return <Footprints className={cls} />;
  if (mode === 'auto') return <Zap className={cls} />;
  return <Car className={cls} />;
}

export function BookingHandoffModal({
  option,
  onClose,
}: {
  option: CommuteOption | null;
  onClose: () => void;
}) {
  return (
    <AnimatePresence>
      {option && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-3xl border border-white/15 bg-[#0b0e18] shadow-[0_32px_90px_-15px_rgba(0,0,0,0.85)]"
          >
            {/* Header */}
            <div className="flex items-start justify-between border-b border-white/10 bg-gradient-to-r from-violet-500/12 via-emerald-500/10 to-transparent p-5">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <SpellBadge
                    variant={
                      option.kind === 'hybrid'
                        ? 'emerald'
                        : option.kind === 'personal'
                        ? 'sky'
                        : 'purple'
                    }
                  >
                    {option.kind === 'personal'
                      ? 'Personal Vehicle · Google Maps'
                      : 'Zero-Payment Deep-Link Handoff'}
                  </SpellBadge>
                </div>
                <h3 className="font-display text-lg font-bold text-white">{option.title}</h3>
                <p className="text-xs text-zinc-400 mt-0.5">{option.subtitle}</p>
              </div>
              <button
                onClick={onClose}
                className="rounded-xl p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Summary Metrics */}
            <div className="grid grid-cols-3 gap-3 border-b border-white/[0.07] bg-black/25 px-5 py-3.5 text-center">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-zinc-500">Total Fare</div>
                <div className="font-mono text-lg font-bold text-white">{formatINR(option.totalCostINR)}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-zinc-500">Door-to-Door</div>
                <div className="font-mono text-lg font-bold text-sky-300">{formatMin(option.totalDurationMin)}</div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-zinc-500">Carbon</div>
                <div className="font-mono text-lg font-bold text-emerald-300">{formatCO2(option.totalCo2Grams)}</div>
              </div>
            </div>

            {/* Legs Deep Links */}
            <div className="max-h-[380px] overflow-y-auto p-5 space-y-3">
              {option.legs.map((leg, idx) => (
                <div
                  key={leg.id}
                  className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="flex h-8 w-8 items-center justify-center rounded-xl border"
                        style={{
                          borderColor: `${leg.lineColor}55`,
                          backgroundColor: `${leg.lineColor}1a`,
                          color: leg.lineColor,
                        }}
                      >
                        <LegIcon mode={leg.mode} />
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-white">
                          Step {idx + 1}: {leg.providerLabel}
                        </div>
                        <div className="text-[11px] text-zinc-400">
                          {leg.fromName} → {leg.toName} · {leg.distanceKm.toFixed(1)} km · {leg.durationMin}m
                        </div>
                      </div>
                    </div>
                    <div className="font-mono text-sm font-bold text-white">
                      {leg.costINR > 0 ? formatINR(leg.costINR) : 'Free'}
                    </div>
                  </div>

                  {/* Personal vehicle fuel + parking breakdown */}
                  {leg.apiSource === 'personal' && leg.notes && (
                    <div className="rounded-xl border border-cyan-400/20 bg-cyan-500/[0.08] px-3 py-2 text-[11px] text-cyan-100">
                      {leg.notes}
                    </div>
                  )}

                  {/* Metro Coach & Exit-Gate Optimizer Card */}
                  {leg.coachHint && (
                    <CoachExitCard hint={leg.coachHint} lineColor={leg.lineColor} />
                  )}

                  {/* Deep Link URI preview */}
                  <div className="rounded-xl border border-white/[0.06] bg-black/45 px-2.5 py-2 font-mono text-[10px] text-zinc-400 break-all">
                    {leg.deepLink}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CopyButton text={leg.deepLink} label={leg.apiSource === 'personal' ? 'Copy Link' : 'Copy URI'} />
                    <a
                      href={leg.webFallbackUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.08] px-3 py-1.5 text-xs font-medium text-white hover:bg-white/[0.14] transition"
                    >
                      {leg.mode === 'metro' ? (
                        <QrCode className="h-3.5 w-3.5 text-purple-300" />
                      ) : (
                        <ExternalLink className="h-3.5 w-3.5 text-emerald-300" />
                      )}
                      <span>
                        {leg.mode === 'metro'
                          ? 'Open BMRCL Planner'
                          : leg.mode === 'walk'
                          ? 'Open Walking Route'
                          : leg.apiSource === 'personal'
                          ? 'Open Google Maps'
                          : `Open ${leg.providerLabel.split(' ')[0]}`}
                      </span>
                    </a>
                  </div>
                </div>
              ))}

              <div className="flex items-start gap-2 rounded-xl border border-emerald-400/20 bg-emerald-500/10 p-3 text-[11px] text-emerald-100/90">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>
                  On mobile, tapping the URI scheme (<code className="font-mono">uber://</code>,{' '}
                  <code className="font-mono">olacabs://</code>,{' '}
                  <code className="font-mono">nammayatri://</code>,{' '}
                  <code className="font-mono">rapido://</code>) launches the native app with pickup
                  & drop coordinates pre-filled — no scraping or payment gateway required.
                </span>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
