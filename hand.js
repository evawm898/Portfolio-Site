/* hand.js — /hand, the page. Views, routing, calibration, feedback drawing.
   Capture and the raw renderer are hand-ink.js; scoring is hand-score.js (pure);
   storage is hand-store.js; the curriculum is hand-lessons.js (data).

   Routes (the hash) — the full inventory, and how each is reached, is
   docs/hand-navigation.md §1:
     #/                    home: today's practice, then every other route by group
     #/lessons             the lessons
     #/lesson/L1           a lesson's drills
     #/drill/L1/i          the writing surface
     #/review/<attemptId>  the feedback view for a stored attempt
     #/capture[/<id>], #/variants[/<id>], #/choose[/<ch>], #/progress[/<L>],
     #/catalogue, #/calibrate, #/settings[/data], #/diag
     #/page[/<1|2|3>|/<id>] a page: start, write a stage, read a session (hand-page-view.js)
   Every page's back link is an UP link (`data-up`) to its parent; hand-nav.js
   decides whether that is history.go back or a replace. */

import { createSurface, traceStroke, inkStyle, drawRules, ruledRows, FIELDS, RULE } from './hand-ink.js';
import { scoreAttempt, segment, unitsOf, LABELS, SCORING_VERSION, distinguishability, bakeOff, BAKEOFF_MIN, barCrossesAll, SIG_CALIBRATION_REPS, signatureCalibration, HEADLINE_GATE, CALIBRATION_MIN, calibrated, CHANGED } from './hand-score.js';
import { LESSONS, findLesson, findDrill, drillKey, ZONES } from './hand-lessons.js';
import * as store from './hand-store.js';
import { SPECIMEN_SETS, findPrompt, nextPrompt, isOpenPrompt, promptDrill, specimenExport, pairReadout } from './hand-capture.js';
import { weeklySeries, chartSvg, versionBreaks, METRICS, METRIC_LABELS, dailyCounts, streak, weeklyMeasures, measureChartSvg, readingBreaks, MEASURES, MEASURE_INFO } from './hand-progress.js';
import { rescoreAll, scoresOf, scoredDrill } from './hand-rescore.js';
import { countVertices } from './hand-diag.js';
import { recordsOf, instancesOf, letterEntry, finishCatalogue, analyse, reportText, verdictText, RANK_MIN_N, median } from './hand-catalogue.js';
import { variantPrompt, parseVariantId, formCoverage, formTotal, formLabel, formNumber, letterName, JUDGE_TEXT, setAside } from './hand-variants.js';
import { toRedo } from './hand-quarantine.js';
import { once } from './hand-samples.js';
import { ASKED_WORDS, CELL_N, CAPITAL_WORDS, WORD_REPS, WORD_SET, isWord, wordPrompt, coverageOf, vocabulary, nextWords, capitalsState, lettersHeld, coverageState, adviseN, cellText, stateLine, cutLine, adviceLine } from './hand-coverage.js';
import { classReport } from './hand-context.js';
import { isWordSpecimen, isCurrentCut, wordReps, cutReport, aloneText } from './hand-cut.js';
import { mount as mountCuts, copiesOf, checkLine } from './hand-check.js';
import { saidText } from './hand-fix.js';
import { unpackModels } from './hand-models.js';
import { recutAll } from './hand-recut.js';
import { WORD_TIERS } from './hand-words.js';
import { examplesOf, kindsOf, likeThis, referencesOf, readingOf, closeApart, chosenAlike, idealEntry, isIdeal, formOnly, readAsText } from './hand-ideal.js';
import { letterIndex, indexText } from './hand-index.js';
import { restoreFeet } from './hand-foot.js';
import { systemFromStore, readPicksAgain, unitOf, onScale, glyphsOnScale, variantUnitsOf, pairUnitsOf, chooseLetter, specEntry, mergeSpec, emptySpec, validateSpec, classOf, RANK_WEIGHTS, chooserProgress, showWords, formOf, FAMILIES, CHOOSE_ORDER, familyOf, READY_N, CLEAR_SPLIT, glyphId, pickedForm } from './hand-choose.js';
import { mount as mountSlots } from './hand-slots-view.js';
import { ownAt, slotText } from './hand-slots.js';
import { upStep, recordEntry, normHash } from './hand-nav.js';
import { stageOf, pageRows, rowsWithWords, countLines, FADED, PITCH } from './hand-page.js';
import { mount as mountPages } from './hand-page-view.js';
import { exportSessions, importSessions } from './hand-page-store.js';
import { BUILD } from './hand-build.js';
import { buildLine, buildReportLine, parseBuild, updateText } from './hand-version.js';
import { inputRecord, pressureSupport, sampleRate, planLayout, layoutHint, configRecord, screenKey, screenRole, screenDiagonalMm, rectsMeet, FOLD_MARGIN_MM, creaseFor, askToCalibrate, OUTER_INNER_SPLIT_MM, modeOf, panelReport, PANEL_TARGET, resolveScreen, knownScreen, screenSizeOf, fitsScreen, calibrationFor, calibrationOf, toTrueScale } from './hand-device.js';

const $ = (id) => document.getElementById(id);
/* read before anything here can write: does this browser already hold /hand's data? */
const usedBefore = (() => { try { return ['hand.settings.v1', 'hand.progress.v1'].some((k) => localStorage.getItem(k) !== null); } catch { return false; } })();
let settings = store.loadSettings();
let progress = store.loadProgress();
/* THE RESCORE EVENT (Eva, Dec 4): every stored attempt under an older scoring
   version that still holds its raw samples is rescored under this one, its
   first scores kept on it (hand-rescore.js) — on load, and after an import.
   The summary is derived and kept per scoring version: rebuilt when anything
   was rescored, when it is from an older shape or was built under another
   engine. */
async function migrate(force = false) {
  const all = await store.listAttempts();
  const { attempts, changed } = rescoreAll(all, { fallbackLimitMs: settings.signatureLimitMs });
  for (const a of changed) await store.putAttempt(a);
  if (force || changed.length || !(store.progressIsCurrent(progress) && progress.version === SCORING_VERSION)) {
    progress = store.rebuildProgress(attempts, SCORING_VERSION); store.saveProgress(progress);
  }
  return changed.length;
}
const progressReady = migrate().catch(() => {});
progressReady.then(() => store.settleSpecimens()).catch(() => {});       // behind her: what is read is already right
/* "5 tries under scoring v0" — the attempts a best does not include, named. */
function earlierText(p) {
  if (!p || !p.earlier || !p.earlier.length) return '';
  return p.earlier.map((e) => `${e.attempts} under scoring v${e.version}${e.best != null ? ` (best ${e.best})` : ''}`).join(', ');
}

/* ------------------------------------------------------------- colours */
function token(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
function colors() {
  return {
    ink: token('--color-ink') || '#e9ecec',
    baseline: token('--color-faint') || '#565f5f',
    xline: token('--color-faint') || '#565f5f',
    desc: token('--color-line-strong') || '#34393a',
    accent: token('--color-petrol') || '#2fa3a3',
    dim: token('--color-dim') || '#8f9999', ground: token('--color-raised') || '#0d0f0f', mono: token('--type-mono') || 'monospace',
    dim: token('--color-dim') || '#8b9494',
  };
}

/* ------------------------------------------- viewport, safe area, fold */
/* safe-area insets, read off a probe (they exist only in CSS) */
let insetProbe = null;
function readInsets() {
  if (!insetProbe) {
    insetProbe = document.createElement('div');
    insetProbe.setAttribute('aria-hidden', 'true');
    insetProbe.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);';
    document.body.append(insetProbe);
  }
  const cs = getComputedStyle(insetProbe);
  return { top: parseFloat(cs.paddingTop) || 0, right: parseFloat(cs.paddingRight) || 0, bottom: parseFloat(cs.paddingBottom) || 0, left: parseFloat(cs.paddingLeft) || 0 };
}
const touchScreen = () => (navigator.maxTouchPoints || 0) > 0;

/* THE LAYOUT VIEWPORT, read off the page itself. `position: fixed; inset: 0` is
   the rectangle the writing view is laid out in, so this cannot disagree with
   what is on screen. visualViewport and innerWidth can, for a while, after a
   fold or a turn (that is how a landscape page came to report a portrait
   panel). The same element is watched by a ResizeObserver below: a layout
   change needs no event to be noticed. */
const viewProbe = document.createElement('div');
viewProbe.id = 'viewProbe';
viewProbe.setAttribute('aria-hidden', 'true');
viewProbe.style.cssText = 'position:fixed;inset:0;visibility:hidden;pointer-events:none;';
document.body.append(viewProbe);
function layoutView() {
  const q = viewProbe.getBoundingClientRect();
  return { x: 0, y: 0, w: q.width, h: q.height };
}

/* THE SCREEN. Calibration belongs to a screen key (hand-device.js
   resolveScreen: the reported size, unless the window does not fit in it).
   Each screen keeps its own measurement; on one that has none the scale is
   borrowed or a guess, `scr.cal.source` says which, and the writing view asks
   first. The scale in use is projected onto settings.pxPerMm, which everything
   else reads. */
let scr = { key: null, w: 0, h: 0, dpr: 1, zoom: 1, stale: false, role: { role: 'unknown', by: null }, cal: calibrationFor(null) };
function applyScreen() {
  const vv = window.visualViewport, view = layoutView(), dpr = window.devicePixelRatio || 1;
  const { key, w, h, stale } = resolveScreen({ screenW: screen.width, screenH: screen.height, viewW: view.w, viewH: view.h, dpr });
  if (!settings.calibrations || typeof settings.calibrations !== 'object') {
    settings.calibrations = {};
    // made before screens were told apart: kept to borrow from, never taken as this screen's own
    if (settings.calibrated && Number.isFinite(settings.pxPerMm)) settings.calibrations[key] = { pxPerMm: settings.pxPerMm, at: null, adopted: true, screen: { w, h, dpr } };
    store.saveSettings(settings);
  }
  const cal = calibrationFor(key, settings.calibrations, store.DEFAULT_SETTINGS.pxPerMm);
  settings.pxPerMm = cal.pxPerMm;
  settings.calibrated = cal.source === 'measured';
  const roles = settings.screenRoles || {};
  scr = { key, w, h, dpr, zoom: vv ? vv.scale : 1, stale, reported: { w: screen.width, h: screen.height }, cal,
    role: screenRole({ mark: roles[key], known: touchScreen() ? knownScreen(key) : null, diagMm: settings.calibrated ? screenDiagonalMm(w, h, cal.pxPerMm) : null }) };
  return scr;
}
function calText(c) {
  return c.source === 'measured' ? `measured on this screen (${c.pxPerMm.toFixed(3)} px per mm)`
    : c.source === 'borrowed' ? `borrowed, ${c.adopted ? 'from a calibration made before screens were told apart' : `from the other screen (${c.from})`} (${c.pxPerMm.toFixed(3)} px per mm)`
      : `a guess (${c.pxPerMm.toFixed(3)} px per mm)`;
}

let plan = null, crease = null;
const screenAngle = () => (screen.orientation && Number.isFinite(screen.orientation.angle) ? screen.orientation.angle : Number.isFinite(window.orientation) ? window.orientation : null);
function layoutViewport() {
  const view = layoutView();
  applyScreen();
  // where the crease is: her line, or the middle until she has placed one; never on the outer screen or a desktop window
  const folds = touchScreen() && scr.role.role !== 'outer';
  crease = folds ? creaseFor(scr.key, settings.creases, { landscape: view.w >= view.h, angle: screenAngle() }) : null;
  plan = planLayout({ view, insets: readInsets(), folds, crease, panel: settings.fold, marginPx: FOLD_MARGIN_MM * settings.pxPerMm });
  const r = document.documentElement.style;
  const set = (name, q) => { for (const k of ['x', 'y', 'w', 'h']) { if (q) r.setProperty(`--${name}-${k}`, `${q[k]}px`); else r.removeProperty(`--${name}-${k}`); } };
  // 'whole': no number is written at all — CSS fills the window, so nothing can go stale
  set('app', plan.canvas ? plan.chrome : null);
  set('surf', plan.canvas);
  document.documentElement.classList.toggle('hd-split', !!plan.canvas);
  const mode = modeOf(scr.role.role);
  document.documentElement.classList.toggle('hd-phone', mode === 'phone');
  document.documentElement.classList.toggle('hd-tablet', mode === 'tablet');
}
/* THE NOTE (Eva, Dec 16): nothing blocks writing. When the layout would give a
   short line (upright on a narrow canvas) a small dismissible note says that
   turning sideways gives a longer one. Dismissed, it stays dismissed
   (settings.hintTurnDismissed). Zoom and an uncalibrated screen are told on
   the input note under the surface, never refused. */
function canvasPx() {
  if (current.view === 'drill' && surface) { const q = $('surfaceHost').getBoundingClientRect(); return { w: q.width, h: q.height }; }
  if (plan && plan.canvas) return { w: plan.canvas.w, h: plan.canvas.h };
  const v = layoutView(), n = readInsets();   // not on the writing view: the window less its insets and about a bar's height
  return { w: v.w - n.left - n.right, h: Math.max(0, v.h - n.top - n.bottom - 60) };
}
function canvasMm() { const c = canvasPx(), k = writingCal().pxPerMm; return { w: c.w / k, h: c.h / k }; }
function updateGate() {
  const el = $('turnHint');
  if (!el) return null;
  const writing = current.view === 'drill';
  const show = writing && !settings.hintTurnDismissed && layoutHint({ landscape: plan ? plan.landscape : true, widthMm: canvasMm().w });
  el.hidden = !show;
  return show ? 'hint' : null;
}
/* what the layout was, for every attempt and specimen (never a gate) */
function configNow() {
  const mm = canvasMm();
  return configRecord({
    role: scr.role.role, roleBy: scr.role.by, key: scr.key, landscape: plan ? plan.landscape : true,
    crease, creaseMm: crease ? (crease.f * Math.max(layoutView().w, layoutView().h)) / writingCal().pxPerMm : null, rule: plan ? plan.rule : null,
    panel: plan && plan.panel ? plan.panel : null, canvasWidthMm: mm.w, canvasHeightMm: mm.h,
  });
}
/* THE CALIBRATION PROMPT (Eva, Dec 22): on a screen that was never measured the
   writing view asks before the first stroke, instead of guessing in silence.
   "Write anyway" is one tap, so a wrong reading of the screen can never lock
   the page (the Dec 16 rule); whatever is written then is recorded as borrowed
   or a guess. It holds for this SITTING: every stroke renews it, and after half
   an hour without one the next session asks again (Eva, Dec 27). */
const CAL_SKIP_KEY = 'hand.calskip.v2';
const calSkips = (() => { try { return JSON.parse(sessionStorage.getItem(CAL_SKIP_KEY)) || {}; } catch { return {}; } })();
function skipCal() {
  calSkips[scr.key] = Date.now();
  try { sessionStorage.setItem(CAL_SKIP_KEY, JSON.stringify(calSkips)); } catch { /* this page only */ }
}
const calAsked = () => askToCalibrate({ source: scr.cal.source, skippedAt: calSkips[scr.key], now: Date.now() });
function updateCalPrompt() {
  const ask = current.view === 'drill' && calAsked() && !(surface && surface.writing);
  $('calPrompt').hidden = !ask;
  if (ask) $('calPromptText').textContent = `This screen (${scr.w} × ${scr.h}) has not been measured. Its scale is ${calText(scr.cal)}. Match it to a ruler once and the lines are true millimetres.`;
}
$('calPromptGo').addEventListener('click', () => { cal.returnTo = location.hash; cal.session = false; goTo('#/calibrate'); });
$('calPromptSkip').addEventListener('click', () => {
  skipCal();
  updateCalPrompt(); updateNote();
});

/* Everything the writing view shows, from the layout as it is NOW. */
function refreshWriting() {
  if (window.scrollX || window.scrollY) window.scrollTo(0, 0);   // a turn can leave the page scrolled under a fixed view
  updateGate(); updateCalPrompt(); askPage();
  sizeSurface(); stashIfMoved(); restoreDraft(); askPage(); updateCount(); updateNote();
}
/* What a layout is made of. Some of it (the reported screen, the pixel ratio,
   the insets) settles after the last event, so it is looked at again. */
const layoutSignature = () => { const v = layoutView(), n = readInsets(); return [v.w, v.h, screen.width, screen.height, window.devicePixelRatio, n.top, n.right, n.bottom, n.left].join(); };
let laidOut = '', settleTimers = [];
let resizeQueued = false;
function onViewportChange() {
  for (const t of settleTimers) clearTimeout(t);
  settleTimers = [150, 500, 1200].map((ms) => setTimeout(() => { if (layoutSignature() !== laidOut) onViewportChange(); }, ms));
  if (resizeQueued) return;
  resizeQueued = true;
  requestAnimationFrame(() => {
    resizeQueued = false;
    const before = scr.role.role, keyBefore = scr.key;
    layoutViewport();
    laidOut = layoutSignature();
    updateGate();
    if (current.view === 'drill' && surface) refreshWriting();
    if (scr.role.role !== before && current.view === 'lesson' && current.lesson) renderLesson(current.lesson);
    if (scr.role.role !== before && current.view === 'capture') renderCapture();
    if (current.view === 'home' && scr.role.role !== before) renderHome();
    else if (current.view === 'home') showCalNotice();
    if (current.view === 'feedback' && fb.result) drawFeedback();
    if (current.view === 'cuts') cuts.redraw();
    if (current.view === 'pageread') pages.redraw();
    // another screen under an open ruler: its own scale, never the last screen's saved as this one's
    if (current.view === 'calibrate') { if (scr.key !== keyBefore) enterCalibrate(); else drawRuler(); }
    if (current.view === 'fold') enterFold();
    if (current.view === 'diag') { if (dg.surface) dg.surface.size(); renderDiagPage(); }
  });
}
window.addEventListener('resize', onViewportChange);
/* the layout itself, watched: the window's box and the writing surface's (the
   line key and the hint opening or closing move it too) */
if (typeof ResizeObserver === 'function') {
  const ro = new ResizeObserver(() => { if (layoutSignature() !== laidOut || (current.view === 'drill' && surface && !surface.fresh())) onViewportChange(); });
  ro.observe(viewProbe); ro.observe($('surfaceHost'));
}
window.addEventListener('orientationchange', onViewportChange);
/* a display-scale change (devicePixelRatio) moves the millimetre with no resize
   event: watch the resolution itself, re-armed at each new value */
(function watchDpr() {
  const mq = matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
  const on = () => { mq.removeEventListener('change', on); onViewportChange(); watchDpr(); };
  mq.addEventListener('change', on);
})();
document.addEventListener('visibilitychange', () => { if (!document.hidden) onViewportChange(); });
if (screen.orientation) screen.orientation.addEventListener('change', onViewportChange);
if (window.visualViewport) { window.visualViewport.addEventListener('resize', onViewportChange); window.visualViewport.addEventListener('scroll', onViewportChange); }
// iOS: no pinch or double-tap zoom anywhere on the page
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('gesturechange', (e) => e.preventDefault());

/* ----------------------------------------------------------- the build */
/* Which version is running, said on home and diagnostics; a note when /hand's
   own files changed since the last open; and, for a Home Screen app that is
   resumed without ever reloading, a look at what the server has now. A newer
   one is applied only on home, where nothing is open: at once if she is there,
   otherwise when she next goes back to it (docs/hand-build-marker-plan.md). */
const SEEN_KEY = 'hand.build.v1', RELOAD_KEY = 'hand.reload.v1';
let newer = null;
function showUpdate(text, action, run) {
  $('updateText').textContent = text;
  $('updateAct').textContent = action;
  $('updateAct').onclick = run;
  $('updateNote').hidden = false;
}
(function noteBuild() {
  $('homeBuild').textContent = $('diagBuild').textContent = buildLine(BUILD);
  let seen = null;
  try { seen = JSON.parse(localStorage.getItem(SEEN_KEY)); } catch { /* none */ }
  const text = updateText(seen, BUILD, usedBefore);
  try { localStorage.setItem(SEEN_KEY, JSON.stringify({ code: BUILD.code, commit: BUILD.commit })); } catch { /* private mode */ }
  if (text) showUpdate(text, 'ok', () => { $('updateNote').hidden = true; });
})();
function applyNewer() {
  if (!newer || current.view !== 'home') return;
  let tried = null;
  try { tried = sessionStorage.getItem(RELOAD_KEY); } catch { /* none */ }
  if (tried !== newer.code) {
    try { sessionStorage.setItem(RELOAD_KEY, newer.code); } catch { return; }   // with no record of the try, never loop
    location.reload();
    return;
  }
  showUpdate('A newer version of Hand is ready.', 'reload now', () => location.reload());
}
async function checkForNewer() {
  if (navigator.onLine === false) return;
  try {
    const res = await fetch('hand-build.js', { cache: 'no-store' });
    const b = res.ok ? parseBuild(await res.text()) : null;
    if (b && b.code !== BUILD.code) { newer = b; applyNewer(); }
  } catch { /* no network: the version running is the one there is */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkForNewer(); });

/* --------------------------------------------------------------- router */
const current = { view: null, lesson: null, drill: null, attemptId: null, capture: null, page: null };
function show(view) {
  const was = current.view;
  current.view = view;
  for (const s of document.querySelectorAll('.hd-view')) s.hidden = s.dataset.view !== view;
  document.documentElement.classList.toggle('hd-writing', view === 'drill');
  if (view !== 'feedback') stopReplay();
  if (was === 'cuts' && view !== 'cuts') { cuts.forget(); recut(); }     // what she put right is learned from now
  updateGate();
}
/* History (docs/hand-navigation.md): each entry this document makes carries its
   index in history.state; the entries' hashes are a stack in sessionStorage.
   An up link goes BACK to its parent when the parent is an earlier entry (so the
   in-app back and the browser back agree and history does not grow), and
   REPLACES the current entry otherwise. Code-driven moves after an action
   (scoring, saving, the selects) replace too. */
const NAV_KEY = 'hand.nav.v1';
const navDoc = (history.state && history.state.handDoc) || `d${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
let nav = (() => { try { const all = JSON.parse(sessionStorage.getItem(NAV_KEY) || '{}'); return all[navDoc] || { stack: [], i: -1 }; } catch { return { stack: [], i: -1 }; } })();
let navReplacing = false;
function noteHistory() {
  const st = history.state;
  const own = st && st.handDoc === navDoc && Number.isInteger(st.handNav);
  nav = recordEntry(nav, location.hash, own ? 'pop' : navReplacing ? 'replace' : 'push', own ? st.handNav : undefined);
  navReplacing = false;
  if (!own || st.handNav !== nav.i) history.replaceState({ ...(st && typeof st === 'object' ? st : {}), handDoc: navDoc, handNav: nav.i }, '');
  try { sessionStorage.setItem(NAV_KEY, JSON.stringify({ [navDoc]: nav })); } catch { /* private mode: the stack lives for this page only */ }
}
function goTo(hash, { replace = false } = {}) {
  const h = normHash(hash);
  if (normHash(location.hash) === h) { route(); return; }
  if (replace) { navReplacing = true; location.replace(h); } else location.hash = h;
}
function upTo(target) {
  const step = upStep(nav.stack, nav.i, target);
  if (step.go) history.go(step.go);
  else goTo(step.replace, { replace: true });
}
document.addEventListener('click', (e) => {
  const a = e.target && e.target.closest ? e.target.closest('a[data-up]') : null;
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  upTo(a.getAttribute('href'));
});
async function route() {
  noteHistory();
  const parts = (location.hash || '#/').slice(2).split('/').filter(Boolean);
  const [head, a, b] = parts;
  if (head === 'lessons') { renderLessons(); show('lessons'); }
  else if (head === 'lesson' && findLesson(a)) { renderLesson(findLesson(a)); show('lesson'); }
  else if (head === 'drill' && findDrill(a, b)) { show('drill'); enterDrill(findLesson(a), findDrill(a, b)); }
  else if (head === 'review' && a) { show('feedback'); await enterReview(a); }
  else if (head === 'capture' && a && findPrompt(a) && mayCapture(findPrompt(a))) { show('drill'); enterCapture(findPrompt(a)); }
  else if (head === 'variants' && a && parseVariantId(a) && draftHere()) { const p = parseVariantId(a); show('drill'); enterCapture(variantPrompt(p.ch, p.v, formTotal([p.v], (settings.variantForms || {})[p.ch]))); }
  else if ((head === 'capture' || head === 'variants') && a) { goTo(`#/${head}`, { replace: true }); return; }   // a prompt no longer asked for
  else if (head === 'capture') { show('capture'); await renderCapture(); }
  else if (head === 'cuts') { show('cuts'); const word = a ? decodeURIComponent(a) : null, n = b == null ? null : Number(b) - 1; $('cutUp').href = n == null ? '#/cuts' : `#/cuts/${encodeURIComponent(word)}`; $('cutUp').textContent = n == null ? '← Words' : '← every copy'; await cuts.enter(word, n); }
  else if (head === 'variants') { show('variants'); await renderVariants(); }
  else if (head === 'choose') { show('choose'); await renderChoose(a ? decodeURIComponent(a) : null); }
  else if (head === 'picks') { show('picks'); await renderPicks(); }
  else if (head === 'progress') { show('progress'); await renderProgress(a); }
  else if (head === 'page' && /^[1-3]$/.test(a || '')) { if (!pages.mayWrite(Number(a))) { goTo('#/page', { replace: true }); return; } show('drill'); enterPage(Number(a)); }
  else if (head === 'page' && a) { show('pageread'); await pages.review(a); }
  else if (head === 'page') { show('page'); await pages.enter(); }
  else if (head === 'catalogue') { show('catalogue'); await renderCatalogue(); }
  else if (head === 'calibrate') { show('calibrate'); enterCalibrate(); }
  else if (head === 'fold') { show('fold'); enterFold(); }
  else if (head === 'settings') { show('settings'); enterSettings(); }
  else if (head === 'diag') { show('diag'); enterDiag(); }
  else { renderHome(); show('home'); applyNewer(); }
  window.scrollTo(0, 0);
  if (head === 'settings' && a === 'data') $('settingsData').scrollIntoView();
}
window.addEventListener('hashchange', route);

