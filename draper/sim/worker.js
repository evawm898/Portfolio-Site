/* draper/sim/worker.js — work done off the main thread:
     { type: 'calibrate', card, h, start, from, show }   runs a calibration, from a material and a place on the dial if given;
                                                      with `show`, sends the cloth being tested back to be drawn
     { type: 'surface', turn, faces, point, S }      takes a cloth to watch; `turn` tells its answers from the last one's
     { type: 'count', turn, x }                      how often does it pass through itself at x, and where? */
import { calibrate, summary } from './calibrate.js';
import { surfaceOf, crossings, meetingPoint } from './crossings.js';

let shown = null, last = 0, surface = null;
function tune({ card, h, start, from, show }) {
  const watch = !show ? null : (sim, info) => {
    const now = performance.now(); if (now - last < 50) return; last = now;
    if (shown !== sim.c) { shown = sim.c; postMessage({ type: 'specimen', spots: sim.c.spots, point: sim.c.point, faces: sim.c.faces }); }
    const x = Float32Array.from(sim.x); postMessage({ type: 'frame', x, info }, [x.buffer]);
  };
  try { postMessage({ type: 'done', result: summary(calibrate(card, { h, start, from, watch, onStep: (step) => postMessage({ type: 'step', step }) })) }); }
  catch (e) { postMessage({ type: 'failed', message: e.message }); }
}
onmessage = ({ data }) => {
  if (data.type === 'calibrate') tune(data); else if (data.type === 'surface') surface = surfaceOf(data);
  else { const where = [], count = crossings(surface, data.x, where), at = Float32Array.from(where.slice(0, 2000).flatMap(([edge, face]) => meetingPoint(data.x, edge, face))); postMessage({ type: 'count', turn: data.turn, count, at }, [at.buffer]); }
};
