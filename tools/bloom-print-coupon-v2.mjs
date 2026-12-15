#!/usr/bin/env node
/* =====================================================================
   tools/bloom-print-coupon-v2.mjs — the BLOOM PRINT COUPON, SECOND SET
   (plates BPC2A, BPC2B, BPC2C).

   A MEASUREMENT INSTRUMENT, not a gate. BPC1 (tools/bloom-print-coupon.mjs)
   measures the bloom's typed floors on re-modelled ladders. This set covers
   what docs/bloom-state-of-play-dec-2026.md §5 lists as NOT COVERED by BPC1:
   the petal rim (bead + taper), the infill's through-holes, fillet and wall,
   the root cantilever law, rod slenderness, BONE and RIBS relief with blind
   pores, and a petal foot entering a hub. It is wired to no gate, no CI job
   and no page, and it changes no generator file. Read
   docs/bloom-print-coupon.md first.

     node tools/bloom-print-coupon-v2.mjs [--out-dir <dir>] [--plate A,B,C] [--draft]
     node tools/bloom-print-coupon.mjs --v2 [...]        (BPC1, then this set)

   Default output: coupon/bloom-print-coupon-v2{A,B,C}.stl relative to the
   cwd. Do not commit the STLs; regenerate them. `--draft` builds the BONE
   specimens at COARSE detail (seconds instead of a minute) and writes files
   named ...-DRAFT.stl: for iterating on the tool, never for printing.

   BPC1 IS UNTOUCHED AND IS ITS OWN FILE. This set is separate plates in
   separate STLs so BPC1's bytes cannot move (its STL hashes identically
   before and after this tool existed; the doc records the hash). The few
   primitives this file shares with BPC1 (the box, the revolve, the 3x5 pixel
   font) are COPIED here rather than imported, because BPC1 is a top-level
   script and refactoring it into a library would put its bytes at risk.

   WHERE THE GEOMETRY COMES FROM. Wherever the bloom's own builder can make
   the specimen, it does: `buildBloomInto` is called on a stated control set
   in EXPORT mode and the specimen is the builder's own triangles (one petal
   by its `triRange`, a stamen from `centreTriRange`, a stem from
   `hubTriEnd..stemTriEnd`, or the whole bloom), moved rigidly onto the plate
   (an axis permutation and a translation — no scaling, no re-meshing). Each
   map line says `shipped builder` or `re-modelled`. Re-modelled rows are the
   plain ladders a real petal cannot isolate (round through-holes, the web
   between two holes, a hole corner's fillet, blind wells), and their rungs
   are the bloom's imported constants plus coupon-only rungs around them.

   THREE RIM SPECIMENS NEED A CONSTANT THE BLOOM DOES NOT EXPOSE AS A CONTROL
   (`RIM_BEAD_RADIUS_MM`, `RIM_FLOOR_MM`, `RIM_TAPER_MM`). For those rungs
   only, this tool reads bloom-geometry.js as TEXT, replaces the constant's
   own declaration (each anchor must match EXACTLY ONCE or the tool throws),
   writes the copy to the OS temp directory, imports it, and deletes it. The
   shipped file is never written. Those rungs are labelled `patched copy`.

   THE ROOT LAW HAS A CAPABILITY HOOK and it is used for the two "without
   the law" cantilevers: a state carrying `rootTaper: 'OFF'` is built
   untapered (`petalRootTaperFor`). No control reaches it.

   SELF-CHECK, on the emitted meshes, BEFORE writing (exit 1 on any failure):
     per specimen part, welded on float32 bit patterns (what the STL stores):
       every directed edge used exactly once and matched by exactly one
       reverse (so: zero boundary edges, consistent winding, manifold); no
       float32-degenerate triangle; every connected component's signed
       volume positive (no cavity is declared on these plates);
     whole plate, welded the same way: the same directed census, so no two
       parts share an edge;
     labels: every ladder has exactly one indexed, labelled specimen per
       declared step, and every specimen has triangles;
     claims: each shipped-builder specimen's label is checked against the
       builder's own record or the emitted geometry (the rim radius drawn,
       the root thickness, the rod diameter, the relief reach, the holes cut);
     layout: specimens at least 1.5 mm apart, everything on its plate, each
       plate inside the stated bed, each file at or under EXPORT_TRI_CAP.
   Volume is reported two ways, as BPC1 does: the divergence-theorem sum
   (overlaps counted twice) and a union estimate by vertical-ray winding on
   a 0.1 mm grid (what is sintered).
   ===================================================================== */
