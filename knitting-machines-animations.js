// Field Notes No. 05, "Needle by Needle": what each animation shows. The frame is knitting-machines-scene.js.
import { Cloth, Ring, P, HC, EYE, XA, HEIGHT, slope } from './knitting-machines-yarn.js';
import { mountScene, HUE } from './knitting-machines-scene.js';
import { Sweater, N } from './knitting-machines-sweater.js';
import { BedMap, SoFar } from './knitting-machines-sweater-map.js';
import { WarpKnit } from './knitting-machines-warp.js';

// COLOUR. Where there is one yarn, the newest row is light teal and older rows are petrol: a row turns dark needle by needle, as each needle goes
// up for the next one. Where there are several, each yarn has its own colour. LETTERS are loops and nothing else: a loop keeps its letter for
// good, and A, the one to follow, is plum. Yarns, carriers and feeders have numbers.
const SHADES = Array.from({ length: 13 }, (_, i) => '#' + [1, 3, 5].map(k => Math.round(parseInt(HUE.passive.slice(k, k + 2), 16) * (1 - i / 12) + parseInt(HUE.active.slice(k, k + 2), 16) * i / 12).toString(16).padStart(2, '0')).join(''));
const shade = ({ id, c }, { p, d, X }) => SHADES[c > p.c0 ? 12 : c < p.c0 || c < 1 ? 0 : !p.yarn ? 12 : !id ? 0 : Math.round(12 * (1 - slope((d * (X - +id.split('.')[1].slice(1)) + 3.4) / 1.8)))];
const look = tags => Object.assign((l, m) => { const tag = tags[l.id]; return { tag, c: tag === 'A' ? HUE.follow : shade(l, m) }; }, { tags });
// the time at which the carriage is xi pitches past needle k (n needles, pass going d, starting at t0)
const when = (k, xi, { d = 1, n = 7, t0 = 0 } = {}) => t0 + (d > 0 ? k + xi - XA : n - 1 - k + xi - XA);

