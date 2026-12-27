import { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl, { type GeoJSONSource, type Marker } from 'maplibre-gl';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  CloudRain,
  Droplets,
  Pause,
  Play,
  RotateCcw,
  Sun,
  TrainFront,
  Zap,
} from 'lucide-react';
import { SpellBadge, TiltCard } from '@/components/ui/SpellUI';
import {
  BENGALURU_CENTER,
  METRO_LINE_META,
  METRO_LINE_PATHS,
  METRO_STATIONS,
  PLACES,
  getPlaceById,
} from '@/data/bengaluruData';
import {
  BLR_CHOKEPOINTS,
  buildGridGeoJSON,
  computeFlipCurve,
  computeGridFlipCells,
  computeNeighborhoodFlips,
} from '@/lib/metroFlipEngine';
import { getHourPeakProfile } from '@/lib/weatherService';
import { cn, formatMin } from '@/lib/utils';
import type { MetroLineId } from '@/types/commute';

const DARK_STYLE_URL = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';

function buildMetroLinesGeoJSON() {
  const stationMap = new Map(METRO_STATIONS.map((s) => [s.id, s]));
  return {
    type: 'FeatureCollection' as const,
    features: (Object.entries(METRO_LINE_PATHS) as [MetroLineId, string[]][]).map(([line, ids]) => ({
      type: 'Feature' as const,
      properties: { line, color: METRO_LINE_META[line].color },
      geometry: {
        type: 'LineString' as const,
        coordinates: ids
          .map((id) => stationMap.get(id))
          .filter(Boolean)
          .map((s) => [s!.lng, s!.lat]),
      },
    })),
  };
}

function buildChokepointsGeoJSON(rainMm: number) {
  return {
    type: 'FeatureCollection' as const,
    features: BLR_CHOKEPOINTS.map((cp) => {
      const severity = Math.min(1, (rainMm * cp.rainSensitivity) / 14);
      return {
        type: 'Feature' as const,
        properties: {
          id: cp.id,
          name: cp.name,
          note: cp.note,
          severity,
          radiusPx: 14 + rainMm * 2.8 * cp.rainSensitivity,
        },
        geometry: {
          type: 'Point' as const,
          coordinates: [cp.lng, cp.lat],
        },
      };
    }),
  };
}

function buildNeighborhoodPointsGeoJSON(
  flips: ReturnType<typeof computeNeighborhoodFlips>
) {
  return {
    type: 'FeatureCollection' as const,
    features: flips.map((f) => ({
      type: 'Feature' as const,
      properties: {
        id: f.place.id,
        name: f.place.shortName,
        winner: f.winner,
        deltaMin: f.deltaMin,
        cabMin: f.cabMin,
        hybridMin: f.hybridMin,
        entryStation: f.entryStation,
        exitStation: f.exitStation,
        flipRainMm: f.flipRainMm ?? -1,
      },
      geometry: {
        type: 'Point' as const,
        coordinates: [f.place.lng, f.place.lat],
      },
    })),
  };
}

interface MetroFlipViewProps {
  destId: string;
  onChangeDestId: (id: string) => void;
  hour: number;
  onChangeHour: (h: number) => void;
  onInspectCorridor: (originId: string, destId: string) => void;
}

const RAIN_PRESETS = [
  { label: 'Dry', value: 0 },
  { label: 'Drizzle', value: 3 },
  { label: 'Shower', value: 7 },
  { label: 'Downpour', value: 11.5 },
  { label: 'Cloudburst', value: 15 },
];

