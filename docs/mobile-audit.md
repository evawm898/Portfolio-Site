# Phone audit — the iPhone Duo (Dec 14)

An audit, nothing fixed. Every shipped HTML page (50, found by `verify-site-palette`'s own walk) loaded on a
normal iPhone and on the Duo's two screens, and put through a fold test. **Waiting on Eva's ruling** on the fix
split (§6) and the gate (§7), and on the real numbers from `/viewport` (§2).

- Tool: `node tools/mobile-audit.mjs` (writes JSON + screenshots), `node tools/mobile-audit-report.mjs <dir>`
  (the ranked table), `node tools/mobile-audit-sheet.mjs <dir> <out.jpg>` (contact sheets). Not in CI.
- Contact sheets:
  - `docs/img/mobile-audit-tools.jpg` — the tools, top of page, at four sizes
  - `docs/img/mobile-audit-public.jpg` — public pages scrolled 40 % in, where the diagrams are
  - `docs/img/mobile-audit-fold.jpg` — the fold test: load at the outer size, use it, unfold, turn, fold back

## 1. How it was measured

- **Engine: Playwright WebKit 26.6** (iOS Safari's engine), with `isMobile`, `hasTouch`, an iPhone user agent
  and DPR 3. It really lays out as a phone: a page with no viewport meta comes out 980 px wide, `pointer: coarse`
  and `hover: none` match. It is WebKit on Linux, not iOS, so four things are not simulated and need a device
  check (§2): Safari's toolbars (they take height), text autosizing, the zoom on focusing a small input, and
  iOS's own native `<select>` drawing.
- **Sizes (CSS px):** phone 390 × 844; outer 466 × 678; inner upright 626 × 890; inner sideways 890 × 626.
- **Per page and size**, each on a fresh load:
  - page overflow (scroll width past the screen), the elements that stick out, content clipped sideways;
  - DOM text under 10 px;
  - SVG text whose **rendered** size (font size × the drawing's scale) is under 10 px;
  - controls under 44 px on their short side (and under 24). Links and glossary terms inside running text are
    counted apart (WCAG 2.5.8's inline exception);
  - fixed / sticky elements over 20 % of the screen height, read after scrolling 40 % in;
  - each canvas's backing store against its box × DPR.
- **Width sweep:** every page resized through 360–960 px in 20 px steps, plus the four sizes. Page overflow is
  read at each width, to find layouts that break between breakpoints.
- **Fold test:**
  1. Load at outer; scroll 35 % in; move the first slider; press a Play button if there is one.
  2. Resize to inner upright, then inner sideways, then back to outer.
  3. At each step: no reload, no new error, the slider kept, where the reading position went, overflow, and
     whether each canvas's backing followed its new box.
- **Score = severity × use** (the weights are in `mobile-audit-report.mjs`'s header). Tier 1 public and tier 2
  (the tools Eva uses) both ×3, tier 3 ×1. The count-based score over-weights pages with many controls, so §4
  ranks by judgment from the screenshots and the numbers together. The raw table is §9.

## 2. Assumed sizes, and what changes with the real ones

Open **`/viewport`** (merged as `636c51c`; if production publishing is locked, use
`https://deploy-preview-622--eva-maskalenko.netlify.app/viewport`). Check it on both screens, upright and
sideways, fold and unfold with it open, then press *copy report* and paste the result.

| If the real numbers show … | these findings move |
|---|---|
| **DPR 3** (assumed) | Every canvas is capped at 2× by design (`Math.min(2, devicePixelRatio)` in 21 files), so every drawing renders at 67 % sharpness. Not counted as a fault; it is a ruling to make (§5, item 10). |
| **DPR 2** | No cap effect. The CSS sizes become ~699 × 1017 outer and ~939 × 1335 inner. Outer then misses the 466–480 cards overflow and the ≤ 600 phone rules: the tools would get their tablet layout on the outer screen. Inner upright (939) misses the 601–760 knitting-machines overflow. |
| **DPR ≈ 2.5** | ~559 × 814 outer, ~751 × 1068 inner. Inner upright lands in **both** the knitting-machines (601–760) and smart-textiles-atoms (700–760) overflow bands. |
| **innerHeight well under the screen height** (Safari's toolbars) | The squat-screen findings get worse: the tool headers and panels (§4, items 2–3) are fixed fractions or fixed px, so on a 600-high outer the stage is under half the screen. |
| **Safari keeps the scroll position on rotate/fold** | The reading-position finding (§4, item 5) shrinks or goes. WebKit here does no scroll anchoring. |

Two device checks the emulator cannot make: tap an 11 px `<select>` in /weave or /hanabi (does the page zoom
in?), and look at a native select (is it light grey with light text?).

## 3. The good news, measured

- **The fold test broke nothing structural on any page:**
  - 0 reloads and 0 new script errors on resize;
  - every moved slider kept its value through outer → inner → sideways → outer;
  - every canvas but one family followed its new box.
- **Every page has a viewport meta.** At the Duo's four sizes, only the pages in §4 scroll sideways.
- Hand (the Apple Pencil page) has 2 small controls and nothing else.

## 4. Findings, ranked (severity × use)

**S1 = unusable or broken on a phone; S2 = works, but badly; S3 = polish.**

| # | sev | what | pages (tier) | evidence |
|---|---|---|---|---|
| 1 | S1 | **Two fixed desktop panels cover the canvas and each other** | plot (2), print (3) | `#plot-left` 72–88 % and `#plot-side` 95–97 % of the height at every size; at outer they are 94 % / 79 % wide and laid over each other. The text cannot be read and the drawing cannot be reached. |
| 2 | S1 | **The control panel is fixed over the whole canvas** | bloom (2) | `aside.bl-panel` covers 94–96 % of the height, 54 % of the width at outer and 64 % at the phone size. The view panel sits on the title. |
| 3 | S2 | **The squat outer screen leaves the tool stage about half the height** | bug, weave, marble, frame, cage (2); flower (3) | The phone layout fixes the panel to the bottom 46 % (312 px at outer). Bug's and frame's headers also cover 22–31 % at the top, so bug's wings sit under both and frame's title sits under the drawing. Sideways (890 × 626) is the tablet layout, a right-hand panel 94 % high and 33 % wide, which works. |
| 4 | S1 | **The page scrolls sideways between breakpoints** | knitting-machines (1) | +132 px at 626 (the inner screen, upright). `.km-garment svg` has `min-width: 720px`, but `.km-scroll` only scrolls inside its own box at ≤ 600 px. From 601 to 760 the drawing pushes the whole page sideways. Sweep: 620–760. |
| 5 | S2 | **Folding or turning loses the reading position** | textile-101, zh/textile-101, smart-textiles, dyeing, zh/dyeing, color-change, conductive-trace-resistance, defining-durability, textile-stretch-simulator, the project pages (1); hanabi, tile (2) | The paragraph at the top of the screen before the resize ends up 5.2 screens away (textile-101, sideways), 4.5 (smart-textiles), 2.6 (hanabi) or 0.4–0.7 (the rest). WebKit keeps `scrollY` while the page reflows to a new height. Shared fix: one small script that re-anchors the paragraph on resize. Confirm on the device first (§2). |
| 6 | S2 | **Native controls drawn light, and small inputs that zoom the page** | hanabi (35 selects), weave (24), frame (16), cage (9), lantern (8), bug (6), plot (12), cards (4), artist-tracker (7), knitting-machines (8), yarn-characterization (5), hand (4), marble, tile | No page but plot and scene sets `color-scheme: dark`, and these selects keep native appearance, so WebKit draws them light grey with near-white text (visible in the sheets: hanabi, weave, frame). Every form control in the tools is 11–12 px. **iOS Safari zooms the page when an input under 16 px is focused** (simulated nowhere here; device check). |
| 7 | S2 | **Diagram labels render at 3–6 px** | smart-textiles (392 of 397 labels under 10 px, min 3.0), knitting-machines (232 / 339, min 4.3), narrow-webbing (120 / 169, 4.8), color-change (12 / 12, 5.3), yarn-characterization (44 / 96, 8.4), dyeing / zh-dyeing (13 / 25, 7.5), textile-101 / zh (24 / 24, 8.7), quantifying-comfort (41 / 48, 8.5) (all 1); lab (3) | SVG text scales with the drawing. Two pages are fine at outer and small on either side of it: textile-101 and quantifying-comfort read ≥ 10 px at 466 but 8.7 / 8.5 px at 390 and sideways. That is a figure that changes layout between breakpoints. |
| 8 | S3 | **Shared chrome controls are small, and back-to-top covers text** | every page on `styles.css` (1) | Measured on 20–25 pages each: site-nav links 33 × 22; footer links 18 high; the project back link 19 high; project nav links; contents links 18 high. The fixed "↑ TOP" button (69 × 37) sits over the last lines of body text at bottom right (visible on every public row of the sheets). |
| 9 | S3 | **Small controls in the tools** | hanabi (77 of 147 under 44, 15 under 24), lantern (43 / 57, 26), tile (31 / 31, 12), artist-tracker (26 / 26, 19), cards (27 / 27, 19), weave (43 / 43), cage, marble, frame, bug, plot (2) | `<summary>` section headers are 18–35 px tall; small buttons are 19 px (`.tl-btn--sm`, `.ln-btn--sm`); cards' clear button is 30 × 13; the tracker's chips are 23 × 20. |
| 10 | S3 | **Canvases that do not follow their box, or are drawn soft** | color-change (1), defining-durability (1) | color-change: after unfolding, 6 of 7 canvases keep an 820 px backing on a 551 px box (1.5 device px per CSS px), and 1.05× sideways. They are not redrawn on resize; `cv-thermo` and `cv-echromic` are. defining-durability: all 10 canvases are drawn at 1.47× at load (600 px backing on 408 px), and correct (2×) only after the first resize. **Site-wide, every canvas is capped at 2×** (by design; a ruling if the Duo is DPR 3). |
| 11 | S3 | **DOM text under 10 px** | knitting-machines (71 footnote numbers, 8.6–9 px), narrow-webbing (6, 9.4), zh pages (`.lang-mark` 8.8), color-change / smart-textiles (subscripts) (1); bug (59 wing-library tags 8–9 px), lantern (17 preset captions 9 px), cards (3), bloom (1), scene (1) (2); flower (19) (3) | Most are superscripts and tags. bug's 8 px wing names are the worst in use. |
| 12 | S3 | **Small overflow at one width** | cards (2) | +5 px at 466–480 only (the outer screen). No single element sticks out past the screen, so it is a margin or a transform; not yet traced. A between-breakpoints case, too small to see in the sheet. |
| 13 | — | **Tier 3, recorded and not ranked** | dress, skirt (3) | The project body (`h2.project__section-title` and `div.project__section-body`) is 899 px wide, so the page scrolls sideways by 532 / 401 px at the phone size and is fine sideways. |
| | | | textile-gauge-reader (3, a light page) | `#panelToggle` sticks out 14 px at every width. |
| | | | bloom-texture-lab (3) | +46 px at ≤ 440. |

## 5. Smart Textiles — listed apart (another session is building the companion page from #617)

Audited as it stands on `main` at `e31af56`. None of these touch files the companion page needs, except
`smart-textiles.css`, which all three pages share. **Hand these to that session, or hold them until it merges.**

- **smart-textiles.html**
  - 392 of 397 diagram labels render under 10 px (min 3.0 at 390, 3.6 at outer, 5.5 sideways). The
    `figure.st-cell` animations are drawn small and scaled down. The worst label legibility on the site.
  - Reading position: 4.5 screens away after turning sideways (item 5).
  - The shared chrome (item 8).
- **smart-textiles-atoms.html**
  - Scrolls sideways by up to 26–36 px at 700–760 (`label.sa-slider` is 370 px wide and does not wrap). The
    Duo hits this only if its inner screen is ~750 wide (DPR ≈ 2.5).
  - The periodic table's element numbers (`.sa-cell .z`) are 9.5 px: 13 shown at outer, 118 sideways, where the
    grid shows every element.
  - Reading position drifts 0.2–0.3 of a screen.
- **smart-textiles-study.html**
  - The `.sx-chip .dot` label is 6.7 px. Otherwise clean.

## 6. Proposed split into fix PRs (none started)

Shared first, then public, then tools, one family per PR, each with before/after shots at the four sizes from
this tool.

| PR | scope | files | fixes |
|---|---|---|---|
| A | **Shared tokens** | `tokens.css`, `DESIGN.md` | `color-scheme: dark` on `:root`, with the two light pages (cards, textile-gauge-reader) setting `light`, so native controls draw dark (item 6). A touch rule, `@media (pointer: coarse) { input, select, textarea { font-size: max(16px, 1em) } }`, so iOS stops zooming on focus. **Eva's ruling:** tokens.css is "colours and type"; this is the one place every page loads first, or it needs a new shared sheet. Moves pixels on every page with a form control, so the palette gate and each page's own gate must be re-run. |
| B | **Shared public chrome** | `styles.css`, `textile-101.css` | Nav, footer, back-link and contents links to ≥ 44 px tall on touch, by padding, not by bigger type. Keep back-to-top off the text (smaller, or shown only after scrolling up). One shared reading-position keeper (a small `site-resize.js`) for the long pages (item 5), if the device check confirms the jump. |
| C | **knitting-machines** | `knitting-machines.css` | Move `.km-scroll`'s overflow rule from `max-width: 600px` to `max-width: 780px` (the garment map's 720 min plus the margins), item 4. Footnote numbers ≥ 10 px. |
| D | **Field-note diagram labels** | the diagram modules of narrow-webbing, color-change, yarn-characterization, dyeing, textile-101, quantifying-comfort | Each figure gets a phone rule: a larger label size inside the SVG, or the `.km-scroll` pattern (the drawing keeps a readable size and scrolls in its own box). One page per commit; the zh pages follow from the build. |
| E | **Smart Textiles** | `smart-textiles*.css/js` | §5. After the companion page merges, or by that session. |
| F | **plot + print** | `plot.css`, `print.css` | A phone layout: one panel at a time (a tab bar or a drawer), the canvas visible. The biggest rework of the set. |
| G | **bloom** (+ flower, tier 3) | `bloom.css` | The panel becomes a bottom sheet under 700 px, like the tool shell (H), not a 95 %-high overlay. |
| H | **The tool shell** (bug, weave, marble, frame, cage, tile, lantern) | each page's own CSS, same pattern | On a short screen (`max-height: 720px` and narrow): a collapsible panel (a header bar that opens it) instead of a fixed 46 %; bug's and frame's headers not fixed over the stage. Summaries and small buttons ≥ 44 px. One PR per page, or one for the five that share the `*-panel *-box` pattern. |
| I | **hanabi, cards, artist-tracker** | own CSS | Tap targets, plus the selects once A lands. cards' 5 px at 466–480. |
| J | **color-change + defining-durability canvases** | their JS | Redraw on resize (color-change); size the backing after layout (defining-durability). |
| — | tier 3 | dress, skirt, textile-gauge-reader, bloom-texture-lab | Only if Eva wants them. |

Order: **A → B → C → (D, E, F, G, H, I, J in any order)**. A and B move pixels on most pages, so each runs
`verify-site-palette` and the affected pages' own gates.

## 7. Proposed gate: `site-mobile` (a NEW workflow file)

- **New files:** `tools/verify-site-mobile.mjs` and `.github/workflows/site-mobile.yml`. Adding a workflow
  costs no frozen tags; editing an existing one would.
- **Pages:** `verify-site-palette`'s `discover()`, so a new page is covered the day it lands.
- **Engine:** Playwright WebKit, installed in the job (`playwright install --with-deps webkit`, pinned to the
  repo's Playwright version). If WebKit cannot install, the job FAILS rather than quietly using Chromium.
- **Sizes:** the four above. If `/viewport` measures different Duo sizes, the gate takes those.

| clause | asserts | threshold |
|---|---|---|
| M1 | no page-level horizontal overflow, at each size and at the sweep widths 360–960 / 40 px | 0 px (+1 for rounding) |
| M2 | no visible DOM text under 10 px | none, except declared |
| M3 | no non-inline control under 24 px (WCAG 2.2 AA); 44 px reported, not failed | 24 px |
| M4 | no fixed / sticky element over 50 % of the height, unless it is a full-screen app stage (≥ 90 % × 90 %) | 50 % (20 % reported) |
| M5 | every canvas's backing ≥ 0.9 × min(DPR, 2) × its box, at load AND after a resize | 0.9 |
| M6 | the fold: outer → inner → sideways → outer gives no reload, no new error, keeps a moved control's value, and leaves no overflow | exact |
| M7 | form controls ≥ 16 px under `pointer: coarse` | 16 px |
| M8 | SVG text rendered under 8 px | reported first; a clause once D lands |

- **Exceptions live in `DESIGN.md`**, in a "Mobile exceptions" table, read by the gate and held both ways like
  the palette gate's: an exception no page needs fails as K0. **Today's findings are the starting list**, each
  with its number, so the gate lands green and every fix PR deletes rows. An exception that starts passing
  fails, so the list can only shrink.
- **`--negative-control`:** copies of real pages with one defect each; each must fail the clause that names it
  and no other:
  - a 900 px wide element (M1);
  - an 8 px nav link (M2);
  - a 20 px button (M3);
  - a 60 % fixed panel (M4);
  - a canvas sized once and never on resize (M5);
  - a resize handler that throws, and one that resets a slider (M6);
  - an 11 px select (M7);
  - a stale exception (K0).
- **Cost:** the audit took 8 min for 50 pages with 3 jobs, including the sweep and screenshots. The gate,
  without screenshots, with a coarser sweep and 4 jobs, should be about 5 min. No path filter, so it runs on
  every PR, like the palette gate.

## 8. Rulings (Eva, Dec 14)

1. **The split and order in §6 stand. PR A goes in `tokens.css`.**
2. **The 2× canvas cap stays.** The gate's M5 holds canvases to 0.9 × min(DPR, 2).
3. **Build the reading-position keeper** (in PR B). WebKit does no scroll anchoring; Eva confirms on the phone.
4. **The gate lands as §7, green, with today's findings declared** in DESIGN.md's "Mobile exceptions", and lands
   BEFORE the fixes, so each fix PR deletes its own rows.
5. **Tier 3 is not fixed.** Those pages are in DESIGN.md's "Not held to the mobile gate".

Order of work: the gate, then A, then B, then C, each its own PR with before/after shots at the four sizes.

### What the gate became, against §7

- **M4 counts PANELS**, meaning fixed elements holding 3 or more controls, by AREA (over half the screen), not by
  height. A full-height side panel a third of the screen wide is the tablet layout and works. A tool's own fixed
  drawing area is a stage, not a panel.
- **M5 judges only canvases on screen.** Several pages size a canvas when it scrolls into view, and an off-screen
  canvas with its HTML default size is not a fault.
- **Fonts load.** The gate waits for `document.fonts.ready`, because with fallback fonts the index page
  overflows by 21 px that the real fonts do not.
- **M8 (SVG text under 8 px) is reported only**, until the diagram-label work (PR D) lands.

## 9. The raw table (from `mobile-audit-report.mjs`)

The overflow column is in px, at phone / outer / inner upright / inner sideways. "position" in the fold column
means the reading position moved. In the blur column, only canvases under the site's 2× cap are counted.

| # | page | tier | severity | score | overflow (ph/out/in-up/in-side) | text<10 | taps<44 | fixed>20% | canvas blur | fold |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `defining-durability.html` | 1 | 191 | 573 | 0/0/0/0 | 3 | 27 | 0 | 10 | position |
| 2 | `knitting-machines.html` | 1 | 169 | 507 | 0/0/132/0 | 71 | 221 | 0 | 0 | overflow |
| 3 | `cards.html` | 2 | 117 | 351 | 0/5/0/0 | 3 | 27 | 0 | 0 | blur, overflow |
| 4 | `narrow-webbing.html` | 1 | 111 | 333 | 0/0/0/0 | 6 | 246 | 0 | 0 | ok |
| 5 | `color-change.html` | 1 | 99 | 297 | 0/0/0/0 | 2 | 37 | 0 | 0 | blur, position |
| 6 | `smart-textiles.html` | 1 | 96 | 288 | 0/0/0/0 | 1 | 16 | 0 | 0 | position |
| 7 | `bug.html` | 2 | 92 | 276 | 0/0/0/0 | 59 | 46 | 3 | 0 | ok |
| 8 | `yarn-characterization.html` | 1 | 66 | 198 | 0/0/0/0 | 0 | 140 | 0 | 0 | ok |
| 9 | `weave.html` | 2 | 62 | 186 | 0/0/0/0 | 0 | 43 | 2 | 0 | ok |
| 10 | `plot.html` | 2 | 60 | 180 | 0/0/0/0 | 0 | 53 | 2 | 0 | ok |
| 11 | `smart-textiles-atoms.html` | 1 | 49 | 147 | 0/0/0/0 | 118 | 152 | 0 | 0 | ok |
| 12 | `frame.html` | 2 | 48 | 144 | 0/0/0/0 | 0 | 30 | 3 | 0 | ok |
| 13 | `marble.html` | 2 | 48 | 144 | 0/0/0/0 | 0 | 48 | 3 | 0 | ok |
| 14 | `lantern.html` | 2 | 47 | 141 | 0/0/0/0 | 17 | 43 | 0 | 0 | position |
| 15 | `cage.html` | 2 | 43 | 129 | 0/0/0/0 | 0 | 38 | 2 | 0 | ok |
| 16 | `bloom.html` | 2 | 40 | 120 | 0/0/0/0 | 1 | 15 | 1 | 0 | ok |
| 17 | `zh/dyeing.html` | 1 | 39 | 117 | 0/0/0/0 | 6 | 22 | 0 | 0 | position |
| 18 | `zh/textile-101.html` | 1 | 35 | 105 | 0/0/0/0 | 7 | 19 | 0 | 0 | position |
| 19 | `textile-stretch-simulator.html` | 1 | 34 | 102 | 0/0/0/0 | 7 | 22 | 0 | 0 | position |
| 20 | `shape-editor.html` | 3 | 99 | 99 | 0/0/0/0 | 0 | 27 | 0 | 2 | blur |
| 21 | `hanabi.html` | 2 | 30 | 90 | 0/0/0/0 | 0 | 77 | 0 | 0 | position |
| 22 | `dyeing.html` | 1 | 27 | 81 | 0/0/0/0 | 0 | 21 | 0 | 0 | position |
| 23 | `quantifying-comfort.html` | 1 | 26 | 78 | 0/0/0/0 | 0 | 29 | 0 | 0 | blur |
| 24 | `tile.html` | 2 | 24 | 72 | 0/0/0/0 | 0 | 31 | 0 | 0 | position |
| 25 | `zh/glossary.html` | 1 | 24 | 72 | 0/0/0/0 | 3 | 8 | 0 | 0 | ok |
| 26 | `textile-101.html` | 1 | 23 | 69 | 0/0/0/0 | 0 | 18 | 0 | 0 | position |
| 27 | `flower.html` | 3 | 68 | 68 | 0/0/0/0 | 19 | 17 | 3 | 0 | ok |
| 28 | `textile-gauge-reader.html` | 3 | 61 | 61 | 14/14/14/14 | 0 | 5 | 0 | 0 | overflow |
| 29 | `artist-tracker.html` | 2 | 20 | 60 | 0/0/0/0 | 0 | 26 | 0 | 0 | ok |
| 30 | `print.html` | 3 | 52 | 52 | 0/0/0/0 | 0 | 37 | 2 | 0 | ok |
| 31 | `dress.html` | 3 | 50 | 50 | 532/461/310/0 | 0 | 14 | 0 | 0 | overflow, position |
| 32 | `skirt.html` | 3 | 50 | 50 | 401/329/179/0 | 0 | 7 | 0 | 0 | overflow, position |
| 33 | `smart-textiles-study.html` | 1 | 15 | 45 | 0/0/0/0 | 1 | 5 | 0 | 0 | ok |
| 34 | `conductive-trace-resistance.html` | 1 | 14 | 42 | 0/0/0/0 | 0 | 13 | 0 | 0 | position |
| 35 | `field-notes.html` | 1 | 14 | 42 | 0/0/0/0 | 0 | 5 | 0 | 0 | position |
| 36 | `hand.html` | 2 | 14 | 42 | 0/0/0/0 | 0 | 2 | 0 | 0 | position |
| 37 | `projects/3d-knit-sensor-system.html` | 1 | 14 | 42 | 0/0/0/0 | 0 | 8 | 0 | 0 | position |
| 38 | `projects/thermochromic-collection.html` | 1 | 14 | 42 | 0/0/0/0 | 0 | 8 | 0 | 0 | position |
| 39 | `about.html` | 1 | 12 | 36 | 0/0/0/0 | 0 | 5 | 0 | 0 | ok |
| 40 | `functional-fibers-e-textiles-wearables.html` | 1 | 12 | 36 | 0/0/0/0 | 0 | 7 | 0 | 0 | ok |
| 41 | `index.html` | 1 | 12 | 36 | 0/0/0/0 | 0 | 5 | 0 | 0 | ok |
| 42 | `projects/integrated-electronics-footwear.html` | 1 | 12 | 36 | 0/0/0/0 | 0 | 8 | 0 | 0 | ok |
| 43 | `projects/patent-us11890850b2.html` | 1 | 12 | 36 | 0/0/0/0 | 0 | 10 | 0 | 0 | ok |
| 44 | `projects/vsm-base-layer-suit.html` | 1 | 12 | 36 | 0/0/0/0 | 0 | 9 | 0 | 0 | ok |
| 45 | `knit-lab.html` | 3 | 30 | 30 | 0/0/0/0 | 0 | 17 | 0 | 2 | position |
| 46 | `scene.html` | 2 | 10 | 30 | 0/0/0/0 | 1 | 5 | 0 | 0 | ok |
| 47 | `lab.html` | 3 | 26 | 26 | 0/0/0/0 | 0 | 23 | 0 | 0 | ok |
| 48 | `bloom-texture-lab.html` | 3 | 22 | 22 | 31/0/0/0 | 0 | 19 | 0 | 0 | ok |
| 49 | `flower-saved.html` | 3 | 12 | 12 | 0/0/0/0 | 0 | 1 | 0 | 0 | ok |
| 50 | `viewport.html` | 3 | 0 | 0 | 0/0/0/0 | 0 | 0 | 0 | 0 | ok |


Per-page detail (every finding, with selectors) is printed by `node tools/mobile-audit-report.mjs <audit dir>`.
