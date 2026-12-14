#!/usr/bin/env node
/* ===================================================================
   THE OUTLINE WIDTH GATE (F6-sym-2, Oct 17 — Eva's ruling: in CURVE mode
   Petal width SCALES the drawn curve's widths, and a width drag that would put
   a scaled point under the print floor is REFUSED through the outline's own
   validator, the editor saying which point; docs/bloom-outline-curve-2-
   outcome.md). Browser only, through the real page and the real slider events.

   The width is moved by the REAL KEYBOARD (a hand edit): since #499 the
   refusal answers trusted events only, the cup's and the seed's own rule, and
   a value written by script is a LOADED state the build lifts and tells.
     WD0  ACCEPTED: on the default curve loaded at 23 mm, one step to 24 mm
          builds, the build's outline record carries the 1.5x scale, and no
          refusal shows.
     WD1  REFUSED: on the long tail (whose 0.03-of-the-length run is 1.05 mm
          wide at 16 mm, 0.853 at 13 and 0.788 at 12, against the 0.80 floor)
          loaded at 13 mm, one step to 12 is refused — the slider reads 13
          again, the build on screen is still the 13 mm one (scale 13/16, no
          point lifted), and the outline editor's status line names the
          Petal width and the point.
     WD2  LAW IS NEVER REFUSED: the same step in LAW mode builds 10 mm.
     WD3  A LOAD IS NEVER REFUSED (#499): the long tail written by script at
          10 mm over a page drawing it at 16 builds at 10 (scale 10/16, the
          tail lifted and told) with no refusal on the editor — the width the
          file asked for is the width built.

   OC2 (both STL gates) holds the VALIDATOR and the BUILD to one decision on
   every row; this gate is the only witness that the SLIDER asks it — a width
   listener that never ran would leave every OC clause green, since the build
   then lifts and tells.

   `--negative-control` serves three broken copies of bloom.js through the page
   route and requires each to redden the clause it names: the listener never
   registered (WD1), the candidate's width never reaching the validator (WD1),
   and the refusal answering a load again (WD3, #499). Every anchor is checked
   before any copy is served.
   =================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serveRepo, launchPage, openBloom, applyConfig, settleBuild } from './bloom-harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NEGATIVE = process.argv.includes('--negative-control');
const TAIL = { mode: 'symmetric', points: [[0, 0.06], [0.15, 0.14], [0.3, 0.12], [0.5, 0.05], [0.85, 0.03], [1, 0]] };
const DEF = { mode: 'symmetric', points: [[0, 0.05], [0.15, 0.16], [0.36, 0.2286], [0.7, 0.178], [0.9, 0.1], [1, 0]] };

/* THE HAND: focus the range and step it with the keyboard (a trusted event). */
async function step(page, key) {
  await page.evaluate(() => { for (let d = document.getElementById('petalWidth').closest('details'); d; d = d.parentElement && d.parentElement.closest('details')) d.open = true; });
  await page.focus('#petalWidth'); await page.keyboard.press(key);
  await settleBuild(page);
}
const facts = (page) => page.evaluate(() => {
  const m = window.__bloomMetrics();
  const tc = (m.petalRingTipCap || []).find((x) => x) || null;
  const o = tc && tc.outline;
  const st = document.querySelector('#petalOutlineCurve')?.closest('.bl-ctrl')?.querySelector('.bl-curve-status');
  return { width: document.getElementById('petalWidth').value, scale: o ? o.scale : null, lifted: o ? o.lifted.length : null,
           status: st && !st.hidden ? st.textContent : '' };
});

