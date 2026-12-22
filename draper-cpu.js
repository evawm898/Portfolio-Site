/* draper-cpu.js — the cloth solver in plain JavaScript. The fallback where there is no WebGPU, and the reference the GPU
   version is checked against. Pure: runs in Node, a worker and the page.

   METHOD. Each substep looks for the positions that minimise  ½|x − (p + h v)|² M / h² + energy(x),  the same step
   position-based dynamics (XPBD) takes. XPBD walks that problem one constraint at a time and drops every constraint's
   force between substeps, so its cloth is stretchier than its stiffness says, by an amount set by the time step and the
   mesh: a strip that should stretch 1.1 % under its card load stretched 90 % (tools/draper/SIM-PLAN.md has the table).
   Here the step is solved across the whole cloth at once by a few conjugate-gradient iterations, starting from the
   material's real forces at p. At rest those forces balance, there is nothing to solve, and the shape is the material's
   true equilibrium whatever the substep count or the number of iterations. Calibration rests on that.

   ONE SUBSTEP (h seconds), unknown δ = x − p
     (M (1 + c h) / h² + K) δ = M v / h + f(p)      c: air drag, K: stiffness at p, kept positive definite
     start from δ = h v, a few iterations, block-diagonal preconditioner; then x = p + δ, v = δ / h
   CONTACT is part of the same system: a stiff spring out of the body, and a tangential spring to the point where the
   cloth last gripped, which slides once it pulls harder than friction × pressure (Coulomb). */

export const CONTACT = { k: 2e4 };          // N/m per mesh point, normal and tangential: under 0.1 mm of give at any load here

export class CpuCloth {
  constructor(cloth, { gravity = [0, -9.81, 0], damping = 1, collider = null, iterations = 10 } = {}) {
    this.c = cloth; this.kind = 'cpu'; this.gravity = gravity; this.damping = damping; this.collider = collider; this.iterations = iterations;
    const { n, nt } = cloth, vec = () => new Float64Array(3 * n);
    this.x = cloth.x0.slice(); this.v = vec(); this.f = vec();      // f: outside loads, N
    this.move = null;                                              // displacement per second of held points, or null
    this.b = vec(); this.dx = vec(); this.r = vec(); this.z = vec(); this.q = vec(); this.Aq = vec();
    this.md = new Float64Array(n); this.pre = new Float64Array(6 * n);
    this.fr = new Float64Array(13 * nt);                            // per triangle: thread directions and stiffnesses at p
    this.touch = new Uint8Array(n); this.nrm = vec(); this.kt = new Float64Array(n); this.grip = vec(); this.gripped = new Uint8Array(n);
    this.time = 0; this.creep = 0;                                  // creep: seconds for a stretch to set; 0 = recovery not modelled
    this.lastResidual = 0; this.used = 0;
  }

  reset(x = this.c.x0) { this.x.set(x); this.v.fill(0); this.gripped.fill(0); this.c.tSet.fill(0); this.time = 0; }

  step(dt, substeps) { const h = dt / substeps; for (let s = 0; s < substeps; s++) this.substep(h); this.time += dt; if (this.creep) this.set(dt); }

  substep(h) {
    const { n, w, mass } = this.c, { x, v, b, dx, md, gravity: g, f } = this, ih = 1 / h, drag = 1 + this.damping * h;
    for (let i = 0; i < n; i++) {
      const a = 3 * i, m = mass[i]; md[i] = m * drag * ih * ih;
      for (let k = 0; k < 3; k++) b[a + k] = m * (v[a + k] * ih + g[k]) + f[a + k];
      if (w[i] === 0) for (let k = 0; k < 3; k++) dx[a + k] = this.move ? this.move[a + k] * h : 0; else for (let k = 0; k < 3; k++) dx[a + k] = h * v[a + k];
    }
    if (this.collider) this.contacts(h);
    this.linear(); this.triangles(); this.invert();
    this.solve();
    for (let a = 0; a < 3 * n; a++) { v[a] = dx[a] * ih; x[a] += dx[a]; }
  }

