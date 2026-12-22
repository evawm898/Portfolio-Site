// Field Notes No. 05: where the yarn is.
//
// Every loop on the page comes from here. The shapes were solved once, off the page, by
// tools/knitting-machines-proto/solve/: a yarn that cannot stretch, held clear of the needles, the latches, the
// beds and itself while the needles go through their strokes. What is kept is a short list of moments for each
// needle's stretch of yarn (a "track"); this module reads them, puts them side by side by what each needle is
// doing, and joins them into one yarn. The needles' heights come from the same cams the solver used, so the
// steel and the yarn cannot disagree.
//
// No drawing here and no libraries: the same code runs in the page, in the solver's own check and in Node.

// ------------------------------------------------------------------------------------------------
// THE MACHINE, in mm. Gauge 5: five needles to the inch. The beds stand at 45 degrees each side of the gap.
// Scene axes: x along the beds, y up, z toward the operator (the front bed). The front verge is at y = z = 0.
// Bed axes: u along the trick (0 at the verge, + across the gap), n out of the bed.
// ------------------------------------------------------------------------------------------------
export const P = 5.08, R = 0.4, GAP = 5.0, S45 = Math.SQRT1_2;
export const HC = 3.9;                        // one course of fabric
export const VERGE = 0.3;                     // the knock-over edge is rounded to this radius
export const RACK0 = P / 4;                   // the back needles stand a quarter pitch to the operator's right
export const NEEDLE = {
  T: 1.0, H: 2.0,                             // the stem: width across the bed, depth
  RI: 1.0, RO: 1.5, HB: 1.0, TH: 0.66,        // the hook: inner and outer radius, centre height, thickness
  TIP: 140 * Math.PI / 180,                   // where the hook's point ends
  PIV: { a: -7.2, b: -0.5 }, L: 6.05,         // the latch: its rivet, its length
  OPEN: 170 * Math.PI / 180, SHUT: 0, TAIL: -56,
  SHO: { a: -17.2, h: 0.9 },                  // the shoulder that stops a loop when the needle goes on to transfer height
  LEAF: { a: [-22.6, -21.3, -18.1, -15.9], x: [0.5, 2.05, 2.15, 0.5], b: [-1.9, -0.1], t: 0.12 },   // the spring leaf on the needle's side, open: it holds a loop wide, so that the other bed's needle can come up inside it
};
// the latch shut: its spoon against the hook's point
NEEDLE.SHUT = Math.atan2(NEEDLE.HB + Math.sin(NEEDLE.TIP) * 1.25 + 0.28 - NEEDLE.PIV.b, Math.cos(NEEDLE.TIP) * 1.25 - 0.35 - NEEDLE.PIV.a);
export const toF = (x, u, n) => [x, (u + n) * S45, (n - u) * S45];
export const toB = (x, u, n) => [x, (u + n) * S45, -GAP - (n - u) * S45];
// the leaf lies flat against the stem in the trick and springs open as it comes out (0..1); on a front needle it is on
// the operator's right, on a back needle on the operator's left
export const leafOpen = u => slope((u + NEEDLE.LEAF.a[2] - 0.4) / 3);
// how far a needle is pushed out of its trick (the hook's centre from the verge)
export const HEIGHT = { REST: -1.5, TUCK: 10.4, CLEAR: 15.3, TRANSFER: 23.2, RECEIVE: 10, KNOCK: -8.9 };

