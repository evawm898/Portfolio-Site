#!/usr/bin/env node
/* calibrate.mjs — tunes a material to a fabric card from the command line and prints what is left over.

     node tools/draper/calibrate.mjs                       every example card, at every mesh the page offers
     node tools/draper/calibrate.mjs --h 0.015             … at one mesh edge, metres
     node tools/draper/calibrate.mjs --card my-cloth.json  one card of your own; it stays on this machine
     node tools/draper/calibrate.mjs --reach               also the lowest and highest drape each cloth can be given
     node tools/draper/calibrate.mjs --write               also store the example cards' results in draper/sim/calibrated.js

   Needs nothing but Node. A thread for every core. */
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { calibrate, summary, reachOf } from '../../draper/sim/calibrate.js';
import { CARDS } from '../../draper/sim/card.js';
import { MESHES } from '../../draper/sim/scenes.js';

const STORE = new URL('../../draper/sim/calibrated.js', import.meta.url);
export function table(r) {
  const out = [`${r.name}, mesh edge ${+(r.h * 1000).toFixed(2)} mm: ${r.converged ? 'converged' : 'NOT CONVERGED'} after ${r.trials} trials${r.outOfReach && !r.converged ? `; ${r.outOfReach.toFixed(1)} points is as near as this model gets to the drape coefficient at these bending lengths` : ''}`];
  for (const q of r.residuals) out.push(`  ${q.name.padEnd(21)} card ${String(q.wants).padStart(5)} ${q.unit.padEnd(2)}  simulated ${q.reads.toFixed(2).padStart(6)} ${q.unit.padEnd(2)}  off ${q.off.toFixed(2).padStart(6)} ${q.offUnit.padEnd(6)} bar ${q.within} ${q.ok ? '' : 'MISSED'}`);
  out.push(`  fresh placements ${r.drape.placements.map((d) => d.toFixed(1)).join(', ')}; ${r.drape.nodes} nodes; dial ${r.dial.toFixed(2)}${r.reach ? `; this cloth can be given ${r.reach[0].toFixed(0)} to ${r.reach[1].toFixed(0)} %` : ''}`); return out.join('\n');
}
/* the stored results as a file, a line each. ENGINE is made from the numbers themselves: when the engine comes to other
   ones, results kept on a device from before no longer count. */
export function storeText(list) {
  let hash = 0x811c9dc5; for (const ch of JSON.stringify(list.map((r) => [r.key, r.h, r.material]))) hash = Math.imul(hash ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return `/* draper/sim/calibrated.js — the example cards, tuned at every mesh the page offers. Made by\n   \`node tools/draper/calibrate.mjs --write\`; do not edit. The gate (tools/draper/verify-sim.mjs) runs the tuner again and checks\n   that it still lands here. */\nexport const ENGINE = '${hash.toString(16).padStart(8, '0')}';\nexport const CALIBRATED = [\n${list.map((r) => ` ${JSON.stringify(r)},\n`).join('')}];\n`;
}

if (!isMainThread && workerData?.draper) parentPort.on('message', ({ card, h, reach }) => { const r = summary(calibrate(card, { h })); if (reach) r.reach = reachOf(card, r.material, { h }); parentPort.postMessage(r); });
else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; }, own = arg('--card'), cards = own ? [JSON.parse(readFileSync(own, 'utf8'))] : CARDS, meshes = arg('--h') ? [+arg('--h')] : MESHES, reach = process.argv.includes('--reach'), t0 = Date.now();
  const jobs = meshes.flatMap((h) => cards.map((card) => ({ card, h, reach }))), results = new Array(jobs.length), order = jobs.map((_, i) => i).sort((a, b) => jobs[a].h - jobs[b].h); let next = 0;
  await Promise.all(Array.from({ length: Math.min(jobs.length, availableParallelism()) }, () => new Promise((yes, no) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { draper: true } }); let at = -1; const give = () => { if (next >= order.length) { w.terminate(); return yes(); } at = order[next++]; w.postMessage(jobs[at]); };
    w.on('message', (r) => { results[at] = r; give(); }); w.on('error', no); give();
  })));
  for (const r of results) console.log(table(r) + '\n');
  console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s`);
  if (process.argv.includes('--write') && !own) {
    const { CALIBRATED } = await import(STORE).catch(() => ({ CALIBRATED: [] })), fresh = new Map(results.map(({ reach: _, ...r }) => [`${r.key} ${r.h}`, r]));
    const list = MESHES.flatMap((h) => CARDS.map((card) => fresh.get(`${results.find((r) => r.name === card.name)?.key} ${h}`) ?? CALIBRATED.find((r) => r.name === card.name && r.h === h && r.key))).filter(Boolean);
    writeFileSync(STORE, storeText(list)); console.log(`wrote draper/sim/calibrated.js: ${list.length} of ${MESHES.length * CARDS.length} results`);
  }
  process.exitCode = results.every((r) => r.converged) ? 0 : 1;
}
