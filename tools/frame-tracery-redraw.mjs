#!/usr/bin/env node
/* frame-tracery-redraw.mjs — six of Billings' hundred designs redrawn in CLOSED
   FORM from the operations written in docs/frame-tracery-grammar.md §3.

     node tools/frame-tracery-redraw.mjs             writes docs/img/tracery/billings-<n>.svg
     node tools/frame-tracery-redraw.mjs --check     fails if a committed SVG is stale

   This file is the REFERENCE the generator is measured against, so it shares
   no code with it: frame-tracery.js runs each design as a list of compass
   steps and finds a tangent circle by Newton's method from a seed; here every
   centre is written down or solved by elimination (the difference of two
   circle equations is linear, which leaves one quadratic). It uses plain Math:
   nothing here reaches a printed file.

   Units: the outer circle's radius is 1, y up. An SVG is drawn at 180 mm
   across (the frame's default printed height), centrelines only — the
   diagram gives centrelines and Billings lays the mouldings on them. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const R_MM = 90;
const S3 = Math.sqrt(3), D = Math.PI / 180;
export const r = 2 * S3 - 3, q = 1 - r;             // three equal circles in contact in the unit circle
const P = (deg, d = 1) => [d * Math.cos(deg * D), d * Math.sin(deg * D)];
const A = [P(90, q), P(210, q), P(330, q)], B = [P(30, q), P(150, q), P(270, q)];
const ang = (c, p) => Math.atan2(p[1] - c[1], p[0] - c[0]) / D;
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const circ = (c, rad) => ({ c, r: rad, a0: 0, a1: 360 });
const seg = (p, z) => ({ p, q: z });
/* the arc of circle (c, rad) from the point p0 anticlockwise to the point p1 */
const arc = (c, rad, p0, p1) => { const a0 = ang(c, p0); let a1 = ang(c, p1); while (a1 <= a0 + 1e-9) a1 += 360; return { c, r: rad, a0, a1 }; };
/* where circle (c, rad) touches: a circle centred e, or its foot on a line through m along u */
const touch = (c, rad, e, internal = false) => { const l = dist(c, e), s = internal ? -1 : 1; return [c[0] + s * rad * (e[0] - c[0]) / l, c[1] + s * rad * (e[1] - c[1]) / l]; };
const foot = (c, m, u) => { const t = (c[0] - m[0]) * u[0] + (c[1] - m[1]) * u[1]; return [m[0] + t * u[0], m[1] + t * u[1]]; };
const mirror = (g) => (g.c ? { c: [-g.c[0], g.c[1]], r: g.r, a0: 180 - g.a1, a1: 180 - g.a0 } : { p: [-g.p[0], g.p[1]], q: [-g.q[0], g.q[1]] });
const rot = (g, deg) => {
  const f = ([x, y]) => [x * Math.cos(deg * D) - y * Math.sin(deg * D), x * Math.sin(deg * D) + y * Math.cos(deg * D)];
  return g.c ? { c: f(g.c), r: g.r, a0: g.a0 + deg, a1: g.a1 + deg } : { p: f(g.p), q: f(g.q) };
};
const thrice = (gs) => gs.flatMap((g) => [0, 120, 240].map((d) => rot(g, d)));

/* The circle touching three others: |c − e| = R + s·ρ (s = +1 outside, −1
   inside). Subtracting the first equation from the other two leaves x and y
   linear in ρ; the first is then a quadratic. A LINE is given as a circle
   (n, d, s): n·c = d + s·ρ. Of the two roots the one nearest `near`. */
