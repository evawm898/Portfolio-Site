# Site information-architecture audit — inventory and findings

Dec 20, 2026. **A proposal only: no nav, link or noindex was changed on any page.** The rulings sheet is
`docs/ia-rulings.md`; the checklist this was run against is `docs/ia-audit-plan.md`.

## How this was measured

- **Which pages.** Every `.html` file that is not under `NOT_DEPLOYED` in `tools/verify-site-palette.mjs` (`docs/`,
  `tools/`, `textile-gauge-reader/frontend/`). This is the same list `tools/pwa/apply-head.mjs` uses, so
  `tools/dress-shell/**` and the gauge reader's dev copy are excluded. **48 English pages.** The three `zh/` pages are
  noted under their English pages, not given rows of their own.
- **Title and noindex.** Read from each page's `<head>`. Noindex is `<meta name="robots">` containing `noindex`. There
  is no `robots.txt`, no `sitemap.xml` and no `_redirects` file, so the meta tag is the only control.
- **In the nav.** The site nav is `<nav class="site-nav">` with three links: Work (`index.html`), About and Field
  Notes. 26 English pages carry it. Only those three pages are *in* it.
- **Inbound links.** Every `href` in every deployed page's `<body>`, resolved. Links built by scripts were also checked
  (`*.js` outside `tools/`); no page builds a link to another page.
- **Broken links.** Every internal `href` (pages and assets) checked against the files on disk. **0 broken.**
- **Last real edit.** The latest commit that touched the page or its own assets (files named after it, such as
  `bloom*.js`, `bloom.css`), with sitewide sweeps left out: the design-system token batches (Nov 5), the mobile tap-target
  pass (Dec 14), the home-screen-app tags (Dec 18), offline pre-caching (Dec 20), the site nav (Aug 5), and the
  field-note index edits that new notes make. Without that filter almost every page reads Dec 18. The clone was
  deepened to full history first: it had been 50 commits deep, and every page then appeared to start on Dec 13.
- **Maturity.** My own read, from opening the page source and its project notes in `CLAUDE.md`:
  **polished** (finished, could be shown today), **usable** (works and is worth showing, has rough edges),
  **rough** (prototype, spike or stale), **stub** (placeholder). "Desktop only" means `DESIGN.md` lists the page as
  tier 3: by Eva's ruling of Dec 14 it is not being fixed for phones.

## Inventory

### Site pages (the three in the nav, and the case studies)

| Page | Title | What it is | noindex | In nav | Linked from | Last real edit | Maturity |
|---|---|---|---|---|---|---|---|
| `index.html` | Eva Maskalenko — Wearable Tech & Materials Design | Home page: hero and the five project "specimens" | no | yes (Work) | 44 pages (site nav, and the back link on every tool) | Aug 4 | polished |
| `about.html` | About — Eva Maskalenko | About page. The whole body is "More soon." plus the footer contact | no | yes | the 26 nav pages | Aug 5 | **stub** |
| `projects/3d-knit-sensor-system.html` | 3D Knit Sensor System | Case study | no | no (under Work) | index, integrated-electronics-footwear | Aug 4 | polished |
| `projects/integrated-electronics-footwear.html` | Integrated Electronics Footwear | Case study | no | no | index, 3d-knit-sensor-system, vsm-base-layer-suit | Aug 4 | polished |
| `projects/vsm-base-layer-suit.html` | VSM Base Layer Suit | Case study | no | no | index, integrated-electronics-footwear, patent | Aug 4 | polished |
| `projects/patent-us11890850b2.html` | Patent US11890850B2 | The patent, with a plain-English summary and the legal abstract folded | no | no | index, thermochromic-collection, vsm-base-layer-suit | Sep 3 | polished |
| `projects/thermochromic-collection.html` | Thermochromic Collection | Case study with process clips (laser-cut squares and rings) | no | no | index, patent | Sep 3 | polished |

### Field Notes

