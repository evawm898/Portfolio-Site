/* hand-align.js — laying the letters of a KNOWN word along its ink. Pure
   arithmetic: no DOM, no storage. Read docs/hand-cut-3-plan.md first.

   Nothing here recognises anything: the word is known, and the question is
   only where each letter ends. A letter is a MODEL: a row of states, each
   saying how high the pen is and which way it is going at that point of the
   letter, and how much that varies in her writing. The word is the cheapest
   way of passing through its letters' states, in order, over all the ink:
     - A PEN LIFT IS AN ANCHOR. A cut at a lift costs nothing; a lift inside a
       letter costs a lot, unless she lifts inside that letter;
     - a cut in the middle of a stroke is cheapest at a low point, or where the
       pen runs level;
     - a letter much wider or narrower than she makes it costs more.
   Units are the word's own x-heights (u right, set upright; v up from where
   the word rests). */

/* EVERYTHING COMPARED LIES ON ONE GRID. Two ways of passing through a level stretch of ink cost the same, and a sum of
   unrounded terms decides such a tie by its last bit, which is not the same in Safari, Chrome and Node: the letters
   learned then drift apart. Sums of grid values are exact, so a tie is a tie everywhere and the first way wins. */
const GRID = 2 ** 20;
export const onGrid = (x) => Math.round(x * GRID) / GRID;
export const STEP = 0.14;             // the copy that is compared (x-heights along the ink)
export const P = {
  weight: 0.35,                       // neighbouring points say much the same thing: each counts for this much
  far: 9,                             // a point further off than this stops getting worse as fast
  hold: 0.12, skip: 0.3,              // the pen lingering on one state; a state passed over
  open: 0.45, openSkip: 0.25, ends: 0.4,   // this share of a letter's start or end may be missing, for this much a state (× ends at a word's own ends)
  liftIn: 7, liftOwn: 0.4,            // a lift inside a letter; inside one she lifts in
  cut: 2.2, valley: 1.6,              // a cut inside a stroke; what a low point takes off it
  width: 0.5, widthMax: 6,
  beam: 14,                           // a state this much dearer than the best one at the same point is dropped
};
for (const k of Object.keys(P)) P[k] = onGrid(P[k]);
const REF = onGrid(Math.log(0.28 * 0.5 * 0.5)), NOTHING = onGrid(P.weight * 2.5);      // a point of ink no letter is known for, or on the way into or out of an x

/* Strokes of [u, v] → one track every STEP along the ink: { n, u, v, tx, ty, lift, at }. lift[i] = 1 where the pen was
   lifted before point i; at[i] = [stroke, fractional sample]. */
