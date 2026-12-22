#!/usr/bin/env node
/* verify-offline.mjs — the offline pre-cache, end to end, in Chromium. Not in CI (it needs a browser and a few minutes).

     NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g) node tools/pwa/verify-offline.mjs [--only <regex>] [--keep-going]

   A local server plays Netlify (clean URLs: /about serves about.html, and /about.html is a 301 to /about, the
   harder of the two behaviours Netlify can have) and can be taken DOWN. CDN requests (jsDelivr, cdnjs, Google
   Fonts) are answered from copies Node fetched once into tools/.cache/offline-cdn/, so the run is hermetic and
   "offline" means offline for them too. pwa.js registers nothing off production, so the test registers /sw.js.

   O1  core       a fresh profile, one visit to /: the worker installs and saves core (manifest's core list, every
                  entry); one failing CDN entry does not fail the install.
   O2  offline    with the server down: /, /about, /field-notes come back; an unvisited tool page is /offline,
                  listing the pages that are saved, each a link.
   O3  the control  appears in the footer only under a controlling worker; "Save site for offline" saves every entry of
                  `full` with progress ("Saving… n/m"), ends at "Saved ✓ · <size> · <date>"; light pages get the light
                  variant; the persist() request is made.
   O4  every page with the server down: EVERY page in the manifest loads (not /offline), with no failed request,
                  no HTTP error and no page error. The few requests that cannot work offline by design (Netlify
                  functions, map tiles, query-string previews) are listed and must be on ALLOWED.
   O5  limits     offline: /flower's Save button is disabled with "Needs connection"; /cards' font list says it shows
                  saved fonts only.
   O6  redeploy   one changed file and a new manifest: the quiet refresh refetches exactly that file (and the
                  manifest), copies the rest, deletes the old em-offline-* cache; status goes back to saved.
   O7  remove     "Remove offline copy" deletes the full copy; core stays. */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const CDN_DIR = path.join(REPO, 'tools/.cache/offline-cdn');
const args = process.argv.slice(2);
const ONLY = args.includes('--only') ? new RegExp(args[args.indexOf('--only') + 1]) : null;

let fails = 0; const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) fails++; return c; };
const manifest = JSON.parse(fs.readFileSync(path.join(REPO, 'offline-manifest.json'), 'utf8'));
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
/* Requests that cannot work offline, by design, with the reason. Anything else failing is a defect. */
const ALLOWED = [
  [/\/\.netlify\/functions\//, 'a Netlify function (the flower gallery, the gauge reader): needs the server'],
  [/\/api\/designs/, 'the flower gallery endpoint (a Pages Function on Cloudflare): needs the server'],
  [/tile\.openstreetmap\.org|nominatim/, 'map tiles and geocoding: never cached'],
  [/^http:\/\/localhost:\d+\/[^?]*\?(?!source=homescreen)/, 'a same-origin URL with a query string (preview iframes, ?load=): never cached'],
  [/\.(mp4|webm|mov|mp3|wav|ogg|m4a)$/, 'video and audio: fetched in byte ranges, never saved'],
  [/onrender\.com/, "the gauge reader's analysis server: needs the network"],
];

/* ---------- the server ---------- */
let down = false; const hits = []; const overlay = new Map();
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.webmanifest': 'application/manifest+json', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.txt': 'text/plain', '.csv': 'text/csv' };
const srv = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x'); hits.push(u.pathname);
  if (down) return q.socket.destroy();
  let p = decodeURIComponent(u.pathname);
  if (overlay.has(p)) { const o = overlay.get(p); r.writeHead(200, { 'content-type': o.type, 'cache-control': 'no-cache' }); return r.end(o.body); }
  if (/\.html$/.test(p) && p !== '/index.html') { r.writeHead(301, { location: p.replace(/\.html$/, '') + u.search }); return r.end(); }
  if (p === '/' || p.endsWith('/')) p += 'index.html';
  else if (!path.extname(p) && fs.existsSync(path.join(REPO, p + '.html'))) p += '.html';
  const f = path.join(REPO, p);
  if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404, { 'content-type': 'text/plain' }); return r.end('nf'); }
  r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' }); fs.createReadStream(f).pipe(r);
}).listen(0);
await new Promise(r => srv.on('listening', r));
const base = `http://localhost:${srv.address().port}`;

