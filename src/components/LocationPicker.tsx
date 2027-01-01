import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Compass,
  Loader2,
  MapPin,
  MapPinPlus,
  Search,
  X,
} from 'lucide-react';
import { searchBengaluruPlaces } from '@/lib/geocodingService';
import { cn } from '@/lib/utils';
import type { Place } from '@/types/commute';

interface LocationPickerProps {
  label: string;
  accent: 'emerald' | 'purple';
  selectedPlace: Place;
  presets: Place[];
  groupOrder: 'neighborhood-first' | 'techpark-first';
  isPinActive?: boolean;
  onSelect: (place: Place) => void;
  onRequestPin: () => void;
}

export function LocationPicker({
  label,
  accent,
  selectedPlace,
  presets,
  groupOrder,
  isPinActive = false,
  onSelect,
  onRequestPin,
}: LocationPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [remoteResults, setRemoteResults] = useState<Place[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchedOnce, setSearchedOnce] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Debounced OpenStreetMap Nominatim search scoped to Bengaluru
  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 3) {
      setRemoteResults([]);
      setSearching(false);
      setSearchedOnce(false);
      return;
    }

    const controller = new AbortController();
    setSearching(true);
    const timer = window.setTimeout(async () => {
      const results = await searchBengaluruPlaces(trimmed, controller.signal);
      if (!controller.signal.aborted) {
        setRemoteResults(results);
        setSearching(false);
        setSearchedOnce(true);
      }
    }, 340);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  const filteredPresets = useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = (p: Place) =>
      !q ||
      p.shortName.toLowerCase().includes(q) ||
      p.name.toLowerCase().includes(q) ||
      p.area.toLowerCase().includes(q);
    return presets.filter(match);
  }, [presets, query]);

  const neighborhoods = filteredPresets.filter((p) => p.kind !== 'techpark');
  const techParks = filteredPresets.filter((p) => p.kind === 'techpark');

  const orderedGroups =
    groupOrder === 'techpark-first'
      ? [
          { title: 'Tech Parks', items: techParks },
          { title: 'Neighborhoods & Hubs', items: neighborhoods },
        ]
      : [
          { title: 'Neighborhoods & Hubs', items: neighborhoods },
          { title: 'Tech Parks', items: techParks },
        ];

  const handleChoose = (place: Place) => {
    onSelect(place);
    setQuery('');
    setOpen(false);
  };

  const accentText = accent === 'emerald' ? 'text-emerald-300' : 'text-purple-300';
  const accentFocus =
    accent === 'emerald' ? 'border-emerald-400/60' : 'border-purple-400/60';
  const accentBadge =
    accent === 'emerald'
      ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
      : 'border-purple-400/35 bg-purple-500/15 text-purple-200';

  return (
    <div ref={containerRef} className="relative">
      <label
        className={cn(
          'mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider',
          accentText
        )}
      >
        {accent === 'emerald' ? (
          <MapPin className="h-3 w-3" />
        ) : (
          <Building2 className="h-3 w-3" />
        )}
        <span>{label}</span>
        {selectedPlace.isCustom && (
          <span className={cn('ml-auto rounded-full border px-1.5 py-0 text-[9px] font-semibold normal-case', accentBadge)}>
            Pinned
          </span>
        )}
      </label>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            setOpen((v) => !v);
            window.setTimeout(() => inputRef.current?.focus(), 40);
          }}
          className={cn(
            'flex w-full items-center justify-between gap-2 rounded-xl border bg-[#0a0d16]/90 px-3 py-2.5 text-left text-sm font-medium text-white transition cursor-pointer min-w-0',
            open ? accentFocus : 'border-white/12 hover:border-white/25'
          )}
        >
          <div className="min-w-0 flex-1 truncate">
            <span>{selectedPlace.shortName}</span>
            <span className="ml-1.5 text-xs font-normal text-zinc-400">
              — {selectedPlace.area}
            </span>
          </div>
          <Search className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
        </button>

        <button
          type="button"
          onClick={() => {
            setOpen(false);
            onRequestPin();
          }}
          title={`Drop ${accent === 'emerald' ? 'pickup' : 'drop'} pin on map`}
          className={cn(
            'flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border transition cursor-pointer',
            isPinActive
              ? accent === 'emerald'
                ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100 shadow-[0_0_16px_rgba(16,185,129,0.35)]'
                : 'border-purple-400 bg-purple-500/25 text-purple-100 shadow-[0_0_16px_rgba(168,85,247,0.35)]'
              : 'border-white/12 bg-[#0a0d16]/90 text-zinc-300 hover:border-white/30 hover:text-white'
          )}
        >
          <MapPinPlus className="h-4 w-4" />
        </button>
      </div>

      {/* Dropdown */}
      {open && (
        <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-50 overflow-hidden rounded-2xl border border-white/15 bg-[#0b0e18]/98 shadow-[0_24px_70px_-10px_rgba(0,0,0,0.9)] backdrop-blur-xl">
          <div className="flex items-center gap-2 border-b border-white/[0.08] px-3 py-2.5">
            <Search className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search any BLR street, apartment, cafe…"
              className="w-full bg-transparent text-xs text-white placeholder:text-zinc-500 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="text-zinc-500 hover:text-zinc-200 cursor-pointer"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="max-h-[300px] overflow-y-auto p-1.5 space-y-2">
            {/* Quick map pin CTA */}
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onRequestPin();
              }}
              className={cn(
                'flex w-full items-center gap-2.5 rounded-xl border border-dashed px-3 py-2 text-left text-xs transition cursor-pointer',
                accent === 'emerald'
                  ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/18'
                  : 'border-purple-400/35 bg-purple-500/10 text-purple-200 hover:bg-purple-500/18'
              )}
            >
              <MapPinPlus className="h-4 w-4 shrink-0" />
              <div>
                <div className="font-semibold">Drop a pin on the map</div>
                <div className="text-[10px] opacity-80">
                  Click any doorstep or drag the marker directly
                </div>
              </div>
            </button>

            {/* Live OpenStreetMap Nominatim results */}
            {query.trim().length >= 3 && (
              <div>
                <div className="flex items-center gap-1.5 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-sky-300">
                  <Compass className="h-3 w-3" />
                  <span>Bengaluru Address Search (OSM)</span>
                  {searching && <Loader2 className="h-3 w-3 animate-spin ml-auto" />}
                </div>
                {remoteResults.length > 0 ? (
                  <div className="space-y-0.5">
                    {remoteResults.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleChoose(p)}
                        className="flex w-full items-start gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition hover:bg-sky-500/15 cursor-pointer"
                      >
                        <MapPin className="h-3.5 w-3.5 mt-0.5 shrink-0 text-sky-300" />
                        <div className="min-w-0 flex-1">
                          <div className="font-medium text-white truncate">{p.shortName}</div>
                          <div className="text-[10px] text-zinc-400 truncate">{p.name}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                ) : (
                  !searching &&
                  searchedOnce && (
                    <div className="px-2.5 py-2 text-[11px] text-zinc-500">
                      No exact Bengaluru address matches — try dropping a pin on the map.
                    </div>
                  )
                )}
              </div>
            )}

            {/* Presets */}
            {orderedGroups.map(
              (group) =>
                group.items.length > 0 && (
                  <div key={group.title}>
                    <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      {group.title}
                    </div>
                    <div className="space-y-0.5">
                      {group.items.map((p) => {
                        const active = p.id === selectedPlace.id;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => handleChoose(p)}
                            className={cn(
                              'flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition cursor-pointer',
                              active
                                ? 'bg-violet-500/20 text-white'
                                : 'text-zinc-200 hover:bg-white/[0.06]'
                            )}
                          >
                            <div className="min-w-0 flex-1 truncate">
                              <span className="font-medium">{p.shortName}</span>
                              <span className="ml-1.5 text-[10px] text-zinc-400">{p.area}</span>
                            </div>
                            {active && (
                              <span className="text-[10px] font-semibold text-violet-300 shrink-0">
                                Selected
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )
            )}
          </div>
        </div>
      )}
    </div>
  );
}
