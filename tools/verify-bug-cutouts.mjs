/* verify-bug-cutouts.mjs — the CU family of the bug gate: the CUTOUTS (design
   doc §19). Run by `node tools/verify-bug.mjs --cutouts` (its rows, through every
   row clause of the gate) and `--cutouts --negative-control` (its mutants); a
   job of its own in CI.

   What is measured is the EMITTED wing: on a flat wing the holes and the
   outline are read back as the silhouette loops of the solid's own triangles
   (contourLoops), never from the plan. A tilted wing's silhouette is foreshortened,
   so there the plan's loops are read (E4 ties every one of their vertices to an
   emitted bead). The bars are restated here from the PARAMETERS.

     CU1 walls: between two holes, and between a hole and the wing's edge, at
         least the floor.
     CU2 every hole holds a disc of the smallest-hole setting, and no corner is
         sharper than 0.75 of that disc's radius (read over half a millimetre).
     CU3 the edges read as curves: no more than 12 degrees from chord to chord.
     CU4 the spot row: each spot inside the margin band — its edge no farther
         from the wing's edge than twice the row's own gap — and round to 3 %.
     CU5 no hole over or under another wing, or over the body.
     CU6 the record is what was built: as many holes as planned, each wing of a
         row that asks for it cut, and the wing's top skin one connected piece.
     CU7 (functions) a design saved before version 9 loads and builds exactly as
         it was: one that names no veins is solid, one that names HOLES has them;
         a design with cutouts round-trips; a draft is refused by the exporter
         and is the same plan — as many holes — as the full bug. */

const seg = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1e-30))); return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
const toLoop = (p, L) => { let d = Infinity; for (let i = 0, j = L.length - 1; i < L.length; j = i++) d = Math.min(d, seg(p, L[j], L[i])); return d; };
const areaOf = (L) => { let s = 0; for (let i = 0, j = L.length - 1; i < L.length; j = i++) s += L[j][0] * L[i][1] - L[i][0] * L[j][1]; return s / 2; };
const inLoop = (p, L) => { let c = false; for (let i = 0, j = L.length - 1; i < L.length; j = i++) { const a = L[i], b = L[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const box = (L) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const q of L) { a = Math.min(a, q[0]); b = Math.min(b, q[1]); c = Math.max(c, q[0]); d = Math.max(d, q[1]); } return [a, b, c, d]; };
const gapOf = (A, B) => { let m = Infinity; for (const p of A) m = Math.min(m, toLoop(p, B)); for (const p of B) m = Math.min(m, toLoop(p, A)); return m; };
const far = (a, b, d) => a[0] - b[2] > d || b[0] - a[2] > d || a[1] - b[3] > d || b[1] - a[3] > d;
/* collinear points (the slab's edge midpoints) carry no turn: out, so a chord is a chord */
const corners = (L) => { const k = L.filter((q, i) => { const a = L[(i + L.length - 1) % L.length], b = L[(i + 1) % L.length]; const u = [q[0] - a[0], q[1] - a[1]], v = [b[0] - q[0], b[1] - q[1]]; return Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1])) > 1e-4; }); return k.length > 3 ? k : L; };
const turns = (L) => L.map((q, i) => { const a = L[(i + L.length - 1) % L.length], b = L[(i + 1) % L.length], u = [q[0] - a[0], q[1] - a[1]], v = [b[0] - q[0], b[1] - q[1]]; return Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]); });
function inscribed(L) {
  const [a, b, c, d] = box(L); let best = [0, null], step = Math.max(c - a, d - b) / 14;
  for (let x = a; x <= c; x += step) for (let y = b; y <= d; y += step) if (inLoop([x, y], L)) { const r = toLoop([x, y], L); if (r > best[0]) best = [r, [x, y]]; }
  if (!best[1]) return 0;
  for (; step > 0.004; step /= 2) for (let go = true; go;) { go = false; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const q = [best[1][0] + u * step, best[1][1] + v * step]; if (!inLoop(q, L)) continue; const r = toLoop(q, L); if (r > best[0] + 1e-9) { best = [r, q]; go = true; } } }
  return best[0];
}

