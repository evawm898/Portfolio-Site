/* draper/order.js — a sewing order read off the seam graph. Pure.

   Each dart, seam and finish is one step. What must come first:
     a dart      before any seam or finish whose line passes over its mouth, or ends beside it
     a seam T    before a seam S when T ends part-way along S (S crosses T): shoulders before a neckline, a yoke seam
                 before the side seam that runs over it
     a seam T    before a seam S when both ends of S meet at T: S is then a closed ring (a sleeve set in the round, a
                 waist seam round the body)
     every seam  that ends on a finished edge, before that finish
     `after`     whatever the pattern itself says
   Between steps that do not depend on each other: darts, then the seam most others wait for, then the pattern's order. */
import * as M from './model.js';
import { walkSide, walkSeam } from './walk.js';

const key = (piece, point) => `${piece}\u0000${point}`;
const cm = (x) => `${x.toFixed(1)} cm`;

/* The corners a list of runs passes: its two ends, and everything strictly between them. */
function corners(pat, runs) {
  const { steps } = walkSide(pat, runs), inside = new Set(), pts = [];
  for (const s of steps) pts.push(key(s.piece, s.fwd ? s.edge.from : s.edge.to), key(s.piece, s.fwd ? s.edge.to : s.edge.from));
  const ends = [pts[0], pts[pts.length - 1]];
  for (const q of pts.slice(1, -1)) inside.add(q);
  return { ends, inside, steps };
}

export function buildGraph(pat) {
  const steps = new Map();
  const need = (id, first, why) => { const s = steps.get(id); if (s && steps.has(first) && id !== first && !s.needs.has(first)) s.needs.set(first, why); };
  for (const [pid, pc] of Object.entries(pat.pieces)) for (const d of pc.darts || []) steps.set(`dart:${pid}:${d.id}`, { id: `dart:${pid}:${d.id}`, kind: 'dart', piece: pid, dart: d, needs: new Map() });
  const lines = new Map();
  for (const s of pat.seams || []) { steps.set(s.id, { id: s.id, kind: 'seam', seam: s, needs: new Map() }); lines.set(s.id, (s.b === 'mirror' ? [s.a] : [s.a, s.b]).map((r) => corners(pat, r))); }
  for (const f of pat.finishes || []) { steps.set(f.id, { id: f.id, kind: 'finish', finish: f, needs: new Map() }); lines.set(f.id, [corners(pat, f.runs)]); }

  for (const [id, sides] of lines) {
    const touch = new Set(sides.flatMap((s) => [...s.ends, ...s.inside]));
    for (const st of steps.values()) if (st.kind === 'dart') {
      const pc = pat.pieces[st.piece], m = M.edgeOf(pc, st.dart.edge);
      if (touch.has(key(st.piece, m.from)) || touch.has(key(st.piece, m.to))) need(id, st.id, 'its mouth is on this line');
    }
    const me = steps.get(id);
    for (const [other, os] of lines) {
      if (other === id || steps.get(other).kind !== 'seam') continue;
      const oEnds = new Set(os.flatMap((s) => s.ends)), oIn = new Set(os.flatMap((s) => [...s.inside]));
      const crosses = sides.some((s) => [...s.inside].some((q) => oEnds.has(q)));
      if (crosses) { need(id, other, 'it ends part-way along this line'); continue; }
      if (me.kind === 'finish') { if (sides.some((s) => s.ends.some((q) => oEnds.has(q) || oIn.has(q)))) need(id, other, 'it ends on this edge'); continue; }
      // a ring: on some side of S, both ends are ends of T
      const ring = sides.some((s) => s.ends[0] !== s.ends[1] && s.ends.every((q) => oEnds.has(q)) && os.length === 2 && ringSides(s.ends, os));
      if (ring) need(id, other, 'it closes this line into a ring');
    }
  }
  for (const s of [...(pat.seams || []), ...(pat.finishes || [])]) for (const a of s.after || []) need(s.id, a, 'the pattern says so');
  return steps;
}
/* T closes S into a ring when S's two ends are brought together by it: they are the same end of T's two sides. */
function ringSides(ends, os) { return [0, 1].some((e) => { const p = os[0].ends[e], q = os[1].ends[e]; return (ends[0] === p && ends[1] === q) || (ends[0] === q && ends[1] === p); }); }

export function sewingOrder(pat) {
  const g = buildGraph(pat), left = new Map(g), order = [], loops = [], ids = [...g.keys()], waiting = new Map();
  const users = (id, seen = new Set()) => { for (const s of g.values()) if (s.needs.has(id) && !seen.has(s.id)) { seen.add(s.id); users(s.id, seen); } return seen; };
  for (const id of ids) waiting.set(id, users(id).size);
  const rank = (s) => (s.kind === 'dart' ? 0 : s.kind === 'seam' ? 1 : 2);
  while (left.size) {
    let ready = [...left.values()].filter((s) => [...s.needs.keys()].every((n) => !left.has(n)));
    if (!ready.length) {                                             // a loop: drop the weakest rule and say so
      const seams = [...left.values()].filter((s) => s.kind !== 'dart'), s = seams.sort((x, y) => waiting.get(y.id) - waiting.get(x.id))[0] || [...left.values()][0];
      const n = [...s.needs.keys()].find((k) => left.has(k)); loops.push([s.id, n]); s.needs.delete(n); continue;
    }
    ready.sort((x, y) => rank(x) - rank(y) || waiting.get(y.id) - waiting.get(x.id) || ids.indexOf(x.id) - ids.indexOf(y.id));
    order.push(ready[0]); left.delete(ready[0].id);
  }
  return { steps: order, loops };
}

