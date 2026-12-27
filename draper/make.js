/* draper/make.js — operations that MAKE things: a new piece drafted from sizes (rectangle, flounce, cuff), a piece taken from
   another (facing, copy), a sleeve drafted to an armhole, and the marks inside a piece (lengthen/shorten line, drill hole).
   Pure. Every one is an operation in the sense of draper/ops.js: a pattern in, a new pattern and a report out.

   A new piece is laid to the right of what is there. Its edges have fixed names, given with each operation, so that a
   later step can pair them. */
import * as G from './geom.js';
import * as M from './model.js';
import { operation, locate, lineEnds, cutLine, layApart } from './ops.js';
import { walkSide } from './walk.js';

const fail = (m) => { throw new M.DraperError(m); };
const pos = (v, what) => { const n = Number(v); return n > 0 && Number.isFinite(n) ? n : fail(`${what} must be more than 0 cm.`); };
const R = (q) => [M.round(q[0]), M.round(q[1])];
const run = (piece, edges, start) => ({ piece, edges, start });

/* Where a new piece goes: at the end of the lowest row of pieces, or on a new row below when that row is 140 cm wide. */
const ROW = 140;
export function settle(p, id) {
  const pc = p.pieces[id], b = G.bounds(M.outlinePoly(pc, 0.1)), others = Object.entries(p.pieces).filter(([k]) => k !== id).map(([, q]) => ({ at: q.place || [0, 0], b: G.bounds(M.outlinePoly(q, 0.1)) }));
  if (!others.length) { pc.place = [0, 0]; return; }
  const top = Math.max(...others.map((o) => o.at[1])), row = others.filter((o) => o.at[1] >= top - 1), right = Math.max(...row.map((o) => o.at[0] + o.b.x1)), bottom = Math.max(...others.map((o) => o.at[1] + o.b.y1));
  pc.place = right + 4 + b.w <= ROW ? [M.round(right + 4 - b.x0, 1), M.round(top, 1)] : [M.round(-b.x0, 1), M.round(bottom + 6, 1)];
  clearOf(p, id, [1, 0]);
}
/* A piece just laid must not lie on another: where its cutting line's box comes within 1 cm of another piece's, it moves on along `dir`
   until it is clear (ops.js, layApart). Wide allowances are what the row's 4 cm does not cover. Only `place` changes. */
export function clearOf(p, id, dir, gap = 1) {
  const box = (pc) => { const at = pc.place || [0, 0], b = G.bounds(cutLine(pc, 0.05)); return { x0: b.x0 + at[0], y0: b.y0 + at[1], x1: b.x1 + at[0], y1: b.y1 + at[1] }; };
  const pc = p.pieces[id], t = layApart(Object.entries(p.pieces).filter(([k]) => k !== id).map(([, q]) => box(q)), box(pc), dir, gap);
  if (t > 0) pc.place = [M.round(pc.place[0] + dir[0] * t, 1), M.round(pc.place[1] + dir[1] * t, 1)];
}
function fresh(p, a, kind) {
  const id = a.piece; if (!id || !/^[\w-]+$/.test(id)) fail(`A ${kind} needs a name for the piece: letters, digits, _ or -.`);
  if (p.pieces[id]) fail(`There is already a piece "${id}".`);
  const cut = a.cut == null ? null : Number(a.cut); if (cut != null && !(Number.isInteger(cut) && cut > 0)) fail('cut is how many to cut: a whole number.');
  return { id, base: { name: a.name || M.label(id).replace(/^./, (c) => c.toUpperCase()), fabric: a.fabric || 'main', cut: cut || 1, sa: a.sa != null ? Number(a.sa) : 1.5 } };
}
/* A rectangle w by h with its corners at nw, ne, se, sw and its edges top, right, bottom, left. */
function rectPiece(base, w, h, o = {}) {
  const pc = { ...base, points: { nw: [0, 0], ne: [w, 0], se: [w, h], sw: [0, h] }, edges: [{ id: 'top', from: 'nw', to: 'ne' }, { id: 'right', from: 'ne', to: 'se' }, { id: 'bottom', from: 'se', to: 'sw' }, { id: 'left', from: 'sw', to: 'nw' }] };
  const g = o.grain || 'length';
  if (g === 'cross') pc.grain = [R([w * 0.2, h / 2]), R([w * 0.8, h / 2])]; else if (g === 'bias') { const k = Math.min(w, h) * 0.3; pc.grain = [R([w / 2 - k, h / 2 + k]), R([w / 2 + k, h / 2 - k])]; } else pc.grain = [R([Math.min(w / 2, 4), h * 0.85]), R([Math.min(w / 2, 4), h * 0.15])];
  if (o.fold) { if (!['left', 'right', 'top', 'bottom'].includes(o.fold)) fail('fold is one of: left, right, top, bottom.'); pc.fold = o.fold; }
  return pc;
}

