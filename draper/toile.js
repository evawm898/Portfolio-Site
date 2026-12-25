/* draper/toile.js — toiles, and which way to fit a design before the real cloth is cut. Pure: no DOM, no storage.

     compatible(A, B)                 -> { ok, reasons, want }           may cloth B stand in for cloth A in a toile?
     compensation(pattern, A, B)      -> { across, along, lines }        the factors that make a toile in B sit as the garment will in A
     substitute(pattern, A, B)        -> { ok, pattern, across, along, transfer, lines, seams } | { ok: false, reasons, want }
     transfers(A, B)                  -> { yes: [text], no: [{ what, why }] }   what a toile in B tells about the garment in A
     mapBack(correction, comp, block) -> { correction, factor, direction, text }   an amount measured on the toile, as it is on the pattern
     toileFitting(list, comp, B, block) -> a fitting for draper/fit.js (plan, applyFitting)
     wearable(pattern, opts)          -> { pattern, edges, lines }       the real pattern with 2.5 cm on the fitting seams
     decide(pattern, project, given)  -> { recommend, reasons, options, facts }   cut straight, wearable toile, substitute toile, or paper
     choose(project, decision, id)    -> the project's `choices` with the method chosen;  history(project) -> lines

   A toile pattern is a DERIVED COPY. Nothing here changes the pattern it was given, the project's steps or its block: the only
   way a toile changes the block is a correction handed to draper/fit.js, as after any fitting.

   THE COMPENSATION RULE. As worn, a knit with negative ease is stretched by need = body / pattern − 1 across. A card says how far
   the cloth stretches at one load (docs/fabric-card.md), so need / card stretch is the share of that load the fit puts on the
   cloth, taking stretch to grow evenly with load (it does not quite; this is the approximation). The toile is drafted so that
   cloth B carries the same share:  need_B = need_A × stretch_B / stretch_A,  toile = body / (1 + need_B),  factor = toile / pattern.
   Each direction on its own: across from the body's girth, along only when a length is given that the garment is stretched over.
   Where the pattern is not smaller than the body nothing is stretched by the fit, and the factor is 1.

   Every limit is a named number in LIMITS. None was measured on a garment; tools/draper/notes/toile.md lists them. */
import * as G from './geom.js';
import * as M from './model.js';
import * as F from './fit.js';
import * as N from './nest.js';
import { R, girths, answer } from './rules.js';
import { cardFor } from './project.js';
import { readCard } from './sim/card.js';
import { walkAll } from './walk.js';

const fail = (m) => { throw new M.DraperError(m); };
const cm = (x) => `${M.round(x, 2)} cm`, pct = (x) => `${M.round(x, 1)} %`, metres = (x) => `${(x / 100).toFixed(2)} m`;
export const LIMITS = {
  stretchy: R.stretchy,      // % across from which a card is a stretch cloth (draper/rules.js)
  stretch_apart: 0.25,       // a stand-in's stretch may differ from the real cloth's by a quarter of it, in a direction that is compensated
  weight_apart: 1.5,         // the heavier of the two cloths may weigh at most 1.5 times the lighter
  wearable_sa: 2.5,          // cm of allowance on the fitting seams of a wearable toile
  fitted_ease: R.fitted_ease, // cm of bust ease under which a woven counts as close-fitting (draper/rules.js)
  weight_note: 0.15,         // weights more than 15 % apart: the hang does not transfer
  drape_note: 8,             // drape coefficients more than 8 points apart: folds do not transfer
  stretch_note: 5,           // stretch more than 5 points apart: how tight it feels does not transfer exactly
  recovery_note: 3,          // recovery more than 3 points apart: bagging does not transfer
};
export const FITTING_SEAMS = ['side', 'shoulder', 'centre_back', 'underarm'];
export const METHODS = { straight: 'Cut straight in the real cloth', wearable: 'Wearable toile', substitute: 'Substitute toile in another cloth', tissue: 'Paper fit only' };
const card = (c) => { try { return readCard(c); } catch (e) { return fail(`The fabric card cannot be read: ${e.message}`); } };
const across = (c) => c.stretch.weft_pct, along = (c) => c.stretch.warp_pct, stretchy = (c) => across(c) >= LIMITS.stretchy;

