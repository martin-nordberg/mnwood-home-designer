# Emmenwood Home Designer: Requirements

| | |
|---|---|
| **Status** | Draft v0.1: round 1 (broad questions), for review |
| **Source** | `docs/concept.md`, the requirements of Emmenwood Designer (`mnwood-designer/docs/requirements.md`), plus common practice in home-design software |
| **Last updated** | 2026-12-28 |

## How to use this document

- Each requirement has an ID (e.g. `WALL-03`), a **priority** and a **source**:
  - Priority: **M** = Must (v1), **S** = Should, **C** = Could (nice to have), **W** = Won't (for now; recorded so it isn't forgotten)
  - Source: **[C]** = stated in the concept doc, **[E]** = carried over from Emmenwood Designer, **[D]** = suggested here. Every [D] item is a proposal, and so is the choice of which [E] items apply. Strike or re-prioritize as you like.
- Open questions are numbered by section (e.g. `Q-WALL-1`), each with an **Answer:** block to type in. "OK" accepts the recommendation, and a blank answer will be taken as undecided, not as agreement.
- **This is round 1.** It asks what the program is and how it broadly works. Section 21 lists the details held for round 2, because they depend on these answers.
- **If you only have a few minutes**, these eight shape everything else: Q-OVR-1, Q-OVR-2, Q-ARCH-1, Q-LEVEL-1, Q-WALL-1, Q-ROOF-1, Q-FIX-1 and Q-VIEW-1.

---

## 1. Product overview (OVR)

### 1.1 Purpose

Emmenwood Home Designer is a simple, browser-based tool for sketching homes: wishful thinking, amusement and quick ideas. You draw a floor plan, then look at it in elevation and 3-D. It isn't an architect's tool, and its output isn't meant for permits or construction.

### 1.2 Target user

A single user (the author), who already knows Emmenwood Designer and should feel at home here immediately. As there: Windows + Chrome, with a Wacom Intuos pen as the main pointing device [E].

### 1.3 In scope

- Floor plans, the **primary** focus [C].
- Elevations and 3-D views, the **secondary** focus [C].
- The home itself: walls, rooms, doors, windows, stairs, roofs, built-in cabinets and the like [C].
- Wall and trim colors, including the Sherwin-Williams palette [C].
- Local files, working offline as a PWA [C][E].

### 1.4 Out of scope

- **OS-01** [W][C] Furniture and belongings.
- **OS-02** [W][C] Realistic architectural work: construction documents, framing plans, building-code checks, structural or energy analysis.
- **OS-03** [W][D] Wiring, plumbing and ductwork.
- **OS-04** [W][D] Cost estimates and material takeoffs.
- **OS-05** [W][D] Photorealistic rendering.
- **OS-06** [W][E] Accounts, cloud storage, collaboration, telemetry, commercial features.
- **OS-07** [W][E] Conversion between inch and metric files.
- **OS-08** [W][E] Non-Chromium browsers and touch gestures.

### 1.5 Glossary

| Term | Meaning |
|---|---|
| Home | The whole design stored in one `.mnhd` file |
| Level | One story: basement, first floor, second floor, attic |
| Wall | A straight (perhaps curved) run with a thickness and a height |
| Room | A floor area enclosed by walls, with a name and finishes |
| Opening | Something set into a wall: a door, window or cased opening |
| Built-in | Something fixed to the house: cabinets, counters, shelving, a fireplace |
| Trim | Baseboards, door and window casings, crown molding |
| Plan / elevation | A view straight down at one level / a view straight at a wall or side of the house |

### Open questions: overview

**Q-OVR-1.** How far should a design go before you'd call it finished?
(a) **Floor plan sketch**: rooms, doors and windows, with a rough 3-D view.
(b) **Whole house**: several levels, stairs, a roof, colors, and a 3-D view that looks like a house inside and out.
(c) **Detailed interiors**: (b) plus carefully designed kitchens, trim and built-ins.
*Recommendation: (b), reached in phases that start with (a).*

> **Answer:**
>
> (c)

**Q-OVR-2.** What will you mostly draw: imaginary homes from scratch, changes to your real home, or both? Real homes need exact measurements, odd angles and perhaps "before and after" versions. Imaginary ones need speed.

