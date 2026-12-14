/**
 * DuvalWaters Bonus Zero-Key GIS Layer Poller (v1.4 — FWC & FDEP ArcGIS REST Services)
 * Server-side cached 10–60 minutes with clean Duval County bounding box filters,
 * in-flight Promise deduplication, partial-success short caching, and resilient fallback data.
 */
import {
  dedupeFetch,
  fetchWithTimeout,
  getCachedEntry,
  getStaleEntry,
  setCachedEntry,
} from './marine_poller.js';

const TTL_10_MIN = 10 * 60 * 1000;
const TTL_30_MIN = 30 * 60 * 1000;
const TTL_60_MIN = 60 * 60 * 1000;

// Duval County + near-shore Atlantic reef bounding box
const DUVAL_INLAND_BBOX = '-81.98,30.08,-81.30,30.62';
const DUVAL_REEF_BBOX = '-81.85,30.05,-80.95,30.65';

const FALLBACK_REEFS = [
  {
    name: 'Acosta Bridge Rubble Reef (Inshore)',
    county: 'Duval',
    depth_ft: 24,
    material: 'Concrete bridge rubble',
    deploy_date: 'Historical',
    lat: 30.3175,
    lon: -81.6625,
    source: 'seed_fallback',
  },
  {
    name: 'Blackmar\'s Reef (Nearshore Duval)',
    county: 'Duval',
    depth_ft: 52,
    material: 'Concrete culverts & steel barges',
    deploy_date: 'Multi-deployment',
    lat: 30.3417,
    lon: -81.2750,
    source: 'seed_fallback',
  },
  {
    name: 'Nine Mile Reef (Offshore Jax Beach)',
    county: 'Duval',
    depth_ft: 64,
    material: 'Concrete bridge spans & reef balls',
    deploy_date: 'Multi-deployment',
    lat: 30.2933,
    lon: -81.2167,
    source: 'seed_fallback',
  },
  {
    name: 'Captain Daddy\'s Reef (Duval Offshore)',
    county: 'Duval',
    depth_ft: 68,
    material: 'Steel vessel & concrete modules',
    deploy_date: 'Multi-deployment',
    lat: 30.4083,
    lon: -81.2017,
    source: 'seed_fallback',
  },
  {
    name: 'Bus Stop Barge / Paul Mains Reef',
    county: 'Duval',
    depth_ft: 72,
    material: 'Sunken barge & concrete structures',
    deploy_date: 'Multi-deployment',
    lat: 30.3583,
    lon: -81.1633,
    source: 'seed_fallback',
  },
  {
    name: 'Spike Reef (Offshore Mayport)',
    county: 'Duval',
    depth_ft: 58,
    material: 'Concrete pilings & culvert pipes',
    deploy_date: 'Multi-deployment',
    lat: 30.4367,
    lon: -81.2450,
    source: 'seed_fallback',
  },
];

function pickAttr(attrs, keys, fallback = '') {
  if (!attrs) return fallback;
  for (const k of keys) {
    if (attrs[k] !== undefined && attrs[k] !== null && String(attrs[k]).trim() !== '') {
      return attrs[k];
    }
  }
  return fallback;
}

function formatEpochDate(val) {
  if (!val) return '';
  if (typeof val === 'number' && val > 100000000) {
    return new Date(val).toISOString().slice(0, 10);
  }
  return String(val).slice(0, 16);
}

