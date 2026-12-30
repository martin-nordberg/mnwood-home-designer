/** Chimneys [ROOF-05]: from the level they start on up through the roofs. */

import { floorHeights } from "../model/levels.ts";
import type { Building, Chimney, ChimneyId, Level, LevelId } from "../model/types.ts";
import { roofHeight } from "./roofLines.ts";
import type { RoofPlan } from "./roofs.ts";
import { inPolygon, type P2 } from "./wallGraph.ts";

export interface ChimneyPlan {
  id: ChimneyId;
  chimney: Chimney;
  outline: P2[];
  /** Above the building's zero. */
  bottom: number;
  top: number;
}

/** It ends this much above every roof within 10 ft. */
const CLEAR = 24;
const NEAR = 120;
/** And this much above where it comes through. */
const RISE = 36;

export function chimneyOutline(c: Pick<Chimney, "x" | "y" | "angle" | "width" | "depth">): P2[] {
  const a = (c.angle * Math.PI) / 180;
  const [u, v]: [P2, P2] = [
    [Math.cos(a), Math.sin(a)],
    [-Math.sin(a), Math.cos(a)],
  ];
  return (
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const
  ).map(([i, j]) => {
    const [x, y] = [(i * c.width) / 2, (j * c.depth) / 2];
    return [c.x + u[0] * x + v[0] * y, c.y + u[1] * x + v[1] * y];
  });
}

export function chimneyPlans(
  b: Building,
  roofs: readonly Pick<RoofPlan, "result">[],
  floors = floorHeights(b),
): ChimneyPlan[] {
  return Object.entries(b.chimneys).flatMap(([id, chimney]) => {
    const level = b.levels[chimney.from];
    if (!level) return [];
    const outline = chimneyOutline(chimney);
    const bottom = (floors.get(chimney.from) as number) - level.floorThickness;
    const last = b.levelOrder.at(-1) as LevelId;
    let top = (floors.get(last) as number) + (b.levels[last] as Level).ceiling + RISE;
    if (chimney.top !== undefined) top = Math.max(bottom + 12, chimney.top);
    else {
      const over = (p: P2) =>
        Math.max(-1e9, ...roofs.map((r) => roofHeight(r, p) ?? Number.NEGATIVE_INFINITY));
      for (const p of [...outline, [chimney.x, chimney.y] as P2])
        top = Math.max(top, over(p) + RISE);
      for (let x = -NEAR; x <= NEAR; x += 24)
        for (let y = -NEAR; y <= NEAR; y += 24)
          if (Math.hypot(x, y) <= NEAR)
            top = Math.max(top, over([chimney.x + x, chimney.y + y]) + CLEAR);
    }
    return [{ id, chimney, outline, bottom, top }];
  });
}

/** The chimneys that stand on a level or pass through it. */
export const levelChimneys = (
  b: Building,
  id: LevelId,
  all: readonly ChimneyPlan[],
): ChimneyPlan[] =>
  all.filter((c) => b.levelOrder.indexOf(c.chimney.from) <= b.levelOrder.indexOf(id));

export const inChimney = (p: P2, all: readonly ChimneyPlan[]) =>
  all.findLast((c) => inPolygon(p, c.outline));