/* ------------------------------------------------------------ may B stand in for A? */
/* reasons: why not, each with its numbers. want: what a stand-in for A has to be, in words. */
export function compatible(A, B, opts = {}) {
  const a = card(A), b = card(B), reasons = [], k = LIMITS.stretch_apart, w = LIMITS.weight_apart;
  if (stretchy(a) !== stretchy(b)) reasons.push(stretchy(a)
    ? `${b.name} stretches ${pct(across(b))} across and ${a.name} ${pct(across(a))}. A cloth under ${LIMITS.stretchy} % is cut like a woven: it cannot be pulled on over the body at the size the knit is drafted, so the toile would show nothing about the fit.`
    : `${b.name} stretches ${pct(across(b))} across and ${a.name} ${pct(across(a))}. A stretch cloth gives where the woven will not, so a toile in it hides every tight place.`);
  else if (stretchy(a)) {
    const d = Math.abs(across(b) - across(a)) / across(a); if (d > k + 1e-9) reasons.push(`${b.name} stretches ${pct(across(b))} across and ${a.name} ${pct(across(a))}: ${pct(d * 100)} apart, and the limit is ${pct(k * 100)}. Past it the size can be compensated but the way the cloth holds the body cannot.`);
    const dl = Math.abs(along(b) - along(a)) / along(a); if (opts.along && dl > k + 1e-9) reasons.push(`Along the length ${b.name} stretches ${pct(along(b))} and ${a.name} ${pct(along(a))}: ${pct(dl * 100)} apart, and the limit is ${pct(k * 100)}. This garment is stretched along its length as well.`);
  }
  const hi = Math.max(a.weight_gsm, b.weight_gsm), lo = Math.min(a.weight_gsm, b.weight_gsm);
  if (hi / lo > w + 1e-9) reasons.push(`${b.name} weighs ${b.weight_gsm} g/m² and ${a.name} ${a.weight_gsm} g/m²: ${M.round(hi / lo, 2)} times apart, and the limit is ${w}. Lengths and levels on the body would not be the garment's.`);
  const want = `A stand-in for ${a.name} ${stretchy(a) ? `stretches between ${pct(across(a) * (1 - k))} and ${pct(across(a) * (1 + k))} across` : `stretches under ${LIMITS.stretchy} % across`} and weighs between ${Math.ceil(a.weight_gsm / w)} and ${Math.floor(a.weight_gsm * w)} g/m².`;
  return { ok: !reasons.length, reasons, want };
}

/* ------------------------------------------------------------ the compensation */
/* Where the pattern is measured against the body, across: the bust, else the waist, else the hip against the hem. null when the
   pattern has no measurement to compare with (then nothing is compensated, and that is said). */
export function fitOf(pattern) {
  const g = girths(pattern), m = pattern.measurements || {};
  const at = g.bust && m.bust ? ['bust', m.bust, g.bust] : g.waist && m.waist ? ['waist', m.waist, g.waist] : g.hem && m.hip ? ['hip', m.hip, g.hem] : null;
  return at ? { what: at[0], body: at[1], pattern: at[2] } : null;
}
function one(fit, sa, sb) {
  if (!fit) return { factor: 1, why: 'none' };
  if (!(fit.pattern < fit.body - 0.05)) return { ...fit, factor: 1, why: 'loose' };
  const need_a = (fit.body / fit.pattern - 1) * 100, share = need_a / sa, need_b = share * sb, toile = fit.body / (1 + need_b / 100);
  return { ...fit, need_a_pct: need_a, share, need_b_pct: need_b, toile, factor: toile / fit.pattern, why: 'stretched' };
}
/* opts.fit: { what, body, pattern } across, instead of what fitOf finds. opts.along: the same along the length, for a garment
   that is stretched over a length of the body (a bodysuit, leggings); without it the length is kept. */
