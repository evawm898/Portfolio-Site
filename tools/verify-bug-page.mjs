#!/usr/bin/env node
/* verify-bug-page.mjs — the /bug page in headless Chromium: framing, the panel and
   its words (design doc §20.4, §20.5). The geometry is verify-bug.mjs's.

     PG1 the page loads with no error at 1440 x 900, 1024 x 768 and a phone's 390 x 844.
     PG2 in every view the whole bug lies in the part of the window left free by the
         title, the panel, the view bar and the outline editor, and fills at least
         three quarters of it one way or the other. Read off the drawn pixels.
     PG3 words: no label, button, option or section name over 28 characters, and none
         of the builder's own words ("Phase", "ROOT_", the section sign) anywhere on
         the page, titles and messages included.
     PG4 every control of PARAM_SPEC and WING_FIELDS is on the panel once; with every
         section open, each one its own rule shows can be seen; a closed section
         opens on at most five.
     PG5 the gallery opens on eight shapes, Show all shows the library, and the panel
         as it opens fits a 900 px window without scrolling.
     PG6 a slider on the move draws a draft; let go, the page holds exactly the bug
         buildBug() gives for the same settings.
     PG7 Get SVG and Get STL are on screen at every size, however far the panel is
         scrolled, and SVG is one click from any view.

   --negative-control serves broken copies of the page's own files and requires each
   to fail the check that names it. */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { PARAM_SPEC, WING_FIELDS, WING_LIBRARY } from '../bug-geometry.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), NEG = process.argv.includes('--negative-control');
const pw = (() => { for (const base of [ROOT + '/', '/opt/node-tools/node_modules/', '/opt/node22/lib/node_modules/']) for (const n of ['playwright', 'playwright-core']) { try { return createRequire(base)(n); } catch {} } throw new Error('playwright is not installed'); })();
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/json' };
const SIZES = [['desktop', 1440, 900, false], ['laptop', 1024, 768, false], ['phone', 390, 844, true]];
const MAX_LABEL = 28, WORDS = ['Phase', 'ROOT_', '§'];

/* One server a tree: `swap` [file, from, to] is the negative control's broken copy. */
const serve = async (swap) => { const server = http.createServer((q, r) => {
  const rel = decodeURIComponent(new URL(q.url, 'http://x').pathname).slice(1), p = path.join(ROOT, rel);
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
  let body = fs.readFileSync(p); if (swap && rel === swap[0]) body = [swap[1]].flat().reduce((t, a, i) => t.replace(a, () => [swap[2]].flat()[i]), body.toString());
  r.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); r.end(body);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok)); return server; };
const browser = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const three = [path.join(ROOT, 'node_modules/three'), '/opt/node-tools/node_modules/three'].find((d) => fs.existsSync(d));

