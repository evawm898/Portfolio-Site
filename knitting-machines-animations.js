// Field Notes No. 05, "Needle by Needle": what each animation shows. The frame is knitting-machines-scene.js.
import { Cloth, P, RACK0, HC, EYE, XA } from './knitting-machines-yarn.js';
import { mountScene, HUE } from './knitting-machines-scene.js';

// yarn being laid is light teal, yarn already knitted petrol; the loop to follow is plum. Tagged loops keep their letter.
const look = tags => Object.assign((l, m) => { const tag = tags[l.id]; return { tag, c: tag && tag === 'A' ? HUE.follow : m.p.yarn && l.c === m.p.c0 + 1 ? HUE.active : HUE.passive }; }, { tags });
// the time at which the carriage is xi pitches past needle k (n needles, pass going d, starting at t0)
const when = (k, xi, { d = 1, n = 7, t0 = 0 } = {}) => t0 + (d > 0 ? k + xi - XA : n - 1 - k + xi - XA);

// ------------------------------------------------------------------------------------------------
// the usual two views: the row from the operator's side and above, and one needle cut out and seen from the right
// ------------------------------------------------------------------------------------------------
const BED = 18;                                // the beds are drawn this far back from the gap
export const SPAN = n => [-2.1 * P, (n + 1.1) * P];
function rowViews(K, S, host, { n, k, el = 58, main, side, labels, span = SPAN(n), sideAt = [-5.5, -2.5], tags = {} }) {
  const { THREE } = K, plane = (x, y, z, c) => new THREE.Plane(new THREE.Vector3(x, y, z), c), S45 = Math.SQRT1_2, views = [], redraw = () => S.player.redraw(), x = k * P;
  // (cut off square at the end of the beds)
  const ends = [plane(0, S45, -S45, BED), plane(0, S45, S45, BED + 5 * S45)];
  const a = host(main); if (a) views.push(K.makeView(a, { at: [(span[0] + span[1]) / 2, 0, 0], v: 0.5, wide: span[1] - span[0], az: 0, el, clip: ends, redraw }));
  const b = host(side); if (b) { const show = on => { for (const [id, q] of S.drawn[S.key].byId) q.g.visible = on || +id.slice(1) === k; }; views.push(K.makeView(b, { at: [x, sideAt[0], sideAt[1]], v: 0.5, wide: 31, az: 90, el: 0, clip: [...ends, plane(1, 0, 0, -(x - 2.9)), plane(-1, 0, 0, x + 2.9)], redraw, before: () => show(false), after: () => show(true) })); }
  for (const v of views) v.onTurn = S.turned;
  return { views, draw(m, now, D) { const d = D.draw(m), [v, w] = views; labels && labels({ m, now, d, main: v, side: w });
    if (v) { v.lab('back', 'back bed', K.onBed('B', (n - 0.13) * P, -17, 0), 'r', !v.turned, '', false); v.lab('front', 'front bed', K.onBed('F', (n - 0.38) * P, -BED / 2, 0), 'r', !v.turned, '', false); }
    if (w) { w.lab('f', 'front bed', K.onBed('F', x, -BED + 1, -3), 1, true, '', false); w.lab('b', 'back bed', K.onBed('B', x, -BED + 1, -3), 1, true, '', false); for (const id in tags) { const p = d.loops.get(id); w.lab('loop ' + tags[id], tags[id], p || [0, 0, 0], 'l', !!p && !w.turned); } } for (const v of views) v.render(D.scene); return d; } };
}

// ------------------------------------------------------------------------------------------------
// ANIMATION 1: how a needle knits. Seven needles, a row each way; needle 4 is the one to follow
// ------------------------------------------------------------------------------------------------
const PASS = (n, xb = 5.55) => n - 1 + xb - XA;           // how long a pass over n needles takes
function cycle(root) {
  const n = 7, k = 3, at = xi => when(k, xi), lk = look({ ['0.F' + k]: 'A', ['1.F' + k]: 'B', ['2.F' + k]: 'C' });
  return mountScene(root, {
    name: 'cycle', still: 0.3, cloth: new Cloth({ n, edged: true, courses: 6 }), data: ['plain'], attach: (c, [p]) => Object.assign(c, p),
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
  const program = (passes, clip, steps) => ({ cloth: new Cloth({ n, back, courses: 6, passes }), steps, data: clip ? ['plain', clip] : ['plain'], attach: (c, [p, w]) => { c.knit = p.knit; w && c.lay([{ clip: w, k: 1 }]); }, drawing: (K, cloth) => new K.ClothDrawing(K.newScene(), cloth, { look: lk, len: BED + 8, fade: [0.4, 3.4] }) });
  const row2 = { t: [back2(-4.2), back2(5.2)], s: 7 }, G = PASS(n, 7.3), b3 = xi => when(k + 0.25, xi, { d: -1, n, t0: G });
  return mountScene(root, {
    name: 'actions', still: 0.3,
    variants: {
      knit: program([{ d: 1 }, { d: -1 }], null, [{ t: [at(-3.8), at(-1.3)], s: 4 }, { t: [at(-1.3), at(0.5)], s: 3 }, { t: [at(0.5), at(4.9)], s: 5 }, row2]),
      tuck: program([{ d: 1, op: { [F]: 'T' } }, { d: -1 }], 'tuck', [{ t: [at(-3.8), at(-1.3)], s: 4 }, { t: [at(-1.3), at(0.5)], s: 3 }, { t: [at(0.5), at(4.9)], s: 5 }, row2]),
      miss: program([{ d: 1, op: { [F]: 'M' } }, { d: -1 }], 'miss', [{ t: [at(-3.8), at(-1.3)], s: 3 }, { t: [at(-1.3), at(4.9)], s: 6 }, row2]),
      transfer: program([{ d: 1, yarn: false, xb: 7.3, op: { [F]: 'GIVE', [B]: 'TAKE' } }, { d: -1, op: { [F]: '-', [B]: 'K' } }, { d: 1, op: { [F]: '-', [B]: 'K' } }], 'transfer', [{ t: [at(-3.6), at(-0.6)], s: 4.5 }, { t: [at(-0.6), at(1)], s: 3.5 }, { t: [at(1), at(4.6)], s: 5.5 }, { t: [at(4.6), at(7)], s: 3 }, { t: [b3(-3.8), b3(4.9)], s: 9 }]),
    },
    map: { span: SPAN(n), levels: ['transfer', 'clear', 'tuck', 'rest', 'knock'], look: lk },
    views: (K, S, host) => rowViews(K, S, host, { n, k, el: 62, main: 'actions-main', side: 'actions-side', tags: lk.tags }),
  });
}

export const ANIMATIONS = { cycle, actions };
export function mountAnimations(root = document) { for (const name in ANIMATIONS) { const r = root.querySelector(`[data-km="${name}"]`); if (r && r.classList.contains('km-an')) ANIMATIONS[name](r); } }
