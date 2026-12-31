/* bloom-ux-lab.js — trial panels over the real /bloom (docs/bloom-ux-discovery.md). THROWAWAY: nothing imports it and
   nothing links to it. The page in the frame is the shipped one; this adds a stylesheet and a few elements to its document
   and reads its panel. A choice is an attribute on the frame's <body>, so "As it is" is the shipped page exactly. */
import { CONTROLS, SECTIONS, DEFAULTS, sectionLabel } from './bloom-registry.js';

/* A. SIMPLE: the main adjustment behind every choice the panel offers (the rule of the Flower's #71 proposal, applied to
   Bloom: Bloom itself has never had a Standard / Advanced split — every control is marked standard). */
const SIMPLE = ['petalCount', 'spread', 'placement', 'layerCount', 'petalLength', 'petalWidth', 'petalTipShape', 'petalTilt', 'petalCup', 'petalSpineCurl',
  'petalInfill', 'infillDensity', 'petalTexture', 'textureHeight', 'ribHeight', 'headRise', 'stamenCount', 'stamenLength', 'stamenCoil', 'gynoecium', 'styleLength',
  'sepalCount', 'sepalScale', 'sepalAngle', 'stemLength', 'stemDiameter', 'leafType', 'leafLength', 'leafNodes', 'inflorescence', 'umbelFlorets', 'floretNodes', 'pedicelLength', 'pedicelAngle', 'sheetThickness'];

/* The five longest read-outs, in a trial wording. Each takes its numbers from the shipped sentence. */
const n = (s, re, d = 1) => { const m = s.match(re); return m ? Number(m[1].replace(/,/g, '')).toFixed(d) : null; };
const TRIM = [
  [/^APEX NIB/, (s) => `Petal tip: a 0.1 mm point. The petal is ${n(s, /drawn ([\d.]+) mm/)} mm long for ${n(s, /against the ([\d.]+)/)} asked.`],
  [/^NEIGHBOURS/, (s) => { const d = Number(n(s, /nearest petal approach (-?[\d.]+) mm/, 2)); return d < 0 ? `Petals pass through each other by up to ${Math.abs(d).toFixed(1)} mm.` : `The nearest petals are ${d.toFixed(1)} mm apart.`; }],
  [/^OUTLINE CURVE/, (s) => `Petal outline: your drawn curve, ${(2 * n(s, /widest ([\d.]+) mm/, 2)).toFixed(0)} mm across at its widest.`],
  [/^SPINE CURVE/, (s) => `Petal spine: your drawn curve, bending ${n(s, /· ([\d.]+)° built/, 0)}° along its length.`],
  [/^ROOT TAPER/, (s) => `Petal root: ${n(s, /is ([\d.]+) mm thick/)} mm thick, to carry a ${n(s, /a ([\d.]+) mm petal/, 0)} mm petal.`],
  /* and the short warnings that show most often */
  [/^RIM CLAMPED/, (s) => `The petal edge is thinner than asked in ${n(s, /at (\d+) loc/, 0)} narrow places (${n(s, /the rim is ([\d.]+) mm/, 2)} mm).`],
  [/^CUP CLAMPED/, () => 'The petal cup is held back at the tips so the sheet does not fold.'],
  [/^SEAM CLEARANCE/, () => 'The petal starts a little further from its foot so the sheet does not fold.'],
  [/FOLD LIMIT/, () => 'The curl is held back so the sheet does not fold.'],
];
const CHANGED = /CLAMPED|FLOORED|FOLD LIMIT|REFUSED|NO ROOM|NOT BUILT|HUB GROWN|PASS THROUGH|does not fit|could not/i;
const short = (p) => { for (const [re, f] of TRIM) if (re.test(p)) return f(p); return p.split(/ — | · /)[0].replace(/\s+/g, ' ').slice(0, 110); };

