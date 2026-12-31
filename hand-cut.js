/* hand-cut.js — cutting a written word into its letters. Pure: no DOM, no
   storage. Read docs/hand-cut-3-plan.md first.

   WHERE A LETTER BEGINS AND ENDS is decided by laying the KNOWN word along the
   ink (hand-read.js), each letter as she writes it inside words
   (hand-models.js). Where she has cut the word herself, her cuts are taken as
   they are.

   WHERE THE CUT GOES. Near where one letter's ink gives way to the next, at one
   structural point, so each glyph carries half the join and two glyphs meet:
     - where the join comes up through the word's own resting line, or at its
       lowest point when it never gets down there;
     - a join that stays up at the top of the letters (out of an o, say) at the
       lowest point of its run across;
     - a pen lift needs no cut.

   A CUT THAT CANNOT BE RIGHT IS NOT EMITTED. When no reading covers the ink, or
   a letter comes out a width she never makes it, or half the letters do not
   look like themselves, the whole REPETITION has failed: every letter of it
   gets a record with no ink, no width, and the reason. A repetition that was
   read can still have single letters FLAGGED. Flagged and failed letters are
   counted; hand-coverage.js never counts one toward a cell. A word she cut
   herself is never flagged; one she left out is `out`.

   THE INK IS NOT TOUCHED. A glyph is a list of PIECES of the stored strokes,
   { stroke, from, to } in (fractional) sample numbers. Joining the pieces of a
   word's glyphs gives back every sample once; a cut between two samples is a
   point on the straight line between them, shared by both sides.

   A GLYPH RECORD (JSON, stored on the specimen and exported):
     { ch, i, rep, word, base, left, width, body, pieces: [{ stroke, from, to }],
       entry: { kind, at: [u, v], dir }, exit: { … }, flagged, why: [code, …], by }
   units are x-heights, v up from the RULED baseline; `at` is measured from the
   glyph's own left edge (`left`, from the surface's left); `base` is where the
   word rests; `dir` is the pen's direction of travel, 0 = rightward, 90 = up.
   `width` is the glyph from cut to cut, as it leans; `body` the same set upright:
   the one to compare with a letter written alone. (Taking the joins off first
   was tried and made it LESS steady: where a join ends is itself a guess.) Both
   leave dots and crossbars out; the second stroke of an x is not one, and
   counts. A piece with `cross: true` is that stroke where it was put in after
   the letters that follow: with the marks, last in `pieces`. `size` is how tall the word's small letters are, in x-heights
   of the ruling. kind: 'start' / 'end' (of the word), 'lift', 'baseline', 'top'.
   by: 'her' for a word she cut or accepted, else 'page'. how, on hers:
   'accepted', 'corrected', 'checked' (which of the two was not recorded) or
   'out'; moved: true on a letter whose own ink she changed. At a cut, the exit of
   one glyph and the entry of the next are the same point and vector. In a
   failed repetition pieces is [] and left, width, body, entry and exit are null; its first record may carry `guess`, where the letters might
   begin, which only the correcting page shows, for her to put right. */

import { trackOf, pathOf, offness } from './hand-align.js';
import { isWordSpecimen, wordReps, correctionOf, inkOf, readWord, joinAt, cutPoint, TOP } from './hand-read.js';
import { MODEL_VERSION } from './hand-models.js';
import { CROSSED, CROSS_VERSION, hasCrossing } from './hand-cross.js';

export { isWordSpecimen, wordReps };

/* Bump when any cut can move: stored glyphs of another version are recut. */
export const CUT_VERSION = 3;

const MARKED = 'ijtf';                       // letters that own a dot or a crossbar
const LIFTERS = 'tfkxij';                     // letters a pen may well be lifted in
const BODY_MIN = 0.35;                       // a stroke of a letter's body is at least this large
export const MARGIN = 0.5;                   // another reading this close: ambiguous
export const UNLIKE = 0.35, ALL_UNLIKE = 0.27;   // a letter this far off itself does not look like itself; nor does a word whose letters are this far off on average (hers: 2 in 100 letters, 1 in 100 words)
export const NEVER_WIDE = 2.6, NEVER_NARROW = 0.3, WIDTH_ROOM = 0.5;   // times the letter's usual width (and this much over): a width she never makes

