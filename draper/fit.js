/* draper/fit.js — the fit-correction loop. Pure: no DOM, no storage.

   After a muslin is sewn, what the fitting showed is written down as NAMED CORRECTIONS: { kind, amount, …where }. Each one
   compiles to steps of draper/steps.js on the BLOCK as it stands. A fitting is a list of them: applying it corrects the block
   (draper/project.js: a draft, then the next version, the old one kept) and every design on the block is made again.

     compile(pattern, correction)  -> { steps, notes, check }      the steps, what they do in words, and a way to see they did it
     applyFitting(project, fitting) -> { ok, version, results, … }  begin a correction, compile and run each, finish, record
     history(project)              -> lines of text, one per block version a fitting made
     maturity(project)             -> { fittings, last, openIssues, issues }

   Every correction is expressed in steps that exist already (move-point, move-handle, curve, lengthen, open-dart, true-seam):
   the corrected shape is worked out here and written as the moves that give it, so no outline changes its corners or the
   names of its edges, and the steps of every design on the block still find what they name.

   AMOUNTS are centimetres. For a pinch, the amount is everything taken out at that place: a fold pinched 0.75 cm deep takes
   out 1.5 cm, and 1.5 is the amount. At a seam between two pieces, each piece gives half. */
import * as G from './geom.js';
import * as M from './model.js';
import * as O from './ops.js';
import * as P from './project.js';
import * as T from './steps.js';
import { walkAll, walkSide } from './walk.js';

const fail = (m) => { throw new M.DraperError(m); };
const R = (q) => [M.round(q[0]), M.round(q[1])];
const cm = (x) => `${M.round(x, 2)} cm`;
const GARMENTS = ['toile', 'wearable toile', 'garment'];
export { GARMENTS };

/* ------------------------------------------------------------ finding the places a correction names
   By the block's own names where it has them; where it does not, by how the outline is put together (the corner the neck and
   the shoulder share is the neck point). Never by guessing: what cannot be found is named, with how to say it outright. */
function pieceFor(pat, c, which) {
  if (c.piece != null) return pat.pieces[c.piece] ? c.piece : fail(`There is no piece "${c.piece}". The pieces are: ${Object.keys(pat.pieces).join(', ')}.`);
  if (pat.pieces[which]) return which;
  const re = new RegExp(`(^|[^a-z])${which}([^a-z]|$)`, 'i'), hit = Object.keys(pat.pieces).filter((k) => re.test(k) || re.test(pat.pieces[k].name || ''));
  if (hit.length === 1) return hit[0];
  return fail(`${hit.length ? `More than one piece could be the ${which}` : `No piece is called "${which}"`}. Say which it is: piece=<name>. The pieces are: ${Object.keys(pat.pieces).join(', ')}.`);
}
function finder(pat, id, c) {
  const pc = pat.pieces[id], names = c.names || {}, who = pc.name || id;
  const miss = (what, how) => fail(`${who} has no ${what} that this page can find. Name it in the block ("${how}"), or say which it is: names: { ${how}: "<its name on ${who}>" }.`);
  const byName = (n) => pc.edges.find((e) => e.id === (names[n] || n));
  const viaSeam = (n) => { const s = (pat.seams || []).find((k) => k.id === n), runs = s ? [...s.a, ...(Array.isArray(s.b) ? s.b : [])].filter((r) => r.piece === id) : []; return runs.length === 1 && runs[0].edges.length === 1 ? M.edgeOf(pc, runs[0].edges[0]) : null; };
  const edge = (n, need = true) => byName(n) || viaSeam(n) || (need ? miss(`edge "${n}"`, n) : null);
  const centre = (need = true) => byName('centre') || pc.edges.find((e) => /^centre_(front|back)$|^c[fb]$/.test(e.id)) || (M.foldEdges(pc).length === 1 ? M.edgeOf(pc, M.foldEdges(pc)[0]) : null) || viaSeam('centre_back') || viaSeam('centre_front') || (need ? miss('centre edge', 'centre') : null);
  const shared = (a, b) => (a && b ? [a.from, a.to].find((p) => p === b.from || p === b.to) : null), other = (e, p) => (e.from === p ? e.to : e.from);
  const named = (n) => (names[n] ? (pc.points[names[n]] ? names[n] : fail(`${who} has no point "${names[n]}".`)) : pc.points[n] ? n : null);
  const point = (n) => {
    const k = named(n); if (k) return k; let got = null;
    if (n === 'neck_point') got = shared(edge('neck', false), edge('shoulder', false));
    if (n === 'shoulder_tip') got = shared(edge('shoulder', false), edge('armhole', false));
    if (n === 'underarm') got = shared(edge('armhole', false), edge('side', false));
    if (n === 'side_waist') { const s = edge('side', false), u = s && shared(edge('armhole', false), s); got = s && u ? other(s, u) : null; }
    if (n === 'centre_neck') got = named('cb_neck') || named('cf_neck') || shared(edge('neck', false), centre(false));
    if (n === 'centre_waist') { const ce = centre(false), top = ce && (named('cb_neck') || named('cf_neck') || shared(edge('neck', false), ce)); got = named('cb_waist') || named('cf_waist') || (ce && top ? other(ce, top) : null); }
    return got || miss(`point "${n}"`, n);
  };
  const dart = () => { const ds = pc.darts || []; if (c.dart != null) return ds.find((d) => d.id === c.dart) || fail(`${who} has no dart "${c.dart}".${ds.length ? ` It has: ${ds.map((d) => d.id).join(', ')}.` : ''}`); return ds[0] || null; };
  return { pc, id, who, edge, centre, point, dart };
}
/* A place written the way the steps write it: "neck@0", "point:cb_neck", "side". */
function readPlace(at) {
  if (at && typeof at === 'object') return at; const s = String(at), m = /^([^@]+)@(-?[\d.]+)$/.exec(s);
  if (m) return { edge: m[1], at: Number(m[2]) }; if (s.startsWith('point:')) return { point: s.slice(6) }; return { edge: s };
}

/* ------------------------------------------------------------ from a shape to the steps that give it */
const mp = (piece, point, to) => ({ op: 'move-point', piece, point, to: R(to) });
const mh = (piece, edge, i, to) => ({ op: 'move-handle', piece, edge, i, to: R(to) });
/* The moves that turn piece `pc` into `next`: the same corners and edges, in other places. Corners first, then every curve
   handle that is not yet where it belongs (the joints of a long curve before the handles beside them, which a joint carries along). */
