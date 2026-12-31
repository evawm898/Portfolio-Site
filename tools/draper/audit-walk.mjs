#!/usr/bin/env node
/* audit-walk.mjs — the task walkthroughs behind docs/draper-usability-audit.md, done on the real pages in Chromium at the Duo's
   two sizes, as a person who knows nothing would have to do them: every tap is counted, and so is every swipe that is needed
   only because the thing to tap is not on screen (a tab off the end of the tab strip, a button below the panel's fold).

     node tools/draper/audit-walk.mjs                 both pages, both sizes: a table, and JSON on the last line
     node tools/draper/audit-walk.mjs --page=draper   only the current page (or --page=next, the prototype)
     node tools/draper/audit-walk.mjs --shots=dir     keep a picture of the end of each task

   A swipe is counted as one for every 0.8 of the scroller's size that has to be moved. Each task checks that it really did what
   it says (the demo is open, the seam walks, the dart moved, the file came down), so a count is never for a task that failed.
   What this cannot count is the time spent looking for the right tab; the audit document names those places. */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url)), REPO = path.resolve(HERE, '../..'), args = process.argv.slice(2);
const flag = (n) => (args.find((a) => a.startsWith(`--${n}=`)) || '').slice(n.length + 3) || null, ONLY = flag('page'), SHOTS = flag('shots'), TASK = flag('task');
const SIZES = { folded: [382, 618], unfolded: [626, 890] };
const require = createRequire(import.meta.url); let pw; for (const p of ['playwright', 'playwright-core', '/opt/node22/lib/node_modules/playwright']) { try { pw = require(p); break; } catch { /* next */ } } if (!pw) throw new Error('playwright not found');
const TYPE = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', woff2: 'font/woff2', svg: 'image/svg+xml', ico: 'image/x-icon', png: 'image/png', webmanifest: 'application/manifest+json' };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (!path.extname(p)) p += '.html'; const f = path.join(REPO, p); if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPE[f.split('.').pop()] || 'application/octet-stream' }); return r.end(fs.readFileSync(f)); });
await new Promise((r) => srv.listen(0, r)); const base = `http://localhost:${srv.address().port}`, br = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

