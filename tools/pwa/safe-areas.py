#!/usr/bin/env python3
"""One-off, applied once (kept so the diff is reviewable and a fresh session can see exactly what was changed).

Adds env(safe-area-inset-*) to every fixed / sticky piece of chrome on the deployed pages, so that in the installed
app (status bar translucent, viewport-fit=cover) nothing sits under the clock or the home indicator. The insets are 0
on a desktop browser, so every rewritten value resolves to the number it had: additive `calc(18px + env(...))`, or
`env(...)` where the old value was 0. Every replacement must match exactly once or the script stops.
"""
import re, sys
T, R, B, L = ('env(safe-area-inset-%s)' % s for s in ('top', 'right', 'bottom', 'left'))
EDITS = {}
def edit(path, old, new):
    EDITS.setdefault(path, []).append((old, new))

# ---- flow pages (styles.css): the whole page is padded, a scrim keeps scrolled text from running under the clock
edit('styles.css', """  -webkit-font-smoothing: antialiased;
}
""", """  -webkit-font-smoothing: antialiased;
}

/* Home-screen app: with the status bar translucent and viewport-fit=cover the page runs under the clock, the home
   indicator and (landscape) the notch. The insets are 0 in an ordinary browser tab, so none of this moves a pixel
   there. The scrim is a ground-coloured strip behind the status bar, so scrolled text never shows through the clock. */
body { padding: %s %s %s %s; }
body::before {
  content: ""; position: fixed; top: 0; left: 0; right: 0; height: %s;
  background: var(--black); z-index: 900; pointer-events: none;
}
""" % (T, R, B, L, T))
edit('styles.css', "  right: 6vw;\n  bottom: 2rem;\n  z-index: 20;", "  right: max(6vw, %s);\n  bottom: calc(2rem + %s);\n  z-index: 20;" % (R, B))
edit('knitting-machines.css', "  position: sticky;\n  top: 0;\n  z-index: 15;\n  background: var(--black);", "  position: sticky;\n  top: %s;\n  z-index: 15;\n  background: var(--black);" % T)
edit('knitting-machines.css', "html { scroll-padding-top: 3.5rem; }", "html { scroll-padding-top: calc(3.5rem + %s); }" % T)
edit('smart-textiles-study.css', ".sx-jump { position: sticky; top: 0;", ".sx-jump { position: sticky; top: %s;" % T)
edit('textile-101.css', "  position: sticky;\n  top: 2.5rem;", "  position: sticky;\n  top: calc(2.5rem + %s);" % T)
edit('yarn-texturing.css', ".yx-head { position: sticky; top: 2.5rem; }", ".yx-head { position: sticky; top: calc(2.5rem + %s); }" % T)

# ---- /cards (light page, own sheet)
edit('cards.css', "body {\n  background: var(--paper);", """/* Home-screen app: see styles.css. Light page, so the scrim is paper. */
body { padding: %s %s %s %s; }
body::before { content: ""; position: fixed; top: 0; left: 0; right: 0; height: %s; background: var(--paper); z-index: 900; pointer-events: none; }
body {
  background: var(--paper);""" % (T, R, B, L, T))
edit('cards.css', ".cd-preview {\n  position: sticky;\n  top: 2rem;", ".cd-preview {\n  position: sticky;\n  top: calc(2rem + %s);" % T)

# ---- /bloom
edit('bloom.css', "position: fixed; top: 18px; left: 50%; transform: translateX(-50%);", "position: fixed; top: calc(18px + %s); left: 50%%; transform: translateX(-50%%);" % T)
edit('bloom.css', "position: fixed; top: 18px; left: 18px; z-index: 4;", "position: fixed; top: calc(18px + %s); left: calc(18px + %s); z-index: 4;" % (T, L))
edit('bloom.css', "position: fixed; top: 18px; right: 18px; z-index: 4;\n  width: 250px; max-height: calc(100vh - 36px);", "position: fixed; top: calc(18px + %s); right: calc(18px + %s); z-index: 4;\n  width: 250px; max-height: calc(100vh - 36px - %s - %s);" % (T, R, T, B))

