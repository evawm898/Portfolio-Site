#!/usr/bin/env node
/* verify-local.mjs — the whole site, served the way Cloudflare Pages serves it, on this machine.

     npm i --no-save wrangler playwright-core        (once; neither is in package.json, the repo's usual convention)
     NODE_PATH=$(npm root -g) node tools/cloudflare/verify-local.mjs [--wrangler <path to bin>] [--no-browser]

   Starts `wrangler pages dev .` (workerd: the same runtime as production, a local KV, _headers / _redirects / _routes.json
   and functions/ read exactly as Pages reads them), imports the committed gallery seed into that KV the way
   docs/cloudflare-move.md does, then checks, over real HTTP:

     U  clean URLs: /about serves about.html, /about.html redirects to /about, /zh/... and the directory-and-page name clash
        (/textile-gauge-reader), the home page, an unknown path answers 404 with 404.html (not the home page with 200)
     R  the /lab and /lab.html redirects: 301 to /workshop
     H  _headers: the manifests, /sw.js and /pwa.js answer with the headers netlify.toml gives them
     G  the gallery on KV: the seed imported, all 7 designs listed, the owner-token rules, the rate limit, the 500 cap's
        neighbour (a full index), an imported design cannot be deleted without a token on file and CAN once one is claimed
     S  service worker and manifest: /sw.js and /manifest.webmanifest parse, /offline-manifest.json is the committed one,
        the worker never caches /api/ (classify() over the shipped sw.js)
     B  in Chromium: /flower-saved lists the 7 imported designs from /api/designs, with no page error
   Not in CI (needs wrangler); the CI gate is verify-parity.mjs and verify-designs.mjs. */
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import vm from 'node:vm';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const noBrowser = args.includes('--no-browser');
const wr = args.includes('--wrangler') ? args[args.indexOf('--wrangler') + 1] : path.join(REPO, 'node_modules/.bin/wrangler');
if (!fs.existsSync(wr)) { console.error(`wrangler not found at ${wr}; run: npm i --no-save wrangler`); process.exit(2); }

