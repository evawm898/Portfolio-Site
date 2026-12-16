/* ===================================================================
   bloom-wall-thickness.mjs — HOW THICK IS THE SHEET, ACTUALLY? (session 33)

   THE GAP THIS FILLS. Nothing in this project has ever measured the emitted
   wall. The roll curvature floor (`ROLL_MIN_RADIUS_FACTOR`) is a CURVATURE
   argument — "a shell's inner offset inverts under half a thickness of
   radius" — and it has never been checked against the mesh that comes out.
   `thicknessProfile` reports the thickness a row was BUILT AT; that is the
   number handed to the offset, not the distance between the two skins that
   were offset. Those are the same only while the mid-surface is gentle.

   Margin buckling is the first deformation whose whole point is that the
   mid-surface is NOT gentle along u, and part 2 has to set its ranges
   against something. This is that something. It is the INPUT to a ruling,
   which is why it is built before the controls rather than after them.

   WHAT IT MEASURES. From the builder's own captured grid (`captureGrid`), the
   two skins are reconstructed as `mid +/- n * t/2` using the normal the
   builder EMITTED — never a normal recomputed here, which would make the
   instrument agree with itself by construction. Then, for every vertex of the
   top skin, the distance to the bottom skin's triangles, split in two:

     WALL   the nearest bottom triangle within `near` cells in both the row
            and column directions — the wall UNDER this point.
     SELF   the nearest bottom triangle OUTSIDE that neighbourhood — the sheet
            approaching ANOTHER PART OF ITSELF.

   Conflating those two reports a fold as a thinning; the discovery pass did
   exactly that for an afternoon before the split existed.

   WHAT IT DOES NOT COVER, in its own header rather than in a doc:
     - IT IS A MESH MEASUREMENT, NOT A SURFACE ONE. Vertex-to-facet on a
       curved sheet under-reads by the facets' own sagitta. Refining separates
       the two: shipped roll 330 reads 0.587 mm at 28 x 10, 0.697 at the
       shipped 56 x 10 and 1.177 at 168 x 60 — the roll floor is doing its job
       and the deficit is the mesh. Do not quote a single-resolution number as
       "the wall" without saying which grid it came from.
     - IT SAYS NOTHING ABOUT WHETHER THE SHAPE IS RIGHT. Both STL gates own
       watertightness and connectedness; neither can see a self-intersection
       (Q6), and neither can see this.
     - THE STATES BELOW ARE HAND-PICKED CORNERS, NOT THE MATRIX.
     - It reads ONE petal — the one grid `buildBloomInto` retains per
       descriptor — so it says nothing about petal-to-petal clearance.
     - EXCEPT ON A ROW MARKED `part: 'sepal'` (Eva's ruling R6, Oct 9,
       docs/bloom-sepal-discovery.md §6), which reads EVERY SEPAL the
       builder emitted (`built.sepals.built`, each with its own captured
       grid) and reports the worst. A sepal is the petal builder on a second
       ring with its own twins, so its sheet can approach itself where the
       petal's does not; until these rows existed nothing here measured it
       (the sepal twins at their extremes were measured by nothing on SELF).
       Like the petal rows it says nothing about sepal-to-petal clearance —
       that is the drawn angle limit's (SP8).

   THE FIVE ASSERTIONS ABORT THE RUN. A self-check that reports instead of
   failing is not a self-check — and a MEASUREMENT that reports instead of
   failing becomes folklore within two sessions, which is why V5 exists:
     V1 CALIBRATION — a flat build must read the declared thickness to within
        `CALIBRATION_EPS`. Zero curvature means zero faceting error, so a
        deviation above the arithmetic's own noise means the instrument is
        wrong and nothing else it prints is usable.
     V2 REACHABILITY — the buckled branch must be reachable AND must move the
        wall. A guarded branch that is dead satisfies every byte claim
        perfectly and means nothing; this is the vacuity guard.
     V3 THE GUARD — a build carrying the buckle keys at zero must be FLOAT-
        IDENTICAL (Object.is, so -0 is distinguished) to one where the keys
        are absent entirely.
     V4 THE NORMAL — the BUCKLE'S OWN contribution to the deficit, each state
        against the same state with the buckle removed, must sit within
        `WALL_TOLERANCE` on every state the grid can RESOLVE. This is session
        31's actual claim: the skins are offset along the SURFACE normal
        rather than the cross-section's. `--negative-control` reverts that one
        line and requires this to fire. States below `ROWS_PER_CYCLE_MIN` rows
        per cycle are reported, not asserted — a deficit there is the row
        count, and this session ships no control that can reach one.

     V5 SELF-APPROACH — no state may bring the sheet within `MIN_FEATURE_MM`
        of another part of itself, except the pre-existing failures declared
        individually in `SELF_XFAIL` and measured on `main` at 2a97e96 (and,
        for the SEPAL rows, on `main` at 2e096bf the day those rows existed). Those
        MUST fail; one that starts passing is a loud failure, not a bonus.

   RUN:  node tools/bloom-wall-thickness.mjs [--controls]
         node tools/bloom-wall-thickness.mjs --negative-control
   =================================================================== */

import fs from 'node:fs';
import { flushAndExit } from './bloom-exit.mjs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const IS_MAIN = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);

/* V1's bar. A flat sheet has no curvature, so it has no facet sagitta and no
   wedging: the two skins are exactly `thickness` apart and the measurement
   must say so. This is the ARITHMETIC's own floor, not a tolerance for
   geometry — the run reads 4.7e-15 mm off, which is the point-to-triangle
   distance's rounding and nothing else. Anything a real defect could produce
   is many orders above it. */
export const CALIBRATION_EPS = 1e-12;

/* V4's bar, and it is on the BUCKLE'S OWN CONTRIBUTION — each buckled state
   against the same state with the buckle removed, never against the flat
   build. Without that per-state control the assertion reads cup's and curl's
   deficits as the buckle's: `buckle over cup 1.2 + curl 180` measures 0.709
   mm low, of which the buckle owns 0.00X. Same defect as measuring a wall and
   a self-approach in one number.
   The value is set from the run's own separation rather than from taste: with
   the surface normal the strongest resolvable state contributes 0.048 mm, and
   `--negative-control`'s `cross-section-normal` mutant is what proves the bar
   sits below where that line lands when session 33 is undone. */
export const WALL_TOLERANCE = 0.12;

/* V4 applies only where the grid can REPRESENT the wave. Below this many rows
   per cycle the emitted polyline is not the law's curve, so a deficit there is
   the row count and asserting against it would be measuring the mesh. Those
   states are REPORTED, with the reason, rather than folded into a tolerance
   wide enough to admit them — that is how a bar stops meaning anything. */
export const ROWS_PER_CYCLE_MIN = 8;

/* ---------------------------------------------------------------- geometry */

/* Point-to-triangle distance (Ericson's region test). Exact, no tolerance. */
function ptTri(p, a, b, c) {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const d1 = ab[0] * ap[0] + ab[1] * ap[1] + ab[2] * ap[2];
  const d2 = ac[0] * ap[0] + ac[1] * ap[1] + ac[2] * ap[2];
  if (d1 <= 0 && d2 <= 0) return Math.hypot(ap[0], ap[1], ap[2]);
  const bp = [p[0] - b[0], p[1] - b[1], p[2] - b[2]];
  const d3 = ab[0] * bp[0] + ab[1] * bp[1] + ab[2] * bp[2];
  const d4 = ac[0] * bp[0] + ac[1] * bp[1] + ac[2] * bp[2];
  if (d3 >= 0 && d4 <= d3) return Math.hypot(bp[0], bp[1], bp[2]);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const t = d1 / (d1 - d3);
    return Math.hypot(p[0] - (a[0] + ab[0] * t), p[1] - (a[1] + ab[1] * t), p[2] - (a[2] + ab[2] * t));
  }
  const cp = [p[0] - c[0], p[1] - c[1], p[2] - c[2]];
  const d5 = ab[0] * cp[0] + ab[1] * cp[1] + ab[2] * cp[2];
  const d6 = ac[0] * cp[0] + ac[1] * cp[1] + ac[2] * cp[2];
  if (d6 >= 0 && d5 <= d6) return Math.hypot(cp[0], cp[1], cp[2]);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const t = d2 / (d2 - d6);
    return Math.hypot(p[0] - (a[0] + ac[0] * t), p[1] - (a[1] + ac[1] * t), p[2] - (a[2] + ac[2] * t));
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const t = (d4 - d3) / ((d4 - d3) + (d5 - d6));
    return Math.hypot(p[0] - (b[0] + (c[0] - b[0]) * t), p[1] - (b[1] + (c[1] - b[1]) * t), p[2] - (b[2] + (c[2] - b[2]) * t));
  }
  const den = 1 / (va + vb + vc), v1 = vb * den, w1 = vc * den;
  return Math.hypot(p[0] - (a[0] + ab[0] * v1 + ac[0] * w1),
                    p[1] - (a[1] + ab[1] * v1 + ac[1] * w1),
                    p[2] - (a[2] + ab[2] * v1 + ac[2] * w1));
}

/* THE MEASUREMENT. `grid` is buildPetalInto's captured panels; `footRows` is
   how many rows at the head of each panel are the FOOT, which is never QUERIED
   (its wall is the hub's question) and, since the gate-hygiene session, is a
   SELF TARGET — see "THE FOOT IS A SELF TARGET" below. Returns the two numbers
   and where each was found. */
/* `nibFromU` — THE ONE PLACE THIS INSTRUMENT'S MODEL IS DECLARED INADEQUATE
   (the apex-nib session), and it is a carve-out, so it is stated at length.

   WHAT THIS FUNCTION MODELS is two flat skins offset +-t/2 from the captured
   MID-SURFACE grid. That has been an approximation at every margin since the
   edge profile shipped (#278): the emitted solid closes its rim with a
   half-round BEAD, not with two skins meeting at a cliff. The approximation
   costs nothing while the margins are far apart, and it breaks down exactly
   where they are not.

   THE APEX NIB CONVERGES THE BLADE TO A 0.10 mm MINI-FACE, so above the law's
   own crossing of the print floor the two margins are closer together than
   the sheet is thick — 0.10 mm across a 1.20 mm sheet at the very tip — and
   the two reconstructed skins therefore approach each other THERE BY
   CONSTRUCTION, at every setting, on every petal. Measured on this tree
   before the exclusion existed: five states reported a NEW self-approach and
   four a normal-offset cost, and **every one of them sat at u = 1.00**, the
   mini-face itself.

   WHAT SAYS IT IS THE MODEL AND NOT THE SOLID: the census — which reads the
   REAL emitted triangles, bead and all — reads **exactly 0 within-shell
   pairs** on those same buckled states, on this tree. The approach is between
   two surfaces the exporter never emits.

   SO THE EXCLUSION IS NAMED, NOT WIDENED (ST9's remedy, one instrument
   later): a pair is skipped only when BOTH of its points lie above the
   crossing the nib declares. A point below it measured against a nib triangle
   is KEPT — a blade folding back onto its own tip is exactly what V5 is for.
   WHAT IS GIVEN UP is any approach that lives entirely inside the last
   half-millimetre of blade; X1/X2 own that region, and `APEX NIB:` rows run
   in both STL gates. Null on a tree with no nib, where every line below is
   what it was, to the bit. */
/* IT READS THE MATERIAL MASK, AND THAT IS WHAT MAKES IT MEAN ANYTHING ON AN
   INFILLED BLADE (the Voronoi infill, S3). A lattice sample the emitter drew
   no skin for — a hole — carries `material[j] === false`, and it is ABSENT
   from this measurement on BOTH sides: it is not asked "how thick is the wall
   under me" (there is no wall under a hole, and the answer would be the
   declared sheet, which is a 1.2 mm reading at a place with no material at
   all) and it contributes no triangle for anything else to measure against.

   WITHOUT THE MASK V5 WOULD BE GREEN ON EVERY INFILLED ROW FOR THE WRONG
   REASON — the fifth durable rule, in the clause the whole feature turns on:
   the subject would be "the rectangle of lattice stations", which the holes
   are in, so the clause would report a perfect sheet across a hole and could
   not fail. The mask is PRESENT ON EVERY CAPTURED ROW (`emitPanel` writes a
   shared frozen all-true row), so a missing mask is a builder that did not
   write one rather than a default this reads as solid — and it REFUSES rather
   than assuming, because assuming is the trap.

   A QUAD IS MATERIAL ONLY IF ALL FOUR OF ITS CORNERS ARE. A quad with one
   corner in a hole straddles the rim and is not a piece of sheet; counting it
   would put a triangle through the hole it is beside. */
