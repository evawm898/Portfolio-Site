"""Truth audit of the gauge fixtures' recorded truths (2026-12-11 and 2026-12-22).

Re-measures wales/inch from each photo itself, with no call into analysis/:
ruler lines and stitch-leg valleys are read off plain brightness profiles,
every counted column is drawn, and the annotated images are written to
docs/truth-audit/.  Run:  python tools/truth_audit.py

A knit stitch is a V of two legs, so the profile has one valley per LEG gap
(V centre and between-column gap alternate); a stitch column is two valleys.

Two parts:
  * teal() / knit_02() -- the 2026-12-11 wale re-counts (#606), unchanged.
  * audit_all()        -- 2026-12-22: every fixture with a recorded truth, both
    axes, and the px/in of every fixture with a recorded one.  It changes no
    truth.  Calibration is a least-squares fit to the photo's own ruler or tape;
    a count is one drawn mark per column (row), and the per-inch value is
    (marks - 1) / (first-to-last span in inches).  The pitch the marks are
    searched at comes from the photo's own autocorrelation, never from the
    recorded truth; the same autocorrelation pitch is printed beside each count
    as an independent cross-check.
"""
import os
import sys

import cv2
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.signal import find_peaks

HERE = os.path.dirname(os.path.abspath(__file__))
FIX = os.path.join(HERE, "..", "tests", "fixtures")
OUT = os.path.join(HERE, "..", "docs", "truth-audit")
GT_DIR = os.path.join(HERE, "..", "tests")
GRN = (0, 170, 0)
RED, YEL, WHT, BLK = (40, 40, 255), (0, 230, 255), (255, 255, 255), (0, 0, 0)


def label(img, text, org, scale=0.6, color=WHT):
    th = max(1, int(round(scale * 1.6)))
    (w, h), base = cv2.getTextSize(text, cv2.FONT_HERSHEY_SIMPLEX, scale, th)
    x, y = org
    cv2.rectangle(img, (x - 3, y - h - 4), (x + w + 3, y + base + 2), BLK, -1)
    cv2.putText(img, text, org, cv2.FONT_HERSHEY_SIMPLEX, scale, color, th, cv2.LINE_AA)


def fit_pitch(v):
    """Least-squares pitch of a list of valley positions (px per valley)."""
    return float(np.polyfit(np.arange(len(v)), v, 1)[0])


