/**
 * DuvalWaters Live Marine & Hydrology Telemetry Poller (v1.8.0 — Zero API Keys)
 * - NOAA CO-OPS Tides & Meteorological Products (Mayport 8720218 chain, America/New_York dates)
 * - USGS Instantaneous Values (Site 02246500: St. Johns River reversing discharge)
 * - NWS Marine Weather Alerts (Zone AMZ452 with NWS-compliant contact User-Agent)
 * - NOAA NDBC Waverider Buoy 41117 (St. Augustine 6 nm offshore swell/period/SST)
 * - In-flight Promise deduplication to prevent thundering-herd upstream fetches
 * - RFC 6585 / RFC 9110 Retry-After parsing and bounded jittered exponential backoff (DEC-08)
 */

const APP_URL = process.env.APP_PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || 'https://duvalwaters.app';
const APP_EMAIL = process.env.APP_CONTACT_EMAIL || 'support@duvalwaters.app';
const USER_AGENT = `DuvalWaters-App/1.8.0 (${APP_URL}; contact: ${APP_EMAIL})`;
const FETCH_TIMEOUT_MS = 15000;
const TTL_1_MIN = 60 * 1000;
const TTL_15_MIN = 15 * 60 * 1000;

const MAX_RETRY_ATTEMPTS = 2;
const BASE_BACKOFF_MS = 500;
const MAX_BACKOFF_MS = 10000;

const cache = new Map();
const inFlight = new Map();

export function getCachedEntry(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts < entry.ttl) return entry.data;
  return null;
}

export function getStaleEntry(key) {
  return cache.get(key)?.data || null;
}

export function setCachedEntry(key, data, ttl) {
  cache.set(key, { data, ts: Date.now(), ttl });
  return data;
}

export function dedupeFetch(key, loader) {
  const existing = inFlight.get(key);
  if (existing) return existing;
  const promise = Promise.resolve()
    .then(loader)
    .finally(() => {
      inFlight.delete(key);
    });
  inFlight.set(key, promise);
  return promise;
}

export function getMarineCacheMeta() {
  const out = {};
  for (const [k, v] of cache.entries()) {
    out[k] = {
      ageSeconds: Math.round((Date.now() - v.ts) / 1000),
      ttlSeconds: Math.round(v.ttl / 1000),
      fresh: Date.now() - v.ts < v.ttl,
    };
  }
  return out;
}

/**
 * Parses RFC 6585 / RFC 9110 Retry-After header (seconds or HTTP-date)
 * and clamps the delay safely to maxBackoffMs (default 10s).
 */
export function parseRetryAfterMs(headerValue, maxBackoffMs = MAX_BACKOFF_MS) {
  if (!headerValue) return null;
  const trimmed = String(headerValue).trim();
  const seconds = Number(trimmed);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(seconds * 1000, maxBackoffMs);
  }
  const parsedDate = Date.parse(trimmed);
  if (!Number.isNaN(parsedDate)) {
    const diff = parsedDate - Date.now();
    return Math.min(Math.max(diff, 0), maxBackoffMs);
  }
  return null;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function computeJitteredBackoffMs(
  attempt,
  baseBackoffMs = BASE_BACKOFF_MS,
  maxBackoffMs = MAX_BACKOFF_MS
) {
  const exp = Math.min(baseBackoffMs * (2 ** attempt), maxBackoffMs);
  return Math.round(exp * (0.5 + Math.random() * 0.5));
}