// ------------------------------------------------------------------------------------------------
// the usual two views: the row from the operator's side and above, and beside it either one needle cut out and seen from
// the right (side), or the fabric from the operator's side with the beds left out (fabric)
// ------------------------------------------------------------------------------------------------
const BED = 16, S45 = Math.SQRT1_2;            // the beds are drawn this far back from the gap; they slope 45 degrees
export const SPAN = n => [-2.1 * P, (n + 1.1) * P];
// k: the needle that is cut out, or cut: the place of the cut (in pitches) at a moment. title: what the second view says it
// shows at a moment. tags: the loops that carry a letter (or each program has its own). parts: which parts of the needle are named in the view from the side.
// carrier(m): what the carrier is called
function rowViews(K, S, host, { n, k, cut = () => k, el = 58, main, side, fabric, tags: letters = {}, title, parts = [], carrier = () => 'carrier' }) {
  const { THREE } = K, plane = (x, y, z, c) => new THREE.Plane(new THREE.Vector3(x, y, z), c), views = [], redraw = () => S.player.redraw(), span = SPAN(n), mid = (span[0] + span[1]) / 2, sin = Math.sin(el * Math.PI / 180), cos = Math.cos(el * Math.PI / 180);
  // (how far up the highest needle of the program comes and how far over the gap; what each view has to hold)
  const foot = BED * S45, low = S.cloth.grows ? S.cloth.passes.length : 0, size = ({ upper, back, passes, courses }) => {
    const top = passes.some(p => Object.values(p.op || {}).includes('GIVE')) ? upper ? HEIGHT.UP : HEIGHT.TRANSFER : HEIGHT.CLEAR, tip = (top + 2.2) * S45, left = upper ? 16.4 : Math.max(foot + 1.2, tip - 4.2), right = Math.max(tip, back.length ? 5 + foot : 0) + 0.8;
    return { main: [span[0] - mid, span[1] - mid, upper ? -19.2 : -foot * (cos + sin) - 0.6, tip * (cos + sin) + 0.6], side: [-left, right, -14, tip + 0.8], fabric: [-(n + 0.9) * P / 2, (n + 0.9) * P / 2, -(courses + low) * HC - 3.4, tip + 2] };
  };
  // (cut off square at the end of the beds; and, where this is a piece of a wider fabric, half way to the next needle on both sides)
  const sides = S.cloth.edged ? [] : [plane(1, 0, 0, P / 2), plane(-1, 0, 0, (n - 0.5) * P)], ends = [plane(0, S45, -S45, BED), plane(0, S45, S45, BED + 5 * S45), ...sides], all = () => S.drawn[S.key], idle = (bed, on, of = () => true) => { const q = all().idle[bed]; if (q) { q[0].visible = on; q[1].forEach((g, k) => { g.visible = on && of(k); }); } };
  const show = of => { for (const q of all().byId.values()) q.g.visible = of(q); }, { upper } = S.cloth, box = size(S.cloth); let fits = S.cloth;
  const a = host(main), v = a && K.makeView(a, { at: [mid, 0, 0], box: box.main, fit: 'x', az: 0, el, clip: upper ? [ends[0], plane(0, 0, 1, 23)] : ends, redraw, before: () => { idle('B', false); idle('O', false); } }); if (v) views.push(v);
  // the cut: a slab a needle wide, and in it only the needles that stand in it whole
  // (and the carrier only while its eyelet does: else slivers of it hang in the air)
  const L = plane(1, 0, 0, 0), R = plane(-1, 0, 0, 0), b = side && host(side); let x = k * P, w = null, car = null; const near = q => Math.abs(q - x) < 2.3;
  if (b) views.push(w = K.makeView(b, { at: [x, 0, 0], box: box.side, low: -21, pad: () => [0, 0, 0, upper ? 16 : 28], az: 90, el: 0, clip: [...ends, L, R], redraw, before: () => { L.constant = -(x - 2.9); R.constant = x + 2.9; show(q => near(q.x)); idle('B', true, k => near(k * P)); idle('O', true, k => near(k * P)); const D = all(); car = [D.carrier.visible, D.feed.mesh.visible]; if (Math.abs(D.carrier.position.x - x) > 1.2) D.carrier.visible = D.feed.mesh.visible = false; }, after: () => { show(() => true); const D = all(); [D.carrier.visible, D.feed.mesh.visible] = car; } }));
  const c = fabric && host(fabric); if (c) views.push(K.makeView(c, { at: [(n - 1) * P / 2, 0, -2], box: box.fabric, az: 0, el: 6, clip: [plane(0, 0, -1, 9.2), ...sides], redraw, before: () => { const D = all(); D.front.g.visible = false; if (D.back) D.back.g.visible = false; show(q => q.bed === 'F'); D.carrier.visible = D.feed.mesh.visible = false; }, after: () => { const D = all(); D.front.g.visible = true; if (D.back) D.back.g.visible = true; show(() => true); } }));
  for (const q of views) q.onTurn = S.turned; const say = title && (b || c).querySelector('.km-3d__vt');
  return { views, draw(m, now, D) {
    const { cloth } = S, tags = S.now_.tags || letters, d = D.draw(m), B = cloth.bb, two = cloth.back.length > 0; if (fits !== cloth) { fits = cloth; const q = size(cloth); if (v) v.o.box = q.main; if (w) w.o.box = q.side; for (const q of views) q.frame(); }
    x = cut(m) * P; if (say) { const t = title(m); if (say.textContent !== t) say.textContent = t; }
    // (the back bed's name stands behind that bed, above where the carrier passes, and on the side a racked bed leaves free; above: this many mm up in the picture)
    if (v) {
      const to = cloth.passes.some(p => p.rack) ? -1 : 1, above = (x, h, z) => [x, (h + z * sin) / cos, z], still = !v.turned, e = d.eye;
      if (upper) v.lab('back', 'back upper', K.onBed(B, (n - 1.2) * P, -13.4, 0), above((n - 1.2) * P, 24.4, -20), still); else v.lab('back', 'back bed', K.onBed(B, (to < 0 ? 0.2 + cloth.rack(m) : n - 0.85) * P, -BED + 1.5, 0), above((to < 0 ? -1.05 : n + 0.4) * P, 12.9, -16), still && two);
      v.lab('front', (upper ? 'front lower' : 'front bed').replace(' ', v.cw < 560 ? '\n' : ' '), K.onBed('F', (n - 0.38) * P, -BED / 2, 0), 'r', still, '', false);
      v.lab('carrier', carrier(m), e ? [e[0], e[1] + 7.6, e[2]] : [0, 0, 0], -1, still && !!e && (cloth.edged || e[0] > -P / 2 && e[0] < (n - 0.5) * P));
    }
    if (w) {
      const still = !w.turned, at = bed => d.needles.find(q => q.bed === bed && near(q.x)), no = (bed, name) => { const q = at(bed); return q ? `${name}\nneedle ${q.k + 1}` : name; };
      if (!upper) { w.lab('f', no('F', 'front bed'), K.onBed('F', x, -BED + 1, -3), 1, still, '', false); w.lab('b', no('B', 'back bed'), K.onBed('B', x, -BED + 1, -3), 1, still && two, '', false); }
      else { w.lab('f', 'front lower', K.onBed('F', x, -13, -3), 1, still, '', false); w.lab('b', 'back lower', K.onBed('B', x, -13, -3), 1, still, '', false); w.lab('o', 'front upper', [x, 11.4, 12.6], [x, 11.4, 12.6], still, '', false); w.lab('u', 'back upper', [x, 6.2, -17], [x, 6.2, -17], still, '', false); }
      const f = at('F'), part = (id, u, o, on = true) => parts.includes(id) && w.lab(id, id, f ? K.onBed('F', x + (id === 'spring' ? 2.1 : 0), f.u + u, o) : [0, 0, 0], 'l', still && !!f && on); part('hook', 0.9, 2.2); part('latch', -7.2 + 4 * Math.cos(f ? f.th : 0), -0.5 + 4 * Math.sin(f ? f.th : 0)); part('spring', -19.6, -0.6, !!f && f.leaf > 0.9);
      // a letter points at the part of its loop nearest to where it hangs that no other yarn covers (the eye is on the right: the larger x is in
      // front); a loop off the needles that the fabric hides altogether has none
      const shown = []; if (still) for (const y of d.yarns) y.drawn.forEach((q, i, l) => { const n = l[i + 1], e = x + 2.9; if (Math.abs(q[0] - x) < 2.9) shown.push([q, q]); if (n && (q[0] < e) !== (n[0] < e)) { const f = (e - q[0]) / (n[0] - q[0]); shown.push([q.map((v, k) => v + (n[k] - v) * f), q]); } });
      const aim = own => { const mine = new Set(own.strand), l = own.filter(q => Math.abs(q[0] - x) < 2.85), room = l.map(q => shown.reduce((d, [r, of]) => r[0] > q[0] + 0.4 && !mine.has(of) ? Math.min(d, Math.hypot(r[1] - q[1], r[2] - q[2])) : d, 9)), i = room.findIndex(d => d > 0.68), most = Math.max(...room); return l[i >= 0 ? i : own.held || most > 0.5 ? room.indexOf(most) : -1]; };
      // (only a loop whose needle, the one that has it or had it last, stands in the cut. With four beds the letters stand between the two front
      // beds, where nothing moves)
      Object.keys(tags).forEach((id, i) => { const p = still && near(cloth.place(cloth.keeper(id, m), m) * P) && aim(d.loops.get(id) || []); w.lab('loop ' + id, tags[id], p || [0, 0, 0], upper ? [x, -4 - 3.6 * i, 18] : 'l', !!p); });
    }
    for (const q of views) q.render(D.scene); return d;
  } };
}
// a drawing of a cloth: bright: the needles to follow
const clothOf = (lk, bright = []) => (K, cloth) => new K.ClothDrawing(K.newScene(), cloth, { look: lk, len: BED + 8, bright });
const KEY = { a: ['disc', HUE.follow, 'loop A, the one to follow'], now: ['line', HUE.active, 'the newest row'], old: ['line', HUE.passive, 'the rows before it'] };

