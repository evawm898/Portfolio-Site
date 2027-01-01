/* hand-store.js — /hand's storage. Fully offline: no network, no backend.

   IndexedDB holds the attempts — every raw sample of every stroke, which gets
   large. localStorage holds the small things: settings, and the progress
   summary (best per drill, attempts), which is DERIVED from the attempts and
   can always be rebuilt from them (an import does exactly that).

   Export writes everything as one JSON file so nothing is trapped in one
   browser; import merges by attempt id (an attempt already here is kept, never
   doubled). */

import { withoutRepeats, strokesOut, rawKept } from './hand-samples.js';
import { marked, dropPicks, joinDropped } from './hand-quarantine.js';

/* THE ONE DOOR. Every record goes in and comes out through `tidy`: pen samples handed over twice are left out
   (hand-samples.js; the stream as it came can still be rebuilt), and a sheet that does not hold its letter carries the
   mark (hand-quarantine.js). A record stored before either is put right as it is read. */
const tidy = (rec) => (rec && typeof rec.promptId === 'string' ? marked(withoutRepeats(rec)) : withoutRepeats(rec));

const DB = 'em-hand';
const DB_VERSION = 2;          // 2: adds the specimens store (capture mode)
const STORE = 'attempts';
const SPECIMENS = 'specimens';
const SETTINGS_KEY = 'hand.settings.v1';
const PROGRESS_KEY = 'hand.progress.v1';
/* The progress summary's own shape. 2: kept per scoring version (byVersion);
   an older summary is rebuilt from the attempts (it is derived, so nothing is
   lost). */
export const PROGRESS_SCHEMA = 2;

export const DEFAULT_SETTINGS = {
  /* pxPerMm is the scale in use on the CURRENT SCREEN and calibrated whether
     that screen was itself measured, projected by the page from `calibrations`
     (one per screen key). Not measured, the scale is another screen's, or a
     guess — hand-device.js calibrationFor says which, and every record keeps it. */
  pxPerMm: 96 / 25.4,     // a guess until calibrated; never trusted for a real hand
  calibrated: false,
  // calibrations: { [screenKey]: { pxPerMm, at, screen: { w, h, dpr } } } — absent until the page adopts or saves one
  screenRoles: {},        // { [screenKey]: 'outer' | 'inner' } — set on /hand#/diag, wins over the measured guess
  xHeightMm: 4,
  inkWidthMm: 0.5,        // the 0.5 mm gel pen: monoline, no contrast
  allowFinger: false,     // testing only: lets touch / mouse write
  threshold: 70,          // a lesson counts as passed at this score (never a hard gate)
  signatureLimitMs: null, // L9: set by calibration (the median of the first session's signatures), never guessed
  signatureCalibratedAt: null,
  dailyTarget: 3,         // scored attempts a day that keep the streak going (Eva's to tune)
  variantForms: {},       // { [letter]: total forms } — what she said while the isolated forms were captured
  wordsStruck: [],        // /hand#/capture: words she would never write, never proposed
  wordsAdded: [],         // … and words of her own beyond hand-words.js
  creases: {},            // /hand#/fold: { [screenKey]: { landscape, portrait } } — where she put the line on the crease (hand-device.js)
  wordSession: null,      // … the list being written: { at, words: [text, …] }
  targetPicks: {},        // /hand#/choose: { [letter]: spec entry } — the pick and its regularised parameters
  targetSlots: {},        // … { [letter]: { [slot key]: spec entry | { main: true } } } — a form for one context slot (hand-slots.js); every other slot is targetPicks' form
  targetDropped: [],      // … the picks taken back, whole, each with `why` and `droppedAt` (hand-quarantine.js)
  formSeeds: {},          // … { [letter]: [glyph names] } — the examples she tapped, one for each form in her words; [] for one form
  exportRaw: false,       // exports: also the pen stream as the phone sent it, copies and all
  fold: 'whole',          // the canvas: 'whole' window, or one side of the crease ('first' | 'second')
  foldV: 2,
  keySeen: false,
};

function lsGet(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(key)); return v && typeof v === 'object' ? v : fallback; } catch { return fallback; }
}
function lsSet(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } }

/* Two browsers' context slots (hand-slots.js), slot by slot; `mine` is kept where both have one. */
export function joinSlots(theirs, mine) {
  const out = {};
  for (const ch of new Set([...Object.keys(theirs || {}), ...Object.keys(mine || {})])) out[ch] = { ...((theirs || {})[ch] || {}), ...((mine || {})[ch] || {}) };
  return out;
}
export function loadSettings() {
  const s = { ...DEFAULT_SETTINGS, ...lsGet(SETTINGS_KEY, {}) };
  delete s.signatureLimitS;   // the old guessed limit (a slider, 3 s): retired; calibration sets the limit
  // 'second' was the old DEFAULT (half the screen), not a choice: the canvas takes the whole window now (Dec 22)
  const had = lsGet(SETTINGS_KEY, {});
  if (had.foldV !== 2 && s.fold === 'second') s.fold = 'whole';
  s.foldV = 2;
  const kept = dropPicks(s);                      // the picks made from sheets that do not hold their letter
  if (kept !== s) { Object.assign(s, kept); saveSettings(s); }
  if (!['whole', 'first', 'second'].includes(s.fold)) s.fold = 'whole';
  return s;
}
export function saveSettings(s) { return lsSet(SETTINGS_KEY, s); }
export function loadProgress() { return lsGet(PROGRESS_KEY, { schema: PROGRESS_SCHEMA, drills: {} }); }
export function progressIsCurrent(p) { return !!p && p.schema === PROGRESS_SCHEMA; }
export function saveProgress(p) { return lsSet(PROGRESS_KEY, p); }

/* The version an attempt was scored under: its stamp, or 0 for one stored
   before stamping existed. */
export function versionOf(attempt) { return Number.isInteger(attempt && attempt.scoringVersion) ? attempt.scoringVersion : 0; }

/* Fold one scored attempt into the summary. Everything is kept PER SCORING
   VERSION (byVersion[v]): a best under one engine is never compared with a
   score under another. The drill's top-level best / attempts / last are the
   CURRENT version's (`current`, the engine on this page) — an older version's
   numbers are only ever shown labelled with their version. */
export function recordProgress(progress, attempt, current) {
  const key = attempt.drillKey;
  const v = versionOf(attempt);
  const d = progress.drills[key] || { byVersion: {} };
  const b = d.byVersion[v] || { best: null, attempts: 0, last: null, lastAt: null, history: [] };
  b.attempts += 1;
  const h = attempt.scores && attempt.scores.headline;
  if (h != null && (b.best == null || h > b.best)) b.best = h;
  b.last = h;
  b.lastAt = attempt.createdAt;
  b.history = [...b.history, { at: attempt.createdAt, headline: h, metrics: compactMetrics(attempt.scores) }].slice(-200);
  d.byVersion[v] = b;
  const cur = d.byVersion[current] || { best: null, attempts: 0, last: null, lastAt: null };
  d.best = cur.best; d.attempts = cur.attempts; d.last = cur.last; d.lastAt = cur.lastAt;
  d.earlier = Object.keys(d.byVersion).map(Number).filter((x) => x !== current).sort((x, y) => x - y)
    .map((x) => ({ version: x, attempts: d.byVersion[x].attempts, best: d.byVersion[x].best }));
  progress.drills[key] = d;
  progress.schema = PROGRESS_SCHEMA;
  progress.version = current;
  return progress;
}
export function compactMetrics(scores) {
  if (!scores || !scores.metrics) return {};
  const out = {};
  for (const [k, m] of Object.entries(scores.metrics)) out[k] = m.score;
  return out;
}
export function rebuildProgress(attempts, current) {
  const p = { schema: PROGRESS_SCHEMA, version: current, drills: {} };
  for (const a of [...attempts].sort((x, y) => x.createdAt - y.createdAt)) recordProgress(p, a, current);
  return p;
}

/* ---------------------------------------------------------------- IndexedDB */

let dbp = null;
let memory = null;  // fallback when IndexedDB is unavailable (some private modes)
let memorySpecimens = null;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve) => {
    let req;
    try { req = indexedDB.open(DB, DB_VERSION); } catch { memory = new Map(); memorySpecimens = new Map(); resolve(null); return; }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const s = db.createObjectStore(STORE, { keyPath: 'id' });
        s.createIndex('drillKey', 'drillKey', { unique: false });
      }
      if (!db.objectStoreNames.contains(SPECIMENS)) {
        const s = db.createObjectStore(SPECIMENS, { keyPath: 'id' });
        s.createIndex('promptId', 'promptId', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { memory = new Map(); memorySpecimens = new Map(); resolve(null); };
  });
  return dbp;
}
export async function storageKind() { const db = await open(); return db ? 'indexeddb' : 'memory'; }

