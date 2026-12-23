/* draper/sim/cpu.js — the cloth solver in plain JavaScript. The fallback where there is no WebGPU, and the reference the GPU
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
     start from δ = h v, a few iterations; then x = p + δ, v = δ / h
     preconditioner: every thread solved from end to end, plus the patches solved as shifting wholes (model.js, both)
   CONTACT is part of the same system: a stiff spring out of the body at every point that would end up inside it. Which
   points those are is asked twice, before the first iteration and halfway through, so cloth that is snatched against a
   body in a single step still stops at it.
   FRICTION: a point on the body is tied to the place where it gripped by a spring that reaches friction × pressure after
   a tenth of a millimetre (fibres bend that far before they slip). Pulled further, the grip point is dragged along
   behind at that distance and the pull stays at friction × pressure (Coulomb). */

import { refold } from './model.js';
import { SelfContact } from './self.js';

export const CONTACT = { k: 2e4,            // N/m per mesh point, out of the body: under 0.1 mm of give at any load here
  give: 1e-4,                               // m of slip before friction is fully developed
  near: 2e-4,                               // m: closer than this counts as on the body if it is being pressed on
  deepest: 5e-4 };                          // m: a step never ends further in than this
export const FASTEST = 10;                  // m/s: no point travels faster. Cloth falling a metre reaches 4.4; only an overload it cannot solve in time gets here, and this lets it recover

/* One triangle's threads at x, into fr: the weft vector u and warp vector v (length 1 at rest), then its stiffness:
   across u and v, along them on top of that, and in shear; then the pull along u, along v and in shear. */
export const FR = 14;
export function threads({ ti, tD, tK, tSet, tc }, x, q, fr) {
  const q3 = 3 * q, q4 = 4 * q, o = FR * q, i = 3 * ti[q3], j = 3 * ti[q3 + 1], l = 3 * ti[q3 + 2], a = tD[q4], b = tD[q4 + 1], c = tD[q4 + 2], d = tD[q4 + 3];
  const e1x = x[j] - x[i], e1y = x[j + 1] - x[i + 1], e1z = x[j + 2] - x[i + 2], e2x = x[l] - x[i], e2y = x[l + 1] - x[i + 1], e2z = x[l + 2] - x[i + 2];
  const ux = a * e1x + b * e2x, uy = a * e1y + b * e2y, uz = a * e1z + b * e2z, vx = c * e1x + d * e2x, vy = c * e1y + d * e2y, vz = c * e1z + d * e2z;
  const lu = Math.sqrt(ux * ux + uy * uy + uz * uz) || 1e-9, lv = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1e-9, su = lu - 1 - tSet[2 * q], sv = lv - 1 - tSet[2 * q + 1];
  let ku = tK[q3], kv = tK[q3 + 1]; if (su < 0) ku /= 1 - ku * su * tc[2 * q]; if (sv < 0) kv /= 1 - kv * sv * tc[2 * q + 1];      // compression levels off at the buckling load
  const Tu = (ku * su) / lu, Tv = (kv * sv) / lv, gu = Tu > 0 ? Tu : 0, gv = Tv > 0 ? Tv : 0, G = tK[q3 + 2];
  fr[o] = ux; fr[o + 1] = uy; fr[o + 2] = uz; fr[o + 3] = vx; fr[o + 4] = vy; fr[o + 5] = vz; fr[o + 6] = gu; fr[o + 7] = gv;
  fr[o + 8] = (ku - gu) / (lu * lu); fr[o + 9] = (kv - gv) / (lv * lv); fr[o + 10] = G; fr[o + 11] = Tu; fr[o + 12] = Tv; fr[o + 13] = G * (ux * vx + uy * vy + uz * vz);
}

