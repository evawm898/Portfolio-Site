/* THE NODDING STEM'S WITNESS (BD0-BD4) — read docs/bloom-nodding-stem.md first.

   `bendPlant` is the last step of a build: it carries the finished straight
   plant onto a curved axis. Every STL gate is blind to it. A leaf left behind, a
   flower hung the wrong way, a stem swept on the wrong curve: each is a closed
   solid with the same triangles, and overlapping solids are allowed.

   So the bend is written a SECOND time here, from the controls, in the plant's
   own space and by another route (a fine quadrature of the stated curvature, a
   closed-form arc for each stalk, Rodrigues rotations), and applied to the same
   plant built with its last step left out (`unbent`). The exported file has to
   be that, vertex for vertex.

     BD0  a bend is reported exactly when the controls ask for one, on the page.
     BD1  THE FILE IS THE STRAIGHT PLANT, BENT BY THE RESTATED LAW: every vertex
          within BEND_TOL_MM. So a clause that reads a straight stem off the file
          (ST9, ST13, the root taper) may read the straight twin instead, which
          is what `flat` hands it.
     BD2  the turn asked and the turn built, on the stem and on every stalk: the
          controls' own, clamped exactly where the fold limit binds, and never
          tighter than that limit.
     BD3  the stations: no chord of the stem or a stalk stands further off its
          curve than the tube's own facets stand off their circle, twice over (the
          florist's cut is one band, drawn as it always was, and is left out).
     BD4  THE LAYOUT, off the file: a bent raceme is laid out as it stands, and where the plan says the flowers clear the
          head, they stand at least one printable gap from it.

   WHAT IT DOES NOT SEE: a defect in the straight plant itself (every other
   family's subject), and a flower standing in the stem, which is reported on the
   page and never limited. */
import { triGrid, nearest, crosses } from './bloom-inflo-approach.mjs';

export const BEND_TOL_MM = 2e-3;
/* the ruled numbers, restated: 1.25 rod radii, and four powers of bias */
const FOLD_MARGIN = 1.25, BIAS_POWER = 4, START_FLOOR = 1 / 56, STEPS = 16384;
const DOWN = [0, 0, -1];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a, b, k = 1) => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
const rodrigues = (v, n, th) => { const c = Math.cos(th), s = Math.sin(th), x = cross(n, v), d = dot(n, v) * (1 - c); return [v[0] * c + x[0] * s + n[0] * d, v[1] * c + x[1] * s + n[1] * d, v[2] * c + x[2] * s + n[2] * d]; };

export function bendAsked(ui) {
  const stem = Number(ui.stemLength) > 0;
  const arch = stem && Number(ui.stemArch) > 0;
  const hang = stem && String(ui.inflorescence) === 'RACEME' && Number(ui.pedicelLength) > 0 && Number(ui.floretHang) > 0 ? Number(ui.floretHang) : 0;
  return { arch, hang, any: arch || hang > 0 };
}

/* the stem's axis from the controls: positions and lean at STEPS + 1 stations */
export function stemAxisRestated(ui, footZ, peakRadiusMm) {
  const L = Number(ui.stemLength), T = (Number(ui.stemArch) * Math.PI) / 180, bias = Number(ui.stemArchBias), asked = Number(ui.stemArchStart);
  const s0 = asked === 0 && bias === 0 ? 0 : asked === 0 ? 0 : Math.max(asked, START_FLOOR), p = BIAS_POWER * bias;
  const kMax = 1 / (FOLD_MARGIN * peakRadiusMm), h = L / STEPS;
  const k = (u) => (u <= s0 && s0 > 0 ? 0 : Math.min(kMax, (T * (p + 1) * Math.pow((u - s0) / (1 - s0), p)) / ((1 - s0) * L)));
  const X = new Float64Array(STEPS + 1), Z = new Float64Array(STEPS + 1), F = new Float64Array(STEPS + 1);
  let peak = 0;
  for (let i = 0; i < STEPS; i++) {
    const a = i / STEPS, b = (i + 1) / STEPS, ka = k(a), km = k((a + b) / 2), kb = k(b), d = (h * (ka + 4 * km + kb)) / 6, f = F[i];
    F[i + 1] = f + d;
    /* a half step's turn, so the chord is Simpson's too */
    const half = (h * (5 * ka + 8 * km - kb)) / 24;
    X[i + 1] = X[i] + (h * (Math.sin(f) + 4 * Math.sin(f + half) + Math.sin(f + d))) / 6;
    Z[i + 1] = Z[i] + (h * (Math.cos(f) + 4 * Math.cos(f + half) + Math.cos(f + d))) / 6;
    peak = Math.max(peak, ka, km, kb);
  }
  const at = (u) => { const t = Math.min(1, Math.max(0, u / L)) * STEPS, i = Math.min(STEPS - 1, Math.floor(t)), g = t - i; return { u: Math.min(L, Math.max(0, u)), x: X[i] + g * (X[i + 1] - X[i]), z: Z[i] + g * (Z[i + 1] - Z[i]), phi: F[i] + g * (F[i + 1] - F[i]) }; };
  const carry = (q, v) => { const w = v[2] - footZ - q.u, c = Math.cos(q.phi), s = Math.sin(q.phi); return [q.x + v[0] * c + w * s, v[1], footZ + q.z - v[0] * s + w * c]; };
  return { L, footZ, turnAsked: T, turn: F[STEPS], peakK: peak, kMax, at, rigid: (u) => { const q = at(u); return { q, map: (v) => carry(q, v) }; }, sweep: (v) => carry(at(v[2] - footZ), v), curvature: (u) => k(u / L) };
}

