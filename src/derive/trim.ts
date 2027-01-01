/** Trim around rooms (design §9.4) [TRIM-01, TRIM-02]. */

import { WALL_DEFAULTS } from "../data/defaults.ts";
import { floorRole } from "../data/looks.ts";
import { BASES, CROWNS, type Outline, TRIM_DEFAULT } from "../data/profiles.ts";
import type { Sweep } from "../geometry/sweep.ts";
import type { Level, Room, TrimChoice, TrimPart, Wall, WallId } from "../model/types.ts";
import type { Beside } from "./beside.ts";
import { runAreas } from "./cabinetShape.ts";
import { wallTop } from "./ceilingWork.ts";
import { surface } from "./finishes.ts";
import { levelGraph } from "./levelGraph.ts";
import { type Piece, piece, r3, roomOf } from "./pieces.ts";
import type { P2, RoomArea } from "./wallGraph.ts";

/** What a room has: its own, or the home's. Garages and the like have only plain casings. */
export function trimOf(
  part: TrimPart,
  room: Room | undefined,
  home: Beside["trim"],
): TrimChoice | undefined {
  const plain = floorRole(room?.use ?? "other") === "workFloor";
  const t =
    room?.trim?.[part] ??
    (plain
      ? part === "casing"
        ? { profile: "flat", size: 3.25 }
        : undefined
      : (home?.[part] ?? TRIM_DEFAULT[part]));
  return t?.profile === "none" ? undefined : t;
}

/** Part of a room's edge along one wall: the room is on its left. */
export interface Stretch {
  /** Its line, and from where to where along it. */
  a: P2;
  u: P2;
  from: number;
  to: number;
  wall: string;
}

/** Something that trim stops at: where it is, and from how low to how high. */
export interface Obstacle {
  outline: readonly P2[];
  z: readonly [number, number];
}

type Reach = (
  openingAt: { sill: number; top: number },
  side: "left" | "right",
) => number | undefined;

/**
 * The edges of a room in order, loop by loop, without what's in the way. A stretch that goes on
 * around a corner ends exactly at it.
 */
