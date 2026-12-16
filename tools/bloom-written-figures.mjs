#!/usr/bin/env node
/* ===================================================================
   bloom-written-figures.mjs — DO THE NUMBERS WRITTEN ABOUT THE BLOOM STILL
   MEASURE WHAT THEY SAY?

   WHY. Three written figures went stale in autumn 2026 with every gate
   green (docs/bloom-byte-gate-outcome.md §1): a figure in CLAUDE.md or in a
   note is prose, and no clause reads prose. This tool re-measures the ones
   that can be re-measured in Node in one run and prints a table, so the
   next audit is one command. docs/bloom-written-figure-audit.md is the
   audit it was written for.

   WHAT IT DOES. Each entry in FIGURES names a figure, the file it is written
   in, a short QUOTE that locates it (the line number is found at run time,
   so it survives edits above it), the WRITTEN value, and how to measure it:
     - export triangles of a matrix row (by label) or of a control state,
       through tools/verify-bloom-frozen-bytes.mjs's `buildRow` — EXPORT
       mode, the row's own scopes, one build at a time;
     - a share of EXPORT_TRI_CAP;
     - the size of a declared list, a registry default or range, a geometry
       constant.
   Verdicts:
     STILL TRUE   the written value is the measured one
     NOTED        the written value is stale, and a dated bracket note
                  (`[Dec 15 audit: ...]`, `[Dec 14: ...]`) within the next
                  twelve lines of the file carries the measured value
     STALE        neither the written value nor a note matches
     NOT FOUND    the quote is no longer in the file (the entry is stale, not
                  the figure — fix the entry)
   Exit code 1 if any entry is STALE or NOT FOUND.

   Usage:
     node tools/bloom-written-figures.mjs            the whole table
     node tools/bloom-written-figures.mjs --quick    skip builds over ~1 M triangles
     node tools/bloom-written-figures.mjs --only <regex on the figure id>
     node tools/bloom-written-figures.mjs --md       the table as Markdown

   IT IS NOT IN CI, and it is not a gate: nothing here asserts geometry. A
   figure it calls STILL TRUE is true of this tree under this Node; it says
   nothing about any figure that is not in FIGURES.

   WHAT IT DOES NOT COVER:
     - any figure not listed (CLAUDE.md holds thousands of historical numbers);
     - census pair counts and spans (tools/bloom-xfail-magnitudes.mjs);
     - the combination gate's totals (run tools/bloom-combination-gate.mjs,
       it prints them) and the smoke census (tools/bloom-smoke.mjs --check);
     - the two export-refused rows are NOT built here: their counts are read
       from EXPORT_REFUSED_XFAIL, which XR1 holds exactly in CI;
     - live mode, timings, anything measured in a browser, and every
       non-bloom page.
   =================================================================== */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const QUICK = args.includes('--quick'), MD = args.includes('--md');
const ONLY = args.includes('--only') ? new RegExp(args[args.indexOf('--only') + 1]) : null;

const FB = await import(path.join(ROOT, 'tools/verify-bloom-frozen-bytes.mjs'));
const tree = await FB.loadTree(ROOT);
const { G, H } = tree;
const F = await import(path.join(ROOT, 'bloom-file.js'));
const MATRIX = H.buildMatrix();
const CAP = G.EXPORT_TRI_CAP;

/* ---------------- measuring ---------------- */
const memo = new Map();
function build(row, key) {
  if (memo.has(key)) return memo.get(key);
  const r = FB.buildRow(tree, row);
  if (r.error) throw new Error(`${key}: ${r.error}`);
  const out = { tris: r.tris, built: r.built };
  memo.set(key, out);
  return out;
}
function rowOf(re) {
  const hits = MATRIX.filter((r) => re.test(r.label));
  if (hits.length !== 1) throw new Error(`row ${re}: ${hits.length} matrix rows match, want exactly one`);
  return hits[0];
}
const asRow = (o) => ({ label: 'state', set: Object.entries(o).map(([id, value]) => ({ id, value: String(value) })) });
const row = (re) => build(rowOf(re), `row ${re}`);
const state = (o) => build(asRow(o), `state ${JSON.stringify(o)}`);
const tris = (x) => (x instanceof RegExp ? row(x) : state(x)).tris;
const pct = (n) => Math.round((1000 * n) / CAP) / 10;
const ctl = (id) => { const c = H.CONTROLS.find((x) => x.id === id); if (!c) throw new Error(`no control ${id}`); return c; };
const def = (id) => H.DEFAULTS[id];
const range = (id) => `${ctl(id).min}..${ctl(id).max}`;
const src = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const countKeys = (file, name) => {            // keys of an object literal `const NAME = {` / `Object.freeze({`, counted in source
  const s = src(file); const a = s.search(new RegExp(`const ${name} = (Object\\.freeze\\()?\\{`)); if (a < 0) throw new Error(`${name} not in ${file}`);
  let i = s.indexOf('{', a), depth = 0, n = 0, inStr = null;
  for (; i < s.length; i++) {
    const ch = s[i];
    if (inStr) { if (ch === '\\') i++; else if (ch === inStr) inStr = null; continue; }
    if (ch === '/' && s[i + 1] === '*') { i = s.indexOf('*/', i) + 1; continue; }
    if (ch === '/' && s[i + 1] === '/') { i = s.indexOf('\n', i); continue; }
    if (ch === "'" || ch === '"' || ch === '`') { if (depth === 1) n++; inStr = ch; continue; }
    if (ch === '{' || ch === '[' || ch === '(') depth++;
    else if (ch === '}' || ch === ']' || ch === ')') { depth--; if (depth === 0) break; }
  }
  return n;
};

