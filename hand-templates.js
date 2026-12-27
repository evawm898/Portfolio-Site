/* hand-templates.js — each letter as she writes it ALONE, for lining words up
   against (hand-align.js). Pure: no DOM, no storage. Read
   docs/hand-cut-rebuild-plan.md first.

   WHERE THEY COME FROM. Every letter written on its own: the capture sheets'
   isolated letters and forms first, then the letter drills. At most KEEP of a
   letter are used, the earliest first, so practising more never re-cuts words
   already cut. An instance unlike the rest (a slip, two letters taken for one)
   is left out.

   A letter keeps up to FORMS instances that between them stand nearest to all
   the others: she builds some letters two ways, and both must be recognised.
   Dots and crossbars are left off (in a word they come late, and are given to
   their letter by where they stand); t and f are also kept with the bar on
   (`bar`), for a bar that runs into the next letter.

   { key, slant, letters: Map ch → { ch, n, templates: [track], width, wide } }
     width   the median width of the letter's body alone, in x-heights, upright
     wide    the same with its bar, where that is wider
     key     changes when any template does: a stored cut names the templates it was made with */

import { segment, unitsOf, heightsOf, slantOf } from './hand-score.js';
import { specimenUnits } from './hand-capture.js';
import { drillOf } from './hand-rescore.js';
import { trackOf, likeness } from './hand-align.js';
import { bodyOf } from './hand-cut.js';

export const KEEP = 40;          // instances of a letter looked at
export const FORMS = 5;          // instances kept to compare against
const ODD = 2.2;                 // an instance this many times further off than the middle one is no example

const mid = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
const isLetter = (t) => /^[A-Za-z]$/.test(t || '');

/* Every letter written alone, oldest first within its source: { ch, unit, base }. */
export function lettersAlone({ specimens = [], attempts = [] } = {}) {
  const out = [], byAge = (l) => [...l].sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
  const add = (ch, units) => {
    // where this line of letters sits: one height for the line, so a j that rests on nothing is placed too
    const base = mid(units.map(heightsOf).filter((h) => h.resting).map((h) => h.bottom)) ?? 0;
    for (const unit of units) out.push({ ch, unit, base });
  };
  for (const sp of byAge(specimens)) if (isLetter(sp.text) && sp.strokes && sp.strokes.length) add(sp.text, specimenUnits(sp));
  for (const a of byAge(attempts)) {
    const d = drillOf(a);
    if (!d || !isLetter(d.text) || (d.kind !== 'letter' && d.kind !== 'rhythm') || !a.strokes || !a.surface) continue;
    add(d.text, unitsOf(segment(a.strokes, { xh: a.surface.xh, baselines: a.surface.baselines }, d), d));
  }
  return out;
}

const cache = new WeakMap();
export function templatesFrom(alone) {
  const by = new Map();
  for (const x of alone) { if (!by.has(x.ch)) by.set(x.ch, []); const l = by.get(x.ch); if (l.length < KEEP) l.push(x); }
  const slant = mid([...by.values()].flat().map((x) => slantOf(x.unit)).filter((s) => s != null)) ?? 0, tan = Math.tan((slant * Math.PI) / 180);
  const letters = new Map();
  let hash = 2166136261;
  for (const [ch, list] of [...by].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const ups = list.map(({ unit, base }) => {
      const { main, marks } = bodyOf(unit.strokes, base, ch);
      const place = (strokes) => strokes.map((st) => st.uv.map(([u, v]) => [u - (v - base) * tan, v - base]));
      const spread = (l) => { let a = Infinity, b = -Infinity; for (const st of l) for (const [u] of st) { a = Math.min(a, u); b = Math.max(b, u); } return b - a; };
      const body = place(main), all = place([...unit.strokes].sort((a, b) => a.index - b.index));
      return { body: trackOf(body), full: marks.length ? trackOf(all) : null, width: spread(body), wide: spread(all) };
    }).filter((x) => x.body.n > 2);
    if (!ups.length) continue;
    const N = ups.length, D = ups.map((a, i) => ups.map((b, j) => (i === j ? 0 : likeness(a.body, b.body))));
    const far = D.map((r, i) => mid(r.filter((_, j) => j !== i)) ?? 0), typical = mid(far);
    const good = ups.map((_, i) => i).filter((i) => N < 4 || far[i] <= ODD * typical);
    // the instances that between them stand nearest every other one, one at a time
    const kept = [];
    while (kept.length < Math.min(FORMS, good.length)) {
      let best = null;
      for (const i of good) if (!kept.includes(i)) { const t = good.reduce((a, j) => a + Math.min(D[j][i], ...kept.map((k) => D[j][k])), 0); if (!best || t < best.t) best = { i, t }; }
      kept.push(best.i);
    }
    const templates = kept.flatMap((i) => ('tf'.includes(ch) && ups[i].full ? [ups[i].body, { ...ups[i].full, bar: true }] : [ups[i].body]));
    letters.set(ch, { key: ch, ch, n: good.length, templates, width: mid(good.map((i) => ups[i].width)), wide: mid(good.map((i) => ups[i].wide)) });
    for (const t of templates) for (let i = 0; i < t.n; i++) { hash = Math.imul(hash ^ Math.round(t.u[i] * 1e3), 16777619); hash = Math.imul(hash ^ Math.round(t.v[i] * 1e3), 16777619); }
  }
  return { key: letters.size ? (hash >>> 0).toString(16).padStart(8, '0') : 'none', slant, letters };
}
/* The templates of everything she has written, worked out once per list. */
export function templatesOf(specimens = [], attempts = []) {
  let m = cache.get(specimens);
  if (!m) cache.set(specimens, m = new WeakMap());
  let t = m.get(attempts);
  if (!t) m.set(attempts, t = templatesFrom(lettersAlone({ specimens, attempts })));
  return t;
}
