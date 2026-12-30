/* hand-check.js — /hand#/cuts: she looks at how her words were cut into
   letters, says which are right, and puts right the ones that are not. Read
   docs/hand-cut-3-plan.md first; what a cut is, and what may be done to one, is
   hand-fix.js.

   Three places: every word (#/cuts), every written copy of one word
   (#/cuts/<word>), and one copy large (#/cuts/<word>/<n>). The large one is
   where the work is:
     - a marker sits ON the ink and slides along it, in the order the pen went;
     - a pen lift is a boundary already: it is shown, and not asked about;
     - a tap on a stroke chooses the whole stroke, and a tap on a letter gives
       the stroke to it (a crossbar, a dot);
     - under the word stands each letter by itself, as the cuts leave it;
     - one tap says a word is right, and the next one is there.
   Saying so, or changing anything, stores a CORRECTION on the specimen: the
   truth about that written word from then on, and what her letters are learned
   from with the most weight (hand-models.js). That copy is cut again on the
   spot, so its letters carry her mark (`by`, `how`, `moved`) from that moment
   and an export made the next second has it.

   `mount` is given what it needs of the page; nothing here learns or cuts. */

import { isWordSpecimen, wordReps, beginnings, recutWords } from './hand-cut.js';
import { correctionOf, withCorrection } from './hand-read.js';
import { traceStroke, inkStyle } from './hand-ink.js';
import { startOf, saidOf, saidReport, saidText, sameAs, isLift, lettersOf, assign, inLine, slide, nudge, toLift, inkOfLetter } from './hand-fix.js';

const REACH_PX = 34;                       // a marker is taken hold of from this far away
const STROKE_PX = 24;                      // a stroke is chosen from this far away
const TAP_PX = 6;                          // the pointer moved less than this: a tap
const STATE_TEXT = { hers: 'checked', out: 'left out', failed: 'not cut', doubt: 'doubtful', page: '' };

/* Every written copy of every word: Map text → [copy], copy = { sp, rep, k, records, state }. */
export function copiesOf(specimens) {
  const by = new Map();
  for (const sp of specimens.filter(isWordSpecimen)) {
    const reps = wordReps(sp), rows = reps.map(() => []);
    for (const g of sp.cutVersion === undefined || !Array.isArray(sp.glyphs) ? [] : sp.glyphs) if (rows[g.rep]) rows[g.rep].push(g);
    reps.forEach((rep, k) => {
      const records = rows[k].length === sp.text.length ? rows[k] : [], c = correctionOf(sp, rep);
      const state = c ? (c.out ? 'out' : 'hers') : !beginnings(records) ? 'failed' : records.some((g) => g.flagged) ? 'doubt' : 'page';
      if (!by.has(sp.text)) by.set(sp.text, []);
      by.get(sp.text).push({ sp, rep, k, records, state, from: c && c.at ? c : { at: beginnings(records) || (records[0] && records[0].guess) || null, own: ownOf(records) } });
    });
  }
  return by;
}
/* The strokes the page took for dots and bars, and whose: null when it cut nothing. */
const ownOf = (records) => (records.length && records.every((r) => r.pieces.length) ? records.flatMap((r) => r.pieces.slice(r.pieces.length - (r.marks || 0)).map((p) => [p.stroke, r.i])) : null);
const isDone = (c) => c.state === 'hers' || c.state === 'out';
/* Words with the most in doubt first; the ones she has been through last. */
export function wordOrder(by) {
  const left = (l) => l.filter((c) => !isDone(c)), bad = (l) => left(l).filter((c) => c.state !== 'page').length / Math.max(1, left(l).length);
  return [...by].sort(([a, x], [b, y]) => (left(x).length ? 0 : 1) - (left(y).length ? 0 : 1) || bad(y) - bad(x) || (a < b ? -1 : 1)).map(([w]) => w);
}
export function checkLine(by) {
  const all = [...by.values()].flat(), done = all.filter(isDone).length, doubt = all.filter((c) => c.state === 'doubt' || c.state === 'failed').length;
  return { all: all.length, done, doubt, text: all.length ? `${done} of ${all.length} written words checked${doubt ? ` · ${doubt} doubtful` : ''}` : 'no words written yet' };
}

