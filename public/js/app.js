/**
 * DuvalWaters v1.8.0 — Option A: Precision Chartplotter HUD Client Application
 * Zero inline scripts; zero external font CDNs; self-hosted Leaflet 1.9.4; strict HTML escaping;
 * NEFL Habitat-to-Bait Engine + Offline Glossary; Go/No-Go by Hull; Mayport Chop; Catch Log.
 */
import {
  listCatches,
  addCatch,
  deleteCatch,
  buildCatchesJson,
  buildCatchesCsv,
  downloadExportBlob,
} from './catch_log.js';
import {
  loadHabitatAndGlossary,
  getSpotHabitatGuidance,
  getCachedGlossary,
  findGlossaryEntry,
  buildGlossaryHighlightFragment,
  FWC_OFFICIAL_URL,
} from './habitat_engine.js';

const HULL_PROFILES = {
  kayak: {
    key: 'kayak',
    label: 'Kayak',
    short: 'KAYAK',
    goWind: 8,
    cautionWind: 12,
    goGust: 11,
    cautionGust: 15,
    goSwell: 1.5,
    cautionSwell: 2.5,
    cautionCfs: 25000,
    roughCfs: 45000,
    roughNote: 'Wind, swell, or river current too heavy for kayaks — stick to sheltered creek bends or postpone.',
    cautionNote: 'Light chop / current — hug leeward Timucuan creek shorelines and avoid open river crossings.',
    goNote: 'Calm paddle window for creeks, ICW marshes, and protected launch coves.',
  },
  skiff: {
    key: 'skiff',
    label: 'Flats Skiff',
    short: 'SKIFF',
    goWind: 10,
    cautionWind: 15,
    goGust: 14,
    cautionGust: 19,
    goSwell: 2.2,
    cautionSwell: 3.5,
    cautionCfs: 35000,
    roughCfs: 60000,
    roughNote: 'Too bumpy for low-freeboard skiffs — stay in protected Sisters/Clapboard creeks & ICW.',
    cautionNote: 'Moderate chop — workable inside river/ICW; skip Mayport Inlet bar.',
    goNote: 'Clean flats & river launch window; watch Mayport tidal rips on strong ebbs.',
  },
  bay: {
    key: 'bay',
    label: 'Bay Boat',
    short: 'BAY',
    goWind: 12,
    cautionWind: 18,
    goGust: 16,
    cautionGust: 22,
    goSwell: 3.0,
    cautionSwell: 5.0,
    cautionCfs: 55000,
    roughCfs: 85000,
    roughNote: 'Rough inlet/offshore conditions — stick to protected Timucuan creeks, ICW, Trout or Ortega rivers.',
    cautionNote: 'Manageable inside the St. Johns & ICW; use caution crossing Mayport Inlet.',
    goNote: 'Favorable nearshore & inlet launch window; still watch Mayport tidal rips.',
  },
  bank: {
    key: 'bank',
    label: 'Bank/Pier',
    short: 'BANK',
    goWind: 15,
    cautionWind: 22,
    goGust: 20,
    cautionGust: 28,
    goSwell: 5.0,
    cautionSwell: 7.5,
    cautionCfs: 75000,
    roughCfs: 110000,
    roughNote: 'High wind / marine advisory — unsafe surf/pier exposure; try sheltered creek banks or wait it out.',
    cautionNote: 'Breezy casting & heavier surf — size up pyramid weights on beaches or fish leeward piers.',
    goNote: 'Comfortable bank, pier, jetty-walk, and surf fishing conditions.',
  },
};

const COMPASS_TO_DEG = {
  N: 0, NNE: 22.5, NE: 45, ENE: 67.5,
  E: 90, ESE: 112.5, SE: 135, SSE: 157.5,
  S: 180, SSW: 202.5, SW: 225, WSW: 247.5,
  W: 270, WNW: 292.5, NW: 315, NNW: 337.5,
};

const HAZARD_RADIUS_MILES = 2.5;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}[c]));

const safeUrl = (url) => {
  try {
    const parsed = new URL(String(url));
    return (parsed.protocol === 'https:' || parsed.protocol === 'http:') ? parsed.href : '#';
  } catch {
    return '#';
  }
};

const gmDir = (lat, lon) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${lat},${lon}`)}&travelmode=driving`;
const gmPano = (lat, lon) => `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${encodeURIComponent(`${lat},${lon}`)}`;

const STATION_LABELS = {
  '8720218': 'Mayport Bar Pilot Dock (8720218 • Inlet Mi 0)',
  '8720219': 'Dames Point Bridge (8720219 • ~50 min lag)',
  '8720226': 'Main St Bridge / Downtown (8720226 • ~1h 55m lag)',
  '8720357': 'Ortega / I-295 Buckman (8720357 • ~2h 45m+ lag)',
};

const LAYER_CONFIG = [
  { id: 'hotspots', group: 'Core Duval Layers', label: '18 Fishing Hotspots', color: '#00D4B4', defaultOn: true },
  { id: 'ramps', group: 'Core Duval Layers', label: '48 Boat Ramps & Kayaks', color: '#38BDF8', defaultOn: true },
  { id: 'bait', group: 'Core Duval Layers', label: '9 Local Bait & Tackle', color: '#F59E0B', defaultOn: true },
  { id: 'usgs', group: 'Core Duval Layers', label: '8 USGS Reversing Gauges', color: '#F43F5E', defaultOn: true },
  { id: 'reefs', group: 'Bonus Zero-Key GIS Layers', label: 'FWC Artificial Reefs', color: '#A78BFA', defaultOn: false },
  { id: 'shipwrecks', group: 'Bonus Zero-Key GIS Layers', label: 'NOAA Charted Shipwrecks', color: '#E879F9', defaultOn: false },
  { id: 'speedZones', group: 'Bonus Zero-Key GIS Layers', label: 'FWC Manatee & Speed Zones', color: '#FB7185', defaultOn: false },
  { id: 'algalBlooms', group: 'Bonus Zero-Key GIS Layers', label: 'FDEP Blue-Green Algal Blooms', color: '#84CC16', defaultOn: false },
  { id: 'redTide', group: 'Bonus Zero-Key GIS Layers', label: 'FWC Red Tide (Karenia brevis)', color: '#EF4444', defaultOn: false },
];

const state = {
  map: null,
  baseTileLayer: null,
  refTileLayer: null,
  userLocationMarker: null,
  layers: {},
  layersMounted: false,
  layerActive: {
    hotspots: true,
    ramps: true,
    bait: true,
    usgs: true,
    reefs: false,
    shipwrecks: false,
    speedZones: false,
    algalBlooms: false,
    redTide: false,
  },
  layerLoaded: {
    reefs: false,
    shipwrecks: false,
    speedZones: false,
    algalBlooms: false,
    redTide: false,
    rampsEnriched: false,
  },
  layerCounts: {
    hotspots: 0,
    ramps: 0,
    bait: 0,
    usgs: 0,
    reefs: 'tap',
    shipwrecks: 'tap',
    speedZones: 'tap',
    algalBlooms: 'tap',
    redTide: 'tap',
  },
  data: null,
  marineConditions: null,
  backflowData: null,
  tidesData: null,
  launchIndex: null,
  hull: 'bay',
  mayportChop: null,
  baroTrend: '',
  catches: [],
  pendingDeleteCatchId: null,
  catchSpotContext: '',
  activeRedTideHazards: [],
  activeAlgalBloomHazards: [],
  cachedReefs: [],
  enrichedRamps: null,
  activeSpotContext: null,
  habitatSeasonOverride: null,
  habitatTideOverride: null,
  habitatRigExpanded: false,
  glossaryCategory: 'all',
  glossaryQuery: '',
  activeTooltipTerm: '',
  selectedHotspotIdx: 0,
  sheetSnap: 'peek',
  sunlight: false,
  tidesLoadedStation: null,
  toastTimer: null,
  lastTileErrorAt: 0,
};

// ---------------- User-Facing Map Toast ----------------
function showMapToast(message, durationMs = 4200) {
  const toast = document.getElementById('map-status-toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.remove('hidden');
  if (state.toastTimer) clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => {
    toast.classList.add('hidden');
  }, durationMs);
}

// ---------------- Service Worker & Online/Offline Status ----------------
function initPWA() {
  if ('serviceWorker' in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let reloading = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || reloading) return;
      reloading = true;
      window.location.reload();
    });

    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js', { updateViaCache: 'none' })
        .then((reg) => {
          reg.update().catch(() => {});
        })
        .catch(() => {});
    });
  }

  const offlinePill = document.getElementById('offline-pill');
  const syncNetworkUI = () => {
    if (!offlinePill) return;
    offlinePill.classList.toggle('hidden', navigator.onLine);
  };
  window.addEventListener('online', syncNetworkUI);
  window.addEventListener('offline', syncNetworkUI);
  syncNetworkUI();
}

// ---------------- Sunlight Mode (High-Contrast Glare Toggle) ----------------
function applyTheme(sunlight) {
  state.sunlight = Boolean(sunlight);
  document.documentElement.setAttribute('data-theme', state.sunlight ? 'sunlight' : 'dark');
  const btn = document.getElementById('sunlight-toggle');
  const metaTheme = document.getElementById('meta-theme-color');
  if (btn) {
    btn.setAttribute('aria-pressed', String(state.sunlight));
    const lbl = btn.querySelector('.sun-label');
    if (lbl) lbl.textContent = state.sunlight ? 'Dark' : 'Sun';
  }
  if (metaTheme) {
    metaTheme.setAttribute('content', state.sunlight ? '#FFFFFF' : '#070D19');
  }
  try {
    localStorage.setItem('duvalwaters_theme', state.sunlight ? 'sunlight' : 'dark');
  } catch {}
  updateBasemapTiles();
}

function updateBasemapTiles() {
  if (!state.map || typeof L === 'undefined') return;
  if (state.baseTileLayer) {
    state.baseTileLayer.off('tileerror');
    state.map.removeLayer(state.baseTileLayer);
    state.baseTileLayer = null;
  }
  if (state.refTileLayer) {
    state.map.removeLayer(state.refTileLayer);
    state.refTileLayer = null;
  }

  const onTileError = () => {
    const now = Date.now();
    if (now - state.lastTileErrorAt > 15000) {
      state.lastTileErrorAt = now;
      showMapToast('Map tiles unavailable offline — hotspot cards, Fish Guide & Permits remain available.', 5000);
    }
  };

  if (state.sunlight) {
    state.baseTileLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
      {
        attribution: 'Tiles &copy; Esri | DuvalWaters GIS',
        maxZoom: 18,
      }
    );
    state.baseTileLayer.on('tileerror', onTileError);
    state.baseTileLayer.addTo(state.map);
    state.baseTileLayer.bringToBack();
  } else {
    state.baseTileLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
      {
        attribution: 'Tiles &copy; Esri | DuvalWaters GIS',
        maxNativeZoom: 16,
        maxZoom: 18,
      }
    );
    state.refTileLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
      {
        attribution: '',
        maxNativeZoom: 16,
        maxZoom: 18,
        opacity: 0.9,
      }
    );
    state.baseTileLayer.on('tileerror', onTileError);
    state.baseTileLayer.addTo(state.map);
    state.refTileLayer.addTo(state.map);
    state.refTileLayer.bringToBack();
    state.baseTileLayer.bringToBack();
  }
}

function initThemeToggle() {
  let saved = false;
  try {
    saved = localStorage.getItem('duvalwaters_theme') === 'sunlight';
  } catch {}
  applyTheme(saved);

  const btn = document.getElementById('sunlight-toggle');
  if (btn) {
    btn.addEventListener('click', () => applyTheme(!state.sunlight));
  }
}

// ---------------- Navigation Tabs ----------------
function switchTab(tabId) {
  document.querySelectorAll('.nav-tab, .bottom-nav-btn').forEach((el) => {
    el.classList.toggle('active', el.dataset.tab === tabId);
  });
  document.querySelectorAll('.view').forEach((view) => {
    view.classList.toggle('active', view.id === `view-${tabId}`);
  });
  if (tabId === 'map' && state.map) {
    setTimeout(() => state.map.invalidateSize(), 60);
  }
}

function initTabs() {
  document.querySelectorAll('.nav-tab, .bottom-nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // Scoped segmented sub-tabs (Bait & Permits, Fish Guide & Catch Log)
  document.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const scope = btn.closest('.view') || document;
      const target = btn.dataset.subtab;
      scope.querySelectorAll('.seg-btn').forEach((b) => {
        const active = b.dataset.subtab === target;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });
      scope.querySelectorAll('.subpanel').forEach((p) => {
        p.classList.toggle('active', p.id === `subpanel-${target}`);
      });
    });
  });
}

// ---------------- Swipeable Mobile Bottom Sheet (64px peek / half / full) ----------------
function setSheetSnap(snap) {
  const sheet = document.getElementById('map-sheet');
  if (!sheet) return;
  state.sheetSnap = snap;
  sheet.style.transform = '';
  sheet.classList.remove('state-peek', 'state-half', 'state-full');
  sheet.classList.add(`state-${snap}`);
  document.querySelectorAll('.snap-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.snap === snap);
  });
  const expandBtn = document.getElementById('sheet-expand-btn');
  if (expandBtn) {
    expandBtn.textContent = snap === 'peek' ? 'Details ▴' : 'Close ▾';
  }
}

