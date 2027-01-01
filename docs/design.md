# Emmenwood Home Designer: Detailed Design

| | |
|---|---|
| **Status** | Draft v0.3: regular shapes added; all review decisions (R-1 to R-12) recorded |
| **Implements** | `docs/requirements.md` v0.6 (requirement IDs are cited in brackets, e.g. [WALL-04]) |
| **Plan** | `docs/implementation-plan.md` |
| **Last updated** | 2026-12-31 |

## 0. Design decisions

The requirements didn't settle these directly. Each is explained in the section it links to, and other sections refer to it by ID.

| ID | Decision | Section | Answer |
|---|---|---|---|
| R-1 | Typing a room's width or depth moves its **right or back wall**. An arrow beside the field picks the opposite wall instead | §7.3 | Agreed |
| R-2 | **Ctrl** while dragging an outer wall moves only that wall, leaving other levels alone | §7.3 | Agreed |
| R-3 | A wall made thicker grows **inward** if it's exterior and evenly both ways if it's interior, so the house's overall size doesn't change | §5.3 | Agreed |
| R-4 | **Open to below** is a property of a room. To open only part of a room, draw a divider and mark the new room. The **room tool can also draw with dividers**, for an opening in the middle of a room | §5.4, §9.2, §15 | Agreed, with dividers in the room tool |
| R-5 | When roof pitches differ, **eaves stay level** and the overhang varies to suit. A roof can turn this off | §8.3 | Agreed |
| R-6 | Each side of a building's ground is either **level at a height** or **sloping** between its neighbors. Two level sides of different height meet in a retaining step | §9.7 | Agreed |
| R-7 | One undo history covers all variants. Undoing a change in another variant **switches to it**, so nothing changes out of sight | §6.2 | Agreed |
| R-8 | Attic floor area counts only where there's at least **5′ of headroom** | §13.2 | Agreed |
| R-9 | The plan is a **purpose-made drawing** (SVG), not a top view of the 3-D model. The same drawing is used on screen and on paper | §10.2 | Agreed |
| R-10 | The **roof solver is our own code**. The well-known library for this geometry (CGAL) has a GPL license for it, which doesn't fit Apache-2.0 | §8.2 | Agreed |
| R-11 | Textures such as clapboard and brick are **computed patterns**, not image files | §10.4 | Agreed |
| R-12 | Files are guaranteed to keep opening from the **end of Phase 1** on. Before that, the format may change freely | §14.1 | Agreed |

---

## 1. Overview

Emmenwood Home Designer is a static, offline PWA. Everything runs in the browser, and the Cloudflare Worker only serves files [ARCH-01]. It has the same shape as Emmenwood Designer, with two differences: a layer of **derived plan data** (rooms, wall outlines, routes) between the model and the views, and a **plan drawing** that isn't 3-D at all.

```mermaid
flowchart LR
  subgraph Main["Main thread (one window = one design)"]
    UI["UI (SolidJS)"]
    Tools["Tools, input,<br/>snapping"]
    Store["Model store<br/>Immer commands, undo"]
    Derive["Derived plan data<br/>wall graph, rooms, outlines"]
    Plan["Plan drawing<br/>(SVG primitives)"]
    Render["3-D renderer<br/>(Three.js)"]
    Persist["Files, autosave"]
  end
  subgraph Worker["Worker"]
    Eval["Evaluator<br/>walls, roofs, trim, cabinets"]
    Kernel["manifold-3d"]
    Flow["Walk grid<br/>routes, traffic"]
    Lines["Hidden-line<br/>elevations"]
  end
  UI --> Store
  Tools --> Store
  Store --> Derive --> Plan
  Store -- patches --> Eval
  Eval --> Kernel
  Eval -- meshes --> Render
  Eval --> Lines
  Store -- patches --> Flow
  Flow --> Plan
  Flow --> Render
  Store --> Persist
```

**Layering rules** [ARCH-05]:

- `model/` and `derive/` are pure data and pure functions, with no DOM, Three.js or WASM. Both threads use them.
- `geometry/` uses the kernel interface only, and `geometry/kernel/manifold.ts` alone imports manifold-3d [ARCH-04].
- `render/`, `plan/` and `ui/` read the store and change the model only through **commands**.

The requirements' principles [DP-01 to DP-07] decide any doubtful case. In practice they mean: a command never refuses a change because it's impractical, only when it can't be carried out, and defaults come from data files that lean traditional.

---

## 2. Technology and copied code

The stack is Emmenwood Designer's, at the same versions to start with: TypeScript (strict), SolidJS 2, Vite, Bun, Mise, Three.js, three-mesh-bvh, manifold-3d, Comlink, Immer, Valibot, vite-plugin-pwa, Biome, Playwright and Wrangler [ARCH-02, ARCH-03, DEV-01]. Nothing was added to it [DEV-02].

Emmenwood Designer is about 45,000 lines of source. I checked which parts depend on its woodworking model. The infrastructure mostly doesn't, and the feature code nearly all does [ARCH-07].

| Copy | Modules | Work needed |
|---|---|---|
| **Nearly as is** | `commands/store.ts` (undo, previews), `persistence/`, `input/` (navigation, pen, pie), `geometry/kernel/`, `ui/measure/`, `ui/shell/`, `ui/menubar/`, dialogs base, `render/views.ts`, `render/viewCube.ts`, `app/pwa.ts`, prefs, palettes, `scripts/`, CI | Rename; swap the model type |
| **Adapt** | `render/renderer.ts`, `sceneSync.ts`, `picking.ts`, `section*.ts`, `ui/viewport/`, `ui/overlay/`, `tools/tool.ts` and `host.ts`, `snapping/`, `app/actions.ts`, `model/parse.ts` and `format.ts`, `outputs/drawing/hlr.ts`, `outputs/sheets/primitives.ts` and `paper.ts` | Keep the structure, replace the part-specific pieces |
| **Reuse as data** | `sherwin-williams.json`, `species.json` (colors) | None |
| **Leave behind** | Joints, hardware, collisions, shaping, linked copies, cut lists, cutting diagrams, sheet editor, DXF | — |

Each copied file starts with a comment naming its origin and commit, so later fixes can be compared across the two projects.

---

## 3. Repository layout

```
src/
├── app/           # session, actions, preferences, palettes, files, PWA
├── model/         # types, schema, migrations, units, parse, format, ids
├── derive/        # wall graph, rooms, wall outlines, level outlines, room graph
├── commands/      # store, and one file per area: walls, openings, roofs, cabinets…
├── geometry/
│   ├── kernel/    # copied
│   ├── walls/ openings/ roofs/ stairs/ trim/ cabinets/ fixtures/ site/
│   └── evaluate.ts
├── flow/          # walk grid, path finding, traffic, sightlines
├── hints/         # one small rule per file
├── worker/        # worker entry, evaluation cache, flow and line services
├── plan/          # plan drawing: model → primitives → SVG
├── render/        # 3-D renderer, looks, picking, walk mode
├── tools/ snapping/ input/
├── outputs/       # print pages, PNG, room list, elevations
├── persistence/
├── ui/            # shell, tree, properties, viewport, dialogs, toolbar
└── data/          # styles, sizes, profiles, finishes, palettes
tests/  e2e/  docs/adr/
```

---

## 4. Units and entry

- Every length is a float64 in **inches** [UNIT-01], and angles are in degrees. The comparison tolerance is 0.001″.
- **Display** [UNIT-02]: `formatLength(value, 'feet' | 'inches')`. Feet style gives `12' 6"`, and `12' 6 1/2"` where needed, to 1/16″. Inch style gives `24"`. A value between sixteenths gets Emmenwood Designer's `+` or `−` mark.
- **Entry** [UNIT-06]: the existing parser already reads feet and inches, fractions and arithmetic. It gains one argument, the **default unit** for a bare number. In a feet field, `12` is 12′, `12.5` is 12′ 6″ and `12 6` is 12′ 6″. Any typed mark wins.
- **Field kinds** are named (`roomSize`, `wallThickness`, `cabinetWidth`…) and carry the default unit, slider range, slider stop and arrow step [UNIT-03, UNIT-05]:

| Field kind | Bare number | Slider range | Slider stop | Arrow |
|---|---|---|---|---|
| Room and wall length | feet | 0–40′ | 6″ | 1″ |
| Heights (ceiling, sill, eave) | feet | 0–20′ | 3″ | 1″ |
| Doors, windows, cabinets | inches | 0–96″ | 1″ | 1/4″ |
| Thicknesses, trim | inches | 0–12″ | 1/4″ | 1/16″ |
| Site distances | feet | 0–300′ | 1′ | 1″ |

