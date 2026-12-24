/* draper/model.js — the pattern format (docs/draper-format.md): reading, checking, writing, and the one place that
   turns a piece's named points and edges into geometry. Pure: no DOM.

   A pattern is plain JSON. Every function here takes that JSON as it is; nothing is cached on it. */
import * as G from './geom.js';

export const FORMAT = 'draper', VERSION = 1;
export class DraperError extends Error { constructor(message) { super(message); this.name = 'DraperError'; } }
const fail = (m) => { throw new DraperError(m); };

export const clone = (o) => JSON.parse(JSON.stringify(o));
export const emptyPattern = (name = 'Untitled') => ({ format: FORMAT, version: VERSION, name, units: 'cm', measurements: {}, pieces: {}, seams: [], finishes: [] });

/* ------------------------------------------------------------ lookups */
export function pieceOf(pat, id) { return pat.pieces[id] || fail(`No piece "${id}".`); }
export function edgeIndex(piece, id) { return piece.edges.findIndex((e) => e.id === id); }
export function edgeOf(piece, id) { return piece.edges[edgeIndex(piece, id)] || fail(`No edge "${id}" on ${piece.name || 'the piece'}.`); }
export function dartOf(piece, id) { return (piece.darts || []).find((d) => d.id === id) || fail(`No dart "${id}" on ${piece.name || 'the piece'}.`); }
export function seamOf(pat, id) { return (pat.seams || []).find((s) => s.id === id) || fail(`No seam "${id}".`); }
export const isMouth = (piece, edgeId) => (piece.darts || []).some((d) => d.edge === edgeId);
export const foldEdges = (piece) => (piece.fold == null ? [] : Array.isArray(piece.fold) ? piece.fold : [piece.fold]);
export const pieceName = (pat, id) => (pat.pieces[id] && pat.pieces[id].name) || id;
export const label = (s) => String(s).replace(/[_-]+/g, ' ');
/* A match point is a notch whose name is a number: the number is drawn beside it. */
/* Lines inside a piece: where it is lengthened or shortened, and where a folded blank (a cuff, a band) is folded. */
export const LINE_KINDS = ['lengthen', 'fold'], BLANKS = ['face', 'folded'];
export const isMatch = (n) => /^\d+$/.test(n.id);
export const seamName = (s) => s.name || label(s.id);

/* Every list of runs in the pattern (seam sides and finishes), so a rename or a split reaches all of them. */
export function eachRunList(pat, fn) {
  for (const s of pat.seams || []) { s.a = fn(s.a, s, 'a') || s.a; if (Array.isArray(s.b)) s.b = fn(s.b, s, 'b') || s.b; }
  for (const f of pat.finishes || []) f.runs = fn(f.runs, f, 'runs') || f.runs;
}

/* ------------------------------------------------------------ geometry of a piece */
export function edgeChain(piece, edge) {
  const a = piece.points[edge.from], b = piece.points[edge.to];
  if (!a || !b) fail(`Edge "${edge.id}" names a point that is not on the piece.`);
  if (!edge.curve || !edge.curve.length) return [[a, b]];
  const all = [a, ...edge.curve, b], out = [];
  for (let i = 0; i + 3 < all.length; i += 3) out.push([all[i], all[i + 1], all[i + 2], all[i + 3]]);
  return out;
}
/* The inverse: the `curve` list for a chain (undefined when it is one straight line). Straight segments inside a longer
   chain become cubics with their handles at the thirds, which is the same line. */
export function chainToCurve(chain) {
  if (chain.length === 1 && G.isLine(chain[0])) return undefined;
  const out = [];
  chain.forEach((s, i) => {
    const c = G.isLine(s) ? [s[0], G.lerp(s[0], s[1], 1 / 3), G.lerp(s[0], s[1], 2 / 3), s[1]] : s;
    out.push(c[1], c[2]); if (i < chain.length - 1) out.push(c[3]);
  });
  return out;
}
export function setCurve(edge, chain) { const c = chainToCurve(chain); if (c) edge.curve = c; else delete edge.curve; }
export const edgeLength = (piece, edge) => G.chainLength(edgeChain(piece, edge));
export const outlineChain = (piece) => piece.edges.flatMap((e) => edgeChain(piece, e));
export function outlinePoly(piece, tol = 0.005) { const p = G.chainFlatten(outlineChain(piece), tol); p.pop(); return p; }
export const pieceArea = (piece) => Math.abs(G.chainArea(outlineChain(piece)));
export const orientation = (piece) => (G.polyArea(outlinePoly(piece)) >= 0 ? 1 : -1);   // 1 = clockwise on screen
export function dartInfo(piece, dart) {
  const m = edgeOf(piece, dart.edge), a = piece.points[m.from], b = piece.points[m.to], o = piece.points[dart.apex];
  if (!o) fail(`Dart "${dart.id}" has no apex point "${dart.apex}".`);
  return { from: a, to: b, apex: o, legFrom: G.dist(o, a), legTo: G.dist(o, b), width: G.dist(a, b), angle: G.angleBetween(G.sub(a, o), G.sub(b, o)) };
}
export function allowanceOf(piece, edge) { if (foldEdges(piece).includes(edge.id)) return 0; return edge.sa != null ? edge.sa : piece.sa != null ? piece.sa : 1; }

