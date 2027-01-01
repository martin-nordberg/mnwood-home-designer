// Copied from Emmenwood Designer, src/model/schema.ts at 9e81b76, and changed.
/** Valibot schema for the .mnhd format. */

import * as v from "valibot";
import {
  APPLIANCE_TYPES,
  BUILDING_KINDS,
  CABINET_KINDS,
  CAMERA_KINDS,
  CEILING_TREATMENT_KINDS,
  COLUMN_STYLES,
  DOOR_LOOKS,
  DOOR_STYLES,
  DORMER_TYPES,
  EXTERIOR_ROLES,
  FENCE_STYLES,
  FIXTURE_KINDS,
  FRONT_FILLS,
  type FrontNode,
  GARAGE_STYLES,
  GRILLES,
  GROUND_SURFACES,
  INTERIOR_ROLES,
  ITEM_COLORS,
  type MnhdFile,
  OPENING_HEADS,
  OPENING_TYPES,
  PLANT_KINDS,
  PLATFORM_KINDS,
  PRIVACIES,
  ROOM_USES,
  SASH_TYPES,
  SHUTTER_STYLES,
  SIDELIGHTS,
  SINK_TYPES,
  STAIR_SHAPES,
  STAIR_SIDES,
  STYLE_IDS,
  SUITE_TINTS,
  SURROUND_STYLES,
  VIEW_LOOKS,
  WALL_KINDS,
  WALL_TREATMENT_KINDS,
} from "./types.ts";

export const MEDIA_TYPE = "application/vnd.emmenwood.mnhd+json";
export const EXTENSION = ".mnhd";
/** Goes up with every change that needs a migration. */
export const FORMAT_VERSION = 5;

export const num = v.pipe(v.number(), v.finite());
const nonNeg = v.pipe(num, v.minValue(0));
export const positive = v.pipe(num, v.gtValue(0));
const id = v.pipe(v.string(), v.minLength(1), v.maxLength(64));

const ROLES = [...INTERIOR_ROLES, ...EXTERIOR_ROLES] as const;
const finish = v.variant("kind", [
  v.object({ kind: v.literal("paint"), color: id }),
  v.object({ kind: v.literal("material"), id: v.string(), color: v.optional(id) }),
  v.object({ kind: v.literal("role"), role: v.picklist(ROLES) }),
]);
const finishes = v.object(
  Object.fromEntries(ROLES.map((r) => [r, v.optional(finish)])) as Record<
    (typeof ROLES)[number],
    v.OptionalSchema<typeof finish, undefined>
  >,
);
/** Of one thing's own surfaces, by what the program calls them. */
const ownFinishes = v.optional(v.record(v.pipe(v.string(), v.maxLength(100)), finish));

const trimChoice = v.object({ profile: v.string(), size: positive });
const trim = v.object({
  base: v.optional(trimChoice),
  casing: v.optional(trimChoice),
  crown: v.optional(trimChoice),
});

const treatment = v.object({
  kind: v.picklist(["none", ...WALL_TREATMENT_KINDS]),
  height: positive,
});
const ceilingTreatment = v.object({
  kind: v.picklist(CEILING_TREATMENT_KINDS),
  depth: positive,
  spacing: positive,
  turned: v.optional(v.literal(true)),
});

export const paintColor = v.object({
  id,
  palette: v.string(),
  number: v.string(),
  name: v.string(),
  hex: v.pipe(v.string(), v.hexColor()),
});

export const wall = v.object({
  a: id,
  b: id,
  kind: v.picklist(WALL_KINDS),
  thickness: v.optional(nonNeg),
  height: v.optional(positive),
  line: v.picklist(["left", "center", "right"]),
  finishes: ownFinishes,
  treatments: v.optional(v.record(id, treatment)),
});

const cabinetStyle = v.object({
  door: v.picklist(DOOR_LOOKS),
  front: v.picklist(["overlay", "inset"]),
  crown: v.optional(v.literal(true)),
});

export const room = v.object({
  seed: v.object({ x: num, y: num }),
  name: v.string(),
  use: v.picklist(ROOM_USES),
  ceiling: v.optional(positive),
  ceilingShape: v.picklist(["flat", "vaulted", "arched"]),
  floorOffset: num,
  openToBelow: v.boolean(),
  finishes: v.optional(finishes),
  trim: v.optional(trim),
  treatment: v.optional(treatment),
  ceilingTreatment: v.optional(ceilingTreatment),
  cabinets: v.optional(cabinetStyle),
  suite: v.optional(id),
  privacy: v.optional(v.picklist(PRIVACIES)),
});

