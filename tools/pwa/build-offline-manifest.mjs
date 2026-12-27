#!/usr/bin/env node
/* build-offline-manifest.mjs — what the service worker saves for offline, read off the repo. GENERATED, never hand-kept.

     node tools/pwa/build-offline-manifest.mjs            write /offline-manifest.json (and tools/pwa/cdn-cache.json,
                                                          and hand-build.js's code fingerprint)
     node tools/pwa/build-offline-manifest.mjs --check    exit 1 if the committed manifest is not what the repo gives
                                                          (CI: .github/workflows/offline-manifest.yml). Needs no network
                                                          unless a NEW CDN URL appeared; then it fails and says so.
     node tools/pwa/build-offline-manifest.mjs --list     print every entry with its size and who referenced it

   TWO LISTS
     core   precached when the worker installs: the front door (index, about, field-notes, workshop, offline.html), everything
            those four pages load, the web manifest and its icons, and this manifest itself is fetched separately.
            Kept under CORE_BUDGET; images over CORE_IMAGE_MAX move to `full` (they are not needed for the page to be
            itself, only to be complete).
            Audio and video are never listed: browsers fetch them in byte ranges, which the worker does not serve.
     full   fetched when the visitor taps "Save site for offline": every other DEPLOYED page (apply-head.mjs's list:
            every .html outside verify-site-palette.mjs's NOT_DEPLOYED, so hidden noindex pages are in) less
            artist-tracker, plus every same-origin file those pages reference and the pinned CDN files they load.

   HOW A REFERENCE IS FOUND (static, per page, transitively)
     HTML    every quoted string that is a path to an existing deployed file (src=, href=, data-*, importmap values,
             inline scripts), srcset lists, <style>/style= CSS; the page's import map is kept for its modules.
     CSS     url(...) and @import.
     JS      import / export-from / import() specifiers (bare ones through the page's import map) and every string
             literal that is a path to an existing file, tried against the module's own folder, the page's folder and
             the site root. A template string `folder/${x}.ext` names every file of that folder with that ending;
             any other template string with ${...} cannot be resolved and is not.
     CDN     https URLs on cdn.jsdelivr.net, unpkg.com, cdnjs.cloudflare.com (files) and fonts.googleapis.com (css).
             A CDN module's own imports are read from the network ONCE and kept in tools/pwa/cdn-cache.json, keyed by
             the pinned URL (pinned URLs do not change), so --check is offline. Google Fonts CSS is UA-dependent: the
             manifest lists the CSS and marks it `fontcss`; the worker fetches it with the visitor's own browser and
             saves the latin / latin-ext files it names. The cache records the file sizes for the byte totals here.
   Pages are listed under their clean URL (/about for about.html, / for index.html), the URL Netlify serves.

   HASHES  each entry: sha256 of its bytes, 16 hex; CDN entries: the bytes the cache recorded; a fontcss entry: the URL.
           version: sha256 over every "url hash" line, 12 hex. A content change anywhere in a deployed file moves it. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { NOT_DEPLOYED } from '../verify-site-palette.mjs';
import { deployed, ICON_LINKS } from './apply-head.mjs';
import { BUILD_FILE, committedBuild, renderBuild } from '../hand-build-file.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = path.join(REPO, 'offline-manifest.json');
const CDN_CACHE = path.join(REPO, 'tools/pwa/cdn-cache.json');
const args = process.argv.slice(2);
const CHECK = args.includes('--check'), LIST = args.includes('--list');

export const CORE_PAGES = ['index.html', 'about.html', 'field-notes.html', 'workshop.html', 'offline.html'];
export const NEVER = [/^artist-tracker\.html$/, /^offline-manifest\.json$/, /^sw\.js$/,
  /^404\.html$/,   // the host's not-found page (Cloudflare Pages needs one, or it answers every unknown path with the home page): never a saved page
  /\.(mp4|webm|mov|mp3|wav|ogg|m4a)$/];   // media is fetched by RANGE requests, which the worker never answers: saving it would buy nothing
const CORE_BUDGET = 1.5 * 1024 * 1024;
const CORE_IMAGE_MAX = 60 * 1024;
const CDN_HOSTS = ['cdn.jsdelivr.net', 'unpkg.com', 'cdnjs.cloudflare.com', 'fonts.googleapis.com'];
const EXT = 'css|js|mjs|json|ya?ml|svg|png|jpe?g|webp|gif|avif|ico|woff2?|ttf|otf|glb|gltf|bin|wasm|webmanifest|txt|csv|wif|stl|obj|mp3|wav|ogg|mp4|webm|pdf|xml';
const FONT_SUBSETS = ['latin', 'latin-ext'];
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

/* ---------- small helpers ---------- */
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const posix = p => p.split(path.sep).join('/');
export const canon = rel => { let p = '/' + rel; p = p.replace(/\/index\.html$/, '/').replace(/\.html$/, ''); return p; };
/* NOT_DEPLOYED folders hold no site PAGES, but Netlify serves them, and a page may read a data file from one (the shape
   editor reads tools/dress-shell/shape.yaml): data files there are followed, never their scripts, styles or pages. */