> **Answer:**
>
> Imaginary homes with realistic constraints

**Q-OVR-3.** Which 3–5 **reference homes** should it be able to draw? They become acceptance tests. Suggestions: a one-room cabin, a one-story three-bedroom ranch, a two-story house with stairs and a gabled roof, a single kitchen remodel, and your own home.

> **Answer:**
>
> First three are fine, then a two story modern farmhouse with varying ceilings and dormers, a large traditional colonial

**Q-OVR-4.** What styles or features do you dream about that the tool must not rule out? For example: timber frame, turrets or round rooms, vaulted ceilings, lofts, porches, a workshop, a tiny house.

> **Answer:**
>
> interesting non-rectangular room shapes, vaulted and arched ceilings, lofts/balconies, workshop/carriage house, four-season space like a conservatory, decks, rough landscaping

---

## 2. Design principles (DP)

- **DP-01** [M][C] **Plan first.** Most work happens in the floor plan. The other views follow automatically, and you never have to model in 3-D.
- **DP-02** [M][D] **Quick over exact.** A recognizable house should take minutes. Everything gets a sensible default, and exact numbers are optional.
- **DP-03** [M][D] **Forgiving.** The program never refuses a design because it's impractical. At most it hints.
- **DP-04** [M][C] **Familiar.** Where a feature exists in Emmenwood Designer, it looks and works the same here.
- **DP-05** [M][D] **Household vocabulary**: walls, rooms, doors and floors rather than CAD terms.

### Open questions: principles

**Q-DP-1.** Emmenwood Designer treats overlapping parts as errors and blocks drags at contact. Here I propose being **permissive**: walls join by themselves, doors and windows stay inside their wall, and other overlaps are allowed or only flagged. Agreed?

> **Answer:**
>
> agreed

**Q-DP-2.** Do you want gentle **reality hints** (a room with no door, stairs too steep, a door swinging into another), or no judgment at all? *Recommendation: a few hints in the problems drawer, which can be turned off.*

> **Answer:**
>
> reality hints sound good

---

## 3. Architecture and platform (ARCH)

The concept asks for the same technology and deployment as Emmenwood Designer, so these aren't reopened.

- **ARCH-01** [M][C][E] A PWA served from Cloudflare Workers **static assets only**. No server logic, one deployment environment.
- **ARCH-02** [M][C][E] TypeScript (strict), SolidJS 2, Vite, Bun, and Mise for tool versions and tasks.
- **ARCH-03** [M][C][E] Three.js for rendering, driven imperatively from Solid effects, with one canvas and several viewports.
- **ARCH-04** [M][C][E] `manifold-3d` in a Web Worker, behind the same narrow kernel interface, wherever solid booleans are needed. Plain walls with rectangular openings may not need it, which the design document will settle.
- **ARCH-05** [M][C][E] An immutable document model changed by commands, with undo by Immer patches. Data, geometry and views are kept separate.
- **ARCH-06** [M][C][E] Installable, fully offline after first load, with an update prompt.

### Open questions: architecture

**Q-ARCH-1.** How should the two projects **share code**? The app shell, menus, toolbar, properties pane, viewports, pen input, measurement control, undo, files, paint palettes and drawing export could largely be reused.
(a) **Copy** what's useful into this repository and let the two diverge. Simple, and neither can break the other, but fixes must be made twice.
(b) **Extract a shared package** used by both. Fixes are made once, but Emmenwood Designer must be refactored first and the two become coupled.
(c) **Start from scratch**, using Emmenwood Designer only as a pattern.
*Recommendation: (a), keeping the copied modules recognizably the same so that (b) stays possible.*

> **Answer:**
>
> (a) is fine

**Q-ARCH-2.** What **URL** should it have? Suggestions: `home.emmenwood.com`, `homes.emmenwood.com` or `home-designer.emmenwood.com`. Note that a separate subdomain can't see the other app's browser storage, so palettes you edit in one don't appear in the other except by export and import.

> **Answer:**
>
> home-designer.emmenwood.com

---

## 4. Files and storage (FILE)

