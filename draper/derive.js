/* draper/derive.js — pieces and marks DERIVED from the pattern in hand: a lining for a piece, an interfacing for a piece or
   for an edge, and a closure on a seam with the place of every hook, snap or loop. Pure. Each is an operation in the sense
   of draper/ops.js: a pattern in, a new pattern and a report out.

   The numbers named here (how far apart hooks sit, how much allowance an interfacing keeps) are ordinary practice. None was
   measured, and each is a constant with a name so that it can be changed in one place. */
import * as G from './geom.js';
import * as M from './model.js';
import { operation } from './ops.js';
import { facing, clearOf } from './make.js';
import { walkSide } from './walk.js';

const fail = (m) => { throw new M.DraperError(m); };
const R = (q) => [M.round(q[0]), M.round(q[1])];
const run = (piece, edges, start) => ({ piece, edges, start });

export const LINING_SHORTER = 2;          // cm a lining's hem sits above the shell's
export const INTERFACING_SA = 0.3;        // cm of allowance an interfacing keeps, so it is caught by the seam and adds no bulk
export const STRIP_WIDTH = 2.5;           // cm, an interfacing strip along an edge when no width is given
export const HARDWARE = {                 // first: cm below the top of the opening; spacing: cm between
  hooks: { first: 0.6, spacing: 2.5, a: 'hook', b: 'eye', one: 'hook and eye', word: 'hooks and eyes' },
  snaps: { first: 0.6, spacing: 4, a: 'snap', b: 'snap', one: 'snap', word: 'snaps' },
  lacing: { first: 0.6, spacing: 2.5, a: 'loop', b: 'loop', one: 'loop', word: 'lacing loops' },
  zipper: { first: 0, spacing: 0, word: 'a zipper' },
};
export const CLOSURES = Object.keys(HARDWARE);

/* Where a new piece goes: to the right of everything there is. */
function settle(p, id) {
  const pc = p.pieces[id], b = G.bounds(M.outlinePoly(pc, 0.1)), others = Object.entries(p.pieces).filter(([k]) => k !== id).map(([, q]) => ({ at: q.place || [0, 0], b: G.bounds(M.outlinePoly(q, 0.1)) }));
  if (!others.length) { pc.place = [0, 0]; return; }
  const bottom = Math.max(...others.map((o) => o.at[1] + o.b.y1)); pc.place = [M.round(-b.x0, 1), M.round(bottom + 6, 1)];
  clearOf(p, id, [0, 1]);                                            // wide allowances: on down until the cutting lines are clear
}
const newId = (p, want, base) => { const id = want || M.freePiece(p, base); if (!/^[\w-]+$/.test(id)) fail('A piece name is letters, digits, _ or -.'); if (p.pieces[id]) fail(`There is already a piece "${id}".`); return id; };
/* The pieces made by `facing` from this piece: [{ id, piece, seam, edges }], the faced edges in outline order. */
export function facingsOf(p, id) {
  return Object.entries(p.pieces).filter(([, f]) => f.from === id && ['inner', 'end_a', 'end_b'].every((e) => M.edgeIndex(f, e) >= 0)).map(([fid, f]) => {
    const seam = (p.seams || []).find((s) => Array.isArray(s.b) && s.a.length === 1 && s.b.length === 1 && s.a[0].piece === id && s.b[0].piece === fid);
    return { id: fid, piece: f, seam, edges: f.edges.map((e) => e.id).filter((e) => !['inner', 'end_a', 'end_b'].includes(e)) };
  });
}
/* The hem edges of a piece: the ones a finish called a hem runs along, or that are named hem or bottom. */
export function hemEdges(p, id) {
  const pc = M.pieceOf(p, id), named = new Set((p.finishes || []).filter((f) => /hem/i.test(`${f.id} ${f.method || ''}`) && !/or join/i.test(f.method || '')).flatMap((f) => f.runs.filter((k) => k.piece === id).flatMap((k) => k.edges)));
  return pc.edges.filter((e) => !M.isMouth(pc, e.id) && (named.has(e.id) || /^(hem|bottom)(_\d+)*$/.test(e.id))).map((e) => e.id);
}

/* ------------------------------------------------------------ lining
   { piece, as?, ease?, shorter? }
   The piece again in the fabric "lining", as a new piece that knows where it came from (`from`).
     shorter  cm its hem is raised (2 where the piece has a hem edge, else nothing): the hem's corners move straight up
     ease     cm added across at the centre (the fold, or the centre seam) for a pleat that lets the body move. 0 unless given.
   Where the piece has a facing, the facing's area is taken out: the lining ends at the facing's inner edge, the two get a
   1 cm allowance there and are paired as a seam. When that cannot be drawn the lining is the whole piece, and the note says so. */
