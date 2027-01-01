# /hand — the navigation pass (Dec 19)

Resume point for a fresh session. Branch `claude/clever-archimedes-dwdvp5`, PR base `main`.

## The brief (Eva, Dec 19)

1. Route inventory first: every route, how it is reached; a route reachable only by typing a URL is the bug.
2. The home route is the daily surface: today's next lesson, the streak and daily target, one obvious action to start
   writing. One tap from the Home Screen icon.
3. Everything else reachable without typing, below the practice block, a plain labelled list grouped by purpose:
   practice (lessons, capture), review (progress, catalogue), decisions (chooser), technical (diag, settings,
   export/import). No hamburger, no nested menus.
4. The chooser is a resumable task: "n of 26 letters decided" on the home list and at the top of the chooser, the next
   undecided letter one tap away.
5. Back behaviour: every route returns to home predictably, the browser back button does something sane with hash
   routes. Checked on the device layout, not only at desktop width.
6. Standalone launch: apple-mobile-web-app-capable and a minimal manifest, so the Home Screen icon opens without
   Safari's chrome.

## 1. The route inventory (measured on `a02c3cc`, before this pass)

`route()` in hand.js is the one router. Every route, and how it was reached:

| route | what it is | reached from |
|---|---|---|
| `#/` | home: today's drill line, unfinished drafts, streak, the ten lessons, then a footer line | the page's own URL |
| `#/lesson/L1` … | a lesson's drills | home's lesson list; a review's back link; the lesson's own drills |
| `#/drill/L1/<id>` | the writing surface | the lesson's drill list; home's today line; "write again" / "next drill" on a review |
| `#/review/<attemptId>` | the feedback view | scoring a drill (code navigates there) |
| `#/capture` | the specimen prompt sets | home footer |
| `#/capture/<promptId>` | writing one specimen prompt | the capture page's prompt buttons; saving one moves to the next |
| `#/cuts`, `#/cuts/<word>`, `#/cuts/<word>/<n>` | checking how her words were cut: every word, every copy of one, one copy large | home's review list; the capture page |
| `#/variants` | the variant capture queue | home footer; the chooser when nothing is captured |
| `#/variants/<id>` | writing one variant | the variants page's queue button and table |
| `#/choose`, `#/choose/<ch>` | the target-hand chooser | home footer; the variants page when every letter is done |
| `#/picks` | the context slots of T, F, R and S, and the picks the slant turns most | the chooser, above Coverage |
| `#/progress`, `#/progress/<L>` | weekly charts | home footer |
| `#/page`, `#/page/1` to `3`, `#/page/<id>` | the page drill: starting a session, its three stages, one written session | home |
| `#/catalogue` | the letter catalogue | home footer |
| `#/calibrate` | the screen's millimetre | home footer; the not-calibrated notice; settings |
| `#/fold` | where this screen folds: a line she places on the crease | home's technical list; settings; after calibrating the inner screen |
| `#/settings` | settings, and export / import / delete (the "Data" part) | home footer |
| `#/diag` | diagnostics | home footer; settings' "Input" paragraph |

**No route was reachable only by typing.** Every top-level route was linked — but from ONE dash-separated line of
12 px links (`nav.hd-foot`) at the very bottom of home, under ten lesson rows of about 60 px each plus the header
paragraph. On the folded phone that line sits two to three screens down, below everything a visit is for; finding the
chooser meant scrolling past the whole curriculum to a line that does not look like navigation. That is the bug Eva
hit, in substance if not in letter.

Other findings that bear on the brief:

- **Back links** were all `<a href="#/">← Lessons</a>` (or the lesson / capture / variants parent): each one PUSHED a
  new history entry. Going home → choose → "← Lessons" → browser back put you back on the chooser; the in-app back and
  the browser back disagreed, and history grew on every round trip.
- **Code-driven navigations pushed too**: scoring (→ review), saving a specimen (→ the next prompt), saving a variant
  (→ the queue), and the progress and chooser selects. Browser back from a review went to an empty drill surface; back
  from the chooser walked through every letter looked at.
- **The chooser showed no progress**: the select marked "— picked A" per letter, the status line said how many were
  picked only right after a pick, and nothing said what was left or where to resume.
- **Standalone**: hand.html already carried `apple-mobile-web-app-capable`, `mobile-web-app-capable`, the
  black-translucent status bar and `viewport-fit=cover`, and linked the SITE manifest — whose `start_url` is
  `/?source=homescreen` and whose `id` and `scope` are `/`. A browser that follows the manifest (Chrome/Android always;
  Safari where it reads `start_url`) opens the portfolio's front page from a "Hand" icon, and names it "EM". The
  `← Index` link sat at the top-left of home, the one link that leaves the app.
