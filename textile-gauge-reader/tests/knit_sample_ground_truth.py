"""
Ground truth for the knit_sample_01/02/05/06/07/08/09 fixtures (tests/fixtures/),
in the same PX_PER_INCH / TRUE_..._PER_INCH constant style as the real_jersey_sample.jpg
and sarahmaker-knitting-gauge.jpg fixtures (see test_phase_consistency.py and
test_wale_scoring_weights.py).

IMPORTANT PROVENANCE DIFFERENCE from those two: the jersey and teal fixtures'
ground truth was independently hand-counted by a person, with the detector's own
output never consulted. (Teal's WALE figure no longer is: the truth audit, #606,
found the recorded 4.0 was 12% off the photo and replaced it with 3.5, re-counted
from the photo against its own ruler and Eva-verified -- see
test_ground_truth_scorecard.py. Nor are the jersey's: its wales were 5.0 until
#678 and its courses 7.2 until 2026-12-31, both now the audit's count.) The
values below were NOT independently hand-counted.
They were produced by Claude visually estimating stitch/row spacing against
each photo's own ruler (calibration read directly from ruler tick pixel
positions, never from a detector run against these images), then corrected
over several rounds by a human (the project owner) looking at the same
annotated images and telling Claude which count was right. The detector in
analysis/gauge_analysis.py was never run against these fixtures at any point
during this estimation -- the numbers are ruler-and-eye-derived, not
detector-derived -- but "AI-estimated, human-verified" is a meaningfully
weaker provenance than "independently hand-counted from the physical object,"
and these should not be upgraded to that status without a real hand count.

Do not treat these as validated ground truth for accuracy claims the way
real_jersey_sample.jpg/sarahmaker-knitting-gauge.jpg are used -- see
README.md's "Investigated and rejected: user-anchored template matching"
section for why an independent, non-circular ground truth matters here.
Suitable for structural/regression use (e.g. sanity-checking that a change
doesn't wildly reorder these fixtures' relative gauges); not yet suitable
as an accuracy benchmark on its own.

knit_sample_03.jpg and knit_sample_04.jpg are deliberately excluded:
03's only recorded figure (README, ~5.7 WPI) is itself circular -- back-derived
from the detector's own autocorrelation output plus a plausibility argument,
not an independent count of any kind. 04 is pooled variegated yarn where
individual stitches are not reliably countable by eye at color transitions.

No calibration constant is given for an axis with no ruler in that photo --
`None` means "not measurable from this photo," not "not yet measured."

SECOND PASS -- transposed calibration. For 02, 07, 08, and 09 (each of which
only had a ruler along one axis), the same px/inch was reused for the other
axis: image scale is a property of the photo, not of the ruler's orientation,
so a ruler along one axis calibrates both -- PROVIDED the shot is square to
the fabric (checked: each ruler's own tick spacing was consistent to within
~2% across its full length, no sign of perspective tilt) and the fabric is
flat (checked per-fixture below). A value derived this way is marked
"transposed calibration" in its comment, on top of the existing "AI-estimated,
human-verified" provenance note -- two independent reasons to keep these a
step below the jersey/teal ground truth, not one.

Two of the four candidates failed a check and were left blank rather than
recorded:
  - knit_sample_02's missing axis (courses) passed both checks (square ruler,
    flat fabric) but turned out to be unmeasurable anyway: the fabric is
    soft-focus at the pixel level (see the wale comment below), and that
    blur turned out to affect row texture at least as badly as column
    texture -- checked directly at native zoom in two different regions,
    both showed smooth color gradient with no resolvable row structure at
    all. Left blank for a different reason than "no ruler," so it's
    recorded as its own comment rather than a bare None.
  - knit_sample_07's missing axis (courses) failed the flatness check
    outright: this fabric is still on the needles, pinned mid-row under
    working tension, not blocked or relaxed -- row spacing there reflects
    on-needle tension, not resting gauge. Left blank rather than transposed.

THIRD PASS -- knit_sample_07's WALE axis excluded too. Diagnosing a large
(+39.7%) detector error, six independent crops (varying distance from the
needle, from the pin row, from the ruler) agreed with EACH OTHER to within
~9% while disagreeing with the recorded 5.0 WPI estimate by +31% to +40% --
not a harmonic split, not ROI noise, but the fabric and the eyeballed
estimate disagreeing while the detector is internally consistent. This
swatch is pinned flat into a blocking-style setup while still attached to
the working needles (visible in the photo) -- genuinely under tension, not
resting -- and the 5.0 WPI figure was itself eyeballed off that same
tensioned photo, with no independent number to check it against. Excluded
entirely rather than corrected: this photo has no stable resting gauge to
serve as ground truth for either axis. See README.md's investigation
writeup for the full crop-by-crop data.

FOURTH PASS -- pinned ROIs. An accuracy pass earlier in this project's
history hand-picked a "clean, representative" crop per fixture by eye
(avoiding rulers/pins/markers) and reported per-fixture errors from that.
A later pass, re-deriving those crops from scratch by eye again, produced
DIFFERENT numbers for the same fixtures against the same, unchanged
detector code -- by tens of percentage points, in both directions,
including one case (jersey course) that looked "fixed" purely because the
second crop happened to exclude a few rows of ruler ticks the first
crop's approximate replica had included. A systematic grid sweep (see
README.md's "How ROI-dependent is this, really?" section) confirmed why:
this detector's reading for these real photos routinely swings across a
range of several hundred percent depending on exactly where and how large
the analysis crop is -- eyeballing "a clean crop" is not a repeatable
methodology, and neither of those two hand-picked passes measured a
stable property of the detector.

TRUTH AUDIT (#606, 2026-12-11) -- knit_sample_02's calibration and wale truth
were re-measured from the photo and corrected (1187 -> 1073 px/inch, 4.0 -> 3.66
WPI); see the comment on its constants below and docs/truth-audit/. Its
provenance is now "re-counted from the photo against its own ruler, Eva-
verified", which is still not a hand count of the physical swatch (nobody
on this project has it).

SECOND TRUTH AUDIT (#678, ruled 2026-12-22) -- every other recorded truth was
re-measured from its photo (docs/truth-audit/). Corrected on Eva's ruling:
knit_sample_06's cm ruler (184.4 -> 171.6 px/cm) and wales (3.8 -> 3.52),
knit_sample_07's scale (423 -> 287 px/inch), and knit_sample_09's scale
(187 -> 170.5 px/inch), wales (5.1 -> 4.59) and courses (7.6 -> 6.85); plus the
jersey's wales (5.0 -> 4.69), which is recorded in the tests that use it.
knit_sample_08 is the SAME PHOTOGRAPH as real_jersey_sample.jpg (enlarged
2.083x) and knit_sample_06 is a crop of sarahmaker-knitting-gauge.jpg, so they
are not independent fixtures. knit_sample_08's wales (recorded 4.5, within 5%)
were set to 4.69 the same day on Eva's ruling, so one fabric has one wale truth.
Its courses (6.9, against the jersey's hand-counted 7.2) were left alone then,
and both were set to 6.85 on 2026-12-31: same photo as knit_08/jersey; course
truth unified to the audit count, Eva's ruling.

ROI_01 / ROI_02 / ROI_05 / ROI_06 / ROI_08 / ROI_09 below fix that: one
ROI per fixture, chosen by ONE stated rule applied uniformly and
mechanically, with no per-fixture visual judgment and no re-picking after
seeing a result:

    side = int(min(image_width, image_height) * 0.5)
    x = (image_width - side) // 2
    y = (image_height - side) // 2
    roi = (x, y, side, side)

i.e. the central square crop, sized at 50% of the image's shorter
dimension. This rule makes no attempt to avoid a ruler, pin, or marker
that happens to fall inside it -- deliberately: the point is a number
every future run can reproduce exactly, not the best number a person
could find by looking. Where the rule lands on a ruler or produces a bad
reading (it does, for at least one of these fixtures -- see the README
section above), that is itself part of what got measured, not a flaw in
the rule to be quietly corrected by picking a different crop. Any future
accuracy claim against these fixtures MUST use these exact ROIs, passed
to `analyze_gauge` verbatim, so it stays comparable to this one and to
whatever comes after it.
"""


