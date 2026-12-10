"""
Whole-photo straightening (README "Whole-photo straightening: built, measured, and NOT merged"): the pieces
that hold whatever is ruled about the estimator.

  * the transform: `to_original` really maps a straightened-frame point onto the same fabric of the uploaded
    photo (pixel content, not arithmetic), and its inverse round-trips;
  * the line: straightening fires only beyond the per-area correction's own reach (ROTATION_SEARCH_DEG), and
    never on an upright or rotated-90 fixture;
  * the estimate: within 3 degrees on every fixture tilted +/-15;
  * the routes: /propose-rois reports the frame and each area's corners in the uploaded photo, /analyze-multi
    and /count-repeats work in the frame they are told, an out-of-range angle is refused;
  * the pair rule: a lone lattice diagonal (knit_09 stretched 1.3x, -28.25 degrees by the plain sum) does not win,
    a square stitch cell does not fool it, and the per-area correction still runs on a straightened photo.
"""
from __future__ import annotations

import json
import os
import sys

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import app_path_scorecard as ap  # noqa: E402
import bad_input_sweep as bis  # noqa: E402
from analysis import gauge_analysis as G  # noqa: E402
from backend.main import app  # noqa: E402

FIXTURE_NAMES = [f.name for f in ap.FIXTURES]


@pytest.fixture(scope="module")
def client():
    return TestClient(app)


def _estimate(name: str, variant: str) -> float:
    made = bis.make_input(name, variant)
    return G.estimate_photo_tilt(made.img, made.typed["wale"] / 25.4)


def test_to_original_lands_on_the_same_fabric():
    made = bis.make_input("knit_01", "rot15")
    st = G.straighten_photo(made.img, -15.0)
    assert st.image.shape[0] < made.img.shape[0] and st.image.shape[1] < made.img.shape[1]  # a crop: photo only
    gray_o = cv2.cvtColor(made.img, cv2.COLOR_BGR2GRAY).astype(np.float32)
    gray_s = cv2.cvtColor(st.image, cv2.COLOR_BGR2GRAY).astype(np.float32)
    ys, xs = np.mgrid[10:st.height - 10:23, 10:st.width - 10:23]
    (a, b, c), (d, e, f) = st.to_original
    mx = (a * xs + b * ys + c).astype(np.float32)
    my = (d * xs + e * ys + f).astype(np.float32)
    assert mx.min() >= 0 and my.min() >= 0 and mx.max() <= made.img.shape[1] - 1 and my.max() <= made.img.shape[0] - 1
    mapped = cv2.remap(gray_o, mx, my, cv2.INTER_CUBIC)
    here = gray_s[ys, xs]
    same_spot = float(np.abs(mapped - here).mean())
    unmapped = float(np.abs(gray_o[ys, xs] - here).mean())   # what a page that ignored the frame would point at
    assert same_spot < 3.0, same_spot
    assert unmapped > 5 * same_spot, (same_spot, unmapped)
    x, y = st.point_from_original(*st.point_to_original(123.0, 45.0))
    assert abs(x - 123.0) < 1e-6 and abs(y - 45.0) < 1e-6


def test_the_line_is_the_local_corrections_own_reach():
    assert G.photo_straightening_deg(None) is None
    assert G.photo_straightening_deg(G.ROTATION_SEARCH_DEG) is None
    assert G.photo_straightening_deg(-G.ROTATION_SEARCH_DEG) is None
    assert G.photo_straightening_deg(G.ROTATION_SEARCH_DEG + G.PHOTO_TILT_STEP_DEG) == G.ROTATION_SEARCH_DEG + G.PHOTO_TILT_STEP_DEG
    assert G.photo_straightening_deg(-20.0) == -20.0


@pytest.mark.parametrize("name", FIXTURE_NAMES)
def test_an_upright_or_rotated_90_fixture_is_never_straightened(name):
    for variant in ("base", "rot90_correct"):
        est = _estimate(name, variant)
        assert est is not None and G.photo_straightening_deg(est) is None, (name, variant, est)


@pytest.mark.parametrize("name", FIXTURE_NAMES)
def test_the_estimate_is_within_three_degrees_at_fifteen(name):
    for deg in (-15, 15):
        est = _estimate(name, bis.tilt_name(deg))
        assert abs(est - (-deg)) <= 3.0, (name, deg, est)
        assert G.photo_straightening_deg(est) == est


