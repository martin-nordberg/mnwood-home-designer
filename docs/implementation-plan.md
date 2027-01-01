# Emmenwood Home Designer: Implementation Plan

| | |
|---|---|
| **Status** | Draft v0.7: Phases 0, 1 and 2 are done. Phases 3 and 4 are built, and wait for your checks: the kitchen, the colonial, and the combined round for Phase 4 |
| **Implements** | `docs/requirements.md` v0.6, following `docs/design.md` |
| **Last updated** | 2027-01-01 |

## 1. Approach

- **Phases** follow §23 of the requirements. **v1 = the end of Phase 4**, when every Must is delivered.
- **Something usable at every step.** Each milestone ends with a feature you can try in the running app.
- **Riskiest first.** Phase 0 must prove the roof solver before anything depends on it.
- **Sizes are relative**: **S** is small, **M** is about three times that, and **L** is about three times an M and gets split when it starts. I haven't turned them into days. Emmenwood Designer's plan did (S = up to a day), but that project went from its first commit to v1.0.0 in under a day, so its scale doesn't fit how this work is done. What will mostly set the pace is **your time** for the hands-on checks and design choices.
- **You are needed** where a task is marked ✋: pen feel, printing, sign-ins, and judging whether a house looks right.

### 1.1 Reference homes as acceptance tests

| Phase | Homes drawn from start to finish, then kept as test files |
|---|---|
| 1 | Ground-floor plan of the ranch (plan only) |
| 2 | One-room cabin, two-story house |
| 3 | Three-bedroom ranch, with kitchen and colors |
| 4 | Modern farmhouse, large colonial, homestead |

### 1.2 Done means

- [ ] The layering rules hold (design §1), and `mise run check` passes.
- [ ] Tests cover the new behavior, including undo.
- [ ] It works with the pen alone, in both themes, with tooltips.
- [ ] New file fields have a schema entry, and from the end of Phase 1 a migration and sample file.
- [ ] The benchmark design stays within the budgets of design §16.
- [ ] The design document is corrected wherever the work departed from it.

### 1.3 Conventions

Small commits straight to `main` [DEV-05]. Tags `phase-0` to `phase-4`, then `v1.0.0`. The Mise tasks are the same as Emmenwood Designer's. Deploy whenever a milestone is usable.

---

## 2. Phase 0: Foundation

**Goal:** the copied shell runs under its own name, and the hard geometry is proven.

| # | Task | Reqs | Size |
|---|---|---|---|
| 0.1 | **Scaffold**: copy configuration, scripts and CI from Emmenwood Designer; rename; Apache-2.0 check of dependencies | ARCH-02, DEV-01, DEV-02, DEV-04 | S |
| 0.2 | **Deploy** a placeholder PWA to `home-designer.emmenwood.com`, with headers, offline start and update prompt. ✋ *Needs your Cloudflare login* | ARCH-01, ARCH-06, NFR-04 | S |
| 0.3 | **Roof solver**: the sweep of design §8.2, with its hard cases, checks and property tests. A test page shows roofs over L, T, U and irregular outlines, with sliders for pitch and edge type | ROOF-01, ROOF-02, ROOF-05, NFR-06 | L |
| 0.4 | **Roofs together**: layers and rooms under them; a wing, a dormer and a porch against a taller wall; walls trimmed to the underside | ROOF-03, ROOF-04, ARCH-04 | M |
| 0.5 | **Wall graph**: segments, rooms, mitered outlines at any angle, rooms within rooms; property tests on random layouts | WALL-02, WALL-05, WALL-09 | M |
| 0.6 | **Model**: types, schema, IDs, empty design with site, building, levels and variants; store copied and made variant-aware | ARCH-05, FILE-02, FILE-08, SITE-01, LEVEL-01, UNIT-04, NFR-03 | M |
| 0.7 | **Units**: feet and inches display and entry, default unit per field kind; measurement control copied | UNIT-01, UNIT-02, UNIT-03, UNIT-06 | M |
| 0.8 | **Shell**: menus, toolbar, tree, properties, drawer and status bar copied, with colors renamed by purpose and **both themes** | ARCH-07, UI-01, UI-02, UI-06 | L |
| 0.9 | **Viewports and input**: renderer, layouts, view cube, navigation, pen handling, pie menus and pressure copied. ✋ *Check on the Intuos* | ARCH-03, VIEW-04, INPUT-01, INPUT-02, INPUT-03, INPUT-04 | M |
| 0.10 | **Files**: open, save, windows, recent files, autosave and recovery copied for `.mnhd` | FILE-01, FILE-03, FILE-04 | M |
| 0.11 | **Plan drawing trial**: benchmark-sized SVG plan; measure panning and one-wall updates | VIEW-01, NFR-01, NFR-02 | S |
| 0.12 | **Printing trial**: a test page at Tabloid and 24″ × 36″ through both print-to-PDF choices. ✋ *Needs your Windows machine* | OUT-06 | S |
| 0.13 | **Decision records**: roofs, wall graph, plan as drawing, surface slots, file format | DEV-03 | S |