export const FLAGS = {
  failed: 'the word could not be lined up with its letters',
  close: 'another way of cutting it is nearly as good',
  unlike: 'the piece does not look like its letter',
  lifted: 'the pen was lifted inside a letter she writes in one go',
  unknown: 'this letter was never seen in a word before, so there is nothing to compare it with',
  shared: 'one crossbar or dot serves two letters',
  out: 'you left this one out',
};

const isCap = (ch) => ch >= 'A' && ch <= 'Z';
const deg = (r) => (r * 180) / Math.PI;
const r4 = (x) => Math.round(x * 1e4) / 1e4;

/* The polyline at fractional sample s. */
export function pointAt(uv, s) {
  const i = Math.max(0, Math.min(uv.length - 1, Math.floor(s))), f = s - i;
  if (f <= 0 || i + 1 >= uv.length) return [uv[i][0], uv[i][1]];
  return [uv[i][0] + (uv[i + 1][0] - uv[i][0]) * f, uv[i][1] + (uv[i + 1][1] - uv[i][1]) * f];
}

/* The ink between samples s0 and s1 of a stroke, walked finely: the sample numbers and the heights. */
const FINE = 0.02;
function finely(st, s0, s1) {
  const p = [];
  for (let i = Math.floor(s0); i < s1; i++) {
    const a = Math.max(i, s0), b = Math.min(i + 1, s1), A = pointAt(st.uv, a), B = pointAt(st.uv, b), n = Math.max(1, Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) / FINE));
    for (let m = 0; m < n; m++) p.push(a + ((b - a) * m) / n);
  }
  p.push(s1);
  return { p, v: p.map((s) => pointAt(st.uv, s)[1]) };
}
/* How wide a stretch of ink is, set upright, in x-heights of the ruling. `more`: the upright places of other strokes of the letter. */
function uprightWidth(I, s, e, scale, more = []) {
  let x0 = Infinity, x1 = -Infinity;
  for (const us of more) for (const u of us) { if (u < x0) x0 = u; if (u > x1) x1 = u; }
  for (let i = s; i <= e; i++) { if (I.u[i] < x0) x0 = I.u[i]; if (I.u[i] > x1) x1 = I.u[i]; }
  return (x1 - x0) * scale;
}

/* One written repetition of `text` → its glyph records. `strokes` are
   hand-score's (uv in x-heights, one point per sample, `index` = the stored
   stroke); `letters` the models' (Map letter → forms); `mine` her correction. */
