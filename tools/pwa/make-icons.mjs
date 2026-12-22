#!/usr/bin/env node
/* make-icons.mjs — one-off icon generator. Commit its OUTPUTS, never its dependency.

     npm i --no-save --prefix <scratch dir> @resvg/resvg-js@2.6.2
     NODE_PATH=<scratch dir>/node_modules node tools/pwa/make-icons.mjs tab     from /favicon.svg
     NODE_PATH=<scratch dir>/node_modules node tools/pwa/make-icons.mjs home    from tools/icon-tile-master.svg

   TWO SETS, TWO SOURCES (Eva, Dec 21). The tab icons and the home-screen icons are different drawings of the mark, so a
   run names ONE set and writes only that set's files; with no set named it writes nothing.

   tab — /favicon.svg is the browser-tab icon and the source: transparent, edge-to-edge, and it switches colours with
   prefers-color-scheme (an SVG can; an ICO cannot). This tool never writes it.
     /favicon.ico            16, 32, 48 px: that mark in its own dark-scheme colours on a rounded #060707 tile, the mark
                             filling TAB_FILL of the tile (PNG entries inside the ICO, transparent corners)

   home — tools/icon-tile-master.svg is the source: the earlier mark, tight on a rounded #060707 tile (viewBox 117.24
   square, rx 21.10). It is never redrawn, restyled or recoloured here:
     /icon-192.png           the tile as drawn, RGBA (transparent outside the rounded corners)
     /icon-512.png           the tile as drawn, RGBA
     /apple-touch-icon.png   180 px, the tile flattened onto its own #060707 (RGB, no alpha): iOS draws transparency as
                             black and rounds the icon itself, so the corners carry the tile colour
     /icon-maskable-512.png  full-bleed #060707 square (no corner radius), RGB; the tile's mark (everything but the rounded
                             rect) is placed on a larger square canvas so every point of it lies inside the central 80%
                             safe circle (radius 40 of 100), with MASK_MARGIN of room. The scale is measured from the
                             master's own path points (stroke halos included).

   Either run also redraws docs/pwa-icons-preview.png, a sheet of every icon as it is on disk, for looking at before
   committing. Browsers keep a tab icon for a long time: after changing the tab set, raise ICON_V in
   tools/pwa/apply-head.mjs and run it. Then run tools/pwa/build-offline-manifest.mjs (the files are listed there). */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(import.meta.url);
const { Resvg } = require('@resvg/resvg-js');

const SET = process.argv[2];
if (!['tab', 'home'].includes(SET)) { console.error('usage: make-icons.mjs tab | home   (names the one set to write; see the header)'); process.exit(2); }

const GROUND = '#060707';
const TAB_FILL = 0.85;            // the tab mark's longer side, as a share of the tile
const TAB_RX = 0.18;              // the tile's corner radius, as a share of its side (the home tile's own proportion)
const MASK_SAFE_R = 40;           // the maskable safe zone: a circle of 80% diameter about the centre
const MASK_MARGIN = 1.5;          // room left inside it, in the 100-unit tile
const master = fs.readFileSync(path.join(REPO, 'tools', 'icon-tile-master.svg'), 'utf8');
const VB = /^<svg\b[^>]*viewBox="([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+)"[^>]*>/.exec(master);
const TILE = /<rect [^>]*rx="[\d.]+"[^>]*\/>/.exec(master);
if (!VB || !TILE) throw new Error('icon-tile-master.svg: the viewBox or the rounded rect is not where this tool expects it');
const MARK = master.slice(TILE.index + TILE[0].length, master.lastIndexOf('</svg>'));   // everything drawn over the tile

/* ---------- render ---------- */
function render(svg, size, background) {
  const r = new Resvg(svg, { fitTo: { mode: 'width', value: size }, background, shapeRendering: 2 });
  return r.render().asPng();
}
/* PNG with its alpha channel dropped (colour type 2): only for a render made on an opaque background. */
function flattenToRgb(png) {
  const { PNG } = minimalPng();
  return PNG.encodeRgb(PNG.decodeRgba(png));
}