**Exit criteria**

- Every roof type in the requirements is solved correctly over at least 20 drawn outlines, plus thousands of random ones, with no failed checks except where flagged as impossible.
- A main roof with a wing, a dormer and a porch joins without gaps, inside and out. ✋ *You look at it and agree.*
- The plan trial pans at 60 fps at benchmark size.
- The app installs, and opens and saves a `.mnhd` file.

**If the roof solver fails**: first fall back to solving each *convex* piece of an outline and joining the pieces with the method of 0.4. That covers most houses but looks poorer on very irregular hips. We'd then review ROOF-02 together before Phase 1.

---

## 3. Phase 1: Floor plan

**Goal:** draw a one-story home quickly, print it, and glance at it in 3-D.

| # | Task | Reqs | Size |
|---|---|---|---|
| 1A.1 | Plan viewport: walls, rooms, names and areas; picking and hover; blueprint and white styles; opens as one large plan | VIEW-01, UI-08, UI-09, DP-01 | L |
| 1A.2 | Snapping: nodes, walls, alignment, angles, grid; Shift to switch off; pen pressure | WALL-06, UNIT-05 | M |
| 1B.1 | Wall tool: click or drag, live lengths, typed length and angle, face or center, wall kinds | WALL-01, WALL-03, WALL-14 | M |
| 1B.2 | Room tool: rectangle to four walls, reusing existing ones | WALL-01, DP-02 | M |
| 1B.2a | Regular shapes with 6 or 8 sides in the room tool; a test that a hip roof over each comes to one point | WALL-15 | S |
| 1B.3 | Tidy nodes and match rooms after each change; split and merge | WALL-13, DP-03 | M |
| 1B.4 | Move walls with neighbors, tees and openings; typed room sizes; Ctrl for one wall | WALL-04, WALL-11 | L |
| 1B.5 | Dividers, also as a room tool option; half walls and railings; glazed walls | WALL-07, WALL-08, WALL-12 | M |
| 1C.1 | Doors, windows and cased openings: place, slide, flip, resize; plan symbols | OPEN-01, OPEN-02, OPEN-03, OPEN-04 | L |
| 1C.2 | Common sizes and default values (requirements §22) as data; room names and uses | DP-05, DP-06, DP-07 | S |
| 1D.1 | Room labels, overall dimensions, areas; move, delete, restore, show or hide | DIM-01, DIM-02, DIM-05 | M |
| 1D.2 | Type into a dimension to change the design; optional full strings | DIM-03, DIM-06 | M |
| 1D.3 | Manual dimensions, notes, measuring | DIM-04 | M |
| 1E.1 | Copy, mirror, duplicate items and rooms; clipboard between windows | FILE-05, FILE-10 | M |
| 1E.2 | Trace over an image: insert, scale by a known distance, dim, lock | FILE-07 | M |
| 1E.3 | Size rectangles with common furniture sizes | FIX-07 | S |
| 1F.1 | 3-D in the clean look: wall solids, floors, simple openings; scene sync with surface slots | VIEW-04, VIEW-08 | L |
| 1F.2 | Tree and properties for walls, rooms and openings; level and variant selector | UI-03, UI-04, UI-05 | M |
| 1G.1 | Print and PNG of plans, to scale or fitted | OUT-01, OUT-02, OUT-06 | M |
| 1G.2 | Tooltips, shortcut and pen reference | UI-07, DP-04 | S |

**Exit criteria**

- The ranch's floor plan is drawn from start to finish with the pen, in both themes, and printed to scale. ✋ *`tests/homes/ranch.test.ts` draws it with the same tools, without a pen or a printer.*
- ✋ **You draw a plan of your own**, and we change what felt slow before going on. The wall and room tools are the heart of the program.
- Tag `phase-1`. From here on, saved files keep opening (R-12).

---

## 4. Phase 2: Whole house

**Goal:** several floors under a real roof, seen from outside and walked through.