/* ------------------------------------------------------------- progress */
/* The raw measurements first (one line per READING — comparable across
   scoring versions), then the weekly mean scores (one line per scoring
   version), both from hand-progress.js. `lessonId` narrows to one lesson. */
async function renderProgress(lessonId) {
  const sel = $('progLesson');
  if (!sel.options.length) {
    sel.innerHTML = `<option value="">every lesson</option><option value="page">the page</option>` + LESSONS.filter((l) => l.ready).map((l) => `<option value="${l.id}">${l.id} — ${esc(l.title)}</option>`).join('');
    sel.addEventListener('change', () => { goTo(sel.value ? `#/progress/${sel.value}` : '#/progress', { replace: true }); });
  }
  const onlyPage = lessonId === 'page';
  sel.value = onlyPage || (lessonId && findLesson(lessonId)) ? lessonId : '';
  for (const id of ['progMeasuresHead', 'progMeasSummary', 'progMeasures', 'progScoresHead', 'progSummary', 'progCharts']) $(id).hidden = onlyPage;
  $('progPage').hidden = !!sel.value && !onlyPage;
  let attempts = [];
  try { attempts = await store.listAttempts(); } catch { /* none */ }
  const pick = (a) => !sel.value || String(a.drillKey).startsWith(`${sel.value}/`);
  const series = weeklySeries(attempts, pick);
  const meas = weeklyMeasures(attempts, pick);
  const total = Object.values(series.counts).reduce((n, byWeek) => n + Object.values(byWeek).reduce((m, x) => m + x, 0), 0);
  const breaks = versionBreaks(series);
  const rb = readingBreaks(meas);
  const vlist = (vs) => vs.map((v) => `v${v}`).join(', ');
  $('progMeasSummary').textContent = total
    ? `${total} attempt${total === 1 ? '' : 's'} over ${meas.weeks.length} week${meas.weeks.length === 1 ? '' : 's'}, each measurement in its own unit — lower is better` +
      (rb.length ? ` · measured differently from the week of ${rb.map((b) => `${b.week} (${vlist(b.versions)})`).join(', ')}: those lines are not joined`
        : ` · one way of measuring throughout (scoring ${vlist(meas.versions[meas.readings[0]] || [])}), so every week is comparable`) +
      meas.seams.map((sm) => ` · ${sm.n} first measured under ${sm.through > sm.from ? `v${sm.from}–v${sm.through}` : `v${sm.from}`}, re-measured as v${sm.to}${CHANGED[sm.to] ? ` (${CHANGED[sm.to]})` : ''}`).join('') +
      ' · construction is a count of builds, not a measurement: it is in the scores'
    : 'No attempts yet.';
  $('progSummary').textContent = total
    ? `${total} attempt${total === 1 ? '' : 's'} over ${series.weeks.length} week${series.weeks.length === 1 ? '' : 's'}` +
      (breaks.length ? ` · scoring changed: ${breaks.map((b) => `v${b.version} from the week of ${b.week}`).join(', ')} — earlier weeks are not compared with later ones` : ` · all under scoring v${series.versions[0]}`) +
      series.seams.map((sm) => ` · ${sm.n} first recorded under v${sm.from}, rescored as v${sm.to} (up to the week of ${sm.week})`).join('') +
      (CHANGED[SCORING_VERSION] && series.seams.length ? ` · what v${SCORING_VERSION} changed: ${CHANGED[SCORING_VERSION]}` : '') +
      Object.keys(HEADLINE_GATE).filter((k) => !calibrated(k)).map((k) => ` · overall leaves out ${k} until it has ${CALIBRATION_MIN.attempts} attempts over ${CALIBRATION_MIN.days} or more days (its target rests on ${HEADLINE_GATE[k].attempts})`).join('')
    : 'No attempts yet.';
  // each chart drawn at the width it is shown at (one unit = one CSS px), at most 640
  const width = Math.max(240, Math.min(640, Math.floor($('progCharts').clientWidth || 560)));
  $('progMeasures').innerHTML = MEASURES.filter((k) => meas.measures[k]).map((k) =>
    `<figure class="hd-chart-fig"><figcaption>${esc(MEASURE_INFO[k].label)} <span class="hd-chart-unit">— ${esc(MEASURE_INFO[k].unit)}, lower is better</span></figcaption>${measureChartSvg(meas, k, { width, version: SCORING_VERSION })}</figure>`).join('');
  $('progCharts').innerHTML = METRICS.filter((k) => series.metrics[k]).map((k) =>
    `<figure class="hd-chart-fig"><figcaption>${esc(METRIC_LABELS[k])}</figcaption>${chartSvg(series, k, { current: SCORING_VERSION, width })}</figure>`).join('');
  if (!$('progPage').hidden) await pages.charts($('progPageCharts'), Math.max(240, Math.min(640, Math.floor($('progPageCharts').clientWidth || 560))));
  progWidth = progressWidth();
}
/* the width the charts are drawn for, whichever of them are showing */
const progressWidth = () => Math.max(240, Math.min(640, Math.floor($('progCharts').clientWidth || $('progPageCharts').clientWidth || 560)));
let progWidth = 0;
window.addEventListener('resize', () => {
  if (current.view !== 'progress') return;
  const w = progressWidth();
  if (w !== progWidth) renderProgress(location.hash.split('/')[2]);
});

/* ------------------------------------------------------------ catalogue */
/* The diagnostic read (hand-catalogue.js): every stored attempt and specimen,
   letter by letter. Letters are measured one at a time with a yield between
   them, so the page answers while it works; the result is kept until the
   stored data changes (the count of attempts and specimens). */
