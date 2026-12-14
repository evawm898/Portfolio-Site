// smart-textiles-atoms-scenes.js — the animated figures of /smart-textiles-atoms.html (Smart Textiles, part 00), on
// No. 09's player (smart-textiles-core.js). Each scene is { vb, dur, state, draw(t, state) } and returns SVG markup.
//
// COLOUR. Petrol means FREE ELECTRONS (or, as an open ring, a hole) and appears only in drawings of materials, never
// on an element. Electrons held in an atom or a bond are drawn dim. Plum is hot or high, indigo cool or low, mint a
// signal (No. 09's key). Real materials keep their --st-* colours. The one exception to "no colour but tokens" is the
// light an electron gives off in the band lab, drawn in its real colour inside an element marked data-light (R5).
// Words live in the HTML wherever they can, so the drawings carry few labels and none of them small.
import { C, TAU, clamp, lerp, ease, seg, fr, f1, rng, el, path, line, rect, circ, grp, txt, tag, poly, arrow } from './smart-textiles-core.js';
import { bySym, ELEMENTS } from './smart-textiles-atoms-data.js';
import { bandCalc, wavelengthNm, lightRGB, bandOf, RT, TC_YBCO, MATERIALS, EPS_R } from './smart-textiles-atoms-physics.js';

const FREE = C.petrol, BOUND = C.dim, ION = C.line;
const S = 9;                                    // label size, in drawing units
// a label that keeps its case (units: eV, εᵣ, Ω·m, Tc); tag() upper-cases
const lab = (x, y, s, o = {}) => txt(x, y, s, { size: S, ...o });
const dot = (x, y, r = 2.2, o = {}) => circ(x, y, r, { fill: FREE, ...o });
const hole = (x, y, r = 2.4) => circ(x, y, r, { fill: 'none', stroke: FREE, 'stroke-width': 1.2 });
const held = (x, y, r = 1.5) => circ(x, y, r, { fill: BOUND });
const plusMark = (x, y, s = 2.4, col = C.ink2) => path(`M${f1(x - s)},${f1(y)}H${f1(x + s)}M${f1(x)},${f1(y - s)}V${f1(y + s)}`, { stroke: col, 'stroke-width': 1 });
const minusMark = (x, y, s = 2.4, col = C.ink2) => path(`M${f1(x - s)},${f1(y)}H${f1(x + s)}`, { stroke: col, 'stroke-width': 1 });
const ion = (x, y, r = 5.5, sign = 1, o = {}) => circ(x, y, r, { fill: C.raised, stroke: o.stroke || C.line, 'stroke-width': 1, 'stroke-dasharray': o.dash || null }) + (sign > 0 ? plusMark(x, y) : minusMark(x, y));
const frame = (x, y, w, h) => rect(x, y, w, h, { fill: C.bg, stroke: C.hair, 'stroke-width': 0.8, rx: 3 });
// wrap v into [a, a + w)
const wrap = (v, a, w) => a + fr((v - a) / w) * w;

