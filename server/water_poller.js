/**
 * DuvalWaters Unified Water & GIS Poller Facade (Zero API Keys Required)
 * Re-exports modular marine/hydrology and FWC/FDEP GIS pollers + seed JSON loader.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export {
  fetchLiveNOAATides,
  fetchLiveUSGSFlow,
  fetchMayportMet,
  fetchNWSMarineAlerts,
  fetchNDBCBuoy,
  fetchMarineConditions,
  getMarineCacheMeta,
} from './marine_poller.js';

export {
  fetchFWCArtificialReefs,
  fetchFWCSpeedZones,
  fetchFDEPAlgalBlooms,
  fetchEnrichedBoatRamps,
  fetchNOAAShipwrecks,
  fetchFWCRedTide,
} from './fwc_poller.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../data');

export async function loadSeedJson(filename) {
  const safeName = path.basename(filename);
  return JSON.parse(await fs.readFile(path.join(DATA_DIR, safeName), 'utf8'));
}

export const UPSTREAM_ENDPOINTS = [
  {
    id: 'noaa-tides',
    provider: 'NOAA CO-OPS',
    purpose: 'High/Low tide predictions for Mayport (8720218), Dames Pt (8720219), Main St (8720226), Ortega (8720357)',
    url: 'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?product=predictions&datum=MLLW&interval=hilo',
    cacheTtlMinutes: 15,
    auth: 'None (Zero-Key)',
  },
  {
    id: 'noaa-mayport-met',
    provider: 'NOAA CO-OPS',
    purpose: 'Mayport (8720218) live water temperature, wind speed/direction, and barometric pressure',
    url: 'https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?station=8720218&product=water_temperature|wind|air_pressure',
    cacheTtlMinutes: 15,
    auth: 'None (Zero-Key)',
  },
  {
    id: 'usgs-backflow',
    provider: 'USGS Water Services',
    purpose: 'St. Johns River at Jacksonville (02246500) live reversing discharge & gage height',
    url: 'https://waterservices.usgs.gov/nwis/iv/?format=json&sites=02246500&parameterCd=00060,00065&period=P1D',
    cacheTtlMinutes: 15,
    auth: 'None (Zero-Key)',
  },
  {
    id: 'nws-amz452',
    provider: 'NWS Weather API',
    purpose: 'Coastal marine advisories for Zone AMZ452 (Fernandina Beach to St. Augustine out 20 nm)',
    url: 'https://api.weather.gov/alerts/active?zone=AMZ452',
    cacheTtlMinutes: 15,
    auth: 'None (Zero-Key)',
  },
  {
    id: 'ndbc-41117',
    provider: 'NOAA NDBC',
    purpose: 'St. Augustine Waverider Buoy 41117 swell height, dominant period, wave direction, SST',
    url: 'https://www.ndbc.noaa.gov/data/realtime2/41117.txt',
    cacheTtlMinutes: 15,
    auth: 'None (Zero-Key)',
  },
  {
    id: 'fwc-artificial-reefs',
    provider: 'FWC Open Data GIS',
    purpose: 'Artificial Reef Locations in Duval / NE Florida waters',
    url: 'https://gis.myfwc.com/mapping/rest/services/Open_Data/Artificial_Reef_Locations_in_Florida/MapServer/12/query',
    cacheTtlMinutes: 60,
    auth: 'None (Zero-Key)',
  },
  {
    id: 'fwc-manatee-zones',
    provider: 'FWC Open Data GIS',
    purpose: 'State Manatee Protection Zones (FAC 68C-22) polygons',
    url: 'https://gis.myfwc.com/hosting/rest/services/Open_Data/State_Manatee_Protection_Zones_in_Florida/MapServer/9/query',
    cacheTtlMinutes: 60,
    auth: 'None (Zero-Key)',
  },
  {
    id: 'fwc-boating-zones',
    provider: 'FWC Open Data GIS',
    purpose: 'State Boating Safety / Restricted Zones (FAC 68D-24) polygons',
    url: 'https://gis.myfwc.com/hosting/rest/services/Open_Data/State_Boating_Safety_Zones_Florida/MapServer/10/query',
    cacheTtlMinutes: 60,
    auth: 'None (Zero-Key)',
  },
  {
    id: 'fwc-boat-ramps',
    provider: 'FWC Open Data GIS',
    purpose: 'Florida Boat Ramp Inventory enrichment (lanes, trailer parking, fees, water type)',
    url: 'https://gis.myfwc.com/mapping/rest/services/Open_Data/FWC_Florida_Boat_Ramp_Inventory/MapServer/4/query',
    cacheTtlMinutes: 60,
    auth: 'None (Zero-Key)',
  },
  {
    id: 'fdep-algal-blooms',
    provider: 'FDEP ArcGIS FeatureServer',
    purpose: 'Daily Blue-Green Algal Bloom Site Visits & cyanotoxin monitoring',
    url: 'https://services1.arcgis.com/nRHtyn3uE1kyzoYc/ArcGIS/rest/services/AlgalBloom_Final_View/FeatureServer/0/query',
    cacheTtlMinutes: 30,
    auth: 'None (Zero-Key)',
  },
  {
    id: 'noaa-shipwrecks',
    provider: 'NOAA ENC Direct',
    purpose: 'Charted shipwrecks & submerged marine structure (ENC Approach MapServer/39)',
    url: 'https://encdirect.noaa.gov/arcgis/rest/services/encdirect/enc_approach/MapServer/39/query',
    cacheTtlMinutes: 60,
    auth: 'None (Zero-Key)',
  },
  {
    id: 'fwc-red-tide',
    provider: 'FWC FWRI Open Data GIS',
    purpose: 'Recent Harmful Algal Bloom (Red Tide / Karenia brevis) sampling events 2024–present (MapServer/7)',
    url: 'https://gis.myfwc.com/mapping/rest/services/Open_Data/Recent_Harmful_Algal_Bloom__HAB__Events_2024_present/MapServer/7/query',
    cacheTtlMinutes: 30,
    auth: 'None (Zero-Key)',
  },
];
