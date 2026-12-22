import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applySecurityMiddleware, sanitizeStationId } from './security.js';
import {
  loadSeedJson,
  fetchLiveNOAATides,
  fetchLiveUSGSFlow,
  fetchMarineConditions,
  fetchFWCArtificialReefs,
  fetchFWCSpeedZones,
  fetchFDEPAlgalBlooms,
  fetchEnrichedBoatRamps,
  fetchNOAAShipwrecks,
  fetchFWCRedTide,
  getMarineCacheMeta,
} from './water_poller.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT || 3001);

// Required behind Render / Railway / Fly.io reverse proxies for accurate client IP detection.
// Override via TRUST_PROXY_HOPS (e.g., 1 for Render, 2 if Cloudflare sits in front of Render).
const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS || 1);
app.set('trust proxy', Number.isFinite(trustProxyHops) ? trustProxyHops : 1);

/**
 * Optional external store swap for multi-instance deployments or restart persistence:
 *   import { RedisStore } from 'rate-limit-redis';
 *   import { createClient } from 'redis';
 *   const redisClient = process.env.REDIS_URL ? createClient({ url: process.env.REDIS_URL }) : null;
 *   if (redisClient) await redisClient.connect();
 *   const rateLimitStore = redisClient ? new RedisStore({ sendCommand: (...args) => redisClient.sendCommand(args) }) : undefined;
 */
const rateLimitStore = undefined;

applySecurityMiddleware(app, { port: PORT, rateLimitStore });
app.use(express.json({ limit: '64kb' }));
app.use(express.static(path.resolve(__dirname, '../public'), {
  setHeaders(res, filePath) {
    if (filePath.endsWith('sw.js') || filePath.endsWith('index.html')) {
      res.setHeader('Cache-Control', 'no-cache');
    }
  },
}));

const seed = {
  hotspots: await loadSeedJson('hotspots.json'),
  ramps: await loadSeedJson('boat_ramps.json'),
  baitShops: await loadSeedJson('bait_shops.json'),
  fishGuide: await loadSeedJson('fish_guide_2026.json'),
  permits: await loadSeedJson('permits_2026.json'),
  noaaSeed: await loadSeedJson('noaa_tides_seed.json'),
  usgsSeed: await loadSeedJson('usgs_gauges_seed.json'),
  ndbcSeed: await loadSeedJson('ndbc_buoys_seed.json'),
  bonusDatasets: await loadSeedJson('bonus_free_water_datasets.json'),
  habitatMatrix: await loadSeedJson('nefl_habitat_bait_matrix_v1.json'),
  glossary: await loadSeedJson('nefl_angler_boating_glossary_v1.json'),
};

function buildHealthPayload() {
  return {
    ok: true,
    app: 'DuvalWaters',
    version: '1.8.0',
    counts: {
      hotspots: seed.hotspots.length,
      ramps: seed.ramps.length,
      baitShops: seed.baitShops.length,
      fishSpecies: seed.fishGuide.length,
      permits: seed.permits.length,
      bonusDatasets: seed.bonusDatasets.length,
      habitatCells: seed.habitatMatrix.matrix_cell_count || 84,
      glossaryTerms: Array.isArray(seed.glossary.entries) ? seed.glossary.entries.length : 0,
    },
    cache: getMarineCacheMeta(),
  };
}

// Root-level unthrottled health probe alias for Render / UptimeRobot
app.get('/healthz', (_req, res) => {
  res.json(buildHealthPayload());
});

app.get('/api/health', (_req, res) => {
  res.json(buildHealthPayload());
});

app.get('/api/bootstrap', (_req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.json(seed);
});

// Dedicated offline-cacheable endpoints for 2026 FWC Fish Guide & Florida Permits
app.get('/api/fish-guide', (_req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.json(seed.fishGuide);
});

app.get('/api/permits', (_req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.json(seed.permits);
});