export function compensation(pattern, A, B, opts = {}) {
  const a = card(A), b = card(B), knit = stretchy(a) && stretchy(b), lines = [];
  const x = knit ? one(opts.fit || fitOf(pattern), across(a), across(b)) : { ...(opts.fit || fitOf(pattern) || {}), factor: 1, why: 'woven' };
  const y = knit && opts.along ? one(opts.along, along(a), along(b)) : { ...(opts.along || {}), factor: 1, why: knit ? 'none' : 'woven' };
  const say = (d, dir, sa, sb) => {
    if (d.why === 'woven') return `Neither cloth is a stretch cloth, so the fit stretches nothing ${dir}: the toile is cut as the pattern is.`;
    if (d.why === 'none') return dir === 'across' ? 'The pattern has no body measurement to compare across, so nothing is compensated across. Give the bust, waist or hip in the block.' : 'Along the length the garment is not stretched over the body, so the toile is as long as the pattern.';
    if (d.why === 'loose') return `${dir === 'across' ? 'Across' : 'Along'}, at the ${d.what}: the pattern is ${cm(d.pattern)} and the body ${cm(d.body)}. The fit stretches nothing there, so the toile is cut as the pattern is.`;
    return `${dir === 'across' ? 'Across' : 'Along'}, at the ${d.what}: the body is ${cm(d.body)} and the pattern ${cm(d.pattern)}, so ${a.name} is stretched ${pct(d.need_a_pct)} as worn. That is ${pct(d.share * 100)} of the ${pct(sa)} it gives at the card's load. ${b.name} gives ${pct(sb)}; the same share of it is ${pct(d.need_b_pct)}, so the toile is ${cm(d.toile)} there: ${cm(Math.abs(M.round(d.toile, 2) - M.round(d.pattern, 2)))} ${d.toile > d.pattern ? 'more' : 'less'}, every piece ${M.round(d.factor, 4)} times as ${dir === 'across' ? 'wide' : 'long'}.`;
  };
  lines.push(say(x, 'across', across(a), across(b)), say(y, 'along', along(a), along(b)));
  if (x.why === 'stretched' && x.share > R.use_of_stretch) lines.push(`The fit uses ${pct(x.share * 100)} of the cloth's stretch, more than the ${pct(R.use_of_stretch * 100)} the rules allow. The toile will show that as tightness; see review.`);
  if (x.why === 'stretched' || y.why === 'stretched') lines.push('This takes stretch to grow evenly with load. It is close for cloths this near each other and is not exact.');
  return { across: x, along: y, lines };
}

/* A copy of the pattern with every piece kx times as wide across its grain and ky times as long along it. Seam allowances are
   not scaled. Notches keep their place along their edge; a stated ease grows with its seam. A piece without a grainline is
   taken to run down the page, and named in `assumed`. */
export function scaled(pattern, kx, ky) {
  const pat = M.clone(pattern), assumed = [];
  for (const [id, pc] of Object.entries(pat.pieces)) {
    const src = pattern.pieces[id]; let u = [0, 1];
    if (pc.grain && G.dist(pc.grain[0], pc.grain[1]) > 1e-9) u = G.unit(G.sub(pc.grain[1], pc.grain[0])); else assumed.push(id);
    const n = G.perp(u), f = (q) => { const s = G.dot(q, u) * ky, t = G.dot(q, n) * kx; return [M.round(u[0] * s + n[0] * t), M.round(u[1] * s + n[1] * t)]; };
    for (const k of Object.keys(pc.points)) pc.points[k] = f(pc.points[k]);
    for (const e of pc.edges) if (e.curve) e.curve = e.curve.map(f);
    if (pc.grain) pc.grain = pc.grain.map(f);
    for (const l of pc.lines || []) { l.a = f(l.a); l.b = f(l.b); }
    for (const m of pc.marks || []) m.at = f(m.at);
    for (const e of pc.edges) if (e.notches) { const L0 = M.edgeLength(src, M.edgeOf(src, e.id)), L1 = M.edgeLength(pc, e); for (const k of e.notches) k.at = M.round(L0 > 1e-9 ? (k.at * L1) / L0 : k.at, 3); }
  }
  const side = (p, s) => s.a.reduce((t, r) => t + r.edges.reduce((v, e) => v + (M.isMouth(p.pieces[r.piece], e) ? 0 : M.edgeLength(p.pieces[r.piece], M.edgeOf(p.pieces[r.piece], e))), 0), 0);
  for (const s of pat.seams || []) if (s.ease) { const L0 = side(pattern, s), L1 = side(pat, s); if (L0 > 1e-9) s.ease = M.round((s.ease * L1) / L0, 3); }
  return { pattern: pat, assumed };
}

