/* draper/sim/self.js — keeps cloth from passing through itself. Plain JavaScript, used by cpu.js. Pure: no DOM.

   Two parts of a cloth can only pass through each other at a point meeting a triangle or an edge meeting an edge, so those
   are the pairs looked at, never two that share a point.

   TWO LAYERS, and only the second one has to be right:
     push    inside the solve. Pairs nearer than `gap` push each other apart and rub, like contact with the body in cpu.js.
             This is what lets folds rest on each other, slide and carry weight.
     guard   after the solve. Every pair that could meet on the way from x to x + dx is held to its own side of a plane
             between the two, by shortening the part of the motion that brings them together. A step that starts with nothing
             crossed ends with nothing crossed, however little of the solve was finished.

   THE GUARD'S ARGUMENT. At x the pair is D > 0 apart along n, the line between its nearest points. Both are convex, so all of
   one lies on or beyond the plane through its nearest point, all of the other on or behind the plane through its own. If at
   x + dx the one is still in front of the other along n, then, every point moving in a straight line, it was all the way. So
   only the two ends need checking, with no equation to solve for the moment of contact.
     When a pair cannot be satisfied by moving its points a little, they are tied to move as one, with whatever they push
     into next (rigid impact zones, Provot 1997). Two parts that move together do not meet. In the end that always works.

   WHICH PAIRS. Each point is expected to keep going the way it is going, give or take `pad`. Two parts that stay apart along
   some direction even so cannot meet. So the list of pairs is kept, and looked for again only when some point has strayed
   further than that. The expected paths are told apart from the drift of the cloth as a whole, so that a sheet falling flat
   does not sweep into itself. Nine directions are tried: x, y and z, which sort things into cells, and the six diagonals
   between them. Without those half the list is neighbours in the weave, lying slantwise in each other's boxes. */

export const SELF = { gap: 2e-3,            // m: layers begin to push at this distance
  least: 5e-4,                              // m: and the guard keeps them this far apart, or at half of what they had
  rise: 5e-4,                               // m: a squeezed pair opens at most this much in one substep, so nothing springs
  push: 8e5,                                // N/m per m²: how hard a layer is to squeeze, as cloth on a thickness gauge
  give: 5e-6,                               // m of slip in one substep before friction between layers is fully developed
  pad: 0.2, ahead: 2 };                     // how far a point may stray from its expected path, as a share of a mesh edge, and how many substeps ahead that path goes
const MOST_CELLS = 1 << 18, { max, min, sqrt, floor, ceil } = Math;

/* The last pair measured, in G: [0] how far apart, [1–3] the direction from the second part to the first, [4–7] each point's
   share in the two nearest points (first part positive, second negative; they add up to nothing). An array, because numbers
   kept in plain variables out here would each be a new object. */
