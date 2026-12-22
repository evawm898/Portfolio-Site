/* draper/sim/crossings.js — how often does the cloth pass through itself? The judge of self-collision (self.js), so it
   shares no code with it. Pure: no DOM.

   Two triangles that cut each other always have an edge of one through the inside of the other. So: every edge against
   every triangle it shares no point with. Touching counts as crossing. */

/* The edges and triangles of a cloth, as point numbers. Built once per cloth. */
export function surfaceOf({ faces, point, S = [] }) {
  const tri = Uint32Array.from(faces, (v) => point[v]), seen = new Map(), edge = []; let far = 0; for (const p of tri) far = Math.max(far, p + 1);
  for (let t = 0; t < tri.length; t += 3) for (let k = 0; k < 3; k++) { const a = tri[t + k], b = tri[t + (k + 1) % 3], key = Math.min(a, b) * far + Math.max(a, b); if (!seen.has(key)) { seen.set(key, edge.length / 2); edge.push(a, b); } }
  const tied = new Set(); for (const { v: [p, a, b] } of S) for (const q of [a, b]) { tied.add(p * far + q); tied.add(q * far + p); }        // an eased seam: its two edges lie on each other
  return { tri, edge: Uint32Array.from(edge), tied, far };
}

const volume = (x, a, b, c, d) => {
  const ax = x[a] - x[d], ay = x[a + 1] - x[d + 1], az = x[a + 2] - x[d + 2], bx = x[b] - x[d], by = x[b + 1] - x[d + 1], bz = x[b + 2] - x[d + 2], cx = x[c] - x[d], cy = x[c + 1] - x[d + 1], cz = x[c + 2] - x[d + 2];
  return ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
};
/* does the segment p–q meet the triangle a, b, c? All given as 3 × point number. When the five points lie in one plane every
   volume is nothing but rounding, and the question is asked again in that plane. */
export function cuts(x, p, q, a, b, c) {
  const s = volume(x, a, b, c, p), t = volume(x, a, b, c, q), u = volume(x, p, q, a, b), v = volume(x, p, q, b, c), w = volume(x, p, q, c, a);
  let size = 0; for (const i of [q, a, b, c]) for (let d = 0; d < 3; d++) size = Math.max(size, Math.abs(x[i + d] - x[p + d])); const nil = 1e-13 * size ** 3;
  if (Math.abs(u) <= nil && Math.abs(v) <= nil && Math.abs(w) <= nil) return Math.abs(s) <= nil && Math.abs(t) <= nil && inPlane(x, p, q, a, b, c);
  if ((s > 0 && t > 0) || (s < 0 && t < 0)) return false;
  return (u >= 0 && v >= 0 && w >= 0) || (u <= 0 && v <= 0 && w <= 0);
}
function inPlane(x, p, q, a, b, c) {
  const e = [0, 1, 2].map((d) => x[b + d] - x[a + d]), f = [0, 1, 2].map((d) => x[c + d] - x[a + d]), n = [0, 1, 2].map((d) => Math.abs(e[(d + 1) % 3] * f[(d + 2) % 3] - e[(d + 2) % 3] * f[(d + 1) % 3])), k = n.indexOf(Math.max(...n)), [i, j] = [(k + 1) % 3, (k + 2) % 3];
  const side = (o, r, s) => (x[r + i] - x[o + i]) * (x[s + j] - x[o + j]) - (x[r + j] - x[o + j]) * (x[s + i] - x[o + i]), within = (o) => { const s = [side(a, b, o), side(b, c, o), side(c, a, o)]; return s.every((v) => v >= 0) || s.every((v) => v <= 0); };
  const meet = (r, s) => { const g = side(p, q, r), h = side(p, q, s), l = side(r, s, p), m = side(r, s, q); return g * h < 0 && l * m < 0; };
  return within(p) || within(q) || meet(a, b) || meet(b, c) || meet(c, a);
}

/* where on the edge the two meet */
export function meetingPoint(x, [p, q], [a, b, c]) { const s = volume(x, 3 * a, 3 * b, 3 * c, 3 * p), t = volume(x, 3 * a, 3 * b, 3 * c, 3 * q), f = s === t ? 0.5 : s / (s - t); return [0, 1, 2].map((d) => (1 - f) * x[3 * p + d] + f * x[3 * q + d]); }

/* The number of edge–triangle crossings at x. where: an array to fill with [edge's points, triangle's points]. */
export function crossings(surface, x, where = null) {
  const { tri, edge, tied, far } = surface, nt = tri.length / 3, ne = edge.length / 2; let long = 0; for (let e = 0; e < ne; e++) { const a = 3 * edge[2 * e], b = 3 * edge[2 * e + 1]; long += Math.hypot(x[a] - x[b], x[a + 1] - x[b + 1], x[a + 2] - x[b + 2]) / ne; }
  const size = 1.5 * long, cell = new Map(), key = (i, j, k) => ((i + 8192) * 16384 + (j + 8192)) * 16384 + (k + 8192), span = (ids, f) => { const r = [0, 1, 2].map((d) => { let lo = Infinity, hi = -Infinity; for (const p of ids) { const v = x[3 * p + d]; if (v < lo) lo = v; if (v > hi) hi = v; } return [Math.floor(lo / size), Math.floor(hi / size)]; }); for (let i = r[0][0]; i <= r[0][1]; i++) for (let j = r[1][0]; j <= r[1][1]; j++) for (let k = r[2][0]; k <= r[2][1]; k++) f(key(i, j, k)); };
  for (let t = 0; t < nt; t++) span([tri[3 * t], tri[3 * t + 1], tri[3 * t + 2]], (c) => { const l = cell.get(c); if (l) l.push(t); else cell.set(c, [t]); });
  let count = 0; const met = new Set();
  for (let e = 0; e < ne; e++) {
    const p = edge[2 * e], q = edge[2 * e + 1]; met.clear();
    span([p, q], (at) => { for (const t of cell.get(at) ?? []) {
      if (met.has(t)) continue; met.add(t); const a = tri[3 * t], b = tri[3 * t + 1], c = tri[3 * t + 2]; if (a === p || b === p || c === p || a === q || b === q || c === q) continue;
      if (tied.size && [p, q].some((i) => [a, b, c].some((j) => tied.has(i * far + j)))) continue;
      if (cuts(x, 3 * p, 3 * q, 3 * a, 3 * b, 3 * c)) { count++; if (where) where.push([[p, q], [a, b, c]]); }
    } });
  }
  return count;
}
