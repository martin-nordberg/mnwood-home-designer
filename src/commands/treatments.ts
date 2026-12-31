/** Wall treatments of a room, or on one wall of it [TRIM-04]. */

import { WALL_TREATMENTS } from "../data/treatments.ts";
import type { BuildingId, LevelId, RoomId, WallId, WallTreatment } from "../model/types.ts";
import { activeVariant, defineCommand } from "./command.ts";

export const setWallTreatment = defineCommand<{
  building: BuildingId;
  level: LevelId;
  room: RoomId;
  /** Only on this one. */
  wall?: WallId;
  /** None takes it off a room, and makes a wall like its room again. */
  treatment?: WallTreatment;
}>({
  id: "treatment.wall",
  label: () => "Change wall treatment",
  apply(draft, { building, level, room, wall, treatment: t }, ctx) {
    const l = activeVariant(draft, ctx).buildings[building]?.levels[level];
    const r = l?.rooms[room];
    const w = wall === undefined ? undefined : l?.walls[wall];
    if (!r || (wall !== undefined && !w)) return { error: "That isn't there anymore." };
    if (t && t.kind !== "none") {
      const { limits, name } = WALL_TREATMENTS[t.kind];
      if (t.height < limits[0] || t.height > limits[1])
        return { error: `${name}: from ${limits[0]} to ${limits[1]} inches high.` };
    }
    if (w) {
      const { [room]: _, ...rest } = w.treatments ?? {};
      const next = t ? { ...rest, [room]: { ...t } } : rest;
      if (Object.keys(next).length) w.treatments = next;
      else delete w.treatments;
    } else if (t && t.kind !== "none") r.treatment = { ...t };
    else delete r.treatment;
    return undefined;
  },
});
