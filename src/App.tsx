import { Suspense, lazy, useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Box, Compass, LineChart, Radio, Timer } from 'lucide-react';
import { BookingHandoffModal } from '@/components/BookingHandoffModal';
import { Footer } from '@/components/layout/Footer';
import { HeroPlanner } from '@/components/layout/HeroPlanner';
import { Navbar } from '@/components/layout/Navbar';
import { CommandPalette, SegmentedTabs, type TabItem } from '@/components/ui/PlanesUI';
import { ViewFallback } from '@/components/ui/ViewFallback';
import { CompareView } from '@/components/views/CompareView';
import { useCommuteState, type WorkspaceTab } from '@/hooks/useCommuteState';

const LiveMetroView = lazy(() =>
  import('@/components/LiveMetroView').then((m) => ({ default: m.LiveMetroView }))
);
const CatchTrainView = lazy(() =>
  import('@/components/CatchTrainView').then((m) => ({ default: m.CatchTrainView }))
);
const TransitTwin3DView = lazy(() =>
  import('@/components/TransitTwin3DView').then((m) => ({ default: m.TransitTwin3DView }))
);
const InsightsView = lazy(() =>
  import('@/components/views/InsightsView').then((m) => ({ default: m.InsightsView }))
);

export default function App() {
  const s = useCommuteState();

  const navTabs = useMemo<TabItem<WorkspaceTab>[]>(
    () => [
      {
        id: 'compare',
        label: 'Compare',
        icon: <Compass className="h-3.5 w-3.5" />,
        badge: `${s.options.length}`,
      },
      {
        id: 'livemetro',
        label: 'Live Metro',
        icon: <Radio className="h-3.5 w-3.5" />,
      },
      {
        id: 'catchtrain',
        label: 'Catch Train',
        icon: <Timer className="h-3.5 w-3.5" />,
      },
      {
        id: 'twin3d',
        label: '3D Twin',
        icon: <Box className="h-3.5 w-3.5" />,
        badge: '3D',
      },
      {
        id: 'insights',
        label: 'Insights',
        icon: <LineChart className="h-3.5 w-3.5" />,
      },
    ],
    [s.options.length]
  );

  return (
    <div className="min-h-screen bg-[#05060a] text-zinc-100">
      <Navbar
        weather={s.weather}
        activeTab={s.activeTab}
        onJumpToTab={s.jumpToTab}
        onOpenCommand={() => s.setCmdOpen(true)}
      />

      <HeroPlanner
        origin={s.origin}
        destination={s.destination}
        pinMode={s.pinMode}
        hour={s.hour}
        condition={s.condition}
        weather={s.weather}
        peakProfile={s.peakProfile}
        rateCard={s.rateCard}
        weights={s.weights}
        personalVehicle={s.personalVehicle}
        onSelectOrigin={s.handleSelectOriginPlace}
        onSelectDest={s.handleSelectDestPlace}
        onRequestPin={s.handleRequestPin}
        onSwap={s.handleSwap}
        onHourChange={s.setHour}
        onConditionChange={s.handleConditionChange}
        onCompare={() => s.jumpToTab('compare')}
        onOpenCommand={() => s.setCmdOpen(true)}
        onSelectCorridor={s.handleSelectCorridor}
      />

      <main ref={s.workspaceRef} className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8">
        {/* Workspace Navigation Header */}
        <div className="mb-5 sm:mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="no-scrollbar max-w-full overflow-x-auto pb-0.5">
            <SegmentedTabs
              tabs={navTabs}
              active={s.activeTab}
              onChange={s.setActiveTab}
              layoutId="main-workspace-tabs"
            />
          </div>

          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <span className="truncate font-medium text-zinc-200">{s.origin.shortName}</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-zinc-600" />
            <span className="truncate font-medium text-violet-200">{s.destination.shortName}</span>
            <span className="text-zinc-600">·</span>
            <span className="shrink-0 font-mono">
              {(s.cabRef?.totalDistanceKm ?? 0).toFixed(1)} km
            </span>
          </div>
        </div>

        <AnimatePresence mode="wait">
          {s.activeTab === 'compare' && (
            <motion.div
              key="compare"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
            >
              <CompareView
                origin={s.origin}
                destination={s.destination}
                options={s.options}
                filteredOptions={s.filteredOptions}
                selectedOption={s.selectedOption}
                cabRef={s.cabRef}
                bestHybrid={s.bestHybrid}
                ownCarOpt={s.ownCarOpt}
                ownBikeOpt={s.ownBikeOpt}
                savingsINR={s.savingsINR}
                savingsPct={s.savingsPct}
                co2SavedPct={s.co2SavedPct}
                weather={s.weather}
                roadSource={s.roadRoute?.source ?? 'estimated'}
                pinMode={s.pinMode}
                isGeocodingPin={s.isGeocodingPin}
                filterKind={s.filterKind}
                personalVehicle={s.personalVehicle}
                onChangePersonalVehicle={s.setPersonalVehicle}
                onChangeFilterKind={s.setFilterKind}
                onModePreset={s.handleModePreset}
                onSelectRoute={s.setSelectedRouteId}
                onBookRoute={s.setHandoffOption}
                onChangePinMode={s.setPinMode}
                onMapPin={s.handleMapPin}
              />
            </motion.div>
          )}

          {s.activeTab === 'livemetro' && (
            <motion.div
              key="livemetro"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
            >
              <Suspense fallback={<ViewFallback label="Loading Live Metro Radar…" />}>
                <LiveMetroView />
              </Suspense>
            </motion.div>
          )}

          {s.activeTab === 'catchtrain' && (
            <motion.div
              key="catchtrain"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
            >
              <Suspense fallback={<ViewFallback label="Loading Train Sync Assistant…" />}>
                <CatchTrainView
                  defaultOriginId={s.originId}
                  weather={s.weather}
                  hour={s.hour}
                />
              </Suspense>
            </motion.div>
          )}

          {s.activeTab === 'twin3d' && (
            <motion.div
              key="twin3d"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
            >
              <Suspense fallback={<ViewFallback label="Initializing 3D Metro Twin…" />}>
                <TransitTwin3DView />
              </Suspense>
            </motion.div>
          )}

          {s.activeTab === 'insights' && (
            <motion.div
              key="insights"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
            >
              <Suspense fallback={<ViewFallback label="Loading Fare Insights…" />}>
                <InsightsView
                  origin={s.origin}
                  destination={s.destination}
                  weather={s.weather}
                  hour={s.hour}
                  rateCard={s.rateCard}
                  weights={s.weights}
                  onChangeWeights={s.setWeights}
                  onSelectCorridor={s.handleSelectCorridor}
                />
              </Suspense>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <Footer weatherDescription={s.weather.description} />

      <BookingHandoffModal option={s.handoffOption} onClose={() => s.setHandoffOption(null)} />
      <CommandPalette
        open={s.cmdOpen}
        onClose={() => s.setCmdOpen(false)}
        onSelectCorridor={s.handleSelectCorridor}
        onSelectDest={s.handleSelectDestFromCmd}
      />
    </div>
  );
}
