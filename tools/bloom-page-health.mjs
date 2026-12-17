#!/usr/bin/env node
/* PAGE HEALTH AUDIT of /bloom (bloom.html, bloom.js, bloom-registry.js,
   bloom-file.js, bloom.css). Read docs/bloom-page-health-audit.md.

   IN CI (Eva, Dec 17): bloom-panel.yml runs the no-sweep desktop pass
   (--only desktop --skip sweep,typed) and --negative-control. The sweep, the
   typed values and the phone pass stay by hand. Run it by hand:

     CHROMIUM_EXECUTABLE=/opt/pw-browsers/chromium node tools/bloom-page-health.mjs
       [--only desktop|phone]     one width (default: both, one after the other)
       [--skip a,b]               skip phases: load, controls, states, sweep, typed, roundtrip, ring, phone
       [--states a,b]             only these named states (see STATES)
       [--json <file>]            write every finding and every read-out seen
       [--negative-control]       serve the page with each shipped fix reverted;
                                  the check that names the fix must fail

   WHAT IT DOES. It serves the repo, opens the real page in headless Chromium at
   a DESKTOP width (1440 x 900) and a PHONE width (390 x 844, touch, DPR 3) and
   reports, per width:

     1. console errors and warnings, page errors (unhandled rejections arrive
        as page errors), failed requests and HTTP >= 400, over the whole run;
        the time from navigation start to the first settled build.
     2. every visible control renders; no text in the panel holds NaN,
        undefined, null, [object or Infinity; no slider read-out is empty;
        every section opens by a real click on its summary. The same again in
        a list of non-default STATES that reveal hidden controls, and with each
        newly revealed slider at its minimum and at its maximum.
     3. click-to-type (F5) on every slider: an in-range value, an out-of-range
        value and garbage, through a real click (a tap on the phone) and real
        key presses.
     4. save -> reload -> load round trips of the DEFAULT design and of lotus
        v12 (loaded as new from the photo-to-bloom subset): the two saved files
        identical but for `savedAt`, the two exported STLs byte-identical; the
        export's triangle count against the read-out.
     4b. the LAYER RING read-outs (Eva's Dec 16 rulings): three layers, layer 2
        owning 0.60 and layer 3 owning 1.30 — layer 2 is PUSHED with the rim
        and layer 3 (the grower) moves out to keep the layers' own spacing
        outside layer 1 (Dec 16, second ruling; #646); each
        picked, its control's read-out and the panel's LAYER RINGS / HUB GROWN
        lines must say asked vs built, pushed and the gap, the slider keeping
        what was asked.
     5. phone only, REPORTED and never failed: horizontal overflow, controls
        under 24 px, text under 10 px. tools/verify-site-mobile.mjs gates some
        of this in WebKit; this is Chromium and fixes nothing.

   WHAT IT IS NOT. It measures no geometry (the STL gates do), compares no
   pixel, and reads no canvas. Three.js is served from node_modules and the
   webfonts are aborted, as in every bloom gate, so the load time is this
   machine's CPU and not a network. Chromium only. A read-out that is wrong
   but well-formed is invisible to it.

   The verdict line is printed FIRST and LAST. FAIL = a plain defect (an error,
   a bad read-out, a control that does not render, a round trip that differs).
   The phone list, the warnings and the over-long read-outs are findings, not
   failures. Exit code through process.exitCode. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { findChromium } from './chromium-harness.mjs';
import { ROOT, CONTROLS, SECTIONS, UMBEL_DEPTH2_DEFAULTS, serveRepo, settleBuild, applyConfig, analyzeStl } from './bloom-harness.mjs';

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n, d = null) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const ONLY = opt('--only');
const SKIP = new Set((opt('--skip', '') || '').split(',').filter(Boolean));
const ONLY_STATES = opt('--states') ? new Set(opt('--states').split(',')) : null;
const JSON_OUT = opt('--json');
const NEGATIVE = flag('--negative-control');

const WIDTHS = [
  { name: 'desktop', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, hasTouch: false, isMobile: false },
  { name: 'phone', viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
].filter((w) => !ONLY || w.name === ONLY);

const SETTLE_MS = 240000;          // one build, worst case (a mophead at a slider maximum)
const STATE_SWEEP_BUDGET_MS = 420000;   // per state, for the sweep and the typed values together
const LOAD_SAMPLES = 3;
const CLICK_MS = 30000;            // a real click's wait for its target (a slow runner, a heavy state)
const LONG_READOUT_CHARS = 160;
const LONG_READOUT_LINES = 3;
const BAD = /NaN|undefined|\bnull\b|\[object|Infinity/;
const LOTUS = path.join(ROOT, 'docs/photo-to-bloom/eva-set/lotus/lotus-v12.subset.bloom-design.json');

/* THE STATES. Each is applied onto a FRESH page (a reload cannot rot) through
   the harness's applyConfig — values set and the real input/change events
   fired, the way a load does it. `pick` chooses a scope in the page's own
   picker. Every value is inside its control's range. */
const S = (o) => Object.entries(o).map(([id, value]) => ({ id, value }));
const STATES = [
  { name: 'default', sets: [] },
  { name: 'layers x 3', sets: S({ layerCount: 3 }) },
  { name: 'petal form', sets: S({ petalSpineCurl: 60, petalRoll: 60, petalCup: 0.4, buckleAmp: 0.2, lobeDepth: 0.3, varianceSize: 0.2, varianceForm: 0.3, varianceSpacing: 0.3, headRise: 0.5 }) },
  { name: 'fringe', sets: S({ petalTipEnd: 0.6, fringeCount: 4 }) },
  { name: 'drawn curves', sets: S({ petalCurlMode: 'CURVE', petalOutlineMode: 'CURVE' }) },
  { name: 'centre', sets: S({ stamenCount: 12, gynoecium: 'STYLE', stamenCoil: 'BRAIDED' }) },
  { name: 'stem + simple leaves', sets: S({ stemLength: 80, leafLength: 40, stemNodeSwelling: 0.5, stemNodeKink: 0.5 }) },
  { name: 'compound leaves', sets: S({ stemLength: 80, leafLength: 60, leafType: 'COMPOUND' }) },
  { name: 'lobed leaves', sets: S({ stemLength: 80, leafLength: 60, leafType: 'LOBED' }) },
  { name: 'sepals x 2 tiers', sets: S({ stemLength: 60, stemDiameter: 12, sepalCount: 5, sepalTiers: 2 }) },
  { name: 'tube', sets: S({ petalTilt: 75, tubeLayer1: 20 }) },
  { name: 'sphere head', sets: S({ placement: 'CONTINUOUS', hubShape: 'SPHERE', stemLength: 60 }) },
  { name: 'infill VORONOI', sets: S({ petalInfill: 'VORONOI' }) },
  { name: 'texture BONE', sets: S({ petalTexture: 'BONE' }) },
  { name: 'texture RIBS', sets: S({ petalTexture: 'RIBS' }) },
  { name: 'raceme', sets: S({ stemLength: 120, inflorescence: 'RACEME', leafLength: 30 }) },
  { name: 'raceme with vertical pedicels', sets: S({ stemLength: 120, inflorescence: 'RACEME', leafLength: 30, pedicelAngle: 90 }) },
  { name: 'umbel', sets: S({ stemLength: 60, inflorescence: 'UMBEL' }) },
  /* `expect`: a read-out the page's own code means to print in this state (a
     clause silently dropped is a defect a NaN scan cannot see) */
  { name: 'umbel depth 2', sets: S({ stemLength: 60, inflorescence: 'UMBEL', umbelDepth: '2', ...UMBEL_DEPTH2_DEFAULTS }), expect: [['umbelFlorets', /each ray-tip knot \d+\.\d+ mm across/]] },
  { name: 'per-layer values, layer picked', sets: S({ layerCount: 3, scopeLayers: 'ON' }), pick: 1 },
  { name: 'FAN, per-petal values, pair picked', sets: S({ placement: 'FAN', scopePetals: 'ON' }), pick: 1 },
].filter((s) => !ONLY_STATES || ONLY_STATES.has(s.name));