def test_a_lone_lattice_diagonal_does_not_win():
    """knit_09 stretched 1.3x: one diagonal of the stitch lattice carries 0.97 of the winner's power against 0.50
    on the true rows, and the plain sum of the two lines read -28.25 degrees. A diagonal has no perpendicular
    partner, so the pair rule (the product of the two lines) keeps the rows and columns."""
    made = bis.make_input("knit_09", "stretch13")
    working = G._proposal_working_image(made.img, made.typed["wale"] / 25.4)
    gray = cv2.cvtColor(working[0] if working else made.img, cv2.COLOR_BGR2GRAY)
    weight = G._fabric_mask(gray).astype(np.float64) * np.outer(np.hanning(gray.shape[0]), np.hanning(gray.shape[1]))
    angles, lines = G._photo_tilt_lines(gray, weight)
    plain_sum = -float(angles[int(np.argmax(lines[0] + lines[1]))])
    assert abs(plain_sum) > 20, plain_sum                         # the defect is still there to be rejected
    est = _estimate("knit_09", "stretch13")
    assert abs(est) <= 2.0 and G.photo_straightening_deg(est) is None, est


@pytest.mark.parametrize("name", FIXTURE_NAMES)
def test_a_stretched_or_square_celled_fixture_is_not_straightened(name):
    """Stretched 1.3x (a sweep row), and resampled so the stitch cell is exactly square -- the one geometry in
    which the two lattice diagonals ARE perpendicular to each other."""
    assert G.photo_straightening_deg(_estimate(name, "stretch13")) is None
    fx = ap.FIXTURES_BY_NAME[name]
    if fx.true_wpi and fx.true_cpi:
        made = bis.make_input(name, "base")
        f = fx.true_wpi / fx.true_cpi
        img = cv2.resize(made.img, None, fx=f, fy=1.0, interpolation=cv2.INTER_CUBIC if f > 1 else cv2.INTER_AREA)
        est = G.estimate_photo_tilt(img, made.typed["wale"] * f / 25.4)
        assert G.photo_straightening_deg(est) is None, (name, est)


def test_the_pair_rule_tolerates_exactly_the_measured_skew():
    """Two lines PHOTO_TILT_SKEW_TOL_DEG apart are one pair; the estimate lies between them."""
    angles = np.arange(-45.0, 45.0, G.PHOTO_TILT_STEP_DEG)
    lines = np.full((2, angles.size), 1.0)
    cols, rows = 2.0, 2.0 + G.PHOTO_TILT_SKEW_TOL_DEG              # trial angles (de-tilt is their negative)
    lines[0, int(np.argmin(np.abs(angles - cols)))] = 10.0
    lines[1, int(np.argmin(np.abs(angles - rows)))] = 6.0
    lines[1, int(np.argmin(np.abs(angles - 30.0)))] = 50.0          # a lone diagonal, far stronger, with no partner
    est, c, r = G._photo_tilt_from_lines(angles, lines)
    assert (c, r) == (-cols, -rows) and est in (-cols, -rows)


def test_the_local_correction_still_runs_on_a_straightened_photo(client):
    """The +/-6 degree per-area correction is not bypassed: on the jersey tilted -10 the photo is straightened
    by 8.25 (its columns sit 2 degrees off its rows) and the areas then report their own correction."""
    made = bis.make_input("jersey", "rot-10")
    cal = ap.calibration_for_scale(made.typed["wale"])
    files = lambda: {"file": (made.fn, made.data, made.ctype)}  # noqa: E731
    pb = client.post("/propose-rois", files=files(), data=cal).json()
    rois = [{"label": r["label"], "x": r["x"], "y": r["y"], "width": r["width"], "height": r["height"], "source": "auto"} for r in pb["rois"]]
    am = client.post("/analyze-multi", files=files(), data=dict(
        cal, rois_json=json.dumps(rois), orientation="vertical", structure=ap.STRUCTURE, straighten_deg=repr(pb["straighten"]["deg"]))).json()
    rotations = [m["rotation_deg"] for m in am["multi_roi"]["per_roi"]]
    assert rotations and any(abs(v) > 0 for v in rotations), rotations
    assert all(abs(v) <= G.ROTATION_SEARCH_DEG for v in rotations)


