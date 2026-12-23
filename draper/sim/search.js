/* draper/sim/search.js — which parts of a cloth could touch in the next moment? Used by self.js. Pure: no DOM.

   Cloth is mostly neighbours. Every edge has some twenty others within reach that it will never touch, because the cloth
   between them is not folded, and asking them one by one was nine tenths of the work. So the cloth is cut into TILES of
   about a dozen triangles and whole tiles are asked first:
     far apart    two tiles that miss each other along some direction have nothing to do with each other;
     not folded   nor have two neighbours in a stretch of cloth that is nowhere near folded onto itself.
   What is left is looked at edge by edge and point by point.

   FAR APART. Ten directions are tried: x, y, z, the six diagonals between two of them and one between all three. Along each, a
   point's range is the path it is expected to take and a little either side; an edge's, a triangle's or a tile's goes from
   the least of its points to the greatest. A range end is a whole number under 2¹⁵, two to a word with a spare bit above
   each, so that one subtraction compares two at once and nothing has to branch (`meet`): four times faster than one by one.

   NOT FOLDED. Take a convex part W of the flat piece, F = ∂x/∂(flat) on each of its triangles (3 × 2), and one plane frame Q (3 × 2,
   orthonormal). If dᵀQᵀF d ≥ c for every direction d on every triangle, then two points that lie L apart in the flat piece
   are at least c L apart in space: add up F d along the straight line between them, and look only at the part along Q d. Two
   parts of a mesh that share no point are never closer in the flat piece than the lowest triangle is high. So nothing in W
   can come nearer than c × that height.
     QᵀF = m I + k J + a symmetric part of size r without a trace (J turns by 90°), and the least dᵀQᵀF d is m − r. At a corner that
     points into the piece the line has to bend round it; if it bends by no more than e in all, m − |k| tan e − r / cos e.
   Every tile, and every two neighbouring tiles, has such a WINDOW on the piece: the rectangle around it in the flat. */

const TILE = 12, BEND = 0.35, TAN = Math.tan(BEND), SEC = 1 / Math.cos(BEND), LOSS = (1 + TAN + SEC) / Math.SQRT2;      // LOSS: how much c can fall per unit that F changes
const MOST_CELLS = 1 << 17, WIDE = 10, H = 0x80008000 | 0, { max, min, sqrt, floor, ceil, abs, hypot } = Math;      // WIDE: words per thing, five of lows and five of highs; H: the spare bits, which highs carry set

