/** The floor of each room with that of its bay windows [DIM-05, OPEN-08]. */

import type { Level, RoomId } from "../model/types.ts";
import { bayFloor } from "./bay.ts";
import { levelGraph, roomAreas } from "./levelGraph.ts";
import { openingAxes } from "./openings.ts";

/** What bays add to their rooms, in square inches. Those over a seat have no floor. */
export function bayFloors(level: Level): ReadonlyMap<RoomId, { inside: number; outside: number }> {
  const out = new Map<RoomId, { inside: number; outside: number }>();
  const bays = Object.values(level.openings).filter((o) => o.type === "bay" && o.sill <= 0.5);
  if (!bays.length) return out;
  const { rooms, segments } = levelGraph(level);
  const names = new Map([...roomAreas(level)].map(([id, a]) => [a, id]));
  for (const o of bays) {
    const w = openingAxes(level, o);
    const s = segments.find((x) => x.wall === o.host.wall && x.start <= o.at && x.end >= o.at);
    // The room is on the other side from where it stands out.
    const area = s && rooms[o.swing === "left" ? s.rightRoom : s.leftRoom];
    const id = area && names.get(area);
    if (!w || id === undefined) continue;
    const more = bayFloor(o, w.left - w.right);
    const was = out.get(id) ?? { inside: 0, outside: 0 };
    out.set(id, { inside: was.inside + more.inside, outside: was.outside + more.outside });
  }
  return out;
}

/** A room's clear floor, with its bays. */
export const roomFloor = (level: Level, id: RoomId): number =>
  (roomAreas(level).get(id)?.area ?? 0) + (bayFloors(level).get(id)?.inside ?? 0);
