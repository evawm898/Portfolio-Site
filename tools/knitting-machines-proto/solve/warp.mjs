// warp knitting on the same needles: every needle gets a yarn of its own, from its own guide, and all of them knit at
// once. One yarn is solved; its neighbours are copies of it, a needle apart. The guide of yarn 0 stands between needles
// 0 and 1 and laps them in turn, so every other row is the mirror image of the one before: after each row the whole
// picture is turned over, and the next one starts from the right again.
import fs from 'node:fs';
import { P, R, N, HC, S45, slope, E } from './rig.mjs'; import { GUIDE, WHEN, barAt, guideAt, pullAt, at3 } from '../../../knitting-machines-warp.js';
import { World, Strand, H0 } from './solve.mjs';
import { guide, JA, JB, JC, evenN, lengthOf, even, crossings } from './knit.mjs';
const part = (s, a, b, e = 0.3) => slope((s - a) / (b - a), e);
export const SEGW = 56;                                   // pieces in one row's yarn: the underlap and the loop after it
// the machine's motion is the page's own (knitting-machines-warp.js)
export { barAt, pullAt, at3 } from '../../../knitting-machines-warp.js'; export const ringAt = guideAt, T = WHEN;
export const exitAt = s => { const g = ringAt(s); return at3(g.x, g.u + GUIDE.free.u, g.n + GUIDE.free.n); };
// a guide's ring and rod, which no yarn may enter
export const sdRing = (g, x, y, z) => { const u = (y - z) * S45 - g.u, n = (y + z) * S45 - g.n, dx = x - g.x; const a = Math.hypot(Math.hypot(dx, u) - GUIDE.r, n) - GUIDE.w, rod = u > GUIDE.r ? Math.hypot(dx, n) - GUIDE.rod : 9; return Math.min(a, rod); };
// all the guides, at a moment
export const rings = s => { const g = ringAt(s); return [(x, y, z) => { let d = 9; const k = Math.round((x - g.x) / P); for (let j = k - 1; j <= k + 1; j++) d = Math.min(d, sdRing({ ...g, x: g.x + j * P }, x, y, z)); return d; }]; };
// ------------------------------------------------------------------------------------------------ a yarn and its copies
export class Band extends World {
  constructor(o = {}) { super(o); this.shifts = [-2, -1, 1, 2]; }
  set(main) { this.main = main; this.strands = [main, ...this.shifts.map(k => new Strand('i' + k, Array.from(main.p.subarray(0, main.n * 3), (v, i) => i % 3 ? v : v + k * P), { fixed: true }))]; }
  sync() { const { X, off } = this, n = this.main.n * 3; this.shifts.forEach((k, i) => { const o = off[i + 1] * 3; for (let j = 0; j < n; j += 3) { X[o + j] = X[j] + k * P; X[o + j + 1] = X[j + 1]; X[o + j + 2] = X[j + 2]; } }); }
  // (the yarn on its way to the guide is taut, but does not pull at the last loop's end)
  smooth() { const y = this.main, l = y.lock; y.lock = l + 1; super.smooth(); y.lock = l; }
  gather() { super.gather(); if (this.main) { this.sync(); this.X0 = Float64Array.from(this.X); } }
  pins() { super.pins(); this.sync(); }
  yarnYarn(om = 0.6) { const w = super.yarnYarn(om); this.sync(); return w; }
}
// a finished row as a first guess. c: rows old (1: on the needles); odd ones on needle 1, from the left
export function lap(c, D) {
  const k = c % 2, sp = k ? -1 : 1, q = [], put = (s, dD = 0, w = null, x = null) => { const [y, z] = guide(D + JB * Math.cos(s) + dD, w ?? JC * Math.cos(2 * s)); q.push(x ?? k * P + P * s / (2 * Math.PI) + JA * P * Math.sin(2 * s), y, z); };
  for (let i = 0; i <= 42; i++) put(sp * Math.PI * (1 - i * 1.75 / 42));
  const [y1, z1] = guide(D - 0.95 * JB, 1.8), [y2, z2] = guide(D - 1.12 * JB, 1.8); q.push(k * P + sp * 0.08 * P, y1, z1, k * P + sp * 0.5 * P, y2, z2); return q;
}
export class Warp {
  constructor({ rows = 6, free = 3, iters = 24, step = 0.1 } = {}) {
    Object.assign(this, { rows, free, iters, step }); this.w = new Band(); this.s = 0; this.row = 0; this.state = 'hook'; this.th = N.SHUT; this.len = null;
    // (the fabric below the needles: warp-cell.mjs)
    const cell = JSON.parse(fs.readFileSync(new URL('./warp-cell.json', import.meta.url))); this.len = cell.L;
    let p = []; this.marks = [0]; for (let c = rows; c >= 1; c--) { const q = []; for (let i = 0; i < cell.q.length; i += 3) q.push(c % 2 ? P - cell.q[i] : cell.q[i], ...guide(-3.2 - (c - 1) * HC + cell.q[i + 1], cell.q[i + 2])); const e = evenN(q, SEGW); p.push(...(p.length ? e.slice(3) : e)); this.marks.push(p.length / 3 - 1); }
    const a = p.slice(-3), b = exitAt(0), m = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / H0); for (let i = 1; i <= m; i++) for (let k = 0; k < 3; k++) p.push(a[k] + (b[k] - a[k]) * i / m);
    this.y = new Strand('y', p, { lock: this.marks[rows] }); this.hold(); this.needles = [-1, 0, 1, 2].map(k => ({ x: k * P, bed: 'F', u: E.REST, n: 0, th: N.SHUT })); this.w.needles = this.needles;
  }
  // the older rows are given: the take-down holds them
  hold() { const y = this.y; y.given = new Uint8Array(4000); for (let i = 0; i <= this.marks[this.rows - this.free]; i++) y.given[i] = 1; this.base = Float64Array.from(y.p.subarray(0, (this.marks[this.rows - this.free] + 1) * 3)); }
  latch() {
    const y = this.y, C = R + 0.33, a = this.marks[this.rows - 1], b = this.marks[this.rows], u = this.needles[0].u, old = { p: y.p.subarray(a * 3, (b + 1) * 3), n: b - a + 1 };
    const head = crossings(old, P, u).filter(c => c.b > 0.1 && c.a > -22 && c.a < 4).sort((m, n) => n.b - m.b)[0], da = head && head.a - N.PIV.a, db = head && head.b - N.PIV.b, f = head && Math.atan2(db, da), r = head && Math.hypot(da, db); let lo = N.SHUT, hi = N.OPEN; this.head = head;
    if (this.state === 'hook' && head) { if (r < N.L + 1.2) lo = Math.max(lo, f + Math.asin(Math.min(1, C / r))); if (head.a < N.PIV.a - N.L - 1.1) this.state = 'stem'; }
    else if (this.state === 'stem' && head) { if (r < N.L + 1.2) hi = Math.min(hi, f - Math.asin(Math.min(1, C / r))); if (head.a > 0.4) this.state = 'off'; }
    const want = this.state === 'hook' ? (this.s > T.in[0] ? N.OPEN : lo) : this.state === 'stem' ? hi : N.SHUT, d = 0.06; this.th = Math.min(N.OPEN, Math.max(N.SHUT, this.th + Math.max(-d, Math.min(d, want - this.th))));
  }
  // the loop is drawn: from here on its yarn is a fixed length. It ends a little past the edge of the bed, on the way out
  lock() {
    const y = this.y, a = y.lock; let h = a, best = -1e9; for (let i = a; i < y.n; i++) { const d = -(y.p[i * 3 + 1] - y.p[i * 3 + 2]) * S45 + (y.p[i * 3 + 1] + y.p[i * 3 + 2]) * S45 * 0.2; if (d > best && Math.abs(y.p[i * 3]) < 1.5) { best = d; h = i; } }
    let L = this.len; if (!L) { let i = h; while (i < y.n - 2 && (y.p[i * 3 + 1] - y.p[i * 3 + 2]) * S45 < -0.2) i++; L = y.len(a, i) + 2.2; }
    let i = a, s = 0; while (i < y.n - 2 && s + y.seg(i) < L) s += y.seg(i++); const f = (L - s) / y.seg(i), q = Array.from(y.p.subarray(a * 3, (i + 1) * 3)); for (let c = 0; c < 3; c++) q.push(y.p[i * 3 + c] + (y.p[i * 3 + 3 + c] - y.p[i * 3 + c]) * f);
    const e = evenN(q, SEGW), np = [...y.p.subarray(0, a * 3), ...e, ...y.p.subarray((i + 1) * 3, y.n * 3)], last = y.pin.get(y.n - 1); y.pin.delete(y.n - 1); const rest = Array.from(y.rest.subarray(0, a)); y.p = Float64Array.from(np); y.n = np.length / 3; y.pin.set(y.n - 1, last); y.lock = a + SEGW; y.rest = new Float64Array(y.n - 1).fill(-1); y.rest.set(rest); for (let k = a; k < y.lock; k++) y.rest[k] = L / SEGW; this.marks.push(y.lock); this.L = L; this.locked = true; if (this.log) console.log('   row', this.row, 'yarn', L.toFixed(2), 'to the hook', y.len(a, h).toFixed(2));
  }
  move(ds) {
    this.s = Math.min(1, this.s + ds); const { s, y, w } = this, g = ringAt(s), e = exitAt(s); for (const q of this.needles) q.u = barAt(s); this.latch(); for (const q of this.needles) q.th = this.th; if (!this.locked && s >= T.down[1]) this.lock();
    const dy = pullAt(s); for (let i = 0; i < this.base.length / 3; i++) y.p[i * 3 + 1] = this.base[i * 3 + 1] - dy;
    w.eyelets = rings(s);
    y.pin.set(y.n - 1, e); y.p.set(e, (y.n - 1) * 3); y.respace(); w.set(y); this.draw(); return w.relax(this.iters);
  }
  // after the stitch is drawn every row goes to the place of the one below it, turned over (the yarn below the needles is
  // drawn there gently)
  places() { const y = this.y, m = this.marks; this.to = m.slice(1).map((b, i) => Float64Array.from(y.p.subarray(m[i] * 3, (b + 1) * 3), (v, j) => j % 3 ? v : P - v)); }
  draw() {
    const { w, y, s, marks: m } = this, t = part(s, T.pull[0] - 0.02, 1, 0.4), K = (this.K ?? 0.04) * t; w.pull = null; if (!this.to || t <= 0 || !this.locked) return; const n = this.to.length, G = [];
    for (let r = 2; r < m.length; r++) { const q = this.to[r - 2]; if (!q) continue; for (let i = 1; i <= SEGW; i++) G.push([m[r - 1] + i, q[i * 3], q[i * 3 + 1], q[i * 3 + 2]]); }
    w.pull = W => { const X = W.X; for (const [i, a, b, c] of G) { if (!W.W[i]) continue; const A = i * 3; X[A] += (a - X[A]) * K; X[A + 1] += (b - X[A + 1]) * K; X[A + 2] += (c - X[A + 2]) * K; } W.sync(); };
  }
  // the next step: nothing on the machine moves further than `step` in it
  next(s = this.s) { const far = (a, b) => { const p = ringAt(a), q = ringAt(b); return Math.max(Math.abs(barAt(b) - barAt(a)), Math.hypot(p.x - q.x, p.n - q.n), Math.abs(pullAt(b) - pullAt(a)), pullAt(a) > 0 ? (b - a) * 20 : 0); }; let d = 0.005; while (far(s, Math.min(1, s + d)) > this.step) d *= 0.8; return d; }
  // the row is done: turned over, and its oldest row dropped
  turn() { const y = this.y, m = this.marks[1]; this.row++; const p = y.p.subarray(m * 3, y.n * 3), last = y.pin.get(y.n - 1); y.p = Float64Array.from(p, (v, i) => i % 3 ? v : P - v); y.rest = y.rest.slice(m); y.n -= m; y.lock -= m; y.pin = new Map([[y.n - 1, last]]); this.marks = this.marks.slice(1).map(v => v - m); this.hold(); this.s = 0; this.state = 'hook'; this.locked = false; }
  snap() { const y = this.y; return { s: this.s, u: this.needles[0].u, th: this.th, lock: y.lock, marks: this.marks.slice(), n: y.n, p: Float64Array.from(y.p.subarray(0, y.n * 3)) }; }
}
// a snapshot as a moment for vw.sh: the yarn and its neighbours
export const picture = (f, ks = [-1, 0, 1]) => ({ t: f.s + (f.row || 0), eye: null, needles: [-1, 0, 1, 2].map(k => ({ x: k * P, bed: 'F', u: f.u, th: f.th })), yarns: ks.map(k => ({ id: k ? 'n' + k : 'new', p: Array.from(f.p, (v, i) => +(i % 3 ? v : v + k * P).toFixed(3)) })) });
if (process.argv[1].endsWith('warp.mjs')) {
  const rows = +(process.argv[2] || 4), out = process.argv[3], W = new Warp({ iters: +(process.env.IT || 24) }), T0 = Date.now(), F = []; W.log = true; let r;
  { const e = exitAt(0); W.y.pin.set(W.y.n - 1, e); W.y.setRest(); for (let i = W.y.lock; i < W.y.n - 1; i++) W.y.rest[i] = -1; for (let i = 0; i < 80; i++) { W.y.respace(); W.w.set(W.y); r = W.w.relax(30); } } W.places(); console.log('settled', r.yy.toFixed(3), r.ys.toFixed(3), 'nodes', W.y.n, ((Date.now() - T0) / 1000).toFixed(1) + 's'); F.push(picture(W.snap()));
  for (let q = 0; q < rows; q++) {
    let wy = 0, ws = 0, n = 0, rec = 0; const before = W.snap(); while (W.s < 1) { const r = W.move(W.next()); wy = Math.max(wy, r.yy); ws = Math.max(ws, r.ys); n++; if (W.s >= rec) { rec += 0.02; F.push(picture({ ...W.snap(), row: q })); } if (n % 100 === 0) { console.log('row', q, 's', W.s.toFixed(3), 'touch', wy.toFixed(3), ws.toFixed(3), W.state, 'latch', W.th.toFixed(2), 'nodes', W.y.n, ((Date.now() - T0) / 1000).toFixed(1) + 's'); wy = ws = 0; } }
    if (q === 1) W.len = W.L; W.turn(); const a = W.snap(); let d = 0; if (a.marks.length === before.marks.length) { const m = Math.min(a.lock, before.lock); for (let i = before.marks[3] || 0; i <= m; i++) d = Math.max(d, Math.hypot(a.p[i * 3] - before.p[i * 3], a.p[i * 3 + 1] - before.p[i * 3 + 1], a.p[i * 3 + 2] - before.p[i * 3 + 2])); } console.log('row', q, 'done; differs from the one before by', d.toFixed(2), 'steps', n);
  }
  if (out) fs.writeFileSync(out, JSON.stringify(F)); if (process.argv[4]) fs.writeFileSync(process.argv[4], JSON.stringify({ ...W.snap(), p: Array.from(W.y.p.subarray(0, W.y.n * 3)), rest: Array.from(W.y.rest), len: W.len }));
}
