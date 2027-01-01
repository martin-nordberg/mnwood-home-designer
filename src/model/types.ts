/**
 * The document model (design §5). Lengths are inches and angles are degrees [UNIT-01], in
 * right-handed, Z-up coordinates with the house's first floor at Z = 0 [UNIT-04].
 *
 * It grows with each phase. Files are only promised to keep opening from the `phase-1` tag on
 * (decision R-12).
 */

export type Id = string;
export type VariantId = Id;
export type BuildingId = Id;
export type LevelId = Id;
export type NodeId = Id;
export type WallId = Id;
export type RoomId = Id;
export type OpeningId = Id;
export type DimId = Id;
export type NoteId = Id;
export type AssetId = Id;
export type ItemId = Id;
export type UnitId = Id;
export type StairId = Id;
export type RoofId = Id;
export type DormerId = Id;
export type ChimneyId = Id;
export type ViewId = Id;
export type ColorId = Id;
export type SchemeId = Id;
export type SuiteId = Id;
export type RoutineId = Id;
export type FeatureId = Id;
export type PlatformId = Id;

export interface MnhdFile {
  format: "mnhd";
  formatVersion: number;
  appVersion: string;
  design: Design;
  /** A small picture for the recent-files list, as a data URL. */
  thumbnail?: string;
}

export interface Design {
  id: Id;
  meta: { title: string; notes: string; created: string; modified: string };
  settings: DesignSettings;
  /** Complete, independent copies [FILE-08]. IDs are unique only within one. */
  variants: Record<VariantId, Variant>;
  variantOrder: VariantId[];
  /** Tracing images. Variants share them, so a copy of a variant doesn't double the file. */
  assets: Record<AssetId, Asset>;
  /** The paint colors in use, copied from the palettes [COLOR-02]. */
  colors: Record<ColorId, PaintColor>;
}

export interface PaintColor {
  id: ColorId;
  /** The palette it came from; empty for a free color. */
  palette: string;
  number: string;
  name: string;
  hex: string;
}

/** What a surface is, for color schemes [COLOR-09]. */
export const INTERIOR_ROLES = [
  "wall",
  "accent",
  "ceiling",
  "trim",
  "door",
  "floor",
  "wetFloor",
  "workFloor",
  "cabinet",
  "island",
  "counter",
  "tile",
  "beam",
  "hardware",
  "appliance",
  "fireplace",
] as const;
export const EXTERIOR_ROLES = [
  "siding",
  "siding2",
  "outTrim",
  "shutter",
  "frontDoor",
  "garageDoor",
  "roof",
  "masonry",
  "foundation",
  "deck",
] as const;
export type InteriorRole = (typeof INTERIOR_ROLES)[number];
export type ExteriorRole = (typeof EXTERIOR_ROLES)[number];
export type Role = InteriorRole | ExteriorRole;

/** What a surface is painted or made of. A role takes what the scheme says [COLOR-10]. */
export type Finish =
  | { kind: "paint"; color: ColorId }
  | { kind: "role"; role: Role }
  /** Wood, tile and so on, from `data/materials.ts`. */
  | {
      kind: "material";
      id: string;
      /** Painted: siding, brick and so on. */
      color?: ColorId;
    };
export type Finishes = Partial<Record<Role, Finish>>;

/** A finish for each role; the usual one where there's none [COLOR-09]. */
export interface Scheme {
  name: string;
  finishes: Finishes;
}

export interface SchemeSet {
  schemes: Record<SchemeId, Scheme>;
  order: SchemeId[];
  active: SchemeId;
}

export interface Asset {
  name: string;
  /** Pixels. */
  width: number;
  height: number;
  /** A WebP picture as a data URL. */
  data: string;
}

export interface DesignSettings {
  /** Snap while drawing walls, and while adjusting [UNIT-05]. */
  drawSnap: number;
  adjustSnap: number;
  dimTextSize: number;
  /** Dimensions along the outer walls to each opening and partition [DIM-06]. */
  fullDims: boolean;
  hints?: HintSettings;
}

/** Hints that aren't wanted [HINT-02]. */
export interface HintSettings {
  off?: true;
  /** Kinds, and single hints. Those that this version doesn't know are kept. */
  kindsOff?: string[];
  /** Of those that are off until one asks for them [HINT-03]. */
  kindsOn?: string[];
  dismissed?: string[];
}

