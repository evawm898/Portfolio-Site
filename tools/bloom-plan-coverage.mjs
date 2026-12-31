/* ===================================================================
   bloom-plan-coverage.mjs — a MEASUREMENT TOOL, committed Sep 4, and SINCE
   SESSION 16 (Eva, Sep 4) WIRED INTO THE EXPORT GATE: its line prints on every
   row and its numbers are ASSERTED on the rows that declare `coverage` (the
   pinned incurve rows) — see coverageAssert() and the WIRED note below. Was
   "NOT YET a gate". Built during Phase A discovery to answer one question for Eva's
   dome-apex brief: at centerStyle NONE x CONTINUOUS, is the bare crown a
   PLACEMENT gap (nothing rooted near the axis) or a COVERAGE gap (something
   rooted there, pointed the wrong way)? It answered that (a dome-vs-tilt
   AIMING interaction — see docs/bloom-charter.md's crown-coverage entry) and
   is committed here because tools/shot-bloom-domelean.mjs's captions cite its
   numbers directly. WHETHER IT BECOMES A PERMANENT FLAG (bloom-crowding.mjs's
   own precedent: built ad hoc, then wired into both gates with a threshold)
   is a separate, open question — this file does not assert that ruling and
   is not wired into verify-bloom-export.mjs or verify-bloom-connectedness.mjs.

   WHAT IT MEASURES. Top-down orthographic, axis-centred, over the hub's own
   plan disc (radius = footRing()'s R0 = builtFull.hub.radius — unaffected by
   headRise, since the dome's rim sits at plan radius R0 by construction: J2's
   own containment argument). For every sample point inside that disc:
   covered iff the point lies in the plan projection of ANY PETAL'S SOLID MESH
   (foot rows and blade rows both — "the petal", not a re-derived silhouette).
   Reports:
     uncoveredFraction   share of the disc's area no petal's projection reaches
     baldCapRadius       the largest axis-centred disc that is ENTIRELY
                          uncovered — the closest any covered sample comes to
                          the axis
     innermostFootRadius the smallest ring.radius footRing() actually built,
                          read from the owner (Math.min over builtFull.rings),
                          never re-derived from layerSize/lambda
   THE DISCRIMINATOR (Eva's brief): baldCapRadius ~= innermostFootRadius means
   nothing is rooted in the gap (PLACEMENT); baldCapRadius >> innermostFootRadius
   would mean something IS rooted there but point outward (COVERAGE) — this
   tool cannot produce that second shape by construction (a petal's footprint
   always includes its own foot, which sits AT its ring radius), so the only
   way to see it here is baldCapRadius sitting close to R0 while
   innermostFootRadius sits much smaller: rooted petals exist deep in the
   ring but their BLADES never sweep back over the gap they are next to.

   READING footRing() / buildPetalInto() / buildHubInto() (and, until session 20, buildCenterInto()),
   NOT DUPLICATING THEM. Every geometric law (radius, azimuth, tilt, curl,
   the dome cap) is evaluated by the real exported functions with the real
   state; this file supplies only the SAME orchestration buildBloomInto()
   uses (copied from bloom-geometry.js's buildBloomInto, not re-derived), so
   that petals can be captured one at a time instead of pooled into one
   shared accumulator. That duplication of WIRING (not of LAW) is the
   tool's single biggest risk, so it is checked rather than trusted:
     R1  triangleCount(all per-petal accumulators) + triangleCount(hub-only +
         centre-only accumulator) === triangleCount(a normal whole-bloom
         build) — proves the petal-only capture is exactly the petals
         buildBloomInto would have emitted, no more, no fewer, on the
         fixed-topology invariant (every primitive is a fixed-topology grid,
         so a wrong PERMUTATION of which ring feeds which slot would not
         necessarily move this count — R3 below is what catches that).
     R2  the petal count captured here equals builtFull.petalsBuilt.
     R3  CONTINUOUS: every captured petal's mid/tip point is bit-identical to
         builtFull.petals[k] at the same index (same function, same inputs —
         an exact match is the expectation, not a tolerance).
         RINGED (RADIAL/SPIRAL/FAN): slot 0 of each layer is checked exactly
         against builtFull.petals[idx] the same way; every other slot in an
         UNSPLIT layer (slotRings[L] all one object, the collapse-guard
         doctrine) is checked by RIGID ROTATION about the axis against slot
         0 of its own layer (mathematically forced by the code structure —
         R/T/Z and the ring's own fields are the only inputs, azimuth is the
         only thing that varies slot to slot — so this is a real
         discriminating test, not a tautology). A SPLIT layer (zygomorphy /
         slot roles engaged) is OUT OF SCOPE for this throwaway tool and is a
         validity failure, never a silent wrong reading — none of the three
         Phase-A configs engage one.
     R4  the raster is CONVERGED: uncoveredFraction agrees within 1% and
         baldCapRadius within 2x the coarser cell between two grid pitches
         (the crowding instrument's R5 doctrine, ported).
   Any R-failure is fatal for the row (never a row result) exactly as
   bloom-crowding.mjs's R1-R5 are.

   WHAT THIS IS BLIND TO, on the same discipline as bloom-crowding.mjs's own
   header: it is a PLAN projection, so a petal that stacks material directly
   above another (two blades at different tilt occupying the same (x,y) but
   different z) reads as one covered cell, same as a viewer looking straight
   down would see; it says nothing about whether the coverage is CONTINUOUS
   sheet or two blade edges that merely graze in projection (a slicer-facing
   question, not this one); and centerStyle is deliberately never read here —
   coverage is a claim about petals, and the designed centre is a different
   producer entirely (the charter's junction/centre split, one level up).
   A raster is an approximation of an area; R4 is what says the approximation
   held for THIS reading, never assumed.
   AND R1 SEES THE ORCHESTRATION OF PARTS, NOT THE BUILDER (session 22, on
   the connectedness gate's free-end convention: a blindness is declared in
   the instrument's own header). The centre's accumulator calls the SAME
   buildStamenInto / buildStyleInto the owner calls, so a defect INSIDE a
   builder — a dropped pill, a hairline root, a missing lobe — moves both
   sides of R1 equally and R1 stays green (measured, session 21: M-JS3 and
   M-JS4 silent here, red on JS3 / JS4). What R1 CAN fail on is the
   orchestration: a part emitted twice and recorded once, the wrong count,
   the wrong layout, the SPHERE gate ignored (measured: M-R1 red at 13,440
   against 16,800). JS1-JS4 and JG1-JG4 in the STL gates carry the builder.

   WIRED (session 16). Crown closure on the incurve target is an EMERGENT
   property of curl 150 x tilt x domeLean landing every tip within 0.3-1.3 mm
   of the axis; it was never designed and has no margin, and a future session
   changing tilt, curl or domeLean re-opens it silently unless coverage is
   asserted on the pinned rows — which is what the export gate now does, on
   those rows only (0.0% uncovered, bald-cap <= 0.09 mm: the measured 0.08 mm
   plus one part in ten). A non-default curl bias or curl start opening the
   crown is DOCUMENTED BEHAVIOUR, not a gate failure: those controls move the
   tip, which is them working. A SPLIT WHORL (slot roles or per-petal roles
   engaged) is out of R3's scope and is reported as a LABELLED, LOUD SKIP —
   never INVALID, never silent (Eva's instruction); a row that asserts
   coverage and is skipped is a validity failure.

   RUN: node tools/bloom-plan-coverage.mjs           the three Phase-A configs
        node tools/bloom-plan-coverage.mjs --ascii   plus a same-run ASCII coverage
                                               map per config, for a fast own
                                               sanity check before comparing
                                               against the session-14 sheet
   =================================================================== */
