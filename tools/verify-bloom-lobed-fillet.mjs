#!/usr/bin/env node
/* ===================================================================
   verify-bloom-lobed-fillet.mjs — THE S5c FILLET RULES, AND THEIR MUST-FAILS
   (the small-fix bundle, Dec 14; docs/bloom-small-fix-bundle-outcome.md §6).

   Two rules a broad sinus's fillet (S5's `lobedRoundBottoms` fillet branch)
   now obeys, each checked on the sampler's own states
   (tools/bloom-lobed-sinus-sample.mjs, seed 20261008, roundness 0.12):
     A. SUB-VISIBLE IS DEAD. A sinus whose largest fitting fillet enters the
        lamina by no more than LOBED_FILLET_VISIBLE_MM (a hundredth of the
        minimum feature, LF36's own bar) is told ALREADY ROUND and builds no
        fillet. Clean: LF36 (the harness's shipped `lobedFilletClauses`) is
        silent on the nine sampled states that carry one. Must-fail: a copy
        of the geometry with `filletSubVisible` forced false — the sinus is
        told LIVE — and LF36's converse must fire on every one.
     B. A FILLET KEEPS THE OPENING. A fillet adds material, and one that would
        close the drawn opening under the 1 mm print gap does not fit. Clean:
        on the three states S5b found (k 304, 378, 379; 0.981 / 0.955 / 0.975
        mm on main), no sinus is built under 1 mm untold (the builder's own
        `sinusGaps` against its NO FIT record). Must-fail: a copy with the
        opening clause removed must build at least one of them under 1 mm,
        untold. This is the GEOMETRY's rule against the builder's record; the
        harness's LF25(c) fillet half (the emitted rows' opening) has no
        committed mutant — recorded as a gap in the outcome doc.

   Node only, no browser, about a minute. Not in any workflow.
     node tools/verify-bloom-lobed-fillet.mjs
   =================================================================== */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const R = await import(pathToFileURL(path.join(ROOT, 'bloom-registry.js')).href);
const H = await import(pathToFileURL(path.join(ROOT, 'tools/bloom-harness.mjs')).href);

/* the sampler's state law, restated (seeded LCG over the ranges) */
const SEED = 20261008;
function stateOf(G, k) {
  const SPACE = [
    ['lobedLobes', G.LOBED_PER_SIDE_RANGE, 1], ['lobedFrom', G.LOBED_FROM_RANGE, 0.01], ['lobedTo', G.LOBED_TO_RANGE, 0.01],
    ['lobedSinus', G.LOBED_SINUS_RANGE, 0.01], ['lobedShape', G.LOBED_SHAPE_RANGE, 0.05], ['lobedAngle', G.LOBED_ANGLE_RANGE, 1],
    ['lobedEase', G.LOBED_EASE_RANGE, 0.01], ['lobedWidth', G.LEAF_WIDTH_RANGE, 0.5], ['leafLength', [5, 120], 1],
    ['lobedToothDepth', [0, 1], 0.01], ['leafToothCount', G.LEAF_TOOTH_RANGE, 1], ['leafTipShape', G.LEAF_TIP_SHAPE_RANGE, 0.05],
  ];
  let s = (SEED + 7919 * k) % 2147483648;
  const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let w = 0; w < 4; w++) rnd();
  const st = { stemLength: 200, stemDiameter: 6, leafNodes: 1, leafType: 'LOBED' };
  for (const [id, [lo, hi], step] of SPACE) st[id] = Math.min(hi, Math.max(lo, lo + Math.round(((hi - lo) * rnd()) / step) * step));
  st.lobedRound = 0.12;
  return { ...R.DEFAULTS, ...st };
}
const SUB_VISIBLE_K = [36, 113, 138, 160, 322, 333, 338, 358, 493];
const OPENING_K = [304, 378, 379];

async function geometry(mutate) {
  if (!mutate) return import(pathToFileURL(path.join(ROOT, 'bloom-geometry.js')).href);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lobed-fillet-'));
  for (const f of fs.readdirSync(ROOT).filter((f) => f.endsWith('.js'))) fs.copyFileSync(path.join(ROOT, f), path.join(dir, f));
  fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
  const p = path.join(dir, 'bloom-geometry.js'), src = fs.readFileSync(p, 'utf8');
  if (src.split(mutate.from).length !== 2) throw new Error(`mutant ${mutate.id}: anchor does not match exactly once — disarmed`);
  fs.writeFileSync(p, src.replace(mutate.from, mutate.to));
  return import(pathToFileURL(p).href);
}
const leafOf = (G, st) => (G.buildBloomInto(new G.MeshBuilder({ exportMode: true }), st).leavesBuilt || [])[0];

function legA(G) {
  let sub = 0, fired = 0;
  for (const k of SUB_VISIBLE_K) {
    const st = stateOf(G, k), L = leafOf(G, st);
    sub += L.lobed.roundBottoms.sinuses.filter((x) => x.filletSubVisible).length;
    fired += H.lobedFilletClauses(st, [L.lobed], L.lobed.rowU, L.lobed.lengthMm).filter((x) => x.startsWith('LF36')).length;
  }
  return { sub, fired };
}
function legB(G) {
  let untold = 0, worst = Infinity;
  for (const k of OPENING_K) {
    const L = leafOf(G, stateOf(G, k)), g = L.lobed.sinusGaps, rb = L.lobed.roundBottoms;
    const told = rb.sinuses.some((x) => x.noFit);
    for (const x of g.sinuses || []) if (x.gapMm !== null && x.gapMm < 1 - 1e-9) { worst = Math.min(worst, x.gapMm); if (!told) untold++; }
  }
  return { untold, worst };
}

const fails = [];
const say = (ok, m) => { if (!ok) fails.push(m); console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${m}`); };
const C = await geometry(null);
const a0 = legA(C), b0 = legB(C);
say(a0.sub > 0 && a0.fired === 0, `A clean: ${a0.sub} sub-visible sinus(es) over ${SUB_VISIBLE_K.length} states told ALREADY ROUND, LF36 silent (${a0.fired})`);
say(b0.untold === 0, `B clean: no sinus of k ${OPENING_K.join('/')} built under 1 mm untold (${b0.untold})`);
const MA = await geometry({ id: 'a-sub-visible-fillet-is-told-live', from: 'rec.filletSubVisible = RfitF !== null && touches(largestF) && entersMm(RfitF) <= LOBED_FILLET_VISIBLE_MM;', to: 'rec.filletSubVisible = false;' });
const a1 = legA(MA);
say(a1.fired >= SUB_VISIBLE_K.length, `A must-fail (a-sub-visible-fillet-is-told-live): LF36 fires ${a1.fired} time(s) over the ${SUB_VISIBLE_K.length} states`);
const MB = await geometry({ id: 'the-fillet-may-close-the-opening', from: '        if (oF !== null && oF < D) { openingRefused++; return null; }', to: '' });
const b1 = legB(MB);
say(b1.untold >= 1, `B must-fail (the-fillet-may-close-the-opening): ${b1.untold} sinus(es) built under 1 mm untold, worst ${Number.isFinite(b1.worst) ? b1.worst.toFixed(3) : '—'} mm`);
console.log(fails.length ? `\nLOBED FILLET: FAIL — ${fails.length}` : '\nLOBED FILLET: PASS — both rules hold, and each must-fail fires');
process.exit(fails.length ? 1 : 0);
