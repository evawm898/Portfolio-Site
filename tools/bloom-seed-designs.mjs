#!/usr/bin/env node
/* bloom-seed-designs.mjs — the starter designs in designs/seed/, built and checked on the real page. docs/bloom-seed-designs.md.

     node tools/bloom-seed-designs.mjs [--only bone-lily,...]      build: source -> the full design file, picture, report
     node tools/bloom-seed-designs.mjs --check                     the committed files open clean and are what the sources make
     node tools/bloom-seed-designs.mjs --sheet docs/img/seed-designs.png

   designs/seed/source/<name>.subset.bloom-design.json is written by hand and names only the controls that matter; run it
   through tools/verify-bloom-photo-subset.mjs. This loads it as a new design and saves what the page then holds, so the
   committed <name>.bloom-design.json is a complete file (every control), which is what the library opens.
   Each build is exported to STL and read back: the triangle count against the export cap, open edges and degenerate
   triangles (the export gate's reader), and one connected piece (the connectedness gate's own flood fill, taken from its
   source so there is one copy of it). A BONE export takes minutes. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as H from './bloom-harness.mjs';
import { EXPORT_TRI_CAP } from '../bloom-geometry.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), DIR = path.join(ROOT, 'designs/seed');
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const NAMES = { 'bone-lily': 'Bone lily', 'ribbed-bell': 'Ribbed bell', 'lace-lotus': 'Lace lotus', 'valley-lily': 'Lily of the valley' };
const SAVED_AT = '2026-12-31T00:00:00.000Z';            // fixed, so a rebuild of the same design is the same file
const only = (arg('--only') || Object.keys(NAMES).join()).split(','), sheet = arg('--sheet'), check = process.argv.includes('--check');

const conn = fs.readFileSync(path.join(ROOT, 'tools/verify-bloom-connectedness.mjs'), 'utf8');
const cut = (from, to) => { const a = conn.indexOf(from), b = conn.indexOf(to, a); if (a < 0 || b < 0) throw new Error(`the connectedness gate no longer has ${from}`); return conn.slice(a, b); };
const flood = new Function(`${cut('const MAX_VOXELS =', '\n')}\n${cut('function voxelComponents(', '\n/* A REAL GAP')}\n${cut('function componentsRefined(', '\nconst rows =')}\nreturn componentsRefined;`)();
const CELL = Number(conn.match(/^const CELL_MM = ([\d.]+)/m)?.[1]);
if (!(CELL > 0)) throw new Error('the connectedness gate no longer names its cell');

const { server, port } = await H.serveRepo();
const report = {}, pictures = {}; let bad = 0;
const say = (n, ok, m) => { if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}: ${m}`); };

async function open(name) {
  const { browser, page } = await H.launchPage({ viewport: { width: 1000, height: 1000 } });
  page.setDefaultTimeout(H.BONE_FULL_EXPORT_MS);
  page.on('pageerror', (e) => say(name, false, `the page threw: ${e.message}`));
  await H.openBloom(page, port, { asShipped: true });
  const src = fs.readFileSync(path.join(DIR, 'source', `${name}.subset.bloom-design.json`), 'utf8');
  const r = await page.evaluate(([t, n]) => window.__bloomDesign.loadAsNew(t, n), [src, name]);
  await H.settleBuild(page, 240000);
  say(name, r.action === 'loaded' && r.notes.length === 0, `the source loads as a new design with ${r.notes.length} notes`);
  const text = await page.evaluate((at) => { const d = JSON.parse(window.__bloomDesign.save()); d.savedAt = at; return `${JSON.stringify(d, null, 2)}\n`; }, SAVED_AT);
  return { browser, page, text };
}
/* a square around what is drawn, from the canvas itself */
async function shoot(page, view, type = 'png') {
  await page.evaluate((v) => { document.body.classList.add('bl-preview'); const a = document.getElementById('autoRotate'); if (a.checked) a.click(); const s = document.getElementById('viewPreset'); s.value = v; s.dispatchEvent(new Event('change')); }, view);
  await page.waitForTimeout(2600);
  const png = (await page.screenshot({ type: 'png' })).toString('base64');
  return page.evaluate(async ([b, t]) => {
    const im = new Image(); im.src = `data:image/png;base64,${b}`; await im.decode();
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data; let l = c.width, r = 0, u = c.height, w = 0;
    for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) { const k = 4 * (j * c.width + i); if (d[k] + d[k + 1] + d[k + 2] > 60) { if (i < l) l = i; if (i > r) r = i; if (j < u) u = j; if (j > w) w = j; } }
    const s = Math.max(r - l, w - u) * 1.08, o = document.createElement('canvas'); o.width = o.height = t === 'jpeg' ? 240 : 640;
    const y = o.getContext('2d'); y.fillStyle = '#060707'; y.fillRect(0, 0, o.width, o.height); y.imageSmoothingQuality = 'high'; y.drawImage(im, (l + r - s) / 2, (u + w - s) / 2, s, s, 0, 0, o.width, o.height);
    return o.toDataURL(`image/${t}`, 0.82);
  }, [png, type]);
}