function tangent(o1, o2, o3, near) {
  const lin = (o) => (o.n ? [o.n[0], o.n[1], -o.s, o.d]
    : [2 * (o1.e[0] - o.e[0]), 2 * (o1.e[1] - o.e[1]), 2 * (o1.s * o1.R - o.s * o.R), o.R * o.R - o1.R * o1.R - o.e[0] ** 2 - o.e[1] ** 2 + o1.e[0] ** 2 + o1.e[1] ** 2]);
  const [a, b, k, d] = lin(o2), [a2, b2, k2, d2] = lin(o3), det = a * b2 - a2 * b;
  // x = x0 + x1 ρ, y = y0 + y1 ρ
  const x0 = (d * b2 - d2 * b) / det, x1 = (-k * b2 + k2 * b) / det, y0 = (a * d2 - a2 * d) / det, y1 = (-a * k2 + a2 * k) / det;
  const u = x0 - o1.e[0], v = y0 - o1.e[1];
  const qa = x1 * x1 + y1 * y1 - 1, qb = 2 * (u * x1 + v * y1 - o1.s * o1.R), qc = u * u + v * v - o1.R * o1.R;
  const disc = Math.sqrt(qb * qb - 4 * qa * qc);
  const roots = [(-qb + disc) / (2 * qa), (-qb - disc) / (2 * qa)].map((t) => ({ c: [x0 + x1 * t, y0 + y1 * t], r: t })).filter((g) => g.r > 0);
  return roots.sort((g, h) => dist(g.c, near) - dist(h.c, near))[0];
}