const CSS = `
.ux { display: none; }
.ux-off { display: none !important; }
.ux button, .ux input, .ux select { font: inherit; color: var(--color-ink); background: var(--color-ground); border: 1px solid var(--color-line-strong); border-radius: 7px; }
.ux button { cursor: pointer; }
/* controls */
body[data-ux-controls="simple"] .ux-simple, body[data-ux-controls="search"] .ux-search, body[data-ux-controls="parts"] .ux-parts { display: block; margin: 0 0 12px; }
.ux-seg { display: flex; gap: 6px; } .ux-seg button { flex: 1; height: 38px; }
.ux button[aria-pressed="true"] { border-color: var(--color-petrol); color: var(--color-petrol); }
.ux-search input { width: 100%; height: 40px; padding: 0 10px; font-size: 16px; }
.ux-hits { margin: 6px 0 0; padding: 0; list-style: none; max-height: 260px; overflow-y: auto; }
.ux-hits button { display: flex; justify-content: space-between; gap: 10px; width: 100%; min-height: 40px; padding: 6px 4px; text-align: left; border: 0; border-bottom: 1px solid var(--color-line); border-radius: 0; background: none; font-size: 12px; }
.ux-hits small { color: var(--color-dim); font-size: 11px; }
.ux-count { margin-left: auto; font-size: 10.5px; letter-spacing: 0; text-transform: none; color: var(--color-petrol); }
body:not([data-ux-controls="search"]) .ux-count { display: none; }
.ux-parts div { display: flex; flex-wrap: wrap; gap: 6px; } .ux-parts button { height: 38px; padding: 0 11px; font-size: 12px; }
.bl-ctrl.ux-flash { outline: 1px solid var(--color-petrol); outline-offset: 5px; border-radius: 3px; }
/* read-outs */
body:not([data-ux-read="now"]) #readout { display: none; }
body[data-ux-read="chip"] .ux-chip, body[data-ux-read="notes"] .ux-notes { display: block; }
.ux-chip button { width: 100%; min-height: 40px; padding: 6px 10px; text-align: left; font-size: 12px; }
.ux-full { white-space: pre-line; margin: 8px 0 0; font-size: 10.5px; line-height: 1.5; color: var(--color-dim); }
.ux-notes p { margin: 0 0 7px; font-size: 12px; line-height: 1.5; } .ux-notes .ux-warn::before { content: '! '; }
.ux-notes button { min-height: 36px; padding: 4px 10px; font-size: 11px; }
body:not([data-ux-read="now"]) .bl-val.ux-cut { font-size: 0; } body:not([data-ux-read="now"]) .bl-val.ux-cut::after { content: attr(data-ux-short); font-size: 11px; }
/* phone: every trial has 44 px sliders and hides the title, which the panel covers today */
@media (max-width: 700px) {
  body:not([data-ux-phone="now"]) .bl-header { display: none; }
  body:not([data-ux-phone="now"]) .bl-ctrl input[type=range] { height: 44px; }
  body:not([data-ux-phone="now"]) .bl-ctrl select { height: 44px; font-size: 16px; }
  body:not([data-ux-phone="now"]) .bl-sec > summary { min-height: 44px; font-size: 12px; }
  body:not([data-ux-phone="now"]) .bl-ctrl label { font-size: 13px; }
  body:not([data-ux-phone="now"]) .bl-ctrl--capped::after { height: 44px; }
  body:not([data-ux-phone="now"]) .bl-panel { left: 0; right: 0; top: auto; bottom: 0; width: auto; border-radius: 14px 14px 0 0; padding: 0 16px calc(14px + env(safe-area-inset-bottom)); background: var(--color-raised); backdrop-filter: none; }
  body[data-ux-phone="sheet"] .bl-panel { height: var(--ux-sheet, 46%); max-height: none; transition: height .18s ease; }
  body[data-ux-phone="sheet"] #bloom-canvas { transform: translateY(calc(var(--ux-sheet-px, 0px) / -2)); transition: transform .18s ease; }
  body[data-ux-phone="sheet"] .ux-grip { display: block; position: sticky; top: 0; z-index: 5; margin: 0 -16px 4px; background: var(--color-raised); }
  .ux-grip button { width: 100%; height: 40px; border: 0; background: none; touch-action: none; } .ux-grip button::before { content: ''; display: block; width: 44px; height: 4px; margin: 0 auto; border-radius: 2px; background: var(--color-dim); }
  body[data-ux-phone="toggle"] .bl-panel, body[data-ux-phone="dock"] .bl-panel { top: 0; max-height: none; height: 100%; border-radius: 0; border: 0; padding-top: calc(14px + env(safe-area-inset-top)); padding-bottom: calc(84px + env(safe-area-inset-bottom)); }
  body[data-ux-phone="toggle"][data-ux-view="flower"] .bl-panel, body[data-ux-phone="dock"][data-ux-view="flower"] .bl-panel { display: none; }
  body[data-ux-view="panel"]:is([data-ux-phone="toggle"], [data-ux-phone="dock"]) .bl-viewpanel { display: none; }
  body[data-ux-phone="toggle"] .ux-flip { display: block; position: fixed; z-index: 9; left: 16px; right: 16px; bottom: calc(16px + env(safe-area-inset-bottom)); }
  .ux-flip button { width: 100%; height: 50px; font-size: 14px; border-color: var(--color-petrol); }
  body[data-ux-phone="dock"] .ux-dock { display: block; position: fixed; z-index: 9; left: 0; right: 0; bottom: 0; padding: 10px 16px calc(12px + env(safe-area-inset-bottom)); background: var(--color-raised); border-top: 1px solid var(--color-line-strong); }
  body[data-ux-phone="dock"][data-ux-view="panel"] .ux-dock-one { display: none; }
  .ux-dock-one b { display: flex; justify-content: space-between; gap: 12px; font-weight: 400; font-size: 14px; } .ux-dock-one input[type=range] { width: 100%; height: 48px; accent-color: var(--color-petrol); } .ux-dock-one select { width: 100%; height: 46px; margin: 6px 0; font-size: 16px; }
  .ux-dock-row { display: flex; gap: 8px; } .ux-dock-row button { flex: 1; height: 46px; font-size: 13px; }
  body[data-ux-phone="dock"][data-ux-view="flower"] #bloom-canvas { transform: translateY(-70px); }
}`;

