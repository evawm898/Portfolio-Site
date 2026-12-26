/* draper/reference.js — "new from reference": a design read off pictures, as a checklist, and the project drafted from it. Pure: no DOM.

   Nothing here looks at a picture. The user looks, and answers plain questions; every answer carries how sure it is:
     seen      seen clearly in a picture
     inferred  worked out from what is seen
     guessed   not visible: a guess
   A question names the views it is read from. An answer whose view is not among the pictures is LOW, whatever it was marked,
   and so is a guess. Every low read is listed as an assumption on the project. Taste calls (ease, gather ratio, cap ease, flare)
   are separate: each is shown with what it costs in numbers and has no default; the choice is kept in project.choices.

     questions(answers, ctx)   the checklist as it stands: later questions depend on earlier answers and on the cloth
     read(answers, views)      the answers with their confidence worked out, and the views to ask for
     tradeoffs(input)          the taste calls this design has, each option with its consequence in numbers
     closures(answers, ctx)    which closures can be made, and the one proposed
     draft(input)              { project, pattern, review, assumptions, lines }: the block from draper/blocks.js and existing steps only

   input = { answers: { [id]: { choice, confidence } }, tastes: { [id]: optionId }, views: [id], body: { values, placeholder },
             cards: [{ role, card }], name?, why? (the reason, when the closure is a zipper) }

   Every number below that is not a measurement is AUTHORED: a design choice with a default, listed in tools/draper/notes/reference.md. */
import * as M from './model.js';
import * as T from './steps.js';
import * as P from './project.js';
import * as G from './geom.js';
import { draftBlock } from './blocks.js';
import { review, answer, R as RULE } from './rules.js';
import { readCard } from './sim/card.js';

const fail = (m) => { throw new M.DraperError(m); };
const r1 = (x) => M.round(x, 1), r2 = (x) => M.round(x, 2), cm = (x) => `${r1(x)} cm`;

export const VIEWS = [['front', 'front'], ['back', 'back'], ['side', 'side'], ['detail', 'a close-up']];
export const CONFIDENCE = [['seen', 'seen clearly'], ['inferred', 'inferred'], ['guessed', 'guessed']];
const VIEW_NAME = Object.fromEntries(VIEWS), CONF_NAME = Object.fromEntries(CONFIDENCE);

/* AUTHORED. Woven ease by fit, cm round the body; the knit block is the conventions' −10 % whatever the fit. */
export const EASE = { close: { bust: 8, waist: 4, hip: 4 }, semi: { bust: 12, waist: 10, hip: 8 }, loose: { bust: 18, waist: 18, hip: 12 } };
export const A = {
  cuff_depth: 5, cuff_ease: 6.5, cuff_lap: 2, blouse: 2,      // a folded cuff 5 cm deep, wrist + 6.5 round, 2 cm lap; the sleeve 2 cm longer than the arm to blouse over it
  wrist_ease: { woven: 8, knit: 2 }, arm_ease: { woven: 5, knit: 0 },
  short_below_cap: 10, flutter_below_cap: 7,                   // cm of sleeve below the cap
  peplum: { short: 12, medium: 16, long: 22 }, skirt: { mini: 45, knee: 60, midi: 75 },
  boat: { out: 3.5, front: 2.5, back: 1.3 }, scoop: { out: 1.5, down: 6 }, v: { down: 9 },
  facing: 4, hem: { woven: 2.5, knit: 2 }, high_hip: 10,
  shear: { woven: 8, knit: 15 },
};

const cardOf = (cards, role = 'main') => { const c = (cards || []).find((k) => k.role === role); if (!c) return null; try { return readCard(c.card); } catch { return null; } };
export const isStretch = (card) => !!card && card.stretch.weft_pct >= RULE.stretchy;
const fabricOf = (ctx) => (isStretch(cardOf(ctx.cards)) ? 'knit' : 'woven');