As in Emmenwood Designer, the maximum grows to 1.5× the current value.

---

## 5. Document model

### 5.1 File, design and variants

```ts
interface MnhdFile { format: 'mnhd'; formatVersion: number; appVersion: string; design: Design; thumbnail?: string }

interface Design {
  id: string;
  meta: { title: string; notes: string; created: string; modified: string };
  settings: DesignSettings;              // snaps, dimension text size, hint switches
  variants: Record<VariantId, Variant>;  // complete, independent copies [FILE-08]
  variantOrder: VariantId[];
  assets: Record<AssetId, Asset>;        // tracing images, shared by all variants [FILE-07]
  colors: Record<ColorId, PaintColor>;   // colors in use, copied from palettes [COLOR-02]
}

interface Variant {
  name: string;
  site: Site;
  buildings: Record<BuildingId, Building>;
  schemes: { interior: SchemeSet; exterior: SchemeSet };  // [COLOR-09]
  suites: Record<SuiteId, { name: string; tint: string }>; // [SUITE-02]
  routines: Record<RoutineId, Routine>;                    // [FLOW-03]
  savedViews?: Record<ViewId, SavedView>;                  // [VIEW-09]
}

interface Routine { name: string; times: number /* a week */; stops: Stop[]; hidden?: true }
```

- **Duplicating a variant** copies the `Variant` object. IDs only need to be unique within a variant, so they stay the same. That also lets two variants be compared item by item later.
- Tracing images are held once in `assets`, scaled down to at most 4,096 px and stored as WebP. Otherwise three variants would triple the file.

### 5.2 Buildings and levels

```ts
interface Building {
  name: string; kind: 'house' | 'garage' | 'workshop' | 'shed' | 'other';
  place: { x: number; y: number; angle: number; floorZ: number }; // on the site [SITE-03]
  levels: Record<LevelId, Level>; levelOrder: LevelId[]; firstFloor: LevelId;
  roofs: Record<RoofId, Roof>; dormers: Record<DormerId, Dormer>;
  stairs: Record<StairId, Stair>; platforms: Record<PlatformId, Platform>; // decks, porches, balconies
  style?: StyleId;                       // the last one applied [TRIM-03]
}

interface Level {
  name: string; ceiling: number; floorThickness: number;
  nodes: Record<NodeId, { x: number; y: number; on?: WallId }>;
  walls: Record<WallId, Wall>;
  openings: Record<OpeningId, Opening>;
  rooms: Record<RoomId, Room>;
  items: Record<ItemId, Item>;           // cabinet runs, fixtures, equipment, size rectangles
  notes: Record<NoteId, Note>;
  dims: DimStore;                        // changes to generated ones by key, and the user's own
  tracing?: TracingImage;                // its picture is in the design's `assets`
}
```

- Everything in a building uses the building's **own coordinates**. A rotated garage is stored square, and only `place` knows its angle. Editing it turns the plan's camera, not the data.
- Level heights aren't stored as absolute numbers. They add up from the first floor (Z = 0): each level is its ceiling height plus the floor thickness above it [LEVEL-01, UNIT-04].

### 5.3 Walls

```ts
interface Wall {
  a: NodeId; b: NodeId;
  kind: 'exterior' | 'interior' | 'half' | 'railing' | 'divider' | 'glazed'; // [WALL-03, 07, 08, 12]
  thickness?: number; height?: number;   // override the kind's defaults
  line: 'left' | 'center' | 'right';     // which part of the wall the node line follows
  finishes?: Record<string, Finish>;       // accent walls, "left/<room>" [COLOR-03]
}
```

- A wall is **one straight run**, as the user drew it. Tees and crossings don't split it in the file.
- **The node line** follows the outside face of an exterior wall and the center of an interior one [WALL-14]. This keeps overall house sizes on whole snaps, makes walls on different levels line up by their outside faces, and lets thickness change without moving the house (R-3).
- A **tee** is a node with `on` set to the wall it sits on. Its coordinates are always stored too. Commands keep them up to date, so nothing has to be solved when a file is opened.

### 5.4 Rooms

```ts
interface Room {
  seed: { x: number; y: number };        // a point inside, used to find the room's outline
  name: string; use: RoomUse;            // 'kitchen', 'bedroom', 'hall'…
  ceiling?: number; ceilingShape: 'flat' | 'vaulted' | 'arched'; // [LEVEL-05, LEVEL-07]
  floorOffset: number; openToBelow: boolean;                      // [LEVEL-10, LEVEL-06]
  suite?: SuiteId | 'shared'; privacy?: 'public' | 'private' | 'service'; // [SUITE-02, FLOW-06]
  finishes: Partial<Record<Role, FinishRef>>; trim?: RoomTrim;
}
```

Room **outlines are derived** from the walls (§7.1). The record holds only what the user chose. `use` comes from the name where it can ("Bedroom 2" → bedroom), and it drives the hints, suites and default privacy.

### 5.5 Openings, cabinets, items and stairs

```ts
interface Opening {
  host: { wall: WallId };
  at: number;                            // distance along the wall to the opening's center
  width: number; height: number; sill: number;
  head?: 'arched' | 'segmental';         // flat if left out; the arch is within the height [OPEN-06]
  type: DoorType | WindowType | 'cased' | 'bay';
  style?: DoorStyle | GarageStyle;       // plain if left out
  grille?: Grille;                       // of windows
  hinge: 'start' | 'end';                // the end of the wall that the hinges or pocket are nearer to
  swing: 'left' | 'right';               // the side it opens toward, looking along the wall
  sidelights?: 'both' | 'hinge' | 'latch'; transom?: true; // within the width and height
  bay?: { depth: number; angle: number }; // of a bay window; 24 in and 45° if left out
}

interface CabinetRun {                   // [FIX-01, FIX-12]
  type: 'cabinets'; name: string;
  x: number; y: number; angle: number;   // its middle; at 0 its back is up on the plan
  width: number; depth: number; height: number; z: number;
  kind: 'base' | 'wall' | 'tall' | 'island' | 'vanity';
  units: CabinetUnit[];                  // from the left as you face them; they add up to the width
  style?: CabinetStyle;                  // else its room's, else the home's
}
interface CabinetUnit {
  id: string; width: number; pinned?: true; style?: CabinetStyle;
  content: { kind: 'cabinet'; front?: FrontNode; sink?: SinkType; shape?: CustomShape }
         | { kind: 'appliance'; type: ApplianceType } | { kind: 'corner' | 'filler' | 'gap' };
}
type FrontNode =                         // a front divided freely [FIX-13]
  | { split: 'rows' | 'columns'; sizes: (number | null)[]; parts: FrontNode[] }  // null shares the rest
  | { fill: 'door' | 'glass' | 'drawer' | 'shelves' | 'open' | 'panel'; hinge?: 'left' | 'right' };  // over 24 in, two doors

interface Stair {                        // [STAIR-01..06]
  from: LevelId; shape: 'straight' | 'L' | 'U'; turn: 'left' | 'right';
  x: number; y: number;                  // the middle of the first step's front
  angle: number; width: number; tread: number;
  split?: number;                        // steps up to the landing; halfway if left out
  sides: { left: Side; right: Side };    // 'auto' | 'closed' | 'railing' | 'open'
  under?: StairId;                       // the stair above whose place and shape it takes
  drop?: number;                         // outdoor steps: how far down to the ground
}
```

- An ordinary cabinet and a **custom one use the same type**: a unit with a freely divided front, and optionally a `CustomShape`. Saved ones go into a personal library in the browser, as Emmenwood Designer's assemblies do.
- Items store a position and an angle, against a wall or not. After each command, a run whose back or end touched a wall that moved goes along with it, and one whose length changed is filled again (`commands/cabinetFollow.ts`).

### 5.6 Roofs, dormers and platforms

```ts
interface Roof {                         // [ROOF-01..03, ROOF-07]
  name: string; level: LevelId;          // rests on top of this level
  outline: { seed: Vec2 } | { points: Vec2[] };  // the open part of the level around a point, or its own
  pitch: number; upper?: { pitch: number; height: number };  // two pitches: gambrel, mansard
  overhang: number; levelEaves: boolean; thickness: number; raise: number;
  kind: 'solid' | 'glass';
  edges: Record<EdgeKey, RoofEdge>;      // only what differs from the roof's own
  lost?: Record<EdgeKey, RoofEdge>;      // settings whose wall is gone
}
interface RoofEdge {
  type?: 'slope' | 'gable' | 'none';     // 'none' = meets a taller wall
  pitch?: number; upper?: { pitch: number; height: number } | 'none';
  raise?: number; overhang?: number;     // eaves higher than the others; its own overhang
}
interface Dormer { roof: RoofId; edge: EdgeKey; along: number; up: number; width: number; wallHeight: number; type: 'gable' | 'shed' | 'hip'; pitch: number; windows: {…} }
interface Chimney { from: LevelId; x: number; y: number; angle: number; width: number; depth: number; top?: number }
```