/* ---------- CDN copies ---------- */
fs.mkdirSync(CDN_DIR, { recursive: true });
const cdnFile = url => path.join(CDN_DIR, Buffer.from(url).toString('base64url').slice(0, 180));
const failCdn = new Set();
async function cdnBody(url) {
  const f = cdnFile(url);
  if (fs.existsSync(f + '.json')) return { meta: JSON.parse(fs.readFileSync(f + '.json', 'utf8')), body: fs.readFileSync(f) };
  const res = await fetch(url, { headers: { 'user-agent': UA } });
  const body = Buffer.from(await res.arrayBuffer());
  const meta = { status: res.status, type: res.headers.get('content-type') || 'application/octet-stream' };
  fs.writeFileSync(f, body); fs.writeFileSync(f + '.json', JSON.stringify(meta));
  return { meta, body };
}

const browser = await chromium.launch();
const ctx = await browser.newContext({ serviceWorkers: 'allow', userAgent: UA });
await ctx.route(u => !u.toString().startsWith(base), async route => {
  const url = route.request().url(), host = new URL(url).hostname;
  if (down || !/^(cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com)$/.test(host) || failCdn.has(url)) return route.abort();
  try { const { meta, body } = await cdnBody(url); return route.fulfill({ status: meta.status, body, headers: { 'content-type': meta.type, 'access-control-allow-origin': '*' } }); }
  catch { return route.abort(); }
});

const sw = () => ctx.serviceWorkers()[0];
const metaOf = (page, which) => page.evaluate(async w => { const r = await (await caches.open('em-meta')).match('/__meta/' + w); return r ? r.json() : null; }, which);
const waitFor = async (fn, ms = 120000, step = 250) => { const t = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) return null; await new Promise(r => setTimeout(r, step)); } };
const offlineControl = page => page.evaluate(() => { const b = document.querySelector('footer .em-off'); return b ? { text: b.textContent, light: b.classList.contains('em-off--light') } : null; });

/* ---------- O1 core ---------- */
const coreCdn = manifest.core.entries.find(e => e.type === 'fontcss' || e.type === 'cdn');
if (coreCdn) failCdn.add(coreCdn.url);                          // one core CDN entry fails at install
let page = await ctx.newPage();
const errs = []; const watch = p => p.on('pageerror', e => errs.push(`${p.url()}: ${e.message}`));
watch(page);
await page.goto(`${base}/`, { waitUntil: 'load' });
ok(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length === 0), 'O1a pwa.js registers nothing on localhost; the test registers /sw.js itself');
ok((await offlineControl(page)) === null, 'O1b no worker, no control in the footer');
await page.evaluate(async () => { await navigator.serviceWorker.register('/sw.js', { scope: '/' }); await navigator.serviceWorker.ready; });
await page.reload({ waitUntil: 'load' });
ok(await waitFor(() => page.evaluate(() => !!navigator.serviceWorker.controller), 15000), 'O1c the worker installs and controls the page');
const core = await waitFor(() => metaOf(page, 'core'), 60000);
ok(core && core.version === manifest.version, `O1d core saved at the manifest's version (${core && core.version})`);
ok(core && core.count === manifest.core.entries.length - (coreCdn ? 1 : 0) && (!coreCdn || core.failed.includes(coreCdn.url)),
  `O1e every core entry saved but the one CDN entry made to fail (${core && core.count}/${manifest.core.entries.length}; failed: ${core && core.failed.join(', ')}); the install still succeeded`);
failCdn.clear();
const keys = await page.evaluate(async () => (await caches.keys()));
ok(keys.some(k => k === 'em-core-' + manifest.version) && !keys.some(k => k.startsWith('em-offline-')), `O1f caches: ${keys.join(', ')}`);

/* ---------- O2 offline, core only ---------- */
down = true; await ctx.setOffline(true);         // the server gone AND navigator.onLine false, as in airplane mode
for (const p of ['/', '/about', '/field-notes']) {
  const pg = await ctx.newPage(); watch(pg);
  await pg.goto(base + p, { waitUntil: 'load' }).catch(() => {});
  const t = await pg.title();
  ok(!/^Offline/.test(t) && /Maskalenko/.test(t), `O2a offline, core: ${p} comes back ("${t}")`);
  await pg.close();
}
{
  const pg = await ctx.newPage(); watch(pg);
  await pg.goto(`${base}/weave`, { waitUntil: 'load' }).catch(() => {});
  await pg.waitForSelector('#savedList li', { timeout: 5000 }).catch(() => {});
  const r = await pg.evaluate(() => ({ title: document.title, links: [...document.querySelectorAll('#savedList a')].map(a => a.getAttribute('href')), font: getComputedStyle(document.body).backgroundColor }));
  ok(/^Offline/.test(r.title), `O2b offline: an unvisited tool page (/weave) gets /offline (${r.title})`);
  ok(['/', '/about', '/field-notes'].every(h => r.links.includes(h)) && !r.links.includes('/weave') && !r.links.includes('/offline'), `O2c /offline lists the saved pages as links: ${r.links.join(' ')}`);
  ok(r.font === 'rgb(6, 7, 7)', 'O2d /offline is styled with the network down');
  await pg.close();
}
down = false; await ctx.setOffline(false);