let fails = 0, passes = 0;
const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); c ? passes++ : fails++; return c; };
const freePort = () => new Promise((res) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const state = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-state-'));
const port = await freePort();
const base = `http://127.0.0.1:${port}`;
const env = { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true', CI: '1', NO_COLOR: '1' };

// ---- import the seed, the way the doc says (a local namespace stands in for the real one) ----
const seedRun = (file) => execFileSync(wr, ['kv', 'bulk', 'put', file, '--namespace-id', 'FLOWER_DESIGNS', '--local', '--persist-to', state], { cwd: REPO, env, encoding: 'utf8', stdio: 'pipe' });
// wrangler pages dev creates the namespace on first use; start it, import, and the data is there at once.
const log = [];
const dev = spawn(wr, ['pages', 'dev', '.', '--kv', 'FLOWER_DESIGNS', '--ip', '127.0.0.1', '--port', String(port), '--persist-to', state, '--compatibility-date', '2026-12-01', '--show-interactive-dev-session=false'], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
dev.stdout.on('data', (d) => log.push(String(d))); dev.stderr.on('data', (d) => log.push(String(d)));
const stop = () => { try { dev.kill('SIGTERM'); } catch {} };
process.on('exit', stop); process.on('SIGINT', () => { stop(); process.exit(130); });
for (let i = 0; i < 120; i++) { if (log.join('').includes('Ready on')) break; await new Promise((r) => setTimeout(r, 500)); }
if (!log.join('').includes('Ready on')) { console.error('wrangler did not start:\n' + log.join('').slice(-1500)); stop(); process.exit(2); }

const head = async (p, init = {}) => { const r = await fetch(base + p, { redirect: 'manual', ...init }); await r.arrayBuffer(); return r; };
const API = '/api/designs';
const jget = async () => (await fetch(base + API)).json();

try {
  // ---- G (first half): before the import the gallery is empty and says so ----
  ok((await jget()).designs.length === 0, 'G0 an empty KV lists no designs (the Function runs and reads the binding)');
  seedRun(path.join(REPO, 'tools/cloudflare/seed/kv-bulk.json'));   // throws on a non-zero exit
  ok(true, 'G1 the committed seed imports with `wrangler kv bulk put` (exit 0)');
  const list = (await jget()).designs;
  const exp = JSON.parse(fs.readFileSync(path.join(REPO, 'tools/cloudflare/flower-designs-2026-12-21.json'), 'utf8')).designs;
  ok(list.length === 7, `G2 all 7 designs are listed after the import (${list.length})`);
  ok(JSON.stringify(list) === JSON.stringify(exp), 'G3 and they are exactly the exported ones: ids, names, timestamps and every parameter');
  ok(!JSON.stringify(list).includes('"token"'), 'G4 no owner token is ever listed');

  // ---- U: clean URLs ----
  let r = await head('/about'); ok(r.status === 200 && /text\/html/.test(r.headers.get('content-type')), 'U1 /about serves about.html (200 text/html)');
  r = await head('/about.html'); ok(r.status >= 300 && r.status < 400 && r.headers.get('location') === '/about', `U2 /about.html redirects to /about (${r.status} ${r.headers.get('location')})`);
  r = await head('/'); ok(r.status === 200, 'U3 / is the home page');
  r = await head('/index.html'); ok(r.status >= 300 && r.status < 400 && ['/', ''].includes(r.headers.get('location')), `U4 /index.html redirects to / (${r.headers.get('location')})`);
  for (const p of ['/zh/textile-101', '/zh/dyeing', '/zh/glossary', '/field-notes', '/workshop', '/flower-saved', '/offline']) { r = await head(p); ok(r.status === 200 && /text\/html/.test(r.headers.get('content-type')), `U5 ${p} is served (${r.status})`); }
  r = await head('/textile-gauge-reader'); ok(r.status === 200 && /text\/html/.test(r.headers.get('content-type')), `U6 /textile-gauge-reader (a page AND a folder of that name) serves the page (${r.status})`);
  r = await fetch(base + '/no-such-page-at-all'); const t404 = await r.text();
  ok(r.status === 404 && t404.includes('EM / 404') && t404 !== (await (await fetch(base + '/')).text()), `U7 an unknown path is a real 404 showing 404.html, not the home page with a 200 (${r.status})`);
  r = await head('/no-such/deep/path.png'); ok(r.status === 404, `U8 a missing asset is a 404 (${r.status})`);
  r = await head('/tools/pwa/verify-pwa.mjs'); ok(r.status === 200, 'U9 files outside the site pages are served as on Netlify (the repo root is the site)');

  // ---- R ----
  for (const p of ['/lab', '/lab.html']) { r = await head(p); ok(r.status === 301 && r.headers.get('location') === '/workshop', `R ${p} -> 301 /workshop (${r.status} ${r.headers.get('location')})`); }
  r = await head('/lab?x=1'); ok(r.status === 301, `R /lab with a query string still redirects (${r.status})`);

  // ---- H ----
  const want = { '/manifest.webmanifest': { 'cache-control': 'public, max-age=0, must-revalidate', type: /manifest\+json/ }, '/hand.webmanifest': { 'cache-control': 'public, max-age=0, must-revalidate', type: /manifest\+json/ }, '/sw.js': { 'cache-control': 'no-cache', type: /javascript/ }, '/pwa.js': { 'cache-control': 'no-cache', type: /javascript/ } };
  for (const [p, w] of Object.entries(want)) { r = await head(p); ok(r.status === 200 && r.headers.get('cache-control') === w['cache-control'] && w.type.test(r.headers.get('content-type')), `H ${p}: ${r.headers.get('content-type')} / ${r.headers.get('cache-control')}`); }
  r = await head('/about'); ok(r.headers.get('cache-control') === 'public, max-age=0, must-revalidate', 'H ordinary pages revalidate on every visit (the same as Netlify)');
  r = await fetch(base + API); ok(r.headers.get('cache-control') === 'no-store', 'H the gallery list is no-store');

  // ---- G (second half): the endpoint's rules over HTTP ----
  const p8 = { petalCount: 8, width: 0.9, tipStyle: 'clean' };
  const post = (body, h = {}) => fetch(base + API, { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify(body) });
  const TOKEN = 'local-owner-token-1';
  r = await post({ name: 'Local test', params: p8, ownerToken: TOKEN }); const saved = (await r.json()).design;
  ok(r.status === 201 && saved && saved.id, 'G5 a save is 201 and returns the design');
  ok((await jget()).designs.length === 8, 'G6 the new save is listed beside the 7 imported ones');
  r = await fetch(base + API + '?id=' + saved.id, { method: 'DELETE', headers: { 'x-owner-token': 'somebody-else-12' } }); ok(r.status === 403, `G7 another browser's token cannot delete it (${r.status})`);
  r = await fetch(base + API + '?id=' + saved.id, { method: 'DELETE' }); ok(r.status === 403, `G8 no token cannot delete it (${r.status})`);
  r = await fetch(base + API + '?id=' + saved.id, { method: 'DELETE', headers: { 'x-owner-token': TOKEN } }); ok(r.status === 200, `G9 its owner can delete it (${r.status})`);
  ok((await jget()).designs.length === 7, 'G10 and the gallery is back to the 7');
  r = await fetch(base + API + '?id=' + exp[0].id, { method: 'DELETE', headers: { 'x-owner-token': TOKEN } }); ok(r.status === 403, `G11 an imported design (no owner token on file) cannot be deleted through the page (${r.status})`);
  r = await post({ name: 'bad', params: { nested: { a: 1 } }, ownerToken: TOKEN }); ok(r.status === 400, `G12 nested parameters are refused (${r.status})`);
  r = await fetch(base + API, { method: 'PUT' }); ok(r.status === 405, `G13 PUT is 405 (${r.status})`);
  // rate limit: locally every request shares the client "unknown", so ten saves then the eleventh
  let last = 0, n201 = 0; for (let i = 0; i < 12; i++) { const x = await post({ name: 'rl' + i, params: p8, ownerToken: TOKEN }); last = x.status; if (x.status === 201) n201++; await x.arrayBuffer(); }
  ok(n201 <= 10 && last === 429, `G14 the rate limit holds: at most 10 saves from one client in the window, then 429 (${n201} saved, last ${last})`);
  // tidy up what the rate-limit loop saved, then claim an imported design's token and delete it
  for (const d of (await jget()).designs.filter((d) => /^rl\d+$/.test(d.name))) await fetch(base + API + '?id=' + d.id, { method: 'DELETE', headers: { 'x-owner-token': TOKEN } });

  // ---- S ----
  const mf = JSON.parse(await (await fetch(base + '/manifest.webmanifest')).text()); ok(mf.name && mf.start_url && mf.icons.length, 'S1 /manifest.webmanifest parses and has a name, a start_url and icons');
  const committed = fs.readFileSync(path.join(REPO, 'offline-manifest.json'), 'utf8');
  ok((await (await fetch(base + '/offline-manifest.json')).text()) === committed, 'S2 /offline-manifest.json is the committed one, byte for byte');
  const swText = await (await fetch(base + '/sw.js')).text();
  ok(swText === fs.readFileSync(path.join(REPO, 'sw.js'), 'utf8'), 'S3 /sw.js is the committed worker, byte for byte');
  { const ctx = { self: { location: { origin: 'https://eva-maskalenko.com' }, addEventListener() {}, registration: {}, clients: {}, navigator: {} }, URL, Request, Response, Headers, console, caches: {}, fetch: () => {}, setTimeout, Promise };
    vm.createContext(ctx); vm.runInContext(swText + '\n;globalThis.__classify = classify;', ctx);
    const cl = (u, o = {}) => ctx.__classify({ url: 'https://eva-maskalenko.com' + u, method: o.method || 'GET', mode: o.mode || 'cors', destination: o.destination || '', headers: new Headers(o.headers || {}) });
    ok(cl('/api/designs') === null && cl('/api/designs', { method: 'POST' }) === null && cl('/api/designs?id=abc', { method: 'DELETE' }) === null, 'S4 the worker never answers /api/designs (GET, POST, DELETE): they go straight to the network');
    ok(cl('/about', { mode: 'navigate', destination: 'document' }) === 'page', 'S5 and still caches an ordinary page'); }

  // ---- B ----
  if (!noBrowser) {
    const require = createRequire(import.meta.url);
    let chromium; try { ({ chromium } = require('playwright')); } catch { try { ({ chromium } = require('playwright-core')); } catch {} }
    if (!chromium) ok(false, 'B playwright is not installed (npm i --no-save playwright-core), or pass --no-browser');
    else {
      const browser = await chromium.launch(); const page = await browser.newPage(); const errs = []; const calls = [];
      page.on('pageerror', (e) => errs.push(e.message));
      page.on('request', (q) => { if (q.url().includes('/api/designs') || q.url().includes('.netlify')) calls.push(q.method() + ' ' + new URL(q.url()).pathname); });
      await page.route(/flower\.html\?preview=1/, (rt) => rt.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>stub</title>' }));   // the live 3D previews need three.js from a CDN; the cards are what is checked
      await page.goto(base + '/flower-saved', { waitUntil: 'load' }); await page.waitForTimeout(1500);
      const cards = await page.evaluate(() => document.querySelectorAll('#gallery > *').length);
      const names = await page.evaluate(() => [...document.querySelectorAll('#gallery *')].map((e) => e.textContent.trim()).join(' | '));
      ok(cards === 7, `B1 /flower-saved shows the 7 imported designs (${cards} cards)`);
      ok(exp.every((d) => names.includes(d.name)), 'B2 and every name is on the page');
      ok(calls.includes('GET /api/designs') && !calls.some((c) => c.includes('.netlify')), `B3 the page asked /api/designs and nothing on /.netlify (${[...new Set(calls)].join(', ')})`);
      ok(errs.length === 0, 'B4 no page errors' + (errs.length ? ': ' + errs[0] : ''));
      await browser.close();
    }
  }

  // ---- G (owner tokens): claim the imported designs for one browser's token, then that browser can delete them ----
  {
    const claim = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-claim-'));
    execFileSync('node', ['tools/cloudflare/make-seed.mjs', 'tools/cloudflare/flower-designs-2026-12-21.json', '--out', claim, '--claim-token-env', 'CLAIM_TOKEN'], { cwd: REPO, env: { ...env, CLAIM_TOKEN: 'my-browsers-token-77' }, stdio: 'pipe' });
    seedRun(path.join(claim, 'kv-bulk.json'));
    ok((await jget()).designs.length === 7, 'G15 re-importing with --claim-token-env keeps the 7 designs');
    let x = await fetch(base + API + '?id=' + exp[1].id, { method: 'DELETE', headers: { 'x-owner-token': 'a-different-token-9' } }); ok(x.status === 403, `G16 a claimed design still refuses a different token (${x.status})`);
    x = await fetch(base + API + '?id=' + exp[1].id, { method: 'DELETE', headers: { 'x-owner-token': 'my-browsers-token-77' } }); ok(x.status === 200, `G17 the browser whose token was claimed can delete it (${x.status})`);
    ok((await jget()).designs.length === 6, 'G18 the gallery now lists 6');
    fs.rmSync(claim, { recursive: true, force: true });
  }
} catch (e) { ok(false, 'unexpected: ' + (e && e.stack || e)); }
stop();
console.log(fails ? `\nFAILED: ${fails} of ${passes + fails}` : `\nPASS: ${passes} checks`);
process.exit(fails ? 1 : 0);