  /* contact and friction at p: adds to b, and records normal, tangential stiffness and grip point */
  contacts(h) {
    const { n, w, mu } = this.c, { x, v, b, touch, nrm, kt, grip, gripped, collider } = this, out = [0, 0, 0, 0], K = CONTACT.k;
    for (let i = 0; i < n; i++) {
      const a = 3 * i; touch[i] = 0; if (w[i] === 0) continue;
      if (!collider.distance(x[a], x[a + 1], x[a + 2], out)) { gripped[i] = 0; continue; }
      const d = out[0], nx = out[1], ny = out[2], nz = out[3], vn = h * (v[a] * nx + v[a + 1] * ny + v[a + 2] * nz);
      if (d + Math.min(0, vn) >= 0) { gripped[i] = 0; continue; }
      touch[i] = 1; nrm[a] = nx; nrm[a + 1] = ny; nrm[a + 2] = nz;
      b[a] -= K * d * nx; b[a + 1] -= K * d * ny; b[a + 2] -= K * d * nz;
      const N = d < 0 ? -K * d : 0; kt[i] = 0;
      if (!gripped[i]) { if (N > 0) { gripped[i] = 1; grip[a] = x[a]; grip[a + 1] = x[a + 1]; grip[a + 2] = x[a + 2]; kt[i] = K; } continue; }
      let tx = x[a] - grip[a], ty = x[a + 1] - grip[a + 1], tz = x[a + 2] - grip[a + 2];
      const tn = tx * nx + ty * ny + tz * nz; tx -= tn * nx; ty -= tn * ny; tz -= tn * nz;
      const t = Math.sqrt(tx * tx + ty * ty + tz * tz), hold = (mu[i] * N) / K;
      if (t <= hold) kt[i] = K;                                   // gripping: a spring back to the grip point
      else { const s = hold / t; tx *= s; ty *= s; tz *= s; grip[a] = x[a] - tx; grip[a + 1] = x[a + 1] - ty; grip[a + 2] = x[a + 2] - tz; }   // sliding: a constant drag
      b[a] -= K * tx; b[a + 1] -= K * ty; b[a + 2] -= K * tz;
    }
  }

  /* bending and seams: one constant matrix, rows that sum to zero, so only differences enter. b −= Q x */
  linear() {
    const { n, qp, qj, qv, qd } = this.c, { x, b } = this;
    this.diag = qd;
    for (let i = 0; i < n; i++) {
      const a = 3 * i, xi = x[a], yi = x[a + 1], zi = x[a + 2]; let fx = 0, fy = 0, fz = 0;
      for (let k = qp[i]; k < qp[i + 1]; k++) {
        const e = 3 * qj[k], s = qv[k], dx = s * (x[e] - xi), dy = s * (x[e + 1] - yi), dz = s * (x[e + 2] - zi);
        fx += dx; fy += dy; fz += dz; b[e] += dx; b[e + 1] += dy; b[e + 2] += dz;
      }
      b[a] -= fx; b[a + 1] -= fy; b[a + 2] -= fz;
    }
  }