const G = new Float64Array(8);
function between(x, i, j, k, l, a, b, c, d) {
  const cx = a * x[i] + b * x[j] + c * x[k] + d * x[l], cy = a * x[i + 1] + b * x[j + 1] + c * x[k + 1] + d * x[l + 1], cz = a * x[i + 2] + b * x[j + 2] + c * x[k + 2] + d * x[l + 2], far = sqrt(cx * cx + cy * cy + cz * cz), s = far > 0 ? 1 / far : 0;
  G[0] = far; G[1] = cx * s; G[2] = cy * s; G[3] = cz * s; G[4] = a; G[5] = b; G[6] = c; G[7] = d;
}
/* point p against triangle a, b, c (Ericson, Real-Time Collision Detection, 5.1.5). Indices are 3 × point number. */
function pointTriangle(x, p, a, b, c) {
  const ax = x[a], ay = x[a + 1], az = x[a + 2], ux = x[b] - ax, uy = x[b + 1] - ay, uz = x[b + 2] - az, vx = x[c] - ax, vy = x[c + 1] - ay, vz = x[c + 2] - az, px = x[p] - ax, py = x[p + 1] - ay, pz = x[p + 2] - az;
  const uu = ux * ux + uy * uy + uz * uz, vv = vx * vx + vy * vy + vz * vz, uv = ux * vx + uy * vy + uz * vz, d1 = ux * px + uy * py + uz * pz, d2 = vx * px + vy * py + vz * pz;
  const d3 = d1 - uu, d4 = d2 - uv, d5 = d1 - uv, d6 = d2 - vv, vc = d1 * d4 - d3 * d2, vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4; let s = 0, t = 0;
  if (d1 <= 0 && d2 <= 0) { /* corner a */ } else if (d3 >= 0 && d4 <= d3) s = 1; else if (vc <= 0 && d1 >= 0 && d3 <= 0) s = d1 / (d1 - d3); else if (d6 >= 0 && d5 <= d6) t = 1; else if (vb <= 0 && d2 >= 0 && d6 <= 0) t = d2 / (d2 - d6);
  else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { t = (d4 - d3) / (d4 - d3 + d5 - d6); s = 1 - t; } else { const k = 1 / (va + vb + vc); s = vb * k; t = vc * k; }
  between(x, p, a, b, c, 1, s + t - 1, -s, -t);
}
/* edge p–q against edge a–b (Ericson, 5.1.9) */
function edgeEdge(x, p, q, a, b) {
  const ux = x[q] - x[p], uy = x[q + 1] - x[p + 1], uz = x[q + 2] - x[p + 2], vx = x[b] - x[a], vy = x[b + 1] - x[a + 1], vz = x[b + 2] - x[a + 2], rx = x[p] - x[a], ry = x[p + 1] - x[a + 1], rz = x[p + 2] - x[a + 2];
  const A = ux * ux + uy * uy + uz * uz, E = vx * vx + vy * vy + vz * vz, F = vx * rx + vy * ry + vz * rz, C = ux * rx + uy * ry + uz * rz, B = ux * vx + uy * vy + uz * vz, den = A * E - B * B;
  let s = den > 1e-9 * A * E ? (B * F - C * E) / den : 0.5; s = s < 0 ? 0 : s > 1 ? 1 : s; let t = (B * s + F) / E;
  if (t < 0) { t = 0; s = -C / A; s = s < 0 ? 0 : s > 1 ? 1 : s; } else if (t > 1) { t = 1; s = (B - C) / A; s = s < 0 ? 0 : s > 1 ? 1 : s; }
  between(x, p, q, a, b, 1 - s, s, t - 1, -t);
}

export class SelfContact {
  constructor(cloth, { gap = SELF.gap } = {}) {
    const { n, point, faces, tA, S = [] } = cloth; this.c = cloth; this.gap = gap;
    this.tri = Uint32Array.from(faces, (v) => point[v]); this.nt = faces.length / 3; const seen = new Set(), edge = [], { tri } = this;
    for (let t = 0; t < tri.length; t += 3) for (let k = 0; k < 3; k++) { const a = tri[t + k], b = tri[t + (k + 1) % 3], key = min(a, b) * n + max(a, b); if (!seen.has(key)) { seen.add(key); edge.push(a, b); } }
    this.edge = Uint32Array.from(edge); this.ne = edge.length / 2;
    this.tied = null; if (S.length) { this.tied = new Set(); for (const { v: [p, ...on] } of S) for (const q of on) { this.tied.add(p * n + q); this.tied.add(q * n + p); } }      // the two edges of an eased seam lie on each other: never a pair
    let area = 0; for (const a of tA) area += a; this.k = (SELF.push * area) / n; let long = 0; for (let e = 0; e < this.ne; e++) { const a = 3 * edge[2 * e], b = 3 * edge[2 * e + 1]; long += Math.hypot(...[0, 1, 2].map((d) => cloth.x0[a + d] - cloth.x0[b + d])) / this.ne; }
    this.pad = min(3e-3, max(1e-3, SELF.pad * long)); this.size = 1.3 * long + gap + 2 * this.pad;
    const ranges = (count) => ({ count, box: new Int32Array(6 * count), slant: new Int32Array(12 * count), at: new Int32Array(6 * count) }); this.P = ranges(n); this.T = ranges(this.nt); this.E = ranges(this.ne);
    this.from = new Float64Array(3 * n); this.way = new Float64Array(3 * n); this.drift = new Float64Array(3); this.was = new Float64Array(3 * n); this.zone = new Int32Array(n); this.first = new Int32Array(1); this.item = new Int32Array(8 * this.ne); this.packed = new Int32Array(6 * this.item.length);
    this.C = table(4096, { id: [Uint32Array, 4], front: [Uint8Array, 1], nrm: [Float64Array, 3], d: [Float64Array, 1] });                         // every pair that could meet while the points keep to their paths
    this.F = table(2048, { id: [Uint32Array, 4], nrm: [Float64Array, 3], d: [Float64Array, 1], share: [Float64Array, 4], k: [Float64Array, 1], t: [Float64Array, 1], mu: [Float64Array, 1], want: [Float64Array, 1], on: [Uint8Array, 1] });      // those near enough to push
    this.R = table(2048, { pair: [Uint32Array, 1] });                 // those the step as it stands brings too near
    this.reset();
  }
  reset() { this.C.n = this.F.n = this.R.n = 0; this.age = -1; this.stats = { pairs: 0, near: 0, pushing: 0, finds: 0, tied: 0 }; }      // age: substeps since the list was made, −1 for none

