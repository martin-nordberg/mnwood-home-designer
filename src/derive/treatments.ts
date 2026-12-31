/** Wall treatments, laid out between doors and windows (design §9.4) [TRIM-04]. */

import type { Outline } from "../data/profiles.ts";
import { WALL_TREATMENTS } from "../data/treatments.ts";
import type { Board } from "../geometry/boards.ts";
import type { Level, Room, RoomId, Wall, WallId, WallTreatment } from "../model/types.ts";
import type { Beside } from "./beside.ts";
import { ceilingHeight } from "./ceilings.ts";
import { surface } from "./finishes.ts";
import { levelGraph } from "./levelGraph.ts";
import { onWall, openingAxes } from "./openings.ts";
import { type Piece, piece, r3, roomOf } from "./pieces.ts";
import {
  type Obstacle,
  obstaclesOf,
  type Stretch,
  solidWall,
  stretches,
  sweeper,
  trimOf,
} from "./trim.ts";
import type { P2 } from "./wallGraph.ts";

/** What a wall has on its side in a room. */
export const treatmentOf = (w: Wall, id: RoomId, room: Room): WallTreatment | undefined => {
  const t = w.treatments?.[id] ?? room.treatment;
  return t && t.kind !== "none" ? t : undefined;
};

const RAIL: Outline = [
  [0.4, 0],
  [0.6, 0.3],
  [1, 0.7],
  [1.1, 1.5],
  [0.8, 2],
  [0.5, 2.5],
];
const CAP: Outline = [
  [0.8, 0],
  [1, 0.5],
  [1.6, 0.8],
  [1.6, 1.4],
];
const PICTURE: Outline = [
  [0.5, 0],
  [0.8, 0.6],
  [1.1, 1.2],
  [0.6, 1.75],
];
const LOWEST = 8;

/** The windows over a stretch: from where to where, and how much room is under each. */
function windowsAlong(level: Level, s: Stretch, reach: number, apron: number) {
  return Object.values(level.openings).flatMap((o) => {
    const w = openingAxes(level, o);
    if (!w || o.sill < LOWEST) return [];
    const p = onWall(w, o.at, (w.left + w.right) / 2);
    const [dx, dy] = [p[0] - s.a[0], p[1] - s.a[1]];
    const off = dy * s.u[0] - dx * s.u[1];
    if (Math.abs(w.u[0] * s.u[1] - w.u[1] * s.u[0]) > 0.01) return [];
    // In the wall right behind it.
    if (off > 0.5 || off < -(w.left - w.right)) return [];
    const at = dx * s.u[0] + dy * s.u[1];
    const [from, to] = [at - o.width / 2 - reach, at + o.width / 2 + reach];
    return to > s.from && from < s.to
      ? [{ from, to, low: o.sill - apron, high: o.sill + o.height + reach }]
      : [];
  });
}

/** Level parts of a stretch: beside windows up to the full height, under and over them less. */
export function blocksOf(
  level: Level,
  s: Stretch,
  z: readonly [number, number],
  reach: number,
  apron: number,
) {
  const cuts = windowsAlong(level, s, reach, apron).sort((a, b) => a.from - b.from);
  const out: { from: number; to: number; z: [number, number]; whole: boolean }[] = [];
  let at = s.from;
  for (const c of cuts) {
    if (c.low >= z[1]) continue;
    const [from, to] = [Math.max(at, c.from), Math.min(s.to, c.to)];
    if (from - at > 0.5) out.push({ from: at, to: from, z: [...z], whole: true });
    if (to > from) {
      if (c.low - z[0] > 6) out.push({ from, to, z: [z[0], c.low], whole: false });
      if (z[1] - c.high > 3) out.push({ from, to, z: [c.high, z[1]], whole: false });
    }
    at = Math.max(at, to);
  }
  if (s.to - at > 0.5) out.push({ from: at, to: s.to, z: [...z], whole: true });
  return out;
}

const STILE = 3;
const evenly = (length: number, each: number) => Math.max(1, Math.round(length / each));

