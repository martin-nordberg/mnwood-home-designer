/** Where the human figure stands at first: outside, beside the front door [FIX-08]. */

import { levelGraph } from "../derive/levelGraph.ts";
import { toSite } from "../derive/section.ts";
import { groundOf } from "../flow/grid.ts";
import type { Building, Variant } from "../model/types.ts";
import { frontDoor } from "./walker.ts";

export function figureSpot(variant: Variant, b: Building | undefined): [number, number, number] {
  const z = groundOf(variant);
  const level = b?.levels[b.firstFloor];
  if (!b || !level) return [0, -60, z];
  const door = frontDoor(level);
  if (door) {
    const { at, out } = door;
    // To the left of someone who looks at the door.
    const p = toSite(b.place, [
      at[0] + out[0] * 48 + out[1] * 44,
      at[1] + out[1] * 48 - out[0] * 44,
    ]);
    return [p[0], p[1], z];
  }
  const all = levelGraph(level).outlines.flat();
  if (!all.length) return [0, -60, z];
  const xs = all.map((p) => p[0]);
  const front = Math.min(...all.map((p) => p[1]));
  const p = toSite(b.place, [(Math.min(...xs) + Math.max(...xs)) / 2, front - 48]);
  return [p[0], p[1], z];
}
