/**
 * The door, window and cased opening tools [OPEN-01]: point at a wall and click. The pointer's
 * side of the wall is the side a door opens toward, and its hinges go by the nearer corner.
 */

import { createSignal } from "solid-js";
import type { Session } from "../app/session.ts";
import type { ToolId } from "../app/ui.ts";
import { addOpening } from "../commands/openings.ts";
import { styledOpening } from "../commands/styles.ts";
import { stylesOf, takesGrille, takesHead, usualStyle } from "../data/openingStyles.ts";
import { isWindow, openingKind, usualSize } from "../data/openings.ts";
import { levelGraph } from "../derive/levelGraph.ts";
import {
  clearSpan,
  onWall,
  openingOutline,
  outward,
  toWall,
  wallAxes,
} from "../derive/openings.ts";
import type { P2 } from "../derive/wallGraph.ts";
import { newId } from "../model/ids.ts";
import type { Level, Opening, OpeningType, Wall, WallId } from "../model/types.ts";
import { openingShapes } from "../plan/openingShapes.ts";
import { distanceTo } from "../plan/pick.ts";
import { pathData, polygonOps } from "../plan/primitives.ts";
import { roundTo, stepFor } from "../plan/snap.ts";
import { feet, here, run, segment } from "./shared.ts";
import { buildingHere } from "./stairs.ts";
import type { Shape, Tool, ToolPointer } from "./tool.ts";

/** The nearest wall that can hold an opening. */
export function hostAt(level: Level, p: P2, reach: number): WallId | undefined {
  let best: WallId | undefined;
  let least = reach;
  for (const s of levelGraph(level).segments) {
    if (level.walls[s.wall]?.kind === "divider") continue;
    const d = Math.min(
      distanceTo(p, s.from, s.to),
      distanceTo(p, ...s.leftFace),
      distanceTo(p, ...s.rightFace),
    );
    if (d >= least) continue;
    least = d;
    best = s.wall;
  }
  return best;
}

/** Keeps an opening clear of the corners, on the step from the nearer one, or in the middle. */
export function placeAlong(
  session: Session,
  level: Level,
  wall: WallId,
  along: number,
  width: number,
  p: ToolPointer,
): number {
  const { start, end } = clearSpan(level, wall, along);
  const middle = (start + end) / 2;
  if (end - start <= width) return middle;
  const at = Math.min(end - width / 2, Math.max(start + width / 2, along));
  if (p.shift) return at;
  if (Math.abs(at - middle) < 7 * p.perPx) return middle;
  const step = stepFor(session.store.current().settings.adjustSnap, p.fine);
  return at < middle
    ? start + width / 2 + roundTo(at - width / 2 - start, step)
    : end - width / 2 - roundTo(end - at - width / 2, step);
}

/** An opening's distances to the corners on both sides. */
export function gapShapes(level: Level, o: Opening): Shape[] {
  const wall = level.walls[o.host.wall];
  const w = wall && wallAxes(level, wall);
  if (!w) return [];
  const { start, end } = clearSpan(level, o.host.wall, o.at);
  const middle = (w.left + w.right) / 2;
  return (
    [
      [start, o.at - o.width / 2],
      [o.at + o.width / 2, end],
    ] as const
  ).flatMap(([s, e]): Shape[] => {
    if (e - s < 0.5) return [];
    const [a, b] = [onWall(w, s, middle), onWall(w, e, middle)];
    return [
      { kind: "path", d: segment(a, b), style: "measure" },
      {
        kind: "label",
        at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
        text: feet(e - s),
        angle: (Math.atan2(w.u[1], w.u[0]) * 180) / Math.PI,
      },
    ];
  });
}