/* ------------------------------------------------------------ runs */
/* A run is { piece, edges, start }: the edges in the order they are walked, beginning at the point `start`.
   Returns [{ edge, fwd }] where fwd says the walk follows the outline's own direction. */
export function runSteps(pat, run) {
  const piece = pieceOf(pat, run.piece);
  if (!run.edges || !run.edges.length) fail(`A run on "${run.piece}" lists no edges.`);
  const first = edgeOf(piece, run.edges[0]);
  let fwd;
  if (first.from === run.start) fwd = true; else if (first.to === run.start) fwd = false;
  else fail(`The run on "${run.piece}" starts at "${run.start}", which is not an end of its first edge "${first.id}".`);
  const n = piece.edges.length, steps = [{ edge: first, fwd }];
  let i = edgeIndex(piece, first.id);
  for (const id of run.edges.slice(1)) {
    const want = edgeIndex(piece, id); if (want < 0) edgeOf(piece, id);
    let guard = 0;
    do { i = (i + (fwd ? 1 : n - 1)) % n; guard++; } while (i !== want && isMouth(piece, piece.edges[i].id) && guard <= n);
    if (i !== want) fail(`On "${run.piece}", edge "${id}" does not follow "${steps[steps.length - 1].edge.id}" (only a dart may lie between them).`);
    steps.push({ edge: piece.edges[i], fwd });
  }
  return steps;
}
export const runEnd = (steps) => { const s = steps[steps.length - 1]; return s.fwd ? s.edge.to : s.edge.from; };
export const runStart = (steps) => (steps[0].fwd ? steps[0].edge.from : steps[0].edge.to);

