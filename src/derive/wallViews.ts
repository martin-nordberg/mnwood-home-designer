/**
 * Walls as one sees them from inside a room (design §10.2) [VIEW-03]. Each side of a room is a
 * view: square to the wall, cut open a few feet before it, and as wide as the room is there.
 */

import type { BuildingId, Level, LevelId, RoomId } from "../model/types.ts";
import { onLine, type WallLine } from "./cabinetPlaces.ts";
import { itemAxes, itemCorners } from "./items.ts";
import { inArea, roomAreas } from "./levelGraph.ts";
import { acrossRoom } from "./roomSides.ts";
import type { P2 } from "./wallGraph.ts";

/** Which wall, by a place in front of it, so that it's found again after the walls changed. */
export interface WallRef {
  building: BuildingId;
  level: LevelId;
  room: RoomId;
  /** The middle of the wall. */
  at: P2;
  /** The way one looks at it. */
  look: P2;
}

export interface WallView {
  room: RoomId;
  /** Such as "Kitchen, back wall". */
  name: string;
  line: WallLine;
  /** What shows, along the wall from the line's start. */
  x: [number, number];
  /** Floor and ceiling, over the level's floor. */
  z: [number, number];
  /** How far before the wall everything is cut away. */
  cut: number;
}

const LEAST = 18;
/** Looks past the cabinets, but not past an island. */
const CUT = 30;

const sideName = ([x, y]: P2): string =>
  y > 0.9 ? "back" : y < -0.9 ? "front" : x > 0.9 ? "right" : x < -0.9 ? "left" : "slanted";

/** Every wall of the rooms, clockwise as one turns around in each. */
export function wallViews(level: Level): WallView[] {
  const out: WallView[] = [];
  for (const [room, area] of roomAreas(level)) {
    const r = level.rooms[room];
    if (!r) continue;
    const sides = area.holes.concat([area.polygon]).flatMap((loop) => {
      const all = straight(loop);
      return all.map((a, i) => [a, all[(i + 1) % all.length] as P2] as const);
    });
    const count = new Map<string, number>();
    const z0 = r.floorOffset ?? 0;
    for (const [a, b] of sides) {
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (length < LEAST) continue;
      // The room is on the left, so whoever faces the wall has its end on the left.
      const u: P2 = [(a[0] - b[0]) / length || 0, (a[1] - b[1]) / length || 0];
      const line: WallLine = { at: b, u, v: [-u[1] || 0, u[0]], length };
      const side = sideName(line.v);
      const n = (count.get(side) ?? 0) + 1;
      count.set(side, n);
      const across = [0.25, 0.5, 0.75].map((k) => {
        const from: P2 = [b[0] + u[0] * length * k, b[1] + u[1] * length * k];
        const to = acrossRoom(area, from, [-line.v[0], -line.v[1]]);
        return to ? Math.hypot(to[0] - from[0], to[1] - from[1]) : Infinity;
      });
      const cut = Math.min(Math.min(...across) - 0.5, Math.max(CUT, reach(level, line) + 4));
      out.push({
        room,
        name: `${r.name}, ${side} wall${n > 1 ? ` ${n}` : ""}`,
        line,
        x: wide(sides, line, cut),
        z: [z0, r.ceiling ?? level.ceiling],
        cut,
      });
    }
  }
  return out;
}

/** Without the corners that aren't: other walls can end along a side. */
function straight(loop: readonly P2[]): P2[] {
  return loop.filter((p, i) => {
    const [a, b] = [loop.at(i - 1) as P2, loop[(i + 1) % loop.length] as P2];
    const [x, y] = [p[0] - a[0], p[1] - a[1]];
    const [s, t] = [b[0] - p[0], b[1] - p[1]];
    const l = Math.hypot(x, y) * Math.hypot(s, t);
    return l > 1e-6 && (Math.abs(x * t - y * s) / l > 0.002 || x * s + y * t < 0);
  });
}

type Side = readonly [P2, P2];

