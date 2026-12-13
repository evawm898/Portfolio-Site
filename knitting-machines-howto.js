// ================================================================================================
// /knitting-machines · the how-to layer: §04 "One stitch, three ways to write it".
//
// One model, three drawings:
//   simulate(chart)  a stitch chart (rows of cell letters, row 0 = the first course knit) run
//                    needle by needle on a two-bed machine: which loops each needle holds on which
//                    bed, the carriage passes a row needs (automatic transfers, the knitting pass,
//                    transfers and racked moves after it), and every loop's place in the fabric.
//   passSvg()        one carriage pass in the needle notation of §07: back-bed needles the top row
//                    of dots, front-bed needles the bottom row; a knit is a closed loop round the
//                    dot, a tuck an open arc over it, a miss a yarn that passes it by; transfers and
//                    moves are arrows (Underwood §3, Spencer ch. 5).
//   swatchSvg()      the knitted result as a loop drawing, face or back, on the shared loop curve
//                    of textile-knit-loops.js (not forked: the curve is evaluated, then bent).
//
// Cell letters (generic; machine code numbers live only in the page's Notes):
//   K front knit · P back knit · T tuck · M miss · X knit, then transfer to the other bed ·
//   L / R knit, then move one needle left / right (across, rack, back).
// A knit on a needle whose loops sit on the other bed first has them transferred over: the
// "automatic transfer" of a front/back knit instruction. It is drawn as its own pass.
// ================================================================================================
import { COL, txt, f1, clamp, lerp, nextId } from './knitting-machines.js';
import { loopPoint, notchPath, toPath, crossings, SHAPE } from './textile-knit-loops.js';

export const ACTS = {
  K: { name: 'Front knit', short: 'front knit', bed: 'F', knit: true },
  P: { name: 'Back knit', short: 'back knit', bed: 'B', knit: true },
  T: { name: 'Tuck', short: 'tuck', bed: 'F', tuck: true },
  M: { name: 'Miss', short: 'miss' },
  X: { name: 'Transfer', short: 'knit, then transfer to the back', bed: 'F', knit: true, after: 'X' },
  L: { name: 'Move left', short: 'knit, then move one needle left', bed: 'F', knit: true, after: 'L' },
  R: { name: 'Move right', short: 'knit, then move one needle right', bed: 'F', knit: true, after: 'R' },
};
export const ORDER = ['K', 'P', 'T', 'M', 'X', 'L', 'R'];