export const lining = operation('Lining', (p, a, r) => {
  const src = M.pieceOf(p, a.piece); if (src.fabric === 'lining' || src.fabric === 'interfacing') fail(`${src.name || a.piece} is itself ${src.fabric}.`);
  const id = newId(p, a.as, `${a.piece}_lining`), pc = { ...M.clone(src), name: `${src.name || M.label(a.piece)}, lining`, fabric: 'lining', from: a.piece };
  for (const e of pc.edges) delete e.notches; delete pc.marks; delete pc.place; delete pc.blank; if (pc.lines) pc.lines = pc.lines.filter((l) => l.kind === 'lengthen');
  const hems = hemEdges(p, a.piece), shorter = a.shorter == null ? (hems.length ? LINING_SHORTER : 0) : Number(a.shorter), ease = a.ease == null ? 0 : Number(a.ease);
  if (!(shorter >= 0) || !(ease >= 0)) fail('shorter and ease are 0 cm or more.');
  if (shorter > 0) {
    if (!hems.length) fail(`${src.name || a.piece} has no hem edge (an edge called hem or bottom, or one a hem finish runs along), so there is nothing to raise.`);
    const moved = new Set(hems.flatMap((h) => { const e = M.edgeOf(pc, h); return [e.from, e.to]; })), up = (q) => R([q[0], q[1] - shorter]);
    const room = Math.min(...[...moved].map((k) => pc.points[k][1])) - Math.min(...Object.values(pc.points).map((q) => q[1]));
    if (shorter >= room) fail(`The piece is only ${room.toFixed(1)} cm long above its hem.`);
    for (const k of moved) pc.points[k] = up(pc.points[k]); for (const h of hems) { const e = M.edgeOf(pc, h); if (e.curve) e.curve = e.curve.map(up); }
    r.note(`The lining's hem is ${shorter} cm above the shell's.`);
  }
  let taken = 0; const fs = facingsOf(p, a.piece), joins = [];
  for (const f of fs) {
    try { const sid = subtract(p, pc, id, f); taken++; joins.push(sid); r.note(`The lining stops at the inner edge of ${f.piece.name || f.id}. Both have a 1 cm allowance there, and the two are paired as the seam "${M.label(sid)}".`); r.touch(f.id); } catch (x) {
      if (!(x instanceof M.DraperError)) throw x; r.note(`! The facing ${f.piece.name || f.id} could not be taken out of the lining (${x.message}) The lining is the WHOLE piece there: trim it to the facing by hand, or line to the edge and leave the facing out.`);
    }
  }
  if (ease > 0) {
    const centre = M.foldEdges(pc).map((e) => M.edgeOf(pc, e))[0] || pc.edges.find((e) => /cent(re|er)/.test(e.id) && !M.isMouth(pc, e.id) && !/waist|hem/.test(e.id));
    if (!centre) fail('Ease is added as a pleat at the centre, and this piece has no centre edge or fold. Leave ease out.');
    const xs = Object.values(pc.points).map((q) => q[0]), cx = pc.points[centre.from][0], out = cx <= (Math.min(...xs) + Math.max(...xs)) / 2 ? -1 : 1;
    for (const k of new Set([centre.from, centre.to])) pc.points[k] = R([pc.points[k][0] + out * ease, pc.points[k][1]]);
    if (centre.curve) centre.curve = centre.curve.map((q) => R([q[0] + out * ease, q[1]]));
    /* a seam to a facing that starts at the centre is now longer on the lining's side by the pleat: say so on the seam */
    for (const sid of joins) { const s = M.seamOf(p, sid), w = walkSide({ ...p, pieces: { ...p.pieces, [id]: pc } }, s.b).length - walkSide(p, s.a).length; if (Math.abs(w) > 0.01) { s.ease = M.round(w, 3); s.note = `${s.note} The lining is ${w.toFixed(1)} cm longer here: that is the pleat at the centre.`; } }
    r.note(`${ease} cm is added at ${M.label(centre.id)} for movement${M.foldEdges(pc).length ? ` (${2 * ease} cm opened out)` : ''}: fold it into a pleat at the neck and the waist. The edges beside it are that much longer than the shell's.`);
  }
  p.pieces[id] = pc; settle(p, id); r.touch(id);
  if (!fs.length) r.note(`${pc.name} has the outline of ${src.name || a.piece}${shorter ? ', shorter at the hem' : ''}. It is in no seam: it is sewn as the shell is.`);
  return { piece: id, facings: taken, shorter, ease };
});
/* Take the facing's area out of the lining piece pc, and pair the new edge with the facing's inner edge. */
function subtract(p, pc, id, f) {
  const n = pc.edges.length, i0 = M.edgeIndex(pc, f.edges[0]); if (i0 < 0) fail('the faced edge is not on the piece any more.');
  f.edges.forEach((e, k) => { if (pc.edges[(i0 + k) % n].id !== e) fail('its edges are not in the piece\'s order.'); });
  const prev = pc.edges[(i0 + n - 1) % n], next = pc.edges[(i0 + f.edges.length) % n];
  if (prev === next || M.isMouth(pc, prev.id) || M.isMouth(pc, next.id)) fail('a dart lies beside the faced edge.');
  const fp = f.piece, la = M.edgeLength(fp, M.edgeOf(fp, 'end_a')), lb = M.edgeLength(fp, M.edgeOf(fp, 'end_b')), cp = M.edgeChain(pc, prev), cn = M.edgeChain(pc, next), Lp = G.chainLength(cp), Ln = G.chainLength(cn);
  if (la >= Lp - 0.05 || lb >= Ln - 0.05) fail('the facing runs the whole length of the edge beside it.');
  const keepPrev = G.chainSplit(cp, Lp - la)[0], keepNext = G.chainSplit(cn, lb)[1], A = fp.points.inner_a.slice(), B = fp.points.inner_b.slice();
  if (G.dist(G.chainEnd(keepPrev), A) > 0.05 || G.dist(G.chainStart(keepNext), B) > 0.05) fail('the facing no longer lies on the piece: it was changed after it was made.');
  const pa = M.freePoint(pc, 'facing_a'); pc.points[pa] = A; const pb = M.freePoint(pc, 'facing_b'); pc.points[pb] = B;
  keepPrev[keepPrev.length - 1][keepPrev[keepPrev.length - 1].length - 1] = A; keepNext[0][0] = B;
  const line = { id: M.freeEdge(pc, 'facing_line'), from: pa, to: pb, sa: 1 }, inner = G.chainReverse(M.edgeChain(fp, M.edgeOf(fp, 'inner')));
  M.setCurve(line, inner); prev.to = pa; M.setCurve(prev, keepPrev); next.from = pb; M.setCurve(next, keepNext);
  for (const e of [prev, next]) if (e.curve) e.curve = e.curve.map(R);
  const gone = f.edges.map((e) => M.edgeOf(pc, e)), dead = new Set(gone.flatMap((e) => [e.from, e.to]));
  pc.edges.splice(pc.edges.indexOf(gone[0]), 0, line); pc.edges = pc.edges.filter((e) => !gone.includes(e));
  for (const k of dead) if (!pc.edges.some((e) => e.from === k || e.to === k) && !(pc.darts || []).some((d) => d.apex === k)) delete pc.points[k];
  const fi = M.edgeOf(p.pieces[f.id], 'inner'); fi.sa = 1;
  const sid = M.freeStep(p, `${id}_to_facing`); p.seams.push({ id: sid, name: `${M.label(id)} to its facing`, a: [run(f.id, ['inner'], 'inner_b')], b: [run(id, [line.id], pb)], note: 'Right sides together. Press the allowance towards the lining.' });
  return sid;
}

