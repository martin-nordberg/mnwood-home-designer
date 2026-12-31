/**
 * Dimensions that the program works out by itself (design §13.2) [DIM-01, DIM-06]. Only what the
 * user changed about one is stored, under a key that stays the same while the design changes.
 */

import type { Level, OpeningId, WallId } from "../model/types.ts";
import { bayFloors } from "./floorArea.ts";
import { levelGraph } from "./levelGraph.ts";
import { onWall, openingAxes, openingOutline } from "./openings.ts";
import { roomSides, turningPoints } from "./roomSides.ts";
import type { P2, RoomArea, WallGraph } from "./wallGraph.ts";

export const SIDES = ["front", "right", "back", "left"] as const;
export type Side = (typeof SIDES)[number];

/** What stands at one end of a dimension: the house's own face, a wall's middle or an opening's. */
export type DimEnd =
  { kind: "face"; side: Side } | { kind: "wall"; id: WallId } | { kind: "opening"; id: OpeningId };

export interface Dim {
  key: string;
  side: Side;
  /** The ends of its line, from left to right or front to back. */
  a: P2;
  b: P2;
  /** The places measured, where its extension lines start. */
  from: [P2, P2];
  ends: [DimEnd, DimEnd];
  value: number;
}

/** From the house to the nearest row, and from row to row (inches). */
const FIRST = 30;
const ROW = 24;

const along = (side: Side) => (side === "front" || side === "back" ? 0 : 1);
/** Away from the house. */
export const sideNormal: Record<Side, P2> = {
  front: [0, -1],
  back: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

/** What's on the right when you look at that side. */
export const sideRight: Record<Side, P2> = {
  front: [1, 0],
  back: [-1, 0],
  left: [0, -1],
  right: [0, 1],
};

interface Stop {
  /** Along the side. */
  t: number;
  /** The place itself. */
  p: P2;
  end: DimEnd;
}

const refs = new WeakMap<Level, Map<boolean, Dim[]>>();

/** All the dimensions of a level, hidden ones left out. */
export function levelDims(level: Level, full: boolean): Dim[] {
  const hit = refs.get(level)?.get(full);
  if (hit) return hit;
  const out = work(level, full).filter((d) => !level.dims.changes[d.key]?.hidden);
  const known = refs.get(level) ?? new Map<boolean, Dim[]>();
  known.set(full, out);
  refs.set(level, known);
  return out;
}

function work(level: Level, full: boolean): Dim[] {
  const graph = levelGraph(level);
  const corners = graph.outlines.flat();
  if (corners.length < 3) return [];
  // Dimensions go around bay windows too.
  const bays = Object.values(level.openings)
    .filter((o) => o.type === "bay")
    .flatMap((o) => openingOutline(level, o));
  const out: Dim[] = [];
  for (const side of full ? SIDES : (["front", "left"] as const)) {
    const k = along(side);
    const o = sideNormal[side];
    const reach = (p: P2) => p[0] * o[0] + p[1] * o[1];
    /** Of the points farthest along, the one nearest to this side. */
    const extreme = (s: 1 | -1): Stop => {
      const far = Math.max(...corners.map((p) => p[k] * s));
      const p = corners
        .filter((c) => c[k] * s > far - 0.01)
        .reduce((m, c) => (reach(c) > reach(m) ? c : m));
      const face: Side = k === 0 ? (s < 0 ? "left" : "right") : s < 0 ? "front" : "back";
      return { t: far * s, p, end: { kind: "face", side: face } };
    };
    const [first, last] = [extreme(-1), extreme(1)];
    const rows: [string, Stop[]][] = [];
    if (full) {
      const walls = outerWalls(graph, o);
      const holes: Stop[] = [];
      for (const [id, x] of Object.entries(level.openings)) {
        const w = walls.has(x.host.wall) ? openingAxes(level, x) : undefined;
        if (!w) continue;
        const p = onWall(w, x.at, reach(w.u) === 0 && facesLeft(w.u, o) ? w.left : w.right);
        holes.push({ t: p[k], p, end: { kind: "opening", id } });
      }
      const stands: Stop[] = [];
      for (const [id, w] of Object.entries(level.walls)) {
        if (w.kind === "divider" || walls.has(id)) continue;
        for (const [end, other] of [
          [w.a, w.b],
          [w.b, w.a],
        ] as const) {
          const [n, m] = [level.nodes[end], level.nodes[other]];
          if (!n || !m || n.on === undefined || !walls.has(n.on)) continue;
          // Only walls that meet this side squarely can be measured along it.
          if (Math.abs((k ? n.y : n.x) - (k ? m.y : m.x)) > 0.01) continue;
          const p: P2 = [n.x, n.y];
          stands.push({ t: p[k], p, end: { kind: "wall", id } });
        }
      }
      if (holes.length) rows.push(["openings", holes]);
      if (stands.length) rows.push(["walls", stands]);
    }
    rows.push(["overall", []]);
    const base = Math.max(...[...corners, ...bays].map(reach));
    rows.forEach(([row, stops], i) => {
      const chain = [first, ...stops.sort((x, y) => x.t - y.t), last].filter(
        (s, j, all) => j === 0 || s.t - (all[j - 1] as Stop).t > 0.5 || s === last,
      );
      for (let j = 1; j < chain.length; j++) {
        const [a, b] = [chain[j - 1], chain[j]] as [Stop, Stop];
        if (b.t - a.t < 0.5) continue;
        const key =
          row === "overall" ? `overall:${side}` : `${row}:${side}:${name(a.end)}:${name(b.end)}`;
        const moved = level.dims.changes[key];
        const off = base + FIRST + i * ROW + (moved?.dx ?? 0) * o[0] + (moved?.dy ?? 0) * o[1];
        const at = (s: Stop): P2 => (k ? [off * o[0], s.t] : [s.t, off * o[1]]);
        out.push({
          key,
          side,
          a: at(a),
          b: at(b),
          from: [a.p, b.p],
          ends: [a.end, b.end],
          value: b.t - a.t,
        });
      }
    });
  }
  return out;
}

const name = (e: DimEnd) => (e.kind === "face" ? e.side : e.id);
/** Is a wall's left the way out? */
const facesLeft = (u: P2, o: P2) => -u[1] * o[0] + u[0] * o[1] > 0;

/** Walls whose outdoor side faces this way. */
export function outerWalls(graph: WallGraph, o: P2): Set<WallId> {
  const out = new Set<WallId>();
  for (const s of graph.segments) {
    const l = Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]);
    const u: P2 = [(s.to[0] - s.from[0]) / l, (s.to[1] - s.from[1]) / l];
    const left = -u[1] * o[0] + u[0] * o[1];
    if ((s.leftRoom < 0 && left > 0.999) || (s.rightRoom < 0 && left < -0.999)) out.add(s.wall);
  }
  return out;
}