- **FILE-01** [M][C] Files use the extension **`.mnhd`**, stored locally through the File System Access API.
- **FILE-02** [M][E] Versioned JSON, optionally gzipped. Older files are migrated on open, and newer ones are refused with a clear message.
- **FILE-03** [M][E] New / Open / Save / Save As / Close, recent files, an unsaved-changes indicator, and autosave with crash recovery.
- **FILE-04** [M][E] One home per app window, with several windows allowed. Double-clicking a `.mnhd` file opens the installed app.
- **FILE-05** [S][E] Copy and paste between homes.
- **FILE-06** [S][D] New from template: blank, or a simple starter house.

### Open questions: files

**Q-FILE-1.** Would you like to **trace over an image**, such as a scanned plan or one found online? It would sit dimmed beneath the plan and be scaled by marking one known distance. *Recommendation: yes, as a Should. It's the quickest way to start from an existing house.*

> **Answer:**
>
> yes

**Q-FILE-2.** Should one file hold several **variants** of a home ("kitchen A / kitchen B", "before / after"), or is Save As enough, as in Emmenwood Designer? *Recommendation: Save As for v1.*

> **Answer:**
>
> Multiple variants would be good

**Q-FILE-3.** Should a piece designed in Emmenwood Designer (`.mnwd`) be placeable in a home **as a built-in**? It would be a nice link between the two, but it needs both apps to agree on geometry. *Recommendation: Could, after v1.*

> **Answer:**
>
> as recommended

---

## 5. Units and measurement (UNIT)

