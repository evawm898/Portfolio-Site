/* draper/nest.js — the layout: the pieces of a pattern laid on the cloth on hand. Pure: no DOM, no storage.

   The cloth. x runs across it and y down its length, in cm; the selvedges are the lines x = 0 and x = width. Laid folded
   lengthwise the two selvedges lie together at x = 0 and the fold is the line x = width / 2: one drawing, two layers.
   What is laid is each piece's CUTTING line (ops.js, cutLine), as many times as it is cut:
     - its grainline (the arrow, not the outline) lies along the length. rot 0 is the piece as it was drafted, turned the least
       that puts the grainline upright; 180 is the other way up and is only used when the cloth has no nap; 90 and 270 are across
       the cloth and are only used when the stock says crosswise_ok (and it has no nap);
     - a mirrored pair is one piece face up and one turned over (flip) on open cloth, or one shape on folded cloth;
     - a piece cut on the fold has its fold edge on the fold of folded cloth, and is opened out into its whole shape on open cloth.
   A placed outline is  F(R(p)) + [x, y]  for every point p of the piece's cutting line (of `unfolded(piece)` when `whole`):
   R turns by turn(piece) + rot degrees about [0, 0] (from +x towards +y, as geom.js does), F is x -> -x when flip.

   The nesting is a heuristic, not an optimum: pieces go largest first, each to the lowest place it fits and then the nearest to
   the selvedge (bottom-left), on a raster of CELL cm made from the true outlines grown by half the gap, so shapes interlock
   where they can. A few orders and both layouts are tried and the shortest is kept. The raster only finds the places; what is
   reported is the outlines themselves. */
import * as G from './geom.js';
import * as M from './model.js';
import * as T from './steps.js';
import { cutLine } from './ops.js';

export const CELL = 0.5, DEFAULTS = { nap: false, folded: 'auto', crosswise_ok: false, selvedge_cm: 1, gap_cm: 0.5 };
const STEP = 0.1, SLACK = 0.06, TOL = 0.02, RAD = Math.PI / 180;
const fail = (m) => { throw new M.DraperError(m); };
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
export const roleOf = (piece) => piece.fabric || 'main';
export const rolesOf = (pat) => [...new Set(Object.values(pat.pieces).map(roleOf))];

/* The stock of one cloth, read strictly: a width is needed, the length on hand may be left out (then only the need is reported). */
export function readStock(s) {
  if (!s || !(Number(s.width_cm) > 0)) fail('Give the width of the cloth in cm.');
  const o = { ...DEFAULTS, ...s, width_cm: Number(s.width_cm), length_cm: Number(s.length_cm) > 0 ? Number(s.length_cm) : null, nap: !!s.nap, crosswise_ok: !!s.crosswise_ok };
  if (!['auto', 'lengthwise', 'open'].includes(o.folded)) fail('folded is one of auto, lengthwise, open.');
  o.selvedge_cm = Number(o.selvedge_cm) >= 0 ? Number(o.selvedge_cm) : DEFAULTS.selvedge_cm; o.gap_cm = Number(o.gap_cm) >= 0 ? Number(o.gap_cm) : DEFAULTS.gap_cm;
  if (o.width_cm - 2 * o.selvedge_cm < 2) fail('The cloth is too narrow to lay anything on.');
  return o;
}

/* ------------------------------------------------------------ a piece as it is laid */
/* How far the piece is turned, in degrees, to put its grainline along the length: the least turn, in (-90, 90]. */
export function turn(piece) {
  if (!piece.grain) return 0;
  const g = G.sub(piece.grain[1], piece.grain[0]); if (G.len(g) < 1e-9) return 0;
  let a = 90 - G.angleOf(g) / RAD; while (a > 90) a -= 180; while (a <= -90) a += 180; return Math.abs(a) < 1e-9 ? 0 : a;
}
const foldLine = (piece) => { const f = M.foldEdges(piece); if (!f.length) return null; const e = M.edgeOf(piece, f[0]); return [piece.points[e.from], piece.points[e.to]]; };
const offLine = (L, q) => G.cross(G.sub(L[1], L[0]), G.sub(q, L[0])) / G.dist(L[0], L[1]);
const mirrorIn = (L, q) => { const u = G.unit(G.sub(L[1], L[0])), n = G.perp(u); return G.sub(q, G.mul(n, 2 * G.dot(G.sub(q, L[0]), n))); };
/* The cutting line of a piece as cloth can give it: on a piece cut on the fold, nothing lies past the fold line. (The allowance of
   the edge next to a fold edge can stand a hair past it where the two do not meet square; there is no cloth there.) */