/* ------------------------------------------------------------ the checklist */
const opt = (id, label, note = '') => ({ id, label, note });
/* Each question: id, question, views it is read from, when(answers, fabric) and options(answers, fabric). */
const Q = [
  { id: 'garment', question: 'What is it?', views: ['front'],
    options: (a, f) => (f === 'knit' ? [opt('top', 'Top, to the hip'), opt('skirt', 'Skirt')] : [opt('top', 'Top or blouse, to the waist'), opt('peplum', 'Top with a peplum'), opt('skirt', 'Skirt'), opt('dress', 'Dress: bodice and skirt joined at the waist')]) },
  { id: 'fit', question: 'How close to the body is it?', views: ['front', 'side'],
    options: (a, f) => (f === 'knit' ? [opt('close', 'Close', 'The knit block is a tenth smaller than the body (−10 %). Other fits are not drafted for a knit yet.')] : Object.entries(EASE).map(([k, e]) => opt(k, { close: 'Close', semi: 'Semi-fitted', loose: 'Loose' }[k], `Ease about ${e.bust} cm at the bust, ${e.waist} at the waist, ${e.hip} at the hip. The number is chosen in the next part.`))) },
  { id: 'neckline', question: 'Which neckline?', views: ['front'], when: (a) => a.garment !== 'skirt',
    options: () => [opt('round', 'Round, at the base of the neck', 'As the block has it.'), opt('boat', 'Boat: wide and shallow', `${A.boat.out} cm out along each shoulder, ${A.boat.front} cm deep in front.`), opt('scoop', 'Scoop', `${A.scoop.down} cm lower in front, ${A.scoop.out} cm wider.`), opt('v', 'V', `${A.v.down} cm lower in front, straight edges.`)] },
  { id: 'sleeve', question: 'Which sleeve?', views: ['front', 'side'], when: (a) => a.garment !== 'skirt',
    options: () => [opt('none', 'None'), opt('long-cuff', 'Long, gathered into a cuff'), opt('long', 'Long, plain'), opt('three-quarter', 'Three-quarter, plain'), opt('short', 'Short, plain'), opt('flutter', 'Flutter: short and flared')] },
  { id: 'length', question: 'Where does it end?', views: ['front'],
    when: (a, f) => a.garment === 'peplum' || a.garment === 'skirt' || a.garment === 'dress' || (a.garment === 'top' && f === 'knit'),
    options: (a) => (a.garment === 'peplum' ? Object.entries(A.peplum).map(([k, v]) => opt(k, `Peplum ${v} cm long`)) : a.garment === 'top' ? [opt('hip', 'At the hip', 'As the block has it.'), opt('high_hip', 'At the high hip', `${A.high_hip} cm shorter.`)] : Object.entries(A.skirt).map(([k, v]) => opt(k, `Skirt ${v} cm long`, k === 'mini' ? 'Above the knee.' : k === 'knee' ? 'About the knee.' : 'Below the knee.'))) },
  { id: 'waist', question: 'How is the peplum shaped?', views: ['front', 'side'], when: (a) => a.garment === 'peplum',
    options: () => [opt('gathered', 'Gathered rectangle', 'Fullness gathered at the waist seam; hangs straight.'), opt('flounce', 'Shaped flounce', 'Flat at the waist, flares at the hem, no gathers.')] },
  { id: 'closure', question: 'How does it open?', views: ['back'],
    options: (a, f, ctx) => closures(a, ctx).options },
  { id: 'layers', question: 'How many layers?', views: ['detail'],
    options: () => [opt('one', 'One layer'), opt('overlay', 'A base with an overlay on top', 'Lace or a sheer over an opaque base.'), opt('lining', 'One layer, lined')] },
  { id: 'overlay_build', question: 'How are the base and the overlay put together?', views: ['detail'], when: (a) => a.layers === 'overlay',
    options: () => [opt('as-one', 'Basted to the base, sewn as one layer', 'Every seam goes through both. Fastest; the layers cannot shift.'), opt('separate', 'Sewn separately, joined at the edges', 'Each layer has its own seams. Twice the sewing; the overlay hangs free.')] },
  { id: 'sleeve_cloth', question: 'What are the sleeves cut in?', views: ['front', 'detail'], when: (a) => a.garment !== 'skirt' && a.sleeve && a.sleeve !== 'none' && a.layers === 'overlay',
    options: () => [opt('main', 'The base cloth'), opt('overlay', 'The overlay cloth alone'), opt('other', 'A third cloth', 'Add its card with the role "other".')] },
];
const flat = (answers) => Object.fromEntries(Object.entries(answers || {}).map(([k, v]) => [k, v && typeof v === 'object' ? v.choice : v]));

/* Which closures can be made. A cloth that does not stretch is not pulled on here, so pull-on is not offered for it; a zipper is never proposed. */
export function closures(answers, ctx = {}) {
  const a = answers && Object.values(answers).some((v) => v && typeof v === 'object') ? flat(answers) : (answers || {}), stretch = fabricOf(ctx) === 'knit';
  if (stretch) return { options: [opt('pull-on', 'Pull-on', 'The cloth stretches. The review checks that the neck passes the head and the waist the hips.')], proposed: 'pull-on', why: 'A knit block has no opening seam: it is pulled on.' };
  const hard = [opt('hooks', 'Hooks and eyes at the centre back'), opt('snaps', 'Snaps at the centre back'), opt('lacing', 'Lacing at the centre back'), opt('zipper', 'Zipper at the centre back', 'Only with a reason: the conventions avoid zippers.')];
  return { options: hard, proposed: 'hooks', why: `${a.fit === 'loose' ? 'The woven block opens at the centre back whatever the ease: a loose woven pull-on is not drafted yet.' : 'A fitted garment in a cloth that does not stretch cannot be pulled on.'} It needs an opening: hooks and eyes, snaps or lacing.` };
}

/* The checklist as it stands. ctx: { cards }. Each: { id, question, views, options, choice, confidence }. An answer that is no longer among the options is dropped. */
export function questions(answers = {}, ctx = {}) {
  const f = fabricOf(ctx), a = flat(answers), out = [];
  for (const q of Q) {
    if (q.when && !q.when(a, f)) { delete a[q.id]; continue; }
    const options = q.options(a, f, ctx), given = answers[q.id], choice = given && options.some((o) => o.id === given.choice) ? given.choice : null; if (!choice) delete a[q.id];
    out.push({ id: q.id, question: q.question, views: q.views, options, choice, confidence: choice ? given.confidence || null : null });
  }
  return out;
}