// ---------------------------------------------------------------------------------------------
// A MATERIAL in a box, by kind (see smart-textiles-atoms-data.js). Free electrons are petrol dots; holes are petrol
// rings; bound electrons are dim. `drift` (0..1) adds a net drift to the free carriers (a voltage), and `heat` (0..2)
// scales how hard the lattice shakes.
// ---------------------------------------------------------------------------------------------
export function material(kind, x, y, w, h, t, o = {}) {
  const R = rng(o.seed || 7), drift = o.drift || 0, heat = o.heat ?? 1;
  let s = frame(x, y, w, h);
  const cols = 5, rows = 3, gx = w / cols, gy = h / rows;
  const site = (i, j) => ({ x: x + gx * (i + 0.5), y: y + gy * (j + 0.5) });
  const shake = (i, j, a) => ({ dx: Math.sin(TAU * (3 * t) + i * 1.7 + j * 2.3) * a * heat, dy: Math.cos(TAU * (2 * t) + i * 2.9 + j) * a * heat });
  const freeDots = (n, bounds, laps = 1) => {
    let d = '';
    for (let k = 0; k < n; k++) {
      const x0 = bounds.x + R() * bounds.w, y0 = bounds.y + R() * bounds.h, ph = R() * TAU;
      const fx = Math.sin(TAU * 4 * t + ph) * 6 + Math.sin(TAU * 7 * t + ph * 2) * 3;
      const fy = Math.cos(TAU * 5 * t + ph) * 5;
      const px = wrap(x0 + fx + drift * bounds.w * laps * t * 2, bounds.x, bounds.w), py = clamp(y0 + fy, bounds.y + 2, bounds.y + bounds.h - 2);
      d += dot(px, py, 2);
    }
    return d;
  };
  const inner = { x: x + 3, y: y + 3, w: w - 6, h: h - 6 };
  if (kind === 'metal' || kind === 'alloy') {
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const p = site(i, j), k = shake(i, j, 1.2), big = kind === 'alloy' && (i * 7 + j * 3) % 4 === 1;
      s += ion(p.x + k.dx + (big ? 2 : 0), p.y + k.dy, big ? 7.5 : 5.5, 1, { dash: big ? '2 1.5' : null });
    }
    s += freeDots(14, inner);
  } else if (kind === 'liquid') {
    for (let k = 0; k < 13; k++) {
      const x0 = x + 8 + R() * (w - 16), y0 = y + 8 + R() * (h - 16), ph = R() * TAU;
      s += ion(x0 + Math.sin(TAU * t + ph) * 5, y0 + Math.cos(TAU * 2 * t + ph) * 4, 5.5);
    }
    s += freeDots(14, inner);
  } else if (kind === 'semimetal') {
    for (let j = 0; j < 3; j++) {
      const yy = y + h * (j + 0.5) / 3, pts = [];
      for (let i = 0; i <= 12; i++) pts.push({ x: x + 6 + (w - 12) * i / 12, y: yy + (i % 2 ? -3 : 3) });
      s += path(poly(pts), { stroke: C.line, 'stroke-width': 1.4 });
      for (let k = 0; k < 2; k++) s += dot(wrap(x + 6 + (k * 0.5 + t * (j % 2 ? 1 : -1) + j * 0.3) * (w - 12), x + 6, w - 12), yy, 2);
    }
  } else if (kind === 'semiconductor' || kind === 'insulator') {
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const p = site(i, j), k = shake(i, j, 0.6);
      if (i < cols - 1) { const q = site(i + 1, j); s += line(p.x, p.y, q.x, q.y, { stroke: C.hair, 'stroke-width': 1 }) + held((p.x + q.x) / 2 - 2 + k.dx, p.y - 1.5) + held((p.x + q.x) / 2 + 2 + k.dx, p.y + 1.5); }
      if (j < rows - 1) { const q = site(i, j + 1); s += line(p.x, p.y, q.x, q.y, { stroke: C.hair, 'stroke-width': 1 }) + held(p.x - 1.5, (p.y + q.y) / 2 + k.dy) + held(p.x + 1.5, (p.y + q.y) / 2 + k.dy); }
    }
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const p = site(i, j), k = shake(i, j, 0.6); s += circ(p.x + k.dx, p.y + k.dy, 4, { fill: C.raised, stroke: C.line, 'stroke-width': 1 }); }
    if (kind === 'semiconductor') {
      const u = fr(t), a = site(1, 1), b = site(3, 0);
      s += dot(lerp(a.x, b.x + 30, u), lerp(a.y - 10, b.y + 6, Math.sin(u * Math.PI)), 2.2);
      s += hole(lerp(site(3, 2).x, site(0, 2).x, u), site(3, 2).y - 6);
    }
  } else if (kind === 'polymer') {
    for (let j = 0; j < 2; j++) {
      const yy = y + h * (j + 1) / 3, pts = [];
      for (let i = 0; i <= 10; i++) pts.push({ x: x + 8 + (w - 16) * i / 10, y: yy + (i % 2 ? -5 : 5) });
      s += path(poly(pts), { stroke: C.pedot, 'stroke-width': 1.6 });
      for (let i = 0; i < 10; i += 2) { const a = pts[i], b = pts[i + 1]; s += path(poly([{ x: a.x + 1, y: a.y - 3 }, { x: b.x - 1, y: b.y - 3 }]), { stroke: C.pedot, 'stroke-width': 1 }); }
      s += hole(wrap(x + 8 + (t * (j ? -1 : 1) + j * 0.4) * (w - 16), x + 8, w - 16), yy - 9);
    }
  } else if (kind === 'ionic') {
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const p = site(i, j), k = shake(i, j, 0.5);
      s += ion(p.x + k.dx, p.y + k.dy, (i + j) % 2 ? 6.5 : 4.5, (i + j) % 2 ? -1 : 1);
    }
  }
  return s;
}

// ---------------------------------------------------------------------------------------------
// The atom: a nucleus and its shells, Bohr style (the drawing breaks: electrons are clouds, not orbits). The outer
// shell's electrons are ink; the rest dim. Electrons in an atom are not free, so none is petrol.
// ---------------------------------------------------------------------------------------------
export function atom(shells, cx, cy, t, o = {}) {
  const r0 = o.r0 || 15, dr = o.dr || 11.5;
  let s = '';
  shells.forEach((n, i) => {
    const r = r0 + dr * (i + 1), outer = i === shells.length - 1;
    s += circ(cx, cy, r, { fill: 'none', stroke: C.hair, 'stroke-width': 0.9 });
    for (let k = 0; k < n; k++) {
      const a = TAU * (k / n + t * (outer ? 1 : 2) / (i + 1)) - Math.PI / 2;
      s += circ(cx + r * Math.cos(a), cy + r * Math.sin(a), outer ? 2.4 : 1.4, { fill: outer ? C.ink : BOUND });
    }
  });
  s += circ(cx, cy, r0, { fill: C.raised, stroke: C.line, 'stroke-width': 1 });
  if (o.sym) s += txt(cx, cy + 3.4, o.sym, { anchor: 'middle', fill: C.ink, size: 10.5 });
  return s;
}

