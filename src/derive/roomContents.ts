/** What stands in each room: sinks, appliances and fixtures (design §9.6) [SUITE-04, HINT-01]. */

import type {
  ApplianceType,
  FixtureKind,
  ItemId,
  Level,
  RoomId,
  SinkType,
} from "../model/types.ts";
import { isRun, onRun, placedUnits, roomUnder } from "./cabinetRuns.ts";
import { itemAxes } from "./items.ts";
import type { P2 } from "./wallGraph.ts";

export interface Thing {
  what: `sink:${SinkType}` | ApplianceType | FixtureKind;
  item: ItemId;
  /** The middle of its front. */
  at: P2;
  room?: RoomId;
}

const known = new WeakMap<Level["items"], { level: Level; things: Thing[] }>();

export function thingsIn(level: Level): Thing[] {
  const hit = known.get(level.items);
  if (
    hit &&
    hit.level.walls === level.walls &&
    hit.level.nodes === level.nodes &&
    hit.level.rooms === level.rooms
  )
    return hit.things;
  const things = Object.entries(level.items).flatMap(([item, i]): Thing[] => {
    const put = (what: Thing["what"], at: P2, inside: P2): Thing => {
      const room = roomUnder(level, inside)?.id;
      return { what, item, at, ...(room ? { room } : {}) };
    };
    if (i.type === "size") return [];
    if (!isRun(i)) {
      const { v } = itemAxes(i);
      const at: P2 = [i.x - (v[0] * i.depth) / 2, i.y - (v[1] * i.depth) / 2];
      return [put(i.kind, at, [i.x, i.y])];
    }
    return placedUnits(i).flatMap(({ unit, x }) => {
      const c = unit.content;
      const m = x + unit.width / 2;
      const [at, inside] = [onRun(i, m, 0), onRun(i, m, i.depth / 2)];
      if (c.kind === "appliance") return [put(c.type, at, inside)];
      return c.kind === "cabinet" && c.sink ? [put(`sink:${c.sink}`, at, inside)] : [];
    });
  });
  known.set(level.items, { level, things });
  return things;
}