import fs from 'node:fs';
import { flushAndExit } from './bloom-exit.mjs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serveRepo, launchPage, openBloom, applyConfig, fullStateDrift } from './bloom-harness.mjs';

const set = (o) => Object.entries(o).map(([id, value]) => ({ id, value: String(value) }));

/* THE THREE PHASE-A CONFIGS, plus the domed pair for mum/incurve — the exact
   parameter sets bloom-crowding.mjs's own CONFIGS array uses for MUM and the
   INCURVE target, so a reader can line this up against that tool's numbers
   directly rather than trusting a second transcription. */
export const CONFIGS = [
  ['SHIPPING DEFAULT', {}],
  ['MUM, flat', { placement: 'CONTINUOUS', petalCount: 40, layerCount: 3, spread: 0.6, petalLength: 60, petalWidth: 8, layerSize: 0.8, layerTilt: 11, sheetThickness: 0.6, footDelicacy: 0.25 }],
  ['MUM x head rise 0.50', { placement: 'CONTINUOUS', petalCount: 40, layerCount: 3, spread: 0.6, petalLength: 60, petalWidth: 8, layerSize: 0.8, layerTilt: 11, sheetThickness: 0.6, footDelicacy: 0.25, headRise: 0.5 }],
  ['INCURVE target, flat', { placement: 'CONTINUOUS', petalCount: 40, layerCount: 3, spread: 1.6, petalLength: 20, petalWidth: 8, layerSize: 0.9, petalTilt: 75, layerTilt: 5, petalSpineCurl: 150, sheetThickness: 0.6, footDelicacy: 0.25 }],
  ['INCURVE target x head rise 0.50', { placement: 'CONTINUOUS', petalCount: 40, layerCount: 3, spread: 1.6, petalLength: 20, petalWidth: 8, layerSize: 0.9, petalTilt: 75, layerTilt: 5, petalSpineCurl: 150, sheetThickness: 0.6, footDelicacy: 0.25, headRise: 0.5 }],
  /* THE ACTUAL COMPLAINT'S OWN COMBINATION — centerStyle is inert to this
     raster (see header), included anyway so nobody has to take that on
     faith: reported identical to its DISC twin below, by assertion. */
  ['INCURVE target x head rise 0.50 (the bare apex — every row is bare since session 20)', { placement: 'CONTINUOUS', petalCount: 40, layerCount: 3, spread: 1.6, petalLength: 20, petalWidth: 8, layerSize: 0.9, petalTilt: 75, layerTilt: 5, petalSpineCurl: 150, sheetThickness: 0.6, footDelicacy: 0.25, headRise: 0.5 }],
];

