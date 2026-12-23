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
