#!/usr/bin/env node
/* bloom-ux-measure.mjs — what /bloom's panel asks of a visitor, in numbers (docs/bloom-ux-discovery.md §1).

     node tools/bloom-ux-measure.mjs [--json <file>]

   Two designs (the defaults, lotus v12) on two screens (390 x 844 phone, 1280 x 800). Read off the page as it ships:
     controls    in the registry · live (its own rule shows it) · on screen with no section opened by hand
     read-outs   characters and lines in the foot read-out, its longest paragraphs, the longest value beside a control
     targets     the height of every slider, select, section heading and button that is live
     reach       taps (sections to open) and pixels of panel scroll from the top to a named control
   Not a gate; a page change moves the numbers and that is the point of re-running it. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as H from './bloom-harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LOTUS = fs.readFileSync(path.join(ROOT, 'docs/photo-to-bloom/eva-set/lotus/lotus-v12.subset.bloom-design.json'), 'utf8');
const REACH = ['petalCount', 'petalLength', 'petalTilt', 'petalCup', 'petalSpineCurl', 'stamenCount', 'sepalCount', 'stemLength', 'leafLength', 'petalTexture', 'petalInfill', 'inflorescence', 'sheetThickness'];
const { server, port } = await H.serveRepo();
async function measure(design, viewport) {
  const { browser, page } = await H.launchPage({ viewport });
  try {
    await H.openBloom(page, port, { asShipped: true });
    if (design === 'lotus v12') { await page.evaluate((t) => window.__bloomDesign.loadAsNew(t, 'lotus v12'), LOTUS); await H.settleBuild(page, 60000); }
    await page.waitForTimeout(300);
    return await page.evaluate(async (reach) => {
      const root = document.getElementById('panelControls'), panel = document.querySelector('.bl-panel'), ctrls = [...root.querySelectorAll('.bl-ctrl')], secs = [...root.querySelectorAll('details')];
      const live = (e) => !e.closest('[hidden]'), shown = (e) => live(e) && e.checkVisibility();   // a closed section's contents still have boxes, so ask the browser
      const h = (e) => Math.round(e.getBoundingClientRect().height);
      const out = {
        controls: ctrls.length, live: ctrls.filter(live).length, onScreen: ctrls.filter(shown).length,
        sections: secs.length, liveSections: secs.filter(live).length, shownSections: secs.filter(shown).length,
      };
      const text = document.getElementById('readout').textContent, paras = text.split('\n').map((x) => x.trim()).filter(Boolean);
      out.readout = { chars: text.length, lines: paras.length, px: h(document.getElementById('readout')), longest: paras.sort((a, b) => b.length - a.length).slice(0, 8).map((x) => [x.length, x]) };
      out.values = ctrls.filter(live).map((c) => [(c.querySelector('.bl-val')?.textContent || '').length, c.querySelector('input,select,svg')?.id, c.querySelector('.bl-val')?.textContent || '']).sort((a, b) => b[0] - a[0]).slice(0, 8);
      const flash = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 30)));
      out.reach = {};
      for (const id of reach) {
        const el = document.getElementById(id); if (!el || !live(el)) { out.reach[id] = null; continue; }
        for (const s of secs) s.open = s.id === 'sec-arrangement'; await flash();
        const chain = []; for (let d = el.closest('details'); d; d = d.parentElement.closest('details')) chain.unshift(d);
        let taps = 0; for (const d of chain) if (!d.open) { d.open = true; taps++; await flash(); }
        panel.scrollTop = 0;
        const top = (el.closest('.bl-ctrl') || el).getBoundingClientRect().top - panel.getBoundingClientRect().top;
        out.reach[id] = { taps, px: Math.round(Math.max(0, top - panel.clientHeight + 40)), depth: Math.round(top) };
      }
      const kinds = { slider: 'input[type=range]', select: 'select', heading: 'summary', button: '.bl-btn' };
      out.targets = {};
      for (const [k, q] of Object.entries(kinds)) { const hs = [...panel.querySelectorAll(q)].filter(live).map(h).filter((x) => x > 0).sort((a, b) => a - b); out.targets[k] = { n: hs.length, min: hs[0], max: hs[hs.length - 1], under44: hs.filter((x) => x < 44).length }; }
      for (const s of secs) s.open = s.id === 'sec-arrangement'; await flash(); panel.scrollTop = 0;
      for (const id of ['exportStl', 'readout']) { const top = document.getElementById(id).getBoundingClientRect().top - panel.getBoundingClientRect().top; out.reach[id] = { taps: 0, px: Math.round(Math.max(0, top - panel.clientHeight + 40)), depth: Math.round(top) }; }
      out.panel = { w: panel.clientWidth, h: panel.clientHeight, scroll: panel.scrollHeight, ofScreen: Math.round(100 * panel.offsetWidth * panel.offsetHeight / (innerWidth * innerHeight)) };
      return out;
    }, REACH);
  } finally { await browser.close(); }
}
const jobs = [];
for (const [screen, vp] of [['phone', { width: 390, height: 844 }], ['desktop', { width: 1280, height: 800 }]]) for (const d of ['defaults', 'lotus v12']) jobs.push([`${d}, ${screen}`, measure(d, vp)]);
const all = {};
for (const [k, p] of jobs) all[k] = await p;
server.close();
for (const [k, m] of Object.entries(all)) {
  console.log(`\n== ${k}\n  controls ${m.controls} in the registry, ${m.live} live, ${m.onScreen} on screen untouched · sections ${m.sections}, ${m.liveSections} live, ${m.shownSections} headings on screen`);
  console.log(`  panel ${m.panel.w} x ${m.panel.h} px over ${m.panel.ofScreen}% of the screen, ${m.panel.scroll} px long · read-out ${m.readout.chars} characters, ${m.readout.lines} lines, ${m.readout.px} px`);
  console.log(`  targets ${Object.entries(m.targets).map(([t, x]) => `${t} ${x.min}-${x.max} px (${x.under44} of ${x.n} under 44)`).join(' · ')}`);
  console.log(`  reach ${Object.entries(m.reach).map(([id, x]) => (x ? `${id} ${x.taps} taps + ${x.px} px` : `${id} hidden`)).join(' · ')}`);
}
const i = process.argv.indexOf('--json'); if (i > 0) fs.writeFileSync(process.argv[i + 1], JSON.stringify(all, null, 1));
