import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Building2, Compass, MapPin, Search, X } from 'lucide-react';
import { FEATURED_CORRIDORS, PLACES, getPlaceById } from '@/data/bengaluruData';
import { cn } from '@/lib/utils';
import type { Place } from '@/types/commute';

/**
 * Planes UI (useplanes.com) inspired shared-element Segmented Tabs
 */
export interface TabItem<T extends string> {
  id: T;
  label: string;
  icon?: ReactNode;
  badge?: string;
}

export function SegmentedTabs<T extends string>({
  tabs,
  active,
  onChange,
  layoutId = 'planes-tab-pill',
  className,
}: {
  tabs: TabItem<T>[];
  active: T;
  onChange: (id: T) => void;
  layoutId?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'inline-flex items-center gap-1 rounded-2xl border border-white/10 bg-black/45 p-1 backdrop-blur-xl',
        className
      )}
    >
      {tabs.map((tab) => {
        const isActive = tab.id === active;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={cn(
              'relative flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap',
              isActive ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
            )}
          >
            {isActive && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-xl border border-white/15 bg-gradient-to-b from-white/[0.14] to-white/[0.06] shadow-[0_6px_18px_-6px_rgba(168,85,247,0.45)]"
              />
            )}
            <span className="relative z-10 flex items-center gap-1.5">
              {tab.icon}
              <span>{tab.label}</span>
              {tab.badge && (
                <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.2 text-[10px] font-semibold text-emerald-300">
                  {tab.badge}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * Planes UI inspired animated Command Palette (Ctrl+K)
 */
export function CommandPalette({
  open,
  onClose,
  onSelectCorridor,
  onSelectDest,
}: {
  open: boolean;
  onClose: () => void;
  onSelectCorridor: (originId: string, destId: string) => void;
  onSelectDest: (place: Place) => void;
}) {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  const filteredCorridors = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FEATURED_CORRIDORS.filter((c) => c.label.toLowerCase().includes(q));
  }, [query]);

  const filteredPlaces = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PLACES.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.area.toLowerCase().includes(q) ||
        (p.companies?.some((c) => c.toLowerCase().includes(q)) ?? false)
    ).slice(0, 8);
  }, [query]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 px-4 pt-[12vh] backdrop-blur-md"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: -12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={{ type: 'spring', stiffness: 460, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-white/15 bg-[#0c0f19]/95 shadow-[0_32px_90px_-12px_rgba(0,0,0,0.85)]"
          >
            <div className="flex items-center gap-3 border-b border-white/10 px-4 py-3.5">
              <Search className="h-4 w-4 text-violet-300" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search tech parks (Ecospace, ITPL, Manyata), companies, or corridors…"
                className="flex-1 bg-transparent text-sm text-white placeholder:text-zinc-500 focus:outline-none"
              />
              <button
                onClick={onClose}
                className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
                aria-label="Close search"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[380px] overflow-y-auto p-2">
              {filteredCorridors.length > 0 && (
                <div className="mb-2">
                  <div className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    Popular Bengaluru Corridors
                  </div>
                  {filteredCorridors.map((c) => {
                    const o = getPlaceById(c.originId);
                    const d = getPlaceById(c.destId);
                    return (
                      <button
                        key={c.label}
                        onClick={() => {
                          onSelectCorridor(c.originId, c.destId);
                          onClose();
                        }}
                        className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm text-zinc-200 transition hover:bg-violet-500/15 cursor-pointer"
                      >
                        <span className="flex items-center gap-2.5">
                          <Compass className="h-4 w-4 text-emerald-400" />
                          <span className="font-medium">{o.shortName}</span>
                          <ArrowRight className="h-3.5 w-3.5 text-zinc-500" />
                          <span className="font-medium text-violet-200">{d.shortName}</span>
                        </span>
                        <span className="text-[11px] text-zinc-500">{d.area}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div>
                <div className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  Tech Parks & Neighborhoods
                </div>
                {filteredPlaces.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => {
                      onSelectDest(p);
                      onClose();
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm text-zinc-200 transition hover:bg-white/[0.07] cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      {p.kind === 'techpark' ? (
                        <Building2 className="h-4 w-4 text-purple-400" />
                      ) : (
                        <MapPin className="h-4 w-4 text-sky-400" />
                      )}
                      <span>
                        <span className="font-medium">{p.name}</span>
                        {p.companies && (
                          <span className="block text-[11px] text-zinc-500">
                            {p.companies.join(' · ')}
                          </span>
                        )}
                      </span>
                    </span>
                    <span className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] uppercase text-zinc-400">
                      {p.kind === 'techpark' ? 'Set Drop' : p.area}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
