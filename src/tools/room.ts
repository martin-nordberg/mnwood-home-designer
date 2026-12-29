/**
 * The room tool [WALL-01, WALL-15]: drags out a rectangle, or clicks two opposite corners. A
 * regular shape goes from its middle outward instead. The result is ordinary walls, and sides
 * that already have a wall keep it.
 */

import { createSignal } from "solid-js";
import type { Session } from "../app/session.ts";
import { addWalls, against, type NewWall, wallEnds } from "../commands/walls.ts";
import { WALL_DEFAULTS } from "../data/defaults.ts";
import { wallFaces } from "../derive/levelGraph.ts";
import type { P2 } from "../derive/wallGraph.ts";
import { formatArea } from "../model/format.ts";
import type { Level } from "../model/types.ts";
import { roundTo, type Snap } from "../plan/snap.ts";
import { clearOfWalls, wallsAround } from "./inside.ts";
import { feet, here, lengthLabel, nextSide, run, snapped, snapShapes } from "./shared.ts";
import type { Shape, Tool, ToolPointer } from "./tool.ts";
import { kindFor, newWall, wallGhost } from "./wall.ts";

/** Corners counter-clockwise from the lower left. */
export function rectangle(a: P2, b: P2): P2[] {
  const [x0, x1] = [Math.min(a[0], b[0]), Math.max(a[0], b[0])];
  const [y0, y1] = [Math.min(a[1], b[1]), Math.max(a[1], b[1])];
  return [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
}

/**
 * A regular shape by the distance from its middle to its sides, counter-clockwise. One side is at
 * the bottom, unless it's turned by half a side. Its corners are never rounded: a hip roof only
 * comes to one point over an exact shape.
 */
export function regular(middle: P2, inner: number, sides: number, turned = false): P2[] {
  const r = inner / Math.cos(Math.PI / sides);
  return Array.from({ length: sides }, (_, i): P2 => {
    const a = -Math.PI / 2 + ((2 * i - 1 + (turned ? 1 : 0)) * Math.PI) / sides;
    return [middle[0] + r * Math.cos(a), middle[1] + r * Math.sin(a)];
  });
}

const mid = (a: P2, b: P2): P2 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

const sides = (corners: readonly P2[]) =>
  corners.map((c, i): [P2, P2] => [c, corners[(i + 1) % corners.length] as P2]);

/** How far the room's inner face lies inside a side: of the wall there already, or the new one. */
function inset(level: Level, wall: NewWall): number {
  const m = mid(wall.a, wall.b);
  for (const w of Object.values(level.walls)) {
    const [a, b] = wallEnds(level, w);
    const at = against(m, a, b);
    if (Math.abs(at.left) > 0.01 || at.along < 0 || at.along > at.length) continue;
    const { u } = against(wall.b, wall.a, wall.b);
    const along = u[0] * at.u[0] + u[1] * at.u[1];
    if (Math.abs(along) < 0.999 || w.kind === "divider") continue;
    const faces = wallFaces(w);
    return along > 0 ? faces.left : faces.right;
  }
  const t = WALL_DEFAULTS[wall.kind].thickness;
  return wall.line === "center" ? t / 2 : t;
}

export function roomTool(session: Session): Tool {
  const [first, setFirst] = createSignal<P2 | undefined>(undefined, { ownedWrite: true });
  const [tip, setTip] = createSignal<Snap | undefined>(undefined, { ownedWrite: true });
  let start: P2 | undefined;
  let fresh = false;
  const begin = (p: P2 | undefined) => {
    start = p;
    setFirst(() => p);
  };

  const point = (p: ToolPointer): Snap | undefined => {
    const h = here(session);
    return h && snapped(session, h.level, p, "draw");
  };
  const byInside = () => session.ui.drawing().line === "inside";
  /** Around the corners, which are the outside, the middle or the inside of the walls. */
  const wallsOf = (level: Level, corners: readonly P2[]) =>
    byInside()
      ? wallsAround(
          level,
          corners,
          sides(corners).map(([a, b]) => kindFor(session, level, a, b)),
          true,
        )
      : sides(corners).map(([a, b]) => newWall(session, level, a, b));
  /** What a size leaves out on each side: nothing from outside, the walls inside [WALL-11]. */
  const insets = (level: Level, walls: NewWall[]) =>
    byInside() || walls.every((w) => w.kind === "exterior")
      ? walls.map(() => 0)
      : walls.map((w) => inset(level, w));

  const isRegular = () => session.ui.drawing().sides !== 4;
  /** The width between opposite sides that the pointer gives, on the step. */
  const widthTo = (from: P2, s: Snap) => {
    const across = 2 * Math.hypot(s.point[0] - from[0], s.point[1] - from[1]);
    return s.kind === "free" ? across : roundTo(across, session.store.current().settings.drawSnap);
  };
  /** The walls of a regular shape, whose width is measured like any other room's [WALL-11]. */
  const shapeWalls = (level: Level, middle: P2, width: number) => {
    const { sides: n, turned } = session.ui.drawing();
    const outside = wallsOf(level, regular(middle, width / 2, n, turned));
    if (byInside() || outside.every((w) => w.kind === "exterior")) return outside;
    const inside = width / 2 + inset(level, outside[0] as NewWall);
    return wallsOf(level, regular(middle, inside, n, turned));
  };
  const addShape = (width: number) => {
    const h = here(session);
    const from = start;
    begin(undefined);
    if (!h || !from || width < 12) return;
    run(session, addWalls, { ...h.at, walls: shapeWalls(h.level, from, width), label: "Add room" });
  };
  /** Opposite corners, clear of the walls beside them when they're inside corners. */
  const corners = (level: Level, from: P2, to: P2): [P2, P2] =>
    byInside() ? clearOfWalls(level, from, to) : [from, to];
  const add = (from: P2, to: P2) => {
    const h = here(session);
    begin(undefined);
    if (!h) return;
    if (Math.abs(to[0] - from[0]) < 1 || Math.abs(to[1] - from[1]) < 1) return;
    run(session, addWalls, {
      ...h.at,
      walls: wallsOf(h.level, rectangle(from, to)),
      label: "Add room",
    });
  };

  return {
    id: "room",
    prompt: () => {
      if (isRegular())
        return first()
          ? "Click to set the width, or type it. X: turn by half a side"
          : "Drag from the middle of the room outward, or click the middle. X: turn by half a side";
      return first()
        ? "Click the opposite corner, or type the width and depth"
        : "Drag from corner to corner of a room, or click both. X: outside, center or inside corners. Shift: no snapping";
    },
    onHover: (p) => setTip(() => point(p)),
    onDown(p) {
      fresh = !start;
      if (fresh) begin(point(p)?.point);
    },
    onDrag: (p) => setTip(() => point(p)),
    onUp(p, click) {
      const s = point(p);
      setTip(() => s);
      if (click && fresh) return; // the first of two clicks
      if (s && isRegular() && start) addShape(widthTo(start, s));
      else {
        const h = here(session);
        if (h && s && start) add(...corners(h.level, start, s.point));
      }
    },
    onKey(e) {
      if ((e.key === "x" || e.key === "X") && isRegular()) {
        session.ui.setDrawing({ turned: !session.ui.drawing().turned });
        return true;
      }
      if (e.key === "x" || e.key === "X") {
        nextSide(session);
        begin(undefined); // its corner was one of the other side's
        return true;
      }
      if (e.key !== "Escape" || !start) return false;
      begin(undefined);
      return true;
    },
    busy: () => !!start,
    onCancel() {
      begin(undefined);
      setTip(undefined);
    },
    entry: () =>
      start && isRegular()
        ? [{ label: "Width", unit: "feet" }]
        : start
          ? [
              { label: "Width", unit: "feet" },
              { label: "Depth", unit: "feet" },
            ]
          : undefined,
    onEntry([width, depth]) {
      if (isRegular()) {
        if (width !== undefined) addShape(width);
        return;
      }
      const h = here(session);
      const end = tip()?.point;
      if (!h || !start || !end) return;
      const [from, to] = corners(h.level, start, end);
      const [bottom = 0, right = 0, top = 0, left = 0] = insets(
        h.level,
        wallsOf(h.level, rectangle(from, to)),
      );
      const [sx, sy] = [to[0] < from[0] ? -1 : 1, to[1] < from[1] ? -1 : 1];
      add(from, [
        width === undefined ? to[0] : from[0] + sx * (width + left + right),
        depth === undefined ? to[1] : from[1] + sy * (depth + bottom + top),
      ]);
    },
    shapes() {
      const [a, t, h] = [first(), tip(), here(session)];
      if (!t || !h) return [];
      if (isRegular()) {
        const width = a ? widthTo(a, t) : 0;
        if (!a || width < 12) return snapShapes(t);
        return [
          ...shapeWalls(h.level, a, width).map(wallGhost),
          { kind: "label", at: a, text: feet(width) },
          ...snapShapes(t),
        ];
      }
      if (!a || Math.abs(a[0] - t.point[0]) < 1 || Math.abs(a[1] - t.point[1]) < 1)
        return snapShapes(t);
      const box = rectangle(...corners(h.level, a, t.point)) as [P2, P2, P2, P2];
      const walls = wallsOf(h.level, box);
      const [bottom = 0, right = 0, top = 0, left = 0] = insets(h.level, walls);
      const width = box[1][0] - box[0][0] - left - right;
      const depth = box[3][1] - box[0][1] - bottom - top;
      const out: Shape[] = walls.map(wallGhost);
      if (width > 0 && depth > 0)
        out.push(
          lengthLabel(box[3], box[2], feet(width)),
          lengthLabel(box[0], box[3], feet(depth)),
          { kind: "label", at: mid(box[0], box[2]), text: formatArea(width * depth) },
        );
      return [...out, ...snapShapes(t)];
    },
  };
}