export function* treatmentPieces(level: Level, beside: Beside): Generator<Piece> {
  let obstacles: Obstacle[] | undefined;
  for (const area of levelGraph(level).rooms) {
    const named = roomOf(level, area);
    if (!named) continue;
    const { id, room } = named;
    const kinds = new Map<string, { t: WallTreatment; walls: Set<WallId> }>();
    for (const { segment } of area.sides) {
      const wall = levelGraph(level).segments[segment]?.wall as WallId;
      const w = level.walls[wall];
      const t = w && treatmentOf(w, id, room);
      if (!t) continue;
      const key = JSON.stringify(t);
      const same = kinds.get(key) ?? { t, walls: new Set() };
      same.walls.add(wall);
      kinds.set(key, same);
    }
    if (!kinds.size) continue;
    obstacles ??= obstaclesOf(level, beside);
    const casing = trimOf("casing", room, beside.trim);
    const reach = casing?.size ?? 0;
    const apron = casing ? 1 + casing.size * 0.8 : 0;
    const base = trimOf("base", room, beside.trim)?.size ?? 0;
    const crown = trimOf("crown", room, beside.trim)?.size ?? 0;
    const floor = room.floorOffset;
    const top = ceilingHeight(level, room, area, beside) - crown;
    const sweep = sweeper(area);
    const boards: Board[] = [];
    for (const { t, walls } of kinds.values()) {
      const line = t.kind === "chair" || t.kind === "picture";
      const high = Math.min(floor + t.height, top);
      const z = [line ? high - 2.5 : floor, high] as const;
      const on = (clear: Parameters<typeof stretches>[2]["clear"]) =>
        stretches(level, area, {
          z,
          wall: (w, wall) => walls.has(wall) && solidWall(w),
          clear,
          obstacles: obstacles as Obstacle[],
        });
      const inWay = on(({ sill, top }) =>
        (sill < LOWEST ? 0 : sill - apron) < z[1] && top + reach > z[0] ? reach : undefined,
      );
      if (line) {
        const outline = t.kind === "chair" ? RAIL : PICTURE;
        sweep.run(outline, z[1] - (outline.at(-1) as [number, number])[1], inWay);
        continue;
      }
      const capped = t.kind !== "tile" && high < top - 2;
      if (capped) sweep.run(CAP, z[1] - 1, inWay);
      for (const s of on(({ sill, top }) =>
        sill < LOWEST && top > z[0] ? reach : undefined,
      ).flat())
        for (const b of blocksOf(level, s, z, reach, apron))
          panel(boards, sweep.origin, s, b, t, base);
    }
    if (!boards.length && !sweep.sweeps.length) continue;
    yield piece({
      id: `walls:${id}`,
      item: { kind: "room", id },
      spec: {
        prisms: [],
        ...(sweep.sweeps.length ? { sweeps: sweep.sweeps } : {}),
        ...(boards.length ? { boards } : {}),
      },
      at: [sweep.origin[0], sweep.origin[1], 0],
      angle: 0,
      surfaces: [surface("trim", undefined, named), surface("tile", undefined, named)],
    });
  }
}

/** One level part of a wall, covered. */
function panel(
  out: Board[],
  origin: P2,
  s: Stretch,
  { from, to, z }: { from: number; to: number; z: [number, number] },
  { kind }: WallTreatment,
  base: number,
): void {
  const at: P2 = [r3(s.a[0] - origin[0]), r3(s.a[1] - origin[1])];
  const u: P2 = [s.u[0], s.u[1]];
  const add = (x: P2, up: P2, thick: number, more: Partial<Board> = {}) => {
    if (x[1] - x[0] < 0.2 || up[1] - up[0] < 0.2) return;
    out.push({
      at,
      u,
      x: [r3(x[0]), r3(x[1])],
      y: [0, thick],
      z: [r3(up[0]), r3(up[1])],
      slot: 0,
      ...more,
    });
  };
  const [z0, z1] = z;
  const wide = to - from;
  if (kind === "tile") {
    add([from, to], z, 0.35, { slot: 1 });
    return;
  }
  if (kind === "bead") {
    // The grooves are lines between strips.
    const n = evenly(wide, 3);
    for (let i = 0; i < n; i++) add([from + (wide * i) / n, from + (wide * (i + 1)) / n], z, 0.4);
    return;
  }
  const rail = kind === "board" ? 4 : 3.5;
  if (kind === "board") {
    add([from, to], z, 0.25, { plain: true });
    add([from, to], [z1 - rail, z1], 0.8);
    const n = evenly(wide, 16);
    const strip = 2.5;
    for (let i = 0; i <= n; i++) {
      const x = from + ((wide - strip) * i) / n;
      add([x, x + strip], [z0, z1 - rail], 0.75);
    }
    return;
  }
  const foot = Math.min(z0 + base + 3, z1 - rail - 4);
  add([from, to], [z0, foot], 0.55);
  add([from, to], [z1 - rail, z1], 0.55);
  const n = evenly(wide - STILE, 26);
  const each = (wide - STILE) / n;
  for (let i = 0; i <= n; i++)
    add([from + each * i, from + each * i + STILE], [foot, z1 - rail], 0.55);
  for (let i = 0; i < n; i++) {
    const x: P2 = [from + each * i + STILE, from + each * (i + 1)];
    add(x, [foot, z1 - rail], 0.15, { plain: true });
    if (kind === "wainscot" && x[1] - x[0] > 6)
      add([x[0] + 1.25, x[1] - 1.25], [foot + 1.25, z1 - rail - 1.25], 0.45);
  }
}