export async function fetchWithTimeout(url, headers = {}, retriesLeft = MAX_RETRY_ATTEMPTS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': USER_AGENT, ...headers },
    });

    if ((res.status === 429 || res.status === 503) && retriesLeft > 0) {
      clearTimeout(timer);
      const attempt = MAX_RETRY_ATTEMPTS - retriesLeft;
      const retryAfterMs = parseRetryAfterMs(res.headers.get('retry-after'));
      const waitMs = retryAfterMs !== null ? retryAfterMs : computeJitteredBackoffMs(attempt);
      await sleep(waitMs);
      return fetchWithTimeout(url, headers, retriesLeft - 1);
    }

    if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).hostname}`);
    return res;
  } finally {
    clearTimeout(timer);
  }
}

const NY_YMD_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function formatYMD(date) {
  return NY_YMD_FORMATTER.format(date).replace(/-/g, '');
}

function degToCompass(deg) {
  if (deg === null || deg === undefined || Number.isNaN(Number(deg))) return '—';
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return dirs[Math.round((((Number(deg) % 360) + 360) % 360) / 22.5) % 16];
}

export async function fetchLiveNOAATides(stationId = '8720218') {
  const key = `noaa_tides_${stationId}`;
  const cached = getCachedEntry(key);
  if (cached) return { ...cached, cached: true };

  return dedupeFetch(key, async () => {
    const now = new Date();
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const url = `https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?begin_date=${formatYMD(now)}&end_date=${formatYMD(tomorrow)}&station=${stationId}&product=predictions&datum=MLLW&time_zone=lst_ldt&interval=hilo&units=english&format=json`;

    try {
      const res = await fetchWithTimeout(url);
      const json = await res.json();
      if (json.error) throw new Error(json.error.message || 'NOAA error');
      const payload = {
        source: 'noaa_live',
        station: stationId,
        predictions: json.predictions || [],
        fetchedAt: new Date().toISOString(),
      };
      return setCachedEntry(key, payload, TTL_15_MIN);
    } catch (err) {
      const stale = getStaleEntry(key);
      if (stale) return { ...stale, stale: true };
      throw err;
    }
  });
}

export async function fetchLiveUSGSFlow(siteId = '02246500') {
  const key = `usgs_flow_${siteId}`;
  const cached = getCachedEntry(key);
  if (cached) return { ...cached, cached: true };

  return dedupeFetch(key, async () => {
    const url = `https://waterservices.usgs.gov/nwis/iv/?format=json&sites=${siteId}&parameterCd=00060,00065&period=P1D`;
    try {
      const res = await fetchWithTimeout(url);
      const data = await res.json();
      const series = data?.value?.timeSeries || [];
      const discharge = series.find((s) => s.variable?.variableCode?.[0]?.value === '00060');
      const gageHeight = series.find((s) => s.variable?.variableCode?.[0]?.value === '00065');
      const vals = (discharge?.values?.[0]?.value || []).filter((v) => Number.isFinite(Number(v.value)) && Number(v.value) > -999999);
      const ghVals = (gageHeight?.values?.[0]?.value || []).filter((v) => Number.isFinite(Number(v.value)) && Number(v.value) > -999999);
      const latest = vals[vals.length - 1];
      const latestGh = ghVals[ghVals.length - 1];
      const cfs = latest ? Number(latest.value) : null;
      const payload = {
        source: 'usgs_live',
        site: siteId,
        latest_cfs: cfs,
        gage_height_ft: latestGh ? Number(latestGh.value) : null,
        direction: cfs === null
          ? 'Telemetry Unavailable'
          : (cfs < 0
            ? 'REVERSING INLAND (Incoming Tide Push)'
            : 'FLOWING NORTH TO ATLANTIC (Outgoing Tide)'),
        flow_state: cfs === null ? 'unknown' : (cfs < -1500 ? 'incoming' : (cfs > 1500 ? 'outgoing' : 'slack')),
        timestamp: latest?.dateTime || null,
        recent_points: vals.slice(-24).map((v) => ({ t: v.dateTime, cfs: Number(v.value) })),
        fetchedAt: new Date().toISOString(),
      };
      return setCachedEntry(key, payload, TTL_15_MIN);
    } catch (err) {
      const stale = getStaleEntry(key);
      if (stale) return { ...stale, stale: true };
      throw err;
    }
  });
}

async function fetchNOAAProduct(stationId, product) {
  const url = `https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?station=${stationId}&product=${product}&date=latest&units=english&time_zone=lst_ldt&format=json`;
  const res = await fetchWithTimeout(url);
  const json = await res.json();
  if (json.error || !Array.isArray(json.data) || !json.data.length) return null;
  return json.data[json.data.length - 1];
}

export async function fetchMayportMet(stationId = '8720218') {
  const [waterTemp, wind, pressure] = await Promise.allSettled([
    fetchNOAAProduct(stationId, 'water_temperature'),
    fetchNOAAProduct(stationId, 'wind'),
    fetchNOAAProduct(stationId, 'air_pressure'),
  ]);

  const wt = waterTemp.status === 'fulfilled' ? waterTemp.value : null;
  const wd = wind.status === 'fulfilled' ? wind.value : null;
  const pr = pressure.status === 'fulfilled' ? pressure.value : null;

  return {
    station: stationId,
    stationName: 'Mayport Bar Pilot Dock',
    waterTempF: wt?.v ? Number(wt.v) : null,
    waterTempTime: wt?.t || null,
    windSpeedKt: wd?.s ? Number(wd.s) : null,
    windGustKt: wd?.g ? Number(wd.g) : null,
    windDirDeg: wd?.d ? Number(wd.d) : null,
    windDirCard: wd?.dr || (wd?.d ? degToCompass(wd.d) : null),
    pressureMb: pr?.v ? Number(pr.v) : null,
    live: Boolean(wt || wd || pr),
  };
}

