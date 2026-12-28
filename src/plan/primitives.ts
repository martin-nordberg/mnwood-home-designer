/**
 * The plan as a drawing (design §10.2) [VIEW-01]: a flat list of lines, fills and texts in
 * inches, made from a level's walls and rooms. Screen and paper draw the same list with
 * different styles.
 *
 * Each item's primitives are remembered. After an edit, items that look the same as before keep
 * their old objects, so only what changed is drawn again.
 */

import { type Dim, levelDims } from "../derive/dimensions.ts";
import { itemCorners } from "../derive/items.ts";
import { levelGraph, roomAreas } from "../derive/levelGraph.ts";
import type { P2, Segment } from "../derive/wallGraph.ts";
import { formatAbout } from "../model/format.ts";
import type { ItemColor, Level, WallKind } from "../model/types.ts";
import { readableAngle } from "../render/projection.ts";
import { dimLines, dimMiddle, itemLabel, manualLine, roomLabel } from "./labels.ts";
import { openingShapes } from "./openingShapes.ts";

export type PathOp =
  | readonly ["M" | "L", x: number, y: number]
  /** Along a circle to a point. `sweep` turns counter-clockwise on the plan. */
  | readonly ["A", radius: number, sweep: boolean, x: number, y: number]
  | readonly ["Z"];

/** From the back to the front. */
export const PLAN_LAYERS = ["floors", "items", "walls", "openings", "dims", "names"] as const;
export type PlanLayer = (typeof PLAN_LAYERS)[number];

export type PlanStyle =
  | "floor"
  | "wall"
  | "interior"
  /** Something lower than a wall, or see-through: only its outline. */
  | "low"
  | "line"
  | "thin"
  /** A line with nothing standing there. */
  | "dashed"
  | "clear"
  | "name"
  | "size"
  | "area"
  | "dim"
  | "note"
  | "item"
  | `item-${ItemColor}`;

export type Prim = {
  /** Unique in the drawing: the item's own ID, and a part name if it has several. */
  readonly id: string;
  readonly layer: PlanLayer;
  readonly style: PlanStyle;
} & (
  | { readonly kind: "path"; readonly d: string }
  | {
      readonly kind: "text";
      readonly x: number;
      readonly y: number;
      readonly text: string;
      /** Lines above or below the point. */
      readonly line?: number;
      /** Of the usual text size. */
      readonly scale?: number;
      /** Degrees counter-clockwise. */
      readonly angle?: number;
    }
);

const round = (v: number) => Math.round(v * 1000) / 1000;

/** SVG path data. Its Y runs down the page, so it's the plan's turned over. */
export function pathData(ops: readonly PathOp[]): string {
  return ops
    .map((op) => {
      if (op[0] === "Z") return "Z";
      if (op[0] === "A")
        return `A${op[1]} ${op[1]} 0 0 ${op[2] ? 0 : 1} ${round(op[3])} ${round(-op[4])}`;
      return `${op[0]}${round(op[1])} ${round(-op[2])}`;
    })
    .join("");
}

export const polygonOps = (points: readonly P2[]): PathOp[] => [
  ...points.map(([x, y], i): PathOp => [i ? "L" : "M", x, y]),
  ["Z"],
];

/** Keeps primitives that didn't change, by ID. One for each drawing. */
export function createKeeper() {
  let before = new Map<string, Prim>();
  return (next: readonly Prim[]): Prim[] => {
    const now = new Map<string, Prim>();
    const out = next.map((p) => {
      const old = before.get(p.id);
      const kept = old && samePrim(old, p) ? old : p;
      now.set(p.id, kept);
      return kept;
    });
    before = now;
    return out;
  };
}

function samePrim(a: Prim, b: Prim): boolean {
  if (a.style !== b.style || a.layer !== b.layer) return false;
  if (a.kind === "path") return b.kind === "path" && a.d === b.d;
  return (
    b.kind === "text" &&
    a.x === b.x &&
    a.y === b.y &&
    a.text === b.text &&
    a.line === b.line &&
    a.scale === b.scale &&
    a.angle === b.angle
  );
}

