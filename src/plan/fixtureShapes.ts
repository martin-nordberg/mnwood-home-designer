/** The symbols of fixtures in the plan (design §9.6) [FIX-05]. */

import { fixtureLook, rect } from "../derive/fixtureParts.ts";
import { itemAxes, itemCorners } from "../derive/items.ts";
import type { P2 } from "../derive/wallGraph.ts";
import type { Fixture } from "../model/types.ts";
import { type PathOp, type Prim, pathData, polygonOps } from "./primitives.ts";

/** Its outline, and the lines in it. */
export function fixturePaths(f: Fixture): { edge: string; lines: string } {
  const { lines, edge } = fixtureLook(f.kind, f.width, f.depth, f.height);
  const { u, v } = itemAxes(f);
  const [o] = itemCorners(f) as [P2];
  const at = ([x, y]: P2): P2 => [o[0] + u[0] * x + v[0] * y, o[1] + u[1] * x + v[1] * y];
  const outline = edge ?? rect([0, f.width], [0, f.depth]);
  const ops = lines.flatMap(({ points, closed }): PathOp[] => {
    const all = polygonOps(points.map(at));
    return closed ? all : all.slice(0, -1);
  });
  return { edge: pathData(polygonOps(outline.map(at))), lines: pathData(ops) };
}

export function* fixturePrims(id: string, f: Fixture): Generator<Prim> {
  const { edge, lines } = fixturePaths(f);
  yield { id, layer: "items", style: "cabinet", kind: "path", d: edge };
  if (lines) yield { id: `${id}:symbol`, layer: "items", style: "thin", kind: "path", d: lines };
}