function initBottomSheet() {
  const sheet = document.getElementById('map-sheet');
  const handle = document.getElementById('sheet-handle-zone');
  if (!sheet || !handle) return;

  const expandBtn = document.getElementById('sheet-expand-btn');
  if (expandBtn) {
    expandBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setSheetSnap(state.sheetSnap === 'peek' ? 'half' : 'peek');
    });
  }

  document.querySelectorAll('.snap-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      setSheetSnap(btn.dataset.snap);
    });
  });

  let startY = 0;
  let startTranslate = 0;
  let dragging = false;
  let moved = false;

  const getSnapOffsetPx = (snap) => {
    const h = sheet.getBoundingClientRect().height || 500;
    if (snap === 'full') return 0;
    if (snap === 'half') return h * 0.42;
    return Math.max(0, h - 64);
  };

  handle.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.snap-btn') || e.target.closest('#sheet-expand-btn')) return;
    dragging = true;
    moved = false;
    startY = e.clientY;
    startTranslate = getSnapOffsetPx(state.sheetSnap);
    sheet.classList.add('dragging');
    handle.setPointerCapture(e.pointerId);
  });

  handle.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dy = e.clientY - startY;
    if (Math.abs(dy) > 6) moved = true;
    const maxOffset = getSnapOffsetPx('peek');
    const next = Math.max(0, Math.min(maxOffset, startTranslate + dy));
    sheet.style.transform = `translateY(${next}px)`;
  });

  const finishDrag = (e) => {
    if (!dragging) return;
    dragging = false;
    sheet.classList.remove('dragging');
    if (!moved) {
      const nextOrder = { peek: 'half', half: 'full', full: 'peek' };
      setSheetSnap(nextOrder[state.sheetSnap] || 'half');
      return;
    }
    const dy = e.clientY - startY;
    const current = startTranslate + dy;
    const offsets = [
      { snap: 'full', px: getSnapOffsetPx('full') },
      { snap: 'half', px: getSnapOffsetPx('half') },
      { snap: 'peek', px: getSnapOffsetPx('peek') },
    ];
    offsets.sort((a, b) => Math.abs(a.px - current) - Math.abs(b.px - current));
    setSheetSnap(offsets[0].snap);
  };

  handle.addEventListener('pointerup', finishDrag);
  handle.addEventListener('pointercancel', finishDrag);
  handle.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const nextOrder = { peek: 'half', half: 'full', full: 'peek' };
      setSheetSnap(nextOrder[state.sheetSnap] || 'half');
    }
  });
}

// ---------------- One-Time Habitat Coachmark & Offline Glossary UI ----------------
const COACH_STORAGE_KEY = 'dw_coach_habitat_v1';
const SEEN_WHATS_HERE_KEY = 'dw_seen_whats_here_v1';
const SEASON_CYCLE = ['winter', 'spring', 'summer', 'fall'];
const SEASON_LABELS = { winter: 'Winter', spring: 'Spring', summer: 'Summer', fall: 'Fall' };
const TIDE_LABELS = { incoming: 'In', slack: 'Slack', outgoing: 'Out' };

function dismissHabitatCoachmark() {
  const el = document.getElementById('habitat-coachmark');
  if (el) el.classList.add('hidden');
  try {
    localStorage.setItem(COACH_STORAGE_KEY, '1');
  } catch {}
}

function initHabitatCoachmark() {
  const el = document.getElementById('habitat-coachmark');
  const btn = document.getElementById('coachmark-dismiss-btn');
  if (!el) return;
  let seen = false;
  try {
    seen = localStorage.getItem(COACH_STORAGE_KEY) === '1';
  } catch {}
  if (!seen) {
    el.classList.remove('hidden');
  }
  if (btn) {
    btn.addEventListener('click', dismissHabitatCoachmark);
  }
}

function hasSeenWhatsHere() {
  try {
    return localStorage.getItem(SEEN_WHATS_HERE_KEY) === '1';
  } catch {
    return false;
  }
}

function markWhatsHereSeen() {
  try {
    localStorage.setItem(SEEN_WHATS_HERE_KEY, '1');
  } catch {}
  document.querySelectorAll('.whats-here-new-dot').forEach((dot) => dot.remove());
}

function renderGlossaryHighlightedText(el, text) {
  if (!el) return;
  el.textContent = '';
  el.appendChild(buildGlossaryHighlightFragment(text, (entry) => openGlossaryTooltip(entry)));
}

function openGlossaryTooltip(entry) {
  if (!entry) return;
  const box = document.getElementById('glossary-micro-tooltip');
  const termEl = document.getElementById('glossary-tip-term');
  const defEl = document.getElementById('glossary-tip-def');
  const exEl = document.getElementById('glossary-tip-example');
  if (!box || !termEl || !defEl || !exEl) return;

  state.activeTooltipTerm = entry.term || '';
  termEl.textContent = entry.term || '';
  defEl.textContent = entry.short_def || '';
  exEl.textContent = entry.plain_example ? `Example: ${entry.plain_example}` : '';
  box.classList.remove('hidden');
}

function closeGlossaryTooltip() {
  const box = document.getElementById('glossary-micro-tooltip');
  if (box) box.classList.add('hidden');
}

function openGlossarySheet(initialQuery = '') {
  closeGlossaryTooltip();
  const modal = document.getElementById('glossary-modal');
  const backdrop = document.getElementById('glossary-backdrop');
  const searchEl = document.getElementById('glossary-search');
  if (!modal || !backdrop) return;

  state.glossaryCategory = 'all';
  state.glossaryQuery = String(initialQuery || '').trim();
  if (searchEl) searchEl.value = state.glossaryQuery;

  renderGlossaryCategoryChips();
  renderGlossaryList();
  backdrop.classList.remove('hidden');
  modal.classList.remove('hidden');
  if (searchEl) searchEl.focus();
}

function closeGlossarySheet() {
  const modal = document.getElementById('glossary-modal');
  const backdrop = document.getElementById('glossary-backdrop');
  if (modal) modal.classList.add('hidden');
  if (backdrop) backdrop.classList.add('hidden');
}

function renderGlossaryCategoryChips() {
  const wrap = document.getElementById('glossary-cat-chips');
  const glossary = getCachedGlossary();
  if (!wrap || !glossary) return;
  wrap.textContent = '';

  const cats = [{ id: 'all', label: 'All' }, ...(glossary.categories || [])];
  for (const cat of cats) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `glossary-cat-btn${state.glossaryCategory === cat.id ? ' active' : ''}`;
    btn.textContent = cat.label;
    btn.setAttribute('aria-pressed', String(state.glossaryCategory === cat.id));
    btn.addEventListener('click', () => {
      state.glossaryCategory = cat.id;
      renderGlossaryCategoryChips();
      renderGlossaryList();
    });
    wrap.appendChild(btn);
  }
}

function renderGlossaryList() {
  const listEl = document.getElementById('glossary-list');
  const countEl = document.getElementById('glossary-count');
  const glossary = getCachedGlossary();
  if (!listEl || !glossary) return;

  const catLabels = new Map((glossary.categories || []).map((c) => [c.id, c.label]));
  const q = state.glossaryQuery.trim().toLowerCase();
  const filtered = (glossary.entries || []).filter((e) => {
    if (state.glossaryCategory !== 'all' && e.category !== state.glossaryCategory) return false;
    if (!q) return true;
    const blob = `${e.term} ${e.short_def} ${e.plain_example} ${(e.related_terms || []).join(' ')}`.toLowerCase();
    return blob.includes(q);
  });

  if (countEl) countEl.textContent = `${filtered.length} terms`;
  listEl.textContent = '';

  if (!filtered.length) {
    const empty = document.createElement('p');
    empty.className = 'muted-copy';
    empty.textContent = 'No matching glossary terms. Try clearing search or switching categories.';
    listEl.appendChild(empty);
    return;
  }

  for (const entry of filtered) {
    const art = document.createElement('article');
    art.className = 'glossary-entry';

    const head = document.createElement('div');
    head.className = 'glossary-entry-head';
    const termStrong = document.createElement('strong');
    termStrong.className = 'glossary-entry-term';
    termStrong.textContent = entry.term || '';
    const catSpan = document.createElement('span');
    catSpan.className = 'glossary-entry-cat';
    catSpan.textContent = catLabels.get(entry.category) || '';
    head.append(termStrong, catSpan);

    const defP = document.createElement('p');
    defP.className = 'glossary-entry-def';
    defP.textContent = entry.short_def || '';

    const exP = document.createElement('p');
    exP.className = 'glossary-entry-ex';
    exP.textContent = entry.plain_example ? `Example: ${entry.plain_example}` : '';

    art.append(head, defP, exP);

    if (Array.isArray(entry.related_terms) && entry.related_terms.length) {
      const relRow = document.createElement('div');
      relRow.className = 'glossary-related-row';
      for (const relName of entry.related_terms) {
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.className = 'glossary-rel-pill';
        pill.textContent = relName;
        pill.addEventListener('click', () => {
          const matched = findGlossaryEntry(relName);
          state.glossaryCategory = 'all';
          state.glossaryQuery = matched ? matched.term : relName;
          const searchEl = document.getElementById('glossary-search');
          if (searchEl) searchEl.value = state.glossaryQuery;
          renderGlossaryCategoryChips();
          renderGlossaryList();
          listEl.scrollTop = 0;
        });
        relRow.appendChild(pill);
      }
      art.appendChild(relRow);
    }

    listEl.appendChild(art);
  }
}

function initGlossarySheet() {
  const openBtn = document.getElementById('open-glossary-btn');
  const closeBtn = document.getElementById('close-glossary-modal-btn');
  const backdrop = document.getElementById('glossary-backdrop');
  const searchEl = document.getElementById('glossary-search');
  const closeTipBtn = document.getElementById('close-glossary-tip-btn');
  const fullTipBtn = document.getElementById('glossary-tip-full-btn');

  if (openBtn) openBtn.addEventListener('click', () => openGlossarySheet(''));
  if (closeBtn) closeBtn.addEventListener('click', closeGlossarySheet);
  if (backdrop) backdrop.addEventListener('click', closeGlossarySheet);
  if (closeTipBtn) closeTipBtn.addEventListener('click', closeGlossaryTooltip);
  if (fullTipBtn) {
    fullTipBtn.addEventListener('click', () => openGlossarySheet(state.activeTooltipTerm));
  }
  if (searchEl) {
    searchEl.addEventListener('input', (e) => {
      state.glossaryQuery = String(e.target.value || '');
      renderGlossaryList();
    });
  }
}