/* The whole measurement, done INSIDE the page: the raster runs over
   thousands of samples against per-petal triangle soups, and shipping that
   soup back to Node would be pure overhead when V8 in Chromium can just as
   well hold the loop. Returns a small summary object plus `bad` (validity
   failures) and, when `wantMask` is true, a compact coverage bitmap for the
   ASCII sanity view. */
export async function measure(page, { capability = null, wantMask = false } = {}) {
  return page.evaluate(async ({ capability, wantMask }) => {
    const mod = await import('/bloom-geometry.js');
    /* THE PAGE'S OWN SCOPES (the role retirement, Q3.4): a scoped row's petals
       carry per-layer / per-pair offsets, so the census builds — and re-emits —
       with the very record the page drew, through the file reader's own
       `scopesForBuild`. Null on every unscoped row. */
    const scopes = window.__bloomDesign ? (await import('/bloom-file.js')).scopesForBuild(window.__bloomDesign.scopes()) : null;
    const ui = window.__bloomUIState();
    const bad = [];

    /* (BONE v2, Nov 2: COARSE, never FULL — an export-mode accumulator builds
       BONE at full detail by default, whose allocator rebuilds the stream and
       whose count R1's parts cannot sum to; the coverage is about where the
       petals stand, which the detail does not move. Every accumulator here
       says so, so the parts and the whole agree on one detail.) */
    const accFull = new mod.MeshBuilder({ exportMode: true, boneDetail: 'coarse' });
    const builtFull = mod.buildBloomInto(accFull, ui, { below: null, capability, scopes });
    /* THE TEXTURE EDGE CAP (Oct 23): the whole build may have DERIVED a lattice
       edge coarser than the ruled 0.4 mm; every part re-emitted below must be
       latticed on that same edge, as buildBloomInto latticed it, or R1 sums a
       0.4 mm petal set against a 0.41 mm bloom. The edge is PINNED into the
       parts' capability (the same hook the corner tool uses) and the
       inflorescence's florets are built with it in force. */
    const edgeUsed = builtFull.texture && builtFull.texture.edgeCap && !builtFull.texture.edgeCap.pinned && builtFull.texture.edgeCap.usedMm !== builtFull.texture.edgeCap.askedMm ? builtFull.texture.edgeCap.usedMm : null;
    const capParts = edgeUsed ? { ...(capability || {}), textureEdgeMm: edgeUsed } : capability;
    const hub = builtFull.hub;

    const accHC = new mod.MeshBuilder({ exportMode: true, boneDetail: 'coarse' });
    const frHC = mod.footRing(ui, accHC, { scopes });
    mod.buildHubInto(accHC, ui, frHC.hub);
    /* THE ANDROECIUM (session 21) — a THIRD accumulator, counted in R1 and
       never rasterised: the anthers are not the petal canopy this raster is
       about, and a stamen over the disc must not read as crown closure. The
       orchestration is buildBloomInto's own, copied like the petal loop
       below; R1 is what checks the copy against the owner. */
    const accST = new mod.MeshBuilder({ exportMode: true, boneDetail: 'coarse' });
    if (frHC.androecium) {
      const A = frHC.androecium;
      mod.buildWhorlInto({ count: A.count, radius: (i) => A.stamens[i].radius, height: 0, sizeRamp: () => 1, angleRamp: () => 0, phase: 0,
        placement: A.layout === 'DISC' ? 'SPIRAL' : 'RADIAL', blade: (slot) => { mod.buildStamenInto(accST, A, A.stamens[slot.index], slot); } });
    }
    /* THE GYNOECIUM (session 22) — into the SAME accumulator: the centre's
       parts are counted in R1 together and rasterised never (a stigma over
       the disc is not crown closure either). */
    if (frHC.gynoecium) mod.buildStyleInto(accST, frHC.gynoecium);
    /* THE STEM (session 43) joins this third accumulator for R1's own reason:
       R1 counts the parts through an accumulator that EMITS, so it sees the
       ORCHESTRATION — a part emitted and not recorded, or recorded and emitted
       twice. A NEW part that emits and is absent here makes R1 fire at once,
       which is what it did the first time a stem was built, on this exact
       clause. The plan is asked of its ONE owner, never re-derived. */
    const stPlan = mod.stemPlan(ui, frHC.hub, accST);
    mod.buildStemInto(accST, stPlan);
    /* THE LEAVES (the leaf sessions) join the same third accumulator, for the
       reason the comment above already states: R1 counts the parts through an
       accumulator that EMITS, so a NEW part that emits and is absent here makes
       it fire at once. It did, on this exact clause, the first time a leaf was
       built — which is the second time this clause has caught a new part, after
       the stem. The plan is asked of its ONE owner and nothing is re-derived. */
    /* ON A RACEME THE LEAVES ARE THE PEDICELS' (the shared node, ruling 5),
       so the leaf plan is handed the inflorescence plan exactly as the
       builder hands it — asked of its one owner, before either emits. */
    /* a bent or hanging raceme is laid out against the built head, so its plan is the build's */
    const inPlan = builtFull.inflorescence && builtFull.inflorescence.posed ? builtFull.inflorescence : mod.inflorescencePlan(ui, stPlan, accST);
    const lfPlan = mod.leafPlan(ui, stPlan, accST, inPlan);
    if (lfPlan.present) {
      for (let i = 0; i < lfPlan.azimuths.length; i++) {
        if (lfPlan.nodeLengthsMm && !(lfPlan.nodeLengthsMm[i] > 0)) continue;   // the cap left no blade (the plan says so)
        for (const az of lfPlan.azimuths[i]) mod.buildLeafInto(accST, lfPlan, ui, i, az, capParts);
      }
    }
    /* THE INFLORESCENCE joins the same third accumulator, and this is the
       THIRD new part R1 has caught: it fired on this exact clause the first
       time a stem was built, again the first time a leaf was, and again here
       the first time a floret was — the clause's own comment predicting it
       each time. The plan is asked of its ONE owner and the florets are
       placed by the ONE builder; nothing here re-derives a transform.

       NOTE WHAT THIS DOES *NOT* DO: the florets are counted, never
       rasterised. Crown closure is a property of the HEAD's own petals over
       the head's own disc, and a floret 20 mm out on a pedicel is no more
       "covering the crown" than a stamen over the centre is. */
    mod.withTextureEdgeInForce(edgeUsed, () => mod.buildInflorescenceInto(accST, ui, inPlan));

    const fr = mod.footRing(ui, accFull, { scopes });
    /* THE SPHERE IS A LABELLED, LOUD SKIP (session 18, Eva's hard
       requirement). A plan raster cannot read a sphere AT ALL: the far
       hemisphere projects into the same disc from below, so a top-down pass
       would report the face pole covered by petals that are on the other
       side of the ball — a FALSE CLEAN, which is the specific failure not to
       discover three sessions from now. The replacement is a SOLID-ANGLE
       raster from the sphere's centre — tools/bloom-solid-angle-coverage.mjs
       (session 19), a sibling of this file, NOT WIRED into any gate until
       Eva rules which rows pin it. The export gate FAILS THE RUN if a SPHERE row ever emits
       a plan-coverage number; `sphere: true` travels with the skip so that
       clause can be made against this tool's own answer as well as the
       app's. Decided BEFORE the split-whorl skip and before a petal is
       built, from the owner's own flag. */
    /* (decided BEFORE the sphere's skip: a headless umbel has no sphere either)
       AN UMBEL WITH ITS HEAD OFF — a LABELLED, LOUD SKIP: there is no head, so
       there is no crown to cover; the florets are counted, never rasterised. */
    if (builtFull.hubBuilt && builtFull.hubBuilt.absent) return { bad, r: null, skipped: 'UMBEL, HEAD OFF: there is no head and so no crown to cover — the florets are UM0-UM4\'s and ID\'s' };
    if (fr.sphereMode) return { bad, r: null, sphere: true, skipped: 'FULL SPHERE (hubShape SPHERE): a plan raster cannot read a sphere — the far hemisphere projects into the same disc from below and would read as a false clean; the solid-angle instrument is tools/bloom-solid-angle-coverage.mjs (session 19), NOT WIRED pending Eva\'s ruling on which rows pin it' };
    /* THE LABELLED SKIP (session 16): a split whorl is out of R3's scope —
       reported as such, loudly, before a petal is built. */
    /* THE TUBE (corolla fusion) — a LABELLED, LOUD SKIP, the split whorl's
       shape: this census re-emits each petal FREE through buildPetalInto, and
       a fused whorl's petals are reshaped by the ring's hook and the ring is a
       part of its own, so R1 would compare a FREE re-emission against a fused
       bloom. The tube's own instrument is tools/verify-bloom-tube.mjs
       (TU0-TU6). */
    if (builtFull.tube && builtFull.tube.active) return { bad, r: null, skipped: 'TUBE: a fused whorl — this raster re-emits each petal FREE and cannot rebuild the petals the ring reshapes; the fusion is tools/verify-bloom-tube.mjs\'s (TU0-TU6) — RECORDED, NOT BUILT' };
    const petalAccs = [], petalSites = [];
    let petalsBuilt = 0;
    /* THE SIZE FIELD (organic variance, build 1), asked of its one owner and
       handed to every petal whorl below exactly as buildBloomInto hands it —
       this census EMITS the petals a second time, so a whorl walked without
       the field would re-emit every slot at its descriptor's size and R3
       would fire on the first varied row (it did). Null at amount 0, where
       every call below is the expression it was. */
    const sizeField = mod.sizeVarianceField(ui, fr);
    /* BUILD 2: the FORM field, for the same reason — this census re-emits the
       petals, so a walk without it re-emits every slot at its ring's form. */
    const formField = mod.formVarianceField(ui, fr);
    /* BUILD 3: the SPACING field — it moves WHERE each slot stands, so a walk
       without it re-emits every petal at its nominal azimuth. */
    const spacingField = mod.spacingVarianceField(ui, fr);
    const rot = (p, dth) => { const c = Math.cos(dth), s = Math.sin(dth); return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]]; };
    const near = (a, b, tol) => Math.abs(a[0] - b[0]) <= tol && Math.abs(a[1] - b[1]) <= tol && Math.abs(a[2] - b[2]) <= tol;

    if (fr.continuousMode) {
      mod.buildWhorlInto({
        count: fr.rings.length,
        radius: (i) => fr.rings[i].radius,
        height: 0,
        sizeRamp: (i) => fr.rings[i].scale,
        angleRamp: (i) => fr.rings[i].tiltExtra,
        phase: fr.rings[0].phase,
        placement: ui.placement,
        sizeField, formField, spacingField,
        blade: (slot) => {
          petalsBuilt++;
          const acc = new mod.MeshBuilder({ exportMode: true, captureLamina: !!fr.sepals, boneDetail: 'coarse' });
          if (scopes) { const turn = Math.floor(fr.rings[slot.index].lambda); slot.scopeTerm = mod.scopeOffsetsFor(scopes, { layer: turn, slot: slot.index - turn * fr.slotCount, n: fr.slotCount, state: ui }); }
          const p = mod.buildPetalInto(acc, ui, fr.rings[slot.index], slot, capParts);
          petalAccs.push(acc); petalSites.push({ p, ring: fr.rings[slot.index], slot, cap: capParts });
          const ref = builtFull.petals[slot.index];
          if (!ref || !near(ref.mid, p.mid, 0) || !near(ref.tip, p.tip, 0)) {
            bad.push(`coverage R3: continuous slot ${slot.index}'s captured petal does not bit-match builtFull.petals[${slot.index}]`);
          }
        },
      });
    } else {
      for (let L = 0; L < fr.layerCount; L++) {
        const slotsFor = fr.slotRings[L];
        const ring = slotsFor[0];
        const unsplit = slotsFor.every((d) => d === ring);
        let slot0Mid = null, slot0Tip = null, az0 = null;
        const ROT_TOL = 1e-7; // trig round-trip, not an exact-bit claim like R3's slot-0 check
        mod.buildWhorlInto({
          count: ring.ownCount ? ring.ownCount.built : fr.slotCount,   // a layer's OWN petal count (Nov 8)
          radius: ring.radius,
          height: 0,
          sizeRamp: () => ring.scale,
          angleRamp: () => ring.tiltExtra,
          phase: ring.phase,
          placement: ui.placement,
          fan: fr.fan,
          sizeField, formField, spacingField,
          blade: (slot) => {
            petalsBuilt++;
            const d = slotsFor[slot.index];
            const acc = new mod.MeshBuilder({ exportMode: true, captureLamina: !!fr.sepals, boneDetail: 'coarse' });
            if (scopes) slot.scopeTerm = mod.scopeOffsetsFor(scopes, { layer: d.lambda, slot: slot.index, n: d.ownCount ? d.ownCount.built : fr.slotCount, state: ui });
            if (mod.fanSlotMirrored(slot.index, fr.slotCount, ui)) slot.fanMirrored = true;
            const p = mod.buildPetalInto(acc, ui, d, slot, capParts);
            petalAccs.push(acc); petalSites.push({ p, ring: d, slot, cap: capParts });
            if (!unsplit) {
              bad.push(`coverage R3: layer ${L} slot ${slot.index} sits in a SPLIT whorl (zygomorphy/slot roles engaged) — out of scope for this tool (RECORDED, NOT BUILT: see the header), refusing rather than guessing`);
              return;
            }
            if (slot.index === 0) {
              slot0Mid = p.mid; slot0Tip = p.tip; az0 = slot.azimuth;
              const idx = fr.rings.indexOf(d);
              const ref = builtFull.petals[idx];
              if (!ref || !near(ref.mid, p.mid, 0) || !near(ref.tip, p.tip, 0)) {
                bad.push(`coverage R3: layer ${L} slot 0's captured petal does not bit-match builtFull.petals[${idx}]`);
              }
            } else if (sizeField || formField || scopes || (Number(ui.buckleAmp) > 0 && (builtFull.petalsAll || []).some((q) => q && q.spine && q.spine.bendClamped))) {
              /* (spine-cup-fold) THE FOLD LIMIT reads the slot's OWN section, and a
                 buckle's phase is per slot (slotIndex x GOLDEN_ANGLE) — so on a
                 buckled whorl whose spine meets the limit each slot's spine is its
                 own (a slot the limit leaves alone differs from a held slot 0 too),
                 and the rigid rotation below is not a consequence of the code
                 any more: the bit-match against the builder's record is asked
                 instead, the stronger claim. */
              /* UNDER THE SIZE FIELD a slot is NOT slot 0 rotated — its blade
                 is its own size — so the rotation identity below cannot hold and
                 the stronger claim is made instead: this slot's captured petal
                 bit-matches the BUILDER's own record for it (`petalsAll`, in
                 emission order, which this walk reproduces). */
              const ref = builtFull.petalsAll[petalsBuilt - 1];
              if (!ref || !near(ref.mid, p.mid, 0) || !near(ref.tip, p.tip, 0)) {
                bad.push(`coverage R3: layer ${L} slot ${slot.index}'s captured petal does not bit-match builtFull.petalsAll[${petalsBuilt - 1}] (under the size field every slot is its own size)`);
              }
            } else {
              /* RIGID ROTATION about the axis is a mathematical CONSEQUENCE of
                 the code (R/T/Z and the ring's own fields are the only inputs;
                 azimuth is the only thing that varies slot to slot within an
                 unsplit layer) — so disagreeing here means this tool passed
                 the wrong ring/slot pairing, not that the geometry is exotic. */
              const dth = slot.azimuth - az0;
              const wantMid = rot(slot0Mid, dth), wantTip = rot(slot0Tip, dth);
              if (!near(wantMid, p.mid, ROT_TOL) || !near(wantTip, p.tip, ROT_TOL)) {
                bad.push(`coverage R3: layer ${L} slot ${slot.index} does not sit at slot 0 rigidly rotated by ${((dth * 180) / Math.PI).toFixed(3)} deg (mid wanted ${wantMid.map((v) => v.toFixed(6))}, got ${p.mid.map((v) => v.toFixed(6))})`);
              }
            }
          },
        });
      }
    }

    /* R1 */
    /* THE SEPALS (sepals, part 1) join the third accumulator for R1's own
       reason — a NEW part that emits and is absent here makes R1 fire at once
       (the stem and the leaves both did). Built exactly as buildBloomInto builds
       them, against the petal sites this loop just kept, so the angle limit is
       drawn against the same laminae; the plan is asked of its one owner. */
    if (fr.sepals) mod.buildSepalsInto(accST, ui, fr, petalSites, stPlan, capParts);

    const petalTris = petalAccs.reduce((s, a) => s + a.triangleCount, 0);
    /* THE ORGANS' LATTICE (texture T5): the hub and the stem re-emitted here
       are the SHIPPED parts; the whole build refined each on its own lattice,
       and the record says by how many triangles — counted in, never hidden */
    /* a FLORET's organs ('floret hub', ruling 5) are relieved in the parent's pass and recorded there, but their lattice is emitted inside the floret build the inflorescence appends, which the centre-only capture already counts */
    const t5Extra = Object.entries((builtFull.texture && builtFull.texture.organs) || {}).reduce((n, [k, r]) => n + (k.startsWith('floret ') ? 0 : r.organ ? r.organ.refinedTris - r.organ.shippedTris : r.rod ? r.rod.refinedTris - r.rod.shippedTris : 0), 0);
    /* (BONE latticing a rod — a petiole, a stamen at a high curvature threshold — adds its own refined triangles, read off the rod's record beside the organs') */
    if (petalTris + accHC.triangleCount + accST.triangleCount + t5Extra !== accFull.triangleCount) {
      bad.push(`coverage R1: petals-only (${petalTris}) + hub-only (${accHC.triangleCount}) + centre-only (stamens, style, stem and leaves: ${accST.triangleCount}) + the organs' lattice (${t5Extra}) tris = ${petalTris + accHC.triangleCount + accST.triangleCount + t5Extra}, but a normal whole-bloom build has ${accFull.triangleCount} — the petal capture is not exactly buildBloomInto's own petals`);
    }
    /* R2 */
    if (petalsBuilt !== builtFull.petalsBuilt) {
      bad.push(`coverage R2: captured ${petalsBuilt} petals but builtFull.petalsBuilt is ${builtFull.petalsBuilt}`);
    }

    /* Per-petal 2D bbox, for pruning the raster's point-in-triangle tests. */
    const petals = petalAccs.map((acc) => {
      const P = acc.positions;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (let i = 0; i < P.length; i += 3) {
        const x = P[i], y = P[i + 1];
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
      return { P, minX, maxX, minY, maxY };
    });

    const sign = (px, py, ax, ay, bx, by) => (px - bx) * (ay - by) - (ax - bx) * (py - by);
    const inTri = (px, py, ax, ay, bx, by, cx, cy) => {
      const d1 = sign(px, py, ax, ay, bx, by), d2 = sign(px, py, bx, by, cx, cy), d3 = sign(px, py, cx, cy, ax, ay);
      const neg = d1 < 0 || d2 < 0 || d3 < 0, pos = d1 > 0 || d2 > 0 || d3 > 0;
      return !(neg && pos);
    };
    const covered = (x, y) => {
      for (const pet of petals) {
        if (x < pet.minX || x > pet.maxX || y < pet.minY || y > pet.maxY) continue;
        const P = pet.P;
        for (let i = 0; i < P.length; i += 9) {
          if (inTri(x, y, P[i], P[i + 1], P[i + 3], P[i + 4], P[i + 6], P[i + 7])) return true;
        }
      }
      return false;
    };

    const R0 = hub.radius;
    const raster = (n) => {
      const cell = (2 * R0) / n;
      let total = 0, unc = 0, baldR = R0;
      const mask = wantMask ? [] : null;
      for (let i = 0; i < n; i++) {
        const x = -R0 + (i + 0.5) * cell;
        const maskRow = wantMask ? [] : null;
        for (let j = 0; j < n; j++) {
          const y = -R0 + (j + 0.5) * cell;
          const r = Math.hypot(x, y);
          if (r > R0) { if (wantMask) maskRow.push(-1); continue; }
          total++;
          const c = covered(x, y);
          if (!c) unc++; else if (r < baldR) baldR = r;
          if (wantMask) maskRow.push(c ? 1 : 0);
        }
        if (wantMask) mask.push(maskRow);
      }
      return { total, unc, uncoveredFraction: total ? unc / total : 1, baldCapRadius: unc === total ? R0 : baldR, cell, mask };
    };

    /* R4 — CONVERGED, refining before refusing (session 16): the first full
       matrix run refused six rows at 220 x 220 — the spread-6 plates (a 53 mm
       hub, 0.24 mm cells, 1.4% apart) and the coincidence corner — where the
       cell is coarse against the petal edges. The lattice is doubled up to
       twice, and R4 refuses only a reading that still does not converge; a
       validity check loosened to pass is a log line. */
    let fine = raster(220), coarse = raster(110), n = 220;
    while (Math.abs(fine.uncoveredFraction - coarse.uncoveredFraction) > 0.01 && n < 880) { n *= 2; coarse = fine; fine = raster(n); }
    if (Math.abs(fine.uncoveredFraction - coarse.uncoveredFraction) > 0.01) {
      bad.push(`coverage R4: uncoveredFraction reads ${fine.uncoveredFraction.toFixed(4)} at cell ${fine.cell.toFixed(4)} mm and ${coarse.uncoveredFraction.toFixed(4)} at ${coarse.cell.toFixed(4)} mm — more than 1% apart`);
    }
    if (Math.abs(fine.baldCapRadius - coarse.baldCapRadius) > 2 * coarse.cell) {
      bad.push(`coverage R4: baldCapRadius reads ${fine.baldCapRadius.toFixed(4)} mm at cell ${fine.cell.toFixed(4)} mm and ${coarse.baldCapRadius.toFixed(4)} mm at ${coarse.cell.toFixed(4)} mm — more than twice the coarser cell apart`);
    }

    /* innermost = the OWNER's own deepest descriptor — read, not re-derived.
       Reported with enough of its own fields (radius/overhang/arc/slope) that
       a FOOT-STUB-ONLY reference reach can be computed analytically outside
       this function: the flat/domed inner edge of just the innermost ring's
       foot rectangle, with NO blade curl contribution at all. That isolates
       "the junction's own inward stub reaches here regardless of curl" from
       "curl swept material further in than that" — the shipping default's
       nonzero overhang does the former with petalSpineCurl at its identity,
       so bald-cap-radius alone conflates the two if not separated. */
    let innermost = builtFull.rings[0];
    for (const rr of builtFull.rings) if (rr.radius < innermost.radius) innermost = rr;

    return {
      bad,
      r: {
        n: petalsBuilt,
        R0,
        uncoveredFraction: fine.uncoveredFraction,
        baldCapRadius: fine.baldCapRadius,
        coarseBaldCapRadius: coarse.baldCapRadius,
        innermostFootRadius: innermost.radius,
        innermost: { radius: innermost.radius, overhang: innermost.overhang, arc: innermost.arc, slope: innermost.slope },
        ratio: innermost.radius > 0 ? fine.baldCapRadius / innermost.radius : null,
        dome: hub.dome ? { rise: hub.dome.rise, riseBuilt: hub.dome.riseBuilt, Rd: hub.dome.Rd, clamped: hub.dome.clamped } : null,
        cell: fine.cell,
        refinedTo: n,
        mask: wantMask ? fine.mask : null,
      },
    };
  }, { capability, wantMask });
}

