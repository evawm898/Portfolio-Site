# Yarn Characterization — restructure audit and proposal

**Status: APPROVED (Eva, Dec 2) and BUILT** — see *As built* directly below. The rest of this document is the
audit and proposal as approved, kept unedited so the record of what was ruled stays legible. It audited the page
as it stood on `main` at `38f3483` (after #573 added §06 *From Spinneret to Texture*). The one-page visual of the
proposed map is `docs/yarn-restructure-map.html` (not linked from the site).

## As built (Dec 2) — where the build differs from the map, and why

The page follows the map block by block. Where it differs, each difference is listed here.

- **Stage 2 is reordered** to remove the two forward references the map's own order kept (F7, F8).
  - Proposed: count, notation, staple, plies.
  - Built: **2.1 filament vs staple · 2.2 counting (+ converter) · 2.3 singles, plies and S/Z · 2.4 notation.**
  - The notation list now comes after plies, and the count table after staple.
- **1.4 gives denier a one-line definition at first use** ("grams per 9,000 m; every count unit is in §2.2"),
  because the approved order puts fineness (stage 1) before counting (stage 2).
- **3.6 is one three-frame figure plus the air-covering animation**, not four frames in one figure.
  - The frames are core-spun, SCY S/Z and DCY.
  - Air covering is an interactive tool with its own controls, so it sits directly under the figure, labelled
    as the fourth way.
- **The torque merge is a state of the twist tool's loop.** It adds *Textured yarn* and *Detorque* buttons;
  Animation 4 is gone. The loop and the YW4 check are in `yarn-twist-ui.js`.
- **The open questions took the map's defaults:**
  - Q1: "drawn covered" is merged into air covering.
  - Q2: twist's effects stay in 3.2.
  - Q3: the jet spec sheet and air calculator are a fold in stage 5.
  - Q4: 1.2 and 1.3 show one-line "Coming" stubs.
  - Q5: the illustrative label is kept.
  - Q6: microfiber leads with 1 dpf.
  - Each is one edit to reverse.
- **New checks.** Each was shown red on a deliberately broken copy, then green:
  - `verify-yarn-characterization.mjs` **YW4**: a textured loop snarls at a low twist, and detorque opens it.
  - `verify-yarn-characterization.mjs` **YR1**: the rail stays off over the hero, then marks stage 2.
  - **YP3** was rewritten. The grids autoplay once, so it now hovers every panel in both grids and records
    `.is-playing`. Single and plied are not dash-drawn, which is why the old dash count was blind to them.
- **Gate adjustments:**
  - The texturing gate opens the "go deeper" folds by their summaries, like a reader.
  - Its widget list loses `torque`.
  - Its label-size check reads `[data-yx] svg text`, the animations it was written for.
- **Scripts:**
  - `yarn-texturing-ui.js` mounts over `<main>`, so the glossary tooltips work page-wide.
  - `yarn-diagrams.js` plays every `[data-yarn-grid]`.
  - `yarn-rail.js` and `yarn-rail.css` are new.
  - The decoder prints a state's name and links to §3.1. `yarn-count.js` `PROCESSES` lost its notes, so the
    definitions live in one place.
- **Textile 101:** four links were retargeted, to `#staple`, `#twist-direction`, `#tex-spin`, and `#units` + `#spec`.

Eva's problem statement: the page feels busy, and it is unclear how the parts line up. Her example is that the
POY/FDY/DTY/ATY "process states" cards in §01 duplicate part 1 of §06, and that the spec at the top of the page
(the §01 spec decoder, whose default is `150D/48F DTY polyester`) uses DTY and false-twist terms long before the
page explains them.

---

## 1 · Audit

### 1.1 The page today, block by block

Lengths are visible words with SVG text stripped, measured from the HTML. The page is about **7,800 words**, and
**§06 alone is 4,300 of them (55 %)**. It holds 12 of the page's 23 figures and tools.

Each block has a code (in the left column), which section 3 uses to say where it goes.

#### Hero (≈ 70 words)

| Code | Block | Diagrams / tools | Terms defined |
|---|---|---|---|
| H.1 | Title, lede ("fiber, count, twist, ply, structure…") | — | — |
| H.2 | Sub-lede: "builds on Textile 101 — Reading a Yarn Spec" | — | — |
| H.3 | "On this page" TOC: 01, 02, 03, **03b**, 04, 05, 06 | — | — |
| H.4 | Header index "No. 01 / 09", tag "Field Notes" | — | — |

#### §01 Units & Terminology (≈ 930 words)

| Code | Block | Diagrams / tools | Terms defined |
|---|---|---|---|
| 01.0 | Intro: the four questions a label answers; "two kinds of count run in opposite directions" | — | — |
| 01a | **Two bordered cards**, direct vs indirect | — | direct count, indirect count, **denier**, **decitex**, **tex**, **Ne**, **Nm** |
| 01a′ | Boxed rule: conversions through tex, plus the 590.5 derivation | — | conversion factors |
| 01b | Count converter tool | relative-diameter circle (√tex) | — |
| 01c | dpf paragraph | — | **filament yarn**, **dpf**, **microfiber (< 1 dpf)** |
| 01c′ | Notation list (150D/48F, 2/150/48, 75D/72F × 2, 2/30s, Nm 48/2), then a note on ply order and take-up | — | ply notation |
| 01d | Spec decoder tool: 7 presets, **default `150D/48F DTY polyester`**. Its output prints a process note from `yarn-count.js` `PROCESS` | — | (decoder output) **POY / FDY / DTY / ATY** a fourth time |
| 01e | "Process states of synthetic filament": **4-column card grid**, then a note | — | **POY, FDY, DTY, ATY** (1st on page) |
| 01f | "Three distinctions that recur": **3 bordered cards** | S/Z static SVG | **filament vs staple**, **single vs plied**, **S vs Z** (1st) |
| 01g | Sources | — | — |

#### §02 Yarn Construction (≈ 95 words; copied from `/lab`)

| Code | Block | Diagrams / tools | Terms defined |
|---|---|---|---|
| 02.0 | Intro: four approaches. Then a muted "plays once on scroll" note | — | **single**, **plied** (2nd), **core-spun**, **drawn covered** |
| 02a | **4-panel animated grid**: single, plied, core-spun, drawn covered. Then a caption line | 4 animations (`yarn-diagrams.js`) | — |

#### §03 Twist (≈ 780 words)

| Code | Block | Diagrams / tools | Terms defined |
|---|---|---|---|
| 03.0 | Intro: twist as the biggest lever; turns vs multiplier | — | — |
| 03a | Counting twist: prose, then a **boxed** tan θ equation, the TM / α<sub>tex</sub> notation list and a measurement note | — | **TPM, TPI**, surface angle, **twist multiplier (TM)**, **α<sub>tex</sub>** |
| 03b | Twist interactive | yarn render, strength-vs-TM chart, 4 gauges, slack-loop "snarl" | hairiness, liveliness (visual) |
| 03c | "What more twist does": 6 entries | — | obliquity loss, **liveliness / snarling**, **crepe**, **ply balancing** |
| 03d | Sources | — | — |

#### §03b Covered Yarn — Twist Direction (≈ 120 words; copied from `/lab`)

| Code | Block | Diagrams / tools | Terms defined |
|---|---|---|---|
| 03b.0 | Intro | — | **covered yarn**, **SCY**, **DCY**, **S/Z (2nd)** |
| 03b.1 | SCY S + SCY Z + DCY panels, then a caption line | 3 animations | — |

#### §04 Strength (≈ 870 words)

| Code | Block | Diagrams / tools | Terms defined |
|---|---|---|---|
| 04.0 | Intro: "strong" is several properties | — | — |
| 04a | Four numbers from one test | — | **tenacity**, **elongation at break**, **initial modulus**, **work of rupture** |
| 04b | Tenacity units tool | — | **cN/dtex, cN/tex, gf/den** |
| 04c | Typical ranges table, then a note on spun yarn | table | — |
| 04d | "What changes it": **two bordered cards** | — | **molecular weight / IV**, **draw ratio + orientation** (1st), **crystallinity, heat setting** (1st), irregularity / CV% |
| 04e | Stress–strain explorer | chart | — |
| 04f | Weakest link: prose and tool | chart | weakest-link effect, gauge length |
| 04g | Sources | — | — |

#### §05 Filament Count & Fineness (≈ 650 words)

| Code | Block | Diagrams / tools | Terms defined |
|---|---|---|---|
| 05.0 | Intro: the same-total-denier rule | — | — |
| 05a | dpf → diameter prose, then 5 effects (stiffness, surface, wicking, wear, colour) | — | **dpf (2nd)**, diameter ∝ √dpf |
| 05b | Same-denier splitter | cross-section pair, ratio bars | — |
| 05c | Microfiber | — | **microfiber (2nd)**, super-/ultra-micro, splittable / dissolvable fibres |
| 05d | Sources | — | — |

#### §06 From Spinneret to Texture (≈ 4,300 words)

| Code | Block | Words | Diagrams / tools | Terms defined |
|---|---|---|---|---|
| 06.0 | Eyebrow "EM / 06 · TEXTURING", h2, tagline, intro, three-tools list, four-outcomes note | 250 | — | cohesion, bulk, stretch, hand (as outcomes) |
| 06.A | Diagram A · Process map | — | grid of 5 stations × 9 processes | — |
| 06.1 | Birth of a filament: melt spinning, quench, spin finish, drawing | 450 incl. 06.1′ | — | **spinneret**, hole = filament, **quench**, **spin finish**, **draw ratio**, **orientation (2nd)** |
| 06.1a | Animation 1 · Drawing | — | animation + slider | — |
| 06.1′ | "The yarn states": **5-column card grid** (POY, FDY/SDY, IDY, BCF, Staple) | — | **POY (2nd), FDY (2nd)**, SDY, IDY, BCF, **staple / tow (2nd)** |
| 06.2 | One tool, four jobs: air jet prose, 3 settings, four-jobs table | 280 | table | **overfeed** (1st of 3), air pressure, chamber |
| 06.B | Diagram B · The jet in cross-section | — | animation + toggle | — |
| 06.3 | Holding a bundle together without twist: 3a migration, 3b interlacing, "why bother", three numbers, "rules from the catalogue" list | 650 | — | **migration**, **interlacing / intermingling**, **nip**, **FP/m**, **knot stability**, sizing |
| 06.3a | Animation 2 · The interlacing jet (hero) | — | animation, 2 sliders, pull test | — |
| 06.C | Diagram C · Trade-off triangle | — | draggable triangle + bars | — |
| 06.3s | Placeholder slots 3b.1–3b.3 (Eva's images and papers) | — | dashed aside | — |
| 06.4 | False-twist texturing (DTY), steps 1–4 | 590 incl. 06.4′ | — | **DTY (3rd)**, **false twist**, **crimp**, heater, **twister**, surging |
| 06.4a | Animation 3 · False twist (hero) | — | animation + heater toggle | — |
| 06.4′ | Steps 5–7: set heater, torque and its two fixes, intermingle | — | — | **set heater / set yarn**, **torque / liveliness (2nd)**, **detorque** |
| 06.4b | Animation 4 · The torque loop | — | animation + detorque toggle | — |
| 06.4c | Interactive · Crimp into stretch | — | drag handle | **crimp elongation** |
| 06.5 | Air-jet texturing (ATY): mechanism, wetting, core/effect, feel, "knobs" list | 375 | — | **ATY (3rd)**, **overfeed (2nd)**, wetting, core yarn, effect yarn, slub |
| 06.5a | Animation 5 · Overfeed into loops (hero) | — | animation, slider, toggle | — |
| 06.6 | Air covering (AC): mechanical vs air covering | 165 | — | **elastane** (1st full), mechanical covering, **SCY/DCY (2nd)**, **AC** |
| 06.6a | Animation 6 · Air covering | — | animation + release toggle | — |
| 06.7 | Combining yarns: DT/DW, DSY, FOY doubling, KV | 155 | — | **DT/DW**, **DSY**, commingling, FOY, KV |
| 06.7a | Animation 7 · Differential shrinkage | — | toggle | — |
| 06.8 | The support crew: splicers, aspirators, drip detector, air quality | 110 | — | splice, aspirator |
| 06.9 | "Reading a spec sheet" (a jet spec, HP113A), 7-entry list | 365 | — | **dtex (2nd)**, **dtex/filament (3rd)**, **microfibre (3rd)**, **cN/dtex (2nd)**, **q = k(p+1)** |
| 06.9a | Interactive · Air calculator | — | 3 inputs, toggle | — |
| 06.10 | Side by side: 5 yarn types × 7 rows | 110 | table | — |
| 06.11 | Glossary: 34 entries, the source of every dotted-underline tooltip | 800 | — | all of the above again (by design) |
| 06.S | Sources [HEB], [1]–[7] | — | — | — |

**Figure and tool count:** 23 figures and tools across the page.

- 11 of them sit inside §06: Diagrams A, B, C; Animations 1–7; the crimp interactive. The air calculator is a 12th.
- **19 bordered `yc-tool` frames** carry an uppercase mono label.
- **23 uppercase mono `yc-sub` sub-headers** sit beside them.

### 1.2 Duplication table

Each row is one concept defined more than once, on this page or here and in Textile 101 (T101). The "single home"
column is the home it gets in section 2's proposal.

| # | Concept | Defined at | Notes | Single home |
|---|---|---|---|---|
| D1 | **POY / FDY / DTY / ATY** | 01e cards; 01d decoder output (`yarn-count.js` `PROCESS`); 06.1′ cards (POY, FDY); 06.2 table (ATY); 06.4 (DTY); 06.5 (ATY); 06.11 glossary; T101 `#yarn-spec` "FDY, DTY, ATY" card and the T101 "Flat or textured filament" card | **Up to six definitions on this page alone.** Eva's own example. | 3.1 states table; DTY's mechanism in 3.4, ATY's in 3.5 |
| D2 | **Drawing / draw ratio / orientation** | 01e ("only partly drawn… molecules only partly aligned"); 04d polymer card ("Draw ratio and orientation… the POY → FDY step in section 01"); 06.1 + Animation 1; strength explorer's draw lever | 04d explains the mechanism one section *before* the section that animates it | 3.1 (mechanism + Animation 1); 4.2 keeps only the lever |
| D3 | **Heat setting / crystallinity** | 04d card; 06.4 heater and set heater | — | heat-set defined in 3.4; 4.4 table row links back |
| D4 | **dpf** | 01c; 05a ("Denier per filament is total denier ÷ filament count (section 01)"); 06.9 "dtex per filament"; 06.11 `g-dpf`; T101 "Filament count (F)" card | — | 1.4 |
| D5 | **Microfiber threshold** | 01c (< 1 dpf); 05c (< 1 dpf ≈ 1.1 dtex; < 0.3 super-micro); 06.9 (**"around 1 dtex or less"**); 06.5 ("0.5–2.5 dtex… microfibre ATY") | **The figures disagree:** 1 dpf in two places, 1 dtex in one, and both spellings (microfiber / microfibre) | 1.4, as one sentence stating both conventions once |
| D6 | **Denier / dtex / tex** | 01a; 06.11 `g-dtex`; T101 "Denier and decitex" card | — | 2.1 |
| D7 | **Filament vs staple** | 01f card; 06.1′ "Staple — cut fibre" card; T101 taxonomy row 01; twist tool's staple/filament toggle | — | 2.3 |
| D8 | **Single vs plied** | 01f card; 02.0 intro; 02a single and plied panels; 01c′ notation; T101 taxonomy "Plied" and the "Ply" card | — | 2.4 |
| D9 | **S vs Z** | 01f card + SVG; 03a "direction is S or Z (section 01)"; **03b.0 re-defines it** ("named for which way the diagonal of the letter runs"); 06.4 step 1; 06.11 `g-sz`; T101 "Twist direction: S or Z" card | — | 2.4 |
| D10 | **Torque / liveliness / snarling** | 03c "Liveliness and snarling"; twist tool's slack-loop snarl; 06.4′ step 6; **Animation 4 torque loop**; 06.11 `g-torque` | **Two diagrams of the same hanging-loop snarl** (twist tool's loop and Animation 4) | 3.2 (one loop diagram) |
| D11 | **Ply balancing / opposite-twist cancelling** | 03c "Ply balancing"; 03b.0 DCY; 06.4′ "make S and Z textured yarns and alternate or ply them" | — | 3.2 |
| D12 | **Covered yarn (SCY / DCY)** | 03b.0 + animations; 06.6 mechanical covering ("Section 03b draws both"); 02a core-spun panel; T101 "Covered yarns" card + decode 3; T101 "Corespun" | — | 3.6 |
| D13 | **Air covering** | 02a "**Drawn covered** yarn: filament, air-covered" panel; 06.6 "Air covering (AC)" + Animation 6 | **One construction under two names**, unless "drawn covered" is a distinct draw-and-cover process (open question Q1) | 3.6 |
| D14 | **Elastane / spandex** | 02.0 ("spandex core"); 01d preset "40D spandex"; 06.6 (full); strength explorer preset; T101 covered yarns | — | 3.6 |
| D15 | **Overfeed** | 06.2 list; 06.2 table; 06.5; 06.11 `g-overfeed` | within §06 only | 3.3 |
| D16 | **cN/dtex** | 04b tenacity units; 06.9 tension; 06.11 `g-cndtex` | — | 4.2 |
| D17 | **Spec reading** | 01d decoder; 06.9 "Reading a spec sheet" (a *jet* spec, not a yarn spec); T101 `#yarn-spec` with three decodes | **The name collides**: 06.9 is about machine specs | 5 (yarn); the jet sheet becomes a go-deeper aside in 5.3 |
| D18 | **Twisted-yarn constructions taxonomy** | 02 (4 types); T101 taxonomy row 02 (6 types); T101 `#yarn-types` | two taxonomies with different members | T101 owns the taxonomy; YC goes deeper per type |
| D19 | **Process overview** | 06.0 three-tools list; Diagram A; 06.2 four-jobs table; 06.10 side-by-side table | the three tables/maps overlap in purpose | Diagram A = stage-3 map; 06.10 → 4.1 summary; four-jobs table stays in 3.3 |
| D20 | **Sections copied from `/lab`** | 02 and 03b are copies of `lab.html#yarn-construction` and `#covered-yarn-twist`; `/lab` still carries the originals | site-wide duplicate, outside this page | out of scope; noted for a later `/lab` decision |

### 1.3 Forward references (a term used before it is explained)

| # | Where it is used | Term(s) | Explained at |
|---|---|---|---|
| F1 | 01d decoder, **default preset `150D/48F DTY polyester`**; its output note reads "POY drawn and false-twist textured… helical crimp" | DTY, POY, false twist, crimp, texturing | 01e (POY etc., one block *below*); false twist and crimp at 06.4 |
| F2 | 01d help text and presets: "POY, FDY, DTY or ATY", `2/150/48 FDY` | process states | 01e, below it |
| F3 | 01d preset `40D spandex` | spandex / elastane | 02.0 (one line); fully at 06.6 |
| F4 | 01e POY card: "molecules only partly aligned", "drawn" | orientation, drawing | 06.1 |
| F5 | 01e DTY card: "false-twist textured… heat-set helical crimp" | false twist, heat set, crimp | 06.4 |
| F6 | 01e ATY card: "overfed into an air jet" | overfeed, air jet | 06.2, 06.5 |
| F7 | 01c′ notation `2/150/48`: "two 150D/48F yarns twisted together" | plied, plies | 01f, below it |
| F8 | 01a "Synthetic filament, silk… / Spun cotton and wool" | filament vs staple, spun | 01f |
| F9 | 01c "microfiber" | microfiber | 05c (in full) |
| F10 | 02.0 "a *drawn covered* yarn entangles filament around the core with air" | drawn, air entangling (interlacing) | 06.1, 06.3, 06.6 |
| F11 | 03c "single-jersey fabric spiral (the wales twist on the bias)" | single jersey, wales | not on this page (knits are T101) |
| F12 | 04d "Draw ratio and orientation… this is the POY → FDY step in section 01" | draw ratio, orientation | 06.1 (two sections later); §01 only names the states |
| F13 | 04d "Heat setting anneals…" | heat setting | 06.4 |
| F14 | 04e strength explorer: draw-ratio lever, heat-set lever | draw ratio, heat set | 06.1, 06.4 |
| F15 | 05c "split… or dissolving one away… (a later section, on cross-sections)" | bicomponent, cross-sections | **dangling**: outline §07 is not written |
| F16 | 06.1′ POY card: "feedstock for false-twist texturing and for draw-twisting" | false twist, draw-twisting | 06.4, 06.7 |
| F17 | 06.2 four-jobs table rows | ATY, AC | 06.5, 06.6 (tooltips mitigate) |
| F18 | 06.0 / Diagram A: nine processes named | all §06 processes | later in §06 (acceptable for a map; it says so) |

Two stale pointers, found along the way:

- 01f's S/Z card says "**Section 03** shows both directions wrapping a core". It is 03b.
- The header "No. 01 / 09" and the outline's numbering disagree with the page's numbering. The outline itself
  notes the page is numbered "one lower from Strength on".

---

## 2 · Proposed structure

### 2.1 The through-line

The page follows **one yarn's life, in order**. Each stage uses only words defined in an earlier stage.

| Stage | Title | Question it answers |
|---|---|---|
| **1** | Polymer → filament | What is one filament made of, what shape is it, and how fine? |
| **2** | Filament → bundle | How is a bundle counted, written down and put together? |
| **3** | Bundle → finished yarn — *From Spinneret to Texture* | What was done to the bundle: drawn, held together, textured, covered? |
| **4** | Yarn → behaviour | Given all that, how strong, soft, stretchy is it, and which lever moved what? |
| **5** | Reading a spec | Put it together: read a real label line by line. |

*From Spinneret to Texture* survives as stage 3's title. It absorbs the process-state cards, the two `/lab`
copies' covering content and Twist (cohesion). Stage 3 is where Eva's newest work already lives, so it becomes
the spine rather than an appendix.

### 2.2 The orientation spec at the top

The hero keeps the title and lede. In place of the TOC it gets **one worked spec, laid out as rows**. Each row is a
link down to the stage that explains it, with a one-line cue. The full annotated walkthrough lives in stage 5.

The proposed spec extends Textile 101's own first decode (`2/75/72 DTY polyester`). The reader who arrives from
T101 then meets the label they already decoded, read fully this time. **The numbers are illustrative and are
Eva's to replace with a real label** (open question Q5).

| Spec row | Cue | Links to |
|---|---|---|
| **Polyester (PET)** | What the filament is made of — you'll learn this in §1 | 1.1 |
| **Semi-dull, round** | Additives and the shape of the filament — §1 | 1.2, 1.3 |
| **75D / 72F → 1.04 dpf** | How fine each filament is — §1 | 1.4 |
| **75 D, 72 F** | How the bundle is counted — §2 | 2.1, 2.2 |
| **2 / …** | Two plies twisted together — §2 | 2.4 |
| **DTY** | Draw-textured: drawn, false-twisted, heat-set — §3 | 3.1, 3.4 |
| **Intermingled, ≈ 80 nips/m** | Held together by air, not twist — §3 | 3.3 |
| **S ply twist, 120 TPM** | Twist, and why plies twist the other way — §3 | 3.2 |
| **≥ 3.5 cN/dtex, 20–30 % elongation** | Strength and stretch — §4 | 4.2 |

Mobile shows the rows as a two-column list: the spec fragment on the left, and the cue and §-chip on the right.

### 2.3 Progress rail

**Desktop (≥ 1100 px).** A slim sticky rail sits in the left margin, outside the 68ch text column. It shows five
numbered stage dots with short labels ("Polymer → filament" …). The current stage is drawn in petrol, and the rest
in `--color-faint`. A hairline between the dots fills to show progress within the current stage.

**Mobile (< 1100 px).** A compact top bar sits under the site nav: `2 / 5 · Filament → bundle` plus a 2 px progress
line. Tapping it opens the five stages as a list.

**Rules for both:**
- The rail is driven by IntersectionObserver on the five stage `<section>`s. It has no scroll listeners.
- With reduced motion there are no transitions.
- With no JS the rail is not drawn, and the hero's stage list does the job.
- The rail carries no sub-section entries. Sub-navigation is stage 3's own process map.

### 2.4 Proposed page, stage by stage

Each block's origin is in brackets, by its §1.1 code. Old IDs are kept on the new homes (`#units`, `#twist`,
`#strength`, `#fineness`, `#texturing`, `#tex-*`, `#covered-yarn-twist`). Nothing outside the page deep-links
into it today (checked: only `field-notes.html` and `textile-101.html` link here, both to the bare page). The two
gates `tools/verify-yarn-characterization.mjs` and `tools/verify-yarn-texturing.mjs` find their DOM by data
attributes and two IDs (`#texturing`, `#tex-dty`), and those survive.

