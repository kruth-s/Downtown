import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, ChevronRight, Info, WifiOff, X } from 'lucide-react';
import type { LiveServiceAlert } from '@/lib/liveAlerts';
import { cn } from '@/lib/utils';

interface ServiceAlertsBannerProps {
  alerts: LiveServiceAlert[];
  onAction: (tab: NonNullable<LiveServiceAlert['actionTab']>) => void;
}

export function ServiceAlertsBanner({ alerts, onAction }: ServiceAlertsBannerProps) {
  const [dismissed, setDismissed] = useState<Set<string>>(() => new Set());
  const visible = alerts.filter((a) => !dismissed.has(a.id));

  if (visible.length === 0) return null;

  return (
    <div className="space-y-2">
      <AnimatePresence initial={false}>
        {visible.map((alert) => {
          const Icon =
            alert.id === 'offline-mode'
              ? WifiOff
              : alert.severity === 'info'
              ? Info
              : AlertTriangle;

          return (
            <motion.div
              key={alert.id}
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.18 }}
              className="overflow-hidden"
            >
              <div
                className={cn(
                  'flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 text-xs',
                  alert.severity === 'critical'
                    ? 'border-rose-400/35 bg-rose-500/[0.11] text-rose-100'
                    : alert.severity === 'warn'
                    ? 'border-amber-400/30 bg-amber-500/[0.09] text-amber-100'
                    : 'border-sky-400/25 bg-sky-500/[0.08] text-sky-100'
                )}
              >
                <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
                  <Icon
                    className={cn(
                      'mt-0.5 sm:mt-0 h-4 w-4 shrink-0',
                      alert.severity === 'critical'
                        ? 'text-rose-300'
                        : alert.severity === 'warn'
                        ? 'text-amber-300'
                        : 'text-sky-300'
                    )}
                  />
                  <div className="min-w-0">
                    <span className="font-semibold">{alert.title}</span>
                    <span className="hidden sm:inline text-zinc-400"> · </span>
                    <span className="block sm:inline text-[11px] opacity-85">{alert.detail}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                  {alert.actionLabel && alert.actionTab && (
                    <button
                      type="button"
                      onClick={() => onAction(alert.actionTab!)}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-black/30 px-2.5 py-1 text-[11px] font-medium text-white transition hover:bg-black/50 cursor-pointer"
                    >
                      <span>{alert.actionLabel}</span>
                      <ChevronRight className="h-3 w-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setDismissed((prev) => {
                        const next = new Set(prev);
                        next.add(alert.id);
                        return next;
                      })
                    }
                    aria-label="Dismiss alert"
                    className="rounded-lg p-1 opacity-70 hover:bg-white/10 hover:opacity-100 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
