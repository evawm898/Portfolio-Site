/* draper/sim/mesh.js — flat pattern pieces into triangles.

   Pure: no DOM, no randomness, runs in Node, a worker and the page. Units are metres.

   A piece is an outline in pattern space: x runs across the cloth (weft / courses), y runs up it (warp / wales), before
   the grain angle is applied. Boundary points are placed along each side at the mesh edge length, so two sides that are
   to be sewn get matching points. The inside is a square grid along the threads, every square cut the same way, relaxed a
   little where it meets an edge, and triangulated (Delaunay).

   ALONG THE THREADS, because threads hardly stretch. Squares of a grid that runs with them can still slide into diamonds,
   as cloth does. Equal-sided triangles cannot, and a silk made of them would not hang lower than 50 % on the drape test
   where this one gets to 45. So give `spin` the piece's grain angle. The solver reads warp and weft from the pattern
   coordinates, never from the mesh, and works on any mesh; a mesh against the grain is only stiffer than it should be. */

/* ---------- Delaunay (Bowyer–Watson, points located by walking) ---------- */
const orient = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
function inCircle(ax, ay, bx, by, cx, cy, px, py) {
  const dx = ax - px, dy = ay - py, ex = bx - px, ey = by - py, fx = cx - px, fy = cy - py;
  const ap = dx * dx + dy * dy, bp = ex * ex + ey * ey, cp = fx * fx + fy * fy;
  return dx * (ey * cp - bp * fy) - dy * (ex * cp - bp * fx) + ap * (ex * fy - ey * fx) > 0;
}