export interface Variant {
  name: string;
  site: Site;
  buildings: Record<BuildingId, Building>;
  buildingOrder: BuildingId[];
  /** Colors indoors and outdoors change separately [COLOR-09]. */
  schemes: { interior: SchemeSet; exterior: SchemeSet };
  /** Parts of the home for different people [SUITE-01]. */
  suites?: Record<SuiteId, Suite>;
  /** In the order they were saved [VIEW-09]. */
  /** Who walks where, and how often [FLOW-03]. */
  routines?: Record<RoutineId, Routine>;
  savedViews?: Record<ViewId, SavedView>;
}

/** Somewhere that one goes: a room, a door, or the nearest thing of a kind [FLOW-03]. */
export type Stop =
  | { kind: "room"; building: BuildingId; level: LevelId; id: RoomId }
  | { kind: "door"; building: BuildingId; level: LevelId; id: OpeningId }
  | {
      kind: "thing";
      /** Such as "refrigerator"; see `derive/roomContents.ts`. */
      what: string;
      /** In this room, while it has one. */
      in?: { building: BuildingId; level: LevelId; id: RoomId };
    };

export interface Routine {
  name: string;
  /** A week. */
  times: number;
  stops: Stop[];
  /** Left out of the plan and of the traffic map. */
  hidden?: true;
}

export const SUITE_TINTS = ["blue", "rose", "green", "gold", "violet"] as const;
export type SuiteTint = (typeof SUITE_TINTS)[number];
export interface Suite {
  name: string;
  tint: SuiteTint;
}

/** An upright cut through the house, in the site's coordinates. What's to the left stays. */
export interface SectionLine {
  a: [number, number];
  b: [number, number];
}

export const CAMERA_KINDS = [
  "plan",
  "front",
  "back",
  "left",
  "right",
  "top",
  "bottom",
  "iso",
  "free",
  /** A wall from inside its room. */
  "wall",
  /** From someone's eyes. */
  "walk",
] as const;

/** A view as it was, with what it showed [VIEW-09]. */
/** How 3-D views are drawn [VIEW-08]. */
export const VIEW_LOOKS = ["clean", "shaded", "sketch"] as const;
export type ViewLook = (typeof VIEW_LOOKS)[number];

export interface SavedView {
  name: string;
  camera: {
    kind: (typeof CAMERA_KINDS)[number];
    /** Of a walk, where the eyes are. */
    center: [number, number, number];
    unitsPerPx: number;
    /** How the camera is turned: a quaternion. */
    q: [number, number, number, number];
    perspective: boolean;
    distance: number;
  };
  /** What was being edited. */
  building?: BuildingId;
  level?: LevelId;
  /** Levels that were hidden, as `building/level`. */
  hidden: string[];
  roofs: boolean;
  dollhouse: { above: boolean; walls: boolean };
  oneBuilding: boolean;
  section?: SectionLine;
  /** The wall that was looked at, if any [VIEW-03]. */
  wall?: { room: RoomId; at: [number, number]; look: [number, number] };
  /** Clean if left out, and when its sun shone: the day of the year and the hour [VIEW-08]. */
  look?: ViewLook;
  sun?: { day: number; hour: number };
  /** Where the human figure stood [FIX-08]. */
  figure?: [number, number, number];
}

export interface Site {
  /** The direction of north, counter-clockwise from +Y. */
  north: number;
  latitude: number;
  /** The height of the ground. Otherwise it follows from the first building [SITE-08]. */
  ground?: number;
  /** What's outdoors, from the bottom up [SITE-04 to SITE-06]. */
  features: Record<FeatureId, SiteFeature>;
}

export interface Spot {
  x: number;
  y: number;
}

export const GROUND_SURFACES = [
  "asphalt",
  "concrete",
  "gravel",
  "brick",
  "stone",
  "lawn",
  "bed",
  "mulch",
] as const;
export type GroundSurface = (typeof GROUND_SURFACES)[number];
export const FENCE_STYLES = ["picket", "privacy", "rail", "iron", "stone", "hedge"] as const;
export type FenceStyle = (typeof FENCE_STYLES)[number];
export const PLANT_KINDS = ["tree", "columnar", "evergreen", "shrub"] as const;
export type PlantKind = (typeof PLANT_KINDS)[number];

