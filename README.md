# DuvalWaters — Mobile-First Jacksonville River, Creek, Tide & Angler GIS (v1.8.0)

Part of the **Duval Civic-Tech Suite** (`DuvalRadar` • `DuvalWaters` • `DuvalPulse`). Built mobile-first for `375px–430px` phones on the water (scaling to desktop split-screen at `>=1024px`), security-hardened with strict self-hosted `helmet` CSP, production-gated CORS, dual-layer `express-rate-limit` (composite key + IP ceiling) with unthrottled `/healthz` & `/api/health` probes, and powered 100% by zero-key public federal, state, and municipal APIs.

## Core Modules & Zero-Key Live Feeds
- **Interactive River, Creek & Fishing Map (Full-Bleed Mobile + Swipeable Sheet):**
  - 18 curated Duval fishing hotspots with target species, best tide, recommended bait, pro tips, and 1-tap **Navigate in Google Maps** / **Street View**.
  - 48 COJ boat ramps & kayak launches enriched server-side with **FWC Florida Boat Ramp Inventory** (lanes, trailer spaces, fees, water type).
  - 9 verified local Jacksonville bait & tackle shops and 8 USGS streamgages.
  - Toggleable bonus GIS layers (cached 10–60 min server-side with RFC 6585/9110 `Retry-After` + jittered exponential backoff): **FWC Artificial Reefs**, **NOAA Charted Shipwrecks (ENC Approach MapServer/39)**, **FWC Manatee & Boating Speed Zones (MapServers 9 & 10)**, **FDEP Daily Blue-Green Algal Bloom Site Visits**, and **FWC Red Tide / *Karenia brevis* (HAB MapServer/7)**.
- **Live Tides, Swell & Launch Index, Best 3-Hour Bite Window & St. Johns Backflow:**
  - **Northeast Florida Habitat-to-Bait Engine (`public/js/habitat_engine.js`):** Tap any spot for instant 84-cell habitat/season/tide guidance (`What's Here`), Top 3 target species with live FWC seasonal closure badges, holding zone, natural/artificial baits, expandable `Rig & FWC Rules`, and 100% offline **44-term Beginner Angler & Boating Glossary** with inline dotted-underline tap tooltips.
  - **Go/No-Go by Hull Launch Index** (4-option `Kayak` / `Flats Skiff` / `Bay Boat` / `Bank/Pier` toggle persisted in `localStorage`) + **Wind-vs-Tide Mayport Chop Indicator** (`Stacking chop at Mayport` when opposing wind exceeds 12 kt against flood/ebb).
  - **Auto-Tagged Offline Catch Log** (client-side IndexedDB only, zero login/backend) auto-stamping timestamp, hull, tide phase, NWS wind/gusts, barometric trend, and USGS river flow with JSON/CSV export.
  - **Clean-Water Fallback Helper:** 1-tap `Nearest Clean Spot` chip on hotspots/ramps flagged near active FWC Red Tide or FDEP Blue-Green Algal Blooms.
  - **Best 3-Hour Bite Window Today** tactical card combining NOAA CO-OPS tides, USGS `02246500` backflow state, water temp, barometer, and swell.
  - Live **Marine Conditions Strip** pulling NWS Marine Zone `AMZ452` advisories, NOAA CO-OPS Mayport (`8720218`) water temp/wind/barometer, and NDBC Waverider Buoy `41117` swell height/period.
  - Live USGS Site `02246500` St. Johns River reversing discharge + 24-hr sparkline.
  - 4-station NOAA Tide Lag switcher (`8720218` Mayport → `8720219` Dames Pt → `8720226` Main St → `8720357` Ortega).
- **Offline-First 2026 FWC Fish Guide & Florida Permits:**
  - PWA `manifest.json` + Service Worker (`public/sw.js`, `duvalwaters-offline-v1.8`) precaching `data/fish_guide_2026.json`, `data/permits_2026.json`, `data/nefl_habitat_bait_matrix_v1.json`, `data/nefl_angler_boating_glossary_v1.json`, `public/js/catch_log.js`, and `public/js/habitat_engine.js` for zero-signal creeks and offshore reefs (while never caching `/health`, `/healthz`, or `/api/health`).
- **Option A — Precision Chartplotter HUD & Glare-Defeating Sunlight Mode:**
  - Compact ~21% fixed chrome (~79% visible map canvas on 375px), floating thumb-reach HUD pills (`Hull`, `Mayport Chop`, `+ Log`, `Layers`, `GPS`, `Duval`), single-axis hairline dividers across all views, and a strict `>=13px` outdoor legibility floor with bold `tabular-nums` telemetry.
  - One-tap high-contrast Sunlight Mode toggle strips all blur, forces opaque `#FFFFFF` HUD surfaces, and swaps the zero-key Esri basemap from **Esri World Dark Gray Base + Reference** to **Esri World Street Map**.

## Project Layout
- `server/` — `index.js`, `security.js`, `water_poller.js`, `marine_poller.js`, `fwc_poller.js`, `export_audit.js`
- `types/` & `tsconfig.json` — incremental strict TypeScript definitions (`types/api.d.ts`, zero runtime impact)
- `public/` — `index.html`, `manifest.json`, `sw.js`, `css/styles.css`, `js/app.js`, `vendor/leaflet/`, `assets/brand/`
- `data/` — static & seed JSON datasets only (never store `.db` or `.sqlite` files here)
- `docs/` — `DESIGN_SYSTEM.md`, `CHANGELOG.md`, `AUDIT_MANIFEST.json`, `GEMINI_AUDIT_BRIEF.md`
- `render.yaml` — Render Blueprint (`healthCheckPath: /healthz`, `TRUST_PROXY_HOPS: "1"`, auto-deploy on `main`)
- `exports/` — clean audit snapshot ZIPs (gitignored)

## Quick Start (Windows / PowerShell)
```powershell
npm ci --ignore-scripts
copy .env.example .env
npm run dev
```
Open `http://localhost:3001` (health probes: `GET`/`HEAD` `/healthz` and `/api/health`).

## Create Clean Audit Snapshot ZIP
```powershell
npm run export-audit
```
Creates `exports/DuvalWaters_Audit_Snapshot_v1.8.0_YYYYMMDD.zip` containing `server/`, `public/`, `data/`, `docs/`, `types/`, `package.json`, `package-lock.json`, `tsconfig.json`, `render.yaml`, `.gitignore`, `.env.example`, and `README.md` while strictly excluding `node_modules/`, `.env`, `.env.*` (except `.env.example`), `*.db*`, `*.sqlite*`, `*.key`, `*.pem`, `exports/`, `.git/`, and `_backups/`.