def test_a_photo_with_no_fabric_has_no_tilt():
    flat = np.full((400, 600, 3), 128, np.uint8)
    assert G.estimate_photo_tilt(flat, 180 / 25.4) is None


def test_the_routes_work_in_the_frame_they_report(client):
    made = bis.make_input("synth_jersey", "rot15")
    cal = ap.calibration_for_scale(made.typed["wale"])
    files = lambda: {"file": (made.fn, made.data, made.ctype)}  # noqa: E731
    pb = client.post("/propose-rois", files=files(), data=cal).json()
    st = pb["straighten"]
    assert st and abs(st["deg"] - (-15.0)) <= 3.0 and pb["photo_tilt_deg"] == st["deg"]
    assert st["width"] < made.img.shape[1] and st["height"] < made.img.shape[0]
    (a, b, c), (d, e, f) = st["to_original"]
    for r in pb["rois"]:
        assert r["x"] + r["width"] <= st["width"] and r["y"] + r["height"] <= st["height"]
        want = [[a * x + b * y + c, d * x + e * y + f] for x, y in
                ((r["x"], r["y"]), (r["x"] + r["width"], r["y"]), (r["x"] + r["width"], r["y"] + r["height"]), (r["x"], r["y"] + r["height"]))]
        assert np.allclose(r["corners_px"], want, atol=0.01)
        assert all(0 <= x <= made.img.shape[1] and 0 <= y <= made.img.shape[0] for x, y in r["corners_px"])
    rois = [{"label": r["label"], "x": r["x"], "y": r["y"], "width": r["width"], "height": r["height"], "source": "auto"} for r in pb["rois"]]
    form = dict(cal, rois_json=json.dumps(rois), orientation="vertical", structure=ap.STRUCTURE)
    am = client.post("/analyze-multi", files=files(), data=dict(form, straighten_deg=repr(st["deg"]))).json()
    assert am["success"] and am["straighten"]["deg"] == st["deg"] and am["straighten"]["to_original"] == st["to_original"]
    fx = ap.FIXTURES_BY_NAME["synth_jersey"]
    assert abs(am["wale"]["per_inch"] - fx.true_wpi) / fx.true_wpi < 0.05
    assert abs(am["course"]["per_inch"] - fx.true_cpi) / fx.true_cpi < 0.05
    bad = client.post("/analyze-multi", files=files(), data=dict(form, straighten_deg="60"))
    assert bad.status_code == 400
    rep = client.post("/count-repeats", files=files(), data={
        "roi_x": 0, "roi_y": 0, "roi_width": st["width"], "roi_height": st["height"],
        "anchor_start_x": 100, "anchor_start_y": 200, "anchor_end_x": 100 + made.typed["wale"] / fx.true_wpi, "anchor_end_y": 200,
        "orientation": "vertical", "axis": "wale", "pixels_per_mm": made.typed["wale"] / 25.4, "straighten_deg": repr(st["deg"]),
    }).json()
    assert rep["straighten"]["deg"] == st["deg"]


def test_an_upright_photo_is_proposed_exactly_as_before(client):
    made = bis.make_input("synth_jersey", "base")
    pb = client.post("/propose-rois", files={"file": (made.fn, made.data, made.ctype)},
                     data=ap.calibration_for_scale(made.typed["wale"])).json()
    assert pb["straighten"] is None and pb["straighten_message"] == ""
    direct = G.propose_measurement_rois(made.img, made.typed["wale"] / 25.4)
    assert [(r["x"], r["y"], r["width"], r["height"]) for r in pb["rois"]] == [(r.x, r.y, r.width, r.height) for r in direct.rois]
    for r in pb["rois"]:
        assert r["corners_px"][0] == [r["x"], r["y"]] and r["corners_px"][2] == [r["x"] + r["width"], r["y"] + r["height"]]


def test_both_page_copies_carry_the_frame_helpers():
    root = os.path.join(HERE, "..", "..", "textile-gauge-reader.js")
    dev = os.path.join(HERE, "..", "frontend", "textile-gauge-reader.js")
    for path in (root, dev):
        with open(path, encoding="utf-8") as fh:
            text = fh.read()
        for needle in ("function withFrame(", "function displayToFrame(", 'fd.append("straighten_deg", state.straighten.deg)'):
            assert needle in text, (path, needle)
