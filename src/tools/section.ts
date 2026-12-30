/**
 * The section tool [VIEW-09]: draw a line across the plan, and the 3-D views and elevations show
 * the house cut open along it. A click puts one straight through the house; dragging the line
 * moves it.
 */

import { createSignal } from "solid-js";
import type { Session } from "../app/session.ts";
import { levelGraph } from "../derive/levelGraph.ts";
import { type Cut, lineFromSite, lineToSite, looking } from "../derive/section.ts";
import type { P2 } from "../derive/wallGraph.ts";
import type { SectionLine } from "../model/types.ts";
import { distanceTo } from "../plan/pick.ts";
import { roundTo, stepFor } from "../plan/snap.ts";
import { segment } from "./shared.ts";
import type { Shape, Tool, ToolPointer } from "./tool.ts";

/** How far it sticks out of the house. */
const BEYOND = 36;

export function sectionTool(session: Session): Tool {
  const { ui } = session;
  const [ghost, setGhost] = createSignal<Cut | undefined>(undefined, { ownedWrite: true });
  let from: P2 | undefined;
  let moving: Cut | undefined;
  let before: SectionLine | undefined;
  let current: SectionLine | undefined = ui.section().line;
  /** The next click's line runs from front to back. */
  let upright = false;

  const place = () => session.place().building?.place ?? { x: 0, y: 0, angle: 0, floorZ: 0 };
  const line = () => current && lineFromSite(place(), current);
  const set = (l: Cut | undefined) => {
    current = l && lineToSite(place(), l);
    ui.setSection({ line: current, on: !!current });
  };
  const near = (p: ToolPointer) => {
    const l = line();
    return !!l && distanceTo(p.p, l.a, l.b) < (p.type === "pen" ? 12 : 9) * p.perPx;
  };
  const step = (p: ToolPointer, v: number) =>
    p.shift ? v : roundTo(v, stepFor(session.store.current().settings.drawSnap, p.fine));

  /** Through a place, across all of the level. */
  const across = (p: ToolPointer): Cut => {
    const { level } = session.place();
    const corners = level ? levelGraph(level).outlines.flat() : [];
    const k = upright ? 1 : 0;
    const all = [...corners.map((c) => c[k]), p.p[k]];
    const [low, high] = [Math.min(...all) - BEYOND, Math.max(...all) + BEYOND];
    const at = step(p, p.p[1 - k] as number);
    // Looking to the back, or to the left.
    return upright ? { a: [at, low], b: [at, high] } : { a: [low, at], b: [high, at] };
  };
  const drawn = (a: P2, p: ToolPointer): Cut => {
    const [dx, dy] = [p.p[0] - a[0], p.p[1] - a[1]];
    if (p.shift) return { a, b: p.p };
    const start: P2 = [step(p, a[0]), step(p, a[1])];
    // Square to the house, unless it's clearly meant to be aslant.
    const slope = Math.min(Math.abs(dx), Math.abs(dy)) / Math.max(Math.abs(dx), Math.abs(dy), 1);
    const b: P2 =
      slope > 0.2
        ? [step(p, p.p[0]), step(p, p.p[1])]
        : Math.abs(dx) > Math.abs(dy)
          ? [step(p, p.p[0]), start[1]]
          : [start[0], step(p, p.p[1])];
    return { a: start, b };
  };
  const reset = () => {
    from = moving = undefined;
    setGhost(undefined);
  };

  return {
    id: "section",
    prompt: () =>
      ui.section().line
        ? "Drag the line to move it. X: look the other way. R: turn it. Delete: take it away"
        : "Click where to cut the house open, or drag a line across it. R: the other way across",
    onHover(p) {
      current = ui.section().line; // a saved view may have brought another
      setGhost(near(p) ? undefined : across(p));
    },
    onDown(p) {
      before = current;
      setGhost(undefined);
      if (near(p)) moving = line();
      from = p.p;
    },
    onDrag(p) {
      if (!from) return;
      if (moving) {
        const n = looking(moving);
        const raw = (p.p[0] - from[0]) * n[0] + (p.p[1] - from[1]) * n[1];
        // Lines that are square to the house stay on the grid.
        const k = Math.abs(n[0]) > 0.999 ? 0 : Math.abs(n[1]) > 0.999 ? 1 : undefined;
        const by =
          k === undefined
            ? step(p, raw)
            : (step(p, moving.a[k] + raw * n[k]) - moving.a[k]) * Math.sign(n[k]);
        const by2: P2 = [n[0] * by, n[1] * by];
        return set({
          a: [moving.a[0] + by2[0], moving.a[1] + by2[1]],
          b: [moving.b[0] + by2[0], moving.b[1] + by2[1]],
        });
      }
      const l = drawn(from, p);
      if (Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]) >= 12) set(l);
    },
    onUp(p, click) {
      if (click && !moving) set(across(p));
      reset();
    },
    onKey(e) {
      const key = e.key.toLowerCase();
      const l = line();
      if (key === "x" && l) set({ a: l.b, b: l.a });
      else if (key === "r") {
        upright = !upright;
        if (l) {
          const m: P2 = [(l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2];
          const turn = ([x, y]: P2): P2 => [m[0] - (y - m[1]), m[1] + (x - m[0])];
          set({ a: turn(l.a), b: turn(l.b) });
        }
        setGhost(undefined);
      } else if ((key === "delete" || key === "backspace") && l) set(undefined);
      else if (key === "escape" && from) {
        current = before;
        ui.setSection({ line: before, on: !!before });
        reset();
      } else return false;
      return true;
    },
    onCancel: reset,
    shapes(): Shape[] {
      const g = ghost();
      return g ? [{ kind: "path", d: segment(g.a, g.b), style: "guide" }] : [];
    },
  };
}
