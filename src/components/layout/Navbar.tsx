import {
  Box,
  CloudRain,
  Radio,
  RefreshCw,
  Search,
  Share2,
  Sun,
  TrainFront,
  WifiOff,
} from 'lucide-react';
import type { WorkspaceTab } from '@/hooks/useCommuteState';
import { cn } from '@/lib/utils';
import type { WeatherState } from '@/types/commute';

interface NavbarProps {
  weather: WeatherState;
  activeTab: WorkspaceTab;
  isOnline: boolean;
  isRefreshingWeather: boolean;
  onRefreshWeather: () => void;
  onShareRoute: () => void;
  onJumpToTab: (tab: WorkspaceTab) => void;
  onOpenCommand: () => void;
}

export function Navbar({
  weather,
  activeTab,
  isOnline,
  isRefreshingWeather,
  onRefreshWeather,
  onShareRoute,
  onJumpToTab,
  onOpenCommand,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-[#05060a]/75 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand */}
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="flex items-center gap-2.5 text-left cursor-pointer group min-w-0"
        >
          <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-violet-400/35 bg-gradient-to-br from-purple-600/40 via-violet-500/20 to-emerald-500/30 shadow-[0_0_24px_rgba(168,85,247,0.3)] transition group-hover:scale-105">
            <TrainFront className="h-4.5 w-4.5 text-white" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-display text-base font-bold tracking-tight text-white">
                NammaSplit
              </span>
              <span className="hidden sm:inline-flex rounded-md border border-white/10 bg-white/[0.05] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                BLR
              </span>
            </div>
            <p className="hidden sm:block truncate text-[10px] text-zinc-500">
              Bengaluru Commute &amp; 3D Metro Twin
            </p>
          </div>
        </button>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onJumpToTab('twin3d')}
            className={cn(
              'hidden lg:inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition cursor-pointer',
              activeTab === 'twin3d'
                ? 'border-purple-400/60 bg-purple-500/25 text-white'
                : 'border-purple-400/30 bg-purple-500/12 text-purple-200 hover:bg-purple-500/22'
            )}
          >
            <Box className="h-3.5 w-3.5" />
            <span>3D Twin</span>
          </button>

          <button
            type="button"
            onClick={() => onJumpToTab('livemetro')}
            className={cn(
              'hidden sm:inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition cursor-pointer',
              activeTab === 'livemetro'
                ? 'border-emerald-400/60 bg-emerald-500/25 text-white'
                : 'border-emerald-400/30 bg-emerald-500/12 text-emerald-200 hover:bg-emerald-500/22'
            )}
          >
            <Radio className="h-3.5 w-3.5 animate-pulse" />
            <span>Live Metro</span>
          </button>

          {/* Offline Indicator */}
          {!isOnline && (
            <div className="inline-flex items-center gap-1 rounded-full border border-rose-400/40 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-rose-200">
              <WifiOff className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Offline</span>
            </div>
          )}

          {/* Live Weather Chip + Manual Refresh */}
          <button
            type="button"
            onClick={onRefreshWeather}
            title={`${weather.description} · Updated ${weather.fetchedAt} (click to refresh)`}
            className={cn(
              'hidden md:flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium backdrop-blur-md transition hover:border-white/25 cursor-pointer',
              weather.isRaining
                ? 'border-sky-400/35 bg-sky-500/15 text-sky-200'
                : 'border-white/10 bg-white/[0.04] text-zinc-300'
            )}
          >
            {weather.isRaining ? (
              <CloudRain className="h-3.5 w-3.5 text-sky-300" />
            ) : (
              <Sun className="h-3.5 w-3.5 text-amber-300" />
            )}
            <span className="font-mono">{weather.temperatureC}°C</span>
            <span className="text-zinc-500">·</span>
            <span>{weather.isRaining ? `${weather.rainMmPerHr} mm/hr` : 'Bengaluru'}</span>
            {weather.source === 'open-meteo-live' && !isRefreshingWeather && (
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
            )}
            <RefreshCw
              className={cn(
                'h-3 w-3 text-zinc-400 transition',
                isRefreshingWeather && 'animate-spin text-emerald-300'
              )}
            />
          </button>

          {/* Share Route Button */}
          <button
            type="button"
            onClick={onShareRoute}
            title="Share current route link"
            aria-label="Share current route"
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/12 bg-white/[0.05] text-zinc-300 transition hover:border-emerald-400/40 hover:bg-emerald-500/15 hover:text-emerald-200 cursor-pointer"
          >
            <Share2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onOpenCommand}
            aria-label="Search corridors"
            className="inline-flex items-center gap-2 rounded-xl border border-white/12 bg-white/[0.05] px-2.5 sm:px-3 py-1.5 text-xs text-zinc-300 transition hover:border-violet-400/40 hover:bg-white/[0.09] cursor-pointer"
          >
            <Search className="h-3.5 w-3.5 text-zinc-400" />
            <span className="hidden sm:inline">Corridors</span>
            <kbd className="hidden sm:inline rounded border border-white/15 bg-black/40 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
              Ctrl K
            </kbd>
          </button>
        </div>
      </div>
    </header>
  );
}