def teal():
    im = cv2.imread(os.path.join(FIX, "sarahmaker-knitting-gauge.jpg"))
    g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY).astype(float)
    # Bottom inch ruler: the long lines at 0,1,2,3,4 in (rows below the short ticks).
    p = g[1455:1475, :].mean(0)
    lines = [int(i) for i in find_peaks(-p, prominence=15)[0] if p[i] < 150]
    # keep the five inch lines (evenly spaced ~271 px)
    inch = [lines[0]]
    for x in lines[1:]:
        if x - inch[-1] > 200:
            inch.append(x)
    ppi = (inch[-1] - inch[0]) / (len(inch) - 1)
    print("teal inch lines", inch, "px/in %.1f" % ppi)
    out = im.copy()
    rows = []
    for y0, y1 in [(400, 650), (650, 900), (900, 1150), (1150, 1380), (400, 1380)]:
        prof = gaussian_filter1d(g[y0:y1, 95:1160].mean(0), 4)
        v = find_peaks(-prof, prominence=3, distance=30)[0] + 95
        pitch = 2 * fit_pitch(v)
        rows.append((y0, y1, len(v), pitch, ppi / pitch))
        print("teal band %d-%d: %d leg valleys, stitch pitch %.1f px, %.2f WPI" % (y0, y1, len(v), pitch, ppi / pitch))
        if (y0, y1) == (400, 1380):
            full = v
    # Column boundaries = every second valley of the full-height profile.
    bounds = [int(x) for x in full[0::2]]
    for x in full[1::2]:
        cv2.line(out, (int(x), 330), (int(x), 1385), YEL, 1)
    for i, x in enumerate(bounds):
        cv2.line(out, (x, 330), (x, 1385), RED, 2)
        if i < len(bounds) - 1:
            label(out, str(i + 1), ((x + bounds[i + 1]) // 2 - 8, 860), 0.8)
    for k, x in enumerate(inch):
        cv2.line(out, (x, 1385), (x, 1490), (0, 160, 0), 2)
        label(out, "%d in @ x=%d" % (k, x), (min(x + 4, 1040), 1432), 0.5, (120, 255, 120))
    n = len(bounds) - 1
    span = bounds[-1] - bounds[0]
    wpi = n / (span / ppi)
    label(out, "%d whole columns in %d px = %.2f in  ->  %.2f wales/inch (recorded truth 4.0)" % (n, span, span / ppi, wpi), (90, 300), 0.62)
    label(out, "red = column boundary, yellow = the valley inside each V; ruler %.1f px/in" % ppi, (90, 322), 0.5)
    cv2.imwrite(os.path.join(OUT, "teal_wale_count.jpg"), out[230:1500], [cv2.IMWRITE_JPEG_QUALITY, 88])
    print("teal: %d columns over %d px (%.3f in) -> %.2f WPI" % (n, span, span / ppi, wpi))
    return wpi


def knit_02():
    im = cv2.imread(os.path.join(FIX, "knit_sample_02.jpg"))
    g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY).astype(float)
    # Inch scale: eighth-inch ticks along the tape's top edge.
    p = gaussian_filter1d(g[1080:1190, :].mean(0), 3)
    ticks = find_peaks(-p, prominence=12, distance=60)[0]
    eighth = fit_pitch(ticks)
    ppi = 8 * eighth
    # cm scale: mm ticks along the tape's bottom edge.
    p = gaussian_filter1d(g[1650:1700, :].mean(0), 2)
    mm = find_peaks(-p, prominence=8, distance=25)[0]
    ppi_cm = fit_pitch(mm) * 25.4
    print("knit_02 tape: %d eighth ticks, %.1f px/eighth -> %.0f px/in; %d mm ticks -> %.0f px/in (recorded 1187)"
          % (len(ticks), eighth, ppi, len(mm), ppi_cm))
    b = im.astype(float)
    light = b[:, :, 1] - 0.6 * b[:, :, 0]          # the pale green stripe against the blue
    out = im.copy()
    res = []
    for (y0, y1), (ya, yb) in [((850, 1000), (500, 1040)), ((1900, 2100), (1790, 2400))]:
        prof = gaussian_filter1d(light[y0:y1, :].mean(0), 12)
        v = find_peaks(-prof, prominence=6, distance=120)[0]
        pitch = 2 * fit_pitch(v)
        bounds = [int(x) for x in v[0::2]]
        for x in v[1::2]:
            cv2.line(out, (int(x), ya), (int(x), yb), YEL, 3)
        for i, x in enumerate(bounds):
            cv2.line(out, (x, ya), (x, yb), RED, 6)
            if i < len(bounds) - 1:
                label(out, str(i + 1), ((x + bounds[i + 1]) // 2 - 20, (ya + yb) // 2), 2.4)
        n = len(bounds) - 1
        span = bounds[-1] - bounds[0]
        wpi = n / (span / ppi)
        res.append(wpi)
        label(out, "%d columns in %d px = %.2f in at %.0f px/in -> %.2f wales/inch (recorded 4.0 at 1187 px/in)"
              % (n, span, span / ppi, ppi, wpi), (40, ya - 30), 1.9)
        print("knit_02 rows %d-%d: %d leg valleys, stitch pitch %.1f px (lsq) ; %d columns over %d px -> %.2f WPI"
              % (y0, y1, len(v), pitch, n, span, wpi))
    for x in ticks:
        cv2.line(out, (int(x), 1040), (int(x), 1100), (0, 0, 200), 5)
    label(out, "%d eighth-inch ticks, least-squares %.1f px each = %.0f px/in; mm scale gives %.0f px/in"
          % (len(ticks), eighth, ppi, ppi_cm), (40, 1500), 1.9)
    small = cv2.resize(out, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA)
    cv2.imwrite(os.path.join(OUT, "knit_02_wale_count.jpg"), small, [cv2.IMWRITE_JPEG_QUALITY, 85])
    return ppi, res

# ---------------------------------------------------------------------------
# The 2026-12-22 audit: every fixture, both axes, px/in.
# ---------------------------------------------------------------------------

sys.path.insert(0, GT_DIR)
import knit_sample_ground_truth as gt  # noqa: E402  (constants only, no analysis)

# Recorded truths.  jersey and teal are not in knit_sample_ground_truth.py; their
# values are the ones tests/app_path_scorecard.py scores against.
# key: (file, px/in wale, px/in course, wales/in, courses/in)
RECORDED = {
    "jersey": ("real_jersey_sample.jpg", 166.25, 166.25, 5.0, 7.2),
    "teal": ("sarahmaker-knitting-gauge.jpg", 272.8, 272.8, 3.5, 5.0),
    "knit_01": ("knit_sample_01.jpg", gt.PX_PER_INCH_01, gt.PX_PER_INCH_01,
                gt.TRUE_WALES_PER_INCH_01, gt.TRUE_COURSES_PER_INCH_01),
    "knit_02": ("knit_sample_02.jpg", gt.PX_PER_INCH_02, None,
                gt.TRUE_WALES_PER_INCH_02, gt.TRUE_COURSES_PER_INCH_02),
    "knit_05": ("knit_sample_05.jpg", gt.PX_PER_INCH_05, gt.PX_PER_INCH_05,
                gt.TRUE_WALES_PER_INCH_05, gt.TRUE_COURSES_PER_INCH_05),
    "knit_06": ("knit_sample_06.jpg", gt.PX_PER_CM_06_WALE * 2.54, gt.PX_PER_INCH_06_COURSE,
                gt.TRUE_WALES_PER_INCH_06, gt.TRUE_COURSES_PER_INCH_06),
    "knit_07": ("knit_sample_07.jpg", gt.PX_PER_INCH_07, None,
                gt.TRUE_WALES_PER_INCH_07, gt.TRUE_COURSES_PER_INCH_07),
    "knit_08": ("knit_sample_08.jpg", gt.PX_PER_INCH_08, gt.PX_PER_INCH_08,
                gt.TRUE_WALES_PER_INCH_08, gt.TRUE_COURSES_PER_INCH_08),
    "knit_09": ("knit_sample_09.jpg", gt.PX_PER_INCH_09, gt.PX_PER_INCH_09,
                gt.TRUE_WALES_PER_INCH_09, gt.TRUE_COURSES_PER_INCH_09),
}

# Rulers.  "ticks": every dark tick in a strip, fitted to a regular grid.
# "lines": long lines whose rough positions were read by eye, refined to sub-pixel.
# rect is (x0, y0, x1, y1); per_in = ticks (or lines) per inch.
RULERS = {
    "jersey_h": dict(fx="jersey", kind="ticks", rect=(53, 377, 724, 391), axis="x", guess=10.4, per_in=16,
                     what="1/16 in ticks of the steel rule"),
    "teal_h": dict(fx="teal", kind="lines", rect=(0, 1455, 1200, 1475), axis="x",
                   hints=[85, 355, 625, 897, 1169], per_in=1, what="inch lines of the bottom scale"),
    "teal_v": dict(fx="teal", kind="ticks", rect=(55, 345, 80, 1415), axis="y", guess=67.5, per_in=4,
                   what="1/4 in marks of the left scale"),
    "k01_top": dict(fx="knit_01", kind="lines", rect=(0, 100, 1962, 140), axis="x",
                    hints=[291, 621, 953, 1284], per_in=1, what="inch lines, top scale"),
    "k01_bot": dict(fx="knit_01", kind="ticks", rect=(290, 1590, 1610, 1612), axis="x", guess=13.3, per_in=25.4,
                    what="mm ticks, bottom scale"),
    "k01_right": dict(fx="knit_01", kind="lines", rect=(1690, 240, 1750, 1600), axis="y",
                      hints=[569, 902, 1242, 1584], per_in=1, what="inch lines, right scale"),
    "k01_left": dict(fx="knit_01", kind="ticks", rect=(272, 240, 286, 1575), axis="y", guess=13.3, per_in=25.4,
                     prom=5, what="mm ticks, left scale"),
    "k02_h": dict(fx="knit_02", kind="ticks", rect=(0, 1080, 3925, 1190), axis="x", guess=134.0, per_in=8,
                  prom=12, what="1/8 in ticks of the tape"),
    "k05_h": dict(fx="knit_05", kind="ticks", rect=(80, 1625, 1840, 1650), axis="x", guess=20.3, per_in=16,
                  prom=6, what="1/16 in ticks, bottom rule"),
    "k05_v": dict(fx="knit_05", kind="ticks", rect=(1786, 20, 1808, 1530), axis="y", guess=20.2, per_in=16,
                  prom=6, what="1/16 in ticks, right rule"),
    "k06_h": dict(fx="knit_06", kind="lines", rect=(0, 30, 1875, 60), axis="x", bright=True,
                  hints=[120, 291, 462, 634, 805, 977, 1148, 1320, 1493, 1665], per_in=2.54,
                  what="cm lines, top scale"),
    "k06_v": dict(fx="knit_06", kind="ticks", rect=(50, 115, 90, 1312), axis="y", guess=108.0, per_in=4,
                  what="1/4 in marks, left scale"),
    "k07_h": dict(fx="knit_07", kind="lines", rect=(0, 830, 1854, 845), axis="x",
                  hints=[566, 848, 1132, 1418, 1713], per_in=1, what="inch lines of the tape"),
    "k08_h": dict(fx="knit_08", kind="ticks", rect=(110, 785, 1505, 815), axis="x", guess=21.65, per_in=16,
                  what="1/16 in ticks of the steel rule"),
    "k09_v": dict(fx="knit_09", kind="ticks", rect=(878, 30, 892, 900), axis="y", guess=10.65, per_in=16,
                  what="1/16 in ticks of the tape"),
}

# Which ruler(s) calibrate each axis.  Two rulers: their mean is used and the
# spread is reported.  One ruler on the other axis: transposed (same scale).
CALIB = {
    "jersey": {"wale": ["jersey_h"], "course": ["jersey_h"]},
    "teal": {"wale": ["teal_h"], "course": ["teal_v"]},
    "knit_01": {"wale": ["k01_top", "k01_bot"], "course": ["k01_right", "k01_left"]},
    "knit_02": {"wale": ["k02_h"], "course": ["k02_h"]},
    "knit_05": {"wale": ["k05_h"], "course": ["k05_v"]},
    "knit_06": {"wale": ["k06_h"], "course": ["k06_v"]},
    "knit_07": {"wale": ["k07_h"], "course": ["k07_h"]},
    "knit_08": {"wale": ["k08_h"], "course": ["k08_h"]},
    "knit_09": {"wale": ["k09_v"], "course": ["k09_v"]},
}

# Count regions: (rect, rough pitch px used only to start the autocorrelation).
# teal wales are #606's teal() above; here they are not counted again.
WALE_REGION = {
    "jersey": ((0, 20, 724, 360), 35),
    "knit_01": ((295, 945, 1615, 1560), 85),   # below the red embroidered row
    "knit_05": ((170, 700, 1560, 1000), 67),   # columns fan out above and below this band
    "knit_06": ((100, 130, 1825, 1305), 125),
    "knit_08": ((0, 40, 1508, 750), 74),
    "knit_09": ((130, 400, 862, 680), 37),     # columns lean ~2 deg; a short band
}
COURSE_REGION = {
    "jersey": ((0, 15, 724, 366), 24, 35),
    "teal": ((95, 345, 1155, 1410), 53, 78),
    "knit_01": ((300, 940, 1610, 1565), 59, 85),
    "knit_05": ((250, 260, 1450, 1200), 49, 67),
    "knit_06": ((100, 130, 1825, 1305), 85, 125),
    "knit_08": ((0, 30, 1508, 765), 50, 74),
    "knit_09": ((130, 110, 862, 975), 25, 37),
}


def load(fx):
    im = cv2.imread(os.path.join(FIX, RECORDED[fx][0]))
    return im, cv2.cvtColor(im, cv2.COLOR_BGR2GRAY).astype(float)


def profile(g, rect, axis):
    x0, y0, x1, y1 = rect
    r = g[y0:y1, x0:x1]
    return r.mean(0) if axis == "x" else r.mean(1)


def subpixel(p, i):
    d = 0.5 * (p[i - 1] - p[i + 1]) / (p[i - 1] - 2 * p[i] + p[i + 1] + 1e-12)
    return i + float(np.clip(d, -0.5, 0.5))


def calibrate(name):
    """px/in from one ruler strip: (ppi, tick positions, their grid indices)."""
    r = RULERS[name]
    _, g = load(r["fx"])
    off = r["rect"][0] if r["axis"] == "x" else r["rect"][1]
    if r["kind"] == "lines":
        p = profile(g, r["rect"], r["axis"])
        p = -p if r.get("bright") else p
        pos = []
        for h in r["hints"]:
            a = int(h - off - 12)
            i = a + int(np.argmin(p[a:a + 25]))
            pos.append(subpixel(p, i) + off)
        pos = np.array(pos)
        k = np.arange(len(pos))
    else:
        guess = r["guess"]
        p = gaussian_filter1d(profile(g, r["rect"], r["axis"]), max(1.0, guess * 0.05))
        pk = find_peaks(-p, prominence=r.get("prom", 8), distance=guess * 0.65)[0]
        pos = np.array([subpixel(p, i) for i in pk]) + off
        pitch, keep = guess, np.ones(len(pos), bool)
        for _ in range(6):
            k = np.round((pos - pos[keep][0]) / pitch)
            pitch, b = np.polyfit(k[keep], pos[keep], 1)
            k = np.round((pos - b) / pitch)
            keep = np.abs(pos - (pitch * k + b)) < 0.2 * pitch
        pos, k = pos[keep], k[keep]
        k = k - k[0]
    pitch = float(np.polyfit(k, pos, 1)[0])
    return pitch * r["per_in"], pos, k


def sheared(g, rect, axis, deg):
    """Undo a lean of `deg`: axis 'x' for columns that lean, 'y' for rows that slope."""
    x0, y0, x1, y1 = rect
    t = np.tan(np.radians(deg))
    if axis == "x":
        m = np.float32([[1, t, -t * (y0 + y1) / 2], [0, 1, 0]])
    else:
        m = np.float32([[1, 0, 0], [t, 1, -t * (x0 + x1) / 2]])
    return cv2.warpAffine(g, m, (g.shape[1], g.shape[0]), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP,
                          borderMode=cv2.BORDER_REPLICATE)


def bandpass(p, pitch, lo=0.16, hi=0.6):
    return gaussian_filter1d(p, pitch * lo) - gaussian_filter1d(p, pitch * hi)


def lean(g, rect, axis, pitch):
    """The lean (degrees) that makes the columns (rows) sharpest in the profile."""
    return max(np.round(np.arange(-4.0, 4.01, 0.1), 1),
               key=lambda d: np.var(bandpass(profile(sheared(g, rect, axis, d), rect, axis), pitch)))


def marks(g, rect, axis, pitch, dist=0.65):
    p = -bandpass(profile(g, rect, axis), pitch)
    pk = find_peaks(p, distance=pitch * dist)[0]
    off = rect[0] if axis == "x" else rect[1]
    return [(subpixel(p, i) if 0 < i < len(p) - 1 else float(i)) + off for i in pk]


def acorr_pitch(g, rects, axis, guess, lags):
    """Pitch from the lags-th autocorrelation peak, averaged over strips."""
    acc = None
    for r in rects:
        p = profile(g, r, axis)
        p = gaussian_filter1d(p - gaussian_filter1d(p, guess * 0.8), guess * 0.06)
        n = len(p)
        f = np.fft.rfft(p, 2 * n)
        a = np.fft.irfft(f * np.conj(f))[:n] / np.arange(n, 0, -1)
        acc = a if acc is None else acc + a
    lo, hi = int(lags * guess - guess * 0.3), int(lags * guess + guess * 0.3)
    i = lo + int(np.argmax(acc[lo:hi]))
    return subpixel(acc, i) / lags


def count_wales(fx):
    rect, guess = WALE_REGION[fx]
    _, g = load(fx)
    deg = lean(g, rect, "x", guess)
    gs = sheared(g, rect, "x", deg)
    x0, y0, x1, y1 = rect
    h = (y1 - y0) // 5
    ac = acorr_pitch(gs, [(x0, y0 + i * h, x1, y0 + (i + 1) * h) for i in range(5)], "x", guess, 3)
    return dict(marks=marks(gs, rect, "x", ac), deg=deg, rect=rect, acorr=ac)


def count_courses(fx):
    """Rows are counted on one half-column strip.  Every strip is tried; the one
    drawn is the most evenly spaced among those spanning >= 90% of the longest
    whose own pitch is within 1% of the autocorrelation pitch."""
    rect, guess, col_w = COURSE_REGION[fx]
    _, g = load(fx)
    deg_w = lean(g, rect, "x", col_w)
    columns = marks(sheared(g, rect, "x", deg_w), rect, "x", col_w)
    slope = lean(g, rect, "y", guess)
    gs = sheared(g, rect, "y", slope)
    x0, y0, x1, y1 = rect
    w = col_w // 4
    ac = acorr_pitch(gs, [(a, y0, a + w, y1) for a in range(x0, x1 - w, w)], "y", guess, 4)
    strips = []
    for i in range(len(columns) - 1):
        for f0, f1 in [(0, 0.5), (0.5, 1), (0, 1), (0.25, 0.75)]:
            a = int(columns[i] + (columns[i + 1] - columns[i]) * f0) + 1
            b = int(columns[i] + (columns[i + 1] - columns[i]) * f1) - 1
            if a < 0 or b >= g.shape[1]:
                continue
            m = marks(gs, (a, y0, b, y1), "y", ac, dist=0.7)
            if len(m) < 4:
                continue
            d = np.diff(m)
            strips.append(dict(marks=m, rect=(a, y0, b, y1), std=float(np.std(d) / np.mean(d))))
    longest = max(s["marks"][-1] - s["marks"][0] for s in strips)
    ok = [s for s in strips
          if s["marks"][-1] - s["marks"][0] >= 0.9 * longest
          and abs((s["marks"][-1] - s["marks"][0]) / (len(s["marks"]) - 1) / ac - 1) <= 0.01]
    best = min(ok, key=lambda s: s["std"])
    agree = sum(abs((s["marks"][-1] - s["marks"][0]) / (len(s["marks"]) - 1) / ac - 1) <= 0.03 for s in strips)
    best.update(deg=slope, acorr=ac, strips=len(strips), agree=agree)
    return best


def text(img, s, org, scale, color=WHT):
    """label() with a thinner box, for small mark numbers."""
    cv2.putText(img, s, org, cv2.FONT_HERSHEY_SIMPLEX, scale, BLK, 3, cv2.LINE_AA)
    cv2.putText(img, s, org, cv2.FONT_HERSHEY_SIMPLEX, scale, color, 1, cv2.LINE_AA)


def draw_ruler(img, name, pos, k, s):
    """The ruler points used, in green, on an image scaled by s."""
    r = RULERS[name]
    x0, y0, x1, y1 = r["rect"]
    mm = r["per_in"] == 25.4
    unit = 10 if mm else r["per_in"]          # ticks per labelled unit: cm on a mm scale, else inches
    every = 1 if len(pos) <= 12 else int(round(unit))
    for p, n in zip(pos, k):
        major = len(pos) <= 12 or int(n) % every == 0
        ext = 10 if major else 0
        if r["axis"] == "x":
            a, b = (int(p * s), int(y0 * s) - ext), (int(p * s), int(y1 * s) + ext)
            at = (a[0] + 3, b[1] + 14)
        else:
            a, b = (int(x0 * s) - ext, int(p * s)), (int(x1 * s) + ext, int(p * s))
            at = (b[0] + 4, a[1] + 5)
        cv2.line(img, a, b, GRN, 2 if major else 1, cv2.LINE_AA)
        if major:
            label_no = n if len(pos) <= 12 else n / unit
            text(img, "%d%s" % (round(float(label_no)), " cm" if mm and len(pos) > 12 else ""), at, 0.45, (120, 255, 120))


def draw_marks(img, rect, axis, ms, deg, s, thick, txt):
    x0, y0, x1, y1 = rect
    t = np.tan(np.radians(deg))
    for i, v in enumerate(ms):
        if axis == "x":
            c = (y0 + y1) / 2
            a, b = (v + t * (y0 - c), y0), (v + t * (y1 - c), y1)
            at = (int(a[0] * s) - 6, int(a[1] * s) - 4 - (i % 2) * 16)
        else:
            c = (x0 + x1) / 2
            a, b = (x0, v + t * (x0 - c)), (x1, v + t * (x1 - c))
            at = (int(b[0] * s) + 4 + (i % 2) * 24, int(b[1] * s) + 5)
        cv2.line(img, (int(a[0] * s), int(a[1] * s)), (int(b[0] * s), int(b[1] * s)), RED, thick, cv2.LINE_AA)
        text(img, str(i), at, txt, YEL)


def with_header(img, lines):
    w = max(img.shape[1], max(cv2.getTextSize(t, cv2.FONT_HERSHEY_SIMPLEX, 0.62, 1)[0][0] for t in lines) + 24)
    head = np.zeros((28 * len(lines) + 14, w, 3), np.uint8)
    for i, t in enumerate(lines):
        cv2.putText(head, t, (10, 28 + 28 * i), cv2.FONT_HERSHEY_SIMPLEX, 0.62, WHT if i == 0 else YEL, 1, cv2.LINE_AA)
    body = np.zeros((img.shape[0], w, 3), np.uint8)
    body[:, :img.shape[1]] = img
    return np.vstack([head, body])


def axis_ppi(fx, axis):
    cals = [(n,) + calibrate(n) for n in CALIB[fx][axis]]
    vals = [c[1] for c in cals]
    return float(np.mean(vals)), cals


def calib_line(cals, ppi):
    bits = []
    for name, v, pos, k in cals:
        r = RULERS[name]
        bits.append("%s: %d points over %.0f px = %.1f" % (r["what"], len(pos), pos[-1] - pos[0], v))
    return "ruler (green) -> %.1f px/in   [%s]" % (ppi, "; ".join(bits))


def verdict(recorded, measured):
    d = 100 * (measured / recorded - 1)
    return d, "AGREES" if abs(d) <= 5.0 else "DISPUTED"


def audit_axis(fx, axis):
    """Count, draw, save one annotated image; return the table row."""
    _, ppi_w, ppi_c, wpi, cpi = RECORDED[fx]
    rec, rec_ppi = (wpi, ppi_w) if axis == "wale" else (cpi, ppi_c)
    ppi, cals = axis_ppi(fx, axis)
    res = count_wales(fx) if axis == "wale" else count_courses(fx)
    ms = res["marks"]
    n, span = len(ms) - 1, ms[-1] - ms[0]
    per_in = n / (span / ppi)
    lsq = ppi / fit_pitch(ms)
    ac = ppi / res["acorr"]
    diff, v = verdict(rec, per_in)
    im, _ = load(fx)
    unit = "wales" if axis == "wale" else "courses"
    head = [
        "%s %s: %d whole %s in %.0f px = %.3f in at %.1f px/in -> %.2f %s/inch   (recorded %g: %+.1f%%, %s)"
        % (fx, axis, n, "columns" if axis == "wale" else "rows", span, span / ppi, ppi, per_in, unit, rec, diff, v),
        "cross-checks: least-squares pitch of the marks -> %.2f; autocorrelation of the photo -> %.2f %s/inch"
        % (lsq, ac, unit),
        calib_line(cals, ppi) + "   (recorded px/in %g: ruler differs %+.1f%%)" % (rec_ppi, 100 * (ppi / rec_ppi - 1)),
    ]
    if axis == "wale":
        head.append("red lines: the same point in every stitch column, numbered from 0; count the GAPS between lines. "
                    "Columns lean %+.1f deg." % res["deg"])
        s = 1500.0 / im.shape[1]
        out = cv2.resize(im, None, fx=s, fy=s, interpolation=cv2.INTER_CUBIC if s > 1 else cv2.INTER_AREA)
        draw_marks(out, res["rect"], "x", ms, res["deg"], s, 2, 0.55)
        for name, _, pos, k in cals:
            draw_ruler(out, name, pos, k, s)
    else:
        head.append("right: one column strip, zoomed; each gap between red marks is one row (one V). "
                    "%d of %d strips tried land within 3%% of the autocorrelation pitch." % (res["agree"], res["strips"]))
        s = 900.0 / im.shape[1]
        left = cv2.resize(im, None, fx=s, fy=s, interpolation=cv2.INTER_CUBIC if s > 1 else cv2.INTER_AREA)
        x0, y0, x1, y1 = res["rect"]
        half = int(COURSE_REGION[fx][2] * 1.3)
        ca, cb = max((x0 + x1) // 2 - half, 0), min((x0 + x1) // 2 + half, im.shape[1])
        top, bot = max(int(ms[0] - 1.2 * res["acorr"]), 0), min(int(ms[-1] + 1.2 * res["acorr"]), im.shape[0])
        z = min(1500.0 / (bot - top), 9.0)
        strip = cv2.resize(im[top:bot, ca:cb], None, fx=z, fy=z, interpolation=cv2.INTER_CUBIC)
        draw_marks(strip, (x0 - ca, y0 - top, x1 - ca, y1 - top), "y", [m - top for m in ms], res["deg"], z, 2, 0.6)
        cv2.rectangle(left, (int(ca * s), int(top * s)), (int(cb * s), int(bot * s)), RED, 2)
        for name, _, pos, k in cals:
            draw_ruler(left, name, pos, k, s)
        h = max(left.shape[0], strip.shape[0])
        out = np.zeros((h, left.shape[1] + 12 + strip.shape[1], 3), np.uint8)
        out[:left.shape[0], :left.shape[1]] = left
        out[:strip.shape[0], left.shape[1] + 12:] = strip
    name = "%s_%s_count.jpg" % (fx, axis)
    cv2.imwrite(os.path.join(OUT, name), with_header(out, head), [cv2.IMWRITE_JPEG_QUALITY, 86])
    return dict(fx=fx, axis=axis, recorded=rec, measured=per_in, diff=diff, verdict=v, n=n, span=span,
                lsq=lsq, acorr=ac, rec_ppi=rec_ppi, ppi=ppi, image=name)


def audit_ruler_only(fx):
    """A fixture with a recorded px/in but no truth to count: the ruler alone."""
    rec_ppi = RECORDED[fx][1]
    ppi, cals = axis_ppi(fx, "wale")
    im, _ = load(fx)
    pos = cals[0][2]
    gaps = np.diff(pos)
    diff, v = verdict(rec_ppi, ppi)
    s = 1500.0 / im.shape[1]
    out = cv2.resize(im, None, fx=s, fy=s, interpolation=cv2.INTER_CUBIC if s > 1 else cv2.INTER_AREA)
    for name, _, p, k in cals:
        draw_ruler(out, name, p, k, s)
    head = ["%s px/in: ruler -> %.0f px/in   (recorded %g: %+.1f%%, %s)" % (fx, ppi, rec_ppi, diff, v),
            calib_line(cals, ppi),
            "inch gaps %s px. No wales or courses truth is recorded for this photo." %
            ", ".join("%.0f" % x for x in gaps)]
    name = "%s_ppi.jpg" % fx
    cv2.imwrite(os.path.join(OUT, name), with_header(out, head), [cv2.IMWRITE_JPEG_QUALITY, 86])
    print("%s px/in %.1f (recorded %g, %+.1f%%, %s), inch gaps %s"
          % (fx, ppi, rec_ppi, diff, v, ", ".join("%.0f" % x for x in gaps)))


def duplicates():
    """Which fixtures are the same photograph, by feature matching."""
    sift = cv2.SIFT_create(nfeatures=6000)
    names = list(RECORDED)
    feats = {n: sift.detectAndCompute(cv2.imread(os.path.join(FIX, RECORDED[n][0]), 0), None) for n in names}
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            (ka, da), (kb, db) = feats[a], feats[b]
            m = [p[0] for p in cv2.BFMatcher().knnMatch(da, db, k=2) if p[0].distance < 0.75 * p[1].distance]
            if len(m) < 30:
                continue
            src = np.float32([ka[x.queryIdx].pt for x in m])
            dst = np.float32([kb[x.trainIdx].pt for x in m])
            cv2.setRNGSeed(0)
            t, inl = cv2.estimateAffinePartial2D(src, dst, ransacReprojThreshold=3)
            if t is None or inl.sum() < 0.8 * len(m):
                continue
            print("same photograph: %s -> %s, scale %.4f, rotation %.3f deg, %d of %d matches"
                  % (a, b, np.hypot(t[0, 0], t[1, 0]), np.degrees(np.arctan2(t[1, 0], t[0, 0])),
                     int(inl.sum()), len(m)))


def audit_all():
    duplicates()
    for name in RULERS:
        v, pos, _ = calibrate(name)
        print("ruler %-9s %7.1f px/in  (%d points, %.0f px)" % (name, v, len(pos), pos[-1] - pos[0]))
    for fx in RECORDED:
        for axis, regions in (("wale", WALE_REGION), ("course", COURSE_REGION)):
            if fx not in regions:
                continue
            r = audit_axis(fx, axis)
            print("%-8s %-6s recorded %g  measured %.2f (%+.1f%%) %s | %d in %.0f px | lsq %.2f acorr %.2f | "
                  "px/in %.1f vs %g" % (r["fx"], r["axis"], r["recorded"], r["measured"], r["diff"], r["verdict"],
                                        r["n"], r["span"], r["lsq"], r["acorr"], r["ppi"], r["rec_ppi"]))
    audit_ruler_only("knit_07")


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    teal()
    knit_02()
    audit_all()
