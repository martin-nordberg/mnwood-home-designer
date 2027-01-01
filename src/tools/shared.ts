/** What the plan's tools have in common. */

import type { Session } from "../app/session.ts";
import { underlayLevel } from "../app/underlay.ts";
import type { Command } from "../commands/command.ts";
import type { At } from "../commands/walls.ts";
import { type Dim, levelDims } from "../derive/dimensions.ts";
import { type Headroom, headroom } from "../derive/headroom.ts";
import { platformsOn } from "../derive/platforms.ts";
import { chimneysOn, roofsAt } from "../derive/roofs.ts";
import { levelStairs } from "../derive/stairs.ts";
import type { P2 } from "../derive/wallGraph.ts";
import { formatAbout } from "../model/format.ts";
import type { Level } from "../model/types.ts";
import { pathData } from "../plan/primitives.ts";
import { freePoint, type Snap, type SnapInput, snapPoint, stepFor } from "../plan/snap.ts";
import type { Shape, ToolPointer } from "./tool.ts";

/** How far snapping reaches, in CSS px. Pens get more. */
const REACH = { pen: 12, other: 9 };

/** The level being edited, for commands and reading. */
export function here(session: Session): { at: At; level: Level } | undefined {
  // The store's own copy: signals lag behind by a microtask.
  const { buildingId, levelId } = session.place();
  const { store } = session;
  const level =
    buildingId && levelId
      ? store.current().variants[store.currentVariant()]?.buildings[buildingId]?.levels[levelId]
      : undefined;
  return level && { at: { building: buildingId as string, level: levelId as string }, level };
}

export function run<A>(session: Session, command: Command<A>, args: A): boolean {
  const r = session.store.dispatch(command, args);
  if (!r.ok) session.ui.notify(r.error, "error");
  return r.ok;
}

/** Snaps the pointer, unless Shift is held [WALL-06]. */
export function snapped(
  session: Session,
  level: Level,
  p: ToolPointer,
  use: "draw" | "adjust",
  more: Partial<SnapInput> = {},
): Snap {
  if (p.shift) return freePoint(p.p);
  const faces = use === "draw" && session.ui.drawing().line === "inside";
  const { drawSnap, adjustSnap } = session.store.current().settings;
  // Corners of the level that shows underneath count too: most walls stand over others.
  const under = underlayLevel(session.place(), session.ui.underlay());
  const below = Object.values(under?.nodes ?? {}).map((n): P2 => [n.x, n.y]);
  return snapPoint({
    raw: p.p,
    level,
    tolerance: (p.type === "pen" ? REACH.pen : REACH.other) * p.perPx,
    faces,
    step: stepFor(use === "draw" ? drawSnap : adjustSnap, p.fine),
    ...more,
    extra: [...(more.extra ?? []), ...below],
  });
}

/** X: draw by another side of the walls [WALL-14]. */
export function nextSide(session: Session): void {
  const { line, kind } = session.ui.drawing();
  // "auto" is the outside of exterior walls, and the center of others.
  const order =
    kind === "auto" || kind === "exterior"
      ? (["auto", "center", "inside"] as const)
      : (["auto", "inside", "face"] as const);
  const now = (order as readonly string[]).indexOf(line);
  session.ui.setDrawing({ line: order[(Math.max(0, now) + 1) % order.length] });
}

export const segment = (a: P2, b: P2) =>
  pathData([
    ["M", a[0], a[1]],
    ["L", b[0], b[1]],
  ]);

export const snapShapes = (s: Snap | undefined): Shape[] =>
  s
    ? [
        ...s.guides.map((g): Shape => ({ kind: "path", d: segment(g.from, g.to), style: "guide" })),
        { kind: "mark", at: s.point, snap: s.kind },
      ]
    : [];

export const feet = (v: number) => formatAbout(v);

/** The length of a line, written beside its middle. */
export function lengthLabel(
  a: P2,
  b: P2,
  text = feet(Math.hypot(b[0] - a[0], b[1] - a[1])),
): Shape {
  return {
    kind: "label",
    at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
    text,
    angle: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI,
  };
}

/** Counter-clockwise from the right, 0 to 360. */
export const angleOf = (a: P2, b: P2) => {
  const d = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  return (Math.round((d + 360) * 10) % 3600) / 10;
};

/** The stairs that show on the level being edited. */
export function stairsHere(session: Session) {
  const { buildingId, levelId } = session.place();
  const { store } = session;
  const b = store.current().variants[store.currentVariant()]?.buildings[buildingId as string];
  return b && levelId ? levelStairs(b, levelId) : { stairs: [], wells: [] };
}

/** The roofs on the level being edited, and the one that's selected, or has an edge that is. */
export function roofsHere(session: Session) {
  const { buildingId, levelId } = session.place();
  const { store, selection } = session;
  const b = store.current().variants[store.currentVariant()]?.buildings[buildingId as string];
  const one = selection.one();
  const mine = one && "building" in one && one.building === buildingId ? one : undefined;
  const roof =
    mine?.kind === "roof" || mine?.kind === "roofEdge"
      ? mine.id.split("/")[0]
      : mine?.kind === "dormer"
        ? b?.dormers[mine.id]?.roof
        : undefined;
  return {
    roofs: b && levelId ? roofsAt(b, levelId) : [],
    chimneys: b && levelId ? chimneysOn(b, levelId) : [],
    platforms: b && levelId ? platformsOn(b, levelId) : [],
    ...(roof ? { roof } : {}),
  };
}

export function headroomHere(session: Session): { headroom?: Headroom } {
  const { buildingId, levelId } = session.place();
  const { store } = session;
  const b = store.current().variants[store.currentVariant()]?.buildings[buildingId as string];
  const found = b && levelId ? headroom(b, levelId) : undefined;
  return found ? { headroom: found } : {};
}

/** What picking needs to know about the texts on screen. */
export const pickOptions = (session: Session, level: Level, perPx: number) => ({
  dims: visibleDims(session, level),
  text: session.store.current().settings.dimTextSize * perPx,
  manual: session.ui.dimensionsVisible(),
  ...stairsHere(session),
  ...roofsHere(session),
  roofFirst: session.ui.tool() === "roof",
});

/** The dimensions on screen. */
export const visibleDims = (session: Session, level: Level): readonly Dim[] =>
  session.ui.dimensionsVisible() ? levelDims(level, session.store.current().settings.fullDims) : [];
