// Field Notes No. 05, "Needle by Needle": what each animation shows. The frame is knitting-machines-scene.js.
import { Cloth, Ring, P, HC, EYE, XA, HEIGHT, PARK, PLY } from './knitting-machines-yarn.js';
import { mountScene, HUE } from './knitting-machines-scene.js';
import { Sweater, N } from './knitting-machines-sweater.js';
import { BedMap, SoFar } from './knitting-machines-sweater-map.js';
import { WarpKnit } from './knitting-machines-warp.js';

// yarn being laid is light teal, yarn already knitted petrol; the loop to follow is plum. Tagged loops keep their letter.
const look = tags => Object.assign((l, m) => { const tag = tags[l.id]; return { tag, c: tag && tag === 'A' ? HUE.follow : l.c === m.p.c0 + 1 ? HUE.active : HUE.passive }; }, { tags });
// the time at which the carriage is xi pitches past needle k (n needles, pass going d, starting at t0)
const when = (k, xi, { d = 1, n = 7, t0 = 0 } = {}) => t0 + (d > 0 ? k + xi - XA : n - 1 - k + xi - XA);

// ------------------------------------------------------------------------------------------------
// the usual two views: the row in perspective from the operator's side and above (drag turns it), and beside it either one needle cut out and seen from
// the right (side), or the fabric from the operator's side with the beds left out (fabric)
// ------------------------------------------------------------------------------------------------
const BED = 16, S45 = Math.SQRT1_2;            // the beds are drawn this far back from the gap; they slope 45 degrees
export const SPAN = n => [-2.1 * P, (n + 1.1) * P];
// k: the needle that is cut out, or cut: the place of the cut (in pitches) at a moment. title: what the second view says it
// shows at a moment. tags: the loops that carry a letter. top: how far out of its bed the highest needle of the program comes
function rowViews(K, S, host, { n, k, cut = () => k, el = 46, az = -18, main, side, fabric, top = HEIGHT.CLEAR, tags = {}, title, both = false }) {
  const { THREE } = K, plane = (x, y, z, c) => new THREE.Plane(new THREE.Vector3(x, y, z), c), views = [], redraw = () => S.player.redraw(), span = SPAN(n), mid = (span[0] + span[1]) / 2, { upper } = S.cloth;
  // (that needle's tip, how far up and how far over the gap)
  const tip = (top + 2.2) * S45, foot = BED * S45;
  // (cut off square at the end of the beds; and, where this is a piece of a wider fabric, half way to the next needle on both sides)
  const sides = S.cloth.edged ? [] : [plane(1, 0, 0, P / 2), plane(-1, 0, 0, (n - 0.5) * P)], ends = [plane(0, S45, -S45, BED), plane(0, S45, S45, BED + 5 * S45), ...sides], all = () => S.drawn[S.key], idle = (bed, on, of = () => true) => { const q = all().idle[bed]; if (q) { q[0].visible = on; q[1].forEach((g, k) => { g.visible = on && of(k); }); } };
  const show = of => { for (const q of all().byId.values()) q.g.visible = of(q); };
  // (the row in perspective, from the operator's left and above: what has to be in the picture is the beds as far as they are drawn, the highest
  // needle and the carrier with its yarn, at both ends of the row)
  // (in this view the beds are cut off nearer the gap: the picture is of the hooks and the yarn)
  const NEAR = 12, near = [plane(0, S45, -S45, NEAR), plane(0, S45, S45, NEAR + 5 * S45), ...sides];
  const bedEnd = [-P / 2 - 0.6, (n - 0.5) * P + 0.6], park = S.cloth.edged ? [-1.75 * P, (n - 1 + 1.75) * P] : bedEnd, hold = [0, 1].flatMap(e => { const x = bedEnd[e]; return [K.onBed('F', x, -NEAR, 0), K.onBed('F', x, -NEAR, -2.4), K.onBed('F', x, top + 2.4, 0.8), [park[e], EYE.y + 9.6, EYE.z], [park[e], EYE.y, EYE.z + 1.6], upper ? K.onBed('U', x + P / 4, -14, 1) : K.onBed('B', x + P / 4, -NEAR, 0)]; });
  const a = host(main), v = a && K.makeView(a, { at: [mid, 0, -2], hold, persp: 130, pad: () => [8, 8, 20, 20], az, el, clip: upper ? [near[0], plane(0, 0, 1, 23)] : near, redraw, before: () => { idle('B', false); idle('O', false); } }); if (v) views.push(v);
  // the cut moves with the loop: a slab a needle wide, and in it only the needles that stand in it whole
  // (and the carrier only while its eyelet does: else slivers of it hang in the air)
  const L = plane(1, 0, 0, 0), R = plane(-1, 0, 0, 0), b = side && host(side), left = upper ? 22 : Math.max(foot + 1.2, tip - 4.2), right = Math.max(tip, 5 + foot) + 0.8; let x = k * P, w = null, car = null;
  if (b) views.push(w = K.makeView(b, { at: [x, 0, 0], box: [-left, right, -14, tip + 0.8], low: -21, pad: () => [0, 0, 0, 16], az: 90, el: 0, clip: [...ends, L, R], redraw, before: () => { L.constant = -(x - 2.9); R.constant = x + 2.9; show(q => Math.abs(q.x - x) < 2.3); const near = k => Math.abs(k * P - x) < 2.3; idle('B', true, near); idle('O', true, near); const D = all(); car = [D.carrier.visible, D.feed.mesh.visible]; if (Math.abs(D.carrier.position.x - x) > 1.2) D.carrier.visible = D.feed.mesh.visible = false; }, after: () => { show(() => true); const D = all(); [D.carrier.visible, D.feed.mesh.visible] = car; } }));
  const c = fabric && host(fabric); if (c) views.push(K.makeView(c, { at: [(n - 1) * P / 2, 0, -2], box: [-(n + 0.9) * P / 2, (n + 0.9) * P / 2, -S.cloth.courses * HC - 3.4, tip + 2], az: 0, el: 6, clip: [plane(0, 0, -1, 3.4), ...sides], redraw, before: () => { const D = all(); D.front.g.visible = false; if (D.back) D.back.g.visible = false; show(q => both || q.bed === 'F'); D.carrier.visible = D.feed.mesh.visible = false; }, after: () => { const D = all(); D.front.g.visible = true; if (D.back) D.back.g.visible = true; show(() => true); } }));
  for (const q of views) q.onTurn = S.turned; const say = title && (b || c).querySelector('.km-3d__vt');
  return { views, draw(m, now, D) {
    const d = D.draw(m), B = S.cloth.bb; x = cut(m) * P; if (say) { const t = title(m); if (say.textContent !== t) say.textContent = t; }
    // (the back bed's name stands behind that bed, above where the carrier passes, and on the side a racked bed leaves free; above: this many mm up in the picture)
    if (v) {
      v.lab('back', upper ? 'back upper bed' : 'back bed', K.onBed(B, (n - 1.5 + S.cloth.rack(m)) * P, upper ? -11 : -NEAR + 2.5, 0), -1, !v.turned);
      v.lab('front', upper ? 'front lower bed' : 'front bed', K.onBed('F', (n - 0.38) * P, -NEAR + 2, 0), 1, !v.turned);
    }
    if (w) {
      const still = !w.turned; if (!upper) { w.lab('f', 'front bed', K.onBed('F', x, -BED + 1, -3), 1, true, '', false); w.lab('b', 'back bed', K.onBed('B', x, -BED + 1, -3), 1, true, '', false); }
      else { w.lab('f', 'front lower', K.onBed('F', x, -13, -3), 1, still, '', false); w.lab('b', 'back lower', K.onBed('B', x, -13, -3), 1, still, '', false); w.lab('o', 'front upper', [x, 12.6, 17], [x, 12.6, 17], still, '', false); w.lab('u', 'back upper', [x, 8.6, -17], [x, 8.6, -17], still, '', false); }
      // a letter points at the part of its loop nearest to where it hangs that no other yarn covers (the eye is on the right: the larger x is in
      // front); a loop off the needles that the fabric hides altogether has none
      const shown = []; if (still) for (const y of d.yarns) y.drawn.forEach((q, i, l) => { const n = l[i + 1], e = x + 2.9; if (Math.abs(q[0] - x) < 2.9) shown.push([q, q]); if (n && (q[0] < e) !== (n[0] < e)) { const f = (e - q[0]) / (n[0] - q[0]); shown.push([q.map((v, k) => v + (n[k] - v) * f), q]); } });
      const aim = own => { const mine = new Set(own.strand), l = own.filter(q => Math.abs(q[0] - x) < 2.85), room = l.map(q => shown.reduce((d, [r, of]) => r[0] > q[0] + 0.4 && !mine.has(of) ? Math.min(d, Math.hypot(r[1] - q[1], r[2] - q[2])) : d, 9)), i = room.findIndex(d => d > 0.68), most = Math.max(...room); return l[i >= 0 ? i : own.held || most > 0.5 ? room.indexOf(most) : -1]; };
      // (with four beds the letters stand between the two front beds, where nothing moves)
      Object.keys(tags).forEach((id, i) => { const p = still && aim(d.loops.get(id) || []); w.lab('loop ' + id, tags[id], p || [0, 0, 0], upper ? [x, -4 - 3.6 * i, 18] : 'l', !!p); });
    }
    for (const q of views) q.render(D.scene); return d;
  } };
}

