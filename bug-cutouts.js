/* bug-cutouts.js — the CUTOUTS of one wing (design doc §19): long rounded cells
   fanning out from the root, a row of round spots inside the outer margin, and
   a dark tip with a few ovals on the front pair.

   planCutouts() works in the wing's own planform mm (u along the span, w along
   the chord) and returns the record planVenation's HOLES mode returns — here ONE
   cell, the whole drawn outline, carrying every hole. bug-geometry.js owns
   everything after that: the triangulation, the rounded rims, the junction
   blend and both exporters read the record and nothing else.

   HOW THE CELLS ARE MADE. The web is drawn first (stems that leave the root
   spread across the wing's height and fork to the margin, and cross-ties), then
   a field f = distance to the nearest solid, f > 0 being open. Two openings by a
   disc turn it into holes: the first by half the smallest hole, so every hole
   holds that disc and no corner is sharper than it; the second, hole by hole, by
   a radius that grows with the hole, so a large cell gets large round corners.

   HOW THE WALLS ARE HELD. The field is a raster, and its contours are smoothed:
   neither can promise a wall in millimetres. holdWalls() measures every wall
   exactly (segment to segment, hole to hole and hole to outline) and moves the
   hole's edge until it is at least the floor; a hole that cannot be saved is
   dropped. So the promise is on the RECORD, not on the raster.

   Pure, no DOM. Deterministic: the only variation is a hash of small integers. */

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
const dist = (a, b) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const unit = (a) => { const l = Math.sqrt(a[0] * a[0] + a[1] * a[1]) || 1; return [a[0] / l, a[1] / l]; };
const area = (P) => { let s = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; s += p[0] * q[1] - q[0] * p[1]; } return s / 2; };
const inside = (p, P) => {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c; }
  return c;
};
/* the nearest point of segment a-b to p, and how far */
const nearest = (p, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1e-30), 0, 1);
  const q = [a[0] + t * dx, a[1] + t * dy];
  return { q, d: dist(p, q) };
};
const toLoop = (p, L) => { let best = { d: Infinity, q: null }; for (let i = 0; i < L.length; i++) { const r = nearest(p, L[i], L[(i + 1) % L.length]); if (r.d < best.d) best = r; } return best; };
const lengths = (P) => { const c = [0]; for (let i = 1; i < P.length; i++) c.push(c[i - 1] + dist(P[i - 1], P[i])); return c; };
const atLength = (P, c, s) => {
  s = clamp(s, 0, c[c.length - 1]);
  let lo = 0, hi = c.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= s) lo = m; else hi = m; }
  return mix(P[lo], P[hi], (s - c[lo]) / ((c[hi] - c[lo]) || 1));
};
const resample = (P, step) => { const c = lengths(P), L = c[c.length - 1], n = Math.max(2, Math.round(L / step)); return Array.from({ length: n + 1 }, (_, i) => atLength(P, c, (L * i) / n)); };
const bezier = (a, b, c, d, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, m = 1 - t; return [0, 1].map((k) => m * m * m * a[k] + 3 * m * m * t * b[k] + 3 * m * t * t * c[k] + t * t * t * d[k]); });
/* small integers -> [0, 1): the cells' irregularity, the same for the same wing */
const hash = (...k) => { let h = 2166136261 >>> 0; for (const v of k) { h = (h ^ ((v * 2654435761) >>> 0)) >>> 0; h = Math.imul(h, 16777619) >>> 0; h = (h ^ (h >>> 13)) >>> 0; } return h / 4294967296; };

/* the raster's step, mm: fine enough that a contour's sag on the smallest
   corner is under 0.003 mm, and no finer on a big wing than it needs */
export const CUT_STEP_MM = 0.12;
export const CUT_EDGE_TURN = 0.12;      // a hole's edge turns about this much (radians, 7 degrees) from one chord to the next
const WALL_MARGIN = 1.004;              // walls are held this far over the floor, so rounding cannot take one under