| Page | Title | What it is | noindex | In nav | Linked from | Last real edit | Maturity |
|---|---|---|---|---|---|---|---|
| `field-notes.html` | Field Notes | Index: notes No. 01–11 and Textile 101 ("Basics") | no | yes | the 26 nav pages | Dec 19 | polished |
| `yarn-characterization.html` | Yarn Characterization | No. 01: fibre, count, twist, ply, in five stages, with interactive diagrams | no | no | field-notes, textile-101 (+ zh) | Dec 3 | usable (two marked placeholder slots for images and a "coming" table row) |
| `quantifying-comfort.html` | Quantifying Comfort | No. 02: comfort as measurable properties, with a touch interactive | no | no | field-notes, defining-durability | Nov 13 | polished (one source line reads "[event, date TBD]") |
| `defining-durability.html` | Defining Durability | No. 03: failure modes and durability tests | no | no | field-notes | Nov 13 | polished |
| `functional-fibers-e-textiles-wearables.html` | Untangling Functional Fibers, E-Textiles, and Wearables | No. 04. The body is one section titled "Coming Soon": "Full write-up in progress" | no | no | field-notes, textile-stretch-simulator | Nov 13 | **stub** |
| `textile-stretch-simulator.html` | Textile Stretch Simulator | No. 05, interactive: drag a knit or woven swatch | no | no | field-notes, conductive-trace-resistance, knit-lab | Nov 13 | polished |
| `conductive-trace-resistance.html` | Conductive Trace Resistance | No. 06, interactive: stretch a trace, watch resistance | no | no | field-notes, color-change, smart-textiles, textile-stretch-simulator | Nov 13 | polished |
| `color-change.html` | Color Change | No. 07, interactive: eight colour-change mechanisms | no | no | field-notes, conductive-trace-resistance, dyeing (+ zh), smart-textiles | Nov 13 | polished |
| `dyeing.html` | Dyeing | No. 08, interactive: where colour enters, pigment vs dye, dye classes. Has a Chinese version, `zh/dyeing.html` | no | no (its nav adds a language link) | field-notes, color-change, textile-101, zh/dyeing | Dec 3 | polished |
| `smart-textiles.html` | Smart Textiles | No. 09, interactive: conductive yarns, fabrics, sensors, actuators | no | no | field-notes, knitting-machines, smart-textiles-atoms, smart-textiles-study | Dec 19 | polished |
| `smart-textiles-atoms.html` | Smart Textiles, part 00: Why Things Conduct | Companion chapter to No. 09 | **yes** | no | **field-notes**, smart-textiles, smart-textiles-study | Dec 19 | usable |
| `smart-textiles-study.html` | Smart Textiles: Study Session | Study / quiz page for No. 09 | **yes** | no | smart-textiles, smart-textiles-atoms | Dec 19 | usable |
| `knitting-machines.html` | Needle by Needle | No. 10, interactive: how 3D knitting machines work, with 3D views | no | no | field-notes, narrow-webbing, smart-textiles | Dec 13 | polished |
| `narrow-webbing.html` | Pick by Pick | No. 11, interactive: narrow-fabric needle looms. Modes 3–5 of one section still say they are not drawn yet | no | no | field-notes, knitting-machines | Dec 13 | polished |
| `textile-101.html` | Textile 101 | "Basics": fibres, yarns and structures, the groundwork for the notes. Has `zh/textile-101.html` and a generated glossary, `zh/glossary.html` | no | no (its nav adds a language link) | field-notes, dyeing, knitting-machines, smart-textiles, textile-stretch-simulator, yarn-characterization, zh pages | Dec 3 | polished |

**The Chinese pages** (`zh/textile-101.html`, `zh/dyeing.html`, `zh/glossary.html`) are generated from the English pages,
are indexed, and are reached only through each English page's language link. Their copy was written by a session and
still waits for a native reader (`i18n/README.md`). Maturity: usable.

### Tools and experiments (every one is noindex and none is in the nav)

