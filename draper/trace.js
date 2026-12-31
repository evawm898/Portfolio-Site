/* draper/trace.js — a paper pattern piece, photographed lying on a gridded cutting mat, turned into a piece. Pure: no DOM.

   1. homography / apply / invert: the map between the photo (px) and the mat (cm). Four crossings of the mat's lines that
      make a rectangle of known size fix it; more crossings are fitted by least squares.
   2. rectify, checkGrid, snapCrossing: the map from a marked rectangle, and how well further crossings agree with it. A
      flat mat seen by a lens that draws straight lines straight is fitted exactly by four points; a bent lens or a mat
      that is not flat is not, and the further crossings say by how much.
   3. outline, traceToPiece: the tapped points as a piece. Straight between corners; a stretch marked as a curve goes
      through its points as cubic Beziers (the tangent at a point is that of the circle through it and its two
      neighbours; each handle is chord / (3 cos²(a/2)), a the angle between tangent and chord, which draws a circle's arc
      to a few thousandths of its radius).
   4. tracedPiece: the operation (draper/ops.js) that puts the piece into a pattern; the step `traced-piece`.

   A point of the photo is [x, y] in px, y down. A point on the mat is [x, y] in cm, y down, as the photo is seen. */
import * as G from './geom.js';
import * as M from './model.js';
import { operation, clearOf } from './ops.js';

const fail = (m) => { throw new M.DraperError(m); };
const okPt = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
const R = (q) => [M.round(q[0]), M.round(q[1])];

/* ------------------------------------------------------------ the map between photo and mat */
/* A 3 x 3 matrix is nine numbers, row by row. */
const mat3 = (a, b) => { const o = new Array(9).fill(0); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) o[3 * i + j] += a[3 * i + k] * b[3 * k + j]; return o; };
export function apply(H, p) { const w = H[6] * p[0] + H[7] * p[1] + H[8]; return [(H[0] * p[0] + H[1] * p[1] + H[2]) / w, (H[3] * p[0] + H[4] * p[1] + H[5]) / w]; }
export function invert(H) {
  const [a, b, c, d, e, f, g, h, i] = H, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, det = a * A + b * B + c * C;
  if (!(Math.abs(det) > 1e-300)) fail('The four points lie on one line.');
  const o = [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map((x) => x / det), k = o[8];
  return Math.abs(k) > 1e-300 ? o.map((x) => x / k) : o;
}
/* Linear equations, by elimination with the largest pivot. */
function solve(A, b) {
  const n = b.length, m = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    if (!(Math.abs(m[p][c]) > 1e-12)) fail('The points do not fix a rectangle: three of them lie on one line.');
    [m[c], m[p]] = [m[p], m[c]];
    for (let r = 0; r < n; r++) if (r !== c) { const k = m[r][c] / m[c][c]; if (k) for (let j = c; j <= n; j++) m[r][j] -= k * m[c][j]; }
  }
  return m.map((r, i) => r[n] / r[i]);
}
/* Points moved so their middle is 0 and their mean distance from it is √2: the sums below then stay well behaved. */
function normal(pts) {
  const n = pts.length, c = [pts.reduce((a, p) => a + p[0], 0) / n, pts.reduce((a, p) => a + p[1], 0) / n], d = pts.reduce((a, p) => a + G.dist(p, c), 0) / n, s = d > 0 ? Math.SQRT2 / d : 1;
  return { T: [s, 0, -s * c[0], 0, s, -s * c[1], 0, 0, 1], back: [1 / s, 0, c[0], 0, 1 / s, c[1], 0, 0, 1], pts: pts.map((p) => [(p[0] - c[0]) * s, (p[1] - c[1]) * s]) };
}
/* The matrix that takes each src point to its dst point. Four pairs: exactly. More: the least squares fit. */
export function homography(src, dst) {
  if (!Array.isArray(src) || !Array.isArray(dst) || src.length !== dst.length || src.length < 4 || ![...src, ...dst].every(okPt)) fail('A map between photo and mat needs four points and where each of them goes.');
  const a = normal(src), b = normal(dst), rows = [], rhs = [];
  a.pts.forEach(([x, y], i) => { const [u, v] = b.pts[i]; rows.push([x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]); rhs.push(u, v); });
  let h;
  if (src.length === 4) h = solve(rows, rhs);
  else { const AtA = Array.from({ length: 8 }, (_, i) => Array.from({ length: 8 }, (_, j) => rows.reduce((s, r) => s + r[i] * r[j], 0))), Atb = Array.from({ length: 8 }, (_, i) => rows.reduce((s, r, k) => s + r[i] * rhs[k], 0)); h = solve(AtA, Atb); }
  const H = mat3(b.back, mat3([...h, 1], a.T)), k = H[8];
  return Math.abs(k) > 1e-300 ? H.map((x) => x / k) : H;
}

