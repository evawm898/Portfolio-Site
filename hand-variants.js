/* hand-variants.js — the names of letters and forms, and the ISOLATED forms
   Eva captured before Dec 24 (the no-context reference). Pure: no DOM, no
   storage. Read docs/hand-words-plan.md and docs/hand-target-hand.md.

   NAMES. A letter is always said with its case, a form is always a number:
   "lowercase a — form 1 of 2", "capital A — form 1 of 1". Nothing on the page
   may call a form by a letter: "variant A of a" could mean either.

   THE REFERENCE. Until Dec 24 each letter's forms were written alone, six
   times, on purpose: a specimen in the ordinary store with `set: 'variants'`
   and `variant: 'A' | 'B' | 'C'` (the stored key; it stays, records are never
   rewritten, and it is shown as form 1, 2, 3). Capture is whole words now
   (hand-coverage.js), so no more of them are asked for. The catalogue keeps
   them apart from the natural writing (hand-catalogue.js `recordsOf`): a form
   written on request says nothing about how often she writes it.
   `settings.variantForms` ({ [letter]: total }) is how many she said it has. */

import { specimenUnits } from './hand-capture.js';
import { unusable } from './hand-quarantine.js';

export const VARIANT_SET = 'variants';
export const VARIANT_IDS = ['A', 'B', 'C'];          // stored keys, never shown
export const VARIANT_REPS = 6;
export const VARIANT_LETTERS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

/* Coverage bars (docs/hand-target-hand.md §B4; placements, Eva's to rule). */
export const THIN_UNDER = 6;      // fewer reps than this: too thin to judge
export const JUDGE_REPS = 12;     // at least this many …
export const JUDGE_SESSIONS = 2;  // … over at least this many sessions

/* ------------------------------------------------------------------- names */
export function letterName(ch) {
  return /^[a-z]$/.test(ch) ? `lowercase ${ch}` : /^[A-Z]$/.test(ch) ? `capital ${ch}` : ch;
}
export const formNumber = (v) => VARIANT_IDS.indexOf(v) + 1;
/* How many forms a letter has: what she said, never fewer than what is there. */
export function formTotal(captured, declared) {
  return Math.max(1, Number.isInteger(declared) ? declared : 0, ...captured.map(formNumber));
}
export function formLabel(ch, v, total) { return `${letterName(ch)} — form ${formNumber(v)} of ${Math.max(total, formNumber(v))}`; }

const hex = (ch) => ch.codePointAt(0).toString(16);
export function variantPromptId(ch, v) { return `${VARIANT_SET}-${hex(ch)}-${v}`; }
/* The prompt of an isolated form. Only an unfinished draft still opens one. */
export function variantPrompt(ch, v, total = 1) {
  return { id: variantPromptId(ch, v), set: VARIANT_SET, text: ch, reps: VARIANT_REPS, variant: v, label: formLabel(ch, v, total) };
}
/* `variants-61-B` → { ch: 'a', v: 'B' }; anything else → null. */
export function parseVariantId(id) {
  const m = /^variants-([0-9a-f]+)-([ABC])$/.exec(String(id));
  if (!m) return null;
  const ch = String.fromCodePoint(parseInt(m[1], 16));
  return VARIANT_LETTERS.includes(ch) ? { ch, v: m[2] } : null;
}
export function isVariantSpecimen(sp) { return !!sp && (sp.set === VARIANT_SET || !!parseVariantId(sp.promptId)); }

/* The isolated forms by letter: Map ch → Map v → [specimen]. A letter with no
   form captured on purpose has the plain isolated line she wrote of it (the
   lowercase and capitals sheets) as its form 1. A sheet that does not hold its
   letter is no form of it (hand-quarantine.js); setAside lists those. */
export function byForm(specimens) {
  const out = new Map(), plain = new Map();
  const add = (to, ch, v, sp) => { if (!to.has(ch)) to.set(ch, new Map()); const m = to.get(ch); if (!m.has(v)) m.set(v, []); m.get(v).push(sp); };
  for (const sp of specimens) {
    if (unusable(sp)) continue;
    const p = parseVariantId(sp.promptId);
    if (p) add(out, p.ch, p.v, sp);
    else if ((sp.set === 'lower' || sp.set === 'upper') && VARIANT_LETTERS.includes(sp.text)) add(plain, sp.text, 'A', sp);
  }
  for (const [ch, m] of plain) if (!out.has(ch)) out.set(ch, m);
  return out;
}

/* The sheets kept but not read as their letter: [{ ch, form, at, why }], oldest first. */
export function setAside(specimens) {
  return specimens.filter(unusable).sort((a, b) => a.createdAt - b.createdAt).map((sp) => ({ id: sp.id, ch: sp.text, form: formNumber(sp.variant), at: sp.createdAt, why: unusable(sp) }));
}

/* ---------------------------------------------------------- the reference */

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

/* Reps per isolated form per letter. A rep is a repetition the segmentation
   found (not the count asked for); a session is one saved specimen. */
export function formCoverage(specimens, variantForms = {}, unitsOf = specimenUnits) {
  const bf = byForm(specimens);
  const rows = VARIANT_LETTERS.filter((ch) => bf.has(ch)).map((ch) => {
    const m = bf.get(ch), captured = VARIANT_IDS.filter((v) => m.has(v));
    return { ch, total: formTotal(captured, variantForms[ch]), forms: captured.map((v) => {
      const specs = m.get(v), reps = specs.reduce((n, sp) => n + unitsOf(sp).length, 0);
      return { v, reps, sessions: specs.length, judge: judge(reps, specs.length) };
    }) };
  });
  const all = rows.flatMap((r) => r.forms), count = (j) => all.filter((x) => x.judge === j).length;
  return { rows, counts: { thin: count('thin'), provisional: count('provisional'), judgeable: count('judgeable') }, untouched: VARIANT_LETTERS.filter((ch) => !bf.has(ch)) };
}