- **site-mobile M3 held a ceiling of one** on hand.html: `a.hd-back 50×19`, a 19 px tall back link (DESIGN.md "Mobile
  exceptions").

## 2–6. What this pass does

- **Home** (`#/`) is the practice block and the list, nothing else: the not-calibrated notice when it applies; today's
  next drill (lesson, drill, best, drills passed in the lesson); the streak line against the daily target; ONE primary
  button, "start writing — <drill>"; unfinished drafts as links. Then `nav.hd-menu`: four labelled groups —
  **practice** (lessons, capture specimens, capture variants), **review** (progress, catalogue), **decisions** (choose
  the target hand, with its progress line and a link to the next undecided letter), **technical** (diagnostics,
  settings, export / import, calibrate). Each entry is a full-width 44 px row with one line of state beside it. The
  site-index link moves to the bottom, under the list, and is hidden when launched from the Home Screen
  (`display-mode: standalone`).
- **The lesson list moves to its own route, `#/lessons`** (with the paragraph that was home's header). Home lists one
  entry for it, with the next lesson's name.
- **The chooser's progress** is `chooserProgress()` in hand-choose.js (pure, one owner): letters decided, counted per case; since Jan 1
  a letter is decided when ONE letter she wrote was taken, not by a group's average (`docs/hand-ideal-letters-plan.md`); per case
  (lowercase of 26, capitals of 26), the next undecided letter in sheet order, whether it has any variant captured, and
  the first undecided letter that has. Home and the top of the chooser print the same line; the next letter is one tap:
  `#/choose/<ch>` when it has variants, `#/variants/<its A prompt>` when it has none (with the next CHOOSABLE letter
  offered beside it). A pick re-renders the line in place, so the next one is always on screen.
- **Back**: every page's back link is a real up link to its parent (home ← lessons ← lesson ← drill; review → its
  lesson; specimen prompt → capture; variant prompt → variants; every other page → home), labelled with where it goes,
  44 px tall. `hand-nav.js` (pure) keeps a stack of this document's history entries (each entry tagged with its index
  in `history.state`, the stack in sessionStorage): an up link whose parent is an EARLIER entry of the stack goes back
  to it with `history.go(-k)`, so the in-app back and the browser back agree and history does not grow; a parent not in
  the stack (a deep link, a launch from the icon) REPLACES the current entry. Code-driven navigations after an action
  (scoring → review, saving a specimen or a variant, the progress and chooser selects) REPLACE, so browser back from a
  review goes to the lesson, not to an emptied surface.
- **Standalone**: /hand gets its own manifest, `/hand.webmanifest` — name and short name "Hand", `id`/`start_url`/
  `scope` `/hand`, display standalone, the site's icons — and its `apple-mobile-web-app-title` becomes "Hand".
  `tools/pwa/apply-head.mjs` carries the exception in one table (`OWN_MANIFEST`), so `--check` holds it; netlify.toml
  serves it as `application/manifest+json`; verify-pwa reads it.
- **Gate**: S34 (Node: `upStep` / `recordEntry`, `chooserProgress`), P34 (Chromium at the Duo's two layouts: every
  route reachable from home by taps with no typed URL, home's first screen holds the practice block and the start
  button, back from every route reaches home, browser back agrees with the in-app back, a review's back skips the
  emptied drill), mutants for each.

## What is NOT verified, said plainly

- **Whether iOS Safari follows `start_url`.** Chrome/Android always does. Safari has varied between versions in whether
  "Add to Home Screen" opens the manifest's `start_url` or the page it was added from. With `/hand.webmanifest` both
  behaviours open /hand's home; with the site manifest, the first opened the portfolio. Nothing here can run iOS: it is
  checked on the phone, by adding /hand to the Home Screen once this is deployed (remove any old "EM" icon added from
  /hand first; an installed icon keeps the manifest it was added with).
- **The browser back button inside the standalone app.** iOS standalone apps have no back button; the up links are the
  way back there, and P34 checks every one. Browser back is checked in Chromium at the Duo's two layouts.
- The service worker only registers on the production host (`pwa.js`), so offline launch from the icon can only be
  tried after a merge.

## Log

- Inventory taken from `route()` and every `href="#/"` in hand.html / hand.js on `a02c3cc` (§1). No route was URL-only;
  every top-level route sat in one 12 px footer line under the ten lessons.
- Built: home's practice block and the four groups (`renderHome`, `renderMenuTasks`), `#/lessons` (`renderLessons`),
  `chooserProgress` (hand-choose.js) on home and at the chooser's top with `nextLetterLinks`, the chooser opening bare on
  `nextReady`; `hand-nav.js` (`upStep`, `recordEntry`, `normHash`) and in hand.js `noteHistory` / `goTo` / `upTo` and
  one click listener for `a[data-up]`; every `location.hash =` replaced by `goTo` (the post-action ones with
  `replace`); `#/settings/data` scrolls to the Data section; the site-index link moved under the list, hidden in
  standalone; `.hd-back` 44 px; `hand.webmanifest`, `OWN_APP` in apply-head.mjs, its netlify.toml header, verify-pwa
  A10–A13. The not-calibrated notice moved BELOW the practice block, so today's practice is first in every state.
- Found while building: the start button first rendered 40 px tall (`.hd-btn`, later in the sheet, out-ranked
  `.hd-start`); P34's first run caught it. The chooser progress line first sat under the header paragraph, a screen
  down on the phone; moved into the header under the title.
- Gate: `node tools/verify-hand.mjs` — 567 passed, 0 failed locally. S34 (8 checks), P34 (10 checks a layout, two layouts); P0 now reads `#/lessons`,
  P27's lesson rows `#/lessons`, P30's folded home the start button. Mutants (all caught): `an-up-link-always-replaces`,
  `a-push-keeps-the-forward-entries`, `a-hole-reads-as-home`, `the-chooser-offers-a-letter-with-nothing-to-choose`,
  `capitals-counted-with-lowercase` (S34); `the-up-link-pushes`, `scoring-pushes-the-review`,
  `the-chooser-is-off-the-home-list`, `the-chooser-opens-at-the-first-letter` (P34); `folded-home-is-told-not-linked`
  re-anchored onto the start button (P30). P34's taps fail a check rather than abort when a mutant removes their target.
- site-mobile, WebKit, hand.html: M3 now reads 0, so its "Held to a ceiling" row (`a.hd-back 50×19`) is deleted from
  DESIGN.md; the page passes. verify-site-palette PASS; apply-head `--check` 51/51; verify-pwa all pass.
- Dec 24: capture moved to words (`docs/hand-words-plan.md`). Home lists `capture words`; `#/variants` is the read-only reference, reached from
  the capture page (its up link goes there); an undecided letter with nothing written goes to `#/capture`.
