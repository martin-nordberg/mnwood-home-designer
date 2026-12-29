/**
 * The wall tool [WALL-01, WALL-03, WALL-14]: click from corner to corner, or drag a single wall.
 * Each wall is an undo step of its own. The line ends where it meets another wall, closes on
 * itself, or at Enter or Esc.
 */

import { createSignal } from "solid-js";
import type { Session } from "../app/session.ts";
import { addWalls, type NewWall, usualKind } from "../commands/walls.ts";
import { WALL_DEFAULTS } from "../data/defaults.ts";
import { inArea, levelGraph } from "../derive/levelGraph.ts";
import type { P2 } from "../derive/wallGraph.ts";
import type { Level, WallKind } from "../model/types.ts";
import { pathData, polygonOps } from "../plan/primitives.ts";
import type { Snap } from "../plan/snap.ts";
import { wallAt, wallsAround } from "./inside.ts";
import {
  angleOf,
  feet,
  here,
  lengthLabel,
  nextSide,
  run,
  segment,
  snapped,
  snapShapes,
} from "./shared.ts";
import type { Shape, Tool, ToolPointer } from "./tool.ts";

/** The kind to draw: chosen, or worked out from where it is. */
export function kindFor(session: Session, level: Level, a: P2, b: P2): WallKind {
  const { kind } = session.ui.drawing();
  return kind === "auto"
    ? usualKind(level, a, b, (p) => levelGraph(level).rooms.some((r) => inArea(p, r)))
    : kind;
}

/** Exterior walls are drawn by their outside face, others by their center [WALL-14]. */
export function newWall(session: Session, level: Level, a: P2, b: P2): NewWall {
  const kind = kindFor(session, level, a, b);
  const face =
    session.ui.drawing().line === "auto"
      ? kind === "exterior"
      : session.ui.drawing().line === "face";
  return { a, b, kind, line: face ? "right" : "center" };
}

/** The wall's body, as it will be. */
export function wallGhost(w: NewWall): Shape {
  const t = w.thickness ?? WALL_DEFAULTS[w.kind].thickness;
  const l = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
  if (!t || !l) return { kind: "path", d: segment(w.a, w.b), style: "outline" };
  const n: P2 = [-(w.b[1] - w.a[1]) / l, (w.b[0] - w.a[0]) / l];
  const [left, right] = w.line === "center" ? [t / 2, t / 2] : w.line === "right" ? [t, 0] : [0, t];
  const off = (p: P2, d: number): P2 => [p[0] + n[0] * d, p[1] + n[1] * d];
  return {
    kind: "path",
    d: pathData(polygonOps([off(w.a, -right), off(w.b, -right), off(w.b, left), off(w.a, left)])),
    style: "ghost",
  };
}

const same = (a: P2, b: P2) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01;

