/* draper/drape.js — a pattern as a garment for the cloth engine (draper/sim): its pieces meshed along their grain, sewn, and put
   round a body without crossing each other. Pure: no DOM. A pattern is centimetres with y down; the engine is metres with y up.

   APPROXIMATE, all of it. The body is the one the block is laid on (garmentBody), PLACEHOLDER until measured. A seam has no thickness
   and no stiffness of its own, seam allowances, facings, linings, interfacing and overlays are left out, and the heat map is the
   stretch of a mesh 1 to 2 cm coarse. What it shows is where a pattern pulls and roughly how it hangs.

   OUTLINES. Every piece is its stitching line. A dart is cut out along its legs and the legs are sewn to each other. A piece on the
   fold, or cut as a pair, is meshed once and used twice, the second time mirrored; the two are stitched along the fold.
   STITCHES. A seam is cut wherever either side has a corner, by share of its length, and each stretch between two cuts gets the
   same number of mesh edges on both sides: stitch q of one side is stitch q of the other, eased if their lengths differ. Where
   the seam is gathered, side b gets `gather` times as many and the engine ties each point to its place on the other edge.
   PLACES. Front and back are laid on a tent over the body: from the shoulder line a quarter turn down, as deep as the body is
   there (nothing at the side, most at the centre), then straight down an ellipse as far round as the row or the body,
   whichever is more, with the side seam at the side. A sleeve is a tube round the arm, its cap on top. Anything
   else that is sewn to a piece already placed hangs from that seam (a peplum, a flounce), standing out in a cone if it is
   gathered. The engine then starts every stitched point halfway between its two places. */
import * as G from './geom.js';
import * as M from './model.js';
import { walkSide } from './walk.js';
import { meshPiece, delaunay, insidePolygon, polygonArea } from './sim/mesh.js';
import { garmentScene, Draping } from './sim/scenes.js';
import { strainOf } from './sim/cpu.js';
import { latheMesh } from './sim/collider.js';
import { PLACEHOLDER as PLACEHOLDER_FILE } from './body.js';

const PLACEHOLDER_VALUES = PLACEHOLDER_FILE.values;

const CM = 0.01, { PI, sin, cos, max, min, abs, round, hypot, atan2 } = Math;
const FAN = 20;                          // degrees between a sleeve's underarm edges from which it is read as a fan (a taste call: a plain sleeve tapers or widens by less)
export const DRAPE = { h: 0.02, off: 0.012, lift: 0.015, flare: 0.55, trial: 10, slowest: 50, longest: 12 };      // h: mesh edge, m; off: how far a panel starts from the body, m; lift: the same above the shoulders; flare: radians a gathered piece stands out; trial: steps timed before choosing; slowest: ms a step may take and still be shown live; longest: seconds of cloth time before giving up on rest
const NEAR = 0.05;                          // cm: two cuts of a seam nearer than this are one
const LEFT_OUT = ['lining', 'interfacing', 'overlay'];
const fail = (m) => { throw new M.DraperError(m); };

/* live while a sixtieth of a second of cloth takes no longer than `slowest` ms, which is 20 pictures a second or more */
export const modeFor = (ms, slowest = DRAPE.slowest) => (ms <= slowest ? 'live' : 'still');

/* ------------------------------------------------------------ materials */
/* The material a card gets at a mesh edge, and where it is from: what draper/sim/fit.js's Fitter gives, without its worker.
   results: every tuned result there is, the device's own first ([{ key, h, material }]); key: cardKey(card); guess: firstGuess(card). */
export function pickMaterial(key, h, results, guess) {
  const mine = results.filter((r) => r.key === key), at = mine.find((r) => r.h === h); if (at) return { material: at.material, from: 'tuned', h };
  const near = mine.slice().sort((a, b) => abs(a.h - h) - abs(b.h - h))[0]; return near ? { material: near.material, from: 'near', h: near.h } : { material: guess(), from: 'guess', h: null };
}

/* ------------------------------------------------------------ the demo body */
const ellipsePerimeter = (a, b) => PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));
/* The demo measurements of tools/draper/demos/measurements.json. PLACEHOLDER: round numbers, not anyone's body. */
export const PLACEHOLDER_BODY = PLACEHOLDER_VALUES;
/* what the arms are made from; a value that is missing is taken from the PLACEHOLDER and said */
export const ARM_NEEDS = ['upper_arm', 'arm_length', 'wrist'];
/* Two arms held out at `arm` degrees from straight down: turned shapes from the upper arm, the arm length and the wrist. */
function armsOf(joint, beta, r, long, wrist, inset) {
  const limb = latheMesh([[-0.03, 0.8 * r - inset], [0.02, r - inset], [0.45 * long, 0.85 * r - inset], [long, wrist - inset]], { segments: 32, axis: 1 });
  return [1, -1].map((e) => ({ indices: limb.indices, positions: Array.from(limb.positions, (_, i) => { const k = i - (i % 3), x = limb.positions[k], y = limb.positions[k + 1], z = limb.positions[k + 2]; return i % 3 === 0 ? e * (joint[0] + x * cos(beta) + y * sin(beta)) : i % 3 === 1 ? joint[1] + x * sin(beta) - y * cos(beta) : z; }) }));
}
/* THE BODY A GARMENT HANGS ON IS THE BODY IN HAND: the one the block is laid on and the style lines are drawn on
   (draper/body.js, by way of draper/body-now.js). This turns that body into what the engine needs and adds nothing of its own
   to the trunk: the same levels, the same half widths, the same front and back depths, in metres with y up.
     body     fromMeasurements() or fromScan()
     values   the measurements, for the arms and the height (cm). A body has no arms of its own: they are AUTHORED here, turned
              shapes held out at `arm` degrees, from upper_arm, arm_length and wrist. A missing one is the PLACEHOLDER's, and said.
     inset    makes the drawn body that much thinner (m), so cloth lying on it in flat pieces does not let it show through.
   A scan is used as it is. It has no arm marks, so sleeves are left out on it, and said.
   Returns { parts, marks, source, inputs: [{ id, value, kind, note }], sameAs: the body it was made from }.
   marks.dims(y) is [half width, half depth] with the DEEPER of front and back as the depth: the ellipse a panel starts on lies
   outside the body on both sides, and the cloth then falls onto the body's own shape. marks.depths(y) gives both. */