/* outline: the drawn planform, root lead -> apex -> root trail (clockwise in
   u, w). tailFlags: true where an outline point is on the tail, or null.
   o: { index, floor, minHole, open, web, spot, solid } — solid(q) is the room, in
   mm, between q and material that must stay whole (the body and what is buried
   in it, another wing lying over or under this one); negative inside it. */
export function planCutouts(outline, tailFlags, o) {
  const { floor, minHole, index, solid } = o, open = clamp(o.open, 0, 1);
  const P = outline.slice().reverse();                            // CCW, root trail first
  const less = Math.max(0, 0.5 - open) * 2, more = Math.max(0, open - 0.5) * 2;   // 0 at the middle setting, 1 at either end

  /* ---- the margin, resampled, with its smoothed twin for normals and rows ---- */
  const M0 = resample(outline, 0.4), n = M0.length;
  const tailPts = tailFlags ? outline.filter((_, i) => tailFlags[i]) : [];
  const onTail = M0.map((q) => tailPts.some((t) => dist(t, q) < 0.8));
  const M = M0.map((_, i) => { let x = 0, y = 0, w = 0; for (let j = -21; j <= 21; j++) { const m = clamp(i + j, 0, n - 1), g = Math.exp((-j * j) / 98); x += M0[m][0] * g; y += M0[m][1] * g; w += g; } return [x / w, y / w]; });
  const root = [0, (outline[0][1] + outline[outline.length - 1][1]) / 2];
  const rad = M0.map((q) => dist(q, root));
  let ap = 0; for (let i = 0; i < n; i++) if (!onTail[i] && rad[i] > rad[ap]) ap = i;
  const reach = rad[ap], apex = M[ap];
  // the curve runs clockwise, so inward is to the right of travel
  const inward = M.map((_, i) => { const t = unit(sub(M[Math.min(n - 1, i + 1)], M[Math.max(0, i - 1)])), v = [t[1], -t[0]]; return inside(add(M[i], v, 0.6), P) ? v : [-v[0], -v[1]]; });
  // 1 on the outer margin (facing away from the root), 0 on the leading edge and the inner margin
  const outer = M.map((q, i) => (onTail[i] ? 0 : clamp((-dot(inward[i], unit(sub(q, root))) - 0.35) / 0.3, 0, 1) * clamp((rad[i] / reach - 0.45) / 0.15, 0, 1)));
  const A = area(P), size = Math.sqrt(A);                         // one length for the whole wing
  let cx = 0, cy = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], w = p[0] * q[1] - q[0] * p[1]; cx += (p[0] + q[0]) * w; cy += (p[1] + q[1]) * w; }
  const axis = unit(sub([cx / (6 * A), cy / (6 * A)], root)), across = [-axis[1], axis[0]];

  /* ---- the web: stems fanning from the root, each forking to the margin ---- */
  const webRoot = Math.max(floor * 1.12, size * 0.055 * o.web), webTip = Math.max(floor, size * 0.036 * o.web);
  const webAt = (q) => lerp(webRoot, webTip, clamp(dist(q, root) / (0.8 * reach), 0, 1));
  let sA = 0; while (sA < n - 1 && rad[sA] < 0.8 * reach) sA++;
  let sB = n - 1; while (sB > sA + 1 && (rad[sB] < 0.6 * reach || onTail[sB])) sB--;
  const pitch = Math.max(minHole * 1.35 + webTip, size * 0.15);
  // how many stems fit is the wing's height across its axis, 38% of the way out
  const MID = 0.38, mid = add(root, axis, MID * reach);
  const run = (s) => { let d = 0; while (d < reach && inside(add(mid, across, s * (d + 0.3)), P)) d += 0.3; return d; };
  const up = run(1), down = run(-1);
  const stems = clamp(Math.floor((up + down - 2 * floor) / (2.35 + webRoot)) - 1, 1, 4);
  const tips = clamp(Math.round(((sB - sA) * 0.4) / pitch), stems, 3 * stems);
  const targets = Array.from({ length: tips }, (_, j) => Math.round(lerp(sA, sB, tips > 1 ? (j + 0.42 + 0.14 * (hash(j, index, 3) - 0.5)) / (tips - 0.16) : 0.5)));
  const lead = Math.sign(outline[0][1] - outline[outline.length - 1][1]) || 1;     // +1: the leading edge is on the +w side
  const chordHalf = Math.abs(outline[0][1] - outline[outline.length - 1][1]) / 2;
  const paths = [];                                               // root -> margin, one per target
  for (let m = 0; m < stems; m++) {
    const kids = targets.slice(Math.round((m * tips) / stems), Math.round(((m + 1) * tips) / stems));
    const ti = Math.round(kids.reduce((x, y) => x + y, 0) / kids.length), end = kids.length > 1 ? M[ti] : M0[ti];
    const from = add(root, [0, chordHalf * 0.8 * (1 - (2 * (m + 0.5)) / stems) * lead]);
    // spread evenly across the wing's height, not bunched on its axis
    const f = (m + 1) / (stems + 1), via = add(mid, across, lead > 0 ? lerp(up, -down, f) : lerp(-down, up, f));
    const L = dist(from, end), stem = bezier(from, add(from, unit(sub(via, from)), 0.45 * L), add(end, unit(add(inward[ti], unit(sub(end, via)), -1.2)), 0.36 * L), end, 40), cs = lengths(stem);
    const whole = (pts, fork) => paths.push({ pts, c: lengths(pts), stem: m, fork });
    if (kids.length === 1) { whole(resample(stem, 0.6), 0); continue; }
    const s = (0.55 + 0.05 * (hash(m, index, 7) - 0.5) + 0.045 * (m % 2 ? 1 : -1)) * cs[40], F = atLength(stem, cs, s), dir = unit(sub(F, atLength(stem, cs, s - 0.8)));
    const head = resample([...stem.filter((_, i) => cs[i] < s - 0.05), F], 0.6);
    for (const t of kids) { const Q = M0[t], d = dist(F, Q); whole([...head, ...resample(bezier(F, add(F, dir, 0.34 * d), add(Q, unit(add(inward[t], unit(sub(Q, F)), -1)), 0.3 * d), Q, 24), 0.6).slice(1)], s); }
  }
  const strokes = paths.map((p) => ({ pts: p.pts, w: p.pts.map(webAt) }));

  /* ---- what stays solid: the margin band, the dark tip ---- */
  const spots = o.spot > 0;
  const gap = Math.max(floor * 1.1, size * 0.036), spotR = Math.max(minHole / 2 + 0.05, size * 0.034 * (spots ? o.spot : 1));
  const border = Math.max(floor * 1.02, size * 0.045 * (1 + 0.6 * less)), band = spots ? 2 * gap + 2 * spotR + 0.1 : border;
  const borderAt = outer.map((f) => lerp(border, Math.max(border, band), f));
  const tipR = spots && index === 0 ? reach * (0.23 + 0.08 * less - 0.08 * more) : 0;
  const rootPad = 0.22 * reach * less;                            // a less open wing keeps more of its root
  /* ---- cross-ties between neighbouring stems ---- */
  let ties = 0;
  for (let i = 0; i + 1 < paths.length; i++) {
    const a = paths[i], b = paths[i + 1];
    if (a.stem === b.stem) continue;
    const La = a.c[a.c.length - 1], Lb = b.c[b.c.length - 1];
    (Math.min(La, Lb) > 9 * minHole ? [0.46, 0.76] : [0.6]).forEach((t0, j) => {
      const t = t0 + (i % 2 ? 0.035 : -0.035) + 0.05 * (hash(i, j, index, 1) - 0.5), skew = 0.14 * (hash(i, j, index, 2) - 0.5);
      const p = atLength(a.pts, a.c, clamp(t + skew, 0, 0.97) * La), q = atLength(b.pts, b.c, clamp(t - skew, 0, 0.97) * Lb), d = dist(p, q);
      if (d < minHole + 0.9 * webAt(p)) return;
      const m = mix(p, q, 0.5), bow = add(m, unit(sub(m, root)), 0.3 * d);
      // never so close to the margin band that it leaves no cell behind it
      let room = Infinity; for (let k = 0; k < n; k++) room = Math.min(room, dist(M0[k], m) - borderAt[k]);
      if (room < minHole + 0.5 * webAt(m) + 0.4) return;
      const pts = Array.from({ length: 13 }, (_, k) => mix(mix(p, bow, k / 12), mix(bow, q, k / 12), k / 12));
      strokes.push({ pts, w: pts.map((v) => 0.95 * webAt(v)) }); ties++;
    });
  }

  /* ---- the field ---- */
  const px = Math.max(o.step || CUT_STEP_MM, size * 0.0035), rMin = minHole / 2;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const q of P) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
  const G = grid(x0 - 0.3, y0 - 0.3, x1 + 0.3, y1 + 0.3, px);
  const CAP = 1.25 * rMin + 4 * px;                                // the first opening asks for no more than this
  const F = G.field(-1); G.scan(P, (id) => { F[id] = CAP; });
  G.carve(F, segments(M0, borderAt), CAP);
  for (const s of strokes) G.carve(F, segments(s.pts, s.w.map((v) => v / 2)), CAP);
  // the slow, smooth fields (the body, the other wings) on every fifth node
  { const q = 5, mx = Math.ceil(G.nx / q) + 2, my = Math.ceil(G.ny / q) + 2, C = new Float32Array(mx * my);
    for (let j = 0; j < my; j++) for (let i = 0; i < mx; i++) { const v = G.at(i * q, j * q); C[j * mx + i] = Math.min(solid(v), rootPad ? dist(v, root) - rootPad - 0.1 * reach : Infinity); }
    for (let j = 0; j < G.ny; j++) for (let i = 0; i < G.nx; i++) {
      const id = j * G.nx + i; if (F[id] <= 0) continue;
      const a = i / q, b = j / q, i0 = a | 0, j0 = b | 0, u = a - i0, v = b - j0;
      let g = (1 - v) * ((1 - u) * C[j0 * mx + i0] + u * C[j0 * mx + i0 + 1]) + v * ((1 - u) * C[(j0 + 1) * mx + i0] + u * C[(j0 + 1) * mx + i0 + 1]);
      if (tipR) g = Math.min(g, dist(G.at(i, j), apex) - tipR);
      if (g < F[id]) F[id] = g;
    } }

  /* ---- the cells ---- */
  const holes = [], r0 = rMin * 1.02;
  for (const L of opening(G, F, r0)) {
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const q of L) { a = Math.min(a, q[0]); b = Math.min(b, q[1]); c = Math.max(c, q[0]); d = Math.max(d, q[1]); }
    const H = grid(a - 0.4, b - 0.4, c + 0.4, d + 0.4, px), E = H.field(-1), S = L.filter((_, i) => i % 2 === 0);
    let deep = 0;
    H.scan(L, (id, i, j) => { const v = H.at(i, j); let m = Infinity; for (let k = 0; k < S.length; k++) { const p = S[k], q = S[(k + 1) % S.length], dx = q[0] - p[0], dy = q[1] - p[1]; let t = ((v[0] - p[0]) * dx + (v[1] - p[1]) * dy) / (dx * dx + dy * dy || 1e-30); t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = v[0] - p[0] - t * dx, ey = v[1] - p[1] - t * dy, e = ex * ex + ey * ey; if (e < m) m = e; } E[id] = Math.sqrt(m); if (E[id] > deep) deep = E[id]; });
    const ls = opening(H, E, clamp(0.62 * deep, r0, 2.6)); if (!ls.length) continue;
    const best = ls.reduce((x, y) => (area(y) > area(x) ? y : x));
    if (area(best) < 2.1 * Math.PI * rMin * rMin) continue;         // barely more than the smallest hole: a speck beside cells this size
    holes.push({ kind: 'cell', loop: smoothLoop(best) });
  }

  /* ---- the spot row, on one smooth line inside the outer margin ---- */
  const clear = (loop) => loop.every((v) => inside(v, P) && solid(v) > 0 && toLoop(v, P).d >= floor * WALL_MARGIN && holes.every((h) => !inside(v, h.loop) && toLoop(v, h.loop).d >= floor * WALL_MARGIN));
  const oval = (c, e1, r1, r2) => { const e2 = [-e1[1], e1[0]], m = 4 * Math.ceil(10 * Math.max(r1, r2) / Math.min(r1, r2)); return Array.from({ length: m }, (_, i) => { const t = (2 * Math.PI * i) / m; return add(add(c, e1, r1 * Math.cos(t)), e2, r2 * Math.sin(t)); }); };
  if (spots) {
    const inset = gap * 1.02 + spotR, idx = outer.map((f, i) => (f > 0.6 ? i : -1)).filter((i) => i >= 0);
    if (idx.length > 4) {
      let line = [];
      for (let i = idx[0]; i <= idx[idx.length - 1]; i++) {
        if (onTail[i]) continue;
        let q = add(M[i], inward[i], inset);
        for (let it = 0; it < 6; it++) { let d = Infinity; for (const m of M0) d = Math.min(d, dist(m, q)); q = add(q, inward[i], inset - d); if (Math.abs(inset - d) < 0.02) break; }
        line.push(q);
      }
      line = line.map((_, i) => { let x = 0, y = 0, w = 0; for (let j = -6; j <= 6; j++) { const q = line[clamp(i + j, 0, line.length - 1)], g = Math.exp((-j * j) / 18); x += q[0] * g; y += q[1] * g; w += g; } return [x / w, y / w]; });
      const c = lengths(line), L = c[c.length - 1], m = Math.floor(L / (2 * spotR + 1.3 * gap));
      for (let j = 0; j <= m; j++) {
        const q = atLength(line, c, m ? (j * L) / m : L / 2), e = m ? 2 * j / m - 1 : 0;
        const r0 = Math.max(rMin, spotR * (1.12 - 0.2 * e * e));
        for (let k = 0; k <= 5; k++) { const r = lerp(r0, rMin, k / 5); const loop = oval(q, [1, 0], r, r); if (clear(loop)) { holes.push({ kind: 'spot', loop, centre: q, r }); break; } }
      }
    }
    if (tipR) {                                                     // ovals in the dark tip, long side toward the root
      const back = unit(sub(root, apex)), side = [-back[1], back[0]], big = Math.max(rMin + 0.1, size * 0.046 * Math.min(1.25, o.spot));
      for (const [a, f, s] of [[0, 0.74, 1.15], [-0.75, 0.86, 1], [0.75, 0.86, 1], [-0.42, 0.8, 0.9], [0.42, 0.8, 0.9], [-1.05, 0.95, 0.8], [1.05, 0.95, 0.8]]) {
        const q = add(add(apex, back, 0.92 * tipR * f * Math.cos(a)), side, 1.05 * tipR * f * Math.sin(a));
        const wide = Math.max(rMin, 0.85 * big * s), long = Math.min(1.55 * big * s, (wide * wide) / (0.82 * rMin));   // its ends no sharper than a cell's corner
        const loop = oval(q, unit(sub(q, root)), long, wide);
        if (clear(loop)) holes.push({ kind: 'oval', loop });
      }
    }
  }
  const { kept, dropped, wall } = holdWalls(holes, P, floor * WALL_MARGIN, rMin);
  let cut = 0; for (const h of kept) cut += area(h.loop);
  return {
    frame: 'planform mm', rootChord: [P[0].slice(), P[P.length - 1].slice()].sort((a, b) => a[1] - b[1]), outline: P.map((q) => q.slice()), veins: [],
    cells: [{ id: 0, role: 'cell', points: P.map((q) => q.slice()), edges: P.map((_, i) => ({ kind: i === P.length - 1 ? 'root' : 'outline' })), holes: kept.map((h) => h.loop), holeReason: 'cut', mergedFrom: [] }],
    cutouts: { kinds: kept.map((h) => h.kind), spots: kept.filter((h) => h.kind === 'spot').map((h) => ({ q: h.centre, r: h.r })), webRoot, webTip, border, band, wall },
    stats: { cells: 1, holes: kept.length, spots: kept.filter((h) => h.kind === 'spot').length, dropped, stems, tips, ties, open: cut / A, wingArea: A, cellAreaSum: A, minCellMm: minHole },
    notes: [],
  };
}

