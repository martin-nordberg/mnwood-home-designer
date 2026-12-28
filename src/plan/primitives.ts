/**
 * The plan as a drawing (design §10.2) [VIEW-01]: a flat list of lines, fills and texts in
 * inches, made from a level's walls and rooms. Screen and paper draw the same list with
 * different styles.
 *
 * Each item's primitives are remembered. After an edit, items that look the same as before keep
 * their old objects, so only what changed is drawn again.
 */

import { levelGraph, roomAreas } from "../derive/levelGraph.ts";
import type { P2 } from "../derive/wallGraph.ts";
import { formatArea } from "../model/format.ts";
import type { Level } from "../model/types.ts";

export type PathOp =
  | readonly ["M" | "L", x: number, y: number]
  /** Along a circle to a point. `sweep` turns counter-clockwise on the plan. */
  | readonly ["A", radius: number, sweep: boolean, x: number, y: number]
  | readonly ["Z"];

/** From the back to the front. */
export const PLAN_LAYERS = ["floors", "items", "walls", "openings", "names"] as const;
export type PlanLayer = (typeof PLAN_LAYERS)[number];

export type PlanStyle = "floor" | "wall" | "interior" | "line" | "thin" | "clear" | "name" | "area";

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
  return b.kind === "text" && a.x === b.x && a.y === b.y && a.text === b.text && a.line === b.line;
}

/** A level's walls, floors and room names. `prefix` keeps the IDs of several levels apart. */
export function levelPrimitives(level: Level, prefix = ""): Prim[] {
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
    const { x, y } = room.seed;
    const text = (part: "name" | "area", words: string, line: number) =>
      out.push({
        id: `${id}:${part}`,
        layer: "names",
        style: part,
        kind: "text",
        x,
        y,
        text: words,
        line,
      });
    text("name", room.name, -0.6);
    text("area", formatArea(area.area), 0.6);
  }
  const parts = new Map<string, number>();
  for (const s of graph.segments) {
    const wall = level.walls[s.wall];
    if (!wall || s.polygon.length < 3) continue;
    const n = parts.get(s.wall) ?? 0;
    parts.set(s.wall, n + 1);
    out.push({
      id: `${prefix}wall:${s.wall}:${n}`,
      layer: "walls",
      style: wall.kind === "exterior" ? "wall" : "interior",
      kind: "path",
      d: pathData(polygonOps(s.polygon)),
    });
  }
  return out;
}