/* The reads with their confidence worked out.
   { reads: [{ id, question, choice, label, confidence, low, why }], ask: [view], unanswered: [id], assumptions: [text] } */
export function read(answers = {}, views = [], ctx = {}) {
  const have = new Set(views), qs = questions(answers, ctx), reads = [], unanswered = [], ask = new Set();
  for (const q of qs) {
    const missing = q.views.filter((v) => !have.has(v)); for (const v of missing) ask.add(v);
    if (!q.choice || !q.confidence) { unanswered.push(q.id); continue; }
    const o = q.options.find((k) => k.id === q.choice), none = q.views.every((v) => !have.has(v)), low = q.confidence === 'guessed' || none;
    const why = none ? `no ${q.views.map((v) => VIEW_NAME[v]).join(' or ')} view among the pictures` : q.confidence === 'guessed' ? 'marked as a guess' : '';
    reads.push({ id: q.id, question: q.question, choice: q.choice, label: o.label, confidence: none ? 'guessed' : q.confidence, marked: q.confidence, low, why });
  }
  return { reads, ask: VIEWS.map(([v]) => v).filter((v) => ask.has(v)), unanswered, assumptions: reads.filter((r) => r.low).map((r) => `${r.question} ${r.label}. Low confidence: ${r.why}.`) };
}

/* ------------------------------------------------------------ taste calls, with their consequences in numbers */
const blockFor = (a, fabric, body, ease) => draftBlock({ kind: a.garment === 'skirt' ? 'skirt' : a.garment === 'dress' ? 'set' : 'bodice', fabric, measurements: { units: 'cm', values: a.garment === 'skirt' || a.garment === 'dress' ? { ...body.values, skirt_length: A.skirt[a.length] || A.skirt.knee } : body.values }, ease: fabric === 'woven' ? ease : {} });
const waistRuns = (pat, piece) => { const f = (pat.finishes || []).flatMap((k) => k.runs).find((k) => k.piece === piece && k.edges.every((e) => /^waist/.test(e))); return f ? f.edges : []; };
const runLength = (pat, piece, edges) => edges.reduce((s, e) => s + M.edgeLength(pat.pieces[piece], M.edgeOf(pat.pieces[piece], e)), 0);
const drapeLine = (c) => { if (!c) return ''; const stiff = c.drape.coefficient_pct > RULE.stiff_drape || Math.max(c.bending_length_cm.warp, c.bending_length_cm.weft) > RULE.stiff_bend; return ` ${c.name} has a drape coefficient of ${c.drape.coefficient_pct} %: ${stiff ? 'stiff for gathers, they will stand out' : 'soft enough to fall'}.`; };

