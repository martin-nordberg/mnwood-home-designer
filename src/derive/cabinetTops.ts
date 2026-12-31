/** What runs along cabinets: their countertop and crown (design §9.5) [FIX-01, FIX-02]. */

import {
  COUNTER,
  CROWN,
  CROWN_LAP,
  OVERHANG,
  SEATING,
  SINKS,
  underCounter,
} from "../data/cabinets.ts";
import { CROWNS } from "../data/profiles.ts";
import type { Board } from "../geometry/boards.ts";
import type { Vec2 } from "../geometry/kernel/interface.ts";
import type { Prism } from "../geometry/solids.ts";
import type { Sweep } from "../geometry/sweep.ts";
import type { CabinetRun, Level } from "../model/types.ts";
import { burners } from "./cabinetParts.ts";
import { blocked, isRun, onRun, type PlacedUnit } from "./cabinetRuns.ts";
import { offsetLine, runAreas, sidesOf } from "./cabinetShape.ts";
import { levelGraph } from "./levelGraph.ts";
import { r3 } from "./pieces.ts";
import { inPolygon, type P2 } from "./wallGraph.ts";

const breaks = ({ unit: { content } }: PlacedUnit) =>
  content.kind === "appliance" && !underCounter(content.type);

/** The front of some units side by side, from left to right, and how far something stands out. */
function frontLine(
  r: CabinetRun,
  part: readonly PlacedUnit[],
  by: number,
  cover: { left: number; right: number },
): { a: P2; b: P2; by: number }[] {
  const [lo, hi] = [cover.left, r.width - cover.right];
  return part.flatMap(({ unit, x }) => {
    const { shape, width: w } = unit;
    const d = shape?.depth ?? r.depth;
    const at = ([px, py]: P2): P2 => [x + px, r.depth - d + py];
    const sides = sidesOf(shape, w, d).map((s) => ({ a: at(s.a), b: at(s.b), by }));
    const c = shape?.corner;
    const y = c ? r.depth - Math.max(d + 1, c.leg) : 0;
    // Around the corner it ends where the other cabinets begin.
    if (c?.side === "right") sides.push({ a: sides.at(-1)?.b as P2, b: [x + w, y], by: 0 });
    if (c?.side === "left") sides.unshift({ a: [x, y], b: sides[0]?.a as P2, by: 0 });
    return sides.flatMap((s) => {
      if (Math.abs(s.a[1] - s.b[1]) > 0.001) return [s];
      const xs = [s.a[0], ...[lo, hi].filter((v) => v > s.a[0] && v < s.b[0]), s.b[0]];
      return xs.slice(1).map((end, i) => {
        const start = xs[i] as number;
        const m = (start + end) / 2;
        const free = m > lo && m < hi;
        return { a: [start, s.a[1]] as P2, b: [end, s.a[1]] as P2, by: free ? s.by : 0 };
      });
    });
  });
}

/** Along the tops of cabinets, and around the ends that are free. */
export function crown(
  level: Level,
  id: string,
  r: CabinetRun,
  units: readonly PlacedUnit[],
  height: number,
): Sweep[] {
  const cover = blocked(level.items, id);
  const parts: PlacedUnit[][] = [[]];
  for (const u of units) {
    const { content: c } = u.unit;
    const { shape } = u.unit;
    const other = shape?.top || (shape?.height !== undefined && shape.height !== height);
    if (other || c.kind === "gap" || (c.kind === "appliance" && c.type === "hood")) parts.push([]);
    else (parts.at(-1) as PlacedUnit[]).push(u);
  }
  const profile = (CROWNS.classic ?? CROWNS.cove)?.outline(CROWN) ?? [];
  const top = height + CROWN - CROWN_LAP;
  return parts.flatMap((part) => {
    const [first, last] = [part[0], part.at(-1)];
    if (!first || !last) return [];
    const [a, b] = [first.x, last.x + last.unit.width];
    const free = (x: number) => isClear(level, id, onRun(r, x, r.depth / 2), r.z + height);
    const line = offsetLine(frontLine(r, part, 0.75, cover).filter((s) => s.by > 0)).reverse();
    const [start, end] = [line[0], line.at(-1)];
    if (!start || !end) return [];
    const path: P2[] = [
      ...(start[0] > b - 0.01 && free(b + 1.5) ? [[b, r.depth] as P2] : []),
      ...line,
      ...(end[0] < a + 0.01 && free(a - 1.5) ? [[a, r.depth] as P2] : []),
    ];
    return [
      {
        profile: profile.map(([x, z]): Vec2 => [r3(x), r3(z + top)]),
        path: path.map(([x, y]): Vec2 => [r3(x), r3(y)]),
        closed: false,
        slot: 0,
      },
    ];
  });
}