// ------------------------------------------------------------------------------------------------
// ANIMATION 1: how a needle knits. Seven needles, a row each way; needle 4 is the one to follow
// ------------------------------------------------------------------------------------------------
const PASS = (n, xb = 5.55) => n - 1 + xb - XA;           // how long a pass over n needles takes
function cycle(root) {
  const n = 7, k = 3, F = 'F' + k, at = xi => when(k, xi), lk = look({ ['0.' + F]: 'A', ['1.' + F]: 'B', ['2.' + F]: 'C' });
  return mountScene(root, {
    name: 'cycle', still: 0.3, key: [KEY.a, KEY.now, KEY.old], cloth: new Cloth({ n, edged: true, courses: 6, passes: [{ d: 1 }, { d: -1 }, { d: 1 }] }), data: ['plain'], attach: (c, [p]) => Object.assign(c, p),
    steps: [
      { t: [at(-3.6), at(-3.3)], s: 1.6 }, { t: [at(-3.3), at(-1.3)], s: 4 }, { t: [at(-1.3), at(0.45)], s: 3.2 }, { t: [at(0.45), at(0.98)], s: 2.6 }, { t: [at(0.98), at(1.68)], s: 2.6 }, { t: [at(1.68), at(4.9)], s: 4 },
      { t: [at(4.9), PASS(n) * 2 + at(-3.6)], s: 7 },
    ],
    map: { span: SPAN(n), levels: ['clear', 'rest', 'knock'], look: lk, follow: [F] }, drawing: clothOf(lk, [F]),
    views: (K, S, host) => rowViews(K, S, host, { n, k, main: 'cycle-main', side: 'cycle-side', tags: lk.tags, parts: ['hook', 'latch'] }),
  });
}

// ------------------------------------------------------------------------------------------------
// ANIMATION 2: what else a needle can do. Needle 4 knits, tucks, misses, or hands its loop to the back bed; then a plain row
// ------------------------------------------------------------------------------------------------
function actions(root) {
  const n = 7, k = 3, F = 'F' + k, B = 'B' + k, at = xi => when(k, xi), p1 = PASS(n), back2 = xi => when(k, xi, { d: -1, n, t0: p1 });
  // letters: the loops of needle 4, by the row they are made in and the needle that makes them
  const program = (letters, passes, clip, steps, back = []) => { const lk = look(letters); return { cloth: new Cloth({ n, back, edged: true, courses: 6, passes }), steps, tags: letters, map: { look: lk, follow: back.length ? [F, B] : [F], float: clip === 'miss' && F, levels: [...(back.length ? ['transfer'] : []), 'clear', 'tuck', 'rest', 'knock'] }, data: clip ? ['plain', clip] : ['plain'], attach: (c, [p, w]) => { Object.assign(c, p); w && c.lay([{ clip: w, k: 1 }]); }, drawing: clothOf(lk, [F, B]) }; };
  const row2 = { t: [at(4.9), p1, back2(-3.7), back2(5.2)], s: [0.6, 0.6, 7] }, G = PASS(n, 7.3), b3 = xi => when(k + 0.25, xi, { d: -1, n, t0: G });      // (the carriage runs on to the end of the bed and turns: quickly)
  return mountScene(root, {
    name: 'actions', still: 0.3, key: [KEY.a, KEY.now, KEY.old],
    variants: {
      knit: program({ '0.F3': 'A', '1.F3': 'B', '2.F3': 'C' }, [{ d: 1 }, { d: -1 }], null, [{ t: [at(-3.8), at(-1.3)], s: 4 }, { t: [at(-1.3), at(0.5)], s: 3 }, { t: [at(0.5), at(4.9)], s: 5 }, row2]),
      tuck: program({ '0.F3': 'A', '1.F3': 'B', '2.F3': 'C' }, [{ d: 1, op: { [F]: 'T' } }, { d: -1 }], 'tuck', [{ t: [at(-3.8), at(-1.3)], s: 4 }, { t: [at(-1.3), at(0.5)], s: 3 }, { t: [at(0.5), at(4.9)], s: 5 }, row2]),
      miss: program({ '0.F3': 'A', '2.F3': 'B' }, [{ d: 1, op: { [F]: 'M' } }, { d: -1 }], 'miss', [{ t: [at(-3.8), at(-1.3)], s: 3 }, { t: [at(-1.3), at(4.9)], s: 6 }, row2]),
      transfer: program({ '0.F3': 'A', '1.B3': 'B', '2.B3': 'C' }, [{ d: 1, yarn: false, xb: 7.3, op: { [F]: 'GIVE', [B]: 'TAKE' } }, { d: -1, op: { [F]: '-', [B]: 'K' } }, { d: 1, op: { [F]: '-', [B]: 'K' } }], 'transfer', [{ t: [at(-3.6), at(-0.6)], s: 4.5 }, { t: [at(-0.6), at(1)], s: 3.5 }, { t: [at(1), at(4.6)], s: 5.5 }, { t: [at(4.6), at(7)], s: 3 }, { t: [at(7), G, b3(-3.8), b3(4.9)], s: [0.5, 0.5, 9] }], [...Array(n).keys()]),
    },
    map: { span: SPAN(n) },
    views: (K, S, host) => rowViews(K, S, host, { n, k, el: 66, main: 'actions-main', side: 'actions-side', parts: ['latch', 'spring'] }),
  });
}