export function wallTool(session: Session): Tool {
  /** The corners so far; the wall being drawn starts at the last one. */
  const [corners, setCorners] = createSignal<P2[]>([], { ownedWrite: true });
  const [tip, setTip] = createSignal<Snap | undefined>(undefined, { ownedWrite: true });
  let line: P2[] = [];
  let dragging = false;
  /** Drawing by the inside: the walls so far, whose corners can still change as it goes on. */
  let drawn: NewWall[] = [];
  const start = (points: P2[]) => {
    if (points.length < 2) drawn = [];
    line = points;
    setCorners(points);
  };
  const last = () => line[line.length - 1];

  const point = (p: ToolPointer): Snap | undefined => {
    const h = here(session);
    return h && snapped(session, h.level, p, "draw", { from: last(), extra: line.slice(0, 1) });
  };
  const byInside = () => session.ui.drawing().line === "inside";
  /** All walls of the line with one more, around the space it's drawn along. */
  const around = (level: Level, points: readonly P2[], to: P2): NewWall[] => {
    const closed = points.length > 2 && same(points[0] as P2, to);
    const kind = kindFor(session, level, points.at(-1) as P2, to);
    const kinds = [...drawn.map((w) => w.kind), kind];
    return wallsAround(level, closed ? points : [...points, to], kinds, closed);
  };
  /** Draws a wall to this point. The line goes on from there, unless it has arrived. */
  const add = (to: P2, more: boolean) => {
    const [h, from] = [here(session), last()];
    if (!h || !from || same(from, to)) return;
    const inside = byInside();
    const arrives =
      (line.length > 1 && same(line[0] as P2, to)) ||
      (inside ? !!wallAt(h.level, to) : onWall(h.level, to));
    const all = inside ? around(h.level, line, to) : [];
    const now = all.at(-1) ?? newWall(session, h.level, from, to);
    const redrawn = drawn.map((was, i) => ({ was, now: all[i] as NewWall }));
    if (!run(session, addWalls, { ...h.at, walls: [now], redrawn })) return start([]);
    drawn = all;
    start(more && !arrives ? [...line, to] : []);
  };

  return {
    id: "wall",
    prompt: () => {
      const [a, t] = [corners().at(-1), tip()];
      if (!a)
        return "Click where a wall starts, or drag one. X: by its outside, center or inside. Shift: no snapping";
      if (!t) return "Click the next corner";
      return `${feet(Math.hypot(t.point[0] - a[0], t.point[1] - a[1]))} at ${angleOf(a, t.point)}°. Click the next corner or type a length. Enter: done`;
    },
    onHover: (p) => setTip(() => point(p)),
    onDown(p) {
      if (line.length) return;
      const s = point(p);
      if (s) start([s.point]);
      dragging = true; // unless it turns out to be a click
    },
    onDrag: (p) => setTip(() => point(p)),
    onUp(p, click) {
      const first = dragging;
      dragging = false;
      if (click && first) return; // that was the first corner
      const s = point(p);
      setTip(() => s);
      if (s) add(s.point, click);
      if (first) start([]);
    },
    onKey(e) {
      if (e.key === "x" || e.key === "X") {
        nextSide(session);
        start([]); // its corners were the other side's
        return true;
      }
      if (!line.length || (e.key !== "Enter" && e.key !== "Escape")) return false;
      start([]);
      return true;
    },
    busy: () => line.length > 0,
    onCancel() {
      dragging = false;
      start([]);
      setTip(undefined);
    },
    entry: () =>
      line.length
        ? [
            { label: "Length", unit: "feet" },
            { label: "Angle", unit: "degrees" },
          ]
        : undefined,
    onEntry([length, angle]) {
      const from = last();
      const to = tip()?.point ?? from;
      if (!from || !to) return;
      const a = ((angle ?? angleOf(from, to)) * Math.PI) / 180;
      const l = length ?? Math.hypot(to[0] - from[0], to[1] - from[1]);
      // Exactly along the pointer's own direction when no angle was typed.
      const d = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const u: P2 =
        angle === undefined && d > 0
          ? [(to[0] - from[0]) / d, (to[1] - from[1]) / d]
          : [cleanUnit(Math.cos(a)), cleanUnit(Math.sin(a))];
      add([from[0] + u[0] * l, from[1] + u[1] * l], !dragging);
      if (dragging) start([]);
      dragging = false;
    },
    shapes() {
      const [a, t, h] = [corners().at(-1), tip(), here(session)];
      if (!t || !h) return [];
      if (!a || same(a, t.point)) return snapShapes(t);
      return [
        wallGhost(
          byInside()
            ? (around(h.level, corners(), t.point).at(-1) as NewWall)
            : newWall(session, h.level, a, t.point),
        ),
        lengthLabel(a, t.point),
        ...snapShapes(t),
      ];
    },
  };
}

/** Cosines and sines of right angles without their float noise. */
const cleanUnit = (v: number) => (Math.abs(v) < 1e-12 ? 0 : v);

/** Is there already a wall at this point? Then a line that reaches it is done. */
function onWall(level: Level, p: P2): boolean {
  return Object.values(level.walls).some((w) => {
    const [a, b] = [level.nodes[w.a], level.nodes[w.b]];
    if (!a || !b) return false;
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    const t = ((p[0] - a.x) * (b.x - a.x) + (p[1] - a.y) * (b.y - a.y)) / l;
    const d = Math.abs((b.x - a.x) * (p[1] - a.y) - (b.y - a.y) * (p[0] - a.x)) / l;
    return d < 0.01 && t > -0.01 && t < l + 0.01;
  });
}