export function stretches(
  level: Level,
  area: RoomArea,
  opts: {
    /** Heights over the level's floor that must be free. */
    z: readonly [number, number];
    wall: (w: Wall, id: WallId) => boolean;
    /** How far to stay away from the hole of an opening; undefined if it isn't in the way. */
    clear: Reach;
    obstacles?: readonly Obstacle[];
  },
): Stretch[][] {
  const { segments } = levelGraph(level);
  const sides = area.sides.flatMap(({ segment, side }) => {
    const s = segments[segment];
    return s ? [{ s, side, face: side === "left" ? s.leftFace : s.rightFace }] : [];
  });
  return [area.polygon, ...area.holes].map((loop) =>
    loop.flatMap((a, i) => {
      const b = loop[(i + 1) % loop.length] as P2;
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (length < 0.05) return [];
      const u: P2 = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
      const along = (p: P2) => (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1];
      const off = (p: P2) => (p[1] - a[1]) * u[0] - (p[0] - a[0]) * u[1];
      let free: Stretch[] = [];
      for (const { s, face } of sides) {
        const wall = level.walls[s.wall];
        if (!wall || !opts.wall(wall, s.wall) || face.some((p) => Math.abs(off(p)) > 0.05))
          continue;
        const [x, y] = face.map(along).sort((p, q) => p - q) as [number, number];
        const [from, to] = [Math.max(0, x), Math.min(length, y)];
        if (to - from > 0.05) free.push({ a, u, from, to, wall: s.wall });
      }
      // The square end of a wall belongs to it too, and so does a step where a thicker one ends.
      const bare = (x: number, y: number) =>
        free.reduce(
          (left, f) =>
            left.flatMap(([p, q]): P2[] =>
              f.to <= p || f.from >= q
                ? [[p, q]]
                : (
                    [
                      [p, f.from],
                      [f.to, q],
                    ] as P2[]
                  ).filter(([m, n]) => n - m > 0.05),
            ),
          [[x, y]] as P2[],
        );
      const others = bare(0, length).length ? sides : [];
      for (const { s, face } of others) {
        const wall = level.walls[s.wall];
        if (!wall || !opts.wall(wall, s.wall)) continue;
        s.polygon.forEach((p, k) => {
          const q = s.polygon[(k + 1) % s.polygon.length] as P2;
          if (Math.abs(off(p)) > 0.05 || Math.abs(off(q)) > 0.05) return;
          if (face.every((v) => Math.abs(off(v)) <= 0.05)) return;
          const [x, y] = [along(p), along(q)].sort((m, n) => m - n) as [number, number];
          const [from, to] = [Math.max(0, x), Math.min(length, y)];
          if (to - from > 0.05)
            for (const [m, n] of bare(from, to)) free.push({ a, u, from: m, to: n, wall: s.wall });
        });
      }
      const cuts: P2[] = [];
      for (const { s, side, face } of sides) {
        if (face.some((p) => Math.abs(off(p)) > 0.05)) continue;
        for (const o of Object.values(level.openings)) {
          if (o.host.wall !== s.wall || o.at < s.start || o.at > s.end) continue;
          const by = opts.clear({ sill: o.sill, top: o.sill + o.height }, side);
          if (by === undefined) continue;
          const k = (o.at - s.start) / (s.end - s.start || 1);
          const at = along([
            s.from[0] + (s.to[0] - s.from[0]) * k,
            s.from[1] + (s.to[1] - s.from[1]) * k,
          ]);
          cuts.push([at - o.width / 2 - by, at + o.width / 2 + by]);
        }
      }
      for (const { outline, z } of opts.obstacles ?? []) {
        if (z[1] <= opts.z[0] || z[0] >= opts.z[1]) continue;
        const shadow = beside(outline, off, along);
        if (shadow) cuts.push(shadow);
      }
      for (const [x, y] of cuts)
        free = free.flatMap((f) =>
          y <= f.from || x >= f.to
            ? [f]
            : [
                { ...f, to: Math.min(f.to, x) },
                { ...f, from: Math.max(f.from, y) },
              ].filter((p) => p.to - p.from > 0.05),
        );
      free.sort((p, q) => p.from - q.from);
      // Two walls in line are one stretch.
      return free.reduce<Stretch[]>((out, f) => {
        const last = out.at(-1);
        if (last && f.from - last.to < 0.06) last.to = Math.max(last.to, f.to);
        else out.push({ ...f });
        return out;
      }, []);
    }),
  );
}

/** How close something has to be to a wall for trim to stop there. */
const CLOSE = 1.5;

/** What an outline covers along an edge, of what's right beside it. */
function beside(
  outline: readonly P2[],
  off: (p: P2) => number,
  along: (p: P2) => number,
): P2 | undefined {
  const xs: number[] = [];
  outline.forEach((p, i) => {
    const q = outline[(i + 1) % outline.length] as P2;
    const [d, e] = [off(p), off(q)];
    const [x, y] = [along(p), along(q)];
    // The part of each side that's within a strip along the edge.
    const at = (v: number) => (Math.abs(e - d) < 1e-9 ? undefined : (v - d) / (e - d));
    const ts = [0, 1, at(CLOSE), at(-CLOSE)].filter(
      (t): t is number => t !== undefined && t >= 0 && t <= 1,
    );
    for (const t of ts) if (Math.abs(d + (e - d) * t) <= CLOSE + 1e-6) xs.push(x + (y - x) * t);
  });
  if (xs.length < 2) return undefined;
  const [lo, hi] = [Math.min(...xs), Math.max(...xs)];
  return hi - lo > 0.1 ? [lo, hi] : undefined;
}

export const pointOn = (s: Stretch, x: number): P2 => [s.a[0] + s.u[0] * x, s.a[1] + s.u[1] * x];

/** Joined where one goes on around a corner. A loop without a break is closed. */
export function paths(loops: readonly Stretch[][]): { points: P2[]; closed: boolean }[] {
  const out: { points: P2[]; closed: boolean }[] = [];
  const same = (p: P2, q: P2) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.06;
  for (const loop of loops) {
    const lines = loop.map((s): P2[] => [pointOn(s, s.from), pointOn(s, s.to)]);
    const runs: P2[][] = [];
    for (const [p, q] of lines as [P2, P2][]) {
      const last = runs.at(-1);
      if (last && same(last.at(-1) as P2, p)) last.push(q);
      else runs.push([p, q]);
    }
    const [first, last] = [runs[0], runs.at(-1)];
    if (first && last && same(last.at(-1) as P2, first[0] as P2)) {
      if (first === last) {
        out.push({ points: first.slice(0, -1), closed: true });
        continue;
      }
      first.unshift(...last.slice(0, -1));
      runs.pop();
    }
    for (const points of runs) out.push({ points, closed: false });
  }
  return out;
}

