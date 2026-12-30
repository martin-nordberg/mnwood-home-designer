/**
 * Moving walls (design §7.3) [WALL-04, WALL-11]. A wall's line shifts sideways. Its ends slide
 * along the walls they meet, so those keep their angles and only get longer or shorter, and the
 * walls standing on it stretch the same way.
 */

import { type Draft, original } from "immer";
import { levelGraph, roomAreas } from "../derive/levelGraph.ts";
import { matchingWalls } from "../derive/matching.ts";
import { type RoomSides, roomSides } from "../derive/roomSides.ts";
import type { P2 } from "../derive/wallGraph.ts";
import type { Building, Design, Level, NodeId, RoomId, Wall, WallId } from "../model/types.ts";
import { activeVariant, type CommandCtx, defineCommand } from "./command.ts";
import {
  type At,
  addLine,
  against,
  levelIn,
  NO_LEVEL,
  plain,
  settle,
  tidyNodes,
  wallEnds,
} from "./walls.ts";

/** Walls and the ends standing on them keep at least this much (inches). */
const LEAST = 1;
/** Directions closer than this (as a sine) count as the same. */
const PARALLEL = 0.02;

const dot = (a: P2, b: P2) => a[0] * b[0] + a[1] * b[1];

/** How a wall's shift moves everything around it: how far each end goes for an inch of it. */
interface Slides {
  slide: Map<NodeId, P2>;
  /** Ends where the wall leaves a straight neighbor behind. */
  split: Map<NodeId, P2>;
}

export const direction = (l: Level, w: Wall): P2 => {
  const [a, b] = wallEnds(l, w);
  return against(b, a, b).u;
};

/** Neighbors in the same straight line move along with walls. */
export function inLine(level: Level, walls: ReadonlySet<WallId>): Set<WallId> {
  const out = new Set(walls);
  const todo = [...walls];
  for (let next = todo.pop(); next; next = todo.pop()) {
    const w = level.walls[next] as Wall;
    const u = direction(level, w);
    for (const [other, x] of Object.entries(level.walls)) {
      if (out.has(other) || ![w.a, w.b].some((n) => n === x.a || n === x.b)) continue;
      const e = direction(level, x);
      if (Math.abs(u[0] * e[1] - u[1] * e[0]) > PARALLEL) continue;
      out.add(other);
      todo.push(other);
    }
  }
  return out;
}

/** `moving` go sideways by `n` for each inch. An end that's `alone` leaves its neighbor behind. */
function slidesOf(level: Level, moving: ReadonlySet<WallId>, n: P2, alone: boolean): Slides {
  const walls = Object.entries(level.walls);
  const across = (w: Wall) => Math.abs(dot(direction(level, w), n));
  const at = (node: NodeId) => walls.filter(([, w]) => w.a === node || w.b === node);
  const split = new Map<NodeId, P2>();
  // Unless Ctrl is held (R-2), those in the same line are among the moving ones.
  if (alone)
    for (const id of moving) {
      const w = level.walls[id] as Wall;
      for (const end of [w.a, w.b])
        if (at(end).some(([other, x]) => !moving.has(other) && across(x) <= PARALLEL))
          split.set(end, n);
    }
  /** Along the wall that an end stands on or meets, or straight sideways. */
  const slideOf = (node: NodeId): P2 => {
    const on = level.nodes[node]?.on;
    const host = on !== undefined && !moving.has(on) ? level.walls[on] : undefined;
    const around = at(node).flatMap(([other, w]) => (moving.has(other) ? [] : [w]));
    let best = n;
    let most = PARALLEL;
    for (const w of host ? [host] : around) {
      const e = direction(level, w);
      const k = dot(e, n);
      if (Math.abs(k) <= most) continue;
      most = Math.abs(k);
      best = [e[0] / k, e[1] / k];
    }
    return best;
  };
  const slide = new Map<NodeId, P2>();
  for (const m of moving) {
    const w = level.walls[m] as Wall;
    for (const end of [w.a, w.b]) {
      if (split.has(end)) split.set(end, slideOf(end));
      else slide.set(end, slideOf(end));
    }
  }
  for (const [node, x] of Object.entries(level.nodes))
    if (x.on !== undefined && moving.has(x.on) && !slide.has(node) && !split.has(node))
      slide.set(node, slideOf(node));
  return { slide, split };
}