/* THE FOOT-STUB-ONLY REFERENCE — analytical, from the owner's own innermost-
   ring fields, computed OUTSIDE the page since it is arithmetic on numbers
   footRing() already reported, not a new geometric law. Answers: how far in
   would coverage reach if NOTHING but the innermost ring's flat/domed foot
   RECTANGLE existed — zero blade, zero curl? Comparing the MEASURED
   bald-cap-radius against this isolates "the junction's own inward overhang
   did this" (measured ~= reference) from "curl swept material further in
   than the foot alone ever would" (measured well under the reference). */
export function footStubInnerReach(r) {
  const { radius, overhang, arc, slope } = r.innermost;
  if (r.dome) {
    const innerArc = arc - overhang;
    if (innerArc <= 0) return 0; // the foot alone already crosses the apex
    return r.dome.Rd * Math.sin(innerArc / r.dome.Rd);
  }
  return Math.max(0, radius - overhang);
}

/* THE ASSERTION, on rows that declare `coverage: { maxUncovered, maxBald }`
   — ONE owner of what "the crown stayed closed" means in numbers. */
export function coverageAssert(r, want) {
  const bad = [];
  if (!(r.uncoveredFraction <= want.maxUncovered)) bad.push(`COVERAGE: ${(r.uncoveredFraction * 100).toFixed(2)}% of the hub disc is uncovered, this row allows ${(want.maxUncovered * 100).toFixed(2)}% — the crown re-opened (tilt, curl or domeLean moved; crown closure is emergent and has no margin)`);
  if (!(r.baldCapRadius <= want.maxBald)) bad.push(`COVERAGE: the bald-cap radius is ${r.baldCapRadius.toFixed(3)} mm, this row allows ${want.maxBald.toFixed(3)} mm — the crown re-opened`);
  return bad;
}

