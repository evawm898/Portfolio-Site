/* hand-samples.js — pen samples the phone handed over twice, and the stream as
   it came. Pure: no DOM, no storage, no imports. Read
   docs/hand-samples-and-sheets-plan.md first.

   REPEATS. Her phone hands the page the same group of pen events twice, over and
   over (Dec 30: almost always four at a time, the same place at the same
   thousandth of a second, every column alike). On the paper nothing shows: the
   line runs back over itself. Along the ink it is a pen that jumps back, and
   every length, turn and speed read off it is wrong.

   Everything stored is kept without them (hand-store.js cleans every record on
   its way in and out) and the scoring engine reads without them (hand-score.js).
   A cleaned stroke that had any carries `raw`: runs [from, count] of its clean
   samples which, laid end to end, are the stream as it came. The record carries
   `repeats`, how many were dropped. hand-ink.js still draws every event. */

const same = (p, q) => p[0] === q[0] && p[1] === q[1] && p[2] === q[2];

/* The samples without the copies: one no later than one already there, and the same as one already there, is that one
   again. Nothing else is taken away. The very same list where there are none. */
export function once(samples) {
  const out = [];
  let last = -Infinity;
  for (const p of samples) {
    if (p[2] > last) { last = p[2]; out.push(p); continue; }
    let k = out.length - 1;
    while (k >= 0 && !same(out[k], p) && out[k][2] >= p[2]) k--;
    if (k < 0 || !same(out[k], p)) out.push(p);
  }
  return out.length === samples.length ? samples : out;
}

/* Where each sample of a stream sits in the clean list → [[from, count], …]; null when a copy differs in any other
   column from the sample it repeats (never seen; then the stream is kept whole). */
function runsOf(samples, clean) {
  const at = new Map(clean.map((p, i) => [`${p[0]},${p[1]},${p[2]}`, i])), runs = [];
  for (const p of samples) {
    const i = at.get(`${p[0]},${p[1]},${p[2]}`);
    if (p.length !== clean[i].length || p.some((x, k) => x !== clean[i][k])) return null;
    const r = runs[runs.length - 1];
    if (r && r[0] + r[1] === i) r[1]++; else runs.push([i, 1]);
  }
  return runs;
}
/* One stroke cleaned. A stroke from an export with the raw stream (`rawSamples`) is folded back the same way. */
export function cleanStroke(st) {
  const { rawSamples, ...rest } = st, stream = Array.isArray(rawSamples) ? rawSamples : st.samples, samples = once(stream);
  if (samples === stream) return Array.isArray(rawSamples) ? { ...rest, samples } : st;
  const raw = runsOf(stream, samples);
  return { ...rest, samples, ...(raw ? { raw } : { rawSamples: stream }) };
}
/* The stream of a stroke as the phone sent it. */
export function rawOf(st) {
  if (Array.isArray(st.rawSamples)) return st.rawSamples;
  return Array.isArray(st.raw) ? st.raw.flatMap(([from, n]) => st.samples.slice(from, from + n)) : st.samples;
}
/* A stored record (an attempt or a specimen) without its copies, and how many there were (`repeats`: then it is done). The
   very same record where there were none. */
export function withoutRepeats(rec) {
  if (!rec || !Array.isArray(rec.strokes)) return rec;
  const back = rec.strokes.some((st) => st && Array.isArray(st.rawSamples));
  if (rec.repeats !== undefined && !back) return rec;
  let n = 0;
  const strokes = rec.strokes.map((st) => { if (!st || !Array.isArray(st.samples)) return st; const c = cleanStroke(st); n += rawOf(c).length - c.samples.length; return c; });
  return n || back ? { ...rec, strokes, ...(n || rec.repeats ? { repeats: Math.max(n, rec.repeats || 0) } : {}) } : rec;
}
/* Did this record have copies, and are they still known? Records cleaned before the runs were kept have lost them. */
export function rawKept(rec) { return !rec.repeats || rec.strokes.some((st) => st.raw || st.rawSamples); }
/* The strokes for an export: clean, and with `on` the raw stream beside each stroke that had copies. */
export function strokesOut(strokes, on) {
  return strokes.map((st) => { const { raw, rawSamples, ...rest } = st; return on && (raw || rawSamples) ? { ...rest, rawSamples: rawOf(st) } : rest; });
}
