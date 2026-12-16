#!/usr/bin/env node
/* ===================================================================
   A LAYER'S OWN RING: THE FLOOR AND THE PUSH — THE MUST-FAIL (Eva's rulings
   of Dec 14; read docs/bloom-layer-ring-outcome.md).

   WHY THIS EXISTS. The LR clauses (`layerRingClauses` in the harness) ride in
   both STL gates through Z3, and the apex mutant table never runs the Z
   family, so nothing there could show them fire. They are PURE functions of a
   metrics record, the controls and the row, so here the artefact is built on a
   MUTATED copy of bloom-geometry.js while the clauses are imported from the
   UNMUTATED harness: the reference (the controls and the row's own `@scopes`,
   restated) and the quantity (the mutated build) have different owners.

   THE STATES are block 85's own rows by label plus fixtures no matrix row
   holds (they are not matrix rows: adding rows owes a frozen phase, and the
   byte partition of this change is declared against phase96): the default
   bloom's layer 1 asked 0.10 (the sheet's own cell), the photo lotus v12 with
   layer 2 asked 1.50 (layers 1, 3 and 4 pushed — 3 and 4 own rings, pushed by
   Eva's Dec 16 ruling — and the grower moved out by the gap),
   a thin sheet (the floor is one fraction in both modes), and a hub grown by
   an owned WIDTH (nothing pushed).

   EVERY STATE IS BUILT IN BOTH MODES and the clauses run on both. The clean
   arm requires every clause silent and the floor fraction equal across the
   modes. `--control` runs each mutant: its anchor must match exactly once
   (checked for ALL before any runs), its WITNESS (a direct reading of the
   mutated module's own build, never the clause) must say the behaviour moved,
   and it must fire exactly the clauses it names.

   WHAT IT DOES NOT COVER: the page (the read-out's words and the control are
   panel route (as)'s), the STL (both STL gates carry Z3 on the stored rows),
   and whether the layers' own spacing LOOKS right as the gap (Eva's ruling,
   Dec 16, judged on the sheet; this tool holds the law, not the look).

   RUN:  node tools/verify-bloom-layer-ring.mjs [--control]
   =================================================================== */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as H from './bloom-harness.mjs';
import { flushAndExit } from './bloom-exit.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CONTROL = process.argv.includes('--control');
const SCOPES = H.SCOPES_SET_ID;
const F = await import(pathToFileURL(path.join(ROOT, 'bloom-file.js')).href);

