/* draper/sim/fit.js — the material for a card at a mesh, without anybody asking for a calibration.

   Three places to have it from: tuned with the page (calibrated.js, the example cards), kept on this device from an earlier
   time (library.js), or tuned now, in a worker. Tuning now starts from the same card at another mesh if there is one, which
   takes a trial or two instead of eight; until it is done the cloth is simulated with that, or with the textbook's guess. */
import { cardKey, firstGuess } from './card.js';
import { CALIBRATED } from './calibrated.js';

export class Fitter {
  constructor(library) { this.library = library; this.jobs = new Map(); }

  /* the finished result, or null. One tuned on this device comes before the one that came with the page */
  known(card, h) { const key = cardKey(card); return this.library.find(key, h) ?? CALIBRATED.find((r) => r.key === key && r.h === h) ?? null; }
  /* the same card at the nearest other mesh, or null */
  near(card, h) { const key = cardKey(card), all = [...this.library.tuned.values(), ...CALIBRATED].filter((r) => r.key === key); return all.sort((a, b) => Math.abs(a.h - h) - Math.abs(b.h - h))[0] ?? null; }
  /* what to simulate with now */
  material(card, h) { return (this.known(card, h) ?? this.near(card, h))?.material ?? firstGuess(card); }

  /* Tunes, keeps the result and resolves with it. Asked twice for the same, it is one job. onStep hears of every trial. */
  ask(card, h, onStep = () => {}) {
    const at = `${h} ${cardKey(card)}`, going = this.jobs.get(at); if (going) { going.onStep = onStep; return going.done; }
    const near = this.near(card, h), worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }), job = { worker, onStep }; this.jobs.set(at, job);
    job.done = new Promise((yes, no) => {
      const end = (f, v) => { worker.terminate(); if (this.jobs.get(at) === job) this.jobs.delete(at); f(v); }; job.stop = () => end(no, new Error('stopped'));
      worker.onmessage = ({ data }) => { if (data.type === 'step') job.onStep(data.step); else if (data.type === 'done') this.library.keep(data.result).then(() => end(yes, data.result)); else if (data.type === 'failed') end(no, new Error(data.message)); };
      worker.onerror = (e) => end(no, new Error(e.message || 'the calibration could not start'));
      worker.postMessage({ type: 'calibrate', card, h, start: near?.material, from: near?.dial, show: false });
    });
    return job.done;
  }
  /* stops every tuning but these: [[card, h], …] */
  only(list) { const want = new Set(list.map(([card, h]) => `${h} ${cardKey(card)}`)); for (const [at, job] of [...this.jobs]) if (!want.has(at)) job.stop(); }
}