export class CpuCloth {
  constructor(cloth, { gravity = [0, -9.81, 0], damping = 1, collider = null, iterations = 10, self = false } = {}) {
    this.c = cloth; this.kind = 'cpu'; this.gravity = gravity; this.damping = damping; this.collider = collider; this.iterations = iterations;
    const { n, nt } = cloth, vec = () => new Float64Array(3 * n);
    this.x = cloth.x0.slice(); this.v = vec(); this.f = vec();      // f: outside loads, N
    this.move = null;                                              // displacement per second of held points, or null
    this.dv = vec();                                               // how much each velocity changed in the last substep
    this.b = vec(); this.dx = vec(); this.r = vec(); this.z = vec(); this.q = vec(); this.Aq = vec();
    this.md = new Float64Array(n); this.pre = new Float64Array(6 * n); this.threadsOf = new Threads(cloth);
    this.fr = new Float64Array(FR * nt);                            // per triangle: thread directions and stiffnesses at p
    this.b0 = vec(); this.pre0 = new Float64Array(6 * n);          // the same without contact
    this.touch = new Uint8Array(n); this.dist = new Float64Array(n); this.nrm = vec(); this.kt = new Float64Array(n); this.press = new Float64Array(n); this.grip = vec(); this.gripped = new Uint8Array(n);
    this.patches = new Patches(cloth);
    this.self = self ? new SelfContact(cloth, self === true ? {} : self) : null;
    this.time = 0; this.creep = 0;                                  // creep: seconds for a stretch to set; 0 = recovery not modelled
  }

  reset(x = this.c.x0) { this.x.set(x); this.v.fill(0); this.dv.fill(0); this.gripped.fill(0); this.touch.fill(0); this.press.fill(0); this.c.tSet.fill(0); this.self?.reset(); this.time = 0; }

  step(dt, substeps) { const h = dt / substeps; for (let s = 0; s < substeps; s++) this.substep(h); this.time += dt; if (this.creep) this.set(dt); }

  setMass() {}                                                      // read afresh every step; the GPU solver has to be told

  /* everything the solve needs, at p */
  prepare(h) {
    const { n, w, mass } = this.c, { v, b, dx, md, gravity: g, f } = this, ih = 1 / h, drag = 1 + this.damping * h;
    for (let i = 0; i < n; i++) {
      const a = 3 * i, m = mass[i]; md[i] = m * drag * ih * ih;
      for (let k = 0; k < 3; k++) b[a + k] = m * (v[a + k] * ih + g[k]) + f[a + k];
      if (w[i] === 0) for (let k = 0; k < 3; k++) dx[a + k] = this.move ? this.move[a + k] * h : 0; else for (let k = 0; k < 3; k++) dx[a + k] = h * v[a + k];
    }
    refold(this.c, this.x); this.linear(); this.triangles();
    if (this.collider || this.self) { this.b0.set(b); this.pre0.set(this.pre); if (this.collider) { this.sample(); this.choose(false); } if (this.self) { this.self.start(this.x, dx); this.self.choose(dx, false, { b: this.b0, pre: this.pre0, md, touch: this.collider && this.touch }); } this.contacts(h); }
    this.invert();
  }

  substep(h) {
    this.prepare(h); this.begin();
    const { x, v, dv, dx, self } = this, ih = 1 / h, N = 3 * this.c.n, half = this.collider || self ? Math.ceil(this.iterations / 2) : this.iterations;
    this.iterate(half);
    if (this.collider || self) { this.aside(); let touching = this.collider ? this.choose(true) : 0; if (self) touching += self.choose(dx, true, this); if (touching) { this.contacts(0); this.invert(); this.goOn(); } this.iterate(this.iterations - half); if (this.collider) this.stop(); }
    for (let a = 0, far = FASTEST * h; a < N; a += 3) { const l = Math.sqrt(dx[a] * dx[a] + dx[a + 1] * dx[a + 1] + dx[a + 2] * dx[a + 2]); if (l > far && this.c.w[a / 3] > 0) { const s = far / l; dx[a] *= s; dx[a + 1] *= s; dx[a + 2] *= s; } }
    if (self) self.guard(x, dx, this.collider ? { dist: this.dist, nrm: this.nrm, deepest: CONTACT.deepest } : null);
    for (let a = 0; a < N; a++) { const was = v[a]; v[a] = dx[a] * ih; dv[a] = v[a] - was; x[a] += dx[a]; }
  }

