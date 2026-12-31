/* draper.js — the /draper page: state, undo, the panel. The pattern itself is plain JSON (draper/model.js); everything that
   changes it is a pure operation (draper/ops.js); the canvas and the hands on it are draper/view.js. The open project is S.pr
   (draper/project.js): its block and its steps are kept, and S.pat, what is on the table, is always worked out from them.
   Everything stays in this browser (draper/store.js): nothing is sent anywhere. */
import * as M from './draper/model.js';
import * as G from './draper/geom.js';
import * as O from './draper/ops.js';
import { walkAll, TOLERANCE } from './draper/walk.js';
import { orderText } from './draper/order.js';
import { tiledPdf, layout, PAPER, SQUARE } from './draper/print.js';
import { readSeamly, readMeasurements, writeSeamly, writeMeasurements } from './draper/seamly.js';
import DEMOS from './draper/examples/demos.js';
import { View } from './draper/view.js';
import * as P from './draper/project.js';
import * as T from './draper/steps.js';
import { Store, simCards, keeping, Tabs } from './draper/store.js';
import * as Guard from './draper/guard.js';
import { projectPanel, forgetPictures, shrink, cardsIn } from './draper/page-project.js';
import BODICE from './draper/examples/bodice.js';
import { EXTRA } from './draper/panels.js';
import { exportBlock, review, LABEL, errorCount } from './draper/rules.js';

const NOW = 'draper.current', SAVED = 'draper.saved', PREFS = 'draper.prefs';
const $ = (id) => document.getElementById(id);
/* Every word on the page is set as text, never as markup: names come out of files. */
function h(tag, attrs = {}, ...kids) { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'value' || k === 'checked' || k === 'disabled') e[k] = v; else e.setAttribute(k, v === true ? '' : v); } for (const c of kids.flat()) if (c != null && c !== false) e.append(c); return e; }
const local = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }, drop(k) { try { localStorage.removeItem(k); } catch { /* nothing to drop */ } } };
const cm = (x) => `${x.toFixed(1)} cm`, mm = (x) => `${(Math.abs(x) * 10).toFixed(1)} mm`;

const S = { pr: P.newProject(P.newBlock(M.emptyPattern())), pat: M.emptyPattern(), log: [], next: [], images: new Map(), list: [], simCards: [], incoming: null, news: '', sel: {}, tab: 'check', shut: false, op: 'move-dart', form: {}, active: null, openSeam: null, measure: null, waiting: null, prefs: { paper: 'a4', landscape: false, ...local.get(PREFS, {}) }, drag: null, say: '', ro: false, promised: null, later: {} };
let view, store, tabs;

/* ------------------------------------------------------------ state */
function show(pat) { S.pat = pat; { const c = P.settleChoices(S.pr); if (c) S.pr.choices = c; }   /* what is chosen follows the note steps (draper/project.js) */ view.set({ pat, bad: new Set(walkAll(pat).filter((w) => !w.ok).map((w) => w.id)) }); $('title').textContent = S.pr.draft ? `Block: ${S.pr.block.name}` : S.pr.name || 'Untitled'; $('undo').disabled = !S.log.length; $('redo').disabled = !S.next.length; }
/* The table, worked out from the block and the steps. */
function rebuild() { const t = P.table(S.pr); S.log = t.log; S.next = []; show(t.pattern); }
/* One more step: `done` is what the operation gave, if it has been tried already. */
function act(step, say, done = T.run(S.pat, step)) { if (S.ro) throw new M.DraperError(Guard.READ_ONLY); undoBar(null); P.line(S.pr).push(step); S.log.push({ step, before: S.pat, ok: true, broken: done.report.broken, notes: done.report.notes }); S.next = []; show(done.pattern); keep(); fixSelection(); panel(); if (say !== null) status(say === undefined ? seamsPass() : say); if (say !== null) nudge(); return done.report; }
function undo() { if (readOnly()) return; const l = S.log.pop(); if (!l) return; undoBar(null); S.next.push(P.line(S.pr).pop()); show(l.before); keep(); fixSelection(); panel(); status(''); }
function redo() { if (readOnly()) return; const step = S.next.pop(), next = S.next; if (!step) return; attempt(() => act(step, '')); S.next = next; $('redo').disabled = !next.length; }
/* Run something that may be refused, and say so. */
function attempt(fn) { try { return fn(); } catch (e) { if (!(e instanceof M.DraperError)) throw e; status(`! ${e.message}`); return null; } }

