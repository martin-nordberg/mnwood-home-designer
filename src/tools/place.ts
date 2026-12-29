/**
 * Puts down what was pasted or duplicated [FILE-05, FILE-10]. A ghost follows the pointer and
 * lines up with what's there. It can be mirrored and turned before it lands.
 */

import { createSignal } from "solid-js";
import type { SelItem } from "../app/selection.ts";
import type { Session } from "../app/session.ts";
import { type Clip, clipBounds, type Placing, pasteClip, placeClip } from "../commands/clip.ts";
import { itemCorners } from "../derive/items.ts";
import { onWall, toWall, wallAxes } from "../derive/openings.ts";
import type { P2 } from "../derive/wallGraph.ts";
import type { Level, Opening, Wall } from "../model/types.ts";
import { pathData, polygonOps } from "../plan/primitives.ts";
import { roundTo } from "../plan/snap.ts";
import { hostAt, placeAlong } from "./opening.ts";
import { here, run, segment } from "./shared.ts";
import type { Shape, Tool, ToolPointer } from "./tool.ts";
import { wallGhost } from "./wall.ts";

export function placeTool(session: Session): Tool {
  const held = session.clipboard.held();
  const [ghost, setGhost] = createSignal<Clip | undefined>(undefined, { ownedWrite: true });
  let mirror = held?.mirror ?? false;
  let turns = 0;
  /** Where the copy is taken hold of. */
  let grab: P2 | undefined;
  let last: ToolPointer | undefined;
  let now: Clip | undefined;

  const look = (p: ToolPointer) => {
    last = p;
    const h = here(session);
    if (!held || !h) return;
    const { min, max } = clipBounds(held.clip);
    if (!grab) {
      // Beside the original it's moved from where the pointer is; elsewhere it comes to it.
      const reach = 120;
      const near =
        p.p[0] > min[0] - reach &&
        p.p[0] < max[0] + reach &&
        p.p[1] > min[1] - reach &&
        p.p[1] < max[1] + reach;
      grab = near ? p.p : [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2];
    }
    now = settleAt(h.level, held.clip, p, {
      dx: p.p[0] - grab[0],
      dy: p.p[1] - grab[1],
      mirror,
      turns,
    });
    setGhost(() => now);
  };

  /** Lines its corners up with others, or puts it on the grid. */
  const settleAt = (level: Level, clip: Clip, p: ToolPointer, to: Placing): Clip => {
    if (!clip.walls.length && clip.openings.length === 1) return intoWall(level, clip, p);
    if (p.shift) return placeClip(clip, to);
    const step = session.store.current().settings.drawSnap;
    const raw = placeClip(clip, to);
    const points = raw.walls.flatMap((w) => [w.a, w.b]);
    const nodes = Object.values(level.nodes);
    const reach = 9 * p.perPx;
    const by = (k: 0 | 1, full: number) => {
      let best: number | undefined;
      for (const q of points)
        for (const n of nodes) {
          const d = (k ? n.y : n.x) - q[k];
          if (Math.abs(d) <= Math.abs(best ?? reach)) best = d;
        }
      return best === undefined ? roundTo(full, step) : full + best;
    };
    return placeClip(clip, { ...to, dx: by(0, to.dx), dy: by(1, to.dy) });
  };

  /** A door or window by itself goes into the nearest wall. */
  const intoWall = (level: Level, clip: Clip, p: ToolPointer): Clip => {
    const [o] = clip.openings;
    const wall = hostAt(level, p.p, Math.max(12, 16 * p.perPx));
    const axes = wall === undefined ? undefined : wallAxes(level, level.walls[wall] as Wall);
    if (!o || wall === undefined || !axes) return { ...clip, openings: [] };
    const [along, left] = toWall(axes, p.p);
    const at = placeAlong(session, level, wall, along, o.item.width, p);
    const swing: Opening["swing"] = left > (axes.left + axes.right) / 2 ? "left" : "right";
    const hinge: Opening["hinge"] = mirror === (o.item.hinge === "start") ? "end" : "start";
    return {
      ...clip,
      openings: [{ item: { ...o.item, swing, hinge }, at: onWall(axes, at, 0), u: axes.u }],
    };
  };

  const put = (clip: Clip) => {
    const h = here(session);
    if (!h || !held) return;
    if (
      !clip.walls.length &&
      !clip.openings.length &&
      !clip.notes.length &&
      !clip.dims.length &&
      !clip.items.length
    )
      return;
    if (!run(session, pasteClip, { ...h.at, clip, label: held.label })) return;
    const level = here(session)?.level;
    if (level === h.level) {
      session.ui.notify("That's right on top of the original. Move it somewhere else first.");
      return;
    }
    if (level) {
      const fresh = <K extends "room" | "wall" | "opening" | "note" | "manual" | "item">(
        kind: K,
        now: object,
        before: object,
      ) =>
        Object.keys(now).flatMap((id) =>
          id in before ? [] : [{ kind, ...h.at, id } as unknown as SelItem],
        );
      const rooms = clip.rooms.length ? fresh("room", level.rooms, h.level.rooms) : [];
      session.selection.set(
        rooms.length
          ? rooms
          : [
              ...fresh("wall", level.walls, h.level.walls),
              ...(clip.walls.length ? [] : fresh("opening", level.openings, h.level.openings)),
              ...fresh("note", level.notes, h.level.notes),
              ...fresh("item", level.items, h.level.items),
              ...fresh("manual", level.dims.manual, h.level.dims.manual),
            ],
      );
    }
    session.tools.set("select");
  };

  return {
    id: "place",
    prompt: () =>
      "Click where it goes. X: mirror. R: turn. Enter: right where it was. Shift: no snapping",
    onHover: look,
    onDown: look,
    onDrag: look,
    onUp(p) {
      look(p);
      if (now) put(now);
    },
    onKey(e) {
      if (e.key === "Enter" && held) {
        put(placeClip(held.clip, { dx: 0, dy: 0, mirror, turns }));
        return true;
      }
      if (e.key === "x" || e.key === "X") mirror = !mirror;
      else if (e.key === "r" || e.key === "R") turns++;
      else return false;
      if (last) look(last);
      return true;
    },
    busy: () => true, // from start to end it holds a copy
    onCancel() {
      now = undefined;
      setGhost(undefined);
    },
    shapes() {
      const c = ghost();
      if (!c) return [];
      return [
        ...c.walls.map(wallGhost),
        ...c.openings.map(({ item, at, u }): Shape => {
          const h = item.width / 2;
          return {
            kind: "path",
            d: segment([at[0] - u[0] * h, at[1] - u[1] * h], [at[0] + u[0] * h, at[1] + u[1] * h]),
            style: "outline",
          };
        }),
        ...c.items.map(
          (i): Shape => ({
            kind: "path",
            d: pathData(polygonOps(itemCorners(i))),
            style: "ghost",
          }),
        ),
        ...c.notes.map((n): Shape => ({ kind: "label", at: [n.x, n.y], text: n.text })),
        ...c.dims.map((d): Shape => ({ kind: "path", d: segment(d.a, d.b), style: "measure" })),
      ];
    },
  };
}