// ------------------------------------------------------------------------------------------------
// THE SIMULATOR
// ------------------------------------------------------------------------------------------------
// options: auto (false = knit where the loops are, as codes 51/52 or a tube do); base = the cast-on row's
// beds: 'F' all front, 'match' each needle on the bed its first-row stitch uses, 'FB' both beds (a tube)
export function simulate(chart, { auto: autoXfer = true, base = 'F' } = {}) {
  const R = chart.length, n = chart[0].length;
  const F = Array.from({ length: n }, () => []), B = Array.from({ length: n }, () => []);
  const park = Array.from({ length: n }, () => []);          // loops parked on the back bed mid-move
  const loops = [], floats = [], courses = [], warn = [];
  let seq = 0;
  const add = l => { Object.assign(l, { id: loops.length, k: null, n1: l.n0, parents: l.parents || [], moved: 0 }); loops.push(l); return l.id; };
  const snap = () => ({ F: F.map(s => s.length), B: B.map((s, k) => s.length + park[k].length) });
  for (let k = 0; k < n; k++) {
    const beds = base === 'FB' ? ['F', 'B'] : [base === 'match' ? (ACTS[chart[0][k]].bed || 'F') : 'F'];
    for (const bed of beds) (bed === 'F' ? F : B)[k] = [add({ c: 0, n0: k, bed, kind: 'base' })];
  }
  for (let r = 0; r < R; r++) {
    const c = r + 1, dir = r % 2 ? -1 : 1;
    const row = chart[r].map((a, k) => {
      if ((a === 'L' && k === 0) || (a === 'R' && k === n - 1)) { warn.push({ r, k, msg: `Row ${r + 1}, needle ${k + 1}: there is no needle to move onto at the edge, so it only knits.` }); return 'K'; }
      return a;
    });
    const passes = [];
    // 1 · automatic transfers: a knitting needle gets back the loops that sit across the gap
    let pre = snap(); const auto = [];
    row.forEach((a, k) => {
      const A = ACTS[a]; if (!A.knit || !autoXfer) return;
      const mine = A.bed === 'F' ? F : B, other = A.bed === 'F' ? B : F;
      if (other[k].length) { auto.push({ k, from: A.bed === 'F' ? 'B' : 'F', dk: 0 }); mine[k].push(...other[k]); other[k] = []; }
    });
    if (auto.length) passes.push({ kind: 'xfer', auto: true, moves: auto, state: pre });
    // 2 · the knitting pass
    pre = snap();
    const used = row.map(a => a !== 'M'), first = used.indexOf(true), last = used.lastIndexOf(true);
    const order = [...Array(n).keys()]; if (dir < 0) order.reverse();
    for (const k of order) {
      const a = row[k], A = ACTS[a];
      if (A.knit) {
        const st = A.bed === 'F' ? F : B, held = st[k];
        if (held.length > 2) warn.push({ r, k, msg: `Row ${r + 1}, needle ${k + 1}: the new loop is pulled through ${held.length} loops at once. Two is safe; three may fail; more is likely to.` });
        const id = add({ c, n0: k, bed: A.bed, kind: 'knit', act: a, parents: [...held] });
        held.forEach(p => { loops[p].k = c; });
        st[k] = [id];
        if (!held.length) warn.push({ r, k, kind: 'empty', msg: `Row ${r + 1}, needle ${k + 1} was empty: its new loop hangs from nothing, so it starts a wale with an eyelet below it.` });
      } else if (A.tuck) {
        const id = add({ c, n0: k, bed: 'F', kind: 'tuck', act: a });
        F[k].push(id);
        if (F[k].length > 3) warn.push({ r, k, msg: `Row ${r + 1}, needle ${k + 1} now holds ${F[k].length} loops: too many tucks in a row and the hook can no longer clear them.` });
      } else if (first >= 0 && k > first && k < last) {
        floats.push({ c, k, side: B[k].length && !F[k].length ? 'face' : 'back' });
      }
    }
    if (first < 0) warn.push({ r, k: 0, msg: `Row ${r + 1} misses every needle: the yarn never meets a hook, so the row adds nothing.` });
    passes.push({ kind: 'knit', dir, row, state: snap(), pre });
    // 3 · transfers after the knit: X goes across and stays; L / R go across, the bed racks, they come back
    const up = []; row.forEach((a, k) => { if (ACTS[a].after) up.push({ k, a }); });
    if (up.length) {
      pre = snap();
      for (const m of up) {
        if (m.a === 'X') { B[m.k].push(...F[m.k]); F[m.k] = []; continue; }
        if (B[m.k].length) warn.push({ r, k: m.k, msg: `Row ${r + 1}, needle ${m.k + 1}: the back needle opposite already holds a loop. Moving through it would take that loop along too, unless the machine parks on sliders or knits half gauge.` });
        park[m.k] = F[m.k]; F[m.k] = [];
      }
      passes.push({ kind: 'xfer', moves: up.map(m => ({ k: m.k, from: 'F', dk: 0, a: m.a })), state: pre });
      for (const [a, d] of [['L', -1], ['R', 1]]) {
        const ms = up.filter(m => m.a === a); if (!ms.length) continue;
        pre = snap();
        passes.push({ kind: 'rack', rack: d, moves: ms.map(m => ({ k: m.k, from: 'B', dk: d })), state: pre });
        for (const m of ms) {
          const to = m.k + d;
          park[m.k].forEach(id => { loops[id].n1 = to; loops[id].moved = ++seq; });
          F[to].push(...park[m.k]); park[m.k] = [];
          if (F[to].length > 2) warn.push({ r, k: to, msg: `Row ${r + 1}: needle ${to + 1} now holds ${F[to].length} loops.` });
        }
      }
    }
    courses.push({ r, dir, row, passes, state: snap() });
  }
  return { n, R, loops, floats, courses, warn };
}

// ------------------------------------------------------------------------------------------------
// CHART GLYPHS (one example convention, after the ones Spencer and Underwood describe:
// × face, ○ reverse, a v for a tuck, a dash for a miss, an arrow for a transfer)
// ------------------------------------------------------------------------------------------------
export function glyph(a, cx, cy, s = 1, stroke = COL.ink2, w = 1.6) {
  const p = (d) => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const X = v => f1(cx + v * s), Y = v => f1(cy + v * s);
  switch (a) {
    case 'K': return p(`M${X(-5)},${Y(-5)} L${X(5)},${Y(5)} M${X(5)},${Y(-5)} L${X(-5)},${Y(5)}`);
    case 'P': return `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(5 * s)}" fill="none" stroke="${stroke}" stroke-width="${w}"/>`;
    case 'T': return p(`M${X(-5)},${Y(-5)} L${X(0)},${Y(5)} L${X(5)},${Y(-5)}`);
    case 'M': return p(`M${X(-6)},${Y(0)} H${X(6)}`);
    case 'X': return p(`M${X(0)},${Y(6)} V${Y(-6)} M${X(-4)},${Y(-2)} L${X(0)},${Y(-6)} L${X(4)},${Y(-2)}`);
    case 'L': return p(`M${X(5)},${Y(5)} L${X(-5)},${Y(-5)} M${X(-5)},${Y(1)} V${Y(-5)} H${X(1)}`);
    case 'R': return p(`M${X(-5)},${Y(5)} L${X(5)},${Y(-5)} M${X(5)},${Y(1)} V${Y(-5)} H${X(-1)}`);
  }
  return '';
}
export const glyphSvg = (a, stroke = COL.ink2) => `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">${glyph(a, 12, 12, 1, stroke)}</svg>`;

