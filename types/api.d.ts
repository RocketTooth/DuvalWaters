/**
 * DuvalWaters v1.8.0 — Shared API, Security & Marine Telemetry Type Definitions
 * Drop-in reference types matching patches_2026-12-21 (DEC-01, DEC-03, DEC-05, DEC-08).
 */

export type DataSourceKind =
  | 'live'
  | 'noaa_live'
  | 'usgs_live'
  | 'ndbc_live'
  | 'seed_fallback'
  | 'error_fallback';

export type RateLimitKeyPrefix = 'tok' | 'sid' | 'dev' | 'ip';

export type RateLimitCompositeKey = `${RateLimitKeyPrefix}:${string}`;

export interface SecurityMiddlewareOptions {
  port: number;
  rateLimitStore?: unknown;
  ipRateLimitStore?: unknown;
}

export interface RetryBackoffOptions {
  maxRetries?: number;
  baseBackoffMs?: number;
  maxBackoffMs?: number;
  timeoutMs?: number;
}

export interface MarineCacheEntryMeta {
  ageSeconds: number;
  ttlSeconds: number;
  fresh: boolean;
}

export type MarineCacheMetaMap = Record<string, MarineCacheEntryMeta>;

export interface HealthCounts {
  hotspots: number;
  ramps: number;
  baitShops: number;
  fishSpecies: number;
  permits: number;
  bonusDatasets: number;
  habitatCells?: number;
  glossaryTerms?: number;
}

export interface HealthPayload {
  ok: true;
  app: 'DuvalWaters';
  version: '1.5.0' | '1.6.0' | '1.7.0' | '1.7.1' | '1.8.0';
  counts: HealthCounts;
  cache: MarineCacheMetaMap;
}

export interface RateLimitErrorPayload {
  error: string;
  retryAfterSeconds: number;
}

export interface NOAATidePrediction {
  t: string;
  v: string;
  type: 'H' | 'L';
}

export interface NOAATidesPayload {
  source: 'noaa_live' | 'seed_fallback';
  station: string;
  predictions?: NOAATidePrediction[];
  fallback?: unknown;
  fetchedAt?: string;
  cached?: boolean;
  stale?: boolean;
}

export type USGSFlowState = 'incoming' | 'outgoing' | 'slack' | 'unknown';

export interface USGSFlowPoint {
  t: string;
  cfs: number;
}

export interface USGSFlowPayload {
  source: 'usgs_live' | 'seed_fallback';
  site: string;
  latest_cfs: number | null;
  gage_height_ft: number | null;
  direction: string;
  flow_state: USGSFlowState;
  timestamp?: string | null;
  recent_points: USGSFlowPoint[];
  fetchedAt?: string;
  cached?: boolean;
  stale?: boolean;
}

export interface MayportMetPayload {
  station: string;
  stationName: string;
  waterTempF: number | null;
  waterTempTime?: string | null;
  windSpeedKt: number | null;
  windGustKt: number | null;
  windDirDeg?: number | null;
  windDirCard: string | null;
  pressureMb: number | null;
  live: boolean;
}

export interface NWSMarineAlert {
  event: string;
  severity: string;
  headline: string;
  expires: string | null;
  instruction: string;
}

export interface NWSMarineAlertsPayload {
  zone: string;
  zoneLabel?: string;
  count: number;
  status: 'advisory' | 'clear' | 'offline_fallback';
  alerts: NWSMarineAlert[];
  live: boolean;
}

export interface NDBCBuoyRawData {
  YY?: string;
  MM?: string;
  DD?: string;
  hh?: string;
  mm?: string;
  WVHT?: string;
  WTMP?: string;
  DPD?: string;
  APD?: string;
  MWD?: string;
  [key: string]: string | undefined;
}

export interface NDBCBuoySeedEntry {
  name?: string;
  data?: NDBCBuoyRawData;
  [key: string]: unknown;
}

export type NDBCSeedMap = Record<string, NDBCBuoySeedEntry>;

export interface NDBCBuoyPayload {
  buoyId: string;
  name: string;
  source: 'ndbc_live' | 'seed_fallback';
  swellFt: number | null;
  swellM: number | null;
  periodSec: number | null;
  waveDirDeg: number | null;
  waveDirCard: string;
  waterTempF: number | null;
  timestamp: string | null;
}

export interface MarineConditionsPayload {
  source: 'live' | 'seed_fallback';
  fetchedAt: string;
  ttlMinutes?: number;
  nws: NWSMarineAlertsPayload;
  mayport: MayportMetPayload;
  buoy: NDBCBuoyPayload;
  cached?: boolean;
  stale?: boolean;
}

export interface DuvalWatersSeedBundle {
  hotspots: unknown[];
  ramps: Record<string, unknown>[];
  baitShops: unknown[];
  fishGuide: unknown[];
  permits: unknown[];
  noaaSeed: Record<string, unknown>;
  usgsSeed: { live_sample?: USGSFlowPoint[] } & Record<string, unknown>;
  ndbcSeed: NDBCSeedMap;
  bonusDatasets: unknown[];
}

export interface WaterPollerContract {
  loadSeedJson(filename: string): Promise<unknown>;
  fetchLiveNOAATides(stationId?: string): Promise<NOAATidesPayload>;
  fetchLiveUSGSFlow(siteId?: string): Promise<USGSFlowPayload>;
  fetchMarineConditions(ndbcSeed?: NDBCSeedMap): Promise<MarineConditionsPayload>;
  fetchFWCArtificialReefs(): Promise<unknown>;
  fetchFWCSpeedZones(): Promise<unknown>;
  fetchFDEPAlgalBlooms(): Promise<unknown>;
  fetchEnrichedBoatRamps(ramps: Record<string, unknown>[]): Promise<unknown>;
  fetchNOAAShipwrecks(): Promise<unknown>;
  fetchFWCRedTide(): Promise<unknown>;
  getMarineCacheMeta(): MarineCacheMetaMap;
}