**Hero**
- Title and lede (H.1). The sub-lede (H.2) is rewritten to state the boundary: "Textile 101 is the first pass;
  this page follows one yarn from polymer to label."
- **Orientation spec** — *new* (2.2).
- The stage list replaces the TOC (H.3).
- The page-wide tooltip note moves here from 06.0: "terms with a dotted underline open a definition".

**Stage 1 · Polymer → filament** `#polymer`
- **1.1 The polymer and the spinneret** [06.1 melt spinning, quench, spin finish; 04d molecular-weight paragraph].
  - One hole makes one filament, so the hole count is the filament count.
  - Molecular weight is defined here. Its strength effect is a row in the 4.4 table.
- **1.2 Cross-section** — *slot for outline §07, not yet written.*
  - First exposure stays at T101 `#cross-sections`; this page goes deeper (light, wicking, cover).
  - Absorbs 05c's sentence on split and dissolved fibres, which today points at a section that does not exist (F15).
- **1.3 Additives** — *slot for outline §10, not yet written.* This is where "semi-dull" in the orientation spec
  resolves.
- **1.4 Fineness: dpf and diameter** `#fineness`
  - Built from the 01c dpf paragraph, merged with the first paragraph of 05a (diameter ∝ √dpf).
  - **One microfiber definition** comes from merging 01c, 05c and 06.9 (D5): < 1 dpf (≈ 1.1 dtex), with
    "some sources draw the line at 1 dtex" said once.
  - No diagram here: the splitter is a behaviour tool and lives in 4.3.

