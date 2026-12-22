#!/usr/bin/env node
/* calibrate.mjs — tunes a material to a fabric card from the command line and prints what is left over.

     node tools/draper/calibrate.mjs                       both example cards at the demo's mesh
     node tools/draper/calibrate.mjs --h 0.0075            … at another mesh edge, metres
     node tools/draper/calibrate.mjs --card my-cloth.json  one card of your own
     node tools/draper/calibrate.mjs --write               also store the example cards' result in draper/sim/calibrated.js

   Needs nothing but Node. Each card runs on its own thread. */
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { calibrate, summary } from '../../draper/sim/calibrate.js';
import { CARDS } from '../../draper/sim/card.js';
import { DEMO } from '../../draper/sim/scenes.js';

export function table(r) {
  const out = [`${r.name}, mesh edge ${+(r.h * 1000).toFixed(2)} mm: ${r.converged ? 'converged' : 'NOT CONVERGED'} after ${r.trials} trials${r.outOfReach && !r.converged ? `; ${r.outOfReach.toFixed(1)} points is as near as this model gets to the drape coefficient at these bending lengths` : ''}`];
  for (const q of r.residuals) out.push(`  ${q.name.padEnd(21)} card ${String(q.wants).padStart(5)} ${q.unit.padEnd(2)}  simulated ${q.reads.toFixed(2).padStart(6)} ${q.unit.padEnd(2)}  off ${q.off.toFixed(2).padStart(6)} ${q.offUnit.padEnd(6)} bar ${q.within} ${q.ok ? '' : 'MISSED'}`);
  out.push(`  five fresh placements ${r.drape.placements.join(', ')}; spread ${r.drape.spread}; ${r.drape.nodes} nodes`); return out.join('\n');
}

if (!isMainThread && workerData?.draper) parentPort.postMessage(summary(calibrate(workerData.card, { h: workerData.h })));
else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; }, h = +(arg('--h') ?? DEMO.h), cards = arg('--card') ? [JSON.parse(readFileSync(arg('--card'), 'utf8'))] : CARDS, t0 = Date.now();
  const results = await Promise.all(cards.map((card) => new Promise((yes, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { draper: true, card, h } }); w.once('message', yes); w.once('error', no); })));
  for (const r of results) console.log(table(r) + '\n');
  console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s`);
  if (process.argv.includes('--write') && cards === CARDS) {
    const text = `/* draper/sim/calibrated.js — the two example cards, tuned. Made by \`node tools/draper/calibrate.mjs --write\`; do not edit.\n   The gate (tools/draper/verify-sim.mjs) runs the tuner again and checks that it still lands here. */\nexport const CALIBRATED = ${JSON.stringify(results, null, 1)};\n`;
    writeFileSync(new URL('../../draper/sim/calibrated.js', import.meta.url), text); console.log('wrote draper/sim/calibrated.js');
  }
  process.exitCode = results.every((r) => r.converged) ? 0 : 1;
}