export function foldCut(piece, tol = TOL) {
  const cut = cutLine(piece, tol), L = foldLine(piece); if (!L) return cut;
  const side = Math.sign(offLine(L, G.polyCentroid(M.outlinePoly(piece, 0.05)))) || 1, n = G.perp(G.unit(G.sub(L[1], L[0])));
  return cut.map((q) => { const d = offLine(L, q); return d * side < 0 ? G.sub(q, G.mul(n, d)) : q; });
}
/* The whole shape of a piece that is cut on the fold: its cutting line and the mirror image of it across the fold line, as one
   outline. A piece that is not on the fold is its cutting line. (Where two fold edges lie on one line with a gap between them,
   as on a half ring, the outline goes round the outside and the hole is left in.) */
export function unfolded(piece, tol = TOL) {
  const cut = foldCut(piece, tol), L = foldLine(piece); if (!L) return cut;
  const n = cut.length, on = cut.map((q) => Math.abs(offLine(L, q)) < 1e-3); if (!on.some(Boolean) || on.every(Boolean)) return cut;
  let best = null;                                                   // the longest stretch that leaves the fold line and comes back to it
  for (let i = 0; i < n; i++) { if (!on[i] || on[(i + 1) % n]) continue; let k = 1; while (!on[(i + k) % n]) k++; if (!best || k > best.k) best = { i, k }; }
  const path = Array.from({ length: best.k + 1 }, (_, j) => cut[(best.i + j) % n]);
  return [...path, ...path.slice(1, -1).reverse().map((q) => mirrorIn(L, q))];
}
const moved = (pts, deg, flip) => { const a = deg * RAD, s = Math.sin(a), c = Math.cos(a); return pts.map(([x, y]) => { const X = x * c - y * s, Y = x * s + y * c; return [flip ? -X : X, Y]; }); };
/* Are two outlines the same shape in the same place (to 0.5 mm)? Every corner of each lies on the other. */
function sameOutline(A, B) {
  const near = (P, Q) => P.every((p) => { for (let i = 0; i < Q.length; i++) { const a = Q[i], b = Q[(i + 1) % Q.length], u = G.sub(b, a), L = G.dot(u, u) || 1, t = Math.max(0, Math.min(1, G.dot(G.sub(p, a), u) / L)); if (G.dist(p, G.add(a, G.mul(u, t))) < 0.05) return true; } return false; });
  return near(A, B) && near(B, A);
}
const toOrigin = (pts) => { const b = G.bounds(pts); return { pts: pts.map((q) => [q[0] - b.x0, q[1] - b.y0]), x0: b.x0, y0: b.y0, w: b.w, h: b.h }; };
/* Turned over, is it still the same piece (a rectangle, a band)? Then two of them can be cut double. */
function symmetric(cut, base) {
  const a = toOrigin(moved(cut, base, false)).pts, b = toOrigin(moved(cut, base, true)).pts, c = toOrigin(moved(cut, base + 180, true)).pts;
  return sameOutline(a, b) || sameOutline(a, c);
}

/* ------------------------------------------------------------ the raster */
/* The cells a shape covers when its corner box starts dx cm into a cell: the outline grown by `pad`, and all inside it.
   Rows of runs [row, first, last]; rows and columns may be -1 (the growth past the corner). */
