// quasi-static yarn: nodes on polylines, unstretchable once locked, taut while being fed, pushed out
// of the steel and out of each other. Everything in mm.
import { P, R, S45, N, BEDS } from './rig.mjs';
import { sdNeedle, sdBed, sdHook, sdStem, sdLatch, sdRivet } from './shapes.mjs';
export const H0 = 0.45;                         // node spacing
export class Strand {
  constructor(id, pts, opt = {}) {
    this.id = id; this.p = Float64Array.from(pts); this.n = pts.length / 3;
    this.lock = opt.lock ?? this.n - 1;         // segments before this node are material (fixed length)
    this.fixed = !!opt.fixed;                   // the whole strand is given
    this.pin = opt.pin || new Map();            // node -> [x|null, y|null, z|null]
    this.rest = null; this.setRest();
  }
  setRest() { const r = new Float64Array(Math.max(0, this.n - 1)); for (let i = 0; i < this.n - 1; i++) r[i] = this.seg(i); this.rest = r; }
  seg(i) { const p = this.p, a = i * 3; return Math.hypot(p[a + 3] - p[a], p[a + 4] - p[a + 1], p[a + 5] - p[a + 2]); }
  len(a = 0, b = this.n - 1) { let s = 0; for (let i = a; i < b; i++) s += this.seg(i); return s; }
  // the fed part is re-spaced evenly along itself; the material part never
  respace(h = H0) {
    const a = this.lock, n = this.n; if (a >= n - 1) return;
    let lo = 1e9, hi = 0, L = 0; for (let i = a; i < n - 1; i++) { const s = this.seg(i); lo = Math.min(lo, s); hi = Math.max(hi, s); L += s; }
    const m = Math.max(1, Math.round(L / h)); if (m === n - 1 - a && lo > 0.8 * h && hi < 1.2 * h) return;
    const q = new Float64Array((a + m + 1) * 3); q.set(this.p.subarray(0, (a + 1) * 3));
    let i = a, s = this.seg(a), acc = 0;
    for (let k = 1; k <= m; k++) {
      const t = L * k / m; while (i < n - 2 && acc + s < t - 1e-9) { acc += s; i++; s = this.seg(i); }
      const f = k === m ? 1 : Math.min(1, Math.max(0, (t - acc) / (s || 1))), j = k === m ? n - 2 : i;
      for (let c = 0; c < 3; c++) q[(a + k) * 3 + c] = this.p[j * 3 + c] + (this.p[j * 3 + 3 + c] - this.p[j * 3 + c]) * f;
    }
    // a pin on the last node follows it
    const last = this.pin.get(n - 1); if (last) { this.pin.delete(n - 1); this.pin.set(a + m, last); }
    this.p = q; this.n = a + m + 1;
    const r = new Float64Array(this.n - 1); r.set(this.rest.subarray(0, a)); for (let k = a; k < this.n - 1; k++) r[k] = -1; this.rest = r;
  }
}
// the fed stretch's points spread evenly along it again, as many as before (they drift together where it is pushed)
Strand.prototype.even = function () {
  const a = this.lock, n = this.n; if (a >= n - 2) return; const p = this.p, q = Float64Array.from(p.subarray(a * 3, n * 3)), m = n - 1 - a, l = [0]; for (let i = 0; i < m; i++) l.push(l[i] + Math.hypot(q[i * 3 + 3] - q[i * 3], q[i * 3 + 4] - q[i * 3 + 1], q[i * 3 + 5] - q[i * 3 + 2]));
  let j = 0; for (let k = 1; k < m; k++) { const t = l[m] * k / m; while (l[j + 1] < t) j++; const f = (t - l[j]) / (l[j + 1] - l[j] || 1); for (let c = 0; c < 3; c++) p[(a + k) * 3 + c] = q[j * 3 + c] + (q[j * 3 + 3 + c] - q[j * 3 + c]) * f; }
};
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
export class World {
  constructor({ dYY = 0.88, dYS = 0.52, bed = 'F' } = {}) { this.dYY = dYY; this.dYS = dYS; this.bed = bed; this.beds = bed === 'none' ? [] : [...bed].map(k => BEDS[k]); this.strands = []; this.needles = []; this.eyelets = []; this.rho = +(process.env.RHO || 1.05); this.more = 60; this.tol = 0.012; this.extra = 0; this.kB = 0.35; this.kT = 0.5; this.vmax = 0.14; }
  gather() {
    let n = 0; for (const s of this.strands) n += s.n;
    this.N = n; const X = this.X = this.shared || new Float64Array(n * 3), W = this.W = new Float64Array(n); this.X0 = null;
    const SA = [], SS = []; let o = 0; this.off = [];
    this.strands.forEach((s, k) => {
      X.set(s.p.subarray(0, s.n * 3), o * 3); this.off.push(o);
      for (let i = 0; i < s.n; i++) { W[o + i] = s.fixed || s.given?.[i] ? 0 : 1; if (i < s.n - 1) { SA.push(o + i); SS.push(k); } }
      for (const [i, q] of s.pin) if (q[0] != null && q[1] != null && q[2] != null) W[o + i] = 0;
      o += s.n;
    });
    this.SA = Int32Array.from(SA); this.SS = Int32Array.from(SS); this.X0 = Float64Array.from(X);
  }
  scatter() { this.strands.forEach((s, k) => { if (!s.fixed) s.p.set(this.X.subarray(this.off[k] * 3, (this.off[k] + s.n) * 3)); }); }
  // which segments are near enough to touch during this step
  pairs(margin = 0.32) {
    const { X, SA, SS, W } = this, m = SA.length, cut = this.dYY + margin, g = cut + H0 * 1.25;
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; const M = new Float64Array(m * 3);
    for (let i = 0; i < m; i++) { const a = SA[i] * 3; for (let c = 0; c < 3; c++) M[i * 3 + c] = (X[a + c] + X[a + 3 + c]) / 2; x0 = Math.min(x0, M[i * 3]); x1 = Math.max(x1, M[i * 3]); y0 = Math.min(y0, M[i * 3 + 1]); y1 = Math.max(y1, M[i * 3 + 1]); z0 = Math.min(z0, M[i * 3 + 2]); z1 = Math.max(z1, M[i * 3 + 2]); }
    const nx = Math.floor((x1 - x0) / g) + 1, ny = Math.floor((y1 - y0) / g) + 1, nz = Math.floor((z1 - z0) / g) + 1;
    const head = new Int32Array(nx * ny * nz).fill(-1), next = new Int32Array(m), out = [];
    const self = Math.ceil(3.6 * R * 1.25 / H0) + 1, g2 = g * g;
    for (let i = 0; i < m; i++) {
      const cx = Math.floor((M[i * 3] - x0) / g), cy = Math.floor((M[i * 3 + 1] - y0) / g), cz = Math.floor((M[i * 3 + 2] - z0) / g);
      const wi = W[SA[i]] + W[SA[i] + 1];
      for (let a = Math.max(0, cx - 1); a <= Math.min(nx - 1, cx + 1); a++) for (let b = Math.max(0, cy - 1); b <= Math.min(ny - 1, cy + 1); b++) for (let c = Math.max(0, cz - 1); c <= Math.min(nz - 1, cz + 1); c++)
        for (let j = head[(a * ny + b) * nz + c]; j >= 0; j = next[j]) {
          if (wi + W[SA[j]] + W[SA[j] + 1] === 0) continue;
          if (SS[i] === SS[j] && Math.abs(i - j) < self) continue;
          const dx = M[i * 3] - M[j * 3], dy = M[i * 3 + 1] - M[j * 3 + 1], dz = M[i * 3 + 2] - M[j * 3 + 2];
          if (dx * dx + dy * dy + dz * dz < g2) out.push(i, j);
        }
      const q = (cx * ny + cy) * nz + cz; next[i] = head[q]; head[q] = i;
    }
    this.PR = Int32Array.from(out);
  }
  yarnYarn(om = 1) {
    const { X, SA, W, PR, dYY, win } = this; let worst = 0;
    for (let k = 0; k < PR.length; k += 2) {
      const a = SA[PR[k]], b = SA[PR[k + 1]], A = a * 3, B = b * 3;
      const ux = X[A + 3] - X[A], uy = X[A + 4] - X[A + 1], uz = X[A + 5] - X[A + 2], vx = X[B + 3] - X[B], vy = X[B + 4] - X[B + 1], vz = X[B + 5] - X[B + 2];
      const wx = X[A] - X[B], wy = X[A + 1] - X[B + 1], wz = X[A + 2] - X[B + 2];
      const aa = ux * ux + uy * uy + uz * uz, ee = vx * vx + vy * vy + vz * vz, f = vx * wx + vy * wy + vz * wz, c = ux * wx + uy * wy + uz * wz, bb = ux * vx + uy * vy + uz * vz, den = aa * ee - bb * bb;
      let s = den > 1e-9 ? clamp01((bb * f - c * ee) / den) : 0.5, t = (bb * s + f) / ee;
      if (t < 0) { t = 0; s = clamp01(-c / aa); } else if (t > 1) { t = 1; s = clamp01((bb - c) / aa); }
      let nx = wx + ux * s - vx * t, ny = wy + uy * s - vy * t, nz = wz + uz * s - vz * t; const d2 = nx * nx + ny * ny + nz * nz;
      if (d2 >= dYY * dYY) continue;
      const d = Math.sqrt(d2) || 1e-6, pen = dYY - d; if (pen > worst && (!win || (X[A] > win[0] && X[A] < win[1]))) worst = pen;
      const w0 = W[a] * (1 - s), w1 = W[a + 1] * s, w2 = W[b] * (1 - t), w3 = W[b + 1] * t, den2 = w0 * (1 - s) + w1 * s + w2 * (1 - t) + w3 * t; if (den2 < 1e-9) continue;
      const l = om * pen / Math.max(den2, 0.3) / d;       // (bounded: next to a given point a free one would otherwise be thrown)
       nx *= l; ny *= l; nz *= l;
      X[A] += nx * w0; X[A + 1] += ny * w0; X[A + 2] += nz * w0; X[A + 3] += nx * w1; X[A + 4] += ny * w1; X[A + 5] += nz * w1;
      X[B] -= nx * w2; X[B + 1] -= ny * w2; X[B + 2] -= nz * w2; X[B + 3] -= nx * w3; X[B + 4] -= ny * w3; X[B + 5] -= nz * w3;
    }
    return worst;
  }
  // the distance from a scene point to the steel near it
  steel(x, y, z) {
    let d = 9; const lim = 1.6;
    for (const b of this.beds) d = Math.min(d, sdBed(b, y, z));
    for (const q of this.near(x)) {
      const dx = x - q.x, far = q.leaf ? 3.4 : lim; if (dx > far || dx < -far) continue;
      const B = BEDS[q.bed], Y = y - B.y, Z = z - B.z, a = Y * B.u[0] + Z * B.u[1] - q.u, b = Y * B.n[0] + Z * B.n[1] - (q.n || 0);
      if (a > 3 || b > 4.6 + (q.th != null ? 3.4 : 0) || b < -4) continue;
      const e = sdNeedle(dx, a, b, q.th, q.leaf, B.side); if (e < d) d = e;
    }
    for (const q of this.eyelets) { const e = q(x, y, z); if (e < d) d = e; }
    return d;
  }
  near(x) { const r = []; for (const q of this.needles) if (Math.abs(x - q.x) < (q.leaf ? 3.5 : 1.7)) r.push(q); return r; }
  // samples (nodes and mid-segments) close enough to the steel to matter in this step
  steelList(reach = 0.35) {
    const { X, SA, W, dYS } = this, out = [];
    for (let i = 0; i < SA.length; i++) {
      const a = SA[i], A = a * 3; if (W[a] + W[a + 1] === 0) continue;
      if (this.steel(X[A], X[A + 1], X[A + 2]) < dYS + reach) out.push(a, 0);
      if (this.steel((X[A] + X[A + 3]) / 2, (X[A + 1] + X[A + 4]) / 2, (X[A + 2] + X[A + 5]) / 2) < dYS + reach) out.push(a, 1);
    }
    this.SL = Int32Array.from(out);
  }
  yarnSteel() {
    const { X, W, SL, dYS, win } = this, e = 1e-3; let worst = 0;      // (win: only touches between these two places count)
    for (let k = 0; k < SL.length; k += 2) {
      const a = SL[k], A = a * 3, mid = SL[k + 1];
      const x = mid ? (X[A] + X[A + 3]) / 2 : X[A], y = mid ? (X[A + 1] + X[A + 4]) / 2 : X[A + 1], z = mid ? (X[A + 2] + X[A + 5]) / 2 : X[A + 2];
      const d = this.steel(x, y, z); if (d >= dYS) continue;
      const pen = dYS - d; if (pen > worst && (!win || (x > win[0] && x < win[1]))) worst = pen;
      let gx = this.steel(x + e, y, z) - this.steel(x - e, y, z), gy = this.steel(x, y + e, z) - this.steel(x, y - e, z), gz = this.steel(x, y, z + e) - this.steel(x, y, z - e);
      const g = Math.hypot(gx, gy, gz); if (g < 1e-7) continue; const l = pen / g; gx *= l; gy *= l; gz *= l;
      if (!mid) { if (W[a]) { X[A] += gx; X[A + 1] += gy; X[A + 2] += gz; } }
      else { const w = W[a] + W[a + 1]; if (!w) continue; const f = 2 / w; if (W[a]) { X[A] += gx * f; X[A + 1] += gy * f; X[A + 2] += gz * f; } if (W[a + 1]) { X[A + 3] += gx * f; X[A + 4] += gy * f; X[A + 5] += gz * f; } }
    }
    return worst;
  }
  // the yarn's stiffness: a point is drawn towards the middle of its neighbours, near ones and (kL) some further off, so
  // slack turns into one even curve instead of ripples. Fed yarn is only pulled taut.
  smooth() {
    const { X, W, kL = 0 } = this;
    this.strands.forEach((s, k) => {
      if (s.fixed) return; const o = this.off[k];
      for (let i = 1; i < s.n - 1; i++) {
        const j = o + i, A = j * 3, fed = i >= s.lock, w = W[j], wl = W[j - 1], wr = W[j + 1]; if (!w && !wl && !wr) continue;
        for (let c = 0; c < 3; c++) {
          const d = (X[A - 3 + c] + X[A + 3 + c]) / 2 - X[A + c];
          if (fed) { if (w) X[A + c] += this.kT * d; }
          else { if (w) X[A + c] += this.kB * 0.5 * d; if (wl) X[A - 3 + c] -= this.kB * 0.25 * d; if (wr) X[A + 3 + c] -= this.kB * 0.25 * d; }
        }
      }
      if (kL) for (const g of [3, 6]) for (let i = g; i < Math.min(s.n, s.lock + 1) - g; i++) {
        const j = o + i, A = j * 3, L = A - g * 3, U = A + g * 3, w = W[j], wl = W[j - g], wr = W[j + g]; if (!w && !wl && !wr) continue;
        for (let c = 0; c < 3; c++) { const d = kL * ((X[L + c] + X[U + c]) / 2 - X[A + c]) / g; if (w) X[A + c] += 0.5 * d; if (wl) X[L + c] -= 0.25 * d; if (wr) X[U + c] -= 0.25 * d; }
      }
    });
  }
  // no bend tighter than rho: the points either side of a node are kept far enough apart
  bends(rho = this.rho) {
    const { X, W } = this;
    this.strands.forEach((s, k) => { if (s.fixed) return; const o = this.off[k]; for (let i = 1; i < s.n - 1; i++) { const A = (o + i) * 3; let l1 = 0, l2 = 0, dx = X[A + 3] - X[A - 3], dy = X[A + 4] - X[A - 2], dz = X[A + 5] - X[A - 1]; for (let c = 0; c < 3; c++) { l1 += (X[A + c] - X[A - 3 + c]) ** 2; l2 += (X[A + 3 + c] - X[A + c]) ** 2; } l1 = Math.sqrt(l1); l2 = Math.sqrt(l2); const th = Math.min(2.6, (l1 + l2) / 2 / rho), want = Math.sqrt(Math.max(0, l1 * l1 + l2 * l2 + 2 * l1 * l2 * Math.cos(th))), d = Math.hypot(dx, dy, dz); if (d >= want || d < 1e-6) continue; const wa = W[o + i - 1], wb = W[o + i + 1], w = W[o + i], q = (want - d) / d, sum = wa + wb; if (sum) { dx *= q / sum * 0.6; dy *= q / sum * 0.6; dz *= q / sum * 0.6; X[A - 3] -= dx * wa; X[A - 2] -= dy * wa; X[A - 1] -= dz * wa; X[A + 3] += dx * wb; X[A + 4] += dy * wb; X[A + 5] += dz * wb; } if (w) for (let c = 0; c < 3; c++) X[A + c] += 0.3 * ((X[A - 3 + c] * l2 + X[A + 3 + c] * l1) / (l1 + l2) - X[A + c]) * Math.min(1, q * 4); } });
  }
  // the locked part's length: one solve along the chain. Yarn cannot stretch; a little slack (this.slack) may simply go,
  // rather than stand up as ripples. Yarn still being fed (from s.lock to s.tight) is only kept from running out too far
  lengths() {
    const { X, W } = this;
    this.strands.forEach((s, k) => {
      if (s.fixed) return; const o = this.off[k], m = Math.min(Math.max(s.lock, s.tight || 0), s.n - 1); if (m < 1) return;
      const D = new Float64Array(m * 3), C = new Float64Array(m), a = new Float64Array(m), b = new Float64Array(m), l = new Float64Array(m);
      for (let i = 0; i < m; i++) { const A = (o + i) * 3, dx = X[A + 3] - X[A], dy = X[A + 4] - X[A + 1], dz = X[A + 5] - X[A + 2], L = Math.hypot(dx, dy, dz) || 1e-9; D[i * 3] = dx / L; D[i * 3 + 1] = dy / L; D[i * 3 + 2] = dz / L; C[i] = L - s.rest[i]; }
      for (let i = 0; i < m; i++) { a[i] = W[o + i] + W[o + i + 1] + 1e-4 + (C[i] < 0 ? i >= s.lock ? 1e4 : this.slack || 0 : 0); b[i] = i < m - 1 ? -W[o + i + 1] * (D[i * 3] * D[i * 3 + 3] + D[i * 3 + 1] * D[i * 3 + 4] + D[i * 3 + 2] * D[i * 3 + 5]) : 0; }
      for (let i = 1; i < m; i++) { const f = b[i - 1] / a[i - 1]; a[i] -= f * b[i - 1]; C[i] -= f * C[i - 1]; }
      l[m - 1] = C[m - 1] / a[m - 1]; for (let i = m - 2; i >= 0; i--) l[i] = (C[i] - b[i] * l[i + 1]) / a[i];
      for (let i = 0; i < m; i++) { const A = (o + i) * 3, q = l[i], wa = W[o + i] * q, wb = W[o + i + 1] * q; for (let c = 0; c < 3; c++) { X[A + c] += D[i * 3 + c] * wa; X[A + 3 + c] -= D[i * 3 + c] * wb; } }
    });
  }
  pins() { const { X } = this; this.strands.forEach((s, k) => { const o = this.off[k]; for (const [i, q] of s.pin) { const A = (o + i) * 3; for (let c = 0; c < 3; c++) if (q[c] != null) X[A + c] = q[c]; } }); }
  cap() { // no node moves further than vmax in a step
    const { X, X0, W, vmax } = this; for (let i = 0; i < this.N; i++) { if (!W[i]) continue; const A = i * 3, dx = X[A] - X0[A], dy = X[A + 1] - X0[A + 1], dz = X[A + 2] - X0[A + 2], d = Math.hypot(dx, dy, dz); if (d > vmax) { const f = vmax / d; X[A] = X0[A] + dx * f; X[A + 1] = X0[A + 1] + dy * f; X[A + 2] = X0[A + 2] + dz * f; } }
  }
  relax(iters = 24, tail = 6) {
    this.gather(); this.pins(); this.pairs(); this.steelList();
    if (this.force) this.force(this);
    for (let i = 0; i < iters; i++) { this.smooth(); this.bends(); this.lengths(); this.pins(); this.yarnYarn(); this.yarnSteel(); if (this.pull) this.pull(this); }
    this.cap();
    let yy = 0, ys = 0; for (let i = 0; i < tail; i++) { yy = this.yarnYarn(); ys = this.yarnSteel(); if (i < tail - 2) this.lengths(); this.pins(); }
    // still touching somewhere: go on, contacts first, until it is clear
    for (let i = 0; i < this.more && (yy > this.tol || ys > this.tol); i++) { if (i % 3 === 2) { this.smooth(); this.bends(); this.lengths(); } yy = this.yarnYarn(); ys = this.yarnSteel(); this.pins(); this.extra++; }
    this.scatter(); return { yy, ys };
  }
}
// where it still touches: the worst yarn-steel and yarn-yarn spots, for looking into
World.prototype.spots = function () {
  this.gather(); this.pairs(); this.steelList(); const { X, SA, SS, PR, SL, dYS, dYY } = this, out = [];
  for (let k = 0; k < SL.length; k += 2) { const A = SL[k] * 3, m = SL[k + 1], p = [0, 1, 2].map(c => m ? (X[A + c] + X[A + 3 + c]) / 2 : X[A + c]), d = this.steel(...p); if (d < dYS - 0.015) { let q = 'bed'; for (const nd of this.near(p[0])) { const B = BEDS[nd.bed], Y = p[1] - B.y, Z = p[2] - B.z, a = Y * B.u[0] + Z * B.u[1] - nd.u, b = Y * B.n[0] + Z * B.n[1], dx = p[0] - nd.x; for (const [n, f] of [['stem', () => sdStem(dx, a, b)], ['hook', () => sdHook(dx, a, b)], ['latch', () => sdLatch(dx, a, b, nd.th)], ['rivet', () => sdRivet(dx, a, b)]]) if (Math.abs(f() - d) < 1e-6) q = `${n} a ${a.toFixed(1)} b ${b.toFixed(1)} dx ${dx.toFixed(1)} u ${nd.u.toFixed(1)}`; } let s = 0; while (s < this.off.length - 1 && this.off[s + 1] <= SL[k]) s++; out.push(['steel', +(dYS - d).toFixed(3), this.strands[s].id, q]); } }
  return out.sort((a, b) => b[1] - a[1]).slice(0, 4);
};