export function cutWord(strokes, text, rep, letters, mine = null) {
  const at = mine && mine.at && mine.at.length === text.length - 1 ? mine.at : null, ink = inkOf(strokes, text, at && mine.own);
  const none = (code, note, guess = null) => [...text].map((ch, i) => ({ ch, i, rep, word: text, base: r4(ink.base), left: null, width: null, body: null, pieces: [], entry: null, exit: null, flagged: true, why: [code], note, ...(guess && i === 0 ? { guess } : {}), by: code === 'out' ? 'her' : 'page', ...(code === 'out' ? { how: 'out' } : {}) }));
  if (mine && mine.out) return none('out', 'left out');
  const r = readWord(ink, letters, { at, margins: !at, cross: true });
  if (!r) return none('failed', 'no reading covers the ink');
  const { I, spans, margin, split, base, scale } = r, { main, marks } = split, fitted = r.letters;

  // the cut between two letters: a point of a stroke, or a pen lift
  const cuts = spans.slice(0, -1).map(([, e], j) => {
    if (at) {
      const [stroke, s] = at[j], st = main.find((x) => x.index === stroke);
      if (s <= 0 && st !== main[0]) return { lift: e + 1 };
      const v = pointAt(st.uv, s)[1];
      return { st, s, kind: v - base > TOP * scale ? 'top' : 'baseline' };
    }
    if (I.lift[e + 1]) return { lift: e + 1 };
    const [a, b] = joinAt(I, e, ...(r.limits ? r.limits[j] : [spans[j][0], spans[j + 1][1]])), st = main[I.at[a][0]];
    if (b <= a) return { st, s: I.at[e][1], kind: I.v[e] > TOP ? 'top' : 'baseline' };
    const { p, v } = finely(st, I.at[a][1], I.at[b][1]), x = cutPoint(v.map((y) => (y - base) / scale));
    return { st, s: p[x.i], kind: x.kind };
  });
  const after = (c) => { if (c.lift != null) return c.lift; const k = main.indexOf(c.st); let i = 0; while (i < I.n && (I.at[i][0] < k || (I.at[i][0] === k && I.at[i][1] < c.s))) i++; return Math.min(i, I.n - 1); };
  // the ink of letter j: its pieces, stroke by stroke, from one cut to the next
  const run = (j) => {
    const a = j === 0 ? 0 : after(cuts[j - 1]), b = (j === text.length - 1 ? I.n : after(cuts[j])) - 1, out = [];
    if (j && cuts[j - 1].lift == null) out.push({ stroke: cuts[j - 1].st.index, from: cuts[j - 1].s, to: cuts[j - 1].s, st: cuts[j - 1].st });
    for (let i = a; i <= b; i++) { const st = main[I.at[i][0]], s = I.at[i][1], last = out[out.length - 1]; if (last && last.st === st) last.to = s; else out.push({ stroke: st.index, from: s, to: s, st }); }
    if (j < text.length - 1 && cuts[j].lift == null) { const last = out[out.length - 1]; if (last && last.st === cuts[j].st) last.to = cuts[j].s; else out.push({ stroke: cuts[j].st.index, from: cuts[j].s, to: cuts[j].s, st: cuts[j].st }); }
    return out;
  };
  const runs = spans.map((_, j) => run(j)), guess = runs.slice(1).map((ps) => [ps[0].stroke, ps[0].from]);

  // what each letter is, against that letter in her words
  const box = spans.map(([s, e]) => { let x0 = Infinity, x1 = -Infinity; for (let i = s; i <= e; i++) { x0 = Math.min(x0, I.u[i]); x1 = Math.max(x1, I.u[i]); } return { x0, x1, w: x1 - x0 }; });
  let far = 0;
  const why = spans.map(([s, e], j) => {
    const w = new Set(), { forms } = fitted[j];
    if (at) return w;
    if (fitted[j].arms) { if ((j && margin[j - 1] < MARGIN) || (j < margin.length && margin[j] < MARGIN)) w.add('close'); return w; }      // its crossing was found: that is the letter
    if (!forms.some((f) => f.n)) { w.add('unknown'); return w; }
    const p = pathOf(I, forms, s, e, j === 0, j === text.length - 1);
    const o = p ? offness(I, s, p, (j && I.lift[s] ? 1 : 0) + (e + 1 < I.n && I.lift[e + 1] ? 1 : 0)) : 1;
    far += o / text.length;
    if (o > UNLIKE) w.add('unlike');
    if ((j && margin[j - 1] < MARGIN) || (j < margin.length && margin[j] < MARGIN)) w.add('close');
    if (p && !p.M.lifts && !LIFTERS.includes(text[j]) && !isCap(text[j])) for (let i = s + 1; i <= e; i++) if (I.lift[i]) w.add('lifted');
    return w;
  });
  if (!at) {
    for (let j = 0; j < text.length; j++) {
      const { forms } = fitted[j], known = forms.filter((f) => f.n);
      if (!known.length) continue;
      const most = Math.max(...known.map((f) => f.wm)), least = Math.min(...known.map((f) => f.wm)), end = j === text.length - 1 ? 1.6 : j === 0 ? 1.3 : 1;        // a word's last letter runs out into a tail
      if (box[j].w > Math.max(NEVER_WIDE * most, most + WIDTH_ROOM) * end || (least > 0.8 && box[j].w < NEVER_NARROW * least)) return none('failed', `its ${text[j]} came out ${box[j].w.toFixed(1)} of the word's own x-heights wide; she writes it about ${most.toFixed(1)}`, guess);
    }
    if (far > ALL_UNLIKE || why.filter((w) => w.has('unlike')).length >= Math.max(2, text.length / 2)) return none('failed', 'most of its letters do not look like themselves', guess);
  }

  // dots, crossbars and specks: to the letter that owns one, by where they stand
  const upright = (st) => [st.bb.x0, st.bb.x1].map((u) => (u - ((st.bb.y0 + st.bb.y1) / 2 - base) * ink.shear) / scale);
  const owned = spans.map(() => []);
  const nearest = (st, fits) => {
    const [a, b] = upright(st), m = (a + b) / 2;
    const d = box.map((f, j) => (fits(text[j]) ? Math.max(0, f.x0 - m, m - f.x1) + 0.01 * Math.abs((f.x0 + f.x1) / 2 - m) : Infinity));
    const j = d.indexOf(Math.min(...d));
    return Number.isFinite(d[j]) ? j : -1;
  };
  // the second stroke of an x is as much the letter as the first: it counts in its width
  const cross = (j, st) => CROSSED.includes(text[j]) && st.size >= BODY_MIN * scale;
  for (const m of marks) {
    if (m.letter != null) { owned[Math.min(text.length - 1, Math.max(0, m.letter))].push(m.st); continue; }
    let j = nearest(m.st, (ch) => (m.kind === 'dot' ? 'ij'.includes(ch) : 'tf'.includes(ch)));
    if (j < 0) j = nearest(m.st, (ch) => MARKED.includes(ch) || isCap(ch));
    if (j < 0) j = nearest(m.st, () => true);
    owned[j].push(m.st);
    const [a, b] = upright(m.st);
    if (m.kind === 'bar' && !at) box.forEach((f, k) => { const c = (f.x0 + f.x1) / 2; if (k !== j && 'tf'.includes(text[k]) && c > a && c < b) { why[k].add('shared'); why[j].add('shared'); } });
  }
  for (const st of ink.specks) owned[nearest(st, () => true)].push(st);

  // the records
  const vec = (kind, st, s, len) => {
    const near = (d) => { const p0 = pointAt(st.uv, s); let t = s, p = p0; const end = d < 0 ? 0 : st.uv.length - 1; while (t !== end) { t = d < 0 ? Math.max(0, Math.ceil(t) - 1) : Math.min(end, Math.floor(t) + 1); p = pointAt(st.uv, t); if (Math.hypot(p[0] - p0[0], p[1] - p0[1]) >= len) break; } return p; };
    const p = near(-1), q = near(1);
    return { kind, abs: pointAt(st.uv, s), dir: p[0] === q[0] && p[1] === q[1] ? null : r4(deg(Math.atan2(q[1] - p[1], q[0] - p[0]))) };
  };
  const joint = cuts.map((c) => (c.lift != null ? null : vec(c.kind, c.st, c.s, 0.05)));
  return spans.map(([s, e], j) => {
    const ps = runs[j], pieces = ps.map(({ stroke, from, to }) => ({ stroke, from, to }));
    for (const st of owned[j]) pieces.push({ stroke: st.index, from: 0, to: st.uv.length - 1, ...(cross(j, st) ? { cross: true } : {}) });
    const both = owned[j].filter((st) => cross(j, st));
    let x0 = Infinity, x1 = -Infinity;
    for (const st of both) { x0 = Math.min(x0, st.bb.x0); x1 = Math.max(x1, st.bb.x1); }
    for (const pc of ps) for (const [u] of pieceUv(pc.st.uv, pc)) { x0 = Math.min(x0, u); x1 = Math.max(x1, u); }
    const head = ps[0], tail = ps[ps.length - 1];
    const entry = (j && joint[j - 1]) || vec(j ? 'lift' : 'start', head.st, head.from, 0.3), exit = joint[j] || vec(j < text.length - 1 ? 'lift' : 'end', tail.st, tail.to, 0.3);
    const rel = (x) => ({ kind: x.kind, at: [r4(x.abs[0] - x0), r4(x.abs[1])], dir: x.dir });
    return { ch: text[j], i: j, rep, word: text, base: r4(base), size: r4(scale), left: r4(x0), width: r4(x1 - x0), body: r4(uprightWidth(I, s, e, scale, both.map((st) => st.uv.map(([u, v]) => (u - (v - base) * ink.shear) / scale)))), pieces, marks: owned[j].length, entry: rel(entry), exit: rel(exit), flagged: why[j].size > 0, why: [...why[j]], by: mine ? 'her' : 'page', ...(mine ? { how: mine.how || 'checked', ...((mine.moved || []).includes(j) ? { moved: true } : {}) } : {}) };
  });
}
/* Where the letters of a cut repetition begin, as a correction holds it: [[stroke, sample], …] for each letter after the
   first; null when the repetition failed. What the correcting page shows and starts from. */
