/** Porches, decks and balconies [SITE-07]. */

import { original } from "immer";
import type { Building, BuildingId, Platform, PlatformId, Roof, RoofId } from "../model/types.ts";
import { activeVariant, type CommandCtx, defineCommand } from "./command.ts";

const GONE = { error: "That isn't there anymore." };

const buildingIn = (draft: Parameters<typeof activeVariant>[0], id: BuildingId, ctx: CommandCtx) =>
  activeVariant(draft, ctx).buildings[id] as Building | undefined;

/** The roofs that were drawn with it: they have the same outline, and go along with it. */
const withIt = (b: Building, p: Platform): RoofId[] => {
  const key = JSON.stringify(p.points);
  return Object.entries(b.roofs).flatMap(([id, r]) =>
    "points" in r.outline && JSON.stringify(r.outline.points) === key ? [id] : [],
  );
};

export const addPlatform = defineCommand<{
  building: BuildingId;
  id: PlatformId;
  platform: Platform;
  roof?: { id: RoofId; roof: Roof };
}>({
  id: "platform.add",
  label: (a) => `Add ${a.platform.name.toLowerCase()}`,
  apply(draft, a, ctx) {
    const b = buildingIn(draft, a.building, ctx);
    if (!b?.levels[a.platform.level]) return { error: "That level isn't there anymore." };
    if (a.platform.points.length < 3) return { error: "It needs at least three corners." };
    b.platforms[a.id] = structuredClone(a.platform);
    if (a.roof) b.roofs[a.roof.id] = structuredClone(a.roof.roof);
  },
});

export type PlatformChange = Partial<Omit<Platform, "level" | "finishes">>;

export const updatePlatform = defineCommand<{
  building: BuildingId;
  id: PlatformId;
  change: PlatformChange;
  label?: string;
}>({
  id: "platform.update",
  label: (a) => a.label ?? "Change porch",
  apply(draft, a, ctx) {
    const b = buildingIn(draft, a.building, ctx);
    const p = b?.platforms[a.id];
    if (!b || !p) return GONE;
    const { points, columns } = a.change;
    if ((a.change.thickness ?? 1) < 1) return { error: "That's too thin for a floor." };
    if (columns && (columns.width < 3 || columns.spacing < 24))
      return { error: "Columns are at least 3″ wide and 2′ apart." };
    if (points) {
      if (points.length < 3) return { error: "It needs at least three corners." };
      const before = (original(b) ?? b) as Building;
      for (const id of withIt(before, before.platforms[a.id] as Platform)) {
        const roof = b.roofs[id];
        if (roof) roof.outline = { points: structuredClone(points) };
      }
    }
    Object.assign(p, structuredClone(a.change));
  },
});

export const deletePlatform = defineCommand<{ building: BuildingId; id: PlatformId }>({
  id: "platform.delete",
  label: () => "Delete porch",
  apply(draft, a, ctx) {
    const b = buildingIn(draft, a.building, ctx);
    const p = b?.platforms[a.id];
    if (!b || !p) return GONE;
    for (const id of withIt(b, p)) {
      delete b.roofs[id];
      for (const [d, dormer] of Object.entries(b.dormers))
        if (dormer.roof === id) delete b.dormers[d];
    }
    delete b.platforms[a.id];
  },
});
