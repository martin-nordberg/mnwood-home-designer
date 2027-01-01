/**
 * What one sees from a place on a level, with every door open (design §11) [FLOW-07]. Solid walls
 * and things taller than one's eyes are in the way. One looks over half walls and railings, and
 * through glass.
 */

import { isWindow } from "../data/openings.ts";
import { runAreas } from "../derive/cabinetShape.ts";
import { inArea, levelGraph, roomAreas } from "../derive/levelGraph.ts";
import { onWall, toWall, type WallAxes, wallAxes } from "../derive/openings.ts";
import { inPolygon, type P2 } from "../derive/wallGraph.ts";
import type { Level, RoomId } from "../model/types.ts";

/** 5′ 6″ over the floor. */
const EYE = 66;
/** How far beyond the walls one looks. */
const BEYOND = 240;

type Edge = readonly [P2, P2];

const known = new WeakMap<Level, Edge[]>();

/** Lines that one can't see across. */
function inTheWay(level: Level): Edge[] {
  const hit = known.get(level);
  if (hit) return hit;
  const out: Edge[] = [];
  const gaps = new Map<string, [number, number][]>();
  for (const o of Object.values(level.openings))
    if (!isWindow(o.type) && o.sill < 12 && o.sill + o.height > EYE)
      gaps.set(o.host.wall, [
        ...(gaps.get(o.host.wall) ?? []),
        [o.at - o.width / 2, o.at + o.width / 2],
      ]);
  for (const s of levelGraph(level).segments) {
    const wall = level.walls[s.wall];
    const axes = wall && wallAxes(level, wall);
    if (!axes || s.polygon.length < 3 || (wall.kind !== "exterior" && wall.kind !== "interior"))
      continue;
    const holes = (gaps.get(s.wall) ?? [])
      .filter(([a, b]) => b > s.start && a < s.end)
      .sort((a, b) => a[0] - b[0]);
    s.polygon.forEach((p, i) => {
      out.push(...withoutHoles(axes, [p, s.polygon[(i + 1) % s.polygon.length] as P2], holes));
    });
    for (const at of holes.flat())
      out.push([onWall(axes, at, axes.left), onWall(axes, at, axes.right)]);
  }
  for (const i of Object.values(level.items)) {
    if (i.type === "size" || i.z > EYE || i.z + i.height < EYE) continue;
    for (const area of runAreas(i))
      area.forEach((p, k) => {
        out.push([p, area[(k + 1) % area.length] as P2]);
      });
  }
  known.set(level, out);
  return out;
}

/** What's left of a face of a wall between its doors. The ends of a wall stay whole. */
function withoutHoles(w: WallAxes, [p, q]: Edge, holes: readonly [number, number][]): Edge[] {
  const [a, b] = [toWall(w, p), toWall(w, q)];
  if (!holes.length || Math.abs(a[1] - b[1]) > 0.01) return [[p, q]];
  let from = Math.min(a[0], b[0]);
  const to = Math.max(a[0], b[0]);
  const out: Edge[] = [];
  for (const [x, y] of holes) {
    if (x > from) out.push([onWall(w, from, a[1]), onWall(w, Math.min(x, to), a[1])]);
    from = Math.max(from, y);
  }
  if (from < to) out.push([onWall(w, from, a[1]), onWall(w, to, a[1])]);
  return out;
}

/** The area in sight, around the place. */
export function sightFrom(level: Level, at: P2): P2[] {
  const edges = [...inTheWay(level)];
  const all = [at, ...edges.flat()];
  const reach = (k: 0 | 1, sign: 1 | -1) =>
    sign * Math.max(...all.map((p) => sign * p[k])) + sign * BEYOND;
  const [x0, x1, y0, y1] = [reach(0, -1), reach(0, 1), reach(1, -1), reach(1, 1)];
  const frame: P2[] = [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
  frame.forEach((p, i) => {
    edges.push([p, frame[(i + 1) % 4] as P2]);
  });
  const angles = new Set<number>();
  for (const [p, q] of edges)
    for (const e of [p, q]) {
      const a = Math.atan2(e[1] - at[1], e[0] - at[0]);
      // Just past a corner one sees on.
      for (const d of [-1e-5, 0, 1e-5]) angles.add(a + d);
    }
  const out: P2[] = [];
  for (const a of [...angles].sort((p, q) => p - q)) {
    const [dx, dy] = [Math.cos(a), Math.sin(a)];
    let far = Number.POSITIVE_INFINITY;
    for (const [p, q] of edges) {
      const [ex, ey] = [q[0] - p[0], q[1] - p[1]];
      const cross = dx * ey - dy * ex;
      if (Math.abs(cross) < 1e-9) continue;
      const [px, py] = [p[0] - at[0], p[1] - at[1]];
      const t = (px * ey - py * ex) / cross;
      const s = (px * dy - py * dx) / cross;
      if (t > 1e-6 && t < far && s >= -1e-9 && s <= 1 + 1e-9) far = t;
    }
    if (!Number.isFinite(far)) continue;
    const p: P2 = [at[0] + dx * far, at[1] + dy * far];
    const before = out.at(-1);
    if (!before || Math.hypot(p[0] - before[0], p[1] - before[1]) > 0.02) out.push(p);
  }
  return out;
}

/** How much of each room is in sight, from the most to the least; less than a glimpse is left out. */
export function roomsInSight(level: Level, seen: readonly P2[]): { room: RoomId; part: number }[] {
  const STEP = 8;
  return [...roomAreas(level)]
    .flatMap(([room, area]) => {
      const xs = area.polygon.map((p) => p[0]);
      const ys = area.polygon.map((p) => p[1]);
      let [all, hit] = [0, 0];
      for (let x = Math.min(...xs) + STEP / 2; x < Math.max(...xs); x += STEP)
        for (let y = Math.min(...ys) + STEP / 2; y < Math.max(...ys); y += STEP) {
          if (!inArea([x, y], area)) continue;
          all++;
          if (inPolygon([x, y], seen)) hit++;
        }
      return all && hit / all > 0.01 ? [{ room, part: hit / all }] : [];
    })
    .sort((a, b) => b.part - a.part);
}