function buildWhatsHereDOM(guidance) {
  const frag = document.createDocumentFragment();
  if (!guidance || !guidance.cell) return frag;

  // Header: "What's Here" + subtle New dot + compact Glossary action
  const head = document.createElement('div');
  head.className = 'wh-head';

  const titleBtn = document.createElement('button');
  titleBtn.type = 'button';
  titleBtn.className = 'wh-title-btn';
  const titleSpan = document.createElement('span');
  titleSpan.textContent = "What's Here";
  titleBtn.appendChild(titleSpan);

  if (!hasSeenWhatsHere()) {
    const dot = document.createElement('span');
    dot.className = 'new-dot whats-here-new-dot';
    dot.setAttribute('aria-label', 'New habitat and bait guide');
    titleBtn.appendChild(dot);
  }
  titleBtn.addEventListener('click', () => {
    markWhatsHereSeen();
    state.habitatRigExpanded = !state.habitatRigExpanded;
    renderWhatsHere();
  });

  const glossBtn = document.createElement('button');
  glossBtn.type = 'button';
  glossBtn.className = 'wh-glossary-btn';
  glossBtn.textContent = 'Glossary';
  glossBtn.addEventListener('click', () => {
    markWhatsHereSeen();
    openGlossarySheet('');
  });

  head.append(titleBtn, glossBtn);
  frag.appendChild(head);

  // Habitat badge + Estimated habitat pill
  const badges = document.createElement('div');
  badges.className = 'wh-badges-row';
  const habPill = document.createElement('span');
  habPill.className = 'pill pill-teal';
  habPill.textContent = guidance.habitatLabel;
  badges.appendChild(habPill);

  if (guidance.estimated) {
    const estPill = document.createElement('span');
    estPill.className = 'wh-est-pill';
    estPill.textContent = 'Estimated habitat';
    badges.appendChild(estPill);
  }
  frag.appendChild(badges);

  // Tappable Season + Tide Stage (In | Slack | Out) pills
  const controls = document.createElement('div');
  controls.className = 'wh-controls-row';

  const seasonBtn = document.createElement('button');
  seasonBtn.type = 'button';
  seasonBtn.className = 'wh-season-btn';
  seasonBtn.textContent = `${SEASON_LABELS[guidance.season] || guidance.season} ▾`;
  seasonBtn.setAttribute('aria-label', 'Switch season for habitat matrix');
  seasonBtn.addEventListener('click', () => {
    markWhatsHereSeen();
    const curIdx = SEASON_CYCLE.indexOf(guidance.season);
    state.habitatSeasonOverride = SEASON_CYCLE[(curIdx + 1) % SEASON_CYCLE.length];
    renderWhatsHere();
  });

  const tideGroup = document.createElement('div');
  tideGroup.className = 'wh-tide-group';
  tideGroup.setAttribute('role', 'group');
  tideGroup.setAttribute('aria-label', 'Select tide stage');
  for (const stageKey of ['incoming', 'slack', 'outgoing']) {
    const tBtn = document.createElement('button');
    tBtn.type = 'button';
    tBtn.className = `wh-tide-btn${guidance.tideStage === stageKey ? ' active' : ''}`;
    tBtn.textContent = TIDE_LABELS[stageKey];
    tBtn.setAttribute('aria-pressed', String(guidance.tideStage === stageKey));
    tBtn.addEventListener('click', () => {
      markWhatsHereSeen();
      state.habitatTideOverride = stageKey;
      renderWhatsHere();
    });
    tideGroup.appendChild(tBtn);
  }

  controls.append(seasonBtn, tideGroup);
  frag.appendChild(controls);

  // Top 3 target species (name + concise slot/bag + closure/rule pills)
  const spList = document.createElement('div');
  spList.className = 'wh-species-list';
  for (const sp of guidance.topSpecies) {
    const row = document.createElement('div');
    row.className = 'wh-species-row';

    const nameEl = document.createElement('span');
    nameEl.className = 'wh-species-name';
    nameEl.textContent = sp.commonName;

    const metaEl = document.createElement('span');
    metaEl.className = 'wh-species-meta';
    const slotTxt = document.createElement('span');
    slotTxt.textContent = `${sp.sizeLimit} · ${sp.bagCompact}`;
    metaEl.appendChild(slotTxt);

    if (sp.closure?.badge) {
      const cBadge = document.createElement('span');
      const cls = sp.closure.closedNow
        ? 'wh-closure-closed'
        : (sp.closure.severity === 'warn' ? 'wh-closure-warn' : 'wh-closure-rule');
      cBadge.className = `wh-closure-badge ${cls}`;
      cBadge.textContent = sp.closure.badge;
      metaEl.appendChild(cBadge);
    }

    row.append(nameEl, metaEl);
    spList.appendChild(row);
  }
  frag.appendChild(spList);

  // 1-line Holding Zone + Natural & Artificial Bait (with dotted-underline glossary links)
  const makeHighlightedLine = (label, text) => {
    const p = document.createElement('p');
    p.className = 'wh-line';
    const strong = document.createElement('strong');
    strong.textContent = `${label}: `;
    p.appendChild(strong);
    p.appendChild(buildGlossaryHighlightFragment(text, (entry) => openGlossaryTooltip(entry)));
    return p;
  };

  frag.appendChild(makeHighlightedLine('Holding Zone', guidance.cell.holding_zone || ''));
  frag.appendChild(makeHighlightedLine('Natural', (guidance.cell.natural_baits || []).join(', ')));
  frag.appendChild(makeHighlightedLine('Artificial', (guidance.cell.artificial_lures || []).join(', ')));

  // Expandable "Rig & FWC Rules ▾" chip (>= 44px)
  const expandBtn = document.createElement('button');
  expandBtn.type = 'button';
  expandBtn.className = 'wh-expand-btn';
  expandBtn.setAttribute('aria-expanded', String(state.habitatRigExpanded));
  expandBtn.textContent = state.habitatRigExpanded ? 'Rig & FWC Rules ▴' : 'Rig & FWC Rules ▾';
  expandBtn.addEventListener('click', () => {
    markWhatsHereSeen();
    state.habitatRigExpanded = !state.habitatRigExpanded;
    renderWhatsHere();
  });
  frag.appendChild(expandBtn);

  if (state.habitatRigExpanded) {
    const panel = document.createElement('div');
    panel.className = 'wh-expanded-panel';

    panel.appendChild(makeHighlightedLine('Rig Setup', guidance.cell.rig_setup || ''));
    panel.appendChild(makeHighlightedLine('Presentation', guidance.cell.presentation_tip || ''));

    for (const sp of guidance.topSpecies) {
      const rItem = document.createElement('div');
      rItem.className = 'wh-rule-item';

      const headLine = document.createElement('div');
      const spTitle = document.createElement('strong');
      spTitle.textContent = sp.commonName;
      headLine.appendChild(spTitle);
      if (sp.scientificName) {
        const sci = document.createElement('span');
        sci.className = 'wh-sci-name';
        sci.textContent = ` (${sp.scientificName})`;
        headLine.appendChild(sci);
      }
      rItem.appendChild(headLine);

      const summary = document.createElement('div');
      const bits = [
        `${sp.sizeLimit}${sp.measureType && sp.measureType !== 'N/A' ? ` (${sp.measureType})` : ''}`,
        `Bag: ${sp.dailyBag}`,
        sp.vesselLimit ? `Vessel: ${sp.vesselLimit}` : '',
        sp.overSlotAllowed === false ? 'NO over-slot' : '',
        sp.overSlotNote || '',
        sp.aggregateNote || '',
      ].filter(Boolean);
      summary.appendChild(buildGlossaryHighlightFragment(bits.join(' · '), (entry) => openGlossaryTooltip(entry)));
      rItem.appendChild(summary);

      if (sp.closedSeason) {
        const seasonLine = document.createElement('div');
        seasonLine.textContent = `Season: ${sp.closedSeason}`;
        rItem.appendChild(seasonLine);
      }
      if (sp.gearNotes) {
        const gearLine = document.createElement('div');
        gearLine.appendChild(buildGlossaryHighlightFragment(`Gear: ${sp.gearNotes}`, (entry) => openGlossaryTooltip(entry)));
        rItem.appendChild(gearLine);
      }

      const link = document.createElement('a');
      link.href = safeUrl(sp.fwcUrl || FWC_OFFICIAL_URL);
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = 'Official FWC Rule ↗';
      rItem.appendChild(link);

      panel.appendChild(rItem);
    }

    if (guidance.cell.confidence_note) {
      const conf = document.createElement('p');
      conf.className = 'muted-copy';
      conf.textContent = `Confidence: ${guidance.cell.confidence_note} (${guidance.matchReason})`;
      panel.appendChild(conf);
    }

    frag.appendChild(panel);
  }

  // Mandatory 1-line FWC disclaimer (always visible)
  const disc = document.createElement('p');
  disc.className = 'wh-disclaimer';
  disc.appendChild(document.createTextNode('Verify live FWC emergency orders at '));
  const fwcA = document.createElement('a');
  fwcA.href = safeUrl('https://myfwc.com/');
  fwcA.target = '_blank';
  fwcA.rel = 'noopener noreferrer';
  fwcA.textContent = 'MyFWC.com';
  disc.appendChild(fwcA);
  disc.appendChild(document.createTextNode(' before harvest.'));
  frag.appendChild(disc);

  return frag;
}

function renderWhatsHere(spotContext = state.activeSpotContext) {
  if (spotContext) state.activeSpotContext = spotContext;
  const ctx = state.activeSpotContext;
  const containers = [
    document.getElementById('sheet-whats-here'),
    document.getElementById('desktop-whats-here'),
  ].filter(Boolean);
  if (!containers.length) return;

  if (!ctx) {
    containers.forEach((c) => { c.textContent = ''; });
    return;
  }

  const guidance = getSpotHabitatGuidance({
    lat: ctx.lat,
    lon: ctx.lon,
    meta: ctx.meta,
    gisOverlays: { reefs: state.cachedReefs },
    seasonOverride: state.habitatSeasonOverride,
    tideOverride: state.habitatTideOverride,
    tidePayload: state.tidesData,
    backflowPayload: state.backflowData,
  });

  if (!guidance) {
    containers.forEach((c) => { c.textContent = ''; });
    return;
  }

  for (const container of containers) {
    container.textContent = '';
    container.appendChild(buildWhatsHereDOM(guidance));
  }
}

// ---------------- Clean-Water Fallback Helper (Red Tide / FDEP Algal Blooms) ----------------
function haversineMiles(lat1, lon1, lat2, lon2) {
  const R = 3958.7613;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getActiveWaterHazards() {
  const out = [];
  if (state.layerActive.redTide && state.activeRedTideHazards.length) {
    out.push(...state.activeRedTideHazards);
  }
  if (state.layerActive.algalBlooms && state.activeAlgalBloomHazards.length) {
    out.push(...state.activeAlgalBloomHazards);
  }
  return out;
}

function findWaterHazardNear(lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const hazards = getActiveWaterHazards();
  let closest = null;
  for (const hz of hazards) {
    const dist = haversineMiles(lat, lon, hz.lat, hz.lon);
    if (dist <= HAZARD_RADIUS_MILES && (!closest || dist < closest.dist)) {
      closest = { ...hz, dist };
    }
  }
  return closest;
}

function findNearestCleanSpot(lat, lon, excludeName = '') {
  const candidates = [];
  (state.data?.hotspots || []).forEach((h, idx) => {
    if (!Number.isFinite(h.lat) || !Number.isFinite(h.lon)) return;
    if (h.name === excludeName) return;
    if (findWaterHazardNear(h.lat, h.lon)) return;
    candidates.push({
      kind: 'hotspot',
      idx,
      name: h.name,
      lat: h.lat,
      lon: h.lon,
      dist: haversineMiles(lat, lon, h.lat, h.lon),
    });
  });

  const ramps = state.enrichedRamps || state.data?.ramps || [];
  ramps.forEach((r, idx) => {
    if (!Number.isFinite(r.lat) || !Number.isFinite(r.lon)) return;
    if (r.name === excludeName) return;
    if (findWaterHazardNear(r.lat, r.lon)) return;
    candidates.push({
      kind: 'ramp',
      idx,
      name: r.name,
      lat: r.lat,
      lon: r.lon,
      dist: haversineMiles(lat, lon, r.lat, r.lon),
    });
  });

  candidates.sort((a, b) => a.dist - b.dist);
  return candidates[0] || null;
}

function renderWaterHazardCalloutHTML(lat, lon, currentName) {
  const hazard = findWaterHazardNear(lat, lon);
  if (!hazard) return '';
  const clean = findNearestCleanSpot(lat, lon, currentName);
  const cleanBtn = clean
    ? `<button type="button" class="clean-spot-chip" data-clean-kind="${esc(clean.kind)}" data-clean-idx="${esc(clean.idx)}">Nearest Clean Spot: ${esc(clean.name)} (${clean.dist.toFixed(1)} mi)</button>`
    : '<span class="mono-muted">No unflagged fallback spot in local dataset.</span>';
  return `
    <div class="water-hazard-callout" role="alert">
      <div class="water-hazard-text"><strong>⚠ ${esc(hazard.sourceLabel)}:</strong> ${esc(hazard.summary)} (${hazard.dist.toFixed(1)} mi away)</div>
      ${cleanBtn}
    </div>
  `;
}

function bindCardInteractiveButtons(container) {
  if (!container) return;
  container.querySelectorAll('.clean-spot-chip[data-clean-kind]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const kind = btn.dataset.cleanKind;
      const idx = Number(btn.dataset.cleanIdx);
      if (kind === 'hotspot') {
        selectHotspot(idx, { panMap: true, openHalf: true });
      } else if (kind === 'ramp') {
        const ramps = state.enrichedRamps || state.data?.ramps || [];
        const r = ramps[idx];
        if (r) {
          openRampDetailCard(r);
          if (state.map) state.map.flyTo([r.lat, r.lon], Math.max(state.map.getZoom(), 13), { duration: 0.55 });
        }
      }
    });
  });
  container.querySelectorAll('[data-open-catch-spot]').forEach((btn) => {
    btn.addEventListener('click', () => {
      openCatchLogModal(btn.dataset.openCatchSpot || '');
    });
  });
}

// ---------------- Detail Card Renderers ----------------
function renderHotspotDetailHTML(h) {
  return `
    <div class="spot-meta-row">
      <span class="pill pill-teal">${esc(h.zone)}</span>
      <span class="pill pill-amber">${esc(h.access)}</span>
    </div>
    ${renderWaterHazardCalloutHTML(h.lat, h.lon, h.name)}
    <p class="spot-fact"><strong>Best Tide:</strong> ${esc(h.best_tide)}</p>
    <p class="spot-fact"><strong>Target Species:</strong> ${esc(h.species)}</p>
    <p class="spot-fact"><strong>Recommended Bait:</strong> ${esc(h.best_bait)}</p>
    <div class="spot-tip">${esc(h.tip)}</div>
    <div class="action-row">
      <a class="btn-primary" href="${gmDir(h.lat, h.lon)}" target="_blank" rel="noopener noreferrer">Navigate in Google Maps</a>
      <a class="btn-secondary" href="${gmPano(h.lat, h.lon)}" target="_blank" rel="noopener noreferrer">Street View</a>
      <button type="button" class="btn-secondary" data-open-catch-spot="${esc(h.name)}">+ Log Catch</button>
    </div>
  `;
}

