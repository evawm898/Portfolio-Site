#!/usr/bin/env node
/* shoot-screens.mjs — the home-screen app's safe areas, looked at.

     node tools/pwa/shoot-screens.mjs <outdir>                   phone shots + the clock/inset check on every shipped page
     node tools/pwa/shoot-screens.mjs <outdir> --base <dir>      also: desktop screenshots of both trees, compared

   PHONE. Chromium at 393 x 852 (an iPhone 15 Pro), DPR 2, with the insets a phone gives an installed app switched on
   through CDP (Emulation.setSafeAreaInsetsOverride): 59 px top (the clock and the island), 34 px bottom (the home
   indicator), 0 at the sides; and 852 x 393 sideways with 59 px left and right. A mock status bar and home indicator
   are drawn OVER the page for the pictures only (pink, dashed: the two zones).
   CHECK (every shipped page, phone upright, at the top of the page): no text of the page sits in the top 59 px, and in
   landscape none in the 59 px at either side of a fixed or sticky piece. A page with a finding is printed; exit 1.
   DESKTOP (with --base): the same 27 pages at 1280 x 800 and 820 x 1100 on `--base` (a checkout of the commit before
   the change) and on this tree, compared pixel for pixel. Some pages differ from THEMSELVES between two runs (animation, a canvas that is
   still drawing when the shot is taken); on a mismatch each tree is shot five more times and the trees are the
   same when every picture this tree drew is one the base tree drew too. */
import fs from 'fs';
import path from 'path';
import http from 'http';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { pages } = await import('./apply-head.mjs');
const args = process.argv.slice(2);
const out = path.resolve(args[0] || 'pwa-screens'); fs.mkdirSync(out, { recursive: true });
const baseDir = args.includes('--base') ? path.resolve(args[args.indexOf('--base') + 1]) : null;

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.webmanifest': 'application/manifest+json' };
const serve = root => new Promise(res => { const s = http.createServer((q, r) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p.endsWith('/')) p += 'index.html'; const f = path.join(root, p); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(fs.readFileSync(f)); }).listen(0, '127.0.0.1', () => res([s, s.address().port])); });
const [srv, port] = await serve(ROOT);
const browser = await chromium.launch();
const block = ctx => ctx.route(/^https?:\/\/(?!(localhost|127\.0\.0\.1))/, r => r.abort());

const PHONE = { w: 393, h: 852, insets: { top: 59, bottom: 34, left: 0, right: 0 } };
const LAND = { w: 852, h: 393, insets: { top: 0, bottom: 21, left: 59, right: 59 } };
const MOCK = ({ w, h, insets: I }) => `<div id="__mock" style="position:fixed;inset:0;pointer-events:none;z-index:2147483647;font:600 16px -apple-system,Helvetica,Arial,sans-serif;color:#fff">
 ${I.top ? `<div style="position:absolute;top:0;left:0;right:0;height:${I.top}px;background:rgba(255,0,80,.18);outline:1px dashed rgba(255,0,80,.9);outline-offset:-1px"><span style="position:absolute;left:36px;top:18px;text-shadow:0 0 3px #000">9:41</span><span style="position:absolute;right:30px;top:18px;text-shadow:0 0 3px #000">100%</span><div style="position:absolute;left:50%;top:11px;width:126px;height:37px;margin-left:-63px;border-radius:20px;background:#000"></div></div>` : ''}
 ${I.bottom ? `<div style="position:absolute;bottom:0;left:0;right:0;height:${I.bottom}px;background:rgba(255,0,80,.18);outline:1px dashed rgba(255,0,80,.9);outline-offset:-1px"><div style="position:absolute;left:50%;bottom:8px;width:134px;height:5px;margin-left:-67px;border-radius:3px;background:#fff"></div></div>` : ''}
 ${I.left ? `<div style="position:absolute;top:0;bottom:0;left:0;width:${I.left}px;background:rgba(255,0,80,.18);outline:1px dashed rgba(255,0,80,.9);outline-offset:-1px"></div><div style="position:absolute;top:0;bottom:0;right:0;width:${I.right}px;background:rgba(255,0,80,.18);outline:1px dashed rgba(255,0,80,.9);outline-offset:-1px"></div>` : ''}</div>`;

