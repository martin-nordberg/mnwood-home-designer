/** Whole levels: new ones from the walls beside them, copies, and their order [LEVEL-03]. */

import { levelGraph } from "../derive/levelGraph.ts";
import type { Segment } from "../derive/wallGraph.ts";
import { newLevel } from "../model/factory.ts";
import type { Building, BuildingId, Level, LevelId, WallId } from "../model/types.ts";
import { activeVariant, type CommandCtx, defineCommand } from "./command.ts";
import { addLine, type NewWall, settle } from "./walls.ts";

const GONE = { error: "That building or level isn't there anymore." };

/** The walls with the outdoors on one side, without the parts of them that are indoors. */
export function outerWalls(level: Level): NewWall[] {
  const runs = new Map<WallId, Segment[][]>();
  for (const s of levelGraph(level).segments) {
    const wall = level.walls[s.wall];
    if (!wall || !["exterior", "glazed", "interior"].includes(wall.kind)) continue;
    if (s.leftRoom < 0 === s.rightRoom < 0) continue;
    const list = runs.get(s.wall) ?? [];
    const last = list.at(-1);
    if (last && Math.abs((last.at(-1) as Segment).end - s.start) < 0.01) last.push(s);
    else list.push([s]);
    runs.set(s.wall, list);
  }
  return [...runs].flatMap(([id, list]) => {
    const { kind, line, thickness } = level.walls[id] as Level["walls"][string];
    return list.map(
      (run): NewWall => ({
        a: (run[0] as Segment).from,
        b: (run.at(-1) as Segment).to,
        // A conservatory's glass doesn't carry on upstairs.
        kind: kind === "glazed" ? "exterior" : kind,
        line,
        ...(thickness === undefined || kind === "glazed" ? {} : { thickness }),
      }),
    );
  });
}

/** Add a level on top, or under all others, with the outer walls of the one next to it. */
export const addLevel = defineCommand<{
  building: BuildingId;
  id: LevelId;
  name: string;
  at: "top" | "bottom";
  walls?: boolean;
  /** Within the roof over the top level [LEVEL-08]. */
  attic?: boolean;
}>({
  id: "level.add",
  label: (a) => `Add ${a.name}`,
  apply(draft, a, ctx) {
    const b = activeVariant(draft, ctx).buildings[a.building];
    if (!b) return GONE;
    const top = b.levels[b.levelOrder.at(-1) as LevelId];
    if (a.attic && top?.attic) return { error: "There's an attic already." };
    const last = a.at === "top" && top?.attic ? -2 : -1; // an attic stays on top
    const beside = b.levels[(a.at === "top" ? b.levelOrder.at(last) : b.levelOrder[0]) as LevelId];
    const level = newLevel(a.name);
    if (a.walls && beside) {
      const empty = newLevel(a.name);
      for (const w of outerWalls(beside as Level)) addLine(level, w, ctx);
      settle(level, empty, ctx);
    }
    if (a.attic) level.attic = true;
    b.levels[a.id] = level;
    if (a.at === "top") b.levelOrder.splice(b.levelOrder.length + last + 1, 0, a.id);
    else b.levelOrder.unshift(a.id);
  },
});

/** A copy with IDs of its own. */
export function copyLevel(level: Level, ctx: Pick<CommandCtx, "newId">): Level {
  const ids = new Map<string, string>();
  for (const group of [
    level.nodes,
    level.walls,
    level.rooms,
    level.openings,
    level.notes,
    level.items,
    level.dims.manual,
  ])
    for (const id of Object.keys(group)) ids.set(id, ctx.newId());
  const renew = (x: unknown): unknown => {
    if (typeof x === "string") return ids.get(x) ?? x;
    if (Array.isArray(x)) return x.map(renew);
    if (typeof x !== "object" || x === null) return x;
    return Object.fromEntries(Object.entries(x).map(([k, v]) => [ids.get(k) ?? k, renew(v)]));
  };
  // A dimension's key names what's at its ends.
  const key = (k: string) =>
    k
      .split(/([:|>/ ])/)
      .map((part) => ids.get(part) ?? part)
      .join("");
  const { name, dims, notes, tracing, ...rest } = level;
  return {
    ...(renew(rest) as Omit<Level, "name" | "dims" | "notes" | "tracing">),
    name,
    // A note's text is the user's own, whatever it says.
    notes: Object.fromEntries(
      Object.entries(notes).map(([id, n]) => [ids.get(id) as string, { ...n }]),
    ),
    dims: {
      changes: Object.fromEntries(Object.entries(dims.changes).map(([k, c]) => [key(k), { ...c }])),
      manual: renew(dims.manual) as Level["dims"]["manual"],
    },
  };
}

/** A full copy, right above. */
export const duplicateLevel = defineCommand<{
  building: BuildingId;
  from: LevelId;
  id: LevelId;
  name: string;
}>({
  id: "level.duplicate",
  label: () => "Duplicate level",
  apply(draft, a, ctx) {
    const b = activeVariant(draft, ctx).buildings[a.building] as Building | undefined;
    const level = b?.levels[a.from];
    if (!b || !level) return GONE;
    if (level.attic) return { error: "A house has one attic." };
    b.levels[a.id] = { ...copyLevel(level, ctx), name: a.name };
    b.levelOrder.splice(b.levelOrder.indexOf(a.from) + 1, 0, a.id);
  },
});

/** Changes places with the level above or below. The first floor stays at the same height. */
export const moveLevel = defineCommand<{ building: BuildingId; id: LevelId; by: 1 | -1 }>({
  id: "level.move",
  label: (a) => (a.by > 0 ? "Move level up" : "Move level down"),
  apply(draft, a, ctx) {
    const b = activeVariant(draft, ctx).buildings[a.building];
    const at = b?.levelOrder.indexOf(a.id) ?? -1;
    if (!b || at < 0) return GONE;
    const other = b.levelOrder[at + a.by];
    if (other === undefined) return { error: "There's no level there to change places with." };
    if (b.levels[a.id]?.attic || b.levels[other]?.attic)
      return { error: "The attic stays on top." };
    const first = b.levelOrder.indexOf(b.firstFloor);
    b.levelOrder[at] = other;
    b.levelOrder[at + a.by] = a.id;
    b.firstFloor = b.levelOrder[first] as LevelId;
  },
});