export function beginnings(records) {
  if (!records.length || records.some((r) => !r.pieces.length)) return null;
  return records.slice(1).map((r) => [r.pieces[0].stroke, r.pieces[0].from]);
}

/* ------------------------------------------------------ a stored specimen */
/* What a stored cut was made of: the models, and her corrections. */
const mineKey = (sp) => (sp.cuts && sp.cuts.length ? JSON.stringify(sp.cuts.map((c) => [c.strokes, c.at || null, c.own || null, !!c.out, ...(c.how ? [c.how, c.moved] : [])])) : '');
/* A word with an x says which reading of the crossing it was cut by (hand-cross.js), so that one can change and leave every
   other word's cut as it is. */
const crossKey = (text) => (hasCrossing(text) ? `/x${CROSS_VERSION}` : '');
const madeOf = (sp, models) => `${models.key}/${mineKey(sp).length ? hashOf(mineKey(sp)) : '0'}${crossKey(sp.text)}`;
function hashOf(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(16); }
/* Were its stored glyphs cut by this version, with these models and her corrections as they are now? */
export function isCurrentCut(sp, models = null) {
  return sp.cutVersion === CUT_VERSION && Array.isArray(sp.glyphs) && String(sp.cutModels || '').endsWith(crossKey(sp.text || '')) && (!models || sp.cutModels === madeOf(sp, models));
}
/* Every glyph record of a word specimen: the stored ones while they are current, else cut now. With no models a stale
   word has none. */
