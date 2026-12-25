# Storage safety and two tabs (G3, G4)

## What was built

- `draper/guard.js` (pure): when to ask for a project file and the words for it. Constants: `PROMPT_STEPS` 10, `PROMPT_DAYS` 3, `AGAIN_STEPS` 5.
- `draper/store.js`: `keeping` (`persisted()` / `persist()`), and `Tabs`, one editing tab per project id. Web Locks (`draper.project.<id>`);
  where there are none, a time written to localStorage every 2 s (`draper.tab.<id>`, stale after 5 s).
- `draper.js`:
  - The browser is asked to keep the data on the first write of a project with something in it, or when such a project is opened. Not on a
    first visit with only the example.
  - The last project file is recorded per project in `draper.prefs` (localStorage) as `out[id] = { at, stamp, steps, block }`. It is not in
    the project, so an exported file does not change because it was exported (check J15 still passes). A bare stamp from before is still read.
  - The project panel says: kept on this device, what the browser answered, and "Last saved to a file: 3 days ago, 12 steps since." /
    "Never saved to a file."; the same file line for every project in the list.
  - A notice `#exportAsk` at the top of the project panel (save a project file / not now), and one sentence added to the status line when it
    first becomes due. Due: 10 steps since the last file, a finished block correction, or a file older than 3 days with a changed project.
  - Read-only (`S.ro`: false, `'held'`, `'freed'`): a bar over the drawing (`#readOnly`), `act()` refuses with a DraperError, undo, redo, the
    pencil (`canEdit`), the block buttons, pictures, cards and the pasted pattern are refused, `keep()` writes nothing of that project, the
    project panel's fields are disabled. Saving a file, printing, opening another project and "new design on this block" work.
  - When the editing tab closes the read-only tab shows "take over editing", which reads the project again from the device.
  - A project open in another tab is not deleted, not replaced from a file and not rebased by a block correction made elsewhere (it is named
    and left on its version).
- `tools/draper/privacy.mjs`: `navigator.locks` added to the allowed same-origin APIs (it was literally forbidden by the `navigator` rule).
  The network rules are unchanged. BroadcastChannel is not used; the fallback is localStorage.
- Also fixed, found on a screenshot: the print panel showed "[object HTMLLabelElement]" for its piece checkboxes (a nested list; `.flat()`).

## Seen working

- `verify-mega.mjs --only=storage`: 22 of 22 (S1–S22).
- `e2e-mega.mjs --only=storage`: 46 of 46, at 382 x 618, with Web Locks and with them removed. Screenshots looked at: the ask notice, the
  read-only bar and panel, the take-over bar.
- `verify-draper.mjs`: 291 of 291. `--page-control`: 16 of 16 mutants caught, no anchor changed.

## Approximate or untested

- Safari, and its eviction, cannot be run here. `persist()` in headless Chromium answers no, so only the "may clear it" sentence was seen on the page.
- "N steps since" is the difference in step counts. Steps undone and others done in their place read as "changed since".
- Edits that are not steps (notes, references, cards) only count toward the 3-day rule.
- A tab that reloads keeps editing: the waiting tab offers the take-over only 1.5 s after the lock is free and still unheld. Not tested by a check.
- The fallback without locks can let two tabs both edit if they open within the same instant, and a crashed tab blocks for up to 5 s.
- Other panels (`draper/panels.js`) that call `ctx.act` outside `ctx.attempt` will throw in a read-only tab; one that changes `S.pr` directly
  is not written (`keep` refuses) but shows its change until the tab reloads.
- No mutants were added for this work.

## Decisions for Eva

1. Ask for a file at 10 steps, at a finished block correction, or when the file is over 3 days old and the project has changed.
2. "Not now" holds until 5 more steps or a block correction (not until the very next step).
3. The record of the last file is kept in this browser beside the project, not in the project file.
4. The second tab never takes over by itself; it offers a button.
5. With only the untouched example open, the browser is not asked to keep anything.