const openingTool =
  (id: ToolId, type: (session: Session) => OpeningType) =>
  (session: Session): Tool => {
    const [spot, setSpot] = createSignal<Opening | undefined>(undefined, { ownedWrite: true });
    let now: Opening | undefined;
    let flipped = false;
    let last: ToolPointer | undefined;

    /** The style, grille and top chosen for what comes next, as far as it can have them. */
    const finish = (t: OpeningType, outer: boolean): Pick<Opening, "style" | "grille" | "head"> => {
      const house = buildingHere(session)?.style;
      const usual = house ? styledOpening(house, t, outer) : {};
      const { style, grille = usual.grille, head = usual.head } = session.ui.drawing();
      const styles = stylesOf(t);
      const own = style && styles && style in styles ? style : (usual.style ?? usualStyle(t));
      return {
        ...(own ? { style: own } : {}),
        ...(grille && takesGrille(t) ? { grille } : {}),
        ...(head && takesHead(t) ? { head } : {}),
      };
    };
    const make = (level: Level, wall: WallId, p: ToolPointer): Opening | undefined => {
      const w = wallAxes(level, level.walls[wall] as Wall);
      if (!w) return undefined;
      const t = type(session);
      const size = usualSize(t, (level.walls[wall] as Wall).kind);
      const [along, left] = toWall(w, p.p);
      const chosen = session.ui.drawing().width;
      let width = chosen ?? size.width;
      if (t === "cased" && chosen === undefined) {
        // It has no door to fit, so it's as wide as a short wall allows, such as at a hall's end.
        const { start, end } = clearSpan(level, wall, along);
        if (end - start >= 24) width = Math.min(width, Math.floor(end - start));
      }
      const at = placeAlong(session, level, wall, along, width, p);
      const span = clearSpan(level, wall, at);
      const nearStart = at - span.start < span.end - at;
      let swing: Opening["swing"] = left > (w.left + w.right) / 2 ? "left" : "right";
      if (isWindow(t)) {
        // Windows open outward.
        const s = levelGraph(level).segments.find(
          (x) => x.wall === wall && x.start <= at && x.end >= at,
        );
        if (s && s.leftRoom < 0 !== s.rightRoom < 0) swing = s.leftRoom < 0 ? "left" : "right";
      }
      return {
        host: { wall },
        at,
        ...size,
        width,
        type: t,
        hinge: nearStart !== flipped ? "start" : "end",
        swing,
        ...finish(t, !!outward(level, { host: { wall }, at })),
      };
    };
    const look = (p: ToolPointer | undefined) => {
      last = p;
      const h = here(session);
      const wall = p && h ? hostAt(h.level, p.p, Math.max(12, 16 * p.perPx)) : undefined;
      now = h && p && wall !== undefined ? make(h.level, wall, p) : undefined;
      setSpot(now);
    };
    const put = (o: Opening) => {
      const h = here(session);
      if (!h) return;
      const item = newId();
      if (!run(session, addOpening, { ...h.at, opening: o, id: item })) return;
      session.selection.set([{ kind: "opening", ...h.at, id: item }]);
      flipped = false;
      look(undefined);
    };
    const name = () => openingKind(type(session)).name.toLowerCase();
    return {
      id,
      prompt: () =>
        spot()
          ? `Click to place the ${name()}. X: other hinge side. Type a width, or how far from the corner`
          : `Point at a wall to place a ${name()}`,
      onHover: look,
      onDown: look,
      onDrag: look,
      onUp(p) {
        look(p);
        if (now) put(now);
      },
      onKey(e) {
        if (e.key !== "x" && e.key !== "X") return false;
        flipped = !flipped;
        look(last);
        return true;
      },
      onCancel: () => look(undefined),
      entry: () =>
        now
          ? [
              { label: "Width", unit: "inches" },
              { label: "From the corner", unit: "inches" },
            ]
          : undefined,
      onEntry([width, corner]) {
        const [h, o] = [here(session), now];
        if (width !== undefined) session.ui.setDrawing({ width });
        if (!h || !o || corner === undefined) return look(last);
        const span = clearSpan(h.level, o.host.wall, o.at);
        const wide = width ?? o.width;
        const at =
          o.at - span.start < span.end - o.at
            ? span.start + corner + wide / 2
            : span.end - corner - wide / 2;
        put({ ...o, width: wide, at });
      },
      shapes() {
        const [o, h] = [spot(), here(session)];
        if (!o || !h?.level.walls[o.host.wall]) return [];
        return [
          { kind: "path", d: pathData(polygonOps(openingOutline(h.level, o))), style: "ghost" },
          {
            kind: "path",
            d: pathData(
              openingShapes(h.level, o)
                .slice(1)
                .flatMap(([, , ops]) => ops),
            ),
            style: "outline",
          },
          ...gapShapes(h.level, o),
        ];
      },
    };
  };

export const doorTool = openingTool("door", (s) => s.ui.drawing().door);
export const windowTool = openingTool("window", (s) => s.ui.drawing().window);
export const casedTool = openingTool("opening", () => "cased");
