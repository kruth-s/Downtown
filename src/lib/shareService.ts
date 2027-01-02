import type { WeatherCondition } from '@/types/commute';

export interface SharedRouteParams {
  originId?: string;
  destId?: string;
  hour?: number;
  condition?: WeatherCondition;
}

const VALID_CONDITIONS = new Set<WeatherCondition>([
  'live',
  'clear',
  'light-rain',
  'heavy-rain',
  'peak-rush',
]);

/**
 * Builds a shareable URL containing the active route, hour, and condition.
 * Custom/GPS pins aren't encoded by ID alone unless present in presets.
 */
export function buildShareRouteUrl(params: {
  originId: string;
  destId: string;
  hour: number;
  condition: WeatherCondition;
  hash?: string;
}): string {
  const url = new URL(window.location.href);
  url.search = '';
  url.searchParams.set('from', params.originId);
  url.searchParams.set('to', params.destId);
  url.searchParams.set('h', String(params.hour));
  if (params.condition !== 'live') {
    url.searchParams.set('wx', params.condition);
  }
  if (params.hash) {
    url.hash = params.hash;
  }
  return url.toString();
}

/**
 * Reads shared route query params from the current URL on app boot.
 */
export function readSharedRouteParams(): SharedRouteParams {
  if (typeof window === 'undefined') return {};
  const sp = new URLSearchParams(window.location.search);
  const from = sp.get('from') ?? undefined;
  const to = sp.get('to') ?? undefined;
  const rawHour = sp.get('h');
  const rawWx = sp.get('wx') as WeatherCondition | null;

  let hour: number | undefined;
  if (rawHour !== null) {
    const parsed = Number(rawHour);
    if (Number.isFinite(parsed) && parsed >= 6 && parsed <= 23) {
      hour = Math.round(parsed);
    }
  }

  const condition = rawWx && VALID_CONDITIONS.has(rawWx) ? rawWx : undefined;

  return { originId: from, destId: to, hour, condition };
}

/**
 * Copies text to clipboard with a safe fallback for older/restricted contexts.
 */
export async function copyTextSafely(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      return true;
    } catch {
      return false;
    }
  }
}

/**
 * Uses the native Web Share sheet when available on mobile, falling back to clipboard.
 */
export async function shareRouteNativeOrCopy(params: {
  title: string;
  text: string;
  url: string;
}): Promise<'shared' | 'copied' | 'failed'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: params.title, text: params.text, url: params.url });
      return 'shared';
    } catch (err) {
      // User cancelled share sheet — don't treat as failure or overwrite clipboard unexpectedly
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'failed';
      }
    }
  }
  const ok = await copyTextSafely(params.url);
  return ok ? 'copied' : 'failed';
}