await Promise.all(only.map(async (name) => {
  const { browser, page, text } = await open(name);
  try {
    const out = path.join(DIR, `${name}.bloom-design.json`);
    if (check) {
      say(name, fs.existsSync(out) && fs.readFileSync(out, 'utf8') === text, 'the committed design is what its source makes');
      const r = await page.evaluate(([t, n]) => { document.getElementById('resetBtn').click(); return window.__bloomDesign.load(t, n); }, [fs.readFileSync(out, 'utf8'), name]); await H.settleBuild(page, 240000);
      const again = await page.evaluate((at) => { const d = JSON.parse(window.__bloomDesign.save()); d.savedAt = at; return `${JSON.stringify(d, null, 2)}\n`; }, SAVED_AT);
      say(name, r.notes.length === 0 && again === text, `the committed design opens with ${r.notes.length} notes and saves back the same`);
      return;
    }
    if (!sheet) fs.writeFileSync(out, text);
    const bone = await page.evaluate(() => { const b = document.getElementById('boneFullDetail'); return b && !b.hidden; });
    if (bone && sheet) { await page.click('#boneFullDetail'); await H.settleBuild(page, H.BONE_FULL_EXPORT_MS); }
    pictures[name] = {}; for (const v of ['front', 'side', 'default']) pictures[name][v] = await shoot(page, v);
    pictures[name].thumb = await shoot(page, 'default', 'jpeg');
    if (sheet) return;
    await page.evaluate(() => document.body.classList.remove('bl-preview'));
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bloom-seed-')), t0 = Date.now();
    const stl = await H.exportStl(page, tmp); fs.rmSync(tmp, { recursive: true, force: true });
    say(name, !!stl, `the STL exports (${((Date.now() - t0) / 1000).toFixed(0)} s)`); if (!stl) return;
    const a = H.analyzeStl(stl), f = flood(stl, CELL), tris = stl.readUInt32LE(80);
    say(name, tris <= EXPORT_TRI_CAP, `${tris.toLocaleString('en')} triangles, ${(100 * tris / EXPORT_TRI_CAP).toFixed(1)}% of the ${EXPORT_TRI_CAP.toLocaleString('en')} cap, ${(stl.length / 1048576).toFixed(1)} MB`);
    say(name, a.boundary === 0 && a.degenerate === 0, `${a.boundary} open edges, ${a.degenerate} degenerate triangles`);
    say(name, !f.skipped && f.comps === 1, `${f.skipped ? 'too large to flood' : `${f.comps} connected piece${f.comps === 1 ? '' : 's'} at ${CELL} mm`}`);
    report[name] = { triangles: tris, ofCap: +(tris / EXPORT_TRI_CAP).toFixed(4), megabytes: +(stl.length / 1048576).toFixed(1), openEdges: a.boundary, pieces: f.comps };
  } finally { await browser.close(); }
}));

if (!check && !sheet) {
  const at = path.join(DIR, 'index.json'), was = fs.existsSync(at) ? JSON.parse(fs.readFileSync(at, 'utf8')) : { designs: [] };
  const designs = Object.keys(NAMES).map((k) => (only.includes(k) ? { name: NAMES[k], file: `${k}.bloom-design.json`, thumb: pictures[k].thumb, checked: report[k] } : was.designs.find((d) => d.file.startsWith(k)))).filter(Boolean);
  fs.writeFileSync(at, `${JSON.stringify({ designs }, null, 1)}\n`);
}
if (sheet) {
  const { browser, page } = await H.launchPage({ viewport: { width: 3 * 440 + 40, height: only.length * 468 + 20 } });
  const idx = JSON.parse(fs.readFileSync(path.join(DIR, 'index.json'), 'utf8')).designs;
  const cap = (k, v) => { const c = idx.find((d) => d.file.startsWith(k)).checked; return v === 'front' ? `${NAMES[k]} — front` : v === 'side' ? `side — ${c.triangles.toLocaleString('en')} triangles exported` : `three-quarter — ${(100 * c.ofCap).toFixed(1)}% of the cap, ${c.pieces} piece`; };
  await page.setContent(`<body style="margin:0;padding:10px;background:#060707;color:#d8d5cc;font:13px monospace;display:grid;grid-template-columns:repeat(3,440px);gap:0 10px">${only.map((k) => ['front', 'side', 'default'].map((v) => `<figure style="margin:0 0 10px"><figcaption style="height:22px">${cap(k, v)}</figcaption><img width="440" height="440" src="${pictures[k][v]}"></figure>`).join('')).join('')}</body>`);
  await page.screenshot({ path: path.resolve(sheet) }); await browser.close();
}
server.close();
console.log(bad ? `\nFAIL: ${bad}` : '\nPASS');
await new Promise((r) => process.stdout.write('', r)); process.exit(bad ? 1 : 0);