export function garmentBody(body, { values = {}, arm = 40, inset = 0 } = {}) {
  if (!body || !body.levels || !body.mesh) fail('There is no body to drape on.');
  const L = body.levels, inputs = [], say = (id, value, kind, note = '') => inputs.push({ id, value, kind, note });
  const tall = Number(values.height) > 0 ? Number(values.height) : PLACEHOLDER_VALUES.height; if (!(Number(values.height) > 0)) say('height', tall, 'placeholder', 'not measured: it only sets how high the body stands');
  const y0 = 0.82 * tall * CM - L.neck_point * CM, Y = (h) => y0 + h * CM, H = (y) => (y - y0) / CM;
  let parts, depths;
  if (typeof body.at === 'function') {
    depths = (y) => { const s = body.at(H(y)); return { a: s.a * CM, front: s.bf * CM, back: s.bb * CM }; };
    const hs = [...new Set([...Object.values(L), ...Array.from({ length: Math.floor(L.top - L.bottom) + 1 }, (_, i) => L.bottom + i)].map((h) => round(h * 1000) / 1000))].sort((p, q) => p - q), N = 64, positions = [], indices = [];
    for (const h of hs) { const s = body.at(h); for (let j = 0; j < N; j++) { const t = (j / N) * 2 * PI, c = cos(t); positions.push(max(0.002, s.a * CM - inset) * sin(t), Y(h), max(0.002, (c >= 0 ? s.bf : s.bb) * CM - inset) * c); } }
    for (let i = 0; i + 1 < hs.length; i++) for (let j = 0; j < N; j++) { const p = i * N + j, q = i * N + ((j + 1) % N); indices.push(p, q, p + N, q, q + N, p + N); }
    const cap = (i, h, up) => { const c = positions.length / 3; positions.push(0, Y(h), 0); for (let j = 0; j < N; j++) { const p = i * N + j, q = i * N + ((j + 1) % N); if (up) indices.push(c, p, q); else indices.push(c, q, p); } };
    cap(0, L.bottom, false); cap(hs.length - 1, L.top, true); parts = [{ positions, indices }];
  } else {
    const P = body.mesh.positions, positions = new Array(P.length); for (let i = 0; i < P.length; i += 3) { positions[i] = P[i] * CM; positions[i + 1] = Y(P[i + 1]); positions[i + 2] = P[i + 2] * CM; }
    parts = [{ positions, indices: Array.from(body.mesh.index) }]; const memo = new Map();
    depths = (y) => { const h = min(L.top - 0.5, max(L.bottom + 0.5, H(y))), key = round(h * 4); let d = memo.get(key); if (d) return d; let a = 0, front = 0, back = 0;
      for (const [side, hand] of [['front', 1], ['front', -1], ['back', 1], ['back', -1]]) { const q = body.quarter(key / 4, side, hand); if (!q) continue; for (const [x, z] of q.pts) { a = max(a, abs(x)); if (side === 'front') front = max(front, z); else back = max(back, -z); } }
      const n = (body.neckHalf || 6); d = { a: (a || n) * CM, front: (front > 0 ? front : n) * CM, back: (back > 0 ? back : n) * CM }; memo.set(key, d); return d; };
  }
  const dims = (y) => { const d = depths(y); return [d.a, max(d.front, d.back)]; }, top = Y(L.neck_point), chest = Y(L.underarm), floor = Y(L.bottom), marks = { top, neck: (body.neckHalf || 6) * CM, chest, dims, depths, floor, arm: null, height: Y, level: H };
  let source;
  if (typeof body.at === 'function') {
    const v = {}; for (const k of ARM_NEEDS) { const x = Number(values[k]); if (x > 0) { v[k] = x; say(k, x, body.placeholder ? 'placeholder' : 'measured', body.placeholder ? 'PLACEHOLDER value' : ''); } else { v[k] = PLACEHOLDER_VALUES[k]; say(k, v[k], 'placeholder', 'not measured: the PLACEHOLDER value stands in'); } }
    const beta = arm * (PI / 180), r = (v.upper_arm * CM) / (2 * PI), long = v.arm_length * CM, wrist = (v.wrist * CM) / (2 * PI), tip = body.at(L.shoulder_tip), joint = [tip.a * CM - 0.03, Y(L.shoulder_tip) - 0.035];
    say('arms', `${arm}°`, 'assumed', 'the body has no arms of its own: two turned shapes are added, held out from the shoulder tips');
    parts.push(...armsOf(joint, beta, r, long, wrist, inset));
    marks.arm = { joint, beta, radius: (t) => (t < 0.45 * long ? r + (0.85 * r - r) * max(0, t / (0.45 * long)) : 0.85 * r + (wrist - 0.85 * r) * min(1, (t - 0.45 * long) / (0.55 * long))), armpit: (joint[1] - chest - (r + 0.012) * sin(beta)) / cos(beta) };
    source = body.placeholder ? 'PLACEHOLDER: the body the block is laid on, from round numbers. Not anyone\'s body. Its arms are added.' : 'The body the block is laid on and the style lines are drawn on, from the measurements. Its arms are added.';
  } else { say('arms', 'none', 'assumed', 'a scan has no arm marks: sleeves are left out'); source = 'The scan the style lines are drawn on, as it is. Sleeves are left out: a scan has no arm marks.'; }
  return { parts, marks, source, inputs, sameAs: body };
}
/* A body from somewhere else: closed meshes in metres, y up, facing +z, and the marks a garment is placed by (see garmentBody). */
export function bodyFrom({ parts, positions, indices, marks, source = '' }) {
  const m = marks || {}, miss = ['top', 'neck', 'chest', 'dims'].filter((k) => m[k] == null); if (miss.length) fail(`The body mesh came without these marks: ${miss.join(', ')}.`);
  return { parts: parts || [{ positions, indices }], marks: m, source };
}

