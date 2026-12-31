/* draper/rules.js — one rules engine for a pattern and its project. Pure: no DOM.

     review(pattern, project)   -> { errors, warnings, asks, assumptions }
     blocking(pattern, project) -> the errors: what stops printing and export
     answer(project, ask, id)   -> the project's `choices` with this ask answered (the page saves it)
     exportBlock(pattern, project) -> { blocked, lines }

   An item is { code, text, where: { piece?, edge?, seam? }, fix?, steps?, amount? }. An ask is { code, question, text, options:
   [{ id, label, consequence }], where }. Nothing here decides a taste call: an ask has no default, and an answered ask comes back
   as an assumption with its choice.

   Every threshold is a named number in R, with where it comes from. tools/draper/notes/rules.md lists them. None was measured.
   The engine reads the pattern by the names the blocks use: edges called neck*, waist*, hem*, cap_*, points called underarm,
   bust_point, shoulder_blade. A pattern with other names gets fewer checks, never a wrong one. */
import * as G from './geom.js';
import * as M from './model.js';
import { walkSeam, walkSide, cornerSums, insideAngle } from './walk.js';
import { cardFor } from './project.js';
import { readCard } from './sim/card.js';
import { OPS } from './steps.js';
import { BLEND } from './ops.js';

/* −10 % ease on a knit (docs/draper-conventions.md) leaves half the stretch for moving in only if the cloth gives this much across. */
export const NEED_PCT = 22.2;
export const CLOSURES = ['hooks', 'snaps', 'lacing', 'zipper', 'buttons'];
export const R = {
  walk_cm: 0.3,              // a seam is out when its sides differ by more than 3 mm (walk.js; the format)
  corner_warn: 12,           // degrees off 180 where the outline crosses a seam end: says so (ordinary practice)
  corner_error: 25,          // degrees off 180: stops export (ordinary practice)
  match_len: 15,             // cm: a longer seam needs a match point (the review's list)
  match_ease: 1,             // cm of ease from which a seam needs a match point; less is spread over the whole seam (filled in)
  cap_ease: [0, 6],          // cm of cap ease in a woven (ordinary practice)
  cap_ease_knit: 1.5,        // cm of cap ease in a knit before it is questioned (ordinary practice)
  dart_share: 0.25,          // a dart takes up at most this share of the piece's width where it sits (ordinary practice)
  dart_width: 9,             // cm, the widest dart (ordinary practice)
  dart_legs: 0.3,            // cm the two legs may differ (the walk's own 3 mm)
  dart_edge: 1.5,            // cm an apex stays from the outline (ordinary practice)
  dart_landmark: 4,          // cm an apex may be from the bust point or shoulder blade (ordinary practice)
  dart_aim: 25,              // degrees the dart may point away from it (ordinary practice)
  dart_short: 2,             // cm: a dart ending nearer the bust point than this is sewn "right up to it"; stop 2 to 3 cm short
  fitted_ease: 10,           // cm of bust ease under which a woven bodice counts as close-fitting (ordinary practice)
  stretchy: 10,              // % across from which a card is treated as a stretch cloth; under it, it is the give of a woven (filled in)
  knit_ease: 0.10,           // the conventions' default: a knit is drafted a tenth smaller than the body
  use_of_stretch: 0.5,       // at most half the card's stretch is used up by the fit; the rest is for moving (conventions)
  gather: 1.5,               // gather ratio from which the cloth has to be drapey
  stiff_drape: 60,           // % drape coefficient above which gathers and flounces stand out (ordinary practice, set against the invented cards)
  stiff_bend: 2.5,           // cm bending length above which they do
  limp_drape: 45,            // % drape coefficient under which a cuff, band or facing needs interfacing
  bias: 20,                  // degrees a grainline is off both the length and the cross grain before the piece counts as bias-cut
  bias_stretch: 8,           // % bias stretch from which a bias piece is unstable
  recovery: 85,              // % recovery under which it is
};

const cm = (x) => `${(Math.round(x * 10) / 10).toFixed(1)} cm`, pct = (x) => `${Math.round(x * 10) / 10} %`, deg = (x) => `${Math.round(x)}°`;
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const has = (op) => Object.hasOwn(OPS, op);
const runsOf = (s) => [...(Array.isArray(s.a) ? s.a : []), ...(Array.isArray(s.b) ? s.b : []), ...(Array.isArray(s.runs) ? s.runs : [])];
const sName = (s) => M.seamName(s), eName = (id) => M.label(id);

/* ------------------------------------------------------------ what the pattern is, in the terms the rules use */
const copyOf = (pc) => pc.from != null;                               // a facing or a second layer: it has its source's outline
const times = (pc) => (M.foldEdges(pc).length ? 2 : 1) * (pc.cut || 1);   // how many times the outline goes round the body
const curved = (e) => !!(e.curve && e.curve.length);
function isRect(pc) { return pc.edges.length >= 4 && pc.edges.every((e) => !curved(e)) && !(pc.darts || []).length && pc.edges.every((e) => { const a = insideAngle(pc, e.from); return Math.abs(a - 90) < 0.5 || Math.abs(a - 180) < 0.5; }); }
const isFlounce = (pc) => { const i = pc.edges.find((e) => e.id === 'inner'), o = pc.edges.find((e) => e.id === 'outer'); return !!(i && o && curved(i) && curved(o)); };
const STRUCT = /cuff|collar|facing|waistband|band|binding|placket/i;
const structured = (pc, id) => pc.blank != null || STRUCT.test(`${pc.name || ''} ${id}`);
function width(pc, at, dir) { let lo = Infinity, hi = -Infinity; for (const q of M.outlinePoly(pc, 0.05)) { const k = G.dot(G.sub(q, at), dir); lo = Math.min(lo, k); hi = Math.max(hi, k); } return hi - lo; }
function chordAt(pc, y) { const p = M.outlinePoly(pc, 0.02), xs = []; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; if (a[1] !== b[1] && (a[1] - y) * (b[1] - y) <= 0) xs.push(a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])); }); return xs.length > 1 ? Math.max(...xs) - Math.min(...xs) : 0; }
function toOutline(pc, q, skip) { let d = Infinity; for (const e of pc.edges) if (e.id !== skip) d = Math.min(d, G.chainNearest(M.edgeChain(pc, e), q).d); return d; }
/* The grainline's angle off the length of the page, 0 to 90 degrees, and its direction. */
const grainOff = (pc) => { const v = G.sub(pc.grain[1], pc.grain[0]); return (Math.atan2(Math.abs(v[0]), Math.abs(v[1])) * 180) / Math.PI; };

