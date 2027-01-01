// Copied from Emmenwood Designer, src/model/factory.ts at 9e81b76, and changed.
/** New designs and their parts, with the usual sizes. */

import { CEILING_HEIGHT, FLOOR_THICKNESS } from "../data/defaults.ts";
import { newId } from "./ids.ts";
import { FORMAT_VERSION } from "./schema.ts";
import type {
  Building,
  BuildingKind,
  Design,
  Level,
  MnhdFile,
  SchemeSet,
  Variant,
} from "./types.ts";
import { APP_VERSION } from "./version.ts";

type Ids = () => string;

export function newLevel(name: string, options: Partial<Level> = {}): Level {
  return {
    name,
    ceiling: CEILING_HEIGHT,
    floorThickness: FLOOR_THICKNESS,
    nodes: {},
    walls: {},
    rooms: {},
    openings: {},
    dims: { changes: {}, manual: {} },
    notes: {},
    items: {},
    ...options,
  };
}

/** A building with one empty level. */
export function newBuilding(name: string, kind: BuildingKind, ids: Ids = newId): Building {
  const first = ids();
  return {
    name,
    kind,
    place: { x: 0, y: 0, angle: 0, floorZ: 0 },
    levels: { [first]: newLevel("First floor") },
    levelOrder: [first],
    firstFloor: first,
    stairs: {},
    roofs: {},
    dormers: {},
    chimneys: {},
    platforms: {},
  };
}

const oneScheme = (): SchemeSet => ({
  schemes: { first: { name: "Scheme 1", finishes: {} } },
  order: ["first"],
  active: "first",
});

/** A site with an empty house. */
export function newVariant(name: string, ids: Ids = newId): Variant {
  const house = ids();
  return {
    name,
    site: { north: 0, latitude: 42, features: {} },
    buildings: { [house]: newBuilding("House", "house", ids) },
    buildingOrder: [house],
    schemes: { interior: oneScheme(), exterior: oneScheme() },
  };
}

export function newDesign(title = "Untitled", now = new Date(), ids: Ids = newId): Design {
  const variant = ids();
  const at = now.toISOString();
  return {
    id: ids(),
    meta: { title, notes: "", created: at, modified: at },
    settings: { drawSnap: 6, adjustSnap: 1, dimTextSize: 13, fullDims: false },
    variants: { [variant]: newVariant("Variant 1", ids) },
    variantOrder: [variant],
    assets: {},
    colors: {},
  };
}

/** The file that a design is saved as. */
export function wrapFile(design: Design, now = new Date()): MnhdFile {
  return {
    format: "mnhd",
    formatVersion: FORMAT_VERSION,
    appVersion: APP_VERSION,
    design: { ...design, meta: { ...design.meta, modified: now.toISOString() } },
  };
}