async function run(port, override = null) {
  const { browser, page } = await launchPage({ viewport: { width: 1400, height: 1000 } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  if (override) await page.route('**/bloom.js', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: override }));
  const out = {};
  try {
    const go = async (sets) => { await openBloom(page, port); const bad = await applyConfig(page, sets); if (bad.length) throw new Error(bad.join('; ')); };
    const CV = (c) => [{ id: 'petalOutlineMode', value: 'CURVE' }, { id: 'petalOutlineCurve', value: JSON.stringify(c) }];
    const W = (v) => [{ id: 'petalWidth', value: String(v) }];
    /* WD0 */
    await go([...CV(DEF), ...W(23)]); await step(page, 'ArrowRight');
    { const f = await facts(page); out.WD0 = (f.width === '24' && Math.abs(f.scale - 1.5) < 1e-12 && !f.status) ? null : `one step 23 -> 24 mm on the default curve: slider ${f.width}, built scale ${f.scale}, status ${JSON.stringify(f.status)} — want 24, 1.5, none`; }
    /* WD1 */
    await go([...CV(TAIL), ...W(13)]); await step(page, 'ArrowLeft');
    { const f = await facts(page); out.WD1 = (f.width === '13' && f.scale === 13 / 16 && f.lifted === 0 && /Petal width 12 mm/.test(f.status) && /point \d+/.test(f.status)) ? null : `one step 13 -> 12 mm on the long tail: slider ${f.width}, built scale ${f.scale}, lifted ${f.lifted}, status ${JSON.stringify(f.status)} — want the slider back at 13, the 13 mm build, and the editor naming the width and the point`; }
    /* WD2 */
    await go(W(11)); await step(page, 'ArrowLeft');
    { const f = await facts(page); out.WD2 = f.width === '10' ? null : `one step 11 -> 10 mm in LAW mode left the slider at ${f.width}`; }
    /* WD3 */
    await go(CV(TAIL)); { const bad = await applyConfig(page, W(10)); if (bad.length) out.WD3 = `the load did not take: ${bad.join('; ')}`; }
    if (!out.WD3) { const f = await facts(page); out.WD3 = (f.width === '10' && f.scale === 10 / 16 && f.lifted > 0 && !f.status) ? null : `a LOAD of 10 mm over the long tail at 16: slider ${f.width}, built scale ${f.scale}, lifted ${f.lifted}, status ${JSON.stringify(f.status)} — want 10, 0.625, the tail lifted, no refusal (#499)`; }
    if (errors.length) out.page = `page errors: ${errors.join(' | ')}`;
  } finally { await browser.close(); }
  return out;
}

const { server, port } = await serveRepo();
const src = fs.readFileSync(path.join(ROOT, 'bloom.js'), 'utf8');
const MUTANTS = [
  { id: 'the-width-listener-never-runs', wd: 'WD1', find: "window.addEventListener('input', onWidthEdit, true);\nwindow.addEventListener('change', onWidthEdit, true);", into: '' },
  { id: 'the-candidate-width-never-reaches-the-validator', wd: 'WD1', find: "scale: outlineWidthScale({ petalWidth: widthTo !== null ? widthTo : o.widthMm + widthDelta })", into: 'scale: o.scale' },
  { id: 'the-width-refusal-answers-a-load', wd: 'WD3', find: "if (e.target !== w || !w || builtPetalWidth === null || !e.isTrusted) return;", into: "if (e.target !== w || !w || builtPetalWidth === null) return;" },
];
let failed = false;
if (NEGATIVE) {
  for (const mu of MUTANTS) { const n = src.split(mu.find).length - 1; if (n !== 1) { console.log(`ANCHOR: ${mu.id} matches ${n}x — disarmed`); failed = true; } }
  if (!failed) for (const mu of MUTANTS) {
    const r = await run(port, src.replace(mu.find, mu.into));
    const fired = r[mu.wd] !== null && r[mu.wd] !== undefined;
    console.log(`  ${fired ? 'caught' : 'MISSED'}  ${mu.id}${fired ? ` — ${mu.wd}: ${r[mu.wd]}` : ''}`);
    if (!fired) failed = true;
  }
  console.log(`\nOUTLINE WIDTH GATE (negative control): ${failed ? 'FAILED' : 'every mutant reddened the clause it names'}`);
} else {
  const r = await run(port);
  for (const [k, v] of Object.entries(r)) { console.log(`  ${v ? 'FAIL' : 'ok  '} ${k}${v ? `: ${v}` : ''}`); if (v) failed = true; }
  console.log(`\nOUTLINE WIDTH GATE: ${failed ? 'FAIL' : 'PASS — the width scales the curve, a narrowing hand step is refused and told, a load is built and told, LAW is never refused'}`);
}
server.close();
process.exit(failed ? 1 : 0);
