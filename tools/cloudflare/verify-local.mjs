#!/usr/bin/env node
/* verify-local.mjs — the whole site, served the way Cloudflare Pages serves it, on this machine.

     npm i --no-save wrangler playwright-core        (once; neither is in package.json, the repo's usual convention)
     NODE_PATH=$(npm root -g) node tools/cloudflare/verify-local.mjs [--wrangler <path to bin>]

   Starts `wrangler pages dev .` (workerd: the same runtime as production; _headers and _redirects read exactly as Pages
   reads them; there is no functions/ folder any more, so it serves static files only), then checks, over real HTTP:

     U  clean URLs: /about serves about.html, /about.html redirects to /about, /zh/... and the directory-and-page name clash
        (/textile-gauge-reader), the home page, an unknown path answers 404 with 404.html (not the home page with 200)
     R  the /lab, /notebook and /flower redirects (301, with and without .html, a query string kept out of the way)
     H  _headers: the manifests, /sw.js and /pwa.js answer with the headers netlify.toml gives them
     S  service worker and manifest: /sw.js and /manifest.webmanifest parse, /offline-manifest.json is the committed one,
        the worker never caches /api/ (classify() over the shipped sw.js)
     M  /more and /more-links are served, noindex
   Not in CI (needs wrangler); the CI gate is verify-parity.mjs. */
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import vm from 'node:vm';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const wr = args.includes('--wrangler') ? args[args.indexOf('--wrangler') + 1] : path.join(REPO, 'node_modules/.bin/wrangler');
if (!fs.existsSync(wr)) { console.error(`wrangler not found at ${wr}; run: npm i --no-save wrangler`); process.exit(2); }

