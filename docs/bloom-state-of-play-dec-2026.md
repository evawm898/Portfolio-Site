# State of play — a snapshot on `31044c3`, 2026-12-13

**Taken 2026-12-13 (≈21:30–23:30 UTC) against `main` at
`31044c3c783d09e8cc86fd88b1d67a35553bb927`** ("PLAN-howto: G done (5ee8f5a); backlog complete",
#615). **The last commit that touched any bloom file is `26ea97e`** ("Bloom: RIBS ships as the
third texture choice", #547, 2026-11-10), as the brief expected. It supersedes
`docs/bloom-state-of-play-oct-5.md` (a snapshot on `2885afe`), which stays as it was.

**This is a dated snapshot, not a plan.** It changed no geometry, registry, gate, workflow,
threshold, xfail entry or issue, and deleted no branch. This file is the only thing it wrote.
Where something below is broken or stale, it is **recorded, not fixed**. Where a question is
Eva's, it is named as hers and left.

**How it was taken.**
- Git history (the clone was shallow; `git fetch --deepen` fetched objects only).
- Node imports of `bloom-registry.js`, `bloom-geometry.js`, `tools/bloom-harness.mjs`,
  `tools/bloom-smoke.mjs` and `tools/bloom-combination-gate.mjs`, on Node v22.23.5.
- `node tools/bloom-smoke.mjs --check` (and `--negative-control`).
- `node tools/bloom-xfail-magnitudes.mjs --include-refused --only '^ALL MAX$'`, on this tree and
  with `--root` on a worktree of `905c196`.
- `node tools/bloom-print-coupon.mjs` (self-check only; the STL was written to a scratch folder,
  not committed).
- Node EXPORT builds of the default bloom and five budget-corner rows.
- The GitHub API: workflow runs, issues, PRs, `compare` on branches, and `git ls-remote` on tags
  and heads.

No browser gate, byte partition or full census was run.

---

## 0. Findings against the brief's own premises

| # | The brief says | Source says |
|---|---|---|
| P1 | ~70 non-bloom commits since `26ea97e` | **107** (`git log --oneline 26ea97e..31044c3`). |
| P2 | `bloom-smoke.mjs --check` gives "pass/fail per family" | `--check` is a **static census**: it checks that every block of the matrix has a smoke row and that every assertion family in the harness is claimed by a row's `path`, both ways. It **runs no geometry and no assertion**. So the per-family answer it can give is *claimed / unclaimed*, not *pass / fail* (§3a). |
| P3 | "ALL FORM MAX I1 xfail at 1.4799 mm" | **The entry is gone.** `I1_XFAIL` is `Object.freeze({})` since #424 (`31b89e7`, Oct 20). The row now reads 1.5012 mm, over the 1.50 bar. That is because the fold limit compresses the plan less, **not** because the two width estimators were reconciled. The estimator disagreement is still in the code (§4). |
| P4 | "infill density non-monotonic at 24 vs 32" | Measured here, EXPORT, shipping petal, ruled defaults: achieved holes **21 / 22 / 24 at density 24 / 28 / 32**. That is monotone there. The non-monotone step is **36 → 40 (24 → 22)** (§4). The non-monotone readings in the docs (19 at 20, 16 at 24) were S4's, measured before Eva's ruled defaults. |
| P5 | "the ~5× rise in self-intersecting pairs flagged during texture work" | Not found as a recorded figure in any texture doc or note. **CAN'T TELL** which measurement it means; the candidates are listed in §4. |
| P6 | "photo census not run by any CI gate" | Half right. The census CLI (`tools/bloom-photo-census.mjs`) is run by no workflow. But its `SCHEMA` is **imported** by `verify-bloom-photo-subset.mjs`, which runs in CI as F16 of the design-file gate (`bloom-panel.yml`). Neither file is in `bloom-panel.yml`'s path filter (§4). |
| P7 | Stale declarations exist to be listed | Every declaration a CI gate reads was green on `26ea97e`, and no bloom file has moved since, so none of those can be stale in magnitude. **The one declaration no CI clause reads — `ALL MAX`'s census entry — IS stale: it reads 77,816 pairs against a declared 77,896** (§3c). |

---

## 1. Reconciliation

- **The sha read against:** `31044c3` (origin/main, fetched 2026-12-13).
- **The last bloom commit:** `26ea97e` (2026-11-10, #547). This was confirmed by
  `git log -- bloom.html bloom.js bloom-geometry.js bloom-registry.js` and the other `bloom*.js`
  modules.
- **Nothing since touches bloom.** Over `git diff --name-only 26ea97e 31044c3`:
  - 0 paths match `bloom*`, `tools/bloom-*`, `tools/verify-bloom-*`, `tools/shot-bloom-*`,
    `docs/bloom-*` or `.github/workflows/bloom-*`.
  - The only workflow files changed are `frame.yml` and `hand-gate.yml`.
  - 0 of the changed files match any of the **56 path-filter entries** across the seven bloom
    workflows.
  - `tokens.css`, the favicons and `index.html` (what `bloom.html` links) are unchanged.
  - `CLAUDE.md` grew by 839 lines, none of them about bloom.
- **So there is nothing to stop and report on.** The bloom tree at `31044c3` is byte-identical
  to the bloom tree at `26ea97e`.

---

## 2. What's live

### 2a. The panel, in numbers

- **206 registry controls in 31 sections.**
  - By kind: 172 sliders, 27 choices, 7 curve editors.
  - All carry `tier: 'standard'`.
- **37 controls are visible at DEFAULTS**; the other 169 hide behind a guard that the default
  bloom does not set.
- **One control is parked**: `infillBase` (*Solid base*), hidden at every state by a never-true
  term. Its id, row and DEFAULTS key are kept.
- **Two hidden options**: `petalTexture`'s PEBBLE and CELLULAR. They are retired from the
  dropdown and kept so saved designs still build.
- **60 retired ids** in `RETIRED_IDS`.

**Registry rows with no panel control: none, by construction.** `bloom.js:670` builds one
wrapper per `CONTROLS` entry with no skip condition. The panel gate's census (route (ad) and the
section census) asserts it, and that gate was last green on `26ea97e`.

**Panel controls with no registry row:** only page chrome declared in `bloom.html`:
- `#viewPreset` and `#autoRotate` (the view box);
- `#printPreview` (checked and hidden; F7 ruling);
- `#scopePick`, `#scopeOutlineReset` and `#scopeSpineReset` (the scope bar, outside
  `#panelControls`);
- `#resetBtn`, `#exportStl`, `#exportGrid`, `#boneFullDetail` and `#saveDesign`;
- the two file inputs `#designFile` and `#designFileNew`.

None of these is a design value. Each is excluded from the registry by an existing ruling
(view chrome, the scope picker, the design file).

### 2b. Every control, by section (declaration order)

"At defaults" is `evalPredicate(visibleWhen, DEFAULTS)` read in Node. The page can also hide a
control under a scope pick, which this column does not show.

<!-- generated from bloom-registry.js on 31044c3 -->
**Arrangement** (14)

| id | label | range / options | default | at defaults |
|---|---|---|---|---|
| `petalCount` | Petals | 3–40, step 1 | 8 | shown |
| `spread` | Spread | 0.6–6, step 0.05 | 2 | shown |
| `placement` | Placement | RADIAL / SPIRAL / CONTINUOUS / FAN | RADIAL | shown |
| `fanPerSide` | Petals per side | 1–8, step 1 | 3 | hidden |
| `fanSpacing` | Petal spacing | 15–170, step 1 | 45 | hidden |
| `fanCenterPetal` | Petal on mirror line | OFF / ON | ON | hidden |
| `scopePetals` | Per-petal values | OFF / ON | OFF | hidden |
| `layerCount` | Depth | 1–6, step 1 | 1 | shown |
| `layerSize` | Shrink | 0.35–0.9, step 0.01 | 0.72 | hidden |
| `layerPhase` | Layer offset | 0–1, step 0.01 | 0.5 | hidden |
| `layerTilt` | Tilt step | 0–30, step 1 | 12 | hidden |
| `scopeLayers` | Per-layer values | OFF / ON | OFF | shown |
| `layerRing` | Layer ring | 0.1–2, step 0.01 | 1 | hidden |
| `layerPetalCount` | Layer petals | 3–40, step 1 | 8 | hidden |

**Arrangement › Variance** (5)

| id | label | range / options | default | at defaults |
|---|---|---|---|---|
| `varianceSize` | Size variance | 0–0.5, step 0.01 | 0 | shown |
| `varianceForm` | Form variance | 0–1, step 0.01 | 0 | shown |
| `varianceSpacing` | Spacing variance | 0–0.9, step 0.01 | 0 | shown |
| `varianceFrequency` | Variance frequency | 0–20, step 1 | 1 | hidden |
| `variancePhase` | Variance phase | 0–360, step 5 | 0 | hidden |

**Petal** — container, no control of its own

**Petal › Petal shape** (8)

| id | label | range / options | default | at defaults |
|---|---|---|---|---|
| `petalLength` | Petal length | 20–100, step 1 | 35 | shown |
| `petalWidth` | Petal width | 8–46, step 1 | 16 | shown |
| `petalOutlineMode` | Outline from | LAW / CURVE | LAW | shown |
| `petalOutlineCurve` | Outline curve | curve editor | symmetric, 6 pts | hidden |
| `petalBaseTaper` | Base taper | 0.3–3, step 0.05 | 1 | shown |
| `petalTipShape` | Tip shape | 0.6–3, step 0.05 | 1.7 | shown |
| `petalTipTaper` | Tip taper | 0.6–4, step 0.05 | 1.8 | shown |
| `petalTipEnd` | Squared end | 0–1, step 0.05 | 0 | shown |

**Petal › Petal shape › Lobes** (5)

| id | label | range / options | default | at defaults |
|---|---|---|---|---|
| `lobeDepth` | Lobe depth | 0–1, step 0.01 | 0 | shown |
| `lobeCount` | Lobes | 1–10, step 1 | 6 | hidden |
| `lobeCoverage` | Coverage | 0.1–1, step 0.05 | 0.8 | hidden |
| `lobeCrestShape` | Crest | 0.6–3, step 0.05 | 2 | hidden |
| `lobeNotchShape` | Notch | 0.6–3, step 0.05 | 2 | hidden |

**Petal › Petal shape › Fringe** (2)

| id | label | range / options | default | at defaults |
|---|---|---|---|---|
| `fringeCount` | Teeth | 0–10, step 1 | 0 | shown |
| `fringeDepth` | Tooth depth | 0.05–0.5, step 0.01 | 0.2 | hidden |

**Petal › Petal form** (8)

| id | label | range / options | default | at defaults |
|---|---|---|---|---|
| `petalCup` | Petal cup | -0.8–1.2, step 0.01 | 0 | shown |
| `petalCupGradient` | Cup gradient | -0.8–1.2, step 0.01 | 0 | shown |
| `buckleAmp` | Margin buckle | 0–0.6, step 0.01 | 0 | shown |
| `buckleFreq` | Buckle frequency | 1–7, step 1 | 3 | hidden |
| `buckleEnv` | Buckle reach | 2–6, step 0.1 | 3 | hidden |
| `petalApexSweep` | Apex sweep | 0–1, step 0.05 | 0 | shown |
| `petalRoll` | Cross-section roll | -330–330, step 5 | 0 | shown |
| `petalRollTaper` | Cross-section taper | -1–1, step 0.01 | 0 | hidden |

**Petal › Petal curl** (7)

| id | label | range / options | default | at defaults |
|---|---|---|---|---|
| `petalTilt` | Petal tilt | 0–120, step 1 | 25 | shown |
| `petalCurlMode` | Curl from | SLIDER / CURVE | SLIDER | shown |
| `petalSpineCurve` | Spine curve | curve editor | single, 3 pts | hidden |
| `petalSpineCurl` | Spine curl | -180–360, step 5 | 0 | shown |
| `curlBias` | Curl bias | 0–1, step 0.01 | 0 | hidden |
| `curlStart` | Curl start | 0–0.95, step 0.01 | 0 | hidden |
| `petalTwist` | Twist | -180–180, step 5 | 0 | shown |

**Petal › Infill** (7)

| id | label | range / options | default | at defaults |
|---|---|---|---|---|
| `petalInfill` | Infill | NONE / VORONOI | NONE | shown |
| `infillDensity` | Cells | 8–40, step 1 | 20 | hidden |
| `infillRelax` | Relaxation | 0–12, step 1 | 5 | hidden |
| `infillLaw` | Density law | 0–2, step 0.05 | 0.3 | hidden |
| `infillAniso` | Stretch | 1–3, step 0.05 | 1.65 | hidden |
| `infillRound` | Roundness | 0–1, step 0.05 | 0.6 | hidden |
| `infillBase` | Solid base | 0–1, step 0.05 | 0 | **parked — never shown** |

**Petal › Tube** (6)

| id | label | range / options | default | at defaults |
|---|---|---|---|---|
| `tubeLayer1` | Tube | 0–40, step 1 | 40 | shown |
| `tubeLayer2` | Tube, whorl 2 | 0–40, step 1 | 40 | hidden |
| `tubeLayer3` | Tube, whorl 3 | 0–40, step 1 | 40 | hidden |
| `tubeLayer4` | Tube, whorl 4 | 0–40, step 1 | 40 | hidden |
| `tubeLayer5` | Tube, whorl 5 | 0–40, step 1 | 40 | hidden |
| `tubeLayer6` | Tube, whorl 6 | 0–40, step 1 | 40 | hidden |

**Petal › Tube › Fusion** (2)

| id | label | range / options | default | at defaults |
|---|---|---|---|---|
| `tubeHeight` | Fusion height | 0.1–0.7, step 0.01 | 0.25 | hidden |
| `tubeBlend` | Blend | 0–1, step 0.05 | 1 | hidden |

**Petal › Texture** (11)

| id | label | range / options | default | at defaults |
|---|---|---|---|---|
| `petalTexture` | Texture | NONE / BONE / RIBS / PEBBLE (hidden) / CELLULAR (hidden) | NONE | shown |
| `textureHeight` | Relief height | 0.4–2.5, step 0.05 | 0.4 | hidden |
| `ribLaw` | Rib spacing | A / B | A | hidden |
| `ribSpacing` | Spacing | 1.6–8, step 0.05 | 2 | hidden |
| `ribHeight` | Rib height | 0.3–2.5, step 0.05 | 0.3 | hidden |
| `textureSize` | Feature size | 1.6–12, step 0.1 | 4 | hidden |
| `bonePoreSize` | Pore size | 0.5–1, step 0.05 | 0.5 | hidden |
| `bonePoreDensity` | Pore density | 0.2–1, step 0.05 | 0.9 | hidden |
| `boneBandRatio` | Pore spread | 1.5–3, step 0.1 | 3 | hidden |
| `bonePatchCoverage` | Patch coverage | 0.1–1, step 0.05 | 0.6 | hidden |
| `boneCurvature` | Smooth past curvature | 0.2–4, step 0.05 | 1 | hidden |

**Head** (2)

| id | label | range / options | default | at defaults |
|---|---|---|---|---|
| `hubShape` | Hub shape | CAP / SPHERE | CAP | hidden |
| `headRise` | Head rise | 0–1, step 0.01 | 0 | shown |

**Center** — container, no control of its own

**Center › Androecium** (9)

| id | label | range / options | default | at defaults |
|---|---|---|---|---|
| `stamenCount` | Stamens | 0–120, step 1 | 0 | shown |
| `stamenLayout` | Layout | RING / DISC | RING | hidden |
| `stamenSpread` | Stamen spread | 0.6–6, step 0.05 | 2 | hidden |
| `stamenLength` | Filament length | 5–120, step 1 | 20 | hidden |
| `stamenLengthVariance` | Length variance | 0–1, step 0.05 | 0 | hidden |
| `stamenCurl` | Filament curl | -180–180, step 5 | 0 | hidden |
| `stamenCoil` | Coil | NONE / INDEPENDENT / BRAIDED | NONE | hidden |
| `stamenCoilRadius` | Coil radius | 0–10, step 0.1 | 1.5 | hidden |
| `stamenCoilTurns` | Coil turns | 0.5–12, step 0.25 | 3 | hidden |

**Center › Androecium › Anther** (7)

| id | label | range / options | default | at defaults |
|---|---|---|---|---|
| `antherSize` | Size | 0.6–6, step 0.05 | 1.6 | hidden |
| `antherElongation` | Elongation | 1–6, step 0.05 | 2.5 | hidden |
| `antherRoundedness` | Roundedness | 0–1, step 0.05 | 1 | hidden |
| `antherPoints` | Points | 2–12, step 1 | 4 | hidden |
| `antherPinch` | Pinch | 0.05–7, step 0.05 | 1 | hidden |
| `antherLumps` | Lobes | 1–6, step 1 | 1 | hidden |
| `antherSpread` | Lobe spread | 0–90, step 5 | 0 | hidden |

**Center › Gynoecium** (3)

| id | label | range / options | default | at defaults |
|---|---|---|---|---|
| `gynoecium` | Style | NONE / STYLE | NONE | shown |
| `styleLength` | Style length | 5–40, step 1 | 25 | hidden |
| `styleCurl` | Style curl | -180–180, step 5 | 0 | hidden |

**Center › Gynoecium › Stigma** (7)

| id | label | range / options | default | at defaults |
|---|---|---|---|---|
| `stigmaSize` | Size | 0.6–6, step 0.05 | 1.6 | hidden |
| `stigmaElongation` | Elongation | 1–6, step 0.05 | 2.5 | hidden |
| `stigmaRoundedness` | Roundedness | 0–1, step 0.05 | 1 | hidden |
| `stigmaPoints` | Points | 2–12, step 1 | 4 | hidden |
| `stigmaPinch` | Pinch | 0.05–7, step 0.05 | 1 | hidden |
| `stigmaLumps` | Lobes | 1–6, step 1 | 3 | hidden |
| `stigmaSpread` | Lobe spread | 0–90, step 5 | 40 | hidden |

**Sepals** (8)

| id | label | range / options | default | at defaults |
|---|---|---|---|---|
| `sepalCount` | Sepals | 0–40, step 1 | 0 | shown |
| `sepalTiers` | Sepal tiers | 1–4, step 1 | 1 | hidden |
| `sepalScale` | Sepal size | 0.2–1, step 0.05 | 0.6 | hidden |
| `sepalLength` | Sepal length | 0–120, step 1 | 0 | hidden |
| `sepalWidth` | Sepal width | 0–30, step 0.5 | 0 | hidden |
| `sepalHeight` | Sepal height | 0–1, step 0.05 | 0.75 | hidden |
| `sepalPhase` | Sepal offset | 0–1, step 0.01 | 0.5 | hidden |
| `sepalFootBreadth` | Foot breadth | 0.25–1.5, step 0.05 | 1 | hidden |

**Sepals › Sepal shape** (5)

| id | label | range / options | default | at defaults |
|---|---|---|---|---|
| `sepalOutlineMode` | Outline from | LAW / CURVE | LAW | hidden |
| `sepalOutlineCurve` | Outline curve | curve editor | symmetric, 6 pts | hidden |
| `sepalBaseTaper` | Base taper | 0.3–3, step 0.05 | 1 | hidden |
| `sepalTipShape` | Tip shape | 0.6–3, step 0.05 | 1.7 | hidden |
| `sepalTipTaper` | Tip taper | 0.6–4, step 0.05 | 1.8 | hidden |

**Sepals › Sepal form** (8)

| id | label | range / options | default | at defaults |
|---|---|---|---|---|
| `sepalCup` | Cup | -0.8–1.2, step 0.01 | 0 | hidden |
| `sepalCupGradient` | Cup gradient | -0.8–1.2, step 0.01 | 0 | hidden |
| `sepalBuckleAmp` | Margin buckle | 0–0.6, step 0.01 | 0 | hidden |
| `sepalBuckleFreq` | Buckle frequency | 1–7, step 1 | 3 | hidden |
| `sepalBuckleEnv` | Buckle reach | 2–6, step 0.1 | 3 | hidden |
| `sepalApexSweep` | Apex sweep | 0–1, step 0.05 | 0 | hidden |
| `sepalRoll` | Cross-section roll | -180–180, step 5 | 0 | hidden |
| `sepalRollTaper` | Cross-section taper | -1–1, step 0.01 | 0 | hidden |

**Sepals › Sepal curl** (7)

| id | label | range / options | default | at defaults |
|---|---|---|---|---|
| `sepalAngle` | Sepal angle | -90–90, step 1 | 0 | hidden |
| `sepalCurlMode` | Curl from | SLIDER / CURVE | SLIDER | hidden |
| `sepalSpineCurve` | Spine curve | curve editor | single, 3 pts | hidden |
| `sepalSpineCurl` | Spine curl | -180–360, step 5 | 0 | hidden |
| `sepalCurlBias` | Curl bias | 0–1, step 0.01 | 0 | hidden |
| `sepalCurlStart` | Curl start | 0–0.95, step 0.01 | 0 | hidden |
| `sepalTwist` | Twist | -180–180, step 5 | 0 | hidden |

**Stem** (11)

| id | label | range / options | default | at defaults |
|---|---|---|---|---|
| `stemLength` | Stem length | 0–120, step 1 | 0 | shown |
| `stemDiameter` | Stem diameter | 3–12, step 0.5 | 6 | hidden |
| `stemCut` | Stem end | FLORIST / FLAT | FLORIST | hidden |
| `stemNodeSwelling` | Node swelling | 0–1, step 0.01 | 0 | hidden |
| `stemNodeKink` | Node kink | 0–1, step 0.01 | 0 | hidden |
| `leafNodes` | Nodes | 1–8, step 1 | 3 | hidden |
| `leafPhyllotaxy` | Arrangement | alternate / opposite / whorled | alternate | hidden |
| `leafDivergence` | Divergence | 90–180, step 0.5 | 180 | hidden |
| `leafNodeStart` | Nodes start | 0.05–0.95, step 0.01 | 0.16 | hidden |
| `leafNodeEnd` | Nodes end | 0.05–0.95, step 0.01 | 0.86 | hidden |
| `leafNodeSpacing` | Node spacing | -1–1, step 0.05 | 0 | hidden |

**Stem › Hub** (3)

| id | label | range / options | default | at defaults |
|---|---|---|---|---|
| `hubStyle` | Hub style | GOBLET / ANGLED / CURVED | CURVED | hidden |
| `hubShapeAmount` | Hub amount | 0–2, step 0.05 | 0.5 | hidden |
| `hubLength` | Hub length | 0–40, step 0.5 | 0 | hidden |

**Stem › Leaves** (13)

| id | label | range / options | default | at defaults |
|---|---|---|---|---|
| `leafLength` | Leaf length | 0–120, step 1 | 0 | hidden |
| `leafType` | Leaf type | SIMPLE / COMPOUND / LOBED | SIMPLE | hidden |
| `leafWidth` | Leaf width | 3–40, step 0.5 | 17 | hidden |
| `lobedWidth` | Envelope width | 3–40, step 0.5 | 34 | hidden |
| `leafAngle` | Leaf angle | -60–90, step 1 | 35 | hidden |
| `leafSizeTaper` | Size along the stem | -0.75–0.75, step 0.05 | 0 | hidden |
| `leafCurlMode` | Arch from | SLIDER / CURVE | SLIDER | hidden |
| `leafSpineCurve` | Spine curve | curve editor | single, 3 pts | hidden |
| `leafArch` | Arch | -90–180, step 5 | 0 | hidden |
| `leafCup` | Cup | -0.8–1.2, step 0.01 | 0.35 | hidden |
| `leafOutlineMode` | Outline from | LAW / CURVE | LAW | hidden |
| `leafOutlineCurve` | Outline curve | curve editor | symmetric, 6 pts | hidden |
| `leafTipShape` | Tip shape | 0.6–3, step 0.05 | 1.3 | hidden |

**Stem › Leaves › Leaflets** (14)

| id | label | range / options | default | at defaults |
|---|---|---|---|---|
| `leafletPairs` | Leaflet pairs | 1–4, step 1 | 2 | hidden |
| `leafletFirst` | First pair at | 0.05–0.45, step 0.01 | 0.15 | hidden |
| `leafletLast` | Last pair at | 0.5–1, step 0.01 | 0.65 | hidden |
| `leafletAngle` | Leaflet angle | 20–90, step 1 | 62 | hidden |
| `leafletLength` | Leaflet length | 4–60, step 0.5 | 26 | hidden |
| `leafletWidth` | Leaflet width | 3–40, step 0.5 | 17 | hidden |
| `leafletBasalRatio` | Basal size ratio | 0.4–1.4, step 0.05 | 0.8 | hidden |
| `leafletTerminalLength` | Terminal length | 4–60, step 0.5 | 30 | hidden |
| `leafletTerminalWidth` | Terminal width | 3–40, step 0.5 | 19 | hidden |
| `leafletOutlineMode` | Leaflet outline from | LAW / CURVE | LAW | hidden |
| `leafletOutlineCurve` | Leaflet outline curve | curve editor | symmetric, 6 pts | hidden |
| `leafletTipShape` | Leaflet tip | 0.6–3, step 0.05 | 1.6 | hidden |
| `leafletStalk` | Lateral stalk | 0–20, step 0.5 | 2.5 | hidden |
| `leafletTerminalStalk` | Terminal stalk | 0–30, step 0.5 | 7 | hidden |

**Stem › Leaves › Lobes** (8)

| id | label | range / options | default | at defaults |
|---|---|---|---|---|
| `lobedLobes` | Lobes per side | 1–6, step 1 | 3 | hidden |
| `lobedFrom` | Lobes from | 0.02–0.4, step 0.01 | 0.08 | hidden |
| `lobedTo` | Lobes to | 0.5–0.95, step 0.01 | 0.8 | hidden |
| `lobedSinus` | Sinus depth | 0–0.9, step 0.01 | 0.55 | hidden |
| `lobedRound` | Sinus roundness | 0–0.5, step 0.01 | 0.12 | hidden |
| `lobedShape` | Lobe shape | 0.5–2.5, step 0.05 | 0.55 | hidden |
| `lobedAngle` | Lobe angle | 0–60, step 1 | 22 | hidden |
| `lobedEase` | Tilt eases from | 0.5–0.95, step 0.01 | 0.9 | hidden |

**Stem › Leaves › Serration** (7)

| id | label | range / options | default | at defaults |
|---|---|---|---|---|
| `leafToothDepth` | Tooth depth | 0–1, step 0.01 | 0.26 | hidden |
| `leafletToothDepth` | Leaflet tooth depth | 0–1, step 0.01 | 0 | hidden |
| `lobedToothDepth` | Lobe tooth depth | 0–1, step 0.01 | 0.22 | hidden |
| `lobedToothCount` | Teeth per lobe (average) | 1–6, step 1 | 4 | hidden |
| `leafToothCount` | Teeth | 1–12, step 1 | 9 | hidden |
| `leafCrestShape` | Tooth tip | 0.6–3, step 0.05 | 2 | hidden |
| `leafNotchShape` | Notch | 0.6–3, step 0.05 | 2 | hidden |

**Inflorescence** (13)

| id | label | range / options | default | at defaults |
|---|---|---|---|---|
| `inflorescence` | Type | NONE / RACEME / UMBEL | NONE | hidden |
| `umbelFlorets` | Florets | 2–12, step 1 | 6 | hidden |
| `umbelHead` | Head | OFF / ON | OFF | hidden |
| `umbelDepth` | Depth | 1 / 2 | 1 | hidden |
| `umbelRays` | Rays | 2–12, step 1 | 12 | hidden |
| `umbelRayLength` | Ray length | 5–120, step 1 | 40 | hidden |
| `umbelRayAngle` | Ray angle | -60–90, step 1 | 50 | hidden |
| `floretNodes` | Nodes | 1–12, step 1 | 5 | hidden |
| `floretPhyllotaxy` | Arrangement | alternate / opposite / whorled | alternate | hidden |
| `pedicelLength` | Pedicel | 0–250, step 1 | 20 | hidden |
| `pedicelGradient` | Gradient | 0–3, step 0.05 | 1 | hidden |
| `pedicelCorymb` | Level tops | OFF / ON | OFF | hidden |
| `pedicelAngle` | Angle | -60–90, step 1 | 35 | hidden |

**Inflorescence › Floret** (3)

| id | label | range / options | default | at defaults |
|---|---|---|---|---|
| `floretPetals` | Petals | 3–12, step 1 | 5 | hidden |
| `floretScale` | Size | 0.2–1, step 0.05 | 0.6 | hidden |
| `nodeVariance` | Node variance | 0–1, step 0.01 | 0 | hidden |

**Part thickness** (3)

| id | label | range / options | default | at defaults |
|---|---|---|---|---|
| `sheetThickness` | Sheet thickness | 0.6–2.4, step 0.05 | 1.2 | shown |
| `tipThinning` | Tip thinning | 0–0.8, step 0.01 | 0 | shown |
| `footDelicacy` | Foot delicacy | 0.25–1, step 0.01 | 1 | shown |

### 2c. The default bloom, and the worst rows against the 2.0 M cap

**Default bloom, Node, `buildBloomInto(MeshBuilder, DEFAULTS)`:**

| mode | triangles | binary STL |
|---|---|---|
| live | 24,688 | 1,234,484 bytes (1,205.55 KiB) |
| export | 24,688 | 1,234,484 bytes (1,205.55 KiB) |

The size is the binary layout's 84 + 50·n bytes. It matches the RIBS outcome doc's 24,688.

**The export cap:** `EXPORT_TRI_CAP` = 2,000,000 (`bloom-geometry.js:4965`). It is still
labelled **PROVISIONAL** ("until her ladder test", Eva, Nov 2). No PreForm ladder result is
recorded in the repo (§5).

**Declared refusals** (`EXPORT_REFUSED_XFAIL`; XR1 holds each count exactly in CI):

| row | export tris | of the cap |
|---|---|---|
| `ALL MAX` | 3,334,106 | 166.7 % |
| `TEXTURE CAP: past 0.50 mm — 40 x 3 on 60 x 24 mm petals (REFUSED at the cap, told)` | 2,224,952 | 111.2 % |

**The heaviest rows that EXPORT**, measured here in Node (EXPORT, with the row's own scopes):

| row | export tris | of the cap | build |
|---|---|---|---|
| `TEXTURE CAP: PEBBLE x 40 petals x 3 whorls on a 50 mm petal` | 1,970,596 | **98.5 %** | 17.3 s |
| `TEXTURE CAP: the WHOLE bloom x 40 x 3 + 40 sepals + a 60 mm leaf on a 60 mm stem` | 1,899,024 | 95.0 % | 35.1 s |
| `MOPHEAD: THE CLAMP CORNER — 12 x 12 florets x 12 petals at 0.60x` | 1,837,914 | 91.9 % | 3.8 s |
| `INFILL: x 40 petals x 3 whorls (the cost at scale)` | 1,035,632 | 51.8 % | 14.5 s |
| `UMBEL: SIZE CORNER — 12 florets x 12 petals x 1.00x, head ON` | 496,474 | 24.8 % | 3.7 s |

These five were chosen by label. **No whole-matrix triangle sweep was run**, so "the heaviest
exporting row" means the heaviest of these. The two texture rows sit just under the cap by
design: the edge cap coarsens to the finest rung that fits.

**Two of these disagree with figures CLAUDE.md records, and neither was diagnosed here:**
- `INFILL: x 40 x 3` reads 1,035,632 against "1,126,592 (75.1 %)" in the roundness block.
- `UMBEL: SIZE CORNER` reads 496,474 against "1,381,266 export tris, 92.1 %" in the umbel block.

Both CLAUDE.md figures predate later merges that touch these rows (root support, foot clearance,
the umbel hubs and swelling). The gates assert neither count.

### 2d. Frozen tags

- **The newest is `frozen/phase96` → `0458880`** ("the 1,685 rows at `0458880`", registered
  for RIBS).
- `FROZEN_BASE_COMMITS` registers **95 phases** (phase2–phase96).
- `git ls-remote` shows **85 published**.
- The **10 missing** are exactly the 10 entries in `TAG_PUSH_XFAIL`:
  phase5, 22, 23, 42, 43, 45, 49, 65, 83, 92.
- No undeclared tag is missing, and no declared one has started publishing.
- The live matrix is **1,708 rows over 83 numbered blocks** (the newest block is 87).

---

## 3. Health

### 3a. `node tools/bloom-smoke.mjs --check`, run once, foreground

```
bloom-smoke: coverage OK — 382 smoke rows over 83 matrix blocks of 1708 rows.
bloom-smoke: family census OK — 261 families asserted in tools/bloom-harness.mjs, 261 claimed by a row's path, both directions
```

- Exit 0, 1.2 s.
- **All 261 families: CLAIMED** — each has at least one smoke row whose `path` cites it, and no
  row cites a family the harness does not assert. The full list is in the tool's output: A2–A8,
  AN0–3, C1–5, FC1–2, FR0–5, FV0–4, ID0–10, J1–9, JG0–6, JS0–9, L0–8, LF0–37, NS0–4, NV0–4, O1–2,
  OC0–5, PC0–6, S1–4, SC0–3, SN0–4, SP0–14 (with SP0b, SP5b), ST0–13, SV0–4, T0–6, TU0–1,
  TX0–14 (no TX3), TXB0–16 (no TXB4), TXR0–3 and TXR6–9, UM0–9, VS0–5, X0–2, XR1–2, Z0–4c.
- **`--negative-control` fires**: with JS5 renamed to JS99 in a copy of the harness source, the
  census reports JS99 unclaimed and JS5 claimed by 3 rows and asserted by nothing.
- **What this does not say:** whether any family PASSES. That needs `bloom-smoke.mjs` without
  `--check` (the export gate over the 382 rows), which was not run here.

### 3b. CI on `main`

Read from the Actions API. Every push-triggered bloom gate last ran on the last bloom change, and
nothing bloom has changed since.

| workflow | last run on main | sha | result |
|---|---|---|---|
| bloom-panel | 2026-11-10 18:47 → 21:50 UTC | `26ea97e` | success |
| bloom-connectedness | 2026-11-10 18:47 → 20:20 | `26ea97e` | success |
| bloom-export-watertight | 2026-11-10 18:47 → 21:16 | `26ea97e` | success |
| bloom-grid | 2026-11-10 | `26ea97e` | success |
| bloom-frozen-matrices | 2026-11-10 | `26ea97e` | success |
| bloom-frozen-tags (dispatch) | 2026-11-10 18:47 → 19:15 | `26ea97e` | success |
| bloom-apex-mutants (weekly schedule) | **2026-12-07** 13:42 → 15:24 | `f9b683c` | success |

- **No gate has gone unrun since its last bloom change.** The bloom tree has not moved since
  `26ea97e`, and every push gate ran on `26ea97e`.
- **The weekly apex-mutant sweep was red twice on `main`**: Nov 9 (`c7d8768`, shard 7) and Nov 23
  (`ee85f92`, shard 3). Both annotations read *"The hosted runner lost communication with the
  server"*, and the runs either side (Nov 16, Nov 30, Dec 7) are green on the same bloom tree.
  The logs themselves have expired (`BlobNotFound`), so the annotation is all that can be read.
  - The Nov 9 run is on a sha before `26ea97e`, so it is not on today's bloom tree.

### 3c. Every declared list — counts, by block, and staleness

Block numbers come from `bloom-smoke.mjs`'s block anchors (a row belongs to the block whose
anchor is the last one at or before its matrix index). Every label in every list below resolves
to a row in the live matrix: 0 orphaned labels.

**`SELF_INTERSECTION_XFAIL` — 210 entries**, by block:

1: 5 · 4: 2 · 5: 7 · 6: 2 · 8: 4 · 9: 2 · 10: 2 · 11: 2 · **13 (the FAN): 28** · 16: 1 · 18: 10 ·
19 (the domed hub): 19 · 20: 3 · 21: 12 · 22: 7 · 23: 4 · 24 (the gynoecium): 17 · 25: 2 ·
26 (the stigma's tip): 20 · 27: 5 · 28: 4 · 29: 5 · 30: 1 · 31: 2 · 32: 1 · 35: 9 · 36: 7 ·
39: 5 · 40: 2 · 43: 1 · 44: 1 · 45: 3 · 49: 1 · 64: 1 · 71: 2 · 74: 2 · 75: 4 · 77: 2 · 80: 1 ·
84: 1 · 87: 1

**The other lists:**

| list | entries | blocks / pairs |
|---|---|---|
| `EXPORT_REFUSED_XFAIL` | 2 | block 4 (`ALL MAX`), block 79 |
| `INFLO_APPROACH_XFAIL` | 61 | 37: 1 · 46: 2 · 49: 1 · **78 (umbel): 23** · 80: 1 · **81 (mophead): 18** · 82: 1 · 83: 1 · **84: 11** · 87: 2 |
| `INFLO_OVERTOP_XFAIL` | 0 | kept empty, by ruling |
| `TEXTURE_BAR_XFAIL` | 1 | block 77 |
| `TEXTURE_ORGAN_BAR_XFAIL` | 10 | block 87 (RIBS' flat hub, 1.3547×) |
| `COMBINATION_XFAIL` | **302 cells** over 43 of the gate's 55 pairs + 5 triples | largest: cup-x-roll-x-curl 36, coilradius-x-count 17, curl-x-twist-x-roll 14, layers-x-curl-x-innercurl 13, coilradius-x-style 12; the umbel/mophead family 39 |
| `COMBINATION_INERT` | 11 axes | |
| wall instrument `SELF_XFAIL` | 6 | roll-max, form-max, curl-max, buckle-on-form, sepal-form-max, sepal-reflexed |
| edge gate `E2_TURN_XFAIL` / `E6_XFAIL` / `E7_INSET_XFAIL` | 57 / 1 / **0** | E7's map is kept empty |
| `I1_XFAIL` (infill) | **0** | emptied by #424 |
| hole-rim `H1_XFAIL` / `FLAT_XFAIL` | 4 / 4 | |
| infill-margin `MB1_XFAIL` | 5 | |
| rim-arc `R3_XFAIL` / `R5_XFAIL` | 3 / 1 | |
| `TAG_PUSH_XFAIL` | 10 | all ten absent from the remote, as declared |

The E2/E6/E7, H1/FLAT, MB1 and R3/R5 counts are keys counted in source by pattern; the rest were
read through the module exports.

**Staleness, in magnitude.**
- Every list above except one is read by a CI clause that fails in both directions:
  - X1 holds pairs exactly and span ±5e-5 mm;
  - XR1 holds triangles exactly;
  - CG3 holds a combination cell ±5e-4 mm;
  - V4/V5, E2, ID10, TX4 and MB1 each hold their own.
- Those clauses were all green on `26ea97e`, which is today's bloom tree, so **none of them can
  be stale in magnitude.**
- **The exception is `SELF_INTERSECTION_XFAIL['ALL MAX']`.** The row is export-refused, so no STL
  exists for X1 to census, and its entry is ungated in CI.
  - Measured here (`bloom-xfail-magnitudes --include-refused --only '^ALL MAX$'`, Node v22.23.5,
    166 s):
    > `MOVED 77816 pairs · 34.0787 mm   declared 77896 · 34.0787` — **−80 pairs, span unmoved; the
    > tool exits 1.**
  - The same tool with `--root` on a worktree of `905c196` (#435, which last re-recorded the
    entry, Oct 22) reads **77,896 · 34.0787 — exactly the record**, on the same Node and the
    same matrix definition.
  - **So the −80 came from a geometry change merged between 2026-10-22 and 2026-11-10, and no
    instrument recorded it.** It was not attributed further.

**Staleness, in wording.** These notes name a cause that no longer stands:
- **`EXPORT_REFUSED_XFAIL['ALL MAX']`** opens with "222.3% of the 1,500,000 budget". The cap is
  2,000,000 now, so 3,334,106 is 166.7 %. The note never mentions the 2.0 M cap.
- **`SELF_INTERSECTION_XFAIL['ALL MAX']`** says "the generator REFUSES to export this row
  (2,059,816 triangles over the 1,500,000 budget)". That was true of the edge-profile tree.
- **The `umbel-florets-x-angle` and `umbel-length-x-angle` notes** (combination gate) describe
  florets "evenly round the knot" and a pedicel turning down "from the knot". The knot was
  superseded by the swelling on Oct 28 (#472's last ruling). The magnitudes reproduce (CG3);
  only the word is retired.
- **`TEXTURE: CELLULAR x …`** (2 self-intersection entries) is not stale: PEBBLE/CELLULAR are
  hidden options that still build for saved designs.

---

## 4. Bugs and open items

### 4a. The brief's list

| item | status | evidence |
|---|---|---|
| **#499** load-as-new onto a narrow outline curve keeps the old `petalWidth` | **LIVE** | Issue open. `onWidthEdit` (`bloom.js:4210`) is still not gated on `e.isTrusted` (the cup and seed handlers at 4264 / 4392 / 4426 are), so a load's own input events can be refused against the previous build's petals. `verify-bloom-photo-subset.mjs`'s `WIDTH_REFUSED_ON_LOAD` fixture still expects V2 to catch it. |
| no CI byte-compare of existing rows against a frozen baseline | **LIVE** (issue #523, open) | `bloom-frozen-matrices.yml` runs `diff-bloom-bytes.mjs --verify-frozen` per phase, which deep-compares row DEFINITIONS. None of the 15 byte tools (`verify-bloom-*-bytes.mjs`, `diff-bloom-bytes.mjs`'s capture modes) is invoked by any workflow. |
| photo census not run by any CI gate | **LIVE, partly** | The census CLI runs in no workflow, and neither does `bloom-photo-s2.mjs --check`. `verify-bloom-photo-subset.mjs` (which imports the census's `SCHEMA`) does run, as F16 of `verify-bloom-design-file.mjs` in `bloom-panel.yml`. **Neither `tools/bloom-photo-census.mjs` nor `tools/verify-bloom-photo-subset.mjs` is in `bloom-panel.yml`'s path filter**, so a change to either alone triggers no gate. |
| **#285** LOBES × cup 1.2 nib-arc fold | **LIVE** | Issue open. Declared as `LOBES: x cup 1.2 (over a fold declared on main — must not gain a new one)` at 1,104 pairs / 0.1095 mm (block 29), "authored exception, split to #285". |
| leaf-to-stem narrow clearance (powder fusing) | **LIVE — declared, not clamped** | The combination gate's `leaf-stem` measure (single-reaches) declares: `leafAngle` 70 → **0.544 mm** (3/6/12 mm stems), 85 → **0.000**; under relief, 70 × `textureHeight` 0.4 → **0.213 mm**, 0.8–1.5 → a crossing; `leafArch` −90 × 60° → 0.000 (a product); `leafSizeTaper` ±0.75 × 60° → 0.311. The ruled 35° default reads 4.019 mm (leaves doc). 30 cells over five pairs, all under the 1.00 mm `MIN_FEATURE_MM` bar. Nothing clamps `leafAngle` (range −60..90). |
| the ~5× rise in self-intersecting pairs flagged during texture work | **CAN'T TELL** | No recorded "5×" in any texture doc, note or xfail entry. Candidates: T3's `cup 1.2 × curl 180` at PEBBLE 0.4 → 1.5 (147 → 1,588 pairs, ≈10.8×, reported with renders, not a row); T5 CELLULAR on the hemisphere (352 / 0.3349, "not T5's"); variance spacing's CROSS-shell census 992 → 4,509 (4.5×, at 8 petals — spacing, not texture). Which one is meant is the brief author's to say. |
| **#231** the export refusal pays a full build first | **LIVE** | Issue open. The `#exportStl` handler (`bloom.js:4630`) calls `buildGeometry({ exportMode: true })` and only then compares `acc.triangleCount` with `EXPORT_TRI_BUDGET`. |
| ALL FORM MAX I1 xfail at 1.4799 mm | **ENTRY FIXED** (`31b89e7`, #424) — **CAUSE LIVE** | `I1_XFAIL` is empty. The row reads 1.5012 mm since the fold limit. The comment above the map says the builder's bar estimator (`infillWidthMm` on the metric field) and I1's in-sheet Chebyshev width still disagree, "unmoved in kind". |
| infill density non-monotonic at 24 vs 32 | **LIVE in kind; not at 24 vs 32** | Measured here, EXPORT, shipping petal, ruled defaults (relax 5, law 0.30, stretch 1.65). Achieved holes at density 8 / 12 / 16 / 20 / 24 / 28 / 32 / 36 / 40: **8 / 12 / 17 / 20 / 21 / 22 / 24 / 24 / 22**. Solid cells 0/0/0/0/4/6/7/10/14; `densityCap` reads 32. Triangles also fall 20 → 24 → 28 (108,928 / 108,608 / 106,400). |
| umbel junction INTERIM (#472) | **LIVE, as ruled** | #472 merged Nov 1. The junction is still the stem node's spindle (`umbelSwellRadiusMm`, "PARKED at that width, Eva's Oct 28 ruling (3)"). No branching/fork session has merged; `docs/bloom-hydrangea-discovery.md` and `docs/bloom-mophead-outcome.md` are the only related docs. |
| lobed leaf second neck (S5c, held) | **LIVE, held** | `docs/bloom-leaf-tip-neck-outcome.md` §5 item 2: the mum's 0.702 sinus (67.1 %) is kept; "Eva's to rule whether a second, non-contiguous neck should go too." No code change since. |

### 4b. Other markers in bloom code and docs not on that list

This is the sweep for `TODO`, `FIXME`, "unruled", "without a ruling", "open question", "Eva's
call / to rule / question", "for Eva's ruling" and "pending".
- **Code:** `bloom.js` 12 hits, `bloom-geometry.js` 44, `bloom-registry.js` 23.
  `bloom-file.js`, `bloom-curve.js`, `bloom-grid-gltf.js`, `bloom.html` and `bloom.css` have none.
- **No literal TODO or FIXME anywhere in bloom code.**
- **Docs:** 53 `docs/bloom-*.md` files carry at least one such marker.

Most of the hits are *told* or *not built* read-out strings, or decisions recorded as made
without a ruling. The ones that are open questions, or that disagree with a recorded ruling:

**Open, and Eva's:**
1. **The layer ring's range, 0.10–2.00**: "PROPOSED, FOR EVA'S RULING" (`bloom-geometry.js:1931`,
   `bloom-registry.js:3898`). CLAUDE.md agrees it is still proposed.
2. **`FOLD_CLAMP_MARGIN` 1.25**: "the value is Eva's to rule" (`bloom-geometry.js:4631`).
3. **BONE's look constants**: "PROVISIONAL, every one Eva's to rule" (`bloom-geometry.js:13988`).
   This includes `BONE_RATIO_RANGE` (PROVISIONAL) and the export cap's final value (§5).
4. **Three print floors coexist**: `MIN_FEATURE_MM` 1.0, `SHEET_THICKNESS_MM` 1.2 and
   `STEM_MIN_WALL_MM` 1.5 ("AN OPEN QUESTION FOR THE COUPON PRINT", `bloom-geometry.js:18589`).
5. **Whether a raceme's floret node swells the rachis** (#296 §3; `bloom-registry.js:965`,
   `bloom-geometry.js:18982`).
6. **The sphere bare corner's band is visible from above** ("FLAGGED FOR EVA RATHER THAN
   ABSORBED", `bloom-geometry.js:19505`).
7. **The wall square to a leaning stem axis**: 1.4652 mm at kink 1 ("reported for Eva … #299 §2",
   `bloom-geometry.js:19713`; node-swelling-tight §9 item 3).
8. **The bend peaking below the joint** (node-swelling-tight §9 item 2, "Eva's question").
9. **A leaflet root on a thinner stalk** ("open for Eva", root-support §3, `bloom-geometry.js:24423`).
10. **The lobed NO FIT trade** (lobe count / width / told, `bloom-geometry.js:23208`), and S5's
    broad-sinus fillet closing an opening under 1 mm unannounced (tip-neck doc, finding 10).
11. **Drawing the sepal angle limit against the tube ring itself** ("parked for Eva",
    `bloom-geometry.js:28227`).
12. **The mophead's held-slider cost**: the `umbelFlorets: 2` drag-light extension, "Proposed, NOT
    built (Eva's to rule)" (mophead §12b). RIBS shipped §4 says the mophead's 24.6 s RIBS build
    is "the same open question". The Oct 27 page profile measured the page side; no ruling on
    the extension is recorded.
13. **The umbel's two converging pedicels overlapping above the flat top** ("Eva's to rule: a top
    raised to cover…", umbel-hubs §7). This is parked with the junction.
14. **Re-reading the per-whorl petal counts from full photos**: "Not ruled — left open"
    (photo-to-bloom §20.8).
15. **RIBS: the hub top under the feet stays smooth** (the one visible difference from the lab),
    named in CLAUDE.md as "Eva's question".
16. **The stamen's anther proportions**: "two constants for Eva's eye on the sheet"
    (`bloom-geometry.js:267`). This is long-standing.

**Comments that still say PROPOSED where CLAUDE.md records a ruling.** These are wording drift,
not open questions:
- `LAYER_PETAL_COUNT_RANGE` 3–40 reads "PROPOSED for Eva's ruling" at `bloom-geometry.js:1963`
  and `bloom-registry.js:3915`. CLAUDE.md: "The range 3–40 is RULED (Nov 8)".
- The lobed-leaf mum defaults read "PROPOSED from the sheet, Eva's to rule" at
  `bloom-geometry.js:22686`. CLAUDE.md: "S4b's four defaults are RULED" (Oct 9).
- `bloom-registry.js:4772` says compound "NONE OF THE DEFAULTS IS RULED … rod sizing is an open
  question for Eva". CLAUDE.md records the rose defaults RULED (Oct 8), the petiole ruled
  (thicker, the area rule) and the rachis taper ruled (S3c).

### 4c. Open issues and PRs touching bloom

- **Open issues:** #523, #499, #285 and #231 (all above), plus #108 and #106 (Aug 28–29, the
  centre's attachment and petal-to-base continuity gate coverage). The two old ones were not
  re-checked here.
- **Open PRs:** none touch bloom (#593, #521, #230, #111 — the last is the FLOWER's bloomBase
  branch).

### 4d. Branches with bloom work that never merged

From `git ls-remote --heads origin` (29 heads) and the `compare` API. **Nothing was deleted.**
"Safe to delete" means *by content*: whether `main` already holds the work or the branch was
never meant to merge. The deletion itself is Eva's.

| branch | tip, date | what it was | on `main`? | safe to delete |
|---|---|---|---|---|
| `claude/admiring-goldberg-3hmq0v` | `7a13adc`, 2026-09-10 | session 38's root-blend discovery doc (1 commit, no PR) | Superseded. `main`'s `docs/bloom-session-38-outcome.md` is the later 806-line version; this one is 276 lines. | yes, by content |
| `claude/awesome-shannon-sa9d7s-backup` | `6f95235`, 2026-09-22 | backup of the edge-profile session (16 commits, no PR) | Shipped as #278 (squash). | yes, by content |
| `claude/f7-light-preview-throwaway` | `18c3bc9`, 2026-10-12 | F7's A/B/C light-preview prototype, "never merge" (#399 closed) | F7 shipped separately (`DRAG_LIGHT_OVERRIDE`, D family). | yes, it was a throwaway |
| `claude/fan-placement-discovery-0ubyt8` | `026f583`, 2026-09-02 | FAN placement, Z7, the fan sheet (#130 closed, not merged) | Superseded. The FAN, Z7 and `tools/shot-bloom-fan.mjs` are on `main` from a later PR. | yes, by content |
| `claude/view-presets-fan-snap-awikrc` | `49ad2c8`, 2026-09-02 | the VIEW box presets (#135 closed) | Superseded. `bloom-view-presets.js` on `main` is a later 58-line version (55 on the branch). | yes, by content |
| `claude/state-of-play-oct-5` | `b5ca07c`, 2026-10-05 | the Oct 5 snapshot doc | **Merged in content**: the file is byte-identical to `main`'s `docs/bloom-state-of-play-oct-5.md`. | yes |
| `claude/deploy-preview-snapshot` | `544f2ee`, 2026-09-21 | a no-op doc keeping a standing deploy preview of `main` (#230 **open**) | No bloom code. | Eva's call (it is a live PR) |

The rest of the 29 heads are not bloom (flower, print, scene, knitting, dyeing, hand, gauge
reader, yarn) or hold merged work.

---

## 5. Unvalidated physical assumptions

**The coupon.**
- `tools/bloom-print-coupon.mjs` (BPC1) exists. It was added by #369 and last touched by #392
  (`e008938`, 2026-10-09).
- Run here, its self-check passes: per-shell directed census, float32-welded whole mesh, four
  declared cavities inward, degeneracy, bores clear, layout clearance. It writes 1,288,684 bytes.
- **Its results template in `docs/bloom-print-coupon.md` is still empty, and no doc records a
  print.** Every row below is therefore UNVALIDATED.
- The coupon was designed before the root-taper law (Oct 21), every texture (Oct 22–Nov 10), the
  BONE pores, the 2.0 M cap (Nov 2), and the umbel boss and swelling.

"Covered" means a coupon ladder straddles the value (rows W, G/H, Z, N, P, L, T in
`docs/bloom-print-coupon.md`).

| assumption | value | where | what depends on it | coupon row |
|---|---|---|---|---|
| minimum feature / printable gap | `MIN_FEATURE_MM` 1.0 | `bloom-geometry.js:30` | export floors on every sheet and rod; V5 / ST9 / combination-gate bar; `STEM_PETAL_CLEARANCE_MM`; leaf tooth relief floor; lobed round-bottom disc; infill wall; rim floor; stem-cut land | W, G/H, Z, P, N — **covered** |
| default sheet | `SHEET_THICKNESS_MM` 1.2 | `:51` | every petal; the hub plate; rod diameter (`partRadius = t/2`) | W, P — covered |
| stem wall | `STEM_MIN_WALL_MM` 1.5 | `:18611` | the bore law; the tip plug and root band lengths; the florist's cut plug | W, T tubes — covered |
| foot width floor | `FOOT_MIN_WIDTH_MM` 1.6 | `:63` | every ring's foot on a dense head | N has a 1.6 mm end face; **a foot (a sheet into a hub) is not built** — partial |
| tip / nib faces | `TIP_HALF_MM` 0.8, `APEX_HALF_MM` 0.2, `APEX_END_HALF_MM` 0.05 | `:4493`, `:4622` | the nib (an authored exception below the floor) | N — covered |
| stem-cut land | `NOZZLE_MM` 0.4 (×2 = 0.8) | `:18664` | `STEM_CUT_LAND_MIN_MM = max(1.0, 0.8)` | W, P carry 0.8 — covered. NB a "nozzle" term on an SLS print |
| rim bead / taper | `RIM_BEAD_RADIUS_MM` 0.5, `RIM_TAPER_MM` 3.0, `RIM_FLOOR_MM` 1.0 | `:11642–11644` | every petal, sepal and leaf margin; every infill hole rim; the cutter of ruling 1 (PA12 ~0.35–0.4 mm resolvable detail) | **NOT COVERED** — no bead or taper is on the coupon |
| infill hole bar | `INFILL_HOLE_MM` 1.5 | `:12852` | which cells are cut; the achieved count | **NOT COVERED** — no through-hole ladder (G/H are slots, not holes in a sheet) |
| infill corner fillet | `INFILL_FILLET_MM` 0.8 | `:12901` | every hole corner (absolute, by ruling) | **NOT COVERED** |
| root cantilever law | `ROOT_TAPER_REF_MM` 35 (the shipping 35 mm on 1.2 mm petal as the stress reference) | `:7557` | petal / sepal / leaf root thickness past 35 mm; seam clearance; hub plate; fold-limit margin | **NOT COVERED** — the coupon "deliberately does not test long cantilevers" |
| rod slenderness | no bar; L/d reported "UNMEASURED — no coupon has been printed" (filament 100 at 120 mm; leaf petiole 100) | `bloom.js:3637`, `:3903` | stamens, style, braid, petioles, pedicels | P pins are 8 mm tall, so this is a diameter test only — **slenderness NOT COVERED** |
| tip waist floor | `TIP_MIN_RADIUS_MM` 0.5 | `:1100` | anther and stigma pinch clamp | N / P bracket 1.0 mm features — **partial** (no tip shape) |
| texture height floor | `TEXTURE_HEIGHT_RANGE` [0.4, 2.5] (Eva's Q13, UNVALIDATED); `RIB_HEIGHT_RANGE` [0.3, 2.5] | `:13025`, `:14164` | BONE / PEBBLE / CELLULAR relief; RIBS | **NOT COVERED** — no relief on the coupon |
| powder removal from pores | BONE v2 pores 0.5–1.0 mm (`BONE_PORE_RANGE`), 4.2–4.8× deep at H 2.5; `BONE2_NEST_MIN_MM` 0.25 "UNVALIDATED; SLS resolves ~0.35–0.4" | `:14024`, `:14488` | BONE's look; the help text's warning | T rows test sealed bores, not blind pits — **NOT COVERED** |
| texture fade | `TEXTURE_FADE_PEAK_SLOPE` 15/8 (a 45° ramp) | `:13289` | where relief meets feet and contacts | not a print value — n/a |
| the export cap | `EXPORT_TRI_CAP` 2,000,000 (~100 MB, PreForm; PROVISIONAL) | `:4965` | texture edge coarsening; the umbel/mophead clamps; refusals | not a print property; **its validator is `tools/bloom-preform-ladder.mjs`, and no ladder result is recorded** |
| crowding flag | `CROWDED_DMAX` 11 | `tools/bloom-crowding.mjs:175` | a FLAG only, never a gate | not a print value — n/a |
| solid / powder density | 1.01 / 0.45 g/cm³ | coupon doc only | mass figures | T tubes weigh them |

**Not covered by the coupon at all:**
- the rim bead and taper;
- the infill hole bar and fillet;
- the root cantilever law;
- rod slenderness;
- every texture height and pore;
- the export cap.

These are the assumptions added after BPC1 was designed (Oct 9), plus slenderness and the
cantilever, which the coupon declares out of scope.

---

## 6. What this snapshot cannot tell you

- **Whether any assertion family passes today.** Only the census ran (§3a). The CI gates last
  ran on `26ea97e`, which is this bloom tree, so their green stands for it. No gate was re-run
  here.
- **Which merge moved `ALL MAX` by −80 pairs.** It happened between `905c196` and `26ea97e`
  (§3c) and was not bisected.
- **Why `INFILL: x 40 x 3` and `UMBEL: SIZE CORNER` read below CLAUDE.md's figures** (§2c).
- **The whole matrix's heaviest exporting row.** Only five corners were built.
- **Anything in Eva's rulings or backlog that lives outside this repository.**