/* the states that are not matrix rows */
const WING = rowOf(/^SEPAL TIERS: the WING on four tiers/);
const wingTip3 = (tiers) => ({ label: 'state', set: [...WING.set.filter((s) => !['sepalTipShape', 'sepalTiers'].includes(s.id)), { id: 'sepalTipShape', value: '3' }, { id: 'sepalTiers', value: String(tiers) }] });
const wing = (tiers) => build(wingTip3(tiers), `wing tip 3 x ${tiers} tiers`).tris;
const STEM70 = { stemLength: 70 };
const leaf1 = (extra) => tris({ stemLength: 70, leafLength: 52, leafNodes: 1, leafPhyllotaxy: 'alternate', ...extra }) - tris(STEM70);
const LOBES = { antherLumps: 6, antherPoints: 12, antherRoundedness: 0 };
const CLAMP = /^MOPHEAD: THE CLAMP CORNER/, MOP = /^MOPHEAD: THE MOPHEAD/;
const clampOf = (re) => row(re).built.inflorescence.budgetClamp;
const HEAVY = true;

/* ---------------- THE FIGURES ----------------
   { id, file, quote, written, heavy?, measure, how }
   `written` and the measured value are compared with ===, so a share is
   written as the number the text gives (36.8) and measured by pct().        */