const LABELS = [
  "LAYER RING: the range's minimum — layer 3 owns 0.10",
  "LAYER RING: the range's maximum — layer 2 owns 2.00 (the HUB GROWS to twice the area rule's ring, told)",
  'LAYER RING: hub growth — layer 3 owns 1.30 (the HUB GROWS to it; layers 1 and 2 keep their places, told)',
  'LAYER RING: hub growth on a dome — rise 0.25 x layer 3 owns 1.30 (the dome follows the grown rim)',
  'LAYER RING: layer 1 owns 0.80 (the outer whorl inside the rim)',
  'LAYER RING: layer 1 owns 1.25 (the HUB GROWS for the outer whorl, told)',
  'LAYER RING: beside an owned width — layer 2 owns a 12 mm width AND ring 0.60 (the ring wins; the foot follows the width)',
  'LAYER RING: GATED — RADIAL x 3 with per-layer OFF and a layer ring record (kept and inert)',
];
const MATRIX = H.buildMatrix();
const fromMatrix = LABELS.map((l) => { const r = MATRIX.find((x) => x.label === l); if (!r) throw new Error(`verify-bloom-layer-ring: no matrix row "${l}"`); return r; });
const fx = (label, controls, layers) => ({ label, set: [...Object.entries(controls).map(([id, value]) => ({ id, value: typeof value === 'object' ? JSON.stringify(value) : String(value) })), { id: SCOPES, value: { layers, petals: [], tiers: [] } }] });
/* the photo lotus v12, as a row: its controls and its layer entries, with layer 2's ring set */
const LOTUS = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/photo-to-bloom/eva-set/lotus/lotus-v12.subset.bloom-design.json'), 'utf8'));
const lotusWith = (layer, ring) => LOTUS.overrides.layers.map((e) => (e.layer === layer ? { ...e, values: { ...(e.values || {}), layerRing: ring } } : e));
const FIX = {
  defaultFloor: fx('FIXTURE: the default bloom, layer 1 asks 0.10 (FLOORED)', { scopeLayers: 'ON' }, [{ layer: 0, offsets: {}, values: { layerRing: 0.1 } }]),
  lotusPush: fx('FIXTURE: lotus v12, layer 2 asks 1.50 (layers 1, 3 and 4 PUSHED, the grower moved out by the gap)', LOTUS.controls, lotusWith(1, 1.5)),
  lotusFloor: fx('FIXTURE: lotus v12, layer 2 asks 0.10 (just over its floor)', LOTUS.controls, lotusWith(1, 0.1)),
  thinFloor: fx('FIXTURE: sheet 0.60 x 3 layers, layer 3 asks 0.10 (FLOORED, one fraction in both modes)', { layerCount: 3, scopeLayers: 'ON', sheetThickness: 0.6 }, [{ layer: 2, offsets: {}, values: { layerRing: 0.1 } }]),
  twoLayers: fx('FIXTURE: 2 layers, layer 2 owns 1.30 (one other layer: the gap is the two whorls\' derived spacing)', { layerCount: 2, scopeLayers: 'ON' }, [{ layer: 1, offsets: {}, values: { layerRing: 1.3 } }]),
  floorGap: fx('FIXTURE: 3 layers at layerSize 0.90, layer 3 owns 1.30 (the layers\' spacing is under one ring floor, so the floor binds)', { layerCount: 3, layerSize: 0.9, scopeLayers: 'ON' }, [{ layer: 2, offsets: {}, values: { layerRing: 1.3 } }]),
  widthGrow: fx('FIXTURE: layer 3 owns a width past Petal width (the hub grows for a WIDTH — nothing pushed)', { layerCount: 3, scopeLayers: 'ON' }, [{ layer: 2, offsets: { petalWidth: 6 } }]),
};
const ROWS = [...fromMatrix, ...Object.values(FIX)];
const kindOf = new Map(H.CONTROLS.map((c) => [c.id, c]));
const stateOf = (row) => {
  const s = { ...H.DEFAULTS };
  for (const w of row.set || []) {
    if (w.id === SCOPES) continue;
    const c = kindOf.get(w.id); if (!c) throw new Error(`${row.label}: no control ${w.id}`);
    s[w.id] = c.kind === 'slider' ? Number(w.value) : c.kind === 'curve' && typeof w.value === 'string' ? JSON.parse(w.value) : w.value;
  }
  return s;
};
const uiOf = (st) => Object.fromEntries(Object.entries(st).map(([k, v]) => [k, typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v)]));

/* a Node build's metrics — the fields the LR clauses read, off footRing()'s
   record the way bloom.js's __bloomMetrics() reads them off the page's */
