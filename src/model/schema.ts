// Copied from Emmenwood Designer, src/model/schema.ts at 9e81b76, and changed.
/** Valibot schema for the .mnhd format. */

import * as v from "valibot";
import {
  BUILDING_KINDS,
  ITEM_COLORS,
  type MnhdFile,
  OPENING_TYPES,
  ROOM_USES,
  STAIR_SHAPES,
  STAIR_SIDES,
  WALL_KINDS,
} from "./types.ts";

export const MEDIA_TYPE = "application/vnd.emmenwood.mnhd+json";
export const EXTENSION = ".mnhd";
/** Goes up with every change that needs a migration. */
export const FORMAT_VERSION = 2;

export const num = v.pipe(v.number(), v.finite());
const nonNeg = v.pipe(num, v.minValue(0));
export const positive = v.pipe(num, v.gtValue(0));
const id = v.pipe(v.string(), v.minLength(1), v.maxLength(64));

export const wall = v.object({
  a: id,
  b: id,
  kind: v.picklist(WALL_KINDS),
  thickness: v.optional(nonNeg),
  height: v.optional(positive),
  line: v.picklist(["left", "center", "right"]),
});

export const room = v.object({
  seed: v.object({ x: num, y: num }),
  name: v.string(),
  use: v.picklist(ROOM_USES),
  ceiling: v.optional(positive),
  ceilingShape: v.picklist(["flat", "vaulted", "arched"]),
  floorOffset: num,
  openToBelow: v.boolean(),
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
});

export const item = v.object({
  type: v.literal("size"),
  name: v.string(),
  x: num,
  y: num,
  angle: num,
  width: positive,
  depth: positive,
  color: v.picklist(ITEM_COLORS),
});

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
});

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
    levels: v.record(id, level),
    levelOrder: v.array(id),
    firstFloor: id,
    stairs: v.record(id, stair),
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
);

const variant = v.pipe(
  v.object({
    name: v.string(),
    site: v.object({
      north: num,
      latitude: v.pipe(num, v.minValue(-90), v.maxValue(90)),
    }),
    buildings: v.record(id, building),
    buildingOrder: v.array(id),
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
    }),
    variants: v.record(id, variant),
    variantOrder: v.pipe(v.array(id), v.minLength(1)),
    assets: v.optional(v.record(id, asset), {}),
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
