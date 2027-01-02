import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CommuteOption } from '@/types/commute';

export interface LiveTripState {
  option: CommuteOption;
  startedAtMs: number;
  currentLegIndex: number;
  elapsedSec: number;
  completedLegIds: string[];
  isPaused: boolean;
  isFinished: boolean;
}

function formatClock(ms: number): string {
  return new Date(ms).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

/**
 * Manages a Google Maps / Citymapper-style active "GO" journey with
 * live elapsed timer, remaining ETA clock, and step-by-step leg progression.
 */
export function useLiveTrip() {
  const [trip, setTrip] = useState<LiveTripState | null>(null);

  useEffect(() => {
    if (!trip || trip.isPaused || trip.isFinished) return;
    const timer = window.setInterval(() => {
      setTrip((prev) =>
        prev && !prev.isPaused && !prev.isFinished
          ? { ...prev, elapsedSec: prev.elapsedSec + 1 }
          : prev
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, [trip?.isPaused, trip?.isFinished, Boolean(trip)]);

  const startTrip = useCallback((option: CommuteOption) => {
    setTrip({
      option,
      startedAtMs: Date.now(),
      currentLegIndex: 0,
      elapsedSec: 0,
      completedLegIds: [],
      isPaused: false,
      isFinished: false,
    });
  }, []);

  const togglePause = useCallback(() => {
    setTrip((prev) => (prev ? { ...prev, isPaused: !prev.isPaused } : null));
  }, []);

  const completeCurrentLeg = useCallback(() => {
    setTrip((prev) => {
      if (!prev) return null;
      const activeLeg = prev.option.legs[prev.currentLegIndex];
      const nextCompleted =
        activeLeg && !prev.completedLegIds.includes(activeLeg.id)
          ? [...prev.completedLegIds, activeLeg.id]
          : prev.completedLegIds;
      const nextIdx = prev.currentLegIndex + 1;
      if (nextIdx >= prev.option.legs.length) {
        return {
          ...prev,
          completedLegIds: nextCompleted,
          isFinished: true,
        };
      }
      return {
        ...prev,
        completedLegIds: nextCompleted,
        currentLegIndex: nextIdx,
      };
    });
  }, []);

  const jumpToLeg = useCallback((index: number) => {
    setTrip((prev) => {
      if (!prev) return null;
      const safe = Math.max(0, Math.min(prev.option.legs.length - 1, index));
      return { ...prev, currentLegIndex: safe, isFinished: false };
    });
  }, []);

  const endTrip = useCallback(() => setTrip(null), []);

  const telemetry = useMemo(() => {
    if (!trip) return null;
    const totalDurationSec = Math.max(60, Math.round(trip.option.totalDurationMin * 60));
    const remainingSec = Math.max(0, totalDurationSec - trip.elapsedSec);
    const progressPct = Math.min(100, Math.round((trip.elapsedSec / totalDurationSec) * 100));
    const etaClock = formatClock(Date.now() + remainingSec * 1000);
    const activeLeg = trip.option.legs[trip.currentLegIndex] ?? trip.option.legs[0];
    const remainingLegsMin = trip.option.legs
      .slice(trip.currentLegIndex)
      .reduce((sum, l) => sum + l.durationMin, 0);

    return {
      totalDurationSec,
      remainingSec,
      progressPct,
      etaClock,
      activeLeg,
      remainingLegsMin,
    };
  }, [trip]);

  return {
    trip,
    telemetry,
    startTrip,
    togglePause,
    completeCurrentLeg,
    jumpToLeg,
    endTrip,
  };
}
