/* draper-next.js — a PROTOTYPE of another layout for /draper (docs/draper-usability-audit.md). It is a different shell over the
   same parts: the pattern (draper/model.js), the operations and their steps (ops.js, steps.js), the seam walk (walk.js), the
   review (rules.js), the canvas and its gestures (view.js), the drape panel (page-drape.js) and the tiled PDF (print.js).

   What is different is where things are:
     a HOME screen       the projects on this device, the two demos (opened as the drafted design) and the bodice block
     a RAIL of six steps Fabric, Block, Design, Check, Drape, Cut: always on screen, each saying if it needs attention
     a STATUS STRIP      one line, in words, of what needs doing next; a tap does it
     one CONTEXT PANEL   it shows what is selected on the drawing and what can be done with it
     SEAM WALKING        tap an edge: its partner lights up, and both carry their length and what they are out by
     HINTS               "?" labels what is on screen; each gesture is explained the first time it matters; a gesture sheet

   NOTHING DONE HERE IS SAVED. A project of the user's is read from this browser's store and opened as a copy; the store is
   never written. Nothing is sent anywhere: the page's own policy forbids a connection, and the gate reads this file for one. */
import * as M from './draper/model.js';
import * as G from './draper/geom.js';
import * as O from './draper/ops.js';
import * as T from './draper/steps.js';
import * as P from './draper/project.js';
import { walkAll, TOLERANCE } from './draper/walk.js';
import { review } from './draper/rules.js';
import { View } from './draper/view.js';
import { tiledPdf, layout } from './draper/print.js';
import { Store } from './draper/store.js';
import { readCard } from './draper/sim/card.js';
import DEMOS from './draper/examples/demos.js';
import DEMO_STEPS from './draper/examples/demo-steps.js';
import BODICE from './draper/examples/bodice.js';
import drapePanel from './draper/page-drape.js';

const $ = (id) => document.getElementById(id);
/* Every word on the page is set as text, never as markup: names come out of files. */
function h(tag, attrs = {}, ...kids) { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'value' || k === 'checked' || k === 'disabled') e[k] = v; else e.setAttribute(k, v === true ? '' : v); } for (const c of kids.flat(Infinity)) if (c != null && c !== false) e.append(c); return e; }
const button = (t, on, o = {}) => h('button', { type: 'button', class: `dp-btn${o.go ? ' dp-btn--go' : ''}`, id: o.id, disabled: o.off, onclick: on }, t);
const pick = (label, list, now, on, id) => h('label', { class: 'dp-field' }, h('span', {}, label), h('select', { id, onchange: (e) => on(e.target.value) }, list.map(([v, t]) => h('option', { value: v, selected: v === now }, t))));
const cm = (x) => `${x.toFixed(1)} cm`, mm = (x) => `${(Math.abs(x) * 10).toFixed(1)} mm`, many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const slug = (s) => String(s || 'pattern').trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'pattern';
const seen = { key: 'draper.next.hints', get() { try { return JSON.parse(localStorage.getItem(this.key)) || []; } catch { return []; } }, set(v) { try { localStorage.setItem(this.key, JSON.stringify(v)); } catch { /* a private window keeps nothing */ } } };

export const STEPS = [['fabric', 'Fabric'], ['block', 'Block'], ['design', 'Design'], ['check', 'Check'], ['drape', 'Drape'], ['cut', 'Cut']];
const S = { pr: null, pat: null, log: [], step: 'design', sel: {}, seam: null, mode: null, to: null, help: false, draped: null, drag: null, w: [], rev: null, hint: null };
let view = null, store = null;

/* ------------------------------------------------------------ home */
function describe(pr) { const n = Object.keys(P.table(pr).pattern.pieces).length; return `${many(n, 'piece')}, ${many(pr.steps.length, 'step')} on the block "${pr.block.name}"`; }
function demoProject(i) { const pr = P.read(JSON.stringify(DEMOS[i])).project; pr.steps = T.parse(DEMO_STEPS['ab'[i]]); return pr; }
async function home() {
  $('app').hidden = true; $('home').hidden = false; const out = [], card = (id, title, line, on) => h('li', {}, h('button', { type: 'button', class: 'dn-card', id, onclick: on }, h('strong', {}, title), h('span', {}, line)));
  let mine = []; try { store ??= await Store.open(); mine = await store.all(); } catch { mine = []; }
  out.push(h('h2', {}, 'Your projects'));
  if (mine.length) out.push(h('ul', { class: 'dn-cards', id: 'homeMine' }, mine.map((pr, i) => { let line; try { line = describe(pr); } catch { line = 'could not be read'; } return card(`home-p-${i}`, pr.name || 'Untitled', line, () => open(structuredClone(pr))); })));
  else out.push(h('p', { class: 'dn-tip', id: 'homeNone' }, 'No project is kept in this browser yet. Open a demo or the bodice block below.'));
  out.push(h('h2', {}, 'Demos'), h('ul', { class: 'dn-cards' },
    card('home-demo-a', 'Demo A: lace-overlay peplum blouse', 'A woven blouse with set-in sleeves, cuffs, a peplum and a lace overlay: 12 pieces. Invented, on PLACEHOLDER measurements.', () => open(demoProject(0))),
    card('home-demo-b', 'Demo B: boat-neck top', 'A knit top with flutter sleeves: 3 pieces. Invented, on PLACEHOLDER measurements.', () => open(demoProject(1)))));
  out.push(h('h2', {}, 'Start from a block'), h('ul', { class: 'dn-cards' }, card('home-bodice', 'Basic bodice', 'Front and back with waist darts: 2 pieces, nothing changed yet.', () => open(P.newProject(P.newBlock(M.parse(JSON.stringify(BODICE))))))));
  out.push(h('p', { class: 'dn-tip' }, 'This is a prototype. The working tool, where projects are kept, is at /draper.'));
  $('homeBody').replaceChildren(...out);
}
function open(pr) {
  const t = P.table(pr); Object.assign(S, { pr, pat: t.pattern, log: [], step: 'design', sel: {}, seam: null, mode: null, to: null, draped: null });
  $('home').hidden = true; $('app').hidden = false; $('title').textContent = pr.name || 'Untitled'; view.resize(); refresh(); view.fit(); hint('move');
}

