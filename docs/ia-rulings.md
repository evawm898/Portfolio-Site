# Site structure — rulings sheet

Dec 20, 2026. **Ruled the same day (next section); nothing on the site has changed yet.** The evidence behind every row (titles, inbound links,
edit dates, maturity) is in `docs/ia-audit.md`. Answer the twelve questions at the bottom, by number, with one word
each. Rows that carry no question are my recommendation, and stand unless you say otherwise. Rows with a question number are
the NEEDS EVA bucket.

**Visibility** means: **public** (indexed, reachable from the nav or a section page), **notebook** (unlisted, reached
only from one footer link), **hidden** (noindex, linked from nothing, reached by URL; this is where every tool is today).

## Rulings (Eva, Dec 20)

Answered by number: **1 workshop · 2 yes · 3 no · 4 no · 5 yes · 6 workshop · 7 yes · 8 blank · 9 yes · 10 blank ·
11 generative · 12 yes.** Where a ruling and the table below disagree, the ruling wins.

| # | Ruling | What it means for the site |
|---|---|---|
| 1 | **Workshop** | The section formerly called "Lab" is the Workshop. It needs an index page. |
| 2 | Retire `/lab`: **yes** | `lab.html` goes. "Three Ways to Build a Textile Circuit" and "Embedded Wire", the two components published nowhere else, go to On the bench first. |
| 3 | Show Flower: **no** | `flower.html` and `flower-saved.html` stay hidden. |
| 4 | Show the dress project: **no** | `dress.html`, `skirt.html` and `shape-editor.html` stay hidden. |
| 5 | Take No. 04 off the index: **yes** | The No. 04 card leaves `field-notes.html` until the note is written; the page stays, hidden. |
| 6 | Knit Lab: **workshop** | Workshop › Textile tools, hidden (rough). Its title and site nav call it a Field Note today. |
| 7 | Lift noindex on part 00 and the study: **yes** | `smart-textiles-atoms.html` and `smart-textiles-study.html` become public. |
| 8 | *(blank)* | **Measured instead:** the backend answered `GET /health` with `{"status":"ok"}` (HTTP 200), after a **42 s** cold start (Render's free tier sleeps when idle). By the row's own rule the gauge reader is public. Its first analysis after a quiet spell takes most of a minute, and the page is rough and desktop only. Say "hide" to overrule. |
| 9 | noindex the artist tracker: **yes** | `artist-tracker.html` gains noindex. The password gate stays. |
| 10 | *(blank)* | No chess-set photos yet. About › Objects is left out until they exist. |
| 11 | **generative** | Cage, Lantern and Tile sit under Generative art. |
| 12 | Draft a bio: **yes** | Drafted in `docs/about-bio-draft.md`, from the case studies only, for you to edit. Not on the site. |

**Not done yet:** none of the above has been applied to a page. Applying it is one change to the nav, the footer,
noindex on several pages, a new Workshop index and the Field Notes index, and waits on your go-ahead.

## The proposed structure

- **Work**: the five case studies under `/projects/`, on the home page as now.
- **Field Notes**: notes No. 01–11, Textile 101 ("Basics") and the interactives, on the Field Notes index as now.
- **Workshop** (the working name for "Lab"; question 1): the tools, in four groups. It needs an index page of its own,
  which does not exist yet.
  - Generative art
  - Textile tools
  - Cards & games
  - Scenes
  - On the bench: a short list of ideas, with no pages (below)
- **About**: a short bio, Objects (chess sets), Off the clock (cat paintings, a placeholder) and Contact.
- **Notebook**: unlisted, one link in the footer. Hand and the artist tracker. The tracker's password gate stays.

## Rulings table

| Page | Current state | Proposed section | Proposed visibility | Question for Eva |
|---|---|---|---|---|
| `index.html` | public, in nav (Work); polished | Work (home) | public | |
| `projects/3d-knit-sensor-system.html` | public; polished | Work | public | |
| `projects/integrated-electronics-footwear.html` | public; polished | Work | public | |
| `projects/vsm-base-layer-suit.html` | public; polished | Work | public | |
| `projects/patent-us11890850b2.html` | public; polished | Work | public | |
| `projects/thermochromic-collection.html` | public; polished | Work | public | |
| `field-notes.html` | public, in nav; polished | Field Notes (index) | public | |
| `yarn-characterization.html` | public, No. 01; usable | Field Notes | public | |
| `quantifying-comfort.html` | public, No. 02; polished | Field Notes | public | |
| `defining-durability.html` | public, No. 03; polished | Field Notes | public | |
| `functional-fibers-e-textiles-wearables.html` | public, No. 04; **stub** ("Coming Soon") | Field Notes | hidden until written | 5 |
| `textile-stretch-simulator.html` | public, No. 05; polished | Field Notes (interactive) | public | |
| `conductive-trace-resistance.html` | public, No. 06; polished | Field Notes (interactive) | public | |
| `color-change.html` | public, No. 07; polished | Field Notes (interactive) | public | |
| `dyeing.html` (+ `zh/dyeing.html`) | public, No. 08; polished | Field Notes (interactive) | public | |
| `smart-textiles.html` | public, No. 09; polished | Field Notes (interactive) | public | |
| `smart-textiles-atoms.html` | noindex, but linked from the Field Notes index; usable | Field Notes (No. 09, part 00) | public | 7 |
| `smart-textiles-study.html` | noindex, linked from No. 09; usable | Field Notes (No. 09, study) | public | 7 |
| `knitting-machines.html` | public, No. 10; polished | Field Notes (interactive) | public | |
| `narrow-webbing.html` | public, No. 11; polished | Field Notes (interactive) | public | |
| `textile-101.html` (+ `zh/textile-101.html`, `zh/glossary.html`) | public, Basics; polished | Field Notes (Basics) | public | |
| `knit-lab.html` | hidden; carries the site nav and calls itself a Field Note; rough spike | Workshop › Textile tools | hidden | 6 |
| `bloom.html` | hidden; usable (stale subtitle) | Workshop › Generative art | public | |
| `plot.html` | hidden; usable | Workshop › Generative art (with Bloom) | public | |
| `print.html` | hidden; rough | Workshop › Generative art (with Bloom) | hidden | |
| `bloom-texture-lab.html` | hidden; rough prototype | Workshop › Generative art | hidden | |
| `flower.html` | hidden; usable; replaced by Bloom | Workshop › Generative art | hidden | 3 |
| `flower-saved.html` | hidden; public gallery anyone can save to | Workshop › Generative art (with Flower) | follows Flower | 3 |
| `bug.html` | hidden; usable | Workshop › Generative art | public | |
| `frame.html` | hidden; usable | Workshop › Generative art | public | |
| `marble.html` | hidden; usable | Workshop › Generative art | public | |
| `cage.html` | hidden; usable | Workshop › Generative art | public | 11 |
| `lantern.html` | hidden; polished | Workshop › Generative art | public | 11 |
| `tile.html` | hidden; usable | Workshop › Generative art | public | 11 |
| `weave.html` | hidden; usable | Workshop › Textile tools | public | |
| `textile-gauge-reader.html` | hidden; rough; needs its separate backend | Workshop › Textile tools | public if the backend runs, else hidden | 8 |
| `dress.html` | hidden; carries the site nav; rough, untouched since Aug | Workshop › Textile tools (one entry with Skirt and Shape Editor) | hidden | 4 |
| `skirt.html` | hidden; linked only from Dress; rough | Workshop › Textile tools (with Dress) | hidden | 4 |
| `shape-editor.html` | hidden; rough | Workshop › Textile tools (with Dress) | hidden | 4 |
| `cards.html` | hidden; carries the site nav; usable | Workshop › Cards & games | public | |
| `hanabi.html` | hidden; polished | Workshop › Cards & games | public | |
| `scene.html` | hidden; usable | Workshop › Scenes | public | |
| `lab.html` | hidden; an unlisted component sandbox, stale since Aug | none (retire) | hidden | 2 |
| `about.html` | public, in nav; **stub** ("More soon.") | About | public | 12 |
| *(no page)* Objects: laser-cut chess sets | no page or images in the repo | About › Objects | public once photos exist | 10 |
| *(no page)* Off the clock: cat paintings | no page or images in the repo | About › Off the clock | placeholder | |
| *(no page)* Contact | the footer on every site page | About › Contact | public | |
| `hand.html` | hidden; usable; installs as its own app | Notebook | notebook | |
| `artist-tracker.html` | password gate; **not** noindex; usable | Notebook | notebook (gate stays) | 9 |
| `offline.html` | the service worker's fallback page | none (system) | hidden | |
| `viewport.html` | a device diagnostic | none (system) | hidden | |

Making a Workshop page **public** later means lifting its noindex and linking it from the Workshop index. None of that
is done here.

## Questions

1. **What should "Lab" be called?** Workshop / Studio / Instruments. (The current `/lab` is a sandbox, so "Lab" would
   clash.)
2. **Retire the `/lab` sandbox?** yes / no. Most of its components are already in field notes. "Three Ways to Build a
   Textile Circuit" and "Embedded Wire" appear nowhere else, so they would go to On the bench first.
3. **Show Flower in the Workshop beside Bloom?** yes / no. Its saved-designs gallery, where anyone can save, follows the
   same answer.
4. **Show the e-ink dress project (Dress, Skirt, Shape Editor) as one Workshop entry?** yes / no. A no keeps all three
   hidden.
5. **Take Field Note No. 04 off the index until it is written?** yes / no.
6. **Is Knit Lab a Field Note or a Workshop tool?** note / workshop.
7. **Lift noindex on Smart Textiles part 00 and the Study Session?** Both are already linked from public pages.
   yes / no.
8. **Is the gauge reader's analysis backend still running?** yes / no.
9. **Add noindex to the artist tracker?** yes / no. (The gate stays either way.)
10. **Do you have photos of the chess sets for Objects?** yes / no.
11. **Do Cage, Lantern and Tile go under Generative art, or under a fifth group, "Making"?** generative / making.
12. **Should I draft a short bio from the case studies, for you to edit?** yes / no.

## Name options for "Lab"

1. **Workshop**: a room where things get made. It covers generators, textile tools and games alike. My pick.
2. **Studio**: fits generative art; sits less well with weaving and gauge tools.
3. **Instruments**: precise, and fits the tools; colder for the scenes and the card games.

## On the bench (ideas, no pages)

- More ambient scenes (slots 2 and 4–8 in Scene).
- The hand-drawn filigree for Frame, waiting on the drawings.
- Branching joints for Bloom's hydrangea.
- Image to tile (Tile, phase 2).
- Ornamental bands and door infill for Cage (phase 2).
- Two-layer cloth in Weave.
- A yarn-level knit simulator past the Knit Lab spike.

## Sitemap

```
eva-maskalenko.com
│
├── Work  (index.html)                        [nav]
│   ├── 3D Knit Sensor System
│   ├── Integrated Electronics Footwear
│   ├── VSM Base Layer Suit
│   ├── Patent US11890850B2
│   └── Thermochromic Collection
│
├── Field Notes  (field-notes.html)           [nav]
│   ├── Basics: Textile 101  (+ 中文, glossary)
│   ├── Notes: 01 Yarn Characterization · 02 Quantifying Comfort · 03 Defining Durability
│   │          · 04 Functional Fibers (hidden until written, Q5)
│   └── Interactives: 05 Stretch Simulator · 06 Conductive Trace · 07 Color Change
│                     · 08 Dyeing (+ 中文) · 09 Smart Textiles (+ part 00, study)
│                     · 10 Needle by Needle · 11 Pick by Pick
│
├── Workshop  (new index page; name Q1)       [nav]
│   ├── Generative art: Bloom (+ Plot) · Bug · Frame · Marble · Cage · Lantern · Tile
│   │                   [hidden: Print, Bloom Texture Lab, Flower (Q3)]
│   ├── Textile tools:  Weave · Gauge Reader (Q8)
│   │                   [hidden: Knit Lab (Q6), Dress / Skirt / Shape Editor (Q4)]
│   ├── Cards & games:  Cards · Hanabi
│   ├── Scenes:         Scene
│   └── On the bench:   a list, no pages
│
├── About  (about.html)                       [nav]
│   ├── Bio (Q12)
│   ├── Objects: chess sets (Q10)
│   ├── Off the clock: cat paintings (placeholder)
│   └── Contact
│
└── Notebook  (unlisted, one footer link)
    ├── Hand
    └── Artist tracker (password gate)

Not in the IA: offline.html (system), viewport.html (diagnostic), lab.html (retire, Q2)
```

Proposed nav: **Work · Field Notes · Workshop · About**. Footer: add **Notebook**.
