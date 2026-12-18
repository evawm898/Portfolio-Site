#!/usr/bin/env python3
"""Second pass of safe-areas.py, applied once: the PHONE overrides. The first pass fixed the desktop-width rules; the
screenshots (tools/pwa/shoot.mjs) showed each page's @media phone block re-pinning the same elements to 10-12 px, which
put the Drawing/Relief toggles inside the clock's band and let the bottom sheets run into the home indicator.
Same rule as the first pass: every value resolves to what it was where the insets are 0; each edit matches once."""
import sys
T, R, B, L = ('env(safe-area-inset-%s)' % s for s in ('top', 'right', 'bottom', 'left'))
E = {}
def edit(p, a, b): E.setdefault(p, []).append((a, b))

edit('frame.css', "  .fr-stage{right:0;padding:110px 10px 48vh;}\n  .fr-viewtoggle{right:10px;top:10px;}\n  .fr-panel{top:auto;height:46vh;left:10px;right:10px;width:auto;bottom:10px;}",
     "  .fr-stage{right:0;padding:calc(110px + %s) calc(10px + %s) calc(48vh + %s) calc(10px + %s);}\n  .fr-viewtoggle{right:calc(10px + %s);top:calc(10px + %s);}\n  .fr-panel{top:auto;height:46vh;left:calc(10px + %s);right:calc(10px + %s);width:auto;bottom:calc(10px + %s);}" % (T, R, B, L, R, T, L, R, B))
edit('cage.css', "  .cg-viewtoggle{right:12px;top:12px;}\n  .cg-panel{top:auto;height:46vh;left:10px;right:10px;width:auto;bottom:10px;}",
     "  .cg-viewtoggle{right:calc(12px + %s);top:calc(12px + %s);}\n  .cg-panel{top:auto;height:46vh;left:calc(10px + %s);right:calc(10px + %s);width:auto;bottom:calc(10px + %s);}" % (R, T, L, R, B))
edit('cage.css', "  #svgStage{right:0;padding:160px 12px 50vh 12px;}", "  #svgStage{right:0;padding:calc(160px + %s) calc(12px + %s) calc(50vh + %s) calc(12px + %s);}" % (T, R, B, L))
edit('marble.css', "  .mb-stage{right:0;padding:112px 10px calc(46vh + 14px);}\n  .mb-panel{top:auto;height:46vh;left:10px;right:10px;width:auto;bottom:10px;padding:10px 12px;}",
     "  .mb-stage{right:0;padding:calc(112px + %s) calc(10px + %s) calc(46vh + 14px + %s) calc(10px + %s);}\n  .mb-panel{top:auto;height:46vh;left:calc(10px + %s);right:calc(10px + %s);width:auto;bottom:calc(10px + %s);padding:10px 12px;}" % (T, R, B, L, L, R, B))
edit('weave.css', "  .wv-stage { right: 0; bottom: calc(46vh + 10px); padding: 16px 14px 24px; }", "  .wv-stage { right: %s; bottom: calc(46vh + 10px + %s); padding: 16px 14px 24px; }" % (R, B))
edit('weave.css', "  .wv-panel { top: auto; height: 46vh; left: 10px; right: 10px; bottom: 10px; width: auto; }", "  .wv-panel { top: auto; height: 46vh; left: calc(10px + %s); right: calc(10px + %s); bottom: calc(10px + %s); width: auto; }" % (L, R, B))
edit('bug.html', "@media (max-width:1100px){ .bg-edbar{left:18px;bottom:auto;top:150px;width:300px;}", "@media (max-width:1100px){ .bg-edbar{left:calc(18px + %s);bottom:auto;top:calc(150px + %s);width:300px;}" % (L, T))
edit('bug.html', ".bg-edbar{display:none;} .bg-viewtoggle{right:12px;top:12px;}\n    .bg-panel{top:auto;height:46vh;left:10px;right:10px;width:auto;bottom:10px;}",
     ".bg-edbar{display:none;} .bg-viewtoggle{right:calc(12px + %s);top:calc(12px + %s);}\n    .bg-panel{top:auto;height:46vh;left:calc(10px + %s);right:calc(10px + %s);width:auto;bottom:calc(10px + %s);}" % (R, T, L, R, B))
edit('flower.css', "  html.fl-collapsed .fl-panel__toggle { bottom: 0; }", "  html.fl-collapsed .fl-panel__toggle { bottom: %s; }" % B)
edit('hanabi.css', "  .hb-header { margin-left: 38px; }", "  .hb-header { margin-left: calc(38px + %s); }" % L)
edit('hanabi.css', ".hb-stylebar { position: absolute; top: 26px; right: 22px;", ".hb-stylebar { position: absolute; top: calc(26px + %s); right: calc(22px + %s);" % (T, R))
# /tile and /lantern stack into a normal page under 900 px: the page itself is padded there (the fixed layout is padded by inset)
edit('tile.css', "@media (max-width:900px){\n  body{overflow:auto;}", "@media (max-width:900px){\n  body{overflow:auto;padding:%s %s %s %s;}" % (T, R, B, L))
edit('lantern.css', "@media (max-width:900px){\n  body{overflow:auto;display:flex;flex-direction:column;}", "@media (max-width:900px){\n  body{overflow:auto;display:flex;flex-direction:column;padding:%s %s %s %s;}" % (T, R, B, L))

bad = False
for p, es in E.items():
    s = open(p).read()
    for a, b in es:
        n = s.count(a)
        if n != 1: print('NO MATCH' if n == 0 else 'AMBIGUOUS', p, repr(a[:60])); bad = True
        else: s = s.replace(a, b)
    if not bad: open(p, 'w').write(s)
sys.exit(1 if bad else 0)