// ------------------------------------------------------------------------------------------------
// ANIMATION 3: holding. Needles 1 to 4 keep their loops while 5 to 8 knit two short rows; then all of them knit again
// ------------------------------------------------------------------------------------------------
function hold(root) {
  const n = 8, H = Object.fromEntries([0, 1, 2, 3].map(k => ['F' + k, 'H'])), sag = { from: 1, to: 6, by: 0.4, low: -5 }, lk = look({ '0.F3': 'A' }), p1 = PASS(n), p2 = 2 * p1;
  return mountScene(root, {
    name: 'hold', still: 0.62, key: [KEY.a, KEY.now, KEY.old], cloth: new Cloth({ n, edged: true, courses: 6, grows: true, passes: [{ d: -1, op: H, sag, to: 2.4 }, { d: 1, op: H, sag, from: 2.4 }, { d: -1 }] }), data: ['plain', 'hold'], attach: (c, [p, w]) => { Object.assign(c, p); c.lay([{ clip: w, k: 0 }]); },
    steps: [
      { t: [0, when(4, 5, { d: -1, n })], s: 8 }, { t: [when(4, 5, { d: -1, n }), p1, when(4, -3.5, { t0: p1 }), when(7, 5, { t0: p1 })], s: [0.8, 1.2, 8] },
      { t: [when(7, 5, { t0: p1 }), p2, p2 + p1], s: [0.4, 11] },
    ],
    map: { span: SPAN(n), levels: ['clear', 'rest', 'knock'], look: lk, follow: ['F3', 'F4'] }, drawing: clothOf(lk, ['F3']),
    views: (K, S, host) => rowViews(K, S, host, { n, k: 3, main: 'hold-main', fabric: 'hold-fabric', tags: lk.tags }),
  });
}

// ------------------------------------------------------------------------------------------------
// ANIMATION 4: two carriers, two rows each. The strip shows the whole bed; the 3D views the seven needles in its frame
// ------------------------------------------------------------------------------------------------
function carriers(root) {
  // the bed has N needles; needle 0 of the close-up is the bed's needle `at`. The carriage turns E needles past the close-up
  const n = 7, N = 31, at = 12, E = at + 6, pass = n - 1 + 2 * E, C = { 1: { name: '1', colour: HUE.one, park: -3 }, 2: { name: '2', colour: HUE.two, park: -5 } }, right = N + 2 - at, whose = c => Math.floor((c - 1) / 2) % 2 === 0 ? '1' : '2', lk = l => ({ c: C[whose(l.c)].colour }), named = m => 'carrier ' + m.p.by;
  const row = (by, d) => ({ d, by, xa: -E, xb: E, from: d > 0 ? C[by].park - at : right, to: d > 0 ? right : C[by].park - at });
  // (the way to the seven needles and away from them goes quicker)
  const step = i => { const t0 = i * pass, t1 = t0 + E + XA; return { t: [t0, t1, t1 + PASS(n), t0 + pass], s: [1.6, 5.4, 1.6] }; };
  // (what the two carriers do, in words)
  const extra = m => ['1', '2'].map(c => ['carrier ' + c, m.p.by === c ? `lays row ${m.p.i + 1}, going ${m.d > 0 ? 'right' : 'left'}` : 'waits at the left, its yarn uncut']);
  return mountScene(root, {
    name: 'carrier', still: 0.62, key: [['line', HUE.one, 'yarn of carrier 1'], ['line', HUE.two, 'yarn of carrier 2']], cloth: new Cloth({ n, courses: 7, passes: [row('1', 1), row('1', -1), row('2', 1), row('2', -1)] }), data: ['plain'], attach: (c, [p]) => { c.knit = p.knit; },
    steps: [0, 1, 2, 3].map(step), strip: { n: N, at, carriers: C, yarn: whose, rows: 6 },
    map: { span: SPAN(n), levels: ['clear', 'rest', 'knock'], look: lk, count: k => k + at + 1, eye: named, extra }, drawing: clothOf(lk),
    views: (K, S, host) => rowViews(K, S, host, { n, k: 3, main: 'carrier-main', fabric: 'carrier-fabric', carrier: named }),
  });
}