const $ = (id) => document.getElementById(id), frame = $('labFrame');
let doc, win, body, panel, root, read;
const add = (cls, html, before) => { const e = doc.createElement('div'); e.className = `ux ${cls}`; e.innerHTML = html; before.parentNode.insertBefore(e, before); return e; };
const ctrlOf = (id) => doc.getElementById(id)?.closest('.bl-ctrl') || null;
const live = (e) => !!e && !e.closest('[hidden]');
const frames = () => new Promise((r) => win.requestAnimationFrame(() => setTimeout(r, 30)));
const edited = (c) => { const e = doc.getElementById(c.id); if (!e || typeof DEFAULTS[c.id] === 'object') return false; return String(e.value) !== String(DEFAULTS[c.id]); };
const top = (id) => { let s = SECTIONS.find((x) => x.id === id); while (s && s.parent) s = SECTIONS.find((x) => x.id === s.parent); return s && s.id; };

async function reveal(id) {
  const w = ctrlOf(id); if (!w) return;
  const chain = []; for (let d = w.closest('details'); d; d = d.parentElement.closest('details')) chain.unshift(d);
  for (const d of chain) if (!d.open) { d.open = true; await frames(); }
  w.scrollIntoView({ block: 'center' }); w.classList.add('ux-flash'); setTimeout(() => w.classList.remove('ux-flash'), 1600);
}

