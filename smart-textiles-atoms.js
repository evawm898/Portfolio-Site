// smart-textiles-atoms.js — entry point for /smart-textiles-atoms.html (Smart Textiles, part 00: Why Things Conduct).
// Mounts the animated figures on No. 09's player, builds the periodic table (a DOM control, shaded by element class
// only), and wires the sliders and read-outs. window.__sa exposes what tools/smart-textiles/verify-atoms.mjs reads.
import { mount } from './smart-textiles-core.js';
import { enlarge } from './smart-textiles-zoom.js';
import { ATOM_SCENES } from './smart-textiles-atoms-scenes.js';
import { ELEMENTS, bySym, TEXTILE, KIND_LABEL, GROUP_NOTES, PREDICTED_FROM } from './smart-textiles-atoms-data.js';
import { bandCalc, wavelengthNm, bandOf, RT, rhoAt, capPF, EPS_R, MATERIALS, MECH } from './smart-textiles-atoms-physics.js';

const root = document.getElementById('atoms');
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const player = name => players.find(p => p.name === name);
const sci = v => { if (!isFinite(v) || v <= 0) return '0'; const e = Math.floor(Math.log10(v)), m = v / 10 ** e; return `${m.toFixed(1)} × 10${sup(e)}`; };
const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
const sup = n => [...String(n)].map(c => SUP[c]).join('');
const fmtPpm = e => { const v = 10 ** e; return v >= 1 ? `${+v.toPrecision(2)} ppm` : `${+(v * 1000).toPrecision(2)} ppb`; };
const dl = rows => rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');

// ---------- read-outs: each is derived from its scene's state, never from the slider ----------
const READOUT = {
  band(st) {
    const r = bandCalc(+st.gap, +st.T, st.dope, 10 ** +st.ppmExp), rows = [];
    if (r.metal) rows.push(['Bands', 'overlap: a metal'], ['Free electrons', `about ${sci(r.n)} per cm³, whatever the temperature`]);
    else {
      rows.push(['Free electrons', `${sci(r.n)} per cm³`], ['Holes', `${sci(r.p)} per cm³`]);
      if (st.dope !== 'none') rows.push(['Dopant', `${sci(r.N)} atoms per cm³ (${fmtPpm(+st.ppmExp)})`]);
      rows.push(['Against pure silicon', `${r.rel >= 0.1 && r.rel < 1000 ? +r.rel.toPrecision(2) : sci(r.rel)} × the carriers`]);
    }
    rows.push(['Verdict', r.verdict]);
    if (st.fall && +st.gap > 0) { const nm = wavelengthNm(+st.gap); rows.push(['Light given off', `${Math.round(nm)} nm, ${bandOf(nm)}`]); }
    return rows;
  },
  rt(st) {
    const T = +st.T, rows = [];
    for (const [k, label] of [['metal', 'Metal (copper)'], ['thermistor', 'Semiconductor'], ['super', 'Superconductor'], ['nichrome', 'Nichrome']]) {
      if (!st[k]) continue;
      if (k === 'thermistor' && T < 150) { rows.push([label, 'off the chart below 150 K']); continue; }
      const v = RT[k](T); rows.push([label, v === 0 ? '0: no resistance at all' : `${v < 0.01 ? v.toExponential(1) : v < 100 ? v.toFixed(2) : sci(v)} × its room value`]);
    }
    return rows;
  },
  heat(st) {
    const rho = rhoAt(!!st.alloy, +st.T);
    return [[st.alloy ? 'Nichrome' : 'Copper', `${sci(rho)} Ω·m at ${Math.round(+st.T)} K`], ['Against room temperature', `${(rho / rhoAt(!!st.alloy, 293)).toFixed(3)} ×`]];
  },
  dielectric(st) {
    const e = EPS_R[st.fill] ?? 1;
    return [['εᵣ', String(e)], ['Capacitance', `${capPF(e).toFixed(2)} pF`]];
  },
};
const OUT = {
  'band.gap': v => +v <= 0 ? 'overlap' : `${(+v).toFixed(2)} eV`, 'band.T': v => `${v} K`, 'band.ppmExp': v => fmtPpm(+v),
  'rt.T': v => `${v} K`, 'heat.T': v => `${v} K`,
};
function update(name) {
  const p = player(name), box = $(`[data-sa-readout="${name}"]`);
  if (p && box && READOUT[name]) box.innerHTML = dl(READOUT[name](p.state));
}

