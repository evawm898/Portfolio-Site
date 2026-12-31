#!/usr/bin/env node
/* shot-next.mjs — the pictures in docs/draper-usability-audit.md: the prototype at /draper-next at the Duo's two sizes, each with
   numbered marks on the things the document talks about. The marks are drawn on the page for the picture only.

     node tools/draper/shot-next.mjs [dir] [--all]        default docs/img/draper-usability

   Every state is reached the way a person reaches it: taps on the page and pencil taps on the drawing. */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url)), REPO = path.resolve(HERE, '../..'), OUT = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) || path.join(REPO, 'docs/img/draper-usability'));
const SIZES = { folded: [382, 618], unfolded: [626, 890] }, ALL = process.argv.includes('--all');      // --all: also the in-between states the document does not show
const require = createRequire(import.meta.url); let pw; for (const p of ['playwright', 'playwright-core', '/opt/node22/lib/node_modules/playwright']) { try { pw = require(p); break; } catch { /* next */ } } if (!pw) throw new Error('playwright not found');
const TYPE = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', woff2: 'font/woff2', svg: 'image/svg+xml', ico: 'image/x-icon', png: 'image/png' };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (!path.extname(p)) p += '.html'; const f = path.join(REPO, p); if (!f.startsWith(REPO) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPE[f.split('.').pop()] || 'application/octet-stream' }); return r.end(fs.readFileSync(f)); });
await new Promise((r) => srv.listen(0, r)); const base = `http://localhost:${srv.address().port}`, br = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
fs.mkdirSync(OUT, { recursive: true });

async function page(route, [w, h]) {
  const c = await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }), p = await c.newPage(); await p.goto(`${base}/${route}`); await p.waitForSelector('html[data-ready]'); const cdp = await c.newCDPSession(p);
  const frames = () => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const pen = (type, x, y) => cdp.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'pen' });
  const penTap = async (q) => { await pen('mousePressed', ...q); await pen('mouseReleased', ...q); await frames(); };
  const penDrag = async (a, b) => { await pen('mousePressed', ...a); for (let i = 1; i <= 6; i++) await pen('mouseMoved', a[0] + ((b[0] - a[0]) * i) / 6, a[1] + ((b[1] - a[1]) * i) / 6); await pen('mouseReleased', ...b); await frames(); };
  const spot = (piece, at, hook = '__next') => p.evaluate(([a, b, k]) => { const v = window[k].view, r = v.cv.getBoundingClientRect(), pl = v.place(a), pc = v.pat.pieces[a]; let q; if (typeof b === 'string') q = pc.points[b]; else { const e = pc.edges.find((x) => x.id === b.edge), A = pc.points[e.from], B = pc.points[e.to], c2 = e.curve && e.curve.length === 2 ? e.curve : [A, B], t = b.t, u = 1 - t; q = [0, 1].map((i) => u * u * u * A[i] + 3 * u * u * t * c2[0][i] + 3 * u * t * t * c2[1][i] + t * t * t * B[i]); } const s = v.px([q[0] + pl[0], q[1] + pl[1]]); return [s[0] + r.left, s[1] + r.top]; }, [piece, at, hook]);
  /* numbered marks: [[selector or [x, y], number, where ('l' left of it, 'r' right, 't' top, 'b' bottom, 'c' centre)], …] */
  const mark = (list) => p.evaluate((items) => { document.querySelectorAll('.audit-mark').forEach((e) => e.remove()); for (const [at, n, side = 'c'] of items) { let x, y; if (Array.isArray(at)) [x, y] = at; else { const e = document.querySelector(at); if (!e) continue; const r = e.getBoundingClientRect(); x = side === 'l' ? r.left : side === 'r' ? r.right : r.left + r.width / 2; y = side === 't' ? r.top : side === 'b' ? r.bottom : r.top + r.height / 2; } x = Math.max(12, Math.min(innerWidth - 12, x)); y = Math.max(12, Math.min(innerHeight - 12, y)); const m = document.createElement('div'); m.className = 'audit-mark'; m.textContent = n; m.style.cssText = `position:fixed;z-index:99;left:${x - 10}px;top:${y - 10}px;width:20px;height:20px;border-radius:10px;background:#fff;color:#000;font:600 12px/20px monospace;text-align:center;box-shadow:0 0 0 2px #000;pointer-events:none`; document.body.append(m); } }, list);
  const shot = async (name, marks = []) => { if (!ALL && /-(broken|fixed|dart|fabric)$/.test(name)) return; await frames(); await mark(marks); await p.screenshot({ path: path.join(OUT, `${name}.png`) }); await mark([]); };
  return { c, p, frames, penTap, penDrag, spot, shot };
}

