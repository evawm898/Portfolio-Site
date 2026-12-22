/* draper-worker.js — runs a calibration off the main thread, and sends the cloth being tested back to be drawn. */
import { calibrate, summary } from './draper-calibrate.js';

let shown = null, last = 0;
onmessage = ({ data: { card, h } }) => {
  const watch = (sim, info) => {
    const now = performance.now(); if (now - last < 50) return; last = now;
    if (shown !== sim.c) { shown = sim.c; postMessage({ type: 'specimen', spots: sim.c.spots, point: sim.c.point, faces: sim.c.faces }); }
    const x = Float32Array.from(sim.x); postMessage({ type: 'frame', x, info }, [x.buffer]);
  };
  try { postMessage({ type: 'done', result: summary(calibrate(card, { h, watch, onStep: (step) => postMessage({ type: 'step', step }) })) }); }
  catch (e) { postMessage({ type: 'failed', message: e.message }); }
};
