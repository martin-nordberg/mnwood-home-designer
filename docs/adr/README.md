# Architecture decision records

Each record captures one significant choice: its context, the decision, the evidence behind it and what follows from it [DEV-03]. A record is never rewritten after it's accepted. A later record **supersedes** it and links back.

| # | Title | Status |
|---|---|---|
| [0001](0001-roofs.md) | Roofs: one sweeping solver, joined by adding and subtracting | Accepted |
| [0002](0002-wall-graph.md) | Walls: stored as runs, with rooms and joints worked out | Accepted |
| [0003](0003-plan-as-a-drawing.md) | The plan is an SVG drawing, on screen and on paper | Accepted |
| [0004](0004-surface-slots.md) | Colors through surface slots | Proposed: not tried yet |
| [0005](0005-file-format.md) | Files: versioned JSON, compressed when large | Accepted |

Choices taken over from Emmenwood Designer unchanged (manifold-3d, one canvas for all 3-D views, an immutable model with patches for undo) are recorded [there](https://github.com/martin-nordberg/mnwood-designer/tree/main/docs/adr).

Measurements come from Linux on an Intel Core i7-7700 with HD Graphics 630, in headless Chrome. What still needs the user's Windows machine and tablet is listed in each record under **To verify**.

## Template

```markdown
# NNNN. Title

- **Status:** Proposed | Accepted | Superseded by NNNN
- **Date:** YYYY-MM-DD
- **Requirements:** IDs

## Context
## Decision
## Evidence
## Consequences
## Alternatives considered
## To verify
```
