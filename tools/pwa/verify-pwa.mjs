#!/usr/bin/env node
/* verify-pwa.mjs — the home-screen app, checked end to end. Not in CI (it needs a browser and a minute).

     NODE_PATH=$(npm root -g) node tools/pwa/verify-pwa.mjs

   A  manifest       parses; the fields the app needs; every icon exists at the size it claims, RGB (no alpha channel);
                     background_color / theme_color are DESIGN.md's ground; Netlify serves it as application/manifest+json;
                     Chromium's own installability check (CDP Page.getInstallabilityErrors) reports nothing.
   B  head tags      tools/pwa/apply-head.mjs --check over every deployed page (exactly one of each tag, noindex kept).
   C  classify()     sw.js's one request-judging function, loaded in a vm and driven over a table: what is cached, how,
                     and every "never" in the brief.
   D  the worker     in Chromium on localhost against a server this script can take offline: HTML is network-first (a new
                     deploy is seen at once, never stale while the network is up), served from cache offline, /offline.html
                     for a page never visited, artist-tracker and query-string URLs never stored, assets stale-while-
                     revalidate, old caches deleted on activate, and pwa.js does NOT register off the production host. */
import fs from 'node:fs';
import http from 'node:http';
import vm from 'node:vm';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { parseDesign } = await import('../verify-site-palette.mjs');
const { chromium } = require('playwright');

let fails = 0; const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) fails++; };
const read = f => fs.readFileSync(path.join(REPO, f), 'utf8');
const CV = /const CACHE_VERSION = '([^']+)'/.exec(read('sw.js'))[1];       // the worker's runtime cache names carry it