/* ------------------------------------------------------------ rect
   { piece, width, height, fold?, cut?, fabric?, name?, sa?, grain?: length | cross | bias }
   width is across the page, height down it. With a fold, the piece is half of what is cut: the fold edge gets no allowance. */
export const rect = operation('Rectangle', (p, a, r) => {
  const { id, base } = fresh(p, a, 'rectangle'), w = pos(a.width, 'width'), h = pos(a.height, 'height');
  p.pieces[id] = rectPiece(base, w, h, { fold: a.fold, grain: a.grain }); settle(p, id); r.touch(id);
  if (a.fold) r.note(`${base.name} is cut on the fold: opened out it is ${(['left', 'right'].includes(a.fold) ? 2 * w : w).toFixed(1)} by ${(['top', 'bottom'].includes(a.fold) ? 2 * h : h).toFixed(1)} cm.`);
});

/* ------------------------------------------------------------ flounce
   { piece, inner, depth, sweep? (degrees, 360), fold?: yes, cut?, fabric?, name?, sa? }
   A ring, or part of one. `inner` is the length of the inner edge of ONE cut piece, opened out; `depth` is how far the outer
   edge is from it. sweep 360 is a full circle, 180 a half circle. Edges: inner, end_b, outer, end_a.
   A full circle has no ends, so it is drafted as a half on the fold. */
export const flounce = operation('Flounce', (p, a, r) => {
  const { id, base } = fresh(p, a, 'flounce'), inner = pos(a.inner, 'inner'), depth = pos(a.depth, 'depth'), sweep = a.sweep == null ? 360 : Number(a.sweep);
  if (!(sweep >= 10 && sweep <= 360)) fail('sweep is the angle of the whole piece, 10 to 360 degrees.');
  if (sweep > 359.9 && !a.fold) fail('A full circle has no end to its outline. Give fold=yes (a half circle on the fold), or cut two half circles: sweep=180 cut=2.');
  const ang = ((a.fold ? sweep / 2 : sweep) * Math.PI) / 180, ri = inner / ((sweep * Math.PI) / 180), ro = ri + depth, c = [ro, ro];
  /* the fold end points straight up the page, so the fold lies on the grain */
  const a0 = -Math.PI / 2, a1 = a0 + ang, at = (rr, t) => [c[0] + rr * Math.cos(t), c[1] + rr * Math.sin(t)];
  const pc = { ...base, sa: a.sa != null ? Number(a.sa) : 1, points: { inner_a: R(at(ri, a0)), inner_b: R(at(ri, a1)), outer_b: R(at(ro, a1)), outer_a: R(at(ro, a0)) }, edges: [{ id: 'inner', from: 'inner_a', to: 'inner_b' }, { id: 'end_b', from: 'inner_b', to: 'outer_b' }, { id: 'outer', from: 'outer_b', to: 'outer_a' }, { id: 'end_a', from: 'outer_a', to: 'inner_a' }] };
  M.setCurve(pc.edges[0], G.arcChain(c, ri, a0, a1)); M.setCurve(pc.edges[2], G.arcChain(c, ro, a1, a0));
  for (const e of pc.edges) if (e.curve) e.curve = e.curve.map(R);
  { const x = at((ri + ro) / 2, a0 + Math.min(0.3, ang / 3)); pc.grain = [R([x[0], x[1] + depth * 0.3]), R([x[0], x[1] - depth * 0.3])]; }
  if (a.fold) pc.fold = ang > Math.PI - 1e-6 ? ['end_a', 'end_b'] : 'end_a';
  p.pieces[id] = pc; settle(p, id); r.touch(id);
  r.note(`${base.name}: inner edge ${inner.toFixed(1)} cm on a radius of ${ri.toFixed(2)} cm, outer edge ${((ro * sweep * Math.PI) / 180).toFixed(1)} cm.`);
  return { radius: ri };
});

/* ------------------------------------------------------------ cuff
   { piece, length, depth, blank: face | folded, overlap?, cut?, fabric?, name?, sa? }
   A cuff or band. `length` is what it is sewn to; `overlap` is added at the right end for a fastening.
   blank=folded: one piece, twice the depth, folded along a line through its middle (drawn and printed as "fold").
   blank=face: the face only; the same piece is cut again for the inside. Which of the two it is has to be said.
   Edges: top (sewn on), overlap_top if there is an overlap, right, bottom, left. */