/* ------------------------------------------------------------ the project, and keeping it */
/* Every change is written at once. While one write is under way the next waits, and only the newest state of a project is written. */
const waiting = new Map(); let writing = null, trouble = '';
function keep(pr = S.pr, images = null) {
  if (S.ro && pr.id === S.pr.id) return Promise.resolve();   // a read-only tab writes nothing of the project it shows
  if (!P.untouched(pr)) hold();
  const w = waiting.get(pr.id) || { pr, images: new Map() }; w.pr = pr; if (images) for (const [k, v] of images) w.images.set(k, v); waiting.set(pr.id, w);
  writing ||= (async () => { while (waiting.size) { const [id, job] = waiting.entries().next().value; waiting.delete(id); try { await store.put(job.pr, job.images); trouble = ''; } catch (e) { trouble = `! This browser did not keep the last change (${e && e.name === 'QuotaExceededError' ? 'it is out of space' : 'it gave no reason'}). Save a project file now.`; status(trouble); } } writing = null; const k = $('kept'); if (k) k.textContent = page.keptLine(); })();
  return writing;
}
/* Ask the browser, once, to keep what is stored: when there is something of the user's to lose. */
let held = false;
function hold() { if (held) return; held = true; keeping.ask().then(async (yes) => { S.promised = yes === null ? await keeping.promised() : yes; const k = $('kept'); if (k) k.textContent = page.keptLine(); }); }
/* Read-only: the same project is open in another tab (draper/store.js, Tabs). S.ro is false, 'held' or 'freed'. */
function readOnly() { if (S.ro) status(Guard.READ_ONLY); return !!S.ro; }
function roBar() {
  let b = $('readOnly'); if (!b) { b = h('div', { class: 'dp-ro', id: 'readOnly', role: 'status' }); $('stage').append(b); } b.hidden = !S.ro; document.documentElement.toggleAttribute('data-read-only', !!S.ro); if (!S.ro) return;
  b.replaceChildren(...[h('p', {}, S.ro === 'freed' ? Guard.FREED : Guard.READ_ONLY), S.ro === 'freed' && button('take over editing', page.takeOver, { go: true, id: 'takeOver' })].filter(Boolean));
}
/* The last project file of a project, and whether it is time for another (draper/guard.js). */
const stamp = (pr) => { let k = 5381; for (const c of JSON.stringify(pr)) k = ((k * 33) ^ c.charCodeAt(0)) >>> 0; return k.toString(36); };   // only to say whether a file is out of date
const factsOf = (pr) => Guard.facts(pr, stamp(pr), Date.now()), fileOf = (pr) => (S.prefs.out || {})[pr.id] || null;
const askNow = () => (S.ro || !store.lasting ? '' : Guard.ask(fileOf(S.pr), factsOf(S.pr), S.later[S.pr.id]));
/* Said once on the status line when it becomes time; the project panel keeps saying it until a file is saved or it is put off. */
let nudged = '';
function nudge() { const why = askNow(), key = why && S.pr.id; if (key && nudged !== key) status(`${$('status').textContent} ${why} Save a project file under project.`.trim()); nudged = key || ''; }
const relist = async () => { S.list = (await store.all()).sort((a, b) => a.name.localeCompare(b.name)); };
/* Put a project on the table. */
async function open(pr, images = new Map(), say = '') {
  if (writing) await writing; forgetPictures(); const mine = await tabs.claim(pr.id); Object.assign(S, { pr, images, sel: {}, form: {}, openSeam: null, active: null, incoming: null, news: '', ro: mine ? false : 'held' }); undoBar(null); rebuild(); view.set({ sel: S.sel, ghost: null, marks: [], focusSeam: null }); view.fit(); if (mine) await store.last(pr.id).catch(() => {}); await relist(); roBar(); panel(); status(mine ? say : ''); nudged = ''; if (mine) { if (!P.untouched(pr)) hold(); nudge(); }
}
async function makeWay() { const old = S.pr; if (S.ro || !P.untouched(old)) return; if (writing) await writing; await store.remove(old.id).catch(() => {}); }
/* A new design on a pattern that came from outside: the pattern is its block. An example nobody has touched makes way for it. */
async function start(pattern, say) { const pr = P.newProject(P.newBlock(pattern)); await makeWay(); await keep(pr); await open(pr, new Map(), say); }
const page = {
  top() { panel(); $('body').scrollTop = 0; },
  typed() { $('title').textContent = S.pr.draft ? `Block: ${S.pr.block.name}` : S.pr.name; }, keep: () => keep(), panel: () => panel(), copy: (t, say) => copy(t, say),
  keptLine() { if (trouble) return trouble; if (!store.lasting) return '! This browser keeps nothing after the page closes. Save a project file.'; return `${S.ro ? 'Kept on this device by the tab that is editing it.' : 'Kept on this device after every change.'} ${Guard.keptWords(S.promised)}\n${page.fileLine(S.pr)}`; },
  fileLine: (pr) => Guard.exportedLine(fileOf(pr), factsOf(pr.id === S.pr.id ? S.pr : pr)),
  ask: () => askNow(), later() { S.later[S.pr.id] = factsOf(S.pr); panel(); },
  get readOnly() { return S.ro; },
  /* The tab that had the project has gone: read it again from the device, since it may have changed, and edit it here. */
  async takeOver() { const id = S.pr.id, pr = await store.get(id).catch(() => null), bad = pr ? P.validate(pr) : ['it is no longer on this device']; if (bad.length) { status(`! This project cannot be read: ${bad[0]}`); return; } await open(pr, await store.images(id), `${pr.name}: read again from this device. This tab can change it now.`); },
  async exportProject() { if (writing) await writing; attempt(() => { const text = P.write(S.pr, S.images); give(text, `${slug(S.pr.name)}${P.SUFFIX}`, 'application/json'); S.prefs.out = { ...S.prefs.out, [S.pr.id]: Guard.record(factsOf(S.pr)) }; local.set(PREFS, S.prefs); delete S.later[S.pr.id]; nudged = ''; }); panel(); },
  async openFiles(files) { await openTexts(await Promise.all(files.map(async (x) => ({ name: x.name, text: await x.text() })))); },
  async take(got) {
    if (await tabs.busy(got.project.id) || (S.ro && got.project.id === S.pr.id)) { status(`! ${got.project.name} is open in another tab. The file was not read. Close that tab, or open the file there.`); return panel(); }
    const here = await store.get(got.project.id); if (!here) { await makeWay(); await keep(got.project, got.images); return open(got.project, got.images, `${got.project.name}: open. ${seamsPass(P.table(got.project).pattern)}`); }
    let same = false; try { same = P.write(here, await store.images(here.id)) === P.write(got.project, got.images); } catch { /* the one here is not whole */ } if (same) return open(here, got.images, `${here.name}: open. It was already on this device.`);
    S.incoming = got; S.tab = 'project'; return page.top();
  },
  async settle(how) { const got = S.incoming; S.incoming = null; if (!how) return panel(); if (how === 'both') { got.project.id = P.newId(); got.project.name += ' (2)'; } else { waiting.delete(got.project.id); await store.remove(got.project.id); } await keep(got.project, got.images); return open(got.project, got.images, `${got.project.name}: open.`); },
  async openStored(id) { if (writing) await writing; const pr = await store.get(id), bad = P.validate(pr); if (bad.length) { status(`! This project cannot be read: ${bad[0]}`); return; } await open(pr, await store.images(id), `${pr.name}: open.`); },
  async remove(p) { if (await tabs.busy(p.id) || (S.ro && p.id === S.pr.id)) { status(`! ${p.name} is open in another tab. Close that tab first.`); return; } if (!confirm(`Delete "${p.name}" from this device? A project file you saved is not touched.`)) return; if (writing) await writing; waiting.delete(p.id); await store.remove(p.id); await relist(); delete (S.prefs.out || {})[p.id]; local.set(PREFS, S.prefs); if (p.id !== S.pr.id) { panel(); return; } if (S.list.length) await page.openStored(S.list[0].id); else { await start(M.parse(BODICE), ''); } },
  async another() { const pr = P.newProject(S.pr.block, `${S.pr.block.name}, design ${S.list.filter((p) => p.block.id === S.pr.block.id).length + 1}`); await keep(pr); await open(pr, new Map(), 'A new design on the same block.'); },
  async addPictures(files) { if (readOnly()) return; const got = new Map(); for (const f of files) { try { const { bytes, ...image } = await shrink(f), id = P.newId('r'); S.pr.references.push({ id, name: f.name.replace(/\.\w+$/, '') || 'Picture', text: '', image }); got.set(id, bytes); S.images.set(id, bytes); } catch { status(`! ${f.name} is not a picture this browser can read.`); } } keep(S.pr, got); panel(); },
  async dropReference(r) { if (readOnly()) return; S.pr.references = S.pr.references.filter((x) => x !== r); S.images.delete(r.id); await keep(); await store.dropImage(S.pr.id, r.id).catch(() => {}); panel(); },
  doSteps(text) { attempt(() => { const steps = T.parse(text); if (!steps.length) throw new M.DraperError('There is no step in that text.'); let n = 0; try { for (const s of steps) { act(s, null); n++; } status(`${n} step${n > 1 ? 's' : ''} done. ${seamsPass()}`); nudge(); } catch (e) { if (!(e instanceof M.DraperError)) throw e; status(`! Step ${n + 1} of ${steps.length} was not done: ${e.message}${n ? ` The ${n} before it ${n > 1 ? 'were' : 'was'}.` : ''}`); } }); },
  /* the block */
  correctBlock(from) { if (readOnly()) return; S.news = ''; P.beginCorrection(S.pr); if (from) S.pr.draft.steps.push({ op: 'replace', pattern: M.clone(from) }); rebuild(); fixSelection(); view.fit(); keep(); panel(); status('This is the block. Correct it, then finish under project.'); },
  leaveBlock() { if (readOnly()) return; P.dropCorrection(S.pr); rebuild(); fixSelection(); view.fit(); keep(); panel(); status('The block is as it was.'); },
  async finishBlock() {
    if (readOnly()) return; const was = S.pr.block, mine = attempt(() => P.finishCorrection(S.pr)); if (!mine) return; S.pr.block = was; const say = [`${mine.name} is now version ${mine.version}.`], give1 = (pr) => { const k = P.rebase(pr, mine); say.push(`${pr.name}: ${k.ok ? `made again, ${pr.steps.length} step${pr.steps.length === 1 ? '' : 's'}, nothing broken.` : `made again.\n  ! ${k.lines.join('\n  ! ')}`}`); };
    give1(S.pr); await keep(); for (const p of await store.all()) if (p.id !== S.pr.id && p.block.id === mine.id && p.block.version < mine.version) { if (await tabs.busy(p.id)) { say.push(`${p.name}: open in another tab, left on version ${p.block.version}. Use version ${mine.version} there.`); continue; } give1(p); await keep(p); }
    rebuild(); fixSelection(); view.fit(); await relist(); S.news = say.join('\n'); page.top(); status(seamsPass());
  },
  async useBlock(block) { if (readOnly()) return; const k = P.rebase(S.pr, block); rebuild(); fixSelection(); await keep(); S.news = k.ok ? 'Made again on the newer block, nothing broken.' : `! ${k.lines.join('\n! ')}`; page.top(); },
};
function fixSelection() { const pc = S.pat.pieces[S.sel.piece]; if (!pc) S.sel = {}; else { if (S.sel.edge && !pc.edges.some((e) => e.id === S.sel.edge)) delete S.sel.edge; if (S.sel.point && !pc.points[S.sel.point]) delete S.sel.point; } if (S.openSeam && !S.pat.seams.some((s) => s.id === S.openSeam)) S.openSeam = null; view.set({ sel: S.sel, focusSeam: S.openSeam }); }
function status(t) { $('status').textContent = t || ''; }
const seamsPass = (pat = S.pat) => { const w = walkAll(pat), bad = w.filter((x) => !x.ok); return !w.length ? 'No seams are paired yet.' : bad.length ? `! ${bad.length} of ${w.length} seams do not match.` : `All ${w.length} seams match.`; };

