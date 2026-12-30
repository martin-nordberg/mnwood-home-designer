/**
 * The parts of a level that need a roof: inside its outer walls, with no level above (design
 * §8.5) [ROOF-01]. Each edge knows the walls under it, which is how a roof keeps its settings when
 * they move (design §5.6) [ROOF-07].
 */

import type { Level, Wall, WallId } from "../model/types.ts";
import { levelGraph, wallFaces } from "./levelGraph.ts";
import {
  type GraphInput,
  inPolygon,
  type P2,
  polygonArea,
  type WallGraph,
  wallGraph,
} from "./wallGraph.ts";

export interface RegionEdge {
  a: P2;
  b: P2;
  /** The walls along it, by ID. A wall that makes two edges has a number after the second one's. */
  keys: string[];
  /** A taller part of the building stands there. */
  against: boolean;
  /**
   * For a drawn outline: the building goes on beyond it, under another roof. That's how far this
   * roof has to reach to end in the other one.
   */
  joins?: number;
}

export interface Region {
  /** The walls' outside faces, counter-clockwise. */
  edges: RegionEdge[];
  area: number;
}

/** What stands above, in the key of an edge along its wall. */
const ABOVE = "^";
/** Smaller leftovers get no roof (square inches). */
const LEAST = 4 * 144;
const NEAR = 0.1;

const known = new WeakMap<Level, { above: Level | undefined; regions: Region[] }>();

/** `above` is the level on top, unless that's an attic within the roof. */
export function openRegions(level: Level, above: Level | undefined): Region[] {
  const hit = known.get(level);
  if (hit && hit.above === above) return hit.regions;
  const lower = faces(level, "");
  const upper = above ? faces(above, ABOVE) : [];
  const [mine, over] = [loops(level), above ? loops(above) : []];
  const parts = over.length ? cut(mine, over) : mine;
  const regions = parts
    .filter((p) => polygonArea(p) > LEAST)
    .map((p) => ({ edges: keyed(p, lower, upper), area: polygonArea(p) }))
    .filter((r) => r.edges.length > 2);
  known.set(level, { above, regions });
  return regions;
}

const outer = new WeakMap<WallGraph, P2[][]>();

/** The outlines with a room in them, without walls that stick out and enclose nothing. */
function loops(level: Level): P2[][] {
  const graph = levelGraph(level);
  const hit = outer.get(graph);
  if (hit) return hit;
  const loose = graph.segments.some((s) => s.leftRoom < 0 && s.rightRoom < 0);
  const { outlines, rooms } = loose ? closed(level, graph) : graph;
  const out = outlines.filter((o) => rooms.some((r) => inPolygon(r.polygon[0] as P2, o)));
  outer.set(graph, out);
  return out;
}

function closed(level: Level, graph: WallGraph): WallGraph {
  const nodes: Record<string, { x: number; y: number }> = {};
  const walls: Record<string, GraphInput["walls"][string]> = {};
  const node = (p: P2) => {
    const id = `${Math.round(p[0] * 100)},${Math.round(p[1] * 100)}`;
    nodes[id] ??= { x: p[0], y: p[1] };
    return id;
  };
  graph.segments.forEach((s, i) => {
    if (s.leftRoom < 0 && s.rightRoom < 0) return;
    walls[i] = { a: node(s.from), b: node(s.to), ...wallFaces(level.walls[s.wall] as Wall) };
  });
  return wallGraph({ nodes, walls });
}

/** Where a level is, seen from above. */
export const footprint = loops;

interface FaceLine {
  wall: WallId;
  key: string;
  a: P2;
  b: P2;
}

/** Every wall face that looks outdoors, the way its wall goes. */
function faces(level: Level, prefix: string): FaceLine[] {
  return levelGraph(level).segments.flatMap((s) => {
    if (s.leftRoom < 0 === s.rightRoom < 0) return [];
    const [a, b] = s.leftRoom < 0 ? s.leftFace : s.rightFace;
    return [{ wall: s.wall, key: prefix + s.wall, a, b }];
  });
}

const minus = (a: P2, b: P2): P2 => [a[0] - b[0], a[1] - b[1]];
const size = (d: P2) => Math.hypot(d[0], d[1]);

/** How far a line lies along another one, from `a` on, if it's on top of it. */
function shared(a: P2, b: P2, c: P2, d: P2): [number, number] | undefined {
  const l = size(minus(b, a));
  const u: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  const at = (p: P2) => {
    const q = minus(p, a);
    return { t: q[0] * u[0] + q[1] * u[1], off: Math.abs(-q[0] * u[1] + q[1] * u[0]) };
  };
  const [p, q] = [at(c), at(d)];
  if (p.off > NEAR || q.off > NEAR) return undefined;
  const from = Math.max(0, Math.min(p.t, q.t));
  const to = Math.min(l, Math.max(p.t, q.t));
  return to - from > NEAR ? [from, to] : undefined;
}

