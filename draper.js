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
import DEMO_STEPS from './draper/examples/demo-steps.js';
import { View } from './draper/view.js';
import * as P from './draper/project.js';
import * as T from './draper/steps.js';
import { Store, simCards, keeping, Tabs } from './draper/store.js';
import * as Guard from './draper/guard.js';
import { projectPanel, forgetPictures, shrink, cardsIn } from './draper/page-project.js';
import BODICE from './draper/examples/bodice.js';
import { EXTRA } from './draper/panels.js';
import { exportBlock, review, LABEL, errorCount } from './draper/rules.js';

const NOW = 'draper.current', SAVED = 'draper.saved', PREFS = 'draper.prefs', HINTS_KEY = 'draper.hints';
const $ = (id) => document.getElementById(id);
/* Every word on the page is set as text, never as markup: names come out of files. */
function h(tag, attrs = {}, ...kids) { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'value' || k === 'checked' || k === 'disabled') e[k] = v; else e.setAttribute(k, v === true ? '' : v); } for (const c of kids.flat(Infinity)) if (c != null && c !== false) e.append(c); return e; }
const local = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } }, drop(k) { try { localStorage.removeItem(k); } catch { /* nothing to drop */ } } };
const cm = (x) => `${x.toFixed(1)} cm`, mm = (x) => `${(Math.abs(x) * 10).toFixed(1)} mm`, many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