/* ---- the raster --------------------------------------------------------- */
const segments = (P, w) => P.slice(0, -1).map((a, i) => [a[0], a[1], P[i + 1][0] - a[0], P[i + 1][1] - a[1], w[i], w[i + 1]]);
function grid(x0, y0, x1, y1, px) {
  const nx = Math.ceil((x1 - x0) / px) + 2, ny = Math.ceil((y1 - y0) / px) + 2;
  const window = (ax, ay, bx, by, r) => [Math.max(0, Math.floor((Math.min(ax, bx) - r - x0) / px)), Math.min(nx - 1, Math.ceil((Math.max(ax, bx) + r - x0) / px)), Math.max(0, Math.floor((Math.min(ay, by) - r - y0) / px)), Math.min(ny - 1, Math.ceil((Math.max(ay, by) + r - y0) / px))];
  return {
    nx, ny, px, field: (v) => new Float32Array(nx * ny).fill(v), at: (i, j) => [x0 + i * px, y0 + j * px],
    // every node inside a loop
    scan(P, fn) {
      for (let j = 0; j < ny; j++) {
        const y = y0 + j * px, xs = [];
        for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if ((a[1] <= y) !== (b[1] <= y)) xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0])); }
        xs.sort((a, b) => a - b);
        for (let q = 0; q + 1 < xs.length; q += 2) for (let i = Math.max(0, Math.ceil((xs[q] - x0) / px)); i <= Math.min(nx - 1, Math.floor((xs[q + 1] - x0) / px)); i++) fn(j * nx + i, i, j);
      }
    },
    // F = min(F, distance to the stroke less its half-width), as far as cap
    carve(F, S, cap) {
      for (const [ax, ay, dx, dy, wa, wb] of S) {
        const l = dx * dx + dy * dy || 1e-30, [i0, i1, j0, j1] = window(ax, ay, ax + dx, ay + dy, cap + Math.max(wa, wb));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const id = j * nx + i; if (F[id] <= 0) continue;
          const x = x0 + i * px - ax, y = y0 + j * px - ay; let t = (x * dx + y * dy) / l; t = t < 0 ? 0 : t > 1 ? 1 : t;
          const ex = x - t * dx, ey = y - t * dy, f = Math.sqrt(ex * ex + ey * ey) - wa - (wb - wa) * t;
          if (f < F[id]) F[id] = f;
        }
      }
    },
    // D = distance to a closed loop, as far as cap
    ring(D, L, cap) {
      for (let k = 0; k < L.length; k++) {
        const p = L[k], q = L[(k + 1) % L.length], dx = q[0] - p[0], dy = q[1] - p[1], l = dx * dx + dy * dy || 1e-30, [i0, i1, j0, j1] = window(p[0], p[1], q[0], q[1], cap);
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const x = x0 + i * px - p[0], y = y0 + j * px - p[1]; let t = (x * dx + y * dy) / l; t = t < 0 ? 0 : t > 1 ? 1 : t;
          const ex = x - t * dx, ey = y - t * dy, e = Math.sqrt(ex * ex + ey * ey), id = j * nx + i;
          if (e < D[id]) D[id] = e;
        }
      }
    },
  };
}
/* { F > 0 } opened by a disc of radius r: the level set F = r is where the
   disc's centre may go, and the opening is everything within r of it */