for (const [size, wh] of Object.entries(SIZES)) {
  /* the current page, for the "before" pictures */
  { const t = await page('draper', wh), { p } = t; await t.shot(`now-${size}-first`, [['#tabs', 1, 'r'], ['#status', 2, 'r'], ['#errCount', 3]]); await p.click('#tab-file'); await t.shot(`now-${size}-file`, [['#tab-file', 1], ['#body', 2, 'b']]); await t.c.close(); }
  const t = await page('draper-next', wh), { p } = t;
  await t.shot(`next-${size}-home`, [['#homeMine, #homeNone', 1, 'l'], ['#home-demo-a', 2, 'r'], ['#home-bodice', 3, 'r'], ['#protoNote', 4, 'r']]);
  await p.click('#home-demo-a'); await p.waitForFunction(() => window.__next.pattern); await t.shot(`next-${size}-open`, [['#rail-fabric', 1, 'l'], ['#strip', 2, 'r'], ['#rail-check', 3, 'r'], ['#hint', 4, 't'], ['#panel', 5, 't'], ['#help', 6, 'b']]);
  await p.click('#hint-ok'); await p.click('#toHome'); await p.click('#home-bodice'); await p.waitForFunction(() => window.__next.pattern && Object.keys(window.__next.pattern.pieces).length === 2);
  /* a seam that does not match: the shoulder, after the back shoulder tip is dragged */
  { const a = await t.spot('back', 'shoulder_tip'); await t.penDrag(a, [a[0] + (size === 'folded' ? 5 : 9), a[1] + 1]); await t.shot(`next-${size}-broken`, [['#strip', 1, 'r'], ['#rail-check', 2, 'b'], [await t.spot('back', { edge: 'shoulder', t: 0.5 }), 3]]);
    await p.click('#strip'); await t.frames(); await t.shot(`next-${size}-walk`, [[await t.spot('front', { edge: 'shoulder', t: 0.35 }), 1], [await t.spot('back', { edge: 'shoulder', t: 0.35 }), 2], ['#ctxDiff', 3, 'r'], ['#ctx-true', 4, 't'], ['#hint', 5, 't']]);
    await p.click('#ctx-true'); await t.shot(`next-${size}-fixed`, [['#strip', 1, 'r'], ['#undoBar', 2, 'r']]); await p.click('#barClose'); }
  /* a dart being moved */
  { await t.penTap(await t.spot('front', 'bust_point')); await t.shot(`next-${size}-dart`, [[await t.spot('front', 'bust_point'), 1], ['#ctx-move-dart', 2, 'r']]); await p.click('#ctx-move-dart'); await t.penTap(await t.spot('front', { edge: 'armhole', t: 0.45 })); await t.shot(`next-${size}-dart-place`, [[await t.spot('front', { edge: 'armhole', t: 0.45 }), 1], ['#ctxSay', 2, 'r'], ['#ctx-apply', 3, 't']]); await p.click('#ctx-cancel'); }
  /* the labels and the gesture sheet */
  { await p.evaluate(() => { document.querySelector('#hint-ok')?.click(); document.querySelector('#ctx-seam-done')?.click(); }); await t.frames(); await p.evaluate(() => document.querySelector('#hint-ok')?.click()); await p.click('#help'); await t.shot(`next-${size}-labels`, [['#help', 1, 'b'], ['#helpBar', 2, 'r']]); await p.click('#help-gestures'); await t.shot(`next-${size}-gestures`); await p.click('#sheet-close'); await p.click('#help'); }
  /* check, and cut */
  { await p.click('#rail-check'); await t.shot(`next-${size}-check`, [['#ctxSeams', 1, 'r'], ['#rail-check', 2, 'r']]); await p.click('#rail-cut'); await t.shot(`next-${size}-cut`, [['#cut-pdf', 1, 't'], ['#cut-export', 2, 't']]); await p.click('#rail-fabric'); await t.shot(`next-${size}-fabric`); }
  /* the drape, on Demo B, with its frame-time readout */
  { await p.click('#toHome'); await p.click('#home-demo-b'); await p.waitForFunction(() => window.__next.pattern && /^Demo B/.test(window.__next.project.name)); await p.click('#strip'); await p.click('#drapeGo'); await p.waitForFunction(() => ['rest', 'failed'].includes(document.getElementById('drapeSay')?.dataset.state), null, { timeout: 240000 }); await t.frames(); await p.evaluate(() => document.getElementById('drapeStage').scrollIntoView({ block: 'start' })); await t.shot(`next-${size}-drape`, [['#drapePerf', 1, 'r'], ['#rail-drape', 2, 'r']]); }
  await t.c.close();
}
await br.close(); srv.close(); console.log(`wrote ${fs.readdirSync(OUT).length} pictures to ${OUT}`);
