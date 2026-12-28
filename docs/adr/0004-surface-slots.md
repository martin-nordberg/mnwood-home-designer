# 0004. Colors through surface slots

- **Status:** Proposed. **Not tried yet**: Phase 0 built no colored surfaces
- **Date:** 2026-12-28
- **Requirements:** COLOR-05, COLOR-08, COLOR-09, VIEW-08
- **Design:** [design.md §10.3](../design.md)

## Context

Trying out colors should be immediate, and a whole color scheme switches at once. One wall has different paint on each side, and siding outside. Splitting the geometry by material would mean rebuilding it for every change of color.

## Decision

1. Every vertex carries the number of a **surface slot**, such as "north wall, kitchen side".
2. A small table in a texture gives each slot its color and pattern. Painting changes one entry, and switching a scheme rewrites the table. No geometry is rebuilt.
3. The number comes from the kernel's **tags**: each solid's faces are tagged before cutting, and the tags survive cuts and joins.

## Evidence

- Emmenwood Designer relies on tags through all its cuts (its ADR 0001), and its kernel interface is used here unchanged.
- The two sides of every wall piece are already known (ADR 0002).
- The table itself hasn't been built or measured.

## Consequences

- One shader has to serve all looks and patterns.
- Vertices can't be shared between slots, which adds some.

## Alternatives considered

- **One material per surface**: hundreds of draw calls, and slow scheme changes.
- **Colors stored in the vertices**: simple, but patterns don't fit, and every change rewrites geometry.

## To verify

- Build it with the first 3-D walls (task 1F.1), and measure painting a wall and switching a scheme on the full-size site. This record is accepted or replaced then.
