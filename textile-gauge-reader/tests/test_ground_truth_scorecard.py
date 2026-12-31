"""
Ground-truth scorecard: signed % error per fixture per axis, at native
scale, against every recorded true gauge in this repo -- pinned as a
regression baseline.

What this measures. For each fixture with a recorded true wales/courses
per inch, `analyze_gauge` is run ONCE on the fixture's pinned ROI at
native resolution, the predicted per-inch figure is derived from the
fixture's own ruler calibration (px/inch, never from the detector), and
the signed error is (predicted - true) / true * 100. Positive means the
detector reads too fine (too many per inch -- the classic half-period
lock-on lands near +100%); negative means too coarse (a doubled period
lands near -50%).

Which truths, and what they are worth (provenance is not uniform):

  * real_jersey_sample.jpg -- 4.69 WPI / 6.85 CPI. The wale figure was 5.0
    until the second truth audit (#678): 19 whole columns span 4.05 in of
    the photo's own rule. The course figure was 7.2, a hand count, until
    2026-12-31. knit_sample_08.jpg is the same photograph and was recorded
    at 6.9: same photo as knit_08/jersey; course truth unified to the audit
    count, Eva's ruling (13 whole rows span 1.90 in = 6.85).
  * sarahmaker-knitting-gauge.jpg (teal) -- 3.5 WPI / 5.0 CPI. The wale
    figure was 4.0 ("hand-counted", README "A real second photo", with no
    span or method recorded) until the truth audit (#606, 2026-12-11):
    re-counted from the photo against its own ruler, 13 whole columns span
    3.69 in = 3.52 WPI, recorded as 3.5, Eva-verified (annotated count in
    docs/truth-audit/). The -11% to -13% "bias" every teal wale reading
    carried against 4.0 was the truth being wrong, not the reading. The
    5.0 CPI is still the original hand count and was not audited.
  * knit_sample_01/02/05/06/08/09 -- knit_sample_ground_truth.py: AI-
    estimated against each photo's own ruler and human-verified, NOT
    hand-counted; several axes are transposed-calibration. A step below a
    hand count, and that file says so at length. 03/04/07 are
    excluded there and therefore here.

Which ROIs. The knit samples use the ROI_XX constants pinned in
knit_sample_ground_truth.py (central square, 50% of the shorter side,
chosen by one mechanical rule and never nudged -- that file explains why
any accuracy claim MUST use exactly those). The jersey and teal fixtures
have no pinned ROI of their own, so the SAME rule (`pinned_roi`) is
applied to them; the jersey's crop touches the top of its ruler, which
the rule permits on purpose. No ROI here was chosen by looking at a
result.

The regression contract, two-sided:

  * A row whose baseline error is within 20% is a hard test: it fails if
    its ABSOLUTE error worsens by more than REGRESSION_PP (2 percentage
    points) from the pinned baseline. Improvement is free; the baseline
    is then stale and should be re-pinned in the same change so the
    ratchet keeps its teeth.
  * A row whose baseline error is beyond 20% is a STRICT xfail asserting
    the 20% bar. The moment a detector change brings it inside 20% it
    XPASSes, the strict mark fails the suite, and the mark comes off in
    that same change -- a fix shows up as a green flip, not a silent
    number moving in a log nobody reads.

Baseline pinned 2026-09-03 against main 7974ad9 (detector unchanged since
PR #109); the two course rows re-pinned the same day when the sub-repeat
test (_subrepeat_walk_score / _prefer_fundamental_seed's descent) brought
knit_05 and knit_08 course inside the bar (-51.7 -> -6.7, -47.8 -> -2.2)
with every other row byte-identical. knit_05 wale re-pinned 2026-10-01
(+103.4 -> +3.3) when the wale leg-lattice climb landed, again with every
other row byte-identical. knit_01 course re-pinned 2026-10-23 (-1.8 ->
-46.9, now a strict xfail) when #456 stopped the course loop-center pitch
overriding the seed by a harmonic -- the one pinned-crop row that moved,
every other row byte-identical; see KNOWN_BEYOND_BAR for what the crop
supports. Re-pinned 2026-12-22 for the second truth audit (#678, truths
corrected by Eva's ruling, no analyzer change): jersey wale -5.5 -> +0.7,
knit_06 wale -3.3 -> -2.9, knit_09 wale -2.9 -> -1.6, knit_09 course
+7.6 -> +8.8 (the reading is unchanged; the truth and px/in moved), and
knit_08 wale +2.0 -> -2.2 (its truth set to the jersey photo's 4.69).
Re-pinned 2026-12-31, one course truth (6.85) for the photograph jersey
and knit_08 share: jersey course -4.7 -> +0.2, knit_08 course -2.2 -> -1.4.
Run this file directly to print the current table:

    python tests/test_ground_truth_scorecard.py
"""
from __future__ import annotations

