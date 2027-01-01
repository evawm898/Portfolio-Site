#!/usr/bin/env node
/* verify-frame-tracery.mjs — the compass tracery (docs/frame-charter.md §20,
   docs/frame-tracery-grammar.md), the Tracery choice's `compass`, and Meyer's frames, the Composition choice.

     node tools/verify-frame-tracery.mjs [--base <worktree>] [--only <regex>] [--jobs n]
     node tools/verify-frame-tracery.mjs --negative-control [--mutant=a,b]

     T0  the option absent, every frame is the base's: STL and SVG byte for byte
         (--base), and the option's own controls move nothing while it is absent
     T1  six of Billings' designs, built by the generator from their operation
         lists as round frames, against the REDRAWN SVG FILES (which share no
         code with it): the worst distance either way, in print mm
     T2  a circle fitted into a space touches at least three things in it
     T3  the first order stands ON the molding's inner edge (offsetCurve's), the
         arch meets itself without a corner except at the apex
     T4  no bar narrower or lower than the feature, no opening smaller, both
         read off the RELIEF'S OWN TRIANGLES
     T5  watertight, one region
     T6  a window is its own mirror image, vertex for vertex, in the relief
     T7  every foil stands in its bar: no cusp floats
     T8  what was left out is told; the seed walks (many designs, each the same
         every time)
     T9  Meyer's weights: the table restated, the two kinds chosen by shape, and
         the ornament on the frame follows them

   What it does NOT see: whether a window is beautiful; whether an operation
   list is what Billings meant (that is the ink measurement in the grammar, §3);
   gaps that narrow to a point between two touching bars, which every circle
   makes and which are reported nowhere. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : null; };
const F = 1.0;                                   // the feature, restated (registry MIN_FEATURE_MM)
const C = { tracery: 'compass' };
const FAM = ['equilateral', 'lancet', 'drop', 'ogee', 'four-centred'];
const DES = { I: '001', XI: '011', XXI: '021', LIV: '054', LV: '055', LXXXIII: '083' };
const roundel = (d) => ({ ...C, skeleton: 'oval', aspect: 1, height: 200, moldingWidth: 14, tracDesign: d, tracBar: 0.36 });

/* the rows: every family with every count of lights, depth and seed walking */
const ROWS = [
  ...FAM.flatMap((tracFamily, i) => [1, 2, 3, 4].map((tracLights, j) => ({ name: `${tracFamily} × ${tracLights}, depth ${1 + (i + j) % 3}`, p: { tracFamily, tracLights, tracDepth: 1 + (i + j) % 3, tracSeed: 7 * i + 3 * j + 1 } }))),
  { name: 'depth 4', p: { tracLights: 4, tracDepth: 4, tracSeed: 6, tracFamily: 'drop' } },
  { name: 'printed 80 mm high (bars floored)', p: { printHeight: 80, tracLights: 3, tracDepth: 3, tracSeed: 5 } },
  { name: 'thinnest bar', p: { tracBar: 0.12, tracDepth: 3, tracSeed: 8 } },
  { name: 'thickest bar', p: { tracBar: 0.5, tracLights: 3, tracDepth: 3, tracSeed: 3 } },
  { name: 'cusp 40°', p: { tracCusp: 40, tracSeed: 14 } }, { name: 'cusp 130°', p: { tracCusp: 130, tracLights: 3, tracSeed: 14 } },
  { name: 'no foils', p: { tracFoil: 'none', tracLights: 4, tracSeed: 11 } }, { name: 'sexfoils', p: { tracFoil: '6', tracDepth: 1, tracSeed: 2 } },
  { name: 'no sill', p: { sill: 'none', tracLights: 3, tracSeed: 9 } }, { name: 'stepped sill, backed', p: { sill: 'stepped', lights: 'backed', tracSeed: 9 } },
  { name: 'stepped molding', p: { profilePreset: 'stepped', tracSeed: 21, tracFamily: 'lancet' } }, { name: 'flat molding, wide', p: { profilePreset: 'flat', width: 300, tracLights: 4, tracDepth: 3, tracSeed: 40 } },
].map((r) => ({ ...r, p: { ...C, ...r.p } }));
const DESIGN_ROWS = Object.keys(DES).map((d) => ({ name: `Billings ${d}`, design: d, p: roundel(d) }));
const MEYER_ROWS = [['portrait', { skeleton: 'rect' }], ['landscape', { skeleton: 'rect', width: 340, height: 220 }], ['oval', { skeleton: 'oval' }], ['circle', { skeleton: 'oval', aspect: 1, height: 300 }]].map(([n, p]) => ({ name: `Meyer, ${n}`, meyer: true, p: { meyer: 'auto', filigree: 'scrolls', ornBottom: 'on', ...p } }));
/* T0: frames that name none of this, over what the option's code sits beside */
const PLAIN = [{}, { mullions: 0, sill: 'none' }, { mullions: 4, pointedness: 1, sill: 'stepped' }, { lights: 'backed' }, { skeleton: 'rect' }, { skeleton: 'rect', cornerTreatment: 'eared', lights: 'recessed' }, { skeleton: 'oval', aspect: 1 },
  { filigree: 'scrolls' }, { filigree: 'scrolls', skeleton: 'rect', ornBottom: 'on' }, { filigree: 'scrolls', skeleton: 'oval' }, { filigree: 'scrolls', ornLayout: 'groups' }, { bandPattern: 'beading' }];