/* ------------------------------------------------------------ outlines and stitches */
/* Which pieces are draped, and why the others are not. */
export function chosen(pat) {
  const take = [], left = [];
  for (const [id, pc] of Object.entries(pat.pieces)) {
    const why = LEFT_OUT.includes(pc.fabric) ? `cut from the ${pc.fabric}` : pc.blank ? 'a cuff or band, which is folded double' : pc.from && /facing|lining|interfac/i.test(`${id} ${pc.name}`) ? 'a facing' : null;
    if (why) left.push({ piece: id, why }); else take.push(id);
  }
  return { take, left };
}
/* The stretches of a piece's outline in order: its edges, and for a dart the two legs in place of the mouth. */
function stretchesOf(pc) {
  return pc.edges.flatMap((e) => {
    const d = (pc.darts || []).find((k) => k.edge === e.id); if (!d) { const chain = M.edgeChain(pc, e); return [{ key: e.id, chain, len: G.chainLength(chain), spans: [] }]; }
    const o = pc.points[d.apex], a = pc.points[e.from], b = pc.points[e.to]; if (!o) fail(`Dart "${d.id}" has no apex.`);
    return [{ key: `${e.id}>`, dart: d.id, chain: [[a, o]], len: G.dist(a, o), spans: [] }, { key: `${e.id}<`, dart: d.id, chain: [[o, b]], len: G.dist(o, b), spans: [] }];
  });
}
/* Boundary points for every chosen piece, with the seams' stitches on them. Returns { cut: { [piece]: { stretches, pts (cm) } }, sewn, notes }.
   sewn: [{ id, kind, parts: [{ a: { piece, ids }, b: { piece, ids }, matched }], a: stitches, b: stitches, gather }], ids being boundary point numbers. */
function stitch(pat, ids, hcm) {
  const cut = {}, notes = [], sewn = [], on = (id) => ids.includes(id);
  for (const id of ids) cut[id] = { stretches: stretchesOf(pat.pieces[id]) };
  const stretch = (piece, edge) => cut[piece].stretches.find((s) => s.key === edge);
  const plain = (pat.seams || []).filter((s) => s.b !== 'mirror'), plan = [];
  for (const s of plain) {
    const pieces = [...s.a, ...s.b].map((r) => r.piece); if (!pieces.every(on)) { if (pieces.some(on)) notes.push(`Seam ${M.seamName(s)} is left open: ${pieces.filter((p) => !on(p)).map((p) => M.pieceName(pat, p)).join(', ')} is not draped.`); continue; }
    const A = walkSide(pat, s.a), B = walkSide(pat, s.b), all = [...A.steps, ...B.steps]; if (all.some((st) => stretch(st.piece, st.edge.id).spans.length)) { notes.push(`Seam ${M.seamName(s)} is left open: one of its edges is already sewn to something else.`); continue; }
    const shares = [...new Set([0, 1, ...A.steps.map((st) => st.from / A.length), ...B.steps.map((st) => st.from / B.length)])].sort((p, q) => p - q).filter((t, i, l) => !i || t - l[i - 1] > NEAR / min(A.length, B.length) || t === 1).filter((t, i, l) => t === 1 || l[i + 1] !== 1 || 1 - t > NEAR / min(A.length, B.length)), g = s.gather > 1.05 ? s.gather : 1, parts = []; let na = 0, nb = 0;
    for (let k = 0; k + 1 < shares.length; k++) {
      const t0 = shares[k], t1 = shares[k + 1], side = (W) => { const mid = ((t0 + t1) / 2) * W.length, st = W.steps.findLast((q) => q.from <= mid), sp = stretch(st.piece, st.edge.id), snap = (d) => (d < NEAR ? 0 : d > sp.len - NEAR ? sp.len : d), p0 = snap(t0 * W.length - st.from), p1 = snap(t1 * W.length - st.from); return { st, sp, lo: st.fwd ? p0 : sp.len - p1, hi: st.fwd ? p1 : sp.len - p0, len: p1 - p0 }; };
      const a = side(A), b = side(B), n = max(1, round(max(a.len, b.len / g) / hcm)), m = g > 1 ? max(n + 1, round(n * g)) : n; na += n; nb += m;
      a.sp.spans.push({ lo: a.lo, hi: a.hi, n }); b.sp.spans.push({ lo: b.lo, hi: b.hi, n: m }); parts.push({ a, b });
    }
    plan.push({ s, parts, g }); sewn.push({ id: s.id, name: M.seamName(s), kind: g > 1 ? 'gathered' : 'matched', a: na, b: nb, gather: g, ease: s.ease || 0, lengthA: A.length, lengthB: B.length, parts: [] });
  }
  /* the points: each stretch cut at its seams' ends, every part between two cuts into its number of edges */
  for (const id of ids) {
    const c = cut[id], pts = []; let dart = null;
    for (const sp of c.stretches) {
      const cuts = [0, sp.len, ...sp.spans.flatMap((q) => [q.lo, q.hi])].sort((p, q) => p - q).filter((d, i, l) => !i || d - l[i - 1] > 1e-6); sp.runs = [];
      if (sp.dart) { const twin = c.stretches.find((q) => q.dart === sp.dart && q !== sp); dart = max(1, round(max(sp.len, twin.len) / hcm)); }
      for (let k = 0; k + 1 < cuts.length; k++) {
        const lo = cuts[k], hi = cuts[k + 1], own = sp.spans.find((q) => abs(q.lo - lo) < 1e-4 && abs(q.hi - hi) < 1e-4), n = sp.dart ? dart : own ? own.n : max(1, round((hi - lo) / hcm)), from = pts.length;
        for (let j = 0; j < n; j++) pts.push(G.chainAt(sp.chain, lo + ((hi - lo) * j) / n).point);
        sp.runs.push({ lo, hi, n, from });
      }
    }
    if (pts.length < 3) fail(`${M.pieceName(pat, id)} is too small for a ${hcm} cm mesh.`);
    c.pts = pts; c.count = pts.length; for (const sp of c.stretches) for (const r of sp.runs) r.ids = Array.from({ length: r.n + 1 }, (_, j) => (r.from + j) % pts.length);
  }
  const idsOf = ({ st, sp, lo, hi }) => { const r = sp.runs.find((q) => abs(q.lo - lo) < 1e-4 && abs(q.hi - hi) < 1e-4); return { piece: st.piece, ids: st.fwd ? r.ids : r.ids.slice().reverse() }; };
  plan.forEach(({ parts, g }, k) => { sewn[k].parts = parts.map(({ a, b }) => ({ a: idsOf(a), b: idsOf(b), matched: g === 1 })); });
  /* a seam to the piece's own mirror image, a fold, and the legs of every dart */
  const whole = (piece, key) => { const sp = stretch(piece, key); return [sp.runs[0].ids[0], ...sp.runs.flatMap((r) => r.ids.slice(1))]; };
  for (const s of (pat.seams || []).filter((q) => q.b === 'mirror')) { if (!s.a.every((r) => on(r.piece))) continue; const st = walkSide(pat, s.a).steps, parts = st.map((q) => ({ piece: q.piece, ids: whole(q.piece, q.edge.id) })); sewn.push({ id: s.id, name: M.seamName(s), kind: 'mirror', a: parts.reduce((n, p) => n + p.ids.length - 1, 0), gather: 1, parts: parts.map((p) => ({ a: p, b: p, matched: true, across: true })) }); sewn[sewn.length - 1].b = sewn[sewn.length - 1].a; }
  for (const id of ids) {
    const pc = pat.pieces[id];
    for (const e of M.foldEdges(pc)) { const p = { piece: id, ids: whole(id, e) }; sewn.push({ id: `${id}/${e}`, name: `${M.pieceName(pat, id)}, fold`, kind: 'fold', a: p.ids.length - 1, b: p.ids.length - 1, gather: 1, parts: [{ a: p, b: p, matched: true, across: true }] }); }
    for (const d of pc.darts || []) { const a = whole(id, `${d.edge}>`).reverse(), b = whole(id, `${d.edge}<`); sewn.push({ id: `${id}/${d.id}`, name: `${M.pieceName(pat, id)}, ${M.label(d.id)}`, kind: 'dart', a: a.length - 1, b: b.length - 1, gather: 1, parts: [{ a: { piece: id, ids: a }, b: { piece: id, ids: b }, matched: true }] }); }
  }
  return { cut, sewn, notes };
}