export const cuff = operation('Cuff', (p, a, r) => {
  const { id, base } = fresh(p, a, 'cuff'), L = pos(a.length, 'length'), d = pos(a.depth, 'depth'), over = a.overlap == null ? 0 : Number(a.overlap);
  if (!M.BLANKS.includes(a.blank)) fail('Say what the piece is: blank=folded (one piece, folded along its middle) or blank=face (the face; the inside is cut separately).');
  if (!(over >= 0)) fail('overlap is 0 cm or more.');
  const h = a.blank === 'folded' ? 2 * d : d, pc = rectPiece({ ...base, cut: a.cut == null ? (a.blank === 'folded' ? 2 : 4) : base.cut, sa: a.sa != null ? Number(a.sa) : 1 }, L + over, h, { grain: 'cross' });
  pc.blank = a.blank;
  if (over > 0) { pc.points.overlap = [L, 0]; pc.edges.splice(0, 1, { id: 'top', from: 'nw', to: 'overlap' }, { id: 'overlap_top', from: 'overlap', to: 'ne' }); }
  if (a.blank === 'folded') pc.lines = [{ id: 'fold', kind: 'fold', a: [0, d], b: [L + over, d] }];
  p.pieces[id] = pc; settle(p, id); r.touch(id);
  r.note(a.blank === 'folded' ? `${base.name} is a folded blank: ${(L + over).toFixed(1)} by ${h.toFixed(1)} cm, folded to ${d.toFixed(1)} cm deep. Cut ${pc.cut}.` : `${base.name} is the face only, ${(L + over).toFixed(1)} by ${d.toFixed(1)} cm. Cut ${pc.cut}: a face and an inside for each.`);
});

/* ------------------------------------------------------------ copy and delete
   copy-piece { piece, as, name?, fabric?, cut? }: the same outline, darts and marks as a new piece. Its seams are not copied. */
export const copyPiece = operation('Copy piece', (p, a, r) => {
  const src = M.pieceOf(p, a.piece), { id, base } = fresh(p, { ...a, piece: a.as, name: a.name || `${src.name || M.label(a.piece)}, ${a.fabric || 'copy'}` }, 'copy');
  const pc = { ...M.clone(src), name: base.name }; if (a.fabric) pc.fabric = a.fabric; if (a.cut != null) pc.cut = base.cut;
  for (const e of pc.edges) delete e.notches;
  pc.from = a.piece; p.pieces[id] = pc; settle(p, id); r.touch(id);
  r.note(`${base.name} has the outline of ${src.name || a.piece}. It is in no seam yet.`);
});
export const deletePiece = operation('Delete piece', (p, a, r) => {
  M.pieceOf(p, a.piece); if (Object.keys(p.pieces).length < 2) fail('It is the only piece.');
  const uses = (s) => [s.a, s.b, s.runs].some((l) => Array.isArray(l) && l.some((k) => k.piece === a.piece));
  const gone = [...p.seams, ...p.finishes].filter(uses).map((s) => s.id);
  p.seams = p.seams.filter((s) => !uses(s)); p.finishes = p.finishes.filter((s) => !uses(s));
  for (const s of [...p.seams, ...p.finishes]) if (s.after) s.after = s.after.filter((x) => !gone.includes(x));
  delete p.pieces[a.piece]; if (gone.length) r.note(`Gone with it: ${gone.map(M.label).join(', ')}.`);
});

/* ------------------------------------------------------------ facing
   { piece, edges: [ids, in outline order], width, as?, name?, fabric?, sa? }
   A facing for an edge (a neckline, an armhole): the strip of the piece that lies within `width` of it, as a new piece.
   Its ends follow the neighbouring edges of the piece, and it inherits a fold it touches. Edges: the faced ones under their own
   names, then end_b, inner, end_a. The faced edge and its facing are paired as a seam, so the walk holds them to one length. */
