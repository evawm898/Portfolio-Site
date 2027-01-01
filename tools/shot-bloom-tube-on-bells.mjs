#!/usr/bin/env node
/* THE SHEETS FOR THE TUBE ON BELLS AND FOR THE FOOT AND THE HUB.

     node tools/shot-bloom-tube-on-bells.mjs <out.png>            docs/bloom-tube-on-bells.md
     node tools/shot-bloom-tube-on-bells.mjs <out.png> --foot     docs/bloom-foot-and-hub-proposal.md

   EXPORT mode, this tree's own geometry, `bloom-soft-render.mjs` (deterministic).
   THE FIRST ROW OF THE LILY SHEET IS THE DESIGN AS IT WAS (the matrix row `NOD:
   LILY OF THE VALLEY`, which the tube does not touch), the second the starter
   design as it is, on the same cameras. THE FOOT SHEET asks nothing of the
   builder that the two shipped controls do not: a foot width and a hub size are
   solved into `footDelicacy` and `spread` (see `apart`), past the slider's 1.00
   where the foot is wider than it allows. */
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { render, writePng, text, blit } from './bloom-soft-render.mjs';
import { flushAndExit } from './bloom-exit.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2], FOOT = process.argv.includes('--foot');
if (!out) { console.error('usage: node tools/shot-bloom-tube-on-bells.mjs <out.png> [--foot]'); await flushAndExit(2); }
const load = (f) => import(pathToFileURL(path.join(ROOT, f)).href);
const G = await load('bloom-geometry.js'), { DEFAULTS, CONTROLS } = await load('bloom-registry.js'), { buildMatrix } = await load('tools/bloom-harness.mjs');
const { census } = await load('tools/bloom-self-intersection.mjs');
const kind = new Map(CONTROLS.map((c) => [c.id, c.kind]));
const row = (label) => ({ ...DEFAULTS, ...Object.fromEntries(buildMatrix().find((r) => r.label === label).set.map(({ id, value }) => [id, kind.get(id) === 'slider' ? Number(value) : value])) });
const side = [-0.15, -1, 0.03], under = [-0.35, -1, -0.75];

/* a hub of `hubMm` across whose feet each fill `fill` of the space they have:
   the ring is radius r = spread x sqrt(n w t / pi), a foot w = 0.4 x Petal width x delicacy */
const apart = (s, hubMm, fill) => {
  const n = s.petalCount, r = hubMm / 2, w = (fill * 2 * Math.PI * r) / n;
  return { ...s, footDelicacy: w / (0.4 * s.petalWidth), spread: r / Math.sqrt((n * w * s.sheetThickness) / Math.PI) };
};
let rows, W = 440, H = 560;
if (FOOT) {
  H = 400;
  const F = { ...DEFAULTS, stemLength: 40 }, at = (name, s) => [name, s, under, { half: 22 }];
  rows = [[1, 0.75, 0.5, 0.25].map((d) => at(`NOW: DELICACY ${d.toFixed(2)}`, { ...F, footDelicacy: d })),
    [0.25, 0.5, 0.75, 0.99].map((f) => at(`FOOT WIDTH ${Math.round(f * 100)}%`, apart(F, 17.7, f))),
    [10, 13, 17.7, 24].map((h) => at(`HUB SIZE ${h} MM`, apart(F, h, 0.8)))];
} else {
  const views = (tag, s, bell) => [[`${tag}`, s, side], ['FROM THREE QUARTERS', s, [-0.75, -0.65, 0.05]], ['FROM BELOW', s, [-0.3, -1, -0.8]], ['CLOSER', s, [-0.2, -1, -0.12], { bell }]];
  rows = [views('BEFORE: SEPARATE PETALS', row('NOD: LILY OF THE VALLEY'), 2), views('AFTER: FUSED BELLS', row('BELLS: LILY OF THE VALLEY, fused (fusion height 0.55, spread 1.00, head rise 0.60)'), 3)];
}
const CAP = 54, COLS = 4, WW = COLS * W, HH = rows.length * (H + CAP), sheet = Buffer.alloc(WW * HH * 3, 18), memo = new Map();
const buildOf = (s) => { const k = JSON.stringify(s); if (!memo.has(k)) { const acc = new G.MeshBuilder({ exportMode: true }), b = G.buildBloomInto(acc, s, { below: null }); memo.set(k, { acc, b, folds: census(Float32Array.from(acc.positions)).within }); } return memo.get(k); };
rows.forEach((cells, j) => cells.forEach(([name, s, dir, o = {}], i) => {
  const { acc, b, folds } = buildOf(s), P = acc.positions, I = b.inflorescence && b.inflorescence.present ? b.inflorescenceBuilt : null;
  let lo = acc.lo, hi = acc.hi;
  if (o.bell !== undefined) { const [x, y] = I.placed[o.bell].block.triRange; lo = [Infinity, Infinity, Infinity]; hi = lo.map((v) => -v); for (let k = x * 9; k < y * 9; k++) { lo[k % 3] = Math.min(lo[k % 3], P[k]); hi[k % 3] = Math.max(hi[k % 3], P[k]); } }
  const c = o.half ? [0, 0, -3] : [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2), across = Math.hypot(hi[0] - lo[0], hi[1] - lo[1]);
  const img = render(P, W, H, { dir, up: [0, 0, 1], center: c, halfHeight: o.half || Math.max((hi[2] - lo[2]) / 2, (across * H) / (2 * W)) * 1.06 }, { colorOf: () => [232, 228, 216], light2: [dir[0] * 0.8, dir[1] * 0.8, -0.6] });
  blit(sheet, WW, HH, img, W, H, i * W, j * (H + CAP) + CAP);
  const say = (t, y, q) => text(sheet, WW, HH, i * W + 10, j * (H + CAP) + y, t, [240, 236, 226], q), r = (b.footRing || G.footRing(s, acc)).rings[0];
  const info = I ? `${acc.triangleCount.toLocaleString('en-US')} TRIS - ${I.count + 1} BELLS` : `HUB ${(2 * r.radius).toFixed(1)} MM - FOOT ${r.width.toFixed(1)} MM - GAP ${((2 * Math.PI * r.radius) / s.petalCount - r.width).toFixed(1)} MM`;
  say(name, 8, 2); say(info, 32, 1); say(`SELF-CROSSINGS ${folds}`, 43, 1);
  console.log(`${name}: ${info}, ${folds} self-crossings`);
}));
writePng(out, WW, HH, sheet);
await flushAndExit(0);