**Stage 2 · Filament → bundle** `#bundle`
- **2.1 Counting a yarn** `#units`
  - 01.0, trimmed.
  - 01a becomes **one table**: unit, system, defined as, which way heavier runs.
  - 01a′ conversions as plain text with the left rule. The 590.5 derivation goes to a *go deeper* aside.
  - 01b converter.
- **2.2 Filament count and notation**: 01c′ notation list. The ply-order and take-up note goes to *go deeper*.
- **2.3 Filament vs staple** [01f card text, now plain; 06.1′ "Staple" card (tow, crimp, cut)]. Links T101 for
  ring, rotor and air-jet spinning.
- **2.4 Singles, plies and twist direction**
  - From the 01f singles/plied and S/Z cards, now plain text, plus the S/Z SVG.
  - Takes the **single and plied panels** of 02a. The construction grid is dissolved; see 3.6.
  - S/Z is defined only here (D9).

**Stage 3 · Bundle → finished yarn — From Spinneret to Texture** `#texturing`
- **3.0 Stage intro**: 06.0 without the eyebrow, keeping the three tools and four outcomes. Diagram A becomes the
  stage's own map.
- **3.1 Drawing and the yarn states** `#tex-spin`
  - 06.1 drawing prose and Animation 1. 04d's draw-ratio and orientation mechanism is merged in.
  - **One states table** merges 01e (4 cards), 06.1′ (POY, FDY/SDY, IDY, BCF) and DT/DW from 06.7.
  - Columns: state · how it is made · what it is like · goes on to · where explained.
  - The decoder's `PROCESS` notes shrink to a label plus a link here (D1).
