// a row of front-bed needles knitting pass after pass, to see how the yarn really goes
import fs from 'node:fs';
import { P, R, GAP, S45, N, toF, fromF, HC, CAM, slope, lift } from './rig.mjs'; export { HC, CAM, slope, lift };
import { World, Strand, H0 } from './solve.mjs';
export const JA = 0.21, JB = 3.41, JC = 0.7, ZF = -1.6;
// the fabric's path from the gap up over the knock-over edge to the hooks; d = 0 at the top of the bend
const RC = 0.3 + 0.55, CY = -0.7243, CZ = 0.3;                     // about the rounded edge
export function guide(d, w = 0) {
  // straight up the gap at z = ZF, round the edge, along the bed towards the hook
  const zs = ZF, arc = RC * (Math.PI * 0.75), y0 = CY;          // the arc runs from pointing at -z to pointing along n
  let y, z, ty, tz;
  if (d < -arc) { const s = -arc - d, k = Math.min(1, s / 3), e = k * k * (3 - 2 * k); y = y0 - s; z = CZ - RC + (zs - (CZ - RC)) * e; ty = 1; tz = 0; }
  else if (d < 0) { const a = Math.PI + (d + arc) / RC; /* angle from +z axis towards y */ y = CY - Math.sin(a) * RC * 1; z = CZ + Math.cos(a) * RC; ty = 0; tz = 0; const u = a - Math.PI; y = CY + Math.sin(u) * RC; z = CZ - Math.cos(u) * RC; ty = Math.cos(u); tz = Math.sin(u); }
  else { const u = Math.PI * 0.75; y = CY + Math.sin(u) * RC + d * Math.cos(u); z = CZ - Math.cos(u) * RC + d * Math.sin(u); ty = Math.cos(u); tz = Math.sin(u); }
  return [y + tz * w, z - ty * w];
}
export function jersey(k0, k1, D, { n = 44, x0 = 0 } = {}) {      // one course as a yarn through wales k0..k1
  const q = []; for (let k = k0; k <= k1; k++) for (let i = 0; i <= n; i++) { if (i === n && k < k1) continue; const s = -Math.PI + 2 * Math.PI * i / n; const x = x0 + k * P + P * s / (2 * Math.PI) + JA * P * Math.sin(2 * s), [y, z] = guide(D + JB * Math.cos(s), JC * Math.cos(2 * s)); q.push(x, y, z); }
  return q;
}
export const lengthOf = q => { let s = 0; for (let i = 3; i < q.length; i += 3) s += Math.hypot(q[i] - q[i - 3], q[i + 1] - q[i - 2], q[i + 2] - q[i - 1]); return s; };
export const SEG = 43;
// each needle's stretch re-spaced into SEG even pieces
export function perWale(q, m, n) { const o = []; for (let k = 0; k < n; k++) { const a = []; for (let i = k * m; i <= (k + 1) * m; i++) a.push(q[i * 3], q[i * 3 + 1], q[i * 3 + 2]); const L = lengthOf(a), e = evenN(a, SEG); o.push(...(k ? e.slice(3) : e)); } return o; }
export function evenN(q, m) { const n = q.length / 3, L = lengthOf(q), o = []; const seg = j => Math.hypot(q[j * 3 + 3] - q[j * 3], q[j * 3 + 4] - q[j * 3 + 1], q[j * 3 + 5] - q[j * 3 + 2]); let i = 0, acc = 0, s = seg(0); for (let k = 0; k <= m; k++) { const t = L * k / m; while (i < n - 2 && acc + s < t - 1e-9) { acc += s; i++; s = seg(i); } const f = Math.min(1, Math.max(0, (t - acc) / (s || 1))); for (let c = 0; c < 3; c++) o.push(q[i * 3 + c] + (q[i * 3 + 3 + c] - q[i * 3 + c]) * f); } return o; }
// resample a polyline evenly
export function even(q, h = H0) {
  const n = q.length / 3, L = lengthOf(q), m = Math.round(L / h), o = []; let i = 0, acc = 0, s = 0; const seg = j => Math.hypot(q[j * 3 + 3] - q[j * 3], q[j * 3 + 4] - q[j * 3 + 1], q[j * 3 + 5] - q[j * 3 + 2]); s = seg(0);
  for (let k = 0; k <= m; k++) { const t = L * k / m; while (i < n - 2 && acc + s < t - 1e-9) { acc += s; i++; s = seg(i); } const f = Math.min(1, Math.max(0, (t - acc) / s)); for (let c = 0; c < 3; c++) o.push(q[i * 3 + c] + (q[i * 3 + 3 + c] - q[i * 3 + c]) * f); }
  return o;
}
// where a yarn crosses the needle's middle plane, in the needle's frame (a along, b out)
export function crossings(s, x0, u) {
  const r = []; const p = s.p; for (let i = 0; i < s.n - 1; i++) { const a = p[i * 3] - x0, b = p[i * 3 + 3] - x0; if ((a <= 0) === (b <= 0)) continue; const f = a / (a - b), y = p[i * 3 + 1] + (p[i * 3 + 4] - p[i * 3 + 1]) * f, z = p[i * 3 + 2] + (p[i * 3 + 5] - p[i * 3 + 2]) * f, [uu, n] = fromF(y, z); r.push({ a: uu - u, b: n, i }); }
  return r;
}
export class Knit {
  constructor({ n = 9, eye = { y: 6.4, z: -2.6 }, cam = CAM, iters = 24, step = P / 100 } = {}) {
    Object.assign(this, { n, eye, cam, iters, step }); this.w = new World(); this.pass = 0; this.X = -6 * P; this.t = 0;
    // four courses hanging, the newest on the needles; the lowest ones are given (the take-down holds them)
    this.D0 = -0.35; this.courses = [];
    for (let c = 0; c < 5; c++) { const s = new Strand('c' + (4 - c), perWale(jersey(0, n - 1, -3.2 - c * HC, { n: 88 }), 88, n), { fixed: c > 2 }); s.ports = Array.from({ length: n + 1 }, (_, k) => k * SEG); this.edge(s); this.courses.push(s); }
    this.needles = Array.from({ length: n }, (_, k) => ({ x: k * P, bed: 'F', u: cam.rest, n: 0, th: N.SHUT, state: 'hook' }));
    this.w.needles = this.needles; this.w.strands = this.courses;
  }
  edge(s) { s.pin.set(0, [-P / 2, null, null]); s.pin.set(s.n - 1, [(this.n - 0.5) * P, null, null]); }
  xi(k) { return (this.X - k * P) / P; }
  // the shapes a course passes through on its way down: on the needles, then one and two places below
  learn() {
    this.places = this.courses.map(s => { return { p: Float64Array.from(s.p.subarray(0, s.n * 3)), n: s.n, ports: s.ports.slice() }; });
  }
  port(s) { s.ports = [0]; for (let k = 0; k < this.n - 1; k++) { const b = (k + 0.5) * P; let best = 0, d = 1e9; for (let i = s.ports[k] + 3; i < s.n; i++) { const e = Math.abs(s.p[i * 3] - b) + 0.0005 * Math.abs(i - s.ports[k] - s.n / this.n); if (e < d) { d = e; best = i; } } s.ports.push(best); } s.ports.push(s.n - 1); }
  // a wave solved before: every needle is drawn towards the same motion, so all of them end up alike
  waveGuides() {
    const g = [], W = this.wave, m = (SEG + 1) * 3, kw = this.waveK || 3; const at = (id, xi, i) => { let u = Math.max(0, Math.min(W.n - 1.001, (xi - W.x0) / W.dx)); const j = Math.floor(u), t = u - j, A = W.S[id][j], B = W.S[id][j + 1]; if (!A || !B) return null; return [0, 1, 2].map(c => A[i * 3 + c] + (B[i * 3 + c] - A[i * 3 + c]) * t); };
    const add = (s, id) => { if (!s || !s.ports || s.fixed) return; for (let k = 0; k < this.n; k++) { if (s.ports[k + 1] == null) continue; const xi = this.xi(k); for (let i = k ? 1 : 0; i <= SEG; i++) { const t = at(id, xi, i); if (t) g.push([s, s.ports[k] + i, kw, t[0] + k * P, t[1], t[2]]); } } };
    add(this.fresh, 0); this.courses.forEach((s, c) => { if (c < 3) add(s, c + 1); }); return g;
  }
  guides() {
    if (this.wave) return this.waveGuides();
    const g = []; const w0 = k => slope((this.xi(k) - 3.3) / 1.4, 0.4);
    const add = (s, to) => { if (!s || !s.ports || s.fixed) return; const q = this.places[to]; for (let k = 0; k < this.n; k++) { const w = w0(k); if (s.ports[k + 1] == null) continue; const was = to >= 2 ? this.places[to - 1] : null; if (w <= 0 && !was) continue; const a = s.ports[k], b = s.ports[k + 1], c = q.ports[k], d = q.ports[k + 1]; for (let i = a + (k ? 1 : 0); i <= b; i++) { const t = c + (d - c) * (i - a) / (b - a), j = Math.min(d - 1, Math.floor(t)), f = t - j; const at = (Q, tt) => { const jj = Math.min(Q.n - 2, Math.floor(tt)), ff = tt - jj; return [0, 1, 2].map(h => Q.p[jj * 3 + h] + (Q.p[jj * 3 + 3 + h] - Q.p[jj * 3 + h]) * ff); };
      let T = at(q, t), W = w; if (was) { const t0 = was.ports[k] + (was.ports[k + 1] - was.ports[k]) * (i - a) / (b - a), T0 = at(was, t0); T = T.map((v, h) => T0[h] + (v - T0[h]) * w); W = 1; } g.push([s, i, W, ...T]); } } };
    add(this.fresh, 0); this.courses.forEach((s, c) => { if (c + 1 < this.places.length) add(s, c + 1); });
    return g;
  }
  // the latch follows the yarns: open ahead of a loop leaving the hook, shut ahead of one coming up the needle
  latches() {
    for (const [k, q] of this.needles.entries()) {
      const old = this.courses[this.top], young = this.fresh; let lo = N.SHUT, hi = N.OPEN; const C = R + 0.33;
      const pol = c => { const da = c.a - N.PIV.a, db = c.b - N.PIV.b; return { f: Math.atan2(db, da), r: Math.hypot(da, db) }; };
      const head = old ? crossings(old, q.x, q.u).filter(c => c.b > 0.1 && c.a > -22 && c.a < 4).sort((m, n) => n.b - m.b)[0] : null;
      q.head = head;
      if (q.state === 'hook' && head) { const p = pol(head); if (p.r < N.L + 1.2) lo = Math.max(lo, p.f + Math.asin(Math.min(1, C / p.r))); if (head.a < N.PIV.a - N.L - 1.1) q.state = 'stem'; }
      else if (q.state === 'stem' && head) { const p = pol(head); if (p.r < N.L + 1.2) hi = Math.min(hi, p.f - Math.asin(Math.min(1, C / p.r))); if (head.a > 0.4) q.state = 'off'; }
      if (q.state === 'off') hi = N.SHUT;
      const want = q.state === 'hook' ? (this.xi(k) > -1.4 ? N.OPEN : lo) : q.state === 'stem' ? hi : N.SHUT;
      const dmax = 0.06; q.th = Math.min(N.OPEN, Math.max(N.SHUT, q.th + Math.max(-dmax, Math.min(dmax, want - q.th))));
    }
  }
  begin() {   // a new pass: the eyelet comes in from the left
    this.pass++; this.X = -5.2 * P; this.top = 0;
    const e = this.eye, x0 = -P / 2; this.fresh = null;
    for (const q of this.needles) q.state = 'hook';
    // where the lowest free course is going: the lattice one place down
    this.below = this.courses.map(s => Float64Array.from(s.p));
  }
  eyeAt() { return [this.X, this.eye.y, this.eye.z]; }
  stepOnce(dX) {
    const { w, n } = this; this.X += dX; this.t++;
    for (const [k, q] of this.needles.entries()) q.u = lift(this.xi(k), this.cam);
    this.latches();
    // the take-down: every course already below the needles goes down one course, a little behind the carriage
    const sh = x => HC * slope(((this.X - x) / P - 3.1) / 1.8, 0.3);
    this.courses.forEach((s, c) => { if (!s.fixed) return; const b = this.below[c]; for (let i = 0; i < s.n; i++) s.p[i * 3 + 1] = b[i * 3 + 1] - sh(s.p[i * 3]); });
    // the new yarn comes in once the eyelet is over the fabric
    if (!this.fresh && this.X > -P / 2 + 0.6) {
      const e = this.eyeAt(), q = []; const x0 = -P / 2, E0 = [x0, 0.3, -1.3], m = Math.max(2, Math.ceil(Math.hypot(e[0] - x0, e[1] - E0[1], e[2] - E0[2]) / H0)); for (let i = 0; i <= m; i++) for (let c = 0; c < 3; c++) q.push(E0[c] + (e[c] - E0[c]) * i / m);
      const s = this.fresh = new Strand('new', q, { lock: 0 }); s.rest.fill(-1); s.pin.set(0, E0); s.pin.set(s.n - 1, e); w.strands = [s, ...this.courses];
    }
    const s = this.fresh;
    if (s && !this.cut) {
      s.pin.set(s.n - 1, this.eyeAt()); s.p.set(this.eyeAt(), (s.n - 1) * 3); s.respace();
      // lock each loop as its needle reaches its lowest point
      for (let k = 0; k < n; k++) if (this.xi(k) >= this.cam.d1 && !(this.locked > k)) {
        const b = (k + 0.5) * P, a = s.lock; let i = a; for (let j = a; j < s.n - 1; j++) if (s.p[j * 3] <= b && s.p[j * 3 + 3] > b) { i = j; break; }
        const f = (b - s.p[i * 3]) / (s.p[i * 3 + 3] - s.p[i * 3]), q = Array.from(s.p.subarray(a * 3, (i + 1) * 3)); for (let c = 0; c < 3; c++) q.push(s.p[i * 3 + c] + (s.p[i * 3 + 3 + c] - s.p[i * 3 + c]) * f);
        const e = evenN(q, SEG), rest = Array.from(s.p.subarray((i + 1) * 3, s.n * 3)), np = Float64Array.from([...s.p.subarray(0, a * 3), ...e, ...rest]), last = s.pin.get(s.n - 1);
        s.pin.delete(s.n - 1); s.p = np; s.n = np.length / 3; s.pin.set(s.n - 1, last); const r = new Float64Array(s.n - 1).fill(-1); r.set(s.rest.subarray(0, a)); s.lock = a + SEG; for (let j = a; j < s.lock; j++) r[j] = s.seg(j); s.rest = r;
        this.locked = k + 1; s.ports = s.ports || [0]; s.ports.push(s.lock); if (k === 0) s.pin.set(0, [-P / 2, null, null]);
      }
      if (this.locked >= n) { this.cut = true; const i = s.lock; s.p = s.p.slice(0, (i + 1) * 3); s.n = i + 1; s.rest = s.rest.slice(0, i); s.lock = i; s.pin = new Map(); this.edge(s); }
    }
    const g = this.places ? this.guides() : [], KG = +(process.env.KG || 0.04);
    w.pull = g.length ? W => { const X = W.X, off = new Map(W.strands.map((q, i) => [q, W.off[i]])); for (const [q, i, wt, x, y, z] of g) { const A = (off.get(q) + i) * 3, f = KG * wt; if (!W.W[A / 3]) continue; X[A] += (x - X[A]) * f; X[A + 1] += (y - X[A + 1]) * f; X[A + 2] += (z - X[A + 2]) * f; } } : null;
    return w.relax(this.iters);
  }
  end() {   // the row is done: every course takes the next place down
    const s = this.fresh; s.id = 'c' + (this.courses.length + this.pass); this.courses.unshift(s); this.fresh = null; this.cut = false; this.locked = 0;
    const old = this.courses.pop(); this.w.strands = this.courses;
    this.courses.forEach((c, i) => { if (i > 2 && !c.fixed) { c.fixed = true; } });
  }
  snap() { const f = v => +v.toFixed(3); return { X: f(this.X), pass: this.pass, eye: this.fresh && !this.cut ? this.eyeAt().map(f) : null, needles: this.needles.map(q => ({ x: f(q.x), u: f(q.u), th: f(q.th), bed: q.bed })), yarns: this.w.strands.map(s => ({ id: s.id, fixed: s.fixed, ports: s.ports && s.ports.slice(), lock: s.lock, p: Array.from(s.p.subarray(0, s.n * 3), f) })) }; }
}
if (process.argv[2] === 'len') { const q = jersey(0, 0, -8); console.log('lattice loop', lengthOf(q).toFixed(2)); for (const d of [-8, -3, -2.2, -1.9, -1, 0, 1, 2]) console.log(d, guide(d).map(v => v.toFixed(2)).join(' ')); }