/* ------------------------------------------------------------ meshes */
const key2 = (a, b, n) => (a < b ? a * n + b : b * n + a), turn = (X, a, b, c) => (X[2 * b] - X[2 * a]) * (X[2 * c + 1] - X[2 * a + 1]) - (X[2 * b + 1] - X[2 * a + 1]) * (X[2 * c] - X[2 * a]);
/* The mesh with every boundary edge in it. Two legs of a dart lie nearer each other than the mesh edge, and a plain Delaunay
   triangulation then joins points across the cut. Where that has happened the points are triangulated again and each missing
   edge is put back by turning the edges that cross it (Sloan 1993); what lies outside the outline is dropped after. */
export function secure(mesh, N, spin = 0) {
  const { X, n } = mesh, have = (tris) => { const s = new Set(); for (let t = 0; t < tris.length; t += 3) for (let k = 0; k < 3; k++) s.add(key2(tris[t + k], tris[t + (k + 1) % 3], n)); return s; };
  const miss = (tris) => { const s = have(tris), out = []; for (let i = 0; i < N; i++) if (!s.has(key2(i, (i + 1) % N, n))) out.push([i, (i + 1) % N]); return out; };
  if (!miss(mesh.tris).length) return { ...mesh, mended: 0 };
  const lean = [-1e-3 * sin(2 * spin), 1e-3 * cos(2 * spin)], J = new Float64Array(2 * n); for (let i = 0; i < n; i++) { const x = X[2 * i], y = X[2 * i + 1]; J[2 * i] = x + lean[0] * x + lean[1] * y; J[2 * i + 1] = y + lean[1] * x - lean[0] * y; }
  const T = delaunay(J), cross = (p, q, a, b) => turn(X, p, q, a) * turn(X, p, q, b) < 0 && turn(X, a, b, p) * turn(X, a, b, q) < 0, todo = miss(T);
  for (const [p, q] of todo) for (let guard = 0; guard < 400; guard++) {
    const at = new Map(); for (let t = 0; t < T.length; t += 3) for (let k = 0; k < 3; k++) at.set(T[t + k] * n + T[t + (k + 1) % 3], [t, T[t + (k + 2) % 3]]);
    if (at.has(p * n + q) || at.has(q * n + p)) break; let done = false;
    for (const [code, [t, c]] of at) { const a = Math.floor(code / n), b = code % n; if (a > b || a === p || a === q || b === p || b === q || !cross(p, q, a, b)) continue; const o = at.get(b * n + a); if (!o) continue; const [u, d] = o; if (turn(X, c, d, a) * turn(X, c, d, b) >= 0) continue; T[t] = a; T[t + 1] = d; T[t + 2] = c; T[u] = d; T[u + 1] = b; T[u + 2] = c; done = true; break; }
    if (!done) break;
  }
  const loop = Array.from({ length: N }, (_, i) => [X[2 * i], X[2 * i + 1]]), keep = [], h = mesh.h;
  for (let t = 0; t < T.length; t += 3) { const [i, j, k] = [T[t], T[t + 1], T[t + 2]]; if (turn(X, i, j, k) > 1e-6 * h * h && insidePolygon(loop, (X[2 * i] + X[2 * j] + X[2 * k]) / 3, (X[2 * i + 1] + X[2 * j + 1] + X[2 * k + 1]) / 3)) keep.push(i, j, k); }
  const left = miss(keep); if (left.length) fail(`The mesh could not be made to follow the outline at ${left.length} ${left.length === 1 ? 'place' : 'places'}.`);
  return { ...mesh, tris: Uint32Array.from(keep), mended: todo.length };
}
/* One piece's mesh in metres, y up, along its grain. `to[i]` is the mesh point of boundary point i. */
function meshOf(pc, c, h) {
  const flat = c.pts.map(([x, y]) => [x * CM, -y * CM]), ccw = polygonArea(flat) > 0, outline = ccw ? flat : flat.slice().reverse(), N = flat.length, to = (i) => (ccw ? i : N - 1 - i);
  const g = pc.grain && G.dist(pc.grain[0], pc.grain[1]) > 1e-6 ? G.unit(G.sub(pc.grain[1], pc.grain[0])) : [0, -1], spin = atan2(-g[0], -g[1]);      // warp along the grain line, in the mesh's own axes
  const quarter = ((spin % (PI / 2)) + PI / 2) % (PI / 2), grain = quarter > PI / 4 ? quarter - PI / 2 : quarter;      // a grid looks the same turned a quarter; which of its two ways is the warp, spin says
  return { mesh: secure(meshPiece({ outline, sampled: true, h, spin: grain }), N, grain), spin, to };
}

