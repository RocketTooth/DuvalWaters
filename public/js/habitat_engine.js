/**
 * DuvalWaters v1.8.0 — Northeast Florida Habitat-to-Bait Engine & Offline Glossary Matcher
 * Strictly zero-key, 100% offline-capable, pure DOM/textContent safe (zero unsafe innerHTML).
 */

export const FWC_DISCLAIMER = 'Verify live FWC emergency orders at MyFWC.com before harvest.';
export const FWC_OFFICIAL_URL = 'https://myfwc.com/fishing/saltwater/recreational/';
export const GIS_PROXIMITY_MILES = 0.45;

const LAST_TIDE_STORAGE_KEY = 'dw_last_tide_stage_v1';

let matrixCache = null;
let glossaryCache = null;
let glossaryIndex = null;
let loadPromise = null;

export function escapeHtml(value) {
  const map = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  };
  return String(value ?? '').replace(/[&<>"']/g, (ch) => map[ch] || ch);
}

export function haversineMiles(lat1, lon1, lat2, lon2) {
  const R = 3958.7613;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function buildGlossaryLookup(glossary) {
  const entries = Array.isArray(glossary?.entries) ? glossary.entries : [];
  const phrases = [];
  const byNormalized = new Map();

  for (const entry of entries) {
    const rawTerm = String(entry.term || '').trim();
    if (!rawTerm) continue;
    const normFull = rawTerm.toLowerCase();
    byNormalized.set(normFull, entry);

    const candidates = new Set([rawTerm]);
    // Strip parenthetical alias e.g. "Incoming Tide (Flood)" -> "Incoming Tide"
    const withoutParen = rawTerm.replace(/\s*\([^)]*\)/g, '').trim();
    if (withoutParen && withoutParen.length >= 4) {
      candidates.add(withoutParen);
      byNormalized.set(withoutParen.toLowerCase(), entry);
    }
    // Split slash-separated aliases e.g. "Oyster Rake / Oyster Bar" -> "Oyster Rake", "Oyster Bar"
    for (const part of withoutParen.split(/\s*(?:\/|\bvs\.\s*)\s*/i)) {
      const cleaned = part.trim();
      if (cleaned.length >= 4 && !/^(natural|artificial|wake|state|federal|bag)$/i.test(cleaned)) {
        candidates.add(cleaned);
        if (!byNormalized.has(cleaned.toLowerCase())) {
          byNormalized.set(cleaned.toLowerCase(), entry);
        }
      }
    }
    // Explicit helpful NEFL singular/short aliases
    if (normFull.includes('oyster')) {
      candidates.add('oyster bar');
      candidates.add('oyster bars');
    }
    if (normFull.includes('vessel cap')) {
      candidates.add('vessel cap');
      candidates.add('vessel limit');
    }
    if (normFull.includes('current seam')) {
      candidates.add('current seam');
      candidates.add('current seams');
    }
    if (normFull.includes('creek mouth')) {
      candidates.add('creek mouth');
      candidates.add('creek mouths');
    }
    if (normFull.includes('mud minnow')) {
      candidates.add('mud minnow');
      candidates.add('mud minnows');
    }
    if (normFull.includes('fiddler crab')) {
      candidates.add('fiddler crab');
      candidates.add('fiddler crabs');
    }
    if (normFull.includes('sand flea')) {
      candidates.add('sand flea');
      candidates.add('sand fleas');
    }
    if (normFull.includes('fluorocarbon')) {
      candidates.add('fluorocarbon leader');
      candidates.add('fluorocarbon');
    }
    if (normFull.includes('circle hook')) {
      candidates.add('circle hook');
      candidates.add('j-hook');
    }
    if (normFull.includes('paddle tail')) {
      candidates.add('paddle tail');
    }
    if (normFull.includes('spartina')) {
      candidates.add('spartina');
      candidates.add('grass flat');
      candidates.add('grass flats');
    }
    if (normFull.includes('eddy')) {
      candidates.add('eddy');
      candidates.add('eddies');
    }

    for (const phrase of candidates) {
      if (phrase.length >= 4) {
        phrases.push({ phrase, lower: phrase.toLowerCase(), entry });
      }
    }
  }

  // Deduplicate by lowercase phrase, sort longest-first so "oyster bar" beats "oyster"
  const seen = new Set();
  const unique = [];
  phrases.sort((a, b) => b.phrase.length - a.phrase.length);
  for (const item of phrases) {
    if (!seen.has(item.lower)) {
      seen.add(item.lower);
      unique.push(item);
    }
  }

  const escapeRx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = unique.length
    ? new RegExp(`\\b(${unique.map((u) => escapeRx(u.phrase)).join('|')})\\b`, 'gi')
    : null;

  return {
    entries,
    byNormalized,
    phraseMap: new Map(unique.map((u) => [u.lower, u.entry])),
    regex: pattern,
  };
}

export function setPreloadedData(matrix, glossary) {
  if (matrix) matrixCache = matrix;
  if (glossary) {
    glossaryCache = glossary;
    glossaryIndex = buildGlossaryLookup(glossary);
  }
}

export async function loadHabitatAndGlossary() {
  if (matrixCache && glossaryCache) {
    return { matrix: matrixCache, glossary: glossaryCache };
  }
  if (!loadPromise) {
    loadPromise = Promise.all([
      fetch('/data/nefl_habitat_bait_matrix_v1.json').then((r) => {
        if (!r.ok) throw new Error(`Habitat matrix HTTP ${r.status}`);
        return r.json();
      }),
      fetch('/data/nefl_angler_boating_glossary_v1.json').then((r) => {
        if (!r.ok) throw new Error(`Glossary HTTP ${r.status}`);
        return r.json();
      }),
    ])
      .then(([matrix, glossary]) => {
        setPreloadedData(matrix, glossary);
        return { matrix: matrixCache, glossary: glossaryCache };
      })
      .catch((err) => {
        loadPromise = null;
        throw err;
      });
  }
  return loadPromise;
}

export function getCachedMatrix() {
  return matrixCache;
}

export function getCachedGlossary() {
  return glossaryCache;
}

export function findGlossaryEntry(termQuery) {
  if (!glossaryIndex || !termQuery) return null;
  const q = String(termQuery).trim().toLowerCase();
  if (glossaryIndex.byNormalized.has(q)) return glossaryIndex.byNormalized.get(q);
  if (glossaryIndex.phraseMap.has(q)) return glossaryIndex.phraseMap.get(q);
  // Partial fallback match for related_terms
  return glossaryIndex.entries.find((e) => {
    const t = String(e.term || '').toLowerCase();
    return t.includes(q) || q.includes(t.replace(/\s*\([^)]*\)/g, '').trim());
  }) || null;
}

