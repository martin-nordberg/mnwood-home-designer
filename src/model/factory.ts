// Copied from Emmenwood Designer, src/model/factory.ts at 9e81b76, and changed.
/** New designs and their parts, with the usual sizes. */

import { newId } from "./ids.ts";
import { FORMAT_VERSION } from "./schema.ts";
import type {
  Building,
  BuildingKind,
  Design,
  Level,
  MnhdFile,
  Variant,
  WallKind,
} from "./types.ts";
import { APP_VERSION } from "./version.ts";

type Ids = () => string;

/** Defaults per kind [WALL-03]. A wall's own values override them. */
export const WALL_DEFAULTS: Record<WallKind, { thickness: number; height?: number }> = {
  exterior: { thickness: 6.5 },
  interior: { thickness: 4.5 },
  half: { thickness: 4.5, height: 42 },
  railing: { thickness: 3.5, height: 38 },
  divider: { thickness: 0 },
  glazed: { thickness: 5.5 },
};

export function newLevel(name: string, options: Partial<Level> = {}): Level {
  return {
    name,
    ceiling: 108,
    floorThickness: 12,
    nodes: {},
    walls: {},
    rooms: {},
    openings: {},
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
  };
}

/** A site with an empty house. */
export function newVariant(name: string, ids: Ids = newId): Variant {
  const house = ids();
  return {
    name,
    site: { north: 0, latitude: 42 },
    buildings: { [house]: newBuilding("House", "house", ids) },
    buildingOrder: [house],
  };
}

export function newDesign(title = "Untitled", now = new Date(), ids: Ids = newId): Design {
  const variant = ids();
  const at = now.toISOString();
  return {
    id: ids(),
    meta: { title, notes: "", created: at, modified: at },
    settings: { drawSnap: 6, adjustSnap: 1, dimTextSize: 13 },
    variants: { [variant]: newVariant("Variant 1", ids) },
    variantOrder: [variant],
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
