/** Painting (design §12) [COLOR-03, COLOR-04, COLOR-08 to COLOR-10]. */

import type { Draft } from "immer";
import { ROLES } from "../data/looks.ts";
import { type Own, over, usualFinish } from "../derive/finishes.ts";
import {
  type BuildingId,
  type Design,
  EXTERIOR_ROLES,
  type ExteriorRole,
  type Finish,
  type LevelId,
  type PaintColor,
  type Role,
  type RoomId,
  type Variant,
} from "../model/types.ts";
import { activeVariant, defineCommand } from "./command.ts";
import { plain } from "./walls.ts";

/** Where paint goes: everywhere by the scheme, a room, or one surface. */
export type PaintTarget =
  | { kind: "role"; role: Role }
  | { kind: "room"; building: BuildingId; level: LevelId; id: RoomId; role: Role }
  | { kind: "own"; building: BuildingId; level: LevelId; own: Own };

export const outdoors = (role: Role): role is ExteriorRole =>
  (EXTERIOR_ROLES as readonly Role[]).includes(role);

type Keeps = { finishes?: Record<string, Finish> | undefined };

/** What holds the finishes of a target. */
function holder(v: Draft<Variant>, t: PaintTarget): { on: Keeps; key: string } | undefined {
  if (t.kind === "role") {
    const set = v.schemes[outdoors(t.role) ? "exterior" : "interior"];
    const on = set.schemes[set.active];
    return on && { on, key: t.role };
  }
  const b = v.buildings[t.building];
  const level = b?.levels[t.level];
  if (t.kind === "room") {
    const on = level?.rooms[t.id];
    return on && { on, key: t.role };
  }
  const { kind, id, key } = t.own;
  const on = {
    wall: level?.walls,
    opening: level?.openings,
    stair: b?.stairs,
    roof: b?.roofs,
    dormer: b?.dormers,
    chimney: b?.chimneys,
    platform: b?.platforms,
    item: level?.items as Record<string, Keeps> | undefined,
  }[kind]?.[id];
  return on && { on, key };
}

/** Everything in a design that can have finishes. */
function* keepers(d: Design): Generator<Keeps> {
  for (const v of Object.values(d.variants)) {
    for (const set of Object.values(v.schemes)) yield* Object.values(set.schemes);
    for (const b of Object.values(v.buildings)) {
      yield* Object.values(b.stairs);
      yield* Object.values(b.roofs);
      yield* Object.values(b.dormers);
      yield* Object.values(b.chimneys);
      yield* Object.values(b.platforms);
      for (const l of Object.values(b.levels)) {
        yield* Object.values(l.walls);
        yield* Object.values(l.rooms);
        yield* Object.values(l.openings);
        yield* Object.values(l.items) as Keeps[];
      }
    }
  }
}

/** The design keeps only the colors that something uses [COLOR-02]. */
export function dropColors(draft: Draft<Design>): void {
  const used = new Set<string>();
  for (const { finishes } of keepers(plain(draft) as Design))
    for (const f of Object.values(finishes ?? {}))
      if (f && "color" in f && f.color) used.add(f.color);
  for (const id of Object.keys(draft.colors)) if (!used.has(id)) delete draft.colors[id];
}

/** Keeps a color in the design. An error if it's in neither. */
export function takeColor(
  draft: Draft<Design>,
  finish: Finish | undefined,
  color: PaintColor | undefined,
): { error: string } | undefined {
  if (!finish || !("color" in finish) || !finish.color) return undefined;
  const c = color ?? draft.colors[finish.color];
  if (!c || c.id !== finish.color) return { error: "That color isn't in the design." };
  draft.colors[c.id] = { ...c };
  return undefined;
}

/** Without a finish, it goes back to what it would be otherwise. */
export const paint = defineCommand<{
  targets: PaintTarget[];
  finish?: Finish;
  color?: PaintColor;
}>({
  id: "paint",
  label: ({ targets: [t], finish }) => {
    const what = !t || t.kind === "own" ? "" : ` ${ROLES[t.role].name.toLowerCase()}`;
    return finish ? `Paint${what}` : `Remove paint${what && ` from${what}`}`;
  },
  apply(draft, { targets, finish, color }, ctx) {
    const wrong = takeColor(draft, finish, color);
    if (wrong) return wrong;
    const v = activeVariant(draft, ctx);
    for (const t of targets) {
      if (t.kind === "role" && finish?.kind === "role")
        return { error: "A scheme needs a color of its own for that." };
      const h = holder(v, t);
      if (!h) return { error: "That isn't there anymore." };
      const { [h.key]: was, ...rest } = h.on.finishes ?? {};
      const under = was ?? (t.kind === "role" ? usualFinish(t.role) : undefined);
      const next = finish ? { ...rest, [h.key]: { ...(over(finish, under) as Finish) } } : rest;
      if (t.kind === "role" || Object.keys(next).length) h.on.finishes = next;
      else delete h.on.finishes;
    }
    dropColors(draft);
    return undefined;
  },
});