export interface PlanOptions {
  /** Keeps the IDs of several levels apart. */
  prefix?: string;
  /** The text size in inches of the building, to see what fits. */
  text?: number;
  /** Dimensions, and the sizes in room labels. */
  dims?: boolean;
  /** Also the strings to each opening and partition [DIM-06]. */
  full?: boolean;
}

/** A level's floors, walls, openings, dimensions and room labels. */
export function levelPrimitives(level: Level, options: PlanOptions = {}): Prim[] {
  const { prefix = "", text = 13, dims = true, full = false } = options;
  const graph = levelGraph(level);
  const out: Prim[] = [];
  const ids = new Map([...roomAreas(level)].map(([id, a]) => [a, id]));
  for (const [i, area] of graph.rooms.entries()) {
    const known = ids.get(area);
    const room = known === undefined ? undefined : level.rooms[known];
    const id = `${prefix}room:${known ?? `#${i}`}`;
    const rings = [area.polygon, ...area.holes];
    out.push({
      id,
      layer: "floors",
      style: "floor",
      kind: "path",
      d: pathData(rings.flatMap(polygonOps)),
    });
    if (!room) continue;
    const label = roomLabel(graph, room, area, text, dims, level.dims.changes[`room:${known}`]);
    if (!label) continue;
    const { at, lines, scale, upright, leader } = label;
    if (leader)
      out.push({
        id: `${id}:leader`,
        layer: "dims",
        style: "thin",
        kind: "path",
        d: pathData([
          ["M", ...leader[0]],
          ["L", ...leader[1]],
        ]),
      });
    lines.forEach(([part, words], n) => {
      out.push({
        id: `${id}:${part}`,
        layer: "names",
        style: part,
        kind: "text",
        x: at[0],
        y: at[1],
        text: words,
        line: (n - (lines.length - 1) / 2) * 1.2,
        scale,
        ...(upright ? { angle: 90 } : {}),
      });
    });
  }
  for (const [key, i] of Object.entries(level.items)) {
    const id = `${prefix}item:${key}`;
    const d = pathData(polygonOps(itemCorners(i)));
    out.push({ id, layer: "items", style: `item-${i.color}`, kind: "path", d });
    const label = itemLabel(i, text, dims);
    const angle = label ? -readableAngle(-label.angle) : 0;
    label?.lines.forEach((words, n) => {
      out.push({
        id: `${id}:${n}`,
        layer: "items",
        style: "item",
        kind: "text",
        x: i.x,
        y: i.y,
        text: words,
        line: (n - (label.lines.length - 1) / 2) * 1.2,
        scale: label.scale,
        ...(angle ? { angle } : {}),
      });
    });
  }
  const parts = new Map<string, number>();
  for (const s of graph.segments) {
    const wall = level.walls[s.wall];
    if (!wall) continue;
    const n = parts.get(s.wall) ?? 0;
    parts.set(s.wall, n + 1);
    for (const [part, style, ops] of segmentShapes(wall.kind, s))
      out.push({
        id: `${prefix}wall:${s.wall}:${n}${part}`,
        // A divider passes under the walls it ends at.
        layer: style === "dashed" ? "items" : "walls",
        style,
        kind: "path",
        d: pathData(ops),
      });
  }
  for (const [id, o] of Object.entries(level.openings))
    for (const [part, style, ops] of openingShapes(level, o))
      out.push({
        id: `${prefix}opening:${id}${part}`,
        layer: "openings",
        style,
        kind: "path",
        d: pathData(ops),
      });
  if (dims) {
    for (const d of levelDims(level, full)) out.push(...dimPrimitives(d, d.key, text / 13, prefix));
    for (const [id, d] of Object.entries(level.dims.manual))
      out.push(...dimPrimitives(manualLine(d), `manual:${id}`, text / 13, prefix));
  }
  for (const [id, n] of Object.entries(level.notes)) {
    const lines = n.text.split("\n");
    lines.forEach((words, i) => {
      out.push({
        id: `${prefix}note:${id}:${i}`,
        layer: "names",
        style: "note",
        kind: "text",
        x: n.x,
        y: n.y,
        text: words,
        line: (i - (lines.length - 1) / 2) * 1.25,
      });
    });
  }
  return out;
}