/* One person at one page. tap(selector) scrolls only as far as it must, and counts that. */
async function person(route, [w, h]) {
  const c = await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, acceptDownloads: true }), p = await c.newPage(), errors = [];
  p.on('pageerror', (e) => errors.push(e.message)); await p.goto(`${base}/${route}`); await p.waitForSelector('html[data-ready]', { timeout: 15000 }); const cdp = await c.newCDPSession(p);
  const n = { taps: 0, swipes: 0, typed: 0 }, frames = () => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const pen = (type, x, y) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'pen' });
  /* how far the nearest scroller must move, in swipes, for the element to be wholly on screen */
  const reach = (sel) => p.evaluate((s) => {
    const e = typeof s === 'string' ? document.querySelector(s) : null; if (!e) return null; let swipes = 0, k = e.parentElement;
    for (; k && k !== document.body; k = k.parentElement) {
      const cs = getComputedStyle(k), sy = /auto|scroll/.test(cs.overflowY) && k.scrollHeight > k.clientHeight + 1, sx = /auto|scroll/.test(cs.overflowX) && k.scrollWidth > k.clientWidth + 1; if (!sx && !sy) continue;
      const r = e.getBoundingClientRect(), b = k.getBoundingClientRect(), dy = sy ? Math.max(0, r.bottom - b.bottom, b.top - r.top) : 0, dx = sx ? Math.max(0, r.right - b.right, b.left - r.left) : 0;
      swipes += Math.ceil(dy / (0.8 * b.height)) + Math.ceil(dx / (0.8 * b.width)); e.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    return swipes;
  }, sel);
  const tap = async (sel) => { const s = await reach(sel); if (s === null) throw new Error(`nothing to tap: ${sel}`); n.swipes += s; n.taps++; await p.click(sel); await frames(); };
  const tapText = async (scope, text) => { const id = await p.evaluate(([sc, t]) => { const e = [...document.querySelectorAll(`${sc} button, ${sc} [role=button], ${sc} a`)].find((b) => b.textContent.trim().startsWith(t) && b.offsetParent); if (!e) return null; e.dataset.auditTap = '1'; return true; }, [scope, text]); if (!id) throw new Error(`no button "${text}" in ${scope}`); await tap('[data-audit-tap]'); await p.evaluate(() => document.querySelectorAll('[data-audit-tap]').forEach((e) => delete e.dataset.auditTap)); };
  const penTap = async (q, times = 1) => { for (let i = 0; i < times; i++) { await pen('mousePressed', ...q); await pen('mouseReleased', ...q); n.taps++; } await frames(); };
  const penDrag = async (a, b) => { await pen('mousePressed', ...a); for (let i = 1; i <= 6; i++) await pen('mouseMoved', a[0] + ((b[0] - a[0]) * i) / 6, a[1] + ((b[1] - a[1]) * i) / 6); await pen('mouseReleased', ...b); await frames(); };
  /* a place on the drawing, in page px: a named point, or a spot part-way along an edge (on the curve, if it is one) */
  const spot = (piece, at, hook = '__draper') => p.evaluate(([a, b, k]) => { const v = window[k].view, r = v.cv.getBoundingClientRect(), pl = v.place(a), pc = v.pat.pieces[a]; let q; if (typeof b === 'string') q = pc.points[b]; else { const e = pc.edges.find((x) => x.id === b.edge), A = pc.points[e.from], B = pc.points[e.to]; const c = e.curve && e.curve.length === 2 ? e.curve : [A, B], t = b.t, u = 1 - t; q = [0, 1].map((i) => u * u * u * A[i] + 3 * u * u * t * c[0][i] + 3 * u * t * t * c[1][i] + t * t * t * B[i]); } const s = v.px([q[0] + pl[0], q[1] + pl[1]]); return [s[0] + r.left, s[1] + r.top]; }, [piece, at, hook]);
  return { c, p, n, tap, tapText, penTap, penDrag, spot, frames, errors, w, h };
}

const walkBad = (u, hook = '__draper') => u.p.evaluate((k) => window[k].walk().filter((s) => !s.ok).map((s) => s.id), hook);
const pieces = (u, hook = '__draper') => u.p.evaluate((k) => Object.keys(window[k].pattern.pieces).length, hook);
const saved = async (u, doIt) => { const [d] = await Promise.all([u.p.waitForEvent('download', { timeout: 20000 }), doIt()]); return d.suggestedFilename(); };

