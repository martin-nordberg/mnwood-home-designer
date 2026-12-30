/** What the user chooses for a room. */

import { isPlainName, ROOM_NAMES, useFromName } from "../data/rooms.ts";
import type { Room, RoomId } from "../model/types.ts";
import { defineCommand } from "./command.ts";
import { freeRoomName } from "./rooms.ts";
import { type At, levelIn, NO_LEVEL } from "./walls.ts";

export type RoomChange = Partial<
  Pick<Room, "name" | "use" | "ceilingShape" | "floorOffset" | "openToBelow">
> & { ceiling?: number | null };

export const updateRoom = defineCommand<At & { id: RoomId } & RoomChange>({
  id: "room.update",
  label: (a) =>
    a.name !== undefined
      ? "Rename room"
      : a.ceiling !== undefined || a.ceilingShape
        ? "Change ceiling"
        : a.floorOffset !== undefined
          ? "Change floor height"
          : a.openToBelow !== undefined
            ? "Open to below"
            : "Change room",
  apply(draft, { building, level: levelId, id, ceiling, ...change }, ctx) {
    const level = levelIn(draft, { building, level: levelId }, ctx);
    const room = level?.rooms[id];
    if (!level || !room) return NO_LEVEL;
    const { name, use } = change;
    // A name tells the use, and a room nobody named yet is called what it is.
    if (name !== undefined && use === undefined) change.use = useFromName(name) ?? room.use;
    if (use !== undefined && name === undefined && isPlainName(room.name, room.use))
      change.name = freeRoomName(level, use === "other" ? "Room" : ROOM_NAMES[use], id);
    Object.assign(room, change);
    if (ceiling === null) delete room.ceiling;
    else if (ceiling !== undefined) room.ceiling = ceiling;
  },
});
