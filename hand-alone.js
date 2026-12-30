/* hand-alone.js — every letter she wrote on its OWN: the capture sheets'
   isolated letters and forms, and the letter drills. Pure: no DOM, no storage.
   Only for comparing with (hand-cut.js cutReport, the chooser): words are never
   cut by these, because a letter changes shape between two others
   (docs/hand-cut-3-plan.md). */

import { segment, unitsOf } from './hand-score.js';
import { specimenUnits } from './hand-capture.js';
import { once } from './hand-read.js';
import { drillOf } from './hand-rescore.js';
import { aloneWidths } from './hand-cut.js';

const isLetter = (t) => /^[A-Za-z]$/.test(t || '');

/* Every letter written alone, oldest first within its source: { ch, strokes }. */
export function lettersAlone({ specimens = [], attempts = [] } = {}) {
  const out = [], byAge = (l) => [...l].sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
  for (const sp of byAge(specimens)) if (isLetter(sp.text) && sp.strokes && sp.strokes.length) for (const u of specimenUnits({ ...sp, strokes: sp.strokes.map((st) => ({ ...st, samples: once(st.samples) })) })) out.push({ ch: sp.text, strokes: u.strokes });
  for (const a of byAge(attempts)) {
    const d = drillOf(a);
    if (!d || !isLetter(d.text) || (d.kind !== 'letter' && d.kind !== 'rhythm') || !a.strokes || !a.surface) continue;
    for (const u of unitsOf(segment(a.strokes.map((st) => ({ ...st, samples: once(st.samples) })), { xh: a.surface.xh, baselines: a.surface.baselines }, d), d)) out.push({ ch: d.text, strokes: u.strokes });
  }
  return out;
}
export const widthsAlone = (stored, models = null) => aloneWidths(lettersAlone(stored), models && models.letters);
