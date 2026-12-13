# D/E/F: Increases and floats, colour, and faults on V-bed flat knitting machines

Researched 2026-12-13. No Wikipedia cited. Each quote is verbatim and under 30 words.
**CONFIRMED** = two independent credible sources agree. **SINGLE** = one credible source. **UNSUPPORTED** = no credible source found.
Page numbers for Spencer come from the OCR text, so they may be off by one. "PDF p." means the page in the PDF file, not the printed page number.

## Sources used (keys)

| Key | Source | URL |
|---|---|---|
| SPE | D. J. Spencer, *Knitting Technology*, 3rd ed., Woodhead, 2001. I read it through an archive.org full-text upload that appears to come from a third party. Cite the book, not the upload. | https://www.sciencedirect.com/book/9781855733336/knitting-technology (cite by page) |
| UND | J. Underwood, *The design of 3D shape knitted preforms*, PhD thesis, RMIT, 2009 | https://research-repository.rmit.edu.au/articles/thesis/The_design_of_3D_shape_knitted_preforms/27579813 |
| KO | J. McCann, "Knitout (.k) File Format" spec v0.6, CMU Textiles Lab | https://textiles-lab.github.io/knitout/knitout.html |
| MC16 | McCann et al., "A Compiler for 3D Machine Knitting", ACM TOG 35(4), SIGGRAPH 2016 | https://homes.cs.washington.edu/~ztatlock/599z-17sp/papers/knitting-mccann-siggraph16.pdf (record: https://www.ri.cmu.edu/publications/a-compiler-for-3d-machine-knitting) |
| KW | Knitwork reference, CMU Textiles Lab (the About page says: "created by the Carnegie Mellon Textiles Lab") | https://knit.work/split ; https://draft.knit.work/width-increase/ |
| MIT | "machine knitting" lab notes on the Shima Seiki SWG091N2, MIT Center for Bits and Atoms. The page names no author; the URL suggests A. Kaspar. | https://akaspar.pages.cba.mit.edu/machine-knitting/ |
| VK | Narayanan, Wu, Yuksel, McCann, "Visual Knitting Machine Programming", ACM TOG 38(4) art. 63, 2019 | https://doi.org/10.1145/3306346.3322995 |
| NAR | V. Narayanan, *Foundations for 3D Machine Knitting*, CMU-CS-21-140, 2021 | http://reports-archive.adm.cs.cmu.edu/anon/2021/CMU-CS-21-140.pdf |
| ST-L | Stoll, *Training of Manual Flat Knitting Machine*, ident 223788_01 EN, 2013 | https://nfc.stoll.com/faq/223788_01_train_learner_en.pdf |
| ST-M | Stoll, *M1plus Handling and Programming*, 253492_06, 2018 | https://nfc.stoll.com/faq/253492_06_train_en.pdf |
| ST-A | Stoll, *M1Plus Additional Topics*, 253493_02, 2014 | https://nfc.stoll.com/faq/253493_02_train_en_p.pdf |
| ST-B | Stoll EKC user guide, "Intarsia binding / Gore binding" (English text at a pl-PL path) | https://nfc.stoll.com/faq/ekc_userguide/pl-PL/9048267531.html |
| ST-C | Stoll EKC user guide, "Intarsia Yarn Carriers with CMS Machines" (English text at an it-IT path) | https://nfc.stoll.com/faq/ekc_userguide/it-IT/9048217355.html |
| EP867 | H. Stoll GmbH, patent EP0900867A2, "Method for making knitwear on a flat bed knitting machine", 1999 | https://patents.google.com/patent/EP0900867A2/en |
| ADI | adidas AG, patent US11821117B2, "Article comprising a knit element" | https://patents.google.com/patent/US11821117B2/en |
| SHI | Shima Seiki, MACH2X specifications page. This is a printout dated 2017-12-06 of shimaseiki.com/product/knit/mach2x/index3.html, now hosted by SUTD. | https://www.sutd.edu.sg/dmand/wp-content/uploads/sites/14/2025/10/Shima-Seiki-MACH-XS153.pdf |
| KN-M | Kniterate User Manual v2.1.6 | https://www.kniterate.com/wp-content/uploads/2020/03/Manual_v2.1.6.spreads.pdf |
| KN-S | Kniterate support, "5. Check the program for errors". The page returns 403 to automated fetch, so the quote comes from the search-engine index; check it by hand. | https://support.kniterate.com/hc/en-us/articles/11698092127005-5-Check-the-program-for-errors |
| NAT | S. Natarajan, "Knitted fabric defects", module 17, *Textile manufacturing and testing*, e-PG Pathshala / INFLIBNET | https://ebooks.inflibnet.ac.in/hsp08/chapter/knitted-fabric-defects/ |
| BUCK | H. D. Buck, *Flat Machine Knitting and Fabrics*, 1921 (Project Gutenberg #57054, public domain) | https://www.gutenberg.org/ebooks/57054 |

---

## D. Increases and floats

### D1. Tuck increase leaves a small hole or eyelet. CONFIRMED
How it works: stitches are moved outward to open a gap, and the empty needle is then tucked or knitted on the next course. Nothing holds the feet of the first loop, so an eyelet opens.
- SPE §19.13, p.236: "when knitting recommences on the empty needle, a 'tuck stitch' type of eyelet hole is formed"
- UND §4.2, PDF p.86: "This results in an empty needle within the fabric and a small hole forming when knitting recommences."
- MC16 §3.4: "the width of a course can be increased by moving stitches apart and filling this gap with a tuck in the next course."
- MIT: "Hole (tuck, even worse than kickback) vs no hole (split stitch)"
- ST-L, PDF p.71 (the same mechanism used on purpose as lace): "needles will be free, which then are picked-up again through the subsequent knitting (= tuck). At this position results a hole = pointelle"
- Note: UND p.64 says a single tuck at a short-row step closes the small hole there: "This can be overcome by inserting a single tuck stitch where the step occurs". A tuck can therefore close a hole at a short-row step even though a tuck increase opens one.

### D2. Split stitch (split increase) gives no hole. CONFIRMED
How it works: in one move the needle draws a new loop and hands its old loop to the opposite-bed needle, so both wales keep a loop.
- KO, `split`: "Pull a loop formed in direction D by the yarns in carriers CS through the loops on needle N, transferring the old loops to opposite-bed needle N2 in the process."
- SPE §19.13, p.236 (latch-needle method): "a loop is transferred to an opposite bed loop but immediately, the delivering needle receives a new loop whilst at transfer height"
- SPE §19.13 (compound-needle method): "the receiving needle takes and shares half of a loop on a delivering needle in the opposite bed"
- KW /split: "Splits can be used to perform width increases without leaving holes"
- MC16 §3.4: "A visually more pleasing increase can be performed by using a split instead of a tuck."
- ST-L, PDF p.93: "Split technique / Dividing stitches to avoid hole formation"
- MIT: "This prevents the creation of holes when increasing the width."
- SHI (the split stitch is a sales feature): "Split Stitch technique also allows efficient knitting by eliminating empty courses."
- KW /split-increase (a trade-off): split increases "are less efficient than tuck increases, and require more tuning than twisted tuck increases."

### D3. Kickback. The definition is CONFIRMED; its use for increases is SINGLE
The sources define kickback as a carriage or carrier move that reverses a short way so the yarn sits on the correct side of the next needle. Your brief's wording, "knitting the new needle in the opposite direction so the yarn catches", matches only MIT.
- ADI: "kickback refers to the movement of a carriage in a first direction and then a slight movement of the carriage in the reverse" direction
- KO, Interpretation: "A knitout interpreter must add yarn carrier motions (called "kickbacks" in manual knit programming)"
- MIT (increase use, SINGLE): "Kickback subdivides the yarn sequence so that the knit operation is done in the opposite direction, which ensures that empty needles can be cast on directly"
- ADI (cost): "kickback may increase knitting times by at least 50% or more."
- Related technique: KW describes a "twisted tuck increase", which "fills the gap with a tuck constructed in the direction opposite the knitting direction".

### D4. Front miss and back miss: where the float lies, and automatic transfer
- **A float lies on the back of the fabric. CONFIRMED** for knit/miss work on one bed.
  - SPE §10.4.2, p.106: "the floats on the technical back can create problems of snagging."
  - ST-L, PDF p.85: Float Jacquard: "On the fabric back the colors are not knit, but instead they are guided from A to B by floats."
  - UND glossary, PDF p.10: Float stitch "creates a straight 'float' of yarn… If there is no stitch before the float stitch, a ladder is formed."
- **On Shima Seiki, the front-miss and back-miss codes trigger automatic transfer (the "link process"). SINGLE (MIT only).**
  - MIT: "`116` (front miss), `117` (back miss). The front/back misses are variants that trigger the automatic transfer (link process)."
  - MIT: "by default, they trigger transfer operations if the needle on the other bed has one (or multiple) loops."
- **Exactly which side the float lies on for a "front miss" versus a "back miss". UNSUPPORTED.** No maker document defining codes 116 and 117 was found (KnitPaint documentation is not public).
- Float limits, which are useful context:
  - SPE p.93: "Six adjacent needles are usually the maximum number for a continuous float"
  - KN-M: "Floats a maximum length of 6-7 stitches in fair isle knitting."

---

## E. Colour on a flat machine

### E1. Stripes. Carrier changes between courses: CONFIRMED. Parking at the selvedge: CONFIRMED. Yarn carried up the edge: SINGLE
- SPE §10.1, p.101: "On flat and straight bar frames, yarn carrier changes can take place during the pause in knitting on completion of each traverse."
- ST-M, PDF p.77: "The colored stripe will be knitted with yarn carrier 3 in the right home position"
- ST-M, PDF p.83 (carrier settings): "Parking (waiting position) at the fabric selvedge with an additional distance (needles)."
- KN-S (search-index text only): "Don't park feeders over the knitting area - you will break needles."
- EP867 (SINGLE; this is the edge loop left between stripes of the same colour, which is then cut by hand): "there are loops of thread at the edges"
- I found no maker source saying in so many words that the idle yarn "floats up the selvedge". Treat that phrasing as an inference from EP867.

### E2. Intarsia. CONFIRMED
Each colour field has its own carrier, there are no floats behind the work, the carriers reciprocate and stay inside their own fields, and neighbouring fields are joined by a tuck or a stitch at the boundary.
- SPE §10.2, p.103: "Each block of needles knits a separate coloured area (field), for which it is exclusively supplied with its own particular yarn"
- SPE p.103: "The yarn then passes to the course above and does not float across the backs of needle loops."
- SPE Fig. 10.2, p.102: each carrier "travels only between its own carrier stops… All carriers traverse in the same direction at a particular course."
- SPE p.104 (left-to-right on one course, right-to-left on the next): "This is the normal reciprocating movement found on all V-bed flat machines"
- SPE p.104 (the join): "Most automatic methods of knitting intarsia entail some way of overlapping (encroachment) of adjoining areas into each other"
- ST-L, PDF p.88: "the color areas are connected for example with a tuck since each area is knitted with a separate yarn carrier (= intarsia yarn carrier)."
- ST-B: "Under binding is meant the way of interconnecting two neighboring knitting areas (color fields)." Its default is the tuck. With no binding: "Both color fields don't carry out any binding = vertical opening"
- ST-C (Stoll intarsia carriers stop and swivel inside their own field): "The brake is actuated and the yarn carrier is stopped at the end of the color field."
- ST-C: "The yarn carrier is in the neighboring field, what can lead to a binding of the thread in the wrong color field."
- VK §7 (CMU): "Intarsia colorwork involves knitting different sections of the object with yarns of different colors."
- Capacity: ST-L says "A maximum of 31 colors in each pattern row is possible!" This is SINGLE, for the Stoll machines covered.
- "Carriers don't cross" is supported only indirectly (SPE: own carrier stops; ST-C: carriers stop and swivel in their own field). Stoll also warns that carriers sharing a rail "would collide" (ST-A). This is CONFIRMED in substance, but no source uses the word "cross".

### E3. Two-colour jacquard on two beds: backing types. CONFIRMED
- SPE §10.4.1, p.105: "In two-colour jacquard, certain needles will be selected to knit colour A from the first feed… remaining needles being selected to knit colour B."
- **Birdseye or twill back.** SPE p.108: it is "achieved by knitting the backing on alternate needles only and arranging for each colour to be knitted by odd backing needles at one feed and even needles at the next." ST-L, PDF p.85: "The jacquard colors are knitted racked in 1x1 on the rear needle bed."
- **Striped back.** SPE p.108: "With horizontally striped backing, all dial needles will knit at every feeder". ST-L, PDF p.85: "Each jacquard color is worked on all needles on the rear needle bed."
- **Ladder back.** SPE p.108: "it is possible to select only certain needles to remain in action to knit the backing; for example, 1 in 3 or 1 in 5. This is termed ladder backing." ST-M, PDF p.101–102, uses the names "Jacquard with ladder back (Cross-tubular)" and "1x2".
- **Float back (single-bed jacquard).** SPE p.106 and ST-L p.85 (quoted in D4). VK Fig. 14: Fair Isle has "a distinctive look on the reverse side due to "floating" yarns not used in stitches."
- SPE p.108 notes that birdseye gives "a pleasing, scrambled-colour appearance on the backing side".

### E4. Plating. CONFIRMED
Two yarns go into the same hook. One shows on the face and the other on the back, and the result is controlled by feed angle, tension and which yarn sits nearer the hook.
- ST-L, PDF p.91: "When plating two threads are inserted in the needle hook." Its types are "Color plating" and "Elastane plating".
- SPE §6.8.3, p.56: "The basic rule of plating is that the yarn positioned nearest to the needle head shows on the reverse side of the needle loop"
- SPE p.56: "It is essential to control yarn tension, angle of feed and the already-formed loops throughout the whole knitting cycle."
- SPE p.56 (feed): the back yarn is "fed at a low angle across the open latches"; the face yarn is "fed at a sharp angle above it". Spencer describes this for single jersey, not specifically for V-bed machines.
- SPE p.55: each yarn "has been separately supplied through its own guide or guide hole to the needle hook"
- VK §7: "two yarns are used in every stitch, with one running slightly in front of the other in order to make it appear on the front"
- SHI lists "Plating Carrier supported", and ST-M allows up to "4 plating yarn carriers" per yarn field. Both machine routes therefore exist: one dedicated plating carrier, or separate carriers.

---

## F. Faults on flat knitting machines and how they happen

### F1. Dropped stitch leads to a ladder running down the wale. CONFIRMED
- SPE §9.3, p.92: "A drop stitch fault will result if a needle releases its old loop without receiving a new one."
- SPE p.61: "If the yarn breaks, needle loops successively unmesh down a wale… this structural breakdown is termed laddering"
- UND, PDF p.88 (repeated transfers): "increases the chances of fault occurring such as dropped stitches (resulting in laddering)"
- BUCK ch. II (the latch closes before the hook can catch the yarn): "it would be impossible for the hook to catch the yarn for the next stitch. When this happens we have what is called a drop stitch"
- KN-M, troubleshooting p.59, lists the causes of "Machine is dropping stitches": "A needle is broken", "A jack is broken", "Wrong stitch size", "Failed transfer".

### F2. Too many loops stacked on one needle. CONFIRMED, but the sources give different limits
- MIT (Shima SWG091N2): "Our machine can only safely knit through 2 loops. 3 loops are possible but can fail depending on the tension. Beyond that number (>3), the knit operation is likely to fail"
- SPE §9.6 (the tuck stitch), p.96: "up to four successive tucks can be accumulated before tension causes yarn rupture or needle damage."
- SPE p.96: "The limit is affected by machine design, needle hook size, yarn count, elasticity and fabric take-down tension"
- SPE p.93: "the maximum number of successive floats on one needle is four."
- The difference: MIT reports 2–3 loops knitted through on one machine; Spencer gives a general limit of 4 accumulated tucks. Show both.

### F3. Yarn lifting on the bed at short-row edges or held needles; the need for pressers and sinkers. CONFIRMED
- MIT: "the tension at the boundary tends to make the yarn accumulate and raise on the bed, which can lead to failed stitches."
- MIT: the advice is to use "the *presser plate*… which automatically pushes on the yarn to enforce that it is down"
- SPE §19.11.6, p.232: pressing-down devices keep old loops low "They are thus prevented from rising ('riding-up') and staying on the latch spoons as the needles rise"
- UND §3.3.8, PDF p.47: "The sinkers ensure that the knitted fabric (previous stitches) does not rise up and interfere with the knitting, causing problems."
- UND, PDF p.82: "These held stitches are under the greatest amount of stress." This refers to held stitches at the fabric edge.
- KN-M limit: "Short-rowing a maximum of 2-3 rows in the center of the piece." Related troubleshooting entry: "Yarn is piling up on the needle bed".

### F4. No or too little take-down, so loops ride up and do not knock over. CONFIRMED
- UND §3.3.6, PDF p.45: take-down provides "a tension on the fabric during the descent of the needle and the dropping off of the old stitch."
- SPE §19.9, p.230: "held loops will receive excessive tension. Other wales, where more continuous knitting occurs, tend to receive insufficient tension."
- SPE §19.11.6: pressers ensure "a 'clean' knitting action, irrespective of… the lack of takedown tension"
- NAT §2.4: for "Tuck or double stitches" the cause is "Fabric take-up is too weak or insufficient". This source describes circular knitting.
- BUCK (hand flats used hanging weights): "the fabric back of the needle plate has a weight on it, thereby giving to each loop a downward pull."

### F5. Carrier collides with a selected or raised needle. CONFIRMED, with the KN-S caveat
- MIT: "Care must be taken to ensure the carrier do not conflict with the needles (i.e. a carrier cannot be somewhere where a needle is triggered)."
- KN-S (search-index text only): "Don't park feeders over the knitting area - you will break needles."
- Related carrier-against-carrier case, ST-A, PDF p.45: "The specified yarn carriers can not be laid on the same rail… because the yarn carriers would collide!"

### F6. A knot or slub reaches the carrier or hook; knot catchers and stop motions. CONFIRMED
- SHI (Top tension): "Large knots cause machine stop. Small knots cause 0-9 courses at specified knot detection speed, then automatically resume at set speed."
- SHI (Stop motion): "Yarn break, large knot, fabric pileup, shock detection, piece count, over-torque, program error, etc."
- KN-M §6.5, p.37: "The knot sensor detects knots as the yarn passes through it."
- KN-M §8.6.2, p.47: "If it is a small knot that is tied up tightly, you can knit it with a lower speed for 2 to 3 rows"
- KN-M, PDF p.20 (the PDF prints two pages per sheet): "irregularities like lumps could get stuck in the needles or yarn feeders."
- SPE p.156 (circular machines): detector points stop the machine for "a fault or malfunctioning element such as a yarn slub, fabric lump, needle head, latch spoon"
- NAR p.17: machines carry "sensors that identify knots or slack in the yarn."
- **Broken or damaged latch:**
  - SPE p.23: latch needles are "prone to making needle lines… particularly if the latch was damaged or there was dirt in the trick"
  - NAT §2.5, vertical stripes: "Needle should be straight as well as from broken latch"
  - KN-M: "Needle latch is stuck underneath the hook"
  - These are CONFIRMED.

### F7. Fault-finding tables from makers and textbooks. Found two
- **Kniterate User Manual, ch. 11 "Troubleshooting", pp.58–60 (KN-M).** Entries: Yarn is breaking; Yarn is tangling; Machine is dropping stitches (broken needle or jack, wrong stitch size, wrong edge tension, failed transfer); Holes ("Breaking yarn", "Failed transfer"); Needle is not knitting; Yarn is piling up on the needle bed; Knit rolling up in rollers; Carriage isn't moving.
- **Natarajan, e-PG Pathshala module 17 (NAT).** Covers holes, drop stitches, tuck or double loops, vertical stripes (needle lines), and barriness, each with causes and remedies. Its context is circular knitting. Example: "Drop stitches or runners are the result of a defective needle."
- **Press-off:**
  - SPE p.92 uses "press-off" both for a deliberate press-off and for a fault.
  - SPE §13.6, p.152–153 (Milano rib, a double-jersey structure): "there is a danger of a yarn breakage causing a press-off at the all-knit course."
  - KN-M §8.4.4 calls a deliberate press-off "Dropping an unfinished knit".
  - No Shima or Stoll fault table was found online.
- **The miss stitch as an accidental fault.** SPE p.93: "The miss stitch can occur accidentally as a fault due to incorrectly set yarn feeders." This is SINGLE.

---

## Summary table

| # | Claim | Status | Main sources |
|---|---|---|---|
| D1 | A tuck increase (stitches moved out, then the empty needle tucked) leaves an eyelet or hole | CONFIRMED | SPE, UND, MC16, MIT, ST-L |
| D2 | A split knits a new loop and transfers the old loop to the opposite bed, so there is no hole | CONFIRMED | KO, SPE, KW, MC16, ST-L, MIT, SHI |
| D3a | Kickback = the carriage or carrier reverses briefly to reposition the yarn | CONFIRMED | ADI, KO |
| D3b | Kickback knits the new needle in the opposite direction so it catches the yarn on an increase | SINGLE | MIT |
| D4a | Miss stitches leave floats on the fabric back | CONFIRMED | SPE, ST-L, UND |
| D4b | On Shima, front miss (116) and back miss (117) trigger automatic transfer (link process) | SINGLE | MIT |
| D4c | Which side the float lies on for a front miss versus a back miss | UNSUPPORTED | none |
| E1a | Stripe carriers change at the end of a traverse | CONFIRMED | SPE, ST-M |
| E1b | The idle carrier parks at the selvedge, not over the knitting | CONFIRMED (KN-S read from the search index only) | ST-M, KN-S |
| E1c | Idle stripe yarn leaves loops or floats up the edge | SINGLE | EP867 |
| E2 | Intarsia: one carrier per field, no floats, reciprocating, fields joined by tuck or stitch | CONFIRMED | SPE, ST-L, ST-B, ST-C, VK |
| E2b | Intarsia carriers "never cross" (as a stated rule) | Supported indirectly only | SPE, ST-C, ST-A |
| E3 | Jacquard backs: birdseye/twill, striped, ladder, float | CONFIRMED | SPE, ST-L, ST-M, VK |
| E4 | Plating: two yarns in one hook; position, angle and tension decide which yarn shows | CONFIRMED | SPE, ST-L, VK |
| F1 | A dropped stitch runs a ladder down the wale | CONFIRMED | SPE, UND, BUCK, KN-M |
| F2 | Stacked loops fail to knit through (limit 2–3 per MIT, 4 tucks per Spencer) | CONFIRMED (the numbers differ) | MIT, SPE |
| F3 | Yarn lifts at short-row edges or held stitches; presser and sinkers prevent it | CONFIRMED | MIT, SPE, UND, KN-M |
| F4 | Too little take-down: loops ride up and fail to clear or knock over | CONFIRMED | UND, SPE, NAT, BUCK |
| F5 | A carrier hits a selected needle, breaking needles | CONFIRMED (KN-S from the search index only) | MIT, KN-S |
| F6 | Knot or slub: the knot sensor stops the machine or slows it; damaged latches cause needle lines | CONFIRMED | SHI, KN-M, SPE, NAR, NAT |
| F7 | A maker fault-finding table exists | CONFIRMED (Kniterate manual) plus a textbook table (NAT, circular) | KN-M, NAT |
| F7b | A Shima or Stoll public fault table | UNSUPPORTED (not found) | none |

### Caveats
- I could not read Spencer from Google Books. The text came from a full-text upload on archive.org (the "knitting-technology" item), which appears to be an unauthorised copy. Cite the book itself, by section and page.
- support.kniterate.com returns HTTP 403 to automated fetch, so the KN-S quotes are search-index snippets. Check them in a browser before publishing.
- The NAT fault table is about circular knitting. For flat-machine specifics, use the Kniterate manual's table.
- MIT's front/back miss codes are lab notes on Shima KnitPaint codes, not Shima documentation.