/* ------------------------------------------------------------ the pattern */
function refresh() {
  S.w = walkAll(S.pat); try { S.rev = review(S.pat, S.pr); } catch (e) { if (!(e instanceof M.DraperError)) throw e; S.rev = { errors: [{ code: 'review', text: e.message, where: {} }], warnings: [], asks: [] }; }
  const pc = S.pat.pieces[S.sel.piece]; if (!pc) S.sel = {}; else { if (S.sel.edge && !pc.edges.some((e) => e.id === S.sel.edge)) delete S.sel.edge; if (S.sel.point && !pc.points[S.sel.point]) delete S.sel.point; }
  if (S.seam && !S.pat.seams.some((s) => s.id === S.seam)) S.seam = null;
  if ((S.hint === 'walk' && !S.seam) || (S.hint === 'place' && !S.mode) || (S.hint === 'remove' && !S.sel.point) || (S.hint === 'add' && !S.sel.edge)) S.hint = null;   // a hint goes when what it is about does
  view.set({ pat: S.pat, bad: new Set(S.w.filter((x) => !x.ok).map((x) => x.id)), sel: S.sel, focusSeam: S.seam, notes: seamNotes(), ghost: ghost(), marks: S.mode === 'move-dart' && S.to ? [{ piece: S.sel.piece, xy: O.placePoint(S.pat.pieces[S.sel.piece], S.to), label: 'new place' }] : [] });
  $('undo').disabled = !S.log.length; rail(); strip(); panel(); labels();
}
function act(step, say) { const done = T.run(S.pat, step); undoBar(null); S.log.push({ pat: S.pat, steps: S.pr.steps.length }); S.pr.steps.push(step); S.pat = done.pattern; S.mode = null; S.to = null; refresh(); if (say) undoBar([say, ...done.report.broken.map((b) => `! ${M.label(b.seam)}: ${b.what}`), ...done.report.notes]); return done.report; }
function attempt(fn) { try { return fn(); } catch (e) { if (!(e instanceof M.DraperError)) throw e; undoBar([`! ${e.message}`], false); return null; } }
function undo() { const l = S.log.pop(); if (!l) return; undoBar(null); S.pr.steps.length = l.steps; S.pat = l.pat; S.mode = null; S.to = null; refresh(); }
function undoBar(lines, back = true) { const b = $('undoBar'); b.hidden = !lines; if (!lines) return; b.replaceChildren(h('p', {}, lines.join('\n')), h('div', { class: 'dp-row' }, back && button('undo', undo, { go: true, id: 'barUndo' }), button('close', () => undoBar(null), { id: 'barClose' }))); }

/* The seam an edge is sewn into, and the edges of its two sides. */
const sidesOf = (s) => [s.a, s.b].filter(Array.isArray).map((side) => side.flatMap((r) => r.edges.map((e) => ({ piece: r.piece, edge: e }))));
const seamAt = (piece, edge) => (S.pat.seams || []).find((s) => sidesOf(s).some((side) => side.some((k) => k.piece === piece && k.edge === edge)));
const sideName = (side) => side.map((k) => `${M.pieceName(S.pat, k.piece)} ${M.label(k.edge)}`).join(' + ');
const outBy = (x) => (x.ok ? 'matches' : x.mismatch === null ? 'cannot be walked' : x.lengthOk ? 'match points do not line up' : `out by ${mm(x.mismatch)}`);
/* What is written on both sides of the seam being walked: each side's length, and what the pair is out by. */
function seamNotes() {
  const s = S.seam && S.pat.seams.find((k) => k.id === S.seam), x = s && S.w.find((k) => k.id === S.seam); if (!s || !x || x.lengthA === null) return null;
  const notes = new Map(), sides = sidesOf(s); sides.forEach((side, i) => { const k = side[0], len = i ? x.lengthB : x.lengthA; notes.set(`${k.piece}/${k.edge}`, i && !x.ok && !x.lengthOk ? `${cm(len)}: ${mm(x.mismatch)} too ${x.mismatch > 0 ? 'long' : 'short'}` : `${cm(len)}${x.ok ? (i || sides.length === 1 ? ', matches' : '') : ''}`); }); return notes;
}
function selectSeam(id, edge) { const s = S.pat.seams.find((k) => k.id === id); if (!s) return; const k = edge || sidesOf(s)[0][0]; S.seam = id; S.sel = { piece: k.piece, edge: k.edge }; S.mode = null; S.to = null; }
function ghost() { if (S.mode !== 'move-dart' || !S.to) return null; try { const t = T.run(S.pat, dartStep()); return t.report.changed.map((id) => O.cutLine(t.pattern.pieces[id], 0.03).map((q) => G.add(q, t.pattern.pieces[id].place || [0, 0]))); } catch (e) { if (!(e instanceof M.DraperError)) throw e; return null; } }
const dartAt = (pc, point) => (pc.darts || []).find((d) => { const m = M.edgeOf(pc, d.edge); return [d.apex, m.from, m.to].includes(point); });
const dartStep = () => ({ op: 'move-dart', piece: S.sel.piece, dart: S.mode && S.dart, to: S.to });

