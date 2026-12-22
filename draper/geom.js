/* draper/geom.js — plane geometry for /draper. Pure: no DOM, no pattern format.

   A point is [x, y] in cm, y DOWN. A segment is an array of points: 2 = a straight line, 4 = a cubic Bezier.
   A chain is a list of segments, each starting where the last one ended. Angles are radians in this file and turn from
   +x towards +y (so clockwise on screen). */

export const EPS = 1e-9;
export const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
export const mul = (a, k) => [a[0] * k, a[1] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
export const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
export const len = (a) => Math.hypot(a[0], a[1]);
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
export const unit = (a) => { const l = len(a); return l > 0 ? [a[0] / l, a[1] / l] : [0, 0]; };
export const perp = (a) => [-a[1], a[0]];
export const angleOf = (a) => Math.atan2(a[1], a[0]);
/* Signed angle from direction a to direction b, in (-pi, pi]. */
export const angleBetween = (a, b) => Math.atan2(cross(a, b), dot(a, b));
export function rotate(p, c, ang) {
  const s = Math.sin(ang), k = Math.cos(ang), x = p[0] - c[0], y = p[1] - c[1];
  return [c[0] + x * k - y * s, c[1] + x * s + y * k];
}

/* ------------------------------------------------------------ segments */
export const isLine = (s) => s.length === 2;
export const segEnd = (s) => s[s.length - 1];
export const segReverse = (s) => s.slice().reverse();
export const segMap = (s, f) => s.map(f);

export function segPoint(s, t) {
  if (isLine(s)) return lerp(s[0], s[1], t);
  const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
  return [a * s[0][0] + b * s[1][0] + c * s[2][0] + d * s[3][0], a * s[0][1] + b * s[1][1] + c * s[2][1] + d * s[3][1]];
}
function segDeriv(s, t) {
  if (isLine(s)) return sub(s[1], s[0]);
  const u = 1 - t, a = 3 * u * u, b = 6 * u * t, c = 3 * t * t;
  const d1 = sub(s[1], s[0]), d2 = sub(s[2], s[1]), d3 = sub(s[3], s[2]);
  return [a * d1[0] + b * d2[0] + c * d3[0], a * d1[1] + b * d2[1] + c * d3[1]];
}
/* Unit tangent. A handle sitting on its end point has no derivative there, so the next control point decides. */
export function segTangent(s, t) {
  const d = segDeriv(s, t);
  if (len(d) > 1e-7) return unit(d);
  if (isLine(s)) return [0, 0];
  if (t <= 0.5) { for (let i = 1; i < 4; i++) if (dist(s[i], s[0]) > 1e-7) return unit(sub(s[i], s[0])); } else for (let i = 2; i >= 0; i--) if (dist(s[i], s[3]) > 1e-7) return unit(sub(s[3], s[i]));
  return [0, 0];
}

const GX = [0.0950125098376374, 0.2816035507792589, 0.4580167776572274, 0.6178762444026438, 0.7554044083550030, 0.8656312023878318, 0.9445750230732326, 0.9894009349916499];
const GW = [0.1894506104550685, 0.1826034150449236, 0.1691565193950025, 0.1495959888165767, 0.1246289712555339, 0.0951585116824928, 0.0622535239386479, 0.0271524594117541];
function gauss(s, a, b) {
  const m = (a + b) / 2, h = (b - a) / 2; let sum = 0;
  for (let i = 0; i < 8; i++) sum += GW[i] * (len(segDeriv(s, m + h * GX[i])) + len(segDeriv(s, m - h * GX[i])));
  return sum * h;
}
function lengthOn(s, a, b, whole = gauss(s, a, b), depth = 0) {
  const m = (a + b) / 2, l = gauss(s, a, m), r = gauss(s, m, b);
  if (depth > 12 || Math.abs(l + r - whole) < 1e-10) return l + r;
  return lengthOn(s, a, m, l, depth + 1) + lengthOn(s, m, b, r, depth + 1);
}
export const segLength = (s) => (isLine(s) ? dist(s[0], s[1]) : lengthOn(s, 0, 1));

/* The parameter at arc length d from the start. */
export function segParam(s, d) {
  const L = segLength(s);
  if (d <= 0 || L === 0) return 0;
  if (d >= L) return 1;
  if (isLine(s)) return d / L;
  let lo = 0, hi = 1, t = d / L;
  for (let i = 0; i < 60; i++) {
    const e = lengthOn(s, 0, t) - d;
    if (Math.abs(e) < 1e-11) break;
    if (e > 0) hi = t; else lo = t;
    const v = len(segDeriv(s, t)), n = v > 1e-9 ? t - e / v : -1;
    t = n > lo && n < hi ? n : (lo + hi) / 2;
  }
  return t;
}
export function segSplit(s, t) {
  if (isLine(s)) { const m = lerp(s[0], s[1], t); return [[s[0], m], [m, s[1]]]; }
  const a = lerp(s[0], s[1], t), b = lerp(s[1], s[2], t), c = lerp(s[2], s[3], t);
  const d = lerp(a, b, t), e = lerp(b, c, t), m = lerp(d, e, t);
  return [[s[0], a, d, m], [m, e, c, s[3]]];
}

/* Points along a segment, start included, end included, no chord further than tol from the curve. */
export function segFlatten(s, tol = 0.005) {
  if (isLine(s)) return [s[0], s[1]];
  const d1 = len(add(sub(s[0], mul(s[1], 2)), s[2])), d2 = len(add(sub(s[1], mul(s[2], 2)), s[3]));
  const n = Math.max(2, Math.min(400, Math.ceil(Math.sqrt((6 * Math.max(d1, d2)) / (8 * tol)))));
  const out = [];
  for (let i = 0; i <= n; i++) out.push(i === 0 ? s[0] : i === n ? s[3] : segPoint(s, i / n));
  return out;
}

/* ------------------------------------------------------------ chains */
export const chainLength = (c) => c.reduce((a, s) => a + segLength(s), 0);
export const chainReverse = (c) => c.map(segReverse).reverse();
export const chainStart = (c) => c[0][0];
export const chainEnd = (c) => segEnd(c[c.length - 1]);
export function chainFlatten(c, tol) {
  const out = [];
  for (const s of c) { const f = segFlatten(s, tol); if (out.length) f.shift(); out.push(...f); }
  return out;
}
export function chainAt(c, d) {
  let left = Math.max(0, d);
  for (let i = 0; i < c.length; i++) {
    const L = segLength(c[i]);
    if (left <= L || i === c.length - 1) { const t = segParam(c[i], Math.min(left, L)); return { i, t, point: segPoint(c[i], t), tangent: segTangent(c[i], t) }; }
    left -= L;
  }
  return null;
}
/* Split at arc length d: [before, after]. */
export function chainSplit(c, d) {
  const { i, t } = chainAt(c, d);
  const [a, b] = segSplit(c[i], t);
  const first = c.slice(0, i), second = c.slice(i + 1);
  if (t > 1e-9) first.push(a);
  if (t < 1 - 1e-9) second.unshift(b);
  return [first, second];
}
/* Arc length along the chain of the point nearest to p. */
export function chainNearest(c, p) {
  let best = { d: Infinity, at: 0 }, base = 0;
  for (const s of c) {
    const n = isLine(s) ? 1 : 64; let bt = 0, bd = Infinity;
    if (isLine(s)) { const v = sub(s[1], s[0]), L2 = dot(v, v); bt = L2 > 0 ? Math.max(0, Math.min(1, dot(sub(p, s[0]), v) / L2)) : 0; bd = dist(p, segPoint(s, bt)); } else {
      for (let i = 0; i <= n; i++) { const d = dist(p, segPoint(s, i / n)); if (d < bd) { bd = d; bt = i / n; } }
      let h = 1 / n;
      for (let k = 0; k < 40; k++) { for (const t of [bt - h, bt + h]) if (t >= 0 && t <= 1) { const d = dist(p, segPoint(s, t)); if (d < bd) { bd = d; bt = t; } } h /= 2; }
    }
    if (bd < best.d - 1e-12) best = { d: bd, at: base + (bt <= 0 ? 0 : isLine(s) ? bt * segLength(s) : lengthOn(s, 0, bt)), point: segPoint(s, bt) };
    base += segLength(s);
  }
  return best;
}
/* Arc lengths where the chain crosses the straight line through p and q (infinite, or only between them). */
export function chainCrossings(c, p, q, within = false) {
  const n = unit(perp(sub(q, p))), dir = sub(q, p), L2 = dot(dir, dir), side = (x) => dot(sub(x, p), n);
  const out = []; let base = 0;
  for (const s of c) {
    const N = isLine(s) ? 1 : 96; let t0 = 0, v0 = side(s[0]);
    for (let i = 1; i <= N; i++) {
      const t1 = i / N, v1 = side(segPoint(s, t1));
      if ((v0 <= 0 && v1 > 0) || (v0 > 0 && v1 <= 0)) {
        let a = t0, b = t1, va = v0;
        for (let k = 0; k < 60; k++) { const m = (a + b) / 2, vm = side(segPoint(s, m)); if ((va <= 0) === (vm <= 0)) { a = m; va = vm; } else b = m; }
        const t = (a + b) / 2, x = segPoint(s, t), u = dot(sub(x, p), dir) / L2;
        if (!within || (u > 1e-9 && u < 1 - 1e-9)) out.push({ at: base + (isLine(s) ? t * segLength(s) : lengthOn(s, 0, t)), point: x, u });
      }
      t0 = t1; v0 = v1;
    }
    base += segLength(s);
  }
  return out;
}

/* ------------------------------------------------------------ polygons */
/* Shoelace. Positive when the path runs clockwise ON SCREEN (y down). */
export function polyArea(p) { let a = 0; for (let i = 0; i < p.length; i++) a += cross(p[i], p[(i + 1) % p.length]); return a / 2; }
/* The same for a closed chain, exactly: the integrand along a cubic is a polynomial the 16-point rule sums without error. */
export function chainArea(c) {
  let a = 0;
  for (const s of c) { if (isLine(s)) { a += cross(s[0], s[1]) / 2; continue; } for (let i = 0; i < 8; i++) for (const t of [0.5 + GX[i] / 2, 0.5 - GX[i] / 2]) a += (GW[i] / 4) * cross(segPoint(s, t), segDeriv(s, t)); }
  return a;
}
export function polyCentroid(p) {
  let a = 0, x = 0, y = 0;
  for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length], k = cross(p[i], q); a += k; x += (p[i][0] + q[0]) * k; y += (p[i][1] + q[1]) * k; }
  return Math.abs(a) < 1e-12 ? p[0].slice() : [x / (3 * a), y / (3 * a)];
}
export function inPoly(p, pt) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[i], b = p[j];
    if ((a[1] > pt[1]) !== (b[1] > pt[1]) && pt[0] < ((b[0] - a[0]) * (pt[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
export function bounds(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}
/* Where the lines p+t*u and q+s*v meet, or null when parallel. */
export function lineMeet(p, u, q, v) { const k = cross(u, v); if (Math.abs(k) < 1e-9) return null; return add(p, mul(u, cross(sub(q, p), v) / k)); }
/* Proper crossing of two straight segments: { point, t, s } or null. Touching at an end does not count. */
export function segsCross(a, b, c, d, eps = 1e-9) {
  const u = sub(b, a), v = sub(d, c), k = cross(u, v);
  if (Math.abs(k) < 1e-12) return null;
  const w = sub(c, a), t = cross(w, v) / k, s = cross(w, u) / k;
  return t > eps && t < 1 - eps && s > eps && s < 1 - eps ? { point: add(a, mul(u, t)), t, s } : null;
}
export function selfCrossings(poly) {
  const n = poly.length, out = [];
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    const x = segsCross(poly[i], poly[(i + 1) % n], poly[j], poly[(j + 1) % n], 1e-7);
    if (x) out.push(x.point);
  }
  return out;
}

/* A circular arc as cubics. a0 -> a1 radians (either direction), at most a quarter turn each. */
export function arcChain(c, r, a0, a1) {
  const n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 2) - 1e-9)), h = (a1 - a0) / n, k = (4 / 3) * Math.tan(h / 4), out = [];
  const at = (a) => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];
  for (let i = 0; i < n; i++) {
    const a = a0 + h * i, b = a + h, p = at(a), q = at(b);
    out.push([p, [p[0] - k * r * Math.sin(a), p[1] + k * r * Math.cos(a)], [q[0] + k * r * Math.sin(b), q[1] - k * r * Math.cos(b)], q]);
  }
  return out;
}