/* ------------------------------------------------------------ places */
/* the angle (from the front, towards the side) at a share f of half an ellipse's way round */
function ellipseAngle(a, b, f) {
  const n = 64, at = [0]; for (let i = 0; i < n; i++) { const t = (PI * (i + 0.5)) / n; at.push(at[i] + hypot(a * cos(t), b * sin(t))); }
  const want = min(1, max(0, f)) * at[n]; let i = 0; while (i < n - 1 && at[i + 1] < want) i++; return (PI * (i + (want - at[i]) / (at[i + 1] - at[i]))) / n;
}
const kindOf = (id, pc) => { const t = `${id} ${pc.name || ''}`; return /sleeve/i.test(t) ? 'sleeve' : /peplum|skirt|flounce|ruffle|frill|tier|pocket|collar/i.test(t) ? null : /front/i.test(t) ? 'front' : /back/i.test(t) ? 'back' : null; };
const rows = (poly) => (y) => { let lo = Infinity, hi = -Infinity; for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; if ((p[1] > y) !== (q[1] > y)) { const x = p[0] + ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1]); lo = min(lo, x); hi = max(hi, x); } } return hi > lo ? [lo, hi] : null; };

/* Where every point of every chosen piece starts. Returns { place: { [piece]: (x, y, e) → [X, Y, Z] }, order, notes } for the
   pieces it has a place for; e is 1 for the piece as drawn and −1 for its mirror image. */