- **3.2 Cohesion I — twist** `#twist`
  - 03.0, 03a, the 03b tool, 03c.
  - **Torque and liveliness are defined once, here** (D10, D11). Animation 4's detorque toggle merges into the
    twist tool's loop, which gains a "textured yarn" state; Animation 4 itself goes.
  - Ply balancing stays here. The equation box becomes plain text with the left rule. The α<sub>tex</sub>
    equivalence and the ISO measurement note go to *go deeper*.
- **3.3 Cohesion II — air** `#tex-jet`, `#tex-interlace`
  - 06.2 and the four-jobs table, Diagram B, 3a migration (`#tex-migration`), 3b interlacing and Animation 2.
  - KV warping moves here from 06.7.
  - **Go deeper:** the "rules from the catalogue" list and Diagram C (trade-off triangle).
  - The placeholder slot shrinks to a one-line "material to come" note.
- **3.4 False-twist texturing (DTY)** `#tex-dty`
  - 06.4 steps 1–5 and 7, Animation 3, the crimp interactive.
  - Step 6 (torque) becomes one sentence linking to 3.2.
  - Heat setting is defined here (D3).
  - Step 4's twister and surging speeds go to *go deeper*.
- **3.5 Air-jet texturing (ATY)** `#tex-aty`: 06.5 and Animation 5. The knobs list goes to *go deeper*.
- **3.6 Covering an elastic core** `#covered-yarn-twist`, `#tex-ac`
  - **One comparative figure, four frames:**
    - core-spun [02a panel];
    - SCY, S and Z [03b.1];
    - DCY [03b.1];
    - air covered [06.6 and Animation 6].
  - The prose is 06.6's, and elastane is defined here (D14).
  - 03b's S/Z re-definition is cut. 02a's **drawn covered** panel merges into the air-covered frame (D13, Q1).
