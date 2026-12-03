# Yarn Characterization — new section: "From Spinneret to Texture"
### Content brief for the build session (drawing, air jets, texturing)

Source PDF: Heberlein Product Catalogue 07.26 (Heberlein Technology AG, Wattwil CH), a vendor catalogue of air jets, splicers and aspirators. It assumes the reader already knows the processes and only lists hardware and operating windows. This brief supplies the missing explanation. Catalogue numbers are cited as **[HEB p.X]**. Numbers marked **(typical; verify)** come from general textile-engineering knowledge, not this PDF. The build session must confirm them against a second source and cite it, or drop them.

Rules for the page:
- Explain processes generically. Use Heberlein product names only in the "Reading a spec sheet" subsection, as a worked example.
- Redraw every figure as original SVG. Do not copy images or text from the PDF. Link the catalogue as a source; do not host the PDF.
- Build up in this order. Each subsection assumes only what came before it.

---

## 0. The one-paragraph version (put this at the top)

A synthetic filament yarn fresh off the spinneret is a bundle of smooth, parallel plastic rods. It's strong once drawn, but slick, flat, cold-feeling and prone to splitting apart. Almost everything in this section is a way of fixing that, and nearly all of it uses three tools:
**stretch** (drawing: makes it strong),
**heat + twist** (false-twist texturing: makes it crimpy and stretchy),
**compressed air** (interlacing, air texturing, air covering: tangles, loops and binds filaments).
Each process trades between four outcomes: **cohesion** (does the bundle stay together), **bulk** (how much space and air it holds), **stretch** (crimp elongation), and **hand** (how it feels).

---

## 1. Birth of a filament: spinning and drawing

**Concepts, in order:**
1. **Melt spinning.** Polymer chips (PET, PA6/PA66, PP) are melted and pushed through a spinneret, a plate with tiny holes. Each hole makes one filament, so hole count = filament count (the "48f" in 167 dtex/48f).
2. **Quench.** Cool air solidifies the filaments.
3. **Spin finish.** An oil/antistatic/lubricant emulsion goes onto the bundle. Without it, filaments rub, fuse and build static. It goes on unevenly, which is why **migration jets** exist (§3a).
4. **Drawing.** The yarn is stretched between rolls running at different speeds. Draw ratio = fast roll speed ÷ slow roll speed. Stretching lines the polymer chains up along the fibre (orientation), and that raises strength and lowers leftover stretch.
5. **The yarn states, by how much drawing they've had.** This is the vocabulary the whole catalogue is organized around [HEB p.2–5]:
   - **POY: partially oriented yarn.** Spun fast, roughly 2,500–3,500 m/min (typical; verify), so it's partly oriented but still has lots of stretch left. On its own it isn't a finished yarn. It is *the feedstock* for false-twist texturing (DTY) and draw-twisting.
   - **FDY / SDY: fully drawn / spin-drawn yarn.** Spinning and drawing happen in one continuous line. It comes off finished, flat and strong.
   - **IDY: industrial yarn.** Same spin-draw idea at high tenacity and coarse counts, for ropes, hoses, geotextiles, sewing thread and nets. In the catalogue these are the "TG"/technical jets, with counts up to ~6,500 dtex [HEB p.17–18, 27].
   - **BCF: bulked continuous filament.** Spin, draw and texture in one line for carpet (PA, PP, PES) [HEB p.29].
   - **Staple.** Thousands of filaments gathered into a tow, crimped and cut into short fibres to be spun like cotton or wool [HEB p.4].

**Diagram A: the process map (interactive).** Redraw the catalogue's Fig. 1 [HEB p.2] as a horizontal flow chart. The rows are stages: Spinning → Drawing → Texturing → Air interlacing → Winding. The columns are processes: POY, SDY/FDY, BCF, Staple, ATY, DTY, DT/DW, DSY, AC. Each column lights up the stations it passes through. Clicking a column scrolls to its subsection below. This diagram doubles as the section's table of contents.

**Animation 1: drawing.** Polymer chains drawn as squiggly lines inside a filament segment. The filament passes from a slow roll to a fast roll, thins, and the squiggles straighten and line up. A small readout shows the draw ratio. A slider (1.0× → 4×) sets how aligned the chains end up.

---

## 2. One tool, four jobs: what an air jet does

Every air jet is a small ceramic chamber. The yarn runs straight through it, and a narrow channel blasts compressed air across it. What happens next depends on three settings:
- **Air pressure.** Gentle (0.5–2 bar) up to strong (6–8 bar) [HEB p.10, 19].
- **Overfeed.** Is the yarn fed in faster than it's pulled out? (0% for interlacing; up to 40–160% for air texturing [HEB p.48].)
- **Chamber geometry.** Where the air enters and how it swirls.