/* THE FOOT IS A SELF TARGET, AND ONLY THAT (the gate-hygiene session, Oct 6).
   `measureWall` used to drop the foot rows outright (`r.row >= footRows`), so
   neither measure could see the foot at all — and the one fold this project has
   measured into a foot is the class `self` exists for: block 44's composed state
   (3 whorls x curl 180 x innerCurl 360) coils every inner petal's TIP into ITS
   OWN FOOT, 1,968 census pairs, while `self-every` read a clearing 1.222 mm.
   The fifth durable rule — a subject that excludes the failure it doubts.
   So the foot rows now contribute BOTTOM-SKIN TRIANGLES to the SELF branch and
   nothing else:
     - a foot row is NEVER A QUERY. The foot lies on the hub; "how thick is the
       wall under me" there is the hub's question, and the foot's own top skin
       against the blade's underside at the seam's inside angle is the kink, not
       an approach.
     - a foot triangle inside the `near` window of a query is IGNORED rather than
       counted as WALL. That window is the foot-to-blade seam's own
       neighbourhood: the blade's first rows sit against the foot by
       construction, and counting the seam quads as wall reads the KINK as a
       thinning (measured: the default's wall 1.2000 -> 1.1976, tilt 120
       1.2000 -> 0.8432 with the foot as a wall target). Ignoring them keeps
       `wall` the number it was, by construction: its subject is unchanged.
     - a foot triangle OUTSIDE the window is a self target like any other.
   Measured on the shipped tree when this landed: `self-every` on the composed
   state 1.222 -> 0.199 mm at u 0.856 (an inner whorl); `petalSpineCurl` 360
   alone 1.230 -> 0.676 at u 0.932; tilt 105 and 120 (blade lying back over its
   foot) UNMOVED at 1.2377, so the seam window does what it says.
   `footTargets: false` is the old instrument, kept ONLY so the combination
   gate's control can plant "the foot is dropped again" and require the
   composed triple's declared cells to go red (their CG2 leg). */
export function measureWall(grid, { footRows = 3, near = 2, nibFromU = null, footTargets = true } = {}) {
  const rows = grid.flatMap((pan) => pan.rows).filter((r) => footTargets || r.row >= footRows);
  const isFoot = (i) => rows[i].row < footRows;
  const bladeRows = rows.filter((r) => r.row >= footRows);
  if (bladeRows.length < 2) throw new Error('measureWall: fewer than two blade rows captured — nothing to measure');
  for (const r of rows) {
    if (!Array.isArray(r.material) || r.material.length !== r.v.length) {
      /* NOT "because it would go green" — measured, it would not: both numbers
         below are minima over material points against material quads, so an
         all-material mask only ADDS points and targets and a minimum can only
         fall. What it destroys is the SUBJECT (a wall asserted where there is
         no sheet) and the `self` figure (an approach to phantom skin: 0.6586
         mm against the truth's 0.6925 on `petalRoll` 330). Refusing is right
         either way; the message says which. */
      throw new Error(`measureWall: row ${r.row} carries no material mask — the builder must write one on every captured row, and reading its absence as "all material" would measure a 1.20 mm wall AT A HOLE and take \`self\` against skin that is not there`);
    }
  }
  const NVc = rows[0].v.length;
  const mat = (i, j) => rows[i].material[j];
  const skin = (sign) => rows.map((r) => r.mid.map((P, j) => [
    P[0] + sign * r.normal[j][0] * r.thickness / 2,
    P[1] + sign * r.normal[j][1] * r.thickness / 2,
    P[2] + sign * r.normal[j][2] * r.thickness / 2]));
  const T = skin(+1), B = skin(-1);
  /* Bottom-skin triangles TAGGED with the cell they came from, which is what
     lets "the wall under this point" and "another part of this sheet" be told
     apart at all. */
  /* THE REGION IS THE NIB AND EXACTLY THE NIB — `u >= nibFromU`, the station
     the BUILDER's own `tipCap.apex` says the law was cut at, and nothing
     else. Above it the two margins of the blade converge to a 0.10 mm
     mini-face BY DESIGN, so the two skins meet there because that is what a
     tip is; below it the outline is the law and the two-skin model handles it
     exactly as it always did. Both the POINT and its PARTNER are excluded,
     because a point below the nib can pair with a skin point inside it.

     IT WAS WIDER AND THAT WAS A DEFECT, CAUGHT BY CI AND WORTH THE WHOLE
     COMMENT. The first cut excluded the last SHEET THICKNESS of blade — a
     length derived from a length, which is the right instinct and the wrong
     length: at the shipped 1.2 mm sheet on a 35 mm blade that is `u >=
     0.9657`, while the nib on `petalTipShape 3.00` begins at **u 0.99943**.
     Thirty-five times too wide, and what sat in the gap was §18a's own
     recorded hazard: `petalCup 1.2 x petalTipShape 3.00` reads **0.8315 mm at
     u 0.9858 on the base tree**, and under the wide exclusion this instrument
     reported **1.5999 mm** — so five declared `COMBINATION_XFAIL` cells came
     back CLEARED and the gate said the apex nib had FIXED them. It had not:
     excluding the nib alone, the same state reads **0.7543 mm at u 0.9850**,
     the same site, slightly WORSE. A clause that carves out a subject the
     failure it doubts is not in cannot fail — the fifth durable rule — and
     this is that at the scale of a whole gate. CG2's "a declared hazard that
     starts passing TRIPS the gate rather than passing silently" is what
     caught it.
     BOTH MEASURES: a converging tip's normals are not parallel, so the
     reconstructed WALL there is under `t` for the same reason, at the same
     stations. */
  const onNib = (i) => nibFromU !== null && rows[i].u >= nibFromU;
  const tris = [];
  for (let i = 0; i < B.length - 1; i++) {
    for (let j = 0; j < NVc - 1; j++) {
      if (!(mat(i, j) && mat(i, j + 1) && mat(i + 1, j) && mat(i + 1, j + 1))) continue;
      tris.push([B[i][j], B[i][j + 1], B[i + 1][j + 1], i, j]);
      tris.push([B[i][j], B[i + 1][j + 1], B[i + 1][j], i, j]);
    }
  }
  if (!tris.length) throw new Error('measureWall: the material mask leaves no quad at all — there is nothing to measure against');
  let wall = Infinity, wallAt = null, self = Infinity, selfAt = null;
  let skipped = 0, asked = 0;
  for (let i = 0; i < T.length; i++) {
    for (let j = 0; j < NVc; j++) {
      if (isFoot(i)) continue;                      // the foot is a target, never a query — see above
      if (!mat(i, j)) { skipped++; continue; }
      asked++;
      let dn = Infinity, df = Infinity;
      for (const tr of tris) {
        const d = ptTri(T[i][j], tr[0], tr[1], tr[2]);
        if (Math.abs(tr[3] - i) <= near && Math.abs(tr[4] - j) <= near) { if (!isFoot(tr[3]) && d < dn) dn = d; }
        else if (onNib(tr[3])) { /* the partner is inside the nib's wedge — see nibFromU */ }
        else if (d < df) df = d;
      }
      if (onNib(i)) continue;                       // the nib's wedge — see nibFromU
      if (dn < wall) { wall = dn; wallAt = [rows[i].u, rows[i].v[j]]; }
      if (df < self) { self = df; selfAt = [rows[i].u, rows[i].v[j]]; }
    }
  }
  return { wall, wallAt, self, selfAt, declared: bladeRows[0].thickness, rows: bladeRows.length, columns: NVc, holes: skipped, samples: asked, footTargets };
}

/* ------------------------------------------------------------ curvature */

/* PRINCIPAL CURVATURE OF THE EMITTED MID-SURFACE (session 34).

   WHY THIS AND NOT THE CLOSED FORM. The clamp bounds `A*h*(2 pi f / L)^2` —
   the curvature of ONE term in ONE direction. Two things it cannot see, both
   measured rather than argued:
     - the ACROSS-WIDTH curvature, where the falloff exponent acts. At the
       margin the |v|^p envelope is exactly 1 whatever p is, so p is invisible
       to the along-margin bound, while `d2w/da2` there is `A*p*(p-1)/h` —
       2, 6 and 30 at p = 2, 3 and 6.
     - curvature the cup, the roll and the spine have ALREADY SPENT. A
       displacement field composes with the surface it is added to; the bound
       is evaluated on the field alone.
   So the quantity that could be sufficient is the largest principal curvature
   of the surface that actually came out, and this measures it.

   HOW. At each interior grid point, the neighbours within `half` cells are
   expressed in a local frame built on the EMITTED normal, and a quadratic
   `n = a t1^2 + b t1 t2 + c t2^2` is least-squares fitted. The shape
   operator's eigenvalues are the principal curvatures; the reported number is
   the largest absolute one, as a RADIUS so it compares directly against the
   roll floor. Reading the emitted normal rather than recomputing one is the
   same discipline the wall measurement follows.

   WHAT IT DOES NOT COVER: it is a discrete estimate on a 56 x 10 grid, so it
   under-resolves exactly where the mesh does; the tip cap and the foot are
   excluded because their rows are a different surface. Compare readings at
   one grid, never across grids. */
export function measureCurvature(grid, { footRows = 3, half = 2, uMin = 0.15, uMax = 0.92 } = {}) {
  const rows = grid.flatMap((pan) => pan.rows).filter((r) => r.row >= footRows && r.u >= uMin && r.u <= uMax);
  if (rows.length < 2 * half + 1) return { kMax: 0, radiusMm: Infinity, at: null };
  const NVc = rows[0].v.length;
  let kMax = 0, at = null;
  for (let i = half; i < rows.length - half; i++) {
    for (let j = half; j < NVc - half; j++) {
      const P = rows[i].mid[j], N = rows[i].normal[j];
      /* A tangent frame on the emitted normal. Any t1 perpendicular to N will
         do — the eigenvalues do not depend on which. */
      const seed = Math.abs(N[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
      let t1 = [seed[1] * N[2] - seed[2] * N[1], seed[2] * N[0] - seed[0] * N[2], seed[0] * N[1] - seed[1] * N[0]];
      const L1 = Math.hypot(...t1); if (!(L1 > 1e-12)) continue;
      t1 = t1.map((x) => x / L1);
      const t2 = [N[1] * t1[2] - N[2] * t1[1], N[2] * t1[0] - N[0] * t1[2], N[0] * t1[1] - N[1] * t1[0]];
      /* Normal equations for the three quadratic coefficients. */
      const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], rhs = [0, 0, 0];
      let n = 0;
      for (let di = -half; di <= half; di++) {
        for (let dj = -half; dj <= half; dj++) {
          if (di === 0 && dj === 0) continue;
          const Q = rows[i + di].mid[j + dj];
          const d = [Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]];
          const x = d[0] * t1[0] + d[1] * t1[1] + d[2] * t1[2];
          const y = d[0] * t2[0] + d[1] * t2[1] + d[2] * t2[2];
          const z = d[0] * N[0] + d[1] * N[1] + d[2] * N[2];
          const b = [x * x, x * y, y * y];
          for (let a = 0; a < 3; a++) { for (let c = 0; c < 3; c++) M[a][c] += b[a] * b[c]; rhs[a] += b[a] * z; }
          n++;
        }
      }
      if (n < 5) continue;
      /* 3x3 solve by Cramer; a singular neighbourhood is skipped rather than
         reported as flat, which would be a passing number for a failed fit. */
      const det = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1])
                       - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0])
                       + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
      const D = det(M);
      if (!(Math.abs(D) > 1e-18)) continue;
      const sub = (k) => det(M.map((r2, a) => r2.map((v2, c) => (c === k ? rhs[a] : v2))));
      const A2 = sub(0) / D, B2 = sub(1) / D, C2 = sub(2) / D;
      /* Shape operator [[2A, B],[B, 2C]] — eigenvalues in closed form. */
      const tr = 2 * A2 + 2 * C2, dt = 4 * A2 * C2 - B2 * B2;
      const disc = Math.max(0, (tr * tr) / 4 - dt);
      const k1 = tr / 2 + Math.sqrt(disc), k2 = tr / 2 - Math.sqrt(disc);
      const k = Math.max(Math.abs(k1), Math.abs(k2));
      if (k > kMax) { kMax = k; at = [rows[i].u, rows[i].v[j]]; }
    }
  }
  return { kMax, radiusMm: kMax > 0 ? 1 / kMax : Infinity, at };
}