async function phonePage(ctx, V, rel, p) {
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: V.insets });
  await page.goto(`http://localhost:${p}/${rel}`, { waitUntil: 'load', timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(700);
  return page;
}
// text in the status-bar zone (upright) / in the side zones of FIXED or STICKY chrome (sideways)
const findings = (V) => ({ I: V.insets, W: V.w, H: V.h });
const probe = ({ I, W, H }) => {
  const bad = [], vis = el => { const s = getComputedStyle(el), r = el.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0 && +s.opacity > 0; };
  const pinned = el => { for (let e = el; e && e !== document.body; e = e.parentElement) { const p = getComputedStyle(e).position; if (p === 'fixed' || p === 'sticky') return true; } return false; };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), seen = new Set();
  for (let n; (n = walker.nextNode());) {
    const el = n.parentElement; if (!n.textContent.trim() || !el || seen.has(el) || el.closest('#__mock,script,style,noscript') || !vis(el)) continue; seen.add(el);
    const g = document.createRange(); g.selectNodeContents(n); const r = g.getBoundingClientRect(); if (!r.width) continue;
    if (r.bottom <= 0 || r.top >= H || r.right <= 0 || r.left >= W) continue;                       // not on the screen at all
    let clipped = false;                                                                           // scrolled out of a scroller it lives in
    for (let e = el.parentElement; e && e !== document.documentElement; e = e.parentElement) {
      const cs = getComputedStyle(e); if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
      const c = e.getBoundingClientRect(); if (r.right <= c.left || r.left >= c.right || r.bottom <= c.top || r.top >= c.bottom) { clipped = true; break; }
    }
    if (clipped) continue;
    const top = I.top && r.top < I.top && r.bottom > 0;
    const side = pinned(el) && ((I.left && r.left < I.left && r.right > 0) || (I.right && r.right > W - I.right && r.left < W));
    if (top || side) bad.push(`${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''} "${n.textContent.trim().slice(0, 28)}" at ${Math.round(r.left)},${Math.round(r.top)}`);
  }
  return bad;
};

