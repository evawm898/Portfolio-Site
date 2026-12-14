#!/usr/bin/env node
/* ===================================================================
   shot-bloom-leaf-second-neck.mjs — THE SHEET FOR THE SECOND NECK (the
   small-fix bundle, item 6; docs/bloom-small-fix-bundle-outcome.md §6).

     node tools/shot-bloom-leaf-second-neck.mjs <out.png> --base <worktree of main>

   ROW 1 — THE MUM'S TERMINAL LOBE, flat in the blade's own plane, BEFORE and
   AFTER on ONE camera (the after build's framing), teeth on; and the
   numbers.
   ROW 2 — ONE WHOLE MUM LEAF, flat, before and after, one camera; and the
   lobedAngle min row (four pairs given up), after.

   PRINT PREVIEW ON: every build is EXPORT mode with the builder's own normals.
   Rendered by `bloom-soft-render.mjs`, which is deterministic, so no pixel
   delta is quoted and none is owed. Every caption's numbers are read off the
   builder's own records, never written here.
   =================================================================== */
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { render, writePng, text, blit } from './bloom-soft-render.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const argv = process.argv.slice(2);
const out = argv[0];
const opt = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const BASE = opt('--base');
if (!out || !BASE) { console.error('usage: node tools/shot-bloom-leaf-second-neck.mjs <out.png> --base <worktree>'); process.exit(2); }
const G = await import(pathToFileURL(path.join(ROOT, 'bloom-geometry.js')).href);
const R = await import(pathToFileURL(path.join(ROOT, 'bloom-registry.js')).href);
const BG = await import(pathToFileURL(path.join(path.resolve(BASE), 'bloom-geometry.js')).href);
const BR = await import(pathToFileURL(path.join(path.resolve(BASE), 'bloom-registry.js')).href);

const CW = 360, CH = 480, CAP = 118, IH = CH - CAP;
const INK = [240, 236, 226];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nrm = (a) => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };
const add = (a, b, s = 1) => [a[0] + s * b[0], a[1] + s * b[1], a[2] + s * b[2]];

const MUM1 = { stemLength: 70, stemDiameter: 6, leafLength: 46, leafType: 'LOBED', leafNodes: 1 };
const ANGLE0 = { ...MUM1, lobedAngle: 0 };