/* How far round the garment is at the neck, the bust, the waist and the hem, in cm, from the pieces that are not copies.
   neck, waist and hem are the edges with those names; bust is each piece's width just under its `underarm` point. */
export function girths(pat) {
  const out = { neck: 0, bust: 0, waist: 0, hem: 0, pieces: [] };
  for (const [id, pc] of Object.entries(pat.pieces)) {
    if (copyOf(pc)) continue; let body = false;
    for (const e of pc.edges) { if (M.isMouth(pc, e.id)) continue; const k = /^neck/.test(e.id) ? 'neck' : /^waist/.test(e.id) ? 'waist' : /^hem/.test(e.id) ? 'hem' : null; if (k) { out[k] += M.edgeLength(pc, e) * times(pc); body = true; } }
    if (pc.points.underarm && pc.edges.some((e) => /^neck|^waist|^hem|^side/.test(e.id))) { out.bust += chordAt(pc, pc.points.underarm[1] + 0.05) * times(pc); body = true; }
    if (body) out.pieces.push(id);
  }
  return out;
}

/* A fabric card as the rules read it, or null. */
function cardOf(pr, pc) { if (!pr) return null; try { const c = cardFor(pr, pc); return c ? readCard(c) : null; } catch { return null; } }
const across = (c) => (c ? c.stretch.weft_pct : 0);
const stretchy = (c) => !!c && across(c) >= R.stretchy;
const says = (c, re) => !!c && re.test(`${c.kind || ''} ${c.name || ''} ${c.note || ''}`);
const drapeOf = (c) => ({ dc: c.drape.coefficient_pct, bend: Math.max(c.bending_length_cm.warp, c.bending_length_cm.weft) });
const stiff = (c) => { const d = drapeOf(c); return d.dc > R.stiff_drape || d.bend > R.stiff_bend; };
const numbers = (c) => { const d = drapeOf(c); return `drape coefficient ${pct(d.dc)}, bending length ${cm(d.bend)}`; };

/* ------------------------------------------------------------ closures */
const OPEN_WORDS = /\b(hooks?|snaps?|press studs?|lacing|laced|lace-up|zip(per)?s?)\b/i;
const kindIn = (t) => (/hook/i.test(t) ? 'hooks' : /snap|stud/i.test(t) ? 'snaps' : /lac/i.test(t) ? 'lacing' : 'zipper');
/* The openings a garment has: seams and finishes on the body whose `closure` names one, or whose note or method does.
   Buttons count only as `closure: 'buttons'` on a seam that is not `decorative`; a note that says "buttons" does not. */
export function openings(pat) {
  const body = new Set(girths(pat).pieces), out = [];
  for (const s of [...(pat.seams || []), ...(pat.finishes || [])]) {
    if (!runsOf(s).some((r) => body.has(r.piece))) continue;
    if (CLOSURES.includes(s.closure)) { if (!(s.closure === 'buttons' && s.decorative)) out.push({ seam: s.id, kind: s.closure, stated: true }); continue; }
    const t = `${s.note || ''} ${s.method || ''}`; if (OPEN_WORDS.test(t)) out.push({ seam: s.id, kind: kindIn(t.match(OPEN_WORDS)[0]), stated: false });
  }
  return out;
}

