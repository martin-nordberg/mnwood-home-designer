/** What's outdoors [SITE-04 to SITE-06]. */

import type { FeatureId, SiteFeature, Spot } from "../model/types.ts";
import { activeVariant, defineCommand } from "./command.ts";

const GONE = { error: "That isn't there anymore." };

export const addFeature = defineCommand<{ id: FeatureId; feature: SiteFeature }>({
  id: "feature.add",
  label: (a) => `Add ${a.feature.name.toLowerCase()}`,
  apply(draft, { id, feature }, ctx) {
    activeVariant(draft, ctx).site.features[id] = structuredClone(feature);
  },
});

/** Any of a feature's own fields, apart from its type. */
export type FeatureChange = Partial<{
  [K in Exclude<
    SiteFeature extends infer F ? (F extends F ? keyof F : never) : never,
    "type"
  >]: unknown;
}>;

export const updateFeature = defineCommand<{
  id: FeatureId;
  change: FeatureChange;
  label?: string;
}>({
  id: "feature.update",
  label: (a) => a.label ?? "Change what's outdoors",
  apply(draft, { id, change }, ctx) {
    const f = activeVariant(draft, ctx).site.features[id];
    if (!f) return GONE;
    Object.assign(f, change);
  },
});

const shifted = (f: SiteFeature, [dx, dy]: readonly [number, number]): SiteFeature => {
  const by = (p: Spot): Spot => ({ x: p.x + dx, y: p.y + dy });
  return f.type === "plant" ? { ...f, ...by(f) } : { ...f, points: f.points.map(by) };
};

export const moveFeatures = defineCommand<{ ids: FeatureId[]; by: readonly [number, number] }>({
  id: "feature.move",
  label: () => "Move",
  apply(draft, { ids, by }, ctx) {
    const { features } = activeVariant(draft, ctx).site;
    for (const id of ids) {
      const f = features[id];
      if (f) features[id] = shifted(f, by);
    }
  },
});

export const copyFeatures = defineCommand<{
  ids: [from: FeatureId, to: FeatureId][];
  by: readonly [number, number];
}>({
  id: "feature.copy",
  label: () => "Duplicate",
  apply(draft, { ids, by }, ctx) {
    const { features } = activeVariant(draft, ctx).site;
    for (const [from, to] of ids) {
      const f = features[from];
      if (f) features[to] = shifted(f, by);
    }
  },
});

export const deleteFeatures = defineCommand<{ ids: FeatureId[] }>({
  id: "feature.delete",
  label: () => "Delete",
  apply(draft, { ids }, ctx) {
    const { features } = activeVariant(draft, ctx).site;
    for (const id of ids) delete features[id];
  },
});