def pinned_roi(image_width: int, image_height: int, frac: float = 0.5):
    """The stated rule above, callable, so a ROI_XX constant below can be
    verified (or a future fixture's ROI generated) instead of re-typing
    the arithmetic by hand. Not used at import time -- these fixtures'
    dimensions are fixed, so the ROI_XX constants below are the literal
    result of this function, computed once and pinned as plain numbers
    like every other constant in this file."""
    side = int(min(image_width, image_height) * frac)
    x = (image_width - side) // 2
    y = (image_height - side) // 2
    return (x, y, side, side)

# knit_sample_01.jpg -- light blue stockinette in a 4in gauge-tool window.
# Calibration: the tool's own printed ruler, both axes, 333 px/inch (the
# window measured out to a very close 1332x1333px square, confirming the
# tool is genuinely a 4in x 4in square and one calibration serves both axes).
PX_PER_INCH_01 = 333.0
TRUE_WALES_PER_INCH_01 = 3.8   # AI-estimated, human-verified (not hand-counted)
TRUE_COURSES_PER_INCH_01 = 5.7  # AI-estimated, human-verified (not hand-counted)
# Pinned ROI (see FOURTH PASS above) -- image is 1962x1725.
ROI_01 = (550, 431, 862, 862)

# knit_sample_02.jpg -- blue variegated/ombre stockinette, one horizontal tape
# measure only. Fabric is soft-focus at the pixel level (confirmed at native
# resolution, not a display artifact) -- lower confidence than the others.
# TRUTH AUDIT (#606, 2026-12-11): both numbers were corrected. The tape's 29 eighth-inch
# ticks fit to 134.1 px each = 1073 px/inch (its mm scale: 1080); the old 1187.0 was 10% high.
# 12 whole stitch columns span 3513 px and 3531 px on the two pale rows = 3.66 / 3.65 wales
# per inch; the old 4.0 was the same pitch in pixels (296.75 px then, 293.2 px now) read
# against the wrong scale. Provenance: re-counted from the photo against its own ruler
# (truth audit, #606), Eva-verified. Annotated count: docs/truth-audit/knit_02_wale_count.jpg;
# `python tools/truth_audit.py` reproduces it.
# Old values, kept for the record: PX_PER_INCH_02 = 1187.0, TRUE_WALES_PER_INCH_02 = 4.0
# (AI-estimated, human-verified, not hand-counted).
PX_PER_INCH_02 = 1073.0
TRUE_WALES_PER_INCH_02 = 3.66  # re-counted from the photo against its own ruler (truth audit, #606), Eva-verified
# Second pass: square/flatness checks both passed, so PX_PER_INCH_02 is valid
# for courses too -- but the row direction turned out just as unresolvably
# blurry as wale was (checked directly at native zoom, two regions, no row
# texture visible at all). Left None because it's genuinely uncountable in
# this photo, not because no ruler exists for it.
TRUE_COURSES_PER_INCH_02 = None
# Pinned ROI (see FOURTH PASS above) -- image is 3925x2617. Lands squarely
# on the horizontal ruler crossing this photo's midsection (visually
# confirmed) -- kept as-is per the rule, not nudged to avoid it.
ROI_02 = (1308, 654, 1308, 1308)