export function cutoutChecks(G, model, opts = {}) {
  const bad = [], p = model.params;
  if (opts.isDefault && p.venation !== 'cutouts') bad.push('CU6: the default bug has no cutouts');
  if (p.venation !== 'cutouts' || !p.wingPairs) return { bad, holes: 0 };
  const floor = p.minDiameter, minHole = Math.max(p.minCellMm, floor);
  let wall = Infinity, edge = Infinity, disc = Infinity, holesAll = 0, chord = 0, sharp = Infinity;
  const right = model.parts.filter((q) => /^wing\d$/.test(q.kind) && q.side === 'R');
  const outer = new Map(right.map((q) => [q, G.contourLoops(model, q).reduce((a, l) => (Math.abs(areaOf(l)) > Math.abs(areaOf(a)) ? l : a))]));
  const body = model.parts.filter((q) => q.kind === 'body').map((q) => G.contourLoops(model, q).reduce((a, l) => (Math.abs(areaOf(l)) > Math.abs(areaOf(a)) ? l : a)));
  for (const part of right) {
    const k = part.meta.pair + 1, V = part.meta.venation;
    if (!V || !V.cutouts) { bad.push(`CU6: pair ${k} carries no cutout record`); continue; }
    const plan = V.cells.flatMap((c) => c.holes);
    const W = p.wings, N = p.wingPairs, spec = part.meta.pair === 0 ? W.first : part.meta.pair === N - 1 ? W.last : (W.unlinked || {})[part.meta.pair] || { dihedral: W.first.dihedral || W.last.dihedral, pitch: W.first.pitch || W.last.pitch };
    const flat = !spec.dihedral && !spec.pitch;
    // the holes and the edge, off the emitted solid (or, tilted, the plan's own)
    let loops, rim;
    if (flat) {
      rim = outer.get(part);
      loops = G.contourLoops(model, part).filter((l) => Math.abs(areaOf(l)) > 0.25 && Math.abs(areaOf(l)) < 0.999 * Math.abs(areaOf(rim))).map(corners);
      if (loops.length !== plan.length) bad.push(`CU6: pair ${k} was planned with ${plan.length} holes and its solid has ${loops.length}`);
    } else { rim = part.meta.planform; loops = plan.map(corners); }
    if (opts.expectCut && !loops.length) bad.push(`CU6: pair ${k} has no hole`);
    holesAll += loops.length;
    const boxes = loops.map(box);
    loops.forEach((L, i) => {
      edge = Math.min(edge, gapOf(L, rim));
      for (let j = i + 1; j < loops.length; j++) if (!far(boxes[i], boxes[j], 2 * floor)) wall = Math.min(wall, gapOf(L, loops[j]));
      disc = Math.min(disc, 2 * inscribed(L));
      const C = areaOf(L) > 0 ? L : L.slice().reverse(), t = turns(C);
      for (const v of t) chord = Math.max(chord, Math.abs(v));
      // the tightest corner: how far the edge turns over half a millimetre
      const m = C.length, len = C.map((q, a) => Math.hypot(C[(a + 1) % m][0] - q[0], C[(a + 1) % m][1] - q[1]));
      for (let a = 0; a < m; a++) { let s = 0, turn = t[(a + 1) % m]; for (let b = a + 1; b < a + m; b++) { s += len[b % m]; if (s > 0.5) break; turn += t[(b + 1) % m]; } const from = Math.min(s, 0.5) + 0.5 * (len[a] + len[(a + 1) % m]); if (turn > 0.3) sharp = Math.min(sharp, Math.max(0.5, from) / turn); }
    });
    // CU5: holes against the other wings and the body, in the world (flat wings: exactly what is seen)
    if (flat) for (const L of loops) {
      for (const [q, O] of outer) if (q !== part && !(p.wings.first.pitch || p.wings.last.pitch) && L.some((v) => inLoop(v, O))) { bad.push(`CU5: pair ${k} has a hole over or under pair ${q.meta.pair + 1}`); break; }
      if (body.some((O) => L.some((v) => inLoop(v, O)))) bad.push(`CU5: pair ${k} has a hole over the body`);
    }
    // CU4: the spots, found again by shape among the planned loops, against the drawn edge
    const row = V.cutouts.spots.map((s) => { const L = plan.find((h) => inLoop(s.q, h)); if (!L) return null; const c = L.reduce((a, q) => [a[0] + q[0] / L.length, a[1] + q[1] / L.length], [0, 0]), r = L.map((q) => Math.hypot(q[0] - c[0], q[1] - c[1])); return { c, r: Math.max(...r), round: Math.max(...r) / Math.min(...r), off: toLoop(c, V.outline) - Math.max(...r) }; });
    if (row.some((s) => !s)) bad.push(`CU4: pair ${k} lists a spot that is not a hole`);
    const S = row.filter(Boolean), size = Math.sqrt(Math.abs(areaOf(V.outline))), gap = Math.max(1.1 * floor, 0.036 * size);
    if (opts.expectSpots && S.length < 4) bad.push(`CU4: pair ${k} has ${S.length} spots`);
    for (const s of S) {
      if (s.round > 1.03) bad.push(`CU4: pair ${k} a spot is out of round by ${((s.round - 1) * 100).toFixed(1)} %`);
      if (s.off > 2 * gap) bad.push(`CU4: pair ${k} a spot stands ${s.off.toFixed(2)} mm in from the edge, the band allows ${(2 * gap).toFixed(2)}`);
    }
    // CU6: the top skin is one piece
    const I = model.indices, nS = part.meta.slab.n, up = Array.from({ length: nS }, (_, i) => i), find = (i) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; }, used = new Set();
    for (let t = part.t0; t < part.t1; t++) { const v = [0, 1, 2].map((e) => I[3 * t + e] - part.v0); if (v.every((x) => x < nS)) { for (const x of v) used.add(x); up[find(v[0])] = find(v[1]); up[find(v[1])] = find(v[2]); } }
    const pieces = new Set([...used].map(find)).size;
    if (pieces !== 1) bad.push(`CU6: pair ${k} top skin is ${pieces} pieces`);
  }
  if (wall < floor - 0.002) bad.push(`CU1: two holes stand ${wall.toFixed(3)} mm apart, the floor is ${floor}`);
  if (edge < floor - 0.002) bad.push(`CU1: a hole stands ${edge.toFixed(3)} mm from the wing's edge, the floor is ${floor}`);
  if (disc < 0.98 * minHole) bad.push(`CU2: the smallest hole is ${disc.toFixed(3)} mm across, the setting is ${minHole}`);
  if (sharp < 0.75 * minHole / 2) bad.push(`CU2: a hole has a corner of ${sharp.toFixed(2)} mm radius, under ${(0.375 * minHole).toFixed(2)}`);
  if (chord > (12 * Math.PI) / 180) bad.push(`CU3: a hole's edge turns ${(chord * 180 / Math.PI).toFixed(1)} degrees at one point`);
  return { bad: [...new Set(bad)], holes: holesAll, wall, edge, disc, chord: chord * 180 / Math.PI, sharp };
}