const players = mount(ATOM_SCENES, root, { textFloor: true, onState: p => { update(p.name); if (!p.running) p.draw(0.55); } });
// Enlarge (smart-textiles-zoom.js, No. 09's button): where the floor had to lift a label to 10 px, the figure is
// crowded at that width, so the button opens it drawn at its own proportions at a size its labels read.
enlarge(players, { raw: true });

for (const input of $$('input[data-sa-for]', root)) {
  const name = input.dataset.saFor, key = input.dataset.saKey, id = `${name}.${key}`, out = $(`[data-sa-out="${id}"]`);
  const apply = () => {
    const p = player(name); if (!p) return;
    p.state[key] = +input.value;
    if (out && OUT[id]) out.textContent = OUT[id](input.value);
    if (!p.running) p.draw(0.55);
    update(name);
  };
  input.addEventListener('input', apply); apply();
}
for (const b of $$('[data-sa-preset]', root)) b.addEventListener('click', () => {
  const input = $('input[data-sa-for="band"][data-sa-key="gap"]'); input.value = b.dataset.saPreset; input.dispatchEvent(new Event('input'));
});
for (const p of players) update(p.name);

// ---------- the table ----------
const table = $('#table'), grid = $('.sa-grid', table), note = $('.sa-groupnote', table);
const atomP = player('atom');
let selected = 'Cu', filter = 'all', region = 's', narrow = false, colPick = null;

// logical position: row 1 = the group headers, rows 2-8 = periods 1-7, row 9 = a gap, rows 10-11 = the f-block
const logical = e => e.fRow ? { row: e.fRow === 'lanthanide' ? 10 : 11, col: e.fCol + 3 } : { row: e.period + 1, col: e.group };
const clsOf = e => e.Z >= PREDICTED_FROM ? 'predicted' : e.cls;
for (let g = 1; g <= 18; g++) {
  const h = document.createElement('button');
  h.type = 'button'; h.className = 'sa-ghead'; h.dataset.group = g; h.textContent = g; h.setAttribute('aria-pressed', 'false');
  h.setAttribute('aria-label', `Group ${g}`); h.style.gridColumn = g; h.style.gridRow = 1;
  h.addEventListener('click', () => pickGroup(g));
  grid.append(h);
}
const gap = document.createElement('div'); gap.className = 'sa-gap'; gap.style.gridRow = 9; grid.append(gap);
for (const [row, txt] of [[10, 'La–Lu'], [11, 'Ac–Lr']]) {
  const l = document.createElement('div'); l.className = 'sa-flabel'; l.textContent = txt; l.style.gridRow = row; l.style.gridColumn = '1 / 3'; grid.append(l);
}
const cells = ELEMENTS.map(e => {
  const c = document.createElement('button'), pos = logical(e), cls = clsOf(e);
  c.type = 'button'; c.className = `sa-cell sa-cell--${cls}${e.disputed ? ' sa-cell--disputed' : ''}${e.textile ? ' is-textile' : ''}`;
  c.dataset.sym = e.sym; c.dataset.cls = cls; c.dataset.row = pos.row; c.dataset.col = pos.col;
  c.setAttribute('role', 'gridcell'); c.tabIndex = -1;
  c.setAttribute('aria-label', `${e.name}, ${e.Z}, ${cls === 'predicted' ? 'class predicted' : cls}${e.textile ? ', met in textiles' : ''}`);
  c.innerHTML = `<span class="s">${e.sym}</span><span class="z">${e.Z}</span>`;
  c.addEventListener('click', () => select(e.sym, true));
  c.addEventListener('keydown', onKey);
  grid.append(c);
  return c;
});
const stair = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
stair.setAttribute('class', 'sa-stair'); stair.setAttribute('aria-hidden', 'true'); grid.append(stair);

