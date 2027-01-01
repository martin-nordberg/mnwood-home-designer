/** What lies on the ground outdoors [SITE-04, SITE-05]. */

import type { GroundSurface } from "../model/types.ts";
import type { PatternId } from "./materials.ts";

export const GROUND: Record<
  GroundSurface,
  { name: string; color: string; pattern?: PatternId; second?: string }
> = {
  concrete: { name: "Concrete", color: "#bdbcb6", pattern: "slabs", second: "#9c9b95" },
  asphalt: { name: "Asphalt", color: "#55585b", pattern: "speckle", second: "#64676a" },
  gravel: { name: "Gravel", color: "#b8ae9c", pattern: "gravel", second: "#94897a" },
  brick: { name: "Brick pavers", color: "#9a6250", pattern: "pavers", second: "#7d5546" },
  stone: { name: "Flagstone", color: "#a39d90", pattern: "flags", second: "#7f7a6d" },
  lawn: { name: "Lawn", color: "#8fa674", pattern: "grass", second: "#8ba270" },
  bed: { name: "Flower bed", color: "#75855a", pattern: "flowers", second: "#b57e92" },
  mulch: { name: "Mulch", color: "#7a5f4a", pattern: "gravel", second: "#65503f" },
};
export const EARTH = "#8a7460";
/** Wild ground, beyond the lawn. */
export const FIELD = { color: "#93a57f", pattern: "grass" as const, second: "#90a27c" };
