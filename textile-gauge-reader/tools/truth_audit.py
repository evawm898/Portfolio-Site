"""Truth audit for the teal and knit_02 wale ground truths (2026-12-11).

Re-measures wales/inch from each photo itself, with no call into analysis/:
ruler lines and stitch-leg valleys are read off plain brightness profiles,
every counted column is drawn, and the annotated images are written to
docs/truth-audit/.  Run:  python tools/truth_audit.py

A knit stitch is a V of two legs, so the profile has one valley per LEG gap
(V centre and between-column gap alternate); a stitch column is two valleys.
"""
import os

import cv2
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.signal import find_peaks

HERE = os.path.dirname(os.path.abspath(__file__))
FIX = os.path.join(HERE, "..", "tests", "fixtures")
OUT = os.path.join(HERE, "..", "docs", "truth-audit")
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


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    teal()
    knit_02()