| Page | Title | What it is | noindex | In nav | Linked from | Last real edit | Maturity |
|---|---|---|---|---|---|---|---|
| `bloom.html` | Parametric Bloom | Parametric flower generator: one printable solid, STL export, scoping, curve editors, textures, inflorescences | yes | no | — | Dec 18 | usable: deep and well tested, with a dense panel. Its subtitle still reads "Phase 1 — the whorl. Placeholder petals; the designed center is phase 2", which is long out of date |
| `bloom-texture-lab.html` | Bloom Texture Lab | Prototype for the bloom's surface textures | yes | no | — | Oct 22 | rough, desktop only |
| `flower.html` | Flower Bloom Generator | The first flower generator: veined petals on a spiral, presets, STL | yes | no | flower-saved | Aug 28 | usable, desktop only. Bloom has replaced it as the active generator |
| `flower-saved.html` | Saved Flower Designs | Public shared gallery of flower designs (Netlify Blobs; anyone can save, and every save is public) | yes | no | flower | Aug 14 | usable, desktop only |
| `plot.html` | Grid Plot | Draws a bloom grid export as white-on-black line art; composition, frame, PNG/SVG export | yes | no | — | Oct 14 | usable |
| `print.html` | Print Line Art | Poses a flower bundle and draws it as line art, with hatch, tone and fan fills | yes | no | — | Sep 6 | rough (staged pipeline, test bundles), desktop only |
| `bug.html` | Parametric Bug | Insect / spider designer, image-to-bug, STL and SVG | yes | no | — | Oct 9 | usable |
| `cage.html` | Parametric Cage | Decorative birdcage, STL and SVG | yes | no | — | Nov 9 | usable |
| `frame.html` | Parametric Frame | Ornamental frames and Gothic windows, relief STL and engraved SVG | yes | no | — | Nov 13 | usable (the ornament layer is still being reworked) |
| `lantern.html` | Paper Star Lantern | Folded paper star lantern: folded and lit views, laser-cut files, instructions | yes | no | — | Oct 23 | polished |
| `marble.html` | Marble | Paper-marbling simulator, shareable by link | yes | no | — | Oct 4 | usable |
| `tile.html` | Tessellation Rollers | Draw one tile, get printable cookie-cutter rollers | yes | no | — | Oct 5 | usable |
| `weave.html` | Weave Draft | Weaving draft and single-layer construction tool, WIF / PDF / CSV | yes | no | — | Oct 1 | usable |
| `textile-gauge-reader.html` | Automatic Textile Gauge Reader (Experimental) | Reads knit gauge from a photo; the analysis runs on a separate backend (`render.yaml`, onrender.com) | yes | no | — | Dec 11 | rough ("Experimental · Unlisted · V0"), desktop only. Whether the backend is still running was not checked |
| `knit-lab.html` | Knit Lab | Yarn-level knit simulator spike (10 × 10 swatch, load / unload) | yes | no | — | Oct 27 | rough (a feasibility spike), desktop only. It carries the site nav and calls itself a Field Note |
| `dress.html` | E-Ink Dress Shell | Write-up of the pipeline for placing e-ink panels on a dress shell | yes | no | — | Aug 22 | rough (not touched since August), desktop only. Carries the site nav |
| `skirt.html` | E-Ink Skirt Panelizer | Panel placement on a bell skirt | yes | no | dress | Aug 22 | rough, desktop only. Carries the site nav |
| `shape-editor.html` | Dress Shape Editor | Browser workflow: upload photos, shape the shell, build a layout library | yes | no | — | Aug 22 | rough, desktop only |
| `cards.html` | Cards | Playing-card deck builder, print-ready PDF / PNG | yes | no | — | Oct 4 | usable. Carries the site nav |
| `hanabi.html` | Hanabi | Hanabi deck designer, firework board, print PDF | yes | no | — | Nov 14 | polished |
| `scene.html` | Scene | Ambient scenes: koi pond in the rain, beach, studio cats. Slots 2 and 4–8 are disabled numbers | yes | no | — | Nov 5 | usable |
| `lab.html` | Lab | **An unlisted component sandbox** (see below) | yes | no | — | Aug 8 | rough, stale, desktop only |

### Personal tools

| Page | Title | What it is | noindex | In nav | Linked from | Last real edit | Maturity |
|---|---|---|---|---|---|---|---|
| `hand.html` | Hand | Handwriting practice for the Apple Pencil; installs as its own app | yes | no | — | Dec 19 | usable |
| `artist-tracker.html` | EM / Ledger | Artist / tattoo-artist shortlist behind a password gate; data in the browser | **no** | no | — | Oct 1 | usable |

### System pages (not part of the IA)

| Page | Title | What it is | noindex | Linked from | Last real edit | Maturity |
|---|---|---|---|---|---|---|
| `offline.html` | Offline | The service worker's fallback page | yes | — (served by `sw.js`) | Dec 20 | polished |
| `viewport.html` | Viewport | Reports screen size, DPR and insets, for device checks | yes | — | Dec 14 | usable (a diagnostic) |

