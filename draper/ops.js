/* draper/ops.js — the geometry operations. Pure: every one takes a pattern and returns a NEW pattern plus a report.

     const { pattern, report } = slashPivot(pat, { ... })
     report = { op, ok, changed: [piece ids], broken: [{ seam, what }], notes: [text], walk: [seam walk after] }

   `broken` lists every seam that walked clean before and does not now, and every reference the operation could not
   carry over. An operation that cannot be done at all throws a DraperError saying why; the pattern is never half-changed.

   A LOCATION names a place on a piece's outline: { edge, at } (cm from the edge's start), { point } or { xy } (the
   nearest place on the outline). A dart's mouth is never a location. */
import * as G from './geom.js';
import * as M from './model.js';
import { walkAll, walkSide, insideAngle, TOLERANCE } from './walk.js';

const { DraperError } = M;
const fail = (m) => { throw new DraperError(m); };
const SNAP = 0.01;                       // a cut nearer than this to a point uses the point
const deg = (a) => (a * 180) / Math.PI;
const mm = (x) => `${(x * 10).toFixed(1)} mm`;

/* ------------------------------------------------------------ the wrapper every operation runs in */
function operation(op, body) {
  return (pat, args = {}) => {
    const before = M.validate(pat);
    if (before.errors.length) fail(`The pattern has errors: ${before.errors[0]}`);
    const was = new Map(walkAll(pat).map((w) => [w.id, w]));
    const p = M.clone(pat), notes = [], broken = [], changed = new Set();
    p.seams ||= []; p.finishes ||= [];
    const extra = body(p, args, { note: (t) => notes.push(t), broke: (seam, what) => broken.push({ seam, what }), touch: (id) => changed.add(id) }) || {};
    fuseRuns(p);
    const after = M.validate(p);
    if (after.errors.length) fail(`${op} would leave the pattern broken: ${after.errors[0]}`);
    const walk = walkAll(p);
    for (const w of walk) { const old = was.get(w.id); if (!w.ok && (!old || old.ok)) for (const q of w.problems) broken.push({ seam: w.id, what: q }); }
    for (const w of walk) { const old = was.get(w.id); if (w.ok && old && old.ok && Math.abs(w.mismatch - old.mismatch) > 0.005) notes.push(`Seam ${M.label(w.id)}: the difference between its sides is now ${mm(w.mismatch)} (was ${mm(old.mismatch)}).`); }
    for (const w of after.warnings) if (!before.warnings.includes(w)) notes.push(w);
    return { pattern: p, report: { op, ok: broken.length === 0, changed: [...changed].filter((id) => p.pieces[id]), broken, notes, walk, ...extra } };
  };
}

/* Two neighbouring runs on one piece whose edges follow on are one run. */
function fuseRuns(p) {
  M.eachRunList(p, (runs) => {
    const out = [];
    for (const r of runs) {
      const last = out[out.length - 1];
      if (last && last.piece === r.piece) {
        const joined = { piece: r.piece, edges: [...last.edges, ...r.edges], start: last.start };
        try {
          const a = M.runSteps(p, last), b = M.runSteps(p, r);
          if (a[0].fwd === b[0].fwd && M.runSteps(p, joined).length) { out[out.length - 1] = joined; continue; }
        } catch (x) { if (!(x instanceof DraperError)) throw x; }
      }
      out.push(r);
    }
    return out;
  });
}

/* ------------------------------------------------------------ places on the outline */
function locate(piece, loc) {
  if (!loc) fail('No place on the outline was given.');
  if (loc.point != null) {
    const i = piece.edges.findIndex((e) => e.from === loc.point);
    if (i < 0) fail(`"${loc.point}" is not a corner of the outline.`);
    return { edge: piece.edges[i].id, at: 0, point: loc.point };
  }
  if (loc.edge != null) {
    const e = M.edgeOf(piece, loc.edge), L = M.edgeLength(piece, e);
    if (M.isMouth(piece, e.id)) fail(`"${e.id}" is the mouth of a dart. Choose a place on another edge.`);
    const at = loc.at != null ? loc.at : L / 2;
    if (!(at >= -SNAP && at <= L + SNAP)) fail(`${at} cm is off the edge "${e.id}" (${L.toFixed(2)} cm long).`);
    return { edge: e.id, at: Math.max(0, Math.min(L, at)) };
  }
  if (loc.xy) {
    let best = null;
    for (const e of piece.edges) { if (M.isMouth(piece, e.id)) continue; const n = G.chainNearest(M.edgeChain(piece, e), loc.xy); if (!best || n.d < best.d) best = { d: n.d, edge: e.id, at: n.at }; }
    return { edge: best.edge, at: best.at };
  }
  return fail('A place needs an edge, a point or an xy.');
}
export const placePoint = (piece, loc) => { const l = locate(piece, loc); return l.point ? piece.points[l.point] : G.chainAt(M.edgeChain(piece, M.edgeOf(piece, l.edge)), l.at).point; };

/* Make a corner at a place: returns the point's name. The edge keeps its id for its first part; the rest is
   "<id>_2", and every seam and finish that used the edge now uses both. */
function cut(p, pid, l, base) {
  const piece = p.pieces[pid];
  if (l.point) return l.point;
  const i = M.edgeIndex(piece, l.edge), e = piece.edges[i], chain = M.edgeChain(piece, e), L = G.chainLength(chain);
  if (l.at < SNAP) return e.from;
  if (l.at > L - SNAP) return e.to;
  const [a, b] = G.chainSplit(chain, l.at);
  const name = M.freePoint(piece, base || `${e.id}_cut`), id2 = M.freeEdge(piece, `${e.id}_2`);
  piece.points[name] = G.chainEnd(a).slice();
  const e2 = { ...e, id: id2, from: name, to: e.to }; delete e2.curve; delete e2.notches;
  const n1 = [], n2 = [];
  for (const n of e.notches || []) (n.at <= l.at + 1e-9 ? n1 : n2).push(n.at <= l.at + 1e-9 ? n : { ...n, at: n.at - l.at });
  e.to = name; delete e.curve; delete e.notches;
  M.setCurve(e, a); M.setCurve(e2, b);
  if (n1.length) e.notches = n1; if (n2.length) e2.notches = n2;
  piece.edges.splice(i + 1, 0, e2);
  const fold = M.foldEdges(piece); if (fold.includes(e.id)) piece.fold = fold.flatMap((f) => (f === e.id ? [e.id, id2] : [f]));
  // both halves, in the order the run walks them
  M.eachRunList(p, (runs) => runs.map((r) => {
    if (r.piece !== pid || !r.edges.includes(e.id)) return r;
    const fwd = M.edgeOf(piece, r.edges[0]).from === r.start;
    return { ...r, edges: r.edges.flatMap((x) => (x === e.id ? (fwd ? [e.id, id2] : [id2, e.id]) : [x])) };
  }));
  return name;
}
/* Two cuts on one piece: the later one on a shared edge first, so the other's distance still holds. */
function cutTwo(p, pid, l1, l2, b1, b2) {
  if (l1.edge === l2.edge && !l1.point && !l2.point && l2.at > l1.at) { const v2 = cut(p, pid, l2, b2), v1 = cut(p, pid, l1, b1); return [v1, v2]; }
  const v1 = cut(p, pid, l1, b1);
  return [v1, cut(p, pid, l2, b2)];
}

/* The outline's edges from corner a round to corner b, in outline order. */
function pathBetween(piece, a, b) {
  const n = piece.edges.length, s = piece.edges.findIndex((e) => e.from === a), out = [];
  if (s < 0) fail(`"${a}" is not a corner of the outline.`);
  for (let k = 0; k < n; k++) { const e = piece.edges[(s + k) % n]; out.push(e); if (e.to === b) return out; }
  return fail(`"${b}" is not a corner of the outline.`);
}
const pathPoly = (piece, edges) => { const p = []; for (const e of edges) p.push(...G.chainFlatten(M.edgeChain(piece, e), 0.02).slice(p.length ? 1 : 0)); return p; };

/* A cut across a piece may not leave it or go through a dart. */
function checkCut(piece, pts, allowDarts = []) {
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1];
    const hits = piece.edges.flatMap((e) => G.chainCrossings(M.edgeChain(piece, e), a, b, true).filter((h) => pts.every((q) => G.dist(q, h.point) > 1e-3)).map((h) => ({ ...h, edge: e.id })));
    if (hits.length) fail(`The cut leaves the piece: it crosses "${hits[0].edge}" on the way.`);
    const mid = G.lerp(a, b, 0.5);
    if (!G.inPoly(M.outlinePoly(piece), mid) && Math.min(...piece.edges.map((e) => G.chainNearest(M.edgeChain(piece, e), mid).d)) > 1e-3) fail('The cut runs outside the piece.');
    for (const d of piece.darts || []) {
      if (allowDarts.includes(d.id)) continue;
      const f = M.dartInfo(piece, d);
      if (G.segsCross(a, b, f.from, f.apex) || G.segsCross(a, b, f.to, f.apex)) fail(`The cut goes through the dart "${d.id}". Cut to its point, or move the dart first.`);
    }
  }
}

/* Which of two halves stays put: the one holding `hold` (an edge or point), else the fold, else the grainline, else the
   longer one. Returns the half that MOVES. */
function movingHalf(piece, A, B, hold, note) {
  const has = (half, h) => half.some((e) => e.id === h || e.from === h || e.to === h);
  if (hold) { const a = has(A, hold), b = has(B, hold); if (a !== b) return a ? B : A; const ea = A.some((e) => e.id === hold), eb = B.some((e) => e.id === hold); if (ea !== eb) return ea ? B : A; if (!a) fail(`"${hold}" is not on this piece.`); note(`"${hold}" is on both sides of the cut, so it does not decide which side stays.`); }
  const f = M.foldEdges(piece), fa = f.some((x) => A.some((e) => e.id === x)), fb = f.some((x) => B.some((e) => e.id === x));
  if (fa !== fb) return fa ? B : A;
  if (piece.grain) { const mid = G.lerp(piece.grain[0], piece.grain[1], 0.5); const ia = G.inPoly(pathPoly(piece, A), mid), ib = G.inPoly(pathPoly(piece, B), mid); if (ia !== ib) return ia ? B : A; }
  const l = (h) => h.reduce((s, e) => s + M.edgeLength(piece, e), 0);
  return l(A) >= l(B) ? B : A;
}

/* Move a run of edges and everything inside their half. `shared` corners (ends of the half) keep their old point for the
   half that stays; the moving half gets the names in `ends`. The grainline keeps its direction. */