/* ------------------------------------------------------------ the words */
const doubled = (pc) => pc && (pc.mirror || M.foldEdges(pc).length > 0 || (pc.cut || 1) > 1);
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const saText = (pat, runs) => { const w = [...new Set(runs.flatMap((r) => r.edges.map((e) => M.allowanceOf(pat.pieces[r.piece], M.edgeOf(pat.pieces[r.piece], e)))))]; return w.length === 1 ? cm(w[0]) : null; };

export function stepText(pat, step) {
  if (step.kind === 'dart') {
    const pc = pat.pieces[step.piece], f = M.dartInfo(pc, step.dart), other = doubled(pc) ? ' Repeat on the other side.' : '';
    return `${M.pieceName(pat, step.piece)}: sew the ${M.label(step.dart.id)}. Bring the two legs together, ${cm(f.width)} apart at the edge, and stitch ${cm((f.legFrom + f.legTo) / 2)} to the point. Press.${other}`;
  }
  if (step.kind === 'finish') {
    const f = step.finish, L = walkSide(pat, f.runs).length;
    return `${cap(M.seamName(f))}: finish the edge${f.method ? ` (${f.method})` : ''} on ${list([...new Set(f.runs.map((r) => M.pieceName(pat, r.piece)))])}. The edge is ${cm(L)}${f.runs.some((r) => doubled(pat.pieces[r.piece])) ? ' on each half' : ''}.${f.note ? ` ${f.note}` : ''}`;
  }
  const s = step.seam, w = walkSeam(pat, s), names = (runs) => list([...new Set(runs.map((r) => M.pieceName(pat, r.piece)))]), A = names(s.a);
  const out = [];
  if (s.b === 'mirror') {
    out.push(`${cap(M.seamName(s))}: join the two ${A} pieces, right sides together, ${cm(w.lengthA)}.`);
    const sa = saText(pat, s.a); if (sa) out.push(`Seam allowance ${sa}.`);
  } else {
    const B = names(s.b), same = A === B;
    out.push(same ? `${cap(M.seamName(s))}: join the two edges of ${A}, right sides together, ${cm(w.lengthA)}.` : `${cap(M.seamName(s))}: join ${A} to ${B}, right sides together, ${cm(w.lengthA)}.`);
    const sa = saText(pat, [...s.a, ...s.b]), sA = saText(pat, s.a), sB = saText(pat, s.b);
    if (sa) out.push(`Seam allowance ${sa}.`); else if (sA && sB) out.push(`Seam allowance ${sA} on ${A}, ${sB} on ${B}.`);
    if (w.notches.length) out.push(`Match ${w.notches.length === 1 ? 'the notch' : `the ${w.notches.length} notches`}.`);
    if (w.gather !== 1) out.push(`Gather ${B} from ${cm(w.lengthB)} to ${cm(w.lengthA)}, ${M.round(w.gather, 2)} to 1.`); else if (Math.abs(w.ease) >= 0.05) out.push(`Ease in ${cm(Math.abs(w.ease))} on ${w.ease > 0 ? B : A}.`);
    if (!w.ok) out.push(`! This seam does not match: ${w.problems.join(' ')}`);
  }
  if (s.note) out.push(s.note);
  if (s.b !== 'mirror' && [...s.a, ...s.b].every((r) => doubled(pat.pieces[r.piece]))) out.push('Repeat on the other side.');
  return out.join(' ');
}

/* The numbered steps as plain text. */
export function orderText(pat) {
  const { steps, loops } = sewingOrder(pat), out = [`${pat.name || 'Pattern'}: sewing order`, ''];
  if (!steps.length) return `${out[0]}\n\nNo darts, seams or finishes in this pattern yet.\n`;
  const pieces = Object.entries(pat.pieces).map(([id, pc]) => `${M.pieceName(pat, id)}: cut ${pc.cut || 1}${M.foldEdges(pc).length ? ' on the fold' : pc.mirror ? ', as a mirrored pair' : ''}${pc.fabric ? `, ${pc.fabric} fabric` : ''}`);
  out.push('Pieces', ...pieces.map((t) => `- ${t}`), '', 'Steps');
  steps.forEach((s, i) => out.push(`${i + 1}. ${stepText(pat, s)}`));
  const used = new Set(); M.eachRunList(M.clone(pat), (runs) => { for (const r of runs) for (const e of r.edges) used.add(key(r.piece, e)); });
  const bare = Object.entries(pat.pieces).flatMap(([id, pc]) => pc.edges.filter((e) => !used.has(key(id, e.id)) && !M.isMouth(pc, e.id) && !M.foldEdges(pc).includes(e.id)).map((e) => `${M.pieceName(pat, id)} ${M.label(e.id)}`));
  if (bare.length) out.push('', `Edges with no seam or finish: ${bare.join(', ')}.`);
  for (const [a, b] of loops) out.push('', `! ${M.label(a.split(':').pop())} and ${M.label(b.split(':').pop())} each wait for the other. The order between them is a guess.`);
  return out.join('\n') + '\n';
}
