"""
Core computer-vision algorithm for estimating knitted-textile gauge
(wale spacing / course spacing) from a photograph, using classical
image-processing techniques only — no AI/ML models.

--- What a "gauge" measurement actually is ---------------------------

A WALE is a vertical column of complete, intermeshed knit loops. A
COURSE is a horizontal row of complete loops. Gauge is the repeat
distance from one COMPLETE loop to the next complete loop — never the
distance between a loop's two legs, one yarn edge and its own opposite
edge, or any other sub-feature of a single loop. Getting this wrong
doesn't just shift the number; it can lock onto a harmonic (typically
half the true repeat, since a V-shaped face-knit loop has two visually
prominent legs per loop) and produce a self-consistent but structurally
wrong result.

AXIS SEMANTICS (do not let this silently flip): wales are vertical
columns, but wales-per-inch comes from the HORIZONTAL center-to-center
spacing between adjacent columns. Courses are horizontal rows, but
courses-per-inch comes from the VERTICAL center-to-center spacing
between adjacent rows. See `_direction_for` below — orientation only
decides which image axis (x or y) plays which structural role; it never
changes which physical quantity (wale spacing vs. course spacing) is
being measured.

--- Pipeline ------------------------------------------------------------

  1. Crop the user-selected region of interest (ROI).
  2. Grayscale + local contrast normalization (CLAHE).
  3. Signed directional Sobel gradients (gx, gy) — signed, not
     magnitude, to avoid a frequency-doubling artifact on regular
     texture (see the comment on `_enhance_texture`).
  4. Per direction (horizontal / vertical): collapse the relevant
     gradient to a 1D projection signal and estimate a *coarse* period
     via autocorrelation. This alone is exactly the kind of measurement
     that can lock onto a loop's leg-to-leg spacing (a harmonic) instead
     of the true loop-to-loop repeat — it has no notion of "loop" at
     all, only "some periodic edge pattern."
  5. Independently, detect approximate 2D loop-CENTER points (local
     brightness maxima at the loop scale) across the whole ROI. Unlike
     the 1D projection, a genuine loop center should appear once per
     complete loop, not twice, so nearest-neighbor spacing between
     these centers is direct (harmonic-free, modulo detection noise)
     evidence for the true repeat.
  6. Reconcile: compare the coarse autocorrelation period against 0.5x/
     1x/2x candidates, and pick whichever one the loop-center evidence
     actually supports, rather than trusting the strongest
     autocorrelation peak blindly. Every candidate considered and the
     reason for the final choice are reported for diagnostics.
  7. Cross-check with loop density (2D, whole-ROI): the loop-center
     detection scale in step 5 is itself seeded from the coarse
     autocorrelation period, so on real photos it can inherit the very
     harmonic bias it's supposed to catch — both "independent" signals
     agree on the same wrong (typically too-fine) period. Loop DENSITY
     is a separate, harder-to-fool invariant: N genuine loop centers
     spread across an ROI of area A should occupy roughly N x
     (wale_pitch x course_pitch) of that area, one repeat cell per
     loop. If the reconciled wale/course pitches imply a cell far
     smaller than that, one axis is very likely still locked onto a
     sub-loop harmonic, and we look at whether that axis's OWN
     already-computed 0.5x/1x/2x candidates contain a value that
     resolves the mismatch — never an invented multiplier.
  8. Wale axis only, one further structural check ("fold-consistency"):
     stack the wale-direction signal into consecutive chunks at each
     candidate period and measure how similar those chunks are to each
     other. A genuine complete-loop repeat reproduces nearly the same
     waveform shape every period, so its chunks correlate strongly. A
     period that instead isolates one leg of a V-shaped loop misaligns —
     consecutive "repeats" at that spacing are actually the alternating
     LEFT and RIGHT legs of the true loop (structurally different, often
     opposite gradient polarity) — so they correlate poorly with each
     other, even though plain autocorrelation can show just as strong a
     peak there (autocorrelation only measures energy at a lag, not
     whether the repeated unit is the same shape each time). This is
     scoped to the wale axis only — see `analyze_gauge` — since it's the
     axis a face-knit V-shape's bilateral leg symmetry specifically
     confuses; course-row periodicity doesn't have that failure mode and
     is deliberately left untouched by it.
  9. Final overlay/position marks come from clustering the loop-center
     points at the reconciled period when there's enough of that
     evidence; otherwise fall back to peak-picking on the 1D signal
     (as before, just tuned to the reconciled period).
  10. A confidence score blends autocorrelation strength, spacing
      consistency, peak count, and whether structural (loop-center and/or
      density) evidence was available to validate the choice.

This module deliberately never invents a result: if the signal is too
weak, too short, or too noisy to support a periodicity estimate, the
corresponding AxisResult comes back with spacing_px=None and
confidence=0.0, with a human-readable reason. This is a heuristic V0.2
improvement, not full loop segmentation — it's meant to be checked
against real ground truth (see the Verify Measurement feature) and
tuned further from there, not treated as definitively solved.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field, replace
from typing import Callable, Dict, List, Literal, Optional, Tuple, Sequence

import cv2
import numpy as np
from scipy.ndimage import center_of_mass, label, map_coordinates, maximum_filter, uniform_filter1d
from scipy.ndimage import sum as ndimage_sum
from scipy.signal import correlate, detrend, find_peaks

Structure = Literal["jersey", "unknown"]

Orientation = Literal["vertical", "horizontal"]
Direction = Literal["horizontal", "vertical"]  # which image axis a quantity is measured along

# Identifies which revision of this algorithm produced a given result.
# Bump this whenever the pipeline logic below changes meaningfully (new
# enhancement step, different peak-detection tuning, etc). Stored on every
# saved ground-truth correction record so later analysis can tell which
# algorithm version a given prediction came from — e.g. to check whether a
# tuning change actually reduced systematic error, not just re-labeled it.
ALGORITHM_VERSION = "cv-v0.3"

# --- Tunable constants -------------------------------------------------

MIN_ROI_DIM_PX = 40          # smallest ROI edge we'll attempt to analyze
MIN_PEAKS_FOR_GOOD_CONFIDENCE = 3
MIN_PLAUSIBLE_SPACING_PX = 3.0   # ignore periodicities finer than this (likely noise)
# How far the mean of actually-detected peak gaps is allowed to drift from
# the already-evidence-selected candidate period before we stop trusting
# it as a sub-pixel refinement (see _refine_spacing_from_positions). Real
# (non-synthetic) photos can have `_detect_peaks` miss or double a peak
# here and there -- each miss silently inflates the gap on either side of
# it toward a harmonic of the true period. On a clean signal the detected
# gaps naturally cluster tightly around the candidate period already, so
# this tolerance only ever discards refinements that look like exactly
# that failure, never ordinary sub-pixel jitter. log(1.20) =~ 0.18.
SPACING_REFINEMENT_MAX_LOG_DEVIATION = 0.18
# A double-lag autocorrelation peak at >= this fraction of the seed peak's
# height counts as a near-tie worth resolving with 2D template evidence
# (the ASCENT in _prefer_fundamental_seed; the DESCENT used this too until
# the sub-repeat test replaced it with SEED_HALF_MIN_STRENGTH_RATIO below).
# Calibrated before commit: genuine ties measured >= 0.969 (including the
# leg-harmonic trap, which is why strength alone can NOT decide the
# winner), legitimate non-ties <= 0.64 (garter ridge pairs) and <= 0.47
# (clean sub-features).
AUTOCORR_SUBHARMONIC_PREFERENCE = 0.95
# Template-walk acceptance for switching the seed to its half-lag: must
# exceed _template_match_consistency_score's 0.5 "couldn't measure"
# neutral, so the switch only ever happens on POSITIVE 2D evidence.
# Measured: genuine repeats 0.66-0.70, leg half-periods 0.0.
SEED_HALF_TEMPLATE_MIN = 0.55
# Ascending (seed -> its double) additionally requires the seed's OWN
# template walk to fail outright -- genuine negative evidence that the
# seed is a false repeat (crisp leg lattices measured 0.0), far below
# the 0.5 "couldn't measure" neutral. See _prefer_fundamental_seed.
SEED_ASCEND_TEMPLATE_FAIL_MAX = 0.05
# Descending (seed -> its half) is the SUB-REPEAT test (see
# _subrepeat_walk_score): the seed is a doubled period whenever its
# half-lag is itself a genuine repeat by 2D evidence. The half-lag must
# first be a real autocorrelation peak at >= this fraction of the seed's
# own -- a pre-filter that keeps sub-features out of the template check,
# NOT the decider (strength alone cannot separate a doubled row period
# from a leg lattice; the walk does). Measured on the course axis at
# native scale, pinned ROIs: the two doubled seeds sit at 0.92
# (knit_sample_05, T 50px vs 2T 100px) and 0.82-0.90 (knit_sample_08, T
# 48-51px vs 2T 102-105px, rotated/unrotated signal); the genuine
# near-tie the old 0.95 gate was built for is 0.96 (jersey). Below it:
# garter's legitimate ridge-pair double (half-peak ratios 0.52-0.64) and
# clean sub-features (<= 0.47) from the original calibration, and every
# 1x course signal whose half-lag is anti-correlated (no peak at all:
# teal, knit 01/06/09 all read ac <= -0.15 at T/2). 0.75 sits between
# the two populations.
SEED_HALF_MIN_STRENGTH_RATIO = 0.75
# The sub-repeat walk uses a band this many candidate periods wide along
# the orthogonal axis, instead of TEMPLATE_MATCH_HEIGHT_FRACTION's 1.6.
# A course-row template 1.6 course pitches wide spans barely one wale,
# and on knit_sample_05 the adjacent-row correlation of such a patch
# measured 0.24-0.31 -- just under the 0.35 match floor, so the walk at
# the TRUE row pitch failed outright (0.0) while the doubled pitch
# walked at 0.71. Widening the band to 3-8 pitches lifted the true-pitch
# walk to 0.67-0.70 on every fixture with a recorded course truth
# (jersey, teal, knit 05/06/08/09), and the crisp leg lattices a rotated
# course axis sees (jersey, knit 01/05/08/09) still fail at 0.00 at
# every width. 4.0 is the middle of the measured-good range.
SUBREPEAT_TEMPLATE_HEIGHT_FRACTION = 4.0
SMOOTHING_WINDOW_PX = 3          # 1D smoothing window applied to projection signals
# THE WORKING SCALE, one owner for the proposer and the per-area analysis.
# Every fixed-PIXEL quantity in this module (the 3 px smoother and its 3x3
# Gaussian / Sobel kernels, MIN_PLAUSIBLE_SPACING_PX = 3, the loop-center
# detector's 3 px minimum separation and 0.8 px DoG sigma floor,
# MIN_PHASE_PATCH_PX = 3, TEMPLATE_MATCH_MIN_PERIOD_PX = 4, the metamorphic
# sweep's 8 px-per-period floor under which the T/2 leg lattice sits within
# a pixel of the plausibility floor) is a length tuned on ~170-350 px/in
# photos. A photo finer than this is analysed on an INTER_AREA copy at this
# scale (never coarser: a coarser photo is analysed as it is -- there is
# nothing finer to recover and an upscale manufactures nothing). Why a FIXED
# px/in rather than a per-stitch rule: the stitch pitch is the quantity under
# measurement, so a scale derived from it would be a second (pilot)
# measurement feeding the first; the calibration every request already
# carries is independent of the fabric. Why 180: the finest plausible stitch
# (PLAUSIBLE_ABSOLUTE_WALES_PER_INCH_MAX, 20/in) is 9 px here, above the 8 px
# floor; the coarsest real fixture the detector is proven on reads 166 px/in
# and the synthetic fixtures 180, so the working copy sits inside the span
# the constants were tuned over; the proposer already chooses its windows on
# this copy (ROI_PROPOSAL_WORKING_PX_PER_INCH), so an area is analysed on
# the very texture it was judged analysable on. Do not move it to rescue a
# reading (README, "Analysis at one working resolution").
WORKING_PX_PER_INCH = 180.0
CLAHE_CLIP_LIMIT = 2.0
CLAHE_TILE_GRID = (8, 8)
MIN_LOOP_CENTERS_FOR_EVIDENCE = 4    # below this, loop-center evidence is too thin to trust
MAX_LOOP_CENTERS = 2000              # cap for pairwise-distance cost and response payload size
HARMONIC_MATCH_LOG_TOLERANCE = 0.35  # ~1.4x wiggle room when matching a candidate to loop-center pitch
MIN_CENTER_CONSISTENCY = 0.5         # min (1 - CV) of nearest-neighbor spacings to trust loop-center pitch
DENSITY_MISMATCH_LOG_THRESHOLD = 0.35  # ~1.4x wiggle room before wale*course cell area vs. loop density counts as a real conflict
FOLD_CONSISTENCY_MIN_TRUST = 0.55    # a candidate must reach at least this to count as "a genuine repeat"
FOLD_CONSISTENCY_MARGIN = 0.15       # ...and beat the raw estimate's own score by at least this to override it

# --- v0.3 candidate-scoring configuration ---------------------------------
#
# Every wale/course period candidate is scored by combining several
# independent pieces of evidence into one number (see _score_candidates).
# All the weights and thresholds that decide how much each piece of
# evidence matters live HERE, in one place, rather than as scattered
# coefficients through the analysis functions — change tuning here, not
# by hunting for magic numbers.
#
# The positive terms (autocorr, support_2d, structural, patch_consensus,
# regularity, repeat_count, phase_consistency) are deliberately close to
# summing to 1.0, so a candidate with strong, fully-agreeing evidence
# scores close to 1.0 before any penalty; harmonic_penalty_weight,
# alternating_phase_penalty_weight, and instability_penalty_weight are
# subtracted, not part of that budget.


@dataclass(frozen=True)
class ScoringWeights:
    autocorr: float = 0.108             # 1D autocorrelation strength at this exact lag
    support_2d: float = 0.108           # 2D autocorrelation support at this lag (see _sample_2d_support)
    structural: float = 0.18            # fold-consistency (wale) + loop-center pitch agreement
    # Reduced twice now, both times from real-photo diagnostics, both
    # times for the same underlying reason: each sub-region band runs its
    # own 1D autocorrelation, seeded from the same texture, and can
    # inherit the identical half-period lock-on in every patch at once
    # (the same "independent evidence that isn't fully independent"
    # failure mode already documented for loop-center-detection scale).
    # Sub-regions agreeing with each other is corroborating evidence, not
    # proof of structural correctness. The second reduction has direct
    # ground-truth confirmation, not just a plausibility argument: on a
    # real hand-counted swatch (tests/fixtures/sarahmaker-knitting-gauge.
    # jpg, 4 true wales/in), patch_consensus favored the wrong (half-
    # period) wale candidate over the correct one in every single window
    # position tested -- large crop and four small ones alike -- typically
    # by a wide margin (e.g. 0.94-0.96 for the wrong candidate vs.
    # 0.43-0.44 for the right one). At its old weight (0.10) that was
    # sometimes enough to flip an otherwise-correct pick into a coin-flip
    # against phase_consistency, since real evidence-score margins
    # between the true period and its half-period harmonic are often only
    # a few hundredths. Left small rather than zeroed: it still helps
    # correctly on the jersey fixture (favors the true period there,
    # 0.469 vs. 0.284, just never needed to be decisive), and one more
    # real photo isn't a large enough sample to conclude it's *never*
    # useful, only that it can't be trusted to swing a close call.
    patch_consensus: float = 0.027      # agreement with independent overlapping sub-region estimates
    regularity: float = 0.072           # spacing consistency of the positions this candidate implies
    repeat_count: float = 0.027         # reward seeing enough repeats in the ROI to trust a periodicity claim
    # Does every repeat land on the SAME kind of textile feature (a true
    # full repeat), or does it alternate between two visually different
    # ones every other marker (a half-period harmonic, e.g. one leg of a
    # V each time)? See _phase_consistency_evidence. The LARGEST single
    # weight here, deliberately: every other positive term above is a
    # periodicity-STRENGTH proxy, and a periodic half-feature is
    # mathematically just as periodic as the true full feature -- none of
    # them can structurally tell a full loop from its own leg. Phase
    # consistency is grounded in the actual local image content at each
    # candidate's own marker positions and directly tests the thing a
    # wale/course repeat is actually DEFINED as (see the module
    # docstring), so it gets to matter the most. Raised again (0.35 ->
    # 0.42, absorbing patch_consensus's second reduction so the weights
    # still sum to 1.0) after it turned out to be the one signal that
    # discriminated correctly in EVERY real-photo case checked above --
    # large crop and small, jersey and teal alike -- including several
    # where every other positive term either disagreed or was too weak to
    # matter.
    phase_consistency: float = 0.378
    # Automatic, self-anchored sibling of count_repeats_by_template_match
    # (see _template_match_consistency_score / the module comment above
    # it): does a real patch of texture, template-matched with a
    # periodically-refreshed reference, actually keep recurring at this
    # candidate's spacing? Unlike every term above, this doesn't just
    # measure periodicity strength (autocorr, support_2d) or structural
    # plausibility (structural, patch_consensus) -- it directly confirms
    # (or fails to confirm) the same real repeat by direct image
    # matching, the same technique the user-anchored path already proved
    # out on real photos this session.
    #
    # Funded by scaling every OTHER positive weight above down by a flat
    # 10% (0.108/0.108/0.18/0.027/0.072/0.027/0.378 = the old 0.12/0.12/
    # 0.20/0.03/0.08/0.03/0.42 each x0.9) rather than cutting any one term
    # -- deliberately NOT autocorr/support_2d alone, which was tried
    # first and broke test_v03_candidate_scoring.py's harmonic-penalty
    # regression test: that test's whole point is a real period beating
    # an unrelated weak candidate purely on autocorr/2D-support strength
    # (autocorr 0.92 vs 0.0), and template_match is neutral (0.5/0.5,
    # see below) whenever normalized_2d isn't supplied -- exactly the
    # case in that synthetic test -- so taking its funding from those two
    # specifically diluted the one signal actually deciding that case
    # without adding anything back. A uniform proportional scale-down
    # instead preserves every existing term's RELATIVE weight exactly
    # (so it can't flip any sign that used to hold), and only changes an
    # outcome when template_match itself has real, non-neutral evidence
    # to contribute -- which is the only time it should matter. Like
    # every other weight in this file, not yet swept against real
    # fixtures the way patch_consensus/phase_consistency were; see the
    # empirical tuning note in README.md before trusting this value as
    # final.
    template_match: float = 0.10
    harmonic_penalty_weight: float = 0.30    # subtracted: how ambiguous this candidate is vs. a 0.5x/2x relative
    # subtracted: how much repeat markers alternate between two distinct
    # visual phases (A B A B ...) instead of repeating the same one --
    # see _phase_consistency_evidence. A genuine per-candidate structural
    # red flag (not a symmetric pairwise comparison like the harmonic
    # penalty above), so -- unlike that one -- this DOES factor into
    # which candidate wins, not just confidence.
    alternating_phase_penalty_weight: float = 0.30
    instability_penalty_weight: float = 0.35  # subtracted from CONFIDENCE (not ranking) when patches disagree


# Structure="jersey" leans harder on structural (V-shape/loop-center) and
# phase-consistency evidence, since both are specifically grounded in a
# face-knit loop's actual geometry; "unknown" (default) relies relatively
# more on periodicity and cross-region consensus, which don't assume any
# particular loop shape.
WEIGHTS_UNKNOWN = ScoringWeights()
# Same proportional-scaling approach as WEIGHTS_UNKNOWN above: every
# original positive weight (autocorr=0.08, support_2d=0.08,
# structural=0.25, patch_consensus=0.08, regularity=0.08,
# repeat_count=0.03, phase_consistency=0.40 -- summed to 1.0) x0.9, plus
# template_match=0.10.
WEIGHTS_JERSEY = ScoringWeights(
    autocorr=0.072, support_2d=0.072, structural=0.225, patch_consensus=0.072,
    regularity=0.072, repeat_count=0.027, phase_consistency=0.36, template_match=0.10,
    harmonic_penalty_weight=0.30, alternating_phase_penalty_weight=0.30, instability_penalty_weight=0.35,
)

# Harmonic-relative log-tolerance: how close c2/c1 must be to exactly 2.0
# (or 0.5) to count as "the same harmonic relationship" when computing the
# ambiguity penalty (accounts for c being derived from a slightly-off p0).
HARMONIC_RELATIVE_LOG_TOLERANCE = 0.12
# Falloff scale for "closeness on a log scale" style evidence terms
# (candidate-vs-loop-center-pitch, candidate-vs-patch-median): a factor of
# ~1.28x off (log ratio 0.25) still counts as reasonably close, further
# than that falls off quickly.
CLOSENESS_LOG_SCALE = 0.25
MIN_REPEATS_FOR_FULL_SCORE = 8.0     # visible repeats in the ROI at which repeat_count score saturates at 1.0
MIN_REPEATS_FOR_ANY_SCORE = 2.0      # fewer than this and repeat_count score is 0
UNCERTAIN_SCORE_MARGIN = 0.08        # top-2 final candidate scores within this margin -> "uncertain"
UNCERTAIN_CONFIDENCE_THRESHOLD = 0.35  # confidence below this -> "uncertain" regardless of margin (any axis/pipeline)
# Density cross-check (_cross_check_density, below) may only override wale's
# v0.3 evidence-scorer pick when that pick was itself a near-tie -- i.e. the
# SAME margin UNCERTAIN_SCORE_MARGIN already uses just above to call two top
# candidates "too close to call." Deliberately the same constant, not a new
# one: this is the identical question ("was the winner decisive?") asked at
# a different point in the pipeline, and a second number here would just
# invite the two thresholds to drift apart for no principled reason. Chosen
# from the margin distribution across all 9 fixtures with recorded ground
# truth (jersey, teal, knit_sample_01/02/05/06/07/08/09), not from the one
# failing case alone: 8 of those 9 margins (0.097-0.324) sit comfortably
# above 0.08; only one (0.063, knit_sample_02, whose v0.3 pick was already
# correct and never reached the density check anyway) sits below it. The bug
# this gates (knit_sample_01, margin 0.097): the evidence scorer picked
# correctly and decisively, and the density check overrode it to the wrong
# 0.5x harmonic regardless -- this constant stops that class of override
# without touching any of the 8 already-healthy cases, none of which were
# close enough to this margin for the gate to affect them either way.
DENSITY_OVERRIDE_MAX_EVIDENCE_MARGIN = UNCERTAIN_SCORE_MARGIN
N_CONSENSUS_PATCHES = 4              # overlapping sub-region bands analyzed per axis
PATCH_OVERLAP_FRACTION = 0.5

# Aspect-ratio sanity check (see _apply_aspect_ratio_sanity_check): plain
# stockinette/jersey's own geometry keeps wales/inch : courses/inch in a
# fairly narrow band (a knit stitch is normally somewhat WIDER than tall,
# so wale count usually runs a bit BELOW course count per inch -- a
# typical real-world range is roughly 0.5-1.1). This is a coarse physical-
# plausibility floor/ceiling, not a tight "is this exactly jersey" check
# -- it exists to catch genuinely impossible results (a stitch several
# times wider than tall, which no real knitting produces) rather than to
# second-guess an unusual-but-real gauge from rib, garter, or another
# structure this same code path also serves. Deliberately wider than the
# "roughly 0.5-1.1" typical range for that reason.
PLAUSIBLE_WALE_COURSE_RATIO_MIN = 0.35
PLAUSIBLE_WALE_COURSE_RATIO_MAX = 1.6

# Absolute per-inch plausibility bounds for the loop-lattice's own COUNTED
# wale spacing specifically (see _region_wale_candidate_is_plausible in
# analyze_multi_roi) -- a check the ratio guard above can't do, since a
# region can have a wale:course RATIO that looks fine while both axes are
# absolutely wrong together (or one axis alone is absurd regardless of
# what the other reports). Real knitting -- from bulky hand-knit to fine
# lace-weight machine knit -- doesn't go outside roughly 0.5-20 wales per
# inch; this is generously wider than that on both ends, since the point
# is to catch a "several times denser than physically possible" result
# (the variegated-yarn case that motivated this: 29.54 WPI from a region
# whose loop-lattice found 21 columns in a ~1in span), not to second-guess
# an unusually fine or coarse but real gauge. Needs pixels_per_mm (an
# absolute per-inch value, unlike the ratio check, doesn't have the
# calibration cancel out) -- see analyze_multi_roi's pixels_per_mm param.
PLAUSIBLE_ABSOLUTE_WALES_PER_INCH_MIN = 0.5
PLAUSIBLE_ABSOLUTE_WALES_PER_INCH_MAX = 20.0

# --- Phase consistency (_phase_consistency_evidence) ----------------------
# For a candidate period, does every repeat marker land on the SAME kind
# of local visual feature, or does it alternate between two distinct ones
# (e.g. a V-shaped loop's left leg vs. right leg)? See the function's
# docstring for the full explanation.
PHASE_PATCH_WIDTH_FRACTION = 0.5     # patch width/height around each marker, as a fraction of the candidate period
MIN_PHASE_PATCH_PX = 3               # never extract a narrower patch than this, however small the period
MIN_MARKERS_FOR_PHASE_EVIDENCE = 3   # need >=3 markers for 1 same-parity pair; fewer -> neutral evidence
MIN_PATCH_DIM_PX = 24                # a band thinner than this along its collapsed dimension isn't trustworthy
# The leg-slant dipole (see _orientation_evidence) is read as the MEAN of
# the field's 2D autocorrelation over a window centred on the candidate's
# half-lag, in fractions of the candidate period: +/- 1/8 of a period
# ALONG the axis (inside the half-lag's own lobe, so a pixel-level
# misplacement of the lag cannot decide the sign) and +/- 1/4 of a period
# ACROSS it (half a stitch's height: a leg's own extent, before the next
# row's legs -- which repeat rather than flip -- dilute it). Measured
# before it shipped: the point sample reads +0.065 / +0.007 on two real
# wale axes (knit_02, knit_03) where this window reads -0.008 / -0.006,
# and -0.018 on a rotated course axis (knit_09) where it reads +0.042;
# widening the across half-width to 1/2 of a period turns a synthetic
# garter wale axis positive (+0.023 against -0.117 here).
ORIENTATION_DIPOLE_WINDOW_ALONG = 1.0 / 8.0
ORIENTATION_DIPOLE_WINDOW_ACROSS = 1.0 / 4.0
ROTATION_SEARCH_DEG = 6.0            # search +/- this many degrees for small tilt correction
ROTATION_STEP_DEG = 1.5
MIN_ROI_DIM_FOR_ROTATION_PX = 80     # skip rotation search on ROIs too small to safely rotate/crop


@dataclass
class CandidateInfo:
    """
    One harmonic candidate considered for an axis's period, with the
    evidence used to judge it — exposed via the API so a human (or a
    future tuning pass) can see *why* a period was picked, not just what
    was picked. See AxisResult.candidate_details.
    """

    period_px: float
    harmonic: str  # "0.5x" / "1x" / "2x" relative to the raw autocorrelation estimate
    fold_consistency: Optional[float]  # None when not computed for this axis (course, currently)
    selected: bool
    # v0.3 scoring breakdown (None for candidates produced by the older,
    # still-present _reconcile_period path — e.g. when a caller opts out
    # of the v0.3 scorer). See ScoringWeights / _score_candidates.
    autocorr_score: Optional[float] = None
    support_2d: Optional[float] = None
    structural_score: Optional[float] = None
    patch_consensus: Optional[float] = None
    harmonic_penalty: Optional[float] = None
    final_score: Optional[float] = None
    # Weighted evidence composite BEFORE the harmonic penalty is subtracted
    # (autocorr + 2D support + structural + patch consensus + regularity +
    # repeat count + phase consistency - alternating-phase penalty). This
    # -- not final_score -- is what decides `selected`; see the note above
    # _score_candidates for why.
    evidence_score: Optional[float] = None
    # Do this candidate's own repeat markers land on the same local visual
    # feature every time (high) or alternate between two distinct ones
    # (low)? And the companion alternating_phase_score: how much MORE
    # similar same-parity markers (1<->3, 2<->4, ...) are than adjacent
    # ones (1<->2, 2<->3, ...) -- the specific "A B A B" signature of a
    # half-period harmonic. See _phase_consistency_evidence.
    phase_consistency: Optional[float] = None
    alternating_phase_score: Optional[float] = None
    # Automatic, self-anchored template-match confirmation (see
    # _template_match_consistency_score) -- 0.5 means "couldn't measure"
    # (no 2D image, no detected peaks to anchor from), not "neutral
    # evidence of periodicity" like it does for phase_consistency.
    template_match_score: Optional[float] = None
    # Leg-slant orientation evidence (the wale axis's, by physics -- see
    # _orientation_signal / _orientation_fundamental; the course axis is
    # offered it only when the wale axis carries no leg signature, see
    # analyze_gauge). orientation_repeat
    # is the SIGNED autocorrelation of the ROI's signed-orientation signal
    # at this candidate's lag: a V's two legs lean opposite ways, so the
    # sign ALTERNATES at the leg spacing (negative) and REPEATS at the
    # stitch pitch (positive). orientation_contrast is that repeat net of
    # the repeat at the candidate's own half -- the quantity that decides
    # the wale T-vs-2T question. None where no orientation signal was
    # supplied.
    orientation_repeat: Optional[float] = None
    orientation_contrast: Optional[float] = None
    # The signed-orientation FIELD's own 2D autocorrelation at half this
    # candidate's lag along the axis: negative when the leg dipole itself
    # flips there (a wale axis), positive when only a per-row bias flips
    # (a course axis seen by the wale detector). See _orientation_evidence.
    orientation_dipole: Optional[float] = None
    # True on the one family member the leg-slant signal names as the
    # stitch pitch (its full alternation signature held -- see
    # _orientation_fundamental), False on the others, None when the
    # signal named nobody or was not supplied.
    orientation_fundamental: Optional[bool] = None


@dataclass
class AxisResult:
    """Result of the periodicity analysis along a single axis (wale or course)."""

    spacing_px: Optional[float]
    positions_px: List[float] = field(default_factory=list)
    confidence: float = 0.0
    message: str = ""
    # Diagnostics (section 10 of the "structural correction" requirements):
    # every harmonic candidate considered, and why the final one was picked.
    candidates_px: List[float] = field(default_factory=list)
    selected_reason: str = ""
    # Richer per-candidate diagnostics (harmonic relationship, structural
    # score, which one was selected) — see CandidateInfo.
    candidate_details: List[CandidateInfo] = field(default_factory=list)
    # "confident" (default) or "uncertain" -- set when the top two scored
    # candidates were too close to call (see UNCERTAIN_SCORE_MARGIN). The
    # numeric spacing_px/positions_px are still the best estimate even
    # when uncertain; the UI is expected to visually flag it, not hide it.
    status: str = "confident"
    uncertain_reason: Optional[str] = None


@dataclass
class GaugeAnalysisResult:
    """Full result of analyzing one ROI for both wale and course spacing."""

    success: bool
    message: str
    wale: AxisResult
    course: AxisResult
    roi_width_px: int = 0
    roi_height_px: int = 0
    # Approximate 2D knit-loop-center points within the ROI (full-image
    # pixel coordinates), for the "show loop centers" diagnostic overlay.
    # Empty if there wasn't enough periodicity to seed a scale hint, or no
    # confident local maxima were found.
    loop_centers_px: List[Tuple[float, float]] = field(default_factory=list)
    # Small-angle tilt correction applied before analysis (see
    # _normalize_rotation), in degrees; 0.0 if none was applied/needed.
    # Purely diagnostic -- overlays are always translated back to the
    # original (unrotated) image coordinates.
    rotation_deg: float = 0.0
    # The scale the area was actually analysed at (see WORKING_PX_PER_INCH):
    # None / 1.0 when it was analysed on its own pixels. Every pixel field
    # of this result is in NATIVE image pixels regardless; the reason
    # strings quote figures at the analysed scale and say so.
    analysis_px_per_inch: Optional[float] = None
    analysis_scale: float = 1.0


def _direction_for(orientation: Orientation) -> Tuple[Direction, Direction]:
    """
    The one place that decides which image axis plays which structural
    role. Wales are vertical columns; wale spacing is always the
    HORIZONTAL center-to-center distance between adjacent columns.
    Courses are horizontal rows; course spacing is always the VERTICAL
    center-to-center distance between adjacent rows. Orientation only
    tells us which way the photo is rotated relative to the fabric —
    it does not change which physical quantity is which.
    """
    if orientation == "vertical":
        return "horizontal", "vertical"  # (wale_direction, course_direction)
    return "vertical", "horizontal"


def _working_scale_factor(pixels_per_mm: Optional[float]) -> Optional[float]:
    """The resample factor (< 1) that takes a photo at `pixels_per_mm` down to
    WORKING_PX_PER_INCH, or None when the photo is already at or under it (it
    is then analysed on its own pixels -- never upsampled)."""
    if pixels_per_mm is None or pixels_per_mm <= 0:
        return None
    native_ppi = pixels_per_mm * 25.4
    if native_ppi <= WORKING_PX_PER_INCH:
        return None
    return WORKING_PX_PER_INCH / native_ppi


def _clamp_roi(image_bgr: np.ndarray, roi: Tuple[int, int, int, int]) -> Tuple[int, int, int, int]:
    img_h, img_w = image_bgr.shape[:2]
    x, y, w, h = roi
    x = max(0, min(int(round(x)), img_w - 1))
    y = max(0, min(int(round(y)), img_h - 1))
    w = max(0, min(int(round(w)), img_w - x))
    h = max(0, min(int(round(h)), img_h - y))
    return x, y, w, h


def _working_area(
    image_bgr: np.ndarray, roi: Tuple[int, int, int, int], pixels_per_mm: Optional[float]
) -> Optional[Tuple[np.ndarray, Tuple[int, int, int, int], float, float]]:
    """Downscale ONE area to the working scale before analysis.

    Returns (working_crop, native_roi, fx, fy) -- the area's pixels resampled
    (INTER_AREA) to WORKING_PX_PER_INCH, the clamped native ROI it came from,
    and the exact per-axis factors (working / native) every result is mapped
    back through -- or None when the area is analysed on its own pixels.
    """
    factor = _working_scale_factor(pixels_per_mm)
    if factor is None or image_bgr is None or image_bgr.size == 0:
        return None
    x, y, w, h = _clamp_roi(image_bgr, roi)
    if w <= 0 or h <= 0:
        return None
    ww = max(1, int(round(w * factor)))
    wh = max(1, int(round(h * factor)))
    crop = image_bgr[y : y + h, x : x + w]
    working = cv2.resize(crop, (ww, wh), interpolation=cv2.INTER_AREA)
    return working, (x, y, w, h), ww / float(w), wh / float(h)


def _scale_note(pixels_per_mm: float, factor: float) -> str:
    return (f" [analysed at {WORKING_PX_PER_INCH:.0f} px/in, a {factor:.3f}x copy of this "
            f"{pixels_per_mm * 25.4:.0f} px/in area; pixel figures in this text are at that scale]")


def _map_axis_back(axis: AxisResult, along_x: bool, fx: float, fy: float, x0: int, y0: int, note: str) -> AxisResult:
    f = fx if along_x else fy
    off = x0 if along_x else y0
    axis.spacing_px = None if axis.spacing_px is None else axis.spacing_px / f
    axis.positions_px = [p / f + off for p in axis.positions_px]
    axis.candidates_px = [c / f for c in axis.candidates_px]
    for d in axis.candidate_details:
        d.period_px = d.period_px / f
    for name in ("selected_reason", "uncertain_reason", "message"):
        v = getattr(axis, name)
        if v:
            setattr(axis, name, v + note)
    return axis


def analyze_gauge(
    image_bgr: np.ndarray,
    roi: Tuple[int, int, int, int],
    orientation: Orientation,
    structure: Structure = "unknown",
    pixels_per_mm: Optional[float] = None,
) -> GaugeAnalysisResult:
    """
    Analyze a rectangular region of a textile photograph and estimate
    wale spacing and course spacing in pixels.

    `pixels_per_mm` (optional, the request's own calibration): when given
    and the photo is finer than WORKING_PX_PER_INCH, the area is analysed
    on an INTER_AREA copy at that scale and every pixel result (periods,
    positions, candidates, loop centers) is mapped back to native pixels.
    Without it the area is analysed on its own pixels, exactly as before.
    """
    working = _working_area(image_bgr, roi, pixels_per_mm)
    if working is None:
        return _analyze_gauge_at_scale(image_bgr, roi, orientation, structure)
    small, (x0, y0, w, h), fx, fy = working
    result = _analyze_gauge_at_scale(small, (0, 0, small.shape[1], small.shape[0]), orientation, structure)
    wale_direction, course_direction = _direction_for(orientation)
    note = _scale_note(float(pixels_per_mm), fx)
    result.wale = _map_axis_back(result.wale, wale_direction == "horizontal", fx, fy, x0, y0, note)
    result.course = _map_axis_back(result.course, course_direction == "horizontal", fx, fy, x0, y0, note)
    result.loop_centers_px = [(cx / fx + x0, cy / fy + y0) for cx, cy in result.loop_centers_px]
    result.roi_width_px = w if result.roi_width_px else 0
    result.roi_height_px = h if result.roi_height_px else 0
    result.analysis_px_per_inch = WORKING_PX_PER_INCH
    result.analysis_scale = fx
    if result.message and not result.success:
        result.message += note
    return result


def _analyze_gauge_at_scale(
    image_bgr: np.ndarray,
    roi: Tuple[int, int, int, int],
    orientation: Orientation,
    structure: Structure = "unknown",
) -> GaugeAnalysisResult:
    """
    The detector proper, on the pixels it is handed (analyze_gauge is the
    front door that decides which pixels those are). Estimates wale spacing
    and course spacing in pixels.

    Args:
        image_bgr: full source image as a BGR numpy array (as decoded by OpenCV).
        roi: (x, y, width, height) of the region to analyze, in the
             pixel coordinates of ``image_bgr``.
        orientation: "vertical" if wales run vertically (columns run up/down,
             the common case), "horizontal" if the fabric is rotated so
             wales run left-to-right. Authoritative -- this function only
             compensates for a few degrees of tilt *around* whichever way
             the user says the fabric runs (see _normalize_rotation); it
             never guesses orientation itself.
        structure: "jersey" leans the candidate scoring harder on
             structural (V-shape/loop-center) evidence, appropriate for a
             face-knit single-jersey fabric; "unknown" (default) relies
             relatively more on periodicity and cross-region consensus,
             which don't assume any particular loop geometry.

    Returns:
        GaugeAnalysisResult. If the ROI is invalid or the image cannot be
        analyzed at all, ``success`` is False and both axes come back empty.
        Individual axes may still fail independently (e.g. a very
        uniform/blurry crop) without failing the whole request — those
        axes report confidence=0.0 and spacing_px=None rather than a
        fabricated number.
    """
    empty = AxisResult(spacing_px=None, positions_px=[], confidence=0.0)

    if image_bgr is None or image_bgr.size == 0:
        return GaugeAnalysisResult(
            success=False,
            message="No image data to analyze.",
            wale=empty,
            course=empty,
        )

    img_h, img_w = image_bgr.shape[:2]
    x, y, w, h = roi

    # Clamp ROI to image bounds defensively.
    x = max(0, min(int(round(x)), img_w - 1))
    y = max(0, min(int(round(y)), img_h - 1))
    w = max(0, min(int(round(w)), img_w - x))
    h = max(0, min(int(round(h)), img_h - y))

    if w < MIN_ROI_DIM_PX or h < MIN_ROI_DIM_PX:
        return GaugeAnalysisResult(
            success=False,
            message=(
                f"Selected area is too small to analyze "
                f"(minimum {MIN_ROI_DIM_PX}x{MIN_ROI_DIM_PX}px)."
            ),
            wale=empty,
            course=empty,
            roi_width_px=w,
            roi_height_px=h,
        )

    crop = image_bgr[y : y + h, x : x + w]
    gray = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY)

    wale_direction, course_direction = _direction_for(orientation)

    # All SPATIAL evidence (loop centers, detected positions, the 2D
    # autocorrelation, overlay coordinates) is derived from this
    # ORIGINAL, unrotated crop -- never from the rotated one below -- so
    # every reported pixel coordinate stays exactly registered to the
    # original image with no inverse-rotation bookkeeping required.
    normalized, gx, gy = _enhance_texture(gray)
    wale_source = gx if wale_direction == "horizontal" else gy
    course_source = gx if course_direction == "horizontal" else gy
    wale_signal = _project(wale_source, axis=_COLLAPSE_AXIS[wale_direction])
    course_signal = _project(course_source, axis=_COLLAPSE_AXIS[course_direction])

    # Small-angle tilt correction (see _normalize_rotation): only the
    # SCALAR period estimate benefits from the cleaner, de-tilted signal
    # -- positions/overlays stay in the original crop's coordinate space
    # (see above), which is the deliberate simplification documented on
    # GaugeAnalysisResult.rotation_deg. Full perspective correction is
    # out of scope for v0.3 (see module docstring / README).
    rotation_deg, rotated_gray = _normalize_rotation(gray, wale_direction, course_direction)
    if rotation_deg != 0.0:
        _, rot_gx, rot_gy = _enhance_texture(rotated_gray)
        rot_wale_source = rot_gx if wale_direction == "horizontal" else rot_gy
        rot_course_source = rot_gx if course_direction == "horizontal" else rot_gy
        wale_signal_for_period = _project(rot_wale_source, axis=_COLLAPSE_AXIS[wale_direction])
        course_signal_for_period = _project(rot_course_source, axis=_COLLAPSE_AXIS[course_direction])
        period_gx, period_gy = rot_gx, rot_gy
    else:
        wale_signal_for_period = wale_signal
        course_signal_for_period = course_signal
        period_gx, period_gy = gx, gy
    # The wale axis's leg-slant signal (see _orientation_signal), read
    # from the same de-tilted gradient pair the period seed reads -- it
    # decides only WHICH family member is the stitch pitch, never a
    # position, so like p0 it may come from the rotated crop.
    orientation_field = _orientation_field(period_gx, period_gy)
    orientation_ac2d = _two_d_autocorrelation(orientation_field)
    wale_orientation_signal = _orientation_signal(orientation_field, _COLLAPSE_AXIS[wale_direction])
    course_orientation_signal = _orientation_signal(orientation_field, _COLLAPSE_AXIS[course_direction])

    # Coarse autocorrelation-based period per direction — this seeds the
    # 0.5x/1x/2x candidate family that _analyze_axis_v3 scores below. It
    # is exactly the kind of measurement that can lock onto a loop's
    # leg-to-leg spacing (a harmonic) instead of the true loop-to-loop
    # repeat — see the module docstring.
    p0_wale, _ = _autocorrelation_spacing(wale_signal_for_period)
    p0_course, _ = _autocorrelation_spacing(course_signal_for_period)
    # Harmonic-seed resolution for the COURSE seed only (see
    # _prefer_fundamental_seed: the sub-repeat test against a doubled
    # seed, the template-gated ascent against a leg-lattice seed): the
    # course path deliberately takes its seed as-is (no v3 candidate
    # family to rescue a doubled seed — see the course comment below),
    # so the seed itself must land on the fundamental. The wale seed is
    # left alone: its 0.5x/1x/2x family + evidence scoring already
    # resolves harmonic seeds either way.
    # Checked on the UNROTATED signal/2D pair so template-walk anchors
    # stay coordinate-consistent with `normalized`.
    p0_course = _prefer_fundamental_seed(
        course_signal, normalized, p0_course, course_direction == "horizontal"
    )

    # Detect approximate loop-center points once for the whole ROI (not
    # per-direction — a loop center is a single 2D feature). Use the
    # smaller of the two coarse periods as a conservative scale hint for
    # how close two detections are allowed to be: deliberately small, so
    # a harmonic error in p0 doesn't get baked into the detector before
    # we even get a chance to cross-check it.
    scale_hints = [p for p in (p0_wale, p0_course) if p]
    loop_centers = np.empty((0, 2))
    if scale_hints:
        min_separation_px = max(3.0, 0.3 * min(scale_hints))
        loop_centers = _detect_loop_centers(normalized, min_separation_px)

    # column index into `loop_centers` (0=x) for a horizontal-direction
    # quantity, (1=y) for a vertical-direction quantity.
    wale_center_axis = 0 if wale_direction == "horizontal" else 1
    course_center_axis = 0 if course_direction == "horizontal" else 1

    # "Same row/column" tolerance for nearest-neighbor pitch estimation
    # from loop centers: bounded by the *orthogonal* direction's coarse
    # period, since that scale is independent of this direction's own
    # potential harmonic error.
    wale_band_px = max(3.0, 0.4 * (p0_course or p0_wale or 10.0))
    course_band_px = max(3.0, 0.4 * (p0_wale or p0_course or 10.0))

    # 2D periodicity: one FFT-based autocorrelation of the whole ROI,
    # sampled per-candidate below (see _sample_2d_support) rather than
    # trusting two independent 1D projections alone.
    ac2d = _two_d_autocorrelation(normalized)

    # Multi-patch regional consensus: independent period estimates from
    # several overlapping sub-region bands per axis (see
    # _patch_period_estimates), used both as scoring evidence and (via
    # _patch_instability) to catch spacing that varies noticeably across
    # the ROI -- e.g. from mild perspective distortion (see module
    # docstring; full perspective correction is deliberately out of
    # scope for v0.3).
    wale_patch_periods = _patch_period_estimates(
        wale_source, _COLLAPSE_AXIS[wale_direction], N_CONSENSUS_PATCHES, PATCH_OVERLAP_FRACTION
    )
    course_patch_periods = _patch_period_estimates(
        course_source, _COLLAPSE_AXIS[course_direction], N_CONSENSUS_PATCHES, PATCH_OVERLAP_FRACTION
    )

    weights = WEIGHTS_JERSEY if structure == "jersey" else WEIGHTS_UNKNOWN
    wale_p_centers = _trusted_center_pitch(loop_centers, wale_center_axis, wale_band_px)
    course_p_centers = _trusted_center_pitch(loop_centers, course_center_axis, course_band_px)

    # Fold-consistency (V-leg-pairing structural check) is scoped to the
    # wale axis only: it targets the specific failure mode of a face-knit
    # V-shape's bilateral leg symmetry fooling plain autocorrelation.
    # Course-row periodicity doesn't have that failure mode, and this
    # keeps course detection unaffected by it.
    wale = _analyze_axis_v3(
        wale_signal, p0_wale, loop_centers, wale_center_axis, wale_band_px,
        ac2d, wale_direction == "horizontal", wale_patch_periods, float(w if wale_direction == "horizontal" else h),
        use_fold_consistency=True, weights=weights, normalized_2d=normalized,
        orientation_signal=wale_orientation_signal, orientation_ac2d=orientation_ac2d,
    )

    # COURSE: selection deliberately uses the older, previously-proven
    # per-axis reconciliation (_analyze_direction: autocorrelation +
    # loop-center pitch, the same pipeline that reported ~6.87 c/in on a
    # real jersey photo where ground truth was 7.2), NOT the new v0.3
    # evidence-based scorer -- a real regression was found where the v0.3
    # scorer selected a doubled (2x) course period on real fabric texture
    # even though the coarse autocorrelation/loop-center evidence already
    # pointed at the correct one. The v0.3 scorer is still run alongside
    # it purely for its richer per-candidate diagnostics (autocorrelation,
    # 2D support, structural, patch consensus, evidence/final score),
    # merged onto the older pipeline's answer with `selected` corrected to
    # match -- "improved diagnostic candidate evaluation" without
    # replacing a detector that was already working. Wale keeps using the
    # v0.3 scorer (it doesn't have a working baseline to fall back to --
    # it was ~9.55 c/in before v0.3 and ~9.64 after, i.e. still wrong
    # either way -- and is the subject of ongoing, separate work).
    course_v3_diagnostics = _analyze_axis_v3(
        course_signal, p0_course, loop_centers, course_center_axis, course_band_px,
        ac2d, course_direction == "horizontal", course_patch_periods, float(w if course_direction == "horizontal" else h),
        use_fold_consistency=False, weights=weights, normalized_2d=normalized,
        # The leg-slant decision belongs to the axis that CARRIES the leg
        # signature. The user's orientation is authoritative, so while
        # the labelled wale axis carries it (every unrotated real fixture
        # here) the course path is left exactly as it was; only when the
        # labelled wale axis does NOT -- a photo rotated a quarter turn,
        # where the course detector is looking at the physical wales --
        # is the course axis offered the signal. Measured before this was
        # narrowed: offering it to the course axis unconditionally moved
        # four scorecard course rows by -50% to +95%, because a genuine
        # course axis can carry a sinusoidal orientation signal at some
        # period that is not a leg lattice.
        orientation_signal=(None if any(d.orientation_fundamental for d in wale.candidate_details) else course_orientation_signal),
        orientation_ac2d=orientation_ac2d,
    )
    course = _analyze_direction(
        course_signal, p0_course, course_p_centers, loop_centers, course_center_axis,
        use_fold_consistency=False,
    )
    old_selected = next((d.period_px for d in course.candidate_details if d.selected), None)
    if old_selected is not None and course_v3_diagnostics.candidate_details:
        course = replace(
            course,
            candidate_details=_reselect_candidate(course_v3_diagnostics.candidate_details, old_selected),
        )
        # The leg-slant verdict follows the PHYSICAL wale axis, not the
        # label (see the course_v3_diagnostics call above for when the
        # course axis is offered the signal at all): a photo rotated a
        # quarter turn puts the wales under the course detector, where
        # the seed-as-is path has no T-vs-2T test of its own.
        course_fundamental = next((d.period_px for d in course.candidate_details if d.orientation_fundamental), None)
        if course_fundamental is not None and abs(course_fundamental - old_selected) > 1e-6 * max(1.0, old_selected):
            named = next(d for d in course.candidate_details if d.orientation_fundamental)
            course = _finalize_axis(
                course_fundamental, course_signal, loop_centers, course_center_axis, course_p_centers,
                course.candidates_px,
                f"Leg-slant orientation decided T vs 2T on this axis: the signed orientation signal repeats at "
                f"{course_fundamental:.1f}px (repeat {named.orientation_repeat:+.2f}, contrast "
                f"{named.orientation_contrast:+.2f}) and not at the reconciled {old_selected:.1f}px.",
                structural_score=0.75,
                candidate_details=_reselect_candidate(course.candidate_details, course_fundamental),
            )

    wale, course = _cross_check_density(
        wale,
        course,
        loop_centers=loop_centers,
        wale_center_axis=wale_center_axis,
        course_center_axis=course_center_axis,
        wale_p_centers=wale_p_centers,
        course_p_centers=course_p_centers,
        wale_signal=wale_signal,
        course_signal=course_signal,
        roi_area=float(w * h),
    )

    # Physical-plausibility floor: catches a confidently-wrong result
    # neither per-axis confidence nor the density cross-check above would
    # (both can be fooled together -- see _apply_aspect_ratio_sanity_
    # check's docstring). Runs BEFORE the generic confidence floor below
    # so its more specific reason, when it fires, is what a low-confidence
    # flag ends up carrying (that floor's `or` never overwrites an
    # existing uncertain_reason).
    wale, course = _apply_aspect_ratio_sanity_check(wale, course)

    # Generic confidence-floor uncertainty: independent of which pipeline
    # produced the result (v0.3 scorer or the restored course pipeline
    # above), a genuinely low-confidence number shouldn't present as a
    # normal, trustworthy measurement -- see UNCERTAIN_CONFIDENCE_THRESHOLD.
    wale = _apply_confidence_floor_uncertainty(wale)
    course = _apply_confidence_floor_uncertainty(course)

    # Translate positions from ROI-local coordinates to full-image coordinates.
    if wale_center_axis == 0:
        wale.positions_px = [p + x for p in wale.positions_px]
    else:
        wale.positions_px = [p + y for p in wale.positions_px]
    if course_center_axis == 0:
        course.positions_px = [p + x for p in course.positions_px]
    else:
        course.positions_px = [p + y for p in course.positions_px]

    loop_centers_full = (
        [(float(cx + x), float(cy + y)) for cx, cy in loop_centers] if loop_centers.size else []
    )

    overall_ok = wale.spacing_px is not None or course.spacing_px is not None
    message = (
        "Analysis complete."
        if overall_ok
        else "No reliable periodic stitch pattern was detected in this area."
    )

    return GaugeAnalysisResult(
        success=True,
        message=message,
        wale=wale,
        course=course,
        roi_width_px=w,
        roi_height_px=h,
        loop_centers_px=loop_centers_full,
        rotation_deg=rotation_deg,
    )


# --- Internal steps ------------------------------------------------------

_COLLAPSE_AXIS = {"horizontal": 0, "vertical": 1}  # numpy axis to .mean() away to get a signal
#                                                     that varies with x ("horizontal") or y ("vertical")


def _enhance_texture(gray: np.ndarray) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    """
    Local contrast normalization + directional edge/texture enhancement.

    Returns (normalized, gx, gy): the CLAHE-normalized grayscale crop
    (used for loop-center detection), and its signed horizontal/vertical
    Sobel derivatives. Kept signed and separate (rather than collapsed
    into a single gradient-magnitude image) so downstream periodicity
    analysis isn't distorted by the frequency-doubling that a rectifying
    operation like magnitude/abs would introduce.
    """
    # Local contrast normalization: CLAHE flattens uneven lighting/fabric
    # sheen so the periodic stitch texture is comparably visible everywhere.
    clahe = cv2.createCLAHE(clipLimit=CLAHE_CLIP_LIMIT, tileGridSize=CLAHE_TILE_GRID)
    normalized = clahe.apply(gray)

    # Light denoise before differentiation to avoid amplifying sensor noise.
    blurred = cv2.GaussianBlur(normalized, (3, 3), 0)

    # Texture/edge enhancement — stitch boundaries (wale columns, course
    # rows) produce strong, regularly spaced edges along each axis.
    gx = cv2.Sobel(blurred, cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(blurred, cv2.CV_32F, 0, 1, ksize=3)
    return normalized, gx, gy


def _project(enhanced: np.ndarray, axis: int) -> np.ndarray:
    """Collapse a 2D enhanced image to a 1D signal by averaging along `axis`."""
    signal = enhanced.mean(axis=axis)
    # Remove any linear trend (e.g. uneven lighting gradient across the crop)
    # so autocorrelation isn't dominated by the DC/trend component.
    signal = detrend(signal, type="linear")
    # Light smoothing to suppress pixel-level noise while preserving the
    # coarser periodic structure we're trying to measure.
    if len(signal) > SMOOTHING_WINDOW_PX:
        signal = uniform_filter1d(signal, size=SMOOTHING_WINDOW_PX)
    return signal


def _autocorrelation_spacing(signal: np.ndarray) -> Tuple[Optional[float], float]:
    """
    Estimate the dominant periodic spacing of a 1D signal via autocorrelation.

    This is deliberately a *coarse* estimate: it has no notion of "loop"
    at all, just "some periodic edge pattern" — which is exactly why it
    can lock onto a leg-to-leg (half-repeat) or other harmonic. Treat its
    output as one candidate, not the final answer; `_reconcile_period`
    cross-checks it against loop-center evidence.

    Returns (spacing_px, strength) where strength is the normalized height
    (0..1) of the first strong autocorrelation peak — a proxy for how
    periodic the signal actually is.
    """
    n = len(signal)
    if n < 2 * MIN_PLAUSIBLE_SPACING_PX or np.std(signal) < 1e-6:
        return None, 0.0

    full_corr = correlate(signal, signal, mode="full")
    zero_lag_idx = n - 1
    autocorr = full_corr[zero_lag_idx:]  # lags 0..n-1
    if autocorr[0] <= 0:
        return None, 0.0
    autocorr_norm = autocorr / autocorr[0]

    # Only consider lags in a plausible range: at least MIN_PLAUSIBLE_SPACING_PX,
    # at most half the signal length (beyond that, too few repeats to trust).
    lo = int(MIN_PLAUSIBLE_SPACING_PX)
    hi = max(lo + 1, n // 2)
    search_region = autocorr_norm[lo:hi]
    if len(search_region) < 2:
        return None, 0.0

    peaks, props = find_peaks(search_region, prominence=0.01)
    if len(peaks) == 0:
        return None, 0.0

    # Choose the highest peak (strongest periodicity) rather than simply
    # the first — the first local max can be a minor sub-harmonic wiggle.
    best_local_idx = peaks[np.argmax(search_region[peaks])]
    spacing = float(best_local_idx + lo)
    strength = float(np.clip(search_region[best_local_idx], 0.0, 1.0))

    return spacing, strength


def _subrepeat_walk_score(
    normalized_2d: Optional[np.ndarray],
    signal: np.ndarray,
    half_lag: float,
    lag_dx: bool,
) -> float:
    """
    The course axis's structural test against a DOUBLED period -- the
    mirror image of what the template walk does for the wale axis.

    For wales the walk discriminates a fundamental from its HALF: a leg
    lattice alternates between mirror-image patches, so walking at the
    leg spacing fails outright (0.0) while the true stitch pitch walks
    (~0.7). A doubled course period is the opposite failure, and the
    walk cannot see it from the candidate itself: a true row pitch T is
    also a repeat at 2T, 3T, ..., so the walk at 2T succeeds just as
    well (measured 0.68-0.71 at both T and 2T on every fixture with a
    course truth). What separates them is the candidate's own half-lag.
    The true period's half is not a repeat at all -- adjacent half-rows
    are anti-correlated (every 1x course signal here reads ac <= -0.15
    at T/2, no peak) -- so T is REWARDED: nothing below it walks. The
    doubled period's half IS a genuine repeat (it is T), so 2T SCORES 0:
    a period whose half walks is not the fundamental.

    This function is that half-lag walk. `half_lag` is the candidate's
    half (an actual autocorrelation peak lag, per _prefer_fundamental_
    seed), and the return value is _template_match_consistency_score at
    it, with one deliberate difference: the band is
    SUBREPEAT_TEMPLATE_HEIGHT_FRACTION periods wide rather than the 1.6
    the user-anchored path was tuned with. A row template 1.6 course
    pitches wide spans barely one wale, and on knit_sample_05 that patch
    correlated with the adjacent row at 0.24-0.31 -- under the 0.35
    match floor, so the true row pitch failed the walk (0.0) while its
    double walked at 0.71, exactly backwards. Several wales of context
    (0.67-0.70 measured at 3-8 pitches wide, every course truth here)
    fix that; the crisp leg lattices this must NOT reward (what a
    rotated course axis sees) still fail at 0.00 at every width.

    Same return contract as _template_match_consistency_score: 0.5 is
    "couldn't measure", 0.0 is measured negative evidence. A caller
    treats >= SEED_HALF_TEMPLATE_MIN as "the half-lag is a genuine
    repeat, so the candidate is doubled".
    """
    return _template_match_consistency_score(
        normalized_2d, signal, half_lag, lag_dx, height_fraction=SUBREPEAT_TEMPLATE_HEIGHT_FRACTION
    )


def _prefer_fundamental_seed(
    signal: np.ndarray,
    normalized_2d: Optional[np.ndarray],
    p0: Optional[float],
    lag_dx: bool,
) -> Optional[float]:
    """
    Resolve a T-vs-2T near-tie in the coarse autocorrelation seed using
    2D template evidence — for the course axis, which (deliberately —
    see analyze_gauge's course comment) takes the seed as-is instead of
    running the v3 candidate family.

    The problem, caught by the resize metamorphic invariant: a truly
    periodic signal at period T has autocorrelation peaks at T, 2T,
    3T... of near-equal height, so which one the argmax lands on is
    decided by interpolation crumbs. On the real jersey fixture's
    course signal the T-vs-2T strength ratio measured 0.977–0.996
    across 1.25x/1.5x/2x upscales — a coin flip that fell to T at 1x
    and to 2T at every upscale, doubling the reported course spacing.

    A strength threshold ALONE cannot fix this — tried first, and the
    rotate90 invariant immediately broke it: the wale structure's
    leg-harmonic half-peak measures 0.969 of its fundamental, i.e.
    INSIDE any threshold loose enough to catch the genuine ties
    (>= 0.977). The two situations are indistinguishable in the 1D
    autocorrelation, which is this project's oldest lesson. What DOES
    separate them, measured on the real fixture before this landed, is
    the template-walk score at the half-lag (_template_match_
    consistency_score, the task-#44 machinery): a genuine repeat walks
    consistently (0.66–0.70 measured), while leg half-periods alternate
    between mirror-image patches and fail the walk outright (0.0
    measured). The 0.55 acceptance sits above the function's own 0.5
    "couldn't measure" neutral, so the seed only ever switches on
    POSITIVE 2D evidence, never on absence of evidence.

    That near-tie gate turned out to be the reason two doubled course
    seeds at NATIVE scale never descended (knit_sample_05 and 08 on
    their pinned ROIs, -52% / -48% on the scorecard): a doubled seed on
    real fabric is not a near-tie. Alternate rows differ a little
    (rowing-out), so the exact two-row repeat correlates a shade better
    than the one-row one -- half/seed strength ratios 0.92 and
    0.82-0.90 measured, under 0.95, above every legitimate non-tie. The
    descent is therefore the SUB-REPEAT test now (_subrepeat_walk_
    score): the half-lag need only be a real peak above SEED_HALF_MIN_
    STRENGTH_RATIO, and the 2D walk at it -- with a band several wales
    wide, the one-wale default having failed the true row pitch on 05
    outright -- decides. A candidate whose half walks is doubled; the
    true pitch's half is anti-correlated and never walks.

    Single step (never chains to a quarter-lag). Measured, not shipped:
    on knit_sample_05's 70% metamorphic box the seed sits at 4x, one
    step lands at 2x (98px), and a chained descent would land on the
    true 49px -- see README, "Re-run after the sub-repeat test landed".
    The descent is a no-op whenever there is no half-lag peak at all
    (every 1x course signal with a recorded truth reads ac <= -0.15 at
    T/2) or that peak is under the floor -- garter's legitimate ridge-
    pair double (half-peak ratios 0.52-0.64) and clean signals' minor
    sub-features (<= 0.47) never reach the template check at all.
    """
    if p0 is None or p0 <= 2 * MIN_PLAUSIBLE_SPACING_PX:
        return p0
    n = len(signal)
    if n < 2 * MIN_PLAUSIBLE_SPACING_PX or np.std(signal) < 1e-6:
        return p0
    full_corr = correlate(signal, signal, mode="full")
    autocorr = full_corr[n - 1 :]
    if autocorr[0] <= 0:
        return p0
    autocorr_norm = autocorr / autocorr[0]
    lo = int(MIN_PLAUSIBLE_SPACING_PX)
    hi = max(lo + 1, n // 2)
    search_region = autocorr_norm[lo:hi]
    if len(search_region) < 2:
        return p0
    peaks, _ = find_peaks(search_region, prominence=0.01)
    if len(peaks) == 0:
        return p0
    lags = peaks + lo

    def _strength_near(target: float, tolerance: float):
        candidates = [(float(l), float(search_region[p])) for p, l in zip(peaks, lags) if abs(l - target) <= tolerance]
        return max(candidates, key=lambda t: t[1]) if candidates else None

    at_seed = _strength_near(p0, max(2.0, 0.12 * p0))
    if at_seed is None:
        return p0

    # DESCENT: the seed may be a doubled period -- the sub-repeat test
    # (see _subrepeat_walk_score). Originally gated on a T-vs-2T NEAR-
    # TIE (>= AUTOCORR_SUBHARMONIC_PREFERENCE of the seed's strength),
    # which caught the resize coin-flip (0.977-0.996) and the jersey's
    # 0.96 but never reached the two doubled course seeds at native
    # scale: knit_sample_05 (T 50px at 0.449 vs 2T 100px at 0.486,
    # ratio 0.92) and knit_sample_08 (48px at 0.437 vs 105px at 0.532,
    # 0.82) -- a doubled seed on real fabric is NOT a near-tie, because
    # alternate rows genuinely differ a little (rowing-out), so the
    # exact 2-row repeat correlates a shade better than the 1-row one.
    # Strength was never the decider (see the docstring); the half-lag
    # need only be a real peak above SEED_HALF_MIN_STRENGTH_RATIO, and
    # the 2D walk at it carries the decision.
    at_half = _strength_near(p0 / 2.0, max(2.0, 0.12 * (p0 / 2.0)))
    if at_half is not None and at_half[1] >= SEED_HALF_MIN_STRENGTH_RATIO * at_seed[1]:
        half_lag = at_half[0]
        if _subrepeat_walk_score(normalized_2d, signal, half_lag, lag_dx) >= SEED_HALF_TEMPLATE_MIN:
            return half_lag

    # ASCENT: the seed may itself BE a false half-period (a leg lattice)
    # of a near-tie fundamental above it. Found via the rotate90
    # metamorphic invariant on the real knit_sample photos: at coarse
    # gauges (34-73px leg spacing) the leg lattice's autocorrelation
    # peak outright BEATS the fundamental (e.g. 0.755 vs 0.735), so the
    # raw seed lands directly on the legs -- the jersey fixture only
    # escapes because its fine 17.5px legs are partially attenuated by
    # the fixed-pixel smoothing, an accidental and unreliable
    # suppressor. Unrotated, the wale axis's candidate family climbs
    # back up; the course path (seed-as-is) cannot, so physical wale
    # structure viewed through it after rotation flips to half.
    #
    # Gate, deliberately strict on BOTH sides: the seed's own template
    # walk must return genuine NEGATIVE evidence (<= SEED_ASCEND_
    # TEMPLATE_FAIL_MAX, far below the 0.5 "couldn't measure" neutral
    # -- crisp mirror-image leg patches fail the walk outright at 0.0
    # measured), AND the double-lag must both near-tie the seed's
    # autocorrelation strength and walk well itself. A genuine repeat
    # at the seed (garter ridge rows, true course pitch, chunky-yarn
    # legs whose mirror twins correlate anyway -- 0.70 measured on two
    # real chunky samples, an honest limitation of this discriminator)
    # never ascends, because its own walk succeeds.
    at_double = _strength_near(p0 * 2.0, max(2.0, 0.12 * (p0 * 2.0)))
    if (
        at_double is not None
        and at_double[1] >= AUTOCORR_SUBHARMONIC_PREFERENCE * at_seed[1]
        and _template_match_consistency_score(normalized_2d, signal, p0, lag_dx) <= SEED_ASCEND_TEMPLATE_FAIL_MAX
        and _template_match_consistency_score(normalized_2d, signal, at_double[0], lag_dx) >= SEED_HALF_TEMPLATE_MIN
    ):
        return at_double[0]

    return p0


def _detect_peaks(signal: np.ndarray, spacing_hint: float) -> List[float]:
    """Detect individual peak positions in the projection signal for overlay drawing."""
    min_distance = max(1, int(round(spacing_hint * 0.6)))
    std = np.std(signal)
    if std < 1e-6:
        return []
    peaks, _ = find_peaks(signal, distance=min_distance, prominence=std * 0.3)
    return [float(p) for p in peaks]


def _detect_loop_centers(normalized: np.ndarray, min_separation_px: float) -> np.ndarray:
    """
    Approximate 2D knit-loop-center points within the crop, at roughly
    loop scale.

    This is a heuristic, not a trained detector. Real face-knit loops
    tend to show a small highlight where the yarn crosses over itself at
    the loop head — a compact, roughly isotropic bright spot, as opposed
    to the loop's legs, which are elongated edge/line-like features.
    We look for that specifically with a Difference-of-Gaussians (DoG)
    blob response rather than raw local brightness maxima: DoG responds
    strongly to compact blob-like features at a target scale and is
    substantially less excited by elongated edges/ridges, which is
    exactly the "complete loop head, not a leg" distinction we want. It
    will still miss loops in poor lighting/focus and can pick up
    spurious texture — it's meant as *cross-checking evidence* for
    harmonic disambiguation and overlay diagnostics, not a ground-truth
    loop segmentation.

    Returns an (N, 2) array of (x, y) in ROI-local pixel coordinates.
    Empty if the crop is too flat to support any confident blob response.
    """
    if normalized.size == 0:
        return np.empty((0, 2))

    working = normalized.astype(np.float32)

    # DoG blob response, tuned to a loop-head scale derived from the
    # separation hint (itself derived from the coarse autocorrelation
    # period — see analyze_gauge). sigma2/sigma1 = 1.6 is the standard
    # DoG approximation of a Laplacian-of-Gaussian blob detector.
    sigma1 = max(0.8, min_separation_px * 0.28)
    sigma2 = sigma1 * 1.6
    g1 = cv2.GaussianBlur(working, (0, 0), sigmaX=sigma1)
    g2 = cv2.GaussianBlur(working, (0, 0), sigmaX=sigma2)
    response = g1 - g2

    size = max(3, int(round(min_separation_px)))
    if size % 2 == 0:
        size += 1

    local_max = maximum_filter(response, size=size, mode="nearest")
    is_peak = response >= (local_max - 1e-6)

    std = float(np.std(response))
    if std < 1e-6:
        return np.empty((0, 2))
    prominent = response > (0.4 * std)

    mask = is_peak & prominent
    labeled, n_components = label(mask)
    if n_components == 0:
        return np.empty((0, 2))

    if n_components > MAX_LOOP_CENTERS:
        # Implausibly many detections usually means the crop is noisy or
        # the scale hint was off — keep only the most prominent components
        # rather than let the response (and the O(N^2) pitch estimation
        # below) balloon.
        sums = ndimage_sum(response, labeled, index=np.arange(1, n_components + 1))
        keep_labels = np.argsort(sums)[::-1][:MAX_LOOP_CENTERS] + 1
        keep_mask = np.isin(labeled, keep_labels)
        labeled = np.where(keep_mask, labeled, 0)
        component_ids = keep_labels
    else:
        component_ids = np.arange(1, n_components + 1)

    # Centroid (in the DoG response's own weighting) of each connected
    # component — collapses a small cluster of adjacent near-tied pixels
    # around one true peak into a single point, rather than reporting
    # several nearly-duplicate detections for the same loop head.
    centers = center_of_mass(response, labeled, component_ids)
    if not centers:
        return np.empty((0, 2))
    return np.array([(cx, cy) for cy, cx in centers], dtype=np.float64)


def _estimate_pitch_from_centers(
    centers: np.ndarray, axis_index: int, band_tolerance_px: float
) -> Tuple[Optional[float], float]:
    """
    Estimate lattice spacing along `axis_index` (0=x, 1=y) from a 2D
    point cloud, using only same-row/column neighbor pairs (points
    within `band_tolerance_px` on the other axis). Because a genuine
    loop center should appear once per complete loop (not once per leg),
    this nearest-neighbor spacing is direct evidence for the true
    loop-to-loop repeat, without the harmonic ambiguity a 1D edge signal
    is prone to — *when the loop-center detections themselves are clean*.
    A noisy/over-dense detection (spurious texture, not real loop heads)
    produces a nearest-neighbor spacing that's all over the place, so we
    also report how internally consistent it is; the caller should not
    trust a wildly inconsistent estimate just because a median exists.

    Returns (median_spacing, consistency) where consistency is
    1 - coefficient_of_variation, clipped to [0, 1] (1.0 = every
    neighbor pair agreed exactly; 0.0 = no usable signal at all).
    median_spacing is None if there isn't enough same-row/column
    evidence to compute anything.
    """
    if centers.shape[0] < MIN_LOOP_CENTERS_FOR_EVIDENCE:
        return None, 0.0

    other_index = 1 - axis_index
    a = centers[:, axis_index]
    b = centers[:, other_index]

    diff = a[None, :] - a[:, None]  # diff[i, j] = a[j] - a[i]
    same_band = np.abs(b[None, :] - b[:, None]) <= band_tolerance_px
    forward = np.where((diff > 1e-3) & same_band, diff, np.inf)
    nearest = forward.min(axis=1)
    nearest = nearest[np.isfinite(nearest)]

    if nearest.size < 3:
        return None, 0.0

    median = float(np.median(nearest))
    if median <= 0:
        return None, 0.0
    cv = float(np.std(nearest) / median)
    consistency = float(np.clip(1.0 - cv, 0.0, 1.0))
    return median, consistency


def _fold_consistency(signal: np.ndarray, period: float, min_plausible: float) -> float:
    """
    Stack `signal` into consecutive chunks of length `period` and measure
    how self-similar those chunks are to each other (mean pairwise
    correlation between consecutive chunks).

    A genuine structural repeat (one complete V-loop) reproduces nearly
    the same waveform shape every period, so its chunks correlate
    strongly. A period that instead isolates one leg of a V misaligns:
    consecutive "repeats" at that spacing are actually the alternating
    LEFT and RIGHT legs of the true loop — structurally different shapes,
    typically opposite gradient polarity — so they correlate poorly with
    each other, even though the coarse autocorrelation can still show a
    strong peak there (autocorrelation only measures energy at a lag, not
    whether the repeated unit is structurally the same each time).

    Returns a score in [0, 1] (negative correlation — literally
    mirror-opposite shapes, the classic leg-vs-leg case — maps to 0). 0.0
    if there isn't enough signal to say anything.
    """
    if period < min_plausible or period <= 0 or signal.size == 0:
        return 0.0
    n_chunks = int(len(signal) // period)
    if n_chunks < 3:
        return 0.0
    chunks = []
    for i in range(n_chunks):
        start = int(round(i * period))
        end = int(round(start + period))
        if end > len(signal):
            break
        chunk = signal[start:end]
        if len(chunk) >= 3:
            chunks.append(chunk)
    if len(chunks) < 3:
        return 0.0
    target_len = min(len(c) for c in chunks)
    if target_len < 3:
        return 0.0
    chunks = [c[:target_len] for c in chunks]
    correlations = []
    for a, b in zip(chunks[:-1], chunks[1:]):
        if np.std(a) < 1e-9 or np.std(b) < 1e-9:
            continue
        r = float(np.corrcoef(a, b)[0, 1])
        if not math.isnan(r):
            correlations.append(r)
    if not correlations:
        return 0.0
    return float(np.clip(float(np.mean(correlations)), 0.0, 1.0))


@dataclass
class _PeriodDecision:
    period: Optional[float]
    candidates: List[float]
    reason: str
    corrected: bool   # True if the final period differs from the raw autocorrelation estimate
    validated: bool    # True if independent loop-center evidence was actually available/used
    candidate_details: List[CandidateInfo] = field(default_factory=list)
    # False when a loop-center pitch WAS offered and was set aside because it
    # agreed with no member of the candidate family (see _reconcile_period's
    # center_log_tolerance) -- the caller then draws positions from the 1D
    # signal, as it does when no pitch was offered at all.
    center_pitch_used: bool = True


def _labeled_candidates(p0: float, min_plausible: float) -> List[Tuple[float, str]]:
    """The 0.5x/1x/2x harmonic family for p0, each tagged with its harmonic
    label, deduplicated by rounded value (first label wins), filtered to
    plausible spacings, and sorted ascending. This is the one place that
    generates candidates — every override elsewhere only ever picks among
    these, never invents a value."""
    specs = [(p0 / 2.0, "0.5x"), (p0, "1x"), (p0 * 2.0, "2x")]
    seen = {}
    for value, label_ in specs:
        if value < min_plausible:
            continue
        key = round(value, 3)
        if key not in seen:
            seen[key] = label_
    return sorted((value, label_) for value, label_ in seen.items())


def _reconcile_period(
    p0: Optional[float],
    p_centers: Optional[float],
    min_plausible: float,
    signal: Optional[np.ndarray] = None,
    center_log_tolerance: Optional[float] = None,
) -> _PeriodDecision:
    """
    Decide the final period for one direction, given:
      - p0: the coarse autocorrelation-based estimate (prone to locking
        onto a harmonic — e.g. a loop's leg-to-leg spacing instead of the
        true loop-to-loop repeat).
      - p_centers: an independent estimate from loop-center nearest-
        neighbor spacing (harmonic-free evidence for the *complete loop*
        repeat, when available).
      - signal: when given, enables the fold-consistency structural check
        (see `_fold_consistency`) as a second, differently-grounded vote.
        Passed only for the wale axis (see `analyze_gauge`) — course
        periodicity doesn't have the V-leg-symmetry failure mode this
        targets, and this keeps course detection byte-for-byte unchanged.

      - center_log_tolerance: when given, the loop-center pitch may only
        CORROBORATE a member of the 0.5x/1x/2x family -- pick the one it
        agrees with within this log-ratio -- and never pull the pick to a
        harmonic it does not itself match. A pitch further than this from
        EVERY candidate is not evidence about this family at all (noise
        from an over-dense detection, or the detector's own minimum-
        separation floor: see the course note in analyze_gauge) and is set
        aside, exactly as if none had been offered; the decision says so
        and reports center_pitch_used=False. `_analyze_direction` passes
        HARMONIC_MATCH_LOG_TOLERANCE, the same ~1.4x the v3 scorer's
        _center_pitch_agreement uses for the wale axis. None keeps the
        original contract (nearest candidate on a log scale, whatever the
        distance), which the unit tests pin.

    Rather than trusting p0's strongest autocorrelation peak outright,
    explicitly evaluate 0.5x / 1x / 2x of it and prefer whichever
    candidate the available structural evidence actually supports.
    """
    if p0 is None and p_centers is None:
        return _PeriodDecision(None, [], "no periodicity detected", False, False)

    if p0 is None:
        period = round(p_centers, 3)
        return _PeriodDecision(
            p_centers,
            [period],
            "no autocorrelation period found; used loop-center spacing directly",
            False,
            True,
            [CandidateInfo(period, "1x", None, True)],
        )

    labeled = _labeled_candidates(p0, min_plausible)
    if not labeled:
        labeled = [(round(p0, 3), "1x")]
    candidates = [c for c, _ in labeled]
    harmonic_of = dict(labeled)

    fold_scores: dict = {}
    if signal is not None:
        fold_scores = {c: _fold_consistency(signal, c, min_plausible) for c in candidates}

    p0_key = min(candidates, key=lambda c: abs(c - round(p0, 3)))

    # Agreement gate (see the docstring): a loop-center pitch that matches
    # none of the family within center_log_tolerance is set aside here, so
    # the branch below sees exactly what it sees when no pitch was offered.
    center_pitch_note: Optional[str] = None
    if (
        center_log_tolerance is not None
        and p_centers is not None
        and p_centers >= min_plausible
    ):
        nearest = min(candidates, key=lambda c: abs(math.log(c / p_centers)))
        gap = abs(math.log(nearest / p_centers))
        if gap > center_log_tolerance:
            center_pitch_note = (
                f"loop-center spacing ({p_centers:.1f}px) matched none of the 0.5x/1x/2x candidates "
                f"({', '.join(f'{c:.1f}' for c in candidates)}px) -- the nearest, {nearest:.1f}px, is "
                f"{math.exp(gap):.2f}x away against a {math.exp(center_log_tolerance):.2f}x agreement "
                f"tolerance -- so it is not evidence about this family and was not used; the "
                f"autocorrelation period ({p0:.1f}px) stands as-is (may be a harmonic — treat with caution)"
            )
            p_centers = None

    # The single most fold-consistent candidate (a genuine complete-loop
    # repeat should reproduce nearly the same waveform shape every period;
    # a leg-locked period alternates between the two, structurally
    # different, legs and correlates poorly with itself). Only trusted
    # as a *candidate* for overriding something else if it clears an
    # absolute bar — a weak best-of-three shouldn't override anything.
    best_fold_candidate = None
    best_fold_score = None
    if fold_scores and len(candidates) > 1:
        cand = max(candidates, key=lambda c: fold_scores[c])
        if fold_scores[cand] >= FOLD_CONSISTENCY_MIN_TRUST:
            best_fold_candidate, best_fold_score = cand, fold_scores[cand]

    def _fold_override_for(current: float) -> Optional[float]:
        """Whichever candidate fold-consistency prefers over `current`,
        if it clearly beats `current`'s own score — evaluated fresh at
        each decision point (against p0 with no loop-center evidence,
        or against whatever loop-center evidence separately picked),
        never just once against the raw estimate. That distinction is
        what catches the loop-center pipeline itself "confirming" a
        leg-locked period (see the p_centers branch below)."""
        if best_fold_candidate is None or best_fold_candidate == current:
            return None
        if best_fold_score - fold_scores.get(current, 0.0) >= FOLD_CONSISTENCY_MARGIN:
            return best_fold_candidate
        return None

    def _details(selected: float) -> List[CandidateInfo]:
        return [
            CandidateInfo(c, harmonic_of[c], fold_scores.get(c), c == selected) for c in candidates
        ]

    if p_centers is None or p_centers < min_plausible:
        fold_override = _fold_override_for(p0_key)
        if fold_override is not None:
            reason = (
                f"autocorrelation period ({p0:.1f}px) was structurally inconsistent with itself "
                f"across repeats (fold-consistency {fold_scores[p0_key]:.2f}) — consistent with "
                f"isolating one leg of a V-shaped loop rather than the complete loop; corrected to "
                f"{fold_override:.1f}px (fold-consistency {fold_scores[fold_override]:.2f}), the "
                f"candidate whose repeats actually look like each other"
            )
            corrected = abs(math.log(fold_override / p0)) > 0.05
            return _PeriodDecision(
                fold_override, candidates, reason, corrected, True, _details(fold_override),
                center_pitch_used=False,
            )
        return _PeriodDecision(
            p0,
            candidates,
            center_pitch_note
            or "no independent loop-center evidence available; used the autocorrelation period as-is "
            "(may be a harmonic — treat with caution)",
            False,
            False,
            _details(p0_key),
            center_pitch_used=False,
        )

    # Pick whichever harmonic candidate is closest to the loop-center
    # pitch on a log scale (harmonics are multiplicative, not additive).
    p_centers_pick = min(candidates, key=lambda c: abs(math.log(c / p_centers)))
    best = p_centers_pick

    # The loop-center detection scale is itself seeded from p0 (see
    # analyze_gauge), so on some real photos it inherits the same
    # too-fine bias it's meant to catch — loop-center evidence can end up
    # "confirming" a leg-locked period. Check fold-consistency against
    # whatever loop-center evidence just picked (not against p0 — that
    # comparison was already tried above and can trivially agree with p0
    # while still being wrong once p_centers pulls `best` somewhere else).
    fold_override = _fold_override_for(p_centers_pick)
    overridden_by_fold = fold_override is not None
    if overridden_by_fold:
        best = fold_override

    corrected = abs(math.log(best / p0)) > 0.05  # >5% off p0 counts as "not the raw estimate"

    if overridden_by_fold:
        reason = (
            f"loop-center evidence pointed to {p_centers_pick:.1f}px, but that period was "
            f"structurally inconsistent with itself across repeats (fold-consistency "
            f"{fold_scores.get(p_centers_pick, 0.0):.2f}) — likely the loop-center detector "
            f"inherited the same leg-scale bias it was meant to catch; corrected to {best:.1f}px "
            f"instead (fold-consistency {fold_scores[best]:.2f})"
        )
    elif not corrected:
        reason = (
            f"autocorrelation period ({p0:.1f}px) matches loop-center spacing "
            f"({p_centers:.1f}px) — treated as the full-loop repeat"
        )
    else:
        ratio = best / p0
        if ratio > 1.0:
            # best (corrected) > p0: the raw estimate was too FINE — the
            # classic "locked onto a sub-loop feature" case, e.g. one leg
            # of a V-shaped loop instead of the whole loop.
            reason = (
                f"autocorrelation period ({p0:.1f}px) looked like a sub-loop harmonic "
                f"(e.g. one leg of a V-shaped loop); corrected up to {best:.1f}px to match "
                f"loop-center spacing ({p_centers:.1f}px)"
            )
        else:
            # best (corrected) < p0: the raw estimate was too COARSE —
            # e.g. it skipped every other loop.
            reason = (
                f"autocorrelation period ({p0:.1f}px) looked like a doubled repeat "
                f"(skipped every other loop); corrected down to {best:.1f}px to match "
                f"loop-center spacing ({p_centers:.1f}px)"
            )

    return _PeriodDecision(best, candidates, reason, corrected, True, _details(best))


def _cluster_positions(coords: np.ndarray, period: float) -> List[float]:
    """
    Group nearby 1D coordinates (e.g. the x-coordinates of all detected
    loop centers, for wale-column positions) into row/column groups at
    roughly `period` spacing, and return each group's mean position.
    This is what actually produces "one marker per complete wale
    column" / "one marker per complete course row" rather than one
    marker per raw detected point.
    """
    if coords.size == 0:
        return []
    sorted_coords = np.sort(coords)
    threshold = max(period * 0.5, 1.0)
    groups: List[List[float]] = [[float(sorted_coords[0])]]
    for c in sorted_coords[1:]:
        if c - groups[-1][-1] <= threshold:
            groups[-1].append(float(c))
        else:
            groups.append([float(c)])
    return [float(np.mean(g)) for g in groups]


def _canonical_sign_signal(signal: np.ndarray) -> np.ndarray:
    """
    Flip the projected 1D signal's global sign, if needed, so its
    skewness is non-negative -- making the LANDMARK that peak detection
    locks onto invariant under image mirroring and 90-degree rotation.

    Why this exists (found by the metamorphic rotate90 invariant, and
    initially misdiagnosed as a position-source asymmetry): the 1D
    signals are projections of SIGNED Sobel derivatives -- deliberately
    signed, see _enhance_texture, because rectifying with abs() would
    frequency-double the periodicity analysis. But a horizontal mirror
    (for the wale axis) or a 90-degree rotation (mapping one axis onto
    the other) negates the mapped derivative, so the transformed signal
    is the NEGATED reversal of the original (measured: correlation
    -0.9999 on the real jersey fixture). Peak detection on a negated
    signal locks onto the opposite edge of each ridge -- the valleys --
    and on an asymmetric stitch profile the valley lattice refines to a
    measurably different spacing than the peak lattice (24.0px vs
    25.1px, 4.5%, on the real fixture's course structure).

    Multiplying by the sign of the skewness picks the same physical
    edge either way: skew(-s) = -skew(s), so original and transformed
    signals canonicalize to exact reversals of each other, whose peak
    lattices mirror exactly. A near-zero skew makes the choice
    unstable, but also harmless: a sign-symmetric profile's peak and
    valley lattices refine identically, which is precisely why the
    wale axis passed the mirror invariant while the more asymmetric
    course profile failed rotate90.

    Global sign flip only -- never abs() -- so no frequency doubling is
    introduced, and autocorrelation-based candidate selection (which is
    inherently sign-invariant) is unaffected. Applied ONLY where
    positions are extracted for refinement/overlay; the candidate-
    scoring internals keep the raw signal, since re-anchoring their
    evidence would shift calibrated selection scores for no invariance
    benefit.
    """
    centered = signal - float(np.mean(signal))
    if float(np.mean(centered**3)) < 0:
        return -signal
    return signal


def _refine_spacing_from_positions(positions: List[float], period: float) -> Tuple[float, float]:
    """
    Try to refine a candidate period into a sub-pixel-accurate spacing
    using the actually-detected peak positions, without letting noisy
    peak detection silently overrule an already-evidence-selected period.

    `_detect_peaks` is tuned for overlay drawing, not measurement -- on a
    clean synthetic signal its gaps cluster tightly around `period` and
    refining toward their mean is a strict improvement. On a real photo it
    can occasionally miss a peak (inflating the gaps on both sides toward
    a multiple of the period) or insert a spurious one (deflating a gap
    toward ~0.5x). Two generations of this function have dealt with that:

    1. The original unconditionally averaged ALL gaps -- on a real jersey
       crop that silently overwrote a correctly-selected 35px candidate
       with 43px (~23% inflation) from a handful of missed-peak gaps.
    2. The first fix gated the mean-of-all-gaps result against the
       candidate (SPACING_REFINEMENT_MAX_LOG_DEVIATION), which stopped
       the catastrophic overwrite but kept the fragile estimator: any
       single missed/spurious position still tilted the mean, and WHICH
       boundary positions get detected depends on the crop's phase. The
       metamorphic mirror invariant caught the consequence: mirroring the
       real jersey fixture selected the SAME 35.0px candidate yet refined
       to 37.2 one way and 34.4 the other (+/-2.3px, opposite
       directions), because the two runs detected slightly different
       boundary positions and mean-of-all-gaps has no defense.

    Current estimator -- per-step-normalized gaps: each consecutive gap g
    is assigned k = round(g / period) whole periods; a gap only counts if
    k >= 1 AND its per-step value g/k is within the SAME log tolerance of
    the candidate that the old design applied once at the end
    (|ln((g/k)/period)| <= SPACING_REFINEMENT_MAX_LOG_DEVIATION). The
    refined spacing is sum(g)/sum(k) over accepted gaps. Properties, all
    verified against the real fixture's actual detected positions before
    this landed:
      - a missed peak's ~2x gap now CONTRIBUTES correctly (k=2) instead
        of poisoning the mean;
      - a spurious insertion's two ~0.5x gaps are rejected (ln 0.5 is far
        outside the band), as are ambiguous ~1.5x gaps under either
        rounding (ln 0.75 and ln 1.5 both fall outside);
      - the gap multiset is reversal-invariant, so identical detections
        mirror to identical spacing exactly, and the one-position
        boundary differences that remain moved the real-fixture mirror
        disagreement from 8.2% to 0.6%;
      - because every accepted per-step value lies within the log band
        around the candidate, their weighted mean does too -- the
        refinement structurally cannot wander off the evidence-selected
        candidate (the final gate below is kept as belt-and-braces).

    Returns (spacing_px, spacing_consistency) -- consistency is 0.0
    whenever no refinement was attempted or accepted.
    """
    if len(positions) < MIN_PEAKS_FOR_GOOD_CONFIDENCE or period <= 0:
        return period, 0.0
    diffs = np.diff(sorted(positions))
    diffs = diffs[diffs >= MIN_PLAUSIBLE_SPACING_PX]
    if len(diffs) == 0:
        return period, 0.0
    steps = np.round(diffs / period)
    per_step = diffs / np.maximum(steps, 1.0)
    accepted = (steps >= 1) & (
        np.abs(np.log(per_step / period)) <= SPACING_REFINEMENT_MAX_LOG_DEVIATION
    )
    if not np.any(accepted):
        return period, 0.0
    refined = float(np.sum(diffs[accepted]) / np.sum(steps[accepted]))
    if refined <= 0 or abs(math.log(refined / period)) > SPACING_REFINEMENT_MAX_LOG_DEVIATION:
        return period, 0.0
    kept = per_step[accepted]
    cv = float(np.std(kept) / np.mean(kept)) if np.mean(kept) > 0 else 1.0
    spacing_consistency = float(np.clip(1.0 - cv, 0.0, 1.0))
    return refined, spacing_consistency


def _trusted_center_pitch(
    loop_centers: np.ndarray, center_axis_index: int, band_tolerance_px: float
) -> Optional[float]:
    """
    Loop-center nearest-neighbor pitch along one axis, gated by
    consistency. A median exists even for pure noise (over-detected
    spurious texture, not real loop heads) — only trust it as structural
    evidence if the neighbor spacings that produced it actually agree
    with each other. Otherwise this would "correct" an already-good
    autocorrelation estimate using noise.
    """
    if loop_centers.shape[0] < MIN_LOOP_CENTERS_FOR_EVIDENCE:
        return None
    median, consistency = _estimate_pitch_from_centers(loop_centers, center_axis_index, band_tolerance_px)
    if median is not None and consistency >= MIN_CENTER_CONSISTENCY:
        return median
    return None


def _finalize_axis(
    period: float,
    signal: np.ndarray,
    loop_centers: np.ndarray,
    center_axis_index: int,
    p_centers: Optional[float],
    candidates_px: List[float],
    selected_reason: str,
    structural_score: float,
    candidate_details: Optional[List[CandidateInfo]] = None,
) -> AxisResult:
    """
    Turn a chosen period into the actual reported AxisResult: overlay
    positions, refined spacing, and a confidence score. Shared by the
    normal per-axis reconciliation path and by `_cross_check_density`,
    which can pick a different (but still axis-plausible) period after
    the fact.
    """
    # Prefer positions clustered directly from loop-center evidence
    # (grounded in actual detected loop features, satisfying "one marker
    # per complete loop repeat") when there's enough of it; otherwise
    # fall back to peak-picking on the 1D signal, tuned to the period.
    if p_centers is not None:
        positions = _cluster_positions(loop_centers[:, center_axis_index], period)
        position_source = "loop-center clustering"
    else:
        positions = _detect_peaks(_canonical_sign_signal(signal), period)
        position_source = "1D edge-signal peak detection (no loop-center evidence available)"

    spacing_px, spacing_consistency = _refine_spacing_from_positions(positions, period)

    peak_count_score = float(np.clip(len(positions) / (MIN_PEAKS_FOR_GOOD_CONFIDENCE * 2), 0.0, 1.0))

    # Coarse autocorrelation "strength" is still informative (a very weak
    # peak means the whole signal was marginal), so blend it in, but
    # weight structural validation explicitly via the caller-supplied score.
    _, autocorr_strength = _autocorrelation_spacing(signal)
    confidence = float(
        np.clip(
            0.4 * autocorr_strength + 0.25 * spacing_consistency + 0.15 * peak_count_score + 0.2 * structural_score,
            0.0,
            1.0,
        )
    )

    message = ""
    if len(positions) < MIN_PEAKS_FOR_GOOD_CONFIDENCE:
        message = "Few repeating loops detected; spacing estimate is low-confidence."
    elif structural_score < 0.6:
        message = "Could not independently confirm this against loop-center evidence; treat with caution."

    return AxisResult(
        spacing_px=round(spacing_px, 3),
        positions_px=positions,
        confidence=round(confidence, 3),
        message=message,
        candidates_px=candidates_px,
        selected_reason=f"{selected_reason} (positions from {position_source})",
        candidate_details=candidate_details or [],
    )


def _analyze_direction(
    signal: np.ndarray,
    p0: Optional[float],
    p_centers: Optional[float],
    loop_centers: np.ndarray,
    center_axis_index: int,
    use_fold_consistency: bool = False,
    center_log_tolerance: Optional[float] = HARMONIC_MATCH_LOG_TOLERANCE,
) -> AxisResult:
    decision = _reconcile_period(
        p0, p_centers, MIN_PLAUSIBLE_SPACING_PX, signal=signal if use_fold_consistency else None,
        center_log_tolerance=center_log_tolerance,
    )
    # A loop-center pitch the reconciliation set aside (it agreed with no
    # candidate) is set aside for the overlay positions too: one decision
    # about that evidence, not two.
    if not decision.center_pitch_used:
        p_centers = None

    if decision.period is None:
        return AxisResult(
            spacing_px=None,
            positions_px=[],
            confidence=0.0,
            message="No reliable periodicity detected along this axis.",
            candidates_px=decision.candidates,
            selected_reason=decision.reason,
        )

    if decision.validated and not decision.corrected:
        structural_score = 1.0
    elif decision.validated and decision.corrected:
        structural_score = 0.85
    else:
        structural_score = 0.55

    return _finalize_axis(
        decision.period,
        signal,
        loop_centers,
        center_axis_index,
        p_centers,
        decision.candidates,
        decision.reason,
        structural_score,
        decision.candidate_details,
    )


def _cross_check_density(
    wale: AxisResult,
    course: AxisResult,
    loop_centers: np.ndarray,
    wale_center_axis: int,
    course_center_axis: int,
    wale_p_centers: Optional[float],
    course_p_centers: Optional[float],
    wale_signal: np.ndarray,
    course_signal: np.ndarray,
    roi_area: float,
) -> Tuple[AxisResult, AxisResult]:
    """
    Second, genuinely independent structural constraint: whole-ROI loop
    DENSITY. N detected loop centers spread across an ROI of area A should
    occupy roughly N x (wale_pitch x course_pitch) of that area — one
    repeat cell per loop. This exists because the per-axis check in
    `_reconcile_period` isn't fully independent of the harmonic error it's
    meant to catch: the loop-center detection *scale* is itself seeded
    from the coarse autocorrelation period (see `analyze_gauge`), so on
    real photos both signals can end up agreeing on the same wrong
    (typically too-fine, "half a loop") period. Density doesn't share that
    dependency, so it can catch cases the per-axis check alone missed.

    If the reconciled cell area is a clear mismatch against density, look
    at whether WALE's own already-computed 0.5x/1x/2x candidates contains
    a value that resolves it — never an invented multiplier, and never a
    value wale's own harmonic analysis hadn't already flagged as
    plausible. Deliberately WALE-ONLY (course is never substituted here):
    see the note above the per-axis search loop below for why trying
    course too let a correct course pick get overwritten to compensate
    for an unrelated wale-axis error.
    """
    n = loop_centers.shape[0]
    if n < MIN_LOOP_CENTERS_FOR_EVIDENCE or wale.spacing_px is None or course.spacing_px is None or roi_area <= 0:
        return wale, course

    # Gate: this override may only fire when wale's own v0.3 evidence-scorer
    # pick was itself a near-tie -- never when it was decisive. Real bug this
    # closes (knit_sample_01, traced directly): evidence scored the correct
    # 85.0px candidate at 0.650 against the wrong 0.5x harmonic's 0.553 -- a
    # 0.097 margin, comfortably decisive -- and this override still replaced
    # it with the wrong one anyway. See DENSITY_OVERRIDE_MAX_EVIDENCE_MARGIN's
    # own comment for where that threshold came from. Ranks by evidence_score
    # exactly like _analyze_axis_v3's own uncertain-margin check does; if
    # fewer than two candidates carry a score (e.g. hand-built CandidateInfo
    # in older tests), there's nothing to gate on and the override proceeds
    # exactly as it always has.
    scored = sorted(
        (d for d in wale.candidate_details if d.evidence_score is not None),
        key=lambda d: d.evidence_score, reverse=True,
    )
    if len(scored) >= 2:
        margin = scored[0].evidence_score - scored[1].evidence_score
        if margin >= DENSITY_OVERRIDE_MAX_EVIDENCE_MARGIN:
            return wale, course  # decisive pick -- density doesn't get a vote
    # Nor does it get a vote once the leg-slant signal has NAMED the
    # stitch pitch (see _orientation_fundamental): the harmonic question
    # density exists to re-ask is then already answered by evidence
    # that, unlike the loop-center count, does not inherit the leg-scale
    # bias this docstring describes.
    if any(d.orientation_fundamental for d in wale.candidate_details):
        return wale, course

    expected_cell_area = roi_area / n
    actual_cell_area = wale.spacing_px * course.spacing_px
    if expected_cell_area <= 0 or actual_cell_area <= 0:
        return wale, course

    log_ratio = math.log(actual_cell_area / expected_cell_area)
    if abs(log_ratio) < DENSITY_MISMATCH_LOG_THRESHOLD:
        return wale, course  # cell area already plausible given loop density

    # Try each axis's own candidates (never the other axis's, never an
    # arbitrary value) as a replacement for that axis's current pick,
    # holding the other axis fixed, and find the best fix *within each
    # axis independently* first.
    #
    # WALE ONLY: this used to also try substituting a course candidate,
    # but that let a genuinely correct course pick get "corrected" into a
    # wrong one purely to compensate for an unrelated wale-axis error --
    # since the density equation (candidate * other_spacing) is symmetric,
    # if wale's own candidate family didn't happen to contain a value
    # close enough to fully close the gap, the search would find a
    # doubled/halved COURSE candidate that closed it instead, on a real
    # photo where course was already right. Confirmed as the cause of a
    # real regression (course flipped from ~6.87 to ~3.47 c/in on a real
    # jersey photo) -- see the module docstring. Wale is the axis still
    # known to have a harmonic-lock-on problem; course is not, so only
    # wale's own candidates are ever tried as a substitute.
    per_axis_best: dict = {}  # which -> (abs_log_ratio, candidate)
    for which, axis_result, other_spacing in (
        ("wale", wale, course.spacing_px),
    ):
        # Where fold-consistency data exists (wale axis), a candidate it
        # already flagged as structurally inconsistent with itself (i.e.
        # likely one leg of a V, not a complete loop) is excluded outright
        # -- density agreeing with loop-center counts that inherited the
        # same leg-scale bias shouldn't be able to talk this back into a
        # candidate direct structural evidence already rejected.
        fold_lookup = {d.period_px: d.fold_consistency for d in axis_result.candidate_details}
        for candidate in axis_result.candidates_px:
            if abs(candidate - axis_result.spacing_px) < 1e-6:
                continue
            fold_score = fold_lookup.get(candidate)
            if fold_score is not None and fold_score < FOLD_CONSISTENCY_MIN_TRUST:
                continue
            trial_cell_area = candidate * other_spacing
            if trial_cell_area <= 0:
                continue
            trial_log_ratio = abs(math.log(trial_cell_area / expected_cell_area))
            current = per_axis_best.get(which)
            if current is None or trial_log_ratio < current[0]:
                per_axis_best[which] = (trial_log_ratio, candidate)

    candidates_by_axis = {
        which: (ratio, cand) for which, (ratio, cand) in per_axis_best.items() if ratio < DENSITY_MISMATCH_LOG_THRESHOLD
    }
    if not candidates_by_axis:
        return wale, course  # nothing among wale's own candidates actually helps

    _, candidate = candidates_by_axis["wale"]
    note = (
        f"Density cross-check corrected this to {candidate:.1f}px: the previously reconciled "
        f"wale x course cell area didn't match how many loop centers were actually detected "
        f"across the ROI, and {candidate:.1f}px is a harmonic candidate this axis's own "
        f"autocorrelation already considered."
    )

    updated = _finalize_axis(
        candidate, wale_signal, loop_centers, wale_center_axis, wale_p_centers,
        wale.candidates_px, note, structural_score=0.75,
        candidate_details=_reselect_candidate(wale.candidate_details, candidate),
    )
    return updated, course


def _reselect_candidate(details: List[CandidateInfo], new_period: float) -> List[CandidateInfo]:
    """Return a copy of `details` with `selected` flipped to whichever
    entry matches `new_period` — used when a later stage (density
    cross-check) picks a different candidate than the per-axis
    reconciliation did, so the diagnostics stay consistent with the
    actual final answer. Preserves every field (including the v0.3
    scoring breakdown, when present) via dataclasses.replace -- only
    `selected` changes."""
    return [replace(d, selected=abs(d.period_px - new_period) < 1e-6) for d in details]


# --- v0.3: rotation normalization, 2D periodicity, multi-patch consensus,
#     and the unified candidate-scoring system -----------------------------


def _normalize_rotation(
    gray: np.ndarray, wale_direction: Direction, course_direction: Direction
) -> Tuple[float, np.ndarray]:
    """
    Search a small range of rotation angles and return whichever one
    produces the strongest COMBINED 1D periodicity signal along both the
    wale and course directions -- i.e. de-tilt the crop just enough that
    "wale direction" and "course direction" line up cleanly with the
    image's x/y axes before periodicity analysis runs.

    This does NOT replace the user's manual orientation control (that
    still decides which axis is which, authoritatively -- see
    analyze_gauge); it only compensates for a few degrees of camera/
    fabric tilt around that. It does not attempt full perspective
    correction (a tilted-but-planar fabric is a very different problem
    from a genuinely perspective-distorted photo) -- see the module
    docstring and README for that as documented future work.

    Returns (angle_deg, rotated_gray). angle_deg is 0.0 (and rotated_gray
    is just `gray`) when the crop is too small to safely rotate/crop, or
    when no tested angle beat the unrotated baseline.
    """
    h, w = gray.shape[:2]
    if h < MIN_ROI_DIM_FOR_ROTATION_PX or w < MIN_ROI_DIM_FOR_ROTATION_PX:
        return 0.0, gray

    def _combined_strength(g: np.ndarray) -> float:
        _, gx, gy = _enhance_texture(g)
        wale_source = gx if wale_direction == "horizontal" else gy
        course_source = gx if course_direction == "horizontal" else gy
        wale_sig = _project(wale_source, axis=_COLLAPSE_AXIS[wale_direction])
        course_sig = _project(course_source, axis=_COLLAPSE_AXIS[course_direction])
        _, s1 = _autocorrelation_spacing(wale_sig)
        _, s2 = _autocorrelation_spacing(course_sig)
        return s1 + s2

    center = (w / 2.0, h / 2.0)
    best_angle = 0.0
    best_strength = _combined_strength(gray)

    angle = -ROTATION_SEARCH_DEG
    while angle <= ROTATION_SEARCH_DEG + 1e-6:
        if abs(angle) > 1e-6:
            rot_matrix = cv2.getRotationMatrix2D(center, angle, 1.0)
            rotated = cv2.warpAffine(
                gray, rot_matrix, (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT101
            )
            strength = _combined_strength(rotated)
            if strength > best_strength:
                best_strength = strength
                best_angle = angle
        angle += ROTATION_STEP_DEG

    if abs(best_angle) < 1e-6:
        return 0.0, gray

    rot_matrix = cv2.getRotationMatrix2D(center, best_angle, 1.0)
    rotated_gray = cv2.warpAffine(
        gray, rot_matrix, (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT101
    )
    return float(best_angle), rotated_gray


def _two_d_autocorrelation(img: np.ndarray) -> np.ndarray:
    """
    Full 2D autocorrelation of `img` via FFT (Wiener-Khinchin theorem),
    centered (fftshift) so the zero-lag peak sits at the array's own
    center. This is "does the whole 2D texture repeat here" evidence --
    richer than two independent 1D projections, since it can confirm (or
    fail to confirm) a candidate (dx, dy) repeat directly against the
    real 2D image rather than a collapsed, direction-blind average.
    """
    arr = img.astype(np.float64)
    arr = arr - arr.mean()
    spectrum = np.fft.fft2(arr)
    power = spectrum * np.conj(spectrum)
    ac = np.fft.ifft2(power).real
    return np.fft.fftshift(ac)


def _sample_2d_support(ac2d: np.ndarray, dx: float, dy: float) -> float:
    """
    Normalized 2D autocorrelation value at lag (dx, dy) from the zero-lag
    center, in [0, 1] (bilinear-interpolated; clipped since noise can
    push interpolated values slightly outside that range).
    """
    if ac2d.size == 0:
        return 0.0
    h, w = ac2d.shape[:2]
    cy, cx = h / 2.0, w / 2.0
    zero_lag = ac2d[int(round(cy)), int(round(cx))]
    if zero_lag <= 0:
        return 0.0
    y, x = cy + dy, cx + dx
    if y < 0 or y > h - 1 or x < 0 or x > w - 1:
        return 0.0
    value = map_coordinates(ac2d, [[y], [x]], order=1, mode="nearest")[0]
    return float(np.clip(value / zero_lag, 0.0, 1.0))


def _patch_period_estimates(
    source: np.ndarray, collapse_axis: int, n_patches: int, overlap: float
) -> List[float]:
    """
    Split `source` (a 2D signed-gradient array) into `n_patches`
    overlapping bands along the SAME dimension being averaged away by
    the projection (i.e. each band is a different subset of the rows/
    columns that get collapsed into the 1D signal), run the same 1D
    autocorrelation-based period estimate independently in each band,
    and return whichever estimates were plausible.

    This is the "several overlapping sub-regions" cross-check: a genuine
    textile repeat should show up consistently across different parts of
    the ROI; a spurious one -- or one only true in part of the ROI, e.g.
    from mild perspective distortion -- won't.
    """
    band_dim = collapse_axis
    total = source.shape[band_dim]
    if n_patches < 2 or total < MIN_PATCH_DIM_PX * 2:
        return []
    band_len = max(MIN_PATCH_DIM_PX, int(total / (1 + (n_patches - 1) * (1 - overlap))))
    step = max(1, int(band_len * (1 - overlap)))
    periods: List[float] = []
    start = 0
    seen = 0
    while start < total and seen < n_patches:
        end = min(start + band_len, total)
        if end - start >= MIN_PATCH_DIM_PX:
            patch = source[start:end, :] if band_dim == 0 else source[:, start:end]
            sig = _project(patch, axis=collapse_axis)
            p, strength = _autocorrelation_spacing(sig)
            if p is not None and strength > 0.05:
                periods.append(p)
        start += step
        seen += 1
    return periods


def _closeness_log(a: float, b: float, scale: float = CLOSENESS_LOG_SCALE) -> float:
    """1.0 when a==b, smoothly falling off as their ratio moves away from
    1 on a log scale (harmonics/scale mismatches are multiplicative, not
    additive, so a log-scale falloff treats "2x off" consistently
    regardless of the absolute pixel scale)."""
    if a <= 0 or b <= 0:
        return 0.0
    return float(math.exp(-abs(math.log(a / b)) / scale))


def _patch_consensus_score(patch_periods: List[float], candidate: float) -> float:
    """How well `candidate` agrees with the robust median of independent
    per-patch period estimates, weighted by how tightly those patches
    agree with each other in the first place (a "consensus" built from
    wildly disagreeing patches isn't worth much)."""
    if len(patch_periods) < 2:
        return 0.0
    median = float(np.median(patch_periods))
    if median <= 0:
        return 0.0
    closeness = _closeness_log(candidate, median)
    mad = float(np.median(np.abs(np.array(patch_periods) - median)))
    internal_agreement = float(np.clip(1.0 - (mad / median), 0.0, 1.0))
    return float(np.clip(0.6 * closeness + 0.4 * internal_agreement, 0.0, 1.0))


def _patch_instability(patch_periods: List[float]) -> float:
    """
    Axis-level (not per-candidate) instability signal used for
    CONFIDENCE, not candidate ranking: how much the independent per-patch
    period estimates disagree with each other. High instability is
    exactly what "spacing changes noticeably across the ROI" (e.g. mild
    perspective distortion, or a crumpled/uneven fabric surface) looks
    like -- see analyze_gauge and the module docstring.
    """
    if len(patch_periods) < 2:
        return 0.3  # couldn't cross-check regionally at all -- a little uncertainty, not none
    median = float(np.median(patch_periods))
    if median <= 0:
        return 0.3
    mad = float(np.median(np.abs(np.array(patch_periods) - median)))
    return float(np.clip(mad / median, 0.0, 1.0))


def _center_pitch_agreement(candidate: float, center_median: Optional[float], center_consistency: float) -> float:
    """How well `candidate` agrees with loop-center nearest-neighbor
    pitch, weighted by how internally consistent that loop-center
    evidence itself was (see _estimate_pitch_from_centers) -- noisy
    loop-center evidence shouldn't get to vote as strongly as clean
    evidence."""
    if center_median is None or center_median <= 0:
        return 0.0
    return _closeness_log(candidate, center_median) * float(np.clip(center_consistency, 0.0, 1.0))


def _combine_structural(fold_consistency: Optional[float], center_agreement: float) -> float:
    """Blend the two structural (loop-anatomy-grounded) evidence sources
    available for a candidate: fold-consistency (wale axis only -- see
    _fold_consistency) and loop-center pitch agreement (both axes)."""
    if fold_consistency is None:
        return center_agreement
    return 0.5 * fold_consistency + 0.5 * center_agreement


def _repeat_count_score(roi_extent_px: float, period_px: float) -> float:
    """Reward a candidate that implies enough visible repeats in the ROI
    to actually trust a periodicity claim; a "period" comparable to (or
    bigger than) the ROI itself isn't a trustworthy repeat estimate no
    matter how well it scores on every other axis."""
    if period_px <= 0:
        return 0.0
    count = roi_extent_px / period_px
    span = MIN_REPEATS_FOR_FULL_SCORE - MIN_REPEATS_FOR_ANY_SCORE
    return float(np.clip((count - MIN_REPEATS_FOR_ANY_SCORE) / span, 0.0, 1.0))


def _positions_regularity(positions: List[float]) -> float:
    """Spacing consistency (1 - coefficient of variation) of consecutive
    detected positions at a candidate period -- a genuine repeat should
    imply evenly-spaced positions; a spurious one (from noise, or a
    partial/uneven match) typically doesn't."""
    if len(positions) < MIN_PEAKS_FOR_GOOD_CONFIDENCE:
        return 0.0
    diffs = np.diff(sorted(positions))
    diffs = diffs[diffs >= MIN_PLAUSIBLE_SPACING_PX]
    if len(diffs) == 0 or np.mean(diffs) <= 0:
        return 0.0
    cv = float(np.std(diffs) / np.mean(diffs))
    return float(np.clip(1.0 - cv, 0.0, 1.0))


def _autocorr_strength_at_lag(signal: np.ndarray, lag: float) -> float:
    """
    Normalized 1D autocorrelation value at an arbitrary (possibly
    non-integer) lag, interpolated. Unlike `_autocorrelation_spacing`
    (which reports only the single strongest peak found), this samples
    the curve at a SPECIFIC candidate period, whether or not it happens
    to be that peak -- so every 0.5x/1x/2x candidate gets a genuinely
    measured periodicity score, not just whichever one autocorrelation
    would have picked on its own.
    """
    n = len(signal)
    if n < 2 * MIN_PLAUSIBLE_SPACING_PX or np.std(signal) < 1e-6 or lag <= 0:
        return 0.0
    full_corr = correlate(signal, signal, mode="full")
    zero_lag_idx = n - 1
    autocorr = full_corr[zero_lag_idx:]
    if autocorr[0] <= 0:
        return 0.0
    autocorr_norm = autocorr / autocorr[0]
    if lag >= len(autocorr_norm) - 1:
        return 0.0
    value = float(np.interp(lag, np.arange(len(autocorr_norm)), autocorr_norm))
    return float(np.clip(value, 0.0, 1.0))


def _orientation_field(gx: np.ndarray, gy: np.ndarray) -> np.ndarray:
    """
    The per-pixel LEG-SLANT field: the signed local orientation relative
    to the ROI's own mean orientation, energy-weighted (see
    _orientation_signal for what it is and why). Built from _enhance_
    texture's own signed Sobel pair through the structure-tensor products
    J11 = gx^2, J22 = gy^2, J12 = gx*gy: J12's sign is the lean (a "/"
    edge has gx and gy of opposite sign, a "\" edge the same) and is
    invariant to the gradient's polarity, so both edges of a leg agree.
    The mean orientation is the direction of the summed doubled-angle
    vector (sum J11 - J22, sum 2 J12); the field is E sin(2 (theta -
    theta_bar)) = 2 J12 cos(2 theta_bar) - (J11 - J22) sin(2 theta_bar),
    and it sums to exactly zero over the ROI by construction. Anything
    aligned with the mean orientation -- the wale columns themselves, a
    ruler's tick marks -- contributes nothing, which is why pins and
    rulers do not move it.
    """
    j11 = gx * gx
    j22 = gy * gy
    j12 = gx * gy
    two_theta_bar = math.atan2(float((2.0 * j12).sum()), float((j11 - j22).sum()))
    return (2.0 * j12) * math.cos(two_theta_bar) - (j11 - j22) * math.sin(two_theta_bar)


def _orientation_signal(field: np.ndarray, collapse_axis: int) -> np.ndarray:
    """
    The LEG-SLANT signal for one axis: the leg-slant field (see
    _orientation_field) collapsed to 1D the way _project collapses an
    edge image (mean along `collapse_axis`, linear detrend, the same
    SMOOTHING_WINDOW_PX).

    Why it exists (the wale axis's T-vs-2T question): in plain jersey the
    two legs of every stitch lean in OPPOSITE directions, and every wale
    column is mirror-symmetric about its own axis. Intensity is EVEN under
    that mirror, so an edge signal repeats at the leg spacing T/2 whenever
    the two legs look alike -- the harmonic trap this project has fought
    since v0.1. Signed orientation is ODD under the mirror: it changes
    sign across each wale axis and across each midline between wales, so
    it repeats only at the full stitch pitch T, and ALTERNATES sign at
    T/2. Autocorrelating this signal therefore reads positive at T,
    negative at T/2 and positive again at 2T -- which separates T from
    both its half and its double, something no even (intensity-derived)
    term can do. The course axis has no such antisymmetry (a row's left
    and right legs cancel along it), so this is wale-only by physics.
    What survives the cancellation on a course axis is a per-row BIAS
    (flat-knit fabric alternates it row to row), which this projection
    cannot tell from a leg alternation -- the field's own 2D
    autocorrelation can, and _orientation_evidence reads both. No
    threshold anywhere: every decision taken on it is a sign or a
    comparison (see _orientation_fundamental).
    """
    signal = field.mean(axis=collapse_axis).astype(np.float64)
    signal = detrend(signal, type="linear")
    if len(signal) > SMOOTHING_WINDOW_PX:
        signal = uniform_filter1d(signal, size=SMOOTHING_WINDOW_PX)
    return signal


def _signed_autocorr_at_lag(signal: np.ndarray, lag: float) -> Optional[float]:
    """
    Normalized 1D autocorrelation at a (possibly fractional) lag, SIGNED.
    The sibling _autocorr_strength_at_lag clips to [0, 1], which would
    erase exactly the information the orientation test reads (a negative
    value at the leg spacing IS the evidence). None when the signal is
    too short/flat or the lag runs off its end: "couldn't measure", never
    a number standing in for one.
    """
    n = len(signal)
    if n < 2 * MIN_PLAUSIBLE_SPACING_PX or np.std(signal) < 1e-6 or lag <= 0:
        return None
    full_corr = correlate(signal, signal, mode="full")
    autocorr = full_corr[n - 1 :]
    if autocorr[0] <= 0:
        return None
    autocorr_norm = autocorr / autocorr[0]
    if lag >= len(autocorr_norm) - 1:
        return None
    return float(np.interp(lag, np.arange(len(autocorr_norm)), autocorr_norm))


def _signed_2d_window_mean(ac2d: np.ndarray, dx: float, dy: float, half_x: float, half_y: float) -> Optional[float]:
    """Signed sibling of _sample_2d_support (which clips to [0, 1]): the
    normalized 2D autocorrelation averaged over the window of half-widths
    (half_x, half_y) centred on lag (dx, dy), or None where the window
    runs off the map."""
    if ac2d.size == 0:
        return None
    h, w = ac2d.shape[:2]
    cy, cx = h / 2.0, w / 2.0
    zero_lag = ac2d[int(round(cy)), int(round(cx))]
    if zero_lag <= 0:
        return None
    y0, y1 = int(round(cy + dy - half_y)), int(round(cy + dy + half_y))
    x0, x1 = int(round(cx + dx - half_x)), int(round(cx + dx + half_x))
    if y0 < 0 or x0 < 0 or y1 > h - 1 or x1 > w - 1:
        return None
    return float(ac2d[y0 : y1 + 1, x0 : x1 + 1].mean() / zero_lag)


def _orientation_evidence(
    orientation_signal: np.ndarray,
    orientation_ac2d: Optional[np.ndarray],
    lag_dx: bool,
    candidates: List[float],
) -> Dict[float, Dict[str, Optional[float]]]:
    """
    Per candidate c, what the leg-slant evidence reads at the candidate:

      * the 1D signal's signed autocorrelation at the four stations of
        the candidate's first two periods -- c/2, c, 3c/2, 2c (`half`,
        `repeat`, `three_half`, `double`) -- and the CONTRAST r(c) -
        r(c/2), the repeat at c net of the repeat at its half. On a V
        lattice of pitch T the signal is a sinusoid at T, so the
        stations read (-, +, -, +) around T and the contrast is about +2
        there; around 2T they read (+, +, +, +) (its half is a repeat
        too, contrast ~0); around T/2 the candidate's own station is
        negative (contrast ~ -1).
      * `dipole`: the leg-slant FIELD's own 2D autocorrelation around
        lag c/2 along the axis (the mean over the ORIENTATION_DIPOLE_
        WINDOW_* window, in fractions of c). The 1D projection sums the
        field across the other axis before correlating, so on a course
        axis the leg dipoles of each row cancel and what is left is a
        per-row bias, which flat-knit fabric alternates row to row -- a
        sinusoid the 1D stations cannot tell from a leg alternation. The
        field's own autocorrelation multiplies BEFORE summing: at half a
        stitch along a wale axis the dipole itself flips (negative),
        while at one row along a course axis the dipoles repeat and only
        the bias flips (positive). Measured over the window: -0.006 to
        -0.121 on all eleven real wale axes, native and downsampled 2x,
        against +0.031 to +0.042 on every rotated course axis whose 1D
        stations passed.

    Every lag is read from the signal/field itself, whether or not it is
    a family member; a lag that runs off reads None ("couldn't measure").
    """
    out: Dict[float, Dict[str, Optional[float]]] = {}
    for c in candidates:
        r = _signed_autocorr_at_lag(orientation_signal, c)
        r_half = _signed_autocorr_at_lag(orientation_signal, c / 2.0)
        dipole = None
        if orientation_ac2d is not None:
            along, across = ORIENTATION_DIPOLE_WINDOW_ALONG * c, ORIENTATION_DIPOLE_WINDOW_ACROSS * c
            dipole = _signed_2d_window_mean(
                orientation_ac2d,
                c / 2.0 if lag_dx else 0.0, 0.0 if lag_dx else c / 2.0,
                along if lag_dx else across, across if lag_dx else along,
            )
        out[c] = {
            "repeat": r,
            "half": r_half,
            "three_half": _signed_autocorr_at_lag(orientation_signal, 1.5 * c),
            "double": _signed_autocorr_at_lag(orientation_signal, 2.0 * c),
            "contrast": None if r is None else r - (r_half if r_half is not None else 0.0),
            "dipole": dipole,
        }
    return out


def _orientation_fundamental(evidence: Dict[float, Dict[str, Optional[float]]]) -> Optional[float]:
    """
    The family member the leg-slant evidence names as the stitch pitch,
    or None. The member is the one with the LARGEST CONTRAST over the
    whole family (the contrast peaks at the fundamental: about +2 at T,
    ~0 at 2T, ~-1 at T/2), and it is named only if it carries the full
    signature, every term measurable; if that member fails, NOBODY is
    named. The signature is signs, never a magnitude:

      1. the 1D signal alternates at the member's half and at three
         halves and repeats at itself and at its double:
         r(c/2) < 0 < r(c) and r(3c/2) < 0 < r(2c);
      2. the field's own dipole flips at the half: dipole < 0 (see
         _orientation_evidence -- a per-row bias alternation on a course
         axis reads positive there, while a leg alternation reads
         negative on every real wale axis it was measured on, at native
         scale and downsampled).

    Why the best member and not the best QUALIFYING member: where the
    true period's half-station reads a hair positive (+0.006 on a grid
    of round blobs, whose signed orientation is a quadrupole that the 1D
    projection cancels; +0.07 on a flat-knit course axis), eliminating
    it would let its own sub-harmonic -- a marginal repeat that happens
    to pass the four signs -- be named by default. Abstaining is the
    honest reading of both.

    On a genuine wale axis the signal is a sinusoid at T strong enough
    to pass all of it on every real fixture in the scorecard's gate
    (-0.8 / +0.85 / -0.75 / +0.75 typical at the stations); an axis that
    carries no leg lattice fails at least one term, which is what lets a
    caller act on a verdict without a strength threshold.
    """
    scored = [(c, e) for c, e in evidence.items() if e["contrast"] is not None]
    if not scored:
        return None
    best, e = max(scored, key=lambda ce: ce[1]["contrast"])
    vals = (e["half"], e["repeat"], e["three_half"], e["double"], e["dipole"], e["contrast"])
    if any(v is None for v in vals):
        return None
    half, repeat, three_half, double, dipole, contrast = vals
    if not (half < 0 < repeat and three_half < 0 < double and contrast > 0 and dipole < 0):
        return None
    return best


def _extract_phase_patch(
    normalized_2d: np.ndarray, position: float, half_width: float, lag_dx: bool
) -> Optional[np.ndarray]:
    """
    A narrow strip of the ROI's normalized image centered on one repeat
    marker: the full ROI extent along the "collapsed" direction (so the
    strip captures the whole visual character of that column/row, not
    just one point), and a narrow window of `2*half_width` around
    `position` along the axis that varies with this candidate's period.
    Returns None if the strip would run off the edge of the ROI --
    positions right at the edge don't have a full, comparable patch.
    """
    h, w = normalized_2d.shape[:2]
    lo = int(round(position - half_width))
    hi = int(round(position + half_width))
    if lag_dx:
        if lo < 0 or hi > w or hi <= lo:
            return None
        return normalized_2d[:, lo:hi]
    else:
        if lo < 0 or hi > h or hi <= lo:
            return None
        return normalized_2d[lo:hi, :]


def _patch_similarity(a: np.ndarray, b: np.ndarray) -> float:
    """
    Normalized cross-correlation between two equal-shaped image patches,
    each standardized (zero mean, unit std) first so overall brightness
    differences between markers don't matter -- only the TEXTURE PATTERN
    does. Mapped from [-1, 1] to [0, 1] to match the other evidence
    terms' scale.
    """
    if a.shape != b.shape or a.size == 0:
        return 0.0
    af = a.astype(np.float64)
    bf = b.astype(np.float64)
    a_std = af.std()
    b_std = bf.std()
    if a_std < 1e-6 or b_std < 1e-6:
        return 0.5  # both (near-)flat patches -- not evidence of anything either way
    a_norm = (af - af.mean()) / a_std
    b_norm = (bf - bf.mean()) / b_std
    corr = float(np.clip(np.mean(a_norm * b_norm), -1.0, 1.0))
    return float(np.clip((corr + 1.0) / 2.0, 0.0, 1.0))


def _phase_consistency_evidence(
    normalized_2d: Optional[np.ndarray],
    positions: List[float],
    period: float,
    lag_dx: bool,
) -> Tuple[float, float]:
    """
    Does this candidate's own repeat markers land on the SAME local
    visual feature every time, or does the pattern alternate between two
    distinct ones? This is the piece of evidence pure periodicity
    strength structurally cannot provide: a loop's two legs each produce
    their own regular edge, so the half-period candidate that isolates
    one leg can autocorrelate just as strongly as the true full-loop
    period -- but the legs don't look like each other, while genuine
    repeats of the same complete structure do.

    For each marker, extract a narrow local patch (see
    _extract_phase_patch) and standardize it. Then compare:
      - ADJACENT markers (1<->2, 2<->3, ...) -- high similarity is what a
        genuine full repeat looks like (every step returns to the same
        phase of the structure).
      - SAME-PARITY markers two steps apart (1<->3, 2<->4, ...) -- for a
        half-period harmonic, two steps of the wrong (too-short) period
        equals one true full period, so these come back into phase even
        when adjacent ones don't.

    Returns (phase_consistency, alternating_phase_score):
      - phase_consistency = mean adjacent-marker similarity. High for a
        genuine full repeat; low when consecutive markers look
        different from each other.
      - alternating_phase_score = how much MORE similar same-parity
        markers are than adjacent ones (clipped at 0) -- the specific
        "A B A B" signature of a half-period harmonic. Near zero for a
        genuine full repeat (adjacent markers are already just as
        similar as same-parity ones).

    Returns (0.5, 0.0) -- neutral, no signal either way -- when there
    isn't enough image data or enough markers to measure this (fewer
    than MIN_MARKERS_FOR_PHASE_EVIDENCE positions, or no 2D image
    supplied at all).
    """
    if normalized_2d is None or period <= 0 or len(positions) < MIN_MARKERS_FOR_PHASE_EVIDENCE:
        return 0.5, 0.0

    half_width = max(MIN_PHASE_PATCH_PX, period * PHASE_PATCH_WIDTH_FRACTION / 2.0)
    ordered = sorted(positions)
    patches = [_extract_phase_patch(normalized_2d, p, half_width, lag_dx) for p in ordered]
    patches = [p for p in patches if p is not None]
    if len(patches) < MIN_MARKERS_FOR_PHASE_EVIDENCE:
        return 0.5, 0.0

    adjacent_sims = [_patch_similarity(patches[i], patches[i + 1]) for i in range(len(patches) - 1)]
    same_parity_sims = [_patch_similarity(patches[i], patches[i + 2]) for i in range(len(patches) - 2)]

    phase_consistency = float(np.mean(adjacent_sims)) if adjacent_sims else 0.5
    same_parity_mean = float(np.mean(same_parity_sims)) if same_parity_sims else phase_consistency
    alternating_phase_score = float(np.clip(same_parity_mean - phase_consistency, 0.0, 1.0))
    return phase_consistency, alternating_phase_score


def _harmonic_penalty(candidate: float, candidates: List[float], autocorr_scores: dict) -> float:
    """
    How much harmonic ambiguity exists between `candidate` and any OTHER
    candidate in the same family that's ~2x or ~0.5x of it: if a harmonic
    relative scores nearly as strongly on raw periodicity alone, that's
    exactly the "P and 2P look similar" ambiguity that causes half-repeat
    lock-on (see the module docstring), and every other piece of
    evidence needs to work harder to resolve it.

    Symmetric by construction -- it penalizes BOTH members of an
    ambiguous pair equally; which one actually wins is decided by the
    other (structural / 2D / regional-consensus) terms, never by this
    penalty alone. Returns 0 when no harmonic relative is in the
    candidate set at all.

    IMPORTANT: because it's identical for both members of a pair, it is
    mathematically a no-op for deciding a head-to-head between exactly
    those two (subtracting the same amount from both leaves their order
    unchanged) -- its only real effect is lowering the absolute score of
    an ambiguous pair, which is exactly what CONFIDENCE should reflect,
    but MUST NOT be used to rank a pair member against a *third*,
    unrelated candidate: a candidate strongly ambiguous with its 2x/0.5x
    neighbor (both scoring high) would otherwise lose to a completely
    different, evidence-weak candidate that simply wasn't part of any
    ambiguous pair. See `evidence_score` in _score_candidates, which is
    what actually decides the winner.
    """
    if candidate <= 0:
        return 0.0
    own_score = autocorr_scores.get(candidate, 0.0)
    worst = 0.0
    for other in candidates:
        if other == candidate or other <= 0:
            continue
        ratio = other / candidate
        is_double = abs(math.log(ratio / 2.0)) < HARMONIC_RELATIVE_LOG_TOLERANCE
        is_half = abs(math.log(ratio * 2.0)) < HARMONIC_RELATIVE_LOG_TOLERANCE
        if not (is_double or is_half):
            continue
        other_score = autocorr_scores.get(other, 0.0)
        similarity = 1.0 - abs(own_score - other_score)
        worst = max(worst, float(np.clip(similarity, 0.0, 1.0)))
    return worst


def _score_candidates(
    p0: float,
    signal: np.ndarray,
    center_median: Optional[float],
    center_consistency: float,
    ac2d: np.ndarray,
    lag_dx: bool,
    patch_periods: List[float],
    roi_extent_px: float,
    use_fold_consistency: bool,
    min_plausible: float,
    weights: ScoringWeights,
    normalized_2d: Optional[np.ndarray] = None,
    orientation_signal: Optional[np.ndarray] = None,
    orientation_ac2d: Optional[np.ndarray] = None,
) -> Tuple[List[CandidateInfo], float]:
    """
    Score every 0.5x/1x/2x candidate for one axis, combining periodicity
    (1D + 2D), structural (fold-consistency + loop-center) evidence,
    regional (patch) consensus, spacing regularity, visible-repeat count,
    phase consistency, automatic template-match confirmation (see
    _template_match_consistency_score), and a harmonic-ambiguity penalty
    into one `final_score` per candidate (see ScoringWeights -- the one
    place all these weights are defined). Returns (candidate_infos,
    instability_penalty) -- instability_penalty is axis-level (not
    per-candidate), used for CONFIDENCE, not for deciding which
    candidate wins.

    `center_median`/`center_consistency` are the axis's loop-center
    nearest-neighbor pitch evidence, computed ONCE by the caller (see
    analyze_gauge) rather than recomputed here -- `_estimate_pitch_from_
    centers` is O(N^2) in the number of detected loop centers, by far
    the most expensive step in analysis, and was previously being
    redundantly recomputed up to 3x per axis.

    `normalized_2d` (the CLAHE-enhanced ROI grayscale) enables phase-
    consistency evidence (see _phase_consistency_evidence) -- optional
    so existing callers/tests that only have the 1D signal still work;
    phase evidence is simply neutral (no signal either way) without it.

    `orientation_signal` (the leg-slant signal, see _orientation_signal)
    and `orientation_ac2d` (the leg-slant field's 2D autocorrelation) are
    recorded per candidate as orientation_repeat / orientation_contrast /
    orientation_dipole / orientation_fundamental for the caller's T-vs-2T
    decision (_analyze_axis_v3). The evidence is NOT a
    weighted term of the evidence composite: it decides one question
    (which family member the sign structure repeats at), by sign, after
    the composite has ranked the family.
    """
    labeled = _labeled_candidates(p0, min_plausible)
    if not labeled:
        labeled = [(round(p0, 3), "1x")]
    candidates = [c for c, _ in labeled]
    harmonic_of = dict(labeled)

    autocorr_scores: dict = {c: _autocorr_strength_at_lag(signal, c) for c in candidates}
    orientation = (
        _orientation_evidence(orientation_signal, orientation_ac2d, lag_dx, candidates)
        if orientation_signal is not None else {}
    )
    orientation_pick = _orientation_fundamental(orientation) if orientation else None

    per_candidate: dict = {}
    for c in candidates:
        support_2d = _sample_2d_support(ac2d, c if lag_dx else 0.0, 0.0 if lag_dx else c)
        fold = _fold_consistency(signal, c, min_plausible) if use_fold_consistency else None
        center_agree = _center_pitch_agreement(c, center_median, center_consistency)
        structural = _combine_structural(fold, center_agree)
        positions_c = _detect_peaks(signal, c)
        phase_consistency, alternating_phase = _phase_consistency_evidence(
            normalized_2d, positions_c, c, lag_dx
        )
        per_candidate[c] = dict(
            autocorr=autocorr_scores[c],
            support_2d=support_2d,
            structural=structural,
            fold=fold,
            regularity=_positions_regularity(positions_c),
            repeat=_repeat_count_score(roi_extent_px, c),
            patch=_patch_consensus_score(patch_periods, c),
            phase_consistency=phase_consistency,
            alternating_phase=alternating_phase,
            template_match=_template_match_consistency_score(normalized_2d, signal, c, lag_dx),
        )

    for c in candidates:
        e = per_candidate[c]
        e["harmonic_penalty"] = _harmonic_penalty(c, candidates, autocorr_scores)
        evidence = (
            weights.autocorr * e["autocorr"]
            + weights.support_2d * e["support_2d"]
            + weights.structural * e["structural"]
            + weights.patch_consensus * e["patch"]
            + weights.regularity * e["regularity"]
            + weights.repeat_count * e["repeat"]
            + weights.phase_consistency * e["phase_consistency"]
            + weights.template_match * e["template_match"]
            - weights.alternating_phase_penalty_weight * e["alternating_phase"]
        )
        e["evidence"] = float(np.clip(evidence, 0.0, 1.0))
        e["final"] = float(np.clip(evidence - weights.harmonic_penalty_weight * e["harmonic_penalty"], -1.0, 1.0))

    # The WINNER is decided by evidence_score (periodicity + structural +
    # regional consensus + phase consistency, before the harmonic
    # penalty). The harmonic penalty is provably a wash between two
    # candidates that are actually ambiguous with each other (see
    # _harmonic_penalty docstring) -- ranking by the post-penalty `final`
    # score instead would let it leak across pairs and hand the win to
    # an unrelated, evidence-weak third candidate just because it
    # happened not to be part of any ambiguous pair. Phase consistency
    # and its alternating-phase penalty are NOT like the harmonic
    # penalty in this respect -- each is a genuine, self-contained,
    # per-candidate measurement (not a symmetric pairwise comparison),
    # so both belong in `evidence` and DO get to decide the winner.
    winner = max(candidates, key=lambda c: per_candidate[c]["evidence"])
    infos = [
        CandidateInfo(
            period_px=c,
            harmonic=harmonic_of[c],
            fold_consistency=per_candidate[c]["fold"],
            selected=(c == winner),
            autocorr_score=round(per_candidate[c]["autocorr"], 3),
            support_2d=round(per_candidate[c]["support_2d"], 3),
            structural_score=round(per_candidate[c]["structural"], 3),
            patch_consensus=round(per_candidate[c]["patch"], 3),
            evidence_score=round(per_candidate[c]["evidence"], 3),
            harmonic_penalty=round(per_candidate[c]["harmonic_penalty"], 3),
            final_score=round(per_candidate[c]["final"], 3),
            phase_consistency=round(per_candidate[c]["phase_consistency"], 3),
            alternating_phase_score=round(per_candidate[c]["alternating_phase"], 3),
            template_match_score=round(per_candidate[c]["template_match"], 3),
            orientation_repeat=(None if orientation.get(c, {}).get("repeat") is None else round(orientation[c]["repeat"], 3)),
            orientation_contrast=(None if orientation.get(c, {}).get("contrast") is None else round(orientation[c]["contrast"], 3)),
            orientation_dipole=(None if orientation.get(c, {}).get("dipole") is None else round(orientation[c]["dipole"], 3)),
            orientation_fundamental=(None if orientation_pick is None else (c == orientation_pick)),
        )
        for c in candidates
    ]

    instability = _patch_instability(patch_periods)
    return infos, instability


def _finalize_axis_v3(
    period: float,
    signal: np.ndarray,
    loop_centers: np.ndarray,
    center_axis_index: int,
    p_centers: Optional[float],
    candidates_px: List[float],
    selected_reason: str,
    candidate_details: List[CandidateInfo],
    final_score: float,
    instability_penalty: float,
    uncertain: bool,
    uncertain_reason: Optional[str],
) -> AxisResult:
    """v0.3 counterpart to `_finalize_axis`: same position/spacing
    derivation, but confidence comes directly from the winning
    candidate's combined evidence score (see ScoringWeights) rather than
    the older ad hoc blend, and the result can be explicitly flagged
    "uncertain" instead of always returning a single confident number."""
    if p_centers is not None:
        positions = _cluster_positions(loop_centers[:, center_axis_index], period)
        position_source = "loop-center clustering"
    else:
        positions = _detect_peaks(_canonical_sign_signal(signal), period)
        position_source = "1D edge-signal peak detection (no loop-center evidence available)"

    spacing_px, _ = _refine_spacing_from_positions(positions, period)

    # Confidence directly reflects the v0.3 combined evidence score for
    # the winning candidate (already blends periodicity, 2D support,
    # structural evidence, regional consensus, and the harmonic penalty
    # -- see ScoringWeights), further reduced when independent
    # sub-region patches disagreed with each other.
    confidence = float(np.clip(final_score * (1.0 - 0.5 * instability_penalty), 0.0, 1.0))

    message = ""
    if len(positions) < MIN_PEAKS_FOR_GOOD_CONFIDENCE:
        message = "Few repeating loops detected; spacing estimate is low-confidence."
    elif uncertain:
        message = uncertain_reason or "Low confidence — competing candidate scored nearly as well; manual verification recommended."
    elif instability_penalty > 0.4:
        message = (
            "Spacing varies noticeably across the selected area (possible perspective "
            "distortion or an uneven surface) — treat with caution."
        )

    return AxisResult(
        spacing_px=round(spacing_px, 3),
        positions_px=positions,
        confidence=round(confidence, 3),
        message=message,
        candidates_px=candidates_px,
        selected_reason=f"{selected_reason} (positions from {position_source})",
        candidate_details=candidate_details,
        status="uncertain" if uncertain else "confident",
        uncertain_reason=uncertain_reason,
    )


def _wale_course_ratio_plausible(wale_spacing_px: float, course_spacing_px: float) -> Tuple[bool, float]:
    """
    Shared core of the aspect-ratio check: is this (wale, course) spacing
    PAIR physically plausible for knitting, and what's the ratio? Used
    both by _apply_aspect_ratio_sanity_check (flags the FINAL result) and
    by analyze_multi_roi's per-region candidate gating (excludes a single
    region's candidate from consensus on its own merits -- see the module
    comment above analyze_multi_roi's candidate-building closures).

    wales_per_inch / courses_per_inch == course_spacing_px / wale_spacing_px
    -- the calibration (px-per-mm) is the same constant on both sides of
    that ratio and cancels out exactly, so this needs no calibration
    input at all, unlike an absolute per-inch value would.
    """
    if wale_spacing_px <= 0 or course_spacing_px <= 0:
        return True, 1.0  # can't evaluate a nonsensical spacing; don't claim implausibility either
    ratio = course_spacing_px / wale_spacing_px
    return PLAUSIBLE_WALE_COURSE_RATIO_MIN <= ratio <= PLAUSIBLE_WALE_COURSE_RATIO_MAX, ratio


def _apply_aspect_ratio_sanity_check(wale: AxisResult, course: AxisResult) -> Tuple[AxisResult, AxisResult]:
    """
    Physical-plausibility floor: no real knitting produces a stitch
    several times wider than it is tall (or vice versa), so a reported
    wale:course ratio far outside PLAUSIBLE_WALE_COURSE_RATIO_MIN/MAX is
    evidence the detector locked onto something that isn't the stitch
    repeat on ONE of the two axes -- most often wale, since that's the
    axis with a documented history of harmonic/texture lock-on in this
    project (see the README) -- even when that axis's own confidence
    looked fine in isolation. Confidence in isolation can't catch this:
    a detector can be internally consistent (strong autocorrelation,
    tight patch agreement, a clean counted-column tally) and still be
    confidently measuring the wrong thing, if the periodic structure it
    locked onto (e.g. a fine color-transition pattern in variegated yarn)
    is real and regular -- just not the stitch grid.

    Deliberately never rewrites spacing_px -- exactly like every other
    "uncertain" flag in this file, this surfaces doubt rather than
    fabricating a corrected number (a real fix needs to know which axis
    is actually wrong and by what mechanism, which this coarse ratio
    check alone can't determine).

    Both axes are flagged together (not just the more-extreme-looking
    one): the ratio only tells you the PAIR is inconsistent with each
    other, not which one of the two is at fault, so calling out only one
    would be a guess dressed up as a diagnosis.
    """
    if wale.spacing_px is None or course.spacing_px is None:
        return wale, course
    plausible, ratio = _wale_course_ratio_plausible(wale.spacing_px, course.spacing_px)
    if plausible:
        return wale, course

    reason = (
        f"Wale:course ratio ({ratio:.2f}) is outside the physically plausible range for knitting "
        f"({PLAUSIBLE_WALE_COURSE_RATIO_MIN:g}-{PLAUSIBLE_WALE_COURSE_RATIO_MAX:g}) -- "
        "one of these two axes likely locked onto something other than the stitch repeat. "
        "Verify manually (e.g. with the grid box)."
    )

    def _flag(axis: AxisResult) -> AxisResult:
        if axis.status == "uncertain":
            return axis  # already flagged; don't clobber a more specific existing reason
        # Cap confidence to the same "uncertain" ceiling _apply_confidence_
        # floor_uncertainty already uses elsewhere in this file, rather than
        # leaving a high confidence number sitting next to a status that
        # says not to trust it. Found directly on knit_sample_02.jpg: course
        # was correctly flagged uncertain by this exact check (ratio 0.01,
        # miles outside plausible) while its confidence stayed at 0.823 --
        # correct status, misleading number right next to it. A cap, not a
        # zero-out: this check doesn't know the value is wrong, only that
        # the pair is inconsistent, so some of the axis's own evidence may
        # still be real -- same reasoning _apply_confidence_floor_uncertainty
        # already uses for a low-confidence-driven uncertain flag.
        capped_confidence = min(axis.confidence, UNCERTAIN_CONFIDENCE_THRESHOLD)
        return replace(axis, status="uncertain", uncertain_reason=reason, confidence=capped_confidence)

    return _flag(wale), _flag(course)


def _apply_confidence_floor_uncertainty(axis: AxisResult) -> AxisResult:
    """
    Flag "uncertain" purely from low absolute confidence, independent of
    whichever pipeline produced the result (the v0.3 candidate scorer's
    own top-two-candidates-too-close margin, or the older per-axis
    reconciliation, which has no such margin concept at all). A 9%- or
    18%-confidence number is not a trustworthy measurement regardless of
    *why* confidence came out low, and the UI should never present it as
    if it were -- see UNCERTAIN_CONFIDENCE_THRESHOLD.

    Never downgrades an already-"uncertain" result, and never invents a
    reason where one already exists.
    """
    if axis.status == "uncertain" or axis.spacing_px is None:
        return axis
    if axis.confidence >= UNCERTAIN_CONFIDENCE_THRESHOLD:
        return axis
    return replace(
        axis,
        status="uncertain",
        uncertain_reason=(
            axis.uncertain_reason
            or f"Confidence is low ({axis.confidence * 100:.0f}%) — manual verification recommended."
        ),
    )


def _analyze_axis_v3(
    signal: np.ndarray,
    p0: Optional[float],
    loop_centers: np.ndarray,
    center_axis_index: int,
    band_tolerance_px: float,
    ac2d: np.ndarray,
    lag_dx: bool,
    patch_periods: List[float],
    roi_extent_px: float,
    use_fold_consistency: bool,
    weights: ScoringWeights,
    normalized_2d: Optional[np.ndarray] = None,
    orientation_signal: Optional[np.ndarray] = None,
    orientation_ac2d: Optional[np.ndarray] = None,
) -> AxisResult:
    """
    v0.3 entry point for analyzing one axis (wale or course): generate
    the 0.5x/1x/2x candidate family from the coarse autocorrelation
    estimate, score every candidate against periodicity (1D + 2D),
    structural, and regional-consensus evidence (see _score_candidates),
    and report the winner -- explicitly flagged uncertain when the top
    two candidates scored too close to call (see UNCERTAIN_SCORE_MARGIN).
    """
    if p0 is None:
        return AxisResult(
            spacing_px=None,
            positions_px=[],
            confidence=0.0,
            message="No reliable periodicity detected along this axis.",
        )

    # Computed ONCE here (the expensive, O(N^2)-in-loop-center-count
    # step) and reused for both candidate scoring and position selection
    # below -- see the docstring on _score_candidates.
    center_median: Optional[float] = None
    center_consistency = 0.0
    if loop_centers.shape[0] >= MIN_LOOP_CENTERS_FOR_EVIDENCE:
        center_median, center_consistency = _estimate_pitch_from_centers(
            loop_centers, center_axis_index, band_tolerance_px
        )

    candidate_details, instability = _score_candidates(
        p0, signal, center_median, center_consistency, ac2d, lag_dx,
        patch_periods, roi_extent_px, use_fold_consistency, MIN_PLAUSIBLE_SPACING_PX, weights,
        normalized_2d=normalized_2d, orientation_signal=orientation_signal, orientation_ac2d=orientation_ac2d,
    )
    # Ranked (and the winner picked) by evidence_score, not final_score --
    # see _score_candidates for why the harmonic penalty must not decide
    # the winner across unrelated candidates. A fallback to final_score
    # keeps this safe for any hand-built CandidateInfo (older tests) that
    # predates the evidence_score field.
    def _rank_key(d: CandidateInfo) -> float:
        if d.evidence_score is not None:
            return d.evidence_score
        return d.final_score if d.final_score is not None else 0.0

    ranked = sorted(candidate_details, key=_rank_key, reverse=True)
    best = ranked[0]

    # LEG-LATTICE CLIMB (wale only -- the axis that runs fold-consistency;
    # the course seed has its own ascent in _prefer_fundamental_seed).
    # The evidence winner can be the stitch-leg sub-lattice at half the
    # loop pitch: autocorrelation and patch consensus both REWARD the
    # leg spacing (it is the strongest 1D period on a V-loop fabric), so
    # the composite score can rank it first. What the composite cannot
    # outvote is the 2D template walk's NEGATIVE evidence: adjacent leg
    # patches are mirror images, so a walk at the leg spacing fails
    # outright (0.0), while the full loop pitch walks (~0.7). The climb
    # fires only when BOTH hold, using the two thresholds already
    # calibrated for exactly this discrimination on the course seed:
    # the winner's own walk is genuine negative evidence (<=
    # SEED_ASCEND_TEMPLATE_FAIL_MAX, far below the 0.5 "couldn't
    # measure" neutral), and its double is in the family and walks
    # (>= SEED_HALF_TEMPLATE_MIN). A winner that walks -- every correct
    # wale row on the scorecard, 0.65-0.73, including the "2x" winners
    # whose own half was the leg lattice -- can never be moved by this.
    # Single step: never chains past the double.
    climbed_from = None
    if use_fold_consistency and best.template_match_score is not None and best.template_match_score <= SEED_ASCEND_TEMPLATE_FAIL_MAX:
        double = next(
            (d for d in candidate_details if abs(d.period_px - 2.0 * best.period_px) <= 1e-6 * max(1.0, best.period_px)),
            None,
        )
        if double is not None and double.template_match_score is not None and double.template_match_score >= SEED_HALF_TEMPLATE_MIN:
            climbed_from = best
            best = double
            candidate_details = _reselect_candidate(candidate_details, best.period_px)
            best = next(d for d in candidate_details if d.selected)
            ranked = [best] + [d for d in sorted(candidate_details, key=_rank_key, reverse=True) if d is not best]

    # LEG-SLANT T-vs-2T DECISION (it runs AFTER the climb and has the
    # last word; the course path applies the same verdict to its own
    # pick in analyze_gauge, so the decision follows the PHYSICAL wale
    # axis whichever axis the caller labelled it). Every evidence term above is
    # derived from intensity, which is EVEN under the mirror symmetry of
    # a wale column, so none of them can tell the stitch pitch T from a
    # leg lattice whose two legs look alike (T/2), nor from 2T, which is
    # as genuine a repeat as T. Signed orientation is ODD under that
    # mirror (see _orientation_signal): it alternates at T/2 and repeats
    # at T, so the family member whose orientation contrast peaks -- with
    # its own repeat positive -- is the stitch pitch. Both conditions are
    # signs; nothing here is a tuned threshold. Measured on the shipped
    # rule (README, "A wale T-vs-2T discriminator from leg-slant
    # alternation"): it names the truth's family member on 60 of 63
    # synthetic wale specs and abstains on the other 3, on all 7 #329
    # lattice-failure synthetics, and on 7 of 7 scorecard wale rows with
    # truth in the family (knit_02's pinned ROI abstains; every row names
    # it at the 70% box), reading +0.8 / -0.8 at T and T/2 on real photos.
    # When it names no member, the composite's pick stands.
    orientation_moved_from = None
    if orientation_signal is not None:
        fundamental = next((d.period_px for d in candidate_details if d.orientation_fundamental), None)
        if fundamental is not None and abs(fundamental - best.period_px) > 1e-6 * max(1.0, best.period_px):
            orientation_moved_from = best
            if climbed_from is not None:
                # The climb moved the pick on template evidence the
                # orientation signal now contradicts: the climb is undone
                # rather than stacked, so the record names ONE decision.
                climbed_from = None
            candidate_details = _reselect_candidate(candidate_details, fundamental)
            best = next(d for d in candidate_details if d.selected)
            ranked = [best] + [d for d in sorted(candidate_details, key=_rank_key, reverse=True) if d is not best]

    runner_up = ranked[1] if len(ranked) > 1 else None

    uncertain = runner_up is not None and (_rank_key(best) - _rank_key(runner_up)) < UNCERTAIN_SCORE_MARGIN
    uncertain_reason = None
    if uncertain and orientation_moved_from is not None:
        uncertain_reason = (
            f"Selected {best.period_px:.1f}px ({best.harmonic}) over the higher-scoring "
            f"{orientation_moved_from.period_px:.1f}px ({orientation_moved_from.harmonic}, "
            f"{_rank_key(orientation_moved_from):.2f} vs {_rank_key(best):.2f} evidence): the stitch legs' "
            f"lean repeats at {best.period_px:.1f}px (orientation contrast {best.orientation_contrast:+.2f}) and "
            f"not at {orientation_moved_from.period_px:.1f}px ({orientation_moved_from.orientation_contrast:+.2f}) "
            f"— manual verification recommended."
        )
    elif uncertain and climbed_from is not None:
        uncertain_reason = (
            f"Selected {best.period_px:.1f}px ({best.harmonic}) over the higher-scoring "
            f"{climbed_from.period_px:.1f}px ({climbed_from.harmonic}, {_rank_key(climbed_from):.2f} vs "
            f"{_rank_key(best):.2f} evidence): {climbed_from.period_px:.1f}px fails the 2D template walk "
            f"(likely the stitch-leg sub-lattice) while {best.period_px:.1f}px walks — manual verification recommended."
        )
    elif uncertain:
        uncertain_reason = (
            f"Competing {runner_up.harmonic} candidate at {runner_up.period_px:.1f}px scored nearly "
            f"as well ({_rank_key(runner_up):.2f} vs {_rank_key(best):.2f} evidence) as the selected "
            f"{best.period_px:.1f}px ({best.harmonic}) — manual verification recommended."
        )

    p_centers_for_positions = None
    if center_median is not None and center_consistency >= MIN_CENTER_CONSISTENCY:
        p_centers_for_positions = center_median

    reason = (
        f"Selected {best.period_px:.1f}px ({best.harmonic} of raw autocorrelation estimate "
        f"{p0:.1f}px). Evidence score {_rank_key(best):.2f} = autocorrelation {best.autocorr_score:.2f} "
        f"+ 2D support {best.support_2d:.2f} + structural {best.structural_score:.2f} + regional "
        f"consensus {best.patch_consensus:.2f} (weighted); final score after harmonic-ambiguity "
        f"penalty: {best.final_score:.2f}."
    )
    if climbed_from is not None:
        reason += (
            f" Climbed from the evidence winner {climbed_from.period_px:.1f}px: its 2D template walk failed "
            f"({climbed_from.template_match_score:.2f}, mirror-image leg patches) while "
            f"{best.period_px:.1f}px walked ({best.template_match_score:.2f})."
        )
    if orientation_moved_from is not None:
        reason += (
            f" Leg-slant orientation decided T vs 2T: the signed orientation signal repeats at "
            f"{best.period_px:.1f}px (repeat {best.orientation_repeat:+.2f}, contrast {best.orientation_contrast:+.2f}) "
            f"and not at the evidence winner {orientation_moved_from.period_px:.1f}px "
            f"(repeat {orientation_moved_from.orientation_repeat:+.2f}, contrast {orientation_moved_from.orientation_contrast:+.2f})."
        )

    return _finalize_axis_v3(
        best.period_px,
        signal,
        loop_centers,
        center_axis_index,
        p_centers_for_positions,
        [d.period_px for d in candidate_details],
        reason,
        candidate_details,
        best.final_score,
        instability,
        uncertain,
        uncertain_reason,
    )


# --- Experimental: V-shape loop-center lattice detector --------------------
#
# A parallel, INDEPENDENT path -- not called by analyze_gauge /
# _analyze_axis_v3, and does not influence the SINGLE-ROI prediction (the
# /analyze endpoint, analyze_gauge itself) in any way. See
# analyze_loop_lattice_experiment, the only public entry point here.
# Real-photo diagnostics established that the periodicity-based
# detector already generates a candidate close to the true wale repeat,
# but nothing in autocorrelation/2D-support/patch-consensus/phase-
# consistency evidence can distinguish a complete knit-loop column from
# a single yarn leg by GEOMETRY -- they measure repetition and texture
# consistency, not shape. This detector instead looks explicitly for the
# geometric signature of a complete face-knit loop: two diagonal yarn
# legs of opposite orientation converging toward a shared point,
# evaluated at scales seeded by the existing periodicity candidates
# (used as a PRIOR to know what scale to search at, never as the
# answer). Kept experimental/comparison-only everywhere EXCEPT one place:
# the multi-region consensus (analyze_multi_roi, below) DOES let a
# region's counted column spacing from here outrank its own periodicity
# estimate for the WALE axis specifically, once this detector's evidence
# clears a trust threshold -- see the module comment above
# _wale_count_candidate for why, and why wale only. Every other caller
# (the /analyze endpoint's loop_lattice_debug, Developer diagnostics)
# still only ever shows this alongside the real prediction, never inside it.

LOOP_SCALE_HALF_WIDTH_FRACTION = 0.5   # candidate loop "radius" as a fraction of the periodicity candidate period
MIN_LOOP_LATTICE_SEPARATION_FRACTION = 0.6  # min fraction of scale between two accepted loop-center local maxima
LOOP_RESPONSE_PERCENTILE = 70          # keep only local maxima above this percentile of the response map's own values
MIN_LATTICE_POINTS = 4                 # fewer detected centers than this and a spacing estimate isn't trustworthy
MIN_ROW_SUPPORT_FOR_COLUMN = 2         # a candidate wale column needs V-shape evidence from at least this many course rows
COLUMN_CLUSTER_FRACTION = 0.5          # x-position tolerance for "same column", as a fraction of the trial scale
ROW_BAND_HALF_FRACTION = 0.4           # half-height of each course-row search band, as a fraction of course-row spacing


@dataclass
class LoopLatticeResult:
    """
    Output of the experimental V-shape loop-center lattice detector (see
    analyze_loop_lattice_experiment). All positions are in FULL-IMAGE
    pixel coordinates (offset by the ROI origin), matching
    GaugeAnalysisResult.loop_centers_px's convention.

    Course rows are taken as a given structural PRIOR (the existing,
    unmodified course detector's own row positions -- see
    analyze_loop_lattice_experiment) and used to constrain the search:
    V-shape evidence is only looked for in a narrow band around each
    known course row, not the whole ROI indiscriminately. Wale columns
    are then built from X-position consensus ACROSS those rows, not
    from any single row's detections -- a column needs support from at
    least MIN_ROW_SUPPORT_FOR_COLUMN distinct rows to be accepted, so an
    isolated one-off detection can't create a spurious wale.
    """

    # Direct detections: real, individually-measured V-shape evidence.
    direct_centers_px: List[Tuple[float, float]] = field(default_factory=list)
    # Positions where an ACCEPTED column crosses a course row that had no
    # direct detection near it -- the lattice's inference, not raw
    # evidence. Shown as hollow markers so the two are never confused.
    inferred_centers_px: List[Tuple[float, float]] = field(default_factory=list)
    # Full-image X positions (or Y, if wales run horizontally) of every
    # ACCEPTED wale column -- i.e. the teal "column" lines.
    wale_columns_px: List[float] = field(default_factory=list)
    # How many distinct course rows support each entry in wale_columns_px
    # (same order/length) -- a rough per-column confidence signal.
    column_support_counts: List[int] = field(default_factory=list)
    direct_center_count: int = 0
    row_count: int = 0        # course rows used as the structural prior
    column_count: int = 0     # accepted (multi-row-supported) wale columns
    # How many candidate x-position groups were CONSIDERED before the
    # MIN_ROW_SUPPORT_FOR_COLUMN filter -- i.e. column_count plus every
    # group that was tried and rejected for too little row support. Always
    # >= column_count. Lets a diagnostics view show "accepted N of M
    # candidates" instead of just the accepted count on its own, the same
    # visibility principle behind AxisConsensusResult.no_measurement_labels
    # (a candidate that's dropped shouldn't just disappear from the numbers).
    columns_considered: int = 0
    lattice_consistency: float = 0.0   # 0..1, spacing-regularity of the accepted columns
    wale_spacing_px: Optional[float] = None
    course_spacing_px: Optional[float] = None   # echoed from the given course rows, not re-measured here
    scale_used_px: Optional[float] = None   # which periodicity-candidate scale won
    message: str = ""
    analysis_px_per_inch: Optional[float] = None  # see GaugeAnalysisResult.analysis_px_per_inch
    analysis_scale: float = 1.0


def _diagonal_gradient_channels(gx: np.ndarray, gy: np.ndarray) -> Tuple[np.ndarray, np.ndarray]:
    """
    Project the signed Sobel gradient onto the two diagonal axes (+45
    degrees and -45 degrees), giving two channels that respond
    preferentially to "/"- and "\\"-oriented local edges respectively --
    exactly the two leg orientations of a face-knit V-shaped loop. Kept
    signed (not squared/magnitude) so a later min() of complementary
    channels can require the pair to actually be evaluated as two
    genuinely different local orientations, not just "any two strong
    edges nearby."
    """
    inv_sqrt2 = 0.7071067811865476
    diag_a = (gx + gy) * inv_sqrt2
    diag_b = (gx - gy) * inv_sqrt2
    return diag_a, diag_b


def _box_mean(channel: np.ndarray, width: int, height: int, side: str) -> np.ndarray:
    """
    Mean of `channel` over a `width` x `height` box positioned to one
    side of each output pixel (not centered on it): side="left" gives,
    at each (x, y), the mean over the box immediately to the LEFT of x;
    side="right" gives the box immediately to the RIGHT. Used to score a
    candidate loop center's two leg regions independently and
    efficiently (one box-filter call per side, rather than a
    per-candidate nested loop over every pixel).
    """
    width = max(1, int(width))
    height = max(1, int(height))
    anchor_x = width - 1 if side == "left" else 0
    anchor_y = height // 2
    return cv2.boxFilter(
        channel, ddepth=-1, ksize=(width, height), anchor=(anchor_x, anchor_y),
        normalize=True, borderType=cv2.BORDER_REPLICATE,
    )


def _v_shape_response_map(gx: np.ndarray, gy: np.ndarray, scale_px: float) -> np.ndarray:
    """
    For every pixel, how strongly does it look like the CENTER of a
    complete V-shaped knit loop at this scale: a leg of one diagonal
    orientation immediately to its left, and a leg of the OPPOSITE
    diagonal orientation immediately to its right (or vice versa -- both
    pairings are tried, since which physical diagonal appears on which
    side isn't assumed/hard-coded).

    `min()` of the two sides' evidence is deliberate (see module
    docstring): a single strong edge on only one side is exactly the
    "one yarn leg, not a complete loop" false positive this is trying to
    avoid -- BOTH sides must show real evidence. Tolerant scoring (no
    exact angle/shape match required) that still requires bilateral
    support, per the "real yarn is fuzzy, twisted, irregular" guidance.
    """
    half = max(2.0, scale_px * LOOP_SCALE_HALF_WIDTH_FRACTION)
    width = max(2, int(round(half)))
    height = max(4, int(round(half * 3)))  # taller than wide: legs span a vertical range, not one row

    diag_a, diag_b = _diagonal_gradient_channels(gx, gy)
    abs_a, abs_b = np.abs(diag_a), np.abs(diag_b)

    left_a = _box_mean(abs_a, width, height, "left")
    left_b = _box_mean(abs_b, width, height, "left")
    right_a = _box_mean(abs_a, width, height, "right")
    right_b = _box_mean(abs_b, width, height, "right")

    pairing_1 = np.minimum(left_a, right_b)  # left leg ~ diag_a, right leg ~ diag_b
    pairing_2 = np.minimum(left_b, right_a)  # left leg ~ diag_b, right leg ~ diag_a
    return np.maximum(pairing_1, pairing_2)


def _local_maxima(response: np.ndarray, min_separation_px: float, percentile: float) -> List[Tuple[float, float]]:
    """
    Non-maximum suppression: keep only pixels that are the strict max
    within a min_separation_px neighborhood AND above the given
    percentile of the response map's own (positive) values -- so a flat
    or uniformly weak map (no real loop evidence anywhere) doesn't
    return an arbitrary grid of "maxima" that aren't actually strong
    evidence of anything.
    """
    positive = response[response > 0]
    if positive.size == 0:
        return []
    threshold = float(np.percentile(positive, percentile))
    if threshold <= 0:
        return []
    size = max(3, int(round(min_separation_px)))
    local_max = maximum_filter(response, size=size, mode="nearest")
    mask = (response == local_max) & (response >= threshold)
    ys, xs = np.nonzero(mask)
    return [(float(px), float(py)) for px, py in zip(xs, ys)]


def _build_row_banded_lattice(
    gx: np.ndarray, gy: np.ndarray, rows_local: List[float], scale_px: float, image_shape: Tuple[int, int]
) -> LoopLatticeResult:
    """
    The core of the row-banded approach: search for V-shape evidence
    only in narrow bands around each given course row (never the whole
    ROI indiscriminately), then build wale columns from X-position
    CONSENSUS across those rows -- a column needs direct support from at
    least MIN_ROW_SUPPORT_FOR_COLUMN distinct rows to be accepted, so
    real but sparse/partial detections (missing loops from shadow, fuzz,
    a weak row) can still support a column without a single stray
    detection anywhere being able to invent one. All positions here are
    in the CALLER's working coordinate frame (not yet offset to the
    full image) -- see analyze_loop_lattice_experiment.
    """
    rows_sorted = sorted(rows_local)
    if len(rows_sorted) >= 2:
        row_pitch = float(np.median(np.diff(rows_sorted)))
    else:
        row_pitch = scale_px * 1.5  # rough fallback: courses are usually a bit finer than wales
    band_half = max(3.0, row_pitch * ROW_BAND_HALF_FRACTION)
    min_sep = max(3.0, scale_px * MIN_LOOP_LATTICE_SEPARATION_FRACTION)

    response = _v_shape_response_map(gx, gy, scale_px)
    h = image_shape[0]

    # (row_index, x, y) for every direct V-shape detection, confined to
    # its own row's band.
    row_points: List[Tuple[int, float, float]] = []
    for ridx, ry in enumerate(rows_sorted):
        lo = max(0, int(round(ry - band_half)))
        hi = min(h, int(round(ry + band_half)))
        if hi <= lo:
            continue
        masked = np.zeros_like(response)
        masked[lo:hi, :] = response[lo:hi, :]
        for px, py in _local_maxima(masked, min_sep, LOOP_RESPONSE_PERCENTILE):
            row_points.append((ridx, px, py))

    direct_centers = [(px, py) for _, px, py in row_points]
    if not row_points:
        return LoopLatticeResult(
            row_count=len(rows_sorted), scale_used_px=round(scale_px, 2),
            message="No V-shape evidence found in any course-row band at this scale.",
        )

    # Cluster x-positions across ALL rows into candidate wale columns.
    col_tolerance = max(3.0, scale_px * COLUMN_CLUSTER_FRACTION)
    by_x = sorted(row_points, key=lambda t: t[1])
    groups: List[List[Tuple[int, float, float]]] = []
    for item in by_x:
        if groups and abs(item[1] - np.mean([g[1] for g in groups[-1]])) <= col_tolerance:
            groups[-1].append(item)
        else:
            groups.append([item])

    wale_columns: List[float] = []
    support_counts: List[int] = []
    accepted_groups: List[List[Tuple[int, float, float]]] = []
    for group in groups:
        distinct_rows = sorted(set(r for r, _, _ in group))
        if len(distinct_rows) >= MIN_ROW_SUPPORT_FOR_COLUMN:
            wale_columns.append(float(np.median([px for _, px, _ in group])))
            support_counts.append(len(distinct_rows))
            accepted_groups.append(group)

    # Inferred markers: an accepted column crossing a row that had no
    # direct detection near it -- the lattice's inference, kept visually
    # distinct (see LoopLatticeResult docstring).
    inferred_centers: List[Tuple[float, float]] = []
    for col_x, group in zip(wale_columns, accepted_groups):
        rows_with_support = set(r for r, _, _ in group)
        for ridx, ry in enumerate(rows_sorted):
            if ridx not in rows_with_support:
                inferred_centers.append((col_x, ry))

    wale_spacing = None
    lattice_consistency = 0.0
    if len(wale_columns) >= 2:
        sorted_cols = sorted(wale_columns)
        # N columns -> N-1 center-to-center intervals, not N -- np.diff
        # already gives exactly that, not "span / N".
        diffs = np.diff(sorted_cols)
        med = float(np.median(diffs)) if diffs.size else 0.0
        if med > 0:
            kept = diffs[(diffs >= med * 0.4) & (diffs <= med * 2.0)]
            if kept.size:
                wale_spacing = round(float(np.median(kept)), 2)
                mad = float(np.median(np.abs(kept - wale_spacing)))
                lattice_consistency = float(np.clip(1.0 - (mad / wale_spacing), 0.0, 1.0)) if wale_spacing > 0 else 0.0

    course_spacing = round(row_pitch, 2) if len(rows_sorted) >= 2 else None

    return LoopLatticeResult(
        direct_centers_px=direct_centers,
        inferred_centers_px=inferred_centers,
        wale_columns_px=wale_columns,
        column_support_counts=support_counts,
        direct_center_count=len(direct_centers),
        row_count=len(rows_sorted),
        column_count=len(wale_columns),
        columns_considered=len(groups),
        lattice_consistency=round(lattice_consistency, 3),
        wale_spacing_px=wale_spacing,
        course_spacing_px=course_spacing,
        scale_used_px=round(scale_px, 2),
    )


def analyze_loop_lattice_experiment(
    image_bgr: np.ndarray,
    roi: Tuple[int, int, int, int],
    orientation: Orientation,
    course_rows_px: Optional[List[float]] = None,
    pixels_per_mm: Optional[float] = None,
) -> LoopLatticeResult:
    """Front door: the same working-scale rule as analyze_gauge (see
    WORKING_PX_PER_INCH). `course_rows_px` are NATIVE full-image coordinates
    whatever the scale; every position and spacing comes back native."""
    working = _working_area(image_bgr, roi, pixels_per_mm)
    if working is None:
        return _analyze_loop_lattice_experiment_at_scale(image_bgr, roi, orientation, course_rows_px)
    small, (x0, y0, w, h), fx, fy = working
    wale_direction, _ = _direction_for(orientation)
    wale_along_x = wale_direction == "horizontal"
    # course rows run along the frame's OTHER axis
    f_row, off_row = (fy, y0) if wale_along_x else (fx, x0)
    f_col, off_col = (fx, x0) if wale_along_x else (fy, y0)
    rows_small = None
    if course_rows_px:
        rows_small = [(v - off_row) * f_row for v in course_rows_px]
    res = _analyze_loop_lattice_experiment_at_scale(
        small, (0, 0, small.shape[1], small.shape[0]), orientation, rows_small
    )
    res.direct_centers_px = [(cx / fx + x0, cy / fy + y0) for cx, cy in res.direct_centers_px]
    res.inferred_centers_px = [(cx / fx + x0, cy / fy + y0) for cx, cy in res.inferred_centers_px]
    res.wale_columns_px = [c / f_col + off_col for c in res.wale_columns_px]
    if res.wale_spacing_px is not None:
        res.wale_spacing_px = res.wale_spacing_px / f_col
    if res.course_spacing_px is not None:
        res.course_spacing_px = res.course_spacing_px / f_row
    if res.scale_used_px is not None:
        res.scale_used_px = res.scale_used_px / f_col
    if res.message:
        res.message += _scale_note(float(pixels_per_mm), fx)
    res.analysis_px_per_inch = WORKING_PX_PER_INCH
    res.analysis_scale = fx
    return res


def _analyze_loop_lattice_experiment_at_scale(
    image_bgr: np.ndarray,
    roi: Tuple[int, int, int, int],
    orientation: Orientation,
    course_rows_px: Optional[List[float]] = None,
) -> LoopLatticeResult:
    """
    Experimental, parallel loop-identification path (see module-level
    comment above): explicit V-shape detection constrained to bands
    around known course rows, then wale columns built from X-position
    consensus ACROSS those rows (see _build_row_banded_lattice) --
    evaluated at multiple scales seeded by the existing periodicity
    detector (used as a scale PRIOR, not the answer; the scale whose
    resulting lattice is most internally consistent wins). Completely
    independent of analyze_gauge's own prediction; callers should treat
    this as diagnostic/comparison information only, never as a
    replacement for it without deliberately deciding to do so.

    `course_rows_px` (FULL-IMAGE pixel coordinates, e.g.
    GaugeAnalysisResult.course.positions_px from a normal analyze_gauge
    call) is the "use the reliable course rows as a structural prior"
    input -- pass the EXISTING, unmodified course detector's own row
    positions here; this function only ever READS them, never adjusts
    or feeds anything back into course detection. If omitted, a coarse
    fallback estimate is computed locally (autocorrelation + peak
    detection on the course signal, the same primitives the main
    detector itself is built from) so this remains callable standalone.
    """
    if image_bgr is None or image_bgr.size == 0:
        return LoopLatticeResult(message="No image data to analyze.")

    img_h, img_w = image_bgr.shape[:2]
    x, y, w, h = roi
    x = max(0, min(int(round(x)), img_w - 1))
    y = max(0, min(int(round(y)), img_h - 1))
    w = max(0, min(int(round(w)), img_w - x))
    h = max(0, min(int(round(h)), img_h - y))
    if w < MIN_ROI_DIM_PX or h < MIN_ROI_DIM_PX:
        return LoopLatticeResult(message="Selected area is too small to analyze.")

    crop = image_bgr[y : y + h, x : x + w]
    gray = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY)

    # Work in a canonical frame where wale spacing always varies along
    # the WORKING image's x-axis (columns) and course rows are always
    # stacked along its y-axis (rows) -- transpose once up front when
    # the fabric is rotated 90 degrees, instead of duplicating every
    # piece of row/column logic below for both axis orderings. Every
    # working-frame coordinate gets transposed back at the very end.
    wale_direction, _ = _direction_for(orientation)
    wale_along_x = wale_direction == "horizontal"
    work_gray = gray if wale_along_x else gray.T
    band_offset = y if wale_along_x else x   # ROI offset along the working frame's row (course) axis
    pos_offset = x if wale_along_x else y    # ROI offset along the working frame's column (wale) axis

    # Reuse the SAME restrained preprocessing as the main detector (mild
    # CLAHE + light Gaussian smoothing + signed Sobel) -- no additional
    # or more-aggressive preprocessing that could distort the apparent
    # loop geometry.
    _, gx, gy = _enhance_texture(work_gray)

    # Wale periodicity, computed the same way analyze_gauge computes it
    # for the "horizontal" (standard) case -- used only as a scale
    # PRIOR (see docstring), never as the answer.
    wale_signal = _project(gx, axis=0)
    p0_wale, _ = _autocorrelation_spacing(wale_signal)
    if p0_wale is None:
        return LoopLatticeResult(message="No reliable periodicity to seed a loop-scale search.")

    if course_rows_px:
        rows_local = sorted(v - band_offset for v in course_rows_px)
        rows_local = [r for r in rows_local if 0 <= r < work_gray.shape[0]]
    else:
        # Standalone fallback: the same coarse autocorrelation + peak-
        # detection primitives the main course detector itself starts
        # from (read-only reuse, not a second course "decision").
        course_signal = _project(gy, axis=1)
        p0_course, _ = _autocorrelation_spacing(course_signal)
        rows_local = _detect_peaks(course_signal, p0_course) if p0_course else []

    if len(rows_local) < 2:
        return LoopLatticeResult(message="Not enough course rows available to use as a structural search prior.")

    candidate_scales = [c for c, _ in _labeled_candidates(p0_wale, MIN_PLAUSIBLE_SPACING_PX)]
    if not candidate_scales:
        candidate_scales = [p0_wale]

    # An earlier version of this loop tried blending in phase_consistency
    # here too (the same signal that fixed this exact wale/half-wale
    # ambiguity for periodicity-based candidate scoring -- see
    # ScoringWeights.phase_consistency), on the strength of it correctly
    # picking the true scale on a real ground-truth-verified photo
    # (tests/fixtures/sarahmaker-knitting-gauge.jpg) where lattice_
    # consistency alone picked the wrong one. Reverted: verified directly
    # against the real jersey fixture, it regressed two previously-
    # correct positions to a badly wrong quarter-period lock-on (ratio
    # ~0.26 instead of ~1.0) -- phase_consistency isn't reliable at the
    # very fine scales this search can explore (tiny ~9px patches, well
    # under a size where _phase_consistency_evidence's extracted patches
    # carry real signal) the way it is in the 0.5x/1x/2x range periodicity
    # scoring works with. Fixing that safely needs its own targeted,
    # verified work, not a copy-paste of a fix that only checked one
    # fixture -- left as a documented, real, NOT-yet-fixed limitation
    # (see README) rather than shipped with a known regression.
    best: Optional[LoopLatticeResult] = None
    for scale in candidate_scales:
        lattice = _build_row_banded_lattice(gx, gy, rows_local, scale, work_gray.shape)
        if best is None:
            best = lattice
            continue
        # Prefer a lattice with enough accepted columns to trust a
        # spacing estimate from; among those, the more internally
        # consistent one wins. Never picked by closeness to any
        # expected/ground-truth number -- see PART 16 in the request
        # this implements.
        best_qualifies = best.column_count >= MIN_ROW_SUPPORT_FOR_COLUMN
        candidate_qualifies = lattice.column_count >= MIN_ROW_SUPPORT_FOR_COLUMN
        if candidate_qualifies and not best_qualifies:
            best = lattice
        elif candidate_qualifies == best_qualifies and lattice.lattice_consistency > best.lattice_consistency:
            best = lattice

    if best is None:
        return LoopLatticeResult(message="No loop-center candidates found at any evaluated scale.")

    def _to_full_image(px: float, py: float) -> Tuple[float, float]:
        # (px, py) are working-frame (x, y); transpose back if we
        # transposed on the way in, then add the ROI origin.
        if wale_along_x:
            return px + x, py + y
        return py + x, px + y

    best.direct_centers_px = [_to_full_image(px, py) for px, py in best.direct_centers_px]
    best.inferred_centers_px = [_to_full_image(px, py) for px, py in best.inferred_centers_px]
    # wale_columns_px are single-axis (working-frame x) values -- the
    # corresponding full-image axis is x when wale_along_x, else y.
    best.wale_columns_px = [c + pos_offset for c in best.wale_columns_px]

    if not best.wale_columns_px and not best.message:
        best.message = "No wale columns had support from enough course rows at any evaluated scale."
    return best


# --- Repeat counting by template match (user-anchored) -------------------
#
# Every wale/course detection path in this file so far -- raw
# autocorrelation, the v0.3 candidate scorer, the loop-lattice V-shape
# counter -- works by discovering periodicity purely from the image's own
# frequency content, with no ground truth for what one real repeat looks
# like. Real-photo diagnostics throughout this project have repeatedly
# found the same failure mode as a result: some yarns have a second,
# genuinely periodic signal (most often ply twist) at close to double the
# true stitch frequency, and nothing that only looks at "how periodic is
# this candidate" can fully tell it apart from the real repeat, because a
# half-repeat is mathematically just as periodic as the true one.
#
# This path sidesteps that ambiguity by construction instead of trying to
# out-score it: the user marks two points spanning ONE confirmed repeat
# (e.g. the same point on two adjacent loops, one column/row apart). That
# patch becomes a template, searched for via normalized cross-correlation
# (classical CV, cv2.matchTemplate -- no ML) across the rest of the
# region. A texture that's periodic at the wrong frequency can still fool
# a periodicity signal, but it can't produce a false match against a
# specific, real, human-confirmed patch of pixels -- there's no harmonic
# for a direct image match to be ambiguous about.
#
# _template_match_consistency_score (below, after count_repeats_by_
# template_match) is the automatic sibling: the same walking-match
# technique, but self-anchored from a real detected peak per candidate
# instead of a human click, feeding "does a real patch of texture keep
# recurring at this spacing" into _score_candidates as one more evidence
# term alongside periodicity/structural/phase-consistency.

TEMPLATE_MATCH_MIN_PERIOD_PX = 4.0        # anchor points closer than this aren't a usable template
TEMPLATE_MATCH_HEIGHT_FRACTION = 1.6      # template extent along the orthogonal axis, as a multiple of the seed period -- wide enough to carry real 2D texture, not a one-pixel-thin sliver
TEMPLATE_MATCH_MIN_CORRELATION = 0.35     # normalized cross-correlation floor to count a location as a real match, not a fluke -- lower than it looks like it should be, deliberately: real (non-synthetic) fabric's natural stitch-to-stitch variation genuinely doesn't reach much higher self-similarity even between correctly-adjacent repeats (verified directly against the real jersey fixture: 0.45 cut the walk off after 2 steps in each direction with scores hovering right at the cutoff, while 0.35 found 7-8 consecutive, consistently-spaced true repeats per direction). This is safe to keep low because the geometric window (TEMPLATE_MATCH_WALK_MIN_FRACTION/MAX_FRACTION) is the primary safeguard against matching the wrong harmonic, not this threshold -- it only ever gets to choose among candidates already constrained to a narrow band around the expected next position, so a lower floor mainly costs a few genuinely-empty steps, not harmonic confusion.
TEMPLATE_MATCH_MIN_MATCHES_FOR_CONFIDENCE = 3  # fewer real matches than this and confidence is capped low regardless of correlation strength
# How far from the current position to look for the NEXT repeat while
# walking outward (see the module comment and count_repeats_by_template_
# match's docstring for why this walks instead of matching the whole
# region against one fixed template): real, non-synthetic fabric drifts
# in appearance (lighting, fiber irregularity, slight curvature) enough
# that correlation against a far-away reference patch degrades below any
# reasonable fixed threshold long before real photos run out of visible
# repeats -- verified directly against the real jersey fixture, where a
# single whole-region match against one template found only 4 of the
# ~14 true repeats in the region, guessing a spacing 4x too large from
# the sparse, irregular survivors. Walking with a LOCAL search window and
# a periodically-refreshed template (the newest match becomes the
# reference for finding the next one) keeps every single comparison
# short-range, where real fabric similarity actually holds up.
TEMPLATE_MATCH_WALK_MIN_FRACTION = 0.65
TEMPLATE_MATCH_WALK_MAX_FRACTION = 1.45
TEMPLATE_MATCH_MAX_STEPS = 200  # hard safety cap on walk length either direction, independent of ROI size


@dataclass
class RepeatMatchResult:
    """
    Result of count_repeats_by_template_match. An independent wale/course
    evidence source, alongside (not replacing) autocorrelation-based
    periodicity and loop-lattice counting -- see the module comment
    above. `match_positions_px` are repeat CENTERS, in full-image pixel
    coordinates, ordered along the search axis.
    """

    success: bool
    message: str = ""
    spacing_px: Optional[float] = None
    match_count: int = 0
    match_positions_px: List[float] = field(default_factory=list)
    match_scores: List[float] = field(default_factory=list)  # normalized cross-correlation at each accepted match, same order as match_positions_px
    confidence: float = 0.0
    template_width_px: float = 0.0
    template_height_px: float = 0.0
    seed_period_px: float = 0.0


def _walk_template_matches(
    band: np.ndarray,
    template_w: int,
    seed_period: float,
    anchor_center: float,
    initial_template: np.ndarray,
    extract_fn: Callable[[float], Optional[np.ndarray]],
) -> List[Tuple[float, float]]:
    """
    Shared walking-match core for both the user-anchored repeat counter
    (count_repeats_by_template_match) and automatic candidate-period
    validation (_template_match_consistency_score) -- see the module
    comment above count_repeats_by_template_match for the full rationale
    (why walking outward with a periodically-refreshed reference, rather
    than matching the whole region against one fixed template).

    Starting from `anchor_center`, walks outward in both directions,
    repeatedly searching a LOCAL window one step further out for the
    NEAREST match (not the highest-scoring one anywhere in the window --
    see the inline comment below for why that distinction matters) of
    the current reference template, refreshing that reference to the
    newest match after every step. Each direction stops the moment a
    step finds nothing above threshold, a window runs off the edge of
    the region, or TEMPLATE_MATCH_MAX_STEPS is hit.

    `extract_fn(center_x)` must return the template_w-wide patch of
    `band` centered at `center_x`, or None if that position is out of
    bounds / has no usable texture -- same contract callers already use
    to build `initial_template`.

    Returns [(position, score), ...] sorted by position (ascending),
    including the anchor itself (score 1.0, since it trivially matches
    itself) -- positions are in `band`'s own column-index space, same
    space `anchor_center` and `extract_fn` already work in; converting
    to any other coordinate frame is the caller's job.
    """
    def _walk(step_sign: int) -> List[Tuple[float, float]]:
        found: List[Tuple[float, float]] = []
        reference = initial_template
        current = anchor_center
        for _ in range(TEMPLATE_MATCH_MAX_STEPS):
            lo = int(round(current + step_sign * seed_period * TEMPLATE_MATCH_WALK_MIN_FRACTION))
            hi = int(round(current + step_sign * seed_period * TEMPLATE_MATCH_WALK_MAX_FRACTION))
            lo, hi = min(lo, hi), max(lo, hi)
            # window_lo/window_hi are chosen so that match CENTERS
            # (window_lo + idx + template_w/2, for idx in [0, window
            # width - template_w]) range over exactly [lo, hi] -- no
            # extra margin. An earlier version added a stray extra
            # `+ template_w` here, over-extending the window enough that
            # a backward walk's "nearest" end could cross back past
            # `current` itself, corrupting which physical position each
            # response index actually corresponded to (verified directly
            # against the real jersey fixture: caused runaway ~2px
            # "steps" in the wrong direction instead of ~35px ones).
            window_lo = max(0, lo - template_w // 2)
            window_hi = min(band.shape[1], hi + template_w // 2)
            if window_hi - window_lo < template_w:
                break
            window = band[:, window_lo:window_hi]
            response = cv2.matchTemplate(window, reference, cv2.TM_CCOEFF_NORMED)[0]
            if response.size == 0:
                break
            # The NEAREST qualifying match, not the highest-scoring one
            # anywhere in the window -- on a very regular fabric, a
            # position a full extra period further away can score
            # marginally higher than the true next repeat by sheer
            # coincidence (verified directly: a synthetic near-perfectly
            # periodic texture made a plain argmax skip straight past the
            # adjacent repeat to the one after it, silently halving the
            # apparent count). response indices run left-to-right = near-
            # to-far from `current` when walking forward, far-to-near
            # when walking backward, since the window is built starting
            # just past `current` in the walk direction either way.
            order = range(len(response)) if step_sign > 0 else range(len(response) - 1, -1, -1)
            match_idx = next((i for i in order if response[i] >= TEMPLATE_MATCH_MIN_CORRELATION), None)
            if match_idx is None:
                break
            match_score = float(response[match_idx])
            match_center = window_lo + match_idx + template_w / 2.0
            found.append((match_center, match_score))
            refreshed = extract_fn(match_center)
            reference = refreshed if refreshed is not None else reference
            current = match_center
        return found

    forward = _walk(+1)
    backward = _walk(-1)
    return [*backward[::-1], (anchor_center, 1.0), *forward]


def count_repeats_by_template_match(
    image_bgr: np.ndarray,
    roi: Tuple[int, int, int, int],
    anchor_start: Tuple[float, float],
    anchor_end: Tuple[float, float],
    orientation: Orientation,
    axis: Literal["wale", "course"],
) -> RepeatMatchResult:
    """
    Count real occurrences of a user-confirmed repeat by template-
    matching it across `roi`.

    Args:
        image_bgr: full source image, as decoded by OpenCV.
        roi: (x, y, width, height) to search within, full-image pixel
             coordinates -- typically an already-approved measurement
             area.
        anchor_start, anchor_end: two full-image pixel points the user
             placed on the SAME visual feature of two adjacent repeats
             (e.g. the same leg-crossing on one loop, then the next loop
             over) -- the distance between them along the relevant axis
             seeds both the template size and the initial period
             estimate. Order doesn't matter.
        orientation: same meaning as analyze_gauge's -- which way the
             photo is rotated relative to the fabric.
        axis: "wale" to search along the wale (column) direction, or
             "course" for the course (row) direction. Independent of
             which axis the anchor points happen to differ more along --
             the caller decides which repeat this is, the same way the
             orientation control decides which way is which everywhere
             else in this file.
    """
    if image_bgr is None or image_bgr.size == 0:
        return RepeatMatchResult(success=False, message="No image data to analyze.")

    img_h, img_w = image_bgr.shape[:2]
    x, y, w, h = roi
    x = max(0, min(int(round(x)), img_w - 1))
    y = max(0, min(int(round(y)), img_h - 1))
    w = max(0, min(int(round(w)), img_w - x))
    h = max(0, min(int(round(h)), img_h - y))
    if w < MIN_ROI_DIM_PX or h < MIN_ROI_DIM_PX:
        return RepeatMatchResult(success=False, message="Selected area is too small to analyze.")

    crop = image_bgr[y : y + h, x : x + w]
    gray = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY)

    wale_direction, course_direction = _direction_for(orientation)
    direction = wale_direction if axis == "wale" else course_direction
    along_x = direction == "horizontal"
    work_gray = gray if along_x else gray.T
    origin_x, origin_y = (x, y) if along_x else (y, x)

    def _to_working(pt: Tuple[float, float]) -> Tuple[float, float]:
        px, py = pt
        wx, wy = (px, py) if along_x else (py, px)
        return wx - origin_x, wy - origin_y

    sx, sy = _to_working(anchor_start)
    ex, ey = _to_working(anchor_end)
    seed_period = abs(ex - sx)
    if seed_period < TEMPLATE_MATCH_MIN_PERIOD_PX:
        return RepeatMatchResult(success=False, message="The two marked points are too close together to use as one repeat.")

    anchor_wx = min(sx, ex)
    anchor_wy = (sy + ey) / 2.0

    template_w = int(round(seed_period))
    template_h = int(round(seed_period * TEMPLATE_MATCH_HEIGHT_FRACTION))
    template_h = max(TEMPLATE_MATCH_MIN_PERIOD_PX, min(template_h, work_gray.shape[0]))
    template_h = int(round(template_h))

    ty0 = int(round(anchor_wy - template_h / 2.0))
    ty0 = max(0, min(ty0, work_gray.shape[0] - template_h))
    band = work_gray[ty0 : ty0 + template_h, :]
    if template_w <= 0 or template_h <= 0 or band.shape[1] < template_w:
        return RepeatMatchResult(success=False, message="The marked repeat falls outside the measurement area.")

    def _extract(center_x: float) -> Optional[np.ndarray]:
        t0 = int(round(center_x - template_w / 2.0))
        if t0 < 0 or t0 + template_w > band.shape[1]:
            return None
        patch = band[:, t0 : t0 + template_w]
        if patch.shape[1] != template_w or np.std(patch) < 1e-6:
            return None
        return patch

    anchor_center = anchor_wx + template_w / 2.0
    first_template = _extract(anchor_center)
    if first_template is None:
        return RepeatMatchResult(success=False, message="The marked area doesn't have enough texture to search with.")

    matches_working = _walk_template_matches(band, template_w, seed_period, anchor_center, first_template, _extract)

    if len(matches_working) < 2:
        return RepeatMatchResult(
            success=False,
            message="No other matches found for the marked repeat -- try a different pair of points.",
            template_width_px=template_w, template_height_px=template_h, seed_period_px=seed_period,
        )

    # working_x is a position along the search axis, relative to the
    # crop's own origin -- origin_x already holds the ROI's offset along
    # THAT axis in full-image coordinates regardless of whether a
    # transpose happened (see its assignment above), so the same
    # addition converts back correctly either way. The result is a
    # single scalar per match (a position along the search axis), the
    # same convention AxisResult.positions_px already uses elsewhere in
    # this file -- not a 2D point.
    positions = [m[0] + origin_x for m in matches_working]
    scores = [m[1] for m in matches_working]

    spacing_px: Optional[float] = None
    if len(positions) >= 2:
        diffs = np.diff(sorted(positions))
        diffs = diffs[diffs >= MIN_PLAUSIBLE_SPACING_PX]
        if diffs.size:
            spacing_px = float(np.median(diffs))
    if spacing_px is None:
        spacing_px = seed_period

    match_count_score = float(np.clip(len(positions) / (TEMPLATE_MATCH_MIN_MATCHES_FOR_CONFIDENCE * 2), 0.0, 1.0))
    mean_score = float(np.mean(scores)) if scores else 0.0
    spacing_consistency = 1.0
    if len(positions) >= 3:
        diffs = np.diff(sorted(positions))
        diffs = diffs[diffs >= MIN_PLAUSIBLE_SPACING_PX]
        if diffs.size and np.mean(diffs) > 0:
            cv = float(np.std(diffs) / np.mean(diffs))
            spacing_consistency = float(np.clip(1.0 - cv, 0.0, 1.0))
    confidence = float(np.clip(0.5 * mean_score + 0.3 * spacing_consistency + 0.2 * match_count_score, 0.0, 1.0))
    if len(positions) < TEMPLATE_MATCH_MIN_MATCHES_FOR_CONFIDENCE:
        confidence = min(confidence, 0.4)

    message = f"Matched {len(positions)} repeat(s) at {mean_score * 100:.0f}% average confidence."
    if len(positions) < TEMPLATE_MATCH_MIN_MATCHES_FOR_CONFIDENCE:
        message += " Few matches found; consider a larger measurement area or a different anchor."

    return RepeatMatchResult(
        success=True,
        message=message,
        spacing_px=round(spacing_px, 3),
        match_count=len(positions),
        match_positions_px=[round(p, 2) for p in positions],
        match_scores=[round(s, 3) for s in scores],
        confidence=round(confidence, 4),
        template_width_px=template_w,
        template_height_px=template_h,
        seed_period_px=round(seed_period, 2),
    )


def _template_match_consistency_score(
    normalized_2d: Optional[np.ndarray],
    signal: np.ndarray,
    candidate_period: float,
    lag_dx: bool,
    height_fraction: Optional[float] = None,
) -> float:
    """
    Automatic, self-anchored sibling of count_repeats_by_template_match:
    a NEW evidence signal for _score_candidates, independent of every
    other term there. None of autocorrelation strength, 2D support,
    structural (fold/center-pitch), patch consensus, or phase consistency
    directly confirm "does this SAME real patch of texture, template-
    matched with a periodically-refreshed reference, actually keep
    recurring at this candidate's spacing" -- this does, using the exact
    walking-match technique the user-anchored path already proved out
    against real photos this session (see the module comment above
    count_repeats_by_template_match), just anchored from a real detected
    peak instead of a human click.

    Anchors at the MIDDLE detected peak for `candidate_period` (not an
    edge one -- more room to walk both directions before running off the
    ROI), extracts a template spanning a band around that peak (same
    TEMPLATE_MATCH_HEIGHT_FRACTION tuned for the user-anchored path, not
    the full ROI extent -- reusing an already-validated parameter rather
    than inventing an untested convention), and walks outward with
    _walk_template_matches exactly like the user-anchored path does.
    Scores from match count + spacing consistency + mean correlation, the
    same blend count_repeats_by_template_match's own confidence uses.

    Returns 0.5 -- "couldn't measure," not "neutral evidence of
    periodicity" -- when there's no 2D image, the period is too small to
    template with, or no peak could be detected to anchor from at all.
    Returns 0.0 when a real anchor was found and walked from, but nothing
    else matched anywhere nearby: genuine negative evidence that this
    candidate's spacing doesn't correspond to a real recurring patch of
    texture, not a "couldn't measure" case.

    `height_fraction` overrides TEMPLATE_MATCH_HEIGHT_FRACTION for the
    band's extent along the orthogonal axis; every existing caller leaves
    it at the default (see _subrepeat_walk_score for the one that does
    not, and why).
    """
    if normalized_2d is None or candidate_period < TEMPLATE_MATCH_MIN_PERIOD_PX:
        return 0.5
    peaks = _detect_peaks(signal, candidate_period)
    if not peaks:
        return 0.5

    if height_fraction is None:
        height_fraction = TEMPLATE_MATCH_HEIGHT_FRACTION
    work = normalized_2d if lag_dx else normalized_2d.T
    template_w = int(round(candidate_period))
    template_h = int(round(candidate_period * height_fraction))
    template_h = max(int(TEMPLATE_MATCH_MIN_PERIOD_PX), min(template_h, work.shape[0]))
    if template_w <= 0 or template_h <= 0 or work.shape[1] < template_w:
        return 0.5

    ty0 = max(0, min((work.shape[0] - template_h) // 2, work.shape[0] - template_h))
    band = work[ty0 : ty0 + template_h, :]

    def _extract(center_x: float) -> Optional[np.ndarray]:
        t0 = int(round(center_x - template_w / 2.0))
        if t0 < 0 or t0 + template_w > band.shape[1]:
            return None
        patch = band[:, t0 : t0 + template_w]
        if patch.shape[1] != template_w or np.std(patch) < 1e-6:
            return None
        return patch

    anchor_center = float(sorted(peaks)[len(peaks) // 2])
    first_template = _extract(anchor_center)
    if first_template is None:
        return 0.5

    matches = _walk_template_matches(band, template_w, candidate_period, anchor_center, first_template, _extract)
    positions = [m[0] for m in matches]
    scores = [m[1] for m in matches]
    if len(positions) < 2:
        return 0.0

    match_count_score = float(np.clip(len(positions) / (TEMPLATE_MATCH_MIN_MATCHES_FOR_CONFIDENCE * 2), 0.0, 1.0))
    mean_score = float(np.mean(scores)) if scores else 0.0
    spacing_consistency = 1.0
    if len(positions) >= 3:
        diffs = np.diff(sorted(positions))
        diffs = diffs[diffs >= MIN_PLAUSIBLE_SPACING_PX]
        if diffs.size and np.mean(diffs) > 0:
            cv = float(np.std(diffs) / np.mean(diffs))
            spacing_consistency = float(np.clip(1.0 - cv, 0.0, 1.0))
    return float(np.clip(0.5 * mean_score + 0.3 * spacing_consistency + 0.2 * match_count_score, 0.0, 1.0))


# --- Automatic measurement-area (ROI) proposal --------------------------
#
# Stage 1 of the multi-region workflow: BEFORE any gauge analysis runs,
# propose ONE candidate region -- the largest one that still looks
# regular -- for the user to review/edit/approve (see backend main.py's
# /propose-rois and the frontend's "Review Measurement Areas" step). This
# function only scores and selects a candidate region -- it never runs
# wale/course detection itself, and it has no knowledge of ground-truth
# values (those stay evaluation-only, per the project's established
# separation). A user can still manually add MORE regions afterward for
# cross-region checking (analyze_multi_roi handles any count identically);
# this function only decides the automatic starting point.
#
# Deliberately generic: the quality score below has no notion of "ruler,"
# "label," "edge," "wrinkle," or "curl" at all. A ruler/label/background
# region scores low on its own merits (usually low periodicity, and often
# low texture-consistency or extreme brightness), not because anything
# here was told to avoid it. The same is true of the local-anomaly gate
# below (_local_anomaly_fraction): it flags "a block of this window looks
# statistically unlike the REST of this same window," using the window's
# own robust (median/MAD) block statistics as the baseline, not a lookup
# table of what a ruler looks like.
#
# Real-photo motivation: a user-submitted photo of a pinned swatch (metal
# T-pins/stitch markers crossing through the fabric, a tape measure along
# one edge) got a proposed region with a pin running straight through the
# middle of it. The anomaly gate below reliably catches the LARGE, obvious
# half of that report -- a ruler/tape measure dominating a real fraction
# of a window, validated against a real photo's actual ruler strip, see
# _local_anomaly_fraction's docstring for the numbers -- but a THIN pin
# specifically turned out to be a much harder case: every classical-CV
# formulation tried (see that same docstring) either missed it or false-
# positived on real fabric's own natural local-contrast variation.
# Disclosed as open work rather than shipped as a false guarantee.

# Candidate sizes to try, LARGEST first, in inches -- the proposal picks
# the largest one whose best positions can fill ROI_PROPOSAL_MIN_REGIONS
# regular slots, so the result is "as many large regular areas as the
# fabric supports," not a fixed size or a fixed count. Sizes that don't
# fit the image at all (window_px too big) are skipped automatically;
# the smallest entries match the original per-region target from the
# first version of this function (a single fixed ~0.75-1in window).
CANDIDATE_SIZE_INCHES = [3.0, 2.5, 2.0, 1.5, 1.25, 1.0, 0.875, 0.75]
ROI_PROPOSAL_STRIDE_FRACTION = 0.35      # candidate grid step, as a fraction of the window size
ROI_PROPOSAL_MIN_QUALITY = 0.45          # a large region is stricter-vetted than the old small-window floor -- fewer, larger regions means each one matters more
ROI_PROPOSAL_EDGE_MARGIN_FRACTION = 0.02 # keep candidate windows off the outer image border
ROI_PROPOSAL_LABELS = "ABCDEF"
ROI_PROPOSAL_MIN_REGIONS = 2             # below this, single-region measurement has no cross-check at all -- prefer a smaller size that supports 2+ over a bigger size that only supports 1
ROI_PROPOSAL_MAX_REGIONS = 4             # large regions are individually more expensive to review than the old small ones -- fewer of them is the point
# Proposed regions are explicitly allowed to overlap (see
# propose_measurement_rois's docstring for why) -- this only rejects a
# near-EXACT duplicate of an already-selected region, not "too close."
ROI_PROPOSAL_MAX_OVERLAP_IOU = 0.9

# Quality-score component weights (sum to 1.0). Periodicity and
# periodicity-consistency get the largest weights: periodicity is "does
# this patch actually repeat" (the strongest signal against background/
# ruler/label), and periodicity-consistency is "does it repeat the SAME
# way everywhere in the patch" (the strongest signal against a curled,
# stretched, or wrinkled area -- which can still be locally periodic and
# high-contrast, just geometrically distorted).
ROI_QUALITY_WEIGHTS = {
    "sharpness": 0.15,
    "contrast": 0.10,
    "periodicity": 0.25,
    "texture_consistency": 0.20,
    "brightness_score": 0.10,
    "periodicity_consistency": 0.20,
}


@dataclass(frozen=True)
class ProposedRoi:
    """One automatically-proposed candidate measurement area, in full-image pixel coordinates."""

    x: int
    y: int
    width: int
    height: int
    label: str
    quality_score: float
    sharpness: float
    contrast: float
    periodicity: float
    texture_consistency: float
    brightness_score: float
    periodicity_consistency: float = 0.5


@dataclass
class RoiProposalResult:
    success: bool
    message: str = ""
    rois: List[ProposedRoi] = field(default_factory=list)
    window_size_px: Optional[int] = None


def _periodicity_consistency_score(crop_gray: np.ndarray) -> float:
    """
    Whether the dominant repeat period stays roughly the SAME across
    different parts of this candidate window -- a flat, undistorted knit
    patch repeats at close to the same spacing everywhere in it; a
    curled, stretched, or wrinkled area compresses/expands the apparent
    stitch spacing differently in different parts of the same window,
    even though periodicity/texture-consistency scored on the window AS
    A WHOLE can still look fine (each part still "has a repeat," just
    not the SAME repeat as the part next to it).

    (An earlier version of this signal measured local gradient
    ORIENTATION consistency instead. That penalized genuinely flat knit
    fabric too: a stitch's V-shape has diagonal legs in two directions
    plus strong vertical/horizontal edges, so even undistorted fabric has
    no single dominant gradient direction -- confirmed on the real jersey
    fixture, which scored ~0.28 despite being flat and clean. Comparing
    the actual measured PERIOD across quadrants, reusing the same 1D-
    autocorrelation primitive the real detector and the rest of this
    quality score already use, measures the thing that actually matters
    for a gauge reading and doesn't carry that false-positive.)

    Splits the crop into four quadrants, measures each quadrant's own
    dominant period along both projections, and scores how tightly the
    four quadrant estimates agree with each other in LOG-space (so a
    given relative disagreement, e.g. "20% different," is judged the
    same way regardless of the fabric's own gauge) -- separately for the
    x- and y-projection periods, then averages the two.
    """
    h, w = crop_gray.shape[:2]
    half_h, half_w = h // 2, w // 2
    if half_h < 20 or half_w < 20:
        return 0.5  # too small to subdivide meaningfully -- neutral, not penalized

    quadrants = [
        crop_gray[:half_h, :half_w], crop_gray[:half_h, half_w:],
        crop_gray[half_h:, :half_w], crop_gray[half_h:, half_w:],
    ]

    x_periods: List[float] = []
    y_periods: List[float] = []
    for q in quadrants:
        _, gx, gy = _enhance_texture(q)
        px, _ = _autocorrelation_spacing(_project(gx, axis=0))
        py, _ = _autocorrelation_spacing(_project(gy, axis=1))
        if px is not None:
            x_periods.append(px)
        if py is not None:
            y_periods.append(py)

    def _agreement(periods: List[float]) -> Optional[float]:
        if len(periods) < 2:
            return None  # not enough signal on this projection to judge either way
        log_vals = np.log(np.array(periods))
        spread = float(log_vals.max() - log_vals.min())
        # 0 log-spread (identical period everywhere) -> 1.0; ~0.7 log-
        # spread (about a 2x difference between the most/least extreme
        # quadrant) or more -> essentially no agreement -> 0.0.
        return float(np.clip(1.0 - spread / 0.7, 0.0, 1.0))

    scores = [s for s in (_agreement(x_periods), _agreement(y_periods)) if s is not None]
    if not scores:
        return 0.5  # neither projection had enough signal to judge -- neutral
    return float(np.clip(sum(scores) / len(scores), 0.0, 1.0))


def _texture_consistency_score(crop_f: np.ndarray, grid: int = 4) -> float:
    """
    How uniform the local contrast is across a coarse grid of sub-blocks.
    Real knit fabric has fairly even texture energy everywhere in a
    representative crop; a region straddling a fold/seam/shadow boundary,
    or a mix of fabric and background, has sub-blocks with wildly
    different local contrast.
    """
    h, w = crop_f.shape[:2]
    if h < grid * 4 or w < grid * 4:
        return 0.5  # too small to subdivide meaningfully -- neutral, not penalized
    block_h = h // grid
    block_w = w // grid
    local_stds = [
        float(crop_f[gy * block_h:(gy + 1) * block_h, gx * block_w:(gx + 1) * block_w].std())
        for gy in range(grid)
        for gx in range(grid)
    ]
    local_stds = np.array(local_stds)
    mean_std = float(local_stds.mean())
    if mean_std < 1e-6:
        return 0.0  # perfectly flat everywhere -- no texture at all, not "consistent" texture
    coefficient_of_variation = float(local_stds.std() / mean_std)
    return float(np.clip(1.0 - coefficient_of_variation, 0.0, 1.0))


def _brightness_score(mean_brightness: float) -> float:
    """1.0 within a comfortable mid-range, falling off toward 0 at black/blown-out."""
    lo, hi = 60.0, 200.0
    if lo <= mean_brightness <= hi:
        return 1.0
    if mean_brightness < lo:
        return float(np.clip(mean_brightness / lo, 0.0, 1.0))
    return float(np.clip((255.0 - mean_brightness) / (255.0 - hi), 0.0, 1.0))


def _roi_quality_score(crop_gray: np.ndarray, sharpness_ceiling: Optional[float] = None) -> Tuple[float, dict]:
    """
    Generic image-quality score for an automatically-proposed measurement
    area candidate -- NOT the final gauge-detection confidence (that's
    computed per-approved-ROI, later, by analyze_gauge). Used only to
    rank and select candidate regions before the user ever sees them.

    `sharpness_ceiling` is the Laplacian variance at which a window's
    sharpness term saturates at 1.0. propose_measurement_rois passes the
    PHOTO'S OWN clean-fabric level (_global_sharpness_baseline) -- see
    ROI_PROPOSAL_SHARPNESS_FALLBACK_CEILING for why a fixed number cannot
    do this job; the fixed number is the fallback for a caller that has
    no photo to measure (the unit tests score single crops) and for a
    photo with too little textured area to establish a baseline.
    """
    if crop_gray.size == 0:
        parts = dict(
            sharpness=0.0, contrast=0.0, periodicity=0.0, texture_consistency=0.0,
            brightness_score=0.0, periodicity_consistency=0.0,
        )
        return 0.0, parts

    crop_f = crop_gray.astype(np.float32)

    # Sharpness: variance of the Laplacian -- low for blur, high for
    # crisp edges -- against a ceiling so no single outlier crop can
    # dominate the ranking on this term. The ceiling is the photo's own
    # clean-fabric level wherever the caller could measure one: a window
    # AT that level is as sharp as this fabric gets (1.0), a window under
    # it is softer than the fabric around it (defocus, motion, a curled
    # edge), and a window ABOVE it is sharper than fabric can be -- a
    # ruler's print, a label -- which is capped, never rewarded.
    ceiling = (
        float(sharpness_ceiling)
        if sharpness_ceiling is not None and sharpness_ceiling > 1e-6
        else ROI_PROPOSAL_SHARPNESS_FALLBACK_CEILING
    )
    sharpness_raw = float(cv2.Laplacian(crop_gray, cv2.CV_32F).var())
    sharpness = float(np.clip(sharpness_raw / ceiling, 0.0, 1.0))

    # Local contrast: plain std-dev of intensity. Flat background or a
    # blown-out region both score low here.
    contrast = float(np.clip(float(crop_f.std()) / 50.0, 0.0, 1.0))

    texture_consistency = _texture_consistency_score(crop_f)

    # Periodicity strength: reuse the same 1D-autocorrelation primitive
    # the real wale/course detector uses, on both projections of this
    # crop. Genuine knit texture autocorrelates strongly at some lag; a
    # ruler, label, or empty background does not -- this is what lets the
    # scorer avoid those regions without ever being told what they are.
    _, gx, gy = _enhance_texture(crop_gray)
    _, strength_x = _autocorrelation_spacing(_project(gx, axis=0))
    _, strength_y = _autocorrelation_spacing(_project(gy, axis=1))
    periodicity = float(max(strength_x, strength_y))

    brightness_score = _brightness_score(float(crop_f.mean()))

    periodicity_consistency = _periodicity_consistency_score(crop_gray)

    parts = dict(
        sharpness=sharpness,
        contrast=contrast,
        periodicity=periodicity,
        texture_consistency=texture_consistency,
        brightness_score=brightness_score,
        periodicity_consistency=periodicity_consistency,
    )
    score = sum(parts[k] * ROI_QUALITY_WEIGHTS[k] for k in ROI_QUALITY_WEIGHTS)
    return float(np.clip(score, 0.0, 1.0)), parts


# The sharpness term's ceiling when no photo baseline is available (a
# unit test scoring one crop; a photo with under five textured blocks).
# It is NOT the production ceiling, and the reason is a measurement, not
# a preference. "Variance of the Laplacian" carries no fixed-pixel
# meaning across scales: on a textile photo it is dominated by sensor
# noise, JPEG blocking and in-camera sharpening, which no resampling law
# predicts. Measured on the eight real fixtures' KNOWN-CLEAN pinned
# crops, native scale -> the proposer's 180 px/in working copy (INTER_
# AREA): knit_09 1019 -> 453 at a resample factor of 0.963, knit_05
# 193 -> 96, knit_01 1445 -> 1099, knit_08 1016 -> 715, knit_06 879 ->
# 1355 (UP), knit_02 144 -> 608 (up 4.2x at a factor of 0.152) -- against
# the s^4 a smooth texture would follow (0.001 .. 0.86 over the same
# rows). Clean fabric at the working scale spans 96 .. 1355, so there is
# no single value at 180 px/in that is "the level sharp fabric reaches":
# whichever number is typed here, some clean photo sits well under it,
# and on THAT photo any window that borrows a strip of a ruler (whose
# print reads 5,000-7,000 at the working scale, above fabric at every
# scale) wins the sharpness term outright. This is how the ruler-band
# regression entered at 180 px/in: the synthetic fabric's 711 at native
# was pixel noise (sigma 6 white noise through the 3x3 Laplacian is 720
# by arithmetic) that INTER_AREA averaged down to 265, under this
# ceiling, while the ruler strip's hard edges stayed over it. So the
# production ceiling is the photo's OWN clean-fabric level, measured at
# the scale the proposer runs at (_global_sharpness_baseline -- the same
# construction as the anomaly gate's _global_local_std_baseline), and
# this constant is reached only where that cannot be measured.
ROI_PROPOSAL_SHARPNESS_FALLBACK_CEILING = 500.0

# Fixed-PIXEL constants of the proposer, audited at the working scale
# (ROI_PROPOSAL_WORKING_PX_PER_INCH, 180 px/in, 7.09 px/mm -- the finest
# image the proposer ever sees; a coarser photo runs at its own scale,
# as it always did):
#   * the 16 px fabric / anomaly block is 2.26 mm. The anomaly fraction's
#     0.5 gate, its 4-MAD multiplier and the 10-grey-level fabric floor
#     were swept on the two real fixtures at THEIR native scales -- the
#     jersey at 166 px/in (16 px = 2.45 mm) and the teal at 273 px/in
#     (1.49 mm) -- so the working scale sits inside the span those
#     thresholds were set over. Unchanged.
#   * the minimum sizes: _periodicity_consistency_score's 20 px half-
#     crop (a 40 px crop, 5.6 mm), _local_anomaly_fraction's four blocks
#     (64 px, 9.0 mm), MIN_ROI_DIM_PX * 2 (80 px, 11.3 mm) are each well
#     under the smallest window tried, 0.75 in = 135 px. Unchanged.
#   * the kernels are the analyser's own primitives, reused: the 3x3
#     Gaussian and Sobel in _enhance_texture, SMOOTHING_WINDOW_PX = 3 and
#     MIN_PLAUSIBLE_SPACING_PX = 3 in _project / _autocorrelation_spacing
#     -- 3 px is 0.42 mm, 60 repeats per inch, finer than any knit; the
#     CLAHE 8x8 tile grid and the texture-consistency 4x4 grid are counts.
#     Unchanged.
#   * the sharpness ceiling: the one constant with no consistent value at
#     any scale -- replaced by the photo's own baseline, above.
ROI_PROPOSAL_BACKGROUND_BLOCK_PX = 16       # block size for the coarse fabric-vs-background variance map
ROI_PROPOSAL_BACKGROUND_STD_THRESHOLD = 10.0  # blocks with local std-dev below this count as "background"
ROI_PROPOSAL_MIN_FABRIC_FRACTION = 0.97       # a candidate window must be at least this "fabric" to be considered at all


def _roi_iou(a: dict, b: dict) -> float:
    ax1, ay1, ax2, ay2 = a["x"], a["y"], a["x"] + a["w"], a["y"] + a["h"]
    bx1, by1, bx2, by2 = b["x"], b["y"], b["x"] + b["w"], b["y"] + b["h"]
    ix1, iy1 = max(ax1, bx1), max(ay1, by1)
    ix2, iy2 = min(ax2, bx2), min(ay2, by2)
    iw, ih = max(0, ix2 - ix1), max(0, iy2 - iy1)
    inter = iw * ih
    if inter <= 0:
        return 0.0
    area_a = (ax2 - ax1) * (ay2 - ay1)
    area_b = (bx2 - bx1) * (by2 - by1)
    union = area_a + area_b - inter
    return inter / union if union > 0 else 0.0


def _too_close_to_selected(cand: dict, selected: List[dict]) -> bool:
    """
    True only for a near-EXACT duplicate of an already-selected region.
    Overlap itself is fine now (see propose_measurement_rois's docstring)
    -- this just stops the grid scan from offering the same position
    twice, not from proposing genuinely overlapping regions.
    """
    return any(_roi_iou(cand, s) > ROI_PROPOSAL_MAX_OVERLAP_IOU for s in selected)


def _fabric_mask(gray_full: np.ndarray) -> np.ndarray:
    """
    Coarse per-pixel map of "has real local texture" vs "flat/uniform" --
    local std-dev, via a box-filtered mean and mean-of-squares (fast,
    same cost regardless of block size). Used only to keep proposed
    windows away from non-fabric regions (a plain background behind a
    small swatch, an empty margin, a stretch of unmarked ruler) -- NOT to
    segment the fabric's exact silhouette, and not color- or brightness-
    specific, so it generalizes across yarn colors and lighting the same
    way the rest of this quality score does.
    """
    gray_f = gray_full.astype(np.float32)
    block = ROI_PROPOSAL_BACKGROUND_BLOCK_PX
    mean = cv2.boxFilter(gray_f, ddepth=-1, ksize=(block, block), normalize=True)
    mean_sq = cv2.boxFilter(gray_f * gray_f, ddepth=-1, ksize=(block, block), normalize=True)
    variance = np.clip(mean_sq - mean * mean, 0.0, None)
    local_std = np.sqrt(variance)
    return local_std >= ROI_PROPOSAL_BACKGROUND_STD_THRESHOLD


ROI_PROPOSAL_ANOMALY_BLOCK_PX = 16      # fine block size for local-anomaly detection (matches _fabric_mask's block)
# A block's local std-dev this many robust MADs from the image-wide
# baseline (see _global_local_std_baseline) counts as an anomaly. Robust
# (median/MAD, not mean/stdev) deliberately -- a real intrusion's own
# blocks must not be allowed to drag the baseline they're compared
# against.
ROI_PROPOSAL_ANOMALY_MAD_MULTIPLIER = 4.0
ROI_PROPOSAL_ANOMALY_BRIGHTNESS_THRESHOLD = 245.0  # near-blown-out block mean -- a generic proxy for a hard, reflective surface, not yarn-color-specific
# Deliberately conservative, set from real-fixture evidence, not a round
# number picked on intuition: swept both real fixtures (tests/fixtures/
# real_jersey_sample.jpg, sarahmaker-knitting-gauge.jpg) at every
# candidate window size this function tries. Worst-case fraction on
# genuinely CLEAN fabric anywhere in either photo: ~0.38 (jersey) / ~0.36
# (teal) -- real yarn has enough of its own natural local-contrast
# variation that a tight threshold false-positives on ordinary good
# fabric. The real teal photo's actual ruler strip, by contrast, measured
# 0.60-0.74 in the same sweep. 0.5 sits between the two using real
# measured evidence on both sides, not just the synthetic case -- see
# _local_anomaly_fraction's docstring for what this gate does and
# doesn't reliably catch as a result of that real, if not huge, margin.
ROI_PROPOSAL_MAX_ANOMALY_FRACTION = 0.5
# Hard floor on periodicity_consistency specifically (see its use in
# propose_measurement_rois's grid-scan loop for why a hard gate, not
# just its existing weighted-score contribution, is needed) -- 0.5 is
# "the four quadrants' measured periods span about a 1.35x range,"
# already a real, visible inconsistency; comfortably below the ~1.0 a
# genuinely uniform patch scores, comfortably above 0.0 (~2x+ range).
ROI_PROPOSAL_MIN_PERIODICITY_CONSISTENCY = 0.6


def _global_local_std_baseline(gray_full: np.ndarray, block: int = ROI_PROPOSAL_ANOMALY_BLOCK_PX) -> Tuple[Optional[float], Optional[float]]:
    """
    Robust (median, MAD) of per-block local std-dev across the WHOLE
    photo, computed ONCE (see its call site in propose_measurement_rois)
    and reused as the reference baseline every candidate window's own
    _local_anomaly_fraction check compares against -- restricted to
    blocks that already look like "some real texture" (reusing
    _fabric_mask's own floor) so flat background doesn't skew the
    baseline downward.

    WHY a global reference instead of each window judging itself (an
    earlier version of this function did exactly that): a self-relative
    baseline structurally cannot flag a window that's uniformly
    anomalous all the way through -- there's nothing left inside that
    same window for an anomalous block to look different FROM. Confirmed
    directly: a candidate window entirely inside a real ruler strip
    scored a self-relative anomaly fraction of 0.0 (100% ruler, so every
    block matched every OTHER block in that same window) despite being
    0% fabric. A whole-image reference doesn't have that blind spot --
    the same window scores 1.0 against it.

    Returns (None, None) if there isn't enough textured area in the
    photo to establish a baseline at all -- callers should treat that as
    "couldn't measure," not "no anomaly."
    """
    gray_f = gray_full.astype(np.float32)
    mean = cv2.boxFilter(gray_f, ddepth=-1, ksize=(block, block), normalize=True)
    mean_sq = cv2.boxFilter(gray_f * gray_f, ddepth=-1, ksize=(block, block), normalize=True)
    local_std = np.sqrt(np.clip(mean_sq - mean * mean, 0.0, None))
    sampled = local_std[block // 2 :: block, block // 2 :: block]
    textured = sampled[sampled >= ROI_PROPOSAL_BACKGROUND_STD_THRESHOLD]
    if textured.size < 5:
        return None, None
    median = float(np.median(textured))
    mad = float(np.median(np.abs(textured - median)))
    return median, mad


def _global_sharpness_baseline(gray_full: np.ndarray, block: int = ROI_PROPOSAL_ANOMALY_BLOCK_PX) -> Optional[float]:
    """
    The photo's own clean-fabric sharpness: the MEDIAN per-block variance
    of the Laplacian across the whole image, over blocks that already
    read as textured by _fabric_mask's floor, computed ONCE per proposal
    run and handed to every candidate's _roi_quality_score as its
    sharpness ceiling (see ROI_PROPOSAL_SHARPNESS_FALLBACK_CEILING for
    why the ceiling has to come from the photo). A median, like the
    anomaly baseline's: a ruler band that is a sixth of the photo at
    twenty times fabric's Laplacian variance cannot move it, where a mean
    would be dragged to a level no fabric window reaches. Returns None
    where fewer than five textured blocks exist -- callers fall back to
    the fixed ceiling and the proposal still runs.
    """
    gray_f = gray_full.astype(np.float32)
    k = (block, block)
    mean = cv2.boxFilter(gray_f, ddepth=-1, ksize=k, normalize=True)
    mean_sq = cv2.boxFilter(gray_f * gray_f, ddepth=-1, ksize=k, normalize=True)
    local_std = np.sqrt(np.clip(mean_sq - mean * mean, 0.0, None))
    lap = cv2.Laplacian(gray_f, cv2.CV_32F)
    lap_mean = cv2.boxFilter(lap, ddepth=-1, ksize=k, normalize=True)
    lap_mean_sq = cv2.boxFilter(lap * lap, ddepth=-1, ksize=k, normalize=True)
    lap_var = np.clip(lap_mean_sq - lap_mean * lap_mean, 0.0, None)
    sampled_std = local_std[block // 2 :: block, block // 2 :: block]
    sampled_var = lap_var[block // 2 :: block, block // 2 :: block]
    textured = sampled_var[sampled_std >= ROI_PROPOSAL_BACKGROUND_STD_THRESHOLD]
    if textured.size < 5:
        return None
    return float(np.median(textured))


def _local_anomaly_fraction(
    crop_gray: np.ndarray,
    global_median_std: Optional[float],
    global_mad_std: Optional[float],
    block: int = ROI_PROPOSAL_ANOMALY_BLOCK_PX,
) -> float:
    """
    Fraction of this candidate window that looks anomalous against the
    whole PHOTO's own block-statistics baseline (see
    _global_local_std_baseline -- robust median/MAD local contrast, plus
    a near-blown-out brightness check), not a fixed cross-photo
    threshold -- the same generalizes-across-yarns-and-lighting spirit
    as the rest of this quality score (see the module comment above
    CANDIDATE_SIZE_INCHES). This is a HARD GATE in propose_measurement_
    rois (like the existing fabric_fraction check), not folded into
    _roi_quality_score's weighted average, so a small but severe
    intrusion isn't diluted away by everything else in the window.

    WHAT THIS RELIABLY CATCHES (validated against real photos, not just
    synthetic ones): a window that's MOSTLY OR ENTIRELY a large, obvious
    non-fabric surface -- a ruler/tape measure, a label, a sizable
    occlusion. Swept both real fixtures (tests/fixtures/real_jersey_
    sample.jpg, sarahmaker-knitting-gauge.jpg) at every window size this
    function tries: the real teal photo's actual ruler strip measured
    0.60-0.74 here, while genuinely clean fabric anywhere in either photo
    never exceeded ~0.38 (see ROI_PROPOSAL_MAX_ANOMALY_FRACTION's own
    comment for the exact numbers) -- a real, if not huge, margin, not a
    hopeful guess.

    WHAT THIS DOES NOT RELIABLY CATCH, disclosed honestly rather than
    overclaimed: an intrusion that's only a MINORITY of a large window --
    a thin pin/needle/stitch-marker crossing the fabric, or a ruler
    grazing just one edge of an otherwise-good window. A window measured
    23% ruler / 77% clean fabric during development scored only 0.24 on
    this exact metric -- inside the real clean-fabric noise range, not
    separable from it. Several other classical-CV formulations were also
    tried against the real fixtures (a per-row/per-column max-fraction
    variant, an absolute-anomalous-area variant, a brightness-only
    variant, a per-window rather than per-photo self-relative baseline --
    see this file's git history / README.md for what each one did and
    why it didn't hold up) and none reliably separated a MINORITY real
    intrusion from real fabric's own natural local variation without an
    unacceptable false-positive risk on genuinely good fabric. Left as
    open, disclosed future work rather than shipped as a false guarantee.
    A window that's mostly good fabric with only a small intrusion is
    still somewhat guarded by ranking, not gating: it scores lower on
    _roi_quality_score than a fully-clean alternative, so the greedy
    highest-quality-first selection in propose_measurement_rois still
    prefers a genuinely clean window over it WHEN ONE IS AVAILABLE -- the
    hard gate here specifically matters when a MOSTLY-bad window would
    otherwise be selected because too few better alternatives exist.
    """
    h, w = crop_gray.shape[:2]
    if h < block * 4 or w < block * 4 or global_median_std is None:
        return 0.0  # too small to judge meaningfully, or no baseline available -- don't reject on this signal alone

    gray_f = crop_gray.astype(np.float32)
    mean = cv2.boxFilter(gray_f, ddepth=-1, ksize=(block, block), normalize=True)
    mean_sq = cv2.boxFilter(gray_f * gray_f, ddepth=-1, ksize=(block, block), normalize=True)
    local_std = np.sqrt(np.clip(mean_sq - mean * mean, 0.0, None))

    # Sample on a block-spaced grid so each cell is counted once (the box
    # filter above produces a per-pixel map; we only need one reading per
    # block for this statistic).
    sampled_std = local_std[block // 2 :: block, block // 2 :: block]
    sampled_mean = mean[block // 2 :: block, block // 2 :: block]
    if sampled_std.size == 0:
        return 0.0

    # 1.4826x converts MAD to a standard-deviation-equivalent scale for a
    # normal distribution -- the usual robust-z-score convention.
    robust_scale = global_mad_std * 1.4826 if (global_mad_std or 0.0) > 1e-6 else 1.0
    contrast_outlier = np.abs(sampled_std - global_median_std) > ROI_PROPOSAL_ANOMALY_MAD_MULTIPLIER * robust_scale
    brightness_outlier = sampled_mean > ROI_PROPOSAL_ANOMALY_BRIGHTNESS_THRESHOLD
    anomaly = contrast_outlier | brightness_outlier
    return float(np.mean(anomaly))


# The proposer runs at ONE working resolution, whatever the photo's own.
# Every gate and score below carries fixed-PIXEL constants that were
# tuned on ~170-350 px/in photos: _fabric_mask's and the anomaly
# baseline's 16 px blocks with an absolute std-dev floor, MIN_PLAUSIBLE_
# SPACING_PX, the quadrant split's 20 px minimum (each audited at the
# working scale beside ROI_PROPOSAL_BACKGROUND_BLOCK_PX), and the
# Laplacian sharpness ceiling, which turned out to have no consistent
# value at any scale and now comes from the photo itself
# (_global_sharpness_baseline). On a phone-resolution photo (knit_sample_02 is 1187 px/in) a
# 16 px block sits INSIDE a single smooth yarn strand, so its local
# std-dev falls under the floor and real fabric reads as "background":
# knit_02's windows scored 31-53% fabric against the 97% gate and every
# candidate at every size was rejected before it was scored (likewise
# knit_05 at 320 px/in, 17-95%; and any photo upscaled 2x). So a photo
# finer than this is downsampled (INTER_AREA) for proposal only, the
# windows are chosen there, and their coordinates are mapped back to the
# full-resolution image -- which is what analysis then reads, untouched.
# Never upsampled: a coarser photo has nothing finer to recover.
# 180 px/in: the synthetic fixtures' own scale, the coarsest at which
# every ground-truth fixture is proposed at 0.5x / 1x / 2x of its own
# resolution, and above it the 2x-upscaled synthetic garter loses its
# proposals again (README, "Measurement-area proposal at one working
# resolution").
ROI_PROPOSAL_WORKING_PX_PER_INCH = WORKING_PX_PER_INCH  # one owner: WORKING_PX_PER_INCH above


# --- Wale-direction detection ------------------------------------------------
#
# Which image axis the wales run along, read off the proposed areas BEFORE the
# user is asked -- the orientation step pre-selects it (frontend
# syncOrientationUI). It decides nothing about the measurement: analyze_gauge
# still takes the orientation the user confirms, authoritatively, exactly as
# before (criterion 3 of the PR that added this: every run whose orientation
# was already right is byte-identical).
#
# THE SIGNAL IS #338's LEG-SLANT FIELD AND NOTHING ELSE. _orientation_field is
# the signed local lean relative to the area's own mean orientation; in a knit
# every stitch's two legs lean opposite ways, so collapsed ACROSS the wales
# (a signal that varies along the wale-spacing axis) the field alternates sign
# wale by wale and carries most of its variance, while collapsed ALONG the
# wales each row's left and right legs cancel and little is left. So the axis
# along which the collapsed field varies MORE is the wale-spacing axis: wales
# run vertically when the x-signal's variance beats the y-signal's, and
# horizontally when the y-signal's does. A bare comparison, no threshold.
# Measured on every proposed area of the eleven app-path fixtures (the eight
# photos plus the synthetic jersey, garter and rib): right on every area
# upright (variance ratios 1.18 .. 3500) and on every area rotated 90 degrees
# (0.00 .. 0.83) -- see README "Wale direction is detected".
#
# "UNSURE" IS UNANIMITY, NOT A MARGIN: each proposed area votes by that
# comparison, and the detection is the vote only when every area agrees.
# A split vote, no area, or an area with no signal is "unsure" and the page
# pre-selects nothing. Nothing numeric is tuned here.
#
# What it does NOT read: the 2D autocorrelation's anisotropy (wrong on
# knit_09 and the rib), the structure tensor's dominant axis (wrong on garter,
# whose ridges are the strongest edges) and the stitch:row ratio (wrong on the
# rib, knit_09 and the synthetic jersey, so not even a tiebreaker). The
# photo's tilt is not corrected first: the detector reads the area as it is.
# (At 15 degrees of tilt the projection onto the image axes mixes the two
# signals and the vote can be unanimous and wrong -- measured on two of eleven
# fixtures; a tilt that far is outside _normalize_rotation's +/-6 degree
# reach and is a separate mechanism, recorded in the README.)


@dataclass
class OrientationVote:
    """One proposed area's reading: the leg-slant signal's variance along each image axis."""

    label: str
    leg_slant_var_x: Optional[float]  # the field collapsed to a signal that varies with x (wale-spacing axis when wales are vertical)
    leg_slant_var_y: Optional[float]
    vote: Optional[Orientation]       # None when the area carried no signal


@dataclass
class OrientationDetection:
    orientation: Optional[Orientation]  # None = unsure: pre-select nothing
    votes: List[OrientationVote] = field(default_factory=list)
    message: str = ""


def _leg_slant_variances(gray: np.ndarray) -> Tuple[Optional[float], Optional[float]]:
    """The leg-slant field's variance collapsed along each image axis (see above)."""
    if gray is None or gray.size == 0 or gray.shape[0] < 2 or gray.shape[1] < 2:
        return None, None
    _, gx, gy = _enhance_texture(gray)
    fld = _orientation_field(gx, gy)
    sx = _orientation_signal(fld, _COLLAPSE_AXIS["horizontal"])  # varies with x
    sy = _orientation_signal(fld, _COLLAPSE_AXIS["vertical"])    # varies with y
    vx, vy = float(np.var(sx)), float(np.var(sy))
    if not np.isfinite(vx) or not np.isfinite(vy):
        return None, None
    return vx, vy


def _orientation_vote(vx: Optional[float], vy: Optional[float]) -> Optional[Orientation]:
    if vx is None or vy is None or vx == vy or (vx <= 0 and vy <= 0):
        return None
    return "vertical" if vx > vy else "horizontal"


def detect_wale_orientation(
    image_bgr: np.ndarray,
    rois: Sequence[Tuple[int, int, int, int]],
    pixels_per_mm: Optional[float],
    labels: Optional[Sequence[str]] = None,
) -> OrientationDetection:
    """
    Which way the wales run, as a unanimous vote of the leg-slant signal over
    `rois` (each (x, y, w, h) in native pixels, read at the same working scale
    analyze_gauge analyses it at). `orientation` is None when the areas
    disagree, when there is no area, or when any area carries no signal.
    """
    votes: List[OrientationVote] = []
    for i, roi in enumerate(rois):
        label = labels[i] if labels is not None and i < len(labels) else f"area {i + 1}"
        working = _working_area(image_bgr, roi, pixels_per_mm)
        if working is None:
            x, y, w, h = _clamp_roi(image_bgr, roi)
            crop = image_bgr[y : y + h, x : x + w] if w > 0 and h > 0 else np.zeros((0, 0, 3), np.uint8)
        else:
            crop = working[0]
        gray = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY) if crop.size else crop
        vx, vy = _leg_slant_variances(gray)
        votes.append(OrientationVote(label=label, leg_slant_var_x=vx, leg_slant_var_y=vy, vote=_orientation_vote(vx, vy)))

    cast = [v.vote for v in votes]
    if not cast:
        return OrientationDetection(None, votes, "Could not tell which way the wales run (no measurement area to read) \u2014 please choose.")
    if any(v is None for v in cast):
        return OrientationDetection(None, votes, "Could not tell which way the wales run (an area carried no stitch signal) \u2014 please choose.")
    if len(set(cast)) != 1:
        n_v = sum(1 for v in cast if v == "vertical")
        return OrientationDetection(
            None, votes,
            f"Could not tell which way the wales run: {n_v} of {len(cast)} areas read up-and-down and "
            f"{len(cast) - n_v} read across \u2014 please choose.",
        )
    detected: Orientation = cast[0]
    words = "up and down" if detected == "vertical" else "across"
    return OrientationDetection(
        detected, votes,
        f"Wales look like they run {words} in this photo (all {len(cast)} measurement area{'s' if len(cast) != 1 else ''} agree) "
        f"\u2014 change it if that is not right.",
    )


def _proposal_working_image(image_bgr: np.ndarray, pixels_per_mm: float) -> Optional[Tuple[np.ndarray, float, float]]:
    """
    The photo downsampled to the proposer's working resolution, with the
    scale actually applied per axis -- or None when the photo is already at
    or below it and is read as it is. One owner: propose_measurement_rois
    and estimate_photo_tilt read the same pixels.
    """
    working_ppm = ROI_PROPOSAL_WORKING_PX_PER_INCH / 25.4
    if pixels_per_mm <= working_ppm:
        return None
    img_h, img_w = image_bgr.shape[:2]
    factor = working_ppm / pixels_per_mm
    small_w = max(1, int(round(img_w * factor)))
    small_h = max(1, int(round(img_h * factor)))
    small = cv2.resize(image_bgr, (small_w, small_h), interpolation=cv2.INTER_AREA)
    return small, small_w / img_w, small_h / img_h


def propose_measurement_rois(image_bgr: np.ndarray, pixels_per_mm: float) -> RoiProposalResult:
    """
    Resolution-normalised front door onto _propose_measurement_rois_at_scale
    (see ROI_PROPOSAL_WORKING_PX_PER_INCH for why): proposes on a copy
    downsampled to the working resolution when the photo is finer, and
    returns the areas in the ORIGINAL image's pixel coordinates.
    """
    if image_bgr is None or image_bgr.size == 0:
        return RoiProposalResult(success=False, message="No image data to propose areas from.")
    if pixels_per_mm is None or pixels_per_mm <= 0:
        return RoiProposalResult(success=False, message="Invalid calibration scale.")

    working = _proposal_working_image(image_bgr, pixels_per_mm)
    if working is None:
        return _propose_measurement_rois_at_scale(image_bgr, pixels_per_mm)

    img_h, img_w = image_bgr.shape[:2]
    # The scale actually applied per axis (rounding moves it off the exact
    # factor by under a pixel's worth); the proposer is told the small image's
    # own px/mm so its inch-sized windows stay the requested inches.
    small, sx, sy = working
    result = _propose_measurement_rois_at_scale(small, pixels_per_mm * (sx + sy) / 2.0)
    if not result.rois:
        return result

    def _back(v: float, s: float) -> int:
        return int(round(v / s))

    rois = []
    for r in result.rois:
        side = min(_back(r.width, (sx + sy) / 2.0), img_w, img_h)
        x = min(max(0, _back(r.x, sx)), img_w - side)
        y = min(max(0, _back(r.y, sy)), img_h - side)
        rois.append(replace(r, x=x, y=y, width=side, height=side))
    window = min(_back(result.window_size_px, (sx + sy) / 2.0), img_w, img_h) if result.window_size_px else None
    return RoiProposalResult(success=result.success, message=result.message, rois=rois, window_size_px=window)


def _propose_measurement_rois_at_scale(image_bgr: np.ndarray, pixels_per_mm: float) -> RoiProposalResult:
    """
    Propose a FEW (ROI_PROPOSAL_MIN_REGIONS..ROI_PROPOSAL_MAX_REGIONS)
    candidate measurement areas for the user to review/edit/approve
    BEFORE any gauge analysis runs -- as LARGE as the fabric supports
    while still looking regular (see _roi_quality_score, especially
    _periodicity_consistency_score, which catches curled/stretched/
    wrinkled areas that plain periodicity/texture-consistency alone can
    miss) and free of large, obvious non-fabric intrusions (see
    _local_anomaly_fraction -- a ruler/tape measure, a label, a sizable
    occlusion; NOT reliably a thin pin/stitch-marker specifically, see
    that function's docstring for what was tried and why it's disclosed
    as open work rather than claimed solved).

    Single-region measurement, however large or well-vetted the one
    region is, turned out NOT to be reliable enough on its own: a sweep
    across window sizes on a real photo showed no monotonic size-to-
    accuracy relationship, including at least one confidently-wrong
    case (this is a direct, evidence-driven finding from testing, not a
    hypothetical). Cross-region consensus (analyze_multi_roi) is what
    actually catches a single region landing on a bad harmonic --
    dropping to one region drops that safety net. So this still proposes
    MULTIPLE regions, just fewer and larger ones than the original
    small-window (~0.75-1in) design: bigger gives the detector more
    repeat cycles per region, more regions gives cross-checking, and the
    two together are the point.

    Proposed regions are explicitly allowed to OVERLAP each other (see
    _too_close_to_selected -- it only rejects a near-exact duplicate of
    an already-selected region, not "too close"). A real photo often has
    only one genuinely clean, regular patch of fabric (a ruler along one
    edge, pins/stitch-markers crossing elsewhere, a curled border) --
    forcing regions apart to maximize spatial independence was pushing
    proposals into those bad areas instead of using more of the one good
    patch. This does trade away some statistical independence between
    regions for analyze_multi_roi's cross-checking; deliberately, since a
    region built on bad texture is worse for that cross-check than a
    region that partially overlaps a good one.

    Tries CANDIDATE_SIZE_INCHES largest-first: at each size, grid-scans
    the whole image (skipping any window that dips into background/non-
    fabric pixels, or contains a severe local intrusion -- see
    _fabric_mask and _local_anomaly_fraction) and greedily selects up to
    ROI_PROPOSAL_MAX_REGIONS candidates, highest-quality first, that
    clear ROI_PROPOSAL_MIN_QUALITY. Takes the first (largest) size that
    can fill at least ROI_PROPOSAL_MIN_REGIONS such slots -- a smaller
    size that supports 2+ good regions is preferred over a bigger size
    that can only fit 1, since a single region has no cross-check at all.

    If NO size can fill even the minimum, falls back to whatever it DID
    find (as few as one region, or the best-scoring candidate seen at
    all if nothing cleared the quality bar) rather than proposing
    nothing -- the frontend's review step and "Add Measurement Area"
    manual option are exactly the safety net for that case; this
    function's job is to always offer its best guess and let a human
    confirm or correct it, never to silently give up.
    """
    if image_bgr is None or image_bgr.size == 0:
        return RoiProposalResult(success=False, message="No image data to propose areas from.")
    if pixels_per_mm is None or pixels_per_mm <= 0:
        return RoiProposalResult(success=False, message="Invalid calibration scale.")

    img_h, img_w = image_bgr.shape[:2]
    mm_per_inch = 25.4
    margin = int(round(min(img_w, img_h) * ROI_PROPOSAL_EDGE_MARGIN_FRACTION))
    max_window = min(img_w, img_h) - 2 * margin

    if max_window < MIN_ROI_DIM_PX * 2:
        return RoiProposalResult(
            success=False,
            message="Image is too small relative to the calibrated scale to propose measurement areas.",
        )

    gray_full = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)
    fabric_mask = _fabric_mask(gray_full)
    anomaly_baseline_median, anomaly_baseline_mad = _global_local_std_baseline(gray_full)
    sharpness_ceiling = _global_sharpness_baseline(gray_full)

    best_size_selection: Optional[List[dict]] = None  # best candidate SET seen at any size, as a last-resort fallback
    best_size_window_px: Optional[int] = None
    chosen_selection: Optional[List[dict]] = None      # the largest size that filled >= ROI_PROPOSAL_MIN_REGIONS slots
    chosen_window_px: Optional[int] = None

    for size_in in CANDIDATE_SIZE_INCHES:
        window_px = int(round(pixels_per_mm * mm_per_inch * size_in))
        if window_px < MIN_ROI_DIM_PX * 2 or window_px > max_window:
            continue  # doesn't fit this image at this size -- try the next one

        stride = max(1, int(round(window_px * ROI_PROPOSAL_STRIDE_FRACTION)))
        xs = list(range(margin, max(margin + 1, img_w - window_px - margin + 1), stride))
        ys = list(range(margin, max(margin + 1, img_h - window_px - margin + 1), stride))
        if not xs:
            xs = [max(0, (img_w - window_px) // 2)]
        if not ys:
            ys = [max(0, (img_h - window_px) // 2)]

        candidates: List[dict] = []
        for cy in ys:
            for cx in xs:
                # Hard gate, checked BEFORE scoring: a window that dips
                # meaningfully into flat/background pixels is rejected
                # outright at this size, regardless of how good its
                # aggregate statistics might otherwise look (a window
                # mostly-fabric-plus-a-little-background can still score
                # deceptively well on sharpness/periodicity/contrast,
                # since those are dominated by the fabric majority -- this
                # catches exactly that case, which the quality-score
                # components alone did not).
                fabric_fraction = float(fabric_mask[cy:cy + window_px, cx:cx + window_px].mean())
                if fabric_fraction < ROI_PROPOSAL_MIN_FABRIC_FRACTION:
                    continue
                crop_gray = gray_full[cy:cy + window_px, cx:cx + window_px]
                # Second hard gate: a window that's almost entirely
                # "fabric" by the check above can still be mostly or
                # entirely a large non-fabric surface (a ruler, a label)
                # that a whole-window average doesn't drop enough to
                # reject on its own -- see _local_anomaly_fraction's
                # docstring for exactly what this does and doesn't catch.
                anomaly_fraction = _local_anomaly_fraction(crop_gray, anomaly_baseline_median, anomaly_baseline_mad)
                if anomaly_fraction > ROI_PROPOSAL_MAX_ANOMALY_FRACTION:
                    continue
                score, parts = _roi_quality_score(crop_gray, sharpness_ceiling=sharpness_ceiling)
                # Third hard gate: periodicity_consistency is only 20% of
                # the weighted score above, so a window that's mostly
                # clean but grazes a curled/distorted/wrinkled band (or
                # any other boundary where the SAME repeat stops holding
                # partway through the window) can still clear
                # ROI_PROPOSAL_MIN_QUALITY on the strength of its other,
                # unaffected terms -- confirmed directly (a window 26%
                # covered by a synthetic distorted band still scored
                # 0.88 overall, comfortably above the 0.45 floor, even
                # though its own periodicity_consistency was 0.50).
                # Gating on it directly, not just weighting it, catches
                # exactly the "mostly good, partly bad" case the whole-
                # window average dilutes away -- the same reasoning as
                # the fabric/anomaly gates above, applied to distortion
                # instead of background/intrusion.
                if parts["periodicity_consistency"] < ROI_PROPOSAL_MIN_PERIODICITY_CONSISTENCY:
                    continue
                candidates.append({"x": cx, "y": cy, "w": window_px, "h": window_px, "score": score, **parts})

        if not candidates:
            continue  # every position at this size dipped into background -- try a smaller size
        candidates.sort(key=lambda c: c["score"], reverse=True)

        selected: List[dict] = []
        for cand in candidates:
            if len(selected) >= ROI_PROPOSAL_MAX_REGIONS:
                break
            if cand["score"] < ROI_PROPOSAL_MIN_QUALITY:
                break  # sorted descending -- nothing after this clears the bar either
            if _too_close_to_selected(cand, selected):
                continue
            selected.append(cand)

        if best_size_selection is None or len(selected) > len(best_size_selection) or (
            len(selected) == len(best_size_selection) and window_px > (best_size_window_px or 0)
        ):
            best_size_selection = selected or [candidates[0]]  # keep at least the single best candidate as a fallback
            best_size_window_px = window_px

        if len(selected) >= ROI_PROPOSAL_MIN_REGIONS:
            chosen_selection = selected
            chosen_window_px = window_px
            break  # sizes are tried largest-first -- the first size that fills enough slots wins

    used_fallback = chosen_selection is None
    if used_fallback:
        chosen_selection = best_size_selection
        chosen_window_px = best_size_window_px

    if not chosen_selection:
        return RoiProposalResult(success=False, message="Could not evaluate any candidate measurement areas.")

    side_in = chosen_window_px / (pixels_per_mm * mm_per_inch)
    region_word = "region" if len(chosen_selection) == 1 else "regions"
    if not used_fallback:
        message = f"Proposed {len(chosen_selection)} large regular {region_word} (~{side_in:.2f}in square each)."
    elif len(chosen_selection) >= ROI_PROPOSAL_MIN_REGIONS:
        message = (
            f"Proposed {len(chosen_selection)} regular {region_word} (~{side_in:.2f}in square each) -- "
            f"the largest size that supported {ROI_PROPOSAL_MIN_REGIONS}+ well-separated areas wasn't reachable, "
            "so this is the best available spread."
        )
    else:
        message = (
            f"Only {len(chosen_selection)} usable {region_word} found (~{side_in:.2f}in square) -- cross-region "
            "checking works best with 2 or more; consider adding another area manually if you can find one."
        )

    rois = [
        ProposedRoi(
            x=c["x"], y=c["y"], width=c["w"], height=c["h"],
            label=ROI_PROPOSAL_LABELS[i] if i < len(ROI_PROPOSAL_LABELS) else str(i + 1),
            quality_score=round(c["score"], 4),
            sharpness=round(c["sharpness"], 4),
            contrast=round(c["contrast"], 4),
            periodicity=round(c["periodicity"], 4),
            texture_consistency=round(c["texture_consistency"], 4),
            brightness_score=round(c["brightness_score"], 4),
            periodicity_consistency=round(c["periodicity_consistency"], 4),
        )
        for i, c in enumerate(chosen_selection)
    ]
    return RoiProposalResult(success=True, message=message, rois=rois, window_size_px=chosen_window_px)


# --- Whole-photo tilt: estimated on fabric, straightened before areas are proposed ---
#
# A handheld photo routinely lands 5-20 degrees off square. The analyser's own
# tilt correction (_normalize_rotation) reaches +/-ROTATION_SEARCH_DEG inside
# each area and cannot be extended (README "Tilted photos": no estimator makes
# it reach, because the PROPOSER shrinks its areas on a tilted photo). So a
# tilt past that reach is taken out of the WHOLE PHOTO before areas are
# proposed, and everything downstream runs on the straightened photo.
#
# THE ESTIMATE (estimate_photo_tilt) is the windowed 2D power spectrum of the
# photo at the proposer's working resolution, weighted by the proposer's own
# fabric mask (_fabric_mask): the rotation at which the two orthogonal lines
# through the spectrum's origin carry the most power (the projection-slice
# view of "the rows and columns line up with the image axes"). It is read on
# the whole photo because a single proposed area holds too few stitches: on
# knit_02 (about four wales per area) the per-area spectrum hops between 0 and
# -6.5 degrees with the window, while the whole photo's yarn reads 0.0. The
# search covers the full +/-45 degrees -- the objective is unchanged by a
# quarter turn, which is the orientation step's question, not this one's --
# so no reach is chosen. The two lines are taken as a PAIR (both must carry
# power), which is what keeps a lone lattice diagonal from winning: see
# _photo_tilt_from_lines.
#
# THE LINE (photo_straightening_deg) is ROTATION_SEARCH_DEG itself: a tilt
# inside it is one _normalize_rotation already handles in every area, so the
# photo is left exactly as uploaded; a tilt beyond it is one nothing else
# reaches. No other number decides anything here.
#
# THE TRANSFORM (straighten_photo) rotates about the photo's centre and crops
# to the largest rectangle that holds only photo (no invented corner pixels).
# `to_original` maps a point of the straightened photo to the uploaded photo;
# every route that takes or returns coordinates on a straightened photo works
# in the straightened frame and hands the page that matrix to draw with.

PHOTO_TILT_STEP_DEG = 0.25          # angular resolution of the estimate (a quarter of the local search's own step is ample; not a decision threshold)
PHOTO_TILT_MIN_CYCLES = 2.0         # ignore spectrum below two cycles across the photo's short side (illumination, not texture)
# How far a fabric's columns may sit from square to its rows and still be taken as one pair of lattice lines:
# the largest column-line / row-line offset measured on the upright fixtures (knit_02: columns -3.25, rows
# +0.50 degrees; the jersey is 2.0, knit_01 1.75 -- `python tools/tilt_diagnosis.py photo`). It is a property
# of real knits (wales and courses are not square to each other), not of which sweep rows pass, and it is
# inside the per-area correction's own reach, which is what absorbs it afterwards.
PHOTO_TILT_SKEW_TOL_DEG = 3.75


def _photo_tilt_lines(gray: np.ndarray, weight: np.ndarray) -> Optional[Tuple[np.ndarray, np.ndarray]]:
    """
    (trial angles in [-45, 45), a 2 x n array of spectral power) of a weighted grey image: row 0 is the power on
    the line through the spectrum's origin at that angle (the photo's x-frequency line when the angle is 0: what
    vertical columns put power on), row 1 the power on the line perpendicular to it (rows). A quarter turn swaps
    the two rows, so together they cover every direction once.
    """
    h, w = gray.shape[:2]
    total = float(weight.sum())
    if h < 8 or w < 8 or total <= 0:
        return None
    norm, _, _ = _enhance_texture(gray)
    a = norm.astype(np.float64)
    a = (a - float((a * weight).sum()) / total) * weight
    power = np.abs(np.fft.rfft2(a)) ** 2            # columns are kx >= 0; rows wrap (ky)
    f_min = PHOTO_TILT_MIN_CYCLES / min(h, w)
    freqs = np.arange(f_min, 0.5, 0.5 / max(h, w))  # cycles per pixel, out to Nyquist
    if freqs.size == 0:
        return None
    angles = np.arange(-45.0, 45.0, PHOTO_TILT_STEP_DEG)
    lines = np.empty((2, angles.size))
    for i, ang in enumerate(angles):
        for j, th in enumerate((math.radians(ang), math.radians(ang) + math.pi / 2.0)):
            ux, uy = math.cos(th), -math.sin(th)
            if ux < 0:                               # the power spectrum is point-symmetric: read the kx >= 0 half
                ux, uy = -ux, -uy
            lines[j, i] = float(map_coordinates(power, [freqs * uy * h, freqs * ux * w], order=1, mode="grid-wrap").sum())
    return angles, lines


def _photo_tilt_from_lines(angles: np.ndarray, lines: np.ndarray) -> Optional[Tuple[float, float, float]]:
    """
    (de-tilt, the pair's column-line de-tilt, its row-line de-tilt), all in degrees.

    A knit's rows and columns are a PAIR of near-perpendicular lattice lines, and both carry power. A diagonal
    of the stitch lattice -- the (1,1) combination of the row and column fundamentals -- is a single strong line
    whose perpendicular is not a lattice line (unless the stitch cell is exactly square), so it can out-shout
    the rows on its own but cannot bring a partner. The pair is therefore chosen by the PRODUCT of the two
    lines' power, the second line allowed PHOTO_TILT_SKEW_TOL_DEG off square from the first (a fabric's own
    skew). Within that pair the angle is the one at which the two lines carry the most power together (their
    sum), searched no further than the tolerance from either line -- which leaves every estimate where the plain
    sum already put it whenever the sum's winner was the pair.
    """
    n = angles.size
    if n == 0 or not np.isfinite(lines).all() or float(lines.max()) <= 0:
        return None
    k = int(round(PHOTO_TILT_SKEW_TOL_DEG / PHOTO_TILT_STEP_DEG))

    def at(j: int, i: int) -> float:               # index i runs on past either end: a quarter turn swaps the lines
        return float(lines[(j + i // n) % 2, i % n])

    best, pair = -1.0, (0, 0)
    for i in range(n):
        for d in range(-k, k + 1):
            v = at(0, i) * at(1, i + d)
            if v > best:
                best, pair = v, (i, i + d)
    lo, hi = min(pair) - k, max(pair) + k
    top = max(range(lo, hi + 1), key=lambda i: (at(0, i) + at(1, i), -abs(i - (pair[0] + pair[1]) / 2.0)))

    def deg(i: int) -> float:
        return float(-((float(angles[0]) + PHOTO_TILT_STEP_DEG * i + 45.0) % 90.0 - 45.0))

    return deg(top), deg(pair[0]), deg(pair[1])


def estimate_photo_tilt(image_bgr: np.ndarray, pixels_per_mm: float) -> Optional[float]:
    """
    The rotation (degrees, cv2's sign: positive is anticlockwise on screen)
    that would square the fabric's rows and columns with the photo's axes,
    estimated on fabric only -- or None when the photo has no fabric to read.
    See the block comment above and _photo_tilt_from_lines.
    """
    if image_bgr is None or image_bgr.size == 0 or pixels_per_mm is None or pixels_per_mm <= 0:
        return None
    working = _proposal_working_image(image_bgr, pixels_per_mm)
    small = image_bgr if working is None else working[0]
    gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
    h, w = gray.shape[:2]
    if h < 8 or w < 8:
        return None
    weight = _fabric_mask(gray).astype(np.float64) * np.outer(np.hanning(h), np.hanning(w))
    profile = _photo_tilt_lines(gray, weight)
    if profile is None:
        return None
    picked = _photo_tilt_from_lines(*profile)
    return None if picked is None else picked[0]


def photo_straightening_deg(tilt_deg: Optional[float]) -> Optional[float]:
    """
    The whole-photo rotation to apply before areas are proposed, given
    estimate_photo_tilt's reading -- or None to leave the photo as uploaded:
    the fabric's tilt when it is beyond the reach of the per-area correction
    (ROTATION_SEARCH_DEG), nothing otherwise.
    """
    if tilt_deg is None or not math.isfinite(tilt_deg) or abs(tilt_deg) <= ROTATION_SEARCH_DEG:
        return None
    return float(tilt_deg)


def _inscribed_rect(w: int, h: int, deg: float) -> Tuple[int, int]:
    """Width and height of the largest axis-aligned rectangle inside a w x h rectangle rotated by `deg`."""
    a = math.radians(deg)
    sin_a, cos_a = abs(math.sin(a)), abs(math.cos(a))
    width_is_longer = w >= h
    side_long, side_short = (w, h) if width_is_longer else (h, w)
    if side_short <= 2.0 * sin_a * cos_a * side_long or abs(sin_a - cos_a) < 1e-10:
        x = 0.5 * side_short
        wr, hr = (x / sin_a, x / cos_a) if width_is_longer else (x / cos_a, x / sin_a)
    else:
        cos_2a = cos_a * cos_a - sin_a * sin_a
        wr, hr = (w * cos_a - h * sin_a) / cos_2a, (h * cos_a - w * sin_a) / cos_2a
    return int(wr), int(hr)


@dataclass
class StraightenedPhoto:
    image: np.ndarray                 # the straightened photo (rotated about the centre, cropped to photo only)
    deg: float                        # the rotation applied (cv2's sign)
    to_original: List[List[float]]    # 2x3 affine: a point of `image` -> the same point of the uploaded photo
    original_width: int
    original_height: int

    @property
    def width(self) -> int:
        return int(self.image.shape[1])

    @property
    def height(self) -> int:
        return int(self.image.shape[0])

    def point_to_original(self, x: float, y: float) -> Tuple[float, float]:
        (a, b, c), (d, e, f) = self.to_original
        return a * x + b * y + c, d * x + e * y + f

    def point_from_original(self, x: float, y: float) -> Tuple[float, float]:
        (a, b, c), (d, e, f) = self.to_original
        det = a * e - b * d
        dx, dy = x - c, y - f
        return (e * dx - b * dy) / det, (a * dy - d * dx) / det

    def rect_corners_in_original(self, x: float, y: float, w: float, h: float) -> List[List[float]]:
        return [list(self.point_to_original(px, py)) for px, py in ((x, y), (x + w, y), (x + w, y + h), (x, y + h))]


def straighten_photo(image_bgr: np.ndarray, deg: float) -> StraightenedPhoto:
    """
    Rotate the photo by `deg` about its centre and crop to the largest
    rectangle that holds only photo. Deterministic in (image shape, deg), so a
    later request that names the same angle works in the same frame.
    """
    h, w = image_bgr.shape[:2]
    m = cv2.getRotationMatrix2D((w / 2.0, h / 2.0), float(deg), 1.0)
    rotated = cv2.warpAffine(image_bgr, m, (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0))
    cw, ch = _inscribed_rect(w, h, float(deg))
    cw, ch = max(min(cw - 2, w), 8), max(min(ch - 2, h), 8)   # two pixels in from the exact edge: no interpolated border pixel
    x0, y0 = (w - cw) // 2, (h - ch) // 2
    crop = rotated[y0:y0 + ch, x0:x0 + cw].copy()
    # (xs, ys) of the crop -> rotated (xs + x0, ys + y0) -> original through the inverse rotation.
    inv = cv2.invertAffineTransform(m)
    to_original = [
        [float(inv[0, 0]), float(inv[0, 1]), float(inv[0, 0] * x0 + inv[0, 1] * y0 + inv[0, 2])],
        [float(inv[1, 0]), float(inv[1, 1]), float(inv[1, 0] * x0 + inv[1, 1] * y0 + inv[1, 2])],
    ]
    return StraightenedPhoto(image=crop, deg=float(deg), to_original=to_original, original_width=w, original_height=h)


# --- Multi-ROI independent analysis + cross-region consensus ------------
#
# Stage 2 of the multi-region workflow (see propose_measurement_rois above
# for Stage 1). Every APPROVED region is analyzed completely independently
# -- analyze_gauge() is called once per region, on that region's own
# pixels only, exactly as it always has been for a single ROI. Nothing
# here combines ROI pixels or lets one region's result influence another
# region's own detection; the only place results interact is the
# consensus step below, which runs strictly AFTER every region already
# has its own independent measurement.
#
# The final wale/course numbers are a robust, confidence-weighted median
# of the regions that agree with each other -- never a plain mean, and an
# excluded outlier's own raw measurement is never overwritten to match
# the consensus (see RoiMeasurement.wale/course, which always carries
# that region's own untouched analyze_gauge() result).

CONSENSUS_INLIER_LOG_TOLERANCE = 0.22    # ~1.25x: candidates within this log-ratio of the median agree with it
CONSENSUS_HARMONIC_LOG_TOLERANCE = 0.25  # log-ratio tolerance for recognizing a candidate as ~2x/0.5x of the median
CONSENSUS_SINGLE_REGION_FACTOR = 0.85    # confidence multiplier when only one region has a usable measurement
CONSENSUS_TIGHT_SPREAD_LOG = 0.06        # relative (log) inlier spread below which agreement counts as "tight"
CONSENSUS_LOOSE_SPREAD_LOG = 0.16        # ...below which agreement still counts for something


# --- Wale measurement: prefer counted loop columns over a raw period ----
#
# Per real-photo evidence (see the README's "Multi-region measurement"
# section): wale is the axis that keeps getting fooled by harmonic
# ambiguity in a short autocorrelation window, while the experimental
# loop-lattice detector's ACCEPTED columns -- built from real, individually
# -verified V-shape detections requiring multi-row support, not a period
# guess -- don't share that specific failure mode, because counting
# discrete, located stitches has no "is it the fundamental repeat or its
# harmonic" question to get wrong in the first place. Course keeps using
# the periodicity detector's own row positions unchanged (it hasn't shown
# this project's history of harmonic-doubling, and the loop-lattice
# detector treats course rows as a given prior, not something it
# independently counts -- see LoopLatticeResult's docstring).
#
# This is the ONE place in the whole codebase where the loop-lattice
# detector is allowed to influence a real, reported measurement -- and
# only here, only for wale, only inside the multi-region consensus. Every
# other use of analyze_loop_lattice_experiment (the single-ROI /analyze
# endpoint's loop_lattice_debug, Developer diagnostics) remains exactly
# what it always was: a parallel, comparison-only diagnostic that never
# touches analyze_gauge's own result.
WALE_COUNT_MIN_COLUMNS = 2         # need >=2 accepted columns for even one real interval
WALE_COUNT_MIN_CONFIDENCE = 0.30   # below this, the count isn't trustworthy enough to prefer over periodicity


def _wale_count_confidence(lattice: "LoopLatticeResult") -> float:
    """
    How much to trust a region's COUNTED wale spacing (median interval
    between accepted, position-verified columns) -- half from how regular
    those intervals are (lattice_consistency), half from how well-
    supported the columns themselves are (average fraction of course rows
    that directly confirmed each accepted column, out of every row
    searched). Both matter: consistent-but-thin evidence and well-
    supported-but-irregular spacing are each less trustworthy than both
    together.
    """
    if lattice.column_count < WALE_COUNT_MIN_COLUMNS or not lattice.wale_spacing_px:
        return 0.0
    if lattice.row_count > 0 and lattice.column_support_counts:
        support_ratio = (sum(lattice.column_support_counts) / len(lattice.column_support_counts)) / lattice.row_count
    else:
        support_ratio = 0.0
    return float(np.clip(0.5 * lattice.lattice_consistency + 0.5 * support_ratio, 0.0, 1.0))


SINGLE_REGION_AGREEMENT_CLOSE_LOG = 0.22      # periodicity & counted within this log-ratio -- same tolerance _consensus_for_axis uses for "agrees"
SINGLE_REGION_AGREEMENT_LOOSE_LOG = 0.45      # ...within this -- still the same ballpark, not tight
SINGLE_REGION_AGREEMENT_CLOSE_FACTOR = 0.95   # agree closely -- almost as trustworthy as real cross-region corroboration
SINGLE_REGION_AGREEMENT_LOOSE_FACTOR = 0.6    # same ballpark but not tight
SINGLE_REGION_AGREEMENT_POOR_FACTOR = 0.3     # substantially disagree -- little reason to trust either alone


def _single_region_agreement_confidence(
    periodicity_px: Optional[float], counted_px: Optional[float], base_confidence: float
) -> float:
    """
    Confidence for wale on a SINGLE approved region (no cross-region
    consensus possible), informed by how well its two INDEPENDENT
    methods -- the periodicity estimate and the loop-lattice's counted
    column spacing -- agree with each other. This is the within-region
    analogue of cross-region agreement: close agreement between two
    genuinely different measurement approaches on the same pixels is
    real corroborating evidence, not proof, so it still only scales
    `base_confidence` (whatever the preferred method already claims for
    itself, per _wale_count_candidate) rather than manufacturing
    confidence neither method earned on its own. Falls back to the flat
    single-region factor when only one of the two values is available.
    """
    if periodicity_px is None or counted_px is None or periodicity_px <= 0 or counted_px <= 0:
        return base_confidence * CONSENSUS_SINGLE_REGION_FACTOR

    ratio = counted_px / periodicity_px
    log_ratio = abs(math.log(ratio))
    if log_ratio <= SINGLE_REGION_AGREEMENT_CLOSE_LOG:
        agreement_factor = SINGLE_REGION_AGREEMENT_CLOSE_FACTOR
    elif log_ratio <= SINGLE_REGION_AGREEMENT_LOOSE_LOG:
        agreement_factor = SINGLE_REGION_AGREEMENT_LOOSE_FACTOR
    else:
        agreement_factor = SINGLE_REGION_AGREEMENT_POOR_FACTOR
    return base_confidence * agreement_factor


def _wale_count_candidate(lattice: Optional["LoopLatticeResult"]) -> Tuple[Optional[float], float]:
    """
    Returns (spacing_px, count_confidence) from counted loop columns, or
    (None, 0.0) if this region's loop-lattice result isn't trustworthy
    enough to prefer over its own periodicity-based estimate.
    """
    if lattice is None:
        return None, 0.0
    confidence = _wale_count_confidence(lattice)
    if confidence < WALE_COUNT_MIN_CONFIDENCE:
        return None, 0.0
    return lattice.wale_spacing_px, confidence


# A region's COUNTED spacing may CORROBORATE its own periodicity reading --
# raising the confidence the region votes with -- and never REPLACES it,
# neither across a harmonic nor within the agreement tolerance (the value
# fed to the consensus is always the region's own reading; see
# wale_candidates in analyze_multi_roi). Measured on the app-path
# scorecard (tests/app_path_scorecard.py, every fixture, the exact scale and
# +-0.5/1/2% jitter -- 70 runs, ~200 regions): wherever the two disagreed,
# the count was the wrong one, every time -- usually the stitch-LEG lattice
# at half the true period (every clean fabric: synth_jersey, synth_garter,
# jersey, knit_09, teal all read the leg spacing on most regions) and
# sometimes a 2x/3x of it where columns were missed. Not once was the
# periodicity reading a harmonic of the truth while the count was right.
# The reason is structural: analyze_loop_lattice_experiment picks its scale
# among the periodicity's own 0.5x/1x/2x family by lattice REGULARITY
# alone, and on regular fabric the leg lattice is exactly as regular as the
# loop lattice (on the synthetic fabrics both read 1.000 and the tie goes
# to the finer candidate), whereas the periodicity scorer decided among the
# same three candidates with the 2D template walk, phase consistency, fold
# consistency and the leg-lattice climb. So a count that lands on a
# different member of that family than the scorer did is the count
# repeating the harmonic error the scorer already rejected, with less
# evidence. The tolerance is the consensus's own "agrees" tolerance
# (CONSENSUS_INLIER_LOG_TOLERANCE), so "the count agrees with the region's
# own reading" means the same thing here as "two regions agree" does there.
# A region with no periodicity reading at all has nothing to corroborate
# and nothing to vote with.
#
# Why the count supplies confidence and not the value, even when it agrees
# (Eva's ruling on the same scorecard): a count of 4-6 columns on a 250 px
# window (the real jersey) agrees with the reading to within 1.25x while
# sitting 12-22% high (a missed column leaves the median interval long),
# and its confidence -- regularity and row support, which a missed column
# barely dents -- outweighed the region's own, so the result swung with the
# calibration scale (4.19 / 4.34 / 3.85 against a true 5.00 at three of
# seven jitter scales). Fed the reading instead, jersey holds 4.66-4.83 at
# every scale. The cost, accepted by ruling: teal, whose own periodicity is
# 12% low on every area at every scale, reads -11.0% instead of the -6.6% a
# corroborating count's value gave it (pinned as a known confident-and-
# wrong row; the next mechanism is the count's precision on small windows).
WALE_COUNT_AGREEMENT_LOG_TOLERANCE = CONSENSUS_INLIER_LOG_TOLERANCE


def _wale_count_harmonic_note(count_px: Optional[float], periodicity_px: Optional[float]) -> Optional[str]:
    """
    None when a region's counted spacing agrees with its own periodicity
    reading (within WALE_COUNT_AGREEMENT_LOG_TOLERANCE in log-ratio), or
    when there is no periodicity reading to compare against -- the count
    may then corroborate the reading (supplying the candidate's
    confidence). Otherwise a human-readable reason naming the disagreement
    (and the harmonic it is consistent with, when it is one), and the
    count is NOT used: the region votes with its own periodicity
    confidence. The VALUE the region contributes is its own periodicity
    reading either way. See the comment above.
    """
    if count_px is None or periodicity_px is None or count_px <= 0 or periodicity_px <= 0:
        return None
    ratio = count_px / periodicity_px
    if abs(math.log(ratio)) <= WALE_COUNT_AGREEMENT_LOG_TOLERANCE:
        return None
    if abs(math.log(ratio * 2.0)) <= CONSENSUS_HARMONIC_LOG_TOLERANCE:
        harmonic = " -- consistent with the stitch-leg half-period, not a loop count"
    elif abs(math.log(ratio / 2.0)) <= CONSENSUS_HARMONIC_LOG_TOLERANCE:
        harmonic = " -- consistent with a doubled repeat (missed columns), not a loop count"
    else:
        harmonic = ""
    return (
        f"Counted spacing {count_px:.1f}px disagrees with this region's own periodicity reading "
        f"{periodicity_px:.1f}px ({ratio:.2f}x){harmonic}; the periodicity reading was used instead."
    )


@dataclass
class OutlierInfo:
    """
    One region's measurement that was excluded from an axis's consensus.
    Its own raw spacing_px is preserved here exactly as analyze_gauge()
    measured it -- outlier classification never rewrites a region's own
    result, only whether that result counts toward the combined value.
    """

    label: str
    spacing_px: float
    ratio_to_consensus: float
    reason: str


@dataclass
class AxisConsensusResult:
    """
    Cross-region consensus for one axis (wale or course), built from every
    approved region's own independent AxisResult for that axis. See
    _consensus_for_axis for the algorithm.
    """

    spacing_px: Optional[float]
    confidence: float
    status: str = "confident"  # "confident" | "uncertain"
    uncertain_reason: Optional[str] = None
    message: str = ""
    included_labels: List[str] = field(default_factory=list)
    # Every region that didn't make it into included_labels, for WHATEVER
    # reason -- a statistical outlier (see `outliers` for detail) or a
    # region that never produced a usable measurement for this axis at all
    # (see `no_measurement_labels`). Always included_labels + excluded_labels
    # == every region considered for this axis, so "2 of 4 contributed" is
    # never silently indistinguishable from "2 of 2" -- a region can never
    # just vanish from both lists (issue: dense-grid-anchor-experiment
    # follow-up found this gap via analyze_multi_roi's own candidate
    # builders silently `continue`-ing past a None spacing_px).
    excluded_labels: List[str] = field(default_factory=list)
    outliers: List[OutlierInfo] = field(default_factory=list)
    # Subset of excluded_labels that were dropped for having NO usable
    # measurement at all (as opposed to `outliers`, which had a measurement
    # but disagreed with the regional consensus) -- kept separate so a
    # caller can tell "this region measured something and lost the vote"
    # from "this region never measured anything on this axis" without
    # having to diff excluded_labels against outliers' labels itself.
    no_measurement_labels: List[str] = field(default_factory=list)
    regional_median_px: Optional[float] = None
    regional_spread_px: Optional[float] = None


@dataclass
class RoiMeasurement:
    """One approved region's own, fully independent analysis result."""

    label: str
    x: int
    y: int
    width: int
    height: int
    source: str  # "auto" | "manual"
    success: bool
    message: str
    wale: AxisResult
    course: AxisResult
    quality_score: float
    quality_parts: dict
    loop_centers_px: List[Tuple[float, float]] = field(default_factory=list)
    rotation_deg: float = 0.0
    # The scale the area was actually analysed at (see WORKING_PX_PER_INCH):
    # None / 1.0 when it was analysed on its own pixels. Every pixel field
    # of this result is in NATIVE image pixels regardless; the reason
    # strings quote figures at the analysed scale and say so.
    analysis_px_per_inch: Optional[float] = None
    analysis_scale: float = 1.0
    loop_lattice: Optional["LoopLatticeResult"] = None
    # Which evidence backs this region's WALE consensus candidate:
    # "loop_count" when this region's own loop-lattice detector found
    # enough well-supported columns to COUNT a spacing directly (median
    # interval between real, position-verified stitch columns) AND that
    # count agrees with the region's own periodicity reading -- the count
    # then CORROBORATES the reading and supplies the candidate's
    # confidence; "periodicity" when there was no trustworthy count, or
    # the count disagreed across a harmonic (see wale_count_note). The
    # candidate's VALUE is the region's own wale.spacing_px on both paths
    # (see wale_candidates in analyze_multi_roi and the comment above
    # _wale_count_harmonic_note).
    wale_source: str = "periodicity"
    wale_count_confidence: float = 0.0
    # Set when this region's loop-lattice count was trustworthy on its own
    # terms but DISAGREED with the region's own periodicity reading across
    # a harmonic, so it was not used (wale_source is then "periodicity" and
    # wale_count_confidence 0.0) -- see _wale_count_harmonic_note.
    wale_count_note: Optional[str] = None


@dataclass
class MultiRoiAnalysisResult:
    success: bool
    message: str
    per_roi: List[RoiMeasurement] = field(default_factory=list)
    wale: AxisResult = field(default_factory=lambda: AxisResult(spacing_px=None, positions_px=[], confidence=0.0))
    course: AxisResult = field(default_factory=lambda: AxisResult(spacing_px=None, positions_px=[], confidence=0.0))
    wale_consensus: Optional[AxisConsensusResult] = None
    course_consensus: Optional[AxisConsensusResult] = None
    primary_label: Optional[str] = None
    primary_roi_px: Optional[Tuple[int, int, int, int]] = None


def _weighted_median(values: List[float], weights: List[float]) -> float:
    """
    The value at which cumulative weight first reaches half the total --
    a robust central tendency that lets a region's own confidence and ROI
    quality matter WITHOUT ever averaging measurements together the way a
    plain mean would (a strong, confident region among weak/noisy ones
    still can't be outvoted by sheer count, but also doesn't get its exact
    value silently blended with anyone else's).
    """
    pairs = sorted(zip(values, weights), key=lambda p: p[0])
    total = sum(w for _, w in pairs)
    if total <= 0:
        vals = sorted(values)
        n = len(vals)
        mid = n // 2
        return vals[mid] if n % 2 else (vals[mid - 1] + vals[mid]) / 2.0
    cum = 0.0
    for v, w in pairs:
        cum += w
        if cum >= total / 2.0:
            return v
    return pairs[-1][0]


def _rollup_status(axis_label: str, contributors: List[dict]) -> Tuple[str, Optional[str]]:
    """
    The status a consensus may claim, given the individual status of every
    region whose reading it combines: "confident" only when MORE THAN HALF of
    those regions are themselves confident, else "uncertain" (a tie is
    uncertain). One region: its own status.

    Why the regions' own statuses and not their agreement. Every approved
    region is a re-measurement of the same fabric by the same detector, so
    regions share their systematic errors: on the teal photo every region
    reads the wale 13% low and the regions agree with each other to 0.4%.
    Agreement therefore measures how precisely the detector repeats itself,
    not whether it is right, and a consensus cannot be more certain than the
    regions that carry it -- the same principle the confidence number already
    follows (see "agreement_factor" in _consensus_for_axis: agreement can only
    pull confidence up TOWARD what the regions claim for themselves, never
    manufacture what none of them earned). The status is the same principle
    applied to the verdict: it follows the individual verdicts. "More than
    half" is the median's own threshold -- the value is a weighted median of
    these regions, so the verdict is their majority -- not a tuned number; one
    confident region among several uncertain ones does not carry it, and
    neither does half of them. A candidate with no status of its own counts
    as confident (callers that predate the field).
    """
    n = len(contributors)
    confident = sum(1 for c in contributors if c.get("status", "confident") != "uncertain")
    if confident * 2 > n:
        return "confident", None
    if n == 1:
        return "uncertain", (
            f"The only region that produced a usable {axis_label} measurement is itself uncertain."
        )
    return "uncertain", (
        f"Only {confident} of the {n} regions that agreed for {axis_label} are individually confident; "
        "regions of one photo share the detector's bias, so their agreement is not independent evidence."
    )


def _consensus_for_axis(
    candidates: List[dict], axis_label: str, no_measurement_labels: Optional[List[str]] = None
) -> AxisConsensusResult:
    """
    Robust cross-region consensus for one axis, from independently
    measured per-region candidates: [{"label","spacing_px","confidence",
    "quality_score"}, ...].

    `no_measurement_labels` names every APPROVED region that never made it
    into `candidates` at all because it had no usable measurement for this
    axis (as opposed to having one and losing a statistical-outlier vote).
    This function folds them into `excluded_labels` (and its own,
    dedicated `no_measurement_labels` field) so the region count always
    reconciles -- included + excluded == every region considered -- and
    "2 of 4 contributed" can never look identical to "2 of 2" the way it
    used to when such regions simply disappeared from both accounting
    lists (see the field's docstring on AxisConsensusResult).

    Never a plain mean, per PART 9 of the request this implements: a
    coarse median first separates likely inliers from outliers (values
    more than CONSENSUS_INLIER_LOG_TOLERANCE off in log-space), then the
    FINAL value is a confidence/quality-weighted median of the inliers
    only. An outlier close to 2x or 0.5x the median is annotated as
    "consistent with a harmonic" in its reason -- corroborating evidence
    for a human reading the diagnostics, never the reason it was excluded
    in the first place (the tolerance check already excluded it).
    """
    no_measurement_labels = list(no_measurement_labels or [])
    total_regions = len(candidates) + len(no_measurement_labels)
    no_measurement_note = (
        f" {len(no_measurement_labels)} region(s) had no usable {axis_label} measurement "
        f"({', '.join(no_measurement_labels)})."
        if no_measurement_labels else ""
    )

    if not candidates:
        return AxisConsensusResult(
            spacing_px=None, confidence=0.0,
            message=f"No region produced a usable {axis_label} measurement.{no_measurement_note}",
            excluded_labels=list(no_measurement_labels),
            no_measurement_labels=no_measurement_labels,
        )

    values = [c["spacing_px"] for c in candidates]
    labels = [c["label"] for c in candidates]

    if len(candidates) == 1:
        c = candidates[0]
        single_status, single_reason = _rollup_status(axis_label, candidates)
        return AxisConsensusResult(
            spacing_px=c["spacing_px"],
            confidence=round(c["confidence"] * CONSENSUS_SINGLE_REGION_FACTOR, 4),
            status=single_status,
            uncertain_reason=single_reason,
            message=(
                f"Only region {c['label']} produced a usable {axis_label} measurement -- "
                f"cross-region validation unavailable.{no_measurement_note}"
            ),
            included_labels=[c["label"]],
            excluded_labels=list(no_measurement_labels),
            no_measurement_labels=no_measurement_labels,
            regional_median_px=c["spacing_px"],
            regional_spread_px=0.0,
        )

    sorted_vals = sorted(values)
    n = len(sorted_vals)
    mid = n // 2
    initial_median = sorted_vals[mid] if n % 2 else (sorted_vals[mid - 1] + sorted_vals[mid]) / 2.0

    inliers: List[dict] = []
    outliers: List[OutlierInfo] = []
    for c in candidates:
        ratio = c["spacing_px"] / initial_median if initial_median > 0 else 1.0
        log_ratio = abs(math.log(ratio)) if ratio > 0 else float("inf")
        if log_ratio <= CONSENSUS_INLIER_LOG_TOLERANCE:
            inliers.append(c)
            continue
        if abs(math.log(ratio / 2.0)) <= CONSENSUS_HARMONIC_LOG_TOLERANCE:
            reason = (
                f"~2x the regional consensus ({initial_median:.1f}px) -- "
                "consistent with a half-loop/sub-feature harmonic, not forced to match it."
            )
        elif abs(math.log(ratio * 2.0)) <= CONSENSUS_HARMONIC_LOG_TOLERANCE:
            reason = (
                f"~0.5x the regional consensus ({initial_median:.1f}px) -- "
                "consistent with a doubled-repeat harmonic, not forced to match it."
            )
        else:
            reason = f"deviates from the regional consensus ({initial_median:.1f}px) with no clean harmonic relationship."
        outliers.append(OutlierInfo(
            label=c["label"], spacing_px=c["spacing_px"],
            ratio_to_consensus=round(ratio, 3), reason=reason,
        ))

    if not inliers:
        # Every region disagreed with every other -- no dominant cluster
        # at all. Rather than silently pick one, use the confidence-
        # weighted median of everything (still never a plain mean) and
        # mark the axis uncertain so the UI never claims a settled
        # agreement that doesn't exist.
        weights = [max(c["confidence"] * c["quality_score"], 1e-6) for c in candidates]
        return AxisConsensusResult(
            spacing_px=_weighted_median(values, weights),
            confidence=round(min(c["confidence"] for c in candidates) * 0.5, 4),
            status="uncertain",
            uncertain_reason=(
                f"No dominant cluster among {len(candidates)} regions for {axis_label} -- "
                "values disagreed too much to call."
            ),
            message=(
                f"No dominant regional consensus for {axis_label}; used the confidence-weighted "
                f"median of all {len(candidates)} regions.{no_measurement_note}"
            ),
            included_labels=labels,
            excluded_labels=list(no_measurement_labels),
            no_measurement_labels=no_measurement_labels,
            regional_median_px=initial_median,
            regional_spread_px=(sorted_vals[-1] - sorted_vals[0]) / 2.0,
        )

    inlier_values = [c["spacing_px"] for c in inliers]
    inlier_weights = [max(c["confidence"] * c["quality_score"], 1e-6) for c in inliers]
    final_value = _weighted_median(inlier_values, inlier_weights)

    inlier_sorted = sorted(inlier_values)
    spread = (inlier_sorted[-1] - inlier_sorted[0]) / 2.0
    relative_spread_log = abs(math.log(inlier_sorted[-1] / inlier_sorted[0])) if inlier_sorted[0] > 0 else 0.0

    base_confidence = sum(c["confidence"] * w for c, w in zip(inliers, inlier_weights)) / sum(inlier_weights)

    # Regional-agreement adjustment: tight, multi-region agreement can
    # only pull confidence UP TOWARD what the inliers already claim for
    # themselves (agreement_factor never exceeds 1.0) -- corroborating an
    # axis's own confidence, never manufacturing confidence no individual
    # region actually earned. Looser agreement, or too few inliers, pulls
    # it down instead.
    if len(inliers) >= 3 and relative_spread_log <= CONSENSUS_TIGHT_SPREAD_LOG:
        agreement_factor = 1.0
    elif len(inliers) >= 2 and relative_spread_log <= CONSENSUS_LOOSE_SPREAD_LOG:
        agreement_factor = 0.9
    elif len(inliers) >= 2:
        agreement_factor = 0.75
    else:
        agreement_factor = CONSENSUS_SINGLE_REGION_FACTOR

    confidence = round(base_confidence * agreement_factor, 4)

    status = "confident"
    uncertain_reason = None
    if outliers and len(inliers) < 2:
        status = "uncertain"
        uncertain_reason = f"Only {len(inliers)} region(s) agreed for {axis_label}; {len(outliers)} excluded as outlier(s)."
    elif relative_spread_log > CONSENSUS_LOOSE_SPREAD_LOG:
        status = "uncertain"
        uncertain_reason = f"Regions that agreed for {axis_label} still spread more than expected."
    if status == "confident":
        status, uncertain_reason = _rollup_status(axis_label, inliers)

    included_labels = [c["label"] for c in inliers]
    outlier_labels = [o.label for o in outliers]
    excluded_labels = outlier_labels + no_measurement_labels
    message = (
        f"{axis_label.capitalize()} consensus from {len(inliers)} of {total_regions} region(s)"
        + (f"; excluded {', '.join(outlier_labels)} as outlier(s)." if outlier_labels else ".")
        + no_measurement_note
    )

    return AxisConsensusResult(
        spacing_px=final_value,
        confidence=confidence,
        status=status,
        uncertain_reason=uncertain_reason,
        message=message,
        included_labels=included_labels,
        excluded_labels=excluded_labels,
        outliers=outliers,
        no_measurement_labels=no_measurement_labels,
        regional_median_px=initial_median,
        regional_spread_px=spread,
    )


def analyze_multi_roi(
    image_bgr: np.ndarray,
    rois: List[dict],
    orientation: Orientation,
    structure: Structure = "unknown",
    pixels_per_mm: Optional[float] = None,
) -> MultiRoiAnalysisResult:
    """
    Analyze every approved measurement area COMPLETELY INDEPENDENTLY (each
    is just a separate analyze_gauge() call on that region's own pixels --
    no ROI's result can influence another's own detection), then combine
    the independent results into one robust, confidence-weighted-median
    consensus per axis (see _consensus_for_axis). Mirrors PARTS 8/9/10/17
    of the request this implements: independent-first, consensus-second,
    never circular.

    `rois`: [{"label","x","y","width","height","source"}, ...], in
    full-image pixel coordinates, exactly as approved on the "Review
    Measurement Areas" step (both auto-proposed and manually-added areas
    are treated identically here -- this function doesn't know or care
    which is which beyond echoing `source` back in diagnostics).

    `pixels_per_mm`: optional calibration, used ONLY by the absolute
    loop-lattice density plausibility gate (see the module comment above
    the candidate-building closures below) -- every other computation in
    this function works in raw pixels and needs no calibration at all.
    Omit it (None) to skip that one gate; every other check still runs.

    Adapts to whatever the input supports: with a single region, this
    degenerates to that region's own result with a reduced confidence
    (cross-region validation isn't possible); with 2+, outliers are
    identified but their own raw measurement is preserved unchanged in
    per_roi, never rewritten to match the consensus.
    """
    if image_bgr is None or image_bgr.size == 0:
        return MultiRoiAnalysisResult(success=False, message="No image data to analyze.")
    if not rois:
        return MultiRoiAnalysisResult(success=False, message="No measurement areas were approved.")

    img_h, img_w = image_bgr.shape[:2]
    gray_full = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)

    per_roi: List[RoiMeasurement] = []
    for spec in rois:
        x = max(0, min(int(round(spec["x"])), max(img_w - 1, 0)))
        y = max(0, min(int(round(spec["y"])), max(img_h - 1, 0)))
        w = max(0, min(int(round(spec["width"])), img_w - x))
        h = max(0, min(int(round(spec["height"])), img_h - y))
        roi_tuple = (x, y, w, h)

        # Independent analysis: the SAME single-ROI detector used before
        # multi-region review existed, called once per region, never
        # given any other region's pixels or results.
        result = analyze_gauge(
            image_bgr=image_bgr, roi=roi_tuple, orientation=orientation, structure=structure,
            pixels_per_mm=pixels_per_mm,
        )

        quality_score, quality_parts = 0.0, {}
        if w > 0 and h > 0:
            quality_score, quality_parts = _roi_quality_score(gray_full[y:y + h, x:x + w])

        # A parallel, independent detector -- see analyze_loop_lattice_
        # experiment's own docstring for the search architecture. A
        # failure here must never break this region's real result; see
        # the module comment above _wale_count_candidate for the ONE
        # place this is now allowed to feed into a real measurement
        # (wale, only inside this multi-region consensus).
        loop_lattice = None
        try:
            loop_lattice = analyze_loop_lattice_experiment(
                image_bgr, roi=roi_tuple, orientation=orientation,
                course_rows_px=result.course.positions_px or None,
                pixels_per_mm=pixels_per_mm,
            )
        except Exception:
            loop_lattice = None

        count_spacing, count_confidence = _wale_count_candidate(loop_lattice)
        # The count may corroborate the region's own periodicity reading,
        # never replace it across a harmonic -- see the comment above
        # _wale_count_harmonic_note for the measurement behind this.
        count_note = _wale_count_harmonic_note(count_spacing, result.wale.spacing_px)
        if count_note is not None:
            count_spacing, count_confidence = None, 0.0
        wale_source = "loop_count" if count_spacing is not None else "periodicity"

        per_roi.append(RoiMeasurement(
            label=spec["label"], x=x, y=y, width=w, height=h,
            source=spec.get("source", "auto"),
            success=result.success, message=result.message,
            wale=result.wale, course=result.course,
            quality_score=quality_score, quality_parts=quality_parts,
            loop_centers_px=result.loop_centers_px,
            rotation_deg=result.rotation_deg, loop_lattice=loop_lattice,
            wale_source=wale_source, wale_count_confidence=count_confidence,
            wale_count_note=count_note,
            analysis_px_per_inch=result.analysis_px_per_inch, analysis_scale=result.analysis_scale,
        ))

    # --- Per-region plausibility gates, applied BEFORE cross-region
    # consensus (see _consensus_for_axis) ---------------------------------
    #
    # The consensus mechanism above is majority/median agreement, which
    # cannot by itself tell "the true value" apart from "a majority of
    # regions sharing the same systematic error" -- a real, observed
    # failure (a variegated-yarn photo where 2 of 3 regions' wale
    # detectors independently locked onto the same color-transition
    # pattern and outvoted the one region that got it right). No amount
    # of cleverness in the VOTING rule fixes that; the fix is gating
    # individual candidates on evidence that's independent of what other
    # regions say, before they ever reach the vote.
    #
    # Two such gates, run once per region here (not per-axis inside the
    # candidate-building closures below, so both closures see the same
    # exclusion decision for a given region):
    #
    # 1. Aspect-ratio plausibility (_wale_course_ratio_plausible): a
    #    region's own wale:course ratio must be physically possible for
    #    knitting. Excludes the region from BOTH axes' consensus --
    #    symmetric with _apply_aspect_ratio_sanity_check's own reasoning
    #    (the final-result version of this same check): an implausible
    #    ratio says the PAIR is inconsistent, not which one of the two is
    #    at fault, so this region's course reading isn't trusted either,
    #    even though course is usually the more reliable axis.
    # 2. Absolute loop-lattice density plausibility: even a region whose
    #    ratio happens to look fine (both axes wrong in proportion) can
    #    still be absurd in absolute terms -- 21 counted columns in a
    #    ~1in-wide region is not a real gauge no matter what course says.
    #    Scoped to the loop-lattice COUNTED path specifically (wale_
    #    source == "loop_count"), per the mechanism this was built for;
    #    needs pixels_per_mm, so it's skipped (not "failed permissively,"
    #    genuinely skipped) when that's not available. Wale-only: there's
    #    no analogous "count" on the course axis to gate this way.
    #
    # Neither gate touches per_roi's own reported numbers (same principle
    # as every other "uncertain" flag in this file) -- it only decides
    # whether a region's candidate enters the vote. A region excluded by
    # either gate DOES get its own wale AxisResult flagged uncertain with
    # a specific reason (visible in Developer Diagnostics' per-region
    # view), independent of and in addition to the exclusion itself.
    ratio_excluded_labels = set()
    density_excluded_labels = set()
    for idx, m in enumerate(per_roi):
        # The value that enters the vote is the region's own periodicity
        # reading on every path now (see wale_candidates below); a
        # corroborating count agrees with it within
        # WALE_COUNT_AGREEMENT_LOG_TOLERANCE, so its implied density is
        # the same density to within that tolerance.
        wale_px = m.wale.spacing_px
        course_px = m.course.spacing_px
        reasons = []

        if wale_px is not None and course_px is not None:
            plausible, ratio = _wale_course_ratio_plausible(wale_px, course_px)
            if not plausible:
                ratio_excluded_labels.add(m.label)
                reasons.append(
                    f"This region's own wale:course ratio ({ratio:.2f}) is outside the physically "
                    f"plausible range for knitting ({PLAUSIBLE_WALE_COURSE_RATIO_MIN:g}-"
                    f"{PLAUSIBLE_WALE_COURSE_RATIO_MAX:g}) -- excluded from cross-region consensus "
                    "on its own merits, regardless of how many other regions agree with it."
                )

        if m.wale_source == "loop_count" and pixels_per_mm and wale_px:
            implied_wpi = 25.4 * pixels_per_mm / wale_px
            if not (PLAUSIBLE_ABSOLUTE_WALES_PER_INCH_MIN <= implied_wpi <= PLAUSIBLE_ABSOLUTE_WALES_PER_INCH_MAX):
                density_excluded_labels.add(m.label)
                col_count = m.loop_lattice.column_count if m.loop_lattice else "?"
                reasons.append(
                    f"This region's loop-lattice counted density ({implied_wpi:.1f} wales/in from "
                    f"{col_count} accepted columns) is outside the physically plausible range "
                    f"({PLAUSIBLE_ABSOLUTE_WALES_PER_INCH_MIN:g}-{PLAUSIBLE_ABSOLUTE_WALES_PER_INCH_MAX:g}/in) "
                    "-- excluded from cross-region consensus on its own merits."
                )

        if reasons and m.wale.status != "uncertain":
            per_roi[idx] = replace(m, wale=replace(m.wale, status="uncertain", uncertain_reason=" ".join(reasons)))

    # Regions dropped for having NO usable measurement on an axis at all --
    # as opposed to ratio_excluded_labels/density_excluded_labels above,
    # which have a measurement but fail a plausibility check. Populated by
    # wale_candidates()/course_candidates() below and threaded into
    # _consensus_for_axis so these regions can never simply vanish from
    # both included_labels and excluded_labels (see AxisConsensusResult's
    # no_measurement_labels docstring) -- this is exactly the gap the
    # dense-grid-anchor-experiment follow-up found: a region silently
    # dropped here was indistinguishable from a region that was never
    # there, which is what let the median-of-anchors mitigation for that
    # experiment fail silently.
    wale_no_measurement_labels: List[str] = []
    course_no_measurement_labels: List[str] = []

    def wale_candidates() -> List[dict]:
        # Each region votes with its own periodicity reading; a trustworthy
        # COUNT (median interval between real, position-verified loop
        # columns) that agrees with that reading corroborates it and
        # supplies the vote's confidence -- see the module comment above
        # _wale_count_candidate for why wale specifically, and the one
        # above _wale_count_harmonic_note for why the count never supplies
        # the value. A region with no trustworthy count, or a count that
        # disagrees across a harmonic, votes with its periodicity
        # confidence, so a region is never dropped just because the
        # experimental detector came up empty on it.
        #
        # With exactly ONE approved region, cross-region consensus isn't
        # possible at all -- confidence instead comes from whether this
        # region's own two independent methods (periodicity vs. counted)
        # agree with each other, per _single_region_agreement_confidence.
        single_region = len(per_roi) == 1
        out = []
        for idx, m in enumerate(per_roi):
            if m.label in ratio_excluded_labels or m.label in density_excluded_labels:
                continue
            # The VALUE is always the region's own periodicity reading. A
            # trustworthy count that AGREES with it (wale_source
            # "loop_count") corroborates it and supplies the confidence;
            # it never supplies the value -- see the comment above
            # _wale_count_harmonic_note (Eva's ruling on the app-path
            # scorecard: a 4-6 column count on a small window is 12-22%
            # off on the real jersey while still "agreeing", and letting
            # it stand in for the reading made the result swing with the
            # calibration scale).
            spacing_px = m.wale.spacing_px
            base_confidence = m.wale_count_confidence if m.wale_source == "loop_count" else m.wale.confidence
            if spacing_px is None:
                wale_no_measurement_labels.append(m.label)
                if m.wale.status != "uncertain":
                    per_roi[idx] = replace(m, wale=replace(
                        m.wale, status="uncertain",
                        uncertain_reason="No usable wale measurement for this region -- excluded from cross-region consensus.",
                    ))
                continue
            if single_region:
                counted_px = m.loop_lattice.wale_spacing_px if m.loop_lattice else None
                confidence = _single_region_agreement_confidence(m.wale.spacing_px, counted_px, base_confidence)
            else:
                confidence = base_confidence
            out.append({
                "label": m.label, "spacing_px": spacing_px,
                "confidence": confidence, "quality_score": max(m.quality_score, 0.05),
                "status": m.wale.status,
            })
        return out

    def course_candidates() -> List[dict]:
        out = []
        for idx, m in enumerate(per_roi):
            # Ratio-implausible regions are excluded from BOTH axes (see
            # the module comment above the gating loop) -- density
            # exclusion is wale-only and doesn't apply here.
            if m.label in ratio_excluded_labels:
                continue
            if m.course.spacing_px is None:
                course_no_measurement_labels.append(m.label)
                if m.course.status != "uncertain":
                    per_roi[idx] = replace(m, course=replace(
                        m.course, status="uncertain",
                        uncertain_reason="No usable course measurement for this region -- excluded from cross-region consensus.",
                    ))
                continue
            # A floor on quality weight so a region with a near-zero
            # quality score can't be given literally zero say -- it was
            # still approved by the user, who may know something the
            # generic quality heuristic doesn't (see PART 20: a
            # knowledgeable user can always add/keep an area they trust).
            out.append({
                "label": m.label, "spacing_px": m.course.spacing_px,
                "confidence": m.course.confidence, "quality_score": max(m.quality_score, 0.05),
                "status": m.course.status,
            })
        return out

    wale_consensus = _consensus_for_axis(
        wale_candidates(), "wale", no_measurement_labels=wale_no_measurement_labels
    )
    course_consensus = _consensus_for_axis(
        course_candidates(), "course", no_measurement_labels=course_no_measurement_labels
    )

    # Primary region for the overlay/analyzed-area: prefer whichever
    # (in approval order) region is accepted into the MOST axes' consensus
    # -- both, if any region qualifies for both; otherwise just one axis
    # rather than falling all the way back to an unconditional "first
    # region" that could easily BE an outlier on every axis (e.g. when
    # wale's and course's inlier sets don't overlap at all, which is a
    # real, observed case -- a region excluded from both axes must never
    # become the primary/overlay region while any better-agreeing region
    # exists). Only when literally no region has a successful measurement
    # on ANY axis does this fall back to the first approved region, since
    # there's no better alternative left.
    def _included_axis_count(m: RoiMeasurement) -> int:
        return (m.label in wale_consensus.included_labels) + (m.label in course_consensus.included_labels)

    primary: Optional[RoiMeasurement] = None
    for target_count in (2, 1):
        for m in per_roi:
            if _included_axis_count(m) == target_count:
                primary = m
                break
        if primary is not None:
            break
    if primary is None:
        for m in per_roi:
            if m.wale.spacing_px is not None or m.course.spacing_px is not None:
                primary = m
                break
    if primary is None:
        primary = per_roi[0]

    # The final wale/course AxisResult keeps the PRIMARY region's own
    # positions_px (so the results overlay draws real, specific detected
    # positions rather than nothing) but its spacing/confidence/status
    # come from the cross-region CONSENSUS, not that one region's own
    # number -- exactly PART 12's "final gauge from consensus."
    final_wale = replace(
        primary.wale,
        spacing_px=wale_consensus.spacing_px,
        confidence=wale_consensus.confidence,
        message=wale_consensus.message,
        selected_reason=wale_consensus.message,
        status=wale_consensus.status,
        uncertain_reason=wale_consensus.uncertain_reason,
    )
    final_course = replace(
        primary.course,
        spacing_px=course_consensus.spacing_px,
        confidence=course_consensus.confidence,
        message=course_consensus.message,
        selected_reason=course_consensus.message,
        status=course_consensus.status,
        uncertain_reason=course_consensus.uncertain_reason,
    )

    # Same physical-plausibility floor as the single-ROI path (see
    # _apply_aspect_ratio_sanity_check) -- applied to the FINAL consensus
    # pair, not to each region individually: this deliberately doesn't
    # touch which regions the consensus above included/excluded (that's
    # the outlier-rejection mechanism itself, a separate question from
    # sanity-checking its output).
    final_wale, final_course = _apply_aspect_ratio_sanity_check(final_wale, final_course)

    any_axis_ok = wale_consensus.spacing_px is not None or course_consensus.spacing_px is not None
    message = (
        f"Analyzed {len(per_roi)} measurement area(s): "
        f"wale consensus from {len(wale_consensus.included_labels)}, "
        f"course consensus from {len(course_consensus.included_labels)}."
        if any_axis_ok else "No region produced a usable measurement."
    )

    return MultiRoiAnalysisResult(
        success=any_axis_ok,
        message=message,
        per_roi=per_roi,
        wale=final_wale,
        course=final_course,
        wale_consensus=wale_consensus,
        course_consensus=course_consensus,
        primary_label=primary.label,
        primary_roi_px=(primary.x, primary.y, primary.width, primary.height),
    )


# --- Automatic ruler/scale-bar calibration detection ----------------------
#
# Most photos taken for this tool already have a ruler or tape measure in
# frame (the app's own upload hint suggests including one). Manual two-
# point-plus-known-distance calibration is the one step in this whole
# workflow that can't be sanity-checked after the fact -- get it wrong and
# every downstream wale/course number is silently wrong by the same
# factor, with nothing in the UI that would look "off." This section
# tries to detect the ruler automatically and propose a calibration for
# the user to review/confirm, the same auto-propose-then-human-confirms
# pattern propose_measurement_rois already uses for measurement areas --
# never a silent skip of the confirm step.
#
# Deliberately classical CV, no OCR / no reading of printed numerals: a
# ruler's tick pattern is itself a strong, generic signal -- a dense,
# very regular sequence of high-contrast marks, distinguishable from
# fabric texture by scale and crispness alone, reusing the exact
# autocorrelation/peak-detection primitives already used for wale/course
# spacing (_autocorrelation_spacing, _detect_peaks). Metric vs. imperial
# is inferred structurally (how many minor ticks fall between two major/
# numbered ticks -- 10 or 5 for metric, 8 or 16 for imperial) rather than
# by reading a digit, which keeps the detector generic across ruler
# brands/fonts but means the unit is a HINT, not a certainty -- the
# suggested calibration always still needs the user's one-click
# confirmation (or override) before it's used for anything.

RULER_BAND_HEIGHT_FRACTIONS = [0.06, 0.09, 0.12, 0.16]  # candidate ruler-band thickness, as a fraction of the perpendicular image dimension
RULER_BAND_STRIDE_FRACTION = 0.5    # candidate band position step, as a fraction of band height
RULER_MIN_PEAKS = 6                 # need at least this many tick peaks in a band to trust it as a ruler at all
RULER_MAJOR_TICK_LENGTH_RATIO = 2.0  # a tick reaching at least this many times the median tick's dark-run length counts as "major" -- real rulers often have an intermediate half-unit tick too (longer than the finest ticks but shorter than the numbered ones), so this needs to sit above that tier, not just above the numbered ticks
RULER_MIN_MAJOR_TICKS = 2           # need at least 2 major ticks to suggest a major-tick-spaced calibration
RULER_MAX_MAJOR_FRACTION = 0.35     # majors must stay a sparse minority of all ticks (real rulers number every 4th-16th tick, never anywhere close to half) -- if more than this fraction of ticks look "long", the length signal is unreliable (e.g. picked up fabric texture, not a real ruler), so treat it as no major/minor split found at all rather than trust it
RULER_REACH_EXTENSION_MULTIPLIER = 3.0  # how many multiples of the tight tick-band's own height to extend into, when measuring how far ticks reach (see _build_reach_strip)
# Minor ticks per major tick that read as imperial (fractions of an inch) or
# metric (millimetres in a centimetre) -- ONE owner, read by the detector's unit
# hint and by justify_ruler_calibration below, so the two cannot drift apart.
RULER_IMPERIAL_SUBDIVISIONS = (4, 8, 16)
RULER_METRIC_SUBDIVISIONS = (5, 10)
# Tick positions are whole pixels, so two of them are only known to +-0.5 px each.
RULER_POSITION_QUANT_PX = 1.0
# How close to the span's half-way point a tick must sit to count as "half-way",
# in minor-tick pitches (on top of the pixel quantisation above).
RULER_HALF_WAY_PITCHES = 0.25


@dataclass
class RulerCalibrationResult:
    """
    A proposed two-point calibration detected automatically from a ruler/
    tape measure in the photo -- see the module comment above. Never
    read/acted on without the user confirming (or overriding) it first,
    the same as ProposedRoi.
    """

    success: bool
    message: str = ""
    point1_px: Optional[Tuple[float, float]] = None
    point2_px: Optional[Tuple[float, float]] = None
    suggested_distance: float = 1.0
    suggested_unit: Literal["mm", "cm", "in"] = "cm"
    minor_tick_spacing_px: Optional[float] = None
    major_tick_count: int = 0
    confidence: float = 0.0
    # The tick evidence the suggestion was read from, kept so the suggestion can be
    # CHECKED (justify_ruler_calibration) instead of trusted. Recorded, never used to
    # decide anything inside detect_ruler_calibration.
    evidence: Optional["RulerTickEvidence"] = field(default=None, repr=False, compare=False)


@dataclass(frozen=True)
class RulerTickEvidence:
    """
    The ticks behind a RulerCalibrationResult, along the ruler's own length.

    `axis` is which image coordinate runs along the ruler (0 = x, a horizontal
    ruler; 1 = y, a vertical one). `ticks` is every tick found as
    (position along that axis in px, reach 0..1), ascending by position -- reach
    being how far the tick's dark mark extends, normalised to the longest tick
    (see _measure_tick_reach). `major_positions` are the ticks the detector's own
    length test called major. `minor_spacing_px` is the median gap between
    adjacent ticks.
    """

    axis: int
    ticks: Tuple[Tuple[float, float], ...]
    major_positions: Tuple[float, ...]
    minor_spacing_px: float


def _ruler_band_score(band_gray: np.ndarray) -> Tuple[float, float, float]:
    """
    How strongly does this band look like a ruler -- a dense, regular,
    high-contrast tick pattern -- along its LENGTH (axis=1, i.e. this
    function assumes `band_gray` is already oriented with the ruler's
    length running horizontally; _scan_for_ruler_band transposes vertical
    candidate bands before calling this, the same convention used
    elsewhere in this file for orientation-generic code).

    Returns (score, spacing_px, strength) -- spacing_px/strength are the
    autocorrelation-based tick-spacing estimate this score is built from,
    passed back so a winning band doesn't need to redo the computation.
    Score is 0.0 for a band with no plausible periodicity at all.
    """
    min_w = int(MIN_PLAUSIBLE_SPACING_PX * 2 * RULER_MIN_PEAKS)
    if band_gray.shape[0] < 4 or band_gray.shape[1] < min_w:
        return 0.0, 0.0, 0.0
    signal = band_gray.mean(axis=0).astype(np.float64)
    signal = detrend(signal, type="linear")
    contrast = float(np.std(band_gray))
    spacing, strength = _autocorrelation_spacing(signal)
    if spacing is None:
        return 0.0, 0.0, 0.0
    # Reward high periodicity strength AND non-trivial contrast -- rules
    # out a long, flat, faintly-periodic stretch of background/table from
    # scoring well just because whatever weak texture it has happens to
    # repeat (the same "periodicity alone isn't enough" lesson this file
    # has learned repeatedly for fabric detection, applied here too).
    score = strength * float(np.clip(contrast / 40.0, 0.0, 1.0))
    return score, float(spacing), float(strength)


def _scan_for_ruler_band(gray_full: np.ndarray, orientation_horizontal: bool) -> Optional[dict]:
    """
    Slide a band of several candidate thicknesses along the perpendicular
    axis, scoring each with _ruler_band_score, and return the best-
    scoring band's position/thickness/estimated tick spacing -- or None
    if nothing scored above zero anywhere.

    `orientation_horizontal=True` searches for a band whose LENGTH runs
    along image x (a ruler lying along the top/bottom edge); False
    searches top-to-bottom bands (a ruler along the left/right edge),
    via the same transpose trick used throughout this file
    (`work_gray = gray if along_x else gray.T`) so the actual scoring
    logic only has to be written once.
    """
    work = gray_full if orientation_horizontal else gray_full.T
    h, w = work.shape
    best: Optional[dict] = None
    for frac in RULER_BAND_HEIGHT_FRACTIONS:
        band_h = max(8, int(round(h * frac)))
        if band_h >= h:
            continue
        stride = max(1, int(round(band_h * RULER_BAND_STRIDE_FRACTION)))
        for y0 in range(0, h - band_h + 1, stride):
            band = work[y0 : y0 + band_h, :]
            score, spacing, strength = _ruler_band_score(band)
            if score <= 0:
                continue
            if best is None or score > best["score"]:
                best = {"score": score, "y0": y0, "band_h": band_h, "spacing_px": spacing, "strength": strength}
    return best


def _find_tick_positions(band_gray: np.ndarray, spacing_hint: float) -> List[float]:
    """
    Detect individual tick positions along a ruler band's length (axis=1).
    The band passed in should be the tight, high-SNR band that
    _scan_for_ruler_band found (best periodicity score) -- that's the
    right band for finding WHERE the ticks are, even though (see
    _build_reach_strip) it's usually too short to tell major ticks from
    minor ones by length.
    """
    # Ticks are dark marks on a light ruler body -- invert so ticks
    # become positive peaks in the projected signal, the same convention
    # _detect_peaks callers elsewhere in this file rely on.
    inverted = 255.0 - band_gray.astype(np.float64)
    signal = inverted.mean(axis=0)
    signal = signal - signal.min()
    return _detect_peaks(signal, spacing_hint)


def _build_reach_strip(work: np.ndarray, y0: int, band_h: int) -> Tuple[np.ndarray, bool]:
    """
    Build a taller crop of `work` (same x-range as the tight tick band,
    more rows) to measure tick length in, instead of reusing the tight
    band itself. Returns (strip, baseline_at_top) -- see below for what
    the baseline is.

    The tight band _scan_for_ruler_band picks is deliberately as short as
    possible -- that's what makes its periodicity score high -- which on
    a real ruler tends to land it right against the ruler's own working
    edge (the edge nearest whatever's being measured), where EVERY tick,
    major or minor, is present and darkest -- the strongest possible
    periodic signal. That's great for finding tick x-positions, but
    leaves no headroom on that side to tell a tick's length: it's
    already touching the band's edge, so reach/max_reach collapses
    toward 1.0 for everything (see the diagnostic notes above
    detect_ruler_calibration). The headroom major ticks actually need is
    on the OTHER side, extending further into the ruler body.

    A ruler's printed body (the blank strip the ticks are drawn on, plus
    its numerals) is close to a single flat brightness -- almost always
    much brighter than both the shadowed border line at its working edge
    and whatever sits past that edge (fabric, background). So: look at a
    wide neighborhood around the tight band, find the brightest and
    darkest row averages in it, and grow outward from the tight band's
    own brightest row until brightness drops below the midpoint between
    those two extremes, independently in each direction. The direction
    that grows LESS is the one already blocked by the working edge --
    that's the baseline ticks are anchored to; the direction that grows
    MORE is the ruler's body interior, i.e. the headroom major ticks
    need.

    Falls back to a small fixed extension around the tight band if no
    clear plateau is found in either direction (e.g. a low-contrast or
    unusually lit photo), still preferring whichever side grew further.
    """
    h = work.shape[0]
    neigh_radius = int(round(band_h * RULER_REACH_EXTENSION_MULTIPLIER))
    n_y0 = max(0, y0 - neigh_radius)
    n_y1 = min(h, y0 + band_h + neigh_radius)
    neighborhood = work[n_y0:n_y1, :]
    local_y0, local_y1 = y0 - n_y0, (y0 - n_y0) + band_h
    if neighborhood.shape[0] < 2:
        return work[y0 : y0 + band_h, :], True

    row_mean = neighborhood.mean(axis=1)
    threshold = (row_mean.max() + row_mean.min()) / 2.0

    # Seed from the single brightest row INSIDE the tight band -- almost
    # certainly a genuine ruler-body pixel row -- rather than the band's
    # own edges, since the tight band can already overshoot the plateau
    # on one side and walking outward from that edge would never pull
    # back in from a starting point that's already off the plateau.
    band_rows = row_mean[local_y0:local_y1]
    seed = local_y0 + int(np.argmax(band_rows)) if band_rows.size else local_y0

    top = seed
    while top > 0 and row_mean[top - 1] > threshold:
        top -= 1
    bottom = seed + 1
    while bottom < len(row_mean) and row_mean[bottom] > threshold:
        bottom += 1

    grew_up, grew_down = seed - top, bottom - (seed + 1)
    if (grew_up + grew_down) < band_h // 2:
        # No real plateau found beyond the tight band itself -- fall
        # back to a small fixed extension rather than the unextended
        # (too-short) band, still asymmetric in the same direction sense
        # (extend more on whichever side had any headroom at all).
        extend = max(1, band_h // 2)
        if grew_up >= grew_down:
            top, bottom = max(0, local_y0 - extend), local_y1
        else:
            top, bottom = local_y0, min(len(row_mean), local_y1 + extend)
        grew_up, grew_down = local_y0 - top, bottom - local_y1

    # Baseline is the side that grew LESS -- the tick-anchoring working
    # edge, already hard against the band; the other side is the body
    # interior ticks reach into.
    baseline_at_top = grew_up <= grew_down
    return neighborhood[top:bottom, :], baseline_at_top


def _measure_tick_reach(
    reach_strip_gray: np.ndarray, positions: List[float], baseline_at_top: bool
) -> List[Tuple[float, float]]:
    """
    For each tick x-position, measure how far its dark mark reaches into
    `reach_strip_gray` as a CONTIGUOUS dark run starting at the baseline
    edge (see _build_reach_strip) and extending toward the far edge,
    normalized to the single longest run found. A contiguous run --
    rather than "any dark pixel's distance from some reference row", the
    earlier approach -- avoids being thrown off by unrelated dark
    content elsewhere in the strip (numerals, adjacent print) that isn't
    actually connected to the tick mark itself. Returns
    [(position_px, reach_fraction), ...]; reach_fraction is 0..1.
    """
    if not positions or reach_strip_gray.size == 0:
        return [(p, 0.0) for p in positions]

    inverted = 255.0 - reach_strip_gray.astype(np.float64)
    n_rows = inverted.shape[0]
    ticks = []
    for p in positions:
        col_idx = int(np.clip(round(p), 0, inverted.shape[1] - 1))
        col = inverted[:, col_idx]
        dark_thresh = col.max() * 0.5
        row_order = range(n_rows) if baseline_at_top else range(n_rows - 1, -1, -1)
        run = 0
        for r in row_order:
            if col[r] >= dark_thresh:
                run += 1
            else:
                break
        ticks.append((p, float(run)))

    max_reach = max((r for _, r in ticks), default=0.0) or 1.0
    return [(p, r / max_reach) for p, r in ticks]


def _classify_major_ticks(ticks: List[Tuple[float, float]]) -> List[float]:
    """
    Positions of ticks whose reach is a clear outlier above the median --
    see RULER_MAJOR_TICK_LENGTH_RATIO. Also requires the outliers to stay
    a sparse minority (RULER_MAX_MAJOR_FRACTION) -- on a real ruler,
    numbered ticks are always a small fraction of all ticks, so if
    "long" ticks turn out to be a big chunk of everything found, that's
    a sign the reach measurement locked onto something that isn't
    actually a major/minor tick hierarchy (e.g. fabric texture mixed
    into the band), not a real one -- safer to report no confident split
    at all than a wrong one.
    """
    if len(ticks) < RULER_MIN_MAJOR_TICKS:
        return []
    reaches = np.array([r for _, r in ticks])
    median_reach = float(np.median(reaches))
    if median_reach <= 1e-6:
        return []
    threshold = median_reach * RULER_MAJOR_TICK_LENGTH_RATIO
    majors = [p for p, r in ticks if r >= threshold]
    if len(majors) > len(ticks) * RULER_MAX_MAJOR_FRACTION:
        return []
    return majors


def detect_ruler_calibration(image_bgr: np.ndarray) -> RulerCalibrationResult:
    """
    Look for a ruler/tape measure anywhere in the photo and, if found,
    propose a two-point calibration from it (see the module comment
    above for the full rationale and the classical-CV/no-OCR approach).

    Tries both a horizontal-band search (a ruler along the top/bottom
    edge) and a vertical-band search (left/right edge), keeps whichever
    scored higher, then finds individual tick marks in that band and
    classifies major vs. minor by tick length. Prefers spacing two
    adjacent MAJOR ticks (a clean, human-recognizable "1 unit" span) for
    the suggested calibration; falls back to a short run of minor ticks
    if no confident major/minor split was found, still auto-placing both
    points even though the caller will need to supply how many minor-
    tick units that span covers.

    Never returns a fabricated result: success=False with a human-
    readable reason if no plausible ruler pattern is found at all.
    """
    if image_bgr is None or image_bgr.size == 0:
        return RulerCalibrationResult(success=False, message="No image data to detect a ruler from.")

    gray_full = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)

    candidate_h = _scan_for_ruler_band(gray_full, orientation_horizontal=True)
    candidate_v = _scan_for_ruler_band(gray_full, orientation_horizontal=False)

    if candidate_h and (not candidate_v or candidate_h["score"] >= candidate_v["score"]):
        chosen, horizontal = candidate_h, True
    elif candidate_v:
        chosen, horizontal = candidate_v, False
    else:
        return RulerCalibrationResult(success=False, message="No ruler-like pattern found in this photo.")

    work = gray_full if horizontal else gray_full.T
    y0, band_h, spacing_hint = chosen["y0"], chosen["band_h"], chosen["spacing_px"]
    band = work[y0 : y0 + band_h, :]

    positions = _find_tick_positions(band, spacing_hint)
    if len(positions) < RULER_MIN_PEAKS:
        return RulerCalibrationResult(success=False, message="Found a possible ruler, but not enough clear tick marks to calibrate from.")

    reach_strip, baseline_at_top = _build_reach_strip(work, y0, band_h)
    ticks = _measure_tick_reach(reach_strip, positions, baseline_at_top)
    positions = sorted(positions)
    diffs = np.diff(positions)
    minor_spacing = float(np.median(diffs)) if diffs.size else spacing_hint

    band_mid = y0 + band_h / 2.0

    def _to_full_image(pos_along_length: float) -> Tuple[float, float]:
        return (pos_along_length, band_mid) if horizontal else (band_mid, pos_along_length)

    majors = sorted(_classify_major_ticks(ticks))
    minor_count_per_major: Optional[int] = None

    if len(majors) >= RULER_MIN_MAJOR_TICKS:
        major_diffs = np.diff(majors)
        major_spacing = float(np.median(major_diffs))
        # The two MIDDLE major ticks (away from the band's own edges,
        # where a partially-visible unit right at the frame boundary
        # could throw off the spacing) become the suggested points.
        mid_idx = len(majors) // 2
        i1 = max(0, mid_idx - 1)
        i2 = i1 + 1 if i1 + 1 < len(majors) else max(0, i1 - 1)
        i1, i2 = min(i1, i2), max(i1, i2)
        p1, p2 = _to_full_image(majors[i1]), _to_full_image(majors[i2])
        if minor_spacing > 0:
            minor_count_per_major = int(round(major_spacing / minor_spacing))
    else:
        # No confidently-classified major ticks -- fall back to a short
        # run of minor ticks so the two points are still auto-placed;
        # the caller supplies how many minor-tick units that span is
        # (suggested_distance stays 1.0, same as the major-tick case, but
        # callers surfacing this to a user should say "N ticks" instead
        # of "1 <unit>" when minor_tick_spacing_px is the only anchor).
        span = min(5, len(positions) - 1)
        mid_idx = len(positions) // 2
        i1 = max(0, mid_idx - span // 2)
        i2 = min(len(positions) - 1, i1 + span) if span > 0 else i1
        p1, p2 = _to_full_image(positions[i1]), _to_full_image(positions[i2])

    # Metric rulers mark 10 (or 5) minor ticks per major (mm -> cm);
    # imperial commonly marks 8 or 16 (fractions of an inch), sometimes
    # 4. This is a HINT from tick-count structure, not a read of any
    # printed numeral -- the caller still lets the user confirm/override
    # the unit.
    suggested_unit: Literal["mm", "cm", "in"] = "cm"
    if minor_count_per_major is not None:
        imperial_candidates = RULER_IMPERIAL_SUBDIVISIONS
        metric_candidates = RULER_METRIC_SUBDIVISIONS
        nearest_imperial = min(imperial_candidates, key=lambda n: abs(n - minor_count_per_major))
        nearest_metric = min(metric_candidates, key=lambda n: abs(n - minor_count_per_major))
        if abs(nearest_imperial - minor_count_per_major) < abs(nearest_metric - minor_count_per_major):
            suggested_unit = "in"

    spacing_consistency = 1.0
    if diffs.size >= 2 and np.mean(diffs) > 0:
        cv = float(np.std(diffs) / np.mean(diffs))
        spacing_consistency = float(np.clip(1.0 - cv, 0.0, 1.0))
    confidence = float(np.clip(
        0.4 * chosen["strength"] + 0.3 * spacing_consistency + 0.3 * min(1.0, len(positions) / 15.0),
        0.0, 1.0,
    ))

    message = f"Detected a likely ruler with {len(positions)} tick marks ({len(majors)} major)."
    return RulerCalibrationResult(
        success=True,
        message=message,
        point1_px=p1,
        point2_px=p2,
        suggested_distance=1.0,
        suggested_unit=suggested_unit,
        minor_tick_spacing_px=round(minor_spacing, 3),
        major_tick_count=len(majors),
        confidence=round(confidence, 4),
        evidence=RulerTickEvidence(
            axis=0 if horizontal else 1,
            ticks=tuple(sorted((float(p), float(r)) for p, r in ticks)),
            major_positions=tuple(float(m) for m in majors),
            minor_spacing_px=float(minor_spacing),
        ),
    )


# --- Checking a ruler suggestion before it is offered ---------------------
#
# detect_ruler_calibration answers "where do the marks of a ruler-like pattern
# sit?". It does not answer "is the distance between the two marks I picked
# really one centimetre / one inch?", and every number it reports with it
# (confidence included) is about the first question. Measured on the app-path
# scorecard, the answer to the second was no on 6 of 8 photos with a ruler, on
# all three drawn without one, and on 151 of 184 images with no ruler at all --
# while the confidence of the wrong ones (0.61-0.98) overlapped the right ones
# (0.73, 0.85), so no confidence cut separates them. A user confirms whatever is
# pre-filled, so a wrong pre-fill is a confident wrong scale.
#
# What does separate them is structure. A real ruler is a COMB: a unit mark
# repeats at one pitch, the same number of smaller ticks sits between any two
# neighbouring unit marks, and a unit mark is longer than anything between two
# unit marks. justify_ruler_calibration checks that the span being offered is ONE
# PERIOD of that comb, using only the ticks the detector already found:
#
#   1. a tick hierarchy was found (the detector's fallback -- a run of five
#      minor ticks labelled "1 unit" -- never knows how long its span is);
#   2. the span holds a whole, standard number of minor ticks (4/5/8/10/16, the
#      detector's own unit vocabulary) to within pixel quantisation: the tick
#      intervals agree with the claimed spacing;
#   3. that number gives the same unit the detector suggested;
#   4. the two marks are the SAME tick class, and strictly longer than every tick
#      between them -- two neighbouring half-inch marks, or a half-inch and an
#      inch mark, are not a unit;
#   5. no tick as long as the end marks sits half-way along the span -- if one
#      does, the real unit is half the span (two inches read as one).
#
# Each check was added because removing it let a wrong span through on real tick
# evidence (docs: README "Calibration guardrail"). A refusal costs the user the
# manual two-click calibration they could always do; a wrong pre-fill costs them a
# silently wrong gauge, so every doubt resolves to refusing.


@dataclass(frozen=True)
class RulerJustification:
    """
    Whether a ruler suggestion may be pre-filled. `reason` is the technical
    finding (for logs and tests); `assumption` is the plain-words statement the
    user sees beside the pre-filled points, empty when refused.
    """

    ok: bool
    reason: str = ""
    assumption: str = ""
    minors_per_unit: Optional[int] = None


_RULER_UNIT_WORDS = {"cm": "cm", "in": "inch", "mm": "mm"}


def justify_ruler_calibration(result: RulerCalibrationResult) -> RulerJustification:
    """
    Decide whether `result`'s two points may be offered as a pre-filled
    calibration of "1 <suggested_unit>" -- see the section comment above for the
    five checks. Pure: reads only `result`.
    """
    if not result.success or result.point1_px is None or result.point2_px is None:
        return RulerJustification(False, "the detector found no ruler")
    ev = result.evidence
    if ev is None or len(ev.ticks) < 2 or ev.minor_spacing_px <= 0:
        return RulerJustification(False, "no tick evidence to check the span against")

    # 1. A hierarchy: the span between two MAJOR ticks, never the minor-tick fallback.
    if result.major_tick_count < RULER_MIN_MAJOR_TICKS:
        return RulerJustification(
            False, "no major/minor tick hierarchy was found, so nothing says how long the span is"
        )

    a, b = sorted((result.point1_px[ev.axis], result.point2_px[ev.axis]))
    span = b - a
    if span <= 0:
        return RulerJustification(False, "the two points coincide along the ruler")
    pitch = ev.minor_spacing_px

    # 2. A whole, standard number of minor ticks fits in the span.
    per_unit = int(round(span / pitch))
    standard = {n: "in" for n in RULER_IMPERIAL_SUBDIVISIONS}
    standard.update({n: "cm" for n in RULER_METRIC_SUBDIVISIONS})
    if per_unit not in standard:
        return RulerJustification(
            False,
            f"the span holds {span / pitch:.2f} minor ticks, not a standard {sorted(standard)} per unit",
        )
    tolerance_px = RULER_POSITION_QUANT_PX + 0.5 * per_unit  # two ends, and the pitch is a median of integers
    if abs(span - per_unit * pitch) > tolerance_px:
        return RulerJustification(
            False,
            f"the span ({span:.1f} px) is not {per_unit} minor ticks of {pitch:.1f} px "
            f"(off by {abs(span - per_unit * pitch):.1f} px, quantisation allows {tolerance_px:.1f})",
        )

    # 3. That subdivision names the unit the detector suggested.
    if standard[per_unit] != result.suggested_unit:
        return RulerJustification(
            False,
            f"{per_unit} minor ticks per span reads as {standard[per_unit]}, "
            f"but the detector suggested {result.suggested_unit}",
        )

    # 4. The end marks are one tick class, longer than everything between them.
    positions = [p for p, _ in ev.ticks]
    reach = [r for _, r in ev.ticks]
    i1 = min(range(len(positions)), key=lambda i: abs(positions[i] - a))
    i2 = min(range(len(positions)), key=lambda i: abs(positions[i] - b))
    r_lo, r_hi = sorted((reach[i1], reach[i2]))
    interior = [reach[i] for i in range(min(i1, i2) + 1, max(i1, i2))]
    interior_max = max(interior, default=0.0)
    if not (r_hi - r_lo < r_lo - interior_max):
        return RulerJustification(
            False,
            f"the end marks (reach {reach[i1]:.2f} and {reach[i2]:.2f}) are not one tick class clearly longer "
            f"than the ticks between them (up to {interior_max:.2f})",
        )

    # 5. Nothing as long as the end marks sits half-way along the span.
    half_tolerance_px = RULER_POSITION_QUANT_PX + RULER_HALF_WAY_PITCHES * pitch
    for pos, rch in zip(positions, reach):
        phase = ((pos - a) / span) % 1.0
        if abs(phase - 0.5) * span <= half_tolerance_px and rch >= r_lo:
            return RulerJustification(
                False,
                f"a tick as long as the end marks (reach {rch:.2f}) sits half-way along the span, "
                f"so the span is probably two units",
            )

    unit_word = _RULER_UNIT_WORDS[result.suggested_unit]
    return RulerJustification(
        True,
        f"{per_unit} minor ticks between two {r_lo:.2f}+ reach marks, the same class, nothing as long half-way",
        (
            f"Read as 1 {unit_word} between these two marks. The detector counted {per_unit} small ticks "
            f"between them, which is how 1 {unit_word} looks on "
            f"{'a metric' if standard[per_unit] == 'cm' else 'an imperial'} ruler. It cannot read the ruler's "
            f"numbers, so check that both points sit on marks exactly 1 {unit_word} apart."
        ),
        per_unit,
    )
