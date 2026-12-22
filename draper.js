/* draper.js — the /draper page: state, undo, the panel. The pattern itself is plain JSON (draper/model.js); everything that
   changes it is a pure operation (draper/ops.js); the canvas and the hands on it are draper/view.js. Patterns stay in this
   browser: nothing is sent anywhere. */
import * as M from './draper/model.js';
import * as G from './draper/geom.js';
import * as O from './draper/ops.js';
import { walkAll, TOLERANCE } from './draper/walk.js';
import { orderText } from './draper/order.js';
import { tiledPdf, layout, PAPER, SQUARE } from './draper/print.js';
import { readSeamly, readMeasurements, writeSeamly, writeMeasurements } from './draper/seamly.js';
import { View } from './draper/view.js';

const EXAMPLE = '/draper/examples/bodice.json', NOW = 'draper.current', SAVED = 'draper.saved', PREFS = 'draper.prefs';
const $ = (id) => document.getElementById(id);
/* Every word on the page is set as text, never as markup: names come out of files. */
function h(tag, attrs = {}, ...kids) { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'value' || k === 'checked' || k === 'disabled') e[k] = v; else e.setAttribute(k, v === true ? '' : v); } for (const c of kids.flat()) if (c != null && c !== false) e.append(c); return e; }
const store = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } } };
const cm = (x) => `${x.toFixed(1)} cm`, mm = (x) => `${(Math.abs(x) * 10).toFixed(1)} mm`;

const S = { pat: M.emptyPattern(), past: [], next: [], sel: {}, tab: 'check', shut: false, op: 'move-dart', form: {}, active: null, openSeam: null, measure: null, waiting: null, prefs: { paper: 'a4', landscape: false, ...store.get(PREFS, {}) }, drag: null, say: '' };
let view;

/* ------------------------------------------------------------ state */
function show(pat) { S.pat = pat; view.set({ pat, bad: new Set(walkAll(pat).filter((w) => !w.ok).map((w) => w.id)) }); $('title').textContent = pat.name || 'Untitled'; $('undo').disabled = !S.past.length; $('redo').disabled = !S.next.length; }
function keep() { if (!store.set(NOW, S.pat)) status('! This browser would not save the pattern. Use File, save a copy.'); }
function commit(pat, say) { S.past.push(S.drag || M.clone(S.pat)); S.drag = null; if (S.past.length > 120) S.past.shift(); S.next = []; show(pat); keep(); fixSelection(); panel(); if (say != null) status(say); }
function load(pat, say) { S.past = []; S.next = []; S.sel = {}; S.form = {}; S.openSeam = null; show(pat); view.set({ sel: S.sel, ghost: null, marks: [], focusSeam: null }); view.fit(); keep(); panel(); status(say || ''); }
function step(from, to) { if (!from.length) return; to.push(M.clone(S.pat)); show(from.pop()); keep(); fixSelection(); panel(); status(''); }
function fixSelection() { const pc = S.pat.pieces[S.sel.piece]; if (!pc) S.sel = {}; else { if (S.sel.edge && !pc.edges.some((e) => e.id === S.sel.edge)) delete S.sel.edge; if (S.sel.point && !pc.points[S.sel.point]) delete S.sel.point; } if (S.openSeam && !S.pat.seams.some((s) => s.id === S.openSeam)) S.openSeam = null; view.set({ sel: S.sel, focusSeam: S.openSeam }); }
function status(t) { $('status').textContent = t || ''; }
const seamsPass = (pat = S.pat) => { const w = walkAll(pat), bad = w.filter((x) => !x.ok); return !w.length ? 'No seams are paired yet.' : bad.length ? `! ${bad.length} of ${w.length} seams do not match.` : `All ${w.length} seams match.`; };

