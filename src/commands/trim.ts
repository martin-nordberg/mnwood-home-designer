/** The trim of a home, and of rooms that have their own [TRIM-01]. */

import { PROFILES, TRIM_LIMITS, TRIM_NAMES } from "../data/profiles.ts";
import type { BuildingId, LevelId, RoomId, TrimChoice, TrimPart } from "../model/types.ts";
import { activeVariant, defineCommand } from "./command.ts";

export const setTrim = defineCommand<{
  building: BuildingId;
  /** Of one room, instead of the home. */
  room?: { level: LevelId; id: RoomId };
  part: TrimPart;
  /** Without one it's as the home, or as usual. */
  choice?: TrimChoice;
}>({
  id: "trim",
  label: ({ part }) => `Change ${TRIM_NAMES[part].toLowerCase()}`,
  apply(draft, { building, room, part, choice }, ctx) {
    const b = activeVariant(draft, ctx).buildings[building];
    const on = room ? b?.levels[room.level]?.rooms[room.id] : b;
    if (!on) return { error: "That isn't there anymore." };
    if (choice) {
      const [least, most] = TRIM_LIMITS[part];
      if (choice.profile !== "none" && !PROFILES[part][choice.profile])
        return { error: "There's no such profile." };
      if (choice.size < least || choice.size > most)
        return { error: `${TRIM_NAMES[part]}: from ${least} to ${most} inches.` };
      on.trim = { ...on.trim, [part]: { ...choice } };
    } else if (on.trim) {
      delete on.trim[part];
      if (!Object.keys(on.trim).length) delete on.trim;
    }
    return undefined;
  },
});
