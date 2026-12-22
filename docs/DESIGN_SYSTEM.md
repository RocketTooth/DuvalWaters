# DuvalWaters Design System (v1.6.0 — Mobile-First De-Boxed On-The-Water)

## 1. Breakpoints & Viewport Discipline
- **Primary Target:** `375px–430px` phone screens (iPhone SE/14 Pro/15 Pro, Pixel 7/8) held one-handed on a boat, kayak, pier, or creek bank.
- **Viewport Height:** `100dvh` with `viewport-fit=cover` and CSS safe-area insets (`env(safe-area-inset-top)` / `env(safe-area-inset-bottom)`).
- **Horizontal Scroll:** Strictly forbidden (`max-width: 100vw; overflow-x: hidden`).
- **Narrow Header Breathing Room (`<= 430px`):** `.brand-sub` hides below `430px` so the brand, Launch Index pill, and Sunlight toggle never crowd or wrap; `.sun-label` hides below `410px`.
- **Tablet Enhancement:** `>= 640px` upgrades metric strip to 4 columns and content sections to 2 columns.
- **Desktop Split-Screen:** Transitions at `>= 1024px` ONLY — hides the 5-tab mobile bottom nav bar, mobile floating pills, and bottom sheet, revealing the top desktop nav bar and `370px` split-screen GIS sidebar.

## 2. Color Tokens, De-Boxed Hairlines & Glare-Defeating Sunlight Mode
### Default Dark Marine Theme (`data-theme="dark"`)
| Token | Value | Role |
|---|---|---|
| `--bg` | `#070D19` | Primary deep marine navy canvas |
| `--surface-solid` | `#0B1426` | App bars, bottom nav, bottom sheet, drawers |
| `--hud-bg` | `rgba(11, 20, 38, 0.78)` | Translucent blurred HUD pills, Layers drawer & toasts (Dark Marine only) |
| `--hud-blur` | `blur(12px) saturate(140%)` | Backdrop blur on floating HUD controls (disabled in Sunlight & reduced-transparency) |
| `--hairline` | `rgba(148, 163, 184, 0.16)` | Single-axis editorial dividers replacing nested box borders across Tides, Fish Guide & Bait/Permits |
| `--card` | `#111C33` | Elevated content surfaces & interactive controls |
| `--teal` | `#00D4B4` | Primary action, active tab, hotspots, high tide, Go Launch Index |
| `--amber` | `#F59E0B` | Secondary accent, bait shops, low tide, Caution Launch Index, Bite Window |
| `--cyan` | `#38BDF8` | COJ boat ramps, external links |
| `--red` | `#F43F5E` | USGS reversing gauges, Stay Inshore / Red Tide alerts |
| `--text` | `#F8FAFC` | Primary copy (WCAG AAA on `#070D19`) |

### High-Contrast Sunlight Mode (`data-theme="sunlight"`) & Reduced Transparency
Toggled via a single 44px+ header button and persisted in `localStorage`:
- Switches surfaces to crisp opaque `#FFFFFF` / `#F1F5F9` (`--hud-bg: #FFFFFF`, `--hud-blur: none`, `--hairline: #CBD5E1`) with `#020617` ink and zero translucent glass layers outdoors.
- `@media (prefers-reduced-transparency: reduce)` also forces opaque HUD surfaces (`#FFFFFF` in Sunlight Mode, `--surface-solid` in Dark Mode) and disables `backdrop-filter`.
- Darkens accents (`--teal: #0F766E`, `--amber: #B45309`, `--red: #BE123C`) for outdoor glare readability.
- Automatically swaps the zero-key Esri ArcGIS basemap from **Esri World Dark Gray Base + Reference** to **Esri World Street Map** light tiles.

## 3. Touch Targets, Typography & Wet-Hands Ergonomics
- **Minimum Touch Target:** `44px × 44px` across all nav buttons, toggles, Launch Index pill, snap buttons, layer checkboxes, station chips, and Google Maps CTAs.
- **Minimum Input Font Size:** `16px` on all `<input type="search">` elements to prevent iOS Safari focus auto-zoom.
- **Telemetry Readability:** `.brand-sub` (`12px`) and `.launch-index-pill` (`12.5px`) sit at 12–13px minimum; all numeric telemetry (`.metric-value`, `.bite-window-time`, `.flow-readout`, `.tide-row`, `.launch-index-pill`, `.spec-val`, badges) applies `font-variant-numeric: tabular-nums`.
- **Font Families:** `Space Grotesk` (headings/brand), `Inter` (UI/body), `JetBrains Mono` (telemetry, coordinates, slot limits, tide timestamps).
- **Swipeable Bottom Sheet:** Three snap states (`peek`, `half`, `full`) supporting pointer/touch drag gestures and one-tap snap buttons.
- **Zero Inline Scripts & Zero Inline Layout Styles:** Helmet CSP enforces `script-src 'self'`; spacing utilities (`.section-gap-top`, `.section-gap-bottom`) live in `public/css/styles.css`.

## 4. Brand Assets
- Official leaping-redfish emblem: `public/assets/brand/duvalwaters-logo.jpg` plus `duvalwaters-icon-192.png` and `duvalwaters-icon-512.png` (used in header, favicon, `apple-touch-icon`, Open Graph metadata, and PWA `manifest.json`).
