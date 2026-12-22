# Draper: cloth simulation spike

**Page:** `/draper` (noindex, unlinked). **Branch:** `claude/admiring-fermi-hhnc4a`. **Started:** Dec 22, 2026.

**Goal:** prove that a cloth engine for a personal pattern-and-drape tool can (a) take numbers measured on a real fabric
and reproduce them, and (b) run at a usable speed on an iPhone Duo in Safari. A spike: feasibility and calibration, not UI.

## Backlog and status

| # | Item | Status |
|---|---|---|
| 1 | Solver: per-piece warp / weft / bias / bending / mass / friction, static-mesh collision, seams, WebGPU with a fallback | not started |
| 2 | Fabric card, `docs/fabric-card.md` | not started |
| 3 | Calibration: strip, cantilever and drape-circle tests, auto-tuner, residuals | not started |
| 4 | Mixed demo: knit seamed to woven over a cylinder, strain heat map | not started |
| 5 | Benchmark: vertex count against fps | not started |

## Bars, set before anything has run (Dec 22)

These are not to be moved to fit a result. If one is missed, the result says so.

| | Check | Bar |
|---|---|---|
| P1 | Strip under load, warp / weft / 45°, against Hooke's law for an orthotropic sheet | within 1 % |
| P2 | Cantilever overhang at 41.5° against the elastica (solved separately) | within 3 % at the working mesh |
| P3 | The same equilibrium at half and double the substeps | within 1 % |
| P4 | Cloth on a slope: sticks and slides either side of atan(μ) | within 1° |
| P5 | Seam gap under the card load | under 1 % of the mesh edge |
| P6 | Depth into the collider at rest | under 0.1 mm |
| C1 | Calibrated stretch, warp and weft, against the card | within 2 % of the card value |
| C2 | Calibrated recovery | within 1 percentage point |
| C3 | Calibrated bending length, warp and weft | within 2 % of the card value |
| C4 | Calibrated drape coefficient, mean of three placements | within 2 percentage points |
| D1 | Mixed demo: knit strain against woven strain | at least 10 × |
| D2 | Mixed demo: woven piece's length change | under 2 % |
| B1 | Benchmark, on the phone | over 20 fps at a useful resolution |

**Useful resolution** means a mesh edge of 1.5 cm or finer on 1 m² of cloth, which is about 5,100 vertices.

## Design

- **Units are SI throughout.** Stiffnesses are N/m, bending is N·m, so a calibrated number can be checked against a
  textbook formula instead of only against the test it was tuned on.
- **Stretch is per triangle, not per spring.** Each triangle knows its warp and weft directions, so a pattern piece can
  have any outline, any mesh and any grainline. Three constraints per triangle: warp, weft, shear (which sets the bias).
- **One unknown per card number.** Stretch % sets warp and weft stiffness, recovery % sets the permanent set, bending
  length sets bending stiffness, and drape coefficient sets the shear stiffness, the one thing a card does not measure
  directly. Weight goes straight in.
- **WebGPU first, plain JavaScript as the fallback,** both running the same constraints in the same order, so one can be
  checked against the other.

## Log

- **Dec 22** Plan written. No solver yet.