const REGIONS = { s: [1, 2], d1: [3, 7], d2: [8, 12], p: [13, 18] };
function layout() {
  narrow = table.clientWidth < 600;
  table.classList.toggle('is-narrow', narrow);
  const [g0, g1] = REGIONS[region] || [1, 18];
  if (!narrow) grid.style.gridTemplateColumns = 'repeat(18, minmax(0, 1fr))';
  else grid.style.gridTemplateColumns = region === 'f' ? 'repeat(5, minmax(0, 1fr))' : `repeat(${g1 - g0 + 1}, minmax(0, 1fr))`;
  for (const h of $$('.sa-ghead', grid)) {
    const g = +h.dataset.group, show = !narrow || (region !== 'f' && g >= g0 && g <= g1);
    h.hidden = !show; h.style.gridColumn = narrow ? g - g0 + 1 : g;
  }
  gap.hidden = narrow; for (const l of $$('.sa-flabel', grid)) l.hidden = narrow;
  cells.forEach((c, i) => {
    const e = ELEMENTS[i], pos = logical(e);
    let show = true, col = pos.col, row = pos.row;
    if (narrow) {
      if (region === 'f') { show = !!e.fRow; if (show) { col = e.fCol % 5 + 1; row = (e.fRow === 'lanthanide' ? 1 : 5) + Math.floor(e.fCol / 5); } }
      else { show = !e.fRow && e.group >= g0 && e.group <= g1; col = e.group - g0 + 1; }
    }
    c.hidden = !show; c.style.gridColumn = col; c.style.gridRow = row;
  });
  for (const b of $$('[data-sa-region]', table)) b.setAttribute('aria-pressed', String(b.dataset.saRegion === region));
  drawStair();
}
// the staircase: every shared edge between a metal and a metalloid or nonmetal, in the main table
function drawStair() {
  const box = grid.getBoundingClientRect(); let d = '';
  const at = (r, c) => cells.find(x => !x.hidden && +x.style.gridRow === r && +x.style.gridColumn === c && !ELEMENTS[cells.indexOf(x)].fRow);
  for (const c of cells) {
    const ce = ELEMENTS[cells.indexOf(c)];
    if (c.hidden || ce.fRow || ce.period < 2 || c.dataset.cls !== 'metal') continue;   // hydrogen is not part of the staircase
    const r = +c.style.gridRow, k = +c.style.gridColumn, a = c.getBoundingClientRect();
    const right = at(r, k + 1), up = at(r - 1, k), down = at(r + 1, k);
    const non = x => x && (x.dataset.cls === 'metalloid' || x.dataset.cls === 'nonmetal');
    if (non(right)) d += `M${(a.right - box.left + 1.5).toFixed(1)},${(a.top - box.top - 1.5).toFixed(1)}V${(a.bottom - box.top + 1.5).toFixed(1)}`;
    if (non(up)) d += `M${(a.left - box.left - 1.5).toFixed(1)},${(a.top - box.top - 1.5).toFixed(1)}H${(a.right - box.left + 1.5).toFixed(1)}`;
    if (non(down)) d += `M${(a.left - box.left - 1.5).toFixed(1)},${(a.bottom - box.top + 1.5).toFixed(1)}H${(a.right - box.left + 1.5).toFixed(1)}`;
  }
  stair.innerHTML = d ? `<path d="${d}"/>` : '';
}
function applyFilter() {
  cells.forEach((c, i) => {
    const e = ELEMENTS[i], on = filter === 'all' || (filter === 'textile' ? !!e.textile : clsOf(e) === filter);
    c.classList.toggle('is-faded', !on);
  });
  for (const b of $$('[data-sa-filter]', table)) b.setAttribute('aria-pressed', String(b.dataset.saFilter === filter));
}
function pickGroup(g) {
  colPick = colPick === g ? null : g;
  cells.forEach((c, i) => c.classList.toggle('is-col', ELEMENTS[i].group === colPick));
  for (const h of $$('.sa-ghead', grid)) h.setAttribute('aria-pressed', String(+h.dataset.group === colPick));
  note.textContent = colPick ? `Group ${g}. ${GROUP_NOTES[g] || 'Transition metals: one or two outer electrons over a busy shell underneath.'}` : '';
}

