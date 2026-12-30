/* hand-fix.js — one written word being put right by hand: which letter every
   bit of its ink belongs to. Pure: no DOM, no storage. Read
   docs/hand-cut-3-plan.md first; hand-check.js is the view.

   A CUT IS A PLACE ALONG THE PEN'S OWN PATH, never a line through the word: an
   index into the samples in the order they were written. Her strokes loop and
   double back, so a line across the paper meets one of them in several places
   and says nothing about which.

   THE STATE of a word, { walk, cuts, own }:
     walk   the strokes that make the line of writing, as one run of samples in
            pen order (walkOf);
     cuts   for each letter after the first, the sample it begins at. One that
            is the first sample of a stroke is a PEN LIFT: the boundary was
            there already, and nobody has to place it;
     own    Map stroke → letter, for the strokes that are no part of that line:
            a dot, a crossbar, a stem put in afterwards.
   Every letter always has some ink: `assign` and `settled` see to it.

   WHAT SHE SAID ABOUT A WORD is kept with it (saidOf; docs/hand-ready-to-choose-plan.md):
   `how` 'accepted' (the page's cut stands) or 'corrected', the letters whose
   ink she `moved`, and the cut she had `before` her. A correction from before
   that was recorded says only when it was made (howOf). */

import { inkOf, isWordSpecimen, wordReps, correctionOf } from './hand-read.js';

export const SLIDE = 1.2;                  // a cut moves at most this far along the ink in one go (x-heights): a loop is never jumped across
const LIFT_NEAR = 0.12;                    // let go this near a lift, it is at the lift
const LEAST = 0.12;                        // a letter keeps at least this much ink
const ONWARD = 0.03;                       // between two strands of ink lying on each other, the one the pen reaches next, the way the cut is already going

/* The line of writing as one walk: every sample with how far along the ink it lies. */
export function walkOf(strokes, own = new Map()) {
  const main = [...strokes].filter((st) => !own.has(st.index)).sort((a, b) => a.index - b.index), pts = [];
  let L = 0;
  main.forEach((st) => st.uv.forEach(([u, v], s) => { if (s) L += Math.hypot(u - st.uv[s - 1][0], v - st.uv[s - 1][1]); pts.push({ stroke: st.index, s, u, v, L }); }));
  return { pts, main, length: L };
}
/* Where a [stroke, sample] lies in the walk; and what a place in the walk is as a beginning. */
export const placeOf = (w, [stroke, s]) => { const i = w.pts.findIndex((p) => (p.stroke === stroke && p.s >= s - 1e-6) || p.stroke > stroke); return i < 0 ? w.pts.length - 1 : i; };
export const beginningAt = (w, i) => [w.pts[i].stroke, w.pts[i].s];
export const isLift = (w, i) => i > 0 && w.pts[i].s === 0;
/* The letter the sample i belongs to. */
export const letterAt = (cuts, i) => cuts.filter((c) => c <= i).length;
const spanOf = (w, stroke) => [w.pts.findIndex((p) => p.stroke === stroke), w.pts.findLastIndex((p) => p.stroke === stroke)];

/* m places between lo and hi (neither of them), evenly along the ink. */
function between(w, lo, hi, m) {
  const a = w.pts[lo].L, b = hi < w.pts.length ? w.pts[hi].L : w.length, out = [];
  for (let k = 1, i = lo; k <= m; k++) {
    const want = a + ((b - a) * k) / (m + 1);
    i = Math.max(i + 1, lo + 1);
    while (i < hi - 1 - (m - k) && w.pts[i].L < want) i++;
    out.push(i);
  }
  return out;
}
/* Cuts in order with ink in every letter: where two fall together, the letter left with none takes some of what follows (at
   the end of the word, of what comes before). */