async function open(server, [, w, h, mobile]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile }), page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(90000);
  page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.route('**cdn.jsdelivr.net/**', (rt) => { const rel = new URL(rt.request().url()).pathname.replace(/^\/npm\/three@[\d.]+\//, ''); return rt.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(three, rel)) }); });
  await page.route('**fonts.g*.com/**', (rt) => rt.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  await page.goto(`http://127.0.0.1:${server.address().port}/bug.html`);
  await page.waitForFunction(() => window.__bug && window.__bug.getParams, null, { timeout: 60000 }).catch(() => errors.push('the page did not start'));
  await page.waitForTimeout(500);
  return { page, errors, close: () => ctx.close() };
}
/* The drawn bug's box in CSS px: the WebGL canvas's own pixels against the
   background, or the SVG's drawn paths. */
const drawnBox = (page) => page.evaluate(() => {
  const svg = document.getElementById('svgStage');
  if (!svg.hidden) { let b = null; for (const p of svg.querySelectorAll('path[data-part]')) { const r = p.getBoundingClientRect(); b = b ? { l: Math.min(b.l, r.left), t: Math.min(b.t, r.top), r: Math.max(b.r, r.right), b: Math.max(b.b, r.bottom) } : { l: r.left, t: r.top, r: r.right, b: r.bottom }; } return b; }
  window.__bug.render();
  const c = document.getElementById('bug-canvas'), k = document.createElement('canvas'); k.width = Math.round(innerWidth / 2); k.height = Math.round(innerHeight / 2);
  const x = k.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0, k.width, k.height);
  const d = x.getImageData(0, 0, k.width, k.height).data, bg = [d[0], d[1], d[2]], b = { l: 1e9, t: 1e9, r: -1, b: -1 };
  for (let j = 0, i = 0; j < k.height; j++) for (let q = 0; q < k.width; q++, i += 4) if (Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) > 24) { b.l = Math.min(b.l, q); b.r = Math.max(b.r, q + 1); b.t = Math.min(b.t, j); b.b = Math.max(b.b, j + 1); }
  return { l: 2 * b.l, t: 2 * b.t, r: 2 * b.r, b: 2 * b.b };
});
/* This gate's own reading of the free part of the window, from the boxes on it. */
const freeBox = (page) => page.evaluate(() => {
  const R = (s) => { const e = document.querySelector(s); if (!e || e.hidden) return null; const r = e.getBoundingClientRect(); return r.width ? r : null; };
  const P = R('.bg-panel'), T = R('.bg-header'), V = R('.bg-viewbar'), E = R('.bg-edbar'), below = P.top > innerHeight / 3;
  return below ? { l: 0, r: innerWidth, t: Math.min(T.bottom, V.top - 80), b: V.top } : { l: 0, r: P.left, t: Math.max(V.bottom, T.bottom), b: E ? E.top : innerHeight };
});
async function setView(page, v) { await page.click(v === 'svg' ? '#viewToggle [data-main="svg"]' : `#viewButtons [data-view="${v}"]`); await page.waitForTimeout(250); }

const PICK = process.argv.includes('--mutant') ? process.argv[process.argv.indexOf('--mutant') + 1] : null;   // iteration: the mutants of one clause
async function run(sizes = SIZES, swap = null) {
  const server = await serve(swap);
  const out = [], ok = (c, m) => out.push([!!c, m]);
  const words = async (page) => page.evaluate(() => {
    const vis = [document.title], short = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode());) if (!/^(SCRIPT|STYLE|TITLE)$/.test(n.parentElement.tagName) && n.data.trim()) vis.push(n.data.trim());
    for (const e of document.querySelectorAll('[title],[placeholder],[aria-label]')) for (const a of ['title', 'placeholder', 'aria-label']) if (e.getAttribute(a)) vis.push(e.getAttribute(a));
    for (const e of document.querySelectorAll('.bg-panel summary, .bg-panel button, .bg-panel option, .bg-panel label > span, .bg-panel .bg-bool label, .bg-viewbar button, .bg-edbar button')) short.push(e.textContent.replace(/[↓\s]+/g, ' ').trim());
    return { vis, short };
  });
  await Promise.all(sizes.map(async (S) => {
    const { page, errors, close } = await open(server, S), nm = S[0], bad = [], fills = [];
    try {
      for (const v of ['three', 'top', 'front', 'side', 'svg']) {
        await setView(page, v);
        const D = await drawnBox(page), F = await freeBox(page), fill = Math.max((D.r - D.l) / (F.r - F.l), (D.b - D.t) / (F.b - F.t));
        fills.push(`${v} ${fill.toFixed(2)}`);
        if (D.l < F.l - 2 || D.r > F.r + 2 || D.t < F.t - 2 || D.b > F.b + 2) bad.push(`${v}: the bug spans ${[D.l, D.t, D.r, D.b].map(Math.round)} and ${[F.l, F.t, F.r, F.b].map(Math.round)} is free`);
        if (!(fill >= 0.75)) bad.push(`${v}: the bug fills ${fill.toFixed(2)} of the free space`);
      }
      ok(!bad.length, `PG2: ${nm}: the bug is whole and fills the free space in every view (${fills.join(', ')})${bad.length ? ' — ' + bad.join('; ') : ''}`);
      const ex = await page.evaluate(() => { const P = document.querySelector('.bg-panel'), res = []; for (const y of [0, 1e6]) { document.querySelectorAll('.bg-panel details').forEach((d) => { d.open = true; }); P.scrollTop = y; for (const id of ['exportSvg', 'exportStl']) { const r = document.getElementById(id).getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); res.push(!!t && t.id === id); } } return res; });
      ok(ex.every(Boolean), `PG7: ${nm}: both export buttons are on screen at the top and the foot of the open panel`);
      if (nm === 'desktop') {
        await page.reload(); await page.waitForFunction(() => window.__bug && window.__bug.getParams); await page.waitForTimeout(900);
        const g = await page.evaluate(() => { const P = document.querySelector('.bg-panel'), n = () => [...document.querySelectorAll('#wlGrid button')].filter((b) => !b.hidden).length, a = n(), fits = P.scrollHeight <= P.clientHeight + 1, h = P.scrollHeight; document.getElementById('wlAll').click(); const b = n(); document.getElementById('wlAll').click(); return { a, b, fits, h }; });
        ok(g.a === 8 && g.b === WING_LIBRARY.length && g.fits, `PG5: the gallery opens on ${g.a} shapes and shows ${g.b} of ${WING_LIBRARY.length}; the panel as it opens is ${g.h} px and ${g.fits ? 'fits' : 'does NOT fit'}`);
        const ids = [...PARAM_SPEC.map((s) => s.id), ...WING_FIELDS.map((f) => `wf-${f.id}`)], p0 = await page.evaluate(() => window.__bug.getParams());
        const shown = [...PARAM_SPEC.filter((s) => !s.visibleWhen || s.visibleWhen(p0)).map((s) => s.id), ...WING_FIELDS.filter((f) => !f.visibleWhen || f.visibleWhen(p0.wings.first, p0)).map((f) => `wf-${f.id}`)];
        const c = await page.evaluate(({ ids, shown }) => {
          const D = [...document.querySelectorAll('.bg-panel details')], res = { missing: [], unseen: [], first: {} };
          for (const d of D) d.open = false;
          for (const d of document.querySelectorAll('#controls > details.bg-sec')) { d.open = true; res.first[d.querySelector('summary').textContent] = [...d.querySelectorAll('.bg-ctrl')].filter((e) => e.checkVisibility()).length; }
          for (const d of D) d.open = true;
          for (const id of ids) if (document.querySelectorAll(`.bg-panel [id="${id}"]`).length !== 1) res.missing.push(id);
          for (const id of shown) { const e = document.getElementById(id); if (!e || !e.closest('.bg-ctrl').checkVisibility()) res.unseen.push(id); }
          return res;
        }, { ids, shown });
        const over = Object.entries(c.first).filter(([, n]) => n > 5);
        ok(!c.missing.length && !c.unseen.length && !over.length, `PG4: all ${ids.length} controls are on the panel once, the ${shown.length} that apply can be seen, and a section opens on at most five (${Object.entries(c.first).map(([k, n]) => `${k} ${n}`).join(', ')})${c.missing.length ? ' — missing or doubled: ' + c.missing : ''}${c.unseen.length ? ' — cannot be seen: ' + c.unseen : ''}${over.length ? ' — over five: ' + over : ''}`);
        // PG3, with the messages of the page's own actions on it
        const all = { vis: [], short: [] }, take = async () => { const w = await words(page); all.vis.push(...w.vis); all.short.push(...w.short); };
        await take();
        for (const act of ["document.getElementById('randomBtn').click()", "document.getElementById('specimenBtn').click()", 'window.__bug.applyShape(58)', "(() => { const e = document.getElementById('wingPairs'); e.value = 4; e.dispatchEvent(new Event('input', { bubbles: true })); })()", "(() => { const e = document.getElementById('bodyType'); e.value = 'spider'; e.dispatchEvent(new Event('input', { bubbles: true })); })()", "document.getElementById('resetBtn').click()"]) { await page.evaluate(act); await page.waitForTimeout(700); await take(); }
        await setView(page, 'svg'); const at = await page.evaluate(() => window.__bug.wingScreen(0)); await page.mouse.click(...(Array.isArray(at) ? at : [at.x, at.y])); await page.waitForTimeout(400); await take();
        const long = [...new Set(all.short.filter((t) => t.length > MAX_LABEL))], ban = [...new Set(all.vis.filter((t) => WORDS.some((w) => t.includes(w))))];
        ok(!long.length && !ban.length && all.short.length > 100, `PG3: ${new Set(all.short).size} labels, none over ${MAX_LABEL} characters, and none of ${WORDS.join(' ')} in ${new Set(all.vis).size} texts${long.length ? ' — too long: ' + long.join(' | ') : ''}${ban.length ? ' — builder words: ' + ban.map((t) => t.slice(0, 60)).join(' | ') : ''}`);
        // PG6
        await setView(page, 'three'); await page.evaluate(() => { document.querySelectorAll('.bg-panel details').forEach((d) => { d.open = d.dataset.sec === 'wings'; }); document.getElementById('cutOpen').scrollIntoView({ block: 'center' }); });
        const tri = () => page.evaluate(() => window.__bug.modelInfo()), r = await page.locator('#cutOpen').boundingBox(), y = r.y + r.height / 2;
        await page.mouse.move(r.x + r.width * 0.5, y); await page.mouse.down(); let held = await tri(); for (let k = 0; k < 40 && !held.draft; k++) { await page.mouse.move(r.x + r.width * (0.55 + 0.01 * (k % 10)), y); await page.waitForTimeout(30); held = await tri(); }
        await page.mouse.up(); await page.waitForTimeout(2500); const after = await tri();
        const same = await page.evaluate(async () => { const G = await import('/bug-geometry.js'), m = G.buildBug(window.__bug.getParams()), s = window.__bug.modelInfo(); let h = 0; for (const x of m.positions) h = (Math.imul(h, 31) + Math.round(x * 1e6)) | 0; return { n: m.triangleCount === s.triangles, h: h === s.hash }; });
        ok(held.draft && !after.draft && same.n && same.h && held.triangles < after.triangles, `PG6: held, the page draws a draft of ${held.triangles} triangles; let go, it holds the ${after.triangles}-triangle bug buildBug gives${held.draft ? '' : ' — no draft while held'}${after.draft ? ' — STILL a draft after release' : ''}${same.n && same.h ? '' : ' — NOT the same bug'}`);
      }
    } catch (e) { ok(false, `PG1: ${nm}: the run stopped: ${e.message.split('\n')[0]}`); }
    ok(!errors.length, `PG1: ${nm}: no page error${errors.length ? ' — ' + errors.slice(0, 2).join(' | ').slice(0, 300) : ''}`);
    await close();
  }));
  server.close(); return out.sort((a, b) => (a[1] < b[1] ? -1 : 1));
}