// a small chart: cells of size S, row 1 at the bottom, needle numbers under, carriage arrows right
export function chartSvg(chart, { S = 24, hi = null, rowHi = null } = {}) {
  const R = chart.length, n = chart[0].length, x0 = 24, y0 = 8;
  const w = x0 + n * S + 22, h = y0 + R * S + 20;
  let b = '';
  for (let r = 0; r < R; r++) {
    const y = y0 + (R - 1 - r) * S;
    if (rowHi === r) b += `<rect x="${x0 - 22}" y="${y}" width="${n * S + 44}" height="${S}" fill="${COL.raised}" opacity="0.55"/>`;
    for (let k = 0; k < n; k++) {
      const a = chart[r][k], x = x0 + k * S;
      b += `<rect x="${x}" y="${y}" width="${S}" height="${S}" fill="${a === 'P' ? COL.raised : 'none'}" stroke="${COL.line}" stroke-width="1"/>`;
      b += glyph(a, x + S / 2, y + S / 2, S / 24, hi && hi.r === r && hi.k === k ? COL.petrol : COL.ink2);
    }
    b += txt(x0 - 8, y + S / 2 + 3.5, String(r + 1), { anchor: 'end', size: 9, fill: rowHi === r ? COL.ink : COL.dim });
    const ax = x0 + n * S + 11, ay = y + S / 2, dir = r % 2 ? -1 : 1;
    b += `<path d="M${ax - 6 * dir},${ay} H${ax + 4 * dir}" stroke="${COL.dim}" stroke-width="1"/>` + arrowHead(ax + 6 * dir, ay, dir > 0 ? 0 : Math.PI, COL.dim, 3);
  }
  if (hi) b += `<rect x="${x0 + hi.k * S + 1}" y="${y0 + (R - 1 - hi.r) * S + 1}" width="${S - 2}" height="${S - 2}" fill="none" stroke="${COL.petrol}" stroke-width="2"/>`;
  for (let k = 0; k < n; k++) b += txt(x0 + k * S + S / 2, y0 + R * S + 13, String(k + 1), { anchor: 'middle', size: 9, fill: hi && hi.k === k ? COL.petrol : COL.dim });
  return { w, h, b };
}
const arrowHead = (x, y, a, c, sz = 4) => `<path d="M${f1(x + sz * Math.cos(a))},${f1(y + sz * Math.sin(a))} L${f1(x + sz * Math.cos(a + 2.5))},${f1(y + sz * Math.sin(a + 2.5))} L${f1(x + sz * Math.cos(a - 2.5))},${f1(y + sz * Math.sin(a - 2.5))} Z" fill="${c}"/>`;