| Job | Air | Overfeed | What happens to the filaments | Section |
|---|---|---|---|---|
| Migration | low (0.5–2 bar) | none | spreads the finish into the core, compacts slightly, **no knots** | 3a |
| Interlacing / intermingling | medium (1.5–6 bar) | none / small | open–tangle–open sections → **nips** at intervals | 3b |
| Air texturing (ATY) | high | large (up to 160%) | slack filaments blown into **loops**, locked in | 5 |
| Air covering (AC) | medium | stretched elastane core | sheath yarn **nipped** onto a stretched elastane core | 6 |

**Diagram B: the jet in cross-section.** One SVG of a jet body: the yarn channel left to right and the air inlet from below. Add a toggle for "TopAir," a second inlet from above. The catalogue says the dual inlet gets the same interlacing with less air and treats the yarn more gently [HEB p.11]. Use the same drawing in §3 and §5 so the reader sees that one tool does all four jobs.

---

## 3. Holding a bundle together without twist

### 3a. Migration (spin-finish distribution)
Compressed air slightly compacts the filaments **without making interlacing points**, and pushes unevenly applied spin finish into the yarn core. The payoff is smoother running and higher downstream speed [HEB p.16]. It runs at low pressure, 0.5–2 bar, at up to 7,500 m/min [HEB p.9, 16].

### 3b. Interlacing / intermingling (the "nip")
**What it is.** Turbulent air inside the jet splits the bundle open, whips the filaments around each other, and closes them again. As the yarn moves through, that leaves a repeating pattern: **a tangled, compact knot (the nip), then an open, parallel section, then a nip**, and so on.

**Why do it.** Twist is the traditional way to hold filaments together, but twisting is slow and changes the yarn's look. Interlacing gives a flat yarn enough cohesion to survive warping, weaving and knitting: no splitting, no single filaments snagging on guides. For warp yarns it can mean less sizing (the starch-like protective coating) [HEB p.31].

**The three numbers that describe interlacing** [HEB p.17, 39]:
1. **Density.** Nips per metre (the catalogue writes FP/m). Typical ranges: 30–75 FP/m for flat yarns [HEB p.39]; 80–220 FP/m for high-density DTY jets [HEB p.32].
2. **Length.** Short, medium or long nips.
3. **Stability.** Does the nip survive tension? Weak nips pull open under load. High-stability series hold up to "100% at a load of 1 cN/dtex" [HEB p.31].

**The cause-and-effect rules visible in the catalogue's tables:**
- **Coarser yarn → fewer, longer nips.** In the draw-twist jet table, ≤167 dtex gets up to ~75 FP/m with short, weak nips. ≤2,400 dtex gets 30–40 FP/m with long nips [HEB p.39].
- **Density, stability and air use trade off against each other.** The catalogue's own rating grid [HEB p.17] shows it: the highest-density, highest-stability jet also uses the most air. The dual-inlet design buys back some efficiency.
- **Warp yarns are held to lower counts per jet than weft/knitting yarns** in the same jet [HEB p.39], because warp sees far more abrasion.
- **Delicate fibres need gentle jets.** A low-pressure, soft-knot series exists for acetate and viscose [HEB p.11].
- **Nips can be a defect.** In some fabrics nips show up as a regular dotted texture. Knot-free intermingling jets for DTY give cohesion "with no visible interlacing knots," so the fabric shows none either [HEB p.37]. They run at a small overfeed, 3–6% [HEB p.37].

**Industry shorthand to define:** NIM / SIM / HIM = non-, semi- and highly-intermingled yarn (typical; verify).

**Animation 2: interlacing jet (the hero animation).** About 12 filaments in petrol/seafoam move left to right through the jet from Diagram B. At each air pulse the bundle balloons open and twists into a nip, then the nip travels downstream. Two sliders: **pressure** (changes nip density and how tightly each nip forms) and **yarn count** (coarser → longer, sparser nips, following the rule above). A live readout shows "≈ N nips/m." A **"pull test"** button applies tension: weak nips slide open and stable ones hold. That makes "stability" visible.

**Diagram C: trade-off triangle.** Density / Stability / Air consumption. A draggable dot shows that you can't max all three.

---

## 4. False-twist texturing (DTY): the most important one

This is how most "polyester" in activewear, leggings and linings gets its stretch and soft bulk. **Feedstock is POY** [HEB p.3].

