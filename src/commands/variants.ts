/** Variants: complete, independent copies of the design [FILE-08]. */

import { current } from "immer";
import { newVariant } from "../model/factory.ts";
import type { VariantId } from "../model/types.ts";
import { defineCommand } from "./command.ts";

export const addVariant = defineCommand<{ id: VariantId; name: string }>({
  id: "variant.add",
  label: () => "Add variant",
  apply(draft, { id, name }, ctx) {
    if (draft.variants[id]) return { error: "That variant already exists." };
    draft.variants[id] = newVariant(name, ctx.newId);
    draft.variantOrder.push(id);
  },
});

export const duplicateVariant = defineCommand<{ from: VariantId; id: VariantId; name: string }>({
  id: "variant.duplicate",
  label: () => "Duplicate variant",
  apply(draft, { from, id, name }) {
    const source = draft.variants[from];
    if (!source || draft.variants[id]) return { error: "That variant can't be copied." };
    // The model is never changed in place, so the copy can share its parts until one is edited.
    draft.variants[id] = { ...current(source), name };
    draft.variantOrder.splice(draft.variantOrder.indexOf(from) + 1, 0, id);
  },
});

export const renameVariant = defineCommand<{ id: VariantId; name: string }>({
  id: "variant.rename",
  label: () => "Rename variant",
  apply(draft, { id, name }) {
    const v = draft.variants[id];
    if (!v || !name.trim()) return { error: "A variant needs a name." };
    v.name = name.trim();
  },
});

export const deleteVariant = defineCommand<{ id: VariantId }>({
  id: "variant.delete",
  label: () => "Delete variant",
  apply(draft, { id }) {
    if (!draft.variants[id]) return { error: "That variant isn't there." };
    if (draft.variantOrder.length === 1) return { error: "A design needs at least one variant." };
    delete draft.variants[id];
    draft.variantOrder = draft.variantOrder.filter((x) => x !== id);
  },
});
