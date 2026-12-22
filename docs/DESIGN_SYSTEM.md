# DuvalWaters Design System (v1.8.0 — Option A: Precision Chartplotter HUD)

## 1. Breakpoints, Chartplotter Chrome Budget & Viewport Discipline
- **Primary Target:** `375px–430px` phone screens held one-handed on a boat, kayak, pier, or creek bank.
- **Fixed Chrome Budget (~21% Chrome / ~79% Visible Map Canvas on 375×812px):**
  - Compact single-row Header: `48px` (`--header-h: 48px`) housing Brand, compact Launch Index pill, Sunlight toggle, and pulsing Offline dot.
  - Compact Bottom Navigation: `54px` (`--bottom-nav-h: 54px`) with 5 short 13px tabs (`Map`, `Tides`, `Fish`, `Log`, `Info`).
  - Collapsed Map Peek Sheet: `64px` (`translateY(calc(100% - 64px))`) — drag grabber + single compact hotspot title row + 1-tap expand toggle (`>=44px`).
  - Total fixed chrome: `166px` (~20.4% of 812px viewport → **~79.6% open chartplotter canvas**).
- **Floating Thumb-Reach Chartplotter HUD:**
  - Top-right/top-left compact HUD: 1-tap **Hull** selector pill (`Kayak` / `Flats` / `Bay` / `Bank`, expandable inline strip) + conditional **Mayport Chop** warning pill when opposing wind > 12 kt.
  - Lower thumb-zone HUD (floating directly above the 64px peek sheet): **`+ Log`** (1-tap Catch Log trigger), **`Layers (N)`**, **`GPS`**, and **`Duval`**.
- **Viewport Height & Overflow:** `100dvh`, `viewport-fit=cover`, safe-area insets, strict `overflow-x: hidden`.
- **Desktop Split-Screen (`>=1024px`):** Hides mobile bottom nav, Layers drawer, and bottom sheet; reveals top desktop tabs (`Map`, `Tides`, `Fish Guide`, `Catch Log`, `Bait & 101`) and `370px` split-screen GIS sidebar.

## 2. De-Boxed Hairline Architecture & Dual-Mode Outdoor Glare Rules
- **De-Boxed Layout:** Nested bordered cards across Map sheets, Tides, Catch Log, Fish Guide, Bait, Permits, and Learn 101 are replaced by open typographic sections separated by subtle single-axis horizontal hairline dividers (`border-bottom: 1px solid var(--hairline)`).
- **Default Dark Marine Theme (`data-theme="dark"`):**
  - `--bg: #070D19`, `--surface-solid: #0B1426`, `--hairline: rgba(148, 163, 184, 0.16)`, `--teal: #00D4B4`, `--amber: #F59E0B`, `--cyan: #38BDF8`, `--red: #F43F5E`, `--text: #F8FAFC`.
  - Floating HUD pills use sleek translucent frosted glass (`--hud-bg: rgba(11, 20, 38, 0.72)`, `--hud-blur: blur(14px) saturate(160%)`) over the dark Esri World Dark Gray chart canvas.
- **High-Contrast Sunlight Mode (`html[data-theme="sunlight"]`) & Reduced Transparency:**
  - Zero muddy translucent blur (`--hud-bg: #FFFFFF`, `--hud-blur: none`, `backdrop-filter: none`).
  - Crisp opaque `#FFFFFF` HUD pills and surfaces, `#020617` ink, darkened WCAG AA/AAA outdoor accents (`--teal: #0F766E`, `--amber: #B45309`, `--red: #BE123C`), and automatic swap to zero-key **Esri World Street Map** light tiles.
  - `@media (prefers-reduced-transparency: reduce)` also disables all `backdrop-filter` blur and enforces opaque surfaces.

## 3. Strict 13px Outdoor Legibility Floor & Wet-Hands Ergonomics
- **Strict Typography Floor:** **0** rules below `13px` — every body copy, label, nav item, pill, badge, and telemetry value is **`>=13px`**.
- **Bold Tabular Telemetry:** `font-variant-numeric: tabular-nums` + bold weight on tides, wind, gusts, barometer, swell, flow, counts, and catch lengths (`JetBrains Mono`).
- **Minimum Touch Target:** `>=44px × 44px` across all nav buttons, HUD pills, hull chips, toggles, layer rows, and CTAs.
- **Minimum Input Font Size:** `>=16px` on all `<input>` and `<textarea>` elements to prevent iOS auto-zoom.
- **Zero External Font CDNs:** Uses native system geometric sans (`--font-display`, `--font-sans`) and monospace (`--font-mono`) stacks with zero `fonts.googleapis.com` / `fonts.gstatic.com` calls or CSP hosts.
- **Zero Inline Scripts & Zero Inline Styles:** Helmet CSP enforces `script-src 'self'` and `font-src 'self'`; zero `style=` attributes in `public/index.html`.

## 4. Brand Assets
- Official leaping-redfish emblem: `public/assets/brand/duvalwaters-logo.jpg`, `duvalwaters-icon-192.png`, and `duvalwaters-icon-512.png`.
