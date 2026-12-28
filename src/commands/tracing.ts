/** A picture under the plan, to draw over [FILE-07]. */

import type { Draft } from "immer";
import type { Asset, AssetId, Design, TracingImage } from "../model/types.ts";
import { defineCommand } from "./command.ts";
import { type At, levelIn, NO_LEVEL } from "./walls.ts";

/** Pictures that no level uses anymore go. */
function dropUnused(draft: Draft<Design>): void {
  const used = new Set(
    Object.values(draft.variants).flatMap((v) =>
      Object.values(v.buildings).flatMap((b) =>
        Object.values(b.levels).flatMap((l) => (l.tracing ? [l.tracing.asset] : [])),
      ),
    ),
  );
  for (const id of Object.keys(draft.assets)) if (!used.has(id)) delete draft.assets[id];
}

export const setTracing = defineCommand<
  At & { id: AssetId; asset: Asset; tracing: Omit<TracingImage, "asset"> }
>({
  id: "tracing.set",
  label: () => "Insert tracing image",
  apply(draft, a, ctx) {
    const level = levelIn(draft, a, ctx);
    if (!level) return NO_LEVEL;
    draft.assets[a.id] = a.asset;
    level.tracing = { ...a.tracing, asset: a.id };
    dropUnused(draft);
  },
});

export const updateTracing = defineCommand<
  At & { change: Partial<Omit<TracingImage, "asset">>; label?: string }
>({
  id: "tracing.update",
  label: (a) => a.label ?? "Change tracing image",
  apply(draft, a, ctx) {
    const level = levelIn(draft, a, ctx);
    if (!level?.tracing) return NO_LEVEL;
    Object.assign(level.tracing, a.change);
  },
});

export const removeTracing = defineCommand<At>({
  id: "tracing.remove",
  label: () => "Remove tracing image",
  apply(draft, a, ctx) {
    const level = levelIn(draft, a, ctx);
    if (!level?.tracing) return NO_LEVEL;
    delete level.tracing;
    dropUnused(draft);
  },
});