/* ---------- the shipped fixes this tool can revert (--negative-control) ----------
   One row per fix: the file, the fixed text, the text it replaced, and the
   check id that must fail on the reverted page. Every anchor is checked to
   match exactly once before any run. */
const FIXES = [
  /* the umbel's knot read-outs read `knot.radiusMm`, a field the knot record
     no longer has (it carries `widthMm`), so they printed "NaN mm across" */
  { id: 'umbel-knot-width', file: 'bloom-registry.js', fixed: "converging in one knot ${p.knot.widthMm.toFixed(2)} mm across (a dome ${(p.knot.widthMm / (2 * p.outerR)).toFixed(2)}x", reverted: "converging in one knot ${(2 * p.knot.radiusMm).toFixed(2)} mm across (a dome ${(p.knot.radiusMm / p.outerR).toFixed(2)}x",
    check: 'bad-text', match: /NaN/, phases: ['states'], states: ['umbel'] },
  { id: 'umbel-knot-width-pedicels', file: 'bloom-registry.js', fixed: "the knot a dome ${p.knot.widthMm.toFixed(2)} mm across", reverted: "the knot a dome ${(2 * p.knot.radiusMm).toFixed(2)} mm across",
    check: 'bad-text', match: /\] umbelFlorets:/, phases: ['states'], states: ['umbel'] },
  { id: 'umbel-knot-width-compound', file: 'bloom-registry.js', fixed: "rays converging in one knot ${p.knot.widthMm.toFixed(2)} mm across, each ending", reverted: "rays converging in one knot ${(2 * p.knot.radiusMm).toFixed(2)} mm across, each ending",
    check: 'bad-text', match: /\] inflorescence:/, phases: ['states'], states: ['umbel depth 2'] },
  { id: 'umbel-knot-width-rays', file: 'bloom-registry.js', fixed: "converging in a knot ${p.knot.widthMm.toFixed(2)} mm across`;", reverted: "converging in a knot ${(2 * p.knot.radiusMm).toFixed(2)} mm across`;",
    check: 'bad-text', match: /\] umbelRays:/, phases: ['states'], states: ['umbel depth 2'] },
  /* a vertical pedicel's shared-node offset is infinite (no leaf, by the law),
     and the read-out printed the rods' offset as the number `Infinity` */
  { id: 'shared-node-infinite', file: 'bloom.js', fixed: "      : `\\n     SHARED NODE no leaf can be seated under a pedicel:", reverted: "      : `\\n     SHARED NODE one leaf under each pedicel, at the pedicel's own azimuth, seated INFINITELY below it (the pedicel clears the leaf BLADE's own top skin — which binds over the rods' ${sn.offsetRodMm.toFixed(2)} by the ${MIN_FEATURE_MM.toFixed(2)} mm gap) — no leaf:",
    check: 'bad-text', match: /Infinity/, phases: ['states'], states: ['raceme with vertical pedicels'] },
  /* not past fixes but the two read-outs Eva's Dec 16 rulings ask for (#646):
     the grower's control and the HUB GROWN line must say it moved out to keep
     the layers' own spacing. Each plant drops one clause; the ring phase must
     name it. Added when the audit went into CI (Dec 17), because the ring
     check had gone stale on main with nothing to say so. */
  { id: 'ring-gap-unsaid-on-the-control', file: 'bloom-registry.js', fixed: "    if (p.own.gapped) {\n      const gp = p.own.gapped,", reverted: "    if (false && p.own.gapped) {\n      const gp = p.own.gapped,",
    check: 'ring-readout', match: /layer 3's read-out does not say the gap/, phases: ['ring'] },
  { id: 'ring-gap-unsaid-on-the-hub-line', file: 'bloom.js', fixed: "  const b = gp ? `; the grower moved", reverted: "  const b = false ? `; the grower moved",
    check: 'ring-readout', match: /HUB GROWN line does not name the gap/, phases: ['ring'] },
];