export const facing = operation('Facing', (p, a, r) => {
  const src = M.pieceOf(p, a.piece), w = pos(a.width, 'width'), ids = a.edges && a.edges.length ? a.edges : fail('Name the edge to face: edges=neck.');
  const { id, base } = fresh(p, { ...a, piece: a.as || M.freePiece(p, `${a.piece}_facing`), name: a.name || `${src.name || M.label(a.piece)} facing` }, 'facing');
  const n = src.edges.length, i0 = M.edgeIndex(src, ids[0]); if (i0 < 0) M.edgeOf(src, ids[0]);
  ids.forEach((e, k) => { const want = src.edges[(i0 + k) % n]; if (want.id !== e) fail(`"${e}" does not follow "${ids[k - 1]}" on the outline.`); if (M.isMouth(src, e)) fail(`"${e}" is the mouth of a dart. Close the dart, or face each side of it.`); });
  if (ids.length >= n - 1) fail('The facing would take the whole outline.');
  const faced = ids.map((e) => M.edgeOf(src, e)), prev = src.edges[(i0 + n - 1) % n], next = src.edges[(i0 + ids.length) % n], o = M.orientation(src);
  const inward = (t) => G.mul(G.perp(t), o);                                   // perp of the tangent, towards the inside
  /* the inner line: every cubic or line of the faced edges, moved in by w */
  const thirds = (c) => { if (G.isLine(c)) return [c]; const [x, rest] = G.segSplit(c, 1 / 3), [y, z] = G.segSplit(rest, 1 / 2); return [x, y, z]; };
  const chain = faced.flatMap((e) => M.edgeChain(src, e)).flatMap(thirds), moved = chain.map((s) => {
    if (G.isLine(s)) { const d = G.mul(inward(G.unit(G.sub(s[1], s[0]))), w); return [G.add(s[0], d), G.add(s[1], d)]; }
    const q = [0, 1 / 3, 2 / 3, 1].map((t) => G.add(G.segPoint(s, t), G.mul(inward(G.unit(G.segTangent(s, t))), w)));
    /* the cubic through four points at t = 0, 1/3, 2/3, 1 */
    return [q[0], G.mul(G.add(G.add(G.mul(q[0], -5), G.mul(q[1], 18)), G.add(G.mul(q[2], -9), G.mul(q[3], 2))), 1 / 6), G.mul(G.add(G.add(G.mul(q[0], 2), G.mul(q[1], -9)), G.add(G.mul(q[2], 18), G.mul(q[3], -5))), 1 / 6), q[3]];
  });
  for (let k = 0; k + 1 < moved.length; k++) { const m = G.lerp(G.segEnd(moved[k]), moved[k + 1][0], 0.5); moved[k][moved[k].length - 1] = m; moved[k + 1][0] = m; }
  /* each end runs along the neighbouring edge, from the corner to where the inner line meets it */
  const endOn = (edge, corner, far, atStart) => {
    const ch = M.edgeChain(src, edge), seg = atStart ? moved[0] : moved[moved.length - 1], q = atStart ? seg[0] : G.segEnd(seg), t = G.unit(G.segTangent(seg, atStart ? 0 : 1)), dir = G.mul(t, atStart ? -1 : 1);
    let best = null; for (const h of G.chainCrossings(ch, G.sub(q, G.mul(dir, w * 2)), G.add(q, G.mul(dir, w * 6)), true)) { const d = G.dist(h.point, q); if (!best || d < best.d) best = { d, at: h.at, point: h.point }; }
    if (!best) { const nn = G.chainNearest(ch, q); if (nn.d > w) fail(`The facing is too wide for this piece: ${w} cm from "${ids[atStart ? 0 : ids.length - 1]}" runs off it.`); best = { at: nn.at, point: nn.point }; }
    const L = G.chainLength(ch), fromCorner = G.dist(G.chainStart(ch), src.points[corner]) < 1e-9; const part = fromCorner ? G.chainSplit(ch, Math.min(L, Math.max(1e-6, best.at)))[0] : G.chainReverse(G.chainSplit(ch, Math.min(L - 1e-6, Math.max(0, best.at)))[1]);
    if (atStart) moved[0][0] = best.point; else moved[moved.length - 1][moved[moved.length - 1].length - 1] = best.point;
    return part;                                                                // from the corner outwards
  };
  const startCorner = faced[0].from, endCorner = faced[faced.length - 1].to;
  const endA = endOn(prev, startCorner, null, true), endB = endOn(next, endCorner, null, false);
  const pc = { ...base, sa: a.sa != null ? Number(a.sa) : (src.sa != null ? src.sa : 1.5), points: {}, edges: [] };
  for (const e of faced) { pc.points[e.from] = src.points[e.from].slice(); pc.points[e.to] = src.points[e.to].slice(); const c = { id: e.id, from: e.from, to: e.to }; if (e.curve) c.curve = M.clone(e.curve); c.sa = M.allowanceOf(src, e); pc.edges.push(c); }
  pc.points.inner_b = R(G.chainEnd(endB)); pc.points.inner_a = R(G.chainEnd(endA));
  const eb = { id: 'end_b', from: endCorner, to: 'inner_b', sa: M.allowanceOf(src, next) }, ei = { id: 'inner', from: 'inner_b', to: 'inner_a', sa: 0 }, ea = { id: 'end_a', from: 'inner_a', to: startCorner, sa: M.allowanceOf(src, prev) };
  endB[endB.length - 1][endB[endB.length - 1].length - 1] = pc.points.inner_b; endA[endA.length - 1][endA[endA.length - 1].length - 1] = pc.points.inner_a;
  M.setCurve(eb, endB); M.setCurve(ea, G.chainReverse(endA)); const back = G.chainReverse(moved); back[0][0] = pc.points.inner_b; back[back.length - 1][back[back.length - 1].length - 1] = pc.points.inner_a; M.setCurve(ei, back);
  for (const e of [eb, ei, ea]) if (e.curve) e.curve = e.curve.map(R);
  pc.edges.push(eb, ei, ea);
  const fold = M.foldEdges(src), mine = [fold.includes(prev.id) && 'end_a', fold.includes(next.id) && 'end_b'].filter(Boolean); if (mine.length) pc.fold = mine.length === 1 ? mine[0] : mine;
  pc.cut = a.cut != null ? base.cut : src.cut || 1; if (src.mirror) pc.mirror = true; pc.fabric = a.fabric || src.fabric || 'main'; pc.from = a.piece;
  if (src.grain) { const u = G.unit(G.sub(src.grain[1], src.grain[0])), poly = G.chainFlatten(pc.edges.flatMap((e) => M.edgeChain(pc, e)), 0.05), c = spot(poly), k = Math.min(3, w * 0.4); pc.grain = [R(G.sub(c, G.mul(u, k))), R(G.add(c, G.mul(u, k)))]; }
  p.pieces[id] = pc; settle(p, id); r.touch(id);
  const sid = M.freeStep(p, `${ids[0]}_facing`), first = src.edges[i0];
  p.seams.push({ id: sid, name: `${M.label(ids.join(' + '))} facing`, a: [run(a.piece, ids, first.from)], b: [run(id, ids, first.from)], note: 'Right sides together; trim, clip the curve, turn and understitch.' });
  p.finishes = p.finishes.filter((f) => { const hit = f.runs.some((k) => k.piece === a.piece && k.edges.some((e) => ids.includes(e))); if (hit) r.note(`The finish "${M.label(f.id)}" is replaced by the facing.`); return !hit; });
  r.note(`${base.name}: ${w} cm wide. Its inner edge is left raw in the pattern (no allowance): finish it by zigzag or by turning it under.`);
  return { piece: id, seam: sid };
});
/* A point well inside a polygon. */
function spot(poly) {
  const c = G.polyCentroid(poly); if (G.inPoly(poly, c)) return c; const b = G.bounds(poly); let best = c, bd = -1;
  for (let i = 1; i < 16; i++) for (let j = 1; j < 16; j++) { const q = [b.x0 + (b.w * i) / 16, b.y0 + (b.h * j) / 16]; if (!G.inPoly(poly, q)) continue; const d = Math.min(...poly.map((k) => G.dist(k, q))); if (d > bd) { bd = d; best = q; } }
  return best;
}