let cat = { key: null, report: null, text: '', busy: null };
function mdToHtml(md) {
  const out = [];
  const lines = md.split('\n');
  const inline = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^\|/.test(l)) {
      const rows = [];
      while (i < lines.length && /^\|/.test(lines[i])) rows.push(lines[i++]);
      i--;
      const cells = (r) => r.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const body = rows.filter((r, k) => k !== 1);
      out.push('<table>' + body.map((r, k) => `<tr>${cells(r).map((c) => (k === 0 ? `<th>${inline(c)}</th>` : `<td>${inline(c)}</td>`)).join('')}</tr>`).join('') + '</table>');
    } else if (/^- /.test(l)) {
      const items = [];
      while (i < lines.length && /^- /.test(lines[i])) items.push(lines[i++].slice(2));
      i--;
      out.push('<ul>' + items.map((t) => `<li>${inline(t)}</li>`).join('') + '</ul>');
    } else if (/^## /.test(l)) out.push(`<h2>${inline(l.slice(3))}</h2>`);
    else if (/^# /.test(l)) continue;
    else if (l.trim()) out.push(`<p>${inline(l)}</p>`);
  }
  return out.join('');
}
function drawCatalogueLetter(canvas, e) {
  const cv = canvasFor(canvas);
  const { ctx } = cv;
  const ov = e.overlay;
  const all = ov.frames.flat().flatMap((st) => st.pts);
  let u0 = 0, u1 = 1, v0 = -RULE.desc, v1 = 2;
  for (const q of all) { if (q[0] < u0) u0 = q[0]; if (q[0] > u1) u1 = q[0]; if (q[1] < v0) v0 = q[1]; if (q[1] > v1) v1 = q[1]; }
  u0 -= 0.25; u1 += 0.25; v0 -= 0.25; v1 += 0.25;
  const k = Math.min(cv.w / (u1 - u0), cv.h / (v1 - v0));
  const ox = (cv.w - (u1 - u0) * k) / 2 - u0 * k, oy = (cv.h - (v1 - v0) * k) / 2 + v1 * k;
  const X = (u) => ox + u * k, Y = (v) => oy - v * k;
  const col = colors();
  ctx.clearRect(0, 0, cv.w, cv.h);
  ctx.strokeStyle = col.baseline; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, Y(0)); ctx.lineTo(cv.w, Y(0)); ctx.stroke();
  ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(0, Y(1)); ctx.lineTo(cv.w, Y(1)); ctx.stroke(); ctx.setLineDash([]);
  // the raw ink, a hairline (every sample a vertex: traceStroke draws the polyline as stored)
  ctx.globalAlpha = Math.max(0.1, Math.min(0.45, 2 / ov.frames.length));
  inkStyle(ctx, col.ink, 1);
  for (const f of ov.frames) for (const st of f) { ctx.beginPath(); traceStroke(ctx, st.pts.map(([u, v]) => [X(u), Y(v)])); ctx.stroke(); }
  ctx.globalAlpha = 1;
  if (ov.median) { inkStyle(ctx, col.accent, 2); for (const st of ov.median) { ctx.beginPath(); traceStroke(ctx, st.map(([u, v]) => [X(u), Y(v)])); ctx.stroke(); } }
}
function letterCard(e) {
  const b = e.build, n = e.n, m = e.measured;
  const lines = [
    `<span class="hd-cat-v">n ${n}</span>${m < n ? ` (${m} measured, evenly through time)` : ''} · ${e.days} day${e.days === 1 ? '' : 's'} · ${e.records} record${e.records === 1 ? '' : 's'}${e.sources.capture ? ` (${e.sources.capture} from capture)` : ''}`,
    e.scatter != null ? `scatter <span class="hd-cat-v">${(100 * e.scatter).toFixed(1)}%</span> (n ${m})${e.rank ? ` · rank ${e.rank} of ${cat.report.catalogue.ranked.length}` : ` · not ranked (${RANK_MIN_N} needed)`}` : 'scatter: one instance, nothing to compare',
    `forms: <span class="hd-cat-v">${esc(verdictText(e))}</span>`,
  ];
  if (b) lines.push(`build: ${b.modalCount} stroke${b.modalCount === 1 ? '' : 's'} in ${Math.round(100 * b.countShare)}% · ${esc(b.modalOrder)} in ${Math.round(100 * b.orderShare)}% of ${b.sameCountN}` +
    (b.dirShare != null ? ` · same turn in ${Math.round(100 * b.dirShare)}% of ${b.dirN}` : '') + (b.twoWays ? ` · <span class="hd-cat-v">built two ways</span>: ${b.groups.slice(0, 2).map((g) => `${esc(g.order)} (${g.n})`).join(' / ')}` : ''));
  const vs = [];
  if (e.vs && e.vs.height) vs.push(`top ${e.vs.height.ratio != null ? e.vs.height.ratio.toFixed(2) : '—'}× the x-height (n ${e.vs.height.n})`);
  if (e.vs && e.vs.depth) vs.push(`descends ${e.vs.depth.ratio != null ? e.vs.depth.ratio.toFixed(2) : '—'}× (n ${e.vs.depth.n})`);
  if (e.vs && e.vs.slant) vs.push(`slant ${e.vs.slant.diff >= 0 ? '+' : ''}${e.vs.slant.diff != null ? e.vs.slant.diff.toFixed(1) : '—'}° from the stem letters (n ${e.vs.slant.n})` +
    (e.vs.slant.lowConfidence ? ' <span class="hd-cat-v">low confidence: no stem</span>' : ''));
  if (e.vs && e.vs.width) vs.push(`width ${e.vs.width.ratio != null ? e.vs.width.ratio.toFixed(2) : '—'}× (n ${e.vs.width.n})`);
  if (vs.length) lines.push(vs.join(' · ') + (e.outliers && e.outliers.length ? ` · <span class="hd-cat-v">${e.outliers.join(', ')}</span>` : ''));
  if (e.ready) lines.push(e.ready.ok ? 'meets its bar' : `provisional: wants ${e.ready.want} over ${e.ready.wantDays} days, has ${e.ready.n} over ${e.ready.days}`);
  return `<figure class="hd-cat-card" data-letter="${esc(e.ch)}"><h3>${esc(e.ch)}</h3>${e.overlay ? '<canvas></canvas>' : ''}${lines.map((t) => `<p>${t}</p>`).join('')}</figure>`;
}
async function renderCatalogue() {
  let attempts = [], specimens = [];
  try { attempts = await store.listAttempts(); specimens = await store.listSpecimens(); } catch { /* none */ }
  const key = `${attempts.length}/${specimens.length}/${attempts.reduce((m, a) => Math.max(m, a.createdAt || 0), 0)}`;
  if (cat.key !== key || !cat.report) {
    if (!attempts.length && !specimens.length) {
      cat = { key, report: null, text: '', busy: null };
      $('catStatus').textContent = 'Nothing stored yet: write a drill or a capture prompt first.';
      $('catRank').innerHTML = ''; $('catLetters').innerHTML = ''; $('catRest').innerHTML = '';
      return;
    }
    const mine = (cat.busy = {});
    const records = recordsOf({ attempts, specimens, calibrations: settings.calibrations || {} });
    const inst = instancesOf(records);
    const byCh = new Map();
    for (const i of inst.natural) { if (!byCh.has(i.ch)) byCh.set(i.ch, []); byCh.get(i.ch).push(i); }
    const letters = [];
    let k = 0;
    for (const [ch, list] of byCh) {
      $('catStatus').textContent = `measuring ${++k} of ${byCh.size} letters…`;
      await new Promise((r) => setTimeout(r, 0));
      if (cat.busy !== mine) return;           // another render took over
      letters.push(letterEntry(ch, list));
    }
    $('catStatus').textContent = 'scoring every attempt with this engine…';
    await new Promise((r) => setTimeout(r, 0));
    if (cat.busy !== mine) return;
    const report = analyse(finishCatalogue(letters, inst, records), records);
    cat = { key, report, text: reportText(report, { generatedAt: new Date().toISOString().slice(0, 10) }), busy: null };
  }
  if (current.view !== 'catalogue') return;
  const c = cat.report.catalogue;
  $('catStatus').textContent = `${c.records} records over ${c.days} day${c.days === 1 ? '' : 's'} · ${c.instances} letters read · ${c.letters.length} distinct · ${c.ranked.length} ranked`;
  const sections = cat.text.split(/\n(?=## )/);
  const first = sections.slice(1, 2).join('\n'), rest = sections.slice(2).join('\n');
  $('catRank').innerHTML = mdToHtml(first);
  $('catRest').innerHTML = mdToHtml(rest);
  const ordered = [...c.ranked, ...c.unranked];
  $('catLetters').innerHTML = ordered.map(letterCard).join('');
  for (const e of ordered) {
    if (!e.overlay) continue;
    const el = document.querySelector(`.hd-cat-card[data-letter="${CSS.escape(e.ch)}"] canvas`);
    if (el) drawCatalogueLetter(el, e);
  }
}
$('catCopy').addEventListener('click', async () => {
  if (!cat.text) return;
  try { await navigator.clipboard.writeText(cat.text); $('catCopied').textContent = 'copied'; } catch { $('catCopied').textContent = 'the clipboard refused: use download'; }
});
$('catDownload').addEventListener('click', () => {
  if (!cat.text) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([cat.text + '\n'], { type: 'text/markdown' }));
  a.download = `hand-catalogue-${new Date().toISOString().slice(0, 10)}.md`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

/* ----------------------------------------------------------------- home */
function lessonPassed(lesson) {
  return lesson.drills.every((d) => { const p = progress.drills[drillKey(lesson.id, d.id)]; return p && p.best != null && p.best >= settings.threshold; });
}
/* The streak line: today against the daily target, the current run of days
   that met it (an unfinished today never breaks it) and the best run. */
async function renderStreak() {
  let attempts = [];
  try { attempts = await store.listAttempts(); } catch { /* none */ }
  const s = streak(dailyCounts(attempts), settings.dailyTarget, Date.now());
  const days = (n) => `${n} day${n === 1 ? '' : 's'}`;
  $('streakLine').textContent = `today ${s.today} of ${s.target}${s.metToday ? ' — target met' : ''} · streak ${days(s.current)}` +
    (s.current && !s.metToday ? ' (today not counted yet)' : '') + ` · best ${days(s.best)}`;
}
/* Today: the first drill not yet passed, in lesson order — what to do in a
   spare minute. Folded (phone mode) it is told, not linked: drills are
   written unfolded. */
function todayDrill() {
  for (const l of LESSONS.filter((x) => x.ready)) {
    if (lessonPassed(l)) continue;
    const d = l.drills.find((x) => { const p = progress.drills[drillKey(l.id, x.id)]; return !(p && p.best != null && p.best >= settings.threshold); });
    if (d) return { lesson: l, drill: d, passed: l.drills.filter((x) => { const p = progress.drills[drillKey(l.id, x.id)]; return p && p.best != null && p.best >= settings.threshold; }).length };
  }
  return null;
}
function renderToday() {
  const t = todayDrill();
  const host = $('todayLine'), btn = $('startWriting');
  if (!t) {
    host.textContent = 'Every built lesson passed.';
    btn.href = '#/lessons'; btn.textContent = 'pick a lesson to write';
  } else {
    const p = progress.drills[drillKey(t.lesson.id, t.drill.id)];
    host.textContent = `${t.lesson.id} ${t.lesson.title} — next, ${t.drill.text}${p && p.best != null ? ` (best ${p.best})` : ' (not tried)'} · ${t.passed} of ${t.lesson.drills.length} drills passed`;
    btn.href = `#/drill/${t.lesson.id}/${t.drill.id}`;
    btn.textContent = `start writing — ${t.drill.text}`;
  }
  // writing left unfinished (a fold, a reload, a walk away): never discarded, offered back
  const drafts = Object.entries(loadDrafts()).filter(([, d]) => d && Array.isArray(d.strokes) && d.strokes.length).sort((a, b) => b[1].at - a[1].at);
  const r = $('resumeLine');
  r.hidden = !drafts.length;
  if (drafts.length) {
    r.innerHTML = 'Unfinished: ' + drafts.slice(0, 3).map(([hash, d]) =>
      `<a href="${esc(hash)}">${esc(draftLabel(hash))} (${d.strokes.length} stroke${d.strokes.length === 1 ? '' : 's'} kept)</a>`).join(' · ');
  }
}
/* The screen in hand, asked for on home until it is measured: which one it is, and that another one's measurement is not its. */
function showCalNotice() {
  $('calNotice').hidden = !!settings.calibrated;
  const name = scr.role.role === 'inner' ? 'The inner screen' : scr.role.role === 'outer' ? 'The outer screen' : 'This screen', n = Object.keys(settings.calibrations || {}).filter((k) => k !== scr.key).length;
  $('calNoticeText').textContent = `${name} (${scr.w} × ${scr.h}) has not been measured.${n ? ` ${scr.role.role === 'inner' ? 'The outer one' : 'Another one'} has, but each keeps its own: until this one is, every word written on it is stored at ${scr.cal.source === 'borrowed' ? 'the other screen’s scale' : 'a guessed scale'}.` : ' The ruled lines are sized in millimetres, and each screen of a folding phone has to be measured once against a real ruler.'}`;
}
/* Home: today's practice first, then the rest of /hand by what it is for, each
   entry with one line of state (docs/hand-navigation.md). */
function renderHome() {
  showCalNotice();
  renderStreak();
  renderToday();
  const ready = LESSONS.filter((l) => l.ready);
  const passed = ready.filter(lessonPassed).length;
  const t = todayDrill();
  $('menuLessons').textContent = `${passed} of ${ready.length} passed${t ? ` · ${t.lesson.id} ${t.lesson.title} next` : ''}`;
  $('menuPage').textContent = pages.line();
  $('menuCalibrate').textContent = settings.calibrated ? 'this screen is measured' : 'not measured yet';
  $('menuFold').textContent = foldText();
  $('foldNotice').hidden = !(settings.calibrated && scr.role.role === 'inner' && crease && crease.by !== 'measured');
  renderMenuTasks();
}
/* The two resumable tasks on home: the list of words being written and the chooser. */
async function renderMenuTasks() {
  let specimens = [];
  try { specimens = await store.listSpecimens(); } catch { /* none */ }
  if (current.view !== 'home') return;
  recut().then((r) => { if (r.cut && current.view === 'home') renderMenuTasks(); });
  const ss = sessionState(specimens), written = specimens.filter((sp) => sp.set === WORD_SET).length;
  $('menuCuts').textContent = checkLine(copiesOf(specimens)).text;
  $('menuCapture').textContent = ss ? `${ss.done.length} of ${ss.words.length} in this list · next: ${ss.next}` : `${written} written · never scored`;
  const cp = chooserProgress(settings.targetPicks || {}, lettersHeld(coverNow(specimens)));
  $('menuChoose').textContent = progressLine(cp);
  const row = $('menuChooseNextRow');
  row.hidden = cp.decided === cp.total;
  if (!row.hidden) row.innerHTML = nextLetterLink(cp, 'hd-menu-a hd-menu-a--next');
}
/* "3 of 26 lowercase decided · 0 of 26 capitals" — the one wording, home and chooser. Decided: one letter taken. */
function progressLine(cp) {
  const redo = toRedo(settings).length;
  return `${cp.lower.decided} of ${cp.lower.total} lowercase decided · ${cp.upper.decided} of ${cp.upper.total} capitals` + (cp.decided === cp.total ? ' — every letter decided' : ` · ${cp.ready + cp.thin} open to choose${cp.grouped ? `, ${cp.grouped} of them chosen only as a group so far` : ''}${cp.thin ? `, ${cp.thin} of them with fewer than ${READY_N} clean examples` : ''}${cp.waiting ? `; ${cp.waiting} not in a clean cut word yet` : ''}`) + (redo ? ` · ${redo} to choose again` : '');
}
/* Where the chooser stands, its next letter being the one after `ch`: a letter she passes over does not come straight back. */
const nextAfter = (ch) => chooserProgress(settings.targetPicks || {}, lettersHeld(coverNow(choose.all)), ch);
/* The next letter that can be chosen; with none left, the words that would make another ready. */
function nextLetterLink(cp, cls, showing = null) {
  return cp.next
    ? `<a class="${cls}" data-next-letter="${esc(cp.next)}" href="#/choose/${encodeURIComponent(cp.next)}"><span class="hd-menu-name">next to choose: ${esc(letterName(cp.next))}</span><span class="hd-menu-state">${showing === cp.next ? 'this one' : familyOf(cp.next).title}</span></a>`
    : `<a class="${cls}" data-next-words href="#/capture"><span class="hd-menu-name">the letters left are in no clean cut word yet</span><span class="hd-menu-state">capture words</span></a>`;
}
function renderLessons() {
  const ol = $('lessonList');
  ol.innerHTML = '';
  LESSONS.forEach((l, i) => {
    const li = document.createElement('li');
    const prev = i > 0 ? LESSONS[i - 1] : null;
    const bests = l.drills.map((d) => progress.drills[drillKey(l.id, d.id)]).filter((p) => p && p.best != null);
    let state;
    if (!l.ready) state = 'not built yet';
    else if (lessonPassed(l)) state = `<b>passed</b>${bests.length}/${l.drills.length} drills`;
    else if (prev && prev.ready && !lessonPassed(prev)) state = `${bests.length}/${l.drills.length} drills<br>after ${prev.id} &mdash; skip ahead any time`;
    else state = `${bests.length}/${l.drills.length} drills`;
    const tag = l.ready ? 'a' : 'div';
    li.innerHTML = `<${tag} class="hd-item${l.ready ? '' : ' hd-item--off'}"${l.ready ? ` href="#/lesson/${l.id}"` : ''}>
      <span class="hd-item-num">${l.id}</span>
      <span class="hd-item-title">${esc(l.title)}</span>
      <span class="hd-item-state">${state}</span>
      <span class="hd-item-meta">${esc(l.drills.map((d) => d.text).join(' · '))}</span>
    </${tag}>`;
    ol.append(li);
  });
}

/* --------------------------------------------------------------- lesson */
/* The bake-off (L6): each candidate's shape scatter over its attempts under
   this scoring version, ranked. Reported, never chosen. */
async function bakeoffResults(lesson) {
  const out = [];
  for (const g of lesson.bakeoff || []) {
    const cands = [];
    for (const id of g.drills) {
      const d = findDrill(lesson.id, id);
      let list = [];
      try { list = await store.listAttempts(drillKey(lesson.id, id)); } catch { /* none */ }
      const mine = list.filter((a) => store.versionOf(a) === SCORING_VERSION);
      // an ampersand attempt whose bar did not cross the body in every repetition
      // is left out (Eva, Dec 4): the bake-off measures the orientation alone
      const kept = mine.filter((a) => barCrossesAll(a.scores));
      const scatters = kept.map((a) => a.scores && a.scores.metrics && a.scores.metrics.shape && a.scores.metrics.shape.value).filter((x) => Number.isFinite(x));
      cands.push({ id, label: d.variant || id, scatters, leftOut: mine.length - kept.length });
    }
    out.push({ group: g, result: bakeOff(cands) });
  }
  return out;
}
function bakeoffLine({ group, result }) {
  const parts = result.ranked.map((r) => (r.n ? `${r.label} ${(100 * r.mean).toFixed(1)}% (${r.n} attempt${r.n === 1 ? '' : 's'})` : `${r.label} not tried`));
  const head = result.settled
    ? `Most consistent ${group.label} so far: <b>${esc(result.leader.label)}</b> — the lowest shape scatter, every candidate at ${BAKEOFF_MIN}+ attempts.`
    : result.leader ? `Lowest shape scatter so far: ${esc(result.leader.label)} — not settled until every candidate has ${BAKEOFF_MIN} attempts.`
      : `No attempts yet.`;
  return `<p><b>${esc(group.label)}</b> — ${head}</p><p>${esc(parts.join(' · '))}</p>` + leftOutLine(result);
}
function leftOutLine(result) {
  const lo = result.ranked.filter((r) => r.leftOut);
  return lo.length ? `<p class="hd-bake-out">${esc(`Left out: ${lo.map((r) => `${r.label} ${r.leftOut}`).join(', ')} attempt(s) whose bar did not cross the body in every repetition. Both candidates are drilled with the bar through, so only the orientation differs.`)}</p>` : '';
}
async function renderBakeoff(lesson) {
  const host = $('bakeoff');
  host.hidden = !lesson.bakeoff;
  if (!lesson.bakeoff) { host.innerHTML = ''; return; }
  const res = await bakeoffResults(lesson);
  host.innerHTML = `<h2>The bake-off</h2><p>Shape scatter, lower is more consistent, over attempts under scoring v${SCORING_VERSION}. This page reports the measurement; it does not choose.</p>` + res.map(bakeoffLine).join('');
}

function renderLesson(lesson) {
  current.lesson = lesson;
  renderBakeoff(lesson);
  $('lessonEyebrow').textContent = `Lesson ${lesson.id.slice(1)} — ${lesson.family}`;
  $('lessonTitle').textContent = lesson.title;
  $('lessonSub').textContent = '— a warm-up rhythm, then each letter, then the letters in a word. Write the repetitions in a row along the lines, a space between each.';
  // the outer screen is for reviewing: it lists the drills and offers none
  const outer = false;   // drills are open on every screen (Eva, Dec 16)
  $('lessonOuter').hidden = true;
  const ol = $('drillList');
  ol.innerHTML = '';
  for (const d of lesson.drills) {
    const p = progress.drills[drillKey(lesson.id, d.id)];
    const li = document.createElement('li');
    const prev = earlierText(p);
    const state = (p && p.best != null ? `<b>${p.best}</b>best · ${p.attempts} tr${p.attempts === 1 ? 'y' : 'ies'}` : 'not tried')
      + (prev ? `<br><span class="hd-item-earlier">not compared: ${esc(prev)}</span>` : '');
    const tag = outer ? 'div' : 'a';
    li.innerHTML = `<${tag} class="hd-item"${outer ? '' : ` href="#/drill/${lesson.id}/${d.id}"`}>
      <span class="hd-item-num">${d.kind === 'rhythm' ? 'warm' : d.kind}</span>
      <span class="hd-item-glyph">${esc(d.text)}</span>
      <span class="hd-item-state">${state}</span>
      <span class="hd-item-meta">${d.reps} × ${d.kind === 'rhythm' ? 'rows of ' : ''}${esc(d.text)}${d.note ? ' — ' + esc(d.note) : ''}</span>
    </${tag}>`;
    ol.append(li);
  }
}

/* --------------------------------------------------------------- drafts
   Unsaved writing is never discarded by folding, rotating or a reload: every
   stroke that ends is kept in a draft per route (and the screen it was written
   on, since coordinates are that surface's). A draft comes back when the drill
   is opened again on the same screen; it goes when the drill is scored or
   saved, or cleared by hand (clear, or undo to nothing). */
const DRAFTS_KEY = 'hand.drafts.v1';
let entering = false;   // a route change empties the surface: that is not the writer clearing it
/* Strokes are in the coordinates of the surface they were written on, so a
   draft is filed under THAT screen — not the one the page has just switched
   to (a stroke cut by a fold is saved after the switch). */
/* ... and under the way up it was held: a line written sideways does not fit
   an upright surface. LATTICE = screen key + orientation. */
let surfaceKey = null;  // the lattice the surface was last sized for
let surfaceCal = null;  // ... and its scale then: a stroke cut by a fold belongs to the screen it left
let strokesKey = null;  // the lattice the strokes in memory were written on
/* The scale the strokes in memory were written at. Calibrating with a draft
   open must not move the lines under it, or relabel it as measured: it keeps
   its own scale until it is scored, saved or cleared. */
let strokesCal = null;  // { ...calibration record, xHeightMm }
const writingCal = () => strokesCal || scr.cal;
const latticeOf = (key, landscape) => `${key}|${landscape ? 'landscape' : 'portrait'}`;
const latticeNow = () => { const v = layoutView(); return latticeOf(scr.key, v.w >= v.h); };
/* A draft from before Dec 22 names only the screen Safari reported, which was
   the outer one whichever was open: its surface says which it was. */
function draftLattice(x) {
  if (x.lattice) return x.lattice;
  const size = screenSizeOf(x.screenKey);
  const key = size && !fitsScreen(x.cssW, x.cssH, size) ? resolveScreen({ screenW: size[0], screenH: size[1], viewW: x.cssW, viewH: x.cssH, dpr: Number(x.screenKey.split('@')[1]) }).key : x.screenKey;
  return latticeOf(key, x.cssW >= x.cssH);
}
function sizeSurface() { surface.size(); surfaceKey = latticeNow(); surfaceCal = scr.cal; }
function loadDrafts() { try { const d = JSON.parse(localStorage.getItem(DRAFTS_KEY)); return d && typeof d === 'object' ? d : {}; } catch { return {}; } }
function saveDrafts(d) { try { localStorage.setItem(DRAFTS_KEY, JSON.stringify(d)); } catch { /* full: the strokes are still on the page */ } }
/* A draft entry is the writing of ONE screen; where the other screen also has
   unsaved writing for the same route (writing is open on both screens now),
   it rides along in `others`, so writing on one screen never overwrites what
   the other still holds. */
const draftPool = (e) => (e ? [e, ...(Array.isArray(e.others) ? e.others : [])].filter((x) => x && Array.isArray(x.strokes) && x.strokes.length) : []);
function draftWith(pool) {
  if (!pool.length) return null;
  const [top, ...rest] = pool;
  return { screenKey: top.screenKey, lattice: top.lattice, cal: top.cal, cssW: top.cssW, cssH: top.cssH, at: top.at, strokes: top.strokes, ...(rest.length ? { others: rest.map(({ others, ...x }) => x) } : {}) };
}
function saveDraft() {
  if (entering || current.view !== 'drill' || !surface) return;
  const d = loadDrafts(), k = location.hash;
  if (surface.strokes.length) {
    if (!strokesKey) strokesKey = surfaceKey || latticeNow();
    if (!strokesCal) strokesCal = { ...(surfaceCal || scr.cal), xHeightMm: settings.xHeightMm };
  } else {
    strokesKey = null;
    if (strokesCal) { strokesCal = null; sizeSurface(); }   // nothing left at the old scale: this screen's own again
  }
  const mine = surface.strokes.length ? strokesKey : latticeNow();
  const kept = draftPool(d[k]).filter((x) => draftLattice(x) !== mine);
  const pool = surface.strokes.length
    ? [{ screenKey: strokesKey.split('|')[0], lattice: strokesKey, cal: strokesCal, cssW: surface.css.w, cssH: surface.css.h, at: Date.now(), strokes: surface.strokes.map((s) => ({ pointerType: s.pointerType, pointerId: s.pointerId, samples: s.samples })) }, ...kept]
    : kept;
  const e = draftWith(pool);
  if (e) d[k] = e; else delete d[k];
  saveDrafts(d);
}
/* scoring or saving ends THIS lattice's writing for the route; the others' stays */
function dropDraft(hash) {
  const d = loadDrafts();
  if (!d[hash]) return;
  const e = draftWith(draftPool(d[hash]).filter((x) => draftLattice(x) !== (strokesKey || latticeNow())));
  if (e) d[hash] = e; else delete d[hash];
  saveDrafts(d);
}
/* take the strokes off the surface without that being a clear by hand */
function emptySurface() { entering = true; surface.clear(); entering = false; strokesKey = null; strokesCal = null; }
function restoreDraft() {
  if (current.view !== 'drill' || !surface || surface.strokes.length || surface.writing) return false;
  const dr = draftPool(loadDrafts()[location.hash]).find((x) => draftLattice(x) === latticeNow());
  if (!dr) return false;
  strokesKey = draftLattice(dr);
  strokesCal = dr.cal || null;
  if (strokesCal) sizeSurface();
  surface.load(dr.strokes.map((s) => ({ ...s, samples: s.samples })));
  updateCount();
  return true;
}
/* On another lattice the strokes in memory would be drawn on the wrong lines:
   file them (the draft) and take them off the surface until theirs is back. */
function stashIfMoved() {
  if (current.view !== 'drill' || !surface || !surface.strokes.length || !strokesKey || strokesKey === latticeNow()) return;
  saveDraft();
  emptySurface();
  sizeSurface();
}
/* writing for this route that waits on another screen or the other way up */
function waitingStrokes() { return draftPool(loadDrafts()[location.hash]).filter((x) => draftLattice(x) !== latticeNow()).reduce((n, x) => n + x.strokes.length, 0); }
function draftLabel(hash) {
  const [, kind, a, b] = hash.split('/');
  if (kind === 'drill') { const d = findDrill(a, b); return d ? `${a} ${d.text}` : hash; }
  if (kind === 'capture') { const p = findPrompt(a); return p ? `capture ${letterName(p.text)}` : hash; }
  if (kind === 'page') return pages.label(a);
  if (kind === 'variants') { const p = parseVariantId(a); return p ? formLabel(p.ch, p.v, formTotal([p.v], (settings.variantForms || {})[p.ch])) : hash; }
  return hash;
}

/* the note under the surface: testing input, no calibration, and the panel
   measured against its target — reported, never fixed by shrinking the lines */
let panel = null;
function updateNote() {
  if (!surface) return;
  panel = surface.css.h > 0 ? panelReport(surface.css.w, surface.css.h, writingCal().pxPerMm, settings.xHeightMm, ruledRows) : null;
  const c = writingCal();
  const short = panel && panel.short && c.source === 'measured' && !current.page;
  const few = current.page && surface.css.h > 0 && surface.baselines.length < current.page.lines.length;
  const waiting = waitingStrokes();
  const note = $('inputNote');
  const zoomed = Math.abs(scr.zoom - 1) > 0.01;
  note.hidden = !(settings.allowFinger || c.source !== 'measured' || short || few || zoomed || waiting);
  note.textContent = [
    settings.allowFinger ? 'finger & mouse input on (testing)' : '',
    c.source !== 'measured' ? `! this screen is not calibrated — the scale is ${calText(c)}, and is recorded as ${c.source === 'guess' ? 'a guess' : 'borrowed'}` : '',
    waiting ? `${waiting} stroke${waiting === 1 ? '' : 's'} kept from another layout: they come back when you fold or turn back` : '',
    zoomed ? `page zoomed ×${scr.zoom.toFixed(2)} — line sizes are off until you pinch back to 100 %` : '',
    few ? `only ${surface.baselines.length} line${surface.baselines.length === 1 ? '' : 's'} fit here: write as far as the page goes, or turn the phone` : '',
    short ? `panel ${panel.widthMm.toFixed(0)} × ${panel.heightMm.toFixed(0)} mm: ${panel.rows} row${panel.rows === 1 ? '' : 's'} at ${panel.xHeightMm} mm (target ~${PANEL_TARGET.widthMm} mm, ~${PANEL_TARGET.rows} rows — the lines are not shrunk to fit)` : '',
  ].filter(Boolean).join(' · ');
}

/* ---------------------------------------------------------------- drill */
let surface = null;
function ensureSurface() {
  if (surface) return surface;
  surface = createSurface($('surfaceHost'), {
    settings: () => (strokesCal ? { ...settings, pxPerMm: strokesCal.pxPerMm, xHeightMm: strokesCal.xHeightMm || settings.xHeightMm } : settings),
    colors,
    // a page has its own ruling: wider rows, fainter in its second stage, none in its third
    rows: (h, xh) => (current.page ? pageRows(h, xh) : ruledRows(h, xh)),
    rules: (ctx, ...rest) => {
      const how = current.page ? stageOf(current.page.n).rules : 'ruled';
      if (how === 'none') return;
      ctx.save(); if (how === 'faded') ctx.globalAlpha = FADED; drawRules(ctx, ...rest); ctx.restore();
    },
    onChange: () => { if (!entering && current.page) pages.touch(); if (!entering && scr.cal.source !== 'measured' && !calAsked()) skipCal(); lastInk = Date.now(); saveDraft(); updateCount(); },
    onStale: () => { layoutViewport(); laidOut = layoutSignature(); refreshWriting(); },
  });
  window.__hand.surface = surface;
  return surface;
}
function enterDrill(lesson, drill) {
  layoutViewport();
  const same = current.drill === drill && current.lesson === lesson && !current.capture;
  current.lesson = lesson; current.drill = drill; current.capture = current.page = null; $('pageText').hidden = true;
  $('btnScore').textContent = 'score';
  ensureSurface();
  if (!same) emptySurface();
  $('drillBack').href = `#/lesson/${lesson.id}`;
  $('drillGlyph').textContent = drill.text;
  $('drillAsk').textContent = drill.scoring === 'signature'
    ? (settings.signatureLimitMs
      ? `sign ${drill.reps} times, a wide space between each — each within ${(settings.signatureLimitMs / 1000).toFixed(1)} s`
      : `calibrating: sign ${SIG_CALIBRATION_REPS} times at your natural speed, a wide space between each — no time limit this once; the median sets your limit`)
    : drill.kind === 'rhythm'
      ? `write ${drill.reps} rows of ${drill.text}`
      : `write ${drill.text} × ${drill.reps}, in a row, a space between each`;
  $('drillNote').textContent = drill.note || '';
  $('lineKey').hidden = !!settings.keySeen;
  if (!settings.keySeen) drawKey();
  requestAnimationFrame(() => { layoutViewport(); laidOut = layoutSignature(); refreshWriting(); });
}
/* Capture mode: the drill surface with a specimen prompt and a save, no score. */
function enterCapture(prompt) {
  layoutViewport();
  // a variant prompt object is rebuilt on every route: compare by id
  const same = current.capture && current.capture.id === prompt.id;
  current.capture = prompt; current.lesson = current.page = null; current.drill = promptDrill(prompt); $('pageText').hidden = true;
  ensureSurface();
  if (!same) emptySurface();
  $('btnScore').textContent = 'save';
  $('drillBack').href = prompt.variant ? '#/variants' : '#/capture';
  $('drillGlyph').textContent = prompt.text;   // the letter or word alone: never a form's label, never the other case
  $('drillAsk').textContent = `write ${prompt.label || letterName(prompt.text)} × ${prompt.reps}, in a row, a space between each`;
  const ws = settings.wordSession, at = ws && prompt.set === WORD_SET ? ws.words.indexOf(prompt.text) : -1;
  $('drillNote').textContent = (at >= 0 ? `Word ${at + 1} of ${ws.words.length}. Write it as you would in a sentence. ` : '') + 'Not scored — kept for the font, stroke order and timing included.';
  $('lineKey').hidden = !!settings.keySeen;
  if (!settings.keySeen) drawKey();
  requestAnimationFrame(() => { layoutViewport(); laidOut = layoutSignature(); refreshWriting(); });
}
/* One stage of a page (hand-page.js): the same surface and the same drafts, its own ruling and words, no letters scored. */
const pages = mountPages({ $, esc, goTo, newId: store.newId, canvasFor, colors, here: {
  showing: (view) => current.view === view,
  kept: (hash) => draftPool(loadDrafts()[hash]),
  dropKept: (hash) => { const d = loadDrafts(); delete d[hash]; saveDrafts(d); },
  room: () => pageRoom(),
} });
/* What a page has to be written in, in x-heights across and rows down. From the window and never from the surface: the
   words over the surface take room from it, so they must not depend on how much is left. BAR and WORDS are hand.css's
   .hd-bar (two rows of it on a narrow screen) and .hd-page-text. */
const PAGE_BAR = [57, 95], PAGE_WORDS = { pad: 15, line: 19.5 };
function pageRoom() {
  const v = layoutView(), n = readInsets(), c = plan && plan.canvas, xh = writingCal().pxPerMm * writtenXh();
  return { width: (c ? c.w : v.w - n.left - n.right) / xh, rows: c ? pageRows(c.h, xh).length : rowsWithWords(v.h - n.top - n.bottom - PAGE_BAR[v.w <= 600 ? 1 : 0] - PAGE_WORDS.pad, xh, PAGE_WORDS.line) };
}
function askPage() {
  if (current.view !== 'drill' || !current.page) return;
  const room = pageRoom();
  current.page.lines = pages.ask(current.page.n, room);
}
function enterPage(n) {
  layoutViewport();
  const session = pages.session().id, same = current.page && current.page.n === n && current.page.session === session;
  current.page = { n, session, lines: [] }; current.capture = current.lesson = current.drill = null;
  ensureSurface();
  if (!same) emptySurface();
  $('btnScore').textContent = stageOf(n + 1) ? 'next' : 'finish';
  $('drillBack').href = '#/page';
  $('drillNote').textContent = ''; $('pageText').hidden = false; $('lineKey').hidden = true;
  requestAnimationFrame(() => { layoutViewport(); laidOut = layoutSignature(); refreshWriting(); });
}
async function savePage() {
  const { n, lines } = current.page, geom = surfaceGeometry(), cal = writingCal(), inp = inputRecord(surface.strokes, surface.stats);
  $('btnScore').disabled = true;
  const stage = {
    stage: n, rules: stageOf(n).rules, createdAt: Date.now(), timeOrigin: performance.timeOrigin, lines,
    surface: { xh: geom.xh, baselines: geom.baselines, pitch: PITCH, pxPerMm: cal.pxPerMm, calibrated: cal.source === 'measured', xHeightMm: writtenXh(), inkWidthMm: settings.inkWidthMm,
      cssWidth: surface.css.w, cssHeight: surface.css.h, dpr: surface.dpr, screenKey: scr.key },
    pressureSupported: inp.pressureSupported, scale: scaleNow(), config: configNow(),
    input: { coalescedSupported: surface.stats.coalescedSupported, userAgent: navigator.userAgent, ...inp },
    fields: FIELDS, strokes: surface.strokes.map((s) => ({ pointerType: s.pointerType, samples: s.samples })),
  };
  let next;
  try { next = await pages.save(stage); } catch (e) { console.warn('could not store the page', e); $('drillAsk').textContent = 'this page could not be saved: try again'; $('btnScore').disabled = false; return; }   // the ink stays where it is
  dropDraft(location.hash);
  emptySurface();
  goTo(next, { replace: true });
}
async function saveSpecimen() {
  const prompt = current.capture;
  const geom = surfaceGeometry();
  // measured from this session's own samples (hand-device.js): never assumed
  const inp = inputRecord(surface.strokes, surface.stats);
  const sp = {
    id: store.newId(), promptId: prompt.id, set: prompt.set, text: prompt.text, repsAsked: prompt.reps,
    ...(prompt.variant ? { variant: prompt.variant } : {}),
    createdAt: Date.now(), timeOrigin: performance.timeOrigin,
    surface: { xh: geom.xh, baselines: geom.baselines, pxPerMm: writingCal().pxPerMm, calibrated: writingCal().source === 'measured', xHeightMm: writtenXh(),
      inkWidthMm: settings.inkWidthMm, cssWidth: surface.css.w, cssHeight: surface.css.h, dpr: surface.dpr, rule: RULE },
    device: { userAgent: navigator.userAgent, dpr: surface.dpr, coalescedSupported: surface.stats.coalescedSupported, ...inp },
    pressureSupported: inp.pressureSupported,
    scale: scaleNow(),
    config: configNow(),
    fields: FIELDS,
    strokes: surface.strokes.map((s) => ({ pointerType: s.pointerType, samples: s.samples })),
  };
  // stored as written, and she goes on; a word's letters are cut apart behind her (recut)
  try { await store.putSpecimen(sp); } catch (e) { console.warn('could not store specimen', e); return; }
  wordsChanged();
  recut();
  dropDraft(location.hash);
  emptySurface();
  if (prompt.set === WORD_SET) {
    const ss = sessionState(await store.listSpecimens());
    goTo(ss ? `#/capture/${wordPrompt(ss.next).id}` : '#/capture', { replace: true });
    return;
  }
  const next = isOpenPrompt(prompt) ? nextPrompt(prompt.id) : null;
  goTo(next ? `#/capture/${next.id}` : '#/capture', { replace: true });
}
/* What may be asked for: a word, a mark that is not a letter, or a retired
   prompt whose unfinished writing is still kept (it is never discarded). */
const draftHere = () => draftPool(loadDrafts()[location.hash]).length > 0;
const mayCapture = (p) => isOpenPrompt(p) || draftHere();

/* The coverage of her words, recomputed only when the stored words change. */
/* THE LEARNING AND THE CUTTING ARE NEVER DONE ON THIS THREAD while a worker can do them (hand-recut.js): the page must
   hear the pencil. recut() → { cut, alone, by } once every stored word is cut by this version with her letters as they are
   now; one run at a time, and none when nothing has changed since the last. It never rejects: what could not be cut stays
   as stored. The learned letters are kept in this browser (MODELS_KEY), so a visit starts from them; while she is checking
   the cuts they are not learned again, only when she leaves. */
const MODELS_KEY = 'hand.models.v3';
let models = (() => { try { return JSON.parse(localStorage.getItem(MODELS_KEY)); } catch { return null; } })();
function keepModels(m) { models = m; try { localStorage.setItem(MODELS_KEY, JSON.stringify(m)); } catch { /* learned again next visit */ } }
/* … unpacked, for the one copy she has just put right (hand-check.js). */
let inUse = null;
function modelsInUse() { if (models && (!inUse || inUse.key !== models.key)) inUse = unpackModels(models); return inUse; }
const RECUT_SILENT_MS = 60000;      // a worker that says nothing for this long is gone
const rc = { worker: null, run: null, last: null, dirty: true, n: 0 };
/* how far it has got, on the page that waits for it */
function cutProgress(what, done, of) {
  const el = current.view === 'capture' ? $('wordCut') : current.view === 'choose' ? $('chooseStatus') : current.view === 'picks' ? $('picksStatus') : current.view === 'cuts' ? $('cutSay') : null;
  if (el) el.textContent = what === 'learning' ? `learning your letters from your words: ${Math.round((100 * done) / of)}%…` : `cutting your words into letters: ${done} of ${of}…`;
}
function recutInWorker(learn) {
  return new Promise((res, rej) => {
    const n = ++rc.n;
    let timer = null;
    const end = (f, x) => { clearTimeout(timer); f(x); };
    const fail = (why) => { if (rc.worker) rc.worker.terminate(); rc.worker = null; end(rej, new Error(why)); };
    const wait = () => { clearTimeout(timer); timer = setTimeout(() => fail('silent'), RECUT_SILENT_MS); };
    if (!rc.worker) rc.worker = new Worker(new URL('./hand-recut.js', import.meta.url), { type: 'module' });
    rc.worker.onerror = (e) => { if (e.preventDefault) e.preventDefault(); fail(e.message || 'the worker did not start'); };
    rc.worker.onmessage = ({ data }) => {
      if (data.n !== n) return;
      if (data.error) return void fail(data.error);
      if (data.of) { wait(); cutProgress(data.what, data.done, data.of); return; }
      end(res, data);
    };
    wait();
    rc.worker.postMessage({ n, models, learn, session: settings.wordSession || null });
  });
}
/* Where no worker runs: here, a few words at a time, and never while she is writing or has just written. */
let lastInk = 0;
async function recutHere(learn) {
  const quiet = async () => { do await new Promise((r) => setTimeout(r, 50)); while ((surface && surface.writing) || Date.now() - lastInk < 2000); };
  await quiet();
  return recutAll({ models, learn, session: settings.wordSession || null, each: async (what, done, of) => { cutProgress(what, done, of); await quiet(); } });
}
function recut() {
  if (rc.run) return rc.run;
  if (!rc.dirty && rc.last) return Promise.resolve(rc.last);
  const go = async () => {
    let out = { cut: 0, alone: null, by: null };
    while (rc.dirty) {                                       // a word saved meanwhile is cut in the same run
      const learn = current.view !== 'cuts';
      rc.dirty = false;
      let r, by = 'worker';
      try { r = await recutInWorker(learn); } catch (e) {
        console.warn('cutting words on the page instead', e);
        by = 'page';
        try { r = await recutHere(learn); } catch { r = null; }
      }
      if (r && r.models) keepModels(r.models);
      if (r) out = { cut: out.cut + r.cut, alone: r.alone, by };
    }
    rc.last = { ...out, cut: 0 };
    return out;
  };
  rc.run = go().finally(() => { rc.run = null; });
  return rc.run;
}
/* Something stored has changed: the words are cut again when next asked for. */
function wordsChanged() { rc.dirty = true; }
/* Every stored specimen, once its words are cut. Nothing she writes on waits for this. */
async function listCut() { await recut(); return store.listSpecimens(); }
/* Before an export: the cuts if they are nearly ready. A browser saves a file only within a few seconds of the tap, and
   what matters is the ink, which is stored whole; words not cut yet are cut when the page is next asked. */
const cutSoon = () => Promise.race([recut(), new Promise((r) => setTimeout(r, 3000))]);
/* /hand#/cuts: her word on the cuts. */
const cuts = mountCuts({ $, esc, store, goTo, canvasFor, colors, here: { showing: () => current.view === 'cuts', changed: wordsChanged, models: modelsInUse } });
let cover = { key: null, cov: null };
function coverNow(specimens) {
  // every specimen: the isolated letters make the classes, the words fill them
  const key = `${specimens.length}/${specimens.reduce((m, x) => Math.max(m, x.createdAt || 0), 0)}/${specimens.filter(isWordSpecimen).map((x) => (isCurrentCut(x) ? x.cutModels : '')).join()}`;
  if (cover.key !== key) cover = { key, cov: coverageOf(specimens) };
  return cover.cov;
}
const vocabNow = (cov) => vocabulary(WORD_TIERS, { struck: settings.wordsStruck, added: settings.wordsAdded, classes: cov.classes });
/* The words asked for by name that are not written yet: they come first. */
function owedWords(specimens) {
  const have = new Set(specimens.filter(isWordSpecimen).map((sp) => sp.text));
  return ASKED_WORDS.filter((w) => !have.has(w) && !(settings.wordsStruck || []).includes(w));
}
/* The list being written: { words, done, next }, or null when there is none, it is finished, or it was chosen under
   other context classes or by an older order (what was written of it still counts; the rest is chosen again). A finished
   list stays in the settings, and in a backup, until the next one is begun: it is not what comes next. */
const LIST_V = 2;                    // 2: letters hardly written first, then the capitals pass
function sessionState(specimens) {
  const ws = settings.wordSession, owed = owedWords(specimens);
  if (ws && Array.isArray(ws.words) && owed.some((w) => !ws.words.includes(w))) return null;      // a list from before they were asked for
  if (!ws || ws.v !== LIST_V || !Array.isArray(ws.words) || !ws.words.length || ws.classes !== coverNow(specimens).classes.key) return null;
  const since = new Set(specimens.filter((sp) => sp.set === WORD_SET && sp.createdAt >= ws.at).map((sp) => sp.text));
  const next = ws.words.find((w) => !since.has(w));
  return next ? { words: ws.words, done: ws.words.filter((w) => since.has(w)), next } : null;
}
function saveWords(change) { Object.assign(settings, change); store.saveSettings(settings); renderCapture(); }
function strikeWord(w) {
  const ws = settings.wordSession;
  saveWords({ wordsStruck: [...new Set([...(settings.wordsStruck || []), w])], wordSession: ws ? { ...ws, words: ws.words.filter((x) => x !== w) } : null });
}
/* A session of words begins by measuring the screen (Eva, Dec 30): the ruler is the next page, then the first word. She can
   still write without; that holds for this sitting (skipCal). */
function measureFirst(then, begin = false) {
  if (begin) $('wordGo').dispatchEvent(new Event('begin'));
  cal.returnTo = then; cal.session = true;
  goTo('#/calibrate');
}
let captureRun = 0;
/* /hand#/capture: the next words, chosen by what is missing, for her to strike from; then what is still uncovered. */
async function renderCapture() {
  const run = ++captureRun;
  let all = [];
  const here = () => current.view === 'capture' && run === captureRun;
  if ($('wordCut').textContent === '') $('wordCut').textContent = 'reading your words…';
  const cutting = recut();
  try { all = await store.listSpecimens(); } catch { /* none */ }
  // a list being written is shown at once; a new one is chosen by what the cut words cover, so it waits for them
  if (sessionState(all) || owedWords(all).length || all.filter(isWordSpecimen).every((sp) => isCurrentCut(sp))) cutting.then((r) => { if (r.cut && here()) renderCapture(); });
  else { await cutting; try { all = await store.listSpecimens(); } catch { /* none */ } }
  if (!here()) return;
  const cov = coverNow(all), vocab = vocabNow(cov), ss = sessionState(all);
  const list = ss ? [] : nextWords(vocab, cov, { struck: settings.wordsStruck || [] }), words = ss ? ss.words : list.map((x) => x.w);
  const why = ['asked', 'capital', 'letter', 'context'].map((k) => [k, list.filter((x) => x.why === k).map((x) => x.w)]).filter(([, l]) => l.length);
  const held = lettersHeld(cov), few = [...'abcdefghijklmnopqrstuvwxyz'].filter((ch) => (held.get(ch) || 0) < READY_N), caps = capitalsState(vocab, cov);
  const WHY = { asked: 'the ones you asked for by name', capital: `for the capitals: each is to begin ${CAPITAL_WORDS} different words`, letter: 'for letters you have hardly written', context: 'for letters between neighbours still missing' };
  const host = $('wordNext');
  const item = (w) => `<li${ss && ss.done.includes(w) ? ' class="hd-word-done"' : ''}><span>${esc(w)}</span>${ss && ss.done.includes(w) ? '<span class="hd-trend">written</span>' : `<button type="button" data-strike="${esc(w)}" aria-label="strike ${esc(w)}: never propose it">strike</button>`}</li>`;
  host.innerHTML = `<h2>${ss ? `This list: ${ss.done.length} of ${words.length} written` : `The next ${words.length} words`}</h2>` + (words.length
    ? `<p>${why.length === 1 ? `${WHY[why[0][0]][0].toUpperCase()}${WHY[why[0][0]].slice(1)}. ` : why.map(([k, l]) => `<b>${l.map(esc).join(' ')}</b>: ${WHY[k]}. `).join('')}Each is written ${WORD_REPS} times. A struck word is replaced and never proposed again.</p>
      <p class="hd-trend" id="wordLetters">${few.length ? `Fewer than ${READY_N} clean examples in your words: ${few.map((ch) => `${ch} ${held.get(ch) || 0}`).join(' · ')}. ` : ''}Capitals: ${caps.done} of ${caps.of} have begun ${CAPITAL_WORDS} different words${caps.words ? `; ${caps.words} words to go, after the ones asked for by name` : ''}.</p><ul class="hd-words">${words.map(item).join('')}</ul>
      <div class="hd-row"><a class="hd-btn hd-btn--primary" id="wordGo" href="#/capture/${wordPrompt(ss ? ss.next : words[0]).id}">${ss ? `go on — ${esc(ss.next)}` : `start with these ${words.length}`}</a>${ss ? '<button type="button" class="hd-btn" id="wordNew">propose a new list</button>' : ''}</div>`
    : '<p>Every context a word on the list can reach is covered.</p>');
  for (const b of host.querySelectorAll('[data-strike]')) b.addEventListener('click', () => strikeWord(b.dataset.strike));
  if ($('wordGo') && !ss) for (const ev of ['click', 'begin']) $('wordGo').addEventListener(ev, () => { settings.wordSession = { v: LIST_V, at: Date.now(), words, classes: cov.classes.key }; store.saveSettings(settings); });
  if ($('wordGo')) $('wordGo').addEventListener('click', (e) => { if (!calAsked()) return; e.preventDefault(); measureFirst($('wordGo').getAttribute('href')); });
  $('wordCal').hidden = scr.cal.source === 'measured';
  $('wordCalGo').onclick = () => measureFirst($('wordGo') ? $('wordGo').getAttribute('href') : '#/capture', !!$('wordGo') && !ss);
  if ($('wordNew')) $('wordNew').addEventListener('click', () => saveWords({ wordSession: null }));
  // her own words, and the struck ones
  const chip = (w, act, label) => `<li><span>${esc(w)}</span><button type="button" data-${act}="${esc(w)}" aria-label="${label} ${esc(w)}">${label}</button></li>`;
  const added = settings.wordsAdded || [], struck = settings.wordsStruck || [];
  $('wordOwn').innerHTML = `<p class="hd-trend">Already in: ${WORD_TIERS[0].filter((w) => !struck.includes(w)).map(esc).join(' ')}. One word in three on each list is one of yours until each is written.</p>` +
    (added.length ? `<p>Added by you:</p><ul class="hd-words">${added.map((w) => chip(w, 'drop', 'remove')).join('')}</ul>` : '') +
    (struck.length ? `<p>Struck:</p><ul class="hd-words">${struck.map((w) => chip(w, 'back', 'put back')).join('')}</ul>` : '');
  for (const b of document.querySelectorAll('#wordOwn [data-drop]')) b.addEventListener('click', () => saveWords({ wordsAdded: added.filter((w) => w !== b.dataset.drop) }));
  for (const b of document.querySelectorAll('#wordOwn [data-back]')) b.addEventListener('click', () => saveWords({ wordsStruck: struck.filter((w) => w !== b.dataset.back) }));
  // the marks that are not letters
  const count = new Map();
  for (const sp of all) count.set(sp.promptId, (count.get(sp.promptId) || 0) + 1);
  $('captureSets').innerHTML = SPECIMEN_SETS.filter((set) => set.open).map((set) => `<div class="hd-cap-set"><h2>${esc(set.title)} <span class="hd-item-earlier">${set.prompts.filter((p) => count.get(p.id)).length} of ${set.prompts.length}</span></h2>
      <ul class="hd-cap-grid">${set.prompts.map((p) => `<li><a class="hd-btn${count.get(p.id) ? ' hd-cap-done' : ''}" href="#/capture/${p.id}" aria-label="${esc(p.text)}, ${count.get(p.id) || 0} saved">${esc(p.text)}<span>${count.get(p.id) || ''}</span></a></li>`).join('')}</ul></div>`).join('');
  $('capStatus').textContent = `${all.length} specimen${all.length === 1 ? '' : 's'} in this browser, ${all.filter(isWordSpecimen).length} of them words`;
  if (!rc.run) $('wordCut').textContent = cutLine(cov.cut);
  const fx = (x) => (x == null ? '—' : x.toFixed(2));
  cutting.then(({ alone }) => { if (!here()) return;
  $('wordCut').textContent = cutLine(cov.cut);
  $('wordWidths').innerHTML = cov.glyphs.length ? '<p>Widths in x-heights, upright, from cut to cut: each letter with its half of the joins, the same way in words and alone. A letter is often narrower between two others, so the spread says more than the ratio: how much it varies where it stands (first, inside, last). “Like it”: how many of the letters you wrote alone look like that letter in your words. Only those are compared, so capitals written on a small letter’s sheet count for nothing.</p><table><tr><th>letter</th><th>n</th><th>flagged</th><th>width</th><th>mm</th><th>spread</th><th>least to most</th><th>alone</th><th>like it</th><th>its spread</th><th>ratio</th></tr>' + cutReport(cov.glyphs, alone, (sp) => calibrationOf(sp, settings.calibrations || {}).pxPerMm || sp.surface.pxPerMm).map((r) =>
    `<tr data-letter="${esc(r.ch)}"><td>${esc(letterName(r.ch))}</td><td>${r.n}</td><td>${Math.round((100 * r.flagged) / r.n)}%</td><td>${fx(r.body)}</td><td>${fx(r.mm)}</td><td>${fx(r.spread)}</td><td>${fx(r.low)} to ${fx(r.high)}</td><td>${fx(r.alone)}</td><td>${aloneText(r)}</td><td>${fx(r.aloneSpread)}</td><td>${fx(r.ratio)}</td></tr>`).join('') + '</table>' : '';
  });
  const cr = classReport(cov.classes);
  const classTable = (title, rows) => (rows.length ? `<table><tr><th>${title}</th><th>letters</th><th></th></tr>${rows.map((c) => `<tr><td>${esc(c.text)}</td><td>${esc(c.letters.join(' '))}</td><td>${esc(c.note)}</td></tr>`).join('')}</table>` : '');
  $('wordClasses').innerHTML = `<p>${esc(cr.head)}</p>${classTable('left at', cr.exits)}${classTable('entered at', cr.entries)}<ul>${cr.notes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
  // the whole plan takes a moment on a phone: after the list is on screen
  $('wordState').textContent = 'counting what is missing…';
  await new Promise((r) => setTimeout(r, 30));
  if (current.view !== 'capture' || run !== captureRun) return;
  const st = coverageState(vocab, cov);
  $('wordState').textContent = `${stateLine(st)}.`;
  $('wordMissing').innerHTML = '<table><tr><th>letter</th><th>covered</th><th>still uncovered, commonest first</th></tr>' + st.letters.map((l) =>
    `<tr data-letter="${esc(l.ch)}"><td>${esc(letterName(l.ch))}</td><td>${l.full} of ${l.total}</td><td>${l.missing.map((c) => `${esc(cellText(c.key, cov.classes))}: ${c.have} of ${st.target}${c.flagged ? ` (${c.flagged} flagged)` : ''}`).join('<br>') || '—'}</td></tr>`).join('') + '</table>';
  await new Promise((r) => setTimeout(r, 0));
  if (current.view !== 'capture' || run !== captureRun) return;
  $('wordAdvice').textContent = adviceLine(adviseN(cov));
}
$('wordAdd').addEventListener('submit', (e) => {
  e.preventDefault();
  const w = $('wordAddText').value.trim();
  if (!isWord(w)) { $('wordAddStatus').textContent = 'one word of 2 to 14 letters, a capital only at its start'; return; }
  $('wordAddText').value = ''; $('wordAddStatus').textContent = `added ${w}`;
  const inList = WORD_TIERS[0].includes(w);
  saveWords({ wordsAdded: inList ? settings.wordsAdded || [] : [...new Set([...(settings.wordsAdded || []), w])], wordsStruck: (settings.wordsStruck || []).filter((x) => x !== w) });
});
$('capExport').addEventListener('click', async () => {
  await cutSoon();
  const doc = specimenExport(await store.listSpecimens(), { ...settings, screenKey: scr.key });
  const blob = new Blob([JSON.stringify(doc)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `hand-specimens-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  $('capStatus').textContent = `exported ${doc.count} specimen${doc.count === 1 ? '' : 's'} (schema ${doc.schemaVersion})${rawText(doc)}${doc.checked.written ? `. Your word on the cuts is in it: ${saidText(doc.checked)}.` : ''}`;
});

/* ------------------------------------------------------------- reference */
/* /hand#/variants: what was captured as isolated letters. Read only. */
async function renderVariants() {
  let all = [];
  try { all = await store.listSpecimens(); } catch { /* none */ }
  if (current.view !== 'variants') return;
  const cov = formCoverage(all, declaredForms(all)), alone = all.filter((sp) => !isWordSpecimen(sp));
  $('varStatus').textContent = `${alone.length} specimen${alone.length === 1 ? '' : 's'} with no word around them · ${cov.counts.judgeable} forms judgeable, ${cov.counts.provisional} provisional, ${cov.counts.thin} too thin`;
  $('varTable').innerHTML = cov.rows.length ? '<table class="hd-var-table"><tr><th>form</th><th>written alone</th></tr>' + cov.rows.flatMap((r) => r.forms.map((x) =>
    `<tr data-letter="${esc(r.ch)}"><td>${esc(formLabel(r.ch, x.v, r.total))}</td><td>${x.reps} rep${x.reps === 1 ? '' : 's'} / ${x.sessions} session${x.sessions === 1 ? '' : 's'} — ${esc(JUDGE_TEXT[x.judge])}</td></tr>`)).join('') + '</table>' : '<p>No letter was captured on its own in this browser.</p>';
  const aside = setAside(all);
  $('varAside').innerHTML = aside.length ? `<h2>Set aside</h2><p>${aside.length} sheet${aside.length === 1 ? ' does' : 's do'} not hold the letter ${aside.length === 1 ? 'it is' : 'they are'} filed under. They are kept, and in every export, but nothing reads them: not the cutting, not the catalogue, not the chooser.</p>` +
    '<table class="hd-var-table"><tr><th>filed under</th><th>written</th></tr>' + aside.map((x) => `<tr data-aside="${esc(x.ch)}"><td>${esc(formLabel(x.ch, 'ABC'[x.form - 1] || 'A', x.form))}</td><td>${esc(new Date(x.at).toLocaleDateString())}</td></tr>`).join('') + '</table>' : '';
  const closed = SPECIMEN_SETS.filter((x) => !x.open);
  $('varSets').innerHTML = '<table><tr><th>set</th><th>specimens</th></tr>' + closed.map((x) => `<tr data-set="${x.id}"><td>${esc(x.title)}</td><td>${all.filter((sp) => sp.set === x.id).length}</td></tr>`).join('') + '</table>';
  // the confusable pairs, read as L7 reads them: latest specimen of each side
  const pairs = pairReadout(all);
  $('capPairs').innerHTML = '<h2>Reading the confusable pairs</h2><p>Your latest specimen of each side, read as L7 reads its pairs.</p>' + pairs.map((p) => {
    const t = p.state === 'missing' ? `${p.a} vs ${p.b}: not read — ${p.missing.join(' and ')} ${p.missing.length === 1 ? 'was' : 'were'} never captured alone.`
      : p.state === 'few' ? `${p.a} vs ${p.b}: too few repetitions to read.`
        : p.state === 'distinct' ? `${p.a} vs ${p.b}: distinct — ${(100 * p.r.cross).toFixed(1)}% of letter size apart, ${p.r.ratio.toFixed(1)}× the spread of your own repetitions (distinct needs 2×).`
          : `${p.a} vs ${p.b}: score as the same shape — only ${p.r.ratio.toFixed(1)}× the spread of your own repetitions (distinct needs 2×). A reader could take one for the other.`;
    return `<p class="hd-cap-pair" data-pair="${esc(p.a)}-${esc(p.b)}" data-state="${p.state}">${esc(t)}</p>`;
  }).join('');
}

/* ---------------------------------------------------------------- choose */
/* /hand#/choose: one letter at a time, every form side by side, each with the words it came from. The system
   is measured from her natural writing once per data change; a letter's
   measurements are computed when it is shown. Nothing is preselected. */
let choose = { key: null, taps: [], sys: null, vu: null, pu: null, all: [], letters: new Map(), glyphs: new Map(), examples: new Map(), readings: new Map(), refs: null };
/* One written word with one letter picked out: her ink as stored, the letter's own pieces in the accent. */
function drawWordWith(canvas, { g, unit }) {
  const cv = canvasFor(canvas), { ctx } = cv, col = colors();
  const { strokes } = onScale({ strokes: wordReps(g.sp)[g.rec.rep].strokes }, g.k);      // the unit is on that scale already
  let u0 = Infinity, u1 = -Infinity, v0 = -0.2, v1 = 1.2;
  for (const st of strokes) { u0 = Math.min(u0, st.bb.x0); u1 = Math.max(u1, st.bb.x1); v0 = Math.min(v0, st.bb.y0); v1 = Math.max(v1, st.bb.y1); }
  const pad = 0.15, k = Math.min(cv.w / (u1 - u0 + 2 * pad), cv.h / (v1 - v0 + 2 * pad));
  const ox = (cv.w - (u1 - u0) * k) / 2 - u0 * k, oy = (cv.h - (v1 - v0) * k) / 2 + v1 * k;
  const line = (uv) => { ctx.beginPath(); traceStroke(ctx, uv.map(([u, v]) => [ox + u * k, oy - v * k])); ctx.stroke(); };
  ctx.clearRect(0, 0, cv.w, cv.h);
  ctx.globalAlpha = 0.55; inkStyle(ctx, col.ink, 1.25);
  for (const st of strokes) line(st.uv);
  ctx.globalAlpha = 1; inkStyle(ctx, col.accent, 2.5);
  for (const st of unit.strokes) line(st.uv);
}
function chooseCard(ch, x, place, rankRow, total) {
  const m = x.m, d = x.dist;
  const sgn = (v, k = 1) => (v == null ? '—' : `${v >= 0 ? '+' : ''}${v.toFixed(k)}`);
  const lines = [
    `rank <span class="hd-cat-v">${place}</span> of ${choose.letters.get(ch).variants.length} — fit ${rankRow.ranks.fit}, distinct ${rankRow.ranks.distinct}, repeat ${rankRow.ranks.repeat}, join ${rankRow.ranks.join} (weights ${RANK_WEIGHTS.join('/')}; economy ${rankRow.economy} breaks ties)`,
    `<b>1 system fit</b> <span class="hd-cat-v">${m.fit != null ? m.fit.toFixed(1) : '—'}</span> spreads off · top ${m.top != null ? m.top.toFixed(2) : '—'} against ${m.target != null ? m.target.toFixed(2) : '—'} (${classOf(ch) === 'cap' ? 'your cap height' : classOf(ch) === 'asc' ? 'your ascenders' : classOf(ch) === 'xh' ? 'your x-height' : `your own ${ch}`}; ${m.heightRatio != null ? m.heightRatio.toFixed(2) : '—'}×) · ${m.slant == null ? 'no stem to read a slant from, so left as written' : `stem ${sgn(m.slantDev)}° from your ${classOf(ch) === 'cap' ? 'capitals’' : 'lowercase'} slant (${m.targetSlant != null ? m.targetSlant.toFixed(1) : '—'}°)`}` +
      (m.lowConfidence ? ' <span class="hd-cat-v">low confidence: no stem, left out of the fit</span>' : '') + (m.depthRatio != null ? ` · descends ${m.depthRatio.toFixed(2)}× your descenders` : ''),
    `<b>2 distinguishability</b> ${d ? `nearest <span class="hd-cat-v">${esc(d.nearest.label)}</span>: ${d.nearest.r.ratio.toFixed(1)}× your own spread — ${d.nearest.r.distinct ? 'distinct (2× needed)' : '<span class="hd-cat-v">collides</span> (under 2×)'}` : 'nothing comparable stored yet'}`,
    `<b>3 repeatability</b> scatter <span class="hd-cat-v">${m.scatter != null ? (100 * m.scatter).toFixed(1) + '%' : '—'}</span> (n ${m.n}) · against speed ${m.slope != null ? `${m.slope >= 0 ? '+' : ''}${(100 * m.slope).toFixed(2)}% per x-height/s (n ${m.slopeN})` : `not computed (under ${6} reps)`}`,
    `<b>4 join</b> exit runs ${m.exitDir != null ? `${Math.round(m.exitDir)}°` : '—'} (0 right, 90 up), ends at ${m.exitHeight != null ? m.exitHeight.toFixed(2) : '—'} x-heights · entry ${m.entryDir != null ? `${Math.round(m.entryDir)}°` : '—'}`,
    `<b>5 economy</b> ${m.strokes} stroke${m.strokes === 1 ? '' : 's'} · ${m.lifts} lift${m.lifts === 1 ? '' : 's'} · ${m.reversals} reversal${m.reversals === 1 ? '' : 's'}`,
  ];
  const L = choose.letters.get(ch), n = formNumber(x.v), pick = settings.targetPicks && settings.targetPicks[ch], picked = pick && !isIdeal(pick) && pickedForm(pick, L) === x.v;
  const shown = showWords(x.words);
  return `<figure class="hd-choose-card" data-form="${n}"><h3>${esc(formLabel(ch, x.v, total))}</h3>
    ${shown.length ? `<div class="hd-choose-words">${shown.map((w) => { const tag = L.split || L.multi.candidate ? 'button' : 'div'; return `<${tag}${tag === 'button' ? ` type="button" aria-pressed="${choose.taps.includes(glyphId(w.g))}" aria-label="${esc(w.g.rec.word)}: an example of one form"` : ''}><canvas data-word="${esc(w.g.rec.word)}"></canvas><span class="hd-choose-cap">${esc(w.g.rec.word)}</span></${tag}>`; }).join('')}</div><figcaption>in your words: ${x.words.length} of them show this form${x.words.length > shown.length ? `, ${shown.length} drawn` : ''}</figcaption>` : `<p data-nowords>No word of yours shows this form yet. <a href="#/capture">Capture words</a>.</p>`}
    <div class="hd-choose-pair"><div><canvas data-draw="ink"></canvas><figcaption>${x.source === 'alone' ? `on its own: your ${m.n} reps + their median` : `${m.n} letters cut from your words + their median`}</figcaption></div>
    <div><canvas data-draw="reg"></canvas><figcaption>${m.reg ? `regularised: ×${m.reg.scaleY.toFixed(2)} high${m.reg.sheared ? `, ${sgn(m.reg.shearDeg)}° slant` : ', slant not changed (no stem)'}` : 'no median: builds differ'}</figcaption></div></div>
    ${lines.map((t) => `<p>${t}</p>`).join('')}
    <label><input type="radio" name="pick" value="${n}"${picked ? ' checked' : ''}> pick form ${n}, its average</label></figure>`;
}
/* What the chooser works from: her words cut into letters, and the system measured from her natural writing. Worked out
   again only when something stored has changed. */
async function loadChoose(say) {
  let attempts = [], specimens = [];
  try { attempts = await store.listAttempts(); specimens = await listCut(); } catch { /* none */ }
  const cov0 = coverNow(specimens), key = `${cover.key}|${JSON.stringify(settings.calibrations || {})}|${attempts.length}/${specimens.length}/${specimens.reduce((m, x) => Math.max(m, x.createdAt || 0), 0)}/${attempts.reduce((m, x) => Math.max(m, x.createdAt || 0), 0)}`;
  if (choose.key !== key) {
    say.textContent = 'measuring your system…';
    await new Promise((r) => setTimeout(r, 0));
    const calibrations = settings.calibrations || {}, sys = systemFromStore({ attempts, specimens, calibrations });
    const glyphs = new Map();
    for (const g of glyphsOnScale(cov0.glyphs, calibrations)) { if (!glyphs.has(g.rec.ch)) glyphs.set(g.rec.ch, []); glyphs.get(g.rec.ch).push(g); }
    choose = { key, taps: [], sys, cc: cov0.classes, vu: variantUnitsOf(specimens, calibrations), pu: pairUnitsOf(specimens, calibrations), rescaled: specimens.map((sp) => toTrueScale(sp, calibrations)).filter((k) => k !== 1), all: specimens, letters: new Map(), glyphs, examples: new Map(), readings: new Map(), refs: null };
  }
  readChoicesAgain();
}
/* Her choices, read by the stem and from where each letter stands (hand-choose.js readAgain): once for each, whenever the
   system is known, and the last foot of an a, m, i or h put back from the word it was cut from (hand-foot.js). Which letter
   she chose, and the ink it holds, are not touched: a foot is added to it. */
function readChoicesAgain() {
  const r = readPicksAgain(settings.targetPicks, settings.targetSlots, choose.sys), f = restoreFeet(r.picks, r.slots, choose.glyphs, choose.sys);
  if (!r.n && !f.n) return;
  settings.targetPicks = f.picks; settings.targetSlots = f.slots;
  store.saveSettings(settings);
}
async function renderChoose(want) {
  await loadChoose($('chooseStatus'));
  if (current.view !== 'choose') return;
  const { sys } = choose;
  const f = (x, d = 2) => (x == null ? '—' : x.toFixed(d));
  $('chooseSystem').textContent = sys.instances
    ? `Your system, from ${sys.instances} letters of natural writing: slant ${f(sys.slant, 1)}° lowercase (stem letters, n ${sys.n.slant}), ${f(sys.capSlant, 1)}° capitals (${sys.capSlantFallback ? 'no capital stem letter yet: the lowercase slant stands in' : `stem letters, n ${sys.n.capSlant}`}) · x-height ${f(sys.xh)} ruled (letter top above where each letter sits, n ${sys.n.xh}; read from the ruled line ${f(sys.xhLine)}, because your x-height letters sit ${f(sys.float)} above it) · ascenders ${f(sys.asc)} (n ${sys.n.asc}) · capitals ${f(sys.cap)} (n ${sys.n.cap}) · descenders ${f(sys.desc)} below (n ${sys.n.desc}). A fit is counted in your own letter-to-letter spread: ${f(sys.slantTol, 1)}° of slant (${f(sys.capSlantTol, 1)}° for capitals), ${(100 * sys.heightTol).toFixed(0)}% of height.`
    : 'No natural writing stored yet: the system cannot be measured, so system fit reads —.';
  if (choose.rescaled.length) $('chooseSystem').textContent += ` ${choose.rescaled.length} sheet${choose.rescaled.length === 1 ? ' was' : 's were'} written before that screen was measured, on lines drawn by another screen’s scale: ${choose.rescaled.length === 1 ? 'its' : 'their'} letters are brought to the measured one (× ${f(median(choose.rescaled), 3)}) before anything is compared.`;
  // the chooser is a resumable task: where it stands, and the next letter that can be decided one tap away
  const cp = chooserProgress(settings.targetPicks || {}, lettersHeld(coverNow(choose.all))), at = new Map(cp.letters.map((x) => [x.ch, x]));
  const have = CHOOSE_ORDER.filter((x) => choose.vu.has(x) || at.get(x).n);
  const sel = $('chooseLetter'), redo = toRedo(settings), dropped = settings.targetDropped || [];
  const stateOf = (x) => (at.get(x).picked ? 'decided' : `${at.get(x).grouped ? 'chosen as a group, ' : ''}${redo.includes(x) ? 'needs choosing again, ' : ''}${at.get(x).ready ? 'open' : at.get(x).n ? `open, only ${at.get(x).n} clean` : 'none yet'}`);
  sel.innerHTML = have.length ? FAMILIES.map((f) => [f, f.letters.filter((x) => have.includes(x))]).filter(([, l]) => l.length).map(([f, l]) => `<optgroup label="${f.title}">${l.map((x) => `<option value="${esc(x)}">${esc(letterName(x))} — ${stateOf(x)}</option>`).join('')}</optgroup>`).join('') : '<option value="">nothing written yet</option>';
  // opened with no letter, it resumes at the next one that can be decided
  const ch = want && have.includes(want) ? want : (cp.next || have[0] || null);
  sel.value = ch || '';
  $('chooseProgress').innerHTML = `<b>${esc(progressLine(cp))}</b>` + (cp.decided < cp.total ? `<span class="hd-choose-next">${nextLetterLink(nextAfter(ch), 'hd-btn', ch)}</span>` : '');
  const loose = formOnly(settings.targetPicks, CHOOSE_ORDER);
  if (loose.length) $('chooseProgress').innerHTML += `<span id="chooseLoose" class="hd-choose-loose">Chosen as a group, not yet one letter: ${loose.map((x) => `<a href="#/choose/${encodeURIComponent(x)}">${esc(x)}</a>`).join(' ')}</span>`;
  // choices taken back: said above the letter, and all of them kept to look at
  const said = (e) => `form ${formOf(e)}, chosen ${esc(String(e.date))}, dropped ${esc(new Date(e.droppedAt).toLocaleDateString())}: ${esc(e.why)}`;
  const back = ch && redo.includes(ch) ? dropped.filter((e) => e.letter === ch) : [];
  $('chooseRedo').hidden = !redo.length;
  $('chooseRedo').innerHTML = redo.length ? (back.length ? `<p data-redo="${esc(ch)}"><b>${esc(letterName(ch))} is not settled.</b> Your choice was taken back: ${back.map(said).join('; ')}. Choose it again below.</p>` : '') +
    `<p>${redo.length} letter${redo.length === 1 ? '' : 's'} to choose again: ${redo.map((x) => `<a href="#/choose/${x}">${x}</a>`).join(' ')}</p>` : '';
  $('chooseDropped').hidden = !dropped.length;
  $('chooseDropped').innerHTML = dropped.length ? `<summary>Choices taken back: ${dropped.length}</summary><ul>${dropped.map((e) => `<li>${esc(letterName(e.letter))}: ${said(e)}</li>`).join('')}</ul>` : '';
  renderCoverage();
  if (!ch) { $('chooseFamily').innerHTML = ''; $('chooseReady').hidden = $('chooseForms').hidden = $('chooseSlots').hidden = $('chooseIdeal').hidden = $('chooseGroups').hidden = true; $('chooseVariants').innerHTML = '<p class="hd-sub">Nothing to choose from yet: <a href="#/capture">capture words</a> first.</p>'; $('chooseStatus').textContent = ''; return; }
  if (choose.tapsOf !== ch) { choose.tapsOf = ch; choose.taps = []; }
  const mine = ++chooseRun, gone = () => current.view !== 'choose' || $('chooseLetter').value !== ch || mine !== chooseRun;
  $('chooseReady').hidden = at.get(ch).ready;
  $('chooseReady').innerHTML = at.get(ch).ready ? '' : `<b>${esc(letterName(ch))}: only ${at.get(ch).n} clean example${at.get(ch).n === 1 ? '' : 's'} in your words so far.</b> You can choose it now; ${READY_N} or more make a steadier choice, and <a href="#/capture">the next words</a> bring more.`;
  if (!choose.letters.has(ch)) { $('chooseStatus').textContent = `measuring ${letterName(ch)}…`; await new Promise((r) => setTimeout(r, 0)); }
  if (gone()) return;
  const L = chosenLetter(ch), total = formTotal(L.variants.map((x) => x.v), L.split ? undefined : declaredForms(choose.all)[ch]);
  $('chooseGroups').hidden = false;
  showIdeal(ch, L, gone);
  slots.forLetter(ch, gone);
  drawFamily(ch, at, gone);
  showForms(ch, L);
  $('chooseStatus').textContent = L.variants.length < 2 ? `only one form of ${letterName(ch)}: nothing to rank against` : 'ranked by the measurable criteria — the pick is yours';
  const order = L.ranking.order;
  $('chooseVariants').innerHTML = L.variants.map((x) => chooseCard(ch, x, order.indexOf(x.v) + 1, L.ranking.rows.find((r) => r.v === x.v), total)).join('') +
    `<p class="hd-trend" id="chooseWords">${L.words.unsorted.length ? `${L.words.unsorted.length} more in your words sit between two forms and are given to neither (${[...new Set(L.words.unsorted.map((x) => x.g.rec.word))].map(esc).join(', ')}). ` : ''}${L.words.flagged ? `${L.words.flagged} cut from your words ${L.words.flagged === 1 ? 'is' : 'are'} flagged as ambiguous and not shown.` : ''}${L.words.older ? ` Read from your newest; ${L.words.older} older not compared.` : ''}</p>` +
    (settings.targetPicks && settings.targetPicks[ch] ? `<p><button type="button" class="hd-btn hd-btn--quiet" id="pickClear">clear the pick for ${esc(letterName(ch))}</button></p>` : '');
  for (const x of L.variants) {
    const card = document.querySelector(`.hd-choose-card[data-form="${formNumber(x.v)}"]`);
    if (!card) continue;
    const shown = showWords(x.words);
    card.querySelectorAll('canvas[data-word]').forEach((cv, i) => {
      drawWordWith(cv, shown[i]);
      const b = cv.closest('button');
      if (b) b.addEventListener('click', () => tapExample(ch, glyphId(shown[i].g)));
    });
    if (x.m.overlay) drawCatalogueLetter(card.querySelector('canvas[data-draw="ink"]'), { overlay: x.m.overlay });
    if (x.m.reg) drawCatalogueLetter(card.querySelector('canvas[data-draw="reg"]'), { overlay: { frames: [], median: x.m.reg.strokes } });
    card.querySelector('input[name="pick"]').addEventListener('change', () => {
      settings.targetPicks = { ...(settings.targetPicks || {}), [ch]: specEntry(ch, x.v, x.m, new Date().toISOString().slice(0, 10), x.source) };
      store.saveSettings(settings);
      $('specStatus').textContent = `picked ${formLabel(ch, x.v, total)} as a group · take one ${ch} above to settle it`;
      renderChoose(ch);
    });
  }
  if ($('pickClear')) $('pickClear').addEventListener('click', () => { const p = { ...settings.targetPicks }; delete p[ch]; settings.targetPicks = p; store.saveSettings(settings); renderChoose(ch); });
}
/* ONE LETTER AS THE TARGET (hand-ideal.js). The letters of her words that differ most, those that read clearly first; tap
   one to see what it could be read as beside those letters, and to see more like it; take it. `ideal`: what is shown.
   `slot`: the context slot (hand-slots.js) the letter is being chosen for, only the letters written there being shown;
   null for her main form. */
let ideal = { ch: null, show: 'clear', form: 0, like: null, sel: null, slot: null };
const slots = mountSlots({ $, esc, here: {
  data: () => choose, picks: () => settings.targetPicks, own: () => settings.targetSlots, editing: () => ideal.slot, tile: drawTile, scale: tileScale,
  save: (all, ch) => { settings.targetSlots = all; store.saveSettings(settings); if (ideal.slot && !ownAt(all, ch, ideal.slot)) ideal.sel = null; renderChoose(ch); },
  edit: (ch, key) => { ideal = { ch, show: 'clear', form: 0, like: null, sel: null, slot: key, lead: true }; renderChoose(ch); },
} });
/* /hand#/picks: the slots T, F, R and S have, and the picks the system slant turns most. It changes nothing. */
async function renderPicks() {
  await loadChoose($('picksStatus'));
  if (current.view !== 'picks') return;
  slots.picksPage();
  $('picksStatus').textContent = '';
}
$('picksCopy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(slots.report()); $('picksStatus').textContent = 'copied'; } catch { $('picksStatus').textContent = 'the clipboard refused'; }
});
const article = (ch) => (/^[aefhilmnorsxAEFHILMNORSX]$/.test(ch) ? 'an' : 'a');
const several = (ch) => `${ch}’s`;
/* The examples in hand: all she wrote, or those of one form. */
function idealExamples(ch, L, form) {
  const at = ideal.ch === ch ? ideal.slot : null, id = `${ch}/${at || form}`, v = form && L.variants.find((x) => formNumber(x.v) === form);
  if (!choose.examples.has(id)) choose.examples.set(id, examplesOf(at ? (slots.slotsFor(ch).find((s) => s.key === at) || { glyphs: [] }).glyphs : v ? v.words.map((w) => w.g) : choose.glyphs.get(ch) || []));
  return choose.examples.get(id);
}
/* One drawing on the baseline at k px an x-height, the joins faint. `box`: [lowest, highest] v every tile keeps room for. */
function drawTile(canvas, x, box, k, chosen = false) {
  const cv = canvasFor(canvas), { ctx } = cv, col = colors(), of = (strokes) => strokes.map((st) => st.uv || st), body = of(x.trim ? x.trim.strokes : x), all = x.unit ? of(x.unit.strokes) : [];
  const us = body.flat().map((p) => p[0]).sort((a, b) => a - b), mid = (us[Math.floor(0.05 * us.length)] + us[Math.floor(0.95 * us.length)]) / 2, X = (u) => cv.w / 2 + (u - mid) * k, Y = (v) => (cv.h + (box[0] + box[1]) * k) / 2 - v * k;
  const line = (l) => { for (const uv of l) { ctx.beginPath(); traceStroke(ctx, uv.map(([u, v]) => [X(u), Y(v)])); ctx.stroke(); } };
  ctx.clearRect(0, 0, cv.w, cv.h);
  ctx.strokeStyle = col.baseline; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, Y(0)); ctx.lineTo(cv.w, Y(0)); ctx.stroke();
  const pen = Math.max(1.75, 0.1 * k);      // about her pen’s own line at this size
  ctx.globalAlpha = 0.3; inkStyle(ctx, col.ink, pen); line(all);
  ctx.globalAlpha = 1; inkStyle(ctx, chosen ? col.accent : col.ink, pen); line(body);
}
/* The room a set of drawings needs, and the one scale they are all drawn at. */
function tileScale(canvas, list) {
  const p = list.flatMap((x) => (x.trim ? x.trim.strokes.map((st) => st.uv) : x)), vs = p.flat().map((q) => q[1]), box = [Math.min(-0.15, ...vs), Math.max(0.8, ...vs)];
  // a long joining stroke may run off the tile; the letter itself sets the scale
  const wide = Math.max(...list.map((x) => { const u = (x.trim ? x.trim.strokes.map((st) => st.uv) : x).flat().map((q) => q[0]).sort((a, b) => a - b); return u[Math.floor(0.95 * u.length)] - u[Math.floor(0.05 * u.length)]; })) * 1.1;
  const cv = canvasFor(canvas);
  return { box, k: Math.min((cv.h - 12) / (box[1] - box[0]), (cv.w - 12) / wide) };
}
const tagOf = (r) => (r.clear ? 'clear' : `could read as ${r.doubts.map((d) => `<b>${esc(readAsText(d.as).replace('lowercase ', ''))}</b>`).join(' or ')}`);
async function showIdeal(ch, L, gone) {
  const pick = (settings.targetPicks || {})[ch], held = pick && isIdeal(pick);
  if (ideal.slot && (ideal.ch !== ch || !slots.slotsFor(ch).some((s) => s.key === ideal.slot && s.offered))) ideal.ch = null;      // another letter, or the slot is gone
  // a letter she chose as a group opens on that group; another opens on all of it
  const lead = ideal.lead; ideal.lead = false;      // come from the letter before: open where this one is chosen, not at the top of the page
  if (ideal.ch !== ch) ideal = { ch, show: 'clear', form: pick && !held && L.variants.length > 1 ? formNumber(pickedForm(pick, L)) : 0, like: null, sel: null, slot: null };
  const list = idealExamples(ch, L, ideal.form), name = several(ch), get = (x) => choose.readings.get(`${ch}/${x.id}`);
  $('chooseIdeal').hidden = !list.length && !held;
  const at = ideal.slot, own = at && ownAt(settings.targetSlots, ch, at);
  $('idealHead').textContent = at ? `Choose ${article(ch)} ${ch} for one slot` : `Choose your ideal ${letterName(ch)}`;
  $('idealSlot').hidden = !at;
  $('idealSlot').innerHTML = at ? `<p>Only for ${esc(ch)} <b>${esc(slotText(at))}</b>. Your main ${esc(ch)} stays as it is everywhere else.</p><div class="hd-row"><button type="button" class="hd-btn" id="idealSlotOff">done: show my main ${esc(ch)}</button></div>` : '';
  if (at) $('idealSlotOff').addEventListener('click', () => { ideal = { ch, show: 'clear', form: 0, like: null, sel: null, slot: null }; renderChoose(ch); });
  const mains = pick && (pick.ink || (at && pick.median)), have = [mains && { id: pick.glyph || '', ink: mains, t: `your ${at ? 'main ' : ''}${ch}${pick.word ? `, from “${pick.word}”` : ''}`, main: true }, own && { id: own.glyph, ink: own.ink, t: `in this slot, from “${own.word}”` }].filter(Boolean);
  $('idealChosen').innerHTML = have.length ? `<div class="hd-ideal-beside">${have.map((x) => `<figure ${x.main ? 'data-ideal-chosen' : 'data-ideal-own'}="${esc(x.id)}"><canvas></canvas><figcaption>${esc(x.t)}</figcaption></figure>`).join('')}</div>` : '';
  if (have.length) { const cvs = [...$('idealChosen').querySelectorAll('canvas')], z = tileScale(cvs[0], have.map((x) => x.ink)); have.forEach((x, i) => drawTile(cvs[i], x.ink, z.box, z.k, x.main ? !own : true)); }
  $('idealOne').hidden = true;
  if (!list.length) return;
  if (list.some((x) => !get(x))) {
    $('idealGrid').innerHTML = $('idealShow').innerHTML = '';
    if (!choose.refs) { $('idealSay').textContent = `reading your ${name}…`; await new Promise((r) => setTimeout(r, 0)); if (gone()) return; choose.refs = referencesOf(choose.glyphs); }
    let since = 0;
    for (let i = 0; i < list.length; i++) {
      if (performance.now() - since > 40) { $('idealSay').textContent = `reading your ${name}: ${i} of ${list.length}`; await new Promise((r) => setTimeout(r, 0)); if (gone()) return; since = performance.now(); }
      if (!get(list[i])) choose.readings.set(`${ch}/${list[i].id}`, readingOf(ch, list[i], choose.sys.slant, choose.refs));
    }
  }
  drawIdeal(ch, L);
  if (lead) requestAnimationFrame(() => { if (!gone()) $('chooseIdeal').scrollIntoView({ block: 'start', behavior: 'instant' }); });
}
/* What is said over all of them: how many are clear, and what the others could be read as, commonest first. */
function idealLine(ch, list, get) {
  const clear = list.filter((x) => get(x).clear).length, why = new Map();
  for (const x of list) for (const d of get(x).doubts) { const w = why.get(d.as) || { n: 0, of: new Map() }; w.n++; if (!d.near) w.of.set(d.why, (w.of.get(d.why) || 0) + 1); why.set(d.as, w); }
  const said = [...why].sort((a, b) => b[1].n - a[1].n).slice(0, 3).map(([as, w]) => { const most = [...w.of].sort((a, b) => b[1] - a[1])[0]; return `${w.n} could be read as ${readAsText(as).replace('lowercase ', '')}${most ? ` (mostly because ${most[0]})` : ''}`; });
  return `${clear} of ${list.length} ${several(ch)}${ideal.slot ? ' written here' : ideal.form ? ` of form ${ideal.form}` : ''} looked at read clearly as ${article(ch)} ${ch}.${said.length ? ` ${said.join('; ')}.` : ''} Below, the ones that differ most, the most distinct first. Tap one to look closer.`;
}
function drawIdeal(ch, L) {
  const list = idealExamples(ch, L, ideal.form), get = (x) => choose.readings.get(`${ch}/${x.id}`), clear = list.filter((x) => get(x).clear);
  const only = ideal.show === 'clear' && clear.length > 0, from = only ? clear : list, like = ideal.like && list.find((x) => x.id === ideal.like);
  const tiles = like ? likeThis([...new Set([like, ...from])], like).map((x) => ({ x })) : kindsOf(from);
  if (!like) tiles.sort((a, b) => get(b.x).clear - get(a.x).clear || (get(b.x).apart ?? 0) - (get(a.x).apart ?? 0));
  $('idealSay').textContent = idealLine(ch, list, get);
  const btn = (on, data, t) => `<button type="button" class="hd-btn${on ? ' hd-btn--primary' : ''}" aria-pressed="${on}" ${data}>${t}</button>`;
  $('idealShow').innerHTML = btn(only, 'data-show="clear"', 'the clear ones') + btn(!only, 'data-show="all"', 'every kind') +
    (L.variants.length > 1 && !ideal.slot ? btn(!ideal.form, 'data-form-of="0"', 'both forms'.replace('both', L.variants.length > 2 ? 'all' : 'both')) + L.variants.map((v) => btn(ideal.form === formNumber(v.v), `data-form-of="${formNumber(v.v)}"`, `form ${formNumber(v.v)}`)).join('') : '') +
    (like ? btn(false, 'data-like-off', 'back to the kinds') : '');
  $('idealShow').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.show) ideal.show = b.dataset.show;
    if (b.dataset.formOf) ideal.form = Number(b.dataset.formOf);
    ideal.like = ideal.sel = null;
    showIdeal(ch, L, () => current.view !== 'choose' || ideal.ch !== ch);
  }));
  $('idealGrid').innerHTML = tiles.map(({ x, like: n }) => `<li><button type="button" data-ideal="${esc(x.id)}" aria-pressed="${ideal.sel === x.id}"><canvas></canvas><span class="hd-ideal-cap">${esc(x.g.rec.word)}${n > 1 ? ` · ${n} like it` : ''}</span><span class="hd-ideal-cap">${tagOf(get(x))}</span></button></li>`).join('');
  const cvs = [...$('idealGrid').querySelectorAll('canvas')], z = tileScale(cvs[0], tiles.map((t) => t.x));
  tiles.forEach((t, i) => drawTile(cvs[i], t.x, z.box, z.k));
  $('idealGrid').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { ideal.sel = b.dataset.ideal; $('idealGrid').querySelectorAll('button').forEach((o) => o.setAttribute('aria-pressed', o === b)); drawIdealOne(ch, L, true); }));
  drawIdealOne(ch, L);
}
/* Under the letter just taken: the next one left, or that there is none. */
function nextHere(ch) {
  const cp = nextAfter(ch);
  return cp.next ? nextLetterLink(cp, 'hd-btn hd-btn--primary hd-ideal-next') : cp.decided === cp.total ? '<span class="hd-trend">every letter decided</span>' : '';
}
/* The one she points at: in its word, what it could be read as, and those letters beside it at the same scale. */
function drawIdealOne(ch, L, tapped = false) {
  const host = $('idealOne'), list = idealExamples(ch, L, ideal.form), x = ideal.sel && list.find((y) => y.id === ideal.sel);
  host.hidden = !x;
  if (!x) return;
  const r = choose.readings.get(`${ch}/${x.id}`), picks = settings.targetPicks || {}, alike = chosenAlike(ch, x, picks, closeApart(list));
  const beside = [...new Set([...alike.map((a) => a.ch), ...r.doubts.flatMap((d) => (d.as.includes(' ') ? d.as.split(' or ') : [...d.as]))])].filter((c) => c !== ch && (choose.glyphs.has(c) || picks[c])).slice(0, 4);
  const inkFor = (c) => (picks[c] && (picks[c].ink || picks[c].median)) || (() => { const e = idealExamples(c, chosenLetter(c), 0); return e.length ? kindsOf(e, 1)[0].x : null; })();
  const next = beside.map((c) => ({ c, ink: inkFor(c), chosen: !!picks[c] })).filter((b) => b.ink), mine = (ideal.slot ? ownAt(settings.targetSlots, ch, ideal.slot) : picks[ch])?.glyph === x.id;
  host.innerHTML = `<div class="hd-ideal-beside"><figure><canvas data-one="word"></canvas><figcaption>in “${esc(x.g.rec.word)}”</figcaption></figure><figure><canvas data-one="self"></canvas><figcaption>this ${esc(ch)}</figcaption></figure>${next.map((b) => `<figure><canvas data-one="${esc(b.c)}"></canvas><figcaption>${b.chosen ? `the ${esc(b.c)} you chose` : `your usual ${esc(b.c)}`}</figcaption></figure>`).join('')}</div>
    <p data-ideal-why>${r.clear ? `It reads clearly as ${article(ch)} ${esc(ch)}.` : r.doubts.map((d) => `It could be read as ${esc(readAsText(d.as).replace('lowercase ', ''))}: ${esc(d.why)}.`).join(' ')}${alike.length ? ` <b>It looks very like the ${alike.map((a) => esc(a.ch)).join(' and the ')} you chose: closer than three in four pairs of your own ${esc(several(ch))} are to each other.</b>` : ''}</p>
    <div class="hd-row">${mine ? `<span class="hd-trend">this is your ${esc(ch)}${ideal.slot ? ' in this slot' : ''}</span>${ideal.slot ? '' : nextHere(ch)}` : `<button type="button" class="hd-btn hd-btn--primary" id="idealTake">${ideal.slot ? `use this ${esc(ch)} in this slot` : `make this my ${esc(ch)}`}</button>`}<button type="button" class="hd-btn" id="idealMore">more like this</button></div>`;
  const cv = (d) => host.querySelector(`canvas[data-one="${d}"]`), z = tileScale(cv('self'), [x, ...next.map((b) => b.ink)]);
  drawWordWith(cv('word'), x);
  drawTile(cv('self'), x, z.box, z.k, true);
  next.forEach((b) => drawTile(cv(b.c), b.ink, z.box, z.k));
  $('idealMore').addEventListener('click', () => { ideal.like = x.id; drawIdeal(ch, L); $('idealGrid').scrollIntoView({ block: 'nearest' }); });
  const on = host.querySelector('a[data-next-letter]');
  if (on) on.addEventListener('click', () => { ideal.lead = true; });
  if (!mine) $('idealTake').addEventListener('click', () => {
    const form = L.variants.find((v) => v.words.some((w) => glyphId(w.g) === x.id));
    const entry = idealEntry(ch, x, choose.sys, new Date().toISOString().slice(0, 10), form ? formNumber(form.v) : 1);
    if (ideal.slot) { slots.take(ch, ideal.slot, entry); return; }
    settings.targetPicks = { ...picks, [ch]: entry };
    store.saveSettings(settings);
    $('specStatus').textContent = `your ${ch} is the one in “${x.g.rec.word}” · ${nextAfter(ch).decided} of ${CHOOSE_ORDER.length} letters decided`;
    renderChoose(ch);
  });
  if (tapped) host.scrollIntoView({ block: 'nearest' });
}
let chooseRun = 0;
function chosenLetter(ch) {
  if (!choose.letters.has(ch)) choose.letters.set(ch, chooseLetter(ch, choose.sys, choose.vu, choose.pu, choose.glyphs.get(ch) || [], (settings.formSeeds || {})[ch] || null));
  return choose.letters.get(ch);
}
/* The letters built on the same stroke, side by side at one scale: they are decided together. A decided one shows the form
   she picked, another every form it has. Each is measured in turn, after the letter in front of her. */
