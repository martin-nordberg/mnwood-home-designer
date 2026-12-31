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
  /** Up to the ceiling when it's put down. */
  toCeiling?: true;
}

export const FIXTURES: Record<FixtureKind, FixtureData> = {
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
