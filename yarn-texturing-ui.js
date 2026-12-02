/* ---------------------------------------------------
   yarn-texturing-ui.js — the DOM of §06 "From Spinneret to Texture":
   Diagrams A–C, Animations 1–7, the crimp-stretch and air-calculator
   interactives, and the glossary tooltips. The numbers come from
   yarn-texturing.js (pure).

   Every animation goes through one player:
     * it runs only while its figure is on screen (IntersectionObserver)
       and the tab is visible;
     * under prefers-reduced-motion it never starts by itself: it draws a
       static frame, and every control still redraws that frame. The
       Play button can still start it, because that motion is asked for;
     * every control is a real button, range or select, so all of it
       works from the keyboard.
   Each SVG is laid out in CSS pixels (its viewBox width is the width of
   the figure, clamped to 280–820), so labels stay readable on a phone.
--------------------------------------------------- */
import * as M from './yarn-texturing.js';

const NS = 'http://www.w3.org/2000/svg';
const RM = window.matchMedia('(prefers-reduced-motion: reduce)');
const registry = {};
window.__yx = { widgets: registry, reduced: () => RM.matches };

function s(tag, attrs, parent) {
  const el = document.createElementNS(NS, tag);
  if (attrs) for (const k in attrs) el.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(el);
  return el;
}
function text(parent, x, y, str, cls = 'yx-t', anchor = 'start') {
  const t = s('text', { x, y, class: cls, 'text-anchor': anchor }, parent);
  t.textContent = str;
  return t;
}
const fmt = (n, d = 0) => n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const pathOf = pts => pts.length ? 'M' + pts.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') : '';

/* ---------- the player ---------- */
function widget(root, spec) {
  const svg = root.querySelector('[data-yx-svg]');
  const fig = svg ? svg.closest('figure') : null;
  const st = {
    root, svg, W: 0, H: 0, t: spec.staticT || 0, frames: 0, running: false, built: false,
    out(k, v) { const e = root.querySelector(`[data-yx-o="${k}"]`); if (e) e.textContent = v; },
    approach(key, target, rate, dt) {
      if (!st.running || dt === 0) { st[key] = target; return; }
      st[key] += (target - st[key]) * (1 - Math.exp(-rate * dt));
      if (Math.abs(st[key] - target) < 1e-3) st[key] = target;
    },
  };
  let raf = 0, last = 0, visible = false;
  let playing = spec.animated !== false && !RM.matches;
  const playBtn = root.querySelector('[data-yx-play]');

  function layout() {
    if (!svg) return;
    const W = Math.round(clamp(fig.clientWidth || 720, 280, 820));
    if (st.built && Math.abs(W - st.W) < 6) return;
    st.W = W; st.H = spec.height(W);
    svg.setAttribute('viewBox', `0 0 ${W} ${st.H}`);
    svg.textContent = '';
    spec.build(st);
    st.built = true;
    spec.frame(st, 0);
  }
  function tick(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    st.t += dt; st.frames++;
    spec.frame(st, dt);
    raf = requestAnimationFrame(tick);
  }
  function sync() {
    const run = visible && playing && !document.hidden;
    if (run && !raf) { st.running = true; last = performance.now(); raf = requestAnimationFrame(tick); }
    else if (!run && raf) { cancelAnimationFrame(raf); raf = 0; st.running = false; }
    if (playBtn) playBtn.textContent = playing ? 'Pause' : 'Play';
  }
  st.redraw = () => { if (!raf) spec.frame(st, 0); };
  st.setPlaying = v => { playing = v; sync(); };

  if (playBtn) playBtn.addEventListener('click', () => { playing = !playing; sync(); });
  RM.addEventListener('change', () => {
    playing = spec.animated !== false && !RM.matches;
    if (RM.matches) st.t = spec.staticT || 0;
    sync(); st.redraw();
  });
  document.addEventListener('visibilitychange', sync);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(es => { visible = es[0].isIntersecting; sync(); }, { rootMargin: '80px' }).observe(root);
  } else { visible = true; }
  if (fig && 'ResizeObserver' in window) new ResizeObserver(() => layout()).observe(fig);

  if (spec.controls) spec.controls(st);
  layout();
  sync();
  registry[spec.name] = { st, get running() { return !!raf; }, get frames() { return st.frames; }, layout };
  return st;
}

function bindToggle(root, key, st, onChange) {
  const b = root.querySelector(`[data-yx-toggle="${key}"]`);
  if (!b) return () => false;
  b.addEventListener('click', () => {
    const on = b.getAttribute('aria-pressed') !== 'true';
    b.setAttribute('aria-pressed', String(on));
    onChange(on, b);
    st.redraw();
  });
  return () => b.getAttribute('aria-pressed') === 'true';
}
function bindRange(root, key, st, onChange) {
  const el = root.querySelector(`[data-yx-in="${key}"]`);
  if (!el) return () => 0;
  el.addEventListener('input', () => { onChange(+el.value); st.redraw(); });
  onChange(+el.value);
  return () => +el.value;
}

/* ---------- the jet body, shared by Diagram B and Animations 2, 5, 6 ---------- */
function drawJet(g, cx, cy, w, h, opts = {}) {
  const chan = opts.chan || 14;
  s('rect', { x: cx - w / 2, y: cy - h / 2, width: w, height: h, rx: 6, class: 'yx-jet' }, g);
  s('rect', { x: cx - w / 2 - 1, y: cy - chan / 2, width: w + 2, height: chan, class: 'yx-chan' }, g);
  const airs = [];
  const inlet = (dir) => {   // dir 1 = from below, -1 = from above
    const y0 = cy + dir * (h / 2 + 18), y1 = cy + dir * chan / 2;
    s('rect', { x: cx - 4, y: Math.min(cy + dir * chan / 2, cy + dir * h / 2), width: 8, height: Math.abs(h / 2 - chan / 2), class: 'yx-chan' }, g);
    const p = s('path', { d: `M${cx} ${y0}L${cx} ${y1}`, class: 'yx-air', 'stroke-dasharray': '6 6' }, g);
    const tip = y1 + dir;
    s('path', { d: `M${cx - 5} ${tip + dir * 9}L${cx} ${tip}L${cx + 5} ${tip + dir * 9}Z`, class: 'yx-air-head' }, g);
    airs.push(p);
  };
  inlet(1);
  if (opts.top) inlet(-1);
  return { airs, left: cx - w / 2, right: cx + w / 2 };
}
function flowAir(airs, t, speed = 30) { for (const a of airs) a.setAttribute('stroke-dashoffset', String((-t * speed) % 12)); }