/* ------------------------------------------------------------ sleeve
   { piece, front: {piece, edge}, back: {piece, edge}, length, wrist, ease? (2), height?, name?, fabric?, sa? }
   A set-in sleeve drafted to the two armholes it is sewn into. The cap is as long as the armholes plus the ease, shared
   between front and back by their lengths. `height` is the cap height; left out, it is a third of the armhole.
   Corners: back_underarm, crown, front_underarm, front_wrist, back_wrist. Edges: cap_back, cap_front, underarm_front, wrist,
   underarm_back. It makes two seams, "<piece>_cap" (ease stored) and "<piece>_underarm", with match points at the crown and on
   both halves of the cap, and takes the place of an armhole finish. */
const capCurve = (w, H, k1, k2) => [[0, 0], [w * k1, 0], [w * (1 - k2), H], [w, H]];
function capWidth(T, H, k1, k2) {
  if (!(T > H * 1.02)) fail(`The cap is ${H.toFixed(1)} cm high, which a cap edge of ${T.toFixed(1)} cm cannot reach. Give a lower height.`);
  let lo = 0, hi = Math.sqrt(T * T - H * H); for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (G.segLength(capCurve(m, H, k1, k2)) < T) lo = m; else hi = m; } return (lo + hi) / 2;
}
export const sleeve = operation('Sleeve', (p, a, r) => {
  const { id, base } = fresh(p, a, 'sleeve'), len = pos(a.length, 'length'), wrist = pos(a.wrist, 'wrist'), ease = a.ease == null ? 2 : Number(a.ease);
  if (!(ease >= 0 && ease <= 8)) fail('ease is how much longer the cap is than the armhole: 0 to 8 cm.');
  const side = (s, what) => { if (!s || !s.piece || !s.edge) fail(`Name the ${what} armhole: ${what}=piece/edge.`); const pc = M.pieceOf(p, s.piece), e = M.edgeOf(pc, s.edge), up = pc.points[e.from][1] <= pc.points[e.to][1]; return { ...s, pc, e, L: M.edgeLength(pc, e), top: up ? e.from : e.to, low: up ? e.to : e.from }; };
  const F = side(a.front, 'front'), B = side(a.back, 'back'), arm = F.L + B.L, H = a.height == null ? arm / 3 : pos(a.height, 'height');
  if (H >= len) fail('The sleeve is shorter than its cap is high.');
  const Tf = F.L + (ease * F.L) / arm, Tb = B.L + (ease * B.L) / arm, wf = capWidth(Tf, H, 0.4, 0.5), wb = capWidth(Tb, H, 0.46, 0.4), xm = (wf - wb) / 2;
  if (wrist > (wf + wb) * 3) fail('The wrist is more than three times the upper arm. Draft it narrower and spread it.');
  const sx = wb + Math.max(0, wrist / 2 - xm - wb), P = (x, y) => R([x + sx, y]);
  const cf = capCurve(wf, H, 0.4, 0.5).map((q) => P(q[0], q[1])), cb = capCurve(wb, H, 0.46, 0.4).map((q) => P(-q[0], q[1]));
  const pc = { ...base, cut: a.cut == null ? 2 : base.cut, mirror: true, points: { back_underarm: cb[3], crown: cf[0], front_underarm: cf[3], front_wrist: P(xm + wrist / 2, len), back_wrist: P(xm - wrist / 2, len) },
    edges: [{ id: 'cap_back', from: 'back_underarm', to: 'crown', curve: [cb[2], cb[1]], sa: 1 }, { id: 'cap_front', from: 'crown', to: 'front_underarm', curve: [cf[1], cf[2]], sa: 1 }, { id: 'underarm_front', from: 'front_underarm', to: 'front_wrist' }, { id: 'wrist', from: 'front_wrist', to: 'back_wrist', sa: 1 }, { id: 'underarm_back', from: 'back_wrist', to: 'back_underarm' }],
    grain: [P(0, H + (len - H) * 0.8), P(0, H * 0.6)], lines: [{ id: 'lengthen', kind: 'lengthen', a: P(xm - (wb + wrist / 2) / 2 - 0.0, H + (len - H) * 0.45), b: P(xm + (wf + wrist / 2) / 2, H + (len - H) * 0.45) }] };
  p.pieces[id] = pc; clipLine(pc, pc.lines[0]); settle(p, id); r.touch(id);
  /* the cap seam, walked from the front underarm over the crown to the back underarm */
  const cap = M.freeStep(p, `${id}_cap`), under = M.freeStep(p, `${id}_underarm`);
  p.seams.push({ id: cap, name: `${base.name} into the armhole`, a: [run(F.piece, [F.e.id], F.low), run(B.piece, [B.e.id], B.top)], b: [run(id, ['cap_front', 'cap_back'], 'front_underarm')], ease: M.round(ease, 3), note: `The cap is ${ease} cm longer than the armhole. Ease it in between the match points, most of it over the crown.` });
  p.seams.push({ id: under, name: `${base.name} underarm`, a: [run(id, ['underarm_front'], 'front_underarm')], b: [run(id, ['underarm_back'], 'back_underarm')] });
  p.finishes = p.finishes.filter((f) => { const hit = f.runs.some((k) => (k.piece === F.piece && k.edges.includes(F.e.id)) || (k.piece === B.piece && k.edges.includes(B.e.id))); if (hit) r.note(`The finish "${M.label(f.id)}" is replaced by the sleeve.`); return !hit; });
  /* numbered match points: front cap, crown at the shoulder, back cap */
  const used = new Set(Object.values(p.pieces).flatMap((q) => q.edges.flatMap((e) => (e.notches || []).map((k) => k.id)))), next = () => { for (let i = 1; ; i++) if (!used.has(String(i))) { used.add(String(i)); return String(i); } };
  const A = walkSide(p, p.seams[p.seams.length - 2].a), Bw = walkSide(p, p.seams[p.seams.length - 2].b), s = M.seamOf(p, cap); s.notches = [];
  const put = (W, d, n) => { const q = W.steps.find((k, i) => d <= k.from + k.length + 1e-9 || i === W.steps.length - 1), k = d - q.from; (q.edge.notches ||= []).push({ id: n, at: M.round(Math.max(0, Math.min(q.length, q.fwd ? k : q.length - k))) }); q.edge.notches.sort((x, y) => x.at - y.at); };
  for (const [da, db] of [[F.L * 0.4, Tf * 0.4], [F.L, Tf], [F.L + B.L * 0.6, Tf + Tb * 0.6]]) { const n = next(); put(A, da, n); put(Bw, db, n); s.notches.push([n, n]); }
  r.touch(F.piece); r.touch(B.piece);
  r.note(`${base.name}: armhole ${arm.toFixed(1)} cm (front ${F.L.toFixed(1)}, back ${B.L.toFixed(1)}), cap ${(Tf + Tb).toFixed(1)} cm, ease ${ease} cm. Cap height ${H.toFixed(1)} cm, upper arm ${(wf + wb).toFixed(1)} cm wide.`);
  return { piece: id, seam: cap, capHeight: H, upperArm: wf + wb };
});