## What `/lab` is today

`lab.html` is titled **"Lab — unlisted"** and says of itself: *"Working sandbox, not linked from the live site or any nav
menu. Each piece below lives in its own named section — reference it by heading or slug when it's ready to move into
the real site."* It holds seven diagram components: Yarn Construction, Covered Yarn — Twist Direction, Functional Fibers /
E-Textiles / Wearables, Three Ways to Build a Textile Circuit, Conductive Printed Ink, Laminated Flexible Trace and
Embedded Wire. It was last worked on Aug 8. Most of these have since moved into field notes: core-spun and covered yarns
are in Yarn Characterization, and printed and laminated traces are in Conductive Trace Resistance and Smart Textiles.
"Three Ways to Build a Textile Circuit" and "Embedded Wire" appear nowhere else.

So `/lab` is a staging area, not a section. A public section called Lab would clash with it, both in the URL and in
the word. The rulings sheet offers three other names.

## Findings

### Orphans (no inbound link from any deployed page)

- **19 of the 22 tool and experiment pages** have no inbound link at all. The other three are no better reached:
  `skirt.html` is linked only from `dress.html`, itself an orphan, and `flower.html` and `flower-saved.html` link only
  to each other. All 22 are noindex. This is deliberate today: they are reached by URL only.
- `hand.html` and `artist-tracker.html`: deliberate.
- `offline.html` and `viewport.html`: system pages, orphaned by design.
- **No public page is an orphan.** Every page without noindex is reachable from the nav.

### Broken internal links

None. All internal `href`s, to pages and to assets, resolve.

### Noindex and linking that disagree

- `smart-textiles-atoms.html` is **noindex but linked from the Field Notes index** (inside the No. 09 card), and from
  No. 09. `smart-textiles-study.html` is noindex and linked from No. 09.
- `artist-tracker.html` has **no noindex**. Its password gate runs in the browser and there is no `robots.txt`, so a
  search engine may index the gate page. The data itself lives in the visitor's own browser and is not in the HTML.
- `knit-lab.html`, `dress.html`, `skirt.html` and `cards.html` carry the public site nav but are noindex and unlinked.
  `knit-lab.html`'s title also says "Field Notes".

### Stubs shown as finished

- **Field Note No. 04** (`functional-fibers-e-textiles-wearables.html`) is listed on the Field Notes index beside
  finished notes, but its body is "Coming Soon".
- **About** is "More soon." It is in the nav on every page.

### Duplicate and overlapping pages

1. **Flower and Bloom.** Two flower generators. Bloom is the active one (Dec 18); Flower was last worked on in August,
   and its saved-designs gallery depends on it.
2. **Dress, Skirt and Shape Editor.** Three pages for one e-ink dress-shell project: a write-up, a skirt panelizer and a
   browser workflow. All were last touched on Aug 22.
3. **Plot and Print.** Both draw line art downstream of the flower generators (Plot from a Bloom grid export, Print from
   a posed bundle). They are stages of one pipeline.
4. **Knit Lab and the Textile Stretch Simulator.** Both simulate knit under stretch. The simulator is a published
   Field Note; Knit Lab is the yarn-level spike behind it.
5. **`/lab` and Field Notes.** The sandbox's components are mostly published already (above).
6. **Bloom Texture Lab and Bloom.** The texture lab is the prototype for Bloom's shipped textures.
7. **Smart Textiles, part 00 and the Study Session.** Companions to No. 09, not duplicates; listed because of the noindex
   disagreement above.

### Stale copy noticed in passing (not changed)

- `bloom.html`: subtitle "Phase 1 — the whorl. Placeholder petals; the designed center is phase 2."
- `quantifying-comfort.html`: a source line reads "[event, date TBD]".

### Objects (chess sets) and Off the clock (cat paintings)

- **No page and no images of laser-cut chess sets exist in the repo.** The only laser-cut images are the thermochromic
  collection's process clips (`assets/thermochromic/laser-cut-*`).
- **No cat paintings exist in the repo.** The two cat images (`docs/img/studio-cat-*.png`) are drawings for the studio
  scene, not paintings.
- **There is no Contact page.** Contact is the footer on every site page (email and LinkedIn).