/* xy: flat [x0, y0, x1, y1, …]. Returns counter-clockwise triangles as a flat index array. */
export function delaunay(xy) {
  const n = xy.length / 2;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < n; i++) { const x = xy[2 * i], y = xy[2 * i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const span = Math.max(x1 - x0, y1 - y0) || 1, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const P = new Float64Array(2 * n + 6); P.set(xy);
  P.set([cx - 1000 * span, cy - 1000 * span, cx + 1000 * span, cy - 1000 * span, cx, cy + 1000 * span], 2 * n);
  const V = [n, n + 1, n + 2], N = [-1, -1, -1], alive = [true];   // N[3t + k] is the neighbour opposite corner k
  const free = [], mark = [0]; let stamp = 0, last = 0;
  // Points go in a snake over a coarse grid, so each one is near the last and the walk is short.
  const cells = Math.max(1, Math.ceil(Math.sqrt(n / 4))), key = (i) => {
    const r = Math.min(cells - 1, Math.floor(((P[2 * i + 1] - y0) / span) * cells)), c = Math.min(cells - 1, Math.floor(((P[2 * i] - x0) / span) * cells));
    return r * cells + (r & 1 ? cells - 1 - c : c);
  };
  const order = Array.from({ length: n }, (_, i) => i).map((i) => [key(i), i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((e) => e[1]);
  for (const p of order) {
    const px = P[2 * p], py = P[2 * p + 1];
    let t = last, guard = 0;
    walk: while (guard++ < 1e5) {
      for (let k = 0; k < 3; k++) {
        const a = V[3 * t + (k + 1) % 3], b = V[3 * t + (k + 2) % 3];
        if (orient(P[2 * a], P[2 * a + 1], P[2 * b], P[2 * b + 1], px, py) < 0) { t = N[3 * t + k]; continue walk; }
      }
      break;
    }
    // the cavity: every triangle whose circumcircle holds the point
    stamp++; const stack = [t], cavity = [], rim = []; mark[t] = stamp;
    while (stack.length) {
      const c = stack.pop(); cavity.push(c);
      for (let k = 0; k < 3; k++) {
        const o = N[3 * c + k], a = V[3 * c + (k + 1) % 3], b = V[3 * c + (k + 2) % 3];
        if (o >= 0 && mark[o] === stamp) continue;
        if (o >= 0) { const [i, j, l] = [V[3 * o], V[3 * o + 1], V[3 * o + 2]];
          if (inCircle(P[2 * i], P[2 * i + 1], P[2 * j], P[2 * j + 1], P[2 * l], P[2 * l + 1], px, py)) { mark[o] = stamp; stack.push(o); continue; } }
        rim.push(a, b, o, c);
      }
    }
    const inCavity = new Set(cavity), startAt = new Map(), endAt = new Map(), made = [];
    for (const c of cavity) { alive[c] = false; free.push(c); }
    for (let r = 0; r < rim.length; r += 4) {
      const a = rim[r], b = rim[r + 1], o = rim[r + 2];
      if (o >= 0 && inCavity.has(o)) continue;              // marked after this edge was recorded: it is inside
      const id = free.length ? free.pop() : alive.length;
      alive[id] = true; mark[id] = 0; V[3 * id] = a; V[3 * id + 1] = b; V[3 * id + 2] = p; N[3 * id + 2] = o;
      if (o >= 0) for (let k = 0; k < 3; k++) { const q = V[3 * o + (k + 1) % 3], s = V[3 * o + (k + 2) % 3]; if (q === b && s === a) N[3 * o + k] = id; }
      startAt.set(a, id); endAt.set(b, id); made.push(id);
    }
    for (const id of made) { N[3 * id] = startAt.get(V[3 * id + 1]); N[3 * id + 1] = endAt.get(V[3 * id]); }
    last = made[0];
  }
  const out = [];
  for (let t = 0; t < alive.length; t++) if (alive[t] && V[3 * t] < n && V[3 * t + 1] < n && V[3 * t + 2] < n) out.push(V[3 * t], V[3 * t + 1], V[3 * t + 2]);
  return out;
}

/* ---------- outlines ---------- */
export function insidePolygon(poly, x, y) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
export const polygonArea = (poly) => poly.reduce((s, [x, y], i) => { const [u, v] = poly[(i + 1) % poly.length]; return s + x * v - u * y; }, 0) / 2;
function distToLoop(loop, x, y) {
  let best = Infinity;
  for (let i = 0; i < loop.length; i++) {
    const [ax, ay] = loop[i], [bx, by] = loop[(i + 1) % loop.length], dx = bx - ax, dy = by - ay;
    let t = ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1); t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ex = ax + t * dx - x, ey = ay + t * dy - y, d = ex * ex + ey * ey; if (d < best) best = d;
  }
  return Math.sqrt(best);
}

/* The circle as an already-sampled outline: points a mesh edge apart. */
export function circleLoop(radius, h, cx = 0, cy = 0) {
  const n = Math.max(12, Math.round((2 * Math.PI * radius) / h));
  return Array.from({ length: n }, (_, i) => [cx + radius * Math.cos((2 * Math.PI * i) / n), cy + radius * Math.sin((2 * Math.PI * i) / n)]);
}
export const rectOutline = (w, l, x = 0, y = 0) => [[x, y], [x + w, y], [x + w, y + l], [x, y + l]];

/* One piece.
     outline   corners, counter-clockwise; each side is cut into round(length / h) edges
     sampled   true: the outline's points ARE the boundary points (a circle)
     loops     closed lines inside the piece that must carry mesh points (the edge of a support disc)
     h         mesh edge length
     spin      rotation of the inside grid, radians. Give it the piece's grain angle (see the top of this file)
     shift     slides the inside grid by a share of an edge, [across, along]: another mesh of the same piece
   Returns { n, X (flat xy), tris, loop (boundary vertex ids in order), sides (per outline side, ids corner to corner),
             loops (ids per inner loop), h }. */
export function meshPiece({ outline, sampled = false, loops = [], h, spin = 0, shift = [0, 0] }) {
  const ccw = polygonArea(outline) > 0 ? outline : outline.slice().reverse();
  const pts = [], sides = [];
  if (sampled) { for (const p of ccw) pts.push(p); sides.push(ccw.map((_, i) => i).concat(0)); }
  else {
    ccw.forEach((a, k) => {
      const b = ccw[(k + 1) % ccw.length], m = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / h)), ids = [];
      for (let i = 0; i < m; i++) { ids.push(pts.length); pts.push([a[0] + ((b[0] - a[0]) * i) / m, a[1] + ((b[1] - a[1]) * i) / m]); }
      sides.push(ids);
    });
    sides.forEach((ids, k) => ids.push(sides[(k + 1) % sides.length][0]));
  }
  const nLoop = pts.length, boundary = pts.slice();
  const inner = loops.map((line) => line.map((p) => { pts.push(p); return pts.length - 1; }));
  const fixed = pts.length;
  // the inside: a square grid, kept clear of every line that already has points on it
  const xs = ccw.map((p) => p[0]), ys = ccw.map((p) => p[1]), mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2;
  const c = Math.cos(spin), s = Math.sin(spin), reach = Math.ceil(Math.hypot(Math.max(...xs) - mx, Math.max(...ys) - my) / h) + 2, loose = [];
  for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) {
    const u = (i + shift[0]) * h, v = (j + shift[1]) * h, x = mx + c * u - s * v, y = my + s * u + c * v; if (!insidePolygon(boundary, x, y)) continue;
    const gap = Math.min(distToLoop(boundary, x, y), ...loops.map((line) => distToLoop(line, x, y))); if (gap < 0.62 * h) continue;
    pts.push([x, y]); loose.push(gap < 2 * h);
  }
  const n = pts.length, X = new Float64Array(2 * n);
  pts.forEach(([x, y], i) => { X[2 * i] = x; X[2 * i + 1] = y; });
  // Each square has its four corners on one circle, so either diagonal would do. Leaning the sheet a thousandth picks the same one in all of them; the mesh keeps X.
  const lean = [-1e-3 * Math.sin(2 * spin), 1e-3 * Math.cos(2 * spin)];
  const triangulate = () => {
    const J = new Float64Array(2 * n); for (let i = 0; i < n; i++) { const x = X[2 * i], y = X[2 * i + 1]; J[2 * i] = x + lean[0] * x + lean[1] * y; J[2 * i + 1] = y + lean[1] * x - lean[0] * y; }
    const all = delaunay(J), keep = [];
    for (let t = 0; t < all.length; t += 3) {
      const [i, j, k] = [all[t], all[t + 1], all[t + 2]];
      const gx = (X[2 * i] + X[2 * j] + X[2 * k]) / 3, gy = (X[2 * i + 1] + X[2 * j + 1] + X[2 * k + 1]) / 3;
      const area = orient(X[2 * i], X[2 * i + 1], X[2 * j], X[2 * j + 1], X[2 * k], X[2 * k + 1]);
      if (area > 1e-6 * h * h && (i >= nLoop || j >= nLoop || k >= nLoop || insidePolygon(boundary, gx, gy))) keep.push(i, j, k);      // only a triangle spanning the outline can lie outside it
    }
    return keep;
  };
  let tris = triangulate();
  for (let r = 0; r < 6; r++) {           // move the points near an edge to the middle of their neighbours: evens out the ring there and leaves the grid alone
    const sx = new Float64Array(n), sy = new Float64Array(n), w = new Float64Array(n);
    for (let t = 0; t < tris.length; t += 3) for (let k = 0; k < 3; k++) { const a = tris[t + k], b = tris[t + (k + 1) % 3]; sx[a] += X[2 * b]; sy[a] += X[2 * b + 1]; w[a]++; sx[b] += X[2 * a]; sy[b] += X[2 * a + 1]; w[b]++; }
    for (let i = fixed; i < n; i++) if (loose[i - fixed] && w[i]) { X[2 * i] = sx[i] / w[i]; X[2 * i + 1] = sy[i] / w[i]; }
    if (r % 2 === 1) tris = triangulate();
  }
  return { n, X, tris: Uint32Array.from(tris), loop: Uint32Array.from({ length: nLoop }, (_, i) => i), sides, loops: inner, h };
}

/* Mesh facts a test can hold it to. */
export function meshStats({ X, tris, n }) {
  let area = 0, minAngle = 180, sum = 0, count = 0;
  const at = (i) => [X[2 * i], X[2 * i + 1]];
  for (let t = 0; t < tris.length; t += 3) {
    const p = [at(tris[t]), at(tris[t + 1]), at(tris[t + 2])];
    area += orient(...p[0], ...p[1], ...p[2]) / 2;
    for (let k = 0; k < 3; k++) {
      const a = p[k], b = p[(k + 1) % 3], c = p[(k + 2) % 3], u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - a[0], c[1] - a[1]];
      minAngle = Math.min(minAngle, (Math.acos((u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v))) * 180) / Math.PI);
      sum += Math.hypot(...u); count++;
    }
  }
  return { n, triangles: tris.length / 3, area, minAngle, meanEdge: sum / count };
}