function moveHalf(piece, half, poly, f, ends) {
  const inner = new Set(half.slice(1).map((e) => e.from));
  for (const e of half) if (e.curve) e.curve = e.curve.map(f);
  for (const n of inner) piece.points[n] = f(piece.points[n]);
  half[0].from = ends[0]; half[half.length - 1].to = ends[1];
  const corners = new Set(piece.edges.flatMap((e) => [e.from, e.to]));
  for (const [n, q] of Object.entries(piece.points)) {
    if (corners.has(n) || inner.has(n) || ends.includes(n)) continue;
    const d = (piece.darts || []).filter((x) => x.apex === n);
    const mine = d.length ? d.every((x) => half.some((e) => e.id === x.edge)) : G.inPoly(poly, q);
    if (mine) piece.points[n] = f(q);
  }
  for (const m of piece.marks || []) if (G.inPoly(poly, m.at)) m.at = f(m.at);
  for (const l of piece.lines || []) for (const k of ['a', 'b']) if (G.inPoly(poly, l[k]) || nearPoly(poly, l[k])) l[k] = f(l[k]);
  if (piece.grain) { const mid = G.lerp(piece.grain[0], piece.grain[1], 0.5); if (G.inPoly(poly, mid)) { const v = G.sub(f(mid), mid); piece.grain = piece.grain.map((q) => G.add(q, v)); } }
}

/* Put a new edge into every run that passes from its neighbour on one side to its neighbour on the other. */
function addToRuns(p, pid, prevId, id, nextId) {
  let used = false;
  M.eachRunList(p, (runs) => runs.map((r) => {
    if (r.piece !== pid) return r;
    const i = r.edges.indexOf(prevId), j = r.edges.indexOf(nextId);
    if (i < 0 || j < 0 || Math.abs(i - j) !== 1) return r;
    used = true; const at = Math.max(i, j);
    return { ...r, edges: [...r.edges.slice(0, at), id, ...r.edges.slice(at)] };
  }));
  return used;
}
const nearPoly = (poly, q) => poly.some((k, i) => { const b = poly[(i + 1) % poly.length], u = G.sub(b, k), L = G.dot(u, u) || 1, t = Math.max(0, Math.min(1, G.dot(G.sub(q, k), u) / L)); return G.dist(q, G.add(k, G.mul(u, t))) < 1e-4; });
function neighbours(piece, id) { const i = M.edgeIndex(piece, id), n = piece.edges.length; return [piece.edges[(i + n - 1) % n], piece.edges[(i + 1) % n]]; }

/* Straight neighbours that lie on one line and always travel together become one edge again. Only the edges the
   operation touched (`among`) are looked at, and only pieces of one former edge ("cf", "cf_gap", "cf_2"). */
function tidy(p, pid, among) {
  const piece = p.pieces[pid];
  for (let again = true; again;) {
    again = false;
    for (let i = 0; i < piece.edges.length && piece.edges.length > 3; i++) {
      const a = piece.edges[i], b = piece.edges[(i + 1) % piece.edges.length];
      if (a.curve || b.curve || M.isMouth(piece, a.id) || M.isMouth(piece, b.id)) continue;
      if (!among.includes(a.id) || !among.includes(b.id) || (!b.id.startsWith(a.id) && !a.id.startsWith(b.id))) continue;
      if (M.allowanceOf(piece, a) !== M.allowanceOf(piece, b) || M.foldEdges(piece).includes(a.id) !== M.foldEdges(piece).includes(b.id)) continue;
      const u = piece.points[a.from], v = piece.points[a.to], w = piece.points[b.to];
      if (Math.abs(G.angleBetween(G.sub(v, u), G.sub(w, v))) > 1e-6) continue;
      let ok = true;
      const lists = [...p.seams.flatMap((s) => [s.a, s.b]), ...p.finishes.map((f) => f.runs)].filter(Array.isArray).flat();
      for (const r of lists) if (r.piece === pid) { const x = r.edges.indexOf(a.id), y = r.edges.indexOf(b.id); if ((x < 0) !== (y < 0) || (x >= 0 && Math.abs(x - y) !== 1) || r.start === a.to) ok = false; }
      if (!ok) continue;
      const keep = a.id.length <= b.id.length ? a.id : b.id, drop = keep === a.id ? b.id : a.id, L = G.dist(u, v), gone = a.to;
      const notches = [...(a.notches || []), ...(b.notches || []).map((n) => ({ ...n, at: n.at + L }))];
      a.to = b.to; a.id = keep; if (notches.length) a.notches = notches;
      piece.edges.splice((i + 1) % piece.edges.length, 1); delete piece.points[gone];
      if (Array.isArray(piece.fold)) { piece.fold = piece.fold.filter((f) => f !== drop); if (piece.fold.length === 1) piece.fold = piece.fold[0]; }
      for (const r of lists) if (r.piece === pid) r.edges = r.edges.filter((x) => x !== drop);
      again = true; break;
    }
  }
}

/* The straight cut through a piece along `line` ([p, q], extended both ways): its two places on the outline. */
function lineEnds(piece, line) {
  const hits = piece.edges.flatMap((e) => G.chainCrossings(M.edgeChain(piece, e), line[0], line[1]).map((h) => ({ ...h, edge: e.id })));
  const uniq = hits.filter((h, i) => hits.findIndex((k) => G.dist(k.point, h.point) < 1e-3) === i);
  if (uniq.length !== 2) fail(uniq.length < 2 ? 'The line does not cross the piece.' : `The line crosses the outline ${uniq.length} times. Give the two ends instead.`);
  for (const h of uniq) if (M.isMouth(piece, h.edge)) fail(`The line goes through the mouth of a dart ("${h.edge}").`);
  uniq.sort((a, b) => a.u - b.u);
  return uniq.map((h) => ({ edge: h.edge, at: h.at }));
}
const twoEnds = (piece, a, k1, k2) => (a.line ? lineEnds(piece, a.line) : [locate(piece, a[k1]), locate(piece, a[k2])]);

/* ------------------------------------------------------------ slash and spread (parallel)
   { piece, line: [p, q] | from: LOC, to: LOC, amount (cm, negative overlaps), hold? } */
export const slashSpread = operation('Slash and spread', (p, a, r) => {
  const pid = a.piece, piece = M.pieceOf(p, pid), amount = Number(a.amount);
  if (!Number.isFinite(amount) || amount === 0) fail('Give an amount to spread, in cm.');
  const [l1, l2] = twoEnds(piece, a, 'from', 'to');
  const [v1, v2] = cutTwo(p, pid, l1, l2, 'slash_1', 'slash_2');
  if (v1 === v2) fail('The two ends of the cut are the same point.');
  const P1 = piece.points[v1], P2 = piece.points[v2];
  checkCut(piece, [P1, P2]);
  const A = pathBetween(piece, v1, v2), B = pathBetween(piece, v2, v1), Mv = movingHalf(piece, A, B, a.hold, r.note);
  const poly = pathPoly(piece, Mv); let n = G.unit(G.perp(G.sub(P2, P1)));
  if (G.dot(n, G.sub(G.polyCentroid(poly), P1)) < 0) n = G.mul(n, -1);
  const d = G.mul(n, amount), f = (q) => G.add(q, d);
  const s = Mv === A ? v1 : v2, t = Mv === A ? v2 : v1;            // Mv runs s -> t
  const s2 = M.freePoint(piece, `${s}_b`), t2 = M.freePoint({ points: { ...piece.points, [s2]: 1 } }, `${t}_b`);
  const prev = neighbours(piece, Mv[0].id)[0], next = neighbours(piece, Mv[Mv.length - 1].id)[1], first = Mv[0], last = Mv[Mv.length - 1];
  piece.points[s2] = f(piece.points[s]); piece.points[t2] = f(piece.points[t]);
  moveHalf(piece, Mv, poly, f, [s2, t2]);
  const saOf = (e, g) => (e.sa === g.sa ? e.sa : undefined);
  const g1 = { id: M.freeEdge(piece, `${prev.id}_gap`), from: s, to: s2, sa: saOf(prev, first) };
  piece.edges.splice(M.edgeIndex(piece, first.id), 0, g1);
  const g2 = { id: M.freeEdge(piece, `${last.id}_gap`), from: t2, to: t, sa: saOf(last, next) };
  piece.edges.splice(M.edgeIndex(piece, last.id) + 1, 0, g2);
  for (const [g, x, y] of [[g1, prev, first], [g2, last, next]]) {
    if (g.sa === undefined) delete g.sa;
    const fold = M.foldEdges(piece); if (fold.includes(x.id) && fold.includes(y.id)) piece.fold = [...fold, g.id];
    if (!addToRuns(p, pid, x.id, g.id, y.id) && inAnyRun(p, pid, x.id) && inAnyRun(p, pid, y.id)) r.note(`The new edge "${g.id}" lies between two seams and is in neither.`);
  }
  tidy(p, pid, [prev.id, first.id, last.id, next.id, g1.id, g2.id]); r.touch(pid);
});
const inAnyRun = (p, pid, id) => { let y = false; M.eachRunList(p, (runs) => { if (runs.some((r) => r.piece === pid && r.edges.includes(id))) y = true; }); return y; };

/* ------------------------------------------------------------ slash and pivot
   About a hinge on the outline:  { piece, open: LOC, hinge: LOC, opening (cm) | angle (degrees), hold?, as?: 'dart', apex? }
     The opening is filled with a straight edge that joins the seam it opened; with as: 'dart' it is a dart to `apex`.
   About a dart's point:          { piece, dart, to: LOC, fraction? (1), hold?, as?: 'open', backOff? }
     The dart closes by `fraction` and the same angle opens at `to`: a dart transfer. No seam changes length. */
export const slashPivot = operation('Slash and pivot', (p, a, r) => (a.dart != null ? transfer(p, a, r) : hingePivot(p, a, r)));
export const transferDart = operation('Transfer dart', (p, a, r) => transfer(p, a, r));

