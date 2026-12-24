/* draper/claude.js — the loop with a chat session. Pure.

   describe(…)  one compact text of the project as it stands: pieces, seams, the steps so far, fabric cards, open warnings and
                assumptions, and how to answer. It goes to the clipboard and nowhere else; the user pastes it into a chat.
   readEdit(…)  the steps in an answer (docs/draper-ops.md): the ```steps block if there is one, else every line that is a step.
   trial(…)     the steps tried on the pattern without changing it, and what would change: the before/after the user accepts or rejects. */
import * as G from './geom.js';
import * as M from './model.js';
import * as T from './steps.js';
import { walkAll } from './walk.js';

const n1 = (x) => String(M.round(x, 1)), n2 = (x) => String(M.round(x, 2)), xy = (q) => `${n2(q[0])},${n2(q[1])}`;
export const cardLine = (c) => `${c.name}: ${c.kind || 'cloth'}, ${c.weight_gsm} g/m2, stretch ${c.stretch.warp_pct} % along / ${c.stretch.weft_pct} % across at ${c.stretch.load_N_per_m} N/m, recovery ${typeof c.recovery_pct === 'object' ? `${c.recovery_pct.warp}/${c.recovery_pct.weft}` : c.recovery_pct} %, bending length ${typeof c.bending_length_cm === 'object' ? `${c.bending_length_cm.warp}/${c.bending_length_cm.weft}` : c.bending_length_cm} cm, drape coefficient ${c.drape.coefficient_pct} %${c.note ? `. ${c.note}` : ''}`;

function pieceText(pat, id) {
  const pc = pat.pieces[id], b = G.bounds(M.outlinePoly(pc, 0.1)), fold = M.foldEdges(pc), out = [];
  out.push(`  ${id} "${pc.name || id}": fabric ${pc.fabric || 'main'}, cut ${pc.cut || 1}${pc.mirror ? ' mirrored pair' : ''}${fold.length ? `, on the fold at ${fold.join('+')}` : ''}${pc.blank ? `, ${pc.blank} blank` : ''}, ${n1(b.w)} x ${n1(b.h)} cm, allowance ${pc.sa != null ? pc.sa : 1}${pc.from ? `, same outline as ${pc.from}` : ''}`);
  out.push(`    corners: ${pc.edges.map((e) => `${e.from} ${xy(pc.points[e.from])}`).join('; ')}`);
  out.push(`    edges: ${pc.edges.map((e) => `${e.id} ${n1(M.edgeLength(pc, e))}${e.curve ? ' curved' : ''}${M.isMouth(pc, e.id) ? ' (dart mouth)' : ''}${e.sa != null ? ` sa ${e.sa}` : ''}${(e.notches || []).length ? ` [${e.notches.map((k) => `${k.id}@${n1(k.at)}`).join(' ')}]` : ''}`).join('; ')}`);
  for (const d of pc.darts || []) { const f = M.dartInfo(pc, d); out.push(`    dart ${d.id}: mouth ${d.edge} ${n1(f.width)} wide, point ${d.apex} ${xy(f.apex)}, legs ${n1(f.legFrom)} / ${n1(f.legTo)}`); }
  if (pc.grain) out.push(`    grain: ${xy(pc.grain[0])} to ${xy(pc.grain[1])}`); else out.push('    grain: MISSING');
  for (const l of pc.lines || []) out.push(`    ${l.kind === 'lengthen' ? 'lengthen/shorten line' : 'fold line'} ${l.id}: ${xy(l.a)} to ${xy(l.b)}`);
  for (const m of pc.marks || []) out.push(`    mark ${m.id}${m.kind ? ` (${m.kind})` : ''}: ${xy(m.at)}`);
  return out;
}
const side = (pat, r) => (r === 'mirror' ? 'its own mirror image' : r.map((k) => `${k.piece}/${k.edges.join('+')} from ${k.start}`).join(', '));