/* ========== Diagram A · the process map ========== */
function mapWidget(root) {
  const picks = root.querySelector('[data-yx-picks]');
  const P = M.MAP_PROCESSES, S = M.MAP_STAGES;
  let sel = -1;
  const chips = P.map((p, i) => {
    const a = document.createElement('a');
    a.className = 'yc-chip';
    a.href = '#' + p.target;
    a.textContent = p.id;
    a.setAttribute('aria-label', `${p.id}, ${p.name}: jump to its part`);
    a.addEventListener('mouseenter', () => pick(i));
    a.addEventListener('focus', () => pick(i));
    picks.appendChild(a);
    return a;
  });
  let cols = [];
  function pick(i) {
    sel = i;
    chips.forEach((c, j) => c.setAttribute('aria-current', j === i ? 'true' : 'false'));
    cols.forEach((c, j) => c.classList.toggle('is-on', j === i));
    const p = P[i];
    const via = S.filter((_, k) => p.cells[k] === 'y').join(', ');
    const opt = S.filter((_, k) => p.cells[k] === 'o');
    root.querySelector('[data-yx-o="note"]').textContent =
      `${p.id}: ${p.note}. Passes through ${via}${opt.length ? '; ' + opt.join(', ') + ' depends on the line' : ''}.`;
  }
  return widget(root, {
    name: 'map', animated: false,
    height: W => W >= 620 ? 260 : 9 * 34 + 70,
    build(st) {
      const g = s('g', null, st.svg);
      cols = [];
      const wide = st.W >= 620;
      const short = ['Spin', 'Draw', 'Tex', 'Air', 'Wind'];
      const grid = (r, c) => wide
        ? [150 + (c + 0.5) * (st.W - 160) / P.length, 50 + r * 44]
        : [96 + (r + 0.5) * (st.W - 104) / S.length, 54 + c * 34];
      // column (process) bands
      P.forEach((p, c) => {
        const [x0, y0] = grid(0, c);
        const band = wide
          ? s('rect', { x: x0 - (st.W - 160) / P.length / 2, y: 22, width: (st.W - 160) / P.length, height: st.H - 26, class: 'yx-col' }, g)
          : s('rect', { x: 4, y: y0 - 16, width: st.W - 8, height: 32, class: 'yx-col' }, g);
        band.style.cursor = 'pointer';
        band.addEventListener('mouseenter', () => pick(c));
        band.addEventListener('click', () => { document.getElementById(p.target)?.scrollIntoView({ behavior: RM.matches ? 'auto' : 'smooth' }); });
        cols.push(band);
        if (wide) text(g, x0, 16, p.id, 'yx-t yx-t--strong', 'middle');
        else text(g, 10, y0 + 4, p.id, 'yx-t yx-t--strong');
      });
      // stage labels and grid lines
      S.forEach((name, r) => {
        const [x0, y0] = grid(r, 0);
        if (wide) {
          text(g, 8, y0 + 4, name, 'yx-t yx-t--ink');
          s('line', { x1: 150, x2: st.W - 6, y1: y0, y2: y0, class: 'yx-grid' }, g);
        } else {
          text(g, x0, 22, short[r], 'yx-t yx-t--ink', 'middle');
          s('line', { x1: x0, x2: x0, y1: 32, y2: st.H - 8, class: 'yx-grid' }, g);
        }
      });
      // links and dots
      P.forEach((p, c) => {
        const on = [...p.cells].map((v, r) => v !== 'n' ? r : -1).filter(r => r >= 0);
        if (on.length > 1) {
          const a = grid(on[0], c), b = grid(on[on.length - 1], c);
          s('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: 'yx-link' }, g);
        }
        [...p.cells].forEach((v, r) => {
          const [x, y] = grid(r, c);
          s('circle', { cx: x, cy: y, r: v === 'n' ? 2.5 : 6.5, class: 'yx-dot--' + v }, g);
        });
      });
      if (sel >= 0) pick(sel);
    },
    frame() {},
  });
}

/* ========== Diagram B · the jet ========== */
function jetWidget(root) {
  let top = false, airs = [];
  return widget(root, {
    name: 'jet', staticT: 0.2,
    height: W => W >= 520 ? 230 : 210,
    controls(st) { bindToggle(root, 'top', st, on => { top = on; st.built = false; st.W = 0; registry.jet && registry.jet.layout(); }); },
    build(st) {
      const g = s('g', null, st.svg);
      const cx = st.W / 2, cy = st.H / 2, w = Math.min(260, st.W * 0.55);
      s('line', { x1: 10, x2: st.W - 10, y1: cy, y2: cy, class: 'yx-fil yx-fil--a yx-fil--thick' }, g);
      ({ airs } = drawJet(g, cx, cy, w, 120, { top, chan: 18 }));
      s('line', { x1: 10, x2: cx - w / 2, y1: cy, y2: cy, class: 'yx-fil yx-fil--a yx-fil--thick' }, g);
      text(g, 12, cy - 14, 'yarn in', 'yx-t');
      text(g, st.W - 12, cy - 14, 'yarn out', 'yx-t', 'end');
      text(g, cx + 14, st.H - 12, 'compressed air', 'yx-t');
      if (top) text(g, cx + 14, 20, 'second inlet', 'yx-t');
      text(g, cx - w / 2 + 8, cy - 70 + 26, 'ceramic body', 'yx-t yx-t--ink');
    },
    frame(st) { flowAir(airs, st.t); },
  });
}

/* ========== Animation 1 · drawing ========== */
function drawWidget(root) {
  let DR = 3;
  const N = 30, K = 9;
  const R = M.rng(7);
  const chains = Array.from({ length: N }, (_, i) => {
    let x = 0, y = 0, a = R() * 6.283;
    const coil = [], line = [];
    for (let j = 0; j < K; j++) {
      coil.push([x, y]);
      line.push([j * 5.5, (R() - 0.5) * 1.2]);
      a += (R() - 0.5) * 2.4;
      x += Math.cos(a) * 5; y += Math.sin(a) * 5;
    }
    const cx = coil.reduce((s, p) => s + p[0], 0) / K, cy = coil.reduce((s, p) => s + p[1], 0) / K;
    coil.forEach(p => { p[0] -= cx; p[1] -= cy; });
    line.forEach(p => { p[0] -= (K - 1) * 2.75; });
    return { coil, line, lane: (R() - 0.5) * 1.3, x: 0, el: null };
  });
  let body, rolls = [], geo;
  function speedAt(x) {   // material speed, 1 upstream, DR downstream
    const q = smooth((x - geo.xa) / (geo.xb - geo.xa));
    return 1 + (DR - 1) * q;
  }
  function seed(st) {
    let x = -30, back = -56;
    for (const c of chains) {
      if (x <= st.W + 30) { c.x = x; x += 26 * speedAt(x); }
      else { c.x = back; back -= 26; }
    }
    chains.sort((a, b) => a.x - b.x);
  }
  return widget(root, {
    name: 'draw', staticT: 0,
    height: () => 200,
    controls(st) {
      bindRange(root, 'dr', st, v => {
        DR = v;
        st.out('dr', fmt(v, 1) + '×');
        st.out('vin', '1 unit of speed');
        st.out('vout', fmt(v, 1) + '× faster');
        st.out('dia', fmt(100 * M.drawnDiameterRatio(v)) + '% of before');
        if (st.built && !st.running) seed(st);
      });
    },
    build(st) {
      const g = s('g', null, st.svg);
      const cy = st.H / 2 + 8;
      geo = { cy, xa: st.W * 0.34, xb: st.W * 0.6, r0: 20 };
      body = s('path', { class: 'yx-filbody' }, g);
      const cg = s('g', null, g);
      chains.forEach(c => { c.el = s('path', { class: 'yx-chain' }, cg); });
      rolls = [];
      [[st.W * 0.16, 'slow roll'], [st.W * 0.82, 'fast roll']].forEach(([x, lab], i) => {
        const r = 22;
        const rg = s('g', null, g);
        s('circle', { cx: x, cy: cy - geo.r0 - r - 2, r, class: 'yx-roll' }, rg);
        s('circle', { cx: x, cy: cy + geo.r0 + r + 2, r, class: 'yx-roll' }, rg);
        const sp = s('line', { class: 'yx-roll-spoke' }, rg);
        rolls.push({ x, y: cy - geo.r0 - r - 2, r, sp, i });
        text(g, x, st.H - 6, lab, 'yx-t', 'middle');
      });
      text(g, (geo.xa + geo.xb) / 2, 16, 'draw zone', 'yx-t', 'middle');
      s('line', { x1: geo.xa, x2: geo.xa, y1: 22, y2: st.H - 22, class: 'yx-guide' }, g);
      s('line', { x1: geo.xb, x2: geo.xb, y1: 22, y2: st.H - 22, class: 'yx-guide' }, g);
      seed(st);
    },
    frame(st, dt) {
      const { cy, r0 } = geo;
      const r1 = r0 * M.drawnDiameterRatio(DR);
      const rad = x => lerp(r0, r1, smooth((x - geo.xa) / (geo.xb - geo.xa)));
      const top = [], bot = [];
      for (let x = 0; x <= st.W; x += 6) { top.push([x, cy - rad(x)]); bot.push([x, cy + rad(x)]); }
      body.setAttribute('d', pathOf(top) + 'L' + pathOf(bot.reverse()).slice(1) + 'Z');
      const V = 34;
      if (dt > 0) {
        for (const c of chains) c.x += V * speedAt(c.x) * dt;
        for (const c of chains) if (c.x > st.W + 30) {
          const first = Math.min(...chains.map(o => o.x));
          c.x = Math.min(-30, first - 26);
        }
      }
      for (const c of chains) {
        const dr = speedAt(c.x);
        const a = M.chainAlignment(dr), sy = rad(c.x) / r0;
        const pts = c.coil.map((p, j) => {
          const l = c.line[j];
          return [c.x + lerp(p[0], l[0] * Math.min(dr, 2.2) / 1.6, a), cy + c.lane * r0 * 0.55 * sy + lerp(p[1], l[1], a) * sy];
        });
        c.el.setAttribute('d', pathOf(pts));
      }
      for (const rl of rolls) {
        const w = st.t * (rl.i ? DR : 1) * 1.6;
        rl.sp.setAttribute('x1', rl.x); rl.sp.setAttribute('y1', rl.y);
        rl.sp.setAttribute('x2', rl.x + Math.cos(w) * rl.r * 0.8); rl.sp.setAttribute('y2', rl.y + Math.sin(w) * rl.r * 0.8);
      }
    },
  });
}

/* ========== Animation 2 · the interlacing jet (hero) ========== */
const COUNTS = [56, 110, 167, 330, 660, 1200, 2400];
function interlaceWidget(root) {
  let p = 3.5, count = 167, model = M.nipModel(p, count), pulled = false;
  const R = M.rng(11);
  const gauss = () => { let u = 0; for (let i = 0; i < 6; i++) u += R(); return (u - 3) / 1.414 * 0.7; };
  const LOAD = 0.55;
  const NF = 12;
  const fil = Array.from({ length: NF }, (_, i) => {
    const a = i * 2.39996, r = Math.sqrt((i + 0.5) / NF);
    return { u: r * Math.cos(a), v: r * Math.sin(a), el: null };
  });
  let nips = [], geo, airs = [];
  const newNip = x => ({ x, c: 1, strength: model.stability + gauss() * 0.35, sign: R() < 0.5 ? 1 : -1, len: 0 });
  function scale(st) { return (st.W - geo.exit) / 0.25; }   // px per metre
  function seedNips(st) {
    nips = [];
    const sp = scale(st) / model.fpm;
    for (let x = geo.exit + sp * 0.6; x < st.W + 40; x += sp) nips.push(newNip(x));
  }
  function update(st) {
    model = M.nipModel(p, count);
    st.out('p', fmt(p, 1) + ' bar');
    st.out('count', fmt(count) + ' dtex');
    st.out('fpm', '≈ ' + fmt(model.fpm) + ' nips/m');
    st.out('len', '≈ ' + fmt(model.nipMm) + ' mm');
    st.out('air', fmt(100 * model.airRel) + '% of the air at 6 bar');
    if (geo && !st.running && !pulled) seedNips(st);
    note(st);
  }
  function note(st) {
    if (!geo) return;
    if (!pulled) { st.out('note', `${count <= 167 ? 'A fine yarn' : 'A coarse yarn'} at ${fmt(p, 1)} bar: ${count <= 167 ? 'many short nips' : 'fewer, longer nips'}. Press Pull test to load the yarn.`); return; }
    const inView = nips.filter(n => n.x > geo.exit && n.x < st.W);
    const held = inView.filter(n => n.strength >= LOAD).length;
    st.out('note', `Pull test at one fixed load: ${held} of ${inView.length} nips in view held; the weak ones slid open. More air makes more of them hold.`);
  }
  return widget(root, {
    name: 'interlace', staticT: 0.7,
    height: W => W >= 560 ? 240 : 230,
    controls(st) {
      bindRange(root, 'p', st, v => { p = v; update(st); });
      bindRange(root, 'count', st, v => { count = COUNTS[v]; update(st); });
      bindToggle(root, 'pull', st, on => {
        pulled = on;
        if (!on) nips.forEach(n => { if (n.c < 1) n.done = true; });
        note(st);
      });
    },
    build(st) {
      const g = s('g', null, st.svg);
      const cy = st.H / 2 - 6;
      const jw = st.W >= 560 ? 78 : 60;
      const jx = st.W * (st.W >= 560 ? 0.2 : 0.22);
      const jet = drawJet(g, jx, cy, jw, 104, { chan: 34 });
      airs = jet.airs;
      geo = { cy, jin: jet.left, exit: jet.right, jx };
      const fg = s('g', null, g);
      fil.forEach((f, i) => { f.el = s('path', { class: 'yx-fil ' + (i % 2 ? 'yx-fil--b' : 'yx-fil--a') }, fg); });
      const n = st.W < 520;
      text(g, 8, st.H - 10, n ? 'in: parallel' : 'parallel filaments in', 'yx-t');
      text(g, st.W - 8, st.H - 10, n ? 'out: nip, open, nip' : 'nip, open, nip … out', 'yx-t', 'end');
      seedNips(st);
      note(st);
    },
    frame(st, dt) {
      const V = pulled ? 0 : 46;
      const sp = scale(st) / model.fpm;
      if (dt > 0) {
        for (const n of nips) n.x += V * dt;
        nips = nips.filter(n => n.x < st.W + 60);
        const first = nips.length ? Math.min(...nips.map(n => n.x)) : Infinity;
        if (!pulled && first - geo.exit >= sp) nips.push(newNip(geo.exit));
      }
      for (const n of nips) {
        const tgt = (pulled || n.done) && n.strength < LOAD ? 0 : 1;
        if (!st.running || dt === 0) n.c = tgt; else n.c += (tgt - n.c) * (1 - Math.exp(-4 * dt));
      }
      const L = Math.max(7, model.nipMm / 1000 * scale(st));
      const pulse = 0.5 + 0.5 * Math.sin(st.t * 7);
      const { cy, jin, exit } = geo;
      const wPar = 5, wOpen = pulled ? 4 : 8, wNip = 1.6;
      const env = x => {
        if (x < jin) return [wPar, 0];
        if (x <= exit) {
          const q = Math.sin(Math.PI * (x - jin) / (exit - jin));
          return [wPar + q * (6 + 7 * pulse * (0.5 + p / 12)), q * Math.sin(x * 0.18 + st.t * 9) * 1.4 * pulse];
        }
        let g = 0, th = 0;
        const fade = smooth((x - exit) / 14);
        for (const n of nips) {
          const d = (x - n.x) / L;
          if (d > -1.2 && d < 1.2) {
            g = Math.max(g, n.c * Math.exp(-d * d * 2.2));
            const ph = clamp(d + 0.5, 0, 1);
            th += n.c * n.sign * Math.PI * Math.sin(Math.PI * ph) ** 2;
          }
        }
        const w = lerp(wOpen, wNip, g);
        return [lerp(wPar + 6, w, fade), th * fade];
      };
      const samples = [];
      for (let x = -4; x <= st.W + 4; x += 4) samples.push([x, ...env(x)]);
      for (const f of fil) {
        f.el.setAttribute('d', pathOf(samples.map(([x, w, th]) => [x, cy + w * (f.u * Math.cos(th) + f.v * Math.sin(th))])));
      }
      flowAir(airs, st.t, 40 + p * 6);
      if (dt > 0 && pulled && st.frames % 20 === 0) note(st);
    },
  });
}

/* ========== Diagram C · the trade-off triangle ========== */
function triWidget(root) {
  let bary = [1 / 3, 1 / 3, 1 / 3], V = [], dot, poly;
  const names = ['Many nips', 'Stable nips', 'Low air use'];
  const bars = root.querySelector('[data-yx-bars]');
  const fills = names.map(n => {
    const d = document.createElement('div');
    d.innerHTML = `<span class="yx-bar__name">${n}</span><span class="yx-bar__track"><span class="yx-bar__fill"></span></span><span class="yx-bar__val"></span>`;
    bars.appendChild(d);
    return { fill: d.querySelector('.yx-bar__fill'), val: d.querySelector('.yx-bar__val') };
  });
  function toBary([x, y]) {
    const [a, b, c] = V;
    const det = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    let l1 = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / det;
    let l2 = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / det;
    let l3 = 1 - l1 - l2;
    const l = [l1, l2, l3].map(v => Math.max(0, v)); const sum = l[0] + l[1] + l[2];
    return l.map(v => v / sum);
  }
  const fromBary = b => [0, 1].map(k => b[0] * V[0][k] + b[1] * V[1][k] + b[2] * V[2][k]);
  function paint(st) {
    if (!dot) return;
    const [x, y] = fromBary(bary);
    dot.setAttribute('cx', x); dot.setAttribute('cy', y);
    dot.setAttribute('aria-valuetext', names.map((n, i) => `${n} ${Math.round(bary[i] * 100)}%`).join(', '));
    fills.forEach((f, i) => { f.fill.style.width = (bary[i] * 100).toFixed(1) + '%'; f.val.textContent = Math.round(bary[i] * 100) + '% of the most it could be'; });
  }
  return widget(root, {
    name: 'tri', animated: false,
    height: W => Math.min(300, Math.round(W * 0.78)),
    build(st) {
      const g = s('g', null, st.svg);
      const H = st.H, W = st.W, m = 34;
      const side = Math.min(W - 2 * m, (H - 2 * m) * 1.155);
      const cx = W / 2, top = (H - side * 0.866) / 2;
      V = [[cx, top], [cx - side / 2, top + side * 0.866], [cx + side / 2, top + side * 0.866]];
      poly = s('path', { d: pathOf(V) + 'Z', class: 'yx-tri-fill' }, g);
      s('path', { d: pathOf(V) + 'Z', class: 'yx-tri-edge' }, g);
      text(g, V[0][0], V[0][1] - 10, names[0], 'yx-t yx-t--ink', 'middle');
      text(g, V[1][0], V[1][1] + 20, names[1], 'yx-t yx-t--ink', 'start');
      text(g, V[2][0], V[2][1] + 20, names[2], 'yx-t yx-t--ink', 'end');
      dot = s('circle', { r: 10, class: 'yx-handle', tabindex: 0, role: 'slider', 'aria-label': 'Where the jet sits between many nips, stable nips and low air use' }, g);
      const toSvg = e => { const pt = st.svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const q = pt.matrixTransform(st.svg.getScreenCTM().inverse()); return [q.x, q.y]; };
      let drag = false;
      dot.addEventListener('pointerdown', e => { drag = true; dot.setPointerCapture(e.pointerId); dot.classList.add('is-drag'); e.preventDefault(); });
      dot.addEventListener('pointermove', e => { if (drag) { bary = toBary(toSvg(e)); paint(st); } });
      const end = () => { drag = false; dot.classList.remove('is-drag'); };
      dot.addEventListener('pointerup', end); dot.addEventListener('pointercancel', end);
      poly.addEventListener('click', e => { bary = toBary(toSvg(e)); paint(st); });
      dot.addEventListener('keydown', e => {
        const d = { ArrowLeft: [-8, 0], ArrowRight: [8, 0], ArrowUp: [0, -8], ArrowDown: [0, 8] }[e.key];
        if (!d) return;
        e.preventDefault();
        const [x, y] = fromBary(bary);
        bary = toBary([x + d[0], y + d[1]]);
        paint(st);
      });
      paint(st);
    },
    frame(st) { paint(st); },
  });
}

/* ========== Animation 3 · false twist ========== */
function falseTwistWidget(root) {
  let heater = true, geo, els = {};
  function note(st) {
    st.out('note', heater
      ? 'Heater on: after the twister the twist cancels, but every filament keeps the crimp that was heat-set into it.'
      : 'Heater off: the twist cancels and, with nothing set, the filaments come out straight. No crimp, no stretch, no bulk.');
  }
  return widget(root, {
    name: 'falsetwist', staticT: 0.35,
    height: W => W >= 560 ? 230 : 250,
    controls(st) {
      bindToggle(root, 'heater', st, (on, b) => { heater = on; b.textContent = on ? 'Heater on' : 'Heater off'; note(st); });
      note(st);
    },
    build(st) {
      const W = st.W, cy = 112, g = s('g', null, st.svg);
      const narrow = W < 560;
      geo = {
        cy, bob: W * 0.05, feed: W * 0.15, h0: W * 0.21, h1: W * 0.46, c0: W * 0.48, c1: W * 0.6,
        tw: W * 0.7, draw: W * 0.82, wind: W * 0.94,
      };
      // stations
      els.heat = s('rect', { x: geo.h0, y: cy - 30, width: geo.h1 - geo.h0, height: 22, rx: 3, class: 'yx-heater' }, g);
      s('rect', { x: geo.h0, y: cy - 30, width: geo.h1 - geo.h0, height: 22, rx: 3, fill: 'none', class: 'yx-plate' }, g);
      s('rect', { x: geo.c0, y: cy - 30, width: geo.c1 - geo.c0, height: 22, rx: 3, class: 'yx-plate' }, g);
      s('circle', { cx: geo.bob, cy: cy + 46, r: 18, class: 'yx-roll' }, g);
      els.rolls = [geo.feed, geo.draw].map(x => {
        s('circle', { cx: x, cy: cy - 14, r: 13, class: 'yx-roll' }, g);
        s('circle', { cx: x, cy: cy + 14, r: 13, class: 'yx-roll' }, g);
        return { x, sp: s('line', { class: 'yx-roll-spoke' }, g) };
      });
      s('circle', { cx: geo.wind, cy: cy + 44, r: 20, class: 'yx-roll' }, g);
      els.windSp = s('line', { class: 'yx-roll-spoke' }, g);
      // yarn: bobbin to feed, feed to twister (band), twister to winder
      s('path', { d: `M${geo.bob + 14} ${cy + 34}L${geo.feed} ${cy}`, class: 'yx-fil yx-fil--a yx-fil--thick' }, g);
      s('rect', { x: geo.feed, y: cy - 4, width: geo.tw - geo.feed, height: 8, class: 'yx-filbody' }, g);
      els.helix = s('g', null, g);
      const clip = s('clipPath', { id: 'yx-ft-clip' }, s('defs', null, g));
      s('rect', { x: geo.feed, y: cy - 4, width: geo.tw - geo.feed, height: 8 }, clip);
      els.helix.setAttribute('clip-path', 'url(#yx-ft-clip)');
      els.hl = [];
      for (let x = geo.feed - 20; x < geo.tw + 20; x += 9) els.hl.push(s('line', { class: 'yx-helix' }, els.helix));
      els.out = [0, 1, 2].map(i => s('path', { class: 'yx-fil ' + (i === 1 ? 'yx-fil--b' : 'yx-fil--a') }, g));
      s('path', { d: `M${geo.draw} ${cy}L${geo.wind} ${cy + 24}`, class: 'yx-guide' }, g);
      // twister: a stack of discs across the path
      els.discs = [-16, 0, 16].map(dx => {
        s('ellipse', { cx: geo.tw + dx, cy, rx: 6, ry: 26, class: 'yx-disc' }, g);
        return { x: geo.tw + dx, mark: s('line', { class: 'yx-disc-mark' }, g) };
      });
      // labels, alternating above/below on a phone
      const lab = [[geo.bob, 'POY', 1], [geo.feed, narrow ? 'feed' : 'feed roll', 0], [(geo.h0 + geo.h1) / 2, 'heater', 0], [(geo.c0 + geo.c1) / 2, narrow ? 'cool' : 'cooling', narrow ? 1 : 0], [geo.tw, 'twister', 0], [geo.draw, narrow ? 'draw' : 'draw roll', narrow ? 1 : 0], [geo.wind, 'winder', narrow ? 2 : 1]];
      lab.forEach(([x, l, row]) => {
        const edge = x + l.length * 3.8 > W - 2;
        text(g, edge ? W - 2 : x, row === 0 ? cy - 48 : cy + 70 + 16 * row, l, 'yx-t yx-t--ink', edge ? 'end' : 'middle');
      });
      text(g, (geo.feed + geo.tw) / 2, cy + 30, narrow ? '← twisted zone' : '← twisted: the twist backs up to the feed roll', 'yx-t', 'middle');
      text(g, narrow ? geo.tw - 10 : (geo.tw + geo.wind) / 2, narrow ? cy + 118 : cy + 112, 'net twist 0', 'yx-t', 'middle');
    },
    frame(st) {
      const { cy, feed, tw, draw } = geo;
      els.heat.setAttribute('opacity', heater ? (0.45 + 0.25 * Math.sin(st.t * 3)).toFixed(3) : '0.06');
      // barber-pole helix drifting back toward the feed roll
      const off = (st.t * 22) % 9;
      els.hl.forEach((l, i) => {
        const x = feed - 20 + i * 9 - off;
        l.setAttribute('x1', x); l.setAttribute('y1', cy - 5); l.setAttribute('x2', x + 6); l.setAttribute('y2', cy + 5);
      });
      // after the twister: crimped (heater on) or straight filaments
      els.out.forEach((e, i) => {
        const pts = [];
        for (let x = tw + 22; x <= draw; x += 3) {
          const y = cy + (i - 1) * 3.2 + (heater ? 2.6 * Math.sin((x - st.t * 40) * 0.55 + i * 2.1) : 0);
          pts.push([x, y]);
        }
        e.setAttribute('d', pathOf(pts));
      });
      els.discs.forEach((d, i) => {
        const a = st.t * 8 + i * 1.3;
        d.mark.setAttribute('x1', d.x); d.mark.setAttribute('x2', d.x);
        d.mark.setAttribute('y1', cy + Math.sin(a) * 24 - 3); d.mark.setAttribute('y2', cy + Math.sin(a) * 24 + 3);
      });
      els.rolls.forEach((r, i) => {
        const a = st.t * (i ? 2.4 : 1.6);
        r.sp.setAttribute('x1', r.x); r.sp.setAttribute('y1', cy - 14);
        r.sp.setAttribute('x2', r.x + Math.cos(a) * 10); r.sp.setAttribute('y2', cy - 14 + Math.sin(a) * 10);
      });
      const a = st.t * 1.4;
      els.windSp.setAttribute('x1', geo.wind); els.windSp.setAttribute('y1', cy + 44);
      els.windSp.setAttribute('x2', geo.wind + Math.cos(a) * 16); els.windSp.setAttribute('y2', cy + 44 + Math.sin(a) * 16);
    },
  });
}

/* ========== Animation 4 · the torque loop ========== */
function torqueWidget(root) {
  let detorqued = false, legs = [];
  return widget(root, {
    name: 'torque', staticT: 0.4,
    height: () => 240,
    controls(st) {
      st.snarl = 1;
      bindToggle(root, 'detorque', st, (on, b) => {
        detorqued = on;
        b.textContent = on ? 'Detorqued' : 'Detorque';
        st.out('note', on ? 'Torque taken out: the loop hangs open and flat.' : 'Lively yarn: the loop twists up on itself.');
      });
      st.out('note', 'Lively yarn: the loop twists up on itself.');
    },
    build(st) {
      const g = s('g', null, st.svg);
      const cx = st.W / 2;
      st.pins = [[cx - 46, 26], [cx + 46, 26]];
      s('line', { x1: cx - 80, x2: cx + 80, y1: 20, y2: 20, class: 'yx-guide' }, g);
      legs = [s('path', { class: 'yx-fil yx-fil--a yx-fil--thick' }, g), s('path', { class: 'yx-fil yx-fil--b yx-fil--thick' }, g)];
      st.pins.forEach(([x, y]) => s('circle', { cx: x, cy: y, r: 4, class: 'yx-pin' }, g));
    },
    frame(st, dt) {
      st.approach('snarl', detorqued ? 0 : 1, 2.2, dt);
      const k = st.snarl, cx = st.W / 2, N = 46;
      const bottomOpen = st.H - 20, top = 26;
      const spin = detorqued ? 0 : st.t * 0.8;
      legs.forEach((el, side) => {
        const sgn = side ? 1 : -1, pts = [];
        for (let i = 0; i <= N; i++) {
          const q = i / N;   // 0 at the pin, 1 at the bottom of the loop
          // open: a hanging U
          const ox = cx + sgn * 46 * Math.cos(q * Math.PI / 2) ** 0.7;
          const oy = top + (bottomOpen - top) * Math.sin(q * Math.PI / 2);
          // snarled: the legs meet and wrap round a shorter centre line
          const yS = lerp(top + 22, st.H - 48, q);
          const r = 9 * smooth(q * 3);
          const sx = lerp(cx + sgn * 46, cx, smooth(q * 4)) + r * Math.sin(q * 15 + spin + side * Math.PI);
          pts.push([lerp(ox, sx, k), lerp(oy, i === 0 ? top : yS, k)]);
        }
        pts[0] = [cx + sgn * 46, top];
        el.setAttribute('d', pathOf(pts));
      });
    },
  });
}

/* ========== Interactive · crimp into stretch ========== */
function crimpWidget(root) {
  let geo, path, handle, X, raf = 0, dragging = false;
  const HALVES = 16, RELAX = 0.6;
  function draw() {
    const { a, cy, Lc } = geo;
    const A = M.amplitudeFor(Lc, X, HALVES);
    const pts = [];
    for (let i = 0; i <= 200; i++) { const x = X * i / 200; pts.push([a + x, cy + A * Math.sin(Math.PI * HALVES * x / X)]); }
    path.setAttribute('d', pathOf(pts));
    handle.setAttribute('cx', a + X);
    const ce = M.crimpElongation(X, geo.X0);
    handle.setAttribute('aria-valuenow', ce.toFixed(0));
    handle.setAttribute('aria-valuetext', `crimp elongation ${ce.toFixed(0)} percent`);
    out('ce', fmt(ce) + '%');
  }
  const out = (k, v) => { const e = root.querySelector(`[data-yx-o="${k}"]`); if (e) e.textContent = v; };
  function springBack() {
    cancelAnimationFrame(raf);
    if (RM.matches) { X = geo.X0; draw(); return; }
    let v = 0, last = performance.now();
    const step = now => {
      const dt = Math.min(0.04, (now - last) / 1000); last = now;
      v += (-(X - geo.X0) * 90 - v * 9) * dt; X += v * dt;
      X = Math.min(X, geo.Lc);
      draw();
      if (Math.abs(X - geo.X0) > 0.2 || Math.abs(v) > 1) raf = requestAnimationFrame(step); else { X = geo.X0; draw(); raf = 0; }
    };
    raf = requestAnimationFrame(step);
  }
  const set = x => { cancelAnimationFrame(raf); raf = 0; X = clamp(x, geo.X0, geo.Lc); draw(); };
  return widget(root, {
    name: 'crimp', animated: false,
    height: () => 150,
    build(st) {
      const g = s('g', null, st.svg);
      const a = 26, Lc = (st.W - a - 34);
      geo = { a, cy: 70, Lc, X0: Lc * RELAX };
      X = geo.X0;
      s('rect', { x: a - 12, y: 46, width: 10, height: 48, class: 'yx-anchor' }, g);
      s('line', { x1: a + geo.X0, x2: a + geo.X0, y1: 40, y2: 104, class: 'yx-guide' }, g);
      s('line', { x1: a + Lc, x2: a + Lc, y1: 40, y2: 104, class: 'yx-guide' }, g);
      text(g, a + geo.X0, 124, 'relaxed', 'yx-t', 'middle');
      text(g, a + Lc, 124, 'straight', 'yx-t', 'end');
      path = s('path', { class: 'yx-fil yx-fil--b yx-fil--thick' }, g);
      handle = s('circle', {
        r: 11, cy: 70, class: 'yx-handle', tabindex: 0, role: 'slider',
        'aria-label': 'Stretch the crimped filament', 'aria-valuemin': 0, 'aria-valuemax': Math.round((1 / RELAX - 1) * 100),
      }, g);
      out('cemax', fmt((1 / RELAX - 1) * 100) + '%');
      const toX = e => { const pt = st.svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; return pt.matrixTransform(st.svg.getScreenCTM().inverse()).x - a; };
      handle.addEventListener('pointerdown', e => { dragging = true; handle.setPointerCapture(e.pointerId); handle.classList.add('is-drag'); e.preventDefault(); });
      handle.addEventListener('pointermove', e => { if (dragging) set(toX(e)); });
      const end = () => { if (!dragging) return; dragging = false; handle.classList.remove('is-drag'); springBack(); };
      handle.addEventListener('pointerup', end); handle.addEventListener('pointercancel', end);
      handle.addEventListener('keydown', e => {
        const step = (geo.Lc - geo.X0) / 20;
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') set(X + step);
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') set(X - step);
        else if (e.key === 'End') set(geo.Lc);
        else if (e.key === 'Home' || e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') springBack();
        else return;
        e.preventDefault();
      });
      handle.addEventListener('blur', () => { if (X > geo.X0) springBack(); });
      draw();
    },
    frame() { if (geo) draw(); },
  });
}

/* ========== Animation 5 · overfeed into loops ========== */
function atyWidget(root) {
  let of = 0.45, pair = false, geo, airs = [], els = {}, loops = [];
  const R = M.rng(23);
  const CORE_OF = 0.15;
  const newLoop = x => ({ x, side: R() < 0.5 ? -1 : 1, k: 0.6 + R() * 0.8, tilt: (R() - 0.5) * 0.6 });
  function spacing() { const m = M.atyModel(of); return m.loopsPerUnit ? 30 / m.loopsPerUnit : Infinity; }
  function seed(st) { loops = []; const sp = spacing(); if (!isFinite(sp)) return; for (let x = geo.exit + 8; x < st.W + 30; x += sp * (0.7 + R() * 0.6)) loops.push(newLoop(x)); }
  function update(st) {
    const m = M.atyModel(of);
    st.out('of', fmt(of * 100) + '%');
    if (pair) {
      st.out('vin', `core ${fmt(M.ATY_OUT * (1 + CORE_OF))}, effect ${fmt(m.vIn)} m/min`);
      st.out('ratio', `core ${fmt(1 + CORE_OF, 2)} m, effect ${fmt(1 + of, 2)} m`);
    } else {
      st.out('vin', fmt(m.vIn) + ' m/min');
      st.out('ratio', fmt(1 + of, 2) + ' m');
    }
    st.out('vout', fmt(m.vOut) + ' m/min');
  }
  return widget(root, {
    name: 'aty', staticT: 0.5,
    height: () => 230,
    controls(st) {
      bindRange(root, 'of', st, v => { of = v / 100; update(st); if (st.built && !st.running) seed(st); });
      bindToggle(root, 'pair', st, on => { pair = on; update(st); });
    },
    build(st) {
      const g = s('g', null, st.svg);
      const cy = 108, W = st.W;
      const jx = W * 0.42, jw = W >= 560 ? 70 : 54;
      geo = { cy, feed: W * 0.1, deliver: W * 0.9, jx };
      els.slack = [s('path', { class: 'yx-fil yx-fil--a' }, g), s('path', { class: 'yx-fil yx-fil--plum' }, g)];
      const jet = drawJet(g, jx, cy, jw, 96, { chan: 30 });
      airs = jet.airs; geo.jin = jet.left; geo.exit = jet.right;
      els.core = s('path', { class: 'yx-fil yx-fil--thick' }, g);
      els.loopG = s('g', null, g);
      els.turb = s('path', { class: 'yx-fil yx-fil--b' }, g);
      els.rolls = [geo.feed, geo.deliver].map(x => {
        s('circle', { cx: x, cy: cy - 15, r: 13, class: 'yx-roll' }, g);
        s('circle', { cx: x, cy: cy + 15, r: 13, class: 'yx-roll' }, g);
        return { x, sp: s('line', { class: 'yx-roll-spoke' }, g) };
      });
      text(g, W < 560 ? 4 : geo.feed, st.H - 12, 'feed roll (fast)', 'yx-t yx-t--ink', W < 560 ? 'start' : 'middle');
      text(g, W < 560 ? W - 4 : geo.deliver, st.H - 12, 'delivery (slow)', 'yx-t yx-t--ink', W < 560 ? 'end' : 'middle');
      text(g, (geo.feed + geo.jin) / 2, 36, 'slack bunches up', 'yx-t', 'middle');
      els.labCore = text(g, W - 8, 16, '', 'yx-t', 'end');
      seed(st);
    },
    frame(st, dt) {
      const { cy, feed, jin, exit } = geo;
      const V = 40, sp = spacing();
      const m = M.atyModel(of);
      if (dt > 0) {
        for (const l of loops) l.x += V * dt;
        loops = loops.filter(l => l.x < st.W + 40);
        const first = loops.length ? Math.min(...loops.map(l => l.x)) : Infinity;
        if (isFinite(sp) && first - exit >= sp * (0.7 + R() * 0.6)) loops.push(newLoop(exit + 2));
      }
      if (!isFinite(sp)) loops = [];
      // slack before the jet: more overfeed, deeper waves
      const slackPath = (amp, ph, off) => {
        const pts = [];
        for (let x = feed + 14; x <= jin; x += 3) {
          const q = (x - feed - 14) / (jin - feed - 14);
          pts.push([x, cy + off + amp * Math.sin(q * Math.PI) * Math.sin(x * 0.22 - st.t * 6 + ph)]);
        }
        return pathOf(pts);
      };
      if (pair) {
        els.slack[0].setAttribute('d', slackPath(14 * CORE_OF, 0, -4));
        els.slack[1].setAttribute('d', slackPath(3 + 14 * of, 1.3, 4));
        els.slack[0].setAttribute('class', 'yx-fil yx-fil--b');
      } else {
        els.slack[0].setAttribute('d', slackPath(1 + 16 * of, 0, 0));
        els.slack[1].setAttribute('d', '');
        els.slack[0].setAttribute('class', 'yx-fil yx-fil--a');
      }
      const tpts = [];
      for (let x = jin; x <= exit; x += 2) tpts.push([x, cy + Math.sin(x * 0.5 + st.t * 14) * (2 + 10 * of) * Math.sin(Math.PI * (x - jin) / (exit - jin))]);
      els.turb.setAttribute('d', pathOf(tpts));
      els.core.setAttribute('d', `M${exit} ${cy}L${st.W} ${cy}`);
      els.core.setAttribute('class', 'yx-fil yx-fil--thick ' + (pair ? 'yx-fil--b' : 'yx-fil--a'));
      els.labCore.textContent = pair ? 'seafoam core, plum effect loops' : 'loops locked into the yarn';
      const size = 6 + 16 * m.loopSize;
      els.loopG.textContent = '';
      for (const l of loops) {
        const h = size * l.k * l.side, w = size * l.k * 0.55;
        const d = `M${(l.x - w * 0.4).toFixed(1)} ${cy}C${(l.x - w * 1.2 + h * l.tilt).toFixed(1)} ${(cy + h * 1.5).toFixed(1)} ${(l.x + w * 1.2 + h * l.tilt).toFixed(1)} ${(cy + h * 1.5).toFixed(1)} ${(l.x + w * 0.4).toFixed(1)} ${cy}`;
        s('path', { d, class: 'yx-fil ' + (pair ? 'yx-fil--plum' : 'yx-fil--b') }, els.loopG);
      }
      els.rolls.forEach((r, i) => {
        const a = st.t * (i ? 1.6 : 1.6 * (1 + of));
        r.sp.setAttribute('x1', r.x); r.sp.setAttribute('y1', cy - 15);
        r.sp.setAttribute('x2', r.x + Math.cos(a) * 10); r.sp.setAttribute('y2', cy - 15 + Math.sin(a) * 10);
      });
      flowAir(airs, st.t, 60);
    },
  });
}

/* ========== Animation 6 · air covering ========== */
function coverWidget(root) {
  let relaxed = false, geo, airs = [], els = {}, nips = [];
  const SP = 58, DRAFT = 3;
  return widget(root, {
    name: 'cover', staticT: 0.5,
    height: () => 210,
    controls(st) {
      st.rel = 0;
      bindToggle(root, 'relax', st, (on, b) => { relaxed = on; b.textContent = on ? 'Stretch again' : 'Release tension'; });
    },
    build(st) {
      const g = s('g', null, st.svg);
      const cy = 104, jx = st.W * (st.W >= 560 ? 0.24 : 0.28), jw = st.W >= 560 ? 66 : 52;
      els.sheathIn = s('path', { class: 'yx-fil yx-fil--b' }, g);
      els.coreIn = s('path', { d: `M0 ${cy}L${jx} ${cy}`, class: 'yx-fil yx-fil--plum yx-fil--thick' }, g);
      const jet = drawJet(g, jx, cy, jw, 92, { chan: 26 });
      airs = jet.airs;
      geo = { cy, exit: jet.right, jin: jet.left };
      els.sheathIn.setAttribute('d', `M0 ${cy - 16}C${jx * 0.6} ${cy - 16} ${jx * 0.8} ${cy} ${jet.left} ${cy}`);
      els.core = s('path', { class: 'yx-fil yx-fil--plum yx-fil--thick' }, g);
      els.sheath = s('path', { class: 'yx-fil yx-fil--b' }, g);
      els.nipG = s('g', null, g);
      text(g, 6, cy + 64, 'elastane core, stretched 3×', 'yx-t');
      text(g, 6, cy - 56, 'textured sheath', 'yx-t');
      els.lab = text(g, st.W - 6, st.H - 12, '', 'yx-t', 'end');
      nips = [];
      for (let x = geo.exit + SP / 2; x < st.W + SP; x += SP) nips.push({ x });
    },
    frame(st, dt) {
      st.approach('rel', relaxed ? 1 : 0, 3, dt);
      const { cy, exit } = geo;
      if (dt > 0 && !relaxed && st.rel < 0.02) {
        for (const n of nips) n.x += 36 * dt;
        nips = nips.filter(n => n.x < st.W + SP);
        const first = Math.min(...nips.map(n => n.x));
        if (first - exit >= SP) nips.unshift({ x: first - SP });
      }
      const f = 1 / lerp(1, DRAFT, st.rel);
      const xs = nips.map(n => exit + (n.x - exit) * f).sort((a, b) => a - b);
      const end = exit + (st.W - exit) * f;
      els.core.setAttribute('d', `M${exit} ${cy}L${end} ${cy}`);
      // the sheath: a fixed length per nip interval, buckled over a shorter span
      const pts = [[exit, cy]];
      let prev = exit, side = 1;
      for (const x of [...xs, end]) {
        const span = x - prev;
        if (span > 1) {
          const A = Math.min(30, M.amplitudeFor(span / f * 1.03, span, 1));
          for (let i = 1; i <= 16; i++) { const q = i / 16; pts.push([prev + span * q, cy - side * A * Math.sin(Math.PI * q)]); }
        }
        prev = x; side = -side;
      }
      els.sheath.setAttribute('d', pathOf(pts));
      els.nipG.textContent = '';
      xs.filter(x => x < st.W).forEach(x => s('circle', { cx: x, cy, r: 3.4, class: 'yx-pin' }, els.nipG));
      els.lab.textContent = st.rel > 0.5 ? 'relaxed: core back to 1/3, sheath bulges' : 'nips bind sheath to stretched core';
      flowAir(airs, relaxed ? 0 : st.t, 50);
    },
  });
}

/* ========== Animation 7 · differential shrinkage ========== */
function dsyWidget(root) {
  let heated = false, geo, fil = [];
  const SHRINK = 0.25, HALVES = 7;
  return widget(root, {
    name: 'dsy', staticT: 0,
    height: () => 190,
    controls(st) {
      st.h = 0;
      bindToggle(root, 'heat', st, (on, b) => { heated = on; b.textContent = on ? 'Before finishing' : 'Heat finish'; });
    },
    build(st) {
      const g = s('g', null, st.svg);
      geo = { cy: 92, x0: 26, x1: st.W - 26 };
      fil = Array.from({ length: 8 }, (_, i) => {
        const high = i % 2 === 0;
        const lane = (i - 3.5) * 5;
        return { high, lane, el: s('path', { class: 'yx-fil ' + (high ? 'yx-fil--indigo' : 'yx-fil--mint yx-fil--dash') }, g) };
      });
      st.lab = text(g, st.W / 2, st.H - 8, '', 'yx-t', 'middle');
      text(g, geo.x0, 22, 'solid: high-shrink    dashed: low-shrink', 'yx-t');
    },
    frame(st, dt) {
      st.approach('h', heated ? 1 : 0, 2.5, dt);
      const { cy, x0, x1 } = geo;
      const L0 = x1 - x0, span = L0 * (1 - SHRINK * st.h), a = (x0 + x1) / 2 - span / 2;
      fil.forEach((f, i) => {
        const pts = [];
        if (f.high) {
          const lane = f.lane * (1 - 0.6 * st.h);
          for (let k = 0; k <= 40; k++) pts.push([a + span * k / 40, cy + lane]);
        } else {
          const A = M.amplitudeFor(L0, span, HALVES);
          const side = f.lane < 0 ? -1 : 1;
          for (let k = 0; k <= 160; k++) {
            const q = k / 160;
            pts.push([a + span * q, cy + f.lane + side * (A + A * Math.sin(Math.PI * HALVES * q + i))]);
          }
        }
        f.el.setAttribute('d', pathOf(pts));
      });
      st.lab.textContent = st.h > 0.5 ? 'after heat: the dashed ones loop out' : 'before: all the same length';
    },
  });
}

/* ========== Interactive · the air calculator ========== */
function calcWidget(root) {
  const sel = root.querySelector('[data-yx-in="jet"]');
  const pIn = root.querySelector('[data-yx-in="p"]');
  const nIn = root.querySelector('[data-yx-in="threads"]');
  const saveB = root.querySelector('[data-yx-toggle="save"]');
  M.AIR_JETS.forEach((j, i) => {
    const o = document.createElement('option');
    o.value = i;
    o.textContent = `${fmt(j.d, 1)} mm, k = ${j.k.toFixed(3)} (${j.jet}, HEB p.${j.page})`;
    if (j.d === 1.1) o.selected = true;
    sel.appendChild(o);
  });
  const out = (k, v) => { const e = root.querySelector(`[data-yx-o="${k}"]`); if (e) e.textContent = v; };
  function update() {
    const j = M.AIR_JETS[+sel.value], p = +pIn.value;
    const n = Math.max(1, Math.min(5000, Math.round(+nIn.value || 1)));
    const r = M.airMachine(j.k, p, n);
    out('p', fmt(p, 1) + ' bar');
    out('thread', fmt(r.perThread, 2) + ' m³/h');
    out('machine', fmt(r.perHour) + ' m³/h');
    out('year', fmt(r.perYear / 1e6, 1) + ' million m³');
    const ref = M.AIR_JETS.find(x => x.d === 1.1);
    let note = `q = ${j.k.toFixed(3)} × (${fmt(p, 1)} + 1) = ${fmt(r.perThread, 2)} m³/h per thread. That is ${fmt(j.k / ref.k, 1)}× the air of a 1.1 mm channel at the same pressure.`;
    if (saveB.getAttribute('aria-pressed') === 'true') note += ` A 15% saving would spare ${fmt(r.perYear * 0.15 / 1e6, 1)} million m³ a year on this machine; 30% would spare ${fmt(r.perYear * 0.3 / 1e6, 1)} million.`;
    out('note', note);
  }
  sel.addEventListener('change', update);
  pIn.addEventListener('input', update);
  nIn.addEventListener('input', update);
  saveB.addEventListener('click', () => { saveB.setAttribute('aria-pressed', String(saveB.getAttribute('aria-pressed') !== 'true')); update(); });
  update();
  registry.calc = { update };
}

/* ========== the glossary tooltips ========== */
function glossary(scope) {
  const tip = document.createElement('div');
  tip.className = 'yx-tip'; tip.id = 'yx-tip'; tip.setAttribute('role', 'tooltip'); tip.hidden = true;
  document.body.appendChild(tip);
  let owner = null, pinned = false;
  function show(btn, pin) {
    const entry = document.getElementById('g-' + btn.dataset.g);
    if (!entry) return;
    if (owner && owner !== btn) owner.setAttribute('aria-expanded', 'false');
    owner = btn; pinned = !!pin;
    tip.innerHTML = '';
    const b = document.createElement('b'); b.textContent = entry.querySelector('dt').textContent;
    const d = document.createElement('span'); d.textContent = entry.querySelector('dd').textContent;
    tip.append(b, d);
    tip.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    btn.setAttribute('aria-describedby', 'yx-tip');
    const r = btn.getBoundingClientRect(), tr = tip.getBoundingClientRect();
    const left = clamp(r.left + window.scrollX, window.scrollX + 12, window.scrollX + document.documentElement.clientWidth - tr.width - 12);
    const below = r.bottom + tr.height + 12 < window.innerHeight;
    tip.style.left = left + 'px';
    tip.style.top = (below ? r.bottom + 8 : r.top - tr.height - 8) + window.scrollY + 'px';
  }
  function hide() {
    if (!owner) return;
    owner.setAttribute('aria-expanded', 'false');
    owner.removeAttribute('aria-describedby');
    owner = null; pinned = false; tip.hidden = true;
  }
  scope.querySelectorAll('.yx-g').forEach(btn => {
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', 'yx-tip');
    btn.addEventListener('mouseenter', () => { if (!pinned) show(btn, false); });
    btn.addEventListener('mouseleave', () => { if (!pinned) hide(); });
    btn.addEventListener('focus', () => show(btn, false));
    btn.addEventListener('blur', () => { if (!pinned) hide(); });
    btn.addEventListener('click', e => { e.stopPropagation(); if (owner === btn && pinned) hide(); else show(btn, true); });
  });
  document.addEventListener('click', e => { if (owner && !e.target.closest('.yx-g')) hide(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
  window.addEventListener('scroll', () => { if (owner && !pinned) hide(); }, { passive: true });
}

/* ---------- mount ---------- */
const section = document.getElementById('texturing');
if (section) {
  const mount = { map: mapWidget, jet: jetWidget, draw: drawWidget, interlace: interlaceWidget, tri: triWidget,
    falsetwist: falseTwistWidget, torque: torqueWidget, crimp: crimpWidget, aty: atyWidget, cover: coverWidget,
    dsy: dsyWidget, calc: calcWidget };
  section.querySelectorAll('[data-yx]').forEach(el => { const f = mount[el.dataset.yx]; if (f) f(el); });
  glossary(section);
}
