/** Sliding, resizing and flipping a door or window with the select tool [OPEN-01, OPEN-02]. */

import type { Session } from "../app/session.ts";
import { flipOpening, updateOpening } from "../commands/openings.ts";
import type { At } from "../commands/walls.ts";
import { BAY, openingKind } from "../data/openings.ts";
import { bayPlace, bayShape } from "../derive/bay.ts";
import { clearSpan, onWall, openingAxes, toWall, wallAxes } from "../derive/openings.ts";
import type { P2 } from "../derive/wallGraph.ts";
import type { Level, Opening, OpeningId, OpeningType, Wall } from "../model/types.ts";
import { roundTo, stepFor } from "../plan/snap.ts";
import { hostAt, placeAlong } from "./opening.ts";
import { run } from "./shared.ts";
import type { Shape, ToolPointer } from "./tool.ts";

type Handle = Extract<Shape, { kind: "handle" }>;

/** What can be turned round on each type. */
export const FLIPS: Record<OpeningType, readonly ("hinge" | "swing")[]> = {
  hinged: ["hinge", "swing"],
  double: ["swing"],
  pocket: ["hinge"],
  bifold: ["hinge", "swing"],
  slidingGlass: ["hinge"],
  garage: ["swing"],
  casement: ["hinge", "swing"],
  doubleHung: [],
  fixed: [],
  slider: ["hinge"],
  bay: ["swing"],
  cased: [],
};

/** Shown on the one opening that's selected: its two jambs, and what flips. */
export function openingHandles(level: Level, o: Opening): Handle[] {
  const w = openingAxes(level, o);
  if (!w) return [];
  const middle = (w.left + w.right) / 2;
  const out: Handle[] = [-1, 1].map((k) => ({
    kind: "handle",
    at: onWall(w, o.at + (k * o.width) / 2, middle),
    offset: [0, 0],
    icon: "size",
  }));
  const flips = FLIPS[o.type];
  // On the side it doesn't open toward, where there's nothing drawn.
  const side = o.swing === "left" ? w.right : w.left;
  const k = o.swing === "left" ? -1 : 1;
  flips.forEach((icon, i) => {
    const along = (i - (flips.length - 1) / 2) * 28;
    out.push({
      kind: "handle",
      at: onWall(w, o.at, side),
      offset: [w.u[0] * along - w.u[1] * 18 * k, w.u[1] * along + w.u[0] * 18 * k],
      icon,
    });
  });
  // The front of a bay.
  if (o.type === "bay") {
    const t = w.left - w.right;
    const y = bayShape(o, t).outer[1][1];
    out.push({ kind: "handle", at: bayPlace(w, o)([0, y]), offset: [0, 0], icon: "size" });
  }
  return out;
}

/** The handle under the pointer: its place in the list. */
export function handleAt(handles: readonly Handle[], p: ToolPointer): number {
  const reach = (p.type === "pen" ? 14 : 11) * p.perPx;
  return handles.findIndex(({ at, offset }) => {
    const [x, y] = [at[0] + offset[0] * p.perPx, at[1] + offset[1] * p.perPx];
    return Math.hypot(p.p[0] - x, p.p[1] - y) <= reach;
  });
}

/** Something being dragged. */
export interface Moving {
  move(p: ToolPointer): void;
}

const named = (o: Opening) => openingKind(o.type).name.toLowerCase();

/** Slides it along its wall, or over to another one. */
export function slideOpening(
  session: Session,
  at: At,
  base: Level,
  id: OpeningId,
  from: P2,
): Moving | undefined {
  const o = base.openings[id];
  const w = o && openingAxes(base, o);
  if (!o || !w) return undefined;
  const grab = toWall(w, from)[0] - o.at;
  return {
    move(p) {
      const wall = hostAt(base, p.p, Math.max(12, 16 * p.perPx)) ?? o.host.wall;
      const host = wallAxes(base, base.walls[wall] as Wall);
      if (!host) return;
      const along = toWall(host, p.p)[0] - (wall === o.host.wall ? grab : 0);
      const to = placeAlong(session, base, wall, along, o.width, p);
      session.store.preview(updateOpening, {
        ...at,
        ids: [id],
        change: { wall, at: to },
        label: `Move ${named(o)}`,
      });
    },
  };
}

/** Moves one jamb; the other stays. */
export function resizeOpening(
  session: Session,
  at: At,
  base: Level,
  id: OpeningId,
  k: -1 | 1,
): Moving | undefined {
  const o = base.openings[id];
  const w = o && openingAxes(base, o);
  if (!o || !w) return undefined;
  const fixed = o.at - (k * o.width) / 2;
  const span = clearSpan(base, o.host.wall, o.at);
  return {
    move(p) {
      const to = Math.min(span.end, Math.max(span.start, toWall(w, p.p)[0]));
      const step = stepFor(session.store.current().settings.adjustSnap, p.fine);
      const raw = (to - fixed) * k;
      const width = Math.max(6, p.shift ? raw : roundTo(raw, step));
      session.store.preview(updateOpening, {
        ...at,
        ids: [id],
        change: { width, at: fixed + (k * width) / 2 },
        label: `Resize ${named(o)}`,
      });
    },
  };
}

/** Drags the front of a bay window in or out [OPEN-08]. */
export function deepenBay(
  session: Session,
  at: At,
  base: Level,
  id: OpeningId,
): Moving | undefined {
  const o = base.openings[id];
  const w = o && openingAxes(base, o);
  if (!o || !w) return undefined;
  return {
    move(p) {
      const left = toWall(w, p.p)[1];
      const raw = o.swing === "left" ? left - w.left : w.right - left;
      const step = stepFor(session.store.current().settings.adjustSnap, p.fine);
      const depth = Math.min(72, Math.max(8, p.shift ? raw : roundTo(raw, step)));
      session.store.preview(updateOpening, {
        ...at,
        ids: [id],
        change: { bay: { ...(o.bay ?? BAY), depth } },
        label: "Change depth",
      });
    },
  };
}

export const flip = (session: Session, at: At, id: OpeningId, what: "hinge" | "swing") =>
  run(session, flipOpening, { ...at, ids: [id], what });