// ------------------------------------------------------------------------------------------------
// ANIMATION 1: how a needle knits. Seven needles, a row each way; needle 4 is the one to follow
// ------------------------------------------------------------------------------------------------
const PASS = (n, xb = 5.55) => n - 1 + xb - XA;           // how long a pass over n needles takes
function cycle(root) {
  const n = 7, k = 3, at = xi => when(k, xi), lk = look({ ['0.F' + k]: 'A', ['1.F' + k]: 'B', ['2.F' + k]: 'C' });
  return mountScene(root, {
    name: 'cycle', still: 0.3, cloth: new Cloth({ n, edged: true, courses: 6, passes: [{ d: 1 }, { d: -1 }, { d: 1 }] }), data: ['plain'], attach: (c, [p]) => Object.assign(c, p),
    steps: [
      { t: [at(-3.6), at(-3.3)], s: 1.6 }, { t: [at(-3.3), at(-1.3)], s: 4 }, { t: [at(-1.3), at(0.45)], s: 3.2 }, { t: [at(0.45), at(0.98)], s: 2.6 }, { t: [at(0.98), at(1.68)], s: 2.6 }, { t: [at(1.68), at(4.9)], s: 4 },
      { t: [at(4.9), PASS(n) * 2 + at(-3.6)], s: 7 },
    ],
    map: { span: SPAN(n), levels: ['clear', 'rest', 'knock'], look: lk }, drawing: (K, cloth) => new K.ClothDrawing(K.newScene(), cloth, { look: lk, len: BED + 8 }),
    views: (K, S, host) => rowViews(K, S, host, { n, k, main: 'cycle-main', side: 'cycle-side', tags: lk.tags }),
  });
}