/* ---------- the maskable scale: the farthest point of the mark from the centre of its own bounding box ---------- */
function markExtent() {
  const pts = [];
  for (const m of MARK.matchAll(/<path d="([^"]+)"([^>]*)>/g)) {
    const d = m[1], stroke = /stroke-width="([\d.]+)"/.exec(m[2]); const half = stroke ? Number(stroke[1]) / 2 : 0;
    const arc = /^M([-\d.]+) ([-\d.]+)a([\d.]+) /.exec(d);
    if (arc) { const r = Number(arc[3]); pts.push({ x: Number(arc[1]) + r, y: Number(arc[2]), pad: r + half }); continue; }
    for (const p of d.matchAll(/[ML]([-\d.]+) ([-\d.]+)/g)) pts.push({ x: Number(p[1]), y: Number(p[2]), pad: half });
  }
  const x0 = Math.min(...pts.map(p => p.x - p.pad)), x1 = Math.max(...pts.map(p => p.x + p.pad));
  const y0 = Math.min(...pts.map(p => p.y - p.pad)), y1 = Math.max(...pts.map(p => p.y + p.pad));
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  return { cx, cy, R: Math.max(...pts.map(p => Math.hypot(p.x - cx, p.y - cy) + p.pad)) };
}

/* ---------- ICO (PNG entries) ---------- */
function ico(images) {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(images.length, 4);
  let off = head.length; const bodies = [];
  images.forEach(({ size, png }, i) => {
    const e = 6 + 16 * i;
    head[e] = size >= 256 ? 0 : size; head[e + 1] = size >= 256 ? 0 : size; head[e + 2] = 0; head[e + 3] = 0;
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6); head.writeUInt32LE(png.length, e + 8); head.writeUInt32LE(off, e + 12);
    off += png.length; bodies.push(png);
  });
  return Buffer.concat([head, ...bodies]);
}

/* ---------- a minimal PNG decoder/encoder (8-bit RGBA in, RGB out), node:zlib only ---------- */
function minimalPng() {
  const zlib = require('node:zlib');
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = b => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  return { PNG: {
    decodeRgba(buf) {
      let o = 8, w, h, ct, idat = [];
      while (o < buf.length) { const len = buf.readUInt32BE(o), type = buf.toString('ascii', o + 4, o + 8), data = buf.subarray(o + 8, o + 8 + len);
        if (type === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); ct = data[9]; if (data[8] !== 8 || ct !== 6) throw new Error('expected 8-bit RGBA'); }
        if (type === 'IDAT') idat.push(data); o += 12 + len; }
      const raw = zlib.inflateSync(Buffer.concat(idat)), bpp = 4, stride = w * bpp, out = Buffer.alloc(h * stride);
      for (let y = 0; y < h; y++) { const f = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
        for (let x = 0; x < stride; x++) { const a = x >= bpp ? out[y * stride + x - bpp] : 0, b = y ? out[(y - 1) * stride + x] : 0, c = x >= bpp && y ? out[(y - 1) * stride + x - bpp] : 0;
          let v = line[x]; if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1; else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
          out[y * stride + x] = v & 255; } }
      return { w, h, data: out };
    },
    encodeRgb({ w, h, data }) {
      const raw = Buffer.alloc(h * (w * 3 + 1));
      for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; for (let x = 0; x < w; x++) { const s = (y * w + x) * 4, d = y * (w * 3 + 1) + 1 + x * 3;
        if (data[s + 3] !== 255) throw new Error('flattenToRgb: a pixel is not opaque'); raw[d] = data[s]; raw[d + 1] = data[s + 1]; raw[d + 2] = data[s + 2]; } }
      const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
      return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
    },
  } };
}

