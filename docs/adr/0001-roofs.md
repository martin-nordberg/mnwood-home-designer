# 0001. Roofs: one sweeping solver, joined by adding and subtracting

- **Status:** Accepted
- **Date:** 2026-12-28
- **Requirements:** ROOF-01 to ROOF-05, NFR-06
- **Design:** [design.md §8](../design.md)

## Context

Roofs were the plan's largest risk. Gables, hips, sheds, gambrels, mansards and mixed pitches over any outline have to come out right without the user drawing a ridge. Roofs also meet each other: wings, dormers and porches.

## Decision

1. **One solver** (`src/geometry/roofs/solve.ts`). Each edge moves inward at its own speed as height rises. At every event the outline is rebuilt from its labelled pieces, so collapses, splits, ridges and simultaneous events all take the same path through the code.
2. **Thickness is measured straight down**, the same for every slope. Hips and valleys then line up on the top and the underside. A steep roof is therefore a little thinner measured square to its surface.
3. **Sheds are planes.** When only one direction slopes, the sweep would never close, so the roof is one plane cut by its outline.
4. **A step face** closes the gap where two edges in one straight line slope differently.
5. **Joining** (`join.ts`): all roof layers added together, minus the rooms under them, minus the levels above. Valleys, dormer openings and porch roofs ending at a wall need no special case.
6. **Every result is checked**: the faces cover the outline exactly once, corners lie on their planes, and no face points down. A roof that fails is drawn as a flat lid and flagged.

## Evidence

| Check | Result |
|---|---|
| Random outlines, pitches and gables (`scripts/fuzz-roofs.ts`) | About 384,000 roofs, no failed checks |
| Every roof style over 24 drawn outlines | All pass |
| House with a wing, a dormer and a porch | Joins, with nothing left inside the rooms (under 0.01 in³) |
| Joining that house in Chrome | 58 ms, against a limit of 100 ms |

## Consequences

- An area whose remaining edges all go straight up can't close. It's flagged, with the edge that needs a slope.
- Rooms are cleared down to the foot of the walls, not to the attic floor. Otherwise a crossing roof's overhang would hang in the rooms below.

## Alternatives considered

- **Roof types as templates** (a gable box, a hip box): simple, but they fail on L-shaped and irregular houses.
- **A library for straight skeletons**: none we found covers different speeds, edges that start higher and breaks in pitch together.

## To verify

- The user looks at `?trial=roofs` and `?trial=house` and agrees with the joints.