- **3.7 Combining yarns** `#tex-combine`: DSY and Animation 7, FOY doubling. Commingling is defined here.
- **3.8 Go deeper: the support crew** [06.8], collapsed.

**Stage 4 · Yarn → behaviour** `#behaviour`
- **4.1 What each process leaves you with** [06.10 side-by-side table, moved]. This is the bridge from stage 3:
  bulk, stretch and hand per yarn type.
- **4.2 Strength** `#strength`
  - 04.0, 04a, the 04c table and note, the 04e explorer, 04f weakest link.
  - The 04b tenacity-units tool goes to *go deeper*.
- **4.3 Fineness → hand, cover, wicking, wear**: the 05.0 same-denier rule, the 05a effects list, the 05b splitter.
- **4.4 Cause and effect** — *new, light build.*
  - One table: lever × effect.
  - Levers: molecular weight, draw ratio, heat set, twist, plying, evenness, dpf, cross-section, texturing type,
    interlacing density, covering.
  - Effects: tenacity, elongation, hand, bulk/cover, stretch, pilling/abrasion.
  - Arrows only; every lever links to its definition.
  - Absorbs 04d's two cards.

**Stage 5 · Reading a spec** `#spec`
- **5.1 The orientation spec, annotated** — *new*. The full walkthrough of the hero's spec, each row explained in a
  sentence or two, with a link to T101 "Ends" for the one spec word this page never treats.
