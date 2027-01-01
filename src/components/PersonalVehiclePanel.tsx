import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bike,
  Car,
  ChevronDown,
  Fuel,
  ParkingSquare,
  RotateCcw,
  Zap,
} from 'lucide-react';
import { SpellBadge } from '@/components/ui/SpellUI';
import { getParkingFeeForPlace } from '@/data/bengaluruData';
import { cn, formatCO2, formatINR } from '@/lib/utils';
import type { CommuteOption, PersonalVehicleConfig, Place } from '@/types/commute';

interface PersonalVehiclePanelProps {
  config: PersonalVehicleConfig;
  onChange: (next: PersonalVehicleConfig) => void;
  destination: Place;
  bestHybrid: CommuteOption | undefined;
  ownCar: CommuteOption | undefined;
  ownBike: CommuteOption | undefined;
  isRaining: boolean;
}

export function PersonalVehiclePanel({
  config,
  onChange,
  destination,
  bestHybrid,
  ownCar,
  ownBike,
  isRaining,
}: PersonalVehiclePanelProps) {
  const [open, setOpen] = useState(false);
  const destParking = getParkingFeeForPlace(destination.id);

  const carVerdict =
    config.enabled && ownCar && bestHybrid
      ? (() => {
          const delta = ownCar.totalCostINR - bestHybrid.totalCostINR;
          const co2Delta = ownCar.totalCo2Grams - bestHybrid.totalCo2Grams;
          if (delta > 15) {
            return {
              tone: 'emerald' as const,
              text: `Leave car home: Metro Split saves ${formatINR(delta)}${co2Delta > 100 ? ` & ${formatCO2(co2Delta)}` : ''}`,
            };
          }
          if (delta < -10) {
            return {
              tone: 'amber' as const,
              text: `Driving is ${formatINR(Math.abs(delta))} cheaper than Metro Split today`,
            };
          }
          return {
            tone: 'neutral' as const,
            text: `Car and Metro Split are within ${formatINR(Math.abs(delta))} — check travel time`,
          };
        })()
      : null;

  const bikeVerdict =
    config.enabled && ownBike && bestHybrid
      ? (() => {
          const delta = ownBike.totalCostINR - bestHybrid.totalCostINR;
          if (isRaining) {
            return {
              tone: 'sky' as const,
              text: `Rain active: Metro Split keeps you dry vs. own bike`,
            };
          }
          if (delta > 15) {
            return {
              tone: 'emerald' as const,
              text: `Leave bike home: Metro Split saves ${formatINR(delta)} incl. parking`,
            };
          }
          if (delta < -10) {
            return {
              tone: 'cyan' as const,
              text: `Own bike beats Metro Split by ${formatINR(Math.abs(delta))} in clear weather`,
            };
          }
          return null;
        })()
      : null;

  const resetParking = () => {
    onChange({
      ...config,
      bikeParkingINR: destParking.bikeINR,
      carParkingINR: destParking.carINR,
    });
  };

  return (
    <div className="glass-card rounded-2xl p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-2 text-left cursor-pointer group flex-1 min-w-0"
        >
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-cyan-400/30 bg-cyan-500/15 text-cyan-300">
            <Fuel className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-200 group-hover:text-white">
                My Vehicle
              </span>
              {config.enabled && (
                <span className="font-mono text-[10px] text-zinc-400 truncate">
                  ₹{config.fuelPricePerL}/L · Park ₹{config.bikeParkingINR}/₹{config.carParkingINR}
                </span>
              )}
            </div>
          </div>
          <ChevronDown
            className={cn(
              'h-3.5 w-3.5 text-zinc-400 transition-transform shrink-0 ml-auto',
              open && 'rotate-180'
            )}
          />
        </button>

        <button
          type="button"
          onClick={() => onChange({ ...config, enabled: !config.enabled })}
          className={cn(
            'shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold transition cursor-pointer',
            config.enabled
              ? 'border-cyan-400/45 bg-cyan-500/20 text-cyan-200'
              : 'border-white/10 bg-white/[0.04] text-zinc-500 hover:text-zinc-300'
          )}
        >
          {config.enabled ? 'On' : 'Off'}
        </button>
      </div>

      {/* Live "Leave Vehicle Home?" Verdict */}
      {config.enabled && (carVerdict || bikeVerdict) && (
        <div className="space-y-1.5 pt-0.5">
          {carVerdict && (
            <div
              className={cn(
                'flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-[11px]',
                carVerdict.tone === 'emerald'
                  ? 'border-emerald-400/25 bg-emerald-500/10 text-emerald-200'
                  : carVerdict.tone === 'amber'
                  ? 'border-amber-400/25 bg-amber-500/10 text-amber-200'
                  : 'border-white/10 bg-white/[0.03] text-zinc-300'
              )}
            >
              <Car className="h-3.5 w-3.5 shrink-0 opacity-80" />
              <span className="truncate">{carVerdict.text}</span>
            </div>
          )}
          {bikeVerdict && (
            <div
              className={cn(
                'flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-[11px]',
                bikeVerdict.tone === 'emerald'
                  ? 'border-emerald-400/25 bg-emerald-500/10 text-emerald-200'
                  : bikeVerdict.tone === 'sky'
                  ? 'border-sky-400/25 bg-sky-500/10 text-sky-200'
                  : 'border-cyan-400/25 bg-cyan-500/10 text-cyan-200'
              )}
            >
              <Bike className="h-3.5 w-3.5 shrink-0 opacity-80" />
              <span className="truncate">{bikeVerdict.text}</span>
            </div>
          )}
        </div>
      )}

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="space-y-3 border-t border-white/[0.08] pt-3">
              {/* Fuel price */}
              <div className="flex items-center justify-between gap-3">
                <label className="text-[11px] text-zinc-400 flex items-center gap-1.5">
                  <Fuel className="h-3 w-3 text-amber-300" />
                  Fuel price (₹/L)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min={50}
                  max={180}
                  value={config.fuelPricePerL}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      fuelPricePerL: Math.max(50, Math.min(180, Number(e.target.value) || 0)),
                    })
                  }
                  className="w-24 rounded-lg border border-white/12 bg-black/40 px-2 py-1 text-right font-mono text-xs text-white focus:border-cyan-400/60 focus:outline-none"
                />
              </div>

              {/* Two-column Bike / Car settings */}
              <div className="grid grid-cols-2 gap-2.5">
                {/* Bike */}
                <div className="rounded-xl border border-cyan-400/20 bg-cyan-500/[0.05] p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-cyan-200">
                      <Bike className="h-3 w-3" />
                      Bike
                    </span>
                    <button
                      type="button"
                      onClick={() => onChange({ ...config, evBike: !config.evBike })}
                      className={cn(
                        'inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase cursor-pointer border',
                        config.evBike
                          ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-300'
                          : 'border-white/10 bg-black/30 text-zinc-400'
                      )}
                    >
                      <Zap className="h-2.5 w-2.5" />
                      {config.evBike ? 'EV' : 'Petrol'}
                    </button>
                  </div>

                  {!config.evBike ? (
                    <label className="block space-y-1">
                      <span className="text-[10px] text-zinc-400">Mileage (km/L)</span>
                      <input
                        type="number"
                        min={15}
                        max={90}
                        value={config.bikeMileageKmpl}
                        onChange={(e) =>
                          onChange({
                            ...config,
                            bikeMileageKmpl: Math.max(10, Math.min(100, Number(e.target.value) || 40)),
                          })
                        }
                        className="w-full rounded-lg border border-white/10 bg-black/45 px-2 py-1 font-mono text-xs text-white focus:border-cyan-400/60 focus:outline-none"
                      />
                    </label>
                  ) : (
                    <div className="text-[10px] text-emerald-300/90 py-1.5">
                      ~₹0.35/km home charge · 14g CO₂/km
                    </div>
                  )}

                  <label className="block space-y-1">
                    <span className="text-[10px] text-zinc-400">Parking fee (₹)</span>
                    <input
                      type="number"
                      min={0}
                      max={300}
                      step={5}
                      value={config.bikeParkingINR}
                      onChange={(e) =>
                        onChange({
                          ...config,
                          bikeParkingINR: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full rounded-lg border border-white/10 bg-black/45 px-2 py-1 font-mono text-xs text-white focus:border-cyan-400/60 focus:outline-none"
                    />
                  </label>
                </div>

                {/* Car */}
                <div className="rounded-xl border border-orange-400/20 bg-orange-500/[0.05] p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-orange-200">
                      <Car className="h-3 w-3" />
                      Car
                    </span>
                    <button
                      type="button"
                      onClick={() => onChange({ ...config, evCar: !config.evCar })}
                      className={cn(
                        'inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase cursor-pointer border',
                        config.evCar
                          ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-300'
                          : 'border-white/10 bg-black/30 text-zinc-400'
                      )}
                    >
                      <Zap className="h-2.5 w-2.5" />
                      {config.evCar ? 'EV' : 'Petrol'}
                    </button>
                  </div>

                  {!config.evCar ? (
                    <label className="block space-y-1">
                      <span className="text-[10px] text-zinc-400">Mileage (km/L)</span>
                      <input
                        type="number"
                        min={5}
                        max={35}
                        value={config.carMileageKmpl}
                        onChange={(e) =>
                          onChange({
                            ...config,
                            carMileageKmpl: Math.max(4, Math.min(40, Number(e.target.value) || 12)),
                          })
                        }
                        className="w-full rounded-lg border border-white/10 bg-black/45 px-2 py-1 font-mono text-xs text-white focus:border-orange-400/60 focus:outline-none"
                      />
                    </label>
                  ) : (
                    <div className="text-[10px] text-emerald-300/90 py-1.5">
                      ~₹1.40/km home charge · 42g CO₂/km
                    </div>
                  )}

                  <label className="block space-y-1">
                    <span className="text-[10px] text-zinc-400">Parking fee (₹)</span>
                    <input
                      type="number"
                      min={0}
                      max={600}
                      step={10}
                      value={config.carParkingINR}
                      onChange={(e) =>
                        onChange({
                          ...config,
                          carParkingINR: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full rounded-lg border border-white/10 bg-black/45 px-2 py-1 font-mono text-xs text-white focus:border-orange-400/60 focus:outline-none"
                    />
                  </label>
                </div>
              </div>

              {/* Destination parking hint + reset */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-zinc-400">
                <span className="inline-flex items-center gap-1">
                  <ParkingSquare className="h-3 w-3 text-zinc-500" />
                  <span>
                    {destination.shortName}: ₹{destParking.bikeINR} bike / ₹{destParking.carINR} car
                  </span>
                </span>
                <button
                  type="button"
                  onClick={resetParking}
                  className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-medium text-zinc-300 hover:bg-white/[0.08] cursor-pointer"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                  Reset avg
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <SpellBadge variant="neutral">Includes BLR peak idling fuel penalty</SpellBadge>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
