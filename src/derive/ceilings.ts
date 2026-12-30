/** The ceilings of rooms (design §9.2) [LEVEL-05, LEVEL-07]. */

import type { Level, Room } from "../model/types.ts";
import type { Beside } from "./beside.ts";
import { inArea, roomAreas } from "./levelGraph.ts";
import { samples } from "./openBelow.ts";
import type { P2, RoomArea } from "./wallGraph.ts";

/** Is there a floor over any of it? */
export function hasFloorAbove(area: RoomArea, above: Level | undefined): boolean {
  if (!above) return false;
  const floors = [...roomAreas(above)].flatMap(([id, a]) =>
    above.rooms[id]?.openToBelow ? [] : [a],
  );
  for (const p of samples(area, 12)) if (floors.some((a) => inArea(p, a))) return true;
  return false;
}

/** How high the ceiling is over the level's floor. A floor above limits it. */
export function ceilingHeight(
  level: Level,
  room: Room | undefined,
  area: RoomArea | undefined,
  { above }: Beside,
): number {
  const h = room?.ceiling ?? level.ceiling;
  if (h <= level.ceiling || !area) return h;
  return hasFloorAbove(area, above) ? level.ceiling : h;
}

/** An arched ceiling's sides are lower than its middle by this much, for a clear width. */
export const archRise = (width: number, ceiling: number) =>
  Math.min(width / 4, Math.max(6, ceiling - 84));

/** The longer direction of a room: that of its longest side whose box is longest that way. */
export function longWay(area: RoomArea): { u: P2; box: [P2, P2] } {
  let best: { u: P2; box: [P2, P2]; score: number } | undefined;
  const { polygon } = area;
  polygon.forEach((p, i) => {
    const q = polygon[(i + 1) % polygon.length] as P2;
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (l < 1) return;
    for (const turn of [false, true]) {
      const e: P2 = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
      let u: P2 = turn ? [-e[1], e[0]] : e;
      // One of the two ways along it, always the same.
      if (u[0] < -1e-9 || (Math.abs(u[0]) < 1e-9 && u[1] < 0)) u = [-u[0], -u[1]];
      const x = polygon.map((c) => c[0] * u[0] + c[1] * u[1]);
      const y = polygon.map((c) => -c[0] * u[1] + c[1] * u[0]);
      const box: [P2, P2] = [
        [Math.min(...x), Math.min(...y)],
        [Math.max(...x), Math.max(...y)],
      ];
      const [w, d] = [box[1][0] - box[0][0], box[1][1] - box[0][1]];
      if (w < d - 0.01) continue;
      // The tightest box around the room.
      const score = -w * d;
      if (!best || score > best.score + 0.5) best = { u, box, score };
    }
  });
  return (
    best ?? {
      u: [1, 0],
      box: [
        [0, 0],
        [0, 0],
      ],
    }
  );
}
