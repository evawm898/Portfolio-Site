#!/usr/bin/env node
/* THE SHEET FOR THE NODDING STEM (docs/bloom-nodding-stem.md).

     node tools/shot-bloom-nodding-stem.mjs <out.png> [--cells 1,2,...]

   ROW 1  LILY OF THE VALLEY (the matrix row's own set), from three sides, and a
          close view of two bells on their stalks.
   ROW 2  what each control does, one at a time, on one plain raceme: straight,
          the arch, the hang, and one side with both.
   ROW 3  other plants the same six controls make: a snowdrop, a bleeding heart,
          an arched umbel, and a stem with nodes and leaves.
   EXPORT mode, this tree's own geometry, `bloom-soft-render.mjs` (deterministic,
   so no pixel delta is quoted and none is owed). Colours are the sheet's: the
   print is one material. */
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { render, writePng, text, blit } from './bloom-soft-render.mjs';
import { flushAndExit } from './bloom-exit.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2];
if (!out) { console.error('usage: node tools/shot-bloom-nodding-stem.mjs <out.png>'); await flushAndExit(2); }
const load = (f) => import(pathToFileURL(path.join(ROOT, f)).href);
const G = await load('bloom-geometry.js'), { DEFAULTS, CONTROLS } = await load('bloom-registry.js'), { buildMatrix } = await load('tools/bloom-harness.mjs');
const kind = new Map(CONTROLS.map((c) => [c.id, c.kind]));
const LILY = Object.fromEntries(buildMatrix().find((r) => r.label === 'NOD: LILY OF THE VALLEY').set.map(({ id, value }) => [id, kind.get(id) === 'slider' ? Number(value) : value]));

