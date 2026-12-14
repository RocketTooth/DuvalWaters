# DuvalWaters — Mobile-First Jacksonville River, Creek, Tide & Angler GIS (v1.3)

Part of the **Duval Civic-Tech Suite** (`DuvalRadar` • `DuvalWaters` • `DuvalPulse`). Built mobile-first for `375px–430px` phones on the water (scaling to desktop split-screen at `>=1024px`), security-hardened with `helmet` and `express-rate-limit`, and powered 100% by zero-key public federal, state, and municipal APIs.

## Core Modules & Zero-Key Live Feeds
- **Interactive River, Creek & Fishing Map (Full-Bleed Mobile + Swipeable Sheet):**
  - 18 curated Duval fishing hotspots with target species, best tide, recommended bait, pro tips, and 1-tap **Navigate in Google Maps** / **Street View**.
  - 48 COJ boat ramps & kayak launches enriched server-side with **FWC Florida Boat Ramp Inventory** (lanes, trailer spaces, fees, water type).
  - 9 verified local Jacksonville bait & tackle shops and 8 USGS streamgages.
  - Toggleable bonus GIS layers (cached 30–60 min server-side): **FWC Artificial Reefs**, **FWC Manatee & Boating Speed Zones (MapServers 9 & 10)**, and **FDEP Daily Blue-Green Algal Bloom Site Visits**.
- **Live Tides, Marine Conditions Strip & St. Johns Backflow:**
  - Live **Marine Conditions Strip** pulling NWS Marine Zone `AMZ452` advisories, NOAA CO-OPS Mayport (`8720218`) water temp/wind/barometer, and NDBC Waverider Buoy `41117` swell height/period.
  - Live USGS Site `02246500` St. Johns River reversing discharge + 24-hr sparkline.
  - 4-station NOAA Tide Lag switcher (`8720218` Mayport → `8720219` Dames Pt → `8720226` Main St → `8720357` Ortega).
- **Offline-First 2026 FWC Fish Guide & Florida Permits:**
  - PWA `manifest.json` + Service Worker (`public/sw.js`) precaching `data/fish_guide_2026.json` and `data/permits_2026.json` for zero-signal creeks and offshore reefs.
- **Glare-Defeating Sunlight Mode:**
  - One-tap high-contrast Sunlight Mode toggle that also switches Leaflet basemap tiles from CARTO Dark Matter to CARTO Voyager.

## Project Layout
- `server/` — `index.js`, `security.js`, `water_poller.js`, `marine_poller.js`, `fwc_poller.js`, `export_audit.js`
- `public/` — `index.html`, `manifest.json`, `sw.js`, `css/styles.css`, `js/app.js`, `assets/brand/`
- `data/` — static & seed JSON datasets only (never store `.db` files here)
- `docs/` — `DESIGN_SYSTEM.md`, `CHANGELOG.md`, `AUDIT_MANIFEST.json`
- `exports/` — clean audit snapshot ZIPs (gitignored)

## Quick Start (Windows / PowerShell)
```powershell
npm install
copy .env.example .env
npm run dev
```
Open `http://localhost:3001`.

## Create Clean Audit Snapshot ZIP
```powershell
npm run export-audit
```
Creates `exports/DuvalWaters_Audit_Snapshot_YYYYMMDD.zip` containing `server/`, `public/`, `data/`, `docs/`, `package.json`, `.env.example`, and `README.md` while strictly excluding `node_modules/`, `.env`, `*.db`, `*.db-wal`, `*.db-shm`, and `exports/`.