function hingePivot(p, a, r) {
  const pid = a.piece, piece = M.pieceOf(p, pid);
  const [l1, l2] = twoEnds(piece, a, 'open', 'hinge');
  const [v1, v2] = cutTwo(p, pid, l1, l2, 'slash', 'hinge');
  if (v1 === v2) fail('The slash and its hinge are the same point.');
  const S = piece.points[v1], H = piece.points[v2], R = G.dist(S, H);
  checkCut(piece, [S, H]);
  let ang = a.angle != null ? (Number(a.angle) * Math.PI) / 180 : 2 * Math.asin(Number(a.opening) / (2 * R));
  if (!Number.isFinite(ang) || ang === 0) fail(a.angle != null ? 'Give an angle to open.' : `Give an opening in cm, less than ${(2 * R).toFixed(1)}.`);
  const A = pathBetween(piece, v1, v2), B = pathBetween(piece, v2, v1), Mv = movingHalf(piece, A, B, a.hold, r.note), poly = pathPoly(piece, Mv);
  const side = Math.sign(G.cross(G.sub(S, H), G.sub(G.polyCentroid(poly), H))); ang *= side || 1;
  const f = (q) => G.rotate(q, H, ang), s2 = M.freePoint(piece, `${v1}_b`);
  piece.points[s2] = f(S);
  const isA = Mv === A, endE = isA ? Mv[0] : Mv[Mv.length - 1], [pb, nb] = neighbours(piece, endE.id), other = isA ? pb : nb;
  moveHalf(piece, Mv, poly, f, isA ? [s2, v2] : [v2, s2]);
  const g = isA ? { id: '', from: v1, to: s2 } : { id: '', from: s2, to: v1 };
  if (endE.sa === other.sa && endE.sa !== undefined) g.sa = endE.sa;
  if (a.as === 'dart') { g.id = M.freeEdge(piece, `${other.id}_dart`); addDart(piece, g, a, r, H); } else g.id = M.freeEdge(piece, `${other.id}_gap`);
  piece.edges.splice(M.edgeIndex(piece, endE.id) + (isA ? 0 : 1), 0, g);
  if (a.as !== 'dart') { const x = isA ? other : endE, y = isA ? endE : other; if (!addToRuns(p, pid, x.id, g.id, y.id)) r.note(`The new edge "${g.id}" is in no seam.`); }
  r.touch(pid); return { opening: G.dist(S, piece.points[s2]), angle: Math.abs(deg(ang)) };
}
function addDart(piece, g, a, r, H) {
  const ap = a.apex, xy = Array.isArray(ap) ? ap : ap && piece.points[ap];
  if (!xy) fail('Give the point of the new dart (apex).');
  const name = Array.isArray(ap) ? M.freePoint(piece, 'apex') : ap; if (Array.isArray(ap)) piece.points[name] = ap.slice();
  (piece.darts ||= []).push({ id: M.freeDart(piece, a.name || g.id), edge: g.id, apex: name });
  if (H && G.dist(xy, H) > 0.01) r.note('The dart stops short of the hinge, so the cloth between them takes up a little of the opening.');
}

function transfer(p, a, r) {
  const pid = a.piece, piece = M.pieceOf(p, pid), dart = M.dartOf(piece, a.dart), fr = a.fraction == null ? 1 : Number(a.fraction);
  if (!(fr > 0 && fr <= 1)) fail('The share of the dart to move must be over 0 and at most 1.');
  const info = M.dartInfo(piece, dart), mouth = M.edgeOf(piece, dart.edge), O = info.apex;
  const loc = locate(piece, a.to), V = cut(p, pid, loc, `${(loc.edge || 'edge')}_slash`), S = piece.points[V];
  if (V === mouth.from || V === mouth.to) fail('The dart is already there.');
  if (G.dist(S, O) < 0.1) fail('The slash and the dart point are the same place.');
  checkCut(piece, [S, O], [dart.id]);
  if (Math.abs(info.legFrom - info.legTo) > 0.05) r.note(`The legs of "${dart.id}" differ by ${mm(Math.abs(info.legFrom - info.legTo))}. True the dart first for an exact join.`);
  const p1 = mouth.from, p2 = mouth.to;                             // ... -> p1 -[mouth]-> p2 -> ...
  const A = pathBetween(piece, V, p1), B = pathBetween(piece, p2, V), Mv = movingHalf(piece, A, B, a.hold, r.note), isA = Mv === A;
  const poly = [...pathPoly(piece, Mv), O], ang = info.angle * fr * (isA ? 1 : -1), f = (q) => G.rotate(q, O, ang);
  const V2 = M.freePoint(piece, `${V}_b`); piece.points[V2] = f(S);
  const edgeAtV = isA ? A[0] : B[B.length - 1], [pb, nb] = neighbours(piece, edgeAtV.id), other = isA ? pb : nb;
  const legMoved = isA ? p1 : p2, legHeld = isA ? p2 : p1, full = fr === 1;
  piece.points[legMoved] = f(piece.points[legMoved]);
  moveHalf(piece, Mv, poly, f, isA ? [V2, legMoved] : [legMoved, V2]);
  if (full) {
    piece.edges.splice(M.edgeIndex(piece, mouth.id), 1); piece.darts = piece.darts.filter((d) => d !== dart);
    const e = isA ? Mv[Mv.length - 1] : Mv[0]; if (isA) e.to = legHeld; else e.from = legHeld;
    delete piece.points[legMoved];
    M.eachRunList(p, (runs) => { for (const q of runs) if (q.piece === pid && q.start === legMoved) q.start = legHeld; });
  }
  const g = isA ? { id: '', from: V, to: V2 } : { id: '', from: V2, to: V };
  if (edgeAtV.sa === other.sa && edgeAtV.sa !== undefined) g.sa = edgeAtV.sa;
  const base = String(loc.edge || other.id).replace(/_\d+$/, '');
  if (a.as === 'open') {
    g.id = M.freeEdge(piece, `${base}_gap`); piece.edges.splice(M.edgeIndex(piece, edgeAtV.id) + (isA ? 0 : 1), 0, g);
    const x = isA ? other : edgeAtV, y = isA ? edgeAtV : other; if (!addToRuns(p, pid, x.id, g.id, y.id)) r.note(`The new edge "${g.id}" is in no seam.`);
  } else {
    g.id = M.freeEdge(piece, `${base}_mouth`); piece.edges.splice(M.edgeIndex(piece, edgeAtV.id) + (isA ? 0 : 1), 0, g);
    let apex = dart.apex;
    if (a.backOff > 0) { const m = G.lerp(piece.points[V], piece.points[V2], 0.5), L = G.dist(m, O); if (a.backOff >= L) fail('The new dart would have no length.'); apex = M.freePoint(piece, `${base}_apex`); piece.points[apex] = G.lerp(O, m, a.backOff / L); if (full && !piece.darts.some((d) => d.apex === dart.apex)) delete piece.points[dart.apex]; }
    (piece.darts ||= []).push({ id: M.freeDart(piece, a.name || `${base}_dart`), edge: g.id, apex });
  }
  // a dart moved to the end of a run is still beside it, not in it: runs already skip a mouth
  M.eachRunList(p, (runs) => { for (const q of runs) if (q.piece === pid) fixStart(piece, q); });
  r.touch(pid); return { opening: G.dist(piece.points[V], piece.points[V2]), angle: Math.abs(deg(ang)) };
}
/* A run that began at a corner the operation doubled starts at whichever copy its first edge now uses. */
function fixStart(piece, run) {
  const e = piece.edges.find((x) => x.id === run.edges[0]);
  if (!e || e.from === run.start || e.to === run.start) return;
  if (run.edges.length > 1) { const nx = M.edgeOf(piece, run.edges[1]); run.start = M.edgeIndex(piece, nx.id) === (M.edgeIndex(piece, e.id) + 1) % piece.edges.length || nx.from === e.to ? e.from : e.to; return; }
  const near = (n) => (n === `${run.start}_b` || n.startsWith(`${run.start}_b`));
  run.start = near(e.from) ? e.from : near(e.to) ? e.to : run.start;
}

/* ------------------------------------------------------------ darts
   openDart  { piece, at: LOC, apex: [x, y] | point, width, name? }  take the width out of the edge (the edge gets shorter)
             { ..., by: 'slash', hinge: LOC }                        slash to the hinge and open it (the edge keeps its length)
   closeDart { piece, dart }                                         let the dart out: its mouth joins the edge
             { piece, dart, into: LOC }                              fold it out and open the cut at `into` instead
   trueDart  { piece, dart, match?: 'average' | 'from' | 'to' }      make the legs one length */
export const openDart = operation('Open dart', (p, a, r) => {
  const pid = a.piece, piece = M.pieceOf(p, pid), w = Number(a.width);
  if (!(w > 0)) fail('Give the width of the dart in cm.');
  if (a.by === 'slash') return hingePivot(p, { ...a, open: a.at, opening: w, as: 'dart' }, r);
  const l = locate(piece, a.at), e = M.edgeOf(piece, l.edge), L = M.edgeLength(piece, e);
  if (M.foldEdges(piece).includes(e.id)) fail('A dart cannot open from the fold. Choose another edge.');
  if (l.at - w / 2 < -1e-9 || l.at + w / 2 > L + 1e-9) fail(`A ${w} cm dart does not fit there: the edge "${e.id}" is ${L.toFixed(1)} cm long.`);
  const xy = Array.isArray(a.apex) ? a.apex : piece.points[a.apex];
  if (!xy) fail('Give the point of the dart (apex).');
  if (!G.inPoly(M.outlinePoly(piece), xy)) fail('The point of the dart is outside the piece.');
  const base = a.name || M.freeDart(piece, `${e.id}_dart`), sa = e.sa, id = e.id;
  const v2 = cut(p, pid, { edge: id, at: l.at + w / 2 }, `${base}_b`), v1 = cut(p, pid, { edge: id, at: l.at - w / 2 }, `${base}_a`);
  const m = piece.edges.find((x) => x.from === v1 && x.to === v2), old = m.id;
  if (m.curve) { r.note('The mouth of the dart is straight; the edge there was curved.'); delete m.curve; }
  if (m.notches) { r.note(`Notches inside the dart were dropped: ${m.notches.map((n) => n.id).join(', ')}.`); delete m.notches; }
  if (old === id) fail('The dart reaches the start of the edge. Move it in.');
  m.id = M.freeEdge(piece, `${base}_mouth`); if (sa !== undefined) m.sa = sa;
  M.eachRunList(p, (runs) => runs.map((q) => (q.piece === pid ? { ...q, edges: q.edges.filter((x) => x !== old) } : q)));
  const apex = Array.isArray(a.apex) ? M.freePoint(piece, `${base}_apex`) : a.apex; piece.points[apex] = xy.slice();
  (piece.darts ||= []).push({ id: base, edge: m.id, apex });
  const f = M.dartInfo(piece, piece.darts[piece.darts.length - 1]);
  if (Math.abs(f.legFrom - f.legTo) > 0.05) r.note(`The legs differ by ${mm(Math.abs(f.legFrom - f.legTo))}. True the dart.`);
  r.touch(pid); return { dart: base };
});
export const closeDart = operation('Close dart', (p, a, r) => {
  if (a.into) return transfer(p, { ...a, to: a.into, as: 'open' }, r);
  letOut(p, a.piece, M.dartOf(M.pieceOf(p, a.piece), a.dart), r);
});
function letOut(p, pid, d, r) {
  const piece = M.pieceOf(p, pid), w = M.dartInfo(piece, d).width, [x, y] = neighbours(piece, d.edge);
  piece.darts = piece.darts.filter((k) => k !== d);
  if (!piece.darts.some((k) => k.apex === d.apex)) delete piece.points[d.apex];
  if (!piece.darts.length) delete piece.darts;
  if (addToRuns(p, pid, x.id, d.edge, y.id)) r.note(`The edge is ${w.toFixed(1)} cm longer without the ${M.label(d.id)}.`);
  tidy(p, pid, [x.id, d.edge, y.id]); r.touch(pid);
}
export const trueDart = operation('True dart', (p, a, r) => {
  const piece = M.pieceOf(p, a.piece), d = M.dartOf(piece, a.dart), f = M.dartInfo(piece, d), m = M.edgeOf(piece, d.edge);
  const L = a.match === 'from' ? f.legFrom : a.match === 'to' ? f.legTo : (f.legFrom + f.legTo) / 2;
  movePointTo(piece, m.from, G.add(f.apex, G.mul(G.unit(G.sub(f.from, f.apex)), L)));
  movePointTo(piece, m.to, G.add(f.apex, G.mul(G.unit(G.sub(f.to, f.apex)), L)));
  r.touch(a.piece); return { leg: L };
});