export function trackOf(strokes, step = STEP) {
  const u = [], v = [], tx = [], ty = [], lift = [], at = [];
  strokes.forEach((uv, k) => {
    const pts = [[uv[0][0], uv[0][1], 0]], L = new Float64Array(uv.length);
    for (let i = 1; i < uv.length; i++) L[i] = L[i - 1] + Math.hypot(uv[i][0] - uv[i - 1][0], uv[i][1] - uv[i - 1][1]);
    const total = L[uv.length - 1], n = Math.max(1, Math.round(total / step));
    for (let m = 1, i = 1; m <= n && total > 0; m++) {
      const want = (total * m) / n;
      while (i < uv.length - 1 && L[i] < want) i++;
      const d = L[i] - L[i - 1], f = d ? Math.min(1, (want - L[i - 1]) / d) : 1;
      pts.push([uv[i - 1][0] + (uv[i][0] - uv[i - 1][0]) * f, uv[i - 1][1] + (uv[i][1] - uv[i - 1][1]) * f, m === n ? uv.length - 1 : i - 1 + f]);
    }
    pts.forEach((p, m) => {
      const a = pts[Math.max(0, m - 1)], b = pts[Math.min(pts.length - 1, m + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      u.push(p[0]); v.push(p[1]); tx.push((b[0] - a[0]) / d); ty.push((b[1] - a[1]) / d); lift.push(m === 0 && k > 0 ? 1 : 0); at.push([k, p[2]]);
    });
  });
  const F = (a) => Float64Array.from(a, onGrid);
  return { n: u.length, u: F(u), v: F(v), tx: F(tx), ty: F(ty), lift: Uint8Array.from(lift), at };
}
/* Part of a track, s..e, as a track of its own. */
export function part(I, s, e) {
  const c = (a) => a.subarray(s, e + 1), lift = Uint8Array.from(c(I.lift));
  lift[0] = 0;
  return { n: e - s + 1, u: c(I.u), v: c(I.v), tx: c(I.tx), ty: c(I.ty), lift };
}

/* What every point of the ink costs in every state of a model. */
function emission(I, M) {
  const { K, m, iv, lg } = M, E = new Float64Array(I.n * K);
  for (let i = 0; i < I.n; i++) for (let k = 0, q = 0; k < K; k++, q += 3) {
    const a = I.v[i] - m[q], b = I.tx[i] - m[q + 1], c = I.ty[i] - m[q + 2];
    let d = 0.5 * (a * a * iv[q] + b * b * iv[q + 1] + c * c * iv[q + 2]);
    if (d > P.far) d = P.far + Math.log(d - P.far + 1);
    E[i * K + k] = onGrid(P.weight * (d + lg[k] - REF));
  }
  return E;
}
/* The cost of s..e as this model for every e, into out[e - s]. */
function stretch(I, M, E, s, out, first, last) {
  const { K } = M, open = Math.floor(P.open * K), li = M.lifts ? P.liftOwn : P.liftIn, N = Math.min(I.n, s + out.length);
  const sk = onGrid(P.openSkip * (first ? P.ends : 1)), so = onGrid(P.openSkip * (last ? P.ends : 1)), { hold, skip, beam } = P;
  let p = new Float64Array(K + 2).fill(Infinity), c = new Float64Array(K + 2).fill(Infinity), lo = 0, hi = open;
  for (let k = 0; k <= open; k++) p[k] = k * sk + E[s * K + k];
  for (let i = s; i < N; i++) {
    if (i > s) {
      const L = I.lift[i] ? li : 0, top = Math.min(K - 1, hi + 2);
      let low = Infinity;
      for (let k = lo; k <= top; k++) {
        let x = p[k] + hold;
        if (k && p[k - 1] < x) x = p[k - 1];
        if (k > 1 && p[k - 2] + skip < x) x = p[k - 2] + skip;
        x += L + E[i * K + k]; c[k] = x;
        if (x < low) low = x;
      }
      for (let k = Math.max(0, lo - 2); k < lo; k++) c[k] = Infinity;
      let a = lo, b = top;
      while (a < b && c[a] > low + beam) c[a++] = Infinity;
      while (b > a && c[b] > low + beam) c[b--] = Infinity;
      for (let k = b + 1; k <= Math.min(K + 1, top + 2); k++) c[k] = Infinity;
      lo = a; hi = b;
      const t = p; p = c; c = t;
    }
    let best = Infinity;
    for (let k = Math.max(lo, K - 1 - open); k <= hi; k++) { const x = p[k] + (K - 1 - k) * so; if (x < best) best = x; }
    if (best < out[i - s]) out[i - s] = best;
  }
}
/* What cutting after each point costs: nothing at a lift. */
function cutCosts(I) {
  const C = new Float64Array(I.n), w = 3;
  for (let e = 0; e < I.n - 1; e++) {
    if (I.lift[e + 1]) continue;
    let low = true;
    for (let i = Math.max(0, e - w); i <= Math.min(I.n - 1, e + w); i++) if (I.v[i] < I.v[e] - 0.03) low = false;
    C[e] = onGrid(P.cut - (low ? P.valley : Math.max(0, 0.5 * P.valley * (1 - 1.5 * Math.abs(I.ty[e])))));
  }
  return C;
}
const mid = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };

/* The quick reading: the same states in one chain, widths left out → null, or { cost, spans }. It settles the word's size
   and roughly where each letter lies; `align` then looks only near there. */
export function rough(I, letters) {
  const n = I.n, J = letters.length, C = cutCosts(I);
  const flat = { K: 14, m: null, pc: 0, lifts: false };          // a letter nothing is known of: any ink
  const held = letters.map((l) => (l.arms ? { cost: Infinity, from: -1 } : null));
  const nets = letters.map((l, j) => (l.arms ? [] : l.forms.length ? l.forms : [flat]).map((M) => ({
    M, E: M.m ? emission(I, M) : null, open: Math.floor(P.open * M.K), sk: onGrid(P.openSkip * (j === 0 ? P.ends : 1)), so: onGrid(P.openSkip * (j === J - 1 ? P.ends : 1)),
    p: new Float64Array(M.K).fill(Infinity), q: new Float64Array(M.K), a: new Int32Array(M.K), b: new Int32Array(M.K) })));
  const from = letters.map(() => new Int32Array(n)), out = new Float64Array(J).fill(Infinity);
  let into = new Float64Array(J).fill(Infinity);                 // the cost of letter j beginning at this point
  into[0] = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < J; j++) {
      let best = Infinity, when = -1;
      if (held[j]) {
        // an x: begun before its first arm, over after its last, whatever lies between
        const { lo, hi, mine } = letters[j].arms, h = held[j];
        if (i <= lo && into[j] <= h.cost) { h.cost = into[j]; h.from = i; }
        if (!mine[i]) h.cost += NOTHING;       // its way in or out
        if (i >= hi) { best = h.cost; when = h.from; }
      }
      if (n - i >= 3 * (J - 1 - j)) for (const N of nets[j]) {
        const { M, E, open, sk, so, p, q, a, b } = N, { K } = M, L = I.lift[i] ? (M.lifts ? P.liftOwn : P.liftIn) : 0, x0 = into[j] + M.pc;
        for (let k = 0; k < K; k++) {
          let x = p[k] + P.hold, s = a[k];
          if (k && p[k - 1] < x) { x = p[k - 1]; s = a[k - 1]; }
          if (k > 1 && p[k - 2] + P.skip < x) { x = p[k - 2] + P.skip; s = a[k - 2]; }
          x += L;
          if (k <= open && x0 + k * sk < x) { x = x0 + k * sk; s = i; }
          x += E ? E[i * K + k] : NOTHING;
          q[k] = x; b[k] = s;
          if (k >= K - 1 - open) { const f = x + (K - 1 - k) * so; if (f < best) { best = f; when = s; } }
        }
        N.p = q; N.q = p; N.a = b; N.b = a;
      }
      out[j] = best; from[j][i] = when;
    }
    into = new Float64Array(J).fill(Infinity);
    if (i < n - 1) for (let j = 1; j < J; j++) into[j] = out[j - 1] + C[i];
  }
  if (!(out[J - 1] < Infinity)) return null;
  const spans = new Array(J);
  for (let j = J - 1, e = n - 1; j >= 0; j--) { const s = from[j][e]; if (s < 0 || s > e) return null; spans[j] = [s, e]; e = s - 1; }
  return { cost: out[J - 1], spans };
}

