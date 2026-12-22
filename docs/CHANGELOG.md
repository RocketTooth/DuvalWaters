# DuvalWaters Changelog

All notable changes to the DuvalWaters Mobile-First Angler GIS application are documented here.

## [1.8.0] — 2026-12-22
### Northeast Florida Habitat-to-Bait Engine, Offline Beginner Glossary & Zero External Font CDNs
- **Static Offline Datasets (`data/`):** Added `nefl_habitat_bait_matrix_v1.json` (7 habitats × 4 seasons × 3 tide stages = 84 NEFL cells; 9 verified NEFL species rules) and `nefl_angler_boating_glossary_v1.json` (44 plain-English entries across 6 categories), served via whitelisted `/data/*.json` routes and precached in `public/sw.js` (`duvalwaters-offline-v1.8`).
- **Tap-Spot Habitat Matcher (`public/js/habitat_engine.js`):** Implemented 3-priority `matchHabitat(lat, lon, meta, gisOverlays)` (explicit/keyword tags → Haversine `<= 0.45 mi` against cached GIS overlays → safe Atlantic/inland fallback with `"Estimated habitat"` badge), `America/New_York` `resolveSeason()`, `resolveTideStage()` with manual `In | Slack | Out` overrides, automatic FWC seasonal closure badges (Flounder Oct 15–Nov 30, Common Snook Dec 15–Jan 31 & Jun 1–Aug 31, NE Redfish/Trout NO over-slot, Sheepshead 50/vessel Mar–Apr), and mandatory FWC emergency-order disclaimer.
- **Option A Chartplotter HUD Nudges & Offline Glossary:** Added one-time dismissible first-open coachmark (`dw_coach_habitat_v1`), subtle `New` dot on the Spot Drawer `"What's Here"` strip (`dw_seen_whats_here_v1`), expandable `Rig & FWC Rules ▾` chip, compact `Glossary` HUD button opening a slide-up offline-searchable Glossary Sheet (6 category chips + related-term jump pills), and pure-DOM dotted-underline inline jargon tooltips (`textContent` / `escapeHtml()`, zero unsafe `innerHTML`).
- **Zero External Font CDNs:** Removed all `fonts.googleapis.com` and `fonts.gstatic.com` `<link>` tags, CSS references, and Helmet CSP allowlist entries; switched to native system geometric sans + monospace stacks.

## [1.7.1] — 2026-12-22
### Automatic Service Worker Update Reload
- Added guarded `controllerchange` auto-reload + `{ updateViaCache: 'none' }` registration and `reg.update()` in `public/js/app.js` so returning users automatically reload onto new releases without needing a manual hard refresh.
- Updated `public/sw.js` (`duvalwaters-offline-v1.7.1`) to precache with `{ cache: 'reload' }` and set `Cache-Control: no-cache` on `index.html` alongside `sw.js` in `server/index.js`.

## [1.7.0] — 2026-12-22
### Option A — Precision Chartplotter HUD Redesign
- **~21% Fixed Chrome / ~79% Visible Map Canvas (375px):** Tightened top header (`48px`), bottom nav (`54px`), and collapsed Map peek sheet (`64px`) with a single compact row + tap-to-expand toggle.
- **Thumb-Reach Floating Map HUD:** Added compact floating Hull selector (`Kayak` / `Flats` / `Bay` / `Bank`), conditional Mayport Chop alert pill, and lower thumb-zone `+ Log`, `Layers`, `GPS`, and `Duval` HUD pills.
- **Promoted Catch Log:** Promoted Offline IndexedDB Catch Log to its own top-level `Log` nav tab alongside a 1-tap `+ Log` floating Map HUD button (consolidating Bait, Permits, and Learn 101 cleanly under `Info`).
- **De-Boxed CSS & Strict 13px Outdoor Legibility Floor:** Eliminated nested bordered cards across Map sheets, Tides, Catch Log, Fish Guide, and Info in favor of single-axis horizontal hairline dividers (`border-bottom`), removed all `<13px` micro-type rules (`0` rules below `13px`), and enforced bold `tabular-nums` telemetry.
- **Dual-Mode Outdoor Glare Rules & SW v1.7:** Frosted translucent HUD pills in Dark Marine mode only; strictly opaque `#FFFFFF` high-contrast surfaces in Sunlight Mode and `prefers-reduced-transparency`; bumped SW cache to `duvalwaters-offline-v1.7`.

