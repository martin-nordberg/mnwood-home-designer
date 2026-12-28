# 0004. Colors through surface slots

- **Status:** Accepted
- **Date:** 2026-12-28
- **Requirements:** COLOR-05, COLOR-08, COLOR-09, VIEW-08
- **Design:** [design.md §10.3](../design.md)

## Context

Trying out colors should be immediate, and a whole color scheme switches at once. One wall has different paint on each side, and siding outside. Splitting the geometry by material would mean rebuilding it for every change of color.

## Decision

1. Every vertex carries the number of a **surface slot**, such as "north wall, kitchen side".
2. A small table in a texture gives each slot its color and pattern. Painting changes one entry, and switching a scheme rewrites the table. No geometry is rebuilt.
3. The number comes from the kernel's **tags**: each solid is tagged before cutting, and the tags survive cuts and joins. What a cutter leaves behind is the cutter's surface, such as the inside of a window's hole. The two sides of a wall are told apart by where they lie.
4. Pieces that look the same share one mesh, so a vertex holds a number **within its piece** (0 to 3). Each piece has its own run of four entries in the table, and says where that starts as it's drawn.
5. The table also says whether a piece is selected or pointed at.

## Evidence

- Emmenwood Designer relies on tags through all its cuts (its ADR 0001), and its kernel interface is used here unchanged.
- The two sides of every wall piece are already known (ADR 0002).
- Built with the first 3-D walls (`src/render/surfaces.ts`), and measured at the size of NFR-02: 5 buildings, 100 rooms, 500 walls and 245 openings, as 1,190 pieces (`?trial=solids`). Medians of 15:

| | ms |
|---|---|
| Everything, the first time | 371 |
| One corner moved, until it's drawn | 97 |
| Giving the drawing orders for a frame | 5.4 |
| A whole frame, drawn **in software** | 59.5 |
| The same frame, with one wall's color changed | 60.3 |
| The same frame, with all colors changed | 59.9 |

- So changing one color, or all of them, costs under 1 ms more than drawing the frame anyway.
- Headless Chrome had no graphics card here and drew in software. The frame time says nothing about a real one.

## Consequences

- One shader has to serve all looks and patterns.
- Vertices can't be shared between slots, which adds some.

## Alternatives considered

- **One material per surface**: hundreds of draw calls, and slow scheme changes.
- **Colors stored in the vertices**: simple, but patterns don't fit, and every change rewrites geometry.

## To verify

- 60 fps while orbiting the full-size site, on the user's own computer and tablet (`?trial=solids`, the line "a frame").
- A run of four entries is enough for walls, doors, windows and floors. Cabinets may need more.