/** Something outdoors, in the site's coordinates. */
export type SiteFeature = { name: string } & (
  | { type: "strip"; surface: GroundSurface; width: number; points: Spot[] }
  | { type: "area"; surface: GroundSurface; points: Spot[] }
  | { type: "fence"; style: FenceStyle; height: number; points: Spot[]; closed?: true }
  | { type: "plant"; kind: PlantKind; x: number; y: number; width: number; height: number }
  /** The edge of the property. */
  | { type: "lot"; points: Spot[] }
);

export const GROUND_SIDES = ["front", "right", "back", "left"] as const;
export type GroundSide = (typeof GROUND_SIDES)[number];

export const PLATFORM_KINDS = ["porch", "deck", "balcony"] as const;
export type PlatformKind = (typeof PLATFORM_KINDS)[number];
export const COLUMN_STYLES = ["post", "square", "round", "craftsman"] as const;
export type ColumnStyle = (typeof COLUMN_STYLES)[number];

/** A floor outdoors, with what stands on its edge [SITE-07]. */
export interface Platform {
  name: string;
  kind: PlatformKind;
  level: LevelId;
  points: Spot[];
  /** Over the level's floor. */
  z: number;
  thickness: number;
  railing: boolean;
  /** Up to its roof, or to the railing where there's none. */
  columns: { style: ColumnStyle; width: number; spacing: number } | null;
  finishes?: Record<string, Finish>;
}

export const BUILDING_KINDS = ["house", "garage", "workshop", "shed", "other"] as const;
export type BuildingKind = (typeof BUILDING_KINDS)[number];

export const TRIM_PARTS = ["base", "casing", "crown"] as const;
export type TrimPart = (typeof TRIM_PARTS)[number];
/** A profile from `data/profiles.ts`, or "none", and its size on the wall. */
export interface TrimChoice {
  profile: string;
  size: number;
}
export type TrimSet = Partial<Record<TrimPart, TrimChoice>>;

export const STYLE_IDS = ["farmhouse", "french", "craftsman", "colonial", "plain"] as const;
/** What a house is like as a whole [TRIM-03]. */
export type StyleId = (typeof STYLE_IDS)[number];

export const SHUTTER_STYLES = ["louvered", "paneled", "board"] as const;
export type ShutterStyle = (typeof SHUTTER_STYLES)[number];
export const SURROUND_STYLES = ["entablature", "pediment", "arched"] as const;
export type SurroundStyle = (typeof SURROUND_STYLES)[number];

/** Trim on the outside of a building. What's left out isn't there [TRIM-06]. */
export interface OutsideTrim {
  casing?: TrimChoice;
  /** The widths of boards: up the corners, at the foot of the first floor, and between floors. */
  corners?: number;
  base?: number;
  belt?: number;
  /** Under the eaves, with a profile of `CROWNS` or "none" at its top. */
  frieze?: { size: number; molding: string; dentils?: true };
  shutters?: ShutterStyle;
  /** Around the front door. */
  entry?: SurroundStyle;
}

export const WALL_TREATMENT_KINDS = [
  "chair",
  "wainscot",
  "shaker",
  "board",
  "bead",
  "tile",
  "picture",
] as const;
export type WallTreatmentKind = (typeof WALL_TREATMENT_KINDS)[number];
export const CEILING_TREATMENT_KINDS = ["beams", "coffers", "tray"] as const;
export type CeilingTreatmentKind = (typeof CEILING_TREATMENT_KINDS)[number];
/** What comes down from a ceiling [TRIM-05]. */
export interface CeilingTreatment {
  kind: CeilingTreatmentKind;
  depth: number;
  /** Between beams; of a tray, the width of its edge. */
  spacing: number;
  /** Beams along the longer way, instead of across it. */
  turned?: true;
}
/** What walls have on them, up to a height [TRIM-04]. */
export interface WallTreatment {
  kind: WallTreatmentKind | "none";
  height: number;
}