/* What a toile in B shows about the garment in A, and what it does not, from where the two cards differ. */
export function transfers(A, B) {
  const a = card(A), b = card(B), no = [], d = (x, y) => Math.abs(x - y);
  const yes = ['Lengths: bodice, sleeve and hem levels.', 'Balance: whether the side seams hang straight and the hem is level front to back.', 'Where the neckline sits, and how wide and deep it is.', 'Where darts and style lines fall on the body.', 'Where the shoulder seam and the armhole sit.'];
  const w = d(a.weight_gsm, b.weight_gsm) / a.weight_gsm, dc = d(a.drape.coefficient_pct, b.drape.coefficient_pct), sx = d(across(a), across(b)), sy = d(along(a), along(b));
  const ra = Math.min(a.recovery_pct.warp, a.recovery_pct.weft), rb = Math.min(b.recovery_pct.warp, b.recovery_pct.weft);
  if (dc > LIMITS.drape_note) no.push({ what: 'Drape: how folds, gathers and flounces hang.', why: `The drape coefficients are ${pct(a.drape.coefficient_pct)} and ${pct(b.drape.coefficient_pct)}: the toile is ${b.drape.coefficient_pct > a.drape.coefficient_pct ? 'stiffer' : 'softer'}.` });
  if (w > LIMITS.weight_note) no.push({ what: 'How much a long piece drops under its own weight, and how a hem swings.', why: `The weights are ${a.weight_gsm} and ${b.weight_gsm} g/m².` });
  if (sx > LIMITS.stretch_note || sy > LIMITS.stretch_note) no.push({ what: 'Cling: how tight it feels, and where it pulls when moving.', why: `The stretch is ${pct(across(a))} across and ${pct(along(a))} along against ${pct(across(b))} and ${pct(along(b))}. The size is compensated across; the feel is only close.` });
  if (d(ra, rb) > LIMITS.recovery_note) no.push({ what: 'Recovery: whether it bags at the elbow or seat, and whether a neckline stays up.', why: `The recovery is ${pct(ra)} against ${pct(rb)}.` });
  no.push({ what: 'How the seams behave: puckering, stretching under the foot, curling edges, fraying.', why: 'That belongs to the cloth. Sew a test seam in the real cloth.' });
  return { yes, no };
}

/* The toile pattern, or the refusal. opts: as compensation takes. */
export function substitute(pattern, A, B, opts = {}) {
  const errors = M.validate(pattern).errors; if (errors.length) fail(`The pattern has errors: ${errors[0]}`);
  const a = card(A), b = card(B), fit = compatible(A, B, opts);
  if (!fit.ok) return { ok: false, reasons: fit.reasons, want: fit.want, lines: [`${b.name} cannot stand in for ${a.name}.`, ...fit.reasons, fit.want] };
  const comp = compensation(pattern, A, B, opts), kx = comp.across.factor, ky = comp.along.factor, s = scaled(pattern, kx, ky), pat = s.pattern, lines = [...comp.lines];
  pat.name = `${pattern.name || 'Pattern'}, toile in ${b.name}`;
  pat.notes = [`TOILE. Cut in ${b.name} in place of ${a.name}. Every piece is ${M.round(kx, 4)} times as wide across the grain and ${M.round(ky, 4)} times as long as the pattern. An amount measured on this toile is divided by the same number before it goes on the pattern.`, pattern.notes || ''].filter(Boolean).join('\n\n');
  for (const pc of Object.values(pat.pieces)) pc.fabric = 'toile';
  if (s.assumed.length) lines.push(`${s.assumed.map((id) => M.pieceName(pattern, id)).join(', ')}: no grainline, so "across" was taken as across the page.`);
  const was = new Map(walkAll(pattern).map((w) => [w.id, w.ok])), seams = walkAll(pat).filter((w) => !w.ok && was.get(w.id)).map((w) => w.id);
  if (seams.length) lines.push(`! On the toile the seam${seams.length > 1 ? 's' : ''} ${seams.map(M.label).join(', ')} no longer match${seams.length > 1 ? '' : 'es'}, because the pieces are cut on different grains and were scaled in different directions. Ease the longer side in.`);
  return { ok: true, pattern: pat, across: comp.across, along: comp.along, transfer: transfers(A, B), lines, seams, a: a.name, b: b.name };
}