/* ------------------------------------------------------------ interfacing
   { piece, edges?, width?, as? }
   Without edges: the whole piece again (a facing, a cuff, a collar, a band) in "interfacing", cut as the piece is, keeping 0.3 cm
   of every allowance. With edges: a strip `width` cm wide along them (a placket for hooks, a hem), drawn as a facing is. */
export const interfacing = operation('Interfacing', (p, a, r) => {
  const src = M.pieceOf(p, a.piece); if (src.fabric === 'interfacing') fail(`${src.name || a.piece} is itself interfacing.`);
  const strip = a.edges && a.edges.length, id = newId(p, a.as, strip ? `${a.piece}_${a.edges[0]}_interfacing` : `${a.piece}_interfacing`);
  let pc;
  if (strip) {
    const w = a.width == null ? STRIP_WIDTH : Number(a.width); if (!(w > 0)) fail('width must be more than 0 cm.');
    const made = facing(p, { piece: a.piece, edges: a.edges, width: w, as: id }).pattern; pc = made.pieces[id];   // the strip of a facing, without its seam
    pc.name = `${src.name || M.label(a.piece)} ${M.label(a.edges.join(' + '))} interfacing`; delete pc.place;
    r.note(`${pc.name}: a strip ${w} cm wide along ${M.label(a.edges.join(' + '))}, ${M.edgeLength(pc, M.edgeOf(pc, a.edges[0])).toFixed(1)} cm long. Fuse or baste it to the wrong side before the edge is sewn.`);
  } else {
    if (a.width != null) fail('width is for a strip along edges. Name the edges, or leave width out.');
    pc = { ...M.clone(src), name: `${src.name || M.label(a.piece)}, interfacing` }; delete pc.marks; delete pc.place;
    r.note(`${pc.name}: the outline of ${src.name || a.piece}, cut ${pc.cut || 1}${src.blank === 'folded' ? '. The piece is a folded blank: the interfacing covers both halves; cut it along the fold line to stiffen the outer half only' : ''}. Fuse or baste it to the wrong side before any seam.`);
  }
  for (const e of pc.edges) { delete e.notches; delete e.sa; if (e.id === 'inner' && strip) e.sa = 0; }
  pc.sa = INTERFACING_SA; pc.fabric = 'interfacing'; pc.from = a.piece; pc.interfaces = strip ? a.edges.slice() : true;
  p.pieces[id] = pc; settle(p, id); r.touch(id);
  return { piece: id };
});

