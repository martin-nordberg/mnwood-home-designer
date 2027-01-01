/** How guests and daily routines get about [FLOW-03, FLOW-06, HINT-01]. */

import { fewest, frontDoor, privacyOf } from "../derive/privacy.ts";
import { OUTSIDE, roomGraph, roomKey } from "../derive/roomGraph.ts";
import { allRooms, type PlacedRoom } from "../derive/suites.ts";
import { stopName, stopsWay } from "../flow/routines.ts";
import { formatAbout } from "../model/format.ts";
import type { RoomUse } from "../model/types.ts";
import type { Hint, HintItem, HintRule } from "./hint.ts";

/** One goes to these. A hall can be part of the bedroom it's behind. */
const PLACES: readonly RoomUse[] = [
  "living",
  "dining",
  "kitchen",
  "library",
  "conservatory",
  "entry",
];

const list = new Intl.ListFormat("en-US");
const item = ({ building, level, id }: PlacedRoom): HintItem => ({
  kind: "room",
  building,
  level,
  id,
});

export const guestHints: HintRule = (v) => {
  const door = frontDoor(v);
  if (!door) return [];
  const graph = roomGraph(v);
  const house = roomKey(door.building, door.level, "");
  const way = graph.ways.find(
    (w) => w.id === door.id && [w.a, w.b].includes(OUTSIDE) && `${w.a}${w.b}`.includes(house),
  );
  const hall = way && (way.a === OUTSIDE ? way.b : way.a);
  if (!hall) return [];
  const rooms = allRooms(v).filter((r) => r.building === door.building);
  const by = new Map(rooms.map((r) => [r.key, r]));
  const shut = (k: string) => {
    const r = by.get(k)?.room;
    return !!r && privacyOf(r) === "private";
  };
  const ways = fewest(graph, hall, shut);
  /** The private rooms on the way there, if there are any. */
  const through = (key: string): PlacedRoom[] => {
    const out: PlacedRoom[] = [];
    for (let k = ways.get(key)?.before; k; k = ways.get(k)?.before) {
      const r = by.get(k);
      if (r && shut(k)) out.unshift(r);
    }
    return out;
  };
  const out = rooms.flatMap((r): Hint[] => {
    if (privacyOf(r.room) !== "public" || !(r.room.privacy || PLACES.includes(r.room.use)))
      return [];
    const crossed = through(r.key);
    if (!crossed.length) return [];
    return [
      {
        kind: "guests",
        message: `${r.room.name}: guests can only get there through ${list.format(crossed.map((c) => c.room.name))}`,
        items: [item(r), ...crossed.map(item)],
      },
    ];
  });
  // One bathroom is enough, but it has to be one.
  const baths = rooms.filter((r) => r.room.use === "bath" && ways.has(r.key));
  const [bath] = baths;
  if (bath && baths.every((r) => through(r.key).some((c) => c.room.use === "bedroom")))
    out.push({
      kind: "guests",
      about: "bath",
      message: "Guests can only get to a bathroom through a bedroom",
      items: baths.map(item),
    });
  return out;
};

export const routineHints: HintRule = (v) =>
  Object.entries(v.routines ?? {}).flatMap(([id, r]): Hint[] => {
    if (r.hidden || r.stops.length < 2) return [];
    const way = stopsWay(v, r.stops);
    const items = r.stops.flatMap((s): HintItem[] =>
      s.kind === "thing" || stopName(v, s) === undefined
        ? []
        : [
            {
              kind: s.kind === "door" ? "opening" : "room",
              building: s.building,
              level: s.level,
              id: s.id,
            },
          ],
    );
    const out: Hint[] = [];
    if (way.blocked)
      out.push({
        kind: "routine",
        about: `${id}/blocked`,
        message: `${r.name}: there's no way to walk between some of its stops`,
        items,
      });
    if (way.tight.length)
      out.push({
        kind: "routine",
        about: `${id}/tight`,
        message: `${r.name}: squeezes through ${formatAbout(Math.min(...way.tight.map((t) => t.width)))}`,
        items,
      });
    return out;
  });
