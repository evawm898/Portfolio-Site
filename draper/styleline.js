/* draper/styleline.js — a line drawn on the body, turned into steps on the pattern. Pure: no DOM.

   plan(pattern, body, points, { block }) takes the points of the line on the body (draper/body.js), lays them on the piece of
   the pattern they cross, and writes the steps that cut the piece there: `true-dart` when a dart's legs differ, `split`, and
   a numbered `match-point`. Nothing new is done to the pattern here: the steps are the ones of draper/steps.js, and the plan
   is tried on a copy and its seams walked before it is offered.

   A line that passes over a dart's point and ends at the dart's mouth takes the dart into the new seam: a princess line from
   the shoulder or the armhole over the bust point to the waist gives a centre panel and a side panel with no dart left.

   The body and the block are laid together by height and girth (body.js): approximate. So the ends of the line are moved to
   the nearest edge within REACH, and a line within SNAP of a dart's point is taken to go over it. */
import * as G from './geom.js';
import * as M from './model.js';
import * as T from './steps.js';
import * as B from './body.js';
import { walkAll, walkSide } from './walk.js';

export const REACH = 3, SNAP = 2.5, MIN_RUN = 3, KEEP_OFF = 1.2;       // cm
const fail = (m) => { throw new M.DraperError(m); }, r2 = (x) => M.round(x, 2), cm = (x) => `${(Math.round(x * 10) / 10).toFixed(1)} cm`;

/* The line on the flat block: [{ role, hand, pts: [[x, y]] }], a new run wherever the line passes from one quarter of the body to another. */
export function runsOf(body, maps, points) {
  const runs = []; let lost = 0;
  for (const P of points) { const loc = B.locate(body, P), m = loc && maps[loc.side], q = m && m.toFlat(loc); if (!q) { lost++; continue; } const last = runs[runs.length - 1]; if (last && last.role === loc.side && last.hand === loc.hand) last.pts.push(q); else runs.push({ role: loc.side, hand: loc.hand, pts: [q] }); }
  return { runs, lost };
}
const lengthOf = (pts) => pts.reduce((s, p, i) => (i ? s + G.dist(p, pts[i - 1]) : 0), 0);
/* Fewer points, no further than tol from the line as drawn. */
export function simplify(pts, tol = 0.25) {
  if (pts.length < 3) return pts.slice(); const keep = new Array(pts.length).fill(false); keep[0] = keep[pts.length - 1] = true;
  const go = (a, b) => { let worst = 0, at = -1; const u = G.sub(pts[b], pts[a]), L = G.len(u) || 1; for (let i = a + 1; i < b; i++) { const d = Math.abs(G.cross(u, G.sub(pts[i], pts[a]))) / L; if (d > worst) { worst = d; at = i; } } if (worst > tol) { keep[at] = true; go(a, at); go(at, b); } };
  go(0, pts.length - 1); return pts.filter((_, i) => keep[i]);
}
const toSeg = (p, a, b) => { const e = G.sub(b, a), L2 = G.dot(e, e), t = L2 > 0 ? Math.max(0, Math.min(1, G.dot(G.sub(p, a), e) / L2)) : 0; return G.dist(p, G.add(a, G.mul(e, t))); };
/* The place on the sewn outline nearest to q: { edge, at, d }. */
function nearestEdge(piece, q) { let best = null; for (const e of piece.edges) { if (M.isMouth(piece, e.id)) continue; const n = G.chainNearest(M.edgeChain(piece, e), q); if (!best || n.d < best.d) best = { edge: e.id, at: n.at, d: n.d, point: n.point }; } return best; }
/* The piece of the pattern that the block's piece `from` became and that holds most of the line. */
function target(pattern, block, from, role, pts) {
  const src = block.pieces[from], mine = Object.keys(pattern.pieces).filter((id) => { const pc = pattern.pieces[id]; if (id === from) return true; const mineOf = B.roleOf(pc); if (mineOf) return mineOf === role; return Object.entries(pc.points).filter(([k, v]) => src.points[k] && G.dist(src.points[k], v) < 1e-6).length >= 2 && !Object.keys(block.pieces).some((o) => o !== from && Object.entries(pc.points).filter(([k, v]) => block.pieces[o].points[k] && G.dist(block.pieces[o].points[k], v) < 1e-6).length > Object.entries(pc.points).filter(([k, v]) => src.points[k] && G.dist(src.points[k], v) < 1e-6).length); });
  let best = null; for (const id of mine) { const poly = M.outlinePoly(pattern.pieces[id], 0.05), n = pts.filter((q) => G.inPoly(poly, q)).length; if (!best || n > best.n) best = { id, n }; }
  return best && best.n ? best.id : null;
}