function tx(db, mode, fn, name = STORE) {
  return new Promise((resolve, reject) => {
    const t = db.transaction(name, mode);
    const store = t.objectStore(name);
    let result;
    Promise.resolve(fn(store)).then((r) => { result = r; });
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}
function reqP(r) { return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }

export async function putAttempt(rec) {
  const a = tidy(rec);
  const db = await open();
  if (!db) { memory.set(a.id, a); return; }
  await tx(db, 'readwrite', (s) => { s.put(a); });
}
export async function getAttempt(id) {
  const db = await open();
  return tidy(db ? await tx(db, 'readonly', (s) => reqP(s.get(id))) : memory.get(id)) || null;
}
export async function listAttempts(drillKey) {
  const db = await open();
  const all = db ? await tx(db, 'readonly', (s) => reqP(drillKey ? s.index('drillKey').getAll(drillKey) : s.getAll()))
    : [...memory.values()].filter((a) => !drillKey || a.drillKey === drillKey);
  return (all || []).map(tidy).sort((x, y) => x.createdAt - y.createdAt);
}
export async function clearAll() {
  const db = await open();
  if (!db) memory.clear(); else await tx(db, 'readwrite', (s) => { s.clear(); });
  try { localStorage.removeItem(PROGRESS_KEY); } catch { /* ignore */ }
}

/* ---------------------------------------------------- specimens (capture mode)
   Raw writing kept for the font: never scored, never folded into progress. */
export async function putSpecimen(sp) {
  const db = await open();
  const rec = tidy(sp);
  if (!db) { memorySpecimens.set(sp.id, rec); return; }
  await tx(db, 'readwrite', (s) => { s.put(rec); }, SPECIMENS);
}
/* Read, change and write one specimen in a single transaction, so two writers (the page and the cutting worker) never lose
   each other's change. `fn` gives the new record, or null to leave it. → what is stored now. */
export async function changeSpecimen(id, fn) {
  const db = await open();
  if (!db) { const cur = memorySpecimens.get(id), next = cur ? fn(tidy(cur)) : null; if (next) memorySpecimens.set(id, next); return next || cur || null; }
  return new Promise((resolve, reject) => {
    const t = db.transaction(SPECIMENS, 'readwrite'), s = t.objectStore(SPECIMENS), r = s.get(id);
    let out = null;
    r.onsuccess = () => { out = r.result ? tidy(r.result) : null; const next = out ? fn(out) : null; if (next) { out = next; s.put(next); } };
    t.oncomplete = () => resolve(out);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}
export async function listSpecimens(promptId) {
  const db = await open();
  const all = db ? await tx(db, 'readonly', (s) => reqP(promptId ? s.index('promptId').getAll(promptId) : s.getAll()), SPECIMENS)
    : [...memorySpecimens.values()].filter((x) => !promptId || x.promptId === promptId);
  return (all || []).map(tidy).sort((a, b) => a.createdAt - b.createdAt);
}
/* Write back every stored specimen that `tidy` puts right, once, so what is kept is what is read. → how many. */
export async function settleSpecimens() {
  const db = await open();
  const stored = db ? await tx(db, 'readonly', (s) => reqP(s.getAll()), SPECIMENS) : [...memorySpecimens.values()];
  const todo = (stored || []).filter((sp) => tidy(sp) !== sp).map((sp) => sp.id);
  for (const id of todo) await changeSpecimen(id, (now) => now);
  return todo.length;
}
export async function deleteSpecimen(id) {
  const db = await open();
  if (!db) { memorySpecimens.delete(id); return; }
  await tx(db, 'readwrite', (s) => { s.delete(id); }, SPECIMENS);
}

/* ------------------------------------------------------------ export/import */

export const EXPORT_FORMAT = 'em-hand';
/* The full-data export. Version 2 adds the capture SPECIMENS (the stored
   records, raw samples and all) and the scoring version of the page that wrote
   it. A version-1 file still reads (it has no specimens). A newer version is
   refused whole, never half-read. Attempts and specimens keep their own fields
   verbatim through a round trip — in particular an attempt's scoringVersion
   stamp, or its absence: an import never re-stamps. */
export const EXPORT_VERSION = 2;

export async function exportAll(scoringVersion = null, { raw = false } = {}) {
  const attempts = await listAttempts();
  const specimens = await listSpecimens();
  const out = (r) => ({ ...r, strokes: strokesOut(r.strokes, raw) });
  return {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    // where "a day" is: the catalogue counts days by local midnight, and a file read elsewhere needs the writer's zone
    timeZone: (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || null; } catch { return null; } })(),
    scoringVersion,
    rawStream: raw,
    ...(raw ? { rawStreamLost: [...attempts, ...specimens].filter((r) => !rawKept(r)).length } : {}),
    note: 'Pen samples, unsmoothed, each once: `repeats` on a record says how many copies of samples the device sent were left out. With rawStream true a stroke that had any also carries rawSamples, the stream as it came (rawStreamLost: records whose copies were dropped before they were kept). A specimen marked `unusable` does not hold the letter it is filed under. Each stroke: samples as rows of `fields`; x/y in CSS px of the writing surface (y down), t in ms since the page\'s timeOrigin, pressure 0-1 (a record whose pressureSupported is false came from a pen with no pressure sensing: its pressure column is the browser\'s constant, not data), tilt in degrees. surface.pxPerMm converts to millimetres. attempts are scored drills (scoringVersion absent = before the stamp, v0); specimens are capture-mode writing, never scored.',
    settings: loadSettings(),
    progress: loadProgress(),
    count: attempts.length,
    attempts: attempts.map(out),
    specimenCount: specimens.length,
    specimens: specimens.map(out),
  };
}

const looksLikeRecord = (r) => r && typeof r.id === 'string' && Array.isArray(r.strokes);

/* Merge an export into this browser, by id: a record already here is kept as
   it is (skipped), a new one added verbatim. Settings are taken only where
   this browser is not calibrated yet (calibration belongs to a screen).
   Returns { added, skipped, specimensAdded, specimensSkipped, invalid }. */
export async function importAll(doc, current) {
  if (!doc || doc.format !== EXPORT_FORMAT) throw new Error('not a /hand export (format field missing)');
  if (!(doc.version <= EXPORT_VERSION)) throw new Error(`export version ${doc.version} is newer than this page reads (${EXPORT_VERSION})`);
  if (!Array.isArray(doc.attempts)) throw new Error('the export has no attempts list');
  let added = 0, skipped = 0, specimensAdded = 0, specimensSkipped = 0, invalid = 0;
  const have = new Set((await listAttempts()).map((a) => a.id));
  for (const a of doc.attempts) {
    if (!looksLikeRecord(a) || typeof a.drillKey !== 'string') { invalid++; continue; }
    if (have.has(a.id)) { skipped++; continue; }
    await putAttempt(a); have.add(a.id); added++;
  }
  const haveSp = new Set((await listSpecimens()).map((x) => x.id)), name = (c) => [...c.strokes].sort((a, b) => a - b).join();
  for (const sp of doc.specimens || []) {
    if (!looksLikeRecord(sp) || typeof sp.promptId !== 'string') { invalid++; continue; }
    if (haveSp.has(sp.id)) {
      specimensSkipped++;
      // her corrections of its cuts are hers wherever she made them: the ones missing here are taken
      if (Array.isArray(sp.cuts) && sp.cuts.length) await changeSpecimen(sp.id, (now) => { const had = new Set((now.cuts || []).map(name)), add = sp.cuts.filter((c) => c && Array.isArray(c.strokes) && !had.has(name(c))); return add.length ? { ...now, cuts: [...(now.cuts || []), ...add] } : null; });
      continue;
    }
    await putSpecimen(sp); haveSp.add(sp.id); specimensAdded++;
  }
  /* Settings: a calibration belongs to a SCREEN, so calibrations are merged by
     screen key (one already here is kept). The other settings are taken only
     where this browser has calibrated nothing yet. A file from before screens
     were keyed carries one calibration with no screen named: it is not copied,
     since which screen it measured is unknown. */
  const cur = loadSettings();
  if (doc.settings && typeof doc.settings === 'object') {
    const mine = cur.calibrations || {};
    const theirs = doc.settings.calibrations && typeof doc.settings.calibrations === 'object' ? doc.settings.calibrations : {};
    const next = Object.keys(mine).length ? { ...cur } : { ...cur, ...doc.settings, pxPerMm: cur.pxPerMm, calibrated: cur.calibrated, fold: cur.fold, foldV: cur.foldV };
    next.calibrations = { ...theirs, ...mine };
    next.creases = { ...(doc.settings.creases || {}), ...(cur.creases || {}) };   // a screen's too
    next.screenRoles = { ...(doc.settings.screenRoles || {}), ...(cur.screenRoles || {}) };
    // the variant declarations and the target-hand picks are hers, not a screen's: merged by letter, this browser's kept
    next.variantForms = { ...(doc.settings.variantForms || {}), ...(cur.variantForms || {}) };
    next.targetPicks = { ...(doc.settings.targetPicks || {}), ...(cur.targetPicks || {}) };
    next.targetSlots = joinSlots(doc.settings.targetSlots, cur.targetSlots);
    next.formSeeds = { ...(doc.settings.formSeeds || {}), ...(cur.formSeeds || {}) };
    next.targetDropped = joinDropped(doc.settings.targetDropped, cur.targetDropped);
    // her words: both lists joined; the list being written stays this browser's
    const both = (k) => [...new Set([...(cur[k] || []), ...(Array.isArray(doc.settings[k]) ? doc.settings[k] : [])])];
    next.wordsStruck = both('wordsStruck'); next.wordsAdded = both('wordsAdded'); next.wordSession = cur.wordSession || null;
    saveSettings(dropPicks(next));                // a file from before may bring them back
  }
  saveProgress(rebuildProgress(await listAttempts(), current));
  return { added, skipped, specimensAdded, specimensSkipped, invalid };
}

export function newId() {
  if (globalThis.crypto && crypto.randomUUID) return crypto.randomUUID();
  return `a-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
