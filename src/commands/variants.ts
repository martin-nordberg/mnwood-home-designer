/** Variants: complete, independent copies of the design [FILE-08]. */

import { current } from "immer";
import { newVariant } from "../model/factory.ts";
import type { BuildingId, Variant, VariantId } from "../model/types.ts";
import { activeVariant, defineCommand } from "./command.ts";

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

/** What can be taken over from another variant, besides what one copies and pastes. */
export const VARIANT_PARTS = ["site", "interior", "exterior", "routines"] as const;
export type VariantPart = (typeof VARIANT_PARTS)[number];

/**
 * Brings parts of another variant into the one that's being edited. Copies of a variant keep the
 * IDs, so a building that's in both takes the place of the one here.
 */
export const bringParts = defineCommand<{
  from: VariantId;
  buildings?: readonly BuildingId[];
  parts?: readonly VariantPart[];
}>({
  id: "variant.bring",
  label: () => "Bring in from another variant",
  apply(draft, { from, buildings = [], parts = [] }, ctx) {
    const source = draft.variants[from];
    const v = activeVariant(draft, ctx);
    if (!source || source === v) return { error: "That variant can't be copied from." };
    const old = current(source) as Variant;
    for (const id of buildings) {
      const b = old.buildings[id];
      if (!b) continue;
      if (!v.buildings[id]) v.buildingOrder.push(id);
      v.buildings[id] = b;
      // Its rooms may be in suites that aren't here yet.
      for (const level of Object.values(b.levels))
        for (const { suite } of Object.values(level.rooms)) {
          const s = suite && old.suites?.[suite];
          if (s && !v.suites?.[suite]) v.suites = { ...v.suites, [suite]: s };
        }
    }
    if (parts.includes("site")) v.site = old.site;
    if (parts.includes("interior")) v.schemes.interior = old.schemes.interior;
    if (parts.includes("exterior")) v.schemes.exterior = old.schemes.exterior;
    if (parts.includes("routines") && old.routines) v.routines = { ...v.routines, ...old.routines };
  },
});