// [what, file, from, to, clause]
let MUTANTS = [
  ['the picture is centred in the window, not in the free space', 'bug.js', 'w / 2 - (A.l + A.r) / 2, h / 2 - (A.t + A.b) / 2, w, h);\n  camera.near', '0, 0, w, h);\n  camera.near', 'PG2'],
  ['a label is a sentence again', 'bug-geometry.js', "'Thickness taper'", "'Edge — thickness tapers root to margin'", 'PG3'],
  ['a control is left off the panel', 'bug.js', 'for (const s of PARAM_SPEC) {\n  const w = makeCtrl', "for (const s of PARAM_SPEC) {\n  if (s.id === 'wingJunction') { ctrlEl[s.id] = makeCtrl(s, s.id, () => {}); continue; }\n  const w = makeCtrl", 'PG4'],
  ['the gallery opens whole', 'bug.js', 'let wlAll = false;', 'let wlAll = true;', 'PG5'],
  // (two things replace a draft, the release and the resting hand: both are cut)
  ['the draft stays after the slider is let go', 'bug.js', ['sliding = false; setTimeout', 'if (modelStale) { const draft'], ['if (1) return; setTimeout', 'if (0) { const draft'], 'PG6'],
  ['the export buttons scroll away', 'bug.html', '.bg-foot{position:sticky;', '.bg-foot{position:static;', 'PG7'],
];

