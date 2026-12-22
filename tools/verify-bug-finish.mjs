/* verify-bug-finish.mjs — the FN family of the bug gate: the finished scallops,
   antennae and legs (design doc §20). Runs with the cutouts: `node
   tools/verify-bug.mjs --cutouts`, and its mutants with `--negative-control`.

   Everything is measured off the emitted rings and the emitted outline; the bars
   are written here, never read from the builder.

     FN1 scallops: count - 1 notches on the trailing margin, evenly spaced (each
         gap within 30 % of the mean); between them the margin is a curve, no
         more than 24 degrees from chord to chord.
     FN2 a club: its radius rises once and falls once from shaft to end, turns no
         more than 20 degrees from ring to ring, and the last vertex is its end —
         nothing stands past the head by more than a hundredth of its width.
     FN3 the antenna in the SVG has no speck: every loop is at least half a square mm.
     FN4 legs: no ball wider than 1.02 of the tube it joins, no tube bending more
         than 12 degrees from ring to ring, and no ring folded back through the
         one before it.
     FN6 the wing's upper skin beside the body, on a wing with cutouts: no crease
         of more than 25 degrees between two of its triangles anywhere outside
         the body.
     FN5 (functions) a design saved before version 10 builds exactly as it was. */

const sub = (a, b) => a.map((x, i) => x - b[i]), dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0), len = (a) => Math.sqrt(dot(a, a));
const turn2 = (a, b, c) => { const p = [b[0] - a[0], b[1] - a[1]], q = [c[0] - b[0], c[1] - b[1]]; return (Math.atan2(p[0] * q[1] - p[1] * q[0], p[0] * q[0] + p[1] * q[1]) * 180) / Math.PI; };
const area = (L) => { let s = 0; for (let i = 0, j = L.length - 1; i < L.length; j = i++) s += L[j][0] * L[i][1] - L[i][0] * L[j][1]; return s / 2; };