## [1.6.0] — 2026-12-22
### Go/No-Go by Hull, Mayport Chop Alert, Offline Catch Log, Clean-Water Fallback & De-Boxed UI
- **Go/No-Go by Hull Toggle:** Added a 4-option segmented pill (`Kayak`, `Flats Skiff`, `Bay Boat`, `Bank/Pier`, persisted in `localStorage`) that recomputes the Launch Index badge and plain-English verdict client-side using hull-tuned NWS wind/gusts, Buoy 41117 swell/chop, and USGS river flow thresholds.
- **Wind-vs-Tide Mayport Chop Indicator:** Added opposing-flow detection comparing live Mayport wind direction/speed against St. Johns / Mayport flood vs. ebb phase, displaying a compact `⚠ Stacking chop at Mayport` warning pill when wind directly opposes tide above 12 kt (with graceful stale/offline fallback).
- **Auto-Tagged Offline Catch Log (`public/js/catch_log.js`):** Added a pure client-side IndexedDB (`duvalwaters_catch_log_v1`) catch log with a slide-up form (`+ Log Catch`), automatic stamping of timestamp, hull, tide phase, NWS wind/gusts, barometric trend, and USGS river flow, hairline-divided editorial rows, 2-tap delete confirmation, and safe JSON/CSV local export.
- **Clean-Water Fallback Helper:** Added proximity checks against active FWC Red Tide (`severity !== 'clear'`) and FDEP Blue-Green Algal Bloom layers when tapping any hotspot or boat ramp, showing a 1-tap `Nearest Clean Spot` chip using straight-line distance from local data.
- **De-Boxed UI & PWA v1.6:** Applied `--hairline` / `--hud-bg` / `--hud-blur` tokens, forced opaque `#FFFFFF` HUD surfaces in Sunlight Mode and `prefers-reduced-transparency`, bumped Service Worker cache to `duvalwaters-offline-v1.6` (bypassing `/health`, `/healthz`, `/api/health`), aligned `types/api.d.ts` (`ipRateLimitStore?: unknown`), and updated `npm run export-audit` to emit `exports/DuvalWaters_Audit_Snapshot_v1.6.0_YYYYMMDD.zip`.

## [1.5.0] — 2026-12-14
### Angler Intelligence, NOAA Shipwrecks & FWC Red Tide Expansion
- **NOAA Charted Shipwrecks Layer (`GET /api/layers/shipwrecks`):** Added `fetchNOAAShipwrecks()` in `server/fwc_poller.js` querying NOAA ENC Direct (`enc_approach/MapServer/39`) with `dedupeFetch`, 60-minute cache, stale/offline fallback, and lazy map toggle + `esc()`-escaped detail cards.
- **FWC Red Tide / Karenia brevis Layer (`GET /api/layers/red-tide`):** Added `fetchFWCRedTide()` in `server/fwc_poller.js` querying FWC Open Data (`Recent_Harmful_Algal_Bloom__HAB__Events_2024_present/MapServer/7`, ordered `SAMPLE_DATE DESC`) with `dedupeFetch`, 30-minute cache, official 5-tier abundance classification, and lazy severity-colored map toggle.
- **Go / Caution / Stay Inshore Swell & Launch Index:** Added live computed Launch Index pill in both the Map header (tap-to-jump to Tides) and Tides tab combining NWS `AMZ452` advisories, NOAA Mayport wind/gusts, and NDBC Buoy `41117` swell height & wave period.
- **Best 3-Hour Bite Window Today Card (Tides Tab):** Added dynamic peak moving-tide bite window computation combining NOAA CO-OPS High/Low predictions, USGS `02246500` backflow flow state, Mayport water temp/barometric pressure, and Launch Index tactical guidance.
- **PWA & Release:** Bumped version to `1.5.0` across `package.json`, `server/index.js`, `server/marine_poller.js`, `docs/AUDIT_MANIFEST.json`, and `public/sw.js` (`duvalwaters-offline-v1.5`), preserving v1.4.2 zero-key Esri basemaps.