// ------------------------------------------------------------------------------------------------
// PASS NOTATION (§07's geometry: X0 26, pitch 22, back row y 30, front row y 84)
// ------------------------------------------------------------------------------------------------
export const PN = { X0: 26, P: 22, BY: 30, FY: 84, H: 112 };
// the yarn round one needle, entering at x - 5·s (s = carriage direction): a knit wraps the dot and
// crosses itself at the base (a closed loop); a tuck arcs over the dot, open
export function stitchPath(kind, x, s, bed) {
  const { BY, FY } = PN, up = bed === 'B' ? 1 : -1, ny = bed === 'B' ? BY : FY, y = ny - 8 * up;
  if (kind === 'knit') return ` L${f1(x - 5 * s)},${y} C${f1(x + 3 * s)},${f1(y + 3 * up)} ${f1(x + 8 * s)},${f1(ny + 8 * up)} ${f1(x)},${f1(ny + 6.5 * up)} C${f1(x - 8 * s)},${f1(ny + 8 * up)} ${f1(x - 3 * s)},${f1(y + 3 * up)} ${f1(x + 5 * s)},${y}`;
  if (kind === 'tuck') return ` L${f1(x - 5 * s)},${y} C${f1(x - 6 * s)},${f1(ny + 8 * up)} ${f1(x + 6 * s)},${f1(ny + 8 * up)} ${f1(x + 5 * s)},${y}`;
  return '';
}
export function passSvg(p, n, { hi = null, yarn = COL.ink } = {}) {
  const { X0, P, BY, FY, H } = PN, X = k => X0 + k * P;
  const w = X(n - 1) + 40;
  const rack = p.kind === 'rack' ? p.rack : 0;
  const st = p.kind === 'knit' ? p.state : p.state;
  let b = txt(w - 4, BY + 3, 'B', { size: 8.5, anchor: 'end' }) + txt(w - 4, FY + 3, 'F', { size: 8.5, anchor: 'end' });
  const dot = (x, y, cnt, on) => {
    let s = `<circle cx="${f1(x)}" cy="${y}" r="3.4" fill="${cnt ? COL.raised : 'none'}" stroke="${cnt ? COL.ink2 : COL.faint}" stroke-width="1"${cnt ? '' : ' stroke-dasharray="1.5 1.5"'}/>`;
    if (cnt > 1) s += txt(x + 5.5, y === BY ? y + 12 : y - 6, '&times;' + cnt, { size: 7.5, fill: COL.ink });
    if (on) s += `<circle cx="${f1(x)}" cy="${y}" r="6.4" fill="none" stroke="${COL.petrol}" stroke-width="1.3"/>`;
    return s;
  };
  for (let k = 0; k < n; k++) b += dot(X(k) + rack * P, BY, st.B[k], hi === k) + dot(X(k), FY, st.F[k], hi === k);
  if (rack) b += txt(4, 12, `back bed racked ${rack < 0 ? '&larr;' : '&rarr;'} 1`, { size: 8, fill: COL.ink });
  if (p.kind === 'knit') {
    const lvl = a => ACTS[a].bed === 'B' ? BY - 8 : FY + 8;
    const order = [...Array(n).keys()]; if (p.dir < 0) order.reverse();
    const act = order.filter(k => p.row[k] !== 'M');
    if (act.length) {
      const s = p.dir, sx = s > 0 ? X(0) - 16 : X(n - 1) + 16, ex = s > 0 ? X(n - 1) + 18 : X(0) - 18;
      let d = `M${sx},${lvl(p.row[act[0]])}`;
      for (const k of act) { const a = p.row[k]; d += stitchPath(ACTS[a].tuck ? 'tuck' : 'knit', X(k), s, ACTS[a].bed); }
      const yl = lvl(p.row[act[act.length - 1]]);
      d += ` L${ex},${yl}`;
      b += `<path d="${d}" fill="none" stroke="${yarn}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>` + arrowHead(ex + 3 * s, yl, s > 0 ? 0 : Math.PI, yarn, 4);
    }
  } else {
    for (const m of p.moves) {
      const xa = X(m.k) + (m.from === 'B' ? rack * P : 0), xb = X(m.k + (m.dk || 0));
      const ya = m.from === 'F' ? FY - 6 : BY + 6, yb = m.from === 'F' ? BY + 7 : FY - 7;
      const c = hi === m.k ? COL.petrol : COL.ink2, a = Math.atan2(yb - ya, xb - xa);
      b += `<path d="M${f1(xa)},${ya} L${f1(xb - 3 * Math.cos(a))},${f1(yb - 3 * Math.sin(a))}" stroke="${c}" stroke-width="1.4"/>` + arrowHead(xb, yb, a, c, 3.6);
    }
  }
  return { w, h: H, b };
}
export function passLabel(p, i) {
  if (p.kind === 'knit') return `${i}&thinsp;&middot; knitting pass, ${p.dir > 0 ? 'left to right' : 'right to left'}`;
  if (p.kind === 'rack') return `${i}&thinsp;&middot; rack the back bed one needle ${p.rack < 0 ? 'left' : 'right'}, transfer back`;
  if (p.auto) return `${i}&thinsp;&middot; transfer first: loops cross to the bed that will knit them`;
  return `${i}&thinsp;&middot; transfer across the gap`;
}

