/* hand-recut.js — cuts her stored words into letters, in a WORKER: its own
   thread, so the page hears the pencil while it works. Read
   docs/hand-cut-rebuild-plan.md ("Off the page's thread") first.

   Lining a word up takes up to a second or two, and her whole library several
   times that. On the page's own thread the first strokes after opening /hand
   were not heard at all (Dec 28), so hand.js never cuts while a worker can.

   It reads the specimens and attempts from storage itself, works out the
   templates, cuts every word whose stored cut is not current, and stores each
   (only the cut moves, never the ink). Asked { n, fresh }, it answers
   { n, done, of } as it goes and last { n, cut, letters }: how many were cut, and
   the widths of her letters written alone (what cutReport reads). `fresh` works
   the templates out again.

   `recutAll` is the whole of it and runs anywhere: hand.js calls it directly
   where no worker can (a browser without one, storage that is this page's
   memory). */

import * as store from './hand-store.js';
import { isWordSpecimen, isCurrentCut, withCuts } from './hand-cut.js';
import { templatesOf } from './hand-templates.js';

let templates = null;
export async function recutAll({ fresh = false, each = null } = {}) {
  const all = await store.listSpecimens(), words = all.filter(isWordSpecimen);
  if (fresh || !templates) templates = words.length ? templatesOf(all, await store.listAttempts()) : null;
  const tpl = templates, stale = tpl ? words.filter((sp) => !isCurrentCut(sp, tpl)) : [];
  let cut = 0;
  for (const sp of stale) {
    if (each) await each(cut, stale.length);
    const c = withCuts(sp, tpl);
    try { await store.putSpecimen(c); } catch { continue; }   // cut again on the next open
    cut++;
  }
  return { cut, letters: tpl && new Map([...tpl.letters].map(([ch, t]) => [ch, { width: t.width, n: t.n }])) };
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = async ({ data: { n, fresh } }) => {
    try {
      // storage the worker cannot open is not the page's: say so, and let the page do it
      if (await store.storageKind() !== 'indexeddb') throw new Error('no storage in the worker');
      self.postMessage({ n, ...(await recutAll({ fresh, each: (done, of) => self.postMessage({ n, done, of }) })) });
    } catch (e) { self.postMessage({ n, error: String((e && e.message) || e) }); }
  };
}