- **UNIT-01** [M][E] Inches or metric, chosen when the home is created and never converted. Default is inches.
- **UNIT-02** [M][D] Inch homes show **feet and inches** (`12' 6"`), unlike Emmenwood Designer's plain inches. Entry is lenient: `12'6`, `12' 6 1/2"`, `150"`, `12.5'`.
- **UNIT-03** [M][E] The same measurement control: text box and arrows with a slider below, arithmetic in number fields, and one undo step per drag. Steps and ranges are resized for houses.
- **UNIT-04** [M][E] Right-handed, Z-up coordinates. The first floor is at Z = 0.

### Open questions: units

**Q-UNIT-1.** What should drawing **snap to** by default: 1″, 3″, 6″ or 1′? *Recommendation: 6″ while drawing walls and 1″ when adjusting, with exact values always typeable.*

> **Answer:**
>
> as suggested

**Q-UNIT-2.** Is **metric** really needed here, or could this be feet and inches only?

> **Answer:**
>
> metric is not needed

---

## 6. User interface (UI)

- **UI-01** [M][C][E] The same single-page layout: menu bar, single compact toolbar, browser tree on the left, drawing area in the center, properties pane on the right, problems drawer and status bar at the bottom.
- **UI-02** [M][C][E] The same dark blue / gray / white theme, icon style and dialogs.
- **UI-03** [M][D] The tree lists levels, then rooms, walls with their openings, and built-ins. The roof has its own entry.
- **UI-04** [M][D] A **level selector** that's always visible, to switch the level being edited.
- **UI-05** [M][D] Toolbar groups (proposed): Select · Wall / Room · Door / Window / Opening · Stairs · Built-ins and fixtures · Roof · Paint · Dimension / Measure · Display.
- **UI-06** [M][D] The properties pane shows the selected item, or the home's settings when nothing is selected.
- **UI-07** [M][E] Tooltips throughout, plus a shortcut and pen reference.

### Open questions: UI

**Q-UI-1.** What should a new window show?
(a) **One large plan view**, with other layouts a click away.
(b) **Plan and 3-D side by side**, so the house grows as you draw.
(c) Emmenwood Designer's **four views**.
*Recommendation: (b), with (a) and (c) available.*

> **Answer:**
>
> (a)

**Q-UI-2.** What about Emmenwood Designer's interface would you **change** if starting over? This is a chance not to copy a mistake.

> **Answer:**
>
> For home design don't expect to need linked parts - copy or mirror would just make new unrelated entities

---

## 7. Mouse and pen input (INPUT)

- **INPUT-01** [M][C][E] The same bindings: left to select and draw, middle-drag to pan, Ctrl+middle to zoom, Alt+middle to orbit, wheel to zoom, right click for a context menu.
- **INPUT-02** [M][E] Everything works with the pen alone: hover highlighting, jitter tolerance, press-and-hold for the menu, and large targets.
- **INPUT-03** [S][E] Pie menus, pressure for fine control, and an ExpressKey map.
- **INPUT-04** [M][E] Single-key view shortcuts, with the same letters where the views correspond.

There are no round 1 questions here. If any of these bindings has annoyed you, say so under Q-UI-2.

---

## 8. Levels (LEVEL)

- **LEVEL-01** [M][D] A home has one or more **levels**, each with a name, floor height and ceiling height.
- **LEVEL-02** [M][D] The plan shows and edits **one level at a time**, with an optional faint underlay of the level below or above.
- **LEVEL-03** [M][D] Add, duplicate, rename, reorder and delete levels. A new upper level can start from the outer walls of the one below.
- **LEVEL-04** [S][D] Show or hide levels in 3-D, so you can lift off the upper floors and look in.

### Open questions: levels

**Q-LEVEL-1.** How many levels matter to you: single-story only, or two or more plus basement and attic? *Recommendation: several levels in the data from the start, since that's hard to add later.*

> **Answer:**
>
> two stories with basement and attic

**Q-LEVEL-2.** Do you need floors or ceilings that **vary within a level**: a sunken living room, a split level, a vaulted or two-story space? *Recommendation: one floor height per level, but a ceiling height per room, plus an "open to below" setting.*

> **Answer:**
>
> as recommended

---

## 9. Walls and rooms (WALL)

- **WALL-01** [M][C] Draw walls in plan by click-drag or successive clicks, with live lengths and typed values.
- **WALL-02** [M][D] Walls **join automatically** at corners, tees and crossings.
- **WALL-03** [M][D] Exterior and interior wall types with default thicknesses. Each wall can override its thickness and height.
- **WALL-04** [M][D] Dragging a wall sideways stretches the walls attached to it, and its doors and windows go along.
- **WALL-05** [M][D] An enclosed area **becomes a room** automatically, with a name and a live floor area.
- **WALL-06** [M][D] Snapping to the grid, wall ends, alignment with other walls, and 90° and 45° angles. Shift turns snapping off [E].
- **WALL-07** [S][D] Half walls and railings.
- **WALL-08** [S][D] Room dividers without a wall, so that an open kitchen and living room can be separate rooms.

### Open questions: walls and rooms

**Q-WALL-1.** What should be the main way to draw? This is the central interaction of the program.
(a) **Walls first**: draw walls, and rooms appear where they enclose space. Flexible, and how most CAD works.
(b) **Rooms first**: drag out rectangular rooms and push them together, and shared walls merge. Very fast for idea sketches.
(c) **Both**: a room tool that simply creates four ordinary walls, plus a wall tool for the rest.
*Recommendation: (c). It gives the speed of (b) with only one kind of thing in the model.*

> **Answer:**
>
> (c)

**Q-WALL-2.** When you resize a room that shares a wall with another, should the neighbor **give up the space** (the wall simply moves), or should the neighbor **keep its size and shift over**? *Recommendation: the wall moves. Shifting whole rooms could be a separate command.*

> **Answer:**
>
> as recommended

**Q-WALL-3.** Which **shapes** do you need: right angles only, any angle (bay windows, 45° corners), or curved walls too? *Recommendation: any angle in v1, curves as a Could.*

> **Answer:**
>
> any angle

**Q-WALL-4.** When you type a room's size, do you mean the clear space **inside** the walls or the distance between wall **centers**? *Recommendation: inside for rooms, and outside faces for the overall house.*

> **Answer:**
>
> as recommended

---

## 10. Doors, windows and openings (OPEN)

- **OPEN-01** [M][D] Place a door, window or cased opening by clicking a wall. It stays in that wall, slides along it, and moves with it.
- **OPEN-02** [M][D] Door types: hinged, double, pocket, bifold, sliding glass, garage. Hinge side and swing direction flip with a click, and the plan shows the usual swing arc.
- **OPEN-03** [M][D] Window types: double-hung, casement, fixed, sliding. Each has a width, height and sill height.
- **OPEN-04** [M][D] Common sizes to pick from, with any size typeable.
- **OPEN-05** [S][D] Panel styles for doors and grille patterns for windows.
- **OPEN-06** [C][D] Bay and bow windows, arched tops, skylights, dormer windows.

### Open questions: openings

**Q-OPEN-1.** How much should doors and windows **look like** real ones in elevation and 3-D? (a) Plain panels and glass. (b) Recognizable styles, such as a six-panel door or a six-over-six window. (c) Detailed profiles. *Recommendation: (b), from a small built-in set.*

> **Answer:**
>
> (b)

---

## 11. Stairs (STAIR)

- **STAIR-01** [M][D] Straight, L-shaped and U-shaped stairs between two levels, with the number of steps worked out from the height.
- **STAIR-02** [M][D] A stair opens the floor above automatically and is drawn on both plans with an up or down arrow.
- **STAIR-03** [S][D] Railings and balusters, open or closed sides.
- **STAIR-04** [C][D] Spiral and winder stairs.

### Open questions: stairs

**Q-STAIR-1.** Are three basic shapes enough for v1, or are stairs a feature you'd want to play with (curved, grand, spiral)?

> **Answer:**
>
> rectilinear stair layout only

---

## 12. Roofs and exterior (ROOF)

- **ROOF-01** [S][D] An **automatic roof** over the outer walls: gable, hip, shed or flat, with pitch and overhang settings.
- **ROOF-02** [S][D] Change individual edges between gable and hip. Walls below a gable extend up to meet it.
- **ROOF-03** [S][D] Exterior finishes: siding, brick, stone, shingles, metal roofing.
- **ROOF-04** [C][D] Dormers, chimneys, and separate roofs over wings and porches.
- **ROOF-05** [S][D] Porches, decks and an attached garage, as part of the home.

### Open questions: roofs and exterior

**Q-ROOF-1.** How important is the **outside** of the house? Roofs over irregular plans are probably the hardest geometry in this program, so this strongly affects its size.
(a) Not important: interiors with no roof.
(b) A simple automatic roof, which may be imperfect on complicated plans.
(c) Full control: several roofs, dormers, mixed pitches.
*Recommendation: (b) for v1, leaving room for (c).*

> **Answer:**
>
> full control of roofs, e.g. even irregular hip roofs

**Q-ROOF-2.** Is the **site** in scope: lot lines, driveway, slope, trees? *Recommendation: only a flat ground plane, and a north arrow.*

> **Answer:**
>
> site in scope for rough placement of driveway, sidewalks, landscaping, outbuildings

---

## 13. Built-ins and fixtures (FIX)

- **FIX-01** [M][C] **Built-in cabinets**: base, wall and tall cabinets that snap to walls and to each other, with a continuous countertop.
- **FIX-02** [S][C] Other built-ins: bookcases, window seats, closet shelving, kitchen islands, fireplaces.
- **FIX-03** [M][D] **Bath and kitchen fixtures**: sinks, toilets, tubs, showers.
- **FIX-04** [M][D] **Major appliances**: range, refrigerator, dishwasher, washer and dryer.
- **FIX-05** [M][D] Each item is a simple, resizable shape with a proper plan symbol.
- **FIX-06** [W][C] Furniture: beds, sofas, tables, rugs, lamps.

### Open questions: built-ins and fixtures

**Q-FIX-1.** Where is the line between home and belongings? I've assumed plumbing fixtures and major appliances **count as the home**, because kitchens and baths can't be planned without them. Do you agree? What about ceiling lights and fans, water heaters and furnaces?

> **Answer:**
>
> Agree, including water heaters/HVAC. Ceiling lights can be a later feature

**Q-FIX-2.** How **detailed** should cabinets be? (a) Blocks with a door and drawer pattern. (b) Configurable units: door style, drawers, open shelves, crown. (c) Close to Emmenwood Designer's level. *Recommendation: (b), with a small set of styles, leaving (c) to Emmenwood Designer.*

> **Answer:**
>
> (b)

**Q-FIX-3.** Without furniture, it can be hard to judge a room's size. Would a **human figure** for scale help, or plain labeled rectangles ("king bed 76 × 80") that show only in plan? *Recommendation: the figure only, which keeps to the concept.*

> **Answer:**
>
> human figure plus differently colored rectangles in plan

---

## 14. Colors, finishes and trim (COLOR)

- **COLOR-01** [M][C] The **Sherwin-Williams palette** from Emmenwood Designer (1,526 colors, labeled as approximate) for walls and trim, with search by name or number.
- **COLOR-02** [M][E] User palettes, a free color picker and recent colors. Colors in use are copied into the file.
- **COLOR-03** [M][D] Paint a whole room at once, then override single walls for an accent.
- **COLOR-04** [M][C] A trim color for the whole home, which a room can override.
- **COLOR-05** [M][D] A wall has two sides, each belonging to its own room or to the exterior.
- **COLOR-06** [S][D] Floor finishes: wood (using Emmenwood Designer's species), tile, carpet, stone. Ceiling color.
- **COLOR-07** [S][D] Cabinet and countertop finishes.
- **COLOR-08** [S][D] Baseboards, casings and crown molding, on or off and with a size, for the home or per room.

### Open questions: colors and trim

**Q-COLOR-1.** How big a part of the fun is **trying colors**? If it's large, I'd add saved color schemes to flip between, and painting directly in the 3-D view. *Recommendation: painting in 3-D as a Must, schemes as a Should.*

> **Answer:**
>
> schemes also a must

**Q-COLOR-2.** How much **trim detail** do you want, as a woodworker? (a) Simple flat bands in the trim color. (b) A choice of profiles. (c) Wainscoting, coffered ceilings, paneling and beams too. *Recommendation: (a) for v1, then (b).*

> **Answer:**
>
> (b)

---

## 15. Views and visualization (VIEW)

- **VIEW-01** [M][C] **Plan** view per level, drawn in the usual style: filled walls, door swings, window lines, fixture symbols, room names and areas.
- **VIEW-02** [M][C] **Exterior elevations**: front, back, left, right.
- **VIEW-03** [S][D] **Interior elevations**: look straight at any wall from inside a room, which suits kitchens and built-ins.
- **VIEW-04** [M][C] **3-D orbit view** in orthographic or perspective, with the view cube [E].
- **VIEW-05** [M][D] **Dollhouse** view: roof and upper levels removed, or walls facing you hidden, so you can see in.
- **VIEW-06** [S][D] **Walk-through** at eye level.
- **VIEW-07** [S][E] Saved views, a section plane, and PNG export of a view.
- **VIEW-08** [C][D] Sunlight and shadows by time of day.

### Open questions: views

**Q-VIEW-1.** Are elevations and 3-D mainly for **looking**, or must you be able to **edit** in them too? Emmenwood Designer allows every edit in any view. *Recommendation: draw only in plan. In elevations, move and resize doors, windows and cabinets. In 3-D, select, paint and change properties.*

> **Answer:**
>
> as recommended

**Q-VIEW-2.** Which would you enjoy most: orbiting a dollhouse, walking through at eye level, or a good-looking picture of the outside? Please rank them.

> **Answer:**
>
> walk-through then outside pictures then dollhouse

**Q-VIEW-3.** What **look** do you prefer in 3-D: clean flat colors with visible edges (like Emmenwood Designer), soft shading with shadows and textures, or a hand-sketched style? *Recommendation: the first for v1.*

> **Answer:**
>
> Let's include all three, selectable

---

## 16. Dimensions and notes (DIM)

- **DIM-01** [M][D] Automatic dimensions in plan: overall size, and room sizes shown inside each room (`12' 0" × 14' 6"`).
- **DIM-02** [M][E] Show or hide all dimensions at once. Dimensions can be moved, deleted and restored, with one global text size.
- **DIM-03** [M][E] Type a new value into a dimension to change the design.
- **DIM-04** [S][D] Manual dimensions, text notes and a measuring tool.
- **DIM-05** [S][D] Floor area per level and for the whole home.

