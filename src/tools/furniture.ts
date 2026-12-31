/** Size rectangles: placing, moving and resizing them [FIX-07]. */

import { createSignal } from "solid-js";
import type { Session } from "../app/session.ts";
import { addItem, updateItem } from "../commands/items.ts";
import type { At } from "../commands/walls.ts";
import { sizePreset } from "../data/sizes.ts";
import { againstFaces, backToWall, facesOf, itemAxes, itemCorners } from "../derive/items.ts";
import type { P2 } from "../derive/wallGraph.ts";
import { newId } from "../model/ids.ts";
import type { Item, ItemId, Level, SizeItem } from "../model/types.ts";
import { itemSize } from "../plan/labels.ts";
import { pathData, polygonOps } from "../plan/primitives.ts";
import { roundTo, stepFor } from "../plan/snap.ts";
import type { Moving } from "./openingDrag.ts";
import { here, run } from "./shared.ts";
import type { Shape, Tool, ToolPointer } from "./tool.ts";

const reachOf = (p: ToolPointer) => (p.type === "pen" ? 12 : 9) * p.perPx;

export function furnitureTool(session: Session): Tool {
  const [ghost, setGhost] = createSignal<Item | undefined>(undefined, { ownedWrite: true });
  let now: Item | undefined;
  let from: P2 | undefined;
  let turns = 0;
  let last: ToolPointer | undefined;
  const show = (item: Item | undefined) => {
    now = item;
    setGhost(() => item);
  };
  const plain = (): Omit<SizeItem, "x" | "y" | "angle"> => {
    const { name, width, depth, color } = sizePreset(session.ui.drawing().size);
    return { type: "size", name, width, depth, color };
  };
  const look = (p: ToolPointer) => {
    last = p;
    const h = here(session);
    if (!h) return;
    const raw: Item = { ...plain(), x: p.p[0], y: p.p[1], angle: 0 };
    const faces = facesOf(h.level);
    const reach = Math.max(12, reachOf(p));
    // It turns its back to the wall it's brought to.
    const angle = ((p.shift ? 0 : (backToWall(faces, raw, reach) ?? 0)) + turns * 90) % 360;
    const step = session.store.current().settings.adjustSnap;
    const item = { ...raw, angle, x: roundTo(raw.x, step), y: roundTo(raw.y, step) };
    show(p.shift ? { ...raw, angle } : againstFaces(faces, item, reach));
  };
  /** Its own size, dragged from corner to corner. */
  const stretch = (a: P2, p: ToolPointer) => {
    const step = p.shift ? 0.25 : session.store.current().settings.drawSnap;
    const [x0, y0] = [roundTo(a[0], step), roundTo(a[1], step)];
    const width = Math.max(1, roundTo(Math.abs(p.p[0] - x0), step));
    const depth = Math.max(1, roundTo(Math.abs(p.p[1] - y0), step));
    show({
      type: "size",
      name: "Furniture",
      color: plain().color,
      width,
      depth,
      angle: 0,
      x: x0 + (Math.sign(p.p[0] - x0) * width) / 2,
      y: y0 + (Math.sign(p.p[1] - y0) * depth) / 2,
    });
  };
  const put = () => {
    const h = here(session);
    if (!h || !now) return;
    const id = newId();
    if (run(session, addItem, { ...h.at, item: now, id }))
      session.selection.set([{ kind: "item", ...h.at, id }]);
  };
  return {
    id: "furniture",
    prompt: () => "Click where it goes, or drag a size of your own. R: turn. Shift: no snapping",
    onHover: look,
    onDown(p) {
      from = p.p;
      look(p);
    },
    onDrag(p) {
      if (from) stretch(from, p);
    },
    onUp(p, click) {
      if (click) look(p);
      else if (from) stretch(from, p);
      from = undefined;
      put();
      show(undefined);
    },
    onKey(e) {
      if (e.key !== "r" && e.key !== "R") return false;
      turns++;
      if (last && !from) look(last);
      return true;
    },
    onCancel() {
      from = undefined;
      show(undefined);
    },
    shapes(): Shape[] {
      const i = ghost();
      if (!i) return [];
      return [
        { kind: "path", d: pathData(polygonOps(itemCorners(i))), style: "ghost" },
        { kind: "label", at: [i.x, i.y], text: itemSize(i) },
      ];
    },
  };
}

export function moveItem(session: Session, at: At, base: Level, id: ItemId, from: P2): Moving {
  const item = base.items[id] as Item;
  const faces = facesOf(base, id);
  return {
    move(p) {
      const step = stepFor(session.store.current().settings.adjustSnap, p.fine);
      const raw = { ...item, x: item.x + p.p[0] - from[0], y: item.y + p.p[1] - from[1] };
      const to = p.shift
        ? raw
        : againstFaces(
            faces,
            { ...raw, x: roundTo(raw.x, step), y: roundTo(raw.y, step) },
            reachOf(p),
          );
      session.store.preview(updateItem, {
        ...at,
        id,
        change: { x: to.x, y: to.y },
        label: `Move ${item.name.toLowerCase()}`,
      });
    },
  };
}

/** The middles of its sides, to resize it: front, right, back, left. */
export function itemHandles(i: Item): Extract<Shape, { kind: "handle" }>[] {
  const c = itemCorners(i);
  return c.map((a, k) => {
    const b = c[(k + 1) % 4] as P2;
    return {
      kind: "handle",
      at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2],
      offset: [0, 0],
      icon: "size",
    };
  });
}

/** Moves one side; the one across from it stays. */
export function resizeItem(
  session: Session,
  at: At,
  base: Level,
  id: ItemId,
  side: number,
): Moving {
  const i = base.items[id] as Item;
  const { u, v } = itemAxes(i);
  const wide = side % 2 === 1;
  const axis = wide ? u : v;
  const k = side === 1 || side === 2 ? 1 : -1;
  const was = wide ? i.width : i.depth;
  return {
    move(p) {
      const step = stepFor(session.store.current().settings.adjustSnap, p.fine);
      const along = ((p.p[0] - i.x) * axis[0] + (p.p[1] - i.y) * axis[1]) * k + was / 2;
      const size = Math.max(3, p.shift ? along : roundTo(along, step));
      const by = ((size - was) / 2) * k;
      session.store.preview(updateItem, {
        ...at,
        id,
        change: {
          ...(wide ? { width: size } : { depth: size }),
          x: i.x + axis[0] * by,
          y: i.y + axis[1] * by,
        },
        label: `Resize ${i.name.toLowerCase()}`,
      });
    },
  };
}