if (PICK) MUTANTS = MUTANTS.filter((m) => m[4] === PICK);
let fail = 0;
if (!NEG) { for (const [c, m] of await run()) { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) fail++; } console.log(fail ? `\nVERDICT: FAIL (${fail})` : '\nVERDICT: PASS'); }
else {
  for (const [name, f, froms] of MUTANTS) for (const from of [froms].flat()) { const n = fs.readFileSync(path.join(ROOT, f), 'utf8').split(from).length - 1; if (n !== 1) { console.log(`ANCHOR ${name}: matches ${n} times (must be exactly 1)`); fail++; } }
  if (!fail) for (let i = 0; i < MUTANTS.length; i += 3) await Promise.all(MUTANTS.slice(i, i + 3).map(async ([name, f, from, to, clause]) => {   // three at a time
    const bad = (await run(SIZES.slice(0, 1), [f, from, to])).filter(([c]) => !c).map(([, m]) => m), hit = bad.find((m) => m.startsWith(`${clause}:`));
    console.log(`${hit ? 'CAUGHT' : 'MISSED'} ${name} by ${clause}  — ${(hit || bad[0] || 'nothing fired').slice(0, 260)}`); if (!hit) fail++;
  }));
  console.log(fail ? '\nNEGATIVE CONTROL FAIL' : '\nNEGATIVE CONTROL PASS — every mutation caught by the check that names it.');
}
await browser.close(); process.exit(fail ? 1 : 0);