/* The mat's own frame from a marked rectangle. `corners` are four crossings of the mat's lines in the photo, in the order
   they lie round the rectangle (either way round); width_cm is the side between the first and the second, height_cm the
   side between the second and the third. The first corner is (0, 0) when the corners go clockwise as seen; the frame is
   never a mirror image of the photo. `extra` is further crossings [{ px, cm }] to fit with the four.
   Returns { H (px to cm), back (cm to px), toCm, toPx, width_cm, height_cm, corners_cm, long: 'x' | 'y' }. */
export function rectify({ corners, width_cm, height_cm, extra = [] } = {}) {
  if (!Array.isArray(corners) || corners.length !== 4 || !corners.every(okPt)) fail('Mark four crossings of the mat\'s lines: the corners of a rectangle.');
  const w = Number(width_cm), h = Number(height_cm);
  if (!(w > 0 && h > 0 && Number.isFinite(w) && Number.isFinite(h))) fail('Say how large the marked rectangle is: its width and its height in cm.');
  const turn = corners.map((p, i) => G.cross(G.sub(corners[(i + 1) % 4], p), G.sub(corners[(i + 2) % 4], corners[(i + 1) % 4])));
  if (!(turn.every((t) => t > 0) || turn.every((t) => t < 0)) || Math.abs(G.polyArea(corners)) < 16) fail('The four corners do not make a rectangle as marked. Go round it: corner, next corner, the one across, the last.');
  const corners_cm = turn[0] > 0 ? [[0, 0], [w, 0], [w, h], [0, h]] : [[0, h], [w, h], [w, 0], [0, 0]];
  for (const e of extra) if (!e || !okPt(e.px) || !okPt(e.cm)) fail('A further crossing needs its place in the photo and on the mat.');
  const H = homography([...corners, ...extra.map((e) => e.px)], [...corners_cm, ...extra.map((e) => e.cm)]), back = invert(H);
  return { H, back, toCm: (p) => apply(H, p), toPx: (q) => apply(back, q), width_cm: w, height_cm: h, corners_cm, long: h >= w ? 'y' : 'x' };
}
/* A tapped crossing is on the nearest line both ways: where it is on the mat, and how far the map put it from there. */
export function snapCrossing(H, px, step = 1) {
  const q = apply(H.H || H, px), cm = [Math.round(q[0] / step) * step, Math.round(q[1] / step) * step].map((x) => M.round(x));
  return { px: px.slice(), cm, off_mm: G.dist(q, cm) * 10 };
}
/* How well further crossings [{ px, cm }] agree with a map made from the four corners alone.
   { checked, n, worst_mm, rms_mm, ok, say }. LIMIT_MM is what an import is allowed to be off by: taps a pixel out give residuals under it (checks R11), a bent lens over it. */
export const LIMIT_MM = 2;
export function checkGrid(H, extra = []) {
  const m = H.H || H, n = extra.length;
  if (!n) return { checked: false, n: 0, worst_mm: null, rms_mm: null, ok: null, say: 'The fit cannot be checked from four points alone. Tap a few more crossings of the mat\'s lines, away from the corners.' };
  const d = extra.map((e) => G.dist(apply(m, e.px), e.cm) * 10), worst = Math.max(...d), rms = Math.sqrt(d.reduce((a, x) => a + x * x, 0) / n), ok = worst <= LIMIT_MM;
  const where = `${n} more crossing${n > 1 ? 's' : ''}`;
  return { checked: true, n, worst_mm: worst, rms_mm: rms, ok, say: ok ? `The grid fits to ${worst.toFixed(1)} mm at ${where}.` : `! The grid is off by up to ${worst.toFixed(1)} mm at ${where}. The lens bends the picture, or the mat is not flat, or a corner is misplaced. Photograph from further away with the piece in the middle, and mark a rectangle around the piece.` };
}

