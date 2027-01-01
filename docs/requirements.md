# Emmenwood Home Designer: Requirements

| | |
|---|---|
| **Status** | Draft v0.6: regular shapes in the room tool; no open questions remain |
| **Source** | `docs/concept.md`, answers to the v0.1 and v0.2 questions, the requirements of Emmenwood Designer (`mnwood-designer/docs/requirements.md`), plus common practice in home-design software |
| **Last updated** | 2026-12-28 |

## How to use this document

- Each requirement has an ID (e.g. `WALL-03`), a **priority** and a **source**:
  - Priority: **M** = Must (v1, which is the end of Phase 4; see §23), **S** = Should, **C** = Could (nice to have), **W** = Won't (for now; recorded so it isn't forgotten)
  - Source: **[C]** = stated in the concept doc, **[A]** = decided in your answers, **[E]** = carried over from Emmenwood Designer, **[D]** = suggested here. Strike or re-prioritize [D] items as you like.
- Most sections end with a **Decisions** table recording the questions asked and your answers.
- `docs/concept.md` stays unchanged as the original record. Where the two differ, **this document governs** and says "supersedes concept".

### Changes from v0.5

- The room tool can draw **regular shapes** with 6 or 8 sides, for turrets and gazebos (WALL-15). The roof trial in Phase 0 showed the need: an octagon drawn by eye isn't quite regular, and its roof faces then don't meet at one point.

### Changes from v0.4

- The room tool can draw with dividers as well as walls (WALL-01), and open to below is set on a room (LEVEL-06). Both come from decision R-4 in the design document.

### Changes from v0.3

- **Raised to Must**: copy and paste between designs, image tracing, pie menus and pen pressure, north arrow, bay windows, chimneys with gambrel, mansard and glass roofs, saved views and section plane, sunlight, public and private rooms, kitchen triangle, manual dimensions and notes, the room and color list, and the design documents.
- **Raised to Should**: room graph, sightlines and "McMansion" hints.
- To match: roof edges can have two pitches, sunlight has a latitude setting, there's a hint for guests crossing a private room, and the phases in §23 name the raised items. Image tracing moves from Phase 4 to Phase 1.

### Changes from v0.2

- **Dark and light themes** for the whole program. Emmenwood Designer has only a dark one.
- The **ground** can have a different height at each side of a building, so walk-out basements work.
- **Wall, ceiling and exterior trim treatments** are all Musts. The style presets are Modern farmhouse, French country, Craftsman and Colonial.
- **Custom cabinets** of nonstandard sizes and shapes join the standard ones.
- **Flow**: routes, daily routines and the traffic map are Musts. The room graph and sightlines come last.
- All four **suite** requirements are Musts.
- **Large paper sizes** for a copy center, through print-to-PDF.
- Variants are complete copies, color schemes work by role, and roofs are edited by their edges.

### Changes from v0.1

- **Larger scope**: detailed interiors, full control of roofs, and v1 at the end of Phase 4.
- New sections: **Site and buildings** (§9), **Flow** (§18), **In-law suites** (§19) and **Trim and traditional detail** (§16).
- A file now holds a **site with one or more buildings**, and **several variants** of the design.
- **Feet and inches only**. Metric is gone.
- **No linked copies**: copying or mirroring makes new, independent items.
- **Walk-through**, **color schemes** and all three **3-D looks** are now Musts.
- Furniture is still out, except for plain **colored rectangles in plan** to judge size (supersedes concept).
- Dormers move from Phase 4 to Phase 2, with the rest of the roof work.

---

## 1. Product overview (OVR)

### 1.1 Purpose

Emmenwood Home Designer is a browser-based tool for sketching homes: wishful thinking, amusement and quick ideas. You draw a floor plan, then see it in elevation and 3-D, walk through it, and refine it down to cabinets, trim and colors. The homes are imaginary but **realistic** [A]. It isn't an architect's tool, and its output isn't meant for permits or construction.

### 1.2 Target user

A single user (the author), who already knows Emmenwood Designer and should feel at home here immediately. As there: Windows + Chrome, with a Wacom Intuos pen as the main pointing device [E]. The user's home-design experience so far is floor plans in free 2-D CAD, and their taste runs to **traditional architecture** rather than the modern "McMansion" [A].

### 1.3 In scope

- Floor plans, the **primary** focus [C].
- Elevations, 3-D views and walk-through, the **secondary** focus [C][A].
- The home itself: walls, rooms, doors, windows, stairs, roofs, trim, built-in cabinets, plumbing fixtures, major appliances, water heaters and HVAC equipment [C][A].
- The site: driveways, sidewalks, rough landscaping and outbuildings [A].
- How people move through the house, and homes with an in-law space [A].
- Colors and color schemes, including the Sherwin-Williams palette [C][A].
- Local files, working offline as a PWA [C][E].

### 1.4 Out of scope

- **OS-01** [W][C] Furniture and belongings, apart from size rectangles in plan (FIX-07).
- **OS-02** [W][C] Real architectural work: construction documents, framing plans, building-code checks, structural or energy analysis.
- **OS-03** [W][D] Wiring, plumbing runs and ductwork.
- **OS-04** [W][D] Cost estimates and material takeoffs.
- **OS-05** [W][D] Photorealistic rendering.
- **OS-06** [W][E] Accounts, cloud storage, collaboration, telemetry, commercial features.
- **OS-07** [W][A] Metric.
- **OS-08** [W][E] Non-Chromium browsers and touch gestures.
- **OS-09** [W][A] Linked duplicates.

### 1.5 Reference homes (acceptance tests)

Each becomes an acceptance test at the end of the phase that completes its features. All six are agreed [A].

