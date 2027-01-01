/**
 * Cabinets: drag along a wall for a run of them, or click for one [FIX-01, FIX-12]. Sinks and
 * appliances go into the run they're brought to, and it fills up again around them.
 */

import { createSignal } from "solid-js";
import type { Session } from "../app/session.ts";
import { cornerCabinet, dropInUnit, moveDivider } from "../commands/cabinets.ts";
import { addItem, updateItem } from "../commands/items.ts";
import type { At } from "../commands/walls.ts";
import { CABINETS, STEP } from "../data/cabinets.ts";
import { dropIn, fillGap } from "../derive/cabinetFill.ts";
import {
  alongWall,
  CORNER_MORE,
  cornersOf,
  freeStretch,
  type Insert,
  insertOf,
  newRun,
  onLine,
  overTall,
  roomCorners,
  snapAlong,
  type WallLine,
  wallLines,
  wallNear,
  wallsNear,
} from "../derive/cabinetPlaces.ts";
import { isRun, onRun, placedUnits, toRun } from "../derive/cabinetRuns.ts";
import { runAreas } from "../derive/cabinetShape.ts";
import { inPolygon, type P2 } from "../derive/wallGraph.ts";
import { formatLength } from "../model/format.ts";
import { newId } from "../model/ids.ts";
import type { CabinetKind, CabinetRun, ItemId, Level } from "../model/types.ts";
import { pathData, polygonOps } from "../plan/primitives.ts";
import { roundTo, stepFor } from "../plan/snap.ts";
import type { Moving } from "./openingDrag.ts";
import { here, run, segment } from "./shared.ts";
import type { Shape, Tool, ToolPointer } from "./tool.ts";

/** Of the cabinet a click puts down. */
const SINGLE: Record<CabinetKind, number> = {
  base: 36,
  wall: 30,
  tall: 24,
  island: 72,
  vanity: 36,
  bookcase: 36,
  seat: 60,
  closet: 36,
};

type Ghost =
  | { kind: "run"; run: CabinetRun }
  /** Into a run that's there. */
  | { kind: "drop"; id: ItemId; x: number; insert: Insert; run: CabinetRun }
  /** In a corner of the room: into a run that ends there, or by itself. */
  | {
      kind: "corner";
      into?: { id: ItemId; side: "left" | "right" };
      susan: boolean;
      run: CabinetRun;
    };

interface Start {
  p: P2;
  /** The nearest first. Near a corner, the drag tells which one is meant. */
  walls: {
    line: WallLine;
    x: number;
    free: [number, number];
    /** Of a low cabinet over a refrigerator. */
    size?: { z: number; height: number; depth: number };
  }[];
}