function mask(pts, dx, pad) {
  const b = G.bounds(pts), nc = Math.floor((dx + b.w + pad) / CELL) + 3, nr = Math.floor((b.h + pad) / CELL) + 3, bits = new Uint8Array(nc * nr), n = pts.length;
  const col = (x) => Math.floor((x + dx) / CELL) + 1, row = (y) => Math.floor(y / CELL) + 1;
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n], len = G.dist(p, q), k = Math.max(1, Math.ceil(len / STEP));
    for (let j = 0; j <= k; j++) { const x = p[0] + ((q[0] - p[0]) * j) / k, y = p[1] + ((q[1] - p[1]) * j) / k, c0 = col(x - pad), c1 = col(x + pad), r0 = row(y - pad), r1 = row(y + pad); for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) bits[r * nc + c] = 1; }
  }
  for (let r = 1; r < nr; r++) {                                      // inside: between crossings of the line through the cell centres
    const yc = (r - 0.5) * CELL, xs = [];
    for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n]; if ((p[1] <= yc) !== (q[1] <= yc)) xs.push(p[0] + ((yc - p[1]) / (q[1] - p[1])) * (q[0] - p[0])); }
    xs.sort((a, c) => a - c);
    for (let k = 0; k + 1 < xs.length; k += 2) { const c0 = Math.ceil((xs[k] + dx) / CELL - 0.5) + 1, c1 = Math.floor((xs[k + 1] + dx) / CELL - 0.5) + 1; for (let c = Math.max(0, c0); c <= Math.min(nc - 1, c1); c++) bits[r * nc + c] = 1; }
  }
  const runs = [];
  for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) { if (!bits[r * nc + c]) continue; let e = c; while (e + 1 < nc && bits[r * nc + e + 1]) e++; runs.push(r - 1, c - 1, e - 1); c = e; }
  /* the middle rows first: where two shapes clash they mostly clash there, so a place that will not do is given up sooner */
  const order = Array.from({ length: runs.length / 3 }, (_, i) => i).sort((i, j) => Math.abs(runs[i * 3] - nr / 2) - Math.abs(runs[j * 3] - nr / 2));
  return Int16Array.from(order.flatMap((i) => [runs[i * 3], runs[i * 3 + 1], runs[i * 3 + 2]]));
}
class Grid {
  constructor(cols) { this.cols = cols; this.rows = []; this.sums = []; }
  free(m, cx, cy) {
    const { cols, sums } = this, n = sums.length;
    for (let i = 0; i < m.length; i += 3) { const r = cy + m[i]; if (r < 0 || r >= n) continue; const a = Math.max(0, cx + m[i + 1]), b = Math.min(cols - 1, cx + m[i + 2]); if (a > b) continue; const s = sums[r]; if (s[b + 1] !== s[a]) return false; }
    return true;
  }
  put(m, cx, cy) {
    const { cols } = this, hit = new Set();
    for (let i = 0; i < m.length; i += 3) { const r = cy + m[i]; if (r < 0) continue; while (this.rows.length <= r) { this.rows.push(new Uint8Array(cols)); this.sums.push(new Uint16Array(cols + 1)); } const a = Math.max(0, cx + m[i + 1]), b = Math.min(cols - 1, cx + m[i + 2]); if (a > b) continue; this.rows[r].fill(1, a, b + 1); hit.add(r); }
    for (const r of hit) { const row = this.rows[r], s = this.sums[r]; for (let c = 0; c < cols; c++) s[c + 1] = s[c] + row[c]; }
  }
}