export function finishChecks(model, svg, bodyDist = null, build = null) {
  const bad = [], out = { turn: 0, notches: [], club: null, bend: 0, balls: 0 }, p = model.params, P = model.positions;
  if (p.finish !== 2) return { bad, out };
  const V = (v) => [P[3 * v], P[3 * v + 1], P[3 * v + 2]];
  const ring = ([v0, n]) => { const pts = Array.from({ length: n }, (_, k) => V(v0 + k)), c = [0, 1, 2].map((d) => pts.reduce((s, q) => s + q[d], 0) / n); return { pts, c, r: Math.max(...pts.map((q) => len(sub(q, c)))) }; };

  // FN1
  for (const w of model.parts.filter((q) => /^wing\d$/.test(q.kind) && q.side === 'R')) {
    const k = +w.kind.slice(4) - 1, N = p.wingPairs, spec = k === 0 ? p.wings.first : k === N - 1 ? p.wings.last : null;
    if (!spec || !(spec.scallop > 0) || model.wingPairs[k].hasTail) continue;
    const L = w.meta.planform.filter((q, i, A) => i === 0 || Math.hypot(q[0] - A[i - 1][0], q[1] - A[i - 1][1]) > 1e-9); if (area(L) > 0) L.reverse(); const sgn = -1;   // clockwise, so the trailing margin runs from the apex on
    const margin = (L, f) => { let apex = 0; L.forEach((q, i) => { if (q[0] > L[apex][0]) apex = i; }); for (let i = apex + 1; i + 1 < L.length && L[i + 1][0] > 0.3 * L[apex][0]; i++) f(L[i], turn2(L[i - 1], L[i], L[i + 1]) * sgn); };
    const at = []; let worst = 0, big = 0;
    margin(L, (q, t) => { if (t < -25) at.push(q); else worst = Math.max(worst, Math.abs(t)); big = Math.max(big, Math.abs(t)); });
    // a margin that turns back on itself by over 60 degrees with its scallops off (the crossing-blend fixture)
    // has a corner of its own: it is no notch, and distances across it say nothing, so only the count is judged
    let own = [];
    if (big > 60 && build) {
      const q = JSON.parse(JSON.stringify(p)); q.venation = 'none'; q.wings.first.scallop = q.wings.last.scallop = 0;
      const B = build(q).parts.find((x) => x.kind === w.kind && x.side === 'R').meta.planform.filter((a, i, A) => i === 0 || Math.hypot(a[0] - A[i - 1][0], a[1] - A[i - 1][1]) > 1e-9); if (area(B) > 0) B.reverse();
      margin(B, (a, t) => { if (Math.abs(t) > 60) own.push(a); });
    }
    if (own.length) {
      const notches = at.filter((q) => !own.some((c) => Math.hypot(q[0] - c[0], q[1] - c[1]) < 0.5)), want = Math.round(spec.scallopCount) - 1;
      if (notches.length !== want) bad.push(`FN1: pair ${k + 1} has ${notches.length} scallop notches beside its own ${own.length} sharp corner(s), ${want} asked`);
      continue;
    }
    const want = Math.round(spec.scallopCount) - 1;
    out.notches.push(at.length); out.turn = Math.max(out.turn, worst);
    if (at.length !== want) bad.push(`FN1: pair ${k + 1} has ${at.length} scallop notches, ${want} asked`);
    if (worst > 24) bad.push(`FN1: pair ${k + 1} a scallop turns ${worst.toFixed(1)} degrees at one vertex — a chord, not a curve`);
    const gaps = at.slice(1).map((q, i) => Math.hypot(q[0] - at[i][0], q[1] - at[i][1])), mean = gaps.reduce((a, b) => a + b, 0) / (gaps.length || 1);
    if (gaps.some((g) => Math.abs(g / mean - 1) > 0.3)) bad.push(`FN1: pair ${k + 1} scallops ${Math.min(...gaps).toFixed(2)} to ${Math.max(...gaps).toFixed(2)} mm apart — not evenly spaced`);
  }

  // FN2
  const ant = model.parts.find((q) => q.name === 'antenna' && q.side === 'R');
  if (ant && p.antennaType === 'clubbed') {
    const tip = (ant.meta.rounds || [])[0];
    if (!tip) bad.push('FN2: a clubbed antenna records no round end');
    else {
      const rings = [...ant.meta.tubeRings, ...tip.rings.slice(1)].map(ring), end = V(tip.apex);
      const prof = []; let s = 0; rings.forEach((q, i) => { if (i) s += len(sub(q.c, rings[i - 1].c)); prof.push([s, q.r]); }); prof.push([s + len(sub(end, rings[rings.length - 1].c)), 0]);
      let peak = 0; prof.forEach((q, i) => { if (q[1] > prof[peak][1]) peak = i; });
      const start = prof.findIndex((q, i) => i && q[1] > prof[i - 1][1] + 1e-6 && i > 2);
      for (let i = Math.max(1, start); i < prof.length; i++) if ((i <= peak ? prof[i - 1][1] - prof[i][1] : prof[i][1] - prof[i - 1][1]) > 1e-6) { bad.push(`FN2: the club's radius goes the wrong way ${prof[i][0].toFixed(2)} mm along (${prof[i - 1][1].toFixed(3)} to ${prof[i][1].toFixed(3)})`); break; }
      let worst = 0; for (let i = Math.max(1, start); i + 1 < prof.length; i++) worst = Math.max(worst, Math.abs(turn2(prof[i - 1], prof[i], prof[i + 1])));
      out.club = { turn: worst, width: 2 * prof[peak][1] };
      if (worst > 20) bad.push(`FN2: the club's profile turns ${worst.toFixed(1)} degrees between two rings — a corner`);
      const ax = sub(end, rings[rings.length - 3].c), l = len(ax);
      for (let v = ant.v0; v < ant.v1; v++) if (dot(sub(V(v), end), ax) / l > 0.01 * 2 * prof[peak][1]) { bad.push("FN2: something stands past the club's end"); break; }
    }
  }
  // FN3
  if (ant && svg) {
    const g = svg.match(/<path[^>]*data-part="antenna-[RL]"[^>]*>/g) || [];
    const loops = g.flatMap((q) => q.match(/ d="([^"]*)"/)[1].split('M').filter((x) => x.trim()).map((x) => Math.abs(area(x.replace('Z', '').split('L').map((c) => c.trim().split(/[ ,]+/).map(Number))))));
    out.loops = loops.map((x) => +x.toFixed(2));
    if (loops.length < 2 || loops.some((x) => !(x > 0.5))) bad.push(`FN3: the SVG's antennae carry a speck (loops of ${out.loops.join(', ')} mm2)`);
  }
  // FN4
  for (const leg of model.parts.filter((q) => q.kind === 'leg' && q.side === 'R')) {
    const id = leg.name.slice(0, 4), m = /-joint/.test(leg.name);
    if (m) {
      out.balls++;
      const vs = []; for (let v = leg.v0; v < leg.v1; v++) vs.push(V(v)); const c = [0, 1, 2].map((d) => (Math.min(...vs.map((q) => q[d])) + Math.max(...vs.map((q) => q[d]))) / 2), r = Math.max(...vs.map((q) => len(sub(q, c))));
      let tube = 0, near = Infinity;
      for (const t of model.parts.filter((q) => q.side === 'R' && q.name.startsWith(id) && q.meta.tubeRings)) for (const R of [t.meta.tubeRings[0], t.meta.tubeRings[t.meta.tubeRings.length - 1]]) { const q = ring(R), d = len(sub(q.c, c)); if (d < near - 1e-6) { near = d; tube = q.r; } }
      if (r > 1.02 * tube) bad.push(`FN4: ${leg.name} is ${(r / tube).toFixed(3)} times the tube it joins`);
      continue;
    }
    const R = leg.meta.tubeRings.map(ring);
    const dir = R.slice(1).map((q, i) => { const d = sub(q.c, R[i].c), l = len(d); return d.map((x) => x / l); });
    for (let i = 1; i < dir.length; i++) { const t = (Math.acos(Math.min(1, dot(dir[i - 1], dir[i]))) * 180) / Math.PI; out.bend = Math.max(out.bend, t); if (t > 12) { bad.push(`FN4: ${leg.name} bends ${t.toFixed(1)} degrees between two rings`); break; } }
    for (let i = 0; i + 1 < R.length; i++) if (R[i + 1].pts.some((q, k) => dot(sub(q, R[i].pts[k]), dir[i]) <= 0)) { bad.push(`FN4: ${leg.name} folds back through itself at ring ${i + 1}`); break; }
  }
  // FN6 (bodyDist: this gate's own distance from the emitted body's contour)
  if (bodyDist && p.venation === 'cutouts' && p.wingJunction > 0) for (const w of model.parts.filter((q) => /^wing\d$/.test(q.kind) && q.side === 'R')) {
    const n = w.meta.slab.n, E = new Map(), I = model.indices;
    for (let t = w.t0; t < w.t1; t++) {
      const v = [I[3 * t], I[3 * t + 1], I[3 * t + 2]]; if (v.some((i) => i - w.v0 >= n)) continue;
      const [a, b, c] = v.map(V), e = sub(b, a), f = sub(c, a), N = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = len(N); if (l < 2e-3) continue;   // (a sliver's normal means nothing)
      for (let k = 0; k < 3; k++) { const x = v[k], y = v[(k + 1) % 3], key = x < y ? `${x},${y}` : `${y},${x}`; (E.get(key) || E.set(key, []).get(key)).push(N.map((q) => q / l)); }
    }
    for (const [key, N] of E) if (N.length === 2) {
      const t = (Math.acos(Math.min(1, dot(N[0], N[1]))) * 180) / Math.PI; if (t <= Math.max(5, out.crease || 0)) continue;
      const [a, b] = key.split(',').map((i) => V(+i)); if (!(bodyDist(a[0], a[1]) > 0.05 && bodyDist(b[0], b[1]) > 0.05)) continue;
      out.crease = t; out.creaseAt = a;
    }
  }
  if (out.crease > 25) bad.push(`FN6: the wing's skin is creased ${out.crease.toFixed(1)} degrees at ${out.creaseAt.map((x) => x.toFixed(2))}, beside the body`);
  return { bad: [...new Set(bad)], out };
}

