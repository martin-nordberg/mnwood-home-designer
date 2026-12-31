/** Color schemes: a color for each role, indoors and outdoors separately [COLOR-09]. */

import type { Draft } from "immer";
import type { Design, SchemeId, Variant } from "../model/types.ts";
import { activeVariant, type CommandCtx, defineCommand } from "./command.ts";
import { dropColors } from "./finishes.ts";
import { plain } from "./walls.ts";

export type SchemeSide = keyof Variant["schemes"];
interface At {
  side: SchemeSide;
  id: SchemeId;
}

const setOf = (draft: Draft<Design>, ctx: CommandCtx, side: SchemeSide) =>
  activeVariant(draft, ctx).schemes[side];
const GONE = { error: "That scheme isn't there anymore." };

/** A new one starts as a copy of the active one, and takes its place. */
export const addScheme = defineCommand<At & { name: string }>({
  id: "scheme.add",
  label: () => "New color scheme",
  apply(draft, { side, id, name }, ctx) {
    const set = setOf(draft, ctx, side);
    const from = set.schemes[set.active];
    if (!from || set.schemes[id]) return GONE;
    set.schemes[id] = { ...structuredClone(plain(from)), name };
    set.order.splice(set.order.indexOf(set.active) + 1, 0, id);
    set.active = id;
    return undefined;
  },
});

export const useScheme = defineCommand<At>({
  id: "scheme.use",
  label: () => "Switch color scheme",
  apply(draft, { side, id }, ctx) {
    const set = setOf(draft, ctx, side);
    if (!set.schemes[id]) return GONE;
    set.active = id;
    return undefined;
  },
});

export const renameScheme = defineCommand<At & { name: string }>({
  id: "scheme.rename",
  label: () => "Rename color scheme",
  apply(draft, { side, id, name }, ctx) {
    const s = setOf(draft, ctx, side).schemes[id];
    if (!s) return GONE;
    if (!name.trim()) return { error: "A scheme needs a name." };
    s.name = name.trim();
    return undefined;
  },
});

export const deleteScheme = defineCommand<At>({
  id: "scheme.delete",
  label: () => "Delete color scheme",
  apply(draft, { side, id }, ctx) {
    const set = setOf(draft, ctx, side);
    const i = set.order.indexOf(id);
    if (i < 0) return GONE;
    if (set.order.length === 1) return { error: "There's always one scheme." };
    set.order.splice(i, 1);
    delete set.schemes[id];
    if (set.active === id) set.active = set.order[Math.max(0, i - 1)] as SchemeId;
    dropColors(draft);
    return undefined;
  },
});