| # | Task | Reqs | Size |
|---|---|---|---|
| 2A.1 | Levels: add, copy, reorder, underlay, show and hide; new level from the walls below | LEVEL-01, LEVEL-02, LEVEL-03, LEVEL-04 | M |
| 2A.2 | Matching outer walls move together across levels | LEVEL-09 | M |
| 2A.3 | Ceiling height and shape per room; floor offset; open to below with railings, tested on a loft and on a gallery in the middle of a room | LEVEL-05, LEVEL-06, LEVEL-07, LEVEL-10 | L |
| 2B.1 | Stairs: three shapes, stairwells, plan symbols, stacked basement stairs | STAIR-01, STAIR-02, STAIR-06 | L |
| 2B.2 | Railings, newels, balusters; exterior steps | STAIR-03, STAIR-05 | M |
| 2C.1 | Roof tool: automatic roof, plan display, choosing edges, properties | ROOF-01, ROOF-02 | L |
| 2C.2 | Several roofs, level eaves, gambrel, mansard, glass | ROOF-03, ROOF-05 | M |
| 2C.3 | Roofs adapt when walls change, with lost settings flagged | ROOF-07 | M |
| 2C.4 | Dormers with windows; chimneys | ROOF-04, ROOF-05 | L |
| 2C.5 | Attic: sloped ceilings, knee walls, usable area | LEVEL-08 | M |
| 2D.1 | Detailed doors and windows in all listed styles, arched tops, sidelights, transoms | OPEN-05, OPEN-06 | L |
| 2D.2 | Bay windows | OPEN-08 | M |
| 2E.1 | Exterior elevations with editing; dollhouse view | VIEW-02, VIEW-05, VIEW-11 | M |
| 2E.2 | Elevations as line drawings, on paper; measure speed on a large house | OUT-01 | M |
| 2E.3 | Saved views and section plane | VIEW-09 | M |
| 2F.1 | Walk grid and routes | FLOW-01 | M |
| 2F.2 | Walk-through: click to go, keys, stairs, opening doors, corner plan. ✋ *Pen feel* | VIEW-06, VIEW-12 | L |
| 2F.3 | Human figure for scale | FIX-08 | S |

**Exit criteria**

- The **cabin** and the **two-story house** are complete outside, walkable inside, and kept as test files. *`tests/homes/cabin.test.ts` and `tests/homes/twoStory.test.ts` draw them, build every solid, and walk from the lawn into the rooms.*
- Changing the two-story house's width keeps its upper floor, stairs and customized roof intact. *Tested 4 ft wider and 3 ft narrower.*
- Tag `phase-2`, and deploy.

---

## 5. Phase 3: Interiors

**Goal:** color, trim, kitchens and baths.

| # | Task | Reqs | Size |
|---|---|---|---|
| 3A.1 | Paint tool in 3-D and elevations; rooms, accents, trim; Sherwin-Williams and own palettes | COLOR-01, COLOR-02, COLOR-03, COLOR-04, COLOR-05, COLOR-08 | L |
| 3A.2 | Roles and color schemes, with preview | COLOR-09, COLOR-10 | M |
| 3A.3 | Floor, ceiling, cabinet and counter finishes | COLOR-06, COLOR-07 | M |
| 3B.1 | Trim profiles and sweeps with miters and breaks; per home and per room | TRIM-01, TRIM-02 | L |
| 3B.2 | Wall treatments | TRIM-04 | M |
| 3B.3 | Coffers, trays and beams | TRIM-05 | M |
| 3C.1 | Cabinet runs: fill, divide, corners, counters | FIX-01, FIX-12 | L |
| 3C.2 | Cabinet fronts, five door styles, inset and overlay, crown | FIX-02 | M |
| 3C.3 | Custom cabinets: free fronts, angled and sloped shapes, saving for reuse | FIX-13 | L |
| 3C.4 | Bookcases, window seats, closets, islands, fireplaces | FIX-09 | M |
| 3D.1 | Bath and kitchen fixtures, appliances, equipment, with symbols and shapes | FIX-03, FIX-04, FIX-05, FIX-06 | L |
| 3D.2 | Interior elevations with editing, on screen and on paper | VIEW-03, VIEW-11 | M |
| 3E.1 | Suites: assigning, tinting, areas and hints | SUITE-01, SUITE-02, SUITE-03, SUITE-04 | M |
| 3E.2 | Hints framework and the hints that need no routes | HINT-01, HINT-02 | M |
| 3E.3 | Kitchen triangle; room and color list | FLOW-08, OUT-03 | S |

**Exit criteria**

- The **ranch** is finished inside, with a complete kitchen, two baths and two color schemes, and kept as a test file.
- ✋ **You design a kitchen**, including one odd-shaped custom cabinet, and we adjust the run tool.
- Tag `phase-3`, and deploy.

---

## 6. Phase 4: Site and finish

**Goal:** a complete place with character, and v1.

