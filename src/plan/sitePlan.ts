/**
 * The site plan (design §9.8) [SITE-03]: every building from above, with its roofs, in the site's
 * coordinates.
 */

import { roofLines } from "../derive/roofLines.ts";
import { levelRoofs } from "../derive/roofs.ts";
import { toSite } from "../derive/section.ts";
import { middleOf, siteOutlines } from "../derive/site.ts";
import { inPolygon, type P2 } from "../derive/wallGraph.ts";
import type { Building, BuildingId, FeatureId, Variant } from "../model/types.ts";
import { edgeDistance } from "./pick.ts";
import { type PathOp, type Prim, pathData, polygonOps } from "./primitives.ts";

export type SiteItem =
  { kind: "building"; building: BuildingId } | { kind: "feature"; id: FeatureId };

/** All its roofs' eaves and ridges, as they'd be seen from above. */
function roofsOf(b: Building): { eaves: PathOp[]; folds: PathOp[] } {
  const roofs = b.levelOrder.flatMap((id) => levelRoofs(b, id).roofs ?? []);
  const all = roofs.flatMap((r) => [r, ...r.dormers]);
  const out = { eaves: [] as PathOp[], folds: [] as PathOp[] };
  const line = ([p, q]: readonly [P2, P2]): PathOp[] => [
    ["M", ...toSite(b.place, p)],
    ["L", ...toSite(b.place, q)],
  ];
  for (const r of all) {
    const { eaves, folds } = roofLines(r, all);
    out.eaves.push(...eaves.flatMap(line));
    out.folds.push(...folds.flatMap(line));
  }
  return out;
}

const lines = new WeakMap<Building, Prim[]>();

function buildingPrims(id: BuildingId, b: Building): Prim[] {
  const hit = lines.get(b);
  if (hit) return hit;
  const key = `building:${id}`;
  const { eaves, folds } = roofsOf(b);
  const out: Prim[] = [
    {
      id: key,
      layer: "floors",
      style: "building",
      kind: "path",
      d: pathData(siteOutlines(b).flatMap(polygonOps)),
    },
  ];
  if (eaves.length)
    out.push(
      { id: `${key}:eaves`, layer: "roofs", style: "line", kind: "path", d: pathData(eaves) },
      { id: `${key}:folds`, layer: "roofs", style: "thin", kind: "path", d: pathData(folds) },
    );
  const [x, y] = toSite(b.place, middleOf(b));
  out.push({ id: `${key}:name`, layer: "names", style: "name", kind: "text", x, y, text: b.name });
  lines.set(b, out);
  return out;
}

export const sitePrims = (v: Variant): Prim[] =>
  v.buildingOrder.flatMap((id) => {
    const b = v.buildings[id];
    return b ? buildingPrims(id, b) : [];
  });

/** What's under a point of the site. */
export function pickSite(v: Variant, p: P2, tolerance: number): SiteItem | undefined {
  const building = v.buildingOrder.findLast((id) => {
    const b = v.buildings[id];
    return b && siteOutlines(b).some((o) => inPolygon(p, o) || edgeDistance(p, o) < tolerance);
  });
  return building ? { kind: "building", building } : undefined;
}

export function siteItemPath(v: Variant, item: SiteItem): string {
  const b = item.kind === "building" ? v.buildings[item.building] : undefined;
  return b ? pathData(siteOutlines(b).flatMap(polygonOps)) : "";
}