/* ------------------------------------------------------------ the review */
export function review(pattern, project = null) {
  const errors = [], warnings = [], asks = [], assumptions = [];
  const E = (code, text, where = {}, more = {}) => errors.push({ code, text, where, ...more }), W = (code, text, where = {}, more = {}) => warnings.push({ code, text, where, ...more });
  if (!pattern || typeof pattern !== 'object') return { errors: [{ code: 'not-a-pattern', text: 'This is not a pattern.', where: {} }], warnings, asks, assumptions };
  if (pattern.units !== 'cm') E('units', `The pattern does not say its lengths are in centimetres (units is ${pattern.units === undefined ? 'missing' : `"${pattern.units}"`}). Nothing guesses a unit: write "units": "cm" in the file once the numbers are in cm.`);
  const broken = M.validate(pattern).errors.filter((t) => !/^units/.test(t));
  if (broken.length) { for (const t of broken) E('invalid', t); return { errors, warnings, asks, assumptions }; }
  const pat = pattern, P = pat.pieces, name = (id) => M.pieceName(pat, id), seams = pat.seams || [], finishes = pat.finishes || [];
  const card = (id) => cardOf(project, P[id]);
  const guard = (what, fn) => { try { fn(); } catch (x) { if (!(x instanceof M.DraperError)) throw x; E('broken', `${what} could not be checked: ${x.message}`); } };
  /* where every edge is used */
  const inSeam = new Map(), inFinish = new Map(), key = (p, e) => `${p}/${e}`;
  const stepsOf = (runs) => runs.flatMap((r) => { try { return M.runSteps(pat, r).map((s) => ({ piece: r.piece, edge: s.edge })); } catch { return []; } });
  for (const s of seams) for (const k of stepsOf(runsOf(s))) inSeam.set(key(k.piece, k.edge.id), s);
  for (const f of finishes) for (const k of stepsOf(f.runs)) inFinish.set(key(k.piece, k.edge.id), f);
  const walks = new Map(seams.map((s) => [s.id, walkSeam(pat, s)]));
  const first = (s) => { const r = s.a[0]; return { seam: s.id, piece: r.piece, edge: r.edges[0] }; };
  const isCap = (s) => /_cap$/.test(s.id) || (Array.isArray(s.b) && s.b.some((r) => r.edges.some((e) => /^cap_/.test(e))));
  const isFacing = (s) => Array.isArray(s.b) && [[s.a, s.b], [s.b, s.a]].some(([x, y]) => y.every((r) => P[r.piece].from != null && x.some((q) => q.piece === P[r.piece].from)));
  const sideCurved = (runs) => stepsOf(runs).some((k) => curved(k.edge));
  const G0 = girths(pat), meas = pat.measurements || {}, bodyId = G0.pieces[0], bodyCard = bodyId ? card(bodyId) : null;

  /* (a) 1 and 5: every seam pair trues, and a difference is one the seam states */
  for (const s of seams) {
    const w = walks.get(s.id);
    if (w.mismatch === null) { E('seam-broken', `The seam ${sName(s)} cannot be checked: ${w.problems.join(' ')}`, { seam: s.id }); continue; }
    if (!w.lengthOk) {
      const d = w.lengthB - w.lengthA, stated = s.ease || s.gather;
      E(stated ? 'seam-length' : 'seam-unstated', stated
        ? `The seam ${sName(s)} does not match: one side is ${cm(w.lengthA)} and the other ${cm(w.lengthB)}, which is ${(Math.abs(w.mismatch) * 10).toFixed(1)} mm ${w.mismatch > 0 ? 'more' : 'less'} than its stated ${s.gather ? `gather of ${s.gather} to 1` : `ease of ${cm(s.ease)}`} allows. True the seam, or correct the amount.`
        : `The two sides of the seam ${sName(s)} are ${cm(w.lengthA)} and ${cm(w.lengthB)}, ${(Math.abs(d) * 10).toFixed(1)} mm apart, and the seam states no ease or gather. Make them the same length, or say that the difference is meant.`,
      first(s), { amount: w.mismatch, fix: stated ? 'True the seam.' : `True the seam, or state the difference: ease ${cm(d)}.`, steps: [{ op: 'true-seam', seam: s.id }] });
    }
    for (const n of w.notches) if (!n.ok) E('seam-notch', n.off === null ? `The seam ${sName(s)} pairs match point ${n.a} with ${n.b}, and one of them is not on its side of the seam. Put it back or take the pair out.` : `On the seam ${sName(s)}, match points ${n.a} and ${n.b} are ${(Math.abs(n.off) * 10).toFixed(1)} mm apart along the seam. Move one so that they meet.`, first(s), { amount: n.off });
  }

  /* (a) 1: the corner where the outline crosses the end of a seam.
     Not checked: a seam to its own mirror image; a gathered seam (the gathers hide the corner, and a band meets its piece square on purpose);
     a facing's seam (the facing turns back, so its corner mirrors the piece's); an end that meets a fold or a dart; an end where both
     outlines run straight on (each within corner_warn of 180: the seam stops at a slit or an opening).
     A corner more than corner_error out stops export, except an inward corner between two finished edges (a boat neck at the shoulder), which is said. */
  for (const s of seams) guard(`The corners of ${sName(s)}`, () => {
    if (s.b === 'mirror' || s.gather || isFacing(s) || walks.get(s.id).mismatch === null) return;
    const A = walkSide(pat, s.a).steps, B = walkSide(pat, s.b).steps, sums = cornerSums(pat, s);
    for (const end of ['start', 'end']) {
      const pick = (st) => { const k = end === 'start' ? st[0] : st[st.length - 1], atEnd = end === 'end', pc = P[k.piece], pt = atEnd === k.fwd ? k.edge.to : k.edge.from, i = M.edgeIndex(pc, k.edge.id), n = pc.edges.length, next = pc.edges[(atEnd === k.fwd ? i + 1 : i + n - 1) % n]; return { piece: k.piece, pt, next, angle: insideAngle(pc, pt) }; };
      const a = pick(A), b = pick(B), sum = sums[end], off = sum - 180;
      if ([a, b].some((k) => M.foldEdges(P[k.piece]).includes(k.next.id) || M.isMouth(P[k.piece], k.next.id))) continue;
      if (Math.abs(off) <= R.corner_warn || [a, b].every((k) => Math.abs(k.angle - 180) <= R.corner_warn)) continue;
      const shape = off < 0 ? 'a point that sticks out' : 'a dip inward', where = { seam: s.id, piece: a.piece, edge: a.next.id }, at = `${eName(a.pt)} end`;
      const text = `Where the seam ${sName(s)} ends (${at}), the edges of ${name(a.piece)} and ${name(b.piece)} meet at ${deg(a.angle)} and ${deg(b.angle)}. Sewn, the outline makes ${shape} of ${deg(Math.abs(off))} there instead of running on smoothly.`;
      const finished = [a, b].every((k) => !inSeam.has(key(k.piece, k.next.id))), /* true-seam smooths a corner up to BLEND[1] degrees out and leaves a sharper one alone, so only the first carries the step */
        more = Math.abs(off) <= BLEND[1] ? { amount: off, fix: 'True the seam at that end.', steps: [{ op: 'true-seam', seam: s.id, at: end }] } : { amount: off, fix: `Redraw the edges by hand: truing the seam leaves a corner more than ${BLEND[1]}° out alone.` };
      if (Math.abs(off) > R.corner_error && !(off > 0 && finished)) E('corner', `${text} Redraw the two edges so that each meets the seam nearer a right angle.`, where, more);
      else W('corner', `${text} ${off > 0 && finished && Math.abs(off) > R.corner_error ? 'A boat or V neckline meets a seam this way on purpose; if it is not meant, true the seam.' : 'Smooth it if it shows.'}`, where, more);
    }
  });

  /* (a) 2: match points */
  const numbered = (s, w) => w.notches.filter((n) => n.ok && /^\d+$/.test(n.a) && /^\d+$/.test(n.b));
  const seen = new Map();
  for (const s of seams) {
    const w = walks.get(s.id); if (w.mismatch === null) continue;
    const pairs = s.notches || [], num = numbered(s, w), L = w.lengthA, half = { op: 'match-point', seam: s.id, at: M.round(L / 2, 1) };
    for (const [x, y] of pairs) for (const id of new Set([x, y])) if (/^\d+$/.test(id)) { if (seen.has(id) && seen.get(id) !== s.id) W('match-number', `Match point ${id} is used on two seams, ${eName(seen.get(id))} and ${sName(s)}. A number marks one place in the garment: give one of them another number.`, first(s)); else seen.set(id, s.id); }
    if (s.gather && s.gather !== 1) {
      if (num.length < 2) E('match-gather', `The seam ${sName(s)} is gathered ${s.gather} to 1 and has ${num.length ? 'one numbered match point' : 'no numbered match points'}. A gathered stretch needs one where the gathers start and one where they end, on both pieces, or the fullness cannot be placed.`, first(s),
        { fix: 'Put a match point 1 cm from each end of the seam.', steps: s.b === 'mirror' ? undefined : [1, L - 1].slice(num.length ? 1 : 0).map((at) => ({ op: 'match-point', seam: s.id, at: M.round(at, 1), b: M.round(at <= 1 ? 1 : w.lengthB - 1, 1) })) });
      continue;
    }
    if (s.b === 'mirror') continue;   // a seam to the piece's own mirror image: both sides are the same paper, so they cannot be mismatched
    if (isCap(s) || (!isFacing(s) && sideCurved(s.a) && sideCurved(s.b))) {
      if (num.length < 2) E('match-curve', `${sName(s)} joins two curved edges and has ${num.length} numbered match point${num.length === 1 ? '' : 's'}. Curves need at least two, or one edge creeps along the other while it is sewn.`, first(s), { fix: 'Add match points a third and two thirds of the way along.', steps: [1 / 3, 2 / 3].slice(num.length).map((k) => ({ op: 'match-point', seam: s.id, at: M.round(L * k, 1) })) });
      continue;
    }
    const eased = Math.abs(s.ease || 0) >= R.match_ease;
    /* both sides on one piece (a sleeve's underarm seam): a notch id is used once in a piece, so a numbered pair cannot be stored there yet. Said, not stopped. */
    const onePiece = new Set(runsOf(s).map((r) => r.piece)).size === 1;
    if ((L > R.match_len || eased) && !pairs.length && onePiece) W('match-one-piece', `The seam ${sName(s)} is ${cm(L)} long and has no match point. Both its sides are on ${name(s.a[0].piece)}, and a match point's number can be used only once on a piece, so the pair cannot be stored yet. Mark the halfway point of both edges by hand before sewing.`, first(s));
    else if ((L > R.match_len || eased) && !pairs.length) E('match-missing', `The seam ${sName(s)} is ${cm(L)} long${eased ? ` with ${cm(s.ease)} of ease` : ''} and has no match point. Without one the two sides can shift against each other while they are sewn.`, first(s), { fix: 'Add a match point halfway along.', steps: [half] });
    else if (pairs.length && !num.length && w.notches.every((n) => n.ok)) W('match-unnumbered', `The seam ${sName(s)} is matched by notches ${pairs.map((p) => p.join(' / ')).join(', ')}, which have names, not numbers. Match points are numbered, the same number on both pieces.`, first(s), { fix: 'Add a numbered match point; the named notches can stay.', steps: [half] });
  }

  /* (a) 3: every piece carries what it needs */
  for (const [id, pc] of Object.entries(P)) guard(name(id), () => {
    const at = { piece: id }, folds = M.foldEdges(pc);
    if (!pc.name || !String(pc.name).trim()) E('no-name', `The piece "${id}" has no name to print on it. Give it one.`, at);
    if (!pc.grain) E('no-grain', `${name(id)} has no grainline, so it cannot be laid on the cloth the right way. Draw one.`, at);
    if (pc.cut == null) E('no-cut', `${name(id)} does not say how many to cut. Add the number.`, at);
    for (const f of folds) {
      const e = M.edgeOf(pc, f);
      if (curved(e)) E('fold-curved', `${name(id)} has its fold on ${eName(f)}, which is curved. Cloth folds along a straight line: straighten the edge or take it off the fold.`, { piece: id, edge: f });
      const s = inSeam.get(key(id, f)); if (s) E('fold-sewn', `${name(id)}: ${eName(f)} is on the fold and is also in the seam ${sName(s)}. An edge on the fold is not cut, so it cannot be sewn: take it off the fold or out of the seam.`, { piece: id, edge: f, seam: s.id });
    }
    const c = card(id), knit = stretchy(c);
    for (const e of pc.edges) {
      if (folds.includes(e.id) || M.isMouth(pc, e.id) || M.allowanceOf(pc, e) > 0) continue;
      const s = inSeam.get(key(id, e.id)), f = inFinish.get(key(id, e.id)); if (!s && !f) continue;
      if (!s && /\braw\b/i.test(`${f.method || ''} ${f.note || ''}`)) continue;   // an edge left raw has none, by the conventions
      const hem = f && !s && /hem/i.test(`${f.id} ${f.method || ''}`), w = hem ? (knit ? 2 : 2.5) : curved(e) ? 1 : 1.5;
      E('no-allowance', `${name(id)}: ${eName(e.id)} is ${s ? `sewn in the seam ${sName(s)}` : `finished (${f.method || eName(f.id)})`} and has no seam allowance. It is not on the fold and is not said to stay raw. The conventions give ${cm(w)} here.`, { piece: id, edge: e.id }, { fix: `Give it ${cm(w)}.`, steps: [{ op: 'allowance', piece: id, edge: e.id, width: w }] });
    }
    /* face or fold: a cuff, band or waistband says whether the piece is the face alone or a blank that is folded */
    if (pc.blank == null && !copyOf(pc)) {
      const named = /cuff|waistband|band|binding|placket/i.test(`${pc.name || ''} ${id}`); let lone = false;
      if (!named && isRect(pc) && pc.edges.length === 4) { const L = pc.edges.map((e) => M.edgeLength(pc, e)), long = L[0] >= L[1] ? [0, 2] : [1, 3], used = (i) => inSeam.has(key(id, pc.edges[i].id)), free = (i) => !used(i) && !inFinish.has(key(id, pc.edges[i].id)) && !folds.includes(pc.edges[i].id); lone = (used(long[0]) && free(long[1])) || (used(long[1]) && free(long[0])); }
      if (named || lone) E('blank-missing', `${name(id)} ${named ? 'is a cuff or band by its name' : 'is a rectangle sewn on along one long edge, like a cuff or band'}, and does not say whether it is the face alone (cut twice, seamed along the outer edge) or a folded blank (cut once, twice the depth, folded). The two are cut differently: say which.`, at, { fix: 'Set "blank" to "face" or "folded" on the piece.' });
    }
    if (!copyOf(pc)) {
      const loose = pc.edges.filter((e) => !folds.includes(e.id) && !M.isMouth(pc, e.id) && !inSeam.has(key(id, e.id)) && !inFinish.has(key(id, e.id)));
      if (loose.length && loose.length < pc.edges.length) W('loose-edge', `${name(id)}: ${list(loose.map((e) => eName(e.id)))} ${loose.length === 1 ? 'is' : 'are'} in no seam and no finish, so the instructions never say what happens to ${loose.length === 1 ? 'it' : 'them'}. Pair ${loose.length === 1 ? 'it' : 'them'} or add a finish.`, { piece: id, edge: loose[0].id });
      if ((pc.points.underarm || pc.edges.some((e) => /^cap_/.test(e.id))) && !(pc.lines || []).some((l) => l.kind === 'lengthen')) W('no-lengthen-line', `${name(id)} has no lengthen/shorten line. Every bodice and sleeve piece carries one, because length is the routine fit change.`, at);
    }
  });
  for (const s of seams) { if (s.b === 'mirror' || walks.get(s.id).mismatch === null) continue; const sa = (runs) => [...new Set(stepsOf(runs).map((k) => M.allowanceOf(P[k.piece], k.edge)))]; const a = sa(s.a), b = sa(s.b); if (a.length === 1 && b.length === 1 && a[0] !== b[0] && a[0] > 0 && b[0] > 0) W('allowance-differs', `The two sides of the seam ${sName(s)} have different seam allowances, ${cm(a[0])} and ${cm(b[0])}. Both sides of a seam get the same, or the cut edges do not line up.`, first(s)); }

  /* (a) 5: a set-in sleeve states its cap ease */
  for (const s of seams) {
    if (!isCap(s) || s.b === 'mirror') continue; const w = walks.get(s.id); if (w.mismatch === null) continue;
    const d = w.lengthB - w.lengthA, c = card(s.b[0].piece);
    if (s.ease == null && !s.gather) { E('cap-ease-missing', `${sName(s)}: the sleeve cap is ${cm(w.lengthB)} and the armhole ${cm(w.lengthA)}, and the seam does not state its cap ease. State it, even when it is 0, so that the difference is known to be meant.`, first(s), { amount: d, fix: `State the ease: ${cm(d)}.`, steps: [{ op: 'ease', seam: s.id, amount: M.round(d, 1) }] }); continue; }
    if (s.gather) continue; const e = s.ease;
    if (stretchy(c)) { if (e > R.cap_ease_knit) W('cap-ease-knit', `${sName(s)} has ${cm(e)} of cap ease, and the sleeve is cut in a knit. A knit sleeve is usually set in flat with little or no ease; more than ${cm(R.cap_ease_knit)} puckers.`, first(s), { amount: e }); } else if (e < R.cap_ease[0] || e > R.cap_ease[1]) E('cap-ease', `${sName(s)} has ${cm(e)} of cap ease. In a woven a cap eases in between ${R.cap_ease[0]} and ${R.cap_ease[1]} cm; ${e < 0 ? 'a cap shorter than its armhole pulls the sleeve tight across the arm' : 'more than that cannot be eased without gathers, so gather it on purpose or shorten the cap'}.`, first(s), { amount: e });
  }

  /* (a) 6: darts */
  for (const [id, pc] of Object.entries(P)) if (!copyOf(pc)) for (const d of pc.darts || []) guard(`The ${eName(d.id)} of ${name(id)}`, () => {
    const i = M.dartInfo(pc, d), at = { piece: id, edge: d.edge }, what = `The ${eName(d.id)} on ${name(id)}`, mid = G.lerp(i.from, i.to, 0.5), across0 = G.unit(G.sub(i.to, i.from)), w = width(pc, mid, across0);
    if (i.width > R.dart_width || i.width > R.dart_share * w) E('dart-wide', `${what} takes up ${cm(i.width)} where the piece is ${cm(w)} wide. One dart that wide (over ${cm(R.dart_width)}, or over a quarter of the piece) makes a sharp cone at its point. Split it into two darts or move part of it into a seam.`, at, { amount: i.width });
    if (Math.abs(i.legFrom - i.legTo) > R.dart_legs) E('dart-legs', `${what} has legs of ${cm(i.legFrom)} and ${cm(i.legTo)}. They are sewn to each other, so they have to be one length.`, at, { amount: i.legFrom - i.legTo, fix: 'True the dart.', steps: [{ op: 'true-dart', piece: id, dart: d.id }] });
    const inside = G.inPoly(M.outlinePoly(pc, 0.05), i.apex), edge = toOutline(pc, i.apex, d.edge);
    if (!inside) E('dart-outside', `${what} has its point outside the piece. Move the point inside.`, at);
    else if (edge < R.dart_edge) E('dart-edge', `${what} ends ${cm(edge)} from the edge of the piece. A dart point needs ${cm(R.dart_edge)} of cloth around it, or it runs into the seam.`, at, { amount: edge });
    const mark = ['bust_point', 'shoulder_blade'].find((k) => pc.points[k]); if (!mark || !inside) return;
    const m = pc.points[mark], far = G.dist(i.apex, m), label = eName(mark);
    if (far > R.dart_landmark) { E('dart-off', `${what} ends ${cm(far)} from the ${label}. A dart shapes the cloth over that point, so it has to end within ${cm(R.dart_landmark)} of it.`, at, { amount: far }); return; }
    const aim = Math.abs((G.angleBetween(G.sub(i.apex, mid), G.sub(m, mid)) * 180) / Math.PI);
    if (far > 0.05 && G.dist(mid, m) > G.dist(mid, i.apex) && aim > R.dart_aim) E('dart-aim', `${what} points ${deg(aim)} away from the ${label}. Turn it so that its centre line runs toward that point.`, at, { amount: aim });
    const c = card(id), ease = G0.bust && meas.bust ? G0.bust - meas.bust : null;
    if (mark === 'bust_point' && far < R.dart_short && !stretchy(c) && (ease === null || ease < R.fitted_ease)) W('dart-to-point', `${what} is sewn ${far < 0.05 ? 'right up to' : `to within ${cm(far)} of`} the bust point. On a close-fitting woven bodice that makes a sharp peak: stop the dart 2 to 3 cm short of the bust point.`, at, { amount: far, fix: 'Move the dart point 2.5 cm back toward the dart\'s mouth.' });
  });

  /* (a) 7: a garment that cannot be pulled on needs an opening */
  const open = openings(pat), give = across(bodyCard) / 100, hasNeck = G0.neck > 0;
  guard('The opening', () => {
    if (!G0.pieces.length) return;
    for (const o of open) {
      const s = [...seams, ...finishes].find((k) => k.id === o.seam);
      if (!o.stated) W('closure-in-note', `The opening on ${sName(s)} is only written in its note (${o.kind}). It is counted as an opening here. Record it on the seam as its closure, so that the layout and the instructions can use it.`, { seam: s.id, ...(s.a ? first(s) : {}) }, { fix: `closure seam=${s.id} kind=${o.kind}`, steps: has('closure') ? [{ op: 'closure', seam: s.id, kind: o.kind }] : undefined });
      if (o.kind === 'zipper') W('closure-zipper', `${sName(s)} closes with a zipper. The conventions avoid zippers: use hooks and eyes, snaps or lacing unless only a zipper would work, and then say why.`, { seam: s.id });
    }
    if (open.length) return;
    const fails = [], cloth = bodyCard ? `the cloth gives ${pct(across(bodyCard))} across` : project ? 'there is no fabric card, so no stretch is counted' : 'no fabric card is given, so no stretch is counted';
    const pass = (what, ring, body, over) => { if (ring > 0 && body > 0 && ring * (1 + give) < body) fails.push(`${what} is ${cm(ring)} round${give ? ` and stretches to ${cm(ring * (1 + give))}` : ''}, and has to pass ${over} (${cm(body)})`); };
    if (hasNeck) { if (meas.head) pass('The neck', G0.neck, meas.head, 'the head'); else if (!stretchy(bodyCard)) W('no-head', 'The pattern has no head measurement, so whether the neck passes the head cannot be checked. Add "head" to the measurements.'); }
    const rings = [['The waist', G0.waist], ['The bust', G0.bust], ['The hem', G0.hem]].filter((k) => k[1] > 0).sort((x, y) => x[1] - y[1]);
    if (rings.length) { const body = hasNeck ? meas.bust : meas.hip || meas.bust; pass(rings[0][0], rings[0][1], body, hasNeck ? 'the bust on its way over the head' : 'the hips'); }
    if (!fails.length) return;
    const cands = seams.filter((s) => /centre_back|center_back|centre_front|center_front|side/.test(s.id) && runsOf(s).some((r) => G0.pieces.includes(r.piece))).map((s) => ({ s, L: walks.get(s.id).lengthA })).filter((k) => k.L > 0);
    const where = cands.length ? `Seams that could open: ${list(cands.map((k) => `${sName(k.s)} (${cm(k.L)})`))}.` : 'No centre back, centre front or side seam is there to open: split a piece to make one.';
    const zip = stretchy(bodyCard) ? ' In a stretch cloth under tension hooks and snaps gape; lacing holds, and if that will not do, only a zipper would work, because it closes without gaps.' : ' A zipper is not needed.';
    E('no-opening', `The garment cannot be put on: ${fails.join('; ')}; ${cloth}. There is no opening. It cannot be a pull-on in this cloth and shape, so it needs hooks and eyes, snaps or lacing.${zip} ${where}`, cands.length ? first(cands[0].s) : {},
      { fix: cands.length ? `closure seam=${cands[0].s.id} kind=hooks` : 'Split a piece down the centre back, then give that seam a closure.', steps: cands.length && has('closure') ? [{ op: 'closure', seam: cands[0].s.id, kind: 'hooks' }] : undefined });
  });

  /* (b) the cloth against the design */
  const easeAt = G0.bust && meas.bust ? { what: 'bust', garment: G0.bust, body: meas.bust } : G0.waist && meas.waist ? { what: 'waist', garment: G0.waist, body: meas.waist } : G0.hem && meas.hip ? { what: 'hip', garment: G0.hem, body: meas.hip } : null;
  if (easeAt && bodyCard) {
    const { what, garment, body } = easeAt, ease = garment - body, s = across(bodyCard), at = { piece: bodyId };
    if (stretchy(bodyCard) && ease >= 0) {
      /* the fit may use up half the card's stretch, and no more than the conventions' −10 % */
      const target = Math.min(R.knit_ease, 1 - 1 / (1 + (s / 100) * R.use_of_stretch)), to = body * (1 - target), cut = garment - to, need = (body / to - 1) * 100;
      W('ease-for-knit', `${bodyCard.name} stretches ${pct(s)} across, and the pattern is drafted like a woven: ${cm(garment)} round the ${what}, ${cm(ease)} more than the body (${cm(body)}). In this cloth it will hang loose. For a close fit take the ${what} down by about ${cm(cut)}, to ${cm(to)} (−${pct(target * 100)}): that needs ${pct(need)} of stretch, and the card gives ${pct(s)}. The rule: use at most half the card's stretch, and no more than −10 %.`, at, { amount: M.round(cut, 1) });
    }
    if (ease < -0.05) {
      const need = (body / garment - 1) * 100, t = `The pattern is ${cm(garment)} round the ${what}, ${cm(-ease)} less than the body (${cm(body)}), so the cloth has to stretch ${pct(need)} before anyone moves. ${bodyCard.name} gives ${pct(s)} across.`;
      if (s < need) E('stretch-short', `${t} It cannot reach. Draft it larger, or use a cloth with more stretch.`, at, { amount: need - s });
      else if (s < 2 * need) W('stretch-tight', `${t} That is under twice what the fit needs (${pct(2 * need)}), so little is left for moving. Draft it larger or use a stretchier cloth.`, at, { amount: 2 * need - s });
    }
  }
  /* drape: gathers, flounces and bias pieces want a cloth that falls; cuffs, bands and facings want one that stands */
  const drapes = new Map();   // piece -> why
  for (const s of seams) if (s.gather >= R.gather && Array.isArray(s.b)) for (const r of s.b) drapes.set(r.piece, `is gathered ${M.round(s.gather, 2)} to 1 into ${sName(s)}`);
  for (const [id, pc] of Object.entries(P)) { if (isFlounce(pc)) drapes.set(id, 'is a flounce'); else if (copyOf(pc) && drapes.has(pc.from) && !drapes.has(id)) drapes.set(id, drapes.get(pc.from).replace(/^is/, 'is cut like a piece that is')); }
  const biasCut = (pc) => { if (!pc.grain) return false; const a = grainOff(pc); return a > R.bias && a < 90 - R.bias; };
  for (const [id, pc] of Object.entries(P)) { const c = card(id); if (!c) continue;
    if (biasCut(pc)) {
      if (!drapes.has(id)) drapes.set(id, 'is cut on the bias');
      const why = [c.bias && c.bias.stretch_pct > R.bias_stretch && `it stretches ${pct(c.bias.stretch_pct)} on the bias`, Math.min(c.recovery_pct.warp, c.recovery_pct.weft) < R.recovery && `it recovers only ${pct(Math.min(c.recovery_pct.warp, c.recovery_pct.weft))}`, (stretchy(c) || says(c, /knit|jersey|chiffon/i)) && `it is a ${stretchy(c) ? 'stretch cloth' : 'chiffon'}`].filter(Boolean);
      if (why.length) W('bias-unstable', `${name(id)} is cut on the bias (its grainline is ${deg(grainOff(pc))} off the length), and ${c.name} will not hold that shape: ${list(why)}. Stay-stitch its edges as soon as it is cut, and let it hang for a day before hemming.`, { piece: id });
    }
    if (drapes.has(id) && stiff(c)) W('too-stiff', `${name(id)} ${drapes.get(id)}, and ${c.name} is stiff for that (${numbers(c)}). Above ${pct(R.stiff_drape)} or ${cm(R.stiff_bend)} the fullness stands out from the body instead of falling. Use less fullness or a softer cloth.`, { piece: id });
  }
  { const limp = new Map(); for (const [id, pc] of Object.entries(P)) { const c = card(id); if (c && structured(pc, id) && drapeOf(c).dc < R.limp_drape) limp.set(c.name, [...(limp.get(c.name) || []), id]); }
    for (const [cn, ids] of limp) W('interface', `${list(ids.map(name))} ${ids.length === 1 ? 'is' : 'are'} cut in ${cn}, which is too limp to hold a cuff, band or facing flat (${numbers(card(ids[0]))}). Interface ${ids.length === 1 ? 'it' : 'them'}.`, { piece: ids[0] }); }
  /* grain against nap or a one-way print */
  if (project && project.stock) { const by = new Map(); for (const [id, pc] of Object.entries(P)) if (pc.grain) { const role = pc.fabric || 'main'; by.set(role, [...(by.get(role) || []), id]); }
    for (const [role, ids] of by) { const st = project.stock[role]; if (!st || !(st.nap || st.one_way)) continue; const dir = (id) => G.unit(G.sub(P[id].grain[1], P[id].grain[0])), ref = dir(ids[0]), turned = ids.filter((id) => G.dot(dir(id), ref) < -0.5); if (turned.length) W('nap', `The ${role} cloth has a nap or a one-way print, and ${list(turned.map(name))} ${turned.length === 1 ? 'has its' : 'have their'} grainline pointing the opposite way to ${name(ids[0])}. Cut that way the colour or the print will look different. Turn ${turned.length === 1 ? 'it' : 'them'} round.`, { piece: turned[0] }); } }
  /* a regular sewing machine only */
  { const all = [...seams, ...finishes], textOf = (s) => `${s.method || ''} ${s.note || ''}`, cardsOf = (s) => [...new Set(runsOf(s).map((r) => r.piece))].map(card).filter(Boolean);
    for (const s of all) if (/serg|over-?lock|cover-?\s?stitch/i.test(textOf(s))) W('machine', `${sName(s)} asks for a serger, overlocker or coverstitch machine. Only a regular sewing machine is used: a straight stitch with the edges zigzagged or enclosed for a woven, the stretch stitch or a narrow zigzag for a knit.`, { seam: s.id });
    const knit = seams.filter((s) => cardsOf(s).some(stretchy) && !/stretch stitch|zig-?zag|twin needle/i.test(textOf(s)));
    if (knit.length) W('knit-stitch', `${list(knit.map(sName))}: ${knit.length === 1 ? 'this seam is' : 'these seams are'} in a stretch cloth and ${knit.length === 1 ? 'does' : 'do'} not say which stitch. A straight stitch snaps when the cloth stretches. Use the machine's stretch stitch or a narrow zigzag.`, { seam: knit[0].id, ...first(knit[0]) });
    const fray = new Map(); for (const s of seams) for (const c of cardsOf(s)) if (!stretchy(c) && says(c, /fray|sheer|chiffon/i) && !/french|enclos|zig-?zag|bound|bind/i.test(textOf(s))) fray.set(c.name, [...(fray.get(c.name) || []), s]);
    for (const [cn, ss] of fray) W('fray', `${cn} frays or is sheer, and ${list([...new Set(ss)].map(sName))} ${ss.length === 1 ? 'does' : 'do'} not say how the edges are kept. Use enclosed (French) seams, or zigzag the edges. Not an overlocker.`, { seam: ss[0].id, ...first(ss[0]) }); }

  /* (b) and (c): what only Eva can decide. Asked once; an answer is kept in project.choices and shown as an assumption. */
  const ask = (code, question, options, where = {}) => asks.push({ code, question, text: question, options, where });
  const overlays = Object.entries(P).filter(([, pc]) => copyOf(pc) && P[pc.from] && (pc.fabric || 'main') !== (P[pc.from].fabric || 'main') && !STRUCT.test(pc.name || ''));
  if (overlays.length) {
    const at = { piece: overlays[0][0] }, names = list(overlays.map(([id]) => name(id)));
    ask('overlay-layers', `${names} ${overlays.length === 1 ? 'has' : 'have'} the outline of a base piece in another cloth. How are the two layers put together?`, [
      { id: 'as-one', label: 'Basted to the base, sewn as one layer', consequence: 'Every seam goes through both. The seam allowances show through a sheer overlay. Fastest, and the layers cannot shift.' },
      { id: 'separate', label: 'Sewn separately, joined at the edges', consequence: 'Each layer has its own seams, so the overlay hangs free and its seams can be French seams. Twice the sewing; the layers are joined at neck, armhole and waist.' }], at);
    if (overlays.some(([, pc]) => (pc.darts || []).length)) ask('overlay-darts', 'The base pieces have darts. How are the darts sewn where the overlay lies on top?', [
      { id: 'together', label: 'Through both layers together', consequence: 'One dart, folded and sewn with the two layers basted. The fold of the dart shows through an open overlay as a darker line.' },
      { id: 'each', label: 'Each layer on its own', consequence: 'The base dart is hidden, and the overlay\'s dart can be pressed the other way or eased. More work, and the two points have to meet.' }], at);
    ask('overlay-closure', 'Which layer carries the closure?', [
      { id: 'both', label: 'Both layers, as one edge', consequence: 'The opening edge is finished through both layers. Hooks or snaps are sewn through both, so they hold.' },
      { id: 'base', label: 'The base only', consequence: 'The overlay is finished separately and laps over the opening, hiding the closure. It needs its own narrow hem along the opening.' }], at);
  }
  if (easeAt && !stretchy(bodyCard) && easeAt.garment >= easeAt.body) { const e = easeAt.garment - easeAt.body;
    ask('woven-ease', `The pattern is ${cm(easeAt.garment)} round the ${easeAt.what}, ${cm(e)} more than the body (${cm(easeAt.body)}). In a woven, ease is a taste call. Is ${cm(e)} what this design wants?`, [
      { id: 'keep', label: `Keep ${cm(e)}`, consequence: e < 5 ? 'Close to the body: little room to move, and it needs an opening and a fitting.' : e < 12 ? 'Follows the body with room to breathe and reach.' : 'Loose: it hangs from the shoulders and the cloth has to drape.' },
      { id: 'closer', label: 'Closer', consequence: 'Less ease shows the body more and strains the seams sooner. Decide the number, then take it in at the side seams and darts.' },
      { id: 'looser', label: 'Looser', consequence: 'More ease hangs away from the body. Decide the number, then let it out at the side seams.' }], { piece: bodyId }); }
  { const f = Object.entries(P).find(([, pc]) => !copyOf(pc) && pc.points.cf_neck && pc.points.neck_point);
    if (f) { const [id, pc] = f, depth = pc.points.cf_neck[1] - pc.points.neck_point[1], wide = Math.abs(pc.points.neck_point[0] - pc.points.cf_neck[0]) * 2;
      ask('neckline-depth', `The front neckline is ${cm(depth)} deep below the shoulder and ${cm(wide)} wide. Is that the depth the design wants?`, [
        { id: 'keep', label: 'Keep it', consequence: 'The neckline stays where the block has it.' }, { id: 'lower', label: 'Lower', consequence: 'A lower neck shows more and may need a facing wide enough to stay flat.' }, { id: 'higher', label: 'Higher', consequence: `A higher neck is a smaller ring: now ${cm(G0.neck)} round${meas.head ? `, and the head is ${cm(meas.head)}` : ''}. Without stretch it needs an opening.` }], { piece: id, edge: 'neck' }); } }
  { const s = seams.find((k) => /^shoulder/.test(k.id) && k.b !== 'mirror'), w = s && walks.get(s.id);
    if (s && w.lengthA && meas.shoulder && Math.min(w.lengthA, w.lengthB) - meas.shoulder > 1.5) { const L = Math.min(w.lengthA, w.lengthB), c = bodyCard;
      ask('shoulder-width', `The shoulder seam is ${cm(L)}, ${cm(L - meas.shoulder)} longer than the shoulder (${cm(meas.shoulder)}), so it runs out over the arm.${c ? ` In ${c.name} (${numbers(c)}) it will ${stiff(c) ? 'stand out like a wing' : 'fall over the arm'}.` : ''} Is that meant?`, [
        { id: 'keep', label: 'Keep it over the arm', consequence: 'It works as a small cap sleeve. In a soft cloth it falls; in a stiff one it stands out.' }, { id: 'shorten', label: 'End it at the shoulder', consequence: `Shorten the seam by ${cm(L - meas.shoulder)}. The armhole then sits on the shoulder point and can take a set-in sleeve.` }], first(s)); } }
  { const s = seams.find((k) => isCap(k) && Array.isArray(k.b)), run = s && s.b[0], pc = run && P[run.piece];
    if (pc) { const f = pc.edges.find((e) => /^cap_front/.test(e.id)), b = pc.edges.find((e) => /^cap_back/.test(e.id));
      if (f && b) { const lf = M.edgeLength(pc, f), lb = M.edgeLength(pc, b); if (Math.abs(lf - lb) < 0.5) ask('cap-symmetry', `The sleeve cap is nearly the same front and back (${cm(lf)} and ${cm(lb)}). Is a symmetrical cap what is wanted?`, [
        { id: 'symmetric', label: 'Symmetrical', consequence: 'Simple to draft and to set in. On most arms it pulls a little across the back when reaching forward.' }, { id: 'shaped', label: 'More length at the back', consequence: 'The back of the cap is fuller and the front scooped, as the arm is. The crown moves forward; the match points move with it.' }], { piece: run.piece, edge: f.id }); } } }
  { const s = seams.find((k) => k.gather > 1 && Array.isArray(k.b) && stepsOf(k.a).some((x) => /^waist/.test(x.edge.id)) && k.b.every((r) => isRect(P[r.piece])));
    if (s) ask('peplum-shape', `${name(s.b[0].piece)} is a rectangle gathered ${M.round(s.gather, 2)} to 1 into the waist. Rectangle or shaped?`, [
      { id: 'rectangle', label: 'Gathered rectangle', consequence: 'All the fullness is gathered at the waist seam, which makes it bulky there, and it hangs straight down. Least cloth, hem on the straight grain.' },
      { id: 'shaped', label: 'Shaped flounce', consequence: 'A curved piece that lies flat at the waist and flares at the hem, with few or no gathers. More cloth, and the hem is partly on the bias.' }], first(s)); }

  /* answered asks leave the list and are shown as what is assumed */
  const choices = (project && Array.isArray(project.choices) ? project.choices : []), open2 = [];
  for (const a of asks) { const c = choices.find((k) => k.id === a.code); if (!c) { open2.push(a); continue; } const o = a.options.find((k) => k.id === c.choice); assumptions.push({ code: a.code, question: a.question, choice: c.choice, label: o ? o.label : c.choice, text: `${a.question} Chosen: ${o ? o.label : c.choice}.`, where: a.where }); }
  return { errors, warnings, asks: open2, assumptions };
}

