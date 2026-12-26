import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Code2, Database, Plus, SlidersHorizontal, Sparkles } from 'lucide-react';
import { CopyButton, FlowButton, SpellBadge } from '@/components/ui/SpellUI';
import { MODEL_FEATURE_IMPORTANCE, SEED_CALIBRATION_SAMPLES } from '@/data/bengaluruData';
import { buildBecknPayload } from '@/lib/becknBuilder';
import { formatINR } from '@/lib/utils';
import type { CalibrationSample, CommuteOption, Place, RateCard, WeatherState } from '@/types/commute';

interface BecknCalibrationViewProps {
  origin: Place;
  destination: Place;
  options: CommuteOption[];
  weather: WeatherState;
  rateCard: RateCard;
  onChangeRateCard: (rc: RateCard) => void;
}

export function BecknCalibrationView({
  origin,
  destination,
  options,
  weather,
  rateCard,
  onChangeRateCard,
}: BecknCalibrationViewProps) {
  const [payloadTab, setPayloadTab] = useState<'on_search' | 'search'>('on_search');
  const [samples, setSamples] = useState<CalibrationSample[]>(SEED_CALIBRATION_SAMPLES);
  const [newDist, setNewDist] = useState('9.5');
  const [newFare, setNewFare] = useState('285');
  const [newProvider, setNewProvider] = useState<CalibrationSample['provider']>('uber');
  const [newHour, setNewHour] = useState('18');

  const { searchRequest, onSearchResponse } = useMemo(
    () => buildBecknPayload(origin, destination, options, weather),
    [origin, destination, options, weather]
  );

  const jsonText = JSON.stringify(
    payloadTab === 'on_search' ? onSearchResponse : searchRequest,
    null,
    2
  );

  // Live calibration metrics (MAE, RMSE, R^2)
  const metrics = useMemo(() => {
    const n = samples.length || 1;
    const absErrors = samples.map((s) => Math.abs(s.observedFareINR - s.predictedFareINR));
    const sqErrors = samples.map((s) => (s.observedFareINR - s.predictedFareINR) ** 2);
    const meanObs = samples.reduce((a, b) => a + b.observedFareINR, 0) / n;
    const ssTot = samples.reduce((a, b) => a + (b.observedFareINR - meanObs) ** 2, 0) || 1;
    const mae = absErrors.reduce((a, b) => a + b, 0) / n;
    const rmse = Math.sqrt(sqErrors.reduce((a, b) => a + b, 0) / n);
    const r2 = Math.max(0, 1 - sqErrors.reduce((a, b) => a + b, 0) / ssTot);
    return {
      mae: mae.toFixed(1),
      rmse: rmse.toFixed(1),
      r2: r2.toFixed(3),
    };
  }, [samples]);

  const handleAddSample = () => {
    const dist = Math.max(0.5, Number(newDist) || 8);
    const obs = Math.max(15, Number(newFare) || 200);
    const hr = Math.min(23, Math.max(0, Number(newHour) || 18));
    const isPeak = (hr >= 8 && hr <= 10) || (hr >= 17 && hr <= 20);
    const surge = isPeak ? 1.38 : 1.06;
    const predicted =
      newProvider === 'uber'
        ? Math.round((rateCard.uberGoBase + Math.max(0, dist - 1.5) * rateCard.uberGoPerKm) * surge)
        : newProvider === 'ola'
        ? Math.round((rateCard.olaMiniBase + Math.max(0, dist - 1.5) * rateCard.olaMiniPerKm) * surge)
        : newProvider === 'rapido'
        ? Math.round((rateCard.rapidoBikeBase + Math.max(0, dist - 1) * rateCard.rapidoBikePerKm) * (1 + (surge - 1) * 0.55))
        : Math.round((rateCard.autoBase + Math.max(0, dist - 2) * rateCard.autoPerKm) * (1 + (surge - 1) * 0.42));

    setSamples((prev) => [
      {
        id: `u-${Date.now()}`,
        routeLabel: `${origin.shortName} → ${destination.shortName}`,
        provider: newProvider,
        mode: newProvider === 'rapido' ? 'bike' : newProvider === 'namma-yatri' ? 'auto' : 'cab',
        distanceKm: dist,
        hour: hr,
        rainMm: weather.rainMmPerHr,
        observedFareINR: obs,
        predictedFareINR: predicted,
        timestamp: 'Just now',
      },
      ...prev,
    ]);
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
      {/* Left: Live ONDC / Beckn Protocol Payload Inspector */}
      <div className="glass-panel rounded-3xl overflow-hidden flex flex-col">
        <div className="border-b border-white/[0.08] p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <SpellBadge variant="amber">ONDC:TRV10 + TRV11</SpellBadge>
              <SpellBadge variant="purple">Beckn v2.0 Schema</SpellBadge>
            </div>
            <h2 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <Code2 className="h-4 w-4 text-violet-300" />
              Live Beckn Protocol Inspector
            </h2>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Generated dynamically for {origin.shortName} → {destination.shortName} (ready for Namma Yatri / ONDC sandbox BAP).
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-xl border border-white/10 bg-black/40 p-0.5 text-[11px]">
              <button
                onClick={() => setPayloadTab('on_search')}
                className={`rounded-lg px-2.5 py-1 font-mono cursor-pointer transition ${
                  payloadTab === 'on_search' ? 'bg-violet-500/25 text-violet-200' : 'text-zinc-400'
                }`}
              >
                on_search
              </button>
              <button
                onClick={() => setPayloadTab('search')}
                className={`rounded-lg px-2.5 py-1 font-mono cursor-pointer transition ${
                  payloadTab === 'search' ? 'bg-violet-500/25 text-violet-200' : 'text-zinc-400'
                }`}
              >
                search
              </button>
            </div>
            <CopyButton text={jsonText} label="JSON" />
          </div>
        </div>
        <div className="flex-1 bg-[#07090f] p-4 max-h-[540px] overflow-auto">
          <pre className="font-mono text-[11px] leading-relaxed text-emerald-200/90 whitespace-pre-wrap">
            {jsonText}
          </pre>
        </div>
      </div>

      {/* Right: Fare Model Calibration Workbench + Editable Rate Card */}
      <div className="space-y-6">
        {/* Metrics + Feature Importance */}
        <div className="glass-panel rounded-3xl p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <SpellBadge variant="sky" className="mb-1">
                <Sparkles className="h-3 w-3" />
                Dynamic Fare Calibration Model
              </SpellBadge>
              <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
                <Database className="h-4 w-4 text-sky-300" />
                XGBoost / Rate-Card Validation Metrics
              </h3>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 mb-5">
            <div className="rounded-2xl border border-white/[0.08] bg-black/30 p-3 text-center">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500">MAE</div>
              <div className="font-mono text-xl font-bold text-emerald-300">₹{metrics.mae}</div>
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-black/30 p-3 text-center">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500">RMSE</div>
              <div className="font-mono text-xl font-bold text-sky-300">₹{metrics.rmse}</div>
            </div>
            <div className="rounded-2xl border border-white/[0.08] bg-black/30 p-3 text-center">
              <div className="text-[10px] uppercase tracking-wider text-zinc-500">R² Fit</div>
              <div className="font-mono text-xl font-bold text-violet-300">{metrics.r2}</div>
            </div>
          </div>

          <div className="h-[190px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={MODEL_FEATURE_IMPORTANCE}
                layout="vertical"
                margin={{ top: 0, right: 16, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" horizontal={false} />
                <XAxis
                  type="number"
                  domain={[0, 0.5]}
                  tickFormatter={(v) => `${Math.round(v * 100)}%`}
                  stroke="#71717a"
                  tick={{ fill: '#a1a1aa', fontSize: 10 }}
                />
                <YAxis
                  type="category"
                  dataKey="feature"
                  width={168}
                  stroke="#71717a"
                  tick={{ fill: '#d4d4d8', fontSize: 10 }}
                />
                <Tooltip
                  formatter={(v: number) => [`${(v * 100).toFixed(0)}%`, 'Importance']}
                  contentStyle={{
                    backgroundColor: 'rgba(11,14,24,0.95)',
                    border: '1px solid rgba(255,255,255,0.12)',
                    borderRadius: '10px',
                    fontSize: '11px',
                  }}
                />
                <Bar dataKey="importance" radius={[0, 8, 8, 0]}>
                  {MODEL_FEATURE_IMPORTANCE.map((f) => (
                    <Cell key={f.feature} fill={f.color} fillOpacity={0.85} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Editable Rate Card */}
        <div className="glass-panel rounded-3xl p-5">
          <h3 className="font-display text-sm font-bold text-white flex items-center gap-2 mb-3">
            <SlidersHorizontal className="h-4 w-4 text-emerald-300" />
            Live Bengaluru Rate-Card Calibration
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <div className="flex justify-between mb-1.5 text-zinc-300">
                <span>Uber Go (₹/km)</span>
                <span className="font-mono text-rose-300">₹{rateCard.uberGoPerKm.toFixed(1)}</span>
              </div>
              <input
                type="range"
                min={14}
                max={28}
                step={0.5}
                value={rateCard.uberGoPerKm}
                onChange={(e) => onChangeRateCard({ ...rateCard, uberGoPerKm: Number(e.target.value) })}
                className="namma-slider"
              />
            </div>
            <div>
              <div className="flex justify-between mb-1.5 text-zinc-300">
                <span>Peak Surge Cap</span>
                <span className="font-mono text-amber-300">{rateCard.peakMultiplierCap.toFixed(2)}×</span>
              </div>
              <input
                type="range"
                min={1.2}
                max={2.8}
                step={0.05}
                value={rateCard.peakMultiplierCap}
                onChange={(e) =>
                  onChangeRateCard({ ...rateCard, peakMultiplierCap: Number(e.target.value) })
                }
                className="namma-slider"
              />
            </div>
            <div>
              <div className="flex justify-between mb-1.5 text-zinc-300">
                <span>Rain Surge Sensitivity</span>
                <span className="font-mono text-sky-300">{rateCard.rainBoostScale.toFixed(2)}×</span>
              </div>
              <input
                type="range"
                min={0}
                max={1.8}
                step={0.1}
                value={rateCard.rainBoostScale}
                onChange={(e) =>
                  onChangeRateCard({ ...rateCard, rainBoostScale: Number(e.target.value) })
                }
                className="namma-slider"
              />
            </div>
            <div>
              <div className="flex justify-between mb-1.5 text-zinc-300">
                <span>Karnataka Auto (₹/km)</span>
                <span className="font-mono text-emerald-300">₹{rateCard.autoPerKm.toFixed(1)}</span>
              </div>
              <input
                type="range"
                min={13}
                max={24}
                step={0.5}
                value={rateCard.autoPerKm}
                onChange={(e) => onChangeRateCard({ ...rateCard, autoPerKm: Number(e.target.value) })}
                className="namma-slider"
              />
            </div>
          </div>
        </div>

        {/* Log manual fare observation (student dataset collector) */}
        <div className="glass-panel rounded-3xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-sm font-bold text-white">
              Add Phone-Screenshot Fare Sample ({samples.length} rows)
            </h3>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
            <select
              value={newProvider}
              onChange={(e) => setNewProvider(e.target.value as CalibrationSample['provider'])}
              className="rounded-xl border border-white/12 bg-black/50 px-2.5 py-2 text-xs text-white focus:outline-none"
            >
              <option value="uber">Uber Go</option>
              <option value="ola">Ola Mini</option>
              <option value="namma-yatri">Namma Yatri</option>
              <option value="rapido">Rapido Bike</option>
            </select>
            <input
              type="number"
              step="0.1"
              value={newDist}
              onChange={(e) => setNewDist(e.target.value)}
              placeholder="km"
              className="rounded-xl border border-white/12 bg-black/50 px-2.5 py-2 text-xs font-mono text-white focus:outline-none"
            />
            <input
              type="number"
              value={newFare}
              onChange={(e) => setNewFare(e.target.value)}
              placeholder="Observed ₹"
              className="rounded-xl border border-white/12 bg-black/50 px-2.5 py-2 text-xs font-mono text-white focus:outline-none"
            />
            <input
              type="number"
              min={0}
              max={23}
              value={newHour}
              onChange={(e) => setNewHour(e.target.value)}
              placeholder="Hour (0-23)"
              className="rounded-xl border border-white/12 bg-black/50 px-2.5 py-2 text-xs font-mono text-white focus:outline-none"
            />
          </div>
          <FlowButton onClick={handleAddSample} className="w-full" accent="emerald">
            <Plus className="h-4 w-4" />
            Log Sample & Recompute MAE / R²
          </FlowButton>

          <div className="mt-4 max-h-[160px] overflow-y-auto space-y-1.5">
            {samples.slice(0, 6).map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between rounded-xl bg-white/[0.03] px-3 py-1.5 text-[11px]"
              >
                <span className="text-zinc-300 truncate">
                  {s.routeLabel} · <span className="text-zinc-500">{s.provider}</span>
                </span>
                <span className="font-mono shrink-0 ml-2">
                  <span className="text-white">{formatINR(s.observedFareINR)}</span>
                  <span className="text-zinc-500"> vs {formatINR(s.predictedFareINR)}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
