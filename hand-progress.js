/* hand-progress.js — /hand progress charts: each metric over time, weekly,
   segmented by scoring version. Pure: no DOM, no storage (the page and
   tools/verify-hand.mjs both call it).

   THE RULE THIS MODULE EXISTS FOR: a score under one scoring version is never
   compared with a score under another. So a series is kept PER VERSION, a line
   only ever joins two weeks of the SAME version, and where a later version
   starts the chart draws a labelled break ("scoring v1 from here"). Two
   versions in one week are two points, never a mean of both.

   A week starts on MONDAY at local midnight (weekOf). A week's value is the
   mean of that metric's 0–100 score over the attempts of that week and
   version that carry it; the headline is a metric like the others here.

   The chart is SVG with straight segments between weekly points — it is a
   chart, not ink, and draws nothing between two weeks it has no data for
   except a straight segment within one version.

   THE SEAM (Eva, Dec 4): when the engine changed, every attempt that could be
   was RESCORED (hand-rescore.js) — one ruler for the record — and keeps the
   version it was first recorded under. The chart marks the last week holding
   such an attempt: "first recorded under v1, rescored up to here".

   MEASUREMENTS LEAD (Eva, Dec 16, second ruling): the page's real record is the
   RAW MEASUREMENTS — slant spread in degrees, x-height spread as a coefficient
   of variation, baseline drift in x-heights, shape scatter as a share of the
   letter's size, spacing (and the signature's duration) as coefficients of
   variation — lower is better. A score is a measurement passed through a target,
   and targets move with the scoring version; a measurement moves only when its
   DEFINITION does. So weeklyMeasures segments by READING (hand-score.js's
   READING_OF), not by version: v2, v3 and v4 read alike and are one line, and a
   later target change can never break the trend. Construction has no raw
   measurement (it is a count of builds), so it is charted as a score only. */

import { versionOf } from './hand-store.js';
import { READING_OF, CHANGED, GOOD, SIG_GOOD_DURATION, SCORING_VERSION, uncalibratedLabel } from './hand-score.js';

export const METRICS = ['headline', 'shape', 'duration', 'slant', 'xheight', 'baseline', 'spacing', 'construction'];
export const METRIC_LABELS = {
  headline: 'overall', shape: 'shape', duration: 'duration', slant: 'slant', xheight: 'x-height',
  baseline: 'baseline', spacing: 'spacing', construction: 'construction',
};
const DAY = 86400000;

/* The Monday (local) that starts the week holding `ms`, as 'YYYY-MM-DD'. */
export function weekOf(ms) {
  const d = new Date(ms);
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const back = (start.getDay() + 6) % 7;            // Monday 0 … Sunday 6
  start.setDate(start.getDate() - back);
  const p = (n) => String(n).padStart(2, '0');
  return `${start.getFullYear()}-${p(start.getMonth() + 1)}-${p(start.getDate())}`;
}
function addWeek(key) {
  const [y, m, d] = key.split('-').map(Number);
  const t = new Date(y, m - 1, d + 7);
  return weekOf(t.getTime());
}

/* attempts → { weeks: [every week from the first to the last, in order],
   versions: [sorted], metrics: { key: { [version]: [{ week, mean, n }] } },
   counts: { [version]: { [week]: attempts } } }.
   `filter(attempt)` (optional) chooses the attempts (a lesson, a drill). */
