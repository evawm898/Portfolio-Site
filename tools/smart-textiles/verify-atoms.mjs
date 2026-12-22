#!/usr/bin/env node
// verify-atoms.mjs — Smart Textiles, part 00: Why Things Conduct (/smart-textiles-atoms.html), in a real browser at
// 1280 and 390. Every physics clause RESTATES its law here and compares it with the module the page actually loads,
// so a change in the page's arithmetic that is not a change in the physics fails.
//   NODE_PATH=/opt/node22/lib/node_modules node tools/smart-textiles/verify-atoms.mjs [--negative-control] [--mutant=id,id]
// Per width:
//   A1  every [data-st] host has a scene; 11 mounted
//   A2  NOTHING IS STATIC (R3): every scene, scrolled to, draws different markup 400 ms apart, and again 600 ms later
//   A3  every label of every scene lies inside its frame (the viewBox, or its own panel at a narrow width) and renders
//       at 10 px or more, at 12 points in the loop, with every lab slider at both ends and every toggle in each state
//   A4  no NaN / undefined in any scene's markup; no hex colour; an rgb() colour only inside the band lab's light
//       element (data-light), the one place real colour is ruled in (R5)
//   A6  no page errors, no horizontal page scroll, and no element inside the page scrolls sideways
//   A7  tap targets: every button and slider in the page body is 44 px tall at 390 and 32 px at 1280; table cells
//       44 px both ways at both widths
//   A9  THE TABLE IS SHADED BY ELEMENT CLASS ONLY (R4): each cell's class is its element's class from the data; the
//       cells of one class share one computed fill and border, and the classes differ; no cell, at rest, selected or
//       faded, carries petrol; the thread mark is on exactly the elements the data follows into textiles; clicking each
//       marked element shows its own materials, one button each, and the atom panel follows
//   A10 PETROL MEANS FREE ELECTRONS, IN DRAWINGS OF MATERIALS: the atom half of the panel has no petrol for any
//       element; a metal, alloy, liquid or semimetal form has free-electron dots; an insulator or ionic form has none;
//       a doped polymer has holes (rings) and no dots
//   A15 the table at 390: a region shows at most 6 columns, the five regions cover all 118 elements exactly once, and
//       a cell from another region is not displayed
// Once (at 1280):
//   A5  prefers-reduced-motion: every scene draws one still frame and holds it; a click plays it
//   A8  the element data, restated: 118 elements numbered 1..118; shells sum to Z; ten configurations written down
//       here (Cr, Cu, Pd, Ag, La, Gd, Pt, Au, U, Lr) match; main-group outer electrons follow the group rule; the
//       metalloid and nonmetal sets are the declared ones, polonium and astatine are marked disputed, 104+ predicted
//   A11 the band-gap lab against n = A·T^1.5·exp(−gap/2kT) (A from silicon: 1e10 per cm^3 at 300 K), the doping law
//       (majority = N/2 + sqrt((N/2)^2 + ni^2), N = ppm·1e-6·5e22) and the metal case, over a grid of settings; its
//       sliders write the state, the read-out and the drawing; the light is visible and coloured at 2.7 eV, infrared
//       and uncoloured at 1.12 eV
//   A12 resistance against temperature: copper +0.0039/K, nichrome +1.25e-4/K, the thermistor exp(3380(1/T − 1/298)),
//       the superconductor 0 below 93 K and above 0 from it; the metal rises and the semiconductor falls over 150–400 K
//   A13 the dielectric: C = ε0·εr·A/d for 2 cm × 2 cm at 3 mm (1.18 pF in air, 94.4 in water), and the read-out says so
//   A14 the drift figure's three speeds (1.57e6, 7.4e-5, 2e8 m/s) in the physics module and in the page text
//   A16 links: No. 09's lede links to part 00; No. 09 carries exactly seven "Why?" pointers and each one's anchor exists
//       on part 00; part 00's header returns to No. 09
//   A17 Enlarge (smart-textiles-zoom.js in raw mode): a figure carries a visible Enlarge button exactly when its scene's
//       OWN smallest label, at the scale it is shown (a narrow panel is NARROW_W = 340 units wide, restated here), is
//       under 10 px — restated from the scene's markup, not read from the page's floor. At 390 at least one does, and
//       each dialog opens on the scene's whole viewBox, drawn from its own markup (its smallest label the scene's own size, not
//       the floor's), with every label at 10 px or more
// --negative-control re-serves the page with twelve mutations, each of which must fail the check it names.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright');
const N_SCENES = 11, PETROL = /petrol-bright|#2fa3a3|47,\s*163,\s*163/i;