function renderCustomFeatureCard({ kicker, title, facts, note, lat, lon, extraUrl, extraLabel, checkWaterHazard = false }) {
  dismissHabitatCoachmark();
  state.habitatRigExpanded = false;
  renderWhatsHere({ lat, lon, meta: { name: title, kicker, notes: note } });

  const sheetKicker = document.getElementById('sheet-kicker');
  const sheetTitle = document.getElementById('sheet-title');
  const sheetContent = document.getElementById('sheet-card-content');
  const desktopDetail = document.getElementById('desktop-hotspot-detail');

  const hazardHtml = checkWaterHazard ? renderWaterHazardCalloutHTML(lat, lon, title) : '';
  const html = `
    <div class="spot-meta-row"><span class="pill pill-teal">${esc(kicker)}</span></div>
    ${hazardHtml}
    ${facts.map(([k, v]) => `<p class="spot-fact"><strong>${esc(k)}:</strong> ${esc(v)}</p>`).join('')}
    ${note ? `<div class="spot-tip">${esc(note)}</div>` : ''}
    <div class="action-row">
      ${Number.isFinite(lat) && Number.isFinite(lon)
        ? `<a class="btn-primary" href="${gmDir(lat, lon)}" target="_blank" rel="noopener noreferrer">Navigate in Google Maps</a>`
        : ''}
      ${extraUrl
        ? `<a class="btn-secondary" href="${safeUrl(extraUrl)}" target="_blank" rel="noopener noreferrer">${esc(extraLabel || 'Official Info')}</a>`
        : ''}
    </div>
  `;

  if (sheetKicker) sheetKicker.textContent = kicker;
  if (sheetTitle) sheetTitle.textContent = title;
  if (sheetContent) {
    sheetContent.innerHTML = html;
    bindCardInteractiveButtons(sheetContent);
  }
  if (desktopDetail) {
    desktopDetail.innerHTML = `<h3>${esc(title)}</h3>${html}`;
    bindCardInteractiveButtons(desktopDetail);
  }
  if (window.innerWidth < 1024 && state.sheetSnap === 'peek') {
    setSheetSnap('half');
  }
}

function selectHotspot(idx, { panMap = true, openHalf = false, userTapped = false } = {}) {
  const hotspots = state.data?.hotspots || [];
  const h = hotspots[idx];
  if (!h) return;
  if (userTapped) dismissHabitatCoachmark();
  state.selectedHotspotIdx = idx;
  state.habitatRigExpanded = false;
  renderWhatsHere({ lat: h.lat, lon: h.lon, meta: h });

  const sheetKicker = document.getElementById('sheet-kicker');
  const sheetTitle = document.getElementById('sheet-title');
  const sheetContent = document.getElementById('sheet-card-content');
  const desktopDetail = document.getElementById('desktop-hotspot-detail');

  const detailHtml = renderHotspotDetailHTML(h);
  if (sheetKicker) sheetKicker.textContent = `${h.zone} • HOTSPOT #${idx + 1}`;
  if (sheetTitle) sheetTitle.textContent = h.name;
  if (sheetContent) {
    sheetContent.innerHTML = detailHtml;
    bindCardInteractiveButtons(sheetContent);
  }
  if (desktopDetail) {
    desktopDetail.innerHTML = `<h3>${esc(h.name)}</h3>${detailHtml}`;
    bindCardInteractiveButtons(desktopDetail);
  }

  document.querySelectorAll('.mini-spot-btn').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.idx) === idx);
  });

  if (panMap && state.map) {
    state.map.flyTo([h.lat, h.lon], Math.max(state.map.getZoom(), 13), { duration: 0.55 });
  }
  if (openHalf && window.innerWidth < 1024) {
    setSheetSnap('half');
  }
}

function renderHotspotLists(query = '') {
  const q = query.trim().toLowerCase();
  const hotspots = state.data?.hotspots || [];
  const filtered = hotspots
    .map((h, idx) => ({ h, idx }))
    .filter(({ h }) => !q || `${h.name} ${h.zone} ${h.access} ${h.species} ${h.best_tide} ${h.best_bait}`.toLowerCase().includes(q));

  const markup = filtered.map(({ h, idx }) => `
    <button type="button" class="mini-spot-btn ${idx === state.selectedHotspotIdx ? 'active' : ''}" data-idx="${idx}">
      <span class="mini-spot-name">${esc(h.name)}</span>
      <span class="mini-spot-meta">${esc(h.zone)} • ${esc(h.best_tide)}</span>
    </button>
  `).join('') || '<p class="muted-copy">No matching hotspots.</p>';

  ['mobile-hotspot-list', 'desktop-hotspot-list'].forEach((id) => {
    const container = document.getElementById(id);
    if (!container) return;
    container.innerHTML = markup;
    container.querySelectorAll('.mini-spot-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectHotspot(Number(btn.dataset.idx), { panMap: true, openHalf: true, userTapped: true });
      });
    });
  });
}

// ---------------- Focus-Preserving Map Layer Controls & Lazy Bonus GIS Loaders ----------------
function mountLayerControls() {
  if (state.layersMounted) return;
  const groups = [...new Set(LAYER_CONFIG.map((l) => l.group))];
  const buildHTML = (prefix) => groups.map((groupName) => {
    const items = LAYER_CONFIG.filter((l) => l.group === groupName);
    return `
      <div class="layer-group-label">${esc(groupName)}</div>
      ${items.map((l) => `
        <label class="layer-toggle">
          <span class="layer-toggle-left">
            <input type="checkbox" data-layer-id="${esc(l.id)}" id="${esc(prefix)}-${esc(l.id)}" ${state.layerActive[l.id] ? 'checked' : ''} />
            <span class="dot" style="background:${esc(l.color)}"></span>
            <span>${esc(l.label)}</span>
          </span>
          <span class="layer-count" data-layer-count="${esc(l.id)}">${esc(state.layerCounts[l.id])}</span>
        </label>
      `).join('')}
    `;
  }).join('');

  ['mobile-layers-mount', 'desktop-layers-mount'].forEach((mountId) => {
    const el = document.getElementById(mountId);
    if (!el) return;
    el.innerHTML = buildHTML(mountId);
    el.querySelectorAll('input[data-layer-id]').forEach((input) => {
      input.addEventListener('change', (e) => toggleMapLayer(e.target.dataset.layerId, e.target.checked));
    });
  });

  state.layersMounted = true;
  updateLayerControlsInPlace();
}

function updateLayerControlsInPlace() {
  if (!state.layersMounted) {
    mountLayerControls();
    return;
  }

  const activeCount = Object.values(state.layerActive).filter(Boolean).length;
  const mobileBadge = document.getElementById('mobile-layer-count');
  const desktopStatus = document.getElementById('desktop-layer-status');
  if (mobileBadge) mobileBadge.textContent = String(activeCount);
  if (desktopStatus) desktopStatus.textContent = `${activeCount} active`;

  document.querySelectorAll('input[data-layer-id]').forEach((input) => {
    const id = input.dataset.layerId;
    if (id in state.layerActive && input.checked !== Boolean(state.layerActive[id])) {
      input.checked = Boolean(state.layerActive[id]);
    }
  });

  document.querySelectorAll('[data-layer-count]').forEach((badge) => {
    const id = badge.dataset.layerCount;
    if (id in state.layerCounts) {
      badge.textContent = String(state.layerCounts[id]);
    }
  });
}

async function toggleMapLayer(layerId, enabled) {
  state.layerActive[layerId] = enabled;
  updateLayerControlsInPlace();

  const lg = state.layers[layerId];
  if (!lg || !state.map) return;

  if (!enabled) {
    state.map.removeLayer(lg);
    if (layerId === 'algalBlooms' || layerId === 'redTide') {
      selectHotspot(state.selectedHotspotIdx, { panMap: false, openHalf: false });
    }
    return;
  }

  lg.addTo(state.map);

  if (layerId === 'reefs' && !state.layerLoaded.reefs) {
    await loadReefsLayer();
  } else if (layerId === 'shipwrecks' && !state.layerLoaded.shipwrecks) {
    await loadShipwrecksLayer();
  } else if (layerId === 'speedZones' && !state.layerLoaded.speedZones) {
    await loadSpeedZonesLayer();
  } else if (layerId === 'algalBlooms' && !state.layerLoaded.algalBlooms) {
    await loadAlgalBloomsLayer();
  } else if (layerId === 'redTide' && !state.layerLoaded.redTide) {
    await loadRedTideLayer();
  } else if (layerId === 'algalBlooms' || layerId === 'redTide') {
    selectHotspot(state.selectedHotspotIdx, { panMap: false, openHalf: false });
  }
}

async function loadReefsLayer() {
  state.layerCounts.reefs = '...';
  updateLayerControlsInPlace();
  try {
    const res = await fetch('/api/layers/reefs');
    if (!res.ok) throw new Error('Offline');
    const data = await res.json();
    const reefs = data.reefs || [];
    state.cachedReefs = reefs;
    const lg = state.layers.reefs;
    lg.clearLayers();
    reefs.forEach((r) => {
      L.circleMarker([r.lat, r.lon], {
        radius: 6.5,
        color: '#FFFFFF',
        weight: 1.5,
        fillColor: '#A78BFA',
        fillOpacity: 0.9,
      })
        .on('click', () => {
          const facts = [
            ['County', r.county || 'Duval / NE FL'],
            ['Depth', r.depth_ft ? `${r.depth_ft} ft` : 'Verify chartplotter'],
            ['Material', r.material || 'Reef structure'],
            ['Coordinates', `${r.lat.toFixed(4)}, ${r.lon.toFixed(4)}`],
          ];
          if (r.relief_ft) facts.splice(2, 0, ['Relief', `${r.relief_ft} ft`]);
          renderCustomFeatureCard({
            kicker: `FWC ARTIFICIAL REEF (${data.source === 'fwc_live' ? 'LIVE GIS' : 'SEED'})`,
            title: r.name,
            facts,
            note: r.deploy_date ? `Deployment date: ${r.deploy_date}` : 'State Reef Fish Angler Designation ($0 FREE) required when targeting snapper/grouper offshore.',
            lat: r.lat,
            lon: r.lon,
          });
        })
        .addTo(lg);
    });
    state.layerLoaded.reefs = true;
    state.layerCounts.reefs = String((data.reefs || []).length);
  } catch {
    state.layerCounts.reefs = 'off';
  }
  updateLayerControlsInPlace();
}

async function loadSpeedZonesLayer() {
  state.layerCounts.speedZones = '...';
  updateLayerControlsInPlace();
  try {
    const res = await fetch('/api/layers/speed-zones');
    if (!res.ok) throw new Error('Offline');
    const data = await res.json();
    const lg = state.layers.speedZones;
    lg.clearLayers();
    const features = data?.geojson?.features || [];
    if (features.length) {
      L.geoJSON(data.geojson, {
        style: (feature) => {
          const isManatee = feature?.properties?.zone_source === 'manatee';
          return {
            color: isManatee ? '#FB7185' : '#F97316',
            weight: 2,
            fillColor: isManatee ? '#FB7185' : '#F97316',
            fillOpacity: 0.22,
          };
        },
        onEachFeature: (feature, layer) => {
          const p = feature.properties || {};
          layer.on('click', () => {
            renderCustomFeatureCard({
              kicker: p.zone_source === 'manatee' ? 'FWC MANATEE PROTECTION ZONE' : 'FWC BOATING SAFETY ZONE',
              title: p.zone_name || 'Restricted Speed Zone',
              facts: [
                ['Restriction', p.speed_class || 'Slow Speed / Minimum Wake'],
                ['Rule Citation', p.citation || 'FAC 68C-22 / 68D-24'],
                ['Season', p.season || 'Verify posted water markers'],
              ],
              note: 'Always obey posted waterway signage; on-water markers supersede GIS approximations.',
            });
          });
        },
      }).addTo(lg);
    }
    state.layerLoaded.speedZones = true;
    state.layerCounts.speedZones = String(features.length);
  } catch {
    state.layerCounts.speedZones = 'off';
  }
  updateLayerControlsInPlace();
}

async function loadAlgalBloomsLayer() {
  state.layerCounts.algalBlooms = '...';
  updateLayerControlsInPlace();
  try {
    const res = await fetch('/api/layers/algal-blooms');
    if (!res.ok) throw new Error('Offline');
    const data = await res.json();
    const lg = state.layers.algalBlooms;
    lg.clearLayers();
    const bloomHazards = [];
    (data.visits || []).forEach((v) => {
      const detected = /yes|present|bloom/i.test(v.algae_observed || '');
      if (detected && Number.isFinite(v.lat) && Number.isFinite(v.lon)) {
        bloomHazards.push({
          lat: v.lat,
          lon: v.lon,
          sourceLabel: 'FDEP Algal Bloom Flag',
          summary: `${v.site || 'Nearby site'} (${v.algae_observed || 'Bloom observed'})`,
        });
      }
      L.circleMarker([v.lat, v.lon], {
        radius: 7,
        color: '#070D19',
        weight: 1.5,
        fillColor: detected ? '#84CC16' : '#64748B',
        fillOpacity: 0.92,
      })
        .on('click', () => {
          renderCustomFeatureCard({
            kicker: 'FDEP BLUE-GREEN ALGAL BLOOM VISIT',
            title: v.site,
            facts: [
              ['Algae Observed', v.algae_observed || 'Unknown'],
              ['Visit Date', v.visit_date || 'Recent'],
              ['Toxin / Lab Note', v.toxin_info || 'See FDEP dashboard'],
              ['Dominant Taxon', v.dominant_taxon || 'N/A'],
            ],
            note: 'Avoid swimming or water contact where visible blue-green scum or blooms are present.',
            lat: v.lat,
            lon: v.lon,
            extraUrl: 'https://protectingfloridatogether.gov/water-quality-status-dashboard',
            extraLabel: 'FDEP Dashboard',
          });
        })
        .addTo(lg);
    });
    state.activeAlgalBloomHazards = bloomHazards;
    state.layerLoaded.algalBlooms = true;
    state.layerCounts.algalBlooms = String((data.visits || []).length);
    selectHotspot(state.selectedHotspotIdx, { panMap: false, openHalf: false });
  } catch {
    state.layerCounts.algalBlooms = 'off';
  }
  updateLayerControlsInPlace();
}