1. **One-room cabin** *(Phase 2)*: four walls, a door, windows, a gabled roof.
2. **One-story, three-bedroom ranch** *(Phase 3)*: kitchen, baths, attached garage.
3. **Two-story house** *(Phase 2)*: stairs and a gabled roof.
4. **Modern farmhouse** *(Phase 4)*: two stories, varying ceilings, dormers, a porch.
5. **Large traditional colonial** *(Phase 4)*: symmetrical front, formal rooms, traditional trim, basement and attic.
6. **Homestead** *(Phase 4)*: a house with an in-law suite, plus a detached workshop, driveway and landscaping.

### 1.6 Glossary

| Term | Meaning |
|---|---|
| Design | Everything stored in one `.mnhd` file |
| Variant | One alternative version of the design within the file |
| Site | The ground, with its paving, landscaping and buildings |
| Building | The house, or a detached garage, workshop or shed. Each has its own levels and roofs |
| Level | One story of a building: basement, first floor, second floor, attic |
| Wall | A straight run with a thickness and a height |
| Room | A floor area enclosed by walls or dividers, with a name and finishes |
| Suite | A set of rooms that works as a separate dwelling, such as an in-law space |
| Opening | Something set into a wall: a door, window or cased opening |
| Built-in | Something fixed to the house: cabinets, counters, shelving, a fireplace |
| Trim | Baseboards, casings, crown molding, paneling and exterior woodwork |
| Plan / elevation | A view straight down at one level / a view straight at a wall or side of a building |

### Decisions: overview

| Question | Decision |
|---|---|
| Q-OVR-1 How far a design goes | (c) Detailed interiors: whole house plus designed kitchens, trim and built-ins |
| Q-OVR-2 What you'll draw | Imaginary homes with realistic constraints |
| Q-OVR-3 Reference homes | Cabin, ranch, two-story with gabled roof, modern farmhouse with dormers, large colonial |
| Q-OVR-4 Features not to rule out | Non-rectangular rooms, vaulted and arched ceilings, lofts and balconies, workshop or carriage house, conservatory, decks, rough landscaping |
| Q-OVR-5 Homestead as sixth reference home | Yes |

---

## 2. Design principles (DP)

- **DP-01** [M][C] **Plan first.** Most work happens in the floor plan. The other views follow automatically, and you never have to model in 3-D.
- **DP-02** [M][D] **Quick first, detailed later.** A recognizable house should take minutes. Everything gets a sensible default, and detail is added only where you want it.
- **DP-03** [M][A] **Forgiving.** Walls join by themselves and openings stay in their walls. Other overlaps are allowed, and at most flagged. The program never refuses a design because it's impractical.
- **DP-04** [M][C] **Familiar.** Where a feature exists in Emmenwood Designer, it looks and works the same here.
- **DP-05** [M][D] **Household vocabulary**: walls, rooms, doors and floors rather than CAD terms.
- **DP-06** [M][A] **Traditional by default.** Default proportions, window patterns and trim lean toward traditional houses.
- **DP-07** [M][A] **Realistic, not regulated.** Reality hints (§20) keep a design believable without checking building codes.

### Decisions: principles

| Question | Decision |
|---|---|
| Q-DP-1 Permissive about overlaps | Agreed |
| Q-DP-2 Reality hints | Yes |

---

## 3. Architecture and platform (ARCH)

- **ARCH-01** [M][C][E] A PWA served from Cloudflare Workers **static assets only**, at **`home-designer.emmenwood.com`** [A]. No server logic, one deployment environment.
- **ARCH-02** [M][C][E] TypeScript (strict), SolidJS 2, Vite, Bun, and Mise for tool versions and tasks.
- **ARCH-03** [M][C][E] Three.js for rendering, driven imperatively from Solid effects, with one canvas and several viewports.
- **ARCH-04** [M][C][E] `manifold-3d` in a Web Worker, behind the same narrow kernel interface, wherever solid booleans are needed, such as walls trimmed to roofs and roofs trimmed to each other.
- **ARCH-05** [M][C][E] An immutable document model changed by commands, with undo by Immer patches. Data, geometry and views are kept separate.
- **ARCH-06** [M][C][E] Installable, fully offline after first load, with an update prompt.
- **ARCH-07** [M][A] Useful code is **copied** from Emmenwood Designer, and the two then diverge. Copied modules stay recognizably similar, so a shared package remains possible.

### Decisions: architecture

| Question | Decision |
|---|---|
| Q-ARCH-1 Sharing code | (a) Copy |
| Q-ARCH-2 URL | `home-designer.emmenwood.com` |

---

## 4. Files, variants and copying (FILE)

- **FILE-01** [M][C] Files use the extension **`.mnhd`**, stored locally through the File System Access API.
- **FILE-02** [M][E] Versioned JSON, optionally gzipped. Older files are migrated on open, and newer ones are refused with a clear message.
- **FILE-03** [M][E] New / Open / Save / Save As / Close, recent files, an unsaved-changes indicator, and autosave with crash recovery.
- **FILE-04** [M][E] One design per app window, with several windows allowed. Double-clicking a `.mnhd` file opens the installed app.
- **FILE-05** [M][E][A] Copy and paste between designs.
- **FILE-06** [S][D] New from template: blank, or a simple starter house.
- **FILE-07** [M][A] **Trace over an image**: a picture placed beneath the plan, dimmed and scaled by marking one known distance. It's stored in the file.
- **FILE-08** [M][A] One file holds several **variants**, each a **complete, independent copy** of the design. Create, name, switch, duplicate and delete them, and copy and paste between them.
- **FILE-09** [C][A] Place an Emmenwood Designer piece (`.mnwd`) as a built-in, after v1.
- **FILE-10** [M][A] **Copy, mirror and duplicate** make new, independent items. This works for single items, for whole rooms with their contents, and for whole levels.
- **FILE-11** [S][A] Show two variants **side by side** in one window, plans only at first.

