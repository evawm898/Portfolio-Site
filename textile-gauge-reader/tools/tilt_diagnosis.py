"""
Tilt diagnosis (README "Tilted photos: the tilt rows, and why the de-tilt reach was not extended").
A diagnostic, not a test: it reproduces the two measurements that decided that PR.

  python tools/tilt_diagnosis.py estimators   # every proposed area of every fixture at 0, 90 and +/-5..20 degrees:
                                              # the shipped search, the shipped objective widened (a hill climb
                                              # past the +/-6 window), theta_bar, and the windowed-spectrum estimate
  python tools/tilt_diagnosis.py oracle MODE  # the sweep's tilt rows with the TRUE angle injected:
                                              #   seed  - the shipped correction (seed + leg-slant field only)
                                              #   area  - every area counter-rotated, cropped, analysed whole
                                              #   photo - the photo counter-rotated before upload (proposer included)

  python tools/tilt_diagnosis.py photo        # the WHOLE-PHOTO fabric-masked estimate (analysis.gauge_analysis.
                                              # estimate_photo_tilt, what /propose-rois straightens by) on every
                                              # fixture at 0, 90 and +/-5..20 degrees, on the stretched row and with
                                              # the stitch cell made square: the plain-sum estimate, the shipped
                                              # (pair) estimate, and the pair's two lines
  python tools/tilt_diagnosis.py nonknit      # the same estimate on the sweep's non-knit images
  python tools/tilt_diagnosis.py knit02       # knit_02's per-area false tilt, taken apart: whole area, yarn above
                                              # the tape, blue yarn, the mint stripe, the tape; then the whole
                                              # photo with and without the tape
  python tools/tilt_diagnosis.py injected     # the tilt rows through the SHIPPED straightening with the true angle
                                              # in place of the estimate (what the estimate's own error costs)

Angles follow the sweep: a tilt row is rotated by +deg (cv2, anticlockwise on screen) so the de-tilt is -deg.
Nothing here changes the analyzer; the oracles monkeypatch it in-process.
"""
from __future__ import annotations

import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, ".."))
sys.path.insert(0, os.path.join(HERE, "..", "tests"))

import cv2  # noqa: E402
import numpy as np  # noqa: E402
from scipy.ndimage import map_coordinates  # noqa: E402

import analysis.gauge_analysis as G  # noqa: E402

ANGLES = (0, 90, -5, 5, -10, 10, -15, 15, -20, 20)