/** A room's clear size. Without right angles or with more corners it's the largest, "max". */
export function roomSize(
  graph: WallGraph,
  area: RoomArea,
): { width: number; depth: number; max: boolean } {
  const sides = roomSides(graph, area);
  if (sides) return { width: sides.width, depth: sides.depth, max: false };
  const c = turningPoints(area.polygon);
  const span = (k: 0 | 1) => Math.max(...c.map((p) => p[k])) - Math.min(...c.map((p) => p[k]));
  return { width: span(0), depth: span(1), max: true };
}

export interface FloorArea {
  /** The clear floor of its rooms, without what's open to below. */
  rooms: number;
  /** To the outside faces of the walls. */
  outside: number;
}

/** Floor area of a level [DIM-05]. */
export function levelArea(
  level: Level,
  areas: ReadonlyMap<string, RoomArea>,
  /** In an attic, where there's enough headroom. */
  usable?: ReadonlyMap<string, number>,
): FloorArea {
  let rooms = 0;
  let outside = 0;
  const bays = bayFloors(level);
  for (const [id, a] of areas) {
    const bay = bays.get(id);
    outside += bay?.outside ?? 0;
    if (!level.rooms[id]?.openToBelow) rooms += usable?.get(id) ?? a.area + (bay?.inside ?? 0);
  }
  for (const p of levelGraph(level).outlines)
    for (let i = 0; i < p.length; i++) {
      const [u, v] = [p[i] as P2, p[(i + 1) % p.length] as P2];
      outside += (u[0] * v[1] - v[0] * u[1]) / 2;
    }
  return { rooms, outside };
}

/** The keys of a whole row, which moves together. */
export function rowOf(dims: readonly Dim[], key: string): string[] {
  const row = (k: string) => k.split(":").slice(0, 2).join(":");
  return dims.flatMap((d) => (row(d.key) === row(key) ? [d.key] : []));
}