export const opening = v.object({
  host: v.object({ wall: id }),
  at: num,
  width: positive,
  height: positive,
  sill: nonNeg,
  type: v.picklist(OPENING_TYPES),
  hinge: v.picklist(["start", "end"]),
  swing: v.picklist(["left", "right"]),
  style: v.optional(v.picklist([...DOOR_STYLES, ...GARAGE_STYLES])),
  grille: v.optional(v.picklist(GRILLES)),
  head: v.optional(v.picklist(OPENING_HEADS)),
  sidelights: v.optional(v.picklist(SIDELIGHTS)),
  transom: v.optional(v.literal(true)),
  bay: v.optional(v.object({ depth: positive, angle: positive })),
  shutters: v.optional(v.picklist([...SHUTTER_STYLES, "none"])),
  surround: v.optional(v.picklist([...SURROUND_STYLES, "none"])),
  finishes: ownFinishes,
});

const placed = {
  name: v.string(),
  x: num,
  y: num,
  angle: num,
  width: positive,
  depth: positive,
};

const front: v.GenericSchema<FrontNode> = v.union([
  v.pipe(
    v.object({
      split: v.picklist(["rows", "columns"]),
      parts: v.pipe(v.array(v.lazy(() => front)), v.minLength(1), v.maxLength(24)),
      sizes: v.array(v.nullable(positive)),
    }),
    v.check((n) => n.sizes.length === n.parts.length, "Each part of a front needs a size."),
  ),
  v.object({
    fill: v.picklist(FRONT_FILLS),
    hinge: v.optional(v.picklist(["left", "right"])),
  }),
]) as v.GenericSchema<FrontNode>;
const cutEnd = v.optional(v.object({ along: positive, back: nonNeg }));
export const cabinetShape = v.object({
  height: v.optional(positive),
  depth: v.optional(positive),
  top: v.optional(v.object({ left: positive, right: positive, back: positive })),
  ends: v.optional(v.object({ left: cutEnd, right: cutEnd })),
  corner: v.optional(
    v.object({
      side: v.picklist(["left", "right"]),
      leg: positive,
      susan: v.optional(v.literal(true)),
    }),
  ),
});
export const unit = v.object({
  id,
  width: positive,
  pinned: v.optional(v.literal(true)),
  content: v.variant("kind", [
    v.object({
      kind: v.literal("cabinet"),
      front: v.optional(front),
      sink: v.optional(v.picklist(SINK_TYPES)),
    }),
    v.object({ kind: v.literal("appliance"), type: v.picklist(APPLIANCE_TYPES) }),
    v.object({ kind: v.literal("corner") }),
    v.object({ kind: v.literal("filler") }),
    v.object({ kind: v.literal("gap") }),
  ]),
  style: v.optional(cabinetStyle),
  shape: v.optional(cabinetShape),
});

export const item = v.variant("type", [
  v.object({ type: v.literal("size"), ...placed, color: v.picklist(ITEM_COLORS) }),
  v.object({
    type: v.literal("cabinets"),
    ...placed,
    kind: v.picklist(CABINET_KINDS),
    height: positive,
    z: num,
    units: v.array(unit),
    seats: v.optional(v.literal(true)),
    style: v.optional(cabinetStyle),
    finishes: v.optional(v.record(v.string(), finish)),
  }),
  v.object({
    type: v.literal("fixture"),
    ...placed,
    kind: v.picklist(FIXTURE_KINDS),
    height: positive,
    z: num,
    finishes: v.optional(v.record(v.string(), finish)),
  }),
]);

const tracing = v.object({
  asset: id,
  x: num,
  y: num,
  scale: positive,
  angle: num,
  opacity: v.pipe(num, v.minValue(0), v.maxValue(1)),
  locked: v.boolean(),
  hidden: v.boolean(),
});

const asset = v.object({
  name: v.string(),
  width: positive,
  height: positive,
  // Only a picture: a file can come from anyone.
  data: v.pipe(v.string(), v.regex(/^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]*$/)),
});

