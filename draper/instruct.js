/* draper/instruct.js — sewing instructions worked out from the pattern and its project. Pure.

     instructions(pattern, project) -> { name, cut, prepare, steps, notes }
     instructionsText(pattern, project) -> the same as plain text, for reading, copying and printing
     validOrder(pattern, steps) -> { ok, problems }

   Every length in a step comes from the pattern: seam lengths from the walk, gathers and ease from the seam, hem depths from the
   allowance, hardware from seam.hardware (draper/derive.js). The numbers that are NOT the pattern's are settings of ordinary
   practice (stitch length, how far a gathering row sits from the edge); each is a named constant below, and none was measured.

   EQUIPMENT: a regular sewing machine, and nothing else. Every stitch named here is a straight stitch, a zigzag, the machine's
   stretch stitch or a twin needle.

   THE ORDER starts from the seam graph (draper/order.js, buildGraph): darts before the lines over their mouths, a seam before
   the seam that crosses its end, a seam before the finish it ends on, and whatever the pattern says. On top of that:
     1  interfacing goes on first, while every piece is flat
     2  an overlay (a piece in the fabric "overlay" copied from another) is basted to its base before anything else is sewn;
        from then on the two are one layer, and a dart they share is sewn once through both
     3  curved necklines of unstable cloth (lace, sheer or under 100 g/m², or under such an overlay) are stay-stitched next. Knits are not.
     4  darts
     5  seams, in the pattern's own order, except:
          a facing goes on as soon as the seam between its ends (the shoulder) is sewn; facings that meet there are joined
            to each other first and go on as one
          a sleeve with 2 cm of cap ease or more, in a woven, is set in the ROUND: side seam and underarm seam first, and it is
            the last seam. A knit sleeve, or one with less ease, is set in FLAT: cap first, then side and underarm in one pass
          a cuff or band goes on after the underarm seam; a cuff with a lap opens at that seam, which stops short of the wrist
          a gathered edge is gathered in the same step, before it is joined
     6  linings are made up as the shell was, then joined
     7  hems and other edge finishes
     8  closures last: hooks, snaps and loops are sewn through finished edges
   Between steps that do not depend on each other the earlier group wins, then the pattern's order. */
import * as M from './model.js';
import { walkSide, walkSeam } from './walk.js';
import { buildGraph } from './order.js';
import { cardFor } from './project.js';
import { HARDWARE } from './derive.js';

export const SET = {
  straight: 2.5,        // mm, stitch length of a seam
  baste: 4,             // mm, the longest stitch: basting and gathering
  zigzag: [1, 2.5],     // mm wide, mm long: the narrow zigzag of a knit seam
  gatherRows: [0.4, 0.8], // cm from the cut edge, the two gathering rows
  bastIn: 0.5,          // cm from the cut edge, where an overlay is basted on
  stayIn: 0.2,          // cm inside the allowance from the stitching line, a stay-stitch
  frenchFirst: 0.6,     // cm from the cut edge, the first pass of a French seam
  frenchTrim: 0.3,      // cm, what is left of that pass after trimming
  trim: 0.6,            // cm, an enclosed allowance after trimming
  hemFirst: 0.5,        // cm, the first turn of a double-turned hem
  capRound: 2,          // cm of cap ease from which a woven sleeve is set in the round
  slit: 7,              // cm of the underarm seam left open above a cuff that laps
  light: 100,           // g/m²: under this a woven is unstable at a curved edge
  sheer: 80,            // g/m²: at or under this a woven gets French seams and narrow hems
  heavy: 250,           // g/m²: from this an unlined woven's seams are bound
};
const cm = (x) => `${x.toFixed(1)} cm`, key = (piece, point) => `${piece}\u0000${point}`;
const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const doubled = (pc) => pc && (pc.mirror || M.foldEdges(pc).length > 0 || (pc.cut || 1) > 1);
const sides = (s) => (s.b === 'mirror' ? [s.a] : [s.a, s.b]);
const piecesOf = (x) => [...new Set((x.runs ? [x.runs] : sides(x)).flat().map((r) => r.piece))];
const saOf = (pat, runs) => [...new Set(runs.flatMap((r) => r.edges.map((e) => M.allowanceOf(pat.pieces[r.piece], M.edgeOf(pat.pieces[r.piece], e)))))];

/* ------------------------------------------------------------ the cloth
   What a piece is cut from, read off its fabric card: { name, type: knit | sheer | lace | woven | heavy, raw, assumed }.
   knit: the card says so. lace: the card says so. sheer: a woven whose note says sheer, or at most 80 g/m². heavy: 250 g/m² up.
   raw: the note says it does not run or fray. With no card the cloth is taken for a woven that frays, and `assumed` says so. */
export function clothOf(project, piece) {
  const role = piece.fabric || 'main', cards = (project && project.cards) || [], own = cards.find((c) => c.role === role), card = own ? own.card : project ? cardFor(project, piece) : null;
  if (!card) return { name: `${role} fabric`, type: 'woven', raw: false, assumed: `No fabric card for the ${role} cloth: it is taken for a woven that frays.` };
  const note = card.note || '', kind = String(card.kind || '').toLowerCase(), w = card.weight_gsm;
  const type = /knit|jersey/.test(kind) ? 'knit' : /lace/.test(kind) ? 'lace' : /sheer/i.test(note) || w <= SET.sheer ? 'sheer' : w >= SET.heavy ? 'heavy' : 'woven';
  return { name: card.name, type, weight: w, raw: /(does|do) not (run|fray)|may stay raw/i.test(note), note, assumed: own ? null : `No fabric card for the ${role} cloth: it is taken to be like ${card.name}.` };
}
const unstable = (c) => c.type === 'lace' || c.type === 'sheer' || (c.type === 'woven' && c.weight < SET.light);

