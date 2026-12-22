// the last step for a scene: all its moments at once. Each moment is held clear of the steel and of itself; each point
// of yarn is drawn towards the mean of where it was a moment before and will be a moment after, so the motion comes out
// smooth and stays clear. Given stretches (plain fabric beside the window) do not move.
import { World, Strand } from './solve.mjs'; import { R, N, offBed } from './rig.mjs'; import { across } from './sim.mjs';
export class Film {
  // frames: [{ t, needles, yarns: [{ id, p, n, lock, rest, given, eye }] }]; loop: the last moment is followed by the first,
  // with yarn ids renamed by next(id) going forward (and back by prev(id))
  constructor(frames, { shared = null, from = 0, to = frames.length, dYY = 0.89, dYS = 0.53, rho = 1.0, kt = 0.5, kT = 0.12, kB = 0.15, slack = 6, loop = null, bed = 'FB', win = null, make = null } = {}) {
    this.f = frames; this.kt = kt; this.loop = loop; this.from = from; this.to = to; // (from, to: the moments solved here; the ones beside them belong to another worker)
    this.w = frames.map((f, i) => { const w = make ? make(f, { bed, dYY, dYS }) : new World({ bed, dYY, dYS }); if (shared) w.shared = shared[i]; w.win = win; w.rho = rho; w.kB = kB; w.kT = kT; w.slack = slack; w.needles = f.needles; w.eyelets = f.solids || []; const own = f.yarns.map(y => { const s = new Strand(y.id, y.p, { lock: y.lock }); s.given = Uint8Array.from(y.given); s.rest = Float64Array.from(y.rest); if (y.eye) s.pin.set(y.n - 1, y.eye); for (const [i, q] of y.pins || []) s.pin.set(i, q); return s; }); if (make) w.set(own[0]); else w.strands = own; w.gather(); w.pairs(0.3); w.steelList(0.3); return w; });
    this.at = frames.map(f => new Map(f.yarns.map((y, i) => [y.id, i]))); this.maps(); this.T = this.w.map(w => new Float64Array(w.N * 3)); this.C = this.w.map(w => new Uint8Array(w.N)); this.ease = new Float64Array(frames.length).fill(1);
  }
  // where each point of a yarn was in the moment before, and will be in the one after: [node, share of the way to the next]
  maps() {
    const link = (i, j, ren) => this.f[i].yarns.map((y, s) => { if (this.w[i].strands[s].fixed) return null; const o = this.at[j].get(ren ? ren(y.id) : y.id); if (o == null) return null; const z = this.f[j].yarns[o], a = this.w[i].strands[s], b = this.w[j].strands[o], L = Math.min(y.lock, z.lock), N = new Int32Array(a.n), F = new Float64Array(a.n);
      // the stretch still being fed in one of the two: when the other has just finished it, only that loop corresponds
      const done = q => q.lock >= q.n - 1 && L < q.lock, end = q => done(q) ? (q.marks.find(m => m.a === L) || { b: q.n - 1 }).b : q.n - 1, ea = done(y) || done(z) ? end(y) : y.n - 1, eb = done(y) || done(z) ? end(z) : z.n - 1, la = a.len(L, ea), lb = b.len(L, eb); let k = L, acc = 0, sg = L < b.n - 1 ? b.seg(L) : 0, sa = 0;
      for (let q = 0; q < a.n; q++) { if (q <= L) { N[q] = q; continue; } if (q > ea) { N[q] = -1; continue; } sa += a.seg(q - 1); const t = la > 0 ? sa / la * lb : 0; while (k < b.n - 2 && acc + sg < t) { acc += sg; k++; sg = b.seg(k); } N[q] = k; F[q] = Math.min(1, Math.max(0, (t - acc) / (sg || 1))); }
      return { j, o, N, F }; });
    const n = this.f.length; this.B = this.f.map((_, i) => i ? link(i, i - 1) : this.loop ? link(0, n - 1, this.loop.prev) : []); this.A = this.f.map((_, i) => i < n - 1 ? link(i, i + 1) : this.loop ? link(n - 1, 0, this.loop.next) : []); if (this.loop) { this.B[0].dy = this.loop.dy || 0; this.A[n - 1].dy = -(this.loop.dy || 0); }
  }
  mine(i) { return i >= this.from && i < this.to; }
  time() {     // (moments need not be evenly spaced: the nearer neighbour counts for more)
    const { w, T, C, f } = this, n = f.length, gap = f.map((q, i) => i < n - 1 ? f[i + 1].t - q.t : this.loop ? this.loop.gap || f[1].t - f[0].t : 1); T.forEach((t, i) => { if (this.mine(i)) { t.fill(0); C[i].fill(0); } });
    [this.B, this.A].forEach((side, sd) => side.forEach((M, i) => { if (!this.mine(i)) return; const b = gap[(i + n - 1) % n], a = gap[i], wt = 2 * (sd ? b : a) / (a + b); M.forEach((m, s) => { if (!m) return; const v = w[m.j], X = v.X, o = w[i].off[s], q = v.off[m.o], n = m.N.length, last = v.strands[m.o].n - 1; for (let k = 0; k < n; k++) { if (m.N[k] < 0) continue; const a = (q + m.N[k]) * 3, b = (q + Math.min(last, m.N[k] + 1)) * 3, f = m.F[k]; for (let c = 0; c < 3; c++) T[i][(o + k) * 3 + c] += wt * (X[a + c] + (X[b + c] - X[a + c]) * f + (c === 1 ? M.dy || 0 : 0)); C[i][o + k]++; } }); }));
    this.sync?.();
    w.forEach((v, i) => { if (!this.mine(i)) return; for (let k = 0; k < v.N; k++) if (C[i][k] === 2 && v.W[k]) for (let c = 0; c < 3; c++) v.X[k * 3 + c] += (T[i][k * 3 + c] / 2 - v.X[k * 3 + c]) * this.kt * this.ease[i]; });
  }
  jerk() { const { w, T, C } = this, kt = this.kt; this.kt = 0; this.time(); this.kt = kt; let m = 0, at = null; w.forEach((v, i) => { for (let k = 0; k < v.N; k++) if (C[i][k] === 2 && v.W[k]) { const d = Math.hypot(T[i][k * 3] - 2 * v.X[k * 3], T[i][k * 3 + 1] - 2 * v.X[k * 3 + 1], T[i][k * 3 + 2] - 2 * v.X[k * 3 + 2]); if (d > m) { m = d; at = [i, k]; } } }); return [m, at && this.f[at[0]].t]; }
  sweep(inner = 2, fresh = false) {
    this.time(); let yy = 0, ys = 0;
    for (let q = this.from; q < this.to; q++) { const w = this.w[q]; if (fresh) { w.scatter(); for (const s of w.strands) if (!s.fixed) s.even(); w.gather(); w.pairs(0.3); w.steelList(0.3); } if (this.pull) this.pull(w); for (let i = 0; i < inner; i++) { w.smooth(); w.bends(); w.lengths(); w.pins(); w.yarnYarn(); w.yarnSteel(); w.yarnYarn(); w.pins(); } const a = w.yarnYarn(), b = w.yarnSteel(); yy = Math.max(yy, a); ys = Math.max(ys, b);
      // where it still touches, clearing it comes before a smooth motion
      this.ease[q] = Math.max(a, b) > 0.05 ? Math.max(0.06, this.ease[q] * 0.85) : Math.min(1, this.ease[q] * 1.03); }
    return [yy, ys];
  }
  // the latches again, to suit the yarn as it lies now: each lies against the loop that carries it. own(needle): is it
  // solved here (the others are the plain clip's)
  relatch(own = this.own) {
    if (!own) return; const C = R + 0.3, f = this.f, B = f.map((q, i) => { this.w[i].scatter(); return q.needles.map(n => {
      if (!own(n)) return null; let lo = N.SHUT, hi = N.OPEN; for (const s of this.w[i].strands) { const p = s.p; for (let k = 0; k < s.n - 1; k++) { const a = p[k * 3] - n.x, b = p[k * 3 + 3] - n.x; if ((a <= 0) === (b <= 0) || Math.abs(a) > 2) continue; const t = a / (a - b), Y = p[k * 3 + 1] + (p[k * 3 + 4] - p[k * 3 + 1]) * t, z = p[k * 3 + 2] + (p[k * 3 + 5] - p[k * 3 + 2]) * t, [v, w] = offBed(n.bed, Y, z), da = v - n.u - N.PIV.a, db = w - N.PIV.b, r = Math.hypot(da, db); if (r > N.L + 0.75 || db < -0.3 || da + N.PIV.a > N.RO + 0.2) continue; const hook = Math.atan2(db, da) < n.th; for (const [ra, rb] of across({ y: s, i: k, a: da + N.PIV.a, b: db + N.PIV.b }, n)) { const u = ra - N.PIV.a, v = rb - N.PIV.b, g = Math.atan2(v, u), m = Math.asin(Math.min(1, C / Math.hypot(u, v))); if (hook) lo = Math.max(lo, g + m); else hi = Math.min(hi, g - m); } } } return [Math.min(lo, N.OPEN), Math.max(hi, N.SHUT)]; }); });
    const put = () => f.forEach((q, i) => q.needles.forEach((n, k) => { const b = B[i][k]; if (b) n.th = b[0] > b[1] ? (b[0] + b[1]) / 2 : Math.min(b[1], Math.max(b[0], n.th)); })); put();
    for (let r = 0; r < 2; r++) { const old = f.map(q => q.needles.map(n => n.th)); f.forEach((q, i) => { if (i && i < f.length - 1) q.needles.forEach((n, k) => { if (B[i][k]) n.th += 0.3 * ((old[i - 1][k] + old[i + 1][k]) / 2 - n.th); }); }); put(); }
  }
  // the end: contacts first, moment by moment, until each is clear
  settle(n = 60, tol = 0.004, rounds = 6) {
    let yy = 0, ys = 0; const bad = [];
    this.w.forEach((w, k) => { if (!this.mine(k)) return; let a = 1, b = 1; for (let r = 0; r < rounds && (a > tol || b > tol); r++) { w.scatter(); for (const s of w.strands) if (!s.fixed) s.even(); w.gather(); w.pairs(0.25); w.steelList(0.25); a = b = 1; for (let i = 0; i < n && (a > tol || b > tol); i++) { if (i % 4 === 3) { w.smooth(); w.bends(); w.lengths(); } a = w.yarnYarn(); b = w.yarnSteel(); w.pins(); } } if (a > 0.03 || b > 0.03) bad.push(this.f[k].t); yy = Math.max(yy, a); ys = Math.max(ys, b); w.scatter(); });
    this.bad = bad; return [yy, ys];
  }
  run(n = 120, log = null) { const T0 = Date.now(); for (let i = 0; i < n; i++) { const [a, b] = this.sweep(2, i % 4 === 3); this.sync?.(); if (i % 20 === 19) this.w.forEach((w) => { w.scatter(); }), this.maps(); if (i % 8 === 7) this.relatch(); if (log && i % 40 === 39) log(i + 1, 'touch', a.toFixed(3), b.toFixed(3), ...(this.sync ? [] : ['jerk', this.jerk().map(v => +(v || 0).toFixed(2)).join(' at ')]), ((Date.now() - T0) / 1000).toFixed(0) + 's'); } this.relatch(); this.settle(); this.relatch(); const s = this.settle(); if (log) log('settled', s.map(v => v.toFixed(4)).join(' '), 'still touching at', this.bad.join(' ') || 'none', ...(this.sync ? [] : ['jerk', this.jerk().map(v => +(v || 0).toFixed(2)).join(' at ')])); return this; }
  // the moments as solved: every yarn's points
  out() { return this.f.map((f, i) => ({ ...f, yarns: f.yarns.map((y, s) => ({ ...y, p: Float64Array.from(this.w[i].strands[s].p) })) })); }
}