## [1.4.2] — 2026-12-14
### Zero-Key Basemap Fix
- Replaced CARTO basemap tiles (`*.basemaps.cartocdn.com`, which began serving "API KEY REQUIRED" tiles) with 100% zero-key Esri ArcGIS tiles: **World Dark Gray Base + Reference** in Dark Mode and **World Street Map** in Sunlight Mode (`public/js/app.js`).
- Updated Helmet CSP `img-src` in `server/security.js` to allow `https://server.arcgisonline.com` and bumped SW cache to `duvalwaters-offline-v1.4.2`.

## [1.4.1] — 2026-12-14
### Polish & Cross-Platform Release Hygiene
- Replaced hardcoded `.local` `USER_AGENT` in `server/marine_poller.js` with env-backed `APP_PUBLIC_URL` and `APP_CONTACT_EMAIL` (documented in `.env.example`).
- Added Retina/layers Leaflet icons (`marker-icon-2x.png`, `layers.png`, `layers-2x.png`) to `OFFLINE_ASSETS` in `public/sw.js` and bumped `CACHE_NAME` to `duvalwaters-offline-v1.4.1`.
- Updated `server/export_audit.js` on Windows to write POSIX forward-slash ZIP entry names via `System.IO.Compression.ZipFileExtensions` for clean Linux/macOS extraction.
- Added `<meta name="mobile-web-app-capable" content="yes" />` in `public/index.html` and replaced inline `style="margin-top:0;"` on desktop detail headings in `public/js/app.js` with `.desktop-detail h3` in `public/css/styles.css`.
- Added `render.yaml` Blueprint (`virginia` region, `/api/health` health check, auto-deploy on `main`) and automatic `RENDER_EXTERNAL_URL` CORS / User-Agent wiring for zero-config Render deployment.

## [1.4.0] — 2026-12-14
### Security, Offline PWA & Reliability Hardening (6-Specialist Audit Fixes)
- **Self-Hosted Leaflet 1.9.4 & Strict Self-Only Script CSP:**
  - Vendored Leaflet 1.9.4 (`leaflet.css`, `leaflet.js`, and marker/layer images) into `public/vendor/leaflet/` and removed `https://unpkg.com` from `scriptSrc` and `styleSrc` in `server/security.js` (`script-src 'self'`).
  - Added `public/assets/brand/duvalwaters-icon-192.png` and `duvalwaters-icon-512.png` and wired them into `public/manifest.json` and `apple-touch-icon`.
  - Bumped Service Worker cache to `duvalwaters-offline-v1.4`, precached vendor Leaflet & PNG icons, added `event.waitUntil(networkPromise)` background revalidation on `isOfflineCritical` routes, and fixed `await caches.match()` navigation fallback.
- **Offline-First Client Boot & Telemetry Protection:**
  - Rendered Fish Guide, Permits, Bait Shops, and Bonus Datasets before `initMap()`, with a guarded `typeof L !== 'undefined'` fallback view inside `#map`.
  - Added `if (!res.ok) throw new Error('Offline')` guards in `loadMarineConditions()`, `loadBackflow()`, `loadTides()`, and bonus layer loaders so Service Worker `503` responses never overwrite UI tiles with `N/A`/`undefined`.
- **GIS, Hydrology & Cache Reliability:**
  - Switched NOAA CO-OPS date formatting in `server/marine_poller.js` to `America/New_York` (`Intl.DateTimeFormat`) so UTC cloud deployments never skip Jacksonville evening tides.
  - Added `inFlight` Promise Map deduplication (`dedupeFetch`) across all marine, NOAA, USGS, FWC, and FDEP pollers to prevent thundering-herd upstream calls.
  - Hardened `fetchMarineConditions()` to serve stale live data or cache `seed_fallback` for 60s instead of 15 min; updated `User-Agent` with NWS contact identifier.
  - Switched `fetchFDEPAlgalBlooms()` to FDEP's public zero-key `AlgalBloom_Final_View/FeatureServer/0` ordered by `SampleDateTime DESC` (replacing the deprecated token-gated `VIEW_FL_Algal_Bloom_Site_Visits_1` view) so current 2026 site visits load live, and added 10-minute `partial: true` caching to `fetchFWCSpeedZones()`.