export function cabinetTool(session: Session): Tool {
  const [ghost, setGhost] = createSignal<Ghost | undefined>(undefined, { ownedWrite: true });
  let now: Ghost | undefined;
  let start: Start | undefined;
  let last: ToolPointer | undefined;
  let turned = false;
  const show = (g: Ghost | undefined) => {
    now = g;
    setGhost(() => g);
  };
  const reachOf = (p: ToolPointer) => Math.max(14, (p.type === "pen" ? 16 : 12) * p.perPx);
  const choice = () => session.ui.drawing().cabinet;
  const insert = () => insertOf(choice(), session.cabinets.list());
  /** One of one's own that's been deleted makes ordinary ones. */
  const kind = () =>
    insert()?.kinds[0] ?? (choice().includes(":") ? "base" : (choice() as CabinetKind));
  const extra = (i: Insert) => ({
    ...(i.shape ? { shape: i.shape } : {}),
    ...(i.style ? { style: i.style } : {}),
  });

  /** The wall there, and what's free of it. */
  const startAt = (level: Level, p: ToolPointer): Start => {
    if (kind() === "island") return { p: p.p, walls: [] };
    const near = wallsNear(wallLines(level), p.p, CABINETS[kind()].depth + reachOf(p));
    const walls = near.flatMap((w) => {
      const over = kind() === "wall" ? overTall(level, w.line, w.x) : undefined;
      if (over) {
        const { free, ...size } = over;
        return [{ ...w, free, size }];
      }
      const free = freeStretch(level, w.line, kind(), w.x);
      return free ? [{ ...w, free }] : [];
    });
    return { p: p.p, walls };
  };
  const free = (x: number, y: number, width: number, depth: number, angle: number) =>
    newRun(kind(), { x, y, width, depth, angle: (angle + (turned ? 180 : 0)) % 360 }, newId);

  const single = (level: Level, p: ToolPointer): Ghost | undefined => {
    const i = insert();
    if (i) {
      // The run it's over; wall cabinets are above the others.
      const over = Object.entries(level.items)
        .flatMap(([id, r]) => (isRun(r) && i.kinds.includes(r.kind) ? [{ id, r }] : []))
        .sort((a, b) => b.r.z - a.r.z)
        .find(({ r }) => runAreas(r).some((o) => inPolygon(p.p, o)));
      if (over) {
        const x = lineUp(level, over.r, i, toRun(over.r, p.p)[0]);
        const units = dropIn(
          over.r.units,
          x,
          { id: "new", width: i.width, content: i.content, ...extra(i) },
          over.r.kind,
          newId,
        );
        if (units) return { kind: "drop", id: over.id, x, insert: i, run: { ...over.r, units } };
      }
    }
    const s = startAt(level, p);
    const depth = i?.size?.depth ?? CABINETS[kind()].depth;
    const width = i?.width ?? SINGLE[kind()];
    const units = i && [
      { id: newId(), width, pinned: true as const, content: i.content, ...extra(i) },
    ];
    const [wall] = s.walls;
    if (!wall) {
      const step = session.store.current().settings.adjustSnap;
      const r = free(roundTo(p.p[0], step), roundTo(p.p[1], step), width, depth, 0);
      return { kind: "run", run: units ? { ...r, ...i?.size, units } : r };
    }
    const { line, x, free: open } = wall;
    const w = i ? width : wall.size ? open[1] - open[0] : Math.min(width, open[1] - open[0]);
    if (w > open[1] - open[0] + 0.01) return undefined;
    let from = snapAlong(x - w / 2, [open[0], open[1] - w], 6);
    if (i?.content.kind === "appliance" && i.content.type === "hood")
      from = overRange(level, line, from + w / 2) - w / 2;
    return {
      kind: "run",
      run: newRun(
        kind(),
        {
          ...alongWall(line, from, from + w, wall.size?.depth ?? depth),
          ...i?.size,
          ...wall.size,
        },
        newId,
        units || undefined,
      ),
    };
  };

  /** The corner that's pointed at, for a cabinet that goes around it. */
  const inCorner = (level: Level, p: ToolPointer): Ghost | undefined => {
    const susan = choice() === "corner:susan";
    const all = roomCorners(wallLines(level));
    const reach = CABINETS.base.depth + CORNER_MORE + reachOf(p);
    const [corner] = all
      .filter((c) => {
        const [x, y] = onLine(c.right, p.p);
        // In the walls counts too.
        return x > -6 && x < reach && y < 6 && -y < reach;
      })
      .sort((a, b) => Math.hypot(...off(a.at, p.p)) - Math.hypot(...off(b.at, p.p)));
    if (!corner) return undefined;
    const ends = Object.entries(level.items)
      .flatMap(([id, r]) => {
        if (!isRun(r)) return [];
        const at = cornersOf(all, r);
        const side = (["left", "right"] as const).find((s) => at[s] === corner);
        return side ? [{ id, r, side }] : [];
      })
      .sort((a, b) => b.r.z - a.r.z);
    // The one it's over; wall cabinets are above the others.
    const over = ends.find(({ r }) => runAreas(r).some((o) => inPolygon(p.p, o)));
    const into = over ?? ends.find(({ r }) => r.z < CABINETS.base.height);
    const { kind, depth, z, height } = into?.r ?? { kind: "base" as const, ...CABINETS.base };
    const leg = depth + CORNER_MORE;
    const side = into?.side ?? "right";
    const line = side === "right" ? corner.left : corner.right;
    const [from, to] = side === "right" ? [line.length - leg, line.length] : [0, leg];
    if (!into) {
      const [a, b] = [
        freeStretch(level, corner.left, kind, corner.left.length - 1),
        freeStretch(level, corner.right, kind, 1),
      ];
      if (!a || !b || a[0] > from + 0.01 || b[1] < leg - 0.01) return undefined;
    }
    const run = newRun(kind, { ...alongWall(line, from, to, depth), z, height }, newId, [
      {
        id: newId(),
        width: leg,
        pinned: true,
        content: { kind: "cabinet", front: { fill: "door" } },
        shape: { corner: { side, leg, ...(susan ? { susan: true } : {}) } },
      },
    ]);
    return { kind: "corner", susan, run, ...(into ? { into: { id: into.id, side } } : {}) };
  };
  const cornered = () => choice().startsWith("corner:");

  const stretch = (s: Start, p: ToolPointer): Ghost | undefined => {
    const way: P2 = [p.p[0] - s.p[0], p.p[1] - s.p[1]];
    const along = (l: WallLine) => Math.abs(way[0] * l.u[0] + way[1] * l.u[1]);
    const [wall] = s.walls.toSorted((a, b) => along(b.line) - along(a.line));
    if (wall) {
      const { line, x, free: open } = wall;
      const d =
        p.p[0] * line.u[0] + p.p[1] * line.u[1] - (line.at[0] * line.u[0] + line.at[1] * line.u[1]);
      const reach = p.shift ? 0.01 : 6;
      const clip = (v: number) => Math.min(open[1], Math.max(open[0], v));
      const [a, b] = [snapAlong(clip(x), open, reach), snapAlong(clip(d), open, reach)];
      const [from, to] = [Math.min(a, b), Math.max(a, b)];
      if (to - from < 1) return undefined;
      return {
        kind: "run",
        run: newRun(
          kind(),
          {
            ...alongWall(line, from, to, wall.size?.depth ?? CABINETS[kind()].depth),
            ...wall.size,
          },
          newId,
        ),
      };
    }
    const step = p.shift ? 0.25 : STEP;
    const [x0, y0] = [roundTo(s.p[0], step), roundTo(s.p[1], step)];
    const [w, h] = [roundTo(p.p[0] - x0, step), roundTo(p.p[1] - y0, step)];
    const wide = Math.abs(w) >= Math.abs(h);
    const width = Math.abs(wide ? w : h);
    const across = wide ? h : w;
    const depth = Math.abs(across) >= 12 ? Math.abs(across) : CABINETS[kind()].depth;
    if (width < 6) return undefined;
    const side = (Math.sign(across) || 1) * depth;
    return {
      kind: "run",
      run: wide
        ? free(x0 + w / 2, y0 + side / 2, width, depth, 0)
        : free(x0 + side / 2, y0 + h / 2, width, depth, 90),
    };
  };

  const put = () => {
    const h = here(session);
    if (!h || !now) return;
    if (now.kind === "drop") {
      const { id, x, insert: i } = now;
      if (
        run(session, dropInUnit, {
          ...h.at,
          id,
          x,
          content: i.content,
          width: i.width,
          ...extra(i),
        })
      )
        session.selection.set([{ kind: "item", ...h.at, id }]);
      return;
    }
    if (now.kind === "corner" && now.into) {
      const { into, susan } = now;
      if (run(session, cornerCabinet, { ...h.at, ...into, susan }))
        session.selection.set([{ kind: "item", ...h.at, id: into.id }]);
      return;
    }
    const id = newId();
    if (run(session, addItem, { ...h.at, item: now.run, id }))
      session.selection.set([{ kind: "item", ...h.at, id }]);
  };
  const at = (level: Level, p: ToolPointer) => (cornered() ? inCorner : single)(level, p);
  const hover = (p: ToolPointer) => {
    last = p;
    const h = here(session);
    if (h) show(at(h.level, p));
  };
  return {
    id: "cabinet",
    prompt: () =>
      cornered()
        ? "Click in a corner of a room. Cabinets that are there make room for it"
        : insert()
          ? "Click cabinets to put it in them, or a wall. The others make room"
          : "Drag along a wall for a run of cabinets, or click for one. Away from walls, R turns it",
    onHover: hover,
    onDown(p) {
      hover(p);
      const h = here(session);
      if (h && !insert() && !cornered()) start = startAt(h.level, p);
    },
    onDrag(p) {
      last = p;
      if (start) show(stretch(start, p));
      else hover(p);
    },
    onUp(p, click) {
      const h = here(session);
      if (h && (click || !start)) show(at(h.level, p));
      else if (start) show(stretch(start, p));
      start = undefined;
      if (cornered() && !now)
        session.ui.notify("There's no free corner there, 3 feet along both walls.");
      put();
      show(undefined);
    },
    onKey(e) {
      if (e.key !== "r" && e.key !== "R") return false;
      turned = !turned;
      if (last) start ? show(stretch(start, last)) : hover(last);
      return true;
    },
    onCancel() {
      start = undefined;
      show(undefined);
    },
    entry: () => (start && ghost() ? [{ label: "Length", unit: "inches" }] : undefined),
    onEntry([length]) {
      const g = now;
      if (length && g?.kind === "run" && start) {
        const r = g.run;
        // From where it began.
        const [x] = toRun(r, start.p);
        const left = Math.abs(x) <= Math.abs(x - r.width);
        const [cx, cy] = onRun(r, left ? length / 2 : r.width - length / 2, r.depth / 2);
        const units = fillGap(length, [], r.kind, newId);
        show({ kind: "run", run: { ...r, x: cx, y: cy, width: length, units } });
        put();
      }
      start = undefined;
      show(undefined);
    },
    shapes(): Shape[] {
      const g = ghost();
      if (!g) return [];
      const { run: r } = g;
      const out: Shape[] = [
        { kind: "path", d: pathData(runAreas(r).flatMap(polygonOps)), style: "ghost" },
      ];
      for (const { unit, x } of placedUnits(r)) {
        if (x > 0.01)
          out.push({
            kind: "path",
            d: segment(onRun(r, x, 0), onRun(r, x, r.depth)),
            style: "guide",
          });
        if (g.kind === "drop" && unit.id === "new")
          out.push({
            kind: "path",
            d: pathData(
              polygonOps([
                onRun(r, x, 0),
                onRun(r, x + unit.width, 0),
                onRun(r, x + unit.width, r.depth),
                onRun(r, x, r.depth),
              ]),
            ),
            style: "outline",
          });
      }
      const [lx, ly] = onRun(r, r.width / 2, r.depth / 2);
      const text =
        g.kind === "drop"
          ? g.insert.name
          : g.kind === "corner"
            ? g.susan
              ? "Lazy Susan"
              : "Corner cabinet"
            : formatLength(r.width, "inches");
      out.push({ kind: "label", at: [lx, ly], text });
      return out;
    },
  };
}