export function finishFunctionChecks(G) {
  const res = [], ok = (c, m) => res.push([c, m]);
  const same = (a, b) => a.positions.length === b.positions.length && a.positions.every((x, i) => Object.is(x, b.positions[i]));
  const old = G.defaultParams(); Object.assign(old, { venation: 'none', legReach: 1, finish: 1 });
  const doc = G.designFromParams(old, 'v9'); doc.version = 9; delete doc.params.finish;
  const r = G.paramsFromDesign(JSON.parse(JSON.stringify(doc))), a = G.buildBug(old);
  ok(r.ok && same(G.buildBug(r.params), a), 'FN5: a design saved before version 10 builds with the scallops, antennae and legs it was saved with');
  const now = G.paramsFromDesign(JSON.parse(JSON.stringify(G.designFromParams({ ...old, finish: 2 })))), b = G.buildBug(now.params);
  ok(now.ok && now.params.finish === 2 && !same(a, b), 'FN5: a design saved now keeps the finished shapes');
  return res;
}

export function finishRows(G) {
  const rows = [], add = (label, f) => { const p = G.defaultParams(); p.venation = 'none'; f(p); rows.push([`finish: ${label}`, p, { finish: true }]); };
  add('default, deep scallops', (p) => { p.wings.last.scallop = 0.2; });
  add('both pairs scalloped, 3 and 12', (p) => { p.wings.first.scallop = 0.06; p.wings.first.scallopCount = 3; p.wings.last.scallopCount = 12; });
  add('short square club', (p) => { p.clubLength = 0.12; p.clubWidth = 4; p.clubTaper = 0; });
  add('long thin club, curled', (p) => { p.clubLength = 0.5; p.clubWidth = 1.3; p.clubTaper = 1; p.antennaCurl = 90; });
  add('round knob, round tips, legs out', (p) => { p.clubLength = 0; p.pointedTips = false; p.legReach = 1; });
  for (const t of ['bee', 'spider', 'dragonfly', 'moth']) { const q = G.applyBodyType({ ...G.defaultParams(), venation: 'none' }, t), p = q.params || q; rows.push([`finish: ${t}, legs out`, { ...p, legReach: 1 }, { finish: true }]); }
  { const p = G.defaultParams(); rows.push(['finish: the default whole', p, { finish: true }]); }
  add('legs half out, tight bends', (p) => { p.legReach = 0.5; p.legBend = 80; });
  return rows;
}