function metricsOf(G, st, row, exportMode) {
  const acc = new G.MeshBuilder({ exportMode });
  const b = G.buildBloomInto(acc, st, { below: null, scopes: H.rowScopesForBuild(row) });
  const fr = b.foot;
  return {
    continuousMode: fr.continuousMode, headAbsent: false, sphereMode: !!fr.sphereMode, slotCount: fr.slotCount, mirror: fr.mirror ?? null,
    rings: fr.rings.map((r) => ({ radius: r.radius, thickness: r.thickness, ownRing: r.ownRing ? { ...r.ownRing } : null, derivedRingFactor: r.derivedRingFactor, ownWidth: r.ownWidth ?? null, pushed: r.pushed ? { ...r.pushed } : null, ringFloorFactor: r.ringFloorFactor, crossesAxis: r.crossesAxis, underFootFloor: r.underFootFloor })),
    derivedRadius: fr.rings[0].derivedRadius, hubRadius: fr.hub.radius, hubGrowth: fr.hub.growth ? { ...fr.hub.growth } : null,
  };
}
function clausesOn(G, row) {
  const st = stateOf(row), ui = uiOf(st), msgs = [], ms = {};
  for (const exportMode of [false, true]) {
    const m = metricsOf(G, st, row, exportMode); ms[exportMode ? 'export' : 'live'] = m;
    const widths = m.rings.map((r, L) => H.ownedWidthRestated(row, ui, m, L));
    for (const x of H.layerRingClauses(m, ui, row, widths)) msgs.push(`${x} [${exportMode ? 'export' : 'live'}]`);
  }
  /* LR5 — MODE-FREE: one floor fraction, and the same layers floored / pushed, in both modes */
  const a = ms.live.rings, b = ms.export.rings;
  if (a[0].ringFloorFactor !== b[0].ringFloorFactor) msgs.push(`LR5: the floor fraction is ${a[0].ringFloorFactor} live and ${b[0].ringFloorFactor} in export — which rings are floored may not depend on the mode`);
  a.forEach((r, L) => {
    if ((r.ownRing && r.ownRing.built) !== (b[L].ownRing && b[L].ownRing.built)) msgs.push(`LR5: ring ${L}'s built fraction differs between the modes (${JSON.stringify(r.ownRing)} / ${JSON.stringify(b[L].ownRing)})`);
    if ((r.pushed !== null) !== (b[L].pushed !== null)) msgs.push(`LR5: ring ${L} is pushed in one mode and not the other`);
  });
  return { ms, msgs };
}
const famsOf = (msgs) => new Set(msgs.map((x) => (/^([A-Z]+\d+):/.exec(x) || [])[1]).filter(Boolean));

async function loadGeometry(mut) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'layer-ring-'));
  for (const f of ['bloom-geometry.js', 'bloom-registry.js', 'bloom-file.js', 'bloom-curve.js']) fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
  fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
  if (mut) {
    const src = fs.readFileSync(path.join(dir, 'bloom-geometry.js'), 'utf8');
    fs.writeFileSync(path.join(dir, 'bloom-geometry.js'), src.replace(mut.find, mut.into));
  }
  return import(pathToFileURL(path.join(dir, 'bloom-geometry.js')).href);
}
const liveOf = (G, row) => metricsOf(G, stateOf(row), row, false);
const exportOf = (G, row) => metricsOf(G, stateOf(row), row, true);