/* ------------------------------------------------------------ the plan: every step, and what each waits for */
function plan(pat, project) {
  const g = buildGraph(pat), items = new Map(), alias = new Map(), notes = [], P = pat.pieces, cloth = (id) => clothOf(project, P[id]);
  const item = (o) => { const it = { needs: new Map(), ids: [], sub: 0, idx: items.size, ...o }; items.set(it.id, it); for (const k of it.ids) alias.set(k, it.id); return it; };
  const overlays = Object.entries(P).filter(([, pc]) => pc.fabric === 'overlay' && pc.from && P[pc.from]).map(([id, pc]) => ({ id, base: pc.from }));
  const overOf = (id) => overlays.filter((o) => o.base === id).map((o) => o.id);
  const linings = Object.entries(P).filter(([, pc]) => pc.fabric === 'lining' && pc.from && P[pc.from]).map(([id, pc]) => ({ id, base: pc.from }));
  const inter = Object.entries(P).filter(([, pc]) => pc.fabric === 'interfacing').map(([id, pc]) => ({ id, base: pc.from }));
  const ends = (runs) => { const w = walkSide(pat, runs).steps, a = w[0], b = w[w.length - 1]; return [key(a.piece, a.fwd ? a.edge.from : a.edge.to), key(b.piece, b.fwd ? b.edge.to : b.edge.from)]; };

  /* 1 to 3: before any seam */
  if (inter.length) item({ id: 'prep:interfacing', kind: 'interfacing', rank: 0, inter });
  if (overlays.length) item({ id: 'prep:overlay', kind: 'overlay', rank: 1, overlays });
  const stay = Object.entries(P).filter(([id, pc]) => !['overlay', 'lining', 'interfacing'].includes(pc.fabric) && !/facing/.test(id) && !(pc.from && P[pc.from]) && cloth(id).type !== 'knit' && (unstable(cloth(id)) || overOf(id).some((o) => unstable(cloth(o)))))
    .flatMap(([id, pc]) => pc.edges.filter((e) => /neck/.test(e.id) && e.curve).map((e) => ({ piece: id, edge: e.id, length: M.edgeLength(pc, e) })));
  if (stay.length) { const it = item({ id: 'prep:stay', kind: 'stay', rank: 2, stay }); if (overlays.length) it.needs.set('prep:overlay', 'the lace is on, so the stay-stitch holds both layers'); }

  /* 4: darts. An overlay's dart goes with its base's. */
  for (const st of g.values()) if (st.kind === 'dart') {
    const base = P[st.piece].fabric === 'overlay' && P[st.piece].from, with_ = base && items.get(`dart:${base}:${st.dart.id}`);
    if (with_) { with_.ids.push(st.id); with_.also = st.piece; alias.set(st.id, with_.id); continue; }
    const late = base && [...g.keys()].indexOf(`dart:${base}:${st.dart.id}`) >= 0;   // its base's dart comes later in the list: wait for it
    if (late) continue;
    item({ id: st.id, kind: 'dart', rank: P[st.piece].fabric === 'lining' ? 5 : 3, piece: st.piece, dart: st.dart, ids: [st.id] });
  }
  for (const st of g.values()) if (st.kind === 'dart' && !alias.has(st.id)) { const base = P[st.piece].from, with_ = items.get(`dart:${base}:${st.dart.id}`); with_.ids.push(st.id); with_.also = st.piece; alias.set(st.id, with_.id); }

  /* 5: seams. Facings that meet at a seam's end go on together. */
  const facingOf = (s) => { if (s.b === 'mirror' || s.a.length !== 1 || s.b.length !== 1) return null; const x = s.a[0].piece, y = s.b[0].piece, f = (u, v, side) => (P[v].from === u && M.edgeIndex(P[v], 'inner') >= 0 && P[v].fabric !== 'lining' ? { garment: u, facing: v, run: side === 'a' ? s.a : s.b } : null); return f(x, y, 'a') || f(y, x, 'b'); };
  const fseams = (pat.seams || []).map((s) => ({ s, f: facingOf(s) })).filter((x) => x.f), grouped = new Map();
  for (const x of fseams) {
    const mine = ends(x.f.run); let home = null;
    for (const t of pat.seams || []) { if (facingOf(t) || t.b === 'mirror') continue; const te = sides(t).flatMap(ends); if (!mine.some((q) => te.includes(q))) continue; const other = fseams.find((y) => y !== x && grouped.has(y.s.id) && ends(y.f.run).some((q) => te.includes(q))); if (other) { home = grouped.get(other.s.id); home.joins.add(t.id); } else if (!home) x.at = t.id; }
    if (!home) { home = item({ id: `facing:${x.s.id}`, kind: 'facing', rank: 4, sub: -1, idx: 1000 + pat.seams.indexOf(x.s), seams: [], joins: new Set(), ids: [] }); if (x.at) home.maybe = x.at; }
    home.seams.push(x); home.ids.push(x.s.id); alias.set(x.s.id, home.id); grouped.set(x.s.id, home);
  }
  for (const s of pat.seams || []) {
    if (alias.has(s.id)) continue;
    const ps = piecesOf(s), lin = ps.some((p) => P[p].fabric === 'lining');
    item({ id: s.id, kind: s.closure ? 'closure' : 'seam', rank: s.closure ? 8 : lin ? 6 : 4, idx: 1000 + pat.seams.indexOf(s), seam: s, ids: [s.id] });
  }
  /* 6: linings */
  if (linings.length) { const it = item({ id: 'prep:lining', kind: 'lining', rank: 5, sub: 1, linings }); for (const x of items.values()) if (x.kind === 'seam' && piecesOf(x.seam).some((p) => P[p].fabric === 'lining')) x.needs.set(it.id, 'the lining is made up first'); }
  /* 7: finishes. One whose every edge is inside a seam has nothing left to do: it is told with that seam. */
  const inSeam = new Map(); for (const s of pat.seams || []) for (const r of sides(s).flat()) for (const e of r.edges) inSeam.set(key(r.piece, e), s.id);
  const covered = [];
  for (const f of pat.finishes || []) {
    const by = f.runs.flatMap((r) => r.edges.map((e) => inSeam.get(key(r.piece, e))));
    if (by.every(Boolean)) { covered.push({ f, by: [...new Set(by)] }); continue; }
    const blank = f.runs.every((r) => P[r.piece].blank);
    item({ id: f.id, kind: 'finish', rank: blank ? 4 : 7, idx: blank ? 1500 + pat.finishes.indexOf(f) : 2000 + pat.finishes.indexOf(f), finish: f, ids: [f.id] });
  }

  /* what waits for what: the graph's rules, on the steps as they are grouped here */
  for (const st of g.values()) { const me = items.get(alias.get(st.id)); if (!me) continue; for (const [n, why] of st.needs) { const it = alias.get(n); if (it && it !== me.id && !me.needs.has(it)) me.needs.set(it, why); } }
  for (const f of items.values()) if (f.kind === 'facing') { for (const j of f.joins) f.needs.set(alias.get(j), 'the facings are joined where this seam is, and lie over it'); if (!f.joins.size && f.maybe && alias.get(f.maybe) !== f.id) f.needs.set(alias.get(f.maybe), 'the facing lies over the end of this seam'); if (items.has('prep:stay')) f.needs.set('prep:stay', 'the neck is stay-stitched before it is handled'); }
  for (const f of items.values()) if (f.kind === 'finish' && f.rank === 4) f.idx = Math.max(f.idx - 1500, ...[...f.needs.keys()].map((n) => items.get(n).idx)) + 0.5;   // a cuff's ends: straight after its seam
  /* a set-in sleeve: in the round, or flat */
  for (const it of [...items.values()]) {
    if (it.kind !== 'seam' || it.seam.b === 'mirror') continue; const s = it.seam, bp = [...new Set(s.b.map((r) => r.piece))];
    const ring = [...it.needs].filter(([, why]) => /ring/.test(why)).map(([n]) => n), self = ring.find((n) => items.get(n).kind === 'seam' && piecesOf(items.get(n).seam).join() === bp.join());
    if (bp.length !== 1 || !self || s.a.length < 2) continue;                    // side b is one piece whose own two edges are joined: a sleeve
    const c = cloth(bp[0]), ease = s.ease || 0, flat = c.type === 'knit' || ease < SET.capRound;
    it.sleeve = { piece: bp[0], ease, flat, why: flat ? (c.type === 'knit' ? `${c.name} is a knit, which takes a sleeve flat` : `the cap has ${cm(ease)} of ease, under ${SET.capRound} cm, which goes in flat`) : `the cap has ${cm(ease)} of ease, ${SET.capRound} cm or more, which needs the armhole closed to shape it` };
    if (flat) for (const n of ring) { it.needs.delete(n); const o = items.get(n); o.needs.set(it.id, 'the sleeve is set in flat first'); o.flatAfter = it.id; } else it.sub = 1;
  }
  /* a cuff with a lap opens at the seam its ends meet */
  for (const it of items.values()) {
    if (it.kind !== 'seam' || it.seam.b === 'mirror') continue; const ps = piecesOf(it.seam), cuff = ps.find((p) => P[p].blank && M.edgeIndex(P[p], 'overlap_top') >= 0); if (!cuff) continue;
    const under = [...it.needs].map(([n]) => items.get(n)).find((o) => o.kind === 'seam' && /ring/.test(it.needs.get(o.id)));
    if (under) { under.slit = { cuff, length: walkSeam(pat, under.seam).lengthA }; it.lap = true; }
  }
  /* closures wait for every facing and finish on their pieces */
  for (const it of items.values()) if (it.kind === 'closure') { const ps = piecesOf(it.seam); for (const o of items.values()) if (o !== it && (o.kind === 'facing' ? o.seams.some((x) => ps.includes(x.f.garment)) : o.kind === 'finish' && piecesOf(o.finish).some((p) => ps.includes(p))) && !o.needs.has(it.id)) it.needs.set(o.id, 'the fastenings are sewn through the finished edge'); }

  /* the order */
  const left = new Map(items), order = [];
  while (left.size) {
    let ready = [...left.values()].filter((s) => [...s.needs.keys()].every((n) => !left.has(n)));
    if (!ready.length) { const s = [...left.values()][0], n = [...s.needs.keys()].find((k) => left.has(k)); notes.push(`! "${M.label(s.id)}" and "${M.label(n)}" each wait for the other. The order between them is a guess.`); s.needs.delete(n); continue; }
    ready.sort((x, y) => x.rank - y.rank || x.sub - y.sub || x.idx - y.idx); order.push(ready[0]); left.delete(ready[0].id);
  }
  for (const c of covered) { const at = Math.max(...c.by.map((id) => order.findIndex((o) => o.id === alias.get(id)))), it = order[at]; it.ids.push(c.f.id); (it.covers ||= []).push(c.f); }
  return { order, items, notes, cloth, overOf, linings, inter };
}

