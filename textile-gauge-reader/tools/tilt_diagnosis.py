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


if __name__ == "__main__":
    if len(sys.argv) >= 2 and sys.argv[1] == "estimators":
        estimators()
    elif len(sys.argv) >= 3 and sys.argv[1] == "oracle":
        oracle(sys.argv[2])
    else:
        sys.exit(__doc__)