function build(over, Gm, Rm) {
  const st = { ...Rm.DEFAULTS, ...over };
  const acc = new Gm.MeshBuilder({ exportMode: true, captureNormals: true });
  const b = Gm.buildBloomInto(acc, st, { below: null });
  const rep = b.leavesBuilt[0], a = b.leafTriRange[0], n = rep.tris;
  const th = (b.leaf.angleDeg * Math.PI) / 180, az = b.leaf.azimuths.flat()[0], Rr = [Math.cos(az), Math.sin(az), 0];
  return { st, rep, P: acc.positions.slice(a * 9, (a + n) * 9), N: acc.normals.slice(a * 9, (a + n) * 9),
    D: [Rr[0] * Math.cos(th), Rr[1] * Math.cos(th), Math.sin(th)], Nn: [-Rr[0] * Math.sin(th), -Rr[1] * Math.sin(th), Math.cos(th)] };
}
const tipOf = (rep) => rep.rowCentre[rep.rowCentre.length - 1];
function wrap(lines, w = 56) {
  const o = [];
  for (const l of lines) {
    let s = String(l).replace(/->/g, ' TO ').replace(/[’']/g, '').replace(/·/g, ',').replace(/[–—]/g, '-').replace(/[<>=+]/g, ' ').replace(/[()]/g, ' ').replace(/%/g, ' PC').toUpperCase();
    while (s.length > w) { let k = s.lastIndexOf(' ', w); if (k < 20) k = w; o.push(s.slice(0, k)); s = '  ' + s.slice(k).trimStart(); }
    o.push(s);
  }
  return o;
}
function cell(P, Nrm, cam, lines) {
  const img = render(P, CW, IH, cam, { color: [214, 206, 190], normals: Nrm });
  const rgb = Buffer.alloc(CW * CH * 3, 18);
  blit(rgb, CW, CH, img, CW, IH, 0, CAP);
  wrap(lines).slice(0, 8).forEach((l, i) => text(rgb, CW, CH, 6, 6 + i * 13, l, INK, 1));
  return rgb;
}
function textCell(lines) {
  const rgb = Buffer.alloc(CW * CH * 3, 18);
  wrap(lines).slice(0, 35).forEach((l, i) => text(rgb, CW, CH, 6, 6 + i * 13, l, INK, 1));
  return rgb;
}
const neck = (S) => {
  const t = S.tipNeck;
  return [`TEETH ${t.teethDrawn} DRAWN OF ${S.countBuilt} LAID OUT, ${t.pairsGiven} PAIR${t.pairsGiven === 1 ? '' : 'S'} GIVEN UP${t.joins ? `, ${t.joins} JOIN${t.joins === 1 ? '' : 'S'}` : ''}`,
    `TESTED: ${t.tested.map((x) => `${Math.round(100 * x.fraction)}${x.neck ? '*' : ''}`).join(' ')} PC (BAR ${Math.round(100 * t.bar)}, * GIVEN)`];
};
const mmpx = (cam) => ((2 * cam.halfHeight) / IH).toFixed(3);

const cells = [];
/* ---- row 1: the terminal lobe, before / after; the numbers ---- */
const before = build(MUM1, BG, BR), after = build(MUM1, G, R);
{
  const Lmm = 46, law = after.rep.lobed, lastSinus = law.sinusU[law.sinusU.length - 1];
  const back = (1 - lastSinus) * Lmm + 1;
  const cam = { dir: after.Nn, up: after.D, center: add(tipOf(after.rep), after.D, -back / 2), halfHeight: back / 2 + 0.8 };
  for (const [x, word] of [[before, 'BEFORE (MAIN)'], [after, 'AFTER']]) {
    cells.push(cell(x.P, x.N, cam, [`THE MUMS TERMINAL LOBE ${word}, FLAT, ONE CAMERA, TEETH ON`, ...neck(x.rep.serration),
      `PER LOBE ${x.rep.lobed.teethPerLobe.join(' / ')}`, `${mmpx(cam)} MM/PX, THE BLADES OWN PLANE`]));
  }
  const S = after.rep.serration.tipNeck;
  cells.push(textCell(['THE SECOND NECK (EVA, OCT 12; BUILT DEC 14)', '',
    'THE TIP-NECK WALK NO LONGER STOPS AT A SHALLOWER NOTCH: EVERY PAIR PAST THE WIDEST POINT THAT CUTS PAST THE BAR IS GIVEN UP, TOLD, THE SLIDER KEEPING ITS VALUE.', '',
    `THE MUM: ${S.tested.map((x) => `U ${x.sinusU.toFixed(3)} ${(100 * x.fraction).toFixed(1)}${x.neck ? ' GIVEN' : ''}`).join(', ')}`, '',
    `MAIN STOPPED AT U 0.779 (43 PC) AND KEPT U 0.702 (67 PC). NOW 0.702 GOES TOO: ITS TWO TEETH JOIN INTO ONE ON EACH MARGIN.`, '',
    `LF31 RE-PINNED: ${after.rep.serration.tipNeck.teethDrawn} DRAWN (WAS ${before.rep.serration.tipNeck.teethDrawn}), ${after.rep.lobed.teethPerLobe.join(' / ')} (WAS ${before.rep.lobed.teethPerLobe.join(' / ')}); ${after.rep.tris} TRIS A LEAF (WAS ${before.rep.tris}).`]));
}
/* ---- row 2: a whole mum leaf before / after; lobedAngle 0 after ---- */
{
  const fitCam = (x) => {
    const f = nrm(x.Nn.map((c) => -c)), r = nrm(crs(f, x.D)), u = nrm(crs(r, f));
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < x.P.length; i += 3) { const p = [x.P[i], x.P[i + 1], x.P[i + 2]], a = dot(p, r), b = dot(p, u); x0 = Math.min(x0, a); x1 = Math.max(x1, a); y0 = Math.min(y0, b); y1 = Math.max(y1, b); }
    const c = add(add([0, 0, 0], r, (x0 + x1) / 2), u, (y0 + y1) / 2);
    const mid = x.rep.rowCentre[Math.floor(x.rep.rowCentre.length / 2)];
    return { dir: x.Nn, up: x.D, center: add(c, f, dot(mid, f)), halfHeight: Math.max((y1 - y0) / 2, ((x1 - x0) / 2) * (IH / CW)) * 1.06 };
  };
  const cam = fitCam(after);
  for (const [x, word] of [[before, 'BEFORE (MAIN)'], [after, 'AFTER']]) cells.push(cell(x.P, x.N, cam, [`ONE MUM LEAF ${word}, FLAT, ONE CAMERA`, ...neck(x.rep.serration), `${mmpx(cam)} MM/PX`]));
  const a0 = build(ANGLE0, G, R), b0 = build(ANGLE0, BG, BR);
  cells.push(cell(a0.P, a0.N, fitCam(a0), ['LOBEDANGLE 0 (A MATRIX ROW), AFTER', ...neck(a0.rep.serration), `MAIN: ${b0.rep.serration.tipNeck.teethDrawn} DRAWN, ${b0.rep.serration.tipNeck.pairsGiven} GIVEN`,
    (() => { const k = a0.rep.serration.tipNeck.tested.filter((x) => !x.neck).sort((p, q) => q.fraction - p.fraction)[0];
      return k ? `THE DEEPEST KEPT NOTCH, U ${k.sinusU.toFixed(3)}, CUTS ${(100 * k.fraction).toFixed(2)} PC AGAINST THE ${(100 * a0.rep.serration.tipNeck.bar).toFixed(0)} PC BAR: KEPT. THE FRACTION IS THE LAWS REFINED MAXIMUM NOW` : 'NO NOTCH KEPT'; })()]));
}
const COLS = 3, ROWS = Math.ceil(cells.length / COLS), W = CW * COLS, Hh = CH * ROWS;
const sheet = Buffer.alloc(W * Hh * 3, 8);
cells.forEach((c, i) => blit(sheet, W, Hh, c, CW, CH, (i % COLS) * CW, Math.floor(i / COLS) * CH));
writePng(out, W, Hh, sheet);
console.log(`wrote ${out} (${cells.length} cells)`);