export function mount({ $, esc, store, goTo, canvasFor, colors, here }) {
  const ck = { by: new Map(), text: null, n: null, copy: null, fix: null, was: null, sel: null, stroke: null, drag: null, last: [], box: null };
  const list = () => ck.by.get(ck.text) || [];
  const load = async () => { let all = []; try { all = await store.listSpecimens(); } catch { /* none */ } ck.by = copiesOf(all); };
  const say = (t) => { $('cutSay').textContent = t; };
  const href = (w, n = null) => `#/cuts/${encodeURIComponent(w)}${n == null ? '' : `/${n + 1}`}`;
  const fixFor = (c) => startOf(c.rep, c.sp.text, c.from);
  const hue = (col, j) => (j % 2 ? col.accent : col.ink);           // neighbouring letters are told apart by two colours

  /* Runs of [u, v] into a box: the scale and the place that fit them. */
  function fit(cv, runs, pad, most = Infinity) {
    let u0 = Infinity, u1 = -Infinity, v0 = 0, v1 = 1;
    for (const uv of runs) for (const [u, v] of uv) { u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const k = Math.min(most, (cv.w - 2 * pad) / Math.max(0.2, u1 - u0), (cv.h - 2 * pad) / (v1 - v0)), ox = (cv.w - (u1 - u0) * k) / 2 - u0 * k, oy = (cv.h - (v1 - v0) * k) / 2 + v1 * k;
    return { k, X: (u) => ox + u * k, Y: (v) => oy - v * k, inv: (x, y) => [(x - ox) / k, (oy - y) / k] };
  }
  const line = (ctx, box, uv) => { if (uv.length < 2) return; ctx.beginPath(); traceStroke(ctx, uv.map(([u, v]) => [box.X(u), box.Y(v)])); ctx.stroke(); };
  /* A copy: its letters in two colours; its cuts as marks on the ink. */
  function draw(canvas, copy, fix, { large = false, marks = true } = {}) {
    const cv = canvasFor(canvas), { ctx } = cv, col = colors(), box = fit(cv, copy.rep.strokes.map((st) => st.uv), large ? 26 : 6), { X, Y } = box, { pts } = fix.walk;
    ctx.clearRect(0, 0, cv.w, cv.h);
    if (large && ck.stroke != null) { ctx.globalAlpha = 0.35; inkStyle(ctx, col.ink, 14); line(ctx, box, copy.rep.strokes.find((st) => st.index === ck.stroke).uv); }
    ctx.globalAlpha = copy.state === 'out' ? 0.35 : 1;
    for (let j = 0; j <= fix.cuts.length; j++) { inkStyle(ctx, marks ? hue(col, j) : col.ink, large ? 3 : 1.8); for (const uv of inkOfLetter(copy.rep, fix, j)) line(ctx, box, uv); }
    ctx.globalAlpha = 1;
    if (marks) fix.cuts.forEach((i, j) => {
      const p = pts[i], x = X(p.u), y = Y(p.v), on = large && j === ck.sel, r = large ? 8 : 2.5;
      if (large && isLift(fix.walk, i)) {
        // a pen lift: two small squares, where the pen left the paper and where it came back
        const q = pts[i - 1];
        ctx.strokeStyle = on ? col.accent : col.dim; ctx.lineWidth = 1.5; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(X(q.u), Y(q.v)); ctx.lineTo(x, y); ctx.stroke(); ctx.setLineDash([]);
        for (const [a, b] of [[X(q.u), Y(q.v)], [x, y]]) { ctx.fillStyle = col.ground; ctx.fillRect(a - 4, b - 4, 8, 8); ctx.strokeRect(a - 4, b - 4, 8, 8); }
        return;
      }
      ctx.beginPath(); ctx.arc(x, y, r, 0, 2 * Math.PI); ctx.fillStyle = on || !large ? col.ink : col.ground; ctx.fill();
      if (large) { ctx.strokeStyle = on ? col.accent : col.ink; ctx.lineWidth = on ? 3 : 2; ctx.stroke(); }
    });
    return box;
  }

  /* ------------------------------------------------------------ every word */
  function renderAll() {
    const c = checkLine(ck.by), order = wordOrder(ck.by), next = order.find((w) => ck.by.get(w).some((x) => !isDone(x)));
    $('cutAll').hidden = false; $('cutOne').hidden = true;
    $('cutState').textContent = `${c.text}.`;
    $('cutSaid').textContent = c.done ? `Kept: ${saidText(saidReport([...ck.by.values()].map((l) => l.map((x) => x.sp)).flat().filter((sp, i, a) => a.indexOf(sp) === i)))}.` : '';
    $('cutGo').hidden = !next;
    if (next) { $('cutGo').href = href(next, ck.by.get(next).findIndex((x) => !isDone(x))); $('cutGo').textContent = `${c.done ? 'go on' : 'start'} with ${next}`; }
    $('cutWords').innerHTML = order.map((w) => {
      const l = ck.by.get(w), done = l.filter(isDone).length, bad = l.filter((x) => x.state === 'doubt' || x.state === 'failed').length;
      return `<li><a class="hd-menu-a" href="${href(w)}" data-word="${esc(w)}"><span class="hd-menu-name">${esc(w)}</span><span class="hd-menu-state">${done === l.length ? 'all checked' : `${done} of ${l.length} checked${bad ? ` · ${bad} doubtful` : ''}`}</span></a></li>`;
    }).join('');
  }
  /* --------------------------------------------------- every copy of a word */
  const open = () => list().filter((c) => c.state === 'page' || c.state === 'doubt');
  function renderWord() {
    $('cutAll').hidden = true; $('cutOne').hidden = false; $('cutEdit').hidden = true; $('cutGrid').hidden = false;
    const l = list(), n = open().length, failed = l.filter((c) => c.state === 'failed').length;
    $('cutWord').textContent = ck.text;
    $('cutAsk').textContent = n ? 'Each letter is one colour. Tap any copy that is cut wrong and put it right; then say the rest are.'
      : failed ? 'The copies left could not be cut. Tap one and place its cuts yourself, or leave it out.' : 'Every copy of this word is checked. Tap one to change it.';
    $('cutAccept').hidden = !n; $('cutAccept').textContent = n === l.length ? `all ${n} are right` : `the other ${n} ${n === 1 ? 'is' : 'are'} right`;
    if (n === 1 && l.length === 1) $('cutAccept').textContent = 'it is right';
    $('cutNext').hidden = n > 0; $('cutUndo').hidden = !ck.last.length;
    $('cutGrid').innerHTML = l.map((c, i) => `<button type="button" class="hd-cut-copy" data-copy="${i + 1}" data-state="${c.state}" aria-label="${esc(ck.text)}, copy ${i + 1}${STATE_TEXT[c.state] ? `, ${STATE_TEXT[c.state]}` : ''}: open it"><canvas></canvas><span>${STATE_TEXT[c.state] || '&nbsp;'}</span></button>`).join('');
    $('cutGrid').querySelectorAll('button').forEach((b, i) => { draw(b.querySelector('canvas'), l[i], fixFor(l[i]), { marks: l[i].state !== 'failed' }); b.addEventListener('click', () => goTo(href(ck.text, i))); });
  }
  /* ------------------------------------------------------- one copy, large */
  function renderCopy() {
    const c = ck.copy, t = c.sp.text;
    $('cutAll').hidden = true; $('cutOne').hidden = false; $('cutEdit').hidden = false; $('cutGrid').hidden = true;
    $('cutWord').textContent = ck.text; $('cutAccept').hidden = true; $('cutNext').hidden = true; $('cutUndo').hidden = !ck.last.length;
    const why = c.state === 'failed' ? 'The page could not cut this one: these are only guesses. ' : c.state === 'doubt' ? 'The page was not sure of this one. ' : '';
    $('cutAsk').textContent = `Copy ${ck.n + 1} of ${list().length}. ${why}`;
    $('cutOut').textContent = c.state === 'out' ? 'keep it after all' : 'leave this one out';
    $('cutTiles').innerHTML = [...t].map((ch, j) => `<button type="button" class="hd-cut-tile" data-letter="${j}"><canvas></canvas><span>${esc(ch)}</span></button>`).join('');
    $('cutTiles').querySelectorAll('button').forEach((b, j) => b.addEventListener('click', () => give(j)));
    drawLarge();
  }
  const free = () => ck.fix.cuts.map((_, j) => j).filter((j) => !isLift(ck.fix.walk, ck.fix.cuts[j]));
  function drawLarge() {
    const { copy, fix } = ck, t = copy.sp.text, col = colors(), all = [...t].map((_, j) => inkOfLetter(copy.rep, fix, j));
    ck.box = draw($('cutPad'), copy, fix, { large: true });
    $('cutPad').setAttribute('aria-label', `${t}, copy ${ck.n + 1}: ${free().length} cuts on the ink, ${fix.cuts.length - free().length} at pen lifts`);
    // every letter by itself, at one scale
    const tiles = [...$('cutTiles').querySelectorAll('button')], cvs = tiles.map((b) => canvasFor(b.querySelector('canvas')));
    const k = Math.min(...cvs.map((cv, j) => fit(cv, all[j], 6).k)), of = ck.stroke == null ? null : lettersOf(fix, ck.stroke);
    tiles.forEach((b, j) => {
      const cv = cvs[j], box = fit(cv, all[j], 6, k);
      cv.ctx.clearRect(0, 0, cv.w, cv.h); inkStyle(cv.ctx, hue(col, j), 2);
      for (const uv of all[j]) line(cv.ctx, box, uv);
      const its = of && j >= of.first && j <= of.last;
      b.disabled = !of; b.dataset.on = its ? 'yes' : ''; b.setAttribute('aria-label', of ? `give the stroke to letter ${j + 1}, ${t[j]}${its ? ' (it is now)' : ''}` : `letter ${j + 1}, ${t[j]}`);
    });
    $('cutSel').textContent = of ? (of.first === of.last ? `This stroke belongs to ${t[of.first]}. Tap the letter it is part of.` : `This stroke runs through ${t.slice(of.first, of.last + 1)}. Tap the letter it begins with.`)
      : ck.sel == null ? (free().length ? 'Drag a round marker along the ink. Tap a stroke to give it to another letter.' : 'Every boundary here is a pen lift. Tap a stroke to give it to another letter.')
      : isLift(fix.walk, fix.cuts[ck.sel]) ? `${t[ck.sel]} and ${t[ck.sel + 1]}: the pen was lifted here, so there is nothing to place.` : `Between ${t[ck.sel]} and ${t[ck.sel + 1]}`;
    const cut = ck.sel != null && !of;
    $('cutPrev').disabled = $('cutFollow').disabled = !free().length; $('cutBack').disabled = $('cutOn').disabled = !cut;
    $('cutInline').hidden = !(of && of.apart);
    const same = sameAs(fix, ck.was);
    $('cutSave').textContent = same && copy.state !== 'failed' ? 'this one is right' : 'now it is right'; $('cutReset').hidden = same && copy.state !== 'hers';
  }
  /* The chosen stroke given to letter j (or put back in the line). */
  function give(j) {
    if (ck.stroke == null) return;
    const next = j == null ? inLine(ck.copy.rep, ck.fix, ck.stroke) : assign(ck.copy.rep, ck.fix, ck.stroke, j);
    if (!next) { say(`it cannot be ${ck.copy.sp.text[j]}'s: a letter would be left with no ink`); return; }
    say(''); ck.fix = next; ck.sel = null; drawLarge();
  }

  /* ---------------------------------------------------------------- saving */
  async function save(changes) {                               // [{ copy, c }]
    const by = new Map();
    for (const x of changes) { if (!by.has(x.copy.sp.id)) by.set(x.copy.sp.id, []); by.get(x.copy.sp.id).push(x); }
    for (const [id, l] of by) {
      let sp = null;
      try { sp = await store.changeSpecimen(id, (now) => recutWords(now, l.reduce((a, x) => withCorrection(a, x.copy.rep, x.c), now), l.map((x) => x.copy.rep), here.models())); } catch { say('not saved: this browser would not store it'); return false; }
      if (!sp) continue;
      const fresh = copiesOf([sp]).get(sp.text), all = ck.by.get(sp.text);
      ck.by.set(sp.text, all.map((c) => (c.sp.id === id ? fresh[c.k] : c)));
    }
    here.changed();
    return true;
  }
  const right = (copy, fix, start, when = Date.now()) => saidOf(fix, { start, prior: correctionOf(copy.sp, copy.rep), failed: copy.state === 'failed', when });
  async function acceptAll() {
    const l = open();
    if (!l.length) return;
    const when = Date.now();
    if (!(await save(l.map((copy) => { const f = fixFor(copy); return { copy, c: right(copy, f, f, when) }; })))) return;
    ck.last = l.map((c) => ({ text: ck.text, id: c.sp.id, rep: c.rep, n: null, was: null }));
    say(`${l.length} saved.`);
    renderWord();
  }
  /* What was said last, taken back; and there she is again. */
  async function undoLast() {
    const l = ck.last;
    if (!l.length || !(await save(l.map(({ id, rep, was }) => ({ copy: { sp: { id }, rep }, c: was }))))) return;
    ck.last = []; say('taken back');
    if (l[0].text === ck.text && l[0].n === ck.n) (ck.n == null ? renderWord : reopen)(); else goTo(href(l[0].text, l[0].n), { replace: true });
  }
  /* The next written word nobody has looked at: in this word, then in the next one. */
  function onward() {
    const later = list().findIndex((c, k) => ck.n != null && k > ck.n && !isDone(c)), here_ = later < 0 ? list().findIndex((c) => !isDone(c)) : later;
    if (here_ >= 0) { goTo(href(ck.text, here_), { replace: true }); return; }
    const next = wordOrder(ck.by).find((w) => ck.by.get(w).some((c) => !isDone(c)));
    goTo(next ? href(next, ck.by.get(next).findIndex((c) => !isDone(c))) : '#/cuts', { replace: true });
  }
  async function saveCopy(c, stay = false) {
    const { copy, n } = ck, had = correctionOf(copy.sp, copy.rep);
    if (!(await save([{ copy, c }]))) return;
    const was = had ? (({ strokes, ...rest }) => rest)(had) : null;
    ck.last = [{ text: ck.text, id: copy.sp.id, rep: copy.rep, n, was }];
    say(`${ck.text}, copy ${n + 1}: ${c && c.out ? 'left out' : c ? 'saved' : 'back to how the page cut it'}`);
    if (stay) reopen(); else onward();
  }
  function reopen() { ck.copy = list()[ck.n]; ck.fix = fixFor(ck.copy); ck.was = ck.fix; ck.sel = ck.stroke = null; renderCopy(); }

  /* ----------------------------------------------------------------- hands */
  $('cutAccept').addEventListener('click', acceptAll);
  $('cutNext').addEventListener('click', onward);
  $('cutUndo').addEventListener('click', undoLast);
  $('cutSave').addEventListener('click', () => saveCopy(right(ck.copy, ck.fix, ck.was)));
  $('cutOut').addEventListener('click', () => (ck.copy.state === 'out' ? saveCopy(null, true) : saveCopy({ out: true, when: Date.now() })));
  $('cutReset').addEventListener('click', () => { if (ck.copy.state === 'hers') saveCopy(null, true); else { ck.fix = ck.was; ck.sel = ck.stroke = null; drawLarge(); } });
  $('cutInline').addEventListener('click', () => give(null));
  const step = (d) => { const f = free(); if (!f.length) return; const i = f.indexOf(ck.sel); ck.stroke = null; ck.sel = i < 0 ? f[d > 0 ? 0 : f.length - 1] : f[(i + d + f.length) % f.length]; drawLarge(); };
  const move = (i) => { if (i === ck.fix.cuts[ck.sel]) return; ck.fix = { ...ck.fix, cuts: ck.fix.cuts.map((c, j) => (j === ck.sel ? i : c)) }; };
  const shift = (d) => { if (ck.sel == null) return; move(nudge(ck.fix.walk, ck.fix.cuts, ck.sel, d)); drawLarge(); };
  $('cutPrev').addEventListener('click', () => step(-1)); $('cutFollow').addEventListener('click', () => step(1));
  $('cutBack').addEventListener('click', () => shift(-0.06)); $('cutOn').addEventListener('click', () => shift(0.06));
  const pad = $('cutPad'), spot = (e) => { const r = pad.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const far = (p, x, y) => Math.hypot(ck.box.X(p.u) - x, ck.box.Y(p.v) - y);
  pad.addEventListener('pointerdown', (e) => {
    if (!ck.box || ck.drag) return;
    e.preventDefault();
    const [x, y] = spot(e);
    let best = null;
    // a lift is not in the way of a marker beside it; one that is chosen already can be dragged off
    ck.fix.cuts.forEach((i, j) => { const lift = isLift(ck.fix.walk, i), d = far(ck.fix.walk.pts[i], x, y) + (lift ? 8 : 0); if (d <= REACH_PX && (!best || d < best.d)) best = { d, j, lift }; });
    pad.setPointerCapture(e.pointerId);
    const p = best && ck.fix.walk.pts[ck.fix.cuts[best.j]];
    ck.drag = { id: e.pointerId, x, y, tap: true, dir: 0, j: best ? best.j : null, holds: !!best && (!best.lift || ck.sel === best.j), dx: p ? ck.box.X(p.u) - x : 0, dy: p ? ck.box.Y(p.v) - y : 0 };
    if (ck.drag.holds) { ck.sel = best.j; ck.stroke = null; drawLarge(); }
  });
  pad.addEventListener('pointermove', (e) => {
    const g = ck.drag;
    if (!g || e.pointerId !== g.id) return;
    const [x, y] = spot(e);
    if (g.tap && Math.hypot(x - g.x, y - g.y) < TAP_PX) return;
    g.tap = false;
    if (!g.holds) return;
    const was = ck.fix.cuts[ck.sel];
    move(slide(ck.fix.walk, ck.fix.cuts, ck.sel, ck.box.inv(x + g.dx, y + g.dy), { dir: g.dir }));
    g.dir = Math.sign(ck.fix.cuts[ck.sel] - was) || g.dir;
    drawLarge();
  });
  for (const k of ['pointerup', 'pointercancel']) pad.addEventListener(k, (e) => {
    const g = ck.drag;
    if (!g || e.pointerId !== g.id) return;
    ck.drag = null;
    if (k === 'pointerup' && g.tap && !g.holds) tapped(g.x, g.y, g.j);
    else if (g.holds && !g.tap) move(toLift(ck.fix.walk, ck.fix.cuts[ck.sel]));
    drawLarge();
  });
  /* A tap: the stroke under it; on a lift's own mark, the lift; on bare paper, nothing is chosen. */
  function tapped(x, y, j) {
    let best = null;
    for (const st of ck.copy.rep.strokes) for (const [u, v] of st.uv) { const d = far({ u, v }, x, y); if (d <= STROKE_PX && (!best || d < best.d)) best = { d, stroke: st.index }; }
    const lift = j != null && far(ck.fix.walk.pts[ck.fix.cuts[j]], x, y) <= 9;
    ck.stroke = lift ? null : best && best.stroke; ck.sel = lift ? j : null; say('');
  }
  window.addEventListener('keydown', (e) => {
    if (!here.showing() || $('cutOne').hidden || e.metaKey || e.ctrlKey || e.altKey) return;
    const on = e.target && e.target.closest ? e.target.closest('a, button') : null;
    const large = !$('cutEdit').hidden, act = { ArrowLeft: large && (() => shift(-0.06)), ArrowRight: large && (() => shift(0.06)), Tab: large && free().length && !on && (() => step(e.shiftKey ? -1 : 1)),
      Enter: !on && (large ? () => saveCopy(right(ck.copy, ck.fix, ck.was)) : $('cutAccept').hidden ? onward : acceptAll), Escape: large && (() => goTo(href(ck.text), { replace: true })) }[e.key];
    if (act) { e.preventDefault(); act(); }
  });

  return {
    state: ck,
    async enter(text = null, n = null) {
      if (!ck.by.size || !text || !ck.by.has(text)) await load();
      if (!here.showing()) return;
      if (!text || !ck.by.has(text)) { ck.text = ck.n = null; ck.last = []; say(''); renderAll(); return; }
      ck.text = text; ck.n = n;
      if (n != null && list()[n]) reopen(); else renderWord();
    },
    /* New cuts were stored: read them again, unless a copy is open under her hand. */
    async refresh() { if (ck.n != null || ck.drag) return; await load(); if (here.showing()) { if (ck.text && ck.by.has(ck.text)) renderWord(); else renderAll(); } },
    redraw() { if (!ck.text) return; if (ck.n != null) drawLarge(); else renderWord(); },
    forget() { ck.by = new Map(); },
  };
}
