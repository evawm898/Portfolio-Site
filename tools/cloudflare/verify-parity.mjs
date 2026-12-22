#!/usr/bin/env node
/* verify-parity.mjs — Cloudflare Pages and Netlify serve the same site from the same main.

     node tools/cloudflare/verify-parity.mjs        exit 1 on any difference (CI: cloudflare-gate.yml)

   P1  every header rule in netlify.toml is in _headers, and _headers holds nothing netlify.toml does not.
       The ONE declared gap is Content-Type (see _headers): both files are read by Netlify, and what Netlify does with a
       header set in both is not documented.
   P2  every redirect in netlify.toml (a 3xx) is in _redirects with the same status, and _redirects holds nothing else.
       A rewrite (status 200) is Netlify-only and must NOT be in _redirects: Cloudflare cannot rewrite to a function.
   P3  the files Cloudflare reads obey its limits: _headers <= 100 rules, _redirects <= 2,000, no "!" force flag.
   P4  no tracked file is over Cloudflare's 25 MiB per-file limit; this gate fails at 24 MiB so there is a month of warning,
       warns from 22 MiB, and the whole site is under the 20,000-file limit.
   P5  the gallery endpoint: the page and the gallery list both call /api/designs, netlify.toml rewrites it to the function,
       the Pages Function exists and is the only Function, _routes.json sends only /api/* to it, and the service worker never
       caches /api/.
   P6  a 404.html exists (Cloudflare Pages answers EVERY unknown path with the home page, status 200, without one) and is noindex.
   P7  the committed gallery seed is what make-seed.mjs makes of the committed export.
   P8  the KV binding name the Function reads is the one docs/cloudflare-move.md tells Eva to create. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (f) => fs.readFileSync(path.join(REPO, f), 'utf8');
let failed = 0, passed = 0;
const ok = (c, m) => { if (c) passed++; else { failed++; console.error('  FAIL ' + m); } };
const warn = (m) => console.warn('  warn ' + m);

/* ---- parse netlify.toml: only the two shapes it uses, [[headers]] and [[redirects]] ---- */
function parseToml(src) {
  const headers = [], redirects = []; let cur = null, inValues = false;
  for (const raw of src.split('\n')) {
    const line = raw.replace(/\s+#.*$/, '').trim();
    if (!line || line.startsWith('#')) continue;
    if (line === '[[headers]]') { cur = { for: null, values: {} }; headers.push(cur); inValues = false; continue; }
    if (line === '[[redirects]]') { cur = {}; redirects.push(cur); inValues = false; continue; }
    if (line === '[headers.values]') { inValues = true; continue; }
    if (line.startsWith('[')) { cur = null; inValues = false; continue; }
    const m = line.match(/^([A-Za-z0-9_-]+)\s*=\s*(.+)$/);
    if (!m || !cur) continue;
    let v = m[2].trim();
    v = /^".*"$/.test(v) ? v.slice(1, -1) : /^\d+$/.test(v) ? Number(v) : v === 'true' ? true : v === 'false' ? false : v;
    if (inValues) cur.values[m[1]] = v; else cur[m[1]] = v;
  }
  return { headers, redirects };
}
const toml = parseToml(read('netlify.toml'));

/* ---- P1 ---- */
const HEADER_GAPS = new Set(['content-type']);   // declared in _headers's own comment
const fileHeaders = []; { let path0 = null;
  for (const raw of read('_headers').split('\n')) {
    if (!raw.trim() || raw.trim().startsWith('#')) continue;
    if (/^\S/.test(raw)) { path0 = raw.trim(); continue; }
    const m = raw.trim().match(/^([^:]+):\s*(.*)$/); if (m && path0) fileHeaders.push([path0, m[1].trim().toLowerCase(), m[2].trim()]);
  } }
const tomlHeaders = toml.headers.flatMap((h) => Object.entries(h.values).map(([k, v]) => [h.for, k.toLowerCase(), String(v)]));
const key = (t) => t.join('\u0000');
const fileSet = new Set(fileHeaders.map(key));
for (const t of tomlHeaders) {
  if (HEADER_GAPS.has(t[1])) { ok(!fileSet.has(key(t)), `_headers must NOT repeat ${t[1]} for ${t[0]} (the declared gap)`); continue; }
  ok(fileSet.has(key(t)), `netlify.toml sets ${t[1]}: ${t[2]} on ${t[0]}; _headers does not`);
}
const tomlSet = new Set(tomlHeaders.map(key));
for (const f of fileHeaders) ok(tomlSet.has(key(f)), `_headers sets ${f[1]}: ${f[2]} on ${f[0]}; netlify.toml does not`);
ok(tomlHeaders.length > 0 && fileHeaders.length > 0, 'both header sources were parsed (not empty)');

/* ---- P2 ---- */
const fileRedirects = read('_redirects').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => l.split(/\s+/));
const tomlRedirects = toml.redirects;
for (const r of tomlRedirects) {
  if (r.status >= 300 && r.status < 400) ok(fileRedirects.some(([f, t, s]) => f === r.from && t === r.to && Number(s) === r.status), `netlify.toml redirects ${r.from} -> ${r.to} (${r.status}); _redirects does not`);
  else ok(!fileRedirects.some(([f]) => f === r.from), `${r.from} is a Netlify rewrite (status ${r.status}) and must not be in _redirects`);
}
for (const [f, t, s] of fileRedirects) ok(tomlRedirects.some((r) => r.from === f && r.to === t && r.status === Number(s)), `_redirects has ${f} ${t} ${s}; netlify.toml does not`);
ok(tomlRedirects.some((r) => r.from === '/lab') && tomlRedirects.some((r) => r.from === '/lab.html'), 'the /lab redirects are present');