// ------------------------------------------------------------------------------------------------
// ANIMATION 2: what else a needle can do. Needle 4 knits, tucks, misses, or hands its loop to the back bed; then a plain row
// ------------------------------------------------------------------------------------------------
function actions(root) {
  const n = 7, k = 3, F = 'F' + k, B = 'B' + k, back = [...Array(n).keys()], lk = look({ ['0.' + F]: 'A', ['1.' + F]: 'B', ['2.' + F]: 'C', ['1.' + B]: 'B', ['2.' + B]: 'C' }), at = xi => when(k, xi), p1 = PASS(n), back2 = xi => when(k, xi, { d: -1, n, t0: p1 });
  const program = (passes, clip, steps) => ({ cloth: new Cloth({ n, back, edged: true, courses: 6, passes }), steps, data: clip ? ['plain', clip] : ['plain'], attach: (c, [p, w]) => { Object.assign(c, p); w && c.lay([{ clip: w, k: 1 }]); }, drawing: (K, cloth) => new K.ClothDrawing(K.newScene(), cloth, { look: lk, len: BED + 8 }) });
  const row2 = { t: [at(4.9), p1, back2(-3.7), back2(5.2)], s: [0.6, 0.6, 7] }, G = PASS(n, 7.3), b3 = xi => when(k + 0.25, xi, { d: -1, n, t0: G });      // (the carriage runs on to the end of the bed and turns: quickly)
  return mountScene(root, {
    name: 'actions', still: 0.3,
    variants: {
      knit: program([{ d: 1 }, { d: -1 }], null, [{ t: [at(-3.8), at(-1.3)], s: 4 }, { t: [at(-1.3), at(0.5)], s: 3 }, { t: [at(0.5), at(4.9)], s: 5 }, row2]),
      tuck: program([{ d: 1, op: { [F]: 'T' } }, { d: -1 }], 'tuck', [{ t: [at(-3.8), at(-1.3)], s: 4 }, { t: [at(-1.3), at(0.5)], s: 3 }, { t: [at(0.5), at(4.9)], s: 5 }, row2]),
      miss: program([{ d: 1, op: { [F]: 'M' } }, { d: -1 }], 'miss', [{ t: [at(-3.8), at(-1.3)], s: 3 }, { t: [at(-1.3), at(4.9)], s: 6 }, row2]),
      transfer: program([{ d: 1, yarn: false, xb: 7.3, op: { [F]: 'GIVE', [B]: 'TAKE' } }, { d: -1, op: { [F]: '-', [B]: 'K' } }, { d: 1, op: { [F]: '-', [B]: 'K' } }], 'transfer', [{ t: [at(-3.6), at(-0.6)], s: 4.5 }, { t: [at(-0.6), at(1)], s: 3.5 }, { t: [at(1), at(4.6)], s: 5.5 }, { t: [at(4.6), at(7)], s: 3 }, { t: [at(7), G, b3(-3.8), b3(4.9)], s: [0.5, 0.5, 9] }]),
    },
    map: { span: SPAN(n), levels: ['transfer', 'clear', 'tuck', 'rest', 'knock'], look: lk },
    views: (K, S, host) => rowViews(K, S, host, { n, k, top: HEIGHT.TRANSFER, main: 'actions-main', side: 'actions-side', tags: lk.tags }),
  });
}

