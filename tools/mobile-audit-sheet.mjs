#!/usr/bin/env node
/* mobile-audit-sheet.mjs — a contact sheet of the worst pages at each size, from mobile-audit's screenshots.

   node tools/mobile-audit-sheet.mjs <audit dir> <out.png|out.jpg> [--top 10] [--pages a.html,b.html] [--kind top|mid|fold]
                                     [--before <audit dir of the base tree>] [--title <text>]

   One row per page (the order of _summary.json, written by mobile-audit-report.mjs), one column per size,
   each cell the page as that screen shows it (CSS-px screenshots, drawn at a common height), the row
   captioned with the page's top findings. Rendered by Chromium through a local HTML page.
*/
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { findChromium } from './chromium-harness.mjs';
const require = createRequire(import.meta.url);
const pw = (() => { for (const p of ['playwright', '/opt/node22/lib/node_modules/playwright', 'playwright-core']) { try { return require(p); } catch { /* */ } } })();

const [dir, out] = process.argv.slice(2);
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const TOP = +arg('--top', 10);
const kind = arg('--kind', 'top');
const BEFORE = arg('--before', null);   // a second audit dir: each page then gets a BEFORE row above its row
const TITLE = arg('--title', null);
const summaryFile = path.join(dir, '_summary.json');
const summary = fs.existsSync(summaryFile) ? JSON.parse(fs.readFileSync(summaryFile, 'utf8')) : [];
const pages = arg('--pages', null) ? arg('--pages').split(',') : summary.slice(0, TOP).map(r => r.page);
const COLS = kind === 'fold' ? ['outer', 'fold-inner-up', 'fold-inner-side', 'fold-outer'] : ['phone', 'outer', 'inner-up', 'inner-side'];
const LABEL = { phone: '390×844 iPhone', outer: '466×678 outer', 'inner-up': '626×890 inner', 'inner-side': '890×626 inner sideways',
  'fold-inner-up': '→ unfolded 626×890', 'fold-inner-side': '→ sideways 890×626', 'fold-outer': '→ folded back 466×678' };
const H = 300;
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
let html = `<!doctype html><meta charset=utf-8><style>body{margin:0;background:#060707;color:#e9ecec;font:12px monospace;padding:16px}
.row{display:flex;gap:10px;align-items:flex-start;margin-bottom:18px;border-top:1px solid #34393a;padding-top:10px}
.cap{width:260px;flex:none}.cap b{font-size:14px;display:block;margin-bottom:4px}.cap li{color:#a7afaf;margin:2px 0}
figure{margin:0}figure img{height:${H}px;display:block;border:1px solid #34393a}figcaption{color:#8b9494;margin-top:3px}
h1{font:20px serif;margin:0 0 10px}</style><h1>${TITLE ? esc(TITLE) : 'Phone audit — ' + (kind === 'fold' ? 'the fold test (load at outer, use, unfold, turn, fold back)' : 'worst pages at each size')} (WebKit, DPR 3; screenshots in CSS px)</h1>`;
function row(p, d, label) {
  const r = summary.find(x => x.page === p) || { findings: [], tier: '?', score: '?' };
  const top = label ? [] : [...r.findings].sort((a, b) => b.p - a.p).filter((f, i, a) => a.findIndex(g => g.kind === f.kind) === i).slice(0, 5);
  html += `<div class=row><div class=cap><b>${esc(p)}</b>${label ? esc(label) : `tier ${r.tier} · score ${r.score}`}<ul>${top.map(f => `<li>${esc(f.kind)}: ${esc(f.msg.slice(0, 110))}</li>`).join('')}</ul></div>`;
  for (const c of COLS) {
    const base = p.replace(/\//g, '__');
    const file = c === 'outer' && kind === 'fold' ? `${base}@outer-top.png` : c.startsWith('fold') ? `${base}@${c}.png` : `${base}@${c}-${kind === 'mid' ? 'mid' : 'top'}.png`;
    const f = path.join(d, 'shots', file);
    html += fs.existsSync(f) ? `<figure><img src="data:image/png;base64,${fs.readFileSync(f).toString('base64')}"><figcaption>${LABEL[c]}</figcaption></figure>` : `<figure><div style="height:${H}px;width:120px;border:1px dashed #34393a"></div><figcaption>${LABEL[c]} (no shot)</figcaption></figure>`;
  }
  html += '</div>';
}
for (const p of pages) { if (BEFORE) { row(p, BEFORE, 'BEFORE'); row(p, dir, 'AFTER'); } else row(p, dir, null); }
const tmp = out.replace(/\.(png|jpe?g)$/, '.html');
fs.writeFileSync(tmp, html);
const browser = await pw.chromium.launch({ executablePath: findChromium() });
const page = await browser.newPage({ viewport: { width: 1900, height: 900 }, deviceScaleFactor: 1 });
await page.goto('file://' + path.resolve(tmp));
await page.screenshot({ path: out, fullPage: true, ...(/\.jpe?g$/.test(out) ? { type: 'jpeg', quality: 78 } : {}) });
await browser.close();
fs.unlinkSync(tmp);
console.log('wrote', out, pages.length, 'rows');