  /* stretch and shear forces at p into b, their stiffness into fr, and the diagonal blocks into pre */
  triangles() {
    const { n, nt, ti, tD, tK, tA, tSet, tc, qd } = this.c, { x, b, fr, pre, md, touch, nrm, kt } = this, K = CONTACT.k;
    for (let i = 0; i < n; i++) {
      const a = 6 * i, e = 3 * i; let d = md[i] + qd[i], nn = 0; if (touch[i]) { d += kt[i]; nn = K - kt[i]; }
      const nx = nrm[e], ny = nrm[e + 1], nz = nrm[e + 2];
      pre[a] = d + nn * nx * nx; pre[a + 1] = nn * nx * ny; pre[a + 2] = nn * nx * nz; pre[a + 3] = d + nn * ny * ny; pre[a + 4] = nn * ny * nz; pre[a + 5] = d + nn * nz * nz;
    }
    for (let q = 0; q < nt; q++) {
      const q3 = 3 * q, q4 = 4 * q, o = 13 * q, a0 = 3 * ti[q3], a1 = 3 * ti[q3 + 1], a2 = 3 * ti[q3 + 2], a = tD[q4], bb = tD[q4 + 1], c = tD[q4 + 2], d = tD[q4 + 3];
      const e1x = x[a1] - x[a0], e1y = x[a1 + 1] - x[a0 + 1], e1z = x[a1 + 2] - x[a0 + 2], e2x = x[a2] - x[a0], e2y = x[a2 + 1] - x[a0 + 1], e2z = x[a2 + 2] - x[a0 + 2];
      const ux = a * e1x + bb * e2x, uy = a * e1y + bb * e2y, uz = a * e1z + bb * e2z, vx = c * e1x + d * e2x, vy = c * e1y + d * e2y, vz = c * e1z + d * e2z;
      const lu = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1e-9, lv = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1e-9;
      const su = lu - 1 - tSet[2 * q], sv = lv - 1 - tSet[2 * q + 1], ku = su < 0 ? tc[q] * tK[q3] : tK[q3], kv = sv < 0 ? tc[q] * tK[q3 + 1] : tK[q3 + 1];
      const Tu = (ku * su) / lu, Tv = (kv * sv) / lv, gu = Tu > 0 ? Tu : 0, gv = Tv > 0 ? Tv : 0, G = tK[q3 + 2], S = G * (ux * vx + uy * vy + uz * vz);
      const pux = Tu * ux + S * vx, puy = Tu * uy + S * vy, puz = Tu * uz + S * vz, pvx = Tv * vx + S * ux, pvy = Tv * vy + S * uy, pvz = Tv * vz + S * uz;
      const f1x = a * pux + c * pvx, f1y = a * puy + c * pvy, f1z = a * puz + c * pvz, f2x = bb * pux + d * pvx, f2y = bb * puy + d * pvy, f2z = bb * puz + d * pvz;
      b[a0] += f1x + f2x; b[a0 + 1] += f1y + f2y; b[a0 + 2] += f1z + f2z; b[a1] -= f1x; b[a1 + 1] -= f1y; b[a1 + 2] -= f1z; b[a2] -= f2x; b[a2 + 1] -= f2y; b[a2 + 2] -= f2z;
      const cu = (ku - gu) / (lu * lu), cv = (kv - gv) / (lv * lv);   // along the thread, on top of gu, gv across it
      fr[o] = ux; fr[o + 1] = uy; fr[o + 2] = uz; fr[o + 3] = vx; fr[o + 4] = vy; fr[o + 5] = vz; fr[o + 6] = gu; fr[o + 7] = gv; fr[o + 8] = cu; fr[o + 9] = cv; fr[o + 10] = G;
      for (let k = 0; k < 3; k++) {
        const s = k === 0 ? -a - bb : k === 1 ? a : bb, t = k === 0 ? -c - d : k === 1 ? c : d, e = 6 * ti[q3 + k];
        const iso = s * s * gu + t * t * gv, su2 = s * s * cu, sv2 = t * t * cv, wx = s * vx + t * ux, wy = s * vy + t * uy, wz = s * vz + t * uz;
        pre[e] += iso + su2 * ux * ux + sv2 * vx * vx + G * wx * wx; pre[e + 1] += su2 * ux * uy + sv2 * vx * vy + G * wx * wy; pre[e + 2] += su2 * ux * uz + sv2 * vx * vz + G * wx * wz;
        pre[e + 3] += iso + su2 * uy * uy + sv2 * vy * vy + G * wy * wy; pre[e + 4] += su2 * uy * uz + sv2 * vy * vz + G * wy * wz; pre[e + 5] += iso + su2 * uz * uz + sv2 * vz * vz + G * wz * wz;
      }
    }
  }

  invert() {                                                        // each 3 × 3 block, symmetric, in place
    const { n, w } = this.c, { pre } = this;
    for (let i = 0; i < n; i++) {
      const o = 6 * i; if (w[i] === 0) { pre.fill(0, o, o + 6); continue; }
      const a = pre[o], b = pre[o + 1], c = pre[o + 2], d = pre[o + 3], e = pre[o + 4], f = pre[o + 5];
      const A = d * f - e * e, B = c * e - b * f, C = b * e - c * d, k = 1 / (a * A + b * B + c * C);
      pre[o] = A * k; pre[o + 1] = B * k; pre[o + 2] = C * k; pre[o + 3] = (a * f - c * c) * k; pre[o + 4] = (b * c - a * e) * k; pre[o + 5] = (a * d - b * b) * k;
    }
  }