export function MetroFlipView({
  destId,
  onChangeDestId,
  hour,
  onChangeHour,
  onInspectCorridor,
}: MetroFlipViewProps) {
  const [rainMm, setRainMm] = useState(4.5);
  const [isPlaying, setIsPlaying] = useState(false);
  const [mapReady, setMapReady] = useState(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const destMarkerRef = useRef<Marker | null>(null);
  const onInspectRef = useRef(onInspectCorridor);
  const destIdRef = useRef(destId);

  useEffect(() => {
    onInspectRef.current = onInspectCorridor;
  }, [onInspectCorridor]);

  useEffect(() => {
    destIdRef.current = destId;
  }, [destId]);

  const techParks = useMemo(() => PLACES.filter((p) => p.kind === 'techpark'), []);
  const destination = useMemo(() => getPlaceById(destId), [destId]);
  const peak = useMemo(() => getHourPeakProfile(hour), [hour]);

  const gridCells = useMemo(
    () => computeGridFlipCells(destination, hour, rainMm),
    [destination, hour, rainMm]
  );

  const neighborhoodFlips = useMemo(
    () => computeNeighborhoodFlips(destination, hour, rainMm),
    [destination, hour, rainMm]
  );

  const flipCurve = useMemo(
    () => computeFlipCurve(destination, hour),
    [destination, hour]
  );

  const metroWinCells = gridCells.filter((c) => c.deltaMin >= 1).length;
  const metroWinPct = Math.round((metroWinCells / Math.max(1, gridCells.length)) * 100);
  const flippedNeighborhoods = neighborhoodFlips.filter((n) => n.deltaMin >= 1);
  const maxAdvantage = neighborhoodFlips[0]?.deltaMin ?? 0;

  // Smooth Downpour Timelapse animation (0 -> 15 -> 0)
  const dirRef = useRef<1 | -1>(1);
  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setRainMm((prev) => {
        const next = prev + dirRef.current * 0.35;
        if (next >= 15) {
          dirRef.current = -1;
          return 15;
        }
        if (next <= 0) {
          dirRef.current = 1;
          return 0;
        }
        return Number(next.toFixed(1));
      });
    }, 95);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  // Mount MapLibre GL map
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: DARK_STYLE_URL,
      center: BENGALURU_CENTER,
      zoom: 11.1,
      pitch: 22,
      bearing: -4,
      attributionControl: { compact: true },
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');

    map.on('load', () => {
      // 1. Animated Isochrone Flip Grid Polygons
      map.addSource('flip-grid', {
        type: 'geojson',
        data: buildGridGeoJSON(gridCells),
      });
      map.addLayer({
        id: 'flip-grid-fill',
        type: 'fill',
        source: 'flip-grid',
        paint: {
          'fill-color': [
            'interpolate',
            ['linear'],
            ['get', 'norm'],
            -20, '#e11d48', // Cab strongly faster (rose)
            -6,  '#fb7185', // Cab moderately faster
            0,   '#f59e0b', // Flip zone / tie (amber)
            6,   '#10b981', // Metro faster (emerald)
            16,  '#14b8a6', // Strong Metro advantage (teal)
            26,  '#2dd4bf', // Massive flip
          ],
          'fill-opacity': [
            'interpolate',
            ['linear'],
            ['get', 'norm'],
            -20, 0.24,
            -2,  0.14,
            2,   0.30,
            18,  0.48,
          ],
        },
      });
      map.addLayer({
        id: 'flip-grid-outline',
        type: 'line',
        source: 'flip-grid',
        paint: {
          'line-color': 'rgba(255,255,255,0.045)',
          'line-width': 0.6,
        },
      });

      // 2. Flood / Waterlogging Chokepoint glowing zones
      map.addSource('chokepoints', {
        type: 'geojson',
        data: buildChokepointsGeoJSON(rainMm),
      });
      map.addLayer({
        id: 'chokepoints-halo',
        type: 'circle',
        source: 'chokepoints',
        paint: {
          'circle-radius': ['get', 'radiusPx'],
          'circle-color': '#38bdf8',
          'circle-opacity': ['*', ['get', 'severity'], 0.26],
          'circle-blur': 0.75,
        },
      });
      map.addLayer({
        id: 'chokepoints-ring',
        type: 'circle',
        source: 'chokepoints',
        paint: {
          'circle-radius': ['*', ['get', 'radiusPx'], 0.55],
          'circle-color': 'transparent',
          'circle-stroke-width': 1.4,
          'circle-stroke-color': '#38bdf8',
          'circle-stroke-opacity': ['*', ['get', 'severity'], 0.75],
        },
      });

      // 3. Namma Metro Spine Lines
      map.addSource('flip-metro-lines', {
        type: 'geojson',
        data: buildMetroLinesGeoJSON(),
      });
      map.addLayer({
        id: 'flip-metro-glow',
        type: 'line',
        source: 'flip-metro-lines',
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 8,
          'line-opacity': 0.28,
          'line-blur': 4,
        },
      });
      map.addLayer({
        id: 'flip-metro-core',
        type: 'line',
        source: 'flip-metro-lines',
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 2.8,
          'line-opacity': 0.95,
        },
      });

      // 4. Neighborhood Flip Points
      map.addSource('flip-neighborhoods', {
        type: 'geojson',
        data: buildNeighborhoodPointsGeoJSON(neighborhoodFlips),
      });
      map.addLayer({
        id: 'flip-neighborhoods-dot',
        type: 'circle',
        source: 'flip-neighborhoods',
        paint: {
          'circle-radius': 6.5,
          'circle-color': [
            'match',
            ['get', 'winner'],
            'metro', '#10b981',
            'tie', '#f59e0b',
            '#f43f5e',
          ],
          'circle-stroke-width': 2,
          'circle-stroke-color': '#090b12',
        },
      });
      map.addLayer({
        id: 'flip-neighborhoods-label',
        type: 'symbol',
        source: 'flip-neighborhoods',
        layout: {
          'text-field': ['get', 'name'],
          'text-size': 10.5,
          'text-offset': [0, 1.35],
          'text-anchor': 'top',
          'text-font': ['Open Sans Semibold', 'Arial Unicode MS Regular'],
        },
        paint: {
          'text-color': '#f4f4f5',
          'text-halo-color': 'rgba(5,6,10,0.9)',
          'text-halo-width': 1.4,
        },
      });

      // Click neighborhood -> jump to Compare map!
      map.on('click', 'flip-neighborhoods-dot', (e) => {
        const feat = e.features?.[0];
        const id = feat?.properties?.id;
        if (id) onInspectRef.current(id, destIdRef.current);
      });

      // Hover popup for neighborhoods
      const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 10 });
      map.on('mouseenter', 'flip-neighborhoods-dot', (e) => {
        map.getCanvas().style.cursor = 'pointer';
        const feat = e.features?.[0];
        if (!feat || feat.geometry.type !== 'Point') return;
        const p = feat.properties ?? {};
        const delta = Number(p.deltaMin ?? 0);
        const badgeColor = delta >= 2 ? '#34d399' : delta <= -2 ? '#fb7185' : '#fbbf24';
        const verdict =
          delta >= 2
            ? `Metro Split ${delta}m FASTER`
            : delta <= -2
            ? `Direct Cab ${Math.abs(delta)}m faster`
            : `Near tie (${delta >= 0 ? '+' : ''}${delta}m)`;
        popup
          .setLngLat(feat.geometry.coordinates as [number, number])
          .setHTML(
            `<div style="font-size:12px;font-weight:700;color:#fff">${p.name}</div>
             <div style="font-size:11px;font-weight:600;color:${badgeColor};margin-top:2px">${verdict}</div>
             <div style="font-size:10px;color:#cbd5e1;margin-top:4px;font-family:monospace">
               Cab: ${p.cabMin}m · Split: ${p.hybridMin}m
             </div>
             <div style="font-size:9px;color:#94a3b8;margin-top:2px">${p.entryStation} → ${p.exitStation} · Click to compare</div>`
          )
          .addTo(map);
      });
      map.on('mouseleave', 'flip-neighborhoods-dot', () => {
        map.getCanvas().style.cursor = '';
        popup.remove();
      });

      setMapReady(true);
    });

    mapRef.current = map;

    return () => {
      destMarkerRef.current?.remove();
      destMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push live updates when Rain, Hour, or Destination change
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    (map.getSource('flip-grid') as GeoJSONSource | undefined)?.setData(buildGridGeoJSON(gridCells));
    (map.getSource('chokepoints') as GeoJSONSource | undefined)?.setData(buildChokepointsGeoJSON(rainMm));
    (map.getSource('flip-neighborhoods') as GeoJSONSource | undefined)?.setData(
      buildNeighborhoodPointsGeoJSON(neighborhoodFlips)
    );

    destMarkerRef.current?.remove();
    const el = document.createElement('div');
    el.innerHTML = `
      <div style="display:flex;flex-direction:column;align-items:center">
        <div style="background:rgba(8,10,17,0.95);border:1.5px solid #a855f7;color:#fff;font-size:10px;font-weight:700;padding:2px 8px;border-radius:9999px;white-space:nowrap;box-shadow:0 6px 20px rgba(0,0,0,0.7);margin-bottom:4px">
          ${destination.shortName}
        </div>
        <div style="width:16px;height:16px;border-radius:9999px;background:#a855f7;border:2.5px solid #090b12;box-shadow:0 0 0 6px rgba(168,85,247,0.35),0 0 22px #a855f7"></div>
      </div>
    `;
    destMarkerRef.current = new maplibregl.Marker({ element: el, anchor: 'bottom' })
      .setLngLat([destination.lng, destination.lat])
      .addTo(map);
  }, [gridCells, neighborhoodFlips, destination, rainMm, mapReady]);

  return (
    <div className="space-y-6">
      {/* Control Banner with Interactive Rain Slider */}
      <TiltCard maxTilt={1.0} className="glass-panel rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <SpellBadge variant="sky">
                <CloudRain className="h-3 w-3" />
                Live Isochrone Simulation
              </SpellBadge>
              <SpellBadge variant="emerald">
                <Zap className="h-3 w-3" />
                {metroWinPct}% of Bengaluru Flipped
              </SpellBadge>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
              “Metro Flip” Rain Isochrone Map → {destination.shortName}
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 mt-1">
              Drag the rain slider from <strong className="text-zinc-200">0 → 15 mm/hr</strong> (or hit Play) to watch Bengaluru neighborhoods flip from Cab-Faster to <strong className="text-emerald-300">Metro-Split Faster</strong> as waterlogging slows surface roads.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={destId}
              onChange={(e) => onChangeDestId(e.target.value)}
              className="rounded-xl border border-white/15 bg-black/55 px-3 py-2 text-xs font-medium text-white focus:border-violet-400/60 focus:outline-none"
            >
              {techParks.map((tp) => (
                <option key={tp.id} value={tp.id}>
                  Drop: {tp.shortName}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setIsPlaying((v) => !v)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition cursor-pointer',
                isPlaying
                  ? 'border-amber-400/45 bg-amber-500/20 text-amber-100'
                  : 'border-emerald-400/45 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30'
              )}
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{isPlaying ? 'Pause Sweep' : 'Animate Downpour'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setRainMm(0);
              }}
              title="Reset rain to 0"
              className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-xl border border-white/12 bg-white/[0.05] text-zinc-300 hover:bg-white/10 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Sliders Row */}
        <div className="grid grid-cols-1 lg:grid-cols-[1.5fr_1fr] gap-5 items-center">
          <div className="rounded-2xl border border-sky-400/25 bg-sky-500/[0.06] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                {rainMm < 0.4 ? (
                  <Sun className="h-4 w-4 text-amber-300" />
                ) : (
                  <Droplets className="h-4 w-4 text-sky-300" />
                )}
                <span>Rainfall Intensity</span>
                <span className="font-mono text-sm text-sky-300">{rainMm.toFixed(1)} mm/hr</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {RAIN_PRESETS.map((rp) => (
                  <button
                    key={rp.label}
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setRainMm(rp.value);
                    }}
                    className={cn(
                      'rounded-full border px-2.5 py-0.5 text-[10px] font-medium transition cursor-pointer',
                      Math.abs(rainMm - rp.value) < 0.4
                        ? 'border-sky-400/50 bg-sky-500/25 text-sky-100'
                        : 'border-white/10 bg-black/30 text-zinc-400 hover:text-zinc-200'
                    )}
                  >
                    {rp.label}
                  </button>
                ))}
              </div>
            </div>
            <input
              type="range"
              min={0}
              max={15}
              step={0.5}
              value={rainMm}
              onChange={(e) => {
                setIsPlaying(false);
                setRainMm(Number(e.target.value));
              }}
              className="namma-slider"
            />
            <div className="mt-1.5 flex justify-between font-mono text-[10px] text-zinc-500">
              <span>0 (Dry)</span>
              <span>3 (Drizzle)</span>
              <span>7 (Shower)</span>
              <span>12 (Downpour)</span>
              <span>15 (Cloudburst)</span>
            </div>
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-black/30 p-4">
            <div className="flex items-center justify-between text-xs mb-2.5">
              <span className="font-semibold text-zinc-200">
                Departure Hour: <strong className="font-mono text-white">{String(hour).padStart(2, '0')}:00</strong>
              </span>
              <SpellBadge variant={peak.surgeBase >= 1.25 ? 'rose' : 'neutral'}>
                {peak.label}
              </SpellBadge>
            </div>
            <input
              type="range"
              min={6}
              max={23}
              value={hour}
              onChange={(e) => onChangeHour(Number(e.target.value))}
              className="namma-slider"
            />
            <div className="mt-2 grid grid-cols-3 gap-2 text-center font-mono text-[11px]">
              <div>
                <div className="text-[9px] uppercase text-zinc-500">Grid Flipped</div>
                <div className="font-bold text-emerald-300">{metroWinPct}%</div>
              </div>
              <div>
                <div className="text-[9px] uppercase text-zinc-500">Areas Won</div>
                <div className="font-bold text-sky-300">
                  {flippedNeighborhoods.length}/{neighborhoodFlips.length}
                </div>
              </div>
              <div>
                <div className="text-[9px] uppercase text-zinc-500">Best Lead</div>
                <div className="font-bold text-violet-300">
                  {maxAdvantage > 0 ? `+${maxAdvantage}m` : '0m'}
                </div>
              </div>
            </div>
          </div>
        </div>
      </TiltCard>

      {/* Main Split: Animated MapLibre Isochrone (Left) + Tipping Curve & Flipped Areas (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 relative overflow-hidden rounded-3xl border border-white/12 bg-[#080b13] shadow-2xl">
          <div ref={containerRef} className="h-[520px] lg:h-[620px] w-full" />

          {/* Floating legend */}
          <div className="pointer-events-auto absolute bottom-3 left-3 flex flex-wrap items-center gap-3 rounded-xl border border-white/12 bg-[#080b13]/90 px-3.5 py-2 text-[10px] font-medium text-zinc-200 backdrop-blur-md">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#2dd4bf]" />
              Metro 15m+ Faster
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#10b981]" />
              Metro Faster
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#f59e0b]" />
              Break-Even
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#f43f5e]" />
              Cab Faster
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full border border-sky-400 bg-sky-400/25" />
              Flood Chokepoint
            </span>
          </div>

          {/* Live Rain Intensity Watermark */}
          <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-2 rounded-full border border-white/12 bg-[#080b13]/85 px-3.5 py-1.5 text-xs font-mono text-white backdrop-blur-md">
            <CloudRain className={cn('h-3.5 w-3.5', rainMm > 0.3 ? 'text-sky-300' : 'text-zinc-500')} />
            <span>{rainMm.toFixed(1)} mm/hr</span>
            {rainMm >= 6 && (
              <span className="inline-flex items-center gap-1 text-[10px] text-amber-300 ml-1">
                <AlertTriangle className="h-3 w-3" />
                Waterlogging Active
              </span>
            )}
          </div>
        </div>

        {/* Right Telemetry Panel */}
        <div className="lg:col-span-4 space-y-5">
          {/* Citywide Flip Tipping Curve */}
          <div className="glass-panel rounded-3xl p-4 sm:p-5">
            <h3 className="font-display text-sm font-bold text-white flex items-center gap-2 mb-1">
              <TrainFront className="h-4 w-4 text-emerald-300" />
              Metro Flip Tipping Curve
            </h3>
            <p className="text-[11px] text-zinc-400 mb-3">
              % of Bengaluru zones where Metro Split beats Direct Cab on time.
            </p>
            <div className="h-[180px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={flipCurve} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
                  <defs>
                    <linearGradient id="flipGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.45} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                  <XAxis dataKey="rain" stroke="#71717a" tick={{ fill: '#a1a1aa', fontSize: 10 }} unit="mm" />
                  <YAxis domain={[0, 100]} stroke="#71717a" tick={{ fill: '#a1a1aa', fontSize: 10 }} unit="%" />
                  <Tooltip
                    formatter={(v: number) => [`${v}% of city`, 'Metro Faster']}
                    labelFormatter={(l) => `Rain: ${l} mm/hr`}
                    contentStyle={{
                      backgroundColor: 'rgba(11,14,24,0.95)',
                      border: '1px solid rgba(255,255,255,0.12)',
                      borderRadius: '10px',
                      fontSize: '11px',
                    }}
                  />
                  <ReferenceLine
                    x={Math.round(rainMm)}
                    stroke="#38bdf8"
                    strokeWidth={2}
                    strokeDasharray="3 3"
                  />
                  <Area
                    type="monotone"
                    dataKey="metroWinPct"
                    stroke="#10b981"
                    strokeWidth={2.4}
                    fill="url(#flipGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Neighborhood Flip Leaderboard */}
          <div className="glass-panel rounded-3xl overflow-hidden">
            <div className="border-b border-white/[0.08] px-4 py-3.5 flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-white">
                Neighborhood Flip Thresholds
              </h3>
              <span className="font-mono text-[10px] text-zinc-400">Click to route</span>
            </div>
            <div className="max-h-[345px] overflow-y-auto divide-y divide-white/[0.06]">
              {neighborhoodFlips.map((item) => {
                const isMetroWin = item.deltaMin >= 1;
                return (
                  <button
                    key={item.place.id}
                    type="button"
                    onClick={() => onInspectCorridor(item.place.id, destId)}
                    className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left transition hover:bg-white/[0.05] cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={cn(
                            'h-2 w-2 rounded-full shrink-0',
                            isMetroWin
                              ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                              : item.deltaMin >= -2
                              ? 'bg-amber-400'
                              : 'bg-rose-400'
                          )}
                        />
                        <span className="text-xs font-semibold text-zinc-100 truncate">
                          {item.place.shortName}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[10px] font-mono text-zinc-500">
                        Cab {formatMin(item.cabMin)} vs Split {formatMin(item.hybridMin)}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div
                        className={cn(
                          'font-mono text-[11px] font-bold',
                          isMetroWin ? 'text-emerald-300' : item.deltaMin >= -2 ? 'text-amber-300' : 'text-rose-300'
                        )}
                      >
                        {isMetroWin ? `+${item.deltaMin}m saved` : `${item.deltaMin}m`}
                      </div>
                      <div className="text-[9px] text-zinc-500 flex items-center justify-end gap-1">
                        {item.flipRainMm === 0
                          ? 'Already faster'
                          : item.flipRainMm !== null
                          ? `Flips @ ${item.flipRainMm} mm`
                          : 'Cab leads >15mm'}
                        <ArrowRight className="h-2.5 w-2.5" />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