/* ------------------------------------------------------------ stitches and finishes
   What a seam is sewn with and how its allowances are finished, from the cloth on both sides.
     enclosed (a facing, a cuff, a lining)      straight stitch; trimmed and clipped, nothing more
     knit                                       stretch stitch or narrow zigzag; allowances left as cut if the card says the knit
                                                does not run, else zigzagged together
     sheer or light woven, both sides           French seam
     heavy woven, unlined                       straight stitch; each allowance bound
     any piece lined                            straight stitch; pressed open, left as cut: the lining covers it
     woven, plain seam                          straight stitch; pressed open, each allowance zigzagged
     woven, gathered, eased or sheer to opaque  straight stitch; both allowances trimmed and zigzagged together */
function seamCloth(pl, pat, s) {
  const ps = piecesOf(s), cs = ps.map((p) => pl.cloth(p)), types = [...new Set(cs.map((c) => c.type))], names = [...new Set(cs.map((c) => c.name))];
  const P = pat.pieces, enclosed = ps.some((p) => P[p].blank || P[p].fabric === 'lining' || (P[p].from && M.edgeIndex(P[p], 'inner') >= 0)), lined = ps.some((p) => pl.linings.some((l) => l.base === p));
  const w = walkSeam(pat, s), shaped = w.gather !== 1 || Math.abs(w.ease) >= 1;
  const straight = `straight stitch, ${SET.straight} mm`;
  if (types.every((t) => t === 'knit')) { const raw = cs.every((c) => c.raw); return { cs, kind: 'knit', stitch: `stretch stitch, or a zigzag ${SET.zigzag[0]} mm wide and ${SET.zigzag[1]} mm long`, finish: raw ? 'none: leave the allowances as cut' : 'zigzag the two allowances together', why: `${list(names)} is a knit: a straight stitch would break when the seam stretches.${raw ? ' Its card says it does not run, so the allowances need no finish.' : ''}` }; }
  if (enclosed) return { cs, kind: 'enclosed', stitch: straight, finish: `none: trim the allowances to ${SET.trim} cm and clip the curves; the seam ends up inside`, why: 'The allowances are closed in between two layers, so they cannot fray out and need only to lie flat.' };
  if (types.every((t) => t === 'sheer') && !shaped) return { cs, kind: 'french', stitch: straight, finish: 'French seam: the allowances are closed inside the seam', why: `${list(names)} is sheer and frays: a French seam hides the allowance, which would show through any other finish.` };
  if (lined) return { cs, kind: 'open', stitch: straight, finish: 'press open and leave the allowances as cut', why: 'The lining covers the inside, so the allowances are not finished.' };
  if (types.includes('heavy') && !shaped) return { cs, kind: 'bound', stitch: straight, finish: 'press open and bind each allowance with a bias strip', why: `${list(names)} is heavy and unlined: a bound allowance lies flat and does not fray.` };
  if (shaped || types.includes('sheer')) return { cs, kind: 'together', stitch: straight, finish: `trim both allowances to ${SET.trim} cm and zigzag them together`, why: `${shaped ? 'A gathered or eased seam cannot be pressed open' : 'One side is sheer, so a wide allowance would show'}; the woven cloth frays, so the edges are zigzagged.` };
  return { cs, kind: 'zigzag', stitch: straight, finish: 'press open and zigzag each allowance', why: `${list(names)} is a woven that frays: a straight seam, with each cut edge zigzagged.` };
}