/* ------------------------------------------------------------ what each step needs */
function needs() {
  const bad = S.w.filter((x) => !x.ok), r = S.rev, fix = r.errors.length + bad.filter((x) => !r.errors.some((e) => e.where && e.where.seam === x.id)).length, pieces = Object.values(S.pat.pieces),   // a seam the review already names is counted once
  bare = pieces.filter((pc) => !P.cardFor(S.pr, pc)).length, held = /PLACEHOLDER/i.test(`${S.pr.source || ''} ${S.pat.source || ''} ${S.pr.block.pattern.source || ''}`);
  return {
    fabric: bare ? { state: 'look', mark: `? ${bare}`, say: `${many(bare, 'piece')} ${bare === 1 ? 'has' : 'have'} no fabric card` } : { state: 'ok', mark: 'ok', say: 'every piece has a fabric card' },
    block: held ? { state: 'look', mark: '? 1', say: 'drafted on PLACEHOLDER measurements' } : { state: 'ok', mark: 'ok', say: 'drafted on your measurements' },
    design: { state: 'none', mark: `${S.pr.steps.length}`, say: `${many(S.pr.steps.length, 'step')} so far` },
    check: fix ? { state: 'fix', mark: `! ${fix}`, say: `${many(fix, 'thing')} to fix` } : r.warnings.length + r.asks.length ? { state: 'look', mark: `? ${r.warnings.length + r.asks.length}`, say: `${many(r.warnings.length + r.asks.length, 'thing')} to look at` } : { state: 'ok', mark: 'ok', say: 'nothing to fix' },
    drape: S.draped === S.pat ? { state: 'ok', mark: 'ok', say: 'draped as it is now' } : S.draped ? { state: 'look', mark: '? 1', say: 'changed since it was draped' } : { state: 'none', mark: 'not yet', say: 'not draped yet' },
    cut: r.errors.length ? { state: 'fix', mark: `! ${r.errors.length}`, say: `${many(r.errors.length, 'thing')} hold the PDF` } : { state: 'ok', mark: 'ok', say: 'the PDF can be made' },
  };
}
function rail() {
  const n = needs(); $('rail').replaceChildren(...STEPS.map(([id, name], i) => h('button', { type: 'button', class: 'dn-step', id: `rail-${id}`, 'data-state': n[id].state, 'aria-current': S.step === id ? 'step' : null, 'aria-label': `Step ${i + 1}, ${name}: ${n[id].say}`, onclick: () => go(id) }, name, h('small', {}, n[id].mark))));
}
function go(step) { S.step = step; S.mode = null; S.to = null; if (step !== 'design' && step !== 'check') { S.seam = null; } refresh(); $('panel').scrollTop = 0; }
/* The one thing to do next, in words. */
export function nextThing() {
  const bad = S.w.filter((x) => !x.ok), r = S.rev;
  if (bad.length) return { kind: 'fix', text: `${many(bad.length, 'seam')} ${bad.length === 1 ? "doesn't" : "don't"} match: tap to walk ${bad.length === 1 ? 'it' : 'them'}`, go: () => { selectSeam(bad[0].id); go('design'); hint('walk'); } };
  if (r.errors.length) return { kind: 'fix', text: `${many(r.errors.length, 'thing')} ${r.errors.length === 1 ? 'holds' : 'hold'} the PDF: tap to see ${r.errors.length === 1 ? 'it' : 'them'}`, go: () => go('check') };
  const seams = S.w.length ? `All ${S.w.length} seams match.` : 'No seams are paired yet.', look = r.warnings.length + r.asks.length;
  if (S.draped !== S.pat) return { kind: 'next', text: `${seams} Next: see it on the body. Tap to drape.`, go: () => go('drape') };
  if (look && S.step !== 'check') return { kind: 'look', text: `${seams} ${many(look, 'thing')} to look at before cutting: tap to see ${look === 1 ? 'it' : 'them'}`, go: () => go('check') };
  return { kind: 'next', text: `${seams} Ready to cut: tap for the PDF.`, go: () => go('cut') };
}
function strip() { const n = nextThing(), b = $('strip'); b.textContent = n.text; b.dataset.kind = n.kind; b.onclick = n.go; }

