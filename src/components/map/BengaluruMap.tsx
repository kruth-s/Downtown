import { useEffect, useRef, useState } from 'react';
import maplibregl, { type GeoJSONSource, type Marker } from 'maplibre-gl';
import { Layers, Loader2, LocateFixed, MapPinPlus, Navigation, X } from 'lucide-react';
import {
  BENGALURU_CENTER,
  METRO_LINE_META,
  METRO_LINE_PATHS,
  METRO_STATIONS,
} from '@/data/bengaluruData';
import type { CommuteOption, MetroLineId, Place } from '@/types/commute';

export type MapPinMode = 'none' | 'origin' | 'destination';

interface BengaluruMapProps {
  origin: Place;
  destination: Place;
  selectedOption: CommuteOption | null;
  roadSource: 'osrm-live' | 'estimated';
  pinMode?: MapPinMode;
  isGeocodingPin?: boolean;
  onChangePinMode?: (mode: MapPinMode) => void;
  onMapPinSelect?: (coords: { lat: number; lng: number }, target: 'origin' | 'destination') => void;
  onPinDrag?: (coords: { lat: number; lng: number }, target: 'origin' | 'destination') => void;
  className?: string;
}

const DARK_STYLE_URL = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';

function buildMetroLinesGeoJSON() {
  const stationMap = new Map(METRO_STATIONS.map((s) => [s.id, s]));
  return {
    type: 'FeatureCollection' as const,
    features: (Object.entries(METRO_LINE_PATHS) as [MetroLineId, string[]][]).map(([line, ids]) => ({
      type: 'Feature' as const,
      properties: {
        line,
        color: METRO_LINE_META[line].color,
        name: METRO_LINE_META[line].name,
      },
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

function buildStationsGeoJSON() {
  return {
    type: 'FeatureCollection' as const,
    features: METRO_STATIONS.map((s) => ({
      type: 'Feature' as const,
      properties: {
        id: s.id,
        name: s.name,
        isInterchange: s.isInterchange ? 1 : 0,
        color: METRO_LINE_META[s.lines[0]].color,
      },
      geometry: {
        type: 'Point' as const,
        coordinates: [s.lng, s.lat],
      },
    })),
  };
}

function buildActiveRouteGeoJSON(option: CommuteOption | null) {
  if (!option) {
    return { type: 'FeatureCollection' as const, features: [] };
  }
  return {
    type: 'FeatureCollection' as const,
    features: option.legs.map((leg) => ({
      type: 'Feature' as const,
      properties: {
        id: leg.id,
        mode: leg.mode,
        color: leg.lineColor,
        label: leg.label,
        isWalk: leg.mode === 'walk' ? 1 : 0,
        isMetro: leg.mode === 'metro' ? 1 : 0,
      },
      geometry: {
        type: 'LineString' as const,
        coordinates:
          leg.geometry && leg.geometry.length >= 2
            ? leg.geometry
            : [leg.fromCoords, leg.toCoords],
      },
    })),
  };
}

function createPinEl(label: string, color: string, ringColor: string): HTMLDivElement {
  const wrap = document.createElement('div');
  wrap.className = 'flex flex-col items-center pointer-events-auto cursor-pointer';
  wrap.innerHTML = `
    <div style="
      background: rgba(8,10,17,0.92);
      border: 1px solid ${ringColor};
      color: #f8fafc;
      font-size: 10px;
      font-weight: 600;
      padding: 2px 7px;
      border-radius: 9999px;
      white-space: nowrap;
      box-shadow: 0 6px 18px rgba(0,0,0,0.65);
      margin-bottom: 4px;
      backdrop-filter: blur(8px);
    ">${label}</div>
    <div style="
      position: relative;
      width: 16px;
      height: 16px;
      border-radius: 9999px;
      background: ${color};
      border: 2.5px solid #090b12;
      box-shadow: 0 0 0 5px ${ringColor}, 0 0 20px ${color};
    "></div>
  `;
  return wrap;
}

function createTransferEl(name: string, color: string): HTMLDivElement {
  const el = document.createElement('div');
  el.innerHTML = `
    <div style="
      display:flex;align-items:center;gap:4px;
      background: rgba(12,14,24,0.94);
      border: 1px solid ${color};
      color: #e4e4e7;
      font-size: 9px;
      font-weight: 600;
      padding: 2px 6px;
      border-radius: 9999px;
      white-space: nowrap;
      box-shadow: 0 4px 12px rgba(0,0,0,0.6);
    ">
      <span style="width:6px;height:6px;border-radius:9999px;background:${color};display:inline-block"></span>
      ${name}
    </div>
  `;
  return el;
}

export function BengaluruMap({
  origin,
  destination,
  selectedOption,
  roadSource,
  pinMode = 'none',
  isGeocodingPin = false,
  onChangePinMode,
  onMapPinSelect,
  onPinDrag,
  className = '',
}: BengaluruMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<Marker[]>([]);
  const [mapReady, setMapReady] = useState(false);
  const [showMetroLayer, setShowMetroLayer] = useState(true);

  const pinModeRef = useRef<MapPinMode>(pinMode);
  const onMapPinSelectRef = useRef(onMapPinSelect);
  const onPinDragRef = useRef(onPinDrag);
  pinModeRef.current = pinMode;
  onMapPinSelectRef.current = onMapPinSelect;
  onPinDragRef.current = onPinDrag;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: DARK_STYLE_URL,
      center: BENGALURU_CENTER,
      zoom: 11.4,
      pitch: 24,
      bearing: -6,
      attributionControl: { compact: true },
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'bottom-right');

    const setupLayers = () => {
      if (map.getSource('metro-lines')) return;

      // Metro lines background network
      map.addSource('metro-lines', { type: 'geojson', data: buildMetroLinesGeoJSON() });
      map.addLayer({
        id: 'metro-lines-glow',
        type: 'line',
        source: 'metro-lines',
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 6,
          'line-opacity': 0.16,
          'line-blur': 4,
        },
        layout: { 'line-join': 'round', 'line-cap': 'round' },
      });
      map.addLayer({
        id: 'metro-lines-core',
        type: 'line',
        source: 'metro-lines',
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 2.2,
          'line-opacity': 0.45,
        },
        layout: { 'line-join': 'round', 'line-cap': 'round' },
      });

      // Stations
      map.addSource('metro-stations', { type: 'geojson', data: buildStationsGeoJSON() });
      map.addLayer({
        id: 'metro-stations-dot',
        type: 'circle',
        source: 'metro-stations',
        paint: {
          'circle-radius': ['case', ['==', ['get', 'isInterchange'], 1], 4.8, 2.7],
          'circle-color': '#0b0e18',
          'circle-stroke-width': 1.6,
          'circle-stroke-color': ['get', 'color'],
          'circle-opacity': 0.9,
        },
      });

      // Active route highlight layers
      map.addSource('active-route', { type: 'geojson', data: buildActiveRouteGeoJSON(selectedOption) });
      map.addLayer({
        id: 'active-route-glow',
        type: 'line',
        source: 'active-route',
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['case', ['==', ['get', 'isMetro'], 1], 13, 10],
          'line-opacity': 0.34,
          'line-blur': 6,
        },
        layout: { 'line-join': 'round', 'line-cap': 'round' },
      });
      map.addLayer({
        id: 'active-route-solid',
        type: 'line',
        source: 'active-route',
        filter: ['==', ['get', 'isWalk'], 0],
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['case', ['==', ['get', 'isMetro'], 1], 5.5, 4],
          'line-opacity': 0.96,
        },
        layout: { 'line-join': 'round', 'line-cap': 'round' },
      });
      map.addLayer({
        id: 'active-route-walk',
        type: 'line',
        source: 'active-route',
        filter: ['==', ['get', 'isWalk'], 1],
        paint: {
          'line-color': '#e2e8f0',
          'line-width': 3,
          'line-dasharray': [2, 2.5],
          'line-opacity': 0.9,
        },
        layout: { 'line-join': 'round', 'line-cap': 'round' },
      });

      // Click anywhere on map when pinMode is active
      map.on('click', (e) => {
        const mode = pinModeRef.current;
        if (mode !== 'none' && onMapPinSelectRef.current) {
          onMapPinSelectRef.current({ lat: e.lngLat.lat, lng: e.lngLat.lng }, mode);
        }
      });

      // Popup on station click (ignored while dropping a custom pin)
      map.on('click', 'metro-stations-dot', (e) => {
        if (pinModeRef.current !== 'none') return;
        const feat = e.features?.[0];
        if (!feat || feat.geometry.type !== 'Point') return;
        const coords = feat.geometry.coordinates as [number, number];
        const name = feat.properties?.name ?? 'Station';
        const interchange = feat.properties?.isInterchange === 1;
        new maplibregl.Popup({ closeButton: false, offset: 8 })
          .setLngLat(coords)
          .setHTML(
            `<div style="font-size:12px;font-weight:600;color:#fff">${name}</div>
             <div style="font-size:10px;color:#a1a1aa;margin-top:2px">${interchange ? 'Interchange Station · Namma Metro' : 'Namma Metro Station'}</div>`
          )
          .addTo(map);
      });

      map.on('mouseenter', 'metro-stations-dot', () => {
        if (pinModeRef.current === 'none') {
          map.getCanvas().style.cursor = 'pointer';
        }
      });
      map.on('mouseleave', 'metro-stations-dot', () => {
        map.getCanvas().style.cursor = pinModeRef.current !== 'none' ? 'crosshair' : '';
      });

      setMapReady(true);
    };

    map.on('load', setupLayers);
    map.on('error', () => {
      // Fallback gracefully if Carto tile style is blocked offline
      if (!mapReady && !map.getSource('metro-lines')) {
        setMapReady(false);
      }
    });

    mapRef.current = map;

    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update cursor + Escape cancel when pinMode changes
  useEffect(() => {
    const map = mapRef.current;
    if (map) {
      map.getCanvas().style.cursor = pinMode !== 'none' ? 'crosshair' : '';
    }
    if (pinMode === 'none') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onChangePinMode?.('none');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pinMode, onChangePinMode]);

  // Toggle background metro visibility
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const vis = showMetroLayer ? 'visible' : 'none';
    ['metro-lines-glow', 'metro-lines-core', 'metro-stations-dot'].forEach((id) => {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', vis);
    });
  }, [showMetroLayer, mapReady]);

  // Update active route geometry, draggable markers, and fit bounds
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const src = map.getSource('active-route') as GeoJSONSource | undefined;
    if (src) {
      src.setData(buildActiveRouteGeoJSON(selectedOption));
    }

    // Clear old markers
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    const canDrag = Boolean(onPinDragRef.current);

    // Origin & Destination markers (draggable for doorstep precision)
    const originEl = createPinEl(origin.shortName, '#10b981', 'rgba(16,185,129,0.28)');
    originEl.title = canDrag ? 'Drag to move Pickup pin' : origin.shortName;
    const originMarker = new maplibregl.Marker({
      element: originEl,
      anchor: 'bottom',
      draggable: canDrag,
    })
      .setLngLat([origin.lng, origin.lat])
      .addTo(map);
    if (canDrag) {
      originMarker.on('dragend', () => {
        const ll = originMarker.getLngLat();
        onPinDragRef.current?.({ lat: ll.lat, lng: ll.lng }, 'origin');
      });
    }

    const destEl = createPinEl(destination.shortName, '#a855f7', 'rgba(168,85,247,0.32)');
    destEl.title = canDrag ? 'Drag to move Drop pin' : destination.shortName;
    const destMarker = new maplibregl.Marker({
      element: destEl,
      anchor: 'bottom',
      draggable: canDrag,
    })
      .setLngLat([destination.lng, destination.lat])
      .addTo(map);
    if (canDrag) {
      destMarker.on('dragend', () => {
        const ll = destMarker.getLngLat();
        onPinDragRef.current?.({ lat: ll.lat, lng: ll.lng }, 'destination');
      });
    }

    markersRef.current.push(originMarker, destMarker);

    // Transfer station badges for hybrid routes
    if (selectedOption && selectedOption.kind === 'hybrid') {
      const seen = new Set<string>();
      selectedOption.legs.forEach((leg) => {
        if (leg.mode === 'metro') {
          if (!seen.has(leg.fromName)) {
            seen.add(leg.fromName);
            const m = new maplibregl.Marker({
              element: createTransferEl(leg.fromName, leg.lineColor),
              anchor: 'top',
              offset: [0, 8],
            })
              .setLngLat(leg.fromCoords)
              .addTo(map);
            markersRef.current.push(m);
          }
          if (!seen.has(leg.toName)) {
            seen.add(leg.toName);
            const m = new maplibregl.Marker({
              element: createTransferEl(leg.toName, leg.lineColor),
              anchor: 'top',
              offset: [0, 8],
            })
              .setLngLat(leg.toCoords)
              .addTo(map);
            markersRef.current.push(m);
          }
        }
      });
    }

    // Fit map bounds around active route
    const bounds = new maplibregl.LngLatBounds();
    bounds.extend([origin.lng, origin.lat]);
    bounds.extend([destination.lng, destination.lat]);
    selectedOption?.legs.forEach((l) => {
      l.geometry?.forEach((coord) => bounds.extend(coord));
    });
    map.fitBounds(bounds, {
      padding: { top: 72, bottom: 72, left: 56, right: 56 },
      maxZoom: 13.6,
      duration: 750,
    });
  }, [origin, destination, selectedOption, mapReady]);

  const handleRecenter = () => {
    const map = mapRef.current;
    if (!map) return;
    const bounds = new maplibregl.LngLatBounds();
    bounds.extend([origin.lng, origin.lat]);
    bounds.extend([destination.lng, destination.lat]);
    map.fitBounds(bounds, { padding: 70, maxZoom: 13.6, duration: 600 });
  };

  return (
    <div className={`relative overflow-hidden rounded-2xl border border-white/10 bg-[#080b13] ${className}`}>
      <div ref={containerRef} className="h-full w-full min-h-[420px]" />

      {/* Top-left floating route status pill */}
      <div className="pointer-events-none absolute left-3 top-3 right-16 flex flex-wrap items-center gap-2">
        <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-white/10 bg-[#090c15]/85 px-3 py-1.5 text-[11px] font-medium text-zinc-200 backdrop-blur-md">
          <span
            className={`h-2 w-2 rounded-full ${
              roadSource === 'osrm-live' ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'bg-amber-400'
            }`}
          />
          <span>{roadSource === 'osrm-live' ? 'OSRM Live Road Geometry' : 'Estimated BLR Corridor'}</span>
        </div>

        {selectedOption && (
          <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-violet-400/25 bg-[#090c15]/85 px-3 py-1.5 text-[11px] font-medium text-violet-100 backdrop-blur-md">
            <Navigation className="h-3 w-3 text-violet-300" />
            <span>{selectedOption.title}</span>
          </div>
        )}

        {isGeocodingPin && (
          <div className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-sky-400/35 bg-[#090c15]/90 px-3 py-1.5 text-[11px] font-medium text-sky-200 backdrop-blur-md">
            <Loader2 className="h-3 w-3 animate-spin" />
            <span>Resolving address…</span>
          </div>
        )}
      </div>

      {/* Active Pin-Drop Banner */}
      {pinMode !== 'none' && (
        <div className="pointer-events-auto absolute left-1/2 top-14 -translate-x-1/2 z-10 flex items-center gap-2 rounded-full border border-white/20 bg-[#0b0e18]/95 px-3.5 py-2 text-xs font-medium text-white shadow-2xl backdrop-blur-xl">
          <span
            className={`h-2 w-2 rounded-full animate-pulse ${
              pinMode === 'origin' ? 'bg-emerald-400' : 'bg-purple-400'
            }`}
          />
          <span>
            Click map to drop{' '}
            <strong className={pinMode === 'origin' ? 'text-emerald-300' : 'text-purple-300'}>
              {pinMode === 'origin' ? 'Pickup' : 'Drop'}
            </strong>{' '}
            pin
          </span>
          <button
            type="button"
            onClick={() => onChangePinMode?.('none')}
            className="ml-1 rounded-full p-0.5 text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
            aria-label="Cancel pin placement"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Top-right controls */}
      <div className="absolute right-3 top-3 flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => setShowMetroLayer((v) => !v)}
          title="Toggle Namma Metro lines"
          className={`flex h-9 w-9 items-center justify-center rounded-xl border backdrop-blur-md transition cursor-pointer ${
            showMetroLayer
              ? 'border-purple-400/40 bg-purple-500/20 text-purple-200'
              : 'border-white/10 bg-[#090c15]/85 text-zinc-400 hover:text-white'
          }`}
        >
          <Layers className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={handleRecenter}
          title="Fit route"
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#090c15]/85 text-zinc-300 backdrop-blur-md transition hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <LocateFixed className="h-4 w-4" />
        </button>

        {onChangePinMode && (
          <>
            <div className="h-px bg-white/10 my-0.5" />
            <button
              type="button"
              onClick={() => onChangePinMode(pinMode === 'origin' ? 'none' : 'origin')}
              title="Drop Pickup pin on map"
              className={`flex h-9 w-9 items-center justify-center rounded-xl border backdrop-blur-md transition cursor-pointer ${
                pinMode === 'origin'
                  ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100 shadow-[0_0_16px_rgba(16,185,129,0.4)]'
                  : 'border-emerald-400/25 bg-[#090c15]/85 text-emerald-300 hover:bg-emerald-500/15'
              }`}
            >
              <MapPinPlus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onChangePinMode(pinMode === 'destination' ? 'none' : 'destination')}
              title="Drop Destination pin on map"
              className={`flex h-9 w-9 items-center justify-center rounded-xl border backdrop-blur-md transition cursor-pointer ${
                pinMode === 'destination'
                  ? 'border-purple-400 bg-purple-500/25 text-purple-100 shadow-[0_0_16px_rgba(168,85,247,0.4)]'
                  : 'border-purple-400/25 bg-[#090c15]/85 text-purple-300 hover:bg-purple-500/15'
              }`}
            >
              <MapPinPlus className="h-4 w-4" />
            </button>
          </>
        )}
      </div>

      {/* Bottom-left Namma Metro + Mode legend */}
      <div className="pointer-events-auto absolute bottom-3 left-3 flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-[#090c15]/85 px-3 py-2 text-[10px] font-medium text-zinc-300 backdrop-blur-md">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#a855f7]" />
          Purple
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#10b981]" />
          Green
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#f59e0b]" />
          Yellow
        </span>
        <span className="h-3 w-px bg-white/10" />
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#facc15]" />
          Bike/Auto
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#f43f5e]" />
          Cab
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#22d3ee]" />
          Own Bike
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#f97316]" />
          Own Car
        </span>
      </div>
    </div>
  );
}
