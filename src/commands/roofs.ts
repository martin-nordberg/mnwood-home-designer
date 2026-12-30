/** Roofs [ROOF-01, ROOF-02, ROOF-03]. They belong to the building and stand on one of its levels. */

import { ownEdge, roofPlans, styled } from "../derive/roofs.ts";
import type { RoofStyle } from "../geometry/roofs/roof.ts";
import type { Building, BuildingId, Roof, RoofEdge, RoofId } from "../model/types.ts";
import { activeVariant, type CommandCtx, defineCommand } from "./command.ts";
import { plain } from "./walls.ts";

const GONE = { error: "That roof isn't there anymore." };

const buildingIn = (draft: Parameters<typeof activeVariant>[0], id: BuildingId, ctx: CommandCtx) =>
  activeVariant(draft, ctx).buildings[id] as Building | undefined;

export const addRoof = defineCommand<{ building: BuildingId; id: RoofId; roof: Roof }>({
  id: "roof.add",
  label: () => "Add roof",
  apply(draft, a, ctx) {
    const b = buildingIn(draft, a.building, ctx);
    if (!b?.levels[a.roof.level]) return { error: "That level isn't there anymore." };
    b.roofs[a.id] = { ...a.roof };
  },
});

export type RoofChange = Partial<
  Pick<
    Roof,
    "name" | "pitch" | "overhang" | "levelEaves" | "thickness" | "raise" | "kind" | "outline"
  >
> & { upper?: Roof["upper"] | null };

export const updateRoof = defineCommand<{
  building: BuildingId;
  id: RoofId;
  change: RoofChange;
  label?: string;
}>({
  id: "roof.update",
  label: (a) => a.label ?? "Change roof",
  apply(draft, a, ctx) {
    const roof = buildingIn(draft, a.building, ctx)?.roofs[a.id];
    if (!roof) return GONE;
    const { upper, ...rest } = a.change;
    const { pitch = 6, overhang = 0, thickness = 9 } = rest;
    if (pitch < 0.1 || pitch > 60) return { error: "A roof's pitch is between 0.1 and 60 in 12." };
    if (overhang < 0 || thickness < 1) return { error: "That's too small for a roof." };
    Object.assign(roof, rest);
    if (upper === null) delete roof.upper;
    else if (upper) roof.upper = upper;
  },
});

/** Starts its edges over in one of the usual styles [ROOF-01]. */
export const styleRoof = defineCommand<{
  building: BuildingId;
  id: RoofId;
  style: RoofStyle;
  pitch: number;
}>({
  id: "roof.style",
  label: () => "Change roof style",
  apply(draft, a, ctx) {
    const b = buildingIn(draft, a.building, ctx);
    const roof = b?.roofs[a.id];
    const plan = b && roofPlans(plain(b)).get(a.id);
    if (!roof || !plan) return GONE;
    const { upper, ...next } = styled(plan.edges, a.style, a.pitch);
    Object.assign(roof, next);
    if (upper) roof.upper = upper;
    else delete roof.upper;
  },
});

/** The user has seen that settings were lost. */
export const forgetLost = defineCommand<{ building: BuildingId; id: RoofId }>({
  id: "roof.forgetLost",
  label: () => "Accept roof as it is",
  apply(draft, a, ctx) {
    const roof = buildingIn(draft, a.building, ctx)?.roofs[a.id];
    if (!roof) return GONE;
    delete roof.lost;
  },
});

/** Null takes a setting back to the roof's. */
export type EdgeChange = { [K in keyof RoofEdge]?: RoofEdge[K] | null };

export const updateRoofEdge = defineCommand<{
  building: BuildingId;
  id: RoofId;
  /** Any of the edge's keys. */
  edge: string;
  /** Nothing takes all of them back. */
  change?: EdgeChange;
  label?: string;
}>({
  id: "roof.edge",
  label: (a) => a.label ?? (a.change ? "Change roof edge" : "Reset roof edge"),
  apply(draft, a, ctx) {
    const b = buildingIn(draft, a.building, ctx);
    const roof = b?.roofs[a.id];
    const edge =
      b &&
      roofPlans(plain(b))
        .get(a.id)
        ?.edges.find((e) => e.keys.includes(a.edge));
    if (!roof || !edge) return { error: "That edge of the roof isn't there anymore." };
    const { pitch, overhang } = a.change ?? {};
    if (typeof pitch === "number" && (pitch < 0.1 || pitch > 60))
      return { error: "A roof's pitch is between 0.1 and 60 in 12." };
    if (typeof overhang === "number" && overhang < 0) return { error: "That's too small." };
    const next: Record<string, unknown> = { ...ownEdge(plain(roof), edge) };
    for (const key of edge.keys) delete roof.edges[key];
    if (!a.change) return;
    for (const [k, v] of Object.entries(a.change)) {
      if (v === null) delete next[k];
      else next[k] = v;
    }
    if (Object.keys(next).length) roof.edges[edge.keys[0] as string] = next as RoofEdge;
  },
});

export const deleteRoof = defineCommand<{ building: BuildingId; id: RoofId }>({
  id: "roof.delete",
  label: () => "Delete roof",
  apply(draft, a, ctx) {
    const b = buildingIn(draft, a.building, ctx);
    if (!b?.roofs[a.id]) return GONE;
    removeRoof(b, a.id);
  },
});

/** With the dormers on it. */
export function removeRoof(b: Building, id: RoofId): void {
  for (const [d, x] of Object.entries(b.dormers)) if (x.roof === id) delete b.dormers[d];
  delete b.roofs[id];
}