function reshape(id, pc, next) {
  const steps = [], sim = M.clone(pc), off = (a, b) => G.dist(a, b) > 5e-5;
  for (const k of Object.keys(pc.points)) if (off(sim.points[k], next.points[k])) { const to = R(next.points[k]); steps.push(mp(id, k, to)); O.movePointTo(sim, k, to); }
  for (const e of sim.edges) {
    const want = M.edgeOf(next, e.id).curve; if (!e.curve && !want) continue;
    if (!e.curve || !want || e.curve.length !== want.length) fail(`The curve of "${e.id}" cannot be reshaped by moving its handles.`);
    for (const joints of [true, false]) e.curve.forEach((q, i) => { if ((i % 3 === 2) === joints && off(e.curve[i], want[i])) { const to = R(want[i]); steps.push(mh(id, e.id, i, to)); O.moveHandleTo(e, i, to); } });
  }
  return steps;
}
/* Move a set of corners by f (a rotation, a shift), and with each corner the curve handles that belong to it. */
function carry(pc, set, f, whole = []) {
  for (const k of set) pc.points[k] = f(pc.points[k]);
  for (const e of pc.edges) if (e.curve) { const n = e.curve.length, all = whole.includes(e.id); e.curve = e.curve.map((q, i) => (all || set.has(i < n / 2 ? e.from : e.to) ? f(q) : q)); }
}
/* The corners met going round the outline from one corner to another, both included; dir 1 follows the edges, -1 goes against them. */
function along(pc, from, to, dir) {
  const out = [from], n = pc.edges.length; let at = from;
  for (let k = 0; k < n && at !== to; k++) { const e = dir > 0 ? pc.edges.find((x) => x.from === at) : pc.edges.find((x) => x.to === at); at = dir > 0 ? e.to : e.from; out.push(at); }
  return at === to ? out : fail('The outline does not join up.');
}
const edgesAlong = (pc, pts, dir) => pts.slice(0, -1).map((p, i) => (dir > 0 ? pc.edges.find((e) => e.from === p && e.to === pts[i + 1]) : pc.edges.find((e) => e.to === p && e.from === pts[i + 1])));
const len = (pc, e) => M.edgeLength(pc, typeof e === 'string' ? M.edgeOf(pc, e) : e);
/* The unit vector square to u that points into the piece, judged just beside `at`. */
function inward(pc, at, u) { const n = G.unit(G.perp(u)), poly = M.outlinePoly(pc, 0.02); return G.inPoly(poly, G.add(at, G.mul(n, 0.05))) ? n : G.mul(n, -1); }
const amountOf = (c, most, what = 'amount') => { const a = Number(c.amount); if (!Number.isFinite(a) || a === 0) fail(`Give the ${what} in cm. It cannot be 0.`); if (Math.abs(a) > most) fail(`${Math.abs(a)} cm is more than a fitting correction takes (${most} cm at most here). A change that large belongs in the block's measurements.`); return a; };
const positive = (a, what) => (a > 0 ? a : fail(`${what} takes an amount above 0.`));

/* A plan: the pattern as it is after the steps so far, and the steps. */
class Plan {
  constructor(pat) { this.pat = pat; this.steps = []; this.notes = []; }
  do(step) { this.pat = T.run(this.pat, step).pattern; this.steps.push(step); }
  shape(id, change) { const pc = this.pat.pieces[id], next = M.clone(pc); change(next); for (const s of reshape(id, pc, next)) this.do(s); }
  say(t) { this.notes.push(t); }
  /* a seam that walked and no longer does is trued, keeping side a */
  trueUp(before) { const was = new Map(walkAll(before).map((w) => [w.id, w.ok])); for (const w of walkAll(this.pat)) if (!w.ok && was.get(w.id) && !w.lengthOk && M.seamOf(this.pat, w.id).b !== 'mirror') { try { this.do({ op: 'true-seam', seam: w.id, match: 'average' }); this.say(`The ${M.label(w.id)} seam was ${cm(Math.abs(w.mismatch))} out afterwards, so it was trued.`); } catch (e) { if (!(e instanceof M.DraperError)) throw e; } } }
}

/* ------------------------------------------------------------ the corrections */
/* Back neck gaping: a pinch at the centre back neck.
   With a centre-back seam (or an edge that is not on the fold): the top of the centre back moves along the neckline by the
   amount, so the seam leans in to the neck and the neckline is that much shorter. The rest of the neckline does not move.
   On the fold: the fold cannot lean, so the amount becomes a neck dart, 7 cm long, parallel to the centre back. */
function backNeck(pat, c) {
  const a = positive(amountOf(c, 4), 'A back neck pinch'), f = finder(pat, pieceFor(pat, c, 'back'), c), plan = new Plan(pat), pc = f.pc;
  let neck, top;
  if (c.at != null) { const l = readPlace(c.at); neck = l.edge != null ? M.edgeOf(pc, l.edge) : pc.edges.find((e) => e.from === l.point || e.to === l.point) || fail(`"${l.point}" is not a corner of ${f.who}.`); top = l.point != null ? l.point : (l.at || 0) < len(pc, neck) / 2 ? neck.from : neck.to; } else { neck = f.edge('neck'); top = f.point('centre_neck'); }
  if (top !== neck.from && top !== neck.to) fail(`The centre of the neck, "${top}", is not an end of the edge "${neck.id}". Give the place: at: "${neck.id}@0".`);
  const L = len(pc, neck), fwd = top === neck.from, chain = M.edgeChain(pc, neck), ce = pc.edges.find((e) => e !== neck && (e.from === top || e.to === top));
  if (a > L - 2) fail(`The neck of ${f.who} is ${cm(L)} long: ${a} cm cannot come out of it.`);
  const check = (before, after) => { const p0 = before.pieces[f.id], p1 = after.pieces[f.id], sewn = (p) => p.edges.filter((e) => (e.id === neck.id || e.id.startsWith(`${neck.id}_`)) && !M.isMouth(p, e.id)).reduce((s, e) => s + len(p, e), 0); return [{ what: `the back neck is ${a} cm shorter`, was: sewn(p0), now: sewn(p1), ok: Math.abs(sewn(p0) - sewn(p1) - a) < 0.03 }]; };
  if (M.foldEdges(pc).includes(ce.id)) {
    const at = fwd ? L * 0.4 : L * 0.6, mid = G.chainAt(chain, at).point, down = G.unit(G.sub(pc.points[top === ce.from ? ce.to : ce.from], pc.points[top]));
    plan.do({ op: 'open-dart', piece: f.id, at: { edge: neck.id, at: M.round(at, 2) }, apex: R(G.add(mid, G.mul(down, 7))), width: a, name: M.freeDart(pc, 'neck_dart') });
    plan.say(`Back neck: ${a} cm taken out as a neck dart 7 cm long, ${cm(Math.min(at, L - at))} from the centre back, because the centre back is on the fold and cannot lean in. The neck is ${a} cm shorter when the dart is sewn.`);
    plan.say(`The neck is now in two edges either side of the dart: a facing or a finish that names "${neck.id}" in a design has to name both.`);
    return { ...plan, check };
  }
  const [head, tail] = G.chainSplit(chain, fwd ? a : L - a), keep = fwd ? tail : head, Q = fwd ? G.chainStart(keep) : G.chainEnd(keep), curve = M.chainToCurve(keep);
  if ((curve || []).length !== (neck.curve || []).length) fail(`${a} cm reaches past the first stretch of the neck curve. Take out less, or straighten the neck first.`);
  plan.shape(f.id, (n) => { O.movePointTo(n, top, Q); const e = M.edgeOf(n, neck.id); if (curve) e.curve = curve.map((q) => q.slice()); });
  plan.say(`Back neck: ${a} cm taken out at the centre back. The top of the centre back moves ${a} cm along the neckline, so the centre-back seam leans in to the neck; the neck gets ${a} cm shorter (${cm(L)} to ${cm(L - a)}), and a facing drafted from it follows.`);
  plan.say(`The centre back is ${cm(len(plan.pat.pieces[f.id], ce.id))} long (was ${cm(len(pc, ce))}).`);
  return { ...plan, check };
}

