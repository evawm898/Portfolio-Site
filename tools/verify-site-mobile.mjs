#!/usr/bin/env node
/* verify-site-mobile.mjs — every shipped page holds up on a phone, and on a foldable that resizes mid-use.

   WHY THIS EXISTS. The Dec 14 phone audit (docs/mobile-audit.md) found pages that scroll sideways between two
   breakpoints, desktop panels fixed over the whole canvas, 11 px inputs that make iOS zoom the page, and canvases
   that do not follow their box when the screen changes size. None of it is an error to a browser, and the
   palette gate cannot see any of it. This one loads every page the way a phone does.

   ENGINE: Playwright WebKit (iOS Safari's engine), isMobile + hasTouch + an iPhone user agent, DPR 3. If WebKit
   cannot launch the run FAILS; it never falls back to Chromium, because a pass in another engine says nothing
   about Safari.

   SIZES (CSS px): phone 390 × 844, the iPhone Duo's outer screen 466 × 678, its inner screen 626 × 890 and
   890 × 626 sideways (from mobile-audit.mjs's SIZES, one owner). Each page is loaded fresh at each size, then
   swept through 360–960 px, then put through the fold test.

   CLAUSES (a page's VALUE for a clause is its worst over every size it was measured at):
     M1  page-level horizontal overflow, in px, at the four sizes and every sweep width (360–960 / 40)   > 1 px fails
     M2  visible DOM text under 10 px (count of text nodes)                                                any fails
     M3  non-inline controls under 24 px on their short side (WCAG 2.2 AA; links and terms inside running
         text are exempt, 2.5.8's inline exception). 44 px is reported, never failed                        any fails
     M4  fixed / sticky PANELS (holding 3 or more controls) covering more than half the screen's AREA, other
         than a stage (a canvas, or an element a canvas / svg fills half of) or a full-screen element (≥ 90 % × 90 %).
         Area, not height: a full-height side panel 33 % wide is the tablet layout and works      any fails
     M5  canvases ON SCREEN whose backing store is under 0.9 × min(DPR, 2) × their box (the site's 2× cap,
         Eva's ruling), at load (top and 40 % in) at each size AND after each fold-test resize. Off-screen
         canvases are skipped: several pages size a canvas only when it scrolls into view                                      any fails
     M6  the fold test — load at outer, scroll in, move a slider, press Play, then resize to inner, sideways
         and back to outer — counts: a reload, a new script error, a moved slider that lost its value, and
         overflow the resize caused (more than a fresh load at that size shows)                              any fails
     M7  visible form controls under 16 px (iOS Safari zooms the page when one is focused)                   any fails
     M8  SVG text RENDERED under 8 px — reported only, a clause once the diagram-label fixes land
   EXCEPTIONS LIVE IN DESIGN.md ("Mobile exceptions"), never here:
     Not held       pages Eva ruled will not be fixed (tier 3); measured and reported, not failed
     Held to a ceiling   (page, clause, ceiling): the page may not get WORSE than the ceiling
   A ceiling whose reason starts "intermittent:" is a finding that comes and goes with load timing (measured both
   ways on one tree); it still may not exceed its ceiling, but reading 0 is not K0 — its fix PR deletes it by hand.
   Held both ways (K0): an exception whose page now scores 0 on that clause, a not-held page that passes every
   clause, an entry naming a page that is not shipped, or a duplicate entry fails the run — so every fix PR
   deletes its own rows and the list can only shrink.

   node tools/verify-site-mobile.mjs [--only <regex>] [--jobs 3] [--report] [--emit] [--negative-control]
     --report   print every finding and value without failing
     --emit     print a "Held to a ceiling" table of today's values (for the first landing, or after a fix)
*/
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { discover } from './verify-site-palette.mjs';
import { SIZES, INIT, MEASURE, INTERACT, STATE } from './mobile-audit.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const pw = (() => { for (const p of ['playwright', '/opt/node22/lib/node_modules/playwright', 'playwright-core']) { try { return require(p); } catch { /* next */ } } throw new Error('playwright not found'); })();