let all = false, part = 'arrangement', docked = null, view = 'flower', openFull = false;
function dress() {
  const mode = $('labControls').value;
  body.dataset.uxControls = mode; body.dataset.uxRead = $('labRead').value; body.dataset.uxPhone = $('labPhone').value; body.dataset.uxView = view;
  /* which controls and sections show */
  for (const c of CONTROLS) ctrlOf(c.id)?.classList.toggle('ux-off', mode === 'simple' && !all && !SIMPLE.includes(c.id) && !edited(c));
  for (const s of [...SECTIONS].reverse()) {
    const d = doc.getElementById(`sec-${s.id}`); if (!d) continue;
    const has = [...d.querySelectorAll('.bl-ctrl')].some((w) => live(w) && !w.classList.contains('ux-off'));
    d.classList.toggle('ux-off', (mode === 'simple' && !all && !has) || (mode === 'parts' && !s.parent && s.id !== part));
    const k = CONTROLS.filter((c) => (c.section === s.id || d.contains(ctrlOf(c.id))) && live(ctrlOf(c.id)) && edited(c)).length;
    let m = d.querySelector(':scope > summary > .ux-count'); if (!m) { m = doc.createElement('span'); m.className = 'ux-count'; d.querySelector(':scope > summary').append(m); }
    m.textContent = k ? `${k} edited` : '';
  }
  const seg = panel.querySelectorAll('.ux-simple button'); seg[0].setAttribute('aria-pressed', !all); seg[1].setAttribute('aria-pressed', all);
  const shown = SIMPLE.filter((id) => live(ctrlOf(id))).length, every = CONTROLS.filter((c) => live(ctrlOf(c.id))).length;
  seg[0].textContent = `Simple (${shown})`; seg[1].textContent = `All (${every})`;
  for (const b of panel.querySelectorAll('.ux-parts button')) { b.setAttribute('aria-pressed', b.dataset.part === part); b.hidden = doc.getElementById(`sec-${b.dataset.part}`).hidden; }
  readouts(); dock(); sheet(); fit();
}
function readouts() {
  const paras = read.textContent.split('\n').map((x) => x.trim()).filter(Boolean);
  const size = paras.find((p) => /^tris/.test(p)) || '', told = paras.filter((p) => CHANGED.test(p) && !/^tris|^on screen/.test(p));
  const tris = size.match(/([\d,]+)/)?.[1] ?? '…', mm = size.match(/max dim[^\d]*([\d.]+)/)?.[1] ?? '…';
  panel.querySelector('.ux-chip button').textContent = `${tris} triangles · ${Math.round(mm)} mm · ${told.length ? `${told.length} note${told.length > 1 ? 's' : ''}` : 'no notes'} ${openFull ? '▴' : '▾'}`;
  for (const f of panel.querySelectorAll('.ux-full')) { f.hidden = !openFull; if (openFull) f.textContent = read.textContent; }
  const box = panel.querySelector('.ux-notes-list'), sayAll = paras.filter((p) => TRIM.some(([re]) => re.test(p)) || told.includes(p));
  const sig = JSON.stringify([tris, mm, sayAll]); if (box.dataset.sig !== sig) { box.dataset.sig = sig;
    box.replaceChildren(...[`${tris} triangles, ${Math.round(mm)} mm at its largest.`, ...sayAll.map(short)].map((t, i) => { const p = doc.createElement('p'); p.textContent = t; if (i && CHANGED.test(sayAll[i - 1])) p.className = 'ux-warn'; return p; })); }
  panel.querySelector('.ux-notes button').textContent = openFull ? 'Hide the full read-out' : 'Full read-out';
  for (const v of root.querySelectorAll('.bl-val')) { const t = v.textContent, s = t.split(/ — | · /)[0]; const cut = t.length > 26 && s.length < t.length && !v.querySelector('*'); v.classList.toggle('ux-cut', cut); if (cut) { v.dataset.uxShort = s; v.title = t; } }
}
/* phone C: the control last touched, alone under the flower */
function dockList() { const w = docked && ctrlOf(docked), sec = w && w.closest('details'); return sec ? CONTROLS.map((c) => c.id).filter((id) => { const x = ctrlOf(id); return live(x) && !x.classList.contains('ux-off') && x.closest('details') === sec && /^(INPUT|SELECT)$/.test(doc.getElementById(id).tagName); }) : []; }
function dock() {
  if (body.dataset.uxPhone !== 'dock') return;
  if (!docked || !live(ctrlOf(docked))) docked = 'petalCount';
  const box = panel.parentNode.querySelector('.ux-dock-one'), src = doc.getElementById(docked), name = CONTROLS.find((c) => c.id === docked).label;
  if (box.dataset.id !== docked) {
    box.dataset.id = docked; box.innerHTML = '<b><span></span><span></span></b>';
    const twin = src.cloneNode(true); twin.removeAttribute('id'); twin.value = src.value; twin.setAttribute('aria-label', name); box.append(twin);
    const send = (type) => { src.value = twin.value; src.dispatchEvent(new win.Event(type, { bubbles: true })); };
    twin.addEventListener('input', () => send('input')); twin.addEventListener('change', () => send('change'));
  } else if (doc.activeElement !== box.lastChild) box.lastChild.value = src.value;
  const [a, b] = box.querySelectorAll('b span'); a.textContent = name; b.textContent = (ctrlOf(docked).querySelector('.bl-val')?.textContent || '').split(/ — | · /)[0];
}
/* on a phone the shipped camera frames the flower's height and cuts its width off: the trials frame the width */
let fitted = '';
function fit() {
  const phone = body.dataset.uxPhone !== 'now' && win.innerWidth <= 700, mm = Number(read.textContent.match(/max dim[^\d]*([\d.]+)/)?.[1]);
  const key = phone && mm ? `${Math.round(mm / 8)}|${win.innerWidth}` : '';
  if (key && key !== fitted) win.__bloomFrame(mm / 2 / (0.946 * Math.min(1, win.innerWidth / win.innerHeight)) * 0.92, 0.15);
  fitted = key;
}
const STOPS = [16, 46, 86]; let stop = 1;
function sheet() { const h = STOPS[stop]; body.style.setProperty('--ux-sheet', `${h}%`); body.style.setProperty('--ux-sheet-px', `${Math.min(h, 60) / 100 * win.innerHeight}px`); }