/* ---- P3 ---- */
ok(fileHeaders.length <= 100 && new Set(fileHeaders.map((h) => h[0])).size <= 100, '_headers is under 100 rules');
ok(fileRedirects.length <= 2000, '_redirects is under 2,000 rules');
ok(!fileRedirects.some((r) => r.some((x) => x.endsWith('!'))), '_redirects uses no "!" force flag (invalid on Cloudflare, and unneeded: Cloudflare redirects always win)');
ok(fileRedirects.every((r) => r.length === 3 && /^\//.test(r[0])), '_redirects lines are "source destination status"');

/* ---- P4 ---- */
const MiB = 1024 * 1024;
const tracked = execFileSync('git', ['ls-files', '-z'], { cwd: REPO, encoding: 'utf8', maxBuffer: 1 << 28 }).split('\0').filter(Boolean);
let biggest = ['', 0];
for (const f of tracked) { try { const s = fs.statSync(path.join(REPO, f)).size; if (s > biggest[1]) biggest = [f, s]; if (s >= 22 * MiB && s < 24 * MiB) warn(`${f} is ${(s / MiB).toFixed(2)} MiB; Cloudflare Pages refuses a deploy with a file over 25 MiB`); ok(s < 24 * MiB, `${f} is ${(s / MiB).toFixed(2)} MiB, past the 24 MiB this gate allows (Cloudflare's per-file limit is 25 MiB)`); } catch { /* deleted in the working tree */ } }
ok(tracked.length < 20000, `${tracked.length} files, under Cloudflare's 20,000 per deployment`);
if (tracked.length > 18000) warn(`${tracked.length} files; the limit is 20,000`);
console.log(`largest tracked file: ${biggest[0]} ${(biggest[1] / MiB).toFixed(2)} MiB of 25; ${tracked.length} files of 20,000`);

/* ---- P5 ---- */
ok(/const DESIGNS_ENDPOINT = '\/api\/designs';/.test(read('flower.js')), "flower.js calls '/api/designs'");
ok(/const ENDPOINT = '\/api\/designs';/.test(read('flower-saved.js')), "flower-saved.js calls '/api/designs'");
ok(!/\/\.netlify\/functions\/designs['"`]/.test(read('flower.js') + read('flower-saved.js')), 'no page calls the Netlify function path directly');
ok(tomlRedirects.some((r) => r.from === '/api/designs' && r.to === '/.netlify/functions/designs' && r.status === 200 && r.force === true), 'netlify.toml rewrites /api/designs to the Netlify function (200, forced)');
ok(fs.existsSync(path.join(REPO, 'functions/api/designs.js')), 'the Pages Function exists');
const fnFiles = []; (function walk(d) { for (const e of fs.readdirSync(path.join(REPO, d), { withFileTypes: true })) e.isDirectory() ? walk(d + '/' + e.name) : fnFiles.push(d + '/' + e.name); })('functions');
eq(fnFiles, ['functions/api/designs.js'], 'functions/ holds only the one Function');
function eq(a, b, m) { ok(JSON.stringify(a) === JSON.stringify(b), `${m}: ${JSON.stringify(a)}`); }
const routes = JSON.parse(read('_routes.json'));
eq(routes, { version: 1, include: ['/api/*'], exclude: [] }, '_routes.json sends only /api/* to Functions (static requests stay unlimited and free)');
const sw = read('sw.js');
ok(/NEVER_SAME_ORIGIN = \[\/\^\\\/api\\\//.test(sw), 'sw.js never caches /api/');
ok(/^import \{ handleDesigns/m.test(read('functions/api/designs.js')) && /^import \{ handleDesigns/m.test(read('netlify/functions/designs.mjs')), 'both adapters call the one shared core');

/* ---- P6 ---- */
ok(fs.existsSync(path.join(REPO, '404.html')), '404.html exists');
ok(/<meta name="robots" content="[^"]*noindex/.test(read('404.html')), '404.html is noindex');

/* ---- P7 ---- */
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'seed-'));
  execFileSync('node', ['tools/cloudflare/make-seed.mjs', 'tools/cloudflare/flower-designs-2026-12-21.json', '--out', tmp], { cwd: REPO, stdio: 'pipe' });
  for (const f of ['kv-bulk.json', 'index.value.json']) ok(fs.readFileSync(path.join(tmp, f), 'utf8') === read('tools/cloudflare/seed/' + f), `tools/cloudflare/seed/${f} is what make-seed.mjs makes of the export`);
  const exp = JSON.parse(read('tools/cloudflare/flower-designs-2026-12-21.json')).designs;
  eq(JSON.parse(read('tools/cloudflare/seed/index.value.json')).map((d) => d.id), exp.map((d) => d.id), 'the seed holds every design of the export, in order');
  ok(exp.length === 7, 'the export holds 7 designs');
}

/* ---- P8 ---- */
const binding = (read('functions/api/designs.js').match(/env\.([A-Z_]+)/) || [])[1];
ok(binding === 'FLOWER_DESIGNS', `the Function reads env.${binding}`);
ok(fs.existsSync(path.join(REPO, 'docs/cloudflare-move.md')) && read('docs/cloudflare-move.md').includes('FLOWER_DESIGNS'), 'docs/cloudflare-move.md names the binding FLOWER_DESIGNS');

console.log(failed ? `\nFAILED: ${failed} of ${passed + failed} checks` : `\nPASS: ${passed} checks`);
process.exit(failed ? 1 : 0);
