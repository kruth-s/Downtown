# NammaSplit — Bengaluru Commute & 3D Metro Twin

A responsive, dark-glass multimodal commute planner and interactive **3D Namma Metro digital twin** for Bengaluru. Compare direct cabs, autos, bike taxis, and your own bike or car against **Namma Metro + last-mile splits** — ranked live on cost, travel time, CO₂ emissions, and weather-driven surge.

---

## Core Features

- **Route Compare (`#compare`)**
  - Compares direct rides (**Uber Go, Ola Mini, Namma Yatri Auto, Rapido Bike**) against smart **Namma Metro + last-mile splits** and your **own bike/car** (fuel/EV + tech-park parking fees, persisted in `localStorage`).
  - Search any Bengaluru address via **OpenStreetMap Nominatim** or **drop/drag pins** directly on the **MapLibre GL** map.
  - Real road geometry and distances via **OSRM**, with graceful curved fallback when offline.
  - **Live weather & time surge simulator** powered by **Open-Meteo** (Live, Clear, Drizzle, Downpour, ORR Rush + 06:00–23:00 time slider).
  - **Metro Coach & Exit-Gate Optimizer** showing which coach (`C1`–`C6`) and gate/skywalk saves transfer time.
  - **Zero-payment deep-link handoff** (`uber://`, `olacabs://`, `nammayatri://`, `rapido://`, BMRCL planner, Google Maps directions).
- **Live Metro Radar (`#live-metro`)**
  - Simulated live positions for Bengaluru's **Purple, Green, and Yellow** metro lines on a **Leaflet** map with 6 base layers (Dark, Normal, Light, Satellite, Hybrid, Terrain).
  - Inspect train speed, estimated coach crowding, upcoming station ETAs, or plug in custom CSV/JSON timetables and adjust headways.
- **Catch Train Assistant (`#catch-train`)**
  - Tells you whether you will make, barely catch, or miss the next metro train from your pickup point via **Walk, Rapido Bike, or Namma Yatri Auto**, complete with buffer countdowns, exit hints, and booking links.
- **3D Metro Twin (`#3d-twin`)**
  - Interactive **Three.js** digital twin of Bengaluru featuring elevated and underground stations, animated trains, landmark lakes, camera presets (`City`, `Majestic`, `ITPL`, `E-City`, `Flythrough`), and lighting moods (`Night`, `Dusk`, `Studio`).
- **Insights (`#insights`)**
  - Tune ranking weights (**Cost, Speed, CO₂, Surge-Avoidance**) with one-click presets.
  - **Hourly Fare Forecast** chart highlighting peak cab surge vs. steady Metro split fares.
  - **Top Tech Park Corridors** leaderboard showing daily and monthly (`22 workdays × 2 trips`) savings — click any card to load it directly on the map.
- **Real-Time Commute Utilities**
  - **Use My Location (GPS):** Browser Geolocation pickup detection with reverse geocoding and Bengaluru bounds validation.
  - **Home / Work / Saved Routes & Recents:** One-tap `localStorage`-backed quick chips right inside the planner console.
  - **Live Trip Mode (`GO`):** Floating step-by-step journey dock with live elapsed/remaining countdown, arrival ETA clock, leg progress, pause/resume, and quick provider handoff.
  - **Live Service Alerts:** Dismissible advisories driven by live rain intensity, peak-hour surge profiles, and network status.
  - **Live Clock & Weather Auto-Refresh:** Syncs departure hour to the current IST hour (`Now` toggle), auto-refreshes Open-Meteo every 10 min, and supports manual refresh.
  - **Shareable Route Links:** Encodes `?from=&to=&h=&wx=` via native Web Share API (with clipboard fallback) and restores shared routes on load.
  - **Offline Awareness & Toasts:** Live online/offline indicator with non-intrusive toast notifications for GPS, saves, shares, and weather refreshes.
- **Command Palette (`Ctrl+K` / `⌘K`)**
  - Instant jump to popular Bengaluru corridors, neighborhoods, and tech parks.

---

## Tech Stack & UI Kits

| Layer | Libraries & Services |
| --- | --- |
| **Core** | React 19, TypeScript, Vite 6, Tailwind CSS v4 |
| **UI Kits (built-in)** | `SpellUI` (`BlurReveal`, `GradientWaveText`, `ShimmerText`, `LightRays`, `FlowButton`, `PopButton`, `CopyButton`, `TiltCard`, `Marquee`, `SpellBadge`), `PlanesUI` (`SegmentedTabs`, `CommandPalette`), `ShaderBackground` (WebGL aurora mesh) |
| **Motion & Icons** | Framer Motion, Lucide React |
| **Maps & 3D** | MapLibre GL, Leaflet, Three.js (`OrbitControls`) |
| **Charts** | Recharts |
| **Live APIs** | Open-Meteo (weather), OSRM (road routing), OpenStreetMap Nominatim (geocoding) |

---

## Project Structure