export const blocking = (pattern, project = null) => review(pattern, project).errors;

/* The project's choices with this ask answered. `ask` is the ask itself (so the question and its options are kept), or its code.
   Returns a new list; nothing is changed in place. Answering again replaces the earlier answer. */
export function answer(project, ask, optionId, at = new Date().toISOString()) {
  const a = typeof ask === 'string' ? { code: ask, question: '', options: [] } : ask, old = (project && Array.isArray(project.choices) ? project.choices : []);
  if (a.options.length && !a.options.some((o) => o.id === optionId)) throw new M.DraperError(`"${optionId}" is not one of the answers to that question.`);
  return [...old.filter((c) => c.id !== a.code), { id: a.code, question: a.question, choice: optionId, options: a.options.map((o) => ({ id: o.id, label: o.label })), at }];
}
/* A choice taken back: the question is asked again. */
export const unanswer = (project, code) => (project && Array.isArray(project.choices) ? project.choices : []).filter((c) => c.id !== code);

/* What the print tab asks before it makes a PDF: blocked when there is a hard error, with the lines to show. */
export function exportBlock(pattern, project = null) {
  const e = blocking(pattern, project);
  return { blocked: e.length > 0, count: e.length, reasons: e.map((x) => ({ code: x.code, text: x.text, where: x.where })), lines: e.length ? [`Printing is held: ${e.length} thing${e.length === 1 ? '' : 's'} to put right first.`, ...e.map((x) => x.text)] : [] };
}
/* The two fixed words (Eva, Dec 26). A blocking error is never told from a warning by colour: an error carries "Blocks export",
   a warning carries "Check", and no item carries both or neither. `errorCount` is the toolbar's sentence. */
export const LABEL = { error: 'Blocks export', warning: 'Check' };
export const errorCount = (n) => `${n} error${n === 1 ? '' : 's'}`;
