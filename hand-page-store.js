/* hand-page-store.js — where /hand#/page keeps its sessions: a database of its
   own, 'em-hand-page'. Fully offline, like the rest.

   WHY NOT WITH THE ATTEMPTS. Everything filed in 'em-hand' is read as a letter
   by something: the catalogue, the chooser's measure of her hand, the learning
   that cuts her words. A page is not evidence about any letter, so it is kept
   where none of them look. Being a second database also leaves the first one's
   version alone: an older copy of the page still opens it.

   A session: { id, createdAt, textId, text, stages: [stage, …], unfinished? }.
   A stage is one written page: its raw samples (each once, hand-samples.js), the
   surface it was written on, the lines asked for, and what hand-page.js read off
   it (`read`, which is derived: a page whose reading is older is read again).
   `unfinished` holds ink of a stage that was never finished, when its session
   was given up for a new one. It is kept and exported, and read by nothing. */

import { withoutRepeats, strokesOut } from './hand-samples.js';

const DB = 'em-hand-page', STORE = 'sessions';
let dbp = null, memory = null;
function open() {
  dbp ||= new Promise((resolve) => {
    const none = () => { memory = new Map(); resolve(null); };
    let req;
    try { req = indexedDB.open(DB, 1); } catch { none(); return; }
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = none;
  });
  return dbp;
}
function run(db, mode, fn) {
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode), r = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(r.result);
    t.onerror = t.onabort = () => reject(t.error);
  });
}
const tidy = (s) => ({ ...s, stages: (s.stages || []).map(withoutRepeats), ...(s.unfinished ? { unfinished: s.unfinished.map(withoutRepeats) } : {}) });
export async function putSession(s) {
  const rec = tidy(s), db = await open();
  if (db) await run(db, 'readwrite', (o) => o.put(rec)); else memory.set(rec.id, rec);
}
export async function getSession(id) {
  const db = await open();
  return (db ? await run(db, 'readonly', (o) => o.get(id)) : memory.get(id)) || null;
}
export async function listSessions() {
  const db = await open(), all = db ? await run(db, 'readonly', (o) => o.getAll()) : [...memory.values()];
  return all.sort((a, b) => a.createdAt - b.createdAt);
}
/* For the one export file: the sessions, with the raw pen stream where it is asked for. */
export async function exportSessions(raw = false) {
  const out = (x) => ({ ...x, strokes: strokesOut(x.strokes, raw) });
  return (await listSessions()).map((s) => ({ ...s, stages: s.stages.map(out), ...(s.unfinished ? { unfinished: s.unfinished.map(out) } : {}) }));
}
/* From an export, by id: one already here is kept as it is. → { added, skipped, invalid } */
export async function importSessions(list) {
  const have = new Set((await listSessions()).map((s) => s.id)), n = { added: 0, skipped: 0, invalid: 0 };
  for (const s of Array.isArray(list) ? list : []) {
    if (!s || typeof s.id !== 'string' || !Array.isArray(s.stages) || !s.stages.every((x) => x && Array.isArray(x.strokes) && x.surface)) n.invalid++;
    else if (have.has(s.id)) n.skipped++;
    else { await putSession(s); have.add(s.id); n.added++; }
  }
  return n;
}