| # | Task | Reqs | Size |
|---|---|---|---|
| 4A.1 | Site plan: several buildings, moving and rotating, editing a rotated building | SITE-01, SITE-02, SITE-03 | M |
| 4A.2 | Ground heights, foundations, walk-out basements | SITE-08 | L |
| 4A.3 | Paving and paths, landscaping, fences, north arrow, lot outline | SITE-04, SITE-05, SITE-06 | M |
| 4A.4 | Decks, porches and balconies, with posts, railings, steps and roofs | SITE-07 | L |
| 4B.1 | Siding and roofing finishes; computed patterns | ROOF-06 | M |
| 4B.2 | Exterior trim: corner boards, frieze, eaves, shutters, columns, entry surround | TRIM-06 | L |
| 4B.3 | Style presets: Modern farmhouse, French country, Craftsman, Colonial, plain. ✋ *Your eye for proportion* | TRIM-03 | M |
| 4C.1 | Shaded look: sun, shadows, time and season; eye-level and bird's-eye pictures | VIEW-08, VIEW-07, VIEW-10 | L |
| 4C.2 | Sketch look *(first to slip if needed)* | VIEW-08 | M |
| 4D.1 | Routes, routines and traffic map | FLOW-02, FLOW-03, FLOW-04 | L |
| 4D.2 | Public and private rooms; hints that need routes | FLOW-06, HINT-01, SUITE-04 | M |
| 4E.1 | Variants: create, switch, duplicate, paste between | FILE-08 | M |
| 4F.1 | Shoulds, as time allows: variants side by side | FILE-11 | M |
| 4F.2 | Presentation page | OUT-05 | M |
| 4F.3 | Room graph and sightlines | FLOW-05, FLOW-07 | M |
| 4F.4 | "McMansion" hints; starter-house template | HINT-03, FILE-06 | S |
| 4G.1 | Release: benchmark, large-file and offline checks, help, full test run | NFR-01, NFR-02, NFR-03, NFR-05 | M |

**Exit criteria**

- The **farmhouse**, **colonial** and **homestead** are drawn from start to finish and kept as test files (`tests/homes/`), and as files to open (`samples/`). ✋ *You judge whether the colonial looks like a colonial.*
- Every Must is done, and each Should is done or listed as left over. *None is left over. Frames per second on a real graphics card, the feel of the pen and a printed scale can only be checked by you.*
- Tag `phase-4` and `v1.0.0`, and deploy.

---

## 7. After v1

Skylights (OPEN-07), curved walls (WALL-10), ceiling lights and fans (FIX-10), `.mnwd` pieces as built-ins (FILE-09), guided tours along a route (VIEW-13), and any Shoulds left over.

---

## 8. Order and dependencies

```mermaid
flowchart LR
  A["0.3–0.4 Roofs proven"] --> C1["2C Roofs"]
  B["0.5 Wall graph"] --> W["1B Walls and rooms"]
  W --> O["1C Openings"] --> S3["1F 3-D"]
  S3 --> L["2A Levels"] --> ST["2B Stairs"] --> F["2F Walk grid, walking"]
  L --> C1 --> E["2E Elevations"]
  S3 --> P["3A Paint"] --> T["3B Trim"] --> EX["4B Exterior and styles"]
  E --> IE["3D Interior elevations"]
  O --> K["3C Cabinets"] --> IE
  F --> FL["4D Flow"]
  C1 --> PO["4A Site and porches"] --> EX
```

- Variants are in the model from 0.6, so 4E.1 is only interface work. If you want them sooner, it can move to any point after Phase 1.
- Phases 2 and 3 are fairly independent once 2A is done. Paint and cabinets could come forward if you get impatient for them.

---

## 9. Risks

| Risk | Effect | What we do about it |
|---|---|---|
| The roof solver breaks on irregular outlines | Roofs wrong or missing; the farmhouse and colonial fail | First in Phase 0, with random tests, self-checks and the fallback in §2 |
| Drawing walls feels slow or fussy | You'd stop using it | Your own trial ends Phase 1, before more is built on it |
| Changing walls loses room names, roof settings or cabinets | Work lost quietly | One matching step after each change (design §6.3), tests by random edits, flags in the drawer, undo |
| Edits lag, as they did in Emmenwood Designer | The pen feels heavy | Item-by-item plan updates from the start; benchmark every phase |
| Traditional details look wrong | The colonial disappoints | Proportions kept as data, easy to adjust; your judgment at 4B.3 |
| Elevation drawings of large houses are slow | Long waits when printing | Measured in 2E.2; only visible pieces are drawn |
| Large paper doesn't print to PDF | No copy-center prints | Tested in 0.12; PNG at 300 dpi is the way around |
| Scope: v1 has few optional parts | v1 keeps receding | Every phase leaves a usable program; the sketch look slips first |

---

## 10. Next steps

The twelve decisions in design §0 are agreed, so nothing blocks the start.

1. **0.1**, the scaffold.
2. **0.3**, the roof solver, before copying the shell. If roofs need a different approach, it's best to know first.
3. ✋ **0.2** needs your Cloudflare login, and can happen any time after 0.1.
