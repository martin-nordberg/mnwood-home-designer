/**
 * A design as large as NFR-02 asks for, to measure with: 5 buildings, 100 rooms, 500 walls, and
 * 1,000 doors, windows, cabinets and fixtures. `?demo=large` opens it.
 */

import { FIXTURES } from "../data/fixtures.ts";
import { usualStyle } from "../data/openingStyles.ts";
import { usualSize } from "../data/openings.ts";
import { STYLES } from "../data/styles.ts";
import { newRun } from "../derive/cabinetPlaces.ts";
import { newBuilding, newDesign } from "../model/factory.ts";
import type {
  Building,
  Design,
  FixtureKind,
  Item,
  Level,
  Opening,
  OpeningType,
  Spot,
  Variant,
} from "../model/types.ts";
import { benchSite } from "./bench.ts";

const ITEMS = 200;
const KINDS: readonly FixtureKind[] = ["toilet", "pedestalSink", "waterHeater", "furnace"];

/** Doors indoors, windows in the outer walls, and a front door. */
function openings(level: Level): Record<string, Opening> {
  const out: Record<string, Opening> = {};
  const add = (wall: string, at: number, type: OpeningType) => {
    const kind = level.walls[wall]?.kind ?? "interior";
    const style = usualStyle(type);
    out[`o${Object.keys(out).length}`] = {
      host: { wall },
      at,
      ...usualSize(type, kind),
      type,
      hinge: "start",
      swing: "left",
      ...(style ? { style } : {}),
      ...(type === "doubleHung" ? { grille: "6/6" as const } : {}),
    };
  };
  for (const [id, w] of Object.entries(level.walls)) {
    if (id.startsWith("s")) continue;
    if (w.kind === "interior") add(id, 20, "hinged");
    else if (id === "h2,0") add(id, 84, "hinged");
    else for (const at of [45, 115]) add(id, at, "doubleHung");
  }
  return out;
}

/** Cabinets and fixtures in the middle of the rooms, away from doors. */
function items(level: Level, count: number): Record<string, Item> {
  const out: Record<string, Item> = {};
  const rooms = Object.values(level.rooms);
  for (let n = 0; n < count; n++) {
    const { seed } = rooms[n % rooms.length] as (typeof rooms)[0];
    const k = Math.floor(n / rooms.length);
    const at = { x: seed.x - 50 + (k % 4) * 32, y: seed.y - 20 + Math.floor(k / 4) * 40, angle: 0 };
    const kind = KINDS[k % KINDS.length] as FixtureKind;
    const { name, width, depth, height, z } = FIXTURES[kind];
    out[`i${n}`] =
      k === 6
        ? newRun("island", { ...at, width: 96 }, () => `u${n}`)
        : { type: "fixture", kind, name, width, depth, height, z: z ?? 0, ...at };
  }
  return out;
}

export function fullSizeDesign(): Design {
  const design = newDesign("Full-size site");
  const v = Object.values(design.variants)[0] as Variant;
  v.buildings = {};
  v.buildingOrder = [];
  for (const { id, level } of benchSite()) {
    const base = newBuilding(id, "house", () => "first");
    const own = openings(level);
    const full: Level = {
      ...level,
      openings: own,
      items: items(level, ITEMS - Object.keys(own).length),
    };
    const { trim, outside } = STYLES.colonial;
    const b: Building = {
      ...base,
      levels: { first: full },
      trim,
      outside,
      roofs: {
        roof: {
          name: "Roof",
          level: "first",
          outline: { seed: { ...Object.values(level.rooms)[0]?.seed } as Spot },
          pitch: 6,
          overhang: 12,
          levelEaves: true,
          thickness: 9,
          raise: 0,
          kind: "solid",
          edges: {},
        },
      },
    };
    v.buildings[id] = b;
    v.buildingOrder.push(id);
  }
  return design;
}