/* ------------------------------------------------------------ the hands on the canvas */
const hooks = {
  canEdit: () => true,
  dragStart(d) { S.drag = M.clone(S.pat); S.sel = d.kind === 'point' ? { piece: d.piece, point: d.point } : { piece: d.piece, edge: d.edge }; view.set({ sel: S.sel, ghost: null }); },
  dragTo(d, to) {
    const pc = S.pat.pieces[d.piece]; let at;
    if (d.kind === 'point') { O.movePointTo(pc, d.point, to); at = pc.edges.filter((e) => e.from === d.point || e.to === d.point).map((e) => `${M.label(e.id)} ${M.edgeLength(pc, e).toFixed(1)}`); const da = (pc.darts || []).filter((k) => k.apex === d.point).map((k) => { const f = M.dartInfo(pc, k); return `legs ${f.legFrom.toFixed(1)} / ${f.legTo.toFixed(1)}`; }); at.push(...da); } else { const e = M.edgeOf(pc, d.edge); O.moveHandleTo(e, d.i, to); at = [`${M.label(e.id)} ${M.edgeLength(pc, e).toFixed(1)}`]; }
    const w = walkAll(S.pat), bad = w.filter((x) => !x.ok); view.bad = new Set(bad.map((x) => x.id)); status(`${at.join(', ')} cm${bad.length ? `. ! ${bad.map((x) => `${M.label(x.id)} ${x.lengthOk ? 'notches' : mm(x.mismatch)}`).join(', ')} out` : ''}`);
  },
  dragEnd(d, cancelled) {
    if (cancelled) { const was = S.drag; S.drag = null; if (was && d.moved) show(was); else if (was) S.drag = null; return; }
    const pc = S.pat.pieces[d.piece]; for (const e of pc.edges) for (const n of e.notches || []) { const L = M.edgeLength(pc, e); if (n.at > L) n.at = L; } commit(S.pat, seamsPass());
  },
  tapPoint(d) { if (d.kind !== 'point') return; if (pickPlace({ piece: d.piece, xy: S.pat.pieces[d.piece].points[d.point], point: d.point })) return; S.sel = { piece: d.piece, point: d.point }; const q = S.pat.pieces[d.piece].points[d.point]; view.set({ sel: S.sel }); status(`${M.label(d.point)}: ${q[0].toFixed(2)}, ${q[1].toFixed(2)}`); syncPiece(); },
  tap(t) {
    if (t.piece && pickPlace(t)) return;
    S.sel = t.piece ? { piece: t.piece, ...(t.edge ? { edge: t.edge } : {}) } : {}; view.set({ sel: S.sel });
    if (t.edge) { const pc = S.pat.pieces[t.piece]; status(`${M.pieceName(S.pat, t.piece)}, ${M.label(t.edge)}: ${cm(M.edgeLength(pc, M.edgeOf(pc, t.edge)))}, allowance ${cm(M.allowanceOf(pc, M.edgeOf(pc, t.edge)))}`); } else status(t.piece ? M.pieceName(S.pat, t.piece) : '');
    syncPiece();
  },
};

/* ------------------------------------------------------------ the operations, as forms */
const place = (key, label, o = {}) => ({ kind: 'place', key, label, ...o }), num = (key, label, value, o = {}) => ({ kind: 'num', key, label, value, step: 0.1, ...o });
const OPS = [
  { id: 'move-dart', name: 'Move a dart', needs: 'dart', help: 'Slash to the dart point and pivot: the dart closes and opens at the new place. No seam changes length.', fields: [{ kind: 'dart' }, place('to', 'New place'), num('share', 'Share of the dart to move, %', 100, { min: 5, max: 100, step: 5 }), num('backOff', 'Stop short of the old point, cm', 0, { min: 0, max: 8, step: 0.5 })], run: (p, f) => O.slashPivot(p, { piece: f.piece, dart: f.dart, to: f.to, fraction: f.share / 100, backOff: f.backOff || undefined }) },
  { id: 'pivot', name: 'Slash and pivot', help: 'Cut from the opening to the hinge and turn one side about the hinge.', fields: [place('open', 'Opens at'), place('hinge', 'Hinge at'), num('opening', 'Opening, cm', 3, { min: 0.1, max: 40, step: 0.5 })], join: ['open', 'hinge'], run: (p, f) => O.slashPivot(p, { piece: f.piece, open: f.open, hinge: f.hinge, opening: f.opening }) },
  { id: 'spread', name: 'Slash and spread', help: 'Cut right across and move the two sides apart, parallel. A negative amount overlaps them.', fields: [place('from', 'Cut from'), place('to', 'Cut to'), num('amount', 'Spread, cm', 2, { min: -20, max: 60, step: 0.5 })], join: ['from', 'to'], run: (p, f) => O.slashSpread(p, { piece: f.piece, from: f.from, to: f.to, amount: f.amount }) },
  { id: 'open-dart', name: 'Add a dart', help: 'Take the width out of an edge. The edge gets that much shorter when sewn.', fields: [place('at', 'On the edge'), { kind: 'xy', key: 'apex', label: 'Dart point' }, num('width', 'Width, cm', 2, { min: 0.2, max: 15, step: 0.1 })], run: (p, f) => O.openDart(p, { piece: f.piece, at: f.at, apex: f.apex, width: f.width }) },
  { id: 'close-dart', name: 'Let out a dart', needs: 'dart', help: 'Remove the dart. Its width goes back into the edge.', fields: [{ kind: 'dart' }], run: (p, f) => O.closeDart(p, { piece: f.piece, dart: f.dart }) },
  { id: 'true-dart', name: 'True a dart', needs: 'dart', help: 'Make the two legs the same length.', fields: [{ kind: 'dart' }], run: (p, f) => O.trueDart(p, { piece: f.piece, dart: f.dart }) },
  { id: 'split', name: 'Split a piece', help: 'Cut the piece in two along a line. The cut becomes a seam. A cut that ends in a dart takes the dart into the seam.', fields: [place('from', 'From', { darts: true }), place('to', 'To', { darts: true })], join: ['from', 'to'], run: (p, f) => O.splitPiece(p, { piece: f.piece, from: f.from, to: f.to }) },
  { id: 'merge', name: 'Merge two pieces', needs: 'seam', help: 'Lay two pieces together along their seam and make them one. A piece sewn to its own mirror image goes on the fold.', fields: [{ kind: 'seam' }], run: (p, f) => O.mergePieces(p, { seam: f.seam }) },
  { id: 'true-seam', name: 'True a seam', needs: 'seam', help: 'Match the two sides in length, and smooth the edges that run across the seam at its ends.', fields: [{ kind: 'seam' }, { kind: 'choice', key: 'match', label: 'Keep the length of', options: [['a', 'side a'], ['b', 'side b'], ['average', 'neither: meet half-way']] }, { kind: 'choice', key: 'at', label: 'Change the other side at its', options: [['end', 'end'], ['start', 'start']] }], run: (p, f) => O.trueSeam(p, { seam: f.seam, match: f.match, at: f.at }) },
  { id: 'allowance', name: 'Seam allowance', help: 'Set the allowance on one edge, or on the whole piece.', fields: [{ kind: 'edge' }, num('width', 'Allowance, cm', 1, { min: 0, max: 10, step: 0.1 })], run: (p, f) => O.addSeamAllowance(p, { piece: f.piece, edge: f.edge || undefined, width: f.width }) },
  { id: 'curve', name: 'Curve or straighten an edge', help: 'A straight edge gets two handles. A curved one goes straight.', fields: [{ kind: 'edge', one: true }], run: (p, f) => O.toggleCurve(p, { piece: f.piece, edge: f.edge }) },
];
const opNow = () => OPS.find((o) => o.id === S.op), usesPiece = (o) => !o.fields.some((f) => f.kind === 'seam');
const sewn = (pc) => pc.edges.filter((e) => !M.isMouth(pc, e.id));