  /* distance to the body and the way out of it, at p */
  sample() {
    const { n, w } = this.c, { x, dist, nrm, collider } = this, out = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) {
      const a = 3 * i; if (w[i] === 0 || !collider.distance(x[a], x[a + 1], x[a + 2], out)) { dist[i] = Infinity; nrm[a] = nrm[a + 1] = nrm[a + 2] = 0; continue; }
      dist[i] = out[0]; nrm[a] = out[1]; nrm[a + 1] = out[2]; nrm[a + 2] = out[3];
    }
  }
  /* The points that would be inside after the step as it stands, and how hard each presses. Returns how many touch, or did.
     Before the first solve the step only carries the last speed on, so a point near the body is also judged by the force
     on it: would that push it through, against its own stiffness? Going by its mass alone, as if nothing held it, is wrong
     by a factor of a hundred here. It called points touching that only hovered, dragged them to the wall, let go of them
     at the next substep, and never came to rest.
     PRESSURE is the push that would balance the point: the wall's spring as solved so far, less what the solve still has
     over (r). The spring alone is right only once the solve is finished; after five iterations it is mostly noise, and
     friction drawn from it stopped sliding cloth in half the distance. Until this substep has been solved the last one's
     pressure stands, and a point first met halfway has none yet, only a wall. */
  choose(solved) {
    const { n } = this.c, { dx, dist, nrm, touch, press, b0, pre0, r } = this, K = CONTACT.k; let count = 0;
    for (let i = 0; i < n; i++) {
      const a = 3 * i, d = dist[i], x = nrm[a], y = nrm[a + 1], z = nrm[a + 2], end = d + x * dx[a] + y * dx[a + 1] + z * dx[a + 2], was = touch[i]; let on = end < 0;
      if (!on && !solved && d < CONTACT.near) { const o = 6 * i, stiff = x * x * pre0[o] + y * y * pre0[o + 3] + z * z * pre0[o + 5] + 2 * (x * y * pre0[o + 1] + x * z * pre0[o + 2] + y * z * pre0[o + 4]); on = d * stiff + x * b0[a] + y * b0[a + 1] + z * b0[a + 2] < 0; }
      touch[i] = on ? 1 : 0; if (on || was) count++;
      if (!on) press[i] = 0; else if (solved && was) press[i] = Math.max(0, -K * end - x * r[a] - y * r[a + 1] - z * r[a + 2]);
    }
    return count;
  }
  /* No point ends the step behind the surface it started in front of, whatever the solve left undone. */
  stop() {
    const { n } = this.c, { dx, dist, nrm, touch } = this;
    for (let i = 0; i < n; i++) { const a = 3 * i, least = touch[i] ? -CONTACT.deepest : 0, end = dist[i] + nrm[a] * dx[a] + nrm[a + 1] * dx[a + 1] + nrm[a + 2] * dx[a + 2]; if (end < least) { const s = least - end; dx[a] += s * nrm[a]; dx[a + 1] += s * nrm[a + 1]; dx[a + 2] += s * nrm[a + 2]; } }
  }
  /* What contact and friction add to b and to the diagonal, given the step as it stands (dx). `h`: carry the last
     substep's change of speed forward when judging how far a point will slide; 0 once a solve has said. */
  contacts(h) {
    const { n, mu } = this.c, { x, dx, dv, b, b0, pre, pre0, touch, dist, nrm, kt, press, grip, gripped } = this, K = CONTACT.k, give = CONTACT.give;
    b.set(b0); pre.set(pre0); this.self?.push(b, pre); if (!this.collider) return;
    for (let i = 0; i < n; i++) {
      kt[i] = 0; if (!touch[i]) { gripped[i] = 0; continue; }
      const a = 3 * i, o = 6 * i, nx = nrm[a], ny = nrm[a + 1], nz = nrm[a + 2], d = dist[i];
      if (!gripped[i]) { gripped[i] = 1; grip[a] = x[a]; grip[a + 1] = x[a + 1]; grip[a + 2] = x[a + 2]; }
      let tx = x[a] - grip[a], ty = x[a + 1] - grip[a + 1], tz = x[a + 2] - grip[a + 2]; const tn = tx * nx + ty * ny + tz * nz; tx -= tn * nx; ty -= tn * ny; tz -= tn * nz;
      const l = Math.sqrt(tx * tx + ty * ty + tz * tz); if (l > give) { const s = give / l; tx *= s; ty *= s; tz *= s; }
      grip[a] = x[a] - tx; grip[a + 1] = x[a + 1] - ty; grip[a + 2] = x[a + 2] - tz;
      const ex = dx[a] + h * dv[a], ey = dx[a + 1] + h * dv[a + 1], ez = dx[a + 2] + h * dv[a + 2], en = ex * nx + ey * ny + ez * nz, ux = tx + ex - en * nx, uy = ty + ey - en * ny, uz = tz + ez - en * nz;
      const t = kt[i] = (mu[i] * press[i]) / Math.max(give, Math.sqrt(ux * ux + uy * uy + uz * uz)), s = K - t;      // ends at friction × pressure at the end of the step
      b[a] -= K * d * nx + t * tx; b[a + 1] -= K * d * ny + t * ty; b[a + 2] -= K * d * nz + t * tz;
      pre[o] += t + s * nx * nx; pre[o + 1] += s * nx * ny; pre[o + 2] += s * nx * nz; pre[o + 3] += t + s * ny * ny; pre[o + 4] += s * ny * nz; pre[o + 5] += t + s * nz * nz;
    }
  }

  /* bending and seams: one matrix, rows that sum to zero, so only differences enter. b −= Q x */
  linear() {
    const { n, qp, qj, qv } = this.c, { x, b } = this;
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
    const { n, nt, ti, tD, qd } = this.c, { x, b, fr, pre, md } = this;
    for (let i = 0; i < n; i++) { const a = 6 * i; pre[a] = pre[a + 3] = pre[a + 5] = md[i] + qd[i]; pre[a + 1] = pre[a + 2] = pre[a + 4] = 0; }
    const { tu, tw } = this.c, { U } = this.threadsOf; U.fill(0);
    for (let q = 0; q < nt; q++) {
      const q3 = 3 * q, q4 = 4 * q, o = FR * q, a0 = 3 * ti[q3], a1 = 3 * ti[q3 + 1], a2 = 3 * ti[q3 + 2], a = tD[q4], bb = tD[q4 + 1], c = tD[q4 + 2], d = tD[q4 + 3];
      threads(this.c, x, q, fr);
      const ux = fr[o], uy = fr[o + 1], uz = fr[o + 2], vx = fr[o + 3], vy = fr[o + 4], vz = fr[o + 5], gu = fr[o + 6], gv = fr[o + 7], cu = fr[o + 8], cv = fr[o + 9], G = fr[o + 10], Tu = fr[o + 11], Tv = fr[o + 12], S = fr[o + 13];
      const pux = Tu * ux + S * vx, puy = Tu * uy + S * vy, puz = Tu * uz + S * vz, pvx = Tv * vx + S * ux, pvy = Tv * vy + S * uy, pvz = Tv * vz + S * uz;
      const f1x = a * pux + c * pvx, f1y = a * puy + c * pvy, f1z = a * puz + c * pvz, f2x = bb * pux + d * pvx, f2y = bb * puy + d * pvy, f2z = bb * puz + d * pvz;
      b[a0] += f1x + f2x; b[a0 + 1] += f1y + f2y; b[a0 + 2] += f1z + f2z; b[a1] -= f1x; b[a1 + 1] -= f1y; b[a1 + 2] -= f1z; b[a2] -= f2x; b[a2 + 1] -= f2y; b[a2 + 2] -= f2z;
      for (let k = 0; k < 3; k++) {
        const s = k === 0 ? -a - bb : k === 1 ? a : bb, t = k === 0 ? -c - d : k === 1 ? c : d, e = 6 * ti[q3 + k];
        const iso = s * s * gu + t * t * gv, su2 = s * s * cu, sv2 = t * t * cv, wx = s * vx + t * ux, wy = s * vy + t * uy, wz = s * vz + t * uz;
        pre[e] += iso + su2 * ux * ux + sv2 * vx * vx + G * wx * wx; pre[e + 1] += su2 * ux * uy + sv2 * vx * vy + G * wx * wy; pre[e + 2] += su2 * ux * uz + sv2 * vx * vz + G * wx * wz;
        pre[e + 3] += iso + su2 * uy * uy + sv2 * vy * vy + G * wy * wy; pre[e + 4] += su2 * uy * uz + sv2 * vy * vz + G * wy * wz; pre[e + 5] += iso + su2 * uz * uz + sv2 * vz * vz + G * wz * wz;
      }
      for (let l = 2 * q; l < 2 * q + 2; l++) {                      // the links of its threads
        const e = 9 * tu[l]; if (e < 0) continue; const m = 4 * l, s = tw[m], t = tw[m + 1], S1 = tw[m + 2], T1 = tw[m + 3], iso = s * S1 * gu + t * T1 * gv, su2 = s * S1 * cu, sv2 = t * T1 * cv;
        const wx = G * (s * vx + t * ux), wy = G * (s * vy + t * uy), wz = G * (s * vz + t * uz), px = S1 * vx + T1 * ux, py = S1 * vy + T1 * uy, pz = S1 * vz + T1 * uz, xy = su2 * ux * uy + sv2 * vx * vy, xz = su2 * ux * uz + sv2 * vx * vz, yz = su2 * uy * uz + sv2 * vy * vz;
        U[e] += iso + su2 * ux * ux + sv2 * vx * vx + wx * px; U[e + 1] += xy + wx * py; U[e + 2] += xz + wx * pz;
        U[e + 3] += xy + wy * px; U[e + 4] += iso + su2 * uy * uy + sv2 * vy * vy + wy * py; U[e + 5] += yz + wy * pz;
        U[e + 6] += xz + wz * px; U[e + 7] += yz + wz * py; U[e + 8] += iso + su2 * uz * uz + sv2 * vz * vz + wz * pz;
      }
    }
  }

  invert() { this.patches.factor(this); this.threadsOf.factor(this.pre); }

  /* y = A q */
  apply(q, y) {
    const { n, nt, ti, tD, qp, qj, qv } = this.c, { md, fr } = this;
    for (let i = 0, a = 0; i < n; i++, a += 3) { const m = md[i]; y[a] = m * q[a]; y[a + 1] = m * q[a + 1]; y[a + 2] = m * q[a + 2]; }
    for (let i = 0; i < n; i++) {
      const a = 3 * i, xi = q[a], yi = q[a + 1], zi = q[a + 2]; let fx = 0, fy = 0, fz = 0;
      for (let k = qp[i], end = qp[i + 1]; k < end; k++) {
        const e = 3 * qj[k], s = qv[k], dx = s * (q[e] - xi), dy = s * (q[e + 1] - yi), dz = s * (q[e + 2] - zi);
        fx += dx; fy += dy; fz += dz; y[e] -= dx; y[e + 1] -= dy; y[e + 2] -= dz;
      }
      y[a] += fx; y[a + 1] += fy; y[a + 2] += fz;
    }
    for (let t = 0; t < nt; t++) {
      const t3 = 3 * t, t4 = 4 * t, o = FR * t, a0 = 3 * ti[t3], a1 = 3 * ti[t3 + 1], a2 = 3 * ti[t3 + 2], a = tD[t4], b = tD[t4 + 1], c = tD[t4 + 2], d = tD[t4 + 3];
      const q0 = q[a0], q1 = q[a0 + 1], q2 = q[a0 + 2], e1x = q[a1] - q0, e1y = q[a1 + 1] - q1, e1z = q[a1 + 2] - q2, e2x = q[a2] - q0, e2y = q[a2 + 1] - q1, e2z = q[a2 + 2] - q2;
      const dux = a * e1x + b * e2x, duy = a * e1y + b * e2y, duz = a * e1z + b * e2z, dvx = c * e1x + d * e2x, dvy = c * e1y + d * e2y, dvz = c * e1z + d * e2z;
      const ux = fr[o], uy = fr[o + 1], uz = fr[o + 2], vx = fr[o + 3], vy = fr[o + 4], vz = fr[o + 5], gu = fr[o + 6], gv = fr[o + 7];
      const A = fr[o + 8] * (ux * dux + uy * duy + uz * duz), B = fr[o + 9] * (vx * dvx + vy * dvy + vz * dvz), S = fr[o + 10] * (vx * dux + vy * duy + vz * duz + ux * dvx + uy * dvy + uz * dvz);
      const px = gu * dux + A * ux + S * vx, py = gu * duy + A * uy + S * vy, pz = gu * duz + A * uz + S * vz, rx = gv * dvx + B * vx + S * ux, ry = gv * dvy + B * vy + S * uy, rz = gv * dvz + B * vz + S * uz;
      const f1x = a * px + c * rx, f1y = a * py + c * ry, f1z = a * pz + c * rz, f2x = b * px + d * rx, f2y = b * py + d * ry, f2z = b * pz + d * rz;
      y[a0] -= f1x + f2x; y[a0 + 1] -= f1y + f2y; y[a0 + 2] -= f1z + f2z; y[a1] += f1x; y[a1 + 1] += f1y; y[a1 + 2] += f1z; y[a2] += f2x; y[a2 + 1] += f2y; y[a2 + 2] += f2z;
    }
    this.contact(q, y);
    if (this.c.nHeld) for (const i of this.c.heldIds) { y[3 * i] = 0; y[3 * i + 1] = 0; y[3 * i + 2] = 0; }
  }

  /* y += the part of A that comes from the body and from other layers, the only part that changes halfway through a step */
  contact(q, y) {
    if (this.collider) {
      const { n } = this.c, { touch, nrm, kt } = this, K = CONTACT.k;
      for (let i = 0; i < n; i++) if (touch[i]) { const a = 3 * i, t = kt[i], nx = nrm[a], ny = nrm[a + 1], nz = nrm[a + 2], s = (K - t) * (nx * q[a] + ny * q[a + 1] + nz * q[a + 2]); y[a] += t * q[a] + s * nx; y[a + 1] += t * q[a + 1] + s * ny; y[a + 2] += t * q[a + 2] + s * nz; }
    }
    if (this.self) this.self.apply(q, y);
  }

  /* conjugate gradients from the δ in dx: r is what is still wrong */
  begin() { const { b, dx, r, Aq } = this; this.apply(dx, Aq); for (let a = 0; a < r.length; a++) r[a] = b[a] - Aq[a]; this.rest(); }
  /* the same halfway, when only the contacts have changed: r less what they were worth, set aside before, plus what they are now */
  aside() { const { b, dx, Aq } = this; Aq.fill(0); this.contact(dx, Aq); for (let a = 0; a < Aq.length; a++) Aq[a] -= b[a]; }
  goOn() { const { b, dx, r, z, Aq } = this; z.fill(0); this.contact(dx, z); for (let a = 0; a < r.length; a++) r[a] += Aq[a] + b[a] - z[a]; this.rest(); }
  rest() { if (this.c.nHeld) for (const i of this.c.heldIds) { this.r[3 * i] = 0; this.r[3 * i + 1] = 0; this.r[3 * i + 2] = 0; } this.rz = 0; }
  iterate(count) {
    const N = 3 * this.c.n, { dx, r, z, q, Aq } = this;
    for (let it = 0; it < count; it++) {
      const rz = this.precondition(r, z), be = this.rz > 0 ? rz / this.rz : 0; if (!(rz > 1e-24)) break; this.rz = rz; for (let a = 0; a < N; a++) q[a] = z[a] + be * q[a];
      this.apply(q, Aq); let qAq = 0; for (let a = 0; a < N; a++) qAq += q[a] * Aq[a];
      if (!(qAq > 0)) break; const al = rz / qAq; for (let a = 0; a < N; a++) { dx[a] += al * q[a]; r[a] -= al * Aq[a]; }
    }
  }

  precondition(r, z) { z.fill(0); return this.threadsOf.add(r, z) + this.patches.add(r, z); }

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