function places(pat, ids, sewn, cut, body, opt) {
  const B = body.marks, notes = [], kinds = Object.fromEntries(ids.map((id) => [id, kindOf(id, pat.pieces[id])])), poly = (id) => M.outlinePoly(pat.pieces[id], 0.05), place = {}, frame = {};
  const seamsOf = (id) => (pat.seams || []).filter((s) => s.b !== 'mirror' && [...s.a, ...s.b].every((r) => ids.includes(r.piece)) && [...s.a, ...s.b].some((r) => r.piece === id));
  /* the body's front and back */
  const torso = ids.filter((id) => kinds[id] === 'front' || kinds[id] === 'back'), T = {};
  for (const id of torso) {
    const pc = pat.pieces[id], P = poly(id), xs = P.map((p) => p[0]), folds = M.foldEdges(pc), mid = (pat.seams || []).filter((s) => s.b === 'mirror' && s.a.some((r) => r.piece === id)).flatMap((s) => s.a.flatMap((r) => r.edges));
    const line = [...folds, ...mid].map((e) => M.edgeOf(pc, e)).flatMap((e) => [pc.points[e.from][0], pc.points[e.to][0]]), xc = line.length ? line.reduce((a, b) => a + b, 0) / line.length : min(...xs), way = (max(...xs) + min(...xs)) / 2 >= xc ? 1 : -1;
    /* the shoulder: the highest seam it shares with the other side of the body */
    let sh = null; const joins = []; for (const s of seamsOf(id)) { const other = [...s.a, ...s.b].find((r) => r.piece !== id); if (!other || !torso.includes(other.piece) || kinds[other.piece] === kinds[id]) continue; const run = [...s.a, ...s.b].find((r) => r.piece === id), st = M.runSteps(pat, run), ends = [pc.points[M.runStart(st)], pc.points[M.runEnd(st)]].sort((p, q) => abs(p[0] - xc) - abs(q[0] - xc)), y = (ends[0][1] + ends[1][1]) / 2, j = { y, ends, st }; joins.push(j); if (!sh || y < sh.y) sh = j; }
    /* the side: the other seams it shares with it, as how far from the centre they lie at each height */
    const side = joins.filter((j) => j !== sh).flatMap((j) => j.st.flatMap((q) => G.chainFlatten(M.edgeChain(pc, q.edge), 0.05))).map((p) => [(p[0] - xc) * way, p[1]]).sort((p, q) => p[1] - q[1]);
    const top = sh ? { px: abs(sh.ends[0][0] - xc), y: sh.ends[0][1], slope: (sh.ends[1][1] - sh.ends[0][1]) / max(1e-6, abs(sh.ends[1][0] - xc) - abs(sh.ends[0][0] - xc)) } : { px: 0, y: min(...P.map((p) => p[1])), slope: 0 };
    const wide = max(...xs.map((x) => (x - xc) * way)), across = (y) => { if (side.length < 2) return wide; if (y <= side[0][1]) return side[0][0]; let i = 1; while (i < side.length - 1 && side[i][1] < y) i++; const p = side[i - 1], q = side[i]; return y >= q[1] ? q[0] : p[0] + ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1] || 1); };
    T[id] = { xc, way, top, wide, across };
  }
  if (torso.length && !['front', 'back'].every((k) => torso.some((id) => kinds[id] === k))) notes.push('Only one side of the body is here, so it is laid on half the way round.');
  /* the ellipse a row lies on: the body's own at that height and `off` out from it, or as far round as the row is, whichever is more */
  const fit = (y, half) => { const [a, b] = B.dims(y).map((v) => v + opt.off), k = max(1, (2 * half) / (ellipsePerimeter(a, b) / 2)); return [k * a, k * b]; }, turnAt = B.top - 0.05, rho = B.dims(turnAt)[1] + opt.off;
  /* Above the armpit the body's side is where the arm joins it, so a point laid on the side line would start inside the arm.
     Such a point is moved straight forward (a front) or straight back (a back) to the arm's surface and `off` beyond it. */
  const clearOfArm = (X, Y, Z, back) => {
    const A = B.arm; if (!A) return [X, Y, Z]; const ux = sin(A.beta), uy = -cos(A.beta), rx = abs(X) - A.joint[0], ry = Y - A.joint[1], t = rx * ux + ry * uy; if (t < -0.03 - opt.off) return [X, Y, Z];
    const px = rx - t * ux, py = ry - t * uy, R = A.radius(max(0, t)) + opt.off, in2 = px * px + py * py; return in2 + Z * Z >= R * R ? [X, Y, Z] : [X, Y, (back ? -1 : 1) * Math.sqrt(R * R - in2)];
  };
  for (const id of torso) {
    const { xc, way, top, across } = T[id], back = kinds[id] === 'back';
    place[id] = (x, y, e) => {
      const px = (x - xc) * way, out = max(0, px - top.px), d0 = (y - (top.y + top.slope * out)) * CM, d = max(0, d0), yt = B.top + opt.lift - top.slope * out * CM + max(0, -d0), w = max(1, across(y)), past = max(0, px - w) * CM, f = (0.5 * min(px, w)) / w;
      const angle = (Y) => { const [a, b] = fit(min(Y, turnAt), w * CM), t = ellipseAngle(a, b, f); return [a, b, back ? PI - t : t]; }, first = angle(yt - d)[2];
      const turn = max(0.005, rho * abs(cos(first))), phi = d / turn, Y = phi < PI / 2 ? yt - turn * (1 - cos(phi)) : yt - turn - (d - (turn * PI) / 2), g = phi < PI / 2 ? sin(phi) : 1, [a, b, t] = angle(Y);
      return clearOfArm(e * (a * sin(t) + past), Y, b * g * cos(t) + (past ? (back ? -1 : 1) * opt.off : 0), back);
    };
    frame[id] = { kind: 'torso' };
  }
  /* sleeves: a tube round the arm, the cap on top, the underarm seam underneath */
  const armless = new Set();
  for (const id of ids.filter((q) => kinds[q] === 'sleeve')) {
    if (!B.arm) { notes.push(`${M.pieceName(pat, id)} is left out: this body has no arm to put a sleeve on.`); armless.add(id); continue; }
    const cap = seamsOf(id).find((s) => [...s.a, ...s.b].some((r) => torso.includes(r.piece))); if (!cap) { notes.push(`${M.pieceName(pat, id)} is not sewn to the body, so it has no place.`); continue; }
    const pc = pat.pieces[id], mine = cap.a.some((r) => r.piece === id) ? cap.a : cap.b, theirs = mine === cap.a ? cap.b : cap.a, st = mine.map((r) => M.runSteps(pat, r)), ends = [pc.points[M.runStart(st[0])], pc.points[M.runEnd(st[st.length - 1])]];
    const first = theirs[0].piece, frontFirst = kinds[first] === 'front', sign = (ends[0][0] > ends[1][0]) === frontFirst ? 1 : -1, yb = (ends[0][1] + ends[1][1]) / 2, xc = (ends[0][0] + ends[1][0]) / 2, wb = abs(ends[0][0] - ends[1][0]), A = B.arm, P = poly(id), bottom = max(...P.map((p) => p[1]));
    const u = [sin(A.beta), -cos(A.beta)], up = [cos(A.beta), sin(A.beta)];
    /* Below the cap every level row of the sleeve goes once round the arm, its two ends meeting underneath. The tube is as far
       round as the row, but widens by no more than half of what it gains in length: a sleeve that flares faster than that (a
       flutter) is pressed into the cone and stands in folds once it is let go. A tube wider than the arm lies on the arm's
       underside near the body and stands away above it, so that it starts clear of the side seam. */
    const row = rows(P), rb = (wb * CM) / (2 * PI);
    /* A sleeve slashed and spread from the hem is a fan: its two underarm edges run apart from a point above the cap, and its rows are
       arcs about that point, not level lines. Where the underarm edges open more than FAN degrees the sleeve is read that way: how far
       round the arm is the angle about the point, how far down the arm is the distance from it. A plain or tapered sleeve is read by level rows. */
    const fan = (() => {
      const capEdges = new Set(st.flat().map((k) => k.edge.id)), names = [M.runStart(st[0]), M.runEnd(st[st.length - 1])];
      const dirs = names.map((nm, i) => { const e2 = pc.edges.find((q) => !capEdges.has(q.id) && (q.from === nm || q.to === nm)); if (!e2 || e2.curve) return null; const o = pc.points[e2.from === nm ? e2.to : e2.from], d = [o[0] - ends[i][0], o[1] - ends[i][1]], l = hypot(d[0], d[1]); return l > 1e-6 ? [d[0] / l, d[1] / l] : null; });
      if (!dirs[0] || !dirs[1]) return null;
      const open = Math.acos(max(-1, min(1, dirs[0][0] * dirs[1][0] + dirs[0][1] * dirs[1][1]))), den = dirs[0][0] * dirs[1][1] - dirs[0][1] * dirs[1][0];
      if (open < (FAN * PI) / 180 || abs(den) < 1e-9) return null;
      const dx = ends[1][0] - ends[0][0], dy = ends[1][1] - ends[0][1], k = (dx * dirs[1][1] - dy * dirs[1][0]) / den, O = [ends[0][0] + dirs[0][0] * k, ends[0][1] + dirs[0][1] * k];
      if (k >= 0) return null;                                        // the edges run together below the cap: a tapered sleeve
      const bl = hypot(dirs[0][0] + dirs[1][0], dirs[0][1] + dirs[1][1]), bis = [(dirs[0][0] + dirs[1][0]) / bl, (dirs[0][1] + dirs[1][1]) / bl], rho = (hypot(ends[0][0] - O[0], ends[0][1] - O[1]) + hypot(ends[1][0] - O[0], ends[1][1] - O[1])) / 2;
      const ang = (x, y) => Math.atan2(bis[0] * (y - O[1]) - bis[1] * (x - O[0]), bis[0] * (x - O[0]) + bis[1] * (y - O[1])), right = ends[0][0] > ends[1][0] ? ends[0] : ends[1], turn = ang(right[0], right[1]) > 0 ? 1 : -1;
      return { O, rho, at: (x, y) => ({ rho: hypot(x - O[0], y - O[1]), frac: max(-1, min(1, (turn * ang(x, y)) / (open / 2))) }) };
    })();
    place[id] = (x, y, e) => {
      if (fan) {
        const q = fan.at(x, y), t = A.armpit + (q.rho - fan.rho) * CM, past = max(0, t - A.armpit), w = wb * max(1, q.rho / fan.rho), al = PI * q.frac * sign;
        const least = A.radius(t) + opt.off, R = max(least, min((w * CM) / (2 * PI), rb + 0.5 * past)), c = max(0, R - least - 0.5 * past) + R * cos(al);
        return [e * (A.joint[0] + u[0] * t + c * up[0]), A.joint[1] + u[1] * t + c * up[1], R * sin(al)];
      }
      const t = A.armpit + (y - yb) * CM, r = y > yb ? row(min(y, bottom - 0.05)) : null, w = r ? r[1] - r[0] : wb, al = (r ? PI * ((2 * (x - r[0])) / w - 1) : (PI * (x - xc)) / (wb / 2)) * sign, past = max(0, t - A.armpit);
      const least = A.radius(t) + opt.off, R = max(least, min((w * CM) / (2 * PI), rb + 0.5 * past)), c = max(0, R - least - 0.5 * past) + R * cos(al);
      return [e * (A.joint[0] + u[0] * t + c * up[0]), A.joint[1] + u[1] * t + c * up[1], R * sin(al)];
    };
    frame[id] = { kind: 'arm' };
  }
  /* everything else hangs from the seam that joins it to a piece already placed */
  const order = Object.keys(place), hang = [];
  for (let again = true; again;) {
    again = false;
    for (const id of ids) {
      if (place[id] || armless.has(id)) continue; const s = seamsOf(id).find((q) => [...q.a, ...q.b].some((r) => r.piece !== id && place[r.piece])); if (!s) continue;
      const mineA = s.a.some((r) => r.piece === id), mine = mineA ? s.a : s.b, theirs = mineA ? s.b : s.a; if (!theirs.every((r) => place[r.piece]) || !mine.every((r) => r.piece === id)) continue;
      const W = walkSide(pat, mine), line = W.steps.flatMap((q) => { const f = G.chainFlatten(M.edgeChain(pat.pieces[id], q.edge), 0.05); return q.fwd ? f : f.reverse(); }), at = [0]; for (let i = 1; i < line.length; i++) at.push(at[i - 1] + G.dist(line[i - 1], line[i]));
      const g = s.gather > 1.05 && !mineA ? opt.flare : 0, parent = theirs[0].piece, key = { id, seam: s.id, parent, mineA };
      place[id] = (x, y, e, own) => {
        let best = Infinity, share = 0; for (let i = 1; i < line.length; i++) { const p = line[i - 1], q = line[i], w = G.sub(q, p), L = G.dot(w, w) || 1, t = min(1, max(0, G.dot(G.sub([x, y], p), w) / L)), dd = G.dist([x, y], G.add(p, G.mul(w, t))); if (dd < best) { best = dd; share = (at[i - 1] + t * (at[i] - at[i - 1])) / at[at.length - 1]; } }
        const [bx, by, bz, ax] = own.from(key, share, e), far = best * CM, c = cos(g), sn = sin(g);
        if (frame[parent].kind === 'arm') { const A = B.arm, u = [e * sin(A.beta), -cos(A.beta)], rel = [bx - e * A.joint[0], by - A.joint[1]], t = rel[0] * u[0] + rel[1] * u[1], out = [rel[0] - t * u[0], rel[1] - t * u[1], bz], l = hypot(...out) || 1; return [bx + far * (c * u[0] + (sn * out[0]) / l), by + far * (c * u[1] + (sn * out[1]) / l), bz + (far * sn * out[2]) / l]; }
        const l = hypot(bx, bz) || 1; return [bx + (far * sn * bx) / l, by - far * c + ax, bz + (far * sn * bz) / l];
      };
      frame[id] = frame[parent]; order.push(id); hang.push(key); again = true;
    }
  }
  for (const id of ids) if (!place[id] && !armless.has(id)) notes.push(`${M.pieceName(pat, id)} has no place on the body: it is not a front, a back or a sleeve, and is not sewn to one.`);
  return { place, order, hang, notes };
}