`EdgeKey` is the **ID of the wall under the edge** (plus a number if one wall makes two edges). That's what lets a customized roof adapt: when a wall moves, its key and settings go with it. When a wall is deleted, its settings have no edge, and the roof is flagged [ROOF-07].

The store follows up after **every** command (`commands/roofFollow.ts`), as part of the same undo step. Each setting finds its edge by its walls, or else by an edge in the same place; otherwise it's put aside in `lost`, listed in Problems and in the roof's properties until the user accepts it. A roof moves up when a level is put on top of it. The sides of a drawn outline go along with the walls they lie on, and a side across from one keeps its distance, so a porch keeps its depth.

### 5.7 Site

The site holds the north angle, latitude, optional lot outline, ground heights, paving (a strip with a width, or an outline, with a surface), beds, lawn, hedges, fences and plants [SITE-04 to SITE-06, SITE-08].

---

## 6. State, commands and undo

### 6.1 Store

Emmenwood Designer's store is copied: one immutable model, changed only by commands through Immer, with 200+ undo steps [NFR-03], drag previews that commit as one step, and patches sent to the worker and autosave [ARCH-05].

### 6.2 Variants

- The **active variant** is part of the window's session, not the model, so switching isn't an undo step.
- Commands take the active variant's ID. The worker mirrors only that variant and is re-sent the model when it changes.
- An undo entry records which variant it touched. Undoing it switches to that variant first (R-7).
- The **Variants** dialog lists them with their floor area, to name, show, duplicate and delete. It also brings whole parts of another variant into the one being edited: buildings, the site, color schemes or routines (`bringParts`). Since copies keep their IDs, a building that's in both replaces the one here. Smaller things go over the clipboard, and Enter puts them right where they were.
- Shift+V flips to the next variant. The views stay where they are, so a difference stands out.

### 6.3 After every wall change

Wall commands finish with the same three steps inside the same undo step:

1. **Tidy the nodes**: merge nodes at the same point, attach ends that touch a wall, and drop zero-length walls.
2. **Match up the rooms** (§7.2).
3. **Match up the roof edges** and note any lost settings (§5.6).

Each preview of a drag starts from the model as it was when the drag began. Rooms that briefly merge halfway through a drag therefore don't lose their names.

### 6.4 Copy, mirror and paste

Copying collects the chosen items and what they depend on, and gives them new IDs. A room brings its walls, openings, cabinets and finishes. Mirroring reflects coordinates and swaps left with right: hinges, stair turns, run directions, and which face a wall's node line follows. Results are never linked [FILE-10]. The clipboard holds `{"mnhd-clipboard": 1, …}` JSON, so the same path works between variants and between windows [FILE-05].

---

## 7. Walls and rooms

### 7.1 From walls to rooms

`derive/wallGraph.ts` runs per level and is remembered by reference, so only a changed level is worked out again:

1. **Split** each wall run at its tees and crossings into **segments**.
2. **Order** the segments around each node by angle.
3. **Trace the faces** by always taking the next segment clockwise. Each closed face is a room, and the outer face gives the level's **outline**. A new upper level can copy that outline's walls [LEVEL-03]. Dividers take part here but have no thickness. A closed loop that touches nothing else, such as a gallery opening or a closet in the middle of a floor, is a **room within a room**: the outer room gets a hole, which its area, floor, finishes and seed point all respect.
4. **Offset**: the inside edge of a room is the intersection of its walls' inner faces. That polygon gives the clear sizes and the floor area [WALL-05, WALL-11].

Each segment has exactly one room (or the outdoors) on each side. This settles which paint, trim and siding belong where [COLOR-05].

**Wall outlines in plan** [WALL-02, WALL-09]: at each node, the left face of one segment is intersected with the right face of the next. The segments then meet in miters at any angle, with no overlap. Very sharp corners (under about 20°) are cut square, as a carpenter would. A wall's loose end that stops inside another wall's body counts as meeting it at its line, and two ends that nearly meet make one mitered corner; the stored nodes don't change.

### 7.2 Keeping rooms' identities

After a change, the new faces are compared with the old rooms by overlapping area [WALL-13]:

- One room, one face: it keeps its record, and the seed moves to the new middle.
- **Split**: the largest face keeps the record. The others get new records with new names and the same finishes.
- **Merged**: the room with the largest area wins.
- A room whose walls no longer close is dropped with its settings. Undo brings it back.

### 7.3 Moving walls

Dragging a wall by a distance *d* [WALL-04]:

- Its line shifts by *d*. Each end node slides along the **neighboring wall's direction**, so the neighbors keep their angles and only change length.
- A neighbor in the same straight line moves along. With **Ctrl**, it stays, and a short connecting wall fills the jog (R-2).
- Tees on the moving wall slide along their own walls. Openings keep their distance from the nearer end, and are flagged if the wall becomes too short for them.
- **Other levels** [LEVEL-09]: outer walls whose outside faces lie on the same line and overlap in length move together, unless Ctrl is held. A match carries on from level to level, so a whole side moves as one, and all levels stop where the first of them has to.
- The drag stops before a neighbor would reach zero length.

**Typed room sizes** move the right or back wall by the difference (R-1). For rooms that aren't rectangular, each wall's own length is typed instead.

### 7.4 Wall solids

Each segment becomes one solid: its plan outline extruded, minus its openings, trimmed under the roof (§8.4). Every segment runs from the bottom of its own floor's structure up to the ceiling, so siding is continuous from level to level, also where an upper level reaches out over the one below. Floors then only fill the rooms. Where a wall rises over a lower roof beside it, that part of its face is siding, though there's a room below. A glazed wall becomes posts, rails and panes instead [WALL-12].

**All walls go through the kernel**, even plain ones. ARCH-04 left this open. Emmenwood Designer's measurements settle it: 500 boards with 288 joints took about 0.4 s in total, and one edited part well under 1 ms (its ADR 0001). A second, faster path for plain walls would add code and save nothing noticeable.

---

## 8. Roofs

This is the riskiest part of the project. The method below is sound on paper, but **it hasn't been tried yet**. Phase 0 exists largely to prove it.

### 8.1 The idea

A roof edge isn't really a "gable" or a "hip". It's a line that **moves inward as you go up**, at some speed:

| Edge | Inward speed as height *z* rises |
|---|---|
| Sloping (hip or eave) with pitch *p* : 12 | 12 / *p* |
| Gable, or meeting a wall | 0 (it goes straight up) |
| Higher eave | 0 until its eave height, then 12 / *p* |
| Gambrel or mansard | 12 / *p₁* up to the break height, then 12 / *p₂* |
| Shed roof | One sloping edge, and the other three at 0 |

Every roof type in the requirements is the same calculation with different speeds [ROOF-01, ROOF-02, ROOF-05]. The paths traced by the corners are the hips, valleys and ridges.

### 8.2 The solver

This is a weighted straight skeleton, built by sweeping upward:

1. Start with the overhang outline at the lowest eave.
2. Find the next height at which something happens: an edge shrinks to nothing, an inside corner runs into an opposite edge and **splits** the outline, or a speed changes (an eave starts, a pitch breaks).
3. Move all corners up to that height, record the roof faces swept out, repair the outline, and repeat until nothing is left.

A house has tens of edges, not thousands. Simple methods that compare every pair are fast enough, and clear code matters more.

**Known hard cases**, each with a fixed rule and a test:

- Neighboring edges in a straight line with different speeds: a small vertical step appears between them.
- Several events at the same height, as in every symmetrical house: they're handled as one group, in a fixed order.
- Two parallel edges meeting: this makes a level ridge.
- Nearly simultaneous events: heights within the tolerance are merged.
- Nothing left that slopes: if only straight-up edges remain around an area, it can never close. The editor flags the roof and says which edge needs a slope.

**Checks after every solve**: seen from above, the faces cover the outline exactly once (their areas add up), every corner lies on its faces' planes, and no face points down. If a check fails, the roof is drawn as a flat lid at the eave and flagged [NFR-06].

### 8.3 Overhangs and level eaves