// ------------------------------------------------------------------------------------------------
// ANIMATION 5: a circular machine, 144 needles and three feeders. One view stays at feeder 2, the other shows all of it; follow
// needle 1 for one turn
// ------------------------------------------------------------------------------------------------
function circular(root) {
  const ring = new Ring({ N: 144, every: 48 }), F = ring.feeders, n = ring.n, h = n / 2 * P, at = q => ring.lead + q, of = c => ((c % F) + F) % F, colours = [HUE.one, HUE.two, HUE.three], lk = l => ({ c: colours[of(l.c)], tag: l.id && l.id.endsWith('.F0') ? 'ABCD'[l.c] : undefined }), wide = (n + 4) * P;
  // (needle 1 while it is away from feeder 2: at which feeder, or on its way to which, and its last loop)
  const away = m => { const x = m.t - ring.lead, j = Math.round(x / ring.every), dx = x - j * ring.every, no = q => of(q + 1) + 1, l = { id: `${j + (dx > 0.5 ? 1 : 0)}.F0`, c: j + (dx > 0.5 ? 1 : 0) }, q = lk(l); return [Math.abs(dx) < 4 ? `knits at feeder ${no(j)}` : `on its way to feeder ${no(dx > 0 ? j + 1 : j)}`, [[q.tag, q.c, 'in the hook']]]; };
  return mountScene(root, {
    name: 'circ', still: 0.24, key: colours.map((c, i) => ['line', c, `yarn of feeder ${i + 1}`]), cloth: ring, data: ['plain'], attach: (c, [p]) => { c.knit = p.knit; },
    steps: [{ t: [at(-4.9), at(-3.4)], s: 1.8 }, { t: [at(-3.4), at(-0.9)], s: 3.4 }, { t: [at(-0.9), at(0.6)], s: 3 }, { t: [at(0.6), at(3.6)], s: 4 }, { t: [at(3.6), at(ring.N - 4.9)], s: 14 }],
    map: { span: [-wide / 2, wide / 2], levels: ['clear', 'rest', 'knock'], look: lk, bed: 'cylinder', eye: () => 'feeder 2', follow: ['F0'], away }, drawing: (K, cloth) => new K.RingDrawing(K.newScene(), K.newScene(), cloth, { look: lk, colours, len: BED + 8 }),
    views: (K, S, host) => {
      const { THREE } = K, r = ring.radius, e = h / r, redraw = () => S.player.redraw(), cut = s => new THREE.Plane(new THREE.Vector3(s * Math.cos(e), 0, Math.sin(e)), 0), views = [];
      const a = host('circ-main'), v = a && K.makeView(a, { at: [0, 0, r - 1], box: [-wide / 2, wide / 2, -17, 18.5], fit: 'x', az: 0, el: 58, clip: [cut(1), cut(-1), new THREE.Plane(new THREE.Vector3(0, 1, 0), BED)], redraw }), b = host('circ-whole'), w = b && K.makeView(b, { at: [0, -30, 0], box: [-129, 129, -152, 140], pad: () => [18, 18, 20, 20], az: 0, el: 34, redraw });
      for (const q of [v, w]) if (q) { q.onTurn = S.turned; views.push(q); }
      return { views, draw(m, now, D) {
        const d = D.draw(m), one = d.needles.find(q => q.k === 0 && !q.out); if (v) { v.lab('feeder', 'feeder 2', ring.bent([0, EYE.y + 4, EYE.z]), -1, !v.turned); v.lab('one', 'needle 1', one ? ring.round(one.x, -BED, 0.9) : [0, 0, 0], 1, !!one && !v.turned); v.lab('turn', 'the cylinder turns \u2192', [h - 2 * P, 22, r - 1], [h - 2 * P, 22, r - 1], !v.turned, '', false); v.render(D.scene); }
        if (w) { D.posts.forEach((p, i) => w.lab('feeder' + i, `feeder ${i + 1}`, i === 1 ? ring.round(0, -30, 9) : p, i === 1 ? 1 : -1, !w.turned)); w.lab('one', 'needle 1', D.at, D.at.z > 0 ? 1 : -1, !w.turned); w.render(D.far); } return d;
      } };
    },
  });
}

// ------------------------------------------------------------------------------------------------
// ANIMATION 6: a loop moves one needle to the side: across, the back bed shifts, back, and the next row
// ------------------------------------------------------------------------------------------------
function sideways(root) {
  const n = 7, k = 3, back = [...Array(n).keys()], lk = look({ ['0.F' + k]: 'A', ['0.F' + (k + 1)]: 'B', ['1.F' + (k + 1)]: 'C' }), follow = ['F' + k, 'B' + k, 'F' + (k + 1)], G = PASS(n, 7.3), r = 2.4, t1 = G + r, t2 = t1 + G, t3 = t2 + r;
  const a = xi => when(k, xi), b = xi => when(k + 1.25, xi, { d: -1, n, t0: t1 }), c = (k, xi) => when(k, xi, { t0: t3 });
  return mountScene(root, {
    name: 'twobed', still: 0.42, key: [KEY.a, KEY.now, KEY.old], data: ['plain', 'sideways'], attach: (c, [p, w]) => { Object.assign(c, p); c.lay([{ clip: w, k: 1 }]); },
    cloth: new Cloth({ n, back, edged: true, courses: 6, passes: [{ d: 1, yarn: false, xb: 7.3, op: { ['F' + k]: 'GIVE', ['B' + k]: 'TAKE' } }, { rack: [0, 1] }, { d: -1, yarn: false, xb: 7.3, op: { ['B' + k]: 'GIVE', ['F' + (k + 1)]: 'TAKE' } }, { rack: [1, 0] }, { d: 1 }] }),
    steps: [{ t: [a(-3.6), a(6.6), G], s: [9, 0.5] }, { t: [G, t1], s: 3 }, { t: [t1, b(-3.6), b(6.6), t2], s: [0.4, 9, 0.5] }, { t: [t2, t3], s: 2.4 }, { t: [t3, c(k, -3.6), c(k + 1, 5), t3 + PASS(n)], s: [0.5, 9, 0.8] }],
    map: { span: SPAN(n), levels: ['transfer', 'clear', 'rest', 'knock'], look: lk, follow }, drawing: clothOf(lk, follow),
    views: (K, S, host) => rowViews(K, S, host, { n, k, el: 66, main: 'twobed-main', side: 'twobed-side', tags: lk.tags, parts: ['spring'], cut: m => m.p.i < 2 && S.cloth.rack(m) < 0.25 ? k : k + 1, title: m => `Front needle ${m.p.i < 2 && S.cloth.rack(m) < 0.25 ? k + 1 : k + 2} from the side` }),
  });
}

