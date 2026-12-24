# /draper — the long build: plan, decisions and progress

The checkpoint for the build that turns the pattern core into a usable drafting, fitting and draping tool. A fresh session reads
`PLAN.md`, `PREP-PLAN.md`, `SIM-PLAN.md`, `docs/draper-conventions.md`, then this file from **STATUS**, and resumes there.

Started Dec 24, 2026. Branch `claude/charming-gates-z2s35v`.

## How to work here (every session, every helper)

- **Privacy is absolute.** Nothing the user enters (measurements, photos, scans, fabric cards, projects) is uploaded, committed or
  deployed. No network call of any kind from the page: no fetch, XMLHttpRequest, WebSocket, sendBeacon, no remote script, font or image.
  `tools/draper/privacy.mjs` (gate check V) reads every script the page can reach and fails on a way out, and on `eval` / `new Function`.
  Every fixture in the repository is invented and says so ("invented", "PLACEHOLDER").
- **Follow `docs/draper-conventions.md`.** cm for geometry, mm for tolerances; allowances by edge kind; numbered match points; regular
  sewing machine only; closures pull-on, then hooks / snaps / lacing; plain factual wording, no flavour text.
- **Reuse.** `draper/model.js` (format), `geom.js`, `ops.js` + `make.js` (operations), `steps.js` (the step vocabulary and its text form),
  `walk.js` (seam walk), `order.js`, `print.js`, `project.js`, `store.js`, `view.js`; the cloth engine in `draper/sim/`.
- **A project stores its block and its steps, never the finished pattern.** A change to a pattern is a step (`steps.js`), with a text
  form in `docs/draper-ops.md`. The gate (`verify-draper.mjs`, N1/N2/T2) fails if code and document disagree.
- **Pure modules, no DOM,** for anything that can be tested in Node. A module that needs the page is `draper/page-<name>.js` and exports
  `{ id, title, panel(ctx) }`; it is listed in `draper/panels.js`. `ctx` is the page's tools (see `draper.js`, `const ctx`).
- **Checks.** Node checks go in `tools/draper/checks/<name>.mjs` (`export default async ({ ok, near, throws, load, REPO, fixture })`), run by
  `node tools/draper/verify-mega.mjs [--only=<name>]`. Expected values are written down or worked out from the shape in hand, never read
  from the function under test. Page runs go in `tools/draper/e2e/<name>.mjs`, run by `node tools/draper/e2e-mega.mjs [--only=<name>] [--shots=<dir>]`
  at the Duo's sizes (382 x 618 and 466 x 678 folded, 626 x 890 and 890 x 626 unfolded) with pen and touch events.
- **Never report something done that was not seen working.** A milestone is done when its gate was run and a screenshot was looked at.
- Code style: the existing files' own (dense, commented at the top of each block, plain English identifiers, 2 spaces).
- The body. The dress-shell skill's rules apply to anything about bodies and measurements: measured values are frozen inputs, authored
  values are design choices with defaults, solved values are outputs and are reported; every value that did not come from the chosen body
  stays flagged. The demo body is PLACEHOLDER measurements (`tools/draper/demos/measurements.json`); Eva replaces them on her device.

## STATUS

| # | Item | Status | Where |
|---|---|---|---|
| G1 | Piece-making operations: rect, flounce, cuff (face / folded), facing, sleeve, copy-piece, delete-piece, ease, finish | done | `draper/make.js`, `checks/make.mjs` A1–A35 |
| G2 | Lengthen/shorten lines and drill holes, drawn and printed; `lengthen` | done | `draper/make.js`, `print.js`, `view.js` |
| G3 | Storage safety: persist(), last exported, export prompt | in progress | |
| G4 | Two tabs: the second is read-only | in progress | |
| M2 | Blocks from measurements; photo trace | in progress | |
| M3 | Fit-correction loop | in progress | |
| M4 | Style lines on the body | not started | |
| M5 | Fabric against design: rules | in progress | |
| M6 | Layout | in progress | |
| M7 | Derived pieces and instructions | in progress | |
| M8 | Drape | not started | |
| M9 | Claude loop | not started | |
| M10 | From reference: fabric video protocol, wizard | not started | |
| M11 | Toiles and fitting method | not started | |
| M12 | Output and polish | not started | |

## Decisions for Eva

Each was needed to go on; each can be overturned.

1. **A full-circle flounce is drafted as a half circle on the fold**, because a piece has one outline and a ring has two. Two half circles (`sweep=180 cut=2`) is the other way.
2. **`lengthen` moves everything past the line and redraws the edges that cross it** (what truing does after a paper pattern is cut and spread), instead of cutting the piece in two.
   Edge names stay the same, and a dart that crosses the line gets longer. A slanted side seam changes length by a hair less than the amount; the seam walk says so when it passes 3 mm.
3. **Drill holes at dart points are 1.3 cm inside the tip**, drawn without being asked. The number is ordinary practice, not measured.
4. **The bodice example and both demo blocks now carry lengthen/shorten lines at y = 33 cm** (between bust and waist). Their place is an example.
5. **A sleeve's cap height is a third of the armhole length when none is given**, and its cap ease is 2 cm when none is given. Both are stored and shown; both are taste.
6. **Demo A as drafted** (`tools/draper/demos/demo-a-steps.txt`): cap ease 2.5 cm, wrist 40 cm gathered 1.82 to 1 into a 22 cm folded cuff with a 2 cm lap, rectangular peplum pieces gathered 1.8 to 1,
   neck facings 4 cm, centre-back opening with hooks. Every one of those numbers is a placeholder for a taste call.

## Log

- **Dec 24** G1, G2: `draper/make.js`, twelve new steps, `docs/draper-ops.md`, Demo A's steps; the bodice example and the demos regenerated with lengthen/shorten lines.