The outline is moved out by each edge's overhang, and the slope is carried down past the wall. With one overhang and two pitches, the eaves would end at different heights, which looks wrong. So by default the overhang of the steeper edge is reduced until the eaves are level (R-5). The bearing point, where the slope crosses the wall's outside face, stays at the wall's height.

### 8.4 Several roofs, dormers and walls

Each roof gives two solids:

- **Layer**: the roof itself, the solver's surface with its thickness, including overhangs.
- **Room under it**: the space below the layer, inside the walls, down to the foot of the walls it stands on. (Stopping at the attic floor would leave a crossing roof's overhang hanging in the rooms below.)

The building's roofs are then **all layers joined, minus all the rooms under them, minus the rooms of the levels above**.

- Two crossing roofs form **valleys** with nothing left poking through inside [ROOF-03].
- A **dormer** is a small roof with three small walls. The subtraction opens the main roof behind it, and cuts the dormer's roof off where it enters the main one [ROOF-04]. No special case is needed.
- A porch or wing roof stops at the wall of the taller part [ROOF-05].
- **Walls** under a roof are drawn tall, then cut by the underside, so gable walls rise to meet it. They reach into the roof by 1/4″, so that no light shows between them. A wall rises only to roofs whose walls it's part of, not to a neighbor's overhang. A dormer's walls start at the underside of the roof they stand on.
- **Chimneys** are subtracted from the layers they pass through. By itself a chimney ends 2 ft above everything within 10 ft of it.
- A dormer's place is stored along its edge and in from it. How far it runs back follows from where the main roof gets higher than its own; one that never does is flagged as too tall. New ones are sized to the room below the ridge. Its windows are a number, a type and a size, spread evenly over its front, rather than openings placed one by one: a dormer has room for one row.

### 8.5 Automatic roofs

**Add roof** looks at what part of each level has no level above it. Each such area gets a roof with the default pitch and overhang. Edges against a taller wall are set to "none", and the other edges to the chosen kind: gable (on the short ends), hip, shed or flat. A flat roof is a shed roof pitched 1/4 : 12.

The part is found again at every change from a point inside it (`derive/regions.ts`): the level's outline minus that of the level above, each edge keyed by the walls along it. In plan the eaves are dashed; ridges, hips, valleys and pitches show while roofs are worked on. Each roof is one mesh of its own, cut where roofs before it and the rooms under others are, so that it can be clicked and only changed roofs are made again. **H** lifts all roofs off in 3-D.

**Drawing** a rectangle with the roof tool makes a roof with an outline of its own, for a wing or a porch [ROOF-03]. Its sides move onto the outside of walls within 9″. A side that lies on the outside of a wall meets that wall. A side inside the building, all of it, joins another roof: it's a gable that reaches halfway into the part beyond, and the other roof's room cuts off what's too much, so that valleys come out right. A porch starts out at 3:12 and 12″ lower, below the windows upstairs. In plan every line shows only where no other roof is higher, and valleys between roofs are where their planes cross.

A **glass roof** is drawn twice from the same cut solid: thin panes, and the solid cut down to strips along the edges of its faces and up the slopes, every 30″. Rooms under it have no ceiling, and glazed walls get glass gables [ROOF-05].

---

## 9. Other geometry

Every piece is evaluated in the worker and cached by a **key** made from its inputs, as in Emmenwood Designer. Identical windows share one mesh.

### 9.1 Openings

Each opening gives the wall a **cutter** (rectangular or arched) and a **unit**: frame, sash or panels, grilles, glass and casing. `derive/units.ts` makes the unit for each style from a few areas of panels, planks or glass that share one arch, so every style works with every top; the names and usual choices are in `data/openingStyles.ts` [OPEN-01 to OPEN-06]. Sidelights and a transom make the opening larger, so that the door keeps its size. A **bay** (`derive/bay.ts`) cuts a wide opening and adds angled wall pieces, a window in each, and a small roof from the same roof solver. It has a seat at its sill, or a floor of its own if the sill is at the floor. A room's area doesn't count it [OPEN-08].

### 9.2 Floors, ceilings and open spaces

- **Floors**: the level's outline, minus stairwells, minus rooms open to below. A room with a floor offset gets its own slab [LEVEL-10].
- **Ceilings** [LEVEL-07]: *flat* is a surface at the room's ceiling height. A room's height is measured from the level's floor, and a floor above limits it to the level's own ceiling; a hint says so. Ceilings are only drawn from below, so that one can look into rooms from above. *Vaulted* is the underside of the roof, cut to the room's outline so it can be painted by room. *Arched* is a barrel vault along the room's longer direction, whose middle is at the ceiling height.
- **Open to below** [LEVEL-06] (R-4): a room marked this way has no floor, and there's no ceiling beneath it.
  - Its edges get a railing where they're dividers next to a floor. Four dividers in the middle of a room make a gallery. Edges with a wall don't.
  - It's left out of the level's floor area, and the walk grid treats it as closed.
  - It isn't tied to the room below. If a change leaves it over more than one room, a hint says so.
- **Attics** [LEVEL-08]: a level marked `attic` is inside the roof of the level below, always on top, and only one per building. The roof trims its walls, floors and ceilings; its gable walls carry on from those below. Knee walls are ordinary half walls. Its plan shows the roof over it, so that dormers can be placed there.

### 9.3 Stairs

Steps = floor-to-floor height ÷ 7 3/4″, rounded up, which gives the exact step height [STAIR-01]. The opening above is the part of the stair with less than 6′ 8″ of headroom, extended to the full width [STAIR-02]. A basement stair takes its position and shape from the one above (`under`) until it's moved [STAIR-06]. Placing a stair on one of the next level links them. `derive/stairs.ts` works a stair out once, and the plan, 3-D and picking all use that. A plan is cut 4 ft up: a stair is solid below the cut and dashed above, and the level above shows what's in its opening. An opening is only in the floor; walls over it are the user's own. Railings, newels and balusters are made in `derive/railings.ts` and shared with lofts, porches and decks [STAIR-03]; styles come with the style data. A side that's "auto" gets a railing wherever no wall stands beside it, and so do the edges of the opening above, except where one steps off. Outdoor steps are a straight stair with a `drop`: they go from the ground up to a floor, stay at the door when they get deeper, and get railings from 30″ on [STAIR-05].

### 9.4 Trim

- A **profile** is a small 2-D outline in `data/profiles.ts`, drawn for a size. Trim is that outline swept along a path, mitered at corners (`geometry/sweep.ts`). It needs no solid cutting [TRIM-01]. It goes around the square ends of walls and the steps between thicker and thinner ones too.
- `derive/trim.ts` walks around each room's inside edge and breaks the path at doors, dividers, stairs, openings in the floor and chimneys, and at cabinets [TRIM-02]. What a room has is its own choice, the home's, or the usual one: classic baseboards and casings, and no crown. Garages, porches and workshops have flat casings only. Crown needs a level edge, so vaulted, arched and attic rooms have none.
- **Casings** belong to the door or window and differ by side, as the rooms do. Some have a header, or a sill board with an apron.
- **Wall treatments** (chair rail, wainscoting with raised or flat panels, board and batten, beadboard, tile, picture rail) are sweeps plus boards laid out evenly between doors, and lower under windows (`derive/treatments.ts`) [TRIM-04]. A room has one, up to a height, and any of its walls can have another or none. Boards are plain blocks, made without cutting (`geometry/boards.ts`).
- **Ceilings** (`derive/ceilingWork.ts`): beams evenly across or along the room, coffers in both directions with half a beam at the walls, and a tray, whose lowered edge follows the walls [TRIM-05]. Crown and wall treatments then end under the edge. Under a vault or an arch, beams tie the walls together, and there are no coffers or trays.
- **Exterior trim** (corner boards, frieze, eave moldings, shutters, columns, entry surround) follows the outline, the eaves and the openings [TRIM-06].
- A **style preset** is one data entry (`data/styles.ts`) naming profiles, sizes, door, window, cabinet and column styles, outdoor materials and colors by role, and the shape of the roof [TRIM-03]. The `style.apply` command puts the chosen parts of it on a building in one step. The colors become a scheme with the name of the style, so that the user's own is kept. The roofs change only when asked for, since that starts their edges over; porch, glass and flat roofs stay. The building remembers its `style`, and the doors, windows, porches and roofs drawn later start out in it.

**Outside** (`derive/outsideTrim.ts`) [TRIM-06]. A building has an optional `outside`: the casings outdoors, the widths of corner boards, of a water table at the foot of the first floor and of a belt course between floors, a frieze with a molding and dentils, shutters, and the surround of the entry. What's left out isn't there. Boards follow the outlines of each level. The frieze follows the roofs: level with a molding along the eaves, and along a gable as a board that goes up with the slope. Shutters are half as wide as their window, so that they could close, and a window has them only where there is room on both sides; windows over 4′-6″ have none. The entry is the outer door on the front of the first floor that is nearest to the middle; under a porch roof it keeps a plain casing. One window or door can differ (`Opening.shutters`, `Opening.surround`).

### 9.5 Cabinets

- **Filling a run** [FIX-12]: fixed units (appliances, sinks, anything you've sized) keep their width. The rest is filled with standard widths from 9″ to 36″ in 3″ steps, preferring few, equal units. A filler strip takes what's left. Dropping in a range removes the unpinned units it covers and refills on both sides.
- **The tool** (`tools/cabinet.ts`): drag along a wall for a run, or click for one cabinet. Runs stop at corners, doors, other runs, and for wall cabinets at windows too. Over a refrigerator there's a low, deep one. Sinks and appliances go into the run they're brought to; elsewhere they make a run of one. A click on a selected run chooses one of its cabinets, and so does its front view in the properties.
- **Corners**: where one run stands in front of the end of another, that end is a blind corner unit. It comes and goes by itself. A corner cabinet takes its place, from the tool or from the buttons at an end that's in a corner of the room (`cornersOf`), and the run on the other wall makes room for it.
- **Fronts** are built from the `FrontNode` tree and a `CabinetStyle`: Shaker, raised panel, beaded inset, slab or glass doors, inset or overlay, with or without a crown on wall and tall cabinets [FIX-02, FIX-13]. The style is the cabinet's own, or else the run's, the room's or the home's. 
- **Custom cabinets** [FIX-13] are ordinary ones with a `CustomShape`: their own height or depth, front corners cut off, a sloped top given by three heights, or a front across a corner with a leg along the other wall. That front goes straight across, or for a **lazy Susan** it follows both walls, with a folding door, and round shelves on a pole that show when it's open or has glass doors. `derive/cabinetShape.ts` gives their sides and outline, which the counter, crown, plan, picking, trim and walk grid follow. Boards carry the planes that cut them, and `geometry/boards.ts` cuts them without the kernel, since a cut block stays convex. "Fit under the ceiling" finds the three heights from the roof (`derive/ceilingAt.ts`).
- **Dividing a front** (`derive/frontEdit.ts`) splits a part into rows or columns, sizes it, or takes it out. **Saved cabinets** are kept in the browser's preferences, and offered by the cabinet tool under "My cabinets".
- **Countertops** run along the whole run and around corners, meeting the next run's. Sinks and ranges cut them [FIX-01]. Every cabinet is a piece of boards, and only the counter goes through the kernel.

### 9.6 Fixtures, equipment and size rectangles

Each kind has a data entry with its usual size (`data/fixtures.ts`) and a small generator (`derive/fixtureParts.ts`) that gives its parts in 3-D and its symbol in the plan at any size [FIX-03, FIX-05, FIX-06, FIX-09]. The fixture tool (**V**) puts its back to the wall, and dashes the free space that's usual in front of it. Outside of rooms it stands on the ground. Kitchen and laundry appliances [FIX-04] are cabinet units, so a counter goes on over a dishwasher and a run makes room for a range; by themselves they're a run of one. Bookcases, window seats, closets and islands are kinds of cabinet runs, with fronts of their own. Size rectangles exist only in the plan and the walk grid [FIX-07].

### 9.7 Ground

- Each side of a building's bounding rectangle is *level at a height* or *sloping* (R-6) [SITE-08]. A walk-out basement is: back level at −8′, both sides sloping, front level at 0.
- The ground is a function of the place, not a set of points, so no triangulation library is needed (`geometry/land.ts`). Straight out from a side, it keeps that side's height; around a corner it turns from one side's to the other's; between buildings, nearer ones count for more. Every building is level at the site's base until it's told otherwise. Walking, steps, the figure and the elevations all ask the same function.
- The kernel splits a flat sheet finely and moves its points up and down. Paving, beds and lawn are cut out of each other first, so they never fight for the same place. In the flat case nothing is split.
- Two level sides of different height meet in a step that melts into a bank farther out, held by a short stone wall.
- The 3-D views show a yard of 40 ft around everything, filled with earth, so that in an elevation the ground hides what's below it. **View → Ground** takes it away. While walking it goes on to the horizon. It's too steep to walk where it rises more than it goes along.
- Foundation walls appear by themselves: the lowest level's walls continue down to the ground.

**Siding and roofing** are materials too, with patterns computed in the shader (`render/surfaces.ts`) [ROOF-06]. Their rows run level: around the house by the height over the site, and up a roof along its slope. Kind and color are separate. A material marked `paint` keeps its pattern when paint is put on it, and another siding keeps the color (`over()` in `derive/finishes.ts`), so the finish `{kind: "material", id, color?}` can hold both. Siding is clapboard and roofs are asphalt shingles until something else is chosen.

### 9.8 Buildings, decks and porches

- Every building goes through the same evaluation, so an outbuilding can do whatever the house can [SITE-01, SITE-02].
- The **site plan** (**Shift Y**, or the list of buildings) is the plan view with the site's own coordinates and no level. Buildings are dragged, and turned about their middles; the gaps to the nearest ones show, and sides line up. A second click goes inside. The tree and properties work as usual (`tools/siteSelect.ts`, `plan/sitePlan.ts`) [SITE-03].
- What's outdoors is one list, `site.features`: strips (driveways and paths) and outlines of a surface, fences and hedges, plants, and the lot. One tool draws them all (**Y**). Later ones lie on top of earlier ones and are cut out of them. Fences are made of panels that step with the ground, and equal panels share a mesh. Walking goes around fences, hedges and trunks [SITE-04 to SITE-06].
- **Print** offers the site plan too, with the north arrow, at scales down to 1/32″ = 1′ [SITE-06].
- A **platform** (deck, porch or balcony) is an outline at a height, attached to a level. `derive/platforms.ts` works out which stretches of its edge are open, by the outer walls of its level, and what stands there: columns up to whatever is over them (a roof, or a balcony on a higher level) with a beam on top, an odd number of bays so that the middle stays free, and railings from one to the next. A porch has a wall down to the ground, and a deck has posts. A roofed porch adds an ordinary `Roof` with the same outline; while the two outlines are equal, moving, resizing and deleting the porch takes the roof along. Outdoor steps that end at an open edge go up to it (`StairPlan.flush`), and the railing leaves room for them. For walking, platforms are part of their level's sheet [SITE-07].

---

## 10. Views

### 10.1 Viewports

The viewport system is Emmenwood Designer's: one canvas divided into viewports, navigation, view cube, layouts and animated view changes. A viewport now shows one of three kinds:

| Kind | Drawn by | Editing [VIEW-11] |
|---|---|---|
| **Plan** (a level, or the site) | SVG drawing | Everything |
| **Elevation** (exterior side, or interior wall) | 3-D renderer, orthographic | Move and resize openings and cabinets |
| **3-D** (orbit, dollhouse, walk) | 3-D renderer | Select, paint, properties |

A new window shows one large plan [UI-08]. An **interior elevation** [VIEW-03] (**Shift W**) looks square at one side of a room, picked by what's selected, and `‹ ›` turn to the next one. Everything nearer than a few feet from the wall is cut away, with the same cut as a section: just past the cabinets, so an island doesn't hide them. The view is as wide as the room is at the cut, and a mask covers all that isn't in the room (`derive/wallViews.ts`). The wall is remembered by a place in front of it, so it's found again when walls move. In the plan a line marks the cut. A **section** is an upright cut [VIEW-09]. It's drawn on the plan as a line with arrows for the way you look, which suits a house better than Emmenwood Designer's plane on a face; a level cut is what the dollhouse view is for. The line is in the site's coordinates and belongs to the window, not the design. Every view but the plan leaves out what's before it: the shaders drop those points, and `geometry/slice.ts` closes each solid that's cut, from its own triangles, so no kernel is needed and the cut follows a drag. **Saved views** are in the file, in their variant: the camera, the building and level, what was hidden, and the section.

- **Exterior elevations** face the chosen building's sides squarely, whatever its angle on the site. They show every building, or only that one [VIEW-02]. Doors and windows are dragged along and up, and catch on the lines of the others on that side, on every level; the chosen one has a handle on each side (`tools/facade.ts`) [VIEW-11].
- **Looking inside** [VIEW-05] has two switches for 3-D views, which also go together: **Dollhouse** leaves out all that's above the chosen level with its ceilings, and **Hide walls facing you** leaves out the outer walls on the viewer's side as the view turns.
- **Orbit** works as in Emmenwood Designer [VIEW-04]. **Outside pictures** are two ready-made cameras, eye level from the street and bird's eye, exported as PNG [VIEW-07]. They look at the front of the chosen building from a little to the right, and fit it as it looks in perspective (`fitAround`).
- In an **interior elevation**, doors and windows are dragged as in the exterior ones, and so are cabinets and fixtures: along the wall, an end, or a line between two cabinets, by the plan's own tools with the pointer put where it would be in the plan; and up and down, one way at a time (`tools/wallItems.ts`) [VIEW-11].
- A **human figure**, 5′ 8″ tall, stands beside the front door when it's turned on (View menu), and is dragged along an elevation or over the floors and the ground in 3-D. It's a flat outline that turns to face each view, and it's also in pictures, printed elevations and saved views. It's part of the view, not the design [FIX-08].
- **Two variants side by side** [FILE-11]: the second of two views becomes another variant's plan. All plans share a frame, so they pan and zoom together. It's only to look at, and derived on the main thread, so the worker still holds one variant. It shows the same building and level by ID, or else the same kind of building and as many floors up (`app/twin.ts`).

### 10.2 The plan drawing

A plan isn't a view from above. Doors have swing arcs, walls are cut and filled, and stairs have arrows. So `plan/` builds it as a drawing (R-9) [VIEW-01]:

```ts
type Prim = { id: EntityRef; layer: PlanLayer; style: StyleClass } &
  ({ kind: 'path'; d: PathOp[] } | { kind: 'text'; at: Vec2; text: string; size: number; rotate?: number });
function planPrimitives(level: DerivedLevel, options: PlanOptions): Prim[];
```

- Each item's primitives are **remembered separately**. Moving one wall redraws that wall, its neighbors and two rooms, not the house.
- Pan and zoom change **one transform** on the SVG group and rebuild nothing. Line widths and text sizes stay constant on screen.
- **Picking** is worked out from the model, not from SVG elements. Pen hover tolerance is then under our control, and overlapping items can be cycled.
- Screen and paper use the same primitives with different style sheets: blueprint, dark on white, and print [UI-09].
- Layers: tracing image, level below (faint), floors and tints, items, walls, openings, stairs, dimensions, names, flow, hints [LEVEL-02].

### 10.3 The 3-D scene

- One mesh and one set of edge lines per piece (wall segment, window, cabinet run…), with geometry shared by key. Hiding a level, lifting the roof or hiding the walls that face you only toggles pieces [LEVEL-04, VIEW-05].
- **Surfaces, not materials.** Every vertex carries the number of a **surface slot**, such as "north wall, kitchen side". A small table in a texture gives each slot its color and pattern. Painting a wall changes one table entry, and switching a color scheme rewrites the table [COLOR-08, COLOR-09]. No geometry is rebuilt, so both are immediate.
- Glass is drawn in a second, transparent pass.

### 10.4 Three looks

All three draw the same geometry with different shaders [VIEW-08]:

- **Clean**: flat colors, light shading by direction, visible edges.
- **Shaded**: sun, sky light and shadows, with computed patterns for clapboard, shingles, brick, stone, tile and wood (R-11) [ROOF-06, COLOR-06]. The sun's position comes from the date, time, latitude and north arrow [VIEW-10] (`derive/sun.ts`, by the sun's own time: it's highest at noon). `render/daylight.ts` keeps one shadow map of 4,096 dots a side, as seen from the sun and just large enough for all that casts shadows. It's drawn anew only when something that casts them, the sun, or what a view leaves out changes, so looking around costs nothing. Glass lets the sun in and shows the sky. There are no edge lines and no grid, and the ground goes on to the horizon. A wall seen from inside its room stays clean, since it's a drawing. The look, the month and the hour are the user's while they work, and a saved view keeps them.
- **Sketch**: paper behind everything, thin uneven washes of the colors, hatching on the sides away from the light, and edges in pencil (`render/strokes.ts`). Each edge is drawn twice, a little bent and past its ends. How it bends goes by the place of the edge in its piece, so that lines don't crawl while one looks around; how much is in pixels, so that it looks the same at every zoom. The strokes use the same lists of edges as the clean look, as instances of one bent line. Edges too short to see fade out, and the lawn runs out into the paper.

### 10.5 Walking

- Eye height is 5′ 6″. **Click a spot** on the floor to glide there by the walk grid's shortest route (§11), so you go through the doorway rather than the wall. **W A S D or arrows** walk directly. Dragging looks around [VIEW-06].
- **Clicking a door** goes through that door, never round by another one. If something's in the way behind it, you go up to it and are told. Clicking a wall goes up to it, on your side. The wheel takes a step. Left and right arrows turn; Shift is faster.
- Walls, cabinets and fixtures stop you, using the same grid, and you slide along them. Stairs and level changes come from the grid's height [VIEW-12].
- Doors within 4′ open. Their leaves are pieces of their own (`derive/doorMoves.ts`): they turn, fold, slide into the wall or roll up.
- A small plan in the corner shows your position and direction. Clicking it jumps there. The level you're on becomes the chosen one, so a plan beside the 3-D view follows you.
- `app/walker.ts` holds where you are and what time, clicks and keys do to it, without the screen. Walking is a tool like the others: Esc goes back to the view from before. A saved view can be a place in the house. Outdoors there's a plain lawn and sky until the site comes.

### 10.6 Picking and painting

Picking uses Emmenwood Designer's method (three-mesh-bvh, with a tag per triangle). The tag gives the surface slot, so the **Paint tool** knows it has hit the kitchen side of the north wall. A click paints the room's walls. **Ctrl+click** paints only that surface [COLOR-03, COLOR-08].

### 10.7 Elevations as drawings

On screen, elevations are ordinary 3-D views. For paper, `outputs/hiddenLines.ts` turns them into clean lines, in a worker of its own [OUT-01]. It isn't Emmenwood Designer's method, which splits every edge where another crosses it: here each edge starts whole, and the faces in front of it take away what they cover, nearest first. Edges indoors are gone after a wall or two, so nothing has to be sorted out beforehand. A large colonial (80 × 40 ft, two floors, 138 doors and windows, 46,000 triangles) takes about 0.12 s a side. The drawing adds the ground, the overall width and height, and the height of each floor (`outputs/elevation.ts`). An **interior elevation** is drawn the same way from the pieces of its level: they're cut off before the wall, with the faces of the cut added so that nothing shows through, and the lines end at the room. It has the widths of the cabinets, their heights, and the size of the room (`outputs/wallElevation.ts`). The print dialog offers every wall with cabinets or fixtures, and the one that's on screen.

---

## 11. Flow

One structure serves routes, walking, tight spots and the traffic map: a **walk grid** per level with 3″ cells [FLOW-01]. A 60′ × 40′ level is about 38,000 cells, which is small. One can walk beneath the steps of a stair that are 7′ 6″ or more over the floor, which matters where a basement stair comes up under the main one.

- A cell is open if it's on a floor and not in a wall, cabinet, fixture or size rectangle. Doors are open. One that's narrower than a body with some room is passed sideways, along its middle, and one with stairs across it is listed as a problem (`derive/doorway.ts`). Each cell also stores its distance to the nearest obstacle, which is the **clearance**.
- Every stair has a grid of its own, with some of the floor before and after it, and so has the ground outside (6″ cells or larger, to 40′ round the buildings). They're linked at one place each: before and after a stair, and outside each outer door that's near the ground. So one route can climb, leave by the back door and end in the workshop.
- A step of up to 16″ needs no stairs. In an attic, a cell needs 5′ of headroom.
- **Routes** [FLOW-02] use A\* for a body 20″ wide, preferring some clearance, followed by pulling the path straight. The result has its length, the doors passed, and the points narrower than 3′ (`flow/tight.ts`): every 3″ along the way, the free floor straight across it. What's beside a door, or where one stops, doesn't count. The width is right to within a cell.
- **Routines** [FLOW-03] chain routes through named stops (`flow/routines.ts`). A stop is a room, a door or a thing (`refrigerator`), so it survives redesign. Of several things of a kind, the one that's nearest to walk to counts, or the one in the room that was clicked. One that's gone is left out and shown as gone. Each routine has how often a week it happens. Lengths are shown for each variant.
- **Traffic map** [FLOW-04] (`flow/traffic.ts`): each routine adds its times a week to the cells near its path, less the farther off, without going through walls. Lines of equal traffic make up to four bands, so a busier way is wider and darker.
- They're worked out a moment after a change, one variant at a time, and only while the routes tool or the traffic map shows them (`app/flow.ts`). Leg by leg takes some milliseconds, so they need no worker.
- **Room graph** [FLOW-05]: rooms joined by openings and dividers, from §7.1. It also answers the **suite** and **public/private** questions [SUITE-04, FLOW-06], such as "can the in-law suite reach the laundry without crossing the main bedrooms?" `derive/roomGraph.ts` makes it from doors, dividers and stairs; the outdoors is one of its places. Garage doors are a way too, but windows and railings aren't. **Suites** are named in the variant, and a room is in one, shared, or in none. They're set up in one dialog with all the rooms, or room by room in the properties, and the plan tints them. A suite is hinted at only if there's another: its own entrance can lead through a porch or a garage, and a range makes a room a kitchen as well as its name does. Nothing in the model limits a building to one kitchen, entrance or laundry [SUITE-01], and areas are totaled by suite and shared space [SUITE-03].
- **Public and private** [FLOW-06]: a room is public, private or for service by its use, until the user says otherwise (`derive/privacy.ts`), and the plan can tint rooms by that instead of by suite. Guests start at the front door and stay indoors. A public room that they can only get to through a private one is hinted at, and so is a house whose bathrooms are all behind bedrooms. Halls, porches and stairs aren't places one goes to, so a hall behind a bedroom is fine.
- **Sightlines** [FLOW-07]: the area in sight from a point, with all doors open (`flow/sight.ts`). Rays go to every corner of what's in the way, and just past it: solid walls between their doors, and things taller than one's eyes. One looks over half walls and through glass walls, but not out of windows. The status bar tells how much of each room is in sight, and names the private ones. Enter looks from the front door.
- **The bubble diagram** [FLOW-05] draws the room graph of one building (`derive/bubbles.ts`): a row for each step from the front door, bubbles as large as their rooms, tinted by who they're for, and lines for doors, openings and stairs. Rooms are ordered by the middle of their neighbors, so few lines cross. A click goes to the room.
- **Kitchen triangle** [FLOW-08]: straight distances between the fronts of sink, range (or cooktop) and refrigerator, on the plan and in the room's properties while a kitchen, or a cabinet in it, is selected. Of two sinks, the one that makes the shortest way counts (`derive/triangle.ts`).

`flow/grid.ts` builds the grid when it's first asked for, and only for changed levels. The sample house and garage take about 20 ms, and a route up the stairs about 50 ms, so it doesn't need the worker.

---

## 12. Colors and schemes

A surface's finish is found in this order [COLOR-09, COLOR-10]:

1. the surface's own override
2. its room's setting for that role
3. the active scheme's color for that role
4. the built-in default.

Pieces carry the first two with each surface (`derive/finishes.ts`), and the renderer looks up the rest as it draws. So another scheme changes no piece. Doors and windows have their own trim and leaf on each side, so a front door can be red outside and white inside, and each room has its own trim.

**What a click paints** (`app/painting.ts`): walls, ceilings and floors in their room; trim, doors, siding and the roof everywhere, by changing the scheme; and a surface that has its own color, only itself. Ctrl paints only the surface, and Shift swaps the two reaches: walls everywhere, or trim in one room. The view shows the result while pointing. Paint goes through glass.

- **Interior roles**: main wall, accent, ceiling, trim, doors, floor, cabinets, island, counter. A room can override any of them, trim included [COLOR-04, COLOR-07].
- **Exterior roles**: siding, second siding, trim, shutters, front door, garage door, roof, chimney, foundation, deck. A floor has one of three roles by the use of its room: ordinary, wet or work floors.
- A `Finish` is a paint color, a role (an accent wall follows the scheme), or a **material** from `data/materials.ts`: Emmenwood Designer's woods, tile, carpet, stone and countertops, with fixed colors. Sherwin-Williams stays a separate file, loaded when first needed [COLOR-01].
- **Patterns** (boards, tiles, hexagons, herringbone, marble and so on) are drawn already in the clean look. A slot has two entries in the table: its color and mark, then the pattern's number and second color. The shader works the pattern out from the place on the piece, and fades it to an even color when it's too small to see. Wood shows boards on floors and ceilings only.
- Switching schemes is a command, so it can be undone. Hovering over a scheme's name previews it. The schemes, indoors and outdoors, are under the paint in the right pane, with a color for each role. A new scheme starts as a copy.

---

## 13. Hints, dimensions and output

### 13.1 Hints

Each hint comes from a small pure function in `src/hints/`, over one level with what's derived from it, or over the whole design. A hint has a kind, the items it concerns and a message [HINT-01]. They're worked out a moment after a change, never during a drag, and results go to the problems drawer with a mark of their own. A whole house takes a few milliseconds, so they need no worker. Daily routines that squeeze through less than 3′, or have no way, are hinted at too; their routes are remembered until the walls change. Dismissals are stored in the design's settings by kind and item IDs, and settings switch off whole kinds, or all [HINT-02]. The "McMansion" kind is off until one asks for it [HINT-03], so the settings also list kinds that are on. It looks at the side of a house that has the front door: more than three gables (a row of dormers counts once), more than two kinds of windows, windows without room for shutters beside others with them, and columns more than 14 times as high as wide (20 for plain posts). Shutters here always fit their windows, so "too narrow" became "no room for real ones".

Some choices that the table in the requirements leaves open: a **tight passage** is a hall's usual width, or the space in front of floor cabinets. A **door** hits what its swing covers, and also what stands within 18″ of the doorway. A **window** is also covered by a lower roof that rises in front of it. A **span** is measured to walls, and rooms with only a line between them are one space; ceiling beams and coffers count as support. An **outer wall upstairs** can stand out up to 2′ over the wall or posts below, as a jetty does.

Things that are actually **broken** (an opening off the end of its wall, a roof that couldn't be solved, lost roof settings) use the same drawer with a warning mark, and can't be switched off.

### 13.2 Dimensions and areas

- **Room labels**: name, clear size and area. A room that isn't rectangular shows its largest width × depth, marked "max" [DIM-01, DIM-05]. Labels that don't fit shrink, and then drop the size. They keep clear of stairs and chimneys, unless the user has put them there. The area includes a bay that has a floor, but not one with a seat (`derive/floorArea.ts`). A label dragged out of its room gets a leader. Labels don't move outside by themselves: they'd land on other rooms and dimensions.
- **Overall** dimensions run outside the house. The optional full strings run in three rows, as on a builder's plan: openings, wall positions, overall [DIM-06].
- Dimensions are generated, and only changes to them are stored (moved, deleted), using stable keys as in Emmenwood Designer [DIM-02]. Double-clicking one types a new value, which runs the wall-move command [DIM-03]. Manual dimensions, notes and the measuring tool are adapted [DIM-04].
- **Attic area** counts only where the headroom is at least 5′ (R-8). The label says "usable", and a dashed line in the plan shows where that begins (`derive/headroom.ts`).

### 13.3 Printing and export

- **Pages** are SVG in paper inches, built from the plan primitives, with a small title line, scale bar and north arrow [OUT-01]. Scales: 1/8″, 3/16″, 1/4″, 3/8″, 1/2″ and 1″ = 1′, the largest of these that fits (the usual choice), or filling the page. The paper turns by itself if the drawing fits better that way. The tracing image isn't printed.
- **The presentation page** [OUT-05] is a choice in the same dialog: all that's ticked goes on one page (`plan/presentation.ts`), as in an old catalog. A picture of the house from outdoors, its front and a short list of areas come first, then the plans, the other sides and the walls from inside. All drawings have one scale, the largest at which the rows still fit, found by trying; the paper turns if that makes it larger. Lettering is smaller on small paper. The picture is made for the page, in the sketch or the shaded look whatever the screen shows, and a sketch's cream paper becomes white and fades out at the edges.
- A print window sets the paper with CSS `@page`, and the system's dialog does the rest [OUT-06]. Chrome's own **Save as PDF** should follow the page's size, whereas the Windows PDF printer may offer only its own list of papers. This needs checking with 24″ × 36″ on your machine in Phase 0, because the answer decides which one Help recommends.
- **PNG of a drawing**: the page SVG drawn onto a canvas at 150 or 300 dpi. Line widths are scaled with it, because the drawing's lines don't grow with their SVG. **PNG of a view**: drawn at about twice its size on screen, on white, without the grid and highlights [OUT-02].
- **Room list** [OUT-03]: rooms, sizes, areas, suites and what walls, ceiling, trim and floor are painted, and then each paint color with where it's used, under the active schemes. It's shown first, and then printed on letter paper, sideways, or saved as CSV (`outputs/roomList.ts`).

---

## 14. Files, windows and deployment

### 14.1 Files

Opening, saving, atomic writes, changed-on-disk checks, recent files, windows, autosave and recovery are copied [FILE-01 to FILE-04, NFR-03]. New files start blank or from a starter house, which is an ordinary bundled `.mnhd` file, `public/templates/starter.mnhd` [FILE-06]. `scripts/homes.ts` draws it with the tools and saves it. It opens as a new design, in this window if nothing is drawn yet, and like any older file it's migrated when the format changes. Files are plain JSON, with optional gzip. A design with large tracing images is saved compressed by default.

The format is validated by Valibot and migrated step by step [FILE-02]. The promise that **old files keep opening** starts at the `phase-1` tag, which is when you might first draw something worth keeping (R-12). A sample file is frozen at each format version from then on.

### 14.2 Deployment

An assets-only Worker at `home-designer.emmenwood.com`, with the same security headers and update prompt [ARCH-01, ARCH-06, NFR-04]. CI and tagged deployment are copied too [DEV-04], and architecture decisions are recorded in `docs/adr/` [DEV-03]. Browser storage is separate from Emmenwood Designer's, so palettes move between the two by export and import.

---

## 15. User interface

- **Themes** [UI-02]: Emmenwood Designer's styles refer to colors by name, such as `--c-navy-900`, about 230 times, and it has some 66 fixed color values in its code. Copied UI is converted to names by **purpose** (`--surface`, `--text`, `--border`, `--accent`), with one set of values per theme. This is done **as the code is copied**, since adding it later would touch every file again.
- **Tooltips** [UI-07] are the app's own (`ui/Tooltip.tsx`, from Emmenwood Designer): an element's `data-tip` text, after 600 ms of hovering with a mouse or pen, over dialogs too. A press, key, scroll or leaving hides it. `title` attributes aren't used, as the browser would show its own.
- **Selector** [UI-04]: three drop-downs at the top of the drawing area: variant, building, level.
- **Tools and keys** [UI-05, INPUT-04]: view keys as in the requirements, plus:

| Key | Tool | Key | Tool |
|---|---|---|---|
| Esc | Select | W | Wall |
| O | Room | D | Door |
| N | Window | A | Stairs |
| C | Cabinet run | K | Paint |
| M | Measure | E | Dimension |
| J | Note | U | Size rectangle |
| V | Fixtures | | |
| S / Shift+S | Section | G | Walk |
| Page Up / Page Down | Level up / down | Ctrl+D / Ctrl+Shift+D | Duplicate / mirrored copy |

  In walk mode, W A S D walk instead. Esc leaves it.
- **Wall and room tools** [WALL-01]: click for each corner or drag one wall, and Enter or a click on the first corner finishes. The room tool drags a rectangle and reuses walls it lands on. The toolbar sets what it draws: exterior walls, interior walls or **dividers** (R-4). A divider rectangle in the middle of an upstairs room, marked open to below, makes a gallery.
- **Regular shapes** [WALL-15] are an option of the room tool, beside the rectangle: **6 or 8 sides**.
  - You drag from the **middle** outward, or click the middle and type the width. The width is between opposite sides. As everywhere, it's measured to the outside faces of exterior walls and to the clear space inside interior ones [WALL-11].
  - One side starts parallel to the grid, and a key turns the shape by half a side. For a hexagon that's the same as a quarter turn. For an octagon it puts a corner, not a side, at the front.
  - The middle and the width snap, but the corners **never do**. They're worked out from the middle and stored unrounded. Rounded to 6″ or 1″, the roof faces would miss each other at the peak (in the Phase 0 trial, by about 6″ for whole feet and 1″ for whole inches).
  - The result is ordinary walls, and nothing remembers that they were a regular shape. Dragging one wall makes the shape irregular, as it would any other room.
- **Tools** use the copied tool interface: small state machines with a prompt, hover, drag, keys and typed entry. While drawing walls, digits set the length, **Tab** switches between length and angle, **X** switches between the outside, the center and the inside [WALL-14], and Shift turns snapping off [WALL-06].
- **Snapping order**: node > wall end > on a wall > lined up with another wall > 90° and 45° > grid. A wall counts in its **whole thickness**, a little past both faces, and the point goes to its node line. One aims at the face one sees, which is up to 7″ from the line.
- **Drawing by the inside** [WALL-14]: the points are the corners of the clear space, and snap to faces and inside corners instead of node lines. The walls go around it and are stored like any others, by the outside face or the center (R-3). A side that lies on a wall's face uses that wall. A line of walls doesn't show which side the space is on until it turns. So its earlier walls are moved to the other side with the next one, in the same undo step.
- **Navigating while drawing** [INPUT-01]: the middle button or upper switch pans and zooms while the left button or pen tip stays down, and between clicks. The press keeps its place in the plan, not on the screen, so panning alone never counts as a drag. The tool gets the pointer's new place after each change of the view, and Ctrl isn't passed on to it meanwhile. Alt pans instead of orbiting while anything is in progress.
- The tree, properties pane, menus, pie menus and reference card follow Emmenwood Designer with new contents [UI-01, UI-03, UI-06, UI-07, INPUT-01 to INPUT-03].

---

## 16. Performance

| Budget | Target | How it's met |
|---|---|---|
| Pan and zoom the plan | 60 fps | One transform; nothing rebuilt |
| Drag a wall in plan | 60 fps preview | Only affected primitives are rebuilt; the 3-D view may lag by a few frames |
| Orbit and walk, clean look | 60 fps | About 2,000 pieces at full size; geometry shared by key |
| One edit, plan and 3-D | < 100 ms | Worker evaluation cached by key |
| Paint a surface or switch schemes | < 50 ms | Table entries only |
| Solve a building's roofs | < 50 ms | Few edges, few solid operations |
| Open the largest design | < 2 s | Active variant only |

Emmenwood Designer **missed its 100 ms edit target** (110–160 ms), and the time went on the interface catching up, not on geometry. Most of it was dimensions, the tree and properties all updating at once. Here, from the start, dimensions belong to the per-item plan primitives, and the tree and the views you aren't working in update a frame later.

A generated benchmark at the size of NFR-02 is checked in each phase [NFR-01, NFR-02].

**At the end of Phase 2**, with five houses of 80 × 40 ft (65 rooms, 690 doors and windows, 230,000 triangles) in a test browser without a graphics card: opening took about a quarter of a second, a roof 1 ms, and moving a window 10–40 ms of the program's own time until the 3-D view had it, or up to 100 ms with the test browser's slow drawing. Doors and windows of one kind share their description, and how far each piece reaches is remembered. The program's own work for a frame that shows everything is about 10 ms of the 16.7 there are. Frames per second can only be judged on a real computer.

**At the end of Phase 4**, at the full size of NFR-02 (5 buildings, 100 rooms, 500 walls, and 1,000 doors, windows, cabinets and fixtures), which `?demo=large` opens: with the plan alone, opening took 0.3 s, and moving a window or a wall, changing a roof and undo 50 to 95 ms until they showed. With 3-D beside it, opening took 1.5 s, and an edit 0.6 to 0.75 s in the same test browser without a graphics card. About 60 to 90 ms of that is the program's own work, and the rest is the browser drawing in software. Hints took 160 ms after each edit, until they looked only at what's near each other. A file with three such variants has 2 MB, and is written and read in under 0.1 s. `e2e/fullSize.spec.ts` measures this again on each run.

---

## 17. Testing

| Level | What it covers |
|---|---|
| Unit | Parsing, commands, undo, room matching, moving walls, run filling, scheme lookup |
| Property tests | Random wall layouts: rooms plus walls fill the outline exactly. Random roof outlines and pitches: the checks in §8.2 |
| Geometry | Every generator gives closed, valid solids of the expected size |
| Drawings | Plan and elevation SVG snapshots of the reference homes |
| Files | One frozen sample per format version |
| End to end | Playwright with real pointer and pen events, as in Emmenwood Designer |
| Reference homes | All six are drawn with the tools in `tests/homes/`: nothing may be broken, no hint may be left, everything has to build, and one has to be able to walk into the rooms. `scripts/homes.ts` saves the last three in `samples/` |
| By hand | Pen feel, printing, and whether a house **looks right**, which only you can judge |

[NFR-05]