// ---------------------------------------------------------------------------------------------
// F2 · the atom panel (part 01): the element picked on the table, and the material form picked under it.
// ---------------------------------------------------------------------------------------------
const atomPanel = {
  vb: '0 0 360 200', dur: 9000, state: { sym: 'Cu', form: 0 },
  narrow: { panels: [[0, 0, 180, 200], [180, 0, 180, 200]] },
  draw(t, st) {
    const e = bySym[st.sym] || bySym.Cu, forms = e.textile?.forms || [];
    const n = e.shells.length, dr = Math.min(11.5, 72 / n);
    let s = atom(e.shells, 90, 100, t, { sym: e.sym, dr, r0: 13 });
    s += tag(90, 194, `${n} shell${n > 1 ? 's' : ''} · ${e.shells[n - 1]} outer`, { anchor: 'middle', size: S });
    const f = forms[clamp(+st.form || 0, 0, Math.max(0, forms.length - 1))];
    if (f) {
      s += material(f.kind, 192, 40, 156, 120, t, { seed: e.Z * 7 + (+st.form || 0) });
      const none = f.kind === 'insulator' || f.kind === 'ionic', few = f.kind === 'semiconductor';
      s += tag(270, 26, none ? 'no free electrons' : few ? 'a few carriers' : f.kind === 'polymer' ? 'holes move' : 'free electrons', { anchor: 'middle', size: S, fill: none ? C.dim : few ? C.ink2 : C.petrol });
    } else {
      s += frame(192, 40, 156, 120) + tag(270, 104, 'no textile form', { anchor: 'middle', size: S });
    }
    return s;
  },
};

// ---------------------------------------------------------------------------------------------
// F3 · filling the shells (part 02): hydrogen to argon, one proton and one electron at a time.
// ---------------------------------------------------------------------------------------------
const fill = {
  vb: '0 0 360 200', dur: 24000, state: {},
  narrow: { panels: [[0, 0, 180, 200], [180, 0, 180, 200]] },
  draw(t) {
    const Z = 1 + Math.min(17, Math.floor(t * 18)), e = ELEMENTS[Z - 1], k = fr(t * 18);
    let s = atom(e.shells, 90, 100, t * 3, { sym: e.sym, dr: 22, r0: 16 });
    const note = e.shells[e.shells.length - 1] === (e.Z === 2 ? 2 : 8) ? 'shell full' : e.shells[e.shells.length - 1] === 1 ? 'one on its own' : '';
    s += txt(270, 58, String(Z), { anchor: 'middle', fill: C.ink, size: 22 });
    s += tag(270, 76, e.name, { anchor: 'middle', size: S, fill: C.ink2 });
    if (note) s += tag(270, 94, note, { anchor: 'middle', size: S, fill: C.petrol, op: f1(0.4 + 0.6 * ease(seg(k, 0, 0.3))) });
    for (let i = 0; i < 18; i++) {
      const x = 196 + (i % 9) * 18, y = 120 + Math.floor(i / 9) * 26, on = i < Z;
      s += rect(x, y, 15, 20, { fill: on ? C.raised : 'none', stroke: i === Z - 1 ? C.ink : C.hair, 'stroke-width': i === Z - 1 ? 1.4 : 0.8, rx: 2 });
      s += txt(x + 7.5, y + 13.5, ELEMENTS[i].sym, { anchor: 'middle', size: S, fill: on ? C.ink2 : C.faint });
    }
    return s;
  },
};

// ---------------------------------------------------------------------------------------------
// F4 · three bonds, one voltage (part 03). state.v: a voltage across all three; state.conj: the covalent panel shows
// a conjugated, doped chain; state.wet: the salt is dissolved.
// ---------------------------------------------------------------------------------------------
const bonds = {
  vb: '0 0 540 210', dur: 8000, state: { v: false, conj: false, wet: false },
  narrow: { panels: [[0, 0, 180, 210], [180, 0, 180, 210], [360, 0, 180, 210]] },
  draw(t, st) {
    const v = st.v ? 1 : 0;
    let s = '';
    const head = (x, a, b) => tag(x + 90, 22, a, { anchor: 'middle', size: S, fill: C.ink2 }) + tag(x + 90, 198, b, { anchor: 'middle', size: S, fill: v ? C.ink2 : C.dim });
    const field = x => v ? txt(x + 14, 116, '+', { size: 14, fill: C.ink2, anchor: 'middle' }) + txt(x + 166, 116, '−', { size: 14, fill: C.ink2, anchor: 'middle' }) : '';
    // metallic
    s += material('metal', 24, 40, 132, 140, t, { seed: 3, drift: -0.5 * v }) + field(0);
    s += head(0, 'metallic', v ? 'the sea drifts' : 'free electrons');
    // covalent or conjugated
    if (st.conj) s += material('polymer', 204, 40, 132, 140, t * (v ? 1 : 0.25), { seed: 5 }) + field(180) + head(180, 'conjugated, doped', v ? 'holes move along' : 'holes on the chain');
    else {
      let c = frame(204, 40, 132, 140);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
        const px = 222 + i * 32, py = 58 + j * 34, k = Math.sin(TAU * 3 * t + i + j) * 0.6, pull = -1.6 * v;
        if (i < 3) c += line(px, py, px + 32, py, { stroke: C.hair }) + held(px + 14 + pull + k, py - 1.6) + held(px + 18 + pull + k, py + 1.6);
        if (j < 3) c += line(px, py, px, py + 34, { stroke: C.hair }) + held(px - 1.6 + pull, py + 15 + k) + held(px + 1.6 + pull, py + 19 + k);
        c += circ(px, py, 4.5, { fill: C.raised, stroke: C.line, 'stroke-width': 1 });
      }
      s += c + field(180) + head(180, 'covalent', v ? 'pairs strain, stay' : 'held in pairs');
    }
    // ionic
    if (st.wet) {
      let c = frame(384, 40, 132, 140); const R = rng(11);
      for (let k = 0; k < 14; k++) {
        const x0 = 392 + R() * 116, y0 = 50 + R() * 120, ph = R() * TAU, sign = k % 2 ? -1 : 1;
        const x = wrap(x0 + Math.sin(TAU * 3 * t + ph) * 4 + sign * v * 116 * 2 * t * 0.5, 392, 116);
        c += ion(x, y0 + Math.cos(TAU * 2 * t + ph) * 4, sign > 0 ? 4.5 : 6, sign);
      }
      s += c + field(360) + head(360, 'ionic, dissolved', v ? 'the ions move' : 'ions free in water');
    } else s += material('ionic', 384, 40, 132, 140, t, { seed: 9 }) + field(360) + head(360, 'ionic, solid', v ? 'nothing moves' : 'ions locked');
    return s;
  },
};