const C = 'CLAUDE.md';
const FIGURES = [
  /* ---- export triangles: rows and states ---- */
  { id: 'default bloom', file: C, quote: 'the default bloom (no stem) is untouched at 24,688', written: 24688, measure: () => tris({}), how: 'DEFAULTS' },
  { id: 'infilled default bloom', file: C, quote: '**Cost: infilled bloom 113,424 -> 118,480', written: 118480, measure: () => tris(/^INFILL: the ruled defaults/), how: 'row INFILL: the ruled defaults' },
  { id: 'INFILL x 40 x 3', file: C, quote: '1,126,592 (75.1%)**', written: 1126592, heavy: HEAVY, measure: () => tris(/^INFILL: x 40 petals x 3 whorls/), how: 'row INFILL: x 40 petals x 3 whorls' },
  { id: 'PEBBLE default bloom', file: C, quote: 'PEBBLE default 151,792 → 158,912', written: 158912, measure: () => tris(/^TEXTURE: PEBBLE at the shipped height/), how: 'row TEXTURE: PEBBLE at the shipped height' },
  { id: 'PEBBLE 40 x 3 at the edge in force', file: C, quote: 'lands on **0.41 mm (1,478,672, 98.6%)**', written: 1478672, heavy: HEAVY, measure: () => tris({ petalTexture: 'PEBBLE', petalCount: 40, layerCount: 3 }), how: 'state PEBBLE x 40 petals x 3 whorls' },
  { id: 'UMBEL: SIZE CORNER', file: C, quote: '1,381,266 export tris, 92.1%, measured before building', written: 1381266, measure: () => tris(/^UMBEL: SIZE CORNER/), how: 'row UMBEL: SIZE CORNER' },
  { id: 'mophead clamp corner, built', file: C, quote: '  1,297,914 (5 a ray)', written: 1297914, heavy: HEAVY, measure: () => tris(CLAMP), how: 'row MOPHEAD: THE CLAMP CORNER' },
  { id: 'mophead clamp corner, asked', file: C, quote: 'the clamp corner asks 3,105,930 and builds', written: 3105930, heavy: HEAVY, measure: () => clampOf(CLAMP).askedTotal, how: 'that row\'s budgetClamp.askedTotal' },
  { id: 'mophead clamp corner, florets a ray', file: C, quote: '  1,297,914 (5 a ray)', written: 5, heavy: HEAVY, measure: () => clampOf(CLAMP).floretsPerRay, how: 'that row\'s budgetClamp.floretsPerRay' },
  { id: 'mophead floret on a pedicel', file: C, quote: '8,580 on a pedicel', written: 8580, heavy: HEAVY, measure: () => clampOf(MOP).floretTris, how: 'row MOPHEAD: THE MOPHEAD, budgetClamp.floretTris' },
  { id: 'coil cost corner', file: C, quote: 'Worst corner 120 x 12 turns x 120 mm: 552,688 export tris', written: 552688, measure: () => tris(/^STAMENS: 120 DISC x COILED x turns max/), how: 'row STAMENS: 120 DISC x COILED … the cost corner' },
  { id: 'coil cost corner, share of the cap', file: C, quote: '120 mm: 552,688 export tris (36.8%)', written: 36.8, measure: () => pct(tris(/^STAMENS: 120 DISC x COILED x turns max/)), how: 'that count / EXPORT_TRI_CAP' },
  { id: 'braid cost corner', file: C, quote: 'BRAIDED) is 552,688 export tris', written: 552688, measure: () => tris(/^BRAID: 120 DISC x turns max/), how: 'row BRAID: 120 DISC … the cost corner' },
  { id: 'braid cost corner, share of the cap', file: C, quote: '  (36.8%), reported before building', written: 36.8, measure: () => pct(tris(/^BRAID: 120 DISC x turns max/)), how: 'that count / EXPORT_TRI_CAP' },
  { id: 'sepal tiers budget corner, share of the cap', file: C, quote: '40 wings × 4 tiers × 120 mm stem reads 72.0 %', written: 72.0, heavy: HEAVY, measure: () => pct(wing(4)), how: 'the WING row at sepalTipShape 3.00, / EXPORT_TRI_CAP' },
  { id: 'sepal tiers, triangles a tier', file: C, quote: '(238,960 tris a tier)', written: 238960, heavy: HEAVY, measure: () => wing(4) - wing(3), how: 'that state at 4 tiers minus 3 tiers' },
  { id: 'simple leaf corner', file: C, quote: '(24 leaves, whorled x 8) is 99,946 for the bloom', written: 99946, measure: () => tris(/^LEAVES: whorled x 8 nodes/), how: 'row LEAVES: whorled x 8 nodes' },
  { id: 'simple leaf corner, share of the cap', file: C, quote: 'is 99,946 for the bloom, 6.66%', written: 6.66, measure: () => pct(tris(/^LEAVES: whorled x 8 nodes/)), how: 'that count / EXPORT_TRI_CAP' },
  { id: 'compound leaf corner', file: C, quote: 'the whorled-8 corner is 721,114 tris', written: 721114, measure: () => tris(/^COMPOUND: whorled x 8 nodes x leafletPairs 4/), how: 'row COMPOUND: whorled x 8 … the cost corner' },
  { id: 'compound leaf corner, share of the cap', file: C, quote: 'corner is 721,114 tris (48.1%)', written: 48.1, measure: () => pct(tris(/^COMPOUND: whorled x 8 nodes x leafletPairs 4/)), how: 'that count / EXPORT_TRI_CAP' },
  { id: 'lobed leaf corner', file: C, quote: 'the whorled-8 corner 192,874', written: 192874, measure: () => tris(/^LOBED: whorled x 8 nodes x arch 180/), how: 'row LOBED: whorled x 8 … the cost corner' },
  { id: 'lobed leaf corner, share of the cap', file: C, quote: 'corner 192,874 (12.9 %)', written: 12.9, measure: () => pct(tris(/^LOBED: whorled x 8 nodes x arch 180/)), how: 'that count / EXPORT_TRI_CAP' },
  { id: 'triangles a simple leaf', file: C, quote: '**2,548 -> 3,044', written: 3044, measure: () => leaf1({}), how: 'one leaf on a 70 mm stem minus the stem alone' },
  { id: 'triangles a compound leaf', file: C, quote: '(15,366). No frozen phase owed', written: 15366, measure: () => leaf1({ leafType: 'COMPOUND' }), how: 'one compound leaf minus the stem alone' },
  { id: 'triangles a lobed leaf', file: C, quote: '6,916 tris a leaf, the whorled-8 corner', written: 6916, measure: () => leaf1({ leafType: 'LOBED' }), how: 'one lobed leaf minus the stem alone' },
  { id: 'domed hub', file: C, quote: '(3,456 triangles at any rise above 0 against 192 flat', written: 3456, measure: () => tris({ headRise: 0.5 }) - tris({}) + 192, how: 'headRise 0.5 minus the default, plus the flat hub\'s 192' },
  { id: 'sphere hub', file: C, quote: 'apex fan at each pole — 6,720 triangles', written: 6720, measure: () => tris({ placement: 'CONTINUOUS', hubShape: 'SPHERE' }) - tris({ placement: 'CONTINUOUS' }) + 192, how: 'CONTINUOUS x SPHERE minus CONTINUOUS, plus 192' },
  { id: 'triangles a stamen', file: C, quote: '560 triangles per stamen today', written: 560, measure: () => tris({ stamenCount: 2 }) - tris({ stamenCount: 1 }), how: '2 stamens minus 1' },
  { id: 'triangles a six-lobed stamen', file: C, quote: '3,240 at six lobes on 24 sides', written: 3240, measure: () => tris({ stamenCount: 2, ...LOBES }) - tris({ stamenCount: 1, ...LOBES }), how: '2 minus 1 at 6 lumps x 12 points x roundedness 0' },
  { id: 'default raceme', file: C, quote: '96,468 → 96,562 on the default raceme', written: 96562, measure: () => tris(/^INFLO: the raceme \(5 nodes/), how: 'row INFLO: the raceme' },
  { id: 'INFLO: ALL MAX', file: C, quote: '(a 265 mm reach passes the rachis — 143,352 tris)', written: 143352, measure: () => tris(/^INFLO: ALL MAX/), how: 'row INFLO: ALL MAX' },
  { id: 'raceme budget corner, share of the cap', file: C, quote: '95.0% (**17.3% at TWO nodes', written: 17.3, measure: () => pct(tris(/^REACH INSET: THE BUDGET CORNER/)), how: 'row REACH INSET: THE BUDGET CORNER / EXPORT_TRI_CAP' },
  { id: 'NODE LAWS corner, share of the cap', file: C, quote: 'holds ONE node and EXPORTS at 10.1%', written: 10.1, measure: () => pct(tris(/^NODE LAWS: ALL MAX at 35 deg/)), how: 'row NODE LAWS: ALL MAX at 35 deg / EXPORT_TRI_CAP' },
  { id: 'four-petal full-lattice floret', file: C, quote: '4 petals x 3,062 + a 192 flat hub = **12,440', written: 12440, measure: () => tris({ petalCount: 4 }), how: 'DEFAULTS at 4 petals' },
  { id: 'full-lattice florets that fit the cap', file: C, quote: '**12,440 (120 fit 1.5 M)**', written: 120, measure: () => Math.floor(CAP / tris({ petalCount: 4 })), how: 'floor(EXPORT_TRI_CAP / 12,440)' },
  { id: 'texture cap row, 50 mm petal', file: 'docs/bloom-state-of-play-dec-2026.md', quote: '3 whorls on a 50 mm petal` | 1,970,596', written: 1970596, heavy: HEAVY, measure: () => tris(/^TEXTURE CAP: PEBBLE x 40 petals x 3 whorls on a 50 mm petal/), how: 'that row' },
  { id: 'texture cap row, the whole bloom', file: 'docs/bloom-state-of-play-dec-2026.md', quote: 'a 60 mm leaf on a 60 mm stem` | 1,899,024', written: 1899024, heavy: HEAVY, measure: () => tris(/^TEXTURE CAP: the WHOLE bloom/), how: 'that row' },
  { id: 'ALL MAX export refusal', file: C, quote: '`ALL MAX` refusal 3,334,106 tris', written: 3334106, measure: () => H.EXPORT_REFUSED_XFAIL['ALL MAX'].tris, how: 'EXPORT_REFUSED_XFAIL (XR1 holds it in CI; not built here)' },
  { id: 'texture-cap export refusal', file: C, quote: 're-records 1,873,730 → 1,873,538', written: 1873538, measure: () => Object.entries(H.EXPORT_REFUSED_XFAIL).find(([k]) => /^TEXTURE CAP/.test(k))[1].tris, how: 'EXPORT_REFUSED_XFAIL (XR1 holds it in CI; not built here)' },
  { id: 'ALL MAX census pairs', file: C, quote: 'census 78,222 / 34.0787', written: 78222, measure: () => H.SELF_INTERSECTION_XFAIL['ALL MAX'].pairs, how: 'SELF_INTERSECTION_XFAIL (bloom-allmax-census.yml holds it in CI; not censused here)' },

  /* ---- list sizes and counts ---- */
  { id: 'live matrix rows', file: C, quote: '(23 rows, 1,708)', written: 1708, measure: () => MATRIX.length, how: 'buildMatrix().length' },
  { id: 'newest frozen phase', file: C, quote: '`frozen/phase96` = the 1,685 rows at `0458880`', written: 96, measure: () => Math.max(...Object.keys(H.FROZEN_BASE_COMMITS).map((k) => +k.replace('phase', ''))), how: 'FROZEN_BASE_COMMITS' },
  { id: 'rows in the newest frozen phase', file: C, quote: '`frozen/phase96` = the 1,685 rows', written: 1685, measure: () => H.FROZEN_MATRICES.phase96().length, how: 'FROZEN_MATRICES.phase96()' },
  { id: 'frozen baselines the tag script pins', file: C, quote: '`tools/publish-frozen-tags.sh` pins all sixteen', written: 16, measure: () => Object.keys(H.FROZEN_BASE_COMMITS).length, how: 'FROZEN_BASE_COMMITS (the script reads it)' },
  { id: 'SELF_INTERSECTION_XFAIL entries', file: C, quote: '0 undeclared — 231 → 214', written: 214, measure: () => Object.keys(H.SELF_INTERSECTION_XFAIL).length, how: 'the exported map' },
  { id: 'EXPORT_REFUSED_XFAIL entries', file: C, quote: '`EXPORT_REFUSED_XFAIL` carries one entry, one row, one number', written: 1, measure: () => Object.keys(H.EXPORT_REFUSED_XFAIL).length, how: 'the exported map' },
  { id: 'INFLO_OVERTOP_XFAIL entries', file: C, quote: '`INFLO_OVERTOP_XFAIL` is EMPTY and kept', written: 0, measure: () => Object.keys(H.INFLO_OVERTOP_XFAIL).length, how: 'the exported map' },
  { id: 'I1_XFAIL entries', file: C, quote: 'against the 1.50 bar (1.4034 with the law ALONE moved), declared in', written: 1, measure: () => countKeys('tools/verify-bloom-infill.mjs', 'I1_XFAIL'), how: 'keys counted in tools/verify-bloom-infill.mjs' },
  { id: 'wall instrument SELF_XFAIL entries', file: C, quote: 'three PRE-EXISTING failures named INDIVIDUALLY in `SELF_XFAIL`', written: 3, measure: () => countKeys('tools/bloom-wall-thickness.mjs', 'SELF_XFAIL'), how: 'keys counted in tools/bloom-wall-thickness.mjs' },
  { id: 'TAG_PUSH_XFAIL entries', file: C, quote: '(EIGHT since F1.2 added `phase65` on Oct 13', written: 8, measure: () => (src('tools/publish-frozen-tags.sh').match(/^\s*\[phase\d+\]=/gm) || []).length, how: '[phaseN]= lines in tools/publish-frozen-tags.sh' },
  { id: 'panel gate routes', file: C, quote: 'with seven mutants (THIRTY-SEVEN routes)', written: 'THIRTY-SEVEN', measure: () => (src('tools/verify-bloom-panel.mjs').match(/ALL ([A-Z-]+) ROUTES, AND/) || [])[1], how: 'the negative control\'s banner in tools/verify-bloom-panel.mjs' },
  { id: 'export gate shards', file: C, quote: '**THE EXPORT GATE IS EIGHT SHARDS AND A VERDICT JOB', written: 8, measure: () => +(src('.github/workflows/bloom-export-watertight.yml').match(/SHARDS: (\d+)/) || [])[1], how: 'SHARDS in bloom-export-watertight.yml' },
  { id: 'connectedness gate shards', file: C, quote: '**EIGHT SHARDS SINCE PR 2', written: 8, measure: () => JSON.parse((src('.github/workflows/bloom-connectedness.yml').match(/shard: (\[[\d, ]+\])/) || [])[1]).length, how: 'the shard list in bloom-connectedness.yml' },
  { id: 'scopeable petal ids', file: C, quote: '`SCOPEABLE_IDS` is 33, and SO12', written: 33, measure: () => F.SCOPEABLE_IDS.length, how: 'bloom-file.js SCOPEABLE_IDS' },

  /* ---- the cap, floors, lattice constants ---- */
  { id: 'EXPORT_TRI_CAP', file: C, quote: '`EXPORT_TRI_CAP` = 2,000,000 (~100 MB binary STL', written: 2000000, measure: () => G.EXPORT_TRI_CAP, how: 'bloom-geometry.js' },
  { id: 'EXPORT_TRI_BUDGET is the same number', file: C, quote: '`EXPORT_TRI_BUDGET` is the same number', written: 2000000, measure: () => G.EXPORT_TRI_BUDGET, how: 'bloom-geometry.js' },
  { id: 'MIN_FEATURE_MM', file: C, quote: '`MIN_FEATURE_MM` 1.0 (a declared guess)', written: 1, measure: () => G.MIN_FEATURE_MM, how: 'bloom-geometry.js' },
  { id: 'STEM_MIN_WALL_MM', file: C, quote: '`STEM_MIN_WALL_MM` 1.5 (Eva,', written: 1.5, measure: () => G.STEM_MIN_WALL_MM, how: 'bloom-geometry.js' },
  { id: 'MAX_LAYERS', file: C, quote: '**DEPTH IS SIX, WITHOUT A CLAMP**', written: 6, measure: () => G.MAX_LAYERS, how: 'bloom-geometry.js' },
  { id: 'BLADE_ROWS', file: C, quote: '**NU IS 56 NOW, FIXED AND NOT DERIVED**', written: 56, measure: () => G.BLADE_ROWS, how: 'bloom-geometry.js' },
  { id: 'APEX_NU_ABOVE', file: C, quote: 'to `APEX_NU_ABOVE`', written: 112, measure: () => G.APEX_NU_ABOVE, how: 'bloom-geometry.js' },
  { id: 'LOBED_BLADE_ROWS', file: C, quote: '**`LOBED_BLADE_ROWS` 112 -> 130', written: 130, measure: () => G.LOBED_BLADE_ROWS, how: 'bloom-geometry.js' },
  { id: 'LEAF_ARC_ROWS', file: C, quote: '**`LEAF_ARC_ROWS` = 3**', written: 3, measure: () => G.LEAF_ARC_ROWS, how: 'bloom-geometry.js' },
  { id: 'RIM_BEAD_SEGMENTS', file: C, quote: '**THE BEAD IS FOUR SEGMENTS WITH ITS OWN AVERAGED NORMAL**', written: 4, measure: () => G.RIM_BEAD_SEGMENTS, how: 'bloom-geometry.js' },
  { id: 'apex face width', file: C, quote: '**WHAT SHIPS IS RED+ AT A 0.40 mm FACE', written: 0.4, measure: () => 2 * G.APEX_HALF_MM, how: '2 x APEX_HALF_MM' },
  { id: 'APEX_ARC_ROWS', file: C, quote: '`APEX_ARC_ROWS = 6`', written: 6, measure: () => G.APEX_ARC_ROWS, how: 'bloom-geometry.js' },
  { id: 'FOLD_CLAMP_MARGIN', file: C, quote: '**MARGIN 1.25, ARGUED FROM THE', written: 1.25, measure: () => G.FOLD_CLAMP_MARGIN, how: 'bloom-geometry.js' },
  { id: 'LADDER_MAX_GAP_FACTOR', file: C, quote: '**`LADDER_MAX_GAP_FACTOR = 1.4` IS TYPED', written: 1.4, measure: () => G.LADDER_MAX_GAP_FACTOR, how: 'bloom-geometry.js' },
  { id: 'LADDER_ARC_SHARE', file: C, quote: '**AND `LADDER_ARC_SHARE` = 0.70 IS A TRADE', written: 0.7, measure: () => G.LADDER_ARC_SHARE, how: 'bloom-geometry.js' },
  { id: 'TEXTURE_EDGE_CAP_MM', file: C, quote: '`TEXTURE_EDGE_CAP_MM` (0.5)', written: 0.5, measure: () => G.TEXTURE_EDGE_CAP_MM, how: 'bloom-geometry.js' },
  { id: 'STEM_NODE_JOINT_DIAMETERS', file: C, quote: 'THE NODE SWELLING IS A SHORT, TIGHT JOINT OF 1.25 STEM DIAMETERS', written: 1.25, measure: () => G.STEM_NODE_JOINT_DIAMETERS, how: 'bloom-geometry.js' },
  { id: 'INFILL_DROP_PASSES', file: C, quote: '`INFILL_DROP_PASSES = 2`', written: 2, measure: () => G.INFILL_DROP_PASSES, how: 'bloom-geometry.js' },
  { id: 'infill hole bar', file: C, quote: 'the hole bar stays 1.50', written: 1.5, measure: () => G.INFILL_HOLE_MM, how: 'INFILL_HOLE_MM' },
  { id: 'NOZZLE_MM', file: C, quote: 'max(1.00, 0.80) = 1.00 mm', written: 0.8, measure: () => 2 * G.NOZZLE_MM, how: '2 x NOZZLE_MM' },
  { id: 'BONE2_HY_SNAP_MM', file: C, quote: '`BONE2_HY_SNAP_MM` = 3 um', written: 0.003, measure: () => G.BONE2_HY_SNAP_MM, how: 'bloom-geometry.js' },

  /* ---- registry defaults and ranges ---- */
  { id: 'petalLength range', file: C, quote: '`petalLength` is 20–100 mm (default 35', written: '20..100 / 35', measure: () => `${range('petalLength')} / ${def('petalLength')}`, how: 'registry' },
  { id: 'petalWidth range', file: C, quote: '**`petalWidth` is 8–46 (RULED Oct 21, default 16 unmoved)**', written: '8..46 / 16', measure: () => `${range('petalWidth')} / ${def('petalWidth')}`, how: 'registry' },
  { id: 'petalTilt range', file: C, quote: '**`petalTilt` IS 0..120 NOW', written: '0..120 / 25', measure: () => `${range('petalTilt')} / ${def('petalTilt')}`, how: 'registry' },
  { id: 'petalTipShape range and default', file: C, quote: '`petalTipShape` (PETAL SHAPE, 0.60–3.00, step 0.05, **default', written: '0.6..3 / 1.7', measure: () => `${range('petalTipShape')} / ${def('petalTipShape')}`, how: 'registry' },
  { id: 'infill ruled defaults', file: C, quote: 'Density **20**, relaxation **5**, density law', written: '20 / 5 / 0.3 / 1.65', measure: () => ['infillDensity', 'infillRelax', 'infillLaw', 'infillAniso'].map(def).join(' / '), how: 'registry' },
  { id: 'infillRound default', file: C, quote: '0–1, **default 0.60**) OPENS each hole', written: 0.6, measure: () => def('infillRound'), how: 'registry' },
  { id: 'textureHeight range', file: C, quote: '`textureHeight` (0.4–1.5 mm PEAK-TO-VALLEY', written: '0.4..1.5', measure: () => range('textureHeight'), how: 'registry' },
  { id: 'textureSize range', file: C, quote: '(1.6–12 mm; four lattice edges is the floor)', written: '1.6..12', measure: () => range('textureSize'), how: 'registry' },
  { id: 'ribSpacing range and default', file: C, quote: '`ribSpacing` (1.6–8 mm, default 2.0)', written: '1.6..8 / 2', measure: () => `${range('ribSpacing')} / ${def('ribSpacing')}`, how: 'registry' },
  { id: 'ribHeight range and default', file: C, quote: '(0.30–2.50, default 0.30, UNVALIDATED', written: '0.3..2.5 / 0.3', measure: () => `${range('ribHeight')} / ${def('ribHeight')}`, how: 'registry' },
  { id: 'leafAngle default', file: C, quote: '`leafAngle` (**EVA RULED 35 DEG**)', written: 35, measure: () => def('leafAngle'), how: 'registry' },
  { id: 'leafArch range', file: C, quote: '`leafArch` (Leaves, −90..180°, step 5, default 0', written: '-90..180 / 0', measure: () => `${range('leafArch')} / ${def('leafArch')}`, how: 'registry' },
  { id: 'leafCup range and default', file: C, quote: '`leafCup` (−0.8..1.2, default `LEAF_CUP` 0.35)', written: '-0.8..1.2 / 0.35', measure: () => `${range('leafCup')} / ${def('leafCup')}`, how: 'registry' },
  { id: 'leafTipShape default', file: C, quote: '`leafTipShape` (Leaves, 0.60–3.00, default 1.30', written: '0.6..3 / 1.3', measure: () => `${range('leafTipShape')} / ${def('leafTipShape')}`, how: 'registry' },
  { id: 'leafDivergence range', file: C, quote: '`leafDivergence` (90–180°, default 180', written: '90..180 / 180', measure: () => `${range('leafDivergence')} / ${def('leafDivergence')}`, how: 'registry' },
  { id: 'lobed mum defaults', file: C, quote: '(sinus 0.55, shape 0.55, angle 22, tooth depth 0.22)', written: 0.22, measure: () => def('lobedToothDepth'), how: 'registry lobedToothDepth' },
  { id: 'lobedRound default', file: C, quote: '**`lobedRound` (0-0.5, default 0.12, RULED Oct 10)**', written: '0..0.5 / 0.12', measure: () => `${range('lobedRound')} / ${def('lobedRound')}`, how: 'registry' },
  { id: 'lobedToothCount default', file: C, quote: '`lobedToothCount` 3 -> 4, unclamped', written: 4, measure: () => def('lobedToothCount'), how: 'registry' },
  { id: 'stemCut default', file: C, quote: 'FLORIST / FLAT, default', written: 'FLORIST', measure: () => def('stemCut'), how: 'registry' },
  { id: 'hub join default', file: C, quote: '**RULED Oct 28 (2): CURVED 0.50 is the head\'s hub-to-stem default too**', written: 'CURVED / 0.5', measure: () => `${G.HUB_STYLE_DEFAULT} / ${G.HUB_SHAPE_AMOUNT_DEFAULT}`, how: 'HUB_STYLE_DEFAULT / HUB_SHAPE_AMOUNT_DEFAULT' },
  { id: 'sepalHeight default', file: C, quote: '`sepalHeight` (Sepals, 0–1, step 0.05, **default 0.75**', written: 0.75, measure: () => def('sepalHeight'), how: 'registry' },
  { id: 'sepalTiers range', file: C, quote: '`sepalTiers` (Sepals, 1–4, default 1', written: '1..4 / 1', measure: () => `${range('sepalTiers')} / ${def('sepalTiers')}`, how: 'registry' },
  { id: 'stamenSpread range', file: C, quote: '**`stamenSpread` is 0.60–6.00', written: '0.6..6', measure: () => range('stamenSpread'), how: 'registry' },
  { id: 'umbel defaults', file: C, quote: '`umbelFlorets` (2–12, default 6) and `umbelHead` (OFF / ON, default OFF)', written: '2..12 / 6 / OFF', measure: () => `${range('umbelFlorets')} / ${def('umbelFlorets')} / ${def('umbelHead')}`, how: 'registry' },
  { id: 'pedicel length ceiling', file: C, quote: 'THE PEDICEL\'S CEILING IS 250', written: 250, measure: () => G.PEDICEL_LENGTH_RANGE[1], how: 'PEDICEL_LENGTH_RANGE' },
  { id: 'varianceSpacing ceiling', file: C, quote: '`varianceSpacing` (0–0.9,', written: 0.9, measure: () => G.VARIANCE_SPACING_RANGE[1], how: 'VARIANCE_SPACING_RANGE' },
  { id: 'layer petal count range', file: C, quote: '**The range 3–40 is RULED**', written: '3..40', measure: () => G.LAYER_PETAL_COUNT_RANGE.join('..'), how: 'LAYER_PETAL_COUNT_RANGE' },
  { id: 'layer ring range', file: C, quote: 'The range 0.10-2.00 is **RULED (Eva, Dec 14)**', written: '0.1..2', measure: () => G.LAYER_RING_RANGE.join('..'), how: 'LAYER_RING_RANGE' },

  /* ---- notes inside the declared lists and gate headers ---- */
  { id: 'note: ALL MAX refusal, share of the cap', file: 'tools/bloom-harness.mjs', quote: '166.7%% of the 2,000,000 cap since BONE v2', written: 166.7, measure: () => pct(H.EXPORT_REFUSED_XFAIL['ALL MAX'].tris), how: 'the entry\'s own tris / EXPORT_TRI_CAP' },
  { id: 'comment: the export budget above EXPORT_REFUSED_XFAIL', file: 'tools/bloom-harness.mjs', quote: '`bloom.js` refuses to export above `EXPORT_TRI_BUDGET` (2,000,000 since', written: 2000000, measure: () => G.EXPORT_TRI_BUDGET, how: 'bloom-geometry.js' },
  { id: 'header: the export budget in the infill budget gate', file: 'tools/verify-bloom-infill-budget.mjs', quote: '`EXPORT_TRI_BUDGET` (2,000,000 since BONE v2; 1,500,000 when this was', written: 2000000, measure: () => G.EXPORT_TRI_BUDGET, how: 'bloom-geometry.js' },
];

/* ---------------- the run ---------------- */
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function notedNear(file, line, m) {             // a dated bracket note after the quote that carries the measured value
  const win = src(file).split('\n').slice(line - 1, line + 11).join('\n');
  const reps = typeof m === 'number' ? [String(m), m.toLocaleString('en-US'), m.toFixed(1)] : [String(m)];
  const notes = win.match(/\*\*\[(?:Oct|Nov|Dec) \d+[\s\S]*?\]\*\*/g) || [];
  return notes.some((n) => reps.some((r) => new RegExp(`(?<![\\d.,])${esc(r)}(?!\\d|[.,]\\d)`).test(n)));
}
const lineOf = (file, quote) => { const s = src(file); const i = s.indexOf(quote); return i < 0 ? null : s.slice(0, i).split('\n').length; };
const show = (v) => (typeof v === 'number' && Number.isInteger(v) && Math.abs(v) >= 10000 ? v.toLocaleString('en-US') : String(v));
const rowsOut = [];
for (const f of FIGURES) {
  if (ONLY && !ONLY.test(f.id)) continue;
  const line = lineOf(f.file, f.quote);
  let measured = null, verdict, err = null;
  if (line === null) verdict = 'NOT FOUND';
  else if (QUICK && f.heavy) verdict = 'SKIPPED';
  else {
    const t0 = performance.now();
    try { measured = f.measure(); } catch (e) { err = String(e.message || e).slice(0, 160); }
    if (err) verdict = 'ERROR';
    else if (measured === f.written) verdict = 'STILL TRUE';
    else if (notedNear(f.file, line, measured)) verdict = 'NOTED';
    else verdict = 'STALE';
    if (!MD) process.stderr.write(`  ${verdict.padEnd(10)} ${f.id} (${((performance.now() - t0) / 1000).toFixed(1)} s)\n`);
  }
  rowsOut.push({ ...f, line, measured, verdict, err });
}

const count = (v) => rowsOut.filter((r) => r.verdict === v).length;
if (MD) {
  console.log('| figure | where | written | measured | verdict | measured by |');
  console.log('|---|---|---|---|---|---|');
  for (const r of rowsOut) console.log(`| ${r.id} | \`${r.file}:${r.line ?? '?'}\` | ${show(r.written)} | ${r.err ? `error: ${r.err}` : r.measured === null ? '—' : show(r.measured)} | ${r.verdict} | ${r.how} |`);
} else {
  console.log(`\nbloom-written-figures — ${rowsOut.length} figures, EXPORT_TRI_CAP ${CAP.toLocaleString('en-US')}, Node ${process.version}\n`);
  for (const r of rowsOut) console.log(`${r.verdict.padEnd(10)} ${show(r.written).padStart(14)} ${(r.err ? 'error' : r.measured === null ? '-' : show(r.measured)).padStart(14)}  ${r.id}  [${r.file}:${r.line ?? '?'}]${r.err ? `  ${r.err}` : ''}`);
}
const summary = `STILL TRUE ${count('STILL TRUE')} · NOTED ${count('NOTED')} · STALE ${count('STALE')} · NOT FOUND ${count('NOT FOUND')} · ERROR ${count('ERROR')}${QUICK ? ` · SKIPPED ${count('SKIPPED')}` : ''}`;
console.log(`\n${summary}`);
process.exitCode = count('STALE') + count('NOT FOUND') + count('ERROR') ? 1 : 0;