/* ------------------------------------------------------------------ helpers */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fmtMs = (ms) => (ms >= 1000 ? `${(ms / 1000).toFixed(2)} s` : `${Math.round(ms)} ms`);
const clip = (s, n = 140) => { s = String(s).replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n)}…` : s; };

async function launch(w, port, mutate = null, keep = null) {
  const browser = await chromium.launch({ executablePath: findChromium(), args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: w.viewport, deviceScaleFactor: w.deviceScaleFactor, hasTouch: w.hasTouch, isMobile: w.isMobile, acceptDownloads: true });
  const log = keep || { console: [], pageErrors: [], failed: [], http: [], phase: 'load' };
  const newPage = async () => {
    const page = await ctx.newPage();
    page.on('dialog', (d) => d.accept().catch(() => {}));
    page.on('console', (m) => { const t = m.type(); if ((t === 'error' || t === 'warning') && !/fonts\.(googleapis|gstatic)\.com/.test((m.location() && m.location().url) || '')) log.console.push({ type: t, text: m.text(), phase: log.phase }); });
    page.on('pageerror', (e) => log.pageErrors.push({ text: String((e && e.stack) || e), phase: log.phase }));
    page.on('requestfailed', (r) => { if (!/fonts\.(googleapis|gstatic)\.com/.test(r.url())) log.failed.push({ url: r.url(), why: r.failure() && r.failure().errorText, phase: log.phase }); });
    page.on('response', (r) => { if (r.status() >= 400) log.http.push({ url: r.url(), status: r.status(), phase: log.phase }); });
    await page.route('**cdn.jsdelivr.net/**', (route) => {
      const rel = new URL(route.request().url()).pathname.replace(/^\/npm\/three@[^/]+\//, '');
      try { route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(ROOT, 'node_modules/three', rel)) }); } catch { route.abort(); }
    });
    await page.route('**fonts.googleapis.com/**', (route) => route.abort());
    await page.route('**fonts.gstatic.com/**', (route) => route.abort());
    if (mutate) {
      await page.route(`**/${mutate.file}`, (route) => {
        const src = fs.readFileSync(path.join(ROOT, mutate.file), 'utf8');
        route.fulfill({ status: 200, contentType: 'text/javascript', body: src.replace(mutate.fixed, mutate.reverted) });
      });
    }
    return page;
  };
  /* open the page AS SHIPPED (print preview on, as a visitor gets it) */
  const open = async (page) => {
    await page.goto(`http://127.0.0.1:${port}/bloom.html`, { waitUntil: 'load', timeout: 120000 });
    const ms = await page.waitForFunction(() => {
      const st = window.__bloomBuildState && window.__bloomBuildState();
      const el = document.getElementById('readout');
      return st && st.count >= 1 && st.pending === false && el && /tris/.test(el.textContent) ? performance.now() : false;
    }, null, { timeout: 120000 }).then((h) => h.jsonValue());
    /* Auto-rotate OFF, through the page's own checkbox, once the first build is
       timed. It is view chrome this audit does not judge (it reads no canvas),
       and left on the page redraws every frame: on a CI runner's software GL a
       mophead frame takes long enough that a click's wait for its target to
       hold still ran past 8 s (Dec 17, the first CI run, "umbel depth 2"). */
    await page.evaluate(() => { const el = document.getElementById('autoRotate'); if (el && el.checked) { el.checked = false; el.dispatchEvent(new Event('change', { bubbles: true })); } });
    return ms;
  };
  return { browser, ctx, log, newPage, open };
}

/* IN-PAGE: everything the panel shows, read off the DOM. A control is VISIBLE
   when neither it nor an ancestor carries `hidden` (a closed <details> is not
   hidden: the page's own rule). `openAll` opens the ancestors of every
   visible control first, so a rect can be measured. */
const SNAPSHOT = ({ bad, openFor }) => {
  const BADRE = new RegExp(bad);
  const panel = document.querySelector('aside.bl-panel');
  const root = document.getElementById('panelControls');
  const hiddenUp = (el, stop) => { for (let n = el; n && n !== stop; n = n.parentElement) if (n.hidden) return true; return false; };
  const out = { controls: [], sections: [], text: [], readout: document.getElementById('readout').textContent, status: document.getElementById('designStatus').hidden ? '' : document.getElementById('designStatus').textContent };
  if (openFor) {
    const el = document.getElementById(openFor);
    const chain = [];
    for (let n = el && el.parentElement; n && n !== root; n = n.parentElement) if (n instanceof HTMLDetailsElement) chain.unshift(n);
    for (const d of chain) d.open = true;
  }
  for (const wrap of root.querySelectorAll('.bl-ctrl')) {
    const input = wrap.querySelector('input[type="range"], select, .bl-curve, [id]');
    const lab = wrap.querySelector('label');
    const id = lab ? lab.htmlFor : (input && input.id);
    const el = document.getElementById(id);
    const visible = !hiddenUp(wrap, panel);
    const val = wrap.querySelector('.bl-val');
    const kind = el instanceof HTMLSelectElement ? 'choice' : (el instanceof HTMLInputElement && el.type === 'range' ? 'slider' : 'curve');
    const r = wrap.getBoundingClientRect(), ri = el ? el.getBoundingClientRect() : { width: 0, height: 0 };
    const vr = val ? val.getBoundingClientRect() : { width: 0, height: 0 };
    const lh = val ? parseFloat(getComputedStyle(val).lineHeight) || parseFloat(getComputedStyle(val).fontSize) * 1.4 : 0;
    const rects = val ? val.getClientRects() : [];
    const tops = new Set(Array.from(rects).map((q) => Math.round(q.top)));
    let closed = false; for (let n = wrap.parentElement; n && n !== root; n = n.parentElement) if (n instanceof HTMLDetailsElement && !n.open) closed = true;
    out.controls.push({
      id, kind, visible, closed, section: wrap.closest('details') && wrap.closest('details').dataset.section,
      label: lab ? Array.from(lab.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent).join('').trim() : '',
      readout: val ? val.textContent : '', lines: tops.size, readoutW: vr.width, lineH: lh,
      w: r.width, h: r.height, iw: ri.width, ih: ri.height,
      value: el ? (kind === 'curve' ? '(curve)' : el.value) : null, min: el && el.min, max: el && el.max, step: el && el.step, disabled: !!(el && el.disabled),
      selected: kind === 'choice' && el.selectedIndex >= 0 ? el.options[el.selectedIndex].textContent : null,
      selectedHidden: kind === 'choice' && el.selectedIndex >= 0 ? el.options[el.selectedIndex].hidden : false,
      editable: val ? val.hasAttribute('contenteditable') : false,
    });
  }
  for (const det of root.querySelectorAll('details')) {
    out.sections.push({ id: det.dataset.section, parent: det.dataset.parent || null, visible: !hiddenUp(det, panel), open: det.open, summary: det.querySelector(':scope > summary').textContent });
  }
  /* every text node in the panel that is not under [hidden] */
  const tw = document.createTreeWalker(panel, NodeFilter.SHOW_TEXT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    const t = n.textContent;
    if (!BADRE.test(t)) continue;
    const p = n.parentElement;
    if (p.closest('option') && !p.selected) continue;
    if (hiddenUp(p, panel.parentElement)) continue;
    const c = p.closest('.bl-ctrl');
    out.text.push({ where: c ? (c.querySelector('label') || {}).htmlFor : (p.closest('[id]') || {}).id || p.className, text: t.slice(0, 300) });
  }
  return out;
};

const setValue = (page, id, value) => page.evaluate(({ id, value }) => {
  const el = document.getElementById(id);
  el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return el.value;
}, { id, value: String(value) });

async function settle(page, ms = SETTLE_MS) { const t = Date.now(); await settleBuild(page, ms); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r()))); return Date.now() - t; }