  /* y = A q */
  apply(q, y) {
    const { n, nt, ti, tD, qp, qj, qv, w } = this.c, { md, fr, touch, nrm, kt } = this, K = CONTACT.k;
    for (let i = 0; i < n; i++) {
      const a = 3 * i, m = md[i]; let x0 = m * q[a], y0 = m * q[a + 1], z0 = m * q[a + 2];
      if (touch[i]) { const t = kt[i], nx = nrm[a], ny = nrm[a + 1], nz = nrm[a + 2], s = (K - t) * (nx * q[a] + ny * q[a + 1] + nz * q[a + 2]); x0 += t * q[a] + s * nx; y0 += t * q[a + 1] + s * ny; z0 += t * q[a + 2] + s * nz; }
      y[a] = x0; y[a + 1] = y0; y[a + 2] = z0;
    }
    for (let i = 0; i < n; i++) {
      const a = 3 * i, xi = q[a], yi = q[a + 1], zi = q[a + 2]; let fx = 0, fy = 0, fz = 0;
      for (let k = qp[i], end = qp[i + 1]; k < end; k++) {
        const e = 3 * qj[k], s = qv[k], dx = s * (q[e] - xi), dy = s * (q[e + 1] - yi), dz = s * (q[e + 2] - zi);
        fx += dx; fy += dy; fz += dz; y[e] -= dx; y[e + 1] -= dy; y[e + 2] -= dz;
      }
      y[a] += fx; y[a + 1] += fy; y[a + 2] += fz;
    }
    for (let t = 0; t < nt; t++) {
      const t3 = 3 * t, t4 = 4 * t, o = 13 * t, a0 = 3 * ti[t3], a1 = 3 * ti[t3 + 1], a2 = 3 * ti[t3 + 2], a = tD[t4], b = tD[t4 + 1], c = tD[t4 + 2], d = tD[t4 + 3];
      const q0 = q[a0], q1 = q[a0 + 1], q2 = q[a0 + 2], e1x = q[a1] - q0, e1y = q[a1 + 1] - q1, e1z = q[a1 + 2] - q2, e2x = q[a2] - q0, e2y = q[a2 + 1] - q1, e2z = q[a2 + 2] - q2;
      const dux = a * e1x + b * e2x, duy = a * e1y + b * e2y, duz = a * e1z + b * e2z, dvx = c * e1x + d * e2x, dvy = c * e1y + d * e2y, dvz = c * e1z + d * e2z;
      const ux = fr[o], uy = fr[o + 1], uz = fr[o + 2], vx = fr[o + 3], vy = fr[o + 4], vz = fr[o + 5], gu = fr[o + 6], gv = fr[o + 7];
      const A = fr[o + 8] * (ux * dux + uy * duy + uz * duz), B = fr[o + 9] * (vx * dvx + vy * dvy + vz * dvz), S = fr[o + 10] * (vx * dux + vy * duy + vz * duz + ux * dvx + uy * dvy + uz * dvz);
      const px = gu * dux + A * ux + S * vx, py = gu * duy + A * uy + S * vy, pz = gu * duz + A * uz + S * vz, rx = gv * dvx + B * vx + S * ux, ry = gv * dvy + B * vy + S * uy, rz = gv * dvz + B * vz + S * uz;
      const f1x = a * px + c * rx, f1y = a * py + c * ry, f1z = a * pz + c * rz, f2x = b * px + d * rx, f2y = b * py + d * ry, f2z = b * pz + d * rz;
      y[a0] -= f1x + f2x; y[a0 + 1] -= f1y + f2y; y[a0 + 2] -= f1z + f2z; y[a1] += f1x; y[a1 + 1] += f1y; y[a1 + 2] += f1z; y[a2] += f2x; y[a2 + 1] += f2y; y[a2 + 2] += f2z;
    }
    if (this.c.nHeld) for (const i of this.c.heldIds) { y[3 * i] = 0; y[3 * i + 1] = 0; y[3 * i + 2] = 0; }
  }