### Decisions: files

| Question | Decision |
|---|---|
| Q-FILE-1 Trace over an image | Yes |
| Q-FILE-2 Variants | Several in one file |
| Q-FILE-3 `.mnwd` pieces as built-ins | Could, after v1 |
| Q-UI-2 (copying) | No linked parts. A copy or mirror is unrelated to its original |
| Q-FILE-4 What a variant is | (a) A complete, independent copy of the design |
| Q-FILE-5 Variants side by side | Should; plans only at first |

---

## 5. Units and measurement (UNIT)

- **UNIT-01** [M][A] **Feet and inches only**, stored internally in inches.
- **UNIT-02** [M][D] Lengths display as `12' 6"`, to 1/16″ where needed. Entry is lenient: `12'6`, `12' 6 1/2"`, `150"`, `12.5'`.
- **UNIT-03** [M][E] The same measurement control: text box and arrows with a slider below, arithmetic in number fields, and one undo step per drag. Steps and ranges are resized for houses.
- **UNIT-04** [M][E] Right-handed, Z-up coordinates. The main house's first floor is at Z = 0.
- **UNIT-05** [M][A] Default snap is **6″ while drawing walls** and **1″ when adjusting**. Both can be changed, and exact values can always be typed.
- **UNIT-06** [M][A] A plain number means **feet** for rooms and walls, and **inches** for thicknesses, cabinets, trim, doors and windows. The field shows which, and `12"` or `12'` always overrides it.

### Decisions: units

| Question | Decision |
|---|---|
| Q-UNIT-1 Snap | 6″ drawing, 1″ adjusting |
| Q-UNIT-2 Metric | Not needed |
| Q-UNIT-3 Plain numbers | Feet for rooms and walls, inches for smaller things; a typed mark always wins |

---

## 6. User interface (UI)

- **UI-01** [M][C][E] The same single-page layout: menu bar, single compact toolbar, browser tree on the left, drawing area in the center, properties pane on the right, problems drawer and status bar at the bottom.
- **UI-02** [M][C][A] **Dark and light themes** for the whole program, switchable at any time. The dark one is Emmenwood Designer's dark blue / gray / white, and the light one uses the same family of colors. Icon style and dialogs match Emmenwood Designer.
- **UI-03** [M][D] The tree lists the site, then buildings, levels, rooms, walls with their openings, and built-ins. Each building's roofs have their own entry.
- **UI-04** [M][D] An always-visible **selector** for the building, level and variant being edited.
- **UI-05** [M][D] Toolbar groups (proposed): Save · Select · Wall / Room · Door / Window / Opening · Stairs · Built-ins and fixtures · Roof · Site · Paint and trim · Dimension / Measure · Display.
- **UI-06** [M][D] The properties pane shows the selected item, or the design's settings when nothing is selected.
- **UI-07** [M][E] Tooltips throughout, after 600 ms of hovering (the app's own, not the browser's), plus a shortcut and pen reference.
- **UI-08** [M][A] A new window opens with **one large plan view**. Side-by-side (plan and 3-D) and four-view layouts are a click away.
- **UI-09** [M][A] The plan is drawn **blueprint style** (light lines on navy) or as **dark lines on white**. It follows the theme unless you switch it separately [D]. Prints and exported plans are always white.

### Decisions: UI

| Question | Decision |
|---|---|
| Q-UI-1 New window | (a) One large plan |
| Q-UI-2 What to change | No linked parts (see FILE-10) |
| Q-UI-3 Plan colors | Blueprint on screen, white in print, with a switch |
| Q-UI-3 (themes) | Dark and light themes for the whole program |

---

## 7. Mouse and pen input (INPUT)

- **INPUT-01** [M][C][E] The same bindings: left to select and draw, middle-drag to pan, Ctrl+middle to zoom, Alt+middle to orbit, wheel to zoom, right click for a context menu. Panning and zooming also work **while drawing or dragging**, without letting go, and Ctrl switches between them on the way. Orbiting doesn't.
- **INPUT-02** [M][E] Everything works with the pen alone: hover highlighting, jitter tolerance, the lower switch for the menu, and large targets. Holding the pen still does nothing.
- **INPUT-03** [M][E][A] Pie menus, pressure for fine control, and an ExpressKey map.
- **INPUT-04** [M][E] Single-key view shortcuts, with the same letters where the views correspond: T plan, F front, B back, L left, R right, I iso, Z zoom to fit. **Page Up / Page Down** change level [D].

---

## 8. Levels (LEVEL)

- **LEVEL-01** [M][A] A building has one or more **levels**, each with a name, floor height and default ceiling height. The target is **two stories plus basement and attic**.
- **LEVEL-02** [M][D] The plan shows and edits **one level at a time**, with an optional faint underlay of the level below or above.
- **LEVEL-03** [M][D] Add, duplicate, rename, reorder and delete levels. A new upper level can start from the outer walls of the one below.
- **LEVEL-04** [M][D] Show or hide levels in 3-D, so you can lift off the upper floors and look in.
- **LEVEL-05** [M][A] One floor height per level, but **ceiling height per room**.
- **LEVEL-06** [M][A] An **open to below** setting for a room, for two-story spaces, lofts and balconies. Part of a room is opened by dividing it off first (WALL-08). Open edges get a railing.
- **LEVEL-07** [M][A] **Ceiling shapes** per room: flat, vaulted (following the roof) and arched. Tray and coffered ceilings are in TRIM.
- **LEVEL-08** [M][D] Attic rooms have sloped ceilings where the roof cuts in, and optional short knee walls.
- **LEVEL-09** [M][A] Moving an outer wall also moves the **matching outer walls on other levels** that line up with it. A modifier key moves only the one. Interior walls always move alone.
- **LEVEL-10** [M][A] A room can have a **floor offset**, for a sunken living room, garage or conservatory. Steps are placed by hand.