/* ------------------------------------------------------------ closure
   { seam, kind: hooks | snaps | lacing | zipper, spacing?, from?, to?, why? }
   Marks the seam as the opening and works out where the hardware goes. Everything is in cm along the seam FROM ITS TOP (the
   end that is higher on the page): opening = { from, to }, hardware = [{ at }]. The first piece of hardware is 0.6 cm below
   the top of the opening and the rest follow at the spacing, as many as fit. Each place is also a mark on the pieces, so it is
   drawn and printed. A zipper is refused unless `why` says why nothing else would do. */
export const closure = operation('Closure', (p, a, r) => {
  const s = M.seamOf(p, a.seam), H = HARDWARE[a.kind] || fail(`A closure is one of: ${CLOSURES.join(', ')}.`);
  if (a.kind === 'zipper' && !(a.why && String(a.why).trim())) fail('Zippers are avoided here. If only a zipper would work, say why: why="…". Otherwise use hooks, snaps or lacing.');
  const A = walkSide(p, s.a), B = s.b === 'mirror' ? null : walkSide(p, s.b), L = A.length;
  const at = (W, d) => { const k = W.steps.find((q, i) => d <= q.from + q.length + 1e-9 || i === W.steps.length - 1), pc = p.pieces[k.piece], t = Math.max(0, Math.min(k.length, d - k.from)); return { piece: k.piece, point: G.chainAt(M.edgeChain(pc, k.edge), k.fwd ? t : k.length - t).point }; };
  const top = at(A, 0).point[1] <= at(A, L).point[1] ? 'start' : 'end', from = a.from == null ? 0 : Number(a.from), to = a.to == null ? L : Number(a.to);
  if (!(from >= 0 && to > from && to <= L + 0.01)) fail(`The opening runs from and to places on the seam, which is ${L.toFixed(1)} cm long: 0 ≤ from < to ≤ ${L.toFixed(1)}.`);
  const spacing = a.spacing == null ? H.spacing : Number(a.spacing); if (a.kind !== 'zipper' && !(spacing >= 0.5)) fail('spacing is 0.5 cm or more.');
  for (const pc of Object.values(p.pieces)) if (pc.marks) { pc.marks = pc.marks.filter((m) => m.closure !== s.id); if (!pc.marks.length) delete pc.marks; }
  s.closure = a.kind; s.opening = { from: M.round(from, 2), to: M.round(Math.min(to, L), 2), top }; s.hardware = [];
  if (a.kind === 'zipper') { s.why = String(a.why).trim(); r.note(`! ${M.seamName(s)} closes with a zipper, ${(to - from).toFixed(1)} cm, because: ${s.why}`); return { count: 0 }; }
  delete s.why;
  for (let d = from + H.first; d <= to + 1e-6; d += spacing) s.hardware.push({ at: M.round(d, 2) });
  if (!s.hardware.length) fail(`The opening is ${(to - from).toFixed(1)} cm: too short for a ${H.one}.`);
  const put = (W, word, k) => s.hardware.forEach((h, i) => {
    const d = (top === 'start' ? h.at : L - h.at) * k, q = at(W, d), pc = p.pieces[q.piece];
    (pc.marks ||= []).push({ id: M.freeName((n) => pc.marks.some((m) => m.id === n), `${s.id}_${i + 1}`), at: R(q.point), label: `${word} ${i + 1}`, closure: s.id }); r.touch(q.piece);
  });
  if (B) { put(A, H.a, 1); put(B, H.b, B.length / L); } else put(A, H.a === H.b ? H.a : `${H.a}/${H.b}`, 1);
  r.note(`${M.seamName(s)} is the opening: ${(to - from).toFixed(1)} cm of its ${L.toFixed(1)} cm, closed with ${s.hardware.length} ${H.word}, the first ${H.first} cm below the top and then every ${spacing} cm. The spacing is ordinary practice, not measured.`);
  return { count: s.hardware.length };
});