const full = (w: Wall) => w.kind === "exterior" || w.kind === "interior";
export const solidWall = (w: Wall) => full(w) || w.kind === "half";

/** What stands on a level's floor and holds up trim. */
export function obstaclesOf(level: Level, beside: Beside): Obstacle[] {
  const { stairs = [], wells = [], chimneys = [] } = beside;
  return [
    ...stairs.flatMap((s) =>
      s.stair.drop !== undefined
        ? []
        : s.treads.map((t) => ({ outline: t.corners, z: [0, t.z + 1] as const })),
    ),
    // There's no floor in an opening.
    ...wells.flatMap((s) => s.well.map((outline) => ({ outline, z: [-1, 1] as const }))),
    ...chimneys.map((c) => ({ outline: c.outline, z: [0, 1000] as const })),
    ...Object.values(level.items).flatMap((i) =>
      i.type !== "size"
        ? runAreas(i).map((outline) => ({ outline, z: [i.z, i.z + i.height] as const }))
        : [],
    ),
  ];
}

/** Collects sweeps along the edges of a room, from its lower left corner. */
export function sweeper(area: RoomArea) {
  const origin: P2 = [
    Math.min(...area.polygon.map((p) => p[0])),
    Math.min(...area.polygon.map((p) => p[1])),
  ];
  const sweeps: Sweep[] = [];
  return {
    origin,
    sweeps,
    run(outline: Outline, up: number, loops: readonly Stretch[][], slot = 0) {
      for (const { points, closed } of paths(loops))
        sweeps.push({
          profile: outline.map(([x, z]) => [r3(x), r3(z + up)]),
          path: points.map(([x, y]) => [r3(x - origin[0]), r3(y - origin[1])]),
          closed,
          slot,
        });
    },
  };
}

export function* trimPieces(level: Level, beside: Beside): Generator<Piece> {
  const obstacles = obstaclesOf(level, beside);
  for (const [i, area] of levelGraph(level).rooms.entries()) {
    const named = roomOf(level, area);
    const room = named?.room;
    const floor = room?.floorOffset ?? 0;
    const high = wallTop(level, room, area, beside);
    const casing = trimOf("casing", room, beside.trim)?.size ?? 0;
    const { origin, sweeps, run } = sweeper(area);
    const base = trimOf("base", room, beside.trim);
    if (base && !room?.openToBelow) {
      const z = [floor, floor + base.size] as const;
      const clear: Reach = ({ sill }) => (sill < z[1] ? casing : undefined);
      const loops = stretches(level, area, { z, wall: solidWall, clear, obstacles });
      run((BASES[base.profile] ?? BASES.flat)?.outline(base.size) ?? [], floor, loops);
    }
    const crown = trimOf("crown", room, beside.trim);
    // Under a slope or an arch there's no level edge to put it on.
    if (crown && !level.attic && (room?.ceilingShape ?? "flat") === "flat") {
      const z = [high - crown.size, high] as const;
      const wall = (w: Wall) =>
        full(w) && (w.height ?? WALL_DEFAULTS[w.kind].height ?? high) >= high - 0.1;
      const clear: Reach = ({ top }) => (top > z[0] ? casing : undefined);
      const loops = stretches(level, area, { z, wall, clear, obstacles });
      run((CROWNS[crown.profile] ?? CROWNS.cove)?.outline(crown.size) ?? [], high - 0.1, loops);
    }
    if (!sweeps.length) continue;
    yield piece({
      id: `trim:${named?.id ?? `#${i}`}`,
      ...(named ? { item: { kind: "room", id: named.id } as const } : {}),
      spec: { prisms: [], sweeps },
      at: [origin[0], origin[1], 0],
      angle: 0,
      surfaces: [surface("trim", undefined, named)],
    });
  }
}