/* ------------------------------------------------------------ the outline through the tapped points */
/* `curve` lists the points that START a curved stretch: i means the stretch from point i to the next one is curved.
   Returns one segment per stretch (a line, or a cubic), stretch i from point i to point i + 1 (the last one back to 0). */
function curveSet(curve, n) {
  const s = new Set();
  for (const c of curve || []) { const i = Number(c); if (!Number.isInteger(i) || i < 0 || i >= n) fail(`curve names point ${c}; the points are 0 to ${n - 1}.`); s.add(i); }
  return s;
}
function tangents(pts, cs) {
  const n = pts.length, at = (i) => pts[((i % n) + n) % n], bent = (i) => cs.has(((i % n) + n) % n);
  /* through a point with a curve on both sides: the tangent of the circle through it and its neighbours */
  const smooth = (i) => { const a = G.sub(at(i), at(i - 1)), b = G.sub(at(i + 1), at(i)), da = G.len(a), db = G.len(b); return G.unit(G.add(G.mul(a, db / da), G.mul(b, da / db))); };
  const mirror = (t, u) => G.sub(G.mul(u, 2 * G.dot(t, u)), t);            // the same circle's tangent at the other end of a chord
  const out = [], inn = [];
  for (let i = 0; i < n; i++) {
    const before = bent(i - 1), after = bent(i);
    if (before && after) { out[i] = inn[i] = smooth(i); continue; }
    const chordOut = G.unit(G.sub(at(i + 1), at(i))), chordIn = G.unit(G.sub(at(i), at(i - 1)));
    out[i] = after && bent(i + 1) ? mirror(smooth(i + 1), chordOut) : chordOut;
    inn[i] = before && bent(i - 2) ? mirror(smooth(i - 1), chordIn) : chordIn;
  }
  return { out, inn, corner: (i) => !(bent(i - 1) && bent(i)) };
}
export function outline(points, curve = []) {
  const n = points.length, cs = curveSet(curve, n), t = tangents(points, cs), segs = [];
  for (let i = 0; i < n; i++) {
    const a = points[i], b = points[(i + 1) % n];
    if (!cs.has(i)) { segs.push([a, b]); continue; }
    const c = G.dist(a, b), u = G.unit(G.sub(b, a)), ta = t.out[i], tb = t.inn[(i + 1) % n];
    const reach = (tg) => (2 * c) / (3 * (1 + Math.max(0, G.dot(tg, u))));
    segs.push([a, G.add(a, G.mul(ta, reach(ta))), G.sub(b, G.mul(tb, reach(tb))), b]);
  }
  return segs;
}
/* The same outline moved in by s cm (a paper piece that includes its seam allowance is traced along the CUTTING line). Every
   tapped point moves: a corner to where its two sides, each moved in by s, meet; a point on a curve straight in by s. The
   curves are then drawn again through the moved points. Exact for straight sides and for arcs of circles; on a curve tighter
   than a few allowances it is an approximation. */
export function inset(points, curve, s) {
  const n = points.length, cs = curveSet(curve, n), t = tangents(points, cs), o = G.polyArea(G.chainFlatten(outline(points, curve), 0.02)) >= 0 ? 1 : -1;
  const inward = (d) => G.mul(G.perp(d), o * s);
  const moved = points.map((p, i) => {
    if (!t.corner(i)) return G.add(p, inward(t.out[i]));
    const a = G.add(p, inward(t.inn[i])), b = G.add(p, inward(t.out[i])), x = G.lineMeet(a, t.inn[i], b, t.out[i]);
    return x && G.dist(x, p) < 8 * s ? x : G.lerp(a, b, 0.5);
  });
  const was = G.chainFlatten(outline(points, curve), 0.02), now = G.chainFlatten(outline(moved, curve), 0.02); was.pop(); now.pop();
  if (G.selfCrossings(now).length || G.polyArea(now) * o <= 0 || Math.abs(G.polyArea(now)) >= Math.abs(G.polyArea(was))) fail(`A seam allowance of ${s} cm is too wide for this outline: moved in by that much it crosses itself.`);
  return moved;
}

