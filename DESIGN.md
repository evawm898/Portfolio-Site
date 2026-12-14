# DESIGN.md — the site's one design system

Every page on eva-maskalenko.com is built from this system. The numbers live in
**`tokens.css`** (one file, linked first by every page); this document is the
rulebook. A new page or a new panel builds from these tokens and these rules — it
does not bring its own palette.

## Type

| Role | Family | Token |
|---|---|---|
| Headings, titles, display | **Fraunces** | `--type-serif` |
| Body, UI, controls, read-outs | **IBM Plex Mono** | `--type-mono` |

Retired, not to be reintroduced: Playfair Display, Space Mono, Montserrat,
IBM Plex Sans.

The Google Fonts link every page uses (add `;700` to Plex Mono only where a page
genuinely sets bold mono):

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,300;9..144,500;9..144,600&family=IBM+Plex+Mono:wght@400;500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="tokens.css">
```

Exception by design: the `/cards` deck builder lets a visitor pick any Google
family for the CARDS they are making. That is artwork; the page around it uses
the two families above.

## Colour

### Neutrals

| Token | Hex | Use | Contrast on ground |
|---|---|---|---|
| `--color-ground` | `#060707` | page background | — |
| `--color-raised` | `#0C0E0E` | panels, cards, inputs | — |
| `--color-line` | `#232727` | hairlines, borders | — |
| `--color-line-strong` | `#34393A` | emphasised borders, tracks | — |
| `--color-faint` | `#565F5F` | em-dash separators, disabled, large meta | 3.07 |
| `--color-dim` | `#8B9494` | secondary text, captions, labels | 6.49 |
| `--color-ink-2` | `#A7AFAF` | body copy one step down | 9.02 |
| `--color-ink` | `#E9ECEC` | primary text | 16.97 |

On screens ≤ 600 px, `dim` steps up to `#A7AFAF` and `faint` to `#8B9494`
(both still palette values) — `tokens.css` does this, pages do not.

### Petrol family

| Token | Hex | Use | Contrast on ground |
|---|---|---|---|
| `--color-deep` | `#1C6B6B` | button fills, rules, selection | 3.23 (not a text colour) |
| `--color-petrol` | `#2FA3A3` | links, active states, eyebrows | 6.62 |
| `--color-seafoam` | `#6FB7AE` | section numbers, "No. 0x" | 8.70 |

Ink on a deep button fill is 5.25:1.

### Companions — diagrams, data and tool artwork ONLY

| Token | Hex |
|---|---|
| `--color-plum` | `#A98CC8` |
| `--color-indigo` | `#7880D8` |
| `--color-mint` | `#B3DBB4` |

**Never text.** They exist so a diagram or a data plot can tell more than two
things apart without leaving the system.

## Rules

1. **Text is only** ink, ink-2, dim, faint, petrol or seafoam. No other text
   colour — no red, no burgundy, no rust, no amber, no companion. One
   exception, **inverse text**: ground may be the text colour of a *control*
   (a button, link, chip or tab) that is filled with **petrol or ink** — an
   active chip. Nowhere else: not on a deep fill (text on deep is ink, rule 5),
   not on a panel, not on a non-control.
2. **Errors and warnings are not coloured text.** They are ink (or dim) text
   carrying a glyph or a word that says what they are (`! too dense`,
   `✕ refused`), optionally on a raised panel with a line-strong border. Colour
   may reinforce a state (a plum marker, a deep rule); it never carries it alone.
3. **Em-dash separators** (`—` between items in a meta line) are faint.
4. **Faint is not body text.** At 3.07:1 it is for separators, disabled
   controls and meta set at a large size.
5. **Deep is never text.** It is a fill or a rule. Text on it is ink.
6. **Petrol vs plum is the closest pair for red-green colour blindness.** When
   both appear in one picture, neither is ever the only cue: pair each with a
   shape, a dash pattern, a fill/outline difference or a label.
7. **Fibre convention.** An undyed fibre is drawn as an ink outline with no
   fill. A dyed fibre is always filled.