/* THREADS. Cloth is stiff along its threads and loose across them, so a pull runs along a thread, point by point. Every line of
   points along the warp and along the weft (model.js, layThreads) is therefore solved exactly, end to end, as if the rest of
   the cloth stood still: a chain of 3 × 3 blocks, worked down once and back up once. Bending is in the blocks but not in the
   links between them.
   WHAT FOR. Solved point by point, ten iterations left most of a chiffon's weight hanging on the unfinished solve. The body felt
   under half of it, friction was as much too weak, and the cloth slid off. This way eight are enough for all of it. */
export class Threads {
  constructor(cloth) { const N = cloth.la.length; this.c = cloth; this.U = new Float64Array(9 * N); this.I = new Float64Array(6 * N); this.G = new Float64Array(9 * N); this.y = new Float64Array(3 * N); }
  /* U: what a link's earlier end (rows) feels of its later end (columns). pre: every point's own block. */
  factor(pre) {
    const { la, lf } = this.c, { U, I, G } = this;
    for (let p = 0; p < la.length; p++) {
      const o = 6 * la[p], m = 6 * p; let a = pre[o], b = pre[o + 1], c = pre[o + 2], d = pre[o + 3], e = pre[o + 4], f = pre[o + 5];
      if (!lf[p]) {
        const q = 9 * p, k = m - 6, A = I[k], B = I[k + 1], C = I[k + 2], D = I[k + 3], E = I[k + 4], F = I[k + 5], u0 = U[q], u1 = U[q + 1], u2 = U[q + 2], u3 = U[q + 3], u4 = U[q + 4], u5 = U[q + 5], u6 = U[q + 6], u7 = U[q + 7], u8 = U[q + 8];
        const g0 = G[q] = u0 * A + u3 * B + u6 * C, g1 = G[q + 1] = u0 * B + u3 * D + u6 * E, g2 = G[q + 2] = u0 * C + u3 * E + u6 * F, g3 = G[q + 3] = u1 * A + u4 * B + u7 * C, g4 = G[q + 4] = u1 * B + u4 * D + u7 * E, g5 = G[q + 5] = u1 * C + u4 * E + u7 * F, g6 = G[q + 6] = u2 * A + u5 * B + u8 * C, g7 = G[q + 7] = u2 * B + u5 * D + u8 * E, g8 = G[q + 8] = u2 * C + u5 * E + u8 * F;
        a -= g0 * u0 + g1 * u3 + g2 * u6; b -= g0 * u1 + g1 * u4 + g2 * u7; c -= g0 * u2 + g1 * u5 + g2 * u8; d -= g3 * u1 + g4 * u4 + g5 * u7; e -= g3 * u2 + g4 * u5 + g5 * u8; f -= g6 * u2 + g7 * u5 + g8 * u8;
      }
      const A = d * f - e * e, B = c * e - b * f, C = b * e - c * d, k = 1 / (a * A + b * B + c * C);
      I[m] = A * k; I[m + 1] = B * k; I[m + 2] = C * k; I[m + 3] = (a * f - c * c) * k; I[m + 4] = (b * c - a * e) * k; I[m + 5] = (a * d - b * b) * k;
    }
  }
  /* z += the lines' answer to r; returns its share of r·z */
  add(r, z) {
    const { la, lf } = this.c, { I, G, y } = this, N = la.length; let s = 0, a = 0, b = 0, c = 0;
    for (let p = 0; p < N; p++) {
      const i = 3 * la[p], m = 6 * p, k = 3 * p; let x0 = r[i], x1 = r[i + 1], x2 = r[i + 2];
      if (!lf[p]) { const q = 9 * p; x0 -= G[q] * a + G[q + 1] * b + G[q + 2] * c; x1 -= G[q + 3] * a + G[q + 4] * b + G[q + 5] * c; x2 -= G[q + 6] * a + G[q + 7] * b + G[q + 8] * c; }
      const v0 = y[k] = I[m] * x0 + I[m + 1] * x1 + I[m + 2] * x2, v1 = y[k + 1] = I[m + 1] * x0 + I[m + 3] * x1 + I[m + 4] * x2, v2 = y[k + 2] = I[m + 2] * x0 + I[m + 4] * x1 + I[m + 5] * x2;
      s += x0 * v0 + x1 * v1 + x2 * v2; a = x0; b = x1; c = x2;
    }
    for (let p = N - 1, on = false; p >= 0; p--) {
      const i = 3 * la[p], k = 3 * p; let x0 = y[k], x1 = y[k + 1], x2 = y[k + 2];
      if (on) { const q = 9 * p + 9; x0 -= G[q] * a + G[q + 3] * b + G[q + 6] * c; x1 -= G[q + 1] * a + G[q + 4] * b + G[q + 7] * c; x2 -= G[q + 2] * a + G[q + 5] * b + G[q + 8] * c; }
      z[i] += x0; z[i + 1] += x1; z[i + 2] += x2; a = x0; b = x1; c = x2; on = !lf[p];
    }
    return s;
  }
}