// ------------------------------------------------------------------------------------------------
// ANIMATION 7: four beds. One loop goes up to the back upper bed, is knitted there, and comes back down, in one stroke
// ------------------------------------------------------------------------------------------------
function fourbed(root) {
  const n = 7, k = 3, F = 'F' + k, U = 'U' + k, back = [...Array(n).keys()], lk = look({ ['0.' + F]: 'A', ['1.' + U]: 'B' }), G = PASS(n, 7.3), t1 = G, t2 = t1 + PASS(n), a = xi => when(k, xi), b = xi => when(k, xi, { t0: t1 }), c = xi => when(k + 0.25, xi, { t0: t2 });
  return mountScene(root, {
    name: 'fourbed', still: 0.36, key: [KEY.a, KEY.now, KEY.old], data: ['plain', 'fourbed'], attach: (c, [p, w]) => { Object.assign(c, p); c.lay([{ clip: w, k: 1 }]); },
    cloth: new Cloth({ n, back, upper: true, edged: true, courses: 6, passes: [{ d: 1, yarn: false, xb: 7.3, op: { [F]: 'GIVE', [U]: 'TAKE' } }, { d: 1, op: { [F]: '-', [U]: 'K' } }, { d: 1, yarn: false, xb: 7.3, op: { [U]: 'GIVE', [F]: 'TAKE' } }] }),
    steps: [{ t: [a(-3.6), a(6.6), G], s: [9, 0.5] }, { t: [t1, b(-3.4), b(5.2), t2], s: [0.5, 9, 0.6] }, { t: [t2, c(-3.6), c(6.6), t2 + G], s: [0.5, 9, 0.5] }],
    map: { span: SPAN(n), levels: ['transfer', 'clear', 'rest', 'knock'], look: lk, follow: [F, U] }, drawing: clothOf(lk, [F, U]),
    views: (K, S, host) => rowViews(K, S, host, { n, k, el: 75, main: 'fourbed-main', side: 'fourbed-side', tags: lk.tags }),
  });
}

// ------------------------------------------------------------------------------------------------
// ANIMATION 8: a sweater, on four beds or on two. The whole machine, every loop on its needle, and the sweater so far
// ------------------------------------------------------------------------------------------------
function sweater(root) {
  const hue = { b: HUE.three, a: HUE.one, c: HUE.two }, program = beds => { const s = new Sweater(beds); return { cloth: s, steps: s.steps, data: [], attach() {}, drawing: K => new K.MachineDrawing(K.newScene(), s, { needles: N, hue }) }; };
  return mountScene(root, {
    name: 'garment', still: 0.14, variants: { four: program(4), two: program(2) }, map: (h, c) => new BedMap(h, c, { hue }), strip: (h, c) => new SoFar(h, c, { hue }),
    views: (K, S, host) => {
      const a = host('garment-main'), v = a && K.makeView(a, { at: [13, -41, 0], box: [-149, 137, -92, 112], pad: v => [0, v.cw > 560 ? 122 : 0, 22, 20], az: -20, el: 30, redraw: () => S.player.redraw() }), W = N / 2 * P; if (v) v.onTurn = S.turned;
      return { views: v ? [v] : [], draw(m, now, D) {
        D.draw(m); if (!v) return; const { four } = S.cloth, still = !v.turned, names = still && v.cw > 560, L = D.lab, at = (x, y, z) => [x, y, z]; v.lab('car', m.p.kind === 'stroke' ? 'carriage' : '', at(D.X(m.X ?? 0), 43, 0), -1, still && m.p.kind === 'stroke'); v.lab('carr', 'carriers', at(D.X(m.at[2]), 37, 0), -1, still);
        v.lab('bl', four ? 'back lower bed' : 'back bed', at(W + 4, -3, -13), 'r', names); v.lab('bu', 'back upper bed', at(W + 4, 10, -30), 'r', names && four); v.lab('fu', 'front upper bed', at(W + 4, 12, 15), 'r', names && four); v.lab('fl', four ? 'front lower bed' : 'front bed', at(W + 4, -14, 24), 'r', names);
        for (const [p, t] of [['b', 'sleeve'], ['a', 'body'], ['c', 'sleeve']]) v.lab(p, t, L[p] || [0, 0, 0], 1, still && !!L[p]); v.render(D.scene);
      } };
    },
  });
}

