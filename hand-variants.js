/* hand-variants.js — /hand variant capture (Phase B1 of the target hand) and
   the coverage report (B4). Pure: no DOM, no storage. Read
   docs/hand-target-hand.md first.

   VARIANT CAPTURE. Eva produces her variants deliberately instead of waiting
   for the catalogue's clustering to find them. Per letter (lowercase a–z, then
   capitals A–Z): variant A, "write your a"; variant B, "write a different way
   you sometimes write a"; a third, C, if she has one. After A she can say the
   letter has only one form, after B that there is no third. Each capture is a
   specimen in the ordinary specimens store with `set: 'variants'` and
   `variant` — so every rep carries its variant id from capture, and both
   exports already hold it. The declarations are `settings.variantForms`
   ({ [letter]: total forms }).

   These captures are deliberate, so the catalogue keeps them apart from the
   natural writing (hand-catalogue.js `recordsOf`). */

import { specimenUnits } from './hand-capture.js';

export const VARIANT_SET = 'variants';
export const VARIANT_IDS = ['A', 'B', 'C'];
export const VARIANT_REPS = 6;
export const VARIANT_LETTERS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

/* Coverage bars (docs/hand-target-hand.md §B4; placements, Eva's to rule). */
export const THIN_UNDER = 6;      // fewer reps than this: too thin to judge
export const JUDGE_REPS = 12;     // at least this many …
export const JUDGE_SESSIONS = 2;  // … over at least this many sessions

const hex = (ch) => ch.codePointAt(0).toString(16);
export function variantPromptId(ch, v) { return `${VARIANT_SET}-${hex(ch)}-${v}`; }
export function variantAsk(ch, v) {
  if (v === 'A') return `write your ${ch}`;
  if (v === 'B') return `write a different way you sometimes write ${ch}`;
  return `write a third way you write ${ch}`;
}
/* The prompt the capture surface takes (hand-capture's prompt shape, plus the variant). */
export function variantPrompt(ch, v) {
  return { id: variantPromptId(ch, v), set: VARIANT_SET, text: ch, reps: VARIANT_REPS, variant: v, ask: variantAsk(ch, v) };
}
/* `variants-61-B` → { ch: 'a', v: 'B' }; anything else → null. */
export function parseVariantId(id) {
  const m = /^variants-([0-9a-f]+)-([ABC])$/.exec(String(id));
  if (!m) return null;
  const ch = String.fromCodePoint(parseInt(m[1], 16));
  return VARIANT_LETTERS.includes(ch) ? { ch, v: m[2] } : null;
}
export function isVariantSpecimen(sp) { return !!sp && (sp.set === VARIANT_SET || !!parseVariantId(sp.promptId)); }

/* The variant specimens by letter and variant: Map ch → Map v → [specimen]. */
export function byVariant(specimens) {
  const out = new Map();
  for (const sp of specimens) {
    const p = parseVariantId(sp.promptId);
    if (!p) continue;
    if (!out.has(p.ch)) out.set(p.ch, new Map());
    const m = out.get(p.ch);
    if (!m.has(p.v)) m.set(p.v, []);
    m.get(p.v).push(sp);
  }
  return out;
}

/* One letter's capture state. forms: the declared total (1, 2 or 3) or null. */
export function letterState(ch, specs, forms) {
  const has = (v) => !!(specs && specs.get(v) && specs.get(v).length);
  const declared = Number.isInteger(forms) ? forms : null;
  let next = null;
  if (!has('A')) next = 'A';
  else if (declared === 1) next = null;
  else if (!has('B')) next = 'B';
  else if (declared === 2) next = null;
  else if (!has('C')) next = 'C';
  const captured = VARIANT_IDS.filter(has);
  return { ch, captured, declared, next, done: next === null };
}