/* ------------------------------------------------------------ the page as it is: /draper */
const DRAPER = {
  route: 'draper',
  tasks: {
    async 'open Demo A'(u) { await u.tap('#tab-file'); await u.tap('#demoA'); await u.p.waitForFunction(() => /^Demo A/.test(window.__draper.project.name)); const k = await pieces(u); return { done: true, note: `opens the block only: ${k} pieces, 0 of the design's steps. The 12-piece design needs its step file pasted under project > Steps, and that file is not on the page.` }; },
    async 'open Demo B'(u) { await u.tap('#tab-file'); await u.tap('#demoB'); await u.p.waitForFunction(() => /^Demo B/.test(window.__draper.project.name)); const k = await pieces(u); return { done: true, note: `opens the block only: ${k} pieces, no flutter sleeve. Same as Demo A.` }; },
    async 'find a seam that does not match and fix it'(u) {
      const a = await u.spot('back', 'shoulder_tip'); await u.penDrag(a, [a[0] + 26, a[1] + 4]); const bad = await walkBad(u); if (bad.join() !== 'shoulder') throw new Error(`the set-up did not break the shoulder: ${bad}`); u.n.taps = 0; u.n.swipes = 0;      // the set-up is not part of the task
      if (!(await u.p.evaluate(() => document.getElementById('tab-check').getAttribute('aria-selected') === 'true'))) await u.tap('#tab-check');
      await u.tap('#seams li[data-seam="shoulder"] .dp-seam'); await u.tapText('#seams li[data-seam="shoulder"]', 'true it'); await u.tap('#apply'); const left = await walkBad(u);
      return { done: left.length === 0, note: 'the canvas dashes the two edges in plum and the status line counts them, but nothing on the canvas leads to the fix: check tab, open the seam row, "true it" (which jumps to the change tab), apply.' };
    },
    async 'transfer a dart'(u) {
      await u.tap('#tab-change'); const op = await u.p.inputValue('#op'); if (op !== 'move-dart') { await u.tap('#op'); await u.p.selectOption('#op', 'move-dart'); u.n.taps++; }
      await u.penTap(await u.spot('front', { edge: 'armhole', t: 0.45 })); await u.tap('#apply'); const on = await u.p.evaluate(() => { const pc = window.__draper.pattern.pieces.front; return pc.darts.map((d) => d.id).join(); });
      return { done: /armhole|dart/.test(on) && !/^waist_dart$/.test(on), note: `the dart is now "${on}". "Move a dart" is one of ${await u.p.evaluate(() => document.getElementById('op').options.length)} operations in one drop-down under a tab called "change".` };
    },
    async 'add a point and delete it'(u) {
      const before = await u.p.evaluate(() => Object.keys(window.__draper.pattern.pieces.front.points).length), a = await u.spot('front', { edge: 'shoulder', t: 0.5 });
      await u.penTap(a, 2); const mid = await u.p.evaluate(() => Object.keys(window.__draper.pattern.pieces.front.points).length); await u.p.waitForTimeout(450); await u.penTap(a, 3); const after = await u.p.evaluate(() => Object.keys(window.__draper.pattern.pieces.front.points).length);
      return { done: mid === before + 1 && after === before, note: 'two taps add, three delete (with the undo bar). Nothing on screen says either gesture exists; the only description is in the canvas\'s label for screen readers.' };
    },
    async 'run the drape'(u) { await u.tap('#tab-drape'); await u.tap('#drapeGo'); await u.p.waitForFunction(() => ['building', 'running', 'rest'].includes(document.getElementById('drapeSay')?.dataset.state), null, { timeout: 60000 }); return { done: true, note: '"drape" is the last of 18 tabs.' }; },
    async 'export the project'(u) { await u.tap('#tab-project'); const f = await saved(u, () => u.tap('#exportProject')); return { done: /\.json$/.test(f), note: `saved ${f}. The file tab has a different "save a file" that saves the pattern without the project.` }; },
    async 'print'(u) { await u.tap('#tab-print'); const f = await saved(u, () => u.tap('#makePdf')); return { done: /\.pdf$/.test(f), note: `made ${f}.` }; },
  },
};