/* one stalk, in the plant's own space: from its root `A` along `w`, `len` long,
   straight for `exit`, then turning evenly toward the ground */
export function stalkRestated(A, w, len, exit, hang, rodR) {
  const c = Math.min(1, Math.max(-1, dot(w, DOWN))), alpha = Math.atan2(Math.hypot(...cross(w, DOWN)), c);
  const e = Math.max(Math.min(0.75 * len, exit), START_FLOOR * len), run = len - e, asked = hang * alpha, turn = Math.min(asked, run / (FOLD_MARGIN * rodR));
  let n = cross(w, DOWN); const l = Math.hypot(...n);
  if (!(l > 0) || turn === 0) return { asked, turn, exit: e, sweep: (v) => v, body: (v) => v };
  n = n.map((x) => x / l);
  const m = cross(n, w), R = run / turn;
  const place = (t, v) => {
    const th = t <= e ? 0 : ((t - e) * turn) / run;
    const C = t <= e ? add(A, w, t) : add(add(add(A, w, e), w, R * Math.sin(th)), m, R * (1 - Math.cos(th)));
    const r = rodrigues(add(add(v, A, -1), w, -t), n, th);
    return add(C, r);
  };
  return { asked, turn, exit: e, sweep: (v) => place(Math.min(len, Math.max(0, dot(add(v, A, -1), w))), v), body: (v) => place(len, v) };
}

/* the restated bend of a whole plant: `rec` is the straight build's own record */
export function restatedBend(ui, rec) {
  const want = bendAsked(ui), S = rec.stem, L = Number(ui.stemLength), footZ = S.rootZ - L;
  let peakR = Number(ui.stemDiameter) / 2;
  if (S.nodeLaw) for (const r of rec.stemBuilt.rings || []) peakR = Math.max(peakR, r);
  if (S.nodeLaw && S.nodeMaxOuterR) peakR = Math.max(peakR, S.nodeMaxOuterR);
  const axis = want.arch ? stemAxisRestated(ui, footZ, peakR) : null;
  const node = (d) => (axis ? axis.rigid(L - d).map : (v) => v);
  const parts = [{ a: rec.hubTriEnd, b: rec.stemTriEnd, map: axis ? axis.sweep : null, what: 'the stem' }];
  for (const l of rec.leavesBuilt || []) parts.push({ a: l.block.triRange[0], b: l.block.triRange[1], map: node(rec.leaf.nodeDepthsMm[l.nodeIndex]), what: `the leaf at node ${l.nodeIndex + 1}` });
  const I = rec.inflorescenceBuilt, P = rec.inflorescence;
  if (I && I.knot) parts.push({ a: I.knot.triRange[0], b: I.knot.triRange[1], map: axis ? axis.sweep : null, what: "the umbel's junction" });
  const stalks = [];
  for (const [k, q] of ((I && I.placed) || []).entries()) {
    const F = node(P.nodeDepthsMm[q.nodeIndex]), M = q.M, [a, b] = q.block.triRange;
    let body = F, rod = F;
    if (want.hang > 0 && q.rod) {
      const tipZ = I.units[q.unit].tipZLocal, o = [M[3], M[7], M[11]], w0 = [M[2], M[6], M[10]];
      const A = F(add(o, w0, tipZ)), w = add(F(add(o, w0, 1)), F(o), -1);
      const cosA = Math.max(0.1, Math.cos((Number(ui.pedicelAngle) * Math.PI) / 180));
      const st = stalkRestated(A, w, q.lengthMm, P.embedMm + (S.outerR - P.rootR) / cosA, want.hang, P.pedicelR);
      stalks.push({ k, ...st, len: q.lengthMm });
      body = (v) => st.body(F(v)); rod = (v) => st.sweep(F(v));
    }
    const [r0, r1] = q.rod ? q.rod.triRange : [b, b];
    parts.push({ a, b: r0, map: body, what: `floret ${k + 1}` }, { a: r0, b: r1, map: rod, what: `floret ${k + 1}'s stalk` }, { a: r1, b, map: body, what: `floret ${k + 1}` });
  }
  return { want, axis, stalks, parts: parts.filter((q) => q.b > q.a).sort((x, y) => x.a - y.a), head: node(0), peakR };
}