### Decisions: levels

| Question | Decision |
|---|---|
| Q-LEVEL-1 How many | Two stories with basement and attic |
| Q-LEVEL-2 Varying heights | One floor height per level, ceiling height per room, open to below |
| Q-LEVEL-3 Outer walls on other levels | Move together when they line up, with a key to move only one |
| Q-LEVEL-4 Floor offset per room | Yes, a simple offset, with steps placed by hand |

---

## 9. Site and buildings (SITE)

- **SITE-01** [M][A] A design is a **site with one or more buildings**: the house, and outbuildings such as a detached garage, carriage house, workshop or toolshed.
- **SITE-02** [M][A] Every building has the same abilities: levels, walls, openings, stairs, roofs, finishes. An outbuilding can be designed inside as fully as the house.
- **SITE-03** [M][D] A **site plan** shows all buildings from above, where they can be moved and rotated as a whole. Editing inside a rotated building turns the plan so that its walls are square to the screen.
- **SITE-04** [M][A] **Driveways, sidewalks, patios** and paths, drawn as strips or outlines with a surface: asphalt, concrete, gravel, brick, stone.
- **SITE-05** [M][A] **Rough landscaping**: trees and shrubs as simple shapes with a size, planting beds, lawn, hedges and fences.
- **SITE-06** [M][A] A **north arrow**, and an optional lot outline.
- **SITE-07** [M][A] **Decks, porches and balconies**, with posts, railings and steps, belong to a building and are drawn with it.
- **SITE-08** [M][A] The ground has a **height at each side of a building**, with straight slopes between, so that a walk-out basement is possible. It's flat to start with, with a setting for how far the first floor sits above it. Freely shaped terrain is out.

### Decisions: site

| Question | Decision |
|---|---|
| Q-ROOF-2 Site in scope? | Yes, for rough placement of driveway, sidewalks, landscaping and outbuildings |
| Q-MISC-2 (site) | Model a whole site, with a detached workshop or toolshed |
| Q-SITE-1 Ground | (b) A height at each side of a building, with straight slopes between |

---

## 10. Walls and rooms (WALL)

- **WALL-01** [M][A] A **wall tool** draws walls in plan by click-drag or successive clicks, with live lengths and typed values. A **room tool** drags out a rectangle and creates four ordinary walls, reusing any that already exist. It can draw with room dividers instead.
- **WALL-02** [M][A] Walls **join automatically** at corners, tees and crossings.
- **WALL-03** [M][D] Exterior and interior wall types with default thicknesses. Each wall can override its thickness and height.
- **WALL-04** [M][A] Dragging a wall sideways stretches the walls attached to it, and its doors and windows go along. A room on the other side **gives up or gains the space**.
- **WALL-05** [M][D] An enclosed area **becomes a room** automatically, with a name and a live floor area. Names come from a pick list or are typed.
- **WALL-06** [M][D] Snapping to the grid, wall ends, walls, alignment with other walls, and 90° and 45° angles. A wall catches the pointer anywhere in its thickness, and comes before the grid. Shift turns snapping off [E].
- **WALL-07** [M][D] Half walls and railings. (Raised from S, because lofts and balconies need them.)
- **WALL-08** [M][D] **Room dividers** without a wall, so that an open kitchen and living room can be separate rooms. (Raised from S, because flow and suites depend on rooms.)
- **WALL-09** [M][A] Walls at **any angle**, and rooms of any straight-sided shape.
- **WALL-10** [C][D] Curved walls.
- **WALL-11** [M][A] Typed room sizes are the clear space **inside** the walls. The house's overall size is measured to its **outside faces**.
- **WALL-12** [M][A] **Glazed walls**, mostly glass between posts, for a conservatory or four-season room.
- **WALL-13** [M][A] When a wall **splits a room**, the larger part keeps the name and finishes, and the smaller gets a new name and the same finishes. When rooms **merge**, the larger one's name and finishes win.
- **WALL-14** [M][A] The wall tool draws the **outside face** of exterior walls and the **center** of interior ones. A key switches between them while drawing, and to the **inside face**, so that rooms can be drawn by their inside corners.
- **WALL-15** [M][A] The room tool can draw a **regular shape** with 6 or 8 equal sides, sized by its width between opposite sides, so that a hip roof over it comes to one point.

### Decisions: walls and rooms

| Question | Decision |
|---|---|
| Q-WALL-1 Main way to draw | (c) Room tool and wall tool, one kind of wall |
| Q-WALL-2 Resizing a shared wall | The wall moves |
| Q-WALL-3 Shapes | Any angle |
| Q-WALL-4 What a room size means | Inside for rooms, outside for the house |
| Q-WALL-5 Splitting and merging rooms | As proposed: the larger part keeps the name and finishes |
| Q-WALL-6 Which line you draw | Outside face for exterior walls, center for interior ones, with a key to switch |

---

## 11. Doors, windows and openings (OPEN)