/** Would everything still have some length, and stand where it stood? */
function fits(level: Level, id: WallId, s: Slides, d: number): boolean {
  const at = (node: NodeId, wall?: WallId): P2 => {
    const { x, y } = level.nodes[node] as { x: number; y: number };
    const by = (wall === id ? s.split.get(node) : undefined) ?? s.slide.get(node);
    return by ? [x + by[0] * d, y + by[1] * d] : [x, y];
  };
  for (const [wid, w] of Object.entries(level.walls)) {
    const [a, b] = wallEnds(level, w);
    const [p, q] = [at(w.a, wid), at(w.b, wid)];
    const old = against(b, a, b);
    if (dot([q[0] - p[0], q[1] - p[1]], old.u) < Math.min(LEAST, old.length) - 1e-9) return false;
  }
  for (const [node, x] of Object.entries(level.nodes)) {
    const host = x.on === undefined ? undefined : level.walls[x.on];
    if (!host || x.on === undefined) continue;
    const [a, b] = wallEnds(level, host);
    const old = against([x.x, x.y], a, b);
    const [p, q] = [at(host.a, x.on), at(host.b, x.on)];
    const now = against(at(node), p, q);
    if (now.along < Math.min(LEAST, old.along) - 1e-9) return false;
    if (now.length - now.along < Math.min(LEAST, old.length - old.along) - 1e-9) return false;
  }
  return true;
}

/** The farthest that a wall can go of the distance asked, in whole sixteenths. */
function reach(level: Level, id: WallId, s: Slides, d: number): number {
  if (fits(level, id, s, d)) return d;
  let [good, bad] = [0, d];
  for (let i = 0; i < 40; i++) {
    const m = (good + bad) / 2;
    if (fits(level, id, s, m)) good = m;
    else bad = m;
  }
  return Math.trunc(good * 16 + Math.sign(d) * 1e-6) / 16;
}

/**
 * Shifts a wall to its left, looking from a to b. Unless it's alone, the matching outer walls of
 * the other levels go along [LEVEL-09], and none goes farther than all of them can. Returns how
 * far that is. The caller settles the wall's own level.
 */
export function shift(
  draft: Draft<Design>,
  where: At,
  id: WallId,
  d: number,
  alone: boolean,
  ctx: CommandCtx,
): number {
  const b = activeVariant(draft, ctx).buildings[where.building] as Draft<Building>;
  const own = b.levels[where.level] as Draft<Level>;
  tidyNodes(own); // ends that stand on a wall must know it
  const now = plain(b) as Building;
  const mine = now.levels[where.level] as Level;
  const u = direction(mine, mine.walls[id] as Wall);
  const n: P2 = [-u[1], u[0]];
  const moving = alone
    ? new Map([[where.level, new Set([id])]])
    : matchingWalls(now, where.level, inLine(mine, new Set([id])), inLine);
  const moves = [...moving].map(([levelId, walls]) => {
    const level = b.levels[levelId] as Draft<Level>;
    if (level !== own) tidyNodes(level);
    const was = plain(level) as Level;
    return { levelId, level, was, slides: slidesOf(was, walls, n, alone) };
  });
  let by = d;
  for (const { was, slides } of moves) by = reach(was, id, slides, by);
  if (by === 0) return 0;
  for (const { levelId, level, was, slides } of moves) {
    for (const [node, v] of slides.slide) {
      const x = level.nodes[node] as { x: number; y: number };
      x.x += v[0] * by;
      x.y += v[1] * by;
    }
    for (const [node, v] of slides.split) {
      const wall = level.walls[id] as Wall;
      const { x, y } = was.nodes[node] as { x: number; y: number };
      const to: P2 = [x + v[0] * by, y + v[1] * by];
      const fresh = ctx.newId();
      level.nodes[fresh] = { x: to[0], y: to[1] };
      if (wall.a === node) wall.a = fresh;
      else wall.b = fresh;
      // A short wall fills the jog, where there isn't one already.
      const { kind, line, thickness } = wall;
      addLine(level, { a: [x, y], b: to, kind, line, thickness }, ctx);
    }
    if (levelId !== where.level) settle(level, original(level) as Level, ctx);
  }
  return by;
}