export function settled(w, cuts) {
  const N = w.pts.length, c = cuts.map((i) => Math.max(0, Math.min(N - 1, i)));
  for (let k = 0; k < c.length; k++) {
    const before = k ? c[k - 1] : 0;
    if (c[k] > before) continue;
    let e = k;
    while (e < c.length && c[e] <= before) e++;
    const hi = e < c.length ? c[e] : N;
    if (hi - before > e - k) between(w, before, hi, e - k).forEach((i, x) => { c[k + x] = i; });
    else { const lo = k > 1 ? c[k - 2] : 0; between(w, lo, hi, e - k + 1).forEach((i, x) => { c[k - 1 + x] = i; }); }
  }
  return c;
}

/* The state a word starts from: her correction, or how the page cut it, or nothing known. `at` and `own` as a correction
   holds them. */
export function startOf(rep, text, { at = null, own = null } = {}) {
  let theirs = own && new Map(own);
  if (!theirs || theirs.size >= rep.strokes.length) {
    // nobody has said: what reads as a dot or a bar, given to the letter it stands over
    const { splits, specks } = inkOf(rep.strokes, text);
    theirs = new Map([...splits[0].marks.map((m) => m.st), ...specks].map((st) => [st.index, null]));
  }
  const walk = walkOf(rep.strokes, theirs), n = text.length - 1;
  const cuts = settled(walk, at && at.length === n ? at.map((a) => placeOf(walk, a)) : between(walk, 0, walk.pts.length, n));
  for (const [stroke, j] of theirs) if (j == null) theirs.set(stroke, under(walk, cuts, rep.strokes.find((st) => st.index === stroke), text));
  return { walk, cuts, own: theirs };
}
function under(w, cuts, st, text) {
  const m = (st.bb.x0 + st.bb.x1) / 2, ends = [0, ...cuts, w.pts.length], d = [...text].map((ch, j) => { let u = 0; for (let i = ends[j]; i < ends[j + 1]; i++) u += w.pts[i].u; return Math.abs(u / (ends[j + 1] - ends[j]) - m) + ('ijtfx'.includes(ch) ? 0 : 1); });
  return d.indexOf(Math.min(...d));
}
/* The state as a correction stores it. */
export const kept = (s) => ({ at: s.cuts.map((i) => beginningAt(s.walk, i)), own: [...s.own].sort((a, b) => a[0] - b[0]) });
export const sameAs = (a, b) => JSON.stringify(kept(a)) === JSON.stringify(kept(b));

/* The letters whose ink is not the same in two states as corrections store them, first to last. */
export function movedLetters(a, b) {
  const out = new Set(), owner = (l) => new Map(l), A = owner(a.own), B = owner(b.own);
  b.at.forEach((p, j) => { if (!a.at[j] || a.at[j][0] !== p[0] || a.at[j][1] !== p[1]) { out.add(j); out.add(j + 1); } });
  for (const st of new Set([...A.keys(), ...B.keys()])) if (A.get(st) !== B.get(st)) for (const j of [A.get(st), B.get(st)]) if (j != null) out.add(j);
  return [...out].sort((x, y) => x - y);
}
/* Her word on a cut, as it is stored: { at, own, when, how, moved, before }. `start` is what the page showed her, `prior`
   the correction that was there, `failed` that the page had not cut it: then every letter is where she put it. */
export function saidOf(now, { start, prior = null, failed = false, when = Date.now() }) {
  const at = kept(now), from = kept(start);
  if (failed) return { ...at, when, how: 'corrected', moved: at.at.length ? [...Array(at.at.length + 1).keys()] : [0], before: null };
  const before = prior ? prior.before || null : from, since = movedLetters(before || from, at);
  // saying again that an old correction is right does not tell what it was
  if (prior && !prior.how && !since.length) return { ...at, when };
  const moved = before ? since : [...new Set([...(prior.moved || []), ...since])].sort((a, b) => a - b);
  return { ...at, when, how: moved.length ? 'corrected' : 'accepted', moved, before };
}
/* What a stored correction was: 'out', 'accepted', 'corrected', or 'checked' where that was not recorded. One tap says
   every copy on a sheet is right, so old ones made in the same instant were accepted. */
