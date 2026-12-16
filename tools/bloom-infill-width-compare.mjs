#!/usr/bin/env node
/* ===================================================================
   bloom-infill-width-compare.mjs — THE INFILL'S TWO HOLE-WIDTH ESTIMATORS,
   SIDE BY SIDE. A measurement, not a gate. Not in CI. It changes nothing.

   The builder decides "does this cell keep its hole" with `infillWidthMm`
   (bloom-geometry.js): the largest inset of the plan polygon that is still
   non-empty, each edge moved in by a SURFACE distance read off the metric
   field. Clause I1 of tools/verify-bloom-infill.mjs measures the hole on
   the object with `holeWidthOnObjectMm`: twice the shortest IN-SHEET path
   from the plan polygon's Chebyshev centre to its rim. Both are compared
   with the same 1.50 mm bar, and they are not the same quantity.

   This tool prints, for each state, both estimates for EVERY cell's drawn
   hole (kept or dropped), their difference, and the two failure counts:
   kept holes under the bar by I1's measure, dropped holes over it.

   `holeWidthOnObjectMm` is SLICED OUT of the gate's own source (the gate
   runs its sweep at import, so it cannot be imported), so the function
   measured with is the function I1 ships. A failed slice throws.

   Usage:  node tools/bloom-infill-width-compare.mjs [--json]
   What it does not cover: one petal per state (ring 0, slot 0), EXPORT
   mode only; the states are the handful listed in STATES below.
   =================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as G from '../bloom-geometry.js';
import { DEFAULTS } from '../bloom-registry.js';
import { firstSlot } from './bloom-first-slot.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const gateSrc = fs.readFileSync(path.join(HERE, 'verify-bloom-infill.mjs'), 'utf8');
function slice(name) {
  const a = gateSrc.indexOf(`function ${name}(`);
  if (a < 0) throw new Error(`slice: no function ${name} in verify-bloom-infill.mjs`);
  const b = gateSrc.indexOf('\n}\n', a);
  if (b < 0) throw new Error(`slice: ${name} has no end`);
  return gateSrc.slice(a, b + 2);
}
const holeWidthOnObjectMm = new Function(`${slice('holeWidthOnObjectMm')}\nreturn holeWidthOnObjectMm;`)();

const FORM_MAX = { petalCup: 1.2, petalCupGradient: 1, petalRoll: 330, petalTwist: 180, petalSpineCurl: 360 };
const STATES = [
  ['the ruled defaults', {}],
  ['density 40', { infillDensity: 40 }],
  ['petalWidth 8 (narrow)', { petalWidth: 8 }],
  ['roll 330', { petalRoll: 330 }],
  ['cup 1.2 x curl 360', { petalCup: 1.2, petalSpineCurl: 360 }],
  ['ALL FORM MAX', FORM_MAX],
  ['ALL FORM MAX x density 40', { ...FORM_MAX, infillDensity: 40 }],
  ['cup 1.2 x curl 180', { petalCup: 1.2, petalSpineCurl: 180 }],
];

const BAR = G.INFILL_HOLE_MM;
const stat = (a) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return { min: s[0], med: s[s.length >> 1], max: s[s.length - 1] }; };
const f = (x, d = 4) => (x === null || x === undefined ? '-' : x.toFixed(d));

const out = [];
for (const [name, set] of STATES) {
  const st = { ...DEFAULTS, ...set, petalInfill: 'VORONOI' };
  const acc0 = new G.MeshBuilder({ exportMode: true });
  const { ring, slot } = firstSlot(st, acc0);
  const a = new G.MeshBuilder({ exportMode: true, captureGrid: true });
  const petal = G.buildPetalInto(a, st, ring, slot, null, true);
  const surface = G.petalSurface(st, ring, slot, null, acc0);
  const F = petal.infill;
  if (!F || F.refused) { out.push({ name, refused: F ? F.refused : 'no infill record' }); continue; }
  const g = petal.grid[0];
  const plan = G.petalInfillPlan(surface, g.rows, { rowFrom: g.rowFrom, rowTo: g.rowTo, label: g.label, spanAt: () => [-1, 1] }, {
    density: F.density, passes: st.infillRelax, gamma: st.infillLaw, aniso: st.infillAniso, baseFrac: st.infillBase, round: st.infillRound,
  });
  /* the re-plan must be the build's own plan, or the table describes another petal */
  const same = plan.achieved === F.achieved && plan.widthsMm.length === F.widthsMm.length && plan.widthsMm.every((w, i) => Object.is(w, F.widthsMm[i]));
  const rows = [];
  for (let i = 0; i < plan.cells.length; i++) {
    const h = plan.holes[i]; if (!h) { rows.push({ i, hole: false, kept: false, builder: plan.widthsMm[i] }); continue; }
    const o = holeWidthOnObjectMm(surface, h);
    rows.push({ i, hole: true, kept: !!plan.cellOpen[i], builder: plan.widthsMm[i], inSheet: o.surfaceMm, three: o.threeMm, planMm: o.planMm });
  }
  const withHole = rows.filter((r) => r.hole);
  const kept = withHole.filter((r) => r.kept), dropped = withHole.filter((r) => !r.kept);
  const emitted = (F.emittedLoops || []).map((l) => holeWidthOnObjectMm(surface, l).surfaceMm);
  out.push({
    name, same, planFlat: !!plan.planFlat, cells: plan.cells.length, kept: kept.length, dropped: dropped.length, noPolygon: rows.length - withHole.length,
    diffAll: stat(withHole.map((r) => r.builder - r.inSheet)),
    diffKept: stat(kept.map((r) => r.builder - r.inSheet)),
    builderKept: stat(kept.map((r) => r.builder)), inSheetKept: stat(kept.map((r) => r.inSheet)),
    emittedKept: stat(emitted),
    keptUnderBarI1: kept.filter((r) => r.inSheet < BAR).length,
    emittedUnderBarI1: emitted.filter((w) => w < BAR).length,
    droppedOverBarI1: dropped.filter((r) => r.inSheet >= BAR).length,
    droppedDetail: dropped.map((r) => ({ builder: +r.builder.toFixed(4), inSheet: +r.inSheet.toFixed(4) })),
    rows,
  });
}