### Open questions: dimensions

**Q-DIM-1.** How much dimensioning do you want by default: only **room sizes and overall size**, or full strings along each outer wall locating every door, window and partition? *Recommendation: the first, with strings as an option.*

> **Answer:**
>
> as recommended

---

## 17. Outputs (OUT)

- **OUT-01** [M][D] Print or save as PDF a floor plan at a standard scale (e.g. 1/4″ = 1′) or fitted to the page.
- **OUT-02** [M][D] PNG image of any view.
- **OUT-03** [S][D] A simple list of rooms, areas and paint colors.
- **OUT-04** [C][E] Persistent drawing sheets with title blocks, and SVG and DXF export.

### Open questions: outputs

**Q-OUT-1.** What will you do with a finished design: enjoy it on screen, print it, share pictures, or hand it to a contractor? *Recommendation: printed plans and pictures only, without Emmenwood Designer's drawing sheets.*

> **Answer:**
>
> Printed/PNG-exported plans with elevations, PNG export of on-screen views

---

## 18. Proposed defaults

Typical US values, used until you change them. Correct any that look wrong to you.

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

---

## 19. Quality and development (NFR, DEV)

- **NFR-01** [M][E] The same baseline machine and browser as Emmenwood Designer: smooth 60 fps navigation, and edits visible in under 100 ms.
- **NFR-02** [M][D] Sized for a home of 4 levels, 60 rooms, 300 walls and 500 openings, built-ins and fixtures.
- **NFR-03** [M][E] At least 200 undo steps, no data loss after a crash, and atomic saves.
- **NFR-04** [M][E] Designs never leave the device. Strict Content Security Policy, no telemetry.
- **NFR-05** [M][E] Unit tests, geometry and file-migration tests, and Playwright tests, with the reference homes as fixtures.
- **DEV-01** [M][C][E] Biome, Wrangler, the same Mise tasks, and time-stamped release numbers.
- **DEV-02** [M][D] Apache-2.0 license (already in this repository), with compatible dependencies only.
- **DEV-03** [S][E] Design document, implementation plan and architecture decision records in `docs/`.
- **DEV-04** [S][E] GitHub Actions for checks, and deployment on a version tag.