const MUTANTS = [
  { id: 'the-floor-is-removed', names: ['LR1'], why: 'a ring asked under the floor is built where it was asked: the feet cross the axis (the sheet\'s 0.10 cell on the default bloom)',
    find: '    if (p.ownRing === null || !(p.ringFactor < ringFloorFactor)) continue;', into: '    continue;',
    witness: (M) => { const r = liveOf(M, FIX.defaultFloor).rings[0]; return r.radius < 1.6 && r.crossesAxis ? null : `the default bloom's ring at 0.10 stands at ${r.radius} mm`; } },
  { id: 'the-floor-is-never-told', names: ['LR1'], why: 'the ring is built at the floor and the record says nothing was floored — the asked-vs-built read-out goes silent',
    find: 'clamped: true, floored: true, floorFactor: ringFloorFactor', into: 'clamped: true, floored: false, floorFactor: ringFloorFactor',
    witness: (M) => { const r = liveOf(M, FIX.defaultFloor).rings[0]; return r.ownRing.floored === false && Math.abs(r.radius - 1.6) < 1e-9 ? null : `the record reads ${JSON.stringify(r.ownRing)}`; } },
  { id: 'the-floor-reads-the-modes-own-ring', names: ['LR1', 'LR5'], why: 'the floor fraction is taken on the build\'s own R0, so a thin sheet floors at one fraction live and another in export',
    find: '  const ringFloorR0 = r0AtThickness(Number(state.sheetThickness));', into: '  const ringFloorR0 = R0;',
    witness: (M) => { const a = liveOf(M, FIX.thinFloor).rings[0].ringFloorFactor, b = exportOf(M, FIX.thinFloor).rings[0].ringFloorFactor; return a !== b ? null : `the fraction is ${a} in both modes`; } },
  { id: 'the-push-is-skipped', names: ['LR0', 'LR2', 'LR3', 'LR4', 'LR6'], why: 'an owned ring grows the hub and the other layers keep their places — the lotus at 1.50, its outer layer left inside the hub (the Dec 14 sheet)',
    find: "  if (growLayer >= 0 && raw[growLayer].ownRing !== null) {\n    const shift", into: "  if (false) {\n    const shift",
    witness: (M) => { const m = liveOf(M, FIX.lotusPush); return m.rings[0].radius < m.hubRadius - 4 ? null : `lotus layer 1 stands at ${m.rings[0].radius} against a hub of ${m.hubRadius}`; } },
  { id: 'an-owned-layer-is-held-inside-the-hub', names: ['LR0', 'LR2', 'LR3', 'LR4', 'LR6'], why: "a layer that owns its ring stays where it asked inside the grown hub — Dec 14's hold, superseded by Eva's Dec 16 ruling (a); the held layers then set the ladder step, so the grower's gap and the hub are wrong too",
    find: '      if (k === growLayer) return;\n      const from', into: '      if (k === growLayer || p.ownRing !== null) return;\n      const from',
    witness: (M, C) => { const a = liveOf(M, FIX.lotusPush).rings[2].radius, b = liveOf(C, FIX.lotusPush).rings[2].radius; return a < b - 1 ? null : `lotus layer 3 (owns its ring) stands at ${a}, clean ${b}`; } },
  { id: 'two-whorls-on-one-ring', names: ['LR0', 'LR3', 'LR4', 'LR6'], why: 'the grower keeps no gap, so a pushed layer that stood on the old rim lands on the grower\'s own ring (the lotus at 1.50 on the Dec 14 built sheet)',
    find: '      if (growFactor < need) {', into: '      if (false) {',
    witness: (M) => { const m = liveOf(M, FIX.lotusPush); return Math.abs(m.rings[0].radius - m.rings[1].radius) < 1e-9 ? null : `lotus layers 1 and 2 stand at ${m.rings[0].radius} / ${m.rings[1].radius}`; } },
  { id: 'a-layer-is-pushed-with-no-hub-growth', names: ['LR1', 'LR2', 'LR3'], why: 'layers move out though no owned ring grew the hub (a layer owning 0.80 of the hub ring, inside the rim)',
    find: '  let gapped = null;\n', into: '  let gapped = null;\n  if (growLayer < 0 && raw.some((p) => p.ownRing !== null)) raw.forEach((p) => { p.pushed = { from: p.ringFactor, to: p.ringFactor + 0.1, byMm: R0 * 0.1 }; p.ringFactor += 0.1; });\n',
    witness: (M, C) => { const a = liveOf(M, fromMatrix[4]).rings[1].radius, b = liveOf(C, fromMatrix[4]).rings[1].radius; return a > b + 0.5 ? null : `layer 2 stands at ${a}, clean ${b}`; } },
  { id: 'a-width-grown-hub-pushes', names: ['LR0', 'LR2', 'LR3', 'LR4'], why: 'a hub grown by an owned WIDTH (the Oct 16 ruling, unchanged) pushes the other layers too',
    find: "  if (growLayer >= 0 && raw[growLayer].ownRing !== null) {\n    const shift", into: "  if (growLayer >= 0) {\n    const shift",
    witness: (M, C) => { const a = liveOf(M, FIX.widthGrow).rings[0].radius, b = liveOf(C, FIX.widthGrow).rings[0].radius; return a > b + 0.5 ? null : `layer 1 stands at ${a}, clean ${b}`; } },
  { id: 'the-pushed-layer-lands-on-the-rim', names: ['LR0', 'LR3', 'LR4', 'LR6'], why: 'every pushed layer is put ON the grown rim instead of keeping its own spacing from it',
    find: '      const from = p.ringFactor, to = from + shift;', into: '      const from = p.ringFactor, to = growFactor;',
    witness: (M) => { const m = liveOf(M, fromMatrix[5]); return Math.abs(m.rings[1].radius - m.rings[2].radius) < 1e-9 ? null : `layers 2 and 3 stand at ${m.rings[1].radius} / ${m.rings[2].radius}`; } },
  { id: 'the-gap-is-typed', names: ['LR0', 'LR3', 'LR4', 'LR6'], why: 'the grower\'s gap is a typed fraction (0.05 of R0) instead of the layers\' own spacing — 0.81 mm on the lotus, under the 1.6 mm floor',
    find: '      const need = raw[nearest].ringFactor + gapFactor;', into: '      const need = raw[nearest].ringFactor + 0.05;',
    witness: (M, C) => { const a = liveOf(M, FIX.lotusPush).hubRadius, b = liveOf(C, FIX.lotusPush).hubRadius; return a < b - 0.1 ? null : `lotus hub ${a}, clean ${b}`; } },
  { id: 'the-gap-is-one-ring-floor', names: ['LR0', 'LR3', 'LR4', 'LR6'], why: 'the grower keeps one ring floor (the first Dec 16 build) instead of the layers\' own spacing — 1.60 mm on the lotus where the ladder step is 5.47 mm',
    find: "      const gapFactor = by === 'spacing' ? step : ringFloorFactor;", into: '      const gapFactor = ringFloorFactor;',
    witness: (M, C) => { const a = liveOf(M, FIX.lotusPush).hubRadius, b = liveOf(C, FIX.lotusPush).hubRadius; return a < b - 1 ? null : `lotus hub ${a}, clean ${b}`; } },
  { id: 'the-gap-has-no-floor', names: ['LR0', 'LR3', 'LR4', 'LR6'], why: 'the layers\' spacing is taken even where it is under one ring floor (layerSize 0.90: a step of 0.10 of R0, 1.32 mm)',
    find: "      const gapFactor = by === 'spacing' ? step : ringFloorFactor;", into: '      const gapFactor = step;',
    witness: (M, C) => { const a = liveOf(M, FIX.floorGap).hubRadius, b = liveOf(C, FIX.floorGap).hubRadius; return a < b - 0.1 ? null : `hub ${a}, clean ${b}`; } },
  { id: 'the-lone-layer-keeps-no-spacing', names: ['LR0', 'LR3', 'LR4', 'LR6'], why: 'with one other layer the step is taken as 0, so the grower keeps only the ring floor instead of the two whorls\' derived spacing',
    find: ' : Math.abs(raw[growLayer].derivedRingFactor - raw[nearest].derivedRingFactor);', into: ' : 0;',
    witness: (M, C) => { const a = liveOf(M, FIX.twoLayers).hubRadius, b = liveOf(C, FIX.twoLayers).hubRadius; return a < b - 1 ? null : `hub ${a}, clean ${b}`; } },
];