const INERT = { tracFamily: 'ogee', tracLights: 4, tracDepth: 4, tracFoil: '6', tracCusp: 130, tracBar: 0.5, tracSeed: 77, tracDesign: 'LV' };
// what must do nothing where its control is hidden: the tracery off an arch, the composition on one
const ELSEWHERE = (p) => ((p.skeleton || 'arch') === 'arch' ? { ...INERT, meyer: 'bi' } : { ...INERT, tracDesign: undefined, tracery: 'compass' });
// Eva's rulings of Jan 1: the plain arch and the standard composition stay the defaults, and a window fills twice
const RULED = { tracery: 'plain', meyer: 'off', tracDepth: 2 };

async function load(root) {
  const at = (f) => import(pathToFileURL(path.join(root, f)).href);
  return { G: await at('frame-geometry.js'), R: await at('frame-relief.js'), O: await at('frame-filigree.js'), P: await at('frame-pattern.js'), T: fs.existsSync(path.join(root, 'frame-tracery.js')) ? await at('frame-tracery.js') : null };
}
const build = (M, p) => { const m = M.P.withPattern(M.O.withOrnament(M.G.buildFrame(p))); return { m, r: M.R.buildRelief(m) }; };
const sameBytes = (a, b) => a.length === b.length && Buffer.compare(Buffer.from(a.buffer || a), Buffer.from(b.buffer || b)) === 0;

/* the redrawn SVG as polylines in units of the design's radius */
function redrawn(id) {
  const d = /<path[^>]* d="([^"]+)"/.exec(fs.readFileSync(path.join(ROOT, `docs/img/tracery/billings-${DES[id]}.svg`), 'utf8'))[1];
  const n = (v) => +v, U = ([x, y]) => [(x - 95) / 90, (95 - y) / 90], out = [];
  let cur = null, at = null;
  for (const t of d.match(/[MLA][^MLA]*/g)) {
    const v = t.slice(1).trim().split(/[\s,]+/).map(n);
    if (t[0] === 'M') { cur = [U(v)]; at = v; out.push(cur); continue; }
    if (t[0] === 'L') { const a = at; for (let i = 1; i <= 60; i++) cur.push(U([a[0] + (v[0] - a[0]) * i / 60, a[1] + (v[1] - a[1]) * i / 60])); at = v; continue; }
    // A r r 0 0 0 x y — anticlockwise on the page's y-down axes, never more than a quarter
    const [r, , , , , x, y] = v, dx = x - at[0], dy = y - at[1], l = Math.hypot(dx, dy), h = Math.sqrt(Math.max(0, r * r - l * l / 4));
    const c = [(at[0] + x) / 2 + h * dy / l, (at[1] + y) / 2 - h * dx / l], a0 = Math.atan2(at[1] - c[1], at[0] - c[0]); let a1 = Math.atan2(y - c[1], x - c[0]); if (a1 > a0) a1 -= 2 * Math.PI;
    const k = Math.ceil(Math.abs(a1 - a0) / 0.01); for (let i = 1; i <= k; i++) { const a = a0 + (a1 - a0) * i / k; cur.push(U([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)])); }
    at = [x, y];
  }
  return out;
}
const segDist = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0; return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
const toLines = (p, L) => { let m = Infinity; for (const l of L) for (let i = 0; i + 1 < l.length; i++) { if (Math.min(l[i][0], l[i + 1][0]) - p[0] > m || p[0] - Math.max(l[i][0], l[i + 1][0]) > m) continue; const d = segDist(p, l[i], l[i + 1]); if (d < m) m = d; } return m; };