export function weeklySeries(attempts, filter = () => true) {
  const acc = {};          // metric → version → week → [sum, n]
  const counts = {};
  const seen = new Set(); const versions = new Set();
  const seamAt = {};       // 'from-to' → { from, to, week (the latest), n }
  for (const a of attempts) {
    if (!filter(a) || !a.scores) continue;
    const v = versionOf(a), w = weekOf(a.createdAt);
    seen.add(w); versions.add(v);
    if (a.rescored && a.rescored.length) {
      const from = a.rescored[0].from, key = `${from}-${v}`;
      const sm = (seamAt[key] ||= { from, to: v, week: w, n: 0 });
      sm.n += 1; if (w > sm.week) sm.week = w;
    }
    (counts[v] ||= {})[w] = ((counts[v] || {})[w] || 0) + 1;
    const vals = { headline: a.scores.headline };
    for (const [k, m] of Object.entries(a.scores.metrics || {})) vals[k] = m && m.score;
    for (const [k, x] of Object.entries(vals)) {
      if (!Number.isFinite(x)) continue;
      const cell = (((acc[k] ||= {})[v] ||= {})[w] ||= [0, 0]);
      cell[0] += x; cell[1] += 1;
    }
  }
  const sorted = [...seen].sort();
  const weeks = [];
  if (sorted.length) for (let w = sorted[0]; w <= sorted[sorted.length - 1]; w = addWeek(w)) weeks.push(w);
  const metrics = {};
  for (const k of METRICS) {
    if (!acc[k]) continue;
    metrics[k] = {};
    for (const [v, byWeek] of Object.entries(acc[k])) {
      metrics[k][v] = Object.keys(byWeek).sort().map((w) => ({ week: w, mean: byWeek[w][0] / byWeek[w][1], n: byWeek[w][1] }));
    }
  }
  const seams = Object.values(seamAt).sort((a, b) => a.from - b.from || a.to - b.to);
  return { weeks, versions: [...versions].sort((x, y) => x - y), metrics, counts, seams };
}

/* Where each later version starts: [{ version, week }] (the first week that
   version has any attempt), for every version after the first. */
export function versionBreaks(series) {
  const first = {};
  for (const [v, byWeek] of Object.entries(series.counts)) first[v] = Object.keys(byWeek).sort()[0];
  return series.versions.slice(1).map((v) => ({ version: v, week: first[v] }));
}

const r1 = (x) => Math.round(x * 10) / 10;
/* One metric's chart. Each version's points are one <path> of straight
   segments (data-version="v"); a version's line never reaches another's.
   A later version's first week carries a dashed break line labelled with it. */
/* Drawn at the width it is shown at (hand.js passes the figure's own width), so
   one viewBox unit is one CSS pixel and the 11 px labels are 11 px on a phone. */
const LABEL_PX = 64;
/* The pieces both charts draw, written once. */
function svgOpen(cls, width, height, label, data) {
  return `<svg class="${cls}" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${label}" ${data}>`;
}
/* Week labels: as many as fit (LABEL_PX each), always the first and the last. */
function weekTicks(weeks, xAt, pad, W, H, height) {
  const n = weeks.length;
  let out = '';
  if (n) {
    const every = n <= 1 ? 1 : Math.max(1, Math.ceil(LABEL_PX / (W / (n - 1))));
    weeks.forEach((w, i) => {
      if (i !== n - 1 && i % every) return;
      if (i !== 0 && i !== n - 1 && (n - 1 - i) < every) return;     // too close to the last
      const anchor = n > 1 && i === n - 1 ? 'end' : i === 0 ? 'start' : 'middle';
      out += `<line class="hd-chart-xtick" x1="${r1(xAt(w))}" x2="${r1(xAt(w))}" y1="${pad.t + H}" y2="${pad.t + H + 3}"/>` +
        `<text class="hd-chart-tick" data-week="${w}" x="${r1(xAt(w))}" y="${height - 5}" text-anchor="${anchor}">${w.slice(5)}</text>`;
    });
  }
  return out;
}
/* A break's words, on the side with room for them; what changed, on a line of its own. */
function breakText(x, words, why, pad, W) {
  const left = pad.l + W - x < 6.7 * Math.max(words.length, (why || '').length) && x - pad.l > pad.l + W - x, at = `x="${left ? x - 3 : x + 3}" text-anchor="${left ? 'end' : 'start'}"`;
  return `<text ${at} y="${pad.t + 6}">${words}</text>${why ? `<text class="hd-chart-why" ${at} y="${pad.t + 19}">${why}</text>` : ''}`;
}
/* The seams: [long lead, tail] words, e.g. "first recorded under v1, rescored up to here". */
function seamMarks(seams, xAt, pad, W, H, [lead, tail]) {
  let out = '';
  // one seam a week, whatever versions its attempts came from; the words of several stand one above the other
  const weeks = new Map();
  for (const sm of seams || []) { const w = weeks.get(sm.week), through = Math.max(sm.through ?? sm.from, w ? w.through : 0); weeks.set(sm.week, { ...sm, from: Math.min(sm.from, w ? w.from : sm.from), through }); }
  const drawn = [...weeks.values()].sort((a, b) => (a.week < b.week ? 1 : -1));
  for (const [i, sm] of drawn.entries()) {
    const x = r1(xAt(sm.week)), up = 12 * i;
    const left = x > pad.l + W / 2;
    // the label goes on the side with room; narrow charts take the short form
    const room = left ? x - pad.l : pad.l + W - x;
    const from = sm.through > sm.from ? `v${sm.from}–v${sm.through}` : `v${sm.from}`, why = CHANGED[sm.to];
    const words = room >= 290 ? `${lead} ${from}, ${tail}` : `${from}, ${tail}`;
    const y = pad.t + H - 4 - up, text = (at2, cls = '') => `<text${cls} x="${left ? x - 3 : x + 3}" y="${at2}" text-anchor="${left ? 'end' : 'start'}">`;
    out += `<g class="hd-chart-seam" data-seam="${sm.from}-${sm.to}"><line x1="${x}" x2="${x}" y1="${pad.t - 4}" y2="${pad.t + H}"/>${text(y)}${left ? '' : '← '}${words}${left ? ' →' : ''}</text>${why && !i ? `${text(pad.t + 6, ' class="hd-chart-why"')}${why}</text>` : ''}</g>`;
  }
  return out;
}