// ---------------------------------------------------------------------------------------------
// F5 · the band-gap lab (part 04). state: gap (eV; 0 = the bands overlap), T (K), dope ('none' | 'n' | 'p'),
// ppmExp (log10 of parts per million), fall (an electron drops back and gives off light).
// ---------------------------------------------------------------------------------------------
export const PX_PER_EV = 18;
export const bandDots = total => clamp(Math.round(Math.log10(Math.max(total, 1)) - 8), 0, 15);
const band = {
  vb: '0 0 360 270', dur: 6000, state: { gap: 1.12, T: 300, dope: 'none', ppmExp: 0, fall: false },
  draw(t, st) {
    const gap = +st.gap, T = +st.T, r = bandCalc(gap, T, st.dope, 10 ** +st.ppmExp);
    const x0 = 40, w = 200, cTop = 24, cH = 56, cBot = cTop + cH;
    const vTop = gap <= 0 ? cBot - 14 : cBot + gap * PX_PER_EV, vH = 56;
    let s = '';
    s += rect(x0, cTop, w, cH, { fill: C.raised, stroke: C.line, 'stroke-width': 1, rx: 2 }) + tag(x0 + w + 8, cTop + 14, 'conduction', { size: S }) + tag(x0 + w + 8, cTop + 26, 'band', { size: S });
    s += rect(x0, vTop, w, vH, { fill: C.raised, stroke: C.line, 'stroke-width': 1, rx: 2, 'fill-opacity': gap <= 0 ? 0.6 : null }) + tag(x0 + w + 8, vTop + 30, 'valence', { size: S }) + tag(x0 + w + 8, vTop + 42, 'band', { size: S });
    // held electrons filling the valence band (dim), a few gaps where holes are
    for (let i = 0; i < 18; i++) for (let j = 0; j < 4; j++) s += held(x0 + 8 + i * 10.7, vTop + 12 + j * 11, 1.4);
    if (gap > 0) {
      s += arrow(x0 - 14, vTop, x0 - 14, cBot, { color: C.dim, head: 3 }) + arrow(x0 - 14, cBot, x0 - 14, vTop, { color: C.dim, head: 3 });
      // beside the bands; with light falling it drops below the wave's label
      const ymL = (cTop + cH - 8 + vTop + 6) / 2;
      s += lab(x0 + w + 8, st.fall ? ymL + 14 : (cBot + vTop) / 2 + 3, `gap ${gap.toFixed(2)} eV`, { fill: C.ink2 });
      if (st.dope === 'n') s += line(x0 + 6, cBot + 6, x0 + 56, cBot + 6, { stroke: C.dim, 'stroke-dasharray': '3 3' }) + tag(x0 + 62, cBot + 9, 'donor level', { size: 8.5 });
      if (st.dope === 'p') s += line(x0 + 6, vTop - 6, x0 + 56, vTop - 6, { stroke: C.dim, 'stroke-dasharray': '3 3' }) + tag(x0 + 62, vTop - 3, 'acceptor level', { size: 8.5 });
    }
    // free carriers: electrons in the conduction band, holes in the valence band (a log mapping, said in the caption)
    const R = rng(4), ne = r.metal ? 15 : bandDots(r.n), nh = r.metal ? 0 : bandDots(r.p);
    for (let k = 0; k < ne; k++) { const ph = R() * TAU; s += dot(x0 + 8 + fr(R() + t * (0.5 + R())) * (w - 16), cTop + 10 + (cH - 20) * (0.5 + 0.45 * Math.sin(TAU * 2 * t + ph)), 2.4); }
    for (let k = 0; k < nh; k++) { const ph = R() * TAU; s += hole(x0 + 8 + fr(R() - t * (0.4 + R())) * (w - 16), vTop + 8 + 3 * Math.sin(TAU * 2 * t + ph)); }
    // the light given off when an electron falls back
    if (st.fall && gap > 0) {
      const u = fr(t * 2), xD = x0 + w * 0.7, yA = cTop + cH - 8, yB = vTop + 6, y = lerp(yA, yB, ease(seg(u, 0.1, 0.45)));
      s += circ(xD, y, 2.4, { fill: u < 0.45 ? FREE : BOUND });
      const nm = wavelengthNm(gap), col = lightRGB(nm), k = seg(u, 0.45, 1);
      if (k > 0) {
        const pts = [], x1 = xD + 4, x2 = xD + 4 + 40 * k, ym = (yA + yB) / 2;
        for (let i = 0; i <= 40; i++) { const xx = lerp(x1, x2, i / 40); pts.push({ x: xx, y: ym + 4 * Math.sin((xx - x1) / 4) }); }
        s += el('g', { 'data-light': '1' }, path(poly(pts), { stroke: col || C.faint, 'stroke-width': 1.8, 'stroke-dasharray': col ? null : '2 2' }));
        s += tag(x2 + 3, ym - 8, col ? 'light' : bandOf(nm), { size: 8.5, fill: C.ink2 });
      }
    }
    // temperature bar (plum hot, indigo cool; the number in the HTML read-out)
    const kT = clamp(T / 600);
    s += rect(x0, 252, w, 5, { fill: C.hair, rx: 2 }) + rect(x0, 252, Math.max(2, w * kT), 5, { fill: T > 300 ? C.plum : C.indigo, rx: 2 }) + tag(x0 + w + 8, 258, `${Math.round(T)} K`, { size: S, fill: C.ink2 });
    return s;
  },
};