const dimPoint = v.object({ x: num, y: num, wall: v.optional(id) });
export const note = v.object({ x: num, y: num, text: v.string() });

const dims = v.object({
  manual: v.optional(v.record(id, v.object({ a: dimPoint, b: dimPoint, off: num })), {}),
  changes: v.record(
    v.pipe(v.string(), v.maxLength(200)),
    v.object({ dx: v.optional(num), dy: v.optional(num), hidden: v.optional(v.boolean()) }),
  ),
});

const level = v.pipe(
  v.object({
    name: v.string(),
    ceiling: positive,
    floorThickness: nonNeg,
    attic: v.optional(v.literal(true)),
    nodes: v.record(id, v.object({ x: num, y: num, on: v.optional(id) })),
    walls: v.record(id, wall),
    rooms: v.record(id, room),
    openings: v.optional(v.record(id, opening), {}),
    dims: v.optional(dims, { changes: {}, manual: {} }),
    notes: v.optional(v.record(id, note), {}),
    tracing: v.optional(tracing),
    items: v.optional(v.record(id, item), {}),
  }),
  v.check(
    (l) => Object.values(l.walls).every((w) => l.nodes[w.a] && l.nodes[w.b]),
    "A wall refers to an end point that isn't there.",
  ),
  v.check(
    (l) => Object.values(l.nodes).every((n) => n.on === undefined || l.walls[n.on]),
    "A wall's end stands on a wall that isn't there.",
  ),
  v.check(
    (l) => Object.values(l.openings).every((o) => l.walls[o.host.wall]),
    "A door or window is in a wall that isn't there.",
  ),
);

const side = v.picklist(STAIR_SIDES);

const stair = v.object({
  from: id,
  shape: v.picklist(STAIR_SHAPES),
  turn: v.picklist(["left", "right"]),
  x: num,
  y: num,
  angle: num,
  width: positive,
  tread: positive,
  split: v.optional(v.pipe(num, v.integer(), v.minValue(1))),
  sides: v.object({ left: side, right: side }),
  under: v.optional(id),
  drop: v.optional(positive),
  finishes: ownFinishes,
});

const upper = v.object({ pitch: positive, height: nonNeg });

const roofEdge = v.object({
  type: v.optional(v.picklist(["slope", "gable", "none"])),
  pitch: v.optional(positive),
  upper: v.optional(v.union([upper, v.literal("none")])),
  raise: v.optional(nonNeg),
  overhang: v.optional(nonNeg),
});
const spot = v.object({ x: num, y: num });
const roofEdges = v.record(v.pipe(v.string(), v.maxLength(100)), roofEdge);

const roof = v.object({
  name: v.string(),
  level: id,
  outline: v.union([
    v.strictObject({ seed: spot }),
    v.strictObject({ points: v.pipe(v.array(spot), v.minLength(3)) }),
  ]),
  pitch: positive,
  upper: v.optional(upper),
  overhang: nonNeg,
  levelEaves: v.boolean(),
  thickness: positive,
  raise: num,
  kind: v.picklist(["solid", "glass"]),
  edges: roofEdges,
  lost: v.optional(roofEdges),
  finishes: ownFinishes,
});

const dormer = v.object({
  roof: id,
  edge: v.pipe(v.string(), v.maxLength(100)),
  along: num,
  up: num,
  width: positive,
  wallHeight: positive,
  type: v.picklist(DORMER_TYPES),
  pitch: positive,
  windows: v.object({
    type: v.picklist(SASH_TYPES),
    count: v.pipe(num, v.integer(), v.minValue(0), v.maxValue(20)),
    width: positive,
    height: positive,
    grille: v.optional(v.picklist(GRILLES)),
  }),
  finishes: ownFinishes,
});

const chimney = v.object({
  from: id,
  x: num,
  y: num,
  angle: num,
  width: positive,
  depth: positive,
  top: v.optional(num),
  finishes: ownFinishes,
});

const platform = v.object({
  name: v.string(),
  kind: v.picklist(PLATFORM_KINDS),
  level: id,
  points: v.pipe(v.array(spot), v.minLength(3)),
  z: num,
  thickness: positive,
  railing: v.boolean(),
  columns: v.nullable(
    v.object({ style: v.picklist(COLUMN_STYLES), width: positive, spacing: positive }),
  ),
  finishes: ownFinishes,
});