// Whitelisted static JSON paths for Service Worker offline precaching
app.get('/data/fish_guide_2026.json', (_req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.json(seed.fishGuide);
});

app.get('/data/permits_2026.json', (_req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.json(seed.permits);
});

app.get('/data/nefl_habitat_bait_matrix_v1.json', (_req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.json(seed.habitatMatrix);
});

app.get('/data/nefl_angler_boating_glossary_v1.json', (_req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.json(seed.glossary);
});

app.get('/api/live/tides', async (req, res) => {
  const station = sanitizeStationId(req.query.station, '8720218');
  try {
    const live = await fetchLiveNOAATides(station);
    res.json(live);
  } catch {
    res.json({
      source: 'seed_fallback',
      station,
      fallback: seed.noaaSeed[station] || seed.noaaSeed['8720218'],
    });
  }
});

app.get('/api/live/backflow', async (_req, res) => {
  try {
    const live = await fetchLiveUSGSFlow('02246500');
    res.json(live);
  } catch {
    const sample = seed.usgsSeed?.live_sample || [];
    res.json({
      source: 'seed_fallback',
      site: '02246500',
      latest_cfs: null,
      gage_height_ft: null,
      direction: 'Seed telemetry loaded (USGS live unreachable)',
      flow_state: 'unknown',
      recent_points: sample.slice(-12),
    });
  }
});

app.get('/api/live/marine-conditions', async (_req, res) => {
  try {
    const conditions = await fetchMarineConditions(seed.ndbcSeed);
    res.json(conditions);
  } catch {
    res.status(200).json({
      source: 'seed_fallback',
      fetchedAt: new Date().toISOString(),
      nws: { zone: 'AMZ452', count: 0, status: 'offline_fallback', alerts: [], live: false },
      mayport: { station: '8720218', live: false },
      buoy: { buoyId: '41117', source: 'seed_fallback', ...seed.ndbcSeed['41117'] },
    });
  }
});

app.get('/api/layers/reefs', async (_req, res) => {
  try {
    res.json(await fetchFWCArtificialReefs());
  } catch {
    res.json({ source: 'error_fallback', count: 0, reefs: [] });
  }
});

app.get('/api/layers/speed-zones', async (_req, res) => {
  try {
    res.json(await fetchFWCSpeedZones());
  } catch {
    res.json({
      source: 'error_fallback',
      count: 0,
      partial: false,
      geojson: { type: 'FeatureCollection', features: [] },
    });
  }
});

app.get('/api/layers/algal-blooms', async (_req, res) => {
  try {
    res.json(await fetchFDEPAlgalBlooms());
  } catch {
    res.json({ source: 'error_fallback', count: 0, visits: [] });
  }
});

app.get('/api/layers/ramps-enriched', async (_req, res) => {
  try {
    res.json(await fetchEnrichedBoatRamps(seed.ramps));
  } catch {
    res.json({
      source: 'error_fallback',
      totalRamps: seed.ramps.length,
      enrichedCount: 0,
      ramps: seed.ramps.map((r) => ({ ...r, fwc_enriched: false })),
    });
  }
});

app.get('/api/layers/shipwrecks', async (_req, res) => {
  try {
    res.json(await fetchNOAAShipwrecks());
  } catch {
    res.json({ source: 'error_fallback', count: 0, wrecks: [] });
  }
});

app.get('/api/layers/red-tide', async (_req, res) => {
  try {
    res.json(await fetchFWCRedTide());
  } catch {
    res.json({ source: 'error_fallback', count: 0, elevatedCount: 0, samples: [] });
  }
});

app.use((_err, _req, res, _next) => {
  return res.status(500).json({ error: 'Internal server error' });
});

const server = app.listen(PORT, () => {
  console.log(`DuvalWaters v1.8.0 Mobile-First Angler GIS running securely at http://localhost:${PORT}`);
});

function gracefulShutdown(signal) {
  console.log(`${signal} received — shutting down DuvalWaters server gracefully...`);
  server.close(() => {
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 8000).unref();
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