// ------------------------------------------------------------------------------------------------
// THE SWATCH: one piece of yarn per loop (and per float), each bent from the shared loop curve so
// its feet stay where it was knit and its head goes where it was knocked over (held longer, it
// stretches; moved, it is displaced sideways). Over/under at every crossing:
//   · the jersey rule (the deeper piece by the curve's own z) decided by the NEWER loop, inverted
//     when the newer loop was knit on the back bed (it was pulled through from the other side);
//   · a float, and a tuck loop, lie between the beds: behind front-bed loops, in front of
//     back-bed ones;
//   · of two loops knit in the same course, the one moved onto the other lies over it.
// The back view mirrors the drawing and inverts every crossing.
// ------------------------------------------------------------------------------------------------
const TUCK_SHAPE = { neck: 0.06, squeeze: 0 };
export function swatchSvg(sim, { W = 34, C = 28, sw = 3.4, halo = 1.4, back = false, mirror = back, hi = null, dimBase = true, prefix = nextId('kh') } = {}) {
  const { n, R } = sim, L = 1.75 * C, padX = W * 0.75;
  const width = n * W + 2 * padX, top = 12;
  const yBase = top + R * C + L / 2, height = yBase + L / 2 + 12;
  const X = k => padX + W / 2 + k * W, Y = c => yBase - c * C;
  const pieces = [];
  const S = 32;
  for (const l of sim.loops) {
    const kk = l.k == null ? R + 1 : l.k;
    const yf = Y(l.c) + L / 2, yh = Y(kk - 1) - L / 2;
    const shape = l.kind === 'tuck' ? TUCK_SHAPE : SHAPE, Wl = l.kind === 'tuck' ? W * 0.98 : W;
    const pts = [];
    for (let i = 0; i <= S; i++) {
      const u = i / S, q = loopPoint(u, 0, 0, Wl, 1, shape), h = (1 - Math.cos(2 * Math.PI * u)) / 2;
      pts.push({ x: lerp(X(l.n0), X(l.n1), h) + q.x, y: lerp(yf, yh, h), z: q.z });
    }
    pieces.push({ pts, loop: l, c: l.c, bed: l.bed, tuck: l.kind === 'tuck', base: l.kind === 'base', key: `${l.c}:${l.n0}` });
  }
  for (const fl of sim.floats) {
    const y = Y(fl.c) + L / 2, pts = [];
    for (let i = 0; i <= 8; i++) pts.push({ x: X(fl.k) - W / 2 + (W * i) / 8, y: y - 1.2 * Math.sin(Math.PI * i / 8), z: 0 });
    pieces.push({ pts, float: fl, c: fl.c, side: fl.side, key: `${fl.c}:${fl.k}` });
  }
  // true when piece a lies in front of piece b (face view) at a crossing with depths za, zb
  const front = (a, b, za, zb) => {
    if (a.float || b.float) {                          // a float runs between the beds
      if (a.float && b.float) return a.c < b.c;
      const o = a.float ? b : a, fFront = o.bed === 'B';
      return a.float ? fFront : !fFront;
    }
    if (a.tuck || b.tuck) {                            // so does a tuck loop, pulled up the wale
      if (a.tuck && b.tuck) return a.c < b.c;
      const o = a.tuck ? b : a, tFront = o.bed === 'B';
      return a.tuck ? tFront : !tFront;
    }
    if (a.c === b.c) return (a.loop.moved || 0) > (b.loop.moved || 0);
    const newer = a.c > b.c ? a : b;
    let f = (newer === a ? za >= zb : zb >= za);
    if (newer.bed === 'B') f = !f;
    return newer === a ? f : !f;
  };
  const bbox = pts => pts.reduce((m, p) => ({ x0: Math.min(m.x0, p.x), x1: Math.max(m.x1, p.x), y0: Math.min(m.y0, p.y), y1: Math.max(m.y1, p.y) }), { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 });
  pieces.forEach(p => { p.bb = bbox(p.pts); p.notches = []; });
  const nearEnd = (p, s) => s < 0.7 || s > p.pts.length - 1.7;
  for (let i = 0; i < pieces.length; i++) for (let j = i + 1; j < pieces.length; j++) {
    const a = pieces[i], b = pieces[j];
    if (a.bb.x1 < b.bb.x0 || b.bb.x1 < a.bb.x0 || a.bb.y1 < b.bb.y0 || b.bb.y1 < a.bb.y0) continue;
    for (const x of crossings([a.pts, b.pts])) {
      const sa = x.ia + x.ta, sb = x.ib + x.tb;
      if (nearEnd(a, sa) && nearEnd(b, sb)) continue;                 // yarn joining yarn: not a crossing
      let aF = front(a, b, x.za, x.zb); if (back) aF = !aF;
      if (aF) b.notches.push(notchPath(a.pts, sa, sw / 2 + halo));
      else a.notches.push(notchPath(b.pts, sb, sw / 2 + halo));
    }
  }
  const box = `x="-10" y="-10" width="${f1(width + 20)}" height="${f1(height + 20)}"`;
  let defs = '', body = '';
  pieces.forEach((p, i) => {
    const id = `${prefix}-${i}`;
    if (p.notches.length) defs += `<mask id="${id}" maskUnits="userSpaceOnUse" ${box}><rect ${box} fill="#fff"/><g fill="none" stroke="#000" stroke-width="${f1(sw + 2 * halo)}" stroke-linecap="round">${p.notches.map(d => `<path d="${d}"/>`).join('')}</g></mask>`;
    const on = hi && hi.c === p.c && (p.loop ? p.loop.n0 === hi.k : p.float.k === hi.k);
    const col = on ? COL.petrol : p.base && dimBase ? COL.dim : COL.ink2;
    body += `<path class="km-sw-p${on ? ' is-hi' : ''}" data-key="${p.key}" d="${toPath(p.pts)}" stroke="${col}"${p.notches.length ? ` mask="url(#${id})"` : ''}/>`;
  });
  // the highlighted piece again, thin and dotted on top, so its hidden stretches still read
  const ghost = pieces.filter(p => hi && hi.c === p.c && (p.loop ? p.loop.n0 === hi.k : p.float.k === hi.k)).map(p => `<path d="${toPath(p.pts)}" stroke="${COL.petrol}" stroke-width="1.3" stroke-dasharray="2 2.6"/>`).join('');
  const g = `<g fill="none" stroke-width="${sw}" stroke-linecap="round"${mirror ? ` transform="translate(${f1(width)},0) scale(-1,1)"` : ''}>${body}${ghost}</g>`;
  return { w: f1(width), h: f1(height), b: `<defs>${defs}</defs>${g}`, X, Y, L };
}

