/* hand-page-view.js — /hand#/page on screen: where a session starts, what a
   written one shows, and its charts on the progress page. What is measured is
   hand-page.js; where it is kept, hand-page-store.js; the writing itself is the
   drill surface in hand.js (enterPage), with this module's words on it.

   It reads and writes its own key and its own database, never the settings:
   the choices she makes on #/choose are in there. */

import { STAGES, stageOf, EXTENT, chooseSentence, linesFor, SENTENCES, isLive, readPage, readingOfStage, pageWeeks, pageChartSvg, PAGE_MEASURES, xhText } from './hand-page.js';
import { putSession, getSession, listSessions } from './hand-page-store.js';
import { traceStroke, inkStyle } from './hand-ink.js';

const KEY = 'hand.page.v1';
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const listed = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);

export function mount({ $, esc, goTo, newId, canvasFor, colors, here }) {
  let now = (() => { try { const s = JSON.parse(localStorage.getItem(KEY)); return s && Number.isInteger(s.stage) ? s : null; } catch { return null; } })();
  const keep = () => { try { if (now) localStorage.setItem(KEY, JSON.stringify(now)); else localStorage.removeItem(KEY); } catch { /* this visit only */ } };
  const hash = (n) => `#/page/${n}`;
  const live = () => isLive(now, Date.now());
  const inkLeft = () => !!now && here.kept(hash(now.stage)).length > 0;

  /* The session given up for a new one: ink of its unfinished stage goes into its record, never away. */
  async function close() {
    if (!now) return;
    const left = STAGES.flatMap((s) => here.kept(hash(s.n)).map((d) => ({ stage: s.n, at: d.at, lines: now.lines || null, surface: { cssWidth: d.cssW, cssHeight: d.cssH, screenKey: d.screenKey }, scale: d.cal || null, strokes: d.strokes })));
    if (left.length) {
      const rec = (await getSession(now.id)) || { id: now.id, createdAt: now.at, textId: now.textId, text: SENTENCES[now.textId], stages: [] };
      await putSession({ ...rec, unfinished: [...(rec.unfinished || []), ...left] });
      for (const s of STAGES) here.dropKept(hash(s.n));
    }
    now = null; keep();
  }
  async function start() {
    await close();
    const room = here.room(), at = Date.now();
    now = { id: newId(), at, lastAt: at, stage: 1, textId: chooseSentence((await listSessions().catch(() => [])).length, room.width, room.rows) };
    keep();
    goTo(hash(1));
  }
  $('pageStart').addEventListener('click', start);

  const api = {
    /* may stage n be written now? the one she is on, while the session lasts or its ink waits */
    mayWrite: (n) => !!now && now.stage === n && (live() || inkLeft()),
    session: () => now,
    touch() { if (now) { now.lastAt = Date.now(); keep(); } },
    /* the words over the writing surface → the lines asked for, as broken for this width */
    ask(n, room) {
      const st = stageOf(n), lines = linesFor(now.textId, room.width, room.rows), text = lines.join('\n');
      if (now.lines !== lines && JSON.stringify(now.lines) !== JSON.stringify(lines)) { now.lines = lines; keep(); }
      $('drillGlyph').textContent = `${n}/${STAGES.length}`;
      $('drillAsk').textContent = st.ask;
      if ($('pageText').textContent !== text) $('pageText').textContent = text;
      return lines;
    },
    /* a written stage: read, kept, and where to go next */
    async save(stage) {
      const read = readPage({ strokes: stage.strokes, xh: stage.surface.xh, baselines: stage.rules === 'none' ? null : stage.surface.baselines, lines: stage.lines, pen: stage.surface.inkWidthMm * stage.surface.pxPerMm });
      const rec = (await getSession(now.id)) || { id: now.id, createdAt: now.at, textId: now.textId, text: SENTENCES[now.textId], stages: [] };
      await putSession({ ...rec, stages: [...rec.stages.filter((s) => s.stage !== stage.stage), { ...stage, read }] });
      if (stage.stage < STAGES.length) { now.stage = stage.stage + 1; api.touch(); return hash(now.stage); }
      const id = now.id;
      now = null; keep();
      return hash(id);
    },
    line: () => (live() ? `stage ${now.stage} of ${STAGES.length} next` : 'baselines, line spacing, word spaces'),
    label: (n) => `the page, ${(stageOf(Number(n)) || { name: n }).name}`,

    async enter() {
      const all = await listSessions().catch(() => []);
      if (!here.showing('page')) return;
      const on = live() || inkLeft();
      $('pageGo').hidden = !on;
      if (on) { $('pageGo').href = hash(now.stage); $('pageGo').textContent = `go on: stage ${now.stage} of ${STAGES.length}, ${stageOf(now.stage).name}`; }
      $('pageStart').textContent = on ? 'start a new one from the ruled page' : 'start with the ruled page';
      $('pageStart').classList.toggle('hd-btn--primary', !on);
      $('pageList').innerHTML = all.filter((s) => s.stages.length).reverse().slice(0, 30).map((s) => `<li><a class="hd-menu-a" href="${hash(esc(s.id))}"><span class="hd-menu-name">${esc(new Date(s.createdAt).toLocaleDateString())}</span><span class="hd-menu-state">${esc(s.stages.map((x) => { const r = readingOfStage(x); return `${stageOf(x.stage).name}: ${r ? (r.fails.length ? `${plural(r.fails.length, 'line')} too close` : 'clear') : 'nothing read'}`; }).join(' · '))}</span></a></li>`).join('') || '<li class="hd-trend">No page written yet.</li>';
    },

    async review(id) {
      const s = await getSession(id).catch(() => null);
      if (!here.showing('pageread')) return;
      $('pageReadHead').textContent = s ? new Date(s.createdAt).toLocaleString() : 'That page is not in this browser.';
      $('pageStages').innerHTML = s ? s.stages.map((st) => `<section class="hd-page-stage" data-stage="${st.stage}"><h2>${esc(stageOf(st.stage).name)}</h2><canvas role="img" aria-label="The page as written, with each word's baseline"></canvas>${told(st)}</section>`).join('') : '';
      shown = s;
      api.redraw();
    },
    redraw() { if (shown) for (const st of shown.stages) { const el = document.querySelector(`.hd-page-stage[data-stage="${st.stage}"] canvas`); if (el) draw(el, st); } },

    /* the page's part of the progress page: raw measurements, one line a stage */
    async charts(host, width) {
      const w = pageWeeks(await listSessions().catch(() => []));
      const key = STAGES.map((s) => `<span class="hd-page-key"><svg width="26" height="8" aria-hidden="true"><path class="hd-page-line hd-page-line--${s.n}" d="M 0 4 L 26 4"/></svg>${esc(s.name)}</span>`).join('');
      host.innerHTML = w.pages ? `<p class="hd-trend">${plural(w.pages, 'page')} written. All in x-heights. The dashed line is where lines touch: geometry, not your record. ${key}</p>` + PAGE_MEASURES.filter((m) => w.measures[m.key]).map((m) => `<figure class="hd-chart-fig"><figcaption>${esc(m.label)} <span class="hd-chart-unit">— ${esc(m.says)}</span></figcaption>${pageChartSvg(w, m, { width })}</figure>`).join('')
        : '<p class="hd-trend">No page written yet.</p>';
      return w.pages;
    },
  };
  let shown = null;

  function told(st) {
    const r = readingOfStage(st);
    if (!r) return '<p>Nothing could be read here.</p>';
    const k = st.surface.calibrated ? st.surface.xHeightMm : null, mm = (v) => (k ? ` (${(v * k).toFixed(1)} mm)` : ''), q = (t) => (t ? `“${esc(t)}”` : 'a word');
    const c = r.pitch.closest, d = r.drift, p = r.pitch, s = r.space, bad = [...new Set(r.fails.map((f) => f.line + 1))];
    const verdict = !c ? 'One line only: nothing to compare.'
      : bad.length ? `<b>${bad.length === 1 ? 'Line' : 'Lines'} ${listed(bad)} ${bad.length === 1 ? 'is' : 'are'} too close to the line above.</b> Your letters need ${EXTENT} x-heights from baseline to baseline; the closest two words, ${q(c.above)} over ${q(c.below)}, have ${c.value.toFixed(2)}.`
        : `<b>Every line clears the one above.</b> The closest two words, ${q(c.above)} over ${q(c.below)}, are ${c.value.toFixed(2)} x-heights apart; your letters need ${EXTENT}.`;
    const rows = [
      ['baseline drift', d.value == null ? 'not read' : `${xhText(d.value)}${mm(d.value)} on average. Furthest: ${q(d.worst.text)} on line ${d.worst.line + 1}, ${Math.abs(d.worst.value).toFixed(2)} ${d.worst.value < 0 ? 'below' : 'above'}.${d.float == null ? ' Measured from a level line at each line’s own height.' : Math.abs(d.float) >= 0.03 ? ` The whole page sits ${Math.abs(d.float).toFixed(2)} ${d.float < 0 ? 'below' : 'above'} its lines; that is left out.` : ''}`],
      ['line pitch', p.mean == null ? 'not read' : `${xhText(p.mean)}${mm(p.mean)} on average${p.spread == null ? '' : `, varying by ${p.spread.toFixed(2)}`}. Line to line: ${p.each.map((e) => e.value.toFixed(2)).join(' · ')}.`],
      ['word space', s.spread == null ? (r.sure ? 'not read' : 'not read: the words here could not be matched to the sentence.') : `${xhText(s.mean)}${mm(s.mean)} on average, varying by ${s.spread.toFixed(2)}, from ${s.least.toFixed(2)} to ${s.most.toFixed(2)}.${s.run.length ? ` ${s.run.length === 1 ? 'One is' : `${s.run.length} are`} no wider than a gap inside a word: after ${listed(s.run.slice(0, 4).map((g) => q(g.after)))}${s.run.length > 4 ? ' and others' : ''}.` : ''}`],
    ];
    return `<p class="hd-page-verdict" data-fails="${r.fails.length}">${verdict} ${r.met ? `The ink itself met in ${plural(r.met, 'place')}.` : 'No ink met.'}</p><dl class="hd-page-read">${rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`;
  }

  /* The page as written: every sample a vertex, the intended lines, each word's baseline, and where two lines are too close. */
  function draw(el, st) {
    const r = readingOfStage(st), sf = st.surface, xs = st.strokes.flatMap((s) => s.samples.map((q) => q[0])), ys = st.strokes.flatMap((s) => s.samples.map((q) => q[1]));
    const lo = (a) => a.reduce((m, x) => Math.min(m, x), Infinity), hi = (a) => a.reduce((m, x) => Math.max(m, x), -Infinity), m = 0.6 * sf.xh;
    const x0 = lo(xs) - m, x1 = hi(xs) + m, y0 = lo(ys) - m, y1 = hi(ys) + m;
    el.style.height = `${Math.round((el.clientWidth * (y1 - y0)) / (x1 - x0))}px`;
    const { ctx, w, h } = canvasFor(el), k = w / (x1 - x0), X = (x) => (x - x0) * k, Y = (y) => (y - y0) * k, col = colors(), V = (v) => Y(-v * sf.xh);
    ctx.clearRect(0, 0, w, h);
    const rule = (a, y, b, c, width) => { ctx.strokeStyle = c; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(a, y); ctx.lineTo(b, y); ctx.stroke(); };
    if (r) for (const v of r.intended) if (v != null) rule(0, V(v), w, col.baseline, 1);
    inkStyle(ctx, col.ink, Math.max(1, sf.inkWidthMm * sf.pxPerMm * k));
    for (const s of st.strokes) { ctx.beginPath(); traceStroke(ctx, s.samples.map((q) => [X(q[0]), Y(q[1])])); ctx.stroke(); }
    if (!r) return;
    for (const u of r.words) if (u.base != null) rule(X(u.x0 * sf.xh), V(u.base), X(u.x1 * sf.xh), col.accent, 2);
    ctx.font = `12px ${col.mono}`; ctx.textBaseline = 'middle';
    for (const f of r.fails) {
      const x = X(f.x * sf.xh), a = V(f.top), b = V(f.bottom), t = f.value.toFixed(2), tw = ctx.measureText(t).width;
      ctx.strokeStyle = col.ink; ctx.lineWidth = 1; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(x, a); ctx.lineTo(x, b); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = col.ground; ctx.fillRect(x - tw / 2 - 4, (a + b) / 2 - 9, tw + 8, 18);
      ctx.fillStyle = col.ink; ctx.fillText(t, x - tw / 2, (a + b) / 2);
    }
  }
  return api;
}