/* ------------------------------------------------------------ corrections from a toile, back onto the pattern */
/* Which way an amount of each correction runs on the body: across the grain, along it, or both. */
function direction(c, block) {
  const k = c.kind;
  if (['lengthen', 'shorten', 'swayback', 'shoulder-slope', 'forward-shoulder'].includes(k)) return 'along';
  if (k === 'dart-point') return c.direction === 'lower' || c.direction === 'higher' ? 'along' : 'across';
  if (k === 'armhole-gape') return 'both';
  if ((k === 'take-in' || k === 'let-out') && block) {           // an amount at a seam is square to the seam
    const s = (block.seams || []).find((x) => x.id === (c.seam || 'side')), r = s && s.a[0], pc = r && block.pieces[r.piece], e = pc && pc.edges.find((x) => x.id === r.edges[0]);
    if (e && pc.grain) { const v = G.unit(G.sub(pc.points[e.to], pc.points[e.from])), u = G.unit(G.sub(pc.grain[1], pc.grain[0])); return Math.abs(G.dot(v, u)) >= 0.7071 ? 'across' : 'along'; }
  }
  return 'across';
}
/* comp: what compensation or substitute gave ({ across: { factor }, along: { factor } }). The amount is divided by the factor
   of its direction and rounded to 0.01 cm; everything else in the correction is kept. */
export function mapBack(correction, comp, block = null) {
  if (!correction || !F.KINDS[correction.kind]) fail(`There is no correction "${correction && correction.kind}".`);
  const a = Number(correction.amount); if (!Number.isFinite(a) || a === 0) fail('Give the amount measured on the toile, in cm. It cannot be 0.');
  const kx = comp.across.factor, ky = comp.along.factor, dir = direction(correction, block), factor = dir === 'across' ? kx : dir === 'along' ? ky : Math.sqrt((kx * kx + ky * ky) / 2), amount = M.round(a / factor, 2);
  const c = { ...M.clone(correction), amount }, way = dir === 'both' ? 'partly across and partly along' : dir === 'across' ? 'across the grain' : 'along the grain';
  const text = Math.abs(factor - 1) < 1e-9 ? `${F.describe(correction)}: it runs ${way}, where the toile is the size of the pattern, so it is ${cm(a)} on the pattern too.`
    : `${F.describe(correction)}: ${cm(a)} on the toile runs ${way}, where the toile is ${M.round(factor, 4)} times the pattern. On the pattern it is ${a} ÷ ${M.round(factor, 4)} = ${cm(amount)}.`;
  return { correction: c, factor, direction: dir, measured: a, text };
}
/* What was measured on a toile in B, as a fitting for draper/fit.js: every amount mapped back, and the notes saying how. */
export function toileFitting(list, comp, B, block = null, more = {}) {
  if (!list || !list.length) fail('Nothing was measured on the toile.');
  const b = card(B), maps = list.map((c) => mapBack(c, comp, block));
  return { ...(more.date ? { date: more.date } : {}), garment: 'toile', fabric: b.name, notes: [more.notes || '', `Measured on a substitute toile in ${b.name}. ${maps.map((m) => m.text).join(' ')}`].filter(Boolean).join(' '), corrections: maps.map((m) => m.correction) };
}

/* ------------------------------------------------------------ the wearable toile */
const words = (id) => String(id).split(/[_\s-]+/);
const fitting = (id, list) => list.some((w) => String(id) === w || `_${id}_`.includes(`_${w}_`));
/* A copy of the pattern with `width` cm (2.5) of allowance on the fitting seams: side, shoulder, centre back and the sleeve
   underarm, found by the names of the seams. opts.also: words for more edges ('hem', 'neck', 'armhole'), matched against an
   edge's own name. An edge on the fold has nothing to let out and stays at 0; a wider allowance is never made narrower.
   Every piece that got it says so in its name, which is printed on it; the stitching line is drawn as always (draper/print.js).
   { pattern, edges: [{ piece, edge, was, now, seam }], room: { [seam]: cm that can be let out in all }, lines } */