/* ------------------------------------------------------------ the hands on the canvas */
const hooks = {
  canEdit: () => !S.ro,
  dragStart(d) { S.drag = S.pat; S.pat = view.pat = M.clone(S.pat); S.sel = d.kind === 'point' ? { piece: d.piece, point: d.point } : { piece: d.piece, edge: d.edge }; view.set({ sel: S.sel, ghost: null }); },
  holdReady(d) {
    if (d.kind === 'point' && !pullable(S.pat.pieces[d.piece], d.point).length) { status(`No edge at ${M.label(d.point)} can take a curve.`); return false; }
    status('Pull a curve handle out.'); return true;
  },
  dragTo(d, to) {
    if (d.pull) S.pat = view.pat = M.clone(S.drag); const pc = S.pat.pieces[d.piece]; let at;
    if (d.pull) {
      if (!d.root) d.root = d.from.slice(); if (!d.step) d.step = pullFrom(pc, d, to); const e = M.edgeOf(pc, d.step.edge); if (d.step.op === 'pull-handle') O.pullHandleTo(pc, e, d.step.end, to); else O.moveHandleTo(e, d.step.i, to); d.tip = to; S.sel = { piece: d.piece, edge: e.id }; view.sel = S.sel; at = [`${M.label(e.id)} ${M.edgeLength(pc, e).toFixed(1)}`];
    } else if (d.kind === 'point') { O.movePointTo(pc, d.point, to); at = pc.edges.filter((e) => e.from === d.point || e.to === d.point).map((e) => `${M.label(e.id)} ${M.edgeLength(pc, e).toFixed(1)}`); const da = (pc.darts || []).filter((k) => k.apex === d.point).map((k) => { const f = M.dartInfo(pc, k); return `legs ${f.legFrom.toFixed(1)} / ${f.legTo.toFixed(1)}`; }); at.push(...da); } else { const e = M.edgeOf(pc, d.edge); O.moveHandleTo(e, d.i, to); at = [`${M.label(e.id)} ${M.edgeLength(pc, e).toFixed(1)}`]; }
    d.to = to; const w = walkAll(S.pat), bad = w.filter((x) => !x.ok); view.bad = new Set(bad.map((x) => x.id)); status(`${at.join(', ')} cm${bad.length ? `. ! ${bad.map((x) => `${M.label(x.id)} ${x.lengthOk ? 'notches' : mm(x.mismatch)}`).join(', ')} out` : ''}`);
  },
  dragEnd(d, cancelled) {
    const was = S.drag; S.drag = null; if (!was) return; S.pat = view.pat = was; if (cancelled || !d.to) { if (d.moved) show(was); return; }
    const to = d.to.map((x) => M.round(x)), step = d.pull ? { op: d.step.op, piece: d.piece, ...d.step, to } : d.kind === 'point' ? { op: 'move-point', piece: d.piece, point: d.point, to } : { op: 'move-handle', piece: d.piece, edge: d.edge, i: d.i, to };
    if (!attempt(() => act(step))) show(was);
  },
  tapThrice(d) {
    const pc = S.pat.pieces[d.piece], dart = d.kind === 'point' && (pc.darts || []).some((k) => { const m = M.edgeOf(pc, k.edge); return [k.apex, m.from, m.to].includes(d.point); });
    const what = d.kind === 'handle' ? (d.i % 3 === 2 ? `A joint in ${M.label(d.edge)} is deleted.` : `A handle of ${M.label(d.edge)} is deleted.`) : dart ? null : `${M.label(d.point)} is deleted.`;
    try {
      const report = act(d.kind === 'handle' ? { op: 'delete-handle', piece: d.piece, edge: d.edge, i: d.i } : { op: 'delete-point', piece: d.piece, point: d.point }, '');
      S.sel = { piece: d.piece, ...(report.edge ? { edge: report.edge } : {}) }; view.set({ sel: S.sel });
      undoBar([(what && what[0].toUpperCase() + what.slice(1)) || `The ${report.darts.map(M.label).join(' and the ')} is closed.`, ...(report.broken.length ? [`! This broke:`, ...report.broken.map((b) => `${M.label(b.seam)}: ${b.what}`)] : [seamsPass()]), ...report.notes]);
    } catch (e) { if (!(e instanceof M.DraperError)) throw e; status(`! Not deleted. ${e.message}`); }
  },
  /* two taps on an edge: a corner there */
  tapTwice(t) {
    try { const report = act({ op: 'add-point', piece: t.piece, at: { edge: t.edge, at: M.round(t.at, 2) } }, ''); S.sel = { piece: t.piece, point: report.point }; view.set({ sel: S.sel }); status(`A corner is added on ${M.label(t.edge)}. Drag it to move it. Tap it three times to delete it.`); }
    catch (e) { if (!(e instanceof M.DraperError)) throw e; status(`! No corner added. ${e.message}`); }
  },
  tapPoint(d) { if (d.kind !== 'point') return; if (pickPlace({ piece: d.piece, xy: S.pat.pieces[d.piece].points[d.point], point: d.point })) return; S.sel = { piece: d.piece, point: d.point }; const q = S.pat.pieces[d.piece].points[d.point]; view.set({ sel: S.sel }); status(`${M.label(d.point)}: ${q[0].toFixed(2)}, ${q[1].toFixed(2)}`); syncPiece(); },
  tap(t) {
    if (t.piece && pickPlace(t)) return true;
    S.sel = t.piece ? { piece: t.piece, ...(t.edge ? { edge: t.edge } : {}) } : {}; view.set({ sel: S.sel });
    if (t.edge) { const pc = S.pat.pieces[t.piece]; status(`${M.pieceName(S.pat, t.piece)}, ${M.label(t.edge)}: ${cm(M.edgeLength(pc, M.edgeOf(pc, t.edge)))}, allowance ${cm(M.allowanceOf(pc, M.edgeOf(pc, t.edge)))}`); } else status(t.piece ? M.pieceName(S.pat, t.piece) : '');
    syncPiece();
  },
};