async function loadShipwrecksLayer() {
  state.layerCounts.shipwrecks = '...';
  updateLayerControlsInPlace();
  try {
    const res = await fetch('/api/layers/shipwrecks');
    if (!res.ok) throw new Error('Offline');
    const data = await res.json();
    const lg = state.layers.shipwrecks;
    lg.clearLayers();
    (data.wrecks || []).forEach((w) => {
      L.circleMarker([w.lat, w.lon], {
        radius: 6.5,
        color: '#FFFFFF',
        weight: 1.5,
        fillColor: '#E879F9',
        fillOpacity: 0.9,
      })
        .on('click', () => {
          const facts = [
            ['Category', w.category || 'Charted Wreck'],
            ['Water Level', w.water_level || 'Verify NOAA ENC chart'],
            ['Charted Depth', w.depth_ft !== null && w.depth_ft !== undefined ? `${w.depth_ft} ft` : 'Sounding unverified'],
            ['Chart Source', w.chart_source || 'NOAA ENC Approach'],
            ['Coordinates', `${w.lat.toFixed(4)}, ${w.lon.toFixed(4)}`],
          ];
          renderCustomFeatureCard({
            kicker: 'NOAA ENC CHARTED SHIPWRECK',
            title: w.name,
            facts,
            note: w.info || 'Submerged structure holds snapper, sheepshead & amberjack—use extreme navigational caution around shallow wrecks.',
            lat: w.lat,
            lon: w.lon,
          });
        })
        .addTo(lg);
    });
    state.layerLoaded.shipwrecks = true;
    state.layerCounts.shipwrecks = String((data.wrecks || []).length);
  } catch {
    state.layerCounts.shipwrecks = 'off';
  }
  updateLayerControlsInPlace();
}

async function loadRedTideLayer() {
  state.layerCounts.redTide = '...';
  updateLayerControlsInPlace();
  try {
    const res = await fetch('/api/layers/red-tide');
    if (!res.ok) throw new Error('Offline');
    const data = await res.json();
    const lg = state.layers.redTide;
    lg.clearLayers();
    const rtHazards = [];
    (data.samples || []).forEach((s) => {
      if (s.severity && s.severity !== 'clear' && Number.isFinite(s.lat) && Number.isFinite(s.lon)) {
        rtHazards.push({
          lat: s.lat,
          lon: s.lon,
          sourceLabel: 'FWC Red Tide Flag',
          summary: `${s.location || 'Coastal sample'} — ${s.abundance || s.severity}`,
        });
      }
      const fillColor = s.severity === 'high' || s.severity === 'moderate'
        ? '#EF4444'
        : (s.severity === 'low' ? '#F59E0B' : '#10B981');
      L.circleMarker([s.lat, s.lon], {
        radius: 7,
        color: '#070D19',
        weight: 1.5,
        fillColor,
        fillOpacity: 0.92,
      })
        .on('click', () => {
          renderCustomFeatureCard({
            kicker: 'FWC RED TIDE (KARENIA BREVIS)',
            title: s.location,
            facts: [
              ['Abundance', s.abundance || 'Not Present'],
              ['Sample Date', `${s.sample_date || 'Recent'} ${s.sample_time || ''}`.trim()],
              ['Species', s.species || 'Karenia brevis'],
              ['Sample Depth', s.depth_m !== null && s.depth_m !== undefined ? `${s.depth_m} m` : 'Surface'],
              ['FWC Sample ID', s.hab_id || 'FWRI'],
            ],
            note: s.severity === 'clear'
              ? 'Not present / background level in latest FWRI coastal sample.'
              : 'Elevated Karenia brevis detected—check FWC Red Tide Status for respiratory & shellfish advisories.',
            lat: s.lat,
            lon: s.lon,
            extraUrl: 'https://myfwc.com/research/redtide/statewide/',
            extraLabel: 'FWC Red Tide Status',
          });
        })
        .addTo(lg);
    });
    state.activeRedTideHazards = rtHazards;
    state.layerLoaded.redTide = true;
    state.layerCounts.redTide = String((data.samples || []).length);
    selectHotspot(state.selectedHotspotIdx, { panMap: false, openHalf: false });
  } catch {
    state.layerCounts.redTide = 'off';
  }
  updateLayerControlsInPlace();
}

function openRampDetailCard(r) {
  const facts = [
    ['Launch Type', r.type || 'Public Launch'],
    ['Water Type', r.water_type || 'Brackish / Tidal Duval Waters'],
  ];
  if (r.lanes !== null && r.lanes !== undefined) facts.push(['Ramp Lanes (FWC)', String(r.lanes)]);
  if (r.trailer_parking !== null && r.trailer_parking !== undefined) facts.push(['Trailer Parking (FWC)', `${r.trailer_parking} spaces`]);
  if (r.fee !== null && r.fee !== undefined) facts.push(['Fee Info (FWC)', String(r.fee)]);
  if (r.hours) facts.push(['Hours', String(r.hours)]);
  renderCustomFeatureCard({
    kicker: r.fwc_enriched ? 'COJ + FWC ENRICHED BOAT RAMP' : 'COJ PUBLIC BOAT RAMP / KAYAK LAUNCH',
    title: r.name,
    facts,
    note: r.fwc_enriched
      ? 'Enriched with FWC Florida Boat Ramp Inventory metadata.'
      : 'City of Jacksonville public launch access.',
    lat: r.lat,
    lon: r.lon,
    checkWaterHazard: true,
  });
}

function renderRampsOnMap(ramps) {
  const lg = state.layers.ramps;
  if (!lg) return;
  lg.clearLayers();
  ramps.forEach((r) => {
    L.circleMarker([r.lat, r.lon], {
      radius: 5.5,
      color: '#070D19',
      weight: 1.2,
      fillColor: '#38BDF8',
      fillOpacity: 0.92,
    })
      .on('click', () => openRampDetailCard(r))
      .addTo(lg);
  });
  state.layerCounts.ramps = String(ramps.length);
  updateLayerControlsInPlace();
}

async function enrichRampsInBackground() {
  if (state.layerLoaded.rampsEnriched) return;
  try {
    const res = await fetch('/api/layers/ramps-enriched');
    if (!res.ok) return;
    const data = await res.json();
    if (Array.isArray(data.ramps) && data.ramps.length) {
      state.enrichedRamps = data.ramps;
      renderRampsOnMap(data.ramps);
      state.layerLoaded.rampsEnriched = true;
    }
  } catch {}
}

// ---------------- Map Offline Fallback ----------------
function renderMapOfflineFallback() {
  const mapEl = document.getElementById('map');
  if (mapEl) {
    mapEl.innerHTML = `
      <div class="map-offline-fallback">
        <span class="pill pill-amber">OFFLINE MAP MODE</span>
        <h3>Interactive Map Engine Unavailable Offline</h3>
        <p>You can still browse all 18 Jacksonville hotspots in the sheet below, check cached 2026 FWC Fish Size/Bag Limits, and view Florida Permit rules.</p>
      </div>
    `;
  }
  renderHotspotLists('');
  selectHotspot(0, { panMap: false, openHalf: false });
}

// ---------------- Initialize Interactive Map ----------------
function initMap(data) {
  const map = L.map('map', { zoomControl: true }).setView([30.35, -81.55], 11);
  state.map = map;
  updateBasemapTiles();

  state.layers = {
    hotspots: L.layerGroup().addTo(map),
    ramps: L.layerGroup().addTo(map),
    bait: L.layerGroup().addTo(map),
    usgs: L.layerGroup().addTo(map),
    reefs: L.layerGroup(),
    shipwrecks: L.layerGroup(),
    speedZones: L.layerGroup(),
    algalBlooms: L.layerGroup(),
    redTide: L.layerGroup(),
  };

  // 18 Hotspots
  (data.hotspots || []).forEach((h, idx) => {
    L.circleMarker([h.lat, h.lon], {
      radius: 8.5,
      color: '#FFFFFF',
      weight: 2,
      fillColor: '#00D4B4',
      fillOpacity: 0.95,
    })
      .on('click', () => selectHotspot(idx, { panMap: false, openHalf: true, userTapped: true }))
      .addTo(state.layers.hotspots);
  });
  state.layerCounts.hotspots = String((data.hotspots || []).length);

  // 48 Ramps (base COJ seed immediately, then FWC inventory enrichment in background)
  renderRampsOnMap(data.ramps || []);

  // 9 Bait Shops
  (data.baitShops || []).forEach((b) => {
    L.circleMarker([b.lat, b.lon], {
      radius: 7,
      color: '#070D19',
      weight: 1.4,
      fillColor: '#F59E0B',
      fillOpacity: 0.95,
    })
      .on('click', () => {
        renderCustomFeatureCard({
          kicker: `LOCAL BAIT & TACKLE • ${b.rating}★ (${b.reviews})`,
          title: b.name,
          facts: [
            ['Area', b.area],
            ['Specialty', b.specialty],
            ['Address', b.address],
            ['Phone', b.phone],
          ],
          lat: b.lat,
          lon: b.lon,
        });
      })
      .addTo(state.layers.bait);
  });
  state.layerCounts.bait = String((data.baitShops || []).length);

  // 8 USGS Gauges
  const usgsCoords = Object.entries(data.usgsSeed?.coords || {});
  usgsCoords.forEach(([id, g]) => {
    L.circleMarker([g.lat, g.lon], {
      radius: 6.5,
      color: '#FFFFFF',
      weight: 1.5,
      fillColor: '#F43F5E',
      fillOpacity: 0.92,
    })
      .on('click', () => {
        renderCustomFeatureCard({
          kicker: `USGS GAUGE ${id}`,
          title: g.name,
          facts: [
            ['Station ID', id],
            ['Coordinates', `${g.lat.toFixed(4)}, ${g.lon.toFixed(4)}`],
          ],
          note: 'USGS tidal river/creek streamgage. Check the Tides tab for live St. Johns reversing discharge at Main St Bridge (02246500).',
          lat: g.lat,
          lon: g.lon,
          extraUrl: `https://waterdata.usgs.gov/monitoring-location/${encodeURIComponent(id)}/`,
          extraLabel: 'USGS Live Page',
        });
      })
      .addTo(state.layers.usgs);
  });
  state.layerCounts.usgs = String(usgsCoords.length);

  mountLayerControls();
  renderHotspotLists('');
  selectHotspot(0, { panMap: false, openHalf: false });

  // Search bindings
  ['mobile-hotspot-search', 'desktop-hotspot-search'].forEach((id) => {
    const input = document.getElementById(id);
    if (input) {
      input.addEventListener('input', (e) => renderHotspotLists(e.target.value));
    }
  });

  // Mobile floating buttons
  const layersBtn = document.getElementById('mobile-layers-btn');
  const drawer = document.getElementById('mobile-layers-drawer');
  const closeDrawer = document.getElementById('close-layers-btn');

  if (layersBtn && drawer) {
    layersBtn.addEventListener('click', () => {
      const opening = drawer.classList.contains('hidden');
      drawer.classList.toggle('hidden', !opening);
      layersBtn.setAttribute('aria-expanded', String(opening));
    });
  }
  if (closeDrawer && drawer && layersBtn) {
    closeDrawer.addEventListener('click', () => {
      drawer.classList.add('hidden');
      layersBtn.setAttribute('aria-expanded', 'false');
    });
  }

  const resetBtn = document.getElementById('reset-view-btn');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => map.flyTo([30.35, -81.55], 11, { duration: 0.5 }));
  }

  const locateBtn = document.getElementById('locate-me-btn');
  if (locateBtn) {
    locateBtn.addEventListener('click', () => {
      if (!navigator.geolocation) {
        showMapToast('GPS geolocation is not supported by this browser.');
        return;
      }
      showMapToast('Locating your GPS position...', 2500);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude, longitude } = pos.coords;
          map.flyTo([latitude, longitude], 13, { duration: 0.6 });
          if (state.userLocationMarker) {
            state.map.removeLayer(state.userLocationMarker);
          }
          state.userLocationMarker = L.circleMarker([latitude, longitude], {
            radius: 7.5,
            color: '#FFFFFF',
            weight: 2,
            fillColor: '#2563EB',
            fillOpacity: 1,
          }).bindPopup('<strong>Your Current Location</strong>').addTo(map).openPopup();
          showMapToast(`GPS locked: ${latitude.toFixed(4)}, ${longitude.toFixed(4)}`, 2800);
        },
        (err) => {
          const msg = err?.code === 1
            ? 'GPS permission denied — allow location access in browser settings.'
            : (err?.code === 3 ? 'GPS timed out — step into open sky and try again.' : 'Unable to determine GPS position right now.');
          showMapToast(msg, 4500);
        },
        { enableHighAccuracy: true, timeout: 9000 }
      );
    });
  }

  enrichRampsInBackground();
}