/* ------------------------------------------------------------ laying a new piece clear of the others
   boxes: [{ x0, y0, x1, y1 }] that stay; box: the one that moves, where it starts; dir: the way it moves (a unit vector).
   Returns how far to move it, in tenths of a cm, so that it is at least `gap` from every box across or up and down.
   A box in the way is passed: the piece goes on until it is clear of that one too. Pure; no pattern is read. */
export const LAY_GAP = 2;
export function layApart(boxes, box, dir, gap = LAY_GAP) {
  const eps = 1e-9, hit = (f, t) => box.x0 + dir[0] * t < f.x1 + gap - eps && box.x1 + dir[0] * t > f.x0 - gap + eps && box.y0 + dir[1] * t < f.y1 + gap - eps && box.y1 + dir[1] * t > f.y0 - gap + eps;
  const out = (f) => Math.min(dir[0] > eps ? (f.x1 + gap - box.x0) / dir[0] : dir[0] < -eps ? (f.x0 - gap - box.x1) / dir[0] : Infinity, dir[1] > eps ? (f.y1 + gap - box.y0) / dir[1] : dir[1] < -eps ? (f.y0 - gap - box.y1) / dir[1] : Infinity);
  let t = 0;
  for (let n = 0; n <= boxes.length; n++) { const f = boxes.find((b) => hit(b, t)); if (!f) break; const far = out(f); if (!Number.isFinite(far)) break; t = Math.ceil(far * 10 - 1e-6) / 10; }
  return t;
}

/* The part of a line that lies inside an outline: its longest stretch inside, ends on the outline. Null when under 2 mm of it is inside. */
export function lineWithin(poly, l) {
  const d = G.sub(l.b, l.a), us = [0, 1];
  for (let i = 0; i < poly.length; i++) { const c = poly[i], e = G.sub(poly[(i + 1) % poly.length], c), den = d[0] * e[1] - d[1] * e[0]; if (Math.abs(den) < 1e-12) continue; const w = G.sub(c, l.a), u = (w[0] * e[1] - w[1] * e[0]) / den, v = (w[0] * d[1] - w[1] * d[0]) / den; if (u > 0 && u < 1 && v >= 0 && v <= 1) us.push(u); }
  us.sort((x, y) => x - y);
  let best = null, from = null;
  for (let i = 0; i + 1 <= us.length; i++) {
    const inside = i + 1 < us.length && us[i + 1] - us[i] > 1e-9 && G.inPoly(poly, G.lerp(l.a, l.b, (us[i] + us[i + 1]) / 2));
    if (inside && from === null) from = us[i];
    if (!inside && from !== null) { if (!best || us[i] - from > best[1] - best[0]) best = [from, us[i]]; from = null; }
  }
  if (!best || (best[1] - best[0]) * G.dist(l.a, l.b) < 0.2) return null;
  const r = (q) => [M.round(q[0]), M.round(q[1])];
  return { ...l, a: r(G.lerp(l.a, l.b, best[0])), b: r(G.lerp(l.a, l.b, best[1])) };
}
/* The box of a piece's cutting line where it lies on the table. */
export const tableBox = (pc) => { const at = pc.place || [0, 0], b = G.bounds(cutLine(pc, 0.05)); return { x0: b.x0 + at[0], y0: b.y0 + at[1], x1: b.x1 + at[0], y1: b.y1 + at[1] }; };
/* A piece just laid must not lie on another: where its cutting line's box comes within `gap` of another piece's, it moves on along `dir`
   until it is clear. Wide allowances are what a row's 4 cm does not cover. Only `place` changes. Returns how far it moved. */
export function clearOf(p, id, dir, gap = 1) {
  const pc = p.pieces[id], t = layApart(Object.entries(p.pieces).filter(([k]) => k !== id).map(([, q]) => tableBox(q)), tableBox(pc), dir, gap);
  if (t > 0) pc.place = [M.round((pc.place || [0, 0])[0] + dir[0] * t, 1), M.round((pc.place || [0, 0])[1] + dir[1] * t, 1)];
  return t;
}
/* After a step that changed a piece's outline or allowance (a slash, a longer hem, a moved point, a wider allowance): a piece whose box
   changed and now lies on a piece it was clear of before the step is moved clear, the shortest of the four ways, and the step says so.
   Two pieces that already overlapped before the step are left as they are: that was laid so on purpose, or by an older file.
   `after` is changed in place (only `place`). Returns the notes. */
export function keepApart(before, after, gap = 1) {
  const notes = [], on = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0, same = (a, b) => ['x0', 'y0', 'x1', 'y1'].every((k) => Math.abs(a[k] - b[k]) < 1e-6);
  const was = Object.fromEntries(Object.entries(before.pieces || {}).map(([k, q]) => [k, tableBox(q)]));
  for (const [id, pc] of Object.entries(after.pieces || {})) {
    if (!was[id]) continue;                                           // a new piece is laid by the step that made it
    const now = tableBox(pc); if (same(now, was[id])) continue;
    const hit = Object.entries(after.pieces).filter(([k, q]) => k !== id && was[k] && on(now, tableBox(q)) && !on(was[id], was[k])).map(([k]) => k);
    if (!hit.length) continue;
    const boxes = Object.entries(after.pieces).filter(([k]) => k !== id).map(([, q]) => tableBox(q));
    const best = [[1, 0], [-1, 0], [0, 1], [0, -1]].map((dir) => ({ dir, t: layApart(boxes, now, dir, gap) })).sort((a, b) => a.t - b.t)[0];
    clearOf(after, id, best.dir, gap);
    notes.push(`${pc.name || id} grew onto ${hit.map((k) => after.pieces[k].name || k).join(' and ')} and was moved ${best.t.toFixed(1)} cm ${best.dir[0] > 0 ? 'right' : best.dir[0] < 0 ? 'left' : best.dir[1] > 0 ? 'down' : 'up'} to lie clear.`);
  }
  return notes;
}

/* ------------------------------------------------------------ split a piece
   { piece, line: [p, q] | from: END, to: END, through?: [[x, y], …], names?: [id, id], seam?, sa? }
   END is a LOCATION or { dart }: the cut then runs from the dart's point and its legs become part of the new seam. */