/* V5's BAR AND ITS PRE-EXISTING FAILURES (session 34, Eva's ruling).

   THE BAR IS `MIN_FEATURE_MM`, THE MINIMUM PRINTABLE GAP. SELF is a distance
   between two parts of one sheet; below the minimum feature the slicer fuses
   them or the gap never forms. It is the project's own constant applied to a
   GAP rather than to a wall, and it is imported, never restated.

   WHAT THE INSTRUMENT CANNOT RESOLVE, said here rather than discovered later:
   a FLAT build reads SELF ~1.25 mm, because the nearest bottom triangle
   outside the +/-2-cell neighbourhood is already about a thickness away. So
   the bar sits 0.25 mm under the flat floor and the measurement is coarse in
   between. `cup-max` passes at 1.031 — 3% of headroom, and worth watching.

   THE xfail LIST IS MEASURED ON `main` AT 2a97e96, NOT ON THIS BRANCH (Eva's
   ruling), so it is provably pre-existing rather than accidentally inclusive
   of something this session introduced. Named INDIVIDUALLY — never a range,
   never a wildcard — so a new self-approach reddens immediately while these
   do not, and so a later fix TRIPS the gate rather than passing silently.
   Measured 2026-09-08, `main` first then this branch:
       roll-max          0.564 -> 0.659
       form-max          0.037 -> 0.010
       buckle-on-form    0.583 -> 0.299
   No state that passes on `main` fails here, which is the claim that makes
   this list honest rather than convenient.

   AND THE MAGNITUDE IS GATED (#213, closed — docs/bloom-xfail-magnitudes.md).
   `selfMm` is the self-approach the instrument read on THIS tree, EXPORT
   mode, the shipped 56x10 grid, and V5 requires the row to still read it to
   within SELF_XFAIL_TOLERANCE_MM in BOTH directions: half a unit in the third
   decimal, the precision this instrument prints and the list records — the
   record's own rounding, never a printability argument (the bar for THAT is
   MIN_FEATURE_MM, above). Before this the figures in the strings were a
   comment: measured 2026-09-17 on main at 7ebfb7f, `form-max` read 0.042
   where the string said 0.010 and `buckle-on-form` 0.254 where it said
   0.299 — one better, one WORSE, both silent. The history is kept in each
   note so the drift is legible. */
export const SELF_XFAIL_TOLERANCE_MM = 5e-4;
export const SELF_XFAIL = Object.freeze({
  'roll-max': { selfMm: 0.658, note: 'petalRoll 330 folds the blade into a near-closed quill: 0.564 mm on main at 2a97e96, 0.659 at session 34, still 0.659 on main at 7ebfb7f (2026-09-17), and 0.658 on the APEX NIB tree — the worst site is at u 0.21, nowhere near the tip, so the 0.001 mm is the nib\'s reparameterisation moving every station rather than anything at the apex. Pre-existing, recorded as found-in-passing by session 33, its own session.' },
  'form-max': { selfMm: 0.008, note: 'every form control at maximum: 0.037 mm on main at 2a97e96, 0.010 at session 34, 0.042 on main at 7ebfb7f (2026-09-17 — IMPROVED since the string was written and nobody had re-recorded it), and 0.008 on the APEX NIB tree — WORSE, at the SAME site (u 0.11, v 1.00), which is the base of the blade and not the apex: the nib shortens the drawn blade, so every station moves and a near-contact this tight moves with them. DIVERGING under refinement — a genuine near-self-contact on a reachable shipped state. Pre-existing, session 33 found it, its own session.' },
  'curl-max': { selfMm: 0.676, note: 'petalSpineCurl 360 ALONE: the tip coils back onto its own FOOT (worst site u 0.93). 1.230 mm (clear) while measureWall dropped the foot rows, 0.676 once the foot is a SELF target (gate-hygiene session, Oct 6) — the instrument stopped being blind, nothing in the geometry moved. The same state is the census fold `petalSpineCurl max (360)` in SELF_INTERSECTION_XFAIL (pairs and depth, in the browser); this is the approach, in Node. Added as its own row on Eva\'s ruling so the single-control fact is not declared only under the ten combination-gate cells that reach it at their other axes\' defaults.' },
  'buckle-on-form': { selfMm: 0.4186, note: '0.300 -> 0.4186 on the SPINE-CUP-FOLD tree (IMPROVED: cup 1.2 holds the curl-180 spine at the fold limit, 10.20 mm against the 11.14 asked, so the coil opens; docs/bloom-spine-cup-fold-outcome.md). Before: the composition — a buckle over cup 1.2 and curl 180: 0.583 mm on main at 2a97e96 (where the field exists with no controls), 0.299 at session 34, 0.254 on main at 7ebfb7f (2026-09-17 — WORSE since the string was written and nobody had re-recorded it: a finding, docs/bloom-xfail-magnitudes.md), and 0.300 on the APEX NIB tree — IMPROVED, at the same site (u 0.29, v 1.00), the same reparameterisation moving every station. This is the row that established self-approach as the hazard; it fails on main WITHOUT session 34\'s controls, so it is pre-existing too.' },
  /* THE SEPAL ROWS' OWN FINDINGS (R6, Oct 9). Found the day the sepal rows
     existed, by an instrument that had never read a sepal; NOT fixed and NOT
     tuned around — each is a question for Eva (docs/bloom-sepal-discovery.md
     §9). Declared so V5 stays a gate: a new sepal self-approach reddens at
     once, and one of these starting to pass trips it. */
  /* `sepal-roll-max` CAME OFF (Eva's §9.1, Oct 9): the sepal roll is bounded at
     -180..180 (SEPAL_TWIN_BOUNDS), where roll alone reads 1.128 / 1.136 mm — it
     was 0.876 at 330. `sepal-form-max` STAYS DECLARED by Eva's ruling on §9.2 (roll only;
     the all-max state cannot be cleared by trimming one or two ranges —
     docs/bloom-sepal-discovery.md §10.3 has the measured cuts) and is
     re-recorded at the narrowed roll. */
  'sepal-form-max': { selfMm: 0.003, note: '(RE-RECORDED by the SEPAL OWN-SIZE session, Oct 13 — docs/bloom-sepal-own-size-outcome.md: the angle limit\'s root exclusion became a LENGTH (the petals\' root blend in mm) instead of a fraction of the sepal\'s own length, and on this all-max sepal the drawn limit moved, so the built angle and the station the contact sits on moved with it: 0.001 -> 0.003 mm, an IMPROVEMENT, the wall 0.002 -> 0.014. Still declared.) every sepal form twin at its maximum (cup 1.2, roll 180 — the narrowed sepal max, §9.1 — twist 180, curl 360, cup gradient 1.2): 0.001 mm, wall 0.002 (it read 0.003 / 0.013 at roll 330: the narrowing does not help this state, it moves the contact). The sepal\'s own copy of the petal\'s `form-max` (0.008). KEPT DECLARED by Eva\'s ruling (Oct 9, on §9.2): no one- or two-range trim clears it (only two PAIRS of the five maxima clear together and no triple does), and the three-, four- and five-range cuts that would are 75-90% of the travel they touch — docs/bloom-sepal-discovery.md §10.3.' },
  'sepal-reflexed': { selfMm: 0.804, note: 'sepalAngle -90 (reflexed straight down), every twin at its default: 0.804 mm — the DESCENDING-SEAM fold the census declares on `SEPALS: angle min (-90)` (50 pairs / 0.3225 mm), seen here as an approach. The census onset on the shipped sepal is -67 deg (docs/bloom-sepal-discovery.md §7.3). The seam owner\'s, unscheduled; found by R6\'s coverage on Oct 9, a question for Eva, not fixed.' },
});
for (const [id, e] of Object.entries(SELF_XFAIL)) {
  if (!e || !(Number.isFinite(e.selfMm) && e.selfMm >= 0)) throw new Error(`SELF_XFAIL: "${id}" declares no self-approach in mm (${JSON.stringify(e)}) — an entry is {selfMm[, note]}, and a declaration without a number is a label`);
}

/* ------------------------------------------------------------------ states */

/* Hand-picked corners, each with what it is here to say. `holds` predeclares
   whether the wall must come back at declared (a flat sheet has no curvature
   to lose anything to); `buckled` marks the rows the reachability assertion
   reads. Shipped form controls are carried as CONTROLS — a buckle number with
   nothing beside it is not a measurement, and these are what say whether a
   given deficit is new or is the mesh resolution the project already ships. */
