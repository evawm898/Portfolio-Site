#!/usr/bin/env python3
"""One-off: outline the "EM" monogram from the site's own Fraunces (assets/fonts/hand) into SVG path data.

    pip install --target <dir> fonttools brotli
    PYTHONPATH=<dir> python3 tools/pwa/monogram-path.py > tools/pwa/monogram.json

The output (tools/pwa/monogram.json) is committed; tools/pwa/make-icons.mjs reads it, so icons need no font at render
time and favicon.svg is real outlines rather than text that falls back to whatever the browser has.
"""
import json, os, sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.transformPen import TransformPen

SRC = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'fonts', 'hand', 'fraunces-latin-opsz-normal.woff2')
font = TTFont(SRC)
axes = {a.axisTag: (a.minValue, a.defaultValue, a.maxValue) for a in font['fvar'].axes}
want = {'wght': 500, 'opsz': 144, 'SOFT': 0, 'WONK': 0}   # display optical size, medium weight
loc = {k: min(max(v, axes[k][0]), axes[k][2]) for k, v in want.items() if k in axes}
font = instantiateVariableFont(font, loc)
gs = font.getGlyphSet(); cmap = font.getBestCmap()
upm = font['head'].unitsPerEm
adv = 0; paths = []
tracking = 0.0   # em; none: the serifs of E and M already sit close
for ch in 'EM':
    g = cmap[ord(ch)]
    pen = SVGPathPen(gs, ntos=lambda v: ('%.2f' % v).rstrip('0').rstrip('.'))
    # font units are y-up; flip into SVG's y-down inside the pen, offset by the running advance
    tp = TransformPen(pen, (1, 0, 0, -1, adv, 0))
    gs[g].draw(tp)
    paths.append(pen.getCommands())
    adv += gs[g].width + tracking * upm
d = ' '.join(paths)
# ink bounds of the whole run
bp = BoundsPen(gs); adv = 0
for ch in 'EM':
    g = cmap[ord(ch)]
    gs[g].draw(TransformPen(bp, (1, 0, 0, -1, adv, 0)))
    adv += gs[g].width + tracking * upm
x0, y0, x1, y1 = bp.bounds
json.dump({'font': 'Fraunces', 'axes': loc, 'upm': upm, 'd': d, 'bounds': [x0, y0, x1, y1]}, sys.stdout)
print()