/* one row's findings: [clause, ok, detail] */
function judge(M, row) {
  const out = [], say = (c, ok, d) => out.push([c, ok, `${row.name}: ${d}`]);
  let m, r;
  try { ({ m, r } = build(M, row.p)); } catch (e) { return [['T5', false, `${row.name}: does not build — ${e.message}`]]; }
  const s = r.scale, P = r.positions;
  // an ornamented frame may leave a lone voxel (main does, on the landscape rectangle): nothing a feature across holds fewer than eight
  const a = M.R.analyzeStl(M.R.exportStl(r)), c = M.R.connected(r), one = c.comps === 1 || (row.meyer && c.sizes.filter((n) => n >= 8).length === 1);
  say('T5', a.boundary === 0 && one, `${(r.indices.length / 3).toLocaleString('en-US')} triangles, ${a.boundary} boundary edges, ${c.comps} region${c.comps === 1 ? '' : 's'} at ${c.cell} mm`);
  if (row.meyer) { meyer(M, m, row, say); return out; }
  const t = m.tracery; if (!t) { say('T5', false, 'no tracery was built'); return out; }
  if (Math.abs(t.scale - s) > 1e-9) say('T4', false, `the tracery was floored at scale ${t.scale}, the relief is built at ${s}`);

  if (row.design) {
    const { centre, R } = m.info.tracery, ref = redrawn(row.design);
    const ours = t.spines.map((sp) => { const l = sp.pts.map(([x, y]) => [(x - centre[0]) / R, (y - centre[1]) / R]); if (sp.closed) l.push(l[0]); return l; });
    let worst = 0;
    // a bar's end runs on past the design's own, by under half its half width, into what it meets:
    // that much is not his line, and must be buried in another bar
    let tails = 0, bare = 0;
    ours.forEach((l, k) => {
      const sp = t.spines[k], h = sp.bandWidth / 2 / R, L = [0]; for (let i = 1; i < l.length; i++) L.push(L[i - 1] + Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]));
      l.forEach((p, i) => {
        const d = toLines(p, ref), run = Math.min(L[i], L[L.length - 1] - L[i]);
        if (sp.closed || run > 0.41 * h || d * R * s < 0.02) { worst = Math.max(worst, d); return; }
        tails++; if (!ours.some((o, j) => j !== k && toLines(p, [o]) < t.spines[j].bandWidth / 2 / R)) bare++;
      });
    });
    for (const l of ref) for (let i = 0; i < l.length; i += 3) worst = Math.max(worst, toLines(l[i], ours));
    const mm = worst * R * s;
    say('T1', mm < 0.02 && bare === 0, `${ours.length} strokes, at most ${mm.toFixed(4)} mm from the redrawn SVG (${tails} end points run on into a bar${bare ? `, ${bare} of them into nothing` : ''}) at a ${(2 * R * s).toFixed(1)} mm opening`);
  }

  // T2: the exact strokes; a fitted circle touches three (or two on each side of the axis)
  if (!row.design) {
    let least = Infinity, bad = 0, n = 0;
    const st = t.strokes;
    st.forEach((q, i) => {
      if (q.g.p || Math.abs(Math.abs(q.g.a1 - q.g.a0) - 2 * Math.PI) > 1e-6) return;
      n++;
      const hits = [];
      st.forEach((o, j) => {
        if (j === i) return;
        // what stands INSIDE the circle was struck from it: only what it was fitted to counts
        const mid = o.g.p ? [(o.g.p[0] + o.g.q[0]) / 2, (o.g.p[1] + o.g.q[1]) / 2] : [o.g.c[0] + o.g.r * Math.cos((o.g.a0 + o.g.a1) / 2), o.g.c[1] + o.g.r * Math.sin((o.g.a0 + o.g.a1) / 2)];
        if (Math.hypot(mid[0] - q.g.c[0], mid[1] - q.g.c[1]) < q.g.r * (1 - 1e-4)) return;
        let at = null;
        if (o.g.p) { const dx = o.g.q[0] - o.g.p[0], dy = o.g.q[1] - o.g.p[1], k = ((q.g.c[0] - o.g.p[0]) * dx + (q.g.c[1] - o.g.p[1]) * dy) / (dx * dx + dy * dy); if (k >= -1e-6 && k <= 1 + 1e-6) at = [o.g.p[0] + k * dx, o.g.p[1] + k * dy]; }
        else { const dx = q.g.c[0] - o.g.c[0], dy = q.g.c[1] - o.g.c[1], l = Math.hypot(dx, dy); if (l > 1e-9) for (const sg of [1, -1]) { const w = [o.g.c[0] + sg * o.g.r * dx / l, o.g.c[1] + sg * o.g.r * dy / l]; let an = Math.atan2(w[1] - o.g.c[1], w[0] - o.g.c[0]); const lo = Math.min(o.g.a0, o.g.a1), hi = Math.max(o.g.a0, o.g.a1); while (an < lo - 1e-6) an += 2 * Math.PI; if (an <= hi + 1e-6 && Math.abs(Math.hypot(w[0] - q.g.c[0], w[1] - q.g.c[1]) - q.g.r) < 1e-6 * q.g.r + 1e-7) at = w; } }
        for (const e of [at, ...(o.g.p ? [o.g.p, o.g.q] : [o.g.a0, o.g.a1].map((z) => [o.g.c[0] + o.g.r * Math.cos(z), o.g.c[1] + o.g.r * Math.sin(z)]))]) if (e && Math.abs(Math.hypot(e[0] - q.g.c[0], e[1] - q.g.c[1]) - q.g.r) < 1e-6 * q.g.r + 1e-6 && !hits.some((z) => Math.hypot(z[0] - e[0], z[1] - e[1]) < 1e-4)) hits.push(e);
      });
      least = Math.min(least, hits.length); if (hits.length < 3) bad++;
    });
    say('T2', bad === 0, n ? `${n} circles, the least touched at ${least} points` : 'no circles in this window');
  }

  // T3: the boundary
  if (!row.design) {
    const head = m.spines.find((q) => q.id === 'head'), edge = M.G.offsetPoly(head, head.bandWidth / 2), ord = t.spines[0];
    const y0 = m.info.springY, on = ord.pts.filter((q) => q[1] >= y0 - 1e-9), top = Math.max(...on.map((q) => q[1])), w = ord.bandWidth;
    const far = on.map((q) => [Math.hypot(q[0], q[1] - top) < 2 * w, toLines(q, [edge]) * s]), off = Math.max(...far.filter((q) => !q[0]).map((q) => q[1])), tip = Math.max(...far.filter((q) => q[0]).map((q) => q[1]));
    let corner = 0, skew = 0; const J = new Set(head.joins);
    for (let i = 1; i + 1 < head.pts.length; i++) { if (J.has(i) || J.has(i - 1) || J.has(i + 1)) continue; const n0 = head.nrm[i - 1], n1 = head.nrm[i], n2 = head.nrm[i + 1]; corner = Math.max(corner, Math.acos(Math.min(1, n0[0] * n1[0] + n0[1] * n1[1])), Math.acos(Math.min(1, n1[0] * n2[0] + n1[1] * n2[1])));
      // and the points go where the normals say: along every chord, square to the mean of its two
      const q = head.pts[i + 1], o = head.pts[i], l = Math.hypot(q[0] - o[0], q[1] - o[1]); if (l > 1e-6) skew = Math.max(skew, Math.abs(((q[0] - o[0]) * (n1[0] + n2[0]) + (q[1] - o[1]) * (n1[1] + n2[1])) / 2 / l)); }
    const apex = head.pts[head.joins[0]];
    say('T3', off < 0.03 && tip < w / 2 * s - F / 2 && J.size === 1 && apex[0] === 0 && corner * 180 / Math.PI < 1.6 && skew < 0.004, `the first order is at most ${off.toFixed(4)} mm off the molding's inner edge, ${tip.toFixed(3)} at the apex, where the molding is mitred and stands ${(w / 2 * s).toFixed(2)} into it; one corner, on the axis; the steepest step ${(corner * 180 / Math.PI).toFixed(2)}°, no chord more than ${(Math.asin(skew) * 180 / Math.PI).toFixed(2)}° off its normals`);
  }

  // T4: bars off the mesh
  const parts = r.parts.filter((q) => q.kind === 'band' && (q.id === 'order' || /^tracery/.test(q.id)));
  let width = Infinity, crown = Infinity, bareEnds = 0, ends = 0;
  const spineOf = new Map(t.spines.map((sp) => [sp.id, sp]));
  for (const q of parts) {
    const V = (v, col) => { const k = 3 * q.T(v, col); return [P[k], P[k + 1], P[k + 2]]; };
    // an end that dips is not a bar any more: it must stand inside one
    const sp = spineOf.get(q.id), dips = (v) => sp.sink && sp.sink[v] < 1;
    if (!q.closed) for (const v of [0, q.V - 1]) if (dips(v)) { ends++; if (!t.spines.some((o) => o !== sp && toLines(sp.pts[v], [o.closed ? [...o.pts, o.pts[0]] : o.pts]) < o.bandWidth / 2)) bareEnds++; }
    for (let v = 0; v < q.V; v++) {
      if (dips(v)) continue; const A = V(v, 0), B = V(v, q.C - 1); width = Math.min(width, Math.hypot(A[0] - B[0], A[1] - B[1])); let z = 0; for (let k = 0; k < q.C; k++) z = Math.max(z, V(v, k)[2]); crown = Math.min(crown, z - r.plateT); }
  }
  say('T4', width >= F - 1e-4 && crown >= F - 1e-4 && bareEnds === 0, `${ends} ends dip under another bar${bareEnds ? `, ${bareEnds} under nothing` : ''}; thinnest bar ${width.toFixed(4)} mm, lowest crown ${crown.toFixed(4)} mm`);
  // openings off the mesh: the plan of every triangle, then the holes in it
  if (row.p.lights !== 'backed') {
    const cell = 0.12, x0 = -r.info.widthMm / 2 - 1, W = Math.ceil((r.info.widthMm + 2) / cell), H = Math.ceil((row.p.printHeight || 180) / cell) + 20, g = new Uint8Array(W * H), I = r.indices, yb = m.box.y0 * s - 1;
    for (let k = 0; k < I.length; k += 3) {
      const A = 3 * I[k], B = 3 * I[k + 1], D = 3 * I[k + 2];
      if (P[A + 2] || P[B + 2] || P[D + 2]) continue;            // the undersides alone: every part has one, at z = 0
      const ax = (P[A] - x0) / cell, ay = (P[A + 1] - yb) / cell, bx = (P[B] - x0) / cell, by = (P[B + 1] - yb) / cell, cx = (P[D] - x0) / cell, cy = (P[D + 1] - yb) / cell, det = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (!det) continue;
      for (let j = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)); j < Math.min(H, Math.max(ay, by, cy) - 0.5 + 1e-9); j++) for (let i = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)); i < Math.min(W, Math.max(ax, bx, cx) - 0.5 + 1e-9); i++) {
        const px = i + 0.5, py = j + 0.5, u = ((px - ax) * (cy - ay) - (cx - ax) * (py - ay)) / det, v = ((bx - ax) * (py - ay) - (px - ax) * (by - ay)) / det;
        if (u >= -1e-9 && v >= -1e-9 && u + v <= 1 + 1e-9) g[j * W + i] = 1;
      }
    }
    const seen = new Uint8Array(W * H); let small = Infinity, holes = 0, under = 0;
    for (let q = 0; q < W * H; q++) {
      if (g[q] || seen[q]) continue;
      const cells = [q]; seen[q] = 1; let edge = false;
      for (let k = 0; k < cells.length; k++) { const i = cells[k] % W, j = (cells[k] - i) / W; if (!i || !j || i === W - 1 || j === H - 1) edge = true; for (let e = 0; e < 9; e++) { const di = e % 3 - 1, dj = (e / 3 | 0) - 1; const x = i + di, y = j + dj; if (x < 0 || y < 0 || x >= W || y >= H) continue; const n = y * W + x; if (!g[n] && !seen[n]) { seen[n] = 1; cells.push(n); } } }
      if (edge || cells.length < 4) continue;                     // under four cells (0.06 mm²) is the grid's own noise
      holes++; if (cells.length > 4000) continue;
      // the largest disc in it: each cell's distance to the nearest solid one
      let best = 0; for (const z of cells) { const i = z % W, j = (z - i) / W; let R2 = Infinity; const lim = 14; for (let b = -lim; b <= lim; b++) for (let e = -lim; e <= lim; e++) { const d = b * b + e * e; if (d < R2 && g[(j + b) * W + i + e]) R2 = d; } best = Math.max(best, Math.min(R2, lim * lim)); }
      const dia = 2 * (Math.sqrt(best) - 0.5) * cell; small = Math.min(small, dia); if (dia < F - 2 * cell) under++;
    }
    say('T4', under === 0, `${holes} openings in the relief's plan, the smallest ${Number.isFinite(small) ? `${small.toFixed(2)} mm` : 'large'} across (read on a ${cell} mm grid), ${t.webs.length} left solid`);
  }

  // T6: the mirror, off the mesh
  if (!row.design) {
    const key = (x, y, z) => `${Math.round(x * 2e3)},${Math.round(y * 2e3)},${Math.round(z * 2e3)}`, set = new Set(), pts = [];
    for (const q of parts) for (let k = q.base; k < q.base + 2 * q.V * q.C; k++) { const v = [P[3 * k], P[3 * k + 1], P[3 * k + 2]]; pts.push(v); set.add(key(...v)); }
    let lost = 0, ex = null;
    for (const [x, y, z] of pts) { let ok = false; for (const dx of [0, 5e-4, -5e-4]) for (const dy of [0, 5e-4, -5e-4]) for (const dz of [0, 5e-4, -5e-4]) if (!ok && set.has(key(-x + dx, y + dy, z + dz))) ok = true; if (!ok) { lost++; ex = ex || [x, y, z]; } }
    say('T6', lost === 0, `${pts.length} vertices, ${lost} without a mirror image within 0.001 mm${ex ? ` (first at ${ex.map((v) => v.toFixed(2)).join(', ')})` : ''}`);
  }

  // T7: every foil's every lobe reaches into the bar it stands in
  if (!row.design) {
    let worst = -Infinity, lobes = 0;
    const others = (sp) => t.spines.filter((o) => o !== sp && o.order < sp.order);
    for (const sp of t.spines) {
      if (sp.bar !== 'foil' && sp.bar !== 'head') continue;
      const J = sp.joins, n = sp.pts.length, runs = sp.closed ? J.map((j, i) => [j, J[(i + 1) % J.length] + (i + 1 >= J.length ? n : 0)]) : [0, ...J, n - 1].slice(0, -1).map((j, i, A) => [j, A[i + 1] ?? n - 1]);
      const O = others(sp).map((o) => ({ l: o.closed ? [...o.pts, o.pts[0]] : o.pts, h: o.bandWidth / 2 }));
      for (const [a0, a1] of runs) {
        lobes++; let near = Infinity;
        for (let i = a0; i <= a1; i++) { const p = sp.pts[i % n]; for (const o of O) near = Math.min(near, toLines(p, [o.l]) - o.h); }
        worst = Math.max(worst, near * s);
      }
    }
    say('T7', !lobes || worst < 0.25 * F, lobes ? `${lobes} foils, each in its bar (the shallowest ${worst.toFixed(3)} mm past the bar's own edge)` : 'no foils in this window');
  }
  say('T8', t.webs.length === r.parts.filter((q) => q.kind === 'web').length || row.p.lights === 'backed', `${t.webs.length} webs told and built`);
  say('T8', !t.webs.length || r.info.told.some((q) => q.startsWith(`${t.webs.length} opening`)), t.webs.length ? 'the read-out says how many' : 'nothing left out');
  return out;
}