if (process.argv.includes('--json')) { console.log(JSON.stringify(out, null, 1)); process.exit(0); }
console.log(`bar ${BAR.toFixed(2)} mm · builder = infillWidthMm on the plan polygon (metric field) · I1 = holeWidthOnObjectMm, in-sheet, on the same polygon; "emitted" = I1 on the loops the emitter walked (I1's own subject)`);
console.log('difference = builder - I1 (positive: the builder reads WIDER than I1)\n');
for (const r of out) {
  if (r.refused) { console.log(`${r.name}: refused (${r.refused})\n`); continue; }
  console.log(`${r.name}${r.same ? '' : '   [RE-PLAN DIFFERS FROM THE BUILD — figures below are not the build\'s]'}`);
  console.log(`  cells ${r.cells} · kept ${r.kept} · dropped ${r.dropped}${r.noPolygon ? ` · no hole polygon ${r.noPolygon}` : ''} · plan ${r.planFlat ? 'flat' : 'curved (metric field)'}`);
  if (r.diffAll) console.log(`  builder - I1, every hole:  min ${f(r.diffAll.min)}  median ${f(r.diffAll.med)}  max ${f(r.diffAll.max)} mm`);
  if (r.diffKept) console.log(`  builder - I1, kept holes:  min ${f(r.diffKept.min)}  median ${f(r.diffKept.med)}  max ${f(r.diffKept.max)} mm`);
  if (r.builderKept) console.log(`  narrowest kept hole: builder ${f(r.builderKept.min)} · I1 on the plan polygon ${f(r.inSheetKept.min)} · I1 on the emitted loop ${f(r.emittedKept && r.emittedKept.min)} mm`);
  console.log(`  kept and UNDER the bar by I1: ${r.keptUnderBarI1} (plan polygon), ${r.emittedUnderBarI1} (emitted loop) · dropped and OVER the bar by I1: ${r.droppedOverBarI1}`);
  if (r.droppedDetail.length) console.log(`  dropped holes (builder / I1): ${r.droppedDetail.map((d) => `${d.builder}/${d.inSheet}`).join('  ')}`);
  console.log('');
}