const off = (a: P2, b: P2): P2 => [a[0] - b[0], a[1] - b[1]];

/** A hood goes right over the range. */
function overRange(level: Level, line: WallLine, x: number): number {
  let best = x;
  let least = 18;
  for (const r of Object.values(level.items)) {
    if (!isRun(r)) continue;
    for (const { unit, x: from } of placedUnits(r)) {
      const c = unit.content;
      if (c.kind !== "appliance" || (c.type !== "range" && c.type !== "cooktop")) continue;
      const [px, py] = onRun(r, from + unit.width / 2, r.depth);
      const at = (px - line.at[0]) * line.u[0] + (py - line.at[1]) * line.u[1];
      const off = Math.abs((px - line.at[0]) * line.v[0] + (py - line.at[1]) * line.v[1]);
      if (off < 12 && Math.abs(at - x) < least) {
        least = Math.abs(at - x);
        best = at;
      }
    }
  }
  return best;
}
function lineUp(level: Level, r: CabinetRun, i: Insert, x: number): number {
  if (i.content.kind !== "appliance" || i.content.type !== "hood") return x;
  const { origin, u, v } = lineFor(r);
  return overRange(level, { at: origin, u, v, length: r.width }, x);
}
const lineFor = (r: CabinetRun) => {
  const [a, b, c] = [onRun(r, 0, r.depth), onRun(r, 1, r.depth), onRun(r, 0, r.depth + 1)];
  return {
    origin: a,
    u: [b[0] - a[0], b[1] - a[1]] as P2,
    v: [c[0] - a[0], c[1] - a[1]] as P2,
  };
};

