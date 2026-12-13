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
import { COL, YARNS, txt, dashAttr, f1, clamp, lerp, ease, seg, nextId, makePlayer, registry, bindPlay, load3D, reveal3D } from './knitting-machines.js';
import { loopPoint, notchPath, toPath, crossings, SHAPE } from './textile-knit-loops.js';

export const ACTS = {
  K: { name: 'Front knit', short: 'front knit', bed: 'F', knit: true },
  P: { name: 'Back knit', short: 'back knit', bed: 'B', knit: true },
  T: { name: 'Tuck', short: 'tuck', bed: 'F', tuck: true },
  M: { name: 'Miss', short: 'miss' },
  X: { name: 'Transfer', short: 'knit, then transfer to the back', bed: 'F', knit: true, after: 'X' },
  L: { name: 'Move left', short: 'knit, then move one needle left', bed: 'F', knit: true, after: 'L' },
  R: { name: 'Move right', short: 'knit, then move one needle right', bed: 'F', knit: true, after: 'R' },
  // (§13 only, not in the §04 picker) S split: knit, and hand the old loop to the back needle opposite in the
  // same move; it is then racked one needle right and transferred down. Q a kickback knit: an ordinary knit,
  // made against the pass's direction (drawn so; the model is the same)
  S: { name: 'Split', short: 'split: knit a new loop and hand the old one across', bed: 'F', knit: true, split: true, after: 'R' },
  Q: { name: 'Kickback knit', short: 'kickback: knit against the direction of the pass', bed: 'F', knit: true, kick: true },
  // (§13 only) U front miss, W back miss: a miss that first moves the needle's loops to the opposite bed, so the
  // float lies on the chosen side of them (MIT's account of one maker's front/back miss codes)
  U: { name: 'Front miss', short: 'front miss: loops moved to the back bed, the float passes in front', miss: 'front' },
  W: { name: 'Back miss', short: 'back miss: loops moved to the front bed, the float passes behind', miss: 'back' },
};
export const ORDER = ['K', 'P', 'T', 'M', 'X', 'L', 'R'];

