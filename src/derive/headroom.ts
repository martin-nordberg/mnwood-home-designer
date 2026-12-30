/**
 * Usable area in an attic: where there's at least 5 ft of headroom under the roof (design §13.2,
 * R-8) [LEVEL-08, DIM-05].
 */

import type { Building, Level, LevelId, RoomId } from "../model/types.ts";
import { roomAreas } from "./levelGraph.ts";
import { areaAbove, contours, type Line, type Surface } from "./roofLines.ts";
import { levelRoofs } from "./roofs.ts";

export const HEADROOM_LEAST = 60;

export interface Headroom {
  /** Square inches of each room. */
  areas: ReadonlyMap<RoomId, number>;
  /** Where the headroom is just enough. */
  lines: Line[];
}

const known = new WeakMap<Level, { over: { surface: Surface; z: number }[]; result: Headroom }>();

/** Nothing for a level that's not an attic. */
export function headroom(b: Building, id: LevelId): Headroom | undefined {
  const level = b.levels[id];
  const below = b.levels[b.levelOrder[b.levelOrder.indexOf(id) - 1] as LevelId];
  if (!level?.attic || !below) return undefined;
  const { covers } = levelRoofs(b, id);
  if (!covers.length) return undefined;
  /** How high a roof's top has to be over an attic floor for that much under it. */
  const over = covers.flatMap((c) => {
    const z = c.floor + below.ceiling + level.floorThickness + HEADROOM_LEAST;
    return [
      { surface: c as Surface, z: z + (c.body?.thickness ?? 0) },
      ...c.dormers.map((d) => ({ surface: d as Surface, z: z + (d.body?.thickness ?? 0) })),
    ];
  });
  const hit = known.get(level);
  const same =
    hit?.over.length === over.length &&
    over.every((o, i) => hit.over[i]?.surface === o.surface && hit.over[i]?.z === o.z);
  if (hit && same) return hit.result;
  const areas = new Map<RoomId, number>();
  const lines: Line[] = [];
  for (const [room, area] of roomAreas(level)) {
    const r = level.rooms[room];
    if (!r || r.openToBelow) continue;
    const loops = [area.polygon, ...area.holes];
    const here = over.map((o) => ({ ...o, z: o.z + r.floorOffset }));
    areas.set(room, (r.ceiling ?? level.ceiling) < HEADROOM_LEAST ? 0 : areaAbove(here, loops));
    lines.push(...contours(here, loops));
  }
  const result = { areas, lines };
  known.set(level, { over, result });
  return result;
}