/* The edges at a corner that can take a curve, each with the direction it leaves the corner in. */
function pullable(pc, point) { return pc.edges.flatMap((e) => (M.isMouth(pc, e.id) || M.foldEdges(pc).includes(e.id) ? [] : [...(e.from === point ? [{ edge: e.id, end: 'from', dir: G.chainAt(M.edgeChain(pc, e), 0).tangent }] : []), ...(e.to === point ? [{ edge: e.id, end: 'to', dir: G.mul(G.chainAt(M.edgeChain(pc, e), 1e9).tangent, -1) }] : [])])); }
/* Pulling from a corner or a joint works on the edge that leaves it nearest to the way the pencil went. */
function pullFrom(pc, d, to) {
  const v = G.unit(G.sub(to, d.root)), near = (list) => list.reduce((a, b) => (G.dot(b.dir, v) > G.dot(a.dir, v) ? b : a));
  if (d.kind === 'point') { const { edge, end } = near(pullable(pc, d.point)); return { op: 'pull-handle', edge, end }; }
  const c = M.edgeOf(pc, d.edge).curve; return { op: 'move-handle', edge: d.edge, i: near([d.i - 1, d.i + 1].map((i) => ({ i, dir: G.unit(G.sub(c[i], c[d.i])) }))).i };
}
/* What the pencil just deleted, and the way back. It stays until the next change or until it is closed. */
function undoBar(lines) { const b = $('undoBar'); b.hidden = !lines; if (!lines) return; b.replaceChildren(h('p', {}, lines.join('\n')), h('div', { class: 'dp-row' }, button('undo', undo, { go: true, id: 'barUndo' }), button('close', () => undoBar(null), { id: 'barClose' }))); status(''); }