// ------------------------------------------------------------------------------------------------
// THE SIMULATOR
// ------------------------------------------------------------------------------------------------
// options: auto (false = knit where the loops are, as codes 51/52 or a tube do); base = the cast-on row's
// beds: 'F' all front, 'match' each needle on the bed its first-row stitch uses, 'FB' both beds (a tube)
export function simulate(chart, { auto: autoXfer = true, base = 'F', empty = [] } = {}) {
  const R = chart.length, n = chart[0].length;
  const F = Array.from({ length: n }, () => []), B = Array.from({ length: n }, () => []);
  const park = Array.from({ length: n }, () => []);          // loops parked on the back bed mid-move
  const loops = [], floats = [], courses = [], warn = [];
  let seq = 0;
  const add = l => { Object.assign(l, { id: loops.length, k: null, n1: l.n0, parents: l.parents || [], moved: 0 }); loops.push(l); return l.id; };
  const snap = () => ({ F: F.map(s => s.length), B: B.map((s, k) => s.length + park[k].length) });
  for (let k = 0; k < n; k++) {
    if (empty.includes(k)) continue;                       // (a needle left empty at the start: §13's increases)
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
    let pre = snap(); const auto = []; let byMiss = false; const lifted = new Set();
    row.forEach((a, k) => {
      const A = ACTS[a];
      if (A.miss && autoXfer) {                            // a front miss sends the loops back, a back miss forward
        const from = A.miss === 'front' ? F : B, to = A.miss === 'front' ? B : F;
        if (from[k].length) { byMiss = true; if (A.miss === 'front') lifted.add(k); auto.push({ k, from: A.miss === 'front' ? 'F' : 'B', dk: 0 }); to[k].push(...from[k]); from[k] = []; }
        return;
      }
      if (!A.knit || !autoXfer) return;
      const mine = A.bed === 'F' ? F : B, other = A.bed === 'F' ? B : F;
      if (other[k].length) { auto.push({ k, from: A.bed === 'F' ? 'B' : 'F', dk: 0 }); mine[k].push(...other[k]); other[k] = []; }
    });
    if (auto.length) passes.push({ kind: 'xfer', auto: true, miss: byMiss, moves: auto, state: pre });
    // 2 · the knitting pass
    pre = snap();
    const used = row.map(a => !!(ACTS[a].knit || ACTS[a].tuck)), first = used.indexOf(true), last = used.lastIndexOf(true);
    const order = [...Array(n).keys()]; if (dir < 0) order.reverse();
    for (const k of order) {
      const a = row[k], A = ACTS[a];
      if (A.knit) {
        const st = A.bed === 'F' ? F : B, held = st[k];
        if (held.length > 2) warn.push({ r, k, msg: `Row ${r + 1}, needle ${k + 1}: the new loop is pulled through ${held.length} loops at once. Two is safe; three may fail; more is likely to.` });
        const id = add({ c, n0: k, bed: A.bed, kind: 'knit', act: a, parents: [...held] });
        // (a split does not knock its old loops over: they go across to the back needle, held there)
        if (A.split) park[k] = held; else held.forEach(p => { loops[p].k = c; });
        st[k] = [id];
        if (!held.length) warn.push({ r, k, kind: 'empty', msg: `Row ${r + 1}, needle ${k + 1} was empty: its new loop hangs from nothing, so it starts a wale with an eyelet below it.` });
      } else if (A.tuck) {
        const id = add({ c, n0: k, bed: 'F', kind: 'tuck', act: a });
        F[k].push(id);
        if (F[k].length > 3) warn.push({ r, k, msg: `Row ${r + 1}, needle ${k + 1} now holds ${F[k].length} loops: too many tucks in a row and the hook can no longer clear them.` });
      } else if (first >= 0 && k > first && k < last) {
        floats.push({ c, k, side: B[k].length && !F[k].length ? 'face' : 'back', lift: lifted.has(k) });
      }
    }
    if (first < 0) warn.push({ r, k: 0, msg: `Row ${r + 1} misses every needle: the yarn never meets a hook, so the row adds nothing.` });
    passes.push({ kind: 'knit', dir, row, state: snap(), pre });
    // 3 · transfers after the knit: X goes across and stays; L / R go across, the bed racks, they come back
    const up = []; row.forEach((a, k) => { if (ACTS[a].after) up.push({ k, a }); });
    if (up.length) {
      pre = snap();
      for (const m of up) {
        if (m.a === 'S') continue;                         // (already across: the split handed it over)
        if (m.a === 'X') { B[m.k].push(...F[m.k]); F[m.k] = []; continue; }
        if (B[m.k].length) warn.push({ r, k: m.k, msg: `Row ${r + 1}, needle ${m.k + 1}: the back needle opposite already holds a loop. Moving through it would take that loop along too, unless the machine parks on sliders or knits half gauge.` });
        park[m.k] = F[m.k]; F[m.k] = [];
      }
      const xf = up.filter(m => m.a !== 'S');
      if (xf.length) passes.push({ kind: 'xfer', moves: xf.map(m => ({ k: m.k, from: 'F', dk: 0, a: m.a })), state: pre });
      for (const [a, d] of [['L', -1], ['R', 1]]) {
        const ms = up.filter(m => ACTS[m.a].after === a); if (!ms.length) continue;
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
// (X0 and the right margin leave room for a back bed racked one needle either way, clear of the box and the B label)
export const PN = { X0: 34, P: 22, BY: 30, FY: 84, H: 112 };
// the yarn round one needle, entering at x - 5·s (s = carriage direction): a knit wraps the dot and
// crosses itself at the base (a closed loop); a tuck arcs over the dot, open
export function stitchPath(kind, x, s, bed) {
  const { BY, FY } = PN, up = bed === 'B' ? 1 : -1, ny = bed === 'B' ? BY : FY, y = ny - 8 * up;
  if (kind === 'knit') return ` L${f1(x - 5 * s)},${y} C${f1(x + 3 * s)},${f1(y + 3 * up)} ${f1(x + 8 * s)},${f1(ny + 8 * up)} ${f1(x)},${f1(ny + 6.5 * up)} C${f1(x - 8 * s)},${f1(ny + 8 * up)} ${f1(x - 3 * s)},${f1(y + 3 * up)} ${f1(x + 5 * s)},${y}`;
  if (kind === 'tuck') return ` L${f1(x - 5 * s)},${y} C${f1(x - 6 * s)},${f1(ny + 8 * up)} ${f1(x + 6 * s)},${f1(ny + 8 * up)} ${f1(x + 5 * s)},${y}`;
  return '';
}
// (t, 0..1, animates the pass for §13: the yarn is laid along its path, a transferred loop travels along
// its arrow, a racking bed slides first; null draws the finished pass)
export function passSvg(p, n, { hi = null, yarn = COL.ink, t = null } = {}) {
  const { X0, P, BY, FY, H } = PN, X = k => X0 + k * P;
  const w = X(n - 1) + 48;
  const anim = t != null, tr = anim ? ease(seg(t, 0, 0.45)) : 1, tm = anim ? (p.kind === 'rack' ? ease(seg(t, 0.5, 1)) : ease(t)) : 1;
  const rack = p.kind === 'rack' ? p.rack * tr : 0;
  // a knit pass stores the state after it (pre: before); a transfer or rack pass stores the state before it.
  // Animated, each needle shows its before state until the yarn (or the travelling loop) reaches it.
  let st = p.state;
  if (anim && p.kind === 'knit' && p.pre) {
    const order = [...Array(n).keys()]; if (p.dir < 0) order.reverse();
    const act = order.filter(k => ACTS[p.row[k]].knit || ACTS[p.row[k]].tuck);
    const at = k => (act.indexOf(k) + 0.6) / Math.max(1, act.length);
    st = { F: p.state.F.map((v, k) => act.includes(k) && tm < at(k) ? p.pre.F[k] : v), B: p.state.B.map((v, k) => act.includes(k) && tm < at(k) ? p.pre.B[k] : v) };
  }
  if (anim && p.kind !== 'knit' && tm >= 1) {
    st = { F: [...p.state.F], B: [...p.state.B] };
    for (const m of p.moves) { const to = m.from === 'F' ? 'B' : 'F', k2 = m.k + (m.dk || 0); st[to][k2] += st[m.from][m.k]; st[m.from][m.k] = 0; }
  }
  let b = txt(w - 4, BY + 3, 'B', { size: 8.5, anchor: 'end' }) + txt(w - 4, FY + 3, 'F', { size: 8.5, anchor: 'end' });
  const dot = (x, y, cnt, on) => {
    let s = `<circle cx="${f1(x)}" cy="${y}" r="3.4" fill="${cnt ? COL.raised : 'none'}" stroke="${cnt ? COL.ink2 : COL.faint}" stroke-width="1"${cnt ? '' : ' stroke-dasharray="1.5 1.5"'}/>`;
    if (cnt > 1) s += txt(x + 5.5, y === BY ? y + 12 : y - 6, '&times;' + cnt, { size: 7.5, fill: COL.ink });
    if (on) s += `<circle cx="${f1(x)}" cy="${y}" r="6.4" fill="none" stroke="${COL.petrol}" stroke-width="1.3"/>`;
    return s;
  };
  // (the ring marks the chosen needle on the bed it works on: both beds when a loop crosses between them)
  const hb = hi == null ? null : p.kind !== 'knit' ? 'FB' : ACTS[p.row[hi]].split ? 'FB' : ACTS[p.row[hi]].bed === 'B' ? 'B' : 'F';
  for (let k = 0; k < n; k++) b += dot(X(k) + rack * P, BY, st.B[k], hi === k && hb.includes('B')) + dot(X(k), FY, st.F[k], hi === k && hb.includes('F'));
  if (p.kind === 'rack') b += txt(4, 12, `back bed racked ${p.rack < 0 ? '&larr;' : '&rarr;'} 1`, { size: 8, fill: COL.ink });
  if (p.kind === 'knit') {
    const lvl = a => ACTS[a].bed === 'B' ? BY - 8 : FY + 8;
    const order = [...Array(n).keys()]; if (p.dir < 0) order.reverse();
    const act = order.filter(k => ACTS[p.row[k]].knit || ACTS[p.row[k]].tuck);
    if (act.length && !(anim && tm < 0.003)) {
      const s = p.dir, sx = s > 0 ? X(0) - 16 : X(n - 1) + 16, ex = s > 0 ? X(n - 1) + 18 : X(0) - 18;
      let d = `M${sx},${lvl(p.row[act[0]])}`;
      const kicks = [];
      for (const k of act) {
        const a = p.row[k], x = X(k);
        // a kickback, below the needle line so nothing covers the loop it makes: the carrier passes the needle
        // on a low lane, turns back up on the far side, knits the needle against the pass on the usual line,
        // then drops to a lower lane, back past it, and rises to the next needle (one crossing, as the yarn
        // really makes; fresh eyes, Dec 13: the lane over the needle read as a knot) (r: the side the pass
        // comes from)
        if (ACTS[a].kick) {
          const Y0 = FY + 8, Y1 = FY + 15, Y2 = FY + 24, r = -s, X1 = dx => f1(x + r * dx);
          d += ` L${X1(16)},${Y0} C${X1(12)},${Y0} ${X1(12)},${Y1} ${X1(8)},${Y1} L${X1(-9)},${Y1} C${X1(-15)},${Y1} ${X1(-13)},${Y0} ${X1(-5)},${Y0}`
            + stitchPath('knit', x, r, 'F')
            + ` C${X1(15)},${Y0} ${X1(15)},${Y2} ${X1(6)},${Y2} L${X1(-11)},${Y2} C${X1(-18)},${Y2} ${X1(-18)},${f1(Y0 + 2)} ${X1(-17)},${Y0}`;
          kicks.push([x - r * 2, Y2]);
        }
        else d += stitchPath(ACTS[a].tuck ? 'tuck' : 'knit', x, s, ACTS[a].bed);
      }
      const yl = lvl(p.row[act[act.length - 1]]);
      d += ` L${ex},${yl}`;
      b += `<path d="${d}" fill="none" stroke="${yarn}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"${anim ? ` pathLength="1" stroke-dasharray="1 1" stroke-dashoffset="${f1(1 - tm)}"` : ''}/>`;
      if (!anim || t >= 0.98) b += arrowHead(ex + 3 * s, yl, s > 0 ? 0 : Math.PI, yarn, 4) + kicks.map(([kx, ky]) => arrowHead(kx, ky, s > 0 ? 0 : Math.PI, yarn, 3.2)).join('');
      // a split hands the old loop across as it knits: an arrow up to the back needle opposite
      for (const k of act) if (ACTS[p.row[k]].split && (!anim || t > 0.55)) {
        const c = hi === k ? COL.petrol : COL.ink2;
        b += `<path d="M${X(k)},${FY - 15} L${X(k)},${BY + 10}" stroke="${c}" stroke-width="1.4" stroke-dasharray="3 2"/>` + arrowHead(X(k), BY + 7, -Math.PI / 2, c, 3.6);
      }
    }
  } else {
    for (const m of p.moves) {
      const xa = X(m.k) + (m.from === 'B' ? rack * P : 0), xb = X(m.k + (m.dk || 0));
      const ya = m.from === 'F' ? FY - 6 : BY + 6, yb = m.from === 'F' ? BY + 7 : FY - 7;
      const c = hi === m.k ? COL.petrol : COL.ink2, a = Math.atan2(yb - ya, xb - xa);
      if (anim && p.kind === 'rack' && t < 0.5) continue;
      b += `<path d="M${f1(xa)},${ya} L${f1(xb - 3 * Math.cos(a))},${f1(yb - 3 * Math.sin(a))}" stroke="${c}" stroke-width="1.4"${anim ? ' opacity=".45"' : ''}/>` + arrowHead(xb, yb, a, c, 3.6);
      // (the loop itself, on its way)
      if (anim && tm > 0 && tm < 1) b += `<circle cx="${f1(lerp(xa, xb, tm))}" cy="${f1(lerp(ya, yb, tm))}" r="3.2" fill="${COL.petrol}"/>`;
    }
  }
  return { w, h: H, b };
}
export function passLabel(p, i) {
  if (p.kind === 'knit') return `${i}&thinsp;&middot; knitting pass, ${p.dir > 0 ? 'left to right' : 'right to left'}`;
  if (p.kind === 'rack') return `${i}&thinsp;&middot; rack the back bed one needle ${p.rack < 0 ? 'left' : 'right'}, transfer back`;
  if (p.auto && p.miss) return `${i}&thinsp;&middot; transfer first: the loops to be missed cross to the other bed`;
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
const smooth01 = x => { const t = clamp(x); return t * t * (3 - 2 * t); };
export function swatchSvg(sim, { W = 34, C = 28, sw = 3.4, halo = 1.4, back = false, mirror = back, hi = null, dimBase = true, tint = null, turn = null, prefix = nextId('kh') } = {}) {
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
    // (turn: an intarsia boundary before needle `turn`: the edge loops on either side stop short of it)
    if (turn != null && l.c >= 1 && l.n0 === l.n1 && (l.n0 === turn - 1 || l.n0 === turn)) {
      const g = 0.2 * W, right = l.n0 === turn - 1;
      pts.forEach((p, i) => { const u = i / S; p.x += right ? -g * smooth01((u - 0.75) / 0.25) : g * (1 - smooth01(u / 0.25)); });
    }
    pieces.push({ pts, loop: l, c: l.c, bed: l.bed, tuck: l.kind === 'tuck', base: l.kind === 'base', key: `${l.c}:${l.n0}` });
  }
  // at an intarsia boundary each yarn turns back: it passes up to the next course on its own side and
  // never crosses to the other block (Spencer p. 103: "The yarn then passes to the course above"). Odd
  // courses run left to right, so block A (left) turns there after an odd course, block B after an even one.
  // The join between the blocks (a tuck, as a rule) is not drawn. (Fresh eyes, Dec 13: the course yarn
  // changed colour mid-strand at the boundary.)
  if (turn != null) for (let c = 1; c < sim.R; c++) {
    const A = c % 2 === 1, x0 = A ? X(turn - 1) + W / 2 - 0.2 * W : X(turn) - W / 2 + 0.2 * W, bulge = (A ? 1 : -1) * 0.16 * W;
    const y0 = Y(c) + L / 2, y1 = Y(c + 1) + L / 2, pts = [];
    for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push({ x: x0 + bulge * Math.sin(Math.PI * t), y: lerp(y0, y1, t), z: 0 }); }
    pieces.push({ pts, turn: true, loop: { n0: A ? turn - 1 : turn, moved: 0 }, c, key: `t${c}` });
  }
  for (const fl of sim.floats) {
    const y = Y(fl.c) + L / 2, pts = [];
    for (let i = 0; i <= 8; i++) pts.push({ x: X(fl.k) - W / 2 + (W * i) / 8, y: y - 1.2 * Math.sin(Math.PI * i / 8), z: 0 });
    pieces.push({ pts, float: fl, c: fl.c, side: fl.side, key: `${fl.c}:${fl.k}` });
  }
  // true when piece a lies in front of piece b (face view) at a crossing with depths za, zb
  const front = (a, b, za, zb) => {
    if (a.turn || b.turn) return !a.turn;              // the yarn passing up at the boundary lies behind
    if (a.float || b.float) {                          // a float runs between the beds
      if (a.float && b.float) return a.c < b.c;
      // (in front of back-bed loops, behind front-bed ones; and in front of loops a front miss moved to the back)
      const o = a.float ? b : a, fFront = o.bed === 'B' || !!(a.float || b.float).lift;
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
    // (tint: a colour per piece, by course, for waste yarn, a draw thread or stripes)
    const col = on ? COL.petrol : (tint && tint(p)) || (p.base && dimBase ? COL.dim : COL.ink2);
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

// ------------------------------------------------------------------------------------------------
// §12 · starting and finishing: the yarn brought in, the cast-on, the first rows held down, the
// bind-off, and waste yarn with a draw thread. Every drawing here is original.
// ------------------------------------------------------------------------------------------------
// the cast-on in the notation: one bed (tuck every other needle, tuck the rest, knit all) and a V-bed
// (a set-up course zigzagging between the beds, then a tubular course on the needles it used)
const ones = (n, f) => Array.from({ length: n }, (_, k) => f(k));
export const CASTON = [
  { kind: 'knit', dir: 1, row: ones(8, k => (k % 2 ? 'M' : 'T')), state: { F: ones(8, k => (k % 2 ? 0 : 1)), B: ones(8, () => 0) }, cap: 'tuck every other needle' },
  { kind: 'knit', dir: -1, row: ones(8, k => (k % 2 ? 'T' : 'M')), state: { F: ones(8, () => 1), B: ones(8, () => 0) }, cap: 'tuck the needles skipped' },
  { kind: 'knit', dir: 1, row: ones(8, () => 'K'), state: { F: ones(8, () => 1), B: ones(8, () => 0) }, cap: 'knit every needle' },
];
export const ZIGZAG = [
  { kind: 'knit', dir: 1, row: ones(8, k => (k % 2 ? 'P' : 'K')), state: { F: ones(8, k => (k % 2 ? 0 : 1)), B: ones(8, k => (k % 2 ? 1 : 0)) }, cap: 'set-up course: front and back needles in turn' },
  { kind: 'knit', dir: -1, row: ones(8, k => (k % 2 ? 'M' : 'K')), state: { F: ones(8, k => (k % 2 ? 0 : 1)), B: ones(8, k => (k % 2 ? 1 : 0)) }, cap: 'tube: the front needles' },
  { kind: 'knit', dir: 1, row: ones(8, k => (k % 2 ? 'P' : 'M')), state: { F: ones(8, k => (k % 2 ? 0 : 1)), B: ones(8, k => (k % 2 ? 1 : 0)) }, cap: 'tube: the back needles' },
];
// the bind-off as a chart: the last full row moves needle 1 onto 2; each row after it knits the needle
// holding two loops and moves the new loop on; needle 8 knits the last loop
export const BINDOFF_CHART = ['RKKKKKKK', 'MRMMMMMM', 'MMRMMMMM', 'MMMRMMMM', 'MMMMRMMM', 'MMMMMRMM', 'MMMMMMRM', 'MMMMMMMK'];
// the 3D bind-off's clock: seven moves, each a move (τ 0–0.6 of the rig) then a one-needle knit
export const BINDOFF_N = 7, BINDOFF_END = 0.93;
export function bindOffAt(T) {
  const u = Math.min(BINDOFF_N - 1e-6, (T / BINDOFF_END) * BINDOFF_N), r = Math.floor(u), f = T >= BINDOFF_END ? 1 : u - r;
  return { r, f, tau: Math.min(1, f / 0.6) * 0.6, knit: ease(seg(f, 0.62, 0.98)), done: T >= BINDOFF_END };
}
export const castOnPass = T => Math.min(2, Math.floor(T * 3));
const line = (d, c = COL.lineStrong, w = 1.2, extra = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"${extra}/>`;
const lab = (x, y, s, o = {}) => txt(x, y, s, { size: 9, fill: COL.ink, ...o });
// 1 · the yarn brought in and taken out: the gripper and cutter at the bed's edge, seen from above
export function yarnInSvg(out = false) {
  const W = 330, H = 178;
  let b = '';
  const panel = (ox, out) => {
    b += txt(ox + 6, 16, out ? 'OUT: GRIPPED, THEN CUT' : 'IN: THE GRIPPER HOLDS THE END', { size: 9, ls: '0.1em' });
    b += `<rect x="${ox + 96}" y="96" width="214" height="30" fill="${COL.raised}" stroke="${COL.lineStrong}"/>` + txt(ox + 304, 141, 'needle bed', { size: 8.5, anchor: 'end' });
    const nx = k => ox + 110 + k * 24;
    for (let k = 0; k < 9; k++) b += line(`M${nx(k)},${92} V${120}`, COL.dim, 1.3) + `<circle cx="${nx(k)}" cy="88" r="2.6" fill="none" stroke="${COL.dim}" stroke-width="1.2"/>`;
    // the unit: a jaw (gripper) and a blade (cutter) beside the bed's end
    b += `<rect x="${ox + 14}" y="74" width="58" height="58" rx="3" fill="${COL.raised}" stroke="${COL.lineStrong}"/>`;
    b += line(`M${ox + 44},${97} H${ox + 72} M${ox + 44},${111} H${ox + 72}`, COL.ink2, 2);
    b += `<path d="M${ox + 24},${86} l9,0 l-4.5,9 z" fill="${COL.ink2}"/>` + txt(ox + 22, 82, 'cutter', { size: 8 });
    b += txt(ox + 43, 147, 'gripper', { size: 8.5, anchor: 'middle' }) + line(`M${ox + 43},${139} V${112}`, COL.faint, 1, ' stroke-dasharray="2 2"');
    const yarn = COL.ink;
    if (!out) {
      // the end in the jaw, across the first needles, up to the carrier moving right
      const d = `M${ox + 50},104 C${ox + 80},104 ${ox + 96},92 ${nx(0)},86 C${nx(0) + 6},80 ${nx(1) - 6},96 ${nx(1)},86 C${nx(1) + 6},80 ${nx(2) - 6},96 ${nx(2)},86 L${ox + 186},52`;
      b += line(d, yarn, 1.8, ' stroke-linecap="round"');
      b += `<rect x="${ox + 180}" y="34" width="13" height="18" rx="2" fill="${COL.raised}" stroke="${COL.ink2}"/>` + lab(ox + 200, 44, 'carrier &rarr;');
      b += lab(ox + 6, 166, 'the end is held until the first stitches anchor it', { size: 8.5, fill: COL.dim });
    } else {
      // from the last stitch at the edge into the jaw; the cutter severs it beyond; the carrier is out
      const d1 = `M${nx(2)},86 C${nx(2) - 6},96 ${nx(1) + 6},80 ${nx(1)},86 C${nx(1) - 6},96 ${nx(0) + 6},80 ${nx(0)},86 C${ox + 96},92 ${ox + 80},104 ${ox + 50},104 L${ox + 30},104`;
      b += line(d1, yarn, 1.8, ' stroke-linecap="round"');
      b += line(`M${ox + 26},100 L${ox + 34},108 M${ox + 34},100 L${ox + 26},108`, COL.petrol, 1.4);
      b += line(`M${ox + 22},104 C${ox + 10},104 ${ox + 4},70 ${ox + 4},50`, yarn, 1.8, ' stroke-linecap="round" stroke-dasharray="4 3"');
      b += `<rect x="${ox - 2}" y="32" width="13" height="18" rx="2" fill="${COL.raised}" stroke="${COL.ink2}"/>` + lab(ox + 18, 44, '&larr; carrier out');
      b += lab(ox + 6, 166, 'cut beyond the jaw: the end stays held', { size: 8.5, fill: COL.dim });
    }
  };
  panel(out ? 14 : 4, out);
  return { w: W, h: H, b };
}
// 3 · the first rows held down: a V-bed in section, the presser above the gap, the comb below it
export function holdDownSvg() {
  const W = 660, H = 320, cx = 330, top = 92, g = 9;
  let b = '';
  const s = Math.SQRT1_2;
  // the beds: top surfaces slope down from the gap; each body lies under its surface
  for (const side of [-1, 1]) {
    const x0 = cx + side * g, L = 210, T = 30;
    const ax = x0, ay = top, bx = x0 + side * L * s, by = top + L * s;
    const nx = -side * T * s, ny = T * s;
    // (cut square at the gap: each bed's verge face is vertical, so the gap stays clear)
    b += `<path d="M${f1(ax)},${ay} L${f1(bx)},${f1(by)} L${f1(bx + nx)},${f1(by + ny)} L${f1(ax)},${f1(ay + 2 * T * s)} Z" fill="${COL.raised}" stroke="${COL.lineStrong}"/>`;
    // a needle on the bed, its hook at the gap
    const n0x = x0 + side * 150 * s, n0y = top + 150 * s - 5, n1x = x0 + side * 4, n1y = top - 9;
    b += line(`M${f1(n0x)},${f1(n0y)} L${f1(n1x)},${f1(n1y)}`, COL.ink2, 2.2);
    b += `<path d="M${f1(n1x)},${f1(n1y)} q${-side * 5},-7 ${-side * 9},-1" fill="none" stroke="${COL.ink2}" stroke-width="2"/>`;
  }
  b += txt(cx - 120, top + 70, 'front bed', { size: 9, anchor: 'end' }) + txt(cx + 120, top + 70, 'back bed', { size: 9 });
  // the new fabric hangs down the gap from the needles to the comb
  const comb = 238;
  b += line(`M${cx - 4},${top - 6} C${cx - 7},${top + 40} ${cx + 5},${top + 90} ${cx},${comb - 12}`, COL.ink, 2, ' stroke-linecap="round"');
  b += line(`M${cx - 18},${comb - 12} c6,-6 10,6 16,0 c6,-6 10,6 16,0 c6,-6 10,6 4,0`, COL.ink, 2, ' stroke-linecap="round"');
  b += lab(cx + 14, comb - 26, 'first course', { size: 8.5, fill: COL.dim });
  // the comb: a bar with hooks, risen between the beds; it draws down
  b += `<rect x="${cx - 34}" y="${comb}" width="68" height="7" fill="${COL.raised}" stroke="${COL.ink2}"/>`;
  for (let k = -2; k <= 2; k++) b += line(`M${cx + k * 12},${comb} v-10 q0,-4 4,-3`, COL.ink2, 1.6);
  b += line(`M${cx - 64},${comb + 4} v-40`, COL.petrol, 1.4) + arrowHead(cx - 64, comb - 38, -Math.PI / 2, COL.petrol, 4);
  b += line(`M${cx - 54},${comb - 34} v40`, COL.petrol, 1.4) + arrowHead(cx - 54, comb + 8, Math.PI / 2, COL.petrol, 4);
  b += lab(cx - 74, comb + 2, 'take-down comb: rises between the beds,', { anchor: 'end' }) + lab(cx - 74, comb + 15, 'hooks the first course, draws it down', { anchor: 'end' });
  // the rollers wait below, and take the fabric over once it reaches them
  for (const dx of [-13, 13]) b += `<circle cx="${cx + dx}" cy="${H - 26}" r="12" fill="${COL.raised}" stroke="${COL.lineStrong}"/>`;
  b += lab(cx + 34, H - 22, 'take-down rollers: take the fabric over from the comb');
  // the presser: a blade over the gap, pressing the loops down the stems
  b += `<path d="M${cx - 3},18 V${top - 22} l-6,6 h18 l-6,-6" fill="${COL.raised}" stroke="${COL.ink2}" stroke-width="1.4"/>`;
  b += arrowHead(cx + 20, top - 18, Math.PI / 2, COL.petrol, 4) + line(`M${cx + 20},${top - 52} v30`, COL.petrol, 1.4);
  b += lab(cx + 34, 36, 'presser: keeps the old loops low on the needles,') + lab(cx + 34, 49, 'so knitting can start with nothing pulling below');
  return { w: W, h: H, b };
}
// 5 · waste yarn, a draw thread, then the piece
export function wasteSvg() {
  const ch = rows(['KKKKKKK', 'KKKKKKK', 'KKKKKKK', 'KKKKKKK', 'KKKKKKK', 'KKKKKKK', 'KKKKKKK']);
  const sim = simulate(ch);
  const kind = c => (c <= 2 ? 'waste' : c === 3 ? 'draw' : 'piece');
  const COLS = { waste: COL.dim, draw: COL.plum, piece: COL.ink };
  const sw = swatchSvg(sim, { W: 28, C: 22, sw: 3, halo: 1.3, dimBase: false, tint: p => COLS[kind(p.c)] });
  const W = +sw.w + 250, H = +sw.h;
  const x0 = +sw.w + 8;
  const at = (c, a, s2) => line(`M${x0},${f1(sw.Y(c))} h18`, COL.faint, 1) + lab(x0 + 24, sw.Y(c) + 3, a) + (s2 ? lab(x0 + 24, sw.Y(c) + 16, s2, { fill: COL.dim, size: 8.5 }) : '');
  let b = sw.b;
  b += at(5.5, 'the piece', 'cast on, as above');
  b += at(3, 'draw thread: one smooth course,', 'pulled out to free the piece');
  b += at(1, 'waste yarn: knitted first,', 'thrown away once the thread is out');
  return { w: f1(W), h: f1(H), b };
}
const stripHtml = (list, n, hi = null) => list.map((p, i) => {
  const s = passSvg(p, n, { hi });
  return `<figure class="km-pass"><svg viewBox="0 0 ${s.w} ${s.h}" role="img" aria-label="${passAria(p, n)}">${s.b}</svg><figcaption>${i + 1}&thinsp;&middot; ${p.cap || passLabel(p, i + 1).replace(/^\d+&thinsp;&middot; /, '')}</figcaption></figure>`;
}).join('');
const CAP_CASTON = [
  'Pass 1: every other needle rises to tuck height and catches the yarn. With no old loop to knit through, a knit could do no more.',
  'Pass 2: the carrier comes back and the needles it skipped catch the yarn. Every needle now holds one loop.',
  'Pass 3: every needle knits, drawing a new loop through the one it holds. From here on it is plain knitting.',
];
function mountStartFinish(root, reg) {
  const el = root.querySelector('[data-km="startfinish"]'); if (!el) return;
  setSvg(el.querySelector('[data-sf-yarnin="in"]'), yarnInSvg(false));
  setSvg(el.querySelector('[data-sf-yarnin="out"]'), yarnInSvg(true));
  setSvg(el.querySelector('[data-sf-hold]'), holdDownSvg());
  setSvg(el.querySelector('[data-sf-waste]'), wasteSvg());
  const cBox = el.querySelector('[data-sf-caston-passes]'), zBox = el.querySelector('[data-sf-zigzag]'), bBox = el.querySelector('[data-sf-bindoff-passes]');
  cBox.innerHTML = stripHtml(CASTON, 8);
  zBox.innerHTML = stripHtml(ZIGZAG, 8);
  const bsim = simulate(rows(BINDOFF_CHART));
  bBox.innerHTML = stripHtml(bsim.courses[1].passes, 8, 1);
  setSvg(el.querySelector('[data-sf-bindoff] [data-sf-2d] svg'), swatchSvg(bsim, { W: 30, C: 24, sw: 3, halo: 1.3 }));
  const fc = el.querySelector('[data-sf-caston]'), fb = el.querySelector('[data-sf-bindoff]');
  const capC = el.querySelector('[data-sf-cap-caston]'), capB = el.querySelector('[data-sf-cap-bindoff]');
  const cFigs = [...cBox.querySelectorAll('.km-pass')], bFigs = [...bBox.querySelectorAll('.km-pass')];
  let c3 = null, b3 = null;
  const pC = makePlayer('caston', fc, {
    duration: 15, still: 0.99,
    render: T => {
      const k = castOnPass(T);
      cFigs.forEach((f, i) => f.classList.toggle('is-on', i === k));
      if (capC) capC.textContent = CAP_CASTON[k];
      if (c3) c3.draw(T);
    },
  });
  const pB = makePlayer('bindoff', fb, {
    duration: 24, still: 0.99,
    render: T => {
      const S = bindOffAt(T);
      // (one step: the knit, the transfer, the rack and transfer back)
      const k = S.done ? -1 : S.knit > 0 ? 0 : S.tau < 0.36 ? 1 : 2;
      bFigs.forEach((f, i) => f.classList.toggle('is-on', i === k));
      if (capB) capB.textContent = S.done
        ? 'One loop is left, on needle 8. Its tail is pulled through it, usually by hand, and the edge is secure.'
        : `Stitch ${S.r + 1} of 7: ${S.knit > 0 ? `needle ${S.r + 2} knits one new loop through both of its loops.` : `the loop on needle ${S.r + 1} moves onto needle ${S.r + 2}: across to the back bed, a rack, and back down.`}`;
      if (b3) b3.draw(T);
    },
  });
  bindPlay(fc.querySelector('[data-km-play]'), pC);
  bindPlay(fb.querySelector('[data-km-play]'), pB);
  reg.players = { caston: pC, bindoff: pB };
  reg.counts = { caston: cFigs.length, zigzag: zBox.querySelectorAll('.km-pass').length, bindoff: bFigs.length, bindWarn: bsim.warn.length, bindLoops: bsim.loops.length };
  reg.three = () => ({ caston: !!c3, bindoff: !!b3 });
  load3D().then(m => {
    if (!m) return;
    c3 = m.mountCastOn3D ? m.mountCastOn3D(fc, { redraw: () => pC.redraw() }) : null;
    b3 = m.mountBindOff3D ? m.mountBindOff3D(fb, { redraw: () => pB.redraw() }) : null;
    if (c3) { reveal3D(fc, [fc.querySelector('[data-sf-2d]')], m); const rs = fc.querySelector('[data-km3d-reset]'); if (rs) rs.addEventListener('click', () => c3.home()); }
    if (b3) { reveal3D(fb, [fb.querySelector('[data-sf-2d]')], m); const rs = fb.querySelector('[data-km3d-reset]'); if (rs) rs.addEventListener('click', () => b3.home()); }
    pC.redraw(); pB.redraw();
  });
}

// ------------------------------------------------------------------------------------------------
// §13 · increases and floats. Widening by one needle at the right edge, three ways, through the same
// simulator: a tuck increase (the edge loop moved out, the empty needle tucked on the next course: a
// hole), a split increase (the edge needle knits and hands its old loop across in the same move: no
// hole, and no extra course), a kickback (the empty needle knit against the pass; MIT's notes only).
// Then a float on each bed: it lies on that fabric's technical back.
// ------------------------------------------------------------------------------------------------
export const INCREASE = {
  tuck: { chart: ['KKKKRM', 'KKKKTK', 'KKKKKK'], fill: { c: 2, k: 4 } },
  split: { chart: ['KKKKSM', 'KKKKKK', 'KKKKKK'], fill: { c: 1, k: 4 } },
  kick: { chart: ['KKKKRM', 'KKKKQK', 'KKKKKK'], fill: { c: 2, k: 4 } },
};
export const INC_SLOTS = 4;
export const incSim = key => simulate(rows(INCREASE[key].chart), { empty: [5] });
// the passes of the widening itself: the first course and, where the fill comes a course later, its pass
export const incPasses = (key, sim = incSim(key)) => key === 'split' ? sim.courses[0].passes : [...sim.courses[0].passes, ...sim.courses[1].passes];
export const incAt = T => { const x = clamp(T) * INC_SLOTS, slot = Math.min(INC_SLOTS - 1, Math.floor(x)); return { slot, t: clamp((x - slot) / 0.85) }; };
const CAP_INC = {
  tuck: ['Needle 5 knits, then its loop starts to move out.', 'Across to the back bed…', '…a rack, and down onto needle 6. Needle 5 is now empty.', 'Next course: needle 5 tucks. Its loop hangs from nothing, so a hole opens.'],
  split: ['Needle 5 knits a new loop and, in the same move, hands its old loop to the back needle opposite.', 'A rack, and the old loop goes down onto needle 6. Both needles hold a loop: no hole.', 'Done a course early: there was no empty needle to fill.', 'Done a course early: there was no empty needle to fill.'],
  kick: ['Needle 5 knits, then its loop starts to move out.', 'Across to the back bed…', '…a rack, and down onto needle 6. Needle 5 is now empty.', 'Next course: the carrier passes needle 5, comes back to knit it against the pass, then goes on.'],
};
export const FLOATS = {
  back: { chart: ['KKKKK', 'KWWWK', 'KKKKK'], opts: {} },
  front: { chart: ['KKKKK', 'KUUUK', 'KKKKK'], opts: {} },
};
function mountShaping(root, reg) {
  const el = root.querySelector('[data-km="shaping"]'); if (!el) return;
  const sw = (sim, o) => swatchSvg(sim, { W: 30, C: 24, sw: 3, halo: 1.3, ...o });
  const cols = Object.keys(INCREASE).map(key => {
    const box = el.querySelector(`[data-inc="${key}"]`), sim = incSim(key), passes = incPasses(key, sim);
    box.querySelector('[data-inc-strip]').innerHTML = stripHtml(passes, sim.n, 4);
    const f = INCREASE[key].fill, r = sw(sim, { hi: f });
    // (where the new wale hangs from nothing: the eyelet, ringed)
    if (key !== 'split') r.b += `<ellipse cx="${f1(r.X(f.k))}" cy="${f1(r.Y(f.c - 1))}" rx="13" ry="11" fill="none" stroke="${COL.petrol}" stroke-width="1.3" stroke-dasharray="3 2.5"/>`;
    setSvg(box.querySelector('[data-inc-fab] svg'), r);
    return { key, box, sim, passes, big: box.querySelector('[data-inc-big]'), cap: box.querySelector('[data-inc-cap]'), figs: [...box.querySelectorAll('[data-inc-strip] .km-pass')] };
  });
  const fig = el.querySelector('[data-inc-fig]');
  const player = makePlayer('increase', fig, {
    duration: 16, still: 0.999,
    render: T => {
      const { slot, t } = incAt(T);
      for (const c of cols) {
        const live = slot < c.passes.length, i = live ? slot : c.passes.length - 1;
        setSvg(c.big, passSvg(c.passes[i], c.sim.n, { hi: 4, t: live ? t : 1 }));
        c.figs.forEach((f, j) => f.classList.toggle('is-on', j === i));
        c.box.classList.toggle('is-done', !live);
        if (c.cap && c.cap.textContent !== CAP_INC[c.key][slot]) c.cap.textContent = CAP_INC[c.key][slot];
      }
    },
  });
  bindPlay(fig.querySelector('[data-km-play]'), player);
  const fl = {};
  for (const [key, F] of Object.entries(FLOATS)) {
    const box = el.querySelector(`[data-float="${key}"]`), sim = simulate(rows(F.chart), F.opts);
    box.querySelector('[data-float-pass]').innerHTML = stripHtml(sim.courses[1].passes, sim.n, 2);
    const tint = p => (p.float ? COL.petrol : null);
    setSvg(box.querySelector('[data-float-face]'), sw(sim, { tint }));
    setSvg(box.querySelector('[data-float-back]'), sw(sim, { tint, back: true }));
    fl[key] = sim.floats.map(f => f.side);
  }
  reg.players = { increase: player };
  reg.counts = Object.fromEntries(cols.map(c => [c.key, { passes: c.passes.length, warn: c.sim.warn.map(w => w.kind || 'other'), loops: c.sim.loops.length }]));
  reg.floats = fl;
}
// ------------------------------------------------------------------------------------------------
// §14 · colour on a flat machine. Four ways, each as the fabric seen from the front and from behind
// (one simulator run, tinted by the yarn that made each loop), and a carrier plan: one row per pass,
// each carrier's traverse an arrow in its yarn's colour and dash, parked carriers as squares at the
// selvedge. Animation 4 (§06) plays three of them; its mode buttons are driven from here.
// ------------------------------------------------------------------------------------------------
const rep = (s, n) => Array.from({ length: n }, () => s);
export const COLOUR = {
  // two courses in A, two in B; each carrier parks at the edge while the other knits
  stripes: { sims: [{ chart: rep('KKKKKKKK', 6), opts: {} }], yarn: p => (Math.floor((p.c - 1) / 2) % 2 ? 1 : 0),
    plan: [[{ j: 0, a: 0, b: 7 }], [{ j: 0, a: 7, b: 0 }], [{ j: 1, a: 0, b: 7 }], [{ j: 1, a: 7, b: 0 }]] },
  // A knits needles 1–4 only, B needles 5–8 only, both every course, in the same direction
  intarsia: { sims: [{ chart: rep('KKKKKKKK', 6), opts: {} }], yarn: p => ((p.loop ? p.loop.n0 : p.float.k) < 4 ? 0 : 1),
    turn: 4,
    plan: [[{ j: 0, a: 0, b: 3 }, { j: 1, a: 4, b: 7 }], [{ j: 0, a: 3, b: 0 }, { j: 1, a: 7, b: 4 }], [{ j: 0, a: 0, b: 3 }, { j: 1, a: 4, b: 7 }], [{ j: 0, a: 3, b: 0 }, { j: 1, a: 7, b: 4 }]] },
  // two passes per colour row: A's needles knit, the rest miss; then B's. Face from the front bed, two
  // backs: floats (single bed) or birdseye (the back bed knits alternate needles, swapping each pass)
  jacquard: {
    sims: [
      { chart: ['KKMMKKMM', 'MMKKMMKK', 'KKMMKKMM', 'MMKKMMKK', 'MKKMMKKM', 'KMMKKMMK'], opts: {} },
      // (a set-up course puts every loop on the back bed; then A on odd needles, B on even, A on even, B on odd)
      { chart: ['PPPPPPPP', 'PMPMPMPM', 'MPMPMPMP', 'MPMPMPMP', 'PMPMPMPM', 'PMPMPMPM', 'MPMPMPMP'], opts: { base: 'match' }, yarn: p => (p.c <= 1 ? -1 : p.c % 2 ? 1 : 0) },
    ],
    yarn: p => ((p.c - 1) % 2 ? 1 : 0),
    plan: [[{ j: 0, a: 0, b: 7 }], [{ j: 1, a: 0, b: 7 }], [{ j: 0, a: 7, b: 0 }], [{ j: 1, a: 7, b: 0 }]] },
  // two yarns through one carrier into the same hooks: A shows on the face, B on the back
  plating: { sims: [{ chart: rep('KKKKKKKK', 6), opts: {} }], yarn: (p, back) => (back ? 1 : 0),
    plan: [[{ j: 0, a: 0, b: 7, plate: true }], [{ j: 0, a: 7, b: 0, plate: true }], [{ j: 0, a: 0, b: 7, plate: true }], [{ j: 0, a: 7, b: 0, plate: true }]] },
};
export function carrierPlanSvg(plan, { n = 8 } = {}) {
  const P = 22, X0 = 62, RH = 30, top = 26, X = k => X0 + k * P, w = X(n - 1) + 54, h = top + plan.length * RH + 8;
  let b = '';
  for (let k = 0; k < n; k++) b += `<circle cx="${X(k)}" cy="12" r="2.6" fill="none" stroke="${COL.faint}" stroke-width="1"/>`;
  b += txt(4, 15, 'needles', { size: 8 }) + txt(4, top + 2, 'pass', { size: 8 });
  plan.forEach((row, i) => {
    const y = top + i * RH + RH / 2;
    b += txt(12, y + 5, `${i + 1}`, { size: 8.5 });
    const used = new Set(row.map(r => r.j));
    row.forEach((r, m) => {
      const Y = YARNS[r.j], s = r.b >= r.a ? 1 : -1, ov = row.length > 1 ? 4 : 8, xa = X(r.a) - ov * s, xb = X(r.b) + ov * s, dy = r.plate ? -2.5 : 0;
      b += `<path d="M${f1(xa)},${y + dy} H${f1(xb - 4 * s)}" stroke="${Y.color}" stroke-width="1.8"${dashAttr(Y.dash)}/>` + arrowHead(xb, y + dy, s > 0 ? 0 : Math.PI, Y.color, 4);
      if (r.plate) { const Y2 = YARNS[1]; b += `<path d="M${f1(xa)},${y + 2.5} H${f1(xb - 4 * s)}" stroke="${Y2.color}" stroke-width="1.8"${dashAttr(Y2.dash)}/>`; }
      // (the carrier's letter above the start of its run)
      b += txt(xa + 2 * s, y + dy - 5, r.plate ? 'A+B' : Y.id, { size: 8.5, anchor: s > 0 ? 'start' : 'end', fill: COL.ink });
    });
    // an idle carrier, parked at the selvedge where it was left
    for (const j of [0, 1]) if (!used.has(j) && plan.some(r => r.some(q => q.j === j))) {
      let lastX = null; for (let q = i - 1; q >= 0; q--) { const r = plan[q].find(z => z.j === j); if (r) { lastX = r.b; break; } }
      const x = lastX == null ? X(0) - 26 : lastX >= n - 1 ? X(n - 1) + 26 : X(0) - 26, Y = YARNS[j];
      b += `<rect x="${f1(x - 4)}" y="${y - 4}" width="8" height="8" fill="none" stroke="${Y.color}" stroke-width="1.3"${dashAttr(Y.dash)}/>`;
    }
  });
  return { w, h, b };
}
function mountColour(root, reg) {
  const el = root.querySelector('[data-km="colour"]'); if (!el) return;
  const sw = (sim, o) => swatchSvg(sim, { W: 26, C: 20, sw: 2.8, halo: 1.2, dimBase: false, ...o });
  const out = {};
  for (const [key, M] of Object.entries(COLOUR)) {
    const card = el.querySelector(`[data-colour="${key}"]`); if (!card) continue;
    const sims = M.sims.map(S => simulate(rows(S.chart), S.opts));
    // a piece's yarn (the cast-on row, and a set-up course, are neither colour: drawn dim)
    const tint = (S, back) => p => { const j = p.base ? -1 : (S.yarn || M.yarn)(p, back); return j < 0 ? COL.dim : YARNS[j].color; };
    setSvg(card.querySelector('[data-col-face]'), sw(sims[0], { tint: tint(M.sims[0], false), turn: M.turn }));
    setSvg(card.querySelector('[data-col-back]'), sw(sims[0], { tint: tint(M.sims[0], true), back: true, turn: M.turn }));
    const bird = card.querySelector('[data-col-bird]');
    if (bird && sims[1]) setSvg(bird, sw(sims[1], { tint: tint(M.sims[1], true), back: true }));
    setSvg(card.querySelector('[data-col-plan]'), carrierPlanSvg(M.plan));
    out[key] = { floats: sims.map(s => s.floats.length), warn: sims.map(s => s.warn.length) };
    // watch it: Animation 4 (§06) in this mode
    const watch = card.querySelector('[data-col-watch]');
    if (watch) watch.addEventListener('click', () => {
      const anim = root.querySelector('[data-km="carrier"]'); if (!anim) return;
      const b = anim.querySelector(`[data-km-mode="${watch.dataset.colWatch}"]`); if (b) b.click();
      anim.scrollIntoView({ block: 'start' });
      const play = anim.querySelector('[data-km-play]'); if (play) play.focus({ preventScroll: true });
    });
  }
  reg.counts = out;
}
// ------------------------------------------------------------------------------------------------
// §15 · what goes wrong. Six short cards, each tied to the mechanism it explains. Three carry a drawing
// from the simulator (its own warnings printed under it); every card has a "Show it" button that
// pauses one of the page's existing animations at the frame where that mechanism happens and
// scrolls to it (Animation 1 with the take-down switched off, for the take-down card).
// ------------------------------------------------------------------------------------------------
export const FAULTS = {
  // a dropped stitch: wale 3 loses its loops for three courses (the yarn runs straight across: a ladder),
  // then the needle catches the yarn again and starts a new wale
  ladder: { chart: ['KKMKK', 'KKMKK', 'KKMKK', 'KKKKK', 'KKKKK'], opts: { empty: [2] }, tint: p => (p.float ? COL.petrol : null),
    show: { player: 'cycle', T: 0.68 } },
  // three tucks in a row on needle 3, then a knit through all four loops
  stack: { chart: ['KKKKK', 'KKTKK', 'KKTKK', 'KKTKK', 'KKKKK'], opts: {}, tint: p => (p.tuck ? COL.petrol : null),
    show: { sel: '[data-km="stack"]' } },
  // short rows: needles 4–6 hold their loops for three courses while 1–3 knit
  lift: { chart: ['KKKKKK', 'KKKMMM', 'KKKMMM', 'KKKMMM', 'KKKKKK'], opts: {}, tint: p => (p.loop && p.loop.n0 >= 3 && p.loop.k - p.loop.c > 1 ? COL.petrol : null),
    show: { player: 'hold', T: 0.85 } },
  takedown: { show: { player: 'cycle', T: 0.4, takedownOff: true } },
  carrier: { show: { player: 'carrier', T: 0.3, mode: 'intarsia' } },
  knot: { show: { player: 'pathFlat', T: 0 } },
};
function mountFaults(root, reg) {
  const el = root.querySelector('[data-km="faults"]'); if (!el) return;
  const out = {};
  for (const [key, F] of Object.entries(FAULTS)) {
    const card = el.querySelector(`[data-fault="${key}"]`); if (!card) continue;
    if (F.chart) {
      const sim = simulate(rows(F.chart), F.opts);
      setSvg(card.querySelector('[data-fault-sw]'), swatchSvg(sim, { W: 28, C: 22, sw: 3, halo: 1.3, tint: F.tint }));
      const w = card.querySelector('[data-fault-warn]');
      if (w) w.textContent = sim.warn.length ? `The simulator: “${sim.warn[0].msg}”` : '';
      out[key] = sim.warn.map(x => x.kind || 'other');
    }
    const btn = card.querySelector('[data-fault-show]');
    if (btn) btn.addEventListener('click', () => {
      const S = F.show, p = S.player && registry[S.player];
      const fig = S.sel ? root.querySelector(S.sel) : p && p.el ? p.el : null;
      if (S.mode) { const b = root.querySelector(`[data-km="carrier"] [data-km-mode="${S.mode}"]`); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); }
      if (S.takedownOff) { const b = root.querySelector('[data-km-takedown]'); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); }
      if (p) { p.userPaused = true; p.pause(); p.seek(S.T); }
      const target = fig || (S.player === 'cycle' ? root.querySelector('[data-km="cycle"]') : S.player === 'hold' ? root.querySelector('.km-hold__hold') : S.player === 'carrier' ? root.querySelector('[data-km="carrier"]') : root.querySelector('[data-km="path-flat"]'));
      if (target) target.scrollIntoView({ block: 'center' });
    });
  }
  reg.counts = out;
}
export function mountHowto(root = document) {
  const reg = { notation: {}, minichart: {}, bedorder: {}, startfinish: {}, shaping: {}, colour: {}, faults: {} };
  mountNotation(root, reg.notation);
  mountBedOrder(root, reg.bedorder);
  mountMiniChart(root, reg.minichart);
  mountStartFinish(root, reg.startfinish);
  mountShaping(root, reg.shaping);
  mountColour(root, reg.colour);
  mountFaults(root, reg.faults);
  return reg;
}