/** The lines between cabinets, to drag them. */
export function dividerHandles(r: CabinetRun): Extract<Shape, { kind: "handle" }>[] {
  return placedUnits(r)
    .slice(1)
    .map(({ x }) => ({ kind: "handle", at: onRun(r, x, 0), offset: [0, 0], icon: "size" }));
}

export function dragDivider(
  session: Session,
  at: At,
  base: Level,
  id: ItemId,
  index: number,
): Moving | undefined {
  const r = base.items[id];
  if (!isRun(r)) return undefined;
  const places = placedUnits(r);
  const [left, right] = [places[index], places[index + 1]];
  if (!left || !right) return undefined;
  return {
    move(p) {
      const step = p.shift ? 0.25 : Math.max(1, stepFor(1, p.fine));
      const width = Math.max(step, roundTo(toRun(r, p.p)[0] - left.x, step));
      session.store.preview(moveDivider, {
        ...at,
        id,
        unit: left.unit.id,
        by: width - left.unit.width,
      });
    },
  };
}

/** Moves an end of a run, or its front; what it's made of follows. */
export function resizeRun(
  session: Session,
  at: At,
  base: Level,
  id: ItemId,
  side: number,
): Moving | undefined {
  const r = base.items[id];
  if (!isRun(r)) return undefined;
  const lines = wallLines(base);
  return {
    move(p) {
      const [x, y] = toRun(r, p.p);
      const step = p.shift ? 0.25 : side === 0 ? 1 : STEP;
      if (side === 0) {
        const depth = Math.max(6, roundTo(r.depth - y, step));
        const [cx, cy] = onRun(r, r.width / 2, r.depth - depth / 2);
        session.store.preview(updateItem, {
          ...at,
          id,
          change: { depth, x: cx, y: cy },
          label: "Change depth",
        });
        return;
      }
      // The end that stays, and how far the other one can go.
      const keep = side === 1 ? 0 : r.width;
      let to = keep + (side === 1 ? 1 : -1) * Math.max(9, Math.abs(roundTo(x - keep, step)));
      if ((side === 1 && x < 9) || (side === 3 && x > r.width - 9))
        to = side === 1 ? 9 : r.width - 9;
      if (!p.shift) {
        const back = onRun(r, r.width / 2, r.depth);
        const near = wallNear(lines, back, 1);
        const mid = near?.x;
        const free = near && freeStretch(base, near.line, r.kind, near.x, id);
        if (free && mid !== undefined) {
          const [lo, hi] = [free[0] - mid + r.width / 2, free[1] - mid + r.width / 2];
          if (side === 1 && (to > hi || Math.abs(x - hi) < 6)) to = hi;
          if (side === 3 && (to < lo || Math.abs(x - lo) < 6)) to = lo;
        }
      }
      const width = Math.abs(to - keep);
      const [cx, cy] = onRun(r, (to + keep) / 2, r.depth / 2);
      session.store.preview(updateItem, {
        ...at,
        id,
        change: { width, x: cx, y: cy },
        label: "Resize cabinets",
      });
    },
  };
}