/* A gaping armhole: the pinch is turned into the piece's dart. The side of the piece between the pinch and the dart turns
   about the dart point until the pinch is closed: the dart opens by the same angle, the armhole is the amount shorter, and
   the side seam and the waist keep their lengths. The armhole keeps its two ends' directions. */
function armholeGape(pat, c) {
  const a = positive(amountOf(c, 4), 'An armhole pinch'), f = finder(pat, pieceFor(pat, c, c.where || 'front'), c), pc = f.pc, plan = new Plan(pat), arm = f.edge('armhole'), d = f.dart();
  if (!d) fail(`${f.who} has no dart to turn the pinch into. Add a dart first (open-dart), or ease the armhole: shorten it in the sleeve or the binding.`);
  if (arm.curve && arm.curve.length !== 2) fail(`The armhole of ${f.who} is a curve in several parts; this correction needs it in one.`);
  const L = len(pc, arm), at = c.at != null ? Number(c.at) : L * 0.45; if (!(at > 0.5 && at < L - 0.5)) fail(`Give where the pinch is, in cm along the armhole from "${M.label(arm.from)}": between 0.5 and ${M.round(L - 0.5, 1)}.`);
  const mouth = M.edgeOf(pc, d.edge), A = pc.points[d.apex], G0 = G.chainAt(M.edgeChain(pc, arm), at).point, rad = G.dist(A, G0), fold = M.foldEdges(pc);
  if (a >= rad) fail('The pinch is wider than its distance to the dart point.');
  /* the side that turns: from the armhole round to the dart's mouth, the way that does not cross the fold */
  const ways = [[arm.to, mouth.from, 1], [arm.from, mouth.to, -1]].map(([s, e, dir]) => { const pts = along(pc, s, e, dir); return { pts, dir, edges: edgesAlong(pc, pts, dir), end: s }; }).filter((w) => !w.edges.some((e) => e.id === arm.id || e.id === mouth.id));
  const way = ways.filter((w) => !w.edges.some((e) => fold.includes(e.id))).sort((x, y) => x.pts.length - y.pts.length)[0] || fail(`The dart of ${f.who} cannot be reached from the armhole without crossing the fold.`);
  const toFixed = G.unit(G.sub(G.chainAt(M.edgeChain(pc, arm), way.end === arm.to ? at - 0.3 : at + 0.3).point, G0));
  let ang = 2 * Math.asin(a / (2 * rad)); if (G.dot(G.sub(G.rotate(G0, A, ang), G0), toFixed) < 0) ang = -ang;
  const set = new Set(way.pts), w0 = M.dartInfo(pc, d).width;
  plan.shape(f.id, (n) => {
    carry(n, set, (q) => G.rotate(q, A, ang));
    /* the armhole's handle at the end that turned is slid along its own line until the armhole is exactly the amount shorter */
    const e = M.edgeOf(n, arm.id); if (!e.curve) return; const i = way.end === arm.to ? 1 : 0, end = n.points[way.end], h0 = e.curve[i], put = (s) => { e.curve[i] = G.add(end, G.mul(G.sub(h0, end), s)); return len(n, e) - (L - a); };
    let s0 = 1, e0 = put(s0), s1 = 0.9, e1 = put(s1); for (let k = 0; k < 40 && Math.abs(e1) > 1e-7 && Math.abs(e1 - e0) > 1e-12; k++) { const s2 = Math.max(0.15, Math.min(3, s1 - (e1 * (s1 - s0)) / (e1 - e0))); s0 = s1; e0 = e1; s1 = s2; e1 = put(s1); }
  });
  const now = plan.pat.pieces[f.id], w1 = M.dartInfo(now, M.dartOf(now, d.id)).width;
  plan.say(`Armhole gape, ${f.who.toLowerCase()}: ${a} cm pinched out of the armhole ${cm(at)} from the ${M.label(arm.from)}, and turned into the ${M.label(d.id)}, which is ${cm(w1 - w0)} wider (${cm(w0)} to ${cm(w1)}). The armhole is ${cm(L - len(now, arm.id))} shorter; the side seam and the waist keep their lengths.`);
  plan.say('A sleeve drafted to this armhole in a design is drafted again to the shorter one.');
  return { ...plan, check: (before, after) => { const p0 = before.pieces[f.id], p1 = after.pieces[f.id]; return [{ what: `the armhole is ${a} cm shorter`, was: len(p0, arm.id), now: len(p1, arm.id), ok: Math.abs(len(p0, arm.id) - len(p1, arm.id) - a) < 0.03 }, ...way.edges.map((e) => ({ what: `${M.label(e.id)} keeps its length`, was: len(p0, e.id), now: len(p1, e.id), ok: Math.abs(len(p0, e.id) - len(p1, e.id)) < 0.01 }))]; } };
}