# knit_sample_05.jpg -- mint green stockinette, dual ruler (horizontal +
# vertical, same Westcott ruler product, ~320 px/inch both axes).
PX_PER_INCH_05 = 320.0
TRUE_WALES_PER_INCH_05 = 4.7    # AI-estimated, human-verified (not hand-counted)
TRUE_COURSES_PER_INCH_05 = 6.7  # AI-estimated, human-verified (not hand-counted)
# Pinned ROI (see FOURTH PASS above) -- image is 1875x1946.
ROI_05 = (469, 504, 937, 937)

# knit_sample_06.jpg -- teal/blue textured knit, a crop of the teal photo
# enlarged 1.614x. TWO rulers in different UNITS: the wale (horizontal) ruler
# is in cm, the course (vertical, left-edge) ruler is in inches. They are at
# the same physical scale (171.6 px/cm = 435.9 px/inch against 433.5-434.3).
# Truth audit #678: the cm figure was recorded as 184.4 (7.5% high, which this
# comment used to read as two different scales), and the 3.8 wales came from
# it. Old values, kept for the record: PX_PER_CM_06_WALE = 184.4,
# TRUE_WALES_PER_INCH_06 = 3.8.
PX_PER_CM_06_WALE = 171.6       # horizontal ruler, cm (truth audit #678)
PX_PER_INCH_06_COURSE = 433.5   # vertical ruler, inches
TRUE_WALES_PER_INCH_06 = 3.52   # re-counted from the photo against its own ruler (truth audit #678)
TRUE_COURSES_PER_INCH_06 = 5.2  # AI-estimated, human-verified (not hand-counted)
# Pinned ROI (see FOURTH PASS above) -- image is 1875x1312.
ROI_06 = (609, 328, 656, 656)