export interface Building {
  name: string;
  kind: BuildingKind;
  /** On the site [SITE-01]. Everything inside the building uses its own coordinates. */
  place: { x: number; y: number; angle: number; floorZ: number };
  /**
   * The ground along each side, over the site's, or "slope" between its neighbors. Level all
   * around if it's left out [SITE-08].
   */
  ground?: Record<GroundSide, number | "slope">;
  levels: Record<LevelId, Level>;
  /** From the bottom up. */
  levelOrder: LevelId[];
  /** The level whose floor is at the building's zero. */
  firstFloor: LevelId;
  stairs: Record<StairId, Stair>;
  roofs: Record<RoofId, Roof>;
  dormers: Record<DormerId, Dormer>;
  chimneys: Record<ChimneyId, Chimney>;
  platforms: Record<PlatformId, Platform>;
  /** The style it was last given. What's drawn next goes by it. */
  style?: StyleId;
  /** What differs from the usual trim [TRIM-01]. */
  trim?: TrimSet;
  outside?: OutsideTrim;
  /** The style of the cabinets [FIX-02]. */
  cabinets?: CabinetStyle;
}

/** A second pitch from a height above the walls on: gambrel and mansard roofs [ROOF-05]. */
export interface UpperPitch {
  pitch: number;
  height: number;
}

/** What's set for one edge of a roof. Everything else is as for the roof [ROOF-02]. */
export interface RoofEdge {
  /** "none" meets a taller wall. */
  type?: "slope" | "gable" | "none";
  pitch?: number;
  /** "none" has one pitch, on a roof with two. */
  upper?: UpperPitch | "none";
  /** Its eaves are this much higher than the others. */
  raise?: number;
  overhang?: number;
}

export interface Roof {
  name: string;
  /** It stands on the walls of this level. */
  level: LevelId;
  /** The part of the level around a point, or an outline of its own. */
  outline: { seed: { x: number; y: number } } | { points: { x: number; y: number }[] };
  /** Rise in 12. */
  pitch: number;
  upper?: UpperPitch;
  overhang: number;
  /** Steeper sides get less overhang, so that all eaves end at one height (R-5). */
  levelEaves: boolean;
  /** Measured straight down. */
  thickness: number;
  /** Above its usual place on the walls. */
  raise: number;
  kind: "solid" | "glass";
  /** By the wall under the edge, so that they go along when it moves [ROOF-07]. */
  edges: Record<string, RoofEdge>;
  /** Of its own [COLOR-10]. */
  finishes?: Record<string, Finish>;
  /** Settings whose walls are gone, until the user has seen it [ROOF-07]. */
  lost?: Record<string, RoofEdge>;
}

export const DORMER_TYPES = ["gable", "shed", "hip"] as const;

/** A small house on a slope of a roof [ROOF-04]. */
export interface Dormer {
  roof: RoofId;
  /** The key of the edge its slope starts from. */
  edge: string;
  /** Its middle, along the edge, and its front, in from the outside of the wall. */
  along: number;
  up: number;
  width: number;
  wallHeight: number;
  type: (typeof DORMER_TYPES)[number];
  pitch: number;
  /** In its front wall, evenly spaced. */
  windows: { type: SashType; count: number; width: number; height: number; grille?: Grille };
  finishes?: Record<string, Finish>;
}

export interface Chimney {
  /** The level it starts on. */
  from: LevelId;
  x: number;
  y: number;
  angle: number;
  width: number;
  depth: number;
  /** Its top above the building's zero. Otherwise it clears the roofs around it. */
  top?: number;
  finishes?: Record<string, Finish>;
}

export const STAIR_SHAPES = ["straight", "L", "U"] as const;
export type StairShape = (typeof STAIR_SHAPES)[number];

/** "auto" has a railing where no wall stands beside it. */
export const STAIR_SIDES = ["auto", "closed", "railing", "open"] as const;
export type StairSide = (typeof STAIR_SIDES)[number];

/** From one level up to the next [STAIR-01]. How many steps it has follows from the height. */
export interface Stair {
  from: LevelId;
  shape: StairShape;
  /** Which way it turns, going up. */
  turn: "left" | "right";
  /** The middle of its first step's front. */
  x: number;
  y: number;
  /** The way it starts to climb, in degrees counter-clockwise from +X. */
  angle: number;
  width: number;
  /** The depth of each step. */
  tread: number;
  /** How many steps up the landing is. Otherwise it's halfway. */
  split?: number;
  sides: { left: StairSide; right: StairSide };
  /** The stair of the level above whose place and shape it takes [STAIR-06]. */
  under?: StairId;
  /** Outdoor steps: how far down they go from their level, to the ground [STAIR-05]. */
  drop?: number;
  finishes?: Record<string, Finish>;
}