/* ------------------------------------------------------------ checking */
/* Returns { errors, warnings }: plain sentences. A pattern with no errors can be drawn, walked and edited. */
export function validate(pat) {
  const errors = [], warnings = [], E = (m) => errors.push(m), W = (m) => warnings.push(m);
  if (!pat || typeof pat !== 'object') return { errors: ['The file is not a pattern.'], warnings };
  if (pat.format !== FORMAT) E(`format must be "${FORMAT}".`);
  if (!(pat.version >= 1)) E('version is missing.'); else if (pat.version > VERSION) E(`This file is version ${pat.version}; this page reads version ${VERSION}.`);
  if (pat.units !== 'cm') E('units must be "cm".');
  if (!pat.pieces || typeof pat.pieces !== 'object' || Array.isArray(pat.pieces)) { E('pieces must be an object of pieces by id.'); return { errors, warnings }; }
  const okPt = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
  const good = {};
  for (const [pid, pc] of Object.entries(pat.pieces)) {
    const at = `Piece "${pid}"`, before = errors.length;
    if (!pc || typeof pc !== 'object') { E(`${at} is not an object.`); continue; }
    if (!pc.points || typeof pc.points !== 'object') { E(`${at} has no points.`); continue; }
    for (const [n, p] of Object.entries(pc.points)) if (!okPt(p)) E(`${at}: point "${n}" must be [x, y] numbers.`);
    if (!Array.isArray(pc.edges) || pc.edges.length < 2) { E(`${at} needs at least two edges.`); continue; }
    const ids = new Set(), used = new Set(), nids = new Set();
    pc.edges.forEach((e, i) => {
      if (!e.id) E(`${at}: edge ${i + 1} has no id.`); else if (ids.has(e.id)) E(`${at}: two edges are called "${e.id}".`);
      ids.add(e.id);
      for (const k of ['from', 'to']) if (!pc.points[e[k]]) E(`${at}: edge "${e.id}" ${k} "${e[k]}" is not a point.`);
      used.add(e.from);
      const nx = pc.edges[(i + 1) % pc.edges.length];
      if (e.to !== nx.from) E(`${at}: edge "${e.id}" ends at "${e.to}" but the next edge "${nx.id}" starts at "${nx.from}".`);
      if (e.curve != null && (!Array.isArray(e.curve) || e.curve.length % 3 !== 2 || !e.curve.every(okPt))) E(`${at}: edge "${e.id}" curve must list 2, 5, 8 … points (two handles per curve, the joints between them).`);
      if (e.sa != null && !(e.sa >= 0)) E(`${at}: edge "${e.id}" seam allowance must be 0 or more.`);
      for (const n of e.notches || []) { if (!n.id) E(`${at}: a notch on "${e.id}" has no id.`); else if (nids.has(n.id)) E(`${at}: two notches are called "${n.id}".`); nids.add(n.id); if (!Number.isFinite(n.at)) E(`${at}: notch "${n.id}" needs "at" in cm.`); }
    });
    if (used.size !== pc.edges.length) E(`${at}: the outline passes the same point twice.`);
    for (const d of pc.darts || []) { if (!ids.has(d.edge)) E(`${at}: dart "${d.id}" mouth "${d.edge}" is not an edge.`); if (!pc.points[d.apex]) E(`${at}: dart "${d.id}" apex "${d.apex}" is not a point.`); }
    for (const f of foldEdges(pc)) if (!ids.has(f)) E(`${at}: fold "${f}" is not an edge.`);
    if (pc.grain && !(Array.isArray(pc.grain) && pc.grain.length === 2 && pc.grain.every(okPt))) E(`${at}: grain must be two points.`);
    if (!pc.grain) W(`${at} has no grainline.`);
    if (pc.cut != null && !(Number.isInteger(pc.cut) && pc.cut > 0)) E(`${at}: cut must be a whole number.`);
    { const lid = new Set(); for (const l of pc.lines || []) { if (!l || !l.id || lid.has(l.id)) E(`${at}: every line needs an id of its own.`); else lid.add(l.id); if (!l || !LINE_KINDS.includes(l.kind)) E(`${at}: line "${l && l.id}" kind is one of ${LINE_KINDS.join(', ')}.`); if (!l || !okPt(l.a) || !okPt(l.b)) E(`${at}: line "${l && l.id}" needs two points, a and b.`); } }
    for (const m of pc.marks || []) if (!m || !okPt(m.at)) E(`${at}: a mark needs "at": [x, y].`);
    if (pc.blank != null && !BLANKS.includes(pc.blank)) E(`${at}: blank is one of ${BLANKS.join(', ')}.`);
    if (errors.length === before) {
      good[pid] = true;
      for (const e of pc.edges) { const L = edgeLength(pc, e); if (L < 1e-6) W(`${at}: edge "${e.id}" has no length.`); for (const n of e.notches || []) if (n.at < -1e-6 || n.at > L + 1e-6) W(`${at}: notch "${n.id}" is off its edge "${e.id}" (${n.at.toFixed(2)} of ${L.toFixed(2)} cm).`); }
      for (const f of foldEdges(pc)) if (edgeOf(pc, f).curve) W(`${at}: the fold "${f}" is curved.`);
      if (G.selfCrossings(outlinePoly(pc, 0.05)).length) W(`${at}: the outline crosses itself.`);
    }
  }
  const sids = new Set();
  const checkRuns = (runs, what) => {
    if (!Array.isArray(runs) || !runs.length) { E(`${what} needs a list of runs.`); return; }
    for (const r of runs) {
      if (!pat.pieces[r.piece]) { E(`${what} names piece "${r.piece}", which is not in the pattern.`); continue; }
      if (!good[r.piece]) continue;
      try { for (const s of runSteps(pat, r)) if (isMouth(pat.pieces[r.piece], s.edge.id)) E(`${what} includes "${s.edge.id}", the mouth of a dart. Leave it out; the walk skips it.`); } catch (x) { if (!(x instanceof DraperError)) throw x; E(`${what}: ${x.message}`); }
    }
  };
  for (const s of pat.seams || []) {
    if (!s.id) { E('A seam has no id.'); continue; }
    if (sids.has(s.id)) E(`Two seams are called "${s.id}".`); sids.add(s.id);
    checkRuns(s.a, `Seam "${s.id}" side a`); if (s.b !== 'mirror') checkRuns(s.b, `Seam "${s.id}" side b`);
  }
  for (const f of pat.finishes || []) { if (!f.id) { E('A finish has no id.'); continue; } if (sids.has(f.id)) E(`Two steps are called "${f.id}".`); sids.add(f.id); checkRuns(f.runs, `Finish "${f.id}"`); }
  for (const s of [...(pat.seams || []), ...(pat.finishes || [])]) for (const a of s.after || []) if (!sids.has(a)) W(`"${s.id}" says after "${a}", which is not a seam or finish.`);
  return { errors, warnings };
}