// ------------------------------------------------------------------------------------------------
// ANIMATION 3: holding. Needles 1 to 4 keep their loops while 5 to 8 knit two short rows; then all of them knit again
// ------------------------------------------------------------------------------------------------
function hold(root) {
  const n = 8, H = Object.fromEntries([0, 1, 2, 3].map(k => ['F' + k, 'H'])), sag = { from: 1, to: 6, by: 0.4, low: -5 }, lk = look({ '0.F3': 'A', '0.F4': 'B' }), p1 = PASS(n), p2 = 2 * p1;
  return mountScene(root, {
    name: 'hold', still: 0.62, cloth: new Cloth({ n, edged: true, courses: 7, passes: [{ d: -1, op: H, sag, to: 2.4 }, { d: 1, op: H, sag, from: 2.4 }, { d: -1 }] }), data: ['plain', 'hold'], attach: (c, [p, w]) => { Object.assign(c, p); c.lay([{ clip: w, k: 0 }]); },
    steps: [
      { t: [0, when(4, 5, { d: -1, n })], s: 8 }, { t: [when(4, 5, { d: -1, n }), p1, when(4, -3.5, { t0: p1 }), when(7, 5, { t0: p1 })], s: [0.8, 1.2, 8] },
      { t: [when(7, 5, { t0: p1 }), p2, p2 + p1], s: [0.4, 11] },
    ],
    map: { span: SPAN(n), levels: ['clear', 'rest', 'knock'], look: lk }, drawing: (K, cloth) => new K.ClothDrawing(K.newScene(), cloth, { look: lk, len: BED + 8 }),
    views: (K, S, host) => rowViews(K, S, host, { n, k: 3, main: 'hold-main', fabric: 'hold-fabric', tags: lk.tags }),
  });
}

// ------------------------------------------------------------------------------------------------
// ANIMATION 4: two carriers, two rows each. The strip shows the whole bed; the 3D views the seven needles in its frame
// ------------------------------------------------------------------------------------------------
function carriers(root) {
  // the bed has N needles; needle 0 of the close-up is the bed's needle `at`. The carriage turns E needles past the close-up
  const n = 7, N = 31, at = 12, E = at + 6, pass = n - 1 + 2 * E, C = { a: { name: 'A', colour: HUE.a, park: -3 }, b: { name: 'B', colour: HUE.b, park: -5 } }, right = N + 2 - at, whose = c => Math.floor((c - 1) / 2) % 2 === 0 ? 'a' : 'b', lk = l => ({ c: C[whose(l.c)].colour });
  const row = (by, d) => ({ d, by, xa: -E, xb: E, from: d > 0 ? C[by].park - at : right, to: d > 0 ? right : C[by].park - at });
  // (the way to the seven needles and away from them goes quicker)
  const step = i => { const t0 = i * pass, t1 = t0 + E + XA; return { t: [t0, t1, t1 + PASS(n), t0 + pass], s: [1.6, 5.4, 1.6] }; };
  return mountScene(root, {
    name: 'carrier', still: 0.62, cloth: new Cloth({ n, courses: 7, passes: [row('a', 1), row('a', -1), row('b', 1), row('b', -1)] }), data: ['plain'], attach: (c, [p]) => { c.knit = p.knit; },
    steps: [0, 1, 2, 3].map(step), strip: { n: N, at, carriers: C, yarn: whose, rows: 6 },
    map: { span: SPAN(n), levels: ['clear', 'rest', 'knock'], look: lk, count: k => k + at + 1 }, drawing: (K, cloth) => new K.ClothDrawing(K.newScene(), cloth, { look: lk, len: BED + 8 }),
    views: (K, S, host) => rowViews(K, S, host, { n, k: 3, main: 'carrier-main', fabric: 'carrier-fabric' }),
  });
}