/**
 * Pure-DOM glossary highlighter: splits plain text into TextNodes + tappable <button>
 * spans with dotted underlines. Zero innerHTML usage — structurally XSS-safe.
 */
export function buildGlossaryHighlightFragment(text, onSelectTerm) {
  const frag = document.createDocumentFragment();
  const str = String(text ?? '');
  if (!str) return frag;

  if (!glossaryIndex?.regex) {
    frag.appendChild(document.createTextNode(str));
    return frag;
  }

  const rx = new RegExp(glossaryIndex.regex.source, 'gi');
  let lastIndex = 0;
  let match = rx.exec(str);
  const highlightedEntries = new Set();

  while (match !== null) {
    const matchedText = match[0];
    const start = match.index;
    const entry = glossaryIndex.phraseMap.get(matchedText.toLowerCase());

    if (entry && !highlightedEntries.has(entry.term)) {
      if (start > lastIndex) {
        frag.appendChild(document.createTextNode(str.slice(lastIndex, start)));
      }
      highlightedEntries.add(entry.term);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'glossary-term-link';
      btn.textContent = matchedText;
      btn.setAttribute('aria-label', `Define ${entry.term}`);
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (typeof onSelectTerm === 'function') onSelectTerm(entry, btn);
      });
      frag.appendChild(btn);
      lastIndex = start + matchedText.length;
    }

    match = rx.exec(str);
  }

  if (lastIndex < str.length) {
    frag.appendChild(document.createTextNode(str.slice(lastIndex)));
  }
  return frag;
}

const VALID_HABITATS = new Set([
  'dock_piling',
  'bridge_jetty',
  'oyster_edge',
  'grass_flat',
  'creek_mouth',
  'channel_dropoff',
  'surf_trough',
]);