// ------------------------------------------------------------------------------------------------
// THE CAMS. xi: how far the carriage has gone past a needle, in needle pitches (negative: still to come)
// ------------------------------------------------------------------------------------------------
export const CAM = { rest: HEIGHT.REST, clear: HEIGHT.CLEAR, knock: HEIGHT.KNOCK, r0: -3.4, r1: -1.2, d0: -0.2, d1: 2.4, h1: 3.5 };
export const EYE = { y: 6.4, z: -2.6 };       // the carrier's eyelet, over the gap
export const XI0 = -3.6, XI1 = 5.45;          // before and after this a needle and its loops rest
// a straight cam with rounded ends (e: the share of the run that is rounded, each end)
export const slope = (t, e = 0.22) => { if (t <= 0) return 0; if (t >= 1) return 1; const v = 1 / (1 - e); return t < e ? v * t * t / (2 * e) : t > 1 - e ? 1 - v * (1 - t) * (1 - t) / (2 * e) : v * (t - e / 2); };
export function lift(xi, c = CAM) {
  if (xi < c.r0) return c.rest;
  if (xi < c.r1) return c.rest + (c.clear - c.rest) * slope((xi - c.r0) / (c.r1 - c.r0));
  if (xi < c.d0) return c.clear;
  if (xi < c.d1) return c.clear + (c.knock - c.clear) * slope((xi - c.d0) / (c.d1 - c.d0));
  if (xi < c.h1) return c.knock + (c.rest - c.knock) * slope((xi - c.d1) / (c.h1 - c.d1));
  return c.rest;
}
// what a needle can do in a pass, as its height at each stage. K: knit, T: tuck (up to tuck height only, and drawn down
// less far, because it still has its old loop), M: miss, '-': not in this row
const stroke = c => xi => lift(xi, c), path = q => xi => { if (xi <= q[0][0]) return q[0][1]; for (let i = 1; i < q.length; i++) if (xi < q[i][0]) return q[i - 1][1] + (q[i][1] - q[i - 1][1]) * slope((xi - q[i - 1][0]) / (q[i][0] - q[i - 1][0])); return q[q.length - 1][1]; };
export const DO = {
  K: stroke(CAM), T: stroke({ ...CAM, clear: HEIGHT.TUCK, knock: -4 }), M: () => CAM.rest, '-': () => CAM.rest,
  // a loop changes needle. The one that has it goes all the way up, and its leaf holds the loop wide; the other one
  // comes up into the loop and waits there, the loop lying across its stem, while the first goes down, its latch shut
  // by the loop, and lets go. Then the second goes down and has the loop in its hook.
  GIVE: path([[-3.4, HEIGHT.REST], [-0.9, HEIGHT.TRANSFER], [1, HEIGHT.TRANSFER], [4.8, HEIGHT.REST]]),
  TAKE: path([[-0.6, HEIGHT.REST], [0.8, HEIGHT.RECEIVE], [4.7, HEIGHT.RECEIVE], [6.3, HEIGHT.REST]]),
};
export const drop = xi => HC * slope((xi - 3.1) / 1.8, 0.3);       // the take-down: one course a pass
// the take-down comes along with the carriage, so a point is lowered when the carriage has passed its place in the row
// (a, in pitches). Past the last joint of a row (e) that place hardly changes: the turn at the edge goes down as one.
const beyond = (a, e) => a <= e ? a : e + 0.25 * (1 - Math.exp((e - a) / 0.25));
export const place = (a, n) => a > (n - 1) / 2 ? beyond(a, n - 1.5) : n - 1 - beyond(n - 1 - a, n - 1.5);