/* One run on one piece: the steps, tried. Returns { steps, pattern, ... } or throws a DraperError that says what to draw instead. */
function cutPiece(pattern, pid, role, raw) {
  const piece = M.pieceOf(pattern, pid), name = piece.name || M.label(pid), notes = [];
  let pts = simplify(raw, 0.25); for (let tol = 0.4; pts.length > 10; tol += 0.2) pts = simplify(raw, tol);
  if (lengthOf(pts) < MIN_RUN) fail(`The line on ${name} is ${cm(lengthOf(pts))} long. Draw it from one edge of the piece to another.`);
  /* a dart the line goes over */
  let dart = null;
  for (const d of piece.darts || []) {
    const info = M.dartInfo(piece, d); let near = { d: Infinity, i: 0 }; for (let i = 0; i + 1 < pts.length; i++) { const k = toSeg(info.apex, pts[i], pts[i + 1]); if (k < near.d) near = { d: k, i }; }
    const ends = [pts[0], pts[pts.length - 1]].map((q) => toSeg(q, info.from, info.to)), end = ends[1] <= ends[0] ? 1 : 0, crosses = pts.some((p, i) => i && [info.from, info.to].some((leg) => G.segsCross(pts[i - 1], p, info.apex, leg)));
    if (near.d <= SNAP && ends[end] <= REACH) { dart = { d, info, end, at: near.i }; break; }
    if (crosses) fail(`The line crosses the ${M.label(d.id)} of ${name}. Draw it over the point of the dart and on to the dart's opening, and the dart goes into the seam; or keep the line clear of the dart.`);
    if (near.d <= SNAP) notes.push(`The line passes the point of the ${M.label(d.id)} but does not end at its opening: the dart stays where it is.`);
  }
  if (dart && dart.end === 0) { pts = pts.slice().reverse(); dart.at = pts.length - 2 - dart.at; }
  if (dart) pts = [...pts.slice(0, dart.at + 1).filter((q) => G.dist(q, dart.info.apex) > KEEP_OFF), dart.info.apex];
  /* the ends, moved to the nearest edge */
  const ends = [pts[0], ...(dart ? [] : [pts[pts.length - 1]])].map((q, i) => { const n = nearestEdge(piece, q); if (n.d > REACH) fail(`The line ${i ? 'ends' : 'starts'} ${cm(n.d)} inside ${name}. Draw it from one edge of the piece to another.`); return n; });
  const inner = pts.slice(1, dart ? -1 : pts.length - 1).filter((q) => ends.every((n) => G.dist(q, n.point) > KEEP_OFF)), poly = M.outlinePoly(piece, 0.05), through = inner.filter((q) => G.inPoly(poly, q)).map((q) => [r2(q[0]), r2(q[1])]);
  /* a tight curve gets the narrower allowance (docs/draper-conventions.md) */
  const path = [ends[0].point, ...through, dart ? dart.info.apex : ends[1].point]; let turn = 0, sharp = 0; for (let i = 1; i + 1 < path.length; i++) { const a = Math.abs(G.angleBetween(G.sub(path[i], path[i - 1]), G.sub(path[i + 1], path[i]))); turn += a; sharp = Math.max(sharp, a); }
  const sa = turn > (70 * Math.PI) / 180 || sharp > (35 * Math.PI) / 180 ? 1 : 1.5, steps = [];
  if (dart && Math.abs(dart.info.legFrom - dart.info.legTo) > 0.1) { steps.push({ op: 'true-dart', piece: pid, dart: dart.d.id }); notes.push(`The legs of the ${M.label(dart.d.id)} were ${cm(Math.abs(dart.info.legFrom - dart.info.legTo))} apart in length; they are made one length first, so the two sides of the seam match.`); }
  const from = { edge: ends[0].edge, at: r2(ends[0].at) }, to = dart ? { dart: dart.d.id } : { edge: ends[1].edge, at: r2(ends[1].at) }, seam = M.freeStep(pattern, dart && role ? `${role}_princess` : `${pid}_style`);
  /* which half holds the centre is known only once it is cut: try, then name */
  const base = { op: 'split', piece: pid, from, to, ...(through.length ? { through } : {}), seam, sa }, before = steps.length ? T.replay(pattern, steps).pattern : pattern, trial = T.run(before, base); const halves = Object.keys(trial.pattern.pieces).filter((k) => !(k in before.pieces) || k === pid);
  if (halves.length !== 2) fail(`The cut did not leave two pieces of ${name}.`);
  /* a cut that runs down the piece gives a centre and a side; one that runs across gives an upper and a lower part */
  const order = Object.keys(trial.pattern.pieces).filter((k) => halves.includes(k)), mid = order.map((k) => G.polyCentroid(M.outlinePoly(trial.pattern.pieces[k], 0.1))), span = G.sub(path[path.length - 1], path[0]), down = !!dart || Math.abs(span[1]) >= Math.abs(span[0]);
  const centreOf = (k) => { const pc = trial.pattern.pieces[k]; return M.foldEdges(pc).length > 0 || pc.edges.some((e) => /^centre/.test(e.id)); };
  let keep = down ? order.findIndex(centreOf) : (mid[0][1] >= mid[1][1] ? 0 : 1); if (down && (keep < 0 || order.every(centreOf))) keep = mid[0][0] <= mid[1][0] ? 0 : 1;
  const word = role || M.label(pid), [first, second] = down ? ['Centre', 'Side'] : ['Lower', 'Upper'], otherId = M.freePiece(pattern, `${second.toLowerCase()}_${role || pid}`), kept = role ? `${first} ${word}` : `${name}, ${first.toLowerCase()}`, other = role ? `${second} ${word}` : `${name}, ${second.toLowerCase()}`;
  const ids = keep === 0 ? [pid, otherId] : [otherId, pid], titles = keep === 0 ? [kept, other] : [other, kept];
  steps.push({ ...base, names: ids, titles });
  let out = T.replay(pattern, steps); const bad = out.log.find((l) => !l.ok); if (bad) fail(bad.error);
  /* a numbered match point: at the dart's point (the bust point on a front), else half-way */
  const s = M.seamOf(out.pattern, seam), A = walkSide(out.pattern, s.a), Bs = walkSide(out.pattern, s.b); let at = A.length / 2, bAt, where = 'half-way along';
  if (dart) { const hitA = A.steps.find((k) => (k.fwd ? k.edge.to : k.edge.from) === dart.d.apex), hitB = Bs.steps.find((k) => (k.fwd ? k.edge.to : k.edge.from) === dart.d.apex); if (hitA && hitB && hitA.from + hitA.length < A.length - 0.5) { at = hitA.from + hitA.length; bAt = hitB.from + hitB.length; where = `at the ${M.label(dart.d.apex)}`; } }
  steps.push({ op: 'match-point', seam, at: r2(at), ...(bAt != null ? { b: r2(bAt) } : {}) });
  out = T.replay(pattern, steps); const bad2 = out.log.find((l) => !l.ok); if (bad2) fail(bad2.error);
  const w = walkAll(out.pattern), mine = w.find((k) => k.id === seam), broken = w.filter((k) => !k.ok).map((k) => k.id), wasOk = new Set(walkAll(pattern).filter((k) => k.ok).map((k) => k.id));
  const areaBefore = M.pieceArea(piece), areaAfter = ids.reduce((sum, k) => sum + M.pieceArea(out.pattern.pieces[k]), 0), dartArea = dart ? Math.abs(G.cross(G.sub(dart.info.from, dart.info.apex), G.sub(dart.info.to, dart.info.apex))) / 2 : 0;
  const text = [`The line cuts ${name} into ${kept} and ${other}.`, dart ? `The ${M.label(dart.d.id)} (${cm(dart.info.width)} wide) goes into the seam; no dart is left there.` : '', `New seam "${M.label(seam)}": ${cm(mine.lengthA)} on one side and ${cm(mine.lengthB)} on the other, ${(Math.abs(mine.lengthB - mine.lengthA) * 10).toFixed(1)} mm apart. Match point ${where}, ${cm(at)} from the start of the seam. Seam allowance ${sa} cm.`, broken.length ? `! ${broken.length === 1 ? 'A seam does' : 'Seams do'} not match after the cut: ${broken.map(M.label).join(', ')}.` : `All ${w.length} seams match.`].filter(Boolean).join(' ');
  return { steps, pattern: out.pattern, piece: pid, pieces: ids, titles, seam, dart: dart ? dart.d.id : null, lengths: [mine.lengthA, mine.lengthB], apart: Math.abs(mine.lengthB - mine.lengthA), matchAt: at, sa, broken, newlyBroken: broken.filter((k) => wasOk.has(k)), area: { before: areaBefore, after: areaAfter, dart: dartArea }, flat: path, notes, text, kept: pid, other: otherId };
}