/* T9, restated from the grammar's table */
const TABLE = { mon: { top: 1, bottom: 0.8, corner: 0.55, side: 0.45 }, bi: { top: 0.6, bottom: 0.6, corner: 0.8, side: 0.6 } };
function meyer(M, m, row, say) {
  const oval = m.info.kind === 'oval', kind = m.box.y1 - m.box.y0 > m.box.x1 - m.box.x0 ? 'mon' : 'bi', W = TABLE[kind];
  const plain = build(M, { ...row.p, meyer: 'off' }).m;
  const runs = (q) => q.ornament.weight.runs, bad = [];
  // the ornament's own record of each run's weight, sampled as it was built
  for (const g of runs(m)) {
    const at = (id) => (/^top/.test(id) ? 'top' : /^bottom/.test(id) ? 'bottom' : oval ? 'side' : 'corner');
    const p = m.ornament.curves.filter((q) => q.kind === 'stem' && q.run === g.id)[0]; if (!p) continue;
    // the stem's width is linear in the weight: read the weight back off its first and last thirds' widest rows
    const w = (from) => { const n = p.w.length, k = Math.floor(n / 4), sl = from ? p.w.slice(0, k) : p.w.slice(n - k); return Math.max(...sl); };
    const a = W[at(g.from)], b = W[at(g.to)];
    if (Math.abs(a - b) > 0.05 && (a > b) !== (w(true) > w(false))) bad.push(`${g.id}: ${g.from} should outweigh ${g.to}`);
  }
  const fn = M.T.meyerWeight(kind, oval, { crest: 1, bottom: 0.7 }), ends = oval ? [[1, 0.75, W.top, W.side], [0.75, 0.7, W.side, W.bottom]] : [[1, 0.75, W.top, W.corner], [0.75, 0.75, W.corner, W.corner], [0.75, 0.7, W.corner, W.bottom]];
  for (const [Aa, Ab, wa, wb] of ends) { if (Math.abs(fn(0, 10, Aa, Ab) - wa) > 1e-12 || Math.abs(fn(10, 10, Aa, Ab) - wb) > 1e-12) bad.push(`ends ${Aa}→${Ab} read ${fn(0, 10, Aa, Ab)}, ${fn(10, 10, Aa, Ab)} for ${wa}, ${wb}`); }
  if (!oval && Math.abs(fn(5, 10, 0.75, 0.75) - W.side) > 1e-12) bad.push('the side has no centre of its own');
  // a triangle: straight from the axis
  const mid = fn(3, 10, 1, 0.75), want = Math.max(W.top * 0.7, 0.15); if (Math.abs(mid - want) > 1e-12) bad.push(`the crest does not fall in a straight line (${mid} for ${want})`);
  const moved = JSON.stringify(m.ornament.curves.map((q) => q.pts[0])) !== JSON.stringify(plain.ornament.curves.map((q) => q.pts[0]));
  say('T9', bad.length === 0 && moved, bad.join('; ') || `${kind === 'mon' ? 'mon-axial' : 'bi-axial'}; ${m.ornament.curves.length} pieces against ${plain.ornament.curves.length} without it; motifs ${m.ornament.motifs.map((q) => `${q.kind} at ${q.anchor}`).join(', ')}`);
}