/* [{ id, question, options: [{ id, label, consequence, value }], suggested }]. Needs the garment, the fit and a body; with less it gives what it can. */
export function tradeoffs({ answers = {}, tastes = {}, body, cards = [] } = {}) {
  const a = flat(answers), fabric = fabricOf({ cards }), main = cardOf(cards), out = [], v = body && body.values;
  if (!a.garment || !v) return out;
  const woven = fabric === 'woven', top = a.garment !== 'skirt';
  if (woven) {
    const at = top ? ['bust', v.bust] : ['hip', v.hip];
    out.push({ id: 'ease', question: `How much ease? (${at[0]} ${cm(at[1])} on the body)`, suggested: EASE[a.fit] ? a.fit : null,
      options: Object.entries(EASE).map(([k, e]) => ({ id: k, value: e, label: top ? `${e.bust} / ${e.waist} cm at bust / waist` : `${e.waist} / ${e.hip} cm at waist / hip`,
        consequence: `The garment is ${cm(at[1] + e[at[0]])} round the ${at[0]}: ${cm(e[at[0]] / 4)} of room on each quarter. ${k === 'close' ? 'Follows the body; needs an opening and a fitting.' : k === 'semi' ? 'Skims the body; still needs an opening in a woven.' : 'Hangs from the shoulders; the cloth has to drape.'}` })) });
  }
  let block = null; try { block = blockFor(a, fabric, body, EASE[tastes.ease] || EASE[a.fit] || EASE.close).pattern; } catch (e) { if (!(e instanceof M.DraperError)) throw e; }
  if (!block) return out;
  if (a.garment === 'peplum' && a.waist === 'gathered') {
    const L = 2 * runLength(block, 'front', waistRuns(block, 'front')) + 2 * runLength(block, 'back', waistRuns(block, 'back')), depth = A.peplum[a.length] || A.peplum.medium, gsm = main ? main.weight_gsm : null;
    out.push({ id: 'peplum_ratio', question: `How full is the peplum? (the waist seam is ${cm(L)} round)`, suggested: null,
      options: [1.5, 1.8, 2].map((k) => ({ id: String(k), value: k, label: `${k} to 1`,
        consequence: `A strip ${cm(L * k)} long in all, ${cm(depth)} deep${gsm ? `: ${Math.round((L * k * (depth + 4) * gsm) / 1e4)} g of cloth` : ''}. ${k} cm of cloth is gathered into each cm of seam, so the waist seam holds ${r1(k + 1)} layers.${k >= RULE.gather ? drapeLine(main) : ''}` })) });
  }
  if (a.garment === 'peplum' && a.waist === 'flounce') {
    const Lf = runLength(block, 'front', waistRuns(block, 'front')), depth = A.peplum[a.length] || A.peplum.medium;
    out.push({ id: 'peplum_sweep', question: 'How much does the flounce flare?', suggested: null,
      options: [[45, 'A half circle in all'], [90, 'A full circle in all']].map(([s, label]) => ({ id: String(s), value: s, label,
        consequence: `Each front half is ${cm(Lf)} at the waist and ${cm(Lf + ((s * Math.PI) / 180) * depth)} at the hem: the hem is ${r2((Lf + ((s * Math.PI) / 180) * depth) / Lf)} times the waist. ${s === 90 ? 'Deep folds; much of the hem is on the bias and drops.' : 'A soft flare.'}` })) });
  }
  if (top && a.sleeve && a.sleeve !== 'none') {
    const arm = M.edgeLength(block.pieces.front, M.edgeOf(block.pieces.front, 'armhole')) + M.edgeLength(block.pieces.back, M.edgeOf(block.pieces.back, 'armhole'));
    if (woven) out.push({ id: 'cap_ease', question: `How much ease over the sleeve cap? (the armhole is ${cm(arm)})`, suggested: null,
      options: [1, 2, 2.5, 3.5].map((k) => ({ id: String(k), value: k, label: `${k} cm`, consequence: `The cap is ${cm(arm + k)}, ${r1((k / arm) * 100)} % longer than the armhole. ${k <= 1 ? 'Sets in nearly flat; a shirt sleeve.' : k <= 2 ? 'A smooth rounded cap.' : k <= 2.5 ? 'A full rounded cap; needs careful easing.' : 'Reads as a small puff; visible gathers in a firm cloth.'}` })) });
    if (a.sleeve === 'long-cuff') {
      const cuff = v.wrist + A.cuff_ease;
      out.push({ id: 'wrist_fullness', question: `How full is the sleeve at the cuff? (the cuff is ${cm(cuff)} round)`, suggested: null,
        options: [1.5, 1.8, 2.2].map((k) => ({ id: String(k), value: k, label: `${k} to 1`, consequence: `The sleeve is ${cm(cuff * k)} wide at the wrist, gathered into ${cm(cuff)}.${k >= 2 ? ' A bishop sleeve.' : ''}${drapeLine(cardOf(cards, a.sleeve_cloth || 'main') || main)}` })) });
    }
    if (a.sleeve === 'flutter') {
      const base = v.upper_arm + A.arm_ease[fabric];
      out.push({ id: 'flutter_flare', question: `How wide is the flutter at its hem? (the upper arm with ease is ${cm(base)})`, suggested: null,
        options: [1.3, 1.6, 2].map((k) => ({ id: String(k), value: k, label: `${k} times the arm`, consequence: `The sleeve hem is ${cm(base * k)}. ${k <= 1.3 ? 'A slight flare.' : k <= 1.6 ? 'Stands away from the arm and moves.' : 'Deep folds; the hem is long and has to be narrow.'}${drapeLine(main)}` })) });
    }
  }
  return out;
}

/* ------------------------------------------------------------ the draft */
/* Steps written as text and done at once, so a later step can read what an earlier one made. */
function drafter(block) {
  let pat = block; const steps = [];
  return { get pat() { return pat; }, steps, add(text) { for (const s of T.parse(text)) { pat = T.run(pat, s).pattern; steps.push(s); } }, push(s) { pat = T.run(pat, s).pattern; steps.push(s); } };
}
const q = (s) => JSON.stringify(String(s));
const FIXABLE = new Set(['match-missing', 'match-curve', 'match-gather']);   // technical, not taste: the review's own fix is taken, and said