// ------------------------------------------------------------------------------------------------
// TRACKS: a stretch of yarn (M points) or a number, at a few moments; between them, a cubic
// ------------------------------------------------------------------------------------------------
const QUANTUM = 0.01;
// packed: each value is stored as its difference from what its neighbours in time and along the yarn suggest,
// in hundredths of a millimetre, one byte when small
export function unpack(b64, count) {
  const bin = atob(b64), out = new Int32Array(count); let i = 0;
  for (let k = 0; k < count; k++) { let v = 0, s = 0, c; do { c = bin.charCodeAt(i++); v |= (c & 127) << s; s += 7; } while (c & 128); out[k] = (v >>> 1) ^ -(v & 1); }
  return out;
}
export function readTrack(q, M) {
  const n = q.k.length, w = M * 3, r = unpack(q.d, n * w), v = new Float32Array(n * w), a = new Int32Array(n * w);
  for (let j = 0; j < n; j++) for (let i = 0; i < w; i++) {
    const o = j * w + i, up = j ? a[o - w] : 0, left = i >= 3 ? a[o - 3] : 0, both = j && i >= 3 ? a[o - w - 3] : 0;
    a[o] = r[o] + up + left - both; v[o] = a[o] * QUANTUM;
  }
  return { k: Float32Array.from(q.k), v, w };
}
export function writeTrack(knots, values, M) {     // (used by the solver)
  const w = M * 3, a = Int32Array.from(values, x => Math.round(x / QUANTUM)), b = [];
  for (let j = 0; j < knots.length; j++) for (let i = 0; i < w; i++) {
    const o = j * w + i, up = j ? a[o - w] : 0, left = i >= 3 ? a[o - 3] : 0, both = j && i >= 3 ? a[o - w - 3] : 0;
    let r = a[o] - up - left + both; r = (r << 1) ^ (r >> 31); do { const c = r & 127; r >>>= 7; b.push(r ? c | 128 : c); } while (r);
  }
  let s = ''; for (const c of b) s += String.fromCharCode(c);
  return { k: knots.map(x => +x.toFixed(4)), d: btoa(s) };
}
export function readClip(q) { const t = {}; for (const name in q.t) t[name] = readTrack(q.t[name], q.M); return { ...q, t }; }
const seek = (k, s) => { let a = 0, b = k.length - 2; while (a < b) { const m = (a + b + 1) >> 1; if (k[m] <= s) a = m; else b = m - 1; } return Math.max(0, a); };
export function at(tr, s, out = new Float64Array(tr.w)) {
  const { k, v, w } = tr, n = k.length;
  if (n === 1 || s <= k[0]) { for (let i = 0; i < w; i++) out[i] = v[i]; return out; }
  if (s >= k[n - 1]) { const o = (n - 1) * w; for (let i = 0; i < w; i++) out[i] = v[o + i]; return out; }
  const j = seek(k, s), h = k[j + 1] - k[j], t = (s - k[j]) / h, t2 = t * t, t3 = t2 * t;
  const h0 = 2 * t3 - 3 * t2 + 1, h1 = (t3 - 2 * t2 + t) * h, h2 = 3 * t2 - 2 * t3, h3 = (t3 - t2) * h;
  const b = j * w, e = b + w, ha = j > 0 ? k[j] - k[j - 1] : 0, hd = j < n - 2 ? k[j + 2] - k[j + 1] : 0;
  for (let i = 0; i < w; i++) {
    const B = v[b + i], E = v[e + i], m = (E - B) / h;
    const m0 = ha ? ((B - v[b - w + i]) / ha * h + m * ha) / (h + ha) : m, m1 = hd ? ((v[e + w + i] - E) / hd * h + m * hd) / (h + hd) : m;
    out[i] = h0 * B + h1 * m0 + h2 * E + h3 * m1;
  }
  return out;
}

