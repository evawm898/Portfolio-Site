/* hand-align.js — lining a written word up with the letters it is known to
   hold. Pure: no DOM, no storage. Read docs/hand-cut-rebuild-plan.md first.

   THE TRANSCRIPTION IS KNOWN (she wrote the word the page asked for), so
   nothing here recognises anything. Each letter is compared, as pen movement,
   with that letter as she writes it alone (its TEMPLATES), and the word is the
   cheapest way of laying its letters along the ink in order:
     - a letter against a stretch of ink: dynamic time warping over how high the
       pen is and which way it is going;
     - ink between two letters that belongs to neither (the join) costs a little
       for its length, more if it falls or runs back;
     - A PEN LIFT IS TRUSTED. A stretch may only run across one where she lifts
       inside that letter when she writes it alone, or at a price;
     - a letter narrower or wider than she ever makes it is not a reading at
       all, however well it matches.
   The height and size of the word's own writing are fitted, never assumed: a
   word is not written on the line, or at the size, of a letter written alone.

   Units are x-heights (u right, v UP). */

export const STEP = 0.15;           // the copy that is compared (x-heights along the ink)
export const P = {
  rise: 1, turn: 0.35, cap: 1,      // what a point costs: height off, direction off, at most
  hold: 0.08, skip: 0.12,           // the pen lingering on one point of the letter; a point of the letter not written
  open: 0.3,                        // this share of a letter's start or end may be missing …
  openSkip: 0.05,                   // … for this much a point (an entry or exit stroke she drops when joining)
  liftIn: 1.2, liftGone: 0.35,      // a lift inside a letter she writes in one go; a letter's own lift, joined up
  join: 0.2, joinMax: 1.6,          // a join, per point; its longest (x-heights)
  joinFall: 0.6, joinBack: 0.6,     // per x-height a join falls, or runs back
  slow: 0.15,                       // a cut where the pen is slow or turning hard is worth this
};
/* What a letter's width may be, from its median alone (`wide`: with a bar that may run on): null bounds a letter never
   measured. */
export const WIDTH_MIN = 0.4, WIDTH_MAX = 2.2, WIDTH_ROOM = 0.45;
export function widthBounds(med, wide = med) { return med == null ? [0, 2] : [med > 0.25 ? WIDTH_MIN * med : 0, Math.max(WIDTH_MAX * wide, wide + WIDTH_ROOM)]; }

/* Strokes of [u, v] → one track every STEP along the ink: { n, u, v, tx, ty, lift, at, slow }. lift[i] = 1 where the
   pen was lifted before point i; at[i] = [stroke, fractional sample]. */