/* ------------------------------------------------------------ what is laid, for one cloth and one way of laying it */
function itemsFor(pat, role, st, layout) {
  const usable = (layout === 'folded' ? st.width_cm / 2 : st.width_cm - st.selvedge_cm) - st.selvedge_cm, pad = st.gap_cm / 2 + SLACK, items = [], notes = [];
  const rots = st.nap ? [0] : st.crosswise_ok ? [0, 180, 90, 270] : [0, 180];
  for (const [id, pc] of Object.entries(pat.pieces)) {
    if (roleOf(pc) !== role) continue;
    const base = turn(pc), cut = foldCut(pc, TOL), n = pc.cut || 1, L = foldLine(pc), name = M.pieceName(pat, id);
    if (!pc.grain) notes.push(`${name} has no grainline: it is laid as it was drafted.`);
    const shape = (src, rot, flip, whole) => { const o = toOrigin(moved(src, base + rot, flip)); return { rot, flip, whole, pts: o.pts, ox: o.x0, oy: o.y0, w: o.w, h: o.h, dx: 0, cx: null, mask: null }; };
    const lays = [];                                                 // { variants, layers, on_fold }, one for each thing laid down
    if (layout === 'open') {
      const src = L ? unfolded(pc, TOL) : cut;
      for (let k = 0; k < n; k++) { const flip = !L && !!pc.mirror && k % 2 === 1; lays.push({ variants: rots.map((r) => shape(src, r, flip, !!L)), layers: 1 }); }
    } else if (L) {
      const dir = G.unit(G.sub(moved(L, base, false)[1], moved(L, base, false)[0]));
      if (Math.abs(dir[0]) > 0.01) {                                 // its fold edge is not along the grain: no lengthwise fold can take it
        for (let k = 0; k < n; k++) lays.push({ variants: rots.map((r) => shape(unfolded(pc, TOL), r, false, true)), layers: 2 });
        notes.push(`${name}: its fold edge does not lie along the grain, so on folded cloth it is cut whole through both layers (${n} to spare).`);
      } else for (let k = 0; k < n; k++) lays.push({ on_fold: true, layers: 2, variants: rots.filter((r) => r % 180 === 0).map((r) => {
        const line = moved(L, base + r, false)[0][0], mid = G.polyCentroid(moved(cut, base + r, false))[0], v = shape(cut, r, mid > line, false), lx = (mid > line ? -line : line) - v.ox;
        v.w = lx; v.cx = Math.floor((usable - lx) / CELL + 1e-9); v.dx = usable - lx - v.cx * CELL; return v;   // the fold line of the piece on the fold of the cloth
      }) });
    } else {
      if (n > 1 && !pc.mirror && !symmetric(cut, base)) return { ok: false, why: `${name} is cut ${n} the same way round, which folded cloth cannot give (it gives mirror images). Laid open.` };
      for (let k = 0; k < Math.ceil(n / 2); k++) lays.push({ layers: 2, variants: rots.flatMap((r) => [shape(cut, r, false, false)]) });
      if (n % 2) notes.push(`${name} is cut ${n}: on folded cloth one more comes out of the under layer, to spare.`);
    }
    const area = Math.abs(G.polyArea(lays[0].variants[0] ? lays[0].variants[0].pts : cut));
    lays.forEach((l, k) => { for (const v of l.variants) v.fits = v.cx != null ? v.cx >= 0 : v.w <= usable + 1e-9; items.push({ id, name, copy: k + 1, base, area, ...l }); });
  }
  for (const it of items) for (const v of it.variants) if (v.fits && !v.mask) v.pad = pad;
  return { ok: true, items, notes, usable, pad };
}
const ORDERS = [
  ['area', (a, b) => b.area - a.area],
  ['length', (a, b) => b.variants[0].h - a.variants[0].h || b.area - a.area],
  ['width', (a, b) => b.variants[0].w - a.variants[0].w || b.area - a.area],
  ['fold first', (a, b) => (b.on_fold ? 1 : 0) - (a.on_fold ? 1 : 0) || b.area - a.area],
];
function lay(set, st, layout, cmp) {
  const cols = Math.floor(set.usable / CELL + 1e-9), grid = new Grid(cols), placed = [], unplaced = [], order = set.items.map((it, i) => [it, i]).sort((a, b) => cmp(a[0], b[0]) || a[1] - b[1]).map((k) => k[0]);
  let used = 0;
  for (const it of order) {
    let best = null;
    for (const v of it.variants) {
      if (!v.fits) continue; v.mask ||= mask(v.pts, v.dx, set.pad);
      const cmax = v.cx != null ? v.cx : Math.floor((set.usable - v.w) / CELL + 1e-9), cmin = v.cx != null ? v.cx : 0;
      for (let cy = 0; ; cy++) {
        const top = Math.max(used, cy * CELL + v.h); if (best && top > best.top + 1e-9) break;
        let cx = -1; for (let c = cmin; c <= cmax; c++) if (grid.free(v.mask, c, cy)) { cx = c; break; }
        if (cx < 0) continue;
        if (!best || top < best.top - 1e-9 || (Math.abs(top - best.top) < 1e-9 && (cy < best.cy || (cy === best.cy && cx < best.cx)))) best = { v, cx, cy, top };
        break;
      }
    }
    if (!best) { unplaced.push(it); continue; }
    const { v, cx, cy } = best, x = st.selvedge_cm + cx * CELL + v.dx - v.ox, y = cy * CELL - v.oy, at = (q) => [M.round(q[0] + x + v.ox, 3), M.round(q[1] + y + v.oy, 3)];
    grid.put(v.mask, cx, cy); used = Math.max(used, cy * CELL + v.h);
    placed.push({ it, v, x: M.round(x, 3), y: M.round(y, 3), outline: v.pts.map(at) });
  }
  return { placed, unplaced, used, layout, set };
}