export function chartSvg(series, metric, { width = 560, height = 160, current } = {}) {
  const na = uncalibratedLabel(metric);
  if (na) {   // a metric kept out of the headline is told, not drawn as a run of zeros
    return svgOpen('hd-chart hd-chart--na', width, 40, `${METRIC_LABELS[metric] || metric}: ${na}`, `data-metric="${metric}" data-uncalibrated="${metric}"`) +
      `<text class="hd-chart-tick" x="6" y="24">${na}</text></svg>`;
  }
  const pad = { l: 30, r: 8, t: 14, b: 24 };
  const W = width - pad.l - pad.r, H = height - pad.t - pad.b;
  const weeks = series.weeks, byV = series.metrics[metric] || {};
  const n = weeks.length;
  const xAt = (w) => pad.l + (n <= 1 ? W / 2 : (weeks.indexOf(w) / (n - 1)) * W);
  const yAt = (s) => pad.t + (1 - s / 100) * H;
  let out = svgOpen('hd-chart', width, height, `${METRIC_LABELS[metric] || metric} by week`, `data-metric="${metric}"`);
  for (const g of [0, 50, 100]) {
    out += `<line class="hd-chart-grid" x1="${pad.l}" x2="${pad.l + W}" y1="${r1(yAt(g))}" y2="${r1(yAt(g))}"/><text class="hd-chart-tick" x="${pad.l - 6}" y="${r1(yAt(g)) + 3}" text-anchor="end">${g}</text>`;
  }
  out += weekTicks(weeks, xAt, pad, W, H, height);
  for (const b of versionBreaks(series)) {
    const x = r1(xAt(b.week));
    out += `<g class="hd-chart-break" data-break="${b.version}"><line x1="${x}" x2="${x}" y1="${pad.t - 4}" y2="${pad.t + H}"/>${breakText(x, `scoring v${b.version} from here`, CHANGED[b.version], pad, W)}</g>`;
  }
  out += seamMarks(series.seams, xAt, pad, W, H, ['first recorded under', 'rescored up to here']);
  for (const v of series.versions) {
    const pts = byV[v];
    if (!pts || !pts.length) continue;
    const cls = v === current ? 'hd-chart-line hd-chart-line--current' : 'hd-chart-line';
    const d = pts.map((p, i) => `${i ? 'L' : 'M'} ${r1(xAt(p.week))} ${r1(yAt(p.mean))}`).join(' ');
    out += `<path class="${cls}" data-version="${v}" d="${d}"/>`;
    for (const p of pts) out += `<circle class="${cls}" data-version="${v}" cx="${r1(xAt(p.week))}" cy="${r1(yAt(p.mean))}" r="2.5"><title>v${v} · week of ${p.week} · ${Math.round(p.mean)} (${p.n})</title></circle>`;
  }
  return out + '</svg>';
}