/* ------------------------------------------------------------ the operations, as forms */
const place = (key, label, o = {}) => ({ kind: 'place', key, label, ...o }), num = (key, label, value, o = {}) => ({ kind: 'num', key, label, value, step: 0.1, ...o });
const OPS = [
  { id: 'move-dart', name: 'Move a dart', needs: 'dart', help: 'Slash to the dart point and pivot: the dart closes and opens at the new place. No seam changes length.', fields: [{ kind: 'dart' }, place('to', 'New place'), num('share', 'Share of the dart to move, %', 100, { min: 5, max: 100, step: 5 }), num('backOff', 'Stop short of the old point, cm', 0, { min: 0, max: 8, step: 0.5 })], args: (f) => ({ piece: f.piece, dart: f.dart, to: f.to, ...(f.share !== 100 ? { fraction: f.share / 100 } : {}), ...(f.backOff ? { backOff: f.backOff } : {}) }) },
  { id: 'pivot', name: 'Slash and pivot', help: 'Cut from the opening to the hinge and turn one side about the hinge.', fields: [place('open', 'Opens at'), place('hinge', 'Hinge at'), num('opening', 'Opening, cm', 3, { min: 0.1, max: 40, step: 0.5 })], join: ['open', 'hinge'], args: (f) => ({ piece: f.piece, open: f.open, hinge: f.hinge, opening: f.opening }) },
  { id: 'slash-spread', name: 'Slash and spread', help: 'Cut right across and move the two sides apart, parallel. A negative amount overlaps them.', fields: [place('from', 'Cut from'), place('to', 'Cut to'), num('amount', 'Spread, cm', 2, { min: -20, max: 60, step: 0.5 })], join: ['from', 'to'], args: (f) => ({ piece: f.piece, from: f.from, to: f.to, amount: f.amount }) },
  { id: 'open-dart', name: 'Add a dart', help: 'Take the width out of an edge. The edge gets that much shorter when sewn.', fields: [place('at', 'On the edge'), { kind: 'xy', key: 'apex', label: 'Dart point' }, num('width', 'Width, cm', 2, { min: 0.2, max: 15, step: 0.1 })], args: (f) => ({ piece: f.piece, at: f.at, apex: f.apex, width: f.width }) },
  { id: 'close-dart', name: 'Let out a dart', needs: 'dart', help: 'Remove the dart. Its width goes back into the edge.', fields: [{ kind: 'dart' }], args: (f) => ({ piece: f.piece, dart: f.dart }) },
  { id: 'true-dart', name: 'True a dart', needs: 'dart', help: 'Make the two legs the same length.', fields: [{ kind: 'dart' }], args: (f) => ({ piece: f.piece, dart: f.dart }) },
  { id: 'split', name: 'Split a piece', help: 'Cut the piece in two along a line. The cut becomes a seam. A cut that ends in a dart takes the dart into the seam.', fields: [place('from', 'From', { darts: true }), place('to', 'To', { darts: true })], join: ['from', 'to'], args: (f) => ({ piece: f.piece, from: f.from, to: f.to }) },
  { id: 'merge', name: 'Merge two pieces', needs: 'seam', help: 'Lay two pieces together along their seam and make them one. A piece sewn to its own mirror image goes on the fold.', fields: [{ kind: 'seam' }], args: (f) => ({ seam: f.seam }) },
  { id: 'true-seam', name: 'True a seam', needs: 'seam', help: 'Match the two sides in length, and smooth the edges that run across the seam at its ends.', fields: [{ kind: 'seam' }, { kind: 'choice', key: 'match', label: 'Keep the length of', options: [['a', 'side a'], ['b', 'side b'], ['average', 'neither: meet half-way']] }, { kind: 'choice', key: 'at', label: 'Change the other side at its', options: [['end', 'end'], ['start', 'start']] }], args: (f) => ({ seam: f.seam, match: f.match, at: f.at }) },
  { id: 'allowance', name: 'Seam allowance', help: 'Set the allowance on one edge, or on the whole piece.', fields: [{ kind: 'edge' }, num('width', 'Allowance, cm', 1, { min: 0, max: 10, step: 0.1 })], args: (f) => ({ piece: f.piece, ...(f.edge ? { edge: f.edge } : {}), width: f.width }) },
  { id: 'curve', name: 'Curve or straighten an edge', help: 'A straight edge gets two handles. A curved one goes straight.', fields: [{ kind: 'edge', one: true }], args: (f) => ({ piece: f.piece, edge: f.edge }) },
];
const stepOf = (o, f) => M.clone({ op: o.id, ...o.args(f) });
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
  const works = (x, y) => { try { T.run(S.pat, stepOf(o, { ...f, [a]: x, [b]: y })); return true; } catch { return false; } };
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
    const step = stepOf(o, f); trial = { step, ...T.run(S.pat, step) }; const r = trial.report;
    ghost = r.changed.map((id) => O.cutLine(trial.pattern.pieces[id], 0.03).map((q) => G.add(q, trial.pattern.pieces[id].place || [0, 0])));
    text = [r.broken.length ? '! Seams that would no longer match:' : `Every seam that matched still matches (within ${TOLERANCE * 10} mm).`, ...r.broken.map((b) => `${M.label(b.seam)}: ${b.what}`), ...(r.opening ? [`Opens ${cm(r.opening)}.`] : []), ...r.notes].join('\n');
  } catch (e) { if (!(e instanceof M.DraperError)) throw e; text = `! ${e.message}`; }
  if (out) out.textContent = text; if (go) go.disabled = !trial; view.set({ ghost, marks });
}

