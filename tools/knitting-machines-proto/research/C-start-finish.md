# C. Starting and finishing a piece on a V-bed (flat) knitting machine

Research notes, 2026-12-13. Every claim lists the source, a URL and a short verbatim quote.
Status: **CONFIRMED** = two independent credible sources; **SINGLE** = one source; **UNSUPPORTED** = no source found.
No Wikipedia used.

**Source notes and caveats**
- Spencer = D. J. Spencer, *Knitting Technology*, 3rd ed., Woodhead, 2001. Quotes are from the OCR text of an
  archive.org upload (https://www.sciencedirect.com/book/9781855733336/knitting-technology (cite by page)), which looks like a third-party scan. For
  the public page, cite the book and page, or Google Books, rather than that upload. Page numbers come from the
  OCR running heads.
- Kniterate support pages (support.kniterate.com) returned HTTP 403 to every fetch. The Kniterate quotes below
  come from search-engine snippets of those pages and are marked "(snippet)". Check them in a browser before
  you publish.
- Underwood's RMIT thesis (figshare file 50747985) could not be downloaded (403/202). The record is at
  https://research-repository.rmit.edu.au/articles/thesis/The_design_of_3D_shape_knitted_preforms/27579813.
  Nothing from it is used here.
- Several Stoll nfc.stoll.com "ekc_userguide/en" pages now return 404. The "ckc_userguide/en" pages still work.
- Terminology trap: Stoll's **"cast-off"** means *pressing off* (knitting without yarn so that every loop drops
  and the needles are empty). It does not mean binding off. Stoll calls the secure edge **"binding-off"**.

---

## 1. Bringing a new yarn in: grippers, clamps, the yarn inserting hook, the cutter

**1a. Where the end is held. A clamping/holding-and-cutting unit sits at the edge of the needle bed, on each side. CONFIRMED**
- Shima Seiki patent EP2354285 A1 (applicant Shima Seiki Mfg.), https://data.epo.org/publication-server/rest/v1.2/patents/EP2354285NWA1/document.html
  - "Conventionally in a flatbed knitting machine, a knitting yarn holding and cutting device has been attached to an edge of a needle bed"
  - "each hook bar corresponds to each yarn carrier used for knitting respectively, and holds the knitting yarn end part."
- Shima Seiki MACH2XS153 spec sheet (via SUTD), https://www.sutd.edu.sg/dmand/wp-content/uploads/sites/14/2025/10/Shima-Seiki-MACH-XS153.pdf
  - "Yarn cutter ... Single-unit system includes 1 yarn cutter and 2 yarn grippers. Both sides standard."
- Stoll training, *M1Plus Additional Topics* 253493_02 (2014), https://nfc.stoll.com/faq/253493_02_train_en_p.pdf
  - "OKC machines can optionally have 8 or 16 clamping and cutting positions on each side of the machine."
  - "Activate this option field if the machine has two 16 times clamping and cutting beds."

**1b. The gripper brings the free end to the first needle and holds it until the new stitches anchor it. When the yarn goes out, the yarn is gripped and cut. CONFIRMED**
- J. Lin, *Formalizing Object Equivalence in Machine Knitting*, CMU PhD thesis CMU-CS-24-148 (2024), p. 6, https://www.csd.cmu.edu/sites/default/files/phd-thesis/CMU-CS-24-148.pdf
  - "When a carrier is activated, or brought in, a gripper brings the free end to the needle that uses it and holds it secure until the yarn carrier is used"
  - "when a yarn carrier is brought out, a gripper grabs the carrier's yarn and cuts it."
- Spencer p. 242 (Tsudakoma TFK flat machine)
  - "When the garment component is completed, the yarn ends are clamped and severed by an automatic cutting device."
- Spencer p. 232
  - "With separated garment piece knitting it is also necessary to employ thread cutters and trappers, otherwise yarn ends will wrap around the rollers."