function plain(M, base, p) {
  const moved = [], a = build(M, p), bytes = M.R.exportStl(a.r), svg = M.G.exportSvg(a.m).svg, b = build(M, { ...p, ...ELSEWHERE(p) });
  if (!sameBytes(bytes, M.R.exportStl(b.r)) || svg !== M.G.exportSvg(b.m).svg) moved.push('a control moves it where that control is hidden');
  if (base) { const q = build(base, p); if (!sameBytes(bytes, base.R.exportStl(q.r))) moved.push('STL differs from the base'); if (svg !== base.G.exportSvg(q.m).svg) moved.push('SVG differs from the base'); }
  return [['T0', moved.length === 0, `${JSON.stringify(p)}, both choices at their defaults: ${moved.join('; ') || `STL and SVG ${base ? 'the base\'s byte for byte, and ' : ''}unmoved by the controls hidden there`}`]];
}
function walk(M) {
  const out = [];
  // the seed walks and repeats
  const sig = (seed) => { const m = M.G.buildFrame({ ...C, tracLights: 2, tracDepth: 2, tracSeed: seed }); return JSON.stringify(m.tracery.spines.map((q) => [q.bar, q.pts.length, q.pts[0].map((v) => +v.toFixed(6))])); };
  const S = []; for (let k = 0; k < 40; k++) S.push(sig(k)); const kinds = new Set(S).size;
  out.push(['T8', kinds >= 25 && sig(7) === S[7], `40 seeds of one two-light window give ${kinds} different designs, and a seed gives the same one twice`]);
  const D = M.G.DEFAULTS, off = Object.keys(RULED).filter((k) => D[k] !== RULED[k]);
  out.push(['T10', off.length === 0, off.length ? off.map((k) => `${k} defaults to ${D[k]}, ruled ${RULED[k]}`).join('; ') : 'the defaults are the ruled ones: plain arch, standard composition, depth 2']);
  return out;
}

