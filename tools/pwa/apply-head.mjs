#!/usr/bin/env node
/* apply-head.mjs — put the home-screen-app tags on every DEPLOYED page's <head>. Idempotent: a page that already
   conforms is not rewritten (byte for byte), so re-running adds nothing and a page that already carries some of the
   tags (hand, scene, viewport) only gains what is missing.

     node tools/pwa/apply-head.mjs              apply
     node tools/pwa/apply-head.mjs --dry-run    say what would change, write nothing
     node tools/pwa/apply-head.mjs --check      verify every page: exactly one of each tag, noindex untouched; exit 1 on a miss

   WHICH PAGES. Every .html in the repo except what verify-site-palette.mjs calls NOT_DEPLOYED (docs/, tools/,
   textile-gauge-reader/frontend/) — the same list, imported, so there is one owner of "deployed". The zh/ pages are
   GENERATED from the English ones by tools/i18n/build.mjs: this tool leaves them alone (apply, then run
   `node tools/i18n/build.mjs --build`); --check still reads them.

   THE TAGS. Per page (see PAGE_KIND for the three kinds):
     viewport            existing content kept, `viewport-fit=cover` added if absent
     manifest            <link rel="manifest" href="/manifest.webmanifest">  (a page in OWN_APP: its own manifest)
     the icon set        <link rel="icon" href="/favicon.ico?v=ICON_V" sizes="48x48">
                         <link rel="icon" href="/favicon.svg?v=ICON_V" type="image/svg+xml">
                         <link rel="apple-touch-icon" href="/apple-touch-icon.png">
                         as one block, in this order, where the page's first icon link stood (else after the viewport).
                         EVERY other icon link (rel icon / shortcut icon / alternate icon / mask-icon /
                         apple-touch-icon[-precomposed]) is removed. The files are rendered by
                         tools/pwa/make-icons.mjs. ICON_V is raised when the tab icon changes: browsers hold on to a
                         tab icon long past its cache headers, and a new URL is the one thing they all refetch.
     apple-mobile-web-app-capable / mobile-web-app-capable   yes
     apple-mobile-web-app-title   EM  (a page in OWN_APP: its own name)
     apple-mobile-web-app-status-bar-style   black-translucent (dark pages) | default (light pages)
     theme-color         the page's own ground: DESIGN.md's ground; the Light set's paper on a light page; an artwork
                         surface's own hex. A theme-color the page ALREADY carries is kept as it is.
     <script src="/pwa.js" defer>   registers the service worker (hostname-gated inside pwa.js)
   Colours come from DESIGN.md's tables through verify-site-palette.mjs's own parsers, never restated here.

   What it never touches: <meta name="robots"> (asserted byte-identical before and after on every page), the nav, the body. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NOT_DEPLOYED, parseDesign, parseExceptions } from '../verify-site-palette.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const DRY = args.includes('--dry-run'), CHECK = args.includes('--check');

const md = fs.readFileSync(path.join(REPO, 'DESIGN.md'), 'utf8');
const TOKENS = parseDesign(md), EX = parseExceptions(md);
const GROUND = TOKENS.ground, PAPER = EX.lightSet.paper;
if (!GROUND || !PAPER) throw new Error('DESIGN.md: ground or the Light set paper not found');
const ARTWORK = Object.fromEntries(EX.artwork.map(a => [a.page, a.hex]));

export const pageKind = rel => EX.light.includes(rel) ? 'light' : 'dark';
const themeFor = rel => pageKind(rel) === 'light' ? PAPER : (ARTWORK[rel] || GROUND);

/* ---------- discovery ---------- */
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.git' || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else if (e.name.endsWith('.html')) out.push(path.relative(REPO, p).split(path.sep).join('/'));
  }
  return out;
}
export const deployed = () => walk(REPO).filter(r => !NOT_DEPLOYED.some(n => r.startsWith(n))).sort();
const isGenerated = rel => rel.startsWith('zh/');

