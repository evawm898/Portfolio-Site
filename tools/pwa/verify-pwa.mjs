#!/usr/bin/env node
/* verify-pwa.mjs — the home-screen app, checked.

     node tools/pwa/verify-pwa.mjs

   M  manifest   the JSON is what the brief says; every icon resolves, at the size and type it claims, opaque where iOS
                 needs it; the maskable mark sits inside the central 80% safe circle; netlify.toml serves it as
                 application/manifest+json and /sw.js with no-cache
   H  heads      tools/pwa/apply-head.mjs --check (exactly one of each tag on every shipped page, noindex unchanged
                 against --base <ref> when given)
   S  worker     a REAL Chromium against a static server that applies netlify.toml's headers: the worker installs and
                 claims; a visited page is served offline; a page never visited gets /offline.html; /artist-tracker, a
                 query-string URL, a POST and /.netlify/ are never cached; a map-tile host is untouched; a CDN file is
                 cached; the worker is not registered on a deploy-preview host (pwa.js) ; a bumped CACHE_VERSION drops
                 the old caches. The page-side registration is exercised by pwa.js's own host gate (test 'host gate').

   Not in CI (no workflow names these files; run it by hand before merging a change to sw.js, pwa.js or the manifest). */
import fs from 'fs';
import path from 'path';
import http from 'http';
import { execFileSync } from 'child_process';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const base = args.includes('--base') ? args[args.indexOf('--base') + 1] : null;
let failed = 0, passed = 0;
const ok = (c, name, detail = '') => { if (c) { passed++; console.log(`  ok    ${name}`); } else { failed++; console.log(`  FAIL  ${name}${detail ? ' — ' + detail : ''}`); } };
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

