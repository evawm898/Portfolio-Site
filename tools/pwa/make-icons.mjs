#!/usr/bin/env node
/* make-icons.mjs — one-off icon generator. Commit its OUTPUTS (icons/*, docs/pwa-icons-preview.png), not node_modules.

     NODE_PATH=$(npm root -g) node tools/pwa/make-icons.mjs

   The "EM" monogram is outlined from the site's own Fraunces by tools/pwa/monogram-path.py (committed as
   monogram.json), so every size is the SAME vector drawn by Chromium and nothing depends on a font at render time.
   Ground and ink come from tokens.css: --color-ground #060707, --color-petrol #2fa3a3. No gradients, no shadows, and
   no corner radius baked in (iOS rounds the apple-touch-icon itself; a maskable icon is cropped by the OS).

   Every PNG is flattened to RGB (no alpha channel at all): iOS draws transparency as black, and a flat file cannot
   regress to it. */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const GROUND = '#060707', PETROL = '#2fa3a3';
const mono = JSON.parse(fs.readFileSync(path.join(REPO, 'tools/pwa/monogram.json'), 'utf8'));
const [bx0, by0, bx1, by1] = mono.bounds;
const bw = bx1 - bx0, bh = by1 - by0;

/* The monogram as an <svg> of `size` px: `width` is the share of the tile the ink spans, centred on its ink box. */
export function iconSvg(size, width) {
  const k = (size * width) / bw;
  const tx = size / 2 - ((bx0 + bx1) / 2) * k;
  const ty = size / 2 - ((by0 + by1) / 2) * k;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">` +
    `<rect width="${size}" height="${size}" fill="${GROUND}"/>` +
    `<path transform="translate(${tx.toFixed(3)} ${ty.toFixed(3)}) scale(${k.toFixed(6)})" fill="${PETROL}" d="${mono.d}"/></svg>`;
}

/* name, size, share of the tile the monogram's width takes. Maskable: the OS may crop to a circle of 80% diameter, so
   the ink box's corners must stay inside radius 0.4 — at 0.50 wide (and 1.84:1) they sit at ~0.285. */
const OUT = [
  ['apple-touch-icon.png', 180, 0.58],
  ['icon-192.png', 192, 0.58],
  ['icon-512.png', 512, 0.58],
  ['icon-maskable-512.png', 512, 0.50],
  ['favicon-32.png', 32, 0.72],
];

const outDir = path.join(REPO, 'icons');
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
async function png(svg, size) {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await page.setContent(`<!doctype html><body style="margin:0;background:${GROUND}">${svg}</body>`);
  const buf = await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: size, height: size } });
  await page.close();
  return buf;
}
for (const [name, size, share] of OUT) {
  const file = path.join(outDir, name);
  fs.writeFileSync(file, await png(iconSvg(size, share), size));
  // Flatten to RGB: no alpha channel in the file at all.
  execFileSync('convert', [file, '-background', GROUND, '-alpha', 'remove', '-alpha', 'off', '-define', 'png:color-type=2', file]);
}
fs.writeFileSync(path.join(outDir, 'favicon.svg'), iconSvg(64, 0.72).replace(/ width="64" height="64"/, '') + '\n');

/* The contact sheet: every icon at its ACTUAL pixel size (DPR 1) on a mid-grey so the near-black tile's edge reads.
   The maskable one carries its 80% safe-zone circle; the apple-touch one is also shown with iOS's rounding. */
const font = fs.readFileSync(path.join(REPO, 'assets/fonts/hand/ibm-plex-mono-latin-400-normal.woff2')).toString('base64');
const img = n => 'data:image/png;base64,' + fs.readFileSync(path.join(outDir, n)).toString('base64');
const cell = (label, inner, w) => `<figure style="margin:0;width:${w}px"><div style="position:relative;width:${w}px">${inner}</div><figcaption>${label}</figcaption></figure>`;
const html = `<!doctype html><meta charset=utf-8><style>
@font-face{font-family:Plex;src:url(data:font/woff2;base64,${font})}
body{margin:0;padding:32px;background:#3a4040;color:#e9ecec;font:12px/1.5 Plex,monospace;width:1096px}
h1{font:500 13px Plex,monospace;margin:0 0 24px;color:#a7afaf}
.row{display:flex;gap:32px;align-items:flex-end;flex-wrap:wrap;margin-bottom:28px}
figcaption{margin-top:8px;color:#d0d6d6}img{display:block}
.safe{position:absolute;left:50%;top:50%;width:80%;height:80%;transform:translate(-50%,-50%);border:1px dashed #e9ecec;border-radius:50%}
</style><h1>EM — icons at actual pixel size (tile ground #060707, monogram #2fa3a3). Grey is the sheet, not the icon.</h1>
<div class=row>
${cell('apple-touch-icon.png 180×180 (as the file)', `<img src="${img('apple-touch-icon.png')}" width=180 height=180>`, 180)}
${cell('…as iOS draws it (rounded by the OS)', `<img src="${img('apple-touch-icon.png')}" width=180 height=180 style="border-radius:40px">`, 180)}
${cell('icon-192.png', `<img src="${img('icon-192.png')}" width=192 height=192>`, 192)}
${cell('favicon-32.png 32×32', `<img src="${img('favicon-32.png')}" width=32 height=32>`, 32)}
</div><div class=row>
${cell('icon-512.png 512×512', `<img src="${img('icon-512.png')}" width=512 height=512>`, 512)}
${cell('icon-maskable-512.png + 80% safe zone (dashed)', `<img src="${img('icon-maskable-512.png')}" width=512 height=512><div class=safe></div>`, 512)}
</div>`;
const sheet = await browser.newPage({ viewport: { width: 1160, height: 400 }, deviceScaleFactor: 1 });
await sheet.setContent(html);
await sheet.screenshot({ path: path.join(REPO, 'docs/pwa-icons-preview.png'), fullPage: true });
await browser.close();
console.log('icons written to', path.relative(REPO, outDir));