8. **Never use sage `#A6CE97` alongside mint.** They read as one colour.
9. **Chrome vs artwork.** Page chrome — panels, controls, buttons, labels,
   read-outs, navigation, type — always uses tokens. Generator artwork drawn
   INSIDE a tool's canvas / WebGL view / exported file may keep its own colours.
   The boundary is the drawing surface: everything in the DOM around it is
   chrome. Editor marks drawn on the canvas (drag handles, selection outlines)
   count as artwork until a page is migrated deliberately, because several
   gates measure them.
10. **Material colours are content** (Eva, Nov 5). When a diagram depicts a
    real material in its real colour — copper, rust, thermochromic pigment
    states — that colour stays as artwork, the same as generator art.
    Companions are for ABSTRACT categories (a state, a class, a series), never
    for depicting a material. A copper trace is drawn copper; "strained" is
    drawn plum. The rule covers marks, never text: a material name in a
    caption is still ink.
11. **Machine conventions are not design.** Colours a downstream machine
    reads — e.g. a laser cutter's red-cut / blue-score in an exported SVG —
    stay what the machine expects.

## Loading

- Every page links `tokens.css` **first**, before its own stylesheet.
- This is checked, not hoped: `node tools/verify-site-palette.mjs` (CI: `site-palette`, every PR) loads every
  shipped page at 1280 and 390 px and fails on a missing or late `tokens.css` link, a token that does not
  compute to the table above, a page ground outside ground/raised, or chrome text outside the six text
  tokens (inverse text allowed per rule 1). A finding that is a design ruling rather than a bug is declared
  in **Declared exceptions** below — the gate reads those tables, there is no list in the tool — and an
  exception that stops being needed fails the run too.
- It also covers the pages that are published but not part of the site: every HTML page under `tools/` and
  `docs/` must be `noindex`, and `textile-gauge-reader/frontend/index.html` (the dev copy) must redirect
  to `/textile-gauge-reader` anywhere but localhost.
- Page stylesheets read `var(--color-*)` / `var(--type-*)`. A page may keep
  local aliases (`--bl-ink: var(--color-ink)`) but never a local hex for a
  chrome colour.
- `styles.css` keeps its legacy names (`--black`, `--ink-dim`, `--petrol`,
  `--petrol-bright` …) as aliases onto the tokens during migration, so the
  long-form pages need no markup change beyond the link. Note the legacy
  `--petrol` is the DEEP fill and `--petrol-bright` is today's petrol — the
  prefixed token names exist so that confusion does not spread.

## Declared exceptions

The gate (`tools/verify-site-palette.mjs`) reads the tables in this section. A page
or surface listed here is held to what is declared, and an entry that no page needs
any more fails the run. A new entry is a ruling, not a choice a session makes.

### Light pages

The system is dark. Two pages ship light (Eva, Nov 5 and Nov 6): **`/cards`**, a
print-design tool whose preview reads as paper, and **`/textile-gauge-reader`**, a
photo-analysis tool read against a white sheet. A light page uses the system's
TYPE and PETROL family and ONE light neutral set — the **light set** below, not
colours of its own.

| Page | Why |
|---|---|
| `cards.html` | print-design tool; the preview reads as paper |
| `textile-gauge-reader.html` | photo-analysis tool read against a white sheet |

On a light page the gate holds the page ground to a light ground and chrome text
to a light text. A surface that is itself dark (an image viewer, an overlay on
one) takes the dark system's six text tokens, as on any dark page. White text is
allowed only on a deep fill.

### Light set

| Token | Hex | Use |
|---|---|---|
| `--light-paper` | `#FAF8F4` | page ground |
| `--light-raised` | `#FFFFFF` | panels, inputs |
| `--light-ink` | `#17191A` | primary text |
| `--light-ink-2` | `#5C6363` | secondary text |
| `--light-faint` | `#8B9494` | captions, meta |
| `--light-petrol` | `#177A7A` | links, eyebrows, active states (4.8:1 on paper) |
| `--light-on-deep` | `#FFFFFF` | text on a deep fill |