/* The coarse level: the same system as it looks when every patch can only shift as one. Small enough to solve exactly. */
export class Patches {
  constructor(cloth) { const N = 3 * cloth.nPatch; this.c = cloth; this.N = N; this.L = new Float64Array(N * N); this.y = new Float64Array(N); }
  factor({ md, fr, touch, nrm, kt, self }) {
    const { n, nPatch, patch, patchQ, rim, rimP, rimD } = this.c, { L, N } = this, K = CONTACT.k, { min, max } = Math;
    const put = (g, e, x, y, v) => { L[(3 * g + x) * N + 3 * e + y] += v; };
    for (let g = 0; g < nPatch; g++) for (let e = 0; e <= g; e++) for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) L[(3 * g + x) * N + 3 * e + y] = x === y ? patchQ[g * nPatch + e] : 0;
    for (let i = 0; i < n; i++) {
      const g = patch[i]; if (g === 255) continue; const o = 3 * g * N + 3 * g, m = md[i] + (touch[i] ? kt[i] : 0); L[o] += m; L[o + N + 1] += m; L[o + 2 * N + 2] += m;
      if (touch[i]) { const a = 3 * i, s = K - kt[i], x = nrm[a], y = nrm[a + 1], z = nrm[a + 2]; L[o] += s * x * x; L[o + N] += s * x * y; L[o + N + 1] += s * y * y; L[o + 2 * N] += s * x * z; L[o + 2 * N + 1] += s * y * z; L[o + 2 * N + 2] += s * z * z; }
    }
    for (let r = 0; r < rim.length; r++) {
      const o = FR * rim[r], ux = fr[o], uy = fr[o + 1], uz = fr[o + 2], vx = fr[o + 3], vy = fr[o + 4], vz = fr[o + 5], gu = fr[o + 6], gv = fr[o + 7], cu = fr[o + 8], cv = fr[o + 9], G = fr[o + 10];
      for (let a = 0; a < 3; a++) { const pa = rimP[3 * r + a]; if (pa === 255) break; for (let b = 0; b <= a; b++) {
        const pb = rimP[3 * r + b], g = max(pa, pb), e = min(pa, pb), A = pa >= pb ? a : b, B = pa >= pb ? b : a, s = rimD[6 * r + 2 * A], t = rimD[6 * r + 2 * A + 1], S = rimD[6 * r + 2 * B], T = rimD[6 * r + 2 * B + 1];
        const iso = s * S * gu + t * T * gv, k = s * S * cu, l = t * T * cv, wx = G * (s * vx + t * ux), wy = G * (s * vy + t * uy), wz = G * (s * vz + t * uz), px = S * vx + T * ux, py = S * vy + T * uy, pz = S * vz + T * uz;
        put(g, e, 0, 0, iso + k * ux * ux + l * vx * vx + wx * px); put(g, e, 0, 1, k * ux * uy + l * vx * vy + wx * py); put(g, e, 0, 2, k * ux * uz + l * vx * vz + wx * pz);
        put(g, e, 1, 0, k * uy * ux + l * vy * vx + wy * px); put(g, e, 1, 1, iso + k * uy * uy + l * vy * vy + wy * py); put(g, e, 1, 2, k * uy * uz + l * vy * vz + wy * pz);
        put(g, e, 2, 0, k * uz * ux + l * vz * vx + wz * px); put(g, e, 2, 1, k * uz * uy + l * vz * vy + wz * py); put(g, e, 2, 2, iso + k * uz * uz + l * vz * vz + wz * pz);
      } }
    }
    if (self) self.couple(patch, put);
    for (let j = 0; j < N; j++) {                                   // Cholesky, lower half, in place
      let d = L[j * N + j]; for (let k = 0; k < j; k++) d -= L[j * N + k] * L[j * N + k]; d = Math.sqrt(d); L[j * N + j] = d;
      for (let i = j + 1; i < N; i++) { let s = L[i * N + j]; for (let k = 0; k < j; k++) s -= L[i * N + k] * L[j * N + k]; L[i * N + j] = s / d; }
    }
  }
  /* z += the patches' answer to r; returns its share of r·z */
  add(r, z) {
    const { n, patch } = this.c, { L, N, y } = this; y.fill(0);
    for (let i = 0; i < n; i++) { const g = 3 * patch[i]; if (g < N) { y[g] += r[3 * i]; y[g + 1] += r[3 * i + 1]; y[g + 2] += r[3 * i + 2]; } }
    let s = 0;
    for (let i = 0; i < N; i++) { let t = y[i]; for (let k = 0; k < i; k++) t -= L[i * N + k] * y[k]; y[i] = t / L[i * N + i]; s += y[i] * y[i]; }
    for (let i = N - 1; i >= 0; i--) { let t = y[i]; for (let k = i + 1; k < N; k++) t -= L[k * N + i] * y[k]; y[i] = t / L[i * N + i]; }
    for (let i = 0; i < n; i++) { const g = 3 * patch[i]; if (g < N) { z[3 * i] += y[g]; z[3 * i + 1] += y[g + 1]; z[3 * i + 2] += y[g + 2]; } }
    return s;
  }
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
  for (let q = 0; q < c.nt; q++) for (let k = 0; k < 3; k++) { const s = out[3 * q + k] - (k < 2 ? c.tSet[2 * q + k] : 0), K = c.tK[3 * q + k]; out[3 * q + k] = (s * K) / (k < 2 && s < 0 ? 1 - K * s * c.tc[2 * q + k] : 1) / c.tA[q]; }
  return out;
}