- **OPEN-01** [M][D] Place a door, window or cased opening by clicking a wall. It stays in that wall, slides along it, and moves with it.
- **OPEN-02** [M][D] Door types: hinged, double, pocket, bifold, sliding glass, garage. Hinge side and swing direction flip with a click, and the plan shows the usual swing arc.
- **OPEN-03** [M][D] Window types: double-hung, casement, fixed, sliding. Each has a width, height and sill height.
- **OPEN-04** [M][D] Common sizes to pick from, with any size typeable. Door widths are always yours to set [A].
- **OPEN-05** [M][A] **Recognizable styles** from a small built-in set:
  - **Interior doors**: flush, two-panel, five-panel, six-panel, French (glazed).
  - **Entry doors**: six-panel, half-glass, Craftsman, with optional sidelights and transom.
  - **Garage doors**: paneled, carriage-house.
  - **Window grilles**: none, two-over-two, six-over-six, nine-over-nine, diamond, prairie.
- **OPEN-06** [M][D] **Arched tops** for doors, windows and cased openings, which the French country style depends on.
- **OPEN-08** [M][A] Bay windows.
- **OPEN-07** [C][D] Skylights. Dormer windows are ordinary windows in a dormer's wall (ROOF-04).

### Decisions: openings

| Question | Decision |
|---|---|
| Q-OPEN-1 Realism | (b) Recognizable styles from a small set |
| Q-OPEN-2 Styles | As proposed (OPEN-05) |

---

## 12. Stairs (STAIR)

- **STAIR-01** [M][A] **Rectilinear stairs only**: straight, L-shaped and U-shaped, with landings. The number of steps is worked out from the height.
- **STAIR-02** [M][D] A stair opens the floor above automatically and is drawn on both plans with an up or down arrow.
- **STAIR-03** [M][D] Railings, newels and balusters, with open or closed sides. (Raised from S for traditional houses.)
- **STAIR-04** [W][A] Curved, spiral and winder stairs.
- **STAIR-05** [M][D] Short runs of exterior steps for porches, decks and entries.
- **STAIR-06** [M][A] A basement stair **stacks beneath** the stair above it automatically. A closet under a stair is made with ordinary walls.

### Decisions: stairs

| Question | Decision |
|---|---|
| Q-STAIR-1 Shapes | Rectilinear only |
| Q-STAIR-2 Space under a stair | Basement stairs stack automatically; closets use ordinary walls |

---

## 13. Roofs and exterior (ROOF)

- **ROOF-01** [M][A] An **automatic starting roof** over the outer walls: gable, hip, shed or flat, with pitch and overhang settings.
- **ROOF-02** [M][A] **Full control** afterwards, **by the roof's edges**. Click an edge in plan to set its type (gable, hip, none), pitch (or two pitches, for gambrel and mansard roofs), overhang and eave height, including irregular hip roofs over outlines that aren't rectangular. Ridges, hips and valleys are always worked out, so a roof can't have holes. Walls below a gable extend up to meet it.
- **ROOF-03** [M][D] **Several roofs per building**, for wings, porches, garages and additions. Where they meet, they trim each other into valleys.
- **ROOF-04** [M][A] **Dormers**: gable, shed and hip, placed on a roof slope and slid along it.
- **ROOF-05** [M][A] Chimneys, gambrel and mansard roofs, and glass roofs for a conservatory.
- **ROOF-06** [M][D] Exterior finishes: clapboard, shingle, board and batten, brick, stone and stucco for walls; asphalt, slate, wood and metal for roofs. (Raised from S, because outside pictures are your second favorite view.)
- **ROOF-07** [M][A] When the walls below change, a customized roof **adapts**, keeps its edge settings where it can, and flags any edge whose settings were lost.
- **ROOF-08** [W][D] Drawing and tilting single roof planes by hand, unless editing by edges proves too limiting.

### Decisions: roofs

| Question | Decision |
|---|---|
| Q-ROOF-1 Importance of the outside | Full control of roofs, even irregular hip roofs |
| Q-ROOF-3 Editing | (a) By its edges; ridges, hips and valleys are worked out |
| Q-ROOF-4 Walls changed under a customized roof | The roof adapts and flags any edge whose settings were lost |

---

## 14. Built-ins and fixtures (FIX)

- **FIX-01** [M][C] **Built-in cabinets**: base, wall and tall cabinets that snap to walls and to each other, with a continuous countertop.
- **FIX-02** [M][A] Cabinets are **configurable units**: doors, drawers and open shelves in chosen arrangements, and crown. Door styles are **Shaker, raised panel, beaded inset, slab and glass**, on **inset or overlay** fronts. A style applies to a whole room at once, and single cabinets can differ.
- **FIX-03** [M][D] **Bath and kitchen fixtures**: sinks, toilets, tubs, showers.
- **FIX-04** [M][D] **Major appliances**: range, refrigerator, dishwasher, washer and dryer.
- **FIX-05** [M][D] Each item is a simple, resizable shape with a proper plan symbol.
- **FIX-06** [M][A] **Equipment**: water heater, furnace or air handler, outdoor unit.
- **FIX-07** [M][A] **Size rectangles**: labeled, differently colored rectangles in plan that stand for furniture. They come with common sizes (king bed 76″ × 80″), can be edited, and never show in 3-D or on elevations.
- **FIX-08** [S][A] A **human figure** for scale, in elevations and 3-D.
- **FIX-09** [M][C] Other built-ins: bookcases, window seats, closet shelving, kitchen islands, fireplaces.
- **FIX-10** [C][A] Ceiling lights and fans, later.
- **FIX-11** [W][C] Furniture in 3-D.
- **FIX-12** [M][A] Lay out cabinets **by the run**: drag along a wall, and the run fills with cabinets that you then divide and adjust. Appliances and sinks dropped in push the cabinets aside. Single cabinets can be placed too.
- **FIX-13** [M][A] **Custom cabinets**, as if built for the spot: any width, height and depth, with a front divided freely into doors, drawers, shelves and open spaces. Angled ends, corner units (with an angled front or a lazy Susan) and tops that follow a sloped ceiling are included [D]. A custom cabinet can be saved and reused in other designs [D].