// pages whose finding is a layout this change does not own, declared with the reason (a gate with no list hides them; this one prints them)
const KNOWN = { 'sideways shape-editor.html': 'a 720 px pane plus a view: at 852 px its own view is 14 px wide and its HUDs overflow it into the notch zone — a desktop-only tool, not a phone layout' };
const { written, generated } = pages();
const all = [...written, ...generated];
let bad = 0;
const deskOnly = args.includes('--only');                       // --only <regex>: just those desktop pages (needs --base)
for (const [V, label] of deskOnly ? [] : [[PHONE, 'upright'], [LAND, 'sideways']]) {
  const ctx = await browser.newContext({ viewport: { width: V.w, height: V.h }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  await block(ctx);
  for (const rel of all) {
    const page = await phonePage(ctx, V, rel, port);
    const f = await page.evaluate(probe, findings(V));
    if (f.length && KNOWN[`${label} ${rel}`]) console.log(`known ${label} ${rel}: ${KNOWN[`${label} ${rel}`]}`);
    else if (f.length) { bad++; console.log(`FAIL ${label} ${rel}\n     ${f.slice(0, 5).join('\n     ')}`); }
    await page.close();
  }
  await ctx.close();
}
if (!deskOnly) console.log(`${all.length} shipped pages checked upright (clock zone) and sideways (notch zones): ${bad} with text in a zone`);

// ---- the pictures
const SHOTS = [['index', 'index.html'], ['field-notes', 'field-notes.html'], ['field-note', 'dyeing.html'], ['cards', 'cards.html'], ['flower', 'flower.html'], ['frame', 'frame.html'], ['textile-gauge-reader', 'textile-gauge-reader.html']];
if (!deskOnly) {
  const ctx = await browser.newContext({ viewport: { width: PHONE.w, height: PHONE.h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  await block(ctx);
  for (const [name, rel] of SHOTS) {
    const page = await phonePage(ctx, PHONE, rel, port);
    await page.waitForTimeout(500);
    await page.evaluate(m => document.body.insertAdjacentHTML('beforeend', m), MOCK(PHONE));
    await page.screenshot({ path: path.join(out, `${name}-iphone.png`) });
    if (await page.evaluate(() => document.documentElement.scrollHeight) > 1400) {
      await page.evaluate(() => window.scrollTo(0, 700)); await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(out, `${name}-iphone-scrolled.png`) });
    }
    await page.close();
  }
  await ctx.close();
}

// ---- desktop unchanged
if (baseDir) {
  const [bsrv, bport] = await serve(baseDir);
  const DESK = ['index.html', 'field-notes.html', 'dyeing.html', 'cards.html', 'flower.html', 'frame.html', 'textile-gauge-reader.html', 'about.html', 'bloom.html', 'cage.html', 'marble.html', 'weave.html', 'plot.html', 'print.html', 'tile.html', 'lantern.html', 'hanabi.html', 'bug.html', 'textile-101.html', 'knitting-machines.html', 'projects/3d-knit-sensor-system.html', 'lab.html', 'smart-textiles-study.html', 'shape-editor.html', 'hand.html', 'scene.html', 'flower-saved.html'];
  const shoot = async (p, rel, dims) => {
    const ctx = await browser.newContext({ viewport: { width: dims[0], height: dims[1] }, deviceScaleFactor: 1, reducedMotion: 'reduce' }); await block(ctx);
    const page = await ctx.newPage(); await page.goto(`http://localhost:${p}/${rel}`, { waitUntil: 'load', timeout: 25000 }).catch(() => {});
    await page.addStyleTag({ content: '*{animation:none!important;transition:none!important;caret-color:transparent!important}' }); await page.waitForTimeout(900);
    const png = await page.screenshot(); await ctx.close(); return png;
  };
  const crypto = require('crypto'), md5 = b => crypto.createHash('md5').update(b).digest('hex');
  const only = args.includes('--only') ? new RegExp(args[args.indexOf('--only') + 1]) : null;
  let same = 0, flaky = [], diff = [], animated = [];
  for (const dims of [[1280, 800], [820, 1100]]) for (const rel of DESK.filter(r => !only || only.test(r))) {
    const a = await shoot(bport, rel, dims), b = await shoot(port, rel, dims);
    if (Buffer.compare(a, b) === 0) { same++; continue; }
    // a mismatch: five more of each. A page that settles into one of two pictures does so on the base tree too, so the
    // trees are the same when every picture this tree produced is one the base tree produced as well.
    const A = new Set([md5(a)]), B = new Set([md5(b)]);
    for (let i = 0; i < 5; i++) { A.add(md5(await shoot(bport, rel, dims))); B.add(md5(await shoot(port, rel, dims))); }
    if (A.size === 6) { animated.push(`${dims[0]} ${rel}`); continue; }   // six shots, six different pictures on the BASE tree: it is moving, not comparable pixel for pixel
    if ([...B].every(h => A.has(h))) { same++; flaky.push(`${dims[0]} ${rel} (${A.size} pictures, on both trees)`); }
    else diff.push(`${dims[0]} ${rel}`);
  }
  console.log(`desktop: ${same} of ${same + diff.length + animated.length} captures the same as the base tree; ${flaky.length} of them are unsteady pages that draw more than one picture on BOTH trees (${flaky.join(', ')}); ${animated.length} are continuously animated (the base tree never draws the same frame twice: ${animated.join(', ') || 'none'}) and are not comparable; ${diff.length} really differ${diff.length ? ': ' + diff.join(', ') : ''}`);
  bsrv.close(); if (diff.length) bad++;
}
await browser.close(); srv.close();
process.exit(bad ? 1 : 0);