// ------------------------------------------------------------------------------------------------
// MOUNTS
// ------------------------------------------------------------------------------------------------
const setSvg = (svg, r, label) => { svg.setAttribute('viewBox', `0 0 ${r.w} ${r.h}`); svg.innerHTML = r.b; if (label) svg.setAttribute('aria-label', label); };
const passFigs = (box, sim, r, hi) => {
  const c = sim.courses[r];
  box.innerHTML = c.passes.map((p, i) => {
    const s = passSvg(p, sim.n, { hi });
    return `<figure class="km-pass"><svg viewBox="0 0 ${s.w} ${s.h}" role="img" aria-label="${passAria(p, sim.n)}">${s.b}</svg><figcaption>${passLabel(p, i + 1)}</figcaption></figure>`;
  }).join('');
};
function passAria(p, n) {
  if (p.kind === 'knit') {
    const parts = []; const order = [...Array(n).keys()]; if (p.dir < 0) order.reverse();
    for (const k of order) parts.push(`needle ${k + 1} ${ACTS[p.row[k]].short.replace(/^knit, then.*/, 'front knit')}`);
    return `Knitting pass, ${p.dir > 0 ? 'left to right' : 'right to left'}: ${parts.join(', ')}.`;
  }
  const ms = p.moves.map(m => `needle ${m.k + 1}${m.dk ? ` to front needle ${m.k + 1 + m.dk}` : ''}`).join(', ');
  return p.kind === 'rack' ? `The back bed racks one needle ${p.rack < 0 ? 'left' : 'right'}; loops go back down: ${ms}.` : `Transfer pass: ${ms}, across the gap.`;
}

// The triptych: one action, its chart cell, its passes, its fabric.
export const TRIPTYCH = {
  K: { chart: ['KKKKK', 'KKKKK', 'KKKKK'], focus: { r: 1, k: 2 } },
  P: { chart: ['KKKKK', 'KKPKK', 'KKKKK'], focus: { r: 1, k: 2 } },
  T: { chart: ['KKKKK', 'KKTKK', 'KKKKK'], focus: { r: 1, k: 2 } },
  M: { chart: ['KKKKK', 'KKMKK', 'KKKKK'], focus: { r: 1, k: 2 } },
  X: { chart: ['KKKKK', 'KKXKK', 'KKPKK'], focus: { r: 1, k: 2 } },
  L: { chart: ['KKKKK', 'KKLKK', 'KKKKK'], focus: { r: 1, k: 2 } },
  R: { chart: ['KKKKK', 'KKRKK', 'KKKKK'], focus: { r: 1, k: 2 } },
};
const rows = a => a.map(s => s.split(''));

function mountNotation(root, reg) {
  const el = root.querySelector('[data-km="notation"]'); if (!el) return;
  const tabs = [...el.querySelectorAll('[role="tab"]')];
  const chart = el.querySelector('[data-nt-chart]'), passes = el.querySelector('[data-nt-passes]'), fab = el.querySelector('[data-nt-fab]');
  const says = [...el.querySelectorAll('[data-nt-say]')];
  const sideBtns = [...el.querySelectorAll('[data-nt-side]')];
  let act = 'K', back = false;
  tabs.forEach(t => { t.querySelector('.km-tab__g').innerHTML = glyphSvg(t.dataset.act, 'currentColor'); });
  const render = () => {
    const T = TRIPTYCH[act], ch = rows(T.chart), sim = simulate(ch), f = T.focus;
    setSvg(chart, chartSvg(ch, { S: 28, hi: f, rowHi: f.r }));
    passFigs(passes, sim, f.r, f.k);
    setSvg(fab, swatchSvg(sim, { W: 36, C: 30, sw: 3.6, back, hi: { c: f.r + 1, k: f.k } }));
    tabs.forEach(t => { const on = t.dataset.act === act; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; });
    says.forEach(s => { s.hidden = s.dataset.ntSay !== act; });
    sideBtns.forEach(b => b.setAttribute('aria-pressed', String((b.dataset.ntSide === 'back') === back)));
    fab.setAttribute('aria-label', `${back ? 'The back' : 'The face'} of a five-wale swatch, three rows over one cast-on row, with the ${ACTS[act].name.toLowerCase()} loop of row 2, wale 3 drawn in petrol.`);
    reg.state = { act, back, passes: sim.courses[f.r].passes.length, warn: sim.warn.length };
  };
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => { act = t.dataset.act; render(); });
    t.addEventListener('keydown', e => {
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return;
      e.preventDefault(); const nt = tabs[(i + d + tabs.length) % tabs.length]; act = nt.dataset.act; render(); nt.focus();
    });
  });
  sideBtns.forEach(b => b.addEventListener('click', () => { back = b.dataset.ntSide === 'back'; render(); }));
  reg.select = a => { act = a; render(); };
  render();
}