/* The form's values, filled in where they are empty or no longer fit the pattern. */
function formOf(o) {
  const f = (S.form[o.id] ||= {}), ids = Object.keys(S.pat.pieces); if (!ids.length) return null;
  if (o.needs === 'seam' || !usesPiece(o)) { const seams = S.pat.seams.filter((s) => o.id !== 'true-seam' || s.b !== 'mirror'); if (!seams.length) return null; if (!seams.some((s) => s.id === f.seam)) f.seam = seams[0].id; }
  let fresh = false;
  if (usesPiece(o)) {
    const ok = o.needs === 'dart' ? ids.filter((i) => (S.pat.pieces[i].darts || []).length) : ids; if (!ok.length) return null; if (!ok.includes(f.piece)) { f.piece = ok.includes(S.sel.piece) ? S.sel.piece : ok[0]; for (const x of o.fields) if (x.kind !== 'num' && x.kind !== 'choice') delete f[x.key || x.kind]; }
    const pc = S.pat.pieces[f.piece], es = sewn(pc).sort((a, b) => M.edgeLength(pc, b) - M.edgeLength(pc, a)); let used = 0;
    for (const x of o.fields) {
      if (x.kind === 'dart' && !(pc.darts || []).some((d) => d.id === f.dart)) f.dart = pc.darts[0].id;
      if (x.kind === 'edge' && f.edge && !pc.edges.some((e) => e.id === f.edge)) f.edge = ''; if (x.kind === 'edge' && f.edge === undefined) f.edge = ''; if (x.kind === 'edge' && x.one && !f.edge) f.edge = (S.sel.piece === f.piece && S.sel.edge) || es[0].id;
      if (x.kind === 'place') { const v = f[x.key], e = v && v.edge && pc.edges.find((k) => k.id === v.edge); if (!(e || (v && v.dart && (pc.darts || []).some((d) => d.id === v.dart)))) { const free = es.filter((k) => !M.foldEdges(pc).includes(k.id)); const k = free[used % free.length] || es[0]; f[x.key] = { edge: k.id, at: M.round(M.edgeLength(pc, k) / 2, 2) }; fresh = true; } else if (e) v.at = Math.min(v.at, M.round(M.edgeLength(pc, e), 2)); used++; }
      if (x.kind === 'xy' && !f[x.key]) f[x.key] = G.polyCentroid(M.outlinePoly(pc, 0.1)).map((k) => M.round(k, 1));
    }
  }
  for (const x of o.fields) { if (x.kind === 'num' && !Number.isFinite(f[x.key])) f[x.key] = x.value; if (x.kind === 'choice' && f[x.key] === undefined) f[x.key] = x.options[0][0]; }
  if (fresh && o.join) suggestCut(o, f);
  return f;
}
/* A first cut to start from: the middles of two edges, tried until one can be cut. */
function suggestCut(o, f) {
  const pc = S.pat.pieces[f.piece], [a, b] = o.join, mids = sewn(pc).map((e) => ({ edge: e.id, at: M.round(M.edgeLength(pc, e) / 2, 2) }));
  const works = (x, y) => { try { o.run(S.pat, { ...f, [a]: x, [b]: y }); return true; } catch { return false; } };
  if (works(f[a], f[b])) return;
  for (const x of mids) for (const y of mids) if (x !== y && works(x, y)) { f[a] = x; f[b] = y; return; }
}
function syncPiece() { if (S.tab !== 'change' || !S.sel.piece) return; const o = opNow(), f = S.form[o.id]; if (!f || !usesPiece(o)) return; let hit = false; if (f.piece !== S.sel.piece && (o.needs !== 'dart' || (S.pat.pieces[S.sel.piece].darts || []).length)) { f.piece = S.sel.piece; for (const x of o.fields) if (['place', 'xy', 'dart', 'edge'].includes(x.kind)) delete f[x.key || x.kind]; hit = true; } if (S.sel.edge && o.fields.some((x) => x.kind === 'edge') && !M.isMouth(S.pat.pieces[f.piece], S.sel.edge)) { f.edge = S.sel.edge; hit = true; } if (hit) panel(); }
/* While a place in the form is waiting, a tap on the drawing answers it. */
function pickPlace(t) {
  if (S.tab !== 'change' || !S.active) return false; const o = opNow(), f = S.form[o.id], x = o.fields.find((k) => k.key === S.active); if (!f || !x || t.piece !== f.piece) return false; const pc = S.pat.pieces[f.piece];
  if (x.kind === 'xy') f[x.key] = t.xy.map((k) => M.round(k, 2));
  else { let best = null; for (const e of sewn(pc)) { const n = G.chainNearest(M.edgeChain(pc, e), t.xy); if (!best || n.d < best.d) best = { d: n.d, edge: e.id, at: n.at }; } if (!t.edge && !t.point) return false; f[x.key] = { edge: best.edge, at: M.round(best.at, 2) }; }
  const list = o.fields.filter((k) => k.kind === 'place' || k.kind === 'xy').map((k) => k.key), i = list.indexOf(S.active); S.active = list[(i + 1) % list.length]; panel(); return true;
}
let trial = null;
function preview() {
  const o = opNow(), f = S.tab === 'change' ? formOf(o) : null, out = $('trial'), go = $('apply'); trial = null; if (!f) { view.set({ ghost: null, marks: [] }); return; }
  const marks = o.fields.filter((x) => x.kind === 'place' || x.kind === 'xy').map((x) => { const v = f[x.key]; let xy; try { xy = Array.isArray(v) ? v : v.dart ? S.pat.pieces[f.piece].points[M.dartOf(S.pat.pieces[f.piece], v.dart).apex] : O.placePoint(S.pat.pieces[f.piece], v); } catch { return null; } return { piece: f.piece, xy, label: x.label.toLowerCase(), join: !!o.join }; }).filter(Boolean);
  let text = '', ghost = null;
  try {
    trial = o.run(S.pat, f); const r = trial.report;
    ghost = r.changed.map((id) => O.cutLine(trial.pattern.pieces[id], 0.03).map((q) => G.add(q, trial.pattern.pieces[id].place || [0, 0])));
    text = [r.broken.length ? '! Seams that would no longer match:' : `Every seam that matched still matches (within ${TOLERANCE * 10} mm).`, ...r.broken.map((b) => `${M.label(b.seam)}: ${b.what}`), ...(r.opening ? [`Opens ${cm(r.opening)}.`] : []), ...r.notes].join('\n');
  } catch (e) { if (!(e instanceof M.DraperError)) throw e; text = `! ${e.message}`; }
  if (out) out.textContent = text; if (go) go.disabled = !trial; view.set({ ghost, marks });
}