export interface Level {
  name: string;
  /** Default ceiling height [LEVEL-01]. */
  ceiling: number;
  /** Within the roof of the level below, which its walls and ceilings end at [LEVEL-08]. */
  attic?: true;
  /** The structure under this level's floor. */
  floorThickness: number;
  nodes: Record<NodeId, WallNode>;
  walls: Record<WallId, Wall>;
  rooms: Record<RoomId, Room>;
  openings: Record<OpeningId, Opening>;
  dims: DimStore;
  notes: Record<NoteId, Note>;
  tracing?: TracingImage;
  items: Record<ItemId, Item>;
}

export const ITEM_COLORS = ["blue", "green", "amber", "rose", "violet", "gray"] as const;
export type ItemColor = (typeof ITEM_COLORS)[number];

/** A size rectangle: stands for furniture in the plan, and nowhere else [FIX-07]. */
/** Something that stands on a level: its middle, and its size across and from front to back. */
export interface Placed {
  name: string;
  x: number;
  y: number;
  /** Degrees counter-clockwise. At 0 its back is up on the plan. */
  angle: number;
  width: number;
  depth: number;
}

/** A piece of furniture's size, in the plan only [FIX-07]. */
export interface SizeItem extends Placed {
  type: "size";
  color: ItemColor;
}

export const CABINET_KINDS = [
  "base",
  "wall",
  "tall",
  "island",
  "vanity",
  "bookcase",
  "seat",
  "closet",
] as const;
export type CabinetKind = (typeof CABINET_KINDS)[number];
export const APPLIANCE_TYPES = [
  "range",
  "cooktop",
  "dishwasher",
  "refrigerator",
  "wineCooler",
  "washer",
  "dryer",
  "ovens",
  "hood",
  "microwave",
] as const;
export type ApplianceType = (typeof APPLIANCE_TYPES)[number];
export const SINK_TYPES = ["single", "double", "farmhouse", "bar", "basin", "basins"] as const;
export type SinkType = (typeof SINK_TYPES)[number];

export const FRONT_FILLS = ["door", "glass", "drawer", "shelves", "open", "rod", "panel"] as const;
export type FrontFill = (typeof FRONT_FILLS)[number];
/** A cabinet's front, divided freely [FIX-13]. Rows go down, columns to the right. */
export type FrontNode =
  | { split: "rows" | "columns"; parts: FrontNode[]; sizes: (number | null)[] }
  /** A wide door is two. Hinges are where they fit best if it doesn't say. */
  | { fill: FrontFill; hinge?: "left" | "right" };

export const DOOR_LOOKS = ["shaker", "raised", "beaded", "slab", "glass"] as const;
export type DoorLook = (typeof DOOR_LOOKS)[number];
/** How doors and drawers look [FIX-02]. */
export interface CabinetStyle {
  door: DoorLook;
  /** Inset fronts lie in a frame; overlay fronts cover it. */
  front: "overlay" | "inset";
  /** On top of wall and tall cabinets. */
  crown?: true;
}

/** What makes a cabinet fit its spot [FIX-13]. What's left out is as the run has it. */
export interface CustomShape {
  height?: number;
  depth?: number;
  /** A sloped top: its heights at the front left, the front right and the back left. */
  top?: { left: number; right: number; back: number };
  /** Front corners cut off: so far along the front, and so deep on the side. */
  ends?: { left?: { along: number; back: number }; right?: { along: number; back: number } };
  /**
   * It goes around the corner at this end, so far along the other wall. Its front goes straight
   * across, or with a lazy Susan along both walls, with a folding door and round shelves that turn.
   */
  corner?: { side: "left" | "right"; leg: number; susan?: true };
}

export interface CabinetUnit {
  id: UnitId;
  width: number;
  /** Keeps its width when the run is filled again. */
  pinned?: true;
  content:
    | { kind: "cabinet"; front?: FrontNode; sink?: SinkType }
    | { kind: "appliance"; type: ApplianceType }
    /** The end of a run that another one stands in front of. */
    | { kind: "corner" }
    | { kind: "filler" }
    /** Nothing, but the counter goes on. */
    | { kind: "gap" };
  style?: CabinetStyle;
  shape?: CustomShape;
}