export function glyphRecords(sp, models = null) {
  if (!isWordSpecimen(sp)) return [];
  if (isCurrentCut(sp, models)) return sp.glyphs;
  return models ? wordReps(sp).flatMap((rep, k) => cutWord(rep.strokes, sp.text, k, models.letters, correctionOf(sp, rep))) : [];
}
/* The word with its glyphs cut by this version (the ink and everything else as they were). */
export function withCuts(sp, models) {
  const { cutTemplates, ...rest } = sp;                       // version 2's name for what the cut was made with
  return { ...rest, glyphs: glyphRecords(sp, models), cutVersion: CUT_VERSION, cutModels: madeOf(sp, models) };
}
/* `next` is `was` with her word on some of its written copies (`reps`) changed: those copies cut again, here and now. What
   was a current cut stays one; with no models nothing is cut and the worker does it. */
export function recutWords(was, next, reps, models) {
  if (!models || was.cutVersion !== CUT_VERSION || !Array.isArray(was.glyphs)) return next;
  const all = wordReps(next), name = (rep) => rep.strokes.map((s) => s.index).sort((a, b) => a - b).join(), hers = new Set(reps.map(name));
  const glyphs = all.flatMap((rep, k) => (hers.has(name(rep)) ? cutWord(rep.strokes, next.text, k, models.letters, correctionOf(next, rep)) : was.glyphs.filter((g) => g.rep === k)));
  return { ...next, glyphs, ...(isCurrentCut(was, models) ? { cutModels: madeOf(next, models) } : {}) };
}
/* A record's ink as a hand-score unit, so every reader works on a glyph as on a letter. */
export function glyphUnit(sp, rec) {
  const rep = wordReps(sp)[rec.rep];
  if (!rep || !rec.pieces.length) return null;
  const by = new Map(rep.strokes.map((st) => [st.index, st]));
  const strokes = rec.pieces.map((pc) => {
    const st = by.get(pc.stroke);
    if (!st) return null;
    const uv = pieceUv(st.uv, pc);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, len = 0;
    uv.forEach(([u, v], i) => { x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v); if (i) len += Math.hypot(u - uv[i - 1][0], v - uv[i - 1][1]); });
    const smp = sp.strokes[pc.stroke].samples, t = (s) => { const i = Math.floor(s), n = Math.min(smp.length - 1, i + 1); return smp[i][2] + (smp[n][2] - smp[i][2]) * (s - i); };
    return { index: pc.stroke, row: rep.row, uv, ...(pc.cross ? { cross: true } : {}), bb: { x0, y0, x1, y1 }, len, size: Math.max(x1 - x0, y1 - y0), t0: t(pc.from), t1: t(pc.to) };
  });
  return strokes.length && strokes.every(Boolean) ? { row: rep.row, strokes } : null;
}
/* A piece's points: the cut point, the samples inside it, the cut point. */
export function pieceUv(uv, { from, to }) {
  const out = [];
  if (from % 1) out.push(pointAt(uv, from));
  for (let i = Math.ceil(from); i <= Math.floor(to); i++) out.push([uv[i][0], uv[i][1]]);
  if (to % 1) out.push(pointAt(uv, to));
  return out;
}
/* A glyph's unit with `inn` x-heights taken off the start of its first main stroke and `out` off the end of its last
   (pieces are in writing order, marks last). null when that would leave too little to be the letter. */