/* points: [[x, y, z]] on the body, in drawing order. o.block: the pattern the body map is made from (the project's block); left out, the
   pattern itself. Returns { ok: true, steps, pattern, cuts: [...], text, notes, changed } or { ok: false, why }. */
export function plan(pattern, body, points, o = {}) {
  try {
    if (!points || points.length < 2) fail('Draw a line on the body first.');
    const block = o.block || pattern, maps = B.blockMap(body, block); if (!maps.front && !maps.back) fail(`The pattern has no bodice piece to lay on the body. ${maps.notes.slice(1).join(' ')}`.trim());
    const { runs, lost } = runsOf(body, maps, points), notes = []; if (lost) notes.push(`${lost} point${lost === 1 ? '' : 's'} of the line lay where the block does not reach and ${lost === 1 ? 'was' : 'were'} left out.`);
    /* one cut for each half of the bodice the line crosses: its longest run there. The other side of the body is the mirror image. */
    const best = {}; for (const r of runs) { const L = lengthOf(r.pts); if (L >= MIN_RUN && (!best[r.role] || L > best[r.role].L)) best[r.role] = { ...r, L }; }
    const roles = Object.keys(best).sort((p, q) => runs.findIndex((r) => r.role === p) - runs.findIndex((r) => r.role === q)); if (!roles.length) fail('The line is too short to cut a piece. Draw it from one edge of a piece to another.');
    if (runs.filter((r) => lengthOf(r.pts) >= MIN_RUN).length > roles.length) notes.push('The line crosses the centre or comes back to a piece: the longest stretch on each piece is used, and the other side of the body is cut as its mirror image.');
    let pat = pattern; const steps = [], cuts = [];
    for (const role of roles) { const m = maps[role], pid = target(pat, block, m.piece, role, best[role].pts); if (!pid) fail(`The line on the ${role} lies on no piece of the pattern.`); const c = cutPiece(pat, pid, role, best[role].pts); pat = c.pattern; steps.push(...c.steps); cuts.push(c); notes.push(...c.notes); }
    const mirrored = cuts.filter((c) => best[B.roleOf(block.pieces[c.piece]) || '']?.hand === -(maps[B.roleOf(block.pieces[c.piece]) || '']?.hand)).length;
    if (mirrored) notes.push('The line was drawn on the other side of the body from the one the piece shows; the piece is cut for both sides alike.');
    return { ok: true, steps, pattern: pat, cuts, changed: cuts.flatMap((c) => c.pieces), notes, text: [...cuts.map((c) => c.text), ...notes].join('\n'), lines: steps.map(T.format) };
  } catch (e) { if (!(e instanceof M.DraperError)) throw e; return { ok: false, why: e.message }; }
}