export function wearable(pattern, opts = {}) {
  const errors = M.validate(pattern).errors; if (errors.length) fail(`The pattern has errors: ${errors[0]}`);
  const width = opts.width ?? LIMITS.wearable_sa, list = opts.seams || FITTING_SEAMS, also = opts.also || [], pat = M.clone(pattern), edges = [], room = {}, onFold = [], lines = [];
  if (!(width > 0 && width <= 6)) fail('The allowance of a wearable toile is between 0 and 6 cm.');
  const widen = (id, eid, seam) => {
    const pc = pat.pieces[id], e = pc && pc.edges.find((x) => x.id === eid); if (!e || M.isMouth(pc, eid) || edges.some((k) => k.piece === id && k.edge === eid)) return;
    if (M.foldEdges(pc).includes(eid)) { onFold.push(`${M.label(eid)} of ${pc.name || id}`); return; }
    const was = M.allowanceOf(pc, e); if (was >= width - 1e-9) return; e.sa = width; edges.push({ piece: id, edge: eid, was, now: width, seam }); room[seam] = M.round((room[seam] || 0) + (width - was) * times, 2);
  };
  /* the room a seam has is both its sides together: a seam to the piece's own mirror image has the same edge on both */
  let times = 1;
  for (const s of pat.seams || []) if (fitting(s.id, list)) { times = s.b === 'mirror' ? 2 : 1; for (const r of [...s.a, ...(Array.isArray(s.b) ? s.b : [])]) for (const e of r.edges) widen(r.piece, e, s.id); }
  times = 1; for (const [id, pc] of Object.entries(pat.pieces)) for (const e of pc.edges) if (also.some((w) => words(e.id).includes(w))) widen(id, e.id, e.id);
  /* a second layer cut from the same outline (an overlay, a lining) is sewn into the same seams, so it gets the same; it adds no room */
  times = 0; for (const [id, pc] of Object.entries(pat.pieces)) if (pc.from != null && pat.pieces[pc.from]) for (const k of edges.filter((x) => x.piece === pc.from)) widen(id, k.edge, k.seam);
  if (!edges.length) fail(`No seam of this pattern is called ${list.map(M.label).join(', ')}, so there is nothing to give ${cm(width)} to. Name the seams, or say which: seams: [ids].`);
  for (const [id, pc] of Object.entries(pat.pieces)) { const mine = edges.filter((k) => k.piece === id); if (mine.length) pc.name = `${pc.name || id} (wearable toile: ${cm(width)} on ${mine.map((k) => M.label(k.edge)).join(', ')})`; }
  pat.name = `${pattern.name || 'Pattern'}, wearable toile`;
  pat.notes = [`WEARABLE TOILE. ${cm(width)} of seam allowance on ${[...new Set(edges.map((k) => M.label(k.seam)))].join(', ')}, so those seams can be let out. Sew on the stitching line, which is drawn; baste first, fit, then sew and trim.`, pattern.notes || ''].filter(Boolean).join('\n\n');
  const seams = [...new Set(edges.map((k) => k.seam))];
  lines.push(`${cm(width)} of allowance on ${seams.map(M.label).join(', ')}: ${edges.length} edge${edges.length === 1 ? '' : 's'} on ${new Set(edges.map((k) => k.piece)).size} piece${new Set(edges.map((k) => k.piece)).size === 1 ? '' : 's'}. Necks, armholes, sleeve caps and hems are as drafted${also.length ? `, but for ${also.join(', ')}` : ''}.`);
  lines.push(`Each of these seams can be let out by up to ${seams.map((s) => `${cm(room[s])} (${M.label(s)})`).join(', ')}, both sides together, and still have the drafted allowance.`);
  if (onFold.length) lines.push(`On the fold, so nothing to let out: ${[...new Set(onFold)].join(', ')}.`);
  lines.push('The stitching line is marked on every piece. Baste on it, fit, then sew and trim to the drafted allowance.');
  return { pattern: pat, edges, room, lines, width };
}

/* ------------------------------------------------------------ which way to fit */
/* given: { replaceable: true | false, role?: 'main' }. Reads the project's cards (the real cloth: role, else main; the stand-in:
   role 'toile'), its stock[role] (draper/nest.js) and how far the block has been fitted (draper/fit.js).
   { ask } when `replaceable` was not said; else { recommend, reasons, options: [{ id, label, can, cost, shows }], facts }.
   opts.lay(pattern, role, stock) may replace the nesting (the page keeps the last one). */