// [what, file, from, to, clause, row label (null: the function checks)]
export const FINISH_MUTANTS = [
  ['the scallop is sampled coarsely', 'bug-geometry.js', 'stepMm = Math.min(SCALLOP_STEP_MM, lobe / SCALLOP_STEPS)', 'stepMm = 1.6', 'FN1', 'finish: default, deep scallops'],
  ['a cone stands on the club', 'bug-geometry.js', 'tips, tail, club ? pts[M]', 'tips, tail, club ? add(pts[M], mul(dEnd, 1))', 'FN2', 'finish: short square club'],
  ['the leg balls are wider than the leg', 'bug-geometry.js', 'LEG_BALL = 1.01', 'LEG_BALL = 1.08', 'FN4', 'finish: default, deep scallops'],
  ['a leg bends too tightly for its width', 'bug-geometry.js', 'LEG_BEND = 1.3, LEG_BEND_MIN = 1.08', 'LEG_BEND = 0.6, LEG_BEND_MIN = 0.5', 'FN4', 'finish: spider, legs out'],
  ['the wing sinks into the body in long triangles', 'bug-geometry.js', 'const BURY_GRID_MM = 0.6', 'const BURY_GRID_MM = 60', 'FN6', 'finish: the default whole'],
  ['an old design is given the finished shapes', 'bug-geometry.js', 'if (!(doc.version >= 10)) for', 'raw.finish ??= 2; if (false) for', 'FN5', null],
];
