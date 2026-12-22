# DuvalWaters v1.6.0 — 6-Specialist Gemini Audit Brief

Upload `DuvalWaters_Audit_Snapshot_v1.6.0_20261222.zip` into Gemini and paste the prompt below to run a full 6-specialist review.

---

## Copy-Paste Gemini 6-Specialist Audit Prompt

```text
You are a 6-specialist engineering, GIS, security, and product review panel auditing the attached DuvalWaters v1.6.0 codebase (`DuvalWaters_Audit_Snapshot_v1.6.0_YYYYMMDD.zip`). Start by reading `docs/AUDIT_MANIFEST.json`, `docs/DESIGN_SYSTEM.md`, `render.yaml`, `tsconfig.json`, `types/api.d.ts`, `server/security.js`, `server/index.js`, `server/marine_poller.js`, `server/fwc_poller.js`, `server/export_audit.js`, `public/index.html`, `public/css/styles.css`, `public/js/app.js`, `public/js/catch_log.js`, and `public/sw.js`.

Evaluate the build strictly across these 6 specialist lenses and return a severity-ranked table (Critical / High / Medium / Low) with exact file paths, line references, and concrete code fixes:

1. Security & Privacy Specialist:
   - Audit `server/security.js` Helmet CSP (`script-src`, `style-src`, `connect-src`, `img-src`, `frame-ancestors`), production-gated localhost CORS checks, `TRUST_PROXY_HOPS` handling, `isHealthProbe()` GET/HEAD exemptions (`/health`, `/healthz`, `/api/health`), `buildCompositeRateLimitKey()` + secondary IP ceiling rate limiting (`Retry-After: 60` on 429), station/query sanitization, and `esc()` / `safeUrl()` usage in `public/js/app.js`.
   - Confirm zero secrets, zero `.env` / `.env.*` (except `.env.example`), zero `*.key` / `*.pem`, zero `node_modules/`, zero `.git/`, and zero `*.db*` / `*.sqlite*` files leaked into the archive.

2. Mobile-First On-The-Water UX & Accessibility Specialist (375px–430px first, >=1024px desktop):
   - Verify `100dvh`, `viewport-fit=cover`, safe-area insets, zero horizontal scroll (`overflow-x: hidden`), `>=44px` touch targets, `>=16px` input fonts, 5-tab bottom nav ergonomics, swipeable bottom sheet (`peek`/`half`/`full`) edge cases, and Sunlight Mode glare contrast + Leaflet basemap swap.

3. GIS, Hydrology & Zero-Key Telemetry Specialist:
   - Audit upstream endpoints, ArcGIS query parameters, field mappings, cache TTLs (15–60 min), timeouts, RFC 6585/9110 `Retry-After` + jittered exponential backoff on HTTP 429/503, and seed fallbacks across NOAA CO-OPS (`8720218` chain), USGS (`02246500`), NWS (`AMZ452`), NDBC (`41117`), FWC Artificial Reefs (`MapServer/12`), FWC Manatee/Boating Zones (`MapServer/9` & `10`), FWC Boat Ramp Inventory (`MapServer/4`), FDEP Algal Blooms (`FeatureServer/0`), NOAA Shipwrecks (`MapServer/39`), and FWC Red Tide (`MapServer/7`).

4. PWA & Offline Resilience Specialist:
   - Audit `public/manifest.json` and `public/sw.js` caching strategy for zero-signal creeks/offshore access to `data/fish_guide_2026.json` and `data/permits_2026.json`, cache invalidation, and graceful degradation when Leaflet tiles or live feeds are unreachable.

5. Performance & Maintainability Specialist:
   - Check memory/cache bounds, server startup/shutdown safety, lazy-loading of heavy GeoJSON layers, DOM re-render efficiency, incremental TypeScript strictness (`tsconfig.json`, `types/api.d.ts`), and adherence to deterministic directory hygiene.

6. Jacksonville / NE Florida Angler Product Specialist:
   - Review usability for real Duval County anglers (Mayport Jetties, Sisters/Clapboard/Browns Creeks, St. Johns backflow tide-chasing, 48 COJ ramps, Launch Index & Best 3-Hour Bite Window, 2026 FWC slot/bag limits, and GoOutdoorsFlorida.com licensing clarity).

Finish with:
- Overall Launch Readiness Score (0–100)
- Top 5 highest-ROI fixes to apply in Antigravity before deploying to production.
```