**1c. The yarn inserting hook is a separate helper. Knitout gives it its own semantics (inhook / releasehook / outhook). CONFIRMED (definitions), source: the knitout spec plus papers that use it**
- Knitout spec v0.6 (CMU Textiles Lab), https://textiles-lab.github.io/knitout/knitout.html
  - in: "Indicate that the given carrier set should be brought into action from the yarn grippers when next used."
  - inhook: "Indicate that the given carrier set should be brought into action using the yarn inserting hook when next used."
  - "The inserting hook will be parked just before the first stitch made with the carriers."
  - releasehook: "Release the yarns currently held in the yarn inserting hook."
  - "Must be proceeded by a call to inhook with the same carrier set and at least one knitting operation."
  - outhook: "Bring a set of carriers out of action, using a yarn inserting hook to bring their yarns to the grippers."
  - Design note: "'in[hook]' marks carriers to be inserted when next they are used, instead of inserting them directly."
- V. Narayanan, *Foundations for 3D Machine Knitting*, CMU PhD thesis CMU-CS-21-140 (2021), https://www.csd.cs.cmu.edu/sites/default/files/phd-thesis/CMU-CS-21-140.pdf
  - "Some machines may support an additional yarn handling helper device that helps hold the yarn during insertion and removal."
  - "When a yarn is removed, it is cut and the connection between it and its last stitch is broken."
- M. Hofmann, *KODA: Knit-Program Optimization by Dependency Analysis*, UIST '24 (Northeastern), https://par.nsf.gov/servlets/purl/10613534
  - "Inhook operations activate the yarn-inserting-hook that holds the head of the yarn until it has been stabilized by forming multiple loops."
  - "This hook blocks needles near the first loop formed on the yarn and prevents split and transfer passes."
- CMU Textiles Lab tutorial "Knitting with Knitout Part One", https://textiles.cs.cmu.edu/posts/2017/11/27/kout1/
  - "What we need to do is use the yarn inserting hook to grab the free end of the yarn we want to use"
  - "we'll need to tell the machine that we're done with yarn 6, and it can cut the yarn"

**1d. When the end is released: once the first course or courses have anchored it. The reported counts run from about one course to ten or more. CONFIRMED that release comes after a few courses; the exact number varies by machine and source**
- Knitout spec example file (Shima SWG091N2): `releasehook` comes right after the two-pass alternating-tuck cast-on, before plain knitting.
  - "This example file uses an alternating-tuck cast-on, followed by two rows of plain knitting, and drops instead of binding off."