export function coverageLine(r) {
  const stub = footStubInnerReach(r);
  const bladeReach = stub - r.baldCapRadius; // how much FURTHER IN curl/tilt reached, past the bare foot stub
  return `feet/petals ${r.n} · hub R0 ${r.R0.toFixed(2)} mm · UNCOVERED ${(r.uncoveredFraction * 100).toFixed(1)}% of disc`
    + ` · bald-cap radius ${r.baldCapRadius.toFixed(2)} mm (coarse check ${r.coarseBaldCapRadius.toFixed(2)} mm)`
    + ` · innermost foot radius ${r.innermostFootRadius.toFixed(2)} mm · ratio ${r.ratio == null ? 'n/a' : r.ratio.toFixed(2)}`
    + ` · foot-stub-only reach ${stub.toFixed(2)} mm · blade/curl closed ${bladeReach.toFixed(2)} mm further`
    + (r.dome ? ` · DOME rise ${r.dome.riseBuilt.toFixed(2)}${r.dome.clamped ? ' (CLAMPED)' : ''}` : '')
    + `  [${r.ratio != null && r.ratio >= 0.85 ? 'PLACEMENT gap (bald cap ~= innermost foot; little/no blade contribution)' : bladeReach > 0.5 ? 'BLADE/CURL ALREADY CLOSING MOST OF IT (bald cap well under the foot stub reference)' : 'COVERAGE gap (bald cap at or past the innermost foot; blades point outward)'}]`;
}