const AT_ONCE = 50;
export function howOf(c, all = []) {
  if (c.out) return 'out';
  if (c.how) return c.how;
  return all.some((x) => x !== c && !x.out && Math.abs((x.when || 0) - (c.when || 0)) <= AT_ONCE) ? 'accepted' : 'checked';
}
/* Every written word: how many she accepted, corrected, checked, left out, and has not looked at; and the letters she moved. */
export function saidReport(specimens) {
  const r = { written: 0, accepted: 0, corrected: 0, checked: 0, out: 0, unseen: 0, lettersMoved: 0 };
  for (const sp of specimens.filter(isWordSpecimen)) for (const rep of wordReps(sp)) {
    const c = correctionOf(sp, rep);
    r.written++; r[c ? howOf(c, sp.cuts) : 'unseen']++; r.lettersMoved += c && c.moved ? c.moved.length : 0;
  }
  return r;
}
export function saidText(r) {
  const parts = [[r.accepted, 'accepted as cut'], [r.corrected, `corrected by you${r.lettersMoved ? ` (${r.lettersMoved} letters moved)` : ''}`], [r.checked, 'checked by you before it was noted whether you changed them'], [r.out, 'left out'], [r.unseen, 'not looked at']];
  return r.written ? `${r.written} written words: ${parts.filter(([n]) => n).map(([n, t]) => `${n} ${t}`).join(', ')}` : '';
}

/* The limits of cut j: ink on both sides of it. */
const room = (w, cuts, j) => [(j ? w.pts[cuts[j - 1]].L : 0) + LEAST, (j < cuts.length - 1 ? w.pts[cuts[j + 1]].L : w.length) - LEAST];
/* Cut j moved to where the pointer is: the nearest sample to it, within reach along the ink and between its neighbours.
   `dir`: the way it was last going (1 on, -1 back). Out to the tip of a stem and back down the same line it goes ON. */
export function slide(w, cuts, j, [u, v], { reach = SLIDE, dir = 0 } = {}) {
  const [lo, hi] = room(w, cuts, j), here = w.pts[cuts[j]].L;
  let best = cuts[j], d = Infinity;
  w.pts.forEach((p, i) => {
    if (p.L < lo || p.L > hi || Math.abs(p.L - here) > reach) return;
    const q = Math.hypot(p.u - u, p.v - v) + 0.05 * Math.abs(p.L - here) + (dir && Math.sign(p.L - here) === -dir ? ONWARD : 0);
    if (q < d) { d = q; best = i; }
  });
  return best;
}
/* Cut j moved `by` x-heights along the ink (the arrow keys). */
export function nudge(w, cuts, j, by) {
  const [lo, hi] = room(w, cuts, j), want = Math.min(hi, Math.max(lo, w.pts[cuts[j]].L + by));
  let best = cuts[j];
  w.pts.forEach((p, i) => { if (Math.abs(p.L - want) < Math.abs(w.pts[best].L - want)) best = i; });
  if (best === cuts[j]) best = Math.min(w.pts.length - 1, Math.max(1, best + Math.sign(by)));
  return w.pts[best].L >= lo - 1e-9 && w.pts[best].L <= hi + 1e-9 ? best : cuts[j];
}
/* A place next to a pen lift is the lift. */
export function toLift(w, i) {
  for (let k = 1; k < w.pts.length; k++) if (w.pts[k].s === 0 && Math.abs(w.pts[k].L - w.pts[i].L) <= LIFT_NEAR) return k;
  return i;
}

/* Which letters a stroke belongs to now: [first, last], and whether it is written outside the line. */
export function lettersOf(s, stroke) {
  if (s.own.has(stroke)) return { first: s.own.get(stroke), last: s.own.get(stroke), apart: true };
  const [a, b] = spanOf(s.walk, stroke);
  return { first: letterAt(s.cuts, a), last: letterAt(s.cuts, b), apart: false };
}
/* A WHOLE STROKE GIVEN TO A LETTER (no cut is dragged for this) → the new state, or null where it cannot be.
   A dot or a bar just changes hands. A stroke of the line, given to a letter written before the one just written (or after
   the one written next), was put in afterwards: it leaves the line. Given to the letter just before or after it in the
   line, the boundary moves to the other side of it. A stroke several letters run through begins with that letter. */