/* ------------------------------------------------------------------ one width */
async function runWidth(w, port, mutate = null, onlyChecks = null) {
  const R = { name: w.name, fails: [], findings: [], info: {}, readouts: {}, typed: [], sweep: [], phone: null, roundtrip: [] };
  const fail = (check, text) => R.fails.push({ check, text });
  const find = (check, text) => R.findings.push({ check, text });
  const want = (p) => !SKIP.has(p) && (!onlyChecks || onlyChecks.has(p));
  let B = await launch(w, port, mutate);
  const { log } = B;
  /* a browser that died mid-run (seen once on the phone width, DPR 3) is
     relaunched for the next state and the death is a finding, never a hang */
  const freshPage = async (where) => {
    try { return await B.newPage(); } catch (e) {
      find('browser-relaunched', `[${where}] the browser had closed (${clip(e.message, 80)}); relaunched`);
      try { await B.browser.close(); } catch {}
      B = await launch(w, port, mutate, log);
      return B.newPage();
    }
  };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bloom-health-'));
  const seen = new Set();            // sliders swept / typed once, in the first state that shows them
  const everVisible = new Set();
  const noteReadout = (c, state) => {
    if (w.name !== 'desktop' || c.kind !== 'slider') return;
    const prev = R.readouts[c.id];
    if (!prev || c.readout.length > prev.text.length) R.readouts[c.id] = { text: c.readout, lines: c.lines, state, label: c.label };
  };
  const judge = (snap, state, extra = '') => {
    const at = `${state}${extra}`;
    /* quote the text AROUND the bad token, not its start (a long read-out
       clipped from the start hides the very word the check found) */
    const around = (t) => { const m = BAD.exec(t); return m ? `…${clip(t.slice(Math.max(0, m.index - 120), m.index + 40), 200)}…` : clip(t); };
    for (const t of snap.text) fail('bad-text', `[${at}] ${t.where}: "${around(t.text)}"`);
    if (BAD.test(snap.readout)) fail('bad-text', `[${at}] #readout: "${around(snap.readout)}"`);
    for (const c of snap.controls) {
      if (!c.visible) continue;
      everVisible.add(c.id);
      if (c.kind === 'slider' && !c.readout.trim()) fail('empty-readout', `[${at}] ${c.id}: the read-out is empty`);
      if (c.kind === 'choice' && (c.selected === null || !String(c.selected).trim())) fail('empty-readout', `[${at}] ${c.id}: no option is selected`);
      if (!c.label) fail('no-label', `[${at}] ${c.id}: the control has no label text`);
      noteReadout(c, at);
    }
  };

  try {
    /* ---------- 1. load ---------- */
    if (want('load')) {
      log.phase = 'load';
      const times = [];
      for (let i = 0; i < LOAD_SAMPLES; i++) { const p = await B.newPage(); times.push(await B.open(p)); if (i === 0) { await sleep(600); R.info.loadConsole = log.console.length; R.info.loadErrors = log.pageErrors.length; } await p.close(); }
      times.sort((a, b) => a - b);
      R.info.firstBuildMs = times[Math.floor(times.length / 2)];
      R.info.firstBuildAll = times;
    }

    /* ---------- 2. controls and sections, per state; 3. sweep and typed ---------- */
    if (want('controls') || want('states')) {
      for (const st of STATES) {
        if (st.name !== 'default' && !want('states')) continue;
        log.phase = `state: ${st.name}`;
        const page = await freshPage(`state: ${st.name}`);
        const t0 = Date.now();
        try {
          await B.open(page);
          if (st.sets.length) {
            const bad = await applyConfig(page, st.sets, null, { settleMs: SETTLE_MS });
            for (const b of bad) fail('state-not-applied', `[${st.name}] ${b}`);
          }
          if (st.pick !== undefined) {
            const picked = await page.evaluate((i) => {
              const sel = document.getElementById('scopePick');
              if (document.getElementById('scopeBar').hidden || sel.options.length <= i) return null;
              sel.selectedIndex = i; sel.dispatchEvent(new Event('change', { bubbles: true }));
              return sel.options[i].textContent;
            }, st.pick);
            if (picked === null) fail('scope-pick', `[${st.name}] the scope picker is hidden or has no option ${st.pick}`);
            else st.picked = picked;
          }
          const buildMs = await settle(page);
          let snap = await page.evaluate(SNAPSHOT, { bad: BAD.source, openFor: null });
          judge(snap, st.name);
          for (const [id, re] of st.expect || []) { const c = snap.controls.find((x) => x.id === id); if (!c || !re.test(c.readout)) fail('readout-missing', `[${st.name}] ${id}: the read-out does not say ${re} — "${clip(c ? c.readout : '(no control)', 200)}"`); }
          const visIds = snap.controls.filter((c) => c.visible).map((c) => c.id);

          /* every visible section opens by a real click on its summary, and
             its controls then have a box */
          let opened = 0;
          for (const sec of snap.sections.filter((s) => s.visible)) {
            const ok = await page.evaluate((id) => {
              const det = document.getElementById(`sec-${id}`);
              const root = document.getElementById('panelControls');
              const chain = [];
              for (let n = det.parentElement; n && n !== root; n = n.parentElement) if (n instanceof HTMLDetailsElement) chain.unshift(n);
              for (const d of chain) d.open = true;
              det.open = false;
              return true;
            }, sec.id);
            await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())));
            const sum = page.locator(`#sec-${sec.id} > summary`);
            try { if (w.hasTouch) await sum.tap({ timeout: CLICK_MS }); else await sum.click({ timeout: CLICK_MS }); } catch (e) { fail('section-open', `[${st.name}] section "${sec.id}": the summary could not be clicked — ${clip(e.message, 400)}`); continue; }
            await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
            const s2 = await page.evaluate(SNAPSHOT, { bad: BAD.source, openFor: null });
            const now = s2.sections.find((x) => x.id === sec.id);
            if (!now.open) { fail('section-open', `[${st.name}] section "${sec.id}" did not open on a click`); continue; }
            opened++;
            if (!sec.summary.trim()) fail('no-label', `[${st.name}] section "${sec.id}" has an empty summary`);
            for (const c of s2.controls.filter((x) => x.visible && x.section === sec.id)) {
              if (!(c.w > 0 && c.h > 0 && c.iw > 0 && c.ih > 0)) fail('not-rendered', `[${st.name}] ${c.id}: no box in its open section (wrapper ${c.w.toFixed(0)}x${c.h.toFixed(0)}, input ${c.iw.toFixed(0)}x${c.ih.toFixed(0)})`);
              if (w.name === 'desktop' && c.kind === 'slider' && R.readouts[c.id]) R.readouts[c.id].lines = Math.max(R.readouts[c.id].lines, c.lines);
            }
            if (w.name === 'phone' && want('phone')) await phoneScan(page, R, `${st.name} / ${sec.id}`, `#sec-${sec.id}`);
            judge(s2, st.name, ` / section ${sec.id} open`);
          }
          R.info.states = R.info.states || [];
          const stRow = { name: st.name, picked: st.picked || null, controls: visIds.length, sections: snap.sections.filter((s) => s.visible).length, opened, buildMs, swept: 0, typed: 0, skipped: [] };
          R.info.states.push(stRow);

          /* sliders this state shows for the first time: min, max, typed */
          const fresh = snap.controls.filter((c) => c.visible && c.kind === 'slider' && !seen.has(c.id));
          for (const c of fresh) {
            if (!(want('sweep') || want('typed'))) break;
            if (Date.now() - t0 > STATE_SWEEP_BUDGET_MS) { stRow.skipped.push(c.id); continue; }
            seen.add(c.id);
            const orig = c.value;
            const lo = Number(c.min), hi = Number(c.max), step = Number(c.step) || 1;
            if (want('sweep')) {
              for (const [tag, v] of [['min', lo], ['max', hi]]) {
                log.phase = `sweep: ${st.name} / ${c.id} ${tag}`;
                const e0 = log.pageErrors.length + log.console.filter((m) => m.type === 'error').length;
                let ms = null;
                try { await setValue(page, c.id, v); ms = await settle(page); } catch (e) { fail('sweep-build', `[${st.name}] ${c.id} at its ${tag} (${v}): the build did not settle — ${clip(e.message, 100)}`); }
                const s3 = await page.evaluate(SNAPSHOT, { bad: BAD.source, openFor: c.id });
                judge(s3, st.name, ` / ${c.id} at ${tag} ${v}`);
                const e1 = log.pageErrors.length + log.console.filter((m) => m.type === 'error').length;
                if (e1 > e0) fail('sweep-error', `[${st.name}] ${c.id} at its ${tag} (${v}): ${e1 - e0} new error(s)`);
                R.sweep.push({ state: st.name, id: c.id, at: tag, value: v, ms });
                if (ms !== null && ms > 15000) find('slow-build', `[${st.name}] ${c.id} at its ${tag} (${v}): the build took ${fmtMs(ms)}`);
              }
              await setValue(page, c.id, orig); await settle(page);
              stRow.swept++;
            }
            if (want('typed')) {
              log.phase = `typed: ${st.name} / ${c.id}`;
              const n = Math.round((hi - lo) / step);
              let k = Math.round(n * 0.37); if (Math.abs(lo + k * step - Number(orig)) < step / 2) k = Math.min(n, k + 1);
              const dec = (String(step).split('.')[1] || '').length;
              const inRange = (lo + k * step).toFixed(dec);
              const over = (hi + (hi - lo) + 1).toFixed(dec);
              const rec = { state: st.name, id: c.id, label: c.label, min: lo, max: hi, step, disabled: c.disabled, tries: [] };
              for (const [tag, text] of [['in-range', inRange], ['out-of-range', over], ['garbage', 'abc']]) {
                await setValue(page, c.id, orig); await settle(page);
                const before = await page.evaluate(SNAPSHOT, { bad: BAD.source, openFor: c.id }).then((s) => s.controls.find((x) => x.id === c.id));
                const span = page.locator(`.bl-ctrl:has(#${c.id}) .bl-val`).first();
                let entered = false, err = null;
                try {
                  await span.scrollIntoViewIfNeeded({ timeout: CLICK_MS });
                  if (w.hasTouch) await span.tap({ timeout: CLICK_MS }); else await span.click({ timeout: CLICK_MS });
                  entered = await page.evaluate((id) => { const v = document.getElementById(id).closest('.bl-ctrl').querySelector('.bl-val'); return v.hasAttribute('contenteditable') && document.activeElement === v; }, c.id);
                  if (entered) { await page.keyboard.type(text); await page.keyboard.press('Enter'); }
                } catch (e) { err = clip(e.message, 100); }
                try { await settle(page); } catch (e) { err = `the build did not settle — ${clip(e.message, 80)}`; }
                const after = await page.evaluate(SNAPSHOT, { bad: BAD.source, openFor: c.id }).then((s) => ({ c: s.controls.find((x) => x.id === c.id), s }));
                judge(after.s, st.name, ` / ${c.id} typed "${text}"`);
                const got = after.c ? after.c.value : null;
                let outcome;
                if (err) outcome = `error: ${err}`;
                else if (!entered) outcome = 'no typed entry (the read-out did not become editable)';
                else if (tag === 'in-range') outcome = Math.abs(Number(got) - Number(inRange)) < step / 2 ? 'set' : `NOT set (slider at ${got})`;
                else if (tag === 'out-of-range') outcome = Number(got) === hi ? 'clamped to the maximum, silently' : `slider at ${got}`;
                else outcome = got === before.value ? 'ignored, value kept' : `CHANGED the value to ${got}`;
                if (after.c && after.c.editable) outcome += '; the read-out was LEFT editable';
                rec.tries.push({ tag, typed: text, before: before.value, after: got, readout: after.c && after.c.readout, outcome });
                if (entered && tag === 'in-range' && !/^set/.test(outcome) && !c.disabled) fail('typed-value', `[${st.name}] ${c.id}: typed ${text} (in range ${lo}..${hi}) and the slider reads ${got}`);
                if (entered && tag === 'garbage' && !/^ignored/.test(outcome)) fail('typed-value', `[${st.name}] ${c.id}: typed "abc" and the value moved ${before.value} -> ${got}`);
                if (/LEFT editable/.test(outcome)) fail('typed-value', `[${st.name}] ${c.id}: the read-out stayed editable after ${tag}`);
                if (err) fail('typed-value', `[${st.name}] ${c.id} (${tag}): ${err}`);
              }
              await setValue(page, c.id, orig); await settle(page);
              R.typed.push(rec);
              stRow.typed++;
            }
          }
          if (stRow.skipped.length) find('sweep-budget', `[${st.name}] ${stRow.skipped.length} slider(s) not swept or typed inside the ${fmtMs(STATE_SWEEP_BUDGET_MS)} state budget: ${stRow.skipped.join(', ')}`);
          if (w.name === 'phone' && want('phone') && st.name === 'default') await phoneScan(page, R, 'default (as loaded)', 'body', true);
        } catch (e) {
          fail('state-crashed', `[${st.name}] the run of this state threw: ${clip((e && e.stack) || e, 300)}`);
        }
        await page.close();
      }
      R.info.neverVisible = CONTROLS.map((c) => c.id).filter((id) => !everVisible.has(id));
      R.info.controlsSeen = everVisible.size;
      R.info.slidersSwept = R.sweep.length / 2;
    }

    /* ---------- 4b. the layer ring's read-outs (Dec 16) ---------- */
    if (want('ring')) {
      log.phase = 'layer ring read-outs';
      const page = await B.newPage();
      try {
        await B.open(page);
        const bad = await applyConfig(page, S({ layerCount: 3, scopeLayers: 'ON' }), null, { settleMs: SETTLE_MS });
        for (const b of bad) fail('state-not-applied', `[layer ring] ${b}`);
        await page.evaluate(() => window.__bloomScopes({ layers: [{ layer: 1, offsets: {}, values: { layerRing: 0.6 } }, { layer: 2, offsets: {}, values: { layerRing: 1.3 } }], petals: [], tiers: [], strands: [] }));
        await settle(page);
        const read = async (layer) => {
          await page.evaluate((L) => window.__bloomScopeView.select({ kind: 'layer', layer: L, slot: 0 }), layer);
          await settle(page);
          return page.evaluate(() => { const el = document.getElementById('layerRing'); return { value: el.value, said: el.closest('.bl-ctrl').querySelector('.bl-val').textContent, readout: document.getElementById('readout').textContent }; });
        };
        const l2 = await read(1), l3 = await read(2);
        R.info.ring = { layer2: l2.said, layer3: l3.said, rings: (l3.readout.match(/LAYER RINGS[^\n]*/) || [''])[0], hub: (l3.readout.match(/HUB GROWN[^\n]*/) || [''])[0] };
        const need = [
          [Number(l2.value) === 0.6, `layer 2 (owns 0.60, pushed): the slider shows ${l2.value}, not the asked 0.60`],
          [/asked 0\.60x, built 0\.90x \(PUSHED OUT WITH THE RIM/.test(l2.said), `layer 2's read-out does not say asked 0.60 / built 0.90, PUSHED: "${clip(l2.said, 200)}"`],
          [Number(l3.value) === 1.3, `layer 3 (the grower, moved out by the gap): the slider shows ${l3.value}, not the asked 1.30`],
          [/asked 1\.30x, built 1\.\d+x \(moved out 1\.30x -> 1\.\d+x to keep the layers' own spacing, \d+\.\d\d mm outside layer 1\)/.test(l3.said), `layer 3's read-out does not say the gap, asked vs built: "${clip(l3.said, 220)}"`],
          [/layer 2 0\.90x[^;]*asked 0\.60x, PUSHED/.test(R.info.ring.rings), `the LAYER RINGS line does not say layer 2 was pushed: "${clip(R.info.ring.rings, 260)}"`],
          [/the grower moved 1\.30x -> 1\.\d+x to keep the layers' own spacing, \d+\.\d\d mm \([^)]*\) outside layer 1/.test(R.info.ring.hub), `the HUB GROWN line does not name the gap: "${clip(R.info.ring.hub, 300)}"`],
        ];
        for (const [ok, why] of need) if (!ok) fail('ring-readout', why);
        for (const t of [l2.said, l3.said, R.info.ring.rings, R.info.ring.hub]) if (BAD.test(t)) fail('bad-text', `[layer ring] "${clip(t, 200)}"`);
      } catch (e) { fail('state-crashed', `[layer ring] ${clip((e && e.stack) || e, 300)}`); }
      await page.close();
    }

    /* ---------- 4. round trips ---------- */
    if (want('roundtrip')) {
      const download = async (page, sel, name, ms = 300000) => {
        const [dl] = await Promise.all([page.waitForEvent('download', { timeout: ms }).catch(() => null), page.click(sel, { timeout: ms })]);
        if (!dl) return null;
        const fp = path.join(tmp, name); await dl.saveAs(fp); return fs.readFileSync(fp);
      };
      const noStamp = (buf) => buf.toString('utf8').replace(/"savedAt":\s*"[^"]*"/, '"savedAt": ""');
      const trip = async (label, first) => {
        log.phase = `round trip: ${label}`;
        const row = { label };
        const p1 = await B.newPage(); await B.open(p1);
        const st1 = await first(p1); await settle(p1);
        row.loadStatus = st1 || null;
        const a = await download(p1, '#saveDesign', `${label}-a.json`);
        const s1 = await download(p1, '#exportStl', `${label}-a.stl`);
        const ro = await p1.evaluate(() => document.getElementById('readout').textContent);
        await p1.close();
        if (!a) { fail('roundtrip', `[${label}] Save design produced no download`); return row; }
        if (!s1) { fail('roundtrip', `[${label}] Get STL produced no download (read-out: ${clip(ro, 200)})`); return row; }
        const tris = s1.readUInt32LE(80);
        const m = /exported bloom\.stl · tris \(export\) ([\d,]+)/.exec(ro);
        row.stlBytes = s1.length; row.tris = tris; row.readoutTris = m ? Number(m[1].replace(/,/g, '')) : null;
        if (s1.length !== 84 + 50 * tris) fail('export', `[${label}] the STL is ${s1.length} bytes, not 84 + 50 x ${tris}`);
        if (row.readoutTris !== tris) fail('export', `[${label}] the STL holds ${tris} triangles and the read-out says ${m ? m[1] : `nothing ("${clip(ro.split('\n').pop(), 120)}")`}`);
        const an = analyzeStl(s1); row.boundary = an.boundary ?? an.boundaryEdges ?? null;
        const p2 = await B.newPage(); await B.open(p2);
        await p2.setInputFiles('#designFile', path.join(tmp, `${label}-a.json`));
        await p2.waitForFunction(() => { const d = window.__bloomDesign.last(); return d && d.action !== 'saved'; }, null, { timeout: 30000 });
        await settle(p2);
        const last = await p2.evaluate(() => { const d = window.__bloomDesign.last(); return { action: d.action, notes: (d.notes || []).map((n) => `[${n.kind}] ${n.text}`), error: d.error || null, status: document.getElementById('designStatus').textContent }; });
        row.reload = last;
        if (last.action !== 'loaded') fail('roundtrip', `[${label}] the page refused its own save: ${last.error}`);
        if (last.notes.length) fail('roundtrip', `[${label}] loading the page's own save reported ${last.notes.length} note(s): ${clip(last.notes.join(' | '), 300)}`);
        const b = await download(p2, '#saveDesign', `${label}-b.json`);
        const s2 = await download(p2, '#exportStl', `${label}-b.stl`);
        await p2.close();
        row.jsonBytes = a.length;
        row.jsonSame = !!b && noStamp(a) === noStamp(b);
        row.stlSame = !!s2 && Buffer.compare(s1, s2) === 0;
        if (!row.jsonSame) fail('roundtrip', `[${label}] save -> reload -> load -> save: the two design files differ beyond savedAt${b ? ` (${firstDiff(noStamp(a), noStamp(b))})` : ' (no second download)'}`);
        if (!row.stlSame) fail('roundtrip', `[${label}] save -> reload -> load: the two STLs differ${s2 ? ` (${s1.length} vs ${s2.length} bytes)` : ' (no second download)'}`);
        R.roundtrip.push(row);
        return row;
      };
      await trip('default', async () => null);
      if (fs.existsSync(LOTUS)) {
        const row = await trip('lotus-v12', async (p) => {
          await p.setInputFiles('#designFileNew', LOTUS);
          await p.waitForFunction(() => window.__bloomDesign.last() && window.__bloomDesign.last().asNew, null, { timeout: 30000 });
          const d = await p.evaluate(() => { const d = window.__bloomDesign.last(); return { action: d.action, applied: d.applied, named: d.named, notes: (d.notes || []).map((n) => `[${n.kind}] ${n.text}`), error: d.error || null, status: document.getElementById('designStatus').textContent }; });
          if (d.action !== 'loaded') fail('load-as-new', `[lotus-v12] Load as new refused the subset: ${d.error}`);
          else if (d.applied !== d.named) fail('load-as-new', `[lotus-v12] Load as new applied ${d.applied} of the ${d.named} controls the subset names`);
          if (d.notes.length) find('load-as-new', `[lotus-v12] Load as new reported ${d.notes.length} note(s): ${clip(d.notes.join(' | '), 300)}`);
          return d;
        });
        R.info.lotus = row.loadStatus;
      } else find('roundtrip', `lotus v12 not found at ${path.relative(ROOT, LOTUS)}; that round trip was not run`);
    }
  } finally {
    await B.browser.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  /* the run's console, page errors and requests */
  const noise = (t) => /GPU stall due to ReadPixels|GL Driver Message|WebGL: INVALID_|Automatic fallback to software WebGL/i.test(t);
  R.info.consoleErrors = log.console.filter((m) => m.type === 'error' && !noise(m.text));
  R.info.consoleWarnings = log.console.filter((m) => m.type === 'warning' && !noise(m.text));
  R.info.rendererNoise = log.console.filter((m) => noise(m.text)).length;
  R.info.pageErrors = log.pageErrors; R.info.failed = log.failed; R.info.http = log.http;
  const uniq = (rows, key) => { const m = new Map(); for (const r of rows) { const k = key(r); const e = m.get(k) || { ...r, n: 0 }; e.n++; m.set(k, e); } return [...m.values()]; };
  for (const e of uniq(R.info.pageErrors, (r) => r.text.split('\n')[0])) fail('page-error', `${e.n}x ${clip(e.text, 300)} (first during ${e.phase})`);
  for (const e of uniq(R.info.consoleErrors, (r) => r.text)) fail('console-error', `${e.n}x ${clip(e.text, 300)} (first during ${e.phase})`);
  for (const e of uniq(R.info.failed, (r) => r.url)) fail('request-failed', `${e.n}x ${e.url} — ${e.why}`);
  for (const e of uniq(R.info.http, (r) => r.url)) fail('http', `${e.n}x HTTP ${e.status} ${e.url}`);
  for (const e of uniq(R.info.consoleWarnings, (r) => r.text.replace(/[\d.]+/g, '#'))) find('console-warning', `${e.n}x ${clip(e.text, 300)} (first during ${e.phase})`);
  return R;
}

function firstDiff(a, b) { let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; return `first difference at character ${i}: "${clip(a.slice(Math.max(0, i - 40), i + 40), 90)}" vs "${clip(b.slice(Math.max(0, i - 40), i + 40), 90)}"`; }

/* PHONE, REPORT ONLY: overflow, small tap targets, small text, inside `scope`. */
async function phoneScan(page, R, where, scope, wholePage = false) {
  const r = await page.evaluate(({ scope, wholePage }) => {
    const vis = (el) => { const cs = getComputedStyle(el); const b = el.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && b.width > 0 && b.height > 0 && !el.closest('[hidden]'); };
    const name = (el) => el.id ? `#${el.id}` : (el.closest('.bl-ctrl') && el.closest('.bl-ctrl').querySelector('label') ? `${el.tagName.toLowerCase()} in ${(el.closest('.bl-ctrl').querySelector('label').htmlFor)}` : `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : ''} "${(el.textContent || '').trim().slice(0, 24)}"`);
    const root = document.querySelector(scope);
    const out = { overflow: null, wide: [], small: [], tiny: [] };
    if (wholePage) {
      const de = document.documentElement;
      out.overflow = { scrollWidth: de.scrollWidth, innerWidth: window.innerWidth, bodyScrollWidth: document.body.scrollWidth };
      for (const el of document.body.querySelectorAll('*')) { if (!vis(el)) continue; const b = el.getBoundingClientRect(); if (b.right > window.innerWidth + 1 || b.left < -1) out.wide.push(`${name(el)} (${Math.round(b.left)}..${Math.round(b.right)})`); }
    }
    for (const el of root.querySelectorAll('button, select, input, summary, a, label.bl-btn, .bl-val')) {
      if (!vis(el) || (el.tagName === 'INPUT' && el.type === 'file')) continue;
      const b = el.getBoundingClientRect();
      if (b.width < 24 || b.height < 24) out.small.push(`${name(el)} ${Math.round(b.width)}x${Math.round(b.height)}`);
    }
    for (const el of root.querySelectorAll('*')) {
      if (!vis(el)) continue;
      if (!Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
      if (el.tagName === 'OPTION') continue;
      const fs = parseFloat(getComputedStyle(el).fontSize);
      if (fs < 10) out.tiny.push(`${name(el)} ${fs}px`);
    }
    return out;
  }, { scope, wholePage });
  R.phone = R.phone || { overflow: null, wide: new Set(), small: new Map(), tiny: new Map(), scans: 0 };
  R.phone.scans++;
  if (r.overflow) R.phone.overflow = r.overflow;
  for (const x of r.wide) R.phone.wide.add(x);
  const kind = (s) => s.replace(/#\S+|in \S+|"[^"]*"/, '').replace(/\s+/g, ' ').trim();
  for (const x of r.small) { const k = kind(x); const e = R.phone.small.get(k) || { n: 0, eg: x }; e.n++; R.phone.small.set(k, e); }
  for (const x of r.tiny) { const k = kind(x); const e = R.phone.tiny.get(k) || { n: 0, eg: x }; e.n++; R.phone.tiny.set(k, e); }
}

/* ------------------------------------------------------------------ report */
function verdictOf(Rs) {
  const f = Rs.reduce((n, r) => n + r.fails.length, 0), g = Rs.reduce((n, r) => n + r.findings.length, 0);
  return `BLOOM PAGE HEALTH: ${f ? 'FAIL' : 'PASS'} — ${Rs.map((r) => `${r.name} ${r.fails.length} defect(s), ${r.findings.length} finding(s)`).join(' · ')}${f ? '' : g ? ' (findings are reported, not failed)' : ''}`;
}
function report(Rs) {
  const L = [];
  L.push(verdictOf(Rs), '');
  for (const R of Rs) {
    const i = R.info;
    L.push(`=== ${R.name.toUpperCase()} ===`);
    if (i.firstBuildMs !== undefined) L.push(`time to first build: ${fmtMs(i.firstBuildMs)} (median of ${i.firstBuildAll.length}: ${i.firstBuildAll.map(fmtMs).join(', ')}; three.js local, webfonts aborted)`);
    L.push(`console errors ${i.consoleErrors.length} · console warnings ${i.consoleWarnings.length} · page errors ${i.pageErrors.length} · failed requests ${i.failed.length} · HTTP >= 400 ${i.http.length} · renderer noise lines not counted ${i.rendererNoise}`);
    if (i.states) {
      L.push(`controls seen visible: ${i.controlsSeen} of ${CONTROLS.length} · sections in the registry ${SECTIONS.length} · sliders swept min and max: ${i.slidersSwept} · sliders typed into: ${R.typed.length}`);
      for (const s of i.states) L.push(`  ${s.name.padEnd(36)} ${String(s.controls).padStart(3)} controls · ${s.opened}/${s.sections} sections opened · build ${fmtMs(s.buildMs)} · swept ${s.swept} · typed ${s.typed}${s.picked ? ` · picked "${s.picked}"` : ''}${s.skipped.length ? ` · ${s.skipped.length} left out (budget)` : ''}`);
      if (i.neverVisible.length) L.push(`  never visible in any state (${i.neverVisible.length}): ${i.neverVisible.join(', ')}`);
    }
    if (R.typed.length) {
      const tally = {};
      for (const t of R.typed) for (const x of t.tries) { const k = `${x.tag}: ${x.outcome.replace(/[-\d.]+$/, '#').replace(/\(slider at .*\)/, '(slider elsewhere)')}`; tally[k] = (tally[k] || 0) + 1; }
      L.push('typed values:'); for (const [k, n] of Object.entries(tally).sort()) L.push(`  ${String(n).padStart(4)} x ${k}`);
      for (const t of R.typed) for (const x of t.tries) if (x.tag === 'out-of-range' && !/^clamped/.test(x.outcome)) L.push(`    ${t.id} [${t.state}]: typed ${x.typed} (max ${t.max}) -> ${x.outcome}${t.disabled ? ' (control disabled)' : ''}`);
      for (const t of R.typed) for (const x of t.tries) if (x.tag === 'in-range' && !/^set/.test(x.outcome)) L.push(`    ${t.id} [${t.state}]: typed ${x.typed} -> ${x.outcome}${t.disabled ? ' (control disabled)' : ''}`);
    }
    if (R.info.ring) L.push(`layer ring (layer 2 owns 0.60, layer 3 owns 1.30): layer 2 "${clip(R.info.ring.layer2, 150)}" · layer 3 "${clip(R.info.ring.layer3, 170)}"`);
    for (const r of R.roundtrip) L.push(`round trip ${r.label}: design file ${r.jsonBytes} bytes, ${r.jsonSame ? 'identical but for savedAt' : 'DIFFERENT'} · STL ${r.stlBytes} bytes, ${r.tris} tris (read-out ${r.readoutTris}), ${r.stlSame ? 'byte-identical' : 'DIFFERENT'}${r.loadStatus ? ` · loaded as new: ${r.loadStatus.applied} of ${r.loadStatus.named} named controls, ${r.loadStatus.notes.length} note(s)` : ''}`);
    if (R.name === 'desktop') {
      const long = Object.entries(R.readouts).filter(([, v]) => v.text.length > LONG_READOUT_CHARS || v.lines > LONG_READOUT_LINES).sort((a, b) => b[1].text.length - a[1].text.length);
      L.push(`over-long slider read-outs (> ${LONG_READOUT_CHARS} characters or > ${LONG_READOUT_LINES} lines): ${long.length}`);
      for (const [id, v] of long) L.push(`  ${id} (${v.text.length} chars, ${v.lines} lines) [${v.state}]: ${v.text}`);
    }
    if (R.phone) {
      const p = R.phone;
      L.push(`phone (reported, never failed; ${p.scans} scans):`);
      if (p.overflow) L.push(`  horizontal overflow: document ${p.overflow.scrollWidth} px wide in a ${p.overflow.innerWidth} px window${p.overflow.scrollWidth > p.overflow.innerWidth ? ' — OVERFLOWS' : ' — none'}; ${p.wide.size} element(s) reach past the window${p.wide.size ? `: ${[...p.wide].slice(0, 8).join('; ')}` : ''}`);
      L.push(`  controls under 24 px: ${[...p.small.values()].reduce((n, e) => n + e.n, 0)} in ${p.small.size} kind(s)`); for (const [k, e] of p.small) L.push(`    ${String(e.n).padStart(4)} x ${k} — e.g. ${e.eg}`);
      L.push(`  text under 10 px: ${[...p.tiny.values()].reduce((n, e) => n + e.n, 0)} in ${p.tiny.size} kind(s)`); for (const [k, e] of p.tiny) L.push(`    ${String(e.n).padStart(4)} x ${k} — e.g. ${e.eg}`);
    }
    L.push(`DEFECTS (${R.fails.length}):`); for (const f of R.fails) L.push(`  [${f.check}] ${f.text}`);
    L.push(`FINDINGS (${R.findings.length}):`); for (const f of R.findings) L.push(`  [${f.check}] ${f.text}`);
    L.push('');
  }
  L.push(verdictOf(Rs));
  return L.join('\n');
}

/* ------------------------------------------------------------------ main */
const { server, port } = await serveRepo();
try {
  if (NEGATIVE) {
    /* every anchor first, for every fix, before any browser opens */
    let bad = 0;
    for (const f of FIXES) {
      const src = fs.readFileSync(path.join(ROOT, f.file), 'utf8');
      const n = src.split(f.fixed).length - 1;
      if (n !== 1) { console.log(`NEGATIVE CONTROL REFUSED: "${f.id}" — its fixed text matches ${n} times in ${f.file}, not once`); bad++; }
    }
    if (!FIXES.length) console.log('NEGATIVE CONTROL: no fix is registered, nothing to revert.');
    for (const f of bad ? [] : FIXES) {
      const w = WIDTHS.find((x) => x.name === (f.width || 'desktop')) || WIDTHS[0];
      const saveStates = STATES.slice();
      if (f.states) { STATES.length = 0; STATES.push(...saveStates.filter((s) => f.states.includes(s.name))); }
      const R = await runWidth(w, port, f, new Set(f.phases));
      STATES.length = 0; STATES.push(...saveStates);
      const hit = R.fails.filter((x) => x.check === f.check && (!f.match || f.match.test(x.text)));
      const ok = hit.length > 0;
      console.log(`${ok ? 'ok  ' : 'MISS'} ${f.id}: reverted in ${f.file}; check [${f.check}] ${ok ? `fired ${hit.length}x — ${clip(hit[0].text, 160)}` : 'stayed silent'}`);
      if (!ok) bad++;
    }
    console.log(bad ? `NEGATIVE CONTROL: FAIL (${bad})` : `NEGATIVE CONTROL: PASS — ${FIXES.length} of ${FIXES.length} reverted fixes were caught`);
    if (bad) process.exitCode = 1;
  } else {
    const Rs = [];
    for (const w of WIDTHS) Rs.push(await runWidth(w, port));
    console.log(report(Rs));
    if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify(Rs.map((R) => ({ ...R, phone: R.phone && { overflow: R.phone.overflow, wide: [...R.phone.wide], small: [...R.phone.small], tiny: [...R.phone.tiny] } })), null, 1));
    if (Rs.some((R) => R.fails.length)) process.exitCode = 1;
  }
} finally {
  server.close();
}