export function trimJoins(unit, inn, out) {
  if (!inn && !out) return unit;
  const drop = (uv, d) => { let k = 0, L = 0; while (k + 1 < uv.length && L < d) { L += Math.hypot(uv[k + 1][0] - uv[k][0], uv[k + 1][1] - uv[k][1]); k++; } return uv.slice(k); };
  const main = unit.strokes.filter((st) => st.size >= BODY_MIN && !st.cross);          // the late stroke of an x carries no join
  if (!main.length) return null;
  const strokes = unit.strokes.map((st) => {
    let uv = st.uv;
    if (st === main[0]) uv = drop(uv, inn);
    if (st === main[main.length - 1]) uv = drop([...uv].reverse(), out).reverse();
    let len = 0;
    for (let i = 1; i < uv.length; i++) len += Math.hypot(uv[i][0] - uv[i - 1][0], uv[i][1] - uv[i - 1][1]);
    return { ...st, uv, len };
  });
  const total = (l) => l.reduce((a, st) => a + st.len, 0);
  return strokes.every((st) => st.uv.length > 1) && total(strokes) > 0.5 * total(unit.strokes) ? { ...unit, strokes } : null;
}
/* Over a list of records: { glyphs, flagged, share, reps, failed (repetitions), why: { code: letters } }. */
export function cutSummary(all) {
  const why = {}, records = all.filter((r) => !r.why.includes('out'));       // a word she left out is not a failure of the cutting
  let flagged = 0, reps = 0, failed = 0;
  for (const r of records) {
    if (r.flagged) flagged++;
    if (r.i === 0) { reps++; if (r.why.includes('failed')) failed++; }
    for (const w of r.why) why[w] = (why[w] || 0) + 1;
  }
  return { glyphs: records.length, flagged, share: records.length ? flagged / records.length : null, reps, failed, why };
}
/* THE REPORT (Eva, Dec 30): each letter cut out of her words beside the same letter written alone. One row a letter,
   { ch, n, flagged, hers, kept, body, spread, low, high, mm, alone, aloneN, aloneSpread, ratio }. Widths are in x-heights
   of the ruling, set upright, from cut to cut (each letter with its half of the joins), of the kept letters:
     body    the median; low and high, the extremes; mm, the median in millimetres (`ppmOf`: px per mm of a specimen)
     spread  how much a letter varies WHERE IT STANDS: standard deviation over mean among first letters, letters inside
             a word and last letters each on their own, pooled. (A last e runs out into a tail: a different width, not a bad cut.)
     alone   the letter written alone, lead-in and run-out included (aloneWidths), of the ones that look like that letter in
             her words: aloneLike of aloneN (null: it is in no word, so nothing can say). ratio = body / alone */
