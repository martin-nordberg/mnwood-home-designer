/** Cabinet runs in 3-D: a piece for each cabinet, and one for the counter (design §9.5) [FIX-01]. */

import {
  APPLIANCES,
  CABINETS,
  COUNTER,
  CROWN,
  CROWN_LAP,
  OVERHANG,
  SINKS,
  takesCrown,
  USUAL_STYLE,
  underCounter,
} from "../data/cabinets.ts";
import { SURFACES } from "../data/looks.ts";
import { CROWNS } from "../data/profiles.ts";
import type { Board } from "../geometry/boards.ts";
import type { Vec2 } from "../geometry/kernel/interface.ts";
import type { Prism } from "../geometry/solids.ts";
import type { Sweep } from "../geometry/sweep.ts";
import type { CabinetRun, CabinetStyle, Level } from "../model/types.ts";
import type { Beside } from "./beside.ts";
import { burners, unitLook } from "./cabinetParts.ts";
import {
  blocked,
  boxHeight,
  isRun,
  onRun,
  type PlacedUnit,
  placedUnits,
  roomUnder,
  runAxes,
} from "./cabinetRuns.ts";
import { fixed, type Surface, surface } from "./finishes.ts";
import { itemCorners } from "./items.ts";
import { levelGraph } from "./levelGraph.ts";
import { type Piece, piece, r3 } from "./pieces.ts";
import { inPolygon, type P2 } from "./wallGraph.ts";

export const styleOf = (
  r: Pick<CabinetRun, "style">,
  home: Beside["cabinets"],
  room?: { cabinets?: CabinetStyle | undefined },
): CabinetStyle => r.style ?? room?.cabinets ?? home ?? USUAL_STYLE;

export function* cabinetPieces(level: Level, beside: Beside): Generator<Piece> {
  for (const [id, r] of Object.entries(level.items)) {
    if (!isRun(r)) continue;
    const named = roomUnder(level, [r.x, r.y]);
    const floor = (named?.room.floorOffset ?? 0) + r.z;
    const { u } = runAxes(r);
    const angle = Math.atan2(u[1], u[0]);
    const data = CABINETS[r.kind];
    const height = r3(boxHeight(r));
    const style = styleOf(r, beside.cabinets, named?.room);
    const own = (key: string) => ({ kind: "item" as const, id, key, finishes: r.finishes });
    const role = r.kind === "island" ? "island" : "cabinet";
    const hardware = surface("hardware", own("hardware"), named);
    const appliance = surface("appliance", own("appliance"), named);
    const units = placedUnits(r);
    for (const { unit, x } of units) {
      const at = onRun(r, x, 0);
      // An appliance can be deeper than the cabinets: it stands out in front.
      const { content } = unit;
      const deep = content.kind === "appliance" ? APPLIANCES[content.type].depth : undefined;
      const out = deep && deep > r.depth ? deep - r.depth : 0;
      const look = unitLook(unit, {
        kind: r.kind,
        width: r3(unit.width),
        height,
        depth: r3(r.depth + out),
        z: r.z,
        style: unit.style ?? style,
        toe: data.toe,
      });
      const [px, py] = out ? onRun(r, x, -out) : at;
      const base = {
        item: { kind: "item", id } as const,
        at: [px, py, floor] as [number, number, number],
        angle,
      };
      const white = content.kind === "appliance" && ["washer", "dryer"].includes(content.type);
      const surfaces: Surface[] = [
        white ? fixed("#eef0f0") : surface(role, own(`unit/${unit.id}`), named),
        hardware,
        appliance,
        fixed(SURFACES.dark),
      ];
      if (look.boards.length)
        yield piece({
          ...base,
          id: `item:${id}:${unit.id}`,
          spec: { prisms: [], boards: look.boards },
          surfaces,
        });
      if (look.glass.length)
        yield piece({
          ...base,
          id: `item:${id}:${unit.id}:glass`,
          spec: { prisms: [], boards: look.glass },
          surfaces: [fixed(SURFACES.glass)],
          glass: true,
        });
    }
    if (style.crown && takesCrown(r.kind)) {
      const sweeps = crown(level, id, r, units, height);
      if (sweeps.length)
        yield piece({
          id: `item:${id}:crown`,
          item: { kind: "item", id },
          spec: { prisms: [], sweeps },
          at: [...onRun(r, 0, 0), floor],
          angle,
          surfaces: [surface(role, own("crown"), named)],
        });
    }
    if (!data.counter) continue;
    const top = counter(level, id, r, units);
    if (top.prisms.length)
      yield piece({
        id: `item:${id}:counter`,
        item: { kind: "item", id },
        spec: top,
        at: [...onRun(r, 0, 0), floor],
        angle,
        surfaces: [
          surface("counter", own("counter"), named),
          fixed(SURFACES.basin),
          hardware,
          fixed(SURFACES.dark),
        ],
      });
  }
}

const breaks = ({ unit: { content } }: PlacedUnit) =>
  content.kind === "appliance" && !underCounter(content.type);

/** Along the tops of cabinets, and around the ends that are free. */
function crown(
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
    if (c.kind === "gap" || (c.kind === "appliance" && c.type === "hood")) parts.push([]);
    else (parts.at(-1) as PlacedUnit[]).push(u);
  }
  const profile = (CROWNS.classic ?? CROWNS.cove)?.outline(CROWN) ?? [];
  const top = height + CROWN - CROWN_LAP;
  return parts.flatMap((part) => {
    const [first, last] = [part[0], part.at(-1)];
    if (!first || !last) return [];
    const [a, b] = [first.x, last.x + last.unit.width];
    const free = (x: number) => isClear(level, id, onRun(r, x, r.depth / 2), r.z + height);
    const [lo, hi] = [Math.max(a, cover.left), Math.min(b, r.width - cover.right)];
    const f = -0.75;
    const path: Vec2[] = [
      ...(hi === b && free(b + 1.5) ? [[b, r.depth] as Vec2] : []),
      [hi, f],
      [lo, f],
      ...(lo === a && free(a - 1.5) ? [[a, r.depth] as Vec2] : []),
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
      other !== id && isRun(i) && i.z < z && i.z + i.height > z - 2 && inPolygon(p, itemCorners(i)),
  );
}

const SPLASH = 4;

/** The countertop with its splash, sinks, faucets and cooktops, from the run's front left corner. */
function counter(level: Level, id: string, r: CabinetRun, units: readonly PlacedUnit[]) {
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
  const back = island ? r.depth + 1 : r.depth;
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
    const lo = cover.left || x0;
    const hi = cover.right ? r.width - cover.right : x1;
    const edge: Vec2[] = [];
    const y = (x: number) => (x < lo - 0.01 || x > hi + 0.01 ? 0 : front);
    const xs = [x0, ...(lo > x0 ? [lo] : []), ...(hi < x1 ? [hi] : []), x1];
    xs.slice(1).forEach((b, i) => {
      const a = xs[i] as number;
      const at = y((a + b) / 2);
      edge.push([a, at]);
      for (const [n0, n1] of notches)
        if (n0 > a && n1 < b)
          edge.push([n0, at], [n0, notchDepth(r)], [n1, notchDepth(r)], [n1, at]);
      edge.push([b, at]);
    });
    const outline = tidy([...edge, [x1, back], [x0, back]]);
    prisms.push({ outline: [outline, ...holes], z: [z0, z1], slot: 0 });
    if (!island) box([x0, x1], [r.depth - 0.75, r.depth], [z1, z1 + SPLASH], 0);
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