// ---------------------------------------------------------------------------------------------
// F6 · resistance against temperature (parts 04-05). state: show.{metal, thermistor, super, nichrome}, T, log.
// ---------------------------------------------------------------------------------------------
export const RT_STYLE = {
  metal: { label: 'metal', dash: null, col: C.copper },
  thermistor: { label: 'semiconductor', dash: '5 3', col: C.ink2 },
  super: { label: 'superconductor', dash: '1.5 2.5', col: C.petrol },
  nichrome: { label: 'nichrome', dash: '8 3 2 3', col: C.steel },
};
const rt = {
  vb: '0 0 360 240', dur: 7000, state: { metal: true, thermistor: true, super: true, nichrome: false, T: 300, log: false },
  draw(t, st) {
    const X0 = 44, X1 = 250, Y0 = 20, Y1 = 196, Tmax = 400;
    const X = T => X0 + (X1 - X0) * T / Tmax;
    const Y = v => st.log ? Y1 - (Y1 - Y0) * clamp((Math.log10(Math.max(v, 1e-3)) + 3) / 6) : Y1 - (Y1 - Y0) * clamp(v / 3);
    let s = rect(X0, Y0, X1 - X0, Y1 - Y0, { fill: C.raised, stroke: C.hair, rx: 2 });
    for (const T of [100, 200, 300]) s += line(X(T), Y0, X(T), Y1, { stroke: C.hair, 'stroke-width': 0.5 }) + tag(X(T), Y1 + 12, `${T} K`, { anchor: 'middle', size: S });
    s += tag(X0 - 4, Y0 + 8, st.log ? '1000×' : '3×', { anchor: 'end', size: S }) + tag(X0 - 4, Y1, st.log ? '0.001' : '0', { anchor: 'end', size: S });
    s += lab(X1, Y1 + 28, 'R ÷ R at room temperature', { anchor: 'end' });
    const sweep = 20 + 380 * fr(t), ends = [];
    const inside = v => st.log ? v > 0 : v <= 3.05;
    for (const key of ['metal', 'nichrome', 'thermistor', 'super']) {
      if (!st[key]) continue;
      const f = RT[key], sty = RT_STYLE[key], lo = key === 'thermistor' ? 150 : 4, pts = [];
      for (let T = lo; T <= Tmax; T += 2) {
        if (key === 'super' && T >= TC_YBCO && T - 2 < TC_YBCO) pts.push({ x: X(TC_YBCO), y: Y(0) }, { x: X(TC_YBCO), y: Y(f(TC_YBCO)) });
        if (key !== 'super' && !inside(f(T))) continue;   // off the top of the chart: not drawn along its edge
        pts.push({ x: X(T), y: Y(f(T)) });
      }
      s += path(poly(pts), { stroke: sty.col, 'stroke-width': 1.6, 'stroke-dasharray': sty.dash });
      ends.push({ y: clamp(pts[pts.length - 1].y, Y0 + 6, Y1), label: sty.label });
      if (sweep >= lo && inside(f(sweep))) s += circ(X(sweep), Y(f(sweep)), 2.4, { fill: sty.col, stroke: C.bg, 'stroke-width': 0.8 });
    }
    ends.sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 13);
    for (const e of ends) s += tag(X1 + 5, Math.min(e.y, Y1 + 4) + 3, e.label, { size: S, fill: C.ink2 });
    s += line(X(+st.T), Y0, X(+st.T), Y1, { stroke: C.ink2, 'stroke-width': 0.8, 'stroke-dasharray': '2 2' });
    if (st.super) s += lab(X(TC_YBCO) + 3, Y1 - 6, 'Tc', { fill: C.petrol });
    return s;
  },
};