const DPR = 3;
const CAP = Math.min(DPR, 2);
const SWEEP = [...new Set([...Array.from({ length: 16 }, (_, i) => 360 + 40 * i), ...SIZES.map(s => s.w)])].sort((a, b) => a - b);
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
export const CLAUSES = ['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7'];
/* the script CDNs the tools load three.js / jsPDF / leaflet from, and Google Fonts (the page is measured in the
   type it ships in: with fallback fonts the index page overflows by 21 px that the real fonts do not). Every
   load waits for document.fonts.ready before measuring. Everything else off-origin is blocked. */
const ALLOWED_HOSTS = new Set(['127.0.0.1', 'cdn.jsdelivr.net', 'unpkg.com', 'cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com']);

/* ---------- DESIGN.md "Mobile exceptions" ---------- */
export function parseMobileExceptions(md) {
  const sec = name => { const m = new RegExp('^###\\s+' + name + '\\s*$', 'm').exec(md); if (!m) return null; const rest = md.slice(m.index + m[0].length); const n = rest.search(/^#{2,3}\s/m); return n < 0 ? rest : rest.slice(0, n); };
  const rows = t => t.split('\n').filter(l => /^\|\s*`/.test(l)).map(l => l.split('|').slice(1, -1).map(c => c.trim()));
  const code = c => (/`([^`]+)`/.exec(c || '') || [])[1];
  const nh = sec('Not held to the mobile gate'), ceil = sec('Held to a ceiling');
  return {
    found: nh !== null && ceil !== null,
    notHeld: nh ? rows(nh).map(r => code(r[0])).filter(Boolean) : [],
    ceilings: ceil ? rows(ceil).map(r => ({ page: code(r[0]), clause: code(r[1]), ceiling: Number(code(r[2])), intermittent: /^intermittent\b/i.test(r[3] || '') })).filter(e => e.page) : [],
  };
}

/* ---------- server, with in-memory overrides for the negative control ---------- */
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.glb': 'model/gltf-binary',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.wasm': 'application/wasm', '.mp4': 'video/mp4' };
function serve(overrides) {
  const server = http.createServer((req, res) => {
    let rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '');
    if (rel === '' || rel.endsWith('/')) rel += 'index.html';
    if (rel.split('/').includes('..')) { res.writeHead(404); res.end(); return; }
    if (overrides.has(rel)) { res.writeHead(200, { 'content-type': MIME[path.extname(rel)] || 'text/plain' }); res.end(overrides.get(rel)); return; }
    let file = path.join(REPO, rel);
    if (!fs.existsSync(file) && fs.existsSync(file + '.html')) file += '.html';
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end('404'); return; }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(r => server.listen(0, '127.0.0.1', () => r({ server, port: server.address().port })));
}

/* ---------- one page ---------- */
const benign = m => /ResizeObserver loop/.test(m);
const fontsReady = page => page.evaluate(() => Promise.race([document.fonts ? document.fonts.ready.then(() => 1) : 1, new Promise(r => setTimeout(r, 8000))])).catch(() => {});
async function context(browser, sz, rel) {
  const ctx = await browser.newContext({ viewport: { width: sz.w, height: sz.h }, deviceScaleFactor: DPR, isMobile: true, hasTouch: true, userAgent: IPHONE_UA, reducedMotion: 'no-preference' });
  await ctx.route('**/*', route => { const u = new URL(route.request().url()); if (ALLOWED_HOSTS.has(u.hostname) || u.protocol === 'data:' || u.protocol === 'blob:') route.continue(); else route.abort(); });
  await ctx.addInitScript(INIT);
  if (rel === 'artist-tracker.html') await ctx.addInitScript(() => { try { sessionStorage.setItem('artistTracker.unlocked', '1'); } catch { /* */ } });
  return ctx;
}
const canvasFails = cs => cs.filter(c => c.inView && c.cssW > 40 && c.cssH > 24 && (c.bw / c.cssW) < 0.9 * CAP).map(c => `${c.sel} ${(c.bw / c.cssW).toFixed(2)}× (${c.bw}px on ${c.cssW}px)`);

export async function measurePage(browser, port, rel) {
  const url = `http://127.0.0.1:${port}/${rel}`;
  const v = { M1: 0, M2: 0, M3: 0, M4: 0, M5: 0, M6: 0, M7: 0, M8: 0 };
  const why = { M1: [], M2: [], M3: [], M4: [], M5: [], M6: [], M7: [], M8: [], setup: [] };
  const fresh = {};   // overflow at each size on a fresh load, for M6
  for (const sz of SIZES) {
    const ctx = await context(browser, sz, rel); const page = await ctx.newPage();
    try {
      await page.goto(url, { waitUntil: 'load', timeout: 45000 }).catch(e => why.setup.push(`${sz.name}: load ${e.message.split('\n')[0]}`));
      await fontsReady(page);
      await page.waitForTimeout(900);
      const m = await page.evaluate(MEASURE);
      await page.evaluate(() => { const se = document.scrollingElement; if (se.scrollHeight > innerHeight * 1.5) window.scrollTo(0, Math.round(0.4 * (se.scrollHeight - innerHeight))); });
      await page.waitForTimeout(1100);   // a canvas sized when it scrolls into view gets the time to size itself
      const mid = await page.evaluate(MEASURE);
      fresh[sz.name] = m.overflowPx;
      if (m.overflowPx > v.M1) v.M1 = m.overflowPx;
      if (m.overflowPx > 1) why.M1.push(`${sz.name} +${m.overflowPx}px ${m.culprits.slice(0, 2).map(c => c.sel).join('; ')}`);
      if (m.text.under10 > v.M2) v.M2 = m.text.under10;
      if (m.text.under10) why.M2.push(`${sz.name} ${m.text.under10} (min ${m.text.min}px) ${m.text.samples.slice(0, 2).map(t => t.sel.split(' > ').pop()).join('; ')}`);
      if (m.taps.under24 > v.M3) v.M3 = m.taps.under24;
      if (m.taps.under24) why.M3.push(`${sz.name} ${m.taps.under24} (${m.taps.under44} under 44) ${m.taps.samples.filter(t => Math.min(t.w, t.h) < 24).slice(0, 2).map(t => `${t.sel.split(' > ').pop()} ${t.w}×${t.h}`).join('; ')}`);
      const big = mid.fixed.filter(f => !f.stage && f.controls >= 3 && !(f.frac >= 0.9 && f.wfrac >= 0.9) && f.frac * f.wfrac > 0.5);
      if (big.length > v.M4) v.M4 = big.length;
      if (big.length) why.M4.push(`${sz.name} ${big.map(f => `${f.sel.split(' > ').pop()} ${Math.round(f.frac * 100)}%×${Math.round(f.wfrac * 100)}%`).join('; ')}`);
      const cf = [...new Set([...canvasFails(m.canvases), ...canvasFails(mid.canvases)])];
      if (cf.length > v.M5) v.M5 = cf.length;
      if (cf.length) why.M5.push(`${sz.name} at load: ${cf.slice(0, 2).join('; ')}`);
      if (m.smallInputs.n > v.M7) v.M7 = m.smallInputs.n;
      if (m.smallInputs.n) why.M7.push(`${sz.name} ${m.smallInputs.n} (${[...new Set(m.smallInputs.samples.map(s => s.px + 'px'))].join(', ')})`);
      const svg8 = m.svgText.samples.filter(s => s.minPx < 8).reduce((a, s) => a + s.n, 0);
      if (svg8 > v.M8) v.M8 = svg8;
      if (svg8) why.M8.push(`${sz.name} ${svg8} under 8px (min ${m.svgText.min})`);
    } catch (e) { why.setup.push(`${sz.name}: ${e.message.split('\n')[0]}`); }
    await ctx.close();
  }
  { // width sweep
    const ctx = await context(browser, SIZES[0], rel); const page = await ctx.newPage();
    try {
      await page.goto(url, { waitUntil: 'load', timeout: 45000 }).catch(() => {});
      await fontsReady(page);
      await page.waitForTimeout(900);
      const bad = [];
      for (const w of SWEEP) {
        await page.setViewportSize({ width: w, height: w <= 700 ? Math.round(w * 1.43) : Math.round(w / 1.43) });
        await page.waitForTimeout(160);
        const o = await page.evaluate(() => { const vw = document.documentElement.clientWidth, se = document.scrollingElement; return Math.max(0, Math.max(se.scrollWidth, document.body.scrollWidth) - vw); });
        if (o > 1) bad.push(`${w}:+${o}`);
        if (o > v.M1) v.M1 = o;
      }
      if (bad.length) why.M1.push(`sweep ${bad.join(' ')}`);
    } catch (e) { why.setup.push(`sweep: ${e.message.split('\n')[0]}`); }
    await ctx.close();
  }
  { // fold test
    const [outer, up, side] = [SIZES[1], SIZES[2], SIZES[3]];
    const ctx = await context(browser, outer, rel); const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => { if (!benign(e.message)) errs.push(e.message.slice(0, 140)); });
    try {
      await page.goto(url, { waitUntil: 'load', timeout: 45000 }).catch(() => {});
      await fontsReady(page);
      await page.waitForTimeout(900);
      const act = await page.evaluate(INTERACT);
      await page.waitForTimeout(1200);
      const idx = act.slider ? act.slider.idx : null;
      const before = await page.evaluate(STATE, idx);
      let fails = 0;
      for (const sz of [up, side, outer]) {
        const e0 = errs.length;
        await page.setViewportSize({ width: sz.w, height: sz.h });
        await page.waitForTimeout(1500);
        const st = await page.evaluate(STATE, idx);
        const m = await page.evaluate(MEASURE);
        if (st.marker !== before.marker) { fails++; why.M6.push(`${sz.name}: the page reloaded`); }
        const ne = errs.slice(e0); if (ne.length) { fails++; why.M6.push(`${sz.name}: ${ne.length} new error(s): ${ne[0]}`); }
        if (idx !== null && st.slider !== before.slider) { fails++; why.M6.push(`${sz.name}: slider #${idx} ${before.slider} → ${st.slider}`); }
        if (m.overflowPx > (fresh[sz.name] || 0) + 4) { fails++; why.M6.push(`${sz.name}: +${m.overflowPx}px sideways after resizing (+${fresh[sz.name] || 0} on a fresh load)`); }
        const cf = canvasFails(m.canvases);
        if (cf.length > v.M5) v.M5 = cf.length;
        if (cf.length) why.M5.push(`after resizing to ${sz.name}: ${cf.slice(0, 2).join('; ')}`);
      }
      v.M6 = fails;
    } catch (e) { why.setup.push(`fold: ${e.message.split('\n')[0]}`); }
    await ctx.close();
  }
  return { page: rel, v, why };
}

/* ---------- the run ---------- */
export async function runAll({ overrides = new Map(), only = null, jobs = 3, designEdit = x => x, browser } = {}) {
  const design = designEdit(fs.readFileSync(path.join(REPO, 'DESIGN.md'), 'utf8'));
  const ex = parseMobileExceptions(design);
  const setup = [];
  if (!ex.found) setup.push('DESIGN.md has no "### Not held to the mobile gate" and "### Held to a ceiling" tables');
  const vfs = { overrides: new Map([...overrides].filter(([k]) => k.endsWith('.html'))) };
  let pages = discover(vfs).pages;
  for (const p of [...ex.notHeld, ...ex.ceilings.map(c => c.page)]) if (!pages.includes(p)) setup.push(`K0 ${p}: DESIGN.md declares a mobile exception for a page that is not a shipped page`);
  const keys = ex.ceilings.map(c => c.page + ' ' + c.clause);
  keys.forEach((k, i) => { if (keys.indexOf(k) !== i) setup.push(`K0 ${k}: declared twice`); });
  for (const c of ex.ceilings) if (!CLAUSES.includes(c.clause) || !(c.ceiling > 0)) setup.push(`K0 ${c.page} ${c.clause}: a ceiling must name M1–M7 and be a positive number`);
  for (const p of ex.notHeld) if (ex.ceilings.some(c => c.page === p)) setup.push(`K0 ${p}: both not held and held to a ceiling`);
  if (only) pages = pages.filter(p => only.test(p));
  const { server, port } = await serve(overrides);
  const results = []; const queue = [...pages];
  await Promise.all(Array.from({ length: jobs }, async () => { for (let rel; (rel = queue.shift());) results.push(await measurePage(browser, port, rel)); }));
  server.close();
  results.sort((a, b) => a.page.localeCompare(b.page));
  const findings = [];   // { page, id, msg }
  for (const r of results) {
    for (const s of r.why.setup) findings.push({ page: r.page, id: 'X0', msg: s });
    const notHeld = ex.notHeld.includes(r.page);
    for (const k of CLAUSES) {
      const ceil = ex.ceilings.find(c => c.page === r.page && c.clause === k);
      const val = r.v[k];
      if (notHeld) continue;
      if (ceil) {
        if (val > ceil.ceiling) findings.push({ page: r.page, id: k, msg: `${val} against a declared ceiling of ${ceil.ceiling} — ${r.why[k].slice(0, 3).join(' · ')}` });
        else if (val === 0 && !ceil.intermittent) findings.push({ page: r.page, id: 'K0', msg: `${k} now passes: delete its "Held to a ceiling" row in DESIGN.md` });
      } else if (val > 0) findings.push({ page: r.page, id: k, msg: `${val} — ${r.why[k].slice(0, 3).join(' · ')}` });
    }
    if (notHeld && CLAUSES.every(k => r.v[k] === 0)) findings.push({ page: r.page, id: 'K0', msg: 'passes every clause: delete its "Not held" row in DESIGN.md' });
  }
  return { results, findings, setup, ex, pages };
}

async function launch() {
  try { return await pw.webkit.launch(); }
  catch (e) { console.error('WebKit cannot launch: ' + e.message.split('\n')[0] + '\n(npx playwright install --with-deps webkit). This gate never falls back to another engine.'); process.exit(2); }
}

function print({ results, findings, setup, ex }, { report }) {
  for (const r of results) {
    const f = findings.filter(x => x.page === r.page);
    const tag = ex.notHeld.includes(r.page) ? 'not held' : f.length ? 'FAIL' : 'ok';
    console.log(`${tag.padEnd(8)} ${r.page.padEnd(44)} ${CLAUSES.map(k => `${k}:${r.v[k]}`).join(' ')}  M8:${r.v.M8}`);
    if (report) for (const k of [...CLAUSES, 'M8']) for (const w of r.why[k]) console.log(`           ${k} ${w}`);
    for (const x of f) console.log(`           ✕ ${x.id} ${x.msg}`);
  }
  for (const s of setup) console.log('✕ ' + s);
}

const NEG_BASE = 'viewport.html';
/* each mutant: one defect in a copy of a page that passes everything, and the ONE clause that must catch it */
export const MUTANTS = [
  { id: 'M1', why: 'a 900 px wide element', html: '<div style="width:900px;height:8px"></div>' },
  { id: 'M2', why: 'an 8 px line of text', html: '<p style="font-size:8px">tiny print</p>' },
  { id: 'M3', why: 'a 20 px button', html: '<button style="width:20px;height:20px;min-height:0;padding:0">x</button>' },
  { id: 'M4', why: 'a fixed panel over 60 % of the screen', html: '<div style="position:fixed;left:0;bottom:0;width:100%;height:60%;background:#0c0e0e;color:#e9ecec"><button>one</button> <button>two</button> <button>three</button></div>' },
  { id: 'M5', why: 'a canvas sized once at load and never on resize (fixed, so it stays on screen through the fold test)', html: '<canvas id="nc" style="position:fixed;top:0;left:0;width:100%;height:120px"></canvas><script>(function(){var c=document.getElementById("nc");var d=Math.min(2,devicePixelRatio);c.width=Math.round(c.clientWidth*d);c.height=Math.round(120*d);})();</script>', top: true },
  { id: 'M6', why: 'a resize handler that throws', html: '<script>addEventListener("resize",function(){throw new Error("negative control: resize handler throws")});</script>' },
  { id: 'M6', why: 'a resize handler that resets a slider', html: '<input type="range" id="nr" min="0" max="100" value="10" style="width:200px;height:44px"><script>addEventListener("resize",function(){document.getElementById("nr").value=10});</script>', top: true },
  // !important inline: tokens.css floors controls at 16 px on touch (PR A), so a regression has to beat that floor
  { id: 'M7', why: 'an 11 px select that overrides the 16 px floor', html: '<select style="font-size:11px !important;min-height:44px"><option>one</option></select>' },
  { id: 'K0', why: 'a stale ceiling (a passing page declared)', design: md => md.replace(/(### Held to a ceiling[\s\S]*?\n)(\|\s*`[^\n]*\n)/, `$1| \`${NEG_BASE}\` | \`M2\` | \`3\` | negative control |\n$2`) },
];

async function negativeControl(browser) {
  const base = fs.readFileSync(path.join(REPO, NEG_BASE), 'utf8');
  const clean = await runAll({ only: new RegExp('^' + NEG_BASE.replace('.', '\\.') + '$'), jobs: 1, browser });
  let ok = true;
  if (clean.findings.length || clean.setup.length) { console.log(`✕ the base page ${NEG_BASE} does not pass clean:`); print(clean, { report: true }); return false; }
  console.log(`base ${NEG_BASE}: clean`);
  for (const m of MUTANTS) {
    const overrides = new Map();
    if (m.html) overrides.set(NEG_BASE, m.top ? base.replace('<h1>', m.html + '<h1>') : base.replace('</body>', m.html + '</body>'));
    const r = await runAll({ overrides, only: new RegExp('^' + NEG_BASE.replace('.', '\\.') + '$'), jobs: 1, designEdit: m.design || (x => x), browser });
    const ids = [...new Set([...r.findings.map(f => f.id), ...r.setup.map(s => s.split(' ')[0])])];
    const good = ids.length === 1 && ids[0] === m.id;
    if (!good) ok = false;
    console.log(`${good ? 'caught ' : 'MISSED '} ${m.id} ${m.why} → ${ids.join(', ') || 'nothing'}${good ? '' : '  ' + JSON.stringify(r.findings.map(f => f.id + ' ' + f.msg)).slice(0, 300)}`);
  }
  return ok;
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
  const browser = await launch();
  const t0 = Date.now();
  if (args.includes('--negative-control')) {
    const ok = await negativeControl(browser);
    await browser.close();
    console.log(`NEGATIVE CONTROL: ${ok ? 'PASS — every mutant caught by the clause that names it, and no other' : 'FAIL'}  [${Math.round((Date.now() - t0) / 1000)} s]`);
    process.exit(ok ? 0 : 1);
  }
  const only = opt('--only', null) ? new RegExp(opt('--only')) : null;
  const res = await runAll({ only, jobs: +opt('--jobs', 3), browser });
  await browser.close();
  print(res, { report: args.includes('--report') });
  if (args.includes('--emit')) {
    console.log('\n| Page | Clause | Ceiling | Why |\n|---|---|---|---|');
    for (const r of res.results) if (!res.ex.notHeld.includes(r.page)) for (const k of CLAUSES) if (r.v[k] > 0) console.log(`| \`${r.page}\` | \`${k}\` | \`${r.v[k]}\` | ${r.why[k][0] ? r.why[k][0].replace(/\|/g, '/').slice(0, 110) : ''} |`);
  }
  const fail = res.findings.length + res.setup.length;
  console.log(`\nSITE MOBILE: ${res.results.length} pages (WebKit, DPR ${DPR}, ${SIZES.map(s => s.w + '×' + s.h).join(' / ')}, sweep ${SWEEP[0]}–${SWEEP[SWEEP.length - 1]}) · ${res.ex.notHeld.length} not held · ${res.ex.ceilings.length} ceilings · ${fail} finding(s)  [${Math.round((Date.now() - t0) / 1000)} s]`);
  console.log(args.includes('--report') || args.includes('--emit') ? 'VERDICT: (report only)' : fail ? 'VERDICT: FAIL' : 'VERDICT: PASS');
  process.exit(args.includes('--report') || args.includes('--emit') || !fail ? 0 : 1);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e); process.exit(1); });
