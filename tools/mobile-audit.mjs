#!/usr/bin/env node
/* mobile-audit.mjs — how every shipped page behaves on a phone, and on a foldable that resizes mid-use.

   An AUDIT, not a gate: it measures and writes JSON + screenshots; it fails nothing. The gate it
   proposes is in docs/mobile-audit.md.

   Pages: discovered by verify-site-palette's own walk (`discover`), so the set is the gate's set.
   Engine: Playwright WebKit (iOS Safari's engine) when installed under PLAYWRIGHT_BROWSERS_PATH, run
   with isMobile + hasTouch + an iPhone user agent; otherwise Chromium, and every record says which.

   Sizes (CSS px; the Duo's DPR assumed 3 until /viewport measures it):
     phone      390 × 844   a normal iPhone
     outer      466 × 678   the Duo's outer screen
     inner-up   626 × 890   the inner screen, upright
     inner-side 890 × 626   the inner screen, sideways

   Per page and size (a fresh load each time):
     overflow   page scroll width past the layout width, the elements that stick out, elements that clip
                their own content sideways (overflow-x hidden), and internal horizontal scrollers
     text       rendered DOM text under 10 px; SVG text whose RENDERED size (font × the SVG's scale) is under 10 px
     taps       controls whose box is under 44 px on its short side (and under 24); inline links in running text
                are counted apart (WCAG 2.5.8's inline exception)
     fixed      fixed / sticky elements covering more than 20 % of the screen height, read after scrolling partway
     canvas     each visible canvas: CSS box, backing store, backing / (box × DPR) (under 0.9 = blurry), its context
                type, and how much of its parent it fills
     meta       the viewport meta, -webkit-text-size-adjust, the stylesheet width breakpoints
   Then a WIDTH SWEEP (360–960 px, every 20 px plus the four sizes): page overflow at each width, one page
   resized in place.
   Then the FOLD TEST: load at outer, scroll partway, move a slider, press a Play button, then resize to
   inner-up, inner-side and back to outer; at each step: no reload, no new errors, the slider kept, where
   the reading position went, overflow, and whether each canvas's backing store followed its box.

   node tools/mobile-audit.mjs [--out <dir>] [--only <regex>] [--jobs 3] [--engine webkit|chromium]
                               [--no-sweep] [--no-fold] [--no-shots]
*/
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { discover } from './verify-site-palette.mjs';
import { findChromium } from './chromium-harness.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
function loadPlaywright() {
  for (const p of ['playwright', '/opt/node22/lib/node_modules/playwright', 'playwright-core']) { try { return require(p); } catch { /* next */ } }
  throw new Error('playwright not found (npm i -g playwright, or NODE_PATH)');
}
const pw = loadPlaywright();

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const flag = k => args.includes(k);
const OUT = path.resolve(opt('--out', path.join(REPO, 'tools', '.cache', 'mobile-audit')));
const ONLY = opt('--only', null) ? new RegExp(opt('--only')) : null;
const JOBS = +opt('--jobs', 3);
const DPR = +opt('--dpr', 3);

export const SIZES = [
  { name: 'phone', w: 390, h: 844 },
  { name: 'outer', w: 466, h: 678 },
  { name: 'inner-up', w: 626, h: 890 },
  { name: 'inner-side', w: 890, h: 626 },
];
const SWEEP = [...new Set([...Array.from({ length: 31 }, (_, i) => 360 + 20 * i), 390, 466, 626, 890])].sort((a, b) => a - b);
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';