const DATA_EXT = /\.(ya?ml|json|csv|txt)$/;   // data only: an image named there is usually a comment pointing at a doc
/* Only what git tracks is deployed (Netlify builds from the repo): an untracked file in a working copy must not make the
   local manifest differ from CI's. Outside a git checkout every file counts. */
let TRACKED = null;
try { TRACKED = new Set(execFileSync('git', ['ls-files', '-z'], { cwd: REPO, encoding: 'utf8', maxBuffer: 1 << 28 }).split('\0').filter(Boolean)); } catch { TRACKED = null; }
const tracked = rel => !TRACKED || TRACKED.has(rel);
const isDeployedFile = rel => !!rel && !rel.startsWith('..') && tracked(rel) && (!NOT_DEPLOYED.some(n => rel.startsWith(n)) || DATA_EXT.test(rel))
  && !NEVER.some(re => re.test(rel)) && !rel.split('/').some(s => s.startsWith('.') || s === 'node_modules')
  && fs.existsSync(path.join(REPO, rel)) && fs.statSync(path.join(REPO, rel)).isFile();
const textCache = new Map();
const readText = rel => { if (!textCache.has(rel)) textCache.set(rel, fs.readFileSync(path.join(REPO, rel), 'utf8')); return textCache.get(rel); };
const unescapeHtml = s => s.replace(/&amp;/g, '&');

/* a relative or root-absolute path, resolved against a folder (repo-relative, posix); null if it leaves the repo */
function resolveLocal(spec, fromDir) {
  if (/^[a-z]+:/i.test(spec) || spec.startsWith('//') || spec.startsWith('#') || spec.startsWith('data:')) return null;
  const clean = decodeURIComponent(spec.split('#')[0]);
  if (!clean || clean.includes('?')) return null;
  const rel = posix(path.normalize(clean.startsWith('/') ? clean.slice(1) : path.join(fromDir, clean)));
  return rel.startsWith('..') ? null : rel;
}
const cdnOf = s => { try { const u = new URL(unescapeHtml(s)); return CDN_HOSTS.includes(u.hostname) ? u : null; } catch { return null; } };
function cdnUsable(u) {
  if (u.href.includes('${')) return false;
  if (u.hostname === 'fonts.googleapis.com') return /^\/css2?$/.test(u.pathname) && u.search.length > 1;
  return new RegExp(`\\.(${EXT})$`).test(u.pathname);
}

