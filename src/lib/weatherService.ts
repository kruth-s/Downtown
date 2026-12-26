import type { WeatherCondition, WeatherState } from '@/types/commute';

const OPEN_METEO_URL =
  'https://api.open-meteo.com/v1/forecast?latitude=12.9716&longitude=77.5946&current=temperature_2m,precipitation,rain,weather_code,wind_speed_10m&timezone=Asia%2FKolkata';

function describeWmoCode(code: number, rainMm: number): string {
  if (rainMm >= 5 || code >= 95) return 'Heavy Bengaluru Shower';
  if (rainMm >= 0.4 || (code >= 51 && code <= 82)) return 'Passing Drizzle / Rain';
  if (code >= 45 && code <= 48) return 'Hazy / Mist';
  if (code >= 1 && code <= 3) return 'Partly Cloudy';
  return 'Clear Skies';
}

export function getSimulatedWeather(condition: Exclude<WeatherCondition, 'live'>): WeatherState {
  const now = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  switch (condition) {
    case 'clear':
      return {
        source: 'simulated',
        temperatureC: 27,
        rainMmPerHr: 0,
        windKmh: 11,
        weatherCode: 1,
        description: 'Clear Skies (Simulated)',
        isRaining: false,
        surgeRainBoost: 0,
        fetchedAt: now,
      };
    case 'light-rain':
      return {
        source: 'simulated',
        temperatureC: 22,
        rainMmPerHr: 2.8,
        windKmh: 18,
        weatherCode: 61,
        description: 'Evening Drizzle (Simulated)',
        isRaining: true,
        surgeRainBoost: 0.28,
        fetchedAt: now,
      };
    case 'heavy-rain':
      return {
        source: 'simulated',
        temperatureC: 19,
        rainMmPerHr: 11.4,
        windKmh: 28,
        weatherCode: 95,
        description: 'ORR Downpour (Simulated)',
        isRaining: true,
        surgeRainBoost: 0.58,
        fetchedAt: now,
      };
    case 'peak-rush':
      return {
        source: 'simulated',
        temperatureC: 25,
        rainMmPerHr: 0.6,
        windKmh: 14,
        weatherCode: 51,
        description: 'Gridlock + Light Drizzle',
        isRaining: true,
        surgeRainBoost: 0.2,
        fetchedAt: now,
      };
  }
}

export async function fetchLiveBengaluruWeather(): Promise<WeatherState> {
  const now = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 5000);
    const res = await fetch(OPEN_METEO_URL, { signal: ctrl.signal });
    clearTimeout(t);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const cur = data.current ?? {};
    const rainMm = Number(cur.rain ?? cur.precipitation ?? 0);
    const code = Number(cur.weather_code ?? 0);
    const surgeRainBoost = rainMm >= 8 ? 0.55 : rainMm >= 3 ? 0.34 : rainMm >= 0.4 ? 0.18 : 0;

    return {
      source: 'open-meteo-live',
      temperatureC: Math.round(Number(cur.temperature_2m ?? 26)),
      rainMmPerHr: Number(rainMm.toFixed(1)),
      windKmh: Math.round(Number(cur.wind_speed_10m ?? 12)),
      weatherCode: code,
      description: describeWmoCode(code, rainMm),
      isRaining: rainMm >= 0.3,
      surgeRainBoost,
      fetchedAt: now,
    };
  } catch {
    return {
      source: 'fallback',
      temperatureC: 24,
      rainMmPerHr: 0,
      windKmh: 13,
      weatherCode: 2,
      description: 'Partly Cloudy (Offline baseline)',
      isRaining: false,
      surgeRainBoost: 0,
      fetchedAt: now,
    };
  }
}

/**
 * Bengaluru peak-hour traffic congestion & surge multiplier curve (0–23h)
 */
export function getHourPeakProfile(hour: number): {
  label: string;
  congestionFactor: number; // multiplies free-flow road duration
  surgeBase: number;        // base dynamic multiplier before rain
} {
  // Morning IT rush: 8:30–11:00 AM
  if (hour >= 8 && hour <= 10) {
    const peak = hour === 9 ? 1.0 : 0.78;
    return { label: 'Morning Rush', congestionFactor: 1.55 + peak * 0.42, surgeBase: 1.24 + peak * 0.28 };
  }
  // Evening IT exodus: 5:30–9:00 PM
  if (hour >= 17 && hour <= 20) {
    const peak = hour === 18 || hour === 19 ? 1.0 : 0.72;
    return { label: 'Evening Peak', congestionFactor: 1.65 + peak * 0.5, surgeBase: 1.32 + peak * 0.36 };
  }
  // Midday mild
  if (hour >= 11 && hour <= 16) {
    return { label: 'Moderate', congestionFactor: 1.24, surgeBase: 1.05 };
  }
  // Late night surcharge
  if (hour >= 22 || hour <= 5) {
    return { label: 'Night Window', congestionFactor: 0.94, surgeBase: 1.18 };
  }
  return { label: 'Shoulder Hour', congestionFactor: 1.16, surgeBase: 1.08 };
}
