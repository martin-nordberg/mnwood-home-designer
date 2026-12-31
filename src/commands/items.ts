/** Size rectangles [FIX-07]. */

import type { CabinetRun, Fixture, Item, ItemId, SizeItem } from "../model/types.ts";
import { defineCommand } from "./command.ts";
import { type At, levelIn, NO_LEVEL } from "./walls.ts";

export const addItem = defineCommand<At & { item: Item; id?: ItemId }>({
  id: "item.add",
  label: (a) => `Add ${a.item.name.toLowerCase() || "item"}`,
  apply(draft, a, ctx) {
    const level = levelIn(draft, a, ctx);
    if (!level) return NO_LEVEL;
    level.items[a.id ?? ctx.newId()] = a.item;
  },
});

export const updateItem = defineCommand<
  At & {
    id: ItemId;
    change: Partial<SizeItem> | Partial<CabinetRun> | Partial<Fixture>;
    label?: string;
  }
>({
  id: "item.update",
  label: (a) => a.label ?? "Change item",
  apply(draft, a, ctx) {
    const item = levelIn(draft, a, ctx)?.items[a.id];
    if (!item) return NO_LEVEL;
    const next = { ...item, ...a.change };
    if (next.width < 1 || next.depth < 1) return { error: "That's too small." };
    Object.assign(item, a.change);
    for (const [k, v] of Object.entries(a.change))
      if (v === undefined) delete (item as unknown as Record<string, unknown>)[k];
    item.angle = ((item.angle % 360) + 360) % 360;
  },
});