/* CU7, as [passed, message] */
export function cutoutFunctionChecks(G) {
  const out = [], same = (a, b) => a.positions.length === b.positions.length && a.positions.every((v, i) => v === b.positions[i]) && a.indices.every((v, i) => v === b.indices[i]);
  const load = (doc) => G.paramsFromDesign(JSON.parse(JSON.stringify(doc)));
  { const d = G.designFromParams(G.defaultParams(), 'v8'); d.version = 8; for (const k of ['venation', 'cutOpen', 'cutWeb', 'cutSpot']) delete d.params[k];
    const r = load(d); out.push([r.ok && r.params.venation === 'none' && same(G.buildBug(r.params), G.buildBug({ ...G.defaultParams(), venation: 'none' })), 'CU7: a version-8 design that names no veins loads as the solid wing it was']);
    d.params.venation = 'holes'; const h = load(d); out.push([h.ok && h.params.venation === 'holes', 'CU7: a version-8 design with HOLES keeps them']); }
  { const p = { ...G.defaultParams(), cutOpen: 0.7, cutWeb: 1.4, cutSpot: 0.8 }, r = load(G.designFromParams(p, 'c')); out.push([r.ok && !r.notes.length && ['venation', 'cutOpen', 'cutWeb', 'cutSpot'].every((k) => r.params[k] === p[k]), 'CU7: a design with cutouts round-trips']); }
  { const full = G.buildBug(G.defaultParams()), draft = G.buildBug(G.defaultParams(), { draft: true }); let refused = false; try { G.exportStl(draft); } catch (e) { refused = true; }
    out.push([refused, 'CU7: a draft is refused by the STL exporter']);
    out.push([full.wingPairs.every((w, i) => w.venation.stats.holes === draft.wingPairs[i].venation.stats.holes), `CU7: a draft has the full bug's holes (${full.wingPairs.map((w) => w.venation.stats.holes)} and ${draft.wingPairs.map((w) => w.venation.stats.holes)})`]); }
  return out;
}

