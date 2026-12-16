/* ===================================================================
   verify-bloom-frozen-bytes.mjs — EVERY FROZEN ROW'S EXPORT BYTES, AGAINST
   THE NEWEST FROZEN BASELINE, IN CI (#523).

     node tools/verify-bloom-frozen-bytes.mjs --plan
     node tools/verify-bloom-frozen-bytes.mjs --base <worktree> --shard k/n --census <file> [--only <re>]
     node tools/verify-bloom-frozen-bytes.mjs --merge <dir> --shards n [--jobs jobs.json --timeout-min M]
     node tools/verify-bloom-frozen-bytes.mjs --control

   WHY IT EXISTS. `bloom-frozen-matrices` deep-compares a frozen matrix's row
   DEFINITIONS against its base commit's buildMatrix() and has never compared a
   byte; the export and connectedness gates assert PROPERTIES of each row
   (watertight, one piece, the declared census magnitudes). So a change that
   moved an existing row's floats without breaking a property passed CI, and the
   only byte comparisons were a session's own local tools, run by hand. Three
   figures moved that way and were found two months later by a snapshot
   (docs/bloom-byte-gate-outcome.md): `ALL MAX`'s census (export-refused, so X1
   never reads it), `INFILL: x 40 x 3`'s and `UMBEL: SIZE CORNER`'s counts.

   WHAT IT COMPARES. The rows of the NEWEST registered frozen matrix (the
   highest phase in `FROZEN_BASE_COMMITS`; `--phase` overrides), each built in
   EXPORT mode on TWO trees in ONE process: a worktree of that phase's own base
   commit, and this tree. Each tree builds from ITS OWN registry defaults and
   its own `rowScopesForBuild`, the row's set coerced by that tree's control
   kinds, and both builds go through `buildBloomInto` with the gates' options
   (`below: null`, the row's capability, its scopes). The comparison is a
   sha256 over the builder's `positions` as IEEE doubles plus the triangle
   count — so a one-ULP move and a -0 that became +0 both differ. The STL file
   is those positions rounded to float32 (and normals derived from them), so a
   change to the file's bytes is a change here; the converse is not true and
   is not needed.

   WHY BOTH TREES ARE BUILT HERE AND NO DIGEST IS STORED. A stored per-row
   digest would be half the cost, and it would be a measurement taken under one
   Node on one machine compared against another: CI runs Node 20, sessions run
   Node 22, and this project has measured two V8s disagreeing in the last bit
   (session 38 §B10.7). Built side by side in one process, the base and the head
   share the engine, so a difference is the trees' and nothing else's — and
   there is nothing to regenerate when a declared change moves bytes.

   EXPORT-REFUSED ROWS ARE BUILT, BY CONSTRUCTION. The refusal is the PAGE's
   (bloom.js checks the export budget after the build); `buildBloomInto` in
   Node has no such check, so `ALL MAX` (3.3 M triangles) and the texture-cap
   refusal are built whole on both trees and compared like any other row. The
   census names them (`refused: true`, from `EXPORT_REFUSED_XFAIL`), and
   `--control` nudges `ALL MAX` by one ULP and requires the gate to name it.

   A ROW THAT MOVES MUST BE DECLARED — THE `--movers-predicate` CONVENTION.
   `FROZEN_BYTE_MOVERS` below is keyed by frozen phase. Each entry is the
   shape `verify-bloom-surface-bytes.mjs`'s `PREDICATE_MOVERS` has always had:
   a change's name, its reason, and a predicate on the row's coerced state
   (and the BASE tree's own builder record, so the prediction's owner is never
   the quantity under test) saying which rows it moves. The partition is held
   EXACTLY, both directions, over the union of a phase's entries: a row that
   moved and no entry predicts is an UNDECLARED MOVE; a row an entry predicts
   that held is a DECLARED MOVER THAT HELD (a predicate wider than the change
   is a claim nobody measured). An entry under any phase but the one being
   compared is STALE and fails — a new phase is a new baseline, and the
   declarations against the old one come out in the commit that registers it.
   An entry that predicts no row of the whole matrix is VACUOUS and fails at
   the merge.

   WHAT IT DOES NOT COVER, said here because a gate's header is where a label
   naming a computation nobody performed does the most harm:
     - LIVE MODE. Export only: the file is what ships. A change that moves the
       live build alone (the on-screen view) passes.
     - THE CAPTURED GRID (/plot's .glb) and every telemetry record. Positions
       only.
     - THE PAGE. bloom.js's own export path (the STL writer, the budget check)
       is not run; the builder's doubles are.
     - ROWS ADDED SINCE THE PHASE. Only the frozen rows are compared; the live
       matrix's newer blocks have no baseline until the next phase.
     - A ROW ALREADY DECLARED. Once an entry names a row as a mover, a second
       change that moves the same row again is not seen until the next phase
       resets the baseline. The declaration says "moves"; it does not say to
       what.
   =================================================================== */
