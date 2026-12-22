/* bench.mjs — times the JavaScript solver without a screen: how many mesh points against how many steps a second.

     node tools/draper/bench.mjs                      in Node (V8, Chrome's engine)
     cd tools/draper && jsc -m bench.mjs              in JavaScriptCore, Safari's engine, where that shell is installed

   This is the machine it runs on, not a phone. For a phone, open /draper-sim on it and press Run benchmark: that times both
   solvers and the drawing, and gives a report to copy. */
import { runBench, benchText, finest, NAMES } from '../../draper/sim/bench.js';
import { CpuCloth } from '../../draper/sim/cpu.js';
import { CALIBRATED } from '../../draper/sim/calibrated.js';

const say = typeof console !== 'undefined' && console.log ? (t) => console.log(t) : (t) => print(t);
const engine = typeof process !== 'undefined' ? `Node ${process.version}, V8 ${process.versions.v8}, ${process.arch}` : 'JavaScriptCore shell';
const { rows } = await runBench({ materials: CALIBRATED.map((c) => c.material), kinds: ['cpu', 'self'], make: async (kind, scene, opt) => new CpuCloth(scene.cloth, { ...opt, self: kind === 'self' }) });
say(benchText(rows, [`Draper benchmark without a screen, ${engine}`, ...['cpu', 'self'].map((k) => { const top = finest(rows, k); return top ? `${NAMES[k]}: over 20 steps a second up to ${top.points.toLocaleString('en')} points (${top.edge_mm.toFixed(0)} mm)` : `${NAMES[k]}: not over 20 steps a second at any size`; }), '']));