export class Search {
  constructor({ n, point, faces, pieces, start, S = [] }) {
    const nt = this.nt = faces.length / 3, flat = new Float64Array(2 * point.length); pieces.forEach(({ mesh }, k) => flat.set(mesh.X, 2 * start[k])); this.n = n;
    // tiles: each piece halved across its longer side until a dozen triangles are left
    const order = [], tileAt = [0], mid = (t, d) => flat[2 * faces[3 * t] + d] + flat[2 * faces[3 * t + 1] + d] + flat[2 * faces[3 * t + 2] + d];
    const halve = (list) => {
      if (list.length <= TILE) { for (const t of list) order.push(t); tileAt.push(order.length); return; } const wide = [0, 1].map((d) => { let lo = Infinity, hi = -Infinity; for (const t of list) { const c = mid(t, d); lo = min(lo, c); hi = max(hi, c); } return hi - lo; }), d = wide[0] > wide[1] ? 0 : 1;
      list.sort((a, b) => mid(a, d) - mid(b, d)); const half = list.length >> 1; halve(list.slice(0, half)); halve(list.slice(half));
    };
    let t0 = 0; for (const { mesh } of pieces) { const many = mesh.tris.length / 3; halve(Array.from({ length: many }, (_, i) => t0 + i)); t0 += many; }
    const count = this.count = tileAt.length - 1, spot = Uint32Array.from({ length: 3 * nt }, (_, q) => faces[3 * order[floor(q / 3)] + (q % 3)]); this.tileAt = Uint32Array.from(tileAt); this.tri = spot.map((v) => point[v]);
    // what each tile has: edges and points of its own (every one belongs to a single tile), and all the points it touches
    const { tri } = this, edge = [], edgeAt = [0], own = [], ownAt = [0], all = [], allAt = [0], seen = new Set(), had = new Uint8Array(n);
    for (let k = 0; k < count; k++) {
      const mine = new Set(); for (let q = 3 * tileAt[k]; q < 3 * tileAt[k + 1]; q++) { const a = tri[q], b = tri[q % 3 === 2 ? q - 2 : q + 1], key = min(a, b) * n + max(a, b); if (!seen.has(key)) { seen.add(key); edge.push(a, b); } if (!had[a]) { had[a] = 1; own.push(a); } mine.add(a); }
      all.push(...mine); edgeAt.push(edge.length / 2); ownAt.push(own.length); allAt.push(all.length);
    }
    this.edge = Uint32Array.from(edge); this.edgeAt = Uint32Array.from(edgeAt); this.own = Uint32Array.from(own); this.ownAt = Uint32Array.from(ownAt); this.all = Uint32Array.from(all); this.allAt = Uint32Array.from(allAt); this.ne = edge.length / 2;
    this.tied = null; if (S.length) { this.tied = new Set(); for (const { v: [p, ...on] } of S) for (const q of on) { this.tied.add(p * n + q); this.tied.add(q * n + p); } }      // the two edges of an eased seam lie on each other: never a pair
    this.windows(flat, spot);
    this.P = new Int32Array(WIDE * n); this.T = new Int32Array(WIDE * nt); this.E = new Int32Array(WIDE * this.ne); this.K = new Int32Array(WIDE * count); this.cells = new Int32Array(6 * count);
    this.F = new Float64Array(6 * nt); this.loss = new Float64Array(nt); this.even = new Uint8Array(this.winOf.length); this.mean = new Float64Array(6 * count); this.ready = new Uint32Array(count); this.skip = new Uint32Array(count); this.turn = 0; this.first = new Int32Array(1); this.item = new Int32Array(1); this.listA = new Uint32Array(3 * TILE); this.listB = new Uint32Array(3 * TILE);
  }