const line = v.pipe(v.array(spot), v.minLength(2));
const outline = v.pipe(v.array(spot), v.minLength(3));
const feature = v.variant("type", [
  v.object({
    type: v.literal("strip"),
    name: v.string(),
    surface: v.picklist(GROUND_SURFACES),
    width: positive,
    points: line,
  }),
  v.object({
    type: v.literal("area"),
    name: v.string(),
    surface: v.picklist(GROUND_SURFACES),
    points: outline,
  }),
  v.object({
    type: v.literal("fence"),
    name: v.string(),
    style: v.picklist(FENCE_STYLES),
    height: positive,
    points: line,
    closed: v.optional(v.literal(true)),
  }),
  v.object({
    type: v.literal("plant"),
    name: v.string(),
    kind: v.picklist(PLANT_KINDS),
    x: num,
    y: num,
    width: positive,
    height: positive,
  }),
  v.object({ type: v.literal("lot"), name: v.string(), points: outline }),
]);
const bank = v.union([num, v.literal("slope")]);

/** The order lists every key once. */
const inOrder = (record: object, order: readonly string[]) =>
  order.length === Object.keys(record).length &&
  new Set(order).size === order.length &&
  order.every((k) => k in record);

const building = v.pipe(
  v.object({
    name: v.string(),
    kind: v.picklist(BUILDING_KINDS),
    place: v.object({ x: num, y: num, angle: num, floorZ: num }),
    ground: v.optional(v.object({ front: bank, right: bank, back: bank, left: bank })),
    levels: v.record(id, level),
    levelOrder: v.array(id),
    firstFloor: id,
    stairs: v.record(id, stair),
    roofs: v.record(id, roof),
    dormers: v.record(id, dormer),
    style: v.optional(v.picklist(STYLE_IDS)),
    trim: v.optional(trim),
    outside: v.optional(
      v.object({
        casing: v.optional(trimChoice),
        corners: v.optional(positive),
        base: v.optional(positive),
        belt: v.optional(positive),
        frieze: v.optional(
          v.object({
            size: positive,
            molding: v.string(),
            dentils: v.optional(v.literal(true)),
          }),
        ),
        shutters: v.optional(v.picklist(SHUTTER_STYLES)),
        entry: v.optional(v.picklist(SURROUND_STYLES)),
      }),
    ),
    cabinets: v.optional(cabinetStyle),
    chimneys: v.record(id, chimney),
    platforms: v.record(id, platform),
  }),
  v.check(
    (b) => inOrder(b.levels, b.levelOrder) && b.firstFloor in b.levels,
    "A building's list of levels doesn't match its levels.",
  ),
  v.check(
    (b) =>
      Object.values(b.stairs).every(
        (s) => b.levels[s.from] && (s.under === undefined || b.stairs[s.under]),
      ),
    "Stairs refer to a level or to other stairs that aren't there.",
  ),
  v.check(
    (b) =>
      Object.values(b.roofs).every((r) => b.levels[r.level]) &&
      Object.values(b.dormers).every((d) => b.roofs[d.roof]) &&
      Object.values(b.chimneys).every((c) => b.levels[c.from]) &&
      Object.values(b.platforms).every((p) => b.levels[p.level]),
    "A roof, a dormer, a chimney or a porch refers to something that isn't there.",
  ),
);

const point = v.tuple([num, num]);
const savedView = v.object({
  name: v.string(),
  camera: v.object({
    kind: v.picklist(CAMERA_KINDS),
    center: v.tuple([num, num, num]),
    unitsPerPx: positive,
    q: v.tuple([num, num, num, num]),
    perspective: v.boolean(),
    distance: positive,
  }),
  building: v.optional(id),
  level: v.optional(id),
  hidden: v.array(v.string()),
  roofs: v.boolean(),
  dollhouse: v.object({ above: v.boolean(), walls: v.boolean() }),
  oneBuilding: v.boolean(),
  section: v.optional(v.object({ a: point, b: point })),
  wall: v.optional(v.object({ room: id, at: point, look: point })),
  look: v.optional(v.picklist(VIEW_LOOKS)),
  sun: v.optional(
    v.object({
      day: v.pipe(num, v.minValue(1), v.maxValue(366)),
      hour: v.pipe(num, v.minValue(0), v.maxValue(24)),
    }),
  ),
  figure: v.optional(v.tuple([num, num, num])),
});