// ---------------------------------------------------------------------------------------------
// F7 · the Meissner effect (part 05): a superconductor beside a conductor that only has zero resistance.
// ---------------------------------------------------------------------------------------------
const meissner = {
  vb: '0 0 360 220', dur: 14000, state: {},
  narrow: { panels: [[0, 0, 180, 220], [180, 0, 180, 220]] },
  draw(t) {
    const cool = ease(seg(t, 0.2, 0.32)) * (1 - ease(seg(t, 0.78, 0.9)));
    const T = Math.round(lerp(300, 77, cool));
    let s = '';
    for (const [x0, sup] of [[0, true], [180, false]]) {
      const cx = x0 + 90, dy = 150, rise = sup ? 22 * cool : 0;
      // field lines from a magnet above, down through (or around) the disc
      for (let i = -3; i <= 3; i++) {
        const xi = cx + i * 13, pts = [];
        for (let k = 0; k <= 26; k++) {
          const y = 44 + k * 5, d = Math.abs(i * 13), near = Math.exp(-(((y - dy) / 22) ** 2));
          const push = sup ? Math.sign(i || 0.01) * Math.max(0, 66 - d) * near * ease(seg(cool, 0.4, 1)) : 0;
          pts.push({ x: xi + push, y: y - rise * (1 - k / 26) });
        }
        // the dashes run downward, so the field reads as a field even while nothing else changes
        s += path(poly(pts), { stroke: C.indigo, 'stroke-width': 0.9, 'stroke-dasharray': '3 2', 'stroke-dashoffset': (-t * 140).toFixed(2), 'stroke-opacity': 0.8 });
      }
      s += rect(cx - 22, 26 - rise, 44, 16, { fill: C.magnet, stroke: C.line, rx: 2 }) + tag(cx, 37 - rise, 'magnet', { anchor: 'middle', size: 8.5, fill: C.ink2 });
      s += el('ellipse', { cx, cy: dy, rx: 58, ry: 9, fill: C.ceramic, 'fill-opacity': 0.35 + 0.4 * cool, stroke: C.line });
      s += tag(cx, 194, sup ? 'superconductor' : 'zero resistance only', { anchor: 'middle', size: S, fill: C.ink2 });
      s += tag(cx, 208, sup ? (cool > 0.5 ? 'field pushed out' : 'field passes') : (cool > 0.5 ? 'field trapped' : 'field passes'), { anchor: 'middle', size: S });
      s += tag(x0 + 8, 18, `${T} K`, { size: S, fill: cool > 0.5 ? C.indigo : C.plum });
    }
    return s;
  },
};

// ---------------------------------------------------------------------------------------------
// F8 · random motion and drift (part 06): fast random motion, slow drift, and the push arriving at once.
// ---------------------------------------------------------------------------------------------
const drift = {
  vb: '0 0 360 160', dur: 12000, state: {},
  draw(t) {
    const on = t > 0.15, front = clamp((t - 0.15) / 0.025), x0 = 24, x1 = 296, yA = 54, yB = 104;
    let s = rect(x0, yA, x1 - x0, yB - yA, { fill: C.raised, stroke: C.copper, 'stroke-width': 1.2, rx: 4 });
    const R = rng(21);
    for (let k = 0; k < 26; k++) {
      const bx = x0 + 6 + R() * (x1 - x0 - 12), by = yA + 6 + R() * (yB - yA - 12), ph = R() * TAU;
      const jx = Math.sin(TAU * 9 * t + ph) * 7 + Math.sin(TAU * 13 * t + ph * 3) * 4, jy = Math.cos(TAU * 11 * t + ph) * 5;
      const dr = on ? -(t - 0.15) * 14 : 0;
      s += dot(wrap(bx + jx + dr, x0 + 4, x1 - x0 - 8), clamp(by + jy, yA + 4, yB - 4), 2);
    }
    // the marked electron: its drift path so far
    const mx = 200 - (on ? (t - 0.15) * 14 : 0);
    s += circ(mx + Math.sin(TAU * 9 * t) * 7, 80 + Math.cos(TAU * 11 * t) * 5, 4.2, { fill: 'none', stroke: C.ink, 'stroke-width': 1.2 });
    if (on) s += line(200, 120, mx, 120, { stroke: C.ink2, 'stroke-width': 1.2 }) + tag(200, 134, 'one electron, drifted', { anchor: 'end', size: S });
    // the push, arriving almost at once (a mint front: a signal)
    if (on && front < 1) s += line(lerp(x0, x1, front), yA - 8, lerp(x0, x1, front), yB + 8, { stroke: C.mint, 'stroke-width': 2 });
    const lit = on && front >= 1;
    s += circ(322, 79, 11, { fill: lit ? C.mint : 'none', 'fill-opacity': lit ? 0.35 + 0.2 * Math.sin(TAU * 4 * t) : null, stroke: lit ? C.mint : C.line, 'stroke-width': 1.2 });
    s += tag(322, 106, lit ? 'lit' : 'LED', { anchor: 'middle', size: S, fill: lit ? C.ink2 : C.dim });
    s += tag(x0, 30, on ? 'switch closed' : 'no voltage', { size: S, fill: on ? C.ink2 : C.dim });
    return s;
  },
};