export function decide(pattern, project, given = {}, opts = {}) {
  if (given.replaceable !== true && given.replaceable !== false) return { ask: 'Can this cloth be bought again if a piece is cut wrong?' };
  const role = given.role || 'main', A0 = (project.cards || []).find((c) => c.role === role) || (project.cards || []).find((c) => c.role === 'main'), B0 = (project.cards || []).find((c) => c.role === 'toile');
  const A = A0 ? card(A0.card) : null, B = B0 ? card(B0.card) : null, knit = !!A && stretchy(A), fit = fitOf(pattern), ease = fit ? fit.pattern - fit.body : null;
  const fitted = ease == null ? true : knit ? ease < 0 : ease < LIMITS.fitted_ease, m = F.maturity(project), proven = m.fittings > 0 && m.openIssues === 0;
  const stock = (project.stock || {})[role], known = !!stock && Number(stock.width_cm) > 0 && Number(stock.length_cm) > 0, lay = opts.lay || ((p, r, s) => N.nestRole(p, r, s));
  let need = null, needW = null, wear = null; try { wear = wearable(pattern); } catch (e) { if (!(e instanceof M.DraperError)) throw e; }
  if (known) { const r = lay(pattern, role, stock); need = r.overflow && r.overflow.too_wide.length ? null : r.used_cm; if (wear) { const rw = lay(wear.pattern, role, stock); needW = rw.overflow && rw.overflow.too_wide.length ? null : rw.used_cm; } }
  const have = known ? Number(stock.length_cm) : null, fitsW = needW != null && needW <= have + 1e-6, two = needW != null && need != null && needW + need <= have + 1e-6, sub = A && B ? compatible(A, B) : null, canSub = !!sub && sub.ok;
  const risk = (fitted ? 1 : 0) + (proven ? 0 : 1), paper = !(knit && ease != null && ease < 0), cloth = A ? A.name : `the ${role} cloth`;
  let pick;
  if (!given.replaceable) pick = risk ? (canSub ? 'substitute' : two ? 'wearable' : 'substitute') : fitsW ? 'wearable' : paper ? 'tissue' : 'straight';
  else pick = risk === 2 ? (fitsW ? 'wearable' : canSub ? 'substitute' : paper ? 'tissue' : 'straight') : risk === 1 ? (paper ? 'tissue' : fitsW ? 'wearable' : 'straight') : 'straight';
  const reasons = [];
  reasons.push(fit ? (knit ? `The pattern is ${cm(fit.pattern)} round the ${fit.what} and the body ${cm(fit.body)}: ${ease < 0 ? `${cm(-ease)} smaller, a close fit that the stretch has to make up` : `${cm(ease)} of ease, a loose fit`}.`
    : `The pattern is ${cm(fit.pattern)} round the ${fit.what}, ${cm(ease)} more than the body (${cm(fit.body)}). ${fitted ? `Under ${LIMITS.fitted_ease} cm of ease is a close fit, where 1 cm wrong shows.` : 'That is a loose fit, where 1 cm either way does not show.'}`)
    : 'The pattern has no body measurement to compare with, so it is taken as a close fit.');
  reasons.push(proven ? `The block has been through ${m.fittings} fitting${m.fittings === 1 ? '' : 's'} and nothing is open (version ${m.version}).` : m.fittings ? `The block has been fitted ${m.fittings} time${m.fittings === 1 ? '' : 's'}, and ${m.openIssues} thing${m.openIssues === 1 ? ' is' : 's are'} still open.` : 'The block has not been fitted on the body yet.');
  reasons.push(given.replaceable ? `${cloth} can be bought again, so a wrong cut costs cloth and time, not the garment.` : `${cloth} cannot be replaced, so a wrong cut in it cannot be made good.`);
  reasons.push(!known ? `The cloth on hand is not given (layout tab), so whether a second cut fits is not known.` : need == null ? 'A piece is wider than the cloth, so it cannot be laid out as it is (layout tab).'
    : `On hand: ${metres(have)} at ${Number(stock.width_cm)} cm wide. The garment takes ${metres(need)}${needW != null ? `, a wearable toile ${metres(needW)}` : ''}. ${two ? `Both fit (${metres(need + needW)}), so if the wearable toile fails the garment can still be cut.` : fitsW ? `One cut fits; a second does not (${metres(need + (needW || need))} against ${metres(have)}).` : 'Not even one cut with the wider allowances fits.'}`);
  if (B) reasons.push(canSub ? `${B.name} is on the project as the toile cloth and is close enough to ${cloth} to stand in.` : `${B.name} is on the project as the toile cloth and cannot stand in. ${sub.reasons.join(' ')}`);
  else if (pick === 'substitute') reasons.push(`There is no toile cloth on the project. ${A ? compatible(A, A).want : 'Add the real cloth\'s card first.'} Add its card with the role "toile".`);
  if (!paper) reasons.push('A paper fit is no use here: paper does not stretch, and this pattern is smaller than the body.');
  const says = { straight: 'Cut straight in the real cloth: nothing so far says a fitting is needed first.', wearable: `A wearable toile: the real pattern in ${cloth} with ${LIMITS.wearable_sa} cm on the fitting seams. If it fits, it is the garment.`, substitute: canSub ? `A substitute toile in ${B.name} first, then the real cloth.` : 'A substitute toile in another cloth first, then the real cloth. The stand-in has still to be found.', tissue: 'A paper fit: pin the pattern\'s tissue on the body for lengths and placement, then cut.' };
  const room = wear ? Math.max(...Object.values(wear.room)) : 0;
  const options = [
    { id: 'straight', label: METHODS.straight, can: need == null || need <= have + 1e-6 || !known, cost: `${need != null ? metres(need) : 'The garment\'s length'} of ${cloth}, sewn once. If the fit is wrong${given.replaceable ? ', that cloth is lost and more has to be bought' : ', the cloth is lost'}; a seam drafted at 1.5 cm lets out about 1 cm.`, shows: 'Everything, in the garment itself, when it is too late to cut again.' },
    { id: 'wearable', label: METHODS.wearable, can: !!wear && (!known || fitsW), cost: wear ? `${needW != null ? metres(needW) : 'A little more than the garment'} of ${cloth}${need != null && needW != null ? ` (${cm(needW - need)} more than a straight cut)` : ''}, sewn once, basted first. Each fitting seam lets out up to ${cm(room)}. A change past that, or at the neck or armhole, loses the cloth${two ? '; there is enough left to cut again' : ''}.` : 'This pattern has no seam called side, shoulder, centre back or underarm to widen.', shows: 'Everything, in the real cloth.' },
    { id: 'substitute', label: METHODS.substitute, can: canSub, cost: canSub ? `The same layout in ${B.name}${need != null ? `, about ${metres(need)}` : ''}, and the garment sewn twice. None of ${cloth} is cut until the toile fits.` : B ? `${B.name} is too far from ${cloth}. ${sub.want}` : `A stand-in cloth and its card. ${A ? compatible(A, A).want : ''}`, shows: canSub ? `Lengths, balance, neckline and dart placement. Not: ${transfers(A, B).no.map((n) => n.what.split(':')[0].toLowerCase().replace(/\.$/, '')).join('; ')}.` : 'Lengths, balance, neckline and dart placement; not drape or seam behaviour.' },
    { id: 'tissue', label: METHODS.tissue, can: paper, cost: paper ? 'No cloth. Half an hour with the printed pattern pinned at the shoulder and side.' : 'Not possible: paper does not stretch, and this pattern is smaller than the body.', shows: 'Lengths, the neckline, where a dart points. Not ease, not how anything hangs.' },
  ];
  return { recommend: pick, text: says[pick], reasons, options, facts: { role, knit, fitted, ease, proven, fittings: m.fittings, replaceable: given.replaceable, have, need, needW, two, fitsW, canSub, standIn: B ? B.name : null, cloth } };
}
/* The method chosen, kept in the project's choices (draper/rules.js keeps its answers there too): { id: 'fitting-method', question,
   choice, options, at, recommended, replaceable }. Returns the new list; choosing again replaces the earlier choice. */
