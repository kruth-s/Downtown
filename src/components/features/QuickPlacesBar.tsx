import { ArrowRight, Bookmark, Briefcase, Clock, Home, X } from 'lucide-react';
import type { RecentTrip, SavedRoute } from '@/hooks/useSavedCommutes';
import { cn } from '@/lib/utils';
import type { Place } from '@/types/commute';

interface QuickPlacesBarProps {
  origin: Place;
  destination: Place;
  home: Place | null;
  work: Place | null;
  savedRoutes: SavedRoute[];
  recents: RecentTrip[];
  isCurrentSaved: boolean;
  onSetHome: () => void;
  onSetWork: () => void;
  onApplyHome: () => void;
  onApplyWork: () => void;
  onToggleSaveCurrent: () => void;
  onLoadPair: (origin: Place, destination: Place) => void;
  onRemoveSaved: (id: string) => void;
}

export function QuickPlacesBar({
  home,
  work,
  savedRoutes,
  recents,
  isCurrentSaved,
  onSetHome,
  onSetWork,
  onApplyHome,
  onApplyWork,
  onToggleSaveCurrent,
  onLoadPair,
  onRemoveSaved,
}: QuickPlacesBarProps) {
  return (
    <div className="mt-3 flex flex-col gap-2 border-t border-white/[0.06] pt-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[10px] uppercase tracking-wider text-zinc-500">Quick:</span>

        {/* Home Chip */}
        <div className="inline-flex items-center overflow-hidden rounded-full border border-white/10 bg-white/[0.03] text-[11px]">
          <button
            type="button"
            onClick={home ? onApplyHome : onSetHome}
            title={home ? `Set pickup to ${home.shortName}` : 'Save current pickup as Home'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-zinc-200 transition hover:bg-white/[0.08] cursor-pointer"
          >
            <Home className="h-3 w-3 text-emerald-300" />
            <span>{home ? `Home: ${home.shortName}` : 'Set Home'}</span>
          </button>
          {home && (
            <button
              type="button"
              onClick={onSetHome}
              title="Update Home to current pickup"
              className="border-l border-white/10 px-1.5 py-1 text-[10px] text-zinc-500 hover:bg-white/[0.08] hover:text-zinc-200 cursor-pointer"
            >
              Update
            </button>
          )}
        </div>

        {/* Work Chip */}
        <div className="inline-flex items-center overflow-hidden rounded-full border border-white/10 bg-white/[0.03] text-[11px]">
          <button
            type="button"
            onClick={work ? onApplyWork : onSetWork}
            title={work ? `Set destination to ${work.shortName}` : 'Save current destination as Work'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-zinc-200 transition hover:bg-white/[0.08] cursor-pointer"
          >
            <Briefcase className="h-3 w-3 text-purple-300" />
            <span>{work ? `Work: ${work.shortName}` : 'Set Work'}</span>
          </button>
          {work && (
            <button
              type="button"
              onClick={onSetWork}
              title="Update Work to current destination"
              className="border-l border-white/10 px-1.5 py-1 text-[10px] text-zinc-500 hover:bg-white/[0.08] hover:text-zinc-200 cursor-pointer"
            >
              Update
            </button>
          )}
        </div>

        {/* Save / Bookmark Current Route */}
        <button
          type="button"
          onClick={onToggleSaveCurrent}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer',
            isCurrentSaved
              ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
              : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:bg-white/[0.08]'
          )}
        >
          <Bookmark className={cn('h-3 w-3', isCurrentSaved && 'fill-amber-300 text-amber-300')} />
          <span>{isCurrentSaved ? 'Saved' : 'Save Route'}</span>
        </button>

        {/* Saved Favorites */}
        {savedRoutes.map((route) => (
          <div
            key={route.id}
            className="inline-flex items-center rounded-full border border-amber-400/20 bg-amber-500/[0.07] text-[11px]"
          >
            <button
              type="button"
              onClick={() => onLoadPair(route.origin, route.destination)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-amber-100 hover:bg-amber-500/15 rounded-l-full cursor-pointer"
            >
              <span className="max-w-[90px] truncate">{route.origin.shortName}</span>
              <ArrowRight className="h-2.5 w-2.5 text-amber-300/70" />
              <span className="max-w-[90px] truncate">{route.destination.shortName}</span>
            </button>
            <button
              type="button"
              onClick={() => onRemoveSaved(route.id)}
              aria-label={`Remove ${route.label}`}
              className="rounded-r-full border-l border-amber-400/15 px-1.5 py-1 text-amber-200/60 hover:bg-amber-500/20 hover:text-amber-100 cursor-pointer"
            >
              <X className="h-2.5 w-2.5" />
            </button>
          </div>
        ))}
      </div>

      {/* Recent Trips Row */}
      {recents.length > 0 && (
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <span className="inline-flex shrink-0 items-center gap-1 text-[10px] uppercase tracking-wider text-zinc-500 mr-0.5">
            <Clock className="h-2.5 w-2.5" />
            Recent:
          </span>
          {recents.slice(0, 4).map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onLoadPair(r.origin, r.destination)}
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/[0.07] bg-black/30 px-2.5 py-0.5 text-[10px] text-zinc-400 transition hover:border-white/20 hover:text-zinc-200 cursor-pointer"
            >
              <span>{r.origin.shortName}</span>
              <ArrowRight className="h-2.5 w-2.5 text-zinc-600" />
              <span>{r.destination.shortName}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
