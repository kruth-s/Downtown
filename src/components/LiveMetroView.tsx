import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Clock,
  Crosshair,
  Database,
  Gauge,
  Globe,
  Layers,
  Map as MapIcon,
  Moon,
  Mountain,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Satellite,
  Sun,
  TrainFront,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { FlowButton, SpellBadge, TiltCard } from '@/components/ui/SpellUI';
import {
  METRO_LINE_META,
  METRO_LINE_PATHS,
  METRO_STATIONS,
} from '@/data/bengaluruData';
import {
  DEFAULT_TIMETABLES,
  SAMPLE_TIMETABLE_CSV,
  computeLiveTrains,
  formatClockFromSec,
  formatCountdown,
  parseTimetableImport,
  type CustomTripTiming,
  type LineTimetable,
  type LiveTrainState,
} from '@/lib/liveMetroEngine';
import { cn } from '@/lib/utils';
import type { MetroLineId } from '@/types/commute';

type MapStyleId = 'dark' | 'street' | 'light' | 'satellite' | 'hybrid' | 'terrain';

interface MapStyleOption {
  id: MapStyleId;
  label: string;
  icon: React.ReactNode;
  baseUrl: string;
  attribution: string;
  overlayUrl?: string;
  maxZoom: number;
  lightUI?: boolean;
  tileClassName?: string;
}

const MAP_STYLES: MapStyleOption[] = [
  {
    id: 'dark',
    label: 'Dark',
    icon: <Moon className="h-3.5 w-3.5" />,
    baseUrl: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
    tileClassName: 'dark-map-tiles',
  },
  {
    id: 'street',
    label: 'Normal',
    icon: <MapIcon className="h-3.5 w-3.5" />,
    baseUrl: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
    lightUI: true,
  },
  {
    id: 'light',
    label: 'Light',
    icon: <Sun className="h-3.5 w-3.5" />,
    baseUrl:
      'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    overlayUrl:
      'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
    maxZoom: 16,
    lightUI: true,
  },
  {
    id: 'satellite',
    label: 'Satellite',
    icon: <Satellite className="h-3.5 w-3.5" />,
    baseUrl:
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
    maxZoom: 18,
  },
  {
    id: 'hybrid',
    label: 'Hybrid',
    icon: <Globe className="h-3.5 w-3.5" />,
    baseUrl:
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    overlayUrl:
      'https://services.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
    maxZoom: 18,
  },
  {
    id: 'terrain',
    label: 'Terrain',
    icon: <Mountain className="h-3.5 w-3.5" />,
    baseUrl: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenTopoMap &copy; OSM',
    maxZoom: 17,
    lightUI: true,
  },
];

function getNowSecOfDay(): number {
  const now = new Date();
  return now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
}

function occupancyColor(pct: number): string {
  if (pct >= 80) return '#f43f5e';
  if (pct >= 58) return '#f59e0b';
  return '#10b981';
}

function buildTrainDivIcon(train: LiveTrainState, selected: boolean, isLightMap: boolean): L.DivIcon {
  const bg = selected ? '#0f172a' : isLightMap ? 'rgba(255,255,255,0.95)' : 'rgba(9,12,22,0.92)';
  const fg = selected ? '#ffffff' : isLightMap ? '#0f172a' : '#f8fafc';
  const size = selected ? 34 : 26;
  const ring = train.status === 'boarding' || selected;

  return L.divIcon({
    className: 'metro-train-icon',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `
      <div style="position:relative;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;cursor:pointer;">
        ${
          ring
            ? `<div class="animate-radar-ping" style="position:absolute;inset:0;border-radius:9999px;background:${train.color};opacity:0.45;"></div>`
            : ''
        }
        <div style="
          position:relative;
          width:${size - 4}px;
          height:${size - 4}px;
          border-radius:9999px;
          background:${bg};
          border:${selected ? '2.8px' : '2.2px'} solid ${train.color};
          box-shadow:0 4px 16px rgba(0,0,0,0.45), 0 0 ${selected ? '18px' : '8px'} ${train.color}88;
          display:flex;align-items:center;justify-content:center;
          transition:transform 0.25s ease;
        ">
          <div style="transform:rotate(${Math.round(train.bearingDeg)}deg);display:flex;align-items:center;justify-content:center;">
            <svg width="${selected ? 14 : 11}" height="${selected ? 14 : 11}" viewBox="0 0 24 24" fill="${train.color}" stroke="${fg}" stroke-width="1.2">
              <path d="M12 2L4.5 20.29l.71.71L12 18l6.79 3 .71-.71z"/>
            </svg>
          </div>
        </div>
        <div style="
          position:absolute;
          top:${size - 1}px;
          left:50%;
          transform:translateX(-50%);
          background:${bg};
          border:1px solid ${train.color};
          color:${fg};
          font-family:'JetBrains Mono',monospace;
          font-size:9px;
          font-weight:700;
          padding:0px 5px;
          border-radius:9999px;
          white-space:nowrap;
          box-shadow:0 2px 8px rgba(0,0,0,0.45);
          line-height:14px;
        ">${train.code}</div>
      </div>
    `,
  });
}

