/* hand-store.js — /hand's storage. Fully offline: no network, no backend.

   IndexedDB holds the attempts — every raw sample of every stroke, which gets
   large. localStorage holds the small things: settings, and the progress
   summary (best per drill, attempts), which is DERIVED from the attempts and
   can always be rebuilt from them (an import does exactly that).

   Export writes everything as one JSON file so nothing is trapped in one
   browser; import merges by attempt id (an attempt already here is kept, never
   doubled). */

const DB = 'em-hand';
const STORE = 'attempts';
const SETTINGS_KEY = 'hand.settings.v1';
const PROGRESS_KEY = 'hand.progress.v1';

export const DEFAULT_SETTINGS = {
  pxPerMm: 96 / 25.4,     // a guess until calibrated; never trusted for a real hand
  calibrated: false,
  xHeightMm: 4,
  inkWidthMm: 0.5,        // the 0.5 mm gel pen: monoline, no contrast
  allowFinger: false,     // testing only: lets touch / mouse write
  threshold: 70,          // a lesson counts as passed at this score (never a hard gate)
  fold: 'auto',           // 'auto' | 'first' | 'second' | 'off'
  keySeen: false,
};

function lsGet(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(key)); return v && typeof v === 'object' ? v : fallback; } catch { return fallback; }
}
function lsSet(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } }

export function loadSettings() { return { ...DEFAULT_SETTINGS, ...lsGet(SETTINGS_KEY, {}) }; }
export function saveSettings(s) { return lsSet(SETTINGS_KEY, s); }
export function loadProgress() { return lsGet(PROGRESS_KEY, { drills: {} }); }
export function saveProgress(p) { return lsSet(PROGRESS_KEY, p); }

/* Fold one scored attempt into the summary. */
export function recordProgress(progress, attempt) {
  const key = attempt.drillKey;
  const d = progress.drills[key] || { best: null, attempts: 0, last: null, lastAt: null, history: [] };
  d.attempts += 1;
  const h = attempt.scores && attempt.scores.headline;
  if (h != null && (d.best == null || h > d.best)) d.best = h;
  d.last = h;
  d.lastAt = attempt.createdAt;
  d.history = [...(d.history || []), { at: attempt.createdAt, headline: h, metrics: compactMetrics(attempt.scores) }].slice(-200);
  progress.drills[key] = d;
  return progress;
}
export function compactMetrics(scores) {
  if (!scores || !scores.metrics) return {};
  const out = {};
  for (const [k, m] of Object.entries(scores.metrics)) out[k] = m.score;
  return out;
}
export function rebuildProgress(attempts) {
  const p = { drills: {} };
  for (const a of [...attempts].sort((x, y) => x.createdAt - y.createdAt)) recordProgress(p, a);
  return p;
}

/* ---------------------------------------------------------------- IndexedDB */

let dbp = null;
let memory = null;  // fallback when IndexedDB is unavailable (some private modes)

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve) => {
    let req;
    try { req = indexedDB.open(DB, 1); } catch { memory = new Map(); resolve(null); return; }
    req.onupgradeneeded = () => {
      const db = req.result;
      const s = db.createObjectStore(STORE, { keyPath: 'id' });
      s.createIndex('drillKey', 'drillKey', { unique: false });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { memory = new Map(); resolve(null); };
  });
  return dbp;
}
export async function storageKind() { const db = await open(); return db ? 'indexeddb' : 'memory'; }

function tx(db, mode, fn) {
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const store = t.objectStore(STORE);
    let result;
    Promise.resolve(fn(store)).then((r) => { result = r; });
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}
function reqP(r) { return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }

export async function putAttempt(a) {
  const db = await open();
  if (!db) { memory.set(a.id, a); return; }
  await tx(db, 'readwrite', (s) => { s.put(a); });
}
export async function getAttempt(id) {
  const db = await open();
  if (!db) return memory.get(id) || null;
  return tx(db, 'readonly', (s) => reqP(s.get(id)));
}
export async function listAttempts(drillKey) {
  const db = await open();
  if (!db) return [...memory.values()].filter((a) => !drillKey || a.drillKey === drillKey).sort((x, y) => x.createdAt - y.createdAt);
  const all = await tx(db, 'readonly', (s) => reqP(drillKey ? s.index('drillKey').getAll(drillKey) : s.getAll()));
  return (all || []).sort((x, y) => x.createdAt - y.createdAt);
}
export async function clearAll() {
  const db = await open();
  if (!db) memory.clear(); else await tx(db, 'readwrite', (s) => { s.clear(); });
  try { localStorage.removeItem(PROGRESS_KEY); } catch { /* ignore */ }
}

/* ------------------------------------------------------------ export/import */

export const EXPORT_FORMAT = 'em-hand';
export const EXPORT_VERSION = 1;

export async function exportAll() {
  const attempts = await listAttempts();
  return {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    note: 'Raw pen samples. Each stroke: samples as rows of `fields`; x/y in CSS px of the writing surface (y down), t in ms since the page\'s timeOrigin, pressure 0-1, tilt in degrees. surface.pxPerMm converts to millimetres.',
    settings: loadSettings(),
    progress: loadProgress(),
    count: attempts.length,
    attempts,
  };
}

/* Merge an export into this browser. Returns { added, skipped }. A newer
   version is refused rather than half-read. */
export async function importAll(doc) {
  if (!doc || doc.format !== EXPORT_FORMAT) throw new Error('not a /hand export (format field missing)');
  if (doc.version > EXPORT_VERSION) throw new Error(`export version ${doc.version} is newer than this page reads (${EXPORT_VERSION})`);
  const have = new Set((await listAttempts()).map((a) => a.id));
  let added = 0, skipped = 0;
  for (const a of doc.attempts || []) {
    if (!a || !a.id || have.has(a.id)) { skipped++; continue; }
    await putAttempt(a); added++;
  }
  const cur = loadSettings();
  if (!cur.calibrated && doc.settings && doc.settings.calibrated) saveSettings({ ...cur, ...doc.settings });
  saveProgress(rebuildProgress(await listAttempts()));
  return { added, skipped };
}

export function newId() {
  if (globalThis.crypto && crypto.randomUUID) return crypto.randomUUID();
  return `a-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