  /* The windows. win: the triangles each holds; low: how low the lowest of them is; winOf: its tile, and the later neighbour or
     the tile itself. Where the piece bends inward too much there is none, and those tiles are always looked into. */
  windows(flat, spot) {
    const { nt, count, tileAt } = this, across = new Int32Array(3 * nt).fill(-1), side = new Map(), N = flat.length / 2, X = (v) => flat[2 * v], Y = (v) => flat[2 * v + 1]; this.inv = new Float64Array(4 * nt); const height = new Float64Array(nt), angle = new Float64Array(N), tileOf = new Uint32Array(nt); let long = 0;
    for (let k = 0; k < count; k++) tileOf.fill(k, tileAt[k], tileAt[k + 1]);
    for (let q = 0; q < nt; q++) {
      const [a, b, c] = [spot[3 * q], spot[3 * q + 1], spot[3 * q + 2]], ax = X(b) - X(a), ay = Y(b) - Y(a), bx = X(c) - X(a), by = Y(c) - Y(a), det = ax * by - bx * ay, la = hypot(ax, ay), lb = hypot(bx, by), lc = hypot(bx - ax, by - ay); this.inv.set([by / det, -ay / det, -bx / det, ax / det], 4 * q); height[q] = abs(det) / max(la, lb, lc); long += (la + lb + lc) / (3 * nt);
      for (let e = 0; e < 3; e++) { const i = spot[3 * q + e], j = spot[3 * q + (e + 1) % 3], l = spot[3 * q + (e + 2) % 3], key = min(i, j) * N + max(i, j), o = side.get(key); if (o === undefined) side.set(key, 3 * q + e); else { across[3 * q + e] = floor(o / 3); across[o] = q; } angle[i] += Math.acos(max(-1, min(1, ((X(j) - X(i)) * (X(l) - X(i)) + (Y(j) - Y(i)) * (Y(l) - Y(i))) / (hypot(X(j) - X(i), Y(j) - Y(i)) * hypot(X(l) - X(i), Y(l) - Y(i)))))); }
    }
    this.long = long; const rim = new Uint8Array(N); for (let q = 0; q < 3 * nt; q++) if (across[q] < 0) rim[spot[q]] = rim[spot[q % 3 === 2 ? q - 2 : q + 1]] = 1;
    // neighbours: tiles that share a mesh point of the same piece
    const near = Array.from({ length: count }, (_, k) => new Set([k])), at = Array.from({ length: N }, () => new Set()); for (let q = 0; q < 3 * nt; q++) at[spot[q]].add(tileOf[floor(q / 3)]); for (const set of at) for (const k of set) for (const o of set) if (o > k) near[k].add(o);
    const box = Array.from({ length: count }, (_, k) => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (let q = 3 * tileAt[k]; q < 3 * tileAt[k + 1]; q++) { const x = X(spot[q]), y = Y(spot[q]); b[0] = min(b[0], x); b[1] = min(b[1], y); b[2] = max(b[2], x); b[3] = max(b[3], y); } return b; });
    const win = [], winAt = [0], winOf = [], low = [], from = [0], got = new Uint32Array(nt), met = new Uint32Array(N); let turn = 0;
    for (let k = 0; k < count; k++) {
      for (const o of near[k]) {
        const x0 = min(box[k][0], box[o][0]), y0 = min(box[k][1], box[o][1]), x1 = max(box[k][2], box[o][2]), y1 = max(box[k][3], box[o][3]), passes = (a, b) => {                // does the edge a–b pass through the rectangle?
          if (max(X(a), X(b)) <= x0 || min(X(a), X(b)) >= x1 || max(Y(a), Y(b)) <= y0 || min(Y(a), Y(b)) >= y1) return false; const nx = Y(b) - Y(a), ny = X(a) - X(b), c = nx * X(a) + ny * Y(a), s = [nx * x0 + ny * y0, nx * x1 + ny * y0, nx * x0 + ny * y1, nx * x1 + ny * y1]; return min(...s) < c && max(...s) > c; };
        const list = [tileAt[k]]; got[tileAt[k]] = ++turn; for (let i = 0; i < list.length; i++) for (let e = 0; e < 3; e++) { const q = 3 * list[i], t = across[q + e]; if (t >= 0 && got[t] !== turn && passes(spot[q + e], spot[q + (e + 1) % 3])) { got[t] = turn; list.push(t); } }
        let bend = 0, least = Infinity, whole = true; for (const t of [k, o]) for (let q = tileAt[t]; q < tileAt[t + 1]; q++) whole &&= got[q] === turn;
        for (const q of list) { least = min(least, height[q]); for (let e = 0; e < 3; e++) { const v = spot[3 * q + e]; if (met[v] === turn) continue; met[v] = turn; if (rim[v] && X(v) >= x0 && X(v) <= x1 && Y(v) >= y0 && Y(v) <= y1) bend += max(0, angle[v] - Math.PI); } }
        if (!whole || bend > BEND) continue; for (let i = list.length - 1; i >= 0; i--) win.push(list[i]); winAt.push(win.length); winOf.push(o); low.push(least);
      }
      from.push(winOf.length);
    }
    this.win = Uint32Array.from(win); this.winAt = Uint32Array.from(winAt); this.winOf = Uint32Array.from(winOf); this.low = Float64Array.from(low); this.winFrom = Uint32Array.from(from);
  }

  /* Calls to.keep(1, point, a, b, c) and to.keep(2, p, q, a, b) for every point and triangle, and every two edges, that may come
     within `gap` of each other while each point strays no more than `pad` from its path, x to x + ahead × way. */
  find(x, way, { gap, pad, ahead }, to) {
    const { n, P, K, all, allAt, count, cells } = this, wide = pad + gap / 2, N = 3 * n; this.to = to; this.turn++; let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let a = 0; a < N; a += 3) { const p = x[a], q = x[a + 1], r = x[a + 2], e = p + ahead * way[a], f = q + ahead * way[a + 1], g = r + ahead * way[a + 2]; x0 = min(x0, p, e); y0 = min(y0, q, f); z0 = min(z0, r, g); x1 = max(x1, p, e); y1 = max(y1, q, f); z1 = max(z1, r, g); }
    x0 -= 2 * wide; y0 -= 2 * wide; z0 -= 2 * wide; x1 += 2 * wide - x0; y1 += 2 * wide - y0; z1 += 2 * wide - z0;      // from here on x1, y1, z1 are how far it reaches from the corner x0, y0, z0
    const s = 32000 / max(x1, y1, z1), t = 32000 / (x1 + y1 + z1), ws = wide * s, wt = wide * Math.SQRT2 * t, wu = wide * Math.sqrt(3) * t;
    for (let a = 0, o = 0; a < N; a += 3, o += WIDE) {
      const p = x[a] - x0, q = x[a + 1] - y0, r = x[a + 2] - z0, e = p + ahead * way[a], f = q + ahead * way[a + 1], g = r + ahead * way[a + 2];
      pack(P, o, s * p, s * e, ws, s * q, s * f, ws); pack(P, o + 1, s * r, s * g, ws, t * (p + q), t * (e + f), wt); pack(P, o + 2, t * (p - q + y1), t * (e - f + y1), wt, t * (p + r), t * (e + g), wt);
      pack(P, o + 3, t * (p - r + z1), t * (e - g + z1), wt, t * (q + r), t * (f + g), wt); pack(P, o + 4, t * (q - r + z1), t * (f - g + z1), wt, t * (p + q + r), t * (e + f + g), wu);
    }
    this.level(x, way, ahead, gap + 2 * pad);
    let size = s * (3 * this.long + 2 * wide), nx, ny, nz; for (;;) { nx = floor((s * x1) / size) + 1; ny = floor((s * y1) / size) + 1; nz = floor((s * z1) / size) + 1; if (nx * ny * nz <= MOST_CELLS) break; size *= 1.25; }
    for (let k = 0, o = 0, u = 0; k < count; k++, o += WIDE, u += 6) {
      let e = allAt[k]; const end = allAt[k + 1]; both(K, o, P, WIDE * all[e], WIDE * all[e + 1]); for (e += 2; e < end; e++) both(K, o, K, o, WIDE * all[e], P);
      cells[u] = (K[o] >>> 16) / size; cells[u + 1] = (K[o] & 0x7fff) / size; cells[u + 2] = (K[o + 1] >>> 16) / size; cells[u + 3] = ((K[o + 5] >>> 16) & 0x7fff) / size; cells[u + 4] = (K[o + 5] & 0x7fff) / size; cells[u + 5] = ((K[o + 6] >>> 16) & 0x7fff) / size;
    }
    this.sort(nx, ny, nx * ny * nz); this.tiles(nx, ny);
  }

  /* which windows are nowhere near folded, now and at the end of the path? Nothing in one can then come nearer than `need` */
  level(x, way, ahead, need) {
    const { nt, tri, inv, F, loss, mean, count, tileAt, win, winAt, winOf, winFrom, low, even } = this; mean.fill(0);
    for (let q = 0, t = 0, o = 0, g = 0; q < nt; q++, t += 3, o += 6, g += 4) {
      const i = 3 * tri[t], j = 3 * tri[t + 1], l = 3 * tri[t + 2], a = inv[g], b = inv[g + 1], c = inv[g + 2], d = inv[g + 3]; let s = 0;
      for (let e = 0; e < 3; e++) { const p = x[j + e] - x[i + e], r = x[l + e] - x[i + e], u = way[j + e] - way[i + e], v = way[l + e] - way[i + e], y = a * u + b * v, z = c * u + d * v; F[o + e] = a * p + b * r; F[o + 3 + e] = c * p + d * r; s += y * y + z * z; } loss[q] = LOSS * ahead * sqrt(s);
    }
    for (let k = 0, g = 0; k < count; k++, g += 6) for (let o = 6 * tileAt[k]; o < 6 * tileAt[k + 1]; o += 6) for (let e = 0; e < 6; e++) mean[g + e] += F[o + e];
    for (let k = 0; k < count; k++) for (let h = winFrom[k]; h < winFrom[k + 1]; h++) {
      even[h] = 0; const o = 6 * k, u = 6 * winOf[h], ax = mean[o] + mean[u], ay = mean[o + 1] + mean[u + 1], az = mean[o + 2] + mean[u + 2], bx = mean[o + 3] + mean[u + 3], by = mean[o + 4] + mean[u + 4], bz = mean[o + 5] + mean[u + 5];
      const p = ax * ax + ay * ay + az * az, q = ax * bx + ay * by + az * bz, r = bx * bx + by * by + bz * bz, s = sqrt(max(0, p * r - q * q)), t = sqrt(p + r + 2 * s); if (!(s > 1e-3 * (p + r))) continue;      // the frame nearest to the mean F: F (FᵀF)^−½
      const e = (r + s) / (s * t), f = -q / (s * t), g = (p + s) / (s * t), ux = e * ax + f * bx, uy = e * ay + f * by, uz = e * az + f * bz, vx = f * ax + g * bx, vy = f * ay + g * by, vz = f * az + g * bz, least = need / low[h]; let i = winAt[h]; const end = winAt[h + 1];
      for (; i < end; i++) { const w = win[i], o = 6 * w, a = F[o], b = F[o + 1], c = F[o + 2], d = F[o + 3], h = F[o + 4], l = F[o + 5], uu = ux * a + uy * b + uz * c, uv = ux * d + uy * h + uz * l, vu = vx * a + vy * b + vz * c, vv = vx * d + vy * h + vz * l, m = uu - vv, y = uv + vu; if (!((uu + vv - TAN * abs(vu - uv) - SEC * sqrt(m * m + y * y)) / 2 - loss[w] >= least)) break; }
      if (i === end) even[h] = 1;
    }
  }

  /* counting sort: item[first[c] … first[c + 1]) are the tiles whose range touches cell c */
  sort(nx, ny, many) {
    const { cells, count } = this; if (this.first.length < many + 1) this.first = new Int32Array(ceil(1.5 * many) + 1); const { first } = this; first.fill(0, 0, many + 1);
    for (let k = 0, u = 0; k < count; k++, u += 6) for (let l = cells[u + 2]; l <= cells[u + 5]; l++) for (let j = cells[u + 1]; j <= cells[u + 4]; j++) for (let i = cells[u], c = i + nx * (j + ny * l); i <= cells[u + 3]; i++, c++) first[c]++;
    let sum = 0; for (let c = 0; c <= many; c++) { sum += first[c]; first[c] = sum; } if (this.item.length < sum) this.item = new Int32Array(ceil(1.5 * sum)); const { item } = this;
    for (let k = count - 1, u = 6 * k; k >= 0; k--, u -= 6) for (let l = cells[u + 2]; l <= cells[u + 5]; l++) for (let j = cells[u + 1]; j <= cells[u + 4]; j++) for (let i = cells[u], c = i + nx * (j + ny * l); i <= cells[u + 3]; i++, c++) item[--first[c]] = k;
  }
  tiles(nx, ny) {
    const { count, cells, first, item, K, even, skip, winFrom, winOf } = this; skip.fill(0);
    for (let k = 0, u = 0; k < count; k++, u += 6) {
      for (let h = winFrom[k]; h < winFrom[k + 1]; h++) if (even[h]) skip[winOf[h]] = k + 1; if (skip[k] !== k + 1) this.within(k);
      const i0 = cells[u], j0 = cells[u + 1], l0 = cells[u + 2];
      for (let l = l0; l <= cells[u + 5]; l++) for (let j = j0; j <= cells[u + 4]; j++) for (let i = i0, c = i + nx * (j + ny * l); i <= cells[u + 3]; i++, c++) for (let r = first[c + 1] - 1; r >= first[c]; r--) {
        const o = item[r], w = 6 * o; if (o <= k) break; if (skip[o] === k + 1 || (i > i0 && i > cells[w]) || (j > j0 && j > cells[w + 1]) || (l > l0 && l > cells[w + 2]) || !meet(K, WIDE * k, K, WIDE * o)) continue;      // a pair is taken up in the first cell the two share
        this.between(k, o);
      }
    }
  }
  /* the ranges of a tile's edges and triangles, worked out the first time they are asked for */
  open(k) {
    const { ready, turn, tri, edge, P, T, E, tileAt, edgeAt } = this; if (ready[k] === turn) return; ready[k] = turn;
    for (let q = tileAt[k]; q < tileAt[k + 1]; q++) { const o = WIDE * q; both(T, o, P, WIDE * tri[3 * q], WIDE * tri[3 * q + 1]); both(T, o, T, o, WIDE * tri[3 * q + 2], P); } for (let e = edgeAt[k]; e < edgeAt[k + 1]; e++) both(E, WIDE * e, P, WIDE * edge[2 * e], WIDE * edge[2 * e + 1]);
  }
  within(k) {
    const { tileAt, edgeAt, ownAt, own, E, P, T } = this; this.open(k);
    for (let e = edgeAt[k]; e < edgeAt[k + 1]; e++) for (let f = e + 1; f < edgeAt[k + 1]; f++) if (meet(E, WIDE * e, E, WIDE * f)) this.edges(e, f);
    for (let i = ownAt[k]; i < ownAt[k + 1]; i++) for (let q = tileAt[k]; q < tileAt[k + 1]; q++) if (meet(P, WIDE * own[i], T, WIDE * q)) this.point(own[i], q);
  }
  between(k, o) {
    const { tileAt, edgeAt, E, K, listA, listB } = this; this.open(k); this.open(o); let a = 0, b = 0; for (let e = edgeAt[k]; e < edgeAt[k + 1]; e++) if (meet(E, WIDE * e, K, WIDE * o)) listA[a++] = e;
    if (a) { for (let e = edgeAt[o]; e < edgeAt[o + 1]; e++) if (meet(E, WIDE * e, K, WIDE * k)) listB[b++] = e; for (let i = 0; i < a; i++) for (let j = 0, e = listA[i], u = WIDE * e; j < b; j++) if (meet(E, u, E, WIDE * listB[j])) this.edges(e, listB[j]); }
    this.points(k, o, tileAt[o], tileAt[o + 1]); this.points(o, k, tileAt[k], tileAt[k + 1]);
  }
  /* the points of tile k against the triangles from … to of tile o */
  points(k, o, from, to) {
    const { own, ownAt, P, T, K, listA } = this; let a = 0; for (let i = ownAt[k]; i < ownAt[k + 1]; i++) if (meet(P, WIDE * own[i], K, WIDE * o)) listA[a++] = own[i];
    if (a) for (let q = from, u = WIDE * from; q < to; q++, u += WIDE) if (meet(T, u, K, WIDE * k)) for (let i = 0; i < a; i++) if (meet(P, WIDE * listA[i], T, u)) this.point(listA[i], q);
  }
  /* near enough: but not if they share a point */
  edges(e, f) {
    const { edge, tied } = this, p = edge[2 * e], q = edge[2 * e + 1], a = edge[2 * f], b = edge[2 * f + 1]; if (a === p || a === q || b === p || b === q) return;
    if (tied === null || !(this.tie(p, a) || this.tie(p, b) || this.tie(q, a) || this.tie(q, b))) this.to.keep(2, p, q, a, b);
  }
  point(p, q) {
    const { tri, tied } = this, a = tri[3 * q], b = tri[3 * q + 1], c = tri[3 * q + 2]; if (p === a || p === b || p === c) return;
    if (tied === null || !(this.tie(p, a) || this.tie(p, b) || this.tie(p, c))) this.to.keep(1, p, a, b, c);
  }
  tie(a, b) { return this.tied.has(a * this.n + b); }
}

