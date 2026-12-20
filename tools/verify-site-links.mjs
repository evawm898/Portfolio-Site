#!/usr/bin/env node
/* verify-site-links.mjs — every internal link on every deployed page resolves, and no public page is an orphan.

     node tools/verify-site-links.mjs          exit 1 on a broken link or a public orphan (CI: site-structure.yml)
     node tools/verify-site-links.mjs --table  also print page | noindex | inbound

   L1  every href / src in a deployed page's <body> that points inside the site resolves to a file. Off-site links,
       mailto: and fragments are not followed. A path with no extension is read as the .html Netlify serves for it.
   L2  every public page (deployed, no noindex; build-sitemap.mjs's own list) other than the home page is linked from at
       least one OTHER deployed page. Hidden pages may be orphans: they are reached by URL on purpose. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NOT_DEPLOYED } from './verify-site-palette.mjs';
import { isNoindex } from './build-sitemap.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = path.posix;
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else if (e.name.endsWith('.html')) out.push(path.relative(ROOT, p).split(path.sep).join('/'));
  }
  return out;
}
export const deployedPages = () => walk(ROOT).filter((r) => !NOT_DEPLOYED.some((n) => r.startsWith(n))).sort();

function resolve(from, raw) {
  let h = raw.trim().split('#')[0].split('?')[0];
  if (!h || /^(mailto:|tel:|javascript:|data:|blob:|\$\{)/i.test(h) || h.includes('${')) return null;
  const abs = /^https?:\/\/(www\.)?eva-maskalenko\.com(\/.*)?$/i.exec(h);
  if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(h) && !abs) return null;
  if (abs) h = abs[2] || '/';
  let p = h.startsWith('/') ? h.slice(1) : P.join(P.dirname(from), h);
  p = P.normalize(p).replace(/^\.\/?/, '');
  if (p === '' || p.endsWith('/')) p += 'index.html';
  if (!P.extname(p)) p += '.html';
  return p;
}

export function scan() {
  const pages = deployedPages(), inbound = {}, broken = [];
  for (const pg of pages) {
    const html = fs.readFileSync(path.join(ROOT, pg), 'utf8');
    const body = html.replace(/<head\b[\s\S]*?<\/head>/i, '').replace(/<!--[\s\S]*?-->/g, '').replace(/<script\b[\s\S]*?<\/script>/gi, '');
    for (const m of body.matchAll(/\s(?:href|src)\s*=\s*["']([^"']+)["']/gi)) {
      const t = resolve(pg, m[1]); if (!t) continue;
      if (!fs.existsSync(path.join(ROOT, t))) { broken.push(`${pg} -> ${m[1]}`); continue; }
      if (t.endsWith('.html') && t !== pg) (inbound[t] ??= new Set()).add(pg);
    }
  }
  const pub = pages.filter((r) => !isNoindex(fs.readFileSync(path.join(ROOT, r), 'utf8')));
  const orphans = pub.filter((r) => r !== 'index.html' && !(inbound[r] && inbound[r].size));
  return { pages, pub, inbound, broken, orphans };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { pages, pub, inbound, broken, orphans } = scan();
  if (process.argv.includes('--table')) for (const r of pages) console.log(`${r} | ${pub.includes(r) ? 'public' : 'noindex'} | ${[...(inbound[r] || [])].length} inbound`);
  for (const b of broken) console.error(`✕ L1 broken link: ${b}`);
  for (const o of orphans) console.error(`✕ L2 public orphan: ${o} (no other deployed page links to it)`);
  const ok = !broken.length && !orphans.length;
  console.log(`SITE LINKS: ${pages.length} deployed pages · ${pub.length} public · ${broken.length} broken · ${orphans.length} public orphans`);
  console.log(`VERDICT: ${ok ? 'PASS' : 'FAIL'}`);
  process.exit(ok ? 0 : 1);
}