  solve() {
    const N = 3 * this.c.n, { b, dx, r, z, q, Aq } = this;
    this.apply(dx, Aq); for (let a = 0; a < N; a++) r[a] = b[a] - Aq[a];
    if (this.c.nHeld) for (const i of this.c.heldIds) { r[3 * i] = 0; r[3 * i + 1] = 0; r[3 * i + 2] = 0; }
    let rz = this.precondition(r, z); q.set(z); this.used = 0;
    for (let it = 0; it < this.iterations && rz > 1e-24; it++) {
      this.apply(q, Aq); let qAq = 0; for (let a = 0; a < N; a++) qAq += q[a] * Aq[a];
      if (!(qAq > 0)) break;
      const al = rz / qAq; for (let a = 0; a < N; a++) { dx[a] += al * q[a]; r[a] -= al * Aq[a]; }
      const was = rz; rz = this.precondition(r, z); const be = rz / was; for (let a = 0; a < N; a++) q[a] = z[a] + be * q[a];
      this.used++;
    }
    this.lastResidual = rz;
  }

  precondition(r, z) {
    const { n } = this.c, { pre } = this; let s = 0;
    for (let i = 0; i < n; i++) {
      const o = 6 * i, a = 3 * i, x = r[a], y = r[a + 1], w = r[a + 2];
      const zx = pre[o] * x + pre[o + 1] * y + pre[o + 2] * w, zy = pre[o + 1] * x + pre[o + 3] * y + pre[o + 4] * w, zz = pre[o + 2] * x + pre[o + 4] * y + pre[o + 5] * w;
      z[a] = zx; z[a + 1] = zy; z[a + 2] = zz; s += x * zx + y * zy + w * zz;
    }
    return s;
  }

  /* The part of a stretch that stays: it follows the largest stretch seen, with the creep time as its lag. */
  set(dt) {
    const { nt, tSet, tk, pieces } = this.c, e = this.strain(), rate = 1 - Math.exp(-dt / this.creep);
    for (let q = 0; q < nt; q++) {
      const m = pieces[tk[q]].material;
      const u = (m.setWeft ?? 0) * e[3 * q] - tSet[2 * q], v = (m.setWarp ?? 0) * e[3 * q + 1] - tSet[2 * q + 1];
      if (u > 0) tSet[2 * q] += rate * u; if (v > 0) tSet[2 * q + 1] += rate * v;
    }
  }

  strain(out) { return strainOf(this.c, this.x, out); }
  tension(out) { return tensionOf(this.c, this.x, out); }
  speed() { let m = 0; const { v } = this; for (let a = 0; a < v.length; a += 3) m = Math.max(m, v[a] * v[a] + v[a + 1] * v[a + 1] + v[a + 2] * v[a + 2]); return Math.sqrt(m); }
}

/* Per triangle: weft strain, warp strain, shear (shares, not %). */
export function strainOf({ nt, ti, tD }, x, out = new Float64Array(3 * nt)) {
  for (let q = 0; q < nt; q++) {
    const a = tD[4 * q], b = tD[4 * q + 1], c = tD[4 * q + 2], d = tD[4 * q + 3], i = 3 * ti[3 * q], j = 3 * ti[3 * q + 1], l = 3 * ti[3 * q + 2];
    let uu = 0, vv = 0, uv = 0;
    for (let k = 0; k < 3; k++) { const e1 = x[j + k] - x[i + k], e2 = x[l + k] - x[i + k], u = a * e1 + b * e2, v = c * e1 + d * e2; uu += u * u; vv += v * v; uv += u * v; }
    out[3 * q] = Math.sqrt(uu) - 1; out[3 * q + 1] = Math.sqrt(vv) - 1; out[3 * q + 2] = uv;
  }
  return out;
}

/* Per triangle: weft tension, warp tension, shear, N per metre of cloth, from the material law. */
export function tensionOf(c, x, out = new Float64Array(3 * c.nt)) {
  strainOf(c, x, out);
  for (let q = 0; q < c.nt; q++) for (let k = 0; k < 3; k++) { const s = out[3 * q + k] - (k < 2 ? c.tSet[2 * q + k] : 0); out[3 * q + k] = (s * c.tK[3 * q + k] * (k < 2 && s < 0 ? c.tc[q] : 1)) / c.tA[q]; }
  return out;
}