export const splitPiece = operation('Split piece', (p, a, r) => {
  const pid = a.piece, piece = M.pieceOf(p, pid);
  const ends = a.line ? lineEnds(piece, a.line) : [a.from, a.to];
  const dartAt = ends.map((e) => (e && e.dart != null ? M.dartOf(piece, e.dart) : null));
  if (dartAt[0] && dartAt[0] === dartAt[1]) fail('Both ends of the cut are the same dart.');
  const locs = ends.map((e, i) => (dartAt[i] ? null : a.line ? e : locate(piece, e)));
  let v;
  if (locs[0] && locs[1]) v = cutTwo(p, pid, locs[0], locs[1], 'cut_1', 'cut_2'); else v = locs.map((l, i) => (l ? cut(p, pid, l, `cut_${i + 1}`) : null));
  // for each end: the corner half A starts/ends at, the corner half B ends/starts at, and the inner point of the cut
  const mouth = dartAt.map((d) => (d ? M.edgeOf(piece, d.edge) : null));
  const a1 = mouth[0] ? mouth[0].to : v[0], b1 = mouth[0] ? mouth[0].from : v[0], a2 = mouth[1] ? mouth[1].from : v[1], b2 = mouth[1] ? mouth[1].to : v[1];
  if (a1 === a2) fail('The two ends of the cut are the same point.');
  const inner1 = dartAt[0] ? dartAt[0].apex : v[0], inner2 = dartAt[1] ? dartAt[1].apex : v[1];
  const mids = (a.through || []).map((q) => { const n = M.freePoint(piece, 'cut_mid'); piece.points[n] = q.slice(); return n; });
  const line = [inner1, ...mids, inner2];
  checkCut(piece, line.map((n) => piece.points[n]), dartAt.filter(Boolean).map((d) => d.id));
  const A = pathBetween(piece, a1, a2), B = pathBetween(piece, b2, b1);
  const linePts = line.map((n) => piece.points[n]);
  const polyA = [...pathPoly(piece, A), ...linePts.slice().reverse()], polyB = [...pathPoly(piece, B), ...linePts];
  const base = piece.name || M.label(pid), ids = a.names || [`${pid}_1`, `${pid}_2`];
  const idA = ids[0] === pid ? pid : M.freePiece(p, ids[0]), idB = ids[1] === pid ? pid : M.freePiece({ pieces: { ...p.pieces, [idA]: 1 } }, ids[1]);
  const sa = a.sa != null ? a.sa : undefined, taken = { edges: piece.edges };
  const build = (half, poly, names, title) => {
    // names: the corners of the cut on this side, in outline order from the half's end back to its start
    const out = { ...M.clone(piece), name: title, points: {}, edges: M.clone(half), darts: [], fold: undefined };
    names.forEach((n, i) => { if (i === names.length - 1) return; const e = { id: M.freeEdge({ edges: [...taken.edges, ...out.edges] }, names.length > 2 ? `cut_${i + 1}` : 'cut'), from: n, to: names[i + 1] }; if (sa !== undefined) e.sa = sa; out.edges.push(e); });
    for (const e of out.edges) for (const n of [e.from, e.to]) out.points[n] = piece.points[n];
    for (const d of piece.darts || []) if (half.some((e) => e.id === d.edge)) {
      if (!G.inPoly(poly, piece.points[d.apex]) && !linePts.some((q) => G.dist(q, piece.points[d.apex]) < 1e-6)) fail(`The cut goes through the dart "${d.id}".`);
      out.darts.push(d); out.points[d.apex] = piece.points[d.apex];
    }
    if (!out.darts.length) delete out.darts;
    const fold = M.foldEdges(piece).filter((f) => half.some((e) => e.id === f)); if (fold.length) out.fold = fold.length === 1 ? fold[0] : fold; else delete out.fold;
    if (M.foldEdges(piece).length && !fold.length) { out.cut = (piece.cut || 1) * 2; out.mirror = true; }
    if (piece.marks) { out.marks = piece.marks.filter((m) => G.inPoly(poly, m.at)); if (!out.marks.length) delete out.marks; }
    /* a lengthen/shorten or fold line goes to every part it crosses, cut off at that part's outline */
    if (piece.lines) { out.lines = piece.lines.map((l) => lineWithin(poly, l)).filter(Boolean); if (!out.lines.length) delete out.lines; }
    if (piece.grain && !G.inPoly(poly, G.lerp(piece.grain[0], piece.grain[1], 0.5))) {
      const u = G.unit(G.sub(piece.grain[1], piece.grain[0])), c = G.polyCentroid(poly), h = Math.min(G.dist(...piece.grain), 0.5 * Math.max(...Object.values(G.bounds(poly)).slice(4))) / 2;
      out.grain = [G.sub(c, G.mul(u, h)), G.add(c, G.mul(u, h))];
    }
    return out;
  };
  const cutA = [a2, ...(dartAt[1] ? [inner2] : []), ...mids.slice().reverse(), ...(dartAt[0] ? [inner1] : []), a1];
  const cutB = [b1, ...(dartAt[0] ? [inner1] : []), ...mids, ...(dartAt[1] ? [inner2] : []), b2];
  const PA = build(A, polyA, cutA, `${base} 1`), PB = build(B, polyB, cutB, `${base} 2`);
  if (a.titles) { PA.name = a.titles[0]; PB.name = a.titles[1]; }
  /* the two are laid apart: the first stays, the second moves square to the cut until its cutting line's box is LAY_GAP clear of the
     first and of every other piece on the table. Only `place` changes: no outline, seam or grain. */
  const place = piece.place || [0, 0]; let n = G.unit(G.perp(G.sub(linePts[linePts.length - 1], linePts[0])));
  if (G.dot(n, G.sub(G.polyCentroid(polyB), linePts[0])) < 0) n = G.mul(n, -1);
  PA.place = place;
  const boxAt = (pc, at) => { const b = G.bounds(cutLine(pc, 0.05)); return { x0: b.x0 + at[0], y0: b.y0 + at[1], x1: b.x1 + at[0], y1: b.y1 + at[1] }; };
  const t = layApart([boxAt(PA, place), ...Object.entries(p.pieces).filter(([k]) => k !== pid).map(([, q]) => boxAt(q, q.place || [0, 0]))], boxAt(PB, place), n);
  PB.place = [M.round(place[0] + n[0] * t, 3), M.round(place[1] + n[1] * t, 3)];
  // the seams that ran along the old piece
  const inA = new Set(A.map((e) => e.id)), inB = new Set(B.map((e) => e.id));
  M.eachRunList(p, (runs) => runs.flatMap((q) => {
    if (q.piece !== pid) return [q];
    const steps = M.runSteps(p, q), out = [];
    for (const s of steps) {
      const to = inA.has(s.edge.id) ? idA : inB.has(s.edge.id) ? idB : null; if (!to) continue;
      const last = out[out.length - 1]; if (last && last.piece === to) last.edges.push(s.edge.id); else out.push({ piece: to, edges: [s.edge.id], start: s.fwd ? s.edge.from : s.edge.to });
    }
    return out;
  }));
  const pieces = {}; for (const [k, x] of Object.entries(p.pieces)) { if (k === pid) { pieces[idA] = PA; pieces[idB] = PB; } else pieces[k] = x; }
  p.pieces = pieces;
  const nA = A.length, cA = PA.edges.slice(nA), cB = PB.edges.slice(B.length);
  const seam = { id: M.freeStep(p, a.seam || `${pid}_join`), a: [{ piece: idA, edges: cA.map((e) => e.id).reverse(), start: a1 }], b: [{ piece: idB, edges: cB.map((e) => e.id), start: b1 }] };
  // a pair of notches at the middle of the longest straight part of the cut
  const longest = cB.map((e, i) => ({ i, L: M.edgeLength(PB, e) })).sort((x, y) => y.L - x.L)[0];
  if (longest.L >= 4) {
    const eb = cB[longest.i], ea = cA[cA.length - 1 - longest.i], nid = M.freeNotch(piece, 'join');
    eb.notches = [{ id: nid, at: longest.L / 2 }]; ea.notches = [{ id: nid, at: M.edgeLength(PA, ea) / 2 }]; seam.notches = [[nid, nid]];
  }
  p.seams.push(seam);
  r.touch(idA); r.touch(idB); return { pieces: [idA, idB], seam: seam.id };
});

/* ------------------------------------------------------------ merge two pieces along a seam
   { seam, id?, name? }. Side b's piece is laid against side a's. A seam to the piece's own mirror image becomes a fold. */
export const mergePieces = operation('Merge pieces', (p, a, r) => {
  const seam = M.seamOf(p, a.seam);
  const drop = () => { p.seams = p.seams.filter((s) => s !== seam); for (const s of [...p.seams, ...p.finishes]) if (s.after) { s.after = s.after.filter((x) => x !== seam.id); if (!s.after.length) delete s.after; } };
  if (seam.b === 'mirror') {
    if (seam.a.length !== 1) fail('This seam runs over more than one piece. Merge those first.');
    const run = seam.a[0], piece = M.pieceOf(p, run.piece), ch = M.runSteps(p, run).map((s) => M.edgeChain(piece, s.edge)).flat();
    const u = G.chainFlatten(ch, 0.01), p0 = u[0], d = G.unit(G.sub(u[u.length - 1], p0));
    if (u.some((q) => Math.abs(G.cross(d, G.sub(q, p0))) > 0.02)) fail('Only a straight seam can become a fold.');
    piece.fold = run.edges.length === 1 ? run.edges[0] : run.edges.slice(); piece.cut = Math.max(1, Math.ceil((piece.cut || 2) / 2)); delete piece.mirror;
    drop(); r.touch(run.piece); return {};
  }
  if (seam.a.length !== 1 || seam.b.length !== 1) fail('This seam runs over more than two pieces. Merge the shorter seams first.');
  const ra = seam.a[0], rb = seam.b[0]; if (ra.piece === rb.piece) fail('Both sides of this seam are on one piece.');
  const PA = M.pieceOf(p, ra.piece), PB = M.pieceOf(p, rb.piece), sa = M.runSteps(p, ra), sb = M.runSteps(p, rb);
  for (const [pc, st] of [[PA, sa], [PB, sb]]) for (let i = 0; i + 1 < st.length; i++) if ((st[i].fwd ? st[i].edge.to : st[i].edge.from) !== (st[i + 1].fwd ? st[i + 1].edge.from : st[i + 1].edge.to)) fail(`There is a dart in this seam on ${pc.name || 'one piece'}. Close it first.`);
  const chain = (pc, st) => st.flatMap((s) => (s.fwd ? M.edgeChain(pc, s.edge) : G.chainReverse(M.edgeChain(pc, s.edge))));
  const ca = chain(PA, sa), oa = M.orientation(PA); let cb = chain(PB, sb);
  // the inside of B must end up on the far side of the seam from the inside of A
  const flip = oa * (sa[0].fwd ? 1 : -1) === M.orientation(PB) * (sb[0].fwd ? 1 : -1);
  const mir = (q) => (flip ? [-q[0], q[1]] : q); cb = cb.map((s) => s.map(mir));
  const a0 = G.chainStart(ca), a1 = G.chainEnd(ca), b0 = G.chainStart(cb), b1 = G.chainEnd(cb), ang = G.angleBetween(G.sub(b1, b0), G.sub(a1, a0));
  const slack = (G.dist(a0, a1) - G.dist(b0, b1)) / 2, ofs = G.add(a0, G.mul(G.unit(G.sub(a1, a0)), slack));
  const f = (q) => G.add(G.sub(G.rotate(mir(q), b0, ang), b0), ofs);
  if (flip) r.note(`${PB.name || rb.piece} was turned over to lie beside ${PA.name || ra.piece}.`);
  const fa = G.chainFlatten(ca, 0.01), fb = cb.map((s) => s.map((q) => G.add(G.sub(G.rotate(q, b0, ang), b0), ofs)));
  const worst = Math.max(...fa.map((q) => G.chainNearest(fb, q).d));
  if (worst > 0.05) r.note(`The two edges are not the same shape: they are up to ${mm(worst)} apart. Side a's line was used at the ends and the join is gone.`);
  if (Math.abs(slack) > 0.05) r.note(`The ends were ${mm(Math.abs(slack))} apart and were brought together.`);
  // B, moved, and turned to run the same way round as A
  let be = M.clone(PB.edges); const pts = Object.fromEntries(Object.entries(PB.points).map(([n, q]) => [n, f(q)]));
  for (const e of be) if (e.curve) e.curve = e.curve.map(f);
  if (M.orientation(PB) * (flip ? -1 : 1) !== oa) be = be.reverse().map((e) => { const L = M.edgeLength(PB, e); return { ...e, from: e.to, to: e.from, ...(e.curve ? { curve: e.curve.slice().reverse() } : {}), ...(e.notches ? { notches: e.notches.map((n) => ({ ...n, at: L - n.at })).reverse() } : {}) }; });
  // names that would clash
  const pn = {}, en = {}, dn = {}, nn = {}, notchIds = new Set(PA.edges.flatMap((e) => (e.notches || []).map((n) => n.id))), As = ra.start, Ae = M.runEnd(sa), Bs = rb.start, Be = M.runEnd(sb), runA = new Set(ra.edges), runB = new Set(rb.edges);
  const all = { points: { ...PA.points }, edges: [...PA.edges], darts: [...(PA.darts || [])] };
  for (const n of Object.keys(pts)) { if (n === Bs) pn[n] = As; else if (n === Be) pn[n] = Ae; else { pn[n] = M.freePoint(all, n in all.points ? `${rb.piece}_${n}` : n); all.points[pn[n]] = 1; } }
  for (const e of be) { en[e.id] = M.freeEdge(all, all.edges.some((x) => x.id === e.id) ? `${rb.piece}_${e.id}` : e.id); all.edges.push({ id: en[e.id], notches: [] }); }
  for (const d of PB.darts || []) { dn[d.id] = M.freeDart(all, d.id); all.darts.push({ id: dn[d.id] }); }
  for (const e of be) for (const n of e.notches || []) { nn[n.id] = M.freeName((x) => notchIds.has(x), notchIds.has(n.id) ? `${rb.piece}_${n.id}` : n.id); notchIds.add(nn[n.id]); }
  const saB = PB.sa != null ? PB.sa : 1, saA = PA.sa != null ? PA.sa : 1;
  be = be.map((e) => ({ ...e, id: en[e.id], from: pn[e.from], to: pn[e.to], ...(e.sa == null && saB !== saA ? { sa: saB } : {}), ...(e.notches ? { notches: e.notches.map((n) => ({ ...n, id: nn[n.id] })) } : {}) }));
  const from = (edges, skip, at) => { const n = edges.length, i = edges.findIndex((e) => e.from === at && !skip.has(e.id)); return Array.from({ length: n }, (_, k) => edges[(i + k) % n]).filter((e) => !skip.has(e.id)); };
  const u = sa[0].fwd ? As : Ae, v = sa[0].fwd ? Ae : As, skipB = new Set([...runB].map((x) => en[x]));
  const edges = [...from(PA.edges, runA, v), ...from(be, skipB, u)];
  const out = { ...PA, edges, points: { ...PA.points } };
  for (const [n, q] of Object.entries(pts)) if (n !== Bs && n !== Be) out.points[pn[n]] = q;
  const darts = [...(PA.darts || []), ...(PB.darts || []).map((d) => ({ ...d, id: dn[d.id], edge: en[d.edge], apex: pn[d.apex] }))]; if (darts.length) out.darts = darts;
  const usedPts = new Set([...edges.flatMap((e) => [e.from, e.to]), ...darts.map((d) => d.apex)]), wasCorner = new Set([...PA.edges.flatMap((e) => [e.from, e.to]), ...be.flatMap((e) => [e.from, e.to])]);
  for (const n of Object.keys(out.points)) if (!usedPts.has(n) && wasCorner.has(n)) delete out.points[n];
  const marks = [...(PA.marks || []), ...(PB.marks || []).map((m) => ({ ...m, at: f(m.at) }))]; if (marks.length) out.marks = marks;
  const lines = [...(PA.lines || []), ...(PB.lines || []).map((l) => ({ ...l, id: (PA.lines || []).some((k) => k.id === l.id) ? `${l.id}_2` : l.id, a: f(l.a), b: f(l.b) }))]; if (lines.length) out.lines = lines;
  const fold = [...M.foldEdges(PA), ...M.foldEdges(PB).map((x) => en[x])].filter((x) => edges.some((e) => e.id === x)); if (fold.length) out.fold = fold.length === 1 ? fold[0] : fold; else delete out.fold;
  if (!!M.foldEdges(PA).length !== !!M.foldEdges(PB).length && fold.length) { out.cut = Math.min(PA.cut || 1, PB.cut || 1); delete out.mirror; }
  if (PA.grain && PB.grain) { const g = PB.grain.map(f); let d = Math.abs(deg(G.angleBetween(G.sub(PA.grain[1], PA.grain[0]), G.sub(g[1], g[0])))); if (d > 90) d = 180 - d; if (d > 1) r.note(`The two grainlines were ${d.toFixed(1)} degrees apart. ${PA.name || ra.piece}'s is kept.`); } else if (!PA.grain && PB.grain) out.grain = PB.grain.map(f);
  const id = a.id ? (a.id === ra.piece ? ra.piece : M.freePiece(p, a.id)) : ra.piece; if (a.name) out.name = a.name;
  drop();
  M.eachRunList(p, (runs) => runs.map((q) => (q.piece === ra.piece ? { ...q, piece: id } : q.piece === rb.piece ? { piece: id, edges: q.edges.map((x) => en[x]), start: pn[q.start] } : q)));
  for (const s of p.seams) if (s.notches) { const onB = (runs, n) => Array.isArray(runs) && runs.some((q) => q.piece === id && q.edges.some((x) => be.some((e) => e.id === x && (e.notches || []).some((k) => k.id === nn[n])))); s.notches = s.notches.map(([x, y]) => [nn[x] && onB(s.a, x) ? nn[x] : x, nn[y] && onB(s.b, y) ? nn[y] : y]); }
  const pieces = {}; for (const [k, x] of Object.entries(p.pieces)) { if (k === ra.piece) pieces[id] = out; else if (k !== rb.piece) pieces[k] = x; }
  p.pieces = pieces;
  const joins = [u, v].map((n) => { const k = edges.findIndex((e) => e.from === n); return [edges[k].id, edges[(k + edges.length - 1) % edges.length].id]; });
  fuseRuns(p); for (const j of joins) tidy(p, id, j);
  r.touch(id); return { piece: id, gap: worst };
});