export function parse(text) {
  let o = text;
  if (typeof text === 'string') { try { o = JSON.parse(text); } catch (e) { fail(`The text is not valid JSON: ${e.message}`); } } else o = clone(text);
  const { errors } = validate(o);
  if (errors.length) fail(errors.slice(0, 6).join('\n') + (errors.length > 6 ? `\n…and ${errors.length - 6} more.` : ''));
  o.seams ||= []; o.finishes ||= []; o.measurements ||= {};
  return o;
}

/* ------------------------------------------------------------ writing */
export const round = (x, d = 4) => { const k = 10 ** d, r = Math.round(x * k) / k; return r === 0 ? 0 : r; };
/* Human-readable JSON: anything that fits on one line stays on one line; numbers to 0.0001 cm. */
export function stringify(pat, width = 150) {
  const one = (v) => {
    if (typeof v === 'number') return String(round(v));
    if (Array.isArray(v)) return `[${v.map(one).join(', ')}]`;
    if (v && typeof v === 'object') { const k = Object.keys(v).filter((x) => v[x] !== undefined); return k.length ? `{ ${k.map((x) => `${JSON.stringify(x)}: ${one(v[x])}`).join(', ')} }` : '{}'; }
    return JSON.stringify(v);
  };
  const open = new Set(['pieces', 'points', 'edges', 'seams', 'finishes', 'darts', 'measurements']);
  const go = (v, ind, key) => {
    const flat = one(v);
    if (!v || typeof v !== 'object') return flat;
    const isArr = Array.isArray(v), n = isArr ? v.length : Object.keys(v).length;
    const forced = n > 0 && ((open.has(key) && key !== 'points' && key !== 'measurements') || key === '#piece' || key === '#root');
    if (!forced && flat.length + ind.length <= width) return flat;
    const inner = ind + '  ';
    if (isArr) return `[\n${v.map((x) => inner + go(x, inner)).join(',\n')}\n${ind}]`;
    const kid = key === 'pieces' ? '#piece' : null;
    if (key === 'points' || key === 'measurements') {   // several to a line
      const items = Object.keys(v).map((k) => `${JSON.stringify(k)}: ${one(v[k])}`), rows = []; let row = '';
      for (const it of items) { if (row && inner.length + row.length + it.length + 2 > width) { rows.push(row); row = it; } else row = row ? `${row}, ${it}` : it; }
      if (row) rows.push(row);
      return `{\n${rows.map((r) => inner + r).join(',\n')}\n${ind}}`;
    }
    return `{\n${Object.keys(v).filter((k) => v[k] !== undefined).map((k) => `${inner}${JSON.stringify(k)}: ${go(v[k], inner, kid || k)}`).join(',\n')}\n${ind}}`;
  };
  return go(pat, '', '#root') + '\n';
}

/* ------------------------------------------------------------ names */
export function freeName(taken, base) { if (!taken(base)) return base; for (let i = 2; ; i++) if (!taken(`${base}_${i}`)) return `${base}_${i}`; }
export const freePoint = (piece, base) => freeName((n) => n in piece.points, base);
export const freeEdge = (piece, base) => freeName((n) => piece.edges.some((e) => e.id === n), base);
export const freeDart = (piece, base) => freeName((n) => (piece.darts || []).some((d) => d.id === n), base);
export const freePiece = (pat, base) => freeName((n) => n in pat.pieces, base);
export const freeStep = (pat, base) => freeName((n) => [...(pat.seams || []), ...(pat.finishes || [])].some((s) => s.id === n), base);
export const freeNotch = (piece, base) => freeName((n) => piece.edges.some((e) => (e.notches || []).some((k) => k.id === n)), base);