export const STATES = [
  { id: 'flat',            label: 'flat — the shipping default',  set: {}, holds: true },
  { id: 'cup-max',         label: 'SHIPPED cup 1.2',              set: { petalCup: 1.2 } },
  { id: 'roll-max',        label: 'SHIPPED roll 330',             set: { petalRoll: 330 } },
  { id: 'twist-max',       label: 'SHIPPED twist 180',            set: { petalTwist: 180 } },
  /* CURL 360 ALONE (Eva's ruling, gate-hygiene session, Oct 6). Once
     `measureWall` took the foot rows as SELF targets, this single control
     read 0.676 mm — a tip coiling onto its own foot, the census's
     `petalSpineCurl max (360)` fold seen as an approach — and the only
     places that number was declared were TEN combination-gate cells, each a
     pair or triple whose other axes sit at their defaults. A single-control
     fact filed under pair causes that are not true, which a later trim of
     the shortlist would delete by accident. This row is its single-control
     guard; the ten cells are annotated to point here. An INSTRUMENT row:
     not in `buildMatrix()`, so no frozen phase is owed. */
  { id: 'curl-max',        label: 'SHIPPED curl 360',             set: { petalSpineCurl: 360 } },
  { id: 'form-max',        label: 'SHIPPED all form at maximum',
    set: { petalCup: 1.2, petalRoll: 330, petalTwist: 180, petalSpineCurl: 360, petalCupGradient: 1.2 } },
  /* THE SEPAL ROWS (R6). Each reads the SEPAL's grid, never the petal's, and
     carries `sepalCount` 5 — the defaults bar's shipped whorl — so the only
     thing that differs from the sepal row's own control is the twin it names.
     The twins mirror the petal rows above, which is what lets a reader set a
     sepal figure beside the petal's for the same control. INSTRUMENT rows: not
     in `buildMatrix()` beyond what block 35 already holds, so no frozen phase
     is owed. */
  { id: 'sepal-shipped',   label: 'SEPAL the shipped whorl (5, size 0.60)', part: 'sepal', set: { sepalCount: 5 } },
  { id: 'sepal-size-min',  label: 'SEPAL size min (0.20)',      part: 'sepal', set: { sepalCount: 5, sepalScale: 0.2 } },
  { id: 'sepal-cup-max',   label: 'SEPAL cup 1.2',              part: 'sepal', set: { sepalCount: 5, sepalCup: 1.2 } },
  /* AT THE SEPAL'S OWN ROLL BOUNDS (Eva's §9.1, Oct 9): -180..180, typed here
     and held to the geometry's SEPAL_TWIN_BOUNDS by V0 in `verify()`, so a bound
     that moves reddens this instrument until the rows follow it. The max row was
     330 and an xfail at 0.876 mm; at 180 it reads 1.128 and must clear, the min
     row -180 reads 1.136. */
  { id: 'sepal-roll-max',  label: 'SEPAL roll at its max (180)', part: 'sepal', set: { sepalCount: 5, sepalRoll: 180 } },
  { id: 'sepal-roll-min',  label: 'SEPAL roll at its min (-180)', part: 'sepal', set: { sepalCount: 5, sepalRoll: -180 } },
  { id: 'sepal-twist-max', label: 'SEPAL twist 180',            part: 'sepal', set: { sepalCount: 5, sepalTwist: 180 } },
  { id: 'sepal-curl-max',  label: 'SEPAL curl 360',             part: 'sepal', set: { sepalCount: 5, sepalSpineCurl: 360 } },
  { id: 'sepal-form-max',  label: 'SEPAL all form at maximum',  part: 'sepal',
    set: { sepalCount: 5, sepalCup: 1.2, sepalRoll: 180, sepalTwist: 180, sepalSpineCurl: 360, sepalCupGradient: 1.2 } },
  { id: 'sepal-reflexed',  label: 'SEPAL angle -90 (reflexed)', part: 'sepal', set: { sepalCount: 5, sepalAngle: -90 } },
  { id: 'buckle-gentle',   label: 'buckle A=0.10 x half-width · f=2', set: { buckleAmp: 0.10, buckleFreq: 2 }, buckled: true },
  { id: 'buckle-mid',      label: 'buckle A=0.20 x half-width · f=3', set: { buckleAmp: 0.20, buckleFreq: 3 }, buckled: true },
  { id: 'buckle-strong',   label: 'buckle A=0.30 x half-width · f=3', set: { buckleAmp: 0.30, buckleFreq: 3 }, buckled: true },
  { id: 'buckle-env2',     label: 'buckle A=0.30 · f=3 · p=2',        set: { buckleAmp: 0.30, buckleFreq: 3, buckleEnv: 2 }, buckled: true },
  { id: 'buckle-env6',     label: 'buckle A=0.30 · f=3 · p=6',        set: { buckleAmp: 0.30, buckleFreq: 3, buckleEnv: 6 }, buckled: true,
    /* XFAIL SINCE THE APEX NIB, AND IT IS THE LATTICE RATHER THAN THE SHEET —
       measured on both trees, at the SAME site (u 0.98, |v| 0.56), by an
       instrument that knows nothing about the nib.

       It was the worst asserted state before this change and already close:
       **0.108 mm of the buckle's own wall cost against a 0.12 mm bar** on a
       worktree of `2464d50`. Here it reads **0.142** — +0.034, 18% past the
       bar, where it had 10% of headroom.

       THE MECHANISM IS THE ARC'S SIX ROWS, MEASURED AND NOT INFERRED. The nib
       asks `ladderDemand()` for `APEX_ARC_ROWS` stations across an arc that is
       0.05 mm long, and the ladder has 56 rows to give, so the stations just
       BELOW the nib move apart. On this exact state, the two gaps bracketing
       u 0.98 read **0.4191 and 0.3338 mm on the base tree and 0.5715 and
       0.5670 mm here** — 1.4x and 1.7x coarser — while the arc's own six sit
       0.0073 to 0.0088 mm apart. `trueNormalRows` builds the buckled normal as
       a cross product against the NEIGHBOURING ROWS, so it is a LATTICE
       quantity (session 33 measured it 54.74 degrees off the cross-section
       normal at amp 0.5 / freq 3, which is why it exists at all): coarser rows
       give a worse normal and the reconstructed wall thins with it.

       SO IT IS SESSION 32'S OWN APEX/BUCKLE TRADE ARRIVING IN A SECOND
       INSTRUMENT, and it is REPORTED rather than tuned around either way —
       the bar is not widened (#213: an unenforced number becomes folklore
       within two sessions) and `APEX_ARC_ROWS` is not trimmed to make a gate
       green, which would be tuning the geometry to the instrument. WHAT WOULD
       SETTLE IT is a refinement pair on this state, which this instrument has
       no mode for and which the `buckle-on-form` row above got by hand: if the
       deficit RECOVERS at a denser lattice it is the mesh, as the row gaps
       above say it should be, and if it DIVERGES it is geometry. Scheduled in
       docs/bloom-apex-nib-outcome.md, not taken here.
       THE RUN FAILS HARD IF IT STARTS PASSING, and its magnitude is gated
       (#213) exactly as the composition row's is. */
    xfail: { ownDeficitMm: 0.142,
      note: 'the apex arc\'s six stations coarsen the rows just below the nib (0.4191/0.3338 mm on the base tree at u 0.98 against 0.5715/0.5670 here), and the buckled normal is a cross product against the NEIGHBOURING rows \u2014 so this is the lattice, at the state that was already the worst asserted one at 0.108 mm against a 0.12 bar. Site unmoved at (u 0.98, |v| 0.56). A refinement pair would settle mesh against geometry and is scheduled, not taken.' } },
  { id: 'buckle-f7',       label: 'buckle A=0.20 · f=7 (the frequency ceiling)', set: { buckleAmp: 0.20, buckleFreq: 7 }, buckled: true },
    /* ASSERTED SINCE SESSION 34, and the marker coming off is the point. At
       NU = 28 this row sat at 4.0 rows per cycle, was `report`ed with that as
       its stated reason, and predicted it would recover under refinement. NU
       is 56 now: 8.0 rows per cycle, own contribution 0.030 mm against a 0.12
       bar. The prediction was the reason for the marker, the prediction came
       true, so the marker is gone rather than left as decoration. */
  { id: 'buckle-on-form',  label: 'buckle A=0.20 f=3 over cup 1.2 + curl 180',
    set: { buckleAmp: 0.20, buckleFreq: 3, petalCup: 1.2, petalSpineCurl: 180 }, buckled: true,
    /* XFAIL, WITH ITS OWN MEASUREMENT — this one does NOT recover. Refined
       28x10 -> 84x30 the wall goes 0.491 -> 0.333 mm and the buckle's own
       contribution GROWS 0.438 -> 0.635 mm. Divergence under refinement is
       the signature of real geometry, not of faceting (the same signature
       shipped all-form-max already shows: 0.282 -> 0.014 in discovery).
       WHAT IT MEANS: the buckle COMPOSES with the curvature cup and curl have
       already spent, and the composition reaches inversion where neither does
       alone. Part 2's clamp cannot be a function of A, f, L and t only —
       the closed-form `A*f^2 <= L^2/(4*pi^2*t)` bound derived in discovery is
       necessary and NOT sufficient. That is this row's job: to be the number
       that argument gets made in front of.
       IT IS AN XFAIL, NOT A WIDER BAR. The run FAILS HARD if it starts
       passing — that is the clamp landing, and the marker must come off in
       the same commit. AND ITS MAGNITUDE IS GATED (#213): `ownDeficitMm` is
       the buckle's own contribution the instrument read on this tree, and V4
       requires it to reproduce within SELF_XFAIL_TOLERANCE_MM both ways —
       measured 2026-09-17 on main at 7ebfb7f it read 0.607 where the string
       said 0.602, WORSE by 0.005 mm and silent. */
    xfail: { ownDeficitMm: 0.3263,
      note: '0.565 -> 0.3263 on the SPINE-CUP-FOLD tree (IMPROVED: the fold limit opens the cupped curl under the buckle). Before: composition: SELF-APPROACH, not curvature — own contribution 0.602 mm at the shipped 56x10 when session 34 wrote it, 0.607 on main at 7ebfb7f (2026-09-17), 0.565 on the APEX NIB tree (IMPROVED: the nib shortens the drawn blade, so every station moves) '
         + '(0.438 at 28x10, predicted 0.635 at 84x30, so the row count confirmed the prediction). '
         + 'Measured session 34: the composed principal curvature is LOWER than the base alone '
         + '(1.0625 against 1.1149 /mm) while the wall collapses and SELF ~ WALL, so no curvature '
         + 'bound can catch it. Neither ingredient alone does it: cup+buckle reads 1.052, curl+buckle 1.182.' } },
];

/* ------------------------------------------------------------------- driver */

async function loadGeometry(root) {
  return import(pathToFileURL(path.join(root, 'bloom-geometry.js')).href);
}

/* Every buckled state is measured TWICE — as written, and with the buckle
   keys stripped. The second is that state's OWN control, and the difference
   between them is the only quantity in this file that is the buckle's. */
const withoutBuckle = (set) => {
  const o = { ...set };
  delete o.buckleAmp; delete o.buckleFreq; delete o.buckleEnv; delete o.bucklePhase;
  return o;
};

async function run({ root = ROOT, defaults = null, label = 'head', wallOpts = {}, stateSet = null } = {}) {
  const G = await loadGeometry(root);
  const D = defaults || (await import(pathToFileURL(path.join(root, 'bloom-registry.js')).href)).DEFAULTS;
  const one = (set, part = 'petal', opts = {}) => {
    const acc = new G.MeshBuilder({ exportMode: true, captureGrid: true });
    const m = G.buildBloomInto(acc, { ...D, ...set }, opts);
    /* A SEPAL ROW READS THE SEPALS, worst of every one the builder emitted, and
       REFUSES where none was built: a sepal row that measures the petal is the
       blindness these rows exist to remove. */
    if (part === 'sepal') {
      const built = m.sepals && m.sepals.built ? m.sepals.built.filter((p) => p && p.grid) : [];
      if (!built.length) throw new Error(`wall instrument: a SEPAL row built no sepal with a grid (${JSON.stringify(set)}) — it would measure nothing`);
      let best = null;
      for (const p of built) {
        const ap = p.tipCap && p.tipCap.apex;
        const nibFromU = ap && ap.active && ap.drawnLengthMm > 0 ? ap.xLawMm / ap.drawnLengthMm : null;
        const r = measureWall(p.grid, { nibFromU, ...wallOpts });
        if (!best || r.self < best.self) best = r;
      }
      return { ...best, sepals: built.length, tris: acc.positions.length / 9, positions: acc.positions };
    }
    /* THE NIB'S OWN CROSSING, from the BUILDER's record — see `nibFromU` in
       measureWall. Null on a tree with no apex telemetry, which is what keeps
       this instrument runnable against an older worktree. */
    const ap = m.petal && m.petal.tipCap && m.petal.tipCap.apex;
    const nibFromU = ap && ap.active && ap.drawnLengthMm > 0 ? ap.xLawMm / ap.drawnLengthMm : null;
    return { ...measureWall(m.petal.grid, { nibFromU, ...wallOpts }), tris: acc.positions.length / 9, positions: acc.positions };
  };
  const out = [];
  /* `stateSet` (the record control's PAST-THE-LIMIT leg) swaps ONE row's
     controls for a state the panel can no longer reach, to show V5 catches it. */
  if (stateSet && !STATES.some((s) => s.id === stateSet.id)) throw new Error(`stateSet names "${stateSet.id}", which is not a state`);
  const states = stateSet ? STATES.map((s) => (s.id === stateSet.id ? { ...s, set: { ...s.set, ...stateSet.set } } : s)) : STATES;
  for (const st of states) {
    /* the planted past-the-limit leg is built AS STORED: a sepal value past its
       bound clamps silently on load (Eva's Q-S6 ruling), so without the
       geometry's capability hook the plant would build the bound and V5 could
       not be shown to catch it */
    const planted = stateSet && st.id === stateSet.id;
    const got = one(st.set, st.part, planted ? { capability: { sepalTwinsUnclamped: true } } : {});
    const control = st.buckled ? one(withoutBuckle(st.set)) : null;
    /* How many rows the grid gives this state per cycle of its own wave —
       derived from the emitted row count, never from a constant restated. */
    const rpc = st.set.buckleFreq ? got.rows / st.set.buckleFreq : Infinity;
    out.push({ ...st, ...got, control, rowsPerCycle: rpc, resolved: rpc >= ROWS_PER_CYCLE_MIN,
               ownDeficit: control ? control.wall - got.wall : null });
  }
  return { G, D, rows: out, label };
}

/* V3's own comparison: the buckle keys present at zero against the keys
   absent. Object.is so a signed zero is a difference, which it is in the
   exported float32. */
function floatDiff(a, b) {
  if (a.length !== b.length) return { differ: -1, len: -1 };
  let differ = 0;
  for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) differ++;
  return { differ, len: a.length };
}