### Decisions: built-ins and fixtures

| Question | Decision |
|---|---|
| Q-FIX-1 What counts as the home | Fixtures, appliances, water heaters and HVAC. Ceiling lights later |
| Q-FIX-2 Cabinet detail | (b) Configurable units |
| Q-FIX-3 Judging room size | Human figure, plus colored rectangles in plan |
| Q-FIX-4 Laying out a kitchen | (b) By the run, with single cabinets placeable, plus nonstandard custom cabinets |
| Q-FIX-5 Door styles | Shaker, raised panel, beaded inset, slab, glass; inset and overlay are distinguished |

---

## 15. Colors and finishes (COLOR)

- **COLOR-01** [M][C] The **Sherwin-Williams palette** from Emmenwood Designer (1,526 colors, labeled as approximate) for walls and trim, with search by name or number.
- **COLOR-02** [M][E] User palettes, a free color picker and recent colors. Colors in use are copied into the file.
- **COLOR-03** [M][D] Paint a whole room at once, then override single walls for an accent.
- **COLOR-04** [M][C] A trim color for the whole home, which a room can override.
- **COLOR-05** [M][D] A wall has two sides, each belonging to its own room or to the exterior.
- **COLOR-06** [M][D] Floor finishes: wood (using Emmenwood Designer's species), tile, carpet, stone. Ceiling color.
- **COLOR-07** [M][D] Cabinet and countertop finishes, painted or wood.
- **COLOR-08** [M][A] **Painting in 3-D**: pick a color, then click walls, trim, cabinets or doors.
- **COLOR-09** [M][A] **Color schemes** work by **role**, such as main wall, accent, trim, siding and shutters. A scheme gives each role a color, and changing a role repaints it everywhere. Interior and exterior schemes are separate, and you flip between schemes without changing the design.
- **COLOR-10** [M][A] A single surface can override its role's color. New walls and trim pick up the right role by themselves.

### Decisions: colors

| Question | Decision |
|---|---|
| Q-COLOR-1 Trying colors | Painting in 3-D and color schemes are both Musts |
| Q-COLOR-3 How schemes work | (b) By role, with separate interior and exterior schemes |

---

## 16. Trim and traditional detail (TRIM)

This comes from your answer on trim, your choice of detailed interiors, and your liking for traditional architecture.

- **TRIM-01** [M][A] **Baseboards, casings and crown molding** with a **choice of profiles** and sizes, set for the home and overridable per room.
- **TRIM-02** [M][D] Trim runs around a room by itself, stopping at doors, cabinets and stairs, with mitered corners.
- **TRIM-03** [M][A] **Style presets** that apply everything together: **Modern farmhouse, French country, Craftsman and Colonial**, plus a plain one [D]. French country means steep hipped roofs, arched openings and shutters. A preset sets trim profiles, and suggests door, window and cabinet styles [D]. Anything can be changed afterwards.
- **TRIM-04** [M][A] **Wall treatments**: chair rail, wainscoting, board and batten, beadboard, picture rail.
- **TRIM-05** [M][A] **Ceiling treatments**: coffers, trays and beams.
- **TRIM-06** [M][A] **Exterior trim**: corner boards, frieze and eave moldings, shutters, porch columns, an entry surround with pediment.

### Decisions: trim

| Question | Decision |
|---|---|
| Q-COLOR-2 Trim detail | (b) A choice of profiles |
| Q-MISC-2 (detail) | Traditional architectural details matter more than modern showiness |
| Q-TRIM-1 Wall, ceiling and exterior treatments | All Musts |
| Q-TRIM-2 House styles | Modern farmhouse, European, Craftsman, Colonial |
| Q-TRIM-3 What "European" means | French country |

---

## 17. Views and visualization (VIEW)

- **VIEW-01** [M][C] **Plan** view per level, drawn in the usual style: filled walls, door swings, window lines, fixture symbols, room names and areas.
- **VIEW-02** [M][C] **Exterior elevations**: front, back, left, right, for one building or the whole site.
- **VIEW-03** [M][D] **Interior elevations**: look straight at any wall from inside a room. (Raised from S, because detailed kitchens need it.)
- **VIEW-04** [M][C] **3-D orbit view** in orthographic or perspective, with the view cube [E].
- **VIEW-05** [M][D] **Dollhouse** view: roof and upper levels removed, or walls facing you hidden, so you can see in.
- **VIEW-06** [M][A] **Walk-through** at eye level, your favorite view. **Click a spot** on the floor to glide there, or walk with the **keyboard** (W A S D or arrows), dragging the pen to look around. A small plan in the corner shows where you are.
- **VIEW-07** [M][A] **Outside pictures**: eye-level and bird's-eye views of the house on its site, second in your ranking.
- **VIEW-08** [M][A] Three **3-D looks** to choose from: **clean** (flat colors with visible edges), **shaded** (soft light, shadows and textures) and **sketch** (hand-drawn lines).
- **VIEW-09** [M][E][A] Saved views and a section plane.
- **VIEW-10** [M][A] Sunlight by time of day and season in the shaded look, using the north arrow and a latitude setting [D].
- **VIEW-11** [M][A] **Editing by view**: draw only in plan. In elevations, move and resize doors, windows and cabinets. In 3-D, select, paint and change properties.
- **VIEW-12** [M][A] While walking, **walls stop you**, doors open as you approach, and stairs carry you between levels.
- **VIEW-13** [C][D] A guided tour along a route from §18.

### Decisions: views

| Question | Decision |
|---|---|
| Q-VIEW-1 Editing outside the plan | As recommended (VIEW-11) |
| Q-VIEW-2 Ranking | Walk-through, then outside pictures, then dollhouse |
| Q-VIEW-3 3-D look | All three, selectable |
| Q-VIEW-4 Walking | Click where to go, and keyboard walking, with a small plan in the corner |
| Q-VIEW-5 Walls while walking | They stop you; doors open as you approach |

---

## 18. Flow through the house (FLOW)

You asked whether there are ways to model "flow". There are several, and you found all of these useful. Rooms, doors and dividers already hold the information they need, and FLOW-02 to 04 share one path-finding engine.

- **FLOW-01** [M][A] Some way to see and judge how people move through the house.
- **FLOW-02** [M][A] **Routes**: pick a start and an end, and the plan shows the shortest walking path, its length, the doors passed and the tight spots.
- **FLOW-03** [M][A] **Daily routines**: named lists of stops, such as "groceries: garage → pantry → kitchen", "laundry: bedrooms → laundry → closets", or "guest: front door → living room → powder room". They update as the plan changes, so variants can be compared by total distance.
- **FLOW-04** [M][A] **Traffic map**: all routines overlaid on the plan. Busy paths show thicker, which reveals a route that cuts through a work area or a private room.
- **FLOW-05** [S][A] **Room graph**: a bubble diagram of rooms joined by their doors, showing how deep each room lies from the entrance.
- **FLOW-06** [M][A] **Public and private**: rooms marked public, private or service, tinted in plan, with a hint where guests must cross a private room.
- **FLOW-07** [S][A] **Sightlines**: what can be seen from a chosen spot, such as the front door.
- **FLOW-08** [M][A] **Kitchen triangle**: distances between sink, range and refrigerator.
- **FLOW-09** [W][A] Starting a design from a bubble diagram.

### Decisions: flow

| Question | Decision |
|---|---|
| Q-MISC-2 (flow) | Interested in any way to model flow |
| Q-FLOW-1 Which kinds | All are useful; the room graph and sightlines have the lowest priority |
| Q-FLOW-2 Starting from a bubble diagram | No |

---

## 19. In-law suites (SUITE)

This comes from your closing notes in round 1.

- **SUITE-01** [M][A] Homes with an in-law space must be easy to model: **separate entrances, two kitchens, two laundries**, and common spaces that connect to both.
- **SUITE-02** [M][A] Each room can be assigned to a **suite** (such as "Main" or "In-law") or marked **shared**. The plan can tint rooms by suite.
- **SUITE-03** [M][A] Floor area by suite, plus the shared area.
- **SUITE-04** [M][A] Hints for each suite: it has its own entrance, kitchen, bath and laundry, and can reach the common rooms without crossing the other suite.

### Decisions: suites

| Question | Decision |
|---|---|
| Q-MISC-2 (in-law) | Separate entrances, two kitchens, laundries, and common spaces that connect to both |
| Q-SUITE-1 Scope | SUITE-01 to 04 as listed. Door widths are under your control, and nothing is widened automatically |

---

## 20. Reality hints (HINT)

- **HINT-01** [M][A] Hints appear in the **problems drawer**, never block anything, and select the item when clicked. Their aim is to **avoid blunders**. Budgets, lot sizes and target areas are left to you.
- **HINT-02** [M][D] Each kind of hint can be turned off, as can all of them. A single hint can be dismissed for good.
- **HINT-03** [S][A] Tongue-in-cheek **"McMansion" hints**, off by default: too many roof peaks on the front, windows in mismatched styles, shutters too narrow to cover their window, columns too thin for their height.

The limits below are rules of thumb for believable houses, not building code.

| Hint | When |
|---|---|
| Room can't be entered | No door or opening leads to it |
| Tight passage | A hall or route narrower than 3′ 0″ |
| Steep stairs | Steps higher than 8″ or shallower than 9″ |
| Low headroom | Less than 6′ 8″ over a stair or in a doorway |
| Door conflict | A door's swing hits another door, a fixture or a cabinet |
| Window conflict | A window is cut by a roof, floor, wall or cabinet |
| Bedroom without a window | No window on an outside wall |
| Long span | A room wider than 20′ with no wall or beam below the floor above |
| Unsupported upper wall | An outer wall upstairs with nothing beneath it |
| No bathroom on a bedroom level | Bedrooms, but no toilet |
| Guests cross a private room | The only way to a public room passes through a private one (FLOW-06) |

### Decisions: hints

| Question | Decision |
|---|---|
| Q-DP-2 Hints or none | Hints |
| Q-HINT-1 Realistic constraints | Avoiding blunders like those listed. You manage budgets yourself |
| Q-HINT-2 "McMansion" hints | Yes |

---

## 21. Dimensions, notes and output (DIM, OUT)

- **DIM-01** [M][A] Automatic dimensions in plan: overall size, and room sizes inside each room (`12' 0" × 14' 6"`).
- **DIM-02** [M][E] Show or hide all dimensions at once. Dimensions can be moved, deleted and restored, with one global text size.
- **DIM-03** [M][E] Type a new value into a dimension to change the design.
- **DIM-04** [M][A] Manual dimensions, text notes and a measuring tool.
- **DIM-05** [M][D] Floor area per room, level and building.
- **DIM-06** [S][A] Optional **full dimension strings** along the outer walls, locating openings and partitions.
- **OUT-01** [M][A] **Print or export to PNG** a set of floor plans **with elevations**, one drawing per page, at a standard scale (e.g. 1/4″ = 1′) or fitted to the page. You tick the drawings to include and pick the paper size.
- **OUT-02** [M][A] PNG image of any on-screen view.
- **OUT-03** [M][A] A simple list of rooms, areas and paint colors.
- **OUT-04** [W][A] Persistent drawing sheets, SVG and DXF export.
- **OUT-05** [S][A] A **presentation page** that composes plans and elevations on one large sheet, like an old house-plan catalog.
- **OUT-06** [M][A] Paper from **Letter and Tabloid** up to **18″ × 24″ and 24″ × 36″** for a copy center. PDFs come from the system's own print-to-PDF, so the app needs no PDF writer. Which print-to-PDF choices accept the large sizes needs checking early [D].

### Decisions: dimensions and output

| Question | Decision |
|---|---|
| Q-DIM-1 Default dimensions | Room sizes and overall size, with full strings as an option |
| Q-OUT-1 What you'll do with a design | Print or export plans with elevations as PNG; export on-screen views as PNG |
| Q-OUT-2 Arrangement | One drawing per page first, then a presentation page as well |
| Q-OUT-3 Largest paper | Don't limit it to a home printer: large sheets go to a copy center as PDF, made with the system's print-to-PDF |

---

## 22. Defaults, quality and development (NFR, DEV)

Typical US values, used until you change them. You made no corrections in round 1, so they stand.

| Item | Default |
|---|---|
| Ceiling height | 8′ 0″ |
| Floor thickness between levels | 12″ |
| Interior wall thickness | 4 1/2″ (2×4 with drywall) |
| Exterior wall thickness | 7″ (2×6 with finishes) |
| Interior door | 2′ 8″ × 6′ 8″ |
| Entry door | 3′ 0″ × 6′ 8″ |
| Window | 3′ 0″ × 4′ 0″, top aligned with the doors at 6′ 8″ |
| Stairs | 3′ 0″ wide, steps up to 7 3/4″ high, 10″ deep |
| Base cabinets with counter | 24″ deep, 36″ high |
| Wall cabinets | 12″ deep, 30″ high, starting 54″ above the floor |
| Roof | Gable, 6:12 pitch, 12″ overhang |

- **NFR-01** [M][E] The same baseline machine and browser as Emmenwood Designer. Navigation and walk-through run at 60 fps in the clean look, and edits show in under 100 ms.
- **NFR-02** [M][D] Sized for a site of 5 buildings, with 100 rooms, 500 walls and 1,000 openings, built-ins and fixtures per variant.
- **NFR-03** [M][E] At least 200 undo steps, no data loss after a crash, and atomic saves.
- **NFR-04** [M][E] Designs never leave the device. Strict Content Security Policy, no telemetry.
- **NFR-05** [M][E] Unit tests, geometry and file-migration tests, and Playwright tests, with the reference homes as fixtures.
- **NFR-06** [M][D] A roof or wall join that can't be worked out is flagged and drawn simply. It never breaks the rest of the design.
- **DEV-01** [M][C][E] Biome, Wrangler, the same Mise tasks, and time-stamped release numbers.
- **DEV-02** [M][D] Apache-2.0 license, with compatible dependencies only.
- **DEV-03** [M][E][A] Design document, implementation plan and architecture decision records in `docs/`.
- **DEV-04** [S][E] GitHub Actions for checks, and deployment on a version tag.
- **DEV-05** [M][A] Solo development, directly on `main`.

---

## 23. Release phasing

**v1 is the end of Phase 4** [A]. The order is the one you approved, with the new and enlarged features slotted in.

| Phase | Theme | Contents |
|---|---|---|
| **0: Foundation** | A familiar shell | App shell, files, undo, viewports and pen input (with pie menus and pressure) copied from Emmenwood Designer. A document model with site, buildings, levels and variants. Prove the riskiest geometry: **irregular hip roofs**, roofs meeting roofs, and wall joins at odd angles. Design documents and decision records |
| **1: Floor plan** | Draw a one-story home | Walls, rooms, regular shapes, dividers, doors, windows, room sizes and areas, size rectangles, image tracing, manual dimensions and notes, copy and mirror, copy and paste between designs, printing. A basic 3-D view in the clean look |
| **2: Whole house** | Make it a house | Levels, stairs, ceiling shapes, open to below, full roofs with dormers, chimneys, gambrel, mansard and glass roofs, bay windows, exterior elevations, dollhouse view, saved views and section plane, **basic walk-through** |
| **3: Interiors** | Make it yours | Paint, color schemes, floor finishes, trim profiles, wall and ceiling treatments, standard and custom cabinets, fixtures and equipment, interior elevations, kitchen triangle, room and color list, suites, first reality hints |
| **4: Site and finish** | Make it a place | Outbuildings, ground heights, north arrow, driveways, landscaping, porches and decks, exterior finishes and trim, style presets, shaded look with sunlight, sketch look, flow with public and private rooms, variants, remaining hints |

Dormers and a basic walk-through are in Phase 2 because dormers belong with the roof work and walk-through is your favorite view. If Phase 4 has to slip, the sketch look goes first [A]. Image tracing is in Phase 1 because it's most useful when first drawing a plan [A].

### Decisions: phasing

| Question | Decision |
|---|---|
| Q-PHASE-1 Order and v1 | Order is fine; v1 = Phase 4 |
| Q-PHASE-2 Size of Phase 4 | Keep it |

---

## 24. Left for the design document

These are details I'd settle by following Emmenwood Designer or common practice, then show you for review, rather than ask about here: wall-join rules, exact menus, shortcuts and pie menus, context menus, dimension placement, viewport linking, which walls hide in the dollhouse view, and the full list of fixture and cabinet sizes.

---

## 25. Anything else

### Decisions

| Question | Decision |
|---|---|
| Q-MISC-1 Experience with other programs | Mostly floor plans in free 2-D CAD. Avoided paying for home-modeling software |
| Q-MISC-2 Missing | Flow (§18), traditional detail (§16), in-law spaces (§19), a whole site with outbuildings (§9) |
| Q-MISC-3 Misread or missing | Looks good |