function dimPrimitives(
  d: Pick<Dim, "a" | "b" | "from" | "value">,
  key: string,
  unit: number,
  prefix: string,
): Prim[] {
  const { line, ext } = dimLines(d, unit);
  const path = (list: [P2, P2][]) =>
    pathData(
      list.flatMap(([a, b]): PathOp[] => [
        ["M", ...a],
        ["L", ...b],
      ]),
    );
  const id = `${prefix}dim:${key}`;
  const [x, y] = dimMiddle(d);
  const angle = -readableAngle((-Math.atan2(d.b[1] - d.a[1], d.b[0] - d.a[0]) * 180) / Math.PI);
  return [
    { id: `${id}:ext`, layer: "dims", style: "thin", kind: "path", d: path(ext) },
    { id, layer: "dims", style: "line", kind: "path", d: path(line) },
    {
      id: `${id}:text`,
      layer: "dims",
      style: "dim",
      kind: "text",
      x,
      y,
      text: formatAbout(d.value),
      line: -0.75,
      ...(angle ? { angle } : {}),
    },
  ];
}

/** Glazed walls have a post at least this often (inches). */
export const POST_SPACING = 48;
export const POST_WIDTH = 3.5;

/** Distances along a glazed stretch to the middles of its posts, its ends included. */
export function postsAlong(length: number): number[] {
  if (length < POST_WIDTH * 2) return [length / 2];
  const bays = Math.max(1, Math.ceil((length - POST_WIDTH) / POST_SPACING));
  return Array.from(
    { length: bays + 1 },
    (_, i) => POST_WIDTH / 2 + (i * (length - POST_WIDTH)) / bays,
  );
}

/** How each kind of wall is drawn [WALL-07, WALL-08, WALL-12]. */
function segmentShapes(
  kind: WallKind,
  s: Segment,
): [part: string, style: PlanStyle, ops: PathOp[]][] {
  const line = (a: P2, b: P2): PathOp[] => [
    ["M", a[0], a[1]],
    ["L", b[0], b[1]],
  ];
  if (kind === "divider") return [["", "dashed", line(s.from, s.to)]];
  if (s.polygon.length < 3) return [];
  const body = polygonOps(s.polygon);
  if (kind === "exterior") return [["", "wall", body]];
  if (kind === "interior") return [["", "interior", body]];
  /** A place on the wall: along it from the start of its left face, and across to the right. */
  const [l0, l1] = s.leftFace;
  const length = Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]);
  const u: P2 = [(s.to[0] - s.from[0]) / length, (s.to[1] - s.from[1]) / length];
  const [r0] = s.rightFace;
  const wide = Math.abs((r0[0] - l0[0]) * u[1] - (r0[1] - l0[1]) * u[0]);
  const reach = (p: P2) => (p[0] - s.from[0]) * u[0] + (p[1] - s.from[1]) * u[1];
  // Between the faces' ends, whichever is shorter at a miter.
  const start = Math.max(reach(l0), reach(r0));
  const end = Math.min(reach(l1), reach(s.rightFace[1]));
  const off = (l0[0] - s.from[0]) * -u[1] + (l0[1] - s.from[1]) * u[0];
  const at = (t: number, across: number): P2 => [
    s.from[0] + u[0] * t - u[1] * (off - across),
    s.from[1] + u[1] * t + u[0] * (off - across),
  ];
  const along = (k: number) => line(at(start, wide * k), at(end, wide * k));
  const out: ReturnType<typeof segmentShapes> = [["", "low", body]];
  if (kind === "railing") out.push([":rail", "thin", along(0.5)]);
  if (kind === "glazed" && end > start) {
    out.push([":glass", "thin", [...along(0.4), ...along(0.6)]]);
    const posts = postsAlong(end - start).flatMap((t) => {
      const [a, b] = [start + t - POST_WIDTH / 2, start + t + POST_WIDTH / 2];
      return polygonOps([at(a, wide), at(b, wide), at(b, 0), at(a, 0)]);
    });
    out.push([":posts", "wall", posts]);
  }
  return out;
}