export async function verify({ root = ROOT, quiet = false, perturb = null } = {}) {
  const fails = [];
  const say = (...a) => { if (!quiet) console.log(...a); };
  const { G, D, rows } = await run({ root, wallOpts: (perturb && perturb.wallOpts) || {}, stateSet: (perturb && perturb.stateSet) || null });
  /* V0 THE SEPAL ROLL ROW SITS AT THE SHIPPED SEPAL MAXIMUM (§9.1). The bound
     is the geometry's; the row types it, and the two must agree — unless the
     record control is deliberately reading a state past it. */
  if (G.SEPAL_TWIN_BOUNDS && !(perturb && perturb.stateSet)) {
    const b = G.SEPAL_TWIN_BOUNDS.sepalRoll || {};
    for (const [id, want, end] of [['sepal-roll-max', b.max, 'maximum'], ['sepal-roll-min', b.min, 'minimum']]) {
      const row = STATES.find((s) => s.id === id);
      if (row.set.sepalRoll !== want) fails.push(`V0 sepal roll row: "${row.label}" asks sepalRoll ${row.set.sepalRoll} and the geometry's SEPAL_TWIN_BOUNDS says the sepal ${end} is ${want} — the row must measure the shipped limit`);
    }
  }
  /* THE RECORD CONTROL. `perturb` swaps ONE declared magnitude for a wrong
     one — { selfXfail: { id, selfMm } } or { v4: { ownDeficitMm } } — so the
     magnitude clauses below can be seen to fire without a geometry mutation.
     It exists because a clause nobody has watched go red is a hope; the
     negative control runs it after the geometry mutants. */
  const xf = perturb && perturb.selfXfail ? { ...SELF_XFAIL, [perturb.selfXfail.id]: { ...SELF_XFAIL[perturb.selfXfail.id], selfMm: perturb.selfXfail.selfMm } } : SELF_XFAIL;
  if (perturb && perturb.selfXfail && !SELF_XFAIL[perturb.selfXfail.id]) throw new Error(`perturb names "${perturb.selfXfail.id}", which SELF_XFAIL does not declare`);
  /* NAMED, THE WAY ITS `selfXfail` SIBLING ALREADY IS. This line perturbed
     EVERY row carrying an xfail, which was the same thing while exactly one
     did; the apex nib declares a second (`buckle-env6`), so the unnamed form
     fired TWO clauses where its own leg asserts exactly one, and the control
     failed on a tree that is right. A control whose expectation is hard-wired
     to a count the tree can change is the same shape as a clause whose subject
     silently moves. */
  if (perturb && perturb.v4) {
    if (!rows.some((r) => r.id === perturb.v4.id && r.xfail)) throw new Error(`perturb names "${perturb.v4.id}", which carries no V4 xfail`);
    for (const r of rows) if (r.id === perturb.v4.id && r.xfail) r.xfail = { ...r.xfail, ownDeficitMm: perturb.v4.ownDeficitMm };
  }

  say('bloom wall thickness — the distance between the two emitted skins.\n');
  say('  ' + 'state'.padEnd(42) + 'WALL'.padStart(8) + 'SELF'.padStart(8) + "  buckle's own".padStart(14) + '  rows/cyc  worst at (u, v)');
  for (const r of rows) {
    say('  ' + r.label.padEnd(42) + r.wall.toFixed(3).padStart(8)
      + (isFinite(r.self) ? r.self.toFixed(3) : 'none').padStart(8)
      + (r.ownDeficit === null ? '—' : r.ownDeficit.toFixed(3) + (r.xfail ? ' x' : r.report ? ' *' : '')).padStart(14)
      + (isFinite(r.rowsPerCycle) ? r.rowsPerCycle.toFixed(1) : '—').padStart(10)
      + `  (${r.wallAt[0].toFixed(2)}, ${r.wallAt[1].toFixed(2)})`);
  }
  const grid = `${rows[0].rows} blade rows x ${rows[0].columns} columns`;
  say(`\n  declared sheet ${rows[0].declared.toFixed(3)} mm · grid ${grid}`);
  say("  \"buckle's own\" is this state against the SAME state with the buckle removed — the only");
  say('  column here that is the buckle\'s. WALL on a shipped form row is mostly the mesh: a');
  say('  vertex-to-facet measurement under-reads by the facets\' sagitta, and roll 330 recovers from');
  say('  0.587 to 1.177 mm under refinement (discovery). SELF on a flat build reads ~1.25 mm — that');
  say('  is the neighbourhood exclusion, not an approach. (*) reported with a stated reason; (x) tracked xfail.');

  /* V1 CALIBRATION */
  const flat = rows.find((r) => r.id === 'flat');
  const off = Math.abs(flat.wall - flat.declared);
  if (!(off <= CALIBRATION_EPS)) {
    fails.push(`V1 calibration: the flat build reads ${flat.wall} against a declared ${flat.declared} (off by ${off.toExponential(2)}) — zero curvature must read declared to within ${CALIBRATION_EPS}, so the instrument is wrong and nothing above is usable`);
  } else {
    say(`\n  V1 calibration: the flat build reads declared to ${off.toExponential(1)} mm.`);
  }

  /* V2 REACHABILITY — the vacuity guard */
  const buckled = rows.filter((r) => r.buckled);
  if (!buckled.length) fails.push('V2 reachability: no buckled state in STATES — the run would be vacuous');
  for (const r of buckled) {
    if (r.control && r.wall === r.control.wall && r.self === r.control.self) {
      fails.push(`V2 reachability: "${r.label}" measures identically to itself with the buckle removed — the buckled branch is not reached, and every byte claim about it would be vacuous`);
    }
  }
  if (buckled.length && !fails.some((f) => f.startsWith('V2'))) say(`  V2 reachability: all ${buckled.length} buckled states differ from their own buckle-free control.`);

  /* V3 THE GUARD */
  {
    /* V3 IS TWO CLAUSES, AND THE SECOND ONE EXISTS BECAUSE THE FIRST IS BLIND
       TO A WHOLE CLASS OF GUARD DEFECT — found by the negative control, twice.

       WHAT CHANGED WHEN THE CONTROLS SHIPPED (session 34): until then the keys
       were undeclared, so "present at zero" versus "absent" was a real
       distinction. With registry rows, DEFAULTS always supplies them and that
       comparison is VACUOUS. Re-pointed at the GATED claim — frequency and
       falloff at their EXTREMES with amplitude 0 must be float-identical to
       the default — which has content.

       AND THAT IS STILL NOT ENOUGH. A guard that engages the field at
       amplitude 0 moves the default AND the gated state EQUALLY, so a
       same-tree comparison cannot see it; the mutant `guard-needs-both-zero`
       sailed through. That is /print's own recorded lesson (a check comparing
       two states is blind to a mutation that breaks both) arriving here. So
       the PREDICATE is asserted directly, as a BICONDITIONAL over a spread of
       frequencies and falloffs: flat at amplitude 0, not flat above it. Two
       statements, the same shape the per-petal guard PP7 uses. */
    const FS = [1, 3, 7], ES = [2, 3, 6];
    for (const f of FS) {
      for (const e of ES) {
        if (!G.buckleIsFlat({ ...D, buckleAmp: 0, buckleFreq: f, buckleEnv: e })) {
          fails.push(`V3 guard: buckleIsFlat is FALSE at amplitude 0 with frequency ${f} and reach ${e} — the field engages where it must be inert, and the shipping default is no longer byte-identical to the pre-buckle tree`);
        }
        if (G.buckleIsFlat({ ...D, buckleAmp: 0.3, buckleFreq: f, buckleEnv: e })) {
          fails.push(`V3 guard: buckleIsFlat is TRUE at amplitude 0.3 with frequency ${f} and reach ${e} — the field is guarded off where it must build`);
        }
      }
    }
    const a = new G.MeshBuilder({ exportMode: true });
    G.buildBloomInto(a, { ...D });
    const b = new G.MeshBuilder({ exportMode: true });
    G.buildBloomInto(b, { ...D, buckleAmp: 0, buckleFreq: 7, buckleEnv: 6 });
    const d = floatDiff(a.positions, b.positions);
    if (d.differ !== 0) fails.push(`V3 guard: ${d.differ} of ${d.len} floats move with frequency and reach at their extremes and amplitude 0 — hidden but not inert`);
    else if (!fails.some((x) => x.startsWith('V3'))) say(`  V3 guard: the predicate is flat at amplitude 0 and live above it across ${FS.length * ES.length} (frequency, reach) pairs, and 0 of ${d.len.toLocaleString('en-US')} floats move at frequency 7 / reach 6.`);
    /* The comparison's own positive control: it must SEE a perturbation. */
    const probe = Float64Array.from(a.positions);
    probe[17] += 1e-9;
    if (floatDiff(a.positions, probe).differ !== 1) fails.push('V3 guard: the float comparison did not detect a deliberate 1e-9 perturbation — it cannot fail, so its clean sheet means nothing');
  }

  /* V4 THE NORMAL — session 33's claim, on the buckle's OWN contribution.
     Three dispositions, each declared on the state rather than decided here:
     asserted, `report` (a stated reason it is not V4's to judge) and `xfail`
     (a tracked defect that FAILS HARD when it starts passing). */
  const judged = buckled.filter((r) => !r.report && !r.xfail);
  if (!judged.length) fails.push(`V4 normal: every buckled state is reported or xfail — nothing is asserted and the run is vacuous`);
  for (const r of judged) {
    if (!r.resolved) fails.push(`V4 normal: "${r.label}" is asserted but sits at ${r.rowsPerCycle.toFixed(1)} rows per cycle, under the ${ROWS_PER_CYCLE_MIN} the grid needs — it must carry a \`report\` reason or be dropped, never be judged on a wave the mesh cannot draw`);
    else if (!(r.ownDeficit <= WALL_TOLERANCE)) {
      fails.push(`V4 normal: "${r.label}" costs ${r.ownDeficit.toFixed(3)} mm of wall against its own buckle-free control, past the ${WALL_TOLERANCE} mm bar — the skins are not being offset along the surface normal`);
    }
  }
  if (judged.length && !fails.some((f) => f.startsWith('V4'))) {
    const worst = judged.reduce((a, b) => (b.ownDeficit > a.ownDeficit ? b : a));
    say(`  V4 normal: ${judged.length} asserted states, worst own contribution ${worst.ownDeficit.toFixed(3)} mm ("${worst.label}") against a ${WALL_TOLERANCE} mm bar.`);
  }
  /* V5 THE SHEET MUST NOT APPROACH ITSELF (session 34, Eva's ruling: gate it,
     with the known failures declared). SELF was a reported flag; a reported
     number becomes folklore within two sessions, so it is an assertion now.
     The pre-existing failures are declared in SELF_XFAIL above (three when
     this was written, four since `curl-max` joined on Oct 6) and MUST
     fail; anything else falling under the bar is this session's or a later
     one's, and reddens immediately. */
  {
    const bar = G.MIN_FEATURE_MM;
    if (typeof bar !== 'number') fails.push('V5 self-approach: the geometry does not export MIN_FEATURE_MM — this gate will not invent a bar');
    for (const r of rows) {
      const known = Object.prototype.hasOwnProperty.call(xf, r.id);
      const under = r.self < bar;
      if (under && !known) {
        fails.push(`V5 self-approach: "${r.label}" brings the sheet within ${r.self.toFixed(3)} mm of itself, under the ${bar.toFixed(2)} mm minimum printable gap — a NEW self-approach, not one of the ${Object.keys(xf).length} declared pre-existing ones`);
      } else if (!under && known) {
        fails.push(`V5 xfail: "${r.label}" now clears the bar at ${r.self.toFixed(3)} mm and PASSES — the pre-existing self-approach is FIXED. Remove its SELF_XFAIL entry in the same commit. (was: ${xf[r.id].selfMm.toFixed(3)} mm — ${xf[r.id].note})`);
      } else if (under && known) {
        /* THE MAGNITUDE (#213): the record must still reproduce, both ways. */
        const d = r.self - xf[r.id].selfMm;
        if (Math.abs(d) > SELF_XFAIL_TOLERANCE_MM) fails.push(`V5 xfail magnitude: "${r.label}" is declared at ${xf[r.id].selfMm.toFixed(3)} mm of self-approach and reads ${r.self.toFixed(3)} (${d > 0 ? '+' : ''}${d.toFixed(3)} mm, band ±${SELF_XFAIL_TOLERANCE_MM}) — ${d < 0 ? 'the sheet comes CLOSER to itself than the record says: the declared defect got WORSE' : 'the sheet clears more than the record says: it IMPROVED and nobody re-recorded it'}. Re-measure (this tool prints the figure) and re-record it in the commit that moved it, naming the move in its outcome doc.`);
      }
    }
    const stray = Object.keys(xf).filter((id) => !rows.some((r) => r.id === id));
    if (stray.length) fails.push(`V5 xfail: SELF_XFAIL names ${stray.join(', ')}, which no longer exists in STATES — a declaration nothing measures is worse than an absence`);
    if (!fails.some((f) => f.startsWith('V5'))) {
      const worst = rows.filter((r) => !xf[r.id]).reduce((a, b) => (b.self < a.self ? b : a));
      say(`  V5 self-approach: every state clears the ${bar.toFixed(2)} mm minimum printable gap except the ${Object.keys(xf).length} declared pre-existing ones; closest passing is "${worst.label}" at ${worst.self.toFixed(3)} mm.`);
      for (const id of Object.keys(xf)) {
        const r = rows.find((x) => x.id === id);
        say(`  V5 xfail (pre-existing, still failing at its recorded ${xf[id].selfMm.toFixed(3)} mm ±${SELF_XFAIL_TOLERANCE_MM}): "${r.label}" at ${r.self.toFixed(3)} mm — ${xf[id].note}`);
      }
    }
  }

  /* AN XFAIL THAT STARTS PASSING IS THE FIX LANDING, and it is a LOUD failure
     rather than a quiet bonus — the marker has to come off in the same commit
     or the gate stops meaning anything for that row. */
  for (const r of buckled.filter((x) => x.xfail)) {
    if (!(Number.isFinite(r.xfail.ownDeficitMm) && r.xfail.ownDeficitMm > 0)) fails.push(`V4 xfail: "${r.label}" carries an xfail marker with no recorded magnitude — a marker is {ownDeficitMm, note}, and a marker without a number is a label`);
    else if (r.ownDeficit <= WALL_TOLERANCE) {
      fails.push(`V4 xfail: "${r.label}" now costs only ${r.ownDeficit.toFixed(3)} mm and PASSES — the tracked defect is fixed. Remove its \`xfail\` marker in the same commit. (was: ${r.xfail.ownDeficitMm.toFixed(3)} mm — ${r.xfail.note})`);
    } else if (Math.abs(r.ownDeficit - r.xfail.ownDeficitMm) > SELF_XFAIL_TOLERANCE_MM) {
      /* THE MAGNITUDE (#213): the record must still reproduce, both ways. */
      const d = r.ownDeficit - r.xfail.ownDeficitMm;
      fails.push(`V4 xfail magnitude: "${r.label}" is declared to cost ${r.xfail.ownDeficitMm.toFixed(3)} mm and reads ${r.ownDeficit.toFixed(3)} (${d > 0 ? '+' : ''}${d.toFixed(3)} mm, band ±${SELF_XFAIL_TOLERANCE_MM}) — ${d > 0 ? 'the tracked defect got WORSE' : 'the tracked defect IMPROVED and nobody re-recorded it'}. Re-measure (this tool prints the figure) and re-record it in the commit that moved it, naming the move in its outcome doc.`);
    } else {
      say(`  V4 xfail (tracked, still failing at its recorded ${r.xfail.ownDeficitMm.toFixed(3)} mm ±${SELF_XFAIL_TOLERANCE_MM}): "${r.label}" costs ${r.ownDeficit.toFixed(3)} mm — ${r.xfail.note}`);
    }
  }
  for (const r of buckled.filter((x) => x.report)) {
    say(`  V4 reported (not asserted): "${r.label}" costs ${r.ownDeficit.toFixed(3)} mm — ${r.report}`);
  }

  if (fails.length) { say(''); for (const f of fails) { if (!quiet) console.error('  FAIL  ' + f); } }
  else say('\n  V1 calibration · V2 reachability · V3 guard · V4 normal · V5 self-approach — all clean.');
  return { fails, rows };
}