function build() {
  const st = doc.createElement('style'); st.textContent = CSS; doc.head.append(st);
  const eyebrow = panel.querySelector('.bl-eyebrow');
  const grip = add('ux-grip', '<button type="button" aria-label="Resize the panel"></button>', eyebrow);
  let y0 = null, moved = false;
  grip.firstChild.onpointerdown = (e) => { y0 = e.clientY; moved = false; e.target.setPointerCapture(e.pointerId); };
  grip.firstChild.onpointermove = (e) => { if (y0 === null) return; const d = y0 - e.clientY; if (Math.abs(d) > 46) { stop = Math.max(0, Math.min(2, stop + Math.sign(d))); y0 = e.clientY; moved = true; sheet(); } };
  grip.firstChild.onpointerup = () => { if (y0 !== null && !moved) { stop = (stop + 1) % 3; sheet(); } y0 = null; };
  const at = doc.getElementById('scopeBar');
  const simple = add('ux-simple', '<div class="ux-seg"><button type="button"></button><button type="button"></button></div>', at);
  const [s0, s1] = simple.querySelectorAll('button'); s0.onclick = () => { all = false; dress(); }; s1.onclick = () => { all = true; dress(); };
  const search = add('ux-search', '<input type="search" placeholder="Find a control" aria-label="Find a control"><ul class="ux-hits"></ul>', at);
  const box = search.querySelector('input'), hits = search.querySelector('ul');
  box.oninput = () => {
    const q = box.value.trim().toLowerCase();
    const found = !q ? [] : CONTROLS.map((c) => { const s = SECTIONS.find((x) => x.id === c.section), where = s ? sectionLabel(s, DEFAULTS) : ''; return { c, where, hay: `${c.label} ${where} ${c.id} ${(c.options || []).map((o) => o.label || '').join(' ')}`.toLowerCase() }; }).filter((x) => q.split(/\s+/).every((w) => x.hay.includes(w))).sort((a, b) => live(ctrlOf(b.c.id)) - live(ctrlOf(a.c.id)) || b.c.label.toLowerCase().startsWith(q) - a.c.label.toLowerCase().startsWith(q)).slice(0, 12);
    hits.replaceChildren(...found.map(({ c, where }) => { const li = doc.createElement('li'), b = doc.createElement('button'), on = live(ctrlOf(c.id)); b.type = 'button'; b.append(c.label); const s = doc.createElement('small'); s.textContent = on ? where : `${where}, off in this design`; b.append(s); b.disabled = !on; b.onclick = () => { hits.replaceChildren(); box.value = ''; reveal(c.id); }; li.append(b); return li; }));
    if (q && !found.length) { const li = doc.createElement('li'); li.textContent = 'No control has that name.'; hits.append(li); }
  };
  const tops = SECTIONS.filter((s) => !s.parent);
  const parts = add('ux-parts', `<div>${tops.map((s) => `<button type="button" data-part="${s.id}"></button>`).join('')}</div>`, at);
  for (const b of parts.querySelectorAll('button')) { b.textContent = sectionLabel(SECTIONS.find((s) => s.id === b.dataset.part), DEFAULTS); b.onclick = async () => { part = b.dataset.part; dress(); const d = doc.getElementById(`sec-${part}`); if (!d.open) d.open = true; }; }
  const chip = add('ux-chip', '<button type="button"></button><p class="ux-full" hidden></p>', read), notes = add('ux-notes', '<div class="ux-notes-list"></div><button type="button"></button><p class="ux-full" hidden></p>', read);
  for (const b of [chip.querySelector('button'), notes.querySelector('button')]) b.onclick = () => { openFull = !openFull; readouts(); };
  const flip = add('ux-flip', '<button type="button">Controls</button>', panel);
  flip.firstChild.onclick = () => { view = view === 'flower' ? 'panel' : 'flower'; flip.firstChild.textContent = view === 'flower' ? 'Controls' : 'Show the flower'; dress(); };
  const d = add('ux-dock', '<div class="ux-dock-one"></div><div class="ux-dock-row"><button type="button">Previous</button><button type="button">All controls</button><button type="button">Next</button></div>', panel);
  const [prev, allB, next] = d.querySelectorAll('.ux-dock-row button');
  const step = (k) => () => { const l = dockList(); docked = l[(l.indexOf(docked) + k + l.length) % l.length] || docked; view = 'flower'; dress(); };
  prev.onclick = step(-1); next.onclick = step(1);
  allB.onclick = () => { view = view === 'flower' ? 'panel' : 'flower'; allB.textContent = view === 'flower' ? 'All controls' : 'Show the flower'; dress(); };
  root.addEventListener('click', (e) => { if (body.dataset.uxPhone !== 'dock' || win.innerWidth > 700) return; const w = e.target.closest('.bl-ctrl'), i = w && w.querySelector('input,select'); if (!i || !i.id || !e.target.closest('label')) return; e.preventDefault(); docked = i.id; view = 'flower'; allB.textContent = 'All controls'; dress(); });
  new win.MutationObserver(() => dress.soon()).observe(read, { childList: true, characterData: true, subtree: true });
  new win.MutationObserver(() => dress.soon()).observe(root, { attributes: true, attributeFilter: ['hidden'], subtree: true });
  root.addEventListener('input', () => dress.soon());
  win.addEventListener('resize', () => dress.soon());
}
let queued = 0; dress.soon = () => { if (!queued) queued = setTimeout(() => { queued = 0; dress(); }, 60); };

async function start() {
  doc = frame.contentDocument; win = frame.contentWindow; body = doc.body;
  while (!(win.__bloomDesign && /tris/.test(doc.getElementById('readout')?.textContent || ''))) await new Promise((r) => setTimeout(r, 100));
  panel = doc.querySelector('.bl-panel'); root = doc.getElementById('panelControls'); read = doc.getElementById('readout');
  build(); dress(); window.__uxLab = { dress, reveal };
}
for (const id of ['labControls', 'labRead', 'labPhone']) $(id).onchange = () => { if (id === 'labPhone') view = 'flower'; dress(); };
$('labLotus').onclick = async () => { const t = await (await fetch('docs/photo-to-bloom/eva-set/lotus/lotus-v12.subset.bloom-design.json')).text(); win.__bloomDesign.loadAsNew(t, 'lotus v12'); };
$('labNarrow').onclick = (e) => { const on = document.querySelector('.stage').dataset.phone !== 'on'; document.querySelector('.stage').dataset.phone = on ? 'on' : 'off'; e.target.setAttribute('aria-pressed', on); };
if (frame.contentDocument?.readyState === 'complete' && frame.contentWindow.location.href !== 'about:blank') start(); else frame.addEventListener('load', start, { once: true });