/* ------------------------------------------------------------ the panel */
const TABS = [['check', 'check'], ['change', 'change'], ['order', 'order'], ['print', 'print'], ['file', 'file']];
function panel() {
  $('tabs').replaceChildren(...TABS.map(([id, t]) => h('button', { type: 'button', class: 'dp-tab', role: 'tab', id: `tab-${id}`, 'aria-selected': String(S.tab === id && !S.shut), 'aria-controls': 'body', onclick: () => { if (S.tab === id) S.shut = !S.shut; else { S.tab = id; S.shut = false; S.active = null; } $('app').classList.toggle('dp-app--shut', S.shut); $('body').scrollTop = 0; panel(); } }, t)));
  const top = $('body').scrollTop; $('body').replaceChildren(...PANELS[S.tab]()); $('body').scrollTop = top;
  if (S.tab === 'change') preview(); else view.set({ ghost: null, marks: [] }); view.set({ focusSeam: S.tab === 'check' ? S.openSeam : null });
}
const opt = (v, t, now) => h('option', { value: v, selected: v === now }, t);
const field = (label, ...kids) => h('label', { class: 'dp-field' }, h('span', {}, label), ...kids);
const pick = (label, list, now, on, id) => field(label, h('select', { id, onchange: (e) => on(e.target.value) }, list.map(([v, t]) => opt(v, t, now))));
const button = (t, on, o = {}) => h('button', { type: 'button', class: `dp-btn${o.go ? ' dp-btn--go' : ''}`, id: o.id, disabled: o.off, onclick: on }, t);
const edgeName = (pc, e) => `${M.label(e.id)}, ${cm(M.edgeLength(pc, e))}`;

