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
// THE BEDS. F: the front bed, B: the back bed. A four-bed machine has two more, resting on these, almost level: U, the back
// upper bed, and O, the front one, 8 degrees below level, their needle heads just above the gap. Their edges stand where a
// lower needle on its way up passes above them and the lower bed's own hooks fit below. Each bed has its edge (y, z), the
// way its needles point (u) and the way their hooks open (n), as [y, z]; side: which way the transfer spring faces, seen
// from the operator's side
const T8 = 8 * Math.PI / 180;
export const BEDS = {
  F: { name: 'front bed', y: 0, z: 0, u: [S45, -S45], n: [S45, S45], side: 1 },
  B: { name: 'back bed', y: 0, z: -GAP, u: [S45, S45], n: [S45, -S45], side: -1 },
  U: { name: 'back upper bed', y: 2.6, z: -5.9, u: [Math.sin(T8), Math.cos(T8)], n: [Math.cos(T8), -Math.sin(T8)], side: -1 },
  O: { name: 'front upper bed', y: 2.6, z: 0.9, u: [Math.sin(T8), -Math.cos(T8)], n: [Math.cos(T8), Math.sin(T8)], side: 1 },
};
export const onBed = (bed, x, u, n) => { const b = BEDS[bed]; return [x, b.y + u * b.u[0] + n * b.n[0], b.z + u * b.u[1] + n * b.n[1]]; };
export const offBed = (bed, y, z) => { const b = BEDS[bed], Y = y - b.y, Z = z - b.z; return [Y * b.u[0] + Z * b.u[1], Y * b.n[0] + Z * b.n[1]]; };     // -> u, n
// the leaf lies flat against the stem in the trick and springs open as it comes out (0..1); on a front needle it is on
// the operator's right, on a back needle on the operator's left
export const leafOpen = u => slope((u + NEEDLE.LEAF.a[2] - 0.4) / 3);
// how far a needle is pushed out of its trick (the hook's centre from the verge)
export const HEIGHT = { REST: -1.5, TUCK: 10.4, CLEAR: 15.3, TRANSFER: 23.2, UP: 26.4, RECEIVE: 10, KNOCK: -8.9 };

// ------------------------------------------------------------------------------------------------
// THE CAMS. xi: how far the carriage has gone past a needle, in needle pitches (negative: still to come)
// ------------------------------------------------------------------------------------------------
export const CAM = { rest: HEIGHT.REST, clear: HEIGHT.CLEAR, knock: HEIGHT.KNOCK, r0: -3.4, r1: -1.2, d0: -0.2, d1: 2.4, h1: 3.5 };
export const EYE = { y: 6.4, z: -2.6 };       // the carrier's eyelet, over the gap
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
// less far, because it still has its old loop), M: miss, H: hold (it is left out of this row and the next ones), '-': not
// used in this row
const stroke = c => xi => lift(xi, c), give = top => path([[-3.4, HEIGHT.REST], [-0.9, top], [1, top], [4.8, HEIGHT.REST]]), take = top => path([[-0.6, HEIGHT.REST], [0.8, top], [4.7, top], [6.3, HEIGHT.REST]]), path = q => xi => { if (xi <= q[0][0]) return q[0][1]; for (let i = 1; i < q.length; i++) if (xi < q[i][0]) return q[i - 1][1] + (q[i][1] - q[i - 1][1]) * slope((xi - q[i - 1][0]) / (q[i][0] - q[i - 1][0])); return q[q.length - 1][1]; };
export const DO = {
  K: stroke(CAM), T: stroke({ ...CAM, clear: HEIGHT.TUCK, knock: -4 }), M: () => CAM.rest, H: () => CAM.rest, '-': () => CAM.rest,
  // a loop changes needle. The one that has it goes all the way up, and its leaf holds the loop wide; the other one
  // comes up into the loop and waits there, the loop lying across its stem, while the first goes down, its latch shut
  // by the loop, and lets go. Then the second goes down and has the loop in its hook.
  GIVE: give(HEIGHT.TRANSFER), TAKE: take(HEIGHT.RECEIVE),
};
// with an upper bed the needle that has the loop goes further: an upper needle comes in level, so the loop has to be held
// higher for its hook to pass under it. An upper needle that knits is drawn back less far: its loop has the gap to cross
const HIGH = { GIVEF: give(HEIGHT.UP), GIVEU: give(HEIGHT.UP - 0.4), TAKEF: take(HEIGHT.RECEIVE + 1.1), KU: stroke({ ...CAM, knock: -4.5 }) };
export const heightAt = (op, id, xi, upper = false) => (upper && HIGH[op + id[0]] || DO[op])(xi);
// when things happen to the loops on a needle, by its stage (read off the solved yarn; tools/.../solve/stages.mjs checks it)
export const STAGE = {
  LEAVE: -2.9, BEHIND: -1.6,                  // rising: the old loop leaves the hook; it is behind the open latch
  BACK: 0.2, LAID: 0.5,                       // sinking: the old loop is at the latch again; the hook has the new yarn
  CAUGHT: 0,                                  // (a needle that tucks stands lower: its hook has the new yarn sooner)
  SHUT: 0.9, OFF: 1.5,                        // the old loop has shut the latch; it is off the needle
  LOW: 2.4, HOME: 3.5,                        // the stitch is drawn; the needle is back at rest
  // a hand-over, each by the stage of the needle it is about: the receiving needle has come up into the loop; the giving one
  // lets go; the loop lies in the receiving one's hook
  INSIDE: -0.1, FREE: 3.8, HOOKED: 5.75,
};
export const drop = xi => HC * slope((xi - 3.1) / 1.8, 0.3);       // the take-down: one course a pass
// the take-down comes along with the carriage, so a point is lowered when the carriage has passed its place in the row
// (a, in pitches). Past the last joint of a row (e) that place hardly changes: the turn at the edge goes down as one.
const beyond = (a, e) => a <= e ? a : e + 0.25 * (1 - Math.exp((e - a) / 0.25));
export const place = (a, n) => a > (n - 1) / 2 ? beyond(a, n - 1.5) : n - 1 - beyond(n - 1 - a, n - 1.5);