// ---------------------------------------------------------------------------------------------
// F9 · collisions make heat (part 06). state: T (K), alloy (nichrome instead of copper).
// ---------------------------------------------------------------------------------------------
const heat = {
  vb: '0 0 360 160', dur: 6000, state: { T: 300, alloy: false },
  draw(t, st) {
    const amp = 0.6 + 2.4 * clamp(+st.T / 600), x0 = 20, x1 = 340, yA = 30, yB = 130;
    let s = frame(x0, yA, x1 - x0, yB - yA), ions = [];
    for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) {
      const big = st.alloy && (i * 5 + j * 3) % 4 === 2;
      const p = { x: x0 + 20 + i * 35 + Math.sin(TAU * 4 * t + i + j * 2) * amp, y: yA + 20 + j * 30 + Math.cos(TAU * 5 * t + i * 2 + j) * amp, big };
      ions.push(p);
    }
    const R = rng(33), hits = [];
    let e = '';
    for (let k = 0; k < 12; k++) {
      const by = yA + 8 + R() * (yB - yA - 16), ph = R();
      const x = wrap(x0 + (ph + t * 2) * (x1 - x0), x0 + 2, x1 - x0 - 4), y = by + Math.sin(TAU * 6 * t + ph * 9) * 6;
      e += dot(x, y, 2);
      for (const p of ions) if (Math.hypot(p.x - x, p.y - y) < (p.big ? 11 : 7.5)) hits.push(p);
    }
    for (const p of ions) {
      const hit = hits.includes(p);
      s += ion(p.x, p.y, p.big ? 7.5 : 5.5, 1, { stroke: hit ? C.plum : C.line, dash: p.big ? '2 1.5' : null });
      if (hit) s += circ(p.x, p.y, p.big ? 11 : 9, { fill: 'none', stroke: C.plum, 'stroke-width': 1, 'stroke-opacity': 0.7 });
    }
    s += e + tag(x0, 20, st.alloy ? 'nichrome: mixed atoms' : 'copper: one kind of atom', { size: S, fill: C.ink2 }) + tag(x1, 20, `${Math.round(+st.T)} K`, { anchor: 'end', size: S, fill: +st.T > 300 ? C.plum : C.indigo });
    s += tag(x1, 150, 'collision: energy to the ion, heat', { anchor: 'end', size: S, fill: C.plum });
    return s;
  },
};

// ---------------------------------------------------------------------------------------------
// F10 · the material map (part 07): resistivity on a log scale, by mechanism. state.pick: a row to highlight.
// ---------------------------------------------------------------------------------------------
export const MAP_RANGE = [-8, 17];
const freeByMech = { metal: 3, liquid: 3, alloy: 2, semimetal: 2, polymer: 1, composite: 1, semiconductor: 0, insulator: 0 };
const map = {
  vb: '0 0 420 250', dur: 8000, state: { pick: -1 },
  draw(t, st) {
    const X0 = 140, X1 = 408, top = 16, rowH = 17;
    const X = rho => X0 + (X1 - X0) * (Math.log10(rho) - MAP_RANGE[0]) / (MAP_RANGE[1] - MAP_RANGE[0]);
    let s = '';
    for (let d = MAP_RANGE[0]; d <= MAP_RANGE[1]; d += 5) s += line(X(10 ** d), top - 4, X(10 ** d), top + rowH * MATERIALS.length, { stroke: C.hair, 'stroke-width': 0.5 }) + ((d - MAP_RANGE[0]) % 10 ? '' : tag(X(10 ** d), top + rowH * MATERIALS.length + 12, '10' + toSup(String(d)), { anchor: 'middle', size: S }));
    s += lab(X1, top + rowH * MATERIALS.length + 26, 'resistivity, Ω·m (log scale)', { anchor: 'end' });
    MATERIALS.forEach((m, i) => {
      const y = top + i * rowH + rowH / 2, pick = +st.pick === i, xa = X(m.rho[0]), xb = X(m.rho[1] ?? m.rho[0]);
      s += txt(X0 - 8, y + 3.2, m.name, { anchor: 'end', size: S, fill: pick ? C.ink : C.ink2 });
      if (pick) s += rect(4, y - rowH / 2 + 1, 410, rowH - 2, { fill: 'none', stroke: C.line, rx: 3 });
      if (xb - xa > 2) s += rect(xa, y - 3, xb - xa, 6, { fill: C.line, rx: 3 });
      else s += circ(xa, y, 3.4, { fill: C.raised, stroke: C.ink2, 'stroke-width': 1 });
      for (let k = 0; k < freeByMech[m.mech]; k++) s += dot(xa + 10 + 16 * fr(t * 2 + k / 3 + i * 0.13), y - 0.5, 1.6);
    });
    return s;
  },
};
const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
const toSup = m => [...m].map(c => SUP[c]).join('');