/* ------------------------------------------------- raw measurements (Dec 16) */
export const MEASURES = ['shape', 'slant', 'xheight', 'baseline', 'spacing', 'duration'];
const pct = (v, d = 0) => `${(100 * v).toFixed(d)}%`;
export const MEASURE_INFO = {
  shape: { label: 'shape scatter', unit: "share of the letter's size", fmt: (v) => pct(v, v < 0.1 ? 1 : 0) },
  slant: { label: 'slant spread', unit: 'degrees', fmt: (v) => `${v.toFixed(1)}°` },
  xheight: { label: 'x-height spread', unit: 'coefficient of variation', fmt: (v) => pct(v, v < 0.1 ? 1 : 0) },
  baseline: { label: 'baseline drift', unit: 'x-heights', fmt: (v) => `${v.toFixed(v < 0.1 ? 3 : 2)} xh` },
  spacing: { label: 'spacing spread', unit: 'coefficient of variation', fmt: (v) => pct(v, v < 0.1 ? 1 : 0) },
  duration: { label: 'signature duration spread', unit: 'coefficient of variation', fmt: (v) => pct(v, v < 0.1 ? 1 : 0) },
};
/* The target each measurement is scored against under the current version. */
export function targetOf(key) { return key === 'duration' ? SIG_GOOD_DURATION : GOOD[key] ?? null; }
/* An attempt's reading. A version the table does not name is its own reading
   (never joined to another), keyed so it cannot collide with a named one. */
export function readingOf(a, table = READING_OF) {
  const v = versionOf(a);
  return Object.prototype.hasOwnProperty.call(table, v) ? String(table[v]) : `v${v}`;
}

/* attempts → { weeks, readings: [in first-seen order], measures: { key: { [reading]:
   [{ week, mean, n }] } }, counts: { [reading]: { [week]: attempts } }, versions:
   { [reading]: [scoring versions in it] }, seams: where attempts were re-measured
   under another reading }. A week's value is the mean of the measurement (its
   own unit) over the attempts of that week and reading that carry it. */