/* ------------------------------------------------------------ the piece
   traceToPiece(pointsCm, { name, closed: true, curve, grain, long, sa, inset, cut, fabric }) -> a piece of the format.
   Points on a curve are joints inside one edge; every other tapped point is a named corner (p1, p2, …) and every stretch
   between two corners an edge (e1, e2, …). tracePiece gives { piece, notes } for the same arguments. */
const SAME = 0.05;                                                   // two taps closer than this (cm) are one point tapped twice
export function tracePiece(pointsCm, o = {}) {
  if (o.closed === false) fail('Close the outline first: tap its first point again.');
  if (!Array.isArray(pointsCm) || !pointsCm.every(okPt)) fail('The outline is a list of points, each x, y in cm.');
  if (pointsCm.length < 3) fail('An outline needs at least three points.');
  let pts = pointsCm.map((p) => p.slice()); const n = pts.length, notes = [];
  pts.forEach((p, i) => { if (G.dist(p, pts[(i + 1) % n]) < SAME) fail(`Points ${i + 1} and ${((i + 1) % n) + 1} are in the same place.`); });
  const cs = curveSet(o.curve, n), curve = [...cs], flat = () => { const f = G.chainFlatten(outline(pts, curve), 0.02); f.pop(); return f; };
  if (G.selfCrossings(flat()).length) fail('The outline crosses itself. Tap the points in the order they lie round the piece.');
  if (Math.abs(G.polyArea(flat())) < 1) fail('The outline encloses less than 1 cm².');
  const lone = curve.filter((i) => !cs.has((i + 1) % n) && !cs.has((i + n - 1) % n));
  if (lone.length) notes.push(`A curve needs a point between its ends: ${lone.length === 1 ? 'one stretch' : `${lone.length} stretches`} marked as a curve ${lone.length === 1 ? 'has' : 'have'} none and ${lone.length === 1 ? 'is' : 'are'} drawn straight.`);
  const inside = o.inset == null ? 0 : Number(o.inset); if (!(inside >= 0)) fail('The seam allowance the paper includes is 0 cm or more.');
  if (inside > 0) pts = inset(pts, curve, inside);
  const sa = o.sa != null ? Number(o.sa) : inside; if (!(sa >= 0)) fail('The seam allowance is 0 cm or more.');
  const cut = o.cut == null ? 1 : Number(o.cut); if (!(Number.isInteger(cut) && cut > 0)) fail('cut is how many to cut: a whole number.');

  /* corners; an outline that is one curve all the way round is still cut into two edges */
  const t = tangents(pts, cs), segs = outline(pts, curve), corner = pts.map((_, i) => t.corner(i));
  if (!corner.some(Boolean)) corner[0] = true;
  if (corner.filter(Boolean).length < 2) corner[(corner.indexOf(true) + Math.floor(n / 2)) % n] = true;
  const first = corner.indexOf(true), names = {}, points = {}, edges = []; let k = 0;
  for (let j = 0; j < n; j++) { const i = (first + j) % n; if (corner[i]) { names[i] = `p${++k}`; points[names[i]] = R(pts[i]); } }
  for (let j = 0, start = first, chain = []; j < n; j++) {
    const i = (first + j) % n, next = (i + 1) % n; chain.push(segs[i]);
    if (!corner[next]) continue;
    const e = { id: `e${edges.length + 1}`, from: names[start], to: names[next] }; M.setCurve(e, chain); if (e.curve) e.curve = e.curve.map(R);
    edges.push(e); start = next; chain = [];
  }
  const piece = { name: o.name || 'Traced piece', fabric: o.fabric || 'main', cut, sa, points, edges, traced: true };

  const f = flat(), b = G.bounds(f);
  if (o.grain != null) {
    if (!(Array.isArray(o.grain) && o.grain.length === 2 && o.grain.every(okPt)) || G.dist(o.grain[0], o.grain[1]) < 0.5) fail('The grainline is two points at least 0.5 cm apart.');
    piece.grain = o.grain.map(R);
  } else {
    const c = G.polyCentroid(f), m = G.inPoly(f, c) ? c : [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2], along = o.long === 'x';
    piece.grain = along ? [R([m[0] - b.w * 0.3, m[1]]), R([m[0] + b.w * 0.3, m[1]])] : [R([m[0], m[1] + b.h * 0.3]), R([m[0], m[1] - b.h * 0.3])];
    piece.grain_assumed = true;
    notes.push(`The grainline is ASSUMED: parallel to the ${along ? 'width' : 'length'} of the mat. Draw the paper's own grainline with two taps.`);
  }
  if (inside > 0) notes.push(`The paper includes ${inside} cm of seam allowance: the traced line is the cutting line, and the stitching line is ${inside} cm inside it${curve.length ? ' (on tight curves this is approximate)' : ''}. The piece has an allowance of ${sa} cm.`);
  else if (o.sa == null) notes.push('The traced line is taken as the stitching line, with no seam allowance. If the paper includes its allowance, say how much.');
  notes.push(`${piece.name}: ${b.w.toFixed(1)} by ${b.h.toFixed(1)} cm, ${edges.length} edges.`);
  return { piece, notes };
}
export const traceToPiece = (pointsCm, o) => tracePiece(pointsCm, o).piece;