/* ---------------- running ---------------- */
async function shard(k, n, root, only) {
  const M = await load(root), b = arg('--base'), base = b ? await load(path.resolve(b)) : null, out = [];
  // the ornamented frames first: they are the long ones, and are dealt out evenly
  const rows = [...MEYER_ROWS, ...PLAIN.map((p) => ({ name: `plain ${JSON.stringify(p)}`, plain: p })), ...ROWS, ...DESIGN_ROWS, { name: 'the seed walks', walk: true }].filter((r) => !only || new RegExp(only).test(r.name));
  rows.sort((x, y) => /scrolls/.test(JSON.stringify(y)) - /scrolls/.test(JSON.stringify(x)));
  rows.forEach((r, i) => { if (i % n === k) out.push(...(r.plain ? plain(M, base, r.plain) : r.walk ? walk(M) : judge(M, r))); });
  return out;
}
const spawnShard = (args) => new Promise((ok) => { const c = spawn(process.execPath, ['--no-warnings', fileURLToPath(import.meta.url), ...args], { stdio: ['ignore', 'pipe', 'pipe'] }); let o = '', e = ''; c.stdout.on('data', (d) => { o += d; }); c.stderr.on('data', (d) => { e += d; }); c.on('close', () => { try { ok(JSON.parse(o)); } catch { ok([['RUN', false, `a worker died: ${e.slice(-600) || o.slice(-300)}`]]); } }); });