---

## 20. Release phasing (proposed)

| Phase | Theme | Contents |
|---|---|---|
| **0: Foundation** | A familiar shell | App shell, files, undo, viewports and pen input, by the route chosen in Q-ARCH-1. Test the riskiest geometry: wall joins and an automatic roof |
| **1: Floor plan** | Draw a one-story home | Walls, rooms, doors, windows, room sizes and areas, printing. A basic 3-D view |
| **2: Whole house** | Make it a house | Levels, stairs, simple roof, exterior elevations, dollhouse view |
| **3: Interiors** | Make it yours | Paint and trim, floor finishes, cabinets, fixtures, interior elevations |
| **4: Extras** | More fun | Walk-through, image tracing, exterior finishes, porches, dormers, saved color schemes |

### Open questions: phasing

**Q-PHASE-1.** Does this order suit you, and at the end of **which phase** would you call it v1? In particular, would you rather have colors and kitchens (Phase 3) **before** upper floors and roofs (Phase 2)?

> **Answer:**
>
> Order is fine; v1 = phase 4

---

## 21. Held for round 2

These wait for your round 1 answers. If you already have an opinion on one, add it under Q-MISC-2.

- **Walls**: exact drawing gestures, wall-join rules, what happens to a room's name and colors when it's split or merged.
- **Levels and stairs**: whether walls on different levels stay aligned when one moves, stair editing, "open to below".
- **Openings, cabinets and fixtures**: the exact list, sizes and styles of each.
- **Roofs**: how edges are chosen and edited, how wings and porches meet the main roof.
- **Colors**: where trim starts and stops, which finishes and textures to include.
- **Views**: which walls hide in the dollhouse view, walk-through controls, viewport linking.
- **Dimensions and printing**: placement rules, paper sizes, scales, title block.
- **Interface**: final menus, shortcuts, context menus and pie menus.
- **Reality hints**: which ones, and their thresholds.

---

## 22. Anything else

**Q-MISC-1.** Have you used other home-design programs (Sweet Home 3D, Chief Architect, SketchUp, Floorplanner, graph paper)? What did you like, and what drove you away?

> **Answer:**
>
> I have mostly tinkered with floor plans in free 2-D CAD. I have avoided the cost for real home modeling.

**Q-MISC-2.** Is anything important missing, or anything here you'd drop?

> **Answer:**
>
> If there are any ways to model "flow" through the house, that interests me. Also, I appreciate traditional architectural details
> ahead of modern "McMansion hell".
> 
> I would like to be able to readily model homes with an included in-law space - separate entrances, two kitchens, laundries and common spaces
> that connect to both.
> 
> I want to be able to model a whole site with detached workshop or toolshed.