function neckline(d, kind) {
  if (kind === 'round') return;
  const move = (piece, centre, out, down, depth) => {
    const pc = d.pat.pieces[piece], np = pc.points.neck_point, tip = pc.points.shoulder_tip, c = pc.points[centre], L = Math.hypot(tip[0] - np[0], tip[1] - np[1]), k = Math.min(out, L - 5) / L;
    const n = [r2(np[0] + (tip[0] - np[0]) * k), r2(np[1] + (tip[1] - np[1]) * k)], cy = r2(depth != null ? n[1] + depth : c[1] + down);
    if (k > 0) d.add(`move-point piece=${piece} point=neck_point to=${n[0]},${n[1]}`);
    if (Math.abs(cy - c[1]) > 0.01) d.add(`move-point piece=${piece} point=${centre} to=${c[0]},${cy}`);
    return { n, c: [c[0], cy] };
  };
  /* the first handle keeps the edge level at the centre; the second leaves the shoulder seam square, so the neck runs on smoothly across it */
  const handles = (piece, { n, c }, kx, reach) => {
    const pc = d.pat.pieces[piece], tip = pc.points.shoulder_tip, L = Math.hypot(tip[0] - n[0], tip[1] - n[1]), w = [-(tip[1] - n[1]) / L, (tip[0] - n[0]) / L], k = Math.min(reach, Math.max(0.5, (c[1] - n[1]) * 0.8));
    d.add(`move-handle piece=${piece} edge=neck i=0 to=${r2(c[0] + (n[0] - c[0]) * kx)},${c[1]}`); d.add(`move-handle piece=${piece} edge=neck i=1 to=${r2(n[0] + w[0] * k)},${r2(n[1] + w[1] * k)}`);
  };
  if (kind === 'boat') { handles('front', move('front', 'cf_neck', A.boat.out, 0, A.boat.front), 0.48, 1.6); handles('back', move('back', 'cb_neck', A.boat.out, 0, d.pat.pieces.back.fold ? A.boat.back : null), 0.48, 1.2); }
  if (kind === 'scoop') { handles('front', move('front', 'cf_neck', A.scoop.out, A.scoop.down), 0.6, 4); handles('back', move('back', 'cb_neck', A.scoop.out, 0), 0.5, 1.2); }
  if (kind === 'v') { move('front', 'cf_neck', 0, A.v.down); d.add('curve piece=front edge=neck'); }
}