# ---- /cage
edit('cage.css', ".cg-header{position:fixed;top:20px;left:22px;", ".cg-header{position:fixed;top:calc(20px + %s);left:calc(22px + %s);" % (T, L))
edit('cage.css', ".cg-panel{position:fixed;top:18px;right:18px;bottom:18px;", ".cg-panel{position:fixed;top:calc(18px + %s);right:calc(18px + %s);bottom:calc(18px + %s);" % (T, R, B))
edit('cage.css', ".cg-view{position:fixed;left:18px;bottom:18px;", ".cg-view{position:fixed;left:calc(18px + %s);bottom:calc(18px + %s);" % (L, B))
edit('cage.css', ".cg-viewtoggle{position:fixed;top:18px;right:336px;", ".cg-viewtoggle{position:fixed;top:calc(18px + %s);right:calc(336px + %s);" % (T, R))
edit('cage.css', "#svgStage{position:fixed;inset:0;right:330px;z-index:2;background:var(--color-ground);display:flex;align-items:center;justify-content:center;padding:140px 24px 90px 404px;}",
     "#svgStage{position:fixed;inset:0;right:calc(330px + %s);z-index:2;background:var(--color-ground);display:flex;align-items:center;justify-content:center;padding:calc(140px + %s) 24px calc(90px + %s) calc(404px + %s);}" % (R, T, B, L))

# ---- /frame
edit('frame.css', ".fr-stage{position:fixed;inset:0;right:330px;display:flex;align-items:center;justify-content:center;padding:180px 24px 24px 24px;}",
     ".fr-stage{position:fixed;inset:0;right:calc(330px + %s);display:flex;align-items:center;justify-content:center;padding:calc(180px + %s) 24px calc(24px + %s) calc(24px + %s);}" % (R, T, B, L))
edit('frame.css', ".fr-viewtoggle{position:fixed;top:18px;right:328px;", ".fr-viewtoggle{position:fixed;top:calc(18px + %s);right:calc(328px + %s);" % (T, R))
edit('frame.css', ".fr-header{position:fixed;top:20px;left:22px;", ".fr-header{position:fixed;top:calc(20px + %s);left:calc(22px + %s);" % (T, L))
edit('frame.css', ".fr-panel{position:fixed;top:18px;right:18px;bottom:18px;", ".fr-panel{position:fixed;top:calc(18px + %s);right:calc(18px + %s);bottom:calc(18px + %s);" % (T, R, B))

# ---- /marble
edit('marble.css', ".mb-stage{position:fixed;inset:0;right:330px;display:flex;align-items:center;justify-content:center;padding:176px 24px 24px 24px;}",
     ".mb-stage{position:fixed;inset:0;right:calc(330px + %s);display:flex;align-items:center;justify-content:center;padding:calc(176px + %s) 24px calc(24px + %s) calc(24px + %s);}" % (R, T, B, L))
edit('marble.css', ".mb-header{position:fixed;top:20px;left:22px;", ".mb-header{position:fixed;top:calc(20px + %s);left:calc(22px + %s);" % (T, L))
edit('marble.css', ".mb-panel{position:fixed;top:18px;right:18px;bottom:18px;", ".mb-panel{position:fixed;top:calc(18px + %s);right:calc(18px + %s);bottom:calc(18px + %s);" % (T, R, B))

# ---- /weave
edit('weave.css', "position: fixed; top: 0; left: 0; bottom: 0; right: var(--panel-w);", "position: fixed; top: %s; left: %s; bottom: %s; right: calc(var(--panel-w) + %s);" % (T, L, B, R))
edit('weave.css', ".wv-panel { position: fixed; top: 18px; right: 18px; bottom: 18px;", ".wv-panel { position: fixed; top: calc(18px + %s); right: calc(18px + %s); bottom: calc(18px + %s);" % (T, R, B))