import { pathToFileURL, fileURLToPath } from 'node:url';
import { flushAndExit } from './bloom-exit.mjs';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { shardOf, parseShard, matrixHash, reconcile, writeCensus, CENSUS_VERSION } from './bloom-export-shards.mjs';
import { jobClauses, headroomClauses, timingReport, readCensusDir } from './bloom-connectedness-shards.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/* ===================================================================
   THE DECLARATIONS. Keyed by frozen phase; empty means "no row of that
   phase may move". An entry:
     { change: 'short-name', pr: '#NNN', why: 'what moves and why',
       movers: (st, row, { built, tree }) => boolean }
   `st` is the row's state on the BASE tree, `built` the base tree's own
   builder record for the row (EXPORT), `tree` the base tree's modules.
   phase96 (0458880, the base of RIBS #547): RIBS's own byte partition
   (`verify-bloom-surface-bytes --movers-predicate ribs`, 0458880 -> 26ea97e)
   moved none of these rows — its 20 movers are all in block 87, appended
   after the freeze. The small-fix bundle (Dec 14) declares the second neck.
   =================================================================== */
/* THE SECOND NECK (the small-fix bundle, Dec 14; Eva's ruling of Oct 12): the
   tip-neck walk used to STOP at the first pair under the bar, so a deeper
   notch below it (the mum's 0.702, 67 % to the midrib) was kept. It no longer
   stops. A blade moves iff its BASE walk stopped and some untested pair below
   the stop, past the widest point, cuts past the bar. The base record never
   tested those pairs, so their fraction is restated from the base record
   itself: the period's relief times the cut profile (`lobeCutProfile`, the
   law's own) over the tooth base outline the rows draw (the lobed lamina, or
   the blade's base), the phase linear in ARC LENGTH along that outline in the
   planform (a chevron row is tilted: the margin point is (uL + h sin tau,
   h cos tau)), crest to crest one pitch. Measured against a real comparison of
   every phase96 row that builds a leaf (251): exactly the 45 movers, none
   held. No other change in the bundle moves a phase96 row (S5c's fillet
   opening, sub-visible fillet and the refined fraction: 0 of 251). */
function secondNeckBlade(q, G, st, plan) {
  const S = q.serration; if (!S || S.noRoom || !S.tipNeck) return false;
  const T = S.tipNeck, tested = T.tested || [];
  if (!tested.length || tested[tested.length - 1].neck) return false;   // the base walk never stopped: nothing below it was skipped
  const lowest = tested[tested.length - 1].sinusU;
  const us = q.rowU, hT = q.lobed ? q.lobed.rowHalfLobeMm : q.rowHalfBaseMm, hE = q.lobed ? q.lobed.rowHalfEnvMm : hT;
  if (!us || !hT) return false;
  let uPk = us[0], hm = -Infinity; for (let j = 0; j < us.length; j++) if (hE[j] > hm) { hm = hE[j]; uPk = us[j]; }
  const lin = (arr) => (u) => { const j = us.findIndex((x) => x >= u); if (j <= 0) return arr[Math.max(0, j)]; const t = (u - us[j - 1]) / (us[j] - us[j - 1]); return arr[j - 1] + t * (arr[j] - arr[j - 1]); };
  const hAt = lin(hT), tauAt = q.lobed && q.lobed.rowTauRad ? lin(q.lobed.rowTauRad) : () => 0;
  const Lmm = q.lobed ? q.lobed.lengthMm : (q.lengthMm || (plan ? (plan.nodeLengthsMm ? plan.nodeLengthsMm[q.nodeIndex || 0] : plan.lengthMm) : null));
  if (!(Lmm > 0)) throw new Error('second-neck: no blade length in the base record');
  const cs = Number(st.leafCrestShape), ns = Number(st.leafNotchShape);
  for (let k = 0; k < S.sinusU.length; k++) {
    const su = S.sinusU[k]; if (!(su > uPk) || !(su < lowest) || !(S.reliefMm[k] > 0)) continue;
    const a = S.crestU[k] === undefined ? 0 : S.crestU[k], b = S.crestU[k + 1] === undefined ? 1 : S.crestU[k + 1];
    const NI = 4096, arc = new Float64Array(NI + 1), hh = new Float64Array(NI + 1);
    let px = 0, py = 0;
    for (let i = 0; i <= NI; i++) {
      const u = a + ((b - a) * i) / NI, tu = tauAt(u);
      hh[i] = hAt(u);
      const x = u * Lmm + hh[i] * Math.sin(tu), y = hh[i] * Math.cos(tu);
      if (i) arc[i] = arc[i - 1] + Math.hypot(x - px, y - py);
      px = x; py = y;
    }
    for (let i = 0; i <= NI; i++) if (hh[i] > 0 && (S.reliefMm[k] * G.lobeCutProfile(arc[i] / arc[NI], cs, ns)) / hh[i] > T.bar) return true;
  }
  return false;
}
export const FROZEN_BYTE_MOVERS = Object.freeze({
  phase96: [
    { change: 'second-neck', pr: 'the small-fix bundle (item 6)',
      why: "the tip-neck walk no longer stops at a shallower notch, so a deeper notch below it past the bar is given up too (Eva's ruling of Oct 12) — 45 LOBED / toothed-leaf rows of phase96",
      movers: (st, row, { built, tree }) => {
        if (!built || !Array.isArray(built.leavesBuilt)) return false;
        const blades = []; for (const L of built.leavesBuilt) { if (L.leaflets) blades.push(...L.leaflets); else blades.push(L); }
        return blades.some((q) => secondNeckBlade(q, tree.G, st, built.leaf));
      } },
    /* THE RING FLOOR AND THE PUSH (Eva's rulings of Dec 14, the layer-ring PR):
       a ring a layer OWNS under the derived floor (1.6 mm: the larger of the
       foot's width floor and the floor of its inward overhang, on the smaller
       of the two modes' R0) is built AT the floor; and where an owned RING
       grew the hub, every other layer owning no ring moves out with the rim.
       Predicted from the BASE tree's own footRing() record: the base has
       neither law, so its `ownRing.built`, `hub.ringR0`, `hub.growth` and the
       built sheet are owners this change does not write. The floor and its
       1.6 mm are restated here. */
    { change: 'ring-floor-push', pr: 'the layer-ring PR (Dec 14-15)',
      why: "an owned ring under the derived floor builds at the floor, and an owned ring that grows the hub pushes the layers owning no ring out with the rim (Eva's rulings of Dec 14) — 6 block-85 rows of phase96",
      movers: (st, row, { built }) => {
        const fr = built && built.foot;
        if (!fr || !fr.hub || !Array.isArray(fr.rings)) return false;
        const rings = fr.rings;
        if (!rings.some((r) => r.ownRing)) return false;
        const R0 = fr.hub.ringR0, tBuilt = rings[0].thickness, tAsked = Number(st.sheetThickness);
        const floorR0 = tAsked < tBuilt ? R0 * Math.sqrt(tAsked / tBuilt) : R0;
        if (rings.some((r) => r.ownRing && r.ownRing.built * floorR0 < Math.max(1.6, 1.5))) return true;
        const g = fr.hub.growth;
        return !!(g && g.by === 'ring' && rings.some((r, k) => k !== g.layer && !r.ownRing));
      } },
    /* THE PUSH, FOLLOWED UP (Eva's rulings of Dec 16, the layer-ring follow-up
       PR): a layer that OWNS its ring is pushed with the rim too, and the
       grower keeps one ring floor (1.6 mm, as the floor's fraction of the live
       R0) outside the outermost pushed layer, moving out to it. Predicted from
       the BASE tree's own record (it has neither law): a hub grown by a RING,
       and either another layer owning a ring, or another layer whose base
       factor (`ringFactor`) pushed by the growth would stand within one floor
       of the grower. On phase96 every such row is also a `ring-floor-push`
       mover (the four rows where layer 1 lands on the grower's ring), so this
       adds no row to the moved set; it names why those rows move again. */
    { change: 'ring-push-owned-gap', pr: 'the layer-ring follow-up PR (Dec 16)',
      why: "an owned ring is pushed with a ring-grown hub too, and the grower keeps one ring floor outside the outermost pushed layer (Eva's rulings of Dec 16) — 4 block-85 rows of phase96",
      movers: (st, row, { built }) => {
        const fr = built && built.foot;
        if (!fr || !fr.hub || !Array.isArray(fr.rings)) return false;
        const g = fr.hub.growth;
        if (!(g && g.by === 'ring')) return false;
        const rings = fr.rings;
        if (rings.some((r, k) => k !== g.layer && r.ownRing)) return true;
        const R0 = fr.hub.ringR0, tBuilt = rings[0].thickness, tAsked = Number(st.sheetThickness);
        const floorR0 = tAsked < tBuilt ? R0 * Math.sqrt(tAsked / tBuilt) : R0;
        const floorF = Math.max(1.6, 1.5) / floorR0, shift = g.factor - 1;
        return rings.some((r, k) => k !== g.layer && r.ringFactor + shift > g.factor - floorF);
      } },
    /* THE GAP IS THE LAYERS' OWN SPACING (Eva's ruling of Dec 16 on the built
       sheet, superseding one ring floor): the grower stands outside the
       outermost pushed layer by the step that layer stands outside the next
       pushed layer in (one other layer: the two whorls' derived spacing),
       never under one ring floor. Predicted from the BASE tree's own record,
       which has none of the Dec 14 / Dec 16 laws: the floor, the push and the
       gap are RESTATED here on its `ringFactor`, `derivedRingFactor`,
       `hub.growth` and `hub.ringR0`. A row moves iff a ring grew the hub and
       the grower stands short of that gap once the others are pushed. On
       phase96 these are again the four `ring-push-owned-gap` rows, so the
       moved set is unchanged; this names why they move a third time. */
    { change: 'ring-gap-spacing', pr: 'the layer-ring spacing-gap PR (Dec 16)',
      why: "the grower keeps the layers' own spacing outside the outermost pushed layer, never under one ring floor (Eva's ruling of Dec 16 on the built sheet) — 4 block-85 rows of phase96",
      movers: (st, row, { built }) => {
        const fr = built && built.foot;
        if (!fr || !fr.hub || !Array.isArray(fr.rings)) return false;
        const g = fr.hub.growth;
        if (!(g && g.by === 'ring')) return false;
        const rings = fr.rings;
        const R0 = fr.hub.ringR0, tBuilt = rings[0].thickness, tAsked = Number(st.sheetThickness);
        const floorR0 = tAsked < tBuilt ? R0 * Math.sqrt(tAsked / tBuilt) : R0;
        const floorF = Math.max(1.6, 1.5) / floorR0, shift = g.factor - 1;
        const f = rings.map((r) => (r.ownRing && r.ringFactor < floorF ? floorF : r.ringFactor));
        const others = rings.map((r, k) => k).filter((k) => k !== g.layer).sort((a, b) => f[b] - f[a]);
        if (!others.length) return false;
        const outer = others[0];
        const step = others.length >= 2 ? f[outer] - f[others[1]] : Math.abs(rings[g.layer].derivedRingFactor - rings[outer].derivedRingFactor);
        return g.factor < f[outer] + shift + Math.max(step, floorF);
      } },
  ],
});

/* ---------------------------------------------------------------- */
const load = (dir, f) => import(pathToFileURL(path.join(dir, f)).href);
export async function loadTree(dir, { geometryDir = dir, harness = null } = {}) {
  const [G, R, H] = await Promise.all([load(geometryDir, 'bloom-geometry.js'), load(dir, 'bloom-registry.js'), harness ? Promise.resolve(harness) : load(dir, 'tools/bloom-harness.mjs')]);
  return { dir, G, R, H, kinds: new Map(R.CONTROLS.map((c) => [c.id, c])) };
}

/* The row's state on one tree: that tree's own DEFAULTS, the row's set coerced
   by that tree's control kinds. A control the tree does not have is an error,
   never a silent drop — the row cannot be built as declared. */
export function stateOf(row, tree) {
  const s = { ...tree.R.DEFAULTS };
  for (const w of row.set || []) {
    if (w.id === '@scopes') continue;
    const c = tree.kinds.get(w.id);
    if (!c) throw new Error(`no control "${w.id}" on this tree`);
    s[w.id] = c.kind === 'slider' ? Number(w.value) : c.kind === 'check' ? (w.value === true || w.value === 'true') : w.value;
  }
  return s;
}

/* THE DIGEST: sha256 over the positions as IEEE doubles, prefixed by the
   triangle count. One owner; `--control` calls this same function. */
export function digestOf(positions) {
  const h = crypto.createHash('sha256');
  h.update(`n=${positions.length};`);
  const CH = 1 << 20;
  for (let i = 0; i < positions.length; i += CH) h.update(new Uint8Array(Float64Array.from(positions.slice(i, i + CH)).buffer));
  return h.digest('hex');
}

/* One tree's EXPORT build of one row: { tris, digest, built } or { error }. */
export function buildRow(tree, row, { mutate = null } = {}) {
  try {
    const st = stateOf(row, tree);
    const acc = new tree.G.MeshBuilder({ exportMode: true });
    const built = tree.G.buildBloomInto(acc, st, { below: null, capability: row.capability ?? null, scopes: tree.H.rowScopesForBuild(row) });
    if (mutate) mutate(acc.positions);
    return { st, built, tris: acc.positions.length / 9, digest: digestOf(acc.positions) };
  } catch (e) {
    return { error: String((e && e.message) || e).slice(0, 300) };
  }
}

/* One row, both trees, plus which declared entries predict it. */
export function compareRow({ row, index, base, head, decls, refusedLabels, mutateHead = null }) {
  const t0 = performance.now();
  const B = buildRow(base, row), Hd = buildRow(head, row, { mutate: mutateHead });
  const declaredBy = [];
  if (!B.error) for (const d of decls) { try { if (d.movers(B.st, row, { built: B.built, tree: base })) declaredBy.push(d.change); } catch (e) { declaredBy.push(`${d.change}(threw: ${String(e.message || e).slice(0, 80)})`); } }
  const moved = !!(B.error || Hd.error) || B.digest !== Hd.digest;
  return {
    index, label: row.label, ms: Math.round(performance.now() - t0),
    refused: refusedLabels.has(row.label),
    base: B.error ? { error: B.error } : { tris: B.tris, digest: B.digest },
    head: Hd.error ? { error: Hd.error } : { tris: Hd.tris, digest: Hd.digest },
    moved, declaredBy,
  };
}

/* THE PARTITION, both directions. Returns findings; empty is the only pass. */
export function classify(records) {
  const bad = [];
  for (const r of records) {
    const what = r.base.error || r.head.error
      ? `could not be built (${r.base.error ? `base: ${r.base.error}` : ''}${r.head.error ? `head: ${r.head.error}` : ''})`
      : r.base.tris !== r.head.tris ? `${r.base.tris.toLocaleString()} -> ${r.head.tris.toLocaleString()} triangles` : `the same ${r.head.tris.toLocaleString()} triangles, different doubles`;
    const tag = `row ${r.index} "${r.label}"${r.refused ? ' [EXPORT-REFUSED]' : ''}`;
    if (r.moved && !r.declaredBy.length) bad.push(`UNDECLARED MOVE: ${tag}: ${what}. Declare the change in FROZEN_BYTE_MOVERS (a predicate on the row's state) or find what moved it.`);
    if (!r.moved && r.declaredBy.length) bad.push(`DECLARED MOVER HELD: ${tag}: predicted by ${r.declaredBy.join(', ')} and bit-identical — the declaration is wider than the change.`);
    for (const d of r.declaredBy) if (/\(threw:/.test(d)) bad.push(`DECLARATION THREW: ${tag}: ${d}`);
  }
  return bad;
}

/* Entries keyed to a phase other than the one compared are stale. */
export function staleDeclarations(phase, table = FROZEN_BYTE_MOVERS) {
  return Object.entries(table).filter(([p, list]) => p !== phase && list.length).map(([p, list]) => `STALE DECLARATION: ${list.length} entr${list.length === 1 ? 'y' : 'ies'} under ${p} (${list.map((d) => d.change).join(', ')}), but the gate compares against ${phase} — a new phase is a new baseline; remove them in the commit that registers it.`);
}

/* THE HEAD'S MODULES, digested: every census records which head it built, so
   a verdict over censuses taken on different heads is refused rather than
   merged. The files are the geometry's module graph and the harness (rows and
   scopes) — the inputs of every build here. */
export const HEAD_MODULES = ['bloom-geometry.js', 'bloom-registry.js', 'bloom-curve.js', 'bloom-file.js', 'tools/bloom-harness.mjs'];
export function modulesDigest(dir) {
  const h = crypto.createHash('sha256');
  for (const f of HEAD_MODULES) h.update(`${f}\0`).update(fs.readFileSync(path.join(dir, f)));
  return h.digest('hex');
}

export function newestPhase(H) {
  return Object.keys(H.FROZEN_BASE_COMMITS).sort((a, b) => Number(b.replace(/\D/g, '')) - Number(a.replace(/\D/g, '')))[0];
}

/* DRAIN, THEN EXIT (#220's pattern, the two STL gates'). Writes to a pipe are
   asynchronous and process.exit does not wait for them, so a gate that
   prints a long report and exits can lose its own verdict — which is what
   happened on #620's CI run. Exported so the control can exercise it. */
export { flushAndExit };   // tools/bloom-exit.mjs's, re-exported: the one helper for every bloom tool

/* ===================================================================
   CLI
   =================================================================== */
const IS_MAIN = !!process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (IS_MAIN) {
  const argv = process.argv.slice(2);
  const arg = (n) => { const i = argv.indexOf(n); return i < 0 ? null : argv[i + 1]; };
  const H = await load(ROOT, 'tools/bloom-harness.mjs');
  const PHASE = arg('--phase') || newestPhase(H);
  if (!H.FROZEN_MATRICES[PHASE] || !H.FROZEN_BASE_COMMITS[PHASE]) { console.error(`no frozen phase "${PHASE}" in the harness`); await flushAndExit(2); }
  const ROWS = H.FROZEN_MATRICES[PHASE]();
  const LABELS = ROWS.map((r) => r.label);
  const SHA = H.FROZEN_BASE_COMMITS[PHASE];
  const DECLS = FROZEN_BYTE_MOVERS[PHASE] || [];
  const REFUSED = new Set(Object.keys(H.EXPORT_REFUSED_XFAIL));
  const ONLY = arg('--only');

  if (argv.includes('--plan')) {
    console.log(`phase ${PHASE} · base ${SHA} · ${ROWS.length} rows · ${DECLS.length} declared change(s) · export-refused in it: ${LABELS.filter((l) => REFUSED.has(l)).join(', ') || 'none'}`);
    await flushAndExit(0);
  }

  if (argv.includes('--merge')) {
    const n = Number(arg('--shards'));
    const { files, censuses } = readCensusDir(arg('--merge'));
    const jobs = arg('--jobs') ? JSON.parse(fs.readFileSync(arg('--jobs'), 'utf8')) : null;
    const timeoutMin = arg('--timeout-min') ? Number(arg('--timeout-min')) : null;
    console.log(`FROZEN BYTE GATE — ${PHASE} (base ${SHA}), ${n} shard(s) over its ${ROWS.length} rows, ${files.length} census file(s)`);
    const coverage = reconcile(censuses, { n, labels: LABELS, only: ONLY });
    const ok = censuses.filter((c) => c && c.complete === true && c.shard);
    const bad = [...coverage.map((c) => `SHARD COVERAGE: ${c}`), ...jobClauses(jobs, n), ...headroomClauses(censuses, timeoutMin), ...staleDeclarations(PHASE)];
    const heads = new Set(ok.map((c) => c.headModules));
    if (heads.size > 1 || heads.has(undefined)) bad.push(`HEAD: the censuses were taken on ${heads.size} different head(s) (module digests ${[...heads].map((x) => String(x).slice(0, 12)).join(', ')}) — one verdict is over one tree`);
    else if (ok.length && [...heads][0] !== modulesDigest(ROOT)) bad.push(`HEAD: the censuses built a head whose modules digest ${String([...heads][0]).slice(0, 12)}, but this checkout's is ${modulesDigest(ROOT).slice(0, 12)}`);
    for (const c of ok) {
      if (c.phase !== PHASE) bad.push(`shard ${c.shard.k}/${c.shard.n}: compared ${c.phase}, the merge compares ${PHASE}`);
      if (!String(c.baseSha || '').startsWith(SHA)) bad.push(`shard ${c.shard.k}/${c.shard.n}: its base worktree is ${c.baseSha}, not ${SHA}`);
    }
    const recs = ok.flatMap((c) => c.results).sort((a, b) => a.index - b.index);
    bad.push(...classify(recs));
    for (const d of DECLS) if (!recs.some((r) => r.declaredBy.includes(d.change)) && !ONLY) bad.push(`VACUOUS DECLARATION: ${d.change} predicts no row of ${PHASE}`);
    const moved = recs.filter((r) => r.moved), refused = recs.filter((r) => r.refused);
    const tris = recs.reduce((s, r) => s + (r.head.tris || 0) + (r.base.tris || 0), 0);
    /* THE VERDICT AND ITS FINDINGS COME FIRST, the per-row timing table after
       them, and the verdict is repeated as the last line. On #620's own CI run
       the log stopped mid-line at row 772 of the timing table and the PASS line
       never printed: a bare process.exit after a large write to a pipe drops
       what is still buffered (#220). flushAndExit() drains first; printing the
       verdict before the 1,685-line table means even a cut log carries it. */
    for (const c of [...ok].sort((a, b) => a.shard.k - b.shard.k)) console.log(`  shard ${c.shard.k}/${c.shard.n}: ${c.results.length} rows · peak RSS ${c.maxRssMb ?? '?'} MB · ${(c.elapsedS / 60).toFixed(1)} min${timeoutMin ? ` (${(100 * c.elapsedS / 60 / timeoutMin).toFixed(0)}% of ${timeoutMin})` : ''}`);
    console.log(`SHARD JOBS: ${jobs == null ? 'NOT CHECKED — no --jobs list' : 'checked'} · HEADROOM: ${timeoutMin == null ? 'NOT CHECKED' : 'checked'}`);
    console.log(`\nrows compared  : ${recs.length} of ${ROWS.length}${ONLY ? ` (--only ${ONLY}: a SUBSET)` : ''}, both trees, EXPORT, sha256 over the positions as doubles`);
    console.log(`triangles built: ${tris.toLocaleString()} (base + head)`);
    console.log(`export-refused : ${refused.map((r) => `"${r.label}" ${r.moved ? 'MOVED' : 'held'}`).join(', ') || 'none in this phase'}`);
    console.log(`partition      : ${moved.length} moved (${moved.filter((r) => r.declaredBy.length).length} declared), ${recs.length - moved.length} held; ${DECLS.length} declared change(s) under ${PHASE}`);
    const verdict = bad.length
      ? `FAIL — ${bad.length} finding(s) over ${recs.length} rows of ${PHASE}.`
      : `PASS — every one of the ${recs.length} rows of ${PHASE} built bit-identical to its base, or moved as declared.`;
    if (bad.length) { console.log(`\n${verdict}`); for (const b of bad.slice(0, 60)) console.log('  ' + b); if (bad.length > 60) console.log(`  ... and ${bad.length - 60} more`); }
    else console.log(`\n${verdict}`);
    timingReport(ok.map((c) => ({ ...c, attempted: c.attempted })), { n, labels: LABELS, timeoutMin });
    console.log(`\nVERDICT (repeated): ${verdict}`);
    await flushAndExit(bad.length ? 1 : 0);
  }

  if (argv.includes('--control')) {
    await flushAndExit(await runControl({ H, ROWS, REFUSED }));
  }

  /* ---- one shard ---- */
  const BASE = arg('--base');
  const SH = parseShard(argv) || { k: 0, n: 1 };
  const CENSUS = arg('--census');
  if (!BASE || !fs.existsSync(path.join(BASE, 'bloom-geometry.js'))) { console.error('usage: --base <worktree of the phase\'s base commit> [--shard k/n] [--census file] [--only re]'); await flushAndExit(2); }
  let baseSha = null;
  try { baseSha = execFileSync('git', ['-C', BASE, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(); } catch (e) { /* reported below */ }
  if (!baseSha || !baseSha.startsWith(SHA)) { console.error(`--base ${BASE} is at ${baseSha}, but ${PHASE} was frozen at ${SHA} — the comparison would be against a different tree`); await flushAndExit(2); }
  let headSha = null; try { headSha = execFileSync('git', ['-C', ROOT, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(); } catch (e) { /* not a checkout */ }
  const [base, head] = [await loadTree(BASE), await loadTree(ROOT, { harness: H })];
  const want = ROWS.map((r, i) => i).filter((i) => shardOf(i, SH.n) === SH.k && (!ONLY || new RegExp(ONLY).test(LABELS[i])));
  console.log(`frozen bytes: ${PHASE} (base ${baseSha.slice(0, 10)}) against ${headSha ? headSha.slice(0, 10) : ROOT}, shard ${SH.k}/${SH.n}: ${want.length} of ${ROWS.length} rows, ${DECLS.length} declared change(s); ${process.version}`);
  const t0 = performance.now();
  const results = [], attempted = [];
  for (const i of want) {
    const rec = compareRow({ row: ROWS[i], index: i, base, head, decls: DECLS, refusedLabels: REFUSED });
    results.push(rec); attempted.push({ index: i, label: rec.label, ms: rec.ms });
    if (rec.moved || rec.refused || rec.ms > 20000) console.log(`  ${String(i).padStart(5)} ${rec.moved ? 'MOVED' : 'held '} ${String(rec.ms).padStart(7)} ms  ${(rec.head.tris ?? '?').toLocaleString()} tris  ${rec.label}${rec.refused ? '  [EXPORT-REFUSED, built in Node]' : ''}${rec.declaredBy.length ? `  (declared: ${rec.declaredBy.join(', ')})` : ''}`);
  }
  const elapsedS = (performance.now() - t0) / 1000;
  const findings = [...classify(results), ...staleDeclarations(PHASE)];
  if (!results.length) findings.push('VACUOUS: this shard compared no row');
  if (CENSUS) writeCensus(CENSUS, { shard: SH, matrix: { count: LABELS.length, hash: matrixHash(LABELS) }, only: ONLY || null, phase: PHASE, baseSha, headSha, headModules: modulesDigest(ROOT), maxRssMb: Math.round(process.resourceUsage().maxRSS / 1024), node: process.version, attempted, results, refused: [], validity: [], elapsedS });
  const tris = results.reduce((s, r) => s + (r.head.tris || 0), 0);
  console.log(`shard ${SH.k}/${SH.n}: ${results.length} rows, ${tris.toLocaleString()} head triangles, ${results.filter((r) => r.moved).length} moved, ${(elapsedS / 60).toFixed(1)} min, peak RSS ${Math.round(process.resourceUsage().maxRSS / 1024)} MB`);
  if (findings.length) { console.log(`FAIL — ${findings.length} finding(s):`); for (const f of findings.slice(0, 40)) console.log('  ' + f); await flushAndExit(1); }
  console.log('PASS (this shard)');
  await flushAndExit(0);
}

/* ===================================================================
   THE NEGATIVE CONTROL — every leg drives the SHIPPED compareRow /
   classify / digestOf, and needs no worktree: the "base" is this tree and
   the "head" is this tree nudged, or a COPY of its geometry with one edit.
     L1  one ULP on one vertex of one small row is an UNDECLARED MOVE.
     L2  a geometry edit that moves a known set of rows (every built style's
         stigma lobes, 2^-20 wider) is caught on exactly that set, and every
         other row holds.
     L3  the same edit with a declaration whose predicate is that set PASSES;
         a declaration one row wider fails as a DECLARED MOVER THAT HELD.
     L4  an EXPORT-REFUSED row (ALL MAX, built whole in Node) nudged by one
         ULP is caught and named as refused.
     L5  a declaration under a phase other than the one compared is STALE.
     L6  a census missing one row fails the coverage reconciliation.
     L7  THE VERDICT SURVIVES A SLOW PIPE. Eight synthetic complete censuses
         of the whole phase (every row held; then one row moved and
         undeclared) are merged by this very file in a child process whose
         stdout is a pipe nobody reads for two seconds — the shape of a CI
         log. A PASS run must still print its PASS line and exit 0; a FAIL
         run must print its finding and FAIL line and exit 1. Before the
         drain, both runs stopped at line ~731 with no verdict (measured).
   =================================================================== */
export async function runControl({ H, ROWS, REFUSED }) {
  const fails = [], say = (m) => console.log(m);
  const here = await loadTree(ROOT, { harness: H });
  const bump = (positions, k) => { const f = new Float64Array([positions[k]]); const u = new BigInt64Array(f.buffer); u[0] += 1n; positions[k] = f[0]; };   // the next double in magnitude: one ULP
  const want = (cond, msg) => { if (!cond) fails.push(msg); say(`  ${cond ? 'ok  ' : 'FAIL'} ${msg}`); };

  /* L1 */
  const r0 = ROWS.findIndex((r) => r.label.startsWith('DEFAULT'));
  const a = compareRow({ row: ROWS[r0], index: r0, base: here, head: here, decls: [], refusedLabels: REFUSED });
  want(!a.moved && classify([a]).length === 0, `L1a the same tree twice holds (${a.head.tris} tris, ${a.ms} ms) — the control's floor`);
  const b = compareRow({ row: ROWS[r0], index: r0, base: here, head: here, decls: [], refusedLabels: REFUSED, mutateHead: (p) => bump(p, 1234) });
  const fb = classify([b]);
  want(b.moved && fb.length === 1 && fb[0].startsWith('UNDECLARED MOVE'), `L1b one ULP on one coordinate of "${ROWS[r0].label}" is an UNDECLARED MOVE (${fb.length} finding)`);

  /* L2/L3: a mutated copy of the geometry. */
  const src = fs.readFileSync(path.join(ROOT, 'bloom-geometry.js'), 'utf8');
  const find = 'a = G.lobe.diameter / 2, Lc = G.lobe.length - 2 * a;';
  if (src.split(find).length !== 2) { fails.push('L2 anchor does not match exactly once in bloom-geometry.js — the control is disarmed'); say('  FAIL L2 anchor'); }
  else {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'frozen-bytes-mutant-'));
    fs.writeFileSync(path.join(dir, 'bloom-geometry.js'), src.replace(find, 'a = G.lobe.diameter / 2 * (1 + 2 ** -20), Lc = G.lobe.length - 2 * a;'));
    for (const imp of [...src.matchAll(/from '\.\/([^']+)'/g)].map((m) => m[1])) fs.copyFileSync(path.join(ROOT, imp), path.join(dir, imp));
    fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
    const mut = await loadTree(ROOT, { geometryDir: dir, harness: H });
    const styled = ROWS.map((r, i) => i).filter((i) => (ROWS[i].set || []).some((w) => w.id === 'gynoecium' && w.value === 'STYLE'));
    const sample = [...styled.slice(0, 3), r0, r0 + 1, r0 + 2];
    const recs = sample.map((i) => compareRow({ row: ROWS[i], index: i, base: here, head: mut, decls: [], refusedLabels: REFUSED }));
    const builtStyle = (st, row, { built }) => !!(built && built.styles && built.styles.length);
    const predicted = recs.filter((r, j) => { const B = buildRow(here, ROWS[sample[j]]); return builtStyle(B.st, ROWS[sample[j]], { built: B.built }); }).length;
    const und = classify(recs);
    want(predicted >= 1 && und.length === predicted && und.every((f) => f.startsWith('UNDECLARED MOVE')), `L2 the stigma edit, undeclared: ${und.length} UNDECLARED MOVE finding(s) over ${sample.length} rows, on exactly the ${predicted} that build a style`);
    const decl = [{ change: 'control-stigma', movers: builtStyle }];
    const recs2 = sample.map((i) => compareRow({ row: ROWS[i], index: i, base: here, head: mut, decls: decl, refusedLabels: REFUSED }));
    want(classify(recs2).length === 0, `L3a the same edit DECLARED by its predicate passes (${classify(recs2).length} findings)`);
    const wide = [{ change: 'control-too-wide', movers: (st, row, ctx) => builtStyle(st, row, ctx) || row.label === ROWS[r0].label }];
    const recs3 = sample.map((i) => compareRow({ row: ROWS[i], index: i, base: here, head: mut, decls: wide, refusedLabels: REFUSED }));
    const f3 = classify(recs3);
    want(f3.length === 1 && f3[0].startsWith('DECLARED MOVER HELD'), `L3b a declaration one row wider than the change fails as a DECLARED MOVER THAT HELD (${f3.length} finding)`);
  }

  /* L4 */
  const am = ROWS.findIndex((r) => r.label === 'ALL MAX');
  if (am < 0 || !REFUSED.has('ALL MAX')) { fails.push('L4: ALL MAX is not an export-refused row of this phase — choose the control row again'); say('  FAIL L4 no row'); }
  else {
    const c = compareRow({ row: ROWS[am], index: am, base: here, head: here, decls: [], refusedLabels: REFUSED, mutateHead: (p) => bump(p, p.length - 1) });
    const fc = classify([c]);
    want(c.refused && c.moved && fc.length === 1 && /UNDECLARED MOVE: .*\[EXPORT-REFUSED\]/.test(fc[0]), `L4 one ULP on the last coordinate of EXPORT-REFUSED "ALL MAX" (${c.head.tris?.toLocaleString()} tris, built whole in Node, ${c.ms} ms) is caught and named refused`);
  }

  /* L5 */
  const st = staleDeclarations('phase96', { phase96: [], phase95: [{ change: 'old', movers: () => true }] });
  want(st.length === 1 && st[0].startsWith('STALE DECLARATION'), 'L5 an entry under an older phase is STALE');

  /* L6 */
  const labels = ROWS.map((r) => r.label);
  const census = (k, n, drop) => ({ version: CENSUS_VERSION, complete: true, shard: { k, n }, matrix: { count: labels.length, hash: matrixHash(labels) }, only: null,
    attempted: labels.map((l, i) => ({ index: i, label: l })).filter((x) => shardOf(x.index, n) === k && x.index !== drop), results: [], refused: [] });
  want(reconcile([census(0, 2, -1), census(1, 2, -1)], { n: 2, labels }).length === 0, 'L6a two complete synthetic censuses reconcile clean');
  want(reconcile([census(0, 2, 6), census(1, 2, -1)], { n: 2, labels }).length > 0, 'L6b a census missing one row fails the coverage reconciliation');
  want(reconcile([census(0, 2, -1)], { n: 2, labels }).length > 0, 'L6c a missing shard fails the coverage reconciliation');

  /* L7 */
  {
    const { matrixHash: mh, writeCensus: wc, shardOf: so } = await import('./bloom-export-shards.mjs');
    const PHASE = newestPhase(H), SHA = H.FROZEN_BASE_COMMITS[PHASE], md = modulesDigest(ROOT);
    const self = fileURLToPath(import.meta.url);
    /* each change declared under the phase compared gets ONE synthetic row that
       moved under its declaration (rows 10, 11, ...): a declaration no row carries
       is VACUOUS and would fail the PASSING merge for a reason that is not the pipe */
    const declared = new Map((FROZEN_BYTE_MOVERS[PHASE] || []).map((d, j) => [10 + j, d.change]));
    for (const fail of [false, true]) {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'frozen-bytes-pipe-'));
      for (let k = 0; k < 8; k++) {
        const results = labels.map((l, i) => i).filter((i) => so(i, 8) === k).map((i) => ({ index: i, label: labels[i], ms: 1000 + i, refused: false,
          base: { tris: 100, digest: 'a' }, head: { tris: 100, digest: fail && i === 7 ? 'b' : declared.has(i) ? 'c' : 'a' }, moved: (fail && i === 7) || declared.has(i), declaredBy: declared.has(i) ? [declared.get(i)] : [] }));
        wc(path.join(dir, `census-${k}.json`), { shard: { k, n: 8 }, matrix: { count: labels.length, hash: mh(labels) }, only: null, phase: PHASE, baseSha: SHA, headSha: 'synthetic',
          headModules: md, maxRssMb: 1, node: process.version, attempted: results.map((r) => ({ index: r.index, label: r.label, ms: r.ms })), results, refused: [], validity: [], elapsedS: 60 });
      }
      let out = '', code = 0;
      try { out = execFileSync('bash', ['-c', `set -o pipefail; node "${self}" --merge "${dir}" --shards 8 2>/dev/null | (sleep 2; cat)`], { encoding: 'utf8', maxBuffer: 1 << 26 }); }
      catch (e) { out = e.stdout || ''; code = e.status; }
      const lines = out.trimEnd().split('\n'), last = lines[lines.length - 1] || '';
      const want7 = fail ? /^VERDICT \(repeated\): FAIL/ : /^VERDICT \(repeated\): PASS/;
      const finding = out.includes('UNDECLARED MOVE: row 7 ');
      want(want7.test(last) && code === (fail ? 1 : 0) && (fail ? finding : !finding), `L7${fail ? 'b' : 'a'} a ${fail ? 'FAILING' : 'PASSING'} merge through a slow pipe: ${lines.length} lines, exit ${code}, last line "${last.slice(0, 60)}"${fail ? `, finding ${finding ? 'printed' : 'LOST'}` : ''}`);
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  say(fails.length ? `\nCONTROL FAILED — ${fails.length} leg(s) did not behave` : '\nCONTROL PASS — every leg fired where it must and held where it must');
  return fails.length ? 1 : 0;
}