async function drawFamily(ch, at, gone) {
  const fam = familyOf(ch), letters = fam.letters.filter((x) => at.get(x).n || !/^[A-Z]$/.test(x)), done = letters.filter((x) => at.get(x).picked).length;
  $('chooseFamily').innerHTML = `<h2>${fam.title[0].toUpperCase()}${fam.title.slice(1)} <span class="hd-item-earlier">${done} of ${letters.length} decided</span></h2><ul>${letters.map((x) => `<li><a href="#/choose/${encodeURIComponent(x)}" data-family="${esc(x)}"${x === ch ? ' aria-current="true"' : ''}><canvas></canvas><span>${esc(x)} ${at.get(x).picked ? 'decided' : at.get(x).grouped ? 'a group' : at.get(x).ready ? 'ready' : `${at.get(x).n} of ${READY_N}`}</span></a></li>`).join('')}</ul>`;
  for (const x of [ch, ...letters.filter((y) => y !== ch)]) {
    if (!at.get(x).n) continue;
    if (!choose.letters.has(x)) await new Promise((r) => setTimeout(r, 30));
    if (gone()) return;
    const L = chosenLetter(x), pick = (settings.targetPicks || {})[x], v = pickedForm(pick, L), forms = L.variants.filter((f) => !v || f.v === v), cv = $('chooseFamily').querySelector(`[data-family="${x}"] canvas`);
    if (cv && isIdeal(pick)) drawForms(cv, [pick.ink], true);
    else if (cv) drawForms(cv, forms.map((f) => (f.units[f.m.medoid] || f.units[0]).strokes.map((st) => st.uv)), false);
  }
}
/* The most typical written example of each form, side by side on one baseline, every letter at the same scale. */
function drawForms(canvas, forms, decided) {
  const cv = canvasFor(canvas), { ctx } = cv, col = colors(), box = forms.map((f) => { const u = f.flat().map((p) => p[0]); return [Math.min(...u), Math.max(...u)]; });
  const wide = box.reduce((a, [p, q]) => a + q - p + 0.35, 0.35), k = Math.min(cv.h / 4, cv.w / Math.max(2, wide)), y = (v) => cv.h * 0.66 - v * k;
  ctx.clearRect(0, 0, cv.w, cv.h); ctx.strokeStyle = col.baseline; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, y(0)); ctx.lineTo(cv.w, y(0)); ctx.stroke();
  let x = (cv.w - wide * k) / 2 + 0.35 * k;
  forms.forEach((f, i) => { inkStyle(ctx, decided ? col.accent : col.ink, 1.75); for (const st of f) { ctx.beginPath(); traceStroke(ctx, st.map(([u, v]) => [x + (u - box[i][0]) * k, y(v)])); ctx.stroke(); } x += (box[i][1] - box[i][0] + 0.35) * k; });
}
/* A letter that may be more than one form: why, how clear the groups are, and hers to redraw. */
function showForms(ch, L) {
  const { multi, split } = L, on = multi.candidate || !!split, host = $('chooseForms'), seeds = (settings.formSeeds || {})[ch], pc = (x) => `${Math.round(100 * x)}%`;
  host.hidden = !on;
  if (!on) return;
  const p = multi.places, spots = [['first in a word', p.first], ['inside', p.inside], ['last', p.last]].filter(([, x]) => x && x.n >= 3);
  host.innerHTML = `<p><b>${esc(letterName(ch))} may be more than one form.</b> Its width varies by ${pc(multi.spread)} of its mean over ${multi.n} letters${spots.length > 1 ? `; part of that is where it stands (${spots.map(([t, x]) => `${t} ${x.width.toFixed(2)}`).join(', ')} x-heights wide)` : ''}.</p>
    <p>${!split ? (seeds ? 'You said it is one form.' : L.variants.length > 1 ? 'Its letters are sorted to the forms you wrote on their own.' : 'Its shapes do not fall into groups.') : split.seeded ? 'The groups below are sorted to the examples you tapped.' : `The page suggests two groups by shape. ${split.clear >= CLEAR_SPLIT ? 'They are clearly apart' : 'They run into each other, so trust your eye over them'} (${split.clear.toFixed(2)}, where ${CLEAR_SPLIT} is clear).`} ${split ? 'To sort them your way, tap one example of each form.' : ''}</p>
    <div class="hd-row"><button type="button" class="hd-btn" id="formsSort"${choose.taps.length > 1 ? '' : ' disabled'}>sort by the ${choose.taps.length > 1 ? `${choose.taps.length} I tapped` : 'ones I tap'}</button>${split ? '<button type="button" class="hd-btn" id="formsOne">it is one form</button>' : ''}${seeds ? '<button type="button" class="hd-btn hd-btn--quiet" id="formsBack">suggest groups again</button>' : ''}</div>`;
  const set = (v) => { const s = { ...(settings.formSeeds || {}) }; if (v) s[ch] = v; else delete s[ch]; settings.formSeeds = s; store.saveSettings(settings); choose.taps = []; choose.letters.delete(ch); renderChoose(ch); };
  $('formsSort').addEventListener('click', () => set(choose.taps));
  if ($('formsOne')) $('formsOne').addEventListener('click', () => set([]));
  if ($('formsBack')) $('formsBack').addEventListener('click', () => set(null));
}
function tapExample(ch, id) {
  const had = choose.taps.includes(id);
  choose.taps = had ? choose.taps.filter((x) => x !== id) : [...choose.taps, id].slice(-3);
  const L = choose.letters.get(ch);
  L.variants.forEach((x) => { const shown = showWords(x.words); document.querySelectorAll(`.hd-choose-card[data-form="${formNumber(x.v)}"] .hd-choose-words button`).forEach((b, i) => b.setAttribute('aria-pressed', choose.taps.includes(glyphId(shown[i].g)))); });
  showForms(ch, L);
}
/* How many forms she said a letter has — not where she said it over sheets that do not hold the letter. */
function declaredForms(all) {
  const off = new Set(setAside(all).map((x) => x.ch));
  return Object.fromEntries(Object.entries(settings.variantForms || {}).filter(([ch]) => !off.has(ch)));
}
function renderCoverage() {
  const forms = formCoverage(choose.all, declaredForms(choose.all)), cov = coverNow(choose.all);
  const natural = new Map();
  for (const [ch, list] of choose.sys.natural) natural.set(ch, list.length);
  const words = new Map();
  for (const g of cov.glyphs) if (!g.rec.flagged) words.set(g.rec.ch, (words.get(g.rec.ch) || 0) + 1);
  const thin = CHOOSE_ORDER.map((ch) => [ch, words.get(ch) || 0]).sort((a, b) => a[1] - b[1]).slice(0, 10);
  $('chooseCoverage').innerHTML = `<p><b>In your words:</b> ${esc(cutLine(cov.cut))} What is still uncovered is on <a href="#/capture">the capture page</a>.</p>` +
    `<p><b>Fewest in your words:</b> ${thin.map(([ch, n]) => `${esc(letterName(ch))} ${n}`).join(' · ')}.</p>` +
    `<p><b>On their own</b> (the reference): ${forms.counts.judgeable} forms judgeable, ${forms.counts.provisional} provisional, ${forms.counts.thin} too thin to judge. Under 6 reps is too thin (a scatter from three samples means nothing); 12 reps over 2 sessions is judgeable; between is provisional. <a href="#/variants">Every form</a>.</p>`;
}
$('chooseLetter').addEventListener('change', () => { goTo(`#/choose/${encodeURIComponent($('chooseLetter').value)}`, { replace: true }); });
async function specText() {
  let repo = null;
  try { const r = await fetch('hand-target-hand.json', { cache: 'no-store' }); if (r.ok) repo = await r.json(); } catch { /* offline: start from empty */ }
  const doc = mergeSpec(repo && !validateSpec(repo).length ? repo : emptySpec(), settings.targetPicks || {}, choose.sys, Date.now(), settings.targetDropped || [], { own: settings.targetSlots, slots: new Map([...(choose.glyphs || [])].map(([ch]) => [ch, slots.slotsFor(ch).filter((s) => s.n)])) });
  return JSON.stringify(doc, null, 2) + '\n';
}
$('specDownload').addEventListener('click', async () => {
  const text = await specText();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = 'hand-target-hand.json';
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  const doc = JSON.parse(text), loose = doc.letters.filter((e) => !isIdeal(e)).length;
  $('specStatus').textContent = `downloaded: ${doc.letters.length} letter${doc.letters.length === 1 ? '' : 's'}${loose ? `, ${loose} of them only a group’s average` : ''}, ${doc.letters.reduce((a, e) => a + e.slots.filter((x) => x.form).length, 0)} context slots with a form of their own, revision ${doc.revision}`;
});
$('specCopy').addEventListener('click', async () => {
  const text = await specText();
  try { await navigator.clipboard.writeText(text); $('specStatus').textContent = 'copied'; } catch { $('specStatus').textContent = 'the clipboard refused: use download'; }
});