/* ------------------------------------------------- the dead-control sweep */

/* DOES EACH CONTROL DO SOMETHING ACROSS ITS WHOLE RANGE? (`--controls`)

   THE stamenSpread PRECEDENT: dead travel is TOLD, never trimmed, and it is
   counted against the SHOWN build rather than against the asked value — the
   buckle's amplitude is clamped, so the steps above the cap emit identical
   geometry and the read-out and the slider's mark both say where that starts.

   A DEAD STEP is a step whose emitted geometry is float-identical to the step
   below it. A DEAD CONTROL — no step anywhere in its range moves anything —
   is a FAILURE, not a report: that is a slider that does nothing.

   It also checks the cross condition Eva named: no control's DEFAULT may sit
   where another control goes inert. The buckle's own gating is the curl
   family's — frequency and falloff are hidden AND inert at amplitude 0 — so
   the check is that they are inert exactly where they are hidden, and live
   everywhere they are shown. */
export async function sweepControls({ root = ROOT, quiet = false } = {}) {
  const G = await loadGeometry(root);
  const R = await import(pathToFileURL(path.join(root, 'bloom-registry.js')).href);
  const say = (...a) => { if (!quiet) console.log(...a); };
  const fails = [];
  const pos = (set) => {
    const acc = new G.MeshBuilder({ exportMode: true });
    G.buildBloomInto(acc, { ...R.DEFAULTS, ...set });
    return acc.positions;
  };
  const same = (a, b) => {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) return false;
    return true;
  };
  const IDS = ['buckleAmp', 'buckleFreq', 'buckleEnv'];
  /* Each control is swept with the OTHERS at their defaults, except that a
     gated control needs its gate open — sweeping frequency at amplitude 0
     would measure the gate, not the control. */
  const OPEN = { buckleAmp: 0.30 };
  const out = [];
  for (const id of IDS) {
    const c = R.CONTROLS.find((x) => x.id === id);
    const base = id === 'buckleAmp' ? {} : { ...OPEN };
    const steps = [];
    for (let v = c.min; v <= c.max + 1e-9; v += c.step) steps.push(Math.round(v / c.step) * c.step);
    let dead = 0, firstDead = null, prev = pos({ ...base, [id]: steps[0] });
    for (let i = 1; i < steps.length; i++) {
      const cur = pos({ ...base, [id]: steps[i] });
      if (same(prev, cur)) { dead++; if (firstDead === null) firstDead = steps[i]; }
      prev = cur;
    }
    out.push({ id, label: c.label, steps: steps.length, dead, firstDead, min: c.min, max: c.max, step: c.step });
    if (dead === steps.length - 1) fails.push(`DEAD CONTROL: "${c.label}" (${id}) emits identical geometry at every one of its ${steps.length} steps — the slider does nothing`);
  }
  say('buckle controls — dead-step census on the REAL shipped ranges, against the SHOWN build.\n');
  say('  ' + 'control'.padEnd(20) + 'range'.padStart(14) + 'steps'.padStart(7) + 'dead'.padStart(6) + '  first dead   what the dead travel is');
  for (const r of out) {
    const why = r.id === 'buckleAmp'
      ? (r.dead ? 'above the clamp cap — told in the read-out and marked on the track' : 'none')
      : (r.dead ? 'unexpected — investigate' : 'none');
    say('  ' + r.label.padEnd(20) + `${r.min}..${r.max}`.padStart(14) + String(r.steps).padStart(7)
      + String(r.dead).padStart(6) + '   ' + (r.firstDead === null ? '—' : String(Number(r.firstDead.toFixed(4)))).padEnd(11) + '  ' + why);
  }
  /* AMPLITUDE'S DEAD TRAVEL MOVES WITH THE FREQUENCY, because the cap does:
     one number for it would understate the range badly. Reported per
     frequency, which is what the slider's mark shows a visitor at each. */
  say('\n  amplitude dead travel per frequency — the cap is L^2 / (h (2 pi f)^2 R_floor),');
  say('  so it falls as f^2 and the mark moves with it:');
  say('    ' + 'f'.padStart(3) + 'cap'.padStart(8) + 'live steps'.padStart(12) + 'dead'.padStart(6) + '  dead travel');
  {
    const c = R.CONTROLS.find((x) => x.id === 'buckleAmp');
    const steps = [];
    for (let v = c.min; v <= c.max + 1e-9; v += c.step) steps.push(Math.round(v / c.step) * c.step);
    for (let f = R.CONTROLS.find((x) => x.id === 'buckleFreq').min; f <= R.CONTROLS.find((x) => x.id === 'buckleFreq').max; f++) {
      let dead = 0, prev = pos({ buckleFreq: f, buckleAmp: steps[0] });
      for (let i = 1; i < steps.length; i++) {
        const cur = pos({ buckleFreq: f, buckleAmp: steps[i] });
        if (same(prev, cur)) dead++;
        prev = cur;
      }
      const acc = new G.MeshBuilder({ exportMode: true, captureGrid: true });
      const mm = G.buildBloomInto(acc, { ...R.DEFAULTS, buckleAmp: 0.3, buckleFreq: f });
      const cap = mm.petal.form.buckle.ampCap;
      say('    ' + String(f).padStart(3) + cap.toFixed(3).padStart(8) + String(steps.length - 1 - dead).padStart(12)
        + String(dead).padStart(6) + `  ${((dead / (steps.length - 1)) * 100).toFixed(0)}% of the slider`);
    }
  }

  /* THE CROSS CONDITION — inert exactly where hidden. */
  say('\n  the gate: frequency and falloff at amplitude 0 (hidden — must also be INERT)');
  const flat = pos({});
  for (const [id, v] of [['buckleFreq', 7], ['buckleEnv', 6]]) {
    const moved = !same(flat, pos({ buckleAmp: 0, [id]: v }));
    say(`    ${id} at its extreme with amplitude 0: ${moved ? 'MOVES GEOMETRY' : 'inert'}`);
    if (moved) fails.push(`${id} is hidden at amplitude 0 but NOT inert — a hidden control that still moves the build is the mute this project rules against`);
  }
  say('  and live wherever they are shown (amplitude 0.30):');
  for (const [id, a, b] of [['buckleFreq', 1, 7], ['buckleEnv', 2, 6]]) {
    const moved = !same(pos({ ...OPEN, [id]: a }), pos({ ...OPEN, [id]: b }));
    say(`    ${id} ${a} vs ${b}: ${moved ? 'moves' : 'INERT'}`);
    if (!moved) fails.push(`${id} is shown at amplitude 0.30 but inert across its whole range there`);
  }
  if (fails.length && !quiet) { say(''); for (const f of fails) console.error('  FAIL  ' + f); }
  return { fails, out };
}

/* --------------------------------------------------------- negative control */

/* Each mutation names the assertions it MUST redden. A mutation that reddens
   something it did not name is reported too — that is how a mutation which
   merely breaks the build gets caught pretending to be a negative control. */
/* EVERY MUTANT DECLARES THREE THINGS, and the third is what makes this a
   BEHAVIOUR check rather than a text one (Eva's ruling, session 35).

     find / into   the edit, as an EXACT source string. The anchor is kept
                   exact on purpose: a moved anchor must fail LOUDLY, which is
                   the survivable failure this project already prizes. What
                   changed is that the match is now COUNTED — `String.replace`
                   takes the FIRST occurrence, so an anchor that becomes
                   ambiguous silently lands the mutation somewhere else while
                   "something changed" still passes. `verify-bloom-apex-
                   mutants.mjs` has counted since session 32; this file did not.
     names         the assertion tags it MUST redden.
     witness       a direct call on the MUTATED module proving the intended
                   behaviour actually moved. This is the clause that keys the
                   mutant on behaviour: an edit can land on the right line and
                   still change nothing observable (a dead branch, a state the
                   sweep never reaches), and then a green `names` line is
                   evidence of nothing. It returns null when the behaviour
                   moved, or a STRING saying what it found when it did not.

   The witness is deliberately NOT the assertion the mutant names. Asking the
   gate whether the gate fired is the circularity the whole table exists to
   avoid; the witness asks the GEOMETRY whether it changed, from the other
   side. */
