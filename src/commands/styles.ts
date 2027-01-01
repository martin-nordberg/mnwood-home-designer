/** Puts a style on a house [TRIM-03]. */

import type { Draft } from "immer";
import { stylesOf, takesGrille, takesHead } from "../data/openingStyles.ts";
import { isWindow } from "../data/openings.ts";
import { STYLES, type StylePart } from "../data/styles.ts";
import { usualFinish } from "../derive/finishes.ts";
import { outward } from "../derive/openings.ts";
import { roofPlans, styled } from "../derive/roofs.ts";
import { paintColor } from "../model/paint.ts";
import type {
  Building,
  BuildingId,
  Design,
  ExteriorRole,
  Finish,
  Opening,
  Scheme,
  StyleId,
} from "../model/types.ts";
import { activeVariant, type CommandCtx, defineCommand } from "./command.ts";
import { dropColors } from "./finishes.ts";
import { plain } from "./walls.ts";

/** What a style gives a door or window. Outer ones can have arched tops. */
export function styledOpening(
  id: StyleId,
  type: Opening["type"],
  outer: boolean,
): Pick<Opening, "style" | "grille" | "head"> {
  const s = STYLES[id];
  const styles = stylesOf(type);
  const style = type === "garage" ? s.garage : styles ? (outer ? s.front : s.doors) : undefined;
  const arched = outer && type !== "garage" && (isWindow(type) || !!styles) && takesHead(type);
  return {
    ...(style ? { style } : {}),
    ...(s.grille && takesGrille(type) ? { grille: s.grille } : {}),
    ...(s.head && arched ? { head: s.head } : {}),
  };
}

function restyle(b: Draft<Building>, id: StyleId): void {
  const { grille } = STYLES[id];
  for (const { windows } of Object.values(b.dormers)) {
    if (grille) windows.grille = grille;
    else delete windows.grille;
  }
  for (const level of Object.values(b.levels)) {
    const before = plain(level) as Building["levels"][string];
    for (const [key, o] of Object.entries(level.openings)) {
      const was = before.openings[key] as Opening;
      for (const k of ["style", "grille", "head"] as const) delete o[k];
      Object.assign(o, styledOpening(id, was.type, !!outward(before, was)));
    }
  }
}

/** A scheme with the style's name, used again if it's there. */
function paintOutside(draft: Draft<Design>, id: StyleId, ctx: CommandCtx): void {
  const { name, colors } = STYLES[id];
  const set = activeVariant(draft, ctx).schemes.exterior;
  const finishes: Record<string, Finish> = {};
  for (const [role, { material, color }] of Object.entries(colors)) {
    const own = color && paintColor("", { number: "", name: color[0], hex: color[1] });
    if (own) draft.colors[own.id] = draft.colors[own.id] ?? own;
    const usual = usualFinish(role as ExteriorRole);
    const kind = material ?? (usual?.kind === "material" ? usual.id : undefined);
    if (kind) finishes[role] = { kind: "material", id: kind, ...(own ? { color: own.id } : {}) };
    else if (own) finishes[role] = { kind: "paint", color: own.id };
  }
  const known = set.order.find((s) => set.schemes[s]?.name === name);
  const scheme = known ?? ctx.newId();
  set.schemes[scheme] = { name, finishes } as Scheme;
  if (!known) set.order.push(scheme);
  set.active = scheme;
  dropColors(draft);
}

function reroof(b: Draft<Building>, id: StyleId): void {
  const { style, pitch, overhang } = STYLES[id].roof;
  const plans = roofPlans(plain(b) as Building);
  const porches = new Set(
    Object.values(b.platforms).map((p) => JSON.stringify(p.points.map(({ x, y }) => [x, y]))),
  );
  for (const [key, roof] of Object.entries(b.roofs)) {
    const plan = plans.get(key);
    const own = "points" in roof.outline ? roof.outline.points : undefined;
    // A porch roof goes by its porch, and flat and glass ones were meant to be so.
    if (own && porches.has(JSON.stringify(own.map(({ x, y }) => [x, y])))) continue;
    if (!plan || roof.kind === "glass" || roof.pitch < 1) continue;
    const { upper: _, ...next } = styled(plan.edges, style, pitch);
    Object.assign(roof, next, { overhang });
    delete roof.upper;
  }
}

export const applyStyle = defineCommand<{
  building: BuildingId;
  style: StyleId;
  parts: readonly StylePart[];
}>({
  id: "style.apply",
  label: ({ style }) => `Style: ${STYLES[style].name}`,
  apply(draft, { building, style, parts }, ctx) {
    const b = activeVariant(draft, ctx).buildings[building];
    const s = STYLES[style];
    if (!b) return { error: "That building isn't there anymore." };
    if (!parts.length) return { error: "Choose what of the style to use." };
    b.style = style;
    if (parts.includes("trim")) {
      b.trim = structuredClone(s.trim);
      if (Object.keys(s.outside).length) b.outside = structuredClone(s.outside);
      else delete b.outside;
      for (const p of Object.values(b.platforms))
        if (p.kind === "porch" && p.columns) Object.assign(p.columns, s.columns);
    }
    if (parts.includes("openings")) restyle(b, style);
    if (parts.includes("cabinets")) b.cabinets = { ...s.cabinets };
    if (parts.includes("roof")) reroof(b, style);
    if (parts.includes("colors")) paintOutside(draft, style, ctx);
    return undefined;
  },
});
