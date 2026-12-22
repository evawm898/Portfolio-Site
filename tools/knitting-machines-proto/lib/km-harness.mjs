// km-harness.mjs — the page, served and opened for the /knitting-machines checks. Shared by
// check-geometry.mjs and check-logic.mjs.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
export const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(REPO + '/tools/x.mjs')('playwright');
const { findChromium } = await import(REPO + '/tools/chromium-harness.mjs');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp' };
// edits: { 'knitting-machines-3d.js': [[from, to], ...] } serves a changed copy (the negative controls);
// an anchor that is not there exactly once stops the run
export function serve(edits = {}) {
  const changed = {};
  for (const [f, list] of Object.entries(edits)) {
    let s = fs.readFileSync(path.join(REPO, f), 'utf8');
    for (const [a, b] of list) { const n = s.split(a).length - 1; if (n !== 1) throw new Error(`${f}: the anchor "${a.slice(0, 70)}" is there ${n} times, not once`); s = s.replace(a, () => b); }
    changed['/' + f] = s;
  }
  const server = http.createServer((q, r) => {
    const u = decodeURIComponent(q.url.split('?')[0]);
    if (changed[u] !== undefined) { r.writeHead(200, { 'content-type': TYPES[path.extname(u)] || 'text/plain' }); return r.end(changed[u]); }
    const p = path.join(REPO, u);
    if (!p.startsWith(REPO) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r);
  });
  return new Promise(ok => server.listen(0, () => ok({ url: `http://localhost:${server.address().port}/knitting-machines.html`, close: () => server.close() })));
}
// gl 'soft': software WebGL, so the 3D views mount; 'off': none, so the 2D fallbacks show
export const launch = (gl = 'soft') => chromium.launch({ executablePath: findChromium(), args: gl === 'off' ? ['--disable-webgl', '--disable-3d-apis'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
export async function openPage(b, url, { w = 1280, h = 900, gl = 'soft', scale = 1 } = {}) {
  const page = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: scale });
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) errs.push(m.text()); });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.goto(url);
  // (the page's own floating button and sticky index would lie over the drawings in the pictures the checks look at)
  await page.addStyleTag({ content: 'html { scroll-behavior: auto !important; } .back-to-top, .km-index { visibility: hidden !important; }' });
  await page.waitForFunction(() => window.__km && window.__km.weftwarp && window.__km.howto, null, { timeout: 60000 }).catch(e => { throw new Error('the page did not get ready: ' + (errs.join(' | ') || e.message)); });
  // no drawing plays while it is being measured
  await page.evaluate(() => { for (const p of Object.values(window.__km)) if (p && p.pause && p.seek) { p.userPaused = true; p.pause(); } });
  // (the 3D part of an animation is loaded when it comes near the screen: here, all of them at once)
  await page.evaluate(async () => { for (const p of Object.values(window.__km)) if (p && p.load) await p.load(); });
  await page.evaluate(() => { for (const p of Object.values(window.__km)) if (p && p.pause && p.seek) { p.userPaused = true; p.pause(); } });
  await page.addScriptTag({ path: path.join(HERE, 'lib/km-probe.js') });
  return { page, errs };
}
// each player's settings, as the page's own controls set them: v.use picks one of an animation's programs
export async function setVariant(page, player, v = {}) {
  await page.evaluate(async ({ player, v }) => {
    const p = window.__km[player], root = document.querySelector(`[data-km="${player}"]`);
    if (v.use) { root.querySelector(`.km-an__pick [data-variant="${v.use}"]`).click(); if (p.scene.key !== v.use) throw new Error(`${player}: "${v.use}" was not picked`); }
    if (v.beds) root.querySelector(`[data-km-beds="${v.beds}"]`).click();
    if (p.load) await p.load(); for (const q of Object.values(window.__km)) if (q && q.pause && q.seek) { q.userPaused = true; q.pause(); }
  }, { player, v });
}