/* ---------- A ---------- */
const man = JSON.parse(read('manifest.webmanifest'));
const ground = parseDesign(read('DESIGN.md')).ground;
ok(man.name === 'Eva Maskalenko' && man.short_name === 'EM', 'A1 name / short_name');
ok(man.start_url === '/?source=homescreen' && man.scope === '/' && man.display === 'standalone', 'A2 start_url, scope, display');
ok(man.background_color.toLowerCase() === ground && man.theme_color.toLowerCase() === ground, `A3 background/theme = DESIGN.md ground ${ground}`);
const pngInfo = f => { const b = fs.readFileSync(path.join(REPO, f)); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), colorType: b[25] }; };
for (const i of man.icons) {
  const f = i.src.replace(/^\//, ''), inf = pngInfo(f), [w, h] = i.sizes.split('x').map(Number);
  // a maskable icon is cropped by the OS and must be opaque edge to edge; an "any" icon is the rounded tile, alpha allowed
  const typeOk = i.purpose === 'maskable' ? inf.colorType === 2 : (inf.colorType === 2 || inf.colorType === 6);
  ok(inf.w === w && inf.h === h && typeOk, `A4 ${i.src} is ${i.sizes}, color type ${inf.colorType}${i.purpose === 'maskable' ? ' (RGB, opaque)' : ''}, purpose ${i.purpose}`);
}
ok(man.icons.some(i => i.purpose === 'maskable') && man.icons.some(i => i.sizes === '192x192') && man.icons.some(i => i.sizes === '512x512' && i.purpose === 'any'), 'A5 192, 512 and a maskable 512');
const at = pngInfo('apple-touch-icon.png'); ok(at.w === 180 && at.h === 180 && at.colorType === 2, 'A6 apple-touch-icon 180x180, RGB (no transparency)');
{ const ico = fs.readFileSync(path.join(REPO, 'favicon.ico')), n = ico.readUInt16LE(4);
  const sizes = Array.from({ length: n }, (_, i) => ico[6 + 16 * i] || 256).sort((x, y) => x - y);
  ok(ico.readUInt16LE(2) === 1 && sizes.join() === '16,32,48', `A14 favicon.ico holds 16, 32 and 48 px (${sizes.join(', ')})`);
  ok(/^<svg\b[^>]*viewBox="-23 -21.7 42.1 42.1"/.test(read('favicon.svg')) && /prefers-color-scheme:dark/.test(read('favicon.svg')) && !/<rect\b/.test(read('favicon.svg')), 'A15 favicon.svg is the tab icon: transparent, tight viewBox, light/dark colours');  }
const toml = read('netlify.toml');
ok(/for = "\/manifest\.webmanifest"[\s\S]*?Content-Type = "application\/manifest\+json/.test(toml), 'A7 netlify.toml serves the manifest as application/manifest+json');
ok(/for = "\/sw\.js"[\s\S]*?Cache-Control = "no-cache"/.test(toml), 'A8 /sw.js is served no-cache');
/* /hand installs as its own app (docs/hand-navigation.md): start_url and scope the page, its own name, the site's icons */
const hman = JSON.parse(read('hand.webmanifest'));
ok(hman.name === 'Hand' && hman.short_name === 'Hand' && hman.id === '/hand' && hman.start_url === '/hand' && hman.scope === '/hand' && hman.display === 'standalone', 'A10 hand.webmanifest: name Hand, id / start_url / scope /hand, standalone');
ok(hman.background_color.toLowerCase() === ground && hman.theme_color.toLowerCase() === ground && JSON.stringify(hman.icons) === JSON.stringify(man.icons), 'A11 hand.webmanifest: DESIGN.md ground, the site manifest\'s own icons');
ok(/for = "\/hand\.webmanifest"[\s\S]*?Content-Type = "application\/manifest\+json/.test(toml), 'A12 netlify.toml serves hand.webmanifest as application/manifest+json');
ok(/<link rel="manifest" href="\/hand\.webmanifest">/.test(read('hand.html')) && /apple-mobile-web-app-title" content="Hand"/.test(read('hand.html')) && /apple-mobile-web-app-capable" content="yes"/.test(read('hand.html')), 'A13 hand.html links its own manifest, is titled Hand and declares itself standalone-capable');

/* ---------- B ---------- */
try { const o = execFileSync('node', ['tools/pwa/apply-head.mjs', '--check'], { cwd: REPO, encoding: 'utf8' }); ok(true, 'B1 ' + o.trim().split('\n').pop()); }
catch (e) { ok(false, 'B1 head tags: ' + (e.stdout || e.message)); }

/* ---------- C ---------- */
const swSrc = read('sw.js');
const sandbox = { self: { location: new URL('https://eva-maskalenko.com/'), addEventListener() {}, skipWaiting() {}, clients: {} }, URL, Request, Response, caches: {}, fetch() {}, console, setTimeout };
vm.createContext(sandbox); vm.runInContext(swSrc, sandbox);
const mk = (url, { method = 'GET', mode = 'no-cors', destination = '', headers = {} } = {}) => ({ url, method, mode, destination, headers: new Headers(headers) });
const O = 'https://eva-maskalenko.com';
const table = [
  [`${O}/about`, { mode: 'navigate', destination: 'document' }, 'page', 'a page navigation'],
  [`${O}/?source=homescreen`, { mode: 'navigate', destination: 'document' }, 'page', 'the start_url'],
  [`${O}/about?utm=1`, { mode: 'navigate', destination: 'document' }, null, 'a page with a query string'],
  [`${O}/styles.css`, { destination: 'style' }, 'asset', 'same-origin CSS'],
  [`${O}/bloom.js`, { destination: 'script' }, 'asset', 'same-origin JS'],
  [`${O}/assets/x.png`, { destination: 'image' }, 'asset', 'same-origin image'],
  [`${O}/hand.js`, { destination: 'script', mode: 'cors' }, 'shell', "/hand's own JS"],
  [`${O}/hand-build.js`, { destination: 'script', mode: 'cors' }, 'shell', "/hand's build marker"],
  [`${O}/hand.css`, { destination: 'style' }, 'shell', "/hand's own CSS"],
  [`${O}/tokens.css`, { destination: 'style' }, 'shell', 'the tokens /hand draws with'],
  [`${O}/assets/f.woff2`, { destination: 'font', mode: 'cors' }, 'asset', 'same-origin font'],
  [`${O}/styles.css?v=2`, { destination: 'style' }, null, 'an asset with a query string'],
  [`${O}/favicon.svg?v=3`, { destination: 'image' }, 'asset', 'the tab icon under its versioned URL'],
  [`${O}/icon-192.png?v=3`, { destination: 'image' }, null, 'any other icon with a query string'],
  [`${O}/api/designs`, { mode: 'cors' }, null, 'an /api/ path (the retired gallery endpoint; the rule stays)'],
  [`${O}/api/designs`, { mode: 'cors', method: 'DELETE' }, null, 'a DELETE to an /api/ path'],
  [`${O}/.netlify/functions/designs`, { mode: 'cors' }, null, 'a Netlify function'],
  [`${O}/.netlify/functions/designs`, { mode: 'cors', method: 'POST' }, null, 'a POST to a function'],
  [`${O}/artist-tracker.html`, { mode: 'navigate', destination: 'document' }, null, 'artist-tracker.html'],
  [`${O}/artist-tracker`, { mode: 'navigate', destination: 'document' }, null, 'artist-tracker (pretty URL)'],
  [`${O}/artist-tracker/`, { mode: 'navigate', destination: 'document' }, null, 'artist-tracker/'],
  [`${O}/assets/print-test/flower-test-bundle.glb`, { mode: 'cors' }, 'data', 'a fetch()ed model (network-first, the saved copy offline)'],
  [`${O}/offline-manifest.json`, { mode: 'cors' }, 'data', 'fetch()ed JSON'],
  [`${O}/assets/v.mp4`, { destination: 'video' }, null, 'a video (media destination)'],
  [`${O}/assets/v.mp4`, { destination: 'video', headers: { range: 'bytes=0-1' } }, null, 'a range request'],
  [`${O}/about`, { mode: 'navigate', method: 'POST' }, null, 'a POST navigation'],
  ['https://fonts.googleapis.com/css2?family=Fraunces', { destination: 'style', mode: 'cors' }, 'cdn', 'Google Fonts CSS'],
  ['https://fonts.gstatic.com/s/f.woff2', { destination: 'font', mode: 'cors' }, 'cdn', 'Google Fonts file'],
  ['https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', { destination: 'script' }, 'cdn', 'jsPDF'],
  ['https://unpkg.com/leaflet@1.9.4/dist/leaflet.js', { destination: 'script' }, 'cdn', 'Leaflet'],
  ['https://cdn.jsdelivr.net/npm/three@0.161.0/build/three.module.js', { destination: 'script', mode: 'cors' }, 'cdn', 'three.js'],
  ['https://tile.openstreetmap.org/3/1/2.png', { destination: 'image' }, null, 'a map tile'],
  ['https://a.tile.openstreetmap.org/3/1/2.png', { destination: 'image' }, null, 'a map tile (subdomain)'],
  ['https://nominatim.openstreetmap.org/search?q=x', { mode: 'cors' }, null, 'a geocoding call'],
  ['https://example.com/x.js', { destination: 'script' }, null, 'an unlisted host'],
];
for (const [url, o, want, label] of table) { const got = sandbox.classify(mk(url, o)); ok(got === want, `C ${label}: ${got}${got === want ? '' : ' (want ' + want + ')'}`); }

/* ---------- D ---------- */
let down = false, version = 'one'; const hits = [];
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const srv = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x'); hits.push(u.pathname + u.search);
  if (down) return q.socket.destroy();
  let p = u.pathname === '/' ? '/index.html' : u.pathname; if (!path.extname(p) && fs.existsSync(path.join(REPO, p + '.html'))) p += '.html';
  const f = path.join(REPO, p);
  if (u.pathname === '/__probe.html') { r.writeHead(200, { 'content-type': MIME['.html'] }); return r.end(`<!doctype html><title>probe</title><p id=v>${version}</p>`); }
  if (u.pathname === '/__probe.css') { r.writeHead(200, { 'content-type': 'text/css' }); return r.end(`/* ${version} */`); }
  if (u.pathname === '/hand-probe.js') { r.writeHead(200, { 'content-type': MIME['.js'], 'cache-control': 'max-age=3600' }); return r.end(`window.__probe = '${version}';`); }
  if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404, { 'content-type': 'text/plain' }); return r.end('nf'); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r);
}).listen(0);
await new Promise(r => srv.on('listening', r));
const base = `http://localhost:${srv.address().port}`;
const browser = await chromium.launch();
const ctx = await browser.newContext({ serviceWorkers: 'allow' });
await ctx.route(u => !/^http:\/\/localhost/.test(u.toString()), r => r.abort());
let page = await ctx.newPage();
const errors = []; page.on('pageerror', e => errors.push(e.message));
const cacheKeys = async () => page.evaluate(async () => { const o = {}; for (const k of await caches.keys()) { const c = await caches.open(k); o[k] = (await c.keys()).map(r => new URL(r.url).pathname + new URL(r.url).search); } return o; });
const settle = ms => page.waitForTimeout(ms);

