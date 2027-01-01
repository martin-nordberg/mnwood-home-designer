/** Where cabinets fit along a wall (design §9.5) [FIX-01, FIX-12]. */

import { APPLIANCES, CABINETS, SINK_FRONT, SINKS, STEP } from "../data/cabinets.ts";
import type {
  ApplianceType,
  CabinetKind,
  CabinetRun,
  CabinetStyle,
  CabinetUnit,
  CustomShape,
  Level,
  SavedCabinet,
  SinkType,
} from "../model/types.ts";
import { fillGap } from "./cabinetFill.ts";
import { isRun, onRun, placedUnits } from "./cabinetRuns.ts";
import { runAreas } from "./cabinetShape.ts";
import { type Face, facesOf } from "./items.ts";
import { onWall, openingAxes } from "./openings.ts";
import type { P2 } from "./wallGraph.ts";

/** A wall from its left end, as one faces it. */
export interface WallLine {
  at: P2;
  u: P2;
  /** Into the wall. */
  v: P2;
  length: number;
}

const dot = (a: P2, b: P2) => a[0] * b[0] + a[1] * b[1];
const lineOf = (f: Face): WallLine => ({
  at: f.b,
  u: [-f.n[1] || 0, f.n[0] || 0],
  v: [-f.n[0] || 0, -f.n[1] || 0],
  length: Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]),
});
export const onLine = (l: WallLine, p: P2): P2 => {
  const d: P2 = [p[0] - l.at[0], p[1] - l.at[1]];
  return [dot(d, l.u), dot(d, l.v)];
};

/** The walls' faces, with pieces of one line joined where other walls meet them from behind. */
export function wallLines(level: Level): WallLine[] {
  const left = facesOf({ ...level, items: {} }).map(lineOf);
  const out: WallLine[] = [];
  while (left.length) {
    let l = left.pop() as WallLine;
    for (let i = 0; i < left.length; i++) {
      const o = left[i] as WallLine;
      if (dot(o.u, l.u) < 0.99999) continue;
      const [x, y] = onLine(l, o.at);
      if (Math.abs(y) > 0.05) continue;
      if (Math.abs(x - l.length) < 0.6) l = { ...l, length: x + o.length };
      else if (Math.abs(x + o.length) < 0.6) l = { ...l, at: o.at, length: l.length - x };
      else continue;
      left.splice(i, 1);
      i = -1;
    }
    out.push(l);
  }
  return out;
}

/** The walls that a point is in front of, or in, the nearest first. */
export function wallsNear(lines: readonly WallLine[], p: P2, reach: number) {
  return lines
    .flatMap((line) => {
      const [x, y] = onLine(line, p);
      // In the wall counts too: people point at the wall itself.
      const out = x < -1 || x > line.length + 1 || y < -reach || y > 3.5;
      return out ? [] : [{ line, x, off: Math.abs(y) }];
    })
    .sort((a, b) => a.off - b.off);
}
export const wallNear = (lines: readonly WallLine[], p: P2, reach: number) =>
  wallsNear(lines, p, reach)[0];

/** An inside corner of a room: the walls to the left and to the right of it, as one faces it. */
export interface RoomCorner {
  at: P2;
  left: WallLine;
  right: WallLine;
}
const meet = (a: P2, b: P2, reach: number) => Math.hypot(a[0] - b[0], a[1] - b[1]) < reach;
export function roomCorners(lines: readonly WallLine[]): RoomCorner[] {
  return lines.flatMap((left) => {
    const at: P2 = [left.at[0] + left.u[0] * left.length, left.at[1] + left.u[1] * left.length];
    const right = lines.find((l) => meet(l.at, at, 0.6) && dot(l.u, left.v) < -0.999);
    return right ? [{ at, left, right }] : [];
  });
}

/** The ends of a run that are in a corner of the room, with its back to the wall. */
export function cornersOf(
  corners: readonly RoomCorner[],
  r: CabinetRun,
): { left?: RoomCorner; right?: RoomCorner } {
  const [a, b] = [onRun(r, 0, r.depth), onRun(r, r.width, r.depth)];
  const u: P2 = [(b[0] - a[0]) / r.width, (b[1] - a[1]) / r.width];
  const left = corners.find((c) => meet(c.at, a, 1.5) && dot(c.right.u, u) > 0.999);
  const right = corners.find((c) => meet(c.at, b, 1.5) && dot(c.left.u, u) > 0.999);
  return { ...(left ? { left } : {}), ...(right ? { right } : {}) };
}

/** How much more than its depth a corner cabinet takes of both walls. */
export const CORNER_MORE = 12;

const CASING = 3.5;