/* ------------------------------------------------------------ true a seam
   { seam, match?: 'a' | 'b' | 'average', at?: 'end' | 'start', blend? (true) }
   match names the side that keeps its length (plus the seam's own ease). The other side gets longer or shorter at one end,
   along its own line. blend then turns the neighbouring edges at both ends so they run straight on across the seam. */
export const trueSeam = operation('True seam', (p, a, r) => {
  const seam = M.seamOf(p, a.seam); if (seam.b === 'mirror') fail('Both sides of this seam are the same edge.');
  const la = walkSide(p, seam.a).length, lb = walkSide(p, seam.b).length, g = seam.gather || 1, match = a.match || 'a';
  if (!['a', 'b', 'average'].includes(match)) fail('match must be a, b or average.');
  const back = g !== 1 ? lb / g : lb - (seam.ease || 0), ta = match === 'a' ? la : match === 'b' ? back : (la + back) / 2, tb = g !== 1 ? ta * g : ta + (seam.ease || 0), where = a.at || 'end';
  for (const [runs, now, want, side] of [[seam.a, la, ta, 'a'], [seam.b, lb, tb, 'b']]) {
    if (Math.abs(want - now) < 1e-6) continue;
    stretchSide(p, runs, want - now, where); for (const q of runs) r.touch(q.piece);
    r.note(`Side ${side} is ${mm(Math.abs(want - now))} ${want > now ? 'longer' : 'shorter'}, at its ${where}.`);
  }
  if (a.blend !== false) for (const end of ['start', 'end']) blendCorner(p, seam, end, r);
});
/* Lengthen (or shorten) a side at one end by sliding its end corner along the edge's own direction there. */
function stretchSide(p, runs, by, where) {
  const run = where === 'start' ? runs[0] : runs[runs.length - 1], piece = M.pieceOf(p, run.piece), steps = M.runSteps(p, run);
  const s = where === 'start' ? steps[0] : steps[steps.length - 1], e = s.edge, atTo = (where === 'end') === s.fwd;
  const chain = M.edgeChain(piece, e), L = G.chainLength(chain), want = L + by;
  if (want < 0.1) fail(`"${e.id}" is too short to take ${mm(Math.abs(by))} off.`);
  const name = atTo ? e.to : e.from, P = piece.points[name], seg = atTo ? chain[chain.length - 1] : chain[0];
  const t = G.mul(G.segTangent(seg, atTo ? 1 : 0), atTo ? 1 : -1), hs = e.curve ? e.curve.map((q) => q.slice()) : null;
  const put = (d) => { piece.points[name] = G.add(P, G.mul(t, d)); if (hs) { e.curve = hs.map((q) => q.slice()); const i = atTo ? hs.length - 1 : 0; e.curve[i] = G.add(hs[i], G.mul(t, d)); } };
  let d = by;                                                       // secant: one step is exact on a straight edge
  for (let k = 0; k < 40; k++) { put(d); const err = M.edgeLength(piece, e) - want; if (Math.abs(err) < 1e-10) break; put(d + 1e-4); const g = (M.edgeLength(piece, e) - want - err) / 1e-4; d -= err / (g > 0.05 ? g : 1); put(d); }
  // the neighbour's handle moves with the corner, so its tangent there is kept
  const nb = atTo ? neighbours(piece, e.id)[1] : neighbours(piece, e.id)[0];
  if (nb.curve) { const i = atTo ? 0 : nb.curve.length - 1; nb.curve[i] = G.add(nb.curve[i], G.sub(piece.points[name], P)); }
}
export const BLEND = [0.5, 30];                 // degrees off straight: less is already smooth, more is a corner on purpose
function blendCorner(p, seam, end, r) {
  const ends = [seam.a, seam.b].map((runs) => {
    const run = end === 'start' ? runs[0] : runs[runs.length - 1], piece = M.pieceOf(p, run.piece), st = M.runSteps(p, run), s = end === 'start' ? st[0] : st[st.length - 1];
    const atTo = (end === 'end') === s.fwd, name = atTo ? s.edge.to : s.edge.from, nb = neighbours(piece, s.edge.id)[atTo ? 1 : 0];
    return { piece, name, nb, atTo, inside: insideAngle(piece, name) };
  });
  const off = 180 - (ends[0].inside + ends[1].inside);
  if (Math.abs(off) <= BLEND[0]) return;
  if (Math.abs(off) > BLEND[1]) { r.note(`At the ${end} of the seam the edges meet at ${(180 - off).toFixed(0)} degrees. That is taken as a corner and left alone.`); return; }
  const can = ends.filter((e) => !M.isMouth(e.piece, e.nb.id) && !M.foldEdges(e.piece).includes(e.nb.id));
  if (!can.length) return;
  for (const e of can) {
    const { piece, nb } = e, starts = nb.from === e.name;            // the neighbour begins at this corner
    if (!nb.curve) { const A = piece.points[nb.from], B = piece.points[nb.to]; nb.curve = [G.lerp(A, B, 1 / 3), G.lerp(A, B, 2 / 3)]; }
    const i = starts ? 0 : nb.curve.length - 1, C = piece.points[e.name];
    if (G.dist(nb.curve[i], C) < 1e-6) { const ch = M.edgeChain(piece, { ...nb }), sg = starts ? ch[0] : ch[ch.length - 1]; nb.curve[i] = G.add(C, G.mul(G.segTangent(sg, starts ? 0 : 1), (starts ? 1 : -1) * M.edgeLength(piece, nb) / 6)); }
    const turn = ((off / can.length) * Math.PI) / 180, h = nb.curve[i];
    const tryTurn = (s) => { nb.curve[i] = G.rotate(h, C, s * turn); return Math.abs(insideAngle(piece, e.name) - (e.inside + off / can.length)); };
    if (tryTurn(1) > tryTurn(-1) + 1e-9) tryTurn(-1); else tryTurn(1);
  }
  r.note(`Blended the ${end} of the seam: ${Math.abs(off).toFixed(1)} degrees off straight, now smooth.`);
  for (const run of [...seam.a, ...seam.b]) r.touch(run.piece);
}

/* ------------------------------------------------------------ seam allowance
   { piece?, edge?, width } sets it (all pieces, one piece or one edge). cutLine() gives the line to cut on. */