// ------------------------------------------------------------------------------------------------
// ANIMATION 5: a circular machine, 144 needles and four feeders. One view stays at feeder B, the other shows all of it; follow
// needle 1 for one turn
// ------------------------------------------------------------------------------------------------
function circular(root) {
  const ring = new Ring({ N: 144, every: 36 }), F = 'ABCD', n = ring.n, h = n / 2 * P, at = q => ring.lead + q, of = c => ((c % 4) + 4) % 4, colours = [HUE.a, HUE.b, HUE.c, HUE.d], lk = l => ({ c: colours[of(l.c)], tag: l.id && l.id.endsWith('.F0') ? F[of(l.c)] : undefined }), wide = (n + 4) * P;
  return mountScene(root, {
    name: 'circ', still: 0.24, cloth: ring, data: ['plain'], attach: (c, [p]) => { c.knit = p.knit; },
    steps: [{ t: [at(-4.9), at(-3.4)], s: 1.8 }, { t: [at(-3.4), at(-0.9)], s: 3.4 }, { t: [at(-0.9), at(0.6)], s: 3 }, { t: [at(0.6), at(3.6)], s: 4 }, { t: [at(3.6), at(ring.N - 4.9)], s: 14 }],
    map: { span: [-wide / 2, wide / 2], levels: ['clear', 'rest', 'knock'], look: lk, eye: 'feeder B' }, drawing: (K, cloth) => new K.RingDrawing(K.newScene(), K.newScene(), cloth, { look: lk, colours, len: BED + 8 }),
    views: (K, S, host) => {
      const { THREE } = K, r = ring.radius, e = h / r, redraw = () => S.player.redraw(), cut = s => new THREE.Plane(new THREE.Vector3(s * Math.cos(e), 0, Math.sin(e)), 0), views = [];
      const a = host('circ-main'), v = a && K.makeView(a, { at: [0, 0, r - 1], box: [-wide / 2, wide / 2, -17, 18.5], fit: 'x', persp: 150, az: 0, el: 58, clip: [cut(1), cut(-1), new THREE.Plane(new THREE.Vector3(0, 1, 0), BED)], redraw }), b = host('circ-whole'), w = b && K.makeView(b, { at: [0, -30, 0], box: [-129, 129, -152, 140], pad: () => [18, 18, 20, 20], persp: 640, az: 0, el: 34, redraw });
      for (const q of [v, w]) if (q) { q.onTurn = S.turned; views.push(q); }
      return { views, draw(m, now, D) {
        const d = D.draw(m), one = d.needles.find(q => q.k === 0 && !q.out); if (v) { v.lab('feeder', 'feeder B', ring.bent([0, EYE.y + 4, EYE.z]), -1, !v.turned); v.lab('one', 'needle 1', one ? ring.round(one.x, -BED, 0.9) : [0, 0, 0], 1, !!one && !v.turned); v.lab('turn', 'the cylinder turns \u2192', [h - 2 * P, 22, r - 1], [h - 2 * P, 22, r - 1], !v.turned, '', false); v.render(D.scene); }
        if (w) { D.posts.forEach((p, i) => w.lab(F[i], F[i], i === 1 ? ring.round(0, -30, 9) : p, ['l', 1, 'r', -1][i], !w.turned)); w.render(D.far); } return d;
      } };
    },
  });
}

// ------------------------------------------------------------------------------------------------
// ANIMATION 6: a loop moves one needle to the side: across, the back bed shifts, back, and the next row
// ------------------------------------------------------------------------------------------------
function sideways(root) {
  const n = 7, k = 3, back = [...Array(n).keys()], lk = look({ ['0.F' + k]: 'A', ['0.F' + (k + 1)]: 'B', ['1.F' + (k + 1)]: 'C' }), G = PASS(n, 7.3), r = 2.4, t1 = G + r, t2 = t1 + G, t3 = t2 + r;
  const a = xi => when(k, xi), b = xi => when(k + 1.25, xi, { d: -1, n, t0: t1 }), c = (k, xi) => when(k, xi, { t0: t3 });
  return mountScene(root, {
    name: 'twobed', still: 0.42, data: ['plain', 'sideways'], attach: (c, [p, w]) => { Object.assign(c, p); c.lay([{ clip: w, k: 1 }]); },
    cloth: new Cloth({ n, back, edged: true, courses: 6, passes: [{ d: 1, yarn: false, xb: 7.3, op: { ['F' + k]: 'GIVE', ['B' + k]: 'TAKE' } }, { rack: [0, 1] }, { d: -1, yarn: false, xb: 7.3, op: { ['B' + k]: 'GIVE', ['F' + (k + 1)]: 'TAKE' } }, { rack: [1, 0] }, { d: 1 }] }),
    steps: [{ t: [a(-3.6), a(6.6), G], s: [9, 0.5] }, { t: [G, t1], s: 3 }, { t: [t1, b(-3.6), b(6.6), t2], s: [0.4, 9, 0.5] }, { t: [t2, t3], s: 2.4 }, { t: [t3, c(k, -3.6), c(k + 1, 5), t3 + PASS(n)], s: [0.5, 9, 0.8] }],
    map: { span: SPAN(n), levels: ['transfer', 'clear', 'rest', 'knock'], look: lk }, drawing: (K, cloth) => new K.ClothDrawing(K.newScene(), cloth, { look: lk, len: BED + 8 }),
    views: (K, S, host) => rowViews(K, S, host, { n, k, top: HEIGHT.TRANSFER, main: 'twobed-main', side: 'twobed-side', tags: lk.tags, cut: m => m.p.i < 2 ? k + S.cloth.rack(m) : k + 1, title: m => m.p.i === 1 ? 'From the side, moving along' : `Needle ${m.p.i < 1 ? k + 1 : k + 2}, from the side` }),
  });
}