/** How wide the room is where it's cut. */
function wide(sides: readonly Side[], line: WallLine, cut: number): [number, number] {
  let [lo, hi] = [-Infinity, Infinity];
  const m = line.length / 2;
  for (const [a, b] of sides) {
    const [p, q] = [onLine(line, a), onLine(line, b)];
    if ((p[1] + cut) * (q[1] + cut) > 0 || Math.abs(p[1] - q[1]) < 1e-6) continue;
    const x = p[0] + ((q[0] - p[0]) * (-cut - p[1])) / (q[1] - p[1]);
    if (x <= m) lo = Math.max(lo, x);
    else hi = Math.min(hi, x);
  }
  return [Math.min(0, lo > -Infinity ? lo : 0), Math.max(line.length, hi < Infinity ? hi : 0)];
}

/** How far what stands against the wall comes out. */
function reach(level: Level, line: WallLine): number {
  let far = 0;
  for (const i of Object.values(level.items)) {
    if (i.type === "size" || !facing(i.angle, line)) continue;
    const c = itemCorners(i).map((p) => onLine(line, p));
    const [xs, ys] = [c.map((p) => p[0]), c.map((p) => p[1])];
    if (Math.max(...ys) < -6 || Math.max(...ys) > 1) continue;
    if (Math.max(...xs) < 1 || Math.min(...xs) > line.length - 1) continue;
    far = Math.max(far, -Math.min(...ys));
  }
  return far;
}

/** Has its back to the wall. */
export function facing(angle: number, line: WallLine): boolean {
  const { v } = itemAxes({ angle });
  return v[0] * line.v[0] + v[1] * line.v[1] > 0.999;
}

export const refOf = (building: BuildingId, level: LevelId, v: WallView): WallRef => {
  const { at, u, v: look, length } = v.line;
  return {
    building,
    level,
    room: v.room,
    at: [at[0] + (u[0] * length) / 2, at[1] + (u[1] * length) / 2],
    look,
  };
};

/** Between a place and a wall, whichever part of it is nearest. */
function away(v: WallView, p: P2): number {
  const [x, y] = onLine(v.line, p);
  return Math.hypot(Math.max(0, -x, x - v.line.length), y);
}

export function findWall(level: Level | undefined, ref: WallRef): WallView | undefined {
  const all = level ? wallViews(level).filter((v) => v.room === ref.room) : [];
  const same = all.filter(({ line: { v } }) => v[0] * ref.look[0] + v[1] * ref.look[1] > 0.99);
  return nearest(same.length ? same : all, ref.at);
}
const nearest = (all: readonly WallView[], p: P2) =>
  all.reduce<WallView | undefined>((a, b) => (a && away(a, p) <= away(b, p) ? a : b), undefined);

/** The next wall as one turns, to the right or to the left. */
export function turned(level: Level, v: WallView, way: 1 | -1): WallView | undefined {
  const all = wallViews(level).filter((w) => w.room === v.room);
  const i = all.findIndex(({ line: { at } }) => at[0] === v.line.at[0] && at[1] === v.line.at[1]);
  // The sides go counter-clockwise, and turning to the right goes the other way.
  return all[(i - way + all.length) % all.length];
}

/** The wall that a selected thing is on, or the one that's nearest to a place. */
export function wallFor(level: Level, p: P2, look?: P2): WallView | undefined {
  const all = wallViews(level);
  const inside = [...roomAreas(level)].find(([, a]) => inArea(p, a))?.[0];
  const mine = inside ? all.filter((v) => v.room === inside) : all;
  const same = look
    ? mine.filter(({ line: { v } }) => v[0] * look[0] + v[1] * look[1] > 0.99)
    : mine;
  return nearest(same.length ? same : mine, p);
}

/** Has something that's worth a drawing of its own: cabinets, or what else is built in. */
export function furnished(level: Level, { line, x }: WallView): boolean {
  return Object.values(level.items).some((i) => {
    if (i.type === "size" || !facing(i.angle, line)) return false;
    const [a, b] = onLine(line, [i.x, i.y]);
    return a > x[0] && a < x[1] && b < 0 && b > -i.depth / 2 - 6;
  });
}