const writtenXh = () => (strokesCal && strokesCal.xHeightMm) || settings.xHeightMm;
/* stamped on every attempt and specimen: the key, its px per mm, and whether it
   was measured here, borrowed or a guess (hand-device.js). Called `scale`:
   an attempt's `calibration: true` already means a signature session that sets
   the time limit. */
function scaleNow() { const { xHeightMm, ...c } = writingCal(); return { ...c }; }
function surfaceGeometry() { return { xh: surface.xh, baselines: surface.baselines }; }
function updateCount() {
  if (surface && current.page) {
    const n = countLines(surface.strokes, surface.xh);
    $('drillCount').textContent = `${n} / ${current.page.lines.length} lines`;
    $('btnScore').disabled = n < 2;
    $('btnUndo').disabled = $('btnClear').disabled = surface.strokes.length === 0;
    return;
  }
  if (!surface || !current.drill) return;
  const d = current.drill;
  const strokes = surface.strokes;
  let n = 0;
  if (strokes.length) {
    const seg = segment(strokes, surfaceGeometry(), d);
    n = d.kind === 'rhythm' ? seg.reps.length : unitsOf(seg, d).length;
  }
  $('drillCount').textContent = `${n} / ${d.reps}`;
  $('btnScore').disabled = n < 2;
  $('btnUndo').disabled = strokes.length === 0;
  $('btnClear').disabled = strokes.length === 0;
}
$('btnUndo').addEventListener('click', () => surface && surface.undo());
$('btnClear').addEventListener('click', () => surface && surface.clear());
$('turnHintClose').addEventListener('click', () => { settings.hintTurnDismissed = true; store.saveSettings(settings); updateGate(); });
$('keyDone').addEventListener('click', () => {
  settings.keySeen = true; store.saveSettings(settings);
  $('lineKey').hidden = true;
  requestAnimationFrame(() => surface && sizeSurface());
});
$('btnScore').addEventListener('click', async () => {
  if (!surface || surface.strokes.length === 0) return;
  if (current.page) { await savePage(); return; }
  if (current.capture) { await saveSpecimen(); return; }
  const { lesson, drill } = current;
  const geom = surfaceGeometry();
  // the first signature session calibrates the limit (Eva, Dec 4): no limit, then the median
  const calibrating = drill.scoring === 'signature' && !settings.signatureLimitMs;
  const scored = scoredDrill(drill, calibrating ? { calibration: true } : {}, settings.signatureLimitMs);
  const result = scoreAttempt(surface.strokes, geom, scored);
  // measured from this attempt's own samples (hand-device.js): never assumed
  const inp = inputRecord(surface.strokes, surface.stats);
  const attempt = {
    id: store.newId(),
    drillKey: drillKey(lesson.id, drill.id),
    lessonId: lesson.id, drillId: drill.id, text: drill.text, kind: drill.kind, repsAsked: scored.reps,
    createdAt: Date.now(),
    scoringVersion: result.version,
    ...(Number.isFinite(scored.timeLimitMs) ? { timeLimitMs: scored.timeLimitMs } : {}),
    ...(calibrating ? { calibration: true } : {}),
    timeOrigin: performance.timeOrigin,
    surface: {
      xh: geom.xh, baselines: geom.baselines, pxPerMm: writingCal().pxPerMm, calibrated: writingCal().source === 'measured',
      xHeightMm: writtenXh(), inkWidthMm: settings.inkWidthMm,
      cssWidth: surface.css.w, cssHeight: surface.css.h, dpr: surface.dpr, rule: RULE,
      screenKey: scr.key, layout: plan ? plan.rule : null,
      panel: panel ? { widthMm: Math.round(panel.widthMm * 10) / 10, heightMm: Math.round(panel.heightMm * 10) / 10, rows: panel.rows } : null,
    },
    pressureSupported: inp.pressureSupported,
    scale: scaleNow(),
    config: configNow(),
    input: { coalescedSupported: surface.stats.coalescedSupported, userAgent: navigator.userAgent, ...inp },
    fields: FIELDS,
    strokes: surface.strokes.map((s) => ({ pointerType: s.pointerType, samples: s.samples })),
    scores: scoresOf(result),
  };
  if (calibrating) {
    const cal = signatureCalibration(result);
    attempt.calibratedLimitMs = cal ? cal.limitMs : null;
    if (cal) { settings.signatureLimitMs = cal.limitMs; settings.signatureCalibratedAt = attempt.createdAt; store.saveSettings(settings); }
  }
  try { await store.putAttempt(attempt); } catch (e) { console.warn('could not store attempt', e); }
  progress = store.recordProgress(progress, attempt, SCORING_VERSION);
  store.saveProgress(progress);
  fb.cache.set(attempt.id, attempt);
  dropDraft(location.hash);
  emptySurface();
  goTo(`#/review/${attempt.id}`, { replace: true });
});

