/** Level heights, added up from the first floor (design §5.2) [LEVEL-01, UNIT-04]. */

import type { Building, Level, LevelId } from "./types.ts";

/** The height of each level's floor above the building's zero. */
export function floorHeights(b: Building): Map<LevelId, number> {
  const at = b.levelOrder.indexOf(b.firstFloor);
  const level = (i: number) => b.levels[b.levelOrder[i] as LevelId] as Level;
  const z = new Map<LevelId, number>([[b.firstFloor, 0]]);
  let h = 0;
  for (let i = at + 1; i < b.levelOrder.length; i++) {
    h += level(i - 1).ceiling + level(i).floorThickness;
    z.set(b.levelOrder[i] as LevelId, h);
  }
  h = 0;
  for (let i = at - 1; i >= 0; i--) {
    h -= level(i).ceiling + level(i + 1).floorThickness;
    z.set(b.levelOrder[i] as LevelId, h);
  }
  return z;
}