/* the restated bend applied to the straight stream, against the file's floats */
export function compareBent(file, straight, B) {
  let worst = 0, at = null, i = 0;
  const run = (b, map, what) => { for (; i < b * 9; i += 3) { const v = [straight[i], straight[i + 1], straight[i + 2]], q = map ? map(v) : v, d = Math.hypot(q[0] - file[i], q[1] - file[i + 1], q[2] - file[i + 2]); if (!(d <= worst)) { worst = d; at = what; } } };
  for (const p of B.parts) { run(p.a, B.head, 'the head'); run(p.b, p.map, p.what); }
  run(straight.length / 9, B.head, 'the head');
  return { worst, at };
}

/* a point outside the bent stem's own solid (the joins' region is inside it) */
export function outsideStem(B, S) {
  if (!B.axis) return (p) => Math.hypot(p[0], p[1]) > S.outerR || p[2] > S.rootZ || p[2] < S.rootZ - S.lengthMm;
  const n = 512, C = Array.from({ length: n + 1 }, (_, i) => B.axis.sweep([0, 0, B.axis.footZ + (B.axis.L * i) / n]));
  return (p) => { for (let i = 0; i < n; i++) { const a = C[i], u = add(C[i + 1], a, -1), w = add(p, a, -1), t = Math.min(1, Math.max(0, dot(w, u) / dot(u, u))); if (Math.hypot(...add(w, u, -t)) <= S.outerR) return false; } return true; };
}

/* BD0-BD4. `m` the page's metrics, `file` the exported floats, `E` / `F` the Node
   export rebuild and the same plant left straight ({ acc, built } each). */