/* ------------------------------------------------------------ the operation
   traced-piece { piece, points, curve?, name?, grain?, sa?, inset?, cut?, fabric? }
   points are in cm as traced on the mat; the piece is moved so that its corner is at 0, 0 and laid beside what is there.
   curve: the points (counted from 0) that start a curved stretch. grain: two points, in the same cm as `points`.
   inset: the seam allowance the paper includes; the outline moves in by it and the piece is given that allowance.
   sa: the piece's allowance, when it is not the same. Without either the allowance is 0 and the report says so. */
const ROW = 140;
function settle(p, id) {                                              // as draper/make.js lays a new piece: at the end of the lowest row
  const pc = p.pieces[id], b = G.bounds(M.outlinePoly(pc, 0.1)), others = Object.entries(p.pieces).filter(([q]) => q !== id).map(([, q]) => ({ at: q.place || [0, 0], b: G.bounds(M.outlinePoly(q, 0.1)) }));
  if (!others.length) { pc.place = [0, 0]; return; }
  const top = Math.max(...others.map((x) => x.at[1])), row = others.filter((x) => x.at[1] >= top - 1), right = Math.max(...row.map((x) => x.at[0] + x.b.x1)), bottom = Math.max(...others.map((x) => x.at[1] + x.b.y1));
  pc.place = right + 4 + b.w <= ROW ? [M.round(right + 4 - b.x0, 1), M.round(top, 1)] : [M.round(-b.x0, 1), M.round(bottom + 6, 1)];
  clearOf(p, id, [1, 0]);                                             // wide allowances on its neighbours: on along the row until the cutting lines are clear
}
export const tracedPiece = operation('Traced piece', (p, a, r) => {
  const id = a.piece; if (!id || !/^[\w-]+$/.test(id)) fail('A traced piece needs a name for the piece: letters, digits, _ or -.');
  if (p.pieces[id]) fail(`There is already a piece "${id}".`);
  if (!Array.isArray(a.points) || !a.points.every(okPt)) fail('points are the traced outline: x,y/x,y/… in cm.');
  const all = G.bounds(a.points), shift = (q) => [q[0] - all.x0, q[1] - all.y0];
  const { piece, notes } = tracePiece(a.points.map(shift), { ...a, name: a.name || M.label(id).replace(/^./, (c) => c.toUpperCase()), grain: a.grain && a.grain.every(okPt) ? a.grain.map(shift) : a.grain });
  /* the curves may bulge past the tapped points: the piece's own corner is the corner of its outline */
  const b = G.bounds(M.outlinePoly(piece, 0.02)), d = [b.x0, b.y0], mv = (q) => R(G.sub(q, d));
  for (const k of Object.keys(piece.points)) piece.points[k] = mv(piece.points[k]);
  for (const e of piece.edges) if (e.curve) e.curve = e.curve.map(mv);
  piece.grain = piece.grain.map(mv);
  p.pieces[id] = piece; settle(p, id); r.touch(id); for (const t of notes) r.note(t);
});