/* ---------- O3 the control ---------- */
await page.goto(`${base}/`, { waitUntil: 'load' });
const ctl = await waitFor(() => offlineControl(page), 10000);
ok(ctl && /Save site for offline/.test(ctl.text) && !ctl.light, `O3a the footer control: "${ctl && ctl.text}"`);
await page.evaluate(() => { window.__seen = []; new MutationObserver(() => { const b = document.querySelector('.em-off'); if (b) window.__seen.push(b.textContent); }).observe(document.querySelector('footer'), { subtree: true, childList: true, characterData: true });
  window.__persist = 0; if (navigator.storage && navigator.storage.persist) { const o = navigator.storage.persist.bind(navigator.storage); navigator.storage.persist = () => { window.__persist++; return o(); }; } });
const t0 = Date.now();
await page.click('.em-off button[data-act="save"]');
const saved = await waitFor(async () => { const c = await offlineControl(page); return c && /Saved ✓/.test(c.text) ? c : null; }, 300000, 500);
const secs = ((Date.now() - t0) / 1000).toFixed(1);
ok(saved, `O3b the save ends at "${saved && saved.text}" (${secs} s)`);
const seen = await page.evaluate(() => window.__seen);
ok(seen.some(s => /Saving… \d+\/\d+/.test(s)), `O3c progress was shown (${seen.filter(s => /Saving/.test(s)).slice(-1)[0] || 'none'})`);
ok(await page.evaluate(() => window.__persist) === 1, 'O3d the browser was asked for persistent storage');
const full = await metaOf(page, 'full');
ok(full && full.complete && full.count === manifest.full.entries.length && full.version === manifest.version,
  `O3e every full entry saved: ${full && full.count}/${manifest.full.entries.length}${full && full.failed.length ? ' failed: ' + full.failed.slice(0, 5).join(', ') : ''}`);
{ const pg = await ctx.newPage(); await pg.goto(`${base}/cards`, { waitUntil: 'load' }); const c = await waitFor(() => offlineControl(pg), 10000); ok(c && c.light, `O3f a light page (/cards) gets the light control: "${c && c.text}"`); await pg.close(); }

/* ---------- O4 every page offline ---------- */
down = true; await ctx.setOffline(true);
const pages = [...manifest.core.entries, ...manifest.full.entries].filter(e => e.type === 'page' && (!ONLY || ONLY.test(e.url)));
const allowedSeen = new Map(); let pageFails = 0;
for (const e of pages) {
  const pg = await ctx.newPage(); const bad = [], pe = [];
  pg.on('pageerror', x => pe.push(x.message));
  pg.on('requestfailed', rq => { const u = rq.url(); if (u.startsWith('data:') || u.startsWith('blob:')) return; const a = ALLOWED.find(([re]) => re.test(u)); if (a) { allowedSeen.set(a[1], (allowedSeen.get(a[1]) || 0) + 1); return; } bad.push(`failed ${u.replace(base, '')} (${rq.failure() && rq.failure().errorText})`); });
  pg.on('response', rs => { if (rs.status() >= 400) bad.push(`HTTP ${rs.status()} ${rs.url().replace(base, '')}`); });
  await pg.goto(base + e.url, { waitUntil: 'load', timeout: 60000 }).catch(x => bad.push('goto: ' + x.message.split('\n')[0]));
  await pg.waitForTimeout(1500);
  const title = await pg.title().catch(() => '?');
  const isOffline = /^Offline/.test(title) && e.url !== '/offline';
  const good = !isOffline && !bad.length && !pe.length;
  if (!good) pageFails++;
  ok(good, `O4 offline ${e.url} — "${title}"${isOffline ? ' (the OFFLINE page)' : ''}${bad.length ? '\n       ' + [...new Set(bad)].slice(0, 8).join('\n       ') : ''}${pe.length ? '\n       pageerror: ' + pe.slice(0, 3).join(' | ') : ''}`);
  await pg.close();
}
console.log(`     ${pages.length - pageFails}/${pages.length} pages clean offline; by-design failures seen: ${[...allowedSeen].map(([k, n]) => `${n}× ${k}`).join('; ') || 'none'}`);