/* Take in (or, with a negative amount, let out) at a seam. Each piece of the seam gives half the amount.
     at: 'start' | 'end' | a corner's name or a word in it ('waist', 'underarm', 'hem')   that end of the seam moves in along the
                                                 edge that crosses it there (the waist, the armhole), tapering to nothing at the other end
     at: 'whole'                                 both ends move: the same all along
     at: a number                                that many cm from the seam's start: the seam is curved in there, tapering to nothing at both ends */
function takeIn(pat, c, sign) {
  const a = sign * amountOf(c, 8), sid = c.seam || 'side', s = (pat.seams || []).find((k) => k.id === sid) || fail(`There is no seam "${sid}". The seams are: ${(pat.seams || []).map((k) => k.id).join(', ') || 'none'}.`);
  const plan = new Plan(pat), sides = [s.a, ...(Array.isArray(s.b) ? [s.b] : [])].map((runs) => { if (runs.length !== 1) fail(`The ${M.label(sid)} seam runs over more than one piece on one side; take it in piece by piece.`); return { id: runs[0].piece, w: walkSide(pat, runs) }; });
  const at = c.at == null ? 'whole' : c.at, verb = a > 0 ? 'taken in' : 'let out', half = Math.abs(a) / 2, moved = [];
  const ends = (sd) => { const st = sd.w.steps, first = st[0], last = st[st.length - 1]; return { start: first.fwd ? first.edge.from : first.edge.to, end: last.fwd ? last.edge.to : last.edge.from, corners: [first.fwd ? first.edge.from : first.edge.to, ...st.map((k) => (k.fwd ? k.edge.to : k.edge.from))], ids: st.map((k) => k.edge.id) }; };
  /* one corner of the seam, moved along the edge that crosses the seam there (or square to the seam, at a corner inside it) */
  const moveCorner = (sd, name) => {
    const pc = plan.pat.pieces[sd.id], E = ends(sd), P0 = pc.points[name], cross = pc.edges.find((e) => (e.from === name || e.to === name) && !E.ids.includes(e.id) && !M.isMouth(pc, e.id)), seamE = pc.edges.find((e) => (e.from === name || e.to === name) && E.ids.includes(e.id));
    let dir;
    if (cross && (name === E.start || name === E.end)) { const ch = M.edgeChain(pc, cross), t = cross.from === name ? G.chainAt(ch, 0).tangent : G.mul(G.chainAt(ch, 1e9).tangent, -1); dir = G.unit(t); } else { const ch = M.edgeChain(pc, seamE), t = seamE.from === name ? G.chainAt(ch, 0).tangent : G.chainAt(ch, 1e9).tangent; dir = inward(pc, G.chainAt(ch, seamE.from === name ? 0.5 : len(pc, seamE) - 0.5).point, t); }
    const to = G.add(P0, G.mul(dir, a / 2)); plan.shape(sd.id, (n) => O.movePointTo(n, name, to)); moved.push({ piece: sd.id, point: name, from: P0 });
  };
  const cornerNamed = (sd, word) => { const E = ends(sd); return E.corners.find((k) => k === word) || E.corners.find((k) => k.split(/[_-]/).includes(word)); };
  if (typeof at === 'number' || /^-?[\d.]+$/.test(String(at))) {
    const d = Number(at);
    for (const sd of sides) {
      if (sd.w.steps.length !== 1) fail(`The ${M.label(sid)} seam is in several edges on ${pat.pieces[sd.id].name || sd.id}; give one of its corners instead of a distance.`);
      const st = sd.w.steps[0], L = st.length; if (!(d > 0.5 && d < L - 0.5)) fail(`${d} cm is not inside the ${M.label(sid)} seam, which is ${cm(L)} long. Use at: "start" or "end" for its ends.`);
      if (!st.edge.curve) plan.do({ op: 'curve', piece: sd.id, edge: st.edge.id }); const pc = plan.pat.pieces[sd.id], e = M.edgeOf(pc, st.edge.id);
      if (e.curve.length !== 2) fail(`The ${M.label(sid)} seam of ${pc.name || sd.id} is a curve in several parts; this correction needs it in one.`);
      const ch = M.edgeChain(pc, e), along0 = st.fwd ? d : L - d, here = G.chainAt(ch, along0), t = here.t, n = inward(pc, here.point, here.tangent), w = [3 * (1 - t) ** 2 * t, 3 * (1 - t) * t ** 2], k = (a / 2) / (w[0] ** 2 + w[1] ** 2);
      plan.shape(sd.id, (nx) => { const x = M.edgeOf(nx, e.id); x.curve = x.curve.map((q, i) => G.add(q, G.mul(n, k * w[i]))); }); moved.push({ piece: sd.id, edge: e.id, at: along0, from: here.point });
    }
    plan.say(`${M.label(sid)} seam: ${cm(Math.abs(a))} ${verb} ${d} cm from its start, ${cm(half)} on each piece. The seam is curved ${a > 0 ? 'in' : 'out'} there and comes back to nothing at both ends, which stay where they are.`);
  } else {
    for (const sd of sides) {
      const E = ends(sd), list = at === 'whole' ? E.corners : at === 'start' ? [E.start] : at === 'end' ? [E.end] : [cornerNamed(sd, at) || fail(`The ${M.label(sid)} seam of ${pat.pieces[sd.id].name || sd.id} has no corner called "${at}". Its corners are ${E.corners.join(', ')}. Give one of them, "start", "end", "whole", or a distance in cm.`)];
      for (const name of list) moveCorner(sd, name);
    }
    const where = at === 'whole' ? 'all along' : `at the ${M.label(String(at))}`;
    plan.say(`${M.label(sid)} seam: ${cm(Math.abs(a))} ${verb} ${where}, ${cm(half)} on each piece${s.b === 'mirror' ? ' (each half of the garment)' : ''}.${at === 'whole' ? '' : ' It tapers to nothing at the other end of the seam.'} The edges that cross the seam there are ${cm(half)} ${a > 0 ? 'shorter' : 'longer'} on each piece, so a seam sewn to them in a design (a waistband, a peplum, a sleeve) has to follow.`);
  }
  plan.trueUp(pat);
  return { ...plan, check: (before, after) => moved.map((m) => { const p1 = after.pieces[m.piece]; if (m.point) { const dd = G.dist(m.from, p1.points[m.point]); return { what: `${m.point} of ${m.piece} moved ${half} cm`, was: 0, now: dd, ok: Math.abs(dd - half) < 0.03 }; } const dd = G.chainNearest(M.edgeChain(p1, M.edgeOf(p1, m.edge)), m.from).d; return { what: `the ${M.label(sid)} seam of ${m.piece} is ${half} cm ${a > 0 ? 'in' : 'out'} at that place`, was: 0, now: dd, ok: Math.abs(dd - half) < 0.05 }; }) };
}

