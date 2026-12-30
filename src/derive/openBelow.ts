/** Rooms that are open to the level below (design §9.2) [LEVEL-06]. */

import type { Level, RoomId } from "../model/types.ts";
import { inArea, levelGraph, roomAreas } from "./levelGraph.ts";
import type { P2, RoomArea, Segment, WallGraph } from "./wallGraph.ts";

/** How thick the railing along an open edge is. */
const RAIL = 3.5;

/** The areas without a floor. */
export const openAreas = (level: Level): RoomArea[] =>
  [...roomAreas(level)].flatMap(([id, a]) => (level.rooms[id]?.openToBelow ? [a] : []));

const same = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01;

const known = new WeakMap<WallGraph, { rooms: Level["rooms"]; edges: Map<Segment, Segment> }>();

/**
 * The dividers with a floor on one side and none on the other. Each gets a railing: the same
 * piece of the graph, with the railing's faces.
 */
export function openEdges(level: Level): ReadonlyMap<Segment, Segment> {
  const graph = levelGraph(level);
  const hit = known.get(graph);
  if (hit?.rooms === level.rooms) return hit.edges;
  const open = new Set(openAreas(level));
  const isOpen = (i: number) => {
    const area = graph.rooms[i];
    return !!area && open.has(area);
  };
  const found = graph.segments.filter(
    (s) =>
      level.walls[s.wall]?.kind === "divider" &&
      s.leftRoom >= 0 &&
      s.rightRoom >= 0 &&
      isOpen(s.leftRoom) !== isOpen(s.rightRoom),
  );
  const edges = new Map<Segment, Segment>();
  for (const s of found) {
    const l = Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]);
    const u: P2 = [(s.to[0] - s.from[0]) / l, (s.to[1] - s.from[1]) / l];
    /** Around a corner, both reach to the corner's far side, so that it has one post. */
    const past = (p: P2) =>
      found.some((o) => {
        if (o === s || !(same(o.from, p) || same(o.to, p))) return false;
        const m = Math.hypot(o.to[0] - o.from[0], o.to[1] - o.from[1]);
        const k = (u[0] * (o.to[1] - o.from[1]) - u[1] * (o.to[0] - o.from[0])) / m;
        return Math.abs(k) > 0.1;
      })
        ? RAIL / 2
        : 0;
    const [t0, t1] = [-past(s.from), l + past(s.to)];
    const at = (t: number, y: number): P2 => [
      s.from[0] + u[0] * t - u[1] * y,
      s.from[1] + u[1] * t + u[0] * y,
    ];
    const h = RAIL / 2;
    edges.set(s, {
      ...s,
      leftFace: [at(t0, h), at(t1, h)],
      rightFace: [at(t0, -h), at(t1, -h)],
      polygon: [at(t0, -h), at(t1, -h), at(t1, h), at(t0, h)],
    });
  }
  known.set(graph, { rooms: level.rooms, edges });
  return edges;
}

/** Points spread evenly over an area, to compare areas by. */
export function* samples(a: RoomArea, grid = 24): Generator<P2> {
  const [xs, ys] = [a.polygon.map((p) => p[0]), a.polygon.map((p) => p[1])];
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
  const [w, h] = [Math.max(...xs) - x0, Math.max(...ys) - y0];
  for (let i = 0; i < grid; i++)
    for (let j = 0; j < grid; j++) {
      const p: P2 = [x0 + ((i + 0.5) / grid) * w, y0 + ((j + 0.5) / grid) * h];
      if (inArea(p, a)) yield p;
    }
}

/** The rooms of a level that lie under an area, by at least a twentieth of it. */
export function roomsUnder(area: RoomArea, below: Level): RoomId[] {
  const count = new Map<RoomId, number>();
  let all = 0;
  const rooms = [...roomAreas(below)];
  for (const p of samples(area)) {
    all++;
    const id = rooms.find(([, a]) => inArea(p, a))?.[0];
    if (id !== undefined) count.set(id, (count.get(id) ?? 0) + 1);
  }
  return [...count].flatMap(([id, n]) => (n > all / 20 ? [id] : []));
}