/* ------------------------------------------------------------ lines and holes inside a piece */
/* Trim a line to the outline: its ends go to where it crosses the stitching line. */
function clipLine(pc, l) {
  const hits = pc.edges.flatMap((e) => G.chainCrossings(M.edgeChain(pc, e), l.a, l.b).map((h) => h)).filter((h, i, all) => all.findIndex((k) => G.dist(k.point, h.point) < 1e-3) === i).sort((x, y) => x.u - y.u);
  if (hits.length < 2) fail('The line does not cross the piece.');
  l.a = R(hits[0].point); l.b = R(hits[hits.length - 1].point);
}
/* lengthen-line { piece, line: [p, q], name? }: where the piece is cut to make it longer or shorter. Drawn from edge to edge. */
export const lengthenLine = operation('Lengthen/shorten line', (p, a, r) => {
  const pc = M.pieceOf(p, a.piece); if (!a.line || a.line.length < 2) fail('Give the line as two points: line=0,30/20,30.');
  const l = { id: M.freeName((n) => (pc.lines || []).some((k) => k.id === n), a.name || 'lengthen'), kind: 'lengthen', a: a.line[0].slice(), b: a.line[1].slice() };
  clipLine(pc, l); for (const d of pc.darts || []) { const f = M.dartInfo(pc, d); if (G.segsCross(l.a, l.b, f.from, f.apex) || G.segsCross(l.a, l.b, f.to, f.apex)) r.note(`The line crosses the dart "${M.label(d.id)}": lengthening there will need the dart trued afterwards.`); }
  (pc.lines ||= []).push(l); r.touch(a.piece); return { line: l.id };
});
/* lengthen { piece, by, line? }: cut along the piece's lengthen/shorten line and move the two sides apart by `by` cm (negative
   shortens). The line stays where it was, on the side that did not move. Do the same to every piece that shares a seam with it. */