/* ------------------------------------------------------------ the garment */
/* pattern: a draper pattern. material(id, piece) → an engine material. body: garmentBody() or bodyFrom().
   Returns { scene: { pieces, seams, body } for garmentScene (plain data), report }. */
export function drapeScene(pat, { h = DRAPE.h, material, body, off = DRAPE.off, lift = DRAPE.lift, flare = DRAPE.flare } = {}) {
  const { take, left } = chosen(pat); if (!take.length) fail('There is no piece to drape.');
  const first = stitch(pat, take, h / CM), where = places(pat, take, first.sewn, first.cut, body, { off, lift, flare }), ids = where.order; if (!ids.length) fail(`No piece has a place on the body. ${where.notes.join(' ')}`);
  const { cut, sewn, notes } = ids.length === take.length ? first : stitch(pat, ids, h / CM);
  const pieces = [], index = {}, meshes = {};
  for (const id of ids) {
    const pc = pat.pieces[id], m = meshes[id] = meshOf(pc, cut[id], h), two = M.foldEdges(pc).length > 0 || (pc.cut || 1) >= 2, stuff = material(id, pc);
    index[id] = {}; for (const e of two ? [1, -1] : [1]) { index[id][e] = pieces.length; pieces.push({ piece: id, name: M.pieceName(pat, id), side: e, mesh: { n: m.mesh.n, X: m.mesh.X, tris: m.mesh.tris, h }, material: stuff, grain: m.spin, at: new Float64Array(3 * m.mesh.n) }); }
  }
  /* places: the body's own pieces first, then what hangs from them, each from where its seam already is */
  const own = { from({ id, seam, parent, mineA }, share, e) {
    const s = sewn.find((q) => q.id === seam), line = this.lines[`${seam} ${e}`] ??= (() => { const out = []; let done = 0; const total = s.parts.reduce((n, p) => n + (mineA ? p.b : p.a).ids.length - 1, 0); for (const p of s.parts) { const side = mineA ? p.b : p.a, k = index[side.piece][e] ?? index[side.piece][1], at = pieces[k].at, to = meshes[side.piece].to; side.ids.forEach((i, j) => { if (j || !out.length) out.push([(done + j) / total, at[3 * to(i)], at[3 * to(i) + 1], at[3 * to(i) + 2]]); }); done += side.ids.length - 1; } return out; })();
    let i = 1; while (i < line.length - 1 && line[i][0] < share) i++; const p = line[i - 1], q = line[i], f = min(1, max(0, (share - p[0]) / (q[0] - p[0] || 1)));
    return [p[1] + f * (q[1] - p[1]), p[2] + f * (q[2] - p[2]), p[3] + f * (q[3] - p[3]), 0];
  }, lines: {} };
  for (const id of ids) for (const e of Object.keys(index[id]).map(Number)) { const p = pieces[index[id][e]], X = p.mesh.X; for (let i = 0; i < p.mesh.n; i++) p.at.set(where.place[id](X[2 * i] / CM, -X[2 * i + 1] / CM, e, own), 3 * i); }
  /* seams, by mesh point */
  const seams = [], lines = [];
  for (const s of sewn) for (const part of s.parts) {
    const A = part.a, B = part.b, ta = meshes[A.piece].to, tb = meshes[B.piece].to;
    if (part.across) { const k = index[A.piece]; if (k[-1] != null) seams.push({ a: { piece: k[1], ids: A.ids.map(ta) }, b: { piece: k[-1], ids: A.ids.map(ta) }, matched: true }); continue; }
    for (const e of [1, -1]) { const ka = index[A.piece][e], kb = index[B.piece][e]; if (ka == null || kb == null) { if (e === 1 || (ka == null) !== (kb == null)) notes.push(`Seam ${s.name}: one side is cut once and the other twice, so only one of the pair is sewn.`); continue; } seams.push({ a: { piece: ka, ids: A.ids.map(ta) }, b: { piece: kb, ids: B.ids.map(tb) }, matched: part.matched }); }
  }
  const points = pieces.reduce((n, p) => n + p.mesh.n, 0), triangles = pieces.reduce((n, p) => n + p.mesh.tris.length / 3, 0);
  return { scene: { pieces, seams, body: body.parts }, report: { h, pieces: ids.map((id) => ({ piece: id, name: M.pieceName(pat, id), copies: Object.keys(index[id]).length, points: meshes[id].mesh.n, triangles: meshes[id].mesh.tris.length / 3, mended: meshes[id].mesh.mended, material: pieces[index[id][1]].material })),
    left: [...left, ...take.filter((id) => !ids.includes(id)).map((id) => ({ piece: id, why: 'no place on the body' }))].map((l) => ({ ...l, name: M.pieceName(pat, l.piece) })), seams: sewn.map(({ parts, ...s }) => s), notes: [...new Set([...where.notes, ...notes])], spots: points, triangles } };
}
/* The garment as the engine runs it: { cloth, body, seams, moved }. */
export const build = (scene) => garmentScene(scene);
/* A garment being draped (draper/sim/scenes.js, Draping): step(), count(), rest. */
export const draping = (scene, opt) => new Draping(scene, opt);