/* The queue: every letter's state, and the next step in sheet order. */
export function variantQueue(specimens, variantForms = {}) {
  const bv = byVariant(specimens);
  const letters = VARIANT_LETTERS.map((ch) => letterState(ch, bv.get(ch), variantForms[ch]));
  const first = letters.find((l) => !l.done) || null;
  return {
    letters,
    next: first ? { ch: first.ch, v: first.next, prompt: variantPrompt(first.ch, first.next) } : null,
    done: letters.filter((l) => l.done).length,
    lowerDone: letters.filter((l) => l.done && l.ch === l.ch.toLowerCase()).length,
    upperDone: letters.filter((l) => l.done && l.ch !== l.ch.toLowerCase()).length,
  };
}

/* What the writer may say after saving variant v of ch: { offer: 'single' | 'noThird' | null }. */
export function declarationAfter(v) { return v === 'A' ? 'single' : v === 'B' ? 'noThird' : null; }

/* A declaration applied to variantForms (returns a new object). */
export function declare(variantForms, ch, kind) {
  const out = { ...(variantForms || {}) };
  if (kind === 'single') out[ch] = 1;
  else if (kind === 'noThird') out[ch] = 2;
  else if (kind === 'undo') delete out[ch];
  return out;
}

/* ------------------------------------------------------------- coverage */

/* The judgement on n reps over s sessions. */
export function judge(n, sessions) {
  if (n < THIN_UNDER) return 'thin';
  if (n >= JUDGE_REPS && sessions >= JUDGE_SESSIONS) return 'judgeable';
  return 'provisional';
}
export const JUDGE_TEXT = {
  thin: `too thin to judge (under ${THIN_UNDER} reps)`,
  provisional: `provisional (${JUDGE_REPS} reps over ${JUDGE_SESSIONS} sessions to judge)`,
  judgeable: 'judgeable',
};

/* Reps per variant per letter. A rep is a repetition the segmentation found
   (not the count asked for); a session is one saved specimen. `unitsOf` is
   injected for speed in the page (it may be memoised); it defaults to
   hand-capture's own segmentation. */
export function variantCoverage(specimens, variantForms = {}, unitsOf = specimenUnits) {
  const bv = byVariant(specimens);
  const rows = [];
  for (const ch of VARIANT_LETTERS) {
    const m = bv.get(ch);
    const state = letterState(ch, m, variantForms[ch]);
    const variants = VARIANT_IDS.filter((v) => m && m.get(v)).map((v) => {
      const specs = m.get(v);
      const reps = specs.reduce((n, sp) => n + unitsOf(sp).length, 0);
      return { v, reps, sessions: specs.length, judge: judge(reps, specs.length) };
    });
    rows.push({ ch, state, variants });
  }
  const all = rows.flatMap((r) => r.variants);
  return {
    rows,
    counts: { thin: all.filter((x) => x.judge === 'thin').length, provisional: all.filter((x) => x.judge === 'provisional').length, judgeable: all.filter((x) => x.judge === 'judgeable').length },
    untouched: rows.filter((r) => !r.variants.length).map((r) => r.ch),
  };
}

/* What is underweighted across the WHOLE specimen set (variants aside):
   specimens and reps per set against its prompt count, thinnest first; and
   the letters with the fewest natural instances (passed in: the catalogue's
   per-letter n, Map ch → n). `sets` is hand-capture's SPECIMEN_SETS. */
export function setCoverage(specimens, sets, unitsOf = specimenUnits) {
  const bySet = new Map();
  for (const sp of specimens) {
    if (isVariantSpecimen(sp)) continue;
    if (!bySet.has(sp.set)) bySet.set(sp.set, []);
    bySet.get(sp.set).push(sp);
  }
  return sets.map((s) => {
    const list = bySet.get(s.id) || [];
    const prompts = s.prompts.length;
    const touched = new Set(list.map((sp) => sp.promptId)).size;
    const reps = list.reduce((n, sp) => n + unitsOf(sp).length, 0);
    return { id: s.id, title: s.title, prompts, specimens: list.length, touched, reps, perPrompt: prompts ? list.length / prompts : 0 };
  }).sort((a, b) => a.perPrompt - b.perPrompt || a.specimens - b.specimens);
}