// The interactive 8 × 6 chart.
export const PRESETS = {
  jersey: { name: 'Jersey', rows: ['KKKKKKKK', 'KKKKKKKK', 'KKKKKKKK', 'KKKKKKKK', 'KKKKKKKK', 'KKKKKKKK'] },
  rib: { name: '1×1 rib', rows: ['KPKPKPKP', 'KPKPKPKP', 'KPKPKPKP', 'KPKPKPKP', 'KPKPKPKP', 'KPKPKPKP'] },
  garter: { name: 'Garter (links-links)', rows: ['KKKKKKKK', 'PPPPPPPP', 'KKKKKKKK', 'PPPPPPPP', 'KKKKKKKK', 'PPPPPPPP'] },
  seed: { name: 'Seed', rows: ['KPKPKPKP', 'PKPKPKPK', 'KPKPKPKP', 'PKPKPKPK', 'KPKPKPKP', 'PKPKPKPK'] },
  tuck: { name: 'Tucks', rows: ['KKKKKKKK', 'KTKKKTKK', 'KKKKKKKK', 'KKKTKKKT', 'KKKKKKKK', 'KKKKKKKK'] },
  floats: { name: 'Floats', rows: ['KKKKKKKK', 'KMMKKMMK', 'KKKKKKKK', 'KKKMMKKK', 'KKKKKKKK', 'KKKKKKKK'] },
  eyelet: { name: 'Eyelets (moves)', rows: ['KKKKKKKK', 'KKKKKKKK', 'KLKKKKRK', 'KKKKKKKK', 'KKKKKKKK', 'KKKKKKKK'] },
  cable: { name: 'A crossing (moves)', rows: ['KKKKKKKK', 'KKKKKKKK', 'KKKRLKKK', 'KKKKKKKK', 'KKKKKKKK', 'KKKKKKKK'] },
};
function mountMiniChart(root, reg) {
  const el = root.querySelector('[data-km="minichart"]'); if (!el) return;
  const N = 8, RR = 6;
  const grid = el.querySelector('[data-mc-grid]'), passes = el.querySelector('[data-mc-passes]'), fab = el.querySelector('[data-mc-fab]');
  const rowOut = el.querySelector('[data-mc-row]'), warnOut = el.querySelector('[data-mc-warn]'), sumOut = el.querySelector('[data-mc-sum]');
  const tools = [...el.querySelectorAll('[data-mc-tool]')], preset = el.querySelector('[data-mc-preset]');
  const sideBtns = [...el.querySelectorAll('[data-mc-side]')];
  let ch = rows(PRESETS.tuck.rows), tool = 'T', back = false, cur = { r: 1, k: 1 }, peek = null;
  tools.forEach(t => { t.querySelector('.km-tab__g').innerHTML = glyphSvg(t.dataset.mcTool, 'currentColor'); });
  // the grid: row 6 at the top, as the chart reads (bottom up)
  let html = '';
  for (let r = RR - 1; r >= 0; r--) {
    html += `<div class="km-mc__row" role="row"><span class="km-mc__rn" role="rowheader">${r + 1}</span>`;
    for (let k = 0; k < N; k++) html += `<button type="button" class="km-mc__cell" role="gridcell" data-r="${r}" data-k="${k}" tabindex="-1"></button>`;
    html += `<span class="km-mc__dir" aria-hidden="true">${r % 2 ? '&larr;' : '&rarr;'}</span></div>`;
  }
  html += `<div class="km-mc__row km-mc__foot" aria-hidden="true"><span class="km-mc__rn"></span>${Array.from({ length: N }, (_, k) => `<span class="km-mc__nn">${k + 1}</span>`).join('')}<span class="km-mc__dir"></span></div>`;
  grid.innerHTML = html;
  const cells = [...grid.querySelectorAll('.km-mc__cell')];
  const cellAt = (r, k) => cells.find(c => +c.dataset.r === r && +c.dataset.k === k);
  let sim = null;
  const render = () => {
    sim = simulate(ch);
    const f = peek || cur;
    cells.forEach(c => {
      const r = +c.dataset.r, k = +c.dataset.k, a = ch[r][k], on = r === cur.r && k === cur.k;
      c.innerHTML = glyphSvg(a, r === f.r && k === f.k ? COL.petrol : 'currentColor');
      c.dataset.act = a;
      c.classList.toggle('is-cur', on); c.classList.toggle('is-row', r === f.r);
      c.setAttribute('aria-label', `Row ${r + 1}, needle ${k + 1}: ${ACTS[a].name.toLowerCase()}`);
      c.tabIndex = on ? 0 : -1;
    });
    passFigs(passes, sim, f.r, f.k);
    rowOut.textContent = `Row ${f.r + 1}`;
    setSvg(fab, swatchSvg(sim, { W: 34, C: 28, back, hi: { c: f.r + 1, k: f.k } }),
      `${back ? 'The back' : 'The face'} of the swatch the chart knits: eight wales, six rows over a cast-on row. Row ${f.r + 1}, needle ${f.k + 1} is drawn in petrol.`);
    const nPass = sim.courses.reduce((s, c) => s + c.passes.length, 0);
    sumOut.textContent = `${RR} rows of chart, ${nPass} carriage passes.`;
    const ws = sim.warn.filter((w, i, a) => a.findIndex(v => v.msg === w.msg) === i);
    warnOut.innerHTML = ws.map(w => `<li>${w.msg}</li>`).join('');
    tools.forEach(t => t.setAttribute('aria-checked', String(t.dataset.mcTool === tool)));
    sideBtns.forEach(b => b.setAttribute('aria-pressed', String((b.dataset.mcSide === 'back') === back)));
    reg.state = { chart: ch.map(r => r.join('')), cur: { ...cur }, passes: nPass, warn: ws.length, back, tool, loops: sim.loops.length, floats: sim.floats.length };
  };
  const paint = (r, k, a = tool) => { ch[r][k] = a; preset.value = ''; cur = { r, k }; render(); };
  cells.forEach(c => {
    const r = +c.dataset.r, k = +c.dataset.k;
    c.addEventListener('click', () => paint(r, k));
    c.addEventListener('pointerenter', () => { if (peek && peek.r === r && peek.k === k) return; peek = { r, k }; render(); });
    c.addEventListener('pointerleave', () => { peek = null; render(); });
    c.addEventListener('focus', () => { if (cur.r !== r || cur.k !== k) { cur = { r, k }; render(); } });
    c.addEventListener('keydown', e => {
      const mv = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [1, 0], ArrowDown: [-1, 0] }[e.key];
      if (mv) { e.preventDefault(); const nr = clamp(r + mv[0], 0, RR - 1), nk = clamp(k + mv[1], 0, N - 1); cur = { r: nr, k: nk }; peek = null; render(); cellAt(nr, nk).focus(); return; }
      const key = e.key.toUpperCase();
      if (ACTS[key] && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); tool = key; paint(r, k, key); cellAt(r, k).focus(); }
    });
  });
  tools.forEach((t, i) => {
    t.addEventListener('click', () => { tool = t.dataset.mcTool; render(); });
    t.addEventListener('keydown', e => {
      const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0; if (!d) return;
      e.preventDefault(); const nt = tools[(i + d + tools.length) % tools.length]; tool = nt.dataset.mcTool; render(); nt.focus();
    });
  });
  preset.addEventListener('change', () => { const p = PRESETS[preset.value]; if (!p) return; ch = rows(p.rows); render(); });
  sideBtns.forEach(b => b.addEventListener('click', () => { back = b.dataset.mcSide === 'back'; render(); }));
  reg.paint = (r, k, a) => paint(r, k, a);
  reg.load = name => { preset.value = name; ch = rows(PRESETS[name].rows); render(); };
  reg.sim = () => sim;
  preset.value = 'tuck';
  render();
}