**Build the explanation in this order:**
1. **The trick behind "false" twist.** Hold a string at both ends and twist the middle: one side gets S twist and the other gets Z. Pull the yarn through continuously and every bit of it gets twisted, then untwisted. Net twist downstream is **zero**. That's why it's "false."
2. **Why bother if it untwists?** While the yarn is twisted, it passes over a **heater** and then a **cooling plate**. Heat lets the polymer relax into the twisted, kinked shape, and cooling sets it. After untwisting, every filament *remembers* a helical crimp, like a hair that has been wrapped round a curling iron. Thousands of crimped filaments push each other apart, and that gives **bulk**. Pulling the crimp straight gives **stretch**.
3. **Drawing happens at the same time** (draw-texturing). The POY is stretched to its finished state in the same zone, at a draw ratio around 1.5–1.8 for PET POY (typical; verify).
4. **The twister.** A stack of spinning friction discs (or a belt nip) rolls the yarn. Typical speeds are around 600–1,200 m/min (typical; verify).
5. **Second heater: stretch vs stability.** An optional second heater after the twister partly relaxes the crimp. That gives a **set** yarn: less stretch, more stable and bulkier-feeling. Skipping it gives **high-stretch** yarn (typical; verify).
6. **Torque, the side-effect.** Textured yarn is "lively." Let a loop hang and it twists on itself (catalogue figure: "Torque in textured yarn" vs "Torque-free yarn" [HEB p.38]). That torque makes knits spiral and skew. Two fixes:
   - Make **S and Z** textured yarns and alternate or ply them so their torques cancel.
   - Use a **detorque jet**. Placed after the set heater, it uses air to remove torque, works for both S and Z yarns, and has no moving parts [HEB p.38].
7. **Finally, intermingle.** Most DTY passes through an interlacing jet before winding, for cohesion in knitting and weaving [HEB p.31–36].

**Animation 3: false twist.** A horizontal yarn path runs: POY bobbin → feed roll → **heater** (glows) → cooling plate → **twister** (spinning disc stack) → draw roll → winder. Twist helices visibly travel *backwards* from the twister through the heater zone. Downstream of the twister the yarn untwists, but the filaments stay wavy and crimped. A toggle switches the heater off: the yarn untwists straight, with no crimp. That's the "aha."

**Animation 4: torque loop.** Recreate the idea of [HEB p.38] as an original drawing. A hanging loop of textured yarn twists up on itself; after a "detorque" toggle it hangs flat.

**Interactive: crimp → stretch.** Drag a handle to pull a crimped DTY filament straight. A readout shows crimp elongation (%), and the yarn springs back when you let go.

---

## 5. Air-jet texturing (ATY): bulk from loops, no heat-set crimp

**Mechanism.** The yarn is **overfed**: pushed into the jet much faster than it's pulled out (up to 40–160% depending on jet [HEB p.48, 50]). High-speed air grabs the slack filaments, throws them into **loops and arcs**, and tangles them into the core so the loops lock mechanically. No crimp memory is involved.

**Wetting first.** The feed yarn is often wetted just before the jet. Water softens the spin finish, filaments slide and loop more easily, and the texture improves. Heavier yarns need more water [HEB p.55].

**Core + effect yarns.** Feed two yarns at once:
- **Core** at low overfeed is the stable backbone.
- **Effect** at high overfeed is the surface loops.

Mix colours, counts or fibres for **effect and slub ("flame") yarns** [HEB p.47].

**What ATY yarns feel like vs DTY:**
- ATY: spun-like and cotton-ish, matte, high cover, **low stretch**, very stable, loops on the surface.
- DTY: smooth, **stretchy**, springy bulk.

**The knob table** (from jet series descriptions [HEB p.47–50]):
- More overfeed → more and bigger loops → bulkier, softer, more cover, weaker per unit count.
- Compact jets → small, tight loops → stable, "extremely compact" yarns for automotive and household textiles.
- Finer filaments (0.5–2.5 dtex/filament) → microfibre ATY for sportswear.
- ATY is slow: winding speeds of roughly 400–1,200 m/min [HEB p.48], against 6,000–7,500 m/min for interlacing on spinning lines [HEB p.7, 9].
- Glass filaments can be air-textured too, for thermal and acoustic insulation [HEB p.52].

**Animation 5: overfeed loops.** Show two rolls with speed readouts, in-speed > out-speed. Slack yarn bunches before the jet, and the air throws it into loops that come out the other side as a fuzzy-looped yarn. An overfeed slider (0 → 100%) changes loop size and density live. A second mode adds a core/effect pair in two colours.

---

## 6. Air covering (AC): wrapping elastane cheaply

Elastane (spandex) is stretchy but sticky, shiny and hard to knit bare. Covering it means wrapping a "hard" yarn around a stretched elastane core.
- **Mechanical covering** wraps it with spindles: single- or double-covered (typical; verify).
- **Air covering** runs the stretched elastane and a textured yarn through an interlacing jet together. Periodic nips bind the sheath to the core. It's faster and cheaper: up to 700–1,000 m/min, and it works with textured *and* staple-fibre sheath yarns [HEB p.41].