// ------------------------------------------------------------------------------------------------
// JOINING: an even, smooth run through control points, h apart
// ------------------------------------------------------------------------------------------------
export function smooth(c, h = 0.42) {
  const q = [], far = (p, l) => Math.hypot(p[0] - l[0], p[1] - l[1], p[2] - l[2]);
  for (const p of c) { const l = q[q.length - 1]; if (!l || far(p, l) > 0.3) q.push(p); }
  { const e = c[c.length - 1]; while (q.length > 2 && far(q[q.length - 1], e) < 0.3) q.pop(); q.push(e); }
  const n = q.length; if (n < 3) return q;
  const out = [q[0]];
  for (let i = 0; i < n - 1; i++) {
    const a = q[Math.max(0, i - 1)], b = q[i], e = q[i + 1], d = q[Math.min(n - 1, i + 2)], L = far(e, b), m = Math.max(1, Math.ceil(L / h));
    const la = far(b, a) || L, ld = far(d, e) || L, T0 = [0, 0, 0], T1 = [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      const s = (e[k] - b[k]) / L;
      T0[k] = i ? ((b[k] - a[k]) / la * L + s * la) / (la + L) : s;
      T1[k] = i < n - 2 ? (s * ld + (d[k] - e[k]) / ld * L) / (L + ld) : s;
    }
    for (let j = 1; j <= m; j++) {
      const t = j / m, t2 = t * t, t3 = t2 * t, h0 = 2 * t3 - 3 * t2 + 1, h1 = (t3 - 2 * t2 + t) * L, h2 = 3 * t2 - 2 * t3, h3 = (t3 - t2) * L;
      out.push([h0 * b[0] + h1 * T0[0] + h2 * e[0] + h3 * T1[0], h0 * b[1] + h1 * T0[1] + h2 * e[1] + h3 * T1[1], h0 * b[2] + h1 * T0[2] + h2 * e[2] + h3 * T1[2]]);
    }
  }
  return open(out);
}
// the last touch: a bend tighter than RHO is opened a little (points h apart cannot show it any tighter)
const RHO = 0.5;
function open(q) {
  for (let r = 0; r < 2; r++) for (let i = 1; i < q.length - 1; i++) {
    const a = q[i - 1], p = q[i], b = q[i + 1], ux = p[0] - a[0], uy = p[1] - a[1], uz = p[2] - a[2], vx = b[0] - p[0], vy = b[1] - p[1], vz = b[2] - p[2], l = Math.hypot(ux, uy, uz), m = Math.hypot(vx, vy, vz), c = (ux * vx + uy * vy + uz * vz) / (l * m || 1);
    if (Math.sqrt(Math.max(0, (1 + c) / 2)) * (l + m) / 4 >= RHO * Math.sqrt(Math.max(0, (1 - c) / 2))) continue;
    for (let k = 0; k < 3; k++) p[k] += ((a[k] + b[k]) / 2 - p[k]) * 0.3;
  }
  return q;
}
// a stretch of yarn as points, at needle x; dir -1 is the same motion seen from the other side. Always left to right.
export function lay(p, x, dir = 1, dy = null) {
  const M = p.length / 3, out = new Array(M);
  for (let i = 0; i < M; i++) { const X = x + dir * p[i * 3]; out[dir > 0 ? i : M - 1 - i] = [X, p[i * 3 + 1] - (dy ? dy(X) : 0), p[i * 3 + 2]]; }
  return out;
}
// add a stretch to a yarn. Where they meet, each comes half of the way, and the points next to the joint come along
const NEAR = [1, 0.78, 0.5, 0.22];
export function join(yarn, piece) {
  const n = yarn.length; if (!n) { for (const p of piece) yarn.push(p); return yarn; }
  const l = yarn[n - 1], f = piece[0], d = [0, 1, 2].map(k => (f[k] - l[k]) / 2);
  for (let i = 0; i < NEAR.length; i++) { const a = yarn[n - 1 - i], b = piece[i]; for (let k = 0; k < 3; k++) { if (a) a[k] += d[k] * NEAR[i]; if (b) b[k] -= d[k] * NEAR[i]; } }
  for (let i = 1; i < piece.length; i++) yarn.push(piece[i]);
  return yarn;
}