/* ------------------------------------------------------------ the panel */
const TABS = [['check', 'check'], ['change', 'change'], ['order', 'order'], ['print', 'print'], ['project', 'project'], ['file', 'file'], ...EXTRA.map((x) => [x.id, x.title])];
function panel() {
  if (S.quiet) return;   // a field that closes because something else was tapped must not take that something away
  $('tabs').replaceChildren(...TABS.map(([id, t]) => h('button', { type: 'button', class: 'dp-tab', role: 'tab', id: `tab-${id}`, 'aria-selected': String(S.tab === id && !S.shut), 'aria-controls': 'body', onclick: () => { if (S.tab === id) S.shut = !S.shut; else { S.tab = id; S.shut = false; S.active = null; } $('app').classList.toggle('dp-app--shut', S.shut); $('body').scrollTop = 0; panel(); } }, t)));
  const top = $('body').scrollTop; $('body').replaceChildren(...PANELS[S.tab]()); $('body').scrollTop = top;
  if (S.tab === 'change') preview(); else view.set({ ghost: null, marks: [] }); view.set({ focusSeam: S.tab === 'check' ? S.openSeam : null });
  errBar();
}
/* The toolbar's count of what blocks export (draper/rules.js). It is there at zero too, in words, and opens the review tab. */
function errBar() {
  const b = $('errCount'); if (!b) return; let n = 0; try { n = exportBlock(S.pat, S.pr).count; } catch (e) { if (!(e instanceof M.DraperError)) throw e; }
  b.textContent = errorCount(n); b.dataset.n = String(n); b.classList.toggle('dp-count--some', n > 0); b.setAttribute('aria-label', n ? `${errorCount(n)}: ${LABEL.error.toLowerCase()}. Open the review.` : 'No errors. Nothing blocks export.');
}
const opt = (v, t, now) => h('option', { value: v, selected: v === now }, t);
const field = (label, ...kids) => h('label', { class: 'dp-field' }, h('span', {}, label), ...kids);
const pick = (label, list, now, on, id) => field(label, h('select', { id, onchange: (e) => on(e.target.value) }, list.map(([v, t]) => opt(v, t, now))));
const button = (t, on, o = {}) => h('button', { type: 'button', class: `dp-btn${o.go ? ' dp-btn--go' : ''}`, id: o.id, disabled: o.off, 'aria-describedby': o.describedby, onclick: on }, t);
const edgeName = (pc, e) => `${M.label(e.id)}, ${cm(M.edgeLength(pc, e))}`;