# ---- /tile, /lantern: docked panels move in by the insets (the strip beside them is the body's ground)
edit('tile.css', ".tl-main{position:fixed;inset:0 var(--panel) 0 0;", ".tl-main{position:fixed;inset:%s calc(var(--panel) + %s) %s %s;" % (T, R, B, L))
edit('tile.css', ".tl-panel{position:fixed;top:0;right:0;bottom:0;", ".tl-panel{position:fixed;top:%s;right:%s;bottom:%s;" % (T, R, B))
edit('lantern.css', ".ln-panel{position:fixed;top:0;left:0;bottom:0;", ".ln-panel{position:fixed;top:%s;left:%s;bottom:%s;" % (T, L, B))
edit('lantern.css', ".ln-main{position:fixed;inset:0 0 0 var(--panel);", ".ln-main{position:fixed;inset:%s %s %s calc(var(--panel) + %s);" % (T, R, B, L))

# ---- /bug (inline)
edit('bug.html', ".bg-header{position:fixed;top:20px;left:22px;", ".bg-header{position:fixed;top:calc(20px + %s);left:calc(22px + %s);" % (T, L))
edit('bug.html', ".bg-panel{position:fixed;top:18px;right:18px;bottom:18px;", ".bg-panel{position:fixed;top:calc(18px + %s);right:calc(18px + %s);bottom:calc(18px + %s);" % (T, R, B))
edit('bug.html', ".bg-view{position:fixed;left:18px;bottom:18px;", ".bg-view{position:fixed;left:calc(18px + %s);bottom:calc(18px + %s);" % (L, B))
edit('bug.html', ".bg-viewtoggle{position:fixed;top:18px;right:328px;", ".bg-viewtoggle{position:fixed;top:calc(18px + %s);right:calc(328px + %s);" % (T, R))
edit('bug.html', ".bg-edbar{position:fixed;left:340px;bottom:18px;", ".bg-edbar{position:fixed;left:calc(340px + %s);bottom:calc(18px + %s);" % (L, B))

# ---- /plot, /print
edit('plot.css', "position: fixed; top: 0.9rem;\n  max-height: calc(100vh - 1.8rem);", "position: fixed; top: calc(0.9rem + %s);\n  max-height: calc(100vh - 1.8rem - %s - %s);" % (T, T, B))
edit('plot.css', "#plot-left { left: 0.9rem;", "#plot-left { left: calc(0.9rem + %s);" % L)
edit('plot.css', "#plot-side { right: 0.9rem;", "#plot-side { right: calc(0.9rem + %s);" % R)
edit('print.html', "position: fixed; top: 0.9rem; left: 0.9rem;\n    max-width: min(30rem, calc(100vw - 1.8rem));\n    max-height: calc(100vh - 1.8rem);",
     "position: fixed; top: calc(0.9rem + %s); left: calc(0.9rem + %s);\n    max-width: min(30rem, calc(100vw - 1.8rem));\n    max-height: calc(100vh - 1.8rem - %s - %s);" % (T, L, T, B))
edit('print.html', "position: fixed; right: 0.9rem; top: 0.9rem;\n    width: min(23rem, calc(100vw - 1.8rem));\n    max-height: calc(100vh - 1.8rem);",
     "position: fixed; right: calc(0.9rem + %s); top: calc(0.9rem + %s);\n    width: min(23rem, calc(100vw - 1.8rem));\n    max-height: calc(100vh - 1.8rem - %s - %s);" % (R, T, T, B))