export async function fetchNWSMarineAlerts(zone = 'AMZ452') {
  const url = `https://api.weather.gov/alerts/active?zone=${zone}`;
  const res = await fetchWithTimeout(url, { Accept: 'application/geo+json' });
  const json = await res.json();
  const features = Array.isArray(json.features) ? json.features : [];
  return {
    zone,
    zoneLabel: 'AMZ452 • Fernandina to St. Augustine (0–20 nm)',
    count: features.length,
    status: features.length > 0 ? 'advisory' : 'clear',
    alerts: features.slice(0, 4).map((f) => ({
      event: f.properties?.event || 'Marine Advisory',
      severity: f.properties?.severity || 'Moderate',
      headline: f.properties?.headline || '',
      expires: f.properties?.expires || null,
      instruction: f.properties?.instruction || '',
    })),
    live: true,
  };
}

function parseNDBCRealtime(text) {
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length < 3) return null;
  const headers = lines[0].replace(/^#/, '').trim().split(/\s+/);
  const row = lines[2].trim().split(/\s+/);
  const rec = {};
  headers.forEach((h, i) => { rec[h] = row[i] ?? 'MM'; });
  return rec;
}

function normalizeBuoyRecord(buoyId, name, rec, source) {
  const num = (v) => (v && v !== 'MM' && Number.isFinite(Number(v)) ? Number(v) : null);
  const wvhtM = num(rec?.WVHT);
  const wtmpC = num(rec?.WTMP);
  const dpd = num(rec?.DPD);
  const apd = num(rec?.APD);
  const mwd = num(rec?.MWD);
  const timestamp = rec?.YY && rec?.MM && rec?.DD
    ? `${rec.YY}-${rec.MM}-${rec.DD} ${rec.hh || '00'}:${rec.mm || '00'} UTC`
    : null;
  return {
    buoyId,
    name,
    source,
    swellFt: wvhtM !== null ? Number((wvhtM * 3.28084).toFixed(1)) : null,
    swellM: wvhtM,
    periodSec: dpd ?? apd,
    waveDirDeg: mwd,
    waveDirCard: degToCompass(mwd),
    waterTempF: wtmpC !== null ? Number(((wtmpC * 9) / 5 + 32).toFixed(1)) : null,
    timestamp,
  };
}

export async function fetchNDBCBuoy(buoyId = '41117', ndbcSeed = {}) {
  const url = `https://www.ndbc.noaa.gov/data/realtime2/${buoyId}.txt`;
  try {
    const res = await fetchWithTimeout(url);
    const text = await res.text();
    const rec = parseNDBCRealtime(text);
    if (!rec) throw new Error('Empty NDBC feed');
    return normalizeBuoyRecord(buoyId, 'St. Augustine Waverider (6 nm)', rec, 'ndbc_live');
  } catch {
    const seedRec = ndbcSeed?.[buoyId];
    return normalizeBuoyRecord(
      buoyId,
      seedRec?.name || 'St. Augustine Waverider (6 nm)',
      seedRec?.data || {},
      'seed_fallback'
    );
  }
}

export async function fetchMarineConditions(ndbcSeed = {}) {
  const key = 'marine_conditions_strip';
  const cached = getCachedEntry(key);
  if (cached) return { ...cached, cached: true };

  return dedupeFetch(key, async () => {
    const [nwsRes, metRes, buoyRes] = await Promise.allSettled([
      fetchNWSMarineAlerts('AMZ452'),
      fetchMayportMet('8720218'),
      fetchNDBCBuoy('41117', ndbcSeed),
    ]);

    const nws = nwsRes.status === 'fulfilled'
      ? nwsRes.value
      : {
        zone: 'AMZ452',
        zoneLabel: 'AMZ452 • Fernandina to St. Augustine (0–20 nm)',
        count: 0,
        status: 'offline_fallback',
        alerts: [],
        live: false,
      };

    const mayport = metRes.status === 'fulfilled'
      ? metRes.value
      : {
        station: '8720218',
        stationName: 'Mayport Bar Pilot Dock',
        waterTempF: null,
        windSpeedKt: null,
        windGustKt: null,
        windDirCard: null,
        pressureMb: null,
        live: false,
      };

    const buoy = buoyRes.status === 'fulfilled'
      ? buoyRes.value
      : normalizeBuoyRecord('41117', 'St. Augustine Waverider (6 nm)', ndbcSeed?.['41117']?.data || {}, 'seed_fallback');

    const isLive = Boolean(nws.live || mayport.live || buoy.source === 'ndbc_live');

    if (!isLive) {
      const stale = getStaleEntry(key);
      if (stale && stale.source === 'live') {
        return { ...stale, stale: true };
      }
    }

    const payload = {
      source: isLive ? 'live' : 'seed_fallback',
      fetchedAt: new Date().toISOString(),
      ttlMinutes: isLive ? 15 : 1,
      nws,
      mayport,
      buoy,
    };

    return setCachedEntry(key, payload, isLive ? TTL_15_MIN : TTL_1_MIN);
  });
}