export const QUESTION = 'How is this design fitted before the real cloth is cut?';
export function choose(project, decision, id, at = new Date().toISOString()) {
  if (!Object.hasOwn(METHODS, id)) fail(`"${id}" is not a way to fit. There are: ${Object.keys(METHODS).join(', ')}.`);
  const list = answer(project, { code: 'fitting-method', question: QUESTION, options: Object.entries(METHODS).map(([k, label]) => ({ id: k, label })) }, id, at), mine = list[list.length - 1];
  if (decision && decision.recommend) { mine.recommended = decision.recommend; mine.replaceable = decision.facts.replaceable; }
  return list;
}
export const chosen = (project) => (project && Array.isArray(project.choices) ? project.choices.find((c) => c.id === 'fitting-method') : null) || null;
/* The fitting method and the fittings, as lines: the choice first, then draper/fit.js's own history of the block. */
export function history(project) {
  const c = chosen(project), out = [];
  if (c) out.push(`${String(c.at).slice(0, 10)}: fitting method chosen: ${METHODS[c.choice].toLowerCase()}${c.recommended ? (c.recommended === c.choice ? ', as recommended' : `; recommended was ${METHODS[c.recommended].toLowerCase()}`) : ''}${c.replaceable === false ? '. The cloth cannot be replaced' : c.replaceable === true ? '. The cloth can be replaced' : ''}.`);
  return [...out, ...F.history(project)];
}
/* The cards a toile is about: { real, standIn } (whole cards, or null). */
export function cardsOf(project, role = 'main') { const a = cardFor(project, { fabric: role }), b = (project.cards || []).find((c) => c.role === 'toile'); return { real: a, standIn: b ? b.card : null }; }
