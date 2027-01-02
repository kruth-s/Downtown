import type { Place, WeatherState } from '@/types/commute';

export type AlertSeverity = 'info' | 'warn' | 'critical';

export interface LiveServiceAlert {
  id: string;
  severity: AlertSeverity;
  title: string;
  detail: string;
  actionLabel?: string;
  actionTab?: 'livemetro' | 'catchtrain' | 'insights';
}

/**
 * Generates contextual real-time commuter advisories based on live weather,
 * departure hour surge profile, network connectivity, and active corridor.
 */
export function buildLiveServiceAlerts(params: {
  weather: WeatherState;
  peakLabel: string;
  surgeBase: number;
  isOnline: boolean;
  origin: Place;
  destination: Place;
  savingsINR: number;
}): LiveServiceAlert[] {
  const alerts: LiveServiceAlert[] = [];

  if (!params.isOnline) {
    alerts.push({
      id: 'offline-mode',
      severity: 'critical',
      title: 'Offline Mode Active',
      detail: 'Showing cached routes and estimated road distances until connection returns.',
    });
  }

  if (params.weather.rainMmPerHr >= 5) {
    alerts.push({
      id: 'heavy-rain',
      severity: 'critical',
      title: `Heavy Rain (${params.weather.rainMmPerHr} mm/hr)`,
      detail:
        'Cab & auto surge spikes likely across ORR & Silk Board. Namma Metro avoids road waterlogging.',
      actionLabel: 'Live Metro',
      actionTab: 'livemetro',
    });
  } else if (params.weather.isRaining) {
    alerts.push({
      id: 'light-rain',
      severity: 'warn',
      title: `Rain Surge Advisory (${params.weather.rainMmPerHr} mm/hr)`,
      detail:
        'Two-wheeler availability drops during drizzle; consider Metro Split to stay dry and predictable.',
      actionLabel: 'Catch Train',
      actionTab: 'catchtrain',
    });
  }

  if (params.surgeBase >= 1.25 && params.savingsINR >= 40) {
    alerts.push({
      id: 'peak-corridor',
      severity: 'warn',
      title: `${params.peakLabel} on ${params.origin.shortName} → ${params.destination.shortName}`,
      detail: `Dynamic fares are elevated. Splitting with Namma Metro saves ~₹${Math.round(
        params.savingsINR
      )} on this trip.`,
      actionLabel: 'Hourly Forecast',
      actionTab: 'insights',
    });
  } else if (alerts.length === 0) {
    alerts.push({
      id: 'metro-normal',
      severity: 'info',
      title: 'Purple, Green & Yellow Lines Operating Normally',
      detail: 'No weather surge detected right now. Check Catch Train for exact platform sync.',
      actionLabel: 'Catch Train',
      actionTab: 'catchtrain',
    });
  }

  return alerts;
}