import * as G from '../bloom-geometry.js';
import { DEFAULTS } from '../bloom-registry.js';
import { writeFileSync, mkdirSync, readFileSync, unlinkSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';

const args = process.argv.slice(2);
const argOf = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const OUT_DIR = resolve(argOf('--out-dir', 'coupon'));
const PLATES = argOf('--plate', 'A,B,C').toUpperCase().split(',');
const DRAFT = args.includes('--draft');
const HERE = dirname(fileURLToPath(import.meta.url));

/* ---- bloom constants (imported, never retyped) ---- */
const MIN = G.MIN_FEATURE_MM, SHEET = G.SHEET_THICKNESS_MM;
if (DEFAULTS.sheetThickness !== SHEET) throw new Error('registry sheetThickness default != SHEET_THICKNESS_MM');
const CAP = G.EXPORT_TRI_CAP;

/* ---- assumptions (stated in the doc) ---- */
const BED = [165, 165, 300];                 // ASSUMED bed: Formlabs Fuse 1 / 1+ build volume, mm
const PA12_SOLID = 1.01e-3;                  // g/mm^3, ASSUMED sintered PA12 density

/* ---- coupon geometry (typed here; coupon-only) ---- */
const PT = 2.5, EMBED = 0.3, MARGIN = 3, CHAMFER = 6;
const TXT_P = 0.7, TXT_S = 0.8, TXT_H = 0.6, TXT_GAP = 0.6;
const DIGIT_GAP = 1.0, CLEAR = 1.5;
const MAX_ROW_X = 152;                       // a band wraps before this
const CLAMP_PAD = 1.0;                       // clamp block beyond the foot, each side
const SPINE_D = 8, SPINE_H = 14, SPINE_AXIS_Z = 9;   // plates B and C: the bar the cantilevers stand out of
const J_LIFT = 5, J_POST_R = 2.5;            // junction blooms: hub mid-plane above the plate, post radius
const BAR_H = 8, HOLE_SEG = 48;              // through-hole bars: height, hole polygon
const PORE_CELL = 5;                         // blind-well block side

/* ---- the ladders ---- */
const HOLE_LADDER = [3.0, 2.5, 2.0, G.INFILL_HOLE_MM, 1.25, MIN, 0.8, 0.6, 0.4];
const WEB_HOLE = 2.0;
const WEB_LADDER = [0.3, 0.4, 0.6, 0.8, G.INFILL_WALL_MM, 1.5];
const FILLET_SIDE = 2 * G.INFILL_HOLE_MM;
const FILLET_LADDER = [0, 0.2, 0.4, G.INFILL_FILLET_MM, 1.2, FILLET_SIDE / 2];
const PORE_D = [G.BONE2_NEST_MIN_MM, G.BONE_PORE_RANGE[0], 0.75, G.BONE_PORE_RANGE[1], 1.5, 2.0];
const PORE_RATIO = [1, 2.5, 5];
const CANT_LENGTHS = [DEFAULTS.petalLength, 50, 65, 80, 100];
const CANT_NOLAW = [65, 100];
const SLENDER = [10, 20, 30, 50, 75, 100];   // L/d of the stamen filament (d = one sheet)
const STEM_D = G.STEM_DIAMETER_RANGE[0];
const STEM_L = [30, 60, 90, G.STEM_LENGTH_RANGE[1]];
const BONE_H = [G.TEXTURE_HEIGHT_RANGE[0], 1.5, G.TEXTURE_HEIGHT_RANGE[1]];
const RIB_H = [G.RIB_HEIGHT_RANGE[0], G.RIB_HEIGHT_RANGE[1]];

const failures = [];
const fail = (m) => failures.push(m);
const f32 = Math.fround;
const fx = (v, n = 3) => (+v).toFixed(n);

/* =====================================================================
   small mesh kit — a part is a triangle soup, Float64Array, 9 per triangle
   ===================================================================== */
function soup(V, F) {
  const P = new Float64Array(F.length * 9);
  F.forEach(([a, b, c], i) => { P.set(V[a], i * 9); P.set(V[b], i * 9 + 3); P.set(V[c], i * 9 + 6); });
  return P;
}
function signedVolume(P) {
  let v = 0;
  for (let i = 0; i < P.length; i += 9) {
    v += (P[i] * (P[i + 4] * P[i + 8] - P[i + 5] * P[i + 7]) - P[i + 1] * (P[i + 3] * P[i + 8] - P[i + 5] * P[i + 6]) + P[i + 2] * (P[i + 3] * P[i + 7] - P[i + 4] * P[i + 6])) / 6;
  }
  return v;
}
function outward(P) {                         // one whole-shell flip at most; the census proves consistency
  if (signedVolume(P) < 0) for (let i = 0; i < P.length; i += 9) for (let k = 0; k < 3; k++) { const t = P[i + 3 + k]; P[i + 3 + k] = P[i + 6 + k]; P[i + 6 + k] = t; }
  return P;
}
/* rigid placement: `perm` is a proper rotation written as world = [sx*src[ix], sy*src[iy], sz*src[iz]] + t */
function place(P, perm, t) {
  const [[ix, sx], [iy, sy], [iz, sz]] = perm;
  const det = (() => { const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; m[0][ix] = sx; m[1][iy] = sy; m[2][iz] = sz;
    return m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]); })();
  if (det !== 1) throw new Error('place: not a proper rotation');
  const Q = new Float64Array(P.length);
  for (let i = 0; i < P.length; i += 3) { Q[i] = sx * P[i + ix] + t[0]; Q[i + 1] = sy * P[i + iy] + t[1]; Q[i + 2] = sz * P[i + iz] + t[2]; }
  return Q;
}
function bbox(P, from = 0, to = P.length) {
  const m = [[Infinity, -Infinity], [Infinity, -Infinity], [Infinity, -Infinity]];
  for (let i = from; i < to; i++) { const k = i % 3, v = P[i]; if (v < m[k][0]) m[k][0] = v; if (v > m[k][1]) m[k][1] = v; }
  return m;
}
function box(x0, x1, y0, y1, z0, z1) {
  const V = []; for (let iz = 0; iz < 2; iz++) for (let iy = 0; iy < 2; iy++) for (let ix = 0; ix < 2; ix++) V.push([ix ? x1 : x0, iy ? y1 : y0, iz ? z1 : z0]);
  const F = [[0, 2, 3], [0, 3, 1], [4, 5, 7], [4, 7, 6], [0, 1, 5], [0, 5, 4], [2, 7, 3], [2, 6, 7], [0, 4, 6], [0, 6, 2], [1, 3, 7], [1, 7, 5]];
  return outward(soup(V, F));
}
function convexPrism(poly, z0, z1) {          // convex CCW polygon in XY
  const n = poly.length, V = [], F = [];
  for (const [x, y] of poly) V.push([x, y, z0]);
  for (const [x, y] of poly) V.push([x, y, z1]);
  for (let i = 1; i < n - 1; i++) { F.push([0, i + 1, i]); F.push([n, n + i, n + i + 1]); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; F.push([i, j, n + j]); F.push([i, n + j, n + i]); }
  return outward(soup(V, F));
}
function cylinderZ(cx, cy, r, z0, z1, n = 48) {
  const V = [[cx, cy, z0], [cx, cy, z1]], F = [];
  for (let j = 0; j < n; j++) { const a = 2 * Math.PI * j / n; V.push([cx + r * Math.cos(a), cy + r * Math.sin(a), z0]); V.push([cx + r * Math.cos(a), cy + r * Math.sin(a), z1]); }
  for (let j = 0; j < n; j++) { const a = 2 + 2 * j, b = 2 + 2 * ((j + 1) % n); F.push([0, b, a]); F.push([1, a + 1, b + 1]); F.push([a, b, b + 1]); F.push([a, b + 1, a + 1]); }
  return outward(soup(V, F));
}

/* A BAR WITH HOLES — one closed shell. Local frame (u along the bar, v
   across, w through the thickness T). Each cell is a rectangle [u0,u1]x[0,H]
   carrying ONE convex hole loop (CCW, around `c`); neighbouring cells share
   their corner vertices, so the shell is manifold by construction. A hole is
   THROUGH (depth null) or BLIND (depth d from the w = T face). The annulus
   between a cell's rectangle and its hole is zipped by angle about the
   hole's own centre (both loops are star-shaped about it). */