function opening(G, F, r) {
  const cores = contours(G, F, r).filter((l) => area(l) > 0);
  if (!cores.length) return [];
  const D = G.field(9), H = G.field(0);
  for (const c of cores) G.ring(D, c, r + 3 * G.px);
  for (let i = 0; i < H.length; i++) H[i] = F[i] > r ? r + Math.min(D[i], 1) : r - D[i];
  return contours(G, H, 0).filter((l) => area(l) > 0);
}
/* a field's level set, linearly interpolated: closed loops, CCW round the high side */
function contours(G, F, lv) {
  const { nx, ny } = G, next = new Map(), pt = new Map(), g = (i, j) => F[j * nx + i] - lv;
  const E = (i, j, v) => { const id = 2 * (j * nx + i) + v; if (!pt.has(id)) { const a = g(i, j), b = v ? g(i, j + 1) : g(i + 1, j); pt.set(id, mix(G.at(i, j), v ? G.at(i, j + 1) : G.at(i + 1, j), clamp(a / (a - b), 0.02, 0.98))); } return id; };
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const code = (g(i, j) > 0 ? 1 : 0) | (g(i + 1, j) > 0 ? 2 : 0) | (g(i + 1, j + 1) > 0 ? 4 : 0) | (g(i, j + 1) > 0 ? 8 : 0);
    if (!code || code === 15) continue;
    const B = () => E(i, j, 0), R = () => E(i + 1, j, 1), T = () => E(i, j + 1, 0), L = () => E(i, j, 1), S = (a, b) => next.set(a, b);
    switch (code) {
      case 1: S(B(), L()); break; case 2: S(R(), B()); break; case 3: S(R(), L()); break; case 4: S(T(), R()); break;
      case 5: S(B(), L()); S(T(), R()); break; case 6: S(T(), B()); break; case 7: S(T(), L()); break; case 8: S(L(), T()); break;
      case 9: S(B(), T()); break; case 10: S(R(), B()); S(L(), T()); break; case 11: S(R(), T()); break; case 12: S(L(), R()); break;
      case 13: S(B(), R()); break; case 14: S(L(), B()); break; default:
    }
  }
  const out = [], used = new Set();
  for (const s of next.keys()) { if (used.has(s)) continue; const l = []; for (let c = s; c !== undefined && !used.has(c); c = next.get(c)) { used.add(c); l.push(pt.get(c)); } if (l.length >= 6) out.push(l); }
  return out;
}
/* a contour as a smooth closed curve: averaged over about 0.7 mm (the
   openings leave a kink where two bays of one cell meet), then sampled
   where it TURNS, so a round corner gets the points and a long side does not */