/* tiers, as Eva named them */
const TIER2 = ['hand', 'hanabi', 'weave', 'tile', 'lantern', 'marble', 'cage', 'frame', 'bug', 'bloom', 'plot', 'scene', 'artist-tracker', 'cards'].map(n => n + '.html');
const TIER1_EXTRA = ['smart-textiles-study.html', 'smart-textiles-atoms.html'];
export function tierOf(rel, html) {
  if (TIER2.includes(rel)) return 2;
  if (TIER1_EXTRA.includes(rel)) return 1;
  const noindex = /<meta[^>]+name=["']robots["'][^>]*noindex/i.test(html.replace(/<!--[\s\S]*?-->/g, ''));
  return noindex ? 3 : 1;
}

/* ---------- static server ---------- */
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.ico': 'image/x-icon', '.glb': 'model/gltf-binary', '.woff2': 'font/woff2', '.woff': 'font/woff', '.mp4': 'video/mp4', '.webm': 'video/webm', '.wasm': 'application/wasm' };
function serve() {
  const server = http.createServer((req, res) => {
    let rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '');
    if (rel === '' || rel.endsWith('/')) rel += 'index.html';
    let file = path.join(REPO, rel);
    if (!fs.existsSync(file) && fs.existsSync(file + '.html')) file += '.html';   // Netlify pretty URLs
    if (rel.split('/').includes('..') || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end('404'); return; }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(r => server.listen(0, '127.0.0.1', () => r({ server, port: server.address().port })));
}

/* ---------- in-page instruments ---------- */
export const INIT = () => {
  // tag each canvas with the context type it was asked for
  const g = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) { const c = g.call(this, type, ...rest); if (c && !this.dataset.auditCtx) this.dataset.auditCtx = type; return c; };
  window.__auditErrors = [];
  // 'ResizeObserver loop completed with undelivered notifications' is the browser's benign notice, not a page error
  window.addEventListener('error', e => { const m = String(e.message || e); if (!/ResizeObserver loop/.test(m)) window.__auditErrors.push(m); });
  window.addEventListener('unhandledrejection', e => window.__auditErrors.push('rejection: ' + String(e.reason && e.reason.message || e.reason)));
};

export const MEASURE = () => {
  const vw = document.documentElement.clientWidth, vh = window.innerHeight, dpr = window.devicePixelRatio;
  const se = document.scrollingElement || document.documentElement;
  const sel = el => {
    if (!el || el.nodeType !== 1) return '?';
    const one = e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
    const parts = []; let e = el;
    for (let i = 0; e && e.nodeType === 1 && i < 3 && e !== document.body; i++, e = e.parentElement) { parts.unshift(one(e)); if (e.id) break; }
    return parts.join(' > ');
  };
  const visible = el => {
    if (el.checkVisibility && !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
    const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0;
  };
  const all = [...document.body.querySelectorAll('*')];
  const cs = new Map(); const style = el => { let s = cs.get(el); if (!s) { s = getComputedStyle(el); cs.set(el, s); } return s; };

  /* overflow */
  const docW = Math.max(se.scrollWidth, document.body.scrollWidth);
  const overflowPx = Math.max(0, docW - vw);
  const culprits = [];
  if (overflowPx > 1) {
    for (const el of all) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const right = r.right + window.scrollX;
      if (right > vw + 1 || r.left + window.scrollX < -1) {
        // keep only the outermost sticker-out (a parent that itself sticks out covers its children)
        let p = el.parentElement, covered = false;
        while (p && p !== document.body) { const pr = p.getBoundingClientRect(); const ps = style(p); if (/hidden|auto|scroll|clip/.test(ps.overflowX)) { covered = true; break; } if (pr.right + window.scrollX > vw + 1) { covered = true; break; } p = p.parentElement; }
        if (!covered && style(el).position !== 'fixed') culprits.push({ sel: sel(el), right: Math.round(right), left: Math.round(r.left + window.scrollX), w: Math.round(r.width) });
      }
    }
  }
  const clipped = [], scrollers = [];
  for (const el of all) {
    if (el.scrollWidth <= el.clientWidth + 2 || el.clientWidth === 0) continue;
    const s = style(el);
    if (!visible(el)) continue;
    const rec = { sel: sel(el), client: el.clientWidth, scroll: el.scrollWidth };
    if (s.overflowX === 'hidden' || s.overflowX === 'clip') { if (el.textContent.trim().length > 0 && el.tagName !== 'svg') clipped.push(rec); }
    else if (s.overflowX === 'auto' || s.overflowX === 'scroll') scrollers.push(rec);
  }

  /* text */
  const small = new Map(); let textNodes = 0, minText = Infinity;
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = tw.nextNode());) {
    const t = n.nodeValue.trim(); if (!t) continue;
    const el = n.parentElement; if (!el || el.closest('script,style,noscript,svg,template,textarea,option')) continue;
    if (!visible(el)) continue;
    const range = document.createRange(); range.selectNodeContents(n); const rr = range.getBoundingClientRect(); if (rr.width === 0) continue;
    textNodes++;
    const px = parseFloat(style(el).fontSize);
    if (px < minText) minText = px;
    if (px < 10) { const k = sel(el); const o = small.get(k) || { sel: k, px, n: 0, text: t.slice(0, 40) }; o.n++; small.set(k, o); }
  }
  const svgSmall = new Map(); let svgText = 0, minSvg = Infinity;
  for (const el of document.querySelectorAll('svg text')) {
    if (!el.textContent.trim() || !visible(el)) continue;
    const m = el.getScreenCTM && el.getScreenCTM(); if (!m) continue;
    const scale = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c));
    const px = parseFloat(getComputedStyle(el).fontSize) * scale;
    if (!isFinite(px) || px <= 0) continue;
    svgText++; if (px < minSvg) minSvg = px;
    if (px < 10) { const svg = el.ownerSVGElement && (el.ownerSVGElement.closest('svg:not(svg svg)') || el.ownerSVGElement); const k = sel(svg); const o = svgSmall.get(k) || { sel: k, minPx: px, n: 0, text: el.textContent.trim().slice(0, 30) }; o.n++; o.minPx = Math.min(o.minPx, px); svgSmall.set(k, o); }
  }

  /* taps */
  const TAP = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=link], [role=checkbox], [role=switch], [role=slider], [role=menuitem], [onclick]';
  const seen = new Set(); const taps = { total: 0, under44: 0, under24: 0, inline: 0, inlineUnder44: 0, samples: [] };
  for (let el of document.querySelectorAll(TAP)) {
    if ((el.type === 'checkbox' || el.type === 'radio') && el.closest('label')) el = el.closest('label');
    if (el.tagName === 'INPUT' && el.id) { const lab = document.querySelector('label[for="' + CSS.escape(el.id) + '"]'); if (lab && (el.type === 'checkbox' || el.type === 'radio')) el = lab; }
    if (seen.has(el)) continue; seen.add(el);
    if (!visible(el) || el.disabled) continue;
    const r = el.getBoundingClientRect();
    if (r.right + window.scrollX < 0 || r.left + window.scrollX > Math.max(vw, docW)) continue;   // skip-links parked offscreen
    const s = style(el);
    // WCAG 2.5.8's inline exception: a link / glossary term / note number that sits in a line of running text
    const inline = (s.display === 'inline' || (el.parentElement && getComputedStyle(el.parentElement).display === 'inline' && el.parentElement.tagName === 'SUP')) && el.parentElement && (el.closest('p,li,dd,td,figcaption,blockquote,h1,h2,h3,h4,caption') || el.parentElement).textContent.trim().length > el.textContent.trim().length + 15;
    taps.total++;
    const short = Math.min(r.width, r.height);
    if (inline) { taps.inline++; if (short < 44) taps.inlineUnder44++; continue; }
    if (short < 44) { taps.under44++; if (short < 24) taps.under24++; if (taps.samples.length < 400) taps.samples.push({ sel: sel(el), w: Math.round(r.width), h: Math.round(r.height), type: el.type || el.tagName.toLowerCase() }); }
  }

  /* fixed / sticky (the caller scrolls partway first) */
  const fixed = [];
  for (const el of all) {
    const s = style(el);
    if (s.position !== 'fixed' && s.position !== 'sticky') continue;
    if (!visible(el)) continue;
    const r = el.getBoundingClientRect();
    const h = Math.min(r.bottom, vh) - Math.max(r.top, 0), w = Math.min(r.right, vw) - Math.max(r.left, 0);
    if (h <= 0 || w <= 0) continue;
    // a STAGE is the drawing itself (a canvas, or an element whose canvas / svg fills half of it), not a panel over content
    const area = r.width * r.height;
    const stage = el.tagName === 'CANVAS' || [...el.querySelectorAll('canvas, svg')].some(c => { const q = c.getBoundingClientRect(); return q.width * q.height >= 0.5 * area; });
    // a PANEL holds controls; a tool's fixed drawing area with a view toggle or two is not one
    const controls = el.querySelectorAll('input:not([type=hidden]), select, textarea, button, summary').length;
    if (h / vh > 0.2) fixed.push({ sel: sel(el), pos: s.position, top: Math.round(r.top), h: Math.round(h), frac: +(h / vh).toFixed(2), wfrac: +(w / vw).toFixed(2), canvasOnly: el.tagName === 'CANVAS', stage, controls });
  }

  /* canvases */
  const canvases = [];
  for (const c of document.querySelectorAll('canvas')) {
    if (!visible(c)) continue;
    const r = c.getBoundingClientRect(); if (r.width < 24 || r.height < 24) continue;
    const par = c.parentElement ? c.parentElement.getBoundingClientRect() : r;
    const inView = r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw;
    canvases.push({ sel: sel(c), ctx: c.dataset.auditCtx || null, inView, cssW: Math.round(r.width), cssH: Math.round(r.height), bw: c.width, bh: c.height,
      scale: +((c.width / r.width) / dpr).toFixed(2), right: Math.round(r.right + window.scrollX), fillW: par.width ? +(r.width / par.width).toFixed(2) : 1, fillH: par.height ? +(r.height / par.height).toFixed(2) : 1 });
  }

  /* breakpoints */
  const bps = new Set();
  const walkRules = rules => { for (const r of rules) { try {
    if (r.media && r.conditionText !== undefined || r.media) { const t = r.conditionText || (r.media && r.media.mediaText) || ''; for (const m of t.matchAll(/(min|max)-width\s*:\s*([\d.]+)px/g)) bps.add(m[1] + ' ' + m[2]); for (const m of t.matchAll(/width\s*([<>]=?)\s*([\d.]+)px/g)) bps.add(m[1] + ' ' + m[2]); }
    if (r.cssRules) walkRules(r.cssRules);
  } catch { /* skip */ } } };
  for (const ss of document.styleSheets) { try { walkRules(ss.cssRules); } catch { /* cross-origin */ } }

  /* form controls whose text is under 16 px: iOS Safari zooms the page when one is focused */
  const FORM = 'input:not([type=hidden]):not([type=range]):not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=reset]):not([type=file]):not([type=color]):not([type=image]), select, textarea';
  const smallInputs = [...document.querySelectorAll(FORM)].filter(e => visible(e) && parseFloat(style(e).fontSize) < 16).map(e => ({ sel: sel(e), px: parseFloat(style(e).fontSize) }));
  const vm = document.querySelector('meta[name=viewport]');
  return {
    vw, vh, innerW: window.innerWidth, dpr, docW, docH: se.scrollHeight, overflowPx, culprits: culprits.slice(0, 12), clipped: clipped.slice(0, 12), scrollers: scrollers.slice(0, 12),
    text: { nodes: textNodes, min: isFinite(minText) ? minText : null, under10: [...small.values()].reduce((a, o) => a + o.n, 0), samples: [...small.values()].sort((a, b) => a.px - b.px).slice(0, 12) },
    svgText: { nodes: svgText, min: isFinite(minSvg) ? +minSvg.toFixed(1) : null, under10: [...svgSmall.values()].reduce((a, o) => a + o.n, 0), samples: [...svgSmall.values()].sort((a, b) => a.minPx - b.minPx).slice(0, 12).map(o => ({ ...o, minPx: +o.minPx.toFixed(1) })) },
    taps, fixed, canvases, smallInputs: { n: smallInputs.length, samples: smallInputs.slice(0, 8) },
    meta: { viewport: vm ? vm.content : null, textSizeAdjust: getComputedStyle(document.documentElement).getPropertyValue('-webkit-text-size-adjust') || getComputedStyle(document.documentElement).webkitTextSizeAdjust || null, breakpoints: [...bps].sort((a, b) => parseFloat(a.split(' ')[1]) - parseFloat(b.split(' ')[1])) },
    errors: (window.__auditErrors || []).slice(0, 10),
  };
};