const at = (f, from, to) => ({ f, from, to });
const MUTANTS = [
  { id: 'the-primaries-stand-at-the-wrong-centre', only: '^Billings', breaks: ['T1'], ...at('frame-tracery.js', 'const q = 1 / (1 + sq(3) / 2);', 'const q = 1.01 / (1 + sq(3) / 2);') },
  { id: 'an-arch-struck-from-the-wrong-centre', only: 'four-centred × 2', breaks: ['T3'], ...at('frame-tracery.js', 'c2 = [j[0] - r2 * u[0], j[1] - r2 * u[1]];', 'c2 = [j[0] - r2 * u[0], j[1] - 1.05 * r2 * u[1]];') },
  { id: 'a-fitted-circle-is-too-small', only: 'equilateral × 2', breaks: ['T2'], ...at('frame-tracery.js', "best = axis ? { c: [0, q.c[1]], r: q.r } : q;", "best = axis ? { c: [0, q.c[1]], r: 0.98 * q.r } : q;") },
  { id: 'the-bar-floor-is-dropped', only: 'thinnest bar|80 mm', breaks: ['T4'], ...at('frame-tracery.js', 'return Math.max(w, F) / 2; };', 'return w / 2; };') },
  { id: 'an-opening-under-the-floor-is-left', only: 'drop × 4|depth 4', breaks: ['T4'], ...at('frame-geometry.js', 'const webs = holes.filter((o) => o.web)', 'const webs = holes.filter((o) => o.web && o.across > 9)') },
  { id: 'a-cusp-floats', only: 'sexfoils|equilateral × 2', breaks: ['T7'], ...at('frame-tracery.js', 'foilIn(c, R - hw(o), n, beta, h)', 'foilIn(c, 0.8 * (R - hw(o)), n, beta, h)') },
  { id: 'the-mirror-is-broken', only: 'equilateral × 3', breaks: ['T6'], ...at('frame-geometry.js', '.map(([x, y]) => [tx - x, y]), nrm: back(s.nrm)', '.map(([x, y]) => [tx - 0.99 * x, y]), nrm: back(s.nrm)') },
  { id: 'the-boundary-is-not-the-moldings-edge', only: 'lancet × 1', breaks: ['T3'], ...at('frame-geometry.js', 'half = insetHalf(fam.pieces, info.anchors.springR.pt[0] - xIn);', 'half = insetHalf(fam.pieces, info.anchors.springR.pt[0] - xIn + 1);') },
  { id: 'the-option-leaks', only: '^plain \\{\\}$', breaks: ['T0'], ...at('frame-geometry.js', "const fam = p.tracery === 'compass' ?", "const fam = p.tracery === 'compass' || p.tracLights === 4 ?") },
  { id: 'the-composition-leaks-into-the-standard', only: '^plain .*scrolls.*rect', breaks: ['T0'], ...at('frame-filigree.js', "if (p.meyer && p.meyer !== 'off' &&", "if ((p.meyer !== 'off' || p.tracery === 'compass') &&") },
  { id: 'the-composition-is-on-by-default', only: 'seed walks', breaks: ['T10'], ...at('frame-registry.js', "label: 'Composition', kind: 'choice', default: 'off'", "label: 'Composition', kind: 'choice', default: 'auto'") },
  { id: 'the-crest-falls-in-a-curve', only: 'Meyer, portrait', breaks: ['T9'], ...at('frame-tracery.js', 'fall = (e, d) => M[e] * Math.max(0, 1 - d / reach(e));', 'fall = (e, d) => M[e] * Math.max(0, 1 - d * d / reach(e));') },
];

