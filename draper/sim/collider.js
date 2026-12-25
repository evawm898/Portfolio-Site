/* draper/sim/collider.js — the body the cloth falls on: any closed triangle mesh, turned once into a field of distances.

   Pure: no DOM. Units: metres. Both solvers read the same field, so they touch the same body.

   The field is a box of points `cell` apart. Each one holds the distance to the mesh (minus inside) and the direction
   away from it; between points both are blended. Cloth rests `skin` above the mesh: half its own thickness, and enough
   that the flat side of a cloth triangle does not dip into a curved body. */

/* mesh: { positions: [x0, y0, z0, …], indices: [a, b, c, …] }, closed, any winding */
export function buildCollider({ positions: P, indices: I }, { cell = 0.005, skin = 0.0015, margin = 0.03 } = {}) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], nt = I.length / 3;
  for (let i = 0; i < P.length; i++) { const k = i % 3; if (P[i] < lo[k]) lo[k] = P[i]; if (P[i] > hi[k]) hi[k] = P[i]; }
  const origin = lo.map((v) => v - margin), dims = lo.map((v, k) => Math.ceil((hi[k] - v + 2 * margin) / cell) + 1), [nx, ny, nz] = dims, N = nx * ny * nz;
  const d2 = new Float64Array(N).fill(Infinity), by = new Int32Array(N).fill(-1), inside = new Uint8Array(N);
  const node = (k, i) => origin[k] + i * cell, clampTo = (k, v) => Math.min(dims[k] - 1, Math.max(0, v));
  const tri = (t, k) => [P[3 * I[3 * t] + k], P[3 * I[3 * t + 1] + k], P[3 * I[3 * t + 2] + k]];
  // near the mesh: exact distances, triangle by triangle
  for (let t = 0; t < nt; t++) {
    const box = [0, 1, 2].map((k) => { const v = tri(t, k); return [clampTo(k, Math.floor((Math.min(...v) - origin[k]) / cell) - 1), clampTo(k, Math.ceil((Math.max(...v) - origin[k]) / cell) + 1)]; });
    for (let k = box[2][0]; k <= box[2][1]; k++) for (let j = box[1][0]; j <= box[1][1]; j++) for (let i = box[0][0]; i <= box[0][1]; i++) { const q = i + nx * (j + ny * k), e = pointTriangle2(node(0, i), node(1, j), node(2, k), P, I, t); if (e < d2[q]) { d2[q] = e; by[q] = t; } }
  }
  // everywhere else: each point tries its neighbours' nearest triangles, swept from every corner of the box
  for (let round = 0; round < 8; round++) {
    const sx = round & 1 ? -1 : 1, sy = round & 2 ? -1 : 1, sz = round & 4 ? -1 : 1;
    for (let k = sz > 0 ? 0 : nz - 1; k >= 0 && k < nz; k += sz) for (let j = sy > 0 ? 0 : ny - 1; j >= 0 && j < ny; j += sy) for (let i = sx > 0 ? 0 : nx - 1; i >= 0 && i < nx; i += sx) {
      const q = i + nx * (j + ny * k), x = node(0, i), y = node(1, j), z = node(2, k);
      const ask = (o) => { const t = by[o]; if (t >= 0 && t !== by[q]) { const e = pointTriangle2(x, y, z, P, I, t); if (e < d2[q]) { d2[q] = e; by[q] = t; } } };
      if (i - sx >= 0 && i - sx < nx) ask(q - sx); if (j - sy >= 0 && j - sy < ny) ask(q - sy * nx); if (k - sz >= 0 && k - sz < nz) ask(q - sz * nx * ny);
    }
  }
  // inside or out: count crossings along x. The rows are nudged off the mesh's own points so that no crossing is a tie.
  const cross = Array.from({ length: ny * nz }, () => []), nudge = [cell * 1.234e-5, cell * 2.718e-5];
  for (let t = 0; t < nt; t++) {
    const X = tri(t, 0), Y = tri(t, 1), Z = tri(t, 2), det = (Y[1] - Y[0]) * (Z[2] - Z[0]) - (Y[2] - Y[0]) * (Z[1] - Z[0]); if (Math.abs(det) < 1e-18) continue;
    const j0 = clampTo(1, Math.floor((Math.min(...Y) - origin[1]) / cell)), j1 = clampTo(1, Math.ceil((Math.max(...Y) - origin[1]) / cell)), k0 = clampTo(2, Math.floor((Math.min(...Z) - origin[2]) / cell)), k1 = clampTo(2, Math.ceil((Math.max(...Z) - origin[2]) / cell));
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) {
      const y = node(1, j) + nudge[0] - Y[0], z = node(2, k) + nudge[1] - Z[0], b = (y * (Z[2] - Z[0]) - (Y[2] - Y[0]) * z) / det, c = ((Y[1] - Y[0]) * z - y * (Z[1] - Z[0])) / det;
      if (b >= 0 && c >= 0 && b + c <= 1) cross[j + ny * k].push(X[0] + b * (X[1] - X[0]) + c * (X[2] - X[0]));
    }
  }
  cross.forEach((row, r) => { row.sort((a, b) => a - b); if (row.length % 2) throw new Error('the body mesh is not closed'); for (let i = 0, c = 0; i < nx; i++) { while (c < row.length && row[c] < node(0, i)) c++; inside[i + nx * r] = c & 1; } });
  // distance and direction at every point
  const field = new Float32Array(4 * N), D = new Float64Array(N); for (let q = 0; q < N; q++) D[q] = (inside[q] ? -1 : 1) * Math.sqrt(d2[q]);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const q = i + nx * (j + ny * k), slope = (at, n, step) => (D[q + (at < n - 1 ? step : 0)] - D[q - (at > 0 ? step : 0)]) / ((at < n - 1 && at > 0 ? 2 : 1) * cell);
    field[4 * q] = slope(i, nx, 1); field[4 * q + 1] = slope(j, ny, nx); field[4 * q + 2] = slope(k, nz, nx * ny); field[4 * q + 3] = D[q];
  }
  return { positions: P, indices: I, origin, dims, cell, skin, field, distance };
}