/* ------------------------------------------------------------ the prototype: /draper-next */
const N = '__next';
const NEXT = {
  route: 'draper-next',
  tasks: {
    async 'open Demo A'(u) { await u.tap('#home-demo-a'); await u.p.waitForFunction(() => window.__next.pattern && /^Demo A/.test(window.__next.project.name)); const k = await pieces(u, N); return { done: k >= 12, note: `opens the drafted design: ${k} pieces.` }; },
    async 'open Demo B'(u) { await u.tap('#home-demo-b'); await u.p.waitForFunction(() => window.__next.pattern && /^Demo B/.test(window.__next.project.name)); const k = await pieces(u, N); return { done: k >= 3, note: `opens the drafted design: ${k} pieces.` }; },
    async 'find a seam that does not match and fix it'(u) {
      await u.tap('#home-bodice'); await u.p.waitForFunction(() => window.__next.pattern); const a = await u.spot('back', 'shoulder_tip', N); await u.penDrag(a, [a[0] + 26, a[1] + 4]); const bad = await walkBad(u, N); if (bad.join() !== 'shoulder') throw new Error(`the set-up did not break the shoulder: ${bad}`); u.n.taps = 0; u.n.swipes = 0;
      await u.tap('#strip'); await u.tap('#ctx-true'); const left = await walkBad(u, N); return { done: left.length === 0, note: 'the status strip says what is wrong; a tap on it selects the seam, both edges light up with their lengths and the difference, and the fix is the first button of the panel.' };
    },
    async 'transfer a dart'(u) {
      await u.tap('#home-bodice'); await u.p.waitForFunction(() => window.__next.pattern); u.n.taps = 0; u.n.swipes = 0;
      await u.penTap(await u.spot('front', 'bust_point', N)); await u.tap('#ctx-move-dart'); await u.penTap(await u.spot('front', { edge: 'armhole', t: 0.45 }, N)); await u.tap('#ctx-apply'); const on = await u.p.evaluate(() => window.__next.pattern.pieces.front.darts.map((d) => d.id).join());
      return { done: !/^waist_dart$/.test(on), note: `the dart is now "${on}". Tap the dart, "move this dart", tap the new place, apply.` };
    },
    async 'add a point and delete it'(u) {
      await u.tap('#home-bodice'); await u.p.waitForFunction(() => window.__next.pattern); u.n.taps = 0; u.n.swipes = 0; const count = () => u.p.evaluate(() => Object.keys(window.__next.pattern.pieces.front.points).length), before = await count(), a = await u.spot('front', { edge: 'shoulder', t: 0.5 }, N);
      await u.penTap(a, 2); const mid = await count(); await u.p.waitForTimeout(450); await u.penTap(a, 3); const after = await count();
      return { done: mid === before + 1 && after === before, note: 'the same two gestures; the first-use hint and the cheat sheet name them, and a selected edge or corner says what a double or triple tap will do.' };
    },
    async 'run the drape'(u) { await u.tap('#home-demo-b'); await u.p.waitForFunction(() => window.__next.pattern); u.n.taps = 0; u.n.swipes = 0; await u.tap('#rail-drape'); await u.tap('#drapeGo'); await u.p.waitForFunction(() => ['building', 'running', 'rest'].includes(document.getElementById('drapeSay')?.dataset.state), null, { timeout: 60000 }); return { done: true, note: 'Drape is the fifth step of the rail, always on screen.' }; },
    async 'export the project'(u) { await u.tap('#home-bodice'); await u.p.waitForFunction(() => window.__next.pattern); u.n.taps = 0; u.n.swipes = 0; await u.tap('#rail-cut'); const f = await saved(u, () => u.tap('#cut-export')); return { done: /\.json$/.test(f), note: `saved ${f}. One save button, on the last step.` }; },
    async 'print'(u) { await u.tap('#home-bodice'); await u.p.waitForFunction(() => window.__next.pattern); u.n.taps = 0; u.n.swipes = 0; await u.tap('#rail-cut'); const f = await saved(u, () => u.tap('#cut-pdf')); return { done: /\.pdf$/.test(f), note: `made ${f}.` }; },
  },
};

const out = [];
for (const page of [DRAPER, NEXT]) {
  if (ONLY && ONLY !== page.route.replace('draper-', '')) continue; if (!fs.existsSync(path.join(REPO, `${page.route}.html`))) continue;
  for (const [size, wh] of Object.entries(SIZES)) for (const [name, run] of Object.entries(page.tasks)) {
    if (TASK && !name.includes(TASK)) continue; const u = await person(page.route, wh); let r;
    try { r = await run(u); } catch (e) { r = { done: false, note: `! ${e.message.split('\n')[0]}` }; }
    if (SHOTS) await u.p.screenshot({ path: path.join(SHOTS, `${page.route}-${size}-${name.replace(/\W+/g, '-')}.png` ) });
    out.push({ page: page.route, size, task: name, ...u.n, done: r.done, note: r.note, errors: u.errors }); console.log(`${page.route.padEnd(12)} ${size.padEnd(9)} ${name.padEnd(44)} ${String(u.n.taps).padStart(2)} taps ${String(u.n.swipes).padStart(2)} swipes  ${r.done ? 'done' : 'NOT DONE'}  ${r.note}${u.errors.length ? `  ERRORS ${u.errors.join(' | ')}` : ''}`);
    await u.c.close();
  }
}
await br.close(); srv.close(); console.log(JSON.stringify(out)); process.exit(out.some((r) => !r.done || r.errors.length) ? 1 : 0);
