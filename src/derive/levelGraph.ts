/** A level's wall graph, remembered for as long as its walls don't change (design §7.1). */

import { WALL_DEFAULTS } from "../model/factory.ts";
import type { Level, Wall } from "../model/types.ts";
import { type GraphWall, type WallGraph, wallGraph } from "./wallGraph.ts";

export const wallThickness = (w: Wall) => w.thickness ?? WALL_DEFAULTS[w.kind].thickness;

/** Where the wall's faces lie, seen from its node line. */
export function wallFaces(w: Wall): Pick<GraphWall, "left" | "right"> {
  const t = wallThickness(w);
  if (w.line === "left") return { left: 0, right: t };
  if (w.line === "right") return { left: t, right: 0 };
  return { left: t / 2, right: t / 2 };
}

const known = new WeakMap<Level["walls"], { nodes: Level["nodes"]; graph: WallGraph }>();

export function levelGraph(level: Level): WallGraph {
  const hit = known.get(level.walls);
  if (hit && hit.nodes === level.nodes) return hit.graph;
  const walls: Record<string, GraphWall> = {};
  for (const [id, w] of Object.entries(level.walls))
    walls[id] = { a: w.a, b: w.b, ...wallFaces(w) };
  const graph = wallGraph({ nodes: level.nodes, walls });
  known.set(level.walls, { nodes: level.nodes, graph });
  return graph;
}
