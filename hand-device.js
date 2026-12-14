/* hand-device.js — what /hand knows about the device it runs on. Pure: no DOM,
   no storage (the page and tools/verify-hand.mjs both call it).

   The target is the iPhone Duo with the Apple Pencil (USB-C). That pencil has
   NO pressure sensitivity (tilt only), and nobody has measured what sample rate
   the Duo delivers. So both are measured from the samples themselves, never
   assumed, and recorded on every attempt and every capture session.

   A sample is [x, y, t, pressure, tiltX, tiltY, twist] (hand-ink.js FIELDS). */

export const PRESSURE = 3;   // the pressure column of a sample

/* Does the pen report pressure at all? A stroke "varies" when its pen-down
   samples carry more than one distinct pressure value. A sample with pressure
   exactly 0 is not counted: pointerup reports 0 on every device (the pen has
   left the glass), so counting it would make a constant stream look like it
   varies at every lift. Non-finite values are not counted either.
   Returns { supported, min, max, distinct, samples } over every stroke:
   supported is true if ANY stroke varies, false if none does, null when there
   is no pen-down sample to judge from. */
export function pressureSupport(strokes) {
  let min = Infinity, max = -Infinity, n = 0, varies = false;
  const all = new Set();
  for (const s of strokes || []) {
    const seen = new Set();
    for (const q of s.samples || []) {
      const p = q[PRESSURE];
      if (!Number.isFinite(p) || p === 0) continue;
      n++; seen.add(p); all.add(p);
      if (p < min) min = p;
      if (p > max) max = p;
    }
    if (seen.size > 1) varies = true;
  }
  return n ? { supported: varies, min, max, distinct: all.size, samples: n } : { supported: null, min: null, max: null, distinct: 0, samples: 0 };
}

/* The rate the samples actually arrived at, per stroke: (n − 1) samples over
   the stroke's own duration. A stroke under 3 samples or with no duration says
   nothing and is left out. Returns { hz (the median), perStroke, strokes }. */
export function sampleRate(strokes) {
  const per = [];
  for (const s of strokes || []) {
    const q = s.samples || [];
    if (q.length < 3) continue;
    const dt = q[q.length - 1][2] - q[0][2];
    if (!(dt > 0)) continue;
    per.push((1000 * (q.length - 1)) / dt);
  }
  if (!per.length) return { hz: null, perStroke: [], strokes: 0 };
  const s = [...per].sort((a, b) => a - b), m = s.length >> 1;
  return { hz: s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2, perStroke: per, strokes: per.length };
}

/* What a stored attempt or capture session records about its input, from its
   own strokes and the surface's counters. */
export function inputRecord(strokes, stats = {}) {
  const p = pressureSupport(strokes);
  const r = sampleRate(strokes);
  return {
    pressureSupported: p.supported,
    pressure: { min: p.min, max: p.max, distinct: p.distinct },
    sampleRateHz: r.hz == null ? null : Math.round(r.hz * 10) / 10,
    coalescedPerMove: stats.moves ? Math.round((100 * stats.coalesced) / stats.moves) / 100 : null,
  };
}