// ---------------- Live Marine Conditions, Tides & Backflow ----------------
function renderFlowSparkline(points) {
  const box = document.getElementById('flow-sparkline');
  if (!box) return;
  const vals = (points || []).map((p) => Number(p.cfs ?? p.value)).filter(Number.isFinite);
  if (vals.length < 2) {
    box.innerHTML = '<span class="mono-muted">Waiting for 24-hr discharge series...</span>';
    return;
  }
  const w = 300;
  const h = 44;
  const min = Math.min(...vals, 0);
  const max = Math.max(...vals, 0);
  const span = (max - min) || 1;
  const yZero = h - ((0 - min) / span) * (h - 8) - 4;
  const coords = vals.map((v, i) => {
    const x = (i / (vals.length - 1)) * w;
    const y = h - ((v - min) / span) * (h - 8) - 4;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');

  box.innerHTML = `
    <svg viewBox="0 0 ${w} ${h}" width="100%" height="44" role="img" aria-label="24-hour St. Johns flow sparkline">
      <line x1="0" y1="${yZero.toFixed(1)}" x2="${w}" y2="${yZero.toFixed(1)}" stroke="currentColor" stroke-opacity="0.3" stroke-dasharray="4 3" />
      <polyline fill="none" stroke="var(--teal)" stroke-width="2.2" points="${coords}" />
    </svg>
  `;
}

// ---------------- Go/No-Go by Hull Launch Index + Wind-vs-Tide Mayport Chop ----------------
function getHullProfile(hullKey = state.hull) {
  return HULL_PROFILES[hullKey] || HULL_PROFILES.bay;
}

function getCurrentTidePhase() {
  const bf = state.backflowData;
  if (bf && (bf.flow_state === 'outgoing' || bf.flow_state === 'incoming' || bf.flow_state === 'slack')) {
    return {
      phase: bf.flow_state,
      label: bf.flow_state === 'outgoing'
        ? 'Outgoing (Ebb)'
        : (bf.flow_state === 'incoming' ? 'Incoming (Flood)' : 'Slack'),
      source: bf.source === 'usgs_live' ? 'USGS 02246500 live' : 'USGS seed',
      live: bf.source === 'usgs_live',
    };
  }

  const td = state.tidesData;
  const preds = (td?.predictions && td.predictions.length)
    ? td.predictions
    : (td?.fallback?.predictions || []);
  const now = Date.now();
  const parsed = preds
    .map((p) => ({ type: p.type, dt: parseNOAATime(p.t)?.getTime() || null }))
    .filter((p) => p.dt !== null)
    .sort((a, b) => a.dt - b.dt);

  for (let i = 0; i < parsed.length - 1; i += 1) {
    if (now >= parsed[i].dt && now <= parsed[i + 1].dt) {
      if (parsed[i].type === 'H' && parsed[i + 1].type === 'L') {
        return { phase: 'outgoing', label: 'Outgoing (Ebb)', source: 'NOAA schedule', live: td?.source === 'noaa_live' };
      }
      if (parsed[i].type === 'L' && parsed[i + 1].type === 'H') {
        return { phase: 'incoming', label: 'Incoming (Flood)', source: 'NOAA schedule', live: td?.source === 'noaa_live' };
      }
    }
  }
  return { phase: 'unknown', label: 'Unknown / Offline', source: 'offline', live: false };
}

function angularDiffDeg(a, b) {
  const diff = Math.abs(((a - b) % 360 + 540) % 360 - 180);
  return diff;
}

function resolveWindDeg(mp) {
  if (Number.isFinite(Number(mp?.windDirDeg))) return Number(mp.windDirDeg);
  const card = String(mp?.windDirCard || '').toUpperCase().trim();
  return card in COMPASS_TO_DEG ? COMPASS_TO_DEG[card] : null;
}

function computeMayportChop(marine, _backflow, _tides) {
  const mp = marine?.mayport || {};
  const windKt = Number.isFinite(Number(mp.windSpeedKt)) ? Number(mp.windSpeedKt) : null;
  const gustKt = Number.isFinite(Number(mp.windGustKt)) ? Number(mp.windGustKt) : null;
  const windDeg = resolveWindDeg(mp);
  const windCard = mp.windDirCard || '';
  const tide = getCurrentTidePhase();

  if (windKt === null || windDeg === null || tide.phase === 'unknown') {
    return {
      status: 'unavailable',
      opposing: false,
      pillText: 'Mayport Chop: Feed Pending',
      detail: 'Live Mayport wind or tide/flow feed is stale/offline — verify Mayport Jetties conditions visually or on VHF Ch 16.',
    };
  }

  // Mayport Inlet runs W (270°) <-> E (90°):
  // Outgoing ebb drains East (~90°) -> directly opposed by East winds (from ~90° ± 55°).
  // Incoming flood pushes West (~270°) -> directly opposed by West winds (from ~270° ± 55°).
  const opposingAxis = tide.phase === 'outgoing' ? 90 : (tide.phase === 'incoming' ? 270 : null);
  const isOpposingDir = opposingAxis !== null && angularDiffDeg(windDeg, opposingAxis) <= 55;
  const aboveThreshold = windKt > 12;

  if (isOpposingDir && aboveThreshold) {
    return {
      status: 'warn',
      opposing: true,
      pillText: '⚠ Stacking chop at Mayport',
      detail: `${windKt.toFixed(1)} kt ${windCard}${gustKt ? ` (gusts ${gustKt.toFixed(0)} kt)` : ''} directly opposing ${tide.label.toLowerCase()} at Mayport Inlet.`,
    };
  }

  return {
    status: 'calm',
    opposing: false,
    pillText: 'Mayport Flow: Aligned / Moderate',
    detail: `${windKt.toFixed(1)} kt ${windCard} with ${tide.label.toLowerCase()} (${tide.source}) — no >12 kt direct opposing stack detected.`,
  };
}

function renderMayportChop() {
  const row = document.getElementById('mayport-chop-row');
  const pill = document.getElementById('mayport-chop-pill');
  const detail = document.getElementById('mayport-chop-detail');
  const mapPill = document.getElementById('map-chop-pill');
  const chop = computeMayportChop(state.marineConditions, state.backflowData, state.tidesData);
  state.mayportChop = chop;

  if (mapPill) {
    mapPill.classList.toggle('hidden', !chop.opposing);
    if (chop.opposing) {
      mapPill.title = chop.detail;
    }
  }

  if (!row || !pill || !detail) return;
  row.classList.remove('hidden');
  pill.className = chop.status === 'warn'
    ? 'chop-pill chop-pill-warn'
    : (chop.status === 'calm' ? 'chop-pill chop-pill-calm' : 'chop-pill chop-pill-muted');
  pill.textContent = chop.pillText;
  renderGlossaryHighlightedText(detail, chop.detail);
}

function computeLaunchIndex(marine, backflow = state.backflowData, hullKey = state.hull) {
  const hull = getHullProfile(hullKey);
  const nws = marine?.nws || {};
  const mp = marine?.mayport || {};
  const buoy = marine?.buoy || {};

  const hasAdvisory = Array.isArray(nws.alerts) && nws.alerts.length > 0;
  const swellFt = Number.isFinite(Number(buoy.swellFt)) ? Number(buoy.swellFt) : null;
  const periodSec = Number.isFinite(Number(buoy.periodSec)) ? Number(buoy.periodSec) : null;
  const windKt = Number.isFinite(Number(mp.windSpeedKt)) ? Number(mp.windSpeedKt) : null;
  const gustKt = Number.isFinite(Number(mp.windGustKt)) ? Number(mp.windGustKt) : null;
  const absCfs = backflow && Number.isFinite(Number(backflow.latest_cfs))
    ? Math.abs(Number(backflow.latest_cfs))
    : null;

  const reasons = [];
  if (hasAdvisory) reasons.push(`NWS AMZ452 ${nws.alerts[0].event}`);
  if (windKt !== null) reasons.push(`Wind ${windKt.toFixed(0)} kt${mp.windDirCard ? ` ${mp.windDirCard}` : ''}${gustKt ? ` (gusts ${gustKt.toFixed(0)} kt)` : ''}`);
  if (swellFt !== null) reasons.push(`Buoy 41117 ${swellFt} ft${periodSec ? ` @ ${periodSec}s` : ''}`);
  if (absCfs !== null && (hull.key === 'kayak' || hull.key === 'skiff')) {
    reasons.push(`USGS flow ${Number(backflow.latest_cfs).toLocaleString()} cfs`);
  }

  const steepChop = swellFt !== null && periodSec !== null && swellFt >= (hull.cautionSwell * 0.72) && periodSec <= 7;
  const moderateChop = swellFt !== null && periodSec !== null && swellFt >= (hull.goSwell * 0.85) && periodSec <= 6;
  const opposingChop = state.mayportChop?.opposing === true && hull.key !== 'bank';

  if (
    hasAdvisory ||
    (swellFt !== null && swellFt >= hull.cautionSwell) ||
    (hull.key !== 'bank' && steepChop) ||
    (windKt !== null && windKt >= hull.cautionWind) ||
    (gustKt !== null && gustKt >= hull.cautionGust) ||
    (absCfs !== null && absCfs >= hull.roughCfs) ||
    (opposingChop && (hull.key === 'kayak' || hull.key === 'skiff'))
  ) {
    return {
      tier: 'inshore',
      shortLabel: `${hull.short}: NO-GO`,
      badgeText: `${hull.label.toUpperCase()} • ${hull.key === 'bank' ? 'HOLD OFF' : 'STAY INSHORE'}`,
      reason: `${reasons.join(' • ')} — ${hull.roughNote}`,
    };
  }

  if (
    (swellFt !== null && swellFt >= hull.goSwell) ||
    (hull.key !== 'bank' && moderateChop) ||
    (windKt !== null && windKt >= hull.goWind) ||
    (gustKt !== null && gustKt >= hull.goGust) ||
    (absCfs !== null && absCfs >= hull.cautionCfs) ||
    opposingChop
  ) {
    return {
      tier: 'caution',
      shortLabel: `${hull.short}: CAUTION`,
      badgeText: `${hull.label.toUpperCase()} • CAUTION`,
      reason: `${reasons.join(' • ')} — ${hull.cautionNote}`,
    };
  }

  if (swellFt === null && windKt === null && !nws.live) {
    return {
      tier: 'caution',
      shortLabel: `${hull.short}: VHF`,
      badgeText: `${hull.label.toUpperCase()} • LIVE TELEMETRY OFFLINE`,
      reason: 'Check VHF Ch 16 / NOAA Weather Radio before launching.',
    };
  }

  return {
    tier: 'go',
    shortLabel: `${hull.short}: GO`,
    badgeText: `${hull.label.toUpperCase()} • GO`,
    reason: `${reasons.join(' • ')} — ${hull.goNote}`,
  };
}

function applyHullSelection(hullKey, { persist = true } = {}) {
  const valid = hullKey in HULL_PROFILES ? hullKey : 'bay';
  state.hull = valid;
  if (persist) {
    try {
      localStorage.setItem('duvalwaters_hull', valid);
    } catch {}
  }
  document.querySelectorAll('.hull-btn[data-hull]').forEach((btn) => {
    const active = btn.dataset.hull === valid;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  const mapHullLabel = document.getElementById('map-hull-label');
  if (mapHullLabel) {
    const shortNames = { kayak: 'Kayak', skiff: 'Flats', bay: 'Bay', bank: 'Bank' };
    mapHullLabel.textContent = shortNames[valid] || 'Bay';
  }
  const mapHullStrip = document.getElementById('map-hull-strip');
  const mapHullToggle = document.getElementById('map-hull-toggle');
  if (mapHullStrip && mapHullToggle && persist) {
    mapHullStrip.classList.add('hidden');
    mapHullToggle.setAttribute('aria-expanded', 'false');
  }
  renderMayportChop();
  renderLaunchIndex();
  renderBestBiteWindow();
}

function initHullToggle() {
  let saved = 'bay';
  try {
    const raw = localStorage.getItem('duvalwaters_hull');
    if (raw && raw in HULL_PROFILES) saved = raw;
  } catch {}
  applyHullSelection(saved, { persist: false });

  document.querySelectorAll('.hull-btn[data-hull]').forEach((btn) => {
    btn.addEventListener('click', () => applyHullSelection(btn.dataset.hull));
  });

  const mapHullToggle = document.getElementById('map-hull-toggle');
  const mapHullStrip = document.getElementById('map-hull-strip');
  if (mapHullToggle && mapHullStrip) {
    mapHullToggle.addEventListener('click', () => {
      const opening = mapHullStrip.classList.contains('hidden');
      mapHullStrip.classList.toggle('hidden', !opening);
      mapHullToggle.setAttribute('aria-expanded', String(opening));
    });
  }

  const mapChopPill = document.getElementById('map-chop-pill');
  if (mapChopPill) {
    mapChopPill.addEventListener('click', () => switchTab('tides'));
  }
}

function renderLaunchIndex() {
  const idx = computeLaunchIndex(state.marineConditions, state.backflowData, state.hull);
  state.launchIndex = idx;
  const tierClass = idx.tier === 'go' ? 'launch-go' : (idx.tier === 'inshore' ? 'launch-inshore' : 'launch-caution');

  const headerBtn = document.getElementById('header-launch-index');
  const headerTxt = document.getElementById('header-launch-text');
  if (headerBtn) {
    headerBtn.className = `launch-index-pill ${tierClass}`;
    headerBtn.title = `Go/No-Go by Hull: ${idx.badgeText}`;
  }
  if (headerTxt) headerTxt.textContent = idx.shortLabel;

  const tidesPill = document.getElementById('tides-launch-pill');
  const tidesReason = document.getElementById('tides-launch-reason');
  if (tidesPill) {
    tidesPill.className = `launch-badge ${tierClass}`;
    tidesPill.textContent = idx.badgeText;
  }
  if (tidesReason) renderGlossaryHighlightedText(tidesReason, idx.reason);
}

function parseNOAATime(tStr) {
  if (!tStr) return null;
  const normalized = String(tStr).trim().replace(' ', 'T');
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatClock12(date) {
  return new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

function renderBestBiteWindow() {
  const timeEl = document.getElementById('bite-window-time');
  const statusEl = document.getElementById('bite-window-status');
  const summaryEl = document.getElementById('bite-window-summary');
  const tacticEl = document.getElementById('bite-window-tactic');
  if (!timeEl || !statusEl || !summaryEl || !tacticEl) return;

  const td = state.tidesData;
  const preds = (td?.predictions && td.predictions.length)
    ? td.predictions
    : (td?.fallback?.predictions || []);

  const hiLo = preds
    .map((p) => ({ ...p, dt: parseNOAATime(p.t) }))
    .filter((p) => p.dt);

  const now = new Date();
  const candidates = [];

  hiLo.forEach((p) => {
    if (p.type === 'H') {
      // Prime 3-hr outgoing marsh-drain window: High + 45m through High + 3h45m
      const start = new Date(p.dt.getTime() + 45 * 60000);
      const end = new Date(start.getTime() + 180 * 60000);
      candidates.push({
        start,
        end,
        score: 10,
        phase: 'Outgoing Marsh Drain',
        anchor: `High Tide (${formatClock12(p.dt)}, ${Number(p.v).toFixed(1)} ft)`,
        summary: `Strong falling current drains shrimp & mud minnows out of Sisters, Clapboard & Browns Creek grass edges right after ${formatClock12(p.dt)} High Tide.`,
      });
    } else if (p.type === 'L') {
      // Prime 3-hr incoming flood window: Low + 60m through Low + 4h
      const start = new Date(p.dt.getTime() + 60 * 60000);
      const end = new Date(start.getTime() + 180 * 60000);
      candidates.push({
        start,
        end,
        score: 8,
        phase: 'Incoming Saltwater Push',
        anchor: `Low Tide (${formatClock12(p.dt)}, ${Number(p.v).toFixed(1)} ft)`,
        summary: `Clean incoming ocean water pushes bait over exposed oyster bars & into Mayport/Ft. George inlets after ${formatClock12(p.dt)} Low Tide.`,
      });
    }
  });

  // Fallback if hourly seed predictions lack H/L tags
  if (!candidates.length && hiLo.length) {
    const start = new Date(now.getTime() + 30 * 60000);
    const end = new Date(start.getTime() + 180 * 60000);
    candidates.push({
      start,
      end,
      score: 5,
      phase: 'Moving Tidal Current',
      anchor: 'Seed tide schedule',
      summary: 'Target moving water around creek mouths and oyster bars—avoid slack tide pauses.',
    });
  }

  // Prefer active window first, then next upcoming window within 24h (favoring outgoing drain)
  const active = candidates.find((c) => now >= c.start && now <= c.end);
  const upcoming = candidates
    .filter((c) => c.end > now)
    .sort((a, b) => a.start - b.start);
  const pick = active || upcoming[0] || candidates[0];

  if (!pick) {
    statusEl.textContent = 'OFFLINE';
    timeEl.textContent = 'Waiting for NOAA tide predictions';
    return;
  }

  const isNow = now >= pick.start && now <= pick.end;
  const startsSoon = !isNow && (pick.start - now) <= 90 * 60000 && pick.start > now;
  statusEl.textContent = isNow ? 'ACTIVE NOW' : (startsSoon ? 'STARTING SOON' : 'UPCOMING TODAY');
  timeEl.textContent = `${formatClock12(pick.start)} – ${formatClock12(pick.end)} (${pick.phase})`;
  summaryEl.textContent = pick.summary;

  // Build tactical line combining water temp, barometer, USGS flow, and Launch Index
  const notes = [];
  const mp = state.marineConditions?.mayport || {};
  const bf = state.backflowData;
  const idx = state.launchIndex;

  if (mp.waterTempF !== null && mp.waterTempF !== undefined) {
    notes.push(
      mp.waterTempF < 64
        ? `${mp.waterTempF.toFixed(1)}°F cool water: slow down jigheads & work deep creek bends/pilings`
        : `${mp.waterTempF.toFixed(1)}°F water: active Redfish, Seatrout & Flounder along marsh edges`
    );
  }
  if (mp.pressureMb !== null && mp.pressureMb !== undefined) {
    notes.push(
      mp.pressureMb <= 1013
        ? `${mp.pressureMb.toFixed(1)} mb low barometer boosts pre-front feeding`
        : `${mp.pressureMb.toFixed(1)} mb steady pressure`
    );
  }
  if (bf?.latest_cfs !== null && bf?.latest_cfs !== undefined) {
    notes.push(`St. Johns flow ${Number(bf.latest_cfs).toLocaleString()} cfs (${bf.flow_state})`);
  }
  if (idx?.tier === 'inshore') {
    notes.push('Launch Index STAY INSHORE: focus Sisters/Clapboard/Dutton Island creeks & ICW docks');
  } else if (idx?.tier === 'go') {
    notes.push('Launch Index GO: Mayport Jetties, nearshore reefs & surf are in play');
  }

  renderGlossaryHighlightedText(
    tacticEl,
    notes.length
      ? notes.join(' • ')
      : 'Pro Tip: Fish the first 2 hrs of outgoing at Sisters Creek, then chase the same falling tide upriver (+2 hr lag) at Trout or Ortega.'
  );
}

async function loadMarineConditions() {
  try {
    const res = await fetch('/api/live/marine-conditions');
    if (!res.ok) throw new Error('Offline');
    const data = await res.json();
    state.marineConditions = data;

    const updated = document.getElementById('marine-updated');
    if (updated) {
      updated.textContent = data.source === 'live'
        ? `Live • cached ${data.ttlMinutes || 15}m`
        : 'Offline / Seed fallback';
    }

    const banner = document.getElementById('nws-advisory-banner');
    if (banner) {
      const nws = data.nws || {};
      if (nws.alerts && nws.alerts.length > 0) {
        banner.className = 'advisory-banner advisory-warn';
        banner.innerHTML = `<strong>⚠ NWS AMZ452 ADVISORY:</strong> ${esc(nws.alerts[0].event)} — ${esc(nws.alerts[0].headline || 'Use caution on coastal & inlet waters.')}`;
      } else if (nws.live) {
        banner.className = 'advisory-banner advisory-clear';
        banner.innerHTML = `<strong>✓ NWS AMZ452 Clear:</strong> No active coastal marine advisories for Jacksonville / Mayport (0–20 nm).`;
      } else {
        banner.className = 'advisory-banner';
        banner.innerHTML = `<strong>NWS AMZ452:</strong> Live advisory feed unavailable right now—check VHF Ch 16 / NOAA Weather Radio before heading offshore.`;
      }
    }

    const mp = data.mayport || {};
    const buoy = data.buoy || {};

    const wt = mp.waterTempF ?? buoy.waterTempF;
    document.getElementById('m-water-temp').textContent = wt !== null && wt !== undefined ? `${wt.toFixed(1)}°F` : 'N/A';

    document.getElementById('m-wind').textContent = mp.windSpeedKt !== null && mp.windSpeedKt !== undefined
      ? `${mp.windSpeedKt.toFixed(1)} kt ${mp.windDirCard || ''}`.trim()
      : 'N/A';
    document.getElementById('m-wind-gust').textContent = mp.windGustKt !== null && mp.windGustKt !== undefined
      ? `Gusts ${mp.windGustKt.toFixed(1)} kt`
      : 'NOAA Mayport 8720218';

    if (mp.pressureMb !== null && mp.pressureMb !== undefined) {
      let trend = 'Steady';
      try {
        const prev = JSON.parse(localStorage.getItem('duvalwaters_last_baro') || 'null');
        if (prev && Number.isFinite(Number(prev.mb))) {
          const delta = mp.pressureMb - Number(prev.mb);
          if (delta <= -0.8) trend = 'Falling';
          else if (delta >= 0.8) trend = 'Rising';
        }
        localStorage.setItem('duvalwaters_last_baro', JSON.stringify({ mb: mp.pressureMb, ts: Date.now() }));
      } catch {}
      state.baroTrend = trend;
      document.getElementById('m-pressure').textContent = `${mp.pressureMb.toFixed(1)} mb`;
    } else {
      document.getElementById('m-pressure').textContent = 'N/A';
    }

    document.getElementById('m-swell').textContent = buoy.swellFt !== null && buoy.swellFt !== undefined
      ? `${buoy.swellFt} ft`
      : 'N/A';
    document.getElementById('m-swell-meta').textContent = buoy.periodSec
      ? `${buoy.periodSec}s period • ${buoy.waveDirCard || '—'} (${buoy.source === 'ndbc_live' ? 'Live' : 'Seed'})`
      : 'NDBC Buoy 41117';

    renderMayportChop();
    renderLaunchIndex();
    renderBestBiteWindow();
  } catch {
    const updated = document.getElementById('marine-updated');
    if (updated) updated.textContent = 'Offline — live telemetry paused';
    renderMayportChop();
    renderLaunchIndex();
    renderBestBiteWindow();
  }
}

async function loadBackflow() {
  try {
    const res = await fetch('/api/live/backflow');
    if (!res.ok) throw new Error('Offline');
    const bf = await res.json();
    state.backflowData = bf;
    const statusEl = document.getElementById('live-flow-status');
    const badgeEl = document.getElementById('backflow-badge');
    if (statusEl) {
      statusEl.textContent = bf.latest_cfs !== null && bf.latest_cfs !== undefined
        ? `${Number(bf.latest_cfs).toLocaleString()} cfs — ${bf.direction}`
        : `${bf.direction}`;
    }
    if (badgeEl) {
      badgeEl.textContent = bf.source === 'usgs_live' ? 'USGS LIVE' : 'SEED FALLBACK';
    }
    renderFlowSparkline(bf.recent_points || []);
    renderMayportChop();
    renderLaunchIndex();
    renderBestBiteWindow();
    renderWhatsHere();
  } catch {
    const badgeEl = document.getElementById('backflow-badge');
    if (badgeEl) badgeEl.textContent = 'OFFLINE';
    renderMayportChop();
    renderLaunchIndex();
  }
}

async function loadTides(stationId = '8720218') {
  state.tidesLoadedStation = stationId;
  const listEl = document.getElementById('noaa-tides-list');
  const subEl = document.getElementById('tide-station-subtitle');
  if (subEl) subEl.textContent = STATION_LABELS[stationId] || `NOAA Station ${stationId}`;
  if (listEl) listEl.innerHTML = '<div class="muted-copy">Loading NOAA tide predictions...</div>';

  document.querySelectorAll('.chip-btn[data-station]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.station === stationId);
  });

  try {
    const res = await fetch(`/api/live/tides?station=${encodeURIComponent(stationId)}`);
    if (!res.ok) throw new Error('Offline');
    const td = await res.json();
    state.tidesData = td;
    const preds = (td.predictions && td.predictions.length)
      ? td.predictions.slice(0, 8)
      : (td.fallback?.predictions || []).slice(0, 8);

    if (!preds.length) {
      listEl.innerHTML = '<div class="muted-copy">No tide predictions available offline.</div>';
      renderBestBiteWindow();
      return;
    }

    listEl.innerHTML = preds.map((p) => {
      const isHigh = p.type === 'H';
      const isLow = p.type === 'L';
      const label = isHigh ? 'HIGH TIDE' : (isLow ? 'LOW TIDE' : 'LEVEL');
      const cls = isHigh ? 'tide-type-h' : (isLow ? 'tide-type-l' : '');
      return `
        <div class="tide-row">
          <span class="${cls}">${esc(label)}</span>
          <span class="mono-badge">${esc(p.t)}</span>
          <span><strong>${esc(Number(p.v).toFixed(2))} ft</strong> MLLW</span>
        </div>
      `;
    }).join('');
    renderMayportChop();
    renderLaunchIndex();
    renderBestBiteWindow();
    renderWhatsHere();
  } catch {
    if (listEl) listEl.innerHTML = '<div class="muted-copy">Offline — tide predictions will refresh when back in signal.</div>';
    renderMayportChop();
    renderLaunchIndex();
    renderBestBiteWindow();
  }
}

// ---------------- Render Fish Guide, Permits, Bait & Bonus Datasets ----------------
function renderFishGuide(fishList, query = '') {
  const q = query.trim().toLowerCase();
  const rows = (fishList || []).filter((f) =>
    !q || `${f.species} ${f.region} ${f.size_limit} ${f.best_bait} ${f.notes}`.toLowerCase().includes(q)
  );

  const countEl = document.getElementById('fish-count');
  if (countEl) countEl.textContent = `${rows.length} species`;

  const cardsEl = document.getElementById('fish-cards');
  if (cardsEl) {
    cardsEl.innerHTML = rows.map((f) => `
      <article class="card">
        <span class="pill pill-teal">${esc(f.region || 'NE Florida')}</span>
        <h3>${esc(f.species)}</h3>
        <div class="fish-card-specs">
          <div class="spec-box">
            <span class="spec-label">Size / Slot</span>
            <span class="spec-val">${esc(f.size_limit)}</span>
          </div>
          <div class="spec-box">
            <span class="spec-label">Daily Bag</span>
            <span class="spec-val">${esc(f.bag_limit)}</span>
          </div>
        </div>
        <p class="spot-fact"><strong>Season:</strong> ${esc(f.season)}</p>
        <p class="spot-fact"><strong>Best Local Bait:</strong> ${esc(f.best_bait)}</p>
        <p class="muted-copy">${esc(f.notes)}</p>
        <div class="action-row">
          <a class="btn-secondary" href="${safeUrl(f.url)}" target="_blank" rel="noopener noreferrer">Official FWC Rule ↗</a>
        </div>
      </article>
    `).join('') || '<p class="muted-copy">No matching species found.</p>';
  }

  const tbody = document.getElementById('fish-tbody');
  if (tbody) {
    tbody.innerHTML = rows.map((f) => `
      <tr>
        <td><strong>${esc(f.species)}</strong><div class="muted-copy">${esc(f.notes)}</div></td>
        <td><span class="mono-badge">${esc(f.size_limit)}</span></td>
        <td>${esc(f.bag_limit)}</td>
        <td>${esc(f.season)}</td>
        <td>${esc(f.best_bait)}</td>
        <td><a href="${safeUrl(f.url)}" target="_blank" rel="noopener noreferrer">FWC Rules</a></td>
      </tr>
    `).join('');
  }
}

function renderPermits(permits) {
  const grid = document.getElementById('permits-grid');
  if (!grid) return;
  grid.innerHTML = (permits || []).map((p) => `
    <article class="card">
      <span class="pill ${/\$0\.00|FREE/i.test(p.cost) ? 'pill-teal' : 'pill-amber'}">${esc(p.cost)}</span>
      <h3>${esc(p.license)}</h3>
      <p>${esc(p.who_needs_it)}</p>
      <div class="action-row">
        <a class="btn-primary" href="${safeUrl(p.url)}" target="_blank" rel="noopener noreferrer">GoOutdoorsFlorida.com ↗</a>
      </div>
    </article>
  `).join('');
}

function renderBaitShops(shops) {
  const grid = document.getElementById('bait-grid');
  if (!grid) return;
  grid.innerHTML = (shops || []).map((b) => `
    <article class="card">
      <span class="pill pill-amber">${esc(b.rating)}★ (${esc(b.reviews)}) • ${esc(b.area)}</span>
      <h3>${esc(b.name)}</h3>
      <p>${esc(b.specialty)}</p>
      <p class="muted-copy">${esc(b.address)} • ${esc(b.phone)}</p>
      <div class="action-row">
        <a class="btn-primary" href="${gmDir(b.lat, b.lon)}" target="_blank" rel="noopener noreferrer">Navigate in Google Maps</a>
        <a class="btn-secondary" href="tel:${esc(String(b.phone || '').replace(/[^0-9+]/g, ''))}">Call Shop</a>
      </div>
    </article>
  `).join('');
}

function renderBonusDatasets(datasets) {
  const el = document.getElementById('bonus-datasets-list');
  if (!el) return;
  el.innerHTML = (datasets || []).map((d) => `
    <div class="dataset-item">
      <strong>${esc(d.name)}</strong>
      <span class="mono-muted">${esc(d.type)} • ${esc(d.cost)}</span>
      <p>${esc(d.use_case)}</p>
    </div>
  `).join('');
}

// ---------------- Offline IndexedDB Auto-Tagged Catch Log ----------------
function buildCatchAutoStamp(spotName = '') {
  const hull = getHullProfile(state.hull);
  const tide = getCurrentTidePhase();
  const mp = state.marineConditions?.mayport || {};
  const bf = state.backflowData;

  const windStr = mp.windSpeedKt !== null && mp.windSpeedKt !== undefined
    ? `${mp.windSpeedKt.toFixed(1)} kt ${mp.windDirCard || ''}${mp.windGustKt ? ` (gusts ${mp.windGustKt.toFixed(0)} kt)` : ''}`.trim()
    : 'Offline / N/A';

  const baroStr = mp.pressureMb !== null && mp.pressureMb !== undefined
    ? `${mp.pressureMb.toFixed(1)} mb${state.baroTrend ? ` (${state.baroTrend})` : ''}`
    : 'N/A';

  const flowStr = bf && bf.latest_cfs !== null && bf.latest_cfs !== undefined
    ? `${Number(bf.latest_cfs).toLocaleString()} cfs (${bf.flow_state || 'live'})`
    : 'Offline / N/A';

  return {
    spot: spotName || state.data?.hotspots?.[state.selectedHotspotIdx]?.name || '',
    hull: hull.label,
    tidePhase: tide.label,
    wind: windStr,
    barometer: baroStr,
    usgsFlow: flowStr,
  };
}

function openCatchLogModal(spotName = '') {
  const modal = document.getElementById('catch-log-modal');
  const backdrop = document.getElementById('catch-log-backdrop');
  const preview = document.getElementById('catch-autostamp-preview');
  if (!modal || !backdrop) return;

  state.catchSpotContext = spotName;
  const stamp = buildCatchAutoStamp(spotName);
  if (preview) {
    preview.textContent = `Auto-stamp: ${stamp.hull} • ${stamp.tidePhase} • Wind ${stamp.wind} • Baro ${stamp.barometer} • Flow ${stamp.usgsFlow}${stamp.spot ? ` • ${stamp.spot}` : ''}`;
  }

  backdrop.classList.remove('hidden');
  modal.classList.remove('hidden');
  const speciesInput = document.getElementById('catch-species');
  if (speciesInput) speciesInput.focus();
}

function closeCatchLogModal() {
  const modal = document.getElementById('catch-log-modal');
  const backdrop = document.getElementById('catch-log-backdrop');
  if (modal) modal.classList.add('hidden');
  if (backdrop) backdrop.classList.add('hidden');
}

function formatCatchTimestamp(iso) {
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return String(iso || '');
  }
}

async function refreshCatchLog() {
  state.catches = await listCatches();
  renderCatchLog();
}

function renderCatchLog() {
  const listEl = document.getElementById('catch-log-list');
  const countEl = document.getElementById('catch-log-tab-count');
  const rows = state.catches || [];
  if (countEl) countEl.textContent = String(rows.length);
  if (!listEl) return;

  if (!rows.length) {
    listEl.innerHTML = '<p class="muted-copy">No catches logged yet. Tap <strong>+ Log Catch</strong> here or on any Map hotspot to auto-tag your catch offline with tide phase, hull, wind, barometer &amp; USGS flow.</p>';
    return;
  }

  listEl.innerHTML = rows.map((c) => {
    const isConfirming = state.pendingDeleteCatchId === c.id;
    const metaBits = [
      formatCatchTimestamp(c.timestamp),
      c.hull,
      c.tidePhase,
      `Wind ${c.wind}`,
      `Baro ${c.barometer}`,
      `Flow ${c.usgsFlow}`,
    ].filter(Boolean);
    return `
      <article class="catch-row">
        <div class="catch-row-top">
          <strong class="catch-species-title">${esc(c.species)}</strong>
          ${c.lengthIn !== null && c.lengthIn !== undefined
            ? `<span class="catch-length-tag">${esc(c.lengthIn)} in</span>`
            : ''}
        </div>
        ${c.spot || c.bait
          ? `<p class="spot-fact">${c.spot ? `<strong>Spot:</strong> ${esc(c.spot)}` : ''}${c.spot && c.bait ? ' • ' : ''}${c.bait ? `<strong>Lure/Bait:</strong> ${esc(c.bait)}` : ''}</p>`
          : ''}
        ${c.note ? `<p class="spot-fact">${esc(c.note)}</p>` : ''}
        <div class="catch-telemetry-line">${esc(metaBits.join(' • '))}</div>
        <div class="catch-row-actions">
          <span class="mono-muted">Saved locally (IndexedDB)</span>
          <button
            type="button"
            class="btn-danger-ghost ${isConfirming ? 'confirming' : ''}"
            data-delete-catch-id="${esc(c.id)}"
            aria-label="${isConfirming ? 'Confirm delete catch' : 'Delete catch'}"
          >${isConfirming ? 'Tap Again to Delete' : 'Delete'}</button>
        </div>
      </article>
    `;
  }).join('');

  listEl.querySelectorAll('[data-delete-catch-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.deleteCatchId;
      if (state.pendingDeleteCatchId !== id) {
        state.pendingDeleteCatchId = id;
        renderCatchLog();
        return;
      }
      state.pendingDeleteCatchId = null;
      await deleteCatch(id);
      await refreshCatchLog();
      showMapToast('Catch removed from local log.', 2400);
    });
  });
}

function initCatchLog(fishGuide = []) {
  const datalist = document.getElementById('catch-species-list');
  if (datalist && Array.isArray(fishGuide)) {
    datalist.innerHTML = fishGuide
      .map((f) => `<option value="${esc(f.species)}"></option>`)
      .join('');
  }

  const openBtn = document.getElementById('open-catch-log-btn');
  const mapLogBtn = document.getElementById('map-log-catch-btn');
  const closeBtn = document.getElementById('close-catch-modal-btn');
  const cancelBtn = document.getElementById('cancel-catch-modal-btn');
  const backdrop = document.getElementById('catch-log-backdrop');
  const form = document.getElementById('catch-log-form');
  const exportJsonBtn = document.getElementById('export-catches-json-btn');
  const exportCsvBtn = document.getElementById('export-catches-csv-btn');

  if (openBtn) openBtn.addEventListener('click', () => openCatchLogModal(''));
  if (mapLogBtn) mapLogBtn.addEventListener('click', () => openCatchLogModal(''));
  if (closeBtn) closeBtn.addEventListener('click', closeCatchLogModal);
  if (cancelBtn) cancelBtn.addEventListener('click', closeCatchLogModal);
  if (backdrop) backdrop.addEventListener('click', closeCatchLogModal);

  if (form) {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const speciesEl = document.getElementById('catch-species');
      const lengthEl = document.getElementById('catch-length');
      const baitEl = document.getElementById('catch-bait');
      const noteEl = document.getElementById('catch-note');
      const species = String(speciesEl?.value || '').trim();
      if (!species) return;

      const stamp = buildCatchAutoStamp(state.catchSpotContext);
      await addCatch({
        species,
        lengthIn: lengthEl?.value ?? '',
        bait: baitEl?.value ?? '',
        note: noteEl?.value ?? '',
        ...stamp,
      });
      form.reset();
      closeCatchLogModal();
      await refreshCatchLog();
      showMapToast(`Logged ${species} offline (IndexedDB).`, 3000);
    });
  }

  const ymdStamp = () => {
    const d = new Date();
    return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  };

  if (exportJsonBtn) {
    exportJsonBtn.addEventListener('click', () => {
      const json = buildCatchesJson(state.catches || []);
      downloadExportBlob(json, `duvalwaters-catch-log-${ymdStamp()}.json`, 'application/json');
    });
  }
  if (exportCsvBtn) {
    exportCsvBtn.addEventListener('click', () => {
      const csv = buildCatchesCsv(state.catches || []);
      downloadExportBlob(csv, `duvalwaters-catch-log-${ymdStamp()}.csv`, 'text/csv;charset=utf-8');
    });
  }

  refreshCatchLog();
}