// §05 · which bed, in what order: five structures, each its passes and its fabric, face and back
export const BED_ORDER = {
  jersey: { rows: ['KKKKKK', 'KKKKKK', 'KKKKKK', 'KKKKKK'], show: [0], base: 'match' },
  reverse: { rows: ['PPPPPP', 'PPPPPP', 'PPPPPP', 'PPPPPP'], show: [0], base: 'match' },
  rib: { rows: ['KPKPKP', 'KPKPKP', 'KPKPKP', 'KPKPKP'], show: [0], base: 'match' },
  tube: { rows: ['KKKKKK', 'PPPPPP', 'KKKKKK', 'PPPPPP'], show: [0, 1], base: 'FB', auto: false, layers: true },
  garter: { rows: ['KKKKKK', 'PPPPPP', 'KKKKKK', 'PPPPPP'], show: [1], base: 'match' },
};
function mountBedOrder(root, reg) {
  const el = root.querySelector('[data-km="bedorder"]'); if (!el) return;
  reg.rows = {};
  el.querySelectorAll('[data-bo]').forEach(row => {
    const key = row.dataset.bo, D = BED_ORDER[key], ch = rows(D.rows);
    const sim = simulate(ch, { base: D.base, auto: D.auto !== false });
    const box = row.querySelector('[data-bo-pass]');
    let i = 0;
    box.innerHTML = D.show.map(r => sim.courses[r].passes.map(p => {
      const s = passSvg(p, sim.n);
      return `<figure class="km-pass"><svg viewBox="0 0 ${s.w} ${s.h}" role="img" aria-label="${passAria(p, sim.n)}">${s.b}</svg><figcaption>${passLabel(p, ++i)}</figcaption></figure>`;
    }).join('')).join('');
    // a tube is two separate jersey layers: its outside is a face on both sides, its inside the bumps
    const fabSim = D.layers ? simulate(rows(BED_ORDER.jersey.rows), { base: 'match' }) : sim;
    const o = { W: 28, C: 23, sw: 3, halo: 1.3 };
    setSvg(row.querySelector('[data-bo-face]'), swatchSvg(fabSim, o));
    setSvg(row.querySelector('[data-bo-back]'), D.layers ? swatchSvg(fabSim, { ...o, mirror: true }) : swatchSvg(fabSim, { ...o, back: true }));
    reg.rows[key] = { passes: i, loops: sim.loops.length, transfers: sim.courses.reduce((a, c) => a + c.passes.filter(p => p.kind !== 'knit').length, 0) };
  });
}

export function mountHowto(root = document) {
  const reg = { notation: {}, minichart: {}, bedorder: {} };
  mountNotation(root, reg.notation);
  mountBedOrder(root, reg.bedorder);
  mountMiniChart(root, reg.minichart);
  return reg;
}