def rotate(gray: np.ndarray, deg: float) -> np.ndarray:
    """The shipped de-tilt's own rotation (same size, reflected border)."""
    h, w = gray.shape[:2]
    if abs(deg) < 1e-9:
        return gray
    m = cv2.getRotationMatrix2D((w / 2.0, h / 2.0), deg, 1.0)
    return cv2.warpAffine(gray, m, (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT101)


def shipped_strength(gray: np.ndarray) -> float:
    """_normalize_rotation's objective (orientation-independent: gx along x plus gy along y)."""
    _, gx, gy = G._enhance_texture(gray)
    return (G._autocorrelation_spacing(G._project(gx, axis=0))[1]
            + G._autocorrelation_spacing(G._project(gy, axis=1))[1])


def climb(gray: np.ndarray, cap: float = 42.0) -> float:
    """The shipped window, re-centred on its own edge while the best angle sits on that edge (the widened search)."""
    lim, step = G.ROTATION_SEARCH_DEG, G.ROTATION_STEP_DEG
    cache = {}

    def s(a):
        a = round(a, 6)
        if a not in cache:
            cache[a] = shipped_strength(rotate(gray, a))
        return cache[a]

    centre, best, bs = 0.0, 0.0, s(0.0)
    while True:
        k = -lim
        while k <= lim + 1e-6:
            a = centre + k
            if abs(a) <= cap + 1e-6 and abs(a - best) > 1e-6 and s(a) > bs:
                bs, best = s(a), a
            k += step
        if abs(abs(best - centre) - lim) < 1e-6 and abs(best) < cap - 1e-6:
            centre = best
            continue
        return best


def theta_bar_offset(gray: np.ndarray) -> float:
    """theta_bar (the leg-slant field's mean orientation), as an offset from the nearest image axis, in degrees."""
    _, gx, gy = G._enhance_texture(gray)
    two = math.atan2(float((2 * gx * gy).sum()), float((gx * gx - gy * gy).sum()))
    return (math.degrees(two) / 2.0 + 45.0) % 90.0 - 45.0


def spectral_detilt(gray: np.ndarray, reach: float = 27.0, step: float = 0.25) -> float:
    """De-tilt angle from the circularly windowed power spectrum: the rotation at which the two orthogonal lines
    through the origin carry the most power (projection-slice: the same as projecting along both axes)."""
    norm, _, _ = G._enhance_texture(gray)
    h, w = gray.shape
    n = min(h, w)
    y0, x0 = (h - n) // 2, (w - n) // 2
    yy, xx = np.mgrid[0:n, 0:n]
    r = np.hypot(yy - (n - 1) / 2, xx - (n - 1) / 2) / (n / 2)
    win = np.where(r < 1, 0.5 * (1 + np.cos(np.pi * np.clip(r, 0, 1))), 0.0)
    a = norm[y0:y0 + n, x0:x0 + n].astype(np.float64)
    a = (a - a[win > 0].mean()) * win
    p = np.abs(np.fft.fftshift(np.fft.fft2(a))) ** 2
    c, ks = n // 2, np.arange(2, n // 2 - 1, 0.5)
    best, bv = 0.0, -1.0
    for ang in np.arange(-reach, reach + 1e-9, step):
        v = 0.0
        for th in (math.radians(ang), math.radians(ang) + math.pi / 2):
            ux, uy = math.cos(th), -math.sin(th)
            xs = np.concatenate([c + ks * ux, c - ks * ux])
            ys = np.concatenate([c + ks * uy, c - ks * uy])
            v += float(map_coordinates(p, [ys, xs], order=1).sum())
        if v > bv:
            bv, best = v, float(ang)
    return -best


def areas_at(name: str, deg: int):
    import bad_input_sweep as b
    made = b.make_input(name, "base" if deg == 0 else "rot90_correct" if deg == 90 else b.tilt_name(deg))
    ppm = made.typed["wale"] / 25.4
    out = []
    for r in G.propose_measurement_rois(made.img, ppm).rois:
        roi = (r.x, r.y, r.width, r.height)
        wk = G._working_area(made.img, roi, ppm)
        crop = wk[0] if wk is not None else made.img[r.y:r.y + r.height, r.x:r.x + r.width]
        out.append(cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY))
    return out


def estimators() -> None:
    import app_path_scorecard as ap
    print("fixture       tilt area  truth  shipped  widened  theta_bar  spectral")
    for fx in ap.FIXTURES:
        for deg in ANGLES:
            truth = 0.0 if deg in (0, 90) else -float(deg)
            for i, g in enumerate(areas_at(fx.name, deg)):
                shipped, _ = G._normalize_rotation(g, "horizontal", "vertical")
                print(f"{fx.name:13s} {deg:+4d} {i:4d} {truth:+6.1f} {shipped:+8.1f} {climb(g):+8.1f} "
                      f"{theta_bar_offset(g):+10.1f} {spectral_detilt(g):+9.2f}", flush=True)