export function draft({ answers = {}, tastes = {}, views = [], body, cards = [], name = '', why = '' } = {}) {
  const ctx = { cards }, main = cardOf(cards); if (!main) fail('Choose the main fabric card first. The cloth decides whether the block is a woven or a knit one.');
  if (!body || !body.values) fail('Choose the body: the placeholder measurements, or your own.');
  const R = read(answers, views, ctx); if (R.unanswered.length) fail(`Not answered yet: ${R.unanswered.map((id) => Q.find((k) => k.id === id).question).join(' ')} Each answer also needs how sure it is.`);
  const a = Object.fromEntries(R.reads.map((r) => [r.id, r.choice])), fabric = fabricOf(ctx), woven = fabric === 'woven', top = a.garment !== 'skirt';
  const calls = tradeoffs({ answers, tastes, body, cards }), open = calls.filter((c) => !c.options.some((o) => o.id === tastes[c.id])); if (open.length) fail(`Not chosen yet: ${open.map((c) => c.question).join(' ')}`);
  const taste = (id) => { const c = calls.find((k) => k.id === id); return c ? c.options.find((o) => o.id === tastes[id]).value : null; };
  if (a.closure === 'zipper' && !String(why).trim()) fail('A zipper needs its reason: why hooks, snaps or lacing will not do.');
  const ease = woven ? taste('ease') : {}, drafted = blockFor(a, fabric, body, ease), block = drafted.pattern; if (body.placeholder) block.notes = `PLACEHOLDER measurements. ${block.notes}`;
  const d = drafter(block), v = body.values, lines = [], hem = A.hem[fabric], hemHow = woven ? 'double-turned hem, straight stitch' : 'turn under and zigzag';
  const bodyPieces = top ? ['front', 'back'] : [], layer = [];

  if (a.garment === 'dress') d.add('delete-piece piece=sleeve');   // the set's own sleeve: the design's sleeve is drafted below, to its own ease
  if (top) neckline(d, a.neckline);
  if (a.garment === 'top' && !woven && a.length === 'high_hip') { d.add(`lengthen piece=front by=${-A.high_hip}`); d.add(`lengthen piece=back by=${-A.high_hip}`); }

  /* sleeve */
  if (top && a.sleeve !== 'none') {
    const P0 = d.pat.pieces, arm = M.edgeLength(P0.front, M.edgeOf(P0.front, 'armhole')) + M.edgeLength(P0.back, M.edgeOf(P0.back, 'armhole')), H = arm / 3, capEase = woven ? taste('cap_ease') : 0, cloth = a.sleeve_cloth || 'main';
    const cuffLen = r1(v.wrist + A.cuff_ease), base = v.upper_arm + A.arm_ease[fabric], wristPlain = v.wrist + A.wrist_ease[fabric];
    const S = { 'long-cuff': [v.arm_length - A.cuff_depth + A.blouse, r2(cuffLen * (taste('wrist_fullness') || 1))], long: [v.arm_length, wristPlain], 'three-quarter': [r1(v.arm_length * 0.75), r1(wristPlain + 0.3 * (base - wristPlain))], short: [r1(H + A.short_below_cap), base], flutter: [r1(H + A.flutter_below_cap), r1(base * (taste('flutter_flare') || 1))] }[a.sleeve];
    /* The underarm seam may lean at most 0.2 cm for every cm below the cap (11° a side), or it ends in a corner under the arm. Fullness past
       that is added by slashing from the lower edge to the cap and spreading; a lower edge narrower than that is drafted at the limit, and said. */
    let flare = 0;
    { const trial = T.run(d.pat, T.parse(`sleeve piece=sleeve front=front/armhole back=back/armhole length=${r1(S[0])} wrist=${r2(base)} ease=${capEase}`)[0]).pattern.pieces.sleeve.points, width = trial.front_underarm[0] - trial.back_underarm[0], slack = 0.2 * (S[0] - H), lo = r2(width - slack), hi = r2(width + slack);
      if (a.sleeve === 'flutter') flare = Math.max(0, S[1] - Math.min(hi, Math.max(base, lo)));
      else if (S[1] > hi) flare = S[1] - hi;
      else if (S[1] < lo) { lines.push(`The sleeve's lower edge was asked at ${cm(S[1])} and is drafted at ${cm(lo)}: narrower, the underarm seam would end in a corner under the arm.`); S[1] = lo; } }
    d.add(`sleeve piece=sleeve front=front/armhole back=back/armhole length=${r1(S[0])} wrist=${r2(S[1] - flare)} ease=${capEase} fabric=${cloth} name="Sleeve"`);
    if (flare > 0) {   // slash from the lower edge to the cap in four places and spread: the cap keeps its length, the lower edge gets the fullness, and the middle with its grainline stays where it is
      const sl = d.pat.pieces.sleeve, fw = sl.points.front_wrist, bw = sl.points.back_wrist, at = (t) => `${r2(fw[0] + (bw[0] - fw[0]) * t)},${r2(fw[1] + (bw[1] - fw[1]) * t)}`;
      const along = (edge, k) => { const line = G.chainFlatten(M.edgeChain(sl, M.edgeOf(sl, edge)), 0.01), total = line.reduce((t, q, i) => (i ? t + G.dist(line[i - 1], q) : 0), 0); let left = total * k; for (let i = 1; i < line.length; i++) { const step = G.dist(line[i - 1], line[i]); if (left <= step) { const u = left / step; return `${r2(line[i - 1][0] + (line[i][0] - line[i - 1][0]) * u)},${r2(line[i - 1][1] + (line[i][1] - line[i - 1][1]) * u)}`; } left -= step; } return `${r2(line[line.length - 1][0])},${r2(line[line.length - 1][1])}`; };
      /* cap_front runs from the crown to the front underarm, cap_back from the back underarm to the crown; the outer cut of each side is made first */
      for (const [t, hinge, hold] of [[1 / 6, along('cap_front', 2 / 3), 'underarm_back'], [2 / 6, along('cap_front', 1 / 3), 'underarm_back'], [5 / 6, along('cap_back', 1 / 3), 'underarm_front'], [4 / 6, along('cap_back', 2 / 3), 'underarm_front']]) d.add(`pivot piece=sleeve open=${at(t)} hinge=${hinge} opening=${r2(flare / 4)} hold=${hold}`);
    }
    if (a.sleeve === 'long-cuff') {
      const ratio = M.round(S[1] / cuffLen, 4);
      d.add(`cuff piece=cuff length=${cuffLen} depth=${A.cuff_depth} blank=folded overlap=${A.cuff_lap} fabric=main name="Cuff"`);
      d.add(`pair a=cuff/top b=sleeve/${d.pat.pieces.sleeve.edges.filter((e) => /^wrist/.test(e.id)).map((e) => e.id).join('+')} id=cuff_seam`); d.add(`gather seam=cuff_seam ratio=${ratio}`);
      d.add('match-point seam=cuff_seam at=1 b=1'); d.add(`match-point seam=cuff_seam at=${r1(cuffLen - 1)} b=${r1(S[1] - 1)}`);
      d.add('finish edges=cuff/left,cuff/right,cuff/overlap_top method="sew the ends right sides together before turning; two snaps on the overlap" id=cuff_ends');
    } else {
      const how = a.sleeve === 'flutter' ? (woven ? 'narrow hem: turn 3 mm twice, straight stitch' : 'narrow hem: turn once, narrow zigzag') : hemHow;
      const hemEdges = d.pat.pieces.sleeve.edges.filter((e) => /^wrist/.test(e.id)).map((e) => e.id);
      d.add(`finish edges=${hemEdges.map((e) => `sleeve/${e}`).join(',')} method=${q(how)} id=sleeve_hem`); for (const e of hemEdges) d.add(`allowance piece=sleeve edge=${e} width=${a.sleeve === 'flutter' ? 1 : hem}`);
    }
    lines.push(`Sleeve: ${cm(S[0])} long, ${cm(S[1])} at its lower edge, cap ease ${cm(capEase)}${woven ? '' : ' (a knit sleeve is set in flat)'}.`);
  }

  /* peplum */
  if (a.garment === 'peplum') {
    const depth = A.peplum[a.length], fr = waistRuns(d.pat, 'front'), br = waistRuns(d.pat, 'back'), Lf = runLength(d.pat, 'front', fr), Lb = runLength(d.pat, 'back', br);
    if (a.waist === 'gathered') {
      const k = taste('peplum_ratio'), wf = r2(Lf * k), wb = r2(Lb * k);
      d.add(`rect piece=peplum_front width=${wf} height=${depth} fold=left cut=1 name="Peplum front"`); d.add(`rect piece=peplum_back width=${wb} height=${depth} cut=2 name="Peplum back"`);
      d.add(`pair a=front/${fr.join('+')} b=peplum_front/top id=waist_front`); d.add(`gather seam=waist_front ratio=${M.round(wf / Lf, 4)}`);
      d.add(`pair a=back/${br.join('+')} b=peplum_back/top id=waist_back`); d.add(`gather seam=waist_back ratio=${M.round(wb / Lb, 4)}`);
      d.add('match-point seam=waist_front at=1 b=1'); d.add(`match-point seam=waist_front at=${r1(Lf - 1)} b=${r1(wf - 1)}`);
      d.add('match-point seam=waist_back at=1 b=1'); d.add(`match-point seam=waist_back at=${r1(Lb - 1)} b=${r1(wb - 1)}`);
      d.add('pair a=peplum_front/right b=peplum_back/right id=peplum_side'); d.add('pair a=peplum_back/left b=mirror id=peplum_centre_back'); d.add(`match-point seam=peplum_side at=${r1(depth / 2)}`);
      d.add(`finish edges=peplum_front/bottom,peplum_back/bottom method=${q(hemHow)} id=peplum_hem`);
      for (const p of ['peplum_front', 'peplum_back']) { d.add(`allowance piece=${p} edge=bottom width=${hem}`); d.add(`allowance piece=${p} edge=top width=1.5`); }
      lines.push(`Peplum: ${cm(depth)} long, gathered ${k} to 1: ${cm(2 * (wf + wb))} of cloth into ${cm(2 * (Lf + Lb))} of waist.`);
    } else {
      const s = taste('peplum_sweep');
      d.add(`flounce piece=peplum_front inner=${r2(2 * Lf)} depth=${depth} sweep=${2 * s} fold=yes cut=1 name="Peplum front"`); d.add(`flounce piece=peplum_back inner=${r2(Lb)} depth=${depth} sweep=${s} cut=2 name="Peplum back"`);
      d.add(`pair a=front/${fr.join('+')} b=peplum_front/inner id=waist_front`); d.add(`pair a=back/${br.join('+')} b=peplum_back/inner id=waist_back`);
      d.add('pair a=peplum_front/end_b b=peplum_back/end_b id=peplum_side'); d.add('pair a=peplum_back/end_a b=mirror id=peplum_centre_back');
      d.add(`finish edges=peplum_front/outer,peplum_back/outer method=${q(woven ? 'narrow hem: turn 3 mm twice, straight stitch' : hemHow)} id=peplum_hem`);
      lines.push(`Peplum: a flounce ${cm(depth)} long, ${4 * s}° in all.`);
    }
    layer.push('peplum_front', 'peplum_back');
  }

  /* dress: the skirt joined at the waist */
  if (a.garment === 'dress') {
    d.add(`pair a=front/${waistRuns(d.pat, 'front').join('+')} b=skirt_front/${waistRuns(d.pat, 'skirt_front').join('+')} id=waist_front`);
    d.add(`pair a=back/${waistRuns(d.pat, 'back').join('+')} b=skirt_back/${waistRuns(d.pat, 'skirt_back').join('+')} id=waist_back`);
    layer.push('skirt_front', 'skirt_back');
  }
  if (a.garment === 'skirt') layer.push('skirt_front', 'skirt_back');

  /* neck facings, where the cloth is a woven */
  if (top && woven) { d.add(`facing piece=front edges=neck width=${A.facing} fabric=main`); d.add(`facing piece=back edges=neck width=${A.facing} fabric=main`); }

  /* layers */
  const shell = [...bodyPieces, ...layer].filter((id) => d.pat.pieces[id]);
  if (a.layers === 'overlay') { for (const id of shell) d.add(`copy-piece piece=${id} as=${id}_overlay fabric=overlay name=${q(`${d.pat.pieces[id].name}, overlay`)}`); lines.push(`Overlay: ${shell.length} pieces cut again in the overlay cloth, ${a.overlay_build === 'as-one' ? 'basted to the base and sewn as one' : 'sewn separately and joined at the edges'}.`); }
  if (a.layers === 'lining') { const done = []; for (const id of shell) { try { d.add(`lining piece=${id}`); done.push(id); } catch (x) { if (!(x instanceof M.DraperError)) throw x; lines.push(`${d.pat.pieces[id].name} is not lined: ${x.message}`); } } lines.push(`Lining: ${done.length} pieces.`); }

  /* closure */
  const seamIds = () => (d.pat.seams || []).map((s) => s.id);
  if (a.closure !== 'pull-on') {
    const reason = a.closure === 'zipper' ? ` why=${q(String(why).trim())}` : '';
    for (const id of ['centre_back', 'skirt_centre_back']) if (seamIds().includes(id)) d.add(`closure seam=${id} kind=${a.closure}${reason}`);
    if (!seamIds().some((id) => /centre_back$/.test(id))) fail('This block has no centre-back seam to open.');
  }
  const title = name.trim() || `${{ top: 'Top', peplum: 'Peplum top', skirt: 'Skirt', dress: 'Dress' }[a.garment]} from reference`;
  d.add(`rename name=${q(title)}`);

  /* the project */
  const pr = P.newProject(P.newBlock(block)), at = new Date().toISOString(); pr.name = title; pr.cards = cards.map((c) => ({ role: c.role, card: M.clone(c.card) })); pr.steps = d.steps;
  /* the review's own fixes for what is technical, taken and said */
  for (let pass = 0; pass < 3; pass++) {
    const fix = review(d.pat, pr).errors.filter((e) => FIXABLE.has(e.code) && e.steps); if (!fix.length) break;
    for (const e of fix) for (const s of e.steps) { try { d.push(s); lines.push(`Added: ${T.format(s)} (${e.fix})`); } catch (x) { if (!(x instanceof M.DraperError)) throw x; } }
  }
  /* what was read and what was chosen, in the project's choices: the review shows them, and a later session can see them */
  const choices = [];
  for (const r of R.reads) { const qq = questions(answers, ctx).find((k) => k.id === r.id); choices.push({ id: `read-${r.id}`, question: r.question, choice: r.choice, label: r.label, confidence: r.confidence, low: r.low, why: r.why, options: qq.options.map((o) => ({ id: o.id, label: o.label })), at }); }
  for (const c of calls) { const o = c.options.find((k) => k.id === tastes[c.id]); choices.push({ id: `taste-${c.id}`, question: c.question, choice: o.id, label: o.label, consequence: o.consequence, options: c.options.map((k) => ({ id: k.id, label: k.label, consequence: k.consequence })), at, step: true }); }
  pr.choices = choices;
  /* every taste call is also a `note` step at the head of the list, so the history of the design says what was chosen and what it costs */
  const said = calls.map((c) => { const o = c.options.find((k) => k.id === tastes[c.id]); return P.noteStep(`taste-${c.id}`, o.id, `${c.question} Chosen: ${o.label}. ${o.consequence}`); });
  /* a question the review would ask again is answered where the wizard asked the same thing */
  const same = { 'overlay-layers': a.overlay_build, 'peplum-shape': a.garment === 'peplum' ? (a.waist === 'gathered' ? 'rectangle' : 'shaped') : null, 'woven-ease': woven && tastes.ease ? 'keep' : null };
  for (const ask of review(d.pat, pr).asks) if (same[ask.code] && ask.options.some((o) => o.id === same[ask.code])) { const o = ask.options.find((k) => k.id === same[ask.code]); pr.choices = P.viaNote(answer(pr, ask, o.id, at), ask.code); said.push(P.noteStep(ask.code, o.id, `${ask.question} Chosen: ${o.label}, as it was read from the pictures. ${o.consequence}`)); }
  pr.steps = [...said.filter((n) => /^taste-/.test(n.about)), ...d.steps, ...said.filter((n) => !/^taste-/.test(n.about))];

  const rev = review(d.pat, pr), stop = rev.errors.filter((e) => e.code === 'no-opening' || e.code === 'stretch-short');
  if (stop.length) fail(`Not drafted: ${stop.map((e) => e.text).join(' ')}`);
  const assumptions = [...R.assumptions, ...(body.placeholder ? ['The body is the PLACEHOLDER measurements: round numbers for testing, not a body.'] : []), ...(R.ask.length ? [`No ${R.ask.map((x) => VIEW_NAME[x]).join(', ')} view was given.`] : [])];
  pr.notes = ['Drafted from a reference by the checklist. Nothing was read off a picture by the page.',
    `Read: ${R.reads.map((r) => `${r.label} (${CONF_NAME[r.confidence]})`).join('; ')}.`,
    calls.length ? `Chosen: ${calls.map((c) => `${c.id.replace(/_/g, ' ')} ${c.options.find((o) => o.id === tastes[c.id]).label}`).join('; ')}.` : '',
    assumptions.length ? `Assumptions:\n${assumptions.map((x) => `- ${x}`).join('\n')}` : 'Assumptions: none.', ...lines].filter(Boolean).join('\n');
  return { project: pr, pattern: d.pat, review: rev, assumptions, lines, report: drafted.report };
}