- KODA (Hofmann, UIST '24), link above
  - "ideally, it is released after a carriage pass that forms enough loops to hold the yarn stable in the knitgraph (e.g., ten loops)"
- Shima Seiki patent US5040384 (priority 1989), prior-art description, https://patents.google.com/patent/US5040384
  - "The starting feed end 105a for the set-up yarn 105 is released from the gripper 106 when the next several and ten-odd courses have been knitted."
  - (The German family member DE4003667A1 says the same: "mehr als zehn weitere Maschenreihen". It is the same filing, so it does not count as independent.)
- Novacept patent WO2001061095A1 (2000), https://patents.google.com/patent/WO2001061095A1/en
  - "its free end captured by the yarn cutter and gripper 100"
  - "until a predetermined number of initial courses, e.g. four, have been knit."

---

## 2. Casting on to empty needles

**2a. "Knitting" an empty needle gives a tuck-like loop, because there is no old loop to pull the new one through. CONFIRMED**
- A. Kaspar, "Introduction to Machine Knitting: Casting", MIT CBA, https://akaspar.pages.cba.mit.edu/machine-knitting/casting.html
  - "The main reason is that a knit stitch only works if there is already a previous loop on the needle. If there is not, then the result is something more similar to a *tuck* operation."
- Spencer p. 95 (Fig. 9.6 "Commencing knitting on an empty rib needle"): the tuck-loop configuration can be produced
  - "By commencing knitting on a previously empty needle (Fig. 9.6). As the needle was previously empty, there will be no loop in the wale to restrict the feet of the first loop"
  - "The effect is clearly visible in the starting course of a welt."
- Spencer p. 17: "A wale commences as soon as an empty needle starts to knit."
- McCann et al. 2016 (formal model): knit is defined only for a non-empty needle ("Given: ... n ≠ []"), whereas tuck has no such condition. https://homes.cs.washington.edu/~ztatlock/599z-17sp/papers/knitting-mccann-siggraph16.pdf

**2b. Alternate-needle cast-on: tuck or knit every other needle in one direction, then fill in the skipped needles on the return pass. CONFIRMED (academic sources)**
- Kaspar (MIT), link above, "Interlock Hem":
  - "alternate stitches and floats going in one direction, and then fill the missing non-cast needles only while going in the opposite direction, and then all needles can be stitch knit."
  - Why one pass is not enough: "a full row of same-direction tucks is not stable"
- CMU Textiles Lab kout1 tutorial, link above
  - "if we tuck on consecutive needles, the stitches we make won't be very stable"
  - "Then we'll turn around and tuck on all the needles we skipped."
- Knitout spec example ("alternating-tuck cast-on": tuck - f10, f8 ... f2, then tuck + f1, f3 ... f9), link above.

**2c. Industrial "set-up course": a zigzag of yarn between front and back needles (1x1 rib), then a few courses of tubular knitting to lock it. CONFIRMED**
- Shima Seiki patent EP1380677 A1 (applicant Shima Seiki), https://data.epo.org/publication-server/rest/v1.2/patents/EP1380677NWA1/document.html
  - "The set-up knitting comprises a set-up course knitting for knitting a set-up course by feeding yarn alternately to the needles of front and back needle beds"
  - "and a loosened loop prevention knitting for preventing loosening of the loops by feeding the yarn continuously to the loops retained on the needles on the front and back needle beds"
- Shima Seiki patent US5040384, link above: forward-stroke yarn fed "to the needles R1, F3 in zigzag pattern."
- Stoll Training, *Manual Flat Knitting Machine* 223788_01 (2013), §8 "Start with Comb", p. 37, https://nfc.stoll.com/faq/223788_01_train_learner_en.pdf
  - Step 3: "Activate all cams (= all levers 1-8 down) and set stitch cam position NP 2 - 2." (first pass, all needles both beds = the "net row")
  - Step 7: "Change the stitch cam position NP to 3 – 3 and knit one tubular course"
  - Step 8: "Change the stitch cam position NP to 1 – 1."
  - Stitch-cam table, p. 35: NP1 "tight" for "Net row / Knitting on empty needles"; NP3 "loose" for "Tubular".
- Spencer pp. 181–182 (rib welts): "a welt sequence that is produced by causing the sets of needles to act independently of each other after the 1 x 1 rib set-up course." The tubular (French) welt "is the most popular welt because it is a balanced structure that is reversible, lies flat, can be extended to any depth and is elastic."
- H. D. Buck, *Flat Machine Knitting and Fabrics* (1920s; Project Gutenberg #57054), hand flat machine, https://www.gutenberg.org/cache/epub/57054/pg57054.txt
  - "we should find that each needle had caught the yarn and drawn it back and forth across the throat."
- Kniterate (snippet): "Cast on zig-zag refers to the full-needle zig-zag row (cast on)." "Cast on tubular refers to the 2 tubular rows after the full-needle zig-zag row" and "'No cast on rows' deletes the 3 cast on rows (full-needle zigzag + 2 tubular rows)". https://support.kniterate.com/hc/en-us/articles/11677462058013-WASTE-CAST-ON

**2d. Typical numbers and settings**
- Kniterate (snippet): 1 zigzag row + 2 tubular rows. For yarn of Nm 6–8, stitch setting "3-4 for the zigzag row and 6 for the 2 circular rows". **SINGLE, unverified (snippet)**
- Stoll manual machine: 1 net row at NP2, 1 tubular course at NP3, then NP1 (above). **SINGLE**
- 2x2 rib cannot be started directly on empty needles. You start in "skeleton 1x1" and rack afterwards. Spencer p. 69: "It is not possible to commence knitting on empty needles with the normal 2 x 2 arrangement because the two needles in each bed will not form individual loops". **SINGLE**
- The racked welt: Spencer p. 183: "produced by racking the needle bed by one needle space after the set-up course and retaining this arrangement." **SINGLE**

**2e. "Kickback hem". SINGLE**
- Kaspar (MIT), link above: "This variant goes back and worth [sic] (cast forward two stitches, then one backward), to create a stronger initial bond, but this is non-trivial."
- (In the knitout spec, "kickback" means something else: an extra carrier movement. Do not conflate the two.)

---

## 3. Holding the fabric before the take-down rollers can grip: comb, presser, sinkers

**3a. A take-down (raising) comb rises between the beds, hooks the first course, pulls the new fabric down and hands it over to the main take-down rollers. CONFIRMED**
- Stoll CKC user guide, "Comb Take-down", https://nfc.stoll.com/faq/ckc_userguide/en/10534602123.html
  - "With the comb take-down fabrics are started on empty needles."
  - "The comb thread (elastic yarn) is inserted in the two rows."
  - "The comb take-down moves upwards with opened comb hook and grasps the comb thread."
  - "The comb take-down pulls the fabric below the main take-down."
  - "The take-down rollers of the main take-down close and receive the fabric out of the comb."
  - "The comb hooks open and release the fabric, simultaneously the comb moves to the home position."
- Spencer p. 232
  - "The most common solution is to employ a takedown comb in addition to the conventional takedown rollers; this rises to engage its pins with the set-up courses of the new garment piece."
  - "As knitting continues, it guides the fabric until it engages with the takedown roller"
- Spencer p. 242 (Tsudakoma): "Knitting begins with the start-up comb engaging the first course of the fabric, which is then taken over by the sub-assembly and final takedown mechanism."
- Shima MACH2XS spec, link above: "Setup device ... Takedown comb with special setup needles"
- Shima US5040384, link above: the conventional comb has "a plurality of set-up needles (crochet needles) 101 each having a hook 102 at its front end"; "the rollers 51, 52 operate to hold the fabric 50 between them in order to take the fabric down."
- Stoll CreatePlus help, "Comb or Cast-off Fabric Piece", https://software.stoll.com/createplus/help/2.10/en-US/12548702859.html
  - "With an active comb, Clamping / Cutting is activated automatically and cannot be switched off."

**3b. Hand flat machines: a hand-inserted comb plus hanging weights. CONFIRMED**
- Spencer pp. 209–210 (§18.7)
  - "after the first or set-up course of rib is taken by the needles, a fabric comb is hand-inserted into it, upwards from under the needle beds"
  - "so that the comb is suspended from the course, and a takedown weight is attached to it."
- Stoll Manual Flat Knitting training, link above, p. 37: "Then the comb up between the needle beds." "Close the comb hook with wire and hang the weights."
- Buck (Gutenberg), link above: "push the points which project at the top up through the throat, from underneath" ... "We then hang a weight in the center hole at the bottom".

**3c. The presser foot / stitch presser and holding-down sinkers keep the old loops low on the needles even when there is little or no take-down tension, so knitting can start on empty needles. CONFIRMED**
- Spencer p. 232 (§19.11.6 "Stitch pressing-down devices")
  - "The object of the presser foot and other similar devices (such as knock-over bits and holding-down sinkers) is to keep the old (fabric) loops low down on the needle stems."
  - "irrespective of the variable tensions within the knitted structure or the lack of takedown tension operating onto the fabric from below."
  - Developed by Courtaulds (1968) and "licensed by Dubied, Bentley-Cotton and Shima Seiki".
- Spencer p. 33: holding-down sinkers mean "the minimum draw-off tension is reduced, higher knitting speeds are possible and knitting can be commenced on empty needles."
- Spencer p. 33: "if single bed knitting or held loop structure is knitted, a form of holding-down element may still be required (as is the case with some V-bed flat knitting machines)."
- Shima Seiki patent US5063755A "Fabric presser for V-bed flat knitting machine" (1989), https://patents.google.com/patent/US5063755A/en
  - "directly press down a portion of a knit fabric adjacent loops held on needles into the needle bed spacing"
- Shima MACH2XS spec: "Stitch presser ... Press-down amount can also be set according to knit, transfer, etc."

**3d. Which machines use what. Partly SINGLE; there is no clean split**
- Modern industrial machines often have **both** a comb and a presser or sinker system. Example: Shima MACH2XS lists a takedown comb, a stitch presser, a loop presser and a "Fixed sinker system". Stoll CMS has an optional comb take-down and supports operation "without using the comb". Spencer p. 232: "No one device alone appears to provide for all conditions of fabric takedown when knitting to shape."
- Without a comb, pieces are knitted as a continuous string joined by draw threads, so the rollers always hold fabric. Stoll CKC user guide, https://nfc.stoll.com/faq/ckc_userguide/en/9046933387.html: "All fabric pieces are knitted consecutively, separated by a draw thread." Spencer p. 183: pieces are "knitted in continuous string formation ... because fabric tensioning is dependent on a continuous length of fabric between the needles and the take-down rollers."
- Kniterate (small digital machine, no comb): waste yarn gets the knit down to the rollers. (Snippet) "With the Kniterate the waste yarn is necessary, as it helps the knit get to the rollers, which will catch it and provide the necessary pull-down tension to knit." https://support.kniterate.com/hc/en-us/articles/11697880863645 **SINGLE, unverified (snippet)**
- Hand/domestic machines: hand comb + weights (3b).

---

## 4. Binding off (transfer chain)

**4a. Mechanism: the end loop is transferred onto its neighbour, the double loop is knitted, the new loop is transferred on, and so on across the piece until one loop is left. CONFIRMED**
- Shima Seiki patent EP1211341 A1 (applicant Shima Seiki), https://data.epo.org/publication-server/rest/v1.2/patents/EP1211341NWA1/document.html
  - "a loop in the final course of the knitted fabric is laid over the next to form a double loop; then a loop of the next course is formed on the double loop"
  - "this knitting is repeatedly performed from one side of the knitted fabric to the other side thereof"
- Shima Seiki patent EP1380677 A1, link above
  - "a newly formed loop is overlapped with a final loop in an adjacent wale, to form a double loop."
  - "The binding-off process enables a finishing end portion of the knitted fabric to be kept from loosening."
- Kaspar (MIT), link above: "the simplest is to knit and move stitches one by one until you end up with a single stitch"
- UAL Creative Computing Institute eTextiles Lab wiki (domestic Brother/Silver Reed), https://wiki.cci.arts.ac.uk/books/etextiles-lab/page/basic-skills-and-techniques
  - "use the transfer tool to pick up the outermost stitch and move it one needle inwards"
- Why it is needed. Spencer p. 17: weft-knitted structures "will unrove from the course knitted last unless it is secured, for example, by binding-off."
- Stoll calls it "binding-off". Its knowledge base lists many variants, e.g. "Binding-off with draw thread on the needle beds." and "Binding-off without draw thread using the additional beds." https://software.stoll.com/m1plus/m1plusknowledgebase/en-US/8416700299.html
- Each binding-off cycle takes several passes. Shima US6571584 describes the conventional method as courses 1–3 repeated per stitch. https://patents.google.com/patent/US6571584B1/en **SINGLE**

**4b. Securing the last loop**
- Pull the yarn tail through the last loop (by hand). **CONFIRMED**
  - Hofmann et al., "KnitPicking Textures", UIST '19, https://par.nsf.gov/servlets/purl/10191362: bind-offs "decrease loops on the same course until only one loop is available which is knotted off by pulling the tail of the yarn through it."
  - UAL CCI wiki, link above: "Pull on the last loop so that the end of the yarn in brought through, leaving no more loops and a secure piece."
  - Kaspar (MIT): "a single stitch, which you can drop (and manually knit / tie)."
- Kniterate bind-off options include "Knit last" (transfer and knit one final stitch on the opposite bed) and "Move last" (snippet, https://support.kniterate.com/hc/en-us/articles/11687732537757-BIND-OFF). **SINGLE, unverified (snippet)**
- Keeping the work from drifting during a bind-off: Kaspar, "it can be good to have a tuck on the side so the piece doesn't drift and create bad tension". **SINGLE**
- Knitting the last loop several times as a "tag" or chain and then dropping it: **UNSUPPORTED**. No maker or academic source found. Leave it out, or phrase it only as "the last loop is secured by hand".
- Stoll offers knots for some end modules: "Knots by protection yarn" (cap binding-off). https://software.stoll.com/m1plus/m1plusknowledgebase/en-US/10384024971.html **SINGLE**

---

## 5. The alternative: waste yarn and a draw thread

**5a. A draw thread is a single, smooth, strong (or dissolvable) separation course between two pieces. Pulling it out frees the piece. CONFIRMED**
- Spencer p. 183 (§16.3 Separation)
  - "some form of separation course is usually provided, normally in the form of a draw thread course, preceding the first course of the new garment."
  - "The draw thread is usually a smooth strong yarn that may be knitted as a slack, plain tubular course to facilitate easy removal."
- Spencer p. 83: garment machines knit "either a 'knitted-in' separation course (draw-thread or dissolving thread) or 'press-off' separation between each garment piece."
- Stoll Manual Flat Knitting training, link above, p. 60
  - Draw thread: "A thread that is worked-in between two fabrics, which has to be easily removable afterwards."
  - Types: polyamide or polyester ("The thread will be pulled out after finishing"), "Melting separation thread", and "Metal draw thread".
  - Used on machines "without comb take-down", and on machines with a comb "For the starting rows up to the net row of the fabric only".
- Kniterate (snippet), "Removing the draw thread", https://support.kniterate.com/hc/en-us/articles/360010839457-Removing-the-draw-thread: the draw thread "creates a clean and finished starting edge"; you release the waste yarn by pulling out the draw thread.

**5b. Starting on waste yarn + draw thread: several waste courses first (so the rollers can grip), then the draw thread, then the real cast-on. CONFIRMED**
- Stoll Manual Flat Knitting training, §10.8.1, pp. 62–63, link above: the sequence runs "Last row of the previous fabric" → "Protective rows" → "Casting-off" (pressing off) → "Knitting-in the draw thread" → "Net row of the new fabric".
- Spencer p. 183 (draw-thread course "preceding the first course of the new garment").
- Kniterate (snippet): separate carriers for "Draw yarn" and "Waste yarn". The waste section is "necessary, as it helps the knit get to the rollers"; "Body first" moves yarn introduction so that you can "unravel your waste yarn to reuse it".

**5c. Press-off draw thread variant, with numbers. SINGLE**
- Spencer p. 183: "The course preceding the start of the new garment is knitted in 1 x 1 rib and then one set of needles presses-off its loops, leaving a single plain course of extra long drawthread loops"
- "Prior to the press-off course, locking courses are produced by knitting three or more additional courses, only on the set of needles that are to press-off."

**5d. Ending a piece without a bind-off: "protection rows" (waste rows), then press off. The live loops are linked later. CONFIRMED for protection rows then press-off; SINGLE for "linked later"**
- Stoll Manual Flat Knitting training, p. 62: "Protective rows in the front needle bed" ... "After casting-off the stitches this prevents ladders"; then "Casting-off stitches in the front needle bed => Needles are empty" ... "Knitting without yarn carrier => casting-off."
- Stoll M1plus KB "TC-T: Binding-off types", https://software.stoll.com/m1plus/m1plusknowledgebase/en-US/8416700299.html: "End module with protection rows and without binding-off." and (same page) "The collar is linked."
- Stoll CreatePlus help "Protection Rows", https://software.stoll.com/createplus/help/2.10/en-US/12565370507.html: offers "Protection Rows, without Cast-off" (no comb) and "with Cast-off" (active comb) end modules, plus a module "for the knot of the protection row thread".
- Linking is a separate machine onto whose points the open loops are run. Spencer p. 171 (§15.1): loop transfer is used "when running the loops of two separate fabrics onto the points of a linking machine for linking these fabrics together."
- Knitout example (spec) "drops instead of binding off", and the kout1 tutorial warns: "This is because we just dropped the active stitches off the needles without doing anything to them." (This shows why waste rows or a bind-off are needed.)
- Not found: a maker source that explicitly says "after linking, the waste rows are unravelled". **UNSUPPORTED as worded.** The Kniterate "unravel your waste yarn" snippet covers only the start.

---

## Summary table

| # | Mechanism | Status | Main sources |
|---|-----------|--------|--------------|
| 1a | Yarn held and cut by a clamp/gripper + cutter unit at each edge of the needle bed | CONFIRMED | Shima EP2354285; Shima MACH2XS spec; Stoll M1plus training |
| 1b | Gripper brings the free end to the first needle; on "out", grips and cuts | CONFIRMED | Lin CMU thesis 2024; Spencer pp. 232, 242 |
| 1c | Yarn inserting hook = separate helper parked at the first stitch; knitout inhook/releasehook/outhook | CONFIRMED | Knitout spec; Narayanan thesis; KODA (UIST '24); CMU kout1 |
| 1d | End released after the first course(s): ~1 course (knitout example), "e.g. four" (Novacept), "e.g., ten loops" (KODA), "several and ten-odd courses" (Shima prior art) | CONFIRMED (that release comes after a few courses); number varies | Knitout spec; KODA; US5040384; WO2001061095 |
| 2a | Knit on an empty needle acts like a tuck | CONFIRMED | Kaspar (MIT); Spencer p. 95 |
| 2b | Alternate-needle tuck, fill skipped needles on the return ("interlock hem") | CONFIRMED (academic) | Kaspar; CMU kout1; knitout spec example |
| 2c | Industrial set-up: zigzag across both beds (net row), then tubular courses | CONFIRMED | Shima EP1380677; US5040384; Stoll training p. 37; Spencer; Buck; Kniterate (snippet) |
| 2d | Counts: 1 zigzag + 2 tubular rows (Kniterate); 1 net row + 1 tubular course (Stoll manual) | SINGLE each | Kniterate (snippet); Stoll training |
| 2e | Kickback hem (2 forward, 1 back) | SINGLE | Kaspar |
| 3a | Take-down comb hooks the first course and hands over to the rollers; comb thread in two rows | CONFIRMED | Stoll CKC guide; Spencer pp. 232, 242; Shima MACH2XS; US5040384 |
| 3b | Hand machines: hand comb + weights | CONFIRMED | Spencer §18.7; Stoll manual training; Buck |
| 3c | Presser foot / stitch presser / holding-down sinkers keep loops down when there is little take-down tension, which allows starting on empty needles | CONFIRMED | Spencer pp. 33, 232; Shima US5063755; MACH2XS spec |
| 3d | Comb vs presser by machine: modern industrial machines often have both; comb-less machines rely on continuous fabric or waste yarn | Partly SINGLE | MACH2XS; Stoll CKC; Spencer; Kniterate (snippet) |
| 4a | Bind-off = transfer the edge loop onto its neighbour, knit, repeat to the last loop | CONFIRMED | Shima EP1211341, EP1380677; Kaspar; UAL CCI wiki |
| 4b | Last loop secured by pulling the tail through or tying by hand | CONFIRMED | Hofmann UIST '19; UAL CCI wiki; Kaspar |
| 4b' | Last loop knitted as a "tag"/chain several times, then dropped | UNSUPPORTED | none found |
| 5a | Draw thread = single smooth, strong or dissolvable separation course, pulled out later | CONFIRMED | Spencer pp. 83, 183; Stoll training p. 60; Kniterate (snippet) |
| 5b | Start on waste yarn, then draw thread, then real cast-on | CONFIRMED | Stoll training pp. 62–63; Spencer p. 183; Kniterate (snippet) |
| 5c | Press-off draw thread with "three or more" locking courses | SINGLE | Spencer p. 183 |
| 5d | End with protection/waste rows + press-off, link later | CONFIRMED (rows + press-off); SINGLE (linked later); waste unravelled after linking UNSUPPORTED | Stoll training p. 62; Stoll KB; Spencer p. 171 |

**Maker terms:** Stoll: "clamping and cutting bed", "comb take-down", "comb thread", "net row", "cast-off" (= press-off),
"binding-off", "protection rows", "draw thread", "melting separation thread". Shima: "yarn gripper", "yarn cutter",
"knitting yarn holding and cutting device", "takedown comb with special setup needles", "set-up course", "stitch presser",
"loop presser", "fabric presser", "sinker", "binding-off process". Knitout: in/inhook/releasehook/out/outhook, "yarn inserting hook",
"grippers". Kniterate: "waste yarn", "draw thread", "cast on zig-zag", "cast on tubular", "bind off". Spencer: "set-up course",
"welt" (tubular/French, roll/English, racked), "separation course", "press-off", "takedown comb", "presser foot", "thread cutters and trappers".