**Animation 6.** A pink-ish elastane core is stretched to 3×, a DTY runs alongside, and the jet stamps nips. When tension is released, the core snaps back and the sheath bunches between nips into a soft, bulky covered yarn.

---

## 7. Combining yarns on purpose

- **Draw-twisting / draw-winding (DT/DW).** POY is drawn into flat yarn on a separate machine and interlaced. Warp and weft get different jet limits [HEB p.39].
- **DSY: differential-shrinkage yarn.** Commingle a **high-shrink** yarn (POY-like) with a **low-shrink** one (FDY). Later, when the fabric is heat-finished, the high-shrink filaments contract into the core and the low-shrink ones get pushed out and buckle on the surface. The result is a fuller, softer, often silky or peach-like hand and textural effects [HEB p.43].
- **FOY doubling.** Co-mingle two finished yarns into one end [HEB p.43].
- **Warping (KV).** Interlacing during warp preparation [HEB p.45].

**Animation 7: DSY shrink.** Show two filament colours side by side. A "heat finish" button shrinks one and makes the other loop out.

---

## 8. The support crew (short)

- **Splicers** join two yarn ends with air instead of a knot. The result is short, knot-free and nearly full-strength, and it doesn't cause downstream problems the way knots do [HEB p.57–61].
- **Aspirators** are suction guns that catch and thread a yarn running at thousands of metres per minute without stopping the machine [HEB p.63].
- **Drip detector** spots thick places in the yarn as an early warning that a spinneret hole is fouling [HEB p.71].
- **Air quality matters.** The air must meet ISO 8573-1 oil, dust and water limits, or the jets contaminate and stain the yarn [HEB p.72].

---

## 9. Reading a spec sheet (worked example)

Teach the reader to decode any jet or texturing spec. Columns to explain:
- **Count in jet [dtex].** Total yarn count the jet suits.
- **dtex per filament.** Fineness of each filament; microfibre is below ~1 dtex.
- **Winding speed [m/min].**
- **Yarn tension after the jet [cN/dtex].** Typically 0.1–0.25 for textile jets and 0.06–0.15 for technical ones [HEB p.7, 18]. Tension is normalized per dtex so it compares across counts.
- **Overfeed %.**
- **FP/m.** Nips per metre.
- **Air consumption formula: q = k × (p + 1).**
  - p is gauge overpressure in bar, so p + 1 ≈ absolute pressure. Air use grows linearly with absolute pressure.
  - k grows with nozzle area, roughly diameter². A 1.1 mm channel has k = 0.562 and a 2.2 mm channel has k = 2.250: twice the diameter, four times the air [HEB p.7, 40].

**Interactive: air calculator.** Nozzle diameter dropdown + pressure slider → m³/h per thread × number of threads per machine. It shows why air jets are a big electricity cost, and why the catalogue keeps advertising "15–30% air savings" [HEB p.31, 43].

---

## 10. Side-by-side summary table

| | Flat intermingled (FDY/DT) | DTY (false-twist) | ATY (air-textured) | Air-covered | BCF |
|---|---|---|---|---|---|
| Feedstock | FDY or POY | POY | FDY/POY (+ effect yarn) | elastane + DTY | polymer (one line) |
| Bulk | low | medium–high | high | medium | very high |
| Stretch | low | **high** | low | **very high** | low |
| Hand | smooth, slick | soft, springy | spun-like, dry, matte | soft, stretchy | coarse, resilient |
| Mechanism | air nips | heat-set twist crimp | air loops | air nips on stretched core | hot-fluid bulking + air interlacing |
| Speed | very high | high | low | medium | high |
| Typical uses | linings, wovens, warp | activewear, knits, leggings | outerwear, upholstery, workwear, effect yarns | hosiery, stretch knits | carpet |

---

## 11. Glossary (hover tooltips across the section)

POY, FDY, SDY, IDY, DTY, ATY, BCF, DSY, AC, KV, DT/DW, spin finish, migration, interlacing / intermingling / commingling (define the difference: commingling = combining *two different* yarns), nip / interlacing point, FP/m, knot stability, overfeed, false twist, twister, set heater, crimp, crimp elongation, torque / liveliness, S/Z, detorque, core yarn, effect yarn, wetting, splice, aspirator, dtex, dtex/filament, cN/dtex.

---

## Open items for Eva
- Eva's own intermingling images and papers slot into §3b (leave a marked placeholder block).
- Before shipping, confirm every "(typical; verify)" number against a second source, or cut it.