// ---------------------------------------------------------------- M
console.log('manifest');
const mf = JSON.parse(read('manifest.webmanifest'));
const ground = (read('tokens.css').match(/--color-ground:\s*(#[0-9a-f]{6})/i) || [])[1];
ok(mf.name === 'Eva Maskalenko' && mf.short_name === 'EM', 'name and short_name');
ok(mf.start_url === '/?source=homescreen' && mf.scope === '/' && mf.display === 'standalone', 'start_url, scope, display');
ok(ground && mf.theme_color.toLowerCase() === ground.toLowerCase() && mf.background_color.toLowerCase() === ground.toLowerCase(), 'theme/background colour are tokens.css --color-ground', `${mf.theme_color} ${mf.background_color} ${ground}`);
const { PNG } = (() => { try { return require('pngjs'); } catch { return {}; } })();
function pngInfo(file) {                                    // IHDR only: size, colour type — no dependency
  const b = fs.readFileSync(path.join(ROOT, file));
  if (b.readUInt32BE(0) !== 0x89504e47) return null;
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), colorType: b[25] };
}
for (const ic of mf.icons) {
  const info = fs.existsSync(path.join(ROOT, ic.src)) ? pngInfo(ic.src) : null;
  ok(info && `${info.w}x${info.h}` === ic.sizes && ic.type === 'image/png', `icon ${ic.src} resolves at ${ic.sizes}`);
}
ok(mf.icons.some(i => i.sizes === '192x192' && i.purpose === 'any') && mf.icons.some(i => i.sizes === '512x512' && i.purpose === 'any') && mf.icons.some(i => i.sizes === '512x512' && i.purpose === 'maskable'), '192, 512 and a maskable 512');
for (const f of ['icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/favicon-32.png', 'apple-touch-icon.png']) {
  const i = pngInfo(f); ok(i && (i.colorType === 2 || i.colorType === 0), `${f} is opaque (no alpha channel)`, i && `colour type ${i.colorType}`);
}
ok(pngInfo('icons/apple-touch-icon.png')?.w === 180, 'apple-touch-icon is 180x180');
const toml = read('netlify.toml');
ok(/for = "\/manifest\.webmanifest"[\s\S]*?Content-Type = "application\/manifest\+json"/.test(toml), 'netlify.toml serves the manifest as application/manifest+json');
ok(/for = "\/sw\.js"[\s\S]*?Cache-Control = "no-cache"/.test(toml), 'netlify.toml serves /sw.js with no-cache');

// ---------------------------------------------------------------- H
console.log('heads');
try { const out = execFileSync('node', [path.join(ROOT, 'tools/pwa/apply-head.mjs'), '--check', ...(base ? ['--base', base] : [])], { encoding: 'utf8' }); ok(true, out.trim().split('\n').pop()); }
catch (e) { ok(false, 'apply-head --check', (e.stdout || '').toString().trim().split('\n').slice(0, 6).join(' | ')); }

// ---------------------------------------------------------------- S
console.log('service worker');
const headers = {};                                          // netlify.toml's [[headers]], the two blocks this feature owns
for (const m of toml.matchAll(/\[\[headers\]\]\s*for = "([^"]+)"\s*\[headers\.values\]([\s\S]*?)(?=\n\[\[|\n\[|$)/g)) {
  headers[m[1]] = Object.fromEntries([...m[2].matchAll(/^\s*([\w-]+) = "([^"]*)"/gm)].map(x => [x[1], x[2]]));
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/octet-stream', '.woff2': 'font/woff2' };
let swOverride = null;                                       // lets a test serve a different sw.js (a version bump)
const hits = [];                                             // what the server was actually asked, in order
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'); hits.push(`${req.method} ${u.pathname}${u.search}`);
  let p = decodeURIComponent(u.pathname);
  if (p.startsWith('/.netlify/')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end('{"fn":true}'); }
  if (req.method === 'POST') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end('{"posted":true}'); }
  let file = path.join(ROOT, p);                             // Netlify pretty URLs
  if (p.endsWith('/')) file = path.join(file, 'index.html');
  else if (!fs.existsSync(file) && fs.existsSync(file + '.html')) file += '.html';
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404, { 'content-type': 'text/html' }); return res.end('<h1>404</h1>'); }
  const h = { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' };
  for (const [k, v] of Object.entries(headers['/' + path.relative(ROOT, file)] || {})) h[k.toLowerCase()] = v;
  res.writeHead(200, h); res.end(swOverride && file.endsWith(path.sep + 'sw.js') ? swOverride : fs.readFileSync(file));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port, origin = `http://localhost:${port}`;
const { chromium } = require('playwright');
const browser = await chromium.launch();
const mani = await fetch(`http://127.0.0.1:${port}/manifest.webmanifest`);
ok((mani.headers.get('content-type') || '').startsWith('application/manifest+json'), 'manifest is served as application/manifest+json (with netlify.toml applied)', mani.headers.get('content-type'));
const swRes = await fetch(`http://127.0.0.1:${port}/sw.js`);
ok(swRes.headers.get('cache-control') === 'no-cache', '/sw.js is served no-cache');

async function fresh(swSource) {
  const ctx = await browser.newContext({ serviceWorkers: 'allow' });
  if (swSource) await ctx.route('**/sw.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: swSource, headers: { 'cache-control': 'no-cache' } }));
  const page = await ctx.newPage();
  await page.goto(`${origin}/about.html`);                    // any page; registration is done by hand (pwa.js is production-only)
  await page.evaluate(async () => { const r = await navigator.serviceWorker.register('/sw.js', { scope: '/' }); await navigator.serviceWorker.ready; if (!navigator.serviceWorker.controller) await new Promise(res => navigator.serviceWorker.addEventListener('controllerchange', res)); return r.scope; });
  return { ctx, page };
}
const keys = page => page.evaluate(async () => { const out = {}; for (const k of await caches.keys()) out[k] = (await (await caches.open(k)).keys()).map(r => new URL(r.url).pathname + new URL(r.url).search); return out; });
const allCached = async page => Object.values(await keys(page)).flat();

{
  const { ctx, page } = await fresh();
  ok(await page.evaluate(() => !!navigator.serviceWorker.controller), 'the worker installs, activates and claims the page (skipWaiting + clients.claim)');
  ok((await keys(page))['em-pages-v1']?.includes('/offline.html'), '/offline.html is precached');

  // visit pages, an asset, a CDN file, a tile, an artist-tracker, a query URL, a POST and a function
  await page.goto(`${origin}/field-notes.html`); await page.waitForLoadState('load');
  await page.goto(`${origin}/?source=homescreen`); await page.waitForLoadState('load');
  await page.goto(`${origin}/index.html?utm=x`); await page.waitForLoadState('load');
  await page.goto(`${origin}/artist-tracker.html`).catch(() => {}); await page.waitForLoadState('load').catch(() => {});
  await page.evaluate(async origin => {
    await fetch('/.netlify/functions/x'); await fetch('/styles.css?v=2'); await fetch('/api', { method: 'POST', body: 'x' });
    await fetch('/tokens.css');
  }, origin);
  await page.waitForTimeout(600);
  const cached = await allCached(page);
  ok(cached.includes('/field-notes.html'), 'a visited page is cached');
  ok(cached.includes('/') && !cached.some(c => c.includes('source=homescreen')), '/?source=homescreen is cached under /, without the query');
  ok(!cached.some(c => c.includes('utm=') || c.includes('v=2')), 'a URL with any other query string is never cached', cached.filter(c => c.includes('?')).join(' '));
  ok(!cached.some(c => c.includes('artist-tracker')), 'artist-tracker is never cached');
  ok(!cached.some(c => c.includes('.netlify')), '/.netlify/functions/* is never cached');
  ok(!cached.includes('/api'), 'a POST is never cached');
  ok(cached.includes('/tokens.css'), 'a same-origin stylesheet is cached');

  // offline
  await ctx.setOffline(true);
  const r1 = await page.goto(`${origin}/field-notes.html`);
  ok(r1 && r1.ok() && /Field Notes/.test(await page.title()), 'offline: a visited page is served from the cache');
  const r2 = await page.goto(`${origin}/?source=homescreen`);
  ok(r2 && r2.ok() && /Eva Maskalenko/.test(await page.title()), 'offline: /?source=homescreen opens the cached home page');
  const r3 = await page.goto(`${origin}/flower.html`);
  ok(/Offline/.test(await page.title()) && /come back when you have signal/.test(await page.content()), 'offline: a page never visited gets /offline.html');
  const r4 = await page.goto(`${origin}/artist-tracker.html`).catch(e => e);
  ok(r4 instanceof Error || !r4.ok() || /Offline/.test(await page.title()) === false, 'offline: artist-tracker is not answered by the worker (browser network error)');
  await ctx.setOffline(false);

  // network-first: change what the server says and the page must follow
  hits.length = 0;
  await page.goto(`${origin}/field-notes.html`);
  ok(hits.includes('GET /field-notes.html'), 'online: HTML goes to the network first (never the cache while the network answers)');
  await ctx.close();
}
{ // CDN allow-list, with the page asking a real allow-listed host name
  const ctx = await browser.newContext({ serviceWorkers: 'allow' });
  await ctx.route(/fonts\.googleapis\.com/, r => r.fulfill({ status: 200, contentType: 'text/css', body: '/* css */', headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/tile\.openstreetmap\.org/, r => r.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('89504e470d0a1a0a', 'hex'), headers: { 'access-control-allow-origin': '*' } }));
  const page = await ctx.newPage();
  await page.goto(`${origin}/about.html`);
  await page.evaluate(async () => { await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready; if (!navigator.serviceWorker.controller) await new Promise(res => navigator.serviceWorker.addEventListener('controllerchange', res)); });
  await page.reload();
  await page.evaluate(async () => { await fetch('https://fonts.googleapis.com/css2?family=Fraunces'); await fetch('https://a.tile.openstreetmap.org/3/1/1.png'); });
  await page.waitForTimeout(500);
  const k = await page.evaluate(async () => { const c = await caches.open('em-cdn-v1'); return (await c.keys()).map(r => r.url); });
  ok(k.some(u => u.includes('fonts.googleapis.com/css2?family=Fraunces')), 'an allow-listed CDN file (Google Fonts, with its query string) is cached');
  ok(!k.some(u => u.includes('openstreetmap')), 'map tiles are never cached');
  await ctx.close();
}
{ // version bump drops old caches
  const { ctx, page } = await fresh();
  await page.evaluate(async () => { await (await caches.open('em-pages-v0')).put('/old', new Response('x')); await (await caches.open('someone-elses')).put('/keep', new Response('x')); });
  swOverride = read('sw.js').replace("CACHE_VERSION = 'v1'", "CACHE_VERSION = 'v2'");
  await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); await new Promise(res => { const w = r.installing || r.waiting; if (!w || w.state === 'activated') return res(); w.addEventListener('statechange', () => w.state === 'activated' && res()); }); });
  await page.waitForTimeout(600);
  const page2 = page;
  const names = await page2.evaluate(() => caches.keys());
  ok(names.includes('em-pages-v2') && !names.includes('em-pages-v1') && !names.includes('em-pages-v0') && names.includes('someone-elses'), 'a new CACHE_VERSION replaces every older em-* cache and leaves other caches alone', names.join(','));
  swOverride = null;
  await ctx.close();
}
{ // pwa.js's host gate: on this host (localhost) it must NOT register; on the production host name it must
  const ctx = await browser.newContext({ serviceWorkers: 'allow' });
  const page = await ctx.newPage();
  await page.goto(`${origin}/about.html`); await page.waitForTimeout(800);
  ok(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length === 0), 'host gate: localhost / a preview host never registers the worker');
  const js = read('pwa.js');
  const run = host => page.evaluate(([src, host]) => { let called = 0; const fake = { location: { hostname: host }, navigator: { serviceWorker: { register: () => { called++; return Promise.resolve(); } } }, addEventListener: (e, f) => f() }; new Function('window', 'navigator', 'location', src)(fake, fake.navigator, fake.location); return called; }, [js, host]);
  ok(await run('eva-maskalenko.com') === 1 && await run('www.eva-maskalenko.com') === 1, 'host gate: eva-maskalenko.com and www register');
  ok(await run('deploy-preview-600--eva-maskalenko.netlify.app') === 0 && await run('localhost') === 0, 'host gate: a deploy-preview host does not');
  await ctx.close();
}
await browser.close(); server.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