```text
src/
├── App.tsx                        # Slim shell with lazy-loaded views & modal wiring
├── main.tsx                       # Entry point with MotionConfig (reduced-motion aware)
├── index.css                      # Tailwind v4 theme, animations, map & glass styles
├── hooks/
│   ├── useCommuteState.ts         # Centralized state, weather/OSRM/GPS, live clock & routes
│   ├── useLiveTrip.ts             # Active "GO" trip timer, leg progression & live ETA
│   ├── useNetworkStatus.ts        # Online/offline connectivity listener
│   └── useSavedCommutes.ts        # Saved Home/Work/favorites & recent trips (localStorage)
├── components/
│   ├── features/
│   │   ├── LiveTripBar.tsx        # Floating step-by-step live journey bar
│   │   ├── QuickPlacesBar.tsx     # Home, Work, saved route & recent trip chips
│   │   └── ServiceAlertsBanner.tsx # Dismissible real-time weather/surge/offline alerts
│   ├── layout/
│   │   ├── Navbar.tsx             # Sticky header, weather refresh, share & offline pill
│   │   ├── HeroPlanner.tsx        # Shader hero, GPS pickup, live clock & quick chips
│   │   └── Footer.tsx             # Minimal status footer
│   ├── views/
│   │   ├── CompareView.tsx        # Split-pane route comparison + sticky MapLibre map
│   │   └── InsightsView.tsx       # Priority tuner, hourly forecast & corridor leaderboard
│   ├── ui/
│   │   ├── SpellUI.tsx            # Reusable micro-interaction & display kit
│   │   ├── PlanesUI.tsx           # Shared-element SegmentedTabs & CommandPalette
│   │   ├── ShaderBackground.tsx   # WebGL domain-warped gradient (auto-pauses off-screen)
│   │   ├── Toast.tsx              # Lightweight notification hook & viewport
│   │   └── ViewFallback.tsx       # Suspense loading state for lazy views
│   ├── map/
│   │   └── BengaluruMap.tsx       # MapLibre GL route/station map with draggable pins
│   ├── LiveMetroView.tsx          # Leaflet live metro tracker & CSV/JSON timetable loader
│   ├── CatchTrainView.tsx         # First-mile to next-train catch assistant
│   ├── TransitTwin3DView.tsx      # Three.js 3D Bengaluru Metro twin
│   ├── LocationPicker.tsx         # Preset + OSM Nominatim search & pin button
│   ├── PersonalVehiclePanel.tsx   # Own bike/car fuel, EV & parking cost panel
│   ├── RouteCard.tsx              # Expandable route breakdown card
│   ├── CoachExitCard.tsx          # 6-coach boarding & exit-gate schematic
│   └── BookingHandoffModal.tsx    # Deep-link & web fallback launcher
├── data/
│   ├── bengaluruData.ts           # Places, metro lines/stations, rate cards & parking fees
│   └── stationExitData.ts         # Coach & exit-gate optimization hints
├── lib/
│   ├── routingEngine.ts           # Multimodal fare, surge, CO₂, Pareto & forecast engine
│   ├── liveMetroEngine.ts         # Live metro schedule interpolation & CSV/JSON parser
│   ├── metroGraph.ts              # Haversine & shortest-path metro routing
│   ├── osrmService.ts             # Cached OSRM road route fetcher with fallback
│   ├── geocodingService.ts        # Nominatim search & reverse geocoding for Bengaluru
│   ├── geolocationService.ts      # Browser GPS pickup helper & Bengaluru bounds check
│   ├── liveAlerts.ts              # Dynamic weather, surge & connectivity alert builder
│   ├── shareService.ts            # Shareable URL codec, Web Share API & clipboard helper
│   ├── weatherService.ts          # Open-Meteo live fetcher & peak-hour surge profiles
│   └── utils.ts                   # Formatting helpers & cn() class merger
└── types/
    └── commute.ts                 # Shared TypeScript interfaces
```

---

## Performance & Design Notes

- **Lazy-loaded views:** `LiveMetroView`, `CatchTrainView`, `TransitTwin3DView`, and `InsightsView` load via `React.lazy` + `Suspense` so Leaflet, Three.js, and Recharts stay out of the initial Compare bundle.
- **GPU-aware shader hero:** `ShaderBackground` pauses automatically when scrolled out of view (`IntersectionObserver`), when the browser tab is hidden (`visibilitychange`), or when `prefers-reduced-motion` is enabled.
- **Responsive layout:** Mobile-first spacing, scrollable segmented navigation tabs (`no-scrollbar`), compact mobile map heights, and sticky split-pane layout on desktop.

---

## Getting Started

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
npm run preview
```

---

## Data & Disclaimer

- Ride fares (Uber, Ola, Rapido, Namma Yatri) are estimated from calibrated Bengaluru rate cards and peak/rain surge models rather than scraped private APIs.
- Live Metro train positions are schedule-based simulations with support for custom CSV/JSON timetable imports.
- Weather, road routes, and address search use free public APIs (**Open-Meteo**, **OSRM**, **OpenStreetMap Nominatim**) and fall back cleanly when unavailable.