/* fold-test helpers, in page */
export const INTERACT = () => {
  window.__foldMarker = Math.random();
  const se = document.scrollingElement || document.documentElement;
  const vh = innerHeight;
  const out = { scrolled: false, slider: null, play: null };
  if (se.scrollHeight > vh * 1.5) { window.scrollTo(0, Math.round(0.35 * (se.scrollHeight - vh))); out.scrolled = true; }
  const vis = el => (!el.checkVisibility || el.checkVisibility({ checkVisibilityCSS: true })) && el.getBoundingClientRect().width > 0;
  const ranges = [...document.querySelectorAll('input[type=range]')].filter(vis);
  const r = ranges.find(e => { const b = e.getBoundingClientRect(); return b.top >= 0 && b.bottom <= vh; }) || ranges[0];
  if (r) {
    const min = +r.min || 0, max = r.max === '' ? 100 : +r.max, step = r.step === 'any' || !r.step ? 0 : +r.step;
    let v = min + (max - min) * 0.7; if (step) v = min + Math.round((v - min) / step) * step;
    if (+r.value === v) v = min + (max - min) * 0.3;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; setter.call(r, String(v));
    r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true }));
    const idx = [...document.querySelectorAll('input[type=range]')].indexOf(r);
    out.slider = { idx, id: r.id || null, value: r.value };
  }
  const btns = [...document.querySelectorAll('button, [role=button]')].filter(vis);
  const play = btns.find(b => { const b2 = b.getBoundingClientRect(); return b2.top >= 0 && b2.bottom <= vh && /^\s*(▶|►|play\b)/i.test(b.textContent || b.getAttribute('aria-label') || ''); }) || btns.find(b => /^\s*(▶|►|play\b)/i.test(b.textContent || b.getAttribute('aria-label') || ''));
  if (play) { play.click(); out.play = (play.textContent || play.getAttribute('aria-label') || '').trim().slice(0, 30); }
  return out;
};
export const ANCHOR = () => {
  // the reading position: the first block of text whose top is at or below the viewport top
  const cands = [...document.querySelectorAll('h1,h2,h3,h4,p,li,figure,figcaption,pre,table,section > div')];
  let best = null;
  for (const el of cands) { const r = el.getBoundingClientRect(); if (r.height === 0) continue; if (r.top >= -1 && r.top < innerHeight) { best = el; break; } }
  if (!best) return null;
  const all = [...document.querySelectorAll('*')];
  return { idx: all.indexOf(best), top: best.getBoundingClientRect().top / innerHeight, text: (best.textContent || '').trim().slice(0, 40) };
};
export const ANCHOR_AT = idx => { const el = document.querySelectorAll('*')[idx]; if (!el) return null; const r = el.getBoundingClientRect(); return { top: r.top / innerHeight }; };
export const STATE = sliderIdx => {
  const r = sliderIdx == null ? null : document.querySelectorAll('input[type=range]')[sliderIdx];
  const se = document.scrollingElement || document.documentElement;
  return { marker: window.__foldMarker || null, slider: r ? r.value : null, scrollY: window.scrollY, docH: se.scrollHeight };
};