/* { project, pattern, review?: { errors, warnings, asks } } -> text. `review` is what draper/rules.js says, if the caller has it. */
export function describe({ project: pr, pattern: pat, review = null }) {
  const out = [], steps = pr ? (pr.draft ? pr.draft.steps : pr.steps) : [], w = walkAll(pat);
  out.push(`DRAPER PROJECT "${pr ? pr.name : pat.name}". Lengths in cm, x right, y down. Outlines are stitching lines; allowances are added outside them.`);
  if (pr && pr.notes) out.push('', 'NOTES', pr.notes.trim());
  if (pr && pr.references.length) out.push('', 'REFERENCES (words only; pictures stay on the device)', ...pr.references.map((r) => `- ${r.name}: ${r.text || (r.image ? '(a picture, no words)' : '')}`));
  if (pr && pr.cards.length) out.push('', 'FABRIC CARDS', ...pr.cards.map((c) => `- ${c.role}: ${cardLine(c.card)}`));
  if (pr && pr.stock) out.push('', 'CLOTH ON HAND', ...Object.entries(pr.stock).map(([role, s]) => `- ${role}: ${s.width_cm} cm wide, ${s.length_cm} cm long${s.nap ? ', one way up (nap or print)' : ''}`));
  if (pr) out.push('', `BLOCK ${pr.block.name}, version ${pr.block.version}${pr.draft ? ' (the block itself is being corrected)' : ''}`);
  const m = Object.entries(pat.measurements || {}); if (m.length) out.push(`measurements: ${m.map(([k, v]) => `${k} ${v}`).join(', ')}`);
  if (pat.notes) out.push(pat.notes);
  out.push('', 'PIECES', ...Object.keys(pat.pieces).flatMap((id) => pieceText(pat, id)));
  out.push('', 'SEAMS (a, b: lengths; b may be longer by its ease or gather)');
  for (const x of w) { const s = M.seamOf(pat, x.id); out.push(`  ${x.id}: a ${side(pat, s.a)} ${x.lengthA == null ? '?' : n1(x.lengthA)}; b ${side(pat, s.b)} ${x.lengthB == null ? '?' : n1(x.lengthB)}${s.gather ? `; gather ${s.gather}` : s.ease ? `; ease ${s.ease}` : ''}${(s.notches || []).length ? `; match points ${s.notches.map((k) => k[0]).join(' ')}` : ''}${s.closure ? `; opening: ${s.closure}` : ''}; ${x.ok ? 'walks' : `DOES NOT WALK: ${x.problems.join(' ')}`}`); }
  if (!w.length) out.push('  none paired yet');
  if ((pat.finishes || []).length) out.push('', 'FINISHES', ...pat.finishes.map((f) => `  ${f.id}: ${f.method}; ${side(pat, f.runs)}`));
  out.push('', `STEPS SO FAR (${steps.length})`, ...(steps.length ? steps.map((s, i) => `  ${i + 1}. ${T.format(s)}`) : ['  none: this is the block']));
  if (review) {
    const say = (l, t) => (l.length ? ['', t, ...l.map((k) => `  - ${k.text || k.question}${k.fix ? ` Fix: ${k.fix}` : ''}`)] : []);
    out.push(...say(review.errors || [], 'ERRORS (these block printing)'), ...say(review.warnings || [], 'WARNINGS'), ...say(review.asks || [], 'OPEN QUESTIONS (taste calls and design reads: ask, do not decide)'));
  }
  if (pr && (pr.choices || []).length) out.push('', 'DECIDED SO FAR', ...pr.choices.map((c) => `  - ${c.question || c.id}: ${c.choice}`));
  out.push('', 'HOW TO ANSWER', 'Give changes as steps, one to a line, inside a fenced block that starts with ```steps. They are done in order on the pattern above.',
    'Write name=value pairs. A place on an edge is edge@cm (from the edge\'s first corner), a corner is point:name, a point is x,y. Names with spaces go in "quotes". # starts a comment.',
    'Every seam must still walk within 3 mm afterwards. State every gather ratio and ease. Do not decide a taste call or an unclear design read: ask instead, outside the block.',
    'Operations and the values each takes (those in [ ] may be left out):', ...Object.entries(T.OPS).filter(([k]) => k !== 'replace').map(([k, o]) => `  ${k} ${Object.entries(o.args).map(([a, v]) => (v.may ? `[${a}]` : a)).join(' ')}`));
  return `${out.join('\n')}\n`;
}

/* The steps in an answer. Throws a DraperError naming the line that cannot be read. */
export function readEdit(text) {
  const blocks = [...String(text).matchAll(/```steps[^\n]*\n([\s\S]*?)```/g)].map((m) => m[1]);
  if (blocks.length) return T.parse(blocks.join('\n'));
  const any = [...String(text).matchAll(/```[^\n]*\n([\s\S]*?)```/g)].map((m) => m[1]).filter((b) => b.split('\n').some((l) => Object.hasOwn(T.OPS, l.trim().split(/\s+/)[0])));
  if (any.length) return T.parse(any.join('\n'));
  /* no block: keep the lines that begin with an operation, so the sentences round them do not stop the reading */
  const lines = String(text).split(/\r?\n/).filter((l) => Object.hasOwn(T.OPS, l.replace(/^\s*(?:\d+[.)]\s+|[-*]\s+)?/, '').trim().split(/\s+/)[0]));
  return T.parse(lines.join('\n'));
}