export const addSeamAllowance = operation('Seam allowance', (p, a, r) => {
  const w = Number(a.width); if (!(w >= 0)) fail('Give a seam allowance of 0 cm or more.');
  if (a.edge) { M.edgeOf(M.pieceOf(p, a.piece), a.edge).sa = w; r.touch(a.piece); return; }
  for (const id of a.piece ? [a.piece] : Object.keys(p.pieces)) { const pc = M.pieceOf(p, id); pc.sa = w; for (const e of pc.edges) delete e.sa; r.touch(id); }
});
/* The stitching line across a dart's mouth: from its `from` corner up to a peak on the dart's centre line and down to `to`.
   Fold the dart towards its `from` side and this line lies on the seam beside it: the first half is that seam mirrored in
   the leg, the second half is the first mirrored in the centre line. Returns the points; the peak is dartCap(). */
export function dartMouth(piece, dart) {
  const f = M.dartInfo(piece, dart), mid = G.unit(G.sub(G.lerp(f.from, f.to, 0.5), f.apex)), leg = G.unit(G.sub(f.from, f.apex));
  const over = (q, o, u) => { const w = G.sub(q, o); return G.add(o, G.sub(G.mul(u, 2 * G.dot(w, u)), w)); };
  const beside = G.chainFlatten(G.chainReverse(M.edgeChain(piece, neighbours(piece, dart.edge)[0])), 0.01), half = [f.from];
  const side = (q) => G.cross(mid, G.sub(q, f.apex)), s0 = Math.sign(side(f.from)); let peak = null, last = f.from;
  if (beside.length === 2) beside.push(G.lerp(beside[0], beside[1], 1 + f.width / Math.max(1e-6, G.dist(beside[0], beside[1]))));   // a short straight edge runs on
  for (const q of beside.slice(1)) {
    const r = over(q, f.apex, leg); if (G.dist(r, f.from) > f.width * 2) break;
    if (Math.sign(side(r)) !== s0) { const a = side(last), b = side(r); peak = G.lerp(last, r, a / (a - b)); break; }
    half.push(r); last = r;
  }
  if (!peak) { peak = G.lerp(f.from, f.to, 0.5); half.length = 1; }
  half.push(peak); const back = half.slice(0, -1).reverse().map((q) => over(q, f.apex, mid)); back[back.length - 1] = f.to;
  return { half, back: [peak, ...back], peak };
}
export const dartCap = (piece, dart) => dartMouth(piece, dart).peak;
/* The stitching line as it is cut round: the outline with every dart's mouth peaked. [{ edge, sa, pts }] */
export function stitchParts(piece, tol = 0.01) {
  return piece.edges.flatMap((e) => {
    const d = (piece.darts || []).find((x) => x.edge === e.id), sa = M.allowanceOf(piece, e);
    if (!d) return [{ edge: e.id, sa, pts: G.chainFlatten(M.edgeChain(piece, e), tol) }];
    const k = dartMouth(piece, d); return [{ edge: e.id, sa, pts: k.half }, { edge: e.id, sa, pts: k.back }];
  });
}
const MITRE = 3;                         // a corner may stand this many allowances out before it is cut square
export function cutLine(piece, tol = 0.01) {
  const o = M.orientation(piece), parts = stitchParts(piece, tol);
  const off = parts.map(({ sa, pts }) => {
    if (sa === 0) return pts.map((q) => q.slice());
    const nrm = pts.slice(1).map((q, i) => G.mul(G.perp(G.unit(G.sub(q, pts[i]))), -o));   // outward
    return pts.map((q, i) => { const a = nrm[Math.max(0, i - 1)], b = nrm[Math.min(nrm.length - 1, i)], m = G.unit(G.add(a, b)), c = Math.max(0.2, G.dot(m, a)); return G.add(q, G.mul(m, sa / c)); });
  });
  const n = parts.length, joints = [];
  for (let i = 0; i < n; i++) {
    const A = off[i], B = off[(i + 1) % n], corner = parts[i].pts[parts[i].pts.length - 1], w = Math.max(parts[i].sa, parts[(i + 1) % n].sa);
    const hit = firstMeet(A, B); if (hit) { joints.push({ pts: [hit.point], ia: hit.i, ib: hit.j }); continue; }
    const ua = G.unit(G.sub(A[A.length - 1], A[A.length - 2])), ub = G.unit(G.sub(B[1], B[0])), x = G.lineMeet(A[A.length - 1], ua, B[0], ub);
    const ahead = x && G.dot(G.sub(x, A[A.length - 1]), ua) > -1e-6 && G.dot(G.sub(x, B[0]), ub) < 1e-6;
    if (G.dist(A[A.length - 1], B[0]) < 1e-6) joints.push({ pts: [B[0]] });
    else if (ahead && G.dist(x, corner) <= MITRE * w) joints.push({ pts: [x] });
    else if (ahead && w > 0) joints.push({ pts: [G.add(A[A.length - 1], G.mul(ua, w)), G.sub(B[0], G.mul(ub, w))] });
    else joints.push({ pts: [A[A.length - 1], B[0]] });
  }
  const out = [];
  for (let i = 0; i < n; i++) {
    const before = joints[(i + n - 1) % n], after = joints[i], A = off[i];
    const s = before.ib != null ? before.ib + 1 : 1, t = after.ia != null ? after.ia + 1 : A.length - 1;
    for (let k = s; k < t; k++) out.push(A[k]);
    out.push(...after.pts);
  }
  return out.filter((q, i) => G.dist(q, out[(i + out.length - 1) % out.length]) > 1e-7);
}
/* Where the end of line A runs into the start of line B (an inside corner), nearest to their joint. */
function firstMeet(A, B) {
  const la = A.length, k = Math.min(la - 1, 80), m = Math.min(B.length - 1, 80);
  for (let s = 0; s < k + m; s++) for (let i = Math.max(0, s - m + 1); i <= Math.min(s, k - 1); i++) {
    const j = s - i, ia = la - 2 - i; if (j >= B.length - 1) continue;
    const x = G.segsCross(A[ia], A[ia + 1], B[j], B[j + 1], -1e-9); if (x) return { point: x.point, i: ia, j };
  }
  return null;
}

/* ------------------------------------------------------------ small edits the page makes */
export function movePointTo(piece, name, q) {
  const v = G.sub(q, piece.points[name]); piece.points[name] = q.slice();
  for (const e of piece.edges) if (e.curve) { if (e.from === name) e.curve[0] = G.add(e.curve[0], v); if (e.to === name) e.curve[e.curve.length - 1] = G.add(e.curve[e.curve.length - 1], v); }
}
export function moveHandleTo(edge, i, q) {
  const c = edge.curve; if (i % 3 === 2) { const v = G.sub(q, c[i]); c[i - 1] = G.add(c[i - 1], v); c[i + 1] = G.add(c[i + 1], v); } c[i] = q.slice();
}
/* An edge that got shorter keeps its notches on it. */
const notchesOn = (pc) => { for (const e of pc.edges) if (e.notches) { const L = M.edgeLength(pc, e); for (const n of e.notches) if (n.at > L) n.at = L; } };
const okXy = (q) => (Array.isArray(q) && q.length === 2 && q.every(Number.isFinite) ? q : fail('Give the new place as x, y in cm.'));
export const movePoint = operation('Move point', (p, a, r) => { const pc = M.pieceOf(p, a.piece); if (!pc.points[a.point]) fail(`No point "${a.point}".`); movePointTo(pc, a.point, okXy(a.to)); notchesOn(pc); r.touch(a.piece); });
/* A HANDLE is { edge, i }: its place in the edge's `curve` list. Every third one (2, 5, …) is a joint the line passes through. */
const curveOf = (pc, a) => { const e = M.edgeOf(pc, a.edge); if (!e.curve || !e.curve[a.i]) fail(`"${a.edge}" has no handle ${a.i}.`); return e; };
export const moveHandle = operation('Move handle', (p, a, r) => { const pc = M.pieceOf(p, a.piece); moveHandleTo(curveOf(pc, a), a.i, okXy(a.to)); notchesOn(pc); r.touch(a.piece); });
/* { piece, edge, end: 'from' | 'to', to: [x, y] }: pull a handle out of the corner at that end. A straight edge becomes a
   curve; its other end keeps no handle until one is pulled there too. */
export const pullHandle = operation('Pull handle', (p, a, r) => { const pc = M.pieceOf(p, a.piece); pullHandleTo(pc, M.edgeOf(pc, a.edge), a.end, okXy(a.to)); notchesOn(pc); r.touch(a.piece); });
export function pullHandleTo(pc, e, end, q) {
  if (M.isMouth(pc, e.id)) fail('The mouth of a dart stays straight.'); if (M.foldEdges(pc).includes(e.id)) fail('A fold stays straight.');
  e.curve ||= [pc.points[e.from].slice(), pc.points[e.to].slice()]; e.curve[end === 'to' ? e.curve.length - 1 : 0] = q.slice();
}
/* { piece, edge, i }. A joint: the two curves beside it become one. A control handle: it goes back into its end point, and
   a curve with neither handle is a straight line. */
export const deleteHandle = operation('Delete handle', (p, a, r) => {
  const pc = M.pieceOf(p, a.piece), e = curveOf(pc, a), ch = M.edgeChain(pc, e), k = Math.floor(a.i / 3), was = G.chainLength(ch); r.touch(a.piece);
  if (a.i % 3 === 2) ch.splice(k, 2, fuseSegs(ch[k], ch[k + 1])); else { const g = ch[k].slice(), j = (a.i % 3) + 1; g[j] = g[j === 1 ? 0 : 3]; ch[k] = G.dist(g[0], g[1]) < 1e-9 && G.dist(g[2], g[3]) < 1e-9 ? [g[0], g[3]] : g; }
  M.setCurve(e, ch.map((g) => g.map((q) => q.slice()))); const L = M.edgeLength(pc, e); for (const n of e.notches || []) n.at *= L / was;
});
/* Two segments that meet become one. If the line ran smoothly through the joint, the handles grow by the share of the line they
   used to serve, which gives back exactly the curve that was there before it was cut. At a corner they stay as they are. */
function fuseSegs(a, b) {
  if (G.isLine(a) && G.isLine(b)) return [a[0], b[1]];
  const cub = (s) => (G.isLine(s) ? [s[0], G.lerp(s[0], s[1], 1 / 3), G.lerp(s[0], s[1], 2 / 3), s[1]] : s), A = cub(a), B = cub(b), h1 = G.dist(A[2], A[3]), h2 = G.dist(B[0], B[1]);
  const smooth = Math.abs(G.angleBetween(G.segTangent(a, 1), G.segTangent(b, 0))) < 0.09; let t = h1 > 1e-6 && h2 > 1e-6 ? h1 / (h1 + h2) : G.segLength(a) / (G.segLength(a) + G.segLength(b)); t = Math.max(0.1, Math.min(0.9, t));
  return smooth ? [A[0], G.lerp(A[0], A[1], 1 / t), G.lerp(B[3], B[2], 1 / (1 - t)), B[3]] : [A[0], A[1], B[2], B[3]];
}
/* { piece, at: LOC, name? }: a corner on an edge, which becomes two edges. The outline stays the same. */
export const addPoint = operation('Add point', (p, a, r) => {
  const pc = M.pieceOf(p, a.piece), l = locate(pc, a.at), n = pc.edges.length, name = cut(p, a.piece, l, a.name); if (pc.edges.length === n) fail(`There is already a corner there, "${name}".`);
  if (a.name && name !== a.name) fail(`There is already a point "${a.name}".`); r.touch(a.piece); return { point: name };
});
/* { piece, point }. The point of a dart, or a corner of its mouth: the dart closes and its width goes back into the edge.
   Any other corner: the two edges that meet there become one, under the first one's name. */