// ------------------------------------------------------------------------------------------------
// ANIMATION 9: weft and warp on the same needles, side by side. While the warp needles make four rows the carrier makes two
// ------------------------------------------------------------------------------------------------
function weftWarp(root) {
  // (the carriage is under way at the start: its carrier comes to the first needle when the guides swing in on the other side)
  const n = 7, courses = 5, weft = new Cloth({ n, courses, passes: [{ d: 1, xa: -1.9 }, { d: -1 }] }), warp = new WarpKnit({ n, courses }), two = weft.length, cloth = { weft, warp, when: t => ({ t, weft: weft.when(Math.min(two - 1e-6, t / 4 * two)), warp: warp.when(Math.min(4 - 1e-6, t)) }) };
  return mountScene(root, {
    name: 'weftwarp', still: 0.2, cloth, data: ['plain', 'warp'], attach: (c, [p, w]) => { weft.knit = p.knit; warp.warp = w; },
    steps: [{ t: [0, 0.2], s: 3 }, { t: [0.2, 0.53], s: 5 }, { t: [0.53, 1], s: 5 }, { t: [1, 4], s: 16 }],
    drawing: K => ({ weft: new K.ClothDrawing(K.newScene(), weft, { look: look({}), len: BED, backBed: false }), warp: new K.WarpDrawing(K.newScene(), warp, { colours: [HUE.one, HUE.two, HUE.three] }) }),
    views: (K, S, host) => {
      const { THREE } = K, plane = (x, z, c) => new THREE.Plane(new THREE.Vector3(x, 0, z), c), o = { at: [(n - 1) * P / 2, -2.8, -2], box: [-(n + 1.6) * P / 2, (n + 1.6) * P / 2, -24.8, 21.4], pad: () => [0, 0, 20, 0], az: 0, el: 12, redraw: () => S.player.redraw() }, V = {};
      // (a piece of a wider fabric, cut off half way to the next needle: on the warp side just past the guides, which stand there)
      for (const [k, more] of [['weft', 0], ['warp', 0.7]]) { const h = host(k); if (h) { V[k] = K.makeView(h, { ...o, clip: [plane(0, -1, 9.2), plane(1, 0, P / 2 + more), plane(-1, 0, (n - 0.5) * P + more)] }); V[k].onTurn = S.turned; } }
      return { views: Object.values(V), draw(m, now, D) {
        const a = D.weft.draw(m.weft), b = D.warp.draw(m.warp), e = a.eye, g = b.guides[3]; D.weft.front.g.visible = false; for (const q of D.weft.byId.values()) q.plain();
        if (V.weft) { V.weft.lab('c', 'carrier', e ? [e[0], e[1] + 7.6, e[2]] : [0, 0, 0], -1, !!e && e[0] > -P / 2 && e[0] < (n - 0.5) * P && !V.weft.turned); V.weft.render(D.weft.scene); }
        if (V.warp) { V.warp.lab('g', 'a guide for each yarn', K.onBed('F', g.x, g.u + 5, g.n), -1, !V.warp.turned); V.warp.render(D.warp.scene); } return { weft: a, warp: b };
      } };
    },
  });
}

// ------------------------------------------------------------------------------------------------
// CASTING ON and BINDING OFF (section 12): the loop map alone. The notation beside it lights up with the step
// ------------------------------------------------------------------------------------------------
const along = (root, of) => now => root.closest('.km-sf__step').querySelectorAll('[data-sf-passes] .km-pass').forEach((f, i) => f.classList.toggle('is-on', i === of(now.i)));
function castOn(root) {
  const n = 8, some = odd => Object.fromEntries([...Array(n).keys()].map(k => ['F' + k, k % 2 === odd ? 'T' : 'M'])), T = PASS(n);
  return mountScene(root, {
    name: 'caston', still: 0.24, cloth: new Cloth({ n, bare: true, edged: true, passes: [{ d: 1, op: some(0) }, { d: -1, op: some(1) }, { d: 1 }] }),
    steps: [0, 1, 2].map(i => ({ t: [i * T, (i + 1) * T], s: 7 })), map: { span: SPAN(n), levels: ['clear', 'tuck', 'rest', 'knock'], look: look({}) }, each: along(root, i => i),
  });
}
function bindOff(root) {
  // one stitch of it: the loop goes to the back bed, one needle over, and down again; then the needle that has two loops knits
  const n = 8, only = k => Object.fromEntries([...Array(n).keys()].map(j => ['F' + j, j === k ? 'K' : 'M'])), passes = [], add = p => { passes.push(p); }; let d = -1; const turn = () => (d = -d);
  for (let k = 0; k < n - 1; k++) { add({ d: turn(), yarn: false, xb: 7.3, op: { ['F' + k]: 'GIVE', ['B' + k]: 'TAKE' } }); add({ rack: [0, 1] }); add({ d: turn(), yarn: false, xb: 7.3, op: { ['B' + k]: 'GIVE', ['F' + (k + 1)]: 'TAKE' } }); add({ rack: [1, 0] }); { const q = k + 1, to = turn(); add({ d: to, op: only(q), ...(to > 0 ? { from: q - 2, to: q + 2 } : { from: q + 1, to: q - 1 }) }); } }     // (the carrier stays by the stitch: past the next needle, then back)
  // (each loop gets its letter when its turn comes: the one that moves, the one it is laid on, the new one)
  const T = {}; for (let j = 0; j < n - 1; j++) { T['0.F' + (j + 1)] = ['ABCDEFGHIJKLMNO'[2 * j + 1], 5 * j]; T[`${j + 1}.F${j + 1}`] = ['ABCDEFGHIJKLMNO'[2 * j + 2], 0]; } T['0.F0'] = ['A', 0]; const lk = (l, m) => { const q = T[l.id], tag = q && m.p.i >= q[1] ? q[0] : undefined; return { tag, c: tag === 'A' ? HUE.follow : shade(l, m) }; };
  const cloth = new Cloth({ n, back: [...Array(n).keys()], edged: true, passes }), P5 = cloth.passes, end = i => P5[i].t0 + P5[i].span;
  // a pass, slow only while the carriage is at the needle that moves (s seconds) and quick (q) on either side of it
  const pass = (i, k, s, q) => { const p = P5[i], at = xi => p.t0 + (p.d > 0 ? k + xi - p.xa : n - 1 - k + xi - p.xa), a = Math.max(p.t0, at(-3.4)), b = Math.min(end(i), at(p.yarn ? 4.6 : 6.5)); return { t: [a, b, end(i)], s: [q, s, q] }; };
  const run = list => list.reduce((o, { t, s }) => { o.t.push(...t); o.s.push(...s); return o; }, { t: [], s: [] }), whole = (i, s) => ({ t: [end(i)], s: [s] }), step = (from, l) => { const o = run(l); return { t: [from, ...o.t], s: o.s }; }, rest = [];
  for (let k = 1; k < n - 1; k++) { const i = k * 5; rest.push(pass(i, k, 0.9, 0.08), whole(i + 1, 0.45), pass(i + 2, k + 1.25, 0.9, 0.08), whole(i + 3, 0.4), pass(i + 4, k + 1, 0.9, 0.08)); }
  return mountScene(root, {
    name: 'bindoff', still: 0.3, cloth, steps: [step(0, [pass(0, 0, 4.5, 0.3)]), step(end(0), [whole(1, 2)]), step(end(1), [pass(2, 1.25, 4.5, 0.3), whole(3, 1.4)]), step(end(3), [pass(4, 1, 4.5, 0.3)]), step(end(4), rest), { t: [cloth.length, cloth.length], s: 3 }],
    map: { span: SPAN(n), levels: ['transfer', 'clear', 'rest', 'knock'], look: lk, follow: m => { const j = Math.min(n - 2, Math.floor(m.p.i / 5)); return ['F' + j, 'B' + j, 'F' + (j + 1)]; } }, each: along(root, i => [0, 1, 1, 2][i] ?? -1),
  });
}