const KEYWORD_RULES = [
  { id: 'surf_trough', rx: /\b(pier\s+surf|beach\s+pier|surf|beach|trough|atlantic\s+surf|oceanfront|shorebreak)\b/i },
  { id: 'bridge_jetty', rx: /\b(bridge|jetty|jetties|riprap|rock\s+pile|artificial\s+reef|reef|shipwreck|wreck|rubble|inlet)\b/i },
  { id: 'oyster_edge', rx: /\b(oyster|oysters|shell\s+bar|shell\s+bank|oyster\s+rake|oyster\s+bed)\b/i },
  { id: 'grass_flat', rx: /\b(grass\s+flat|spartina|marsh\s+flat|marsh\s+grass|seagrass|mud\s+flat|flats)\b/i },
  { id: 'dock_piling', rx: /\b(dock|docks|piling|pilings|pier|seawall|marina|boat\s+slip|bulkhead)\b/i },
  { id: 'channel_dropoff', rx: /\b(channel|drop-?off|dropoff|ledge|icw|intracoastal|shipping\s+channel|deep\s+bend|river\s+bend)\b/i },
  { id: 'creek_mouth', rx: /\b(creek|mouth|junction|tributary|runout|drain|cut)\b/i },
];

/**
 * Deterministic Tap-Spot Habitat Matcher:
 * Priority 1: Explicit meta.habitat_type or canonical pin tags/keywords.
 * Priority 2: Haversine <= 0.45 mi against cached FWC Artificial Reefs, Oyster Beds (OIMMP), Seagrass layers.
 * Priority 3: Safe fallback (east of Duval Atlantic shoreline -> surf_trough; inland Duval -> creek_mouth) with estimated=true.
 */
export function matchHabitat(lat, lon, meta = {}, gisOverlays = {}) {
  // Priority 1a: Explicit canonical habitat_type
  const explicit = String(meta?.habitat_type || '').trim().toLowerCase();
  if (VALID_HABITATS.has(explicit)) {
    return { habitatId: explicit, priority: 1, estimated: false, reason: 'Explicit habitat tag' };
  }

  // Priority 1b: Pin tags/keywords
  const haystack = [
    meta?.name,
    meta?.title,
    meta?.zone,
    meta?.access,
    meta?.type,
    meta?.kicker,
    meta?.tip,
    meta?.notes,
    Array.isArray(meta?.tags) ? meta.tags.join(' ') : meta?.tags,
  ]
    .filter(Boolean)
    .join(' ');

  if (haystack) {
    for (const rule of KEYWORD_RULES) {
      if (rule.rx.test(haystack)) {
        return { habitatId: rule.id, priority: 1, estimated: false, reason: 'Matched spot structure keywords' };
      }
    }
  }

  // Priority 2: Cached GIS Overlay Proximity <= 0.45 mi
  if (Number.isFinite(Number(lat)) && Number.isFinite(Number(lon))) {
    const nLat = Number(lat);
    const nLon = Number(lon);
    const overlayGroups = [
      { habitatId: 'oyster_edge', items: gisOverlays?.oysters || [], label: 'FWC Oyster Beds (OIMMP)' },
      { habitatId: 'grass_flat', items: gisOverlays?.seagrass || [], label: 'FWC Seagrass Habitat' },
      { habitatId: 'bridge_jetty', items: gisOverlays?.reefs || [], label: 'FWC Artificial Reefs' },
    ];
    let best = null;
    for (const grp of overlayGroups) {
      for (const item of grp.items) {
        const iLat = Number(item?.lat ?? item?.geometry?.y);
        const iLon = Number(item?.lon ?? item?.geometry?.x);
        if (!Number.isFinite(iLat) || !Number.isFinite(iLon)) continue;
        const d = haversineMiles(nLat, nLon, iLat, iLon);
        if (d <= GIS_PROXIMITY_MILES && (!best || d < best.dist)) {
          best = { habitatId: grp.habitatId, dist: d, label: grp.label };
        }
      }
    }
    if (best) {
      return {
        habitatId: best.habitatId,
        priority: 2,
        estimated: false,
        reason: `Within ${best.dist.toFixed(2)} mi of ${best.label}`,
      };
    }

    // Priority 3: Geographic fallback (Atlantic shoreline vs inland Duval tidal creek)
    if (nLon >= -81.405 && nLat >= 30.10 && nLat <= 30.62) {
      return { habitatId: 'surf_trough', priority: 3, estimated: true, reason: 'Estimated Atlantic shoreline habitat' };
    }
  }

  return { habitatId: 'creek_mouth', priority: 3, estimated: true, reason: 'Estimated Duval tidal creek habitat' };
}

function getNYDateParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    month: 'numeric',
    day: 'numeric',
    year: 'numeric',
  }).formatToParts(date);
  const byType = {};
  for (const p of parts) byType[p.type] = Number(p.value);
  return { month: byType.month || 1, day: byType.day || 1, year: byType.year || 2026 };
}

export function resolveSeason(date = new Date()) {
  const { month } = getNYDateParts(date);
  if (month === 12 || month === 1 || month === 2) return 'winter';
  if (month >= 3 && month <= 5) return 'spring';
  if (month >= 6 && month <= 8) return 'summer';
  return 'fall';
}

function parsePredictionMs(tStr) {
  if (!tStr) return null;
  const d = new Date(String(tStr).trim().replace(' ', 'T'));
  return Number.isNaN(d.getTime()) ? null : d.getTime();
}

export function resolveTideStage(tidePayload, backflowPayload = null, now = new Date()) {
  let stage = null;
  let source = 'live';

  // 1. Direct trend / delta_ft_per_hr if provided
  if (tidePayload && Number.isFinite(Number(tidePayload.delta_ft_per_hr))) {
    const delta = Number(tidePayload.delta_ft_per_hr);
    if (Math.abs(delta) < 0.08) stage = 'slack';
    else stage = delta > 0 ? 'incoming' : 'outgoing';
  } else if (tidePayload?.trend) {
    const tr = String(tidePayload.trend).toLowerCase();
    if (tr === 'rising' || tr === 'incoming' || tr === 'flood') stage = 'incoming';
    else if (tr === 'falling' || tr === 'outgoing' || tr === 'ebb') stage = 'outgoing';
    else if (tr === 'slack') stage = 'slack';
  }

  // 2. NOAA CO-OPS High/Low predictions payload
  if (!stage) {
    const preds = (Array.isArray(tidePayload?.predictions) && tidePayload.predictions.length)
      ? tidePayload.predictions
      : (Array.isArray(tidePayload?.fallback?.predictions) ? tidePayload.fallback.predictions : []);
    const nowMs = now.getTime();
    const parsed = preds
      .map((p) => ({ type: p.type, v: Number(p.v), ms: parsePredictionMs(p.t) }))
      .filter((p) => p.ms !== null)
      .sort((a, b) => a.ms - b.ms);

    for (let i = 0; i < parsed.length - 1; i += 1) {
      const a = parsed[i];
      const b = parsed[i + 1];
      if (nowMs >= a.ms && nowMs <= b.ms) {
        const dtHr = (b.ms - a.ms) / 3600000;
        const rate = dtHr > 0 && Number.isFinite(a.v) && Number.isFinite(b.v)
          ? (b.v - a.v) / dtHr
          : 0;
        const nearTurnMs = 35 * 60 * 1000;
        if (Math.abs(nowMs - a.ms) <= nearTurnMs || Math.abs(b.ms - nowMs) <= nearTurnMs || Math.abs(rate) < 0.08) {
          stage = 'slack';
        } else if (a.type === 'L' && b.type === 'H') {
          stage = 'incoming';
        } else if (a.type === 'H' && b.type === 'L') {
          stage = 'outgoing';
        } else {
          stage = rate >= 0 ? 'incoming' : 'outgoing';
        }
        source = tidePayload?.source === 'noaa_live' ? 'live' : 'seed';
        break;
      }
    }
  }

  // 3. Fallback to USGS 02246500 live backflow flow_state
  if (!stage && backflowPayload?.flow_state) {
    const fs = String(backflowPayload.flow_state).toLowerCase();
    if (fs === 'incoming' || fs === 'outgoing' || fs === 'slack') {
      stage = fs;
      source = backflowPayload.source === 'usgs_live' ? 'usgs_live' : 'seed';
    }
  }

  // Persist last known live/seed stage or read last offline stage
  if (stage) {
    try {
      localStorage.setItem(LAST_TIDE_STORAGE_KEY, stage);
    } catch {}
    return { stage, source };
  }

  try {
    const saved = localStorage.getItem(LAST_TIDE_STORAGE_KEY);
    if (saved === 'incoming' || saved === 'slack' || saved === 'outgoing') {
      return { stage: saved, source: 'cached' };
    }
  } catch {}

  return { stage: 'outgoing', source: 'fallback' };
}

/**
 * Evaluates active seasonal closures & key NEFL rule badges for the current America/New_York date.
 */