/* two ranges into word o: the paths a → b and c → d, and as much either side as the number after each says */
function pack(v, o, a, b, wide, c, d, broad) {
  v[o] = (((a < b ? a : b) - wide) << 16) | ((c < d ? c : d) - broad); v[o + 5] = (((a > b ? a : b) + wide + 1) << 16) | ((c > d ? c : d) + broad + 1) | H;
}
/* the ranges that hold both of two things: v at o from p at i and w at j. With the spare bit set in one of two words, their
   difference keeps it wherever the first number is no less than the second; m then covers those numbers. */
function both(v, o, p, i, j, w = p) {
  for (let k = 0; k < 5; k++) {
    const a = p[i + k], b = w[j + k], g = ((a | H) - b) & H, m = g - (g >>> 15); v[o + k] = (b & m) | (a & ~m); const c = p[i + k + 5], d = w[j + k + 5], h = (c - (d ^ H)) & H, n = h - (h >>> 15); v[o + k + 5] = (c & n) | (d & ~n) | H;
  }
}
/* Do two things meet along all ten directions? Each high has to be no less than the other's low. */
function meet(v, o, w, u) {
  return ((v[o + 5] - w[u]) & (w[u + 5] - v[o]) & (v[o + 6] - w[u + 1]) & (w[u + 6] - v[o + 1]) & (v[o + 7] - w[u + 2]) & (w[u + 7] - v[o + 2]) & (v[o + 8] - w[u + 3]) & (w[u + 8] - v[o + 3]) & (v[o + 9] - w[u + 4]) & (w[u + 9] - v[o + 4]) & H) === H;
}