const PANELS = {
  check() {
    const w = walkAll(S.pat), v = M.validate(S.pat), out = [h('h2', {}, 'Seam walk'), h('p', { class: 'dp-note', id: 'walkSummary' }, `${seamsPass()} The limit is ${TOLERANCE * 10} mm.`)];
    out.push(h('ul', { class: 'dp-list', id: 'seams' }, w.map((x) => {
      const s = M.seamOf(S.pat, x.id), open = S.openSeam === x.id, side = (r) => (Array.isArray(r) ? r.map((k) => `${M.pieceName(S.pat, k.piece)} ${k.edges.map(M.label).join(' + ')}`).join(', ') : 'its own mirror image');
      return h('li', { 'data-seam': x.id }, h('button', { type: 'button', class: 'dp-seam', 'aria-expanded': String(open), onclick: () => { S.openSeam = open ? null : x.id; panel(); } }, h('span', {}, M.seamName(s)), h('span', {}, x.ok ? (Math.abs(x.mismatch) < 0.005 ? 'matches' : `matches, ${mm(x.mismatch)}`) : x.mismatch === null ? '! error' : x.lengthOk ? '! notches' : `! ${mm(x.mismatch)} out`), x.lengthA !== null && h('small', {}, `a ${x.lengthA.toFixed(2)}, b ${x.lengthB.toFixed(2)} cm${x.ease ? `, ease ${x.ease} cm` : ''}`)),
        open && h('div', {}, h('p', { class: 'dp-note' }, `a: ${side(s.a)}. b: ${side(s.b)}.`), x.notches.map((n) => h('p', { class: 'dp-note' }, n.off === null ? `Notch ${n.a} / ${n.b}: one is missing.` : `Notch ${n.a} / ${n.b}: at ${n.posA.toFixed(2)} and ${n.posB.toFixed(2)} cm, ${n.ok ? 'in line' : `! ${mm(n.off)} apart`}.`)), !x.ok && h('p', { class: 'dp-say' }, x.problems.join('\n')),
          h('div', { class: 'dp-row' }, s.b !== 'mirror' && button('true it', () => { S.tab = 'change'; S.op = 'true-seam'; S.form['true-seam'] = { seam: x.id }; panel(); }), s.b !== 'mirror' && button('swap ends', () => { const p = M.clone(S.pat), k = M.seamOf(p, x.id); k.b = k.b.slice().reverse().map((r) => ({ ...r, edges: r.edges.slice().reverse(), start: M.runEnd(M.runSteps(p, r)) })); commit(p, seamsPass(p)); }), button('unpair', () => commit(O.removeSeam(S.pat, { seam: x.id }).pattern, `${M.label(x.id)} is no longer paired.`)))));
    })));
    if (v.warnings.length) out.push(h('h2', {}, 'To look at'), h('p', { class: 'dp-say' }, v.warnings.map((t) => `! ${t}`).join('\n')));
    const all = Object.entries(S.pat.pieces).flatMap(([id, pc]) => sewn(pc).map((e) => [`${id}/${e.id}`, `${M.pieceName(S.pat, id)}: ${edgeName(pc, e)}`])); if (!all.length) return out;
    const f = (S.form.pair ||= {}); if (!all.some((k) => k[0] === f.a)) f.a = all[0][0]; if (f.b !== 'mirror' && !all.some((k) => k[0] === f.b)) f.b = all[Math.min(1, all.length - 1)][0]; const cut = (k) => { const i = k.indexOf('/'); return { piece: k.slice(0, i), edge: k.slice(i + 1) }; };
    out.push(h('h2', {}, 'Pair two edges'), pick('Side a', all, f.a, (x) => { f.a = x; }, 'pairA'), pick('Side b', [['mirror', 'its own mirror image'], ...all], f.b, (x) => { f.b = x; }, 'pairB'), field('Ease in side b, cm', h('input', { type: 'number', step: '0.1', inputmode: 'decimal', value: f.ease || 0, id: 'pairEase', onchange: (e) => { f.ease = Number(e.target.value) || 0; } })), h('div', { class: 'dp-row' }, button('pair them', () => { try { const r = O.addSeam(S.pat, { a: cut(f.a), b: f.b === 'mirror' ? 'mirror' : cut(f.b), ease: f.ease }); S.openSeam = r.report.seam; commit(r.pattern, seamsPass(r.pattern)); } catch (e) { if (!(e instanceof M.DraperError)) throw e; status(`! ${e.message}`); } }, { id: 'pairGo' })));
    return out;
  },
  change() {
    const o = opNow(), out = [pick('Operation', OPS.map((k) => [k.id, k.name]), S.op, (x) => { S.op = x; S.active = null; panel(); }, 'op'), h('p', { class: 'dp-note' }, o.help)], f = formOf(o);
    if (!f) return [...out, h('p', { class: 'dp-say' }, o.needs === 'dart' ? 'No piece has a dart.' : o.needs === 'seam' ? 'No seams are paired yet. Pair them under check.' : 'There is no piece yet. Open one under file.')];
    const re = () => panel(), pc = S.pat.pieces[f.piece]; const places = o.fields.filter((x) => x.kind === 'place' || x.kind === 'xy'); if (places.length && !places.some((x) => x.key === S.active)) S.active = places[0].key;
    if (usesPiece(o)) out.push(pick('Piece', Object.keys(S.pat.pieces).filter((i) => o.needs !== 'dart' || (S.pat.pieces[i].darts || []).length).map((i) => [i, M.pieceName(S.pat, i)]), f.piece, (x) => { f.piece = x; for (const k of o.fields) if (['place', 'xy', 'dart', 'edge'].includes(k.kind)) delete f[k.key || k.kind]; re(); }, 'piece'));
    for (const x of o.fields) {
      if (x.kind === 'dart') out.push(pick('Dart', pc.darts.map((d) => [d.id, `${M.label(d.id)}, ${cm(M.dartInfo(pc, d).width)}`]), f.dart, (v) => { f.dart = v; preview(); }, 'dart'));
      if (x.kind === 'edge') out.push(pick('Edge', [...(x.one ? [] : [['', 'the whole piece']]), ...sewn(pc).map((e) => [e.id, edgeName(pc, e)])], f.edge, (v) => { f.edge = v; preview(); }, 'edge'));
      if (x.kind === 'seam') out.push(pick('Seam', S.pat.seams.filter((s) => o.id !== 'true-seam' || s.b !== 'mirror').map((s) => [s.id, M.seamName(s)]), f.seam, (v) => { f.seam = v; preview(); }, 'seam'));
      if (x.kind === 'choice') out.push(pick(x.label, x.options, f[x.key], (v) => { f[x.key] = v; preview(); }, `f-${x.key}`));
      if (x.kind === 'num') out.push(field(x.label, h('input', { type: 'number', inputmode: 'decimal', min: x.min, max: x.max, step: x.step, value: f[x.key], id: `f-${x.key}`, oninput: (e) => { const v = parseFloat(e.target.value); if (Number.isFinite(v)) { f[x.key] = v; preview(); } } })));
      if (x.kind === 'xy') out.push(h('div', { class: `dp-place${S.active === x.key ? ' dp-place--on' : ''}`, onpointerdown: () => { S.active = x.key; } }, field(`${x.label}: tap inside the piece, or type x, y`, h('input', { type: 'text', inputmode: 'decimal', value: f[x.key].join(', '), id: `f-${x.key}`, onfocus: () => { S.active = x.key; }, onchange: (e) => { const v = e.target.value.split(/[ ,;]+/).map(Number); if (v.length === 2 && v.every(Number.isFinite)) { f[x.key] = v; preview(); } } }))));
      if (x.kind === 'place') out.push(placeField(o, f, pc, x));
    }
    out.push(h('p', { class: 'dp-say', id: 'trial', role: 'status' }), h('div', { class: 'dp-row dp-row--foot' }, button('apply', () => { if (!trial) return; const { pattern, report } = trial; S.active = null; for (const k of o.fields) if (k.kind === 'place' || k.kind === 'xy') delete f[k.key]; commit(pattern, `${o.name}: done. ${seamsPass(pattern)}`); if (report.changed.length) { S.sel = { piece: report.changed[0] }; view.set({ sel: S.sel }); } }, { go: true, id: 'apply' })));
    return out;
  },
  order() { const t = orderText(S.pat); return [h('pre', { class: 'dp-order', id: 'orderText' }, t), h('div', { class: 'dp-row' }, button('copy the steps', () => copy(t, 'The steps are copied.')))]; },
  print() {
    const P = S.prefs, ids = Object.keys(S.pat.pieces), off = (S.form.printOff ||= {}), save = () => { store.set(PREFS, P); panel(); }, on = ids.filter((i) => !off[i]); let L = null, why = '';
    try { L = layout(S.pat, { ...P, pieces: on }); } catch (e) { if (!(e instanceof M.DraperError)) throw e; why = e.message; }
    return [pick('Paper', Object.entries(PAPER).map(([k, v]) => [k, v.name]), P.paper, (x) => { P.paper = x; save(); }, 'paper'), h('label', { class: 'dp-check' }, h('input', { type: 'checkbox', checked: P.landscape, id: 'landscape', onchange: (e) => { P.landscape = e.target.checked; save(); } }), 'Pages sideways'),
      ids.map((i) => h('label', { class: 'dp-check' }, h('input', { type: 'checkbox', checked: !off[i], onchange: (e) => { off[i] = !e.target.checked; panel(); } }), M.pieceName(S.pat, i))),
      h('p', { class: 'dp-say', id: 'pages' }, L ? `${L.pages.length} page${L.pages.length > 1 ? 's' : ''}: ${L.rows} row${L.rows > 1 ? 's' : ''} by ${L.cols} column${L.cols > 1 ? 's' : ''}.\nPrint at 100 %, with "scale to fit" off. The ${SQUARE} cm square on page A1 must measure ${SQUARE} cm.` : `! ${why}`),
      h('div', { class: 'dp-row' }, button('make the PDF', () => { const { bytes } = tiledPdf(S.pat, { ...P, pieces: on }); give(bytes, `${slug(S.pat.name)}-${P.paper}.pdf`, 'application/pdf'); }, { go: true, id: 'makePdf', off: !L }))];
  },
  file() {
    const saved = store.get(SAVED, {}), names = Object.keys(saved).sort();
    const paste = h('textarea', { id: 'paste', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', placeholder: '{ "format": "draper", … }' });
    return [field('Name', h('input', { type: 'text', value: S.pat.name || '', id: 'name', onchange: (e) => { const p = M.clone(S.pat); p.name = e.target.value.trim() || 'Untitled'; commit(p, ''); } })), S.say && h('p', { class: 'dp-say', id: 'fileSay' }, S.say),
      h('h2', {}, 'Open'), h('p', { class: 'dp-note' }, 'A draper file, or a Seamly2D pattern (.sm2d) together with its measurements (.smis).'),
      h('div', { class: 'dp-row' }, h('label', { class: 'dp-file' }, 'open files', h('input', { type: 'file', multiple: true, id: 'open', onchange: async (e) => { const fs = [...e.target.files]; e.target.value = ''; openTexts(await Promise.all(fs.map(async (x) => ({ name: x.name, text: await x.text() })))); } })), button('load the bodice', loadExample, { id: 'example' })),
      names.length > 0 && h('ul', { class: 'dp-list' }, names.map((n) => h('li', {}, h('div', { class: 'dp-row' }, button(n, () => openTexts([{ name: n, text: saved[n] }])), button('delete', () => { if (!confirm(`Delete "${n}" from this device?`)) return; delete saved[n]; store.set(SAVED, saved); panel(); }))))),
      h('h2', {}, 'Save'), h('div', { class: 'dp-row' }, button('keep on this device', () => { saved[S.pat.name || 'Untitled'] = M.stringify(S.pat); status(store.set(SAVED, saved) ? `Kept as "${S.pat.name}".` : '! This browser would not save it.'); panel(); }, { id: 'keep' }), button('save a file', () => give(M.stringify(S.pat), `${slug(S.pat.name)}.json`, 'application/json'), { id: 'saveFile' }), button('save for Seamly2D', () => { const r = writeSeamly(S.pat); S.say = ['Saved for Seamly2D.', ...r.notes].join('\n'); give(r.text, `${slug(S.pat.name)}.sm2d`, 'application/xml'); panel(); }, { id: 'saveSeamly' }), Object.keys(S.pat.measurements || {}).length > 0 && button('save measurements', () => give(writeMeasurements(S.pat), `${slug(S.pat.name)}.vit`, 'application/xml'))),
      h('h2', {}, 'Edit as text'), h('p', { class: 'dp-note' }, 'Copy the pattern into a chat, have it changed, and paste the answer here.'), h('div', { class: 'dp-row' }, button('copy the pattern', () => copy(M.stringify(S.pat), 'The pattern is copied.'), { id: 'copy' })), field('Pasted pattern', paste), h('div', { class: 'dp-row' }, button('use this text', () => openTexts([{ name: 'the pasted text', text: paste.value }], true), { id: 'usePaste' }))].flat().filter(Boolean);
  },
};
function placeField(o, f, pc, x) {
  const v = f[x.key], es = sewn(pc), box = h('div', { class: `dp-place${S.active === x.key ? ' dp-place--on' : ''}`, 'data-place': x.key }), arm = () => { if (S.active === x.key) return; S.active = x.key; document.querySelectorAll('.dp-place').forEach((n) => n.classList.toggle('dp-place--on', n === box)); };
  box.addEventListener('pointerdown', arm); box.addEventListener('focusin', arm);
  const list = [...es.map((e) => [e.id, edgeName(pc, e)]), ...(x.darts ? (pc.darts || []).map((d) => [`dart:${d.id}`, `the ${M.label(d.id)}`]) : [])];
  box.append(pick(`${x.label}: tap the drawing, or choose`, list, v.dart ? `dart:${v.dart}` : v.edge, (k) => { f[x.key] = k.startsWith('dart:') ? { dart: k.slice(5) } : { edge: k, at: M.round(M.edgeLength(pc, M.edgeOf(pc, k)) / 2, 2) }; panel(); }, `f-${x.key}`));
  if (v.dart) return box; const L = M.round(M.edgeLength(pc, M.edgeOf(pc, v.edge)), 2);
  const n = h('input', { type: 'number', inputmode: 'decimal', step: '0.1', min: 0, max: L, value: v.at, 'aria-label': `${x.label}, cm along the edge`, id: `f-${x.key}-at`, oninput: () => { const k = parseFloat(n.value); if (Number.isFinite(k)) { v.at = Math.max(0, Math.min(L, k)); r.value = v.at; preview(); } } });
  const r = h('input', { type: 'range', min: 0, max: L, step: '0.05', value: v.at, 'aria-label': `${x.label}, along the edge`, oninput: () => { v.at = Number(r.value); n.value = v.at; preview(); } });
  box.append(h('div', { class: 'dp-pair' }, r, n)); return box;
}

/* ------------------------------------------------------------ files */
const slug = (s) => String(s || 'pattern').trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'pattern';
function openTexts(files, asEdit = false) {
  const notes = []; let pat = null, sm = null;
  try {
    for (const f of files) {
      const t = f.text.replace(/^\uFEFF/, '').trim(), fence = /^```\w*\n([\s\S]*?)\n?```$/.exec(t), body = fence ? fence[1] : t;
      if (body.startsWith('{')) pat = M.parse(body);
      else if (/<(smis|vit|smms|vst)[\s>]/.test(body)) { S.measure = readMeasurements(body); notes.push(`Read ${Object.keys(S.measure.values).length} measurements from ${f.name}.`, ...S.measure.notes); } else if (/<pattern[\s>]/.test(body)) sm = { text: body, name: f.name.replace(/\.\w+$/, '') };
      else throw new M.DraperError(`${f.name} is not a draper or Seamly2D file.`);
    }
    if (!sm && !pat && S.waiting && S.measure) sm = S.waiting;
    if (sm) {
      const r = readSeamly(sm.text, { measurements: S.measure || undefined, name: sm.name }); notes.push(...r.notes);
      if (r.missing.length) { S.waiting = sm; notes.unshift(`! ${sm.name} needs measurements it did not come with: ${r.missing.slice(0, 8).join(', ')}${r.missing.length > 8 ? ` and ${r.missing.length - 8} more` : ''}. Open its .smis file now.`); } else S.waiting = null;
      if (Object.keys(r.pattern.pieces).length) pat = r.pattern;
    }
  } catch (e) { notes.unshift(`! ${e.message}`); S.say = notes.join('\n'); status(`! ${e.message.split('\n')[0]}`); panel(); return false; }
  S.say = notes.join('\n'); if (!pat) { panel(); status(notes[0] || ''); return false; }
  if (asEdit) commit(pat, `${pat.name}: read. ${seamsPass(pat)}`); else load(pat, `${pat.name}: open. ${seamsPass(pat)}`); return true;
}
async function loadExample() { try { const r = await fetch(EXAMPLE); if (!r.ok) throw new Error(`the server answered ${r.status}`); openTexts([{ name: 'bodice.json', text: await r.text() }]); } catch (e) { status(`! The example did not load: ${e.message}`); } }
/* Hand a file over: the share sheet on a phone or tablet (which also prints), a download elsewhere. */
function give(data, name, type) {
  const file = new File([data], name, { type }), touch = matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file] }).then(() => status(`${name} is saved.`), (e) => { if (e.name !== 'AbortError') download(file, name); }); return; }
  download(file, name);
}
function download(file, name) { const url = URL.createObjectURL(file), a = h('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000); status(`${name} is saved.`); }
async function copy(text, say) { try { await navigator.clipboard.writeText(text); status(say); } catch { status('! This browser would not copy. Select the text and copy it by hand.'); } }

/* ------------------------------------------------------------ start */
view = new View($('cv'), hooks);
$('undo').addEventListener('click', () => step(S.past, S.next)); $('redo').addEventListener('click', () => step(S.next, S.past)); $('fit').addEventListener('click', () => view.fit());
addEventListener('keydown', (e) => { if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) return; e.preventDefault(); if (e.shiftKey) step(S.next, S.past); else step(S.past, S.next); });
/* What the tests, and nobody else, look through. */
window.__draper = { get pattern() { return S.pat; }, get view() { return view; }, state: S, walk: () => walkAll(S.pat), open: openTexts };
const was = store.get(NOW, null); let ok = false;
if (was) { try { const p = M.parse(was); if (Object.keys(p.pieces).length) { load(p, ''); ok = true; } } catch { status('! The last pattern could not be read again.'); } }
if (!ok) { show(S.pat); panel(); await loadExample(); }
document.documentElement.dataset.ready = '1';
