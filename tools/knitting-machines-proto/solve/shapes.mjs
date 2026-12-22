// signed distances to the steel, in the needle's own frame (x across, a along to the hook, b out of the trick)
import { N, VERGE, S45, GAP } from './rig.mjs';
const poly = [[-60, -N.H], [-10, -N.H], [-4.2, -0.52], [0, -0.52], [0, 0], [N.SHO.a, 0], [N.SHO.a, N.SHO.h], [-60, N.SHO.h]];
function sdPoly(px, py, poly) {
  let d = 1e9, s = 1;
  for (let i = 0, n = poly.length, j = n - 1; i < n; j = i, i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[j], ex = bx - ax, ey = by - ay, wx = px - ax, wy = py - ay;
    const t = Math.min(1, Math.max(0, (wx * ex + wy * ey) / (ex * ex + ey * ey))), dx = wx - ex * t, dy = wy - ey * t; d = Math.min(d, dx * dx + dy * dy);
    const c1 = py >= ay, c2 = py < by, c3 = ex * wy > ey * wx; if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * Math.sqrt(d);
}
const ext = (d2, dx) => Math.hypot(Math.max(d2, 0), Math.max(dx, 0)) + Math.min(Math.max(d2, dx), 0);
export function sdStem(x, a, b) { return ext(sdPoly(a, b, poly), Math.abs(x) - N.T / 2); }
// the leaf, and the room between it and the stem, which no yarn may enter. x: towards the leaf's side
const LQ = N.LEAF, LB = (LQ.b[0] + LQ.b[1]) / 2, LH = (LQ.b[1] - LQ.b[0]) / 2;
export function sdLeaf(x, a, b, open) { const w = LQ.x.map(v => 0.5 + (v - 0.5) * open), P = [[LQ.a[0], 0], [LQ.a[3], 0], [LQ.a[3], w[3] + 0.06], [LQ.a[2], w[2]], [LQ.a[1], w[1]], [LQ.a[0], w[0] + 0.06]]; return ext(sdPoly(a, x, P), Math.abs(b - LB) - LH); }
const RM = (N.RI + N.RO) / 2, RW = (N.RO - N.RI) / 2, tipA = Math.cos(N.TIP) * RM, tipB = N.HB + Math.sin(N.TIP) * RM;
export function sdHook(x, a, b) {
  const y = b - N.HB; let th = Math.atan2(y, a); if (th < -Math.PI / 2) th += 2 * Math.PI;
  let d2; if (th <= N.TIP) d2 = Math.abs(Math.hypot(a, y) - RM) - RW;
  else d2 = Math.min(Math.hypot(a - tipA, b - tipB), Math.hypot(a, b - (N.HB - RM))) - RW;
  return ext(d2, Math.abs(x) - N.TH / 2);
}
export function sdLatch(x, a, b, th) {
  const c = Math.cos(th), s = Math.sin(th), da = a - N.PIV.a, db = b - N.PIV.b, l = da * c + db * s, h = -da * s + db * c;
  const t = Math.min(N.L - 0.2, Math.max(0, l)), blade = Math.hypot(Math.max(Math.abs(x) - 0.21, 0), Math.hypot(l - t, Math.max(Math.abs(h) - 0.1, 0))) - 0.05;
  const ux = x / 0.5, ul = (l - (N.L - 0.05)) / 0.675, uh = h / 0.25, k0 = Math.hypot(ux, ul, uh), k1 = Math.hypot(ux / 0.5, ul / 0.675, uh / 0.25), spoon = k0 < 1e-6 ? -0.25 : k0 * (k0 - 1) / k1;
  return Math.min(blade, spoon);
}
export function sdRivet(x, a, b) { return ext(Math.hypot(a - N.PIV.a, b - N.PIV.b) - 0.27, Math.abs(x) - 0.58); }
// leaf: how far open (0 or none: shut); side: 1 for a front needle, -1 for a back one
export function sdNeedle(x, a, b, th, leaf = 0, side = 1) {
  if (a > 4 || Math.abs(x) > 4 || b > 9 || b < -6) return 2.5;
  let d = sdStem(x, a, b); if (a > -5) d = Math.min(d, sdHook(x, a, b)); if (a > -16) { d = Math.min(d, sdRivet(x, a, b)); if (th != null) d = Math.min(d, sdLatch(x, a, b, th)); }
  if (leaf > 0.01 && a < -14 && a > -25) d = Math.min(d, sdLeaf(x * side, a, b, leaf));
  return d;
}
// the front bed: everything under the trick tops (n <= 0) behind the gap face (z >= 0), its edge rounded
export function sdBedF(y, z) {
  const c1 = -VERGE, c2 = VERGE, d1 = (y + z) * S45 - c1, d2 = c2 - z; let d;
  if (d1 <= 0 && d2 <= 0) d = Math.max(d1, d2);
  else {
    const z1 = z - d1 * S45; if (d1 > 0 && z1 >= c2) d = d1;
    else { const n2 = (y + c2) * S45; if (d2 > 0 && n2 <= c1) d = d2; else { const ay = c1 / S45 - c2; d = Math.hypot(y - ay, z - c2); } }
  }
  return d - VERGE;
}
// any other bed is the same shape, stood somewhere else
export const sdBed = (b, y, z) => { const Y = y - b.y, Z = z - b.z, u = Y * b.u[0] + Z * b.u[1], n = Y * b.n[0] + Z * b.n[1]; return sdBedF((u + n) * S45, (n - u) * S45); };