if (process.argv.includes('--shard')) {
  const [k, n] = arg('--shard').split('/').map(Number);
  process.stdout.write(JSON.stringify(await shard(k, n, arg('--root') || ROOT, arg('--only'))));
} else if (process.argv.includes('--negative-control')) {
  const pick = process.argv.find((q) => q.startsWith('--mutant=')), ids = pick ? pick.slice(9).split(',') : null;
  let bad = 0;
  // every anchor first, whichever mutants run
  for (const m of MUTANTS) { const n = fs.readFileSync(path.join(ROOT, m.f), 'utf8').split(m.from).length - 1; if (n !== 1) { bad++; console.log(`FAIL ${m.id}: its text is found ${n} times in ${m.f}, not once`); } }
  const todo = MUTANTS.filter((m) => !ids || ids.includes(m.id)); let i = 0;
  if (!bad) await Promise.all([0, 1, 2, 3].map(async () => {
    while (i < todo.length) {
      const m = todo[i++], dir = fs.mkdtempSync(path.join(os.tmpdir(), 'frame-tracery-'));
      for (const f of fs.readdirSync(ROOT)) if (/^frame-.*\.js$/.test(f)) fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
      fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
      const src = fs.readFileSync(path.join(dir, m.f), 'utf8'); fs.writeFileSync(path.join(dir, m.f), src.replace(m.from, () => m.to));
      const res = await spawnShard(['--shard', '0/1', '--root', dir, '--only', m.only]);
      const red = [...new Set(res.filter((q) => !q[1]).map((q) => q[0]))], ok = m.breaks.every((b) => red.includes(b)) && !red.includes('RUN');
      if (!ok) bad++;
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${m.id}: names ${m.breaks.join(', ')}; red ${red.join(', ') || 'nothing'}${ok ? '' : ` — ${(res.find((q) => !q[1]) || [])[2] || ''}`}`);
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }));
  console.log(bad ? `NEGATIVE CONTROL FAILED (${bad})` : `every mutant reddens what it names (${todo.length} of ${MUTANTS.length} run)`);
  process.exitCode = bad ? 1 : 0;
} else {
  const n = +(arg('--jobs') || Math.min(4, os.cpus().length)), pass = ['--base', '--only'].flatMap((f) => (arg(f) ? [f, arg(f)] : []));
  const t0 = Date.now(), res = (await Promise.all(Array.from({ length: n }, (_, k) => spawnShard(['--shard', `${k}/${n}`, ...pass])))).flat();
  res.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  for (const [c, ok, d] of res) console.log(`${ok ? 'ok  ' : 'FAIL'} ${c} ${d}`);
  const bad = res.filter((q) => !q[1]);
  console.log(`${bad.length ? `FAILED: ${bad.length} of ${res.length}` : `PASS: ${res.length} checks over ${ROWS.length} windows, ${DESIGN_ROWS.length} of Billings' designs and ${MEYER_ROWS.length + PLAIN.length} frames`} in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  process.exitCode = bad.length ? 1 : 0;
}