/* ---------- the tab tile: /favicon.svg's paths in its dark-scheme colours, centred on the tile ---------- */
function tabTile() {
  const svg = fs.readFileSync(path.join(REPO, 'favicon.svg'), 'utf8');
  const dark = /prefers-color-scheme:dark\)\{([^@]*?\})\}/.exec(svg);
  if (!dark) throw new Error('favicon.svg: no dark-scheme colours');
  const fill = Object.fromEntries([...dark[1].matchAll(/\.(\w+)\{fill:(#[0-9A-Fa-f]{6})\}/g)].map(m => [m[1], m[2]]));
  const paths = [...svg.matchAll(/<path class="(\w+)" d="([^"]+)"\/>/g)].map(m => {
    if (!fill[m[1]]) throw new Error(`favicon.svg: no dark colour for .${m[1]}`);
    return { fill: fill[m[1]], d: m[2] };
  });
  if (!paths.length || paths.length !== (svg.match(/<path\b/g) || []).length) throw new Error('favicon.svg: a path this tool cannot read');
  const pts = paths.flatMap(p => [...p.d.matchAll(/[ML]([-\d.]+) ([-\d.]+)/g)].map(m => [Number(m[1]), Number(m[2])]));
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const side = Math.max(x1 - x0, y1 - y0) / TAB_FILL, x = (x0 + x1 - side) / 2, y = (y0 + y1 - side) / 2, n = v => v.toFixed(3);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n(x)} ${n(y)} ${n(side)} ${n(side)}">`
    + `<rect x="${n(x)}" y="${n(y)}" width="${n(side)}" height="${n(side)}" rx="${n(side * TAB_RX)}" fill="${GROUND}"/>`
    + paths.map(p => `<path fill="${p.fill}" d="${p.d}"/>`).join('') + '</svg>';
}

/* ---------- outputs ---------- */
const write = (rel, buf) => { fs.writeFileSync(path.join(REPO, rel), buf); console.log(`${rel.padEnd(28)} ${buf.length} bytes`); };

if (SET === 'tab') {
  const tile = tabTile();
  write('favicon.ico', ico([16, 32, 48].map(size => ({ size, png: render(tile, size) }))));
} else {
  write('icon-192.png', render(master, 192));
  write('icon-512.png', render(master, 512));
  write('apple-touch-icon.png', flattenToRgb(render(master, 180, GROUND)));

  const { cx, cy, R } = markExtent();
  const side = R / ((MASK_SAFE_R - MASK_MARGIN) / 100);          // the square canvas whose safe circle just holds the mark
  const maskSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${(cx - side / 2).toFixed(4)} ${(cy - side / 2).toFixed(4)} ${side.toFixed(4)} ${side.toFixed(4)}">`
    + `<rect x="${(cx - side / 2).toFixed(4)}" y="${(cy - side / 2).toFixed(4)}" width="${side.toFixed(4)}" height="${side.toFixed(4)}" fill="${GROUND}"/>${MARK}</svg>`;
  write('icon-maskable-512.png', flattenToRgb(render(maskSvg, 512, GROUND)));
  console.log(`maskable: the mark's farthest point is ${R.toFixed(2)} units from its centre; the canvas is ${side.toFixed(2)} units, so it reaches ${(100 * R / side).toFixed(1)}% of it (safe zone ${MASK_SAFE_R}%)`);
}

/* ---------- preview sheet: every icon as it is on disk ---------- */
const uri = rel => 'data:image/png;base64,' + fs.readFileSync(path.join(REPO, rel)).toString('base64');
const icoUris = (() => { const b = fs.readFileSync(path.join(REPO, 'favicon.ico'));
  return Object.fromEntries(Array.from({ length: b.readUInt16LE(4) }, (_, i) => { const e = 6 + 16 * i, off = b.readUInt32LE(e + 12);
    return [b[e] || 256, 'data:image/png;base64,' + b.subarray(off, off + b.readUInt32LE(e + 8)).toString('base64')]; })); })();
const cells = [
  ['favicon.ico 16', 16, icoUris[16]],
  ['favicon.ico 32', 32, icoUris[32]],
  ['favicon.ico 48', 48, icoUris[48]],
  ['apple-touch-icon 180', 180, uri('apple-touch-icon.png')],
  ['icon-192', 192, uri('icon-192.png')],
  ['icon-512', 512, uri('icon-512.png')],
  ['icon-maskable-512 (dashed: 80% safe circle)', 512, uri('icon-maskable-512.png'), true],
];
let x = 24, svg = '';
for (const [label, s, href, safe] of cells) {
  const y = 60;
  svg += `<image x="${x}" y="${y}" width="${s}" height="${s}" href="${href}"/>`;
  if (safe) svg += `<circle cx="${x + s / 2}" cy="${y + s / 2}" r="${s * 0.4}" fill="none" stroke="#2fa3a3" stroke-dasharray="6 6" stroke-width="2"/>`;
  svg += `<text x="${x}" y="${y - 14}" font-family="monospace" font-size="13" fill="#e9ecec">${label}</text>`;
  x += Math.max(s, 150) + 32;
}
const sheet = `<svg xmlns="http://www.w3.org/2000/svg" width="${x}" height="${60 + 512 + 40}"><rect width="100%" height="100%" fill="#3a3f3f"/>${svg}</svg>`;
write('docs/pwa-icons-preview.png', new Resvg(sheet, { font: { loadSystemFonts: true } }).render().asPng());