function smoothLoop(l) {
  const ring = [...l, l[0]], c = lengths(ring), L = c[c.length - 1], n = Math.max(48, Math.round(L / 0.03)), W = 32, s = 12;
  const Q0 = Array.from({ length: n }, (_, i) => atLength(ring, c, (L * i) / n));
  const Q = Q0.map((_, i) => { let x = 0, y = 0, w = 0; for (let j = -W; j <= W; j++) { const g = Math.exp((-j * j) / (2 * s * s)), q = Q0[(i + j + n) % n]; x += q[0] * g; y += q[1] * g; w += g; } return [x / w, y / w]; });
  const out = [Q[0]]; let turn = 0, run = 0;
  for (let i = 1; i < n; i++) {
    const a = unit(sub(Q[i], Q[i - 1])), b = unit(sub(Q[(i + 1) % n], Q[i]));
    turn += Math.abs(Math.atan2(a[0] * b[1] - a[1] * b[0], dot(a, b))); run += dist(Q[i], Q[i - 1]);
    if ((turn >= CUT_EDGE_TURN * 0.9 && run >= 0.05) || run >= 0.8) { out.push(Q[i]); turn = 0; run = 0; }
  }
  if (dist(out[0], out[out.length - 1]) < 0.06) out.pop();
  return out;
}

