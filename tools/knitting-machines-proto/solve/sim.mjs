// a scene: needles on one or two beds, yarns that run through the courses as one piece, carriers that feed them.
// The script moves the steel; the yarn follows by itself: taut where it is being fed, unstretchable where it is not,
// pushed out of the steel and of itself. Stretches that knit plainly are drawn towards the plain clip, so every
// needle that does the same thing looks the same; everything else is left to the solver.
import { P, R, N, EYE, offBed } from './rig.mjs';
import { World, Strand, H0 } from './solve.mjs';
import { evenN } from './knit.mjs';
// the yarn of a crossing where it passes over the latch, from one edge of the blade to the other, in the needle's frame
export const across = (c, q, w = 0.36) => { const p = c.y.p, out = [[c.a, c.b]], put = i => { const [u, n] = offBed(q.bed, p[i * 3 + 1], p[i * 3 + 2]); out.push([u - q.u, n]); };
  for (let i = c.i; i >= 0 && Math.abs(p[i * 3] - q.x) < w; i--) put(i); for (let i = c.i + 1; i < c.y.n && Math.abs(p[i * 3] - q.x) < w; i++) put(i); return out; };
export const SEG = 43;                                             // links in one loop
export class Yarn extends Strand {
  constructor(id, pts, o = {}) { super(id, pts, o); this.marks = []; this.given = new Uint8Array(this.n); this.eye = o.eye || null; if (o.lock == null) this.lock = this.n - 1; }
  at(i) { return [this.p[i * 3], this.p[i * 3 + 1], this.p[i * 3 + 2]]; }
  put(i, q) { this.p[i * 3] = q[0]; this.p[i * 3 + 1] = q[1]; this.p[i * 3 + 2] = q[2]; }
  respace(h) { const n = this.n; super.respace(h); if (this.n !== n) { const g = new Uint8Array(this.n); g.set(this.given.subarray(0, Math.min(n, this.n))); for (let i = this.lock + 1; i < this.n; i++) g[i] = 0; this.given = g; } }
  // the yarn beyond the last loop, up to where it next crosses x = xb, becomes a loop of its own: m links, no longer fed
  take(xb, m = SEG, pick = null) {
    const a = this.lock, p = this.p; let i = -1;
    for (let j = a; j < this.n - 1; j++) if ((p[j * 3] - xb) * (p[j * 3 + 3] - xb) <= 0 && (!pick || pick(j))) { i = j; break; }
    if (i < 0) return false;
    const f = (xb - p[i * 3]) / (p[i * 3 + 3] - p[i * 3] || 1), q = Array.from(p.subarray(a * 3, (i + 1) * 3)); for (let c = 0; c < 3; c++) q.push(p[i * 3 + c] + (p[i * 3 + 3 + c] - p[i * 3 + c]) * f);
    return this.takeAs(q, i + 1, m);
  }
  takeAs(q, from, m) { // q: the stretch from the last loop on; from: the first node after it
    const a = this.lock, e = evenN(q, m), rest = Array.from(this.p.subarray(from * 3, this.n * 3)), last = this.pin.get(this.n - 1); this.pin.delete(this.n - 1);
    const old = this.rest; this.p = Float64Array.from([...this.p.subarray(0, a * 3), ...e, ...rest]); const g = new Uint8Array(this.p.length / 3); g.set(this.given.subarray(0, a + 1)); this.given = g; this.n = this.p.length / 3; if (last) this.pin.set(this.n - 1, last);
    this.lock = a + m; const r = new Float64Array(this.n - 1).fill(-1); r.set(old.subarray(0, a)); for (let j = a; j < this.lock; j++) r[j] = this.seg(j); this.rest = r; return this.lock;
  }
  span(a, b, L) { const m = b - a; for (let i = a; i < b; i++) this.rest[i] = L / m; }       // give a stretch its own length
}
export class Sim {
  constructor({ needles, yarns, bed = 'FB', iters = 16, dYY = 0.88, dYS = 0.52, rho = 0.9, kg = 0.05, kB = 0.2, slack = 2 }) {
    this.w = new World({ bed, dYY, dYS }); this.w.rho = rho; this.w.kB = kB; this.w.slack = slack; this.needles = needles; this.yarns = yarns; this.iters = iters; this.kg = kg; this.t = 0; this.frames = []; this.worst = { yy: 0, ys: 0 };
    needles.forEach(q => { q.n = 0; q.th ??= N.SHUT; q.u ??= -1.5; });
  }
  // where yarns cross each needle's middle plane, in the needle's own frame
  crossings(q, reach = 24) {
    const out = []; for (const y of this.yarns) { const p = y.p; for (let i = 0; i < y.n - 1; i++) { const a = p[i * 3] - q.x, b = p[i * 3 + 3] - q.x; if ((a <= 0) === (b <= 0) || Math.abs(a) > 2) continue; const f = a / (a - b), Y = p[i * 3 + 1] + (p[i * 3 + 4] - p[i * 3 + 1]) * f, z = p[i * 3 + 2] + (p[i * 3 + 5] - p[i * 3 + 2]) * f, [v, n] = offBed(q.bed, Y, z), u = v - q.u; if (u > -reach && u < 4 && n > -0.3 && n < 9) out.push({ y, i, a: u, b: n, up: b > a }); } }
    return out;
  }
  // a latch turns only when a yarn pushes it: open ahead of a loop sliding back over it, shut ahead of one coming from
  // behind. Which side of the latch a loop is on is remembered: it changes only where it can, past the latch's end.
  latches(dmax = 0.06) {
    const C = R + 0.33;
    for (const q of this.needles) {
      const was = q.loops || []; let lo = N.SHUT, hi = N.OPEN, fall = 0; q.loops = this.crossings(q);
      for (const c of q.loops) {
        const da = c.a - N.PIV.a, db = c.b - N.PIV.b, r = Math.hypot(da, db), f = Math.atan2(db, da); let best = null, d = 7;
        for (const o of was) if (o.y === c.y && Math.abs(o.i - c.i) < d && (o.up === c.up)) { d = Math.abs(o.i - c.i); best = o; }
        c.side = c.a < N.PIV.a - N.L - 0.15 ? 'stem' : best ? best.side : f < q.th ? 'hook' : 'stem';
        if (r > N.L + 1.3 || c.a > N.RO + 0.2) continue;
        // a loop that crosses at a slant meets the latch's edge before its middle
        for (const [ra, rb] of across(c, q)) { const u = ra - N.PIV.a, v = rb - N.PIV.b, m = Math.asin(Math.min(1, C / Math.hypot(u, v))), g = Math.atan2(v, u); if (c.side === 'hook') lo = Math.max(lo, g + m); else hi = Math.min(hi, g - m); }
        if (c.side === 'hook') { if (da < -0.5) fall ||= 1; } else if (da > -0.8) fall = -1;
      }
      lo = Math.min(lo, N.OPEN); hi = Math.max(hi, N.SHUT); let want = lo > hi ? hi : Math.min(hi, Math.max(lo, q.th));
      // it swings freely: once a loop has carried it past upright it falls the rest of the way
      if (lo <= hi && fall < 0 && q.th < 1.9) want = lo; else if (lo <= hi && fall > 0 && q.th > 1.4) want = hi;
      if (q.free != null && lo <= hi) want = Math.min(hi, Math.max(lo, q.free));      // the script may leave a latch open (a brush does that)
      q.th += Math.max(-dmax, Math.min(dmax, want - q.th));
    }
  }
  // pulls: a list of [yarn, node, weight, x, y, z] the yarn is drawn towards (null: that coordinate is free)
  step(dt = 1) {
    this.t += dt; this.drive(this.t, this); this.latches();
    for (const y of this.yarns) { if (y.eye) { y.pin.set(y.n - 1, y.eye); y.put(y.n - 1, y.eye); y.respace(); if (y.pin.size) for (const k of [...y.pin.keys()]) if (k >= y.n) y.pin.delete(k); y.pin.set(y.n - 1, y.eye); } }
    this.before?.(this.t);
    this.w.needles = this.needles; this.w.strands = this.yarns; this.w.eyelets = this.solids || [];
    const g = this.pulls ? this.pulls(this.t, this) : null, kg = this.kg, h = this.hangs ? this.hangs(this.t, this) : null;
    // hangs: [yarn, first node, last node, mm a sweep]: the take-down's pull, over the edge of the bed and down the gap
    this.w.pull = g || h ? W => { const X = W.X; if (h) for (const [y, a, b, f] of h) { const o = W.off[W.strands.indexOf(y)]; for (let i = a; i <= b; i++) { if (!W.W[o + i]) continue; const A = (o + i) * 3, z = X[A + 2], k = z > -0.6 ? 1 : z < -1.6 ? 0 : z + 1.6; X[A + 1] -= f * (1 - 0.7 * k); X[A + 2] -= f * k; } } if (g) for (const [y, i, wt, x, yy, z] of g) { const o = W.off[W.strands.indexOf(y)] + i; if (!W.W[o]) continue; const A = o * 3, f = Math.min(1, kg * wt); if (x != null) X[A] += (x - X[A]) * f; if (yy != null) X[A + 1] += (yy - X[A + 1]) * f; if (z != null) X[A + 2] += (z - X[A + 2]) * f; } } : null;
    const r = this.w.relax(this.iters); this.worst.yy = Math.max(this.worst.yy, r.yy); this.worst.ys = Math.max(this.worst.ys, r.ys); return r;
  }
  // time for another picture: at every rec-th step, and sooner when a loop or a latch moves fast
  due(c, rec, far = 0.2, turn = 0.07) {      // (a needle too: the yarn on it passes round the latch)
    const l = this.lastSnap; let go = !l || c % rec === 0; if (!go) { go = this.needles.some((q, i) => Math.abs(q.th - l.th[i]) > turn || Math.abs(q.u - l.u[i]) > 0.21); for (const y of this.yarns) { if (go) break; const o = l.y.get(y.id); if (!o || o.lock !== y.lock) { go = true; break; } const m = Math.min(y.lock, y.n - 1) * 3, p = y.p, q = o.p; for (let i = 0; i < m; i += 3) if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > far * 1.4) { go = true; break; } } }
    if (go) this.lastSnap = { th: this.needles.map(q => q.th), u: this.needles.map(q => q.u), y: new Map(this.yarns.map(y => [y.id, { lock: y.lock, p: Float64Array.from(y.p) }])) }; return go;
  }
  snap() { return { t: +this.t.toFixed(4), needles: this.needles.map(q => ({ id: q.id, x: q.x, bed: q.bed, u: q.u, n: 0, th: q.th, leaf: q.leaf })), yarns: this.yarns.map(y => ({ id: y.id, n: y.n, lock: y.lock, marks: y.marks.map(m => ({ ...m })), p: Float64Array.from(y.p.subarray(0, y.n * 3)), given: Uint8Array.from(y.given.subarray(0, y.n)), rest: Float64Array.from(y.rest.subarray(0, Math.max(0, y.n - 1))), eye: y.eye ? [...y.eye] : null, ...([...y.pin].some(([i, q]) => i < y.n - 1 && q.every(v => v != null)) ? { pins: [...y.pin].filter(([i, q]) => i < y.n - 1 && q.every(v => v != null)).map(([i, q]) => [i, [...q]]) } : {}) })) }; }
}