// ------------------------------------------------------------------------------------------------
// TRACKS: a stretch of yarn (M points) or a number, at a few moments; between them, a cubic
// ------------------------------------------------------------------------------------------------
const QUANTUM = 0.01, COARSE = 0.02;          // (scenes are kept a little coarser)
// packed: each value is stored as its difference from what its neighbours in time and along the yarn suggest,
// in hundredths of a millimetre, one byte when small
export function unpack(b64, count) {
  const bin = atob(b64), out = new Int32Array(count); let i = 0;
  for (let k = 0; k < count; k++) { let v = 0, s = 0, c; do { c = bin.charCodeAt(i++); v |= (c & 127) << s; s += 7; } while (c & 128); out[k] = (v >>> 1) ^ -(v & 1); }
  return out;
}
export function readTrack(q, M) {
  const Q = q.q || QUANTUM, n = q.k.length, w = M * 3, r = unpack(q.d, n * w), v = new Float32Array(n * w), a = new Int32Array(n * w);
  for (let j = 0; j < n; j++) for (let i = 0; i < w; i++) {
    const o = j * w + i, up = j ? a[o - w] : 0, left = i >= 3 ? a[o - 3] : 0, both = j && i >= 3 ? a[o - w - 3] : 0;
    a[o] = r[o] + up + left - both; v[o] = a[o] * Q;
  }
  return { k: Float32Array.from(q.k), v, w };
}
export function writeTrack(knots, values, M, Q = QUANTUM) {     // (used by the solver)
  const w = M * 3, a = Int32Array.from(values, x => Math.round(x / Q)), b = [];
  for (let j = 0; j < knots.length; j++) for (let i = 0; i < w; i++) {
    const o = j * w + i, up = j ? a[o - w] : 0, left = i >= 3 ? a[o - 3] : 0, both = j && i >= 3 ? a[o - w - 3] : 0;
    let r = a[o] - up - left + both; r = (r << 1) ^ (r >> 31); do { const c = r & 127; r >>>= 7; b.push(r ? c | 128 : c); } while (r);
  }
  let s = ''; for (const c of b) s += String.fromCharCode(c);
  return { k: knots.map(x => +x.toFixed(4)), d: btoa(s) };
}
export function readClip(q) { const t = {}; for (const name in q.t) t[name] = readTrack(q.t[name], q.t[name].M || q.M); return { ...q, t }; }
export function readScene(q) { const t = {}; for (const name in q.t) t[name] = Object.assign(readTrack({ ...q.t[name], q: COARSE }, q.t[name].M), { off: q.t[name].off }); return { ...q, t }; }
export const SCENE_QUANTUM = COARSE;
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
// (from: a list that is given, for each point put out, the control point it lies on or after)
export function smooth(c, h = 0.42, from = null) {
  // (a yarn that goes on into another, c.pre and c.post: the points of those next to the joint. The run is made through them too and cut back to
  // this yarn's own stretch, so that it bends through the joint as one yarn does)
  if (c.pre || c.post) { const pre = c.pre || [], all = [...pre, ...c, ...(c.post || [])], f = [], o = smooth(all, h, f), a = pre.length, b = a + c.length - 1, out = [], put = (p, g) => { out.push(p); from && from.push(g - a); }, cut = (i, g) => { const u = (g - f[i - 1]) / (f[i] - f[i - 1] || 1); put([0, 1, 2].map(k => o[i - 1][k] + (o[i][k] - o[i - 1][k]) * u), g); };
    for (let i = 0; i < o.length; i++) { if (i && f[i - 1] < a - 1e-9 && f[i] > a + 1e-9) cut(i, a); if (i && f[i - 1] < b - 1e-9 && f[i] > b + 1e-9) cut(i, b); if (f[i] >= a - 1e-9 && f[i] <= b + 1e-9) put(o[i], f[i]); }
    // (both yarns end on the joint itself)
    const pin = (e, to) => { const n = out.length, at = j => out[e ? n - 1 - j : j], w = [0, 1, 2].map(k => to[k] - at(0)[k]); [1, 0.6, 0.3, 0.1].forEach((g, j) => { if (j < n - 4) { const v = at(j), u = [v[0] + w[0] * g, v[1] + w[1] * g, v[2] + w[2] * g]; out[e ? n - 1 - j : j] = u; } }); };
    if (out.length > 8) { if (c.pre) pin(0, c[0]); if (c.post) pin(1, c[c.length - 1]); }
    // (no two points on one spot: the cut at a joint can fall on a point that is there already)
    for (let i = out.length - 2; i > 0; i--) if (Math.hypot(out[i][0] - out[i + 1][0], out[i][1] - out[i + 1][1], out[i][2] - out[i + 1][2]) < 0.02 || (i === 1 && Math.hypot(out[1][0] - out[0][0], out[1][1] - out[0][1], out[1][2] - out[0][2]) < 0.02)) { out.splice(i, 1); from && from.splice(from.length - out.length - 1 + i, 1); }
    return out; }
  const q = [], src = [], far = (p, l) => Math.hypot(p[0] - l[0], p[1] - l[1], p[2] - l[2]);
  c.forEach((p, i) => { const l = q[q.length - 1]; if (!l || far(p, l) > 0.3) { q.push(p); src.push(i); } });
  { const e = c[c.length - 1]; while (q.length > 2 && far(q[q.length - 1], e) < 0.3) { q.pop(); src.pop(); } q.push(e); src.push(c.length - 1); }
  const n = q.length; if (n < 3) { from && from.push(...src); return q; }
  const out = [q[0]]; from && from.push(src[0]);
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
      from && from.push(src[i] + (src[i + 1] - src[i]) * t);
      out.push([h0 * b[0] + h1 * T0[0] + h2 * e[0] + h3 * T1[0], h0 * b[1] + h1 * T0[1] + h2 * e[1] + h3 * T1[1], h0 * b[2] + h1 * T0[2] + h2 * e[2] + h3 * T1[2]]);
    }
  }
  return open(out);
}
// the last touch: a bend tighter than RHO is opened a little (points h apart cannot show it any tighter)
const RHO = 0.5;
function open(q) {
  for (let r = 0; r < 4; r++) for (let i = 1; i < q.length - 1; i++) {
    const a = q[i - 1], p = q[i], b = q[i + 1], ux = p[0] - a[0], uy = p[1] - a[1], uz = p[2] - a[2], vx = b[0] - p[0], vy = b[1] - p[1], vz = b[2] - p[2], l = Math.hypot(ux, uy, uz), m = Math.hypot(vx, vy, vz), c = (ux * vx + uy * vy + uz * vz) / (l * m || 1);
    if (Math.sqrt(Math.max(0, (1 + c) / 2)) * (l + m) / 4 >= RHO * Math.sqrt(Math.max(0, (1 - c) / 2))) continue;
    for (let k = 0; k < 3; k++) p[k] += ((a[k] + b[k]) / 2 - p[k]) * 0.3;
  }
  return q;
}
// n points along a stretch, evenly spaced
export function evenly(p, n) {
  const l = [0]; for (let i = 1; i < p.length; i++) l.push(l[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1], p[i][2] - p[i - 1][2]));
  const L = l[l.length - 1], out = new Array(n); let j = 0;
  for (let i = 0; i < n; i++) { const s = L * i / (n - 1); while (j < p.length - 2 && l[j + 1] < s) j++; const f = Math.min(1, (s - l[j]) / (l[j + 1] - l[j] || 1)), a = p[j], b = p[j + 1]; out[i] = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; }
  return out;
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
// THE FABRIC ON THE MACHINE: n needles on the front bed, some on the back bed, and a list of passes of the carriage.
// Most needles knit plainly (the clip `knit`, and `edge` at the ends of the row). Where a few do something else, a
// window takes over: a stretch solved between plain neighbours (its first and last needle are plain ones).
// Time is the carriage's place, in needle pitches, counted on from pass to pass. Course c is made by the c-th pass that
// lays yarn; 0, -1, -2, ... hang from the start.
// ------------------------------------------------------------------------------------------------
export const num = (c, x) => at({ k: c.k, v: c.v, w: 1 }, x, [0])[0];     // a number that changes with the stage
// a pass may lay a second yarn into the same hooks (plus: [{ by, from, to, off: its eyelet, in mm from the first }]): that yarn's courses are named PLY higher
export const PLY = 100;
export const PARK = 1.6;                      // a carrier waits this many pitches past the edge needle
export const XA = -3.7, XB = 5.55;            // a pass: every needle's stages, with a little rest each side
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
// where the back bed stands during a pass that shifts it: [from, to] in pitches
export const racked = (p, s) => p.rack[0] + (p.rack[1] - p.rack[0]) * slope(clamp((s - 0.2) / (p.span - 0.4), 0, 1), 0.4);
// a row that only some needles make takes the fabric below them down with it, and the fabric beside them a little: how
// much of a row course c (-1, -2, ...) goes down at place x (in pitches), 0 where the needles hold, 1 where they knit.
// sag: { from, to: between these places it is somewhere between; by: how much narrower that stretch is for each course
// nearer the needles; low: the course at which it is widest }. From held on the left to knitting on the right.
export const gives = (sag, x, c) => { const w = sag.by * Math.max(0, c - sag.low), t = clamp((x - sag.from - w) / (sag.to - sag.from - 2 * w), 0, 1); return t * t * (3 - 2 * t); };
export class Cloth {
  // knit, edge: clips read with readClip (edged: the row has its edges; without, it is the middle of a wider one, and is put together one needle further on both sides). courses: how many hang below the needles. windows: [{ clip, k }], k: the front
  // needle its first one is. back: the back needles there are (upper: they are the upper bed's). passes: [{ d: 1 right,
  // -1 left; yarn: false for a pass that lays none; by: which carrier's yarn; op: { F3: 'T' }, for needles that do not
  // just knit; sag: for a row not all needles make, how the fabric gives (see `gives`); from, to: where the carrier waits and stops, in pitches; xb: the
  // last needle's stage at the end, xa: the first needle's at the start, for a carriage that comes from further off; rack: [from, to] instead of a pass: the back bed shifts }]. Without clips it still
  // knows what every needle does.
  constructor({ knit = null, edge = null, edged = !!edge, n = 7, courses = 6, windows = [], back = [], upper = false, bare = false, old, passes = [{ d: 1 }, { d: -1 }] }) {
    Object.assign(this, { knit, edge, edged, n, courses, back, upper, bare, old, bb: upper ? 'U' : 'B' }); let t = 0, c = 0, r = 0;
    this.passes = passes.map((q, i) => { const p = { ...q, d: q.d ?? 1, yarn: q.yarn ?? !q.rack, xb: q.xb ?? XB, xa: q.xa ?? XA, i, t0: t, c0: c, r0: r }; p.span = q.span ?? (p.rack ? 2.4 : n - 1 + p.xb - p.xa); t += p.span; if (p.yarn) c++; if (p.rack) r = p.rack[1]; p.part = p.yarn && Object.values(p.op || {}).includes('H'); return p; }); this.length = t;
    this.lay(windows);
  }
  lay(windows) { this.windows = windows; this.over = new Array(this.n).fill(null); for (const w of windows) for (let k = w.clip.bare ? 0 : 1; k < w.clip.n - (w.clip.bare ? 0 : 1); k++) this.over[w.k + k] = w; return this; }      // (a window solved on bare needles has no plain neighbours: it is the whole bed)
  // the moment t: which pass, how far into it, the carriage's place X
  when(t) { const { passes, n } = this; t = clamp(t, 0, this.length); let i = 0; while (i < passes.length - 1 && t >= passes[i + 1].t0) i++; const p = passes[i], s = t - p.t0; return { t, p, s, d: p.d, X: p.rack ? null : p.d > 0 ? s + p.xa : n - 1 - p.xa - s }; }
  op(id, m) { return m.p.op?.[id] || (id[0] === 'F' && this.holds(m.p, +id.slice(1)) ? 'H' : id[0] === 'F' && m.p.yarn ? 'K' : '-'); }
  // (the row runs on past the ends of the drawn bed: the needles there do what the last drawn one does)
  holds(p, k) { return p.op?.['F' + clamp(k, 0, this.n - 1)] === 'H'; }
  // a plain needle's stage: it rests while no yarn is laid, and while it holds
  xi(k, m) { const { p, X, d } = m; return p.rack || !p.yarn || this.op('F' + k, m) === 'H' ? XA : d * (X - k); }
  stage(k, { p, X, d }) { return p.rack ? XA : d * (X - k); }              // how far the carriage has gone past it, yarn or not
  rack(m) { return m.p.rack ? racked(m.p, m.s) : m.p.r0; }
  // where needle `id` stands along the bed, in pitches
  place(id, m) { return +id.slice(1) + (id[0] === 'F' ? 0 : RACK0 / P + this.rack(m)); }
  // a window's own time
  local(w, { p, s, X, d }) { const q = w.clip.passes[p.i], span = q.span; return q.t0 + (p.rack ? s * span / p.span : clamp(d > 0 ? X - w.k - XA : w.clip.n - 1 - XA - (X - w.k), 0, span)); }
  // every needle: how far out it is, its latch, its leaf
  needles(m) {
    const { n, over, bb } = this, out = [], one = (bed, k) => {
      const id = bed + k, w = over[k], x = this.place(id, m), in_ = w && w.clip.th[bed + (k - w.k)], op = this.op(id, m), u = heightAt(op, id, this.stage(x, m), this.upper);
      return { id, bed, k, x: x * P, u, op, leaf: leafOpen(u), th: !this.knit ? 0 : in_ ? num(in_, this.local(w, m)) : bed !== 'F' ? NEEDLE.OPEN : this.latch(k, m) };
    };
    for (let k = 0; k < n; k++) out.push(one('F', k)); for (const k of this.back) out.push(one(bb, k)); return out;
  }
  // which loops each needle has: { F3: [{ id: '0.F3', c, at }] }, the oldest first. A loop is named by its course and the
  // needle that made it, for good. at: 'hook', 'latch' (sliding over it), 'stem' (behind the latch), 'spread' (held wide,
  // ready to be handed over), 'over' (slipping off over the hook). A loop on its way to another needle is listed on both
  // until the first lets go (shared); from, way: which needle gives it, and how far it has gone over (0..1: there when the first lets go). on.off: loops
  // that have just been knocked over, and how far down they are (gone, 0..1)
  loops(m) {
    const on = {}, off = [], S = STAGE, { bb } = this, F = id => (on[id] ||= []); Object.defineProperty(on, 'off', { value: off }); if (!this.bare) for (let k = 0; k < this.n; k++) F('F' + k).push({ id: '0.F' + k, c: 0, at: 'hook' });
    for (const p of this.passes) {
      if (p.i > m.p.i) break; if (p.rack) continue; const c = p.c0 + 1, ids = [...Array(this.n).keys()].map(k => 'F' + k).concat(this.back.map(k => bb + k)), moved = [], q = p === m.p ? m : { p, s: 0 };
      for (const id of ids) {
        const op = this.op(id, { p }), k = +id.slice(1), x = p === m.p ? this.stage(this.place(id, q), m) : 99, l = F(id), set = at => l.forEach(o => { o.at = at; }); if (op === '-' || op === 'M' || op === 'H') continue;
        if (op === 'K') { set(x < S.LEAVE ? 'hook' : x < S.BEHIND ? 'latch' : x < S.BACK ? 'stem' : x < S.SHUT ? 'latch' : 'over'); if (x >= S.LAID) l.push({ id: c + '.' + id, c, at: 'hook' }); if (x >= S.OFF) { if (x < S.LOW) off.push(...l.filter(o => o.id !== c + '.' + id).map(o => ({ ...o, on: id, gone: (x - S.OFF) / (S.LOW - S.OFF) }))); on[id] = l.filter(o => o.c === c && o.id === c + '.' + id); } }
        else if (op === 'T') { set(x < S.LEAVE ? 'hook' : x < S.SHUT ? 'latch' : 'hook'); if (x >= S.CAUGHT) l.push({ id: c + '.' + id, c, at: 'hook', tuck: true }); }
        else if (op === 'GIVE') { const to = id[0] === 'F' ? bb + (k - p.r0) : 'F' + (k + p.r0), y = p === m.p ? this.stage(this.place(to, q), m) : 99; set(x < S.LEAVE - 0.45 ? 'hook' : x < S.BEHIND - 0.45 ? 'latch' : x < S.BEHIND + 0.4 ? 'stem' : x < S.FREE - 1.2 ? 'spread' : 'over'); if (y >= S.INSIDE) moved.push([id, to, x, y]); }
        else if (op === 'TAKE') set(x < S.INSIDE - 0.5 ? 'hook' : x < S.HOOKED ? 'latch' : 'hook');
      }
      // handed over: both needles are inside the loop until the first lets go
      for (const [a, b, x, y] of moved) { const l = F(a); F(b).push(...l.map(o => ({ ...o, at: y < S.HOOKED ? 'stem' : 'hook', shared: x < S.FREE, ...(y < S.HOOKED ? { from: a, way: clamp((y - S.INSIDE) / (S.FREE + y - x - S.INSIDE), 0, 1) } : {}) }))); if (x >= S.FREE) on[a] = []; else l.forEach(o => { o.shared = true; }); }
    }
    return on;
  }
  latch(k, m) {
    const { n, edge, knit } = this, x = this.xi(k, m), out = m.d > 0 ? n - 1 : 0, back = n - 1 - out;
    return edge && k === out ? num(edge.th.A, x) : edge && k === back ? num(edge.th.B, x) : num(knit.th, x);
  }
  // the eyelet: parked beside the edge (or where it was left) until the carriage takes it along, dropped where it stops
  eye({ p, X, d }, f = p) { const [a, b] = this.way(f), o = f.off || [0, 0, 0]; return p.yarn ? [(d > 0 ? clamp(X, a, b) : clamp(X, b, a)) * P + o[0], EYE.y + o[1], EYE.z + o[2]] : null; }
  way(p) { const e = this.edged ? PARK : -XA, l = -e, r = this.n - 1 + e; return [p.from ?? (p.d > 0 ? l : r), p.to ?? (p.d > 0 ? r : l)]; }
  // where it stands meanwhile, in a pass that lays no yarn: where the last one left it, or where the next one starts
  parked({ p }) { const last = this.passes.filter(q => q.yarn && q.i < p.i).pop(), next = this.passes.find(q => q.yarn && q.i > p.i); return last ? [this.way(last)[1] * P, EYE.y, EYE.z] : next ? [this.way(next)[0] * P, EYE.y, EYE.z] : null; }
  // the needle the carrier's yarn comes from while this pass has not laid any yet: the last one of the row before, or null
  // where that needle is not one of these
  start({ p, d }) { if (!p.yarn) return null; const a = p.from ?? (this.edged ? (d > 0 ? -1 : this.n) : NaN); for (let k = d > 0 ? 0 : this.n - 1; k >= 0 && k < this.n; k += d) if (d * (k - a) > 0 && p.op?.['F' + k] !== 'H') return a > -0.5 && a < this.n - 0.5 || this.edged ? 'F' + k : null; return null; }
  // did front needle k make course c? (it does not while it holds)
  made(c, k) { if (c <= 0) return !this.bare; const p = this.passes.find(p => p.yarn && p.c0 === c - 1); return !!p && !(p.part && this.holds(p, k)); }
  // how many rows down course c hangs at needle k (0: the one being laid): one for each row that needle has made since
  age(c, k, m) { let a = m.p.c0 + 1 - c; for (const p of this.passes) { if (p.i >= m.p.i) break; if (p.part && p.c0 + 1 > c && this.holds(p, k)) a--; } return a; }
  // which way the yarn goes when it next comes to edge needle k: while that needle gets none, the edge hangs as it will when
  // the next row that reaches it begins
  next(k, m) { const l = this.passes.filter(q => q.yarn && !this.holds(q, k)), q = l.find(q => q.i >= m.p.i); return q ? q.d : l.length ? -l[l.length - 1].d : 1; }
  // plain knitting: the stretch of the course `age` passes old (0: the one being laid) at needle k, left to right
  plain(age, k, m) {
    const { edge, n } = this; if (!edge || (k !== n - 1 && k !== 0)) return this.row(age, k, m, this.xi(k, m));
    // at an edge: solved at the right-hand edge, mirrored for the left one
    const x = this.xi(k, m), d = this.next(k, m), last = d > 0 ? n - 1 : 0, role = k === last ? 'A' : 'B', side = k === n - 1 ? 1 : -1, old = role === 'A' ? (age + 1) >> 1 : age >> 1, half = role === 'A' ? (age === 0 ? '' : age & 1 ? 'b' : 'a') : age & 1 ? 'a' : 'b';
    let name = role + old + half, sink = null; if (age === 0 && role === 'A' && x < edge.t[name].k[0]) return null;     // (from the edge where the row starts the yarn runs to the eyelet all along)
    if (old > 2) { name = 'B2' + half; const more = (old - 3) * 2 * HC + (role === 'B' ? HC : 0); sink = XX => more + (x === XA ? 0 : drop(d * (m.X - place(XX / P, n)))); }
    const tr = edge.t[name], v = at(tr, old > 2 ? tr.k[tr.k.length - 1] : x), q = lay(v, k * P, side, sink); return half === 'b' ? q.reverse() : q;     // (that half is stored from the turn inwards)
  }
  // course c at needle k, as it hangs in plain fabric. Where some rows were not made by every needle, the courses below
  // the needles' own go down with those rows only part of the way (see `gives`)
  hang(c, k, m) {
    const bent = c < 0 && this.passes.some(p => p.part && p.sag && p.i <= m.p.i && k + 0.7 > p.sag.from && k - 0.7 < p.sag.to); if (!bent) return this.plain(this.age(c, k, m), k, m);
    const q = this.row(m.p.c0 + 1 - c, k, m, m.p.yarn ? m.d * (m.X - k) : XA); for (const v of q) { const x = v[0] / P; let up = 0; for (const p of this.passes) { if (p.i > m.p.i) break; if (p.part) up += (1 - gives(p.sag, x, c)) * (p === m.p ? drop(m.d * (m.X - x)) : HC); } v[1] += up; } return q;
  }
  // away from the edges, at stage x
  row(age, k, m, x) {
    const { knit } = this, d = m.p.yarn ? m.d : 1; if (age === 0 && x < knit.t.S0.k[0]) return null; const still = !m.p.yarn || x === XA;
    return lay(at(age <= 3 ? knit.t['S' + age] : knit.t.rest, age <= 3 ? x : 0), k * P, d, age > 3 ? XX => HC * (age - 4) + (still ? 0 : drop(d * (m.X - XX / P))) : null);
  }
  // a window's stretch: name 'course.needle'. Kept as it lies, or (off) as how far it lies from plain knitting there
  solved(w, name, tl, m = null) {
    const tr = w.clip.t[name]; if (!tr || tl < tr.k[0]) return null; const v = at(tr, tl), n = v.length / 3, q = new Array(n), b = tr.off ? evenly(this.hang(parseInt(name), w.k + tr.off, m), n) : null;
    for (let i = 0; i < n; i++) q[i] = b ? [b[i][0] + v[i * 3], b[i][1] + v[i * 3 + 1], b[i][2] + v[i * 3 + 2]] : [v[i * 3] + w.k * P, v[i * 3 + 1], v[i * 3 + 2]]; return q;
  }
  // course c (as made: 1 is the first pass's) left to right, or null when there is none yet. marks: [loop, from, to], the
  // stretch of points that is each needle's loop; tail: the stretch still on its way to the eyelet
  course(c, m) {
    const name = c, fd = c >= PLY / 2 ? this.feedOf(c - PLY) : null; if (c >= PLY / 2) { if (!fd) return null; c -= PLY; }
    const { n, over, edge } = this, lo = this.edged ? 0 : -1, hi = this.edged ? n - 1 : n, now = m.p.yarn && c === m.p.c0 + 1, d = m.d; if (c > m.p.c0 + (m.p.yarn ? 1 : 0)) return null; const q = [], marks = q.marks = [], add = (p, id) => { const a = Math.max(0, q.length - 1); join(q, p); marks.push([name + '.' + id, a, q.length - 1]); };
    if (!now) { for (let k = lo; k <= hi; k++) { const w = over[k]; if (!w) { if (this.made(c, k)) add(this.hang(c, k, m), 'F' + k); continue; } const tl = this.local(w, m); for (const id of w.clip.rows[name] || (fd ? null : w.clip.rows[0]) || []) { const j = w.k + +id.slice(1); const p = this.solved(w, name + '.' + id, tl, m) || (this.bare || w.clip.bare ? null : this.hang(c, j, m)); if (p) add(p, id[0] + j); }
        // (while a pass lays no yarn the carrier waits, its yarn on the last loop it made: the whole bed's clip has that stretch too)
        if (w.clip.bare && q.length && ((!m.p.yarn && c === m.p.c0) || (!fd && this.waits(c, m)))) { const nm = name + '~' + (w.clip.rows[name] || []).length, g = this.solved(w, nm, tl); if (g) { const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); if (far(g[g.length - 1], q[0]) < far(g[0], q[q.length - 1])) { const sh = g.length - 1; q.unshift(...g.slice(0, -1)); for (const mk of marks) { mk[1] += sh; mk[2] += sh; } q.tail = [nm, 0, sh]; } else { const a = q.length - 1; join(q, g); q.tail = [nm, a, q.length - 1]; } } }
        k = w.k + w.clip.n - (w.clip.bare ? 1 : 2); } return q; }
    // the one being laid: from the edge it starts at to the eyelet
    const put = (p, id) => { if (d < 0) p.reverse(); if (id) add(p, id); else join(q, p); }, eye = this.eye(m, fd || m.p); let k = d > 0 ? lo : hi, done = false;
    while (k >= lo && k <= hi && !done) {
      const w = over[k];
      if (!w && fd) return null; if (!w) { if (!this.made(c, k)) { if (q.length) { q.push([...eye]); done = true; } k += d; continue; } const p = this.plain(0, k, m); if (!p) break; put(p, 'F' + k); if (this.xi(k, m) < 0.5) done = true; k += d; continue; }
      const tl = this.local(w, m), ids = d > 0 ? w.clip.rows[name] || [] : [...(w.clip.rows[name] || [])].reverse(); let j = 0; for (const id of ids) { const p = this.solved(w, name + '.' + id, tl, m); if (!p) break; put(p, id[0] + (w.k + +id.slice(1))); j++; }
      if (j < ids.length || (fd || m.p).to != null) { const tail = w.clip.t[name + '~' + j], p = this.solved(w, name + '~' + j, tail && m.s < 0.2 ? Math.max(tl, tail.k[0]) : tl), a = Math.max(0, q.length - 1); if (p) { put(p); q.tail = [name + '~' + j, a, q.length - 1]; } else if (q.length) q.push([...eye]); done = true; } else k = d > 0 ? w.k + w.clip.n - (w.clip.bare ? 0 : 1) : w.k - (w.clip.bare ? 1 : 0);
    }
    if (!q.length) return null;
    if (!done) { const e = d > 0 ? n - 1 : 0; if (edge && this.plain(0, e, m)) put(lay(at(edge.t.At, this.xi(e, m)), e * P, d)); else q.push([...eye]); }
    // (its end is at the eyelet to the last hundredth)
    { const l = q[q.length - 1], w = [0, 1, 2].map(i => eye[i] - l[i]); if (Math.hypot(...w) < 0.4) NEAR.forEach((f, j) => { const v = q[q.length - 1 - j]; if (v) for (let i = 0; i < 3; i++) v[i] += w[i] * f; }); }
    if (d < 0) { const l = q.length - 1, turn = ([id, a, b]) => [id, l - b, l - a]; q.reverse(); q.marks = marks.map(turn).reverse(); if (q.tail) q.tail = turn(q.tail); } return q;
  }
  // every course as one yarn, left to right (one knitted to the left is made the other way, but drawn the same)
  yarns(m) {
    const out = [], c0 = m.p.c0 + (m.p.yarn ? 1 : 0); for (let c = c0; c > m.p.c0 + 1 - this.courses; c--) { const pts = this.course(c, m); if (pts && pts.length > 2) out.push({ c, by: this.by(c), age: m.p.c0 + 1 - c, pts }); if (c > 0 && this.feedOf(c)) { const b = this.course(c + PLY, m); if (b && b.length > 2) out.push({ c: c + PLY, by: this.by(c + PLY), age: m.p.c0 + 1 - c, pts: b, ply: 1 }); } }
    // (a carrier that has not knitted yet waits with its yarn, which runs to it from where its end is held)
    { const w = this.windows.find(w => w.clip.bare === 'whole'), seen = new Set(); if (w) for (const p of this.passes) { if (!p.yarn || p.by === undefined || seen.has(p.by)) continue; seen.add(p.by); if (p.i <= m.p.i) continue; const g = this.solved(w, (p.c0 + 1) + '~0', this.local(w, m)); if (g && g.length > 2) { g.marks = []; out.push({ c: p.c0 + 1, by: p.by, age: 0, pts: g, idle: true }); } } }
    // (each yarn's own rows, newest first: a second yarn in the same hooks, or one carrier's among several; the rows from the start are the yarn's named in `old`)
    const who = y => (y.ply ? '+' : '') + (y.c > 0 ? y.by ?? '' : this.old ?? ''), names = [...new Set(out.map(who))], chains = names.length > 1 ? names.map(k => out.filter(y => who(y) === k)) : null;
    for (const ch of chains || [out]) ch.forEach((y, i) => { y.joins = [ch[i - 1], ch[i + 1]].filter(Boolean).map(q => q.c); });      // (the rows it runs on into)
    // (while a pass lays no yarn the carrier waits beside the edge, its yarn on the last loop of the row before)
    if (this.edge && !m.p.yarn) { const pts = this.plain(0, this.next(0, m) > 0 ? 0 : this.n - 1, m); pts.marks = []; out.unshift({ c: m.p.c0 + 1, by: this.by(m.p.c0 + 1), age: 0, pts }); }
    // where the yarn turned from one row into the next, the two meet
    for (const ch of chains || [out]) for (let i = 1; i < ch.length; i++) { const a = ch[i - 1].pts, b = ch[i].pts; for (const e of [0, 1]) { const u = e ? a.length - 1 : 0, v = e ? b.length - 1 : 0, w = [0, 1, 2].map(k => (b[v][k] - a[u][k]) / 2), l = Math.hypot(...w); if (l > 0.25 || l < 1e-9) continue; NEAR.forEach((f, j) => { const s = e ? -j : j, p = a[u + s], q = b[v + s]; for (let k = 0; k < 3; k++) { if (p) p[k] += w[k] * f; if (q) q[k] -= w[k] * f; } }); } }
    // (the whole bed's clip is one yarn from course to course: each stretch is rounded through its joint with the next, see smooth)
    if (this.windows.some(w => w.clip.bare === 'whole')) for (const ch of chains || [out]) for (let i = 1; i < ch.length; i++) { const A = ch[i - 1].pts, B = ch[i].pts, far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), G = 7;
      for (const [ea, eb] of [[0, 0], [0, 1], [1, 0], [1, 1]]) { const pa = ea ? A[A.length - 1] : A[0], pb = eb ? B[B.length - 1] : B[0]; if (far(pa, pb) > 0.2) continue; for (let k = 0; k < 3; k++) pa[k] = pb[k] = (pa[k] + pb[k]) / 2; const near = (Q, e) => e ? Q.slice(-G - 1, -1).reverse() : Q.slice(1, G + 1), na = near(B, eb), nb = near(A, ea);      // (the other's points, from the joint outwards)
        if (ea) A.post = na; else A.pre = na.reverse(); if (eb) B.post = nb; else B.pre = nb.reverse(); break; } }
    return out;
  }
  // is course c the last its carrier made, while another carrier knits? Then its yarn runs on to where that carrier waits
  waits(c, m) { if (c <= 0 || !m.p.yarn) return false; const b = this.by(c); return b !== undefined && b !== m.p.by && !this.passes.some(p => p.yarn && p.by === b && p.c0 + 1 > c && p.i <= m.p.i); }
  // the carriers that stand still at this moment: [{ by, at: its eyelet, c: the course its yarn made last, or will make first }]
  // (only where the fabric's own yarn has a carrier too: elsewhere the carriers all park in one place beside the bed, and one is drawn)
  waiting(m) { const out = [], names = [...new Set(this.passes.filter(p => p.yarn && p.by !== undefined).map(p => p.by))]; if (names.length < 2 || this.old == null) return out;
    for (const b of names) { if (m.p.yarn && m.p.by === b) continue; const mine = this.passes.filter(p => p.yarn && p.by === b), last = mine.filter(p => p.i < m.p.i).pop(), p = last || mine[0], o = p.off || [0, 0, 0], x = last ? this.way(last)[1] : this.way(p)[0]; out.push({ by: b, at: [x * P + o[0], EYE.y + o[1], EYE.z + o[2]], c: p.c0 + 1 }); } return out; }
  by(c) { return c >= PLY / 2 ? this.feedOf(c - PLY)?.by : c > 0 ? this.passes.find(p => p.yarn && p.c0 === c - 1)?.by : undefined; }
  // the second yarn of the pass that made course c, if it laid one
  feedOf(c) { const p = c > 0 && this.passes.find(p => p.yarn && p.c0 === c - 1); return p && p.plus ? { d: p.d, ...p.plus[0] } : null; }
  fresh(l, m) { return !!m.p.yarn && l.c === m.p.c0 + 1; }                  // a loop of the row being made
  ends() { return [-0.62, this.n - 0.38]; }                                 // where the drawn piece of bed begins and stops
}

