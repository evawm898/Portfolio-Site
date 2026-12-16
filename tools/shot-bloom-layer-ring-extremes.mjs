#!/usr/bin/env node
/* ===================================================================
   THE LAYER RING EXTREMES SHEET (the small-fix bundle, item 7 — render only;
   Eva rules the range from it). `layerRing`'s range 0.10–2.00 is PROPOSED
   (LAYER_RING_RANGE, §16 of docs/bloom-photo-to-bloom-discovery.md). This
   sheet changes no range: it builds the default bloom and the photo lotus v12
   with ONE layer at 0.10, 0.25, its derived ring (no entry), 1.50 and 2.00,
   from the top and from the side, every cell on its row's ONE camera (the
   union of the row's five builds), and labels each with the asked value, the
   ring the builder built (its own record, `fr.rings[i]`), the hub's growth
   (`hub.growth`) and a refusal or clamp if the builder reported one.

   EXPORT mesh (print preview). The soft renderer is deterministic; no pixel
   delta is quoted.

   RUN:  node tools/shot-bloom-layer-ring-extremes.mjs <png> [--numbers <json>]
   =================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as R from './bloom-soft-render.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const OUT = argv[0];
const ni = argv.indexOf('--numbers');
if (!OUT) { console.error('usage: node tools/shot-bloom-layer-ring-extremes.mjs <png> [--numbers <json>]'); process.exit(2); }
const G = await import(pathToFileURL(path.join(ROOT, 'bloom-geometry.js')).href);
const F = await import(pathToFileURL(path.join(ROOT, 'bloom-file.js')).href);

const EMPTY = { layers: [], petals: [], tiers: [], strands: [] };
const LOTUS = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/photo-to-bloom/eva-set/lotus/lotus-v12.subset.bloom-design.json'), 'utf8'));
const DEFAULT = { format: 'bloom-design', version: 1, controls: { scopeLayers: 'ON' }, overrides: EMPTY };
/* which layer moves: the default bloom has one; on the lotus it is layer 1 —
   no ring of its own in the photo design, its ring derived from its own width */
const SUBJECTS = [
  { name: 'THE DEFAULT BLOOM (PER-LAYER VALUES ON)', subset: DEFAULT, layer: 0 },
  { name: 'LOTUS V12 (THE PHOTO DESIGN)', subset: LOTUS, layer: 1 },
];
const ASKS = [0.10, 0.25, null, 1.50, 2.00];
const VIEWS = { top: { dir: [0.001, 0.002, 1], up: [0, 1, 0] }, side: { dir: [0, -1, 0.05], up: [0, 0, 1] } };

function build(subset, layer, ring) {
  const r = F.readNewDesign(subset);
  if (!r.ok) throw new Error(r.error);
  const scopes = F.scopesForBuild(r.doc.overrides) || F.scopesForBuild({ layers: [{ layer, offsets: {} }] });
  let e = scopes.layers.find((q) => q.layer === layer);
  if (ring !== null) {
    if (!e) { e = { layer, offsets: {} }; scopes.layers.push(e); }
    e.values = { ...(e.values || {}), layerRing: ring };
  } else if (e && e.values) { const { layerRing, ...rest } = e.values; e.values = rest; }
  const acc = new G.MeshBuilder({ exportMode: true });
  try {
    const b = G.buildBloomInto(acc, r.doc.controls, { below: null, scopes });
    return { P: acc.positions, b, tris: acc.triangleCount };
  } catch (err) { return { P: new Float32Array(0), b: null, error: String(err.message || err) }; }
}
function facts(B, layer) {
  if (!B.b) return { error: B.error };
  const fr = B.b.foot, ring = fr.rings[layer], hub = fr.hub;
  const own = ring && ring.ownRing;
  return {
    asked: own ? own.asked : null, builtFactor: ring ? ring.ringFactor : null, derivedFactor: ring ? ring.derivedRingFactor : null,
    ringMm: ring ? ring.radius : null, R0: hub.ringR0, hubMm: hub.radius,
    growth: hub.growth ? { layer: hub.growth.layer, byMm: hub.growth.byMm, toMm: hub.growth.toMm, by: hub.growth.by } : null,
    clamped: !!(own && own.clamped && !own.floored), pushedSelf: !!(own && own.pushed), gappedSelf: own && own.gapped ? own.gapped : null, tris: B.tris,
    /* Dec 14 rulings, as built: the derived floor and the push */
    floored: !!(own && own.floored), floorFactor: ring ? ring.ringFloorFactor ?? null : null, floorMm: G.LAYER_RING_FLOOR_MM ?? null,
    pushedLayers: fr.rings.map((q, i) => (q.pushed ? { layer: i + 1, own: !!q.ownRing, from: q.pushed.from * hub.ringR0, to: q.radius } : null)).filter(Boolean),
    gap: hub.growth && hub.growth.gapped ? { grower: hub.growth.layer + 1, nearest: hub.growth.gapped.nearestLayer + 1, mm: fr.rings[hub.growth.layer].radius - fr.rings[hub.growth.gapped.nearestLayer].radius, floorMm: hub.growth.gapped.gapMm, by: hub.growth.gapped.by, from: hub.growth.gapped.stepFromLayer } : null,
    underFootFloor: !!(ring && ring.underFootFloor), crossesAxis: !!(ring && ring.crossesAxis),
    rings: fr.rings.map((q) => +q.radius.toFixed(2)),
  };
}