  /* ---------- which pairs could meet? ----------
     A point's range along a direction: its path, and pad + gap / 2 either side. A triangle's or an edge's: from the least of
     its points to the greatest. In whole micrometres, so that a pair of ranges can be compared without a branch (`miss`). */
  find(x, dx) {
    const { c: { n }, tri, edge, nt, ne, P, T, E, from, way, drift } = this, wide = 1e6 * (this.pad + this.gap / 2), N = 3 * n; drift.fill(0);
    for (let a = 0; a < N; a++) drift[a % 3] += dx[a] / n; let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let a = 0; a < N; a += 3) {
      const p = x[a], q = x[a + 1], r = x[a + 2], u = way[a] = dx[a] - drift[0], v = way[a + 1] = dx[a + 1] - drift[1], w = way[a + 2] = dx[a + 2] - drift[2], e = p + SELF.ahead * u, f = q + SELF.ahead * v, g = r + SELF.ahead * w; from[a] = p; from[a + 1] = q; from[a + 2] = r;
      x0 = min(x0, p, e); y0 = min(y0, q, f); z0 = min(z0, r, g); x1 = max(x1, p, e); y1 = max(y1, q, f); z1 = max(z1, r, g);
    }
    const rim = 2 * wide * 1e-6; x0 -= rim; y0 -= rim; z0 -= rim; x1 += rim; y1 += rim; z1 += rim;
    let size = this.size, nx, ny, nz; for (;;) { nx = floor((x1 - x0) / size) + 1; ny = floor((y1 - y0) / size) + 1; nz = floor((z1 - z0) / size) + 1; if (nx * ny * nz <= MOST_CELLS) break; size *= 1.25; }
    const cells = nx * ny * nz, s = 1e-6 / size, ahead = SELF.ahead * 1e6; if (this.first.length < cells + 1) this.first = new Int32Array(ceil(1.5 * cells) + 1);
    for (let i = 0, a = 0; i < n; i++, a += 3) {
      const p = 1e6 * (from[a] - x0), q = 1e6 * (from[a + 1] - y0), r = 1e6 * (from[a + 2] - z0), e = p + ahead * way[a], f = q + ahead * way[a + 1], g = r + ahead * way[a + 2], b = 6 * i, d = 12 * i;
      range(P.box, b, 3, p, e, wide); range(P.box, b + 1, 3, q, f, wide); range(P.box, b + 2, 3, r, g, wide); const w = wide * Math.SQRT2;
      range(P.slant, d, 6, p + q, e + f, w); range(P.slant, d + 1, 6, p - q, e - f, w); range(P.slant, d + 2, 6, p + r, e + g, w); range(P.slant, d + 3, 6, p - r, e - g, w); range(P.slant, d + 4, 6, q + r, f + g, w); range(P.slant, d + 5, 6, q - r, f - g, w);
    }
    for (let e = 0; e < ne; e++) { const a = edge[2 * e], b = edge[2 * e + 1]; span(E.box, P.box, 3, e, a, b, b); span(E.slant, P.slant, 6, e, a, b, b); }
    for (let t = 0; t < nt; t++) { const a = tri[3 * t], b = tri[3 * t + 1], c = tri[3 * t + 2]; span(T.box, P.box, 3, t, a, b, c); span(T.slant, P.slant, 6, t, a, b, c); }
    for (const { box, at } of [P, T, E]) for (let o = 0; o < at.length; o++) at[o] = box[o] * s;
    this.C.n = 0; this.sort(P, nx, ny, cells); this.pointsInTriangles(nx, ny); this.sort(E, nx, ny, cells); this.edgesOnEdges(nx, ny, nz); this.age = 0; this.stats.finds++; this.stats.pairs = this.C.n;
  }
  pointsInTriangles(nx, ny) {
    const { tri, nt, T: { box, at, slant }, first, item, packed, tied } = this, low = this.P.at, other = this.P.slant;
    for (let t = 0, o = 0; t < nt; t++, o += 6) {
      const a = tri[3 * t], b = tri[3 * t + 1], c = tri[3 * t + 2], x0 = box[o], y0 = box[o + 1], z0 = box[o + 2], x1 = box[o + 3], y1 = box[o + 4], z1 = box[o + 5], i0 = at[o], j0 = at[o + 1], k0 = at[o + 2], i1 = at[o + 3], j1 = at[o + 4], k1 = at[o + 5];
      for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0, q = i0 + nx * (j + ny * k); i <= i1; i++, q++) for (let r = first[q], end = first[q + 1], g = 6 * r; r < end; r++, g += 6) {
        if (((x1 - packed[g]) | (packed[g + 3] - x0) | (y1 - packed[g + 1]) | (packed[g + 4] - y0) | (z1 - packed[g + 2]) | (packed[g + 5] - z0)) < 0) continue;
        const p = item[r], u = 6 * p; if (p === a || p === b || p === c || (i > i0 && i > low[u]) || (j > j0 && j > low[u + 1]) || (k > k0 && k > low[u + 2]) || miss(slant, 12 * t, other, 12 * p) || (tied !== null && (this.tie(p, a) || this.tie(p, b) || this.tie(p, c)))) continue;
        this.keep(1, p, a, b, c);
      }
    }
  }
  edgesOnEdges(nx, ny, nz) {
    const { edge, first, item, packed, tied, E: { at: low, slant } } = this;
    for (let k = 0, q = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, q++) for (let r = first[q], end = first[q + 1]; r < end - 1; r++) {
      const g = 6 * r, x0 = packed[g], y0 = packed[g + 1], z0 = packed[g + 2], x1 = packed[g + 3], y1 = packed[g + 4], z1 = packed[g + 5], e = item[r], o = 6 * e, p = edge[2 * e], v = edge[2 * e + 1], i0 = low[o], j0 = low[o + 1], k0 = low[o + 2];
      for (let m = r + 1, u = g + 6; m < end; m++, u += 6) {
        if (((x1 - packed[u]) | (packed[u + 3] - x0) | (y1 - packed[u + 1]) | (packed[u + 4] - y0) | (z1 - packed[u + 2]) | (packed[u + 5] - z0)) < 0) continue;
        const f = item[m], a = edge[2 * f], b = edge[2 * f + 1], h = 6 * f; if (a === p || a === v || b === p || b === v || (i > i0 && i > low[h]) || (j > j0 && j > low[h + 1]) || (k > k0 && k > low[h + 2]) || miss(slant, 12 * e, slant, 12 * f) || (tied !== null && (this.tie(p, a) || this.tie(p, b) || this.tie(v, a) || this.tie(v, b)))) continue;
        this.keep(2, p, v, a, b);
      }
    }
  }
  keep(front, a, b, c, d) { const { C } = this; if (C.n === C.size) grow(C); const q = C.n++, o = 4 * q; C.front[q] = front; C.id[o] = a; C.id[o + 1] = b; C.id[o + 2] = c; C.id[o + 3] = d; }
  tie(a, b) { return this.tied.has(a * this.c.n + b); }
  /* counting sort: item[first[q] … first[q + 1]) are the things whose box touches cell q, and packed has their boxes in the
     same order, so that a cell is read straight through */
  sort({ count, box, at }, nx, ny, cells) {
    const { first } = this; first.fill(0, 0, cells + 1);
    for (let q = 0, o = 0; q < count; q++, o += 6) for (let k = at[o + 2]; k <= at[o + 5]; k++) for (let j = at[o + 1]; j <= at[o + 4]; j++) for (let i = at[o], c = i + nx * (j + ny * k); i <= at[o + 3]; i++, c++) first[c]++;
    let sum = 0; for (let q = 0; q <= cells; q++) { sum += first[q]; first[q] = sum; } if (this.item.length < sum) { this.item = new Int32Array(ceil(1.5 * sum)); this.packed = new Int32Array(6 * this.item.length); } const { item, packed } = this;
    for (let q = count - 1, o = 6 * q; q >= 0; q--, o -= 6) for (let k = at[o + 2]; k <= at[o + 5]; k++) for (let j = at[o + 1]; j <= at[o + 4]; j++) for (let i = at[o], c = i + nx * (j + ny * k); i <= at[o + 3]; i++, c++) { const r = --first[c], g = 6 * r; item[r] = q; packed[g] = box[o]; packed[g + 1] = box[o + 1]; packed[g + 2] = box[o + 2]; packed[g + 3] = box[o + 3]; packed[g + 4] = box[o + 4]; packed[g + 5] = box[o + 5]; }
  }
  /* does every point end this substep where the list of pairs still covers it? */
  onPath(x, dx) {
    if (this.age < 0) return false; const { from, way, drift, age, pad } = this, N = from.length, far = pad * pad, k = min(age + 1, SELF.ahead), ux = (age + 1) * drift[0], uy = (age + 1) * drift[1], uz = (age + 1) * drift[2];
    for (let a = 0; a < N; a += 3) { const p = x[a] + dx[a] - from[a] - k * way[a] - ux, q = x[a + 1] + dx[a + 1] - from[a + 1] - k * way[a + 1] - uy, r = x[a + 2] + dx[a + 2] - from[a + 2] - k * way[a + 2] - uz; if (p * p + q * q + r * r > far) return false; }
    return true;
  }

  /* ---------- push: the pairs' part in the solve ----------
     Every pair is measured where it is now, once a substep. Those that touch, or are about to if the step goes as dx says,
     go into F. */
  measure(x, dx = null) {
    const { C, F, gap, c: { mu } } = this; if (dx) F.n = 0;
    for (let q = 0; q < C.n; q++) {
      const o = 4 * q, m = 3 * q, a = C.id[o], b = C.id[o + 1], c = C.id[o + 2], d = C.id[o + 3], i = 3 * a, j = 3 * b, k = 3 * c, l = 3 * d, point = C.front[q] === 1; if (point) pointTriangle(x, i, j, k, l); else edgeEdge(x, i, j, k, l);
      const D = G[0], nx = G[1], ny = G[2], nz = G[3], s = G[4], t = G[5], u = G[6], v = G[7]; C.d[q] = D; C.nrm[m] = nx; C.nrm[m + 1] = ny; C.nrm[m + 2] = nz; if (!dx) continue;
      const r = nx * (s * dx[i] + t * dx[j] + u * dx[k] + v * dx[l]) + ny * (s * dx[i + 1] + t * dx[j + 1] + u * dx[k + 1] + v * dx[l + 1]) + nz * (s * dx[i + 2] + t * dx[j + 2] + u * dx[k + 2] + v * dx[l + 2]); if (min(D, D + r) > gap + 1e-3) continue;
      const share = point ? (t < 0 && u < 0 && v < 0 ? 1 : 0.5) : min(1, 8 * min(s, t)) * min(1, -8 * max(u, v)); if (!(share > 0) || !(D > 0)) continue;      // a corner is met by many pairs at once: they share it, and a pair fades as its nearest point nears the end of an edge
      if (F.n === F.size) grow(F); const p = F.n++, w = 4 * p, z = 3 * p; F.id[w] = a; F.id[w + 1] = b; F.id[w + 2] = c; F.id[w + 3] = d; F.share[w] = s; F.share[w + 1] = t; F.share[w + 2] = u; F.share[w + 3] = v; F.nrm[z] = nx; F.nrm[z + 1] = ny; F.nrm[z + 2] = nz;
      F.d[p] = D; F.k[p] = this.k * share * min(40, max(1, gap / D)); F.mu[p] = (mu[a] + mu[b] + mu[c] + mu[d]) / 4; F.on[p] = 0; F.t[p] = 0; F.want[p] = min(gap, D + SELF.rise);
    }
    this.stats.near = F.n;
  }
  start(x, dx) { if (this.age < 0) this.find(x, dx); this.measure(x, dx); }
  /* Which of them press, given the step as it stands, and how hard: friction follows from that. Returns how many. */
  choose(dx, solved) {
    const { F } = this; let count = 0;
    for (let q = 0; q < F.n; q++) {
      const o = 4 * q, m = 3 * q, i = 3 * F.id[o], j = 3 * F.id[o + 1], k = 3 * F.id[o + 2], l = 3 * F.id[o + 3], a = F.share[o], b = F.share[o + 1], c = F.share[o + 2], d = F.share[o + 3], nx = F.nrm[m], ny = F.nrm[m + 1], nz = F.nrm[m + 2];
      const rx = a * dx[i] + b * dx[j] + c * dx[k] + d * dx[l], ry = a * dx[i + 1] + b * dx[j + 1] + c * dx[k + 1] + d * dx[l + 1], rz = a * dx[i + 2] + b * dx[j + 2] + c * dx[k + 2] + d * dx[l + 2], rn = rx * nx + ry * ny + rz * nz, end = F.d[q] + rn, want = F.want[q];
      if (!(end < want)) { F.on[q] = 0; F.t[q] = 0; continue; } const tx = rx - rn * nx, ty = ry - rn * ny, tz = rz - rn * nz, press = F.k[q] * max(0, want - (solved ? end : F.d[q]));
      F.on[q] = 1; F.t[q] = (F.mu[q] * press) / max(SELF.give, sqrt(tx * tx + ty * ty + tz * tz)); count++;
    }
    this.stats.pushing = count; return count;
  }
  load(b, pre) {
    const { F } = this;
    for (let q = 0; q < F.n; q++) if (F.on[q]) {
      const m = 3 * q, nx = F.nrm[m], ny = F.nrm[m + 1], nz = F.nrm[m + 2], t = F.t[q], s = F.k[q] - t, f = F.k[q] * (F.want[q] - F.d[q]);
      for (let e = 4 * q; e < 4 * q + 4; e++) { const w = F.share[e], a = 3 * F.id[e], o = 2 * a, g = w * f, u = w * w; if (w === 0) continue; b[a] += g * nx; b[a + 1] += g * ny; b[a + 2] += g * nz;
        pre[o] += u * (t + s * nx * nx); pre[o + 1] += u * s * nx * ny; pre[o + 2] += u * s * nx * nz; pre[o + 3] += u * (t + s * ny * ny); pre[o + 4] += u * s * ny * nz; pre[o + 5] += u * (t + s * nz * nz); }
    }
  }
  apply(p, y) {
    const { F } = this, { id, share, nrm } = F;
    for (let q = 0; q < F.n; q++) if (F.on[q]) {
      const o = 4 * q, m = 3 * q, i = 3 * id[o], j = 3 * id[o + 1], k = 3 * id[o + 2], l = 3 * id[o + 3], a = share[o], b = share[o + 1], c = share[o + 2], d = share[o + 3], nx = nrm[m], ny = nrm[m + 1], nz = nrm[m + 2], t = F.t[q];
      const rx = a * p[i] + b * p[j] + c * p[k] + d * p[l], ry = a * p[i + 1] + b * p[j + 1] + c * p[k + 1] + d * p[l + 1], rz = a * p[i + 2] + b * p[j + 2] + c * p[k + 2] + d * p[l + 2], s = (F.k[q] - t) * (rx * nx + ry * ny + rz * nz), fx = t * rx + s * nx, fy = t * ry + s * ny, fz = t * rz + s * nz;
      y[i] += a * fx; y[i + 1] += a * fy; y[i + 2] += a * fz; y[j] += b * fx; y[j + 1] += b * fy; y[j + 2] += b * fz; y[k] += c * fx; y[k + 1] += c * fy; y[k + 2] += c * fz; y[l] += d * fx; y[l + 1] += d * fy; y[l + 2] += d * fz;
    }
  }
  /* what the patches feel of it: put(g, e, row, column, value) for g ≥ e */
  couple(patch, put) {
    const { F } = this;
    for (let q = 0; q < F.n; q++) if (F.on[q]) {
      const o = 4 * q, m = 3 * q, t = F.t[q], s = F.k[q] - t, n = [F.nrm[m], F.nrm[m + 1], F.nrm[m + 2]], g0 = patch[F.id[o]], g1 = patch[F.id[o + 1]], g2 = patch[F.id[o + 2]], g3 = patch[F.id[o + 3]]; if (g0 === g1 && g1 === g2 && g2 === g3) continue;
      for (let e = 0; e < 4; e++) { const g = patch[F.id[o + e]]; if (g === 255) continue; for (let r = 0; r < 4; r++) { const h = patch[F.id[o + r]]; if (h === 255 || h > g) continue; const w = F.share[o + e] * F.share[o + r]; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) put(g, h, a, b, w * (s * n[a] * n[b] + (a === b ? t : 0))); } }
    }
  }

  /* ---------- guard: dx, shortened until nothing crosses ----------
     body: { dist, nrm, deepest } of cpu.js, or null. A point lying on the body cannot give way into it. */
  guard(x, dx, body) {
    const { c: { n, w }, R, was, zone, stats } = this, near = this.gap + 2 * this.pad, limit = (near / 2 - SELF.least) ** 2; let zones = false; stats.tied = 0;
    for (let round = 0; ; round++) {
      if (!this.onPath(x, dx)) { this.find(x, dx); this.measure(x); } this.risky(x, dx, near); was.set(dx); let left = 1;
      for (let sweep = 0; sweep < 8 && left && !zones; sweep++) left = this.sweep(x, dx, w, body);
      if (left) {                                                    // tie what still collides together and move it as one
        if (!zones) { zones = true; for (let i = 0; i < n; i++) zone[i] = i; } while (this.tieUp(x, dx)) this.together(dx, body);
      }
      let far = 0; if (R.n) for (let a = 0; a < 3 * n; a += 3) { const p = dx[a] - was[a], q = dx[a + 1] - was[a + 1], r = dx[a + 2] - was[a + 2]; far = max(far, p * p + q * q + r * r); }
      if (far <= limit && this.onPath(x, dx)) break;                 // no pair left out of R can have come near, and none left out of C
      if (round > 12) { dx.fill(0); this.age = -1; return; }    // has not been seen to happen; standing still is always safe
    }
    this.age++;
  }
  risky(x, dx, near) {
    const { C, R } = this, { id, nrm, front, d } = C; R.n = 0;
    for (let q = 0; q < C.n; q++) { const o = 4 * q, m = 3 * q; if (apart(x, dx, front[q], 3 * id[o], 3 * id[o + 1], 3 * id[o + 2], 3 * id[o + 3], nrm[m], nrm[m + 1], nrm[m + 2]) > near) continue; if (R.n === R.size) grow(R); R.pair[R.n++] = q; }
  }
  /* one pass over the pairs; each that ends too near is set right on its own. Returns how many were. */
  sweep(x, dx, w, body) {
    const { C, R } = this, { id, nrm, front, d } = C; let count = 0;
    for (let e = 0; e < R.n; e++) {
      const q = R.pair[e], o = 4 * q, m = 3 * q, nx = nrm[m], ny = nrm[m + 1], nz = nrm[m + 2], f = front[q]; let lo = Infinity, hi = -Infinity;
      for (let e = 0; e < 4; e++) { const a = 3 * id[o + e], v = nx * (x[a] + dx[a]) + ny * (x[a + 1] + dx[a + 1]) + nz * (x[a + 2] + dx[a + 2]); at[e] = v; if (e < f) { if (v < lo) lo = v; } else if (v > hi) hi = v; }
      const need = min(SELF.least, 0.5 * d[q]), short = need - (lo - hi); if (!(short > 1e-9)) continue; count++;
      let wa = Infinity, wb = Infinity;                              // how easily each side gives way: its least willing point decides
      for (let e = 0; e < 4; e++) { const i = id[o + e], up = e < f; if (up ? at[e] >= lo + short : at[e] <= hi - short) continue; let g = w[i]; if (g > 0 && body && body.dist[i] < Infinity) { const a = 3 * i, into = (up ? 1 : -1) * (nx * body.nrm[a] + ny * body.nrm[a + 1] + nz * body.nrm[a + 2]); if (into < -0.05 && body.dist[i] + body.nrm[a] * dx[a] + body.nrm[a + 1] * dx[a + 1] + body.nrm[a + 2] * dx[a + 2] + into * short < -body.deepest) g = 0; } if (up) wa = min(wa, g); else wb = min(wb, g); }
      if (!(wa + wb > 0)) continue; const top = lo + (short * wa) / (wa + wb) + 1e-9, bottom = top - need - 2e-9;
      for (let e = 0; e < 4; e++) { const i = id[o + e]; if (!(w[i] > 0)) continue; const s = e < f ? (at[e] < top ? top - at[e] : 0) : at[e] > bottom ? bottom - at[e] : 0; if (s) { const a = 3 * i; dx[a] += s * nx; dx[a + 1] += s * ny; dx[a + 2] += s * nz; } }
    }
    return count;
  }
  root(i) { const { zone } = this; while (zone[i] !== i) { zone[i] = zone[zone[i]]; i = zone[i]; } return i; }
  tieUp(x, dx) {
    const { C, R, zone, stats } = this, { id, nrm, front, d } = C; let count = 0;
    for (let k = 0; k < R.n; k++) { const q = R.pair[k], o = 4 * q, m = 3 * q; if (apart(x, dx, front[q], 3 * id[o], 3 * id[o + 1], 3 * id[o + 2], 3 * id[o + 3], nrm[m], nrm[m + 1], nrm[m + 2]) >= min(SELF.least, 0.5 * d[q]) - 2e-9) continue; const r = this.root(id[o]); for (let e = 1; e < 4; e++) { const s = this.root(id[o + e]); if (s !== r) { zone[s] = r; count++; } } }
    stats.tied += count; return count;
  }
  /* every zone moves by its mean; not into the body, and not at all if one of its points is held */
  together(dx, body) {
    const { c: { n, w, mass } } = this, sum = new Map();
    for (let i = 0; i < n; i++) { const r = this.root(i); if (r === i) continue; for (const j of sum.has(r) ? [i] : [r, i]) { const s = sum.get(r) ?? { m: 0, x: 0, y: 0, z: 0, held: false, all: [] }, a = 3 * j; s.m += mass[j]; s.x += mass[j] * dx[a]; s.y += mass[j] * dx[a + 1]; s.z += mass[j] * dx[a + 2]; s.held ||= !(w[j] > 0); s.all.push(j); sum.set(r, s); } }
    for (const s of sum.values()) {
      let ux = s.held ? 0 : s.x / s.m, uy = s.held ? 0 : s.y / s.m, uz = s.held ? 0 : s.z / s.m;
      if (body) for (let k = 0; k < 4; k++) { let deep = 0; for (const i of s.all) { if (!(body.dist[i] < Infinity)) continue; const a = 3 * i, e = body.dist[i] + ux * body.nrm[a] + uy * body.nrm[a + 1] + uz * body.nrm[a + 2] + body.deepest; if (e < 0 && body.dist[i] > -body.deepest) { if (k === 3) { ux = uy = uz = 0; break; } ux -= e * body.nrm[a]; uy -= e * body.nrm[a + 1]; uz -= e * body.nrm[a + 2]; deep++; } } if (!deep) break; }
      for (const i of s.all) { const a = 3 * i; dx[a] = ux; dx[a + 1] = uy; dx[a + 2] = uz; }
    }
  }
}
const at = new Float64Array(4);
/* how far the first part is in front of the second along n at the end of the step */
function apart(x, dx, front, i, j, k, l, nx, ny, nz) {
  const a = nx * (x[i] + dx[i]) + ny * (x[i + 1] + dx[i + 1]) + nz * (x[i + 2] + dx[i + 2]), b = nx * (x[j] + dx[j]) + ny * (x[j + 1] + dx[j + 1]) + nz * (x[j + 2] + dx[j + 2]), c = nx * (x[k] + dx[k]) + ny * (x[k + 1] + dx[k + 1]) + nz * (x[k + 2] + dx[k + 2]), d = nx * (x[l] + dx[l]) + ny * (x[l + 1] + dx[l + 1]) + nz * (x[l + 2] + dx[l + 2]);
  return front === 1 ? a - max(b, c, d) : min(a, b) - max(c, d);
}
/* ranges: `many` lows, then as many highs, rounded outward */
function range(v, o, many, a, b, wide) { v[o] = floor((a < b ? a : b) - wide); v[o + many] = ceil((a > b ? a : b) + wide); }
function span(v, p, many, q, a, b, c) { const o = 2 * many * q, i = 2 * many * a, j = 2 * many * b, k = 2 * many * c; for (let d = 0; d < many; d++) { const l = p[i + d], m = p[j + d], n = p[k + d], h = d + many, r = p[i + h], s = p[j + h], t = p[k + h]; v[o + d] = l < m ? (l < n ? l : n) : m < n ? m : n; v[o + h] = r > s ? (r > t ? r : t) : s > t ? s : t; } }
/* Do two things miss each other along any of the six diagonals? One of twelve differences is then negative, and `|` keeps the
   sign of them all. Asking one after the other takes three times as long: the processor cannot guess where the answer comes. */
function miss(v, o, w, u) { return ((v[o + 6] - w[u]) | (w[u + 6] - v[o]) | (v[o + 7] - w[u + 1]) | (w[u + 7] - v[o + 1]) | (v[o + 8] - w[u + 2]) | (w[u + 8] - v[o + 2]) | (v[o + 9] - w[u + 3]) | (w[u + 9] - v[o + 3]) | (v[o + 10] - w[u + 4]) | (w[u + 10] - v[o + 4]) | (v[o + 11] - w[u + 5]) | (w[u + 11] - v[o + 5])) < 0; }
function table(size, columns) { const t = { n: 0, size, columns }; for (const [name, [Kind, wide]] of Object.entries(columns)) t[name] = new Kind(wide * size); return t; }
function grow(t) { t.size *= 2; for (const [name, [Kind, wide]] of Object.entries(t.columns)) { const v = new Kind(wide * t.size); v.set(t[name]); t[name] = v; } }