// ------------------------------------------------------------------------------------------------
// ANIMATION 7: four beds. One loop goes up to the back upper bed, is knitted there, and comes back down, in one stroke
// ------------------------------------------------------------------------------------------------
function fourbed(root) {
  const n = 7, k = 3, F = 'F' + k, U = 'U' + k, back = [...Array(n).keys()], lk = look({ ['0.' + F]: 'A', ['1.' + U]: 'B' }), G = PASS(n, 7.3), t1 = G, t2 = t1 + PASS(n), a = xi => when(k, xi), b = xi => when(k, xi, { t0: t1 }), c = xi => when(k + 0.25, xi, { t0: t2 });
  return mountScene(root, {
    name: 'fourbed', still: 0.36, data: ['plain', 'fourbed'], attach: (c, [p, w]) => { Object.assign(c, p); c.lay([{ clip: w, k: 1 }]); },
    cloth: new Cloth({ n, back, upper: true, edged: true, courses: 6, passes: [{ d: 1, yarn: false, xb: 7.3, op: { [F]: 'GIVE', [U]: 'TAKE' } }, { d: 1, op: { [F]: '-', [U]: 'K' } }, { d: 1, yarn: false, xb: 7.3, op: { [U]: 'GIVE', [F]: 'TAKE' } }] }),
    steps: [{ t: [a(-3.6), a(6.6), G], s: [9, 0.5] }, { t: [t1, b(-3.4), b(5.2), t2], s: [0.5, 9, 0.6] }, { t: [t2, c(-3.6), c(6.6), t2 + G], s: [0.5, 9, 0.5] }],
    map: { span: SPAN(n), levels: ['transfer', 'clear', 'rest', 'knock'], look: lk }, drawing: (K, cloth) => new K.ClothDrawing(K.newScene(), cloth, { look: lk, len: BED + 8 }),
    views: (K, S, host) => rowViews(K, S, host, { n, k, top: HEIGHT.UP, main: 'fourbed-main', side: 'fourbed-side', tags: lk.tags }),
  });
}