import os
import sys
from dataclasses import dataclass
from typing import Dict, Optional, Tuple

import cv2
import pytest

sys.path.insert(0, os.path.dirname(__file__))
if __name__ == "__main__":  # CLI use: make `analysis` importable from repo root
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import knit_sample_ground_truth as gt  # noqa: E402

from analysis.gauge_analysis import analyze_gauge  # noqa: E402

FIXTURES_DIR = os.path.join(os.path.dirname(__file__), "fixtures")

REGRESSION_PP = 2.0      # allowed worsening of |error| vs the pinned baseline
ACCURACY_BAR_PCT = 20.0  # rows beyond this are strict xfails until fixed

MM_PER_INCH = 25.4


@dataclass(frozen=True)
class Case:
    name: str
    filename: str
    roi: Optional[Tuple[int, int, int, int]]  # None -> pinned_roi(image dims)
    px_per_inch_wale: float
    px_per_inch_course: float
    true_wpi: Optional[float]
    true_cpi: Optional[float]
    provenance: str


CASES = [
    Case("jersey", "real_jersey_sample.jpg", None, 166.25, 166.25, 4.69, 6.85,
         "W re-counted from the photo (truth audit #678); "
         "C: same photo as knit_08; course truth unified to the audit count, Eva's ruling"),
    Case("teal", "sarahmaker-knitting-gauge.jpg", None, 272.8, 272.8, 3.5, 5.0,
         "W re-counted from the photo against its own ruler (truth audit, #606), Eva-verified; C hand-counted"),
    Case("knit_01", "knit_sample_01.jpg", gt.ROI_01, gt.PX_PER_INCH_01, gt.PX_PER_INCH_01,
         gt.TRUE_WALES_PER_INCH_01, gt.TRUE_COURSES_PER_INCH_01, "AI-estimated, human-verified"),
    Case("knit_02", "knit_sample_02.jpg", gt.ROI_02, gt.PX_PER_INCH_02, gt.PX_PER_INCH_02,
         gt.TRUE_WALES_PER_INCH_02, gt.TRUE_COURSES_PER_INCH_02,
         "re-counted from the photo against its own ruler (truth audit, #606), Eva-verified"),
    Case("knit_05", "knit_sample_05.jpg", gt.ROI_05, gt.PX_PER_INCH_05, gt.PX_PER_INCH_05,
         gt.TRUE_WALES_PER_INCH_05, gt.TRUE_COURSES_PER_INCH_05, "AI-estimated, human-verified"),
    # 06's two rulers are in different units: wale in cm, course in inches.
    Case("knit_06", "knit_sample_06.jpg", gt.ROI_06, gt.PX_PER_CM_06_WALE * MM_PER_INCH / 10.0,
         gt.PX_PER_INCH_06_COURSE, gt.TRUE_WALES_PER_INCH_06, gt.TRUE_COURSES_PER_INCH_06,
         "AI-estimated, human-verified"),
    Case("knit_08", "knit_sample_08.jpg", gt.ROI_08, gt.PX_PER_INCH_08, gt.PX_PER_INCH_08,
         gt.TRUE_WALES_PER_INCH_08, gt.TRUE_COURSES_PER_INCH_08,
         "W re-counted from the photo (truth audit #678); "
         "C: same photo as jersey; course truth unified to the audit count, Eva's ruling"),
    Case("knit_09", "knit_sample_09.jpg", gt.ROI_09, gt.PX_PER_INCH_09, gt.PX_PER_INCH_09,
         gt.TRUE_WALES_PER_INCH_09, gt.TRUE_COURSES_PER_INCH_09,
         "AI-estimated, human-verified; wale transposed calibration"),
]