- **5.2 Spec decoder** [01d, moved]. Presets unchanged; the link to T101's three decodes is kept.
- **5.3 Go deeper: a jet spec sheet** [06.9 and the air calculator], renamed so it is no longer confused with a
  yarn spec (D17). Collapsed.

**After stage 5**
- **Glossary** [06.11], now page-wide.
  - The tooltip mechanism (`data-g` → `#g-KEY`) extends to the stage 1, 2 and 4 terms: dpf, tex, TM, tenacity,
    and others.
  - Entries that were second definitions (`g-sz`, `g-dtex`, `g-dpf`, `g-cndtex`) become one line plus "see §N".
- **Sources** stay at the foot of each stage. Stage 3 keeps §06's numbered list.

### 2.5 Boundary with Textile 101

**Rule: Textile 101 is first exposure (one sentence a concept, a picture, a decode). Yarn Characterization is
depth (mechanism, numbers, interactives).** Where both pages name a concept, T101 gives the one-liner and links
in. Yarn Characterization owns the full definition and links back where T101 has something it does not.

| Concept | Textile 101 | Yarn Characterization | Action |
|---|---|---|---|
| Fibre classes (natural / manufactured) | `#fibers` owns it | 1.1 links | **stays** in T101; cross-link |
| Cross-section gallery | `#cross-sections` owns first exposure | 1.2 (unwritten) goes deeper | **cross-link** both ways |
| Staple vs filament | taxonomy row (one line) | 2.3 owns it | T101 one-liner **stays**; adds a link to 2.3 |
| Ring / rotor / air-jet spinning | `#yarn-types` owns it | not treated | **stays** in T101; 2.3 links to it |
| Construction taxonomy (6 types) | taxonomy row 02 owns it | §02 grid **dissolved** (D18) | **stays** in T101; YC no longer keeps a second taxonomy |
| S vs Z | "Twist direction" card | 2.4 owns it (diagram, ISO 2) | T101 card **stays** as a one-liner; links to 2.4 |
| Denier, dtex, filament count, dpf, ply | `#yarn-spec` cards | 1.4, 2.1, 2.2 | T101 **stays**; "More notations…" link retargets to `#spec` |
| Ends | `#yarn-spec` owns it | not treated | **stays** in T101; 5.1 links to it |
| Covered yarn and the stretched-core weight | "Covered yarns" card + decode 3 own the weight fact | 3.6 | **stays** in T101; 3.6 links to it for the weight arithmetic |
| FDY / DTY / ATY | "Flat or textured" + "FDY, DTY, ATY" cards | 3.1 table owns it | T101 one-liners **stay**; links retarget to 3.1 |
| Three decodes | `#yarn-spec` owns them | 5.2 links (as now) | **stays**; the orientation spec deliberately extends decode 1 |

**Nothing moves wholesale between the pages.** The T101 edits are link-only (four `href`s), made in the same PR as
the restructure. The `/lab` originals of §02 and §03b are left as they are (D20).

### 2.6 De-clutter rules, with the instances they apply to

**R1 — Drop bordered card frames for plain text with the left-margin rule.**

| Instance | Today | Proposed |
|---|---|---|
| 01a direct vs indirect | 2 bordered cards | one table (2.1) |
| 01f filament/staple, single/plied, S/Z | 3 bordered cards | plain paragraphs, left rule (2.3, 2.4) |
| 04d "What changes it" | 2 bordered cards | the 4.4 table |
| 01a′ conversions | bordered `yc-rule` box | plain text, left rule |
| 03a tan θ | bordered `yc-rule` box | formula on its own line, left rule |

The bordered `yc-tool` frame is kept **only** around interactives, where the frame says "you can touch this".

**R2 — 3- and 4-column card grids become one table or one diagram.**

| Instance | Today | Proposed |
|---|---|---|
| 01e states | 4 columns | merged into the 3.1 table |
| 06.1′ states | 5 columns | merged into the 3.1 table |
| 01f | 3 columns | prose |
| 02a construction | 4 panels | dissolved: 2 panels to 2.4, 1 to 3.6, 1 merged |
| 03b.1 + 02a core-spun + Animation 6 | three separate figures in three sections | **one** four-frame comparative figure in 3.6, one caption, one scale |

**R3 — One primary diagram per concept.** A second diagram for a concept goes to *go deeper* or is merged.

| Concept | Primary | Secondary → fate |
|---|---|---|
| Interlacing | Animation 2 | Diagram C → go deeper |
| Torque / liveliness | twist tool's loop (gains a textured / detorque state) | Animation 4 → merged and cut |
| Air covering | Animation 6 | 02a drawn-covered panel → merged |
| Strength | stress–strain explorer | tenacity-units tool → go deeper |
| Process overview | Diagram A (stage 3 map) | 06.10 table → moved to 4.1 as the behaviour summary (a table, not a diagram) |
| Drawing | Animation 1 | the strength explorer's draw lever stays: it shows an *effect*, not the mechanism |

**R4 — Spec-heavy detail into collapsible *go deeper* asides** (`<details>`, closed by default, the same left rule):
- the 590.5 derivation (01a′);
- the ply-order and take-up note (01c′);
- α<sub>tex</sub> ≈ 957 × TM and the ISO 2061 measurement note (03a);
- the tenacity-units tool (04b);
- the catalogue rules list and Diagram C (06.3);
- twister and surging speeds (06.4 step 4);
- the ATY knobs list (06.5);
- the support crew (06.8);
- the jet spec sheet and air calculator (06.9).