function holedBar(cells, H, T) {
  const V = [], F = [], id = (p) => (V.push(p), V.length - 1);
  let u = 0; const cornersTop = [], cornersBot = [];
  for (let i = 0; i <= cells.length; i++) {
    cornersTop.push([id([u, 0, T]), id([u, H, T])]); cornersBot.push([id([u, 0, 0]), id([u, H, 0])]);
    if (i < cells.length) u += cells[i].w;
  }
  const ang = (p, c) => Math.atan2(p[1] - c[1], p[0] - c[0]);
  function zip(outerIds, innerIds, c, flip) {
    const m = innerIds.length, n = outerIds.length;
    const ai = innerIds.map((k) => ang(V[k], c)), ao = outerIds.map((k) => ang(V[k], c));
    let i0 = 0; for (let k = 1; k < m; k++) if (ai[k] < ai[i0]) i0 = k;
    const un = (a, ref) => { let x = a; while (x < ref - 1e-12) x += 2 * Math.PI; return x; };
    let o0 = 0, best = -Infinity;                                   // the outer vertex with the largest angle not past the inner start
    for (let k = 0; k < n; k++) { let a = ao[k]; while (a > ai[i0] + 1e-12) a -= 2 * Math.PI; if (a > best) { best = a; o0 = k; } }
    let i = 0, o = 0, aI = ai[i0], aO = best;
    const tri = (a, b, cc) => F.push(flip ? [a, cc, b] : [a, b, cc]);
    while (i < m || o < n) {
      const nI = i < m ? un(ai[(i0 + i + 1) % m], aI) : Infinity, nO = o < n ? un(ao[(o0 + o + 1) % n], aO) : Infinity;
      const O = outerIds[(o0 + o) % n], I = innerIds[(i0 + i) % m];
      if (o >= n || (i < m && nI <= nO)) { tri(O, innerIds[(i0 + i + 1) % m], I); aI = nI; i++; }
      else { tri(O, outerIds[(o0 + o + 1) % n], I); aO = nO; o++; }
    }
  }
  u = 0;
  cells.forEach((cell, ci) => {
    const [a0, a1] = cornersTop[ci], [b0, b1] = cornersTop[ci + 1], [c0, c1] = cornersBot[ci], [d0, d1] = cornersBot[ci + 1];
    const loop = cell.loop.map(([x, y]) => [u + x, y]), c = [u + cell.c[0], cell.c[1]];
    const top = loop.map(([x, y]) => id([x, y, T]));
    zip([a0, b0, b1, a1], top, c, false);                             // w = T face, normal +w
    if (cell.depth == null) {
      const bot = loop.map(([x, y]) => id([x, y, 0]));
      zip([c0, d0, d1, c1], bot, c, true);                            // w = 0 face, normal -w
      for (let k = 0; k < top.length; k++) { const k1 = (k + 1) % top.length; F.push([top[k], top[k1], bot[k1]]); F.push([top[k], bot[k1], bot[k]]); }
    } else {
      const zf = T - cell.depth, fl = loop.map(([x, y]) => id([x, y, zf])), cen = id([c[0], c[1], zf]);
      for (let k = 0; k < top.length; k++) { const k1 = (k + 1) % top.length; F.push([top[k], top[k1], fl[k1]]); F.push([top[k], fl[k1], fl[k]]); F.push([cen, fl[k], fl[k1]]); }
      F.push([c0, c1, d1]); F.push([c0, d1, d0]);
    }
    F.push([c0, d0, b0]); F.push([c0, b0, a0]);                       // v = 0 wall
    F.push([c1, a1, b1]); F.push([c1, b1, d1]);                       // v = H wall
    u += cell.w;
  });
  { const [a0, a1] = cornersTop[0], [c0, c1] = cornersBot[0]; F.push([c0, a0, a1]); F.push([c0, a1, c1]); }
  { const n = cells.length, [b0, b1] = cornersTop[n], [d0, d1] = cornersBot[n]; F.push([d0, d1, b1]); F.push([d0, b1, b0]); }
  return outward(soup(V, F));
}
const circleLoop = (cx, cy, r, n = HOLE_SEG) => Array.from({ length: n }, (_, k) => { const a = 2 * Math.PI * (k + 0.5) / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
function roundedSquareLoop(cx, cy, side, r, seg = 8) {
  const h = side / 2, pts = [];
  if (r <= 0) return [[cx + h, cy - h], [cx + h, cy + h], [cx - h, cy + h], [cx - h, cy - h]].map((p) => p).sort((p, q) => Math.atan2(p[1] - cy, p[0] - cx) - Math.atan2(q[1] - cy, q[0] - cx));
  if (r >= h - 1e-9) return circleLoop(cx, cy, h, 4 * seg);
  const corners = [[h - r, -(h - r), -Math.PI / 2], [h - r, h - r, 0], [-(h - r), h - r, Math.PI / 2], [-(h - r), -(h - r), Math.PI]];
  for (const [ox, oy, a0] of corners) for (let k = 0; k <= seg; k++) { const a = a0 + (Math.PI / 2) * k / seg; pts.push([cx + ox + r * Math.cos(a), cy + oy + r * Math.sin(a)]); }
  return pts;
}

/* =====================================================================
   plates, text and the map
   ===================================================================== */
const FONT = {
  0: ['111', '101', '101', '101', '111'], 1: ['010', '110', '010', '010', '111'], 2: ['111', '001', '111', '100', '111'],
  3: ['111', '001', '111', '001', '111'], 4: ['101', '101', '111', '001', '001'], 5: ['111', '100', '111', '001', '111'],
  6: ['111', '100', '111', '101', '111'], 7: ['111', '001', '001', '010', '010'], 8: ['111', '101', '111', '101', '111'],
  9: ['111', '101', '111', '001', '111'], B: ['110', '101', '110', '101', '110'], P: ['110', '101', '110', '100', '100'],
  C: ['111', '100', '100', '100', '111'], A: ['010', '101', '111', '101', '101'], R: ['110', '101', '110', '101', '101'],
  V: ['101', '101', '101', '101', '010'], D: ['110', '101', '101', '101', '110'], F: ['111', '100', '110', '100', '100'],
  K: ['101', '101', '110', '101', '101'], U: ['101', '101', '101', '101', '111'], J: ['001', '001', '001', '101', '111'],
  S: ['011', '100', '010', '001', '110'], E: ['111', '100', '110', '100', '111'],
};
const GLYPH_W = 2 * TXT_P + TXT_S, GLYPH_H = 4 * TXT_P + TXT_S;
const textWidth = (s) => s.length * GLYPH_W + (s.length - 1) * TXT_GAP;

function newPlate(id) { return { id, header: `BPC2${id}`, parts: [], map: [], fps: [], rows: [] }; }
function addPart(plate, name, P, group, source) { if (!P.length) fail(`${plate.header} ${name}: no triangles`); plate.parts.push({ name, P, group, source }); }
function text(plate, str, x0, y0, zTop, group) {
  let x = x0;
  for (const ch of str) {
    const g = FONT[ch]; if (!g) throw new Error(`no glyph for ${ch}`);
    for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) {
      if (g[r][c] !== '1') continue;
      const px = x + c * TXT_P, py = y0 + (4 - r) * TXT_P;
      addPart(plate, `text ${str}`, box(px, px + TXT_S, py, py + TXT_S, zTop - 0.2, zTop + TXT_H), `${group} text`, 'coupon');
    }
    x += GLYPH_W + TXT_GAP;
  }
  plate.fps.push({ b: [x0, x0 + textWidth(str), y0, y0 + GLYPH_H], label: `${group} text`, text: true });
}

/* =====================================================================
   the shipped builder, read-only
   ===================================================================== */
function build(GG, overrides, opts = {}) {
  const acc = new GG.MeshBuilder({ exportMode: true, ...opts });
  const built = GG.buildBloomInto(acc, { ...DEFAULTS, ...overrides });
  return { acc, built };
}
const slice = (acc, a, b) => Float64Array.from(acc.positions.slice(a * 9, b * 9));
const controlsText = (o) => Object.entries(o).map(([k, v]) => `${k} ${v}`).join(', ') || 'DEFAULTS';

/* A copy of bloom-geometry.js with named constants replaced, imported from the
   OS temp directory and deleted. The shipped file is only ever READ. */
let patchN = 0;
async function patchedGeometry(consts) {
  let src = readFileSync(join(HERE, '..', 'bloom-geometry.js'), 'utf8');
  const rep = (from, to) => { if (src.split(from).length !== 2) throw new Error(`patched copy: anchor does not match exactly once: ${from}`); src = src.replace(from, to); };
  rep("from './bloom-curve.js'", `from '${pathToFileURL(join(HERE, '..', 'bloom-curve.js')).href}'`);
  for (const [name, [was, now]] of Object.entries(consts)) rep(`export const ${name} = ${was};`, `export const ${name} = ${now};`);
  const f = join(tmpdir(), `bloom-print-coupon-v2-${process.pid}-${patchN++}.mjs`);
  writeFileSync(f, src);
  try { return await import(pathToFileURL(f).href); } finally { unlinkSync(f); }
}

/* petal 0 of a build made at petalTilt 0: it lies along +x from the ring
   radius R0, across y, thickness in z (checked, not assumed). */
function petalOf(GG, overrides, opts) {
  const { acc, built } = build(GG, { petalTilt: 0, ...overrides }, opts);
  const rec = built.petalsAll[0], ring = built.foot.slotRings[0][0];
  const P = slice(acc, rec.triRange[0], rec.triRange[1]), bb = bbox(P);
  if (Math.abs(bb[1][0] + bb[1][1]) > 1e-6 || !(bb[0][0] > 0)) throw new Error('petalOf: petal 0 is not along +x');
  let footY = 0, footZ = 0;
  for (let i = 0; i < P.length; i += 3) if (P[i] < ring.radius) { footY = Math.max(footY, Math.abs(P[i + 1])); footZ = Math.max(footZ, Math.abs(P[i + 2])); }
  return { P, bb, rec, ring, R0: ring.radius, footY, footZ, total: acc.triangleCount };
}

/* =====================================================================
   items — each returns { w, d, note, source, measured, put(plate, x, y, g) }
   with (x, y) the front-left corner of its footprint on the plate
   ===================================================================== */
/* a petal standing on the plate: length up (+Z), width along X, thickness
   along Y; the foot is buried in a clamp block whose top is at the ring
   radius — where the hub's rim is on a bloom. */
function uprightPetal(p, extra) {
  const w = p.bb[1][1] - p.bb[1][0], thick = p.bb[2][1] - p.bb[2][0];
  const blockD = 2 * (p.footZ + CLAMP_PAD), d = Math.max(thick, blockD);
  const clampH = Math.max(1.5, (p.R0 - p.bb[0][0]) - PT + 0.6);
  return {
    w, d, ...extra,
    put(plate, x, y, g) {
      const cx = x + w / 2, cy = y + d / 2;
      addPart(plate, `${g} petal`, place(p.P, [[1, 1], [2, 1], [0, 1]], [cx, cy, PT + clampH - p.R0]), g, 'bloom');
      addPart(plate, `${g} clamp`, box(cx - p.footY - CLAMP_PAD, cx + p.footY + CLAMP_PAD, cy - blockD / 2, cy + blockD / 2, PT - EMBED, PT + clampH), g, 'coupon');
    },
  };
}
function throughBar(cells, extra) {
  const w = cells.reduce((a, c) => a + c.w, 0);
  return { w, d: SHEET, ...extra, put(plate, x, y, g) { addPart(plate, `${g} bar`, place(holedBar(cells, BAR_H + EMBED, SHEET), [[0, 1], [2, -1], [1, 1]], [x, y + SHEET, PT - EMBED]), g, 'coupon'); } };
}
function blindBlock(dia, ratio, extra) {
  const depth = dia * ratio, T = depth + 2 + EMBED;
  const cell = { w: PORE_CELL, loop: circleLoop(PORE_CELL / 2, PORE_CELL / 2, dia / 2, dia < 0.6 ? 24 : HOLE_SEG), c: [PORE_CELL / 2, PORE_CELL / 2], depth };
  return { w: PORE_CELL, d: PORE_CELL, ...extra, put(plate, x, y, g) { addPart(plate, `${g} block`, place(holedBar([cell], PORE_CELL, T), [[0, 1], [1, 1], [2, 1]], [x, y, PT - EMBED]), g, 'coupon'); } };
}
function bloomOnPost(overrides, extra) {
  const { acc, built } = build(G, overrides);
  const P = Float64Array.from(acc.positions), bb = bbox(P), w = bb[0][1] - bb[0][0], d = bb[1][1] - bb[1][0];
  const half = built.hub.thickness / 2;
  if (!(built.hub.radius > J_POST_R + 0.5)) throw new Error('bloomOnPost: the post is wider than the hub');
  return {
    w, d, built, tris: acc.triangleCount, ...extra,
    put(plate, x, y, g) {
      const cx = x - bb[0][0], cy = y - bb[1][0];
      addPart(plate, `${g} bloom`, place(P, [[0, 1], [1, 1], [2, 1]], [cx, cy, PT + J_LIFT]), g, 'bloom');
      addPart(plate, `${g} post`, cylinderZ(cx, cy, J_POST_R, PT - EMBED, PT + J_LIFT + half * 0.4), g, 'coupon');
    },
  };
}

/* rows are laid in bands across a plate, as on BPC1: the row letter at the
   left, each item's index digit in front of it (-y) */
function layPlate(plate, rows) {
  let y = MARGIN, maxX = 0;
  text(plate, plate.header, CHAMFER + 2, y, PT, 'header');
  y += GLYPH_H + 2.0;
  let x = MARGIN, bandDepth = 0;
  const newBand = () => { y += GLYPH_H + DIGIT_GAP + bandDepth + 2.5; x = MARGIN; bandDepth = 0; };
  for (const row of rows) {
    const labelW = textWidth(row.label), width = labelW + 2 + row.items.reduce((a, it) => a + Math.max(it.w, GLYPH_W + 0.9) + (row.gap || 2.2), 0);
    if (x > MARGIN && x + width > MAX_ROW_X) newBand();
    const depth = Math.max(...row.items.map((it) => it.d)), fy = y + GLYPH_H + DIGIT_GAP;
    text(plate, row.label, x, fy + Math.max(0, (Math.min(depth, 12) - GLYPH_H) / 2), PT, `row ${row.label}`);
    let ix = x + labelW + 2;
    row.items.forEach((it, i) => {
      const g = `${row.label}${i + 1}`, cell = Math.max(it.w, GLYPH_W + 0.9), fx0 = ix + (cell - it.w) / 2;
      it.put(plate, fx0, fy, g);
      plate.fps.push({ b: [fx0, fx0 + it.w, fy, fy + it.d], label: g });
      const idx = String(i + 1);
      text(plate, idx, ix + cell / 2 - textWidth(idx) / 2, y, PT, `${g} index`);
      plate.map.push({ row: row.label, index: i + 1, value: it.value, note: it.note || '', source: it.source, measured: it.measured || '', x: +fx0.toFixed(1), y: +fy.toFixed(1) });
      ix += cell + (row.gap || 2.2);
    });
    plate.rows.push({ label: row.label, what: row.what, steps: row.steps, placed: row.items.length });
    maxX = Math.max(maxX, ix); bandDepth = Math.max(bandDepth, depth); x = ix + 3;
  }
  const W = Math.ceil(maxX + MARGIN - 2), D = Math.ceil(y + GLYPH_H + DIGIT_GAP + bandDepth + MARGIN);
  plate.outline = [[CHAMFER, 0], [W, 0], [W, D], [0, D], [0, CHAMFER]];
  addPart(plate, 'plate', convexPrism(plate.outline, 0, PT), 'plate', 'coupon');
  plate.base = [0, W, 0, D];
}

/* plates B and C: a bar ("spine") with specimens standing out of its +y face,
   horizontal, at SPINE_AXIS_Z; labels on the spine's top */
function laySpine(plate, rows) {
  let x = 2;
  const pending = [];
  pending.push(() => text(plate, plate.header, 2, (SPINE_D - GLYPH_H) / 2, SPINE_H, 'header'));
  x += textWidth(plate.header) + 4;
  for (const row of rows) {
    const lx = x; pending.push(() => text(plate, row.label, lx, (SPINE_D - GLYPH_H) / 2, SPINE_H, `row ${row.label}`));
    x += textWidth(row.label) + 2.5;
    row.items.forEach((it, i) => {
      const g = `${row.label}${i + 1}`, cell = Math.max(it.w, GLYPH_W + 1.2), cx = x + cell / 2;
      it.put(plate, cx, g);
      plate.fps.push({ b: [cx - it.w / 2, cx + it.w / 2, SPINE_D, SPINE_D + it.len], label: g });
      const idx = String(i + 1);
      pending.push(() => text(plate, idx, cx - textWidth(idx) / 2, (SPINE_D - GLYPH_H) / 2, SPINE_H, `${g} index`));
      plate.map.push({ row: row.label, index: i + 1, value: it.value, note: it.note || '', source: it.source, measured: it.measured || '', x: +cx.toFixed(1), y: SPINE_D });
      x += cell + (row.gap || 3);
    });
    plate.rows.push({ label: row.label, what: row.what, steps: row.steps, placed: row.items.length });
    x += 3;
  }
  const W = Math.ceil(x);
  addPart(plate, 'spine', box(0, W, 0, SPINE_D, 0, SPINE_H), 'plate', 'coupon');
  pending.forEach((f) => f());
  plate.base = [0, W, 0, SPINE_D];
}
/* a petal cantilevered out of the spine: length along +Y, width along X, flat (thickness in Z) */
function cantPetal(p, extra) {
  const w = p.bb[1][1] - p.bb[1][0];
  if (p.R0 - p.bb[0][0] > SPINE_D - 1 || p.bb[2][1] > SPINE_H - SPINE_AXIS_Z - 1) throw new Error('cantPetal: the foot does not fit the spine');
  return { w, len: p.bb[0][1] - p.R0, ...extra, put(plate, cx, g) { addPart(plate, `${g} petal`, place(p.P, [[1, -1], [0, 1], [2, 1]], [cx, SPINE_D - p.R0, SPINE_AXIS_Z]), g, 'bloom'); } };
}

/* =====================================================================
   PLATE A — rim, holes, relief, pores, junction
   ===================================================================== */
async function plateA() {
  const plate = newPlate('A');
  const t0 = Date.now(), lap = (s) => console.log(`  [A] ${s} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);

  /* R — the rim */
  const rimDefs = [
    { v: 'bead 0.25, rim 0.5', patch: { RIM_BEAD_RADIUS_MM: ['0.5', '0.25'], RIM_FLOOR_MM: ['1.0', '0.5'] }, o: {}, r: 0.25 },
    { v: 'bead 0.35, rim 0.7', patch: { RIM_BEAD_RADIUS_MM: ['0.5', '0.35'], RIM_FLOOR_MM: ['1.0', '0.7'] }, o: {}, r: 0.35 },
    { v: 'sheet 0.6 (exports at 1.0): bead only', o: { sheetThickness: 0.6 }, r: Math.min(G.RIM_BEAD_RADIUS_MM, MIN / 2) },
    { v: `SHIPPED: bead ${G.RIM_BEAD_RADIUS_MM}, sheet ${SHEET} -> ${G.RIM_FLOOR_MM} over ${G.RIM_TAPER_MM}`, o: {}, r: G.RIM_BEAD_RADIUS_MM },
    { v: `sheet 1.8 -> ${G.RIM_FLOOR_MM} over ${G.RIM_TAPER_MM}`, o: { sheetThickness: 1.8 }, r: G.RIM_BEAD_RADIUS_MM },
    { v: `sheet 2.4 -> ${G.RIM_FLOOR_MM} over ${G.RIM_TAPER_MM}`, o: { sheetThickness: 2.4 }, r: G.RIM_BEAD_RADIUS_MM },
    { v: `sheet 2.4 -> ${G.RIM_FLOOR_MM} over 1.5 (taper halved)`, patch: { RIM_TAPER_MM: ['3.0', '1.5'] }, o: { sheetThickness: 2.4 }, r: G.RIM_BEAD_RADIUS_MM },
  ];
  const R = [];
  for (const def of rimDefs) {
    const GG = def.patch ? await patchedGeometry(def.patch) : G;
    const p = petalOf(GG, def.o);
    if (Math.abs(p.rec.rim.drawnMaxMm - def.r) > 1e-9) fail(`R "${def.v}": the builder drew a bead of ${p.rec.rim.drawnMaxMm}, the label says ${def.r}`);
    const tBody = p.bb[2][1] - p.bb[2][0];
    R.push(uprightPetal(p, {
      value: def.v, source: def.patch ? 'shipped builder, patched copy' : 'shipped builder',
      note: `petalTilt 0${Object.keys(def.o).length ? ', ' + controlsText(def.o) : ''}${def.patch ? '; constants ' + Object.entries(def.patch).map(([k, [a, b]]) => `${k} ${a}->${b}`).join(', ') : ''}`,
      measured: `bead radius drawn ${fx(p.rec.rim.drawnMaxMm, 2)}, body ${fx(tBody, 2)} thick, ${p.P.length / 9} tris`,
    }));
  }
  lap('rim');

  /* V — the real infill */
  const V = [];
  for (const [v, o] of [['SHIPPED infill defaults', { petalInfill: 'VORONOI' }], ['infillRound 0 (fillet only)', { petalInfill: 'VORONOI', infillRound: 0 }], [`infillDensity ${G.INFILL_DENSITY_RANGE[1]}`, { petalInfill: 'VORONOI', infillDensity: G.INFILL_DENSITY_RANGE[1] }]]) {
    const p = petalOf(G, o), inf = p.rec.infill;
    if (!inf || !(inf.achieved > 0)) fail(`V "${v}": the builder cut no hole`);
    if (inf.bar !== G.INFILL_HOLE_MM || inf.wall !== G.INFILL_WALL_MM) fail(`V "${v}": the builder's bar/wall are not the imported constants`);
    const wmin = Math.min(...inf.widthsMm.filter((x) => x > 0));
    V.push(uprightPetal(p, { value: v, source: 'shipped builder', note: `petalTilt 0, ${controlsText(o)}; INFILL_HOLE_MM ${inf.bar}, INFILL_WALL_MM ${inf.wall}, INFILL_FILLET_MM ${G.INFILL_FILLET_MM}`,
      measured: `${inf.achieved} holes of ${inf.cells} cells, narrowest ${fx(wmin, 2)}, hole bead ${fx(inf.bead.radiusMm, 2)}, ${p.P.length / 9} tris` }));
  }
  lap('infill');

  /* B — BONE, A — RIBS */
  const reach = (p) => Math.max(p.bb[2][1], -p.bb[2][0]) - SHEET / 2;
  const B = [];
  for (const h of BONE_H) {
    const o = { petalCount: 3, petalTexture: 'BONE', textureHeight: h };
    const p = petalOf(G, o, DRAFT ? { boneDetail: 'coarse' } : {});
    if (!(reach(p) > 0.5 * h && reach(p) <= h + 1e-6)) fail(`B height ${h}: the relief reaches ${fx(reach(p))} mm off the sheet`);
    B.push(uprightPetal(p, { value: `textureHeight ${h}`, source: 'shipped builder', note: `petalTilt 0, ${controlsText(o)}; ${DRAFT ? 'COARSE (draft)' : 'FULL detail (the export)'}; pores ${G.BONE_PORE_RANGE[0]}-${fx(G.BONE_PORE_RANGE[0] * DEFAULTS.boneBandRatio, 1)} mm (bonePoreSize ${DEFAULTS.bonePoreSize}, boneBandRatio ${DEFAULTS.boneBandRatio})`,
      measured: `relief reaches ${fx(reach(p), 2)} off each face, ${p.P.length / 9} tris` }));
    lap(`bone ${h}`);
  }
  const A = [];
  for (const h of RIB_H) {
    const o = { petalCount: 3, petalTexture: 'RIBS', ribHeight: h };
    const p = petalOf(G, o);
    if (!(reach(p) > 0.5 * h && reach(p) <= h + 1e-6)) fail(`A height ${h}: the relief reaches ${fx(reach(p))} mm off the sheet`);
    A.push(uprightPetal(p, { value: `ribHeight ${h}`, source: 'shipped builder', note: `petalTilt 0, ${controlsText(o)}; ribLaw ${DEFAULTS.ribLaw}, ribSpacing ${DEFAULTS.ribSpacing}`,
      measured: `relief reaches ${fx(reach(p), 2)} off each face, ${p.P.length / 9} tris` }));
  }
  lap('ribs');

  /* D, K, F — re-modelled through-holes in a sheet of SHEET thickness */
  const vMid = EMBED + (BAR_H) / 2 + 0.4;
  const D = HOLE_LADDER.map((d) => { const w = Math.max(d + 3, 4); return throughBar([{ w, loop: circleLoop(w / 2, vMid, d / 2), c: [w / 2, vMid] }],
    { value: d, source: 're-modelled', note: `round through-hole, sheet ${SHEET}${d === G.INFILL_HOLE_MM ? ' — INFILL_HOLE_MM' : d === MIN ? ' — MIN_FEATURE_MM' : ''}` }); });
  const K = WEB_LADDER.map((web) => { const w = 1.5 + WEB_HOLE + web / 2;
    return throughBar([{ w, loop: circleLoop(1.5 + WEB_HOLE / 2, vMid, WEB_HOLE / 2), c: [1.5 + WEB_HOLE / 2, vMid] }, { w, loop: circleLoop(web / 2 + WEB_HOLE / 2, vMid, WEB_HOLE / 2), c: [web / 2 + WEB_HOLE / 2, vMid] }],
      { value: web, source: 're-modelled', note: `web between two ${WEB_HOLE} mm holes${web === G.INFILL_WALL_MM ? ' — INFILL_WALL_MM' : ''}` }); });
  const F = FILLET_LADDER.map((r) => { const w = FILLET_SIDE + 3; return throughBar([{ w, loop: roundedSquareLoop(w / 2, vMid, FILLET_SIDE, r), c: [w / 2, vMid] }],
    { value: r, source: 're-modelled', note: `${FILLET_SIDE} mm square through-hole, corner radius${r === G.INFILL_FILLET_MM ? ' — INFILL_FILLET_MM' : r === 0 ? ' — sharp' : r === FILLET_SIDE / 2 ? ' — a circle' : ''}` }); });

  /* U — blind wells, opening upward */
  const U = [];
  for (const ratio of PORE_RATIO) for (const d of PORE_D) U.push(blindBlock(d, ratio, { value: `${d} x ${fx(d * ratio, 2)} deep`, source: 're-modelled',
    note: `blind well, depth ${ratio}x diameter${d === G.BONE2_NEST_MIN_MM ? ' — BONE2_NEST_MIN_MM' : d === G.BONE_PORE_RANGE[0] ? ' — BONE_PORE_RANGE[0]' : d === G.BONE_PORE_RANGE[1] ? ' — BONE_PORE_RANGE[1]' : ''}` }));

  /* J — a foot entering a hub: whole blooms */
  const crowded = { petalCount: 40, layerCount: 2, sheetThickness: 0.6, footDelicacy: 0.25, spread: 0.6, petalLength: 20, petalWidth: 8 };
  const J = [[{}, 'the SHIPPED DEFAULT bloom, whole'], [crowded, 'thin and crowded']].map(([o, v]) => {
    const it = bloomOnPost(o, {}), rings = it.built.foot.slotRings.map((l) => l[0]);
    it.value = v; it.source = 'shipped builder';
    it.note = `${controlsText(o)}; FOOT_MIN_WIDTH_MM ${G.FOOT_MIN_WIDTH_MM}`;
    it.measured = `hub radius ${fx(it.built.hub.radius, 2)}, ${rings.map((r) => `${r.footCount} feet ${fx(r.width, 2)} wide${r.footCapped ? ` capped to a ${fx(r.footCapMm, 2)} arc` : ''} on a ${fx(r.radius, 2)} ring`).join('; ')}, ${it.tris} tris`;
    return it;
  });
  if (J[0].tris !== 24688) console.log(`  note: the default bloom is ${J[0].tris} triangles on this tree`);
  if (!J[1].built.foot.slotRings.every((l) => l[0].width === G.FOOT_MIN_WIDTH_MM)) fail('J2: the crowded bloom\'s feet are not at FOOT_MIN_WIDTH_MM');
  lap('junction blooms');

  layPlate(plate, [
    { label: 'R', what: 'petal rim: bead radius and thickness taper (a real petal, upright)', steps: rimDefs.length, items: R, gap: 3 },
    { label: 'V', what: 'Voronoi infill on a real petal (holes, fillet, walls, beaded hole rims)', steps: 3, items: V, gap: 3 },
    { label: 'B', what: 'BONE relief on a real petal (blind pores)', steps: BONE_H.length, items: B, gap: 3 },
    { label: 'A', what: 'RIBS relief on a real petal', steps: RIB_H.length, items: A, gap: 3 },
    { label: 'D', what: `round through-hole diameter (mm) in a ${SHEET} mm sheet`, steps: HOLE_LADDER.length, items: D },
    { label: 'K', what: `web between two ${WEB_HOLE} mm through-holes (mm)`, steps: WEB_LADDER.length, items: K },
    { label: 'F', what: `corner radius of a ${FILLET_SIDE} mm square through-hole (mm)`, steps: FILLET_LADDER.length, items: F },
    { label: 'U', what: 'blind well, diameter x depth (mm), opening upward', steps: PORE_D.length * PORE_RATIO.length, items: U, gap: 1.6 },
    { label: 'J', what: 'a foot entering a hub: a whole bloom on a post', steps: 2, items: J, gap: 4 },
  ]);
  return plate;
}

/* =====================================================================
   PLATE B — cantilevered petals against the root law
   ===================================================================== */
function plateB() {
  const plate = newPlate('B');
  const item = (L, law) => {
    const o = law ? { petalLength: L } : { petalLength: L, rootTaper: 'OFF' };
    const p = petalOf(G, o), root = p.rec.thickness.base, want = law ? SHEET * (G.petalRootTaper(L) ? G.petalRootTaper(L).rootFactor : 1) : SHEET;
    if (Math.abs(root - want) > 1e-9) fail(`C length ${L}${law ? '' : ' no law'}: root ${root} mm, the law gives ${want}`);
    const zr = p.bb[2][1] - p.bb[2][0];
    if (Math.abs(zr - want) > 1e-6) fail(`C length ${L}: the emitted petal is ${zr} mm thick at most, the law gives ${want}`);
    return cantPetal(p, { value: `${L} mm${law ? '' : ', law OFF'}`, source: 'shipped builder',
      note: `petalTilt 0, ${controlsText(law ? { petalLength: L } : { petalLength: L })}${law ? '' : "; capability hook rootTaper 'OFF' (no control reaches it)"}; ROOT_TAPER_REF_MM ${G.ROOT_TAPER_REF_MM}`,
      measured: `root ${fx(root, 3)} thick (${fx(root / SHEET, 3)}x the sheet), free length ${fx(p.bb[0][1] - p.R0, 1)}, ${p.P.length / 9} tris` });
  };
  laySpine(plate, [{ label: 'C', what: `petal cantilever, petalLength (mm) at sheet ${SHEET}, width ${DEFAULTS.petalWidth}`, steps: CANT_LENGTHS.length + CANT_NOLAW.length,
    items: [...CANT_LENGTHS.map((L) => item(L, true)), ...CANT_NOLAW.map((L) => item(L, false))] }]);
  return plate;
}

/* =====================================================================
   PLATE C — rod slenderness
   ===================================================================== */
function plateC() {
  const plate = newPlate('C');
  const d = SHEET;
  const S = SLENDER.map((k) => {
    const L = k * d, o = { petalCount: 3, petalTilt: 0, stamenCount: 1, stamenLength: L };
    const { acc, built } = build(G, o), s = built.stamens[0];
    if (built.stamens.length !== 1 || built.centreTriRange[1] - built.centreTriRange[0] !== s.tris) throw new Error('plateC: the centre is not one stamen');
    const P = slice(acc, built.centreTriRange[0], built.centreTriRange[1]);
    let rmax = 0, ztop = -Infinity;                                   // the filament's radius, read below the anther
    for (let i = 0; i < P.length; i += 3) { ztop = Math.max(ztop, P[i + 2]); if (P[i + 2] < L * 0.5) rmax = Math.max(rmax, Math.hypot(P[i] - s.root[0], P[i + 1] - s.root[1])); }
    if (Math.abs(2 * rmax - d) > 1e-6) fail(`S L/d ${k}: the filament is ${2 * rmax} mm across, not ${d}`);
    if (Math.abs(s.lengthMm - L) > 1e-9) fail(`S L/d ${k}: the builder's length is ${s.lengthMm}`);
    const half = built.hub.thickness / 2, bb = bbox(P);
    return { w: bb[0][1] - bb[0][0], len: ztop - half, value: `L/d ${k} (${fx(L, 0)} mm)`, source: 'shipped builder', note: `${controlsText(o)}; filament = one sheet (${d} mm), with its anther`,
      measured: `filament ${fx(2 * rmax, 2)} across, ${fx(ztop - half, 1)} long with the anther, ${P.length / 9} tris`,
      put(pl, cx, g) { addPart(pl, `${g} stamen`, place(P, [[0, 1], [2, 1], [1, -1]], [cx - s.root[0], SPINE_D - half, SPINE_AXIS_Z + s.root[1]]), g, 'bloom'); } };
  });
  const E = STEM_L.map((L) => {
    const o = { petalCount: 3, petalTilt: 0, stemLength: L, stemDiameter: STEM_D, stemCut: 'FLAT' };
    const { acc, built } = build(G, o), P = slice(acc, built.hubTriEnd, built.stemTriEnd), bb = bbox(P), half = built.hub.thickness / 2;
    if (built.stemBuilt.emittedVoid) fail(`E length ${L}: the ${STEM_D} mm stem has a bore`);
    if (Math.abs(bb[0][1] - bb[0][0] - STEM_D) > 1e-6) fail(`E length ${L}: the stem is ${bb[0][1] - bb[0][0]} mm across`);
    const free = -half - bb[2][0];
    return { w: STEM_D, len: free, value: `L/d ${fx(L / STEM_D, 0)} (${L} mm)`, source: 'shipped builder', note: `${controlsText(o)}; STEM_DIAMETER_RANGE[0] ${STEM_D} — the thinnest stem, and the floor of a pedicel`,
      measured: `${fx(bb[0][1] - bb[0][0], 2)} across, solid, ${fx(free, 1)} free, ${P.length / 9} tris`,
      put(pl, cx, g) { addPart(pl, `${g} stem`, place(P, [[0, 1], [2, -1], [1, 1]], [cx, SPINE_D - half, SPINE_AXIS_Z]), g, 'bloom'); } };
  });
  laySpine(plate, [
    { label: 'S', what: `stamen filament slenderness L/d at d = ${d} mm (one sheet)`, steps: SLENDER.length, items: S, gap: 4 },
    { label: 'E', what: `stem / pedicel slenderness L/d at d = ${STEM_D} mm`, steps: STEM_L.length, items: E, gap: 4 },
  ]);
  return plate;
}

/* =====================================================================
   self-check
   ===================================================================== */
function census(P, label) {
  /* weld on float32 bit patterns; directed-edge census; degeneracy; component volumes */
  const n = P.length / 9, ids = new Map(), tri = new Int32Array(n * 3);
  const F = new Float32Array(3), U = new Uint32Array(F.buffer);
  let nv = 0;
  for (let i = 0; i < n * 3; i++) {
    F[0] = P[i * 3]; F[1] = P[i * 3 + 1]; F[2] = P[i * 3 + 2];
    const k = `${U[0]},${U[1]},${U[2]}`; let v = ids.get(k); if (v === undefined) { v = nv++; ids.set(k, v); } tri[i] = v;
  }
  const dir = new Map(), K = 67108864;
  let degenerate = 0;
  for (let t = 0; t < n; t++) {
    const a = tri[t * 3], b = tri[t * 3 + 1], c = tri[t * 3 + 2];
    if (a === b || b === c || a === c) { degenerate++; continue; }
    const p = t * 9, ux = f32(P[p + 3]) - f32(P[p]), uy = f32(P[p + 4]) - f32(P[p + 1]), uz = f32(P[p + 5]) - f32(P[p + 2]), vx = f32(P[p + 6]) - f32(P[p]), vy = f32(P[p + 7]) - f32(P[p + 1]), vz = f32(P[p + 8]) - f32(P[p + 2]);
    if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2 <= 1e-9) degenerate++;
    for (const [x, y] of [[a, b], [b, c], [c, a]]) { const k = x * K + y; dir.set(k, (dir.get(k) || 0) + 1); }
  }
  let unmatched = 0, dup = 0;
  for (const [k, c] of dir) { if (c > 1) dup++; const x = Math.floor(k / K), y = k - x * K; if ((dir.get(y * K + x) || 0) !== c) unmatched++; }
  /* components by shared welded vertices */
  const par = new Int32Array(nv).map((_, i) => i), find = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
  for (let t = 0; t < n; t++) { const a = find(tri[t * 3]); par[find(tri[t * 3 + 1])] = a; par[find(tri[t * 3 + 2])] = a; }
  const vol = new Map();
  for (let t = 0; t < n; t++) {
    const p = t * 9, r = find(tri[t * 3]);
    const v = (P[p] * (P[p + 4] * P[p + 8] - P[p + 5] * P[p + 7]) - P[p + 1] * (P[p + 3] * P[p + 8] - P[p + 5] * P[p + 6]) + P[p + 2] * (P[p + 3] * P[p + 7] - P[p + 4] * P[p + 6])) / 6;
    vol.set(r, (vol.get(r) || 0) + v);
  }
  let inward = 0, total = 0; for (const v of vol.values()) { total += v; if (!(v > 0)) inward++; }
  return { label, tris: n, verts: nv, unmatched, dup, degenerate, components: vol.size, inward, volume: total };
}
function unionVolume(tris, x0, x1, y0, y1, step) {
  const cell = 1.0, nx = Math.ceil((x1 - x0) / cell), ny = Math.ceil((y1 - y0) / cell), buckets = Array.from({ length: nx * ny }, () => []);
  const n = tris.length / 9;
  for (let t = 0; t < n; t++) {
    const p = t * 9, ax = tris[p], ay = tris[p + 1], bx = tris[p + 3], by = tris[p + 4], cx = tris[p + 6], cy = tris[p + 7];
    if ((bx - ax) * (cy - ay) - (cx - ax) * (by - ay) === 0) continue;
    const bx0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - x0) / cell)), bx1 = Math.min(nx - 1, Math.floor((Math.max(ax, bx, cx) - x0) / cell));
    const by0 = Math.max(0, Math.floor((Math.min(ay, by, cy) - y0) / cell)), by1 = Math.min(ny - 1, Math.floor((Math.max(ay, by, cy) - y0) / cell));
    for (let i = bx0; i <= bx1; i++) for (let j = by0; j <= by1; j++) buckets[j * nx + i].push(t);
  }
  let vol = 0; const hz = [], hs = [];
  for (let gx = x0 + step * 0.3719; gx < x1; gx += step) for (let gy = y0 + step * 0.6143; gy < y1; gy += step) {
    const list = buckets[Math.min(ny - 1, Math.floor((gy - y0) / cell)) * nx + Math.min(nx - 1, Math.floor((gx - x0) / cell))];
    hz.length = 0; hs.length = 0;
    for (const t of list) {
      const p = t * 9, px = tris[p], py = tris[p + 1], qx = tris[p + 3], qy = tris[p + 4], rx = tris[p + 6], ry = tris[p + 7];
      const dd = (qx - px) * (ry - py) - (rx - px) * (qy - py);
      const u = ((gx - px) * (ry - py) - (rx - px) * (gy - py)) / dd, v = ((qx - px) * (gy - py) - (gx - px) * (qy - py)) / dd;
      if (u < 0 || v < 0 || u + v > 1) continue;
      hz.push(tris[p + 2] + u * (tris[p + 5] - tris[p + 2]) + v * (tris[p + 8] - tris[p + 2])); hs.push(dd > 0 ? -1 : 1);
    }
    const order = hz.map((_, i) => i).sort((a, b) => hz[a] - hz[b]);
    let w = 0, zIn = 0;
    for (const i of order) { const before = w; w += hs[i]; if (before <= 0 && w > 0) zIn = hz[i]; else if (before > 0 && w <= 0) vol += (hz[i] - zIn) * step * step; }
  }
  return vol;
}

