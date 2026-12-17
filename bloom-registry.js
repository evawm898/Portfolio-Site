/* ===================================================================
   bloom-registry.js — SINGLE SOURCE OF TRUTH for the Parametric Bloom control
   panel, from the very first control.

   One row per control: id / section / kind / range / default / label / fmt /
   tier / visibleWhen — and, on exactly one row today, `cap`. `fmt(v, ui,
   shown)` receives the control's value, the whole state snapshot, and (since
   session 23) the SHOWN build's record — `{ mode, androecium, gynoecium }`,
   footRing()'s own descriptors — for the one read-out that must print an
   OWNER'S number rather than a slider's: the stamen spread's cap. `cap(shown)`
   on a row names where that number lives so the app can draw it on the
   slider; the app evaluates both, and neither re-derives anything.
   bloom.js GENERATES the panel DOM from this array and
   derives inputs, readUI, DEFAULTS, reset, labels and listeners from the same
   rows. The panel's GROUPING is registry data too — `section` on each control
   plus the SECTIONS array below (identity, order, first-load openness); see
   that block for why membership sits on the control and never in a list of
   ids here, and for why a section is not a role.
   There is deliberately NO hand-written control markup anywhere: the flower
   keeps its markup in flower.html and needs a sync gate (verify-registry-sync)
   to police drift between two representations; here the second representation
   does not exist, so the drift cannot. (What that leaves unproven — that the
   app actually RENDERS and REACTS to these rows — is a different property, and
   it is checked through the real UI by tools/shot-bloom.mjs and the gates'
   read-back assertions, never assumed from this file being correct.)

   Charter: docs/bloom-charter.md. Procedures: the flower-project skill.

   THE IMPORTS, and why a file that once had exactly one now has two, on the
   same rule both times. `placement`'s read-out prints the golden angle in
   degrees, and 137.51 is a number with an owner (GOLDEN_ANGLE in
   bloom-geometry.js, written as pi*(3 - sqrt(5)) so the constant IS its
   definition). `fanSpacing`'s max is the SAME number as the arc-limit
   ceiling the geometry already clamps the step to (FAN_ARC_LIMIT_DEG, 170) —
   restating either as a literal here would be a second owner of a number,
   which is this project's most repeated defect; importing them cannot
   drift. bloom-geometry.js imports nothing at all, so no cycle is possible
   in either direction.
   =================================================================== */
import { UMBEL_FLORET_RANGE, UMBEL_HEAD_VALUES, UMBEL_DEPTH_VALUES, UMBEL_RAY_RANGE, UMBEL_RAY_LENGTH_RANGE } from './bloom-geometry.js';
import { LAYER_RING_RANGE, LAYER_RING_STEP, LAYER_PETAL_COUNT_RANGE } from './bloom-geometry.js';
import { INFLORESCENCE_TYPES, FLORET_NODE_RANGE, FLORET_PETAL_RANGE, FLORET_SCALE_RANGE,
  PEDICEL_LENGTH_RANGE, PEDICEL_ANGLE_RANGE, PEDICEL_GRADIENT_RANGE, PEDICEL_CORYMB_VALUES } from './bloom-geometry.js';
import { INFILL_DENSITY_RANGE, INFILL_DENSITY_DEFAULT, INFILL_HOLE_MM, INFILL_WALL_MM, INFILL_DENSITY_SWEEP,
  INFILL_RELAX_RANGE, INFILL_RELAX_DEFAULT, INFILL_LAW_RANGE, INFILL_LAW_STEP, INFILL_LAW_DEFAULT,
  INFILL_ANISO_RANGE, INFILL_ANISO_STEP, INFILL_ANISO_DEFAULT, INFILL_BASE_RANGE, INFILL_BASE_STEP, INFILL_BASE_DEFAULT,
  INFILL_ROUND_RANGE, INFILL_ROUND_STEP, INFILL_ROUND_DEFAULT } from './bloom-geometry.js';
import { BONE_PORE_RANGE, BONE_PORE_STEP, BONE_PORE_DEFAULT, BONE_PORE_FLOOR_MM, BONE_DENSITY_RANGE, BONE_DENSITY_STEP, BONE_DENSITY_DEFAULT, BONE_RATIO_RANGE, BONE_RATIO_STEP, BONE_RATIO_DEFAULT,
  BONE_COVERAGE_RANGE, BONE_COVERAGE_STEP, BONE_COVERAGE_DEFAULT, BONE_CURVATURE_RANGE, BONE_CURVATURE_STEP, BONE_CURVATURE_DEFAULT, TEXTURE_TYPES_HIDDEN, bonePoreReadsMm } from './bloom-geometry.js';
import { RIB_LAWS, RIB_LAW_DEFAULT, RIB_HEIGHT_RANGE, RIB_HEIGHT_STEP, RIB_HEIGHT_DEFAULT, RIB_HEIGHT_HELP, RIB_SPACING_RANGE, RIB_SPACING_STEP, RIB_SPACING_DEFAULT, RIB_REF_RADIUS_MM, RIB_EXCLUDED_ORGANS, ribSchedule } from './bloom-geometry.js';
import { TEXTURE_TYPES, TEXTURE_HEIGHT_RANGE, TEXTURE_HEIGHT_STEP, TEXTURE_HEIGHT_DEFAULT, TEXTURE_SIZE_RANGE, TEXTURE_SIZE_STEP, TEXTURE_SIZE_DEFAULT, TEXTURE_EDGE_MM, TEXTURE_LATTICE_BAR, TEXTURE_HEIGHT_HELP } from './bloom-geometry.js';
import { STAMEN_LENGTH_RANGE, STAMEN_LENGTH_VARIANCE_RANGE, STAMEN_COIL_RADIUS_RANGE, STAMEN_COIL_TURNS_RANGE, STAMEN_COIL_RADIUS_DEFAULT, STAMEN_COIL_TURNS_DEFAULT } from './bloom-geometry.js';
import { SEPAL_COUNT_RANGE, SEPAL_SCALE_RANGE, SEPAL_SCALE_DEFAULT, SEPAL_PHASE_RANGE, SEPAL_PHASE_DEFAULT, SEPAL_ANGLE_RANGE, SEPAL_ANGLE_STEP, SEPAL_ANGLE_DEFAULT, SEPAL_FOOT_BREADTH_RANGE, SEPAL_FOOT_BREADTH_DEFAULT, SEPAL_HEIGHT_RANGE, SEPAL_HEIGHT_DEFAULT, SEPAL_TWINS, SEPAL_TWIN_BOUNDS, sepalOutlineWidthScale, SEPAL_LENGTH_RANGE, SEPAL_WIDTH_RANGE, SEPAL_TIER_RANGE, SEPAL_TIER_DEFAULT } from './bloom-geometry.js';
import { BUCKLE_AMP_RANGE, BUCKLE_FREQ_RANGE, BUCKLE_ENV_RANGE, BUCKLE_ENV_DEFAULT, BUCKLE_FREQ_DEFAULT,
         APEX_SWEEP_RANGE,
         GOLDEN_ANGLE, FAN_ARC_LIMIT_DEG, petalGroupCount, CURL_START_MIN,
         ANTHER_DIAMETER_FACTOR, ANTHER_LENGTH_FACTOR, TIP_LOBES, TIP_PINCH_DEFAULT, TIP_ROUNDEDNESS,
         STIGMA_LOBES, STIGMA_LOBE_SPREAD_DEG, TIP_PREFIXES,
         TIP_SIZE_RANGE, TIP_ELONGATION_RANGE, TIP_LOBES_RANGE, TIP_PINCH_RANGE, TIP_ROUNDEDNESS_RANGE,
         TIP_LUMPS_RANGE, TIP_SPREAD_DEG_RANGE, TIP_MIN_RADIUS_MM,
         LOBE_COUNT_RANGE, LOBE_DEPTH_RANGE, LOBE_COVERAGE_RANGE, LOBE_SHAPE_RANGE, LOBE_SHAPE_STEP,
         LOBE_COUNT_DEFAULT, LOBE_COVERAGE_DEFAULT, LOBE_SHAPE_DEFAULT, LOBE_SAMPLES_PER_LOBE,
         STEM_LENGTH_RANGE, STEM_DIAMETER_RANGE, STEM_MIN_WALL_MM, stemBoreRadius, STEM_NODE_SWELLING_RANGE, STEM_NODE_KINK_RANGE, STEM_NODE_SWELL, STEM_NODE_SLOPE, STEM_CUT_VALUES, STEM_CUT_DEG,
         HUB_STYLES, HUB_STYLE_DEFAULT, UMBEL_SWELL_PER_AMOUNT, HUB_SHAPE_AMOUNT_RANGE, HUB_SHAPE_AMOUNT_DEFAULT, HUB_LENGTH_RANGE,
         TIP_END_RANGE, FRINGE_COUNT_RANGE, FRINGE_DEPTH_RANGE, FRINGE_DEPTH_DEFAULT,
         LEAF_LENGTH_RANGE, LEAF_WIDTH_RANGE, LEAF_ANGLE_RANGE, LEAF_ANGLE_DEFAULT, LEAF_TIP_SHAPE, LEAF_TIP_SHAPE_RANGE,
         LEAF_NODE_RANGE, LEAF_TOOTH_RANGE, LEAF_PHYLLOTAXY, LEAF_DIVERGENCE_RANGE, LEAF_DIVERGENCE_DEFAULT,
         LEAF_ARCH_RANGE, LEAF_ARCH_STEP, LEAF_CUP, LEAF_CUP_RANGE } from './bloom-geometry.js';
/* WHERE THE NODES GO AND LEAF SIZE ALONG THE STEM (Bloom P1) — every range and
   default IMPORTED, never restated: the run's defaults ARE the old law's
   `LEAF_NODE_TOP` / `LEAF_NODE_BOTTOM`. */
import { LEAF_NODE_TOP, LEAF_NODE_BOTTOM, LEAF_NODE_START_RANGE, LEAF_NODE_END_RANGE, LEAF_NODE_SPACING_RANGE,
         LEAF_NODE_SPACING_GAIN, LEAF_SIZE_TAPER_RANGE } from './bloom-geometry.js';
/* THE COMPOUND LEAF (leaf/stem build S3) — its type values and every range
   and default IMPORTED (Q6), never restated: the geometry's
   `compoundLeafLayout` is the one owner of what each value means. */
import { LEAF_TYPES, LEAFLET_PAIRS_RANGE, LEAFLET_PAIRS_DEFAULT, LEAFLET_FIRST_RANGE, LEAFLET_FIRST_DEFAULT,
         LEAFLET_LAST_RANGE, LEAFLET_LAST_DEFAULT, LEAFLET_ANGLE_RANGE, LEAFLET_ANGLE_DEFAULT, LEAFLET_LENGTH_RANGE,
         LEAFLET_LENGTH_DEFAULT, LEAFLET_WIDTH_DEFAULT, LEAFLET_BASAL_RANGE, LEAFLET_BASAL_DEFAULT,
         LEAFLET_TERMINAL_LENGTH_DEFAULT, LEAFLET_TERMINAL_WIDTH_DEFAULT, LEAFLET_STALK_RANGE, LEAFLET_STALK_DEFAULT,
         LEAFLET_TERMINAL_STALK_RANGE, LEAFLET_TERMINAL_STALK_DEFAULT,
         LEAFLET_TOOTH_DEPTH_DEFAULT, LEAFLET_TIP_SHAPE_DEFAULT, compoundLeafLayout } from './bloom-geometry.js';
/* THE LOBED LEAF (leaf/stem build S4) — the chevron's ranges and defaults,
   IMPORTED (Q6): `lobedChevronLaw` is the one owner of what each value means. */
import { LOBED_PER_SIDE_RANGE, LOBED_PER_SIDE_DEFAULT, LOBED_FROM_RANGE, LOBED_FROM_DEFAULT, LOBED_TO_RANGE, LOBED_TO_DEFAULT,
         LOBED_SINUS_RANGE, LOBED_SINUS_DEFAULT, LOBED_SHAPE_RANGE, LOBED_SHAPE_DEFAULT, LOBED_ANGLE_RANGE, LOBED_ANGLE_DEFAULT,
         LOBED_EASE_RANGE, LOBED_EASE_DEFAULT, LOBED_WIDTH_DEFAULT, LOBED_TOOTH_DEPTH_DEFAULT,
         LOBED_ROUND_RANGE, LOBED_ROUND_DEFAULT, LOBED_TOOTH_PER_LOBE_RANGE, LOBED_TOOTH_PER_LOBE_DEFAULT } from './bloom-geometry.js';
import { LEAF_WIDTH_DEFAULT, LEAF_TOOTH_DEPTH_DEFAULT, LEAF_TOOTH_COUNT_DEFAULT } from './bloom-geometry.js';
import { LEAF_CURVE_TWINS, leafOutlineWidthScale, leafletOutlineWidthScale } from './bloom-geometry.js';
import { VARIANCE_SIZE_RANGE, VARIANCE_FREQUENCY_RANGE, VARIANCE_PHASE_RANGE, VARIANCE_FORM_RANGE, VARIANCE_SPACING_RANGE, NODE_VARIANCE_RANGE } from './bloom-geometry.js';
import { petalRootTaper, ROOT_TAPER_REF_MM } from './bloom-geometry.js';
import { TUBE_HEIGHT_RANGE, TUBE_HEIGHT_DEFAULT, TUBE_BLEND_RANGE, TUBE_BLEND_DEFAULT, TUBE_K_MAX, tubeSnap, MAX_LAYERS as TUBE_MAX_LAYERS } from './bloom-geometry.js';
import { SCOPE_TOGGLE_VALUES, SCOPE_LAYER_PLACEMENTS, mirrorFor } from './bloom-geometry.js';
/* THE CURVE KIND (the curve-editor session, Oct 14) — its value shape, its
   shape rule and its equality are bloom-curve.js's, the one owner every reader
   of a curve value imports (the panel, the design file, F3's and F6's
   geometry). bloom-curve.js imports nothing, so no cycle is possible. */
import { cloneCurve, curveEquals, curveSpecProblems } from './bloom-curve.js';
import { CURL_MODES, SPINE_CURVE_SPEC, SPINE_CURVE_DEFAULT, spineCurveRefusal, spineCurveLaw, spineCurveFloorRadiusMm } from './bloom-geometry.js';
import { OUTLINE_MODES, OUTLINE_CURVE_SPEC, OUTLINE_CURVE_DEFAULT, OUTLINE_WIDTH_REF_MM, outlineCurveRefusal, outlineCurvePlan, outlineWidthScale } from './bloom-geometry.js';

/* THE CONTROL KINDS, ONE LIST. A row's `kind` must be one of these (checked
   at module load by verifySections), and every reader that branches on a
   kind — coerceValue / valuesEqual here, makeInput in bloom.js, the design
   file's FIELD_KINDS — must have an arm for each; the design-file gate holds
   FIELD_KINDS to this list (F0), so a fourth kind cannot be added to the
   registry without the file learning to read it. 'curve' is the third: a
   point editor whose value is `{ mode, points[, right] }` (bloom-curve.js).
   NO LIVE CONTROL IS A CURVE YET — the kind ships with its widget and its
   gate route ahead of its first consumer (F3, the spine). */
export const CONTROL_KINDS = Object.freeze(['slider', 'choice', 'curve']);

/* ===================================================================
   THE TIP INSTANCES (session 30, Eva's Q7 — seven descriptors authored ONCE
   and instanced TWICE, so the anther's and the stigma's cannot drift). This
   table is WHAT VARIES between the two tips and nothing else: the id prefix
   (the geometry's `tipDescriptor()` reads the state through the same prefix,
   so a third entry here with no third owner there throws at build), the
   section it renders in and that section's parent, the presence predicate
   the seven are gated on, the words the read-outs use, WHERE in the shown
   build's record the owner's numbers live, and the two defaults that make a
   trifid a trifid — the count and the aim. Everything ELSE about a tip
   control — kind, bounds, step, label, tier, role, the read-out's shape and
   the shared defaults — is TIP_DESCRIPTORS below, stated once. The panel
   gate holds the two instances to one spec on exactly that partition
   (`defaults` is the per-instance field, and only for Lumps and Spread). */
export const TIP_INSTANCES = Object.freeze([
  { prefix: 'anther', section: 'antherTip', sectionLabel: 'Anther', parent: 'androecium',
    present: 'androeciumPresent', outlineLive: 'antherOutlineLive',
    part: 'androecium', record: 'anther', rod: 'the filament', tip: 'the anther', line: 'ANTHER',
    defaults: { Lumps: 1, Spread: 0 } },
  { prefix: 'stigma', section: 'stigmaTip', sectionLabel: 'Stigma', parent: 'gynoecium',
    present: 'gynoeciumPresent', outlineLive: 'stigmaOutlineLive',
    part: 'gynoecium', record: 'lobe', rod: 'the style', tip: 'each stigma lobe', line: 'STIGMA',
    defaults: { Lumps: STIGMA_LOBES, Spread: STIGMA_LOBE_SPREAD_DEG } },
]);
if (TIP_INSTANCES.map((t) => t.prefix).join() !== TIP_PREFIXES.join()) {
  throw new Error(`the registry instances the tip as [${TIP_INSTANCES.map((t) => t.prefix)}] and the geometry's tipDescriptor() knows [${TIP_PREFIXES}] — the two lists must be one`);
}

/* RETIRED_IDS — names that may never be used again.

   Structurally present from day one and FIRST USED in session 20 (phase 2,
   B1): when a control is deleted its VALUE stops mattering and its NAME
   starts, because saved designs and shared links carry old keys indefinitely
   and a reclaimed name silently feeds a stale value into a control that means
   something else. The reservation is a structure with a check behind it, not
   a sentence: verifySections() below FAILS MODULE LOAD if a retired id
   collides with a live control id, a live option value, a DEFAULTS key or a
   section id, and tools/verify-bloom-panel.mjs's retirement route fails CI if
   one is still referenced as an identifier in executable bloom source (the
   flower's verify-registry-sync.mjs set, ported; string literals are exempt
   — the frozen matrices name retired ids as ROW DATA and must, since they
   are proved deep-equal to their base commits).

   EACH ENTRY: the id, the SESSION it retired in, and one line on why. The
   flower keys `retiredAt` to the SCHEMA VERSION whose migration deletes the
   key; the bloom had no persisting feature when this was written, so
   `schema: null` says so explicitly rather than borrowing a number that
   would mean something else. THE FIRST FEATURE THAT PERSISTS A DESIGN OWES
   every entry here a migration that DELETES the key — the flower's
   migrateDesign() preserves unknown keys verbatim on re-save, so without the
   delete a retired value rides along forever under the very mechanism meant
   to protect forward compatibility.
   THAT FEATURE EXISTS NOW — the DESIGN FILE (bloom-file.js, Oct 13) — AND THE
   DELETE IS DISCHARGED BY CONSTRUCTION RATHER THAN BY A MIGRATION PER ENTRY:
   its save writes exactly the live CONTROLS and its reader REPORTS and DROPS
   every key it does not know (a retired id with an exact `migrateTo` lands on
   its replacements; one without is told and not applied), so no retired key
   can ever be carried into a re-save. `schema` therefore stays null — the
   file's version lives in bloom-file.js (`VERSION`) and is not this number.

   THE OPTION VALUES `DOME`, `DISC`, `RING` ARE NOT RESERVED, on the flower's
   own precedent for `reliefMode`'s values: they were only ever meaningful as
   values OF `centerStyle`, and reserving them would burn three common words.
   The corona that RING stood in for is a phase-2 group of its own and will
   carry its own ids (charter, session 20). Never remove an entry.

   AN ENTRY MAY CARRY AN EXACT `migrateTo` (leaf/stem build S1, the first that
   does): the LIVE controls the retired value is copied into, verbatim, which
   reproduce it to the byte; `migrateControls()` below is the ONE owner of
   applying it. DATA, NOT A FUNCTION, on the predicates' own ground (an
   introspectable declaration a gate can read and a page can be handed — the
   panel gate serialises this list into the browser, and a closure does not
   cross). It exists only where the replacement is exact — a split of one
   control into parts that keep its law term for term, so the value copies —
   and an entry without it stays a refusal: a frozen row naming `centerStyle`
   must keep failing loudly on a tree with no centre rig, never be quietly
   stripped into a state that draws something else. `verifySections()` refuses
   a `migrateTo` that names anything but live controls. The first feature that persists a
   design applies `migrateControls()` on load; until then its consumers are the
   harness's `applyConfig` (a frozen row replayed on this tree) and the node
   split's byte gate, which is where its exactness is measured rather than
   claimed (`tools/verify-bloom-node-split-bytes.mjs`). */
export const RETIRED_IDS = [
  { id: 'centerStyle', retiredAt: 20, schema: null, why: 'The A/B centre rig (NONE / DOME / DISC / RING, DISC the shipping default since Aug 31). Retired whole on Eva\'s ruling (Sep 5, phase 2 B1): the centre is the reproductive parts and nothing else; DISC and DOME were placeholders doing two jobs that belong elsewhere (a surface is HEAD\'s, covering the junction is the junction\'s and never a control), and RING was torusInto with a bore slider standing in for a corona, which is a flared collar between petals and stamens and does not grow out of a torus. Single-valued once its three styles went, so the control and its section went with them.' },
  { id: 'centerSize', retiredAt: 20, schema: null, why: 'The centre\'s outer radius as a fraction of the foot ring, shared by all three styles. Retired with centerStyle; the androecium\'s radial extent is its own control with its own derivation (Phase A Q1/Q5 rulings) and must not inherit this name.' },
  { id: 'centerRise', retiredAt: 20, schema: null, why: 'DOME\'s rise. Retired with the DOME style. NOT to be confused with headRise (the HEAD section\'s cap), which is live and is the surface the retired ornament was standing in for.' },
  { id: 'centerDish', retiredAt: 20, schema: null, why: 'DISC\'s paraboloid depression. Retired with the DISC style, which was the shipping default — 509 of 527 matrix rows moved (the predeclared partition in docs/bloom-session-20-outcome.md).' },
  { id: 'centerBore', retiredAt: 20, schema: null, why: 'RING\'s bore fraction. Retired with the RING style; a real corona (held, not retired — charter session 20) gets its own group and ids.' },
  { id: 'antherSharpness', retiredAt: 31, schema: null, why: 'The anther outline law\'s EXPONENT carried directly (0.25..8, default 1.00). Retired on Eva\'s ruling (session 31): 2.00 was a singular point of the law — the circle for every roundedness, so roundedness and the point count were inert there, and three sessions met it in three instruments — and the control ran backwards from its label (8 was the bulge, 0.25 the star). Replaced by antherPinch, which carries k with s = 2 / (1 + k); the singular value sits one step below its minimum. A stored 8 or 0.25 under this name means a different shape under the new one, so the name may never come back.' },
  { id: 'stigmaSharpness', retiredAt: 31, schema: null, why: 'The stigma lobe\'s exponent, instanced from the same descriptor as antherSharpness and retired with it for the same reason (session 31). Replaced by stigmaPinch.' },
  { id: 'petalTipBreadth', retiredAt: 32, schema: null, why: 'The TIP_PLATEAU term\'s amplitude (0..0.6, default 0) — a linear ramp from the widest point to this fraction of the max half-width, combined by `max` with the core. Retired on Eva\'s `blunt` ruling (session 32) because the way it reached outside the exponent family was a defect rather than a shape: `max`-ing a RISING ramp against a FALLING core puts a waist in the blade and widens it back out to the tip (measured: 0 of 3,795 taper pairs show a rise-after-a-fall above the peak at breadth 0, 3,795 of 3,795 at every breadth above it), left a C0 corner up to 16.4 deg at the crossing, jumped the live terminal 0.150 -> 0.800 mm on its first step off zero, and had 10 of 60 steps of untold dead travel at the default petal width (20 of 60 at width 8) because the plateau sat under TIP_HALF_MM. Replaced by petalTipEnd, which is the CAP\'s terminal half-width: same quantity, a monotone law, no waist, no corner, no dead zone. A stored 0.30 under this name is a waisted spatulate blade and under the new one is a clean truncate, so the name may never come back.' },
  { id: 'allTipBreadth', retiredAt: 32, schema: null, why: 'The whole-whorl delta on petalTipBreadth, retired with its base (session 32). Not replaced — no role can differentiate an apex that has no control.' },
  { id: 'innerTipBreadth', retiredAt: 32, schema: null, why: 'The inner-whorl delta on petalTipBreadth, retired with its base (session 32). Not replaced, with its base.' },
  { id: 'labellumTipBreadth', retiredAt: 32, schema: null, why: 'The labellum\'s delta on petalTipBreadth, retired with its base (session 32). Not replaced, with its base.' },
  { id: 'lobeTipShape', retiredAt: 41, schema: null, why: 'The lobe cut profile\'s single exponent (0.50..2.00, default 1.00): the cut was ((1 - cos 2 pi f)/2)^q = sin(pi f)^{2q}, so q was the crest\'s local power halved and the NOTCH was parabolic at every value of it. Retired on Eva\'s ruling (session 41) because one control cannot carry the two quantities her model names separately: the expansion about the sinus is 1 - q pi^2 e^2 + O(e^4) for EVERY exponent, so the notch\'s included angle was 180 degrees across the whole range and beyond it — an identity of the law (session 40, §1), not a range that could be widened. What q did buy at the notch was a RADIUS, and it tightened at the same end of the control that flattened the crest, so the two features moved in opposition and "both acute" (a serrate margin) was unreachable anywhere in (0, infinity). Replaced by lobeCrestShape and lobeNotchShape, each the LOCAL POWER of the cut at its own feature, independent by construction. A stored 0.50 under this name is a pointed crest over a round sinus and under either new name is a cusp, so the name may never come back.' },
  { id: 'stemNodeProminence', retiredAt: 54, session: 'leaf/stem build S1 (numbered by the frozen phase it registers; sessions stopped carrying numbers after 43)', schema: null,
    migrateTo: ['stemNodeSwelling', 'stemNodeKink'],
    why: 'The stem node\'s ONE control (0..1, default 0), driving the Gaussian swelling (0.6 x prominence over 3.27 stem radii) AND the kink (atan(0.13 x prominence)) together — #299\'s ruling "the swelling and the kink as one control". Retired on Eva\'s ruling (Oct 6, leaf/stem build S1), which superseded #299: the carnation\'s node is a swelling with no kink and the rose\'s a few degrees of zig-zag with almost no swelling, and one control can draw neither. Replaced by stemNodeSwelling and stemNodeKink, each the same 0..1 scale and the same law term. The id could NOT be kept as either half: a stored 0.48 under this name drew a swelling AND a kink, and read as the swelling alone it would silently drop the kink — so the name is retired and the value MIGRATES into both, which reproduces the old look to the byte (measured over every stored control set, both modes).' },
  /* THE ROLE RETIREMENT (Q3.4) — forty-seven ids, every one carried or dropped by
     `migrateRoles` below (`migrateBy` names it; `migrateTo` cannot express a delta
     on a set of petals the arrangement names — see that function's header). */
  { id: 'allCurl', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "The whole-whorl DELTA on Spine curl at one whorl (role ALL, the first rows of the retired ROLE_OVERRIDES). Retired on Eva's ruling Q3.4 (Oct 12): the slot roles, the per-petal groups and the ALL / INNER deltas retire into parameter scoping. At one whorl 'all petals' IS the whole bloom, so the value migrates INTO THE GLOBAL (Spine curl + delta, clamped and on the slider's step) through migrateRoles." },
  { id: 'allCup', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "The whole-whorl DELTA on Cup at one whorl (role ALL, the first rows of the retired ROLE_OVERRIDES). Retired on Eva's ruling Q3.4 (Oct 12): the slot roles, the per-petal groups and the ALL / INNER deltas retire into parameter scoping. At one whorl 'all petals' IS the whole bloom, so the value migrates INTO THE GLOBAL (Cup + delta, clamped and on the slider's step) through migrateRoles." },
  { id: 'innerCurl', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "The inner whorls' DELTA on Spine curl (role INNER, session A). Retired on Eva's ruling Q3.4 (Oct 12). Migrates through migrateRoles: on RADIAL and on a layered SPIRAL (Eva's ruling, Oct 16: a spiral's turns are layer scopes) to Per-layer values with one layer entry per inner layer, the offset landing on the old composed value (the entry carries no size or tilt, so the Shrink and Tilt step ramps still place those whorls); on a FAN to one petal entry per inner mirror pair." },
  { id: 'innerCup', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "The inner whorls' DELTA on Cup (role INNER, session A). Retired on Eva's ruling Q3.4 (Oct 12). Migrates through migrateRoles: on RADIAL and on a layered SPIRAL (Eva's ruling, Oct 16: a spiral's turns are layer scopes) to Per-layer values with one layer entry per inner layer, the offset landing on the old composed value (the entry carries no size or tilt, so the Shrink and Tilt step ramps still place those whorls); on a FAN to one petal entry per inner mirror pair." },
  { id: 'labellumSize', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "The RADIAL labellum's size multiplier (length and width together) (slot role LABELLUM, session B — the orchid). Retired on Eva's rulings Q3.4 (Oct 12) and of Oct 14: the RADIAL labellum and hood are DROPPED, not migrated — a radial orchid is no longer reachable and per-petal values are FAN only. migrateRoles drops it and says so; a stored value under this name must never be read again." },
  { id: 'labellumTilt', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "The RADIAL labellum's tilt delta (slot role LABELLUM, session B — the orchid). Retired on Eva's rulings Q3.4 (Oct 12) and of Oct 14: the RADIAL labellum and hood are DROPPED, not migrated — a radial orchid is no longer reachable and per-petal values are FAN only. migrateRoles drops it and says so; a stored value under this name must never be read again." },
  { id: 'labellumCup', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "The RADIAL labellum's cup delta (slot role LABELLUM, session B — the orchid). Retired on Eva's rulings Q3.4 (Oct 12) and of Oct 14: the RADIAL labellum and hood are DROPPED, not migrated — a radial orchid is no longer reachable and per-petal values are FAN only. migrateRoles drops it and says so; a stored value under this name must never be read again." },
  { id: 'labellumCurl', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "The RADIAL labellum's spine-curl delta (slot role LABELLUM, session B — the orchid). Retired on Eva's rulings Q3.4 (Oct 12) and of Oct 14: the RADIAL labellum and hood are DROPPED, not migrated — a radial orchid is no longer reachable and per-petal values are FAN only. migrateRoles drops it and says so; a stored value under this name must never be read again." },
  { id: 'hoodSize', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "The RADIAL hood's size multiplier (length and width together) (slot role HOOD, session B). Retired with the labellum on Eva's rulings Q3.4 and of Oct 14: dropped, not migrated (a radial orchid is no longer reachable)." },
  { id: 'hoodTilt', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "The RADIAL hood's tilt delta (slot role HOOD, session B). Retired with the labellum on Eva's rulings Q3.4 and of Oct 14: dropped, not migrated (a radial orchid is no longer reachable)." },
  { id: 'hoodCup', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "The RADIAL hood's cup delta (slot role HOOD, session B). Retired with the labellum on Eva's rulings Q3.4 and of Oct 14: dropped, not migrated (a radial orchid is no longer reachable)." },
  { id: 'petal1Size', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 1's size multiplier (length and width together) (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 1 (canonical slot 0), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal1* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal1Tilt', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 1's tilt delta (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 1 (canonical slot 0), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal1* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal1Cup', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 1's cup delta (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 1 (canonical slot 0), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal1* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal1Curl', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 1's spine-curl delta (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 1 (canonical slot 0), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal1* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal2Size', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 2's size multiplier (length and width together) (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 2 (canonical slot 1), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal2* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal2Tilt', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 2's tilt delta (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 2 (canonical slot 1), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal2* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal2Cup', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 2's cup delta (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 2 (canonical slot 1), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal2* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal2Curl', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 2's spine-curl delta (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 2 (canonical slot 1), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal2* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal3Size', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 3's size multiplier (length and width together) (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 3 (canonical slot 2), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal3* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal3Tilt', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 3's tilt delta (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 3 (canonical slot 2), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal3* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal3Cup', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 3's cup delta (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 3 (canonical slot 2), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal3* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal3Curl', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 3's spine-curl delta (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 3 (canonical slot 2), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal3* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal4Size', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 4's size multiplier (length and width together) (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 4 (canonical slot 3), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal4* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal4Tilt', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 4's tilt delta (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 4 (canonical slot 3), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal4* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal4Cup', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 4's cup delta (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 4 (canonical slot 3), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal4* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal4Curl', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 4's spine-curl delta (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 4 (canonical slot 3), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal4* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal5Size', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 5's size multiplier (length and width together) (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 5 (canonical slot 4), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal5* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal5Tilt', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 5's tilt delta (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 5 (canonical slot 4), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal5* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal5Cup', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 5's cup delta (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 5 (canonical slot 4), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal5* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal5Curl', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 5's spine-curl delta (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 5 (canonical slot 4), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal5* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal6Size', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 6's size multiplier (length and width together) (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 6 (canonical slot 5), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal6* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal6Tilt', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 6's tilt delta (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 6 (canonical slot 5), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal6* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal6Cup', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 6's cup delta (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 6 (canonical slot 5), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal6* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal6Curl', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 6's spine-curl delta (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 6 (canonical slot 5), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal6* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal7Size', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 7's size multiplier (length and width together) (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 7 (canonical slot 6), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal7* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal7Tilt', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 7's tilt delta (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 7 (canonical slot 6), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal7* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal7Cup', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 7's cup delta (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 7 (canonical slot 6), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal7* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal7Curl', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 7's spine-curl delta (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 7 (canonical slot 6), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal7* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal8Size', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 8's size multiplier (length and width together) (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 8 (canonical slot 7), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal8* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal8Tilt', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 8's tilt delta (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 8 (canonical slot 7), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal8* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal8Cup', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 8's cup delta (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 8 (canonical slot 7), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal8* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal8Curl', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 8's spine-curl delta (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 8 (canonical slot 7), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal8* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal9Size', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 9's size multiplier (length and width together) (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 9 (canonical slot 8), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal9* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal9Tilt', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 9's tilt delta (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 9 (canonical slot 8), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal9* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal9Cup', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 9's cup delta (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 9 (canonical slot 8), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal9* names a FAN position and nothing else, so the name may never come back." },
  { id: 'petal9Curl', retiredAt: 70, session: 'the role retirement (Q3.4; numbered by the frozen phase it registers)', schema: null, migrateBy: 'migrateRoles',
    why: "Fan group 9's spine-curl delta (the per-petal groups, session 11). Retired on Eva's ruling Q3.4 (Oct 12): migrates through migrateRoles to Per-petal values — one petal entry per layer on mirror pair 9 (canonical slot 8), the pair one scope (Q3.7); a size multiplier becomes an offset global x (mul - 1) that lands on the old double at the global it was migrated at. A stored petal9* names a FAN position and nothing else, so the name may never come back." },
];

/* migrateControls / migrateSet — THE ONE OWNER of replaying a control set
   stored before a retirement (see RETIRED_IDS' `migrateTo`). Applies ONLY the
   entries that carry an exact `migrateTo`; every other retired id is left in
   place so the consumer refuses it as it always did. A set that names a
   retired id AND one of its replacements is refused outright — no set stored
   before the retirement can carry both, so it is a set somebody edited by
   hand, and guessing which value wins is the silent partial restore this
   project's file formats are built against. Pure; never mutates its input. */
const MIGRATING = () => RETIRED_IDS.filter((r) => Array.isArray(r.migrateTo));
const migratedFrom = (r, v) => Object.fromEntries(r.migrateTo.map((k) => [k, v]));
export function migrateControls(state, report = null) {
  if (!state || typeof state !== 'object') return state;
  let out = state;
  for (const r of MIGRATING()) {
    if (!Object.prototype.hasOwnProperty.call(out, r.id)) continue;
    const add = migratedFrom(r, out[r.id]);
    for (const k of Object.keys(add)) if (Object.prototype.hasOwnProperty.call(out, k)) throw new Error(`migrateControls: the set names the retired "${r.id}" AND its replacement "${k}" — no set stored before the retirement carries both`);
    const next = {};
    for (const [k, v] of Object.entries(out)) { if (k === r.id) Object.assign(next, add); else next[k] = v; }
    out = next;
  }
  /* THE ROLE IDS (Q3.4) — computed, not copied; `state` must be a WHOLE stored
     state, since the migration reads the arrangement. The scope entries it
     carries come back through `report.scopes`, its notes through
     `report.notes`. */
  const roles = migrateRoles(out);
  if (report) { report.scopes = roles.scopes; report.notes = roles.notes; }
  return roles.state;
}
export function migrateSet(set, report = null, defaults = DEFAULTS) {
  if (!Array.isArray(set)) return set;
  let out = set;
  for (const r of MIGRATING()) {
    const at = out.findIndex((w) => w && w.id === r.id);
    if (at < 0) continue;
    const add = migratedFrom(r, out[at].value);
    for (const k of Object.keys(add)) if (out.some((w) => w && w.id === k)) throw new Error(`migrateSet: the set names the retired "${r.id}" AND its replacement "${k}" — no set stored before the retirement carries both`);
    out = [...out.slice(0, at), ...Object.entries(add).map(([id, value]) => ({ id, value })), ...out.slice(at + 1)];
  }
  /* THE ROLE IDS (Q3.4): a stored SET is a delta over DEFAULTS, so the
     migration reads the whole state it stands for; what it changes (a folded
     global, a scope toggle) comes back as set entries, and the entries it
     carries as ONE `@scopes` entry, merged into any the set already holds. */
  if (!out.some((w) => w && RETIRED_ROLE_IDS.includes(w.id))) return out;
  const whole = { ...defaults };
  for (const w of out) if (w && w.id !== SCOPES_SET_ID) whole[w.id] = w.value;
  const roles = migrateRoles(whole);
  let next = out.filter((w) => !(w && RETIRED_ROLE_IDS.includes(w.id)));
  for (const k of Object.keys(roles.state)) {
    if (Object.is(roles.state[k], whole[k])) continue;
    const at = next.findIndex((w) => w && w.id === k);
    if (at >= 0) next[at] = { id: k, value: roles.state[k] }; else next.push({ id: k, value: roles.state[k] });
  }
  if (roles.scopes) {
    const had = scopesOfSet(next);
    const merged = had
      ? { layers: [...(had.layers || []), ...roles.scopes.layers], petals: [...(had.petals || []), ...roles.scopes.petals], tiers: [...(had.tiers || [])] }
      : roles.scopes;
    next = next.filter((w) => !(w && w.id === SCOPES_SET_ID));
    next.push({ id: SCOPES_SET_ID, value: merged });
  }
  if (report) { report.scopes = roles.scopes; report.notes = roles.notes; }
  return next;
}

/* ===================================================================
   THE ROLE RETIREMENT'S COMPUTED MIGRATION (Q3.4, Eva's Oct 12 ruling and her
   Oct 14 ruling on the RADIAL labellum and hood — read
   docs/bloom-role-retirement-outcome.md before touching any of it).

   WHY `migrateTo` CANNOT EXPRESS IT. `migrateTo` is DATA that COPIES one stored
   value into named controls, verbatim. A role delta is not a value of any live
   control: it is a DELTA ON a global, applied to a SET OF PETALS that only the
   arrangement can name. Carrying `innerCurl 90` needs the placement (RADIAL
   gives a layer entry, FAN one entry per mirror pair), the depth (which layers
   are inner), the fan's count and mirror (which pairs exist) and the global
   itself (a size multiplier becomes `global x (mul - 1)` as an OFFSET). So the
   migration is a FUNCTION of the whole stored state, and it produces two
   things a copy cannot: scope entries for the design file's `overrides`
   containers, and the scope toggle that lets them reach a petal. It is still
   ONE owner — `migrateRoles` below — called by `migrateControls` /
   `migrateSet` (the harness replaying a frozen row) and by the design file's
   reader (a pre-retirement file), so the three cannot drift.

   THE RETIRED TABLE IS RESTATED HERE, as data, because the geometry no longer
   has it. `RETIRED_ROLE_ROWS` is the deleted `ROLE_OVERRIDES` (the role, the
   base, the law), IN ITS OWN ORDER: ALL, INNER, LABELLUM, HOOD, PETAL_1..9.
   The order is the old composition order — a base read `state[base]`, then
   every matching row in table order, then one clamp — and the migration
   rebuilds exactly that sum so it can land an offset on the very double the
   old resolver produced.

   WHAT EACH ROLE BECOMES (the rulings; nothing here is a reading of them):
     ALL (one whorl, every placement)  folded INTO THE GLOBAL — `g + all`,
                                        clamped to the base's range and put on
                                        the slider's own step, which is what a
                                        range input holds after the value is
                                        written. Where the sum is off the step
                                        the global lands one step-rounding away
                                        and the note says so (the one place the
                                        ALL fold is not exact).
     INNER, RADIAL or SPIRAL, 2+       `scopeLayers` ON and one LAYER entry per
       layers                          inner layer (a spiral's turn is its layer,
                                        Eva's ruling of Oct 16). The entry carries
                                        cup and curl only, so it OWNS no size or
                                        tilt (Q3.5) and the Shrink and Tilt step
                                        ramps still place those whorls — their
                                        sliders hide under Per-layer values, and
                                        keep applying until a layer is given its
                                        own size or tilt; the note says so.
     INNER, FAN, 2+ layers             `scopePetals` ON and one PETAL entry per
                                        (inner layer, mirror pair).
     INNER, CONTINUOUS                 was never stamped there; inert.
     LABELLUM / HOOD, RADIAL in step   DROPPED BY RULING (Oct 14): a radial
                                        orchid is no longer reachable; per-petal
                                        is FAN only.
     PETAL_k, FAN                      `scopePetals` ON and one PETAL entry per
                                        (layer, pair k-1) — the group's
                                        canonical slot IS its index.
     anything the old rules left inert DROPPED, said as inert (it drew nothing).

   THE OFFSET LANDS ON THE OLD DOUBLE. An entry's offset is chosen so
   `global + offset` is EXACTLY the old composition `((g + all) + inner) +
   petal` or `g x mul` — `landOffset` tries `target - from` and its neighbours
   and reports the rare case none lands. For a multiplier in 0.5..2 the
   difference `fl(g x mul) - g` is exact (Sterbenz: the product lies within a
   factor of two of g), so a size group lands on the old double at the global
   it was migrated at, and drifts from it if the global later moves — the one
   semantic loss of the OFFSETS default (Q3.2), recorded in Scoping-a's table.

   A DESIGN WHOSE SCOPE TOGGLE WAS ALREADY LIVE had its whole role table inert
   (Scoping-b), so its role values are dropped as inert. A design missing a
   value the migration must read is told and nothing of its roles is applied,
   rule 3 of the design file — never defaulted. */
const ROLE_ALL_ = 'ALL';
const ROLE_INNER_ = 'INNER';
const ROLE_LABELLUM_ = 'LABELLUM';
const ROLE_HOOD_ = 'HOOD';
const RETIRED_FAN_GROUPS = 9;   // the per-petal ceiling the retired controls were generated to (MAX_FAN_PER_SIDE + 1)
export const RETIRED_ROLE_ROWS = Object.freeze([
  { id: 'allCurl', role: ROLE_ALL_, base: 'petalSpineCurl', law: 'delta' },
  { id: 'allCup', role: ROLE_ALL_, base: 'petalCup', law: 'delta' },
  { id: 'innerCurl', role: ROLE_INNER_, base: 'petalSpineCurl', law: 'delta' },
  { id: 'innerCup', role: ROLE_INNER_, base: 'petalCup', law: 'delta' },
  { id: 'labellumSize', role: ROLE_LABELLUM_, base: 'petalLength', law: 'mul' },
  { id: 'labellumSize', role: ROLE_LABELLUM_, base: 'petalWidth', law: 'mul' },
  { id: 'labellumTilt', role: ROLE_LABELLUM_, base: 'petalTilt', law: 'delta' },
  { id: 'labellumCup', role: ROLE_LABELLUM_, base: 'petalCup', law: 'delta' },
  { id: 'labellumCurl', role: ROLE_LABELLUM_, base: 'petalSpineCurl', law: 'delta' },
  { id: 'hoodSize', role: ROLE_HOOD_, base: 'petalLength', law: 'mul' },
  { id: 'hoodSize', role: ROLE_HOOD_, base: 'petalWidth', law: 'mul' },
  { id: 'hoodTilt', role: ROLE_HOOD_, base: 'petalTilt', law: 'delta' },
  { id: 'hoodCup', role: ROLE_HOOD_, base: 'petalCup', law: 'delta' },
  ...Array.from({ length: RETIRED_FAN_GROUPS }, (_, k) => {
    const role = `PETAL_${k + 1}`;
    const c = (s) => `petal${k + 1}${s}`;
    return [
      { id: c('Size'), role, group: k + 1, base: 'petalLength', law: 'mul' },
      { id: c('Size'), role, group: k + 1, base: 'petalWidth', law: 'mul' },
      { id: c('Tilt'), role, group: k + 1, base: 'petalTilt', law: 'delta' },
      { id: c('Cup'), role, group: k + 1, base: 'petalCup', law: 'delta' },
      { id: c('Curl'), role, group: k + 1, base: 'petalSpineCurl', law: 'delta' },
    ];
  }).flat(),
]);
export const RETIRED_ROLE_IDS = Object.freeze([...new Set(RETIRED_ROLE_ROWS.map((r) => r.id))]);
const ROLE_LAW_IDENTITY = { delta: 0, mul: 1 };
const lawOf = (id) => RETIRED_ROLE_ROWS.find((r) => r.id === id).law;
/* What the migration must read off the stored state, every one a live
   control: the arrangement that names the petals and the five bases. */
const ROLE_CONTEXT = ['placement', 'layerCount', 'layerPhase', 'petalCount', 'fanPerSide', 'fanCenterPetal',
  'petalLength', 'petalWidth', 'petalTilt', 'petalCup', 'petalSpineCurl'];
/* THE TWO SCOPE TOGGLES ARE READ AND NOT REQUIRED: a design saved between the
   design file (57f64f7, Oct 13) and Scoping-b (Oct 14) carries role values and
   no toggle, because neither toggle existed — and in that tree the role table
   was live, which is exactly what a toggle reading OFF means. So an ABSENT
   toggle is read as the design's own fact (it predates the toggle), never as a
   default chosen for it; a PRESENT one is read as stored. */
const ROLE_TOGGLES = ['scopeLayers', 'scopePetals'];

/* THE SET-ENTRY THAT CARRIES A ROW'S SCOPES. A matrix row (or a frozen row
   replayed through the migration) names its `overrides` record as ONE entry
   of its `set` under this id, which no control can have: every tool that
   builds a row from its set with its own `stateOf` then REFUSES it ("no
   control @scopes") rather than quietly building the bloom without its
   scopes — a silent wrong design is the failure this project's read-back
   exists against. The harness's `applyConfig` hands the entry to the page
   through `__bloomScopes`; a Node tool that understands it reads it through
   `scopesOfSet`. */
export const SCOPES_SET_ID = '@scopes';
export function scopesOfSet(set) {
  const e = Array.isArray(set) ? set.find((w) => w && w.id === SCOPES_SET_ID) : null;
  return e ? e.value : null;
}

/* The double a range input holds once `v` is written into it: clamped to the
   control's range and put on its step, counted from `min` (the HTML step base
   of a range input). `(m + k s)` is formed over exact integers and divided
   once, so the result is the double nearest the decimal the browser keeps. */
function onSliderGrid(c, v) {
  const x = Math.min(c.max, Math.max(c.min, v));
  const dp = (String(c.step).split('.')[1] || '').length;
  const p = 10 ** dp;
  const k = Math.round((x - c.min) / c.step);
  return (Math.round(c.min * p) + k * Math.round(c.step * p)) / p;
}
const f64 = new Float64Array(1);
const i64 = new BigInt64Array(f64.buffer);
function nextDouble(x, dir) {
  if (x === 0) return dir > 0 ? Number.MIN_VALUE : -Number.MIN_VALUE;
  f64[0] = x;
  i64[0] += ((x > 0) === (dir > 0)) ? 1n : -1n;
  return f64[0];
}
/* The offset `d` with `from + d === target`, EXACTLY where one exists. */
export function landOffset(from, target) {
  const d0 = target - from;
  if (from + d0 === target) return { d: d0, exact: true };
  for (const dir of [1, -1]) {
    let d = d0;
    for (let s = 0; s < 8; s++) { d = nextDouble(d, dir); if (from + d === target) return { d, exact: true }; }
  }
  return { d: d0, exact: false };
}

/* THE MIGRATION. `input` is a WHOLE stored control state (a matrix row over
   DEFAULTS, or a design file's own controls). Returns
     { state, scopes, notes }
   `state` the controls with every retired role id removed (a folded global, a
   scope toggle set), `scopes` an `overrides` record of the entries carried
   (null when none), `notes` one entry per retired id that was off its identity
   ({ id, kind: 'migrated' | 'dropped' | 'inert' | 'identity', text }). Pure. */
export function migrateRoles(input) {
  if (!input || typeof input !== 'object') return { state: input, scopes: null, notes: [] };
  const own = (k) => Object.prototype.hasOwnProperty.call(input, k);
  const present = RETIRED_ROLE_IDS.filter(own);
  if (!present.length) return { state: input, scopes: null, notes: [] };
  const state = {};
  for (const [k, v] of Object.entries(input)) if (!present.includes(k)) state[k] = v;
  const notes = [];
  const val = (id) => Number(input[id]);
  const active = present.filter((id) => val(id) !== ROLE_LAW_IDENTITY[lawOf(id)]);
  if (present.length > active.length) {
    notes.push({ id: null, kind: 'identity', text: `${present.length - active.length} retired petal-role control${present.length - active.length === 1 ? ' was' : 's were'} at ${present.length - active.length === 1 ? 'its' : 'their'} identity — nothing to carry` });
  }
  if (!active.length) return { state, scopes: null, notes };
  const missing = ROLE_CONTEXT.filter((k) => !own(k));
  if (missing.length) {
    for (const id of active) notes.push({ id, kind: 'dropped', text: `${id} ${input[id]} is retired and NOT carried: the design does not hold ${missing.join(', ')}, which the migration must read to place it` });
    return { state, scopes: null, notes };
  }
  const placement = String(input.placement);
  const L = Math.round(Number(input.layerCount));
  const fan = placement === 'FAN';
  const radial = placement === 'RADIAL';
  const spiral = placement === 'SPIRAL';
  const cont = placement === 'CONTINUOUS';
  const toggleOf = (k) => (ROLE_TOGGLES.includes(k) && !own(k) ? 'OFF' : String(input[k]));   // absent: the design predates the toggle
  const toggleLive = (radial && toggleOf('scopeLayers') === 'ON') || (fan && toggleOf('scopePetals') === 'ON');
  if (toggleLive) {
    for (const id of active) notes.push({ id, kind: 'inert', text: `${id} ${input[id]} was inert in this design (${fan ? 'Per-petal' : 'Per-layer'} values was on, which stills the whole role table) — dropped` });
    return { state, scopes: null, notes };
  }
  const n = fan ? 2 * Math.round(Number(input.fanPerSide)) + (String(input.fanCenterPetal) === 'ON' ? 1 : 0) : Math.round(Number(input.petalCount));
  const mirror = mirrorFor(input);
  const groups = fan ? petalGroupCount(n, mirror) : 0;
  const slotEligible = radial && L >= 2 && Number(input.layerPhase) === 0;
  const allLive = L === 1;
  const innerLive = !cont && L >= 2;
  const rowsOf = (id) => RETIRED_ROLE_ROWS.filter((r) => r.id === id);
  const carried = new Set();
  /* Each active id: is it live on this arrangement, and if not, why not. */
  for (const id of active) {
    const r = rowsOf(id)[0];
    const v = input[id];
    if (r.role === ROLE_ALL_) {
      if (!allLive) notes.push({ id, kind: 'inert', text: `${id} ${v} was inert (All petals applies at one whorl; this design has ${L}) — dropped` });
      else carried.add(id);
    } else if (r.role === ROLE_INNER_) {
      if (!innerLive) notes.push({ id, kind: 'inert', text: `${id} ${v} was inert (${cont ? 'a continuous spiral has no inner whorl' : 'the bloom has one whorl'}) — dropped` });
      else carried.add(id);
    } else if (r.role === ROLE_LABELLUM_ || r.role === ROLE_HOOD_) {
      const who = r.role === ROLE_LABELLUM_ ? 'the labellum' : 'the hood';
      if (slotEligible) notes.push({ id, kind: 'dropped', text: `${id} ${v} is DROPPED BY RULING (Oct 14): ${who} of a RADIAL bloom is retired with no migration — a radial orchid is no longer reachable; per-petal values are FAN only` });
      else notes.push({ id, kind: 'inert', text: `${id} ${v} was inert (${who} applies to a RADIAL bloom of 2+ whorls in step) — dropped` });
    } else {
      if (!fan) notes.push({ id, kind: 'inert', text: `${id} ${v} was inert (the per-petal groups apply to a FAN) — dropped` });
      else if (r.group > groups) notes.push({ id, kind: 'inert', text: `${id} ${v} was inert (this fan has ${groups} group${groups === 1 ? '' : 's'}) — dropped` });
      else carried.add(id);
    }
  }
  const ctrl = (id) => CONTROLS.find((c) => c.id === id);
  const g = (base) => Number(input[base]);
  /* ALL — into the global. */
  for (const id of carried) {
    const r = rowsOf(id)[0];
    if (r.role !== ROLE_ALL_) continue;
    const sum = g(r.base) + Number(input[id]);
    const folded = onSliderGrid(ctrl(r.base), sum);
    state[r.base] = folded;
    notes.push({ id, kind: 'migrated', text: `${id} ${input[id]} → ${ctrl(r.base).label} ${input[r.base]} → ${folded} (folded into the whole bloom's own value${folded !== sum ? `; the sum ${sum} lands on the slider at ${folded}` : ''})` });
  }
  /* The old composition of `base` for a petal on `layer` in fan group `group`
     (0 for none), and whether any role beyond ALL reaches it. */
  const composed = (base, layer, group) => {
    let x = g(base);
    let beyondAll = false;
    for (const r of RETIRED_ROLE_ROWS) {
      if (r.base !== base || !carried.has(r.id)) continue;
      if (r.role === ROLE_INNER_ && layer < 1) continue;
      if (r.group !== undefined && r.group !== group) continue;
      const v = Number(input[r.id]);
      x = r.law === 'mul' ? x * v : x + v;
      if (r.role !== ROLE_ALL_) beyondAll = true;
    }
    return { x, beyondAll };
  };
  const BASES = ['petalLength', 'petalWidth', 'petalTilt', 'petalCup', 'petalSpineCurl'];
  const layers = [];
  const petals = [];
  const inexact = [];
  const entryFor = (layer, group) => {
    const offsets = {};
    for (const base of BASES) {
      const { x, beyondAll } = composed(base, layer, group);
      if (!beyondAll) continue;
      const from = Number(state[base]);
      const { d, exact } = landOffset(from, x);
      if (!exact) inexact.push(`${base} on layer ${layer + 1}${group ? ` pair ${group}` : ''}`);
      offsets[base] = d;
    }
    return Object.keys(offsets).length ? offsets : null;
  };
  if (radial || spiral) {
    for (let k = 1; k < L; k++) { const o = entryFor(k, 0); if (o) layers.push({ layer: k, offsets: o }); }
  } else if (fan) {
    for (let k = 0; k < L; k++) {
      for (let c = 0; c < groups; c++) { const o = entryFor(k, c + 1); if (o) petals.push({ layer: k, slot: c, offsets: o }); }
    }
  }
  if (layers.length) state.scopeLayers = 'ON';
  if (petals.length) state.scopePetals = 'ON';
  for (const id of carried) {
    const r = rowsOf(id)[0];
    if (r.role === ROLE_ALL_) continue;
    const where = r.role === ROLE_INNER_
      ? (fan ? `an offset on every mirror pair of layers 2..${L} (Per-petal values on)` : `an offset on ${spiral ? 'turns' : 'layers'} 2..${L} (Per-layer values on — Shrink and Tilt step hide under it and still place those whorls, since the entry gives them no size or tilt of their own)`)
      : `an offset on pair ${r.group} of every layer (Per-petal values on)`;
    notes.push({ id, kind: 'migrated', text: `${id} ${input[id]} → ${where}` });
  }
  if (inexact.length) notes.push({ id: null, kind: 'migrated', text: `no offset lands exactly on the old composed value for ${inexact.join('; ')} — the nearest is used` });
  const scopes = (layers.length || petals.length) ? { layers, petals, tiers: [] } : null;
  return { state, scopes, notes };
}


/* VISIBILITY PREDICATES — the condition itself, never a name for one.
   Same structured grammar as the flower registry (kept introspectable rather
   than opaque closures, so a disclosure layer can explain WHY something is
   hidden):

     { id, oneOf: [...] }        control `id`'s value is one of these
                                 (a choice control's option value, or a
                                  slider's number — compared as strings, so
                                  one leaf serves both kinds)
     { id, min: n }              control `id`'s numeric value is >= n
     { id, awayFrom: n, by: d }  |value - n| >= d (neutral point mid-range)
     { id, snapsBelow: other }   the TUBE's panel count: tubeSnap(value,
                                 other's value) < other's value, i.e. the
                                 asked k builds a ring rather than FREE (the
                                 geometry's tubeSnap is the one owner of the
                                 snap; this leaf only asks it)

   composed with:

     { all: [...] }   every term true   (empty all == TRUE)
     { any: [...] }   some term true    (empty any == FALSE — a never-shown
                                         control, which must then carry a
                                         hiddenReason saying why)
     { not: p }       negation
     { ref: name }    a named predicate from PREDICATES

   applyVisibility() in bloom.js EVALUATES these and is the only thing that
   hides a control wrapper. No gating data-attributes, no imperative hiding.
   If a FIFTH leaf shape is ever needed, stop and raise it. The fourth,
   `snapsBelow`, was added by the TUBE build session because "h and BLEND only
   appear when TUBE is not FREE" (Eva's ruling) is a statement about the BUILT
   panel count, which is the asked k snapped against the petal count — a
   relation between two controls that no constant-comparing leaf can state.
   It reads two drivers and both are reported. Recorded as a parked question
   rather than taken silently. */
export const PREDICATES = {
  /* ===================================================================
     THE TWO SCOPE TOGGLES (Scoping-b, Eva's rulings: "Per-layer independence
     is RADIAL only; per-petal is FAN only. Each is a toggle; off = today's
     panel exactly.") — the registry's statement of bloom-geometry.js's
     `scopeLayersLive` / `scopePetalsLive` / `scopesOwnRoles`, same names,
     checked against them at harness load and per row (Z5). LIVE means ON
     under the toggle's own placement: a stored ON under another placement is
     hidden AND inert, the `layerPhase` treatment. Per-layer and the tube are
     exclusive, and under per-layer values the Shrink and Tilt step ramps are
     hidden AND inert (Q3.5 — each layer's own size and tilt win); see the
     geometry's SCOPE_TOGGLE_VALUES block. (`scopesOwnRoles` named the role
     table these toggles stilled; the table is retired, Q3.4.) */
  scopeLayersLive: { all: [{ id: 'placement', oneOf: [...SCOPE_LAYER_PLACEMENTS] }, { id: 'scopeLayers', oneOf: ['ON'] }] },
  scopePetalsLive: { all: [{ id: 'placement', oneOf: ['FAN'] }, { id: 'scopePetals', oneOf: ['ON'] }] },

  /* ===================================================================
     THE FULL-SPHERE HEAD (session 18, Eva Sep 5) — the twin of
     bloom-geometry.js's `sphereMode()`. The registry HIDES `headRise` here
     and the geometry makes it INERT here; the harness checks the two agree
     at module load over the states that decide it, and the junction
     assertions check it per row against the real page.

     WHY IT READS `placement` AS WELL AS `hubShape`: the sphere IS the
     continuous spiral re-keyed on polar angle (Q1, ruled) — one unbroken
     sequence pole to pole. Under RADIAL, SPIRAL or FAN "a sphere" would be
     latitude BANDS, the very look Eva ruled against on Sep 1, so the
     `hubShape` control is visible only under CONTINUOUS and a stored SPHERE
     is HIDDEN AND INERT elsewhere — the `layerPhase` treatment, never a
     reinterpretation. Under those placements this predicate is false, so
     `headRise` shows and the head is the cap it always was. */
  sphereMode: { all: [
    { id: 'placement', oneOf: ['CONTINUOUS'] },
    { id: 'hubShape', oneOf: ['SPHERE'] },
  ] },

  /* LOBES ENGAGED (session 38, PR 2) — the registry's statement of the
     geometry's `lobesEngaged()`: the count, the coverage and the lobe tip
     shape are hidden AND inert at depth 0, the curl family's own rule (a
     control that is visible and not building is the panel gate's defect).
     The slider's step is 0.01, so every reachable non-zero depth is at
     least 0.005 away from 0 and the two statements agree on every reachable
     state; the harness checks that at load and on every row (L0). */
  lobesEngaged: { id: 'lobeDepth', awayFrom: 0, by: 0.005 },

  /* THE FRINGE ENGAGED (Eva's ruling, Sep 13) — the registry's statement of
     the geometry's `fringeEngaged()`: the depth is hidden AND inert at count
     0, the curl family's own rule. The slider's step is 1, so every reachable
     non-zero count is at least 1 away from 0 and the two statements agree on
     every reachable state; the harness checks that at load and on every row
     (FR0). */
  fringeEngaged: { all: [{ ref: 'outlineFromLaw' }, { id: 'fringeCount', min: 1 }] },
  /* LOBES AND THE FRINGE ARE MUTUALLY EXCLUSIVE, AND THE FRINGE WINS (Eva's
     ruling, Sep 13). Both own the apex — the coverage arc is centred on it
     by construction — and composing them was MEASURED to narrow every finger
     including interior ones nowhere near the rim (middle finger 0.5873 ->
     0.4599 mm at coverage 0.40), because a v-span is a fraction of the CUT
     half-width. So a rim treatment moved the petal's CENTRAL fingers, which
     is a coupling no control could own honestly.

     THE WHOLE LOBE FAMILY IS HIDDEN AND INERT under a live fringe, and the
     geometry makes it inert through its own `lobesEligible()` — the same
     two-statement shape `perPetalEligible` carries, for the same reason:
     neither file can read the other's answer and both must act on it. The
     read-out says which one is standing down. Recovery is one predicate in
     two files. */
  lobesEligible: { all: [{ ref: 'outlineFromLaw' }, { id: 'fringeCount', oneOf: ['0'] }] },

  /* ===================================================================
     WHERE THE ANDROECIUM APPLIES (session 21, phase 2 B2) — everywhere but
     the FULL SPHERE (Eva, Sep 5: a full-sphere bloom is a flower head and
     its reproductive parts belong to its florets). The registry HIDES the
     whole Androecium section on this; bloom-geometry.js's
     `androeciumEligible()` makes it INERT (the descriptor is null there);
     the harness asserts the two agree at module load, both gates per row,
     and the GATED matrix rows prove a maximal androecium under SPHERE
     byte-identical to the bare sphere. `androeciumPresent` is the
     sub-controls' own gate: nothing to spread, lengthen or curl at count 0. */
  androeciumEligible: { not: { ref: 'sphereMode' } },
  androeciumPresent: { all: [{ ref: 'androeciumEligible' }, { id: 'stamenCount', min: 1 }] },
  /* THE COIL (F1.3a): its radius shows once a coil mode is chosen, its turns
     once the radius is above 0 — at radius 0 the rod is the plain rod by
     BRANCH in the geometry (`stamenCoilBuilt`, the twin the harness holds
     this to), so the turns would be a dead slider there. */
  stamenCoilOn: { all: [{ ref: 'androeciumPresent' }, { id: 'stamenCoil', oneOf: ['INDEPENDENT', 'BRAIDED'] }] },
  stamenCoilBuilt: { all: [{ ref: 'stamenCoilOn' }, { not: { id: 'stamenCoilRadius', oneOf: ['0'] } }] },
  /* THE BRAID (F1.3b): the twin of the geometry's `stamenBraidBuilt` — a coil
     is built and it is the bundle. The strand picker appears on this. */
  stamenBraidBuilt: { all: [{ ref: 'stamenCoilBuilt' }, { id: 'stamenCoil', oneOf: ['BRAIDED'] }] },

  /* ===================================================================
     WHERE THE GYNOECIUM APPLIES (session 22, phase 2 B3) — the androecium's
     ruling verbatim: everywhere but the FULL SPHERE. The registry HIDES the
     whole Gynoecium section on this; bloom-geometry.js's `gynoeciumEligible()`
     makes it INERT (a null descriptor); the harness asserts the two agree at
     module load, both gates per row (JG0), and the GATED matrix rows prove a
     maximal style under SPHERE byte-identical to the bare sphere.
     `gynoeciumPresent` is the sub-controls' own gate: nothing to lengthen or
     curl while the apex is bare. Two predicates and not one shared with the
     androecium on purpose: each part is INDEPENDENTLY present or absent
     (Eva, Sep 5 — four states including none), so each has its own
     presence predicate and the eligibility is stated once per part. */
  /* ===================================================================
     WHERE A TIP'S OUTLINE CONTROLS APPLY (session 29; both tips from one
     statement since session 30, `antherOutlineLive` / `stigmaOutlineLive`
     generated from TIP_INSTANCES) — the point count
     and the pinch are HIDDEN AND INERT at a roundedness of 1, the
     curl-bias precedent, and here the inertness is IN THE ARITHMETIC rather
     than in a branch anyone has to remember: the blend is `1 + 0 * h`, which
     is exactly 1 in IEEE-754 for any finite h, and tipSides() returns the
     rod's own lattice for a circle whatever the point count says. So the two
     controls change nothing AT ALL there — not a small amount, none — and a
     visible slider that builds nothing is the mirror of the defect the panel
     gate exists to catch. JS7 asserts the inertness as a property of the
     emitted tip; this predicate is the half that hides. */
  ...Object.fromEntries(TIP_INSTANCES.map((t) => [t.outlineLive, { all: [{ ref: t.present }, { not: { id: `${t.prefix}Roundedness`, min: 1 } }] }])),
  gynoeciumEligible: { not: { ref: 'sphereMode' } },
  gynoeciumPresent: { all: [{ ref: 'gynoeciumEligible' }, { id: 'gynoecium', oneOf: ['STYLE'] }] },

  /* THE INFLORESCENCE'S ONE STATEMENT (this session), and it is the twin of
     the geometry's `inflorescenceIsAbsent`. TWO TERMS, the leaf's own shape:
     the LAW enum must not be NONE, and there must be a RACHIS to hang the
     florets on — you cannot carry flowers on a stem that is not there, which
     is exactly why `leafIsAbsent` reads both lengths. ID0 asserts the two
     statements agree per row, and the harness checks them at module load.
     The enum ITSELF is gated on `stemPresent` alone, so a visitor who has a
     stem sees the choice and a visitor who has none does not see a control
     that could do nothing. */
  inflorescencePresent: { all: [{ id: 'stemLength', min: 1 }, { id: 'inflorescence', oneOf: ['RACEME', 'UMBEL'] }] },
  /* THE TWO LAWS UNDER ONE PLAN (the umbel session). A RACEME's controls
     (nodes, arrangement, gradient, level tops) are hidden AND inert under an
     UMBEL, whose one node carries `umbelFlorets` evenly spread pedicels. */
  racemePresent: { all: [{ ref: 'inflorescencePresent' }, { id: 'inflorescence', oneOf: ['RACEME'] }] },
  umbelPresent: { all: [{ ref: 'inflorescencePresent' }, { id: 'inflorescence', oneOf: ['UMBEL'] }] },
  /* the Hub STYLE is inert on an umbel swelling (a spindle); with the head OFF nothing else reads it (RULED Oct 28) */
  hubStyleLive: { all: [{ ref: 'stemPresent' }, { ref: 'headPresent' }] },
  /* THE COMPOUND UMBEL (the mophead): an umbel asking depth 2. The rays'
     three controls show here and nowhere else; the geometry's twin is
     `umbelIsCompound`. */
  umbelCompound: { all: [{ ref: 'umbelPresent' }, { id: 'umbelDepth', oneOf: ['2'] }] },
  /* THE HEAD'S ONE STATEMENT — the twin of the geometry's
     `umbelHeadIsAbsent` (UM0 checks the two per row, the harness at load).
     The head is absent exactly on an umbel with `umbelHead` OFF; there the
     head-only controls (the head's petal COUNT, the per-layer and per-petal
     scope toggles) are hidden AND inert, and the PETAL section's label says
     that its controls now shape the FLORETS. */
  headPresent: { not: { all: [{ ref: 'umbelPresent' }, { id: 'umbelHead', oneOf: ['OFF'] }] } },

  /* THE INFILL'S ONE STATEMENT — the twin of the geometry's
     `infillIsAbsent`, and the two are checked against each other at harness
     load (I0's discipline, the androeciumEligible relation). ONE TERM: the
     guard is a CHOICE whose off value is NONE, which is Eva's ruling 7 and is
     the reason `ALL MAX` stays uninfilled — `SWEEPABLE` filters `SLIDERS()`,
     so a choice is out of the blanket sweep BY CONSTRUCTION. */
  infillPresent: { all: [{ id: 'petalInfill', oneOf: ['VORONOI'] }] },

  /* THE SURFACE TEXTURE'S ONE STATEMENT (T3) — the twin of the geometry's
     `textureIsAbsent`, checked against it at harness load (the infill's
     relation). ONE TERM: the guard is a CHOICE whose off value is NONE, so
     the blanket sweep never reaches it and `ALL MAX` stays untextured. */
  texturePresent: { all: [{ id: 'petalTexture', oneOf: ['BONE', 'RIBS', 'PEBBLE', 'CELLULAR'] }] },
  /* RIBS (Nov 9): the third shown choice, with its own height (0.3 mm floor) */
  textureRibs: { all: [{ id: 'petalTexture', oneOf: ['RIBS'] }] },
  /* the shared height slider: every textured choice but RIBS (which reads ribHeight) */
  textureHeightLive: { all: [{ id: 'petalTexture', oneOf: ['BONE', 'PEBBLE', 'CELLULAR'] }] },
  /* BONE (Oct 28) and the two it REPLACED in the dropdown, kept for saved designs */
  textureBone: { all: [{ id: 'petalTexture', oneOf: ['BONE'] }] },
  textureLegacy: { all: [{ id: 'petalTexture', oneOf: ['PEBBLE', 'CELLULAR'] }] },

  /* THE STEM'S ONE STATEMENT (session 43, narrowed by the sphere-stem session).
     This is the twin of the geometry's `stemIsAbsent`: the registry HIDES the
     diameter on this condition and the geometry makes it INERT, and ST0
     asserts the two agree — the androeciumEligible / gynoeciumEligible
     relation, one control down.
     `stemEligible` IS RETIRED, not relaxed. SPHERE refused a stem when the
     stem shipped; Eva's ruling that petals the stem would pass through are NOT
     BUILT removed the last state that refuses one, and a predicate true
     everywhere is a statement nobody can disagree with. Retiring it is not a
     RETIRED_IDS event — it is a predicate, not a control id — and at
     `stemLength` 0 what is left is the retired expression term for term.
     The DIAMETER is hidden AND inert at length 0 — the curl family's own
     gating, and lobeDepth's: one control is the guard and the rest follow it. */
  /* SEPALS (part 1). Two statements of one boundary, the geometry's
     `sepalsEligible` being the other, checked against each other by SP0: no
     underside ring exists on a closed SPHERE, so the whole family is hidden
     AND inert there (the androecium's own shape). `sepalCount` 0 is the
     GUARD — every other sepal control follows it, hidden and inert. */
  sepalsEligible: { not: { ref: 'sphereMode' } },
  sepalsPresent: { all: [{ ref: 'sepalsEligible' }, { id: 'sepalCount', min: 1 }] },
  /* THE SIZE MULTIPLIER IS LIVE UNTIL BOTH OWN-SIZE ROWS ARE SET (Eva's own-size
     ruling, Oct 13): a set row wins for its axis, and once both axes are the
     sepal's own the multiplier moves nothing and hides. The geometry's
     statement is `sepalScaleInert`; SP0b checks the two agree. */
  sepalScaleLive: { all: [{ ref: 'sepalsPresent' }, { not: { all: [{ id: 'sepalLength', min: 0.5 }, { id: 'sepalWidth', min: 0.5 }] } }] },
  /* THE SEPAL TIERS (F1.1a, Q1.2): tiers past the first need a stem — without
     one the tier count is hidden AND inert. The geometry's statement is
     `sepalTiersEligible`; SP10 checks the two agree. */
  sepalTiersLive: { all: [{ ref: 'sepalsPresent' }, { ref: 'stemPresent' }] },
  /* THE SPINE CURVE (F3-global, Eva's Q4.2): CURVE mode hides the whole
     slider family — spine curl, curl bias, curl start, every curl delta — and
     the geometry makes them inert by one read in petalForm. Two statements,
     checked against each other by the harness. */
  curlFromSlider: { id: 'petalCurlMode', oneOf: ['SLIDER'] },
  curlFromCurve: { id: 'petalCurlMode', oneOf: ['CURVE'] },
  /* THE SEPAL'S OWN MODES (curves-sepals, Oct 20): the sepal twins of the curl
     and outline modes, so a sepal's slider family and law shapes hide in ITS
     CURVE mode, never in the petals' (`twinPredicate` re-points the petal refs
     onto these). A sepal has no tube, so its law shapes are live exactly in LAW
     mode. The geometry's statements are `curlIsCurve` / `outlineIsCurve` of the
     sepal substate (`sepalBladeState`); SP14 compares. */
  sepalCurlFromSlider: { id: 'sepalCurlMode', oneOf: ['SLIDER'] },
  sepalCurlFromCurve: { id: 'sepalCurlMode', oneOf: ['CURVE'] },
  sepalOutlineFromLaw: { id: 'sepalOutlineMode', oneOf: ['LAW'] },
  sepalOutlineFromCurve: { id: 'sepalOutlineMode', oneOf: ['CURVE'] },
  /* THE OUTLINE CURVE (F6-sym) — the registry's statement of the geometry's
     `outlineIsCurve()`. In CURVE mode the whole boundary law (the two tapers,
     the tip shape, the squared end) and the rim family (lobes, fringe) are
     hidden AND inert; the harness checks the two statements agree (OC0). */
  outlineFromLaw: { id: 'petalOutlineMode', oneOf: ['LAW'] },
  outlineFromCurve: { id: 'petalOutlineMode', oneOf: ['CURVE'] },
  /* WHERE THE LAW'S SHAPE CONTROLS ARE LIVE (F6-sym-2): in LAW mode, and in
     CURVE mode on a tubular flower, where the tube keeps its own law BELOW the
     throat (Eva's ruling) — the two tapers and the tip shape draw it there, so
     they show (a control that moves geometry is never hidden). The squared
     end stays LAW-only: it is the fringe's partner and the curve stands both
     down. The geometry's half is widthProfile's `tubeLaw`; OC0 compares. */
  outlineLawShapes: { any: [{ ref: 'outlineFromLaw' }, { all: [{ ref: 'outlineFromCurve' }, { ref: 'tubeAnyFused' }] }] },
  stemPresent: { id: 'stemLength', min: 1 },
  /* THE FLORIST'S CUT (Eva's ruling 7, stem session 3). The registry's
     statement of the geometry's `stemCutAbsent`: the control is live wherever
     there is a stem and the end is FLORIST; SC0 holds the two to be exact
     complements. A stem too short to carry its own cut is NOT a term here — it
     is the plan's `inertShort`, told on the read-out (the corymb's shape). */
  stemCutLive: { all: [{ ref: 'stemPresent' }, { id: 'stemCut', oneOf: ['FLORIST'] }] },
  /* ORGANIC VARIANCE (build 1, size). The registry's statement of the
     geometry's `varianceIsAbsent` guard: the field exists iff the size amount
     is off zero — half of the slider's own 0.01 step, so it admits exactly the
     reachable value 0 and nothing else. The harness checks the two statements
     against each other at load (VS0), the `inflorescencePresent` discipline. */
  variancePresent: { id: 'varianceSize', awayFrom: 0, by: 0.005 },
  /* BUILD 2 (form): the registry's statement of `varianceFormIsAbsent`, the
     same half-step rule on the form amount's own 0.01 step. */
  varianceFormPresent: { id: 'varianceForm', awayFrom: 0, by: 0.005 },
  /* BUILD 3 (spacing): the registry's statement of `varianceSpacingIsAbsent`,
     the same half-step rule on the spacing amount's own 0.01 step. */
  varianceSpacingPresent: { id: 'varianceSpacing', awayFrom: 0, by: 0.005 },
  /* THE SHARED FREQUENCY AND PHASE (ruling 2) are live when ANY amount is —
     they are one wave read by every field, so hiding them behind the size
     amount alone would make them inert-looking controls that move the form. */
  varianceAnyPresent: { any: [{ ref: 'variancePresent' }, { ref: 'varianceFormPresent' }, { ref: 'varianceSpacingPresent' }] },

  /* LEAVES. `leafLength` 0 is the GUARD (ruling 6) — the stemLength and
     lobeDepth pattern, one control the guard and the rest following it, hidden
     AND inert. THE NODE COUNT LIVES UNDER STEM (ruling 6, stem session 2) and is
     shown whenever there is a stem, so a stem can carry nodes with no leaves —
     this sentence said so from #240 and was false until then, because the
     count was gated on leaves. What a stem cannot do is carry leaves with no
     stem, which is why the
     geometry's `leafIsAbsent` reads BOTH lengths and LF0 compares the two
     statements. The registry states the leaf's half; the geometry states its
     own, and a green run must not endorse one without the other. */
  leafPresent: { all: [{ id: 'leafLength', min: 1 }, { id: 'stemLength', min: 1 }] },
  /* THE STEM'S NODES (#299's port). The registry's half of the geometry's
     `stemNodesAbsent`. NODES ARE DECOUPLED FROM LEAVES (Eva's ruling 6, stem
     session 2): a bare stem carries nodes, so the control needs only a stem.
     A raceme's rachis carries a second node set whose swelling is an open
     question for Eva, so it stays inert under an inflorescence — a decision
     made without a ruling, one term to reverse. ST12 checks the two
     statements against each other per row. */
  stemNodesEligible: { all: [{ ref: 'stemPresent' }, { not: { ref: 'inflorescencePresent' } }] },
  /* THE LEAVES' OWN NODE LAW (the node-laws session, ruling 5). On a RACEME
     each pedicel is subtended by one leaf at the pedicel's own node and
     azimuth, so the leaf's node COUNT and ARRANGEMENT are the pedicels' and
     the two controls are HIDDEN AND INERT. The geometry's half is
     `leafPlan`'s `shared` flag; SN0 checks the two statements per row. */
  leafNodesOwn: { all: [{ ref: 'leafPresent' }, { not: { ref: 'racemePresent' } }] },
  /* THE NODE COUNT'S OWN VISIBILITY (stem session 2 merged with the node-laws
     session). Ruling 6 put the count under Stem and shows it whenever there is
     a stem; the node-laws session made it the PEDICELS' on a raceme, where it
     moves neither the nodes (inert under an inflorescence) nor the leaves (the
     shared node takes the pedicels' count). So: a stem, and no raceme. The
     ARRANGEMENT keeps `leafNodesOwn` — it also needs leaves. */
  leafNodeCountLive: { all: [{ ref: 'stemPresent' }, { not: { ref: 'racemePresent' } }] },
  /* WHERE THE NODES GO (Bloom P1, Eva's rulings of Oct 28). The START, END and
     SPACING reach something exactly where a node does: a stem that is not a
     raceme's rachis (the pedicels own those nodes — dead there, hidden), and
     something AT the nodes — leaves, or the stem's own swelling or kink. The
     geometry's half is `leafNodeRunLive`; NS0 compares the two per row.
     SPACING needs a third node: two nodes stand on the span's two ends at any
     spacing. THE SIZE TAPER needs the leaves' own nodes (`leafNodesOwn` — a
     raceme's leaves are sized by their florets' cap) and a second node. */
  leafNodeRunLive: { all: [{ ref: 'leafNodeCountLive' }, { any: [{ ref: 'leafPresent' }, { ref: 'stemNodesPresent' }] }] },
  leafNodeSpacingLive: { all: [{ ref: 'leafNodeRunLive' }, { id: 'leafNodes', min: 3 }] },
  leafSizeTaperLive: { all: [{ ref: 'leafNodesOwn' }, { id: 'leafNodes', min: 2 }] },
  /* THE GRADIENT IS A RAMP AND THE CORYMB A SOLVE OVER THE SAME LENGTHS, so
     with the corymb ON the gradient is hidden and inert — one owner of the
     lengths at a time. */
  pedicelGradientLive: { all: [{ ref: 'racemePresent' }, { id: 'pedicelCorymb', oneOf: ['OFF'] }] },
  /* THE NODE IS TWO CONTROLS (Eva's ruling, Oct 6), and a node exists when
     EITHER half is away from 0 — the geometry's `stemNodesAbsent` is the same
     disjunction, and ST12 compares the two statements per row. */
  stemNodesPresent: { all: [{ ref: 'stemNodesEligible' }, { any: [{ id: 'stemNodeSwelling', awayFrom: 0, by: 0.005 }, { id: 'stemNodeKink', awayFrom: 0, by: 0.005 }] }] },
  /* THE ALTERNATE DIVERGENCE (Eva's ruling, Oct 6) is live exactly where it
     reaches a leaf: the leaves' own node law (`leafNodesOwn` — a raceme's
     leaves stand at the PEDICELS' azimuths) and the ALTERNATE arrangement
     (opposite and whorled carry their own fixed turns). Off it the slider is
     hidden AND inert, which LF5 measures by restating every arrangement's
     azimuths from the controls. */
  leafDivergenceLive: { all: [{ ref: 'leafNodesOwn' }, { id: 'leafPhyllotaxy', oneOf: ['alternate'] }] },
  /* THE COMPOUND LEAF (leaf/stem build S3). The registry's half of the
     plan's type: COMPOUND is asked AND the leaves are the stem's own — on a
     raceme every leaf is a shared node's, pinned SIMPLE in the geometry
     (`SHARED_NODE_LEAF_PINS`), so the type and the whole Leaflets drop-down
     are hidden AND inert there. LF14 compares the two statements per row. */
  leafCompound: { all: [{ ref: 'leafNodesOwn' }, { id: 'leafType', oneOf: ['COMPOUND'] }] },
  /* with ONE pair the pair is the apical pair, full size, at `first`: the
     last station and the basal ratio reach nothing and are hidden AND inert */
  leafCompoundPairs: { all: [{ ref: 'leafCompound' }, { id: 'leafletPairs', min: 2 }] },
  /* THE LOBED LEAF (leaf/stem build S4): LOBED is asked AND the leaves are the
     stem's own — a raceme's shared node pins every leaf SIMPLE in the geometry
     (`SHARED_NODE_LEAF_PINS`), so the Lobes drop-down is hidden AND inert
     there. LF19 compares the two statements per row. */
  leafLobed: { all: [{ ref: 'leafNodesOwn' }, { id: 'leafType', oneOf: ['LOBED'] }] },
  /* A SIMPLE BLADE'S WIDTH AND TOOTH DEPTH — inert under COMPOUND, where every
     leaflet has its own, and under LOBED, where the envelope and the lobes'
     teeth have theirs (the twins); live again on a raceme, where the shared
     node is SIMPLE. */
  leafSimpleBlade: { all: [{ ref: 'leafPresent' }, { not: { ref: 'leafCompound' } }, { not: { ref: 'leafLobed' } }] },
  /* ONE BLADE ON ITS PETIOLE — SIMPLE or LOBED (S4): the tip shape is the one
     outline value the two share (measured, the lobed default is the simple
     leaf's own 1.30). */
  leafOneBlade: { all: [{ ref: 'leafPresent' }, { not: { ref: 'leafCompound' } }] },
  /* The serration follows the leaf AND its own depth guard — the curl family's
     gating one level down, so the four shape rows are inert at depth 0. */
  /* (the depth that guards it is the BLADE's own: the simple leaf's, or under
     COMPOUND the leaflets' own — Eva's ruling on #380) */
  leafToothed: { all: [{ id: 'leafLength', min: 1 }, { id: 'stemLength', min: 1 }, { any: [
    { all: [{ ref: 'leafSimpleBlade' }, { id: 'leafToothDepth', min: 0.01 }] },
    { all: [{ ref: 'leafCompound' }, { id: 'leafletToothDepth', min: 0.01 }] },
    { all: [{ ref: 'leafLobed' }, { id: 'lobedToothDepth', min: 0.01 }] },
  ] }] },
  /* THE TOOTH COUNT IS TWINNED UNDER LOBED (S4c — Eva's ruling of Oct 9:
     "LOBED gets its own tooth count"): the shared count serves SIMPLE and
     COMPOUND and is hidden AND inert under LOBED, where `lobedToothCount`
     (teeth PER LOBE) is the count; `lobedBladeState` is the geometry's half. */
  leafToothedShared: { all: [{ ref: 'leafToothed' }, { not: { ref: 'leafLobed' } }] },
  /* THE LEAF CURVES (curves-leaves, Oct 20). The registry's statements of the
     geometry's `leafCurlIsCurve` / the blade's outline record: the spine's mode
     reaches every leaf the arch reaches (simple, lobed, the compound rachis;
     a raceme's shared-node leaf too); the simple blade's outline mode its
     SIMPLE blade only (hidden AND inert under LOBED, which keeps its own law —
     `lobedBladeState` pins LAW — and under COMPOUND, whose leaflets carry
     their own); the leaflets' outline mode the compound leaf only. LF37
     compares each pair per row. */
  leafCurlFromSlider: { all: [{ ref: 'leafPresent' }, { id: 'leafCurlMode', oneOf: ['SLIDER'] }] },
  leafCurlFromCurve: { all: [{ ref: 'leafPresent' }, { id: 'leafCurlMode', oneOf: ['CURVE'] }] },
  leafOutlineFromCurve: { all: [{ ref: 'leafSimpleBlade' }, { id: 'leafOutlineMode', oneOf: ['CURVE'] }] },
  leafletOutlineFromCurve: { all: [{ ref: 'leafCompound' }, { id: 'leafletOutlineMode', oneOf: ['CURVE'] }] },
  /* the simple tip shape is the LAW's: live on the lobed blade (its law) and on
     a simple blade drawn from the law; the leaflets' the same one level down */
  leafTipFromLaw: { any: [{ ref: 'leafLobed' }, { all: [{ ref: 'leafSimpleBlade' }, { id: 'leafOutlineMode', oneOf: ['LAW'] }] }] },
  leafletTipFromLaw: { all: [{ ref: 'leafCompound' }, { id: 'leafletOutlineMode', oneOf: ['LAW'] }] },
  leafLobedToothed: { all: [{ ref: 'leafToothed' }, { ref: 'leafLobed' }] },

  /* ===================================================================
     THE TUBE (corolla fusion, the build session) — the registry's statement
     of the geometry's `tubeEligible()`; TU0 compares the two per row and the
     harness at load. A ring is drawn through every midrib of ONE whorl that
     shares ONE row ladder at uniform azimuths, so it is unavailable off
     RADIAL, under any per-slot field (size or form variance), under the buckle, the fringe or the infill, under an
     inflorescence (a floret does not inherit) and on a full sphere. Each term
     is half a slider step so it admits exactly the reachable rest value. */
  tubeEligible: { all: [
    { id: 'placement', oneOf: ['RADIAL'] },
    /* per-layer values and the tube are exclusive (Scoping-b) — the twin of the
       geometry's `if (scopeLayersLive(state)) return false;` */
    { not: { ref: 'scopeLayersLive' } },
    { not: { ref: 'sphereMode' } },
    { not: { ref: 'variancePresent' } },
    { not: { ref: 'varianceFormPresent' } },
    { not: { ref: 'varianceSpacingPresent' } },
    { not: { id: 'buckleAmp', awayFrom: 0, by: 0.005 } },
    { id: 'fringeCount', oneOf: ['0'] },
    /* (F6-sym-2: the outline curve WORKS on a tube — #417's `outlineFromLaw`
       term is withdrawn here and in the geometry's twin, Eva's ruling) */
    { not: { ref: 'infillPresent' } },
    { not: { ref: 'inflorescencePresent' } },
  ] },
  /* SOME WHORL IS FUSED — h and BLEND appear only then (Eva's ruling). Layer
     N's slider counts only while the bloom has N layers. */
  tubeAnyFused: { all: [{ ref: 'tubeEligible' }, { any: Array.from({ length: TUBE_MAX_LAYERS }, (_, i) => (i === 0
    ? { id: 'tubeLayer1', snapsBelow: 'petalCount' }
    : { all: [{ id: 'layerCount', min: i + 1 }, { id: `tubeLayer${i + 1}`, snapsBelow: 'petalCount' }] })) }] },

};

export function evalPredicate(pred, state) {
  if (pred == null) return true;
  if (pred.ref) {
    const p = PREDICATES[pred.ref];
    if (!p) throw new Error(`unknown predicate ref: ${pred.ref}`);
    return evalPredicate(p, state);
  }
  if (pred.all) return pred.all.every((p) => evalPredicate(p, state));
  if (pred.any) return pred.any.some((p) => evalPredicate(p, state));
  if (pred.not) return !evalPredicate(pred.not, state);
  if (pred.id !== undefined) {
    const v = state[pred.id];
    if (pred.oneOf) return pred.oneOf.some((x) => String(x) === String(v));
    if (pred.min !== undefined) return Number(v) >= pred.min;
    if (pred.awayFrom !== undefined) return Math.abs(Number(v) - pred.awayFrom) >= (pred.by ?? 0);
    if (pred.snapsBelow !== undefined) { const n = Math.round(Number(state[pred.snapsBelow])); return tubeSnap(v, n) < n; }
    throw new Error(`predicate leaf for "${pred.id}" has no test`);
  }
  throw new Error(`unrecognised predicate shape: ${JSON.stringify(pred)}`);
}

/* ===================================================================
   KIND COERCION — the one owner of "what type does this control's raw string
   become". A slider is a number; a choice is a string. Both the app (readUI)
   and the gates (fullStateDrift) import these rather than each deciding for
   itself: a second copy of this rule is exactly how a <select> read back as
   NaN would have made every centre row measure a design other than the one
   its label names, silently, with the run still reporting a pass. That is the
   flower's 73-of-185 defect, and it is prevented here by there being one
   definition rather than by anyone remembering.
   =================================================================== */
export function coerceValue(c, raw) {
  if (c.kind === 'slider') return Number(raw);
  if (c.kind === 'choice') return String(raw);
  /* A curve's value is an object, never a string: the editor holds it as
     the value and hands it over whole. A COPY, so a reader that keeps the
     state snapshot can never be edited in place by the next drag. */
  if (c.kind === 'curve') return cloneCurve(raw);
  throw new Error(`coerceValue: unhandled control kind "${c.kind}" for ${c.id}`);
}

/* Equality in the control's own kind. Sliders compare numerically with a
   tolerance (the DOM round-trips them through decimal strings); choices
   compare as strings; curves coordinate by coordinate, exactly (a curve is
   never a decimal string, so it has nothing to round). */
export function valuesEqual(c, a, b) {
  if (c.kind === 'slider') return Math.abs(Number(a) - Number(b)) < 1e-9;
  if (c.kind === 'choice') return String(a) === String(b);
  if (c.kind === 'curve') return curveEquals(a, b);
  throw new Error(`valuesEqual: unhandled control kind "${c.kind}" for ${c.id}`);
}

/* Every control id a predicate reads — the drivers whose input/change events
   must re-run applyVisibility(). Derived, never hand-listed. */
export function predicateDrivers(pred, out = new Set()) {
  if (pred == null) return out;
  if (pred.ref) return predicateDrivers(PREDICATES[pred.ref], out);
  if (pred.all) { pred.all.forEach((p) => predicateDrivers(p, out)); return out; }
  if (pred.any) { pred.any.forEach((p) => predicateDrivers(p, out)); return out; }
  if (pred.not) return predicateDrivers(pred.not, out);
  if (pred.id !== undefined) out.add(pred.id);
  if (pred.snapsBelow !== undefined) out.add(pred.snapsBelow);
  return out;
}

/* ===================================================================
   SECTIONS — the panel's grouping, declared here and NOWHERE ELSE.

   WHY THIS EXISTS (Eva, Sep 1): "the panel is a lot to scroll through and
   it's only going to become more — group it into sections before the
   arrangement work adds its controls." Twenty controls in one flat column,
   with layer and spiral controls still to come.

   THE SPLIT OF OWNERSHIP, which is the whole design:
     - MEMBERSHIP is a field on the CONTROL (`section: 'form'`), so a control
       declares its own home exactly once, beside its id.
     - IDENTITY, ORDER and FIRST-LOAD OPENNESS are this array, so a section
       has exactly one definition of what it is called and where it sits.
     - ORDER WITHIN A SECTION is the CONTROLS array's own order, filtered.
       There is deliberately no per-control `order` field: the array is
       already an order, and a second one would drift from it.
   No list of ids lives here. A section that named its members would be the
   registration rule broken in the file that exists to state it — two lists
   to keep in sync, and the panel would silently drop whichever the edit
   missed. verifySections() below turns the relation into a hard failure
   instead of a hope.

   SECTION IS NOT ROLE, and conflating them was the first thing this design
   had to refuse. `role` says which part of the MODEL a control owns (petal /
   arrangement / center; there is no 'junction' and never will be) and it is
   load-bearing in the gates and the matrix builder — buildMatrix() skipped
   `role: 'center'` rows while the centre rig existed, because they needed a
   style; the role is vocabulary held for the androecium now. `section` says where a
   control SITS IN THE PANEL. They answer different questions and they
   genuinely disagree: `sheetThickness` is `role: 'petal'` because the
   junction derives from the petal, and it sits in MATERIAL because it also
   governs the hub slab (and, while the centre rig existed, its floors). Deriving sections from roles
   would have forced a re-role the registry's own header calls a
   stop-and-raise, and would have produced one 14-control "Petal" section,
   which is the problem rather than the fix.

   THE PANEL IS AN ACCORDION: OPENING A SECTION CLOSES THE OTHERS (Eva's
   ruling, Sep 1, with the tradeoff stated and accepted — tweaking across two
   sections costs a reopen click, and the layers-are-sections structure makes
   single-focus the normal case). So `open` here no longer means "which
   sections start open"; it means THE ONE SECTION OPEN AT FIRST LOAD, and
   verifySections() enforces at most one `true`. Zero is legal — every section
   shut is a state the visitor can reach by closing the open one, so it is a
   state the registry may declare too.

   THE SUPERSEDED RULING, BOTH HALVES, so the reversal is legible rather than
   mysterious. Earlier the same day Eva ruled Arrangement AND Petal shape open
   at first load, with the other three collapsed, and that was right for the
   panel it was ruling on — sections that opened and closed independently.
   The accordion makes any two-open state UNREACHABLE, so the earlier ruling
   is not overridden by preference; its subject stopped existing. First load
   is now ARRANGEMENT ALONE.

   `open` IS AN AUTHORED LITERAL, NOT A DERIVED RULE — and this is the second
   rationale on this field to die while its instruction stood, which is worth
   a reader's attention. The first proposal was "collapse a section iff every
   control in it is at an identity default", exactly true of Petal form's four
   curves (all 0, the flat short-circuit) and Part thickness's three (all
   reproducing the old constant). It was already false of the panel that
   shipped — the then-CENTER's DISC / 0.75 / 0.35 were authored aesthetic
   defaults, not identities (retired in session 20; Petal tilt's default of
   25 degrees still is), and Petal tilt moved into Petal form — and
   the accordion now makes it incoherent as well, since at most one section
   can be open whatever its contents are at. Do not reintroduce it. Do not
   make `open` a predicate either: that would put collapse under `visibleWhen`
   as a second hiding mechanism and make the panel rearrange itself under the
   user as they drag a slider.

   COLLAPSE IS NOT HIDING, and the distinction is load-bearing for "shipped
   means reachable" — never more so than under the accordion, where four of
   the five sections are shut at any moment. A collapsed section keeps every
   control in the DOM with its value, its listeners and its read-out span;
   applyVisibility() is still the only thing that hides a CONTROL. Measured rather than believed —
   tools/verify-bloom-panel.mjs drives an input inside a collapsed section
   through real events and asserts the readout and the geometry moved, and
   asserts the app's whole state snapshot is identical collapsed and expanded.

   ROOM TO GROW, stated so the next session does not reorganise this one:
     - ARRANGEMENT is the home for the arrangement work. It ships with two
       controls (`petalCount`, `spread`) precisely so it has room: of the
       whorl primitive `(count, radius, height, sizeRamp, angleRamp, phase,
       blade)` those two are count and radius, and height / sizeRamp /
       angleRamp / phase are still derived. All four land here, as do
       phyllotaxis and spiral placement. If multi-whorl arrives, the shape
       that fits is a layer-count control in this section with per-layer
       sub-controls gated on it by `visibleWhen` — the centerStyle pattern,
       one level up — not a new section per layer.
     - A STEM, LEAVES or A BASE ORNAMENT (`below` is `null` today, and the
       parameter is 'stem' | 'branch' | null so a stem is a value rather than
       a rewrite) would be a NEW section, because they are new parts, not a
       stretch of an existing one.
     - THE JUNCTION NEVER GETS A SECTION, for the same reason it never gets a
       role: it is derived plumbing, sized from what feeds it, exposed
       nowhere.

   A SECTION IS NEVER GATED BY ITS OWN PREDICATE. Sections carry no
   `visibleWhen`. A section is hidden when, and only when, every control in it
   is hidden — derived by applyVisibility() from the same one state snapshot
   that decided those controls, so it adds no declaration and cannot disagree
   with one. The per-petal drop-downs reach that state whenever their
   placement is not FAN, and that is the rule working. If a section ever
   needs a condition of its own, that is a stop-and-raise, not a field to
   add quietly.
   =================================================================== */

/* THE TUBE'S TWO CAPTIONS (corolla fusion). The first says which term of
   `tubeEligible` stands in the way, derived from the state so it names the
   control a visitor can change; the second says h and BLEND wait for a fused
   whorl. */
const TUBE_UNAVAILABLE = {
  when: { not: { ref: 'tubeEligible' } },
  text: (ui) => {
    const why = [];
    if (String(ui.placement) !== 'RADIAL') why.push(`the placement is ${ui.placement} (Tube is RADIAL only)`);
    if (String(ui.placement) === 'RADIAL' && String(ui.scopeLayers) === 'ON') why.push('per-layer values are on, and a layer\'s own buckle, fringe or infill would build under a tube that never saw it');
    if (Math.abs(Number(ui.varianceSize)) >= 0.005 || Math.abs(Number(ui.varianceForm)) >= 0.005) why.push('a variance field gives every petal its own shape');
    if (Math.abs(Number(ui.varianceSpacing)) >= 0.005) why.push('spacing variance moves the petals off uniform azimuths');
    if (Math.abs(Number(ui.buckleAmp)) >= 0.005) why.push('the margin buckle differs petal to petal');
    if (Number(ui.fringeCount) >= 1) why.push('a fringe splits the blade into panels');
    if (String(ui.petalInfill) === 'VORONOI') why.push('the petals are infilled');
    if (Number(ui.stemLength) >= 1 && ['RACEME', 'UMBEL'].includes(String(ui.inflorescence))) why.push('the bloom is an inflorescence');
    return `Tube needs one RADIAL whorl of identical petals — ${why.join('; ')}.`;
  },
};
const TUBE_ALL_FREE = {
  when: { all: [{ ref: 'tubeEligible' }, { not: { ref: 'tubeAnyFused' } }] },
  text: () => 'Fusion height and Blend appear once a whorl\'s Tube is set below FREE.',
};

/* ONE STATEMENT OF WHAT A TIP'S DROP-DOWN IS, read off TIP_INSTANCES by
   prefix; SECTIONS below calls it once per tip, each where the DOM nests it. */
const tipSection = (prefix) => { const t = TIP_INSTANCES.find((x) => x.prefix === prefix); return { id: t.section, label: t.sectionLabel, open: false, parent: t.parent }; };
export const SECTIONS = [
  { id: 'arrangement', label: 'Arrangement', open: true },
  /* VARIANCE — a drop-down INSIDE Arrangement (organic variance, build 1 of 3;
     docs/bloom-organic-variance-discovery.md). The field is indexed on the
     EMITTED AZIMUTH — "one side of the flower" is an arrangement statement —
     and its three controls (the size amount; the shared frequency and phase
     that builds 2 and 3 will read too) sit under the section that owns where
     petals are. A PLACEMENT MADE WITHOUT A RULING: the discovery doc names
     the controls and not their section; nesting keeps the top level Eva's
     own and one `parent` field moves it. Declared directly after its parent,
     as verifySections() requires. */
  { id: 'variance', label: 'Variance', open: false, parent: 'arrangement' },
  /* ===================================================================
     PETAL — A CONTAINER, NOT A CONTROL (Eva's ruling, the leaf tip-shape
     session): "the idea is to have an overarching petal drop down and then
     within that have the three." Petal shape, Petal form and Petal curl were
     three top-level sections standing beside Head and Stem as though a petal
     were three organs; they are now three drop-downs inside one, on the
     "Center" shape (session 23): a parent holding only child sections, with
     no control, no predicate and no read-out of its own, HIDDEN when and only
     when every child is — which for these children is never.

     PETAL ROLES IS ITS FOURTH CHILD, AND THAT IS A PLACEMENT MADE WITHOUT A
     RULING. Eva's structure names three children and does not mention Petal
     roles at all; the alternatives were a fourth child here or a top-level
     section her list does not contain. It is nested because a role is an
     adjustment TO PETALS (that section's own label says so), and because
     nesting it keeps the top level EXACTLY her seven. Its groups therefore
     sit at the panel's third level, which session 27 made legal and session
     29 gave its CSS. One `parent` field moves it back out.

     THE CHILDREN KEEP THEIR FULL NAMES ("Petal shape" under "Petal"), which
     reads redundantly and is left so ON PURPOSE: the panel gate keys on
     section identity and every route names these ids, and Eva has not ruled
     on the shorter "Shape / Form / Curl" — a rename is one label each and
     her word, never a session's guess.

     PRESENTATION ONLY, 0 MOVED BY CONSTRUCTION: `section` and `parent` are
     never persisted and no geometry reads either. The byte partition on the
     commit that made this change is 0 movers / 758 holders against main, and
     that is measured rather than argued — a section reorder that moved a
     float would be something reading ORDER where it should read IDENTITY,
     which would be a defect worth more than the feature.

     DECLARED DIRECTLY BEFORE ITS CHILDREN, which verifySections() requires
     and the panel gate's census compares against document order. */
  /* THE PETAL SECTION'S LABEL IS DERIVED (the umbel session): on an umbel
     with its head OFF there is no head, and every control in here shapes the
     FLORETS instead (they still feed `floretState`) — the panel says so on the
     section itself rather than leaving a visitor to infer it. Panel route
     (ao) reads it back both ways. */
  { id: 'petal', labelFrom: (ui) => (Number(ui.stemLength) >= 1 && String(ui.inflorescence) === 'UMBEL' && String(ui.umbelHead) !== 'ON'
    ? 'Petal — the head is off: these shape the umbel\'s FLORETS' : 'Petal'), open: false },
  { id: 'shape', label: 'Petal shape', open: false, parent: 'petal' },
  /* LOBES (session 38, PR 2) — a drop-down INSIDE Petal shape, declared in
     render order directly after its parent. A lobe is a cut in the OUTLINE
     (widthProfile's), so it belongs under the section that owns the outline
     and not beside the form curves; nested rather than four more rows in the
     parent because three of the four are gated on the first, the "Petal
     roles" shape. */
  { id: 'lobes', label: 'Lobes', open: false, parent: 'shape' },
  /* A fringe is a change of TOPOLOGY at the petal's end, not another term in
     the outline, so it gets its own drop-down rather than sitting beside the
     shape sliders. Declared AFTER its parent, which verifySections() requires. */
  { id: 'fringe', label: 'Fringe', open: false, parent: 'shape' },
  { id: 'form', label: 'Petal form', open: false, parent: 'petal' },
  /* PETAL CURL — the spine's own controls (Eva's ruling, Sep 4, from the
     session-16 Phase A proposal): petal tilt, spine curl, curl bias, curl
     start, twist. Tilt moves WITH curl rather than to Arrangement, because
     the Sep 1 ruling put it beside spine curl (`phi(u) = petalTilt + curl*u`,
     two terms of one angle function) and considered and rejected exactly the
     Arrangement alternative; twist is in on the ordering law in petalForm's
     header (it rotates about the CURLED length direction, so it follows the
     spine). PETAL FORM keeps the cross-width family: cup, cup gradient, roll,
     roll taper. Presentation only — `section` is never persisted, no role
     changed, zero geometry, asserted by the retention run. */
  { id: 'curl', label: 'Petal curl', open: false, parent: 'petal' },
  /* PETAL ROLES WAS HERE — a drop-down inside Petal holding the ALL / INNER deltas,
     the RADIAL labellum and hood ("Petal 1" / "Petal N") and the fan's nine
     per-petal groups (`roles`, `labellumGroup`, `hoodGroup`, `petal1`..`petal9`).
     RETIRED into parameter scoping (Q3.4): its controls are in RETIRED_IDS and
     migrate through `migrateRoles`; a section id is never persisted, so the
     eleven section ids need no reservation. */
  /* THE INFILL — a drop-down inside Petal, and the petal's INTERIOR, which is
     the fourth layer of the order of operations and the one nothing in the
     bloom had: shape, form and curl say what the sheet IS, and this says what
     is inside it. Nested rather than a top-level section because it is a
     treatment of the blade, the Lobes / Serration shape.

     DECLARED HERE, AFTER "Petal roles" AND ALL NINE OF ITS CHILDREN, AND NOT
     BESIDE `roles` WHERE IT READS AS BELONGING. The panel builds a section
     INSIDE its parent's <details>, so a sibling declared between a parent and
     that parent's children renders AFTER the whole subtree — route (a)'s
     order clause caught exactly that (declared `...roles>infill>labellumGroup`
     and built `...roles>labellumGroup>...>petal9>infill`), which is that
     clause doing the job it exists for. The declaration order IS the render
     order, so a nested section goes after its elder sibling's LAST
     DESCENDANT, never after the sibling itself. */
  { id: 'infill', label: 'Infill', open: false, parent: 'petal' },
  /* THE TUBE (corolla fusion) — a drop-down inside Petal, after Infill, with
     Fusion (h and BLEND) nested in it. A PLACEMENT MADE WITHOUT A RULING: the
     rulings name the controls and their tier, not their section; it is one
     `parent` field to move. Both sections SAY why they are hidden. */
  { id: 'tube', label: 'Tube', open: false, parent: 'petal', hiddenReason: TUBE_UNAVAILABLE },
  { id: 'tubeFusion', label: 'Fusion', open: false, parent: 'tube', hiddenReason: TUBE_ALL_FREE },
  /* THE SURFACE TEXTURE (T3) — a drop-down inside Petal, after the Tube and
     its child (a nested section goes after its elder sibling's LAST
     descendant). A PLACEMENT MADE WITHOUT A RULING: one `parent` field to
     move. */
  { id: 'texture', label: 'Texture', open: false, parent: 'petal' },
  /* HEAD (session 18, Eva Sep 5) — the shape of the junction the feet sit
     on: a CAP (flat at Head rise 0, a hemisphere at 1) or a full SPHERE.
     A NEW SECTION rather than a slider bolted onto Arrangement or a fifth
     placement (Eva's ruling): Arrangement is how petals distribute in the
     plane, Center is the ornament at the pole, and neither is "is the head
     flat, domed or a sphere". `headRise` moved here from ARRANGEMENT —
     presentation only, `section` is never persisted — as the cap's own
     sub-control, on session 16's PETAL FORM / PETAL CURL precedent (a
     registry-driven section move asserted 0 moved).

     TWO VALUES, NOT THREE, and the reason is a measurement (Phase A, Q5):
     a FLAT / DOMED / SPHERICAL enum with `headRise` as DOMED's sub-control
     would resolve 35 phase13 rows and 42 live rows that pin `headRise`
     above zero with no hub-shape value to a FLAT default and build them
     flat — a predeclared partition of 35, or a hidden-and-not-inert slider.
     CAP carries `headRise` and is the default, so its predicate is TRUE on
     every pre-existing row and the move is 0 moved by construction. Neither
     value is called "dome", which is what dissolved the collision with the
     since-retired `centerStyle`'s DOME (the ornament, gone in session 20). */
  { id: 'head', label: 'Head', open: false },
  /* ===================================================================
     CENTER — A CONTAINER, NOT A CONTROL (Eva, Sep 6, session 23). The
     reproductive parts are parts of ONE thing, and until this session they
     sat at top level beside PETAL SHAPE as though they were peers of the
     petals. They are now two drop-downs inside "Center", directly below
     HEAD — the shape "Petal roles" already has: a parent holding only child
     sections, no sliders of its own.

     IT HAS NO VALUE AND NO `NONE`, on purpose. "No centre" is what a visitor
     sees when both parts are off (stamens 0, style NONE), and that state is
     already reachable through the parts themselves; a NONE on the container
     would be a SECOND definition of the same state — the registration
     failure this project has cleaned up twice (the receptacle condition, the
     rim's two producers). So the container carries no control, no predicate
     and no read-out of its own: it is HIDDEN when and only when both parts
     are hidden (under SPHERE), by the one derived rule every section obeys —
     applyVisibility() reads its children, adds no declaration, and the panel
     gate asserts the derivation in both directions.

     WHY THE PARTS ARE DECLARED HERE, DIRECTLY AFTER THEIR PARENT (the
     session-21 note, carried): the generator appends a nested drop-down
     inside its parent's element, so the DOM's document order is parent then
     children, and the panel gate's census compares that order against THIS
     array. A child declared anywhere but immediately after its parent reads
     as out of order there (measured, session 21).

     PRESENTATION ONLY, 0 MOVED BY CONSTRUCTION: `section` and `parent` are
     never persisted and no geometry reads either; every control id, law,
     predicate and default is unchanged. The precedent is session 16's PETAL
     FORM / PETAL CURL split and session 18's Head move, both proved
     byte-identical across the frozen baseline — the same two guarantees are
     stated apart in docs/bloom-session-23-outcome.md.

     WHAT "OFF" MEANS, said on the parts' own read-outs (Eva, Sep 6): setting
     the count to 0 or the style to NONE HIDES the part's sub-controls and
     makes them inert, and it KEEPS their values — turning the part back on
     restores them. That behaviour already existed and nothing announced it,
     so it read as destructive. The two read-outs now say so, with the kept
     values, at the moment the visitor turns the part off. NOT a mute: a
     control that is visible and not building is the mirror of the defect the
     panel gate exists to catch, so the sub-controls stay hidden AND inert.

     `open: false` — ARRANGEMENT holds the one first-load open. Inside the
     container the accordion rule holds one level down: opening Gynoecium
     closes Androecium and leaves Center open. */
  { id: 'center', label: 'Center', open: false },
  /* ANDROECIUM (session 21, phase 2 B2) — the stamens: the first of the
     reproductive parts the retired CENTER section was standing in for
     (session 20). Correct botanical naming (Eva): the androecium is the
     filaments and anthers; the gynoecium (style and stigma) is B3 and its
     own drop-down beside this one. Hidden whole under SPHERE by every
     control's predicate. */
  { id: 'androecium', label: 'Androecium', open: false, parent: 'center' },
  /* GYNOECIUM (session 22, phase 2 B3) — the style and its stigma, the
     second reproductive part and the last piece of the centre. Its own
     drop-down, on the session-21 note above: each part independently present
     or absent. Hidden whole under SPHERE by every control's predicate. */
  /* THE TIP SECTIONS (session 29's Tip, session 30's pair) are declared
     below Gynoecium — a drop-down INSIDE each part and therefore the panel's
     third level, which session 27 made legal by lifting the nesting bound
     and replacing it with the precedence check the declaration relies on.
     WHY A SECTION RATHER THAN SEVEN MORE ROWS IN THE PART: the part's own
     rows describe WHERE its rods are and how long; the seven describe the
     shape of one small solid at the end of each — the "Petal roles" shape
     one level further in. */
  /* THE ANTHER'S TIP SECTION (session 30) — one statement per instance,
     `tipSection()`, so a tip with controls and no drop-down cannot happen:
     the Anther inside Androecium (session 29's `tip`, renamed — `section` is
     never persisted, so the id is free). Two sections labelled "Tip" would
     have shared a name on screen, which the panel gate refuses; each is named
     for the part it shapes. DECLARED IN RENDER ORDER — directly after its
     parent, as the DOM will nest it — because the panel gate's census
     compares document order against this array. */
  tipSection('anther'),
  { id: 'gynoecium', label: 'Gynoecium', open: false, parent: 'center' },
  /* THE STIGMA'S TIP SECTION — the same statement, inside Gynoecium. */
  tipSection('stigma'),
  /* STEM sits below CENTER, and it did sit directly below HEAD before the
     leaf tip-shape session: Eva's ruled top-level order is Arrangement,
     Petal, Head, Center, Stem, Part thickness. What it attaches to is
     unchanged — the petals join the hub, the hub joins the stem. It holds
     its two controls, and since that session it also holds LEAVES as a
     nested drop-down: a leaf exists only where a stem does, so the nesting
     states a dependency that was already real (`leafPresent` reads
     `stemLength`). Stem > Leaves > Serration is the panel's second third
     level, beside Center > Androecium > Anther. */
  /* SEPALS (part 1) — a TOP-LEVEL section after Center and before Stem (Eva's
     order), with three children mirroring Petal's own: shape, form, curl. A
     sepal is a petal, and its panel says so in the same three drop-downs. The
     rim family (lobes, fringe, the squared end) is part 2 and is not here. */
  { id: 'sepals', label: 'Sepals', open: false },
  { id: 'sepalShape', label: 'Sepal shape', open: false, parent: 'sepals' },
  { id: 'sepalForm', label: 'Sepal form', open: false, parent: 'sepals' },
  { id: 'sepalCurl', label: 'Sepal curl', open: false, parent: 'sepals' },
  { id: 'stem', label: 'Stem', open: false },
  /* THE HUB is Eva's word for the head-to-stem connector (the code's join). It
     sits under STEM, sibling to LEAVES, because its controls are inert without
     a stem — a child of the thing they depend on, the LEAVES precedent. This
     placement is a ruling made without Eva at the preview; she may move it. */
  { id: 'hub', label: 'Hub', open: false, parent: 'stem' },
  /* LEAVES sit below STEM because that is what they attach to — the petals
     join the hub, the hub joins the stem, the leaves join the stem. SERRATION
     is a drop-down INSIDE it, the antherTip / stigmaTip precedent: it is the
     leaf's own edge treatment and not a second top-level family. */
  { id: 'leaves', label: 'Leaves', open: false, parent: 'stem' },
  /* LEAFLETS (leaf/stem build S3): a compound leaf's own tree, a drop-down
     inside Leaves beside Serration — the Leaves > Serration shape, one more
     child of the part it belongs to. Declared BEFORE Serration because the
     leaf's structure comes before its edge; the census reads this order. */
  { id: 'leafLeaflets', label: 'Leaflets', parent: 'leaves', open: false },
  /* LOBES (leaf/stem build S4): the lobed leaf's own chevron, a drop-down
     inside Leaves beside Leaflets — one more child of the part it belongs to,
     declared after Leaflets and before Serration (structure before edge). */
  { id: 'leafLobes', label: 'Lobes', parent: 'leaves', open: false },
  { id: 'leafSerration', label: 'Serration', parent: 'leaves', open: false },
  /* THE INFLORESCENCE — a NEW TOP-LEVEL SECTION AFTER STEM (Eva's ruling 2,
     `docs/bloom-inflorescence-discovery.md`), holding the law enum and the
     axis's own controls, with FLORET as a drop-down inside it for the two
     that describe the flower rather than the arrangement. The Leaves >
     Serration shape exactly: a part's own sub-family is a child, not a second
     top-level section.

     IT IS AUTHORED PLAINLY AND IS NOT GENERATED, and that is session 27's
     finding applied rather than ignored. Ruling 2's "generated `Level k`
     sections" is for the COMPOUND levels ruling 5 puts out of scope; at depth
     ONE a generator has a single instance, so "the levels cannot drift" is
     unobservable — which is precisely why session 27 deferred the tip's own
     generator to the session where a second instance existed. The day a
     second level lands, `TIP_DESCRIPTORS x TIP_INSTANCES` is the pattern and
     the panel gate's one-spec clause is the witness. */
  { id: 'inflorescence', label: 'Inflorescence', open: false },
  { id: 'floret', label: 'Floret', open: false, parent: 'inflorescence' },
  /* THE CENTER SECTION WAS RETIRED WITH THE A/B RIG (session 20, Eva's
     ruling Sep 5: the centre is the reproductive parts and nothing else) and
     is BACK AS A CONTAINER for exactly those parts (session 23), declared
     below HEAD above. `center` was never a control id and sections are not
     persisted, so the section id was never in RETIRED_IDS; the five control
     ids are, and the panel gate's retirement route now asserts that the
     container holds NO control of its own. The junction still never gets a
     section. */
  /* PART THICKNESS — renamed from "Material" (Eva, Sep 1), and THE ID MOVED
     WITH THE LABEL on purpose. An id that contradicts its label is a stored
     label-lie: it reads as a declaration, a later reader checks it and
     believes it, and this project's most repeated defect is a name for a
     thing that is not the thing. There is no saved-design debt to weigh
     against that — `section` is panel presentation, never persisted, and it
     is not a control id, so RETIRED_IDS does not apply and no migration is
     owed. (Were a section id ever to reach a saved design, that calculus
     inverts and the rename becomes a retirement.)

     WHAT THE NAME IS SLIGHTLY WRONG ABOUT, stated rather than discovered:
     this section also holds `footDelicacy`, which scales a WIDTH, not a
     thickness. It sits here because the three controls are one layer — the
     part's own material dimensions, the things that decide how delicate the
     printed object is — and because delicacy's width is what the area rule
     reads to size the ring. If the name ever reads wrong at the panel, the
     LABEL moves on one ruling and the id moves with it, exactly as it did
     here. Do not fix it by re-homing the control. */
  { id: 'thickness', label: 'Part thickness', open: false },
  /* ANDROECIUM and GYNOECIUM stood here, LAST, as top-level sections
     (sessions 21 and 22); since session 23 they are declared directly after
     their parent, "Center", above — the same census rule that put them last
     puts them there. */
];

/* WHAT A SECTION'S SUMMARY SAYS, at a given state — THE ONE OWNER, used by
   the app's generator and its refreshLabels(), by the panel gate's census and
   by the panel sheet. A section declares either a literal `label` or a
   `labelFrom(ui)`; verifySections() below refuses both and neither. The
   derived form exists for exactly one section today (the rosette's hood
   group, whose petal number moves with petalCount) and is written once here
   rather than as `s.labelFrom ? ... : ...` in four files. */
export function sectionLabel(section, state) {
  return section.labelFrom ? section.labelFrom(state) : section.label;
}

/* THE SECTION/CONTROL RELATION, checked at module load rather than trusted.
   Throws, deliberately and loudly: a control naming a section that does not
   exist would otherwise be appended to nothing and vanish from the panel
   while every gate that sets values by id kept passing — a control that
   builds, exports and cannot be reached is the "shipped means reachable"
   defect exactly, and it would be introduced by a typo. Every importer gets
   this for free (the app, both gates, every shot tool), so the check cannot
   be the one thing a run forgot to do. The full render census — that each
   control appears in the DOM exactly once, in the right section, in order —
   needs a browser and lives in tools/verify-bloom-panel.mjs. */
export function verifySections(controls = CONTROLS, sections = SECTIONS) {
  const bad = [];
  /* The defaults of the CONTROLS PASSED IN, not the module's — this runs at
     module load before DEFAULTS exists, and a caller handing in its own
     control set should have its labels evaluated against that set. */
  const defaultsOf = (cs) => Object.fromEntries(cs.map((c) => [c.id, c.default]));
  const ids = new Set();
  for (const s of sections) {
    if (ids.has(s.id)) bad.push(`duplicate section id "${s.id}"`);
    ids.add(s.id);
    if (typeof s.open !== 'boolean') bad.push(`section "${s.id}" must declare a literal boolean \`open\``);
    /* EXACTLY ONE OF `label` / `labelFrom`. A section with both would show the
       derived text while the literal sat there reading as a declaration —
       the stored label-lie this project retires ids over — and one with
       neither renders an empty summary. sectionLabel() is the one reader. */
    const hasLabel = typeof s.label === 'string' && s.label.length > 0;
    const hasFrom = typeof s.labelFrom === 'function';
    if (hasLabel === hasFrom) bad.push(`section "${s.id}" must declare exactly one of a literal \`label\` or a \`labelFrom(ui)\` — it declares ${hasLabel && hasFrom ? 'both' : 'neither'}`);
    else if (hasFrom && typeof s.labelFrom(defaultsOf(controls)) !== 'string') bad.push(`section "${s.id}"'s labelFrom(DEFAULTS) did not return a string`);
    /* A hiddenReason is a predicate plus a derived sentence, on a NESTED
       section only (the caption renders inside the parent, where the hidden
       drop-down would be). */
    if (s.hiddenReason !== undefined) {
      const r = s.hiddenReason;
      if (!s.parent) bad.push(`section "${s.id}" declares a hiddenReason but no parent — a caption needs a section to sit in`);
      if (!r || typeof r !== 'object' || !r.when || typeof r.when !== 'object') bad.push(`section "${s.id}"'s hiddenReason must carry a \`when\` predicate`);
      if (!r || typeof r.text !== 'function') bad.push(`section "${s.id}"'s hiddenReason must carry a \`text(ui)\` function`);
    }
  }
  /* THE ACCORDION'S OWN INVARIANT, checked where the literals live. The panel
     opens at most one section at a time, so two `open: true` rows would
     declare a first-load state the UI cannot hold — the generator would build
     it and the first toggle would silently correct it, which is a panel whose
     shipped appearance disagrees with its own registry until someone clicks.
     Zero is legal: every section shut is reachable by closing the open one. */
  /* AT MOST ONE OPEN PER SIBLING GROUP, which is the accordion's rule stated
     where the literals live. It used to be "at most one in the whole array";
     nesting makes that too strong — a child drop-down may be open inside its
     open parent, and the two are siblings of nothing. Grouping by `parent`
     (top-level sections share the group `null`) says the same thing about the
     top level and the right thing about each nested set. */
  const byParent = new Map();
  for (const s of sections) {
    const k = s.parent ?? null;
    if (!byParent.has(k)) byParent.set(k, []);
    byParent.get(k).push(s);
  }
  for (const [k, group] of byParent) {
    const opens = group.filter((s) => s.open === true).map((s) => s.id);
    if (opens.length > 1) {
      bad.push(`the panel is an accordion, so at most ONE section may declare open: true among siblings${k === null ? ' at the top level' : ` of "${k}"`} — found ${opens.length} (${opens.join(', ')})`);
    }
  }
  /* A PARENT MUST EXIST, AND IT MUST BE DECLARED BEFORE ITS CHILD. THE
     TWO-LEVEL BOUND IS LIFTED (session 3a of the tip plan; Eva's Q7, Sep 6).

     WHAT THE BOUND SAID, and why it is gone: it refused a grandchild because
     `applyVisibility()` and the panel gate were "written for one level". That
     was re-verified from source before it was lifted, and it is NOT what
     either one turned out to say. applyVisibility() builds a `childrenOf` MAP
     and walks SECTIONS BACKWARDS, so a section settles before anything that
     reads it; the panel gate's `ancestorsOf` is a WHILE LOOP; its census
     compares `querySelectorAll('details')` — document order, which is a
     pre-order walk at any depth — against the SECTIONS array; and
     `wantSectionHidden()` reads each child's OWN answer rather than
     re-deriving it, so the rule composes upward one level at a time. All four
     are depth-general already. (Two places in the gate genuinely were one
     level deep and are fixed with this: the witness-through-a-child test and
     the on-screen filter. Neither is in the census.)

     WHAT THEY ALL ACTUALLY NEED IS AN ORDER, AND NOTHING CHECKED IT. Every
     one of those instruments is correct exactly when a section is declared
     AFTER its parent — the backwards walk settles children first only if
     children come later, and bloom.js's generator appends into
     `sectionEls[s.parent]`, which must already exist. That was a CONVENTION,
     stated in three comments and enforced by none of them: bloom.js said "so
     there is no ordering to get wrong here" and cited this function, which
     never looked. A child declared before its parent passed here and crashed
     the panel build. So the refusal is replaced by the check the code was
     always leaning on, and it is strictly stronger than what it replaces —
     it also makes a cycle and a self-parent unreachable, both of which the
     old depth clause caught only by accident and only at two levels.

     IT IS NOT THE FULL DECLARATION CONVENTION. "Immediately after its
     parent" — a contiguous subtree — is what makes the DOM's document order
     equal the array's order, and the panel gate's census is the one owner of
     that: it compares the two strings and fails by name. This clause is the
     weaker half the app itself cannot run without, checked where the literals
     live; the census is the other half, checked where the DOM is. */
  const declaredAt = new Map(sections.map((s, i) => [s.id, i]));
  for (const [i, s] of sections.entries()) {
    if (s.parent === undefined || s.parent === null) continue;
    if (s.parent === s.id) { bad.push(`section "${s.id}" declares itself as its own parent`); continue; }
    const at = declaredAt.get(s.parent);
    if (at === undefined) bad.push(`section "${s.id}" names parent "${s.parent}", which is not in SECTIONS`);
    else if (at > i) bad.push(`section "${s.id}" is declared at index ${i}, before its parent "${s.parent}" at ${at} — a parent must come first: bloom.js appends a nested drop-down into its parent's element, and applyVisibility() walks SECTIONS backwards so a child settles before the parent that reads it`);
  }
  const used = new Set();
  for (const c of controls) {
    if (!c.section) bad.push(`control "${c.id}" declares no section`);
    /* `enabledWhen` (T3) is the SECOND gating field, and a greyed control
       says WHY on its read-out: a row that declares one owes a reason. */
    if (c.enabledWhen !== undefined) {
      if (typeof c.disabledReason !== 'function') bad.push(`control "${c.id}" declares \`enabledWhen\` with no \`disabledReason\` function — a greyed control says why`);
      try { evalPredicate(c.enabledWhen, defaultsOf(controls)); } catch (e) { bad.push(`control "${c.id}"'s \`enabledWhen\` does not evaluate: ${e.message}`); }
    }
    else if (!ids.has(c.section)) bad.push(`control "${c.id}" names section "${c.section}", which is not in SECTIONS`);
    else used.add(c.section);
    /* EVERY CONTROL CARRIES A `visibleWhen`, and "never gated" is the explicit
       `{ all: [] }` sentinel rather than an absent field (the sphere-channel
       session, Sep 14, on its own defect). Retiring a predicate and simply
       DROPPING the field left `stemLength` the one control in 112 without one;
       evalPredicate and predicateDrivers both read `pred == null` as "shown,
       no drivers" and were fine, but the panel gate reads the SHAPE directly
       and died on `x.visibleWhen.id` — a TypeError two hours into CI where the
       registry could have named it at module load. A missing element must be a
       red check, never a crash. The sentinel also says the absence is
       DELIBERATE, which an omitted field cannot. */
    if (c.visibleWhen === undefined) bad.push(`control "${c.id}" declares no \`visibleWhen\` — a control that is never gated declares the \`{ all: [] }\` sentinel, which is what every other ungated control carries; an omitted field is indistinguishable from a forgotten one`);
    /* THE KIND IS ONE OF THE THREE, and a CURVE carries a spec its own default
       satisfies and an owning length that is a live slider (the curve-editor
       session). Checked here, at module load, because a kind no reader has an
       arm for throws at panel build, and a curve whose default the shape rule
       refuses would load a page whose first edit is refused for a reason the
       visitor never caused. */
    if (!CONTROL_KINDS.includes(c.kind)) bad.push(`control "${c.id}" has kind "${c.kind}" — not one of ${CONTROL_KINDS.join(' / ')}`);
    if (c.kind === 'curve') {
      for (const p of curveSpecProblems(c.curve, c.default)) bad.push(`curve control "${c.id}" ${p}`);
      const own = c.curve && controls.find((o) => o.id === c.curve.owner);
      if (c.curve && (!own || own.kind !== 'slider')) bad.push(`curve control "${c.id}" names owner "${c.curve.owner}", which is not a slider here — its points are fractions of a LENGTH control`);
      if (c.validate !== undefined && typeof c.validate !== 'function') bad.push(`curve control "${c.id}"'s \`validate\` must be a function (candidate, ui) => null | reason`);
    }
  }
  /* An EMPTY section is a failure, not a tidy placeholder for later work: it
     renders as a header that opens onto nothing, and the reason it is empty is
     almost always that the controls meant for it name something else. A parent
     satisfies this with CHILD SECTIONS instead of controls — "Petal roles"
     holds the per-petal drop-downs and no sliders of its own — so the check is
     "holds something", not "holds controls". */
  const hasChildren = new Set(sections.filter((s) => s.parent).map((s) => s.parent));
  for (const s of sections) {
    if (!used.has(s.id) && !hasChildren.has(s.id)) bad.push(`section "${s.id}" has neither controls nor child sections`);
  }
  /* RETIRED IDS — the reservation, checked (session 20; the flower's
     verify-registry-sync set, the halves that can run at module load). A
     retired name may come back as a live control id, as an OPTION VALUE of a
     live choice (the same silent corruption one level down), as a DEFAULTS
     key (defaultsOf() derives DEFAULTS from the controls, so this is the
     same check stated at the consumer), or as a section id (a section id is
     not persisted today; the day one is, a collision here is the same
     defect). Each entry must carry an id, a retiredAt session and a why of
     some length — a reservation nobody can evaluate is the permanentHidden
     flag again. The executable-reference half needs the SOURCE and lives in
     the panel gate's retirement route. */
  const seenRetired = new Set();
  const defaults = defaultsOf(controls);
  for (const r of RETIRED_IDS) {
    if (!r || typeof r.id !== 'string' || !r.id) { bad.push(`RETIRED_IDS entry ${JSON.stringify(r)} has no id`); continue; }
    if (seenRetired.has(r.id)) bad.push(`RETIRED_IDS lists "${r.id}" more than once`);
    seenRetired.add(r.id);
    if (!Number.isInteger(r.retiredAt)) bad.push(`RETIRED_IDS "${r.id}": retiredAt must be the integer session it was retired in`);
    if (!('schema' in r)) bad.push(`RETIRED_IDS "${r.id}": must state \`schema\` (null until a persisting feature exists; then the schema version whose migration deletes the key)`);
    if (!r.why || String(r.why).trim().length < 20) bad.push(`RETIRED_IDS "${r.id}": needs a why — a reservation nobody can evaluate is a claim with no grounds`);
    if (controls.some((c) => c.id === r.id)) bad.push(`retired id "${r.id}" is a live control — a retired id may never be reused; every design saved before it was retired still carries a value under this name`);
    if (Object.prototype.hasOwnProperty.call(defaults, r.id)) bad.push(`retired id "${r.id}" is a DEFAULTS key`);
    /* AN EXACT MIGRATION MUST LAND ON LIVE CONTROLS, and on more than none —
       a migrateTo naming a retired or unknown id would hand the consumer a key
       it refuses, and an empty one would be the delete-only "migration" that
       this list's own header forbids standing in for an exact one. Checked
       against the REGISTRY's own controls only: the panel gate's nesting route
       hands this function written-down fixture controls to ask about SECTIONS,
       and a fixture that does not carry the swelling is not a statement about
       the retirement (the collision checks above stay on the passed set,
       where a fixture can only ever pass them). */
    if ('migrateTo' in r && controls === CONTROLS) {
      if (!Array.isArray(r.migrateTo) || !r.migrateTo.length) bad.push(`RETIRED_IDS "${r.id}": migrateTo must be a non-empty list of live control ids — an exact migration replaces the value, it never just deletes it`);
      else for (const k of r.migrateTo) if (!controls.some((c) => c.id === k)) bad.push(`RETIRED_IDS "${r.id}": migrateTo names "${k}", which is not a live control`);
    }
    if (ids.has(r.id)) bad.push(`retired id "${r.id}" is a section id`);
    for (const c of controls) {
      for (const o of c.options || []) if (String(o.value) === r.id) bad.push(`retired id "${r.id}" collides with option value "${o.value}" on live control "${c.id}" — a retired name reused as a value is the same silent corruption`);
    }
  }
  if (bad.length) throw new Error(`bloom-registry: section declaration is broken:\n  - ${bad.join('\n  - ')}`);
  return true;
}

/* THE CONTROLS.

   ROLE is a first-class field, not a comment. The flower project's junction
   controls carried `role: "junction"` while driving PETAL geometry, and the
   three-way split (junction / ornament / petal) was discovered late and
   expensively. Here the split is declared from the first centre control:

     petal        the blade itself
     arrangement  where the petals sit (the whorl, and now its radius)
     center       the DESIGNED mass at the heart — user-chosen, optional

   There is deliberately NO `role: "junction"` row and there never will be one.
   The junction (buildHubInto) is derived plumbing: unconditional, sized from
   what feeds it, exposed nowhere. Centre and junction are different things
   (charter: "Junction != center ornament"); conflating them cost the flower
   several cycles, so they cannot even share a vocabulary here.

   PHASE-1 exposure ruling (Eva, Aug 31): petalCount, petalLength, petalWidth,
   petalTilt — all Standard.

   PHASE-2 exposure rulings (Eva, Aug 31), both re-decided at the phase
   boundary exactly as the charter parked them:

   - `spread` EXPOSES the foot-ring radius. Phase 1 derived it by the area rule
     and hid it, on the stated grounds that a spread-out ring would have
     nothing in its middle but plumbing. The designed centre now occupies that
     middle, so the reasoning expired and the control ships. spread is a SCALE
     FACTOR over the derived radius, applied inside footRing() and nowhere
     else — the area rule still sizes the circle, spread only opens or closes
     it. Below 1.00 the ring is TIGHTER than the area rule's derived radius —
     feet crowd and overlap, and at the extreme they cross the axis. That is
     reachable on purpose (Eva's ruling: the area rule is a reference, not a
     cage) and it stays watertight and connected, because the feet are closed
     solids over a hub that still spans the ring.

     THE DEFAULT IS 2.00, AND IT WAS 1.00 FOR ONE COMMIT. Two different things
     happened, in order, and collapsing them would lose the evidence for both:
       1. The control LANDED at 1.00, where the multiply is exact in IEEE-754
          (x * 1.0 === x) and every pre-existing export was therefore
          bit-identical by construction — the convention that a new control
          defaults to current behaviour, measured at 0 of 47 configs moved.
       2. Eva then RULED the default to 2.00 (Aug 31). That is a deliberate
          change to the shipping design, not a new control, and it is expected
          to move every export that inherits it. It moved exactly the 57 of 76
          matrix rows that inherit the default and left all 19 that pin spread
          explicitly bit-identical — a two-sided set equality, not a "mostly
          as expected". Why: at 1.00 the foot ring is 4.42 mm against a 35 mm
          petal, and eight 6.4 mm feet tile straight over it, so the centre —
          any centre — is buried under the petal bases. The archetypes only
          become legible above roughly 2x. A default that hides the thing the
          panel just exposed is the wrong default.
     There is no migration to write and no schema to bump: the bloom persists
     no designs yet (see RETIRED_IDS above), so no saved value can be
     misread. The first feature that persists a design inherits that debt.

   - `centerStyle` WAS an A/B rig, then a shipped aesthetic (DISC the default,
     Eva, Aug 31), and is RETIRED (session 20, Eva's ruling Sep 5, phase 2 B1)
     with its three styles, its four sub-sliders and its section. Both halves
     of the history are in docs/bloom-charter.md; the five ids are reserved in
     RETIRED_IDS above. The centre is the reproductive parts and nothing else;
     the shipping default is the bare hub apex until the androecium lands.

   Everything else about the whorl (height, sizeRamp, angleRamp, phase) is
   still a derived value or a constant, per "derive, don't expose".

   `visibleWhen: { all: [] }` is the explicit always-true predicate, stated
   rather than omitted so every row declares its own visibility. A sub-control
   is gated on the choice that enables it — the Lace pattern (the flower calls
   the field `enabledWhen`; this registry has exactly one gating field and it
   is `visibleWhen`, so there is one name, not two). */

/* THE UNIT WORD FOR THE DEPTH AXIS — one owner, read by the three read-outs
   that name it. A layered bloom stacks LAYERS; a continuous one winds TURNS,
   and they are the same axis measured in the same units, which is exactly why
   `layerCount`, `layerSize` and `layerTilt` mean the same thing in both modes
   and need no reinterpretation. Three copies of this ternary would be three
   places for the two modes to drift apart in wording alone. */
const perDepth = (ui) => (String(ui.placement) === 'CONTINUOUS' ? 'turn' : 'layer');

/* WHAT FAN GROUP k IS RIGHT NOW, in the visitor's words — ONE owner, read by
   the four read-outs of each per-petal group below AND by the page's scope
   picker (Scoping-b), which names a FAN petal scope by the same number and
   the same membership so the picker and the groups it replaces cannot end up
   with two wordings. With a mirror-line petal group 1 is that single petal
   and group k>1 is the pair k-1 steps out; without one, group k is the pair
   k out. (Was a closure inside the per-petal block; moved, not reworded.) */
export function fanGroupSaid(k, ui) {
  const centre = String(ui.fanCenterPetal) === 'ON';
  if (centre && k === 1) return 'the mirror-line petal';
  const out = centre ? k - 1 : k;
  return out === 1 ? 'the inner pair' : `the pair ${out} out from the line`;
}

/* THE SCOPE TOGGLES' READ-OUTS (Scoping-b) — what the builder was handed and
   what it built from it, never what the panel thinks: `shown.scopes` is
   buildBloomInto's own summary (the layers and pairs that carry an offset,
   and whether the toggle that lets each container reach a petal was live). A
   record kept while its toggle is OFF is said to be kept — the "a part off
   keeps its settings" rule — because a visitor who switches the toggle back
   on gets it back. */
const scopeNames = (list, name) => list.map(name).join(', ');
/* An entry naming a layer or a pair this bloom does not build (`keptLayers` /
   `keptPetals` — the layer count fell, the fan lost a pair) is KEPT and inert:
   said as kept, never as "carries its own values", because the picker cannot
   list it (the review's finding: the first cut named such a layer and told the
   visitor to pick it). */
/* THE LAYER RING'S READ-OUT (#495) — from the PICKED layer's own ring record
   (footRing()'s, handed down as `shown.pickedRing` by the page): its own
   fraction or the derived one, in millimetres on the hub ring, and — where the
   build did not place the ring the visitor asked for — ASKED vs BUILT (a value
   past the range, from a file, is clamped; a ring past 1 grows the hub). With
   no layer picked there is nothing to read: a ring is a layer's own. */
function layerRingFmt(v, ui, shown) {
  const p = shown && shown.pickedRing;
  if (!p) return 'a layer\'s own — pick a layer in the bar above to place its ring';
  const R0 = p.R0, f = p.own ? p.own.built : p.derived;
  let t = `${f.toFixed(2)}x the hub ring = ${(R0 * f).toFixed(2)} mm`;
  if (p.own) {
    t += ` — ${p.name}'s OWN ring`;
    /* asked vs built, once, with every reason the build moved it (Dec 14: the
       floor and the range; Dec 16: the push with a grown rim, and the gap the
       grower keeps outside the pushed layers) */
    const why = [];
    if (p.own.floored) why.push(`FLOORED: the smallest ring this layer's feet fit is ${p.own.floorMm.toFixed(2)} mm — under it they cross the axis or the ring is narrower than a foot`);
    if (p.own.clamped && !p.own.floored) why.push(`CLAMPED to the range ${LAYER_RING_RANGE[0].toFixed(2)}-${LAYER_RING_RANGE[1].toFixed(2)}`);
    if (p.own.pushed) why.push(`PUSHED OUT WITH THE RIM ${p.own.pushed.from.toFixed(2)}x -> ${p.own.pushed.to.toFixed(2)}x: another layer's ring grew the hub`);
    if (p.own.gapped) {
      const gp = p.own.gapped, mm = `${gp.gapMm.toFixed(2)} mm`;
      why.push(`moved out ${gp.from.toFixed(2)}x -> ${gp.to.toFixed(2)}x to keep ${gp.by === 'floor' ? `one ring floor, ${mm} (the layers' own spacing is tighter)` : `the layers' own spacing, ${mm}`} outside layer ${gp.nearestLayer + 1}`);
    }
    if (why.length) t += ` · asked ${Number(p.own.asked).toFixed(2)}x, built ${p.own.built.toFixed(p.own.floored && !p.own.pushed ? 3 : 2)}x (${why.join('; ')})`;
  } else {
    t += ` — DERIVED (${p.ownWidth ? 'from its own width' : p.layer === 0 ? 'the rim' : 'the Shrink ramp'})${p.derived < LAYER_RING_RANGE[0] ? ` · under the slider's ${LAYER_RING_RANGE[0].toFixed(2)}, which cannot show it` : ''}; drag to give ${p.name} its own`;
    if (p.pushed) t += ` · moved OUT WITH THE RIM (${p.pushed.from.toFixed(2)}x -> ${p.pushed.to.toFixed(2)}x): another layer's ring grew the hub`;
  }
  if (p.grew) t += ` · the HUB GREW ${p.grew.fromMm.toFixed(2)} -> ${p.grew.toMm.toFixed(2)} mm to fit it`;
  return t;
}
/* A LAYER'S OWN PETAL COUNT'S READ-OUT (Nov 8) — from the PICKED layer's own
   ring record (footRing()'s `ownCount` and the whorl's count, handed down as
   `shown.pickedCount` by the page): its own count, or the global it takes; and
   ASKED vs BUILT where a file asked for a count off the integer grid or past
   the range. With no layer picked there is nothing to read. */
function layerPetalCountFmt(v, ui, shown) {
  const p = shown && shown.pickedCount;
  if (!p) return 'a layer\'s own — pick a layer in the bar above to give it its own petal count';
  if (!p.own) return `${p.global} — the GLOBAL Petals, live; drag to give ${p.name} its own count (set it back to ${p.global} to return it)`;
  let t = `${p.own.built} — ${p.name}'s OWN count (the global Petals is ${p.global})`;
  if (p.own.snapped) t += ` · asked ${p.own.asked}, built ${p.own.built} (SNAPPED to a whole count in ${LAYER_PETAL_COUNT_RANGE[0]}-${LAYER_PETAL_COUNT_RANGE[1]})`;
  if (p.sepalsFollow) t += ' · the sepals follow this outer whorl\'s count';
  return t;
}
const scopeToggleFmt = (kind) => (v, ui, shown) => {
  const sc = shown && shown.scopes;
  const list = sc ? ((kind === 'layers' ? sc.scopedLayers : sc.scopedPetals) || []) : [];
  const kept = sc ? ((kind === 'layers' ? sc.keptLayers : sc.keptPetals) || []) : [];
  const name = kind === 'layers'
    ? (k) => `Layer ${k + 1}`
    : (p) => `Petal ${p.slot + 1}${p.layer > 0 ? ` of layer ${p.layer + 1}` : ''}`;
  const n = list.length;
  const what = kind === 'layers' ? (n === 1 ? 'layer' : 'layers') : (n === 1 ? 'petal' : 'petals');
  const pick = kind === 'layers' ? 'a layer' : 'a petal (its mirror pair comes with it)';
  const absent = kind === 'layers' ? 'a layer this bloom does not build' : 'a pair this bloom does not build';
  if (String(v) !== 'ON') {
    const all = [...list, ...kept];
    return all.length ? `off — own values kept for ${scopeNames(all, name)}; they return when this is on` : `off — every ${kind === 'layers' ? 'layer' : 'petal'} takes the petal controls`;
  }
  const keptSaid = kept.length ? `; own values kept for ${scopeNames(kept, name)} (${absent}) — they return with it` : '';
  return (n ? `on — ${n} ${what} ${n === 1 ? 'carries its' : 'carry their'} own values (${scopeNames(list, name)}); pick ${pick} above the panel to edit it`
    : `on — pick ${pick} above the panel; the petal controls then set its own values`) + keptSaid;
};

/* THE TOP OF THE STAMEN SPREAD RANGE — one owner for the slider's `max` and
   for its read-out's "is the cap within reach" test (session 23). Not
   narrowed, not adaptive; see the row. */
const STAMEN_SPREAD_MAX = 6;

/* ===================================================================
   THE TIP DESCRIPTORS — seven, authored ONCE (session 30). Each row is the
   suffix the instance's id is built from (`${prefix}${suffix}`), the shared
   spec, an optional `outline: true` (gated on the instance's outline-live
   predicate rather than its presence), and a read-out that takes the
   instance for its words and its sibling ids. `default` here is the FAMILY
   default; an instance may override it ONLY for a suffix listed in
   TIP_PER_INSTANCE_DEFAULTS, and tipControls() refuses anything else, so a
   per-instance default that quietly reached a shared field is a load-time
   error rather than a drift. */
export const TIP_PER_INSTANCE_DEFAULTS = Object.freeze(['Lumps', 'Spread']);
const tipRec = (shown, t) => (shown && shown[t.part] ? shown[t.part][t.record] : null);
/* THE TIP SHAPE'S NAMES — one table for the simple leaf's control and the
   leaflets' own (`leafletTipShape`), the petal's six named states; `pointed`
   is what each control calls its own band around 1.30. */
const leafTipName = (n, pointed) => (n <= 0.70 ? 'acute'
  : n < 1.05 ? 'a straight point'
  : n < 1.45 ? pointed
  : n < 1.90 ? 'between pointed and the true ellipse'
  : n < 2.25 ? 'the true ellipse'
  : n < 2.80 ? 'width held, then turning'
  : 'the held-width round tip');
export const TIP_DESCRIPTORS = Object.freeze([
  { suffix: 'Size', kind: 'slider', min: TIP_SIZE_RANGE[0], max: TIP_SIZE_RANGE[1], step: 0.05, default: ANTHER_DIAMETER_FACTOR, label: 'Size',
    /* Q8's own reason, on the control: points are unreachable on a 1.92 mm
       tip, so without a real size slider the sharp end of every other control
       here is decorative. The millimetres come from the SHOWN build. */
    fmt: (v, ui, shown, t) => { const a = tipRec(shown, t); return `${Number(v).toFixed(2)}x ${t.rod}${a ? ` — ${a.diameter.toFixed(2)} mm across (${shown.mode})` : ''}`; } },
  { suffix: 'Elongation', kind: 'slider', min: TIP_ELONGATION_RANGE[0], max: TIP_ELONGATION_RANGE[1], step: 0.05, default: ANTHER_LENGTH_FACTOR, label: 'Elongation',
    /* THE FLOOR IS ON THE BAND, NOT AN ELLIPSOID (Q5, session 26): at an
       elongation of exactly 1 the cylinder between the two hemispheres has
       zero height, so the band is held at TIP_BAND_FLOOR of the tip's own
       radius — an elongation floor of 1.005, said at the bottom of the slider. */
    fmt: (v, ui, shown, t) => { const a = tipRec(shown, t); return `${Number(v).toFixed(2)}x its own diameter${a ? ` — ${a.length.toFixed(2)} mm long (${shown.mode})` : ''}`
      + (a && a.bandFloored ? ' · A SPHERE, and the band is FLOORED at a hundredth of a radius so no triangle has zero area' : ''); } },
  { suffix: 'Roundedness', kind: 'slider', min: TIP_ROUNDEDNESS_RANGE[0], max: TIP_ROUNDEDNESS_RANGE[1], step: 0.05, default: TIP_ROUNDEDNESS, label: 'Roundedness',
    /* ROUNDEDNESS IS THE ONLY PRODUCER OF THE CIRCLE (Q1), and at 1 it makes
       the two below it hidden AND inert — so this read-out says so, with
       their kept values (Eva, Sep 6: turning a part off keeps its settings). */
    fmt: (v, ui, shown, t) => (Number(v) === 1
      ? `a circle — the points (${ui[`${t.prefix}Points`]}) and the pinch (${Number(ui[`${t.prefix}Pinch`]).toFixed(2)}) are hidden and INERT here, kept, and return below 1`
      : `${Number(v).toFixed(2)} — the outline blended toward a circle`) },
  { suffix: 'Points', kind: 'slider', min: TIP_LOBES_RANGE[0], max: TIP_LOBES_RANGE[1], step: 1, default: TIP_LOBES, label: 'Points', outline: true,
    /* The lattice is DERIVED from this (tipSides), never exposed; the number
       the build used is printed from the SHOWN record rather than restated. */
    fmt: (v, ui, shown, t) => { const a = tipRec(shown, t); return `${v}-fold${a ? ` — revolved through ${a.sides} sides` : ''}`; } },
  /* THE PINCH (session 31, Eva's ruling — the old `sharpness` retired). The
     slider carries k and the geometry forms the exponent s = 2 / (1 + k)
     in ONE place (tipExponent): 1.00 is the polygon (the default, derived
     for its waist headroom — the reasoning and the export-mode numbers are
     at TIP_PINCH_DEFAULT in bloom-geometry.js), below 1 a rounded polygon,
     above 1 a star, and the circle (k = 0, the law's singular point) sits one
     step BELOW the minimum — roundedness 1 is the only producer of it, so no
     read-out branch here names "the circle's own exponent" any more. */
  { suffix: 'Pinch', kind: 'slider', min: TIP_PINCH_RANGE[0], max: TIP_PINCH_RANGE[1], step: 0.05, default: TIP_PINCH_DEFAULT, label: 'Pinch', outline: true,
    /* FULL RANGE, CLAMPED, TOLD — the spine curl's discipline. The floor is on
       the WAIST at R_min = MIN_FEATURE_MM / 2 and carries UNMEASURED verbatim
       because nothing in this project has been printed; on the pinch it is a
       CAP, so the clamp reads "to a smaller pinch from a larger one". */
    fmt: (v, ui, shown, t) => {
      const a = tipRec(shown, t), n = Number(v);
      const head = n < 1 ? `${n.toFixed(2)} — a rounded polygon` : n === 1 ? '1.00 — the polygon' : `${n.toFixed(2)} — pinched inward: a star`;
      if (!a) return head;
      return `${head} · waist ${a.waistMm.toFixed(2)} mm (${shown.mode})`
        + (a.underFloor ? ` — THE WHOLE TIP is under the ${TIP_MIN_RADIUS_MM.toFixed(2)} mm floor, told, never refused (UNMEASURED — no coupon has been printed)`
          : a.pinchFloored ? ` — CLAMPED to ${a.shape.pinch.toFixed(2)} from ${a.pinchAsked.toFixed(2)}, the ${TIP_MIN_RADIUS_MM.toFixed(2)} mm floor (UNMEASURED — no coupon has been printed)`
          : ` — clear of the ${TIP_MIN_RADIUS_MM.toFixed(2)} mm floor (UNMEASURED — no coupon has been printed)`);
    } },
  { suffix: 'Lumps', kind: 'slider', min: TIP_LUMPS_RANGE[0], max: TIP_LUMPS_RANGE[1], step: 1, default: 1, label: 'Lobes',
    /* One lump is the PILL (A1); three at 40° the TRIFID (S2) — the same law
       for both owners. At a spread of 0 lumps above one are COINCIDENT:
       duplicate geometry, told rather than refused, because a spread with a
       non-zero minimum would put the anther's own default out of reach. */
    fmt: (v, ui, shown, t) => (Number(v) === 1 ? 'one — the pill' : `${v} sharing ${t.rod}'s end${Number(ui[`${t.prefix}Spread`]) === 0 ? ', COINCIDENT at a spread of 0 (duplicate geometry — told, never refused)' : ''}`) },
  { suffix: 'Spread', kind: 'slider', min: TIP_SPREAD_DEG_RANGE[0], max: TIP_SPREAD_DEG_RANGE[1], step: 5, default: 0, label: 'Lobe spread',
    /* NOT gated on the lobe count: at one lobe a spread above 0 LEANS the tip
       off its rod, a shape and not a dead slider (DEAD-is-not-INVISIBLE). */
    fmt: (v, ui, shown, t) => (Number(v) === 0
      ? (Number(ui[`${t.prefix}Lumps`]) === 1 ? `on ${t.rod}'s own axis` : `all on ${t.rod}'s own axis — COINCIDENT (duplicate geometry, told)`)
      : `${v}° off ${t.rod}${Number(ui[`${t.prefix}Lumps`]) === 1 ? ' — one lobe, leaning' : ''}`) },
]);
/* THE GENERATOR — one instance in, seven rows out. Every row carries
   `family: 'tip'` and its `suffix` so the gates can find the instanced set by
   declaration rather than by regex alone. */
export function tipControls(t) {
  for (const k of Object.keys(t.defaults)) {
    if (!TIP_PER_INSTANCE_DEFAULTS.includes(k)) throw new Error(`tip instance "${t.prefix}" overrides the default of ${k}, which is a SHARED field — only ${TIP_PER_INSTANCE_DEFAULTS.join(' and ')} may differ between the two tips`);
    if (!TIP_DESCRIPTORS.some((d) => d.suffix === k)) throw new Error(`tip instance "${t.prefix}" overrides the default of ${k}, which is not a tip descriptor`);
  }
  return TIP_DESCRIPTORS.map((d) => ({
    id: `${t.prefix}${d.suffix}`, section: t.section, kind: d.kind, min: d.min, max: d.max, step: d.step,
    default: Object.prototype.hasOwnProperty.call(t.defaults, d.suffix) ? t.defaults[d.suffix] : d.default,
    label: d.label, fmt: (v, ui, shown) => d.fmt(v, ui, shown, t),
    tier: 'standard', role: 'center', visibleWhen: { ref: d.outline ? t.outlineLive : t.present },
    family: 'tip', suffix: d.suffix,
  }));
}

/* THE HUB CONTROLS' UMBEL NOTE (Oct 27): on an umbel they shape the junctions —
   with the head OFF that is all they shape, said on the control itself. */
export function umbelJunctionNote(ui) {
  if (!ui || String(ui.inflorescence) !== 'UMBEL' || !(Number(ui.stemLength) >= 1)) return '';
  const headOff = String(ui.umbelHead ?? 'OFF') !== 'ON';
  const mop = String(ui.umbelDepth ?? '1') === '2';
  return ` · shapes the UMBEL SWELLING${mop ? 'S (the stem top and every ray tip)' : ' (the stem top)'}${headOff ? ' — the head is OFF, so that is all it shapes' : ' as well as the head\'s own hub'}`;
}
export const CONTROLS = [
  { id: 'petalCount', section: 'arrangement', kind: 'slider', min: 3, max: 40, step: 1, default: 8,
    /* CLAMPED AND TOLD, ON THE CONTROL (the sphere-stem session). On a SPHERE
       with a stem, petals the stem would pass through are NOT BUILT — so this
       slider's own number stops being the number of petals on the object, and
       the first place anyone would notice is here. The count is the OWNER's
       (`stemOmission`, the builder's own record); the reason is one line down
       in the read-out's STEM CHANNEL line, which is where the slots and the
       clearance are named. Absent wherever the question does not arise. */
    label: 'Petals', tier: 'standard', role: 'petal',
    fmt: (v, ui, shown) => {
      const ch = shown && shown.stemChannel;
      /* A LAYER THAT OWNS ITS PETAL COUNT (Nov 8) is not this slider's: say
         which whorls are, and what each carries */
      const pc = shown && shown.counts;
      const own = pc && pc.owned ? ` — per whorl ${pc.whorlCounts.join(' / ')}: ${pc.ownedLayers.map((L) => `${pc.name} ${L + 1}`).join(', ')} own${pc.ownedLayers.length === 1 ? 's' : ''} its count, the rest take this one` : '';
      if (!ch || !ch.omitted.length) return `${v}${own}`;
      return `${v} asked — ${ch.built} BUILT, ${ch.omitted.length} not (the stem passes through them; see STEM CHANNEL)${own}`;
    },
    /* HIDDEN UNDER FAN, and it is the layerPhase treatment rather than a
       reinterpretation (Eva's ruling, Sep 2). A fan's petal count is DERIVED —
       2 * perSide + a mirror-line petal — so this slider has no job there.
       Reusing it as "petals per side" was costed and rejected: a stored 8
       would render as 8 petals under RADIAL and 17 under FAN, which is a label
       lie on a PERSISTED key, and switching RADIAL -> FAN at 40 would ask for
       81 petals, past every measured extreme. Making it the TOTAL instead was
       also rejected — the toggle fixes the count's PARITY, so the two controls
       would fight. What the visitor loses is a number, and the read-out prints
       the derived total so it is still on screen. Named gate rows assert this
       is hidden AND inert: FAN at petalCount 40 must be bit-identical to FAN
       at petalCount 8. */
    visibleWhen: { all: [{ not: { id: 'placement', oneOf: ['FAN'] } }, { ref: 'headPresent' }] } },
  /* BIG PETALS (Oct 21 — Eva's ruling 1): the maximum is 100 mm, the default
     does not move. A petal past the reference length (the default, 35 mm,
     `ROOT_TAPER_REF_MM`) thickens at its root by the cantilever law
     (`petalRootTaper`, ruling 2), and the read-out says how thick — the
     derived quantity printed beside the asked one, one expression in the
     geometry and none here. */
  { id: 'petalLength', section: 'shape', kind: 'slider', min: 20, max: 100, step: 1, default: 35,
    label: 'Petal length', tier: 'standard', role: 'petal',
    fmt: (v, ui) => {
      const rt = petalRootTaper(Number(v));
      if (rt === null) return `${v} mm`;
      const sheet = ui ? Number(ui.sheetThickness) : 1.2;
      return `${v} mm · root ${(Math.max(sheet, 1) * rt.rootFactor).toFixed(2)} mm thick (×${rt.rootFactor.toFixed(2)} the sheet, tapering to it ${ROOT_TAPER_REF_MM} mm from the tip)`;
    },
    visibleWhen: { all: [] } },
  /* THE WIDTH IN CURVE MODE SCALES THE DRAWN CURVE (F6-sym-2, Eva's ruling):
     every point's width times `petalWidth / 16` (the default, which is the
     geometry's OUTLINE_WIDTH_REF_MM — imported, one owner), the lengthwise
     positions untouched; at the default the outline is #417's to the bit. A
     width drag that would put a scaled point under the print floor is REFUSED
     by the outline's own validator (bloom.js) and the editor's status says
     which point. It still sets the foot, as in LAW mode. */
  { id: 'petalWidth', section: 'shape', kind: 'slider', min: 8, max: 46, step: 1, default: OUTLINE_WIDTH_REF_MM,
    label: 'Petal width', fmt: (v, ui) => (ui && ui.petalOutlineMode === 'CURVE' ? `${v} mm — scales the drawn outline's widths ${outlineWidthScale({ petalWidth: v }).toFixed(3)}x (against ${OUTLINE_WIDTH_REF_MM} mm), and sets the foot` : `${v} mm`), tier: 'standard', role: 'petal',
    visibleWhen: { all: [] } },

  /* ===================================================================
     THE OUTLINE CURVE (F6-sym, Oct 17 — Eva's rulings Q6.1-Q6.4; read
     docs/bloom-outline-curve-outcome.md). An outline MODE: LAW is today, the
     default, byte-identical by branch; CURVE draws the petal's HALF-WIDTH
     along its length with the points of `petalOutlineCurve`, one half-curve
     mirrored about the midrib, and replaces the WHOLE boundary law — the two
     tapers, the tip shape and the squared end hide, and so do the lobes and
     the fringe (Q6-ruling: "teeth, lobes and fringe are disabled and hidden
     while it is on"). Petal width STAYS: it sets the foot, which is the hub's
     (Q6.2). The spec, the default and the refusal are the GEOMETRY's
     (imported); the points are fractions of Petal length, the drawn length is
     the slider's exactly (the nib's start is solved for it, Q6.1), and a point
     narrower than the 1.60 mm print floor is REFUSED at every length the
     build drew (the run-out to the tip excepted — the round nib closes it).
     Petals only: sepals and leaves pin LAW (Q6.7 is later). */
  { id: 'petalOutlineMode', section: 'shape', kind: 'choice', default: OUTLINE_MODES[0],
    options: [
      { value: 'LAW', label: 'Law — tapers and tip shape' },
      { value: 'CURVE', label: 'Curve — draw the outline' },
    ],
    label: 'Outline from', tier: 'standard', role: 'petal',
    fmt: (v) => (v === 'CURVE' ? 'the drawn outline below (the tapers, tip shape, squared end, lobes and fringe are hidden and inert)' : 'the tapers and the tip shape'),
    visibleWhen: { all: [] } },
  { id: 'petalOutlineCurve', section: 'shape', kind: 'curve', curve: OUTLINE_CURVE_SPEC, default: OUTLINE_CURVE_DEFAULT,
    label: 'Outline curve', tier: 'standard', role: 'petal',
    /* the plan's own numbers for the whole-bloom petal: the widest point and
       the narrowest point against the floor — from `outlineCurvePlan`, never
       re-derived */
    fmt: (v, ui) => {
      const L = Number(ui.petalLength);
      const scale = outlineWidthScale(ui);
      if (v.mode === 'two-sided') {
        /* F6-asym: each half from its own plan — a half-WIDTH, so it is told
           as the half it is, never doubled into a width it does not have */
        const half = (side, pts) => {
          const pl = outlineCurvePlan(v, L, { scale, side });
          const narrow = Math.min(...pts.slice(0, -1).map((p) => p[1] * scale * L));
          return `${side} ${pts.length} points, widest ${pl.peakHalfMm.toFixed(1)} mm out at ${(pl.uPk * 100).toFixed(0)}%, narrowest ${narrow.toFixed(2)} mm out (floor 0.80)${pl.lifted.length ? `, ${pl.lifted.length} LIFTED` : ''}`;
        };
        return `ASYMMETRIC${scale === 1 ? '' : ` at ${scale.toFixed(3)}x width`} — ${half('left', v.points)} · ${half('right', v.right)} · of ${L.toFixed(0)} mm (left = the upper curve, seen from the upper face, base down)`;
      }
      const pl = outlineCurvePlan(v, L, { scale });
      const narrow = Math.min(...v.points.slice(0, -1).map((p) => p[1] * scale * L));
      return `${v.points.length} points${scale === 1 ? '' : ` at ${scale.toFixed(3)}x width`} · widest ${(2 * pl.peakHalfMm).toFixed(1)} mm at ${(pl.uPk * 100).toFixed(0)}% of ${L.toFixed(0)} mm · narrowest point ${(2 * narrow).toFixed(2)} mm across against a 1.60 mm floor${pl.lifted.length ? ` (${pl.lifted.length} point${pl.lifted.length === 1 ? '' : 's'} LIFTED — a loaded curve; the editor refuses such a drag)` : ''}`;
    },
    validate: (cand, ui, ctx) => outlineCurveRefusal(cand, ui, ctx && (ctx.outlinePetals || ctx.askedLengthsMm)),
    visibleWhen: { ref: 'outlineFromCurve' } },

  /* SILHOUETTE (Eva, Aug 31 — phase 3). All Standard: geometry and
     silhouette controls are a DESIGN tier, never calibration, and the flower
     project got that wrong repeatedly.

     THE TWO TAPERS ARE THE EXPONENTS of the width profile's CORE term,
     u^a (1-u)^b, and their defaults are EXACTLY the placeholder's constants
     — which is what makes the whole silhouette engine land byte-identical.
     They are exposed as themselves rather than re-parameterised as
     (shoulder, fullness) for one measurable reason: the widest point is
     a/(a+b), which at the placeholder's values is 0.357142857…, a number no
     clean slider default lands on. Exposing the shoulder AND the exponents
     would be two owners of one quantity, so the shoulder is DERIVED and
     printed in Tip taper's read-out instead. Derive, don't expose.

     WHAT THE EXPONENT FAMILY CANNOT DO, and why the apex has controls of its
     own: w(0) = w(1) = 0 for every a, b > 0, so every member of the family is
     pinched to a point at both ends, and rose, ranunculus and poppy petals
     are broad or truncate there. What it CAN do is the shoulder — the widest
     point a/(a+b) reaches 0.833 at these ranges — so obovate and spatulate
     silhouettes belong to these two exponents and are NOT the apex's to make.
     That division is load-bearing: session 32's retired `petalTipBreadth`
     confused the two, producing a blade that waisted and then widened back
     out, and the apex controls below deliberately cannot do it (measured:
     0 of 14,364 swept states put a rise after a fall above the peak, against
     3,795 of 3,795 taper pairs under the retired term).

     DELIBERATELY NOT SHIPPED, with grounds rather than silence:
       - shoulder position — derived from the two tapers (above);
       - base breadth — the root blend already floors the base at the foot's
         own half-width (40% of max width at the defaults), so a broadening
         control would be dead over most of its range (DEAD != INVISIBLE:
         zero geometry delta means delete it, not ship it). The useful
         direction at the base is NARROWING, and that is the claw, which
         does not ship;
       - claw and cleft — architected, proven by non-shipping capability
         rows in both gates, exposed nowhere. Eva's ruling: rounded/ovate
         family only. */
  { id: 'petalBaseTaper', section: 'shape', kind: 'slider', min: 0.3, max: 3, step: 0.05, default: 1,
    label: 'Base taper', tier: 'standard', role: 'petal',
    fmt: (v) => `${Number(v).toFixed(2)}${Number(v) < 0.7 ? ' (broad base)' : Number(v) > 1.6 ? ' (narrow base)' : ''}`,
    visibleWhen: { ref: 'outlineLawShapes' } },

  /* THE PETAL TIP LAW'S ONE CONTROL (Eva, session 32, ruled from the rendered
     sheet). It REPARAMETERISES the tip taper over [widest point, 1] rather
     than standing beside it, so nothing owns the half-width twice.

     THE SIX STATES HAVE NAMES AND THE READ-OUT USES THEM, because the panel,
     the contact sheet and the docs must say the same words Eva does. The
     default is 2.50 — chosen by eye, for holding the blade's width past the
     widest point and then turning, a shape nothing on the shipped control
     could reach. Proximity to the pre-law petal is NOT a consideration: the
     default moves the shape deliberately and substantially. */
  { id: 'petalTipShape', section: 'shape', kind: 'slider', min: 0.6, max: 3, step: 0.05, default: 1.7,
    label: 'Tip shape', tier: 'standard', role: 'petal',
    /* THE DEFAULT IS 1.70 AND THE RANGE IS UNCHANGED (Eva, session 32, ruled
       from the rendered sheet after the wall instrument went red at 2.50).
       2.50 stays fully reachable and is still her preferred LOOK; what moved
       is only which value ships. Why it moved is in §17g/§17h of
       docs/bloom-session-32-outcome.md and is not a property of the law: a
       rounder tip holds the blade's width further out, so a CUPPED blade
       carries more material near the tip and approaches itself more closely.

       THE SIX NAMED STATES ARE THE RULING, so the read-out speaks them — and
       1.70 IS NOT ONE OF THEM. It sits between the pointed petal and the true
       ellipse, and the read-out says exactly that rather than rounding it to
       the nearer anchor: calling 1.70 "the true ellipse" would be the panel
       claiming a shape the geometry is not drawing. */
    fmt: (v) => {
      const n = Number(v);
      const name = n <= 0.70 ? 'acute'
        : n < 1.05 ? 'a straight point'
        : n < 1.45 ? "today's pointed petal"
        : n < 1.90 ? 'between the pointed petal and the true ellipse'
        : n < 2.25 ? 'the true ellipse'
        : n < 2.80 ? 'width held, then turning'
        : 'the held-width round tip';
      return `${n.toFixed(2)} · ${name}`;
    },
    visibleWhen: { ref: 'outlineLawShapes' } },
  { id: 'petalTipTaper', section: 'shape', kind: 'slider', min: 0.6, max: 4, step: 0.05, default: 1.8,
    label: 'Tip taper', tier: 'standard', role: 'petal',
    /* Prints the DERIVED widest point. One owner: the geometry computes
       a/(a+b) from the same two values, and this read-out is the only place
       it is shown. A control for it would be a second definition. */
    fmt: (v, ui) => {
      const b = Number(v);
      const a = ui ? Number(ui.petalBaseTaper) : 1;
      return `${b.toFixed(2)} · widest at ${(a / (a + b)).toFixed(2)}`;
    },
    visibleWhen: { ref: 'outlineLawShapes' } },

  /* ===================================================================
     LOBES ON THE RIM (session 38, PR 2 — read bloom-geometry.js's LOBES block
     and docs/bloom-session-38-outcome.md §B before touching these).

     FOUR CONTROLS, ONE GATE. Depth is the switch: at 0 the outline is the
     shipped one by a BRANCH (byte identity is a construction, never an
     argument that multiplying by 1 is exact), and the other three are hidden
     AND inert there. Ranges and defaults are the geometry's, IMPORTED (Q6);
     the harness fails at load if any became a literal.

     THE TWO CAPS ARE THE OWNER'S NUMBERS, drawn on the track: the count's
     ceiling is the ruled 2–8 at the default coverage and 10 at maximum
     (a row-resolution bound, derived and asserted at load), and below that
     the physical pitch floor max(sheet, MIN_FEATURE_MM) when the window is
     short; the depth's cap is where the deepest sinus reaches the print
     floor's half-width. Full ranges exposed, output clamped, told —
     stamenSpread's ruling, the buckle's treatment. `fmt`'s third argument is
     the SHOWN build's record, so every number printed here is the builder's
     and none is re-derived from the sliders.
     =================================================================== */
  /* ===================================================================
     THE CARNATION FRINGE AND ITS SQUARED TERMINAL — ONE FEATURE (Eva's
     ruling, Sep 13). Teeth across the petal's END, pointing along its
     length. Read `docs/bloom-carnation-fringe-picture.md` before touching
     any of it.

     THEY SHIP TOGETHER BECAUSE NEITHER WORKS ALONE, and that is measured
     rather than asserted: every finger of a panel fringe runs to u = 1, and
     `TIP_HALF_MM` is an ABSOLUTE constant, so the blade is 1.600 mm across
     at the apex at EVERY petal size. Ten fingers read as a carnation over
     most of their length and then converge into one shared spike. The
     terminal holds the end open; the fringe cuts it.

     `petalTipEnd` sits in PETAL SHAPE beside `petalTipShape`, whose region
     it shares: the terminal is a floor over [uPk, 1] and the apex law owns
     exactly that interval. The fringe gets its own drop-down inside it,
     because a fringe is a change of TOPOLOGY at the end and not another
     term in the outline. =================================================================== */
  { id: 'petalTipEnd', section: 'shape', kind: 'slider',
    min: TIP_END_RANGE[0], max: TIP_END_RANGE[1], step: 0.05, default: 0,
    label: 'Squared end', tier: 'standard', role: 'petal',
    /* THE DEAD TRAVEL IS TOLD, NEVER TRIMMED — `stamenSpread`'s ruling.
       Below `TIP_HALF_MM / peakHalf` the terminal sits under the print floor
       and delivers nothing, and that fraction MOVES WITH THE PETAL'S WIDTH
       (20.0% of the track at petalWidth 8, 5.3% at 30), so no static range
       is dead-free and an adaptive maximum would make one slider position
       mean different things on different petals. */
    fmt: (v, ui, shown) => {
      const t = Number(v);
      const T = shown && shown.fringe;
      if (t === 0) return 'converging — the apex law runs to its own point';
      if (!T) return `${(t * 100).toFixed(0)}% of the widest half-width`;
      const w = T.endWidthMm;
      if (T.deadTravel) return `${(t * 100).toFixed(0)}% — DEAD: ${w.toFixed(2)} mm is under the ${T.floorMm.toFixed(2)} mm print floor, so the end is the floor's own ${(2 * T.tipHalfMm).toFixed(2)} mm; the hatched travel on the track`;
      return `a ${w.toFixed(2)} mm flat end, ${(100 * w / (2 * T.peakHalfMm)).toFixed(0)}% of the petal's width`
           + ` · it carries ${T.ceiling} ${T.ceiling === 1 ? 'tooth' : 'teeth'} at the ${T.floorMm.toFixed(2)} mm floor`
           + ` · dead below ${(100 * T.deadBelow).toFixed(0)}% on this petal`;
    },
    /* NO `cap` ROW, DELIBERATELY, and the reason is which END the dead travel
       is at. `applyCaps` marks the travel ABOVE its value — which is right for
       `stamenSpread` and `lobeDepth`, whose dead and saturated stretches are at
       the TOP — and this control's dead travel is at the BOTTOM. Declaring
       `cap: deadBelow` would hatch 0.10 to 1.00 on the shipping petal: 90% of
       the track marked dead when the dead 10% is underneath it, which is worse
       than no mark at all. So the number is TOLD in the read-out above and the
       track is left alone until there is a low-end hatch to draw it with —
       one field and one CSS rule, mirroring `.bl-ctrl--capped`, the day it is
       wanted. */
    visibleWhen: { ref: 'outlineFromLaw' } },
  { id: 'fringeCount', section: 'fringe', kind: 'slider',
    min: FRINGE_COUNT_RANGE[0], max: FRINGE_COUNT_RANGE[1], step: 1, default: 0,
    label: 'Teeth', tier: 'standard', role: 'petal',
    /* CLAMPED AND TOLD, never refused. The ceiling is the TERMINAL's own
       width — every tooth and every gap must clear `MIN_FEATURE_MM` at the
       station where it is narrowest, and both reduce to the same
       `W >= (2N - 1) x MIN_FEATURE_MM` at the fringe region's narrowest
       station. Without a terminal that station carries exactly one tooth,
       which is the whole reason the two controls ship together. */
    fmt: (v, ui, shown) => {
      const n = Math.round(Number(v));
      if (n === 0) return 'plain — no fringe';
      const F = shown && shown.fringe;
      if (!F || !F.built) return `${n} ${n === 1 ? 'tooth' : 'teeth'} asked`;
      const base = `${F.count} ${F.count === 1 ? 'tooth' : 'teeth'}`;
      if (F.clamped) {
        return `${n} asked, ${base} built — CLAMPED: the end is ${F.wMinMm.toFixed(2)} mm at its narrowest and ${n} teeth need `
             + `${((2 * n - 1) * F.floorMm).toFixed(1)} mm at the ${F.floorMm.toFixed(2)} mm floor`
             + (F.tipEnd === 0 ? ' — there is no squared end to carry them' : `, so the squared end would have to be ${(100 * ((2 * n - 1) * F.floorMm) / (2 * F.peakHalfMm)).toFixed(0)}% of the width`);
      }
      return `${base}, ${F.count === 1 ? '' : 'each '}${F.toothBaseMm.toFixed(2)} mm at the split tapering to ${F.toothTipMm.toFixed(2)} mm`
           + (F.count > 1 ? ` · the gaps run ${F.gapSplitMm.toFixed(2)} mm to ${F.gapTipMm.toFixed(2)} mm` : ' · no gaps — one tooth is the whole end')
           + ` · the ceiling here is ${F.ceiling}`;
    },
    visibleWhen: { ref: 'outlineFromLaw' } },
  { id: 'fringeDepth', section: 'fringe', kind: 'slider',
    min: FRINGE_DEPTH_RANGE[0], max: FRINGE_DEPTH_RANGE[1], step: 0.01, default: FRINGE_DEPTH_DEFAULT,
    label: 'Tooth depth', tier: 'standard', role: 'petal',
    /* THE SPLIT IS OWNED IN PHYSICAL UNITS. A fraction of the petal's OWN
       LENGTH from the tip, so the target station is `1 - depth` exactly and
       the depth in millimetres is `depth x length` — one owner, and no row
       count standing for a depth. A panel boundary IS a row, so the read-out
       prints the station the builder landed on beside the one asked for. */
    fmt: (v, ui, shown) => {
      const d = Number(v);
      const F = shown && shown.fringe;
      if (!F || !F.built) return `${(d * 100).toFixed(0)}% of the petal's length`;
      const land = `${F.depthMm.toFixed(2)} mm of teeth, split asked at u ${F.uAsked.toFixed(4)} and landed at u ${F.uSplitRow.toFixed(4)}`;
      return F.peakClamped
        ? `${land} — CLAMPED to the widest point (u ${F.uPk.toFixed(4)}); a tooth may not reach below it into the base taper`
        : `${land} (${(F.residualMm).toFixed(3)} mm off, within the ${F.rowGapMm.toFixed(3)} mm row it landed on)`;
    },
    visibleWhen: { ref: 'fringeEngaged' } },
  { id: 'lobeDepth', section: 'lobes', kind: 'slider',
    min: LOBE_DEPTH_RANGE[0], max: LOBE_DEPTH_RANGE[1], step: 0.01, default: 0,
    label: 'Lobe depth', tier: 'standard', role: 'petal',
    /* THE RELIEF IS IN MILLIMETRES AND IT IS THE SAME ON EVERY TOOTH THAT
       HAS ROOM (session 42). `depth` is a fraction of the petal's OWN WIDEST
       half-width, not of the local one: under MODEL A it was local, so the
       relief fell with the blade and the apex-most teeth faded to nothing
       (2.37 / 1.92 / 0.93 mm across three notches, session 40). Here the
       asked relief is held everywhere the material allows and only the
       periods that cannot take it fall short — and by how much is told. */
    fmt: (v, ui, shown) => {
      const d = Number(v);
      if (d === 0) return 'plain — no lobes';
      const L = shown && shown.lobes;
      if (L && L.noRoom) return `${d.toFixed(2)}x asked — NO ROOM (${L.noRoomWhy === 'region' ? 'the margin has no arc at all' : L.noRoomWhy === 'rows' ? `the ladder can place ${L.rowsCapacity} rows here and one period needs ${L.samplesPerLobe}` : L.noRoomWhy === 'relief' ? 'the whole treated arc lies where the outline is already at the print floor — there is nothing to remove' : `${(2 * L.treatedHalfMm).toFixed(1)} mm of treated rim is under the ${L.pitchFloorMm.toFixed(2)} mm pitch floor`}); nothing cut, told`;
      if (!L) return `${d.toFixed(2)}x the petal's widest half-width, cut in at each sinus`;
      const asked = `${d.toFixed(2)}x the widest half-width — ${L.reliefAskedMm.toFixed(2)} mm of relief asked`;
      const apex = L.apexIsCrest ? '' : ` · the apex sinus is on the terminal face, already at the print floor, so it cuts 0.00 mm — an EVEN count flattens at twelve`;
      if (L.depthClamped) {
        return `${asked}, and ${L.reliefLimited} of the teeth on the margin cannot take it — the apex-most gets ${Math.min(...L.reliefMm.filter((r, i) => L.apexIsCrest || i !== (L.periods - 1) / 2)).toFixed(2)} mm`
             + ` · every period saturates above ${L.depthCap.toFixed(2)}x, the mark on the slider${apex}`;
      }
      return `${asked}, and every tooth on the margin gets it`
           + (L.depthCap < LOBE_DEPTH_RANGE[1] ? ` · the first one saturates at ${L.depthCap.toFixed(2)}x, the mark on the slider` : '')
           + apex;
    },
    cap: (shown) => (shown && shown.lobes ? shown.lobes.depthCap : null),
    visibleWhen: { ref: 'lobesEligible' } },
  { id: 'lobeCount', section: 'lobes', kind: 'slider',
    min: LOBE_COUNT_RANGE[0], max: LOBE_COUNT_RANGE[1], step: 1, default: LOBE_COUNT_DEFAULT,
    label: 'Lobes', tier: 'standard', role: 'petal',
    /* Prints the built PITCH beside its floor — the physical quantity — and
       which cap clamped the count when one did: the rows the ladder has for
       this window at the samples-per-lobe floor (rows) or the pitch floor (a
       length). Both are the builder's own numbers. */
    fmt: (v, ui, shown) => {
      const n = Number(v);
      const L = shown && shown.lobes;
      if (!L) return `${n} teeth around the rim`;
      if (L.noRoom) {
        return L.noRoomWhy === 'region' ? `${n} asked — NO ROOM: the margin has no arc at all`
          : L.noRoomWhy === 'rows' ? `${n} asked — NO ROOM: the ladder can place ${L.rowsCapacity} rows in this window and one period needs ${L.samplesPerLobe}; nothing cut, told`
          : L.noRoomWhy === 'relief' ? `${n} asked — NO ROOM: every period's sinus sits where the outline has already converged to the print floor, so there is nothing to remove anywhere in the arc; nothing cut, told`
          : `${n} asked — NO ROOM: ${(2 * L.treatedHalfMm).toFixed(1)} mm of treated rim is under the ${L.pitchFloorMm.toFixed(2)} mm pitch floor; nothing cut, told`;
      }
      /* THE PARITY IS THE FIRST THING SAID, because it decides whether the
         apex gets a tooth or a flat: an ODD count puts a crest at twelve and
         an EVEN one puts a notch there, on a terminal face that is already at
         the print floor. Derived from the law (periods = count + 1, and the
         rim's midpoint is a crest iff periods is even), never asserted. */
      const parity = L.apexIsCrest
        ? `a CREST at twelve (odd count — the apex carries a tooth)`
        : `a NOTCH at twelve (even count — it lands on the terminal face, already at the print floor, so it is FLATTENED rather than cut)`;
      const pitch = `pitch ${L.pitchMm.toFixed(2)} mm (floor ${L.pitchFloorMm.toFixed(2)} mm)`;
      const rows = `${L.rowsPerPeriod.join('/')} stations per period base to apex (${L.samplesPerLobe} demanded of each)`;
      const caps = `the ladder holds ${L.countRowsCap} here (${L.rowsCapacity} free rows at ${L.samplesPerLobe} a period), the pitch floor ${L.countFloorCap}`;
      if (L.countClamped) {
        return `${n} asked — CLAMPED at ${L.countBuilt} by ${L.clampedBy === 'pitch' ? `the pitch floor (${(2 * L.treatedHalfMm).toFixed(1)} mm of treated rim holds ${L.countBuilt + 1} periods at ${L.pitchFloorMm.toFixed(2)} mm)` : `the rows the ladder has (${L.rowsCapacity} free rows in this window at ${L.samplesPerLobe} stations a period)`}`
             + ` · ${parity} · ${pitch} · ${rows}; the travel above the mark is dead`;
      }
      return `${n} teeth · ${parity} · ${pitch} · ${rows}`
           + (L.countCap < LOBE_COUNT_RANGE[1] ? ` · clamps at ${L.countCap}, the mark on the slider — ${caps}` : '');
    },
    cap: (shown) => (shown && shown.lobes ? shown.lobes.countCap : null),
    visibleWhen: { all: [{ ref: 'lobesEligible' }, { ref: 'lobesEngaged' }] } },
  { id: 'lobeCoverage', section: 'lobes', kind: 'slider',
    min: LOBE_COVERAGE_RANGE[0], max: LOBE_COVERAGE_RANGE[1], step: 0.05, default: LOBE_COVERAGE_DEFAULT,
    label: 'Coverage', tier: 'standard', role: 'petal',
    /* A SYMMETRIC ARC CENTRED ON THE APEX — Eva's clock (session 42): "is it
       just twelve o'clock, or eleven through one, or the whole clock
       excluding six". Said in HOURS as well as millimetres, because the
       clock is the model and an hour is the unit it is stated in: the
       treated span is coverage x 12 hours, six being the base. */
    fmt: (v, ui, shown) => {
      const c = Number(v);
      const L = shown && shown.lobes;
      const hrs = c * 12;
      return `${(c * 100).toFixed(0)}% of the rim — ${hrs.toFixed(1)} hours of the clock, centred on twelve`
           + (L ? ` (${(2 * L.treatedHalfMm).toFixed(1)} mm of ${(2 * L.halfRimMm).toFixed(1)} mm of rim, from u ${L.windowU[0].toFixed(3)} over the apex and back)` : '')
           + (L && !L.noRoom ? ` · the ladder holds ${L.countRowsCap} ${L.countRowsCap === 1 ? 'tooth' : 'teeth'} here (${L.rowsCapacity} free rows at ${L.samplesPerLobe} stations a period), the pitch floor ${L.countFloorCap}` : '');
    },
    visibleWhen: { all: [{ ref: 'lobesEligible' }, { ref: 'lobesEngaged' }] } },
  /* THE TWO SHAPE EXPONENTS (session 41). Eva's model names the tooth's two
     features separately — "notch angle, the included angle of the valley
     between teeth" and "crest point, how pointed the tooth's own peak is" —
     and they ARE separate quantities: the local power of the cut at the
     crest and at the sinus, independent by construction of the law.

     TWO CONTROLS IS NOT A REGISTRATION VIOLATION, and the brief says why:
     the rule forbids two controls moving ONE quantity, not one control per
     quantity. The retired `lobeTipShape` was the other error — ONE control
     over TWO quantities, which is why it could only trade them.

     THE NUMBER IS THE LOCAL POWER AND IT READS THE WAY IT BEHAVES, which is
     session 31's ruling on `antherPinch` (the control it replaced ran
     backwards from its label: 8 the bulge, 0.25 the star). Rising = blunter,
     the same sense in BOTH controls, so a value means one thing wherever it
     is read. The controls are NOT calibrated in degrees, deliberately: the
     angle a given exponent draws depends on the depth, the pitch AND the
     local half-width, so a slider labelled 90 degrees would draw something
     else the moment any of the three moved. The DRAWN angle is measured on
     the build's own outline and printed in the read-out, beside the chord it
     was read through — which is where a degree figure can be true. */
  /* ===================================================================
     THE VORONOI INFILL (S3 of `docs/bloom-infill-port-plan.md`). The petal's
     INTERIOR, which is the fourth layer of the order of operations and the one
     the bloom has never had: the blade is cut into cells and each cell keeps a
     rounded hole inside a printable wall.

     THE GUARD IS A CHOICE AND NOT A SLIDER (Eva's ruling 7), and the mechanism
     is structural rather than a list: `SWEEPABLE` filters `SLIDERS()`, so a
     CHOICE is out of the blanket sweep BY CONSTRUCTION — which is exactly why
     `ALL MAX` stays uninfilled and its declared export refusal does not move.
     The four sub-sliders ruling 7 names still need `INFILL_SUB_IDS`; S3 ships
     ONE of them (density) and S4 the other three.

     EVERY RANGE AND BAR IS IMPORTED, never a literal (Q6): the geometry is the
     one owner of what an infill can be, and the harness fails at module load
     if one of these became a number typed here. */
  { id: 'petalInfill', section: 'infill', kind: 'choice', default: 'NONE',
    options: [
      { value: 'NONE', label: 'None (a solid blade)' },
      { value: 'VORONOI', label: 'Voronoi cells' },
    ],
    label: 'Infill',
    /* TEXTURE AND INFILL ARE EXCLUSIVE (Q9, Oct 22): while the petals carry a
       texture this control is GREYED OUT — disabled, still shown, its value
       still read and saved — and never auto-switched. `enabledWhen` is the
       registry's second gating field (beside `visibleWhen`), evaluated by
       applyVisibility() and by nothing else; the reason is printed on the
       read-out while it holds. */
    /* A CONTROL ALREADY ON IS NEVER GREYED: a design saved with BOTH on
       (reported on load, never silently picked) must leave each control
       reachable so that one can be turned off — greying both would lock the
       state in. So the infill greys only while it is NONE under a texture. */
    enabledWhen: { any: [{ not: { ref: 'texturePresent' } }, { ref: 'infillPresent' }] },
    disabledReason: () => 'greyed out: the petals carry a surface texture, and the two are exclusive (Q9) — set Texture to None to cut cells',
    fmt: (v, ui, shown) => {
      if (String(v) === 'NONE') return 'a solid blade — the sheet, with nothing cut out of it';
      const f = shown && shown.infill;
      if (!f) return `cells with a ${INFILL_WALL_MM.toFixed(2)} mm wall — not built on this petal`;
      if (f.refused === 'panels') return 'cells — NOT CUT: this blade is several panels (a cleft or a fringe owns the same region)';
      if (f.refused === 'room') return 'cells — NOT CUT: the blade has no room above the solid base for a cell region';
      if (f.refused === 'bar') return `cells — NOT CUT: no cell holds a ${f.bar.toFixed(2)} mm hole inside a ${f.wall.toFixed(2)} mm wall`;
      return `cells · ${f.achieved} hole${f.achieved === 1 ? '' : 's'} in ${f.cells} cell${f.cells === 1 ? '' : 's'}, wall ${f.wall.toFixed(2)} mm`;
    },
    tier: 'standard', role: 'petal', visibleWhen: { all: [] } },

  /* DENSITY IS A REQUEST AND NOT A GUARANTEE (Eva's ruling 3), so the read-out
     says the ACHIEVED count WHENEVER IT DIFFERS from the asked one. What the
     iteration does to reach it: every cell that cannot hold a ruled hole
     inside a printable wall has its SEED dropped, all of them in one pass, and
     the diagram is recomputed — so the survivors take the area rather than the
     petal keeping a cell that draws nothing.

     THE DEAD TRAVEL IS AT THE TOP AND IS TOLD, NOT TRIMMED (`stamenSpread`'s
     ruling, and the carnation terminal's low-end case for which end carries
     it). Asking for more cells than the blade can hold raises the number of
     seeds and not the number of holes — measured on the shipping default, the
     achieved count saturates and the surplus is reported here rather than the
     range being narrowed, because the releasing density is a property of the
     PETAL's own size and an adaptive maximum would make one slider position
     mean different things on different blades. */
  { id: 'infillDensity', section: 'infill', kind: 'slider',
    min: INFILL_DENSITY_RANGE[0], max: INFILL_DENSITY_RANGE[1], step: 1, default: INFILL_DENSITY_DEFAULT,
    label: 'Cells',
    fmt: (v, ui, shown) => {
      const n = Math.round(Number(v));
      const f = shown && shown.infill;
      const base = `${n} cell${n === 1 ? '' : 's'} asked`;
      if (!f || f.refused) return `${base} · nothing cut`;
      const tail = `${f.achieved} hole${f.achieved === 1 ? '' : 's'} at or over ${f.bar.toFixed(2)} mm across`
        + (f.solid ? `, ${f.solid} cell${f.solid === 1 ? '' : 's'} left solid` : '');
      const body = f.achieved === n ? `${base} · ${tail}` : `${base} — BUILT ${f.cells} · ${tail}`;
      /* THE DEAD TRAVEL, MEASURED ON THIS BLADE AND TOLD (S4). `densityCap` is
         the lowest swept density reaching the sweep's own best count; above
         it the mark on the track says asking for more cells adds no hole on
         the densities measured. The sampling is named because the count is
         not monotone and a reader deserves to know how coarse the grid is. */
      if (f.densityCap === null || f.densityCap === undefined) return body;
      const n0 = INFILL_DENSITY_SWEEP[0], n1 = INFILL_DENSITY_SWEEP[INFILL_DENSITY_SWEEP.length - 1];
      if (f.densityCap >= INFILL_DENSITY_RANGE[1]) return `${body} · still gaining holes at the top of the range (swept ${n0}..${n1} every ${INFILL_DENSITY_SWEEP[1] - n0})`;
      return `${body} · most holes (${f.densityBest}) reached by ${f.densityCap} cells — the travel above the mark adds none on this blade (swept ${n0}..${n1} every ${INFILL_DENSITY_SWEEP[1] - n0})`;
    },
    cap: (shown) => (shown && shown.infill && shown.infill.built && shown.infill.densityCap !== null && shown.infill.densityCap !== undefined ? shown.infill.densityCap : null),
    tier: 'standard', role: 'petal', visibleWhen: { ref: 'infillPresent' } },

  /* S4 — THE THREE LOOK CONTROLS AND THE BASAL BOUNDARY (`docs/bloom-infill-s4-outcome.md`).
     Every range, step and default is IMPORTED from the geometry (Q6), and the
     three defaults are the S3 constants THEMSELVES — the same doubles — so a
     build at the defaults forms exactly the expressions S3 shipped. All four
     are hidden AND inert at the guard (`infillPresent`), and out of the
     blanket sweep through `INFILL_SUBS`, which is derived from that predicate
     rather than listed. */
  { id: 'infillRelax', section: 'infill', kind: 'slider',
    min: INFILL_RELAX_RANGE[0], max: INFILL_RELAX_RANGE[1], step: 1, default: INFILL_RELAX_DEFAULT,
    label: 'Relaxation',
    fmt: (v, ui, shown) => {
      const n = Math.round(Number(v));
      const f = shown && shown.infill;
      const head = n === 0 ? 'no relaxation — the cells are the seeder\u2019s own, uneven' : `${n} Lloyd pass${n === 1 ? '' : 'es'} — each moves every seed to its cell\u2019s density-weighted centre, in the stretched metric, from ONE snapshot`;
      if (!f || f.refused || !f.built) return head;
      return `${head} · ${f.achieved} hole${f.achieved === 1 ? '' : 's'} on this blade`;
    },
    tier: 'standard', role: 'petal', visibleWhen: { ref: 'infillPresent' } },
  { id: 'infillLaw', section: 'infill', kind: 'slider',
    min: INFILL_LAW_RANGE[0], max: INFILL_LAW_RANGE[1], step: INFILL_LAW_STEP, default: INFILL_LAW_DEFAULT,
    label: 'Density law',
    /* THE DIRECTION IS SAID THE WAY IT MEASURES, NOT THE WAY IT SOUNDS: cells
       that shrink with the blade are cells that fall under the hole bar at the
       tip, so 1 is the SOLID tip and 0 the tip with holes in it. */
    fmt: (v, ui, shown) => {
      const g = Number(v);
      const f = shown && shown.infill;
      const head = g === 0 ? 'cells one size along the whole blade — fewer at the tip, each big enough to keep its hole'
        : g === 1 ? 'cells shrink in step with the blade\u2019s width — the count stays even and the tip\u2019s cells fall under the hole bar'
        : g < 1 ? `cells shrink as width^${g.toFixed(2)} — between one size and in step with the blade`
        : `cells shrink as width^${g.toFixed(2)} — faster than the blade narrows; the tip packs with cells that hold no hole`;
      if (!f || f.refused || !f.built || !f.holeU || !f.holeU.length) return head;
      const top = f.holeU.filter((u) => u >= 0.8).length;
      return `${head} · holes reach u ${Math.max(...f.holeU).toFixed(2)}, ${top} in the top fifth`;
    },
    tier: 'standard', role: 'petal', visibleWhen: { ref: 'infillPresent' } },
  { id: 'infillAniso', section: 'infill', kind: 'slider',
    min: INFILL_ANISO_RANGE[0], max: INFILL_ANISO_RANGE[1], step: INFILL_ANISO_STEP, default: INFILL_ANISO_DEFAULT,
    label: 'Stretch',
    /* THE SLIDER RESHUFFLES MID-DRAG, SAID PLAINLY. The seeder picks each seed
       by a greedy farthest-point score in the stretched metric, and a greedy
       choice is discontinuous in the metric: measured at 0.02 steps from 1.00
       to 3.00 on the shipping default, the seed layout jumps at 8 of 100
       steps (density 16) and 7 of 100 (density 24), scattered across the
       WHOLE range rather than past a threshold — so there is no ceiling to
       clamp under, and the honest control tells it. */
    fmt: (v) => {
      const a = Number(v);
      return a === 1 ? 'no stretch — round cells (the seed layout reshuffles at some steps of this slider; a greedy seeder is not continuous in its metric)'
        : `cells ${a.toFixed(2)}x longer along the midrib than across it (the seed layout reshuffles at some steps of this slider; a greedy seeder is not continuous in its metric)`;
    },
    tier: 'standard', role: 'petal', visibleWhen: { ref: 'infillPresent' } },
  /* THE ROUNDNESS (Eva's ruling, the roundness-control session). The swept law
     UNREPARAMETERISED — 0 is today's filleted polygon by branch (the floor),
     1 the inscribed stadium/circle — defaulting to the shape Eva ruled from
     the sweep, 0.60. Range, step and default IMPORTED from the geometry (Q6);
     hidden AND inert at the guard and out of the blanket sweep through the
     derived `INFILL_SUBS`, like the four above.
     THE DEAD-LOOKING TRAVEL IS THE LAW BEING HONEST AND IS TOLD PER BUILD,
     NEVER BAKED INTO THE RANGE: below a hole's own onset (its 0.8 mm fillet
     over its inradius) only its clamped corners move, because its fillet is
     already rounder than asked — and the onsets run 0.469..1.036 on the
     default petal alone and move with petal shape, so a fixed floor would clip
     real travel on a narrow petal and leave dead travel on a wide one (Eva
     rejected exactly that). The split at the default — some holes rounded,
     some still at their fillet — is a property of the ABSOLUTE fillet; see
     INFILL_ROUND_* in bloom-geometry.js before proposing a proportional one. */
  { id: 'infillRound', section: 'infill', kind: 'slider',
    min: INFILL_ROUND_RANGE[0], max: INFILL_ROUND_RANGE[1], step: INFILL_ROUND_STEP, default: INFILL_ROUND_DEFAULT,
    label: 'Roundness',
    fmt: (v, ui, shown) => {
      const s = Number(v);
      const head = s === 0 ? 'today\u2019s holes — polygons with 0.8 mm filleted corners (the floor: no setting is less round)'
        : s === 1 ? 'every hole opened to its inscribed circle (a stadium where two sides bind)'
        : `every hole opened by ${s.toFixed(2)} x its own inradius`;
      const f = shown && shown.infill;
      const r = f && f.roundShape;
      if (!f || f.refused || !f.built || !r || r.medianRoundness === null) return head;
      const unit = r.planFlat ? 'mm\u00b2' : 'plan mm\u00b2';
      const shape = `median roundness ${r.medianRoundness.toFixed(3)} (1 = a circle), holes ${r.holeAreaMm2.toFixed(1)} ${unit}, ${(100 * r.solidFrac).toFixed(1)}% solid`;
      if (s === 0 || r.onsetMin === null) return `${head} · ${shape}`;
      const split = r.atFillet ? ` — ${r.rounded} hole${r.rounded === 1 ? '' : 's'} rounded past the fillet, ${r.atFillet} still at it (their fillet is already rounder than asked)` : ` — all ${r.rounded} holes rounded past the fillet`;
      return `${head}${split} · ${shape} · on this blade a hole's fillet corners start moving between ${r.onsetMin.toFixed(3)} and ${r.onsetMax.toFixed(3)}; below that only its clamped corners round`;
    },
    tier: 'standard', role: 'petal', visibleWhen: { ref: 'infillPresent' } },
  { id: 'infillBase', section: 'infill', kind: 'slider',
    min: INFILL_BASE_RANGE[0], max: INFILL_BASE_RANGE[1], step: INFILL_BASE_STEP, default: INFILL_BASE_DEFAULT,
    label: 'Solid base',
    /* A FRACTION OF A TRAVEL, NEVER A `u` STATION (lamina-floor doc §8): 0 is
       the derived floor, 1 the outline's own root-blend station. Where the
       floor already sits at ROOT_BLEND_END the travel is zero and the whole
       slider is dead on that petal — TOLD, never trimmed. */
    fmt: (v, ui, shown) => {
      const b = Number(v);
      const f = shown && shown.infill;
      if (!f || f.refused === 'panels' || f.refused === 'outline' || f.baseTravel === undefined || f.baseTravel === null) return b === 0 ? 'the cells start at the derived floor — as low as they go' : `${(b * 100).toFixed(0)}% of the way from the derived floor up to the root blend\u2019s own station`;
      if (!(f.baseTravel > 0)) return `${(b * 100).toFixed(0)}% asked — DEAD on this blade: the derived floor already sits at u ${f.baseFloorU.toFixed(3)}, the root blend\u2019s own station, so there is no travel to move over`;
      const at = `the cells start at u ${f.floorU.toFixed(3)}`;
      return b === 0 ? `${at} — the derived floor, as low as they go` : `${(b * 100).toFixed(0)}% of the way from the derived floor (u ${f.baseFloorU.toFixed(3)}) to the root blend\u2019s station — ${at}`;
    },
    /* PARKED, NOT RETIRED (Eva, the ruled-defaults session). HIDDEN AT EVERY
       STATE and pinned at its default 0 — the derived floor, as low as it
       goes. The id, this row and the DEFAULTS key all stay, so no saved design
       needs a migration and `RETIRED_IDS` does not apply; only visibility goes.
       WHY: at 0 the cells already start on the derived lamina floor, and what
       makes the base read solid is `INFILL_BASE_NARROW` plus the basal V —
       both below the floor and neither a control — so this slider had nothing
       left to offer. If the basal-V work makes the base fillable, this becomes
       meaningful again and is unhidden: drop the `{ any: [] }` term.
       THE PREDICATE KEEPS `infillPresent` AS A TERM ON PURPOSE: `INFILL_SUBS`
       in the harness is DERIVED from a control's drivers including
       `petalInfill`, and a bare `{ any: [] }` has no driver — so it would
       drop the control out of `INFILL_SUBS`, into `SWEEPABLE`, and hand the
       blanket sweep two new rows and `ALL MAX` a new value. It still works
       when written (I9, the panel's levers route and the matrix's
       `INFILL: x solid base 1` row all drive it), which is the point of
       parking rather than deleting. */
    hiddenReason: 'parked — at 0 the cells start on the derived floor; the solid base comes from INFILL_BASE_NARROW and the basal V, neither a control',
    tier: 'standard', role: 'petal', visibleWhen: { all: [{ ref: 'infillPresent' }, { any: [] }] } },

  /* ===================================================================
     THE SURFACE TEXTURE — T3 (docs/bloom-surface-texture-t3-outcome.md).
     THE GUARD IS A CHOICE (the infill's precedent, derived here from it):
     `SWEEPABLE` filters `SLIDERS()`, so the blanket sweep cannot reach it
     and `ALL MAX` stays untextured; the two sliders below are hidden at the
     guard and out of the sweep through the harness's derived `TEXTURE_SUBS`.
     EVERY RANGE IS IMPORTED (Q6's discipline): the geometry owns what a
     texture can be. Non-directional patterns only (Q6 of the texture doc —
     no ribbing in T3). The relief runs over the rim bead (Q4/Q5), and the
     height is PEAK-TO-VALLEY (Q2). The infill greys this control out while it
     is on (Q9), and this one greys the infill out.
     =================================================================== */
  { id: 'petalTexture', section: 'texture', kind: 'choice', default: 'NONE',
    /* BONE REPLACES PEBBLE AND CELLULAR IN THE DROPDOWN (Eva, Oct 23). Their
       values are KEPT and HIDDEN (`hidden`): a saved design that names one
       loads and builds exactly as before — no migration, no silent swap — and
       the select shows it while it is the value; it is simply not offered.
       The option ORDER is the geometry's `TEXTURE_TYPES` (the harness checks). */
    options: [
      { value: 'NONE', label: 'None (a smooth sheet)' },
      { value: 'BONE', label: 'Bone' },
      { value: 'RIBS', label: 'Ribs (radial spokes)' },
      { value: 'PEBBLE', label: 'Pebble (retired — kept for saved designs)', hidden: true },
      { value: 'CELLULAR', label: 'Cellular (retired — kept for saved designs)', hidden: true },
    ],
    label: 'Texture',
    enabledWhen: { any: [{ not: { ref: 'infillPresent' } }, { ref: 'texturePresent' }] },   // never greyed while ON (see petalInfill)
    disabledReason: () => 'greyed out: the petals are infilled, and the two are exclusive (Q9) — set Infill to None to texture the sheet',
    fmt: (v, ui, shown) => {
      if (String(v) === 'NONE') return 'a smooth sheet — no relief';
      const T = shown && shown.texture;
      if (String(v) === 'BONE') {
        if (!T) return 'bone relief — not built on this bloom';
        if (T.refused === 'infill') return 'bone — NOT BUILT: the petals are infilled, and texture and infill are exclusive (Q9); told, not picked';
        const o = T.organs || {}, B = T.bone || {};
        const parts = Object.entries(o).filter(([, q]) => q.bone).map(([k, q]) => `${k} ${q.bone.displaced}`);
        const sm = (B.smoothRods || []).length;
        return `bone over ${parts.join(', ') || 'nothing'} (vertices raised) — outward only, pore floors on the sheet, ${T.heightMm.toFixed(2)} mm peak to valley on a ${T.edgeMm.toFixed(2)} mm lattice; smooth where the surface curves past ${B.curvature !== undefined ? B.curvature.toFixed(2) : '—'}/mm and outside the patches${sm ? ` · ${sm} rod${sm === 1 ? '' : 's'} left smooth by the curvature mask` : ''}`;
      }
      if (String(v) === 'RIBS') {
        if (!T) return 'radial ribs — not built on this bloom';
        if (T.refused === 'infill') return 'ribs — NOT BUILT: the petals are infilled, and texture and infill are exclusive (Q9); told, not picked';
        const o = T.organs || {};
        const parts = Object.entries(o).filter(([, q]) => q.bone).map(([k, q]) => `${k} ${q.bone.displaced}`);
        return `radial ribs over ${parts.join(', ') || 'nothing'} (vertices raised) — one soft wave about the bloom's axis, outward only, converging freely at the centre; never on the stem or a rod (Eva's named exclusion)`;
      }
      const word = String(v) === 'PEBBLE' ? 'pebble (retired)' : 'cellular (retired)';
      if (!T) return `${word} relief over the petals, sepals and leaves — not built on this blade`;
      if (T.refused === 'infill') return `${word} — NOT BUILT: the petals are infilled, and texture and infill are exclusive (Q9); told, not picked`;
      const o = T.organs || {};
      const parts = Object.entries(o).map(([k, q]) => `${k}${q.refused && Object.keys(q.refused).length ? ` (${Object.entries(q.refused).map(([w, n]) => `${n} refused: ${w}`).join(', ')})` : ''}`);
      const skin = Object.values(o).reduce((a, q) => a + q.skinTris, 0), floor = Object.values(o).reduce((a, q) => a + q.floorTris, 0);
      return `${word} relief over ${parts.join(', ') || 'no sheet'} — outward only, ${T.heightMm.toFixed(2)} mm peak to valley on a ${T.edgeMm.toFixed(1)} mm lattice (skin ${skin} tris, ${floor ? (skin / floor).toFixed(2) : '—'}x its floor; the hub, stem, rods and tube ring stay smooth)`;
    },
    tier: 'standard', role: 'petal', visibleWhen: { all: [] } },
  /* THE HEIGHT: PEAK-TO-VALLEY (Q2), its MINIMUM Eva's 0.4 mm floor (Q13),
     UNVALIDATED — nothing has been printed. The default is the floor (ruling
     3: never a default that assumes it prints). */
  { id: 'textureHeight', section: 'texture', kind: 'slider',
    min: TEXTURE_HEIGHT_RANGE[0], max: TEXTURE_HEIGHT_RANGE[1], step: TEXTURE_HEIGHT_STEP, default: TEXTURE_HEIGHT_DEFAULT,
    label: 'Relief height',
    fmt: (v, ui, shown) => {
      const h = Number(v);
      const T = shown && shown.texture;
      const floor = h <= TEXTURE_HEIGHT_RANGE[0] + 1e-9 ? ' — the floor, an unvalidated guess at what SLS resolves' : '';
      /* the help text's own warning (BONE v2, ruled Nov 1): past 1.5 mm the
         smallest pores are deep blind wells, UNVALIDATED for powder removal */
      const deep = h > 1.5 + 1e-9 ? ' — DEEP: the smallest pores are blind wells up to ~4.8x deeper than wide at 2.5 mm, UNVALIDATED for powder removal' : '';
      if (!T || T.refused) return `${h.toFixed(2)} mm peak to valley${floor}${deep}`;
      const mx = Math.max(0, ...Object.values(T.organs || {}).map((q) => q.reliefMaxMm));
      return `${h.toFixed(2)} mm peak to valley${floor}${deep} · the sheet stands up to ${mx.toFixed(3)} mm proud, never thinner`;
    },
    help: TEXTURE_HEIGHT_HELP,
    tier: 'standard', role: 'petal', visibleWhen: { ref: 'textureHeightLive' } },
  /* RIBS'S THREE (Nov 9, Eva's rulings). Every range IMPORTED. The spacing law
     is a CHOICE (A the default; B an alternative); the height is RIBS's own,
     its floor 0.3 mm (BONE keeps 0.4), UNVALIDATED for SLS. */
  { id: 'ribLaw', section: 'texture', kind: 'choice', default: RIB_LAW_DEFAULT,
    options: [
      { value: 'A', label: 'Fixed count — spokes fan out (A)' },
      { value: 'B', label: 'Constant spacing — spokes branch (B)' },
    ],
    label: 'Rib spacing',
    fmt: (v, ui) => {
      const s = Number(ui && ui.ribSpacing || RIB_SPACING_DEFAULT);
      if (String(v) === 'A') { const K = ribSchedule('A', s).n0; return `${K} spokes, a fixed count: ${s.toFixed(2)} mm apart ${RIB_REF_RADIUS_MM} mm from the axis, wider outward, converging freely at the centre`; }
      return `constant spacing near ${s.toFixed(2)} mm: four spokes at the centre, doubling outward, each new rib growing over one spacing`;
    },
    tier: 'standard', role: 'petal', visibleWhen: { ref: 'textureRibs' } },
  { id: 'ribSpacing', section: 'texture', kind: 'slider',
    min: RIB_SPACING_RANGE[0], max: RIB_SPACING_RANGE[1], step: RIB_SPACING_STEP, default: RIB_SPACING_DEFAULT,
    label: 'Spacing',
    fmt: (v, ui) => String(ui && ui.ribLaw || RIB_LAW_DEFAULT) === 'A'
      ? `${Number(v).toFixed(2)} mm between crests at ${RIB_REF_RADIUS_MM} mm from the axis (${ribSchedule('A', Number(v)).n0} spokes)`
      : `${Number(v).toFixed(2)} mm between crests, held near-constant by branching`,
    tier: 'standard', role: 'petal', visibleWhen: { ref: 'textureRibs' } },
  { id: 'ribHeight', section: 'texture', kind: 'slider',
    min: RIB_HEIGHT_RANGE[0], max: RIB_HEIGHT_RANGE[1], step: RIB_HEIGHT_STEP, default: RIB_HEIGHT_DEFAULT,
    label: 'Rib height',
    fmt: (v, ui, shown) => {
      const h = Number(v);
      const floor = h <= RIB_HEIGHT_RANGE[0] + 1e-9 ? ' — the floor, UNVALIDATED for SLS (under the ~0.35-0.4 mm detail it is assumed to resolve)' : '';
      const T = shown && shown.texture;
      if (!T || T.refused || T.type !== 'RIBS') return `${h.toFixed(2)} mm peak to valley${floor}`;
      const mx = Math.max(0, ...Object.values(T.organs || {}).map((q) => q.reliefMaxMm));
      return `${h.toFixed(2)} mm peak to valley${floor} · the sheet stands up to ${mx.toFixed(3)} mm proud, never thinner`;
    },
    help: RIB_HEIGHT_HELP,
    tier: 'standard', role: 'petal', visibleWhen: { ref: 'textureRibs' } },
  /* THE FEATURE SIZE: its floor is four lattice edges (λ >= 4e, §10 T3). */
  { id: 'textureSize', section: 'texture', kind: 'slider',
    min: TEXTURE_SIZE_RANGE[0], max: TEXTURE_SIZE_RANGE[1], step: TEXTURE_SIZE_STEP, default: TEXTURE_SIZE_DEFAULT,
    label: 'Feature size',
    /* the lattice edge is the SHOWN build's (the budget cap may coarsen it,
       Eva's Oct 23 ruling), the ruled constant where no build is shown */
    fmt: (v, ui, shown) => { const e = (shown && shown.texture && shown.texture.edgeMm) || TEXTURE_EDGE_MM; return `${Number(v).toFixed(1)} mm features on a ${e.toFixed(2)} mm lattice (${(Number(v) / e).toFixed(1)} edges across one)${e !== TEXTURE_EDGE_MM ? ' — the edge is COARSENED to fit the export budget, see the read-out' : ''}`; },
    tier: 'standard', role: 'petal', visibleWhen: { ref: 'textureLegacy' } },
  /* BONE'S FIVE (Oct 28; v2, Nov 2). Every range IMPORTED (the geometry owns
     them); every DEFAULT PROVISIONAL. v2: the pore size is the SMALLEST pore
     (0.5-1.0 mm), the band ratio is the SPREAD (largest / smallest, 1.5-3):
     the defaults draw Eva's ruled 0.5-1.5 mm merging pores. */
  { id: 'bonePoreSize', section: 'texture', kind: 'slider',
    min: BONE_PORE_RANGE[0], max: BONE_PORE_RANGE[1], step: BONE_PORE_STEP, default: BONE_PORE_DEFAULT,
    label: 'Pore size',
    fmt: (v, ui, shown) => {
      const floor = Number(v) <= BONE_PORE_RANGE[0] + 1e-9 ? ' — the minimum, UNVALIDATED (a blind pore this small may trap SLS powder)' : '';
      const B = shown && shown.texture && shown.texture.bone;
      const how = B && B.detail === 'full' ? ' · FULL detail: pores drawn with their own rings where they show' : ' · the coarse preview draws them on the 0.4 mm lattice (unround); "full detail" and the export draw them round';
      return `${Number(v).toFixed(2)} mm smallest pores (up to ${(Number(v) * Number(ui && ui.boneBandRatio || BONE_RATIO_DEFAULT)).toFixed(2)} mm)${floor}${how}`;
    },
    tier: 'standard', role: 'petal', visibleWhen: { ref: 'textureBone' } },
  { id: 'bonePoreDensity', section: 'texture', kind: 'slider',
    min: BONE_DENSITY_RANGE[0], max: BONE_DENSITY_RANGE[1], step: BONE_DENSITY_STEP, default: BONE_DENSITY_DEFAULT,
    label: 'Pore density',
    fmt: (v) => `${Math.round(Number(v) * 100)}% of the candidate pores kept (they merge where they meet)`,
    tier: 'standard', role: 'petal', visibleWhen: { ref: 'textureBone' } },
  { id: 'boneBandRatio', section: 'texture', kind: 'slider',
    min: BONE_RATIO_RANGE[0], max: BONE_RATIO_RANGE[1], step: BONE_RATIO_STEP, default: BONE_RATIO_DEFAULT,
    label: 'Pore spread',
    fmt: (v, ui) => `the largest pores ${Number(v).toFixed(1)}x the smallest (${(Number(v) * Number(ui && ui.bonePoreSize || BONE_PORE_DEFAULT)).toFixed(2)} mm), nested pits in the larger floors`,
    tier: 'standard', role: 'petal', visibleWhen: { ref: 'textureBone' } },
  { id: 'bonePatchCoverage', section: 'texture', kind: 'slider',
    min: BONE_COVERAGE_RANGE[0], max: BONE_COVERAGE_RANGE[1], step: BONE_COVERAGE_STEP, default: BONE_COVERAGE_DEFAULT,
    label: 'Patch coverage',
    fmt: (v) => Number(v) >= 1 ? 'porous everywhere the curvature allows — no patches' : `${Math.round(Number(v) * 100)}% of the surface in porous patches`,
    tier: 'standard', role: 'petal', visibleWhen: { ref: 'textureBone' } },
  { id: 'boneCurvature', section: 'texture', kind: 'slider',
    min: BONE_CURVATURE_RANGE[0], max: BONE_CURVATURE_RANGE[1], step: BONE_CURVATURE_STEP, default: BONE_CURVATURE_DEFAULT,
    label: 'Smooth past curvature',
    fmt: (v) => `smooth where the surface curves tighter than ${(1 / Number(v)).toFixed(2)} mm radius (${Number(v).toFixed(2)}/mm) — rims, beads and thin rods`,
    tier: 'standard', role: 'petal', visibleWhen: { ref: 'textureBone' } },

  /* THE TUBE — one slider per whorl (Eva's ruling: per layer), stepped over
     0 (the full TUBE), the divisors of the petal count, and the count itself
     (FREE). The slider keeps the ASKED k; the build snaps to the nearest
     valid value, ties going down, through the geometry's `tubeSnap` (the one
     owner), and the read-out prints the BUILT k whenever it differs. The
     range is the petal count's own: any asked k at or above it is FREE, so
     the default (the maximum) is FREE at every count and the shipping bloom
     is today's bloom by branch. DESIGN tier (Eva's ruling). */
  ...Array.from({ length: TUBE_MAX_LAYERS }, (_, i) => ({
    id: `tubeLayer${i + 1}`, section: 'tube', kind: 'slider', min: 0, max: TUBE_K_MAX, step: 1, default: TUBE_K_MAX,
    label: i === 0 ? 'Tube' : `Tube, whorl ${i + 1}`,
    fmt: (v, ui) => {
      const n = Math.round(Number(ui.petalCount)), a = Math.round(Number(v)), k = tubeSnap(a, n);
      const say = (x) => (x === 0 ? 'TUBE — one closed ring' : x === n ? 'FREE — no ring' : `${x} panel${x === 1 ? '' : 's'}, ${x} slit${x === 1 ? '' : 's'}`);
      if (a === k || (a >= n && k === n)) return say(k);
      return `${a} asked — BUILT ${say(k)} (the nearest of ${[0, ...Array.from({ length: n }, (_, j) => j + 1).filter((d) => n % d === 0)].join(' / ')})`;
    },
    tier: 'standard', role: 'petal',
    visibleWhen: i === 0 ? { ref: 'tubeEligible' } : { all: [{ ref: 'tubeEligible' }, { id: 'layerCount', min: i + 1 }] },
  })),
  { id: 'tubeHeight', section: 'tubeFusion', kind: 'slider', min: TUBE_HEIGHT_RANGE[0], max: TUBE_HEIGHT_RANGE[1], step: 0.01, default: TUBE_HEIGHT_DEFAULT,
    label: 'Fusion height', tier: 'standard', role: 'petal',
    fmt: (v) => `${Number(v).toFixed(2)} of the petal fused`,
    visibleWhen: { ref: 'tubeAnyFused' } },
  { id: 'tubeBlend', section: 'tubeFusion', kind: 'slider', min: TUBE_BLEND_RANGE[0], max: TUBE_BLEND_RANGE[1], step: 0.05, default: TUBE_BLEND_DEFAULT,
    label: 'Blend', tier: 'standard', role: 'petal',
    fmt: (v) => (Number(v) === 0 ? '0.00 — the lobe sits on the ring, no notch' : `${Number(v).toFixed(2)} — the petal base sinks flush into the ring; open sinuses are notched`),
    visibleWhen: { ref: 'tubeAnyFused' } },

  { id: 'lobeCrestShape', section: 'lobes', kind: 'slider',
    min: LOBE_SHAPE_RANGE[0], max: LOBE_SHAPE_RANGE[1], step: LOBE_SHAPE_STEP, default: LOBE_SHAPE_DEFAULT,
    label: 'Crest', tier: 'standard', role: 'petal',
    fmt: (v, ui, shown) => {
      const a = Number(v);
      const name = a < 1 ? 'a needle — the peak is a cusp' : a < 1.15 ? 'a point' : a < 1.75 ? 'a blunt point'
        : a < 2.25 ? 'round' : 'flat-topped';
      const L = shown && shown.lobes;
      const ang = L && !L.noRoom && L.crestAngleDeg !== null
        ? ` · drawn ${L.crestAngleDeg.toFixed(1)}° included, on a ${L.angleChordMm.toFixed(2)} mm chord`
        : L && !L.noRoom ? ' · one lobe, so the window carries no interior crest to measure' : '';
      return `${a.toFixed(2)} · ${name}${ang}`;
    },
    visibleWhen: { all: [{ ref: 'lobesEligible' }, { ref: 'lobesEngaged' }] } },
  { id: 'lobeNotchShape', section: 'lobes', kind: 'slider',
    min: LOBE_SHAPE_RANGE[0], max: LOBE_SHAPE_RANGE[1], step: LOBE_SHAPE_STEP, default: LOBE_SHAPE_DEFAULT,
    label: 'Notch', tier: 'standard', role: 'petal',
    /* THE DEAD TRAVEL IS IN THE ANGLE AND IS TOLD, NOT TRIMMED (the
       `stamenSpread` ruling): at 2.00 and above the valley is parabolic or
       flatter, so its included angle is 180 degrees and stays there — what
       the travel above 2.00 buys is the WIDTH of the flat bottom (a crenate
       margin), not an angle. The range is not narrowed and the read-out says
       which of the two the value is changing. */
    fmt: (v, ui, shown) => {
      const b = Number(v);
      const name = b < 1 ? 'a slit — the valley is a cusp' : b < 1.15 ? 'a V' : b < 1.75 ? 'a soft V'
        : b < 2.25 ? 'a round U' : 'flat-bottomed — the travel here widens the floor, not the angle';
      const L = shown && shown.lobes;
      const ang = L && !L.noRoom && L.notchAngleDeg !== null
        ? ` · drawn ${L.notchAngleDeg.toFixed(1)}° included, on a ${L.angleChordMm.toFixed(2)} mm chord`
        : '';
      return `${b.toFixed(2)} · ${name}${ang}`;
    },
    visibleWhen: { all: [{ ref: 'lobesEligible' }, { ref: 'lobesEngaged' }] } },

  /* THE APEX HAS NO CONTROL, AND THAT IS A STATED INTERIM (Eva, session 32).
     `petalTipBreadth` is retired and nothing replaced it: the converging cap
     is unconditional and runs to the mode floor on every petal. Eva ruled the
     petal tip law is a SUPERELLIPSE over [widest point, 1] — a
     REPARAMETERISATION of the tip taper above, not a control beside it,
     because the existing core already IS that family over that region (RMS
     0.005 at the round end) and two controls over one region violates the
     registration rule. It lands with the blade-row redistribution its round
     end needs; until then the apex is deliberately bare rather than carrying
     a control the law would have to fight. */

  /* THE PETAL'S 3D FORM — four curves, four controls, and they are NOT
     interchangeable (bloom-geometry.js's petalForm header carries the full
     ordering argument and the vocabulary table). All Standard: these change
     what the bloom looks like from across a room, and geometry controls are
     a DESIGN tier — the flower project demoted silhouette controls to
     Advanced repeatedly and was wrong every time.

     ALL FOUR DEFAULT TO EXACTLY 0, which is exactly flat, which is why the
     whole layer lands byte-identical. That is a guard rather than an
     IEEE-754 argument — see petalForm's header for why roll and curl cannot
     have one.

     ALL FOUR ARE SIGNED, and the sign is a different form rather than a
     mirror in three of the four cases: cupped vs reflexed, incurved vs
     recurved, dextral vs sinistral. Roll's sign is the one that is closer
     to a mirror on its own (quilled vs revolute margin), and it earns its
     range in combination with cup, where same-sign and opposite-sign are
     genuinely different petals.

     WHY ROLL STOPS AT 330 AND NOT 360. At exactly one turn the two rim
     columns land coincident, and the export gate's edge census welds at
     1e-4 — so a full turn would emit duplicate geometry and put a number in
     the `nonManifold` column with no cause a reader could find. That column
     is unrated and the model would be watertight and connected either way;
     an unexplained number in a gate's output is how a false belief starts
     here. 330 leaves 30 degrees of arc between the rims.

     WHY CURL REACHES -180. Below-plane petals are wanted, not tolerated:
     tips passing behind the bloom is martagon / cyclamen territory and the
     flower's own gap analysis asked for reflex past 180. Nothing is below
     the bloom today (`below: null`), so the state is geometrically free.
     Reachable, never default. */
  { id: 'petalCup', section: 'form', kind: 'slider', min: -0.8, max: 1.2, step: 0.01, default: 0,
    label: 'Petal cup', tier: 'standard', role: 'petal',
    /* Prints the DERIVED edge lift in mm — the physical quantity — rather
       than the dimensionless amount alone. Cup is the only one of the four
       that stretches the material across the width: the metric factor at
       the rim is sqrt(1 + 4*cup^2), measured 1.093 at 0.22 and 2.600 at the
       maximum, and it is reported by the gates rather than by this label. */
    fmt: (v, ui) => {
      const c = Number(v);
      if (c === 0) return 'flat';
      const lift = Math.abs(c) * (ui ? Number(ui.petalWidth) : 16) / 2;
      return `${c > 0 ? '+' : ''}${c.toFixed(2)} ${c > 0 ? 'cupped' : 'reflexed'} · edge ${lift.toFixed(1)} mm`;
    },
    visibleWhen: { all: [] } },

  /* CUP GRADIENT (session 16) — the flower's "Edge curve — profile", RENAMED
     for what the geometry says it is (Eva, Sep 4). Measured before it was
     named: the flower's law is the SAME v^2 lift along the row normal that
     cup is, with an envelope growing linearly to the tip where cup carries
     the onset ramp; the best-fitting cup leaves a 28% RMS residual at every
     amplitude (0.91 mm max on a 16 mm petal at the top of the range). So it
     is neither a second cup nor an independent edge treatment — it is a cup
     that GROWS toward the tip, and the flower's label is now known to be
     wrong there too. Same units and sign as cup, always visible (a
     deformation of its own, unlike the two curl modifiers), and the one
     member of the family that joins petalFormIsFlat()'s guard.

     Edge curve — TOP-DOWN was DECLINED (Eva, Sep 4, on the measurement): it
     is a width MULTIPLIER, reproducible by petal width x base taper x tip
     taper to 0.32 mm max billow and 0.59 mm max pinch on an 8 mm half-width,
     so shipping it makes a second producer of the width profile and breaks
     the registration rule. Do not re-propose it as a form control; it is a
     Petal shape question, and one the shape terms already answer. */
  { id: 'petalCupGradient', section: 'form', kind: 'slider', min: -0.8, max: 1.2, step: 0.01, default: 0,
    label: 'Cup gradient', tier: 'standard', role: 'petal',
    fmt: (v) => {
      const c = Number(v);
      if (c === 0) return 'even along the length';
      return `${c > 0 ? '+' : ''}${c.toFixed(2)} · ${c > 0 ? 'cups' : 'reflexes'} more toward the tip`;
    },
    visibleWhen: { all: [] } },

  /* PETAL TILT SITS HERE, BESIDE SPINE CURL — Eva's ruling (Sep 1), and the
     reason is the one the charter already states: `phi(u) = petalTilt +
     curl*u`. They are the two terms of ONE affine angle function about the
     same axis, which is exactly why they get conflated, and the panel is the
     place that adjacency is visible. Tilt is the constant of integration (the
     whole blade rotating rigidly, no radius); curl is the rate (and prints a
     derived radius). This row MOVED in the array to achieve that adjacency —
     it did not change one character otherwise, and the array's order is the
     panel's order, so a second `order` field would be a second owner.

     THE ALTERNATIVE THAT WAS PUT AND NOT TAKEN: tilt as `role: 'arrangement'`
     in the Arrangement section, on the grounds that a per-slot rigid
     orientation is the whorl's business. Recorded because it is a reasonable
     reading and a later session should find the ruling rather than re-open it
     from the code. `role` is UNCHANGED at 'petal' either way — see the ROLE
     note above; a section is not a role. */
  /* ===================================================================
     MARGIN BUCKLING — the lettuce edge (session 34; the field and its normal
     shipped in session 33 with no controls).

     IN PETAL FORM, not a section of its own, because that is what it IS: a
     displacement field of the mid-surface, the same family as cup and
     cross-section roll. `widthProfile` is untouched and `h(u)` is unchanged,
     so it never competes with the apex work for ownership of the outline —
     and a new top-level section would say the opposite.

     THE RANGES ARE IMPORTED, never restated. Q6's discipline: the geometry is
     the one owner and the harness fails at module load if these became
     literals, because a slider wider than the law was reasoned on makes a
     bound false with nothing failing.

     FREQUENCY AND FALLOFF ARE GATED ON AMPLITUDE, the curl family's own
     shape: both are inert at amplitude 0 (the field is `A * ...`), so ungated
     they would ship as dead sliders — exactly what `curlBias` and `curlStart`
     are gated on spine curl for, and `petalRollTaper` on roll.
     =================================================================== */
  { id: 'buckleAmp', section: 'form', kind: 'slider',
    min: BUCKLE_AMP_RANGE[0], max: BUCKLE_AMP_RANGE[1], step: 0.01, default: 0,
    label: 'Margin buckle', tier: 'standard', role: 'petal',
    /* Prints the DERIVED out-of-plane displacement in mm at the widest row —
       the physical quantity — because the control is a FRACTION of the local
       half-width and a bare 0.30 says nothing about how deep the wave is.
       The CLAMP is told here and marked on the track: full range exposed,
       output clamped, `(CLAMPED)` and the built radius named, spineLaw's
       treatment. The cap is the SHOWN build's, never re-derived. */
    fmt: (v, ui, shown) => {
      const a = Number(v);
      if (a === 0) return 'flat — no buckle';
      const hw = (ui ? Number(ui.petalWidth) : 16) / 2;
      const mm = (a * hw).toFixed(1);
      const b = shown && shown.buckle;
      if (!b) return `${a.toFixed(2)}x the half-width — ${mm} mm deep at the widest row`;
      const R = b.radiusMm;
      if (b.clamped) {
        return `${a.toFixed(2)}x asked — CLAMPED at ${b.ampCap.toFixed(2)}x (${(b.ampCap * hw).toFixed(1)} mm), `
             + `the tightest fold this sheet holds at ${R.toFixed(2)} mm; the travel above the mark is dead`;
      }
      return `${a.toFixed(2)}x the half-width — ${mm} mm deep · tightest fold ${R.toFixed(2)} mm`
           + (b.ampCap < BUCKLE_AMP_RANGE[1] ? ` · clamps at ${b.ampCap.toFixed(2)}x, the mark on the slider` : '');
    },
    cap: (shown) => (shown && shown.buckle ? shown.buckle.ampCap : null),
    visibleWhen: { all: [] } },
  { id: 'buckleFreq', section: 'form', kind: 'slider',
    min: BUCKLE_FREQ_RANGE[0], max: BUCKLE_FREQ_RANGE[1], step: 1, default: BUCKLE_FREQ_DEFAULT,
    label: 'Buckle frequency', tier: 'standard', role: 'petal',
    /* Cycles along the blade, and the read-out prints the ROWS PER CYCLE it
       buys, because that is the number that decides whether the mesh can draw
       the wave at all. The ceiling is NU / 8 exactly, so the bottom of that
       range is the bar rather than a cliff past it. */
    fmt: (v, ui, shown) => {
      const f = Number(v);
      const rpc = shown && shown.buckle ? shown.buckle.rowsPerCycle : null;
      return `${f} cycle${f === 1 ? '' : 's'} along the blade`
           + (rpc ? ` · ${rpc.toFixed(1)} rows per cycle` : '');
    },
    visibleWhen: { id: 'buckleAmp', awayFrom: 0, by: 0.005 } },
  { id: 'buckleEnv', section: 'form', kind: 'slider',
    min: BUCKLE_ENV_RANGE[0], max: BUCKLE_ENV_RANGE[1], step: 0.1, default: BUCKLE_ENV_DEFAULT,
    label: 'Buckle reach', tier: 'standard', role: 'petal',
    /* HOW FAR THE RUFFLE REACHES IN FROM THE EDGE — higher = more confined.
       The number a visitor can act on is not the exponent, it is where the
       wave has faded to a tenth of its margin value: |v| = 0.1^(1/p), which
       is 32% of the half-width in from the edge at p = 2 and 68% at p = 6.
       Printed as the fraction of the half-width the wave occupies. */
    fmt: (v) => {
      const p = Number(v);
      const reach = 1 - Math.pow(0.1, 1 / p);
      return `p ${p.toFixed(1)} — the wave occupies the outer ${(reach * 100).toFixed(0)}% of the half-width`;
    },
    visibleWhen: { id: 'buckleAmp', awayFrom: 0, by: 0.005 } },

  { id: 'petalApexSweep', section: 'form', kind: 'slider',
    min: APEX_SWEEP_RANGE[0], max: APEX_SWEEP_RANGE[1], step: 0.05, default: 0,
    label: 'Apex sweep', tier: 'standard', role: 'petal',
    /* HOW FAR THE BOWL CARRIES AROUND THE TIP. It reads in the direction it
       moves: 0 is the shipped build (the apex keeps its point), 1 is the full
       reach. It is a STRENGTH, not a place — there is no threshold anywhere in
       it, and at a pointed tip it is inert because the outline says so rather
       than because a number was crossed.

       WHAT IT MULTIPLIES, and why it is here rather than in a section of its
       own: the apex sweep is a change to the AMPLITUDE that cup and margin
       buckling are scaled by, so it belongs beside them in PETAL FORM. It has
       nothing to say about the outline, which widthProfile() owns. */
    fmt: () => 'the bowl carries around the tip',
    visibleWhen: { all: [] } },

  /* THE CEILING IS 120 AND IT IS DERIVED, NOT TYPED — DO NOT ROUND IT LATER
     (Eva's re-issued ruling, Sep 19; the derivation is §4 of
     docs/bloom-bell-corolla-discovery.md and the ruling is its §9 item 2).

     Past a right angle the foot-to-blade clearance is a WINDOW rather than a
     wall. With the ring row at the origin, the foot along +r, the blade
     leaving at the seam turn `th`, `a = t/2`, `c = cos th`, `s = sin th`:
     the first blade row's +N skin must clear the foot's top plane, which
     needs `s1 >= a (1 + |c|) / s`; and the seam panel's -N skin must not
     pass through the foot's own slab, which needs `s1 <= a s / |c|`. The
     window is non-empty iff `s^2 >= |c|(1 + |c|)`, i.e. `2c^2 + |c| - 1 <= 0`,
     i.e. **|c| <= 1/2 — th <= 120 degrees EXACTLY**. At 120 it is a single
     point; past it the fold is topological and no station spacing clears it.
     PR #210's measured crossover of 115-123 degrees on the incurve target is
     that window closing, and a 22-row scratch probe confirmed the closed form
     row by row against a prediction written before the census ran.

     THE SEAM LAW ITSELF IS UNCHANGED. `seamClearanceMm` still saturates at
     its right-angle value past 90; replacing that with the window's lower
     bound was costed and REJECTED (it clears the folds inside the window and
     makes the CLOSED regime worse — 120 degrees goes 336 -> 576 pairs, 122
     goes 336 -> 592 — and buys a second regime in a law that has one). So
     this ceiling is where the window closes, not where the law changes.

     THE FLOOR STAYS AT 0, AND THE -30 RULING OF Sep 17 IS WITHDRAWN. Opening
     it was ruled and then measured: swept at one degree over 22 states, the
     within-shell census leaves zero at **-8 degrees** on six whorls at the
     thickest sheet, -9 on a six-turn continuous head, -16 on six whorls at
     the SHIPPING sheet, and at -17 / -22 / -23 / -28 / -29 on five more. Every
     worst site sits at exactly z = -t/2, the foot slab's UNDERSIDE, and the
     same |theta| read UP is 0 pairs on 13 of 13 probes — so it is the
     DESCENDING seam case (docs/bloom-sepals-outcome.md §8), which the
     clearance law was never derived for: the clearance reads `Math.abs(tilt)`
     and IS symmetric, and the fold is NOT, which is the whole of the claim.
     A shallower floor is not the answer either: the shallowest
     onset is -8, so a floor clean on all 22 is -7, a seventh of the ruled
     travel and short of any reflexed form. Full numbers in
     docs/bloom-tilt-range-outcome.md §1. Do not re-open the floor from the
     discovery doc's own "tilt -30 ... 0 pairs" cell: that cell reproduces and
     is true of the DEFAULTS petal alone.

     AND THE RANGE IS THE ROLE-OVERRIDE ENVELOPE (one number, two files):
     `ROLE_OVERRIDES` in bloom-geometry.js restates these bounds as the clamp
     for `labellumTilt`, `hoodTilt` and the nine `petalNTilt` rows, and
     tools/bloom-harness.mjs THROWS at module load if the two disagree.
     Holding the envelope narrower is not merely refused, it is wrong: a +5
     delta on a base of 120 would compose to 125 and clamp back to 75,
     dropping that petal 45 degrees BELOW its own whorl. The delta CONTROLS
     keep their own -75..75 ranges — a delta narrower than the clamp's reach
     is a narrower delta, not a dead one, and widening them is a separate
     ruling nobody has asked for. */
  { id: 'petalTilt', section: 'curl', kind: 'slider', min: 0, max: 120, step: 1, default: 25,
    label: 'Petal tilt', fmt: (v) => `${v}°`, tier: 'standard', role: 'petal',
    visibleWhen: { all: [] } },

  /* ===================================================================
     THE SPINE CURVE (F3-global, Oct 15 — Eva's rulings Q4.1 / Q4.2 / Q4.4;
     read docs/bloom-spine-curve-outcome.md). A curl MODE: SLIDER is today,
     the default, byte-identical by branch; CURVE draws the spine's SHAPE in
     the curl plane with the points of `petalSpineCurve` and hides the whole
     slider family (Q4.2). The spec and the default are the GEOMETRY's
     (imported, never restated), the points are fractions of Petal length
     (the editor's own rule), and the validator is the geometry's own refusal:
     a drag past the printable floor (one sheet thickness of spine radius,
     spineLaw's own) is REFUSED and the point does not move (Q4.4). The
     validator reads the lengths the build on screen actually drew (`ctx`,
     handed in by bloom.js from the last build), because an inner whorl is
     shorter and the same shape at a shorter length is tighter. Petals only,
     one global curve: sepals and leaves pin SLIDER (Q4.3 / Q4.5 are later). */
  { id: 'petalCurlMode', section: 'curl', kind: 'choice', default: CURL_MODES[0],
    options: [
      { value: 'SLIDER', label: 'Slider — one turn, bias and start' },
      { value: 'CURVE', label: 'Curve — draw the spine' },
    ],
    label: 'Curl from', tier: 'standard', role: 'petal',
    fmt: (v) => (v === 'CURVE' ? 'the drawn curve below (the slider family is hidden and inert)' : 'the Spine curl slider, with bias and start'),
    visibleWhen: { all: [] } },
  { id: 'petalSpineCurve', section: 'curl', kind: 'curve', curve: SPINE_CURVE_SPEC, default: SPINE_CURVE_DEFAULT,
    label: 'Spine curve', tier: 'standard', role: 'petal',
    /* the LAW's own numbers for the whole-bloom petal: the drawn arc, the
       start direction rotated onto the blade, and the tightest radius against
       the floor — all from `spineCurveLaw`, never re-derived */
    fmt: (v, ui) => {
      const L = Number(ui.petalLength);
      const law = spineCurveLaw(v, L);
      const r = law.peakKmm > 0 ? 1 / law.peakKmm : Infinity;
      const floor = spineCurveFloorRadiusMm(ui);
      return `${v.points.length} points · drawn arc ${law.arcFrac.toFixed(2)} of the length, scaled to ${L.toFixed(1)} mm · start ${law.startDeg >= 0 ? '+' : ''}${law.startDeg.toFixed(1)}° laid along the blade · tightest radius ${isFinite(r) ? r.toFixed(2) + ' mm' : 'straight'} against a ${floor.toFixed(2)} mm floor${law.peakKmm > 1 / floor ? ' (UNDER THE FLOOR — a loaded curve; clamped and told)' : ''}`;
    },
    validate: (cand, ui, ctx) => spineCurveRefusal(cand, ui, ctx && ctx.askedLengthsMm, ctx && ctx.bends),
    visibleWhen: { ref: 'curlFromCurve' } },

  { id: 'petalSpineCurl', section: 'curl', kind: 'slider', min: -180, max: 360, step: 5, default: 0,
    label: 'Spine curl', tier: 'standard', role: 'petal',
    /* Prints the DERIVED spine radius, which is the quantity that tells a
       bend apart from a tilt — Petal tilt above prints an angle and has no
       radius, because a rigid rotation has none. Same precedent as Tip
       taper printing the derived widest point: one expression here, one in
       the geometry, and no control for it. */
    fmt: (v, ui) => {
      const d = Number(v);
      if (d === 0) return 'straight';
      const L = ui ? Number(ui.petalLength) : 35;
      return `${d > 0 ? '+' : ''}${d}° · spine radius ${(L / Math.abs(d * Math.PI / 180)).toFixed(1)} mm`;
    },
    visibleWhen: { ref: 'curlFromSlider' } },

  /* ===================================================================
     THE CURL FAMILY (session 16, Eva Sep 4) — curl bias and curl start are
     MODIFIERS on spine curl, never deformations of their own: they
     redistribute the same total turn along the length, so they are hidden
     AND inert while spine curl is 0 (`awayFrom 0 by 2.5`, half of curl's own
     5-degree step, admits every reachable non-zero value and nothing else).
     The flower ships both ungated, as dead sliders at curl 0; that is the
     part of its behaviour deliberately not reproduced.

     WHAT THEY DO TO THE INCURVE TARGET, recorded so it is not re-derived as a
     defect: crown closure there is an EMERGENT property of curl 150 x tilt x
     domeLean landing every tip within 0.3-1.3 mm of the axis. Bias and start
     preserve the tip's DIRECTION and move its POSITION — bias 0.5 puts the
     tips 3-8 mm out and re-opens 5.4% of the disc, start 0.95 puts them
     9-17 mm out and re-opens 23% — and that is the controls working, not
     failing (Eva, Sep 4, withdrawing the criterion that demanded otherwise).
     The incurve rows PIN both at 0 and coverage is asserted on those rows
     only; a non-default value opening the crown is documented behaviour.

     FULL RANGES, CLAMPED, TOLD (Eva). The flower's bias power 4 and start
     to 0.95 are LACE constants; on a printed sheet the spine curvature floor
     (one sheet thickness of radius, the roll floor's own constant) binds
     over most of that range — at curl 150 on a 20 mm blade, start above
     0.87 in export, and at bias 1 start above 0.35 — and where it binds the
     BUILT turn collapses (150 asked, 33-58 built). The input is not trimmed
     to hide that cliff; the read-out's SPINE line prints the tightest spine
     radius, "(CLAMPED)", and the turn asked beside the turn built. */
  { id: 'curlBias', section: 'curl', kind: 'slider', min: 0, max: 1, step: 0.01, default: 0,
    label: 'Curl bias', tier: 'standard', role: 'petal',
    /* uniform (a hoop, the shipped arc) to tip-loaded (a crozier). */
    fmt: (v) => {
      const b = Number(v);
      return b === 0 ? 'uniform · a hoop' : `${b.toFixed(2)} toward the tip${b === 1 ? ' · a crozier' : ''}`;
    },
    visibleWhen: { all: [{ ref: 'curlFromSlider' }, { id: 'petalSpineCurl', awayFrom: 0, by: 2.5 }] } },
  { id: 'curlStart', section: 'curl', kind: 'slider', min: 0, max: 0.95, step: 0.01, default: 0,
    label: 'Curl start', tier: 'standard', role: 'petal',
    /* 0 = the whole petal curls (the shipped law); higher = only the outer
       portion. FLOORED AT ONE BLADE ROW (Eva, Sep 4): a non-zero start below
       1/NU is built as 1/NU so the root chord is always straight where start
       is engaged, and the read-out says so. Reads CURL_START_MIN from the
       geometry rather than restating 1/28. */
    fmt: (v) => {
      const s = Number(v);
      if (s === 0) return 'whole petal curls';
      const floored = s < CURL_START_MIN;
      const eff = floored ? CURL_START_MIN : s;
      return `outer ${((1 - eff) * 100).toFixed(0)}% curls${floored ? ' (floored to the first blade row)' : ''}`;
    },
    visibleWhen: { all: [{ ref: 'curlFromSlider' }, { id: 'petalSpineCurl', awayFrom: 0, by: 2.5 }] } },

  { id: 'petalRoll', section: 'form', kind: 'slider', min: -330, max: 330, step: 5, default: 0,
    label: 'Cross-section roll', tier: 'standard', role: 'petal',
    /* Prints the achieved roll radius AND says when the curvature floor
       took over. Saturating silently would make a slider that stops doing
       anything look broken; saying "clamped" makes it a stated cap on the
       OUTPUT, which is the rule this project uses everywhere the parameter
       space has a cliff. The floor itself lives in petalForm — this label
       reads it back through the same arithmetic, it does not set it. */
    fmt: (v, ui) => {
      const d = Number(v);
      if (d === 0) return 'flat';
      const halfW = (ui ? Number(ui.petalWidth) : 16) / 2;
      const kReq = Math.abs(d * Math.PI / 180) / halfW;
      /* Reads the SHEET THICKNESS CONTROL, not a hardcoded 1.2. It was
         hardcoded until the thickness layer, correctly, because the sheet was
         a constant; the moment thickness became a control this label would
         have printed a radius the geometry does not build (too small a floor
         on a thick sheet, too large on a thin one). The floor itself lives in
         petalForm and is reported in its telemetry — this reads the same
         arithmetic back, it does not set it. */
      const kMax = 1 / (ui ? Number(ui.sheetThickness) : 1.2);
      const k = Math.min(kReq, kMax);
      return `${d > 0 ? '+' : ''}${d}° · roll radius ${(1 / k).toFixed(2)} mm${kReq > kMax ? ' (clamped)' : ''}`;
    },
    visibleWhen: { all: [] } },

  /* CROSS-SECTION TAPER (session 16) — an envelope on the ROLL's curvature
     along the length, so a quill can open into a spoon toward the tip (+)
     or toward the base (-). Hidden and inert while roll is 0, on the same
     grounds as curl bias. The roll floor is unchanged: the envelope only
     ever reduces the curvature, so the clamp the roll read-out reports is
     the clamp this control lives under. */
  { id: 'petalRollTaper', section: 'form', kind: 'slider', min: -1, max: 1, step: 0.01, default: 0,
    label: 'Cross-section taper', tier: 'standard', role: 'petal',
    fmt: (v) => {
      const d = Number(v);
      return d === 0 ? 'even along the length' : `${d > 0 ? '+' : ''}${d.toFixed(2)} · opens toward the ${d > 0 ? 'tip' : 'base'}`;
    },
    visibleWhen: { id: 'petalRoll', awayFrom: 0, by: 2.5 } },

  { id: 'petalTwist', section: 'curl', kind: 'slider', min: -180, max: 180, step: 5, default: 0,
    label: 'Twist', tier: 'standard', role: 'petal',
    fmt: (v) => {
      const d = Number(v);
      return d === 0 ? 'none' : `${d > 0 ? '+' : ''}${d}° (${d > 0 ? 'dextral' : 'sinistral'})`;
    },
    visibleWhen: { all: [] } },

  /* MATERIAL — the thickness layer (Eva, Aug 31, ruled from the live page:
     the petal-to-centre connection is too thick, and the petal tip is too
     thick). Both were the same absence: thickness was ONE CONSTANT
     everywhere — foot, blade and tip alike — so neither complaint had a
     slider to answer it. All three are Standard and `role: 'petal'`.

     WHY `role: 'petal'` FOR THE FOOT CONTROL, on precedent rather than
     taste. `petalWidth` already feeds footRing() and already moves the ring
     radius through the area rule, and it is role 'petal'. 'arrangement' is
     where `spread` lives because spread moves WHERE PETALS SIT; delicacy
     changes the petal's own root cross-section and the ring follows because
     the area rule reads it. And there is deliberately no role 'junction' —
     the hub stays derived plumbing, reading ring.thickness and ring.radius
     exactly as before, so a thinner foot gives a thinner hub with no code
     that mentions either control.

     WHY `sheetThickness` CARRIES NO `petal` PREFIX. It governs the hub slab
     (and, until session 20, the designed centre's floors — both read ring.thickness), so a petal
     prefix would claim less than the control does. The role stays 'petal'
     because the junction derives from the petal — there is no 'material'
     role and inventing a fourth is a stop-and-raise, not a side effect of
     naming a slider. (This control sits in the PART THICKNESS *section*, which
     is a different axis and no contradiction: a section says where a control
     is in the panel, a role says which part of the model it owns. The absence
     of a 'material' ROLE is what this paragraph is about, and it still holds.)

     EVERY ONE OF THE THREE DEFAULTS REPRODUCES THE OLD CONSTANT EXACTLY:
     1.20 is the double SHEET_THICKNESS_MM holds (bloom-harness asserts the
     two are equal on every gate run), tip thinning 0 makes the profile law
     `base * (1 - 0*u)` which is `base * 1` which is `base`, and delicacy
     1.00 multiplies exactly (x * 1.0 === x, the spread precedent). The byte
     report confirms a construction rather than establishing a result.

     THE FLOORS ARE CLAMPS ON THE OUTPUT, NEVER LIMITS ON THE RANGE — the
     roll-clamp pattern. All three ranges reach past where a floor starts
     binding, on purpose, and every read-out says (CLAMPED) when it does, so
     a slider that has stopped moving the print does not read as broken. */
  { id: 'sheetThickness', section: 'thickness', kind: 'slider', min: 0.6, max: 2.4, step: 0.05, default: 1.2,
    label: 'Sheet thickness', tier: 'standard', role: 'petal',
    /* Prints the export floor's verdict, not only the authored value. Below
       1.00 mm the exported sheet is floored and the live view is showing
       material the print will not have — the same labelling discipline the
       triangle counts use, because live and export are different geometry. */
    fmt: (v) => {
      const t = Number(v);
      return `${t.toFixed(2)} mm${t < 1 ? ' · printed 1.00 mm (CLAMPED)' : ''}`;
    },
    visibleWhen: { all: [] } },

  { id: 'tipThinning', section: 'thickness', kind: 'slider', min: 0, max: 0.8, step: 0.01, default: 0,
    label: 'Tip thinning', tier: 'standard', role: 'petal',
    /* Prints the DERIVED tip thickness in mm, live and printed, which is the
       physical quantity — the fraction alone cannot say where the floor
       takes over, and at the shipping 1.2 mm sheet it takes over from 0.17
       upward. Same precedent as Tip taper printing the derived widest point
       and Spine curl printing the derived radius: one expression here, one
       in the geometry, and no control for the derived number. */
    fmt: (v, ui) => {
      const thin = Number(v);
      if (thin === 0) return 'even';
      const base = ui ? Number(ui.sheetThickness) : 1.2;
      const tip = base * (1 - thin);
      const printed = Math.max(tip, 1);
      return `${(thin * 100).toFixed(0)}% · tip ${tip.toFixed(2)} mm`
           + (printed > tip ? ` · printed ${printed.toFixed(2)} mm (CLAMPED)` : '');
    },
    visibleWhen: { all: [] } },

  { id: 'footDelicacy', section: 'thickness', kind: 'slider', min: 0.25, max: 1, step: 0.01, default: 1,
    label: 'Foot delicacy', tier: 'standard', role: 'petal',
    /* Prints the DERIVED foot cross-section in mm — the answer to "how thin
       can this connection get" is a pair of millimetres, not a multiplier.
       The 1.6 mm floor is an ASSUMPTION (2x the assumed minimum feature;
       nothing in this project family has ever been printed) and it says so
       where it binds. */
    fmt: (v, ui) => {
      const d = Number(v);
      const raw = (ui ? Number(ui.petalWidth) : 16) * 0.4 * d;
      const w = Math.min(10, Math.max(1.6, raw));
      const t = ui ? Number(ui.sheetThickness) : 1.2;
      return `${d.toFixed(2)}x · foot ${w.toFixed(2)} x ${t.toFixed(2)} mm`
           + (raw < 1.6 ? ' (CLAMPED — assumed floor)' : '');
    },
    visibleWhen: { all: [] } },

  /* ARRANGEMENT. 0.60 – 6.00 (Eva, Aug 31). The upper bound: at the defaults
     6.00 puts the ring at 26.5 mm against a 35 mm petal — 0.76 x petal length,
     where the bloom stops reading as a flower and starts reading as a wreath,
     and far past where any archetype still needs room to be judged. The lower
     bound goes under the derived radius on purpose (see above). Reported, not
     gated: at ALL-MAX x 6.00 the model spans 268 mm at tilt 0 — over the
     180 mm dyed-PA12 cap, under standard white. The readout prints the max
     bounding dimension so that is visible at the slider, never a clamp: which
     process cap applies is the user's call at order time. */
  { id: 'spread', section: 'arrangement', kind: 'slider', min: 0.6, max: 6, step: 0.05, default: 2,
    label: 'Spread', fmt: (v) => `${Number(v).toFixed(2)}x`, tier: 'standard', role: 'arrangement',
    visibleWhen: { all: [] } },

  /* ===================================================================
     HEAD RISE — the whorl primitive's `height` argument, COMPLETED (Eva,
     Sep 4). buildWhorlInto has carried `height` since session 1 and been
     handed the literal 0, because a foot lifted off a FLAT slab is joined to
     nothing at |h| >= t — "height is not a control" was a measurement about
     the slab, not about height. The domed hub is that argument getting a
     value: the junction slab is bent into a spherical cap through the rim
     and every ring's foot lands ON it, at its own height, with the cap's own
     normal, the shell following the feet exactly as the flat slab did. So
     the whole range is usable, and a later reader should see a completed
     primitive rather than a new axis.

     ONE INPUT — the cap's rise as a fraction of the hub radius, 0 flat, 1 a
     hemisphere. footRing() derives everything else (the cap's radius, every
     ring's height / slope / arc, the local relief) and every consumer reads
     it; the junction itself stays control-free and this row is
     role: 'arrangement' because what it owns is where the FEET sit in z.

     NOT DERIVED FROM CROWDING OR DEPTH (Eva, Sep 4): a metric consumed as a
     geometric input becomes a target. The crowding instrument observes the
     geometry and is never an input to it.

     DEFAULT 0 IS BYTE-IDENTICAL BY A GUARD, not by an IEEE-754 argument —
     domeIsFlat() short-circuits every consumer to its pre-dome expression
     verbatim, and domeGuardResidual measures the zero-curvature law against
     the flat one on every flat build (both gates assert it exactly 0).

     WHAT SATURATES: the cap's radius is floored at one sheet thickness (the
     roll floor's own argument — the shell's inner face inverts below it),
     which binds only when the hub is narrower than the sheet; the read-out
     says "(CLAMPED)" and prints the rise that built. WHAT IT COSTS, told
     rather than hidden: the hub's triangle count is 3,456 at any rise above
     0 against 192 flat — the first slider-dependent count here, a branch not
     a ramp. (The designed centre's seat on the apex, and its rim hover, went
     with the centre rig in session 20.) */
  /* ===================================================================
     HUB SHAPE (session 18, Eva Sep 5) — CAP or a full SPHERE. The sphere is
     the CONTINUOUS spiral re-keyed on polar angle: radius Rd sin(phi), height
     Rd cos(phi), Rd the area rule's own R0, one equal-area sequence (cos phi
     linear in the slot index, the golden angle in azimuth) from the RESERVED
     pole to the face pole. No second whorl, no reflection, no latitude bands
     — footRing()'s continuous arm carries it as a BRANCH, and everything
     already written in slope terms (the arc-law foot rows, the great-circle
     cross-sections, the rigid blade frame, J1, J3, C1) is untouched.

     VISIBLE UNDER CONTINUOUS ONLY, hidden AND inert elsewhere (the
     `layerPhase` treatment): under RADIAL / SPIRAL / FAN a sphere would be
     latitude bands wearing spiral azimuths, the look Eva ruled against on
     Sep 1. `PREDICATES.sphereMode` is the one owner of that condition for the
     panel; bloom-geometry.js's `sphereMode()` is its twin for the geometry,
     and the harness asserts the two agree.

     WHAT SPHERE MAKES INERT: `headRise` (the sphere has no rise — it is a
     hemisphere continued past its own rim, so Rd is R0 and the slider is
     hidden by `sphereMode` and inert by the guard; S4 rows assert
     bit-identity across its range under SPHERE) and `domeLean` (0 in this
     mode, Eva's ruling: the blade leaves the surface at its authored tilt
     from the local tangent, heading away from the face pole, everywhere —
     the seam-free law; the cap's restore-the-flat-aim lean would aim every
     far-side petal back up into the bloom). The FADED lean is costed in the
     session-18 outcome doc and not built; the sheet decides.

     DEFAULT CAP IS A GEOMETRY GUARANTEE, stated apart from the UI move:
     SPHERE is a value nothing pre-existing selects, so every earlier export
     is bit-identical (the CONTINUOUS and FAN precedent) — and separately,
     `headRise`'s predicate is true on every pre-existing row, so its move
     into this section is 0 moved as a pure UI event. */
  { id: 'hubShape', section: 'head', kind: 'choice', default: 'CAP',
    options: [
      { value: 'CAP', label: 'Cap (flat to a hemisphere)' },
      { value: 'SPHERE', label: 'Full sphere (pole to pole)' },
    ],
    label: 'Hub shape',
    fmt: (v, ui) => (v === 'SPHERE'
      ? `a full sphere · ${Math.round(Number(ui.petalCount)) * Math.round(Number(ui.layerCount))} petals pole to pole, one pole reserved`
      : (Number(ui.headRise) === 0 ? 'a flat plate — Head rise lifts it into a cap' : `a cap, ${Number(ui.headRise).toFixed(2)}x hub radius`)),
    tier: 'standard', role: 'arrangement',
    visibleWhen: { id: 'placement', oneOf: ['CONTINUOUS'] } },

  { id: 'headRise', section: 'head', kind: 'slider', min: 0, max: 1, step: 0.01, default: 0,
    label: 'Head rise', fmt: (v) => (Number(v) === 0 ? 'flat hub' : `${Number(v).toFixed(2)}x hub radius · domed`),
    tier: 'standard', role: 'arrangement',
    /* THE CAP'S OWN SUB-CONTROL: shown whenever the head is a cap, which is
       every state but CONTINUOUS x SPHERE. `not sphereMode` rather than
       `hubShape oneOf CAP` on purpose: under RADIAL the `hubShape` control is
       hidden and inert, so a stored SPHERE there must still show the rise the
       cap is actually built with — hidden means inert, and inert means the
       cap's slider is live. */
    visibleWhen: { not: { ref: 'sphereMode' } } },

  /* ===================================================================
     PLACEMENT — where slot i sits around the axis. The whorl primitive's one
     genuinely computed quantity, exposed as a choice (Sep 1).

     SPIRAL MOVES AZIMUTH ONLY; every foot stays on its layer's ring.
     CONTINUOUS moves radius, size and tilt as well — one sequence winding
     inward with every petal on a ring of its own, which is the sunflower /
     succulent construction rather than rings wearing spiral azimuths. It is
     the SAME LAW as the layered arm under a different quantizer of the layer
     index (floor(k/petalCount) against k/petalCount); footRing()'s CONTINUOUS
     section is the one place that is stated. A Vogel radius ramp (r ~
     sqrt(k) at CONSTANT petal size — the equal-area seed-head law) remains a
     different feature and is still not built: this model's petals shrink with
     `layerSize`, so Vogel would orphan that control.

     WHY THREE VALUES AND NOT A REPLACEMENT (Eva, Sep 1). SPIRAL is not a
     subset of CONTINUOUS at any layerCount — at one layer SPIRAL is n petals
     on ONE ring with uneven angular gaps, which is the state the legibility
     flag below exists for, while CONTINUOUS winds 0.875 of a turn inward. So
     replacing SPIRAL would delete a reachable, flagged, gate-covered state
     rather than upgrade it. Keeping both landed as ONE byte event (nothing
     selects the new value, so every pre-existing export is bit-identical);
     replacing it would have moved 11 of 158 live rows. Retiring the SPIRAL
     option later is free while nothing persists a design and becomes a schema
     bump plus a migration the moment something does — so the cheap ruling is
     the one that stays available.

     LOW COUNTS ARE ALLOWED AND FLAGGED, NEVER GATED, and the reason is a
     measurement rather than a preference. The charter used to say "gate or
     flag golden-angle placement below n ~ 8"; the gap-ratio statistic
     oscillates 1.62 / 2.62 at EVERY count with no discontinuity anywhere, so
     there is no threshold to gate on (see GOLDEN_ANGLE in bloom-geometry.js).
     Two further grounds, recorded so gating is not re-proposed: hiding the
     option would strand the model IN the spiral state with the control
     unreachable, and auto-resetting to RADIAL would move geometry as a side
     effect of a hidden rule. The read-out labels it; the panel gate asserts
     the label in both directions.

     WHAT THE FLAG COUNTS IS THE SEQUENCE, NOT THE PETAL SLIDER, and the two
     stopped being the same number when CONTINUOUS arrived: under SPIRAL each
     whorl runs its own golden-angle sequence, so the length is `petalCount`;
     under CONTINUOUS there is ONE sequence of `petalCount * layerCount`.
     footRing() owns that number (`sequenceLength`) and the read-out reads it,
     so SPIRAL's behaviour is unchanged to the character while the claim the
     flag makes stays true in the new mode. */
  { id: 'placement', section: 'arrangement', kind: 'choice', default: 'RADIAL',
    options: [
      { value: 'RADIAL', label: 'Radial (even)' },
      /* "layered" earns its place in the label now that a second spiral
         exists: the contrast is the whole ruling a visitor is making at this
         select, and a bare "Spiral" beside "Continuous spiral" reads as a
         shorthand for it rather than as its opposite. (Eva, Sep 1.) */
      { value: 'SPIRAL', label: 'Spiral, layered (golden angle)' },
      { value: 'CONTINUOUS', label: 'Continuous spiral (winds inward)' },
      /* THE FOURTH VALUE (Eva, Sep 2) — a symmetric arc across one axis
         instead of a full circle, in the flower's own vocabulary. Like
         CONTINUOUS before it this lands as ONE byte event: nothing
         pre-existing selects it, so every earlier export is bit-identical. */
      { value: 'FAN', label: 'Fan (symmetric arc)' },
    ],
    label: 'Placement',
    /* The read-out carries the derived consequence, not the value the select
       already shows: the angular STEP each mode produces. It is what makes
       the golden angle a number at the control rather than a word — and at
       low counts it is where a visitor sees the step no longer divide the
       circle. The legibility flag itself lives in the model read-out, where
       the count it depends on also lives. */
    fmt: (v, ui) => {
      if (v === 'RADIAL') return `${(360 / Number(ui.petalCount)).toFixed(1)}° even step`;
      /* THE FAN'S STEP IS THE ASKED-FOR ONE UNLESS THE ARC LIMIT BIT, and
         this read-out cannot see the clamp — `fmt` has only the UI state, not
         footRing()'s answer. So it prints the number the visitor set and the
         MODEL read-out prints what was actually built, exactly as
         `labellumSize` does with its own saturation. Restating the cap here
         would be a second copy of the clamp law. */
      if (v === 'FAN') {
        const per = Math.round(Number(ui.fanPerSide));
        const centre = String(ui.fanCenterPetal) === 'ON';
        return `${Number(ui.fanSpacing).toFixed(0)}° apart · ${2 * per + (centre ? 1 : 0)} petals`;
      }
      const golden = `${((GOLDEN_ANGLE * 180) / Math.PI).toFixed(2)}° golden step`;
      /* CONTINUOUS shares the azimuth step exactly, so the step alone would
         not tell the two apart at the control. What differs is the LENGTH of
         the sequence it steps through, which is also the number the
         legibility flag is about — so that is what the read-out adds. */
      return v === 'CONTINUOUS'
        ? `${golden}, ${Math.round(Number(ui.petalCount)) * Math.round(Number(ui.layerCount))} in one sequence`
        : golden;
    },
    tier: 'standard', role: 'arrangement',
    visibleWhen: { all: [] } },

  /* ===================================================================
     THE FAN'S THREE CONTROLS (session 10, Eva's ruling Sep 2) — petals per
     side, petal spacing, and the petal-on-mirror-line toggle. All three are
     Standard, `role: 'arrangement'`, in ARRANGEMENT, and all three are HIDDEN
     unless the placement is FAN.

     THE VOCABULARY IS THE FLOWER'S OWN, READ AS THE REFERENCE. `bilPerSide`
     ("Petals per side", "petals on each side of the mirror line"),
     `bilSpacing` ("Petal spacing", "angle between neighbouring petals") and
     `bilCenterPetal` ("Petal on mirror line") are the controls Eva screenshotted
     and liked, and the labels and hints below are theirs. What did NOT come
     over is the flower's implementation: its per-petal control GROUPS, its
     `over(k)` override table and its three-per-side ceiling all belong to a
     different feature (per-petal sliders), which is on the standing board and
     is deliberately not this session.

     THE IDS ARE THE BLOOM'S, not the flower's. `bil*` is short for bilateral,
     which is the flower's own name for this arrangement; the bloom's value is
     called FAN, so `fan*` is what the ids say. Nothing persists a design yet,
     so no retirement is owed either way — this is the cheap moment to name
     them, exactly as `layerCount` was.

     WHY petalCount IS NOT ONE OF THEM: see its own note above. The count here
     is DERIVED from these two, and the read-out prints it.

     THEY ARE EXCLUDED FROM THE MATRIX'S BLANKET SLIDER SWEEP by derivation,
     not by a list — `predicateDrivers` puts every control whose predicate
     reads `placement` and which is hidden at the shipping defaults into the
     same excluded set the layer sub-controls are in. A `fanSpacing` row at
     RADIAL would build the shipping default and report a pass under a label
     naming a control that did nothing, which is the latent trap #124 closed
     arriving from a third direction. They get their own explicit FAN rows
     instead. */
  { id: 'fanPerSide', section: 'arrangement', kind: 'slider', min: 1, max: 8, step: 1, default: 3,
    label: 'Petals per side',
    /* THE DERIVED TOTAL IS THE READ-OUT, because the total is the number
       `petalCount` used to show and this is where the visitor lost it. */
    fmt: (v, ui) => {
      const per = Math.round(Number(v));
      const centre = String(ui.fanCenterPetal) === 'ON';
      return `${per} each side — ${2 * per + (centre ? 1 : 0)} petals${centre ? ' incl. the mirror-line petal' : ''}`;
    },
    tier: 'standard', role: 'arrangement',
    visibleWhen: { id: 'placement', oneOf: ['FAN'] } },

  /* THE ANGLE BETWEEN NEIGHBOURS — the flower's range and default, ported.
     THE ARC LIMIT CAPS IT AND THE MODEL READ-OUT SAYS SO. This slider is not
     clamped: the whole (perSide x spacing) rectangle stays reachable and the
     STEP saturates instead, which is the project's standing "cap the output,
     never the input" rule. See FAN_ARC_LIMIT_DEG in bloom-geometry.js for the
     coincidence measurement the cap exists for, and note that the cap binds
     across most of this slider at 8 per side — the read-out prints "(CAPPED)"
     there for the same reason the roll floor prints "(clamped)": a slider
     that has stopped moving must not read as broken.

     MAX RAISED 60 -> FAN_ARC_LIMIT_DEG (Eva, Sep 2 amendment): 60 was an
     arbitrary ceiling with no relationship to the geometry's own bound, and
     she wanted more than 60 reachable. The natural ceiling ALREADY HAD A
     NAME — asking for more than FAN_ARC_LIMIT_DEG degrees between neighbours
     is asking for more than the arc limit permits at ANY perSide (the
     tightest bind, perSide 1 with a mirror-line petal, has its own threshold
     at exactly FAN_ARC_LIMIT_DEG/1 = 170), so a max beyond it would move the
     slider without moving the model — an input-space dead zone, which this
     project's "cap the output" rule exists to avoid on the OUTPUT side and
     is just as wrong on the INPUT side. Importing the same constant instead
     of a second "170" literal is what makes this bound un-driftable from the
     one it mirrors.

     WHAT WIDENS, MEASURED RATHER THAN ASSUMED: at perSide 1 (toggle ON) the
     new max is now exactly the arc-limit threshold (170/1), so the slider's
     full range is reachable UNCAPPED there for the first time — the fan can
     open to the same 340deg-arc/20deg-notch extreme previously reachable
     only at 8 per side, but with just 3 petals total. At perSide 1 (toggle
     OFF) the threshold is 170/0.5 = 340, so 170 is nowhere near it — a
     genuinely new, UNCAPPED half-open shape (170deg arc, 190deg notch) that
     the old 60deg ceiling never let this toggle state reach at all. Toggle-ON
     thresholds at LOW/MID perSide fall inside the new range for the first
     time too (perSide 2: 170/2 = 85; perSide 3: 170/3 = 56.67, already
     brushed by the OLD max) — so the cap now binds well below 8 per side,
     which used to be the only place it visibly did. FAN_ARC_LIMIT_DEG
     ITSELF STANDS UNCHANGED: it already protected every perSide against
     exact coincidence regardless of what this slider's ceiling was, and nothing
     about widening the INPUT range changes what that constant does or why
     170 was chosen (the flower's own value, ported — see its header). New
     gate rows cover the newly reachable region; see bloom-harness.mjs's FAN
     section. */
  { id: 'fanSpacing', section: 'arrangement', kind: 'slider', min: 15, max: FAN_ARC_LIMIT_DEG, step: 1, default: 45,
    label: 'Petal spacing', fmt: (v) => `${Number(v).toFixed(0)}° between neighbours`,
    tier: 'standard', role: 'arrangement',
    visibleWhen: { id: 'placement', oneOf: ['FAN'] } },

  /* THE TOGGLE, AND IT DECIDES WHICH MIRROR THE BLOOM HAS — which makes it the
     one control here that changes a DERIVATION rather than a number.

     ON: a petal is bisected by the mirror line, the pairing is `i <-> n-i`
     (session B's shipped involution, with slot 0 its fixed point), and slot 0
     IS the labellum — which is Eva's original fan principle, "the petal on the
     mirror line is petal number one, and it has its own sliders", arriving
     through the role mechanism the orchid built.
     OFF: the line runs through the gap between the two inner petals, the
     pairing is `i <-> n-1-i` and has NO fixed point, so every role is a pair:
     the labellum is the INNER PAIR (Eva's ruling) and the hood the outer one.

     A CHOICE RATHER THAN A CHECKBOX because the registry has two kinds and
     `coerceValue` is their one owner — adding a third kind for a two-value
     control would put a new branch in the app, in fullStateDrift and in both
     gates to save one word. The option LABELS carry the flower's own
     explanation of what each position does. */
  /* ===================================================================
     DEFAULT ON (Eva, Sep 2, ruled from the fan sheet) — AND IT DELIBERATELY
     DIVERGES FROM THE FLOWER'S OWN DEFAULT. Both halves are recorded so the
     divergence reads as chosen rather than accidental.

     THE FLOWER SHIPS `bilCenterPetal` FALSE, and this control's vocabulary,
     range and labels are otherwise the flower's exactly. Matching it here was
     the obvious call and it was passed over.

     WHAT OUTRANKED IT: Eva's own founding fan principle — *the petal on the
     mirror line is petal number one, and it has its own sliders* — which the
     charter records as the thing the labellum satisfied a session before this
     arrangement existed. With the toggle ON, slot 0 IS that petal and IS the
     labellum, because slot 0 is the through-slot involution's fixed point. A
     fresh fan should therefore open showing the principle it was built on,
     not the state where the principle has no single petal to point at.
     Consistency with the older page lost to the idea the newer one is for.

     IT IS A RULED DEFAULT CHANGE, so it lands as its own event with a
     partition asserted in three directions rather than folded into the
     feature commit — the `spread` 1.00 -> 2.00 and `centerStyle` NONE -> DISC
     precedent. The third direction is the one worth naming: every non-FAN row
     is bit-identical because this control is INERT outside FAN, which is a
     claim about the geometry rather than about the rows, and it is measured
     rather than argued. */
  { id: 'fanCenterPetal', section: 'arrangement', kind: 'choice', default: 'ON',
    options: [
      { value: 'OFF', label: 'Off — the line runs through the gap' },
      { value: 'ON', label: 'On — a petal sits on the line' },
    ],
    label: 'Petal on mirror line',
    fmt: (v, ui) => (String(v) === 'ON'
      ? 'a centre petal is bisected by the line — it is petal 1, a scope of its own'
      : 'the line runs between the two inner petals — they are petal 1, one mirror pair'),
    tier: 'standard', role: 'arrangement',
    visibleWhen: { id: 'placement', oneOf: ['FAN'] } },

  /* PER-PETAL VALUES (Scoping-b) — the FAN's toggle. ON, the page's scope bar
     lists the fan's petals (a mirror pair is one petal there, Q3.7: selecting
     one selects the pair) and the normal panel edits the picked one's OWN
     values, stored as offsets on the whole-bloom value (Q3.2); the per-petal
     groups and the ALL / INNER deltas are hidden AND inert while it is on.
     OFF is today's panel exactly, and a stored record is kept and inert. A
     CHOICE for the reason `fanCenterPetal` is one; the values are IMPORTED
     from the geometry (`SCOPE_TOGGLE_VALUES`), the `pedicelCorymb` precedent. */
  { id: 'scopePetals', section: 'arrangement', kind: 'choice', default: SCOPE_TOGGLE_VALUES[0],
    options: [
      { value: SCOPE_TOGGLE_VALUES[0], label: 'Off — every petal shares the petal controls' },
      { value: SCOPE_TOGGLE_VALUES[1], label: 'On — pick a petal to give it its own values' },
    ],
    label: 'Per-petal values', fmt: scopeToggleFmt('petals'),
    tier: 'standard', role: 'arrangement',
    visibleWhen: { all: [{ id: 'placement', oneOf: ['FAN'] }, { ref: 'headPresent' }] } },

  /* ===================================================================
     LAYERS — multiple whorls, the shape the registry predicted for this
     (see ROOM TO GROW above): a layer-count control in THIS section with
     per-layer sub-controls gated on it by `visibleWhen`, the centerStyle
     pattern one level up. Not a section per layer.

     Layers need NOTHING new in the arrangement primitive. Every per-layer
     quantity is one of buildWhorlInto's existing arguments — count, radius,
     height, sizeRamp, angleRamp, phase — which is what the full signature has
     been carried for since session 1.

     WHAT IS DERIVED, and why each answer is always the same:
       height      0, for every layer, always. The ruling, and the one that
                   owns the junction: see footRing()'s header. It is not a
                   control and there is no stub for one.
       count       shared. A per-layer count RATIO quantises (round(n*r^L)
                   makes the slider jump), it makes "half a slot" ambiguous
                   for layerPhase, and fewer-petals-inward reads almost
                   exactly like smaller-petals-inward, which layerSize already
                   gives. Recorded as an alternative, not built.
       radius      R0 * layerSize^L, owned by footRing().
     Max is MAX_LAYERS, asserted equal to it by the harness. SIX since Sep 3
     (Eva's ruling, from a measurement: the ring-versus-foot-floor formula
     that was expected to cap depth does not hold, because the area rule
     makes ring0 grow with depth; see MAX_LAYERS's own note for why six). No
     derived clamp — the read-out's INNER RINGS line says where a ring falls
     under a foot instead. */
  /* "DEPTH", NOT "LAYERS" (Eva, Sep 1). The control is the same axis in both
     placements — how far the arrangement goes inward — and it is measured in
     layers under one and in turns under the other, so a label naming ONE of
     the two units is a label that lies in the other mode. The LABEL names the
     axis and the READ-OUT names the unit, which is the same split `placement`
     has carried since it shipped (the select shows the value, the read-out
     shows the derived step). The id does not move: `layerCount` is what the
     quantity IS in both readings, nothing persists a design yet, and an id is
     the expensive half of a rename — see RETIRED_IDS. */
  { id: 'layerCount', section: 'arrangement', kind: 'slider', min: 1, max: 6, step: 1, default: 1,
    label: 'Depth', fmt: (v, ui) => `${v} ${perDepth(ui)}${Number(v) === 1 ? '' : 's'}`,
    tier: 'standard', role: 'arrangement',
    visibleWhen: { all: [] } },

  /* 0.35 – 0.90, and THE UPPER BOUND IS MEASURED, not tidy. At layerSize 1.00
     with layerPhase 0 two whorls are exactly coincident and the export
     carries 14,832 NON-MANIFOLD EDGES — duplicate geometry, this family's
     known cause, the same defect that made the centre's flush base worth
     dropping. At 0.95 and at 0.90 it is 0. Capping below 1.00 makes exact
     coincidence unreachable rather than merely unlikely.
     The lower bound is where the third layer stops being a petal: at 0.35 the
     deepest blade is 4.3 mm and its foot is already floored by
     FOOT_MIN_WIDTH_MM. Reachable, reported with (CLAMPED), not a defect. */
  /* LABELLED "SHRINK" for the reason `layerCount` is labelled "Depth": under
     CONTINUOUS there are no layers for a "layer size" to be the size of, and
     the quantity is the same either way — the ratio applied per unit of
     depth. The read-out carries the unit. */
  { id: 'layerSize', section: 'arrangement', kind: 'slider', min: 0.35, max: 0.9, step: 0.01, default: 0.72,
    label: 'Shrink', fmt: (v, ui) => `${Number(v).toFixed(2)}x per ${perDepth(ui)}`, tier: 'standard', role: 'arrangement',
    /* hidden under Per-layer values (Q3.5): a layer given its own size owns it (blade, foot and ring, Oct 16); a layer with none still takes the shrink */
    visibleWhen: { all: [{ id: 'layerCount', min: 2 }, { not: { ref: 'scopeLayersLive' } }] } },

  /* THE ALTERNATION, in slots. Default 0.50 — half a slot, which is the
     botanically universal alternation of successive whorls. Eva's ruling
     (Sep 1): EXPOSED, because asking for phase variations on the sheet is a
     request to play with it; the derive-it argument survives as the DEFAULT
     VALUE rather than as the absence of a control. */
  /* THE ONE CONTROL CONTINUOUS PLACEMENT LEAVES WITHOUT A JOB, and it HIDES
     rather than being reinterpreted. This offsets successive WHORLS by a
     fraction of a slot; a continuous bloom has one whorl, so there is nothing
     to offset and `rings[k].phase` is exactly 0 at every slot. Giving it a
     second meaning there — a global start azimuth, say — would be invisible
     (a rigid rotation) under a label that named something else, which is the
     stored-label-lie this project keeps finding. Its LABEL therefore keeps
     the word "layer" while `layerCount`, `layerSize` and `layerTilt` gave
     theirs up: this control only exists in the mode where layers do.
     PARKED, and deliberately not built on this id: a DIVERGENCE ANGLE control
     (golden angle against 1/3, 2/5, or free) is the genuinely interesting
     phyllotaxis parameter continuous mode opens up — and this is the worst
     available id to put it on, since a saved `layerPhase` would then feed a
     slot fraction into an angle. It gets its own id and its own ruling. */
  { id: 'layerPhase', section: 'arrangement', kind: 'slider', min: 0, max: 1, step: 0.01, default: 0.5,
    /* INACTIVE BETWEEN TWO WHORLS WHOSE COUNTS DIFFER (Eva's ruling, Nov 8 —
       footRing()'s `phaseInactive`): the read-out names every such pair */
    label: 'Layer offset', fmt: (v, ui, shown) => {
      const pc = shown && shown.counts;
      const off = pc && pc.phaseInactive && pc.phaseInactive.length
        ? ` — INACTIVE between ${pc.phaseInactive.map((L) => `${pc.name.toLowerCase()} ${L} and ${L + 1} (${pc.whorlCounts[L - 1]} vs ${pc.whorlCounts[L]} petals)`).join(', ')}: their counts differ, so there is no one pitch to offset by — the inner whorl starts half its own pitch over`
        : '';
      return `${Number(v).toFixed(2)} slot${off}`;
    }, tier: 'standard', role: 'arrangement',
    /* HIDDEN UNDER FAN AS WELL AS CONTINUOUS, for a reason of its own rather
       than by analogy. Under CONTINUOUS there is one whorl and nothing to
       offset. Under FAN there are whorls, and offsetting one would be a rigid
       rotation of the inner fan OFF the mirror line — it would destroy the one
       plane the whole arrangement is about, silently, under a label that says
       "layer offset". That is why the fan is eligible for slot roles at every
       depth: `phase` is 0 on every descriptor by construction, not by a value
       the visitor happens to have left alone.
       RECORDED, NOT BUILT: a fan-specific alternation — the inner whorl offset
       by HALF a spacing so its petals sit in the outer whorl's gaps — is
       still mirror-symmetric and is the bilabiate form a real corolla has. It
       flips the toggle's parity per whorl, so each whorl would carry its own
       involution, and session B's "the plane is the BLOOM's" would need
       restating per whorl. It is a refinement with its own ruling and its own
       evidence; do not start it on the strength of this note. */
    visibleWhen: { all: [{ id: 'layerCount', min: 2 }, { not: { id: 'placement', oneOf: ['CONTINUOUS', 'FAN'] } }] } },

  /* THE PRIMITIVE'S angleRamp, per layer — and the control that does the work
     `height` was expected to do. Inner whorls stand more erect, which is what
     makes a layered bloom read as depth: at layerSize 0.90 x this default the
     inner whorl's tips sit 6.60 mm ABOVE the outer one's, with every foot
     still flat at z = 0. That is 5.5x the 1.20 mm lift a height control could
     reach before its feet left the hub slab.

     THE EXTREME SHIPS PHOTOGRAPHED, NOT CAPPED (Eva, Sep 1). At petalTilt 75
     x layerTilt 30 the third layer's effective tilt is 135 degrees and its
     blades lean back in over the centre. That is past petalTilt's own 75
     ceiling and is a state the tilt slider alone cannot reach. It is a shape
     decision rather than a hazard — the charter's standing finding is that a
     blade sweeping into the hub adds no boundary edges and can only read as
     MORE connected — and it is on the arrangement sheet's own cell so the
     ruling is made with eyes open. Capping is one range change with a picture
     as its evidence; do not cap it on the strength of reading this note. */
  { id: 'layerTilt', section: 'arrangement', kind: 'slider', min: 0, max: 30, step: 1, default: 12,
    label: 'Tilt step', fmt: (v, ui) => `+${v}° per ${perDepth(ui)}`, tier: 'standard', role: 'arrangement',
    /* hidden under Per-layer values (Q3.5): a layer given its own tilt owns it; a layer with none still takes the step */
    visibleWhen: { all: [{ id: 'layerCount', min: 2 }, { not: { ref: 'scopeLayersLive' } }] } },

  /* PER-LAYER VALUES (Scoping-b) — the toggle for RADIAL and, since Eva's
     ruling of Oct 16, the LAYERED SPIRAL (a spiral's turns are its layers —
     the geometry's SCOPE_LAYER_PLACEMENTS), the twin of `scopePetals` above:
     ON, the scope bar lists the layers and the panel edits the picked layer's
     own values, and the tube is unavailable (its terms read the global
     buckle, fringe and infill). Visible at ONE layer too — the predicate must
     not drive on `layerCount` (block 8 of buildMatrix iterates every control
     whose predicate reads it, choices included, and would add rows), and one
     layer is a legal, if plain, scope. A layer given its own length, width or
     tilt OWNS it (Q3.5) — the blade, and for the width the foot and the ring
     too (Oct 16) — and Shrink / Tilt step hide while this is on. */
  { id: 'scopeLayers', section: 'arrangement', kind: 'choice', default: SCOPE_TOGGLE_VALUES[0],
    options: [
      { value: SCOPE_TOGGLE_VALUES[0], label: 'Off — every layer shares the petal controls' },
      { value: SCOPE_TOGGLE_VALUES[1], label: 'On — pick a layer to give it its own values' },
    ],
    label: 'Per-layer values', fmt: scopeToggleFmt('layers'),
    tier: 'standard', role: 'arrangement',
    visibleWhen: { all: [{ id: 'placement', oneOf: [...SCOPE_LAYER_PLACEMENTS] }, { ref: 'headPresent' }] } },

  /* ===================================================================
     A LAYER'S OWN RING (#495, Eva's rulings of Nov 5 — read the geometry's
     LAYER_RING_RANGE block). Where the picked layer's whorl stands, as a
     FRACTION OF THE HUB RING (R0, the area rule's ring layer 1 stands on by
     default). A LAYER'S OWN VALUE, never a whole-bloom one: it is edited only
     with a layer picked in the scope bar, where it shows that layer's ring —
     its own where it owns one, else the DERIVED ring it is built on today (the
     ramp's or its own width's), so nothing moves until it is dragged; with no
     layer picked the page greys it and says so. Its whole-bloom value is never
     read (the geometry reads `values.layerRing` off a layer entry and nothing
     else), so it stays at its default and a saved file carries it inert.
     The range is the geometry's, imported (Q6) — RULED (Eva, Dec 14): the
     maximum stays 2.00, the slider's 0.10 is kept, and what binds below is the
     DERIVED floor (the smallest ring the layer's feet fit, told asked vs
     built). Past 1 the hub grows to the ring (Oct 16) and the layers owning no
     ring move out with the rim (Dec 14). */
  { id: 'layerRing', section: 'arrangement', kind: 'slider', min: LAYER_RING_RANGE[0], max: LAYER_RING_RANGE[1], step: LAYER_RING_STEP, default: 1,
    label: 'Layer ring', fmt: layerRingFmt, tier: 'standard', role: 'arrangement',
    visibleWhen: { all: [{ ref: 'scopeLayersLive' }, { ref: 'headPresent' }] } },

  /* ===================================================================
     A LAYER'S OWN PETAL COUNT (Eva's rulings of Nov 8 — option A of §18; read
     the geometry's LAYER_PETAL_COUNT_RANGE block). How many petals the picked
     layer's whorl carries: an OWNED VALUE that REPLACES the global Petals for
     that whorl, never an offset. Like Layer ring it is a VIEW of the picked
     layer: it shows that layer's own count where it owns one, else the GLOBAL
     count it takes, so nothing moves until it is dragged; with no layer
     picked the page greys it. Its whole-bloom value is never read (the
     geometry reads `values.layerPetalCount` off a layer entry and nothing
     else). RADIAL and SPIRAL only (`scopeLayersLive`): hidden under CONTINUOUS
     and FAN by ruling. The range is Petals' own 3-40, imported — RULED (Eva,
     Nov 8). */
  { id: 'layerPetalCount', section: 'arrangement', kind: 'slider', min: LAYER_PETAL_COUNT_RANGE[0], max: LAYER_PETAL_COUNT_RANGE[1], step: 1, default: 8,
    label: 'Layer petals', fmt: layerPetalCountFmt, tier: 'standard', role: 'arrangement',
    visibleWhen: { all: [{ ref: 'scopeLayersLive' }, { ref: 'headPresent' }] } },

  /* ===================================================================
     ORGANIC VARIANCE, BUILD 1 OF 3 — SIZE (Eva's rulings, §9 of
     docs/bloom-organic-variance-discovery.md). THREE CONTROLS, NOT FIVE
     (ruling 2): the size amount, plus the frequency and the phase that the
     form and spacing amounts of builds 2 and 3 will SHARE. `varianceSize` 0
     is the GUARD — the geometry's `sizeVarianceField` returns null there and
     the whorl primitive branches on it, so the shipping default is
     byte-identical by branch; frequency and phase are hidden AND inert at 0
     (the curl family's own gating), and the blanket sweep leaves them out
     through the harness's derived `VARIANCE_SUBS`. The ranges are IMPORTED
     from the geometry (Q6). Nothing here clamps against a neighbour: ruling
     1 makes the neighbour approach a TOLD flag, on the read-out's NEIGHBOURS
     line, on every build. */
  { id: 'varianceSize', section: 'variance', kind: 'slider',
    min: VARIANCE_SIZE_RANGE[0], max: VARIANCE_SIZE_RANGE[1], step: 0.01, default: 0,
    label: 'Size variance', tier: 'standard', role: 'arrangement',
    /* ±50 % (ruling 3): a petal runs from (1 - A) to (1 + A) of the control's
       own length and width, per slot, by where it stands round the axis. */
    fmt: (v) => {
      const a = Number(v);
      if (!(a > 0)) return 'off — every petal at its nominal size';
      return `±${(a * 100).toFixed(0)}% — petals from ${(1 - a).toFixed(2)}x to ${(1 + a).toFixed(2)}x of nominal, by azimuth`;
    },
    visibleWhen: { all: [] } },
  /* ===================================================================
     ORGANIC VARIANCE, BUILD 2 OF 3 — FORM. ONE amount moving spine curl, cup
     and twist per slot (ruling 3 names exactly those three), each by
     `A * g(theta) * half its own range`, composed after the whorl's role rows
     and clamped ONCE into the base's own range. It reads the SHARED frequency
     and phase above; 0 is the GUARD (`formVarianceField` returns null and the
     petal takes `petalStateFor` verbatim). The range is IMPORTED (Q6). */
  { id: 'varianceForm', section: 'variance', kind: 'slider',
    min: VARIANCE_FORM_RANGE[0], max: VARIANCE_FORM_RANGE[1], step: 0.01, default: 0,
    label: 'Form variance', tier: 'standard', role: 'arrangement',
    fmt: (v) => {
      const a = Number(v);
      if (!(a > 0)) return 'off — every petal at its whorl\'s curl, cup and twist';
      return `${(a * 100).toFixed(0)}% — per petal, up to ±${(a * 270).toFixed(0)}° curl, ±${(a * 1).toFixed(2)} cup, ±${(a * 180).toFixed(0)}° twist, by azimuth, the three a third of a cycle apart so no petal takes all three crests (clamped to each control's own range)`;
    },
    visibleWhen: { all: [] } },
  /* ===================================================================
     ORGANIC VARIANCE, BUILD 3 OF 3 — SPACING. ONE amount moving WHERE each
     petal stands round the axis, as a PITCH density `1 + A g(theta)` whose
     integral is the azimuth map (the geometry's `spacingVarianceField`). The
     FIXED maximum is 0.9, strictly below A = 1 where neighbours coincide
     (ruling 3); the pitch is positive for every A < 1, so the map is strictly
     monotonic and no petal can pass or meet its neighbour — nothing is
     clamped. It reads the SHARED frequency and phase; 0 is the GUARD. */
  { id: 'varianceSpacing', section: 'variance', kind: 'slider',
    min: VARIANCE_SPACING_RANGE[0], max: VARIANCE_SPACING_RANGE[1], step: 0.01, default: 0,
    label: 'Spacing variance', tier: 'standard', role: 'arrangement',
    fmt: (v, ui, shown) => {
      const a = Number(v);
      if (!(a > 0)) return 'off — every petal at its nominal azimuth';
      const rec = shown ? shown.spacingVariance : null;
      const fan = rec ? rec.fan : ui.placement === 'FAN';
      const floor = fan ? (1 - a) / (1 + a) : 1 - a;
      return `${(a * 100).toFixed(0)}% — the pitch runs from ${(1 - a).toFixed(2)}x to ${(1 + a).toFixed(2)}x of nominal round the ${fan ? 'fan (even about the mirror line, its span held)' : 'flower'}; every pair of petals at least ${floor.toFixed(3)}x the angle it stood apart at 0${fan ? ' (the fan is renormalised to keep its span)' : ''}`;
    },
    visibleWhen: { all: [] } },
  { id: 'varianceFrequency', section: 'variance', kind: 'slider',
    min: VARIANCE_FREQUENCY_RANGE[0], max: VARIANCE_FREQUENCY_RANGE[1], step: 1, default: 1,
    label: 'Variance frequency', tier: 'standard', role: 'arrangement',
    /* TOLD, NOT CAPPED (ruling 4): a wave needs more than two slots a cycle
       to draw as a wave; above that it ALIASES into scatter, a wanted look.
       The threshold is the builder's own (`shown.variance.nyquist`, the slot
       count over two on a ring, the fan's own pitch on a fan), so the read-out
       prints the OWNER's number rather than re-deriving one from the sliders. */
    fmt: (v, ui, shown) => {
      const f = Number(v);
      const rec = shown ? (shown.variance || shown.formVariance || shown.spacingVariance || null) : null;
      const fan = rec ? rec.fan : ui.placement === 'FAN';
      if (f === 0) return fan ? 'a ramp — smallest on the mirror line, largest at the edges of the fan' : 'a ramp — one side of the flower to the other, its seam at the phase';
      return `${f} cycle${f === 1 ? '' : 's'} ${fan ? 'across the fan (even about the mirror line)' : 'round the flower'}`
           + (rec && rec.aliased ? ` — ALIASED: more than ${Number.isInteger(rec.nyquist) ? rec.nyquist : rec.nyquist.toFixed(1)} cycles cannot be drawn on ${rec.n} slots and read as SCATTER` : '');
    },
    visibleWhen: { ref: 'varianceAnyPresent' } },
  { id: 'variancePhase', section: 'variance', kind: 'slider',
    min: VARIANCE_PHASE_RANGE[0], max: VARIANCE_PHASE_RANGE[1], step: 5, default: 0,
    label: 'Variance phase', tier: 'standard', role: 'arrangement',
    /* INERT ON A FAN, and said on the control: the fan's field is even about
       the mirror plane (§5 of the discovery doc), so a phase there would
       break the one plane the arrangement is about. The wave's largest petal
       stands where `f * azimuth + phase` is a whole turn; the ramp's SEAM
       (smallest beside largest) stands at the phase itself. */
    fmt: (v, ui, shown) => {
      const rec = shown ? (shown.variance || shown.formVariance || shown.spacingVariance || null) : null;
      const fan = rec ? rec.fan : ui.placement === 'FAN';
      if (fan) return `${Number(v).toFixed(0)}° — INERT on a fan: the field is even about the mirror line`;
      return `${Number(v).toFixed(0)}° — turns the wave round the axis (the ramp's seam sits here)`;
    },
    visibleWhen: { ref: 'varianceAnyPresent' } },

  /* ZYGOMORPHY'S CONTROLS WERE HERE — the ALL / INNER deltas, the RADIAL labellum
     and hood, and the fan's per-petal groups. RETIRED into parameter scoping
     (Q3.4): see RETIRED_IDS and `migrateRoles` at the top of this file. */

  /* THE CENTER ROWS WERE HERE (the A/B rig: centerStyle and its four
     sub-sliders) and are RETIRED — see RETIRED_IDS at the top of this file
     and the charter's session-20 entry. The `role: 'center'` vocabulary is
     carried by the androecium below (session 21) and by the gynoecium when
     it lands (B3).

     ===================================================================
     THE ANDROECIUM (session 21, phase 2 B2 — Eva's Phase A rulings). Ships
     ABSENT: `stamenCount` 0 is the shipping default, so every pre-existing
     export is bit-identical by construction and the four sub-controls are
     hidden AND inert there (`androeciumPresent`). The anther is ONE shape,
     the PILL (A1, FIXED) — no enum, no sub-controls; its proportions are two
     constants in bloom-geometry.js. The filament's diameter is the sheet
     thickness (Part thickness owns the material dimension); its curve is
     spineLaw() at a curl of 0 as the identity.

     `stamenSpread` IS A MULTIPLIER ON A DERIVED RADIUS, the petal `spread`
     precedent (Eva's Q1: the radius is a range — a reference rule plus a
     control; whether multiplier or millimetres is B2's recommendation and
     her ruling). The reference is the androecium's OWN area rule, the disc
     the filament cross-sections would tile; the range runs out to the hub
     radius, where footRing() CLAMPS it and the read-out says so. A stamen
     standing inside the petal-root annulus is FLAGGED, never refused. */
  { id: 'stamenCount', section: 'androecium', kind: 'slider', min: 0, max: 120, step: 1, default: 0,
    /* AT 0 THE READ-OUT SAYS WHAT HAPPENS TO THE REST OF THE PART (Eva, Sep 6,
       session 23): the four sub-controls hide and go inert, and their values
       are KEPT — printed here from the state itself, because hidden sliders
       are sliders the visitor cannot read. The layout is the stored value's
       own word. See the Center section's note in SECTIONS. */
    label: 'Stamens', fmt: (v, ui) => (Number(v) === 0
      ? `none — its settings are kept (${String(ui.stamenLayout).toLowerCase()}, spread ${Number(ui.stamenSpread).toFixed(2)}x, ${ui.stamenLength} mm, curl ${ui.stamenCurl}°) and return with the count`
      : `${v} stamen${Number(v) === 1 ? '' : 's'}, pill anthers`),
    tier: 'standard', role: 'center', visibleWhen: { ref: 'androeciumEligible' } },
  { id: 'stamenLayout', section: 'androecium', kind: 'choice', default: 'RING',
    options: [
      { value: 'RING', label: 'One ring (a whorl)' },
      { value: 'DISC', label: 'Disc (a Vogel spiral)' },
    ],
    label: 'Layout',
    fmt: (v) => (v === 'DISC' ? 'every stamen at its own radius, r ∝ √i at the golden angle' : 'evenly around one ring'),
    tier: 'standard', role: 'center', visibleWhen: { ref: 'androeciumPresent' } },
  /* THE DEAD TRAVEL IS SHOWN ON THE CONTROL, AND THE RANGE IS NOT TOUCHED
     (Eva, Sep 6, session 23). On the shipping hub the multiplier saturates
     at 1.77x with six on a ring in export mode (5.60x live — the floored
     foot) and the slider runs to 6; the read-out below the buttons already
     confessed it in prose. Now the control itself says it: `cap` names WHERE
     the owner's number lives — footRing()'s own `saturation`, the hub radius
     less a filament radius over the reference, (hub − r) / (r √N) — and the
     app draws that point on the slider's track and prints it in this
     read-out, from the SHOWN build's record (the third `fmt` argument), never
     re-derived here. Two things this deliberately is NOT: the range is NOT
     narrowed (the saturation is 13.7 at one stamen and 123 on the largest
     hub — no static range is dead-free, and narrowing breaks the big cases),
     and the maximum is NOT adaptive (a stored 4.00 that meant a different
     radius on a different hub would break saved designs). Full range,
     clamped, TOLD — the curl's ruling — with the telling moved onto the
     slider. STAMEN_SPREAD_MAX is one owner for the range's top and the
     read-out's "within reach" test. */
  { id: 'stamenSpread', section: 'androecium', kind: 'slider', min: 0.6, max: STAMEN_SPREAD_MAX, step: 0.05, default: 2,
    label: 'Stamen spread',
    fmt: (v, ui, shown) => {
      const x = Number(v).toFixed(2);
      const A = shown && shown.androecium;
      if (!A) return `${x}x the reference — out to the hub radius`;
      const sat = A.saturation.toFixed(2);
      if (A.onAxis) return `${x}x asked — ON THE AXIS (${shown.mode}): this hub is narrower than a filament radius, the whole slider is dead here`;
      if (A.clamped) return `${x}x asked — CLAMPED at ${sat}x (${shown.mode}), as far as this hub goes; the travel above the mark is dead`;
      if (A.saturation < STAMEN_SPREAD_MAX) return `${x}x the reference — this hub saturates at ${sat}x (${shown.mode}), the mark on the slider`;
      return `${x}x the reference — out to the hub radius (no dead travel on this hub)`;
    },
    cap: (shown) => (shown && shown.androecium ? shown.androecium.saturation : null),
    tier: 'standard', role: 'center', visibleWhen: { ref: 'androeciumPresent' } },
  /* THE CEILING IS A FIXED 120 mm (F1.2 — Eva's ruling Q2.2, Oct 12; was a
     registry bound of 40) and BOTH ends are IMPORTED from the geometry's
     `STAMEN_LENGTH_RANGE`, which is also the clamp the variance below is
     held to: the slider's end and the clamp are one declaration. */
  { id: 'stamenLength', section: 'androecium', kind: 'slider', min: STAMEN_LENGTH_RANGE[0], max: STAMEN_LENGTH_RANGE[1], step: 1, default: 20,
    label: 'Filament length', fmt: (v) => `${v} mm free, above the hub`,
    tier: 'standard', role: 'center', visibleWhen: { ref: 'androeciumPresent' } },
  /* THE LENGTH VARIANCE (F1.2 — Eva's ruling Q2.1): RANDOM per stamen,
     SEEDED from the stamen's own index (never a control, never the shared
     variance wave), so a design reproduces from its controls. The amount is
     a fraction of the length: each filament is built at
     `length x (1 + amount x u_i)`, u_i in [-1, 1] from the geometry's own
     seed law, CLAMPED to the 5..120 mm range and TOLD here from the SHOWN
     build's record (the third `fmt` argument), never re-derived. Default 0
     is byte-identical by BRANCH in the geometry. Hidden and inert with no
     androecium; a visible slider whose predicate reaches `stamenCount`, so
     the harness's derived STAMEN_SUBS keeps it out of the blanket sweep and
     `ALL MAX` never carries it (its filaments stay one length). */
  { id: 'stamenLengthVariance', section: 'androecium', kind: 'slider', min: STAMEN_LENGTH_VARIANCE_RANGE[0], max: STAMEN_LENGTH_VARIANCE_RANGE[1], step: 0.05, default: 0,
    label: 'Length variance',
    fmt: (v, ui, shown) => {
      const a = Number(v);
      if (a === 0) return 'none — every filament at the length above (seeded per stamen when raised; a design reproduces)';
      const A = shown && shown.androecium;
      const head = `±${Math.round(a * 100)}% of the length, random per stamen from its own index (seeded — the same design builds the same filaments)`;
      if (!A) return head;
      return `${head} → ${A.lengthMinMm.toFixed(1)}–${A.lengthMaxMm.toFixed(1)} mm built (${shown.mode})${A.lengthsClamped ? ` — ${A.lengthsClamped} of ${A.count} CLAMPED to the ${A.lengthRange[0]}–${A.lengthRange[1]} mm range, told` : ''}`;
    },
    tier: 'standard', role: 'center', visibleWhen: { ref: 'androeciumPresent' } },
  { id: 'stamenCurl', section: 'androecium', kind: 'slider', min: -180, max: 180, step: 5, default: 0,
    label: 'Filament curl', fmt: (v) => (Number(v) === 0 ? 'straight, along the surface normal' : `${v}° — ${Number(v) > 0 ? 'bends in over the centre' : 'reflexes outward'}`),
    tier: 'standard', role: 'center', visibleWhen: { ref: 'androeciumPresent' } },
  /* THE HELICAL FILAMENT (F1.3a — Eva's rulings Q2.3 / Q2.5, Oct 12): a
     CHOICE of coil mode. NONE is the plain rod by branch (the default, so
     every stored design builds the bytes it did); INDEPENDENT coils each
     filament along its own length about the curled centreline above, at its
     own phase DERIVED from the stamen's index (never a control — the length
     variance's seed precedent). BRAIDED (F1.3b, Q2.4 — ONE bundle of every
     filament about a shared axis) lays each strand from its own root onto the
     bundle and winds it there; the radius and the turns are the bundle's, and
     a picked STRAND (the scope bar) carries its own. */
  { id: 'stamenCoil', section: 'androecium', kind: 'choice', default: 'NONE',
    options: [
      { value: 'NONE', label: 'None (a plain filament)' },
      { value: 'INDEPENDENT', label: 'Independent coil' },
      { value: 'BRAIDED', label: 'Braided (one bundle)' },
    ],
    label: 'Coil',
    fmt: (v, ui, shown) => {
      if (v === 'BRAIDED') {
        const C = shown && shown.androecium && shown.androecium.coil;
        if (Number(ui.stamenCoilRadius) === 0) return 'one braided bundle — at a radius of 0 every filament is the plain filament';
        if (!C) return 'every filament gathers from its own root onto one bundle about the centre and winds round it';
        return `every filament gathers from its own root onto one bundle about the centre and winds round it — ${C.arcMaxMm.toFixed(1)} mm of wire at the longest (${shown.mode})${C.strandsScoped ? `, ${C.strandsScoped} strand${C.strandsScoped === 1 ? '' : 's'} with values of ${C.strandsScoped === 1 ? 'its' : 'their'} own` : ''}`;
      }
      if (v !== 'INDEPENDENT') return 'a plain filament along its curl';
      const C = shown && shown.androecium && shown.androecium.coil;
      if (Number(ui.stamenCoilRadius) === 0) return 'each filament its own coil — at a radius of 0 it is the plain filament';
      if (!C) return 'each filament coils along its own length, at its own phase (seeded from its index)';
      return `each filament coils along its own length, at its own phase (seeded from its index) — ${C.arcMaxMm.toFixed(1)} mm of wire at the longest (${shown.mode})`;
    },
    tier: 'standard', role: 'center', visibleWhen: { ref: 'androeciumPresent' } },
  /* THE RADIUS AND THE TURNS — both ranges are the geometry's own
     declarations, imported (session 29's Q6 shape). The floor (Q2.3, one
     sheet thickness of radius of curvature) CLAMPS the turns, and on a filament
     too short for its own ramp the radius, and both are TOLD here from the
     SHOWN build's record — never re-derived. */
  { id: 'stamenCoilRadius', section: 'androecium', kind: 'slider', min: STAMEN_COIL_RADIUS_RANGE[0], max: STAMEN_COIL_RADIUS_RANGE[1], step: 0.1, default: STAMEN_COIL_RADIUS_DEFAULT,
    label: 'Coil radius',
    fmt: (v, ui, shown) => {
      const r = Number(v);
      if (r === 0) return '0 — no coil: the plain filament, byte for byte';
      const C = shown && shown.androecium && shown.androecium.coil;
      const head = ui.stamenCoil === 'BRAIDED' ? `${r.toFixed(1)} mm from the bundle's axis to each strand` : `${r.toFixed(1)} mm from the filament's axis to the wire`;
      if (ui.stamenCoil === 'BRAIDED') {
        const told = [];
        if (C && C.gathersClampedCount) told.push(`${C.gathersClampedCount} of ${shown.androecium.count} strands too short to gather all the way in under one sheet thickness of curvature: they lean toward the bundle and do not wind`);
        if (C && C.foldClampedCount) told.push(`${C.foldClampedCount} of ${shown.androecium.count} laid closer than asked by the FOLD LIMIT (the curled bundle's radius less one sheet thickness)`);
        return told.length ? `${head} — ${told.join('; ')} (${shown.mode}), told` : head;
      }
      if (!C || !C.radiusClampedCount) return head;
      return `${head} — ${C.radiusClampedCount} of ${shown.androecium.count} CLAMPED to ${C.radiusMinMm.toFixed(2)} mm at the narrowest (${shown.mode}): too short a filament to ramp a coil that wide in under one sheet thickness of curvature, told`;
    },
    tier: 'standard', role: 'center', visibleWhen: { ref: 'stamenCoilOn' } },
  { id: 'stamenCoilTurns', section: 'androecium', kind: 'slider', min: STAMEN_COIL_TURNS_RANGE[0], max: STAMEN_COIL_TURNS_RANGE[1], step: 0.25, default: STAMEN_COIL_TURNS_DEFAULT,
    label: 'Coil turns',
    fmt: (v, ui, shown) => {
      const n = Number(v);
      const C = shown && shown.androecium && shown.androecium.coil;
      const head = ui.stamenCoil === 'BRAIDED'
        ? `${n} turn${n === 1 ? '' : 's'} of the bundle over the filament length, every strand the same hand as a coil (clockwise seen from above as it rises)${C && C.revolutionsMax !== undefined ? ` — ${C.revolutionsMin.toFixed(2)}–${C.revolutionsMax.toFixed(2)} laid after each strand gathers` : ''}`
        : `${n} turn${n === 1 ? '' : 's'} over each filament's length (clockwise seen from above as it rises)`;
      if (!C || !C.turnsClampedCount) return head;
      return `${head} — ${C.turnsClampedCount} of ${shown.androecium.count} CLAMPED by the curvature floor (one sheet thickness of radius) to ${C.turnsMin.toFixed(2)}–${C.turnsMax.toFixed(2)} turns built (${shown.mode}), told`;
    },
    tier: 'standard', role: 'center', visibleWhen: { ref: 'stamenCoilBuilt' } },

  /* ===================================================================
     THE TIP'S SEVEN, INSTANCED (session 30 — Eva's Q7, the generator that
     sessions 27 and 29 deferred "until instanced twice is observable"). It
     is observable now: `tipControls()` below is called ONCE per entry of
     TIP_INSTANCES and produces that instance's seven rows from
     TIP_DESCRIPTORS, so the anther's and the stigma's controls are ONE spec
     with two prefixes — kind, bounds, step, label, tier, role and the
     read-out's shape cannot differ between them because they are not written
     twice. What CAN differ is exactly what TIP_INSTANCES declares: the
     section, the presence predicate the seven are gated on, the words, and
     the two defaults (count and aim) that make a trifid a trifid. The panel
     gate asserts that partition on the emitted rows and its negative control
     drifts one instance to prove the assertion can fire.

     THE DEFAULTS REPRODUCE TODAY'S PILL AND TODAY'S TRIFID EXACTLY, and that
     is a CONSTRUCTION: size and elongation default to the two constants every
     earlier export was built at (imported, one owner), the outline to the
     circle (roundedness 1, where the blend is exactly 1 and the lattice is
     the rod's own — so the pinch default, 1.00 for BOTH tips, moves no
     byte on either; the stigma's was re-derived at its own dimensions, which
     ARE the anther's, see TIP_PINCH_DEFAULT), the anther's count and
     spread to one lump on the rod's axis (the Rodrigues identity), the
     stigma's to STIGMA_LOBES at STIGMA_LOBE_SPREAD_DEG (the constants
     footRing() used to read). Both byte instruments measure it anyway.

     ALL SEVEN ARE GATED ON THE INSTANCE'S PRESENCE PREDICATE: with no stamens
     there is no anther to shape, with no style no stigma. Two are gated
     FURTHER, on the instance's outline-live predicate — see the predicate.

     `fmt` receives the INSTANCE as a fourth argument and reads the owner's
     numbers from `shown[part][record]` — the shown build's own descriptor,
     never re-derived here — and the sibling controls through the instance's
     own ids. */
  ...TIP_INSTANCES.map((t) => tipControls(t)).flat(),

  /* ===================================================================
     THE GYNOECIUM (session 22, phase 2 B3 — Eva's rulings). Ships ABSENT:
     `gynoecium` NONE is the shipping default, so every pre-existing export
     is bit-identical by construction and the two sub-controls are hidden
     AND inert there (`gynoeciumPresent`). A CHOICE and not a count: there is
     one style or none (count 1, radius 0, on the axis — the ruling), and a
     0..1 slider would have read as a count that could grow. The stigma is
     ONE shape, the TRIFID (S2, FIXED) — no enum, no sub-controls; its lobe
     count and spread are two constants in bloom-geometry.js beside the
     anther's two. The style's diameter is the sheet thickness (Part
     thickness owns the material dimension, the filament's own rule); its
     curve is spineLaw() at a curl of 0 as the identity, the filament's own
     rod. "Pistil" is the whole female unit and is not what this controls
     (Eva, Sep 5): the section is the gynoecium, the control is the style. */
  { id: 'gynoecium', section: 'gynoecium', kind: 'choice', default: 'NONE',
    options: [
      { value: 'NONE', label: 'None' },
      { value: 'STYLE', label: 'A style, trifid stigma' },
    ],
    label: 'Style',
    /* AT NONE THE READ-OUT SAYS THE TWO SUB-CONTROLS ARE KEPT, with their
       values (Eva, Sep 6, session 23) — the stamen count's own clause. */
    fmt: (v, ui) => (v === 'STYLE' ? 'one style on the axis, one sheet thick, tipped with the trifid stigma'
      : `none — its settings are kept (${ui.styleLength} mm, curl ${ui.styleCurl}°) and return with the style`),
    tier: 'standard', role: 'center', visibleWhen: { ref: 'gynoeciumEligible' } },
  { id: 'styleLength', section: 'gynoecium', kind: 'slider', min: 5, max: 40, step: 1, default: 25,
    label: 'Style length', fmt: (v) => `${v} mm free, above the hub`,
    tier: 'standard', role: 'center', visibleWhen: { ref: 'gynoeciumPresent' } },
  { id: 'styleCurl', section: 'gynoecium', kind: 'slider', min: -180, max: 180, step: 5, default: 0,
    label: 'Style curl', fmt: (v) => (Number(v) === 0 ? 'straight, up the axis' : `${v}° — bends over the apex`),
    tier: 'standard', role: 'center', visibleWhen: { ref: 'gynoeciumPresent' } },

  /* ===================================================================
     SEPALS, PART 1 — THE WHORL (Eva's ruling: "a sepal is a petal"). Five
     controls of its own, then one instanced copy of every petal shape, form
     and curl control (`sepalTwinControls`, spliced in after this array from
     the geometry's own SEPAL_TWINS table — see below). `sepalCount` is the
     GUARD: 0 builds nothing and hides everything else, so the shipped default
     is byte-identical by branch. Every range is IMPORTED from the geometry
     (Q6). The COUNT's ceiling and the ANGLE's limit are DERIVED per build and
     told on the control (the `stamenSpread` ruling: full range, clamped,
     told, the dead travel hatched on the track).
     =================================================================== */
  { id: 'sepalCount', section: 'sepals', kind: 'slider',
    min: SEPAL_COUNT_RANGE[0], max: SEPAL_COUNT_RANGE[1], step: 1, default: 0,
    label: 'Sepals',
    fmt: (v, ui, shown) => {
      const n = Math.round(Number(v));
      if (n === 0) return 'none — no sepal whorl is built';
      const S = shown && shown.sepals;
      if (!S) return `${n} asked`;
      if (S.unavailable) return `${n} asked — UNAVAILABLE under SPHERE: a closed head has no underside ring (told, none built)`;
      const A = S.attachment;
      const where = A && A.mode === 'HUB' ? `on the hub's flare, ${A.frac.toFixed(2)} of the way up` : 'at the hub\'s rim';
      return `${S.count} ${where}` + (S.countClamped ? ` — CLAMPED from ${S.asked} at the petal count (${S.ceilingOf}); the travel above the mark is dead` : ` (the ceiling is ${S.ceiling}: ${S.ceilingOf})`);
    },
    cap: (shown) => (shown && shown.sepals && !shown.sepals.unavailable ? shown.sepals.ceiling : null),
    tier: 'standard', role: 'sepal', visibleWhen: { ref: 'sepalsEligible' } },
  /* THE TIER COUNT (F1.1a — feature map §1 / §11 Q1.1–Q1.5; the geometry's
     SEPAL TIERS block has the derivation and the proposed ceiling). N whorls
     of sepals down the hub-to-stem join; 1 is today's whorl by branch. A
     WHORL-LEVEL value: out of the blanket sweep (its guard is the count), never
     a tier's own offset. Told from the builder's own record: how many were
     built, where each sits, and why one was not (no stem, no room, inert). */
  { id: 'sepalTiers', section: 'sepals', kind: 'slider',
    min: SEPAL_TIER_RANGE[0], max: SEPAL_TIER_RANGE[1], step: 1, default: SEPAL_TIER_DEFAULT,
    label: 'Sepal tiers',
    fmt: (v, ui, shown) => {
      const n = Math.round(Number(v));
      if (n <= 1) return 'one — the whorl above; more step down the hub-to-stem join (needs a stem)';
      const S = shown && shown.sepals;
      if (!S || S.unavailable) return `${n} asked`;
      const tiers = S.tiers || [];
      const built = tiers.filter((T) => T.present);
      const notBuilt = tiers.filter((T) => !T.present);
      const where = built.map((T) => `tier ${T.tier + 1} at ${T.attachment.frac.toFixed(2)}${T.order && T.order.orderClamped ? ' (ORDER-CLAMPED under the tier above)' : ''}`).join(', ');
      return `${built.length} of ${n} built — ${where}` + (notBuilt.length ? `; tier${notBuilt.length === 1 ? '' : 's'} ${notBuilt.map((T) => T.tier + 1).join(', ')} NOT built: ${notBuilt[0].why}` : '') + '; pick a tier above the panel to give it its own values';
    },
    tier: 'standard', role: 'sepal', visibleWhen: { ref: 'sepalTiersLive' } },
  { id: 'sepalScale', section: 'sepals', kind: 'slider',
    min: SEPAL_SCALE_RANGE[0], max: SEPAL_SCALE_RANGE[1], step: 0.05, default: SEPAL_SCALE_DEFAULT,
    label: 'Sepal size',
    fmt: (v, ui) => {
      const k = Number(v), L = Number(ui.sepalLength) > 0, W = Number(ui.sepalWidth) > 0;
      if (L && W) return `${k.toFixed(2)}x — INERT: the sepal has its own length and width`;
      if (L) return `${k.toFixed(2)}x the petal's WIDTH — ${(k * Number(ui.petalWidth)).toFixed(1)} mm wide (the length is the sepal's own)`;
      if (W) return `${k.toFixed(2)}x the petal's LENGTH — ${(k * Number(ui.petalLength)).toFixed(1)} mm long (the width is the sepal's own)`;
      return `${k.toFixed(2)}x the petal — ${(k * Number(ui.petalLength)).toFixed(1)} mm long, ${(k * Number(ui.petalWidth)).toFixed(1)} mm wide (the width follows the length; set a length or width below to give the sepal its own)`;
    },
    tier: 'standard', role: 'sepal', visibleWhen: { ref: 'sepalScaleLive' } },
  /* THE SEPAL'S OWN LENGTH AND WIDTH (Eva's rulings, Oct 13 — the geometry's
     SEPAL_LENGTH_RANGE / SEPAL_WIDTH_RANGE block has the derivation). 0 is the
     sentinel: the petal's x size. A set value WINS for its axis. The ruled
     floor (5 mm / 3 mm) is applied by the geometry below the sentinel and
     told here; the DRAWN length is printed beside the asked one when the tip
     floor shortens a narrow blade (ruling 4). Own rows, NOT twins: a twin may
     only narrow the petal's range, and a sepal may be longer than the petal. */
  { id: 'sepalLength', section: 'sepals', kind: 'slider',
    min: 0, max: SEPAL_LENGTH_RANGE[1], step: 1, default: 0,
    label: 'Sepal length',
    fmt: (v, ui, shown) => {
      const x = Number(v);
      if (!(x > 0)) return `the petal's x size — ${(Number(ui.sepalScale) * Number(ui.petalLength)).toFixed(1)} mm (0 = follow the petal; ${SEPAL_LENGTH_RANGE[0]}..${SEPAL_LENGTH_RANGE[1]} mm is the sepal's own)`;
      const asked = Math.max(x, SEPAL_LENGTH_RANGE[0]);
      let s = `${asked.toFixed(0)} mm` + (x < SEPAL_LENGTH_RANGE[0] ? ` — ${x} asked, FLOORED at ${SEPAL_LENGTH_RANGE[0]} mm (told)` : '');
      const S = shown && shown.sepals && !shown.sepals.unavailable ? shown.sepals : null;
      if (S && typeof S.drawnLengthMm === 'number' && Math.abs(S.drawnLengthMm - asked) > 0.05) s += ` asked · DRAWN ${S.drawnLengthMm.toFixed(1)} mm (${S.drawnLengthMm < asked ? 'the tip floor shortens a narrow blade' : 'the apex nib carries the blade past the asked length'})`;
      return s;
    },
    tier: 'standard', role: 'sepal', visibleWhen: { ref: 'sepalsPresent' } },
  { id: 'sepalWidth', section: 'sepals', kind: 'slider',
    min: 0, max: SEPAL_WIDTH_RANGE[1], step: 0.5, default: 0,
    label: 'Sepal width',
    fmt: (v, ui) => {
      const x = Number(v);
      if (!(x > 0)) return `the petal's x size — ${(Number(ui.sepalScale) * Number(ui.petalWidth)).toFixed(1)} mm (0 = follow the petal; ${SEPAL_WIDTH_RANGE[0]}..${SEPAL_WIDTH_RANGE[1]} mm is the sepal's own)`;
      const asked = Math.max(x, SEPAL_WIDTH_RANGE[0]);
      return `${asked.toFixed(1)} mm` + (x < SEPAL_WIDTH_RANGE[0] ? ` — ${x} asked, FLOORED at ${SEPAL_WIDTH_RANGE[0]} mm (told)` : '') + ' (the foot follows: petal foot x own width / petal width x breadth)';
    },
    tier: 'standard', role: 'sepal', visibleWhen: { ref: 'sepalsPresent' } },
  { id: 'sepalHeight', section: 'sepals', kind: 'slider',
    min: SEPAL_HEIGHT_RANGE[0], max: SEPAL_HEIGHT_RANGE[1], step: 0.05, default: SEPAL_HEIGHT_DEFAULT,
    label: 'Sepal height',
    /* THE ATTACHMENT IS TOLD FROM THE BUILDER'S OWN SOLVE: a fraction of the
       hub's AXIAL extent from the stem end up to where the hub meets the head,
       the point the foot landed on, and — where there is no hub below the head
       to attach partway down — that the sepals sit at the rim and why. */
    fmt: (v, ui, shown) => {
      const f = Number(v);
      const base = `${f.toFixed(2)} of the way up the hub from the stem end${f === 1 ? ' — at the head' : f === 0 ? ' — at the stem end' : ''}`;
      const S = shown && shown.sepals, A = S && !S.unavailable && S.attachment;
      if (!A) return base;
      if (A.mode !== 'HUB') return `${base} — INERT here, the sepals sit at the rim: ${A.why}`;
      return `${base}: the foot lands on the flare at r ${A.rAttach.toFixed(2)} mm, ${A.belowHeadMm.toFixed(2)} mm below the head's underside (the hub hangs ${A.extentMm.toFixed(2)} mm; the same fraction of its surface ARC would land ${A.arc.deltaMm.toFixed(2)} mm away — the AXIAL reading is built)`;
    },
    tier: 'standard', role: 'sepal', visibleWhen: { ref: 'sepalsPresent' } },
  { id: 'sepalPhase', section: 'sepals', kind: 'slider',
    min: SEPAL_PHASE_RANGE[0], max: SEPAL_PHASE_RANGE[1], step: 0.01, default: SEPAL_PHASE_DEFAULT,
    label: 'Sepal offset',
    fmt: (v, ui, shown) => {
      const f = Number(v);
      const word = f === 0 ? 'ALIGNED with the petals' : f === 1 ? 'ALIGNED with the next petal' : Math.abs(f - 0.5) < 1e-9 ? 'INTERLEAVED — half a pitch' : f < 0.5 ? 'toward aligned' : 'past interleaved';
      const S = shown && shown.sepals;
      return `${f.toFixed(2)} of ${S ? S.phaseAgainst : 'the petal pitch'}` + (S && !S.unavailable ? ` = ${S.phaseDeg.toFixed(2)}° of a ${S.pitchDeg.toFixed(2)}° pitch` : '') + ` — ${word}`;
    },
    tier: 'standard', role: 'sepal', visibleWhen: { ref: 'sepalsPresent' } },
  { id: 'sepalFootBreadth', section: 'sepals', kind: 'slider',
    min: SEPAL_FOOT_BREADTH_RANGE[0], max: SEPAL_FOOT_BREADTH_RANGE[1], step: 0.05, default: SEPAL_FOOT_BREADTH_DEFAULT,
    label: 'Foot breadth',
    /* THE CLAMP IS TOLD FROM THE BUILDER'S OWN RECORD (the leaf tip's precedent),
       never re-derived here from a constant. */
    fmt: (v, ui, shown) => {
      const k = Number(v).toFixed(2);
      const S = shown && shown.sepals;
      if (!S || S.unavailable) return `${k}x the sepal's share of the petal foot`;
      return `${k}x — ${S.footMm.toFixed(2)} mm across where it meets the hub` + (S.footClamped ? ` (CLAMPED from ${S.footAskedMm.toFixed(2)}: the print floor is ${S.footFloorMm.toFixed(2)} mm, the arc each sepal owns at its ring ${S.footCeilingMm.toFixed(2)})` : ` (asked ${S.footAskedMm.toFixed(2)}, between the ${S.footFloorMm.toFixed(2)} mm floor and the ring's ${S.footCeilingMm.toFixed(2)} mm arc)`);
    },
    tier: 'standard', role: 'sepal', visibleWhen: { ref: 'sepalsPresent' } },
  { id: 'sepalAngle', section: 'sepalCurl', kind: 'slider',
    min: SEPAL_ANGLE_RANGE[0], max: SEPAL_ANGLE_RANGE[1], step: SEPAL_ANGLE_STEP, default: SEPAL_ANGLE_DEFAULT,
    label: 'Sepal angle',
    /* THE LIMIT IS DRAWN PER BUILD AND TOLD, WITH ITS REASON — the first slider
       position at which a sepal clips a petal, read from the builder's own
       scan, never from a typed number. The travel above it is hatched. */
    fmt: (v, ui, shown) => {
      const a = Number(v);
      const S = shown && shown.sepals, L = S && S.limit;
      const base = `${a}° from the hub plane${a > 0 ? ', toward the petals' : a < 0 ? ', reflexed below' : ' — flat'}`;
      if (!L) return base;
      if (L.everywhere) return `${base} — CLAMPED to ${L.angleBuiltDeg}°: the sepals clip the petals at EVERY angle here (${L.kind} on petal ${L.petal}), so the range floor is built`;
      const reason = L.contactDeg === null ? 'no contact anywhere in the range' : `at ${L.contactDeg}° sepal ${L.sepal} ${L.kind === 'crossing' ? 'crosses' : L.kind === 'coincident' ? 'lies in' : 'stands on top of'} petal ${L.petal}`;
      return L.clamped
        ? `${base} — CLAMPED to ${L.angleBuiltDeg}°, the last angle clear of the petals (${reason}); the travel above the mark is dead`
        : `${base} — clear of the petals up to ${L.limitDeg}° (${reason}; measured on the built rows in both modes)`;
    },
    cap: (shown) => (shown && shown.sepals && shown.sepals.limit && !shown.sepals.unavailable ? (shown.sepals.limit.limitDeg === null ? SEPAL_ANGLE_RANGE[0] : shown.sepals.limit.limitDeg) : null),
    tier: 'standard', role: 'sepal', visibleWhen: { ref: 'sepalsPresent' } },

  /* THE STEM'S TWO CONTROLS (session 43). Length is the GUARD — 0 is no stem,
     and the diameter is hidden AND inert there — which is lobeDepth's shape and
     stamenCount's, and is what keeps every pre-stem row byte-identical by
     branch rather than by an argument about arithmetic.
     BOTH RANGES ARE IMPORTED from the geometry, never restated (Q6): the 3 mm
     floor is Eva's stated minimum outer diameter and the bore rule reads it. */
  { id: 'stemLength', section: 'stem', kind: 'slider',
    min: STEM_LENGTH_RANGE[0], max: STEM_LENGTH_RANGE[1], step: 1, default: 0,
    label: 'Stem length',
    /* TOTAL AND VISIBLE ARE TWO NUMBERS (Eva, Sep 13). On a domed head the
       attachment face is high inside the bowl, so part of the stem is hidden by
       the head itself — 4.13 mm at rise 0.5 and 8.12 at a hemisphere, measured.
       A user setting 30 mm and seeing 22 mm would think it was broken, so the
       read-out says both; the hidden part is DERIVED per build and printed
       there, never tabulated here. */
    fmt: (v) => (Number(v) === 0 ? 'none — no stem is built' : `${v} mm total, from the hub's underside (the read-out says how much of it the head hides)`),
    /* `{ all: [] }` is this registry's own "never gated" sentinel, carried by
       every ungated control rather than left off: evalPredicate returns true
       for it, predicateDrivers returns nothing for it, and the panel gate reads
       the shape directly. The stem's length used to be gated on a placement
       predicate; the sphere channel retired that, and the row takes the
       sentinel rather than dropping the field. */
    tier: 'standard', role: 'stem', visibleWhen: { all: [] } },
  { id: 'stemDiameter', section: 'stem', kind: 'slider',
    min: STEM_DIAMETER_RANGE[0], max: STEM_DIAMETER_RANGE[1], step: 0.5, default: 6,
    label: 'Stem diameter',
    /* THE BORE IS DERIVED AND TOLD, never a control: Eva's one rule is
       `bore = max(0, outerRadius - 1.5)`, so the stem is a SOLID cylinder at
       the 3 mm floor and hollow above it, with a wall of exactly 1.5 mm
       wherever it is hollow. The read-out states which of the two it is. */
    fmt: (v) => { const R = Number(v) / 2, bore = stemBoreRadius(R);
      return bore === 0 ? `${v} mm across — SOLID (the bore closes at or under ${2 * STEM_MIN_WALL_MM} mm)`
                        : `${v} mm across, ${(2 * bore).toFixed(1)} mm bore — a ${STEM_MIN_WALL_MM} mm wall`; },
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'stemPresent' } },
  /* THE STEM'S END (Eva's ruling 7, stem session 3 — docs/bloom-stem-cut-outcome.md).
     A full 45-degree florist's cut at the FREE end, shipping ON. The object not
     standing is accepted by ruling; accepting that the default does not stand
     is not forbidding a stem that does, which is why this is a CONTROL and not
     a constant. Every number it prints is the plan's own (`shown.stem.cut`):
     the land is DERIVED from the print floor and the nozzle and drawn on the
     tube's own lattice, the plug under a cut hollow stem is derived from the
     cut and Eva's wall, and a stem shorter than its own cut is TOLD. */
  { id: 'stemCut', section: 'stem', kind: 'choice', default: STEM_CUT_VALUES[0],
    options: [
      { value: 'FLORIST', label: `${STEM_CUT_DEG}\u00b0 florist's cut (the object does not stand)` },
      { value: 'FLAT', label: 'Flat (square across)' },
    ],
    label: 'Stem end',
    fmt: (v, ui, shown) => {
      if (String(v) !== 'FLORIST') return 'flat — square across, as before the cut';
      const c = shown && shown.stem && shown.stem.cut;
      if (!c) return `a ${STEM_CUT_DEG}\u00b0 florist's cut at the free end — the long point at the full length, a small land there (the read-out says the mm)`;
      if (c.inertShort) return `INERT — a ${Number(ui.stemLength)} mm stem is shorter than its own ${c.spanMm.toFixed(2)} mm cut, so the end stays flat (told, not refused)`;
      return `a ${STEM_CUT_DEG}\u00b0 cut: the short point ${c.spanMm.toFixed(2)} mm above the long point, a ${c.landMm.toFixed(2)} mm land at the point (floor ${c.landMinMm.toFixed(2)} on the lattice)`
        + (shown.stem.boreR > 0 ? ` · the bore closes ${shown.stem.tipPlugMm.toFixed(2)} mm from the long point` : ' · solid stem, the cut costs nothing');
    },
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'stemPresent' } },
  /* THE NODE — SWELLING AND KINK, TWO CONTROLS (Eva's ruling, Oct 6,
     superseding #299's "one control"; `stemNodeProminence` is RETIRED and a
     stored value migrates into BOTH, exactly — see RETIRED_IDS). Each keeps the
     retired control's 0..1 scale and its law term (`stemNodeLaw`): swelling is
     `0.6 x` of the radius over the flower's 3.27-radius spindle, kink a turn of
     `atan(0.13 x)` eased in below each node. Both ship OFF; both at 0 is the
     identity by branch, and either alone builds a node with the other's term
     an exact zero. The read-out states what the build made of them. */
  { id: 'stemNodeSwelling', section: 'stem', kind: 'slider',
    min: STEM_NODE_SWELLING_RANGE[0], max: STEM_NODE_SWELLING_RANGE[1], step: 0.01, default: 0,
    label: 'Node swelling',
    /* (P1b) the JOINT'S LENGTH in mm, read off the shown build's own node law —
       the tight joint of 1.25 stem diameters (Eva's ruling, Oct 29) */
    fmt: (v, ui, shown) => {
      if (Number(v) === 0) return 'none — the stem keeps its radius at the nodes';
      const L = shown && shown.stem && shown.stem.nodeLaw;
      const len = L && L.jointMm !== undefined ? ` over a ${L.jointMm.toFixed(2)} mm joint (1.25 stem diameters)` : '';
      return `${Number(v).toFixed(2)} — the stem swells +${(100 * STEM_NODE_SWELL * Number(v)).toFixed(1)}% of its radius at each node${len} (the carnation's joint)`;
    },
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'stemNodesEligible' } },
  { id: 'stemNodeKink', section: 'stem', kind: 'slider',
    min: STEM_NODE_KINK_RANGE[0], max: STEM_NODE_KINK_RANGE[1], step: 0.01, default: 0,
    label: 'Node kink',
    fmt: (v, ui) => (Number(v) === 0 ? 'none — the stem runs straight through its nodes'
      : `${Number(v).toFixed(2)} — a ${(Math.atan(STEM_NODE_SLOPE * Number(v)) * 180 / Math.PI).toFixed(2)}° turn below each node (the rose's zig-zag), ${Number(ui.leafLength) > 0 ? 'away from that node\'s first leaf' : 'at the golden angle on a bare stem'}`),
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'stemNodesEligible' } },
  /* THE NODE COUNT AND THE ARRANGEMENT, UNDER STEM (Eva's ruling 6, stem
     session 2). ONE count governs nodes and leaves both — a node is where a
     leaf attaches, a bare node is one whose leaf dropped — so the stem gets no
     second count; the ids stay `leafNodes` / `leafPhyllotaxy` because renaming
     them would retire two ids and move every frozen row that names them. The
     COUNT is shown whenever there is a stem. THE ARRANGEMENT IS SHOWN ONLY WITH
     LEAVES, and that is not a softening of "always visible": on a bare stem it
     reaches nothing — node depths do not read it and a bare node kinks at the
     golden angle, not by its leaves — so showing it there would be a dead
     control, which this panel never ships. */
  { id: 'leafNodes', section: 'stem', kind: 'slider',
    min: LEAF_NODE_RANGE[0], max: LEAF_NODE_RANGE[1], step: 1, default: 3,
    label: 'Nodes',
    fmt: (v, ui) => { const n = Math.round(Number(v));
      if (!(Number(ui.leafLength) > 0)) return `${n} along the stem · bare — no leaves${Number(ui.stemNodeSwelling) > 0 || Number(ui.stemNodeKink) > 0 ? '' : ' (they show once a node swelling or kink is above 0 or leaves are added)'}`;
      const per = ui.leafPhyllotaxy === 'opposite' ? 2 : ui.leafPhyllotaxy === 'whorled' ? 3 : 1;
      return `${n} along the stem · ${n * per} leaves`; },
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafNodeCountLive' } },
  { id: 'leafPhyllotaxy', section: 'stem', kind: 'choice', default: 'alternate',
    options: [
      /* RELABELLED, NOT RE-IDED (Eva's ruling, Oct 6: "rename labels, never
         IDs"). The value `alternate` keeps its meaning — one leaf a node —
         and the angle between nodes is the divergence slider below, which
         defaults to the 180 this option used to be fixed at. */
      { value: 'alternate', label: 'Alternate (one a node, at the divergence angle)' },
      { value: 'opposite', label: 'Opposite (two across, decussate)' },
      { value: 'whorled', label: 'Whorled (three at 120)' },
    ],
    label: 'Arrangement',
    fmt: (v, ui) => { const per = v === 'opposite' ? 2 : v === 'whorled' ? 3 : 1;
      return `${per} leaf${per > 1 ? 'ves' : ''} a node · ${Math.round(Number(ui.leafNodes)) * per} in all`; },
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafNodesOwn' } },
  /* THE DIVERGENCE (Eva's ruling, Oct 6). Degrees between one node's leaf and
     the next on an ALTERNATE stem: 180 the distichous zig-zag (the default,
     and what every stored `alternate` resolves to), ~137.5 the rose's golden
     spiral, 120 three-ranked, 90 four-ranked. The range and the turn law are
     `LEAF_DIVERGENCE_RANGE` / `leafDivergenceTurn` in the geometry, imported
     rather than restated. */
  { id: 'leafDivergence', section: 'stem', kind: 'slider',
    min: LEAF_DIVERGENCE_RANGE[0], max: LEAF_DIVERGENCE_RANGE[1], step: 0.5, default: LEAF_DIVERGENCE_DEFAULT,
    label: 'Divergence',
    fmt: (v) => { const d = Number(v);
      const name = d === 180 ? 'distichous — two ranks, a flat zig-zag'
        : Math.abs(d - 137.5) <= 0.5 ? 'the golden angle — a spiral, the rose'
        : d === 120 ? 'three ranks' : d === 144 ? 'two-fifths — five ranks' : d === 135 ? 'three-eighths — eight ranks' : d === 90 ? 'four ranks' : 'a spiral';
      return `${d.toFixed(1)}° between one node's leaf and the next · ${name}`; },
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafDivergenceLive' } },
  /* WHERE THE NODES GO (Bloom P1, Eva's rulings of Oct 28): the run's START
     and END as fractions of the stem MEASURED FROM THE HEAD, and its SPACING
     — `leafNodeLayout` is the one owner, these the one reader of what is
     asked. Each read-out prints what the build made of it: the depths in mm,
     the inset clamp (a start the top leaf cannot clear is RAISED, the slider
     keeps its value), the count the pitch floor gave, a start past the end
     (TOLD — the span is empty, never swapped), and the spacing's own clamp (a
     crowd that would merge two node swellings). Defaults are the old law, so
     every stored design builds to the bit. */
  { id: 'leafNodeStart', section: 'stem', kind: 'slider',
    min: LEAF_NODE_START_RANGE[0], max: LEAF_NODE_START_RANGE[1], step: 0.01, default: LEAF_NODE_TOP,
    label: 'Nodes start',
    fmt: (v, ui, shown) => nodeRunFmt('start', v, ui, shown),
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafNodeRunLive' } },
  { id: 'leafNodeEnd', section: 'stem', kind: 'slider',
    min: LEAF_NODE_END_RANGE[0], max: LEAF_NODE_END_RANGE[1], step: 0.01, default: LEAF_NODE_BOTTOM,
    label: 'Nodes end',
    fmt: (v, ui, shown) => nodeRunFmt('end', v, ui, shown),
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafNodeRunLive' } },
  { id: 'leafNodeSpacing', section: 'stem', kind: 'slider',
    min: LEAF_NODE_SPACING_RANGE[0], max: LEAF_NODE_SPACING_RANGE[1], step: 0.05, default: 0,
    label: 'Node spacing',
    fmt: (v, ui, shown) => nodeRunFmt('spacing', v, ui, shown),
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafNodeSpacingLive' } },

  /* ===================================================================
     THE HUB — Eva's word for the head-to-stem connector, the code's hub-to-stem
     JOIN (the hub-shape session). Three controls, all inert without a stem
     (`stemPresent`), which is what makes the default state untouched by
     construction: `stemLength` is 0 by default, so none of these can move a
     byte of the shipped bloom. GOBLET at amount 1 / length auto reproduces
     today; see `hubJoinThicknessAt` and `stemPlan` for the byte-exactness.
     NB `hubShapeAmount` is NOT the head's `hubShape` control (CAP/SPHERE) — it
     is the join's pronouncedness; the two are flagged in the PR as adjacent
     names Eva may want to separate on the preview.
     =================================================================== */
  /* RULED Oct 27: CURVED at 0.50, auto — the umbel junction's flare, and the
     head's own join with it (one owner, one default; GOBLET 1.00 is the slider
     position that reproduces the pre-hub-shape head join, no longer the default). */
  { id: 'hubStyle', section: 'hub', kind: 'choice', default: HUB_STYLE_DEFAULT,
    /* see `umbelJunctionNote` (module scope, below the row table's helpers) */
    options: [
      { value: 'GOBLET', label: 'Goblet (rounded flare; 1.00 is the pre-Oct-27 head join)' },
      { value: 'ANGLED', label: 'Angled (straight cone, hard shoulders)' },
      { value: 'CURVED', label: 'Curved (smooth into the stem, no shoulder — the default)' },
    ],
    label: 'Hub style',
    /* ON AN UMBEL (Oct 27, Eva's ruling) the three Hub controls shape the UMBEL
       JUNCTIONS too — the stem-top knot and every ray tip on a mophead — the
       hub-to-stem join run in reverse; with the head OFF that is all they shape,
       and the read-out says so rather than reading inert. */
    /* RULED Oct 28: the umbel junction is the stem node's SPINDLE, a Gaussian,
       so the style is INERT on it — hidden where it is all there is (an umbel
       with the head OFF: `hubStyleLive`), told where the head's own join still
       reads it. Amount and length stay live: the swelling's WIDTH and REACH. */
    fmt: (v, ui) => (v === 'ANGLED' ? 'a straight conical taper' : v === 'CURVED' ? 'a smooth continuous curve into the stem (the default)' : 'the rounded flare (the pre-Oct-27 head join at amount 1)') + (umbelJunctionNote(ui) ? ' · the UMBEL SWELLING is the stem node\'s own spindle, on which the style is inert (RULED Oct 28)' : ''),
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'hubStyleLive' } },
  { id: 'hubShapeAmount', section: 'hub', kind: 'slider',
    min: HUB_SHAPE_AMOUNT_RANGE[0], max: HUB_SHAPE_AMOUNT_RANGE[1], step: 0.05, default: HUB_SHAPE_AMOUNT_DEFAULT,
    label: 'Hub amount',
    /* THE UNUSUAL DEFAULT: 1.00 is mid-range, not an end. One style has to land
       on today's shape at one slider value, and GOBLET does — at exactly 1.00,
       where `x * 1 === x` reproduces today. 0 is a straight join (no flare) for
       all three styles; above 1 exaggerates. One-sided by ruling — no waist. */
    fmt: (v, ui) => (Number(v) === 0 ? 'straight — no flare' : Number(v) === HUB_SHAPE_AMOUNT_DEFAULT ? `${Number(v).toFixed(2)}x — the default (RULED Oct 27; the head's own default too, RULED Oct 28)` : Number(v) === 1 ? '1.00x (GOBLET 1.00 is the pre-Oct-27 head join)' : `${Number(v).toFixed(2)}x pronounced`) + (umbelJunctionNote(ui) ? umbelJunctionNote(ui) + ` — its WIDTH, ${(1 + UMBEL_SWELL_PER_AMOUNT * Number(v)).toFixed(2)}x the rod` : ''),
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'stemPresent' } },
  { id: 'hubLength', section: 'hub', kind: 'slider',
    min: HUB_LENGTH_RANGE[0], max: HUB_LENGTH_RANGE[1], step: 0.5, default: 0,
    label: 'Hub length',
    /* 0 = AUTO, the derived join depth (today's `joinT`), which varies with the
       stem's own diameter — the one honest default, since no fixed number could
       reproduce today on every state. Above 0 it is that reach in millimetres,
       floored at the sheet. hubLength ADDS to the object's height; the read-out
       states the total (Eva's ruling). */
    fmt: (v, ui) => (Number(v) === 0 ? 'auto — the derived reach (the read-out says the mm)' : `${Number(v).toFixed(1)} mm below the head`) + (umbelJunctionNote(ui) ? umbelJunctionNote(ui) + ' — its REACH below the base plane' : ''),
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'stemPresent' } },

  /* ===================================================================
     LEAVES (Eva's rulings). SIMPLE leaves — one blade per node, no leaflets.
     Nine controls: five for the arrangement and four for the edge.
     =================================================================== */
  { id: 'leafLength', section: 'leaves', kind: 'slider',
    min: LEAF_LENGTH_RANGE[0], max: LEAF_LENGTH_RANGE[1], step: 1, default: 0,
    label: 'Leaf length',
    /* SIZE IS IN MILLIMETRES, NOT A MULTIPLIER (ruling 5). The flower's
       `leafSize` multiplies only the length while the width is fixed in world
       units, which is why three of its four leaf types come out wider than
       long at the default — a length multiplier wearing a size control's name.
       Both axes here are absolute. */
    /* ON A COMPOUND LEAF THE LENGTH IS THE RACHIS (the leaf-lab's §6a tree:
       "length (midrib / rachis)") — from the petiole's end to the terminal
       leaflet's stalk; the leaflets carry their own lengths. */
    fmt: (v, ui) => (Number(v) === 0 ? 'none — no leaves are built'
      : String(ui.leafType) === 'COMPOUND' && !(String(ui.inflorescence) === 'RACEME' && Number(ui.stemLength) >= 1) ? `${v} mm of rachis, from the petiole to the terminal leaflet's stalk` : `${v} mm from the petiole to the tip`),
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'stemPresent' } },
  /* THE LEAF'S TYPE (Eva's architecture ruling, Oct 6 — leaf/stem build S3):
     a SIMPLE leaf is one blade on its petiole; a COMPOUND leaf is ONE leaf —
     petiole, rachis, lateral leaflet pairs on short stalks and a terminal
     leaflet. A CHOICE, not a slider, so it is out of the blanket sweep by
     construction (`SWEEPABLE` filters sliders) and `ALL MAX` never reaches it;
     SIMPLE is the default and is the shipped leaf by branch. Hidden on a
     raceme, where the shared node pins every leaf SIMPLE. */
  { id: 'leafType', section: 'leaves', kind: 'choice', default: 'SIMPLE',
    options: [
      { value: LEAF_TYPES[0], label: 'Simple (one blade)' },
      { value: LEAF_TYPES[1], label: 'Compound (leaflets on a rachis)' },
      { value: LEAF_TYPES[2], label: 'Lobed (forward lobes, one blade)' },
    ],
    label: 'Leaf type',
    fmt: (v, ui) => (String(v) === 'COMPOUND'
      ? `compound · ${2 * Math.round(Number(ui.leafletPairs)) + 1} leaflets — ${Math.round(Number(ui.leafletPairs))} pair${Math.round(Number(ui.leafletPairs)) === 1 ? '' : 's'} and a terminal`
      : String(v) === 'LOBED' ? `lobed · ${Math.round(Number(ui.lobedLobes))} lobe${Math.round(Number(ui.lobedLobes)) === 1 ? '' : 's'} a side pointing forward, and the terminal — one blade on its petiole; its outline is the lobes' own law (a drawn outline is the simple blade's and the leaflets', never a lobed blade's)`
      : 'simple · one blade on its petiole'),
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafNodesOwn' } },
  { id: 'leafWidth', section: 'leaves', kind: 'slider',
    min: LEAF_WIDTH_RANGE[0], max: LEAF_WIDTH_RANGE[1], step: 0.5, default: LEAF_WIDTH_DEFAULT,
    label: 'Leaf width',
    fmt: (v, ui) => `${v} mm across at the widest point${Number(ui.leafLength) > 0 ? ` · ${(Number(ui.leafLength) / Number(v)).toFixed(1)}:1` : ''}`,
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafSimpleBlade' } },
  /* THE LOBED LEAF'S ENVELOPE WIDTH — a twin of `leafWidth` (S4): the lobes cut
     into an envelope, and the mum's is twice the simple blade's 17 mm, which
     may not move. The width the lobes' crests reach; the sinuses cut in. */
  { id: 'lobedWidth', section: 'leaves', kind: 'slider',
    min: LEAF_WIDTH_RANGE[0], max: LEAF_WIDTH_RANGE[1], step: 0.5, default: LOBED_WIDTH_DEFAULT,
    label: 'Envelope width',
    fmt: (v, ui) => `${v} mm across the lobes' crests at the widest point${Number(ui.leafLength) > 0 ? ` · ${(Number(ui.leafLength) / Number(v)).toFixed(1)}:1` : ''}`,
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafLobed' } },
  { id: 'leafAngle', section: 'leaves', kind: 'slider',
    min: LEAF_ANGLE_RANGE[0], max: LEAF_ANGLE_RANGE[1], step: 1, default: LEAF_ANGLE_DEFAULT,
    label: 'Leaf angle',
    /* EVA'S RULING, 35 degrees, from the angle row of the Phase A sheet. The
       OVERHANG is printed beside it because ruling 7 made this partly a
       printability question and the default is past the classic 45 line —
       ruled with that figure in view, on a project that has never printed
       anything. Told, never clamped. */
    fmt: (v) => { const a = Number(v), over = 90 - Math.abs(a);
      return `${a} deg from horizontal (${a < 0 ? 'drooping' : a === 0 ? 'level' : 'rising'}) · ${over} deg overhang from vertical${over > 45 ? ' — PAST the classic 45, supports likely' : ''}`; },
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafPresent' } },
  /* LEAF SIZE ALONG THE STEM (Bloom P1, Eva's ruling of Oct 28): each node's
     WHOLE leaf scaled by its place in the run — blade length and width, a
     compound leaf's whole tree, a lobed leaf's envelope — never its counts.
     Positive is SMALLER TOWARD THE TOP; the largest leaf is always the asked
     one, so no slider's maximum is exceeded. The read-out says each node's
     size and which ones a floor or a yield acted on. */
  { id: 'leafSizeTaper', section: 'leaves', kind: 'slider',
    min: LEAF_SIZE_TAPER_RANGE[0], max: LEAF_SIZE_TAPER_RANGE[1], step: 0.05, default: 0,
    label: 'Size along the stem',
    fmt: (v, ui, shown) => leafTaperFmt(v, ui, shown),
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafSizeTaperLive' } },
  /* THE POSE (Eva's ruling, Oct 6 — leaf/stem build S2): the leaf ARCHES along
     its length and its CUP is a control. Each is the petal's own law on the
     LEAF's own value (`leafBladeState` maps them, the serration split's rule),
     and each defaults to today's pose — a flat arch and the old 0.35 constant —
     so a leaf that shipped is unmoved by the controls. The arch is DEGREES OF
     TOTAL TURN along the blade with POSITIVE ARCHING THE TIP DOWN (the
     carnation's fall), the opposite sign to the petal's spine curl, and the
     ranges are both IMPORTED from the geometry (Q6) and both RULED KEPT (Eva,
     Oct 7): the arch's -90..180 and the cup's the petal cup's own. */
  { id: 'leafArch', section: 'leaves', kind: 'slider',
    min: LEAF_ARCH_RANGE[0], max: LEAF_ARCH_RANGE[1], step: LEAF_ARCH_STEP, default: 0,
    label: 'Arch',
    fmt: (v, ui, shown) => {
      const a = Number(v);
      if (a === 0) return '0° — flat along its length';
      const L = Number(ui.leafLength) || 0;
      const r = L > 0 ? (L / (Math.abs(a) * Math.PI / 180)) : null;
      const b = shown && shown.leaf && shown.leaf.archBuilt && shown.leaf.archBuilt[0];
      return `${a}° — the tip ${a > 0 ? 'falls away (arching down)' : 'curls up'}${r ? ` · a ${r.toFixed(1)} mm radius over the blade` : ''}${b && b.underFloor ? ' — UNDER ONE SHEET THICKNESS (told, never clamped)' : ''}`;
    },
    /* (curves-leaves) hidden AND inert in the leaf's CURVE spine mode */
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafCurlFromSlider' } },
  { id: 'leafCup', section: 'leaves', kind: 'slider',
    min: LEAF_CUP_RANGE[0], max: LEAF_CUP_RANGE[1], step: 0.01, default: LEAF_CUP,
    label: 'Cup',
    /* The edge lift in mm at the widest point — the petal cup's own read-out
       quantity, `cup x half-width` — and the fold clamp told from the SHOWN
       build's record (the stamen spread's precedent). */
    /* UNDER COMPOUND THE LIFT IS EACH LEAFLET'S (S3c — #382 found the read-out
       quoting the HIDDEN simple-leaf width there): one figure per leaflet
       size class — the basal pair, the top pair, the terminal (a pair and the
       terminal at one pair) — from the leaflets' own sizes as the geometry's
       `compoundLeafLayout` (their one owner) floors them. SIMPLE is the
       sentence it always was. */
    fmt: (v, ui, shown) => {
      const c = Number(v);
      const cl = shown && shown.leaf && shown.leaf.cupBuilt && shown.leaf.cupBuilt[0] && shown.leaf.cupBuilt[0].clamp;
      const verb = c > 0 ? 'lifted' : 'turned down';
      let base;
      if (c === 0) base = '0.00 — a flat section';
      else if (evalPredicate({ ref: 'leafCompound' }, ui)) {
        const lay = compoundLeafLayout(ui);
        const lat = lay.lateral;
        const cls = lat.length > 1 ? [['basal pair', lat[0].widthMm], ['top pair', lat[lat.length - 1].widthMm]] : [['pair', lat[0].widthMm]];
        cls.push(['terminal', lay.terminal.widthMm]);
        base = `${c.toFixed(2)} — the margins ${verb} ${cls.map(([n, w]) => `${Math.abs((c * w) / 2).toFixed(2)} mm (${n}, ${w.toFixed(1)} mm wide)`).join(' · ')} at each leaflet's widest point`;
      } else if (evalPredicate({ ref: 'leafLobed' }, ui)) {
        /* (a lobed leaf's lift is on its ENVELOPE's widest point — S4) */
        base = `${c.toFixed(2)} — the lobes' crests ${verb} ${Math.abs((c * Number(ui.lobedWidth)) / 2).toFixed(2)} mm at the widest point`;
      } else base = `${c.toFixed(2)} — the margins ${verb} ${Math.abs((c * Number(ui.leafWidth)) / 2).toFixed(2)} mm at the widest point`;
      return base + (cl && cl.u !== null ? ` · CLAMPED at u ${Number(cl.u).toFixed(3)}, where the blade narrows (the section may not fold through its own skins)` : '');
    },
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafPresent' } },

  /* THE TIP SHAPE (Eva, the leaf tip-shape session: "it always shows as this
     very thick tip when it should be coming to a point, or at least have the
     option of coming to a point or being rounded"). The petal's superellipse
     exponent on the LEAF's own control: same law, separate control, so neither
     organ moves the other. The six named states are the petal ruling's and the
     read-out speaks them; 1.30 is the constant that shipped and is the default.

     AND THE READ-OUT TELLS THE TRUTH ABOUT THE LIMIT, which is the half of this
     control that matters. The blade ENDS 2 x TIP_HALF_MM = 1.60 mm across at
     every exponent, in both modes (the builder floors at the constant), so a
     point is not printable and the control moves the SHOULDER. The clamp
     clause prints the builder's own record: the last N mm (M% of the length)
     is that stub, and the stub is P% of the width. It says which way the
     levers run, because both are the opposite of what the label suggests: a
     POINTIER exponent hugs the floor for LONGER (21.3% of a 17 mm blade at
     0.60, 2.1% at 1.30, 0.02% at 3.00), and the share is set by the WIDTH and
     never by the length. `fmt`'s third argument is the SHOWN build's record
     (the stamen spread's precedent), so the figure is the builder's and not a
     second producer of the clamp. Clamped and told, never refused. */
  { id: 'leafTipShape', section: 'leaves', kind: 'slider',
    min: LEAF_TIP_SHAPE_RANGE[0], max: LEAF_TIP_SHAPE_RANGE[1], step: 0.05, default: LEAF_TIP_SHAPE,
    label: 'Tip shape',
    fmt: (v, ui, shown) => {
      const n = Number(v);
      const name = leafTipName(n, 'pointed (the shipped leaf)');
      const cl = shown && shown.leaf && shown.leaf.tipClamp && shown.leaf.tipClamp[0];
      if (!cl) return `${n.toFixed(2)} · ${name}`;
      return `${n.toFixed(2)} · ${name} · ends ${cl.terminalMm.toFixed(2)} mm across, the print terminal, in both modes`
        + ` — the last ${cl.mm.toFixed(2)} mm (${(100 * cl.fraction).toFixed(1)}% of the length) is that stub, ${(100 * cl.ofWidth).toFixed(1)}% of the width`
        + (cl.fraction > 0.05 ? ` — CLAMPED: a point below ${cl.terminalMm.toFixed(2)} mm cannot be printed, and a pointier shape only LENGTHENS the stub; a WIDER leaf shortens it (the share is set by the width, never the length)` : '');
    },
    /* A SIMPLE BLADE'S OWN (Eva's ruling on #380): under COMPOUND every
       leaflet reads `leafletTipShape`, so this one is hidden AND inert there.
       A LOBED blade reads it too (S4 — the terminal lobe's tip). (curves-
       leaves) Hidden AND inert under a DRAWN simple outline, which replaces
       the law it shapes. */
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafTipFromLaw' } },

  /* THE LEAFLETS (leaf/stem build S3) — the compound leaf's own tree, every
     value the leaf-lab's ROSE (its §6b PINNATE_COMPOUND tree, on the
     registry's conventions: millimetres, pair stations as fractions of the
     rachis). THE ROSE DEFAULTS ARE RULED (Eva, Oct 8, from
     docs/img/leaf-compound-rose.png: they stand as merged in #381). The rods
     are NOT controls, and their sizing is RULED too: the petiole is the area
     rule read UP (wire x sqrt(leaflets)), capped where its rooted end still
     fits the stem (Oct 7, on #380); the rachis TAPERS BY LOAD, the area rule
     over the leaflets still carried beyond each point (S3c, Oct 8); the
     stalks stay the wire. Every row is hidden AND inert under SIMPLE. */
  { id: 'leafletPairs', section: 'leafLeaflets', kind: 'slider',
    min: LEAFLET_PAIRS_RANGE[0], max: LEAFLET_PAIRS_RANGE[1], step: 1, default: LEAFLET_PAIRS_DEFAULT,
    label: 'Leaflet pairs',
    fmt: (v) => { const p = Math.round(Number(v)); return `${p} lateral pair${p === 1 ? '' : 's'} + the terminal = ${2 * p + 1} leaflets`; },
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafCompound' } },
  { id: 'leafletFirst', section: 'leafLeaflets', kind: 'slider',
    min: LEAFLET_FIRST_RANGE[0], max: LEAFLET_FIRST_RANGE[1], step: 0.01, default: LEAFLET_FIRST_DEFAULT,
    label: 'First pair at',
    fmt: (v, ui) => `${(100 * Number(v)).toFixed(0)}% along the rachis${Number(ui.leafLength) > 0 ? ` · ${(Number(v) * Number(ui.leafLength)).toFixed(1)} mm from the petiole` : ''}`,
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafCompound' } },
  { id: 'leafletLast', section: 'leafLeaflets', kind: 'slider',
    min: LEAFLET_LAST_RANGE[0], max: LEAFLET_LAST_RANGE[1], step: 0.01, default: LEAFLET_LAST_DEFAULT,
    label: 'Last pair at',
    fmt: (v, ui) => `${(100 * Number(v)).toFixed(0)}% along the rachis${Number(v) === 1 ? ' — at the tip, beside the terminal' : ''}${Number(ui.leafLength) > 0 ? ` · ${(Number(v) * Number(ui.leafLength)).toFixed(1)} mm` : ''}`,
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafCompoundPairs' } },
  { id: 'leafletAngle', section: 'leafLeaflets', kind: 'slider',
    min: LEAFLET_ANGLE_RANGE[0], max: LEAFLET_ANGLE_RANGE[1], step: 1, default: LEAFLET_ANGLE_DEFAULT,
    label: 'Leaflet angle',
    fmt: (v) => `${v} deg off the rachis, in the rachis's own plane${Number(v) === 90 ? ' — square to it' : ''}`,
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafCompound' } },
  { id: 'leafletLength', section: 'leafLeaflets', kind: 'slider',
    min: LEAFLET_LENGTH_RANGE[0], max: LEAFLET_LENGTH_RANGE[1], step: 0.5, default: LEAFLET_LENGTH_DEFAULT,
    label: 'Leaflet length',
    fmt: (v) => `${v} mm — the apical pair's; the pairs below scale by the basal ratio`,
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafCompound' } },
  { id: 'leafletWidth', section: 'leafLeaflets', kind: 'slider',
    min: LEAF_WIDTH_RANGE[0], max: LEAF_WIDTH_RANGE[1], step: 0.5, default: LEAFLET_WIDTH_DEFAULT,
    label: 'Leaflet width',
    fmt: (v, ui) => `${v} mm across · ${(Number(ui.leafletLength) / Number(v)).toFixed(1)}:1`,
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafCompound' } },
  { id: 'leafletBasalRatio', section: 'leafLeaflets', kind: 'slider',
    min: LEAFLET_BASAL_RANGE[0], max: LEAFLET_BASAL_RANGE[1], step: 0.05, default: LEAFLET_BASAL_DEFAULT,
    label: 'Basal size ratio',
    /* the CLAMP is told from the SHOWN build's record (the stamen spread's
       precedent): a scaled leaflet under the leaf's own minimum size */
    fmt: (v, ui, shown) => {
      const c = shown && shown.leaf && shown.leaf.compound;
      return `${Number(v).toFixed(2)}x — the basal pair against the apical, ramping between${c && c.clamped ? ` · CLAMPED: ${c.clamped} pair${c.clamped === 1 ? '' : 's'} would fall under the leaf's own ${LEAF_WIDTH_RANGE[0]} mm x ${LEAFLET_LENGTH_RANGE[0]} mm minimum and are built at it (told, never refused)` : ''}`;
    },
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafCompoundPairs' } },
  { id: 'leafletTerminalLength', section: 'leafLeaflets', kind: 'slider',
    min: LEAFLET_LENGTH_RANGE[0], max: LEAFLET_LENGTH_RANGE[1], step: 0.5, default: LEAFLET_TERMINAL_LENGTH_DEFAULT,
    label: 'Terminal length',
    fmt: (v) => `${v} mm`,
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafCompound' } },
  { id: 'leafletTerminalWidth', section: 'leafLeaflets', kind: 'slider',
    min: LEAF_WIDTH_RANGE[0], max: LEAF_WIDTH_RANGE[1], step: 0.5, default: LEAFLET_TERMINAL_WIDTH_DEFAULT,
    label: 'Terminal width',
    fmt: (v, ui) => `${v} mm across · ${(Number(ui.leafletTerminalLength) / Number(v)).toFixed(1)}:1`,
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafCompound' } },
  /* THE LEAFLETS' OWN TIP SHAPE (Eva's ruling on #380 — "a rounded-to-acute
     tip" without moving the simple leaf's 1.30): `leafTipShape`'s law and
     range on the leaflets' own control, every leaflet the same exponent.
     Hidden AND inert under SIMPLE; the simple one is hidden AND inert here. */
  { id: 'leafletTipShape', section: 'leafLeaflets', kind: 'slider',
    min: LEAF_TIP_SHAPE_RANGE[0], max: LEAF_TIP_SHAPE_RANGE[1], step: 0.05, default: LEAFLET_TIP_SHAPE_DEFAULT,
    label: 'Leaflet tip',
    fmt: (v) => { const n = Number(v); return `${n.toFixed(2)} · ${leafTipName(n, 'pointed')}${n >= 1.45 && n < 1.9 ? ' (rounded to acute)' : ''} — every leaflet, the simple leaf's law`; },
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafletTipFromLaw' } },
  { id: 'leafletStalk', section: 'leafLeaflets', kind: 'slider',
    min: LEAFLET_STALK_RANGE[0], max: LEAFLET_STALK_RANGE[1], step: 0.5, default: LEAFLET_STALK_DEFAULT,
    label: 'Lateral stalk',
    fmt: (v) => (Number(v) === 0 ? '0 mm — the lateral leaflets sit on the rachis' : `${v} mm from the rachis to each lateral leaflet`),
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafCompound' } },
  { id: 'leafletTerminalStalk', section: 'leafLeaflets', kind: 'slider',
    min: LEAFLET_TERMINAL_STALK_RANGE[0], max: LEAFLET_TERMINAL_STALK_RANGE[1], step: 0.5, default: LEAFLET_TERMINAL_STALK_DEFAULT,
    label: 'Terminal stalk',
    fmt: (v) => (Number(v) === 0 ? '0 mm — the terminal leaflet sits on the rachis tip' : `${v} mm from the rachis tip to the terminal leaflet`),
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafCompound' } },

  /* THE LOBES (leaf/stem build S4) — the lobed leaf's own chevron, every value
     the leaf-lab's chrysanthemum (its §6b PINNATIFID tree: lobes per side,
     lobes from u, lobes to u, sinus depth, lobe shape, row tilt, tilt eases
     from u) on the registry's conventions. THE MUM DEFAULTS ARE RULED: S4b's
     four (sinus 0.55, lobe shape 0.55, lobe angle 22, lobe tooth depth 0.22 —
     Eva, Oct 9) and S4c's two (roundness 0.12, four teeth a lobe — Oct 10),
     with three lobes a side, the window and the 34 mm envelope kept as S4
     proposed them. Every row is hidden AND inert unless LOBED. The
     read-outs tell the SHOWN build's two caps and the sinus gap (the stamen
     spread's precedent: `fmt`'s third argument is the shown build's record). */
  { id: 'lobedLobes', section: 'leafLobes', kind: 'slider',
    min: LOBED_PER_SIDE_RANGE[0], max: LOBED_PER_SIDE_RANGE[1], step: 1, default: LOBED_PER_SIDE_DEFAULT,
    label: 'Lobes per side',
    fmt: (v, ui, shown) => {
      const n = Math.round(Number(v));
      const head = `${n} lobe${n === 1 ? '' : 's'} a side and the terminal — ${n} sinus${n === 1 ? '' : 'es'} each side`;
      const L = shown && shown.leaf && shown.leaf.lobed && shown.leaf.lobed[0];
      if (!L || L.lobesAsked === undefined) return head;
      /* THE COUNT GIVES (S4c, ruling 3) where no round bottom fits even at the
         print minimum — asked against built, told */
      if (L.lobes < L.lobesAsked) return `${head} · BUILT ${L.lobes}: at ${L.lobesAsked} no round sinus bottom fits even at the print minimum, so the lobe count gave (told, never refused)`;
      if (L.lobeYield && L.lobeYield.residual) return `${head} · NO lobe count fits a round bottom here — the asked count stands with the V (told)`;
      return head;
    },
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafLobed' } },
  { id: 'lobedFrom', section: 'leafLobes', kind: 'slider',
    min: LOBED_FROM_RANGE[0], max: LOBED_FROM_RANGE[1], step: 0.01, default: LOBED_FROM_DEFAULT,
    label: 'Lobes from',
    fmt: (v, ui) => `${(100 * Number(v)).toFixed(0)}% along the blade${Number(ui.leafLength) > 0 ? ` · ${(Number(v) * Number(ui.leafLength)).toFixed(1)} mm` : ''}`,
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafLobed' } },
  { id: 'lobedTo', section: 'leafLobes', kind: 'slider',
    min: LOBED_TO_RANGE[0], max: LOBED_TO_RANGE[1], step: 0.01, default: LOBED_TO_DEFAULT,
    label: 'Lobes to',
    fmt: (v, ui) => `${(100 * Number(v)).toFixed(0)}% along the blade — the terminal lobe above it${Number(ui.leafLength) > 0 ? ` · ${(Number(v) * Number(ui.leafLength)).toFixed(1)} mm` : ''}`,
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafLobed' } },
  { id: 'lobedSinus', section: 'leafLobes', kind: 'slider',
    min: LOBED_SINUS_RANGE[0], max: LOBED_SINUS_RANGE[1], step: 0.01, default: LOBED_SINUS_DEFAULT,
    label: 'Sinus depth',
    /* THE SINUS GAP IS TOLD AND NEVER CLAMPED (the brief: sinus-depth clamping
       is unruled) — the narrowest in-plane opening between two lobes, one
       minimum feature from the sinus bottom, from the SHOWN build's record */
    fmt: (v, ui, shown) => {
      const d = Number(v);
      if (d === 0) return '0 — no lobes: an unlobed chevron';
      const g = shown && shown.leaf && shown.leaf.lobed && shown.leaf.lobed[0] && shown.leaf.lobed[0].sinusGaps;
      const head = `${d.toFixed(2)}x the envelope cut in at every sinus`;
      if (!g || g.minGapMm === null) return head;
      return `${head} · the narrowest sinus opens ${g.minGapMm.toFixed(2)} mm one minimum feature from its bottom`
        + (g.under ? ` — UNDER the ${'1.00'} mm print gap at ${g.under} sinus${g.under === 1 ? '' : 'es'}: a slit no round bottom fits (told, never clamped)` : '');
    },
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafLobed' } },
  /* THE SINUS ROUNDNESS (S4c — Eva's ruling of Oct 9: the sinus bottom
     radius as a FRACTION OF THE LOBE PITCH, floored at S4b's print minimum;
     0 is S4b's minimum exactly). Told on the control: the radius built
     against the radius asked where it shrank (the radius gives first), and
     the lobe count where the print minimum itself did not fit (the count
     gives next) — `lobedRoundBottoms` and `lobedOutline` own both.
     THE DEFAULT 0.12 IS RULED (Eva, Oct 9; rejected: 0.18). */
  { id: 'lobedRound', section: 'leafLobes', kind: 'slider',
    min: LOBED_ROUND_RANGE[0], max: LOBED_ROUND_RANGE[1], step: 0.01, default: LOBED_ROUND_DEFAULT,
    label: 'Sinus roundness',
    fmt: (v, ui, shown) => {
      const r = Number(v);
      const head = r === 0 ? '0 — the print minimum only: a 1 mm disc where a V would not open, the V elsewhere' : `${r.toFixed(2)}x the lobe pitch — the sinus bottom's radius`;
      const L = shown && shown.leaf && shown.leaf.lobed && shown.leaf.lobed[0];
      const R = L && L.roundBottoms;
      if (!R) return head;
      const built = R.sinuses.filter((x) => x.built && x.radiusMm > 0);
      const radii = built.length ? ` · built ${built.map((x) => `${x.radiusMm.toFixed(2)} mm`).join(', ')}` : '';
      const sh = R.sinuses.filter((x) => x.shrunk);
      const shrunk = sh.length ? ` — SHRUNK at ${sh.length} sinus${sh.length === 1 ? '' : 'es'} (asked ${sh.map((x) => `${(x.roundAsked).toFixed(2)} -> ${(x.roundBuilt || 0).toFixed(3)}`).join(', ')} of the pitch: the asked radius would not meet its flanks with smooth shoulders; told)` : '';
      /* (S5c) a broad sinus's fillet adds material, and one that would close
         the drawn opening under the 1 mm print gap does not fit: told where
         the opening is what held it */
      const op = R.sinuses.filter((x) => x.filletOpeningLimited);
      const opening = op.length ? ` · at ${op.length} broad sinus${op.length === 1 ? '' : 'es'} a larger fillet would close the drawn opening under the ${'1.00'} mm print gap, so ${op.length === 1 ? 'it is' : 'they are'} held to the largest that keeps it open${op.some((x) => x.filletNoRoom) ? ' (none fits at all where NO ROOM: the V is kept)' : ''}` : '';
      /* THE DEAD TRAVEL, TOLD (Eva's ruling 3 of Oct 9, the stamenSpread
         precedent): the roundness above which no sinus of THIS leaf moves —
         each at its largest radius whose walls and shoulders still fit — is
         `saturatesAt`, measured per build from the leaf's own pitches; the
         track above it is hatched (`cap`, `applyCaps`). The range is not
         narrowed and the max is not adaptive. */
      const at = R.saturatesAt;
      /* ALREADY ROUND, SAID PLAINLY (S5b, Eva's ruling of Oct 11): a broad
         sinus whose own bottom is rounder than the largest fillet its arms
         take — so that fillet only rests on the bottom and adds nothing on
         any row, and a smaller one adds nothing either — is named, with the
         largest fillet, and where every sinus that saturates is one, the
         whole travel is said to build the same leaf (LF36 measures it on the
         law: round, not a V that is round between rows). */
      const round = R.sinuses.filter((x) => x.filletDead);
      /* (S5c) where the largest fillet would move the leaf by under a
         hundredth of the minimum feature, the sinus is round as far as print
         can show, and it is said so — not "rests on it" */
      const sub = round.filter((x) => x.filletSubVisible).length;
      const roundWords = round.length
        ? ` · ALREADY ROUND at ${round.length === 1 ? `its sinus at ${(100 * round[0].u).toFixed(0)}%` : `${round.length} sinuses (${round.map((x) => `${(100 * x.u).toFixed(0)}%`).join(', ')})`}: ${round.length === 1 ? 'the bottom' : 'each bottom'} is rounder than the largest fillet its arms take (${round.map((x) => `${x.radiusFitMm.toFixed(2)} mm`).join(', ')}), which ${sub ? (sub === round.length ? 'would move the leaf by under 0.01 mm (a hundredth of the minimum feature)' : 'only rests on it, or would move the leaf by under 0.01 mm') : 'only rests on it'} — this slider cannot round ${round.length === 1 ? 'it' : 'them'} further`
        : '';
      const allRound = round.length && R.sinuses.filter((x) => x.radiusFitMm !== null && x.saturatesAt === 0).every((x) => x.filletDead);
      const dead = at === null || at === undefined ? ' · no dead travel: a larger roundness still moves a sinus up to the top of the range'
        : at === 0 && allRound ? ', so the whole travel builds the same leaf (hatched)'
        : R.saturated ? ` · SATURATED — from ${at.toFixed(3)} up every sinus is at its largest smooth radius, so the travel above ${at.toFixed(3)} builds the same leaf (hatched)`
          : ` · saturates at ${at.toFixed(3)}: above it no sinus moves (the hatched travel)`;
      return head + radii + shrunk + opening + roundWords + dead;
    },
    cap: (shown) => {
      const R = shown && shown.leaf && shown.leaf.lobed && shown.leaf.lobed[0] && shown.leaf.lobed[0].roundBottoms;
      return R && R.saturatesAt !== null && R.saturatesAt !== undefined ? R.saturatesAt : null;
    },
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafLobed' } },
  { id: 'lobedShape', section: 'leafLobes', kind: 'slider',
    min: LOBED_SHAPE_RANGE[0], max: LOBED_SHAPE_RANGE[1], step: 0.05, default: LOBED_SHAPE_DEFAULT,
    label: 'Lobe shape',
    fmt: (v) => { const k = Number(v); return `${k.toFixed(2)} — ${k < 1 ? 'broad lobes, narrow sinuses' : k === 1 ? 'a raised cosine' : 'narrow lobes, broad sinuses'}${k <= 0.5 ? ' (a corner at the sinus)' : ''}`; },
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafLobed' } },
  { id: 'lobedAngle', section: 'leafLobes', kind: 'slider',
    min: LOBED_ANGLE_RANGE[0], max: LOBED_ANGLE_RANGE[1], step: 1, default: LOBED_ANGLE_DEFAULT,
    label: 'Lobe angle',
    /* THE TILT CAP, told: where the lobes alone would fold the lattice the
       built tilt gives, never the asked (clamped and told, never refused) */
    fmt: (v, ui, shown) => {
      const a = Number(v);
      const L = shown && shown.leaf && shown.leaf.lobed && shown.leaf.lobed[0];
      const head = `${a}° forward of square — every row a V leaning toward the tip`;
      return L && L.tiltClamped ? `${head} · CLAMPED: built at ${L.tiltBuiltDeg.toFixed(2)}° — steeper, these lobes would fold the blade's lattice across its midrib (told, never refused)` : head;
    },
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafLobed' } },
  { id: 'lobedEase', section: 'leafLobes', kind: 'slider',
    min: LOBED_EASE_RANGE[0], max: LOBED_EASE_RANGE[1], step: 0.01, default: LOBED_EASE_DEFAULT,
    label: 'Tilt eases from',
    fmt: (v) => `${(100 * Number(v)).toFixed(0)}% along the blade — square to the midrib at the tip`,
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafLobed' } },

  /* THE EDGE. Serration is botanically a LEAF feature, which is what Eva ruled
     in September, and this applies it to the organ it belongs on. It shares the
     petal's CUT MACHINERY — the same `g(r)` two-exponent law, the same crest
     and notch powers — and NOT the petal's VALUES: a leaf reading `lobeDepth`
     would serrate every time petal lobes came on and vice versa, the
     organ-to-organ coupling session 22 ruled against when it refused to let a
     style's presence move every stamen. LF7 is the witness for the split. */
  { id: 'leafToothDepth', section: 'leafSerration', kind: 'slider',
    min: 0, max: 1, step: 0.01, default: LEAF_TOOTH_DEPTH_DEFAULT,
    label: 'Tooth depth',
    fmt: (v) => (Number(v) === 0 ? 'none — an entire margin' : `${Number(v).toFixed(2)}x the blade's own half-width`),
    /* the SIMPLE blade's depth — hidden AND inert under COMPOUND, where the
       leaflets read their own (below) */
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafSimpleBlade' } },
  /* THE LEAFLETS' OWN TOOTH DEPTH (Eva's ruling on #380: "serration defaults
     OFF on compound leaflets — teeth stay available, and the 1 mm floor still
     applies when they're on; the simple leaf's serration defaults must NOT
     move"). Every leaflet read the simple leaf's 0.26 before, so the compound
     leaf carries its own depth, default 0, on the same range; the count, the
     tooth tip and the notch are SHARED (they shape a tooth, they do not decide
     whether there is one), and the relief floor is the blade law's own. */
  { id: 'leafletToothDepth', section: 'leafSerration', kind: 'slider',
    min: 0, max: 1, step: 0.01, default: LEAFLET_TOOTH_DEPTH_DEFAULT,
    label: 'Leaflet tooth depth',
    fmt: (v) => (Number(v) === 0 ? 'none — every leaflet an entire margin (the compound default)' : `${Number(v).toFixed(2)}x each leaflet's own half-width`),
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafCompound' } },
  /* THE LOBED BLADE'S OWN TOOTH DEPTH (leaf/stem build S4) — the twin, LIGHT
     by default (the mum's lobes are "themselves toothed", shallow by ruling).
     The 1 mm relief floor applies (Eva, Oct 7) and so does the CHEVRON'S FOLD
     CAP (Eva, Oct 6: "clamp + read-out") — the slider keeps the asked value,
     the read-out says asked against built, and where the cap is under the
     floor no tooth fits and it says that. */
  { id: 'lobedToothDepth', section: 'leafSerration', kind: 'slider',
    min: 0, max: 1, step: 0.01, default: LOBED_TOOTH_DEPTH_DEFAULT,
    label: 'Lobe tooth depth',
    fmt: (v, ui, shown) => {
      const d = Number(v);
      if (d === 0) return 'none — the lobes carry entire margins';
      const S = shown && shown.leaf && shown.leaf.lobed && shown.leaf.lobed[0] && shown.leaf.lobed[0].teeth;
      const head = `${d.toFixed(2)}x the envelope's half-width`;
      if (!S) return head;
      if (S.noRoomWhy === 'fold cap') return `${head} · lobe teeth: NONE FIT — the fold cap is ${S.foldCapMm.toFixed(2)} mm, under the ${'1.00'} mm floor (a notch the floor deep would fold the lattice across its midrib; told, never refused)`;
      if (S.noRoom) return `${head} · no room for teeth (${S.noRoomWhy})`;
      return `${head} · ${S.countBuilt} teeth at ${S.reliefBuiltMm.toFixed(2)} mm` + (S.foldClamped ? ` — CLAMPED: asked ${S.reliefFlooredMm.toFixed(2)} mm, built at the fold cap ${S.foldCapMm.toFixed(2)} mm (steeper teeth fold the lattice across its midrib)` : '');
    },
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafLobed' } },
  /* THE LOBED BLADE'S OWN TOOTH COUNT (S4c — Eva's ruling of Oct 9, the S3b
     twin mechanism): TEETH PER LOBE, the ruling's language — the shared law
     is asked for `perLobe x (2n + 1)` over the BUILT lobes (n a side and the
     terminal), so the count follows the lobes when they yield. The teeth stay
     evenly spaced along the rim; the read-out counts them lobe by lobe off
     the built teeth. The floor, the fold cap and the rows still bind: fewer,
     told. Visible only under LOBED; the shared count is hidden there.
     THE DEFAULT IS RULED, FOUR (Eva, Oct 9, built unclamped at 130 rows), and
     "PER LOBE" IS AN AVERAGE ALONG THE RIM, RULED AS SUCH — so the LABEL says
     so, and the read-out leads with it: a reader taking "4" as an exact count
     on every lobe would be reading the slider wrong (the default mum carries
     3 / 4 / 4 / 6). There is no tooltip mechanism in this panel; the label
     and the read-out are the two places a control can speak. */
  { id: 'lobedToothCount', section: 'leafSerration', kind: 'slider',
    min: LOBED_TOOTH_PER_LOBE_RANGE[0], max: LOBED_TOOTH_PER_LOBE_RANGE[1], step: 1, default: LOBED_TOOTH_PER_LOBE_DEFAULT,
    label: 'Teeth per lobe (average)',
    fmt: (v, ui, shown) => {
      const n = Math.round(Number(v));
      const L = shown && shown.leaf && shown.leaf.lobed && shown.leaf.lobed[0];
      const head = `${n} a lobe ON AVERAGE along the rim, not on every lobe`;
      if (!L || !L.teeth) return head;
      const S = L.teeth, rim = L.toothRimAsked, lobesOnRim = 2 * L.lobes + 1;
      const per = L.teethPerLobe ? ` — ${L.teethPerLobe.join(' / ')} on the ${lobesOnRim} lobes, base to terminal (evenly spaced along the rim, so a longer lobe carries one more)` : '';
      if (S.noRoom) return `${head} · ${rim} asked over ${lobesOnRim} lobes, none built (${S.noRoomWhy})`;
      return `${head} · ${rim} asked over ${lobesOnRim} lobes` + (S.countBuilt < rim ? `, ${S.countBuilt} BUILT (${S.clampedBy || 'clamped'} — fewer, told)` : `, ${S.countBuilt} built`) + per;
    },
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafLobedToothed' } },
  { id: 'leafToothCount', section: 'leafSerration', kind: 'slider',
    min: LEAF_TOOTH_RANGE[0], max: LEAF_TOOTH_RANGE[1], step: 1, default: LEAF_TOOTH_COUNT_DEFAULT,
    label: 'Teeth',
    /* THE COUNT IS TEETH OVER THE WHOLE RIM — both margins and the apex — and
       not "along each margin", which this label said until leaf/stem build S2:
       MODEL B's count is the free-standing teeth between adjacent sinuses over
       the treated arc (session 42), so 9 is four a margin plus one at the tip. */
    fmt: (v) => `${Math.round(Number(v))} in all — both margins and the tip`,
    /* (hidden AND inert under LOBED, where the lobes carry their own count —
       S4c, the twin below) */
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafToothedShared' } },
  { id: 'leafCrestShape', section: 'leafSerration', kind: 'slider',
    min: LOBE_SHAPE_RANGE[0], max: LOBE_SHAPE_RANGE[1], step: LOBE_SHAPE_STEP, default: LOBE_SHAPE_DEFAULT,
    label: 'Tooth tip',
    /* THE LOCAL POWER of the cut at its own feature (session 41): 1.00 a
       corner, 2.00 parabolic, 3.00 flat, below 1.00 a cusp. Rising = blunter,
       the antherPinch ruling. */
    fmt: (v) => { const k = Number(v);
      return `${k.toFixed(2)} — ${k < 1 ? 'a cusp' : k === 1 ? 'a corner' : k < 2.5 ? 'rounded' : 'flat-topped'}`; },
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafToothed' } },
  { id: 'leafNotchShape', section: 'leafSerration', kind: 'slider',
    min: LOBE_SHAPE_RANGE[0], max: LOBE_SHAPE_RANGE[1], step: LOBE_SHAPE_STEP, default: LOBE_SHAPE_DEFAULT,
    label: 'Notch',
    fmt: (v) => { const k = Number(v);
      return `${k.toFixed(2)} — ${k < 1 ? 'a cusp' : k === 1 ? 'a corner' : k < 2.5 ? 'rounded' : 'flat-bottomed'}`; },
    tier: 'standard', role: 'stem', visibleWhen: { ref: 'leafToothed' } },

  /* ===================================================================
     THE INFLORESCENCE — the law enum and the axis's five, plus the floret's
     two in the drop-down below it. Eva's twelve rulings of Sep 17 are in
     `docs/bloom-inflorescence-discovery.md`; `bloom-geometry.js`'s
     inflorescence block is the geometry's own header.

     EVERY RANGE IS IMPORTED, never a literal (Q6's discipline, session 29):
     the geometry is the one owner of what a floret can be, and the harness
     fails at module load if one of these became a number typed here.

     `role: 'inflorescence'` IS ITS OWN ROLE, not the stem's, on the sepals'
     precedent one part later: `role` says which part of the MODEL a control
     owns, and the inflorescence is a part — it hangs off the stem the way the
     leaves do, but a leaf is not a flower and its controls are not these. */
  { id: 'inflorescence', section: 'inflorescence', kind: 'choice', default: 'NONE',
    options: [
      { value: 'NONE', label: 'None (one flower)' },
      { value: 'RACEME', label: 'Raceme (flowers on pedicels down the stem)' },
      { value: 'UMBEL', label: 'Umbel (flowers on pedicels from one point at the top)' },
    ],
    label: 'Type',
    fmt: (v, ui, shown) => {
      if (String(v) === 'NONE') return 'one flower — the head and nothing else';
      const b = shown && shown.inflorescenceBuilt;
      const p = shown && shown.inflorescence;
      if (!p || !p.present) return 'a raceme — but there is no stem to carry it, so nothing is built';
      const per = p.perNode;
      if (p.compound) {
        const sb = b && b.sub, cl = p.budgetClamp;
        return `a COMPOUND umbel (depth 2) · ${p.umbelCount} rays converging in one knot ${p.knot.widthMm.toFixed(2)} mm across, each ending in a sub-umbel of ${p.floretsPerRay} floret${p.floretsPerRay === 1 ? '' : 's'} = ${p.umbelCount * p.floretsPerRay} florets`
          + (cl && cl.clamped ? ` — CLAMPED from ${cl.askedFlorets} asked (${cl.askedTotal.toLocaleString('en-US')} tris) to fit the ${cl.budget.toLocaleString('en-US')}-triangle export budget` : '')
          + (sb ? ` · ${sb.floretUnit.tris.toLocaleString('en-US')} tris a floret (the reduced lattice), ${b.unitTris.toLocaleString('en-US')} a sub-umbel, ${b.tris.toLocaleString('en-US')} in all` : '');
      }
      if (p.umbel) return `an umbel · ${b ? b.count : p.built} floret${(b ? b.count : p.built) === 1 ? '' : 's'} converging in one knot ${p.knot.widthMm.toFixed(2)} mm across (a dome ${(p.knot.widthMm / (2 * p.outerR)).toFixed(2)}x the ${(2 * p.outerR).toFixed(2)} mm stem, flaring into it below), ${p.headOff ? 'with NO head — the stem ends in the knot' : `${p.nodeDepthsMm[0].toFixed(1)} mm below the head`}`
        + (b ? ` · ${b.unitTris.toLocaleString('en-US')} tris a floret, ${b.tris.toLocaleString('en-US')} in all` : '');
      return `a raceme · ${p.nodes} node${p.nodes === 1 ? '' : 's'} x ${per} = ${b ? b.count : p.built} floret${(b ? b.count : p.built) === 1 ? '' : 's'}`
        + (b ? ` · ${b.unitTris.toLocaleString('en-US')} tris ${b.units && b.units.length > 1 ? `at the top node (${b.units.length} floret builds, one per distinct pedicel length)` : 'each'}, ${b.tris.toLocaleString('en-US')} in all` : '');
    },
    tier: 'standard', role: 'inflorescence', visibleWhen: { ref: 'stemPresent' } },

  /* THE UMBEL'S TWO (the umbel session, Eva's rulings Oct 21-22). The COUNT
     is its own control rather than a reuse: `floretNodes` counts NODES and
     `floretPetals` a floret's petals, and an umbel has one node of N pedicels
     — a count with a third meaning is a third control. The range is the
     geometry's (`UMBEL_FLORET_RANGE`, imported). The HEAD toggle is OFF by
     default under UMBEL (the spider lily): OFF builds no head at all and the
     stem ends at the junction knot; ON keeps the head at the stem's top and
     roots the pedicels below it by the raceme's own reach-inset law. */
  { id: 'umbelFlorets', section: 'inflorescence', kind: 'slider',
    min: UMBEL_FLORET_RANGE[0], max: UMBEL_FLORET_RANGE[1], step: 1, default: 6,
    label: 'Florets',
    fmt: (v, ui, shown) => {
      const n = Math.round(Number(v));
      const p = shown && shown.inflorescence;
      if (p && p.present && p.compound) {
        const cl = p.budgetClamp, sb = shown.inflorescenceBuilt && shown.inflorescenceBuilt.sub;
        const k = p.floretsPerRay;
        return `${n} florets a sub-umbel, on pedicels from its own boss at the end of each ray`
          + (cl && cl.clamped ? ` — CLAMPED to ${k} a ray: ${cl.askedFlorets} florets asked, ${cl.builtFlorets} built — one floret is ${cl.floretTris.toLocaleString('en-US')} tris (measured), so ${cl.askedFlorets} would be ${cl.askedTotal.toLocaleString('en-US')} against the ${cl.budget.toLocaleString('en-US')} budget; the export never refuses for this` : ` · ${cl ? cl.builtFlorets : n * p.umbelCount} florets in all, ${cl ? cl.predictedTotal.toLocaleString('en-US') : '?'} tris against the ${cl ? cl.budget.toLocaleString('en-US') : ''} budget`)
          + (sb && sb.knot ? ` · each ray-tip knot ${(2 * sb.knot.radiusMm).toFixed(2)} mm across` : '');
      }
      const base = `${n} pedicels from one point, ${(360 / n).toFixed(1)} deg apart`;
      if (!p || !p.present || !p.knot) return base;
      return `${base} · each rod continues ${p.knot.extendMm.toFixed(2)} mm inward past where it leaves the knot's base plane (${(2 * p.knot.rhoB).toFixed(2)} mm round the axis), its root buried nearest the axis and staggered ${p.knot.staggerMm.toFixed(3)} mm from its neighbours' along its own line (the roots overlap — overlapping closed shells — and share no vertex); the knot a dome ${p.knot.widthMm.toFixed(2)} mm across ${p.knot.rodBinds ? 'sized by the stem\'s own end' : 'sized by what holds the roots'}, never by the count`
        + (p.sameNodeMayTouch ? ' · neighbouring florets may touch (measured, declared — two florets fusing is over-connection, never clamped)' : '');
    },
    tier: 'standard', role: 'inflorescence', visibleWhen: { ref: 'umbelPresent' } },
  { id: 'umbelHead', section: 'inflorescence', kind: 'choice', default: UMBEL_HEAD_VALUES[0],
    options: [
      { value: UMBEL_HEAD_VALUES[0], label: 'Off — no head; the stem ends at the umbel (a spider lily)' },
      { value: UMBEL_HEAD_VALUES[1], label: 'On — the head stands at the top, the umbel below it' },
    ],
    label: 'Head',
    fmt: (v, ui, shown) => {
      const p = shown && shown.inflorescence;
      if (String(v) !== 'ON') return 'off — no head is built; the PETAL controls shape the florets, and the head\'s own petal count and per-layer / per-petal values are hidden and inert';
      if (!p || !p.present) return 'on — the head at the top';
      return `on — the head at the top, the umbel ${p.nodeDepthsMm[0].toFixed(1)} mm below it so the florets' own petals (reaching ${p.reachMm.toFixed(1)} mm above their knot) clear it by ${p.insetGapMm.toFixed(2)} mm`
        + (p.insetNeededMm > p.nodeDepthsMm[0] ? ' — CLAMPED: the florets reach further than the stem is long, so they stand among the head\'s petals (told, never refused)' : '');
    },
    tier: 'standard', role: 'inflorescence', visibleWhen: { ref: 'umbelPresent' } },

  /* THE COMPOUND UMBEL'S LEVEL AND ITS RAYS (the mophead, Oct 24 — Eva's
     rulings on docs/bloom-hydrangea-discovery.md; read
     docs/bloom-mophead-outcome.md). A LEVEL CONTROL, not a fourth type: at
     depth 2 the umbel's own controls keep their meaning on every sub-umbel
     (its florets, their pedicels, the florets' petals and size), and only the
     level that is new gets controls — the rays. The values are the
     geometry's (`UMBEL_DEPTH_VALUES`, imported); DEPTH 3 IS REFUSED BY NAME
     there and is not offered here (UM5 holds the two statements). */
  { id: 'umbelDepth', section: 'inflorescence', kind: 'choice', default: UMBEL_DEPTH_VALUES[0],
    options: [
      { value: UMBEL_DEPTH_VALUES[0], label: '1 — florets on pedicels from one boss' },
      { value: UMBEL_DEPTH_VALUES[1], label: '2 — rays from one boss, each ending in a sub-umbel of florets (a mophead)' },
    ],
    label: 'Depth',
    fmt: (v, ui, shown) => {
      if (String(v) !== '2') return 'one level — the florets on pedicels from the boss';
      const p = shown && shown.inflorescence, sb = shown && shown.inflorescenceBuilt && shown.inflorescenceBuilt.sub;
      const base = 'two levels — rays from the boss, a sub-umbel of florets on each (a dome, open below)';
      if (!p || !p.present || !sb) return base;
      const F = sb.plan, bf = F.bodyFloor;
      return `${base} · the florets are built on the REDUCED lattice (${sb.floretUnit.lattice && sb.floretUnit.lattice[0] && sb.floretUnit.lattice[0].lattice ? `${sb.floretUnit.lattice[0].lattice.columns} columns, a ${sb.floretUnit.lattice[0].lattice.beadCap}-segment bead` : 'reduced'}) and may be as small as the FLORET FLOOR, ${bf ? `${bf.lengthMm.toFixed(2)} x ${bf.widthMm.toFixed(2)} mm (${bf.scale.toFixed(3)}x the head's petal — where a petal last keeps its full sheet body ${bf.taperMm.toFixed(1)} mm in from every rim)` : 'derived'}`;
    },
    tier: 'standard', role: 'inflorescence', visibleWhen: { ref: 'umbelPresent' } },
  { id: 'umbelRays', section: 'inflorescence', kind: 'slider',
    min: UMBEL_RAY_RANGE[0], max: UMBEL_RAY_RANGE[1], step: 1, default: 12,
    label: 'Rays',
    fmt: (v, ui, shown) => {
      const n = Math.round(Number(v));
      const p = shown && shown.inflorescence;
      const base = `${n} rays from one boss, ${(360 / n).toFixed(1)} deg apart`;
      if (!p || !p.present || !p.compound || !p.knot) return base;
      return `${base} · each ${(2 * p.pedicelR).toFixed(2)} mm across (the area rule off the ${(2 * p.outerR).toFixed(2)} mm stem${p.pedicelRClamped ? ', FLOORED' : ''}), converging in a knot ${p.knot.widthMm.toFixed(2)} mm across`;
    },
    tier: 'standard', role: 'inflorescence', visibleWhen: { ref: 'umbelCompound' } },
  { id: 'umbelRayLength', section: 'inflorescence', kind: 'slider',
    min: UMBEL_RAY_LENGTH_RANGE[0], max: UMBEL_RAY_LENGTH_RANGE[1], step: 1, default: 40,
    label: 'Ray length',
    fmt: (v, ui, shown) => {
      const p = shown && shown.inflorescence;
      const base = `${Number(v).toFixed(0)} mm from the boss to each sub-umbel`;
      if (!p || !p.present || !p.compound || p.crossesSolidMm === null) return base;
      return `${base} · crosses ${p.crossesSolidMm.toFixed(2)} mm of the boss`;
    },
    tier: 'standard', role: 'inflorescence', visibleWhen: { ref: 'umbelCompound' } },
  { id: 'umbelRayAngle', section: 'inflorescence', kind: 'slider',
    min: PEDICEL_ANGLE_RANGE[0], max: PEDICEL_ANGLE_RANGE[1], step: 1, default: 50,
    label: 'Ray angle',
    fmt: (v) => { const a = Number(v); return `${a.toFixed(0)} deg from horizontal · every ray leaves the boss at this angle (it also sets the boss's band height)`; },
    tier: 'standard', role: 'inflorescence', visibleWhen: { ref: 'umbelCompound' } },

  { id: 'floretNodes', section: 'inflorescence', kind: 'slider',
    min: FLORET_NODE_RANGE[0], max: FLORET_NODE_RANGE[1], step: 1, default: 5,
    label: 'Nodes',
    /* The CLAMP is the node law's own — the span divided at the pitch floor
       (two pedicel radii), the COUNT giving. The figure comes from the
       BUILDER's plan, never re-derived here (the stamen spread's precedent). */
    fmt: (v, ui, shown) => {
      const n = Math.round(Number(v));
      const per = ui.floretPhyllotaxy === 'opposite' ? 2 : ui.floretPhyllotaxy === 'whorled' ? 3 : 1;
      const p = shown && shown.inflorescence;
      const base = `${n} along the stem · ${n * per} floret${n * per === 1 ? '' : 's'}`;
      if (!p || !p.present || !p.nodesClamped) return base;
      return `${base} — CLAMPED to ${p.nodesBuilt}: the span between the head and the stem's end holds no more at a ${(2 * p.pedicelR).toFixed(2)} mm pitch floor`;
    },
    tier: 'standard', role: 'inflorescence', visibleWhen: { ref: 'racemePresent' } },

  /* THE PHYLLOTAXIS READS `leafAzimuths` — the SAME three laws on the SAME
     stem, and the geometry calls that one function rather than restating it.
     There are already exactly two owners of "azimuth of the i-th organ" in
     this project (`buildWhorlInto` and `leafAzimuths`) and a third would be
     the registration rule's own failure. */
  { id: 'floretPhyllotaxy', section: 'inflorescence', kind: 'choice', default: 'alternate',
    options: [
      { value: 'alternate', label: 'Alternate (one a node, turning 180)' },
      { value: 'opposite', label: 'Opposite (two across, decussate)' },
      { value: 'whorled', label: 'Whorled (three at 120)' },
    ],
    label: 'Arrangement',
    fmt: (v, ui) => { const per = v === 'opposite' ? 2 : v === 'whorled' ? 3 : 1;
      return `${per} floret${per > 1 ? 's' : ''} a node · ${Math.round(Number(ui.floretNodes)) * per} in all`; },
    tier: 'standard', role: 'inflorescence', visibleWhen: { ref: 'racemePresent' } },

  /* THE PEDICEL IS THE FLORET'S OWN STEM, so this is the floret's
     `stemLength`; its range is the PEDICEL'S OWN (0..250 mm, Eva's Oct 4
     ruling — past the head's `STEM_LENGTH_RANGE`, so a corymb solves level on
     the full 120 mm rachis). The DIAMETER
     is NOT a control: it is the area rule read downward from the rachis
     (`r_rachis / sqrt(N)`), floored at the stem control's own minimum and
     TOLD — the discovery's Q10 names that exact number as "the number to
     design against, not a control". */
  { id: 'pedicelLength', section: 'inflorescence', kind: 'slider',
    min: PEDICEL_LENGTH_RANGE[0], max: PEDICEL_LENGTH_RANGE[1], step: 1, default: 20,
    label: 'Pedicel',
    fmt: (v, ui, shown) => {
      const p = shown && shown.inflorescence;
      const base = Number(v) === 0
        ? 'SESSILE at the top — the floret\'s own hub is rooted into the stem\'s wall, one wall deep'
        : `${Number(v).toFixed(0)} mm from the stem to the topmost floret`;
      if (!p || !p.present) return base;
      const sb = p.compound && shown.inflorescenceBuilt && shown.inflorescenceBuilt.sub;
      if (p.compound) return `${Number(v).toFixed(0)} mm from each sub-umbel's boss to its florets` + (sb ? ` · ${(2 * sb.plan.pedicelR).toFixed(2)} mm across (the area rule off the ${(2 * sb.plan.outerR).toFixed(2)} mm ray)` : '');
      if (p.crossesSolidMm === null) return base;
      return `${base} · ${(2 * p.pedicelR).toFixed(2)} mm across`
        + (p.pedicelRClamped ? ` — FLOORED: the area rule asks ${(2 * p.areaRuleR).toFixed(2)} mm for ${p.built} pedicels off a ${(2 * p.outerR).toFixed(2)} mm stem, and no rod here prints thinner than ${(2 * p.pedicelRFloor).toFixed(2)} mm`
          : ` — the area rule's own answer for ${p.built} pedicels off a ${(2 * p.outerR).toFixed(2)} mm stem`)
        + (p.umbel ? ` · crosses ${p.crossesSolidMm.toFixed(2)} mm of the umbel's boss` : ` · crosses ${p.crossesSolidMm.toFixed(2)} mm of the stem's wall`);
    },
    tier: 'standard', role: 'inflorescence', visibleWhen: { ref: 'inflorescencePresent' } },

  /* THE PEDICEL-LENGTH GRADIENT (the node-laws session) — a RATIO, the
     lowest node's pedicel to the topmost one's, linear in millimetres down
     the rachis. 1 is today's raceme, by BRANCH in the geometry. Above 1 the
     lower pedicels lengthen toward a corymb's silhouette (and past it the
     lower florets overtop the upper — an anthela-like form that falls out of
     the ramp for free and is not given a control of its own); below 1 they
     shorten, and 0 takes the lowest node SESSILE. `pedicelLength` is the
     TOPMOST node's length, so the node nearest the head never moves. The
     lengths are read back from the PLAN, never recomputed here. */
  { id: 'pedicelGradient', section: 'inflorescence', kind: 'slider',
    min: PEDICEL_GRADIENT_RANGE[0], max: PEDICEL_GRADIENT_RANGE[1], step: 0.05, default: 1,
    label: 'Gradient',
    fmt: (v, ui, shown) => {
      const g = Number(v);
      const p = shown && shown.inflorescence;
      const base = g === 1 ? 'every pedicel the same length' : `the lowest pedicel ${g.toFixed(2)}x the topmost`;
      if (!p || !p.present || !p.pedicelLensMm || p.pedicelLensMm.length < 2 || g === 1) return base;
      const L = p.pedicelLensMm;
      return `${base} · ${L[0].toFixed(1)} mm at the top to ${L[L.length - 1].toFixed(1)} mm at the bottom`
        + (L.some((x) => x === 0) ? ` — ${L.filter((x) => x === 0).length} SESSILE (rooted in the stem's wall)` : '')
        + (p.lengthsClamped ? ` — CLAMPED at ${p.lenCeilMm} mm, the pedicel's own ceiling as a stem` : '');
    },
    tier: 'standard', role: 'inflorescence', visibleWhen: { ref: 'pedicelGradientLive' },
    /* THE CAP IS DERIVED (build 3, ruling 2): the ramp stops where the lowest
       floret would overtop the head — the plan's own `gradientMax`, drawn as
       the dead-travel tick the way the stamen spread's saturation is. */
    cap: (shown) => (shown && shown.inflorescence && shown.inflorescence.present && Number.isFinite(shown.inflorescence.gradientMax) ? shown.inflorescence.gradientMax : null) },

  /* THE CORYMB IS A DERIVED SOLVE BEHIND A TOGGLE, never a control on the
     lengths: ON solves every pedicel so its floret's head lands on ONE PLANE
     square to the stem through the topmost floret's head. A PLANE and not a
     dome because the plane has no free parameter. INERT AND TOLD at an angle
     at or below level — a level pedicel cannot raise its head by lengthening.
     The read-out prints the MEASURED spread of the emitted heads, so the
     claim "level-topped" is a number on the page. */
  { id: 'pedicelCorymb', section: 'inflorescence', kind: 'choice', default: PEDICEL_CORYMB_VALUES[0],
    options: [
      { value: 'OFF', label: 'Off — the gradient sets the lengths' },
      { value: 'ON', label: 'On — level tops (a corymb)' },
    ],
    label: 'Level tops',
    fmt: (v, ui, shown) => {
      if (String(v) !== 'ON') return 'off — the pedicels follow the gradient';
      const p = shown && shown.inflorescence, b = shown && shown.inflorescenceBuilt;
      if (!p || !p.present) return 'a corymb — every head solved onto one level';
      if (p.corymbInert) return `INERT — at ${Number(p.angleDeg).toFixed(0)} deg a pedicel cannot raise its head by lengthening, so there is no level to solve for`;
      const L = p.pedicelLensMm;
      return `a corymb · ${L[0].toFixed(1)} mm at the top to ${L[L.length - 1].toFixed(1)} mm at the bottom`
        + (b && b.headSpreadMm !== null ? ` · the heads span ${b.headSpreadMm.toFixed(3)} mm in height` : '')
        + (p.lengthsClamped ? ` — CLAMPED at ${p.lenCeilMm} mm, so the lowest heads stand below the level` : '');
    },
    tier: 'standard', role: 'inflorescence', visibleWhen: { ref: 'racemePresent' } },

  /* THE ANGLE IS THE LEAF'S OWN RANGE AND THE LEAF'S OWN DEFAULT (Eva ruled
     35 deg for leaves): the quantity is the same quantity — a rod's angle
     from horizontal at a node on this same stem — and a second range for it
     would be two answers to one question. Its extremes are photographed
     rather than refused, the standing pattern for extremes. */
  { id: 'pedicelAngle', section: 'inflorescence', kind: 'slider',
    min: PEDICEL_ANGLE_RANGE[0], max: PEDICEL_ANGLE_RANGE[1], step: 1, default: 35,
    label: 'Angle',
    fmt: (v, ui, shown) => {
      const a = Number(v);
      const p = shown && shown.inflorescence;
      const base = `${a.toFixed(0)} deg from horizontal · ${a > 0 ? 'ascending' : a < 0 ? 'descending' : 'level'}`;
      if (!p || !p.present) return base;
      if (p.compound) return `${base} · every floret's pedicel leaves its sub-umbel's boss at this angle, measured from the plane square to its RAY`;
      if (p.umbel) return `${base} · every pedicel leaves the boss at this angle (the angle also sets the boss's band height)`;
      return `${base} · the top node sits ${p.insetMm.toFixed(1)} mm below the head`
        + (p.insetClamped ? ` — PUSHED DOWN from ${p.insetAskedMm.toFixed(1)} mm so the top floret's own petals (reaching ${p.reachMm.toFixed(1)} mm above its node) clear it by ${p.insetGapMm.toFixed(2)} mm` : '')
        + (p.insetSatisfied ? '' : ' — and it still does not clear the head: the florets reach further than the stem is long, so they stand among the petals (told, never refused)');
    },
    tier: 'standard', role: 'inflorescence', visibleWhen: { ref: 'inflorescencePresent' } },

  /* THE FLORET'S TWO. Ruling 4: a floret is a PETAL-COUNT REDUCTION with `NU`
     untouched — there is no second ruled exception to "derive, don't expose",
     so a floret costs `petals x 2,356` triangles like every other head and
     the count is the only lever on that. SIZE is a multiplier on the head's
     own two length controls (ruling 3: size through PARAMETERS, never through
     the placement matrix), clamped into each base's own range and told. */
  { id: 'floretPetals', section: 'floret', kind: 'slider',
    min: FLORET_PETAL_RANGE[0], max: FLORET_PETAL_RANGE[1], step: 1, default: 5,
    label: 'Petals',
    fmt: (v, ui, shown) => {
      const n = Math.round(Number(v));
      const b = shown && shown.inflorescenceBuilt;
      return `${n} a floret` + (b ? ` · ${b.unitTris.toLocaleString('en-US')} tris ${b.units && b.units.length > 1 ? 'at the top node' : 'each'} (pedicel included)` : '');
    },
    tier: 'standard', role: 'inflorescence', visibleWhen: { ref: 'inflorescencePresent' } },

  { id: 'floretScale', section: 'floret', kind: 'slider',
    min: FLORET_SCALE_RANGE[0], max: FLORET_SCALE_RANGE[1], step: 0.05, default: 0.60,
    label: 'Size',
    fmt: (v, ui, shown) => {
      const k = Number(v);
      const p = shown && shown.inflorescence;
      const base = `${k.toFixed(2)}x the head's own petal`;
      if (!p || !p.present) return base;
      /* A COMPOUND UMBEL'S FLORETS are its sub-umbels' (the mophead): their
         floor is the DERIVED floret floor, not the petal sliders' own */
      const sb = p.compound && shown.inflorescenceBuilt && shown.inflorescenceBuilt.sub;
      if (sb) {
        const F = sb.plan, bf = F.bodyFloor;
        return `${base} · ${F.petalLength.toFixed(2)} x ${F.petalWidth.toFixed(2)} mm`
          + (bf && k < bf.scale ? ` — FLOORED at ${bf.scale.toFixed(3)}x: the florets of a depth-2 umbel go down to the FLORET FLOOR, ${bf.lengthMm.toFixed(2)} x ${bf.widthMm.toFixed(2)} mm, where a petal last keeps its full sheet body ${bf.taperMm.toFixed(1)} mm in from every rim (derived from the rim taper, the nib and the root blend; the head's own 20 mm floor does not apply here)` : '');
      }
      /* THE DEAD TRAVEL IS TOLD WITH ITS NUMBER AND THE RANGE IS NOT
         NARROWED (`stamenSpread`'s ruling); no hatch is drawn because the
         dead stretch is at the BOTTOM of the track (the carnation terminal's
         own case). `sizeDeadBelow` is the PLAN's, derived from the HEAD's two
         sliders, so this reads it and computes nothing. */
      const dead = p.sizeDeadBelow > FLORET_SCALE_RANGE[0]
        ? ` — below ${Math.min(p.sizeDeadBelow, FLORET_SCALE_RANGE[1]).toFixed(2)}x this slider draws the same floret (the petal sliders' own floors)`
        : '';
      return `${base} · ${p.petalLength.toFixed(1)} x ${p.petalWidth.toFixed(1)} mm`
        + (p.sizeClamped ? ` — CLAMPED: ${p.lengthAsked.toFixed(1)} x ${p.widthAsked.toFixed(1)} mm asked, and a petal here is never smaller than the petal slider's own floor` : '')
        + dead;
    },
    /* NO `cap` ROW, DELIBERATELY — `lobeCoverage`'s own reasoning, one
       feature later, and for the same reason: `applyCaps` marks the travel
       ABOVE its value, which is right where the dead stretch is at the TOP
       (`stamenSpread`, `lobeDepth`) and wrong here, where it is at the
       BOTTOM. On the shipping 35 x 16 mm head the size stops moving below
       0.571x, so `cap: sizeDeadBelow` would hatch 0.571 to 1.00: nearly
       half the track marked dead when the dead part is underneath it. The
       number is TOLD above and the track is left alone until there is a
       low-end hatch to draw it with. */
    tier: 'standard', role: 'inflorescence', visibleWhen: { ref: 'inflorescencePresent' } },

  /* PER-NODE VARIATION (inflorescence build 3, Phase B — Eva's ruling 10:
     shared head controls plus per-node deltas through the existing resolver).
     ONE amount: each floret's curl, cup and twist move by `amount x cos(its
     node's azimuth + the form field's own 120-degree offset for that base) x
     half the base's range`, through `resolveRoleOverrides` (headroom-scaled,
     clamped once) BEFORE the floret's own petals are built, so the head's
     own slot field composes on top. 0 is the guard: no term is formed and
     every node shares one build, as shipped. The wave about the rachis is at
     frequency one, phase zero, FIXED — the head's shared frequency and phase
     are hidden whenever the head's own amounts are 0, and a hidden control
     must be inert. Hidden with no inflorescence; out of the blanket sweep
     through the derived `INFLO_SUBS` (this predicate's driver). THE RANGE IS
     IMPORTED (Q6's bound). The FLORETS' FORM-VARIANCE PHASE IS DERIVED beside
     it with no control of its own: outward from the rachis at each node,
     never the head's phase — see `floretPhaseDeg`. */
  { id: 'nodeVariance', section: 'floret', kind: 'slider',
    min: NODE_VARIANCE_RANGE[0], max: NODE_VARIANCE_RANGE[1], step: 0.01, default: 0,
    label: 'Node variance',
    fmt: (v, ui, shown) => {
      const a = Number(v);
      if (!(a > 0)) return 'off — every floret the head\'s own form';
      const B = shown && shown.inflorescenceBuilt;
      return `${a.toFixed(2)} — each floret\'s curl, cup and twist move with its node\'s azimuth about the rachis (frequency one, a third of a cycle apart)${B && B.units ? ` · ${B.units.length} distinct floret build${B.units.length === 1 ? '' : 's'}` : ''}`;
    },
    tier: 'standard', role: 'inflorescence', visibleWhen: { ref: 'inflorescencePresent' } },
];

/* ===================================================================
   THE SEPAL TWINS — every petal shape, form and curl control instanced ONCE
   for the sepals, from the geometry's own SEPAL_TWINS table (the same table
   `sepalBladeState` maps the values back through, so the two cannot name
   different sets). Each twin shares its petal's kind, bounds, step, default
   and tier — the panel gate's one-spec clause asserts that — and differs in
   exactly what is per-instance by design: its id, its section (Sepal shape /
   form / curl for Petal shape / form / curl), its role, its label ("Petal
   cup" reads "Cup"), its read-out (the petal's own `fmt`, handed a VIEW of
   the state in which the petal names carry the sepal's values and the length
   is the sepal's), and its guard (the petal's own predicate re-pointed
   through the table — a sepal's buckle frequency hides at the SEPAL's
   amplitude 0 — under `sepalsPresent`).

   SPLICED IN BEFORE THE STEM'S ROWS rather than written inside the literal,
   because the twins READ the petal rows and an array literal cannot read
   itself. Order within a section is registry order, and the sepal sections
   sit between Center and Stem, so the rows go there. */
/* A SEPAL IS PINNED LAW (`sepalBladeState`), so the PETAL's outline mode is
   not a sepal's: a twin of a law control drops the petal's outline-mode refs
   (F6-sym-2 — found while extending them: under #417 the sepal's tapers and
   tip shape HID whenever the petal outline was CURVE, while the pinned-LAW
   sepal still read every one of them — hidden and live).
   AND A SEPAL IS PINNED SLIDER for its curl (`sepalBladeState`), so the
   PETAL's curl mode is not a sepal's either: the twins of spine curl, curl
   bias and curl start drop `curlFromSlider` (F3-scope, Oct 19 — found while
   scoping the spine: since F3-global the three sepal curl controls HID
   whenever the petals' spine was CURVE, while the slider-pinned sepal still
   read every one of them; block 62's own row "x 5 sepals at curl 60" set a
   value the panel could not show). */
/* AND SINCE curves-sepals (Oct 20) A SEPAL HAS ITS OWN MODES, so the petal's
   mode refs are no longer DROPPED from a twin's guard — they are RE-POINTED
   onto the sepal's own (`sepalCurlFromSlider` ...): a sepal's tapers hide in
   the SEPAL's CURVE outline mode and its curl sliders in the SEPAL's CURVE curl
   mode, and the petals' modes reach no sepal control at all. `outlineLawShapes`
   (LAW, or CURVE on a fused tube) maps to the sepal's LAW: a sepal has no tube. */
const PETAL_MODE_REFS = new Map([
  ['outlineFromLaw', 'sepalOutlineFromLaw'], ['outlineFromCurve', 'sepalOutlineFromCurve'], ['outlineLawShapes', 'sepalOutlineFromLaw'],
  ['curlFromSlider', 'sepalCurlFromSlider'], ['curlFromCurve', 'sepalCurlFromCurve'],
]);
function twinPredicate(pred, map) {
  if (Array.isArray(pred)) return pred.map((p) => twinPredicate(p, map));
  if (pred && typeof pred === 'object' && PETAL_MODE_REFS.has(pred.ref)) return { ref: PETAL_MODE_REFS.get(pred.ref) };
  if (pred && typeof pred === 'object') {
    const out = {};
    for (const [k, val] of Object.entries(pred)) {
      if (k === 'id') { if (!map.has(val)) throw new Error(`a sepal twin's guard reaches ${val}, which has no sepal twin`); out.id = map.get(val); }
      else out[k] = twinPredicate(val, map);
    }
    return out;
  }
  return pred;
}
/* THE VIEW a twin's read-out sees: the petal's names carrying the sepal's
   values, the length and width scaled by the sepal's own size, and the
   SEPAL's own form record where the petal's fmt reads `shown.buckle`. */
/* (curves-sepals) the sepal's OWN length and width where set — the substate's
   own sizes — and its own outline width scale, so a curve twin's read-out and
   validator ask about the sepal's blade rather than the petal's */
function sepalView(ui) {
  const k = Number(ui.sepalScale);
  const L = Number(ui.sepalLength) > 0 ? Math.max(SEPAL_LENGTH_RANGE[0], Number(ui.sepalLength)) : Number(ui.petalLength) * k;
  const W = Number(ui.sepalWidth) > 0 ? Math.max(SEPAL_WIDTH_RANGE[0], Number(ui.sepalWidth)) : Number(ui.petalWidth) * k;
  const v = { ...ui, petalLength: L, petalWidth: W, outlineWidthScaleOwn: sepalOutlineWidthScale(ui) };
  for (const [petalId, sepalId] of SEPAL_TWINS) v[petalId] = ui[sepalId];
  return v;
}
/* the validator's context for a SEPAL curve: the sepals' own built lengths,
   tables and outline records (bloom.js hands them under `sepal`) */
const sepalCtx = (ctx) => (ctx && ctx.sepal ? ctx.sepal : null);
const sepalShown = (shown) => (shown ? { ...shown, buckle: shown.sepals && !shown.sepals.unavailable ? shown.sepals.buckle : null } : shown);
export function sepalTwinControls(rows) {
  const map = new Map(SEPAL_TWINS);
  const sectionOf = { shape: 'sepalShape', form: 'sepalForm', curl: 'sepalCurl' };
  for (const id of Object.keys(SEPAL_TWIN_BOUNDS)) if (![...map.values()].includes(id)) throw new Error(`SEPAL_TWIN_BOUNDS names ${id}, which is not a sepal twin`);
  return SEPAL_TWINS.map(([petalId, sepalId]) => {
    const p = rows.find((c) => c.id === petalId);
    if (!p) throw new Error(`SEPAL_TWINS names ${petalId}, which is not a control`);
    if (!sectionOf[p.section]) throw new Error(`SEPAL_TWINS names ${petalId} in section ${p.section}, which has no sepal twin section`);
    const own = twinPredicate(p.visibleWhen, map);
    const guarded = own && own.all && own.all.length === 0;
    /* THE KIND'S OWN SPEC (curves-sepals): a slider its range (a sepal-only
       bound NARROWS it — SEPAL_TWIN_BOUNDS, Eva's §9.1), a choice its options,
       a curve its spec and the petal's validator asked about the SEPAL (its
       view, its built lengths) — everything else is the petal's own spec. */
    const spec = {};
    if (p.kind === 'slider') {
      const bounds = SEPAL_TWIN_BOUNDS[sepalId] || {};
      const min = bounds.min ?? p.min, max = bounds.max ?? p.max;
      if (min < p.min || max > p.max || !(min <= p.default && p.default <= max)) throw new Error(`SEPAL_TWIN_BOUNDS widens ${sepalId} or puts its default outside it — a sepal bound may only narrow`);
      Object.assign(spec, { min, max, step: p.step });
    } else if (SEPAL_TWIN_BOUNDS[sepalId]) throw new Error(`SEPAL_TWIN_BOUNDS names ${sepalId}, a ${p.kind} — only a slider has a range to narrow`);
    if (p.kind === 'choice') spec.options = p.options;
    if (p.kind === 'curve') {
      spec.curve = p.curve;
      if (typeof p.validate === 'function') spec.validate = (cand, ui, ctx) => p.validate(cand, sepalView(ui), sepalCtx(ctx));
    }
    return {
      id: sepalId, section: sectionOf[p.section], kind: p.kind, ...spec, default: p.default,
      label: p.label.startsWith('Petal ') ? p.label.slice(6, 7).toUpperCase() + p.label.slice(7) : p.label,
      fmt: (v, ui, shown) => p.fmt(v, sepalView(ui), sepalShown(shown)),
      ...(typeof p.cap === 'function' ? { cap: (shown) => p.cap(sepalShown(shown)) } : {}),
      tier: p.tier, role: 'sepal',
      visibleWhen: guarded ? { ref: 'sepalsPresent' } : { all: [{ ref: 'sepalsPresent' }, own] },
    };
  });
}
{
  const at = CONTROLS.findIndex((c) => c.section === 'stem');
  if (at < 0) throw new Error('the stem rows are not where the sepal twins expect them');
  CONTROLS.splice(at, 0, ...sepalTwinControls(CONTROLS));
}

/* ===================================================================
   THE LEAF CURVE TWINS (curves-leaves, Oct 20) — GENERATED from the
   geometry's `LEAF_CURVE_TWINS` (the same table `leafBladeState` and
   `leafletBladeState` map the values back through, so the two cannot name
   different sets): each row takes its petal twin's KIND and its options or
   curve spec, the twin's own REST value as its default, a leaf section and a
   leaf guard; the words are the leaf's (a leaf spine is drawn SEEN FROM THE
   SIDE and its sign is the opposite of the Arch slider's — said on the
   editor's read-out). Spliced in at the leaf rows' own places (the spine
   beside Arch, the outline beside Tip shape, the leaflets' beside Leaflet
   tip), because an array literal cannot read itself.
   =================================================================== */
/* the view a leaf validator or read-out asks the petal laws through: the
   leaf's own length, width, sheet and width scale under the petal names */
function leafCurveView(ui, blade) {
  if (blade === 'leaflet') {
    const lay = compoundLeafLayout(ui);
    const L = lay.lateral.length ? lay.lateral[lay.lateral.length - 1].lengthMm : lay.terminal.lengthMm;
    const W = lay.lateral.length ? lay.lateral[lay.lateral.length - 1].widthMm : lay.terminal.widthMm;
    return { ...ui, petalLength: L, petalWidth: W, outlineWidthScaleOwn: leafletOutlineWidthScale(L, W) };
  }
  return { ...ui, petalLength: Number(ui.leafLength), petalWidth: Number(ui.leafWidth), outlineWidthScaleOwn: leafOutlineWidthScale(ui) };
}
/* the validator's context for a leaf curve: the blades the build on screen
   drew (bloom.js hands them under `leaf` / `leaflet`), else the controls' own
   (the simple blade at its length; every leaflet of the layout at its size) */
function leafCurveCtx(ui, ctx, blade) {
  const c = ctx && ctx[blade];
  if (c) return c;
  if (blade === 'leaflet') {
    const lay = compoundLeafLayout(ui);
    const bl = [...lay.lateral.map((q) => [q.lengthMm, q.widthMm]), [lay.terminal.lengthMm, lay.terminal.widthMm]];
    return { askedLengthsMm: null, bends: null, outlineBlades: bl.map(([L, W]) => ({ lengthMm: L, scale: leafletOutlineWidthScale(L, W), pinnedFirst: false })) };
  }
  return { askedLengthsMm: [Number(ui.leafLength)], bends: null, outlineBlades: [{ lengthMm: Number(ui.leafLength), scale: leafOutlineWidthScale(ui), pinnedFirst: false }] };
}
const LEAF_TWIN_WORDS = {
  leafCurlMode: { section: 'leaves', before: 'leafArch', label: 'Arch from',
    options: [{ value: 'SLIDER', label: 'Slider — the Arch control' }, { value: 'CURVE', label: 'Curve — draw the spine' }],
    fmt: (v) => (v === 'CURVE' ? 'the drawn spine below (Arch is hidden and inert) — on a compound leaf it is the RACHIS' : 'the Arch slider'),
    visibleWhen: { ref: 'leafPresent' } },
  leafSpineCurve: { section: 'leaves', before: 'leafArch', label: 'Spine curve',
    fmt: (v, ui) => {
      const L = Number(ui.leafLength);
      if (!(L > 0)) return `${v.points.length} points`;
      const view = leafCurveView(ui, 'leaf');
      const law = spineCurveLaw(v, L);
      const r = law.peakKmm > 0 ? 1 / law.peakKmm : Infinity;
      const floor = spineCurveFloorRadiusMm(view);
      const endY = v.points[v.points.length - 1][1];
      return `${v.points.length} points · drawn SEEN FROM THE SIDE, root at the left: a curve that FALLS toward the tip arches the tip DOWN — the bend a POSITIVE Arch makes (this curve ends ${endY < 0 ? 'below' : endY > 0 ? 'above' : 'level with'} its root) · scaled to ${L.toFixed(1)} mm${String(ui.leafType) === 'COMPOUND' && String(ui.inflorescence) !== 'RACEME' ? ' of RACHIS' : ''} · start ${law.startDeg >= 0 ? '+' : ''}${law.startDeg.toFixed(1)}° laid along the leaf's angle · tightest radius ${isFinite(r) ? r.toFixed(2) + ' mm' : 'straight'} against a ${floor.toFixed(2)} mm floor${law.peakKmm > 1 / floor ? ' (UNDER THE FLOOR — a loaded curve; clamped and told)' : ''}`;
    },
    validate: (cand, ui, ctx) => { const c = leafCurveCtx(ui, ctx, 'leaf'); return spineCurveRefusal(cand, leafCurveView(ui, 'leaf'), c.askedLengthsMm, c.bends); },
    owner: 'leafLength', visibleWhen: { ref: 'leafCurlFromCurve' } },
  leafOutlineMode: { section: 'leaves', before: 'leafTipShape', label: 'Outline from',
    options: [{ value: 'LAW', label: 'Law — the lanceolate blade and its tip shape' }, { value: 'CURVE', label: 'Curve — draw the outline' }],
    fmt: (v) => (v === 'CURVE' ? 'the drawn outline below (Tip shape is hidden and inert; the teeth are cut into the drawn outline)' : 'the lanceolate law and the tip shape'),
    visibleWhen: { ref: 'leafSimpleBlade' } },
  leafOutlineCurve: { section: 'leaves', before: 'leafTipShape', label: 'Outline curve', owner: 'leafLength', blade: 'leaf',
    visibleWhen: { ref: 'leafOutlineFromCurve' } },
  leafletOutlineMode: { section: 'leafLeaflets', before: 'leafletTipShape', label: 'Leaflet outline from',
    options: [{ value: 'LAW', label: 'Law — the ovate leaflet and its tip shape' }, { value: 'CURVE', label: 'Curve — draw one outline for every leaflet' }],
    fmt: (v) => (v === 'CURVE' ? 'the drawn outline below, ONE curve for every leaflet (the terminal too), each at its own length and width (Leaflet tip is hidden and inert)' : 'the ovate law and the leaflet tip'),
    visibleWhen: { ref: 'leafCompound' } },
  leafletOutlineCurve: { section: 'leafLeaflets', before: 'leafletTipShape', label: 'Leaflet outline curve', owner: 'leafletLength', blade: 'leaflet',
    visibleWhen: { ref: 'leafletOutlineFromCurve' } },
};
/* the outline curve's read-out, on the leaf's own plan — widest and narrowest
   point and the scale, each half on an asymmetric curve */
const leafOutlineFmt = (blade) => (v, ui) => {
  const view = leafCurveView(ui, blade);
  const L = Number(view.petalLength);
  if (!(L > 0)) return `${v.points.length} points`;
  const scale = view.outlineWidthScaleOwn;
  const per = blade === 'leaflet' ? ` (the apical pair's ${L.toFixed(1)} mm; every leaflet, the terminal too, at its own length and width)` : '';
  if (v.mode === 'two-sided') {
    const half = (side, pts) => { const pl = outlineCurvePlan(v, L, { scale, side }); return `${side} ${pts.length} points, widest ${pl.peakHalfMm.toFixed(1)} mm out at ${(pl.uPk * 100).toFixed(0)}%${pl.lifted.length ? `, ${pl.lifted.length} LIFTED` : ''}`; };
    return `ASYMMETRIC at ${scale.toFixed(3)}x width — ${half('left', v.points)} · ${half('right', v.right)} · of ${L.toFixed(0)} mm${per} (LEFT = the upper curve: the half on the viewer's left with the leaf seen from its upper face, base at the bottom) · the teeth are cut into each half`;
  }
  const pl = outlineCurvePlan(v, L, { scale });
  return `${v.points.length} points at ${scale.toFixed(3)}x width · widest ${(2 * pl.peakHalfMm).toFixed(1)} mm at ${(pl.uPk * 100).toFixed(0)}% of ${L.toFixed(0)} mm${per}${pl.lifted.length ? ` (${pl.lifted.length} point${pl.lifted.length === 1 ? '' : 's'} LIFTED to the 1.60 mm floor — a loaded curve; the editor refuses such a drag)` : ''} · the teeth are cut into the drawn outline`;
};
export function leafCurveTwinControls(rows) {
  return LEAF_CURVE_TWINS.map((row) => {
    const p = rows.find((c) => c.id === row.petal);
    if (!p) throw new Error(`LEAF_CURVE_TWINS names ${row.petal}, which is not a control`);
    const w = LEAF_TWIN_WORDS[row.leaf];
    if (!w) throw new Error(`LEAF_CURVE_TWINS names ${row.leaf}, which has no words in the registry`);
    const spec = {};
    if (p.kind === 'choice') {
      if (w.options.map((o) => o.value).join('|') !== p.options.map((o) => o.value).join('|')) throw new Error(`${row.leaf}'s options must be its petal twin's values`);
      spec.options = w.options;
    }
    if (p.kind === 'curve') {
      spec.curve = Object.freeze({ ...p.curve, owner: w.owner });
      if (p.curve === OUTLINE_CURVE_SPEC) {
        spec.validate = (cand, ui, ctx) => outlineCurveRefusal(cand, leafCurveView(ui, w.blade), leafCurveCtx(ui, ctx, w.blade).outlineBlades);
        spec.fmt = leafOutlineFmt(w.blade);
      }
    }
    if (p.kind === 'choice' && row.rest !== p.default) throw new Error(`${row.leaf}'s rest value must be its petal twin's default`);
    return {
      id: row.leaf, section: w.section, kind: p.kind, ...spec, default: row.rest,
      label: w.label, fmt: spec.fmt || w.fmt, ...(w.validate ? { validate: w.validate } : {}),
      tier: p.tier, role: 'stem', visibleWhen: w.visibleWhen,
      /* where the row goes: just before the control it stands beside */
      _before: w.before,
    };
  });
}
{
  for (const r of leafCurveTwinControls(CONTROLS)) {
    const { _before, ...row } = r;
    const at = CONTROLS.findIndex((c) => c.id === _before);
    if (at < 0) throw new Error(`the leaf curve twin ${row.id} expects ${_before} to stand beside`);
    CONTROLS.splice(at, 0, row);
  }
}

export const DEFAULTS = Object.fromEntries(CONTROLS.map((c) => [c.id, c.default]));

/* DEPTH 2'S DEFAULTS — THE FLOOR-FLORET MOPHEAD (Eva's ruling, Oct 25: "the
   12 x 12 floor-floret mophead becomes the DEFAULT for umbel depth 2. No
   preset"; read §12 of docs/bloom-mophead-outcome.md). A depth-2 umbel's
   controls are SHARED with depth 1 (its florets, their pedicels, the florets'
   petals and size) and the petal-shape controls with the whole bloom, and
   "depth 1 and every other default are unchanged" — so a depth-2 default
   cannot be a control's one `default` and is this OVERLAY instead: the values
   a depth-2 umbel takes for every control it is not told otherwise. Rays,
   ray length and ray angle (12, 40 mm, 50 deg) are depth-2-only controls
   whose registry defaults already are the mophead's, so they are not here.
   ONE OWNER, three readers: the page writes it on a HAND switch to depth 2
   (bloom.js `onDepthSwitch` — a control still at its registry default takes
   the overlay, one the visitor set is kept, both told; the hand switch back
   to depth 1 restores what still reads the overlay), the matrix's depth-2
   rows spread it under their own values (block 81), and the defaults bar's
   ruled-default row is built from it. A load, Reset, `applyConfig` and a
   matrix row never trigger the switch (no `isTrusted` event) — the seed
   precedent's own split. Checked at module load: every id a slider, every
   value inside its range, on its step and DIFFERENT from its registry default
   (an entry equal to the default would be an overlay that does nothing). */
export const UMBEL_DEPTH2_DEFAULTS = Object.freeze({
  umbelFlorets: 12,     // 12 florets a sub-umbel (12 x 12 = 144 on the 12 rays)
  floretPetals: 4,      // four-petal florets
  floretScale: 0.20,    // asked at the slider's floor; built at the derived FLORET FLOOR (13.13 x 6.00 mm on the 35 x 16 petal)
  pedicelLength: 12,    // 12 mm pedicels
  pedicelAngle: 20,     // at 20 deg
  petalTipShape: 2.0,   // ROUND florets: the true ellipse at the tip,
  petalCup: 0.2,        // a shallow cup,
  petalTilt: 15,        // and a shallower tilt off the floret's hub
});
for (const [id, v] of Object.entries(UMBEL_DEPTH2_DEFAULTS)) {
  const c = CONTROLS.find((x) => x.id === id);
  if (!c || c.kind !== 'slider') throw new Error(`UMBEL_DEPTH2_DEFAULTS: ${id} is not a registry slider`);
  if (!(v >= c.min && v <= c.max)) throw new Error(`UMBEL_DEPTH2_DEFAULTS: ${id} ${v} is outside ${c.min}..${c.max}`);
  const k = (v - c.min) / c.step;
  if (Math.abs(k - Math.round(k)) > 1e-9) throw new Error(`UMBEL_DEPTH2_DEFAULTS: ${id} ${v} is off the slider's ${c.step} step`);
  if (Number(c.default) === v) throw new Error(`UMBEL_DEPTH2_DEFAULTS: ${id} ${v} is its registry default — an overlay entry that changes nothing`);
}

/* Run the relation check at module load — see verifySections() above. */
verifySections();


/* ===================================================================
   THE NODE RUN'S AND THE SIZE TAPER'S READ-OUTS (Bloom P1). Every number is
   the BUILD's own (`shown.nodes`, set by the app from the leaf plan or, on a
   bare noded stem, the stem's node law); with no record the line says only
   what the slider means. Declared as functions so the rows above can read
   them before this point in the file.
   =================================================================== */
function nodeRunFmt(which, v, ui, shown) {
  const x = Number(v);
  const N = shown && shown.nodes;
  const mm = (q) => `${q.toFixed(1)} mm`;
  if (which === 'spacing') {
    const head = x === 0 ? 'even — every internode the same'
      : `${x.toFixed(2)} — the nodes crowd toward the ${x > 0 ? 'BASE' : 'TOP'} (a linear internode law: the end internodes ${((1 + Math.abs(x) * LEAF_NODE_SPACING_GAIN) / (1 - Math.abs(x) * LEAF_NODE_SPACING_GAIN)).toFixed(1)} : 1)`;
    if (!N) return head;
    const d = N.depthsMm;
    if (d.length < 3) return `${head} · INERT on this build — ${d.length} node${d.length === 1 ? '' : 's'} stand on the span's ends at any spacing`;
    const gaps = d.slice(1).map((q, i) => q - d[i]);
    const said = x === 0 ? ` · every internode ${mm(gaps[0])}`
      : ` · the lowest internode ${mm(gaps[gaps.length - 1])}, the highest ${mm(gaps[0])}`;
    const cl = N.run.spacingClamped
      ? ` · CLAMPED to ${N.run.spacingBuilt.toFixed(3)}: a closer crowd would put two node SWELLINGS under ${N.run.mergeGapMm.toFixed(2)} mm apart (sqrt(2) half-widths of the joint, where two read as one)${N.run.spacingBuilt === 0 ? ' — evenly spaced they are already that close' : ''}; the slider keeps ${x.toFixed(2)} (told)`
      : '';
    return head + said + cl;
  }
  const L = N ? N.stemLengthMm : Number(ui.stemLength);
  const head = `${x.toFixed(2)} of the stem from the head${L > 0 ? ` — ${mm(x * L)} on this ${L} mm stem` : ''}`;
  if (!N) return head;
  const d = N.depthsMm;
  if (N.run.inverted) return `${head} · START PAST END (${N.run.start.toFixed(2)} > ${N.run.end.toFixed(2)}): the span is EMPTY, so the nodes collapse to ONE at the end, ${mm(d[d.length - 1])} (told, never swapped — the sliders keep their values)`;
  if (which === 'start') {
    if (N.insetClamped) return `${head} · RAISED to ${mm(N.insetMm)}: the TOP leaf${N.topScale !== 1 ? ` (${(100 * N.topScale).toFixed(0)}% of the asked size)` : ''} rises ${mm(N.insetNeededMm)} and must clear the head (the slider keeps ${x.toFixed(2)})`;
    return `${head} · the top node at ${mm(d[0])}`;
  }
  return `${head} · the lowest node at ${mm(d[d.length - 1])}${N.nodesBuilt < N.nodesAsked ? ` · ${N.nodesBuilt} of ${N.nodesAsked} nodes fit — the pitch floor gives the COUNT (told)` : ''}`;
}
function leafTaperFmt(v, ui, shown) {
  const x = Number(v);
  if (x === 0) return 'none — every leaf the asked size';
  const head = `${x.toFixed(2)} — ${x > 0 ? 'SMALLER' : 'LARGER'} toward the top: the ${x > 0 ? 'top' : 'lowest'} leaf ${(100 * (1 - Math.abs(x))).toFixed(0)}% of the asked one, the ${x > 0 ? 'lowest' : 'top'} the asked size`;
  const N = shown && shown.nodes;
  if (!N) return head;
  if (!N.scales) return `${head} · INERT on this build — ${N.depthsMm.length === 1 ? 'one node: a single leaf has nothing to taper between, and is the asked leaf' : 'no node leaves'}`;
  const fl = N.scales.filter((q) => q.floored);
  return `${head} · by node, top to bottom: ${N.scales.map((q) => `${(100 * q.scale).toFixed(0)}%`).join(' / ')}`
    + (fl.length ? ` · FLOORED on ${fl.length} node${fl.length === 1 ? '' : 's'} at ${(100 * fl[0].scale).toFixed(0)}%: a size reached its own slider's minimum, so that leaf stays the same SHAPE at the smallest it can be (told)` : '');
}
