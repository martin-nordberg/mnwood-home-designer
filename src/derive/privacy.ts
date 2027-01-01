/** Which rooms are for guests, which aren't, and the front door [FLOW-06]. */

import { isWindow } from "../data/openings.ts";
import { PRIVACY } from "../data/rooms.ts";
import type { BuildingId, LevelId, OpeningId, Privacy, Room, Variant } from "../model/types.ts";
import { outward } from "./openings.ts";
import { OUTSIDE, type RoomGraph, type RoomKey } from "./roomGraph.ts";

/** What the user says, or else what its use suggests. */
export const privacyOf = (room: Pick<Room, "use" | "privacy">): Privacy =>
  room.privacy ?? PRIVACY[room.use];

/** The outside door that's most likely the front one. */
export function frontDoor(
  v: Variant,
): { building: BuildingId; level: LevelId; id: OpeningId } | undefined {
  const building = v.buildingOrder.find((b) => v.buildings[b]?.kind === "house");
  const b = building ? v.buildings[building] : undefined;
  const level = b?.levels[b.firstFloor];
  if (!building || !b || !level) return undefined;
  const all = Object.entries(level.openings).flatMap(([id, o]) => {
    const out =
      isWindow(o.type) || o.type === "garage" || o.sill > 0 ? undefined : outward(level, o);
    return out ? [{ id, n: out[1] + (o.type === "slidingGlass" ? 2 : 0) }] : [];
  });
  const id = all.sort((p, q) => p.n - q.n)[0]?.id;
  return id === undefined ? undefined : { building, level: b.firstFloor, id };
}

/** Every room from a start, with the one before it, by as few rooms of a kind as can be. */
export function fewest(
  { from }: RoomGraph,
  start: RoomKey,
  counts: (k: RoomKey) => boolean,
): Map<RoomKey, { n: number; before?: RoomKey }> {
  const out = new Map<RoomKey, { n: number; before?: RoomKey }>([[start, { n: 0 }]]);
  const ring: RoomKey[][] = [[start]];
  for (let n = 0; n < ring.length; n++)
    for (const k of ring[n] ?? []) {
      if (out.get(k)?.n !== n) continue;
      for (const w of from.get(k) ?? []) {
        const to = w.a === k ? w.b : w.a;
        // Guests don't go back out and around the house.
        if (to === OUTSIDE) continue;
        const sum = n + (counts(to) ? 1 : 0);
        if (sum >= (out.get(to)?.n ?? Number.POSITIVE_INFINITY)) continue;
        out.set(to, { n: sum, before: k });
        const list = ring[sum];
        if (list) list.push(to);
        else ring[sum] = [to];
      }
    }
  return out;
}