/* ---- the walls, exactly ------------------------------------------------- */
const boxOf = (L) => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const q of L) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); } return b; };
const boxesApart = (a, b, d) => a[0] - b[2] > d || b[0] - a[2] > d || a[1] - b[3] > d || b[1] - a[3] > d;
/* the walls thinner than want along hole A against loop B (the outline or
   another hole), both ways round: A's vertices against B's edges, and B's
   vertices against A's edges — a scallop's point aimed at the middle of a long
   chord is only in the second */
function thinWalls(A, B, want, fn) {
  let worst = Infinity;
  A.forEach((v, i) => { const r = toLoop(v, B); if (r.d < worst) worst = r.d; if (r.d < want) fn(i, i, r.q, v, r.d); });
  const bb = boxOf(A);
  for (const v of B) { if (bb[0] - v[0] > want || v[0] - bb[2] > want || bb[1] - v[1] > want || v[1] - bb[3] > want) continue; for (let i = 0; i < A.length; i++) { const j = (i + 1) % A.length, r = nearest(v, A[i], A[j]); if (r.d < worst) worst = r.d; if (r.d < want) fn(i, j, v, r.q, r.d); } }
  return worst;
}
function holdWalls(holes, P, want, rMin) {
  let list = holes.map((h) => ({ ...h, loop: h.loop.map((q) => q.slice()) })), dropped = 0, wall = Infinity;
  for (let it = 0; it < 40; it++) {
    const box = list.map((h) => boxOf(h.loop)), move = list.map((h) => h.loop.map(() => null)), bad = new Map();
    const push = (k, share) => (i, j, from, at, d) => {
      const e = d > 1e-9 ? unit(sub(at, from)) : [0, 0], s = (want - d) * share + (share ? 0.008 : 0);
      for (const v of i === j ? [i] : [i, j]) { const old = move[k][v]; if (!old || s > old[2]) move[k][v] = [e[0], e[1], s]; }
      bad.set(k, (bad.get(k) || 0) + 1);
    };
    wall = Infinity;
    list.forEach((h, k) => {
      wall = Math.min(wall, thinWalls(h.loop, P, want, push(k, 1)));
      list.forEach((g, m) => { if (m !== k && !boxesApart(box[k], box[m], want)) wall = Math.min(wall, thinWalls(h.loop, g.loop, want, push(k, h.kind === 'cell' ? (g.kind === 'cell' ? 0.55 : 1) : 0))); });
    });
    if (!bad.size) return { kept: list, dropped, wall };
    if (it > 24 || [...bad.keys()].some((k) => list[k].kind !== 'cell' && it > 8)) {
      // not saved by moving: the smallest offender goes
      const k = [...bad.keys()].reduce((a, b) => (area(list[b].loop) < area(list[a].loop) ? b : a));
      list = list.filter((_, i) => i !== k); dropped++; it = Math.min(it, 24);
      continue;
    }
    list.forEach((h, k) => {
      if (!bad.has(k) || h.kind !== 'cell') return;
      // the push eased along the edge over a millimetre either side and the edge
      // sampled again, so a pushed point is a shallow bay and not a dent
      const L = h.loop, m = L.length;
      h.loop = smoothLoop(L.map((q, i) => {
        let best = null, s = 0;
        for (let j = -6; j <= 6; j++) { const e = move[k][(i + j + m) % m]; if (!e) continue; const f = e[2] * Math.max(0, 1 - (dist(q, L[(i + j + m) % m]) / 1.2) ** 2); if (f > s) { s = f; best = e; } }
        return best ? [q[0] + best[0] * s, q[1] + best[1] * s] : q;
      }));
    });
  }
  return { kept: list, dropped, wall, rMin };
}