export function trackOf(strokes, step = STEP) {
  const u = [], v = [], tx = [], ty = [], lift = [], at = [], slow = [];
  strokes.forEach((uv, k) => {
    const a0 = u.length, pts = [];
    pts.push([uv[0][0], uv[0][1], 0]);
    let total = 0;
    for (let i = 1; i < uv.length; i++) total += Math.hypot(uv[i][0] - uv[i - 1][0], uv[i][1] - uv[i - 1][1]);
    const n = Math.max(1, Math.round(total / step)), d = total / n;
    let i = 1, acc = 0;
    for (let m = 1; m <= n && total > 0; m++) {
      const want = m === n ? total : m * d;
      while (i < uv.length - 1 && acc + Math.hypot(uv[i][0] - uv[i - 1][0], uv[i][1] - uv[i - 1][1]) < want) { acc += Math.hypot(uv[i][0] - uv[i - 1][0], uv[i][1] - uv[i - 1][1]); i++; }
      const L = Math.hypot(uv[i][0] - uv[i - 1][0], uv[i][1] - uv[i - 1][1]), f = L ? Math.min(1, (want - acc) / L) : 1;
      pts.push([uv[i - 1][0] + (uv[i][0] - uv[i - 1][0]) * f, uv[i - 1][1] + (uv[i][1] - uv[i - 1][1]) * f, m === n ? uv.length - 1 : i - 1 + f]);
    }
    pts.forEach((p, m) => {
      const a = pts[Math.max(0, m - 1)], b = pts[Math.min(pts.length - 1, m + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      u.push(p[0]); v.push(p[1]); tx.push((b[0] - a[0]) / L); ty.push((b[1] - a[1]) / L); lift.push(m === 0 && k > 0 ? 1 : 0); at.push([k, p[2]]);
      slow.push(b[2] - a[2]);
    });
    // how slow: samples per step against this stroke's own middle (the pen's speed, without a clock)
    const mine = slow.slice(a0).sort((x, y) => x - y), mid = mine[mine.length >> 1] || 1;
    for (let m = a0; m < slow.length; m++) {
      const q = Math.max(a0, m - 1), r = Math.min(slow.length - 1, m + 1);
      const bend = (1 - (tx[q] * tx[r] + ty[q] * ty[r])) / 2;
      slow[m] = Math.min(1, Math.max(0, slow[m] / mid - 1) / 2 + bend);
    }
  });
  const F = (a) => Float64Array.from(a);
  return { n: u.length, u: F(u), v: F(v), tx: F(tx), ty: F(ty), lift: Uint8Array.from(lift), at, slow: F(slow) };
}

/* DTW of template T against ink I from point s: fills out[e - s] with the cost of the stretch s..e, e < s + max. */
function dtw(I, T, s, max, out, base, scale, prev, cur) {
  const K = T.n, open = Math.floor(P.open * K), { rise, turn, cap, hold, skip, openSkip, liftIn, liftGone } = P;
  const end = Math.min(I.n, s + max);
  for (let i = s; i < end; i++) {
    const v = (I.v[i] - base) / scale, x = I.tx[i], y = I.ty[i], il = i > s && I.lift[i];
    let best = Infinity, low = Infinity;
    for (let k = 0; k < K; k++) {
      let d = rise * Math.abs(v - T.v[k]) + turn * (1 - x * T.tx[k] - y * T.ty[k]);
      if (d > cap) d = cap;
      const tl = T.lift[k];
      let c;
      if (i === s) c = k <= open ? k * openSkip : Infinity;
      else {
        c = prev[k] + hold + (il ? liftIn : 0);
        if (k > 0) {
          const a = prev[k - 1] + (il ? (tl ? 0 : liftIn) : tl ? liftGone : 0);
          if (a < c) c = a;
          if (k > 1) { const b = prev[k - 2] + skip + (il ? (tl || T.lift[k - 1] ? 0 : liftIn) : tl || T.lift[k - 1] ? liftGone : 0); if (b < c) c = b; }
          if (k > 2) { const b = prev[k - 3] + 2 * skip + (il ? (tl || T.lift[k - 1] || T.lift[k - 2] ? 0 : liftIn) : tl || T.lift[k - 1] || T.lift[k - 2] ? liftGone : 0); if (b < c) c = b; }
        }
      }
      cur[k] = c + d;
      if (cur[k] < low) low = cur[k];
      const miss = K - 1 - k;
      if (miss <= open) { const f = cur[k] + miss * openSkip; if (f < best) best = f; }
    }
    if (best < out[i - s]) out[i - s] = best;
    if (low > GIVE_UP + GIVE_UP_RATE * (i - s)) return;        // nothing that begins like this is this letter
    const t = prev; prev = cur; cur = t;
  }
}

const GIVE_UP = 2, GIVE_UP_RATE = 0.35;
const BAND = 0.2, BAND_LEN = 14;     // a letter begins within this share of the word (or this many points) of its place
const FOOT = 0.35;
const MAX_K = 256;
/* Every reading of `letters` ([{ templates: [track], width, wide }]) along ink track I. Returns null when no reading keeps
   every letter inside its width; else { cost, spans: [[s, e]], costs, and per boundary falls
   (how far the pen comes down inside the join) and margin (how much dearer the best reading that cuts elsewhere is) }. */
export function align(I, letters, { base = 0, scale = 1, shear = 0, margins = true } = {}) {
  const n = I.n, J = letters.length, A = new Float64Array(MAX_K), B = new Float64Array(MAX_K);
  const up = Float64Array.from(I.u, (x, i) => x - (I.v[i] - base) * shear);
  const longest = letters.map((l) => Math.min(n, Math.ceil(1.9 * Math.max(8, ...l.templates.map((t) => t.n)) + 4)));
  const memo = new Map();
  const seg = (j, s) => {
    const key = letters[j].key ?? j;
    let m = memo.get(key); if (!m) memo.set(key, m = new Array(n));
    if (m[s]) return m[s];
    const L = letters[j], max = longest[j], out = new Float64Array(max).fill(Infinity);
    if (L.templates.length) for (const T of L.templates) dtw(I, T, s, max, out, base, scale, A, B);
    else for (let e = s; e < Math.min(n, s + max); e++) out[e - s] = 0.22 * (e - s + 1) + (e > s && I.lift[e] ? P.liftIn / 2 : 0) + (e - s < 3 ? 1 : 0);   // never written alone: anything of a letter's size
    const [lo, hi] = widthBounds(L.width, L.wide);
    let x0 = Infinity, x1 = -Infinity;
    for (let e = s; e < Math.min(n, s + max); e++) { if (up[e] < x0) x0 = up[e]; if (up[e] > x1) x1 = up[e]; const w = (x1 - x0) / scale; if (w > hi || w < lo) out[e - s] = Infinity; }
    m[s] = out;
    return out;
  };
  // where each letter can begin, from how much ink the letters before it usually take
  const ink = letters.map((l) => (l.templates.length ? l.templates[0].n : 25)), total = ink.reduce((a, b) => a + b, 0), room = Math.max(BAND * n, BAND_LEN);
  const first = ink.map((_, j) => (ink.slice(0, j).reduce((a, b) => a + b, 0) / total) * n);
  const joinMax = Math.round(P.joinMax / STEP);
  // from the last point of one letter to the first of the next
  const joinCost = (e, s) => {
    let fall = 0, back = 0, lifts = 0;
    for (let i = e + 1; i <= s; i++) {
      if (I.lift[i]) { lifts++; continue; }
      if (I.v[i] < I.v[i - 1]) fall += I.v[i - 1] - I.v[i];
      if (up[i] < up[i - 1]) back += up[i - 1] - up[i];
    }
    const cut = lifts ? 0 : P.slow * (1 - Math.max(I.slow[e], I.slow[Math.min(n - 1, e + 1)]));
    return P.join * (s - e - 1) + (P.joinFall * fall + P.joinBack * back) / scale + (lifts > 1 ? P.liftIn * (lifts - 1) : 0) + cut;
  };
  const jc = new Array(n);
  const joins = (e) => { if (!jc[e]) { jc[e] = []; for (let s = e + 1; s < Math.min(n, e + 2 + joinMax); s++) jc[e].push(joinCost(e, s)); } return jc[e]; };
  const F = [], from = [], S = [], via = [];
  let start = new Float64Array(n).fill(Infinity);
  for (let s = 0; s <= Math.min(joinMax, n - 1); s++) start[s] = P.join * s;
  for (let j = 0; j < J; j++) {
    S.push(start);
    const f = new Float64Array(n).fill(Infinity), b = new Int32Array(n).fill(-1);
    for (let s = 0; s < n; s++) {
      if (start[s] === Infinity) continue;
      if (Math.abs(s - first[j]) > room) { start[s] = Infinity; continue; }
      const c = seg(j, s);
      for (let e = s; e < Math.min(n, s + c.length); e++) { const t = start[s] + c[e - s]; if (t < f[e]) { f[e] = t; b[e] = s; } }
    }
    F.push(f); from.push(b);
    if (j === J - 1) break;
    const next = new Float64Array(n).fill(Infinity), w = new Int32Array(n).fill(-1);
    for (let e = 0; e < n; e++) if (f[e] < Infinity) joins(e).forEach((c, q) => { const s = e + 1 + q, t = f[e] + c; if (t < next[s]) { next[s] = t; w[s] = e; } });
    via.push(w); start = next;
  }
  const tail = (e) => (n - 1 - e <= joinMax ? P.join * (n - 1 - e) : Infinity);
  let cost = Infinity, last = -1;
  for (let e = 0; e < n; e++) { const t = F[J - 1][e] + tail(e); if (t < cost) { cost = t; last = e; } }
  if (cost === Infinity) return null;
  const spans = new Array(J);
  for (let j = J - 1, e = last; j >= 0; j--) { const s = from[j][e]; spans[j] = [s, e]; if (j) e = via[j - 1][s]; }
  const costs = spans.map(([s, e], j) => seg(j, s)[e - s]);
  let margin = null;
  if (margins) {
    // the best reading that puts a boundary somewhere else: forward and backward costs through every other place
    margin = new Array(J - 1);
    let R = new Float64Array(n);
    for (let e = 0; e < n; e++) R[e] = tail(e);
    for (let j = J - 1; j >= 1; j--) {
      const G = new Float64Array(n).fill(Infinity);           // letter j starts at s, everything after it read best
      for (let s = 0; s < n; s++) { if (S[j][s] === Infinity) continue; const c = seg(j, s); for (let e = s; e < Math.min(n, s + c.length); e++) { const t = c[e - s] + R[e]; if (t < G[s]) G[s] = t; } }
      const mid = (spans[j - 1][1] + spans[j][0]) / 2, far = ELSEWHERE / STEP;
      let alt = Infinity;
      const Q = new Float64Array(n).fill(Infinity);
      for (let e = 0; e < n; e++) {
        if (F[j - 1][e] === Infinity) continue;
        joins(e).forEach((c, q) => { const s = e + 1 + q, t = c + G[s]; if (t < Q[e]) Q[e] = t; if (Math.abs((e + s) / 2 - mid) > far && F[j - 1][e] + t < alt) alt = F[j - 1][e] + t; });
      }
      margin[j - 1] = alt - cost;
      R = Q;
    }
  }
  // how far the pen comes DOWN to the foot of the letters inside each join, in x-heights: a join has no downstroke, a
  // letter passed over has (into an e it does dip, but only to the middle)
  const falls = spans.slice(1).map(([s], j) => { let deepest = 0, hi = I.v[spans[j][1]]; for (let i = spans[j][1] + 1; i <= s; i++) { if (I.lift[i]) hi = I.v[i]; hi = Math.max(hi, I.v[i]); if ((I.v[i] - base) / scale < FOOT) deepest = Math.max(deepest, hi - I.v[i]); } return deepest / scale; });
  return { cost, spans, costs, falls, margin };
}
/* Another reading counts as another one when it moves a cut by more than this along the ink. */
export const ELSEWHERE = 0.45;

/* One written thing against one template, end to end: the cost per point. */
export function likeness(I, T, base = 0) {
  const out = new Float64Array(I.n).fill(Infinity);
  dtw(I, T, 0, I.n, out, base, 1, new Float64Array(MAX_K), new Float64Array(MAX_K));
  return out[I.n - 1] / I.n;
}
/* What the stretch s..e of the ink costs as each of `templates`: the least. */
export function stretchCost(I, s, e, templates, base = 0, scale = 1) {
  const out = new Float64Array(e - s + 1).fill(Infinity);
  for (const T of templates) dtw(I, T, s, e - s + 1, out, base, scale, new Float64Array(MAX_K), new Float64Array(MAX_K));
  return out[e - s];
}
