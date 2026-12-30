/** Typing a new value into a dimension moves what stands at one of its ends [DIM-03]. */

import { original } from "immer";
import { type DimEnd, levelDims, outerWalls, sideNormal } from "../derive/dimensions.ts";
import { levelGraph } from "../derive/levelGraph.ts";
import type { P2 } from "../derive/wallGraph.ts";
import type { Level, Wall, WallId } from "../model/types.ts";
import { defineCommand } from "./command.ts";
import { direction, NO_ROOM, shift } from "./moveWall.ts";
import { type At, levelIn, NO_LEVEL, settle, wallEnds } from "./walls.ts";

/** The outer wall that a side's overall size is measured to. */
function faceWall(level: Level, side: Extract<DimEnd, { kind: "face" }>["side"]) {
  const o = sideNormal[side];
  let best: { id: WallId; reach: number } | undefined;
  for (const id of outerWalls(levelGraph(level), o)) {
    const [a] = wallEnds(level, level.walls[id] as Wall);
    const reach = a[0] * o[0] + a[1] * o[1];
    if (!best || reach > best.reach) best = { id, reach };
  }
  return best?.id;
}

/** `end` is what moves: the right or back one (b), as for typed room sizes (R-1), or the other. */
export const setDim = defineCommand<
  At & { key: string; value: number; end?: "a" | "b"; full: boolean }
>({
  id: "dim.set",
  label: () => "Change dimension",
  apply(draft, a, ctx) {
    const level = levelIn(draft, a, ctx);
    if (!level) return NO_LEVEL;
    const was = original(level) as Level;
    const dim = levelDims(was, a.full).find((d) => d.key === a.key);
    if (!dim) return { error: "That dimension isn't there anymore." };
    const last = (a.end ?? "b") === "b";
    const target = dim.ends[last ? 1 : 0];
    const axis: P2 = dim.side === "front" || dim.side === "back" ? [1, 0] : [0, 1];
    const by = (a.value - dim.value) * (last ? 1 : -1);
    if (target.kind === "opening") {
      const o = level.openings[target.id];
      const wall = o && was.walls[o.host.wall];
      if (!o || !wall) return NO_LEVEL;
      const u = direction(was, wall);
      o.at += by * (u[0] * axis[0] + u[1] * axis[1]);
      return;
    }
    const id = target.kind === "wall" ? target.id : faceWall(was, target.side);
    if (id === undefined) return NO_LEVEL;
    const u = direction(was, was.walls[id] as Wall);
    const d = by * (axis[1] * u[0] - axis[0] * u[1]);
    if (Math.abs(shift(draft, a, id, d, false, ctx) - d) > 1e-9) return NO_ROOM;
    settle(level, was, ctx);
  },
});
