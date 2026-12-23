// the machine's measurements: the page's own (knitting-machines-yarn.js), under the short names the solver uses
export { P, R, GAP, S45, VERGE, HC, RACK0, NEEDLE as N, BEDS, onBed, offBed, heightAt, HEIGHT as E, CAM, EYE, slope, lift, drop, place, leafOpen, DO } from '../../../knitting-machines-yarn.js';
import { S45 } from '../../../knitting-machines-yarn.js';
export const toF = (x, u, n) => [x, (u + n) * S45, (n - u) * S45], fromF = (y, z) => [(y - z) * S45, (y + z) * S45];             // -> u, n