// ---------------------------------------------------------------------------------------------
// F11 · static (part 07). state.humid: a water film lets charge leak; state.anti: a conductive fibre grounds it.
// ---------------------------------------------------------------------------------------------
const stat = {
  vb: '0 0 360 200', dur: 9000, state: { humid: false, anti: false },
  draw(t, st) {
    const rub = seg(t, 0, 0.4), part = ease(seg(t, 0.4, 0.55)), leak = st.humid || st.anti ? ease(seg(t, 0.55, 0.95)) : 0;
    const dx = Math.sin(TAU * 4 * rub) * 14 * (1 - part), yTop = 70 - 26 * part, yBot = 104;
    const moved = Math.round(8 * ease(rub)), kept = Math.round(moved * (1 - leak));
    let s = '';
    s += rect(80 + dx, yTop, 200, 18, { fill: 'none', stroke: C.ink, 'stroke-width': 1.2, rx: 3 }) + tag(76 + dx, yTop + 13, 'nylon', { anchor: 'end', size: S, fill: C.ink2 });
    s += rect(80, yBot, 200, 18, { fill: 'none', stroke: C.ink, 'stroke-width': 1.2, rx: 3 }) + tag(76, yBot + 13, 'polyester', { anchor: 'end', size: S, fill: C.ink2 });
    for (let k = 0; k < kept; k++) s += plusMark(96 + dx + k * 22, yTop - 8 * part - 2, 3, C.ink2) + minusMark(96 + k * 22, yBot + 28, 3, C.ink2);
    // electrons crossing at the contact while rubbing
    if (rub > 0 && rub < 1) for (let k = 0; k < 3; k++) { const u = fr(rub * 6 + k / 3); s += dot(110 + k * 60 + dx * (1 - u), lerp(yTop + 18, yBot, u), 2); }
    // the electrons that crossed sit on the polyester
    for (let k = 0; k < kept; k++) s += dot(96 + k * 22, yBot + 9, 2);
    if (st.humid) s += path(`M80,${yBot + 20}H280`, { stroke: C.indigo, 'stroke-width': 1.2, 'stroke-dasharray': '3 2' }) + tag(284, yBot + 23, 'water film', { size: 8.5 });
    if (st.anti) {
      s += line(280, yBot + 9, 318, yBot + 9, { stroke: C.steel, 'stroke-width': 1.6 }) + line(318, yBot + 9, 318, 170, { stroke: C.steel, 'stroke-width': 1.6 });
      s += path('M306,170H330M310,175H326M314,180H322', { stroke: C.dim, 'stroke-width': 1 }) + tag(318, 194, 'ground', { anchor: 'middle', size: 8.5 });
      if (leak > 0 && leak < 1) for (let k = 0; k < 2; k++) { const u = fr(leak * 4 + k / 2); s += dot(u < 0.5 ? lerp(280, 318, u * 2) : 318, u < 0.5 ? yBot + 9 : lerp(yBot + 9, 168, (u - 0.5) * 2), 2); }
    }
    s += tag(180, 24, part < 0.5 ? 'rubbing: electrons cross' : leak > 0.5 ? 'charge leaks away' : 'pulled apart: charge stays', { anchor: 'middle', size: S, fill: C.ink2 });
    return s;
  },
};

// ---------------------------------------------------------------------------------------------
// F12 · a dielectric in a field (part 07). state.fill: 'air' | 'polyester' | 'water'.
// ---------------------------------------------------------------------------------------------
const dielectric = {
  vb: '0 0 360 190', dur: 6000, state: { fill: 'polyester' },
  draw(t, st) {
    const E = Math.sin(TAU * t), x0 = 40, x1 = 320, yA = 34, yB = 156;
    let s = rect(x0, yA - 8, x1 - x0, 6, { fill: C.silver, rx: 1 }) + rect(x0, yB + 2, x1 - x0, 6, { fill: C.silver, rx: 1 });
    for (let k = 0; k < 8; k++) { const x = x0 + 20 + k * 34; s += (E > 0 ? plusMark : minusMark)(x, yA - 15, 2.6, C.ink2) + (E > 0 ? minusMark : plusMark)(x, yB + 17, 2.6, C.ink2); }
    if (st.fill === 'polyester') {
      for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) {
        const cx = x0 + 22 + i * 34, cy = yA + 22 + j * 38;
        s += el('ellipse', { cx, cy, rx: 10, ry: 6, fill: 'none', stroke: C.line });
        s += circ(cx, cy - 2.6 * E, 2.6, { fill: BOUND });             // the electron cloud shifts, a little
      }
    } else if (st.fill === 'water') {
      for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) {
        const cx = x0 + 22 + i * 34, cy = yA + 22 + j * 38, a = Math.PI / 2 * E + Math.sin(TAU * 2 * t + i + j) * 0.3;
        const ox = cx + 5 * Math.sin(a), oy = cy - 5 * Math.cos(a);
        s += circ(ox, oy, 4.5, { fill: C.raised, stroke: C.line }) + minusMark(ox, oy, 2);
        for (const b of [-0.9, 0.9]) { const hx = cx - 6 * Math.sin(a + b), hy = cy + 6 * Math.cos(a + b); s += line(ox, oy, hx, hy, { stroke: C.hair }) + circ(hx, hy, 2.6, { fill: C.raised, stroke: C.line }); }
      }
    }
    s += lab(x1 + 4, 98, `εᵣ ${EPS_R[st.fill] || 1}`, { fill: C.ink2 });
    return s;
  },
};

export const ATOM_SCENES = { atom: atomPanel, fill, bonds, band, rt, meissner, drift, heat, map, stat, dielectric };