const PLAIN = { stemLength: 120, stemDiameter: 4, inflorescence: 'RACEME', floretNodes: 5, floretScale: 0.6, pedicelLength: 18, petalCount: 5, floretPetals: 5, petalLength: 34, petalTilt: 60, petalCup: 0.4 };
const SNOWDROP = { petalCount: 3, petalLength: 34, petalWidth: 15, petalTilt: 72, petalCup: 0.7, petalTipShape: 1.7, stemLength: 120, stemDiameter: 3, stemArch: 175, stemArchStart: 0.55, stemArchBias: 0.35 };
const BLEEDING = { ...LILY, petalCount: 4, floretPetals: 4, petalWidth: 13, petalCup: 0.7, pedicelLength: 12, pedicelAngle: 10, stemArch: 85, stemArchStart: 0.1, floretRunEnd: 0.86 };
const UMBEL = { stemLength: 100, stemDiameter: 4, inflorescence: 'UMBEL', umbelFlorets: 6, floretScale: 0.6, pedicelLength: 30, pedicelAngle: 40, petalTilt: 40, stemArch: 100, stemArchStart: 0.3 };
const LEAFY = { petalCount: 8, petalLength: 40, petalTilt: 35, stemLength: 120, stemDiameter: 5, stemArch: 80, stemArchStart: 0.25, stemNodeSwelling: 0.6, stemNodeKink: 0.4, leafNodes: 4, leafLength: 45, leafNodeEnd: 0.8 };
const CELLS = [
  ['LILY OF THE VALLEY', LILY, [-0.15, -1, 0.03]], ['THE SAME, FROM THREE QUARTERS', LILY, [-0.75, -0.65, 0.05]], ['THE SAME, FROM THE FRONT', LILY, [1, -0.12, 0.05]], ['TWO BELLS, CLOSER', LILY, [-0.2, -1, -0.12], 2],
  ['A PLAIN RACEME - AS TODAY', PLAIN, [-0.15, -1, 0.03]], ['ARCH 100', { ...PLAIN, stemArch: 100 }, [-0.15, -1, 0.03]], ['HANG 1', { ...PLAIN, floretHang: 1 }, [-0.15, -1, 0.03]], ['ARCH + HANG + ONE SIDE', { ...PLAIN, stemArch: 100, floretHang: 1, floretSide: 'ONE_SIDE' }, [-0.15, -1, 0.03]],
  ['SNOWDROP', SNOWDROP, [-0.15, -1, 0.03]], ['BLEEDING HEART', BLEEDING, [-0.15, -1, 0.03]], ['AN ARCHED UMBEL', UMBEL, [-0.15, -1, 0.03]], ['NODES AND LEAVES', LEAFY, [-0.3, -1, 0.05]],
];
const pick = process.argv.includes('--cells') ? process.argv[process.argv.indexOf('--cells') + 1].split(',').map((x) => Number(x) - 1) : CELLS.map((_, i) => i);
const W = 460, H = 560, CAP = 46, COLS = Math.min(4, pick.length), ROWS = Math.ceil(pick.length / COLS), BG = 18;
const PETAL = [238, 233, 222], GREEN = [142, 172, 122], LEAF = [122, 158, 108];
const memo = new Map();
const buildOf = (set) => { const k = JSON.stringify(set); if (!memo.has(k)) { const acc = new G.MeshBuilder({ exportMode: true }); memo.set(k, { acc, b: G.buildBloomInto(acc, { ...DEFAULTS, ...set }, { below: null }) }); } return memo.get(k); };
function colours(b) {
  const I = b.inflorescenceBuilt, spans = [[b.hubTriEnd, b.stemTriEnd, GREEN], ...(b.leavesBuilt || []).map((l) => [...l.block.triRange, LEAF])];
  if (I && I.knot) spans.push([...I.knot.triRange, GREEN]);
  for (const q of (I && I.placed) || []) if (q.rod) spans.push([...q.rod.triRange, GREEN]);
  return (t) => { for (const [x, y, c] of spans) if (t >= x && t < y) return c; return PETAL; };
}
const sheet = Buffer.alloc(COLS * W * ROWS * (H + CAP) * 3, BG);
pick.forEach((ci, i) => {
  const [label, set, dir, bell] = CELLS[ci], { acc, b } = buildOf(set), P = acc.positions;
  let lo = acc.lo, hi = acc.hi;
  if (bell) { const [x, y] = b.inflorescenceBuilt.placed[bell].block.triRange; lo = [Infinity, Infinity, Infinity]; hi = lo.map((v) => -v); for (let k = x * 9; k < y * 9; k++) { lo[k % 3] = Math.min(lo[k % 3], P[k]); hi[k % 3] = Math.max(hi[k % 3], P[k]); } hi[2] += 14; }
  const c = [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2), across = Math.hypot(hi[0] - lo[0], hi[1] - lo[1]);
  const img = render(P, W, H, { dir, up: [0, 0, 1], center: c, halfHeight: Math.max((hi[2] - lo[2]) / 2, (across * H) / (2 * W)) * 1.08 }, { colorOf: colours(b), light2: [dir[0] * 0.8, dir[1] * 0.8, -0.6] });
  const x0 = (i % COLS) * W, y0 = Math.floor(i / COLS) * (H + CAP), I = b.inflorescence, n = I && I.present ? b.inflorescenceBuilt.count : 0;
  blit(sheet, COLS * W, ROWS * (H + CAP), img, W, H, x0, y0 + CAP);
  const at = (s, y) => text(sheet, COLS * W, ROWS * (H + CAP), x0 + 10, y0 + y, s, [240, 236, 226], y < 20 ? 2 : 1);
  at(label, 8);
  at(`${acc.triangleCount.toLocaleString('en-US')} TRIS - ${acc.boundingSize.map((v) => v.toFixed(0)).join(' X ')} MM${n ? ` - ${n + (I.headOff ? 0 : 1)} FLOWERS` : ''}${b.bend && b.bend.stem ? ` - STEM RADIUS ${b.bend.stem.peakRadiusMm.toFixed(0)} MM` : ''}`, 30);
  console.log(`${ci + 1}. ${label}: ${acc.triangleCount.toLocaleString('en-US')} tris`);
});
writePng(out, COLS * W, ROWS * (H + CAP), sheet);
await flushAndExit(0);
