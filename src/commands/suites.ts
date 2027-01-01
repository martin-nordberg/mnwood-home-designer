/** Suites of rooms, such as the main home and an in-law's [SUITE-01, SUITE-02]. */

import type { LevelId, Privacy, RoomId, Suite, SuiteId } from "../model/types.ts";
import { activeVariant, defineCommand } from "./command.ts";

const GONE = { error: "That suite is gone." };

export interface RoomAt {
  building: string;
  level: LevelId;
  id: RoomId;
}

/** Puts rooms in a suite, or takes them out of theirs. */
export const assignSuite = defineCommand<{ rooms: RoomAt[]; suite: SuiteId | "shared" | null }>({
  id: "suite.assign",
  label: (a) => (a.suite ? "Assign to suite" : "Take out of suite"),
  apply(draft, { rooms, suite }, ctx) {
    const v = activeVariant(draft, ctx);
    if (suite && suite !== "shared" && !v.suites?.[suite]) return GONE;
    for (const { building, level, id } of rooms) {
      const room = v.buildings[building]?.levels[level]?.rooms[id];
      if (!room) continue;
      if (suite) room.suite = suite;
      else delete room.suite;
    }
  },
});

export const addSuite = defineCommand<{ id: SuiteId; suite: Suite; rooms?: RoomAt[] }>({
  id: "suite.add",
  label: () => "Add suite",
  apply(draft, { id, suite, rooms = [] }, ctx) {
    const v = activeVariant(draft, ctx);
    v.suites = { ...v.suites, [id]: suite };
    for (const { building, level, id: r } of rooms) {
      const room = v.buildings[building]?.levels[level]?.rooms[r];
      if (room) room.suite = id;
    }
  },
});

export const changeSuite = defineCommand<{ id: SuiteId; change: Partial<Suite> }>({
  id: "suite.change",
  label: () => "Change suite",
  apply(draft, { id, change }, ctx) {
    const suite = activeVariant(draft, ctx).suites?.[id];
    if (!suite) return GONE;
    if (change.name !== undefined && !change.name.trim()) return { error: "A suite needs a name." };
    Object.assign(suite, change);
  },
});

/** Its rooms are in none, then. */
export const deleteSuite = defineCommand<{ id: SuiteId }>({
  id: "suite.delete",
  label: () => "Delete suite",
  apply(draft, { id }, ctx) {
    const v = activeVariant(draft, ctx);
    if (!v.suites?.[id]) return GONE;
    delete v.suites[id];
    for (const b of Object.values(v.buildings))
      for (const l of Object.values(b.levels))
        for (const r of Object.values(l.rooms)) if (r.suite === id) delete r.suite;
  },
});

/** Who rooms are for; `null` is what their use suggests [FLOW-06]. */
export const setPrivacy = defineCommand<{ rooms: RoomAt[]; privacy: Privacy | null }>({
  id: "room.privacy",
  label: () => "Change who a room is for",
  apply(draft, { rooms, privacy }, ctx) {
    const v = activeVariant(draft, ctx);
    for (const { building, level, id } of rooms) {
      const room = v.buildings[building]?.levels[level]?.rooms[id];
      if (!room) continue;
      if (privacy) room.privacy = privacy;
      else delete room.privacy;
    }
  },
});
