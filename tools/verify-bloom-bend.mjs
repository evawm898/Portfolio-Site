#!/usr/bin/env node
/* THE NODDING STEM — CLEAN ARM AND MUST-FAIL (docs/bloom-nodding-stem.md).

   BD0-BD4 (`bendClauses`, tools/bloom-bend.mjs) ride in both STL gates on every
   row. This is what shows they can FIRE: the plant is built on a MUTATED copy of
   bloom-geometry.js and judged by the unmutated clauses, whose own law is
   written from the controls and never reads the geometry's.

   CLEAN: every state below is silent, in both modes, at one triangle count.
   --control: each mutant's anchor matches exactly once (checked for all before
   any runs), the bytes of its state move, and the clauses it names fire.

   RUN:  node tools/verify-bloom-bend.mjs [--control]                       */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { flushAndExit } from './bloom-exit.mjs';
import { bendClauses } from './bloom-bend.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (f) => import(pathToFileURL(path.join(ROOT, f)).href);
const G = await load('bloom-geometry.js'), { DEFAULTS } = await load('bloom-registry.js');

const SPRAY = { stemLength: 120, inflorescence: 'RACEME', floretNodes: 4, floretScale: 0.5, pedicelLength: 20 };
const STATES = {
  arch: { stemLength: 80, stemArch: 90 },
  clamped: { stemLength: 20, stemDiameter: 12, stemArch: 180, stemArchStart: 0.9, stemArchBias: 1 },
  leaves: { stemLength: 120, stemArch: 120, stemNodeSwelling: 0.8, stemNodeKink: 0.6, leafLength: 50, leafNodes: 3 },
  bells: { ...SPRAY, stemArch: 110, floretHang: 1, floretSide: 'ONE_SIDE' },
  half: { ...SPRAY, floretHang: 0.5 },
  near: { ...SPRAY, petalLength: 30, floretScale: 0.4, stemArch: 100, floretHang: 0.6 },   // the stem's own inset is not enough here
  straight: { stemLength: 80, stemArchStart: 0.9, stemArchBias: 1 },
};
const MUTANTS = [
  { id: 'the-leaves-stay-behind', state: 'leaves', breaks: ['BD1'], from: "jobs.push([...lb.block.triRange, at(leaf.nodeDepthsMm[lb.nodeIndex])]);", to: "jobs.push([...lb.block.triRange, still]);" },
  { id: 'the-arch-starts-from-the-flower', state: 'arch', breaks: ['BD1'], from: "    start: num(state.stemArchStart, STEM_ARCH_START_DEFAULT, STEM_ARCH_START_RANGE),", to: "    start: 1 - num(state.stemArchStart, STEM_ARCH_START_DEFAULT, STEM_ARCH_START_RANGE)," },
  { id: 'the-fold-limit-is-removed', state: 'clamped', breaks: ['BD1', 'BD2'], from: "  const floorRadius = FOLD_CLAMP_MARGIN * radiusMm;\n  /* spineLaw", to: "  const floorRadius = 1e-3 * radiusMm;\n  /* spineLaw" },
  { id: 'the-stations-ignore-the-bend', state: 'arch', breaks: ['BD3'], from: "  if (!bend) return nodeLaw ? stemNodeStations(nodeLaw, a, b) : [a, b];\n  const s1", to: "  if (!bend || !nodeLaw) return nodeLaw ? stemNodeStations(nodeLaw, a, b) : [a, b];\n  const s1" },
  { id: 'the-stalks-ignore-the-lean', state: 'bells', breaks: ['BD1', 'BD2'], from: "  const phi = stemBend ? stemBend.frameAt(stemBend.lengthMm - d).phi : 0;\n  /* the ground", to: "  const phi = 0;\n  /* the ground" },
  { id: 'the-hang-is-all-or-nothing', state: 'half', breaks: ['BD1', 'BD2'], from: "  const B = pedicelBend(plan, lengthMm, plan.hang * angle, e, tipZLocal);", to: "  const B = pedicelBend(plan, lengthMm, angle, e, tipZLocal);" },
  { id: 'the-flowers-are-not-kept-off-the-head', state: 'near', breaks: ['BD4'], from: "occupancy(posedHeadPoints(headPositions, stem), true)", to: "occupancy([], true)" },
  { id: 'the-layout-is-the-straight-ones', state: 'bells', breaks: ['BD4'], from: "  const posed = !umbel && (stem.bend !== null || hang > 0);", to: "  const posed = false;" },
];