const PANELS = {
  check() {
    const w = walkAll(S.pat), v = M.validate(S.pat), out = [h('h2', {}, 'Seam walk'), h('p', { class: 'dp-note', id: 'walkSummary' }, `${seamsPass()} The limit is ${TOLERANCE * 10} mm.`)];
    out.push(h('ul', { class: 'dp-list', id: 'seams' }, w.map((x) => {
      const s = M.seamOf(S.pat, x.id), open = S.openSeam === x.id, side = (r) => (Array.isArray(r) ? r.map((k) => `${M.pieceName(S.pat, k.piece)} ${k.edges.map(M.label).join(' + ')}`).join(', ') : 'its own mirror image');
      return h('li', { 'data-seam': x.id }, h('button', { type: 'button', class: 'dp-seam', 'aria-expanded': String(open), onclick: () => { S.openSeam = open ? null : x.id; panel(); } }, h('span', {}, M.seamName(s)), h('span', {}, x.ok ? (Math.abs(x.mismatch) < 0.005 ? 'matches' : `matches, ${mm(x.mismatch)}`) : x.mismatch === null ? '! error' : x.lengthOk ? '! notches' : `! ${mm(x.mismatch)} out`), x.lengthA !== null && h('small', {}, `a ${x.lengthA.toFixed(2)}, b ${x.lengthB.toFixed(2)} cm${x.ease ? `, ease ${x.ease} cm` : ''}`)),
        open && h('div', {}, h('p', { class: 'dp-note' }, `a: ${side(s.a)}. b: ${side(s.b)}.`), x.notches.map((n) => h('p', { class: 'dp-note' }, n.off === null ? `Match point ${n.a} / ${n.b}: one is missing.` : `Match point ${n.a} / ${n.b}: at ${n.posA.toFixed(2)} and ${n.posB.toFixed(2)} cm, ${n.ok ? 'in line' : `! ${mm(n.off)} apart`}.`)), !x.ok && h('p', { class: 'dp-say' }, x.problems.join('\n')),
          h('div', { class: 'dp-row' }, s.b !== 'mirror' && button('true it', () => { S.tab = 'change'; S.op = 'true-seam'; S.form['true-seam'] = { seam: x.id }; panel(); }), s.b !== 'mirror' && button('swap ends', () => { attempt(() => act({ op: 'swap-ends', seam: x.id })); }), button('unpair', () => attempt(() => act({ op: 'unpair', seam: x.id }, `${M.label(x.id)} is no longer paired.`))))));
    })));
    if (v.warnings.length) out.push(h('h2', {}, 'To look at'), h('ul', { class: 'dp-revs', id: 'checkWarnings' }, v.warnings.map((t) => h('li', { class: 'dp-rev dp-rev--warn', 'data-level': 'warning' }, h('span', { class: 'dp-tag dp-tag--check' }, LABEL.warning), h('p', { class: 'dp-rev-plain' }, t)))));
    const all = Object.entries(S.pat.pieces).flatMap(([id, pc]) => sewn(pc).map((e) => [`${id}/${e.id}`, `${M.pieceName(S.pat, id)}: ${edgeName(pc, e)}`])); if (!all.length) return out;
    const f = (S.form.pair ||= {}); if (!all.some((k) => k[0] === f.a)) f.a = all[0][0]; if (f.b !== 'mirror' && !all.some((k) => k[0] === f.b)) f.b = all[Math.min(1, all.length - 1)][0]; const cut = (k) => { const i = k.indexOf('/'); return { piece: k.slice(0, i), edge: k.slice(i + 1) }; };
    out.push(h('h2', {}, 'Pair two edges'), pick('Side a', all, f.a, (x) => { f.a = x; }, 'pairA'), pick('Side b', [['mirror', 'its own mirror image'], ...all], f.b, (x) => { f.b = x; }, 'pairB'), field('Ease in side b, cm', h('input', { type: 'number', step: '0.1', inputmode: 'decimal', value: f.ease || 0, id: 'pairEase', onchange: (e) => { f.ease = Number(e.target.value) || 0; } })), h('div', { class: 'dp-row' }, button('pair them', () => { attempt(() => { const step = { op: 'pair', a: cut(f.a), b: f.b === 'mirror' ? 'mirror' : cut(f.b), ...(f.ease ? { ease: f.ease } : {}) }, done = T.run(S.pat, step); S.openSeam = done.report.seam; act(step, undefined, done); }); }, { id: 'pairGo' })));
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
    out.push(h('p', { class: 'dp-say', id: 'trial', role: 'status' }), h('div', { class: 'dp-row dp-row--foot' }, button('apply', () => { if (!trial) return; const { step, pattern, report } = trial; S.active = null; if (readOnly()) return; for (const k of o.fields) if (k.kind === 'place' || k.kind === 'xy') delete f[k.key]; act(step, `${o.name}: done. ${seamsPass(pattern)}`, { pattern, report }); if (report.changed.length) { S.sel = { piece: report.changed[0] }; view.set({ sel: S.sel }); } }, { go: true, id: 'apply' })));
    return out;
  },
  order() { const t = orderText(S.pat); return [h('pre', { class: 'dp-order', id: 'orderText' }, t), h('div', { class: 'dp-row' }, button('copy the steps', () => copy(t, 'The steps are copied.')))]; },
  print() {
    const P = S.prefs, ids = Object.keys(S.pat.pieces), off = (S.form.printOff ||= {}), save = () => { local.set(PREFS, P); panel(); }, on = ids.filter((i) => !off[i]); let L = null, why = '';
    try { L = layout(S.pat, { ...P, pieces: on }); } catch (e) { if (!(e instanceof M.DraperError)) throw e; why = e.message; }
    const held = exportBlock(S.pat, S.pr);   // hard errors (draper/rules.js) hold the PDF until they are put right
    return [pick('Paper', Object.entries(PAPER).map(([k, v]) => [k, v.name]), P.paper, (x) => { P.paper = x; save(); }, 'paper'), h('label', { class: 'dp-check' }, h('input', { type: 'checkbox', checked: P.landscape, id: 'landscape', onchange: (e) => { P.landscape = e.target.checked; save(); } }), 'Pages sideways'),
      ids.map((i) => h('label', { class: 'dp-check' }, h('input', { type: 'checkbox', checked: !off[i], onchange: (e) => { off[i] = !e.target.checked; panel(); } }), M.pieceName(S.pat, i))),
      h('p', { class: 'dp-say', id: 'pages' }, L ? `${L.pages.length} page${L.pages.length > 1 ? 's' : ''}: ${L.rows} row${L.rows > 1 ? 's' : ''} by ${L.cols} column${L.cols > 1 ? 's' : ''}.\nPrint at 100 %, with "scale to fit" off. The ${SQUARE} cm square on page A1 must measure ${SQUARE} cm.` : `! ${why}`),
      held.blocked && h('div', { class: 'dp-say dp-say--bad', id: 'held' }, h('p', { class: 'dp-held-why', id: 'heldWhy' }, `The PDF cannot be made: ${errorCount(held.count)}.`), h('ul', { class: 'dp-revs', id: 'heldList' }, held.reasons.map((x) => h('li', { class: 'dp-rev dp-rev--bad', 'data-code': x.code, 'data-level': 'error' }, h('span', { class: 'dp-tag dp-tag--block' }, LABEL.error), h('p', { class: 'dp-rev-plain' }, x.text))))), held.blocked && h('div', { class: 'dp-row' }, button('see them under review', () => { S.tab = 'review'; panel(); }, { id: 'toReview' })),
      h('div', { class: 'dp-row' }, button('make the PDF', () => { const { bytes } = tiledPdf(S.pat, { ...P, pieces: on }); give(bytes, `${slug(S.pat.name)}-${P.paper}.pdf`, 'application/pdf'); }, { go: true, id: 'makePdf', off: !L || held.blocked, describedby: held.blocked ? 'heldWhy' : undefined }))].flat();
  },
  project: () => projectPanel({ S, h, button, field, pick, page }),
  file() {
    const paste = h('textarea', { id: 'paste', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', placeholder: '{ "format": "draper", … }' });
    return [field('Name of the pattern', h('input', { type: 'text', value: S.pat.name || '', id: 'name', onchange: (e) => { if (readOnly()) { panel(); return; } S.quiet = true; act({ op: 'rename', name: e.target.value.trim() || 'Untitled' }, ''); S.quiet = false; } })), S.say && h('p', { class: 'dp-say', id: 'fileSay' }, S.say),
      h('h2', {}, 'Open'), h('p', { class: 'dp-note' }, 'A draper pattern or project, a fabric card, or a Seamly2D pattern (.sm2d) together with its measurements (.smis). A pattern starts a new project, and the one that is open is kept.'),
      h('div', { class: 'dp-row' }, h('label', { class: 'dp-file' }, 'open files', h('input', { type: 'file', multiple: true, id: 'open', onchange: async (e) => { const fs = [...e.target.files]; e.target.value = ''; openTexts(await Promise.all(fs.map(async (x) => ({ name: x.name, text: await x.text() })))); } })), button('load the bodice', loadExample, { id: 'example' }), DEMOS.map((d, i) => button(`load demo ${'AB'[i]}`, () => page.take(P.read(JSON.stringify(d))), { id: `demo${'AB'[i]}` }))), h('p', { class: 'dp-note' }, 'The two demos are invented garments on PLACEHOLDER measurements.'),
      h('h2', {}, 'Save this pattern'), h('div', { class: 'dp-row' }, button('save a file', () => give(M.stringify(S.pat), `${slug(S.pat.name)}.json`, 'application/json'), { id: 'saveFile' }), button('save for Seamly2D', () => { const r = writeSeamly(S.pat); S.say = ['Saved for Seamly2D.', ...r.notes].join('\n'); give(r.text, `${slug(S.pat.name)}.sm2d`, 'application/xml'); panel(); }, { id: 'saveSeamly' }), Object.keys(S.pat.measurements || {}).length > 0 && button('save measurements', () => give(writeMeasurements(S.pat), `${slug(S.pat.name)}.vit`, 'application/xml'))),
      h('h2', {}, 'Edit as text'), h('p', { class: 'dp-note' }, 'Copy the pattern into a chat, have it changed, and paste the answer here.'), h('div', { class: 'dp-row' }, button('copy the pattern', () => copy(M.stringify(S.pat), 'The pattern is copied.'), { id: 'copy' })), field('Pasted pattern', paste), h('div', { class: 'dp-row' }, button('use this text', () => openTexts([{ name: 'the pasted text', text: paste.value }], true), { id: 'usePaste' }))].flat().filter(Boolean);
  },
};
/* The panels of draper/panels.js: each is { id, title, panel(ctx) } and gets the page's own tools. */
const ctx = { S, h, button, field, pick, opt, page, act: (...a) => (readOnly() ? null : act(...a)), attempt, status, panel: () => panel(), give: (...a) => give(...a), copy: (...a) => copy(...a), download: (...a) => download(...a), slug: (...a) => slug(...a), local, cm, mm, view: () => view, store: () => store, open: (...a) => open(...a), keep: (...a) => keep(...a), start: (...a) => start(...a), rebuild: () => rebuild(), review: () => review(S.pat, S.pr), undo: () => undo(), seamsPass: (...a) => seamsPass(...a) };
for (const x of EXTRA) PANELS[x.id] = () => x.panel(ctx);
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
async function openTexts(files, asEdit = false) {
  const notes = []; let pat = null, sm = null, got = null;
  try {
    for (const f of files) {
      const t = f.text.replace(/^\uFEFF/, '').trim(), fence = /^```\w*\n([\s\S]*?)\n?```$/.exec(t), body = fence ? fence[1] : t;
      const cards = cardsIn(body); if (cards && S.ro) throw new M.DraperError(Guard.READ_ONLY); if (cards) { for (const card of cards) S.pr.cards.push({ role: S.pr.cards.length ? 'other' : 'main', card }); keep(); notes.push(`${cards.map((c) => c.name).join(', ')}: added to the project.`); }
      else if (body.startsWith('{') && /"draper-project"/.test(body.slice(0, 400))) got = P.read(body);
      else if (body.startsWith('{')) pat = M.parse(body);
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
  S.say = notes.join('\n'); if (got) { await page.take(got); return true; } if (!pat) { panel(); status(notes[0] || ''); return false; }
  if (asEdit && readOnly()) return false; if (asEdit) act({ op: 'replace', pattern: pat }, `${pat.name}: read. ${seamsPass(pat)}`); else await start(pat, `${pat.name}: open. ${seamsPass(pat)}`); return true;
}
function loadExample() { return openTexts([{ name: 'bodice.json', text: JSON.stringify(BODICE) }]); }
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
$('errCount').addEventListener('click', () => { S.tab = 'review'; S.shut = false; $('app').classList.remove('dp-app--shut'); panel(); }); $('undo').addEventListener('click', undo); $('redo').addEventListener('click', redo); $('fit').addEventListener('click', () => view.fit());
addEventListener('keydown', (e) => { if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) return; e.preventDefault(); if (e.shiftKey) redo(); else undo(); });
/* What the tests, and nobody else, look through. */
window.__draper = { get pattern() { return S.pat; }, get project() { return S.pr; }, get view() { return view; }, state: S, walk: () => walkAll(S.pat), open: openTexts, idle: async () => { while (writing) await writing; }, get readOnly() { return S.ro; } };
store = await Store.open();
tabs = new Tabs((id) => { if (id !== S.pr.id || !S.ro) return; S.ro = 'freed'; roBar(); if (S.tab === 'project') panel(); });
S.promised = await keeping.promised();
/* Patterns that earlier versions of the page kept: each becomes a project, and leaves its old place only once it is safely there. */
async function moveIn() {
  const old = [...Object.values(local.get(SAVED, {})), local.get(NOW, null)].filter(Boolean); let last = null; if (!store.lasting) return null;
  for (const t of old) { try { const p = M.parse(t); if (!Object.keys(p.pieces).length) continue; const pr = P.newProject(P.newBlock(p)); await store.put(pr); last = pr; } catch { status('! One pattern from before could not be read again.'); return last; } } local.drop(SAVED); local.drop(NOW); return last;
}
{
  const moved = await moveIn().catch(() => null), id = moved ? moved.id : await store.last().catch(() => null), pr = id && await store.get(id).catch(() => null); let ok = false;
  if (pr) { const bad = P.validate(pr); if (!bad.length) { await open(pr, await store.images(id).catch(() => new Map())); ok = true; } else status(`! The last project could not be read again: ${bad[0]}`); }
  if (!ok) { const list = await store.all().catch(() => []); const other = list.find((p) => p.id !== id && !P.validate(p).length); if (other) await page.openStored(other.id); else await start(M.parse(BODICE), `Basic bodice: open. ${seamsPass(M.parse(BODICE))}`); }
}
simCards().then((c) => { S.simCards = c; if (S.tab === 'project') panel(); });
document.documentElement.dataset.ready = '1';