/* The line key: n h g on one ruled row, drawn as monoline polylines. */
const KEY_GLYPHS = {
  n: [[[0, 1], [0, 0]], [[0, 0.62], [0.12, 0.9], [0.32, 1], [0.5, 0.93], [0.58, 0.72], [0.58, 0]]],
  h: [[[0, 2], [0, 0]], [[0, 0.62], [0.12, 0.9], [0.32, 1], [0.5, 0.93], [0.58, 0.72], [0.58, 0]]],
  g: [Array.from({ length: 21 }, (_, k) => { const a = (2 * Math.PI * k) / 20; return [0.3 + 0.3 * Math.cos(a), 0.5 + 0.5 * Math.sin(a)]; }),
      [[0.6, 1], [0.6, -0.65], [0.45, -0.92], [0.22, -0.98], [0.04, -0.85]]],
};
function drawKey() {
  const c = $('keyCanvas');
  const dpr = window.devicePixelRatio || 1;
  const w = 220, h = 92;
  c.width = w * dpr; c.height = h * dpr;
  const ctx = c.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const xh = 22, base = 58;
  const col = colors();
  drawRules(ctx, w, [base], xh, col);
  inkStyle(ctx, col.dim, 1.6);
  let u0 = 28;
  for (const ch of ['n', 'h', 'g']) {
    for (const st of KEY_GLYPHS[ch]) {
      ctx.beginPath();
      traceStroke(ctx, st.map(([u, v]) => [u0 + u * xh, base - v * xh]));
      ctx.stroke();
    }
    u0 += 64;
  }
}

/* -------------------------------------------------------------- feedback */
const fb = { cache: new Map(), attempt: null, result: null, mode: 'all', index: 0, replay: null };

async function enterReview(id) {
  stopReplay();
  let attempt = fb.cache.get(id);
  if (!attempt) { try { attempt = await store.getAttempt(id); } catch { attempt = null; } }
  if (!attempt) { $('fbEyebrow').textContent = 'That attempt is not in this browser.'; $('fbBars').innerHTML = ''; return; }
  const drill = findDrill(attempt.lessonId, attempt.drillId) || { kind: attempt.kind, text: attempt.text, reps: attempt.repsAsked };
  fb.attempt = attempt;
  // Every number on this page is recomputed from the stored raw samples.
  // a signature is rescored under the time limit it was written against
  const scoredAs = scoredDrill(drill, attempt, settings.signatureLimitMs);
  fb.result = scoreAttempt(attempt.strokes, { xh: attempt.surface.xh, baselines: attempt.surface.baselines }, scoredAs);
  fb.drill = drill;
  fb.mode = 'all'; fb.index = fb.result.medoid ?? 0;
  const lesson = findLesson(attempt.lessonId);
  $('fbBack').href = `#/lesson/${attempt.lessonId}`;
  $('fbBack').textContent = `← ${lesson ? lesson.title : 'Lesson'}`;
  const recordedV = store.versionOf(attempt);
  const rec = attempt.scores && attempt.scores.headline;
  const first = attempt.rescored && attempt.rescored[0];
  $('fbEyebrow').textContent = `${attempt.lessonId} · ${drill.text} · ${new Date(attempt.createdAt).toLocaleString()}` +
    (recordedV !== SCORING_VERSION ? ` · rescored with scoring v${SCORING_VERSION}; recorded as ${rec ?? '—'} under v${recordedV}`
      : first ? ` · rescored with scoring v${SCORING_VERSION} on ${new Date(first.at).toLocaleDateString()}; first recorded as ${(first.scores && first.scores.headline) ?? '—'} under v${first.from}` : '');
  $('fbAgain').href = `#/drill/${attempt.lessonId}/${attempt.drillId}`;
  const next = nextDrill(attempt.lessonId, attempt.drillId);
  $('fbNextDrill').href = next ? `#/drill/${next.lessonId}/${next.drill.id}` : `#/lesson/${attempt.lessonId}`;
  $('fbNextDrill').textContent = !next ? 'back to the lesson'
    : next.lessonId === attempt.lessonId ? `next: ${next.drill.text}` : `next lesson: ${next.lessonId} ${next.drill.text}`;
  renderScores();
  await renderTrend();
  await renderPair();
  if (attempt.calibration) {
    const li = document.createElement('li');
    li.className = 'hd-cal';
    li.textContent = attempt.calibratedLimitMs
      ? `Calibration: no time limit this once. Your limit is now ${(attempt.calibratedLimitMs / 1000).toFixed(1)} s, the median of these ${fb.result.all.length}; every later session holds you to it. Settings can calibrate again.`
      : `Calibration needs ${SIG_CALIBRATION_REPS} signatures and ${fb.result.all.length} were written: no limit is set yet. Sign ${SIG_CALIBRATION_REPS} times to set it.`;
    $('fbNotes').append(li);
  }
  const les = findLesson(attempt.lessonId);
  const grp = les && les.bakeoff && les.bakeoff.find((g) => g.drills.includes(attempt.drillId));
  if (grp) {
    const r = (await bakeoffResults({ ...les, bakeoff: [grp] }))[0];
    const li = document.createElement('li');
    li.className = 'hd-bake';
    li.textContent = `${grp.label} bake-off so far: ` + r.result.ranked.map((x) => (x.n ? `${x.label} ${(100 * x.mean).toFixed(1)}% (${x.n})` : `${x.label} not tried`)).join(' · ') + (r.result.settled ? '.' : ` — not settled until each has ${BAKEOFF_MIN} attempts.`) +
      (r.result.ranked.some((x) => x.leftOut) ? ` Left out (bar not through the body): ${r.result.ranked.filter((x) => x.leftOut).map((x) => `${x.label} ${x.leftOut}`).join(', ')}.` : '');
    $('fbNotes').append(li);
  }
  setMode('all');
  fb.rendered = attempt.id;   // the gate waits on this: every note of THIS attempt is on the page
}
/* A confusable pair (L7: rn/m, cl/d, vv/w): this attempt read against the
   partner drill's latest attempt — how far apart the writer's two forms are,
   against the spread of her own repetitions. Said plainly when they are not
   distinct. */