export const deletePoint = operation('Delete point', (p, a, r) => {
  const pid = a.piece, pc = M.pieceOf(p, pid); if (!pc.points[a.point]) fail(`No point "${a.point}".`);
  const mine = (pc.darts || []).filter((d) => { const m = M.edgeOf(pc, d.edge); return d.apex === a.point || m.from === a.point || m.to === a.point; });
  if (mine.length) { const only = mine.filter((d) => d.apex === a.point), gone = only.length ? only : mine; for (const d of gone) letOut(p, pid, d, r); return { darts: gone.map((d) => d.id) }; }
  const i = pc.edges.findIndex((e) => e.to === a.point); if (i < 0) { delete pc.points[a.point]; r.touch(pid); return {}; }
  if (pc.edges.length <= 3) fail('The piece has only three corners. It needs them all.');
  const A = pc.edges[i], B = pc.edges[(i + 1) % pc.edges.length], fold = M.foldEdges(pc);
  if (fold.includes(A.id) !== fold.includes(B.id)) fail(`"${M.label(a.point)}" is an end of the fold. The piece needs it.`);
  // which way every run goes, before its edges change
  const lists = [...p.seams.flatMap((s) => [[s, 'a'], [s, 'b']]), ...p.finishes.map((f) => [f, 'runs'])].filter(([s, k]) => Array.isArray(s[k])), runs = lists.flatMap(([s, k]) => s[k].filter((q) => q.piece === pid).map((q) => ({ s, k, q, fwd: M.runSteps(p, q)[0].fwd })));
  const la = M.edgeLength(pc, A), lb = M.edgeLength(pc, B), ca = M.edgeChain(pc, A), cb = M.edgeChain(pc, B), ch = [...ca.slice(0, -1), fuseSegs(ca[ca.length - 1], cb[0]), ...cb.slice(1)];
  if (M.allowanceOf(pc, A) !== M.allowanceOf(pc, B)) r.note(`"${M.label(A.id)}" keeps its allowance, ${M.allowanceOf(pc, A)} cm, all the way.`);
  A.to = B.to; M.setCurve(A, ch.map((g) => g.map((q) => q.slice()))); const k = M.edgeLength(pc, A) / (la + lb), notches = [...(A.notches || []), ...(B.notches || []).map((n) => ({ ...n, at: n.at + la }))].map((n) => ({ ...n, at: n.at * k })); if (notches.length) A.notches = notches;
  pc.edges = pc.edges.filter((e) => e !== B); if (Array.isArray(pc.fold)) { pc.fold = pc.fold.filter((f) => f !== B.id); if (pc.fold.length === 1) pc.fold = pc.fold[0]; }
  if (!(pc.darts || []).some((d) => d.apex === a.point)) delete pc.points[a.point];
  const aUsed = runs.some(({ q }) => q.edges.includes(A.id)), lost = new Set();
  for (const { s, k: side, q, fwd } of runs) {
    const x = q.edges.includes(A.id), y = q.edges.includes(B.id); if (!x && !y) continue;
    if (x && !y) { if (M.edgeLength(pc, A) > la + 0.001) r.broke(s.id, `"${M.label(A.id)}" now runs on over what was "${M.label(B.id)}".`); } else if (x) q.edges = q.edges.filter((e) => e !== B.id); else if (!aUsed) { q.edges = q.edges.map((e) => (e === B.id ? A.id : e)); r.broke(s.id, `it used "${M.label(B.id)}", which is now part of "${M.label(A.id)}".`); } else { q.edges = q.edges.filter((e) => e !== B.id); r.broke(s.id, `it used "${M.label(B.id)}", which is gone.`); }
    if (q.edges.length) { const e = M.edgeOf(pc, q.edges[0]); q.start = fwd ? e.from : e.to; } else { s[side] = s[side].filter((o) => o !== q); if (!s[side].length) lost.add(s.id); }
  }
  if (lost.size) { p.seams = p.seams.filter((s) => !lost.has(s.id)); p.finishes = p.finishes.filter((s) => !lost.has(s.id)); for (const s of [...p.seams, ...p.finishes]) if (s.after) { s.after = s.after.filter((o) => !lost.has(o)); if (!s.after.length) delete s.after; } for (const id of lost) r.broke(id, 'it has nothing left on this piece, so it is no longer a seam.'); }
  r.touch(pid); return { edge: A.id };
});
/* { edge } to bend a straight edge (two handles at its thirds) or straighten a curved one. */
export const toggleCurve = operation('Curve', (p, a, r) => { const pc = M.pieceOf(p, a.piece), e = M.edgeOf(pc, a.edge); if (e.curve) delete e.curve; else e.curve = [G.lerp(pc.points[e.from], pc.points[e.to], 1 / 3), G.lerp(pc.points[e.from], pc.points[e.to], 2 / 3)]; r.touch(a.piece); });
/* { id?, a: { piece, edge }, b: { piece, edge } | 'mirror', ease?, swap? }: pair two edges. Which end of b meets the start
   of a is judged from the drawing: pieces are drafted upright, so two edges that both run up or down are paired top to
   top; level edges are paired as they would lie side by side. `swap` takes the other end. */
export const addSeam = operation('Add seam', (p, a) => {
  /* a side may name several edges that follow on, with + between: front/waist_centre+waist_side (a dart may lie between them) */
  const list = (s) => { const pc = M.pieceOf(p, s.piece), es = String(s.edge).split('+').map((id) => M.edgeOf(pc, id)); for (const e of es) if (M.isMouth(pc, e.id)) fail('That edge is the mouth of a dart.'); return es.sort((x, y) => M.edgeIndex(pc, x.id) - M.edgeIndex(pc, y.id)); };
  const run = (s, fwd) => { const es = list(s); return [fwd ? { piece: s.piece, edges: es.map((e) => e.id), start: es[0].from } : { piece: s.piece, edges: es.map((e) => e.id).reverse(), start: es[es.length - 1].to }]; };
  const seam = { id: M.freeStep(p, a.id || String(a.a.edge).split('+')[0]), a: run(a.a, true) };
  if (a.b === 'mirror') seam.b = 'mirror'; else {
    const dir = (q) => { const pc = M.pieceOf(p, q.piece), es = list(q); return G.unit(G.sub(pc.points[es[es.length - 1].to], pc.points[es[0].from])); };
    M.pieceOf(p, a.b.piece); const u = dir(a.a), v = dir(a.b), steep = Math.min(Math.abs(u[1]), Math.abs(v[1])) > 0.2;
    const fwd = steep ? u[1] * v[1] > 0 : M.orientation(p.pieces[a.a.piece]) !== M.orientation(p.pieces[a.b.piece]);
    seam.b = run(a.b, fwd !== !!a.swap);
  }
  if (a.ease) seam.ease = Number(a.ease); p.seams.push(seam); return { seam: seam.id };
});
export const removeSeam = operation('Remove seam', (p, a) => { M.seamOf(p, a.seam); p.seams = p.seams.filter((s) => s.id !== a.seam); for (const s of [...p.seams, ...p.finishes]) if (s.after) s.after = s.after.filter((x) => x !== a.seam); });
/* Which end of side b meets the start of side a, turned round. */
export const swapEnds = operation('Swap ends', (p, a) => { const s = M.seamOf(p, a.seam); if (s.b === 'mirror') fail('A seam to the mirror image has no other end.'); s.b = s.b.slice().reverse().map((r) => ({ ...r, edges: r.edges.slice().reverse(), start: M.runEnd(M.runSteps(p, r)) })); });
/* { seam, ratio }: side b is gathered into side a, ratio times as long (1 takes the gathers out). The ratio stays with the seam,
   so the length side b should have follows side a. */
export const gatherSeam = operation('Gather', (p, a) => { const s = M.seamOf(p, a.seam), k = Number(a.ratio); if (s.b === 'mirror') fail('A seam to its own mirror image cannot be gathered.'); if (!(k >= 1 && k <= 6)) fail('The gather ratio is how many times longer side b is: 1 to 6.'); if (k === 1) delete s.gather; else { s.gather = k; delete s.ease; } });
/* { seam, at, b?, name? }: a match point on both sides. `at` is cm from the seam's start along side a. On side b it goes to `b`, or, left
   out, to the same share of the way. It gets the next free number, one number for one place on the garment. */
export const matchPoint = operation('Match point', (p, a, r) => {
  const s = M.seamOf(p, a.seam), A = walkSide(p, s.a), B = s.b === 'mirror' ? null : walkSide(p, s.b), at = Number(a.at); if (!(at >= 0 && at <= A.length)) fail(`${a.at} cm is off side a, which is ${A.length.toFixed(1)} cm long.`);
  const used = new Set(Object.values(p.pieces).flatMap((pc) => pc.edges.flatMap((e) => (e.notches || []).map((n) => n.id)))); let id = a.name; if (id == null) for (let i = 1; ; i++) if (!used.has(String(i))) { id = String(i); break; } if (used.has(id)) fail(`There is already a match point "${id}".`);
  const put = (W, d) => { if (!(d >= 0 && d <= W.length)) fail(`${d} cm is off side b, which is ${W.length.toFixed(1)} cm long.`); const q = W.steps.find((k, i) => d <= k.from + k.length + 1e-9 || i === W.steps.length - 1), k = d - q.from; (q.edge.notches ||= []).push({ id, at: M.round(q.fwd ? k : q.length - k) }); q.edge.notches.sort((x, y) => x.at - y.at); r.touch(q.piece); };
  put(A, at); if (B) { put(B, a.b != null ? Number(a.b) : (at / A.length) * B.length); (s.notches ||= []).push([id, id]); } return { point: id };
});
export const rename = operation('Rename', (p, a, r) => { if (a.piece == null) p.name = a.name; else { M.pieceOf(p, a.piece).name = a.name; r.touch(a.piece); } });
/* The whole pattern, given: what a pasted or opened file does to a design that already has steps. */
export const replaceAll = (pat, a) => { const p = M.parse(a.pattern), walk = walkAll(p); return { pattern: p, report: { op: 'Replace', ok: true, changed: Object.keys(p.pieces), broken: [], notes: [], walk } }; };
export { TOLERANCE };
export { operation, locate, lineEnds };