/* ---------- scanners: return { local: [candidate specs with dirs], cdn: [URL strings], bare: [specs] } ---------- */
const STR = new RegExp(`(['"\`])((?:\\.{1,2}\\/|\\/)?[A-Za-z0-9_@%~\\-][A-Za-z0-9_@%~\\-./]*\\.(?:${EXT}))\\1`, 'g');
const CDN_RE = /https:\/\/(?:cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|fonts\.googleapis\.com)\/[^\s'"`)<>\\]+/g;
const IMPORT_RE = /(?:\bimport\s*(?:[\w*{}\s,$]+?\s*from\s*)?|\bexport\s*[\w*{}\s,$]*?\s*from\s*|\bimport\s*\(\s*)(['"])([^'"\n]+)\1/g;
const CSS_URL = /url\(\s*(['"]?)([^'")]+)\1\s*\)|@import\s+(['"])([^'"]+)\3/g;

function scanCss(text) {
  const out = [];
  for (const m of text.matchAll(CSS_URL)) { const s = m[2] || m[4]; if (s && !s.startsWith('data:')) out.push(s.trim()); }
  return out;
}
function scanCdn(text) {
  const out = [];
  for (const m of text.matchAll(CDN_RE)) { const u = cdnOf(m[0].replace(/[.,;]+$/, '')); if (u && cdnUsable(u)) out.push(u.href); }
  return out;
}
/* `assets/presets/${slug}.png`: a template string whose literal head is a folder and whose tail is an extension names
   every file of that folder with that ending (one level, never deeper). A head with no folder (a download name) is not. */
const TEMPLATE_DIR = new RegExp(`\`((?:\\.{1,2}\\/|\\/)?[A-Za-z0-9_\\-./]+\\/)\\$\\{[^}\`]+\\}([A-Za-z0-9_\\-.]*\\.(?:${EXT}))\``, 'g');
function scanJs(text) {
  const specs = [], strings = [], dirs = [];
  for (const m of text.matchAll(IMPORT_RE)) specs.push(m[2]);
  for (const m of text.matchAll(STR)) if (!m[2].includes('${')) strings.push(m[2]);
  for (const m of text.matchAll(TEMPLATE_DIR)) dirs.push({ dir: m[1], suffix: m[2] });
  return { specs, strings, dirs, cdn: scanCdn(text) };
}
function scanHtml(text) {
  const strings = [], css = [], importmaps = [], inline = [];
  for (const m of text.matchAll(STR)) strings.push(unescapeHtml(m[2]));
  for (const m of text.matchAll(/\bsrcset\s*=\s*["']([^"']+)["']/gi)) for (const part of m[1].split(',')) { const u = part.trim().split(/\s+/)[0]; if (u) strings.push(u); }
  for (const m of text.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) css.push(...scanCss(m[1]));
  for (const m of text.matchAll(/\bstyle\s*=\s*"([^"]*url\([^"]*)"/gi)) css.push(...scanCss(unescapeHtml(m[1])));
  for (const m of text.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/type\s*=\s*["']importmap["']/i.test(m[1])) { try { importmaps.push(JSON.parse(m[2]).imports || {}); } catch { /* not JSON: ignored */ } }
    else if (!/\bsrc\s*=/.test(m[1])) inline.push(m[2]);
  }
  return { strings, css, importmaps, inline, cdn: scanCdn(text) };
}

/* ---------- CDN cache: what a pinned CDN file imports / names ---------- */
let cdnCache = fs.existsSync(CDN_CACHE) ? JSON.parse(fs.readFileSync(CDN_CACHE, 'utf8')) : {};
const cdnMissing = [];
async function cdnInfo(url) {
  if (cdnCache[url]) return cdnCache[url];
  if (CHECK) { cdnMissing.push(url); return null; }
  const isFont = new URL(url).hostname === 'fonts.googleapis.com';
  const res = await fetch(url, { headers: isFont ? { 'user-agent': UA } : {} });
  if (!res.ok) throw new Error(`CDN ${url}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  let info;
  if (isFont) {
    const css = buf.toString('utf8'), fonts = [];
    for (const block of css.split(/(?=\/\*\s*[\w-]+\s*\*\/)/)) {
      const label = (/\/\*\s*([\w-]+)\s*\*\//.exec(block) || [])[1];
      if (!FONT_SUBSETS.includes(label)) continue;
      for (const m of block.matchAll(/url\((https:[^)]+)\)/g)) {
        const fr = await fetch(m[1]); fonts.push({ url: m[1], bytes: fr.ok ? (await fr.arrayBuffer()).byteLength : 0 });
      }
    }
    info = { bytes: buf.length, fonts };
  } else {
    const text = buf.toString('utf8');
    const refs = /\.css$/.test(url) ? scanCss(text) : scanJs(text).specs;
    info = { sha: sha(buf).slice(0, 16), bytes: buf.length, imports: [...new Set(refs)] };
  }
  cdnCache[url] = info; return info;
}

/* ---------- the crawl: one page's closure ---------- */
function mapSpec(spec, maps) {                         // a bare specifier through the page's import maps
  for (const map of maps) {
    if (map[spec]) return map[spec];
    const prefix = Object.keys(map).filter(k => k.endsWith('/') && spec.startsWith(k)).sort((a, b) => b.length - a.length)[0];
    if (prefix) return map[prefix] + spec.slice(prefix.length);
  }
  return null;
}
async function crawlPage(page) {
  const pageDir = posix(path.dirname(page)) === '.' ? '' : posix(path.dirname(page));
  const local = new Set(), cdn = new Set(), seen = new Set(), queue = [];
  const html = scanHtml(readText(page));
  const maps = html.importmaps.map(m => Object.fromEntries(Object.entries(m).map(([k, v]) => {
    const u = cdnOf(v); if (u || /^https?:/.test(v)) return [k, v];
    const r = resolveLocal(v, pageDir); return [k, r === null ? v : '/' + r + (v.endsWith('/') ? '/' : '')];
  })));
  const addLocal = (spec, dirs) => {
    for (const d of dirs) { const r = resolveLocal(spec, d); if (r && isDeployedFile(r) && !r.endsWith('.html')) { if (!seen.has(r)) { seen.add(r); queue.push(r); } return true; } }
    return false;
  };
  const addDir = ({ dir, suffix }, dirs) => {
    for (const d of dirs) {
      const r = resolveLocal(dir, d);
      if (!r || NOT_DEPLOYED.some(n => (r + '/').startsWith(n)) || !fs.existsSync(path.join(REPO, r)) || !fs.statSync(path.join(REPO, r)).isDirectory()) continue;
      for (const f of fs.readdirSync(path.join(REPO, r)).sort()) if (f.endsWith(suffix)) addLocal(r + '/' + f, ['']);
      return;
    }
  };
  const addCdn = href => { if (!cdn.has(href)) { cdn.add(href); queue.push(href); } };
  const addSpec = (spec, dir) => {
    if (/^https?:/.test(spec)) { const u = cdnOf(spec); if (u && cdnUsable(u)) addCdn(u.href); return; }
    if (/^(\.{1,2}\/|\/)/.test(spec)) { addLocal(spec, [dir]); return; }
    const m = mapSpec(spec, maps); if (m) addSpec(m, dir);
  };
  for (const s of html.strings) addLocal(s, [pageDir, '']);
  for (const s of html.css) addLocal(s, [pageDir]);
  for (const c of html.cdn) addCdn(c);
  for (const m of maps) for (const v of Object.values(m)) if (!v.endsWith('/')) addSpec(v, pageDir);
  for (const js of html.inline) { const r = scanJs(js); r.specs.forEach(s => addSpec(s, pageDir)); r.strings.forEach(s => addLocal(s, [pageDir, ''])); r.dirs.forEach(d => addDir(d, [pageDir, ''])); r.cdn.forEach(addCdn); }
  while (queue.length) {
    const item = queue.shift();
    if (/^https:/.test(item)) {
      const info = await cdnInfo(item); if (!info || !info.imports) continue;
      for (const spec of info.imports) {
        if (/^(\.{1,2}\/|\/)/.test(spec) || /^https:/.test(spec)) { const u = cdnOf(new URL(spec, item).href); if (u && cdnUsable(u)) addCdn(u.href); }
        else { const m = mapSpec(spec, maps); if (m) addSpec(m, pageDir); }
      }
      continue;
    }
    local.add(item);
    const dir = posix(path.dirname(item)) === '.' ? '' : posix(path.dirname(item));
    if (/\.css$/.test(item)) { const t = readText(item); scanCss(t).forEach(s => addLocal(s, [dir])); scanCdn(t).forEach(addCdn); }
    else if (/\.m?js$/.test(item)) { const r = scanJs(readText(item)); r.specs.forEach(s => addSpec(s, dir)); r.strings.forEach(s => addLocal(s, [dir, pageDir, ''])); r.dirs.forEach(d => addDir(d, [pageDir, dir, ''])); r.cdn.forEach(addCdn); }
    else if (/\.(svg|webmanifest)$/.test(item)) { const t = readText(item); for (const m of t.matchAll(STR)) addLocal(m[2], [dir, '']); scanCss(t).forEach(s => addLocal(s, [dir])); }
  }
  return { local, cdn };
}

/* ---------- build ---------- */
export async function build() {
  const pages = deployed().filter(r => tracked(r) && !NEVER.some(re => re.test(r)));
  for (const p of CORE_PAGES) if (!pages.includes(p)) throw new Error(`core page ${p} is not a deployed page`);
  const refBy = new Map(); const note = (k, p) => { if (!refBy.has(k)) refBy.set(k, new Set()); refBy.get(k).add(p); };
  const coreSet = new Set(), fullSet = new Set();
  for (const page of pages) {
    const { local, cdn } = await crawlPage(page);
    const target = CORE_PAGES.includes(page) ? coreSet : fullSet;
    target.add('page:' + page); note('page:' + page, page);
    for (const l of local) { target.add('file:' + l); note('file:' + l, page); }
    for (const c of cdn) { target.add('cdn:' + c); note('cdn:' + c, page); }
  }
  // the web manifest's icons belong to the front door
  for (const i of JSON.parse(readText('manifest.webmanifest')).icons || []) { const r = resolveLocal(i.src, ''); if (r && isDeployedFile(r)) coreSet.add('file:' + r); }
  coreSet.add('file:manifest.webmanifest');
  // the tab icons, under the versioned URLs every page links them by (the scanners skip a path with a query string)
  for (const l of ICON_LINKS) { const h = /href="\/([^"]+\?v=\d+)"/.exec(l); if (h) coreSet.add('file:' + h[1]); }

  const entry = key => {
    const [kind, ref] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
    if (kind === 'cdn') {
      const info = cdnCache[ref] || {};
      if (new URL(ref).hostname === 'fonts.googleapis.com') return { url: ref, hash: sha(ref).slice(0, 16), bytes: (info.bytes || 0) + (info.fonts || []).reduce((s, f) => s + f.bytes, 0), type: 'fontcss' };
      return { url: ref, hash: info.sha || '0'.repeat(16), bytes: info.bytes || 0, type: 'cdn' };
    }
    const buf = fs.readFileSync(path.join(REPO, ref.split('?')[0]));
    const e = { url: kind === 'page' ? canon(ref) : '/' + ref, hash: sha(buf).slice(0, 16), bytes: buf.length, type: kind === 'page' ? 'page' : 'asset' };
    if (kind === 'page') { const t = /<title>([^<]*)<\/title>/i.exec(buf.toString('utf8')); e.title = t ? t[1].replace(/&mdash;/g, '—').replace(/&amp;/g, '&').replace(/&middot;/g, '·').trim() : e.url; e.file = ref; }
    return e;
  };
  let core = [...coreSet].map(entry), moved = [];
  // core budget: big images go to full; what stays must fit
  core = core.filter(e => { if (e.type === 'asset' && /\.(png|jpe?g|webp|gif|avif|svg)$/.test(e.url) && e.bytes > CORE_IMAGE_MAX && !/^\/(icon-[\w-]+\.png|apple-touch-icon\.png|favicon\.(svg|ico)\?v=\d+)$/.test(e.url)) { moved.push(e); return false; } return true; });
  const coreUrls = new Set(core.map(e => e.url));
  const full = [...[...fullSet].map(entry), ...moved].filter((e, i, a) => !coreUrls.has(e.url) && a.findIndex(x => x.url === e.url) === i);
  const sort = a => a.sort((x, y) => (y.type === 'page') - (x.type === 'page') || x.url.localeCompare(y.url));
  sort(core); sort(full);
  const sum = a => a.reduce((s, e) => s + e.bytes, 0);
  const coreBytes = sum(core), fullBytes = sum(full);
  if (coreBytes > CORE_BUDGET) throw new Error(`core is ${(coreBytes / 1048576).toFixed(2)} MB, over the ${CORE_BUDGET / 1048576} MB budget`);
  const version = sha([...core, ...full].map(e => `${e.url} ${e.hash}`).join('\n')).slice(0, 12);
  const manifest = { generated: 'tools/pwa/build-offline-manifest.mjs — do not edit by hand', version,
    core: { bytes: coreBytes, entries: core }, full: { bytes: fullBytes, entries: full } };
  return { manifest, moved, refBy };
}

/* one entry per line, so a diff names the file that moved */
export function serialize(m) {
  const lines = a => a.map(e => '    ' + JSON.stringify(e)).join(',\n');
  return `{\n  "generated": ${JSON.stringify(m.generated)},\n  "version": ${JSON.stringify(m.version)},\n`
    + `  "core": { "bytes": ${m.core.bytes}, "entries": [\n${lines(m.core.entries)}\n  ] },\n`
    + `  "full": { "bytes": ${m.full.bytes}, "entries": [\n${lines(m.full.entries)}\n  ] }\n}\n`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  /* hand-build.js carries /hand's code fingerprint (docs/hand-build-marker-plan.md). It is written BEFORE the crawl reads
     it, and a committed file that is not exactly this (a stale code, or a stamped one) fails --check. */
  const buildText = renderBuild(committedBuild(REPO)), buildPath = path.join(REPO, BUILD_FILE);
  const buildStale = !fs.existsSync(buildPath) || fs.readFileSync(buildPath, 'utf8') !== buildText;
  if (CHECK && buildStale) { console.log(`FAIL ${BUILD_FILE} is stale or stamped. Run: node tools/pwa/build-offline-manifest.mjs`); process.exit(1); }
  if (!CHECK && buildStale) fs.writeFileSync(buildPath, buildText);
  const { manifest, moved, refBy } = await build();
  const text = serialize(manifest);
  const mb = b => (b / 1048576).toFixed(2) + ' MB';
  if (CHECK) {
    if (cdnMissing.length) { console.log(`FAIL new CDN URL(s) not in tools/pwa/cdn-cache.json — run node tools/pwa/build-offline-manifest.mjs:\n  ${cdnMissing.join('\n  ')}`); process.exit(1); }
    const have = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
    if (have !== text) {
      const old = have ? JSON.parse(have) : { core: { entries: [] }, full: { entries: [] } };
      const idx = a => new Map([...a.core.entries, ...a.full.entries].map(e => [e.url, e.hash]));
      const o = idx(old), n = idx(manifest), diff = [];
      for (const [u, h] of n) if (o.get(u) !== h) diff.push((o.has(u) ? 'changed ' : 'added   ') + u);
      for (const u of o.keys()) if (!n.has(u)) diff.push('removed ' + u);
      console.log(`FAIL offline-manifest.json is stale (${diff.length} entries differ). Run: node tools/pwa/build-offline-manifest.mjs\n  ${diff.slice(0, 40).join('\n  ')}${diff.length > 40 ? '\n  …' : ''}`);
      process.exit(1);
    }
    console.log(`ok offline-manifest.json is current: version ${manifest.version}, core ${manifest.core.entries.length} entries ${mb(manifest.core.bytes)}, full ${manifest.full.entries.length} entries ${mb(manifest.full.bytes)}`);
    process.exit(0);
  }
  fs.writeFileSync(OUT, text);
  const sorted = Object.fromEntries(Object.keys(cdnCache).sort().map(k => [k, cdnCache[k]]));
  fs.writeFileSync(CDN_CACHE, JSON.stringify(sorted, null, 1) + '\n');
  if (LIST) for (const part of ['core', 'full']) { console.log(`\n${part}:`); for (const e of manifest[part].entries) console.log(`  ${(e.bytes / 1024).toFixed(1).padStart(9)} KB  ${e.type.padEnd(7)} ${e.url}`); }
  console.log(`version ${manifest.version}`);
  console.log(`core ${manifest.core.entries.length} entries, ${mb(manifest.core.bytes)}${moved.length ? ` (${moved.length} images over ${CORE_IMAGE_MAX / 1024} KB moved to full)` : ''}`);
  console.log(`full ${manifest.full.entries.length} entries, ${mb(manifest.full.bytes)}`);
}