# Pinned signed % error per (fixture, axis), rounded to 0.1. Exactly what
# the detector produced on 2026-09-03 -- recorded reality, not a target.
# A row missing here has no recorded truth for that axis.
BASELINE: Dict[Tuple[str, str], float] = {
    ("jersey", "wale"): 0.7,
    ("jersey", "course"): 0.2,
    ("teal", "wale"): 0.1,   # -12.4 against the old 4.0 truth (truth audit, #606)
    ("teal", "course"): 2.7,
    ("knit_01", "wale"): 4.5,
    ("knit_01", "course"): -46.9,
    ("knit_02", "wale"): 117.7,  # +120.4 against the old 4.0 WPI at 1187 px/in (truth audit, #606)
    ("knit_05", "wale"): 3.3,
    ("knit_05", "course"): -6.7,
    ("knit_06", "wale"): -2.9,
    ("knit_06", "course"): 0.4,
    ("knit_08", "wale"): -2.2,
    ("knit_08", "course"): -1.4,
    ("knit_09", "wale"): -1.6,
    ("knit_09", "course"): 8.8,
}

# Diagnosis for every row beyond the accuracy bar, so the xfail reason
# says what the number means rather than just that it is big.
KNOWN_BEYOND_BAR: Dict[Tuple[str, str], str] = {
    ("knit_01", "course"): (
        "doubled course seed, exposed by #456, future target: -46.9% confident, 110 px against the 58.4 px "
        "row pitch on the pinned ROI. The course seed is 119 px (anti-correlated at one row, -0.15 at 59 px, "
        "so the sub-repeat test cannot descend), v3 scores 119 over 59.5, the template walk at 59.5 reads 0.0; "
        "the only thing in the crop that pointed at one row was a 37.0 px loop-center pitch -- 1.45x the "
        "detector's own 25.5 px floor, 1.61x from the nearest candidate -- which the pre-#456 rule rounded to "
        "59.5 and read -1.8%. That -1.8% was the same coin that read knit_05 at +87%, landing the other way; "
        "#456 sets a pitch that matches no candidate aside, and this row now says what the crop supports"
    ),
    ("knit_02", "wale"): (
        "+118%: the pinned ROI lands on the horizontal ruler crossing this photo's midsection "
        "(knit_sample_ground_truth.py says so and keeps it on purpose), and the wale reading is a "
        "134.7px sub-feature, not the ~293px stitch pitch; the fabric is also soft-focus at pixel level"
    ),
}

# Rows that USED to be beyond the bar, kept so the fix has a name when the
# table is read later. knit_05 course (-51.7%, 98.9px vs the ~47.8px row
# pitch) and knit_08 course (-47.8%, 96.0px vs ~50.1px) were the same
# doubled-period family: the course seed's T-vs-2T descent was gated on a
# >= 0.95 near-tie that a doubled seed on real fabric never reaches (0.92
# and 0.82-0.90 measured -- alternate rows differ a little, so the exact
# 2-row repeat correlates a shade better than the 1-row one), and the
# narrow 1.6-pitch template band failed the walk at the TRUE pitch on
# knit_05 (0.0) while walking the double (0.71). Fixed by the sub-repeat
# test -- see _subrepeat_walk_score in analysis/gauge_analysis.py.
# knit_05 wale (+103.4%, 33.5px vs the ~68px stitch pitch) was the
# half-period leg-lattice lock-on: the v0.3 evidence winner was the leg
# spacing, whose own 2D template walk fails outright (0.0) while its
# double walks (0.70). Fixed by the leg-lattice climb in
# _analyze_axis_v3 (65.9px, +3.3%).


def _roi_for(case: Case, img) -> Tuple[int, int, int, int]:
    if case.roi is not None:
        return case.roi
    h, w = img.shape[:2]
    return gt.pinned_roi(w, h)


def _signed_error(px_per_inch: float, spacing_px: Optional[float], truth: Optional[float]) -> Optional[float]:
    if spacing_px is None or truth is None:
        return None
    return (px_per_inch / spacing_px - truth) / truth * 100.0