function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function normalizeName(str) {
  return String(str || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export async function fetchFWCArtificialReefs() {
  const key = 'fwc_artificial_reefs';
  const cached = getCachedEntry(key);
  if (cached) return { ...cached, cached: true };

  return dedupeFetch(key, async () => {
    const params = new URLSearchParams({
      where: '1=1',
      geometry: DUVAL_REEF_BBOX,
      geometryType: 'esriGeometryEnvelope',
      inSR: '4326',
      spatialRel: 'esriSpatialRelIntersects',
      outFields: '*',
      returnGeometry: 'true',
      outSR: '4326',
      resultRecordCount: '160',
      f: 'json',
    });
    const url = `https://gis.myfwc.com/mapping/rest/services/Open_Data/Artificial_Reef_Locations_in_Florida/MapServer/12/query?${params}`;

    try {
      const res = await fetchWithTimeout(url);
      const json = await res.json();
      const features = Array.isArray(json.features) ? json.features : [];
      const reefs = features
        .map((f) => {
          const a = f.attributes || {};
          const lat = Number(f.geometry?.y ?? pickAttr(a, ['LATITUDE', 'LAT_DD', 'Lat_DD', 'Y'], NaN));
          const lon = Number(f.geometry?.x ?? pickAttr(a, ['LONGITUDE', 'LON_DD', 'LONG_DD', 'Lon_DD', 'X'], NaN));
          if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
          return {
            name: String(pickAttr(a, ['Name', 'DEPLOY_NAME', 'SITE_NAME', 'REEF_NAME', 'DESCRIP', 'NAME'], 'FWC Artificial Reef')),
            county: String(pickAttr(a, ['County', 'COUNTY'], 'Duval / NE FL')),
            depth_ft: pickAttr(a, ['Depth', 'DEPTH', 'DEPTH_FT', 'Water_Depth', 'Depth_ft'], null),
            relief_ft: pickAttr(a, ['Relief', 'RELIEF'], null),
            material: String(pickAttr(a, ['Description', 'MatDescrip', 'MatCat', 'MATERIAL', 'MAT_DESC', 'DESCRIPTION'], 'Reef structure')),
            deploy_date: formatEpochDate(pickAttr(a, ['DeployDate', 'DEPLOY_DATE', 'DATE'], '')),
            lat,
            lon,
            source: 'fwc_live',
          };
        })
        .filter(Boolean);

      if (!reefs.length) throw new Error('Zero FWC reefs returned');
      const payload = {
        source: 'fwc_live',
        count: reefs.length,
        ttlMinutes: 60,
        fetchedAt: new Date().toISOString(),
        reefs,
      };
      return setCachedEntry(key, payload, TTL_60_MIN);
    } catch {
      const stale = getStaleEntry(key);
      if (stale) return { ...stale, stale: true };
      return {
        source: 'seed_fallback',
        count: FALLBACK_REEFS.length,
        ttlMinutes: 60,
        fetchedAt: new Date().toISOString(),
        reefs: FALLBACK_REEFS,
      };
    }
  });
}

async function queryArcGISGeoJSON(baseUrl, zoneSource) {
  const params = new URLSearchParams({
    where: '1=1',
    geometry: DUVAL_INLAND_BBOX,
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: '*',
    returnGeometry: 'true',
    outSR: '4326',
    maxAllowableOffset: '0.0005',
    resultRecordCount: '100',
    f: 'geojson',
  });
  const res = await fetchWithTimeout(`${baseUrl}/query?${params}`);
  const geo = await res.json();
  const feats = Array.isArray(geo.features) ? geo.features : [];
  return feats.map((f) => {
    const p = f.properties || {};
    return {
      type: 'Feature',
      geometry: f.geometry,
      properties: {
        zone_source: zoneSource,
        zone_name: String(pickAttr(p, ['ZONE_NAME', 'NAME', 'SITE_NAME', 'WATERBODY', 'COUNTY', 'DESCRIPT', 'DESCRIPTION'], zoneSource === 'manatee' ? 'Manatee Protection Zone' : 'Boating Restricted Zone')),
        speed_class: String(pickAttr(p, ['CLASS', 'ZONE_TYPE', 'SPEED_ZONE', 'RULE_TYPE', 'RESTRICT', 'LABEL', 'DESCRIPT'], 'Slow Speed / Minimum Wake')),
        season: String(pickAttr(p, ['SEASON', 'DATES', 'PERIOD', 'TIMEFRAME'], 'Year-Round / Seasonal — verify posted markers')),
        citation: String(pickAttr(p, ['FAC_RULE', 'RULE', 'CITATION', 'STATUTE'], zoneSource === 'manatee' ? 'FAC 68C-22' : 'FAC 68D-24')),
      },
    };
  });
}

export async function fetchFWCSpeedZones() {
  const key = 'fwc_speed_zones';
  const cached = getCachedEntry(key);
  if (cached) return { ...cached, cached: true };

  return dedupeFetch(key, async () => {
    const manateeUrl = 'https://gis.myfwc.com/hosting/rest/services/Open_Data/State_Manatee_Protection_Zones_in_Florida/MapServer/9';
    const boatingUrl = 'https://gis.myfwc.com/hosting/rest/services/Open_Data/State_Boating_Safety_Zones_Florida/MapServer/10';

    const [manateeRes, boatingRes] = await Promise.allSettled([
      queryArcGISGeoJSON(manateeUrl, 'manatee'),
      queryArcGISGeoJSON(boatingUrl, 'boating_safety'),
    ]);

    const manateeOk = manateeRes.status === 'fulfilled';
    const boatingOk = boatingRes.status === 'fulfilled';
    const features = [
      ...(manateeOk ? manateeRes.value : []),
      ...(boatingOk ? boatingRes.value : []),
    ];

    if (!features.length) {
      const stale = getStaleEntry(key);
      if (stale) return { ...stale, stale: true };
      return {
        source: 'offline_fallback',
        count: 0,
        partial: false,
        ttlMinutes: 10,
        fetchedAt: new Date().toISOString(),
        geojson: { type: 'FeatureCollection', features: [] },
        note: 'FWC Manatee & Boating Speed Zone GIS servers unreachable right now. Obey all posted on-water Slow Speed / Idle Speed signs.',
      };
    }

    const partial = !(manateeOk && boatingOk);
    const ttlMs = partial ? TTL_10_MIN : TTL_60_MIN;
    const payload = {
      source: 'fwc_live',
      partial,
      count: features.length,
      manateeCount: manateeOk ? manateeRes.value.length : 0,
      boatingCount: boatingOk ? boatingRes.value.length : 0,
      ttlMinutes: partial ? 10 : 60,
      fetchedAt: new Date().toISOString(),
      geojson: { type: 'FeatureCollection', features },
    };
    return setCachedEntry(key, payload, ttlMs);
  });
}

export async function fetchFDEPAlgalBlooms() {
  const key = 'fdep_algal_blooms';
  const cached = getCachedEntry(key);
  if (cached) return { ...cached, cached: true };

  return dedupeFetch(key, async () => {
    const params = new URLSearchParams({
      where: '1=1',
      geometry: DUVAL_INLAND_BBOX,
      geometryType: 'esriGeometryEnvelope',
      inSR: '4326',
      spatialRel: 'esriSpatialRelIntersects',
      outFields: '*',
      orderByFields: 'SampleDateTime DESC',
      returnGeometry: 'true',
      outSR: '4326',
      resultRecordCount: '80',
      f: 'json',
    });
    const url = `https://services1.arcgis.com/nRHtyn3uE1kyzoYc/ArcGIS/rest/services/AlgalBloom_Final_View/FeatureServer/0/query?${params}`;

    try {
      const res = await fetchWithTimeout(url);
      const json = await res.json();
      if (json.error) throw new Error(json.error.message || 'FDEP ArcGIS error');
      const features = Array.isArray(json.features) ? json.features : [];
      const visits = features
        .map((f) => {
          const a = f.attributes || {};
          const lat = Number(f.geometry?.y ?? pickAttr(a, ['esrignss_latitude', 'Latitude', 'LATITUDE', 'Y'], NaN));
          const lon = Number(f.geometry?.x ?? pickAttr(a, ['esrignss_longitude', 'Longitude', 'LONGITUDE', 'X'], NaN));
          if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
          const rawDate = pickAttr(a, ['SampleDateTime', 'SiteVisitDate', 'SampleDate', 'SAMPLE_DATE', 'VisitDate', 'Date'], '');
          const observed = String(pickAttr(a, ['BloomObserved', 'AlgaeObserved', 'ALGAE_OBSERVED'], 'Unknown'));
          const toxinPresent = String(pickAttr(a, ['ToxinPresent'], ''));
          const microcystin = String(pickAttr(a, ['Microcystin'], ''));
          const toxin = microcystin
            ? `${toxinPresent ? `${toxinPresent} — ` : ''}Microcystin: ${microcystin}`
            : String(pickAttr(a, ['ToxinPresent', 'Cyanotoxin', 'SampleDepthDesc'], 'See FDEP report'));
          return {
            site: String(pickAttr(a, ['locationString', 'Location', 'SiteName', 'Waterbody', 'SITE_NAME', 'LOCATION'], 'St. Johns Watershed Site')),
            county: String(pickAttr(a, ['County', 'COUNTY'], 'Duval')),
            visit_date: formatEpochDate(rawDate),
            sort_ts: typeof rawDate === 'number' ? rawDate : Date.parse(rawDate) || 0,
            algae_observed: observed,
            dominant_taxon: String(pickAttr(a, ['AlgalIDResult', 'AlgalID', 'DominantTaxon', 'PicDescription'], 'Pending / None')),
            toxin_info: toxin,
            lat,
            lon,
          };
        })
        .filter(Boolean)
        .sort((a, b) => b.sort_ts - a.sort_ts)
        .slice(0, 60);

      const payload = {
        source: 'fdep_live',
        count: visits.length,
        ttlMinutes: 30,
        fetchedAt: new Date().toISOString(),
        visits,
      };
      return setCachedEntry(key, payload, TTL_30_MIN);
    } catch {
      const stale = getStaleEntry(key);
      if (stale) return { ...stale, stale: true };
      return {
        source: 'offline_fallback',
        count: 0,
        ttlMinutes: 30,
        fetchedAt: new Date().toISOString(),
        visits: [],
        note: 'FDEP Daily Algal Bloom feed temporarily unavailable. Check ProtectingFloridaTogether.gov before water contact.',
      };
    }
  });
}

export async function fetchEnrichedBoatRamps(cojRamps = []) {
  const key = 'fwc_ramps_enriched';
  const cached = getCachedEntry(key);
  if (cached) return { ...cached, cached: true };

  return dedupeFetch(key, async () => {
    const params = new URLSearchParams({
      where: '1=1',
      geometry: DUVAL_INLAND_BBOX,
      geometryType: 'esriGeometryEnvelope',
      inSR: '4326',
      spatialRel: 'esriSpatialRelIntersects',
      outFields: '*',
      returnGeometry: 'true',
      outSR: '4326',
      resultRecordCount: '150',
      f: 'json',
    });
    const url = `https://gis.myfwc.com/mapping/rest/services/Open_Data/FWC_Florida_Boat_Ramp_Inventory/MapServer/4/query?${params}`;

    try {
      const res = await fetchWithTimeout(url);
      const json = await res.json();
      const fwcFeatures = (Array.isArray(json.features) ? json.features : [])
        .map((f) => {
          const a = f.attributes || {};
          const lat = Number(f.geometry?.y ?? pickAttr(a, ['Latitude', 'LATITUDE', 'Y'], NaN));
          const lon = Number(f.geometry?.x ?? pickAttr(a, ['Longitude', 'LONGITUDE', 'X'], NaN));
          if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
          return {
            lat,
            lon,
            normName: normalizeName(pickAttr(a, ['FAC_NAME', 'RAMP_NAME', 'NAME', 'FacName'], '')),
            lanes: pickAttr(a, ['TOTAL_LANE', 'NUM_LANES', 'LANES', 'RampLanes', 'SGL_LANE'], null),
            trailer_parking: pickAttr(a, ['TRAILER_SP', 'TRLR_PARK', 'PARKING_TR', 'TrailerSpaces', 'TR_SPACES'], null),
            fee: pickAttr(a, ['FEE', 'FEE_AMT', 'FEES', 'FeeRequired'], null),
            water_type: pickAttr(a, ['WATER_TYPE', 'WATERTYPE', 'SALINITY', 'WaterType'], null),
            hours: pickAttr(a, ['HOURS', 'ACCESS_HRS', 'Hours'], null),
            fwc_name: String(pickAttr(a, ['FAC_NAME', 'RAMP_NAME', 'NAME', 'FacName'], '')),
          };
        })
        .filter(Boolean);

      let matchedCount = 0;
      const enriched = cojRamps.map((ramp) => {
        const rampNorm = normalizeName(ramp.name);
        let best = null;
        let bestDist = Infinity;

        for (const fwc of fwcFeatures) {
          const d = haversineMeters(ramp.lat, ramp.lon, fwc.lat, fwc.lon);
          const nameOverlap = rampNorm && fwc.normName && (fwc.normName.includes(rampNorm) || rampNorm.includes(fwc.normName));
          if ((d <= 450 || (nameOverlap && d <= 1200)) && d < bestDist) {
            best = fwc;
            bestDist = d;
          }
        }

        if (best) {
          matchedCount += 1;
          return {
            ...ramp,
            fwc_enriched: true,
            lanes: best.lanes,
            trailer_parking: best.trailer_parking,
            fee: best.fee,
            water_type: best.water_type,
            hours: best.hours,
          };
        }
        return { ...ramp, fwc_enriched: false };
      });

      const payload = {
        source: 'fwc_enriched',
        totalRamps: enriched.length,
        enrichedCount: matchedCount,
        ttlMinutes: 60,
        fetchedAt: new Date().toISOString(),
        ramps: enriched,
      };
      return setCachedEntry(key, payload, TTL_60_MIN);
    } catch {
      const stale = getStaleEntry(key);
      if (stale) return { ...stale, stale: true };
      return {
        source: 'coj_seed_only',
        totalRamps: cojRamps.length,
        enrichedCount: 0,
        ttlMinutes: 60,
        fetchedAt: new Date().toISOString(),
        ramps: cojRamps.map((r) => ({ ...r, fwc_enriched: false })),
      };
    }
  });
}