- **Production Server & UX Polish:**
  - Enabled `app.set('trust proxy', 1)`, wrapped all 4 `/api/layers/*` handlers in `try/catch`, switched CORS rejection to `callback(null, false)`, and added graceful `SIGTERM`/`SIGINT` shutdown (`server.close()`).
  - Raised `.snap-btn` touch targets to `44px`, kept desktop `GPS` and `Duval` reset buttons visible at `>=1024px`, fixed GPS marker leak (`state.userLocationMarker`), added user-facing geolocation error & basemap `tileerror` toasts, preserved checkbox keyboard focus with in-place badge updates, and added Non-Resident Florida Saltwater license options (3-day $17, 7-day $30, Annual $47) to `data/permits_2026.json`.

## [1.3.0] — 2026-12-14
### Added
- **Mobile-First On-The-Water UX (`375px–430px` primary, `>=1024px` desktop split-screen):**
  - Full `100dvh` layout with `viewport-fit=cover` safe-area insets and strict zero horizontal scroll (`overflow-x: hidden`).
  - Sticky 5-tab mobile bottom navigation bar (**Map**, **Tides**, **Fish Guide**, **Bait & Permits**, **Learn 101**) with `>=44px` touch targets and `>=16px` search inputs.
  - One-tap **Sunlight Mode** high-contrast toggle (`data-theme="sunlight"`) with automatic Leaflet dark/light basemap switching and `localStorage` persistence.
  - Full-bleed Leaflet map on mobile with collapsible Layers drawer and swipeable `peek` / `half` / `full` bottom sheet displaying hotspot target species, best tide, recommended bait, pro tips, and one-tap **Navigate in Google Maps** / **Street View** CTAs.
- **Live Marine Conditions Strip (Tides Tab):**
  - Server-side 15-min cached aggregation (`GET /api/live/marine-conditions`) pulling NWS Marine Zone `AMZ452` advisories, NOAA CO-OPS Mayport (`8720218`) water temp/wind/barometric pressure, and NDBC Buoy `41117` swell height/period/direction/SST with seed fallback.
  - Added 4-station NOAA Tide Lag switcher (`8720218` Mayport, `8720219` Dames Pt, `8720226` Main St, `8720357` Ortega) and inline 24-hour SVG sparkline for USGS `02246500` St. Johns River reversing discharge.
- **Bonus Zero-Key Toggleable GIS Layers (`server/fwc_poller.js`):**
  - `GET /api/layers/reefs` — FWC Artificial Reefs (`gis.myfwc.com` MapServer, 60-min cache + Duval reef seed fallback).
  - `GET /api/layers/speed-zones` — FWC State Manatee Protection Zones (MapServer 9) & Boating Safety Zones (MapServer 10) GeoJSON polygons (60-min cache).
  - `GET /api/layers/algal-blooms` — FDEP Daily Blue-Green Algal Bloom Site Visits (FeatureServer 0, 30-min cache).
  - `GET /api/layers/ramps-enriched` — Enriches all 48 COJ boat ramps/kayak launches with FWC Boat Ramp Inventory metadata (lanes, trailer parking, fees, water type, 60-min cache).
- **Offline PWA Support (`public/manifest.json`, `public/sw.js`):**
  - Precaches app shell plus `/api/fish-guide`, `/api/permits`, `/data/fish_guide_2026.json`, and `/data/permits_2026.json` for zero-signal creek and offshore access.
- **Security & Audit Infrastructure:**
  - Modularized backend (`server/security.js`, `server/marine_poller.js`, `server/fwc_poller.js`, `server/water_poller.js`, `server/index.js`).
  - Eliminated all inline `<script>` tags so Helmet CSP enforces `script-src 'self' https://unpkg.com` without `'unsafe-inline'`.
  - Added `npm run export-audit` (`server/export_audit.js`) generating clean `exports/DuvalWaters_Audit_Snapshot_YYYYMMDD.zip` archives strictly excluding `node_modules/`, `.env`, `*.db*`, and `exports/`.
  - Added `docs/DESIGN_SYSTEM.md`, `docs/AUDIT_MANIFEST.json`, `docs/GEMINI_AUDIT_BRIEF.md`, and `docs/CHANGELOG.md`.