export function LiveMetroView() {
  const [mapStyle, setMapStyle] = useState<MapStyleId>('dark');
  const [layerMenuOpen, setLayerMenuOpen] = useState(true);
  const [lineFilter, setLineFilter] = useState<'all' | MetroLineId>('all');
  const [showStationLabels, setShowStationLabels] = useState(true);
  const [followSelected, setFollowSelected] = useState(false);

  // Simulation clock & playback controls
  const [simSec, setSimSec] = useState<number>(() => {
    const now = getNowSecOfDay();
    // If opened past metro operating hours, default to lively 18:45 evening rush so map has rich activity!
    if (now < 5.2 * 3600 || now > 23.2 * 3600) return 18 * 3600 + 45 * 60;
    return now;
  });
  const [isPlaying, setIsPlaying] = useState(true);
  const [speedMultiplier, setSpeedMultiplier] = useState<1 | 5 | 20>(5);

  // Timetables & custom user data importer
  const [timetables, setTimetables] = useState<Record<MetroLineId, LineTimetable>>(DEFAULT_TIMETABLES);
  const [customTrips, setCustomTrips] = useState<CustomTripTiming[]>([]);
  const [showImporter, setShowImporter] = useState(false);
  const [importText, setImportText] = useState(SAMPLE_TIMETABLE_CSV);
  const [importStatus, setImportStatus] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const [selectedTrainId, setSelectedTrainId] = useState<string | null>(null);
  const [selectedStationId, setSelectedStationId] = useState<string | null>(null);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseLayerRef = useRef<L.TileLayer | null>(null);
  const overlayLayerRef = useRef<L.TileLayer | null>(null);
  const linesLayerRef = useRef<L.LayerGroup | null>(null);
  const stationsLayerRef = useRef<L.LayerGroup | null>(null);
  const trainsLayerRef = useRef<L.LayerGroup | null>(null);
  const trainMarkersRef = useRef<Map<string, L.Marker>>(new Map());

  const activeStyle = useMemo(
    () => MAP_STYLES.find((s) => s.id === mapStyle) ?? MAP_STYLES[0],
    [mapStyle]
  );

  // Smooth ticking live simulation loop
  useEffect(() => {
    if (!isPlaying) return;
    const interval = window.setInterval(() => {
      setSimSec((prev) => (prev + speedMultiplier) % 86400);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isPlaying, speedMultiplier]);

  // Compute all active trains at current clock
  const allTrains = useMemo(
    () => computeLiveTrains({ simSecOfDay: simSec, timetables, customTrips }),
    [simSec, timetables, customTrips]
  );

  const visibleTrains = useMemo(
    () => (lineFilter === 'all' ? allTrains : allTrains.filter((t) => t.line === lineFilter)),
    [allTrains, lineFilter]
  );

  const selectedTrain = useMemo(
    () => allTrains.find((t) => t.id === selectedTrainId) ?? null,
    [allTrains, selectedTrainId]
  );

  // Auto-select first moving train if none selected for rich first impression
  useEffect(() => {
    if (!selectedTrainId && allTrains.length > 0) {
      const purple = allTrains.find((t) => t.line === 'purple' && t.status === 'moving');
      setSelectedTrainId((purple ?? allTrains[0]).id);
    }
  }, [allTrains, selectedTrainId]);

  // Next arriving trains at any clicked station
  const stationArrivals = useMemo(() => {
    if (!selectedStationId) return [];
    const list: { train: LiveTrainState; etaSec: number; etaClock: string }[] = [];
    for (const train of allTrains) {
      const match = train.upcomingStops.find((s) => s.station.id === selectedStationId);
      if (match) list.push({ train, etaSec: match.etaSec, etaClock: match.etaClock });
    }
    return list.sort((a, b) => a.etaSec - b.etaSec).slice(0, 6);
  }, [allTrains, selectedStationId]);

  const selectedStationObj = useMemo(
    () => METRO_STATIONS.find((s) => s.id === selectedStationId) ?? null,
    [selectedStationId]
  );

  // 1. Initialize Leaflet Map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [12.968, 77.605],
      zoom: 12,
      zoomControl: false,
      preferCanvas: true,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    linesLayerRef.current = L.layerGroup().addTo(map);
    stationsLayerRef.current = L.layerGroup().addTo(map);
    trainsLayerRef.current = L.layerGroup().addTo(map);

    mapRef.current = map;

    return () => {
      trainMarkersRef.current.clear();
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // 2. Swap Tile Layer when Map Style changes (Dark / Normal / Light / Satellite / Hybrid / Terrain)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (baseLayerRef.current) {
      map.removeLayer(baseLayerRef.current);
      baseLayerRef.current = null;
    }
    if (overlayLayerRef.current) {
      map.removeLayer(overlayLayerRef.current);
      overlayLayerRef.current = null;
    }

    const base = L.tileLayer(activeStyle.baseUrl, {
      maxZoom: activeStyle.maxZoom,
      attribution: activeStyle.attribution,
      className: activeStyle.tileClassName ?? '',
    }).addTo(map);
    base.bringToBack();
    baseLayerRef.current = base;

    if (activeStyle.overlayUrl) {
      const ov = L.tileLayer(activeStyle.overlayUrl, {
        maxZoom: activeStyle.maxZoom,
        opacity: 0.9,
      }).addTo(map);
      ov.bringToFront();
      overlayLayerRef.current = ov;
    }
  }, [activeStyle]);

  // 3. Draw Metro Lines & Clickable Stations
  useEffect(() => {
    const linesGroup = linesLayerRef.current;
    const stationsGroup = stationsLayerRef.current;
    if (!linesGroup || !stationsGroup) return;

    linesGroup.clearLayers();
    stationsGroup.clearLayers();

    const stationMap = new Map(METRO_STATIONS.map((s) => [s.id, s]));

    (Object.entries(METRO_LINE_PATHS) as [MetroLineId, string[]][]).forEach(([line, ids]) => {
      const dimmed = lineFilter !== 'all' && lineFilter !== line;
      const latLngs: [number, number][] = ids
        .map((id) => stationMap.get(id))
        .filter(Boolean)
        .map((s) => [s!.lat, s!.lng]);
      const color = METRO_LINE_META[line].color;

      // Soft outer glow casing
      L.polyline(latLngs, {
        color,
        weight: dimmed ? 4 : 9,
        opacity: dimmed ? 0.08 : 0.28,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(linesGroup);

      // Crisp inner rail line
      L.polyline(latLngs, {
        color,
        weight: dimmed ? 2 : 4,
        opacity: dimmed ? 0.28 : 0.95,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(linesGroup);
    });

    METRO_STATIONS.forEach((st) => {
      const matchesFilter = lineFilter === 'all' || st.lines.includes(lineFilter);
      const color = METRO_LINE_META[st.lines[0]].color;
      const circle = L.circleMarker([st.lat, st.lng], {
        radius: st.isInterchange ? 6.5 : 4.2,
        fillColor: activeStyle.lightUI ? '#ffffff' : '#090c15',
        color,
        weight: st.isInterchange ? 2.6 : 1.8,
        opacity: matchesFilter ? 0.98 : 0.25,
        fillOpacity: matchesFilter ? 1 : 0.2,
      });

      circle.on('click', () => {
        setSelectedStationId(st.id);
      });

      circle.bindTooltip(st.shortName, {
        direction: 'top',
        offset: [0, -6],
        permanent: Boolean(showStationLabels && st.isInterchange && matchesFilter),
        opacity: 0.92,
      });

      circle.addTo(stationsGroup);
    });
  }, [lineFilter, showStationLabels, activeStyle.lightUI]);

  // 4. Update Live Moving Train Markers smoothly (reuse markers instead of recreating!)
  useEffect(() => {
    const group = trainsLayerRef.current;
    const map = mapRef.current;
    if (!group || !map) return;

    const activeIds = new Set(visibleTrains.map((t) => t.id));
    // Remove trains that left service or got filtered out
    trainMarkersRef.current.forEach((marker, id) => {
      if (!activeIds.has(id)) {
        group.removeLayer(marker);
        trainMarkersRef.current.delete(id);
      }
    });

    visibleTrains.forEach((train) => {
      const isSelected = train.id === selectedTrainId;
      const existing = trainMarkersRef.current.get(train.id);
      const icon = buildTrainDivIcon(train, isSelected, Boolean(activeStyle.lightUI));

      if (existing) {
        existing.setLatLng([train.lat, train.lng]);
        existing.setIcon(icon);
        existing.setZIndexOffset(isSelected ? 1000 : 100);
      } else {
        const marker = L.marker([train.lat, train.lng], {
          icon,
          zIndexOffset: isSelected ? 1000 : 100,
        });
        marker.on('click', () => {
          setSelectedTrainId(train.id);
          setSelectedStationId(null);
        });
        marker.addTo(group);
        trainMarkersRef.current.set(train.id, marker);
      }
    });

    if (followSelected && selectedTrain) {
      map.panTo([selectedTrain.lat, selectedTrain.lng], { animate: true, duration: 0.55 });
    }
  }, [visibleTrains, selectedTrainId, activeStyle.lightUI, followSelected, selectedTrain]);

  const handleApplyImport = () => {
    const result = parseTimetableImport(importText);
    if (result.error) {
      setImportStatus({ type: 'err', msg: result.error });
      return;
    }
    setCustomTrips(result.trips);
    setImportStatus({
      type: 'ok',
      msg: `Loaded ${result.trips.length} custom scheduled train trips!`,
    });
    // Jump clock near first custom departure so user sees them immediately!
    const earliest = Math.min(...result.trips.map((t) => t.departureSec));
    setSimSec(earliest + 420); // 7 min after first departure so trains are in mid-corridor
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const txt = String(reader.result ?? '');
      setImportText(txt);
      const res = parseTimetableImport(txt);
      if (res.error) {
        setImportStatus({ type: 'err', msg: res.error });
      } else {
        setCustomTrips(res.trips);
        setImportStatus({ type: 'ok', msg: `Imported ${res.trips.length} trips from ${file.name}` });
      }
    };
    reader.readAsText(file);
  };

  const lineCounts = useMemo(() => {
    return {
      purple: allTrains.filter((t) => t.line === 'purple').length,
      green: allTrains.filter((t) => t.line === 'green').length,
      yellow: allTrains.filter((t) => t.line === 'yellow').length,
    };
  }, [allTrains]);

  return (
    <div className="space-y-6">
      {/* Header Telemetry Bar */}
      <TiltCard maxTilt={0.8} className="glass-panel rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1.5">
              <SpellBadge variant="emerald">
                <Radio className="h-3 w-3 animate-pulse" />
                Leaflet Multi-Layer Radar
              </SpellBadge>
              <SpellBadge variant="purple">
                {allTrains.length} Active Trains
              </SpellBadge>
              {customTrips.length > 0 && (
                <SpellBadge variant="amber">Custom Timetable ({customTrips.length})</SpellBadge>
              )}
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
              Live Bengaluru Namma Metro Tracker
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 mt-1">
              Click any moving train to inspect live speed, coach crowding &amp; exact{' '}
              <strong className="text-zinc-200">next-station ETAs</strong>. Switch map views like Google Maps — Dark, Normal, Light, Satellite, Hybrid &amp; Terrain.
            </p>
          </div>

          {/* Clock + Playback Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-xl border border-white/15 bg-black/55 px-3 py-2 font-mono text-sm font-bold text-emerald-300">
              <Clock className="h-4 w-4 text-emerald-400" />
              <span>{formatClockFromSec(simSec)} IST</span>
            </div>

            <button
              type="button"
              onClick={() => setIsPlaying((v) => !v)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer',
                isPlaying
                  ? 'border-amber-400/40 bg-amber-500/20 text-amber-100'
                  : 'border-emerald-400/40 bg-emerald-500/20 text-emerald-100'
              )}
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>

            <div className="flex rounded-xl border border-white/12 bg-black/45 p-0.5 text-[11px] font-mono">
              {([1, 5, 20] as const).map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => setSpeedMultiplier(sp)}
                  className={cn(
                    'rounded-lg px-2 py-1 transition cursor-pointer',
                    speedMultiplier === sp
                      ? 'bg-violet-500/30 text-violet-100 font-bold'
                      : 'text-zinc-400 hover:text-zinc-200'
                  )}
                >
                  {sp}×
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowImporter((v) => !v)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition cursor-pointer',
                showImporter
                  ? 'border-violet-400/50 bg-violet-500/25 text-violet-100'
                  : 'border-white/12 bg-white/[0.05] text-zinc-200 hover:bg-white/[0.1]'
              )}
            >
              <Database className="h-3.5 w-3.5" />
              <span>Timings Data</span>
            </button>
          </div>
        </div>

        {/* Line Filter & Time Scrubber */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-white/[0.08] pt-3.5">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: `All (${allTrains.length})`, dot: '#e4e4e7' },
                { id: 'purple', label: `Purple (${lineCounts.purple})`, dot: '#a855f7' },
                { id: 'green', label: `Green (${lineCounts.green})`, dot: '#10b981' },
                { id: 'yellow', label: `Yellow (${lineCounts.yellow})`, dot: '#f59e0b' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setLineFilter(item.id)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition cursor-pointer',
                  lineFilter === item.id
                    ? 'border-white/25 bg-white/[0.12] text-white'
                    : 'border-white/10 bg-white/[0.03] text-zinc-400 hover:text-zinc-200'
                )}
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.dot }} />
                {item.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setShowStationLabels((v) => !v)}
              className={cn(
                'rounded-full border px-3 py-1 text-[11px] font-medium transition cursor-pointer',
                showStationLabels
                  ? 'border-violet-400/35 bg-violet-500/15 text-violet-200'
                  : 'border-white/10 bg-white/[0.03] text-zinc-500'
              )}
            >
              Labels {showStationLabels ? 'On' : 'Off'}
            </button>
          </div>

          <div className="flex items-center gap-3 min-w-[220px] flex-1 max-w-xs">
            <span className="text-[10px] uppercase tracking-wider text-zinc-500 shrink-0">
              Scrub Day
            </span>
            <input
              type="range"
              min={5 * 3600}
              max={23 * 3600 + 30 * 60}
              step={60}
              value={Math.min(23 * 3600 + 30 * 60, Math.max(5 * 3600, simSec))}
              onChange={(e) => setSimSec(Number(e.target.value))}
              className="namma-slider"
            />
          </div>
        </div>
      </TiltCard>

      {/* Collapsible Custom Timetable / Schedule Importer */}
      {showImporter && (
        <div className="glass-panel rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                <Upload className="h-4 w-4 text-emerald-300" />
                Plug In Your Own BMRCL Timings (CSV / JSON)
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Paste or upload exact departure timings (<code className="font-mono">trainId,line,direction,departure</code>) — lines without custom rows stay driven by the live headway simulator below.
              </p>
            </div>
            <button
              onClick={() => setShowImporter(false)}
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Import Box */}
            <div className="space-y-3">
              <textarea
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                rows={7}
                className="w-full rounded-2xl border border-white/12 bg-black/55 p-3 font-mono text-xs text-emerald-200 focus:border-emerald-400/50 focus:outline-none"
                placeholder="Paste CSV or JSON timetable..."
              />
              <div className="flex flex-wrap items-center gap-2">
                <FlowButton onClick={handleApplyImport} accent="emerald">
                  <TrainFront className="h-3.5 w-3.5" />
                  Apply Timings to Map
                </FlowButton>
                <label className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-white/[0.12] cursor-pointer">
                  <Upload className="h-3.5 w-3.5" />
                  <span>Upload CSV/JSON</span>
                  <input
                    type="file"
                    accept=".csv,.json,.txt"
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
                {customTrips.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setCustomTrips([]);
                      setImportStatus({ type: 'ok', msg: 'Reset to live headway simulation.' });
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-zinc-300 hover:bg-white/[0.08] cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset Default
                  </button>
                )}
              </div>
              {importStatus && (
                <div
                  className={cn(
                    'rounded-xl border px-3 py-2 text-xs',
                    importStatus.type === 'ok'
                      ? 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200'
                      : 'border-rose-400/30 bg-rose-500/15 text-rose-200'
                  )}
                >
                  {importStatus.msg}
                </div>
              )}
            </div>

            {/* Live Line Headway Sliders */}
            <div className="space-y-3">
              {(['purple', 'green', 'yellow'] as MetroLineId[]).map((line) => {
                const tt = timetables[line];
                const meta = METRO_LINE_META[line];
                return (
                  <div
                    key={line}
                    className="rounded-2xl border border-white/10 bg-black/35 p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-white flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: meta.color }} />
                        {meta.name}
                      </span>
                      <span className="font-mono text-[11px] text-zinc-400">
                        {tt.firstTrainTime} – {tt.lastTrainTime}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-3 text-[11px]">
                      <div>
                        <div className="flex justify-between text-zinc-400 mb-1">
                          <span>Headway</span>
                          <span className="font-mono text-white">{Math.round(tt.peakHeadwaySec / 60)}m</span>
                        </div>
                        <input
                          type="range"
                          min={180}
                          max={900}
                          step={30}
                          value={tt.peakHeadwaySec}
                          onChange={(e) =>
                            setTimetables((prev) => ({
                              ...prev,
                              [line]: { ...prev[line], peakHeadwaySec: Number(e.target.value) },
                            }))
                          }
                          className="namma-slider"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-zinc-400 mb-1">
                          <span>Dwell</span>
                          <span className="font-mono text-white">{tt.dwellSec}s</span>
                        </div>
                        <input
                          type="range"
                          min={15}
                          max={60}
                          step={1}
                          value={tt.dwellSec}
                          onChange={(e) =>
                            setTimetables((prev) => ({
                              ...prev,
                              [line]: { ...prev[line], dwellSec: Number(e.target.value) },
                            }))
                          }
                          className="namma-slider"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-zinc-400 mb-1">
                          <span>Speed</span>
                          <span className="font-mono text-white">{tt.avgSpeedKmh}</span>
                        </div>
                        <input
                          type="range"
                          min={24}
                          max={65}
                          step={1}
                          value={tt.avgSpeedKmh}
                          onChange={(e) =>
                            setTimetables((prev) => ({
                              ...prev,
                              [line]: { ...prev[line], avgSpeedKmh: Number(e.target.value) },
                            }))
                          }
                          className="namma-slider"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Main Split: Leaflet Multi-Layer Map (Left) + Live Train ETA Drawer (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 relative overflow-hidden rounded-3xl border border-white/15 bg-[#070a12] shadow-2xl">
          <div ref={mapContainerRef} className="h-[540px] lg:h-[660px] w-full z-0" />

          {/* Google Maps-style Floating Layer Switcher */}
          <div className="absolute left-3 top-3 z-[500] flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setLayerMenuOpen((v) => !v)}
              className="inline-flex w-fit items-center gap-1.5 rounded-xl border border-white/15 bg-[#0a0d17]/90 px-3 py-2 text-xs font-semibold text-white shadow-xl backdrop-blur-md hover:bg-[#12182b] cursor-pointer"
            >
              <Layers className="h-3.5 w-3.5 text-violet-300" />
              <span>Map: {activeStyle.label}</span>
            </button>

            {layerMenuOpen && (
              <div className="flex flex-wrap gap-1.5 max-w-[340px] rounded-2xl border border-white/15 bg-[#090c15]/90 p-1.5 shadow-2xl backdrop-blur-xl">
                {MAP_STYLES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setMapStyle(st.id)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-medium transition cursor-pointer',
                      mapStyle === st.id
                        ? 'border-violet-400/60 bg-violet-500/25 text-white shadow-[0_0_12px_rgba(168,85,247,0.35)]'
                        : 'border-white/[0.06] bg-white/[0.04] text-zinc-300 hover:bg-white/[0.1] hover:text-white'
                    )}
                  >
                    {st.icon}
                    <span>{st.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Live Follow Selected Train Button */}
          {selectedTrain && (
            <button
              type="button"
              onClick={() => {
                setFollowSelected((v) => !v);
                mapRef.current?.setView([selectedTrain.lat, selectedTrain.lng], 14, { animate: true });
              }}
              className={cn(
                'absolute right-3 top-3 z-[500] inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold shadow-xl backdrop-blur-md transition cursor-pointer',
                followSelected
                  ? 'border-emerald-400/50 bg-emerald-500/25 text-emerald-100'
                  : 'border-white/15 bg-[#0a0d17]/90 text-zinc-200 hover:text-white'
              )}
            >
              <Crosshair className="h-3.5 w-3.5" />
              <span>{followSelected ? `Following ${selectedTrain.code}` : `Track ${selectedTrain.code}`}</span>
            </button>
          )}
        </div>

        {/* Right Telemetry Panel: Selected Train OR Selected Station */}
        <div className="lg:col-span-4 space-y-4">
          {selectedStationObj && (
            <div className="glass-panel rounded-3xl overflow-hidden border border-sky-400/25">
              <div className="flex items-start justify-between border-b border-white/[0.08] bg-sky-500/10 p-4">
                <div>
                  <SpellBadge variant="sky" className="mb-1">Station Arrivals Board</SpellBadge>
                  <h3 className="font-display text-base font-bold text-white">
                    {selectedStationObj.name}
                  </h3>
                </div>
                <button
                  onClick={() => setSelectedStationId(null)}
                  className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="divide-y divide-white/[0.06] max-h-[240px] overflow-y-auto">
                {stationArrivals.length === 0 ? (
                  <div className="p-4 text-xs text-zinc-500">
                    No active trains approaching this station right now.
                  </div>
                ) : (
                  stationArrivals.map(({ train, etaSec, etaClock }) => (
                    <button
                      key={`${train.id}-${etaClock}`}
                      onClick={() => {
                        setSelectedTrainId(train.id);
                        setSelectedStationId(null);
                      }}
                      className="flex w-full items-center justify-between px-4 py-2.5 text-left hover:bg-white/[0.05] cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="font-mono text-xs font-bold px-1.5 py-0.5 rounded"
                            style={{ backgroundColor: `${train.color}25`, color: train.color }}
                          >
                            {train.code}
                          </span>
                          <span className="text-xs text-zinc-200 truncate">
                            → {train.headsign}
                          </span>
                        </div>
                        <div className="text-[10px] font-mono text-zinc-500 mt-0.5">
                          Arrives {etaClock}
                        </div>
                      </div>
                      <span className="font-mono text-xs font-bold text-emerald-300 shrink-0">
                        {etaSec <= 5 ? 'NOW' : formatCountdown(etaSec)}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          {selectedTrain ? (
            <div className="glass-panel rounded-3xl overflow-hidden">
              {/* Train Header */}
              <div
                className="p-4 sm:p-5 border-b border-white/[0.08]"
                style={{
                  background: `linear-gradient(135deg, ${selectedTrain.color}26 0%, rgba(10,13,22,0.85) 75%)`,
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span
                        className="rounded-md px-2 py-0.5 font-mono text-xs font-bold text-white"
                        style={{ backgroundColor: selectedTrain.color }}
                      >
                        {selectedTrain.code}
                      </span>
                      <span className="text-xs font-semibold text-zinc-200">
                        {selectedTrain.lineName}
                      </span>
                    </div>
                    <h3 className="font-display text-base font-bold text-white leading-tight">
                      To {selectedTrain.headsign}
                    </h3>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      From {selectedTrain.originName}
                    </p>
                  </div>
                  <SpellBadge
                    variant={
                      selectedTrain.status === 'boarding'
                        ? 'amber'
                        : selectedTrain.status === 'approaching'
                        ? 'sky'
                        : 'emerald'
                    }
                  >
                    {selectedTrain.status === 'boarding'
                      ? `Boarding (${selectedTrain.dwellRemainingSec}s)`
                      : selectedTrain.status === 'approaching'
                      ? 'Approaching'
                      : 'In Transit'}
                  </SpellBadge>
                </div>

                {/* Speed + Occupancy + Progress */}
                <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-black/40 border border-white/[0.08] py-2">
                    <div className="flex items-center justify-center gap-1 text-[10px] text-zinc-400">
                      <Gauge className="h-3 w-3 text-sky-300" />
                      Speed
                    </div>
                    <div className="font-mono text-sm font-bold text-white mt-0.5">
                      {selectedTrain.speedKmh} km/h
                    </div>
                  </div>
                  <div className="rounded-xl bg-black/40 border border-white/[0.08] py-2">
                    <div className="flex items-center justify-center gap-1 text-[10px] text-zinc-400">
                      <Users className="h-3 w-3 text-amber-300" />
                      Load
                    </div>
                    <div
                      className="font-mono text-sm font-bold mt-0.5"
                      style={{ color: occupancyColor(selectedTrain.occupancyPct) }}
                    >
                      {selectedTrain.occupancyPct}%
                    </div>
                  </div>
                  <div className="rounded-xl bg-black/40 border border-white/[0.08] py-2">
                    <div className="text-[10px] text-zinc-400">Progress</div>
                    <div className="font-mono text-sm font-bold text-violet-300 mt-0.5">
                      {selectedTrain.progressPct}%
                    </div>
                  </div>
                </div>

                {/* 6-Coach Crowding Strip */}
                <div className="mt-3">
                  <div className="flex items-center justify-between text-[10px] text-zinc-400 mb-1">
                    <span>Coach Crowding (C1 Front → C6 Rear)</span>
                    <span className="font-mono text-zinc-500">Live est.</span>
                  </div>
                  <div className="grid grid-cols-6 gap-1">
                    {selectedTrain.coachLoads.map((load, idx) => (
                      <div
                        key={idx}
                        className="rounded-md border border-white/10 bg-black/45 p-1 text-center"
                      >
                        <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden mb-1">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${load}%`,
                              backgroundColor: occupancyColor(load),
                            }}
                          />
                        </div>
                        <div className="font-mono text-[9px] text-zinc-300">C{idx + 1}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Live Upcoming Station ETAs */}
              <div className="p-4">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-xs font-display font-bold text-white">
                    Upcoming Stations &amp; Live ETA
                  </span>
                  <span className="font-mono text-[10px] text-zinc-500">
                    Next {selectedTrain.upcomingStops.length} stops
                  </span>
                </div>
                <div className="space-y-1.5 max-h-[300px] overflow-y-auto pr-1">
                  {selectedTrain.upcomingStops.map((stop, idx) => (
                    <button
                      key={stop.station.id}
                      type="button"
                      onClick={() => {
                        setSelectedStationId(stop.station.id);
                        mapRef.current?.setView([stop.station.lat, stop.station.lng], 14, {
                          animate: true,
                        });
                      }}
                      className={cn(
                        'flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition cursor-pointer',
                        idx === 0
                          ? 'border-emerald-400/35 bg-emerald-500/12'
                          : 'border-white/[0.06] bg-white/[0.03] hover:bg-white/[0.07]'
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{
                            backgroundColor: idx === 0 ? selectedTrain.color : 'rgba(255,255,255,0.2)',
                            boxShadow: idx === 0 ? `0 0 10px ${selectedTrain.color}` : undefined,
                          }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">
                            {stop.station.name}
                          </div>
                          <div className="text-[10px] font-mono text-zinc-400">
                            {stop.isCurrentStop
                              ? 'Currently at platform'
                              : `${stop.distanceKm.toFixed(1)} km · ${stop.etaClock}`}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0 font-mono">
                        <div
                          className={cn(
                            'text-xs font-bold',
                            idx === 0 ? 'text-emerald-300' : 'text-zinc-200'
                          )}
                        >
                          {stop.isCurrentStop ? 'BOARDING' : formatCountdown(stop.etaSec)}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="glass-panel rounded-3xl p-6 text-center text-xs text-zinc-400">
              Click any moving train on the map to inspect live speed, coach crowding, and station ETAs.
            </div>
          )}

          {/* Quick Active Fleet Selector */}
          <div className="glass-panel rounded-3xl p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-display font-bold text-white">
                Active Trains ({visibleTrains.length})
              </span>
              <span className="text-[10px] text-zinc-500">Tap to jump</span>
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-[110px] overflow-y-auto">
              {visibleTrains.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setSelectedTrainId(t.id);
                    mapRef.current?.setView([t.lat, t.lng], 13.5, { animate: true });
                  }}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-mono text-[10px] font-bold transition cursor-pointer',
                    selectedTrainId === t.id
                      ? 'bg-white/15 text-white'
                      : 'bg-black/40 text-zinc-300 hover:bg-white/[0.08]'
                  )}
                  style={{
                    borderColor: selectedTrainId === t.id ? t.color : `${t.color}44`,
                  }}
                >
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: t.color }} />
                  {t.code}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