// pwa.js must not register anywhere but production: localhost, here.
await page.goto(`${base}/about.html`, { waitUntil: 'load' }); await settle(800);
ok(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length) === 0, 'D1 pwa.js registers nothing on localhost (and so nothing on a deploy preview)');
const hostGate = read('pwa.js'); ok(/eva-maskalenko\.com/.test(hostGate) && /www\.eva-maskalenko\.com/.test(hostGate), 'D2 pwa.js is gated on the production host names');

// pre-existing caches: the app's own old version must go on activate, someone else's must stay.
await page.evaluate(async () => { await caches.open('em-pages-v0'); await caches.open('unrelated-cache'); });
await page.evaluate(async () => { const r = await navigator.serviceWorker.register('/sw.js', { scope: '/' }); await navigator.serviceWorker.ready; return r.scope; });
await page.reload({ waitUntil: 'load' }); await settle(800);
ok(await page.evaluate(() => !!navigator.serviceWorker.controller), 'D3 the worker controls the page after install (skipWaiting + claim)');
let ck = await cacheKeys();
ok(!('em-pages-v0' in ck) && 'unrelated-cache' in ck, 'D4 activate deletes old em-* caches and leaves others alone');
const coreName = Object.keys(ck).find(k => k.startsWith('em-core-'));
ok(coreName && ['/offline', '/tokens.css', '/offline-manifest.json'].every(p => ck[coreName].includes(p)), `D5 core (${coreName}) holds /offline, its styles and the manifest copy`);

