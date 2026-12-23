/* draper/walk.js — the seam walk: both sides of every seam pair measured along the stitching line, darts closed.
   Pure. More than TOLERANCE (3 mm) out, in length or at a notch, is flagged. */
import * as G from './geom.js';
import { runSteps, edgeChain, edgeLength, pieceOf, runEnd, DraperError } from './model.js';

export const TOLERANCE = 0.3;
const over = (x) => Math.abs(x) > TOLERANCE + 1e-9;

/* One side: its length, where each notch falls from the side's start, and its steps in walking order. */
export function walkSide(pat, runs) {
  let pos = 0; const notches = {}, steps = [], ends = [];
  for (const run of runs) {
    const piece = pieceOf(pat, run.piece), st = runSteps(pat, run);
    for (const { edge, fwd } of st) {
      const L = edgeLength(piece, edge);
      for (const n of edge.notches || []) notches[n.id] = { pos: pos + (fwd ? n.at : L - n.at), piece: run.piece, edge: edge.id };
      steps.push({ piece: run.piece, edge, fwd, length: L, from: pos }); pos += L;
    }
    ends.push({ piece: run.piece, start: run.start, end: runEnd(st), at: pos });
  }
  return { length: pos, notches, steps, ends };
}

/* { id, lengthA, lengthB, ease, mismatch, lengthOk, notches: [{ a, b, posA, posB, off, ok }], problems, ok }
   ease is how much longer side b is meant to be. mismatch = lengthB - lengthA - ease.
   With seam.gather, side b is meant to be that many times as long as side a, and the ease is the difference.
   A notch may drift by up to the ease between the two ends; `off` is what is left after that. */
export function walkSeam(pat, seam) {
  const out = { id: seam.id, name: seam.name, ease: seam.ease || 0, gather: seam.gather || 1, lengthA: null, lengthB: null, mismatch: null, lengthOk: false, notches: [], problems: [], ok: false };
  try {
    const a = walkSide(pat, seam.a), b = seam.b === 'mirror' ? a : walkSide(pat, seam.b);
    out.lengthA = a.length; out.lengthB = b.length;
    if (out.gather !== 1) out.ease = a.length * (out.gather - 1);
    out.mismatch = seam.b === 'mirror' ? 0 : b.length - a.length - out.ease;
    out.lengthOk = !over(out.mismatch);
    if (!out.lengthOk) out.problems.push(`Side b is ${Math.abs(out.mismatch * 10).toFixed(1)} mm ${out.mismatch > 0 ? 'too long' : 'too short'}.`);
    const lo = Math.min(0, out.ease), hi = Math.max(0, out.ease);
    for (const [na, nb] of seam.notches || []) {
      const p = a.notches[na], q = b.notches[nb];
      if (!p || !q) { const miss = !p ? na : nb; out.problems.push(`Notch "${miss}" is not on side ${!p ? 'a' : 'b'}.`); out.notches.push({ a: na, b: nb, posA: p ? p.pos : null, posB: q ? q.pos : null, off: null, ok: false }); continue; }
      const d = q.pos - p.pos, off = d < lo ? d - lo : d > hi ? d - hi : 0, ok = !over(off);
      if (!ok) out.problems.push(`Notches ${na} / ${nb} are ${Math.abs(off * 10).toFixed(1)} mm apart.`);
      out.notches.push({ a: na, b: nb, posA: p.pos, posB: q.pos, off, ok });
    }
  } catch (x) { if (!(x instanceof DraperError)) throw x; out.problems.push(x.message); }
  out.ok = out.problems.length === 0;
  return out;
}
export const walkAll = (pat) => (pat.seams || []).map((s) => walkSeam(pat, s));

/* The outline's inside angle at each end of a seam, both sides added: near 180 the neighbouring edges run on smoothly
   once the seam is sewn. Returns { start, end } in degrees, null where a side has no single piece to ask. */
export function cornerSums(pat, seam) {
  if (seam.b === 'mirror') return { start: null, end: null };
  const A = walkSide(pat, seam.a).steps, B = walkSide(pat, seam.b).steps;
  const at = (st, atEnd) => insideAngle(pieceOf(pat, st.piece), atEnd === st.fwd ? st.edge.to : st.edge.from);
  return { start: at(A[0], false) + at(B[0], false), end: at(A[A.length - 1], true) + at(B[B.length - 1], true) };
}
export function insideAngle(piece, pointName) {
  const i = piece.edges.findIndex((e) => e.from === pointName), n = piece.edges.length;
  const prev = edgeChain(piece, piece.edges[(i + n - 1) % n]), next = edgeChain(piece, piece.edges[i]);
  const u = G.mul(G.segTangent(prev[prev.length - 1], 1), -1), v = G.segTangent(next[0], 0);
  const poly = piece.edges.flatMap((e) => G.chainFlatten(edgeChain(piece, e), 0.05).slice(0, -1));
  let a = (G.angleBetween(v, u) * 180) / Math.PI * (G.polyArea(poly) >= 0 ? 1 : -1);
  if (a <= 0) a += 360;
  return a;
}