/** Does nothing stand here: no wall, and no other cabinets at that height? */
function isClear(level: Level, id: string, p: P2, z = 36): boolean {
  if (levelGraph(level).segments.some((s) => s.polygon.length > 2 && inPolygon(p, s.polygon)))
    return false;
  return !Object.entries(level.items).some(
    ([other, i]) =>
      other !== id &&
      isRun(i) &&
      i.z < z &&
      i.z + i.height > z - 2 &&
      runAreas(i).some((o) => inPolygon(p, o)),
  );
}

const SPLASH = 4;

/** The countertop with its splash, sinks, faucets and cooktops, from the run's front left corner. */
export function counter(level: Level, id: string, r: CabinetRun, units: readonly PlacedUnit[]) {
  const [z0, z1] = [r3(r.height - COUNTER), r3(r.height)];
  const prisms: Prism[] = [];
  const boards: Board[] = [];
  const box = (x: Vec2, y: Vec2, z: Vec2, slot: number, more: Partial<Board> = {}) =>
    boards.push({
      at: [0, 0],
      u: [1, 0],
      x: [r3(x[0]), r3(x[1])],
      y: [r3(y[0]), r3(y[1])],
      z: [r3(z[0]), r3(z[1])],
      slot,
      ...more,
    });
  const cover = blocked(level.items, id);
  const island = r.kind === "island";
  const front = -0.75 - OVERHANG;
  const back = r.seats ? r.depth + SEATING : island ? r.depth + 1 : r.depth;
  const parts: PlacedUnit[][] = [[]];
  for (const u of units) {
    if (breaks(u)) parts.push([]);
    else (parts.at(-1) as PlacedUnit[]).push(u);
  }
  for (const part of parts) {
    const [first, last] = [part[0], part.at(-1)];
    if (!first || !last) continue;
    let [x0, x1] = [first.x, last.x + last.unit.width];
    const free = (x: number) => isClear(level, id, onRun(r, x, r.depth / 2));
    if (x0 < 0.01 && free(-1.5)) x0 -= 0.75;
    if (x1 > r.width - 0.01 && free(r.width + 1.5)) x1 += 0.75;
    const holes: Vec2[][] = [];
    const notches: Vec2[] = [];
    for (const { unit, x } of part) {
      const middle = x + unit.width / 2;
      if (unit.content.kind === "appliance" && unit.content.type === "cooktop") {
        const [w, d] = [unit.width - 1, Math.min(21, r.depth - 3)];
        const y = (r.depth - d) / 2 - 0.5;
        box([middle - w / 2, middle + w / 2], [y, y + d], [z1, z1 + 0.3], 3);
        for (const [bx, by] of burners(w, d))
          box(
            [middle - w / 2 + bx - 3.5, middle - w / 2 + bx + 3.5],
            [y + by - 3.5, y + by + 3.5],
            [z1 + 0.3, z1 + 1],
            3,
          );
      }
      const sink = unit.content.kind === "cabinet" ? unit.content.sink : undefined;
      if (!sink) continue;
      const s = SINKS[sink];
      const w = Math.min(s.size[0], unit.width - 3);
      const d = Math.min(s.size[1], r.depth - 5);
      const farm = sink === "farmhouse";
      const y0 = farm ? front - 0.5 : Math.max(1.5, (r.depth - d) / 2 - 1.5);
      const y1 = farm ? d : y0 + d;
      const bath = sink === "basins";
      const each = bath ? 18 : s.bowls === 2 ? (w - 1.5) / 2 : w;
      const centers =
        s.bowls === 1
          ? [middle]
          : bath
            ? [middle - unit.width / 4, middle + unit.width / 4]
            : [middle - (each + 1.5) / 2, middle + (each + 1.5) / 2];
      const deep = z1 - s.deep;
      for (const c of centers) {
        const [a, b]: Vec2 = [c - each / 2, c + each / 2];
        if (!farm) holes.push(softened([a, b], [y0, y1], bath || sink === "basin" ? 5 : 1.5));
        // The bowl, a little larger than its hole.
        const [t, up] = [0.5, farm ? z1 : z0 - 0.02];
        box([a - t, b + t], [y0 - (farm ? 0 : t), y1 + t], [deep - t, deep], 1);
        for (const x of [
          [a - t, a],
          [b, b + t],
        ] as Vec2[])
          box(x, [y0 - (farm ? 0 : t), y1 + t], [deep, up], 1, { plain: true });
        box([a, b], [y1, y1 + t], [deep, up], 1, { plain: true });
        box([a, b], farm ? [y0, y0 + 1] : [y0 - t, y0], [deep, up], 1, farm ? {} : { plain: true });
        if (bath || c === centers[0]) {
          const f = bath ? c : middle;
          const [low, reach] = [z1, sink === "basin" || bath ? 6 : 11];
          box([f - 0.5, f + 0.5], [y1 + 1.2, y1 + 2.2], [low, low + reach], 2);
          box([f - 0.4, f + 0.4], [y1 - 5, y1 + 2.2], [low + reach - 0.8, low + reach], 2);
        }
      }
      if (farm) {
        notches.push([middle - each / 2 - 0.5, middle + each / 2 + 0.5]);
        // Behind the notch the counter goes on.
        holes.length = 0;
      }
    }
    const line = frontLine(r, part, -front, cover).flatMap((s) => {
      const at = notches.find(([n0, n1]) => n0 > s.a[0] && n1 < s.b[0]);
      if (!at) return [s];
      const [[n0, n1], y, deep] = [at, s.a[1], notchDepth(r)];
      const corner = (x: number, z: number): P2 => [x, z];
      return [
        { ...s, b: corner(n0, y) },
        { a: corner(n0, y), b: corner(n0, deep), by: 0 },
        { a: corner(n0, deep), b: corner(n1, deep), by: 0 },
        { a: corner(n1, deep), b: corner(n1, y), by: 0 },
        { ...s, a: corner(n1, y) },
      ];
    });
    const edge = offsetLine(line).map(([x, y]): Vec2 => [x, y]);
    const [start, end] = [edge[0], edge.at(-1)];
    if (!start || !end) continue;
    // Over the free ends, unless they're cut off.
    if (Math.abs(start[0] - first.x) < 0.01) edge[0] = [x0, start[1]];
    else x0 = Math.max(x0, first.x);
    if (Math.abs(end[0] - last.x - last.unit.width) < 0.01) edge[edge.length - 1] = [x1, end[1]];
    else x1 = Math.min(x1, last.x + last.unit.width);
    const outline = tidy([...edge, [x1, back], [x0, back]]);
    prisms.push({ outline: [outline, ...holes], z: [z0, z1], slot: 0 });
    if (island) continue;
    box([x0, x1], [r.depth - 0.75, r.depth], [z1, z1 + SPLASH], 0);
    // And along the other wall of a corner.
    for (const { unit, x } of part) {
      const c = unit.shape?.corner;
      if (!c) continue;
      const at = c.side === "right" ? x + unit.width - 0.75 : x;
      box([at, at + 0.75], [r.depth - c.leg, r.depth - 0.75], [z1, z1 + SPLASH], 0);
    }
  }
  return { prisms, ...(boards.length ? { boards } : {}) };
}

const notchDepth = (r: CabinetRun) => Math.min(SINKS.farmhouse.size[1], r.depth - 5);

const tidy = (ps: Vec2[]): Vec2[] =>
  ps
    .map(([x, y]): Vec2 => [r3(x), r3(y)])
    .filter((p, i, all) => {
      const q = all[(i + 1) % all.length] as Vec2;
      return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.005;
    });

/** A hole with its corners cut off, clockwise. */
const softened = ([x0, x1]: Vec2, [y0, y1]: Vec2, c: number): Vec2[] =>
  tidy([
    [x0 + c, y0],
    [x0, y0 + c],
    [x0, y1 - c],
    [x0 + c, y1],
    [x1 - c, y1],
    [x1, y1 - c],
    [x1, y0 + c],
    [x1 - c, y0],
  ]);