export const lengthen = operation('Lengthen', (p, a, r) => {
  const pc = M.pieceOf(p, a.piece), ls = (pc.lines || []).filter((l) => l.kind === 'lengthen'), l = a.on ? ls.find((k) => k.id === a.on) : ls[0];
  if (!l) fail(a.on ? `No lengthen/shorten line "${a.on}" on ${pc.name || a.piece}.` : `${pc.name || a.piece} has no lengthen/shorten line. Add one first: lengthen-line.`);
  const by = Number(a.by); if (!Number.isFinite(by) || by === 0) fail('Give how much, in cm: by=2 lengthens, by=-1.5 shortens.');
  /* everything past the line moves square to it; an edge that crosses the line is redrawn between its moved and unmoved ends,
     which is the truing a paper pattern gets after it is cut and spread */
  let n = G.unit(G.perp(G.sub(l.b, l.a))); if (n[1] < -1e-9 || (Math.abs(n[1]) < 1e-9 && n[0] < 0)) n = G.mul(n, -1);
  const past = (q) => G.dot(G.sub(q, l.a), n) > 1e-6, d = G.mul(n, by), mv = (q) => (past(q) ? R(G.add(q, d)) : q);
  const room = Math.min(...Object.values(pc.points).filter(past).map((q) => G.dot(G.sub(q, l.a), n)));
  if (by < 0 && -by >= room - 0.1) fail(`There are only ${Math.max(0, room).toFixed(1)} cm below the line before the next corner: shorten by less, or move the line.`);
  for (const k of Object.keys(pc.points)) pc.points[k] = mv(pc.points[k]);
  for (const e of pc.edges) if (e.curve) e.curve = e.curve.map(mv);
  for (const m of pc.marks || []) m.at = mv(m.at);
  for (const k of pc.lines || []) if (k !== l) { k.a = mv(k.a); k.b = mv(k.b); }
  if (pc.grain && pc.grain.every(past)) pc.grain = pc.grain.map(mv);
  for (const e of pc.edges) { const L = M.edgeLength(pc, e); if (e.notches) e.notches = e.notches.filter((k) => k.at <= L + 1e-6); }
  r.touch(a.piece); r.note(`${pc.name || a.piece} is ${Math.abs(by)} cm ${by > 0 ? 'longer' : 'shorter'} at its lengthen/shorten line. Do the same to every piece it is sewn to along its length.`);
});
/* drill { piece, at, name? }: a drill hole, a mark inside the piece (a pocket corner, a placement). Dart points are drilled without being asked. */
export const drill = operation('Drill hole', (p, a, r) => {
  const pc = M.pieceOf(p, a.piece), at = typeof a.at === 'string' ? (pc.points[a.at] || fail(`No point "${a.at}".`)) : a.at;
  if (!Array.isArray(at) || !at.every(Number.isFinite)) fail('Give the place: at=x,y or at=point:name.');
  if (!G.inPoly(M.outlinePoly(pc, 0.05), at)) fail('The hole would be outside the piece.');
  const id = M.freeName((n) => (pc.marks || []).some((k) => k.id === n), a.name || 'drill'); (pc.marks ||= []).push({ id, kind: 'drill', at: R(at), ...(a.name ? { label: M.label(a.name) } : {}) }); r.touch(a.piece); return { mark: id };
});
/* Every drill hole of a piece: the ones put there, and one at each dart point, set back from the tip so the hole is sewn in. */
export const DRILL_BACK = 1.3;
export function drillHoles(pc) {
  const out = (pc.marks || []).filter((m) => m.kind === 'drill').map((m) => ({ at: m.at, label: m.label || '' }));
  for (const d of pc.darts || []) { const f = M.dartInfo(pc, d), mid = G.lerp(f.from, f.to, 0.5), L = G.dist(mid, f.apex); if (L > DRILL_BACK * 2) out.push({ at: G.lerp(f.apex, mid, DRILL_BACK / L), label: '', dart: d.id }); }
  return out;
}