function serve(patch = {}) {
  return http.createServer((q, r) => {
    const rel = decodeURIComponent(q.url.split('?')[0]).replace(/^\//, ''), p = path.join(REPO, rel);
    if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
    let body = fs.readFileSync(p);
    for (const [file, from, to] of patch.edits || []) if (file === rel) {
      const s = body.toString(); if (!s.includes(from)) { r.writeHead(500); return r.end(`patch anchor missing in ${rel}`); }
      body = Buffer.from(s.replace(from, to));
    }
    r.writeHead(200, { 'content-type': { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml' }[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
    r.end(body);
  }).listen(0);
}

// ---------- the laws, restated ----------
const kB = 8.617e-5, A_SI = 1e10 / (300 ** 1.5 * Math.exp(-1.12 / (2 * kB * 300)));
function bandLaw(gap, T, dope, ppm) {
  if (gap <= 0) return { n: 8.5e22, p: 0 };
  const ni = A_SI * T ** 1.5 * Math.exp(-gap / (2 * kB * T)), N = dope === 'none' ? 0 : ppm * 1e-6 * 5e22;
  const maj = N / 2 + Math.sqrt((N / 2) ** 2 + ni * ni), min = maj > 0 ? ni * ni / maj : 0;
  return dope === 'p' ? { n: min, p: maj } : { n: maj, p: min };
}
const RT_LAW = {
  metal: T => Math.max(0.02, 1 + 0.0039 * (T - 293)), nichrome: T => 1 + 1.25e-4 * (T - 293),
  thermistor: T => Math.exp(3380 * (1 / T - 1 / 298)),
};
const CONFIGS = { Cr: [2, 8, 13, 1], Cu: [2, 8, 18, 1], Pd: [2, 8, 18, 18], Ag: [2, 8, 18, 18, 1], La: [2, 8, 18, 18, 9, 2], Gd: [2, 8, 18, 25, 9, 2], Pt: [2, 8, 18, 32, 17, 1], Au: [2, 8, 18, 32, 18, 1], U: [2, 8, 18, 32, 21, 9, 2], Lr: [2, 8, 18, 32, 32, 8, 3] };
const METALLOIDS = ['B', 'Si', 'Ge', 'As', 'Sb', 'Te'], NONMETALS = ['H', 'He', 'C', 'N', 'O', 'F', 'Ne', 'P', 'S', 'Cl', 'Ar', 'Se', 'Br', 'Kr', 'I', 'Xe', 'Rn'];
const close = (a, b, rel = 1e-9) => a === b || Math.abs(a - b) <= rel * Math.max(Math.abs(a), Math.abs(b), 1e-300);

async function run(patch = {}, quiet = false, only = null) {
  const server = serve(patch), base = `http://localhost:${server.address().port}`;
  const b = await chromium.launch();
  const fails = new Set(); let bad = 0;
  const want = id => !only || only.includes(id);
  const ok = (id, c, m) => { if (!want(id)) return; if (!quiet) console.log((c ? 'ok   ' : 'FAIL ') + id + ' ' + m); if (!c) { bad++; fails.add(id); } };
  const open = async (w, h, extra = {}, url = '/smart-textiles-atoms.html') => {
    const page = await b.newPage({ viewport: { width: w, height: h }, ...extra });
    const errs = []; page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) errs.push(m.text()); });
    await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await page.goto(base + url); await page.waitForTimeout(600);
    return { page, errs };
  };
  try {
    for (const [w, h] of [[1280, 900], [390, 844]]) {
      const phone = w < 600;
      const { page, errs } = await open(w, h, phone ? { hasTouch: true, isMobile: true } : {});
      const names = await page.$$eval('[data-st]', es => es.map(e => e.dataset.st));
      const known = await page.evaluate(() => (window.__sa?.players || []).map(p => p.name));
      ok('A1', names.length === N_SCENES && names.every(n => known.includes(n)), `${w}px ${names.length} hosts, ${known.length} mounted (want ${N_SCENES})`);

      if (want('A2')) {
        const still = [];
        for (const n of names) {
          await page.$eval(`[data-st="${n}"]`, e => e.scrollIntoView({ block: 'center' }));
          await page.waitForTimeout(250);
          const sig = () => page.$eval(`[data-st="${n}"] svg`, s => s.innerHTML);
          const a = await sig(); await page.waitForTimeout(400); const c = await sig(); await page.waitForTimeout(600); const d = await sig();
          if (a === c || c === d) still.push(n);
        }
        ok('A2', !still.length, `${w}px ${still.length ? 'still: ' + still.join(', ') : 'every scene moves'}`);
      }

      if (want('A3') || want('A4')) {
        const geo = await page.evaluate(() => {
          const out = [], dirty = [], tiny = [];
          const SL = { band: { gap: [0, 6], T: [20, 600], ppmExp: [-3, 2] }, rt: { T: [20, 400] }, heat: { T: [50, 600] } };
          const TG = { bonds: [{ v: true }, { conj: true }, { wet: true, v: true }], band: [{ dope: 'n' }, { dope: 'p' }, { fall: true }, { fall: true, gap: 1.9 }, { fall: true, gap: 2.7 }, { fall: true, gap: 4 }], rt: [{ log: true }, { nichrome: true }], heat: [{ alloy: true }], stat: [{ humid: true }, { anti: true }], dielectric: [{ fill: 'air' }, { fill: 'water' }], atom: [{ sym: 'C', form: 0 }, { sym: 'C', form: 5 }, { sym: 'Og', form: 0 }, { sym: 'H', form: 1 }], map: [{ pick: 0 }, { pick: 11 }] };
          for (const p of window.__sa.players) {
            const saved = { ...p.state }, wasRunning = p.running; p.running = false;
            const states = [{}];
            for (const [k, [lo, hi]] of Object.entries(SL[p.name] || {})) states.push({ [k]: lo }, { [k]: hi });
            for (const s of TG[p.name] || []) states.push(s);
            for (const extra of states) {
              Object.assign(p.state, saved, extra);
              for (let i = 0; i < 12; i++) {
                p.draw((i + 0.5) / 12);
                const m = p.svg.innerHTML;
                if (/NaN|undefined/.test(m)) dirty.push(`${p.name}: NaN/undefined`);
                if (/#[0-9a-f]{3,8}\b(?![^"]*\))/i.test(m.replace(/var\([^)]*\)/g, ''))) dirty.push(`${p.name}: a hex colour`);
                for (const g of p.svg.querySelectorAll('[stroke^="rgb"], [fill^="rgb"]')) if (!g.closest('[data-light]')) dirty.push(`${p.name}: rgb() outside the light`);
                for (const tx of p.svg.querySelectorAll('text')) {
                  if (!tx.textContent.trim()) continue;
                  const box = tx.getBBox(), panel = tx.closest('svg[data-panel]');
                  const [fx, fy, fw, fh] = panel ? panel.dataset.panel.split(' ').map(Number) : p.svg.getAttribute('viewBox').split(/\s+/).map(Number);
                  const inPanelX = box.x >= fx - 0.5 && box.x + box.width <= fx + fw + 0.5, inPanelY = box.y >= fy - 0.5 && box.y + box.height <= fy + fh + 0.5;
                  // a label in a narrow panel may belong to another panel's window: it only has to fit where it is shown
                  const shownHere = !panel || (box.x + box.width > fx && box.x < fx + fw && box.y + box.height > fy && box.y < fy + fh);
                  if (shownHere && !(inPanelX && inPanelY)) out.push(`${p.name} "${tx.textContent.slice(0, 18)}" ${JSON.stringify(extra)}`);
                  const m2 = tx.getScreenCTM(); if (shownHere && m2 && +tx.getAttribute('font-size') * Math.hypot(m2.a, m2.b) < 9.95) tiny.push(`${p.name} "${tx.textContent.slice(0, 14)}" ${(+tx.getAttribute('font-size') * Math.hypot(m2.a, m2.b)).toFixed(1)}px`);
                }
              }
            }
            Object.assign(p.state, saved); p.running = wasRunning; p.draw(0.55);
          }
          return { out: [...new Set(out)], dirty: [...new Set(dirty)], tiny: [...new Set(tiny)] };
        });
        ok('A3', !geo.out.length && !geo.tiny.length, `${w}px ${geo.out.length} labels outside their frame${geo.out.length ? ': ' + geo.out.slice(0, 4).join(' | ') : ''}; ${geo.tiny.length} under 10 px${geo.tiny.length ? ': ' + geo.tiny.slice(0, 4).join(' | ') : ''}`);
        ok('A4', !geo.dirty.length, `${w}px ${geo.dirty.length ? geo.dirty.slice(0, 4).join(' | ') : 'no NaN, undefined, hex, or stray rgb()'}`);
      }

      if (want('A6')) {
        const sc = await page.evaluate(() => {
          const sx = document.documentElement.scrollWidth > window.innerWidth + 1;
          const inner = [...document.querySelectorAll('main *')].filter(e => { const cs = getComputedStyle(e); return /auto|scroll/.test(cs.overflowX) && e.scrollWidth > e.clientWidth + 1; }).map(e => e.className || e.tagName);
          return { sx, inner };
        });
        ok('A6', !errs.length && !sc.sx && !sc.inner.length, `${w}px errors ${errs.length}${errs.length ? ' (' + errs[0].slice(0, 80) + ')' : ''}; page scrolls sideways ${sc.sx}; inner scrollers ${sc.inner.length}`);
      }

      if (want('A7')) {
        const min = phone ? 44 : 32;
        const small = await page.evaluate(min => [...document.querySelectorAll('#atoms button, #atoms input[type=range]')].filter(e => {
          const r = e.getBoundingClientRect(); if (!r.width || !r.height) return false;
          if (e.classList.contains('sa-cell')) return r.height < 44 || r.width < 44;
          if (e.classList.contains('sa-ghead')) return false;      // a header, not a target you need
          return r.height < min;
        }).map(e => `${e.className || e.tagName} "${(e.textContent || '').trim().slice(0, 14)}" ${Math.round(e.getBoundingClientRect().width)}×${Math.round(e.getBoundingClientRect().height)}`), min);
        ok('A7', !small.length, `${w}px ${small.length} targets too small${small.length ? ': ' + small.slice(0, 4).join(' | ') : ''}`);
      }

      if (want('A9')) {
        const r9 = await page.evaluate(async () => {
          const { ELEMENTS, TEXTILE } = window.__sa, problems = [], style = {};
          const cells = window.__sa.cells();
          for (const c of cells) {
            const e = ELEMENTS.find(x => x.sym === c.dataset.sym), want = e.Z >= 104 ? 'predicted' : e.cls;
            if (!c.classList.contains(`sa-cell--${want}`)) problems.push(`${e.sym} not shaded ${want}`);
            const cs = getComputedStyle(c), sig = `${cs.backgroundColor}|${cs.backgroundImage}|${cs.borderTopColor}`;
            (style[want] = style[want] || new Set()).add(cs.backgroundColor + '|' + cs.backgroundImage);
            if (/47,\s*163,\s*163/.test(sig + cs.boxShadow + cs.outlineColor + cs.color)) problems.push(`${e.sym} carries petrol`);
            if (c.classList.contains('is-textile') !== !!TEXTILE[e.sym]) problems.push(`${e.sym} thread mark wrong`);
          }
          for (const [k, s] of Object.entries(style)) if (s.size !== 1) problems.push(`${k} cells have ${s.size} fills`);
          // two classes may share a background only if their borders differ (nonmetal: solid outline; predicted: dashed)
          const look = {};
          for (const c of cells) {
            const e = ELEMENTS.find(x => x.sym === c.dataset.sym), k = e.Z >= 104 ? 'predicted' : e.cls;
            if (look[k] || c.classList.contains('sa-cell--disputed')) continue;
            const cs = getComputedStyle(c); look[k] = `${cs.backgroundColor}|${cs.backgroundImage}|${cs.borderTopStyle}|${cs.borderTopColor}`;
          }
          const looks = Object.values(look); if (new Set(looks).size !== looks.length) problems.push('two classes look the same');
          // selected and faded states carry no petrol either
          window.__sa.select('Si'); document.querySelector('[data-sa-filter="metal"]').click();
          for (const c of cells) { const cs = getComputedStyle(c); if (/47,\s*163,\s*163/.test(cs.backgroundColor + cs.backgroundImage + cs.boxShadow + cs.outlineColor + cs.color)) problems.push(`${c.dataset.sym} petrol when selected or faded`); }
          document.querySelector('[data-sa-filter="all"]').click();
          let followed = 0;
          // at a narrow width the table shows one region at a time: walk the regions and click what each one shows
          const regions = [...document.querySelectorAll('[data-sa-region]')].filter(b => b.offsetParent);
          const todo = new Set(Object.keys(TEXTILE));
          for (const rb of (regions.length ? regions : [null])) {
            if (rb) rb.click();
          for (const sym of [...todo]) {
            const cell = cells.find(c => c.dataset.sym === sym); if (cell.hidden) continue;
            todo.delete(sym);
            cell.click();
            const n = document.querySelectorAll('.sa-forms button').length, p = window.__sa.players.find(q => q.name === 'atom');
            if (n !== TEXTILE[sym].forms.length) problems.push(`${sym}: ${n} material buttons for ${TEXTILE[sym].forms.length} forms`);
            if (p.state.sym !== sym) problems.push(`${sym}: the atom panel shows ${p.state.sym}`);
            if (!document.querySelector('.sa-facts').textContent.includes(window.__sa.ELEMENTS.find(e => e.sym === sym).name)) problems.push(`${sym}: facts not shown`);
            followed++;
          }
          }
          if (regions.length) regions[0].click();
          window.__sa.select('Cu');
          return { problems, followed, marks: cells.filter(c => c.classList.contains('is-textile')).length, nTex: Object.keys(TEXTILE).length };
        });
        ok('A9', !r9.problems.length && r9.marks === r9.nTex && r9.followed === r9.nTex, `${w}px ${r9.marks} thread marks for ${r9.nTex} textile elements; ${r9.followed} clicked through${r9.problems.length ? '; ' + r9.problems.slice(0, 5).join(' | ') : '; shading is element class only, no petrol on any cell'}`);
      }

      if (want('A10')) {
        const r10 = await page.evaluate(() => {
          const { TEXTILE } = window.__sa, p = window.__sa.players.find(q => q.name === 'atom'), problems = [];
          const wasRunning = p.running; p.running = false;
          const count = () => {
            const dots = [...p.svg.querySelectorAll('circle')].filter(c => /petrol/.test(c.getAttribute('fill') || ''));
            const rings = [...p.svg.querySelectorAll('circle')].filter(c => (c.getAttribute('fill') === 'none') && /petrol/.test(c.getAttribute('stroke') || ''));
            const cx = c => { const bb = c.getBBox(); const pan = c.closest('svg[data-panel]'); return pan ? bb.x : bb.x; };
            return { atomDots: dots.filter(c => cx(c) < 180).length + rings.filter(c => cx(c) < 180).length, dots: dots.filter(c => cx(c) >= 180).length, rings: rings.filter(c => cx(c) >= 180).length };
          };
          for (const sym of ['H', 'C', 'Cu', 'Fe', 'Si', 'Og', 'U']) { p.state.sym = sym; p.state.form = 0; p.draw(0.4); if (count().atomDots) problems.push(`${sym}: petrol in the atom`); }
          const FREE = ['metal', 'alloy', 'liquid', 'semimetal'], NONE = ['insulator', 'ionic'];
          let n = 0;
          for (const [sym, t] of Object.entries(TEXTILE)) t.forms.forEach((f, i) => {
            p.state.sym = sym; p.state.form = i; p.draw(0.4); const c = count(); n++;
            if (FREE.includes(f.kind) && c.dots < 4) problems.push(`${sym}/${f.name}: ${f.kind} drawn with ${c.dots} free electrons`);
            if (NONE.includes(f.kind) && (c.dots || c.rings)) problems.push(`${sym}/${f.name}: ${f.kind} drawn with petrol`);
            if (f.kind === 'polymer' && (!c.rings || c.dots)) problems.push(`${sym}/${f.name}: polymer drawn with ${c.rings} holes and ${c.dots} dots`);
          });
          p.state.sym = 'Cu'; p.state.form = 0; p.running = wasRunning; p.draw(0.55);
          return { problems, n };
        });
        ok('A10', !r10.problems.length, `${w}px ${r10.n} material forms drawn${r10.problems.length ? '; ' + r10.problems.slice(0, 4).join(' | ') : '; petrol only where electrons are free'}`);
      }

      if (phone && want('A15')) {
        const r15 = await page.evaluate(async () => {
          const shown = {}, problems = [];
          for (const reg of ['s', 'd1', 'd2', 'p', 'f']) {
            document.querySelector(`[data-sa-region="${reg}"]`).click();
            await new Promise(r => setTimeout(r, 60));
            const vis = window.__sa.cells().filter(c => getComputedStyle(c).display !== 'none');
            const cols = new Set(vis.map(c => Math.round(c.getBoundingClientRect().left)));
            if (cols.size > 6) problems.push(`${reg}: ${cols.size} columns`);
            for (const c of vis) { shown[c.dataset.sym] = (shown[c.dataset.sym] || 0) + 1; const r = c.getBoundingClientRect(); if (r.width < 44 || r.height < 44) problems.push(`${reg} ${c.dataset.sym} ${Math.round(r.width)}×${Math.round(r.height)}`); }
            const hiddenShown = window.__sa.cells().filter(c => c.hidden && getComputedStyle(c).display !== 'none').length;
            if (hiddenShown) problems.push(`${reg}: ${hiddenShown} cells from other regions still displayed`);
          }
          document.querySelector('[data-sa-region="s"]').click();
          const counts = Object.values(shown);
          return { problems, n: Object.keys(shown).length, once: counts.every(k => k === 1) };
        });
        ok('A15', !r15.problems.length && r15.n === 118 && r15.once, `390px regions show ${r15.n} elements, each once ${r15.once}${r15.problems.length ? '; ' + r15.problems.slice(0, 4).join(' | ') : ''}`);
      }

      if (!phone) {
        // ---------- A8 ----------
        if (want('A8')) {
          const d = await page.evaluate(async () => { const m = await import('/smart-textiles-atoms-data.js'); return { E: m.ELEMENTS.map(e => ({ Z: e.Z, sym: e.sym, shells: e.shells, group: e.group, cls: e.cls, disputed: !!e.disputed, valence: e.valence, fRow: e.fRow || null })), M: m.METALLOIDS, N: m.NONMETALS }; });
          const pr = [];
          if (d.E.length !== 118 || d.E.some((e, i) => e.Z !== i + 1)) pr.push('not 118 numbered elements');
          for (const e of d.E) if (e.shells.reduce((a, b) => a + b, 0) !== e.Z) pr.push(`${e.sym} shells sum`);
          for (const [sym, sh] of Object.entries(CONFIGS)) { const e = d.E.find(x => x.sym === sym); if (JSON.stringify(e.shells) !== JSON.stringify(sh)) pr.push(`${sym} shells ${e.shells} want ${sh}`); }
          for (const e of d.E) {
            if (e.group === 1 || e.group === 2) { if (e.valence !== e.group) pr.push(`${e.sym} valence`); }
            else if (e.group >= 13) { const want = e.Z === 2 ? 2 : e.group - 10; if (e.valence !== want) pr.push(`${e.sym} valence ${e.valence} want ${want}`); if (e.shells[e.shells.length - 1] !== want && e.Z < 104) pr.push(`${e.sym} outer shell ${e.shells.at(-1)} against the group rule ${want}`); }
          }
          if (JSON.stringify([...d.M].sort()) !== JSON.stringify([...METALLOIDS].sort())) pr.push('metalloid set');
          if (JSON.stringify([...d.N].sort()) !== JSON.stringify([...NONMETALS].sort())) pr.push('nonmetal set');
          for (const e of d.E) {
            const want = e.Z >= 104 ? 'predicted' : NONMETALS.includes(e.sym) ? 'nonmetal' : METALLOIDS.includes(e.sym) || e.sym === 'At' ? 'metalloid' : 'metal';
            if (e.cls !== want) pr.push(`${e.sym} class ${e.cls} want ${want}`);
          }
          if (!d.E.find(e => e.sym === 'Po').disputed || !d.E.find(e => e.sym === 'At').disputed) pr.push('Po/At not marked disputed');
          ok('A8', !pr.length, pr.length ? pr.slice(0, 6).join(' | ') : '118 elements; shells sum to Z; ten configurations match; group rule holds; classes as declared');
        }
        // ---------- A11 ----------
        if (want('A11')) {
          const grid = []; for (const gap of [0, 0.66, 1.12, 1.42, 2.7, 5.5]) for (const T of [100, 300, 600]) for (const [dope, ppm] of [['none', 0], ['n', 1e-3], ['n', 1], ['p', 100]]) grid.push([gap, T, dope, ppm]);
          const got = await page.evaluate(async grid => { const m = await import('/smart-textiles-atoms-physics.js'); return grid.map(g => { const r = m.bandCalc(...g); return { n: r.n, p: r.p, nm: m.wavelengthNm(g[0]) }; }); }, grid);
          const mis = []; grid.forEach((g, i) => { const w2 = bandLaw(...g); if (!close(got[i].n, w2.n, 1e-6) || !close(got[i].p, w2.p, 1e-6)) mis.push(`${g.join('/')}: n ${got[i].n.toExponential(3)} want ${w2.n.toExponential(3)}`); if (g[0] > 0 && !close(got[i].nm, 1240 / g[0], 1e-9)) mis.push(`${g[0]} eV: λ`); });
          // the sliders: state, read-out, drawing
          const sl = await page.evaluate(async () => {
            const p = window.__sa.players.find(q => q.name === 'band'), input = document.querySelector('input[data-sa-for="band"][data-sa-key="gap"]');
            p.running = false; p.draw(0.3); const before = p.svg.innerHTML, ro = document.querySelector('[data-sa-readout="band"]').textContent;
            input.value = '5.5'; input.dispatchEvent(new Event('input')); p.draw(0.3);
            const res = { state: p.state.gap, drawn: p.svg.innerHTML !== before, read: document.querySelector('[data-sa-readout="band"]').textContent !== ro, out: document.querySelector('[data-sa-out="band.gap"]').textContent };
            p.state.fall = true; input.value = '2.7'; input.dispatchEvent(new Event('input'));
            let blue = 0; for (let i = 0; i < 20; i++) { p.draw(0.38 + i * 0.005); blue += p.svg.querySelectorAll('[data-light] [stroke^="rgb"]').length; }
            input.value = '1.12'; input.dispatchEvent(new Event('input'));
            let ir = 0; for (let i = 0; i < 20; i++) { p.draw(0.38 + i * 0.005); ir += p.svg.querySelectorAll('[data-light] [stroke^="rgb"]').length; }
            const irText = document.querySelector('[data-sa-readout="band"]').textContent;
            p.state.fall = false; p.running = true;
            return { ...res, blue, ir, irText };
          });
          const slOk = sl.state === 5.5 && sl.drawn && sl.read && /5\.50 eV/.test(sl.out) && sl.blue > 0 && sl.ir === 0 && /infrared/.test(sl.irText);
          ok('A11', !mis.length && slOk, `${grid.length} settings against the restated law${mis.length ? ': ' + mis.slice(0, 3).join(' | ') : ''}; slider → state ${sl.state}, drawing ${sl.drawn}, read-out ${sl.read}; light coloured at 2.7 eV ${sl.blue > 0}, uncoloured and "infrared" at 1.12 eV ${sl.ir === 0 && /infrared/.test(sl.irText)}`);
        }
        // ---------- A12 ----------
        if (want('A12')) {
          const Ts = []; for (let T = 20; T <= 400; T += 5) Ts.push(T);
          const got = await page.evaluate(async Ts => { const m = await import('/smart-textiles-atoms-physics.js'); return { metal: Ts.map(m.RT.metal), nichrome: Ts.map(m.RT.nichrome), thermistor: Ts.map(T => T >= 150 ? m.RT.thermistor(T) : null), sup: Ts.map(m.RT.super), tc: m.TC_YBCO }; }, Ts);
          const mis = [];
          Ts.forEach((T, i) => {
            for (const k of ['metal', 'nichrome']) if (!close(got[k][i], RT_LAW[k](T))) mis.push(`${k} ${T} K`);
            if (T >= 150 && !close(got.thermistor[i], RT_LAW.thermistor(T))) mis.push(`thermistor ${T} K`);
            if (T < 93 && got.sup[i] !== 0) mis.push(`superconductor ${T} K not zero`);
            if (T >= 93 && !(got.sup[i] > 0)) mis.push(`superconductor ${T} K zero`);
          });
          const rising = got.metal.slice(Ts.indexOf(150)).every((v, i, a) => !i || v > a[i - 1]), falling = got.thermistor.slice(Ts.indexOf(150)).every((v, i, a) => !i || v < a[i - 1]);
          ok('A12', !mis.length && rising && falling && got.tc === 93, `${Ts.length} temperatures${mis.length ? ': ' + mis.slice(0, 3).join(' | ') : ''}; metal rises ${rising}, semiconductor falls ${falling}, Tc ${got.tc} K`);
        }
        // ---------- A13 ----------
        if (want('A13')) {
          const r = await page.evaluate(async () => {
            const m = await import('/smart-textiles-atoms-physics.js');
            document.querySelector('[data-st-for="dielectric"][data-st-value="air"]').click();
            const air = document.querySelector('[data-sa-readout="dielectric"]').textContent;
            document.querySelector('[data-st-for="dielectric"][data-st-value="water"]').click();
            const water = document.querySelector('[data-sa-readout="dielectric"]').textContent;
            document.querySelector('[data-st-for="dielectric"][data-st-value="polyester"]').click();
            return { a: m.capPF(1), w: m.capPF(80), air, water };
          });
          const want1 = 8.854e-12 * 1 * 4e-4 / 3e-3 * 1e12, want80 = want1 * 80;
          ok('A13', close(r.a, want1) && close(r.w, want80) && r.air.includes(want1.toFixed(2)) && r.water.includes(want80.toFixed(2)), `air ${r.a.toFixed(3)} pF (want ${want1.toFixed(3)}), water ${r.w.toFixed(2)} pF; read-outs "${r.air}" / "${r.water}"`);
        }
        // ---------- A14 ----------
        if (want('A14')) {
          const r = await page.evaluate(async () => { const m = await import('/smart-textiles-atoms-physics.js'); return { s: m.SPEEDS, text: document.querySelector('[data-st="drift"] figcaption').textContent }; });
          const sOk = r.s.random === 1.57e6 && r.s.drift === 7.4e-5 && r.s.signal === 2e8, tOk = /1\.6\s*×\s*10\s*6/.test(r.text.replace(/\s+/g, ' ')) && /0\.07 mm\/s/.test(r.text) && /2\s*×\s*10\s*8/.test(r.text.replace(/\s+/g, ' '));
          ok('A14', sOk && tOk, `module ${JSON.stringify(r.s)}; page text carries the three speeds ${tOk}`);
        }
        // ---------- A16 ----------
        if (want('A16')) {
          const no9 = await (await fetch(base + '/smart-textiles.html')).text(), p0 = await (await fetch(base + '/smart-textiles-atoms.html')).text();
          const lede = /class="st-lede-sub"[\s\S]*?href="smart-textiles-atoms\.html"/.test(no9.split('</p>').find(x => x.includes('st-lede-sub')) + '</p>');
          const why = [...no9.matchAll(/class="sub st-why"><a href="smart-textiles-atoms\.html#([a-z-]+)"/g)].map(m => m[1]);
          const missing = why.filter(id => !p0.includes(`id="${id}"`));
          const back = /class="project-header__back">&larr; Smart Textiles/.test(p0) && p0.includes('href="smart-textiles.html" class="project-header__back"');
          ok('A16', lede && why.length === 7 && !missing.length && back, `lede link ${lede}; ${why.length} Why? pointers (want 7)${missing.length ? ', anchors missing: ' + missing.join(', ') : ''}; header back to No. 09 ${back}`);
        }
      }
      // ---------- A17 ----------
      if (want('A17')) {
        const r = await page.evaluate(async () => {
          const MIN = 10, NARROW_W = 340, out = { want: [], shown: [], problems: [] };
          const minOf = m => Math.min(...[...m.matchAll(/font-size="([\d.]+)"/g)].map(x => +x[1]));
          for (const p of window.__sa.players) {
            const m = p.svg.getScreenCTM(); if (!m) continue;
            const k = p.narrow && p.scene.narrow?.panels ? m.a * NARROW_W / p.scene.narrow.panels[0][2] : m.a;
            const own = minOf(p.scene.draw(p.lastT ?? 0.55, { ...p.state, _narrow: false }));
            if (own * k < MIN) out.want.push(p.name);
            const b = document.querySelector(`.st-zoom-btn[data-zoom-for="${p.name}"]`);
            if (b && !b.hidden) out.shown.push(p.name);
          }
          for (const name of out.shown) {
            const b = document.querySelector(`.st-zoom-btn[data-zoom-for="${name}"]`), p = window.__sa.players.find(q => q.name === name);
            b.scrollIntoView({ block: 'center' }); b.click(); await new Promise(res => setTimeout(res, 250));
            const d = document.querySelector('.st-zoom'), svg = d?.querySelector('.st-zoom__body svg');
            if (!d?.open || !svg) { out.problems.push(`${name}: no dialog`); continue; }
            if (svg.getAttribute('viewBox') !== p.scene.vb) out.problems.push(`${name}: dialog viewBox ${svg.getAttribute('viewBox')} not the scene's ${p.scene.vb}`);
            const own = minOf(p.scene.draw(p.lastT ?? 0.55, { ...p.state, _narrow: false })), drawn = minOf(svg.innerHTML);
            if (Math.abs(drawn - own) > 1e-6) out.problems.push(`${name}: dialog's smallest label ${drawn} units, the scene's own ${own} (a floored copy)`);
            const px = [...svg.querySelectorAll('text')].map(t => (+t.getAttribute('font-size')) * t.getScreenCTM().a);
            const lo = Math.min(...px); if (!(lo >= MIN - 0.01)) out.problems.push(`${name}: smallest label ${lo.toFixed(2)} px`);
            d.querySelector('[data-zoom-close]').click(); await new Promise(res => setTimeout(res, 80));
          }
          return out;
        });
        const same = r.want.length === r.shown.length && r.want.every(n => r.shown.includes(n));
        ok('A17', same && !r.problems.length && (!phone || r.shown.length > 0), `${w}px Enlarge on [${r.shown.join(', ')}], restated [${r.want.join(', ')}]${r.problems.length ? '; ' + r.problems.slice(0, 4).join(' | ') : phone ? '; every dialog on the whole viewBox, labels ≥ 10 px' : ''}`);
      }
      await page.close();
    }
    // ---------- A5: reduced motion ----------
    if (want('A5')) {
      const { page } = await open(1280, 900, { reducedMotion: 'reduce' });
      const res = await page.evaluate(async () => {
        const out = [];
        for (const p of window.__sa.players) { p.host.scrollIntoView({ block: 'center' }); await new Promise(r => setTimeout(r, 120)); const a = p.svg.innerHTML; await new Promise(r => setTimeout(r, 450)); if (a !== p.svg.innerHTML || p.running) out.push(p.name + ' moved'); }
        const p = window.__sa.players.find(q => q.name === 'atom'); p.host.scrollIntoView({ block: 'center' }); for (let i = 0; i < 40 && !p.visible; i++) await new Promise(r => setTimeout(r, 50)); p.host.click(); await new Promise(r => setTimeout(r, 200)); const a = p.svg.innerHTML; await new Promise(r => setTimeout(r, 450));
        return { out, plays: a !== p.svg.innerHTML };
      });
      ok('A5', !res.out.length && res.plays, `${res.out.length ? res.out.slice(0, 3).join(', ') : 'every scene holds one still frame'}; a click plays ${res.plays}`);
      await page.close();
    }
  } finally { await b.close(); server.close(); }
  return { bad, fails };
}

const MUTANTS = [
  { id: 'still-frames', breaks: ['A2'], edits: [['smart-textiles-core.js', 'p.last = now; p.draw(fr((now - p.t0) / p.scene.dur));', 'p.last = now;']] },
  { id: 'gap-over-kT', breaks: ['A11'], edits: [['smart-textiles-atoms-physics.js', 'Math.exp(-gap / (2 * K_B * T))', 'Math.exp(-gap / (K_B * T))']] },
  { id: 'metal-cells-petrol', breaks: ['A9'], edits: [['smart-textiles-atoms.css', '.sa-cell--metal { background: var(--color-line-strong);', '.sa-cell--metal { background: var(--petrol-bright);']] },
  { id: 'copper-exception-lost', breaks: ['A8'], edits: [['smart-textiles-atoms-data.js', '24: [[3, 2, +1], [4, 0, -1]], 29: [[3, 2, +1], [4, 0, -1]],', '24: [[3, 2, +1], [4, 0, -1]],']] },
  { id: 'label-off-frame', breaks: ['A3'], edits: [['smart-textiles-atoms-scenes.js', "s += txt(270, 58, String(Z)", "s += txt(470, 58, String(Z)"]] },
  { id: 'light-as-hex', breaks: ['A4'], edits: [['smart-textiles-atoms-physics.js', 'return `rgb(${c(r)}, ${c(g)}, ${c(b)})`;', "return '#5577ff';"]] },
  { id: 'metal-tcr-flipped', breaks: ['A12'], edits: [['smart-textiles-atoms-physics.js', 'metal: T => Math.max(0.02, 1 + TCR_COPPER * (T - 293)),', 'metal: T => Math.max(0.02, 1 - TCR_COPPER * (T - 293)),']] },
  { id: 'insulator-gets-electrons', breaks: ['A10'], edits: [['smart-textiles-atoms-scenes.js', "    if (kind === 'semiconductor') {\n      const u = fr(t)", "    if (true) {\n      const u = fr(t)"]] },
  { id: 'hidden-cells-shown', breaks: ['A15'], edits: [['smart-textiles-atoms.css', '.sa-cell[hidden], .sa-ghead[hidden], .sa-gap[hidden], .sa-flabel[hidden] { display: none; }', '']] },
  { id: 'enlarge-judges-the-floored-labels', breaks: ['A17'], edits: [['smart-textiles-atoms.js', 'enlarge(players, { raw: true });', 'enlarge(players);']] },
  { id: 'enlarge-dialog-shows-the-floored-copy', breaks: ['A17'], edits: [['smart-textiles-zoom.js', "    if (raw) { big.setAttribute('viewBox', p.scene.vb); big.removeAttribute('data-narrow'); big.innerHTML = sceneMarkup(p); }\n", ''], ['smart-textiles-zoom.js', 'p.mirrorRaw = raw; zoom.showModal();', 'p.mirrorRaw = false; zoom.showModal();']] },
  { id: 'why-anchor-broken', breaks: ['A16'], edits: [['smart-textiles.html', 'href="smart-textiles-atoms.html#textiles">Why? Part 00 &middot; 07: electrons', 'href="smart-textiles-atoms.html#static">Why? Part 00 &middot; 07: electrons']] },
];

const args = process.argv.slice(2);
if (args.includes('--negative-control') || args.some(a => a.startsWith('--mutant='))) {
  const pick = args.find(a => a.startsWith('--mutant='))?.slice(9).split(',');
  const list = pick ? MUTANTS.filter(m => pick.includes(m.id)) : MUTANTS;
  // every anchor, before any mutant runs
  const stale = MUTANTS.flatMap(m => m.edits.filter(([f, from]) => (fs.readFileSync(path.join(REPO, f), 'utf8').split(from).length - 1) !== 1).map(([f]) => `${m.id} (${f})`));
  if (stale.length) { console.log('FAIL anchors that do not match exactly once: ' + stale.join(', ')); process.exit(1); }
  let missed = 0;
  for (const m of list) {
    const { fails } = await run({ edits: m.edits }, true, m.breaks);
    const caught = m.breaks.every(id => fails.has(id));
    console.log(`${caught ? 'caught' : 'MISSED'} ${m.id}: ${m.breaks.join(', ')} ${caught ? 'failed as it should' : 'stayed green'}`);
    if (!caught) missed++;
  }
  console.log(missed ? `\nNEGATIVE CONTROL FAILED: ${missed} of ${list.length} mutants not caught` : `\nnegative control: ${list.length} of ${list.length} mutants caught`);
  process.exit(missed ? 1 : 0);
} else {
  const { bad } = await run();
  console.log(bad ? `\n${bad} check(s) failed` : '\nall checks passed');
  process.exit(bad ? 1 : 0);
}