// ---------- the atom panel's words and its material buttons ----------
const facts = $('.sa-facts'), formsBox = $('.sa-forms'), formNote = $('#atom-panel .sa-formnote');
function placeText(e) { return e.fRow ? `period ${e.period}, ${e.fRow === 'lanthanide' ? 'the lanthanides' : 'the actinides'}` : `group ${e.group}, period ${e.period}`; }
function select(sym, focus) {
  const e = bySym[sym]; if (!e) return;
  selected = sym;
  cells.forEach(c => { const on = c.dataset.sym === sym; c.setAttribute('aria-selected', String(on)); c.tabIndex = on ? 0 : -1; });
  if (focus) cells.find(c => c.dataset.sym === sym)?.focus({ preventScroll: true });
  const cls = clsOf(e);
  const outer = e.group >= 3 && e.group <= 12 || e.fRow
    ? `${e.valence} in the outermost shell${e.valence === 0 ? ' (its electrons sit in the shell below)' : ''}, over a busy shell underneath`
    : `${e.valence}`;
  facts.innerHTML = `<div class="sa-name">${e.name} &middot; ${e.sym}</div><dl>` + dl([
    ['Atomic number', String(e.Z)], ['Place', placeText(e)],
    ['Element class', cls === 'predicted' ? 'predicted, not measured' : cls + (e.disputed ? ` (disputed: ${e.disputed})` : '')],
    ['Shells', e.shells.join(', ')], ['Outer electrons', outer],
    ...(e.textile ? [['In textiles', e.textile.tie]] : []),
  ]) + '</dl>';
  formsBox.innerHTML = '';
  const forms = e.textile?.forms || [];
  forms.forEach((f, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'st-btn'; b.dataset.form = i; b.textContent = f.name; b.setAttribute('aria-pressed', String(i === 0));
    b.addEventListener('click', () => pickForm(i));
    formsBox.append(b);
  });
  atomP.state.sym = sym; atomP.state.form = 0; atomP.draw(atomP.running ? 0 : 0.55);
  showForm();
}
function pickForm(i) {
  atomP.state.form = i; atomP.draw(atomP.running ? 0 : 0.55);
  for (const b of $$('button', formsBox)) b.setAttribute('aria-pressed', String(+b.dataset.form === i));
  showForm();
}
function showForm() {
  const e = bySym[selected], f = e.textile?.forms?.[atomP.state.form];
  formNote.innerHTML = f ? `<b>${f.name}: ${KIND_LABEL[f.kind]}.</b> ${f.does} <span class="muted">Met as: ${f.meet}.</span>` : `Not one of the elements this page follows into a textile. Its class is a property of the element; what it does in a material depends on what it is bonded to.`;
}
function onKey(ev) {
  const dir = { ArrowRight: [0, 1], ArrowLeft: [0, -1], ArrowDown: [1, 0], ArrowUp: [-1, 0] }[ev.key];
  if (!dir) return;
  ev.preventDefault();
  const me = ev.currentTarget, r = +me.style.gridRow, c = +me.style.gridColumn;
  const cand = cells.filter(x => !x.hidden && x !== me && (dir[0] ? Math.sign(+x.style.gridRow - r) === dir[0] : +x.style.gridRow === r && Math.sign(+x.style.gridColumn - c) === dir[1]));
  const best = cand.sort((a, b) => (Math.abs(+a.style.gridRow - r) * 10 + Math.abs(+a.style.gridColumn - c)) - (Math.abs(+b.style.gridRow - r) * 10 + Math.abs(+b.style.gridColumn - c)))[0];
  if (best) select(best.dataset.sym, true);
}
for (const b of $$('[data-sa-filter]', table)) b.addEventListener('click', () => { filter = b.dataset.saFilter; applyFilter(); });
for (const b of $$('[data-sa-region]', table)) b.addEventListener('click', () => { region = b.dataset.saRegion; layout(); });
if (typeof ResizeObserver === 'function') new ResizeObserver(() => layout()).observe(table); else layout();
layout(); applyFilter(); select('Cu', false);

// ---------- the material map's picker ----------
const mapP = player('map'), mapPick = $('.sa-mappick'), mapNote = $('[data-sa-mapnote]');
MATERIALS.forEach((m, i) => {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'st-btn'; b.dataset.pick = i; b.textContent = m.name; b.setAttribute('aria-pressed', 'false');
  b.addEventListener('click', () => {
    const on = +mapP.state.pick !== i; mapP.state.pick = on ? i : -1; mapP.draw(mapP.running ? 0 : 0.55);
    for (const x of $$('button', mapPick)) x.setAttribute('aria-pressed', String(on && +x.dataset.pick === i));
    const r = m.rho.length > 1 ? `${sci(m.rho[0])} to ${sci(m.rho[1])}` : sci(m.rho[0]);
    mapNote.innerHTML = on ? `<b>${m.name}: ${r} Ω·m.</b> ${MECH[m.mech]}` : 'Pick a material for its mechanism.';
  });
  mapPick.append(b);
});

window.__sa = { players, select, pickForm, cells: () => cells, layout, get selected() { return selected; }, ELEMENTS, TEXTILE, READOUT };
