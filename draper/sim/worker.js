/* draper/sim/worker.js — work done off the main thread:
     { type: 'calibrate', card, h, start, from, show }   runs a calibration, from a material and a place on the dial if given;
                                                      with `show`, sends the cloth being tested back to be drawn
     { type: 'surface', turn, faces, point, S }      takes a cloth to watch; `turn` tells its answers from the last one's
     { type: 'count', turn, x }                      how often does it pass through itself at x, and where?
     { type: 'drape', turn, scene, trial, slowest, longest, mode }   drapes a garment (scenes.js, Draping) until it rests or `longest`
                                                      seconds of cloth time have gone. The first `trial` frames are timed: if one
                                                      takes `slowest` ms or less every frame is sent back as it is made ('frame'),
                                                      and if not, a line of progress four times a second and the cloth at the end
                                                      ('rest'). `mode`, 'live' or 'still', settles it without asking the clock.
     { type: 'stop' }                                 ends the draping */
import { calibrate, summary } from './calibrate.js';
import { surfaceOf, crossings, meetingPoint } from './crossings.js';
import { Draping } from './scenes.js';
import { Pace, PACE } from './pace.js';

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
/* A turn at a time, with a message's worth of pause between frames so that 'stop' or the next garment gets in. */
let going = 0; const gap = new MessageChannel(), pause = () => new Promise((yes) => { gap.port1.onmessage = yes; gap.port2.postMessage(0); });
async function drape({ turn, scene, trial = 10, slowest = 50, longest = 12, mode = null }) {
  going = turn; let d; try { d = new Draping(scene, { iterations: PACE.least }); } catch (e) { return postMessage({ type: 'failed', turn, message: e.message }); }
  const c = d.cloth; postMessage({ type: 'cloth', turn, n: c.n, spots: c.spots, point: c.point, faces: c.faces, tk: c.tk, tA: c.tA, start: d.start, moved: d.moved, ties: c.S.length });
  const send = (type) => { const x = Float32Array.from(d.sim.x), strain = Float32Array.from(d.strain()); postMessage({ type, turn, x, strain, time: d.time, speed: d.speed, ms: d.ms, iterations: d.sim.iterations, crossings: d.now, most: d.most, rest: d.rest }, [x.buffer, strain.buffer]); };
  const pace = new Pace(), times = []; let live = null, told = 0;
  while (going === turn) {
    const took = d.step();
    if (live === null) { times.push(took); if (times.length === trial) { const ms = times.slice(2).reduce((a, b) => a + b, 0) / (trial - 2); live = mode ? mode === 'live' : ms <= slowest; if (!live) d.sim.iterations = PACE.start; postMessage({ type: 'paced', turn, ms, live, iterations: PACE.least, points: c.n, asked: mode }); } }
    else if (live) d.sim.iterations = Math.max(pace.after(took, d.speed), d.time > longest / 2 ? PACE.start : 0);      // in the second half of its time it is only creeping: twenty iterations let light cloth come to rest, at fewer pictures
    if (d.frames % 30 === 0) d.count();
    if (d.rest || d.time >= longest) { d.count(); send('rest'); break; }
    if (live !== false) send('frame'); else if (performance.now() - told > 250) { told = performance.now(); postMessage({ type: 'progress', turn, time: d.time, speed: d.speed, ms: d.ms, crossings: d.now, most: d.most }); }
    await pause();
  }
}
onmessage = ({ data }) => {
  if (data.type === 'calibrate') tune(data); else if (data.type === 'drape') drape(data); else if (data.type === 'stop') going = 0; else if (data.type === 'surface') surface = surfaceOf(data);
  else { const where = [], count = crossings(surface, data.x, where), at = Float32Array.from(where.slice(0, 2000).flatMap(([edge, face]) => meetingPoint(data.x, edge, face))); postMessage({ type: 'count', turn: data.turn, count, at }, [at.buffer]); }
};
