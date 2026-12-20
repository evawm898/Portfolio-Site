#!/usr/bin/env node
/* build-about.mjs — write About's photo and its two galleries from the images in assets/about/.

     node tools/build-about.mjs           write about.html
     node tools/build-about.mjs --check   exit 1 if about.html does not match the folders (CI: site-structure.yml)

   The site has no build step and no server listing, and a missing image is a 404 the palette gate fails on, so the
   page cannot look for photos itself. This script looks instead, and writes static markup between two marker pairs
   in about.html. A folder with no images writes nothing at all: no heading, no empty grid, no placeholder.

     assets/about/eva.jpg                    the photo at the top (also .jpeg / .png / .webp)
     assets/about/objects/*.jpg              Objects: every image, in filename order
     assets/about/paintings/*.jpg            Off the clock: the first four, in filename order
     assets/about/<folder>/captions.txt      optional, one line per image:  filename.jpg | Caption text

   An image with no caption line gets a plain alt text ("Laser-cut chess set", "Cat painting") and no caption.
   Width and height are read from the file itself, so the page does not jump while images load.
   After adding images, also run `node tools/pwa/build-offline-manifest.mjs` (its CI check fails otherwise).
   How Eva adds photos: docs/ia-build-plan.md, "Adding photos to About". */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAGE = path.join(ROOT, 'about.html');
const DIR = path.join(ROOT, 'assets/about');
const IMG = /\.(jpe?g|png|webp)$/i;
const MAX_PAINTINGS = 4;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* Pixel size from the file header: JPEG (SOFn), PNG (IHDR), WebP (VP8 / VP8L / VP8X). Null when unreadable. */
export function imageSize(buf) {
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const m = buf[i + 1];
      if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
      const len = buf.readUInt16BE(i + 2);
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { w: buf.readUInt16BE(i + 7), h: buf.readUInt16BE(i + 5) };
      i += 2 + len;
    }
    return null;
  }
  if (buf.length > 30 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const k = buf.toString('ascii', 12, 16);
    if (k === 'VP8X') return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
    if (k === 'VP8L') { const b = buf.readUInt32LE(21); return { w: 1 + (b & 0x3fff), h: 1 + ((b >> 14) & 0x3fff) }; }
    if (k === 'VP8 ') return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
  }
  return null;
}

function captions(dir) {
  const f = path.join(dir, 'captions.txt'); const out = {};
  if (!fs.existsSync(f)) return out;
  for (const line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([^|#][^|]*?)\s*\|\s*(.+?)\s*$/.exec(line);
    if (m) out[m[1]] = m[2];
  }
  return out;
}

function images(sub) {
  const dir = path.join(DIR, sub);
  if (!fs.existsSync(dir)) return [];
  const cap = captions(dir);
  return fs.readdirSync(dir).filter((f) => IMG.test(f) && !f.startsWith('.')).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
    .map((f) => ({ src: `/assets/about/${sub}/${f}`, size: imageSize(fs.readFileSync(path.join(dir, f))), caption: cap[f] || '' }));
}

const sizeAttrs = (s) => (s ? ` width="${s.w}" height="${s.h}"` : '');
const figure = (im, alt) => `      <figure class="about__figure">
        <img src="${esc(im.src)}"${sizeAttrs(im.size)} loading="lazy" decoding="async" alt="${esc(im.caption || alt)}">${im.caption ? `
        <figcaption>${esc(im.caption)}</figcaption>` : ''}
      </figure>`;

export function render() {
  const photoFile = ['eva.jpg', 'eva.jpeg', 'eva.png', 'eva.webp'].find((f) => fs.existsSync(path.join(DIR, f)));
  const photo = photoFile
    ? `  <figure class="about__photo">
    <img src="/assets/about/${photoFile}"${sizeAttrs(imageSize(fs.readFileSync(path.join(DIR, photoFile))))} alt="Eva Maskalenko">
  </figure>
` : '';
  const objects = images('objects'), paintings = images('paintings').slice(0, MAX_PAINTINGS);
  let galleries = '';
  if (objects.length) galleries += `  <section class="about__section about__section--wide" aria-labelledby="objects-heading">
    <h2 id="objects-heading" class="about__label">Objects</h2>
    <div class="about__gallery">
${objects.map((im) => figure(im, 'Laser-cut chess set')).join('\n')}
    </div>
  </section>
`;
  if (paintings.length) galleries += `  <section class="about__section about__section--wide" aria-labelledby="paintings-heading">
    <h2 id="paintings-heading" class="about__label">Off the clock</h2>
    <div class="about__strip">
${paintings.map((im) => figure(im, 'Cat painting')).join('\n')}
    </div>
  </section>
`;
  return { photo, galleries, counts: { photo: photoFile ? 1 : 0, objects: objects.length, paintings: paintings.length } };
}

function splice(html, name, body) {
  const re = new RegExp(`(<!-- about:${name}\\b[^>]*-->\\n)[\\s\\S]*?(<!-- /about:${name} -->)`);
  if (!re.test(html)) throw new Error(`about.html: the about:${name} markers are missing`);
  return html.replace(re, (_, a, b) => a + body + b);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { photo, galleries, counts } = render();
  const was = fs.readFileSync(PAGE, 'utf8');
  const now = splice(splice(was, 'photo', photo), 'galleries', galleries);
  const what = `photo ${counts.photo} · objects ${counts.objects} · paintings ${counts.paintings}`;
  if (process.argv.includes('--check')) {
    if (now !== was) { console.error(`FAIL about.html does not match assets/about/ (${what}) — run: node tools/build-about.mjs`); process.exit(1); }
    console.log(`ok about.html matches assets/about/ (${what})`);
  } else {
    if (now !== was) fs.writeFileSync(PAGE, now);
    console.log(`${now !== was ? 'wrote' : 'unchanged'} about.html (${what})`);
  }
}