/** What's in the first outlines and not in the second. */
function cut(mine: readonly P2[][], over: readonly P2[][]): P2[][] {
  const nodes: Record<string, { x: number; y: number }> = {};
  const walls: Record<string, GraphInput["walls"][string]> = {};
  let n = 0;
  const node = (p: P2) => {
    const old = Object.entries(nodes).find(([, q]) => Math.hypot(q.x - p[0], q.y - p[1]) < NEAR);
    if (old) return old[0];
    const id = `n${n++}`;
    nodes[id] = { x: p[0], y: p[1] };
    return id;
  };
  const add = (a: P2, b: P2) => {
    const [i, j] = [node(a), node(b)];
    if (i !== j) walls[`w${n++}`] = { a: i, b: j, left: 0, right: 0 };
  };
  const sides = (loop: readonly P2[]) =>
    loop.map((a, i) => [a, loop[(i + 1) % loop.length] as P2] as const);
  const lines = mine.flatMap(sides);
  for (const [a, b] of lines) add(a, b);
  for (const [a, b] of over.flatMap(sides)) {
    // Where a wall stands on the one below there's a line already.
    const l = size(minus(b, a));
    if (l < NEAR) continue;
    const taken = lines
      .flatMap(([c, d]) => {
        const s = shared(a, b, c, d);
        return s ? [s] : [];
      })
      .sort((x, y) => x[0] - y[0]);
    const at = (t: number): P2 => [a[0] + ((b[0] - a[0]) * t) / l, a[1] + ((b[1] - a[1]) * t) / l];
    let from = 0;
    for (const [x, y] of [...taken, [l, l] as const]) {
      if (x - from > NEAR) add(at(from), at(x));
      from = Math.max(from, y);
    }
  }
  return wallGraph({ nodes, walls }).rooms.flatMap((r) => {
    const p = inside(r.polygon);
    const kept = mine.some((o) => inPolygon(p, o)) && !over.some((o) => inPolygon(p, o));
    return kept ? [r.polygon] : [];
  });
}

/** A point in a polygon, away from its corners. */
export function inside(polygon: readonly P2[]): P2 {
  const n = polygon.length;
  let best: P2 = polygon[0] as P2;
  let most = -1;
  for (let i = 0; i < n; i++) {
    const [a, b, c] = [polygon[i], polygon[(i + 1) % n], polygon[(i + 2) % n]] as [P2, P2, P2];
    const p: P2 = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3];
    if (!inPolygon(p, polygon)) continue;
    const room = Math.min(
      ...polygon.map((q, j) => {
        const r = polygon[(j + 1) % n] as P2;
        const d = minus(r, q);
        const l = d[0] * d[0] + d[1] * d[1] || 1;
        const t = Math.max(0, Math.min(1, ((p[0] - q[0]) * d[0] + (p[1] - q[1]) * d[1]) / l));
        return Math.hypot(p[0] - q[0] - t * d[0], p[1] - q[1] - t * d[1]);
      }),
    );
    if (room > most) [best, most] = [p, room];
  }
  return best;
}

/** Straight sides, each with the walls along it. */
function keyed(polygon: readonly P2[], lower: FaceLine[], upper: FaceLine[]): RegionEdge[] {
  const n = polygon.length;
  let sides = polygon.flatMap((a, i): RegionEdge[] => {
    const b = polygon[(i + 1) % n] as P2;
    if (size(minus(b, a)) < NEAR) return [];
    const along = (list: FaceLine[]) =>
      list
        .flatMap((f) => {
          const s = shared(a, b, f.a, f.b);
          return s ? [{ key: f.key, at: s[0], long: s[1] - s[0] }] : [];
        })
        .sort((x, y) => x.at - y.at);
    const own = along(lower);
    const theirs = along(upper);
    const sum = (l: typeof own) => l.reduce((t, x) => t + x.long, 0);
    const against = sum(theirs) > sum(own);
    const keys = (against ? theirs : own).map((x) => x.key);
    return [{ a, b, keys: [...new Set(keys)], against }];
  });
  // Where a wall gets thicker, the little step belongs to the side before it.
  const straight = (x: RegionEdge, y: RegionEdge) => {
    const [d, e] = [minus(x.b, x.a), minus(y.b, y.a)];
    const k = size(d) * size(e);
    return Math.abs(d[0] * e[1] - d[1] * e[0]) / k < 1e-4 && d[0] * e[0] + d[1] * e[1] > 0;
  };
  for (let merged = true; merged && sides.length > 3; ) {
    merged = false;
    for (let i = 0; i < sides.length; i++) {
      const [x, y] = [sides[i], sides[(i + 1) % sides.length]] as [RegionEdge, RegionEdge];
      if (x.against !== y.against || !straight(x, y)) continue;
      const one = { ...x, b: y.b, keys: [...new Set([...x.keys, ...y.keys])] };
      sides = sides.flatMap((s) => (s === x ? [one] : s === y ? [] : [s]));
      merged = true;
      break;
    }
  }
  // A wall under several sides: the first keeps its ID, going the way the wall goes.
  const uses = new Map<string, RegionEdge[]>();
  for (const s of sides) for (const k of s.keys) uses.set(k, [...(uses.get(k) ?? []), s]);
  for (const [key, list] of uses) {
    if (list.length < 2) continue;
    const face = [...lower, ...upper].find((f) => f.key === key) as FaceLine;
    const u = minus(face.b, face.a);
    const at = (s: RegionEdge) => s.a[0] * u[0] + s.a[1] * u[1];
    [...list]
      .sort((x, y) => at(x) - at(y))
      .forEach((s, i) => {
        if (i) s.keys = s.keys.map((k) => (k === key ? `${key}:${i + 1}` : k));
      });
  }
  sides.forEach((s, i) => {
    if (!s.keys.length) s.keys = [`#${i}`];
  });
  return sides;
}
