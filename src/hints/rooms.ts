/** Rooms without a way in, bedrooms without a window, and levels without a bathroom [HINT-01]. */

import { isWindow } from "../data/openings.ts";
import { inArea } from "../derive/levelGraph.ts";
import { roomGraph, roomKey } from "../derive/roomGraph.ts";
import type { LevelRule } from "./hint.ts";

export const entryHints: LevelRule = ({ level, areas, building, id, item }, v) => {
  const { from } = roomGraph(v);
  // One climbs into an attic through a hatch.
  if (level.attic) return [];
  return Object.entries(level.rooms).flatMap(([r, room]) =>
    !areas.has(r) || room.openToBelow || from.has(roomKey(building, id, r))
      ? []
      : [
          {
            kind: "entry",
            message: `${room.name}: no door or opening leads to it`,
            items: [item("room", r)],
          },
        ],
  );
};

export const bedroomHints: LevelRule = ({ level, areas, graph, beside, item }) => {
  const openings = Object.values(level.openings);
  const dormers = level.attic ? (beside.covers ?? []).flatMap((c) => c.dormers) : [];
  return Object.entries(level.rooms).flatMap(([r, room]) => {
    const area = areas.get(r);
    if (!area || room.use !== "bedroom") return [];
    const lit =
      area.sides.some(({ segment, side }) => {
        const s = graph.segments[segment];
        if (!s || (side === "left" ? s.rightRoom : s.leftRoom) >= 0) return false;
        return openings.some(
          (o) =>
            (isWindow(o.type) || o.type === "slidingGlass" || o.style === "french") &&
            o.host.wall === s.wall &&
            o.at >= s.start &&
            o.at <= s.end,
        );
      }) ||
      dormers.some(
        ({ front, w, back, windows }) =>
          windows.length > 0 &&
          [0.25, 0.5, 0.75].some((k) =>
            inArea([front[0] + w[0] * back * k, front[1] + w[1] * back * k], area),
          ),
      );
    if (lit) return [];
    return [
      {
        kind: "bedroom",
        message: `${room.name}: a bedroom without a window on an outside wall`,
        items: [item("room", r)],
      },
    ];
  });
};

export const bathHints: LevelRule = ({ level, areas, things, building, id }) => {
  const bedrooms = Object.entries(level.rooms).some(
    ([r, x]) => x.use === "bedroom" && areas.has(r),
  );
  return bedrooms && !things.some((t) => t.what === "toilet")
    ? [
        {
          kind: "bath",
          message: `${level.name}: bedrooms, but no toilet`,
          items: [{ kind: "level", building, level: id }],
        },
      ]
    : [];
};