export function weeklyMeasures(attempts, filter = () => true, table = READING_OF) {
  const acc = {}, counts = {}, vers = {}, first = {};
  const seen = new Set();
  const seamAt = {};
  for (const a of attempts) {
    if (!filter(a) || !a.scores || !a.scores.metrics) continue;
    const r = readingOf(a, table), w = weekOf(a.createdAt), v = versionOf(a);
    seen.add(w);
    if (!(r in first) || w < first[r]) first[r] = w;
    (vers[r] ||= new Set()).add(v);
    if (a.rescored && a.rescored.length) {
      const from = a.rescored[0].from, fr = readingOf({ scoringVersion: from }, table);
      if (fr !== r) { const sm = (seamAt[`${fr}-${r}`] ||= { from, through: from, to: v, week: w, n: 0 }); sm.from = Math.min(sm.from, from); sm.through = Math.max(sm.through, from); sm.n += 1; if (w > sm.week) sm.week = w; }
    }
    (counts[r] ||= {})[w] = ((counts[r] || {})[w] || 0) + 1;
    for (const k of MEASURES) {
      const m = a.scores.metrics[k];
      const x = m && m.value;
      if (!Number.isFinite(x)) continue;
      const cell = (((acc[k] ||= {})[r] ||= {})[w] ||= [0, 0]);
      cell[0] += x; cell[1] += 1;
    }
  }
  const sorted = [...seen].sort();
  const weeks = [];
  if (sorted.length) for (let w = sorted[0]; w <= sorted[sorted.length - 1]; w = addWeek(w)) weeks.push(w);
  const measures = {};
  for (const k of MEASURES) {
    if (!acc[k]) continue;
    measures[k] = {};
    for (const [r, byWeek] of Object.entries(acc[k])) measures[k][r] = Object.keys(byWeek).sort().map((w) => ({ week: w, mean: byWeek[w][0] / byWeek[w][1], n: byWeek[w][1] }));
  }
  const readings = Object.keys(first).sort((a, b) => (first[a] < first[b] ? -1 : first[a] > first[b] ? 1 : 0));
  const versions = Object.fromEntries(Object.entries(vers).map(([r, set]) => [r, [...set].sort((x, y) => x - y)]));
  return { weeks, readings, measures, counts, versions, firstWeek: first, seams: Object.values(seamAt).sort((a, b) => a.from - b.from || a.to - b.to) };
}
/* What changed at a reading: what its first scoring version says. */
export const whyOf = (versions) => (versions && CHANGED[versions[0]]) || null;
/* Where each later reading starts: [{ reading, week, versions }]. */
export function readingBreaks(series) {
  return series.readings.slice(1).map((r) => ({ reading: r, week: series.firstWeek[r], versions: series.versions[r] }));
}
/* A round ceiling for the axis: 1, 2, 2.5 or 5 times a power of ten. */
function niceCeil(x) {
  if (!(x > 0)) return 1;
  const e = Math.pow(10, Math.floor(Math.log10(x)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * e >= x - 1e-12) return m * e;
  return 10 * e;
}
/* One measurement's chart, in its own unit: 0 at the bottom, lower is better.
   Each reading is its own line; a later reading's first week carries a dashed
   break ("measured differently from here"). The current version's target is a
   dashed reference line, labelled with the version — a reference, not the record. */
export function measureChartSvg(series, key, { width = 560, height = 160, target = targetOf(key), version = SCORING_VERSION, current } = {}) {
  const info = MEASURE_INFO[key];
  const pad = { l: 58, r: 8, t: 14, b: 24 };
  const W = width - pad.l - pad.r, H = height - pad.t - pad.b;
  const weeks = series.weeks, byR = series.measures[key] || {};
  const n = weeks.length;
  const vals = Object.values(byR).flat().map((p) => p.mean);
  const top = niceCeil(Math.max(...vals, target || 0) * 1.1);
  const xAt = (w) => pad.l + (n <= 1 ? W / 2 : (weeks.indexOf(w) / (n - 1)) * W);
  const yAt = (v) => pad.t + (1 - v / top) * H;
  let out = svgOpen('hd-chart hd-chart--measure', width, height, `${info.label} by week, in ${info.unit}; lower is better`, `data-measure="${key}"`);
  for (const g of [0, top / 2, top]) {
    out += `<line class="hd-chart-grid" x1="${pad.l}" x2="${pad.l + W}" y1="${r1(yAt(g))}" y2="${r1(yAt(g))}"/><text class="hd-chart-tick" data-tick="${g}" x="${pad.l - 6}" y="${r1(yAt(g)) + 3}" text-anchor="end">${g === 0 ? '0' : info.fmt(g)}</text>`;
  }
  out += weekTicks(weeks, xAt, pad, W, H, height);
  const na = uncalibratedLabel(key);
  if (na) out += `<g class="hd-chart-target hd-chart-target--na" data-uncalibrated="${key}"><text x="${pad.l + W - 2}" y="${pad.t + 10}" text-anchor="end">${na}</text></g>`;
  else if (Number.isFinite(target)) {
    const y = r1(yAt(target));
    out += `<g class="hd-chart-target" data-target="${target}"><line x1="${pad.l}" x2="${pad.l + W}" y1="${y}" y2="${y}"/><text x="${pad.l + W - 2}" y="${y - 3}" text-anchor="end">target (scoring v${version}) ${info.fmt(target)}</text></g>`;
  }
  for (const b of readingBreaks(series)) {
    const x = r1(xAt(b.week));
    out += `<g class="hd-chart-break" data-break="${b.reading}"><line x1="${x}" x2="${x}" y1="${pad.t - 4}" y2="${pad.t + H}"/>${breakText(x, 'measured differently from here', whyOf(b.versions), pad, W)}</g>`;
  }
  out += seamMarks(series.seams, xAt, pad, W, H, ['first measured under', 're-measured up to here']);
  const last = series.readings[series.readings.length - 1];
  for (const r of series.readings) {
    const pts = byR[r];
    if (!pts || !pts.length) continue;
    const cls = r === (current ?? last) ? 'hd-chart-line hd-chart-line--current' : 'hd-chart-line';
    const d = pts.map((p, i) => `${i ? 'L' : 'M'} ${r1(xAt(p.week))} ${r1(yAt(p.mean))}`).join(' ');
    out += `<path class="${cls}" data-reading="${r}" d="${d}"/>`;
    for (const p of pts) out += `<circle class="${cls}" data-reading="${r}" cx="${r1(xAt(p.week))}" cy="${r1(yAt(p.mean))}" r="2.5"><title>week of ${p.week} · ${info.fmt(p.mean)} (${p.n})</title></circle>`;
  }
  return out + '</svg>';
}

export { DAY };

/* The bare chart, for a caller that draws its own lines (hand-page.js): the axes from `from` to `to` in the caller's
   unit, the weeks along the bottom, and where a week and a value fall. */
export function chartFrame({ weeks, width, height, from = 0, to, fmt, cls, label, data }) {
  const pad = { l: 58, r: 8, t: 14, b: 24 }, W = width - pad.l - pad.r, H = height - pad.t - pad.b, n = weeks.length;
  const step = niceCeil(Math.max(to - from, 1e-6) / 2), lo = from === 0 ? 0 : Math.floor(from / step) * step, hi = Math.max(lo + 2 * step, Math.ceil((to * 1.02) / step) * step);
  const x = (w) => r1(pad.l + (n <= 1 ? W / 2 : (weeks.indexOf(w) / (n - 1)) * W)), y = (v) => r1(pad.t + (1 - (v - lo) / (hi - lo)) * H);
  let open = svgOpen(`hd-chart ${cls}`, width, height, label, data);
  for (const g of [lo, (lo + hi) / 2, hi]) open += `<line class="hd-chart-grid" x1="${pad.l}" x2="${pad.l + W}" y1="${y(g)}" y2="${y(g)}"/><text class="hd-chart-tick" x="${pad.l - 6}" y="${y(g) + 3}" text-anchor="end">${g === 0 ? '0' : fmt(g)}</text>`;
  return { open: open + weekTicks(weeks, x, pad, W, H, height), x, y, left: pad.l, right: pad.l + W };
}

/* ---------------------------------------------------------- streaks (K)

   A day is a LOCAL calendar day. The daily target is a number of scored
   attempts (any drill, any scoring version: practice is practice). A day
   MEETS the target when it holds at least that many.

   The current streak is the run of consecutive met days ending today — or,
   while today has not met the target yet, ending yesterday: an unfinished
   today never breaks a streak, only a finished day that missed does. The best
   streak is the longest run anywhere in the record. */
const pad2 = (n) => String(n).padStart(2, '0');
export function dayOf(ms) { const d = new Date(ms); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }
function dayShift(key, by) { const [y, m, d] = key.split('-').map(Number); return dayOf(new Date(y, m - 1, d + by).getTime()); }
export function dailyCounts(attempts) {
  const c = {};
  for (const a of attempts) if (a && a.scores && Number.isFinite(a.createdAt)) c[dayOf(a.createdAt)] = (c[dayOf(a.createdAt)] || 0) + 1;
  return c;
}
export function streak(counts, target, now = Date.now()) {
  const met = (k) => (counts[k] || 0) >= target;
  const today = dayOf(now);
  let k = met(today) ? today : dayShift(today, -1);
  let current = 0;
  while (met(k)) { current += 1; k = dayShift(k, -1); }
  let best = 0;
  for (const day of Object.keys(counts).sort()) {
    if (!met(day) || met(dayShift(day, -1))) continue;   // only start counting at a run's first day
    let n = 0, d = day;
    while (met(d)) { n += 1; d = dayShift(d, 1); }
    if (n > best) best = n;
  }
  return { today: counts[today] || 0, target, metToday: met(today), current, best: Math.max(best, current) };
}