function judge(M, set) {
  const ui = { ...DEFAULTS, ...set };
  const b = (exportMode, opt = {}) => { const acc = new M.MeshBuilder({ exportMode }); return { acc, built: M.buildBloomInto(acc, ui, { below: null, ...opt }) }; };
  const E = b(true), F = b(true, { unbent: true }), L = b(false);
  const r = bendClauses({ file: Float32Array.from(E.acc.positions), m: { bend: L.built.bend || null }, ui, E, F, gapMm: G.MIN_FEATURE_MM, sides: G.HUB_SECTORS });
  if (L.acc.triangleCount !== E.acc.triangleCount) r.bad.push(`BD3: ${L.acc.triangleCount} triangles live and ${E.acc.triangleCount} in the file`);
  return { ...r, positions: E.acc.positions, tris: E.acc.triangleCount };
}

const bad = [], clean = {};
for (const [k, set] of Object.entries(STATES)) {
  const r = clean[k] = judge(G, set);
  console.log(`  ${r.bad.length ? 'FAIL' : 'ok  '} ${k}: ${r.tris.toLocaleString('en-US')} tris${r.worst === undefined ? ', nothing bent' : `, the file is the restated bend to ${r.worst.toExponential(1)} mm`}${r.headGapMm ? `, the flowers at least ${r.headGapMm.toFixed(2)} mm off the head` : ''}`);
  for (const x of r.bad) bad.push(`FAIL ${k}: ${x}`);
}
if (process.argv.includes('--control') && !bad.length) {
  const src = fs.readFileSync(path.join(ROOT, 'bloom-geometry.js'), 'utf8');
  for (const m of MUTANTS) if (src.split(m.from).length !== 2) bad.push(`FAIL ${m.id}: its anchor matches ${src.split(m.from).length - 1} times`);
  if (!bad.length) for (const m of MUTANTS) {
    const f = `bloom-geometry.__mutant_bend_${m.id.replace(/-/g, '_')}.js`;
    let r;
    try { fs.writeFileSync(path.join(ROOT, f), src.replace(m.from, () => m.to)); r = judge(await load(f), STATES[m.state]); }
    catch (e) { bad.push(`FAIL ${m.id}: threw ${e.message}`); continue; }
    finally { fs.rmSync(path.join(ROOT, f), { force: true }); }
    const P = clean[m.state].positions, moved = P.length !== r.positions.length || P.some((v, i) => v !== r.positions[i]);
    const fired = [...new Set(r.bad.map((x) => x.slice(0, 3)))].sort(), missed = m.breaks.filter((x) => !fired.includes(x));
    if (!moved) bad.push(`FAIL ${m.id}: no byte of "${m.state}" moved — the mutant does nothing`);
    if (missed.length) bad.push(`FAIL ${m.id}: ${missed.join(', ')} stayed silent (fired: ${fired.join(', ') || 'nothing'})`);
    console.log(`  ${!moved || missed.length ? 'FAIL' : 'ok  '} ${m.id}: ${fired.join(', ') || 'silent'}`);
  }
}
for (const x of bad) console.log(x);
console.log(bad.length ? `nodding stem: FAIL — ${bad.length} finding(s)` : `nodding stem: PASS — ${Object.keys(STATES).length} states${process.argv.includes('--control') ? `, ${MUTANTS.length} of ${MUTANTS.length} mutants caught` : ''}`);
await flushAndExit(bad.length ? 1 : 0);