export const DESIGNS = {
  /* I — three circles in contact, each divided by six circles in contact */
  1: () => {
    const out = [circ([0, 0], 1)], one = [circ(A[0], r)];
    for (let k = 0; k < 6; k++) {
      const u = P(60 * k), s = P(30 + 60 * k), c = [A[0][0] + 2 * r / 3 * u[0], A[0][1] + 2 * r / 3 * u[1]];
      one.push(seg(A[0], [A[0][0] + r / S3 * s[0], A[0][1] + r / S3 * s[1]]));        // the common tangent, to the contact
      one.push({ c, r: r / 3, a0: 60 * k - 120, a1: 60 * k + 120 });
    }
    // the pair in the outer spandrel: on the axis at x, each of radius s = (1 − x²)/2
    const x = (q + Math.sqrt(q * q + 4 * (1 + 2 * r) * (2 * r - q * q / 4))) / (2 * (1 + 2 * r)), s = (1 - x * x) / 2;
    const u = P(30), n = P(120);
    for (const sg of [1, -1]) {
      const c = [x * u[0] + sg * s * n[0], x * u[1] + sg * s * n[1]], ax = [x * u[0], x * u[1]], near = sg > 0 ? A[0] : A[2];
      one.push(sg > 0 ? arc(c, s, ax, touch(c, s, near)) : arc(c, s, touch(c, s, near), ax));
    }
    one.push(seg(P(30, q / 2), P(30, x)));   // from the contact of two primaries (q/2 along the axis)
    return [...out, ...thrice(one)];
  },
  /* XI — three large circles, each through the centres of the other two */
  11: () => {
    const d = (S3 - 1) / 2, C = [P(30, d), P(150, d)], R = 1 - d;
    const one = [circ(P(30, d), R), circ(A[0], r)];
    const g3 = tangent({ e: A[0], R: r, s: -1 }, { e: C[0], R, s: -1 }, { e: C[1], R, s: 1 }, [0.28, 0.68]);
    const a3 = arc(g3.c, g3.r, touch(g3.c, g3.r, A[0], true), touch(g3.c, g3.r, C[1]));
    // the 30° line: n·c = ρ with n its unit normal on A1's side
    const g4 = tangent({ e: A[0], R: r, s: 1 }, { e: C[0], R, s: -1 }, { n: P(120), d: 0, s: 1 }, [0.61, 0.55]);
    const f4 = foot(g4.c, [0, 0], P(30));
    const a4 = arc(g4.c, g4.r, f4, touch(g4.c, g4.r, A[0]));
    one.push(a3, mirror(a3), a4, mirror(a4), seg(C[0], f4));
    return [circ([0, 0], 1), ...thrice(one)];
  },
  /* XXI — the ogee: a rim-centred arc touching two circles, turned one way only */
  21: () => {
    const rho = Math.sqrt(1 + q * q - q) - r, c = [0, 1];     // |(0,1) − B(30°)|² = 1 + q² − q
    const s0 = touch(c, rho, B[1]);
    // where the arc meets the rim: |p| = 1 and |p − (0,1)| = ρ
    const y = 1 - rho * rho / 2, e = [Math.sqrt(1 - y * y), y];
    // each primary opens between its contact with the next one and its contact
    // with the ogee; the spoke there runs on to the next primary, which it
    // touches (3q/2 along it), so no loop is closed twice
    const one = [arc(c, rho, s0, e), arc(B[0], r, touch(B[0], r, B[1]), touch(B[0], r, c))];
    for (const [a, l] of [[30, r], [150, 1.5 * q], [270, r]]) one.push(seg(B[0], [B[0][0] + l * Math.cos(a * D), B[0][1] + l * Math.sin(a * D)]));
    return [circ([0, 0], 1), ...thrice(one)];
  },
  /* LIV — three circles in contact round the centre, and what each primary has left */
  54: () => {
    const d1 = q / (1 + S3 / 2), r1 = d1 * S3 / 2, c1 = [0, d1];
    const one = [arc(c1, r1, P(30, d1 / 2), P(150, d1 / 2)), seg([0, 0], P(30, d1 / 2))];
    const c2 = [0, 1 - r / 2]; one.push(circ(c2, r / 2));
    // circle 3 touches three circles whose centres all lie on the axis, so the
    // two differences leave y and ρ alone, and x follows from circle 2
    const e1 = [2 * (q - d1), 2 * (-r - r1), r1 * r1 - r * r - d1 * d1 + q * q], e2 = [2 * (q - c2[1]), 2 * (-r - r / 2), r * r / 4 - r * r - c2[1] ** 2 + q * q];
    const dt = e1[0] * e2[1] - e2[0] * e1[1], y3 = (e1[2] * e2[1] - e2[2] * e1[1]) / dt, r3 = (e1[0] * e2[2] - e2[0] * e1[2]) / dt;
    const g3 = { c: [Math.sqrt((r / 2 + r3) ** 2 - (y3 - c2[1]) ** 2), y3], r: r3 };
    const a3 = arc(g3.c, g3.r, touch(g3.c, g3.r, c2), touch(g3.c, g3.r, A[0], true));
    one.push(a3, mirror(a3));
    // circle 4 on the 30° axis at t: 1 − t = |c − A1| − r, and |c − A1|² = t² + q² − q t
    const t = ((1 + r) ** 2 - q * q) / (2 * (1 + r) - q), c4 = P(30, t), r4 = 1 - t;
    one.push(arc(c4, r4, P(30), touch(c4, r4, A[2])));       // open on one side only: the design turns one way
    // the primary survives over the top, between its contacts with the two circles 4
    const l4 = [-c4[0], c4[1]];
    one.push(arc(A[0], r, touch(A[0], r, c4), touch(A[0], r, l4)));
    return [circ([0, 0], 1), ...thrice(one)];
  },
  /* LV — both sets of three primaries and the same circle at the centre */
  55: () => {
    const one = [circ([0, 0], r)];
    const h = q / 2, w = Math.acos(h / r) / D;              // where a primary leaves the central circle (equal radii: half the distance)
    for (const [k, a] of [[A[0], 90], [B[0], 30]]) one.push({ c: k, r, a0: a - 180 + w, a1: a + 180 - w }, seg(P(a, r), P(a)));
    one.push(seg([0, 0], P(90, r)));
    return [circ([0, 0], 1), one[0], ...thrice(one.slice(1))];
  },
  /* LXXXIII — bars from each primary's centre to the rim, four circles in contact in each primary */
  83: () => {
    const rho = r / (1 + Math.SQRT2), one = [seg(A[0], P(30)), seg(P(150), A[0]), circ(A[0], r)];
    const up = [rho, q + rho], lo = [rho, q - rho];
    const u = arc(up, rho, touch(up, rho, A[0], true), [rho, q]), l = arc(lo, rho, [rho, q], touch(lo, rho, A[0], true));
    one.push(u, mirror(u), l, mirror(l));
    // the bar from A1's centre to the rim point at 30°, as n·p = d
    const m = Math.hypot(S3 / 2, 0.5 - q), n = [(q - 0.5) / m, S3 / 2 / m], d = n[1] * q;
    const onBar = (c) => { const h = n[0] * c[0] + n[1] * c[1] - d; return [c[0] - h * n[0], c[1] - h * n[1]]; };
    // on the 30° axis: ρ = d − k t (the bar) and |c − A1| = r + ρ
    const k = n[0] * S3 / 2 + n[1] / 2, K = r + d, qa = 1 - k * k, qb = 2 * K * k - q, qc = q * q - K * K, t = (-qb + Math.sqrt(qb * qb - 4 * qa * qc)) / (2 * qa);
    const c3 = P(30, t), r3 = d - k * t;
    // its image in the 30° axis
    const refl = (p) => { const u2 = P(30), h = 2 * (p[0] * u2[0] + p[1] * u2[1]); return [h * u2[0] - p[0], h * u2[1] - p[1]]; };
    one.push(arc(c3, r3, onBar(c3), touch(c3, r3, A[0])), arc(c3, r3, refl(touch(c3, r3, A[0])), refl(onBar(c3))));
    // centred on the rim, touching the bar and A1: a quartic, so halved down on the angle instead
    const gap = (f) => { const c = P(f); return dist(c, A[0]) - r - (n[0] * c[0] + n[1] * c[1] - d); };
    let f0 = 35, f1 = 60; for (let i = 0; i < 80; i++) { const f = (f0 + f1) / 2; if (gap(f) > 0) f0 = f; else f1 = f; }
    const c2 = P(f0), r2 = dist(c2, A[0]) - r, e = arc(c2, r2, touch(c2, r2, A[0]), onBar(c2));
    one.push(e, mirror(e));
    return [circ([0, 0], 1), ...thrice(one)];
  },
};
export const ROMAN = { 1: 'I', 11: 'XI', 21: 'XXI', 54: 'LIV', 55: 'LV', 83: 'LXXXIII' };