/** Cabinets side by side, from the left as one faces them [FIX-01, FIX-12]. */
export interface CabinetRun extends Placed {
  type: "cabinets";
  kind: CabinetKind;
  /** With the countertop. */
  height: number;
  /** Over the floor. */
  z: number;
  units: CabinetUnit[];
  /** The counter of an island goes out over seats behind it. */
  seats?: true;
  style?: CabinetStyle;
  finishes?: Record<string, Finish>;
}

/** A cabinet kept in the browser, for every design [FIX-13]. */
export interface SavedCabinet {
  id: string;
  name: string;
  kind: CabinetKind;
  /** Of the run it stood in, for one that's put down by itself. */
  height: number;
  depth: number;
  z: number;
  unit: Omit<CabinetUnit, "id" | "pinned">;
}

export const FIXTURE_KINDS = [
  "toilet",
  "tub",
  "freeTub",
  "shower",
  "cornerShower",
  "pedestalSink",
  "utilitySink",
  "waterHeater",
  "tankless",
  "furnace",
  "airHandler",
  "outdoorUnit",
  "softener",
  "panel",
  "fireplace",
  "mantel",
  "woodStove",
] as const;
export type FixtureKind = (typeof FIXTURE_KINDS)[number];

/** What stands in a room and stays with the house [FIX-03, FIX-06, FIX-09]. */
export interface Fixture extends Placed {
  type: "fixture";
  kind: FixtureKind;
  height: number;
  z: number;
  finishes?: Record<string, Finish>;
}

export type Item = SizeItem | CabinetRun | Fixture;

/** A picture under the plan, to draw over [FILE-07]. */
export interface TracingImage {
  asset: AssetId;
  /** Its middle. */
  x: number;
  y: number;
  /** Inches for each of its pixels. */
  scale: number;
  /** Degrees counter-clockwise. */
  angle: number;
  /** 0 to 1. */
  opacity: number;
  /** Clicks go through it. */
  locked: boolean;
  hidden: boolean;
}

/** What the user changed about dimensions. The rest is worked out again each time [DIM-02]. */
export interface DimStore {
  changes: Record<string, DimChange>;
  /** The user's own [DIM-04]. */
  manual: Record<DimId, ManualDim>;
}

/** An end of a dimension. It follows the wall it was placed on. */
export interface DimPoint {
  x: number;
  y: number;
  wall?: WallId;
}

export interface ManualDim {
  a: DimPoint;
  b: DimPoint;
  /** From the points to its line, to the left looking from a to b. */
  off: number;
}

export interface Note {
  x: number;
  y: number;
  /** Can have several lines. */
  text: string;
}

/** Moved from its usual place, or hidden. Room labels are stored the same way. */
export interface DimChange {
  dx?: number;
  dy?: number;
  hidden?: boolean;
}

export interface WallNode {
  x: number;
  y: number;
  /** The wall this end stands on, for a tee. */
  on?: WallId;
}

export const WALL_KINDS = ["exterior", "interior", "half", "railing", "divider", "glazed"] as const;
export type WallKind = (typeof WALL_KINDS)[number];

/** One straight run, as drawn. Tees and crossings don't split it (design §5.3). */
export interface Wall {
  a: NodeId;
  b: NodeId;
  kind: WallKind;
  /** Override the kind's defaults. */
  thickness?: number;
  height?: number;
  /** Which part of the wall the node line follows, looking from a to b. */
  line: "left" | "center" | "right";
  /**
   * Sides with a finish of their own [COLOR-03]: "left" or "right" looking from a to b, for the
   * outside, and with a slash and a room's ID for the part in that room.
   */
  finishes?: Record<string, Finish>;
  /** On its side in a room, instead of the room's [TRIM-04]. */
  treatments?: Record<RoomId, WallTreatment>;
}

