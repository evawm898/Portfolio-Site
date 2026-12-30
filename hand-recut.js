/* hand-recut.js — learns her letters from her words and cuts the words into
   them, in a WORKER: its own thread, so the page hears the pencil while it
   works. Read docs/hand-cut-3-plan.md first.

   Learning takes tens of seconds on a real library and cutting it as long
   again; on the page's own thread the pencil would not be heard (Dec 28). So
   hand.js never learns or cuts while a worker can.

   Asked { n, models, learn, session }, it answers { n, what, done, of } as it goes and
   last { n, cut, alone, models }: how many specimens were cut, the widths of
   her letters written alone (what cutReport reads), and the models when they
   are new ones, for the page to keep. `models` are the ones the page kept
   (packed). They are learned again only when the page allows it (`learn`) and
   they are out of date (stillGood): while a list is being written (`session`,
   settings.wordSession), once a letter has grown by half; otherwise whenever
   there is a word they were not learned from, so what she chooses between was
   cut with everything she has written.

   It reads and writes storage itself. Only the cut of a specimen moves, never
   the ink; and a cut made while she was correcting that word is thrown away
   (store.changeSpecimen), so her correction always wins.

   `recutAll` is the whole of it and runs anywhere: hand.js calls it directly
   where no worker can (a browser without one, storage that is this page's
   memory). */

import * as store from './hand-store.js';
import { isWordSpecimen, isCurrentCut, withCuts } from './hand-cut.js';
import { learnModels, basisOf, stillGood, packModels, unpackModels } from './hand-models.js';
import { widthsAlone } from './hand-alone.js';

let kept = null;                                   // the models in use, unpacked
let alone = { key: null, widths: null };
const LIST_LASTS = 12 * 3600e3;                    // a list left longer than this is not being written
export function beingWritten(session, words, now = Date.now()) {
  if (!session || !Array.isArray(session.words) || now - session.at > LIST_LASTS) return false;
  const done = new Set(words.filter((sp) => sp.createdAt >= session.at).map((sp) => sp.text));
  return session.words.some((w) => !done.has(w));
}
export async function recutAll({ models = null, learn = true, session = null, each = null } = {}) {
  const all = await store.listSpecimens(), words = all.filter(isWordSpecimen);
  const say = (what) => (each ? (done, of) => each(what, done, of) : null);
  if (models && (!kept || kept.key !== models.key)) kept = unpackModels(models) || kept;
  let fresh = null;
  if (words.length && (!kept || (learn && !stillGood(kept.basis, basisOf(words), !beingWritten(session, words))))) { kept = await learnModels(words, { each: say('learning') }); fresh = packModels(kept); }
  const stale = kept ? words.filter((sp) => !isCurrentCut(sp, kept)) : [];
  let cut = 0;
  for (const sp of stale) {
    if (each) await each('cutting', cut, stale.length);
    const c = withCuts(sp, kept), mine = JSON.stringify(sp.cuts || []);
    try {
      await store.changeSpecimen(sp.id, (now) => {
        if (JSON.stringify(now.cuts || []) !== mine) return null;      // corrected meanwhile: cut again next time
        const { cutTemplates, ...rest } = now;
        return { ...rest, glyphs: c.glyphs, cutVersion: c.cutVersion, cutModels: c.cutModels };
      });
    } catch { continue; }                                              // cut again on the next open
    cut++;
  }
  const attempts = await store.listAttempts(), key = `${kept && kept.key}/${all.length - words.length}/${attempts.length}`;
  if (alone.key !== key) alone = { key, widths: widthsAlone({ specimens: all, attempts }, kept) };
  return { cut, alone: alone.widths, models: fresh };
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = async ({ data: { n, models, learn, session } }) => {
    try {
      // storage the worker cannot open is not the page's: say so, and let the page do it
      if (await store.storageKind() !== 'indexeddb') throw new Error('no storage in the worker');
      self.postMessage({ n, ...(await recutAll({ models, learn, session, each: (what, done, of) => self.postMessage({ n, what, done, of }) })) });
    } catch (e) { self.postMessage({ n, error: String((e && e.message) || e) }); }
  };
}
