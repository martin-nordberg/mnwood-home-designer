/** Stairs [STAIR-01, STAIR-06]. They belong to the building, since they join two levels. */

import { layStair, resolveStair } from "../derive/stairs.ts";
import type { P2 } from "../derive/wallGraph.ts";
import type { Building, BuildingId, Stair, StairId, Variant } from "../model/types.ts";
import { activeVariant, type CommandCtx, defineCommand } from "./command.ts";
import { plain } from "./walls.ts";

const GONE = { error: "That stair isn't there anymore." };

const buildingIn = (draft: Parameters<typeof activeVariant>[0], id: BuildingId, ctx: CommandCtx) =>
  (activeVariant(draft, ctx) as Variant).buildings[id] as Building | undefined;

export const addStair = defineCommand<{
  building: BuildingId;
  id: StairId;
  stair: Stair;
  /** The stair below that it was put on top of, which follows it from now on. */
  over?: StairId;
}>({
  id: "stair.add",
  label: (a) => (a.stair.drop === undefined ? "Add stairs" : "Add steps"),
  apply(draft, a, ctx) {
    const b = buildingIn(draft, a.building, ctx);
    if (!b?.levels[a.stair.from]) return { error: "That level isn't there anymore." };
    if (a.stair.drop === undefined && b.levelOrder.at(-1) === a.stair.from)
      return { error: "Stairs need a level above to lead to. Add one first." };
    b.stairs[a.id] = { ...a.stair };
    const lower = a.over === undefined ? undefined : b.stairs[a.over];
    if (lower) lower.under = a.id;
  },
});

export type StairChange = Partial<Omit<Stair, "from">>;

export const updateStair = defineCommand<{
  building: BuildingId;
  id: StairId;
  /** `under: undefined` lets go of the stair above, and it stays where it is. */
  change: StairChange;
  label?: string;
}>({
  id: "stair.update",
  label: (a) => a.label ?? "Change stairs",
  apply(draft, a, ctx) {
    const b = buildingIn(draft, a.building, ctx);
    if (!b?.stairs[a.id]) return GONE;
    const { width = 36, tread = 10 } = a.change;
    if (width < 18 || tread < 4) return { error: "That's too small for a stair." };
    const own = Object.keys(a.change).some((k) => k !== "sides" && k !== "under");
    if (own || ("under" in a.change && a.change.under === undefined)) free(b, a.id);
    const s = b.stairs[a.id] as Stair;
    const door = s.drop === undefined || "x" in a.change || "y" in a.change ? undefined : topOf(s);
    for (const [key, value] of Object.entries(a.change)) {
      if (value === undefined) delete (s as unknown as Record<string, unknown>)[key];
      else Object.assign(s, { [key]: value });
    }
    s.angle = ((s.angle % 360) + 360) % 360;
    if (door) {
      // Outdoor steps stay at the door, and reach farther out.
      const top = topOf(s);
      s.x += door[0] - top[0];
      s.y += door[1] - top[1];
    }
  },
});

/** Where outdoor steps end. */
const topOf = (s: Stair): P2 =>
  layStair({ id: "", stair: plain(s), from: s.from, bottom: -(s.drop ?? 0), top: 0 }).path.at(
    -1,
  ) as P2;

/** From now on it has a place of its own. */
function free(b: Building, id: StairId): void {
  if (b.stairs[id]?.under === undefined) return;
  const { under: _, ...own } = resolveStair(plain(b) as Building, id) as Stair;
  b.stairs[id] = own;
}

/** Those that followed it stay where they are. */
export function removeStairs(b: Building, ids: readonly StairId[]): void {
  const gone = new Set(ids);
  for (const [id, s] of Object.entries(b.stairs))
    if (s.under !== undefined && gone.has(s.under)) free(b, id);
  for (const id of gone) delete b.stairs[id];
}

export const deleteStairs = defineCommand<{ building: BuildingId; ids: StairId[] }>({
  id: "stair.delete",
  label: () => "Delete stairs",
  apply(draft, a, ctx) {
    const b = buildingIn(draft, a.building, ctx);
    if (!b) return GONE;
    removeStairs(b, a.ids);
  },
});