const sizeOf = (pc) => { const b = G.bounds(M.outlinePoly(pc, 0.1)); return `${n1(b.w)} x ${n1(b.h)} cm`; };
/* What changed between two patterns, in words. { lines, pieces: { added, removed, changed }, seams: { fixed, broken } } */
export function diff(before, after) {
  const lines = [], A = before.pieces, B = after.pieces, added = Object.keys(B).filter((k) => !A[k]), removed = Object.keys(A).filter((k) => !B[k]), changed = [];
  for (const k of added) lines.push(`+ New piece ${B[k].name || k}: ${sizeOf(B[k])}, cut ${B[k].cut || 1}, ${B[k].fabric || 'main'}.`);
  for (const k of removed) lines.push(`- Piece ${A[k].name || k} is gone.`);
  for (const k of Object.keys(B)) {
    if (!A[k] || JSON.stringify(A[k]) === JSON.stringify(B[k])) continue; changed.push(k); const a = A[k], b = B[k], what = [];
    const da = M.pieceArea(b) - M.pieceArea(a); if (Math.abs(da) > 0.05) what.push(`area ${da > 0 ? '+' : '−'}${n1(Math.abs(da))} cm²`);
    if (sizeOf(a) !== sizeOf(b)) what.push(`${sizeOf(a)} → ${sizeOf(b)}`);
    for (const e of b.edges) { const o = a.edges.find((x) => x.id === e.id); if (!o) { what.push(`new edge ${e.id} ${n1(M.edgeLength(b, e))}`); continue; } const d = M.edgeLength(b, e) - M.edgeLength(a, o); if (Math.abs(d) > 0.05) what.push(`${e.id} ${d > 0 ? '+' : '−'}${n1(Math.abs(d))}`); else if (M.allowanceOf(a, o) !== M.allowanceOf(b, e)) what.push(`${e.id} allowance ${M.allowanceOf(a, o)} → ${M.allowanceOf(b, e)}`); }
    for (const o of a.edges) if (!b.edges.some((x) => x.id === o.id)) what.push(`edge ${o.id} gone`);
    const dd = (b.darts || []).length - (a.darts || []).length; if (dd) what.push(`${Math.abs(dd)} dart${Math.abs(dd) > 1 ? 's' : ''} ${dd > 0 ? 'more' : 'fewer'}`);
    const nn = (p) => p.edges.reduce((s, e) => s + (e.notches || []).length, 0); if (nn(a) !== nn(b)) what.push(`match points ${nn(a)} → ${nn(b)}`);
    if ((a.lines || []).length !== (b.lines || []).length || (a.marks || []).length !== (b.marks || []).length) what.push('marks changed');
    if (a.name !== b.name) what.push(`renamed "${b.name}"`); if (a.fabric !== b.fabric) what.push(`fabric ${b.fabric}`); if ((a.cut || 1) !== (b.cut || 1)) what.push(`cut ${b.cut}`);
    lines.push(`~ ${b.name || k}: ${what.length ? what.join(', ') : 'moved or reshaped, same lengths'}.`);
  }
  const wa = new Map(walkAll(before).map((w) => [w.id, w])), wb = walkAll(after), fixed = [], broken = [];
  for (const w of wb) { const o = wa.get(w.id); if (!o) lines.push(`+ New seam ${M.label(w.id)}: ${n1(w.lengthA || 0)} to ${n1(w.lengthB || 0)} cm${w.gather !== 1 ? `, gathered ${w.gather}` : w.ease ? `, ease ${n1(w.ease)}` : ''}; ${w.ok ? 'walks' : `! ${w.problems.join(' ')}`}`); else if (o.ok && !w.ok) { broken.push(w.id); lines.push(`! Seam ${M.label(w.id)} no longer walks: ${w.problems.join(' ')}`); } else if (!o.ok && w.ok) { fixed.push(w.id); lines.push(`  Seam ${M.label(w.id)} walks now.`); } if (!o && !w.ok) broken.push(w.id); }
  for (const id of wa.keys()) if (!wb.some((w) => w.id === id)) lines.push(`- Seam ${M.label(id)} is gone.`);
  const fa = (before.finishes || []).map((f) => f.id), fb = (after.finishes || []).map((f) => f.id); for (const f of fb) if (!fa.includes(f)) lines.push(`+ New finish ${M.label(f)}.`); for (const f of fa) if (!fb.includes(f)) lines.push(`- Finish ${M.label(f)} is gone.`);
  if (before.name !== after.name) lines.push(`~ The pattern is now called "${after.name}".`);
  if (!lines.length) lines.push('Nothing would change.');
  return { lines, pieces: { added, removed, changed }, seams: { fixed, broken } };
}

/* Try steps on a pattern. Nothing is changed. { ok, steps, pattern, done, failed: { n, text, error } | null, diff, walkOk } */
export function trial(pattern, steps) {
  const r = T.replay(pattern, steps), bad = r.log.findIndex((l) => !l.ok), done = bad < 0 ? steps.length : bad;
  /* as on the page: the steps before the one that fails are done, the rest are not */
  const upTo = bad < 0 ? r.pattern : T.replay(pattern, steps.slice(0, bad)).pattern, w = walkAll(upTo);
  return { ok: bad < 0, steps, pattern: upTo, done, failed: bad < 0 ? null : { n: bad + 1, text: T.format(steps[bad]), error: r.log[bad].error }, diff: diff(pattern, upTo), walkOk: w.every((x) => x.ok), notes: r.log.slice(0, done).flatMap((l) => l.notes) };
}
