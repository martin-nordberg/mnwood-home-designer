/** What's really broken in a plan, for the problems drawer (design §13) [DP-03]. */

import { openingKind } from "../data/openings.ts";
import { type Beside, besideLevel, remember } from "../derive/beside.ts";
import { hasFloorAbove } from "../derive/ceilings.ts";
import { behindStairs } from "../derive/doorway.ts";
import { roomAreas } from "../derive/levelGraph.ts";
import { roomsUnder } from "../derive/openBelow.ts";
import { openingFits, overlappingOpenings } from "../derive/openings.ts";
import { tooTall } from "../derive/wallTop.ts";
import type { Building, Level, Variant } from "../model/types.ts";
import type { Problem } from "./problems.ts";

interface Found {
  kind: "opening" | "room" | "stair" | "roof" | "dormer" | "level";
  id: string;
  message: string;
}

const levelProblems = remember((level: Level, beside: Beside): Found[] => {
  const { above, below, stairs = [], roofs = [], covers = [] } = beside;
  const over = new Set(overlappingOpenings(level));
  const openings = Object.entries(level.openings).flatMap(([id, o]): Found[] => {
    const name = openingKind(o.type).name;
    if (!openingFits(level, o))
      return [{ kind: "opening", id, message: `${name}: runs past the end of its wall` }];
    if (tooTall(level, o, beside))
      return [{ kind: "opening", id, message: `${name}: too tall for its wall` }];
    return over.has(id)
      ? [{ kind: "opening", id, message: `${name}: overlaps the one beside it` }]
      : [];
  });
  const doors = Object.entries(level.openings).flatMap(([id, o]): Found[] =>
    behindStairs(level, o, beside)
      ? [
          {
            kind: "opening",
            id,
            message: `${openingKind(o.type).name}: the stairs are in the way`,
          },
        ]
      : [],
  );
  const rooms = [...roomAreas(level)].flatMap(([id, area]): Found[] => {
    const room = level.rooms[id];
    if (!room) return [];
    const say = (message: string): Found => ({
      kind: "room",
      id,
      message: `${room.name}: ${message}`,
    });
    const out: Found[] = [];
    if (room.openToBelow && !below) out.push(say("open to below, but no level is under it"));
    if (room.openToBelow && below && roomsUnder(area, below).length > 1)
      out.push(say("open to more than one room below"));
    if ((room.ceiling ?? 0) > level.ceiling && hasFloorAbove(area, above))
      out.push(say("its ceiling is higher than the floor above allows"));
    return out;
  });
  const nowhere = stairs.flatMap((s): Found[] =>
    s.to === undefined && s.stair.drop === undefined
      ? [{ kind: "stair", id: s.id, message: "Stairs: there's no level above to lead to" }]
      : [],
  );
  const bare: Found[] =
    level.attic && !covers.length
      ? [
          {
            kind: "level",
            id: "",
            message: `${level.name}: no roof over it. Add one with the roof tool`,
          },
        ]
      : [];
  const failed = roofs.flatMap((r): Found[] =>
    r.result.ok ? [] : [{ kind: "roof", id: r.id, message: `${r.roof.name}: ${r.result.message}` }],
  );
  const lost = roofs.flatMap((r): Found[] => {
    const n = Object.keys(r.roof.lost ?? {}).length;
    if (!n) return [];
    const what = n === 1 ? "an edge lost its settings" : `${n} edges lost their settings`;
    return [{ kind: "roof", id: r.id, message: `${r.roof.name}: ${what}, as the wall is gone` }];
  });
  const dormers = roofs.flatMap((r) =>
    r.dormers.flatMap((d): Found[] =>
      d.problem ? [{ kind: "dormer", id: d.id, message: `Dormer: ${d.problem}` }] : [],
    ),
  );
  return [...openings, ...doors, ...rooms, ...nowhere, ...failed, ...lost, ...dormers, ...bare];
});

export function planProblems(variant: Variant): Problem[] {
  return variant.buildingOrder.flatMap((building) => {
    const b = variant.buildings[building] as Building;
    return b.levelOrder.flatMap((level) =>
      levelProblems(b.levels[level] as Level, besideLevel(b, level)).map(
        ({ kind, id, message }): Problem => ({
          id: `${building}/${level}/${id}`,
          kind: kind === "roof" || kind === "dormer" ? "roof" : "wall",
          severity: "warning",
          message,
          items: [kind === "level" ? { kind, building, level } : { kind, building, level, id }],
        }),
      ),
    );
  });
}