// ------------------------------------------------------------------------------------------------
// ANIMATION 8: a sweater, on four beds or on two. The whole machine, every loop on its needle, and the sweater so far
// ------------------------------------------------------------------------------------------------
function sweater(root) {
  const hue = { b: HUE.b, a: HUE.a, c: HUE.c }, program = beds => { const s = new Sweater(beds); return { cloth: s, steps: s.steps, data: [], attach() {}, drawing: K => new K.MachineDrawing(K.newScene(), s, { needles: N, hue }) }; };
  return mountScene(root, {
    name: 'garment', still: 0.14, variants: { four: program(4), two: program(2) }, map: (h, c) => new BedMap(h, c, { hue }), strip: (h, c) => new SoFar(h, c, { hue }),
    views: (K, S, host) => {
      const a = host('garment-main'), v = a && K.makeView(a, { at: [13, -41, 0], box: [-149, 137, -92, 112], pad: v => [0, v.cw > 560 ? 122 : 0, 22, 20], persp: 720, az: -20, el: 30, redraw: () => S.player.redraw() }), W = N / 2 * P; if (v) v.onTurn = S.turned;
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
    drawing: K => ({ weft: new K.ClothDrawing(K.newScene(), weft, { look: look({}), len: BED, backBed: false }), warp: new K.WarpDrawing(K.newScene(), warp, { colours: [HUE.a, HUE.b, HUE.c, HUE.d] }) }),
    views: (K, S, host) => {
      const { THREE } = K, plane = (x, z, c) => new THREE.Plane(new THREE.Vector3(x, 0, z), c), o = { at: [(n - 1) * P / 2, -2.8, -2], box: [-(n + 1.6) * P / 2, (n + 1.6) * P / 2, -24.8, 21.4], pad: () => [0, 0, 20, 0], persp: 170, az: 0, el: 12, redraw: () => S.player.redraw() }, V = {};
      // (a piece of a wider fabric, cut off half way to the next needle: on the warp side just past the guides, which stand there)
      for (const [k, more] of [['weft', 0], ['warp', 0.7]]) { const h = host(k); if (h) { V[k] = K.makeView(h, { ...o, clip: [plane(0, -1, 3.4), plane(1, 0, P / 2 + more), plane(-1, 0, (n - 0.5) * P + more)] }); V[k].onTurn = S.turned; } }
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
  // (needles 2, 4, 6 and 8 first: each row ends on a needle that took the yarn, so the yarn has something to turn round)
  const n = 8, some = odd => Object.fromEntries([...Array(n).keys()].map(k => ['F' + k, k % 2 === odd ? 'T' : 'M'])), T = PASS(n), l = -PARK, r = n - 1 + PARK, lk = look({});
  return mountScene(root, {
    name: 'caston', still: 0.24, cloth: new Cloth({ n, bare: true, edged: true, courses: 4, passes: [{ d: 1, op: some(1), from: l, to: r }, { d: -1, op: some(0), from: r, to: l }, { d: 1, from: l, to: r }] }),
    data: ['plain', 'caston'], attach: (c, [p, w]) => { c.knit = p.knit; c.lay([{ clip: w, k: 0 }]); }, drawing: (K, cloth) => new K.ClothDrawing(K.newScene(), cloth, { look: lk, len: BED + 8 }),
    steps: [0, 1, 2].map(i => ({ t: [i * T, (i + 1) * T], s: 7 })), map: { span: SPAN(n), levels: ['clear', 'tuck', 'rest', 'knock'], look: lk }, each: along(root, i => i),
    views: (K, S, host) => rowViews(K, S, host, { n, k: 3, main: 'caston-main', fabric: 'caston-fabric' }),
  });
}
function bindOff(root) {
  // one stitch of it: the loop goes to the back bed, one needle over, and down again; then the needle that has two loops knits
  const n = 5, only = k => Object.fromEntries([...Array(n).keys()].map(j => ['F' + j, j === k ? 'K' : 'M'])), passes = [], add = p => { passes.push(p); }; let d = -1; const turn = () => (d = -d);
  for (let k = 0; k < n - 1; k++) { add({ d: turn(), yarn: false, xb: 7.3, op: { ['F' + k]: 'GIVE', ['B' + k]: 'TAKE' } }); add({ rack: [0, 1] }); add({ d: turn(), yarn: false, xb: 7.3, op: { ['B' + k]: 'GIVE', ['F' + (k + 1)]: 'TAKE' } }); add({ rack: [1, 0] }); { const q = k + 1, to = turn(); add({ d: to, op: only(q), ...(to > 0 ? { from: q - 2, to: Math.min(q + 3.5, n + 0.75) } : { from: Math.min(q + 2.5, n + 0.75), to: q - 1 }) }); } }     // (the carrier stays by the stitch. Going right it runs on well past the needles that move next: its yarn then lies low across them, and they come up over it, not under it)
  const cloth = new Cloth({ n, back: [...Array(n - 1).keys()], edged: true, courses: n + 5, passes }), P5 = cloth.passes, end = i => P5[i].t0 + P5[i].span;
  // a pass, slow only while the carriage is at the needle that moves (s seconds) and quick (q) on either side of it
  const pass = (i, k, s, q) => { const p = P5[i], at = xi => p.t0 + (p.d > 0 ? k + xi - p.xa : n - 1 - k + xi - p.xa), a = Math.max(p.t0, at(-3.4)), b = Math.min(end(i), at(p.yarn ? 4.6 : 6.5)); return { t: [a, b, end(i)], s: [q, s, q] }; };
  const run = list => list.reduce((o, { t, s }) => { o.t.push(...t); o.s.push(...s); return o; }, { t: [], s: [] }), whole = (i, s) => ({ t: [end(i)], s: [s] }), step = (from, l) => { const o = run(l); return { t: [from, ...o.t], s: o.s }; }, rest = [];
  for (let k = 1; k < n - 1; k++) { const i = k * 5; rest.push(pass(i, k, 0.9, 0.08), whole(i + 1, 0.45), pass(i + 2, k + 1.25, 0.9, 0.08), whole(i + 3, 0.4), pass(i + 4, k + 1, 0.9, 0.08)); }
  const lk = look({ '0.F0': 'A', '0.F1': 'B', '1.F1': 'C' });
  return mountScene(root, {
    name: 'bindoff', still: 0.3, cloth, data: ['plain', 'bindoff'], attach: (c, [p, w]) => { c.knit = p.knit; c.lay([{ clip: w, k: 0 }]); }, drawing: (K, cloth) => new K.ClothDrawing(K.newScene(), cloth, { look: lk, len: BED + 8 }),
    views: (K, S, host) => rowViews(K, S, host, { n, k: 1, top: HEIGHT.TRANSFER, both: true, main: 'bindoff-main', fabric: 'bindoff-fabric' }), steps: [step(0, [pass(0, 0, 4.5, 0.3)]), step(end(0), [whole(1, 2)]), step(end(1), [pass(2, 1.25, 4.5, 0.3), whole(3, 1.4)]), step(end(3), [pass(4, 1, 4.5, 0.3)]), step(end(4), rest), { t: [cloth.length, cloth.length], s: 3 }],
    map: { span: SPAN(n), levels: ['transfer', 'clear', 'rest', 'knock'], look: lk }, each: along(root, i => [0, 1, 1, 2][i] ?? -1),
  });
}

// ------------------------------------------------------------------------------------------------
// THE COMPOUND NEEDLE beside the latch needle (section 02): the parts, how each hook shuts, where a loop can sit
// ------------------------------------------------------------------------------------------------
function compound(root) {
  const ease = v => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); }, cloth = { when: t => ({ t, shut: t > 1 && t < 2 ? ease((t - 1.08) / 0.34) * (1 - ease((t - 1.62) / 0.3)) : 0, loops: ease((t - 2) / 0.12) }) };
  return mountScene(root, {
    name: 'compound', still: 0.8, cloth, data: [], attach() {}, steps: [{ t: [0, 1], s: 6 }, { t: [1, 2], s: 8 }, { t: [2, 3], s: 7 }], drawing: K => new K.CompoundDrawing(K.newScene()),
    views: (K, S, host) => {
      const a = host('compound'), v = a && K.makeView(a, { at: [-9.6, -0.4, 0], box: [-15.5, 10.6, -9.6, 11], pad: v => [0, v.cw > 620 ? 120 : 0, 22, 22], persp: 90, az: 26, el: 14, redraw: () => S.player.redraw() }); if (v) v.onTurn = S.turned;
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

// ------------------------------------------------------------------------------------------------
// PLATING (section 14): one carrier, two eyelets, two yarns into every hook. Yarn A is the fabric's own; yarn B is new
// ------------------------------------------------------------------------------------------------
const TWO_EYES = [0, 0.7, -1];                // the second eyelet, in mm from the first: behind it and a little higher
// (each yarn keeps its own colour here: A petrol, B plum)
const byYarn = of => Object.assign((l, m) => ({ c: HUE[of(l, m)] }), { tags: {} });
function plating(root) {
  const n = 5, T = PASS(n), l = -PARK, r = n - 1 + PARK, plus = (from, to) => [{ by: 'B', from, to, off: TWO_EYES }], lk = byYarn(l => (l.c >= PLY / 2 ? 'b' : 'a'));
  return mountScene(root, {
    name: 'plating', still: 0.3, cloth: new Cloth({ n, edged: true, courses: 7, old: 'A', passes: [{ d: 1, by: 'A', from: l, to: r, plus: plus(l, r) }, { d: -1, by: 'A', from: r, to: l, plus: plus(r, l) }] }),
    data: ['plain', 'plating'], attach: (c, [p, w]) => { c.knit = p.knit; c.lay([{ clip: w, k: 0 }]); }, drawing: (K, cloth) => new K.ClothDrawing(K.newScene(), cloth, { look: lk, len: BED + 8 }),
    steps: [0, 1].map(i => ({ t: [i * T, (i + 1) * T], s: 10 })), map: { span: SPAN(n), levels: ['clear', 'rest', 'knock'], look: lk },
    views: (K, S, host) => rowViews(K, S, host, { n, k: 2, main: 'plating-main', side: 'plating-side' }),
  });
}

// ------------------------------------------------------------------------------------------------
// INTARSIA (section 14): two blocks of needles, a carrier each. A knits its block, tucks on the first needle of B's and stops just past it;
// B does the same the other way. Yarn A is the fabric's own; yarn B is new and comes in from the left
// ------------------------------------------------------------------------------------------------
function intarsia(root) {
  const n = 6, H = n / 2, T = PASS(n), l = -PARK, r = n - 1 + PARK, sa = H - 1.5, sb = H + 0.5;
  const ops = (who, tuck) => Object.fromEntries([...Array(n).keys()].map(k => ['F' + k, (k >= H ? 'A' : 'B') === who ? 'K' : tuck && k === (who === 'A' ? H - 1 : H) ? 'T' : 'H']));
  // (the other yarn knits its first needle while this yarn's carrier still stands past it: the tuck has a leg on either side and is cast off there)
  // (two rails, either side of the middle of the gap, B's a little higher: neither eyelet touches the other's yarn where they pass)
  const A = [0, 0, 1.15], B = [0, 0.7, -1.15];
  const passes = [{ d: -1, by: 'A', op: ops('A', true), from: r, to: sa, off: A }, { d: 1, by: 'B', op: ops('B', true), from: l, to: sb, off: B },
    { d: 1, by: 'A', op: ops('A'), from: sa, to: r, off: A }, { d: -1, by: 'B', op: ops('B'), from: sb, to: l, off: B }];
  const cloth = new Cloth({ n, edged: true, courses: 9, old: 'A', passes }), lk = byYarn(l => ((l.by ?? cloth.by(l.c)) === 'B' ? 'b' : 'a'));
  return mountScene(root, {
    name: 'intarsia', still: 0.3, cloth, data: ['plain', 'intarsia'], attach: (c, [p, w]) => { c.knit = p.knit; c.lay([{ clip: w, k: 0 }]); }, drawing: (K, cloth) => new K.ClothDrawing(K.newScene(), cloth, { look: lk, len: BED + 8 }),
    steps: passes.map((_, i) => ({ t: [i * T, (i + 1) * T], s: 9 })), map: { span: SPAN(n), levels: ['clear', 'tuck', 'rest', 'knock'], look: lk },
    views: (K, S, host) => rowViews(K, S, host, { n, k: H - 1, main: 'intarsia-main', fabric: 'intarsia-fabric' }),
  });
}

export const ANIMATIONS = { cycle, compound, actions, hold, carrier: carriers, circ: circular, twobed: sideways, fourbed, garment: sweater, caston: castOn, bindoff: bindOff, intarsia, plating, weftwarp: weftWarp };
export function mountAnimations(root = document) { for (const name in ANIMATIONS) { const r = root.querySelector(`[data-km="${name}"]`); if (r && r.classList.contains('km-an')) ANIMATIONS[name](r); } }