def score_all() -> Dict[Tuple[str, str], Dict[str, Optional[float]]]:
    """Run every case once; return {(fixture, axis): {spacing_px, predicted, true, error}}."""
    out: Dict[Tuple[str, str], Dict[str, Optional[float]]] = {}
    for case in CASES:
        img = cv2.imread(os.path.join(FIXTURES_DIR, case.filename))
        assert img is not None, f"{case.filename} fixture missing"
        roi = _roi_for(case, img)
        result = analyze_gauge(img, roi, "vertical")
        for axis, ppi, truth, sp in (
            ("wale", case.px_per_inch_wale, case.true_wpi, result.wale.spacing_px),
            ("course", case.px_per_inch_course, case.true_cpi, result.course.spacing_px),
        ):
            if truth is None:
                continue
            out[(case.name, axis)] = {
                "roi": roi,
                "spacing_px": sp,
                "predicted": (ppi / sp) if sp else None,
                "true": truth,
                "error": _signed_error(ppi, sp, truth),
            }
    return out


@pytest.fixture(scope="module")
def scorecard():
    return score_all()


def _params():
    params = []
    for key, baseline in BASELINE.items():
        marks = []
        if abs(baseline) > ACCURACY_BAR_PCT:
            assert key in KNOWN_BEYOND_BAR, f"{key} is beyond the bar but has no diagnosis"
            marks.append(pytest.mark.xfail(strict=True, reason=KNOWN_BEYOND_BAR[key]))
        params.append(pytest.param(key, id=f"{key[0]}-{key[1]}", marks=marks))
    return params


@pytest.mark.parametrize("key", _params())
def test_fixture_axis_against_ground_truth(scorecard, key):
    row = scorecard[key]
    err = row["error"]
    baseline = BASELINE[key]
    assert err is not None, f"{key}: detection lost (spacing None); baseline was {baseline:+.1f}%"
    if abs(baseline) > ACCURACY_BAR_PCT:
        # Strict xfail row: the assertion is the accuracy bar itself.
        assert abs(err) <= ACCURACY_BAR_PCT, (
            f"{key}: {err:+.1f}% vs true {row['true']} (predicted {row['predicted']:.2f}/in, "
            f"{row['spacing_px']}px) -- still beyond {ACCURACY_BAR_PCT:g}%"
        )
        return
    assert abs(err) <= abs(baseline) + REGRESSION_PP, (
        f"{key}: {err:+.1f}% vs pinned baseline {baseline:+.1f}% -- |error| worsened by more than "
        f"{REGRESSION_PP:g} points (predicted {row['predicted']:.2f}/in vs true {row['true']}, "
        f"{row['spacing_px']}px at roi {row['roi']})"
    )


def test_baseline_covers_every_recorded_truth(scorecard):
    """Every (fixture, axis) with a recorded truth has a pinned baseline and
    vice versa -- adding a truth to knit_sample_ground_truth.py without
    scoring it here is the silent gap this catches."""
    assert set(scorecard) == set(BASELINE), (
        f"unscored truths: {set(scorecard) - set(BASELINE)}; stale baselines: {set(BASELINE) - set(scorecard)}"
    )


def test_knit_rois_are_the_pinned_rule():
    """The ROI_XX constants must still be the literal output of pinned_roi
    on the fixture's dimensions (guards a hand-nudged ROI)."""
    for case in CASES:
        if case.roi is None:
            continue
        img = cv2.imread(os.path.join(FIXTURES_DIR, case.filename))
        h, w = img.shape[:2]
        assert case.roi == gt.pinned_roi(w, h), f"{case.name}: {case.roi} != pinned_roi -> {gt.pinned_roi(w, h)}"


def format_table(rows: Dict[Tuple[str, str], Dict[str, Optional[float]]]) -> str:
    lines = [
        "| fixture | axis | ROI (x,y,w,h) | true /in | predicted /in | spacing px | signed error | baseline | status |",
        "|---|---|---|---|---|---|---|---|---|",
    ]
    for case in CASES:
        for axis in ("wale", "course"):
            key = (case.name, axis)
            if key not in rows:
                continue
            r = rows[key]
            err = r["error"]
            base = BASELINE.get(key)
            status = "n/a" if err is None else ("xfail (>20%)" if abs(base or err) > ACCURACY_BAR_PCT else "ok")
            lines.append(
                f"| {case.name} | {axis} | {r['roi']} | {r['true']:.1f} | "
                f"{r['predicted']:.2f} | {r['spacing_px']} | {err:+.1f}% | "
                f"{base:+.1f}% | {status} |"
            )
    return "\n".join(lines)


if __name__ == "__main__":
    print(format_table(score_all()))