let fails = 0, passes = 0;
const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); c ? passes++ : fails++; return c; };
const freePort = () => new Promise((res) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const state = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-state-'));
const port = await freePort();
const base = `http://127.0.0.1:${port}`;
const env = { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true', CI: '1', NO_COLOR: '1' };

const log = [];
const dev = spawn(wr, ['pages', 'dev', '.', '--ip', '127.0.0.1', '--port', String(port), '--persist-to', state, '--compatibility-date', '2026-12-01', '--show-interactive-dev-session=false'], { cwd: REPO, env, stdio: ['ignore', 'pipe', 'pipe'] });
dev.stdout.on('data', (d) => log.push(String(d))); dev.stderr.on('data', (d) => log.push(String(d)));
const stop = () => { try { dev.kill('SIGTERM'); } catch {} };
process.on('exit', stop); process.on('SIGINT', () => { stop(); process.exit(130); });
for (let i = 0; i < 120; i++) { if (log.join('').includes('Ready on')) break; await new Promise((r) => setTimeout(r, 500)); }
if (!log.join('').includes('Ready on')) { console.error('wrangler did not start:\n' + log.join('').slice(-1500)); stop(); process.exit(2); }

const head = async (p, init = {}) => { const r = await fetch(base + p, { redirect: 'manual', ...init }); await r.arrayBuffer(); return r; };

try {
  // ---- U: clean URLs ----
  let r = await head('/about'); ok(r.status === 200 && /text\/html/.test(r.headers.get('content-type')), 'U1 /about serves about.html (200 text/html)');
  r = await head('/about.html'); ok(r.status >= 300 && r.status < 400 && r.headers.get('location') === '/about', `U2 /about.html redirects to /about (${r.status} ${r.headers.get('location')})`);
  r = await head('/'); ok(r.status === 200, 'U3 / is the home page');
  r = await head('/index.html'); ok(r.status >= 300 && r.status < 400 && ['/', ''].includes(r.headers.get('location')), `U4 /index.html redirects to / (${r.headers.get('location')})`);
  for (const p of ['/zh/textile-101', '/zh/dyeing', '/zh/glossary', '/field-notes', '/workshop', '/more', '/more-links', '/offline']) { r = await head(p); ok(r.status === 200 && /text\/html/.test(r.headers.get('content-type')), `U5 ${p} is served (${r.status})`); }
  r = await head('/textile-gauge-reader'); ok(r.status === 200 && /text\/html/.test(r.headers.get('content-type')), `U6 /textile-gauge-reader (a page AND a folder of that name) serves the page (${r.status})`);
  r = await fetch(base + '/no-such-page-at-all'); const t404 = await r.text();
  ok(r.status === 404 && t404.includes('EM / 404') && t404 !== (await (await fetch(base + '/')).text()), `U7 an unknown path is a real 404 showing 404.html, not the home page with a 200 (${r.status})`);
  r = await head('/no-such/deep/path.png'); ok(r.status === 404, `U8 a missing asset is a 404 (${r.status})`);
  r = await head('/tools/pwa/verify-pwa.mjs'); ok(r.status === 200, 'U9 files outside the site pages are served as on Netlify (the repo root is the site)');

  // ---- R ----
  for (const p of ['/lab', '/lab.html']) { r = await head(p); ok(r.status === 301 && r.headers.get('location') === '/workshop', `R ${p} -> 301 /workshop (${r.status} ${r.headers.get('location')})`); }
  r = await head('/lab?x=1'); ok(r.status === 301, `R /lab with a query string still redirects (${r.status})`);
  for (const p of ['/notebook', '/notebook.html']) { r = await head(p); ok(r.status === 301 && r.headers.get('location') === '/more-links', `R ${p} -> 301 /more-links (${r.status} ${r.headers.get('location')})`); }
  for (const p of ['/flower', '/flower.html', '/flower-saved', '/flower-saved.html']) { r = await head(p); ok(r.status === 301 && r.headers.get('location') === '/bloom', `R ${p} -> 301 /bloom (${r.status} ${r.headers.get('location')})`); }
  r = await head('/bloom'); ok(r.status === 200 && /text\/html/.test(r.headers.get('content-type')), `R /bloom itself is served (${r.status})`);
  r = await head('/api/designs'); ok(r.status === 404, `R the gallery endpoint is gone: /api/designs is a 404 (${r.status})`);

  // ---- H ----
  const want = { '/manifest.webmanifest': { 'cache-control': 'public, max-age=0, must-revalidate', type: /manifest\+json/ }, '/hand.webmanifest': { 'cache-control': 'public, max-age=0, must-revalidate', type: /manifest\+json/ }, '/sw.js': { 'cache-control': 'no-cache', type: /javascript/ }, '/pwa.js': { 'cache-control': 'no-cache', type: /javascript/ } };
  for (const [p, w] of Object.entries(want)) { r = await head(p); ok(r.status === 200 && r.headers.get('cache-control') === w['cache-control'] && w.type.test(r.headers.get('content-type')), `H ${p}: ${r.headers.get('content-type')} / ${r.headers.get('cache-control')}`); }
  r = await head('/about'); ok(r.headers.get('cache-control') === 'public, max-age=0, must-revalidate', 'H ordinary pages revalidate on every visit (the same as Netlify)');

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

  // ---- M ----
  for (const p of ['/more', '/more-links']) { r = await fetch(base + p); const t = await r.text(); ok(r.status === 200 && /<meta name="robots" content="[^"]*noindex/.test(t), `M ${p} is served and is noindex (${r.status})`); }
  const sm = await (await fetch(base + '/sitemap.xml')).text(); ok(!/\/more/.test(sm), 'M neither is in the sitemap');
  const rb = await (await fetch(base + '/robots.txt')).text(); ok(!/more/.test(rb), 'M and robots.txt names neither');
} catch (e) { ok(false, 'unexpected: ' + (e && e.stack || e)); }
stop();
console.log(fails ? `\nFAILED: ${fails} of ${passes + fails}` : `\nPASS: ${passes} checks`);
process.exit(fails ? 1 : 0);
