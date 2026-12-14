# DuvalWaters Design System (v1.3 — Mobile-First On-The-Water)

## 1. Breakpoints & Viewport Discipline
- **Primary Target:** `375px–430px` phone screens (iPhone SE/14 Pro/15 Pro, Pixel 7/8) held one-handed on a boat, kayak, pier, or creek bank.
- **Viewport Height:** `100dvh` with `viewport-fit=cover` and CSS safe-area insets (`env(safe-area-inset-top)` / `env(safe-area-inset-bottom)`).
- **Horizontal Scroll:** Strictly forbidden (`max-width: 100vw; overflow-x: hidden`).
- **Tablet Enhancement:** `>= 640px` upgrades metric strip to 4 columns and content cards to 2 columns.
- **Desktop Split-Screen:** Transitions at `>= 1024px` ONLY — hides the 5-tab mobile bottom nav bar, mobile floating pills, and bottom sheet, revealing the top desktop nav bar and `370px` split-screen GIS sidebar.

## 2. Color Tokens & Glare-Defeating Sunlight Mode
### Default Dark Marine Theme (`data-theme="dark"`)
| Token | Value | Role |
|---|---|---|
| `--bg` | `#070D19` | Primary deep marine navy canvas |
| `--surface-solid` | `#0B1426` | App bars, bottom nav, bottom sheet, drawers |
| `--card` | `#111C33` | Elevated content cards & metric tiles |
| `--teal` | `#00D4B4` | Primary action, active tab, hotspots, high tide |
| `--amber` | `#F59E0B` | Secondary accent, bait shops, low tide, advisories |
| `--cyan` | `#38BDF8` | COJ boat ramps, external links |
| `--red` | `#F43F5E` | USGS reversing gauges, alerts |
| `--text` | `#F8FAFC` | Primary copy (WCAG AAA on `#070D19`) |

### High-Contrast Sunlight Mode (`data-theme="sunlight"`)
Toggled via a single 44px+ header button and persisted in `localStorage`:
- Switches surfaces to crisp `#FFFFFF` / `#F1F5F9` with `#020617` ink and `1.5px–2px` borders.
- Darkens accents (`--teal: #0F766E`, `--amber: #B45309`, `--red: #BE123C`) for outdoor glare readability.
- Automatically swaps the Leaflet basemap from CARTO Dark Matter to CARTO Voyager light tiles.

## 3. Touch Targets, Typography & Wet-Hands Ergonomics
- **Minimum Touch Target:** `44px × 44px` across all nav buttons, toggles, snap buttons, layer checkboxes, station chips, and Google Maps CTAs.
- **Minimum Input Font Size:** `16px` on all `<input type="search">` elements to prevent iOS Safari focus auto-zoom.
- **Font Families:** `Space Grotesk` (headings/brand), `Inter` (UI/body), `JetBrains Mono` (telemetry, coordinates, slot limits, tide timestamps).
- **Swipeable Bottom Sheet:** Three snap states (`peek`, `half`, `full`) supporting pointer/touch drag gestures and one-tap snap buttons.

## 4. Brand Assets
- Official leaping-redfish emblem: `public/assets/brand/duvalwaters-logo.jpg` (used in header, favicon, `apple-touch-icon`, Open Graph metadata, and PWA `manifest.json`).