function checkAndWrite(plate) {
  const before = failures.length, H = plate.header;
  let total = 0; for (const p of plate.parts) total += p.P.length;
  const all = new Float64Array(total); { let o = 0; for (const p of plate.parts) { all.set(p.P, o); o += p.P.length; } }
  const tris = total / 9;
  let gross = 0, bloomTris = 0;
  for (const p of plate.parts) {
    const c = census(p.P, p.name); gross += c.volume; if (p.source === 'bloom') bloomTris += c.tris;
    if (c.unmatched || c.dup) fail(`${H} ${p.name}: ${c.unmatched} unmatched / ${c.dup} duplicated directed edges (not a closed, consistently wound, manifold solid)`);
    if (c.degenerate) fail(`${H} ${p.name}: ${c.degenerate} float32-degenerate triangles`);
    if (c.inward) fail(`${H} ${p.name}: ${c.inward} of ${c.components} closed components are wound inward`);
  }
  const whole = census(all, 'whole plate');
  if (whole.unmatched || whole.dup) fail(`${H} whole plate (float32-welded): ${whole.unmatched} unmatched / ${whole.dup} duplicated directed edges — two parts share an edge`);
  /* labels: one indexed specimen per declared step */
  for (const r of plate.rows) {
    if (r.placed !== r.steps) fail(`${H} row ${r.label}: ${r.placed} specimens for ${r.steps} declared steps`);
    for (let i = 1; i <= r.steps; i++) {
      const g = `${r.label}${i}`;
      if (!plate.parts.some((p) => p.group === g)) fail(`${H} ${g}: no specimen`);
      if (!plate.parts.some((p) => p.group === `${g} index text`)) fail(`${H} ${g}: no index label`);
      if (plate.map.filter((m) => m.row === r.label && m.index === i).length !== 1) fail(`${H} ${g}: not exactly one map line`);
    }
    if (!plate.parts.some((p) => p.group === `row ${r.label} text`)) fail(`${H} row ${r.label}: no row letter`);
  }
  if (!plate.parts.some((p) => p.group === 'header text')) fail(`${H}: no header`);
  /* layout */
  const spec = plate.fps.filter((f) => !f.text);
  for (let i = 0; i < spec.length; i++) for (let j = i + 1; j < spec.length; j++) {
    const a = spec[i].b, b = spec[j].b;
    const dx = Math.max(0, Math.max(a[0], b[0]) - Math.min(a[1], b[1])), dy = Math.max(0, Math.max(a[2], b[2]) - Math.min(a[3], b[3]));
    if (Math.hypot(dx, dy) < CLEAR) fail(`${H} layout: ${spec[i].label} and ${spec[j].label} are ${fx(Math.hypot(dx, dy), 2)} mm apart (< ${CLEAR})`);
  }
  for (const f of plate.fps) {
    const [bx0, bx1, by0, by1] = plate.base;
    if (f.text ? (f.b[0] < bx0 || f.b[1] > bx1 || f.b[2] < by0 || f.b[3] > by1) : (f.b[0] < bx0 || f.b[1] > bx1 || f.b[2] < by0 - 1e-9 || (plate.outline && f.b[3] > by1))) fail(`${H} layout: ${f.label} is off the ${plate.outline ? 'plate' : 'spine'}`);
  }
  /* the measured footprints must be the emitted ones */
  for (const f of spec) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of plate.parts) if (p.group === f.label) { const b = bbox(p.P); x0 = Math.min(x0, b[0][0]); x1 = Math.max(x1, b[0][1]); y0 = Math.min(y0, b[1][0]); y1 = Math.max(y1, b[1][1]); }
    if (x0 < f.b[0] - 1.05 || x1 > f.b[1] + 1.05 || y1 > f.b[3] + 1.05 || (plate.outline && y0 < f.b[2] - 1.05)) fail(`${H} layout: ${f.label} is emitted outside its declared footprint (x ${fx(x0, 2)}..${fx(x1, 2)}, y ${fx(y0, 2)}..${fx(y1, 2)} against ${f.b.map((v) => fx(v, 2))})`);
  }
  const bb = bbox(all), size = bb.map(([a, b]) => b - a);
  const fits = [...size].sort((a, b) => a - b).every((v, i) => v <= [...BED].sort((a, b) => a - b)[i]);
  if (!fits) fail(`${H}: ${size.map((v) => fx(v, 1)).join(' x ')} mm does not fit the ${BED.join(' x ')} bed`);
  if (tris > CAP) fail(`${H}: ${tris} triangles exceeds EXPORT_TRI_CAP ${CAP}`);
  const union = unionVolume(all, bb[0][0], bb[0][1], bb[1][0], bb[1][1], 0.1);
  const bytes = 84 + tris * 50, ok = failures.length === before;
  console.log(`\n${H}${DRAFT ? ' (DRAFT — BONE at coarse detail, not for printing)' : ''}`);
  console.log(`  bounding box ${size.map((v) => fx(v, 1)).join(' x ')} mm (bed ASSUMED ${BED.join(' x ')}: ${fits ? 'fits' : 'DOES NOT FIT'})`);
  console.log(`  triangles ${tris} (${fx(100 * tris / CAP, 1)}% of EXPORT_TRI_CAP ${CAP}; ${bloomTris} from the shipped builder)   parts ${plate.parts.length}   closed components ${whole.components}`);
  console.log(`  STL ${bytes} bytes (${fx(bytes / 1048576, 2)} MiB)`);
  console.log(`  volume: divergence sum ${fx(gross, 0)} mm^3 (overlaps counted per part); union by z-ray winding at 0.1 mm ${fx(union, 0)} mm^3 -> ~${fx(union * PA12_SOLID, 1)} g at an ASSUMED ${PA12_SOLID * 1000} g/cm^3`);
  console.log('  MAP (row index | value | source | controls and constants | measured | x, y):');
  for (const r of plate.rows) {
    console.log(`  ${r.label} — ${r.what}`);
    for (const m of plate.map.filter((q) => q.row === r.label)) console.log(`    ${(m.row + m.index).padEnd(4)} | ${String(m.value)} | ${m.source} | ${m.note}${m.measured ? ' | ' + m.measured : ''} | x ${m.x}, y ${m.y}`);
  }
  if (!ok) { console.error(`  ${H}: SELF-CHECK FAILED — not written`); return null; }
  console.log(`  ${H} SELF-CHECK: PASS — every part closed, consistently wound and manifold on float32 (directed census), no degenerate triangle, every component outward, no edge shared between parts, one labelled specimen per ladder step, label claims hold, layout clear, bed and cap respected`);
  const buf = Buffer.alloc(bytes);
  buf.write(`${H} bloom print coupon v2 - tools/bloom-print-coupon-v2.mjs${DRAFT ? ' DRAFT' : ''}`, 0, 'ascii');
  buf.writeUInt32LE(tris, 80);
  let o = 84;
  for (let p = 0; p < total; p += 9) {
    const ux = all[p + 3] - all[p], uy = all[p + 4] - all[p + 1], uz = all[p + 5] - all[p + 2], vx = all[p + 6] - all[p], vy = all[p + 7] - all[p + 1], vz = all[p + 8] - all[p + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1;
    buf.writeFloatLE(nx / l, o); buf.writeFloatLE(ny / l, o + 4); buf.writeFloatLE(nz / l, o + 8); o += 12;
    for (let k = 0; k < 9; k++) { buf.writeFloatLE(all[p + k], o); o += 4; }
    buf.writeUInt16LE(0, o); o += 2;
  }
  const out = join(OUT_DIR, `bloom-print-coupon-v2${plate.id}${DRAFT ? '-DRAFT' : ''}.stl`);
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(out, buf);
  console.log(`  wrote ${out}`);
  return { tris, bytes, union, size };
}

