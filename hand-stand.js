/* hand-stand.js — where a letter stands, how tall it is and how it leans, read
   for the TARGET HAND. Pure: no DOM, no storage. Read
   docs/hand-stem-and-height-plan.md first.

   The scoring has its own readers (hand-score.js heightsOf, slantOf) and they
   are not changed: these two are for a letter cut out of a word, which is what
   she chooses.

   THE HEIGHT: from the lowest point the letter stands on to its highest ink,
   the dot of an i or j left out. heightsOf takes the MIDDLE of the letter's
   low turning points, which is right for a letter written alone. Cut from a
   word, the letter's two ends are low turning points too, and they hang in the
   air: its join was taken off there. On Eva's a (from "David") two of the three
   low points were such ends, so the a was read as 0.33 high when it is 0.50; on
   her m (from "time") two of four, 0.56 for 0.72. The smaller the letter, the
   worse. An end is never a place a letter stands, unless nothing is lower.

   THE LEAN: from the STEM only (Eva, Jan 1). A stem is the first long, fairly
   straight stroke the pen is pulled down (of an H and a U, both of them).
   slantOf averages every steep part, so a D was read at 1.8 degrees: its stem
   leans about 14 one way and its bowl 9 the other. A letter with NO stem has no
   lean that can be trusted and is left as she wrote it: reading a round
   letter's long axis instead was tried and checked, and does not work, for that
   axis follows its width against its height. */

import { steepRuns, extrema, DOT_MAX } from './hand-score.js';

/* Letters with no straight stem. S Q O C G are Eva's own list; s o c e are round in the same way. */
export const STEMLESS = 'SQOCGsoce';
export const READING = 2;            // of a stored choice: 2 is the stem and the height above. None: read before Jan 1, 2027

const NEAR = [-0.5, 0.6];            // x-heights about the ruled line a letter may stand within (heightsOf's own)
const AT_END = 0.03;                 // a low point this near the height of an end is that end
const STEM_LEAST = 0.5;              // x-heights: a shorter stroke is not a stem (or has lost too much to its cut to be read)
const STEM_SHARE = 0.5;              // … nor is one under half the letter's height
const STEM_BEND = 0.16;              // the furthest it strays from its own line, over its length: more is a curve (a looped l's stem strays 0.12)
const STEEP = 50;                    // degrees from upright a stem may reach. Of 40 to 60 tried on Eva's 52 choices, the one at which a turned letter
                                     // reads what it was turned to (within a degree, but for an n); slantOf's 40 cuts the curve of a leaning stem in and out
const ALSO = 0.8;                    // as long as this much of the longest
const TWO_STEMS = 'HUu';             // the middle of their two; of any other letter the stem is the first long one written

const vs = (uv) => uv.map((p) => p[1]);
const size = (uv) => { const u = uv.map((p) => p[0]), v = vs(uv); return Math.max(Math.max(...u) - Math.min(...u), Math.max(...v) - Math.min(...v)); };
const asUnit = (strokes) => ({ strokes: strokes.map((uv, index) => ({ index, uv, size: size(uv) })) });

/* Which strokes are marks that stand over the letter: on an i or j whatever lies wholly above the tallest stroke, a dot
   drawn as a dash too; on any letter a speck beside other strokes. → [true, false …] */
export function marksOf(strokes, ch) {
  const tall = strokes.reduce((a, uv, i) => { const v = vs(uv), h = Math.max(...v) - Math.min(...v); return h > a.h ? { i, h, top: Math.max(...v) } : a; }, { i: 0, h: -1, top: 0 });
  return strokes.map((uv, i) => strokes.length > 1 && i !== tall.i && (size(uv) < DOT_MAX || ('ij'.includes(ch) && Math.min(...vs(uv)) >= tall.top)));
}
/* strokes: [[u, v] …] per stroke, v up from the ruled line. → { foot, top, height, low }: where it stands, its highest
   ink, the one above the other, and how far its lowest ink falls below where it stands. */
export function standingOf(strokes, ch) {
  const marks = marksOf(strokes, ch), body = strokes.filter((_, i) => !marks[i]), all = body.flatMap(vs);
  const top = Math.max(...all), lowest = Math.min(...all);
  let foot = lowest;
  if (lowest < NEAR[0]) {                          // it goes below the line: it stands where it turns near the line, or on the line itself
    const low = body.flatMap((uv) => extrema(uv).minima.filter((v) => Math.abs(v - uv[0][1]) > AT_END && Math.abs(v - uv[uv.length - 1][1]) > AT_END)).filter((v) => v > NEAR[0] && v < NEAR[1]);
    foot = low.length ? Math.min(...low) : 0;
  }
  return { foot, top, height: top - foot, low: foot - lowest };
}
/* How far a run strays from the line between its ends, over its length. */
function bendOf(pts) {
  const a = pts[0], b = pts[pts.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return Math.max(...pts.map((p) => Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / L)) / L;
}
/* → { lean, stems: [{ lean, len }] }, degrees from vertical, + leaning right; null when the letter has no stem to read. */
export function stemOf(strokes, ch) {
  if (STEMLESS.includes(ch)) return null;
  const least = Math.max(STEM_LEAST, STEM_SHARE * standingOf(strokes, ch).height), down = steepRuns(asUnit(strokes), STEEP).filter((r) => r.down && r.len >= least && bendOf(r.pts) <= STEM_BEND), most = Math.max(0, ...down.map((r) => r.len));
  const stems = down.filter((r) => r.len >= ALSO * most).slice(0, TWO_STEMS.includes(ch) ? 2 : 1).map(({ lean, len }) => ({ lean, len })), all = stems.reduce((a, r) => a + r.len, 0);
  return stems.length ? { lean: stems.reduce((a, r) => a + r.lean * r.len, 0) / all, stems } : null;
}