const schemeSet = v.pipe(
  v.object({
    schemes: v.record(id, v.object({ name: v.string(), finishes })),
    order: v.pipe(v.array(id), v.minLength(1)),
    active: id,
  }),
  v.check(
    (s) => inOrder(s.schemes, s.order) && s.active in s.schemes,
    "The list of color schemes doesn't match the schemes.",
  ),
);

const variant = v.pipe(
  v.object({
    name: v.string(),
    site: v.object({
      north: num,
      latitude: v.pipe(num, v.minValue(-90), v.maxValue(90)),
      ground: v.optional(num),
      features: v.record(id, feature),
    }),
    buildings: v.record(id, building),
    buildingOrder: v.array(id),
    schemes: v.object({ interior: schemeSet, exterior: schemeSet }),
    routines: v.optional(
      v.record(
        id,
        v.object({
          name: v.string(),
          times: v.pipe(v.number(), v.minValue(0)),
          stops: v.array(
            v.variant("kind", [
              v.object({ kind: v.picklist(["room", "door"]), building: id, level: id, id }),
              v.object({
                kind: v.literal("thing"),
                what: v.string(),
                in: v.optional(v.object({ building: id, level: id, id })),
              }),
            ]),
          ),
          hidden: v.optional(v.literal(true)),
        }),
      ),
    ),
    suites: v.optional(v.record(id, v.object({ name: v.string(), tint: v.picklist(SUITE_TINTS) }))),
    savedViews: v.optional(v.record(id, savedView)),
  }),
  v.check(
    (x) => inOrder(x.buildings, x.buildingOrder),
    "The list of buildings doesn't match the buildings.",
  ),
);

const design = v.pipe(
  v.object({
    id,
    meta: v.object({
      title: v.string(),
      notes: v.string(),
      created: v.string(),
      modified: v.string(),
    }),
    settings: v.object({
      drawSnap: positive,
      adjustSnap: positive,
      dimTextSize: v.pipe(num, v.minValue(6), v.maxValue(48)),
      fullDims: v.optional(v.boolean(), false),
      hints: v.optional(
        v.object({
          off: v.optional(v.literal(true)),
          kindsOff: v.optional(v.array(v.string())),
          kindsOn: v.optional(v.array(v.string())),
          dismissed: v.optional(v.array(v.string())),
        }),
      ),
    }),
    variants: v.record(id, variant),
    variantOrder: v.pipe(v.array(id), v.minLength(1)),
    assets: v.optional(v.record(id, asset), {}),
    colors: v.record(id, paintColor),
  }),
  v.check(
    (d) => inOrder(d.variants, d.variantOrder),
    "The list of variants doesn't match the variants.",
  ),
);

export const fileSchema = v.object({
  format: v.literal("mnhd"),
  formatVersion: v.literal(FORMAT_VERSION),
  appVersion: v.string(),
  design,
  thumbnail: v.optional(v.string()),
});

/** Enough to tell whose file it is, before anything else is checked. */
export const envelopeSchema = v.object({
  format: v.literal("mnhd"),
  formatVersion: v.pipe(v.number(), v.integer(), v.minValue(1)),
  appVersion: v.string(),
});

/** Checks a whole file. Problems name the field they're in. */
export function validateFile(
  json: unknown,
): { ok: true; file: MnhdFile } | { ok: false; issues: string[] } {
  const r = v.safeParse(fileSchema, json);
  if (r.success) return { ok: true, file: r.output };
  return {
    ok: false,
    issues: r.issues.slice(0, 20).map((i) => {
      const path = v.getDotPath(i);
      return path ? `${path}: ${i.message}` : i.message;
    }),
  };
}

/** The schema and the types describe the same thing. */
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Plain = v.InferOutput<typeof fileSchema>;
export const schemaMatchesTypes: Same<Plain["design"], MnhdFile["design"]> = true;

/** One of the cabinets kept in the browser [FIX-13]. */
export const savedCabinet = v.object({
  id,
  name: v.string(),
  kind: v.picklist(CABINET_KINDS),
  height: positive,
  depth: positive,
  z: num,
  unit: v.omit(unit, ["id", "pinned"]),
});