# ---- /flower
edit('flower.css', "  top: 0; left: 0; right: 0;\n  z-index: 12;", "  top: 0; left: 0; right: 0;\n  z-index: 12;")
edit('flower.css', "  padding: 1.25rem 6vw;\n  pointer-events: none;", "  padding: calc(1.25rem + %s) max(6vw, %s) 1.25rem max(6vw, %s);\n  pointer-events: none;" % (T, R, L))
edit('flower.css', "  padding-top: 4.4rem;              /* clear the fixed site header; does NOT scroll away */", "  padding-top: calc(4.4rem + %s);   /* clear the fixed site header (and the status bar); does NOT scroll away */" % T)
edit('flower.css', "  padding: 1.4rem 0.9rem 1.2rem 1.4rem;\n  scrollbar-width: thin;", "  padding: 1.4rem 0.9rem calc(1.2rem + %s) 1.4rem;\n  scrollbar-width: thin;" % B)
edit('flower.css', "  top: 4.75rem;\n  left: 1.5rem;", "  top: calc(4.75rem + %s);\n  left: calc(1.5rem + %s);" % (T, L))
edit('flower.css', "  top: 4.4rem;\n  bottom: 0;\n  right: 0;", "  top: calc(4.4rem + %s);\n  bottom: %s;\n  right: 0;" % (T, B))
edit('flower.css', "  left: 50%;\n  bottom: 1.4rem;", "  left: 50%%;\n  bottom: calc(1.4rem + %s);" % B)

# ---- /hanabi
edit('hanabi.css', ".hb-header { position: relative; margin: 22px 22px 18px 44px;", ".hb-header { position: relative; margin: calc(22px + %s) calc(22px + %s) 18px calc(44px + %s);" % (T, R, L))
edit('hanabi.css', "gap: 22px; padding: 0 22px 40px; align-items: start; }", "gap: 22px; padding: 0 calc(22px + %s) calc(40px + %s) calc(22px + %s); align-items: start; }" % (R, B, L))
edit('hanabi.css', ".hb-panel { position: sticky; top: 14px; max-height: calc(100vh - 28px);", ".hb-panel { position: sticky; top: calc(14px + %s); max-height: calc(100vh - 28px - %s);" % (T, T))
edit('hanabi.css', "position: sticky; top: 0; z-index: 2; background: var(--color-ground); }", "position: sticky; top: %s; z-index: 2; background: var(--color-ground); }" % T)
edit('hanabi.css', "position: sticky; top: 52px; max-height: calc(100vh - 64px);", "position: sticky; top: calc(52px + %s); max-height: calc(100vh - 64px - %s);" % (T, T))

# ---- /shape-editor, /artist-tracker
edit('shape-editor.html', "#layout { position: fixed; inset: 0; display: flex; }", "#layout { position: fixed; inset: %s %s %s %s; display: flex; }" % (T, R, B, L))
edit('shape-editor.html', "#toast { position: fixed; left: 50%; bottom: 28px;", "#toast { position: fixed; left: 50%%; bottom: calc(28px + %s);" % B)
edit('artist-tracker.html', "position:fixed;\n    right:24px;\n    bottom:24px;", "position:fixed;\n    right:calc(24px + %s);\n    bottom:calc(24px + %s);" % (R, B))
edit('artist-tracker.html', "    background:var(--ink-soft);\n    border-left:1px solid var(--line-strong);\n    display:flex;\n    flex-direction:column;\n    transform:translateX(100%);",
     "    background:var(--ink-soft);\n    border-left:1px solid var(--line-strong);\n    padding:%s %s %s 0;\n    box-sizing:border-box;\n    display:flex;\n    flex-direction:column;\n    transform:translateX(100%%);" % (T, R, B))

failed = False
for path, edits in EDITS.items():
    s = open(path).read()
    for old, new in edits:
        n = s.count(old)
        if n != 1:
            print('NO MATCH' if n == 0 else 'AMBIGUOUS (%d)' % n, path, repr(old[:70])); failed = True; continue
        s = s.replace(old, new)
    if not failed: open(path, 'w').write(s)
sys.exit(1 if failed else 0)