const MUTANTS = [
  { id: 'cross-section-normal', names: ['V4'],
    why: 'revert the buckled branch to the cross-section normal — session 33 undone',
    find: 'if (form && form.buckle !== null) trueNormalRows(rows, footS.length);',
    into: 'if (false && form.buckle !== null) trueNormalRows(rows, footS.length);',
    witness: normalsMustMove },
  { id: 'derivative-in-v', names: ['V4'],
    why: "differentiate the field in v rather than in a = h*v — the discovery pass's own first bug",
    /* Re-anchored in session 38: the line grew a lobed arm (the buckle reads the
       BASE width `hb` on a lobed row), and CI's own run of this control reported
       the old anchor matching 0 times — the guard doing its job. Both arms take
       the wrong derivative; the wall gate's rows exercise the plain one. */
    find: 'const bd = buckle === null ? null : cut ? (v) => r * buckle.dwda(u, v * h / hb, hb) : (v) => r * buckle.dwda(u, v, h);',
    into: 'const bd = buckle === null ? null : cut ? (v) => r * buckle.dwda(u, v * h / hb, hb) * hb : (v) => r * buckle.dwda(u, v, h) * h;',
    witness: normalsMustMove },
  { id: 'dead-branch', names: ['V2'],
    why: 'the guard always holds, so the buckle is never built',
    find: 'export function buckleIsFlat(state) { return !state.buckleAmp || !state.buckleFreq; }',
    into: 'export function buckleIsFlat(state) { return true; }',
    witness: (M) => (M.buckleIsFlat({ buckleAmp: 0.3, buckleFreq: 3 }) === true ? null
      : 'buckleIsFlat still reports a buckled state as buckled') },
  { id: 'unguarded-form', names: ['V2'],
    why: 'petalFormIsFlat stops naming the buckle, so petalForm() is never constructed and the field is a dead slider — session 16\'s failure, repeated',
    /* re-anchored by F3-global: the predicate gained a `!curlIsCurve` arm after
       the buckle's, so the buckle clause no longer ends the function */
    find: '      && buckleIsFlat(state)\n      /* THE SPINE CURVE',
    into: '      && true\n      /* THE SPINE CURVE',
    witness: (M) => (M.petalFormIsFlat({ petalCup: 0, petalSpineCurl: 0, petalRoll: 0, petalTwist: 0,
                                         petalCupGradient: 0, buckleAmp: 0.3, buckleFreq: 3 }) === true ? null
      : 'petalFormIsFlat still reports a buckled row as non-flat') },
  /* THE CLAMP'S MUTANT NAMES V4, NOT V5, AND THAT IS A RESULT RATHER THAN A
     correction of convenience. It was written naming V5 on the assumption that
     an unclamped wave folds the sheet onto itself; measured, removing the
     clamp reddens the WALL and leaves SELF clear on every state here. That is
     independent evidence for session 34's measurement 1 — the clamp bounds
     offset inversion and does NOT bound self-approach, which is exactly why it
     is necessary and not sufficient. */
  { id: 'no-amplitude-clamp', names: ['V4'],
    why: 'the amplitude clamp is removed, so a high frequency builds the amplitude it was asked for and the skins wedge — measured to redden the WALL and NOT self-approach, which is the clamp telling you what it does and does not bound',
    find: '  const A = Math.min(asked, cap);',
    into: '  const A = asked;',
    witness: (M) => {
      const ctx = { halfW: 8, length: 35, floorRadius: 1.2, slotIndex: 0 };
      const b = M.buckleLaw({ buckleAmp: 0.6, buckleFreq: 7, buckleEnv: 3 }, ctx);
      return b.ampBuilt === 0.6 ? null : `ampBuilt is ${b.ampBuilt}, still clamped below the asked 0.6`;
    } },
  { id: 'field-four-times-too-big', names: ['V5'],
    why: 'the field is emitted at four times the law\'s amplitude — a wrong constant in `w`, the defect class that folds a margin onto the blade behind it',
    find: '    w: (u, v, h) => A * h * Math.pow(Math.abs(v), p) * Math.cos(2 * Math.PI * f * u + ph),',
    into: '    w: (u, v, h) => 4 * A * h * Math.pow(Math.abs(v), p) * Math.cos(2 * Math.PI * f * u + ph),',
    witness: (M, C) => {
      const ctx = { halfW: 8, length: 35, floorRadius: 1.2, slotIndex: 0 };
      const st = { buckleAmp: 0.2, buckleFreq: 3, buckleEnv: 3 };
      const got = M.buckleLaw(st, ctx).w(0.5, 1, 8), want = C.buckleLaw(st, ctx).w(0.5, 1, 8) * 4;
      return Math.abs(got - want) < 1e-12 ? null : `w at the margin is ${got}, not 4x the clean ${want / 4}`;
    } },
  /* THE SEPAL ROWS' MUTANT (R6, Oct 9): the sepal stops reading its ROLL twin,
     so it takes the PETAL's roll (0 at the defaults). Every petal row is
     untouched — the representative petal never reads a sepal twin — so only a
     row that reads the SEPAL's grid can see it. Before §9.1 it fired as
     `sepal-roll-max` going clear; with that row now clear at the narrowed 180
     on its own, it fires as `sepal-form-max`'s declared magnitude moving (roll
     dropped out of the all-max state). Before R6 nothing here could have
     fired on it. */
  { id: 'sepal-roll-twin-dropped', names: ['V5'],
    why: 'sepalBladeState stops mapping sepalRoll onto the petal law, so a sepal at roll 180 builds flat — visible only on a row that reads the sepal (the all-max record moves past its band)',
    find: 'for (const [petalId, sepalId] of SEPAL_TWINS) s[petalId] = unclamped && !sepalTwinIsValue(sepalId) ? Number(state[sepalId]) : sepalTwinValue(sepalId, state[sepalId]);',
    into: "for (const [petalId, sepalId] of SEPAL_TWINS) if (petalId !== 'petalRoll') s[petalId] = unclamped && !sepalTwinIsValue(sepalId) ? Number(state[sepalId]) : sepalTwinValue(sepalId, state[sepalId]);",
    witness: (M, C) => {
      const st = { ...DEFAULTS_FOR_WITNESS, sepalRoll: 180 };
      const got = M.sepalBladeState(st, 0).petalRoll, clean = C.sepalBladeState(st, 0).petalRoll;
      return got !== clean ? null : `the sepal substate still carries petalRoll ${got}`;
    } },
  { id: 'guard-needs-both-zero', names: ['V3'],
    why: 'the guard asks for BOTH factors to be zero rather than either, so a frequency alone engages the field at amplitude 0 and the gated state stops being inert',
    find: 'export function buckleIsFlat(state) { return !state.buckleAmp || !state.buckleFreq; }',
    into: 'export function buckleIsFlat(state) { return !state.buckleAmp && !state.buckleFreq; }',
    witness: (M) => (M.buckleIsFlat({ buckleAmp: 0, buckleFreq: 3 }) === false ? null
      : 'buckleIsFlat still reports amplitude 0 with a frequency as flat') },
];

/* The witness shared by the two normal mutants: both change WHICH normal the
   skins are offset along, which is not visible in any pure function — it is
   visible in the normals the builder EMITS. Compared against the clean
   module's on the same buckled state, at the same grid. */
function normalsMustMove(M, C) {
  const set = { buckleAmp: 0.3, buckleFreq: 3, buckleEnv: 3 };
  const grid = (mod) => {
    const acc = new mod.MeshBuilder({ exportMode: true, captureGrid: true });
    return mod.buildBloomInto(acc, { ...DEFAULTS_FOR_WITNESS, ...set }).petal.grid[0].rows;
  };
  const a = grid(M), b = grid(C);
  let worst = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    for (let j = 0; j < a[i].normal.length; j++) {
      for (let k = 0; k < 3; k++) worst = Math.max(worst, Math.abs(a[i].normal[j][k] - b[i].normal[j][k]));
    }
  }
  return worst > 1e-9 ? null : `the emitted normals are identical to the clean tree (worst ${worst.toExponential(2)})`;
}
let DEFAULTS_FOR_WITNESS = null;

/* EACH MUTANT GETS ITS OWN DIRECTORY, and that is not tidiness. Node's ESM
   loader caches by resolved URL: writing every mutant to one path and
   importing it in turn serves the FIRST mutant's module to all of them. The
   first sweep did exactly that — three mutants reported identical numbers and
   two "passed" on mutant one's behaviour. A mutation that did not apply is
   survivable; a mutation that silently did not RUN is not. */
async function negativeControl({ disarm = null, neuter = null } = {}) {
  const src = fs.readFileSync(path.join(ROOT, 'bloom-geometry.js'), 'utf8');
  const reg = fs.readFileSync(path.join(ROOT, 'bloom-registry.js'), 'utf8');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bloom-wall-nc-'));
  const clean = await loadGeometry(ROOT);
  DEFAULTS_FOR_WITNESS = (await import(pathToFileURL(path.join(ROOT, 'bloom-registry.js')).href)).DEFAULTS;
  let bad = 0;
  console.log('negative control — each mutation must redden the assertions it NAMES.');
  console.log('Anything else it reddens is reported, which is how a mutation that merely breaks');
  console.log('the build gets caught pretending to be a negative control.\n');
  /* The unmutated run's own failures are the BASELINE: an assertion already
     red on the shipped tree (a tracked xfail is not, but a real red would be)
     cannot be evidence that a mutation reddened it. */
  const { fails: baseFails } = await verify({ quiet: true });
  if (baseFails.length) {
    console.error(`  FAIL  the shipped tree is not green (${baseFails.length} failing) — no mutant result can be read against it`);
    for (const f of baseFails) console.error('        ' + f);
    return baseFails.length;
  }
  console.log('  baseline: the shipped tree is green, so every red below is the mutation\'s.\n');
  for (const mut of MUTANTS) {
    /* THE ANCHOR IS COUNTED, not merely applied. `String.replace` takes the
       FIRST occurrence, so an anchor that has become ambiguous lands the
       mutation on a line nobody chose while `mutated !== src` still passes.
       Exactly one, or the mutant is disarmed and says so. */
    const find = disarm === mut.id ? mut.find + ' /* --disarm */' : mut.find;
    const n = src.split(find).length - 1;
    if (n !== 1) {
      console.error(`  FAIL ${mut.id.padEnd(22)} its anchor matches ${n} time(s), not once — this mutant is disarmed and proves nothing`);
      bad++; continue;
    }
    /* `--neuter` makes the edit APPLY while changing nothing — the source
       differs, so every text-based guard is satisfied, and only the witness
       can see that the behaviour did not move. It is the positive control on
       the witness clause itself. */
    const into = neuter === mut.id ? find + ' /* neutered */' : mut.into;
    const mutated = src.replace(find, into);
    if (mutated === src) {
      console.error(`  FAIL ${mut.id.padEnd(22)} the mutation did not apply — its anchor has moved and this mutant is silently disarmed`);
      bad++; continue;
    }
    const mdir = path.join(dir, mut.id);
    fs.mkdirSync(mdir, { recursive: true });
    fs.writeFileSync(path.join(mdir, 'bloom-geometry.js'), mutated);
    fs.writeFileSync(path.join(mdir, 'bloom-registry.js'), reg);
    /* the registry imports bloom-curve.js (the curve-editor session); without it
       beside the copy, `verify({ root: mdir })` throws at the registry's import */
    fs.copyFileSync(path.join(ROOT, 'bloom-curve.js'), path.join(mdir, 'bloom-curve.js'));
    /* THE WITNESS, before the assertions are consulted at all. An edit that
       landed on the right line and changed no behaviour makes a green `names`
       line evidence of nothing, and that is the failure this clause exists
       for — not a moved anchor, which the count above already catches. */
    let mutMod = null;
    try { mutMod = await loadGeometry(mdir); }
    catch (e) {
      console.error(`  FAIL ${mut.id.padEnd(22)} the mutated module does not load: ${e.message}`);
      bad++; continue;
    }
    let verdict = 'the mutant declares no witness';
    try { verdict = await mut.witness(mutMod, clean); }
    catch (e) { verdict = `the witness threw: ${e.message}`; }
    if (verdict !== null) {
      console.error(`  FAIL ${mut.id.padEnd(22)} the edit applied but the BEHAVIOUR did not move — ${verdict}`);
      bad++; continue;
    }
    let fails = [];
    try { ({ fails } = await verify({ root: mdir, quiet: true })); }
    catch (e) { fails = [`XX threw: ${e.message}`]; }
    const fired = new Set(fails.map((f) => f.slice(0, 2)));
    const missing = mut.names.filter((n) => !fired.has(n));
    const extra = [...fired].filter((n) => !mut.names.includes(n));
    console.log(`  ${missing.length ? 'FAIL' : 'ok  '} ${mut.id.padEnd(22)} names ${mut.names.join(',').padEnd(6)} fired ${[...fired].sort().join(',') || '(none)'}`);
    console.log(`       ${mut.why}`);
    if (missing.length) { console.error(`       MISSED: ${missing.join(', ')} stayed green under a mutation that names it`); bad++; }
    if (extra.length) console.log(`       also fired (reported, not a failure): ${extra.join(', ')}`);
  }
  return bad;
}