/* The answers of the two demos, for the gate and for a first look. Invented. */
export const DEMO = {
  a: { name: 'Demo A: peplum blouse (invented)', views: ['front', 'back', 'detail'],
    answers: { garment: ['peplum', 'seen'], fit: ['close', 'inferred'], neckline: ['round', 'seen'], sleeve: ['long-cuff', 'seen'], length: ['medium', 'seen'], waist: ['gathered', 'seen'], closure: ['hooks', 'inferred'], layers: ['overlay', 'seen'], overlay_build: ['as-one', 'guessed'], sleeve_cloth: ['other', 'seen'] },
    tastes: { ease: 'close', peplum_ratio: '1.8', cap_ease: '2.5', wrist_fullness: '1.8' } },
  b: { name: 'Demo B: boat-neck top (invented)', views: ['front'],
    answers: { garment: ['top', 'seen'], fit: ['close', 'seen'], neckline: ['boat', 'seen'], sleeve: ['flutter', 'seen'], length: ['hip', 'inferred'], closure: ['pull-on', 'inferred'], layers: ['one', 'seen'] },
    tastes: { flutter_flare: '1.6' } },
};
export const demoAnswers = (k) => Object.fromEntries(Object.entries(DEMO[k].answers).map(([id, [choice, confidence]]) => [id, { choice, confidence }]));