# knit_sample_07.jpg -- purple/lavender stockinette, still on the needles.
# One horizontal tape measure only (confirmed inches, "60in" printed on tape).
# Truth audit #678: the tape's inch lines 1 to 5 are 1147 px apart. Was 423.0.
PX_PER_INCH_07 = 287.0
# THIRD PASS -- wale excluded too, not just course. Six independent,
# non-overlapping crops (different distances from the needle, from the pin
# row, from the ruler) agreed with EACH OTHER to within ~9% (60-64px) while
# disagreeing with this eyeballed 5.0 WPI estimate by +31% to +40% -- not a
# harmonic split (84.6px expected vs ~60-64px measured is ~28-33%, not a
# clean 2x/0.5x), and not ROI noise either, since independent crops across
# the width and at multiple distances from the needle land on the same
# number. That combination reads as the fabric agreeing with itself, not
# the detector disagreeing with itself: this swatch was photographed
# pinned flat with multiple T-pins into a blocking-style setup while still
# attached to the working needles, under real tension, not resting or
# blocked. This 5.0 figure was itself eyeballed off that same tensioned
# photo, so there's no independent number to trust it against. Excluded
# rather than recorded: this photo does not have a stable resting gauge to
# measure, the same disposition its course axis already got below.
TRUE_WALES_PER_INCH_07 = None
# Still on the needles, pinned mid-row under working tension, not blocked
# or relaxed -- row spacing here would reflect on-needle tension, not
# resting gauge.
TRUE_COURSES_PER_INCH_07 = None

# knit_sample_08.jpg -- gray/olive tweed-flecked stockinette. One horizontal
# ruler only, unit printed directly on the ruler ("inch").
PX_PER_INCH_08 = 346.0
# Was 4.5 (AI-estimated, human-verified). Same photograph as the jersey, so it carries the jersey's
# count (truth audit #678, Eva-ruled 2026-12-22).
TRUE_WALES_PER_INCH_08 = 4.69
# Second pass: square/flatness checks passed; transposed PX_PER_INCH_08 to
# the course direction (fabric is sharp here, unlike 02 -- confirmed at
# native zoom).
# Was 6.9 (AI-estimated, human-verified, AND transposed calibration); the jersey's was 7.2 (hand-counted).
# Same photo as knit_08/jersey; course truth unified to the audit count, Eva's ruling (2026-12-31).
TRUE_COURSES_PER_INCH_08 = 6.85
# Pinned ROI (see FOURTH PASS above) -- image is 1508x1008.
ROI_08 = (502, 252, 504, 504)

# knit_sample_09.jpg -- light gray stockinette. One vertical tape measure
# only (confirmed inches, "60in" printed on tape) -- measures courses, not
# wales; the mirror-image situation to 02/07/08.
# Truth audit #678: the tape's 1/16 in ticks fit to 170.5 px/inch. The recorded
# pitches in PIXELS were about right; the scale was not, so both per-inch
# figures were about 10% high. Old values, kept for the record:
# PX_PER_INCH_09 = 187.0, TRUE_WALES_PER_INCH_09 = 5.1,
# TRUE_COURSES_PER_INCH_09 = 7.6.
PX_PER_INCH_09 = 170.5
# Second pass: square/flatness checks passed; transposed PX_PER_INCH_09 to
# the wale direction (fabric is sharp here, confirmed at native zoom).
# Transposed calibration.
TRUE_WALES_PER_INCH_09 = 4.59    # re-counted from the photo against its own tape (truth audit #678)
TRUE_COURSES_PER_INCH_09 = 6.85  # re-counted from the photo against its own tape (truth audit #678)
# Pinned ROI (see FOURTH PASS above) -- image is 1288x1079.
ROI_09 = (374, 270, 539, 539)