// ------------------------------------------------------------------------------------------------
// A CIRCULAR MACHINE: N needles stand round a cylinder. The cylinder turns; the feeders and their cams stand still, one
// every `every` needles. What a needle does at a feeder is a plain row seen from the carriage, so the same clip serves.
// Places are in needle pitches from the feeder that is looked at (+: the way the needles go, to the right seen from
// outside); time is how far the cylinder has turned, in pitches, and needle 1 is at the feeder when it is `lead`. Each
// feeder's yarn makes every 4th row or so: row c is feeder c's (counted round and round).
// ------------------------------------------------------------------------------------------------
const mod = (a, n) => ((a % n) + n) % n;
export class Ring {
  constructor({ N = 120, every = 30, n = 11, courses = 4, feeder = 1, lead = 7 } = {}) {
    Object.assign(this, { N, every, n, courses, feeder, lead, back: [], bb: 'B', upper: false, feeders: N / every, radius: N * P / (2 * Math.PI), length: N }); this.mid = Math.ceil(n / 2); this.line = new Cloth({ n: 2 * this.mid + 1, courses, passes: [{ d: -1 }] }); this.passes = [{ i: 0, t0: 0, d: -1, yarn: true, c0: feeder - 1 }]; this.slots = Array.from({ length: this.line.n }, (_, k) => 's' + k);
  }
  get knit() { return this.line.knit; } set knit(k) { this.line.knit = k; }
  when(t) { const j = Math.floor(t + 1e-9), f = Math.max(0, t - j), X = this.mid - f; return { t, j, f, d: -1, X: 0, p: this.passes[0], flat: { t, p: this.line.passes[0], s: this.line.n - 1 - XA - X, d: -1, X } }; }
  // the needle in slot k: its number (0 for needle 1), its place, and how often it has been round
  who(k, m) { const at = k - this.mid - m.j + this.lead, no = mod(at, this.N), place = k - this.mid + m.f; return { no, place, turn: Math.round((m.t - this.lead + no - place) / this.N) }; }
  op() { return 'K'; }
  rack() { return 0; }
  start() { return null; }
  ends() { return [-this.n / 2, this.n / 2]; }
  fresh(l) { return mod(l.c, this.feeders) === this.feeder; }
  needles(m) { return Array.from({ length: this.line.n }, (_, k) => { const { no, place } = this.who(k, m); return { id: 'F' + no, bed: 'F', k: no, no: no + 1, slot: 'Fs' + k, x: place * P, u: lift(place), op: 'K', leaf: 0, th: this.knit ? this.line.latch(k, m.flat) : 0, out: Math.abs(place) > this.n / 2 }; }); }
  loops(m) {
    const on = {}, off = [], S = STAGE; Object.defineProperty(on, 'off', { value: off }); for (let k = 0; k < this.line.n; k++) {
      const { no, place: x, turn } = this.who(k, m), c = turn * this.feeders + this.feeder, id = 'F' + no, l = on[id] = []; if (x < S.OFF) l.push({ id: `${c - 1}.${id}`, c: c - 1, at: x < S.LEAVE ? 'hook' : x < S.BEHIND ? 'latch' : x < S.BACK ? 'stem' : x < S.SHUT ? 'latch' : 'over' }); if (x >= S.LAID) l.push({ id: `${c}.${id}`, c, at: 'hook' }); if (x >= S.OFF && x < S.LOW) off.push({ id: `${c - 1}.${id}`, c: c - 1, at: 'over', on: id, gone: (x - S.OFF) / (S.LOW - S.OFF) });
    } return on;
  }
  eye() { return [0, EYE.y, EYE.z]; }
  // the rows at the feeder, as if the cylinder were rolled out flat (bend them with `bent`). c: how many rows older than the
  // one being made (0, -1, ...)
  yarns(m) {
    const s = -m.flat.X * P; return this.line.yarns(m.flat).map(y => { const pts = y.pts.map(p => [p[0] + s, p[1], p[2]]); pts.marks = y.pts.marks.map(([id, a, b]) => { const { no, turn } = this.who(+id.split('.F')[1], m); return [`${turn * this.feeders + this.feeder - y.age}.F${no}`, a, b]; }); return { c: this.feeder - y.age, age: y.age, pts }; });
  }
  bent([x, y, z]) { const [u, n] = offBed('F', y, z); return this.round(x, u, n); }
  round(x, u, n) { const a = x / this.radius, r = this.radius + n; return [r * Math.sin(a), u, r * Math.cos(a)]; }       // (x: mm round the cylinder, u: up, n: outward)
}