// network-first
await page.goto(`${base}/__probe.html`, { waitUntil: 'load' }); await settle(500);
ok((await page.textContent('#v')) === 'one', 'D6 first visit served from the network');
version = 'two'; await page.goto(`${base}/__probe.html`, { waitUntil: 'load' });
ok((await page.textContent('#v')) === 'two', 'D7 a new deploy is seen at once: HTML is network-first, not stale while online');
await settle(400);
ck = await cacheKeys(); ok((ck[`em-pages-${CV}`] || []).includes('/__probe'), 'D8 the visited page is stored, under its clean path (/__probe.html is /__probe)');
await page.goto(`${base}/about.html`, { waitUntil: 'load' }); await settle(400);

// offline
down = true; version = 'three';
await page.goto(`${base}/__probe.html`, { waitUntil: 'load' });
ok((await page.textContent('#v')) === 'two', 'D9 offline: a visited page comes back from the cache (the last copy the network gave, "two")');
await page.goto(`${base}/about.html`, { waitUntil: 'load' }); ok(/Maskalenko/.test(await page.title()) && (await page.textContent('body')).length > 200, 'D10 offline: another visited page too');
await page.goto(`${base}/weave.html`, { waitUntil: 'load' });
ok(/offline/i.test(await page.title()) && /come back when you have signal/.test(await page.textContent('body')), 'D11 offline: a page never visited and not in core (/weave) gets /offline');
ok(await page.evaluate(() => getComputedStyle(document.body).backgroundColor) === 'rgb(6, 7, 7)', 'D12 the offline page renders in the site ground with the network down');
let threw = false; await page.goto(`${base}/artist-tracker.html`, { waitUntil: 'load' }).catch(() => { threw = true; });
ok(threw, 'D13 offline: artist-tracker is NOT served from anywhere (it always hits the network)');
down = false; await page.close(); page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));   // a fresh page: Chromium's error page keeps retrying