/* ---------- O5 limits ---------- */
{
  const pg = await ctx.newPage(); await pg.goto(`${base}/flower`, { waitUntil: 'load' }).catch(() => {});
  const r = await pg.evaluate(() => { const b = document.getElementById('saveDesign'); return b && { disabled: b.disabled, note: b.nextElementSibling && b.nextElementSibling.textContent }; });
  ok(r && r.disabled && r.note === 'Needs connection', `O5a /flower offline: Save is disabled with "${r && r.note}"`);
  await pg.close();
  const pc = await ctx.newPage(); await pc.goto(`${base}/cards`, { waitUntil: 'load' }).catch(() => {});
  await pc.waitForTimeout(800);
  const c = await pc.evaluate(() => (document.getElementById('fontCount') || {}).textContent || '');
  ok(/only fonts already saved on this device/.test(c), `O5b /cards offline: the font list says "${c.trim()}"`);
  await pc.close();
}
down = false; await ctx.setOffline(false);

/* ---------- O6 one changed file ---------- */
const target = manifest.full.entries.find(e => e.type === 'asset' && /\.css$/.test(e.url));
const body = fs.readFileSync(path.join(REPO, target.url.slice(1)), 'utf8') + '\n/* redeploy */\n';
const m2 = JSON.parse(JSON.stringify(manifest)); m2.version = 'test' + Date.now().toString(36).slice(-6);
m2.full.entries.find(e => e.url === target.url).hash = 'changed000000000';
overlay.set(target.url, { type: 'text/css', body }); overlay.set('/offline-manifest.json', { type: 'application/json', body: JSON.stringify(m2) });
hits.length = 0;
await page.evaluate(() => navigator.serviceWorker.controller.postMessage({ type: 'status', force: true }));
const re = await waitFor(async () => { const f = await metaOf(page, 'full'); return f && f.version === m2.version && f.complete ? f : null; }, 120000, 500);
ok(re, `O6a a new manifest seen while online is synced quietly (full copy now at ${re && re.version})`);
const fetched = hits.filter(h => h !== '/offline-manifest.json' && h !== '/sw.js');
ok(fetched.length === 1 && fetched[0] === target.url, `O6b only the changed file was refetched: ${fetched.join(', ') || 'nothing'} (${hits.length} requests in all)`);
const keys2 = await page.evaluate(async () => caches.keys());
ok(keys2.includes('em-offline-' + m2.version) && !keys2.includes('em-offline-' + manifest.version) && keys2.includes('em-core-' + m2.version), `O6c the old copy is replaced, not duplicated: ${keys2.filter(k => /core|offline/.test(k)).join(', ')}`);
const stored = await page.evaluate(async ([u, v]) => { const r = await (await caches.open('em-offline-' + v)).match(u); return r ? r.text() : ''; }, [target.url, m2.version]);
ok(/redeploy/.test(stored), 'O6d the saved copy of the changed file is the new one');
await page.reload({ waitUntil: 'load' });
const ctl2 = await waitFor(async () => { const c = await offlineControl(page); return c && /Saved ✓/.test(c.text) ? c : null; }, 10000);
ok(ctl2, `O6e the control says saved again: "${ctl2 && ctl2.text}"`);

/* ---------- O7 remove ---------- */
await page.click('.em-off button[data-act="clear"]');
const cleared = await waitFor(async () => { const c = await offlineControl(page); return c && /Save site for offline/.test(c.text) ? c : null; }, 15000);
const keys3 = await page.evaluate(async () => caches.keys());
ok(cleared && !keys3.some(k => k.startsWith('em-offline-')) && keys3.some(k => k.startsWith('em-core-')), `O7 "Remove offline copy" deletes the full copy and keeps core: ${keys3.join(', ')}`);

ok(errs.length === 0, 'no page errors on the test pages' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
await browser.close(); srv.close();
console.log(fails ? `\n${fails} FAILED` : '\nall checks passed'); process.exit(fails ? 1 : 0);