async function renderPair() {
  fb.pair = null;
  const d = fb.drill, a = fb.attempt;
  if (!d || !d.pair) return;
  const partnerDrill = findDrill(a.lessonId, d.pair);
  let list = [];
  try { list = await store.listAttempts(drillKey(a.lessonId, d.pair)); } catch { /* none */ }
  const p = list[list.length - 1];
  const li = document.createElement('li');
  li.className = 'hd-pair';
  if (!p || !partnerDrill) {
    li.textContent = `Write ${d.pair} too: this drill is read against it — how far apart your ${d.text} and your ${d.pair} are.`;
  } else {
    const pr = scoreAttempt(p.strokes, { xh: p.surface.xh, baselines: p.surface.baselines }, partnerDrill);
    const r = distinguishability(fb.result.units, pr.units);
    const when = new Date(p.createdAt).toLocaleDateString();
    if (!r) li.textContent = `Too few repetitions to read ${d.text} against your ${d.pair}.`;
    else {
      fb.pair = { partner: d.pair, partnerId: p.id, ...r };
      const apart = `${(100 * r.cross).toFixed(1)}% of letter size apart, ${r.ratio.toFixed(1)}× the spread of your own repetitions (distinct needs 2×)`;
      li.textContent = r.distinct
        ? `${d.text} and ${d.pair} are distinct: against your latest ${d.pair} (${when}) the two forms sit ${apart}.`
        : `${d.text} and ${d.pair} score as the same shape: against your latest ${d.pair} (${when}) the two forms sit only ${apart}. A reader could take one for the other.`;
    }
  }
  $('fbNotes').append(li);
}
/* The drill after this one: the next in the lesson, or after its last drill
   the first drill of the next lesson that is built. */
function nextDrill(lessonId, drillId) {
  const l = findLesson(lessonId);
  if (!l) return null;
  const i = l.drills.findIndex((d) => d.id === drillId);
  if (i >= 0 && i + 1 < l.drills.length) return { lessonId, drill: l.drills[i + 1] };
  const after = LESSONS.slice(LESSONS.indexOf(l) + 1).find((x) => x.ready && x.drills.length);
  return after ? { lessonId: after.id, drill: after.drills[0] } : null;
}

const ORDER = ['shape', 'duration', 'slant', 'xheight', 'baseline', 'spacing', 'construction'];
function valueText(m) {
  if (m.value == null) return '';
  switch (m.key) {
    case 'slant': return `±${m.value.toFixed(1)}°`;
    case 'xheight': return `±${(100 * m.value).toFixed(1)}%`;
    case 'baseline': return `±${m.value.toFixed(3)} xh`;
    case 'shape': return `${(100 * m.value).toFixed(1)}%`;
    case 'spacing': return `±${(100 * m.value).toFixed(1)}%`;
    case 'construction': return `${Math.round(100 * m.value)}% same`;
    case 'duration': return `±${(100 * m.value).toFixed(1)}%`;
    default: return String(m.value);
  }
}
function renderScores() {
  const r = fb.result;
  $('fbHeadline').textContent = r.headline == null ? '—' : String(r.headline);
  const ul = $('fbBars');
  ul.innerHTML = '';
  for (const k of ORDER) {
    const m = r.metrics[k];
    if (!m) continue;
    const li = document.createElement('li');
    if (m.score == null) li.className = 'hd-na';
    let label = LABELS[k] || m.label;
    if (k === 'xheight' && r.heightKind && r.heightKind.startsWith('full')) label = 'height';
    li.innerHTML = `<span class="hd-bar-label">${esc(label)}</span>
      <span class="hd-bar-track"><span class="hd-bar-fill" style="width:${m.score == null ? 0 : m.score}%"></span></span>
      <span class="hd-bar-score">${m.score == null ? 'n/a' : m.score}</span>
      <span class="hd-bar-detail">${esc([valueText(m), m.detail].filter(Boolean).join(' — '))}</span>`;
    ul.append(li);
  }
  const notes = $('fbNotes');
  notes.innerHTML = '';
  for (const n of r.notes) { const li = document.createElement('li'); li.textContent = n; notes.append(li); }
}
async function renderTrend() {
  const a = fb.attempt;
  let list = [];
  try { list = await store.listAttempts(a.drillKey); } catch { /* none */ }
  // only attempts scored by the same engine are compared; the rest are counted and named
  const v = store.versionOf(a);
  const before = list.filter((x) => x.createdAt < a.createdAt);
  const same = before.filter((x) => store.versionOf(x) === v);
  const earlier = same.map((x) => x.scores && x.scores.headline).filter((x) => x != null);
  const other = before.length - same.length;
  const p = progress.drills[a.drillKey];
  const best = p && p.byVersion && p.byVersion[v] ? p.byVersion[v].best : null;
  const parts = [`attempt ${same.length + 1} under scoring v${v}`];
  if (earlier.length) parts.push(`earlier: ${earlier.slice(-6).join(' · ')}`);
  if (best != null) parts.push(`best ${best}`);
  if (other) parts.push(`${other} earlier attempt${other === 1 ? '' : 's'} under another scoring version, not compared`);
  $('fbTrend').textContent = parts.join(' — ');
}

function setMode(mode) {
  fb.mode = mode;
  $('fbAll').setAttribute('aria-pressed', String(mode === 'all'));
  $('fbStep').setAttribute('aria-pressed', String(mode === 'step'));
  $('fbPrev').disabled = $('fbNext').disabled = mode !== 'step';
  drawFeedback();
}
$('fbAll').addEventListener('click', () => { stopReplay(); setMode('all'); });
$('fbStep').addEventListener('click', () => { stopReplay(); setMode('step'); });
$('fbPrev').addEventListener('click', () => { stopReplay(); step(-1); });
$('fbNext').addEventListener('click', () => { stopReplay(); step(1); });
$('fbReplay').addEventListener('click', () => startReplay());
function step(d) {
  const n = fb.result.units.length;
  if (!n) return;
  fb.index = (fb.index + d + n) % n;
  drawFeedback();
}

/* The frame: every unit's left edge at u = 0, its bottom at v = 0, in
   x-heights; fitted to the canvas once for all of them, so sizes compare. */
function feedbackTransform(cv) {
  const r = fb.result;
  const all = r.overlay.frames.flat().flatMap((s) => s.pts);
  if (r.overlay.median) all.push(...r.overlay.median.flat());
  let u0 = 0, u1 = 1, v0 = -RULE.desc, v1 = 2;
  for (const p of all) { if (p[0] < u0) u0 = p[0]; if (p[0] > u1) u1 = p[0]; if (p[1] < v0) v0 = p[1]; if (p[1] > v1) v1 = p[1]; }
  const pad = 0.35;
  u0 -= pad; u1 += pad; v0 -= pad; v1 += pad;
  const s = Math.min(cv.w / (u1 - u0), cv.h / (v1 - v0));
  const ox = (cv.w - (u1 - u0) * s) / 2 - u0 * s;
  const oy = (cv.h - (v1 - v0) * s) / 2 + v1 * s;
  return { s, X: (u) => ox + u * s, Y: (v) => oy - v * s, u0, u1 };
}
function canvasFor(el) {
  const rect = el.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  el.width = Math.max(1, Math.round(rect.width * dpr));
  el.height = Math.max(1, Math.round(rect.height * dpr));
  const ctx = el.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w: rect.width, h: rect.height };
}
function drawFeedback(replay) {
  const r = fb.result;
  if (!r) return;
  const cv = canvasFor($('fbCanvas'));
  const { ctx } = cv;
  ctx.clearRect(0, 0, cv.w, cv.h);
  const n = r.units.length;
  if (!n) { $('fbCaption').textContent = 'Nothing to show.'; $('fbWhich').textContent = ''; return; }
  const T = feedbackTransform(cv);
  const col = colors();
  // the reference lines of the overlay frame: baseline, x-line, descender
  ctx.save();
  ctx.setLineDash([]); ctx.strokeStyle = col.baseline; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, T.Y(0)); ctx.lineTo(cv.w, T.Y(0)); ctx.stroke();
  ctx.setLineDash([6, 5]);
  ctx.beginPath(); ctx.moveTo(0, T.Y(1)); ctx.lineTo(cv.w, T.Y(1)); ctx.stroke();
  ctx.setLineDash([1.5, 4.5]); ctx.strokeStyle = col.desc;
  ctx.beginPath(); ctx.moveTo(0, T.Y(-RULE.desc)); ctx.lineTo(cv.w, T.Y(-RULE.desc)); ctx.stroke();
  ctx.restore();

  // A thin hairline, NOT the pen's width scaled up: at the overlay's zoom the
  // real 0.5 mm would be ~25 px and would smear the repetitions into one mass,
  // hiding the spread this view exists to show.
  const width = 1.5;
  const drawUnit = (i, alpha, upto) => {
    ctx.globalAlpha = alpha;
    inkStyle(ctx, col.ink, width);
    for (const s of r.overlay.frames[i]) {
      let pts = s.pts;
      if (upto) { const k = upto(s.index); if (k <= 0) continue; pts = pts.slice(0, k); }
      ctx.beginPath();
      traceStroke(ctx, pts.map(([u, v]) => [T.X(u), T.Y(v)]));
      ctx.stroke();
    }
  };
  const faint = Math.max(0.12, Math.min(0.4, 1.8 / n));
  if (fb.mode === 'all' && !replay) {
    for (let i = 0; i < n; i++) drawUnit(i, faint);
  } else {
    for (let i = 0; i < n; i++) if (i !== fb.index) drawUnit(i, 0.07);
    drawUnit(fb.index, 1, replay ? replay.upto : null);
  }
  ctx.globalAlpha = 1;
  if (r.overlay.median && !(replay)) {
    inkStyle(ctx, col.accent, 2);
    ctx.globalAlpha = fb.mode === 'step' ? 0.55 : 1;
    for (const st of r.overlay.median) {
      ctx.beginPath();
      traceStroke(ctx, st.map(([u, v]) => [T.X(u), T.Y(v)]));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  $('fbWhich').textContent = fb.mode === 'step' || replay ? `${fb.index + 1} / ${n}` : `${n} reps`;
  $('fbCaption').textContent = captionFor(replay);
}
function captionFor(replay) {
  const r = fb.result;
  if (replay) return `replaying repetition ${fb.index + 1} at recorded speed — ${replay.status || ''}`;
  const n = r.units.length;
  const med = r.overlay.median ? `the teal line is the ${r.overlay.medianKind}` : 'too few repetitions were built the same way to draw a median';
  if (fb.mode === 'all') return `${n} repetitions on top of each other, aligned on their left edge and where they sit on the baseline — the spread is the feedback; ${med}.`;
  const i = fb.index;
  const sl = r.slants && r.slants[i];
  const h = r.heights && r.heights[i];
  const c = r.construction && r.construction.counts[i];
  const bits = [`repetition ${i + 1} of ${n}`];
  if (sl != null) bits.push(`slant ${sl >= 0 ? '+' : ''}${sl.toFixed(1)}°`);
  if (h) bits.push(`${h.body != null ? 'body' : 'height'} ${(h.body ?? h.full).toFixed(2)} xh`);
  const br = r.branch && r.branch.heights[i];
  if (br && br.length) bits.push(`branches at ${br.map((x) => x.toFixed(2)).join(', ')} xh`);
  if (r.signature) {
    const all = r.all.indexOf(r.units[i]);
    if (all >= 0) bits.push(`${(r.durations[all] / 1000).toFixed(2)} s`);
  }
  const dg = r.diagonals && r.diagonals.per[i];
  if (dg && dg.length) bits.push(`diagonals ${dg.map((a) => `${a < 0 ? '\\' : '/'} ${Math.abs(a).toFixed(1)}°`).join(', ')}`);
  const bk = r.bar && r.bar.per[i];
  if (bk && bk !== 'none') bits.push(bk === 'through' ? 'bar through' : bk === 'ticks' ? 'bar in two ticks' : 'bar off the body');
  const bw = r.bowl && r.bowl.per[i];
  if (bw && bw.length) bits.push(`bowl ${bw.map((b) => b.width.toFixed(2)).join(', ')} of its height wide${bw.some((b) => b.turn < 0) ? ', clockwise' : ''}`);
  if (c) bits.push(`${c.count} stroke${c.count === 1 ? '' : 's'} (${c.order})`);
  if (fb.result.medoid === i) bits.push('the most typical of the set');
  return bits.join(' · ');
}

/* Replay: redraw one repetition sample by sample at the speed it was written,
   pauses (pen lifts, hesitations) included. */
function startReplay() {
  stopReplay();
  const r = fb.result;
  if (!r || !r.units.length) return;
  if (fb.mode !== 'step') setMode('step');
  const unit = r.units[fb.index];
  const strokes = unit.strokes.map((s) => fb.attempt.strokes[s.index]);
  const t0 = strokes[0].samples[0][2];
  const last = strokes[strokes.length - 1].samples;
  const dur = last[last.length - 1][2] - t0;
  const speed = Number($('fbSpeed').value) || 1;
  const start = performance.now();
  const rp = { raf: 0 };
  fb.replay = rp;
  const tick = (now) => {
    const el = (now - start) * speed;
    const upto = (index) => { const smp = fb.attempt.strokes[index].samples; let k = 0; while (k < smp.length && smp[k][2] - t0 <= el) k++; return k; };
    rp.upto = upto;
    rp.status = `${(Math.min(el, dur) / 1000).toFixed(2)} s of ${(dur / 1000).toFixed(2)} s`;
    drawFeedback(rp);
    if (el < dur + 300 && fb.replay === rp) rp.raf = requestAnimationFrame(tick);
    else if (fb.replay === rp) { fb.replay = null; drawFeedback(); }
  };
  rp.raf = requestAnimationFrame(tick);
}
function stopReplay() { if (fb.replay) { cancelAnimationFrame(fb.replay.raf); fb.replay = null; } }

/* ------------------------------------------------------------ calibrate */
const cal = { length: 50, scale: null, drag: false, returnTo: null, session: false };
function enterCalibrate() {
  cal.scale = settings.pxPerMm;
  const others = Object.keys(settings.calibrations || {}).filter((k) => k !== scr.key).length;
  $('calScreen').textContent = `This screen: ${Math.round(scr.w)} × ${Math.round(scr.h)} px at ${scr.dpr}× (key ${scr.key}) — ` +
    (settings.calibrated ? 'calibrated' : `not calibrated: ${calText(scr.cal)}`) +
    `. ${others ? `${others} other screen${others === 1 ? '' : 's'} calibrated; each keeps its own.` : 'Each screen (a foldable has two) keeps its own calibration.'}`;
  $('calReturn').hidden = !cal.returnTo; $('calToFold').hidden = true;
  if (cal.returnTo) $('calReturn').href = cal.returnTo;
  $('calReturn').textContent = cal.session && settings.calibrated ? 'start writing' : 'back to writing';
  $('calReturn').hidden = !cal.returnTo || (cal.session && !settings.calibrated);
  $('calSkipSession').hidden = !(cal.session && cal.returnTo && !settings.calibrated);
  $('calScale').value = String(cal.scale);
  $('calLength').value = String(cal.length);
  $('calStatus').textContent = settings.calibrated ? `saved: ${settings.pxPerMm.toFixed(3)} px per mm` : 'not calibrated yet';
  $('calHelp').textContent = scr.stale ? `Safari reports ${scr.reported.w} × ${scr.reported.h}, but the window is larger than that, so this is the other screen.` : '';
  requestAnimationFrame(drawRuler);
}
function drawRuler() {
  const el = $('calCanvas');
  const cv = canvasFor(el);
  const { ctx } = cv;
  ctx.clearRect(0, 0, cv.w, cv.h);
  const col = colors();
  const x0 = 16, y = 28;
  let L = cal.length;
  const fits = x0 + L * cal.scale <= cv.w - 12;
  ctx.strokeStyle = col.ink; ctx.fillStyle = col.ink; ctx.lineWidth = 1;
  ctx.font = `11px ${token('--type-mono') || 'monospace'}`;
  ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(Math.min(cv.w - 4, x0 + L * cal.scale), y); ctx.stroke();
  for (let mm = 0; mm <= Math.floor(L); mm++) {
    const x = x0 + mm * cal.scale;
    if (x > cv.w - 4) break;
    const len = mm % 10 === 0 ? 22 : mm % 5 === 0 ? 14 : 8;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + len); ctx.stroke();
    if (mm % 10 === 0) ctx.fillText(String(mm / 10), x - 3, y + 36);
  }
  // the end mark the slider moves
  const xe = x0 + L * cal.scale;
  ctx.strokeStyle = col.accent; ctx.fillStyle = col.accent; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(xe, 6); ctx.lineTo(xe, cv.h - 18); ctx.stroke();
  ctx.fillText(`${L} mm`, Math.min(xe + 6, cv.w - 60), cv.h - 6);
  ctx.strokeStyle = col.accent; ctx.beginPath(); ctx.moveTo(x0, 6); ctx.lineTo(x0, cv.h - 18); ctx.stroke();
  // a ruler laid across the fold measures the crease, not the screen
  const rr = el.getBoundingClientRect();
  const span = { x: rr.left + x0, y: rr.top, w: Math.min(L * cal.scale, rr.width - x0), h: rr.height };
  const onFold = !!(plan && plan.fold && rectsMeet(span, plan.fold));
  $('calFold').hidden = !onFold;
  $('calFold').textContent = onFold ? '! The ruler crosses the fold. Turn or scroll so the whole ruler sits on one half before you match it.' : '';
  $('calScaleOut').textContent = `${cal.scale.toFixed(3)} px per mm${fits ? '' : ' — too wide for this screen: pick a shorter length'}`;
}
$('calScale').addEventListener('input', () => { cal.scale = Number($('calScale').value); drawRuler(); });
$('calLength').addEventListener('change', () => { cal.length = Number($('calLength').value); drawRuler(); });
$('calMinus').addEventListener('click', () => { cal.scale = Math.max(2, cal.scale - 0.01); $('calScale').value = String(cal.scale); drawRuler(); });
$('calPlus').addEventListener('click', () => { cal.scale = Math.min(14, cal.scale + 0.01); $('calScale').value = String(cal.scale); drawRuler(); });
$('calCanvas').addEventListener('pointerdown', (e) => { cal.drag = true; $('calCanvas').setPointerCapture(e.pointerId); calDrag(e); });
$('calCanvas').addEventListener('pointermove', (e) => { if (cal.drag) calDrag(e); });
$('calCanvas').addEventListener('pointerup', () => { cal.drag = false; });
function calDrag(e) {
  const rect = $('calCanvas').getBoundingClientRect();
  const x = e.clientX - rect.left - 16;
  if (x <= 0) return;
  cal.scale = Math.min(14, Math.max(2, x / cal.length));
  $('calScale').value = String(cal.scale);
  drawRuler();
}
$('calReturn').addEventListener('click', () => setTimeout(() => { cal.returnTo = null; cal.session = false; }, 0));
$('calSkipSession').addEventListener('click', () => { skipCal(); const to = cal.returnTo || '#/capture'; cal.returnTo = null; cal.session = false; goTo(to, { replace: true }); });
$('calSave').addEventListener('click', () => {
  // this screen's own: a foldable's other screen keeps its own calibration
  settings.calibrations = { ...(settings.calibrations || {}), [scr.key]: { pxPerMm: cal.scale, at: Date.now(), screen: { w: scr.w, h: scr.h, dpr: scr.dpr } } };
  layoutViewport();
  store.saveSettings(settings);
  $('calReturn').hidden = !cal.returnTo; $('calSkipSession').hidden = true;
  if (cal.session) { $('calReturn').textContent = 'start writing'; $('calReturn').classList.add('hd-btn--primary'); }
  $('calToFold').hidden = !(scr.role.role === 'inner' && crease && crease.by !== 'measured');
  $('calStatus').textContent = `saved: ${cal.scale.toFixed(3)} px per mm — a ${settings.xHeightMm} mm x-height is ${(settings.xHeightMm * cal.scale).toFixed(1)} px here`;
});

/* ------------------------------------------------------------ the crease */
/* A line she puts on the physical fold (docs/hand-screen-prompt-and-fold-plan.md).
   The view covers the whole window, so the line's place in it IS the crease's
   place on the screen. Drag anywhere; the arrows move it one pixel. */
const fo = { f: null, drag: false, key: null, lay: null };
function foldText() {
  if (!crease) return 'this screen has no fold';
  if (crease.by !== 'measured') return 'not placed yet: the middle is assumed';
  return `placed${crease.at ? ` ${new Date(crease.at).toLocaleDateString()}` : ''}${crease.turned ? ', the other way up' : ''}`;
}
function foldPlace() {
  const v = layoutView(), across = v.w >= v.h, L = across ? v.w : v.h, px = fo.f * L;
  const line = $('foldLine').style;
  Object.assign(line, across ? { left: `${px}px`, top: '0', width: '0', height: '100%' } : { left: '0', top: `${px}px`, width: '100%', height: '0' });
  $('foldLine').classList.toggle('hd-fold-line--flat', !across);
  // the words keep to the side with more room, clear of the line
  const card = $('foldCard').style, far = fo.f < 0.5;
  Object.assign(card, across ? { left: far ? `${px + 28}px` : '16px', right: far ? '16px' : `${L - px + 28}px`, top: 'calc(16px + env(safe-area-inset-top))', bottom: 'auto' }
    : { left: '16px', right: '16px', top: far ? `${px + 28}px` : 'calc(16px + env(safe-area-inset-top))', bottom: 'auto' });
  $('foldAt').textContent = `${(px / settings.pxPerMm).toFixed(1)} mm from the ${across ? 'left' : 'top'}, ${((px - L / 2) / settings.pxPerMm).toFixed(1)} mm from the middle${settings.calibrated ? '' : ' (this screen is not calibrated, so the mm are a guess)'}`;
}
function enterFold() {
  const v = layoutView(), lay = v.w >= v.h ? 'landscape' : 'portrait';
  if (fo.key !== scr.key || fo.lay !== lay || fo.f == null) { fo.f = crease ? crease.f : 0.5; $('foldStatus').textContent = foldText(); }
  fo.key = scr.key; fo.lay = lay;
  const none = !crease;
  $('foldAsk').textContent = none ? 'This screen does not fold. Open the phone and come back here.'
    : 'With the phone open flat, drag the line until it lies exactly on the crease. Drag anywhere; the arrows move it one pixel at a time.';
  $('foldLine').hidden = none; $('foldSave').disabled = none;
  if (!none) foldPlace(); else $('foldAt').textContent = '';
}
function foldMove(px) {
  const v = layoutView(), L = Math.max(v.w, v.h);
  fo.f = Math.min(0.95, Math.max(0.05, px / L));
  $('foldStatus').textContent = 'not saved yet';
  foldPlace();
}
const foldAlong = (e) => { const v = layoutView(); return v.w >= v.h ? e.clientX : e.clientY; };
$('foldPad').addEventListener('pointerdown', (e) => { if (!crease || (e.target.closest && e.target.closest('#foldCard'))) return; fo.drag = true; $('foldPad').setPointerCapture(e.pointerId); foldMove(foldAlong(e)); });
$('foldPad').addEventListener('pointermove', (e) => { if (fo.drag) foldMove(foldAlong(e)); });
for (const k of ['pointerup', 'pointercancel']) $('foldPad').addEventListener(k, () => { fo.drag = false; });
$('foldMinus').addEventListener('click', () => { if (crease) foldMove(fo.f * Math.max(layoutView().w, layoutView().h) - 1); });
$('foldPlus').addEventListener('click', () => { if (crease) foldMove(fo.f * Math.max(layoutView().w, layoutView().h) + 1); });
$('foldSave').addEventListener('click', () => {
  const v = layoutView(), lay = v.w >= v.h ? 'landscape' : 'portrait', all = settings.creases || {};
  settings.creases = { ...all, [scr.key]: { ...(all[scr.key] || {}), [lay]: { f: fo.f, at: Date.now(), angle: screenAngle(), view: [v.w, v.h] } } };
  store.saveSettings(settings);
  layoutViewport();
  enterFold();
  $('foldStatus').textContent = `saved for this screen: ${foldText()}`;
});

