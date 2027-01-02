import { useCallback, useEffect, useState } from 'react';
import type { Place } from '@/types/commute';

export interface SavedRoute {
  id: string;
  label: string;
  origin: Place;
  destination: Place;
  savedAt: number;
}

export interface RecentTrip {
  id: string;
  origin: Place;
  destination: Place;
  timestamp: number;
}

interface PersistedCommutes {
  home: Place | null;
  work: Place | null;
  savedRoutes: SavedRoute[];
  recents: RecentTrip[];
}

const STORAGE_KEY = 'nammasplit:savedCommutes';
const MAX_SAVED_ROUTES = 8;
const MAX_RECENTS = 6;

const EMPTY_STATE: PersistedCommutes = {
  home: null,
  work: null,
  savedRoutes: [],
  recents: [],
};

function loadState(): PersistedCommutes {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_STATE;
    const parsed = JSON.parse(raw) as Partial<PersistedCommutes>;
    return {
      home: parsed.home ?? null,
      work: parsed.work ?? null,
      savedRoutes: Array.isArray(parsed.savedRoutes) ? parsed.savedRoutes : [],
      recents: Array.isArray(parsed.recents) ? parsed.recents : [],
    };
  } catch {
    return EMPTY_STATE;
  }
}

export function useSavedCommutes() {
  const [state, setState] = useState<PersistedCommutes>(loadState);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }, [state]);

  const setHome = useCallback((place: Place) => {
    setState((prev) => ({ ...prev, home: place }));
  }, []);

  const setWork = useCallback((place: Place) => {
    setState((prev) => ({ ...prev, work: place }));
  }, []);

  const toggleSaveRoute = useCallback((origin: Place, destination: Place): boolean => {
    const key = `${origin.id}__${destination.id}`;
    let added = false;
    setState((prev) => {
      const exists = prev.savedRoutes.some((r) => r.id === key);
      if (exists) {
        added = false;
        return {
          ...prev,
          savedRoutes: prev.savedRoutes.filter((r) => r.id !== key),
        };
      }
      added = true;
      const next: SavedRoute = {
        id: key,
        label: `${origin.shortName} → ${destination.shortName}`,
        origin,
        destination,
        savedAt: Date.now(),
      };
      return {
        ...prev,
        savedRoutes: [next, ...prev.savedRoutes].slice(0, MAX_SAVED_ROUTES),
      };
    });
    return added;
  }, []);

  const removeSavedRoute = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      savedRoutes: prev.savedRoutes.filter((r) => r.id !== id),
    }));
  }, []);

  const isRouteSaved = useCallback(
    (originId: string, destId: string) =>
      state.savedRoutes.some((r) => r.id === `${originId}__${destId}`),
    [state.savedRoutes]
  );

  const recordRecentTrip = useCallback((origin: Place, destination: Place) => {
    if (origin.id === destination.id) return;
    const key = `${origin.id}__${destination.id}`;
    setState((prev) => {
      const filtered = prev.recents.filter((r) => r.id !== key);
      return {
        ...prev,
        recents: [{ id: key, origin, destination, timestamp: Date.now() }, ...filtered].slice(
          0,
          MAX_RECENTS
        ),
      };
    });
  }, []);

  return {
    home: state.home,
    work: state.work,
    savedRoutes: state.savedRoutes,
    recents: state.recents,
    setHome,
    setWork,
    toggleSaveRoute,
    removeSavedRoute,
    isRouteSaved,
    recordRecentTrip,
  };
}