/* Longer or shorter: at the lengthen/shorten line of every piece that shares the length, so that the seams between them
   keep walking. where: 'bodice' (front and back), or a piece; pieces: [ids] names them outright. */
function lengthenAll(pat, c, sign) {
  const a = sign * positive(amountOf(c, 20), sign > 0 ? 'Lengthening' : 'Shortening'), where = c.where || 'bodice', plan = new Plan(pat);
  const ids = c.pieces ? c.pieces.map((k) => (pat.pieces[k] ? k : fail(`There is no piece "${k}".`))) : where === 'bodice' ? ['front', 'back'].map((w) => pieceFor(pat, {}, w)) : [pieceFor(pat, { piece: pat.pieces[where] ? where : undefined }, where)];
  for (const id of ids) { const pc = pat.pieces[id], ls = (pc.lines || []).filter((l) => l.kind === 'lengthen'); if (!(c.on ? ls.some((l) => l.id === c.on) : ls.length)) fail(`${pc.name || id} has no lengthen/shorten line${c.on ? ` "${c.on}"` : ''}, so it cannot be made ${a > 0 ? 'longer' : 'shorter'} with the others. Add one first: lengthen-line piece=${id} line=x,y/x,y.`); }
  for (const id of ids) plan.do({ op: 'lengthen', piece: id, by: a, ...(c.on ? { on: c.on } : {}) });
  const names = ids.map((id) => pat.pieces[id].name || id).join(' and ');
  plan.say(`${names}: ${cm(Math.abs(a))} ${a > 0 ? 'longer' : 'shorter'} at the lengthen/shorten line${ids.length > 1 ? 's, the same on each, so the seams between them still match' : ''}. Everything below the line moves; a dart that crosses it gets ${a > 0 ? 'longer' : 'shorter'}.`);
  plan.trueUp(pat);
  const span = (pc) => { const l = (pc.lines || []).find((k) => k.kind === 'lengthen' && (!c.on || k.id === c.on)), n = G.unit(G.perp(G.sub(l.b, l.a))), v = M.outlinePoly(pc, 0.02).map((q) => G.dot(q, n)); return Math.max(...v) - Math.min(...v); };
  return { ...plan, check: (before, after) => ids.map((id) => ({ what: `${id} is ${Math.abs(a)} cm ${a > 0 ? 'longer' : 'shorter'}`, was: span(before.pieces[id]), now: span(after.pieces[id]), ok: Math.abs(span(after.pieces[id]) - span(before.pieces[id]) - a) < 0.03 })) };
}

/* The shoulder line turned about the neck point: its length does not change, so the shoulder seam still walks.
     forward-shoulder   the seam moves forward by the amount at the tip: the front tip down by half, the back tip up by half
     shoulder-slope     both tips down by the amount (sloping shoulders); negative, both up (square shoulders) */
function shoulder(pat, c, how) {
  const a = amountOf(c, 4), plan = new Plan(pat), moved = [];
  for (const [which, d] of how === 'forward' ? [['front', a / 2], ['back', -a / 2]] : [['front', a], ['back', a]]) {
    const f = finder(pat, pieceFor(pat, {}, which), c), pc = f.pc, np = f.point('neck_point'), tip = f.point('shoulder_tip'), N = pc.points[np], T0 = pc.points[tip], Ls = G.dist(N, T0);
    if (Math.abs(d) >= Ls) fail('That is more than the shoulder is long.');
    const n = inward(pc, G.lerp(N, T0, 0.5), G.sub(T0, N)); let ang = 2 * Math.asin(Math.abs(d) / (2 * Ls)); if (G.dot(G.sub(G.rotate(T0, N, ang), T0), n) * d < 0) ang = -ang;
    plan.shape(f.id, (nx) => O.movePointTo(nx, tip, G.rotate(T0, N, ang))); moved.push({ piece: f.id, tip, from: T0, by: Math.abs(d), sh: pc.edges.find((e) => (e.from === np && e.to === tip) || (e.from === tip && e.to === np)) });
  }
  if (how === 'forward') plan.say(`Shoulder ${a > 0 ? 'forward' : 'back'}: the shoulder seam moves ${cm(Math.abs(a))} ${a > 0 ? 'forward' : 'back'} at the tip. The front shoulder tip goes ${a > 0 ? 'down' : 'up'} ${cm(Math.abs(a) / 2)} and the back one ${a > 0 ? 'up' : 'down'} the same, each turning about its neck point, so the seam keeps its length. The front armhole is that much ${a > 0 ? 'shorter' : 'longer'} and the back one ${a > 0 ? 'longer' : 'shorter'}.`);
  else plan.say(`${a > 0 ? 'Sloping' : 'Square'} shoulders: both shoulder tips go ${a > 0 ? 'down' : 'up'} ${cm(Math.abs(a))}, each turning about its neck point, so the seam keeps its length. Both armholes get ${a > 0 ? 'shorter' : 'longer'} at the top by about that much.`);
  plan.trueUp(pat);
  return { ...plan, check: (before, after) => moved.flatMap((m) => { const p0 = before.pieces[m.piece], p1 = after.pieces[m.piece], dd = G.dist(m.from, p1.points[m.tip]); return [{ what: `the ${m.piece} shoulder tip moved ${m.by} cm`, was: 0, now: dd, ok: Math.abs(dd - m.by) < 0.01 }, ...(m.sh ? [{ what: `the ${m.piece} shoulder keeps its length`, was: len(p0, m.sh.id), now: len(p1, m.sh.id), ok: Math.abs(len(p0, m.sh.id) - len(p1, m.sh.id)) < 0.01 }] : [])]; }) };
}

/* Swayback: a tuck across the back at the waist, the amount deep at the centre back and nothing at the side seam. The waist
   line, with the dart's mouth in it, turns about the side-waist corner until the centre-back waist has come up by the amount.
   The waist keeps its length and the side seam is not touched; the centre back is shorter. */