/** The free part of a wall around a place: between corners, doors and other cabinets. */
export function freeStretch(
  level: Level,
  line: WallLine,
  kind: CabinetKind,
  x: number,
  except?: string,
): [number, number] | undefined {
  const { z, height, depth } = CABINETS[kind];
  const taken: [number, number][] = [];
  for (const o of Object.values(level.openings)) {
    const axes = openingAxes(level, o);
    // Low cabinets go under any window.
    const over = kind === "wall" || kind === "tall" || o.sill < 1;
    if (!axes || !over || o.sill >= z + height || o.sill + o.height <= z) continue;
    const ends = [-1, 1].map((k) => onLine(line, onWall(axes, o.at + (k * o.width) / 2, 0)));
    const [a, b] = ends as [P2, P2];
    if (Math.abs(a[1] - b[1]) > 0.1 || a[1] < 0 || a[1] > 12) continue;
    taken.push([Math.min(a[0], b[0]) - CASING, Math.max(a[0], b[0]) + CASING]);
  }
  for (const [id, i] of Object.entries(level.items)) {
    if (id === except || !isRun(i)) continue;
    if (i.z >= z + height || i.z + i.height <= z) {
      taken.push(...tallUnits(line, i, z).filter(() => i.z < z));
      continue;
    }
    for (const area of runAreas(i)) {
      const c = area.map((p) => onLine(line, p));
      const ys = c.map((p) => p[1]);
      if (Math.min(...ys) > -0.5 || Math.max(...ys) < -depth + 0.5) continue;
      const xs = c.map((p) => p[0]);
      taken.push([Math.min(...xs), Math.max(...xs)]);
    }
  }
  let [lo, hi] = [0, line.length];
  for (const [a, b] of taken) {
    if (x > a && x < b) return undefined;
    if (b <= x) lo = Math.max(lo, b);
    if (a >= x) hi = Math.min(hi, a);
  }
  return hi - lo > 3 ? [lo, hi] : undefined;
}

/** The appliances of a run that reach higher than it does, along a wall. */
function tallUnits(line: WallLine, r: CabinetRun, z: number): [number, number][] {
  return placedUnits(r).flatMap(({ unit, x }) => {
    const c = unit.content;
    if (c.kind !== "appliance" || r.z + (APPLIANCES[c.type].height ?? 0) <= z) return [];
    const [a, b] = [
      onLine(line, onRun(r, x, r.depth)),
      onLine(line, onRun(r, x + unit.width, r.depth)),
    ];
    if (Math.abs(a[1]) > 6 || Math.abs(b[1]) > 6) return [];
    return [[Math.min(a[0], b[0]), Math.max(a[0], b[0])]];
  });
}

/** Over a refrigerator there's a low cabinet, as deep as those beside it. */
export function overTall(level: Level, line: WallLine, x: number) {
  const { z, height } = CABINETS.wall;
  for (const r of Object.values(level.items)) {
    if (!isRun(r) || r.z > 1) continue;
    const free = tallUnits(line, r, z).find(([a, b]) => x > a && x < b);
    const top = APPLIANCES.refrigerator.height as number;
    if (free) return { free, z: top + 1, height: z + height - top - 1, depth: r.depth };
  }
  return undefined;
}

/** What the cabinet tool puts down: cabinets, or one thing among them. */
export type Choice =
  | CabinetKind
  /** Into a corner of the room. */
  | "corner:angled"
  | "corner:susan"
  | `sink:${SinkType}`
  | `appliance:${ApplianceType}`
  /** One of the user's own. */
  | `own:${string}`;
export interface Insert {
  content: CabinetUnit["content"];
  width: number;
  /** The runs it goes in; the first is the one it makes by itself. */
  kinds: readonly CabinetKind[];
  name: string;
  shape?: CustomShape;
  style?: CabinetStyle;
  /** Of a run that it makes by itself. */
  size?: { height: number; depth: number; z: number };
}
export function insertOf(c: Choice, own: readonly SavedCabinet[] = []): Insert | undefined {
  const [what, type] = c.split(":");
  if (what === "own") {
    const saved = own.find((s) => s.id === type);
    if (!saved) return undefined;
    const { name, kind, unit, height, depth, z } = saved;
    const { counter } = CABINETS[kind];
    const alike = (Object.keys(CABINETS) as CabinetKind[]).filter(
      (k) => k !== kind && counter && CABINETS[k].counter,
    );
    return { name, ...unit, kinds: [kind, ...alike], size: { height, depth, z } };
  }
  if (what === "sink") {
    const sink = type as SinkType;
    const { name, width } = SINKS[sink];
    const bath = sink === "basin" || sink === "basins";
    return {
      content: { kind: "cabinet", sink, front: SINK_FRONT },
      width,
      name,
      kinds: bath ? ["vanity", "base", "island"] : ["base", "island", "vanity"],
    };
  }
  if (what !== "appliance") return undefined;
  const t = type as ApplianceType;
  const { name, width, kinds } = APPLIANCES[t];
  return { content: { kind: "appliance", type: t }, width, name, kinds };
}

/** A run along a wall, or free, filled with cabinets. */
export function newRun(
  kind: CabinetKind,
  place: Pick<CabinetRun, "x" | "y" | "angle" | "width"> & {
    depth?: number;
    z?: number;
    height?: number;
  },
  newId: () => string,
  units: CabinetUnit[] = fillGap(place.width, [], kind, newId),
): CabinetRun {
  const { name, height, depth, z } = CABINETS[kind];
  return { type: "cabinets", name, kind, height, z, depth, ...place, units };
}

export function alongWall(line: WallLine, from: number, to: number, depth: number) {
  const m = (from + to) / 2;
  const { at, u, v } = line;
  const angle = (Math.round(((Math.atan2(u[1], u[0]) * 180) / Math.PI) * 1000) / 1000 + 360) % 360;
  return {
    x: at[0] + u[0] * m - (v[0] * depth) / 2,
    y: at[1] + u[1] * m - (v[1] * depth) / 2,
    angle,
    width: to - from,
  };
}

/** To the ends if it's near them, and else in whole steps from the nearer one. */
export function snapAlong(x: number, [lo, hi]: [number, number], reach: number): number {
  if (x - lo < reach) return lo;
  if (hi - x < reach) return hi;
  return x - lo < hi - x
    ? lo + Math.round((x - lo) / STEP) * STEP
    : hi - Math.round((hi - x) / STEP) * STEP;
}