export const DOOR_TYPES = [
  "hinged",
  "double",
  "pocket",
  "bifold",
  "slidingGlass",
  "garage",
] as const;
export type DoorType = (typeof DOOR_TYPES)[number];
/** Windows that go in any wall, and also in a dormer. */
export const SASH_TYPES = ["doubleHung", "casement", "fixed", "slider"] as const;
export type SashType = (typeof SASH_TYPES)[number];
export const WINDOW_TYPES = [...SASH_TYPES, "bay"] as const;
export type WindowType = (typeof WINDOW_TYPES)[number];
export const OPENING_TYPES = [...DOOR_TYPES, ...WINDOW_TYPES, "cased"] as const;
export type OpeningType = (typeof OPENING_TYPES)[number];

export const DOOR_STYLES = [
  "flush",
  "panel2",
  "panel5",
  "panel6",
  "french",
  "halfGlass",
  "craftsman",
] as const;
export type DoorStyle = (typeof DOOR_STYLES)[number];
export const GARAGE_STYLES = ["ribbed", "paneled", "carriage"] as const;
export type GarageStyle = (typeof GARAGE_STYLES)[number];
export const GRILLES = ["2/2", "6/6", "9/9", "diamond", "prairie"] as const;
export type Grille = (typeof GRILLES)[number];
export const OPENING_HEADS = ["arched", "segmental"] as const;
export type OpeningHead = (typeof OPENING_HEADS)[number];
export const SIDELIGHTS = ["both", "hinge", "latch"] as const;
export type Sidelights = (typeof SIDELIGHTS)[number];

/** A door, a window, or an opening with nothing in it [OPEN-01]. */
export interface Opening {
  host: { wall: WallId };
  /** Along the wall's node line, from its start to the opening's middle. */
  at: number;
  width: number;
  height: number;
  /** Above the floor. */
  sill: number;
  type: OpeningType;
  /** The end of the wall that its hinges, or its pocket, are nearer to. */
  hinge: "start" | "end";
  /** The side it opens toward, looking along the wall from its start. */
  swing: "left" | "right";
  /** Of a door: plain if left out [OPEN-05]. */
  style?: DoorStyle | GarageStyle;
  /** Of a window: clear if left out [OPEN-05]. */
  grille?: Grille;
  /** An arched top, within its height. Flat if left out [OPEN-06]. */
  head?: OpeningHead;
  /** Narrow windows beside a door, and one above it, within its width and height [OPEN-05]. */
  sidelights?: Sidelights;
  transom?: true;
  /** Of a bay window: how far out it goes, and the angle of its sides to the wall [OPEN-08]. */
  bay?: { depth: number; angle: number };
  /** If it differs from the other windows, or doors, of the building [TRIM-06]. */
  shutters?: ShutterStyle | "none";
  surround?: SurroundStyle | "none";
  /** Of its own: "trim" or "fill", a slash, and the wall's side [COLOR-10]. */
  finishes?: Record<string, Finish>;
}

export const ROOM_USES = [
  "living",
  "dining",
  "kitchen",
  "pantry",
  "bedroom",
  "bath",
  "closet",
  "hall",
  "entry",
  "stairs",
  "office",
  "library",
  "laundry",
  "mudroom",
  "utility",
  "storage",
  "garage",
  "workshop",
  "porch",
  "conservatory",
  "other",
] as const;
export type RoomUse = (typeof ROOM_USES)[number];

/** For guests too, for the family, or for work [FLOW-06]. */
export const PRIVACIES = ["public", "private", "service"] as const;
export type Privacy = (typeof PRIVACIES)[number];

/** What the user chose for a room. Its outline is derived from the walls (design §5.4). */
export interface Room {
  /** A point inside, used to find the room's outline. */
  seed: { x: number; y: number };
  name: string;
  use: RoomUse;
  ceiling?: number;
  ceilingShape: "flat" | "vaulted" | "arched";
  floorOffset: number;
  openToBelow: boolean;
  /** Instead of the scheme's [COLOR-03, COLOR-04]. */
  finishes?: Finishes;
  /** Instead of the home's [TRIM-01]. */
  trim?: TrimSet;
  /** On all its walls that don't say otherwise [TRIM-04]. */
  treatment?: WallTreatment;
  ceilingTreatment?: CeilingTreatment;
  /** Instead of the home's [FIX-02]. */
  cabinets?: CabinetStyle;
  /** Who it's for; rooms can be for everyone [SUITE-02]. */
  suite?: SuiteId | "shared";
  /** Instead of what its use suggests [FLOW-06]. */
  privacy?: Privacy;
}