export const NO_ROOM = { error: "The walls around it leave no room for that." };

export const moveWall = defineCommand<
  At & { id: WallId; by: number; alone?: boolean; exact?: boolean }
>({
  id: "wall.move",
  label: () => "Move wall",
  apply(draft, a, ctx) {
    const level = levelIn(draft, a, ctx);
    if (!level?.walls[a.id]) return NO_LEVEL;
    const was = original(level) as Level;
    const by = shift(draft, a, a.id, a.by, a.alone ?? false, ctx);
    if (a.exact && Math.abs(by - a.by) > 1e-9) return NO_ROOM;
    settle(level, was, ctx);
  },
});

/** Makes a wall longer or shorter, by moving whatever its end meets. */
export const setWallLength = defineCommand<At & { id: WallId; length: number; end: "a" | "b" }>({
  id: "wall.length",
  label: () => "Change wall length",
  apply(draft, a, ctx) {
    const level = levelIn(draft, a, ctx);
    const wall = level?.walls[a.id];
    if (!level || !wall) return NO_LEVEL;
    const was = original(level) as Level;
    const end = wall[a.end];
    const [p, q] = wallEnds(was, was.walls[a.id] as Wall);
    const { u, length } = against(q, p, q);
    const out: P2 = a.end === "b" ? u : [-u[0], -u[1]];
    const by = a.length - length;
    // The wall there that's most square to this one.
    const on = was.nodes[end]?.on;
    let turn: { id: WallId; k: number } | undefined;
    for (const [id, w] of Object.entries(was.walls)) {
      if (id === a.id || (on === undefined ? w.a !== end && w.b !== end : id !== on)) continue;
      const e = direction(was, w);
      const k = dot(out, [-e[1], e[0]]);
      if (Math.abs(k) > Math.max(PARALLEL, Math.abs(turn?.k ?? 0))) turn = { id, k };
    }
    if (turn) {
      const d = by * turn.k;
      if (Math.abs(shift(draft, a, turn.id, d, false, ctx) - d) > 1e-9) return NO_ROOM;
    } else {
      if (a.length < LEAST) return NO_ROOM;
      const n = level.nodes[end] as { x: number; y: number };
      n.x += out[0] * by;
      n.y += out[1] * by;
    }
    settle(level, was, ctx);
  },
});

/** Which wall gives way when a room's size is typed: the right or back one, or the other (R-1). */
export type RoomSide = keyof RoomSides["walls"];

export const resizeRoom = defineCommand<At & { id: RoomId; side: RoomSide; size: number }>({
  id: "room.resize",
  label: (a) =>
    a.side === "left" || a.side === "right" ? "Change room width" : "Change room depth",
  apply(draft, a, ctx) {
    const level = levelIn(draft, a, ctx);
    if (!level) return NO_LEVEL;
    const was = original(level) as Level;
    const area = roomAreas(was).get(a.id);
    const sides = area && roomSides(levelGraph(was), area);
    if (!sides) return { error: "Only a rectangular room has a width and depth." };
    const wide = a.side === "left" || a.side === "right";
    const by = a.size - (wide ? sides.width : sides.depth);
    const { wall, out } = sides.walls[a.side];
    const e = direction(was, was.walls[wall] as Wall);
    const d = by * dot(out, [-e[1], e[0]]);
    if (Math.abs(shift(draft, a, wall, d, false, ctx) - d) > 1e-9) return NO_ROOM;
    settle(level, was, ctx);
  },
});