if (process.argv[2] === 'run') {
  const n = +(process.argv[3] || 5), passes = +(process.argv[4] || 1), out = process.argv[5] || 'k.json', k = new Knit({ n, iters: +(process.env.IT || 20) }); const frames = [];
  let t0 = Date.now(), r; for (let i = 0; i < 60; i++) r = k.w.relax(30); console.log('settled', r, k.courses.slice(0, 3).map(s => (s.len() / n).toFixed(2)).join(' '), Date.now() - t0, 'ms'); k.learn(); frames.push(k.snap());
  for (let p = 0; p < passes; p++) {
    k.begin(); let c = 0, wy = 0, ws = 0; const X1 = (n - 1 + 5.6) * P;
    while (k.X < X1) { const r = k.stepOnce(k.step); wy = Math.max(wy, r.yy); ws = Math.max(ws, r.ys); if (++c % +(process.env.REC || 20) === 0 && p >= +(process.env.FROM || 0)) { frames.push({ ...k.snap(), yy: +r.yy.toFixed(3), ys: +r.ys.toFixed(3) }); } if (c % 200 === 0) console.log('pass', p + 1, 'xi0', k.xi(0).toFixed(2), 'worst yy', wy.toFixed(3), 'ys', ws.toFixed(3), 'nodes', k.w.N, ((Date.now() - t0) / 1000).toFixed(1) + 's', 'states', k.needles.map(q => q.state[0]).join('')), wy = ws = 0; }
    k.end(); { const c = k.courses[0]; console.log('  by needle', c.ports.slice(1).map((b, i) => c.len(c.ports[i], b).toFixed(2)).join(' ')); } console.log('pass', p + 1, 'loop lengths', k.courses.slice(0, 3).map(s => (s.len() / n).toFixed(2)).join(' '));
  }
  fs.writeFileSync(out, JSON.stringify(frames));
}