const SRC = fs.readFileSync(path.join(ROOT, 'bloom-geometry.js'), 'utf8');
const stale = MUTANTS.filter((mu) => SRC.split(mu.find).length !== 2);
if (stale.length) { console.log(`verify-bloom-layer-ring: FAILED — anchor(s) not matching exactly once: ${stale.map((m) => m.id).join(', ')}`); await flushAndExit(1); }

const C = await loadGeometry(null);
let failed = 0;
for (const row of ROWS) {
  const { msgs, ms } = clausesOn(C, row);
  if (msgs.length) { failed++; console.log(`FAIL  clean: ${row.label}\n      ${msgs.slice(0, 4).join('\n      ')}`); }
  else console.log(`ok    clean: ${row.label.slice(0, 96)} · rings ${ms.export.rings.map((r) => r.radius.toFixed(2) + (r.ownRing && r.ownRing.floored ? ' FLOORED' : '') + (r.pushed ? ' pushed' : '') + (r.ownRing && r.ownRing.gapped ? ' GAPPED' : '')).join(' / ')} · hub ${ms.export.hubRadius.toFixed(2)}`);
}
/* the clean tree's own vacuity guards: the fixtures do what they are named for */
{
  const d = liveOf(C, FIX.defaultFloor).rings[0], lp = liveOf(C, FIX.lotusPush), lf = liveOf(C, FIX.lotusFloor).rings[1], wg = liveOf(C, FIX.widthGrow);
  const want = [
    [d.ownRing && d.ownRing.floored === true && !d.crossesAxis && !d.underFootFloor, 'the default bloom at 0.10 is floored and carries neither flag'],
    [lp.rings[0].pushed && lp.rings[0].radius < lp.hubRadius && lp.rings[1].ownRing.gapped, 'lotus layer 1 is pushed with the rim and the grower (layer 2) moved out by the gap'],
    [lp.rings[2].pushed && lp.rings[3].pushed && lp.rings[2].ownRing.pushed && lp.rings[3].ownRing.pushed, 'lotus layers 3 and 4 (owning rings) are pushed too'],
    [Math.abs((lp.hubRadius - lp.rings[0].radius) - (lp.rings[0].radius - lp.rings[2].radius)) < 1e-9 && lp.rings[1].ownRing.gapped.by === 'spacing', 'on the lotus the grower stands outside layer 1 by the step layer 1 stands outside layer 3 (the layers\' own spacing)'],
    [(() => { const t = liveOf(C, FIX.twoLayers); return t.rings[1].ownRing.gapped && t.rings[1].ownRing.gapped.stepFromLayer === -1 && t.rings[1].ownRing.gapped.by === 'spacing'; })(), 'two layers: the grower is gapped by the two whorls\' derived spacing'],
    [(() => { const t = liveOf(C, FIX.floorGap); return t.rings[2].ownRing.gapped && t.rings[2].ownRing.gapped.by === 'floor'; })(), 'layerSize 0.90: the layers\' spacing is under the floor, so the floor binds'],
    [lf.ownRing && lf.ownRing.floored !== true, 'the lotus at 0.10 is NOT floored (its floor is under 0.10)'],
    [wg.hubGrowth && wg.hubGrowth.by === 'width' && wg.rings.every((r) => !r.pushed), 'a width-grown hub pushes nothing'],
  ];
  for (const [ok, what] of want) if (!ok) { failed++; console.log(`FAIL  fixture: ${what}`); }
}
if (CONTROL) {
  for (const mu of MUTANTS) {
    const M = await loadGeometry(mu);
    const w = mu.witness(M, C);
    if (w) { failed++; console.log(`FAIL  ${mu.id}: the witness says the behaviour did not move (${w})`); continue; }
    const fired = new Set(), threw = [];
    for (const row of ROWS) {
      let r = null;
      try { r = clausesOn(M, row); } catch (e) { threw.push(row.label.slice(0, 50)); continue; }
      for (const f of famsOf(r.msgs)) fired.add(f);
    }
    if (threw.length) console.log(`      (${mu.id}: the build THREW on ${threw.length} row(s), set aside as loud — ${threw.join('; ')})`);
    const missed = mu.names.filter((n) => !fired.has(n)), extra = [...fired].filter((f) => !mu.names.includes(f));
    if (missed.length || extra.length) { failed++; console.log(`FAIL  ${mu.id}: names ${mu.names.join(', ')} · fired ${[...fired].join(', ') || 'nothing'}${missed.length ? ` · MISSED ${missed.join(', ')}` : ''}${extra.length ? ` · UNCLAIMED ${extra.join(', ')}` : ''}`); }
    else console.log(`ok    ${mu.id}: names ${mu.names.join(', ')} · fired ${[...fired].join(', ')}`);
  }
}
console.log(failed ? `\nverify-bloom-layer-ring: FAILED — ${failed} finding(s)` : `\nverify-bloom-layer-ring: PASS — ${ROWS.length} states clean in both modes${CONTROL ? `; ${MUTANTS.length} of ${MUTANTS.length} mutants fired the clauses they name, each witnessed on its mutated module` : ''}`);
/* no bare exit after output: the exit code is set and the process drains */
process.exitCode = failed ? 1 : 0;