/* Distance from (x, y, z) to the resting surface and the direction out of the body, into out = [d, nx, ny, nz].
   False when the point is outside the box, which is to say nowhere near. */
function distance(x, y, z, out) {
  const { origin: o, dims: [nx, ny, nz], cell, field: F, skin } = this, u = (x - o[0]) / cell, v = (y - o[1]) / cell, w = (z - o[2]) / cell;
  const i = Math.floor(u), j = Math.floor(v), k = Math.floor(w); if (!(i >= 0 && j >= 0 && k >= 0 && i < nx - 1 && j < ny - 1 && k < nz - 1)) return false;
  const a = u - i, b = v - j, c = w - k, q = 4 * (i + nx * (j + ny * k)), sy = 4 * nx, sz = sy * ny;
  const w0 = (1 - a) * (1 - b) * (1 - c), w1 = a * (1 - b) * (1 - c), w2 = (1 - a) * b * (1 - c), w3 = a * b * (1 - c), w4 = (1 - a) * (1 - b) * c, w5 = a * (1 - b) * c, w6 = (1 - a) * b * c, w7 = a * b * c;
  const mix = (e) => w0 * F[q + e] + w1 * F[q + 4 + e] + w2 * F[q + sy + e] + w3 * F[q + sy + 4 + e] + w4 * F[q + sz + e] + w5 * F[q + sz + 4 + e] + w6 * F[q + sz + sy + e] + w7 * F[q + sz + sy + 4 + e];
  const gx = mix(0), gy = mix(1), gz = mix(2), l = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
  out[0] = mix(3) - skin; out[1] = gx / l; out[2] = gy / l; out[3] = gz / l;
  return true;
}

/* squared distance from a point to triangle t (Ericson, Real-Time Collision Detection, 5.1.5) */
export function pointTriangle2(px, py, pz, P, I, t) {
  const a = 3 * I[3 * t], b = 3 * I[3 * t + 1], c = 3 * I[3 * t + 2], ax = P[a], ay = P[a + 1], az = P[a + 2];
  const abx = P[b] - ax, aby = P[b + 1] - ay, abz = P[b + 2] - az, acx = P[c] - ax, acy = P[c + 1] - ay, acz = P[c + 2] - az, apx = px - ax, apy = py - ay, apz = pz - az;
  const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz, len = (s, r) => { const x = apx - s * abx - r * acx, y = apy - s * aby - r * acy, z = apz - s * abz - r * acz; return x * x + y * y + z * z; };
  if (d1 <= 0 && d2 <= 0) return len(0, 0);
  const bpx = apx - abx, bpy = apy - aby, bpz = apz - abz, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz; if (d3 >= 0 && d4 <= d3) return len(1, 0);
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return len(d1 / (d1 - d3), 0);
  const cpx = apx - acx, cpy = apy - acy, cpz = apz - acz, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz; if (d6 >= 0 && d5 <= d6) return len(0, 1);
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return len(0, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const s = (d4 - d3) / (d4 - d3 + (d5 - d6)); return len(1 - s, s); }
  const den = 1 / (va + vb + vc); return len(vb * den, vc * den);
}

