/* draper/sim/library.js — what this device keeps: the user's own fabric cards, and the materials tuned for them.

   PRIVATE, all of it. It lives in this browser (IndexedDB) and in files the user exports, nowhere else. Nothing on this page
   may send anything: the page forbids its own connections (the policy at the top of draper-sim.html), and the gate goes
   through these files for any way out (tools/draper/verify-sim.mjs, V). The rule is in tools/draper/SIM-PLAN.md.

   A browser that keeps nothing, as in private browsing, still works: `lasting` is false and everything goes when the page does. */
import { CARDS, cardKey } from './card.js';

const asked = (r) => new Promise((yes, no) => { r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); });

export class Library {
  /* engine: which engine tuned the results. Those of an earlier one are thrown away. */
  static async open(engine, name = 'draper-sim') {
    const it = new Library(); it.engine = engine; it.db = null; it.cards = []; it.tuned = new Map();
    try {
      const r = indexedDB.open(name, 1); r.onupgradeneeded = () => { r.result.createObjectStore('cards', { keyPath: 'id' }); r.result.createObjectStore('tuned', { keyPath: 'at' }); };
      it.db = await Promise.race([asked(r), new Promise((_, no) => { setTimeout(() => no(new Error('no answer')), 3000); })]); const s = it.db.transaction(['cards', 'tuned']), [cards, tuned] = await Promise.all([asked(s.objectStore('cards').getAll()), asked(s.objectStore('tuned').getAll())]);
      it.cards = cards.sort((a, b) => a.added - b.added); const old = tuned.filter((t) => t.engine !== engine); for (const t of tuned) if (t.engine === engine) it.tuned.set(t.at, t.result); if (old.length) await it.write('tuned', (o) => { for (const t of old) o.delete(t.at); });
    } catch { it.db = null; }
    await it.prune(); return it;
  }
  get lasting() { return !!this.db; }
  async write(store, work) { if (!this.db) return; try { const t = this.db.transaction(store, 'readwrite'); work(t.objectStore(store)); await new Promise((yes, no) => { t.oncomplete = yes; t.onerror = t.onabort = () => no(t.error); }); } catch { this.db = null; } }

  /* a new card, or a changed one under its old id */
  async save(card, id = `own-${Date.now().toString(36)}-${this.cards.length}`) {
    const was = this.cards.findIndex((c) => c.id === id), entry = { id, card, added: was < 0 ? Date.now() : this.cards[was].added }; if (was < 0) this.cards.push(entry); else this.cards[was] = entry;
    await this.write('cards', (o) => o.put(entry)); await this.prune(); return entry;
  }
  async remove(id) { this.cards = this.cards.filter((c) => c.id !== id); await this.write('cards', (o) => o.delete(id)); await this.prune(); }
  /* what was tuned for a card goes with it: a result holds the card's numbers */
  async prune() {
    const keys = new Set([...CARDS, ...this.cards.map((c) => c.card)].map(cardKey)), gone = [...this.tuned].filter(([, r]) => !keys.has(r.key)).map(([at]) => at);
    for (const at of gone) this.tuned.delete(at); if (gone.length) await this.write('tuned', (o) => { for (const at of gone) o.delete(at); });
  }

  find(key, h) { return this.tuned.get(`${h} ${key}`) ?? null; }
  async keep(result) { const at = `${result.h} ${result.key}`; this.tuned.set(at, result); await this.write('tuned', (o) => o.put({ at, engine: this.engine, result })); }
}