export function svgOf(n, strokes = DESIGNS[n]()) {
  const f = (v) => +v.toFixed(5), X = (x) => f(R_MM * (1 + x) + 5), Y = (y) => f(R_MM * (1 - y) + 5);
  const d = strokes.map((g) => {
    if (g.p) return `M${X(g.p[0])} ${Y(g.p[1])}L${X(g.q[0])} ${Y(g.q[1])}`;
    const at = (a) => [X(g.c[0] + g.r * Math.cos(a * D)), Y(g.c[1] + g.r * Math.sin(a * D))], R = f(g.r * R_MM);
    // in quarters or less: a rounded half circle's centre is not to be found again
    const n = Math.max(1, Math.ceil(Math.abs(g.a1 - g.a0) / 90 - 1e-9));
    let s = `M${at(g.a0).join(' ')}`; for (let i = 1; i <= n; i++) s += `A${R} ${R} 0 0 0 ${at(g.a0 + (g.a1 - g.a0) * i / n).join(' ')}`;
    return s;
  }).join('');
  const W = 2 * R_MM + 10;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${W}" width="${W}mm" height="${W}mm"><title>After Billings, The Power of Form (1851), design ${ROMAN[n]}: centrelines from the compass operations</title><rect width="${W}" height="${W}" fill="#EDEDE8"/><path fill="none" stroke="#0A0A0C" stroke-width="0.8" stroke-linecap="round" d="${d}"/></svg>\n`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const check = process.argv.includes('--check'), json = process.argv.includes('--json');
  if (json) { console.log(JSON.stringify(Object.fromEntries(Object.keys(DESIGNS).map((n) => [n, DESIGNS[n]()])))); process.exit(0); }
  let bad = 0;
  for (const n of Object.keys(DESIGNS)) {
    const file = path.join(ROOT, `docs/img/tracery/billings-${String(n).padStart(3, '0')}.svg`), s = svgOf(n);
    if (check) { const ok = fs.existsSync(file) && fs.readFileSync(file, 'utf8') === s; if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${path.relative(ROOT, file)}`); } else { fs.writeFileSync(file, s); console.log(`wrote ${path.relative(ROOT, file)} — ${DESIGNS[n]().length} strokes`); }
  }
  if (bad) { console.error(`${bad} redrawn SVGs are stale: run node tools/frame-tracery-redraw.mjs`); process.exitCode = 1; }
}