function swayback(pat, c) {
  const a = positive(amountOf(c, 5), 'A swayback tuck'), f = finder(pat, pieceFor(pat, c, 'back'), c), pc = f.pc, plan = new Plan(pat), cw = f.point('centre_waist'), sw = f.point('side_waist'), ce = f.centre(), top = ce.from === cw ? ce.to : ce.from;
  const ways = [1, -1].map((dir) => { const pts = along(pc, sw, cw, dir); return { pts, edges: edgesAlong(pc, pts, dir) }; }).filter((w) => !w.edges.some((e) => e.id === ce.id)), way = ways.sort((x, y) => x.pts.length - y.pts.length)[0] || fail('The waist cannot be followed from the side to the centre back.');
  const H = pc.points[sw], C0 = pc.points[cw], rad = G.dist(H, C0), up = G.unit(G.sub(pc.points[top], C0)); if (a >= rad) fail('That is more than the waist is wide.');
  let ang = 2 * Math.asin(a / (2 * rad)); if (G.dot(G.sub(G.rotate(C0, H, ang), C0), up) < 0) ang = -ang;
  plan.shape(f.id, (n) => carry(n, new Set(way.pts.filter((k) => k !== sw)), (q) => G.rotate(q, H, ang), way.edges.map((e) => e.id)));
  const now = plan.pat.pieces[f.id]; plan.say(`Swayback: a ${cm(a)} tuck at the centre-back waist, tapering to nothing at the side seam. The waist line turns about the side-waist corner and the centre-back waist comes up ${cm(a)}; the centre back is ${cm(len(pc, ce) - len(now, ce.id))} shorter (${cm(len(pc, ce))} to ${cm(len(now, ce.id))}). The waist keeps its length and the side seam is not touched.`);
  for (const d of now.darts || []) { const i = M.dartInfo(now, d); if (Math.abs(i.legFrom - i.legTo) > 0.1) plan.say(`The legs of the ${M.label(d.id)} now differ by ${cm(Math.abs(i.legFrom - i.legTo))}: true the dart (true-dart) before cutting.`); }
  return { ...plan, check: (before, after) => { const p0 = before.pieces[f.id], p1 = after.pieces[f.id], dd = G.dist(p0.points[cw], p1.points[cw]); return [{ what: `the centre-back waist came up ${a} cm`, was: 0, now: dd, ok: Math.abs(dd - a) < 0.01 }, ...way.edges.map((e) => ({ what: `${M.label(e.id)} keeps its length`, was: len(p0, e.id), now: len(p1, e.id), ok: Math.abs(len(p0, e.id) - len(p1, e.id)) < 0.01 }))]; } };
}

/* The point of a dart, moved: lower, higher, toward the side or toward the centre. No seam changes. */
function dartPoint(pat, c) {
  const a = positive(amountOf(c, 8), 'Moving a dart point'), f = finder(pat, pieceFor(pat, c, c.where || 'front'), c), pc = f.pc, d = f.dart() || fail(`${f.who} has no dart.`), plan = new Plan(pat), A = pc.points[d.apex];
  const ce = f.centre(false), cx = ce ? (pc.points[ce.from][0] + pc.points[ce.to][0]) / 2 : null, out = cx == null ? 0 : Math.sign(A[0] - cx) || 1;
  const dirs = { lower: [0, 1], higher: [0, -1], side: [out, 0], centre: [-out, 0] }, v = dirs[c.direction] || fail('Say which way the dart point moves: lower, higher, side or centre.');
  if (!v[0] && !v[1]) fail(`${f.who} has no centre edge this page can find, so "toward the ${c.direction}" has no direction. Name the centre edge: names: { centre: "<edge>" }.`);
  const to = G.add(A, G.mul(v, a)); if (!G.inPoly(M.outlinePoly(pc, 0.02), to)) fail('That would put the dart point outside the piece.');
  plan.do(mp(f.id, d.apex, to)); const i = M.dartInfo(plan.pat.pieces[f.id], d);
  plan.say(`${M.label(d.id)}, ${f.who.toLowerCase()}: its point moves ${cm(a)} ${c.direction === 'side' ? 'toward the side seam' : c.direction === 'centre' ? 'toward the centre' : c.direction}. The mouth stays where it is, so no seam changes.`);
  if (Math.abs(i.legFrom - i.legTo) > 0.1) plan.say(`Its legs now differ by ${cm(Math.abs(i.legFrom - i.legTo))}: true the dart (true-dart) before cutting.`);
  return { ...plan, check: (before, after) => { const dd = G.dist(before.pieces[f.id].points[d.apex], after.pieces[f.id].points[d.apex]); return [{ what: `the dart point moved ${a} cm`, was: 0, now: dd, ok: Math.abs(dd - a) < 0.001 }]; } };
}
/* A dart made wider (or, negative, narrower): each corner of its mouth moves half the amount along the mouth, away from the
   other. The edge the dart is in gets the amount shorter when sewn: widening a waist dart takes the waist in. */
function dartWidth(pat, c) {
  const a = amountOf(c, 6), f = finder(pat, pieceFor(pat, c, c.where || 'front'), c), pc = f.pc, d = f.dart() || fail(`${f.who} has no dart.`), plan = new Plan(pat), m = M.edgeOf(pc, d.edge), i0 = M.dartInfo(pc, d), u = G.unit(G.sub(i0.to, i0.from));
  if (i0.width + a < 0.3) fail(`The ${M.label(d.id)} is ${cm(i0.width)} wide: it cannot lose ${cm(-a)}. Let it out whole instead (close-dart).`);
  const nb = (name) => pc.edges.find((e) => e.id !== m.id && (e.from === name || e.to === name)); for (const [name] of [[m.from], [m.to]]) if (len(pc, nb(name)) <= a / 2 + 0.2) fail(`There is not ${cm(a / 2)} of "${M.label(nb(name).id)}" beside the dart to take.`);
  plan.shape(f.id, (n) => { O.movePointTo(n, m.from, G.add(i0.from, G.mul(u, -a / 2))); O.movePointTo(n, m.to, G.add(i0.to, G.mul(u, a / 2))); });
  plan.say(`${M.label(d.id)}, ${f.who.toLowerCase()}: ${cm(Math.abs(a))} ${a > 0 ? 'wider' : 'narrower'} (${cm(i0.width)} to ${cm(i0.width + a)}), half on each side of it. The edge it is in is ${cm(Math.abs(a))} ${a > 0 ? 'shorter' : 'longer'} when the dart is sewn, so a seam sewn to that edge in a design has to follow. The side and shoulder seams are not touched.`);
  plan.trueUp(pat);
  return { ...plan, check: (before, after) => { const w = (p) => M.dartInfo(p.pieces[f.id], M.dartOf(p.pieces[f.id], d.id)).width; return [{ what: `the dart is ${Math.abs(a)} cm ${a > 0 ? 'wider' : 'narrower'}`, was: w(before), now: w(after), ok: Math.abs(w(after) - w(before) - a) < 0.01 }]; } };
}