/* =====================================================================
   run
   ===================================================================== */
console.log('BLOOM PRINT COUPON, SECOND SET (BPC2A / BPC2B / BPC2C)');
console.log(`constants read: MIN_FEATURE_MM ${MIN} · SHEET_THICKNESS_MM ${SHEET} · RIM_BEAD_RADIUS_MM ${G.RIM_BEAD_RADIUS_MM} · RIM_FLOOR_MM ${G.RIM_FLOOR_MM} · RIM_TAPER_MM ${G.RIM_TAPER_MM} · INFILL_HOLE_MM ${G.INFILL_HOLE_MM} · INFILL_WALL_MM ${G.INFILL_WALL_MM} · INFILL_FILLET_MM ${G.INFILL_FILLET_MM} · INFILL_DENSITY_RANGE [${G.INFILL_DENSITY_RANGE}] · ROOT_TAPER_REF_MM ${G.ROOT_TAPER_REF_MM} · FOOT_MIN_WIDTH_MM ${G.FOOT_MIN_WIDTH_MM} · STEM_DIAMETER_RANGE [${G.STEM_DIAMETER_RANGE}] · STEM_LENGTH_RANGE [${G.STEM_LENGTH_RANGE}] · TEXTURE_HEIGHT_RANGE [${G.TEXTURE_HEIGHT_RANGE}] · RIB_HEIGHT_RANGE [${G.RIB_HEIGHT_RANGE}] · BONE_PORE_RANGE [${G.BONE_PORE_RANGE}] · BONE2_NEST_MIN_MM ${G.BONE2_NEST_MIN_MM} · EXPORT_TRI_CAP ${CAP}`);
console.log(`registry DEFAULTS: petalLength ${DEFAULTS.petalLength} · petalWidth ${DEFAULTS.petalWidth} · sheetThickness ${DEFAULTS.sheetThickness} · petalCount ${DEFAULTS.petalCount} · textureHeight ${DEFAULTS.textureHeight} · ribHeight ${DEFAULTS.ribHeight} · infillDensity ${DEFAULTS.infillDensity} · infillRound ${DEFAULTS.infillRound}`);
const results = {};
if (PLATES.includes('A')) results.A = checkAndWrite(await plateA());
if (PLATES.includes('B')) results.B = checkAndWrite(plateB());
if (PLATES.includes('C')) results.C = checkAndWrite(plateC());
const done = Object.entries(results).filter(([, r]) => r);
if (done.length) {
  const T = done.reduce((a, [, r]) => a + r.tris, 0), By = done.reduce((a, [, r]) => a + r.bytes, 0), Vol = done.reduce((a, [, r]) => a + r.union, 0);
  console.log(`\nTOTAL over ${done.map(([k]) => 'BPC2' + k).join(', ')}: ${T} triangles, ${fx(By / 1048576, 2)} MiB, ${fx(Vol, 0)} mm^3, ~${fx(Vol * PA12_SOLID, 1)} g`);
}
if (failures.length) {
  console.error(`\nSELF-CHECK FAILED (${failures.length}):`); for (const f of failures.slice(0, 60)) console.error('  ' + f);
  process.exit(1);
}
