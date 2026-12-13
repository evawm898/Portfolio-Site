# V-bed knitting: A. Notation and B. Basic structures (research notes)

Researched 2026-12-13. Status labels: **CONFIRMED** means two or more independent credible sources quoted below. **SINGLE** means one source. **UNSUPPORTED** means no verbatim source was found, so don't state it as fact. Wikipedia was not used.

## Sources (short keys used below)

| Key | Source | URL |
|---|---|---|
| UW | Underwood, J. *The design of 3D shape knitted preforms*, PhD thesis, RMIT University, 2009 (open PDF; page numbers are the printed ones) | https://research-repository.rmit.edu.au/articles/thesis/The_design_of_3D_shape_knitted_preforms/27579813 (PDF: https://ndownloader.figshare.com/files/50747985) |
| SP | Spencer, D.J. *Knitting Technology*, 3rd ed., Woodhead, 2001, ISBN 1-85573-333-1 (printed page numbers) | https://www.sciencedirect.com/book/9781855733336/knitting-technology ; library record (2nd ed.): https://archive.org/details/knittingtechnolo0000spen |
| BK | Buck, H.D. *Flat Machine Knitting and Fabrics*, 1921 (public domain, Project Gutenberg #57054) | https://www.gutenberg.org/ebooks/57054 |
| ST | Stoll, *Training Manual Flat Knitting Machine*, Ident-No. 223 788_01, 2013 (manufacturer) | https://nfc.stoll.com/faq/223788_01_train_learner_en.pdf |
| KN-x | Kniterate Help Center (manufacturer), one article per key: KN-SJ Single jersey; KN-RIB 1x1 Rib; KN-LL Links-links; KN-KP Knit/Purl; KN-TR Transfers; KN-RK Racking; KN-INTRO Introduction to industrial machine knitting; KN-WS Workspace; KN-TOOLS Left-side Tools; KN-FL Float; KN-IL Interlock | https://support.kniterate.com/hc/en-us/articles/360012868018 , /360012868078 , /360013026098 , /360012870438 , /360012868118 , /360016699857 , /36713243836701 , /38950123459357 , /38951539647389 , /360012766037 , /360012867998 |
| KO | CMU Textiles Lab, knitout specification | https://textiles-lab.github.io/knitout/knitout.html |
| MC16 | McCann et al., "A Compiler for 3D Machine Knitting", ACM TOG 35(4), 2016 | https://doi.org/10.1145/2897824.2925940 |
| VKP | Narayanan, Wu, Yuksel, McCann, "Visual Knitting Machine Programming", ACM TOG 38(4), 2019 (the brief's "Lin & McCann" title has these authors) | https://textiles-lab.github.io/publications/2019-visualknit/ (DOI 10.1145/3306346.3322995) |
| NT | Narayanan, V. *Foundations for 3D Machine Knitting*, CMU PhD thesis CMU-CS-21-140, 2021 | http://reports-archive.adm.cs.cmu.edu/anon/2021/CMU-CS-21-140.pdf |
| NIK | Kaspar et al., "Neural Inverse Knitting", ICML 2019 (MIT) | https://arxiv.org/abs/1902.02752 |
| MIT | Kaspar, A., "machine knitting" notes, MIT CSAIL / CBA | https://akaspar.pages.cba.mit.edu/machine-knitting/ |

A note on SP: the quotes were checked against a full-text copy of the 3rd edition that turned up during research and came from a third-party site. Cite the book by page, not that site. ISO 4921 and BS 5441 were not reachable and were not used.

---

## A. Notation

### A1. Reading a stitch chart (one cell = one needle in one course; read bottom to top)

- **Read from the bottom up: CONFIRMED.**
  - SP p.46: "The lowest row of points represents the starting course in knitting".
  - UW p.33: "The sequence of knitting is indicated at the right hand side with 1st, 2nd, and 3rd and so on from the bottom up".
  - KN-WS (Kniterate design app): "a vertical ruler on the left, counting rows from bottom to top."
- **One row = one course, one column = one needle/wale, one cell = one needle's action in that course: CONFIRMED.**
  - SP p.46: "Each point represents a needle in plan view from above and, after the thread path has been drawn, it also represents its stitch."
  - SP p.46: "Each horizontal row of points thus represents adjacent needles during the same knitting cycle and the course produced by them."
  - SP p.46: "each vertical column of points represents the same needle at successive knitting cycles or a wale".
  - SP p.47 (Leicester squared-paper chart): "each square representing a needle or stitch. An 'X' symbol is placed in a square where a face stitch occurs and an 'O' where there is a reverse stitch."
  - NIK §3: instructions "are specified on a regular 2D grid that can be parsed and executed line-by-line."
  - KN-WS: "Each loop corresponds to one stitch."
- **Direction within a row: there is no fixed reading direction. The carriage alternates direction and an arrow shows which way it goes: CONFIRMED (two sources, different notations).**
  - UW p.33: "The arrow indicates the direction of the carriage movement and the number of systems being used."
  - KO: "'+' indicates increasing needle number (typically, rightward movement), and '-' indicates decreasing needle number (typically, leftward movement)."
- **Cell symbols (vary by system, so present them as one example convention, not a standard):**
  - Front knit and back knit: UW p.34: "a plain stitch is represented by a red square if knitted on the front bed, or by a green square if knitted on the back bed". This is Shima Seiki colour code 1 = front knit, 2 = back knit (UW Fig. 3.19). MIT gives the same codes: "`1` (front knit w/ automatic transfer)", "`2` (back knit w/ automatic transfer)". **CONFIRMED.**
  - Tuck: UW p.38: "a tuck stitch is commonly expressed as a 'v'". SP p.96: "A tuck loop is notated either as a dot placed in a square or as a semi-circle over a point." **CONFIRMED that conventions exist. The symbol differs between sources.**
  - Miss/float: UW p.39: "a float stitch is commonly expressed as a dash (-), indicating that it is missing the needle." SP p.92: a float "is notated either as an empty square or as a by-passed point." KN-FL: "floats can be represented in 2 different ways: With the 'Miss' stitch symbol With blank stitch cells". **CONFIRMED.**
  - Transfer: UW p.40: "The transfer procedure is shown in knit notation form by an arrow above the selected stitch to be transferred." KN-TOOLS: "an arrow pointing up refers to a front-to-rear movement, and an arrow pointing down to a rear-to-front transfer." **CONFIRMED (arrows).**
  - Upper half of a cell = back bed (Kniterate): KN-TOOLS: "The upper half represents the action in the rear needle bed... The lower half represents the action in the front needle bed." **SINGLE**, but it matches A2.
  - Move left/right as one chart instruction: NIK Fig. 4: "Move instructions are composed of their initial knitting side (Front or Back), the move direction (Left or Right) and the offset (1 or 2)." **SINGLE** as a chart symbol. The mechanism is confirmed in A3.

### A2. Needle notation (yarn-path diagram): dots in two rows, back bed on top

- **Each needle is a dot. Two rows of dots for a two-bed machine, B (back) on top and F (front) below: CONFIRMED.**
  - UW p.33: "A dot (●) represents a needle. Double bed needle beds are represented by two lines of dots, where; F = needles on the front bed and B = needles on back bed". In UW Fig. 3.16 the "B" row is drawn above the "F" row (checked visually on the page image).
  - ST p.40 shows the Tubular programme "<< S: 0 – R" (front: no knitting; rear: knit). Its diagram draws the loops on the upper row of needles, and ST p.24 defines "-" as the "Symbol for splitting the specification between front and rear needle bed". On ST p.52, "Rack the rear needle bed V>1" shifts the upper row. So upper row = rear bed (my reading of the figures).
  - SP p.46 (two needle sets): "the lower row of points represent needles whose hooks face towards the bottom of the paper and the upper row, needles whose hooks face towards the top of the paper." This is consistent: the lower row faces the operator. It is an interpretation, because SP doesn't say "front/back" here.
- **Dot alignment shows the gating (offset): SINGLE.** UW p.33: "The dots can be off set for '0' pitch or directly aligned to represent the needle beds at half pitch."
- **Knit = yarn drawn as a loop around the dot: CONFIRMED in figures** (UW Figs. 3.19–3.24, ST pp.40, 52). The text support is SP p.46 above: after the path is drawn, the point "also represents its stitch".
- **Tuck = open arc or V over the dot, not closed: CONFIRMED.** SP p.96 "a semi-circle over a point". SP p.94 describes the tuck loop as an "inverted V or U-shaped configuration". UW p.38 uses a "v".
- **Miss = yarn passes the dot without looping: CONFIRMED.** SP p.92 "a by-passed point". UW p.39 "missing the needle". Physically the float lies on the reverse: SP p.92: the yarn "passes, as a float loop, to the back of the needle and to the reverse side of the resultant stitch".

### A3. Move left/right on a V-bed (transfer, rack, transfer back) and what it does to the fabric

- **A V-bed can only transfer loops across to the opposite bed. To move a loop sideways it transfers across, racks, then transfers back: CONFIRMED (5 sources).**
  - UW pp.39–40: "the stitch is transferred to the opposite needle bed (B), the bed is racked sideways by one needle space (C) and then the stitch is transferred back, now one needle over".
  - KN-TR: "the loop of a needle is first transferred to an empty needle in the opposite bed, then the rear needle bed is racked sideways, and the loop is transferred back".
  - MIT: "the machine does a bed-to-bed transfer first (a-b), then racks by the desired pitch (b-c)" ... "finally transfer back to the initial bed (c-d)".
  - NIK Fig. 2: "move the red center stitch to the opposite bed; rack (move) the back bed 1 needle relative to the front; transfer the red stitch back".
  - NT p.17: "The back bed can also be translated or racked relative to the front bed. Combining these two abilities, loops can be moved around".
- **Racking means shifting the back (rear) bed sideways: CONFIRMED.**
  - UW p.29: "to rack 3 pitch means to move the back bed 3 needles to the right."
  - ST p.12: "Racking V   Move the rear needle bed to another position."
  - KN-RK: "The rear knitting bed can move sideways... This sideways movement is what we call racking."
  - The range is machine-specific: UW p.29 gives "(-7 to 7)" on Shima, KN-RK gives "pitch -4 to 4" on Kniterate.
  - Caution: KO contradicts itself on sign. It says racking is the "offset of the front bed relative to the back bed" but also says `rack` sets "the offset of the back bed relative to the front bed". Avoid sign conventions on the page.
- **The receiving needle must be empty: CONFIRMED.** KN-TR "transferred to an empty needle in the opposite bed". SP p.174: V-beds "transfer their loops onto empty needles in the opposite bed".
- **Effect: moving onto an occupied neighbour stacks two loops (a decrease): CONFIRMED.** NIK Fig. 2: "the center front needle is now empty, while the right front needle holds 2 stitches." UW p.69 (Sect. 4.2): "After the transfer has occurred one needle has two stitches and all the rest have one only." NT p.17: "two (or more) loops are moved to the same needle".
- **Effect: swapping two groups of moved loops makes stitches cross (cables): CONFIRMED.** NIK §3: "Cross instructions are done in pairs so that both sides are swapped, producing what is known as cable patterns." ST p.67: "Cable stitch cross-overs are achieved by transferring stitches." SP p.174: transfers knit "links-links designs, cables and cross-over stitches". UW p.82: "A cable is a cross over of two (or more) stitches."
- **Effect: the moved loop visibly leans or slants: UNSUPPORTED** in the words of any source found. The nearest is SP p.185: "the transferred loop effect (fashion mark) is clearly visible in the garment" (SINGLE). Safer wording: "the moved stitch is displaced sideways and the shift shows in the fabric".

### A4. Back knit shows as a purl (reverse) stitch on the face

- **CONFIRMED (5 sources).**
  - KN-KP: "In double bed machine knitting, purling is done by knitting on the other bed. The front bed creates knitted stitches, while the back bed creates purling stitches."
  - KN-INTRO: "Stitches formed on the back bed are commonly known as purl or reverse stitches."
  - NIK §3: "knitting on the opposite side produces a very distinct stitch appearance known as reverse stitch or Purl".
  - VKP p.63:9: "A purl (i.e., a back knit) constructs the stitch on the opposite bed."
  - UW p.36: a purl stitch "looks like the reverse (back) of a plain stitch."
- **Why:** SP p.43: the face side "shows the new loop coming towards the viewer as it passes over and covers the head of the old loop". The reverse side "shows the new loop meshing away from the viewer". The back bed draws its loops the other way, so its stitches show their reverse side to the viewer.

---

## B. Structures

### B1. Single jersey (plain): all needles on one bed

- **Made on one bed: CONFIRMED.** UW p.34: "It is produced on a single needle bed." KN-SJ: "a structure knitted on one needle bed, with all needles knitting every row." ST p.21: "Single-bed fabric = single jersey fabric".
- **Face shows V's; back shows loop heads (semicircles): CONFIRMED.**
  - SP p.61: "Its technical face (Fig. 7.1) is smooth, with the side limbs of the needle loops having the appearance of columns of V's".
  - SP p.61: "On the technical back, the heads of the needle loops and the bases of the sinker loops form columns of interlocking semi-circles".
  - NT p.22: "The front (out) side has a characteristic v shape and the back (in) side has a - dashed shape (called a 'purl' stitch...".
- **The edges curl: CONFIRMED.** UW p.35: "with the edges of the fabric curling inwards." KN-SJ: "The edges tend to roll in." SP p.63: "the fabric curls towards the face at the top and bottom and towards the back at the sides."
- **Why:** SP p.63: each loop is held down at head and feet "but its side limbs tend to curve upwards". NT p.22: "a knit loop does not lie flat. It curls one way along its legs or sides and in the opposite way along its neck." All loops face the same way, so the curl adds up across the fabric. (SP p.43–44: in single-faced fabric the needles "draw the new loops downwards through the old loops in the same direction".)
- Extra detail, **SINGLE**: SP p.63 says plain has "a potential recovery of 40% in width after stretching."

### B2. Reverse jersey: all needles on the back bed

- **CONFIRMED.** KN-SJ: single jersey can be knit "on the rear bed (which looks like purling in hand knitting)". UW p.34: "a green square if knitted on the back bed". ST p.19 labels "Reverse jersey" as the "Technologically reverse fabric side".
- **Why:** it is the same fabric as single jersey, just seen from its technical back. This follows from A4, so it is an inference, not a separate quote.

### B3. 1x1 rib: alternate needles on front and back beds in the same course

- **Structure: CONFIRMED.** UW p.36: "Alternate stitches are made on front and back needle beds and all the stitches in any one wale are of the same type". BK ch. III: the yarn "is drawn into loops from both sides alternately... by the opposite sets of needles". KN-RIB: "columns of knits and purls alternating each other."
- **Needle set-out (rib gating): the beds are offset by half a needle so one bed's needles sit between the other's. CONFIRMED.**
  - BK ch. III: "the back plate is set so that the needles of that plate come up at a point in the middle of the spaces between the needles of the front plate."
  - SP p.206: "V-bed machines have two rib gated, diagonally-approaching needle beds".
  - SP p.68: "1 x 1 rib is production of by two sets of needles being alternately set or gated between each other."
  - KN-RK: "On every half pitch, the needles are spaced in between each other... if you'd like to Knit Front & Knit Rear you would need to either rack to a half number".
  - Contrast with interlock gating, SP p.74: "the needles in two beds being exactly opposite each other".
- **Very elastic widthwise and recovers: CONFIRMED.** SP p.68: "it has twice as much width-wise recoverable stretch". BK ch. III: "much more stretch or elasticity than cloth of the jersey group; about twice as much". UW p.36: "its elasticity in the course direction."
- **Doesn't curl: CONFIRMED.** SP p.68: "it therefore lies flat without curl when cut." UW p.36: "lies flat without curling when cut." KN-RIB: "Ribbed fabric does not roll at the edges".
- **Why it pulls in:** SP p.68: "the face loop wales tend to move over and in front of the reverse loop wales". At rest the purl wales hide and the fabric narrows, as in SP p.68: "Relaxed 1 x 1 rib is theoretically twice the thickness and half the width of an equivalent plain fabric". KN-RIB: "These patterns tend to pull in".
- **Why it lies flat:** SP p.45: in a balanced structure each bed's stitches show on each side, and "Such structures do not normally show curling at their edges." NT p.22: purls "curl in the opposite direction", so knits and purls "balance out".
- Extra detail, **SINGLE**: SP p.68 says "In practice, 1 x 1 rib normally relaxes by approximately 30 per cent compared with its knitting width."

### B4. Tubular knitting on a V-bed

- **Front bed knits in one direction, back bed on the return, and the yarn crosses only at the two edges: CONFIRMED.**
  - UW p.76: "A tube is achieved by knitting on the front bed in one direction... and then knitting on the back bed in the opposite direction... ensuring that the yarn only passes across from one needle bed to the other at the edge."
  - SP p.45: possible "on straight machines with two sets of needles, provided each needle set only knits at alternate cycles and the yarn only passes across from one needle bed to the other at the two selvedge needles".
  - BK ch. II: "The yarn must of a necessity go across from front needles to back ones... each time the direction of the movement of the carriage is changed, thereby closing up both sides".
  - ST p.40: Tubular programme "<< S: 0 – R;" then ">> S: R – 0;", which is rear bed going left, then front bed going right.
- **Why it's a tube:** two single-jersey layers joined at both selvedges. UW p.75: "two single jersey type fabrics are knitted on two needle beds that are joined at the two sides (selvedge)". The tube's width is limited only by the bed. UW p.76: "The diameter is only restricted by the length of the needle bed."

### B5. Purl / links-links / garter

- **The same wale holds both face and reverse loops: CONFIRMED.** UW p.37: "Purl fabric contains both face and reverse loops in any one wale." SP p.76: "Purl structures have one or more wales which contain both face and reverse loops."
- **Garter = 1x1 purl, which alternates whole courses of face and reverse loops: CONFIRMED.** SP p.78: "1 x 1 purl, which is the garter stitch of hand knitters and consists of alternate courses of all face and all reverse loops". KN-LL: "Links-links, also known as garter stitch in hand knitting, has knitting alternating rows on the front and back bed."
- **On a V-bed it needs a transfer between beds after every course: CONFIRMED.** KN-LL: "After each row on either bed, all stitches are transferred to the other bed." SP p.78: "V-bed rib machines will knit purl stitch designs if rib loops are transferred across to empty needles in the opposing bed". UW p.37: stitches are "transferred from back to front beds, and vice versa continuously". KN-LL adds the cost: "this stitch is pretty time-consuming."
- **Historic links-links machines used double-headed needles: CONFIRMED.**
  - SP p.206: flat bed purl machines "use double-headed latch needles that are transferred to knit in either of two directly opposed needle beds."
  - BK ch. IX: "the purl stitch or links and links machine, with its double ended needle, or a needle with a hook and latch on both ends".
  - BK ch. IX: on purl machines "the needle slots of both plates are directly in alignment".
  - SP p.78 says these machines are obsolete: "Flat bed purls are no longer built because electronically-controlled V-bed flat machines can now knit types of links-links designs."
- **Name: SINGLE.** SP p.77: "Links is the German word for left and it indicates that there are left or reverse loops visible on each side of the fabric".
- **Doesn't curl, stretches lengthwise, both faces look alike: CONFIRMED.**
  - UW p.37: "A purl fabric is a balanced fabric that does not curl at the edges... elastic in both course and wale direction."
  - KN-LL: "No rolling tendency; Both sides of the fabric have the same stitch appearance".
  - SP p.78: "Its lateral stretch is equal to plain, but its length-wise elasticity is almost double."
  - BK ch. IX: both sides "are exactly the same."
- **Why:** each course reverses the direction the loop is drawn. BK ch. IX: "if we should reverse every course the direction in which we draw these loops... we would make a purl stitch fabric". Face-loop courses cover the reverse-loop courses, so the fabric shortens and thickens. SP p.78: "the face loop courses cover the reverse loop courses, making it twice as thick as plain." Opposite curls cancel (NT p.22, see B3).

### B6. Interlock (optional)

- **CONFIRMED.** UW p.37: "Interlock is formed from two 1x1 rib fabrics knitted together... two half-gauge 1x1 rib courses... lies flat without curling." SP p.74: interlock needs "Interlock gating, the needles in two beds being exactly opposite each other". KN-IL: "No rolling tendency; Both sides of the fabric have the same stitch appearance".

---

## Summary table

| Item | Key fact for the page | Why it behaves that way | Status |
|---|---|---|---|
| Chart | Grid: 1 cell = 1 needle in 1 course; read bottom to top; carriage direction alternates (arrow) | Knitting builds up course by course from the cast-on | CONFIRMED |
| Chart symbols | Front knit / back knit (e.g. Shima red 1 / green 2), tuck (v or arc), miss (dash or blank), transfer (arrow) | Symbols vary by system, so label them as an example | CONFIRMED (conventions differ) |
| Needle notation | Dots = needles; back bed row on top, front bed row below; knit = loop round dot, tuck = open arc, miss = line past dot | Plan view of the two beds from above | CONFIRMED |
| Move L/R | Transfer to opposite bed, rack back bed, transfer back | Needles only transfer straight across | CONFIRMED |
| Move effect | Two loops stack (decrease); swapped groups cross (cable); "leaning" wording unsourced | Loop is displaced sideways | CONFIRMED / lean UNSUPPORTED |
| Back knit | Looks like purl / reverse stitch on the face | Loop drawn through in the opposite direction | CONFIRMED |
| Single jersey | One bed; V's on face, semicircle loop heads on back; edges curl | All loops face one way; asymmetric loop curls | CONFIRMED |
| Reverse jersey | All on back bed; shows the technical back | Same fabric seen from behind | CONFIRMED |
| 1x1 rib | Both beds, alternate needles, same course; rib-gated beds offset half a needle; very elastic widthwise; flat | Face wales pull over reverse wales; balanced, so curls cancel | CONFIRMED |
| Tubular | Front bed one way, back bed on the return; yarn crosses only at edges | Two jersey layers joined at both selvedges | CONFIRMED |
| Purl / links-links / garter | Same wale alternates face and reverse loops; V-bed transfers every course; old machines used double-headed needles | Loop direction reverses each course; balanced, so no curl; stretches lengthwise | CONFIRMED |
| Interlock | Two interlocked 1x1 ribs; interlock gating (needles opposite) | Balanced, smooth, stable | CONFIRMED |