Sources lines stay visible.

**R5 — Fewer stacked uppercase eyebrows.**

| Instance | Today | Proposed |
|---|---|---|
| §06 head | "EM / 06 · TEXTURING" eyebrow + h2 + tagline | cut the eyebrow; the tagline becomes the first sentence of the lede |
| 23 `yc-sub` sub-headers (uppercase mono, seafoam) | each usually followed within a screen by an uppercase `yc-tool__label` | sub-headers become **sentence-case serif h3** |
| Tool labels | "ANIMATION 2 · THE INTERLACING JET" | drop the "Animation N · / Diagram X · / Interactive ·" numbering and keep the name |
| Hero | "FIELD NOTES" tag + "NO. 01 / 09" + "ON THIS PAGE" | the TOC label goes with the TOC |
| `yc-state__name` uppercase | inside the state cards | gone with the cards |

Uppercase mono is kept for three things: the rail's stage numbers, read-out labels (`yt-read dt`), and the
Sources label.

**R6 — Interaction hints once.** The two muted "plays once on scroll; hover to replay" paragraphs (02.0, 03b.0)
are cut. Each tool's own hint line keeps the behaviour visible where it matters.

---

## 3 · Current → proposed page map

Every block from §1.1, with its fate. **Kept** = survives whole at the new home shown (the visual map splits this
into *kept in place* and *moved*). **Merged** = its content survives inside another block. **Aside** = moved into a *go deeper* fold. **Cut** = removed, with the reason.

| Current | Fate | New home | Note |
|---|---|---|---|
| H.1 title, lede | kept | Hero | — |
| H.2 sub-lede | kept, rewritten | Hero | states the T101 boundary |
| H.3 TOC | cut → replaced | Hero stage list + progress rail | the same links, organised by stage |
| H.4 index "No. 01 / 09" | kept | Hero | — |
| 01.0 intro | kept, trimmed | 2.1 | — |
| 01a direct/indirect cards | merged | 2.1 count table | R1 |
| 01a′ conversions box | kept as plain text; derivation → aside | 2.1 | R1, R4 |
| 01b count converter | kept | 2.1 | — |
| 01c dpf paragraph | merged | 1.4 | D4 |
| 01c microfiber sentence | merged | 1.4 (one definition) | D5 |
| 01c′ notation list | kept | 2.2 | — |
| 01c′ ply-order note | aside | 2.2 | R4 |
| 01d spec decoder | kept, moved | 5.2 | F1–F3 resolved by position |
| 01d decoder process notes (`PROCESS`) | merged | 3.1 table; decoder prints label + link | D1 |
| 01e process-state cards (4) | merged | 3.1 states table | D1, R2 |
| 01e note "POY → FDY is drawing…" | merged | 3.1 table, "goes on to" column | — |
| 01f filament vs staple | kept as plain text | 2.3 | R1 |
| 01f singles vs plied | kept as plain text | 2.4 | R1 |
| 01f S vs Z card + SVG | kept as plain text + SVG | 2.4 | stale "Section 03" pointer fixed |
| 01g sources | kept, split | foot of stages 1 and 2 | — |
| 02.0 intro, four approaches | cut | — | its four definitions now live in 2.4 and 3.6; the section dissolves |
| 02.0 "plays once" hint | cut | — | R6 |
| 02a single panel | kept | 2.4 | — |
| 02a plied panel | kept | 2.4 | primary diagram for plying |
| 02a core-spun panel | kept | 3.6 comparative figure, frame 1 | — |
| 02a drawn-covered panel | merged | 3.6 frame 4 (Animation 6) | D13; Q1 |
| 02a caption line | cut | — | repeats the panel labels |
| 03.0 intro | kept | 3.2 | — |
| 03a TPM/TPI, tan θ, TM list | kept; equation box → plain | 3.2 | R1 |
| 03a α<sub>tex</sub> equivalence, ISO note | aside | 3.2 | R4 |
| 03b twist interactive | kept | 3.2 | its loop gains a textured / detorque state |
| 03c "What more twist does" | kept | 3.2 | stays beside the tool whose gauges it explains (Q2) |
| 03d sources | kept | 3.2 / stage 3 sources | — |
| 03b.0 covered intro | merged | 3.6 prose | S/Z re-definition cut (D9) |
| 03b.0 "plays once" hint | cut | — | R6 |
| 03b.1 SCY S/Z + DCY panels | kept | 3.6 frames 2–3 | — |
| 03b.1 caption line | merged | 3.6 shared caption | — |
| 04.0 intro | kept | 4.2 | — |
| 04a four numbers | kept | 4.2 | cN/dtex defined here (D16) |
| 04b tenacity units tool | aside | 4.2 | R3, R4 |
| 04c typical-ranges table + note | kept | 4.2 | — |
| 04d polymer card: molecular weight | merged | 1.1 (definition), 4.4 (effect) | — |
| 04d polymer card: draw ratio + orientation | merged | 3.1 (mechanism), 4.4 (effect) | D2, F12 |
| 04d polymer card: crystallinity, heat setting | merged | 3.4 (heat set), 4.4 (effect) | D3, F13 |
| 04d in-yarn card (twist, irregularity, plying, filament count) | merged | 4.4 table | R1 |
| 04e stress–strain explorer | kept | 4.2 | levers now follow their definitions (F14 resolved) |
| 04f weakest link, prose + tool | kept | 4.2 | — |
| 04g sources | kept | stage 4 | — |
| 05.0 same-denier intro | kept | 4.3 | — |
| 05a dpf → diameter sentence | merged | 1.4 | D4 |
| 05a five effects | kept | 4.3 | — |
| 05b same-denier splitter | kept | 4.3 | — |
| 05c microfiber | merged | 1.4; the split/dissolve sentence → 1.2 | D5, F15 |
| 05d sources | kept, split | stages 1 and 4 | — |
| 06.0 eyebrow "EM / 06 · TEXTURING" | cut | — | R5; the rail names the stage |
| 06.0 h2, tagline, intro, three tools, four outcomes | kept | 3.0 | tagline folds into the lede |
| 06.0 tooltip-instructions sentence | moved | Hero | now page-wide |
| 06.A Diagram A process map | kept | 3.0 | stage 3's own map |
| 06.1 melt spinning, quench, spin finish | moved | 1.1 | — |
| 06.1 drawing prose | kept | 3.1 | — |
| 06.1a Animation 1 | kept | 3.1 | — |
| 06.1′ state cards: POY, FDY/SDY, IDY, BCF | merged | 3.1 states table | D1, R2 |
| 06.1′ Staple card | merged | 2.3 | D7 |
| 06.2 air jet prose + four-jobs table | kept | 3.3 | overfeed defined here once (D15) |
| 06.B Diagram B | kept | 3.3 | — |
| 06.3 3a migration, 3b interlacing, "why bother", three numbers | kept | 3.3 | — |
| 06.3 catalogue-rules list | aside | 3.3 | R4 |
| 06.3a Animation 2 | kept | 3.3 | primary for interlacing |
| 06.C Diagram C | aside | 3.3 | R3 |
| 06.3s placeholder slots | kept, reduced | 3.3, one-line note | still visible until Eva's material lands |
| 06.4 DTY steps 1–3, 5, 7 | kept | 3.4 | — |
| 06.4 step 4 (twister, surging) | aside | 3.4 | R4 |
| 06.4 step 6 (torque and its fixes) | merged | 3.2 (definition); 3.4 keeps one linking sentence | D10, D11 |
| 06.4a Animation 3 | kept | 3.4 | — |
| 06.4b Animation 4 torque loop | merged → cut | 3.2 twist-tool loop | D10; its detorque toggle survives there |
| 06.4c crimp interactive | kept | 3.4 | — |
| 06.5 ATY prose | kept | 3.5 | — |
| 06.5 knobs list | aside | 3.5 | R4 |
| 06.5a Animation 5 | kept | 3.5 | — |
| 06.6 air covering prose | kept | 3.6 | elastane defined here (D14) |
| 06.6a Animation 6 | kept | 3.6 frame 4 | — |
| 06.7 DT/DW | moved | 3.1 states table | — |
| 06.7 DSY, FOY doubling | kept | 3.7 | — |
| 06.7 KV | moved | 3.3 | — |
| 06.7a Animation 7 | kept | 3.7 | — |
| 06.8 support crew | aside | 3.8 | R4 |
| 06.9 jet spec sheet list | aside, renamed | 5.3 "A jet spec sheet" | D17; its microfibre figure is replaced by a link to 1.4 |
| 06.9a air calculator | aside | 5.3 | — |
| 06.10 side-by-side table | moved | 4.1 | — |
| 06.11 glossary | kept, widened | page end | duplicate entries shortened to "see §N" |
| 06.S sources | kept | stage 3 | — |
| *(new)* orientation spec | new | Hero | 2.2 |
| *(new)* progress rail / top bar | new | page chrome | 2.3 |
| *(new)* cause-and-effect table | new | 4.4 | absorbs 04d |
| *(new)* annotated spec walkthrough | new | 5.1 | — |
| *(new)* cross-section, additives | slots | 1.2, 1.3 | outline §07, §10, unwritten |

