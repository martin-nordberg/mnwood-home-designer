# 0002. Walls: stored as runs, with rooms and joints worked out

- **Status:** Accepted
- **Date:** 2026-12-28
- **Requirements:** WALL-01, WALL-02, WALL-05, WALL-09, WALL-11, WALL-13
- **Design:** [design.md §7](../design.md)

## Context

The user draws walls and thinks in rooms. Storing both invites them to disagree.

## Decision

1. The file stores **whole straight walls** between nodes, and for each room only a **seed point** with its name and settings. A tee is a node that lies `on` another wall.
2. Everything else is worked out per level (`src/derive/wallGraph.ts`, `levelGraph.ts`): wall pieces, rooms, clear sizes, areas and the house's outline. Results are remembered until that level changes.
3. **Each corner is worked out once**, and shared by the room and the walls around it, so rooms and walls fit without gaps.
4. Corners under about 20° are cut square. A closed loop inside a room is a hole in it.

## Evidence

- Unit tests over drawn layouts, and random houses with walls at right angles and at any angle.
- Moving a corner in a site of 500 walls takes about 5 ms, drawing included, and changes 14 of 2,055 drawn parts.

## Consequences

- Each wall side belongs to one room or the outdoors, which settles where paint, trim and siding go.
- Where two joints lie closer together than the walls are thick, wall pieces can overlap by a few square inches inside the joint. It doesn't show, so it's accepted.
- A room whose walls no longer close loses its settings. Undo brings them back.

## Alternatives considered

- **Rooms as the stored shapes**, with walls between them: shared walls would be stored twice, and outside walls and half walls fit badly.
- **Walls split at every tee**: moving or painting one long wall would become many edits.

## To verify

- Nothing specific to a machine.