export function assign(rep, s, stroke, letter) {
  const now = lettersOf(s, stroke);
  if (now.apart) return now.first === letter ? s : { ...s, own: new Map(s.own).set(stroke, letter) };
  const [a, b] = spanOf(s.walk, stroke), N = s.walk.pts.length, whole = now.first === now.last;
  if (now.first === letter && whole) return s;
  const before = a ? letterAt(s.cuts, a - 1) : 0, after = b + 1 < N ? letterAt(s.cuts, b + 1) : s.cuts.length;
  if (whole && (letter < before || letter > after)) return apart(rep, s, stroke, letter);
  const c = [...s.cuts];
  // letters up to this one begin by its first sample; the ones after it, past it
  for (let k = 0; k < letter; k++) c[k] = Math.min(c[k], a);
  const late = c.findIndex((i, k) => k >= letter && i > a), stay = late < 0 ? c.length : late, hi = late < 0 ? N : c[late];
  const from = whole && b + 1 < hi ? b + 1 : null;                                 // the next stroke begins the next letter
  if (stay > letter) {
    const m = stay - letter, put = from != null ? [from, ...(m > 1 ? between(s.walk, from, hi, m - 1) : [])] : between(s.walk, a, hi, m);
    if (new Set(put).size < m || put.some((i) => i <= a || i >= hi)) return null;
    put.forEach((i, x) => { c[letter + x] = i; });
  }
  // letters pushed together in front of it share what lies there
  let k = letter - 1;
  while (k > 0 && c[k - 1] >= c[k]) k--;
  if (k < letter - 1 || (k === 0 && c[0] === 0 && letter > 0)) {
    const lo = k ? c[k - 1] : 0, m = letter - 1 - k + (c[k] <= lo ? 1 : 0);
    if (a - lo <= m) return null;
    between(s.walk, lo, a, m).forEach((i, x) => { c[letter - 1 - m + x] = i; });
  }
  return c.every((i, x) => i > (x ? c[x - 1] : 0)) ? { ...s, cuts: c } : null;
}
/* A stroke taken out of the line. */
function apart(rep, s, stroke, letter) {
  if (s.walk.main.length < 2) return null;
  const own = new Map(s.own).set(stroke, letter), walk = walkOf(rep.strokes, own);
  return { walk, own, cuts: settled(walk, s.cuts.map((i) => placeOf(walk, beginningAt(s.walk, i)))) };
}
/* A stroke written outside the line put back in it, in the order the pen made it: it goes on with the letter before it. */
export function inLine(rep, s, stroke) {
  if (!s.own.has(stroke)) return s;
  const own = new Map(s.own);
  own.delete(stroke);
  const walk = walkOf(rep.strokes, own);
  return { walk, own, cuts: settled(walk, s.cuts.map((i) => placeOf(walk, beginningAt(s.walk, i)))) };
}

/* Letter j's own ink: runs of [u, v], the line's first, then the strokes given to it. */
export function inkOfLetter(rep, s, j) {
  const ends = [0, ...s.cuts, s.walk.pts.length - 1], out = [];
  let run = [];
  for (let i = ends[j]; i <= ends[j + 1]; i++) {
    const p = s.walk.pts[i];
    if (p.s === 0 && i > ends[j]) { if (run.length) out.push(run); run = []; if (i === ends[j + 1] && j < s.cuts.length) break; }
    run.push([p.u, p.v]);
  }
  if (run.length) out.push(run);
  for (const [stroke, k] of s.own) if (k === j) out.push(rep.strokes.find((st) => st.index === stroke).uv);
  return out;
}