/* the rows: [label, params, opts] */
export function cutoutRows(G, fixtures) {
  const rows = [], d = () => { const p = G.defaultParams(); p.venation = 'cutouts'; return p; };
  const put = (label, fn = () => {}, opts = {}) => { const p = d(); fn(p); rows.push([`cutouts: ${label}`, p, opts]); };
  rows.push(['cutouts: default', G.defaultParams(), { expectCut: true, expectSpots: true, isDefault: true }]);   // the page's own first bug, untouched
  for (const [id, v] of [['cutOpen', 0], ['cutOpen', 1], ['cutWeb', 0.6], ['cutWeb', 2.5], ['cutSpot', 0], ['cutSpot', 2]]) put(`${id} ${v}`, (p) => { p[id] = v; });
  put('default at 105 mm wingspan', (p) => { p.wings.first.length *= 1.46; p.wings.last.length *= 1.46; }, { expectCut: true, expectSpots: true });
  for (const id of [4, 9, 16, 25, 47, 58]) { const s = G.WING_LIBRARY.find((w) => w.id === id), r = G.applyWingShape(d(), s); rows.push([`cutouts: library #${id}${s.pairs ? `, ${s.pairs.length} pairs` : ''}`, r.params || r, { expectCut: true }]); }
  put('4 pairs', (p) => { p.wingPairs = 4; });
  put('1 pair', (p) => { p.wingPairs = 1; }, { expectCut: true });
  put('smallest hole 3 mm', (p) => { p.minCellMm = 3; });
  put('smallest hole 0.5 mm (held at the floor)', (p) => { p.minCellMm = 0.5; });
  put('floor 1.5 mm', (p) => { p.minDiameter = 1.5; });
  put('square edges', (p) => { p.wingEdgeRound = 0; });
  put('junction off', (p) => { p.wingJunction = 0; });
  put('junction off, root pinch 0.6', (p) => { p.wingJunction = 0; p.wingRootPinch = 0.6; });
  put('junction 3 mm', (p) => { p.wingJunction = 3; });
  put('tilted and pitched', (p) => { p.wings.first.dihedral = 35; p.wings.first.pitch = 20; p.wings.last.dihedral = -25; p.wings.last.pitch = -15; });
  put('small wings', (p) => { p.wings.first.length = 14; p.wings.last.length = 10; });
  put('long wings', (p) => { for (const w of [p.wings.first, p.wings.last]) { w.length = 60; w.stretch = 1.4; } });
  put('tail', (p) => { p.wings.tail.on = true; p.wings.first.sweep = fixtures.tailSweep; });
  for (const name of ['falcate', 'notched', 'strap', 'swallowtail']) put(`drawn:${name}`, (p) => { p.wings.first.points = fixtures.outlines[name]; p.wings.first.length = 36; p.wings.first.stretch = 1.3; });
  for (let s = 1; s <= 10; s++) { const p = G.randomParams(s); if (!p.wingPairs) { p.bodyParts = '3'; p.wingPairs = 2; } p.venation = 'cutouts'; rows.push([`cutouts: random:${s}`, p, {}]); }
  return rows;
}

/* code mutants: [name, file, from, to, clause, row label] — a row of null: run
   through the function checks (CU7) */
export const CUTOUT_MUTANTS = [
  ['an old design is given cutouts', 'bug-geometry.js', 'if (!(doc.version >= 9)) for', 'if (false) for', 'CU7', null],
  ['the walls are not held', 'bug-cutouts.js', 'if (!bad.size) return', 'return', 'CU1', 'cutouts: library #47'],
  ['the opening is half the smallest hole', 'bug-cutouts.js', 'r0 = rMin * 1.02', 'r0 = rMin * 0.4', 'CU2', 'cutouts: library #9'],
  ['the edges are cut coarsely', 'bug-cutouts.js', 'turn >= CUT_EDGE_TURN * 0.9', 'turn >= 0.5', 'CU3', 'cutouts: default'],
  ['the spot row is laid in the wrong place', 'bug-cutouts.js', 'const inset = gap * 1.02 + spotR', 'const inset = gap * 3.4 + spotR', 'CU4', 'cutouts: default'],
  ['a wing does not know the others', 'bug-geometry.js', 'if (m !== k) room = Math.min(room, toWing(wings[m], x, y) - p.minDiameter);', 'if (m !== k) room = Math.min(room, FAR);', 'CU5', 'cutouts: library #9'],
  ['the triangulation loses a hole', 'bug-geometry.js', '...plan.cells.flatMap((c) => c.holes).map((h) =>', '...plan.cells.flatMap((c) => c.holes).slice(1).map((h) =>', 'CU6', 'cutouts: default'],
];
