#!/usr/bin/env node
/* EXPORT REFUSAL GATE (#231, the small-fix bundle item 4 —
   docs/bloom-small-fix-bundle-outcome.md §4).

   The Get STL handler used to build the whole export mesh and only THEN compare
   its count with EXPORT_TRI_BUDGET, so an over-cap design cost a full export
   build (a minute and more) to produce a refusal. With print preview on — the
   page as shipped — the build on screen IS an export-mode build of the same
   inputs, so its triangle count is the count the handler would build, exactly.
   The handler now refuses from that count when the inputs still match, and
   builds as before in every other case. The property that can fail is the
   converse as much as the speed: A DESIGN THAT WOULD FIT MUST NEVER BE REFUSED,
   and a count from a build of DIFFERENT inputs must never be used.

   THE CLAUSES — each on a fresh page opened AS SHIPPED (print preview on):
     R1  an over-cap matrix row (`TEXTURE CAP: past 0.50 mm …`): the click
         refuses EARLY (the page's own early-refusal counter moves), with the
         refusal line on the read-out, no download, and the count it quotes is
         the row's EXPORT_REFUSED_XFAIL figure — a different owner from the
         page's record (measured in Node, held by XR1 in the export gate).
     R2  a row just UNDER the cap (`TEXTURE CAP: PEBBLE x 40 petals x 3 whorls
         on a 50 mm petal`, 1,970,596 of 2,000,000): the click exports a file,
         and the early counter does not move.
     R3  a control changed in the SAME task as the click (no rebuild between):
         the record's inputs no longer match, so nothing is refused early — the
         handler builds (and on this design still refuses, late, from its own
         count).

   `--negative-control` serves three broken copies of bloom.js through the page
   route and requires each to redden exactly the clauses it names; every anchor
   is checked to match exactly once before any mutant runs.

   Run: node tools/verify-bloom-export-refusal.mjs [--negative-control]
   Needs playwright-core and three@0.161.0 (npm i --no-save). Not in CI: each
   clause builds a near-cap design in the browser (a minute or so a clause). */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serveRepo, launchPage, openBloom, applyConfig, settleBuild, buildMatrix, EXPORT_REFUSED_XFAIL, REFUSED_ROW_BUILD_MS } from './bloom-harness.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NEGATIVE = process.argv.includes('--negative-control');
const M = buildMatrix();
const rowOf = (prefix) => {
  const r = M.find((x) => x.label.startsWith(prefix));
  if (!r) throw new Error(`no matrix row starts with ${JSON.stringify(prefix)} — the gate names a row the matrix no longer has`);
  return r;
};
const OVER = rowOf('TEXTURE CAP: past 0.50 mm');
const UNDER = rowOf('TEXTURE CAP: PEBBLE x 40 petals x 3 whorls on a 50 mm petal');
const overDeclared = EXPORT_REFUSED_XFAIL[OVER.label];
if (!overDeclared) throw new Error(`${OVER.label} carries no EXPORT_REFUSED_XFAIL entry — R1 has no independent count to compare with`);

const MUTANTS = [
  { id: 'the-early-refusal-is-removed', breaks: ['R1'],
    edits: [['if (lastExactExport && lastExactExport.tris > EXPORT_TRI_BUDGET && lastExactExport.key === exportKey(ui)) {', 'if (false) {']] },
  { id: 'the-record-is-used-whatever-the-inputs', breaks: ['R3'],
    edits: [['lastExactExport.tris > EXPORT_TRI_BUDGET && lastExactExport.key === exportKey(ui)) {', 'lastExactExport.tris > EXPORT_TRI_BUDGET) {']] },
  { id: 'a-design-under-the-cap-is-refused-early', breaks: ['R2'],
    edits: [['if (lastExactExport && lastExactExport.tris > EXPORT_TRI_BUDGET && lastExactExport.key', 'if (lastExactExport && lastExactExport.tris > 0 && lastExactExport.key']] },
];
function mutate(src, m) {
  let out = src;
  for (const [from, to] of m.edits) {
    const n = out.split(from).length - 1;
    if (n !== 1) throw new Error(`mutant ${m.id}: anchor matches ${n} times (must be exactly 1): ${JSON.stringify(from.slice(0, 80))}`);
    out = out.replace(from, to);
  }
  return out;
}

async function openRow(port, row, override) {
  const { browser, page } = await launchPage();
  if (override) await page.route('**/bloom.js', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: override }));
  await openBloom(page, port, { asShipped: true });
  const bad = await applyConfig(page, row.set, null, { settleMs: REFUSED_ROW_BUILD_MS });
  if (bad.length) throw new Error(`${row.label}: the config did not take: ${bad.join('; ')}`);
  await settleBuild(page, REFUSED_ROW_BUILD_MS);
  return { browser, page };
}
const metrics = (page) => page.evaluate(() => { const m = window.__bloomMetrics(); return { early: m.exportRefusedEarly, exact: m.exactExportTris, mode: m.shownMode || null }; });
const readout = (page) => page.evaluate(() => document.getElementById('readout').textContent);

