/* hand-cross.js — x and X: the letters made of two strokes that cross. Pure: no
   DOM, no storage. Read docs/hand-crossing-letters-plan.md first.

   Laying a word's letters along its ink in pen order asks where one letter's
   ink gives way to the next. An x answers that badly: its second stroke starts
   again at the top, runs back over the first, may go up or down, and may be put
   in after the rest of the word. BOTH STROKES ARE THE X WHATEVER THEIR ORDER, so
   nothing is asked about the crossing. It is found on the paper, from the shape
   of the ink alone, and only then is the word read: the x is the ink between the
   tips of its four arms, and all that is left to find is where the letter before
   it ends and the one after it begins.

   A CROSSING is two passes of the pen that meet, each going on from there to a
   tip above and a tip below, with the two tips above apart and the two below
   apart. (A loop also crosses itself, but two of its tips are one: the l at the
   top, the y at the bottom.) Two bows back to back that only touch are one too,
   when they are two strokes. */

export const CROSSED = 'xX';
export const CROSS_VERSION = 1;                  // bump when the cut of a word with an x in it can move; no other word depends on it
export const hasCrossing = (text) => /x/i.test(text);

const APART = 0.2;                               // the tips above, and the tips below, are at least this far apart (upright)
const TOUCH = 0.15;                              // two bows this close touch
const SAG = 0.05;                                // an arm may waver this much and still be one arm
/* What an arm must reach, in the word's x-heights: above and below the crossing; how high the upper tips stand; how low
   the lower ones; where the crossing may lie. */
const TALL = 1.15;                               // an arm that runs on up into the stem of a tall letter ends here
const SMALL = { reach: 0.2, top: [0.5, 1.6], foot: [-0.6, 0.45], at: [0.05, 1.05] };
const CAPITAL = { reach: 0.35, top: [1, 3], foot: [-0.6, 0.6], at: [0.3, 1.8] };

/* From point i the way `d` along the ink to the tip of the arm: as far as it goes on rising (or falling). */
function tip(I, i, d, up) {
  let best = i;
  for (let k = i; k >= 0 && k < I.n; k += d) {
    if (k !== i && I.lift[d > 0 ? k : k + 1]) break;
    const more = up ? I.v[k] - I.v[best] : I.v[best] - I.v[k];
    if (more > 0) best = k; else if (more < -SAG) break;
  }
  return best;
}
/* Where segments p → p+1 and q → q+1 of the ink cross, as a share of the first; null when they do not. */
function meet(I, p, q) {
  const ax = I.u[p + 1] - I.u[p], ay = I.v[p + 1] - I.v[p], bx = I.u[q + 1] - I.u[q], by = I.v[q + 1] - I.v[q], d = ax * by - ay * bx;
  if (Math.abs(d) < 1e-9) return null;
  const cx = I.u[q] - I.u[p], cy = I.v[q] - I.v[p], s = (cx * by - cy * bx) / d, t = (cx * ay - cy * ax) / d;
  return s >= 0 && s <= 1 && t >= 0 && t <= 1 ? s : null;
}
/* Every crossing on a track that could be this letter's: { first: [from, to], second: [from, to], v }, the points of the two
   passes from tip to tip, in the order they were written. */