def oracle(mode: str) -> None:
    import bad_input_sweep as b
    state = {"deg": None}

    def detilt_crop(img, deg):
        h, w = img.shape[:2]
        cw, ch = b.inscribed_rect(w, h, deg)
        r = rotate(img, -deg)
        return r[(h - ch) // 2:(h - ch) // 2 + ch, (w - cw) // 2:(w - cw) // 2 + cw]

    if mode == "seed":
        orig = G._normalize_rotation
        G._normalize_rotation = lambda g, wd, cd: (orig(g, wd, cd) if not state["deg"]
                                                   else (-float(state["deg"]), rotate(g, -float(state["deg"]))))
    elif mode == "area":
        ag, lv = G.analyze_gauge, G._leg_slant_variances

        def area_gauge(image_bgr, roi, **kw):
            if not state["deg"]:
                return ag(image_bgr=image_bgr, roi=roi, **kw)
            x, y, w, h = roi
            sub = detilt_crop(image_bgr[y:y + h, x:x + w], state["deg"])
            return ag(image_bgr=sub, roi=(0, 0, sub.shape[1], sub.shape[0]), **kw)
        G.analyze_gauge = area_gauge
        G._leg_slant_variances = lambda g: lv(detilt_crop(g, state["deg"]) if state["deg"] else g)
    elif mode == "photo":
        rc = b.rotate_crop
        b.rotate_crop = lambda img, deg: rc(rc(img, deg), -deg)
    else:
        raise SystemExit(f"unknown oracle mode {mode!r}")
    mk = b.make_input

    def make(name, variant):
        t = b.tilt_of(variant)
        state["deg"] = t[0] if t else None
        return mk(name, variant)
    b.make_input = make
    sw = b.build_sweep(only_inputs=tuple(i.name for i in b.INPUTS if b.tilt_of(i.name) is not None), with_nonknit=False)
    print(b.format_tilt_table(sw))
    silent = sorted(k for k, c in sw["cells"].items()
                    if k[0] == "truth" and c["cls"] == "silent" and not k[2].endswith("_detected"))
    print(f"\nsilent, orientation correct (truth): {len(silent)}")
    for k in silent:
        print(f"  {k[1]} {k[2]} {k[3]} {sw['cells'][k]['error']:+.1f}%")


def _photo_lines(img: np.ndarray, ppm: float):
    working = G._proposal_working_image(img, ppm)
    gray = cv2.cvtColor(img if working is None else working[0], cv2.COLOR_BGR2GRAY)
    h, w = gray.shape
    weight = G._fabric_mask(gray).astype(np.float64) * np.outer(np.hanning(h), np.hanning(w))
    return G._photo_tilt_lines(gray, weight)


def _square_cell(fx, img: np.ndarray):
    """The photo resampled along x so its stitch cell is square (wale pitch = course pitch): the one case where
    the two lattice diagonals ARE perpendicular to each other, i.e. the hardest case for a pair rule."""
    if not fx.true_wpi or not fx.true_cpi:
        return None
    f = fx.true_wpi / fx.true_cpi
    return cv2.resize(img, None, fx=f, fy=1.0, interpolation=cv2.INTER_CUBIC if f > 1 else cv2.INTER_AREA), f


def photo() -> None:
    """Every fixture at every angle: the plain-sum estimate (before the pair rule), the shipped estimate, and the
    pair's two lines."""
    import app_path_scorecard as ap
    import bad_input_sweep as b
    print("fixture       input         truth | plain sum | shipped  error | pair: columns-line  rows-line (skew)")
    worst, worst_untilted, n, moved = 0.0, 0.0, 0, []
    for fx in ap.FIXTURES:
        for variant in ("base", "rot90_correct", *[b.tilt_name(d) for d in ANGLES[2:]], "stretch13", "square"):
            made = b.make_input(fx.name, "base" if variant == "square" else variant)
            img, ppm = made.img, made.typed["wale"] / 25.4
            if variant == "square":
                sq = _square_cell(fx, img)
                if sq is None:
                    continue
                img, ppm = sq[0], ppm * sq[1]
            t = b.tilt_of(variant)
            truth = -float(t[0]) if t else 0.0
            angles, lines = _photo_lines(img, ppm)
            plain = -float(angles[int(np.argmax(lines[0] + lines[1]))])
            est, cols, rows = G._photo_tilt_from_lines(angles, lines)
            assert est == G.estimate_photo_tilt(img, ppm)
            skew = (cols - rows + 45.0) % 90.0 - 45.0
            if variant not in ("stretch13", "square"):
                worst, n = max(worst, abs(est - truth)), n + 1
            if not t:
                worst_untilted = max(worst_untilted, abs(est))
            if est != plain:
                moved.append(f"{fx.name} {variant}: {plain:+.2f} -> {est:+.2f}")
            fires = "  STRAIGHTENS" if G.photo_straightening_deg(est) is not None else ""
            print(f"{fx.name:13s} {variant:13s} {truth:+6.1f} | {plain:+9.2f} | {est:+7.2f} {est - truth:+6.2f} | "
                  f"{cols:+18.2f} {rows:+10.2f} ({skew:+.2f}){fires}", flush=True)
    print(f"\nworst |error| over {n} upright / rotated-90 / tilted cases: {worst:.2f} degrees; "
          f"largest |estimate| on an untilted input (stretch13 and the square cell included): {worst_untilted:.2f} degrees")
    print("moved by the pair rule: " + ("; ".join(moved) if moved else "none"))


def nonknit() -> None:
    """The sweep's non-knit images: the estimate, and whether the photo is straightened."""
    import bad_input_sweep as b
    for name in b.nonknit_names():
        data, _, _, _, _ = b.nonknit_upload(name)
        img = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
        est = G.estimate_photo_tilt(img, b.NK_PPI / 25.4)
        print(f"{name:24s} {'no fabric' if est is None else f'{est:+.2f}'}"
              f"{'  STRAIGHTENS' if G.photo_straightening_deg(est) is not None else ''}")


def knit02() -> None:
    import bad_input_sweep as b
    made = b.make_input("knit_02", "base")
    ppm = made.typed["wale"] / 25.4

    def est(gray, weight):
        return G._photo_tilt_from_lines(*G._photo_tilt_lines(gray, weight))[0]

    def hann(shape, y0, y1):
        w = np.zeros(shape)
        w[y0:y1, :] = np.outer(np.hanning(y1 - y0), np.hanning(shape[1]))
        return w

    print("per proposed area (working scale; rows split by hue: blue yarn, the mint stripe, the tape):")
    for r in G.propose_measurement_rois(made.img, ppm).rois:
        wk = G._working_area(made.img, (r.x, r.y, r.width, r.height), ppm)
        g = cv2.cvtColor(wk[0], cv2.COLOR_BGR2GRAY)
        hue = np.median(cv2.cvtColor(wk[0], cv2.COLOR_BGR2HSV)[:, :, 0], axis=1)
        rows = np.arange(g.shape[0])
        tape0 = int(rows[hue < 60].min()) if (hue < 60).any() else g.shape[0]
        mint = rows[(hue >= 60) & (hue < 105)]
        m0, m1 = (int(mint.min()), int(mint.max()) + 1) if len(mint) else (0, 0)
        parts = {"whole area": (0, g.shape[0]), "yarn above the tape": (0, tape0), "blue yarn": (0, m0),
                 "mint stripe": (m0, min(m1, tape0)), "tape": (tape0, g.shape[0])}
        print(f"  area {r.label} ({g.shape[1]} px, about {g.shape[1] / 180 * 4:.0f} wales): " + ", ".join(
            f"{k} {est(g, hann(g.shape, y0, y1)):+.2f}" for k, (y0, y1) in parts.items() if y1 - y0 > 12))
    working = G._proposal_working_image(made.img, ppm)
    small = made.img if working is None else working[0]
    g = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
    tape = cv2.dilate((cv2.cvtColor(small, cv2.COLOR_BGR2HSV)[:, :, 0] < 60).astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
    mask = G._fabric_mask(g)
    win = np.outer(np.hanning(g.shape[0]), np.hanning(g.shape[1]))
    print(f"whole photo ({g.shape[1]}x{g.shape[0]} at working scale; the proposer's fabric mask keeps {mask.mean() * 100:.0f}%, "
          f"the tape is {tape.mean() * 100:.0f}%):")
    for name, wt in (("everything", win), ("the proposer's fabric mask (shipped)", win * mask),
                     ("fabric mask minus the tape (yarn only)", win * (mask & ~tape)), ("the tape only", win * tape)):
        print(f"  {name:40s} {est(g, wt):+.2f}")


def injected() -> None:
    import backend.main as M
    import bad_input_sweep as b
    state = {"deg": None}
    M.estimate_photo_tilt = lambda image, ppm: (-float(state["deg"]) if state["deg"] else 0.0)
    mk = b.make_input

    def make(name, variant):
        t = b.tilt_of(variant)
        state["deg"] = t[0] if t else None
        return mk(name, variant)
    b.make_input = make
    sw = b.build_sweep(only_inputs=tuple(i.name for i in b.INPUTS if b.tilt_of(i.name) is not None), with_nonknit=False)
    print(b.format_tilt_table(sw))
    for mode in b.MODES:
        silent = sorted(k for k, c in sw["cells"].items() if k[0] == mode and c["cls"] == "silent")
        print(f"\nsilent ({mode}): {len(silent)}")
        for k in silent:
            print(f"  {k[1]} {k[2]} {k[3]} {sw['cells'][k]['error']:+.1f}%")


if __name__ == "__main__":
    if len(sys.argv) >= 2 and sys.argv[1] == "estimators":
        estimators()
    elif len(sys.argv) >= 2 and sys.argv[1] == "photo":
        photo()
    elif len(sys.argv) >= 2 and sys.argv[1] == "nonknit":
        nonknit()
    elif len(sys.argv) >= 2 and sys.argv[1] == "knit02":
        knit02()
    elif len(sys.argv) >= 2 and sys.argv[1] == "injected":
        injected()
    elif len(sys.argv) >= 3 and sys.argv[1] == "oracle":
        oracle(sys.argv[2])
    else:
        sys.exit(__doc__)