### Artwork surfaces

Rule 9 puts the drawing surface outside the chrome. These two pages ARE their
drawing surface: the ground the page sits on is the artwork's, not a token.

| Page | Surface | Hex | Why |
|---|---|---|---|
| `plot.html` | the page ground | `#000000` | the drawing's own ground; its polarity setting decides black or white |
| `scene.html` | the page ground | `#08090B` | the ambient scenes' own ground; the section has its own identity |

## Mobile exceptions

The mobile gate (`tools/verify-site-mobile.mjs`, CI `site-mobile`) reads the two tables in this section. It loads every
shipped page in WebKit as a phone (390 × 844, and the iPhone Duo's 466 × 678, 626 × 890 and 890 × 626), sweeps
360–960 px and runs a fold test; its header defines the clauses M1–M7. These tables are the Dec 14 audit's findings
(`docs/mobile-audit.md`), declared so the gate landed green **before** the fixes (Eva's ruling). Held both ways: a page
may not get worse than its ceiling, and a row whose clause now reads 0 fails the run, so **every fix PR deletes its own
rows** and the list only shrinks. A new row is a ruling, not a choice a session makes.

### Not held to the mobile gate

Tier 3: Eva ruled (Dec 14) that these are not fixed for phones. Measured and reported, never failed. A page here
that starts passing every clause fails the run until its row is removed.

| Page | Why |
|---|---|
| `bloom-texture-lab.html` | tier 3 — texture prototype |
| `dress.html` | tier 3 — dress-shell write-up |
| `flower-saved.html` | tier 3 |
| `flower.html` | tier 3 — the flower generator |
| `knit-lab.html` | tier 3 — simulator spike |
| `lab.html` | tier 3 |
| `print.html` | tier 3 — posing stage |
| `shape-editor.html` | tier 3 |
| `skirt.html` | tier 3 — skirt-panel write-up |
| `textile-gauge-reader.html` | tier 3 — a light page with its own backend |

### Held to a ceiling

The value is the page's worst over every size the gate measures (M1 in px, the rest a count). The reason is the
audit's evidence, shortened. An M1 ceiling carries headroom of max(4 px, 10 %) over what was measured: an overflow in px moves by a few px between
the dev box's and CI's font rendering (cards read 5 px here, 7 px in CI), and only a WORSE page should fail. A reason starting **intermittent:** marks a finding measured both present and absent on one tree (load
timing); it may not exceed its ceiling, but reading 0 does not fail the run.

| Page | Clause | Ceiling | Why |
|---|---|---|---|
| `about.html` | `M3` | `4` | controls under 24 px: site nav links 33×22 (shared chrome, PR B) |
| `artist-tracker.html` | `M3` | `19` | controls under 24 px: a.back-link 115×18; button.chip 106×20 |
| `artist-tracker.html` | `M7` | `4` | form controls under 16 px: (13px, 11px) |
| `bloom.html` | `M2` | `1` | text under 10 px: (min 9.5px) summary |
| `bloom.html` | `M3` | `4` | controls under 24 px: label 73×14; input#petalCount 216×18 |
| `bloom.html` | `M4` | `1` | a panel over half the screen: aside.bl-panel 96%×64% |
| `bloom.html` | `M7` | `3` | form controls under 16 px: (11px) |
| `bug.html` | `M2` | `59` | text under 10 px: (min 8px) span.bg-wl-tag; span.bg-wl-name |
| `bug.html` | `M3` | `17` | controls under 24 px: input#bodySize 336×20; input#bodyWidth 336×20 |
| `bug.html` | `M7` | `4` | form controls under 16 px: (11px) |
| `cage.html` | `M3` | `12` | controls under 24 px: input#widthMm 336×20; input#heightMm 336×20 |
| `cage.html` | `M7` | `6` | form controls under 16 px: (11px) |
| `cards.html` | `M1` | `9` | scrolls sideways: +5px (measured 5 px; ceiling +max(4 px, 10 %) for font rendering) |
| `cards.html` | `M2` | `3` | text under 10 px: (min 9px) button.cd-font-cat |
| `cards.html` | `M3` | `19` | controls under 24 px: site nav links 33×22 (shared chrome, PR B) |
| `cards.html` | `M5` | `1` | canvas under the 2× cap: by design: the preview canvases keep the 825 px print backing at any zoom |
| `cards.html` | `M7` | `4` | form controls under 16 px: (10px) |
| `color-change.html` | `M2` | `2` | text under 10 px: (min 8.333333px) sub; sub |
| `color-change.html` | `M3` | `8` | controls under 24 px: site nav links 33×22 (shared chrome, PR B) |
| `conductive-trace-resistance.html` | `M3` | `7` | controls under 24 px: site nav links 33×22 (shared chrome, PR B) |
| `defining-durability.html` | `M2` | `3` | text under 10 px: (min 9.5px) b |
| `defining-durability.html` | `M5` | `1` | intermittent: the snag canvas is drawn before its width settles (600 px backing on 408 px) and redrawn only on a window resize or when it plays |
| `defining-durability.html` | `M3` | `6` | controls under 24 px: site nav links 33×22 (shared chrome, PR B) |
| `dyeing.html` | `M1` | `24` | scrolls sideways: 920:+20 (measured 20 px; ceiling +max(4 px, 10 %) for font rendering) |
| `dyeing.html` | `M3` | `12` | controls under 24 px: site nav links 33×22 (shared chrome, PR B) |
| `field-notes.html` | `M3` | `4` | controls under 24 px: site nav links 33×22 (shared chrome, PR B) |
| `frame.html` | `M3` | `13` | controls under 24 px: input#width 336×20; input#height 336×20 |
| `frame.html` | `M7` | `5` | form controls under 16 px: (11px) |
| `functional-fibers-e-textiles-wearables.html` | `M3` | `6` | controls under 24 px: site nav links 33×22 (shared chrome, PR B) |
| `hanabi.html` | `M3` | `15` | controls under 24 px: a.hb-back 46×17; label.hb-check 316×18 |
| `hanabi.html` | `M7` | `33` | form controls under 16 px: (11px) |
| `hand.html` | `M3` | `1` | controls under 24 px: a.hd-back 50×19 |
| `index.html` | `M3` | `4` | controls under 24 px: site nav links 33×22 (shared chrome, PR B) |
| `knitting-machines.html` | `M1` | `146` | scrolls sideways: +132px div.km-fig.km-garment > div.km-scroll > svg (measured 132 px; ceiling +max(4 px, 10 %) for font rendering) |
| `knitting-machines.html` | `M2` | `71` | text under 10 px: (min 8.64px) a; a |
| `knitting-machines.html` | `M3` | `54` | controls under 24 px: site nav links 33×22 (shared chrome, PR B) |
| `knitting-machines.html` | `M7` | `8` | form controls under 16 px: (12px) |
| `lantern.html` | `M2` | `17` | text under 10 px: (min 9px) button.ln-preset.is-on; button.ln-preset |
| `lantern.html` | `M3` | `26` | controls under 24 px: button#resetAll.ln-btn.ln-btn--sm 46×19; input#points 352×20 |
| `lantern.html` | `M7` | `3` | form controls under 16 px: (11px) |
| `marble.html` | `M3` | `19` | controls under 24 px: button.mb-swatch.is-on 22×22; button.mb-swatch 22×22 |
| `marble.html` | `M7` | `4` | form controls under 16 px: (11px) |
| `narrow-webbing.html` | `M2` | `6` | text under 10 px: (min 9.36px) span.nw-typ; span.nw-typ |
| `narrow-webbing.html` | `M3` | `47` | controls under 24 px: site nav links 33×22 (shared chrome, PR B) |
| `narrow-webbing.html` | `M7` | `1` | form controls under 16 px: (12px) |
| `plot.html` | `M3` | `39` | controls under 24 px: summary 330×18; input#gridFile 235×23 |
| `plot.html` | `M4` | `2` | a panel over half the screen: div#plot-left 72%×93% |
| `plot.html` | `M7` | `12` | form controls under 16 px: (11.52px) |
| `projects/3d-knit-sensor-system.html` | `M3` | `7` | controls under 24 px: site nav links 33×22 (shared chrome, PR B) |
| `projects/integrated-electronics-footwear.html` | `M3` | `7` | controls under 24 px: site nav links 33×22 (shared chrome, PR B) |
| `projects/patent-us11890850b2.html` | `M3` | `7` | controls under 24 px: site nav links 33×22 (shared chrome, PR B) |
| `projects/thermochromic-collection.html` | `M3` | `7` | controls under 24 px: site nav links 33×22 (shared chrome, PR B) |
| `projects/vsm-base-layer-suit.html` | `M3` | `7` | controls under 24 px: site nav links 33×22 (shared chrome, PR B) |
| `quantifying-comfort.html` | `M3` | `8` | controls under 24 px: site nav links 33×22 (shared chrome, PR B) |
| `scene.html` | `M2` | `1` | text under 10 px: (min 9.504001px) span.scene-nav__arrow |
| `smart-textiles-atoms.html` | `M1` | `30` | scrolls sideways: 720:+26 760:+6 (measured 26 px; ceiling +max(4 px, 10 %) for font rendering) |
| `smart-textiles-atoms.html` | `M2` | `118` | text under 10 px: (min 9.5px) span.z; span.z |
| `smart-textiles-atoms.html` | `M3` | `15` | controls under 24 px: site nav links 33×22 (shared chrome, PR B) |
| `smart-textiles-study.html` | `M2` | `2` | text under 10 px: (min 6.72px) span.dot |
| `smart-textiles-study.html` | `M3` | `4` | controls under 24 px: site nav links 33×22 (shared chrome, PR B) |
| `smart-textiles.html` | `M2` | `1` | text under 10 px: (min 9.583333px) sub |
| `smart-textiles.html` | `M3` | `15` | controls under 24 px: site nav links 33×22 (shared chrome, PR B) |
| `textile-101.html` | `M3` | `17` | controls under 24 px: site nav links 33×22 (shared chrome, PR B) |
| `textile-stretch-simulator.html` | `M2` | `7` | text under 10 px: (min 9px) span |
| `textile-stretch-simulator.html` | `M3` | `10` | controls under 24 px: site nav links 33×22 (shared chrome, PR B) |
| `tile.html` | `M3` | `12` | controls under 24 px: button.tl-btn.tl-btn--sm 34×19; button.tl-btn.tl-btn--sm 21×19 |
| `weave.html` | `M3` | `12` | controls under 24 px: a.wv-back 46×17; input#shafts 340×20 |
| `weave.html` | `M7` | `12` | form controls under 16 px: (11px) |
| `yarn-characterization.html` | `M3` | `46` | controls under 24 px: site nav links 33×22 (shared chrome, PR B) |
| `yarn-characterization.html` | `M7` | `8` | form controls under 16 px: (14px, 13px) |
| `zh/dyeing.html` | `M2` | `6` | text under 10 px: (min 8.8px) span.lang-mark; span.lang-mark |
| `zh/dyeing.html` | `M3` | `13` | controls under 24 px: site nav links 33×22 (shared chrome, PR B) |
| `zh/glossary.html` | `M2` | `3` | text under 10 px: (min 8.8px) span.lang-mark; span.lang-mark |
| `zh/glossary.html` | `M3` | `7` | controls under 24 px: site nav links 33×22 (shared chrome, PR B) |
| `zh/textile-101.html` | `M2` | `7` | text under 10 px: (min 8.8px) span.lang-mark; span.lang-mark |
| `zh/textile-101.html` | `M3` | `18` | controls under 24 px: site nav links 33×22 (shared chrome, PR B) |

## Errors and warnings

Ink (or dim) text with a glyph: `!` for a warning, `✕` for a refusal or an
error. A raised panel with a line-strong rule may hold it. Plum is allowed as a
non-text marker beside it (a dot, a bar), never as the text colour and never
as the only cue.
