/**
 * Moving and resizing doors and windows in an elevation, and cabinets too if it's the wall of a
 * room [VIEW-11]. The view stands square to the
 * building, so a place in it is how far along the view's own right, and how high. Both are in the
 * building's coordinates, in inches.
 */

import { createSignal } from "solid-js";
import type { SelItem } from "../app/selection.ts";
import type { Session } from "../app/session.ts";
import { updateOpening } from "../commands/openings.ts";
import { HEAD_HEIGHT, isWindow, openingKind } from "../data/openings.ts";
import { onLine } from "../derive/cabinetPlaces.ts";
import { isRun, placedUnits } from "../derive/cabinetRuns.ts";
import { levelGraph } from "../derive/levelGraph.ts";
import { clearSpan, onWall, openingAxes, outward, type WallAxes } from "../derive/openings.ts";
import type { P2 } from "../derive/wallGraph.ts";
import { floorHeights } from "../model/levels.ts";
import type { Building, Level, Opening, OpeningId } from "../model/types.ts";
import { pathData, polygonOps } from "../plan/primitives.ts";
import { roundTo, stepFor } from "../plan/snap.ts";
import { placeAlong } from "./opening.ts";
import { feet, segment } from "./shared.ts";
import type { Shape, ToolPointer } from "./tool.ts";
import {
  dragWallItem,
  type FaceWall,
  itemHandlesOn,
  type WallItem,
  wallItems,
} from "./wallItems.ts";

export interface FacePointer {
  /** Along the view's right, and up. */
  p: P2;
  perPx: number;
  shift: boolean;
  fine: boolean;
  type: string;
  item?: SelItem;
}

/** An elevation: a side of the building, or a wall of a room. */
export interface FaceView {
  right: P2;
  wall?: FaceWall | undefined;
}

/** An opening as an elevation shows it. */
interface FaceOpening {
  building: string;
  level: string;
  id: OpeningId;
  o: Opening;
  base: Level;
  w: WallAxes;
  /** How much of the wall's direction is along the view's right. */
  k: number;
  floor: number;
  x: P2;
  z: P2;
}

/** Walls more askew than this can't be worked on in the view. */
const SQUARE = 0.7;
const CLOSE_PX = 6;

/** Is the outdoor side of its wall toward the viewer? */
function faces(level: Level, o: Opening, right: P2): boolean {
  const out = outward(level, o);
  const wall = o.host.wall;
  // A wall by itself is seen from both sides.
  if (!out)
    return levelGraph(level).segments.every(
      (s) => s.wall !== wall || (s.leftRoom < 0 && s.rightRoom < 0),
    );
  // Whoever has this on the right stands that way.
  return out[0] * right[1] - out[1] * right[0] > 0.5;
}

/** The openings an elevation shows, in the walls that are square enough to it. */
export function faceOpenings(
  building: string,
  b: Building,
  { right, wall }: FaceView,
): FaceOpening[] {
  const floors = floorHeights(b);
  return Object.entries(b.levels).flatMap(([level, base]) =>
    Object.entries(base.openings).flatMap(([id, o]): FaceOpening[] => {
      if (wall && (level !== wall.ref.level || building !== wall.ref.building)) return [];
      const w = openingAxes(base, o);
      if (!w) return [];
      const k = w.u[0] * right[0] + w.u[1] * right[1];
      if (Math.abs(k) < SQUARE) return [];
      if (wall ? !behind(wall, onWall(w, o.at, 0)) : !faces(base, o, right)) return [];
      const floor = floors.get(level) ?? 0;
      return [{ building, level, id, o, base, w, k, floor, ...rect(o, w, k, right, floor) }];
    }),
  );
}

/** Is this in the wall that's being looked at? */
function behind({ view: { line } }: FaceWall, p: P2): boolean {
  const [x, y] = onLine(line, p);
  return x > 0 && x < line.length && y > -1 && y < 14;
}

function rect(o: Opening, w: WallAxes, k: number, right: P2, floor: number): { x: P2; z: P2 } {
  const [px, py] = onWall(w, o.at, 0);
  const x = px * right[0] + py * right[1];
  const half = (o.width / 2) * Math.abs(k);
  return { x: [x - half, x + half], z: [floor + o.sill, floor + o.sill + o.height] };
}

type Edge = "left" | "right" | "top" | "bottom";
interface Moving {
  start: P2;
  from: FaceOpening;
  others: FaceOpening[];
  right: P2;
  edge?: Edge;
}