const C = 220, PAD = 6, CAP = 130;
const COLS = ASKS.length, W = COLS * (C + PAD) + PAD;
const ROWH = 20 + 2 * (C + PAD) + CAP;
const H = 34 + SUBJECTS.length * ROWH;
const rgb = Buffer.alloc(W * H * 3, 18);
const BUILT_LAWS = typeof G.LAYER_RING_FLOOR_MM === 'number';
R.text(rgb, W, H, PAD, 8, BUILT_LAWS ? 'LAYER RINGS AS BUILT (DEC 16) - FLOOR, PUSH, GAP = LAYERS OWN SPACING, EXPORT' : 'LAYER RING EXTREMES - THE PROPOSED 0.10 TO 2.00 RANGE, ONE LAYER MOVED, EXPORT MESH', [235, 235, 230], 2);
const numbers = {};
for (let si = 0; si < SUBJECTS.length; si++) {
  const S = SUBJECTS[si];
  const builds = ASKS.map((a) => build(S.subset, S.layer, a));
  let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (const B of builds) for (let i = 0; i < B.P.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], B.P[i + k]); mx[k] = Math.max(mx[k], B.P[i + k]); }
  const center = [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2];
  const half = 0.55 * Math.max(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]);
  const y0 = 34 + si * ROWH;
  R.text(rgb, W, H, PAD, y0, `${S.name}: LAYER ${S.layer + 1} MOVED, ONE CAMERA PER ROW, ${(2 * half / C).toFixed(3)} MM/PX`, [200, 220, 215], 1);
  numbers[S.name] = [];
  builds.forEach((B, ci) => {
    const f = facts(B, S.layer);
    numbers[S.name].push({ ask: ASKS[ci], ...f });
    const x0 = PAD + ci * (C + PAD);
    for (let vi = 0; vi < 2; vi++) {
      const view = ['top', 'side'][vi];
      if (B.P.length) R.blit(rgb, W, H, R.render(B.P, C, C, { ...VIEWS[view], center, halfHeight: half }), C, C, x0, y0 + 16 + vi * (C + PAD));
    }
    const yc = y0 + 16 + 2 * (C + PAD) + 2;
    const lines = f.error ? [`ASKED ${ASKS[ci]}`, 'REFUSED BY THE BUILDER:', ...f.error.toUpperCase().match(/.{1,34}/g).slice(0, 3)]
      : [ASKS[ci] === null ? `NO ENTRY: DERIVED ${f.derivedFactor.toFixed(3)}` : `ASKED ${ASKS[ci].toFixed(2)}${f.floored ? ` FLOORED AT ${f.floorFactor.toFixed(3)}` : f.clamped ? ' CLAMPED' : ''}${f.gappedSelf ? ' MOVED OUT BY THE GAP' : ''}`,
        `BUILT ${f.builtFactor.toFixed(3)} X ${f.R0.toFixed(2)} MM`,
        `RING ${f.ringMm.toFixed(2)} MM, HUB ${f.hubMm.toFixed(2)} MM`,
        f.growth ? `HUB GROWN ${f.growth.byMm.toFixed(2)} MM BY L${f.growth.layer + 1}` : 'HUB NOT GROWN',
        [f.crossesAxis ? 'CROSSES THE AXIS' : '', f.underFootFloor ? 'UNDER A FOOT' : ''].filter(Boolean).join(', ') || 'NO RING FLAG',
        ...(BUILT_LAWS ? [f.floored ? `FLOOR ${f.floorMm.toFixed(2)} MM APPLIED` : `FLOOR ${f.floorFactor.toFixed(3)} (${f.floorMm.toFixed(2)} MM) NOT BINDING`,
          ...(f.pushedLayers.length ? [`PUSHED ${f.pushedLayers.filter((q) => !q.own).map((q) => `L${q.layer} ${q.from.toFixed(1)}-${q.to.toFixed(1)}`).join(' ')}`, f.pushedLayers.some((q) => q.own) ? `OWN RING ${f.pushedLayers.filter((q) => q.own).map((q) => `L${q.layer} ${q.from.toFixed(1)}-${q.to.toFixed(1)}`).join(' ')}` : ''] : ['NO LAYER PUSHED']),
          f.gap ? `GAP L${f.gap.grower}-L${f.gap.nearest} ${f.gap.mm.toFixed(2)} MM = ${f.gap.by === 'floor' ? '1 RING FLOOR' : f.gap.from >= 0 ? `STEP L${f.gap.nearest}-L${f.gap.from + 1}` : 'DERIVED STEP'}` : ''].filter((l) => l && l !== 'PUSHED ') : []),
        `${f.tris.toLocaleString('en-US').replace(/,/g, ' ')} TRIS`];
    lines.forEach((l, i) => R.text(rgb, W, H, x0 + 2, yc + i * 12, l, [235, 220, 120], 1));
  });
  console.log(S.name);
  for (const n of numbers[S.name]) console.log(`  ask ${n.ask === null ? 'derived' : n.ask.toFixed(2)}: ${n.error ? `ERROR ${n.error}` : `built ${n.builtFactor.toFixed(3)} (derived ${n.derivedFactor.toFixed(3)}), ring ${n.ringMm.toFixed(2)} mm, hub ${n.hubMm.toFixed(2)} mm${n.growth ? ` grown ${n.growth.byMm.toFixed(2)} by L${n.growth.layer + 1}` : ''}${n.crossesAxis ? ', feet cross the axis' : ''}${n.underFootFloor ? ', ring under a foot' : ''}${n.gap ? `, gap L${n.gap.grower}-L${n.gap.nearest} ${n.gap.mm.toFixed(3)} mm` : ''}, rings [${n.rings.join(', ')}], ${n.tris} tris`}`);
}
R.writePng(OUT, W, H, rgb);
if (ni >= 0) fs.writeFileSync(argv[ni + 1], JSON.stringify(numbers, null, 2));
console.log(`wrote ${OUT}`);
