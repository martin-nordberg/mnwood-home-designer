/** Porches, decks and balconies in the plan [SITE-07]. */

import { halfAtRail } from "../data/platforms.ts";
import type { PlatformPlan } from "../derive/platforms.ts";
import { inPolygon, type P2 } from "../derive/wallGraph.ts";
import { type PathOp, type Prim, pathData, polygonOps } from "./primitives.ts";

const square = ([x, y]: P2, half: number, angle: number): P2[] => {
  const a = (angle * Math.PI) / 180;
  const [c, s] = [Math.cos(a) * half, Math.sin(a) * half];
  return [
    [x - c + s, y - s - c],
    [x + c + s, y + s - c],
    [x + c - s, y + s + c],
    [x - c - s, y - s + c],
  ];
};
const circle = ([x, y]: P2, r: number): PathOp[] => [
  ["M", x + r, y],
  ["A", r, true, x - r, y],
  ["A", r, true, x + r, y],
  ["Z"],
];

/** Columns, as they're cut, and the posts of the railing. */
function standing({ platform, columns, newels }: PlatformPlan): PathOp[] {
  const c = platform.columns;
  const half = c ? halfAtRail(c) : 0;
  return [
    ...columns.flatMap((x) =>
      c?.style === "round" ? circle(x.at, half) : polygonOps(square(x.at, half, x.angle)),
    ),
    ...newels.flatMap((p) => polygonOps(square(p, 1.75, 0))),
  ];
}

export const platformPrims = (all: readonly PlatformPlan[], prefix = ""): Prim[] =>
  all.flatMap((p) => {
    const id = `${prefix}platform:${p.id}`;
    const out: Prim[] = [
      {
        id,
        layer: "floors",
        style: "platform",
        kind: "path",
        d: pathData(polygonOps(p.outline)),
      },
    ];
    const posts = standing(p);
    if (posts.length)
      out.push({
        id: `${id}:posts`,
        layer: "items",
        style: "wall",
        kind: "path",
        d: pathData(posts),
      });
    const rails = p.rails.flatMap(({ a, b }): PathOp[] => {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const n: P2 = [(-(b[1] - a[1]) / l) * 1.25, ((b[0] - a[0]) / l) * 1.25];
      return [1, -1].flatMap((k): PathOp[] => [
        ["M", a[0] + n[0] * k, a[1] + n[1] * k],
        ["L", b[0] + n[0] * k, b[1] + n[1] * k],
      ]);
    });
    if (rails.length)
      out.push({
        id: `${id}:rails`,
        layer: "items",
        style: "thin",
        kind: "path",
        d: pathData(rails),
      });
    return out;
  });

export const platformAt = (p: P2, all: readonly PlatformPlan[]) =>
  all.findLast((x) => inPolygon(p, x.outline));