/* `near`: spans from `rough`, to look around. `letters`: each { key, forms: [model] } ([] when nothing is known of it). `fixed`: her own cuts, the last point of every
   letter but the last. A letter with `arms` { lo, hi, mine } (an x, hand-cross.js) covers lo..hi and has no shape to be compared with. → null, or { cost, spans: [[s, e]], costs, margin } — margin[j]: how much dearer the best reading
   is that cuts elsewhere between letters j and j + 1 (only when asked for). */
export function align(I, letters, { margins = false, fixed = null, near = null } = {}) {
  const n = I.n, J = letters.length, C = cutCosts(I);
  const len = letters.map((l) => (l.forms.length ? mid(l.forms.map((m) => m.lm)) : 14)), total = len.reduce((a, b) => a + b, 0);
  const Es = new Map(), memo = new Map();
  const seg = (j, s) => {
    const first = j === 0, last = j === J - 1, { arms } = letters[j], id = `${letters[j].key}${first ? '<' : ''}${last ? '>' : ''}${arms ? `${j}/` : ''}${s}`;
    let o = memo.get(id);
    if (o) return o;
    if (arms) {
      o = new Float64Array(n - s).fill(Infinity);
      if (s <= arms.lo) for (let i = s, c = 0; i < n; i++) { if (!arms.mine[i]) c += NOTHING; if (i >= arms.hi) o[i - s] = c; }
      memo.set(id, o);
      return o;
    }
    o = new Float64Array(Math.min(Math.round((last ? 2.4 : 1.9) * len[j] + 8), n - s)).fill(Infinity);
    if (!letters[j].forms.length) for (let i = 0; i < o.length; i++) o[i] = onGrid(0.1 * Math.abs(i - 14)) + NOTHING * (i + 1);
    for (const M of letters[j].forms) {
      let E = Es.get(M); if (!E) Es.set(M, E = emission(I, M));
      const q = new Float64Array(o.length).fill(Infinity);
      stretch(I, M, E, s, q, first, last);
      let a = Infinity, b = -Infinity;
      for (let i = 0; i < q.length; i++) {
        const u = I.u[s + i]; if (u < a) a = u; if (u > b) b = u;
        if (q[i] === Infinity) continue;
        const w = (b - a - M.wm) / M.ws, x = q[i] + M.pc + onGrid(Math.min(P.widthMax, P.width * w * w) * ((first || last) && w > 0 ? 0.5 : 1));
        if (x < o[i]) o[i] = x;
      }
    }
    memo.set(id, o);
    return o;
  };
  const F = [], from = [];
  let start = new Float64Array(n).fill(Infinity), at = 0;
  start[0] = 0;
  for (let j = 0; j < J; j++) {
    const f = new Float64Array(n).fill(Infinity), b = new Int32Array(n).fill(-1), want = (at / total) * n, room = Math.max(12, 0.28 * n);
    const end = fixed ? (j < J - 1 ? fixed[j] : n - 1) : null;
    for (let s = 0; s < n; s++) {
      if (start[s] === Infinity || (!fixed && j && Math.abs(s - (near ? near[j][0] : want)) > (near ? AROUND : room)) || (!fixed && n - s < 3 * (J - j))) continue;
      const o = seg(j, s);
      if (fixed) { const c = end - s < o.length && o[end - s] < Infinity ? o[end - s] : 50; if (end >= s) { f[end] = start[s] + c; b[end] = s; } continue; }
      for (let i = 2; i < o.length; i++) { const t = start[s] + o[i]; if (t < f[s + i]) { f[s + i] = t; b[s + i] = s; } }
    }
    F.push(f); from.push(b); at += len[j];
    if (j === J - 1) break;
    start = new Float64Array(n).fill(Infinity);
    for (let e = 0; e < n - 1; e++) if (f[e] < Infinity) start[e + 1] = f[e] + C[e];
  }
  const cost = F[J - 1][n - 1];
  if (!(cost < Infinity)) return null;
  const spans = new Array(J);
  for (let j = J - 1, e = n - 1; j >= 0; j--) { const s = from[j][e]; spans[j] = [s, e]; e = s - 1; }
  const costs = spans.map(([s, e], j) => { const o = seg(j, s); return e - s < o.length ? o[e - s] : Infinity; });
  let margin = null;
  if (margins && !fixed) {
    margin = [];
    let R = new Float64Array(n).fill(Infinity);
    R[n - 1] = 0;
    for (let j = J - 1; j >= 1; j--) {
      const Q = new Float64Array(n).fill(Infinity), here = spans[j - 1][1], far = ELSEWHERE / STEP;
      let alt = Infinity;
      for (let e = 0; e < n - 1; e++) {
        if (F[j - 1][e] === Infinity) continue;
        const o = seg(j, e + 1);
        let g = Infinity;
        for (let i = 2; i < o.length; i++) { const t = o[i] + R[e + 1 + i]; if (t < g) g = t; }
        Q[e] = g + C[e];
        if (Math.abs(e - here) > far && F[j - 1][e] + Q[e] < alt) alt = F[j - 1][e] + Q[e];
      }
      margin[j - 1] = alt - cost;
      R = Q;
    }
  }
  return { cost, spans, costs, margin };
}
const AROUND = 12;                    // points either side of the quick reading's cut
/* Another reading counts as another one when it moves a cut by more than this along the ink. */
export const ELSEWHERE = 0.5;