/* ------------------------------------------------------------ small things about seams and finishes */
/* blank { piece, as: face | folded }: says what a cuff or band is: the face alone, or a blank folded along its middle. */
/* A NOTE: a decision, or a remark, written into the list of steps so the history says what was chosen and why. It changes
   nothing in the pattern. `about` names what was decided (a question's code) and `choice` the answer taken; "-" as the choice
   means the answer was taken back and the question is open again (draper/project.js, settleChoices). */
export const note = operation('Note', (p, a, r) => {
  const t = String(a.text ?? '').trim(); if (!t) fail('A note needs its text: text="…".'); if (a.choice !== undefined && !a.about) fail('A note with a choice says what it is about: about=…');
  r.note(a.about ? `Decided, ${a.about}: ${t}` : `Note: ${t}`);
});
export const setBlank = operation('Blank', (p, a, r) => { const pc = M.pieceOf(p, a.piece); if (!M.BLANKS.includes(a.as)) fail('as is face or folded.'); pc.blank = a.as; r.touch(a.piece); });
export const easeSeam = operation('Ease', (p, a) => { const s = M.seamOf(p, a.seam), e = Number(a.amount); if (s.b === 'mirror') fail('A seam to its own mirror image has no ease.'); if (!Number.isFinite(e) || Math.abs(e) > 20) fail('Give the ease in cm: how much longer side b is.'); delete s.gather; if (e) s.ease = e; else delete s.ease; });
/* finish { edges: [{piece, edge}…], method, id? }: an edge that is hemmed, bound or left raw, for the sewing order. */
export const finishEdges = operation('Finish', (p, a) => {
  if (!a.edges || !a.edges.length || !a.method) fail('Name the edges and the method: finish edges=front/hem,back/hem method="twin needle".');
  const runs = a.edges.map((s) => { const e = M.edgeOf(M.pieceOf(p, s.piece), s.edge); if (M.isMouth(p.pieces[s.piece], e.id)) fail('That edge is the mouth of a dart.'); return run(s.piece, [e.id], e.from); });
  const taken = p.finishes.filter((f) => f.runs.some((k) => runs.some((q) => q.piece === k.piece && k.edges.includes(q.edges[0])))); p.finishes = p.finishes.filter((f) => !taken.includes(f));
  const id = M.freeStep(p, a.id || a.edges[0].edge); p.finishes.push({ id, method: a.method, runs }); return { finish: id };
});
export { locate, lineEnds };
