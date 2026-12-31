/** Fixtures: what stands in rooms and stays with the house [FIX-03, FIX-06, FIX-09]. Inches. */

import type { FixtureKind } from "../model/types.ts";

export interface FixtureData {
  name: string;
  group: string;
  width: number;
  depth: number;
  height: number;
  /** Over the floor; a foot on the floor if left out. */
  z?: number;
  /** The free space that's usual in front of it, shown while it's placed. */
  clear?: number;
  /** Up to the ceiling when it's put down. */
  toCeiling?: true;
}

export const FIXTURES: Record<FixtureKind, FixtureData> = {
  toilet: { name: "Toilet", group: "Bathroom", width: 20, depth: 28, height: 30, clear: 24 },
  tub: { name: "Bathtub", group: "Bathroom", width: 60, depth: 32, height: 20, clear: 24 },
  freeTub: { name: "Freestanding tub", group: "Bathroom", width: 66, depth: 32, height: 24 },
  shower: { name: "Shower", group: "Bathroom", width: 48, depth: 36, height: 80, clear: 24 },
  cornerShower: {
    name: "Corner shower",
    group: "Bathroom",
    width: 38,
    depth: 38,
    height: 80,
    clear: 24,
  },
  pedestalSink: {
    name: "Pedestal sink",
    group: "Bathroom",
    width: 24,
    depth: 19,
    height: 34,
    clear: 24,
  },
  utilitySink: {
    name: "Utility sink",
    group: "Bathroom",
    width: 24,
    depth: 24,
    height: 34,
    clear: 24,
  },
  waterHeater: {
    name: "Water heater",
    group: "Equipment",
    width: 22,
    depth: 22,
    height: 60,
    clear: 24,
  },
  tankless: {
    name: "Tankless water heater",
    group: "Equipment",
    width: 18,
    depth: 10,
    height: 27,
    z: 48,
    clear: 24,
  },
  furnace: { name: "Furnace", group: "Equipment", width: 21, depth: 30, height: 60, clear: 30 },
  airHandler: {
    name: "Air handler",
    group: "Equipment",
    width: 22,
    depth: 22,
    height: 54,
    clear: 30,
  },
  outdoorUnit: {
    name: "Outdoor unit",
    group: "Equipment",
    width: 32,
    depth: 32,
    height: 34,
    clear: 30,
  },
  softener: { name: "Water softener", group: "Equipment", width: 14, depth: 20, height: 46 },
  panel: {
    name: "Electrical panel",
    group: "Equipment",
    width: 15,
    depth: 4,
    height: 34,
    z: 40,
    clear: 36,
  },
  fireplace: {
    name: "Fireplace with a chimney breast",
    group: "Fireplaces",
    width: 66,
    depth: 18,
    height: 96,
    toCeiling: true,
  },
  mantel: {
    name: "Fireplace with a mantel",
    group: "Fireplaces",
    width: 60,
    depth: 12,
    height: 54,
  },
  woodStove: { name: "Wood stove", group: "Fireplaces", width: 28, depth: 24, height: 32 },
};

export const FIXTURE_GROUPS = [...new Set(Object.values(FIXTURES).map((f) => f.group))];