/* ---------- bodies ---------- */
/* A shape turned on an axis: profile = [[along, radius], …], closed at both ends. axis 0, 1 or 2 is x, y or z. */
export function latheMesh(profile, { segments = 96, axis = 1, centre = [0, 0, 0] } = {}) {
  const positions = [], indices = [], u = (axis + 1) % 3, v = (axis + 2) % 3, put = (a, r, th) => { const p = [0, 0, 0]; p[axis] = a; p[u] = r * Math.cos(th); p[v] = r * Math.sin(th); positions.push(p[0] + centre[0], p[1] + centre[1], p[2] + centre[2]); };
  profile.forEach(([a, r]) => { for (let s = 0; s < segments; s++) put(a, r, (2 * Math.PI * s) / segments); });
  for (let q = 0; q < profile.length - 1; q++) for (let s = 0; s < segments; s++) { const n = (s + 1) % segments, a = q * segments + s, b = q * segments + n, c = a + segments, d = b + segments; indices.push(a, b, d, a, d, c); }
  const caps = [0, profile.length - 1].map((q) => { put(profile[q][0], 0, 0); return positions.length / 3 - 1; });
  for (let s = 0; s < segments; s++) { const n = (s + 1) % segments, e = (profile.length - 1) * segments; indices.push(caps[0], n, s, caps[1], e + s, e + n); }
  return { positions, indices };
}
export const cylinderMesh = ({ radius, length, segments = 128, axis = 0, centre }) => latheMesh([[-length / 2, radius], [length / 2, radius]], { segments, axis, centre });
/* a flat slab with its top through the origin, tipped by `slope` radians about z */
export function slabMesh({ width = 0.6, depth = 0.3, thick = 0.06, slope = 0 }) {
  const c = Math.cos(slope), s = Math.sin(slope), positions = [];
  for (const y of [-thick, 0]) for (const z of [-depth / 2, depth / 2]) for (const x of [-width / 2, width / 2]) positions.push(c * x - s * y, s * x + c * y, z);
  return { positions, indices: [0, 1, 3, 0, 3, 2, 4, 7, 5, 4, 6, 7, 0, 5, 1, 0, 4, 5, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3] };
}

/* Several closed meshes as one body: a torso and two arms, which overlap where they join. Counting crossings cannot tell
   inside from outside where two meshes overlap, so each keeps its own field and the nearest surface answers. In the crease
   between two of them the nearest surface changes from one step to the next and cloth pushed into it would never rest, so
   within `soft` of each other their distances and directions are blended: the way out of a crease is along its middle.
   For the JavaScript solver only: the GPU reads one field. */
export function joinColliders(parts, soft = 0.008) {
  if (parts.length === 1) return parts[0];
  const positions = [], indices = [], o = [0, 0, 0, 0], D = new Float64Array(4 * parts.length); for (const p of parts) { const at = positions.length / 3; for (const v of p.positions) positions.push(v); for (const i of p.indices) indices.push(i + at); }
  return { parts, positions, indices, skin: parts[0].skin, cell: parts[0].cell,
    distance(x, y, z, out) {
      let n = 0, best = Infinity; for (const p of parts) if (p.distance(x, y, z, o)) { D.set(o, 4 * n++); if (o[0] < best) best = o[0]; } if (!n) return false;
      let w = 0, d = 0, a = 0, b = 0, c = 0; for (let k = 0; k < n; k++) { const e = Math.exp((best - D[4 * k]) / soft); w += e; d += e * D[4 * k]; a += e * D[4 * k + 1]; b += e * D[4 * k + 2]; c += e * D[4 * k + 3]; }
      const l = Math.sqrt(a * a + b * b + c * c) || 1; out[0] = d / w - soft * Math.log(w); out[1] = a / l; out[2] = b / l; out[3] = c / l; return true;
    } };
}