/* ------------------------------------------------------------ the words of each step */
const AFTER = [[/mouth/, (x) => `the dart on this line (${x}) is closed first`], [/part-way/, (x) => `${x} ends on this line and has to be sewn before the line crosses it`], [/ends on this edge/, (x) => `${x} ends on this edge`], [/ring/, (x) => `${x} closes this edge into a ring, so it is sewn in the round`], [/pattern says/, (x) => `the pattern puts it after ${x}`]];
function words(pat, pl, it, title) {
  const P = pat.pieces, name = (id) => M.pieceName(pat, id), o = { title: '', what: [], why: [], lengths: {}, pieces: [], stitch: '', finish: '' };
  const both = (ids) => (ids.every((p) => doubled(P[p])) ? ' Repeat on the other side.' : '');
  const lace = (ids) => { const l = ids.filter((p) => pl.overOf(p).length); return l.length ? ` ${list(l.map(name))} ${l.length > 1 ? 'each carry' : 'carries'} the overlay basted on: handle the two layers as one.` : ''; };
  const after = () => { const said = new Set(); for (const [n, why] of it.needs) { const t = title(n), m = AFTER.find(([re]) => re.test(why)), line = m ? m[1](t) : `after ${t}: ${why}`; if (!said.has(line)) { said.add(line); o.why.push(`${cap(line)}.`); } } };
  if (it.kind === 'interfacing') {
    o.title = 'Interfacing'; o.pieces = it.inter.map((x) => x.id);
    for (const x of it.inter) { const pc = P[x.id]; o.what.push(`${name(x.id)}: fuse or baste it to the wrong side of ${x.base && P[x.base] ? name(x.base) : 'its piece'}${Array.isArray(pc.interfaces) ? `, along ${M.label(pc.interfaces.join(' + '))}` : ''}, edges level with the stitching line.`); }
    o.stitch = `none if it is fusible; else baste by machine, ${SET.baste} mm, inside the allowance`; o.why.push('Interfacing goes on while each piece is flat and before any seam catches its edge.');
  } else if (it.kind === 'overlay') {
    o.title = 'Baste the overlay to the base'; o.pieces = it.overlays.flatMap((x) => [x.base, x.id]);
    for (const x of it.overlays) { const pc = P[x.id], L = pc.edges.filter((e) => !M.isMouth(pc, e.id) && !M.foldEdges(pc).includes(e.id)).reduce((a, e) => a + M.edgeLength(pc, e), 0); o.lengths[x.id] = L; o.what.push(`Lay ${name(x.id)} right side up on the right side of ${name(x.base)}, edges and match points level. Baste all round, ${SET.bastIn} cm from the cut edge: ${cm(L)}${doubled(pc) && !M.foldEdges(pc).length ? ' on each' : ''}.`); }
    o.stitch = `straight stitch, ${SET.baste} mm (basting)`; o.finish = 'none: the basting stays inside the allowances';
    o.why.push(`${list([...new Set(it.overlays.map((x) => pl.cloth(x.id).name))])} is sewn as one with the base, so it is fixed to it before any dart or seam; basting inside the allowance never shows.`);
  } else if (it.kind === 'stay') {
    o.title = 'Stay-stitch the necklines'; o.pieces = [...new Set(it.stay.map((x) => x.piece))];
    for (const x of it.stay) { o.lengths[`${x.piece}/${x.edge}`] = x.length; o.what.push(`${name(x.piece)}, ${M.label(x.edge)}: ${cm(x.length)}, ${SET.stayIn} cm inside the allowance from the stitching line, from the shoulder to the centre.${both([x.piece])}`); }
    o.stitch = `straight stitch, ${SET.straight} mm, through one piece`; o.finish = 'none';
    o.why.push('A curved neck edge in lace or light cloth stretches as soon as it is handled; a row of stitching beside the line holds its length until the facing is on.'); after();
  } else if (it.kind === 'dart') {
    const pc = P[it.piece], f = M.dartInfo(pc, it.dart), leg = (f.legFrom + f.legTo) / 2; o.pieces = [it.piece, ...(it.also ? [it.also] : [])]; o.lengths = { width: f.width, length: leg };
    o.title = `${name(it.piece)}: ${M.label(it.dart.id)}`;
    o.what.push(`Fold the dart right sides together so its two legs meet, ${cm(f.width)} apart at the edge. Stitch from the edge to the point, ${cm(leg)}, running off the fold at the point; tie the threads. Press it towards the centre.${it.also ? ` ${name(it.also)} is basted on: the dart is sewn once, through both layers.` : ''}${both([it.piece])}`);
    o.stitch = `straight stitch, ${SET.straight} mm`; o.finish = 'none: a dart is a fold'; o.why.push(P[it.piece].fabric === 'lining' ? 'The lining\'s darts are sewn before its seams, as the outer layer\'s were.' : 'Darts are sewn while the piece is flat, and before any seam that crosses their mouths.');
  } else if (it.kind === 'facing') {
    const xs = it.seams, joins = [...it.joins].map(title); o.pieces = xs.flatMap((x) => [x.f.garment, x.f.facing]); o.title = cap(M.seamName(xs[0].s));
    let total = 0; const fin = [];
    if (it.joins.size && xs.length > 1) { const endsL = xs.map((x) => { const fp = P[x.f.facing], e = M.foldEdges(fp).includes('end_a') ? 'end_b' : M.foldEdges(fp).includes('end_b') ? 'end_a' : null, pick = e || (xs.indexOf(x) === 0 ? 'end_b' : 'end_b'); return M.edgeLength(fp, M.edgeOf(fp, pick)); }); o.lengths.ends = Math.max(...endsL); o.what.push(`Join ${list(xs.map((x) => name(x.f.facing)))} at their ends, where ${list(joins)} is: ${[...new Set(endsL.map(cm))].join(' and ')}. Press open.`); }
    for (const x of xs) { const w = walkSeam(pat, x.s), fp = P[x.f.facing], inner = M.edgeLength(fp, M.edgeOf(fp, 'inner')), isa = M.allowanceOf(fp, M.edgeOf(fp, 'inner')); total += w.lengthA; o.lengths[x.s.id] = w.lengthA; fin.push(isa > 0 ? `${name(x.f.facing)}: its inner edge, ${cm(inner)}, is sewn to the lining.` : `${name(x.f.facing)}: zigzag its inner edge, ${cm(inner)}.`); }
    const sa = saOf(pat, xs.flatMap((x) => sides(x.s).flat()));
    o.what.push(`Pin the facing to ${list([...new Set(xs.map((x) => name(x.f.garment)))])}, right sides together, seams matched, and sew ${xs.map((x) => cm(o.lengths[x.s.id])).join(' + ')}${sa.length === 1 ? ` with a ${cm(sa[0])} allowance` : ''}.${lace(xs.map((x) => x.f.garment))} Trim the allowance to ${SET.trim} cm and clip into the curve. Press the allowance towards the facing and stitch it to the facing, close to the seam (understitch). Turn the facing in and press.${both(xs.map((x) => x.f.garment))}`, ...fin);
    o.lengths.total = total; o.stitch = `straight stitch, ${SET.straight} mm`; o.finish = `none on the seam: trimmed to ${SET.trim} cm, clipped and understitched`;
    after(); o.why.push('Understitching keeps the facing from rolling to the outside. The seam is enclosed, so its allowances are only trimmed.');
  } else if (it.kind === 'lining') {
    o.title = 'Make up the lining'; o.pieces = it.linings.map((x) => x.id); const lin = new Map(it.linings.map((x) => [x.base, x.id])), done = [];
    for (const s of pat.seams || []) { const ps = piecesOf(s); if (!ps.every((p) => lin.has(p))) continue; let L = null; try { L = walkSide(pat, s.a.map((r) => ({ ...r, piece: lin.get(r.piece) }))).length; } catch (x) { if (!(x instanceof M.DraperError)) throw x; } if (L != null) { done.push(`${M.seamName(s)}, ${cm(L)}`); o.lengths[s.id] = L; } }
    o.what.push(`The lining pieces are ${list(it.linings.map((x) => name(x.id)))}.`, done.length ? `Sew the lining's own seams as the outer layer's were sewn, right sides together: ${done.join('; ')}.${pat.seams.some((s) => s.closure) ? ' Leave the opening open in the lining too.' : ''}` : 'None of the outer layer\'s seams has a lining on both sides: each lining piece is joined at the edges to the piece it lines.');
    for (const x of it.linings) { const pc = P[x.id], hem = pc.edges.filter((e) => /^(hem|bottom)/.test(e.id)); for (const e of hem) { const sa = M.allowanceOf(pc, e); o.what.push(`${name(x.id)}: hem it on its own, turning the ${cm(sa)} allowance of ${M.label(e.id)} twice, ${cm(M.edgeLength(pc, e))}.`); } }
    o.stitch = `straight stitch, ${SET.straight} mm`; o.finish = 'press open; none: the lining\'s allowances face the outer layer\'s'; o.why.push('The lining is a second garment inside the first: it is made up whole, then joined at the facing or the edges, so no allowance shows.');
  } else if (it.kind === 'finish') {
    const f = it.finish, ps = piecesOf(f), L = walkSide(pat, f.runs).length, sa = saOf(pat, f.runs), c = ps.map((p) => pl.cloth(p)), half = f.runs.some((r) => doubled(P[r.piece])) ? ' on each half' : '';
    o.title = cap(M.seamName(f)); o.pieces = ps; o.lengths = { edge: L }; const A = sa.length === 1 ? sa[0] : Math.max(...sa), hem = /hem/i.test(`${f.id} ${f.method || ''}`), blank = ps.every((p) => P[p].blank);
    if (blank) {
      const pc = P[ps[0]], folded = pc.blank === 'folded', free = M.edgeIndex(pc, 'bottom') >= 0 ? M.edgeLength(pc, M.edgeOf(pc, 'bottom')) : null;
      o.what.push(folded ? `Fold ${name(ps[0])} along its fold line, right sides together, and stitch across each end with a ${cm(A)} allowance. Trim, turn right side out and press.${free != null ? ` Turn under the ${cm(A)} allowance of the free long edge, ${cm(free)}, and stitch it down over the seam from the right side, so the seam's allowance is closed in.` : ''}` : `Sew the face to its inside round the ends, right sides together, with a ${cm(A)} allowance; trim, turn and press.`);
      if (f.method) o.what.push(`The pattern says: ${f.method}.`); if (doubled(pc)) o.what.push('Repeat on the other one.');
      o.stitch = `straight stitch, ${SET.straight} mm`; o.finish = 'none: every edge is closed inside'; after(); o.why.push('The ends are closed after the long seam, so that seam\'s allowance can be pressed inside before the piece is shut.');
    } else if (c.every((x) => x.type === 'knit')) {
      const raw = c.every((x) => x.raw);
      o.what.push(A > 0 ? `Turn the ${cm(A)} allowance to the wrong side once, ${cm(L)}${half}, and stitch it from the right side.` : `The edge has no allowance: leave it as cut, ${cm(L)}${half}.`);
      if (raw && A > 0) o.what.push(`${c[0].name} does not run, so this edge may also stay raw: then cut the ${cm(A)} allowance off.`); if (f.method) o.what.push(`The pattern says: ${f.method}.`);
      o.stitch = 'twin needle, or a zigzag'; o.finish = raw ? 'none: the cut edge of the turned allowance stays raw' : 'zigzag the cut edge first'; after(); o.why.push('A knit edge has to stretch: a twin needle or a zigzag stretches with it, and one turn keeps the edge thin.');
    } else if (hem || A >= 2) {
      const narrow = c.some((x) => x.type === 'sheer') || A <= 1, t1 = narrow ? A / 2 : SET.hemFirst, t2 = A - t1;
      o.what.push(`Press ${cm(t1)} to the wrong side, then ${cm(t2)} more, so the cut edge is inside: ${cm(L)}${half}. Stitch close to the inner fold.${lace(ps)}`); if (f.method) o.what.push(`The pattern says: ${f.method}.`);
      o.lengths.allowance = A; o.stitch = `straight stitch, ${SET.straight} mm`; o.finish = 'none: the cut edge is inside the double turn'; after(); o.why.push(`The hem is done after every seam that ends on it. ${narrow ? 'A narrow double turn, because a deep hem shows through sheer cloth' : 'A double turn closes the cut edge in, because the cloth frays'}.`);
    } else {
      o.what.push(`${f.method ? `${cap(f.method)}` : 'Finish the edge'}: ${cm(L)}${half}${A > 0 ? `, with its ${cm(A)} allowance` : ''}.${lace(ps)}`);
      o.stitch = `straight stitch, ${SET.straight} mm, and zigzag for a cut edge`; o.finish = c.every((x) => x.raw) ? 'none' : 'zigzag any cut edge that stays in sight'; after(); o.why.push('Edges are finished after the seams that end on them.');
    }
  } else if (it.kind === 'closure') {
    const s = it.seam, w = walkSeam(pat, s), H = HARDWARE[s.closure], op = s.opening || { from: 0, to: w.lengthA }, len = op.to - op.from, ps = piecesOf(s), sa = saOf(pat, sides(s).flat()), below = w.lengthA - op.to;
    o.title = `${cap(M.seamName(s))}: the opening`; o.pieces = ps; o.lengths = { seam: w.lengthA, opening: len, ...(below > 0.05 ? { sewn: below } : {}), ...(op.from > 0.05 ? { above: op.from } : {}) };
    if (op.from > 0.05) o.what.push(`Sew the seam above the opening, ${cm(op.from)} from the top, right sides together.`);
    if (below > 0.05) o.what.push(`Sew the seam below the opening, ${cm(below)}, right sides together, and backstitch at its top.`);
    o.what.push(`The opening is ${cm(len)}${below > 0.05 || op.from > 0.05 ? `, from ${cm(op.from)} to ${cm(op.to)} below the top` : ', the whole seam'}.${lace(ps)}`);
    if (s.closure === 'zipper') { o.what.push(`Set a zipper ${cm(len)} long into the opening: baste the opening shut, press open, lay the zipper face down on the allowances and stitch down each side with a zipper foot. A zipper is used here because: ${s.why}`); o.stitch = `straight stitch, ${SET.straight} mm, zipper foot`; }
    else {
      const at = (s.hardware || []).map((h) => h.at), mirror = s.b === 'mirror';
      o.what.push(`On each edge turn the ${sa.length === 1 ? cm(sa[0]) : ''} allowance to the wrong side along the stitching line, zigzag its cut edge and stitch it down${pl.inter.some((x) => ps.includes(x.base) && Array.isArray(P[x.id].interfaces)) ? '; the interfacing strip lies inside the fold' : ''}. Fold the facing's end in level with the edge and catch it by hand.`);
      o.what.push(s.closure === 'hooks' ? `Sew ${at.length} hooks to the inside of the ${mirror ? 'right-hand' : name(s.a[0].piece)} edge and ${at.length} eyes to the ${mirror ? 'left-hand' : name(s.b[0].piece)} edge, so the two edges meet. From the top of the seam they sit at ${at.map((x) => x.toFixed(1)).join(', ')} cm.` : s.closure === 'snaps' ? `Sew ${at.length} snaps, one half on each edge, the edges lapped by the allowance. From the top of the seam they sit at ${at.map((x) => x.toFixed(1)).join(', ')} cm.` : `Sew ${at.length} loops to each edge. From the top of the seam they sit at ${at.map((x) => x.toFixed(1)).join(', ')} cm. Lace from the top down.`);
      o.what.push('Each place is a marked cross on the pattern pieces.'); o.lengths.count = at.length; o.lengths.first = at[0]; o.lengths.last = at[at.length - 1]; o.stitch = `straight stitch, ${SET.straight} mm, for the edges; the fastenings by hand, with doubled thread`;
    }
    o.finish = 'zigzag the cut edge of each turned allowance'; after();
    o.why.push(`The closure is last: it is sewn through finished edges, over the facing. ${cap(H.word)} ${s.closure === 'zipper' ? 'only because nothing else would do' : `because zippers and buttonholes are avoided; one every ${M.round(at2(s), 1)} cm keeps a close edge from gaping (ordinary practice, not measured)`}.`);
  } else {
    const s = it.seam, w = walkSeam(pat, s), ps = piecesOf(s), nm = (runs) => list([...new Set(runs.map((r) => name(r.piece)))]), A = nm(s.a), sc = seamCloth(pl, pat, s), sa = saOf(pat, sides(s).flat()), SA = sa.length === 1 ? sa[0] : Math.min(...sa);
    o.title = cap(M.seamName(s)); o.pieces = ps; o.lengths = { seam: w.lengthA }; o.stitch = sc.stitch; o.finish = sc.finish;
    const french = sc.kind === 'french', how = french ? 'WRONG sides together' : 'right sides together', nums = (w.notches || []).map((n) => n.a).filter((n) => /^\d+$/.test(n));
    const B = s.b === 'mirror' ? A : nm(s.b), mp = nums.length ? ` Match point${nums.length > 1 ? 's' : ''} ${list(nums)} meet${nums.length > 1 ? '' : 's'} ${nums.length > 1 ? 'their' : 'its'} own number${nums.length > 1 ? 's' : ''}.` : '';
    if (w.gather !== 1) {
      o.lengths.gathered = w.lengthB; o.lengths.ratio = M.round(w.gather, 2); const rows = SA >= 1 ? `two rows, ${SET.gatherRows[0]} and ${SET.gatherRows[1]} cm from the cut edge` : `one row in the middle of the allowance`, knit = sc.kind === 'knit';
      o.what.push(`${B}: run ${rows}, ${SET.baste} mm straight stitch, ${nums.length > 1 ? `between match points ${nums[0]} and ${nums[nums.length - 1]}` : 'along the edge'}, leaving long threads. Pull the bobbin threads to gather ${cm(w.lengthB)} to ${cm(w.lengthA)} (${M.round(w.gather, 2)} to 1) and spread the gathers evenly.`);
      if (knit) { o.lengths.elastic = w.lengthA; o.what.push(`Cut clear elastic and mark ${cm(w.lengthA)} on it, the finished length of the seam. Sew it into the allowance with the seam, stretched to nothing more than flat, so the gathers cannot drop.${/clear elastic/i.test((pl.project && pl.project.notes) || '') ? ' The project\'s notes ask for this.' : ''}`); }
    }
    if (it.slit) { const open = Math.min(SET.slit, w.lengthA / 3), sewn = w.lengthA - open; o.lengths.sewn = sewn; o.lengths.open = open; }
    const L = it.slit ? o.lengths.sewn : w.lengthA, sat = sa.length === 1 ? ` with a ${cm(sa[0])} allowance` : sa.length ? ` with the allowance drawn on each piece (${sa.map(cm).join(' and ')})` : '';
    const pin = s.b === 'mirror' ? `Pin the two ${A} pieces, ${how}` : A === B ? `Fold ${A} ${how} and pin its two edges` : `Pin ${A} to ${B}, ${how}`;
    if (french) { const second = SA - SET.frenchFirst; o.lengths.first = SET.frenchFirst; o.lengths.second = second; o.what.push(`${pin}.${mp} Sew ${cm(L)}, ${SET.frenchFirst} cm from the cut edge. Trim to ${SET.frenchTrim} cm, press the seam to one side, fold the cloth right sides together on the seam and press. Sew again ${cm(second)} from the fold: this is the stitching line, and the first allowance is closed inside.`); }
    else o.what.push(`${pin}, and sew ${cm(L)}${sat}${w.gather !== 1 ? ', gathered side up' : ''}.${mp}`);
    if (it.slit) o.what.push(`Stop ${cm(o.lengths.open)} above the wrist and backstitch: the rest of the seam, ${cm(o.lengths.open)} of its ${cm(w.lengthA)}, is the opening of ${name(it.slit.cuff)}. Turn its two allowances under twice and stitch them.`);
    if (w.gather === 1 && Math.abs(w.ease) >= 0.05) { const long = w.ease > 0 ? B : A, short = w.ease > 0 ? A : B; o.lengths.ease = Math.abs(w.ease); o.what.push(it.sleeve ? `Ease ${cm(Math.abs(w.ease))} of cap${nums.length > 1 ? ` between match points ${nums[0]} and ${nums[nums.length - 1]}` : ''}: run one row of ${SET.baste} mm stitches in the cap's allowance there, draw it up until the cap fits the armhole without a pleat, and sew with the sleeve up.` : `${long} is ${cm(Math.abs(w.ease))} longer than ${short}: ease it in along the seam, stretching ${short} to it as you sew, with no pleat.`); }
    if (it.sleeve) o.what.push(it.sleeve.flat ? 'The sleeve goes in flat: the side seam and the underarm seam are still open.' : 'The sleeve goes in the round: turn the sleeve right side out, put it inside the armhole of the body turned wrong side out, underarm seam to side seam.');
    if (it.lap) o.what.push(`${name(ps.find((p) => P[p].blank))} is longer than the seam by its lap, which stays free past the opening.`);
    if (!w.ok) o.what.push(`! This seam does not match: ${w.problems.join(' ')}`);
    const tail = `${lace(ps)}${s.b !== 'mirror' && sides(s).flat().every((r) => doubled(P[r.piece])) ? ' Repeat on the other side.' : ''}`.trim(); if (tail) o.what.push(tail);
    if (s.note && !it.sleeve) o.what.push(`The pattern says: ${s.note}`);
    for (const f of it.covers || []) o.what.push(`The pattern lists "${M.label(f.id)}" as an edge to finish${f.method ? ` (${f.method})` : ''}. Nothing is left of it: the whole edge is inside this seam and the one before.`);
    after(); if (it.flatAfter) o.why.push('Sewn after the sleeve is in, so that side and underarm can be sewn in one pass.'); if (it.sleeve) o.why.push(`${cap(it.sleeve.why)}.`); if (!it.needs.size && !it.sleeve) o.why.push('Nothing has to be sewn before this seam; it is done now, while its pieces are easiest to reach.');
    if (it.slit) o.why.push('The cuff laps, so it needs an opening; leaving the end of this seam open gives one without cutting the sleeve.');
    if (w.gather !== 1) o.why.push('The edge is gathered before it is joined, so the fullness can be spread evenly between the match points.');
    o.why.push(sc.why);
  }
  return o;
}
const at2 = (s) => (s.hardware && s.hardware.length > 1 ? s.hardware[1].at - s.hardware[0].at : (HARDWARE[s.closure] || {}).spacing || 0);

/* ------------------------------------------------------------ the whole thing */
const GRAIN = (pc) => { if (!pc.grain) return 'no grainline drawn'; return 'grainline parallel to the selvedge'; };
export function instructions(pat, project = null) {
  const pl = plan(pat, project); pl.project = project; const P = pat.pieces, titles = new Map();
  const title = (id) => titles.get(id) || M.label(id);
  /* titles first (a step's reason names the steps it waits for), then the words */
  for (const it of pl.order) { const k = it.kind; titles.set(it.id, k === 'dart' ? `${M.pieceName(pat, it.piece)} ${M.label(it.dart.id)}` : k === 'seam' || k === 'closure' ? M.seamName(it.seam) : k === 'finish' ? M.seamName(it.finish) : k === 'facing' ? M.seamName(it.seams[0].s) : { interfacing: 'the interfacing', overlay: 'basting the overlay', stay: 'the stay-stitching', lining: 'the lining' }[k]); }
  const steps = pl.order.map((it, i) => { const w = words(pat, pl, it, title); return { n: i + 1, id: it.id, kind: it.kind, title: w.title, what: w.what.join(' '), why: w.why.join(' '), lengths: w.lengths, pieces: w.pieces, stitch: w.stitch, finish: w.finish, after: [...it.needs.keys()], ids: it.ids.slice() }; });

  /* the cutting list, by fabric */
  const roles = [...new Set(Object.values(P).map((pc) => pc.fabric || 'main'))], cut = roles.map((role) => {
    const ids = Object.keys(P).filter((id) => (P[id].fabric || 'main') === role), c = role === 'interfacing' ? { name: 'interfacing', assumed: null } : clothOf(project, P[ids[0]]);
    return { fabric: role, cloth: c.name, pieces: ids.map((id) => { const pc = P[id], fold = M.foldEdges(pc).length > 0, inter = pl.inter.filter((x) => x.base === id).map((x) => M.pieceName(pat, x.id));
      return { id, name: M.pieceName(pat, id), cut: pc.cut || 1, how: fold ? 'on the fold' : pc.mirror ? 'as a mirrored pair' : (pc.cut || 1) > 1 ? 'alike' : '', grain: GRAIN(pc), blank: pc.blank || null, interfacing: inter, from: pc.from && P[pc.from] ? pc.from : null }; }) };
  });
  const prepare = ['Equipment: a regular sewing machine with straight stitch, zigzag and, for knits, a stretch stitch or a twin needle. Nothing else is needed.', 'Print at 100 % and measure the test square before cutting.', 'Copy every match-point number, dart, drill hole and placement cross from the paper to the cloth before lifting the paper.'];
  const seen = new Set(); for (const pc of Object.values(P)) { if (pc.fabric === 'interfacing') continue; const c = clothOf(project, pc); if (seen.has(c.name)) continue; seen.add(c.name); if (c.note) prepare.push(`${c.name}: ${c.note}`); if (c.type === 'knit') prepare.push(`${c.name}: use a ballpoint or stretch needle.`); if (c.type === 'sheer') prepare.push(`${c.name}: use a fine needle (60 or 70) and cut it in one layer.`); }
  const notes = [...pl.notes]; { const said = new Set(); for (const pc of Object.values(P)) { if (pc.fabric === 'interfacing') continue; const c = clothOf(project, pc); if (c.assumed && !said.has(c.assumed)) { said.add(c.assumed); notes.push(c.assumed); } } }
  for (const s of pat.seams || []) if (!s.closure && /\b(opening|hooks|leave this seam open)\b/i.test(s.note || '')) notes.push(`! ${cap(M.seamName(s))}: the pattern's note asks for an opening, and no closure is set on it yet. Set one under sew; until then the steps treat it as a seam.`);
  if (!(pat.seams || []).some((s) => s.closure)) notes.push('No closure is set: the garment is pulled on. Check that every opening passes the widest part it goes over, by measurement.');
  const used = new Set(); for (const x of [...(pat.seams || []), ...(pat.finishes || [])]) for (const r of (x.runs ? [x.runs] : sides(x)).flat()) for (const e of r.edges) used.add(key(r.piece, e));
  const bare = Object.entries(P).filter(([, pc]) => !['overlay', 'lining', 'interfacing'].includes(pc.fabric) && !pc.blank).flatMap(([id, pc]) => pc.edges.filter((e) => !used.has(key(id, e.id)) && !M.isMouth(pc, e.id) && !M.foldEdges(pc).includes(e.id) && !(M.edgeIndex(pc, 'inner') >= 0 && /^(inner|end_[ab])$/.test(e.id))).map((e) => `${M.pieceName(pat, id)} ${M.label(e.id)}`));
  if (bare.length) notes.push(`! Edges with no seam or finish in the pattern, so no step covers them: ${bare.join(', ')}.`);
  for (const w of (pat.seams || []).map((s) => walkSeam(pat, s)).filter((x) => !x.ok)) notes.push(`! ${cap(M.label(w.id))} does not match: ${w.problems.join(' ')}`);
  notes.push('Stitch lengths, the distance of gathering and basting rows from the edge, and the spacing of hooks and snaps are ordinary practice, not measurements of this cloth. Try each on a scrap first.');
  return { name: pat.name || 'Pattern', cut, prepare, steps, notes };
}

export function instructionsText(pat, project = null, made = null) {
  const I = made || instructions(pat, project), out = [`${I.name}: instructions`, ''];
  out.push('CUT');
  for (const g of I.cut) { out.push(`${cap(g.fabric)}: ${g.cloth}`); for (const p of g.pieces) out.push(`- ${p.name}: cut ${p.cut}${p.how ? ` ${p.how}` : ''}; ${p.grain}${p.blank === 'folded' ? '; a folded blank, fold along its line' : p.blank === 'face' ? '; the face, cut the inside from the same piece' : ''}${p.interfacing.length ? `; interfaced (${p.interfacing.join(', ')})` : ''}.`); out.push(''); }
  out.push('BEFORE SEWING'); for (const t of I.prepare) out.push(`- ${t}`); out.push('', 'SEW');
  if (!I.steps.length) out.push('No darts, seams or finishes in this pattern yet.');
  for (const s of I.steps) { out.push(`${s.n}. ${s.title}`, `   ${s.what}`); if (s.stitch) out.push(`   Stitch: ${s.stitch}.`); if (s.finish) out.push(`   Seam finish: ${s.finish}.`); out.push(`   Why: ${s.why}`, ''); }
  out.push('NOTES'); for (const t of I.notes) out.push(`- ${t}`);
  return `${out.join('\n')}\n`;
}

/* ------------------------------------------------------------ is an order one that can be sewn?
   steps: [{ ids: [pattern ids: a seam's, a finish's, or "dart:<piece>:<dart>"] }] in the order they are done.
   It holds when every seam, finish and dart of the pattern is in exactly one step, every piece a seam names exists, and nothing
   comes before what it needs: a dart before the lines over its mouth, a seam before the seam or finish that crosses or ends on
   its end, and the pattern's own `after`. A seam that is an opening (seam.closure) may come after everything. A sleeve set in flat is allowed: closing a ring first is a choice, not a need. */
export function validOrder(pat, steps) {
  const problems = [], g = buildGraph(pat), at = new Map();
  steps.forEach((s, i) => { for (const id of s.ids || []) { if (!g.has(id)) problems.push(`Step ${i + 1} names "${id}", which is not in the pattern.`); else if (at.has(id)) problems.push(`"${M.label(id)}" is in two steps.`); else at.set(id, i); } });
  for (const id of g.keys()) if (!at.has(id)) problems.push(`"${M.label(id)}" is in no step.`);
  for (const s of pat.seams || []) for (const r of sides(s).flat()) if (!pat.pieces[r.piece]) problems.push(`"${M.label(s.id)}" names the piece "${r.piece}", which is not in the pattern.`);
  for (const st of g.values()) for (const [n, why] of st.needs) { if (/ring/.test(why) || !at.has(st.id) || !at.has(n) || (g.get(n).seam && g.get(n).seam.closure)) continue; if (at.get(n) > at.get(st.id)) problems.push(`"${M.label(st.id)}" comes before "${M.label(n)}", but ${why}.`); }
  return { ok: problems.length === 0, problems };
}