/* The vocabulary. `fields` is what a form asks, in order: { key, label, options? | number } (draper/page-fit.js). */
const amount = (label = 'Amount, cm', value = 1) => ({ key: 'amount', label, number: true, value });
const FB = { key: 'where', label: 'Piece', options: [['front', 'front'], ['back', 'back']] };
export const KINDS = {
  'back-neck': { name: 'Back neck gapes', says: 'A pinch at the centre back neck. The centre-back seam leans in to the neck by the amount; on a back cut on the fold it becomes a neck dart.', fields: [amount('Pinched out, cm', 1.5)], compile: backNeck, short: (c) => `back neck pinch ${c.amount} cm` },
  'armhole-gape': { name: 'Armhole gapes', says: 'A pinch in the armhole, turned into the dart of that piece. The armhole gets shorter and the dart wider; the side seam keeps its length.', fields: [FB, amount('Pinched out, cm', 1)], compile: armholeGape, short: (c) => `${c.where || 'front'} armhole pinch ${c.amount} cm` },
  'take-in': { name: 'Take in at a seam', says: 'The seam moves in at one place, half the amount on each piece, tapering to nothing.', fields: [{ key: 'seam', label: 'Seam', seams: true }, { key: 'at', label: 'Where', places: true }, amount('Taken out, cm', 1)], compile: (p, c) => takeIn(p, c, 1), short: (c) => `${M.label(c.seam || 'side')} seam taken in ${c.amount} cm at ${c.at == null ? 'whole' : typeof c.at === 'number' ? `${c.at} cm` : M.label(c.at)}` },
  'let-out': { name: 'Let out at a seam', says: 'The seam moves out at one place, half the amount on each piece. For more room across the bust or the waist, let out the side seam there, or all along.', fields: [{ key: 'seam', label: 'Seam', seams: true }, { key: 'at', label: 'Where', places: true }, amount('Let out, cm', 1)], compile: (p, c) => takeIn(p, c, -1), short: (c) => `${M.label(c.seam || 'side')} seam let out ${c.amount} cm at ${c.at == null ? 'whole' : typeof c.at === 'number' ? `${c.at} cm` : M.label(c.at)}` },
  lengthen: { name: 'Lengthen', says: 'Longer at the lengthen/shorten line, on every piece that shares the length.', fields: [{ key: 'where', label: 'What', groups: true }, amount('Longer by, cm', 2)], compile: (p, c) => lengthenAll(p, c, 1), short: (c) => `lengthen ${c.pieces ? c.pieces.join(' + ') : c.where || 'bodice'} ${c.amount} cm` },
  shorten: { name: 'Shorten', says: 'Shorter at the lengthen/shorten line, on every piece that shares the length.', fields: [{ key: 'where', label: 'What', groups: true }, amount('Shorter by, cm', 2)], compile: (p, c) => lengthenAll(p, c, -1), short: (c) => `shorten ${c.pieces ? c.pieces.join(' + ') : c.where || 'bodice'} ${c.amount} cm` },
  'forward-shoulder': { name: 'Shoulder seam sits too far back', says: 'The shoulder seam moves forward at the tip: the front tip down by half the amount, the back tip up by half. A negative amount moves it back.', fields: [amount('Forward by, cm', 1)], compile: (p, c) => shoulder(p, c, 'forward'), short: (c) => `shoulder seam ${c.amount > 0 ? 'forward' : 'back'} ${Math.abs(c.amount)} cm` },
  'shoulder-slope': { name: 'Shoulder slope', says: 'Both shoulder tips down by the amount, for sloping shoulders. A negative amount raises them, for square shoulders.', fields: [amount('Tip lowered by, cm (negative raises)', 1)], compile: (p, c) => shoulder(p, c, 'slope'), short: (c) => `shoulder tips ${c.amount > 0 ? 'lowered' : 'raised'} ${Math.abs(c.amount)} cm` },
  swayback: { name: 'Swayback', says: 'A tuck across the back at the waist: the amount at the centre back, nothing at the side seam.', fields: [amount('Tuck at the centre back, cm', 1.5)], compile: swayback, short: (c) => `swayback tuck ${c.amount} cm` },
  'dart-point': { name: 'Move a dart point', says: 'The point of the dart moves; its mouth stays, so no seam changes.', fields: [FB, { key: 'direction', label: 'Which way', options: [['lower', 'lower'], ['higher', 'higher'], ['side', 'toward the side seam'], ['centre', 'toward the centre']] }, amount('By, cm', 1.5)], compile: dartPoint, short: (c) => `${c.where || 'front'} dart point ${c.direction} ${c.amount} cm` },
  'dart-width': { name: 'Dart wider or narrower', says: 'The dart takes more (or, negative, less). The edge it is in gets that much shorter when sewn: a wider waist dart takes the waist in.', fields: [FB, amount('Wider by, cm (negative narrows)', 1)], compile: dartWidth, short: (c) => `${c.where || 'front'} dart ${c.amount > 0 ? 'wider' : 'narrower'} ${Math.abs(c.amount)} cm` },
};
export const describe = (c) => (KINDS[c.kind] ? KINDS[c.kind].short(c) : String(c.kind));

/* The steps a correction comes to on this pattern. Throws a DraperError, saying why, when it cannot be done.
   { steps, notes, check(before, after) -> [{ what, was, now, ok }], pattern: what the steps give } */
export function compile(pattern, correction) {
  const c = correction || {}, k = KINDS[c.kind] || fail(`There is no correction "${c.kind}". There are: ${Object.keys(KINDS).join(', ')}.`);
  const errors = M.validate(pattern).errors; if (errors.length) fail(`The block has errors: ${errors[0]}`);
  const r = k.compile(pattern, c); return { steps: r.steps, notes: r.notes, check: r.check, pattern: r.pat };
}
/* What a correction would do, in words, without doing it: { ok, text }. */
export function preview(pattern, correction) { try { const r = compile(pattern, correction); return { ok: true, text: r.notes.join('\n') }; } catch (e) { if (!(e instanceof M.DraperError)) throw e; return { ok: false, text: e.message }; } }