// ---------------- App Bootstrap ----------------
async function bootstrap() {
  initPWA();
  initThemeToggle();
  initTabs();
  initHullToggle();
  initBottomSheet();
  initHabitatCoachmark();
  initGlossarySheet();

  // Preload NEFL Habitat-to-Bait Matrix & Offline Glossary in parallel with bootstrap
  const habitatReady = loadHabitatAndGlossary().catch(() => null);

  // Fetch bootstrap + dedicated offline-cached guides
  let boot = null;
  try {
    const res = await fetch('/api/bootstrap');
    if (!res.ok) throw new Error('Offline');
    boot = await res.json();
  } catch {
    boot = { hotspots: [], ramps: [], baitShops: [], fishGuide: [], permits: [], usgsSeed: { coords: {} }, bonusDatasets: [] };
  }

  // Ensure Fish Guide & Permits resolve cleanly from offline-cached JSON endpoints even if bootstrap failed
  if (!boot.fishGuide?.length) {
    try {
      const r = await fetch('/data/fish_guide_2026.json');
      if (r.ok) boot.fishGuide = await r.json();
    } catch {}
  }
  if (!boot.permits?.length) {
    try {
      const r = await fetch('/data/permits_2026.json');
      if (r.ok) boot.permits = await r.json();
    } catch {}
  }

  state.data = boot;

  // Render offline-critical guides & directories BEFORE initializing Leaflet
  renderFishGuide(boot.fishGuide || []);
  renderPermits(boot.permits || []);
  renderBaitShops(boot.baitShops || []);
  renderBonusDatasets(boot.bonusDatasets || []);
  initCatchLog(boot.fishGuide || []);

  const fishSearch = document.getElementById('fish-search');
  if (fishSearch) {
    fishSearch.addEventListener('input', (e) => renderFishGuide(boot.fishGuide || [], e.target.value));
  }

  const headerLaunchBtn = document.getElementById('header-launch-index');
  if (headerLaunchBtn) {
    headerLaunchBtn.addEventListener('click', () => switchTab('tides'));
  }

  document.querySelectorAll('.chip-btn[data-station]').forEach((btn) => {
    btn.addEventListener('click', () => loadTides(btn.dataset.station));
  });

  if (typeof L !== 'undefined') {
    initMap(boot);
  } else {
    renderMapOfflineFallback();
  }

  // Render initial What's Here & glossary highlights once offline datasets finish loading
  habitatReady.then(() => {
    renderWhatsHere();
    renderMayportChop();
    renderLaunchIndex();
    renderBestBiteWindow();
  });

  // Load live telemetry non-blocking
  loadMarineConditions();
  loadBackflow();
  loadTides('8720218');
}

bootstrap();
