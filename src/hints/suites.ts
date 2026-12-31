/** What a suite needs to be lived in by itself [SUITE-04]. */

import { type Thing, thingsIn } from "../derive/roomContents.ts";
import { OUTSIDE, reachable, roomGraph } from "../derive/roomGraph.ts";
import { allRooms, type PlacedRoom, suiteOf } from "../derive/suites.ts";
import type { RoomUse } from "../model/types.ts";
import type { Hint, HintRule } from "./hint.ts";

/** One walks through these to get to a front door. */
const PORCHES: readonly RoomUse[] = ["porch", "garage"];

/** A room for this, or something in a room that makes it one. */
const NEEDS: { about: string; what: string; use: RoomUse; things: readonly Thing["what"][] }[] = [
  { about: "kitchen", what: "a kitchen", use: "kitchen", things: ["range", "cooktop"] },
  { about: "bath", what: "a bathroom", use: "bath", things: ["toilet"] },
  { about: "laundry", what: "a laundry", use: "laundry", things: ["washer"] },
];

const list = new Intl.ListFormat("en-US");

export const suiteHints: HintRule = (v) => {
  const rooms = allRooms(v);
  const by = new Map<string, PlacedRoom[]>();
  for (const r of rooms) {
    const s = suiteOf(v, r.room);
    if (s) by.set(s, [...(by.get(s) ?? []), r]);
  }
  const shared = by.get("shared") ?? [];
  by.delete("shared");
  // One suite is a house like any other.
  if (by.size < 2) return [];
  const graph = roomGraph(v);
  const room = new Map(rooms.map((r) => [r.key, r]));
  const things = new Set(
    rooms.flatMap(({ b, building, level }) => {
      const l = b.levels[level];
      return l ? thingsIn(l).map((t) => `${building}/${level}/${t.room}/${t.what}`) : [];
    }),
  );
  return [...by].flatMap(([id, mine]): Hint[] => {
    const name = v.suites?.[id]?.name ?? "";
    const own = new Set(mine.map((r) => r.key));
    const items = mine.map(({ building, level, id }) => ({
      kind: "room" as const,
      building,
      level,
      id,
    }));
    const say = (about: string, message: string): Hint => ({
      kind: "suite",
      about: `${id}/${about}`,
      message: `${name}: ${message}`,
      items,
    });
    const out: Hint[] = [];
    const entered = reachable(graph, [OUTSIDE], (k) =>
      PORCHES.includes(room.get(k)?.room.use ?? "other"),
    );
    if (!mine.some((r) => entered.has(r.key))) out.push(say("entrance", "no entrance of its own"));
    for (const { about, what, use, things: any } of NEEDS)
      if (!mine.some((r) => r.room.use === use || any.some((t) => things.has(`${r.key}/${t}`))))
        out.push(say(about, `no room is ${what}`));
    // Through its own rooms, shared ones and those of nobody, but not outdoors.
    const got = reachable(graph, own, (k) => {
      const s = room.get(k);
      const suite = s && suiteOf(v, s.room);
      return k !== OUTSIDE && (!suite || suite === "shared" || suite === id);
    });
    const far = shared.filter((r) => !got.has(r.key)).map((r) => r.room.name);
    if (far.length)
      out.push(say("way", `no way to ${list.format(far)} without crossing another suite`));
    return out;
  });
};
