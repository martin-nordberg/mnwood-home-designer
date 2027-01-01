/**
 * The site plan (design §9.8) [SITE-03]: every building from above, with its roofs, in the site's
 * coordinates.
 */

import { awayFrom, coverOf, fenceLine, spots, stripShapes } from "../derive/features.ts";
import { landOf } from "../derive/ground.ts";
import { platformPlans } from "../derive/platforms.ts";
import { roofLines } from "../derive/roofLines.ts";
import { levelRoofs } from "../derive/roofs.ts";
import { toSite } from "../derive/section.ts";
import { buildingBox, middleOf, siteOutlines } from "../derive/site.ts";
import { inPolygon, type P2 } from "../derive/wallGraph.ts";
import { formatAbout } from "../model/format.ts";
import {
  type Building,
  type BuildingId,
  type FeatureId,
  GROUND_SIDES,
  type GroundSide,
  type SiteFeature,
  type Variant,
} from "../model/types.ts";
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
  const platforms = [...platformPlans(b).values()].map((p) =>
    p.outline.map((q) => toSite(b.place, q)),
  );
  if (platforms.length)
    out.unshift({
      id: `${key}:platforms`,
      layer: "floors",
      style: "platform",
      kind: "path",
      d: pathData(platforms.flatMap(polygonOps)),
    });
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

const circle = (x: number, y: number, r: number): PathOp[] => [
  ["M", x + r, y],
  ["A", r, true, x - r, y],
  ["A", r, true, x + r, y],
  ["Z"],
];
const lineOps = (line: readonly P2[]): PathOp[] =>
  line.map(([x, y], i): PathOp => [i ? "L" : "M", x, y]);

/** Its outline, for highlighting too. */
function featurePath(f: SiteFeature): string {
  if (f.type === "plant") return pathData(circle(f.x, f.y, f.width / 2));
  if (f.type === "fence") return pathData(lineOps(fenceLine(f)));
  if (f.type === "lot") return pathData(polygonOps(spots(f.points)));
  return pathData(coverOf(f).flatMap(polygonOps));
}

const known = new WeakMap<SiteFeature, Prim[]>();

function featurePrims(id: FeatureId, f: SiteFeature): Prim[] {
  const hit = known.get(f);
  if (hit) return hit;
  const key = `feature:${id}`;
  const path = (
    layer: Prim["layer"],
    style: Prim["style"],
    d = featurePath(f),
    more = "",
  ): Prim => ({
    id: key + more,
    layer,
    style,
    kind: "path",
    d,
  });
  const out: Prim[] = [];
  if (f.type === "strip" || f.type === "area") out.push(path("floors", `ground-${f.surface}`));
  else if (f.type === "lot") out.push(path("floors", "lot"));
  else if (f.type === "plant") {
    out.push(path("openings", "plant"));
    out.push(path("openings", "thin", pathData(circle(f.x, f.y, 4)), ":stem"));
  } else if (f.style === "hedge" || f.style === "stone") {
    const d = pathData(
      stripShapes(fenceLine(f), f.style === "stone" ? 16 : 28).flatMap(polygonOps),
    );
    out.push(path("walls", f.style === "stone" ? "ground-stone" : "plant", d));
  } else {
    out.push(path("walls", "fence"));
    // Its posts.
    const posts = fenceLine(f).flatMap((b, i, line): P2[] => {
      const a = line[i - 1];
      if (!a) return [b];
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 96 - 0.05));
      return Array.from({ length: n }, (_, k): P2 => {
        const t = (k + 1) / n;
        return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      });
    });
    const d = pathData(posts.flatMap(([x, y]) => circle(x, y, 4)));
    out.push(path("walls", "wall", d, ":posts"));
  }
  known.set(f, out);
  return out;
}

/** How high the ground is along the sides of the buildings, where it isn't flat. */
const groundPrims = (v: Variant): Prim[] =>
  landOf(v).parts.length
    ? Object.entries(v.buildings).flatMap(([id, b]) => {
        const box = buildingBox(b);
        if (!box || !b.ground) return [];
        const [x0, y0, x1, y1] = box;
        const out = 30;
        const middle: Record<GroundSide, P2> = {
          front: [(x0 + x1) / 2, y0 - out],
          right: [x1 + out, (y0 + y1) / 2],
          back: [(x0 + x1) / 2, y1 + out],
          left: [x0 - out, (y0 + y1) / 2],
        };
        return GROUND_SIDES.map((side): Prim => {
          const [x, y] = toSite(b.place, middle[side]);
          const z = b.ground?.[side];
          const text =
            z === "slope" || z === undefined
              ? "slopes"
              : z
                ? `${z < 0 ? "−" : "+"}${formatAbout(Math.abs(z))}`
                : "0";
          return {
            id: `ground:${id}:${side}`,
            layer: "dims",
            style: "dim",
            kind: "text",
            x,
            y,
            text,
          };
        });
      })
    : [];

export const sitePrims = (v: Variant): Prim[] => [
  ...Object.entries(v.site.features).flatMap(([id, f]) => featurePrims(id, f)),
  ...v.buildingOrder.flatMap((id) => {
    const b = v.buildings[id];
    return b ? buildingPrims(id, b) : [];
  }),
  ...groundPrims(v),
];

/** What's under a point of the site: the smaller things first. */
export function pickSite(v: Variant, p: P2, tolerance: number): SiteItem | undefined {
  const features = Object.entries(v.site.features).reverse();
  const feature = (hits: (f: SiteFeature) => boolean): SiteItem | undefined => {
    const found = features.find(([, f]) => hits(f));
    return found && { kind: "feature", id: found[0] };
  };
  const line = feature((f) => f.type === "fence" && awayFrom(p, fenceLine(f)) < tolerance + 4);
  if (line) return line;
  const plant = feature(
    (f) =>
      f.type === "plant" && Math.hypot(p[0] - f.x, p[1] - f.y) < Math.max(tolerance, f.width / 2),
  );
  if (plant) return plant;
  const building = v.buildingOrder.findLast((id) => {
    const b = v.buildings[id];
    return b && siteOutlines(b).some((o) => inPolygon(p, o) || edgeDistance(p, o) < tolerance);
  });
  if (building) return { kind: "building", building };
  return (
    feature((f) => coverOf(f).some((o) => inPolygon(p, o))) ??
    feature((f) => f.type === "lot" && edgeDistance(p, spots(f.points)) < tolerance)
  );
}

export function siteItemPath(v: Variant, item: SiteItem): string {
  if (item.kind === "feature") {
    const f = v.site.features[item.id];
    return f ? featurePath(f) : "";
  }
  const b = v.buildings[item.building];
  return b ? pathData(siteOutlines(b).flatMap(polygonOps)) : "";
}
