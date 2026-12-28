# 0003. The plan is an SVG drawing, on screen and on paper

- **Status:** Accepted
- **Date:** 2026-12-28
- **Requirements:** VIEW-01, UI-09, OUT-01, OUT-06, NFR-01, NFR-02
- **Design:** [design.md §10.2, §13.3](../design.md)

## Context

A plan has door swings, cut walls and stair arrows, so it isn't a top view of the 3-D model (R-9). The question was whether SVG is fast enough for a full-size site, and whether the same drawing prints to scale on large paper.

## Decision

1. `src/plan/primitives.ts` turns a level into a flat list of paths and texts, in inches. Screen and paper draw the same list with different styles.
2. A primitive that didn't change **keeps its old object** after an edit, so SVG redraws only what did change.
3. Panning and zooming change **one transform**. Line widths and text sizes stay constant on screen.
4. Printing puts pages sized in inches into the window with CSS `@page`, and opens the browser's dialog. The app writes no PDFs itself.

## Evidence

`?trial=plan`: 5 buildings, 100 rooms, 500 walls and 1,000 openings, cabinets and fixtures, in 2,055 parts at 1920 × 1080. On the GPU, five runs of three seconds each:

| Action | Frames a second | Late frames per run | Worst frame |
|---|---|---|---|
| Panning | 58 to 60 | 0 to 7 of about 180 | 33 ms |
| Zooming | 57 to 59 | 2 to 4 | 67 ms |
| Moving a corner every frame | 59 to 60 | 0 to 2 | 50 ms |

Moving a corner takes about 5 ms of work, against 100 ms allowed.

`?trial=print`: Letter, Tabloid, 18″ × 24″ and 24″ × 36″ pages, one of each in a single PDF. Every page has its exact size, and a 1″ square measures 1″ on the 24″ × 36″ page. This was Chrome's own PDF output on Linux, without its print dialog.

## Consequences

- Panning meets the goal of 60 frames a second, apart from an occasional late frame. If real plans turn out heavier, leaving out names and fixtures that are too small to read comes first.
- Picking is worked out from the model, so that the pen's tolerance is ours to choose. It comes with the plan viewport in Phase 1.

## Alternatives considered

- **WebGL lines and text**: faster still, but crisp text and printing would need a second implementation.
- **Canvas 2D**: redraws everything on each pan, and prints as pixels.

## To verify

- On Windows, print the 24″ × 36″ and Tabloid pages with Chrome's "Save as PDF" and with Microsoft Print to PDF. The result decides which one Help recommends.
