/**
 * The room tool [WALL-01, WALL-15]: drags out a rectangle, or clicks two opposite corners. The
 * result is ordinary walls, and sides that already have a wall keep it.
 */

import { createSignal } from "solid-js";
import type { Session } from "../app/session.ts";
import { addWalls, against, type NewWall, wallEnds } from "../commands/walls.ts";
import { wallFaces } from "../derive/levelGraph.ts";
import type { P2 } from "../derive/wallGraph.ts";
import { WALL_DEFAULTS } from "../model/factory.ts";
import { formatArea } from "../model/format.ts";
import type { Level } from "../model/types.ts";
import type { Snap } from "../plan/snap.ts";
import { feet, here, lengthLabel, run, snapped, snapShapes } from "./shared.ts";
import type { Shape, Tool, ToolPointer } from "./tool.ts";
import { newWall, wallGhost } from "./wall.ts";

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
  const wallsOf = (level: Level, corners: readonly P2[]) =>
    sides(corners).map(([a, b]) => newWall(session, level, a, b));
  /** What a size leaves out on each side: nothing from outside, the walls inside [WALL-11]. */
  const insets = (level: Level, walls: NewWall[]) =>
    walls.every((w) => w.kind === "exterior")
      ? walls.map(() => 0)
      : walls.map((w) => inset(level, w));

  const add = (to: P2) => {
    const h = here(session);
    const from = start;
    begin(undefined);
    if (!h || !from) return;
    if (Math.abs(to[0] - from[0]) < 1 || Math.abs(to[1] - from[1]) < 1) return;
    run(session, addWalls, {
      ...h.at,
      walls: wallsOf(h.level, rectangle(from, to)),
      label: "Add room",
    });
  };

  return {
    id: "room",
    prompt: () =>
      first()
        ? "Click the opposite corner, or type the width and depth"
        : "Drag from corner to corner of a room, or click both. Shift: no snapping",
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
      if (s) add(s.point);
    },
    onKey(e) {
      if (e.key !== "Escape" || !start) return false;
      begin(undefined);
      return true;
    },
    onCancel() {
      begin(undefined);
      setTip(undefined);
    },
    entry: () =>
      start
        ? [
            { label: "Width", unit: "feet" },
            { label: "Depth", unit: "feet" },
          ]
        : undefined,
    onEntry([width, depth]) {
      const h = here(session);
      const from = start;
      const to = tip()?.point;
      if (!h || !from || !to) return;
      const [bottom = 0, right = 0, top = 0, left = 0] = insets(
        h.level,
        wallsOf(h.level, rectangle(from, to)),
      );
      const [sx, sy] = [to[0] < from[0] ? -1 : 1, to[1] < from[1] ? -1 : 1];
      add([
        width === undefined ? to[0] : from[0] + sx * (width + left + right),
        depth === undefined ? to[1] : from[1] + sy * (depth + bottom + top),
      ]);
    },
    shapes() {
      const [a, t, h] = [first(), tip(), here(session)];
      if (!t || !h) return [];
      if (!a || Math.abs(a[0] - t.point[0]) < 1 || Math.abs(a[1] - t.point[1]) < 1)
        return snapShapes(t);
      const corners = rectangle(a, t.point) as [P2, P2, P2, P2];
      const walls = wallsOf(h.level, corners);
      const [bottom = 0, right = 0, top = 0, left = 0] = insets(h.level, walls);
      const width = corners[1][0] - corners[0][0] - left - right;
      const depth = corners[3][1] - corners[0][1] - bottom - top;
      const out: Shape[] = walls.map(wallGhost);
      if (width > 0 && depth > 0)
        out.push(
          lengthLabel(corners[3], corners[2], feet(width)),
          lengthLabel(corners[0], corners[3], feet(depth)),
          { kind: "label", at: mid(corners[0], corners[2]), text: formatArea(width * depth) },
        );
      return [...out, ...snapShapes(t)];
    },
  };
}
