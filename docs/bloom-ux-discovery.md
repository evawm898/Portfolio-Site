# Making /bloom easier to use: measurements, options, questions

Discovery, Dec 31 2026. **Nothing on `/bloom` changed.** The options are on one throwaway page, **`/bloom-ux-lab`** (not linked from
the site, marked as a prototype). It runs the real Bloom in a frame and dresses its panel from outside, so every slider you move there
is the real generator. "As it is" in all three menus is today's page exactly.

Eva's three problems: too many controls at once, noisy read-outs, awkward on a phone.

![The options on a phone](img/bloom-ux.png)

## 1. What the page asks today

`node tools/bloom-ux-measure.mjs` measures these. The design-library bar (#712) is included. "Typical" is the lotus, `lotus-v12`.

| | Defaults | Typical |
|---|---|---|
| Controls in the registry / sections | 206 / 31 | 206 / 31 |
| Controls this design uses | 37, in 18 sections | 36, in 15 sections |
| Controls on screen before opening anything | 5 | 8 |
| Read-out at the foot of the panel | 1,510 characters, 609 px tall | 3,870 characters, 1,521 px tall |
| Panel length on a phone (806 px show) | 1,395 px | 2,944 px |

**The panel's length is mostly read-out.** Of the lotus's 2,944 px, 1,521 px are the read-out and only 8 controls are open. The 37
visible controls are spread over closed sections, so the cost is finding one, not scrolling past the others.

**Reaching a control takes taps, not scrolling.** Petals: none. Length, tilt, cup, curl, stamens, texture, infill: 2 taps. Sepals, stem,
sheet thickness: 1. No control needed a scroll. On the lotus, **Get STL is 440 px below the fold**. Opening a section closes the last one, so
going between length and stamens costs 2 taps each way.

**On a phone (390 × 844):**

| | |
|---|---|
| Panel | 61 % of the screen, over the flower |
| Sliders | 18 px tall, all of them (44 px is Apple's minimum) |
| Menus | 25 px |
| Section headings | 23 to 28 px |
| The flower | the camera frames its height, so its width runs off both sides |
| The title | half hidden under the panel |

**The five longest read-outs** on the lotus, with the trial wording:

| Now | Length | Trial |
|---|---|---|
| APEX NIB — the law runs to the 1.60 mm print floor at u 0.9892, then the flank carries on… | 410 | Petal tip: a 0.1 mm point. The petal is 20.0 mm long for 20.0 asked. |
| NEIGHBOURS (export, told, never clamped): tightest pitch 120.00° = 1.000x the nominal… | 399 | Petals pass through each other by up to 1.2 mm. |
| OUTLINE CURVE: 6 points, widest 15.05 mm at u 0.550 · widths scaled 1.750x… | 353 | Petal outline: your drawn curve, 30 mm across at its widest. |
| SPINE CURVE: 3 points, drawn arc 0.960 of the length scaled to 20.0 mm… | 327 | Petal spine: your drawn curve, bending 8° along its length. |
| ROOT TAPER: a 45.0 mm petal is 1.55 mm thick at its root (×1.289 the sheet)… | 292 | Petal root: 1.6 mm thick, to carry a 45 mm petal. |

Beside a control, the longest is Layer offset's 138 characters: "0.50 slot — INACTIVE between layer 1 and 2 (4 vs 5 petals)…". Seven of
the lotus's controls have more than 80.

**A correction to the brief.** #71 was a proposal for the retired Flower page. Bloom never had a Standard and Advanced split: all 206
controls are marked standard. Option A below uses #71's rule (the main adjustment behind each choice) to pick a set for Bloom, and the set
is mine to be corrected, not a ruling.

## 2. The options

### Too many controls

| | What changes | Effect | Cost on /bloom |
|---|---|---|---|
| **A. Simple / All** | A switch at the top. Simple shows 35 of the 206; a control you changed always shows. | Defaults 37 → 18, lotus 36 → 17 | Small. A `tier` on 171 registry rows (the field exists), one switch, one panel-gate route. The set needs your ruling. |
| **B. Search + edited** | A search box; tap a result and its section opens there. Sections say "3 edited". | Any control in one tap after typing. Removes nothing. | Small. Page only, no registry change. |
| **C. One part at a time** | Buttons for Arrangement, Petal, Head… and only that part below. | One heading in place of 7 | Small to medium. Changes how sections open, which the panel gate checks in detail. |

A and B work together.

### Noisy read-outs

| | What changes | Effect on the lotus | Cost on /bloom |
|---|---|---|---|
| **A. One line** | "52,246 triangles · 66 mm · 3 notes". Tap for everything, word for word. | 1,521 px → 42 px | Small. The text stays, so the gates that read it still can. |
| **B. Short notes** | The size, then one plain sentence for each thing worth knowing. `!` marks what differs from what you asked. The full text is one tap away. | 1,521 px → 531 px, or 369 px in the bottom sheet | Medium. Each sentence needs wording and must stay true, and there are roughly 60 kinds of line (a text search, not a count). |

Both also cut the text beside a control to its value ("5", not "5 — per whorl 4 / 5 / 5 / 3: Layer 1…").

### On a phone

All three make sliders and menus 44 px, hide the title, and frame the flower's width.

| | What changes | Good for | Cost on /bloom |
|---|---|---|---|
| **A. Bottom sheet** | The panel is a sheet at the bottom. Drag or tap its handle: low, half, full. The flower moves up into what is left. | Seeing the flower while you work | Medium. Layout, the handle, the camera offset. |
| **B. Flower / panel** | One or the other fills the screen, with one button. | The largest of each | Small. You cannot see a change while you make it. |
| **C. One control** | The flower fills the screen with one slider under it. Previous and Next walk its section; tap a control's name in the full list to bring it down. | Tuning one thing slowly | Medium. A second drawing of each control to keep in step. |

## 3. What I would do

Read-outs A first: it is the smallest change and halves the panel. Then controls A and B together, and phone A. Phone C is the best of the
three for one slider and could come later on top of A.

## 4. Questions for Eva

1. **Controls:** A, B, A and B together, or C?
2. **The Simple set.** Open A and look for what is missing or should not be there. The 35 are: petals, spread, placement, depth; petal length,
   width, tip shape, tilt, cup, spine curl; infill and its density; texture and its height; head rise; stamens, their length and coil; style and its length;
   sepals, their size and angle; stem length and width; leaf type, length and nodes; inflorescence, florets, pedicel length and angle; sheet thickness.
3. **Should Simple be what opens?** Or All, as now?
4. **Read-outs:** A (one line) or B (short notes)?
5. **The five wordings** in §1: right, or which should say something else?
6. **May the short version leave out the print warnings that say "unvalidated"?** The full text keeps them.
7. **Phone:** A, B or C?
8. **The flower's width on a phone.** Framing it is a fix rather than an option. May it ship on its own first?
9. **On a phone, should auto-rotate start off?** It moves the flower while you judge a slider.
10. **Where should Get STL live on a phone:** at the foot of the panel as now, or in the bar with Save and Library?

## 5. Limits

- The prototype's sizes are Chromium's at 390 px. How a slider feels under a thumb on the iPhone Duo is what your visit is for.
- The frame costs the prototype about 110 px of height that `/bloom` itself would have.
- When you have ruled, delete `bloom-ux-lab.html`, `bloom-ux-lab.js` and `tools/shot-bloom-ux.mjs`.
