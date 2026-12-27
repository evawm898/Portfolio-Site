# /hand — asking about an unmeasured screen, and placing the fold (Dec 27)

Resume point for a fresh session. Branch `claude/confident-carson-ci0r4h`, PR base `main`.

## The brief (Eva, Dec 27)

- **The screen she is on.** Every specimen in her last export was written on the inner screen at the outer screen's scale. Entering a
  screen that was never measured should ask before a capture or drill session, not warn in a corner.
- **The fold.** Nothing on her phone reports it. Stop detecting. She places a line on the crease once, stored per screen; it is used
  wherever the assumed band was; every report says measured or assumed; every capture says which was in force. With no line placed:
  write anywhere, block nothing.

## Why she was not asked

The prompt had existed since Dec 22. "Write anyway" was remembered for "this visit", and a Home Screen app is resumed rather than reopened,
so one tap could silence it for days and leave only the note in the corner.

## What it does now

- **The prompt** covers the canvas before the first stroke of a drill or capture on an unmeasured screen. "Write anyway" is still one
  tap. It holds for one SITTING: each stroke renews it, and half an hour (`SITTING_MS`) without one ends it. It is checked again when the app is
  come back to, with no reload.
- **Calibrating from the prompt** offers "next: place the fold" (inner screen, no line yet) and "back to writing".
- **`/hand#/fold`** covers the whole window, so the line's place in it is its place on the screen. Drag anywhere; − and + move it one
  pixel; nothing changes until it is saved. In home's technical list, in settings, and as a note on home until it is done.
- **Stored** in `settings.creases[screenKey]`, one per way up, as a fraction of the long side with the angle the phone was at. Turned, the
  other way up is worked out from it. Merged by screen on import, like calibrations.
- **Used** by `planLayout` (which side of the crease a one-side layout takes), the ruler's "crosses the fold" warning, `/hand#/diag` and its map.
- **Said** as MEASURED or ASSUMED, with the millimetres, in diag and its copied report.
- **Stamped** on every attempt and specimen: `config.fold = { by, f, mm, at }`, or null on a screen with no fold.
- **Detection is gone**: no viewport segments are read, and the diag rows about them went with it. `config.segments` is on older records only.

## Decisions made without a ruling

- Half an hour for a sitting.
- The 5 mm kept clear either side of the crease did not change; only where its middle is.
- The outer screen has no fold, so the one-side setting does nothing there. Before, it was split down an assumed middle.

## Limits

- In a Safari tab held upright, the toolbar shifts the page down, so a line placed sideways can be off upright by up to the toolbar's
  height. Place it upright as well, or use the Home Screen app.
- Rotating the line with the phone relies on Safari's reported angle; not checked on her phone.

## Status

- [x] page, stamp, diag, export
- [x] gate: S25 rewritten, P37 new, P9 / P28 / P31 / P34 moved over; mutants for each
