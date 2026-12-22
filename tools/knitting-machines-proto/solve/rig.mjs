// the machine's measurements: the page's own (knitting-machines-yarn.js), under the short names the solver uses
export { P, R, GAP, S45, VERGE, HC, RACK0, NEEDLE as N, toF, toB, HEIGHT as E, CAM, EYE, slope, lift, drop, place, leafOpen, DO } from '../../../knitting-machines-yarn.js';
import { GAP, S45 } from '../../../knitting-machines-yarn.js';
export const fromF = (y, z) => [(y - z) * S45, (y + z) * S45];             // -> u, n
export const fromB = (y, z) => fromF(y, -GAP - z);
