/** The same place in another variant [FILE-11]. */

import type { Building, BuildingId, Level, LevelId, Variant } from "../model/types.ts";
import type { Place } from "./session.ts";

/** Copies keep their IDs. In other variants it's the same kind of building, and as high up. */
export function twinOf(
  {
    buildingId,
    building,
    levelId,
    level,
  }: Pick<Place, "buildingId" | "building" | "levelId" | "level">,
  v: Variant,
): { buildingId: BuildingId; building: Building; levelId: LevelId; level: Level } | undefined {
  if (!buildingId || !building || !levelId || !level) return undefined;
  const id =
    v.buildings[buildingId] !== undefined
      ? buildingId
      : v.buildingOrder.find((b) => v.buildings[b]?.kind === building.kind);
  const b = id === undefined ? undefined : v.buildings[id];
  if (id === undefined || !b) return undefined;
  const up = (x: Building, l: LevelId) =>
    x.levelOrder.indexOf(l) - x.levelOrder.indexOf(x.firstFloor);
  const l = b.levels[levelId]
    ? levelId
    : b.levelOrder.find((x) => up(b, x) === up(building, levelId));
  const there = l === undefined ? undefined : b.levels[l];
  return l !== undefined && there
    ? { buildingId: id, building: b, levelId: l, level: there }
    : undefined;
}
