/* bug-cdt.js — constrained Delaunay triangulation of a polygon with holes.

   loops[0] is the outer loop, CCW; the rest are holes, either way round. Every
   loop vertex is kept, every loop edge is an edge of the result, and no vertex
   is added but the caller's own `inner` points, which must lie in the material —
   what a conforming slab needs. Returns point triples, CCW.

   Why it exists: the venation frame ear-clips one cell with one hole at a time
   (bridgeHoles + triangulateCell in bug-geometry.js). A cutout wing is ONE cell
   with some thirty holes, and bridging them all into one polygon left the ear
   clipper with garbage triangles across the holes.

   Incremental insertion with Lawson flips, then flips to recover the constraints
   (Sloan 1993), then Delaunay again away from them. Pure, no DOM. */

const orient = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const inCircle = (a, b, c, d) => {
  const ax = a[0] - d[0], ay = a[1] - d[1], bx = b[0] - d[0], by = b[1] - d[1], cx = c[0] - d[0], cy = c[1] - d[1];
  return (ax * ax + ay * ay) * (bx * cy - cx * by) - (bx * bx + by * by) * (ax * cy - cx * ay) + (cx * cx + cy * cy) * (ax * by - bx * ay);
};
const inLoop = (p, L) => {
  let c = false;
  for (let i = 0, j = L.length - 1; i < L.length; j = i++) {
    const a = L[i], b = L[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
};

export function cdt(loops, inner = []) {
  // one vertex per coordinate; the loop edges as index pairs
  const P = [], fixedEdges = [], idOf = new Map();
  for (const L of loops) {
    const ids = L.map((q) => { const k = `${q[0]},${q[1]}`; let i = idOf.get(k); if (i === undefined) { i = P.length; P.push(q); idOf.set(k, i); } return i; });
    ids.forEach((a, i) => { const b = ids[(i + 1) % ids.length]; if (a !== b) fixedEdges.push([a, b]); });
  }
  for (const q of inner) { const k = `${q[0]},${q[1]}`; if (!idOf.has(k)) { idOf.set(k, P.length); P.push(q); } }
  const n = P.length;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const q of P) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
  const far = Math.max(x1 - x0, y1 - y0) * 1000, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  P.push([mx - far, my - far * 0.9], [mx + far * 1.1, my - far], [mx, my + far]);

  // triangles, and the triangle that carries each directed edge
  const T = [], own = new Map(), K = (a, b) => a * (n + 3) + b;
  const put = (i) => { const [a, b, c] = T[i]; own.set(K(a, b), i); own.set(K(b, c), i); own.set(K(c, a), i); };
  const drop = (i) => { const [a, b, c] = T[i]; for (const k of [K(a, b), K(b, c), K(c, a)]) if (own.get(k) === i) own.delete(k); T[i] = null; };
  T.push([n, n + 1, n + 2]); put(0);

  let last = 0;
  const locate = (q) => {
    let t = last;
    for (let guard = 0; guard < T.length + 10; guard++) {     // walk toward q
      const [a, b, c] = T[t];
      const go = orient(P[a], P[b], q) < 0 ? own.get(K(b, a)) : orient(P[b], P[c], q) < 0 ? own.get(K(c, b)) : orient(P[c], P[a], q) < 0 ? own.get(K(a, c)) : undefined;
      if (go === undefined) return t;
      t = go;
    }
    for (let i = 0; i < T.length; i++) if (T[i]) { const [a, b, c] = T[i]; if (orient(P[a], P[b], q) >= 0 && orient(P[b], P[c], q) >= 0 && orient(P[c], P[a], q) >= 0) return i; }
    throw new Error('cdt: a point is in no triangle');
  };
  // inserted in 2-unit columns, alternately up and down, so each walk is short
  const column = (i) => Math.floor((P[i][0] - x0) / 2);
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => column(a) - column(b) || (column(a) % 2 ? P[b][1] - P[a][1] : P[a][1] - P[b][1]) || a - b);
  const flip = (u, w) => {
    const t = own.get(K(u, w)), o = own.get(K(w, u));
    if (t === undefined || o === undefined) return null;
    const x = T[t].find((v) => v !== u && v !== w), y = T[o].find((v) => v !== u && v !== w);
    if (!(orient(P[y], P[w], P[x]) > 0 && orient(P[x], P[u], P[y]) > 0)) return null;
    drop(t); drop(o); T[t] = [x, u, y]; T[o] = [y, w, x]; put(t); put(o);
    return [x, y];
  };
  // each point splits the triangle it is in (or the two that share the edge it
  // is on) and edges are flipped until Delaunay: every step keeps a valid
  // triangulation whatever rounding does to the circle test, which on points
  // that lie on common circles and lines is most of the time. (Bowyer–Watson's
  // cavity does not: it lost edges on the first wing with a rounded rim.)
  for (const v of order) {
    const q = P[v], t = locate(q), [a, b, c] = T[t], todo = [];
    const on = [[a, b, c], [b, c, a], [c, a, b]].find(([u, w]) => !(orient(P[u], P[w], q) > 0) && own.has(K(w, u)));
    if (on) {
      const [u, w, x] = on, o = own.get(K(w, u)), y = T[o].find((k) => k !== u && k !== w);
      drop(t); drop(o);
      T[t] = [v, w, x]; T[o] = [v, x, u]; put(t); put(o);
      T.push([v, u, y]); put(T.length - 1); T.push([v, y, w]); put(T.length - 1);
      todo.push([w, x], [x, u], [u, y], [y, w]);
    } else {
      drop(t); T[t] = [v, a, b]; put(t);
      T.push([v, b, c]); put(T.length - 1); T.push([v, c, a]); put(T.length - 1);
      todo.push([a, b], [b, c], [c, a]);
    }
    last = t;
    for (let guard = 0; todo.length && guard < 10000; guard++) {
      const [u, w] = todo.pop(), o = own.get(K(w, u));
      if (o === undefined) continue;
      const y = T[o].find((k) => k !== u && k !== w);
      if (inCircle(P[u], P[w], q, P[y]) > 1e-12 && flip(u, w)) todo.push([u, y], [y, w]);
    }
  }

  // recover each loop edge by flipping the edges that cross it
  const crosses = (a, b, c, d) => orient(P[a], P[b], P[c]) * orient(P[a], P[b], P[d]) < 0 && orient(P[c], P[d], P[a]) * orient(P[c], P[d], P[b]) < 0;
  const fixed = new Set(); for (const [a, b] of fixedEdges) { fixed.add(K(a, b)); fixed.add(K(b, a)); }
  for (const [a, b] of fixedEdges) {
    if (own.has(K(a, b)) || own.has(K(b, a))) continue;
    const queue = [];
    for (const t of T) if (t) for (let e = 0; e < 3; e++) { const u = t[e], w = t[(e + 1) % 3]; if (u < w && u !== a && u !== b && w !== a && w !== b && crosses(a, b, u, w)) queue.push([u, w]); }
    for (let guard = 0; queue.length && guard < 20000; guard++) {
      const [u, w] = queue.shift(), r = flip(u, w);
      if (!r) { queue.push([u, w]); continue; }
      const [x, y] = r;
      if (x !== a && x !== b && y !== a && y !== b && crosses(a, b, x, y)) queue.push([x, y]);
    }
    if (!(own.has(K(a, b)) || own.has(K(b, a)))) throw new Error('cdt: a loop edge could not be recovered');
  }
  for (let pass = 0, moved = 1; pass < 30 && moved; pass++) {
    moved = 0;
    for (let i = 0; i < T.length; i++) {
      const t = T[i]; if (!t) continue;
      for (let e = 0; e < 3; e++) {
        const u = t[e], w = t[(e + 1) % 3];
        if (fixed.has(K(u, w))) continue;
        const o = own.get(K(w, u)); if (o === undefined) continue;
        const y = T[o].find((v) => v !== u && v !== w);
        if (inCircle(P[u], P[w], P[t[(e + 2) % 3]], P[y]) > 1e-9 && flip(u, w)) { moved++; break; }
      }
    }
  }

  // the material: flood between loop edges, each region judged by one point of its largest triangle
  const seen = new Uint8Array(T.length), out = [];
  for (let s = 0; s < T.length; s++) {
    if (!T[s] || seen[s]) continue;
    const region = [], stack = [s]; seen[s] = 1;
    let outside = false;
    while (stack.length) {
      const i = stack.pop(), t = T[i]; region.push(i);
      if (t[0] >= n || t[1] >= n || t[2] >= n) outside = true;
      for (let e = 0; e < 3; e++) { const u = t[e], w = t[(e + 1) % 3]; if (fixed.has(K(u, w))) continue; const o = own.get(K(w, u)); if (o !== undefined && !seen[o]) { seen[o] = 1; stack.push(o); } }
    }
    if (outside) continue;
    let best = region[0], area = -1;
    for (const i of region) { const [a, b, c] = T[i], A = orient(P[a], P[b], P[c]); if (A > area) { area = A; best = i; } }
    const [a, b, c] = T[best], g = [(P[a][0] + P[b][0] + P[c][0]) / 3, (P[a][1] + P[b][1] + P[c][1]) / 3];
    if (!inLoop(g, loops[0]) || loops.slice(1).some((L) => inLoop(g, L))) continue;
    for (const i of region) out.push(T[i].map((v) => P[v]));
  }
  return out;
}