// never-cached
await page.goto(`${base}/artist-tracker.html`, { waitUntil: 'load' }); await settle(500);
await page.goto(`${base}/about.html?utm=1`, { waitUntil: 'load' }); await settle(500);
await page.goto(`${base}/.netlify/functions/designs`, { waitUntil: 'load' }).catch(() => {}); await settle(300);
await page.goto(`${base}/api/designs`, { waitUntil: 'load' }).catch(() => {}); await settle(300);
await page.goto(`${base}/?source=homescreen`, { waitUntil: 'load' }); await settle(500);
ck = await cacheKeys(); const all = Object.values(ck).flat();
ok(!all.some(p => /artist-tracker/.test(p)), 'D14 artist-tracker never stored');
ok(!all.some(p => /\?/.test(p) && !/source=homescreen/.test(p) && !/^\/favicon\.(svg|ico)\?v=\d+$/.test(p)), 'D15 no URL with a query string is stored, the versioned tab icons aside');
ok(!all.some(p => /\.netlify|\/api\//.test(p)), 'D16 functions (Netlify, and /api/ on Cloudflare) never stored');
ok((ck[`em-pages-${CV}`] || []).includes('/') && !(ck[`em-pages-${CV}`] || []).some(p => /homescreen/.test(p)), 'D17 the start_url is stored as "/" (one entry, no query)');

// stale-while-revalidate on an asset
await page.goto(`${base}/__probe.html`, { waitUntil: 'load' }); version = 'a';
const css = () => page.evaluate(async () => (await (await fetch('/__probe.css')).text())); // fetch() is not an asset destination: passes through
const link = async () => { await page.evaluate(() => { document.querySelectorAll('link[data-p]').forEach(l => l.remove()); const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/__probe.css'; l.dataset.p = 1; document.head.append(l); return new Promise(r => { l.onload = l.onerror = r; }); }); await settle(300);
  return page.evaluate(async (cv) => { const c = await caches.open(`em-assets-${cv}`); const r = await c.match('/__probe.css'); return r ? r.text() : null; }, CV); };
const s1 = await link(); version = 'b'; hits.length = 0;
await page.evaluate(() => new Promise(r => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/__probe.css'; l.onload = l.onerror = r; document.head.append(l); })); await settle(500);
const s2 = await page.evaluate(async (cv) => { const c = await caches.open(`em-assets-${cv}`); return (await c.match('/__probe.css')).text(); }, CV);
ok(/a/.test(s1) && /b/.test(s2), `D18 same-origin CSS is stale-while-revalidate (cached "${s1.trim()}", refreshed to "${s2.trim()}")`);
ok((await css()) === '/* b */', 'D19 fetch()ed data is network-first: online it is the network\'s answer');

// /hand's code is network-first: the first load after a deploy runs the new file, past an HTTP cache that says an hour
const handJs = () => page.evaluate(() => new Promise(r => { const s = document.createElement('script'); window.__probe = null; s.src = '/hand-probe.js'; s.onload = () => r(window.__probe); s.onerror = () => r('failed'); document.head.append(s); }));
// each load in a fresh document: within one, Chromium's memory cache answers a repeated script without asking the worker
const nextOpen = async () => { await page.goto(`${base}/__probe.html`, { waitUntil: 'load' }); };
version = 'h1'; await nextOpen(); const h1 = await handJs(); await settle(300); version = 'h2'; await nextOpen(); const h2 = await handJs(); await settle(300);
await nextOpen(); down = true; const h3 = await handJs(); down = false;
ok(h1 === 'h1' && h2 === 'h2' && h3 === 'h2', `D21 /hand's JS is network-first (${h1}, then ${h2} after a deploy, ${h3} offline from the saved copy)`);

ok(errors.length === 0, 'D20 no page errors' + (errors.length ? ': ' + errors[0] : ''));

/* A9: Chromium's own installability verdict (a secure context: localhost counts) */
const ip = await ctx.newPage(); await ip.goto(`${base}/index.html`, { waitUntil: 'load' }); await ip.waitForTimeout(800);
const cdp = await ctx.newCDPSession(ip); const m = await cdp.send('Page.getAppManifest'); const inst = await cdp.send('Page.getInstallabilityErrors');
ok(m.errors.length === 0 && /manifest\.webmanifest$/.test(m.url), `A9 Chromium parses the manifest from the page's <link> (${m.errors.length} errors)`);
ok(inst.installabilityErrors.length === 0, 'A10 Chromium reports no installability errors' + (inst.installabilityErrors.length ? ': ' + inst.installabilityErrors.map(e => e.errorId).join(', ') : ''));

await browser.close(); srv.close();
console.log(fails ? `\n${fails} FAILED` : '\nall checks passed'); process.exit(fails ? 1 : 0);
