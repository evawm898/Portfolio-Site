#!/usr/bin/env python3
"""Generate the home-screen icons: an "EM" monogram in Fraunces (DESIGN.md's heading face) in petrol on the
site's near-black. One-off script; the committed outputs are /icons/* and the root favicon/apple-touch files.

Needs `pip install fonttools brotli` and Playwright's Chromium (for the PNG rasterisation, render-icons.mjs).
No gradients, shadows or baked-in rounded corners (iOS rounds the corners itself); every PNG is fully opaque
(iOS paints transparency black).

  python3 tools/pwa/make-icons.py
"""
import json, os, subprocess, sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.transformPen import TransformPen

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FONT = os.path.join(ROOT, 'assets/fonts/hand/fraunces-latin-opsz-normal.woff2')
GROUND = '#060707'   # --color-ground (tokens.css)
PETROL = '#2fa3a3'   # --color-petrol

def monogram(wght, opsz=144):
    f = TTFont(FONT)
    f = instantiateVariableFont(f, {'wght': wght, 'opsz': opsz})
    gs, cmap = f.getGlyphSet(), f.getBestCmap()
    pens, x = [], 0
    names = [cmap[ord('E')], cmap[ord('M')]]
    items = []
    for n in names:
        items.append((n, x)); x += gs[n].width + 60   # +60 units (3% em) of tracking so E and M do not touch at 32 px
    # ink bounds of the pair (no kerning: E and M do not kern in Fraunces)
    bp = BoundsPen(gs)
    for n, dx in items:
        gs[n].draw(TransformPen(bp, (1, 0, 0, 1, dx, 0)))
    return gs, items, bp.bounds   # (xmin, ymin, xmax, ymax) in font units

def svg_for(size, ink_width, wght, bg=True, font_cache={}):
    key = wght
    if key not in font_cache:
        font_cache[key] = monogram(wght)
    gs, items, (x0, y0, x1, y1) = font_cache[key]
    w, h = x1 - x0, y1 - y0
    s = ink_width * size / w                       # font units -> px
    # centre the INK box on the canvas, both ways (cap-height box, no descenders in EM)
    tx = size / 2 - (x0 + w / 2) * s
    ty = size / 2 + (y0 + h / 2) * s               # y flips
    d = []
    for n, dx in items:
        pen = SVGPathPen(gs, ntos=lambda v: ('%.2f' % v).rstrip('0').rstrip('.'))
        gs[n].draw(TransformPen(pen, (s, 0, 0, -s, tx + dx * s, ty)))
        d.append(pen.getCommands())
    rect = f'<rect width="{size}" height="{size}" fill="{GROUND}"/>' if bg else ''
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}" width="{size}" height="{size}">'
            f'{rect}<path fill="{PETROL}" d="{" ".join(d)}"/></svg>\n'), (w, h)

# name, canvas, ink width as a share of the canvas, weight
# maskable: the whole mark must sit in the central 80% safe zone — a circle of radius 0.4 * size.
JOBS = [
    ('apple-touch-icon.png', 180, 0.60, 560),
    ('icon-192.png',         192, 0.60, 560),
    ('icon-512.png',         512, 0.60, 560),
    ('icon-maskable-512.png',512, 0.50, 560),
    ('favicon-32.png',        32, 0.78, 640),
]
out = os.path.join(ROOT, 'icons')
os.makedirs(out, exist_ok=True)
manifest = []
for name, size, share, wght in JOBS:
    svg, (w, h) = svg_for(size, share, wght)
    if 'maskable' in name:
        # check the safe zone: half-diagonal of the ink box <= 0.4 * size
        ink_w = share * size; ink_h = ink_w * h / w
        half_diag = ((ink_w / 2) ** 2 + (ink_h / 2) ** 2) ** 0.5
        assert half_diag <= 0.4 * size, (half_diag, 0.4 * size)
        print('maskable half-diagonal %.1f px of safe radius %.1f' % (half_diag, 0.4 * size))
    p = os.path.join(ROOT, 'tools/pwa/.build-' + name.replace('.png', '.svg'))
    open(p, 'w').write(svg)
    manifest.append({'svg': p, 'png': os.path.join(out, name), 'size': size})
# the vector favicon: the same mark at a tighter fit, 64-unit box like the one it replaces
svg, _ = svg_for(64, 0.74, 620)
open(os.path.join(out, 'favicon.svg'), 'w').write(svg)
json.dump(manifest, open(os.path.join(ROOT, 'tools/pwa/.build.json'), 'w'))
subprocess.check_call(['node', os.path.join(ROOT, 'tools/pwa/render-icons.mjs')])
for m in manifest: os.remove(m['svg'])
os.remove(os.path.join(ROOT, 'tools/pwa/.build.json'))