/* ------------------------------------------------------------ the heat map */
/* strain: what strainOf gives (weft, warp, shear per triangle); tk: the piece of each triangle; tA: its area.
   Returns { per: stretch per triangle, the larger of warp and weft, as a share; most: { pct, piece, along }, pieces: [{ mean_pct, most_pct }] }.
   `most` leaves out the tightest 1 % of the cloth by area: a single triangle at a seam corner says nothing about the fit. */
export function readStrain(strain, tk, tA, count) {
  const nt = tk.length, per = new Float32Array(nt), pieces = Array.from({ length: count }, () => ({ area: 0, sum: 0, most: 0 })); let whole = 0;
  for (let q = 0; q < nt; q++) { const v = max(strain[3 * q], strain[3 * q + 1], 0), p = pieces[tk[q]]; per[q] = v; p.area += tA[q]; p.sum += v * tA[q]; if (v > p.most) p.most = v; whole += tA[q]; }
  const order = Array.from({ length: nt }, (_, q) => q).sort((a, b) => per[b] - per[a]); let skip = 0.01 * whole, at = order[0] ?? 0; for (const q of order) { at = q; skip -= tA[q]; if (skip <= 0) break; }
  return { per, most: nt ? { pct: 100 * per[at], piece: tk[at], along: strain[3 * at] >= strain[3 * at + 1] ? 'weft' : 'warp', peak_pct: 100 * per[order[0]] } : { pct: 0, piece: 0, along: 'warp', peak_pct: 0 }, pieces: pieces.map((p) => ({ mean_pct: p.area ? (100 * p.sum) / p.area : 0, most_pct: 100 * p.most })) };
}
export const strainMap = (cloth, x) => readStrain(strainOf(cloth, x), cloth.tk, cloth.tA, cloth.pieces.length);
/* the top of the scale for a map: the first round number that holds `most` */
export const scaleTop = (pct) => [0.5, 1, 2, 3, 5, 8, 10, 15, 20, 30, 40, 50, 60, 80, 100, 150, 200, 300].find((n) => n >= pct) ?? 500;
/* a colour between two, t from 0 to 1: [r, g, b] each 0 to 1 */
export const between = (lo, hi, t) => lo.map((v, k) => v + (hi[k] - v) * min(1, max(0, t)));