const S = { pr: P.newProject(P.newBlock(M.emptyPattern())), pat: M.emptyPattern(), log: [], next: [], images: new Map(), list: [], simCards: [], incoming: null, news: '', sel: {}, tab: 'design', mem: {}, help: false, hint: null, draped: null, w: [], rev: null, op: 'move-dart', form: {}, active: null, openSeam: null, measure: null, waiting: null, prefs: { paper: 'a4', landscape: false, ...local.get(PREFS, {}) }, drag: null, say: '', ro: false, promised: null, later: {} };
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
  if (writing) await writing; forgetPictures(); const mine = await tabs.claim(pr.id); Object.assign(S, { pr, images, sel: {}, form: {}, openSeam: null, active: null, incoming: null, news: '', ro: mine ? false : 'held' }); undoBar(null); rebuild(); view.set({ sel: S.sel, ghost: null, marks: [], focusSeam: null }); view.fit(); if (mine) await store.last(pr.id).catch(() => {}); await relist(); roBar(); showApp(); panel(); status(mine ? say : ''); nudged = ''; hint('move'); if (mine) { if (!P.untouched(pr)) hold(); nudge(); }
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
      S.sel = { piece: d.piece, ...(report.edge ? { edge: report.edge } : {}) }; view.set({ sel: S.sel }); context(null);
      undoBar([(what && what[0].toUpperCase() + what.slice(1)) || `The ${report.darts.map(M.label).join(' and the ')} is closed.`, ...(report.broken.length ? [`! This broke:`, ...report.broken.map((b) => `${M.label(b.seam)}: ${b.what}`)] : [seamsPass()]), ...report.notes]);
    } catch (e) { if (!(e instanceof M.DraperError)) throw e; status(`! Not deleted. ${e.message}`); }
  },
  /* two taps on an edge: a corner there */
  tapTwice(t) {
    try { const report = act({ op: 'add-point', piece: t.piece, at: { edge: t.edge, at: M.round(t.at, 2) } }, ''); S.sel = { piece: t.piece, point: report.point }; view.set({ sel: S.sel }); context(null); hint('remove'); status(`A corner is added on ${M.label(t.edge)}. Drag it to move it. Tap it three times to delete it.`); }
    catch (e) { if (!(e instanceof M.DraperError)) throw e; status(`! No corner added. ${e.message}`); }
  },
  tapPoint(d) { if (d.kind !== 'point') return; if (pickPlace({ piece: d.piece, xy: S.pat.pieces[d.piece].points[d.point], point: d.point })) return; S.sel = { piece: d.piece, point: d.point }; const q = S.pat.pieces[d.piece].points[d.point]; view.set({ sel: S.sel }); status(`${M.label(d.point)}: ${q[0].toFixed(2)}, ${q[1].toFixed(2)}`); syncPiece(); context(null); hint('remove'); },
  tap(t) {
    if (t.piece && pickPlace(t)) return true;
    S.sel = t.piece ? { piece: t.piece, ...(t.edge ? { edge: t.edge } : {}) } : {}; view.set({ sel: S.sel });
    if (t.edge) { const pc = S.pat.pieces[t.piece]; status(`${M.pieceName(S.pat, t.piece)}, ${M.label(t.edge)}: ${cm(M.edgeLength(pc, M.edgeOf(pc, t.edge)))}, allowance ${cm(M.allowanceOf(pc, M.edgeOf(pc, t.edge)))}`); } else status(t.piece ? M.pieceName(S.pat, t.piece) : '');
    syncPiece(); { const s = t.edge ? seamAt(t.piece, t.edge) : null; context(s ? s.id : null); if (S.tab === 'design') hint(s ? 'walk' : t.edge ? 'add' : null); }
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
/* The six steps of the work, in order, and the sections each one holds: the panels below and those of draper/panels.js. */
export const STEPS = [['fabric', 'Fabric', ['fabric']], ['block', 'Block', ['blocks', 'new', 'trace', 'fit', 'toile']], ['design', 'Design', ['design', 'change', 'body', 'claude']], ['check', 'Check', ['check', 'review']], ['drape', 'Drape', ['drape']], ['cut', 'Cut', ['print', 'layout', 'sew', 'order', 'project', 'file']]];
const SECTION = { fabric: 'fabric', blocks: 'draft', new: 'from pictures', trace: 'trace', fit: 'fitting', toile: 'toile', design: 'selected', change: 'operations', body: 'on the body', claude: 'from a chat', check: 'seams', review: 'review', drape: 'drape', print: 'pdf', layout: 'layout', sew: 'sew', order: 'sewing order', project: 'project', file: 'file' };
const stepFor = (tab) => STEPS.find((s) => s[2].includes(tab))[0];
function goTab(id) { if (S.tab !== id) status('');   /* what the last tap did belongs to where it was done */ S.tab = id; S.active = null; $('body').scrollTop = 0; panel(); }
/* A step opens on the section that was open there last. A tap on the step that is open changes nothing. */
function goStep(id) { const secs = STEPS.find((s) => s[0] === id)[2]; if (stepFor(S.tab) === id) return; goTab(secs.includes(S.mem[id]) ? S.mem[id] : secs[0]); }
/* What the rail, the strip and the panel all read: the seam walk and the review of what is on the table. */
function facts() { S.w = walkAll(S.pat); try { S.rev = review(S.pat, S.pr); } catch (e) { if (!(e instanceof M.DraperError)) throw e; S.rev = { errors: [{ code: 'review', text: e.message, where: {} }], warnings: [], asks: [] }; } }
function heldCount() { try { return exportBlock(S.pat, S.pr).count; } catch (e) { if (!(e instanceof M.DraperError)) throw e; return 0; } }
/* What each step needs: 'fix' holds the PDF, 'look' is worth a look, 'ok' is done, 'none' has nothing to say yet. */
function needs() {
  const bad = S.w.filter((x) => !x.ok), r = S.rev, fix = r.errors.length + bad.filter((x) => !r.errors.some((e) => e.where && e.where.seam === x.id)).length, pieces = Object.values(S.pat.pieces), n = heldCount(), look = r.warnings.length + r.asks.length,   // a seam the review already names is counted once
    bare = pieces.filter((pc) => !P.cardFor(S.pr, pc)).length, stand = /PLACEHOLDER/i.test(`${S.pr.source || ''} ${S.pat.source || ''} ${S.pr.block.pattern.source || ''}`), steps = P.line(S.pr).length;
  return {
    fabric: bare ? { state: 'look', mark: `? ${bare}`, say: `${many(bare, 'piece')} ${bare === 1 ? 'has' : 'have'} no fabric card` } : { state: 'ok', mark: 'ok', say: 'every piece has a fabric card' },
    block: S.pr.draft ? { state: 'look', mark: 'open', say: 'the block is being corrected' } : stand ? { state: 'look', mark: '? 1', say: 'drafted on PLACEHOLDER measurements' } : { state: 'ok', mark: 'ok', say: 'drafted on your measurements' },
    design: { state: 'none', mark: `${steps}`, say: `${many(steps, 'step')} so far` },
    check: fix ? { state: 'fix', mark: `! ${fix}`, say: `${many(fix, 'thing')} to fix` } : look ? { state: 'look', mark: `? ${look}`, say: `${many(look, 'thing')} to look at` } : { state: 'ok', mark: 'ok', say: 'nothing to fix' },
    drape: S.draped === S.pat ? { state: 'ok', mark: 'ok', say: 'draped as it is now' } : S.draped ? { state: 'look', mark: '? 1', say: 'changed since it was draped' } : { state: 'none', mark: 'not yet', say: 'not draped yet' },
    cut: n ? { state: 'fix', mark: errorCount(n), say: `${errorCount(n)}: ${LABEL.error.toLowerCase()}` } : { state: 'ok', mark: errorCount(0), say: 'no errors, nothing blocks export' },   // the count is there at zero too, in words
  };
}
function rail() {
  const n = needs(), now = stepFor(S.tab), e = heldCount();
  $('rail').replaceChildren(...STEPS.map(([id, name], i) => h('button', { type: 'button', class: 'dn-step', id: `rail-${id}`, 'data-state': n[id].state, 'aria-current': now === id ? 'step' : null, 'aria-label': `Step ${i + 1}, ${name}: ${n[id].say}`, onclick: () => goStep(id) }, name, h('small', id === 'cut' ? { id: 'errCount', 'data-n': String(e) } : {}, n[id].mark))));
}
/* The one thing to do next, in words. A tap on the strip does it. */
function nextThing() {
  const bad = S.w.filter((x) => !x.ok), r = S.rev, n = heldCount();
  if (S.ro) return { kind: 'look', text: 'Open in another tab: this one only reads. Tap for the project.', go: () => goTab('project') };
  if (S.pr.draft) return { kind: 'look', text: 'This is the block. Correct it, then tap here to finish or leave it under project.', go: () => goTab('project') };
  if (bad.length) return { kind: 'fix', text: `${many(bad.length, 'seam')} ${bad.length === 1 ? "doesn't" : "don't"} match: tap to walk ${bad.length === 1 ? 'it' : 'them'}`, go: () => { walk(bad[0].id); goTab('design'); hint('walk'); } };
  if (n) return { kind: 'fix', text: `${many(n, 'thing')} ${n === 1 ? 'holds' : 'hold'} the PDF: tap to see ${n === 1 ? 'it' : 'them'}`, go: () => goTab('review') };
  const seams = S.w.length ? `All ${S.w.length} seams match.` : 'No seams are paired yet.', look = r.warnings.length + r.asks.length;
  if (S.draped !== S.pat) return { kind: 'next', text: `${seams} Next: see it on the body.`, go: () => goTab('drape') };
  if (look && S.tab !== 'review') return { kind: 'look', text: `${seams} ${many(look, 'thing')} to look at before cutting.`, go: () => goTab('review') };
  return { kind: 'next', text: `${seams} Ready to cut: tap for the PDF.`, go: () => goTab('print') };
}
function strip() { const n = nextThing(), b = $('strip'); b.replaceChildren(h('span', {}, n.text)); b.dataset.kind = n.kind; b.onclick = n.go; }

/* The seam an edge is sewn into, and the edges of its two sides. */
const sidesOf = (s) => [s.a, s.b].filter(Array.isArray).map((side) => side.flatMap((r) => r.edges.map((e) => ({ piece: r.piece, edge: e }))));
const seamAt = (piece, edge) => (S.pat.seams || []).find((s) => sidesOf(s).some((side) => side.some((k) => k.piece === piece && k.edge === edge)));
const sideName = (side) => side.map((k) => `${M.pieceName(S.pat, k.piece)} ${M.label(k.edge)}`).join(' + ');
/* Walk a seam: it is the open one, and its first edge (or the one that was tapped) is selected. */
function walk(id, edge) { const s = S.pat.seams.find((k) => k.id === id); if (!s) return; const k = edge || sidesOf(s)[0][0]; S.openSeam = id; S.sel = { piece: k.piece, edge: k.edge }; view.set({ sel: S.sel }); }
/* What is written on both sides of the seam being walked: each side's length, and what the pair is out by. */
function seamNotes() {
  const s = S.openSeam && S.pat.seams.find((k) => k.id === S.openSeam), x = s && S.w.find((k) => k.id === S.openSeam); if (!s || !x || x.lengthA === null) return null;
  const notes = new Map(), sides = sidesOf(s); sides.forEach((side, i) => { const k = side[0], len = i ? x.lengthB : x.lengthA; notes.set(`${k.piece}/${k.edge}`, i && !x.ok && !x.lengthOk ? `${cm(len)}: ${mm(x.mismatch)} too ${x.mismatch > 0 ? 'long' : 'short'}` : `${cm(len)}${x.ok ? (i || sides.length === 1 ? ', matches' : '') : ''}`); }); return notes;
}
const walking = () => S.tab === 'design' || S.tab === 'check';
/* A tap on the drawing, told to the panel that follows the selection: on a sewn edge its seam is walked. */
function context(seam) { if (!walking()) return; S.openSeam = seam; panel(); }

function panel() {
  if (S.quiet) return;   // a field that closes because something else was tapped must not take that something away
  const step = stepFor(S.tab), secs = STEPS.find((s) => s[0] === step)[2]; S.mem[step] = S.tab; $('app').dataset.step = step; facts(); rail(); strip();
  $('tabs').replaceChildren(...(secs.length > 1 ? secs.map((id) => h('button', { type: 'button', class: 'dp-tab', role: 'tab', id: `tab-${id}`, 'aria-selected': String(S.tab === id), 'aria-controls': 'body', onclick: () => { if (S.tab !== id) goTab(id); } }, SECTION[id])) : []));
  const top = $('body').scrollTop; $('body').replaceChildren(...[helpBar(), ...PANELS[S.tab]()].filter(Boolean)); $('body').scrollTop = top; $('body').classList.toggle('dn-ctx', S.tab === 'design');
  if (S.tab === 'change') preview(); else view.set({ ghost: null, marks: [] }); view.set({ focusSeam: walking() ? S.openSeam : null, notes: walking() ? seamNotes() : null });
  if (S.tab === 'drape') { const st = document.getElementById('drapeSay'); if (st && st.dataset.state === 'rest' && S.draped !== S.pat) { S.draped = S.pat; rail(); strip(); } }
  $('hintBox').replaceChildren(...[hintCard()].filter(Boolean)); labels();
}

/* ------------------------------------------------------------ home: the projects on this device, the demos, a block to start from */
function demoProject(i) { const got = P.read(JSON.stringify(DEMOS[i])); got.project.steps = T.parse(DEMO_STEPS['ab'[i]]); return got; }
function describe(pr) { try { const n = Object.keys(P.table(pr).pattern.pieces).length; return `${many(n, 'piece')}, ${many(pr.steps.length, 'step')} on the block "${pr.block.name}"`; } catch { return 'could not be read'; } }
/* The example the page puts on the table when nothing is kept here: it is not one of the user's projects until it is changed. */
const isExample = (pr) => P.untouched(pr) && pr.block.name === BODICE.name;
function showApp() { $('home').hidden = true; $('app').inert = false; }
async function home() {
  if (writing) await writing; await relist().catch(() => {}); const card = (id, title, line, on) => h('li', {}, h('button', { type: 'button', class: 'dn-card', id, onclick: on }, h('strong', {}, title), h('span', {}, line))), mine = S.list.filter((p) => !isExample(p)), out = [];
  /* a project opened from here opens on Design, unless the card asked for a section or the page has a question (a file that is already here) */
  const back = (fn, tab = 'design') => async () => { await fn(); if (!S.incoming) goTab(tab); showApp(); view.resize(); view.fit(); };
  out.push(h('h2', {}, 'Your projects'));
  if (mine.length) out.push(h('ul', { class: 'dn-cards', id: 'homeMine' }, mine.map((pr, i) => card(`home-p-${i}`, pr.name || 'Untitled', `${describe(pr)}${pr.id === S.pr.id ? '. Open now.' : ''}`, back(() => (pr.id === S.pr.id ? null : page.openStored(pr.id))))))); else out.push(h('p', { class: 'dn-tip', id: 'homeNone' }, 'No project of yours is kept in this browser yet. Open a demo, or start from the bodice block.'));
  out.push(h('h2', {}, 'Demos'), h('ul', { class: 'dn-cards' },
    card('home-demo-a', 'Demo A: lace-overlay peplum blouse', 'A woven blouse with set-in sleeves, cuffs, a peplum and a lace overlay: 12 pieces. Invented, on PLACEHOLDER measurements.', back(() => page.take(demoProject(0)))),
    card('home-demo-b', 'Demo B: boat-neck top', 'A knit top with flutter sleeves: 3 pieces. Invented, on PLACEHOLDER measurements.', back(() => page.take(demoProject(1))))));
  out.push(h('h2', {}, 'Start something new'), h('ul', { class: 'dn-cards' },
    card('home-bodice', 'Basic bodice', 'Front and back with waist darts: 2 pieces, nothing changed yet.', back(() => (isExample(S.pr) ? null : loadExample()))),
    card('home-draft', 'A block from your measurements', 'Draft a block from measurements you type in.', back(() => null, 'blocks')),
    card('home-new', 'From reference pictures', 'Describe a garment from pictures and start its pattern.', back(() => null, 'new'))));
  out.push(h('h2', {}, 'Open a file'), h('p', { class: 'dn-tip' }, 'A draper project or pattern, a fabric card, or a Seamly2D pattern with its measurements.'), h('div', { class: 'dp-row' }, h('label', { class: 'dp-file' }, 'open files', h('input', { type: 'file', multiple: true, id: 'homeOpen', onchange: async (e) => { const fs = [...e.target.files]; e.target.value = ''; await page.openFiles(fs); showApp(); view.resize(); } }))));
  $('homeBody').replaceChildren(...out); $('home').hidden = false; $('app').inert = true; $('home').scrollTop = 0;
}

/* ------------------------------------------------------------ hints: first use, "?" labels, the gesture sheet */
const seen = { get: () => local.get(HINTS_KEY, []), set: (v) => local.set(HINTS_KEY, v) };
const HINTS = {
  move: 'Pencil: drag a corner to move it. Fingers only pan and zoom.',
  walk: 'Both sides of this seam are lit, each with its length.',
  add: 'Pencil: tap an edge twice to add a corner there.',
  remove: 'Pencil: tap a corner three times to delete it. Hold, then drag, for a curve.',
  place: 'Tap the drawing where it should go, then apply.',
};
/* A hint is shown once, the first time what it is about comes up, over the foot of the drawing without moving it; the pencil
   works through it; "got it" puts it away for good. The "?" bar brings them all back. */
function hint(id) { if (id && seen.get().includes(id)) return; S.hint = id; if (!$('hintBox')) return; $('hintBox').replaceChildren(...[hintCard()].filter(Boolean)); }
function hintCard() {
  const id = S.hint; if (!id || S.ro) return null;
  return h('div', { class: 'dn-hint', id: 'hint', role: 'status', 'data-hint': id }, h('p', {}, h('b', {}, 'Hint. '), HINTS[id]), button('got it', () => { seen.set([...new Set([...seen.get(), id])]); S.hint = null; hint(null); }, { id: 'hint-ok' }));
}
function helpBar() {
  return S.help && h('div', { class: 'dn-helpbar', id: 'helpBar' }, h('p', {}, 'Labels are on. The row of six at the top is the steps, in order: "! 2" means two things must be fixed there, "? 2" two things are worth a look. The line under it says what to do next; tap it. Under the drawing, a step shows its sections; "selected" follows what you tap on the drawing. Tap ? again to turn the labels off.'), button('gestures', () => sheet(true), { id: 'help-gestures' }), button('show the hints again', () => { seen.set([]); hint(S.sel.point ? 'remove' : S.openSeam ? 'walk' : S.sel.edge ? 'add' : 'move'); }, { id: 'help-hints' }));
}
/* "?": a label on one of each kind of thing on the drawing. */
function labels() {
  const box = $('labels'); if (!S.help) { if (box.firstChild) box.replaceChildren(); return; } const out = [], st = $('stage').getBoundingClientRect(), W = st.width, H = st.height, used = [];
  /* a label goes to the right of its thing, else to the left, else a line or two lower or higher; one that fits nowhere clear of the others is left out */
  const put = (xy, text, id) => {
    if (!xy || xy[0] < 4 || xy[1] < 12 || xy[0] > W - 4 || xy[1] > H - 12) return; const wide = 7.3 * text.length + 16, tall = 24;
    for (const dy of [0, 26, -26, 52, -52]) for (const left of [false, true]) {
      const x0 = left ? xy[0] - 10 - wide : xy[0] + 10, y0 = xy[1] + dy - tall / 2, bx = [x0, y0, x0 + wide, y0 + tall]; if (bx[0] < 2 || bx[2] > W - 2 || bx[1] < 2 || bx[3] > H - 2 || used.some((u) => bx[0] < u[2] + 4 && bx[2] > u[0] - 4 && bx[1] < u[3] + 2 && bx[3] > u[1] - 2)) continue;
      used.push(bx); out.push(h('span', { class: `dn-label${left ? ' dn-label--left' : ''}`, 'data-label': id, style: `left:${xy[0].toFixed(0)}px;top:${(xy[1] + dy).toFixed(0)}px` }, text)); return;
    }
  };
  const pcs = Object.entries(S.pat.pieces), at = (id, q) => view.px(G.add(q, view.place(id))), mid = (id, pc, e) => { const ch = M.edgeChain(pc, e); return at(id, G.chainAt(ch, G.chainLength(ch) / 2).point); };
  const first = pcs[0]; if (first) { const [id, pc] = first, e = pc.edges.find((k) => !M.isMouth(pc, k.id)) || pc.edges[0]; put(at(id, pc.points[e.to]), 'corner: drag to move', 'corner'); put(mid(id, pc, e), 'edge: tap to select', 'edge'); }
  const darted = pcs.find(([, pc]) => (pc.darts || []).length); if (darted) { const [id, pc] = darted; put(at(id, pc.points[pc.darts[0].apex]), 'dart point', 'dart'); }
  const grained = pcs.find(([, pc]) => pc.grain); if (grained) put(at(grained[0], G.lerp(grained[1].grain[0], grained[1].grain[1], 0.75)), 'grainline', 'grain');
  const sewnTo = (S.pat.seams || []).find((s) => s.b !== 'mirror'); if (sewnTo) { const k = sidesOf(sewnTo)[1][0], pc = S.pat.pieces[k.piece]; put(mid(k.piece, pc, M.edgeOf(pc, k.edge)), 'sewn edge: tap to walk its seam', 'seam'); }
  const any = pcs[pcs.length - 1]; if (any) { const [id, pc] = any, b = G.bounds(Object.values(pc.points)); put(at(id, [b.x1, b.y1]), 'outer line: the cutting line', 'allowance'); }
  box.replaceChildren(...out);
}
const GESTURES = [
  ['Pencil', [['Drag a corner', 'Moves it. Seams that stop matching are dashed as you go.'], ['Hold a corner, then drag', 'Pulls a curve handle out of it. A ring closes while you hold.'], ['Tap an edge twice', 'Adds a corner where you tapped.'], ['Tap a corner three times', 'Deletes it, or closes its dart. An undo bar follows.'], ['Tap', 'Selects a piece, an edge, a corner or a dart point. On a sewn edge it walks the seam.']]],
  ['Fingers', [['Drag with one finger', 'Pans the drawing.'], ['Pinch with two', 'Zooms.'], ['Tap', 'Selects, like the pencil.'], ['Nothing else', 'A finger never moves, adds or deletes anything, and a resting palm is ignored while the pencil is down.']]],
  ['On the drape', [['Drag with one finger', 'Turns the body.'], ['Pinch with two', 'Zooms.']]],
];
function sheet(on) {
  const sh = $('sheet'); sh.hidden = !on; if (!on) return;
  sh.replaceChildren(h('div', { class: 'dn-sheet-in' }, h('h2', {}, 'Gestures'), GESTURES.map(([who, list]) => [h('h3', {}, who), h('dl', { class: 'dn-gest' }, list.map(([x, y]) => [h('dt', {}, x), h('dd', {}, y)]))]), h('div', { class: 'dp-row' }, button('close', () => sheet(false), { go: true, id: 'sheet-close' }))));
}
const opt = (v, t, now) => h('option', { value: v, selected: v === now }, t);
const field = (label, ...kids) => h('label', { class: 'dp-field' }, h('span', {}, label), ...kids);
const pick = (label, list, now, on, id) => field(label, h('select', { id, onchange: (e) => on(e.target.value) }, list.map(([v, t]) => opt(v, t, now))));
const button = (t, on, o = {}) => h('button', { type: 'button', class: `dp-btn${o.go ? ' dp-btn--go' : ''}`, id: o.id, disabled: o.off, 'aria-describedby': o.describedby, onclick: on }, t);
const edgeName = (pc, e) => `${M.label(e.id)}, ${cm(M.edgeLength(pc, e))}`;

const PANELS = {
  /* Design, "selected": what is selected on the drawing and what can be done with it. Each operation is offered on the thing it acts on. */
  design() {
    const pc = S.pat.pieces[S.sel.piece], out = [], what = (t) => h('p', { class: 'dn-what' }, t), tip = (t) => h('p', { class: 'dn-tip' }, t), row = (...k) => h('div', { class: 'dp-row' }, ...k);
    const now = (step, say) => { if (readOnly()) return null; return attempt(() => act(step, say)); }, form = (id, fill, label, o = {}) => button(label, () => { S.op = id; S.form[id] = fill; S.active = null; goTab('change'); if (OPS.find((k) => k.id === id).fields.some((x) => x.kind === 'place' || x.kind === 'xy')) hint('place'); }, o);
    if (pc && S.sel.point) {
      const q = pc.points[S.sel.point], d = (pc.darts || []).find((k) => { const m = M.edgeOf(pc, k.edge); return [k.apex, m.from, m.to].includes(S.sel.point); });
      out.push(what(`Design · ${M.pieceName(S.pat, S.sel.piece)}`), h('h2', { id: 'ctxTitle' }, d ? `${d.apex === S.sel.point ? 'Dart point' : 'Dart leg'}: ${M.label(d.id)}` : `Corner: ${M.label(S.sel.point)}`), h('p', {}, d ? `The dart is ${cm(M.dartInfo(pc, d).width)} wide at its mouth.` : `At ${q[0].toFixed(1)}, ${q[1].toFixed(1)} cm on the piece.`));
      out.push(d ? row(form('move-dart', { piece: S.sel.piece, dart: d.id }, 'move this dart', { go: true, id: 'ctx-move-dart' }), button('let it out', () => now({ op: 'close-dart', piece: S.sel.piece, dart: d.id }, `The ${M.label(d.id)} is let out. ${seamsPass()}`), { id: 'ctx-close-dart' }), button('true its legs', () => now({ op: 'true-dart', piece: S.sel.piece, dart: d.id }, `The legs of the ${M.label(d.id)} are the same length.`), { id: 'ctx-true-dart' })) : row(button('delete this corner', () => now({ op: 'delete-point', piece: S.sel.piece, point: S.sel.point }, `${M.label(S.sel.point)} is deleted.`), { id: 'ctx-delete' })));
      out.push(tip(d ? 'Pencil: drag the point to move it. "Move this dart" opens the form: tap the edge it should open on, then apply.' : 'Pencil: drag it to move it. Hold it, then drag, to pull a curve handle out. Tap it three times to delete it.'));
      return out;
    }
    if (pc && S.sel.edge) {
      const e = M.edgeOf(pc, S.sel.edge), s = seamAt(S.sel.piece, e.id), x = s && S.w.find((k) => k.id === s.id), mouth = M.isMouth(pc, e.id);
      if (s && x && S.openSeam === s.id) {
        const sides = sidesOf(s), bad = S.w.filter((k) => !k.ok && k.id !== s.id), others = S.w.filter((k) => k.id !== s.id), nextOne = bad[0] || others[(others.findIndex((k) => k.id > s.id) + others.length) % Math.max(1, others.length)];
        out.push(what(`Design · ${M.pieceName(S.pat, S.sel.piece)}, ${M.label(e.id)}`), h('h2', { id: 'ctxTitle' }, `Seam: ${M.seamName(s)}`));
        if (s.b === 'mirror') out.push(h('p', { id: 'ctxSeam' }, `${sideName(sides[0])}, ${cm(x.lengthA)}, sewn to its own mirror image.`));
        else out.push(h('p', { id: 'ctxSeam' }, x.lengthA === null ? 'This seam cannot be walked.' : `${sideName(sides[0])} is ${cm(x.lengthA)}. ${sideName(sides[1])} is ${cm(x.lengthB)}${x.ease ? `, with ${cm(x.ease)} of ease` : ''}.`), h('p', { id: 'ctxDiff' }, h('span', { class: `dn-tag ${x.ok ? '' : 'dn-tag--fix'}` }, x.ok ? 'Matches' : 'Does not match'), x.ok ? `Within the ${TOLERANCE * 10} mm limit.` : x.problems.join(' ')));
        out.push(row(!x.ok && s.b !== 'mirror' && x.lengthOk === false && button('true the seam', () => now({ op: 'true-seam', seam: s.id }, `${M.seamName(s)} is trued: both sides are the same length. ${seamsPass()}`), { go: true, id: 'ctx-true' }), nextOne && button(bad.length ? 'next seam that does not match' : 'next seam', () => { walk(nextOne.id); panel(); }, { id: 'ctx-next-seam' }), button('done', () => { S.openSeam = null; S.sel = {}; view.set({ sel: S.sel }); panel(); }, { id: 'ctx-seam-done' })));
        out.push(h('h3', {}, 'This seam'), row(s.b !== 'mirror' && form('true-seam', { seam: s.id }, 'true it another way', { id: 'ctx-true-how' }), form('merge', { seam: s.id }, 'merge its two pieces', { id: 'ctx-merge' }), button('all seams', () => goTab('check'), { id: 'ctx-seams' })), tip('Both sides are lit on the drawing, each with its length. Truing makes the two sides the same length and blends the corners.'));
      } else out.push(what(`Design · ${M.pieceName(S.pat, S.sel.piece)}`), h('h2', { id: 'ctxTitle' }, `Edge: ${M.label(e.id)}`), h('p', { id: 'ctxEdge' }, `${cm(M.edgeLength(pc, e))} long, with ${cm(M.allowanceOf(pc, e))} of seam allowance. ${mouth ? 'It is the mouth of a dart.' : s ? `It is sewn into ${M.seamName(s)}.` : 'It is not sewn to another edge.'}`), s && row(button('walk its seam', () => { walk(s.id, { piece: S.sel.piece, edge: e.id }); panel(); hint('walk'); }, { go: true, id: 'ctx-walk' })));
      if (!mouth) out.push(h('h3', {}, 'This edge'), row(button('add a corner at its middle', () => { const r = now({ op: 'add-point', piece: S.sel.piece, at: { edge: e.id, at: M.round(M.edgeLength(pc, e) / 2, 2) } }, `A corner is added on ${M.label(e.id)}.`); if (r) { S.sel = { piece: S.sel.piece, point: r.point }; S.openSeam = null; view.set({ sel: S.sel }); panel(); } }, { id: 'ctx-add' }), button(e.curve ? 'make it straight' : 'make it a curve', () => now({ op: 'curve', piece: S.sel.piece, edge: e.id }, `${M.label(e.id)} is ${e.curve ? 'straight' : 'a curve'} now. ${seamsPass()}`), { id: 'ctx-curve' }), form('allowance', { piece: S.sel.piece, edge: e.id }, 'seam allowance', { id: 'ctx-allowance' }), !s && button('pair it with another edge', () => { (S.form.pair ||= {}).a = `${S.sel.piece}/${e.id}`; goTab('check'); }, { id: 'ctx-pair' })), tip('Pencil: tap the edge twice to add a corner exactly where you tap.'));
      return out;
    }
    if (pc) {
      const card = P.cardFor(S.pr, pc), darts = (pc.darts || []).length, id = S.sel.piece;
      return [what('Design'), h('h2', { id: 'ctxTitle' }, `Piece: ${M.pieceName(S.pat, id)}`), h('p', {}, `${many(pc.edges.length, 'edge')}${darts ? `, ${many(darts, 'dart')}` : ''}. Cut ${pc.cut || 1}${card ? ` in ${card.name}` : ', with no fabric card yet'}.`), row(button('show only this piece', () => view.fit(true, id), { id: 'ctx-fit-piece' }), button('show all', () => view.fit(), { id: 'ctx-fit-all' })),
        h('h3', {}, 'Change this piece'), row(form('open-dart', { piece: id }, 'add a dart', { id: 'ctx-open-dart' }), form('slash-spread', { piece: id }, 'slash and spread', { id: 'ctx-spread' }), form('pivot', { piece: id }, 'slash and pivot', { id: 'ctx-pivot' }), form('split', { piece: id }, 'split it', { id: 'ctx-split' }), form('allowance', { piece: id, edge: '' }, 'seam allowance', { id: 'ctx-allowance' })),
        tip('Tap one of its edges, corners or dart points to work on that. Facings, linings, cuffs and other derived pieces are under Cut, in "sew".')];
    }
    return [what('Design'), h('h2', { id: 'ctxTitle' }, 'Nothing is selected'), h('p', {}, 'Tap a piece, an edge, a corner or a dart point on the drawing. What can be done with it shows here.'),
      h('ul', { class: 'dn-list', id: 'ctxPieces' }, Object.entries(S.pat.pieces).map(([id, p]) => h('li', {}, h('button', { type: 'button', class: 'dn-row', onclick: () => { S.sel = { piece: id }; S.openSeam = null; view.set({ sel: S.sel }); panel(); view.fit(true, id); } }, h('span', {}, M.pieceName(S.pat, id)), h('span', {}, `${many(p.edges.length, 'edge')}${(p.darts || []).length ? `, ${many(p.darts.length, 'dart')}` : ''}`))))),
      row(button('show all', () => view.fit(), { id: 'ctx-fit-all' }))];
  },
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
      h('div', { class: 'dp-row' }, h('label', { class: 'dp-file' }, 'open files', h('input', { type: 'file', multiple: true, id: 'open', onchange: async (e) => { const fs = [...e.target.files]; e.target.value = ''; openTexts(await Promise.all(fs.map(async (x) => ({ name: x.name, text: await x.text() })))); } })), button('load the bodice', loadExample, { id: 'example' })), h('p', { class: 'dp-note' }, 'The two demos, and every project kept on this device, are on the projects screen: the button at the top left.'),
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
$('toHome').addEventListener('click', () => { undoBar(null); home(); }); $('help').addEventListener('click', () => { S.help = !S.help; $('help').setAttribute('aria-pressed', String(S.help)); panel(); });
new ResizeObserver(() => labels()).observe($('stage')); for (const t of ['pointerup', 'wheel', 'touchend']) $('cv').addEventListener(t, () => { if (S.help) requestAnimationFrame(labels); }, { passive: true });
$('undo').addEventListener('click', undo); $('redo').addEventListener('click', redo); $('fit').addEventListener('click', () => view.fit());
addEventListener('keydown', (e) => { if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) return; e.preventDefault(); if (e.shiftKey) redo(); else undo(); });
/* What the tests, and nobody else, look through. */
window.__draper = { get pattern() { return S.pat; }, get project() { return S.pr; }, get view() { return view; }, state: S, walk: () => walkAll(S.pat), open: openTexts, idle: async () => { while (writing) await writing; }, get readOnly() { return S.ro; }, step: () => stepFor(S.tab), stepFor, go: goTab, next: () => nextThing().text, needs: () => { facts(); return needs(); }, home };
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
/* A first visit, or nothing of the user's on the table: start at the list. */
if (isExample(S.pr) && !S.ro) await home();
simCards().then((c) => { S.simCards = c; if (S.tab === 'project') panel(); });
document.documentElement.dataset.ready = '1';
