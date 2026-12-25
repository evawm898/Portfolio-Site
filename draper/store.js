/* draper/store.js — the projects on this device (IndexedDB, "draper").

   PRIVATE, all of it: it lives in this browser and in files the user exports, nowhere else (tools/draper/PLAN.md, privacy).
   Two stores: `projects`, one record each without its pictures, and `images`, the bytes, under [project id, reference id].
   A browser that keeps nothing still works until the page closes; `lasting` is then false and the page says so. */
const asked = (r) => new Promise((yes, no) => { r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); });
const done = (t) => new Promise((yes, no) => { t.oncomplete = () => yes(); t.onerror = t.onabort = () => no(t.error || new Error('not saved')); });
const PICTURES = (id) => IDBKeyRange.bound([id], [id, []]);

export class Store {
  static async open(name = 'draper') {
    const it = new Store(); it.db = null; it.mem = { projects: new Map(), images: new Map() };
    try {
      const r = indexedDB.open(name, 1); r.onupgradeneeded = () => { r.result.createObjectStore('projects', { keyPath: 'id' }); r.result.createObjectStore('images', { keyPath: ['project', 'id'] }); r.result.createObjectStore('page'); };
      it.db = await Promise.race([asked(r), new Promise((_, no) => { setTimeout(() => no(new Error('no answer')), 4000); })]); it.db.onversionchange = () => it.db.close();
    } catch { it.db = null; }
    return it;
  }
  get lasting() { return !!this.db; }

  async all() { return this.db ? asked(this.db.transaction('projects').objectStore('projects').getAll()) : [...this.mem.projects.values()].map((p) => structuredClone(p)); }
  async get(id) { return this.db ? asked(this.db.transaction('projects').objectStore('projects').get(id)) : structuredClone(this.mem.projects.get(id)); }
  /* The project, and the pictures that are new to it, in one transaction: either all of it is there afterwards or none. */
  async put(project, images = new Map()) {
    if (!this.db) { this.mem.projects.set(project.id, structuredClone(project)); for (const [id, bytes] of images) this.mem.images.set(`${project.id}/${id}`, bytes); return; }
    const t = this.db.transaction(['projects', 'images'], 'readwrite'); t.objectStore('projects').put(project);
    // bytes, not a Blob: Safari has lost Blobs kept in IndexedDB
    for (const [id, bytes] of images) t.objectStore('images').put({ project: project.id, id, bytes: bytes.slice().buffer }); await done(t);
  }
  async images(id) {
    if (!this.db) return new Map([...this.mem.images].filter(([k]) => k.startsWith(`${id}/`)).map(([k, v]) => [k.slice(id.length + 1), v]));
    return new Map((await asked(this.db.transaction('images').objectStore('images').getAll(PICTURES(id)))).map((r) => [r.id, new Uint8Array(r.bytes)]));
  }
  async dropImage(id, ref) { if (!this.db) { this.mem.images.delete(`${id}/${ref}`); return; } const t = this.db.transaction('images', 'readwrite'); t.objectStore('images').delete([id, ref]); await done(t); }
  async remove(id) {
    if (!this.db) { this.mem.projects.delete(id); for (const k of [...this.mem.images.keys()]) if (k.startsWith(`${id}/`)) this.mem.images.delete(k); return; }
    const t = this.db.transaction(['projects', 'images'], 'readwrite'); t.objectStore('projects').delete(id); t.objectStore('images').delete(PICTURES(id)); await done(t);
  }
  /* which project was open last */
  async last(id) { if (!this.db) return null; const t = this.db.transaction('page', id === undefined ? 'readonly' : 'readwrite'), s = t.objectStore('page'); if (id === undefined) return asked(s.get('last')); s.put(id, 'last'); return done(t); }
}

/* The user's own fabric cards from /draper-sim, on the same device. Looks only if that page has been used here: opening a
   database that is not there would make an empty one. */
export async function simCards() {
  try {
    if (!indexedDB.databases || !(await indexedDB.databases()).some((d) => d.name === 'draper-sim')) return [];
    const db = await asked(indexedDB.open('draper-sim')); if (!db.objectStoreNames.contains('cards')) { db.close(); return []; } const list = await asked(db.transaction('cards').objectStore('cards').getAll()); db.close(); return list.map((r) => r.card);
  } catch { return []; }
}