function asciiMask(mask) {
  const n = mask.length;
  const step = Math.max(1, Math.round(n / 64));
  const lines = [];
  for (let i = 0; i < n; i += step) {
    let line = '';
    for (let j = 0; j < n; j += step) {
      const v = mask[i][j];
      line += v < 0 ? ' ' : v ? '#' : '.';
    }
    lines.push(line);
  }
  return lines.join('\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const wantMask = process.argv.includes('--ascii');
  const onlyArg = process.argv.find((a) => a.startsWith('--only='));
  const configs = onlyArg ? CONFIGS.slice(0, Number(onlyArg.split('=')[1])) : CONFIGS;
  const { server, port } = await serveRepo();
  const { browser, page } = await launchPage();
  const validity = [];
  console.log('bloom plan coverage — a measurement tool, not yet a gate.\n');
  for (const [label, cfg] of configs) {
    await openBloom(page, port);
    const bad0 = await applyConfig(page, set(cfg));
    if (bad0.length) { validity.push(`${label}: ${bad0.join('; ')}`); continue; }
    const drift = await fullStateDrift(page, set(cfg));
    if (drift.length) { validity.push(`${label}: ${drift.join('; ')}`); continue; }
    const { bad, r, skipped } = await measure(page, { wantMask });
    if (bad.length) { validity.push(`${label}: ${bad.join('; ')}`); continue; }
    if (skipped) { console.log(`  ${label}\n    COVERAGE: SKIPPED — ${skipped}`); continue; }
    console.log(`  ${label}\n    ${coverageLine(r)}`);
    if (wantMask && r.mask) console.log(asciiMask(r.mask).split('\n').map((l) => '    ' + l).join('\n') + '\n');
  }
  await browser.close(); server.close();
  if (validity.length) {
    console.error(`\nHARNESS INVALID — ${validity.length} validity assertion(s) failed:`);
    for (const v of validity) console.error(`  - ${v}`);
    await flushAndExit(1);
  }
}
