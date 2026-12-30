/** Dormers and chimneys [ROOF-04, ROOF-05]. */

import type { Building, BuildingId, Chimney, ChimneyId, Dormer, DormerId } from "../model/types.ts";
import { activeVariant, type CommandCtx, defineCommand } from "./command.ts";

const buildingIn = (draft: Parameters<typeof activeVariant>[0], id: BuildingId, ctx: CommandCtx) =>
  activeVariant(draft, ctx).buildings[id] as Building | undefined;

interface Part<K> {
  building: BuildingId;
  id: K;
}

export const addDormer = defineCommand<Part<DormerId> & { dormer: Dormer }>({
  id: "dormer.add",
  label: () => "Add dormer",
  apply(draft, a, ctx) {
    const b = buildingIn(draft, a.building, ctx);
    if (!b?.roofs[a.dormer.roof]) return { error: "That roof isn't there anymore." };
    b.dormers[a.id] = { ...a.dormer };
  },
});

export const updateDormer = defineCommand<
  Part<DormerId> & { change: Partial<Omit<Dormer, "roof">>; label?: string }
>({
  id: "dormer.update",
  label: (a) => a.label ?? "Change dormer",
  apply(draft, a, ctx) {
    const d = buildingIn(draft, a.building, ctx)?.dormers[a.id];
    if (!d) return { error: "That dormer isn't there anymore." };
    const { width = d.width, wallHeight = d.wallHeight, pitch = d.pitch } = a.change;
    if (width < 24 || wallHeight < 6) return { error: "That's too small for a dormer." };
    if (pitch < 0.1 || pitch > 60) return { error: "A roof's pitch is between 0.1 and 60 in 12." };
    Object.assign(d, a.change);
  },
});

export const deleteDormer = defineCommand<Part<DormerId>>({
  id: "dormer.delete",
  label: () => "Delete dormer",
  apply(draft, a, ctx) {
    const b = buildingIn(draft, a.building, ctx);
    if (!b?.dormers[a.id]) return { error: "That dormer isn't there anymore." };
    delete b.dormers[a.id];
  },
});

export const addChimney = defineCommand<Part<ChimneyId> & { chimney: Chimney }>({
  id: "chimney.add",
  label: () => "Add chimney",
  apply(draft, a, ctx) {
    const b = buildingIn(draft, a.building, ctx);
    if (!b?.levels[a.chimney.from]) return { error: "That level isn't there anymore." };
    b.chimneys[a.id] = { ...a.chimney };
  },
});

export const updateChimney = defineCommand<
  Part<ChimneyId> & {
    change: Partial<Omit<Chimney, "top">> & { top?: number | null };
    label?: string;
  }
>({
  id: "chimney.update",
  label: (a) => a.label ?? "Change chimney",
  apply(draft, a, ctx) {
    const c = buildingIn(draft, a.building, ctx)?.chimneys[a.id];
    if (!c) return { error: "That chimney isn't there anymore." };
    const { top, ...rest } = a.change;
    if ((rest.width ?? 12) < 8 || (rest.depth ?? 12) < 8)
      return { error: "That's too small for a chimney." };
    Object.assign(c, rest);
    if (top === null) delete c.top;
    else if (top !== undefined) c.top = top;
  },
});

export const deleteChimney = defineCommand<Part<ChimneyId>>({
  id: "chimney.delete",
  label: () => "Delete chimney",
  apply(draft, a, ctx) {
    const b = buildingIn(draft, a.building, ctx);
    if (!b?.chimneys[a.id]) return { error: "That chimney isn't there anymore." };
    delete b.chimneys[a.id];
  },
});