/* Whether the browser has promised to keep what is stored here. true: it will; false: it may clear it; null: it does not say. */
export const keeping = {
  async promised() { try { return navigator.storage && navigator.storage.persisted ? await navigator.storage.persisted() : null; } catch { return null; } },
  async ask() { try { return navigator.storage && navigator.storage.persist ? await navigator.storage.persist() : null; } catch { return null; } },
};

/* One project, one tab that may change it. The first tab to open a project holds a lock on its id (Web Locks, which never
   leave the browser); a tab that finds the lock held is read-only, and `freed(id)` is called once the holder has gone.
   Where there are no locks, the holder writes the time under the project's id every two seconds instead, and a tab that
   finds a fresh one is read-only until it grows stale. */
const LOCK = (id) => `draper.project.${id}`, BEAT = (id) => `draper.tab.${id}`, pause = (ms) => new Promise((r) => { setTimeout(r, ms); });
export const BEAT_MS = 2000, STALE_MS = 5000, AGAIN_MS = 250, SETTLE_MS = 1500;
export class Tabs {
  constructor(freed = () => {}) { this.freed = freed; this.me = Math.random().toString(36).slice(2); this.turn = 0; this.release = null; this.wait = null; this.timer = null; this.id = null; addEventListener('pagehide', () => this.drop()); }
  get locks() { try { return navigator.locks && navigator.locks.request ? navigator.locks : null; } catch { return null; } }
  /* true: this tab may change the project. false: another tab has it. */
  async claim(id) {
    this.drop(); const turn = ++this.turn; this.id = id; if (!this.locks) return this.claimBeat(id);
    const tryOnce = () => new Promise((answer) => { this.locks.request(LOCK(id), { ifAvailable: true }, (lock) => { if (!lock) { answer(false); return undefined; } if (turn !== this.turn) { answer(false); return undefined; } return new Promise((free) => { this.release = free; answer(true); }); }).catch(() => answer(true)); });
    let got = await tryOnce(); if (!got && turn === this.turn) { await pause(AGAIN_MS); if (turn === this.turn) got = await tryOnce(); }   // a tab that is reloading lets go and takes hold again
    if (!got && turn === this.turn) this.watch(id);
    return got;
  }
  /* Is the project open in a tab other than this one? */
  async busy(id) {
    if (id === this.id && (this.release || this.timer)) return false;
    if (!this.locks) { const b = this.beat(id); return !!b && b.tab !== this.me && Date.now() - b.t < STALE_MS; }
    try { return (await this.locks.query()).held.some((l) => l.name === LOCK(id)); } catch { return false; }
  }
  watch(id) {
    const stop = new AbortController(), mine = () => this.wait === stop; this.wait = stop;
    this.locks.request(LOCK(id), { signal: stop.signal }, () => {}).then(async () => { if (!mine()) return; await pause(SETTLE_MS); if (!mine()) return; let held = false; try { held = (await this.locks.query()).held.some((l) => l.name === LOCK(id)); } catch { /* taken as free */ } if (!mine()) return; if (held) this.watch(id); else { this.wait = null; this.freed(id); } }, () => {});
  }
  drop() { this.turn++; if (this.release) this.release(); this.release = null; if (this.wait) { const w = this.wait; this.wait = null; w.abort(); } if (this.timer) { clearInterval(this.timer); this.timer = null; if (this.holding) { try { const b = this.beat(this.id); if (b && b.tab === this.me) localStorage.removeItem(BEAT(this.id)); } catch { /* nothing to take away */ } } } this.holding = false; this.id = null; }
  /* without locks */
  beat(id) { try { return JSON.parse(localStorage.getItem(BEAT(id))); } catch { return null; } }
  claimBeat(id) {
    const other = () => { const b = this.beat(id); return !!b && b.tab !== this.me && Date.now() - b.t < STALE_MS; }, write = () => { try { localStorage.setItem(BEAT(id), JSON.stringify({ tab: this.me, t: Date.now() })); } catch { /* a browser that keeps nothing has nothing to guard */ } };
    if (other()) { this.timer = setInterval(() => { if (!other()) { clearInterval(this.timer); this.timer = null; this.freed(id); } }, BEAT_MS); return false; }
    write(); this.holding = true; this.timer = setInterval(write, BEAT_MS); return true;
  }
}