export interface FacadeTool {
  /** True if the press is on something to drag. */
  down(p: FacePointer, view: FaceView): boolean;
  drag(p: FacePointer): void;
  up(): void;
  cancel(): void;
  busy(): boolean;
  /** What shows over an elevation. */
  shapes(view: FaceView): Shape[];
}

export function createFacade(session: Session): FacadeTool {
  const { store, selection, ui } = session;
  const [moving, setMoving] = createSignal<Moving | undefined>(undefined, { ownedWrite: true });
  const [guides, setGuides] = createSignal<readonly [P2, P2][]>([], { ownedWrite: true });
  // The signals lag by a microtask.
  let now: Moving | undefined;
  let started = false;
  /** Cabinets or a fixture on the move. */
  let item: { w: WallItem; to: ReturnType<typeof dragWallItem> } | undefined;
  const [carried, setCarried] = createSignal(false, { ownedWrite: true });
  const set = (m: Moving | undefined) => {
    now = m;
    if (!m) started = false;
    setMoving(() => m);
    if (!m) setGuides([]);
  };

  const all = (view: FaceView): FaceOpening[] => {
    const buildingId = view.wall?.ref.building ?? session.place().buildingId;
    const b = buildingId && store.current().variants[store.currentVariant()]?.buildings[buildingId];
    return b ? faceOpenings(buildingId, b, view) : [];
  };
  const chosen = (list: readonly FaceOpening[]) => {
    const one = selection.one();
    return one?.kind === "opening"
      ? list.find((f) => f.id === one.id && f.level === one.level && f.building === one.building)
      : undefined;
  };

  const handles = (f: FaceOpening): [Edge, P2][] => {
    const [x, z] = [(f.x[0] + f.x[1]) / 2, (f.z[0] + f.z[1]) / 2];
    return [
      ["left", [f.x[0], z]],
      ["right", [f.x[1], z]],
      ["top", [x, f.z[1]]],
      ...(isWindow(f.o.type) ? ([["bottom", [x, f.z[0]]]] as [Edge, P2][]) : []),
    ];
  };

  /** The nearest line among the others' that one of these is close to: how far to it. */
  const align = (mine: readonly number[], theirs: readonly number[], reach: number) => {
    let best: { by: number; at: number } | undefined;
    for (const m of mine)
      for (const t of theirs)
        if (Math.abs(t - m) < Math.abs(best?.by ?? reach)) best = { by: t - m, at: t };
    return best;
  };

  const change = (m: Moving, p: FacePointer): Partial<Opening> => {
    const { o, base, k, x, z, floor } = m.from;
    const [dx, dz] = [p.p[0] - m.start[0], p.p[1] - m.start[1]];
    const step = stepFor(store.current().settings.adjustSnap, p.fine);
    const reach = p.shift ? 0 : CLOSE_PX * p.perPx;
    const tops = [floor + HEAD_HEIGHT, ...m.others.flatMap((f) => f.z)];
    const xs = m.others.flatMap((f) => [f.x[0], (f.x[0] + f.x[1]) / 2, f.x[1]]);
    const span = clearSpan(base, o.host.wall, o.at);
    const lines: [P2, P2][] = [];
    const across = (at: number) =>
      m.others
        .filter((f) => [f.x[0], (f.x[0] + f.x[1]) / 2, f.x[1]].some((v) => Math.abs(v - at) < 0.05))
        .flatMap((f) => f.z);
    const beside = (at: number) =>
      m.others.filter((f) => f.z.some((v) => Math.abs(v - at) < 0.05)).flatMap((f) => f.x);
    const vertical = (at: number) => {
      const zs = [...across(at), ...z];
      lines.push([
        [at, Math.min(...zs) - 12],
        [at, Math.max(...zs) + 12],
      ]);
    };
    const level = (at: number) => {
      const all = [...beside(at), ...x];
      lines.push([
        [Math.min(...all) - 12, at],
        [Math.max(...all) + 12, at],
      ]);
    };
    const round = (v: number) => (p.shift ? v : roundTo(v, step));
    const out: Partial<Opening> = {};
    const ceiling = Math.max(base.ceiling, o.sill + o.height);

    if (!m.edge) {
      if (Math.abs(dx) > 3 * p.perPx) {
        const plan = { ...p, perPx: p.perPx / Math.abs(k) } as unknown as ToolPointer;
        const near = align([x[0] + dx, (x[0] + x[1]) / 2 + dx, x[1] + dx], xs, reach);
        const to = o.at + (dx + (near?.by ?? 0)) / k;
        const fits = to - o.width / 2 >= span.start - 0.01 && to + o.width / 2 <= span.end + 0.01;
        if (near && fits) {
          out.at = to;
          vertical(near.at);
        } else out.at = placeAlong(session, base, o.host.wall, o.at + dx / k, o.width, plan);
      }
      if (isWindow(o.type)) {
        const near = Math.abs(dz) > reach ? align([z[0] + dz, z[1] + dz], tops, reach) : undefined;
        const sill = near ? o.sill + dz + near.by : o.sill + round(dz);
        out.sill = Math.min(ceiling - o.height, Math.max(0, sill));
        if (near && Math.abs(out.sill - sill) < 0.01) level(near.at);
      }
    } else if (m.edge === "left" || m.edge === "right") {
      const i = m.edge === "left" ? 0 : 1;
      const near = align([x[i] + dx], xs, reach);
      // Which way the edge is along the wall.
      const way = (i ? 1 : -1) * Math.sign(k);
      const fixed = o.at - (way * o.width) / 2;
      const most = way > 0 ? span.end - fixed : fixed - span.start;
      const by = ((near ? dx + near.by : dx) / Math.abs(k)) * (i ? 1 : -1);
      const width = Math.min(
        Math.max(most, o.width),
        Math.max(6, near ? o.width + by : round(o.width + by)),
      );
      if (near && Math.abs(width - o.width - by) < 0.01) vertical(near.at);
      Object.assign(out, { width, at: fixed + (way * width) / 2 });
    } else {
      const i = m.edge === "bottom" ? 0 : 1;
      const near = align([z[i] + dz], tops, reach);
      const to = near ? z[i] + dz + near.by - floor : round(z[i] - floor + dz);
      const top = o.sill + o.height;
      if (i) out.height = Math.min(ceiling, Math.max(o.sill + 6, to)) - o.sill;
      else {
        out.sill = Math.min(top - 6, Math.max(0, to));
        out.height = top - out.sill;
      }
      if (near) level(near.at);
    }
    setGuides(lines);
    return out;
  };

  let itemAt = { building: "", level: "" };
  const drop = () => {
    item = undefined;
    setCarried(false);
  };
  const selected = (things: readonly WallItem[], { ref }: FaceWall) => {
    const one = selection.one();
    if (one?.kind !== "item" || one.level !== ref.level || one.building !== ref.building)
      return undefined;
    return things.find((t) => t.id === one.id);
  };
  const itemShapes = (wall: FaceWall): Shape[] => {
    const w = selected(wallItems(wall), wall);
    if (!w) return [];
    const box = (x: P2, z: P2, style: "outline" | "guide"): Shape => ({
      kind: "path",
      d: pathData(
        polygonOps([
          [x[0], z[0]],
          [x[1], z[0]],
          [x[1], z[1]],
          [x[0], z[1]],
        ]),
      ),
      style,
    });
    const out = [box(w.x, w.z, "outline")];
    const unit = isRun(w.i) && placedUnits(w.i).find((u) => u.unit.id === ui.unit());
    if (unit) out.push(box([w.x[0] + unit.x, w.x[0] + unit.x + unit.unit.width], w.z, "guide"));
    if (!carried()) {
      for (const { at } of itemHandlesOn(w))
        out.push({ kind: "handle", at, offset: [0, 0], icon: "size" });
      return out;
    }
    const [x0, x1] = w.x;
    const middle = (w.z[0] + w.z[1]) / 2;
    const text = (at: P2, long: number, angle = 0) => {
      if (long > 0.5) out.push({ kind: "label", at, text: feet(long), angle });
    };
    if (item?.to?.vertical()) {
      text([x0 + 4, middle], w.z[1] - w.z[0], 90);
      if (w.i.z > 1) {
        const m = (x0 + x1) / 2;
        out.push({ kind: "path", d: segment([m, w.floor], [m, w.z[0]]), style: "measure" });
        text([m, (w.floor + w.z[0]) / 2], w.z[0] - w.floor, 90);
      }
      return out;
    }
    text([(x0 + x1) / 2, middle], x1 - x0);
    // What's left of the wall on both sides.
    const { line } = wall.view;
    const from = line.at[0] * line.u[0] + line.at[1] * line.u[1];
    for (const [a, b] of [
      [from, x0],
      [x1, from + line.length],
    ] as const) {
      if (b - a < 0.5) continue;
      out.push({ kind: "path", d: segment([a, middle], [b, middle]), style: "measure" });
      text([(a + b) / 2, middle], b - a);
    }
    return out;
  };

  return {
    down(p, view) {
      const { right, wall } = view;
      const list = all(view);
      const mine = chosen(list);
      const reach = (p.type === "pen" ? 14 : 11) * p.perPx;
      const edge =
        mine && handles(mine).find(([, at]) => Math.hypot(at[0] - p.p[0], at[1] - p.p[1]) <= reach);
      const over = p.item;
      const hit =
        (edge && mine) ||
        (over?.kind === "opening"
          ? list.find((f) => f.id === over.id && f.level === over.level)
          : undefined);
      if (!hit) {
        if (!wall) return false;
        const things = wallItems(wall);
        const one = selected(things, wall);
        const handle =
          one &&
          itemHandlesOn(one).find(({ at }) => Math.hypot(at[0] - p.p[0], at[1] - p.p[1]) <= reach);
        const w = (handle && one) || things.find((t) => over?.kind === "item" && t.id === over.id);
        if (!w) return false;
        item = { w, to: dragWallItem(session, wall, w, p.p, handle) };
        itemAt = { building: wall.ref.building, level: wall.ref.level };
        return true;
      }
      const others = list.filter((f) => f !== hit);
      set({ start: p.p, from: hit, others, right, ...(edge ? { edge: edge[0] } : {}) });
      return true;
    },
    drag(p) {
      if (item) {
        if (!started) {
          started = true;
          setCarried(true);
          store.beginPreview();
          selection.set([{ kind: "item", ...itemAt, id: item.w.id }]);
          ui.choose(itemAt.building, itemAt.level);
        }
        item.to?.move(p);
        return;
      }
      if (!now) return;
      const { building, level, id, o } = now.from;
      if (!started) {
        started = true;
        store.beginPreview();
        selection.set([{ kind: "opening", building, level, id }]);
        ui.choose(building, level);
      }
      const name = openingKind(o.type).name.toLowerCase();
      store.preview(updateOpening, {
        building,
        level,
        ids: [id],
        change: change(now, p),
        label: `${now.edge ? "Resize" : "Move"} ${name}`,
      });
    },
    up() {
      if (started) store.commit();
      drop();
      set(undefined);
    },
    cancel() {
      if (started) store.cancel();
      drop();
      set(undefined);
    },
    busy: () => !!now || !!item,
    shapes(view) {
      store.model(); // read it, so that this follows every change
      const { right } = view;
      const mine = chosen(all(view));
      if (!mine) return view.wall ? itemShapes(view.wall) : [];
      const { x, z, floor, o } = mine;
      const out: Shape[] = [
        {
          kind: "path",
          d: pathData(
            polygonOps([
              [x[0], z[0]],
              [x[1], z[0]],
              [x[1], z[1]],
              [x[0], z[1]],
            ]),
          ),
          style: "outline",
        },
      ];
      const m = moving();
      if (!m || m.right[0] !== right[0] || m.right[1] !== right[1]) {
        for (const [, at] of handles(mine))
          out.push({ kind: "handle", at, offset: [0, 0], icon: "size" });
        return out;
      }
      for (const [a, b] of guides()) out.push({ kind: "path", d: segment(a, b), style: "guide" });
      const middle: P2 = [(x[0] + x[1]) / 2, (z[0] + z[1]) / 2];
      const measure = (a: P2, b: P2) => {
        const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (long < 0.5) return;
        const at: P2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const angle = a[0] === b[0] ? 90 : 0;
        out.push({ kind: "path", d: segment(a, b), style: "measure" });
        out.push({ kind: "label", at, text: feet(long), angle });
      };
      if (m.edge === "left" || m.edge === "right") measure([x[0], middle[1]], [x[1], middle[1]]);
      else if (m.edge) measure([middle[0], z[0]], [middle[0], z[1]]);
      if (m.edge !== "left" && m.edge !== "right" && o.sill > 0)
        measure([middle[0], floor], [middle[0], z[0]]);
      if (m.edge !== "top" && m.edge !== "bottom") {
        const span = clearSpan(mine.base, o.host.wall, o.at);
        const ends = [o.at - o.width / 2 - span.start, span.end - o.at - o.width / 2];
        if (mine.k < 0) ends.reverse();
        const [l, r] = ends.map((v) => v * Math.abs(mine.k)) as [number, number];
        measure([x[0] - l, middle[1]], [x[0], middle[1]]);
        measure([x[1], middle[1]], [x[1] + r, middle[1]]);
      }
      return out;
    },
  };
}
