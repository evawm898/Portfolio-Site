/* privacy.mjs — nothing entered on /draper leaves the device (tools/draper/PLAN.md, privacy). Used by verify-draper.mjs, V.

   The page and every script it can reach are read as text, comments and all, for any way a browser has of sending something.
   /draper-sim has the same check of its own in verify-sim.mjs. `root` is the folder that holds draper.html and draper/. */
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

export const POLICY = ["connect-src 'none'", "form-action 'none'", "img-src 'self' data: blob:"];
const WAYS = {
  'requests and connections': /\bfetch\b|XMLHttpRequest|sendBeacon|serviceWorker|WebSocket|EventSource|WebTransport|\bRTC\w+|\bcaches\b|BroadcastChannel|navigator\b(?!\.(canShare\b|share\(\{ files: \[file\] \}\)|clipboard\.writeText\b|storage\b|locks\b)).{0,20}|\b(window|globalThis|document|top|parent)\s*\[.{0,20}/g,
  'addresses given to an element or the window': /\.(src|srcset|action|formAction|ping|poster|cookie)\s*=[^=]|\.href\s*=(?!=)|setAttribute\(\s*['"`](src|href|action|style)|\blocation\s*(\.\w|\[|=[^=])|window\s*\.\s*(open|location)|url\(|https?:/g,
  'text turned into markup or code': /innerHTML|outerHTML|insertAdjacentHTML|document\s*\.\s*write|DOMParser|\beval\b|new Function|importScripts|\bimport\s*\((?!'\.{1,2}\/[\w./-]+\.js'\))|new (Shared)?Worker(?!\(new URL\('\.\/(draper\/)?sim\/worker\.js', import\.meta\.url\), \{ type: 'module' \}\))/g,
};
/* Every element the page builds goes through h(), whose attributes are plain words here: the only addresses are of things made on the device. */
const ADDRESS = /\b(href|src):\s*([^,}]+)/g, LOCAL = /^(url|picture)$/;

/* three.js, to draw the body with: the copy on this site (dress/vendor, through the page's import map), named and nothing else. It is not read here. */
const THREE = ['three', 'three/addons/controls/OrbitControls.js'];
export function scripts(root, entry = 'draper') {                   // the page's script (draper.js, or draper-next.js for the prototype) and everything it imports, to the end
  const seen = [], go = (f) => { if (seen.includes(f)) return; seen.push(f); const text = readFileSync(path.join(root, f), 'utf8'); for (const m of text.matchAll(/^\s*(?:import|export)\b[^'";]*?from\s*'([^']+)'|^\s*import\s*'([^']+)'|\bimport\s*\('([^']+)'\)/gm)) { const to = m[1] || m[2] || m[3]; if (THREE.includes(to)) continue; go(to.startsWith('.') ? path.posix.join(path.posix.dirname(f), to) : `(not ours) ${to}`); } };
  go(`${entry}.js`); return seen;
}
/* [[ok, sentence], …] */
export function wayOut(root, entry = 'draper') {
  const out = []; let files; try { files = scripts(root, entry); } catch (e) { return [[false, `a script loads something that is not here: ${e.message}`]]; }
  const read = Object.fromEntries(files.map((f) => [f, readFileSync(path.join(root, f), 'utf8')]));
  for (const [what, re] of Object.entries(WAYS)) { const hits = files.flatMap((f) => [...read[f].matchAll(re)].map((m) => `${f} "${m[0].slice(0, 40)}"`)); out.push([!hits.length, `${what}: ${hits.length ? hits.join('; ') : 'none'}`]); }
  const odd = files.flatMap((f) => [...read[f].matchAll(ADDRESS)].filter((m) => !LOCAL.test(m[2].trim())).map((m) => `${f} "${m[0].slice(0, 40)}"`)); out.push([!odd.length, `links and pictures point at things made on the device${odd.length ? `, but ${odd.join('; ')}` : ''}`]);
  const shares = files.flatMap((f) => [...read[f].matchAll(/navigator\.share\(/g)].map(() => f)); out.push(entry === 'draper' ? [shares.length === 1 && shares[0] === 'draper.js', `the share sheet is opened in one place, with a file the user asked for (${shares.join(', ') || 'nowhere'})`] : [shares.length === 0, `the share sheet is not used (${shares.join(', ') || 'nowhere'})`]);
  const page = readFileSync(path.join(root, `${entry}.html`), 'utf8'), policy = page.match(/<meta http-equiv="Content-Security-Policy" content="([^"]*)">/)?.[1] ?? '';
  out.push([POLICY.every((p) => policy.split('; ').includes(p)) && page.indexOf('Content-Security-Policy') < page.indexOf('<link'), `the page's own policy, before anything else loads: ${policy || 'missing'}`]);
  const code = [...page.matchAll(/<script([^>]*)>/g)].map((m) => m[1].trim()), away = [...page.matchAll(/(?:src|href)="(?:https?:)?\/\/([^/"]+)/g)].map((m) => m[1]);
  out.push([!/<(form|iframe|object|embed|video|audio)\b|\bon\w+=|\bping=/.test(page) && !away.length && code.join('|') === `type="importmap"|src="/pwa.js" defer|type="module" src="${entry}.js"` && [...(page.match(/<script type="importmap">([\s\S]*?)<\/script>/)?.[1] ?? '').matchAll(/":\s*"([^"]+)"/g)].every((m) => m[1].startsWith('./dress/vendor/')), `on the page no form, no frame, no other site${away.length ? `, but ${away.join(', ')}` : ''}`]);
  return out;
}
/* What is committed: a project, a card or a set of measurements in this repository has to be an invented one and say so. */
export function committed(repo) {
  if (!existsSync(path.join(repo, '.git'))) return [[true, 'not a checkout: nothing committed to look at']];
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '*.json', '*.sm2d', '*.smis', '*.val', '*.vit', '*.obj', '*.ply'], { cwd: repo, encoding: 'utf8', maxBuffer: 1e8 }).split('\n').filter(Boolean), bad = []; let seen = 0;
  const invented = (t) => /invented|PLACEHOLDER/.test(String(t || ''));
  for (const f of files) {
    if (/^(tools\/draper|draper)\//.test(f) && /\.(obj|ply)$/.test(f)) { bad.push(`${f} is a mesh`); continue; } if (!f.endsWith('.json') || !existsSync(path.join(repo, f))) continue;
    const text = readFileSync(path.join(repo, f), 'utf8'); if (!/"(em-fabric-card|em-fabric-cards|draper-project)"/.test(text.slice(0, 4000))) continue; let o; try { o = JSON.parse(text); } catch { bad.push(`${f} cannot be read`); continue; } seen++;
    const cards = [o.format === 'em-fabric-card' ? o : null, ...(o.cards || []).map((c) => c.card || c)].filter(Boolean); for (const c of cards) if (!invented(c.source)) bad.push(`${f}: the card "${c.name}" does not say it is invented`);
    if (o.format === 'draper-project') { if (!invented(o.source)) bad.push(`${f} does not say it is invented`); if ((o.images || []).length) bad.push(`${f} holds pictures`); }
  }
  return [[!bad.length, `${seen} cards and projects in the repository, all invented${bad.length ? `, but ${bad.join('; ')}` : ''}`]];
}