/* ------------------------------------------------------------ a fitting */
const today = () => new Date().toISOString().slice(0, 10);
/* Work a fitting out on a block pattern, without touching any project: each correction is compiled against the block as the
   ones before it left it. { results: [{ correction, text, status: 'done' | 'refused', why, steps, notes, broken, checks }], steps, pattern } */
export function plan(pattern, fitting) {
  const list = (fitting && fitting.corrections) || []; if (!list.length) fail('The fitting has no correction in it.');
  let pat = pattern; const results = [], steps = [];
  for (const c of list) {
    const res = { correction: c, text: describe(c), status: 'refused', why: '', steps: [], notes: [], broken: [], checks: [] };
    try {
      const was = new Map(walkAll(pat).map((w) => [w.id, w.ok])), r = compile(pat, c), run = T.replay(pat, r.steps), bad = run.log.find((l) => !l.ok); if (bad) fail(bad.error);
      res.status = 'done'; res.steps = r.steps; res.notes = r.notes; res.checks = r.check(pat, run.pattern);
      res.broken = walkAll(run.pattern).filter((w) => !w.ok && was.get(w.id) !== false).map((w) => ({ seam: w.id, what: w.problems.join(' ') }));
      for (const k of res.checks) if (!k.ok) res.notes.push(`! Not as meant: ${k.what} (was ${M.round(k.was, 2)}, is ${M.round(k.now, 2)}).`);
      for (const b of res.broken) res.notes.push(`! The ${M.label(b.seam)} seam no longer matches: ${b.what} True it (true-seam seam=${b.seam}).`);
      pat = run.pattern; steps.push(...r.steps);
    } catch (e) { if (!(e instanceof M.DraperError)) throw e; res.why = e.message; }
    results.push(res);
  }
  return { results, steps, pattern: pat };
}
/* What is kept of a fitting, in project.fittings. `version` is the block version it made (null: nothing could be done). */
export function record(project, fitting, planned, version) {
  const f = { id: fitting.id || P.newId('f'), date: fitting.date || today(), garment: GARMENTS.includes(fitting.garment) ? fitting.garment : 'toile', ...(fitting.fabric ? { fabric: String(fitting.fabric) } : {}), notes: String(fitting.notes || ''), corrections: M.clone(fitting.corrections), version, from: version == null ? project.block.version : version - 1,
    results: planned.results.map((r) => ({ text: r.text, status: r.status, ...(r.why ? { why: r.why } : {}), ...(r.broken.length ? { broken: r.broken.map((b) => b.seam) } : {}), steps: r.steps.map(T.format) })) };
  (project.fittings ||= []).push(f); return f;
}
/* Apply a fitting to a project's block: a correction is begun, every correction that can be done is, and the block becomes
   its next version with the old one kept (draper/project.js). The project's own design is then on the new block; give the
   returned block to every other design on it with project.rebase.
   { ok, version, block, results, fitting, design: { ok, lines }, seams: [seams of the new block that do not walk] } */
export function applyFitting(project, fitting) {
  if (project.draft) fail('The block is being corrected already. Finish that, or leave it, before a fitting is applied.');
  const planned = plan(project.block.pattern, fitting), done = planned.results.filter((r) => r.status === 'done');
  if (!done.length) return { ok: false, version: project.block.version, block: project.block, results: planned.results, fitting: null, design: { ok: true, lines: [] }, seams: [] };
  const was = project.block; P.beginCorrection(project); project.draft.steps.push(...M.clone(planned.steps));
  let mine; try { mine = P.finishCorrection(project); } catch (e) { P.dropCorrection(project); throw e; }
  const before = P.table({ ...project, block: was, draft: undefined }).pattern; project.block = was; const design = P.rebase(project, mine), rec = record(project, fitting, planned, mine.version);
  for (const l of lostSeams(before, P.table(project).pattern)) if (!design.lines.some((k) => k.includes(l.label))) { design.lines.push(l.text); design.ok = false; }
  return { ok: true, version: mine.version, block: project.block, results: planned.results, fitting: rec, design, seams: walkAll(project.block.pattern).filter((w) => !w.ok).map((w) => w.id) };
}

/* Seams of a design that walked on the old block and do not on the new one. project.rebase only sees a step that breaks a
   seam it met whole; a seam made by one step and gathered by the next is missed there, and is found here. */
export function lostSeams(before, after) {
  const was = new Map(walkAll(before).map((w) => [w.id, w.ok]));
  return walkAll(after).filter((w) => !w.ok && was.get(w.id)).map((w) => ({ seam: w.id, label: M.label(w.id), text: `The ${M.label(w.id)} seam of the design no longer matches: ${w.problems.join(' ')}` }));
}
/* The block's versions as the fittings made them: "v2: fitting of 2026-12-28 (toile): back neck pinch 1.5 cm, lengthen bodice 2 cm". */
export function history(project) {
  const out = [];
  for (const f of project.fittings || []) {
    const done = f.results.filter((r) => r.status === 'done').map((r) => r.text), no = f.results.filter((r) => r.status !== 'done');
    out.push(`${f.version == null ? `v${f.from}, not changed` : `v${f.version}`}: fitting of ${f.date} (${f.garment}${f.fabric ? `, ${f.fabric}` : ''}): ${done.join(', ') || 'nothing could be done'}${no.length ? `. Not done: ${no.map((r) => `${r.text} (${r.why})`).join('; ')}` : ''}${f.notes ? `. ${f.notes}` : ''}`);
  }
  return out;
}
/* How much fitting the block has been through. openIssues: corrections of the last fitting that could not be done, and seams
   of the block that do not walk. */
export function maturity(project) {
  const fs = (project.fittings || []).filter((f) => f.version != null), all = project.fittings || [], last = all[all.length - 1];
  const issues = [...(last ? last.results.filter((r) => r.status !== 'done').map((r) => `${r.text}: ${r.why}`) : []), ...walkAll(project.block.pattern).filter((w) => !w.ok).map((w) => `The ${M.label(w.id)} seam of the block does not match.`)];
  return { fittings: fs.length, last: last ? last.date : null, version: project.block.version, openIssues: issues.length, issues };
}
