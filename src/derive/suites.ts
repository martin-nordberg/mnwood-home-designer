/** The suites of a home, and how large they are (design §11) [SUITE-02, SUITE-03]. */

import type {
  Building,
  BuildingId,
  LevelId,
  Room,
  RoomId,
  SuiteId,
  Variant,
} from "../model/types.ts";
import { roomFloor } from "./floorArea.ts";
import { roomAreas } from "./levelGraph.ts";
import { type RoomKey, roomKey } from "./roomGraph.ts";

export interface PlacedRoom {
  key: RoomKey;
  building: BuildingId;
  level: LevelId;
  id: RoomId;
  room: Room;
  b: Building;
}

/** Every room that has its walls, by building and from the bottom up. */
export const allRooms = (v: Pick<Variant, "buildings" | "buildingOrder">): PlacedRoom[] =>
  v.buildingOrder.flatMap((building) => {
    const b = v.buildings[building];
    if (!b) return [];
    return b.levelOrder.flatMap((level) => {
      const l = b.levels[level];
      const areas = l && roomAreas(l);
      return Object.entries(l?.rooms ?? {}).flatMap(([id, room]) =>
        areas?.has(id) ? [{ key: roomKey(building, level, id), building, level, id, room, b }] : [],
      );
    });
  });

/** The suite of a room, if it still exists. */
export const suiteOf = (
  { suites = {} }: Pick<Variant, "suites">,
  room: Pick<Room, "suite">,
): SuiteId | "shared" | undefined =>
  room.suite === "shared" || (room.suite && suites[room.suite]) ? room.suite : undefined;

/** Square inches by suite; "" is what's in none. */
export function suiteAreas(v: Variant): Map<SuiteId | "shared" | "", number> {
  const out = new Map<string, number>();
  for (const { room, id, level, b } of allRooms(v)) {
    const l = b.levels[level];
    if (!l || room.openToBelow) continue;
    const key = suiteOf(v, room) ?? "";
    out.set(key, (out.get(key) ?? 0) + roomFloor(l, id));
  }
  return out;
}