/* ============================ THE MASK CONTROL ==========================
   `--mask-control` — the measurement behind the material mask's own reason, so
   the figures in `docs/bloom-infill-builder.md` §3 are reproducible rather than
   remembered. It builds each state TWICE THROUGH ONE BUILD: the honest mask the
   emitter wrote, and the same grid with every station forced material — which
   is the "sweep the full NV columns and capture the rectangle" fix the S3 brief
   names as the one not to take.

   WHAT IT SETTLES. The brief's stated reason was that the rectangle makes V5
   GREEN. It does not and it cannot: `wall` and `self` are both MINIMA over
   material query points against material target quads, so forcing the mask
   material only ADDS points and targets and a minimum can only FALL. What the
   rectangle really costs is the SUBJECT (a wall asserted where there is no
   sheet) and the `self` FIGURE (an approach to phantom skin). This prints both
   numbers under both masks and says which moved, in which direction.

   IT IS A REPORT, NOT A GATE — it asserts only its own vacuity guard (some
   state must actually carry holes, or the comparison compares nothing), because
   what it measures is a property of the wall instrument rather than of the
   tree, and a bar on it would be a bar on arithmetic. */
async function maskControl() {
  const G = await loadGeometry(ROOT);
  const R = await import(pathToFileURL(path.join(ROOT, 'bloom-registry.js')).href);
  const D = R.DEFAULTS;
  const STATES_M = [
    ['the shipping default, guard OFF', {}],
    ['guard ON, density 16', { petalInfill: 'VORONOI', infillDensity: 16 }],
    ['guard ON, density 8', { petalInfill: 'VORONOI', infillDensity: 8 }],
    ['guard ON, density 40', { petalInfill: 'VORONOI', infillDensity: 40 }],
    ['cup 1.2 x curl 360, guard OFF', { petalCup: 1.2, petalSpineCurl: 360 }],
    ['cup 1.2 x curl 360, guard ON', { petalCup: 1.2, petalSpineCurl: 360, petalInfill: 'VORONOI' }],
    ['ALL FORM MAX, guard OFF', { petalCup: 1.2, petalCupGradient: 1, petalRoll: 330, petalTwist: 180, petalSpineCurl: 360 }],
    ['ALL FORM MAX, guard ON', { petalCup: 1.2, petalCupGradient: 1, petalRoll: 330, petalTwist: 180, petalSpineCurl: 360, petalInfill: 'VORONOI' }],
    ['roll 330, guard ON', { petalRoll: 330, petalInfill: 'VORONOI' }],
    ['buckle 0.6 f3, guard ON', { buckleAmp: 0.6, buckleFreq: 3, petalInfill: 'VORONOI' }],
  ];
  const force = (grid) => grid.map((pan) => ({ ...pan, rows: pan.rows.map((r) => ({ ...r, material: r.v.map(() => true) })) }));
  const f = (x) => (Number.isFinite(x) ? Number(x).toFixed(4) : 'n/a');
  console.log('THE MASK CONTROL — the honest mask against the full rectangle, one build each\n');
  console.log('state                               holes/samples    wall honest  wall rect    self honest  self rect    moved');
  let holed = 0, wallMoved = 0, selfMoved = 0, selfUp = 0;
  for (const [name, set] of STATES_M) {
    const acc = new G.MeshBuilder({ exportMode: true, captureGrid: true });
    const b = G.buildBloomInto(acc, { ...D, ...set });
    const petal = (b.petalsAll || []).find((x) => x && x.grid);
    if (!petal) { console.log(`${name.padEnd(35)} (no captured grid)`); continue; }
    const honest = measureWall(petal.grid), rect = measureWall(force(petal.grid));
    if (honest.holes > 0) holed++;
    const dW = rect.wall - honest.wall, dS = rect.self - honest.self;
    if (Math.abs(dW) > 0) wallMoved++;
    if (Math.abs(dS) > 0) { selfMoved++; if (dS > 0) selfUp++; }
    const moved = !Math.abs(dW) && !Math.abs(dS) ? '-'
      : `${Math.abs(dW) ? `wall ${dW > 0 ? '+' : ''}${dW.toFixed(4)} ` : ''}${Math.abs(dS) ? `self ${dS > 0 ? '+' : ''}${dS.toFixed(4)}` : ''}`;
    console.log(`${name.padEnd(35)} ${String(honest.holes).padStart(4)}/${String(honest.samples).padEnd(6)}  ${f(honest.wall).padEnd(12)} ${f(rect.wall).padEnd(12)} ${f(honest.self).padEnd(12)} ${f(rect.self).padEnd(12)} ${moved}`);
  }
  console.log(`\n${wallMoved} of ${STATES_M.length} states move WALL, ${selfMoved} move SELF, ${selfUp} of those move it UP (greener).`);
  console.log('A minimum over a SUPERSET of points and targets can only fall, so `up` should always be 0 —');
  console.log('the full rectangle cannot make V5 green. What it destroys is the SUBJECT and the `self` figure.');
  if (!holed) { console.log('\nMASK CONTROL: VACUOUS — no state carried a hole, so the two masks are the same mask.'); return 1; }
  console.log(`\nMASK CONTROL: ${holed} of ${STATES_M.length} states carry holes, so the comparison has a subject.`);
  return selfUp ? 1 : 0;
}

if (IS_MAIN) {
  if (process.argv.includes('--mask-control')) {
    await flushAndExit(await maskControl());
  } else if (process.argv.includes('--controls')) {
    const { fails } = await sweepControls({});
    console.log(fails.length ? `\nwall thickness --controls: FAIL — ${fails.length} finding(s), listed above` : '\nwall thickness --controls: PASS');
    await flushAndExit(fails.length ? 1 : 0);
  } else if (process.argv.includes('--negative-control')) {
    /* `--disarm=<id>` breaks ONE mutant's anchor on purpose and requires the
       run to report it. A positive control on the positive control: without
       it, "all mutants behaved" is a sentence nobody has ever seen fail. */
    const d = (process.argv.find((a) => a.startsWith('--disarm=')) || '').split('=')[1] || null;
    const nu = (process.argv.find((a) => a.startsWith('--neuter=')) || '').split('=')[1] || null;
    let bad = await negativeControl({ disarm: d, neuter: nu });
    /* THE RECORD CONTROL (#213): each magnitude clause must be SEEN to fire on
       a record that is wrong by more than its band, in both directions, with
       the geometry untouched. A mutant table over the geometry cannot show
       this — no geometry edit moves ONLY a declared row's number — so it is
       its own leg, and it runs here so CI carries it. */
    if (!d && !nu) {
      const legs = [
        ['V5 record stale, worse',  { selfXfail: { id: 'roll-max', selfMm: SELF_XFAIL['roll-max'].selfMm + 0.1 } }, 'V5 xfail magnitude'],
        ['V5 record stale, better', { selfXfail: { id: 'roll-max', selfMm: SELF_XFAIL['roll-max'].selfMm - 0.1 } }, 'V5 xfail magnitude'],
        ['V4 record stale, worse',  { v4: { id: 'buckle-on-form', ownDeficitMm: 0.3 } }, 'V4 xfail magnitude'],
        ['V4 record stale, better', { v4: { id: 'buckle-on-form', ownDeficitMm: 0.9 } }, 'V4 xfail magnitude'],
        /* THE OLD INSTRUMENT, PLANTED (gate-hygiene, Oct 6): the foot rows
           dropped again. The rows whose reading depends on the foot must
           read 1.230 and trip "now clears the bar" — on their OWN witnesses
           and on no other row. `curl-max` was the one such row; the SEPAL
           rows (R6, Oct 9) add `sepal-reflexed`, whose 0.804 mm is the
           descending seam bringing the blade back over its own foot —
           measured: with the foot dropped it reads 1.230 exactly as
           `curl-max` does. A leg may name several witnesses; it must fire
           every one of them, once, and nothing else. */
        /* PAST THE NEW LIMIT (Eva's §9.1, Oct 9): the sepal roll row handed 195,
           beyond the narrowed 180 — a value the slider can no longer reach. V5
           must call it a NEW self-approach (0.963 mm), and nothing else may
           fire. 195 and not 185 BECAUSE THIS INSTRUMENT IS THE GAP: 185 and 190
           are past the bound and still clear the gap (1.081 / 1.010 mm) — what
           sees them is the self-intersection census (470 / 600 pairs), which is
           why the bound is 180; `node tools/bloom-sepal-ranges.mjs --control`
           re-proves that half. Nothing here can see past the MIN either: the
           gap never goes under on the negative side, the census folds from -185. */
        ['sepal roll past its limit (195)', { stateSet: { id: 'sepal-roll-max', set: { sepalRoll: 195 } } }, 'V5 self-approach: "SEPAL roll at its max (180)"'],
        ['foot dropped (curl-max, sepal-reflexed)', { wallOpts: { footTargets: false } }, ['V5 xfail: "SHIPPED curl 360" now clears the bar', 'V5 xfail: "SEPAL angle -90 (reflexed)" now clears the bar']],
      ];
      for (const [name, perturb, want0] of legs) {
        const wants = Array.isArray(want0) ? want0 : [want0];
        const want = wants.join(' + ');
        const { fails } = await verify({ quiet: true, perturb });
        const hits = wants.map((w) => fails.filter((f) => f.startsWith(w)).length);
        const hit = fails.filter((f) => wants.some((w) => f.startsWith(w)));
        const other = fails.filter((f) => !wants.some((w) => f.startsWith(w)));
        const ok = hits.every((n) => n === 1) && other.length === 0;
        console.log(`  ${ok ? 'ok  ' : 'FAIL'} record control: ${name.padEnd(24)} ${hit.length ? 'fired ' + want : 'did NOT fire ' + want}${other.length ? ' (and ' + other.length + ' other clause(s) fired, which a record perturbation must not cause)' : ''}`);
        if (!ok) bad++;
      }
    }
    if (d || nu) {
      const what = d ? `disarmed ("${d}", stale anchor)` : `neutered ("${nu}", edit applies but changes nothing)`;
      console.log(bad ? `\nguard check: the sweep REPORTED the ${what} mutant — the guard fires.`
                      : `\nguard check: FAIL — the ${what} mutant was not reported and the sweep stayed green.`);
      await flushAndExit(bad ? 0 : 1);
    }
    console.log(bad ? `\nnegative control: FAIL — ${bad} mutant(s) did not behave` : '\nnegative control: all mutants behaved.');
    await flushAndExit(bad ? 1 : 0);
  } else {
    const { fails } = await verify({});
    /* the verdict, as the LAST line: on a failure the findings above went to
       stderr and nothing on stdout said how the run ended */
    console.log(fails.length ? `\nwall thickness: FAIL — ${fails.length} finding(s), listed above` : '\nwall thickness: PASS');
    await flushAndExit(fails.length ? 1 : 0);
  }
}