// ------------------------------------------------------------------------------------------------
// A PLAIN FABRIC: n needles, one yarn, row after row, back and forth. Pass 1 goes to the right.
// ------------------------------------------------------------------------------------------------
export const num = (c, x) => at({ k: c.k, v: c.v, w: 1 }, x, [0])[0];     // a number that changes with the stage
export const PARK = 1.6;                      // a carrier waits this many pitches past the edge needle
export class Fabric {
  // knit, edge: clips read with readClip. courses: how many hang below the needles
  constructor({ knit, edge, n = 7, courses = 6 }) { Object.assign(this, { knit, edge, n, courses }); }
  // the carriage's stage at needle k, in a pass going d (+1 right, -1 left) with the carriage at X (in needle pitches)
  xi(k, X, d) { return d * (X - k); }
  start(d) { return d > 0 ? XI0 - 0.1 : this.n - 1 - XI0 + 0.1; }
  end(d) { return d > 0 ? this.n - 1 + XI1 + 0.1 : -XI1 - 0.1; }
  height(k, X, d) { return lift(this.xi(k, X, d)); }
  latch(k, X, d) {
    const out = d > 0 ? this.n - 1 : 0, back = d > 0 ? 0 : this.n - 1, x = this.xi(k, X, d);
    return k === out ? num(this.edge.th.A, x) : k === back ? num(this.edge.th.B, x) : num(this.knit.th, x);
  }
  // the eyelet: parked beside the edge until the carriage takes it along, dropped past the other edge
  eye(X, d) { return [Math.min(this.n - 1 + PARK, Math.max(-PARK, X)) * P, EYE.y, EYE.z]; }
  // the stretch of course c (0: the one being knitted now) at needle k, left to right; null where it is not there yet
  piece(c, k, X, d) {
    const { knit, edge, n } = this, x = this.xi(k, X, d), last = d > 0 ? n - 1 : 0, first = d > 0 ? 0 : n - 1;
    if (k !== last && k !== first) {
      if (c === 0 && x < knit.t.S0.k[0]) return null;
      return lay(at(c <= 3 ? knit.t['S' + c] : knit.t.rest, c <= 3 ? x : 0), k * P, d, c > 3 ? XX => HC * (c - 4) + drop(d * (X - XX / P)) : null);
    }
    // at an edge: solved at the right-hand edge, mirrored for the left one
    const role = k === last ? 'A' : 'B', side = k === n - 1 ? 1 : -1, age = role === 'A' ? (c + 1) >> 1 : c >> 1, half = role === 'A' ? (c === 0 ? '' : c & 1 ? 'b' : 'a') : c & 1 ? 'a' : 'b';
    let name = role + age + half, sink = null; if (c === 0 && x < edge.t[name].k[0]) return null;
    if (age > 2) { name = 'B2' + half; const more = (age - 3) * 2 * HC + (role === 'B' ? HC : 0); sink = XX => more + drop(d * (X - place(XX / P, n))); }
    const tr = edge.t[name], v = at(tr, age > 2 ? tr.k[tr.k.length - 1] : x), q = lay(v, k * P, side, sink); return half === 'b' ? q.reverse() : q;     // (that half is stored from the turn inwards)
  }
  // every course as one yarn, left to right (a course knitted to the left is made the other way, but drawn the same)
  yarns(X, d) {
    const { n, edge } = this, out = [], eye = this.eye(X, d);
    for (let c = 0; c < this.courses; c++) {
      let q = [];
      if (c > 0) for (let k = 0; k < n; k++) join(q, this.piece(c, k, X, d));
      else {                                  // the one being laid: from the edge it starts at to the eyelet
        const ks = d > 0 ? [...Array(n).keys()] : [...Array(n).keys()].reverse(); let done = false;
        for (const k of ks) { const p = this.piece(0, k, X, d); if (!p) break; if (d < 0) p.reverse(); join(q, p); if (this.xi(k, X, d) < 0.5) { done = true; break; } }
        if (!q.length) q = null; else if (!done) { const k = d > 0 ? n - 1 : 0, x = this.xi(k, X, d); if (this.piece(0, k, X, d)) { const t = lay(at(edge.t.At, x), k * P, d); if (d < 0) t.reverse(); join(q, t); } else q.push([...eye]); }
        if (q && d < 0) q.reverse();
      }
      if (q && q.length > 2) out.push({ id: c, pts: q });
    }
    return { yarns: out, eye };
  }
}