/* One click, timed, with a download listener armed first. */
async function click(page, sameTask = null) {
  const dl = page.waitForEvent('download', { timeout: REFUSED_ROW_BUILD_MS }).catch(() => null);
  /* timed INSIDE the page, around the handler alone: a Playwright click also
     waits on frames, and a frame of a two-million-triangle bloom on software GL
     is seconds */
  const ms = await page.evaluate((f) => { const t0 = performance.now(); (f ? new Function(`return (${f})`)() : () => document.getElementById('exportStl').click())(); return Math.round(performance.now() - t0); }, sameTask ? String(sameTask) : null);
  const got = await Promise.race([dl, new Promise((r) => setTimeout(() => r('none'), 3000))]);
  return { ms, download: got && got !== 'none' };
}

async function runClauses(port, override = null) {
  const out = [];
  const res = (id, ok, detail) => out.push({ id, ok, detail });
  /* R1 */
  {
    const { browser, page } = await openRow(port, OVER, override);
    try {
      const before = await metrics(page);
      const c = await click(page);
      const after = await metrics(page);
      const text = await readout(page);
      const quoted = Number((text.match(/export refused: ([\d,]+) tris/) || [])[1]?.replace(/,/g, ''));
      const ok = after.early === before.early + 1 && /export refused/.test(text) && !c.download && quoted === overDeclared.tris;
      res('R1', ok, `refused early ${after.early - before.early} time(s) in ${c.ms} ms; quotes ${quoted} tris, declared ${overDeclared.tris}; download ${c.download}`);
    } finally { await browser.close(); }
  }
  /* R2 */
  {
    const { browser, page } = await openRow(port, UNDER, override);
    try {
      const before = await metrics(page);
      const c = await click(page);
      const after = await metrics(page);
      const ok = c.download && after.early === before.early && before.exact !== null && before.exact <= 2000000;
      res('R2', ok, `the page's export record ${before.exact} tris; download ${c.download} after ${c.ms} ms; early refusals ${after.early - before.early}`);
    } finally { await browser.close(); }
  }
  /* R3 */
  {
    const { browser, page } = await openRow(port, OVER, override);
    try {
      const before = await metrics(page);
      /* change a control and click in ONE task: no event, so no rebuild, and
         the record on screen is now of other inputs */
      const c = await click(page, () => { const el = document.getElementById('petalLength'); el.value = String(Number(el.value) - 1); document.getElementById('exportStl').click(); });
      const after = await metrics(page);
      const text = await readout(page);
      const ok = after.early === before.early && /export refused/.test(text);
      res('R3', ok, `early refusals ${after.early - before.early} (must be 0); the handler built and ${/export refused/.test(text) ? 'refused from its own count' : 'did not refuse'} in ${c.ms} ms`);
    } finally { await browser.close(); }
  }
  return out;
}

const { server, port } = await serveRepo();
let failed = false;
try {
  if (!NEGATIVE) {
    const r = await runClauses(port);
    for (const x of r) console.log(`${x.ok ? 'ok  ' : 'FAIL'} ${x.id}: ${x.detail}`);
    failed = r.some((x) => !x.ok) || r.length !== 3;
    console.log(failed ? '\nEXPORT REFUSAL: FAILED' : '\nEXPORT REFUSAL: PASS — an over-cap design is refused before the export build, a design under the cap still exports, and a stale record is never used');
  } else {
    const src = fs.readFileSync(path.join(ROOT, 'bloom.js'), 'utf8');
    for (const m of MUTANTS) mutate(src, m);
    console.log(`anchors: all ${MUTANTS.length} mutants match exactly once`);
    for (const m of MUTANTS) {
      const r = await runClauses(port, mutate(src, m));
      const red = r.filter((x) => !x.ok).map((x) => x.id);
      const missed = m.breaks.filter((id) => !red.includes(id));
      const unclaimed = red.filter((id) => !m.breaks.includes(id));
      const ok = !missed.length && !unclaimed.length;
      if (!ok) failed = true;
      console.log(`${ok ? 'ok  ' : 'BAD '} ${m.id}: red ${red.join(',') || 'none'}${missed.length ? ` — MISSED ${missed.join(',')}` : ''}${unclaimed.length ? ` — UNCLAIMED ${unclaimed.join(',')}` : ''}`);
      for (const x of r.filter((y) => missed.includes(y.id) || unclaimed.includes(y.id))) console.log(`       ${x.id}: ${x.detail}`);
    }
    console.log(failed ? '\nNEGATIVE CONTROL: FAILED' : `\nNEGATIVE CONTROL: PASS — ${MUTANTS.length} mutants each reddened exactly the clauses they name`);
  }
} finally { server.close(); }
process.exit(failed ? 1 : 0);
