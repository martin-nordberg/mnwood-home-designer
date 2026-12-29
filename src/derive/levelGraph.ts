/** A level's wall graph, remembered for as long as its walls don't change (design §7.1). */

import { WALL_DEFAULTS } from "../data/defaults.ts";
import type { Level, RoomId, Wall } from "../model/types.ts";
import {
  type GraphWall,
  inPolygon,
  type P2,
  type RoomArea,
  type WallGraph,
  wallGraph,
} from "./wallGraph.ts";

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

/** Inside the area, and not in one of its holes. */
export const inArea = (p: P2, a: RoomArea) =>
  inPolygon(p, a.polygon) && !a.holes.some((h) => inPolygon(p, h));

const named = new WeakMap<Level["rooms"], { graph: WallGraph; areas: Map<RoomId, RoomArea> }>();

/** Each room's area, found by its seed. Rooms whose walls don't close have none. */
export function roomAreas(level: Level): Map<RoomId, RoomArea> {
  const graph = levelGraph(level);
  const hit = named.get(level.rooms);
  if (hit?.graph === graph) return hit.areas;
  const areas = new Map<RoomId, RoomArea>();
  const taken = new Set<RoomArea>();
  for (const [id, r] of Object.entries(level.rooms)) {
    // Between walls that cross at a very flat angle, two areas can overlap a little.
    const area = graph.rooms.find((a) => !taken.has(a) && inArea([r.seed.x, r.seed.y], a));
    if (!area) continue;
    taken.add(area);
    areas.set(id, area);
  }
  named.set(level.rooms, { graph, areas });
  return areas;
}
