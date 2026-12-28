/** What the user chooses for a room. */

import type { Room, RoomId } from "../model/types.ts";
import { defineCommand } from "./command.ts";
import { type At, levelIn, NO_LEVEL } from "./walls.ts";

export type RoomChange = Partial<
  Pick<Room, "name" | "use" | "ceilingShape" | "floorOffset" | "openToBelow">
> & { ceiling?: number | null };

export const updateRoom = defineCommand<At & { id: RoomId } & RoomChange>({
  id: "room.update",
  label: (a) => (a.name === undefined ? "Change room" : "Rename room"),
  apply(draft, { building, level: levelId, id, ceiling, ...change }, ctx) {
    const room = levelIn(draft, { building, level: levelId }, ctx)?.rooms[id];
    if (!room) return NO_LEVEL;
    Object.assign(room, change);
    if (ceiling === null) delete room.ceiling;
    else if (ceiling !== undefined) room.ceiling = ceiling;
  },
});