/* ------------------------------------------------------------ one cloth */
/* { role, ok, used_cm, width_cm, length_cm, layout: 'folded' | 'open', laid_cm (the width as it lies), fold_x, placed: [{ piece, copy,
     x, y, rot, flip, whole, layers, on_fold, outline, grain }], overflow: null | { over_cm, pieces, too_wide }, efficiency, notes, ms } */
export function nestRole(pat, role, stock) {
  const st = readStock(stock), t0 = now(), notes = [], ways = st.folded === 'auto' ? ['folded', 'open'] : [st.folded === 'lengthwise' ? 'folded' : 'open'];
  let best = null;
  for (const layout of ways) {
    const set = itemsFor(pat, role, st, layout); if (!set.ok) { notes.push(set.why); continue; } if (!set.items.length) continue;
    for (const [, cmp] of ORDERS) { const r = lay(set, st, layout, cmp); if (!best || r.unplaced.length < best.unplaced.length || (r.unplaced.length === best.unplaced.length && r.used < best.used - 1e-9)) best = r; }
  }
  const out = { role, ok: false, used_cm: 0, width_cm: st.width_cm, length_cm: st.length_cm, layout: ways[0], laid_cm: st.width_cm, fold_x: null, placed: [], overflow: null, efficiency: 0, notes, ms: 0 };
  if (!best) { if (!notes.length) notes.push(`No piece is cut from the ${role} cloth.`); out.ms = now() - t0; return out; }
  out.layout = best.layout; out.laid_cm = best.layout === 'folded' ? st.width_cm / 2 : st.width_cm; if (best.layout === 'folded') out.fold_x = st.width_cm / 2;
  notes.push(...best.set.notes);
  let area = 0;
  out.placed = best.placed.map(({ it, v, x, y, outline }) => {
    const pc = pat.pieces[it.id]; area += it.area * it.layers;
    const g = pc.grain ? moved(pc.grain, it.base + v.rot, v.flip).map((q) => [M.round(q[0] + x, 3), M.round(q[1] + y, 3)]) : null;
    return { piece: it.id, copy: it.copy, x, y, rot: v.rot, flip: v.flip, whole: v.whole, layers: it.layers, on_fold: !!it.on_fold, outline, grain: g };
  });
  out.used_cm = M.round(Math.max(0, ...out.placed.flatMap((p) => p.outline.map((q) => q[1]))), 2);
  out.efficiency = out.used_cm > 0 ? M.round(area / (st.width_cm * out.used_cm), 3) : 0;
  const wide = [...new Set(best.unplaced.map((it) => it.id))], past = st.length_cm == null ? [] : [...new Set(out.placed.filter((p) => p.outline.some((q) => q[1] > st.length_cm + 1e-6)).map((p) => p.piece))];
  for (const id of wide) { const it = best.unplaced.find((k) => k.id === id); notes.push(`${it.name} is ${Math.min(...it.variants.map((v) => v.w)).toFixed(1)} cm across as it is laid; the cloth has ${best.set.usable.toFixed(1)} cm${best.layout === 'folded' ? ' folded' : ''}.`); }
  if (wide.length || past.length) out.overflow = { over_cm: st.length_cm == null ? 0 : M.round(Math.max(0, out.used_cm - st.length_cm), 2), pieces: past, too_wide: wide };
  out.ok = !out.overflow; out.ms = now() - t0; return out;
}
/* Every cloth the pattern is cut from. stock: { [role]: { width_cm, length_cm, … } }. A cloth with no width given is not laid. */
export function nest(pat, stock = {}) {
  const roles = {}, notes = []; let ok = true, used = 0, ms = 0;
  for (const role of rolesOf(pat)) {
    const s = stock[role]; if (!s || !(Number(s.width_cm) > 0)) { roles[role] = null; ok = false; notes.push(`The ${role} cloth has no width given.`); continue; }
    const r = nestRole(pat, role, s); roles[role] = r; ok = ok && r.ok; used += r.used_cm; ms += r.ms;
  }
  return { ok, roles, used_cm: M.round(used, 2), notes, ms };
}

