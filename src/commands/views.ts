/** Saved views [VIEW-09]: a camera with what it shows and leaves out. */

import type { SavedView, ViewId } from "../model/types.ts";
import { defineCommand } from "./command.ts";

const NO_NAME = { error: "A saved view needs a name." };
const GONE = { error: "That saved view is gone." };

/** Saves a view, or replaces the one with its ID. */
export const saveView = defineCommand<{ id: ViewId; view: SavedView }>({
  id: "view.save",
  label: (a) => `Save view ${a.view.name}`,
  apply(draft, a, ctx) {
    const variant = draft.variants[ctx.variant];
    const name = a.view.name.trim();
    if (!name) return NO_NAME;
    if (!variant) return GONE;
    variant.savedViews ??= {};
    variant.savedViews[a.id] = { ...structuredClone(a.view), name };
  },
});

export const renameView = defineCommand<{ id: ViewId; name: string }>({
  id: "view.rename",
  label: (a) => `Rename view to ${a.name}`,
  apply(draft, a, ctx) {
    const view = draft.variants[ctx.variant]?.savedViews?.[a.id];
    const name = a.name.trim();
    if (!view) return GONE;
    if (!name) return NO_NAME;
    view.name = name;
  },
});

export const deleteView = defineCommand<{ id: ViewId }>({
  id: "view.delete",
  label: () => "Delete saved view",
  apply(draft, a, ctx) {
    const views = draft.variants[ctx.variant]?.savedViews;
    if (!views?.[a.id]) return GONE;
    delete views[a.id];
  },
});