/* ---------- tag reading (text-based: the diff stays one block, nothing is re-serialised) ---------- */
const attr = (tag, name) => { const m = new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i').exec(tag); return m ? (m[2] ?? m[3]) : null; };
function headRange(html) { const a = /<head\b[^>]*>/i.exec(html); const b = html.search(/<\/head>/i); if (!a || b < 0) throw new Error('no <head>'); return [a.index + a[0].length, b]; }
function commentRanges(s) { const r = []; for (const m of s.matchAll(/<!--[\s\S]*?-->/g)) r.push([m.index, m.index + m[0].length]); return r; }
const inRanges = (rs, i) => rs.some(([a, b]) => i >= a && i < b);
/* Live (non-comment) tags of one kind in the head, with their absolute positions. */
function tags(html, re) {
  const [h0, h1] = headRange(html); const head = html.slice(h0, h1); const cs = commentRanges(head); const out = [];
  for (const m of head.matchAll(re)) if (!inRanges(cs, m.index)) out.push({ text: m[0], start: h0 + m.index, end: h0 + m.index + m[0].length });
  return out;
}
const META = n => new RegExp(`<meta\\b[^>]*\\bname\\s*=\\s*["']${n}["'][^>]*>`, 'gi');
const LINK = r => new RegExp(`<link\\b[^>]*\\brel\\s*=\\s*["']${r}["'][^>]*>`, 'gi');
const T = { viewport: META('viewport'), robots: META('robots'), theme: META('theme-color'),
  capable: META('apple-mobile-web-app-capable'), mcapable: META('mobile-web-app-capable'), title: META('apple-mobile-web-app-title'),
  bar: META('apple-mobile-web-app-status-bar-style'), manifest: LINK('manifest'), touch: LINK('apple-touch-icon(?:-precomposed)?'),
  link: /<link\b[^>]*>/gi,
  pwa: /<script\b[^>]*\bsrc\s*=\s*["']\/pwa\.js["'][^>]*>\s*<\/script>/gi };

/* Pages that install as an app of their own (docs/hand-navigation.md): their own manifest (start_url and scope the
   page itself, so a Home Screen icon opens the page and not the site) and their own Home Screen name. */
export const OWN_APP = { 'hand.html': { manifest: '/hand.webmanifest', title: 'Hand' } };
const manifestFor = (rel) => (OWN_APP[rel] ? OWN_APP[rel].manifest : '/manifest.webmanifest');
const titleFor = (rel) => (OWN_APP[rel] ? OWN_APP[rel].title : 'EM');

/* The icon set: one owner of the three links, in order. An "icon link" is any <link> whose rel names an icon.
   ICON_V versions the two TAB icons only (sw.js serves /favicon.ico|svg?v=N from its caches like any other asset). */
export const ICON_V = 3;
export const ICON_LINKS = [
  `<link rel="icon" href="/favicon.ico?v=${ICON_V}" sizes="48x48">`,
  `<link rel="icon" href="/favicon.svg?v=${ICON_V}" type="image/svg+xml">`,
  '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
];
const isIconLink = t => (attr(t, 'rel') || '').toLowerCase().split(/\s+/).some(r => r === 'icon' || r === 'mask-icon' || r.startsWith('apple-touch-icon'));
const iconTags = html => tags(html, T.link).filter(t => isIconLink(t.text));

/* Remove every icon link and put the set in, as one block where the first one stood. A page already carrying exactly the
   set, consecutively and in order, is left byte for byte. Returns { out, changed, inserted } — inserted false means
   there was no icon link to stand in for, and the caller adds the block after the viewport. */
function iconPass(html) {
  const found = iconTags(html);
  if (found.length === ICON_LINKS.length && found.every((t, i) => t.text === ICON_LINKS[i])
    && found.slice(1).every((t, i) => /^\s*$/.test(html.slice(found[i].end, t.start)) && html.slice(found[i].end, t.start).split('\n').length === 2))
    return { out: html, changed: false, inserted: true };
  if (!found.length) return { out: html, changed: true, inserted: false };
  const first = found[0], ls = html.lastIndexOf('\n', first.start - 1) + 1;
  const alone = /^\s*$/.test(html.slice(ls, first.start));
  const indent = alone ? html.slice(ls, first.start) : '';
  let out = html;
  for (const t of found.slice().reverse()) {          // a tag alone on its line takes its line with it
    const l0 = out.lastIndexOf('\n', t.start - 1) + 1, nl = out.indexOf('\n', t.end);
    const own = nl >= 0 && /^\s*$/.test(out.slice(l0, t.start)) && /^\s*$/.test(out.slice(t.end, nl));
    out = own ? out.slice(0, l0) + out.slice(nl + 1) : out.slice(0, t.start) + out.slice(t.end);
  }
  const at = alone ? ls : first.start;
  const block = alone ? ICON_LINKS.map(l => indent + l + '\n').join('') : ICON_LINKS.join(' ') + ' ';
  out = out.slice(0, at) + block + out.slice(at);
  return { out, changed: true, inserted: true };
}

export function wanted(rel) {
  const light = pageKind(rel) === 'light';
  return { bar: light ? 'default' : 'black-translucent', theme: themeFor(rel) };
}

/* ---------- apply ---------- */
export function transform(rel, html) {
  const w = wanted(rel); const notes = [];
  const robotsBefore = tags(html, T.robots).map(t => t.text).join('\n');
  // 0. the icon set, first: it removes and inserts lines, so the offsets below are taken after it
  const ip = iconPass(html); let out = ip.out;
  if (ip.changed) notes.push(ip.inserted ? 'icons' : 'icons (added)');
  // Edits are applied last-to-first so earlier offsets stay valid.
  const edits = [];                         // {start, end, text}

  // 1. viewport: add viewport-fit=cover to the existing content, change nothing else.
  const vp = tags(out, T.viewport);
  if (vp.length !== 1) throw new Error(`${rel}: expected one viewport meta, found ${vp.length}`);
  const content = attr(vp[0].text, 'content') || '';
  if (!/viewport-fit\s*=/.test(content)) {
    edits.push({ start: vp[0].start, end: vp[0].end, text: vp[0].text.replace(/(\bcontent\s*=\s*)(["'])([^"']*)\2/i, (_, a, q, c) => `${a}${q}${c.replace(/[\s,]+$/, '')}, viewport-fit=cover${q}`) });
    notes.push('viewport-fit');
  } else if (!/viewport-fit\s*=\s*cover/.test(content)) throw new Error(`${rel}: viewport-fit is set to something other than cover`);

  // 2. replace-in-place tags: the first live one is rewritten, duplicates removed.
  const wantTag = {
    manifest: `<link rel="manifest" href="${manifestFor(rel)}">`,
  };
  const meta = (n, c) => `<meta name="${n}" content="${c}">`;
  const blockWant = ip.inserted ? [] : [...ICON_LINKS];   // tags to INSERT as a block when absent
  const fix = (key, text, { keepExisting = false } = {}) => {
    const f = tags(out, T[key]);
    if (!f.length) { blockWant.push(text); notes.push(key); return; }
    if (!keepExisting && f[0].text !== text) { edits.push({ start: f[0].start, end: f[0].end, text }); notes.push(key + ' (rewritten)'); }
    for (const extra of f.slice(1)) { edits.push({ start: extra.start, end: lineEnd(out, extra.end, extra.start), text: '' , drop: true }); notes.push(key + ' (duplicate removed)'); }
  };
  fix('manifest', wantTag.manifest);
  fix('capable', meta('apple-mobile-web-app-capable', 'yes'), { keepExisting: true });
  fix('mcapable', meta('mobile-web-app-capable', 'yes'), { keepExisting: true });
  fix('title', meta('apple-mobile-web-app-title', titleFor(rel)), { keepExisting: !OWN_APP[rel] });
  fix('bar', meta('apple-mobile-web-app-status-bar-style', w.bar), { keepExisting: true });
  fix('theme', meta('theme-color', w.theme), { keepExisting: true });

  // 3. the registration snippet goes last in <head>; `defer` keeps it off the critical path.
  const pwa = tags(out, T.pwa);
  const script = '<script src="/pwa.js" defer></script>';
  if (!pwa.length) { notes.push('pwa.js'); }
  else if (pwa.length > 1) for (const extra of pwa.slice(1)) { edits.push({ start: extra.start, end: lineEnd(out, extra.end, extra.start), text: '', drop: true }); notes.push('pwa.js (duplicate removed)'); }

  // the insert block goes straight after the viewport meta (its line), so the diff is one contiguous hunk
  edits.sort((a, b) => b.start - a.start);
  for (const e of edits) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  if (blockWant.length) {
    const vp2 = tags(out, T.viewport)[0];
    const eol = lineEnd(out, vp2.end, vp2.start);
    const indent = /^[ \t]*/.exec(out.slice(out.lastIndexOf('\n', vp2.start) + 1))[0];
    out = out.slice(0, eol) + blockWant.map(t => `\n${indent}${t}`).join('') + out.slice(eol);
  }
  if (!pwa.length) { const [, h1] = headRange(out); const ls = out.lastIndexOf('\n', h1 - 1) + 1; out = out.slice(0, ls) + script + '\n' + out.slice(ls); }

  const robotsAfter = tags(out, T.robots).map(t => t.text).join('\n');
  if (robotsBefore !== robotsAfter) throw new Error(`${rel}: robots meta changed — refusing`);
  return { out, notes };
}
/* end of the line a tag sits on, if the tag is the only thing there; else just the tag's end */
function lineEnd(s, end, start) {
  const ls = s.lastIndexOf('\n', start - 1) + 1, nl = s.indexOf('\n', end);
  const before = s.slice(ls, start), after = s.slice(end, nl < 0 ? s.length : nl);
  return (/^\s*$/.test(before) && /^\s*$/.test(after) && nl >= 0) ? nl : end;
}

/* ---------- check: the end state, read from the file ---------- */
export function conformance(rel, html) {
  const bad = [], w = wanted(rel);
  const one = (key, label, test) => { const f = tags(html, T[key]); if (f.length !== 1) bad.push(`${label}: ${f.length} (want exactly 1)`); else if (test && !test(f[0].text)) bad.push(`${label}: wrong — ${f[0].text}`); };
  one('viewport', 'viewport', t => /viewport-fit\s*=\s*cover/.test(attr(t, 'content') || ''));
  one('manifest', 'manifest', t => attr(t, 'href') === manifestFor(rel));
  const icons = iconTags(html).map(t => t.text);
  if (icons.length !== ICON_LINKS.length || icons.some((t, i) => t !== ICON_LINKS[i])) bad.push(`icon links: want exactly the set ${ICON_LINKS.join(' ')} — found ${icons.length ? icons.join(' ') : 'none'}`);
  one('capable', 'apple-mobile-web-app-capable', t => attr(t, 'content') === 'yes');
  one('mcapable', 'mobile-web-app-capable', t => attr(t, 'content') === 'yes');
  one('title', 'apple-mobile-web-app-title', t => attr(t, 'content') === titleFor(rel));
  one('bar', 'status-bar-style', t => attr(t, 'content') === w.bar);
  one('theme', 'theme-color', t => /^#[0-9a-f]{6}$/i.test(attr(t, 'content') || '') && (pageKind(rel) === 'light' ? attr(t, 'content').toLowerCase() === w.theme : true));
  one('pwa', 'pwa.js');
  return bad;
}

/* ---------- main ---------- */
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const pages = deployed(); let changed = 0, failed = 0;
  for (const rel of pages) {
    const file = path.join(REPO, rel), html = fs.readFileSync(file, 'utf8');
    if (CHECK) { const bad = conformance(rel, html); if (bad.length) { failed++; console.log(`FAIL ${rel}\n  ${bad.join('\n  ')}`); } continue; }
    if (isGenerated(rel)) { console.log(`skip ${rel} (generated by tools/i18n/build.mjs — rebuild it)`); continue; }
    const { out, notes } = transform(rel, html);
    if (out === html) continue;
    changed++; console.log(`${DRY ? 'would change' : 'changed'} ${rel}: ${notes.join(', ')}`);
    if (!DRY) fs.writeFileSync(file, out);
  }
  if (CHECK) { console.log(`${pages.length} deployed pages checked, ${failed} not conformant`); process.exit(failed ? 1 : 0); }
  console.log(`${pages.length} deployed pages, ${changed} ${DRY ? 'would change' : 'changed'}`);
}