/* ------------------------------------------------------------ when it does not fit */
const metres = (cm) => `${(cm / 100).toFixed(2)} m`;
const isSleeve = (pat, id) => /sleeve/i.test(id) || /sleeve/i.test(M.pieceName(pat, id));
/* A piece taken off the fold: two halves with a seam where the fold was. There is no step for it, so it is only tried here. */
function offFold(pat, id) {
  const p = M.clone(pat), pc = p.pieces[id]; for (const f of M.foldEdges(pc)) M.edgeOf(pc, f).sa = 1.5; delete pc.fold; pc.cut = 2 * (pc.cut || 1); pc.mirror = true; return p;
}
/* A piece made narrower along one of its edges, as a smaller gather ratio would have it. */
function narrowed(pat, id, edgeId, k) {
  const p = M.clone(pat), pc = p.pieces[id], e = M.edgeOf(pc, edgeId), o = pc.points[e.from], u = G.unit(G.sub(pc.points[e.to], o)), f = (q) => G.add(q, G.mul(u, (k - 1) * G.dot(G.sub(q, o), u)));
  for (const n of Object.keys(pc.points)) pc.points[n] = f(pc.points[n]);
  for (const x of pc.edges) if (x.curve) x.curve = x.curve.map(f);
  if (pc.grain) pc.grain = pc.grain.map(f); return p;
}
/* What could be done about a cloth that is too short or too narrow. Every fix is tried by laying the pattern out again with it,
   and only those that help are given: [{ id, text, saves_cm, fits, steps?, set?, taste? }], the ones that make it fit first.
   steps are steps for the pattern (draper/steps.js); set is a change to the stock. saves_cm is the length it saves (null when a
   piece could not be laid at all before). */