/* The state every point of s..e is in, under the form that fits it best: { M, ks, cost }. */
export function pathOf(I, forms, s, e, first, last) {
  let best = null;
  const T = part(I, s, e), n = T.n;
  for (const M of forms) {
    const { K } = M, E = emission(T, M), open = Math.floor(P.open * K), li = M.lifts ? P.liftOwn : P.liftIn, sk = onGrid(P.openSkip * (first ? P.ends : 1)), so = onGrid(P.openSkip * (last ? P.ends : 1));
    let p = new Float64Array(K);
    const back = [];
    for (let i = 0; i < n; i++) {
      const c = new Float64Array(K), b = new Int8Array(K), L = T.lift[i] ? li : 0;
      for (let k = 0; k < K; k++) {
        let x;
        if (!i) x = k <= open ? k * sk : Infinity;
        else {
          x = p[k] + P.hold;
          if (k && p[k - 1] < x) { x = p[k - 1]; b[k] = 1; }
          if (k > 1 && p[k - 2] + P.skip < x) { x = p[k - 2] + P.skip; b[k] = 2; }
          x += L;
        }
        c[k] = x + E[i * K + k];
      }
      p = c; back.push(b);
    }
    let k = -1, cost = Infinity;
    for (let q = Math.max(0, K - 1 - open); q < K; q++) { const x = p[q] + (K - 1 - q) * so + M.pc; if (x < cost) { cost = x; k = q; } }
    if (k < 0 || (best && cost >= best.cost)) continue;
    const ks = new Int16Array(n);
    for (let i = n - 1; i >= 0; i--) { ks[i] = k; k -= back[i][k]; }
    best = { M, ks, cost };
  }
  return best;
}
/* How far off its letter a stretch of ink is, a point: height in x-heights plus a share for direction. 0 is the letter
   itself. Unlike a cost it means the same whatever the model has learned, so it can be judged. */
const NO_JOIN = 0.12;                 // `bare`: on how many sides it has no join to show, the pen having been lifted there
const SEEN = 0.75;                    // a letter shows this share of its own path; ink that is only a part of it (an l called an o) is further off
export function offness(I, s, path, bare = 0) {
  const { M, ks } = path;
  let d = 0;
  for (let i = 0; i < ks.length; i++) {
    const q = 3 * ks[i], L = Math.hypot(M.m[q + 1], M.m[q + 2]) || 1;
    d += Math.min(1, Math.abs(I.v[s + i] - M.m[q]) + 0.35 * (1 - (I.tx[s + i] * M.m[q + 1] + I.ty[s + i] * M.m[q + 2]) / L));
  }
  return d / ks.length + Math.max(0, SEEN - NO_JOIN * bare - new Set(ks).size / M.K);
}