export function bendClauses({ file, m, ui, E, F, gapMm, sides }) {
  const bad = [], want = bendAsked(ui);
  if (!!m.bend !== want.any) bad.push(`BD0: the controls ask for ${want.any ? 'a bent plant' : 'a straight one'} and the page reports ${m.bend ? 'a bend' : 'none'}`);
  if (!want.any) return { bad, flat: file, B: null };
  if (!m.bend || !E.built.bend) { bad.push('BD0: no record of the bend to read'); return { bad, flat: file, B: null }; }
  const B = restatedBend(ui, F.built), straight = F.acc.positions;
  if (straight.length !== file.length) { bad.push(`BD1: the straight twin is ${straight.length / 9} triangles and the file ${file.length / 9}`); return { bad, flat: file, B }; }
  const c = compareBent(file, straight, B);
  if (!(c.worst <= BEND_TOL_MM)) bad.push(`BD1: ${c.at} stands ${c.worst.toFixed(4)} mm from where the controls' own bend puts it (${BEND_TOL_MM} mm allowed)`);
  /* BD2 */
  const near = (a, b, tol) => Math.abs(a - b) <= tol, R = m.bend;
  if (!!R.stem !== want.arch) bad.push(`BD2: the stem ${want.arch ? 'should arch and is reported straight' : 'is reported arched with no arch asked'}`);
  if (R.stem && B.axis) {
    const over = B.axis.turnAsked - B.axis.turn > 1e-3;
    if (!near(R.stem.turnAskedRad, B.axis.turnAsked, 1e-12) || !near(R.stem.turnRad, B.axis.turn, 1e-3)) bad.push(`BD2: the stem is reported turning ${R.stem.turnRad} rad of ${R.stem.turnAskedRad}; the controls and the fold limit give ${B.axis.turn} of ${B.axis.turnAsked}`);
    if (over !== R.stem.clamped) bad.push(`BD2: the stem's clamp is reported ${R.stem.clamped} and the restated law ${over ? 'binds' : 'does not bind'}`);
    if (R.stem.peakRadiusMm < FOLD_MARGIN * B.peakR - 1e-9) bad.push(`BD2: the stem bends to a ${R.stem.peakRadiusMm} mm radius, tighter than ${FOLD_MARGIN} of its own ${B.peakR} mm`);
  }
  if (B.stalks.length !== (want.hang > 0 ? (R.florets || []).length : 0)) bad.push(`BD2: ${B.stalks.length} stalks should hang and ${(R.florets || []).length} are reported`);
  else B.stalks.forEach((s, k) => {
    const q = R.florets[k];
    if (!near(q.turnAskedRad, s.asked, 1e-3) || !near(q.turnRad, s.turn, 1e-3) || q.clamped !== s.asked - s.turn > 1e-9) bad.push(`BD2: floret ${k + 1}'s stalk is reported turning ${q.turnRad} of ${q.turnAskedRad} rad (clamped ${q.clamped}); restated ${s.turn} of ${s.asked}`);
  });
  /* BD3 */
  const facet = (r) => r * (1 - Math.cos(Math.PI / sides));
  const ladder = (st, kOf, r, what, n = st.length) => { let w = 0; for (let i = 1; i < n; i++) { const h = st[i] - st[i - 1], k = kOf((st[i] + st[i - 1]) / 2); w = Math.max(w, (k * (1 + k * r) * h * h) / 8); } if (w > 2 * facet(r)) bad.push(`BD3: ${what} is drawn with a chord ${w.toFixed(4)} mm off its curve; its own facets stand ${facet(r).toFixed(4)} mm off theirs`); };
  if (B.axis) ladder(F.built.stem.stations, (s) => B.axis.curvature(B.axis.L - s), B.peakR, 'the stem', F.built.stem.stations.length - (F.built.stem.cut && F.built.stem.cut.made ? 1 : 0));
  for (const s of B.stalks) { const st = F.built.inflorescenceBuilt.units[F.built.inflorescenceBuilt.placed[s.k].unit].stem.stations; ladder(st, (d) => (s.len - d > s.exit ? s.turn / (s.len - s.exit) : 0), F.built.inflorescence.pedicelR, `floret ${s.k + 1}'s stalk`); }
  /* BD4 */
  const P = F.built.inflorescence, I = F.built.inflorescenceBuilt;
  let headGapMm = null;
  /* a bent or hanging raceme is laid out on the flowers as they stand, or not at all */
  if (P && P.present && String(ui.inflorescence) === 'RACEME' && !P.posed) bad.push('BD4: this raceme is bent and its plan was laid out on the straight one');
  if (P && P.posed && P.insetSatisfied && I && I.placed.length) {
    const keep = outsideStem(B, F.built.stem);
    const grid = triGrid(file, [{ lo: 0, hi: F.built.hubTriEnd * 9, owner: 'head' }]);
    let best = 1.5 * gapMm, through = false;       // the question is the gap, so the search stops just past it
    for (const q of I.placed) {
      const [a, b] = q.block.triRange, seen = new Set();
      for (let j = a * 9; j < b * 9; j += 3) { const p = [file[j], file[j + 1], file[j + 2]], key = `${p}`; if (seen.has(key)) continue; seen.add(key); const d = nearest(grid, p, 'floret', best); if (d < best && keep(p)) best = d; }
      if (crosses(grid, file, a * 9, b * 9, 'floret', null) && crosses(grid, file, a * 9, b * 9, 'floret', keep)) through = true;
    }
    headGapMm = through ? 0 : best;
    if (headGapMm < gapMm) bad.push(`BD4: the plan says the flowers clear the head and the file has one ${headGapMm.toFixed(3)} mm from it (${gapMm} mm asked)`);
  }
  return { bad, flat: Float32Array.from(straight), B, worst: c.worst, headGapMm };
}
