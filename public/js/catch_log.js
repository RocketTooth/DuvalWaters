/**
 * DuvalWaters v1.6.0 — Offline IndexedDB Auto-Tagged Catch Log
 * Zero backend, zero login, 100% local-first persistence with safe JSON & CSV export.
 */

const DB_NAME = 'duvalwaters_catch_log_v1';
const DB_VERSION = 1;
const STORE_NAME = 'catches';

let memoryFallback = [];

function hasIndexedDB() {
  return typeof indexedDB !== 'undefined';
}

export function openCatchLogDb() {
  if (!hasIndexedDB()) {
    return Promise.resolve(null);
  }
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('timestamp', 'timestamp', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

export async function listCatches() {
  try {
    const db = await openCatchLogDb();
    if (!db) {
      return [...memoryFallback].sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)));
    }
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? req.result : [];
        rows.sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)));
        resolve(rows);
      };
      req.onerror = () => reject(req.error || new Error('Failed to read catches'));
    });
  } catch {
    return [...memoryFallback].sort((a, b) => String(b.timestamp).localeCompare(String(a.timestamp)));
  }
}

export async function addCatch(entry) {
  const id = (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
    ? crypto.randomUUID()
    : `catch_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const record = {
    id,
    timestamp: entry.timestamp || new Date().toISOString(),
    species: String(entry.species || '').trim().slice(0, 80),
    lengthIn: entry.lengthIn !== '' && entry.lengthIn !== null && entry.lengthIn !== undefined && Number.isFinite(Number(entry.lengthIn))
      ? Number(Number(entry.lengthIn).toFixed(1))
      : null,
    bait: String(entry.bait || '').trim().slice(0, 120),
    note: String(entry.note || '').trim().slice(0, 280),
    spot: String(entry.spot || '').trim().slice(0, 120),
    hull: String(entry.hull || 'Bay Boat').trim().slice(0, 40),
    tidePhase: String(entry.tidePhase || 'Unknown').trim().slice(0, 60),
    wind: String(entry.wind || 'Offline / N/A').trim().slice(0, 80),
    barometer: String(entry.barometer || 'N/A').trim().slice(0, 80),
    usgsFlow: String(entry.usgsFlow || 'Offline / N/A').trim().slice(0, 80),
  };

  try {
    const db = await openCatchLogDb();
    if (!db) {
      memoryFallback.unshift(record);
      return record;
    }
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to save catch'));
    });
    return record;
  } catch {
    memoryFallback.unshift(record);
    return record;
  }
}

export async function deleteCatch(id) {
  memoryFallback = memoryFallback.filter((r) => r.id !== id);
  try {
    const db = await openCatchLogDb();
    if (!db) return;
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Failed to delete catch'));
    });
  } catch {}
}

function escapeCsvCell(value) {
  const raw = String(value ?? '');
  // Neutralize spreadsheet formula prefixes (=, +, -, @, tab, CR)
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildCatchesJson(records) {
  return JSON.stringify(
    {
      app: 'DuvalWaters',
      version: '1.7.1',
      exportedAt: new Date().toISOString(),
      count: records.length,
      catches: records,
    },
    null,
    2
  );
}

export function buildCatchesCsv(records) {
  const headers = [
    'timestamp',
    'species',
    'length_in',
    'bait_lure',
    'spot',
    'hull',
    'tide_phase',
    'wind',
    'barometer',
    'usgs_flow',
    'note',
  ];
  const lines = [headers.join(',')];
  for (const r of records) {
    lines.push([
      escapeCsvCell(r.timestamp),
      escapeCsvCell(r.species),
      escapeCsvCell(r.lengthIn ?? ''),
      escapeCsvCell(r.bait),
      escapeCsvCell(r.spot),
      escapeCsvCell(r.hull),
      escapeCsvCell(r.tidePhase),
      escapeCsvCell(r.wind),
      escapeCsvCell(r.barometer),
      escapeCsvCell(r.usgsFlow),
      escapeCsvCell(r.note),
    ].join(','));
  }
  return lines.join('\r\n');
}

export function downloadExportBlob(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
