// storyboards-page.js — mounts every still frame on storyboards.html from storyboards.js.
// Each <svg data-sb="name"> gets one frame; frames are pure functions of their spec.
import * as S from './storyboards.js';

const mid = N => N[1];
// ---- Storyboard A: paired synced views, 7 stages ---------------------------------------------
const A = [
  { n: 'A1', tau: 0.05, cx: -60, title: '1 &middot; REST',
    co: (N, { s }) => [{ x: mid(N).x + 4, y: mid(N).oldHead + 2, tx: 214, ty: 150, text: 'old loop,\nin the hook' }] },
  { n: 'A2', tau: 0.31, cx: -60, title: '2 &middot; CLEARING',
    co: (N, { s }) => { const sp = S.spoonAt(mid(N), s); return [{ x: sp.x + 2, y: sp.y, tx: 236, ty: 92, text: 'latch: open' }, { x: N[0].x + 20, y: N[0].oldHead + 4, tx: 6, ty: 140, text: 'old loop now\nbelow the\nopen latch' }]; } },
  { n: 'A3', tau: 0.40, cx: 236, title: '3 &middot; YARN FEEDING',
    co: N => [{ x: N[0].x + 10, y: N[0].newHead + 2, tx: 16, ty: 174, text: 'new yarn laid\ninto the hooks' }] },
  { n: 'A4', tau: 0.60, cx: 420, title: '4 &middot; LATCH CLOSING',
    co: (N, { s }) => { const sp = S.spoonAt(mid(N), s); return [{ x: sp.x + 2, y: sp.y + 2, tx: 214, ty: 104, text: 'old loop pushes\nthe latch shut' }]; } },
  { n: 'A5', tau: 0.745, cx: 420, title: '5 &middot; KNOCK-OVER',
    co: N => [{ x: mid(N).x - 16, y: mid(N).oldHead, tx: 16, ty: 120, text: 'old loop slides off\nover the shut latch' }, { x: mid(N).x + 12, y: mid(N).newHead, tx: 214, ty: 150, text: 'new yarn stays\nin the hook' }] },
  { n: 'A6', tau: 0.845, cx: 420, title: '6 &middot; STITCH FORMATION',
    co: N => [{ x: mid(N).x + 9, y: mid(N).newHead + 6, tx: 200, ty: 128, text: 'new yarn pulled down\nthrough the old loop' }] },
  { n: 'A7', tau: 0.995, cx: 420, title: '7 &middot; TAKE-DOWN, BACK TO REST',
    co: N => [{ x: mid(N).x + 4, y: mid(N).newHead + 2, tx: 196, ty: 128, text: 'the new loop is in the\nhook: it is the old loop\nof the next cycle' }] },
];
for (const f of A) {
  S.register(`${f.n}-front`, () => S.frontView({ tau: f.tau, carrierX: f.cx, title: f.title, callouts: f.co }));
  S.register(`${f.n}-section`, () => S.sectionView({ tau: f.tau, swatch: { courses: 3, newest: f.tau > 0.9 ? 'new' : null } }));
}
// bare versions (no callouts, no stage title) for the fresh-eyes re-test
for (const f of A) S.register(`${f.n}-front-bare`, () => S.frontView({ tau: f.tau, carrierX: f.cx }));
for (const f of A) S.register(`${f.n}-section-bare`, () => S.sectionView({ tau: f.tau, labels: true, swatch: { courses: 3, newest: f.tau > 0.9 ? 'new' : null } }));

// ---- Storyboard B: one needle, magnified, with a ghost trail and the analogy first ----------
S.register('B0', () => S.analogy());
const B = [
  { n: 'B1', tau: 0.05, title: '1 &middot; REST' },
  { n: 'B2', tau: 0.31, title: '2 &middot; CLEARING', ghost: [0.12, 0.2] },
  { n: 'B3', tau: 0.42, title: '3 &middot; YARN FEEDING', cx: 280 },
  { n: 'B4', tau: 0.60, title: '4 &middot; LATCH CLOSING', ghost: [0.48, 0.54] },
  { n: 'B5', tau: 0.745, title: '5 &middot; KNOCK-OVER', ghost: [0.65, 0.70] },
  { n: 'B6', tau: 0.845, title: '6 &middot; STITCH FORMATION', ghost: [0.76, 0.80] },
];
for (const f of B) S.register(f.n, () => S.frontView({ W: 380, H: 430, K: 250, p: 190, s: 2.5, depth: 70, L: 62, xs: [176], tau: f.tau, carrierX: f.cx ?? (f.tau < 0.4 ? -60 : 520), carrierY: 80, courses: 2, title: f.title, ghost: (f.ghost || []).map((t, i) => ({ tau: t, op: i ? 0.3 : 0.16 })) }));

// ---- Storyboard C: the wave -----------------------------------------------------------------
[0.15, 0.5, 0.85].forEach((c, i) => S.register(`C${i + 1}`, () => S.waveView({ cam: c, title: ['THE CARRIAGE ARRIVES', 'MID-PASS: EVERY STAGE AT ONCE', 'THE COURSE IS MADE'][i] })));

// ---- one visual language: Animations 2, 3, 6, 7 ---------------------------------------------
S.register('X2a', () => S.actionsView({ tau: 0.40 }));
S.register('X2b', () => S.actionsView({ tau: 1 }));
[0, 1, 2, 3, 4].forEach(st => S.register(`X3-${st}`, () => S.transferRows({ step: st })));
[[0.06, '1 &middot; FRONT RISES'], [0.20, '2 &middot; BACK ENTERS'], [0.33, '3 &middot; FRONT WITHDRAWS'], [0.56, '5 &middot; BACK DOWN, ONE OVER']].forEach(([t, ti], i) => S.register(`X6-${i}`, () => S.twoBedSection({ tau: t, title: ti })));
S.register('X7', () => S.joinZoom());

S.mountAll(document);