export function evaluateSpeciesClosure(speciesKey, rule, date = new Date()) {
  const { month, day } = getNYDateParts(date);

  if (speciesKey === 'flounder') {
    const isClosed = (month === 10 && day >= 15) || month === 11;
    if (isClosed) {
      return { closedNow: true, severity: 'closed', badge: 'CLOSED Oct 15–Nov 30' };
    }
    return { closedNow: false, severity: 'info', badge: 'Closes Oct 15–Nov 30' };
  }

  if (speciesKey === 'common_snook') {
    const isWinterClosed = (month === 12 && day >= 15) || month === 1;
    const isSummerClosed = month >= 6 && month <= 8;
    if (isWinterClosed) {
      return { closedNow: true, severity: 'closed', badge: 'CLOSED Dec 15–Jan 31' };
    }
    if (isSummerClosed) {
      return { closedNow: true, severity: 'closed', badge: 'CLOSED Jun 1–Aug 31' };
    }
    return { closedNow: false, severity: 'info', badge: 'Snook permit req.' };
  }

  if (speciesKey === 'sheepshead') {
    const isVesselCapSeason = month === 3 || month === 4;
    if (isVesselCapSeason) {
      return { closedNow: false, severity: 'warn', badge: '50/vessel cap (Mar–Apr)' };
    }
    return { closedNow: false, severity: 'info', badge: '50/vessel Mar–Apr' };
  }

  if (rule?.over_slot_allowed === false) {
    return { closedNow: false, severity: 'rule', badge: 'NO over-slot' };
  }

  return { closedNow: false, severity: 'none', badge: '' };
}

function formatConciseBag(rule) {
  if (!rule) return '';
  if (typeof rule.daily_bag_limit === 'number') {
    const bag = `${rule.daily_bag_limit}/day`;
    if (typeof rule.vessel_limit === 'number') return `${bag} (${rule.vessel_limit}/vessel)`;
    return bag;
  }
  return 'Unregulated';
}

export function getSpotHabitatGuidance({
  lat,
  lon,
  meta = {},
  gisOverlays = {},
  seasonOverride = null,
  tideOverride = null,
  tidePayload = null,
  backflowPayload = null,
  date = new Date(),
}) {
  if (!matrixCache) return null;

  const matched = matchHabitat(lat, lon, meta, gisOverlays);
  const habitatObj = matrixCache.habitats?.[matched.habitatId] || matrixCache.habitats?.creek_mouth;
  const season = seasonOverride || resolveSeason(date);
  const resolvedTide = resolveTideStage(tidePayload, backflowPayload, date);
  const tideStage = tideOverride || resolvedTide.stage;

  const cell = habitatObj?.seasons?.[season]?.[tideStage]
    || habitatObj?.seasons?.[season]?.outgoing
    || null;

  const rulesMap = matrixCache.species_rules_nefl || {};
  const topSpecies = (cell?.target_species || []).slice(0, 3).map((key) => {
    const rule = rulesMap[key] || null;
    const closure = evaluateSpeciesClosure(key, rule, date);
    return {
      key,
      commonName: rule?.common_name || key.replace(/_/g, ' '),
      scientificName: rule?.scientific_name || '',
      sizeLimit: rule?.size_limit || 'Check MyFWC.com',
      measureType: rule?.measure_type || '',
      bagCompact: formatConciseBag(rule),
      dailyBag: rule?.daily_bag_limit ?? 'Check MyFWC.com',
      vesselLimit: rule?.vessel_limit ?? null,
      overSlotAllowed: rule?.over_slot_allowed,
      overSlotNote: rule?.over_slot_note || '',
      aggregateNote: rule?.aggregate_note || '',
      closedSeason: rule?.closed_season || '',
      gearNotes: rule?.gear_notes || '',
      region: rule?.region || 'Northeast Florida',
      fwcUrl: rule?.fwc_source_url || FWC_OFFICIAL_URL,
      closure,
    };
  });

  return {
    habitatId: matched.habitatId,
    habitatLabel: habitatObj?.label || 'Tidal Creek Mouth',
    habitatDesc: habitatObj?.description || '',
    estimated: matched.estimated,
    matchReason: matched.reason,
    season,
    tideStage,
    tideSource: tideOverride ? 'manual' : resolvedTide.source,
    cell,
    topSpecies,
    disclaimer: FWC_DISCLAIMER,
  };
}