/* ---------- driver ---------- */
async function setup(ctx, rel) {
  await ctx.addInitScript(INIT);
  if (rel === 'artist-tracker.html') await ctx.addInitScript(() => { try { sessionStorage.setItem('artistTracker.unlocked', '1'); } catch { /* */ } });
}
async function settle(page, ms = 900) { await page.waitForTimeout(ms); }

async function auditPage(browser, port, rel, engine, shotsDir) {
  const rec = { page: rel, engine, sizes: {}, sweep: null, fold: null, loadErrors: [] };
  const ctxOpts = sz => ({ viewport: { width: sz.w, height: sz.h }, deviceScaleFactor: DPR, isMobile: engine === 'webkit' || engine === 'chromium', hasTouch: true, userAgent: IPHONE_UA });
  const url = `http://127.0.0.1:${port}/${rel}`;
  for (const sz of SIZES) {
    const ctx = await browser.newContext(ctxOpts(sz)); await setup(ctx, rel);
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => { if (!/ResizeObserver loop/.test(e.message)) errs.push(e.message.slice(0, 160)); });
    try {
      await page.goto(url, { waitUntil: 'load', timeout: 45000 }).catch(e => errs.push('load: ' + e.message.split('\n')[0]));
      await settle(page);
      if (!flag('--no-shots')) await page.screenshot({ path: path.join(shotsDir, `${rel.replace(/\//g, '__')}@${sz.name}-top.png`), scale: 'css', timeout: 20000 }).catch(() => {});
      const top = await page.evaluate(MEASURE);
      await page.evaluate(() => { const se = document.scrollingElement; if (se.scrollHeight > innerHeight * 1.5) window.scrollTo(0, Math.round(0.4 * (se.scrollHeight - innerHeight))); });
      await settle(page, 400);
      const mid = await page.evaluate(MEASURE);
      if (!flag('--no-shots') && mid.docH > sz.h * 1.5) await page.screenshot({ path: path.join(shotsDir, `${rel.replace(/\//g, '__')}@${sz.name}-mid.png`), scale: 'css', timeout: 20000 }).catch(() => {});
      rec.sizes[sz.name] = { ...top, fixed: mid.fixed, fixedTop: top.fixed, pageErrors: errs };
    } catch (e) { rec.sizes[sz.name] = { failed: e.message.split('\n')[0], pageErrors: errs }; }
    await ctx.close();
  }
  if (!flag('--no-sweep')) {
    const ctx = await browser.newContext(ctxOpts({ w: 390, h: 844 })); await setup(ctx, rel);
    const page = await ctx.newPage();
    try {
      await page.goto(url, { waitUntil: 'load', timeout: 45000 }).catch(() => {});
      await settle(page);
      const rows = [];
      for (const w of SWEEP) {
        const h = w <= 700 ? Math.round(w * 1.43) : Math.round(w / 1.43);
        await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(160);
        rows.push(await page.evaluate(() => { const vw = document.documentElement.clientWidth; const se = document.scrollingElement; return { w: vw, over: Math.max(0, Math.max(se.scrollWidth, document.body.scrollWidth) - vw) }; }));
      }
      rec.sweep = rows;
    } catch (e) { rec.sweep = { failed: e.message.split('\n')[0] }; }
    await ctx.close();
  }
  if (!flag('--no-fold')) {
    const [outer, up, side] = [SIZES[1], SIZES[2], SIZES[3]];
    const ctx = await browser.newContext(ctxOpts(outer)); await setup(ctx, rel);
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => { if (!/ResizeObserver loop/.test(e.message)) errs.push(e.message.slice(0, 160)); });
    let navs = 0; page.on('framenavigated', f => { if (f === page.mainFrame()) navs++; });
    const fold = { steps: [] };
    try {
      await page.goto(url, { waitUntil: 'load', timeout: 45000 }).catch(() => {});
      await settle(page);
      const navsAtLoad = navs;
      fold.interact = await page.evaluate(INTERACT);
      await settle(page, 1200);
      const anchor = await page.evaluate(ANCHOR);
      fold.anchor = anchor;
      const before = await page.evaluate(STATE, fold.interact.slider ? fold.interact.slider.idx : null);
      fold.before = { ...before, errors: errs.length };
      for (const sz of [up, side, outer]) {
        const e0 = errs.length;
        await page.setViewportSize({ width: sz.w, height: sz.h }); await settle(page, 1200);
        const st = await page.evaluate(STATE, fold.interact.slider ? fold.interact.slider.idx : null);
        const m = await page.evaluate(MEASURE);
        const a = anchor ? await page.evaluate(ANCHOR_AT, anchor.idx) : null;
        if (!flag('--no-shots')) await page.screenshot({ path: path.join(shotsDir, `${rel.replace(/\//g, '__')}@fold-${sz.name}.png`), scale: 'css', timeout: 20000 }).catch(() => {});
        fold.steps.push({ size: sz.name, reloaded: st.marker !== before.marker, hashOrNav: navs - navsAtLoad, newErrors: errs.slice(e0), sliderKept: fold.interact.slider ? st.slider === before.slider : null,
          anchorTop: a ? +a.top.toFixed(3) : null, scrollY: st.scrollY, overflowPx: m.overflowPx, canvases: m.canvases });
      }
    } catch (e) { fold.failed = e.message.split('\n')[0]; }
    fold.errors = errs;
    rec.fold = fold;
    await ctx.close();
  }
  return rec;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const shotsDir = path.join(OUT, 'shots'); fs.mkdirSync(shotsDir, { recursive: true });
  const vfs = { overrides: new Map(), exists: () => true, read: () => '' };
  let pages = discover(vfs).pages;
  if (ONLY) pages = pages.filter(p => ONLY.test(p));
  const want = opt('--engine', 'webkit');
  let browser, engine;
  if (want === 'webkit') { try { browser = await pw.webkit.launch(); engine = 'webkit'; } catch (e) { console.error('WebKit unavailable (' + e.message.split('\n')[0] + ') — falling back to Chromium'); } }
  if (!browser) { browser = await pw.chromium.launch({ executablePath: findChromium() }); engine = 'chromium'; }
  console.log(`engine ${engine} ${browser.version()} · ${pages.length} pages · ${JOBS} jobs · DPR ${DPR} · out ${OUT}`);
  const { server, port } = await serve();
  const queue = [...pages]; const t0 = Date.now();
  async function worker() {
    for (let rel; (rel = queue.shift());) {
      const t = Date.now();
      let rec;
      try { rec = await auditPage(browser, port, rel, engine, shotsDir); } catch (e) { rec = { page: rel, engine, failed: e.message.split('\n')[0] }; }
      rec.tier = tierOf(rel, fs.readFileSync(path.join(REPO, rel), 'utf8'));
      rec.seconds = Math.round((Date.now() - t) / 1000);
      fs.writeFileSync(path.join(OUT, rel.replace(/\//g, '__') + '.json'), JSON.stringify(rec, null, 1));
      const s = rec.sizes || {};
      console.log(`${rel.padEnd(44)} t${rec.tier} ${String(rec.seconds).padStart(4)}s  ` + SIZES.map(z => { const m = s[z.name]; return m && !m.failed ? `${z.name}:ov${m.overflowPx}/tx${m.text.under10}/tp${m.taps.under44}` : `${z.name}:FAIL`; }).join(' '));
    }
  }
  await Promise.all(Array.from({ length: JOBS }, worker));
  server.close(); await browser.close();
  console.log(`done in ${Math.round((Date.now() - t0) / 1000)} s`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e); process.exit(1); });