export function suggest(pat, stock, result) {
  if (!result || result.ok || !result.overflow) return [];
  const st = readStock(stock), role = result.role, out = [], ids = Object.keys(pat.pieces).filter((id) => roleOf(pat.pieces[id]) === role), nm = (id) => M.pieceName(pat, id);
  const stuck = result.overflow.too_wide.length;
  const offer = (id, text, r, more = {}) => {
    if (!r) return false; const wide = r.overflow ? r.overflow.too_wide.length : 0, saves = M.round(result.used_cm - r.used_cm, 1);
    if (wide > stuck || (wide === stuck && saves < 1)) return false;
    const shown = stuck && wide < stuck ? null : saves; out.push({ id, text: text(r, shown), saves_cm: shown, fits: r.ok, ...more }); return true;
  };
  const again = (p, s) => { try { return nestRole(p, role, s); } catch (e) { if (!(e instanceof M.DraperError)) throw e; return null; } };
  const saved = (s) => (s == null ? ' Then every piece goes on the cloth.' : ` Saves ${s.toFixed(0)} cm.`);
  /* 1. across the cloth */
  if (!st.nap && !st.crosswise_ok) offer('crosswise', (r, s) => { const t = [...new Set(r.placed.filter((p) => p.rot % 180).map((p) => nm(p.piece)))]; return `Cut ${t.join(', ')} across the cloth.${saved(s)} A piece cut crosswise hangs differently: most wovens give more across than along.`; }, (() => { const r = again(pat, { ...st, crosswise_ok: true }); return r && r.placed.some((p) => p.rot % 180) ? r : null; })(), { set: { crosswise_ok: true } });
  /* 2. a seam: the widest pieces, never a sleeve. On the fold: two halves and a centre seam. Otherwise: cut in two along the grain. */
  const across = (id) => { const pc = pat.pieces[id]; return G.bounds(moved(unfolded(pc, 0.05), turn(pc), false)).w; };
  for (const id of ids.filter((k) => !isSleeve(pat, k) && !/facing/i.test(k)).sort((a, b) => across(b) - across(a)).slice(0, 3)) {
    const pc = pat.pieces[id];
    if (M.foldEdges(pc).length) { offer(`seam:${id}`, (r, s) => `Add a seam: cut ${nm(id)} as two halves with a centre seam (1.5 cm allowance) and not on the fold.${saved(s)}`, again(offFold(pat, id), st)); continue; }
    const b = G.bounds(M.outlinePoly(pc, 0.05)), g = pc.grain ? G.unit(G.sub(pc.grain[1], pc.grain[0])) : [0, -1], c = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], far = b.w + b.h;
    const step = { op: 'split', piece: id, line: [G.add(c, G.mul(g, -far)), G.add(c, G.mul(g, far))].map((q) => [M.round(q[0], 2), M.round(q[1], 2)]) };
    let p2 = null; try { p2 = T.run(pat, step).pattern; } catch (e) { if (!(e instanceof M.DraperError)) throw e; }
    if (p2) offer(`seam:${id}`, (r, s) => `Add a seam: cut ${nm(id)} in two along the grain.${saved(s)}\n${T.format(step)}`, again(p2, st), { steps: [step] });
  }
  /* 3. a narrower hem, and a facing in two pieces */
  { const hems = ids.flatMap((id) => pat.pieces[id].edges.filter((e) => (e.sa || 0) >= 2).map((e) => ({ op: 'allowance', piece: id, edge: e.id, width: 1.5 })));
    if (hems.length) { let p2 = pat, okay = true; for (const s of hems) { try { p2 = T.run(p2, s).pattern; } catch (e) { if (!(e instanceof M.DraperError)) throw e; okay = false; } }
      if (okay) offer('hem', (r, s) => `Take the hem allowance down to 1.5 cm on ${[...new Set(hems.map((h) => nm(h.piece)))].join(', ')} (a narrower turned hem).${saved(s)}`, again(p2, st), { steps: hems }); }
    for (const id of ids.filter((k) => /facing/i.test(k) && M.foldEdges(pat.pieces[k]).length)) offer(`piece:${id}`, (r, s) => `Piece ${nm(id)}: cut it in two with a seam where its fold is.${saved(s)}`, again(offFold(pat, id), st)); }
  /* 4. the other way of laying it */
  if (st.folded !== 'auto') offer('layout', (r, s) => `Lay it ${r.layout === 'folded' ? 'folded lengthwise' : 'open, in a single layer'}.${saved(s)}`, (() => { const r = again(pat, { ...st, folded: 'auto' }); return r && r.layout !== result.layout ? r : null; })(), { set: { folded: 'auto' } });
  /* 5. less gathering: a taste call */
  { let p2 = pat; const said = [];
    for (const s of pat.seams || []) {
      if (!(s.gather > 1.5) || !Array.isArray(s.b)) continue;
      for (const run of s.b) { if (!ids.includes(run.piece) || run.edges.length !== 1) continue; const k = 1.5 / s.gather, pc = p2.pieces[run.piece], len = M.edgeLength(pc, M.edgeOf(pc, run.edges[0])); p2 = narrowed(p2, run.piece, run.edges[0], k); said.push(`${nm(run.piece)} ${(len * (1 - k)).toFixed(1)} cm narrower (${M.seamName(s)} ${s.gather} to 1.5)`); }
    }
    if (said.length) offer('gather', (r, s) => `Gather less: ${said.join('; ')}.${saved(s)} A taste call: it will be less full. Change the piece's width in its own step.`, again(p2, st), { taste: true }); }
  /* 6. more cloth */
  if (!stuck && st.length_cm != null) { const more = Math.ceil((result.used_cm - st.length_cm) / 10 - 1e-9) * 10; out.push({ id: 'buy', text: `Buy ${more} cm more: ${metres(st.length_cm + more)} in all, of the same width.`, saves_cm: 0, fits: true, buy_cm: more }); }
  return out.sort((a, b) => (b.fits ? 1 : 0) - (a.fits ? 1 : 0));
}
/* One line that says how a cloth came out. */
export function say(r) {
  if (!r) return 'Give the width of the cloth.';
  const how = r.layout === 'folded' ? 'folded lengthwise' : 'open, single layer';
  if (!r.placed.length && !r.overflow) return r.notes[0] || 'Nothing to lay.';
  if (r.overflow && r.overflow.too_wide.length) return `! Too narrow: ${r.overflow.too_wide.length === 1 ? 'one piece does' : `${r.overflow.too_wide.length} pieces do`} not fit across the cloth.`;
  if (r.length_cm == null) return `Needs ${metres(r.used_cm)}, ${how}.`;
  return r.ok ? `Fits: ${metres(r.used_cm)} of ${metres(r.length_cm)} used, ${how}.` : `! ${r.overflow.over_cm.toFixed(0)} cm short: needs ${metres(r.used_cm)}, there is ${metres(r.length_cm)} (${how}).`;
}