// ------------------------------------------------------------------------------------------------
// THE COMPOUND NEEDLE beside the latch needle (section 02): the parts, how each hook shuts, where a loop can sit
// ------------------------------------------------------------------------------------------------
function compound(root) {
  const ease = v => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); }, cloth = { when: t => ({ t, shut: t > 1 ? ease((t - 1.12) / 0.5) * (1 - ease((t - 2) / 0.16)) : 0, loops: ease((t - 2.18) / 0.12) }) };
  return mountScene(root, {
    name: 'compound', still: 0.8, cloth, data: [], attach() {}, steps: [{ t: [0, 1], s: 6 }, { t: [1, 2], s: 8 }, { t: [2, 3], s: 7 }], drawing: K => new K.CompoundDrawing(K.newScene(), { a: HUE.follow, b: HUE.one }),
    views: (K, S, host) => {
      const a = host('compound'), v = a && K.makeView(a, { at: [-9.6, -0.4, 0], box: [-15.5, 10.6, -9.6, 11], pad: v => [0, v.cw > 620 ? 120 : 0, 22, 22], az: 26, el: 14, redraw: () => S.player.redraw() }); if (v) v.onTurn = S.turned;
      return { views: v ? [v] : [], draw(m, now, D) {
        const d = D.draw(m); if (!v) return; const i = now.i, on = !v.turned, up = D.y.latch, low = D.y.slide, th = K.latchAngle(m.shut), L = (id, text, p, side, show = true) => v.lab(id, text, p, side, on && show);
        L('l1', 'latch', [-7.2 + 4 * Math.cos(th), up - 0.5 + 4 * Math.sin(th), 0.3], -1, i < 2); L('l2', 'rivet', [-7.2, up - 0.5, 0.6], -1, i === 0); L('l3', 'hook', [0.4, up + 2.3, 0], -1, i < 2); L('l4', 'loop A in the hook', d.at.latch || [0, 0, 0], -1, i === 2);
        L('s1', 'slider', [d.slide - 8.6, low - 0.4, 0.8], 1, i < 2); L('s2', 'the slider\u2019s own butt', [d.slide - 16.6, low + 0.8, 0.8], 1, i < 2); L('s3', 'hook', [1, low + 0.2, 0], 1, i < 2); L('s4', 'loop A on the slider', d.at.A ? [d.at.A[0], low - 1, 1.75] : [0, 0, 0], 1, i === 2); L('s5', 'loop B in the hook', d.at.B ? [d.at.B[0], low - 2.4, 1.75] : [0, 0, 0], 1, i === 2);
        if (v.cw > 620) { v.lab('n1', 'latch needle', [2, up + 0.6, 0], 'r', on, '', false); v.lab('n2', 'compound needle', [2, low + 0.6, 0], 'r', on, '', false); }
        v.render(D.scene);
      } };
    },
  });
}

export const ANIMATIONS = { cycle, compound, actions, hold, carrier: carriers, circ: circular, twobed: sideways, fourbed, garment: sweater, caston: castOn, bindoff: bindOff, weftwarp: weftWarp };
export function mountAnimations(root = document) { for (const name in ANIMATIONS) { const r = root.querySelector(`[data-km="${name}"]`); if (r && r.classList.contains('km-an')) ANIMATIONS[name](r); } }