export function crossingsOf(I, ch) {
  const want = ch === 'X' ? CAPITAL : SMALL, found = new Map(), inside = (x, [a, b]) => x >= a && x <= b;
  for (let p = 0; p < I.n - 1; p++) {
    if (I.lift[p + 1] || !inside(I.v[p], [want.at[0] - 0.2, want.at[1] + 0.2])) continue;
    for (let q = p + 3; q < I.n - 1; q++) {
      if (I.lift[q + 1]) continue;
      const near = Math.hypot(I.u[p] - I.u[q], I.v[p] - I.v[q]);
      if (near > 0.45) continue;
      const s = meet(I, p, q);
      if (s == null && near > TOUCH) continue;
      const v = I.v[p] + (s ?? 0) * (I.v[p + 1] - I.v[p]);
      if (!inside(v, want.at)) continue;
      const arms = [p, q].map((i) => { const rises = I.v[i + 1] >= I.v[i], a = tip(I, i, -1, !rises), b = tip(I, i + 1, 1, rises); return { a, b, top: rises ? b : a, foot: rises ? a : b }; });
      if (ch !== 'X' && I.at[p][0] !== I.at[q][0]) for (const x of arms) if (I.v[x.top] > want.top[1]) { const d = x.top === x.b ? -1 : 1; while (I.v[x.top] > TALL && x.top !== (d < 0 ? x.a : x.b)) x.top += d; if (d < 0) x.b = x.top; else x.a = x.top; }
      const [A, B] = arms;
      if (A.b >= B.a || arms.some((x) => I.v[x.top] - v < want.reach || v - I.v[x.foot] < want.reach || !inside(I.v[x.top], want.top) || !inside(I.v[x.foot], want.foot))) continue;
      const top = I.u[A.top] - I.u[B.top], foot = I.u[A.foot] - I.u[B.foot];
      if (Math.abs(top) < APART || Math.abs(foot) < APART) continue;
      // strokes that cross change sides; two that touch keep theirs, and the pen was lifted between them (one stroke touching itself is a bowl)
      if (s != null ? top * foot > 0 : top * foot < 0 || I.at[p][0] === I.at[q][0]) continue;
      const id = `${A.a}/${A.b}/${B.a}/${B.b}`, was = found.get(id);
      if (!was || (s != null && !was.over)) found.set(id, { first: [A.a, A.b], second: [B.a, B.b], v, over: s != null });
    }
  }
  return [...found.values()];
}

const TAIL = 0.45;                               // a stroke that is an arm to its ends, give or take this much ink at each, is nothing but the arm
const MOST = 8;                                  // ways of placing the x's of a word that are tried
/* The ways the x's of a word can lie in its ink: each { aside: [{ st, letter }], arms: Map letter → [[stroke, from, to], …] }.
   `aside`: a second stroke that was put in after the letters that follow. It is the x's, and out of the line of writing.
   Arms are named by stored stroke and sample, so they hold however the word is set upright and sized. */
export function placings(I, main, text, step) {
  const at = (i) => I.at[i], named = ([a, b]) => [main[at(a)[0]].index, at(a)[1], at(b)[1]];
  const ends = main.map((_, k) => { let a = -1, b = -1; for (let i = 0; i < I.n; i++) if (I.at[i][0] === k) { if (a < 0) a = i; b = i; } return [a, b]; });
  const letters = [...text].flatMap((ch, j) => (CROSSED.includes(ch) ? [{ ch, j }] : []));
  let ways = [{ aside: [], arms: new Map(), last: -1 }];
  for (const { ch, j } of letters) {
    const next = [], found = crossingsOf(I, ch);
    for (const w of ways) for (const { first, second } of found) {
      if (first[0] <= w.last || w.aside.some((x) => x.st === main[at(second[0])[0]])) continue;
      next.push({ aside: w.aside, arms: new Map([...w.arms, [j, [named(first), named(second)]]]), last: second[1] });
      const k = at(second[0])[0], [a, b] = ends[k];
      if (k !== at(first[0])[0] && (second[0] - a) * step <= TAIL && (b - second[1]) * step <= TAIL && main.length > 1) next.push({ aside: [...w.aside, { st: main[k], letter: j }], arms: new Map([...w.arms, [j, [named(first)]]]), last: first[1] });
    }
    ways = next.slice(0, MOST * 2);
  }
  return ways;
}
/* The arms of a way as points of a track: { lo, hi, mine: a point is on an arm }, or null when they are not in order in it. */
export function anchorsOn(I, main, arms) {
  const out = new Map();
  for (const [j, list] of arms) {
    const mine = new Uint8Array(I.n);
    let lo = -1, hi = -1;
    for (const [stroke, from, to] of list) { const k = main.findIndex((st) => st.index === stroke); for (let i = 0; i < I.n; i++) if (I.at[i][0] === k && I.at[i][1] >= from - 1e-6 && I.at[i][1] <= to + 1e-6) { mine[i] = 1; if (lo < 0) lo = i; hi = i; } }
    if (lo < 0) return null;
    out.set(j, { lo, hi, mine });
  }
  return out;
}