/* ------------------------------------------------------------ the panel */
const what = (t) => h('p', { class: 'dn-what' }, t), tip = (t) => h('p', { class: 'dn-tip' }, t), row = (...k) => h('div', { class: 'dp-row' }, ...k);
function seamBlock(s, x) {
  const sides = sidesOf(s), out = [h('h2', { id: 'ctxTitle' }, `Seam: ${M.seamName(s)}`)];
  if (s.b === 'mirror') out.push(h('p', {}, `${sideName(sides[0])}, ${cm(x.lengthA)}, sewn to its own mirror image.`));
  else out.push(h('p', { id: 'ctxSeam' }, `${sideName(sides[0])} is ${cm(x.lengthA)}. ${sideName(sides[1])} is ${cm(x.lengthB)}${x.ease ? `, with ${cm(x.ease)} of ease` : ''}.`), h('p', { id: 'ctxDiff' }, h('span', { class: `dn-tag ${x.ok ? '' : 'dn-tag--fix'}` }, x.ok ? 'Matches' : 'Does not match'), x.ok ? `Within the ${TOLERANCE * 10} mm limit.` : x.problems.join(' ')));
  const bad = S.w.filter((k) => !k.ok && k.id !== s.id), others = S.w.filter((k) => k.id !== s.id), nextOne = bad[0] || others[(others.findIndex((k) => k.id > s.id) + others.length) % Math.max(1, others.length)];
  out.push(row(!x.ok && s.b !== 'mirror' && !x.lengthOk === true && button('true the seam', () => attempt(() => act({ op: 'true-seam', seam: s.id }, `${M.seamName(s)} is trued: both sides are the same length.`)), { go: true, id: 'ctx-true' }), nextOne && button(bad.length ? 'next seam that does not match' : 'next seam', () => { selectSeam(nextOne.id); refresh(); }, { id: 'ctx-next-seam' }), button('done', () => { S.seam = null; S.sel = {}; refresh(); }, { id: 'ctx-seam-done' })));
  out.push(tip('Both sides are lit on the drawing, each with its length. Truing makes the two sides the same length and blends the corners.'));
  return out;
}
const PANELS = {
  design() {
    const pc = S.pat.pieces[S.sel.piece], out = [];
    if (S.mode === 'move-dart') {
      const d = M.dartOf(pc, S.dart); let say = 'Tap the edge where the dart should open.', ok = false;
      if (S.to) { try { const t = T.run(S.pat, dartStep()); ok = true; say = [`The dart will open on ${M.label(S.to.edge)}, ${cm(S.to.at)} along it. The dashed outline shows the piece afterwards.`, t.report.broken.length ? `! Seams that would no longer match: ${t.report.broken.map((b) => M.label(b.seam)).join(', ')}.` : 'Every seam that matched still matches.'].join(' '); } catch (e) { if (!(e instanceof M.DraperError)) throw e; say = `! ${e.message}`; } }
      return [what('Design · moving a dart'), h('h2', { id: 'ctxTitle' }, `Move the ${M.label(d.id)}`), h('p', { id: 'ctxSay' }, say), row(button('apply', () => attempt(() => act(dartStep(), `The ${M.label(d.id)} is moved.`)), { go: true, id: 'ctx-apply', off: !ok }), button('cancel', () => { S.mode = null; S.to = null; refresh(); }, { id: 'ctx-cancel' }))];
    }
    if (pc && S.sel.point) {
      const q = pc.points[S.sel.point], d = dartAt(pc, S.sel.point);
      out.push(what(`Design · ${M.pieceName(S.pat, S.sel.piece)}`), h('h2', { id: 'ctxTitle' }, d ? `${d.apex === S.sel.point ? 'Dart point' : 'Dart leg'}: ${M.label(d.id)}` : `Corner: ${M.label(S.sel.point)}`), h('p', {}, d ? `The dart is ${cm(M.dartInfo(pc, d).width)} wide at its mouth.` : `At ${q[0].toFixed(1)}, ${q[1].toFixed(1)} cm on the piece.`));
      out.push(d ? row(button('move this dart', () => { S.mode = 'move-dart'; S.dart = d.id; S.to = null; refresh(); hint('place'); }, { go: true, id: 'ctx-move-dart' }), button('close this dart', () => attempt(() => act({ op: 'close-dart', piece: S.sel.piece, dart: d.id }, `The ${M.label(d.id)} is closed.`)), { id: 'ctx-close-dart' })) : row(button('delete this corner', () => attempt(() => act({ op: 'delete-point', piece: S.sel.piece, point: S.sel.point }, `${M.label(S.sel.point)} is deleted.`)), { id: 'ctx-delete' })));
      out.push(tip(d ? 'Drag the point with the pencil to move it.' : 'Pencil: drag it to move it. Hold it, then drag, to pull a curve handle out. Tap it three times to delete it.'));
      return out;
    }
    if (pc && S.sel.edge) {
      const e = M.edgeOf(pc, S.sel.edge), s = seamAt(S.sel.piece, e.id), x = s && S.w.find((k) => k.id === s.id), mouth = M.isMouth(pc, e.id);
      if (s && x && S.seam === s.id) out.push(what(`Design · ${M.pieceName(S.pat, S.sel.piece)}, ${M.label(e.id)}`), ...seamBlock(s, x));
      else out.push(what(`Design · ${M.pieceName(S.pat, S.sel.piece)}`), h('h2', { id: 'ctxTitle' }, `Edge: ${M.label(e.id)}`), h('p', {}, `${cm(M.edgeLength(pc, e))} long, with ${cm(M.allowanceOf(pc, e))} of seam allowance. ${mouth ? 'It is the mouth of a dart.' : 'It is not sewn to another edge.'}`));
      if (!mouth) out.push(h('h3', {}, 'This edge'), row(button('add a corner at its middle', () => attempt(() => { const r = act({ op: 'add-point', piece: S.sel.piece, at: { edge: e.id, at: M.round(M.edgeLength(pc, e) / 2, 2) } }, `A corner is added on ${M.label(e.id)}.`); S.sel = { piece: S.sel.piece, point: r.point }; S.seam = null; refresh(); }), { id: 'ctx-add' }), button(e.curve ? 'make it straight' : 'make it a curve', () => attempt(() => act({ op: 'curve', piece: S.sel.piece, edge: e.id }, `${M.label(e.id)} is ${e.curve ? 'straight' : 'a curve'} now.`)), { id: 'ctx-curve' })), tip('Pencil: tap the edge twice to add a corner exactly where you tap.'));
      return out;
    }
    if (pc) {
      const card = P.cardFor(S.pr, pc), darts = (pc.darts || []).length;
      return [what('Design'), h('h2', { id: 'ctxTitle' }, `Piece: ${M.pieceName(S.pat, S.sel.piece)}`), h('p', {}, `${many(pc.edges.length, 'edge')}${darts ? `, ${many(darts, 'dart')}` : ''}. Cut ${pc.cut || 1}${card ? ` in ${card.name}` : ', with no fabric card yet'}.`), row(button('show only this piece', () => view.fit(true, S.sel.piece), { id: 'ctx-fit-piece' }), button('show all', () => view.fit(), { id: 'ctx-fit-all' })), tip('Tap one of its edges, corners or dart points to work on it.')];
    }
    return [what('Design'), h('h2', { id: 'ctxTitle' }, 'Nothing is selected'), h('p', {}, 'Tap a piece, an edge, a corner or a dart point on the drawing. What can be done with it shows here.'),
      h('ul', { class: 'dn-list', id: 'ctxPieces' }, Object.entries(S.pat.pieces).map(([id, p]) => h('li', {}, h('button', { type: 'button', class: 'dn-row', onclick: () => { S.sel = { piece: id }; refresh(); view.fit(true, id); } }, h('span', {}, M.pieceName(S.pat, id)), h('span', {}, `${many(p.edges.length, 'edge')}${(p.darts || []).length ? `, ${many(p.darts.length, 'dart')}` : ''}`))))),
      row(button('show all', () => view.fit(), { id: 'ctx-fit-all' }))];
  },
  check() {
    const s = S.seam && S.pat.seams.find((k) => k.id === S.seam), x = s && S.w.find((k) => k.id === S.seam), r = S.rev, out = [what('Check')];
    if (s && x) out.push(...seamBlock(s, x)); else out.push(h('h2', { id: 'ctxTitle' }, 'Seams and rules'), h('p', {}, 'Tap a seam to walk it: both of its sides light up on the drawing with their lengths.'));
    out.push(h('h3', {}, `Seams (the limit is ${TOLERANCE * 10} mm)`), h('ul', { class: 'dn-list', id: 'ctxSeams' }, S.w.map((k) => { const sm = S.pat.seams.find((q) => q.id === k.id); return h('li', { 'data-seam': k.id }, h('button', { type: 'button', class: 'dn-row', 'aria-pressed': String(S.seam === k.id), onclick: () => { selectSeam(k.id); refresh(); hint('walk'); } }, h('span', {}, !k.ok && h('span', { class: 'dn-tag dn-tag--fix' }, 'Fix'), M.seamName(sm)), h('span', {}, outBy(k)))); })));
    const item = (kind, it) => h('li', { class: 'dn-item', 'data-code': it.code }, h('p', {}, h('span', { class: `dn-tag dn-tag--${kind === 'error' ? 'fix' : 'look'}` }, kind === 'error' ? 'Blocks export' : kind === 'ask' ? 'Your call' : 'Check'), it.text), it.fix && h('p', { class: 'dn-tip' }, it.fix),
      row(it.steps && it.steps.length && button('do that', () => attempt(() => { let n = 0; for (const st of it.steps) { act(st); n++; } undoBar([`Done: ${it.fix || many(n, 'step')}`]); }), { go: kind === 'error' }), it.where && it.where.seam && button('show the seam', () => { selectSeam(it.where.seam); refresh(); }), it.where && it.where.piece && !it.where.seam && button('show the piece', () => { S.sel = { piece: it.where.piece, ...(it.where.edge ? { edge: it.where.edge } : {}) }; S.seam = null; refresh(); view.fit(true, it.where.piece); })));
    if (r.errors.length) out.push(h('h3', {}, 'These hold the PDF'), h('ul', { class: 'dn-list', id: 'ctxErrors' }, r.errors.map((e) => item('error', e))));
    if (r.warnings.length) out.push(h('h3', {}, 'To look at'), h('ul', { class: 'dn-list', id: 'ctxWarnings' }, r.warnings.map((e) => item('warning', e))));
    if (r.asks.length) out.push(h('h3', {}, 'Your call'), h('ul', { class: 'dn-list', id: 'ctxAsks' }, r.asks.map((e) => item('ask', e))), tip('In this prototype a taste question is shown and not answered; the working tool records the answer as a step.'));
    return out;
  },
  fabric() {
    const cards = S.pr.cards || [], by = new Map(); let bare = 0; for (const [id, pc] of Object.entries(S.pat.pieces)) { const c = P.cardFor(S.pr, pc); if (!c) { bare++; continue; } by.set(c, [...(by.get(c) || []), M.pieceName(S.pat, id)]); }
    const line = (c) => { const k = readCard(c), s = k.stretch; return `${k.kind || 'cloth'}, ${k.weight_gsm} g/m², stretches ${s.warp_pct} % along and ${s.weft_pct} % across`; };
    return [what('Step 1 of 6'), h('h2', { id: 'ctxTitle' }, 'Fabric'), h('p', {}, cards.length ? `${many(cards.length, 'fabric card')} in this project. The rules and the drape read them.` : 'This project has no fabric card yet. Without one the rules cannot check the cloth against the design, and the drape uses an invented example.'),
      cards.length > 0 && h('ul', { class: 'dn-list', id: 'ctxCards' }, cards.map((c) => h('li', { class: 'dn-item' }, h('p', {}, h('span', { class: 'dn-tag' }, c.role), c.card.name), h('p', { class: 'dn-tip' }, `${line(c.card)}. ${by.has(c.card) ? `Used for ${by.get(c.card).join(', ')}.` : 'No piece is cut from it.'}`)))),
      bare > 0 && h('p', {}, h('span', { class: 'dn-tag dn-tag--look' }, 'Check'), `${many(bare, 'piece')} ${bare === 1 ? 'has' : 'have'} no fabric card.`),
      tip('In the full design a card is made here from four table tests (weight, stretch, bending, drape) or opened from a file. The prototype only lists them.')];
  },
  block() {
    const b = S.pr.block, m = b.pattern.measurements || {}, keys = Object.keys(m), held = needs().block.state === 'look';
    return [what('Step 2 of 6'), h('h2', { id: 'ctxTitle' }, 'Block'), h('p', {}, `${b.name}, version ${b.version}: ${many(Object.keys(b.pattern.pieces).length, 'piece')}. The design is ${many(S.pr.steps.length, 'step')} done on this block; correct the block and the design is made again.`),
      held && h('p', {}, h('span', { class: 'dn-tag dn-tag--look' }, 'Check'), 'It was drafted on PLACEHOLDER measurements, not yours.'),
      keys.length > 0 && h('p', { class: 'dn-tip', id: 'ctxMeasures' }, `Measurements, cm: ${keys.map((k) => `${M.label(k)} ${m[k]}`).join(', ')}.`),
      tip('In the full design the block is drafted here from your measurements, or traced from a photo, and fittings correct it. The prototype only shows it.')];
  },
  drape() {
    const nodes = drapePanel.panel({ S, h, button, pick, panel: () => { if (S.step === 'drape') { panel(); rail(); strip(); } } }); const st = nodes.find((n) => n.id === 'drapeSay');
    if (st && st.dataset.state === 'rest' && S.draped !== S.pat) { S.draped = S.pat; queueMicrotask(() => { rail(); strip(); }); }
    return [what('Step 5 of 6'), h('h2', { id: 'ctxTitle' }, 'Drape'), ...nodes];
  },
  cut() {
    const r = S.rev, ids = Object.keys(S.pat.pieces); let L = null, why = ''; try { L = layout(S.pat, { paper: 'a4', landscape: false, pieces: ids }); } catch (e) { if (!(e instanceof M.DraperError)) throw e; why = e.message; }
    const held = r.errors.length > 0;
    return [what('Step 6 of 6'), h('h2', { id: 'ctxTitle' }, 'Cut'),
      held ? h('div', { id: 'cutHeld' }, h('p', {}, h('span', { class: 'dn-tag dn-tag--fix' }, 'Blocks export'), `The PDF cannot be made: ${many(r.errors.length, 'thing')} to put right first.`), h('ul', { class: 'dn-list' }, r.errors.map((e) => h('li', { class: 'dn-item' }, h('p', {}, e.text)))), row(button('see them under Check', () => go('check'), { go: true, id: 'cut-to-check' })))
        : h('p', { id: 'cutPages' }, L ? `${many(ids.length, 'piece')} on ${many(L.pages.length, 'A4 page')}. Print at 100 %, with "scale to fit" off: the 5 cm square on the first page must measure 5 cm.` : `! ${why}`),
      row(button('make the PDF', () => { const { bytes } = tiledPdf(S.pat, { paper: 'a4', landscape: false, pieces: ids }); download(bytes, `${slug(S.pat.name)}-a4.pdf`, 'application/pdf'); }, { go: true, id: 'cut-pdf', off: held || !L }), button('save a project file', () => attempt(() => download(P.write(S.pr), `${slug(S.pr.name)}${P.SUFFIX}`, 'application/json')), { id: 'cut-export' })),
      tip('The project file holds the block, the steps and the fabric cards. It opens in the working tool at /draper. In the full design the layout on the cloth, the sewing order and the instructions are here too.')];
  },
};
function panel() {
  const p = $('panel'), keep = p.scrollTop, bar = S.help && h('div', { class: 'dn-helpbar', id: 'helpBar' }, h('p', {}, 'Labels are on. The row of six at the top is the steps, in order: "! 2" means two things must be fixed there, "? 2" two things are worth a look. The line under it says what to do next; tap it. This panel follows what you tap on the drawing. Tap ? again to turn the labels off.'), button('gestures', () => sheet(true), { id: 'help-gestures' }), button('show the hints again', () => { seen.set([]); S.hint = null; hint(S.sel.point ? 'remove' : S.seam ? 'walk' : S.sel.edge ? 'add' : 'move'); }, { id: 'help-hints' }));
  p.replaceChildren(...[bar, ...PANELS[S.step]()].filter(Boolean)); $('hintBox').replaceChildren(...[hintCard()].filter(Boolean)); p.dataset.step = S.step; $('app').dataset.step = S.step; p.scrollTop = keep;
}
function download(data, name, type) { const url = URL.createObjectURL(new File([data], name, { type })), a = h('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); undoBar([`${name} is saved.`], false); }

/* ------------------------------------------------------------ hints: first use, labels, the gesture sheet */
const HINTS = {
  move: 'Pencil: drag a corner to move it. Fingers only pan and zoom.',
  walk: 'Both sides of this seam are lit, each with its length.',
  add: 'Pencil: tap an edge twice to add a corner there.',
  remove: 'Pencil: tap a corner three times to delete it. Hold, then drag, for a curve.',
  place: 'Tap the edge where the dart should open, then apply.',
};
/* A hint is shown once, the first time what it is about comes up, over the top of the drawing without moving it; the pencil
   works through it; "got it" puts it away for good. The "?" bar brings them all back. */
function hint(id) { if (id && seen.get().includes(id)) return; S.hint = id; if ($('app') && !$('app').hidden && S.pat) panel(); }
function hintCard() {
  const id = S.hint; if (!id) return null;
  return h('div', { class: 'dn-hint', id: 'hint', role: 'status', 'data-hint': id }, h('p', {}, h('b', {}, 'Hint. '), HINTS[id]), button('got it', () => { seen.set([...new Set([...seen.get(), id])]); S.hint = null; panel(); }, { id: 'hint-ok' }));
}
/* "?": a label on one of each kind of thing on the drawing, and on the rail, the strip and the panel. */
function labels() {
  const box = $('labels'); if (!S.help) { box.replaceChildren(); return; } const out = [], st = $('stage').getBoundingClientRect(), W = st.width, H = st.height, used = [];
  /* a label goes to the right of its thing, else to the left, else a line or two lower or higher; one that fits nowhere clear of the others is left out */
  const put = (xy, text, id) => {
    if (!xy || xy[0] < 4 || xy[1] < 12 || xy[0] > W - 4 || xy[1] > H - 12) return; const wide = 7.3 * text.length + 16, tall = 24;
    for (const dy of [0, 26, -26, 52, -52]) for (const left of [false, true]) {
      const x0 = left ? xy[0] - 10 - wide : xy[0] + 10, y0 = xy[1] + dy - tall / 2, box = [x0, y0, x0 + wide, y0 + tall]; if (box[0] < 2 || box[2] > W - 2 || box[1] < 2 || box[3] > H - 2 || used.some((u) => box[0] < u[2] + 4 && box[2] > u[0] - 4 && box[1] < u[3] + 2 && box[3] > u[1] - 2)) continue;
      used.push(box); out.push(h('span', { class: `dn-label${left ? ' dn-label--left' : ''}`, 'data-label': id, style: `left:${xy[0].toFixed(0)}px;top:${(xy[1] + dy).toFixed(0)}px` }, text)); return;
    }
  };
  const pcs = Object.entries(S.pat.pieces), at = (id, q) => view.px(G.add(q, view.place(id))), mid = (id, pc, e) => { const ch = M.edgeChain(pc, e); return at(id, G.chainAt(ch, G.chainLength(ch) / 2).point); };
  const first = pcs[0]; if (first) { const [id, pc] = first, e = pc.edges.find((k) => !M.isMouth(pc, k.id)) || pc.edges[0]; put(at(id, pc.points[e.to]), 'corner: drag to move', 'corner'); put(mid(id, pc, e), 'edge: tap to select', 'edge'); }
  const darted = pcs.find(([, pc]) => (pc.darts || []).length); if (darted) { const [id, pc] = darted; put(at(id, pc.points[pc.darts[0].apex]), 'dart point', 'dart'); }
  const grained = pcs.find(([, pc]) => pc.grain); if (grained) put(at(grained[0], G.lerp(grained[1].grain[0], grained[1].grain[1], 0.75)), 'grainline', 'grain');
  const sewn = (S.pat.seams || []).find((s) => s.b !== 'mirror'); if (sewn) { const k = sidesOf(sewn)[1][0], pc = S.pat.pieces[k.piece]; put(mid(k.piece, pc, M.edgeOf(pc, k.edge)), 'sewn edge: tap to walk its seam', 'seam'); }
  const any = pcs[pcs.length - 1]; if (any) { const [id, pc] = any, b = G.bounds(Object.values(pc.points)); put(at(id, [b.x1, b.y1]), 'outer line: the cutting line', 'allowance'); }
  box.replaceChildren(...out);
}
const GESTURES = [
  ['Pencil', [['Drag a corner', 'Moves it. Seams that stop matching are dashed as you go.'], ['Hold a corner, then drag', 'Pulls a curve handle out of it. A ring closes while you hold.'], ['Tap an edge twice', 'Adds a corner where you tapped.'], ['Tap a corner three times', 'Deletes it, or closes its dart. An undo bar follows.'], ['Tap', 'Selects a piece, an edge, a corner or a dart point. On a sewn edge it walks the seam.']]],
  ['Fingers', [['Drag with one finger', 'Pans the drawing.'], ['Pinch with two', 'Zooms.'], ['Tap', 'Selects, like the pencil.'], ['Nothing else', 'A finger never moves, adds or deletes anything, and a resting palm is ignored while the pencil is down.']]],
  ['On the drape', [['Drag with one finger', 'Turns the body.'], ['Pinch with two', 'Zooms.']]],
];
function sheet(on) {
  const s = $('sheet'); s.hidden = !on; if (!on) return;
  s.replaceChildren(h('div', { class: 'dn-sheet-in' }, h('h2', {}, 'Gestures'), GESTURES.map(([who, list]) => [h('h3', {}, who), h('dl', { class: 'dn-gest' }, list.map(([a, b]) => [h('dt', {}, a), h('dd', {}, b)]))]), row(button('close', () => sheet(false), { go: true, id: 'sheet-close' }))));
}

/* ------------------------------------------------------------ the hands on the canvas (as on /draper) */
function pullable(pc, point) { return pc.edges.flatMap((e) => (M.isMouth(pc, e.id) || M.foldEdges(pc).includes(e.id) ? [] : [...(e.from === point ? [{ edge: e.id, end: 'from', dir: G.chainAt(M.edgeChain(pc, e), 0).tangent }] : []), ...(e.to === point ? [{ edge: e.id, end: 'to', dir: G.mul(G.chainAt(M.edgeChain(pc, e), 1e9).tangent, -1) }] : [])])); }
function pullFrom(pc, d, to) {
  const v = G.unit(G.sub(to, d.root)), near = (list) => list.reduce((a, b) => (G.dot(b.dir, v) > G.dot(a.dir, v) ? b : a));
  if (d.kind === 'point') { const { edge, end } = near(pullable(pc, d.point)); return { op: 'pull-handle', edge, end }; }
  const c = M.edgeOf(pc, d.edge).curve; return { op: 'move-handle', edge: d.edge, i: near([d.i - 1, d.i + 1].map((i) => ({ i, dir: G.unit(G.sub(c[i], c[d.i])) }))).i };
}
/* While a dart is being moved, a tap anywhere on its piece (an edge, a handle, a corner, the cloth) is taken to the nearest edge that can carry a dart. */
function placeAt(piece, xy) {
  if (piece !== S.sel.piece || !xy) return; const pc = S.pat.pieces[piece]; let best = null;
  for (const e of pc.edges) { if (M.isMouth(pc, e.id) || M.foldEdges(pc).includes(e.id)) continue; const n = G.chainNearest(M.edgeChain(pc, e), xy); if (!best || n.d < best.d) best = { d: n.d, edge: e.id, at: n.at }; }
  if (best) { S.to = { edge: best.edge, at: M.round(best.at, 2) }; refresh(); }
}
const hooks = {
  canEdit: () => S.step === 'design' || S.step === 'check',
  dragStart(d) { S.drag = S.pat; S.pat = view.pat = M.clone(S.pat); S.sel = d.kind === 'point' ? { piece: d.piece, point: d.point } : { piece: d.piece, edge: d.edge }; view.set({ sel: S.sel, ghost: null }); },
  holdReady(d) { return !(d.kind === 'point' && !pullable(S.pat.pieces[d.piece], d.point).length); },
  dragTo(d, to) {
    if (d.pull) S.pat = view.pat = M.clone(S.drag); const pc = S.pat.pieces[d.piece];
    if (d.pull) { if (!d.root) d.root = d.from.slice(); if (!d.step) d.step = pullFrom(pc, d, to); const e = M.edgeOf(pc, d.step.edge); if (d.step.op === 'pull-handle') O.pullHandleTo(pc, e, d.step.end, to); else O.moveHandleTo(e, d.step.i, to); d.tip = to; }
    else if (d.kind === 'point') O.movePointTo(pc, d.point, to); else O.moveHandleTo(M.edgeOf(pc, d.edge), d.i, to);
    d.to = to; const bad = walkAll(S.pat).filter((x) => !x.ok); view.bad = new Set(bad.map((x) => x.id)); const b = $('strip'); b.textContent = bad.length ? `${bad.map((x) => `${M.label(x.id)} ${x.lengthOk ? 'match points' : mm(x.mismatch)}`).join(', ')} out` : 'Every seam still matches.'; b.dataset.kind = bad.length ? 'fix' : 'next';
  },
  dragEnd(d, cancelled) {
    const was = S.drag; S.drag = null; if (!was) return; S.pat = view.pat = was; if (cancelled || !d.to) { refresh(); return; }
    const to = d.to.map((x) => M.round(x)), step = d.pull ? { op: d.step.op, piece: d.piece, ...d.step, to } : d.kind === 'point' ? { op: 'move-point', piece: d.piece, point: d.point, to } : { op: 'move-handle', piece: d.piece, edge: d.edge, i: d.i, to };
    if (!attempt(() => act(step))) refresh();
  },
  tapThrice(d) { S.seam = null; attempt(() => { const r = act(d.kind === 'handle' ? { op: 'delete-handle', piece: d.piece, edge: d.edge, i: d.i } : { op: 'delete-point', piece: d.piece, point: d.point }, d.kind === 'handle' ? `A handle of ${M.label(d.edge)} is deleted.` : `${M.label(d.point)} is deleted.`); S.sel = { piece: d.piece, ...(r.edge ? { edge: r.edge } : {}) }; refresh(); }); },
  tapTwice(t) { attempt(() => { const r = act({ op: 'add-point', piece: t.piece, at: { edge: t.edge, at: M.round(t.at, 2) } }, `A corner is added on ${M.label(t.edge)}.`); S.sel = { piece: t.piece, point: r.point }; S.seam = null; refresh(); hint('remove'); }); },
  tapPoint(d) { if (S.mode === 'move-dart') { placeAt(d.piece, d.from); return; } if (d.kind !== 'point') return; S.sel = { piece: d.piece, point: d.point }; S.seam = null; if (S.step !== 'design') S.step = 'design'; refresh(); hint('remove'); },
  tap(t) {
    if (S.mode === 'move-dart') { placeAt(t.piece, t.xy); return true; }
    S.sel = t.piece ? { piece: t.piece, ...(t.edge ? { edge: t.edge } : {}) } : {}; const s = t.edge && seamAt(t.piece, t.edge); S.seam = s ? s.id : null; if (S.step !== 'design' && S.step !== 'check') S.step = 'design'; refresh(); if (s) hint('walk'); else if (t.edge) hint('add'); return false;
  },
};

/* ------------------------------------------------------------ start */
view = new View($('cv'), hooks);
$('toHome').addEventListener('click', () => { undoBar(null); S.hint = null; home(); }); $('undo').addEventListener('click', undo);
$('help').addEventListener('click', () => { S.help = !S.help; $('help').setAttribute('aria-pressed', String(S.help)); panel(); labels(); });
new ResizeObserver(() => labels()).observe($('stage')); for (const t of ['pointerup', 'wheel', 'touchend']) $('cv').addEventListener(t, () => { if (S.help) requestAnimationFrame(labels); }, { passive: true });
/* What the tests, and nobody else, look through. */
window.__next = { get pattern() { return S.pat; }, get project() { return S.pr; }, get view() { return view; }, state: S, walk: () => walkAll(S.pat), next: () => nextThing().text, needs };
await home();
document.documentElement.dataset.ready = '1';