export function cutReport(glyphs, alone = null, ppmOf = (sp) => sp.surface.pxPerMm) {
  const by = new Map();
  for (const { rec, sp } of glyphs) { if (rec.why.includes('out')) continue; if (!by.has(rec.ch)) by.set(rec.ch, []); by.get(rec.ch).push({ rec, mm: sp.surface.xh / ppmOf(sp) }); }
  return [...by].sort((a, b) => (isCap(a[0]) ? 1 : 0) - (isCap(b[0]) ? 1 : 0) || (a[0] < b[0] ? -1 : 1)).map(([ch, l]) => {
    const kept = l.filter((x) => !x.rec.flagged), w = kept.map((x) => x.rec.body), t = alone && alone.get(ch), body = med(w), a = t ? t.width : null;
    const places = [(r) => r.i === 0, (r) => r.i > 0 && r.i < r.word.length - 1, (r) => r.i > 0 && r.i === r.word.length - 1].map((f) => kept.filter((x) => f(x.rec)).map((x) => x.rec.body)).filter((x) => x.length > 1);
    const free = places.reduce((n, x) => n + x.length - 1, 0);
    return { ch, n: l.length, flagged: l.length - kept.length, hers: l.filter((x) => x.rec.by === 'her' && !x.rec.flagged).length, kept: kept.length, body,
      spread: free ? Math.sqrt(places.reduce((q, x) => q + (x.length - 1) * cvOf(x) ** 2, 0) / free) : null, low: w.length ? Math.min(...w) : null, high: w.length ? Math.max(...w) : null,
      mm: med(kept.map((x) => x.rec.body * x.mm)), alone: a, aloneN: t ? t.n : 0, aloneLike: t ? t.like : null, aloneSpread: t ? t.spread : null, ratio: body != null && a ? body / a : null };
  });
}
/* How many of the letters written alone are the same letter: '6 of 65'. */
export const aloneText = (r) => (!r.aloneN ? '—' : r.aloneLike == null ? `? of ${r.aloneN}` : `${r.aloneLike} of ${r.aloneN}`);
function med(a) { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; }
function cvOf(w) { const m = w.reduce((a, b) => a + b, 0) / w.length; return w.length > 1 && m > 0 ? Math.sqrt(w.reduce((a, b) => a + (b - m) ** 2, 0) / (w.length - 1)) / m : null; }
/* Her letters written alone → Map ch → { n, like, width, spread }, measured as cutReport measures the ones in words. `alone`:
   [{ ch, strokes }] (hand-alone.js); `letters` her learned ones. ONLY THOSE THAT LOOK LIKE THE LETTER IN HER WORDS ARE
   COMPARED (docs/hand-cut-3-plan.md): most of the sheets filed as lowercase a to j on Dec 24 hold capitals, or the letters
   A, B, C, and a width taken from those is another letter's. */
export function aloneWidths(alone, letters = null) {
  const by = new Map();
  for (const { ch, strokes } of alone) {
    const ink = inkOf(strokes, ch), { splits, shear, base, scale } = ink, I = trackOf(splits[0].main.map((st) => st.uv.map(([u, v]) => [(u - (v - base) * shear) / scale, (v - base) / scale])));
    if (I.n < 4) continue;
    if (!by.has(ch)) by.set(ch, { all: [], like: [] });
    const w = uprightWidth(I, 0, I.n - 1, scale);
    by.get(ch).all.push(w);
    if (looksLike(ink, ch, letters)) by.get(ch).like.push(w);
  }
  return new Map([...by].map(([ch, { all, like }]) => { const w = known(ch, letters) ? like : all; return [ch, { n: all.length, like: known(ch, letters) ? like.length : null, width: med(w), spread: w.length > 1 ? cvOf(w) : null }]; }));
}
const known = (ch, letters) => !!letters && (letters.get(ch) || []).some((f) => f.n);
function looksLike(ink, ch, letters) {
  const r = known(ch, letters) && readWord(ink, letters), p = r && pathOf(r.I, r.letters[0].forms, 0, r.I.n - 1, true, true);
  return !!p && offness(r.I, 0, p) <= UNLIKE;
}