/* -------------------------------------------------------------- settings */
function enterSettings() {
  const bind = (id, key, fmt) => {
    const el = $(id), out = $(`${id}Out`);
    el.value = String(settings[key]);
    if (out) out.textContent = fmt(settings[key]);
    el.oninput = () => { settings[key] = Number(el.value); if (out) out.textContent = fmt(settings[key]); store.saveSettings(settings); };
  };
  bind('setXh', 'xHeightMm', (v) => `${v} mm`);
  bind('setInk', 'inkWidthMm', (v) => `${v.toFixed(2)} mm`);
  bind('setThreshold', 'threshold', (v) => String(v));
  renderSigLimit();
  bind('setDailyTarget', 'dailyTarget', (v) => `${v} attempt${v === 1 ? '' : 's'} a day`);
  $('setFold').value = settings.fold;
  $('setFold').onchange = () => { settings.fold = $('setFold').value; store.saveSettings(settings); layoutViewport(); };
  $('setFinger').checked = !!settings.allowFinger;
  $('setFinger').onchange = () => { settings.allowFinger = $('setFinger').checked; store.saveSettings(settings); };
}
function renderSigLimit() {
  $('setSigLimitOut').textContent = settings.signatureLimitMs
    ? `${(settings.signatureLimitMs / 1000).toFixed(1)} s — the median of your calibration signatures${settings.signatureCalibratedAt ? `, ${new Date(settings.signatureCalibratedAt).toLocaleDateString()}` : ''}`
    : `not set — your next signature session calibrates it (${SIG_CALIBRATION_REPS} signatures, no limit; the median sets it)`;
  $('setSigRecal').hidden = !settings.signatureLimitMs;
}
$('setSigRecal').addEventListener('click', () => {
  settings.signatureLimitMs = null; settings.signatureCalibratedAt = null; store.saveSettings(settings);
  renderSigLimit();
});
$('setKey').addEventListener('click', () => { settings.keySeen = false; store.saveSettings(settings); $('dataStatus').textContent = 'the line key will show on the next drill'; });
/* ------------------------------------------------------------ diagnostics
   /hand#/diag: what THIS device reports, to be screenshotted (or copied) and
   sent back. Nothing is assumed: every figure is measured here. The scribble
   box is the real capture (createSurface, the drill's own code) and it checks
   the no-smoothing invariant on the hardware: every vertex drawn on its canvas
   is counted by a wrapper on that canvas's own context — an owner the renderer
   does not write — and compared, point for point, with the stored samples. */
const dg = { surface: null, log: null, ev: null };
function diagEvents() {
  return { down: {}, move: {}, up: 0, cancel: 0, hover: 0, pressure: [], tiltX: [], tiltY: [], alt: [], az: [], coalesced: [], firstT: null, lastT: null };
}
function ensureDiagSurface() {
  if (dg.surface) return dg.surface;
  const host = $('diagPad');
  dg.surface = createSurface(host, { settings: () => settings, colors, onChange: () => diagCheck() });
  // count what is drawn on this canvas: wrap ITS context's own methods (not the renderer's return value)
  dg.log = countVertices(dg.surface.ink.getContext('2d'));
  // every pointer event over the box, whatever the surface accepts (touch included), read here
  dg.ev = diagEvents();
  const seen = (e) => {
    const t = e.pointerType || '?';
    if (e.type === 'pointerdown') dg.ev.down[t] = (dg.ev.down[t] || 0) + 1;
    if (e.type === 'pointermove') {
      dg.ev.move[t] = (dg.ev.move[t] || 0) + 1;
      if (t === 'pen' && !e.buttons) dg.ev.hover++;
      if (e.buttons) {
        const list = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
        dg.ev.coalesced.push(list.length);
        if (dg.ev.firstT == null) dg.ev.firstT = e.timeStamp;
        dg.ev.lastT = e.timeStamp;
      }
    }
    if (e.type === 'pointerup') dg.ev.up++;
    if (e.type === 'pointercancel') dg.ev.cancel++;
    if (e.buttons && e.type !== 'pointerup') {
      dg.ev.pressure.push(e.pressure); dg.ev.tiltX.push(e.tiltX || 0); dg.ev.tiltY.push(e.tiltY || 0);
      if (typeof e.altitudeAngle === 'number') dg.ev.alt.push(e.altitudeAngle);
      if (typeof e.azimuthAngle === 'number') dg.ev.az.push(e.azimuthAngle);
    }
  };
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) host.addEventListener(type, seen, { capture: true, passive: true });
  window.__hand.diagSurface = dg.surface;
  return dg.surface;
}
/* the scribble check: a full redraw, recorded, against the stored samples */
function diagCheck() {
  const s = dg.surface;
  dg.log.m = 0; dg.log.l = 0; dg.log.pts = []; dg.log.recording = true;
  s.redraw();
  dg.log.recording = false;
  const samples = s.strokes.reduce((n, st) => n + st.samples.length, 0);
  const taps = s.strokes.filter((st) => st.samples.length === 1).length;
  let k = 0, exact = true;
  for (const st of s.strokes) {
    const want = st.samples.length === 1 ? [['M', st.samples[0]], ['L', st.samples[0]]] : st.samples.map((q, i) => [i ? 'L' : 'M', q]);
    for (const [c, q] of want) { const p = dg.log.pts[k++]; if (!p || p[0] !== c || p[1] !== q[0] || p[2] !== q[1]) exact = false; }
  }
  if (k !== dg.log.pts.length) exact = false;
  const drawn = dg.log.m + dg.log.l;
  dg.result = { strokes: s.strokes.length, samples, drawn, taps, exact, curves: dg.log.curves, live: dg.log.live };
  const raw = exact && dg.log.curves === 0 && drawn === samples + taps;
  $('diagPadOut').textContent = !s.strokes.length ? 'Nothing written yet.'
    : `${raw ? '✓ RAW' : '✕ NOT RAW'}: ${samples} sample${samples === 1 ? '' : 's'} stored in ${s.strokes.length} stroke${s.strokes.length === 1 ? '' : 's'}; ` +
      `${drawn} vertices drawn (${dg.log.m} moveTo + ${dg.log.l} lineTo${taps ? `, ${taps} dot${taps === 1 ? '' : 's'} drawn as a zero-length line` : ''}); ` +
      `every vertex ${exact ? 'IS' : 'is NOT'} a stored sample, in order; ${dg.log.curves} curve call${dg.log.curves === 1 ? '' : 's'}; live lineTo ${dg.log.live} for ${samples} samples.`;
  renderDiagPage();
}
const rng = (xs, d = 2) => (xs.length ? `${Math.min(...xs).toFixed(d)} – ${Math.max(...xs).toFixed(d)}` : '—');
const px = (r) => (r ? `${Math.round(r.x)}, ${Math.round(r.y)}, ${Math.round(r.w)} × ${Math.round(r.h)}` : '—');
function diagRows() {
  const s = dg.surface, ev = dg.ev || diagEvents();
  const pr = pressureSupport(s ? s.strokes : []);
  const rate = sampleRate(s ? s.strokes : []);
  const copies = (s ? s.strokes : []).reduce((a, st) => ({ all: a.all + st.samples.length, kept: a.kept + once(st.samples).length }), { all: 0, kept: 0 });
  const moves = ev.coalesced.length, coal = ev.coalesced.reduce((a, b) => a + b, 0);
  const evRate = moves > 1 && ev.lastT > ev.firstT ? (1000 * (moves - 1)) / (ev.lastT - ev.firstT) : null;
  const pen = [
    ['pointer types seen (down)', Object.keys(ev.down).length ? Object.entries(ev.down).map(([k, v]) => `${k} ${v}`).join(', ') : 'none yet — write in the box'],
    ['moves / up / cancel', `${Object.entries(ev.move).map(([k, v]) => `${k} ${v}`).join(', ') || '0'} / ${ev.up} / ${ev.cancel}`],
    ['pen hover moves', String(ev.hover)],
    ['pressure (pen down, events)', `${rng(ev.pressure, 3)}; distinct ${new Set(ev.pressure).size}`],
    ['pressure (stored strokes)', pr.supported == null ? 'nothing to judge yet' : `${pr.supported ? 'VARIES — supported' : 'does not vary — NOT supported'} (${rng(ev.pressure.length ? [pr.min, pr.max] : [], 3)}, ${pr.distinct} distinct, the lift's 0 not counted)`],
    ['tiltX / tiltY (°)', `${rng(ev.tiltX, 1)} / ${rng(ev.tiltY, 1)}`],
    ['altitude / azimuth (rad)', ev.alt.length ? `${rng(ev.alt)} / ${rng(ev.az)}` : 'not reported'],
    ['samples per second (stored)', rate.hz == null ? 'write a stroke of 3+ samples' : `${rate.hz.toFixed(1)} median of ${rate.strokes} stroke${rate.strokes === 1 ? '' : 's'} (${rate.perStroke.map((h) => h.toFixed(0)).join(', ')})`],
    ['samples sent twice', copies.all ? `${copies.all - copies.kept} of ${copies.all}${copies.all > copies.kept ? ' — left out of everything stored' : ''}` : '—'],
    ['pointermove events per second', evRate == null ? '—' : evRate.toFixed(1)],
    ['coalesced events per move', moves ? `${(coal / moves).toFixed(2)} mean, ${Math.max(...ev.coalesced)} max (${s && s.stats.coalescedSupported === false ? 'getCoalescedEvents NOT supported' : 'getCoalescedEvents supported'})` : '—'],
    ['ignored by the surface', s ? `touch ${s.stats.ignored.touch}, mouse ${s.stats.ignored.mouse}, other ${s.stats.ignored.other} (pen only${settings.allowFinger ? ' — finger allowed for testing' : ''})` : '—'],
  ];
  const vv = window.visualViewport, ins = readInsets(), o = screen.orientation;
  const screenRows = [
    ['device pixel ratio', String(window.devicePixelRatio || 1)],
    ['screen', `${screen.width} × ${screen.height} CSS px`],
    ['window (inner)', `${window.innerWidth} × ${window.innerHeight}`],
    ['visual viewport', vv ? `${vv.width.toFixed(1)} × ${vv.height.toFixed(1)} at ${vv.offsetLeft.toFixed(1)}, ${vv.offsetTop.toFixed(1)}, scale ${vv.scale.toFixed(3)}` : 'not provided'],
    ['safe-area insets (t r b l)', `${ins.top} ${ins.right} ${ins.bottom} ${ins.left}`],
    ['orientation', `${o ? `${o.type}, ${o.angle}°` : 'screen.orientation not provided'}; media: ${matchMedia('(orientation: landscape)').matches ? 'landscape' : 'portrait'}`],
    ['touch points / pointer media', `${navigator.maxTouchPoints || 0}; ${['fine', 'coarse'].filter((k) => matchMedia(`(any-pointer: ${k})`).matches).join(' + ') || 'none'} pointer, hover ${matchMedia('(any-hover: hover)').matches ? 'yes' : 'no'}`],
    ['screen key', `${scr.key}${scr.stale ? ` — the reported ${scr.reported.w} × ${scr.reported.h} cannot hold this window, so it was not used` : ''}`],
    ['layout viewport (measured)', `${layoutView().w.toFixed(1)} × ${layoutView().h.toFixed(1)}`],
    ['screen role', `${scr.role.role}${scr.role.by ? ` (by ${scr.role.by})` : ''} — ${modeOf(scr.role.role)} mode`],
    ['user agent', navigator.userAgent],
  ];
  const fold = [
    ['fold position', !crease ? 'none: this screen has no fold' : `${crease.by.toUpperCase()}: ${((crease.f * Math.max(layoutView().w, layoutView().h)) / settings.pxPerMm).toFixed(1)} mm from the ${plan.landscape ? 'left' : 'top'} (${(crease.f * 100).toFixed(1)} % of the long side)${crease.by === 'measured' ? `, ${foldText()}` : ' — the middle, until you place the line (/hand#/fold)'}`],
    ['writing layout', plan ? `${plan.rule}${plan.panel ? `, canvas on panel ${plan.panel}` : ''} (${plan.landscape ? 'landscape' : 'portrait'}) — nothing is blocked; the canvas is whatever this says` : '—'],
    ['canvas rect', plan && plan.canvas ? px(plan.canvas) : 'the whole window below the bar'],
    ['bar rect', plan ? px(plan.chrome) : '—'],
    ['fold band', plan && plan.fold ? `${px(plan.fold)} (${plan.foldBy}: ${FOLD_MARGIN_MM} mm either side of ${plan.foldBy === 'measured' ? 'your line' : 'the middle'})` : 'none'],
  ];
  // HOW THE PAGE CONCLUDED WHAT IT CONCLUDED — raw readings beside each conclusion
  const vvp = window.visualViewport;
  const diagMm = settings.calibrated ? screenDiagonalMm(scr.w, scr.h, settings.pxPerMm) : null;
  const mql = matchMedia('(orientation: landscape)').matches;
  const roleWhy = scr.role.by === 'mark' ? `you marked this screen ${scr.role.role}`
    : scr.role.by === 'known size' ? `the Duo's ${scr.role.role} screen is ${scr.w} × ${scr.h}`
    : scr.role.by === 'size' ? `calibrated diagonal ${diagMm.toFixed(1)} mm against the split ${OUTER_INNER_SPLIT_MM.toFixed(1)} mm (under = outer)`
    : 'no mark, not a size this page knows, not calibrated';
  const cfg = configNow();
  const detect = [
    ['path taken', plan ? (plan.rule === 'half' ? `one side of the crease (your setting), the crease ${plan.foldBy}` : 'canvas = the whole window under the bar') : '—'],
    ['orientation: used by the layout', plan ? `${plan.landscape ? 'landscape' : 'portrait'} (visual viewport ${vvp ? `${vvp.width.toFixed(0)} × ${vvp.height.toFixed(0)}` : 'n/a'}, width ≥ height?)` : '—'],
    ['orientation: window / media / screen.orientation', `${window.innerWidth >= window.innerHeight ? 'landscape' : 'portrait'} / ${mql ? 'landscape' : 'portrait'} / ${screen.orientation ? screen.orientation.type : 'n/a'}${plan && (window.innerWidth >= window.innerHeight) !== plan.landscape ? ' — THE SOURCES DISAGREE' : ''}`],
    ['screen role concluded', `${scr.role.role}${scr.role.by ? ` by ${scr.role.by}` : ''}: ${roleWhy} — this is only a label now; it blocks nothing`],
    ['configuration stamped on an attempt', JSON.stringify(cfg)],
    ['turn-sideways note', settings.hintTurnDismissed ? 'dismissed (stays dismissed)' : (layoutHint({ landscape: plan ? plan.landscape : true, widthMm: canvasMm().w }) ? 'showing' : 'not needed')],
  ];
  const ppm = settings.pxPerMm;
  const { w: cw, h: ch } = canvasPx();
  const pn = panelReport(cw, ch, ppm, settings.xHeightMm, ruledRows);
  const others = Object.entries(settings.calibrations || {}).filter(([k]) => k !== scr.key);
  const panelRows = [
    ['px per mm (this screen)', settings.calibrated ? `${ppm.toFixed(3)}, measured here` : `not calibrated: ${calText(scr.cal)}`],
    ['screen diagonal', settings.calibrated ? `${screenDiagonalMm(scr.w, scr.h, ppm).toFixed(1)} mm (${(screenDiagonalMm(scr.w, scr.h, ppm) / 25.4).toFixed(2)} in) — outer under ${OUTER_INNER_SPLIT_MM.toFixed(1)} mm` : 'calibrate to measure'],
    ['writing panel', `${cw.toFixed(0)} × ${ch.toFixed(0)} px = ${pn.widthMm.toFixed(1)} × ${pn.heightMm.toFixed(1)} mm${settings.calibrated ? '' : ' (uncalibrated: mm are a guess)'}`],
    ['ruled rows', `${pn.rows} at ${settings.xHeightMm} mm (x-height ${pn.xhPx.toFixed(1)} px); ${pn.rowsAtTarget} at the target's ${PANEL_TARGET.xHeightMm} mm`],
    ['against the target', `~${PANEL_TARGET.widthMm} mm wide, ~${PANEL_TARGET.rows} rows at ${PANEL_TARGET.xHeightMm} mm: ${pn.short ? 'SHORT — report these numbers' : 'met'} (the x-height is never shrunk to fit)`],
    ['other screens calibrated', others.length ? others.map(([k, c]) => `${k}: ${c.pxPerMm.toFixed(3)} px/mm`).join(' | ') : 'none'],
  ];
  return { pen, screen: screenRows, fold: fold.concat(detect), panel: panelRows };
}
function diagMap() {
  const vv = window.visualViewport;
  const W = vv ? vv.width : window.innerWidth, H = vv ? vv.height : window.innerHeight;
  const k = 400 / Math.max(W, H), w = W * k, h = H * k;
  const r = (q, cls) => (q ? `<rect class="${cls}" x="${(q.x * k).toFixed(1)}" y="${(q.y * k).toFixed(1)}" width="${(q.w * k).toFixed(1)}" height="${(q.h * k).toFixed(1)}"/>` : '');
  $('diagMap').setAttribute('viewBox', `-2 -2 ${(w + 4).toFixed(1)} ${(h + 20).toFixed(1)}`);
  $('diagMap').innerHTML = `<rect class="v" x="0" y="0" width="${w.toFixed(1)}" height="${h.toFixed(1)}"/>` +
    r(plan && plan.fold, 'fold') + r(plan && plan.canvas, 'canvas') + `<text x="0" y="${(h + 14).toFixed(1)}">${esc(`${Math.round(W)} × ${Math.round(H)} · ${plan ? plan.rule : ''} · canvas petrol, fold grey${plan && plan.foldBy ? ` (${plan.foldBy})` : ''}`)}</text>`;
}
function renderDiagPage() {
  if (current.view !== 'diag') return;
  const rows = diagRows();
  const dl = (id, list) => { $(id).innerHTML = list.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join(''); };
  dl('diagPen', rows.pen); dl('diagScreen', rows.screen); dl('diagFold', rows.fold); dl('diagPanel', rows.panel);
  diagMap();
}
function diagReport() {
  const rows = diagRows();
  const sec = (t, list) => `${t}\n${list.map(([k, v]) => `  ${k}: ${v}`).join('\n')}`;
  return [`/hand diagnostics — ${new Date().toISOString()}`, buildReportLine(BUILD), `scribble: ${$('diagPadOut').textContent}`, sec('PEN', rows.pen), sec('SCREEN', rows.screen), sec('FOLD', rows.fold), sec('PANEL', rows.panel),
    `raw: ${JSON.stringify({ result: dg.result || null, events: dg.ev ? { down: dg.ev.down, move: dg.ev.move, hover: dg.ev.hover, coalescedMax: dg.ev.coalesced.length ? Math.max(...dg.ev.coalesced) : null } : null, crease, plan, screen: scr })}`].join('\n\n');
}
function enterDiag() {
  ensureDiagSurface();
  requestAnimationFrame(() => { dg.surface.size(); diagCheck(); });
}
$('diagClear').addEventListener('click', () => { if (!dg.surface) return; dg.surface.clear(); dg.ev = diagEvents(); dg.log.curves = 0; dg.log.live = 0; diagCheck(); });
$('diagCopy').addEventListener('click', async () => {
  const text = diagReport();
  window.__hand.lastDiagReport = text;
  try { await navigator.clipboard.writeText(text); $('diagStatus').textContent = 'report copied'; }
  catch {
    const ta = document.createElement('textarea'); ta.value = text; document.body.append(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch { /* none */ }
    ta.remove(); $('diagStatus').textContent = ok ? 'report copied' : 'copy refused by the browser: screenshot the page instead';
  }
});
const markScreen = (role) => {
  settings.screenRoles = { ...(settings.screenRoles || {}) };
  if (role) settings.screenRoles[scr.key] = role; else delete settings.screenRoles[scr.key];
  store.saveSettings(settings); layoutViewport(); renderDiagPage();
};
$('diagMarkOuter').addEventListener('click', () => markScreen('outer'));
$('diagMarkInner').addEventListener('click', () => markScreen('inner'));
$('diagMarkClear').addEventListener('click', () => markScreen(null));

$('dataExport').addEventListener('click', async () => {
  await cutSoon();
  const doc = await store.exportAll(SCORING_VERSION, { raw: !!settings.exportRaw });
  doc.pages = await exportSessions(!!settings.exportRaw).catch(() => []);
  const blob = new Blob([JSON.stringify(doc)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `hand-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  $('dataStatus').textContent = `exported ${doc.count} attempt${doc.count === 1 ? '' : 's'} and ${doc.specimenCount} specimen${doc.specimenCount === 1 ? '' : 's'}${doc.pages.length ? `, ${doc.pages.length} page session${doc.pages.length === 1 ? '' : 's'}` : ''}${rawText(doc)}`;
});
/* The letter list: one row for each letter cut from her words, no ink (hand-index.js). Small enough to hand over. */
$('dataLetters').addEventListener('click', async () => {
  $('dataStatus').textContent = 'listing your letters…';
  const cov = coverNow(await listCut());
  const text = indexText(letterIndex(glyphsOnScale(cov.glyphs, settings.calibrations || {}), cov.classes, unitOf, Date.now())), a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = `hand-letters-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  $('dataStatus').textContent = `listed ${cov.glyphs.filter((g) => !g.rec.why.includes('out')).length} letters, ${Math.max(1, Math.round(text.length / 1024))} KB`;
});
/* The raw pen stream in an export: one setting, a box beside each export button. */
const rawText = (doc) => (doc.rawStream ? `, with the raw pen stream${doc.rawStreamLost ? ` (${doc.rawStreamLost} stored before it was kept)` : ''}` : '');
const rawBoxes = [$('capRaw'), $('dataRaw')];
const showRaw = () => { for (const b of rawBoxes) b.checked = !!settings.exportRaw; };
for (const b of rawBoxes) b.addEventListener('change', () => { settings.exportRaw = b.checked; store.saveSettings(settings); showRaw(); });
showRaw();
$('dataImport').addEventListener('change', async () => {
  const f = $('dataImport').files[0];
  if (!f) return;
  try {
    const doc = JSON.parse(await f.text());
    const r = await store.importAll(doc, SCORING_VERSION), pg = await importSessions(doc.pages);
    settings = store.loadSettings(); progress = store.loadProgress(); showRaw();
    const rescored = await migrate(true);
    wordsChanged();
    $('dataStatus').textContent = `imported ${r.added} attempt${r.added === 1 ? '' : 's'} and ${r.specimensAdded} specimen${r.specimensAdded === 1 ? '' : 's'}; ` +
      (pg.added ? `${pg.added} page session${pg.added === 1 ? '' : 's'}; ` : '') + `${r.skipped + r.specimensSkipped + pg.skipped} already here${r.invalid + pg.invalid ? `; ${r.invalid + pg.invalid} not readable, left out` : ''}` +
      (rescored ? `; ${rescored} rescored under scoring v${SCORING_VERSION} (first scores kept)` : '');
  } catch (e) { $('dataStatus').textContent = `✕ not imported: ${e.message}`; }
  $('dataImport').value = '';
});
$('dataClear').addEventListener('click', async () => {
  if (!confirm('Delete every stored attempt in this browser? Export first if you want a copy.')) return;
  await store.clearAll();
  progress = store.loadProgress();
  $('dataStatus').textContent = 'all attempts deleted';
});

function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }

/* test hook: read-only views of the page's own state (tools/verify-hand.mjs) */
window.__hand = {
  surface: null,
  settings: () => settings,
  setSettings(patch) { settings = { ...settings, ...patch }; store.saveSettings(settings); },
  feedback: () => fb,
  progress: () => progress,
  progressReady: () => progressReady,
  SCORING_VERSION,
  nextDrill,
  ZONES,
  plan: () => plan,
  panel: () => panel,
  drafts: loadDrafts,
  screen: () => scr,
  view: layoutView,
  crease: () => crease,
  recut: () => recut(),
  catalogue: () => cat,
  choose: () => choose,
  cuts: () => cuts.state,
  page: () => ({ current: current.page, session: pages.session() }),
  models: () => models,
  specText: () => specText(),
};

layoutViewport();
progressReady.then(route);