**Cuts, with reasons, in one place:**

1. **H.3 TOC.** Replaced by the stage list and the rail. The same destinations, organised by stage.
2. **02.0 intro.** The section dissolves, and its four definitions live in 2.4 and 3.6.
3. **02.0 and 03b.0 "plays once on scroll" hints.** Repeated interaction instructions; each tool keeps its own
   hint (R6).
4. **02a caption line** ("Single — plied — core-spun — drawn covered"). It repeats the panel labels.
5. **03b.0 S/Z re-definition.** S/Z is defined once, at 2.4 (D9).
6. **06.0 eyebrow.** Stacked uppercase over the h2; the rail names the stage (R5).
7. **Animation 4 (torque loop).** A second diagram of the twist tool's snarling loop. Its one unique control,
   detorque, moves into that loop (D10).
8. **The second and third microfiber definitions** (05c, 06.9). They disagree with 01c (1 dpf vs 1 dtex). One
   definition at 1.4 states both conventions (D5).

No other block leaves the page.

---

## 4 · Open questions for Eva

- **Q1. Is "drawn covered" the same as air covering?** The `/lab` panel is labelled *drawn covered* and captioned
  "Filament, air-covered". The map treats it as air covering and merges it. If it is a distinct construction
  (POY drawn and air-covered in one step), it stays as its own frame in 3.6 under its correct name.
- **Q2. Twist's effects stay with twist (3.2), not in stage 4.** The twist tool's gauges and curve read those
  effects, so separating them would put the explanation two screens from the slider. Stage 4's table links back.
  Agree?
- **Q3. The jet spec sheet and air calculator** go to a collapsed aside in stage 5 (5.3). The alternative is a
  collapsed aside at the end of 3.3, next to the jets.
- **Q4. Stages 1.2 and 1.3** (cross-section, additives) are not written. Show them as one-line "coming" stubs so
  the through-line is visible, or leave them out until they exist?
- **Q5. The orientation spec.** It is an illustrative extension of T101's decode 1. Would you rather use a real
  label you work with? Its rows set what stage 5 annotates.
- **Q6. Microfiber.** Lead with 1 dpf (as 01c and 05c do) or 1 dtex? The fix states both, but one leads.

## 5 · What the build session will need (not done here)

- **Order of work:**
  1. Move and merge blocks, IDs and copy, with **no new builds**. This is the bulk, and both yarn gates must stay
     green.
  2. Then the new pieces: the orientation spec, the rail and top bar, the 4.4 table, the twist-loop torque state,
     the 3.6 four-frame figure, the `<details>` asides.
- **The glossary tooltip mechanism** (`yarn-texturing-ui.js`, `button.yx-g[data-g]` → `#g-KEY`) is scoped to
  §06. It has to bind page-wide.
- **Nothing here runs in CI.** No workflow names `yarn-*` files. Run `node tools/verify-yarn-characterization.mjs
  --browser` and `node tools/verify-yarn-texturing.mjs --browser` by hand, plus `node tools/verify-site-palette.mjs`
  (which does run on every PR).
