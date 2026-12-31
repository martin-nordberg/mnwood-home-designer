/** Where the parts of cabinet runs are, and how runs meet (design §9.5) [FIX-01, FIX-12]. */

import { CABINETS, CORNER_FILLER } from "../data/cabinets.ts";
import type {
  CabinetRun,
  CabinetUnit,
  CustomShape,
  FrontNode,
  Item,
  ItemId,
  Level,
} from "../model/types.ts";
import { refill } from "./cabinetFill.ts";
import { itemAxes, itemCorners } from "./items.ts";
import { inArea, roomAreas } from "./levelGraph.ts";
import type { P2 } from "./wallGraph.ts";

export const isRun = (i: Item | undefined): i is CabinetRun => i?.type === "cabinets";

/** Its front left corner, and the ways to the right and to the back. */
export function runAxes(r: CabinetRun): { origin: P2; u: P2; v: P2 } {
  const { u, v } = itemAxes(r);
  const [w, d] = [r.width / 2, r.depth / 2];
  return { origin: [r.x - u[0] * w - v[0] * d, r.y - u[1] * w - v[1] * d], u, v };
}

/** A place in the plan: so far along from its left end, and so far back from its front. */
export const onRun = (r: CabinetRun, x: number, y: number): P2 => {
  const { origin, u, v } = runAxes(r);
  return [origin[0] + u[0] * x + v[0] * y, origin[1] + u[1] * x + v[1] * y];
};

export const toRun = (r: CabinetRun, p: P2): P2 => {
  const { origin, u, v } = runAxes(r);
  const [dx, dy] = [p[0] - origin[0], p[1] - origin[1]];
  return [dx * u[0] + dy * u[1], dx * v[0] + dy * v[1]];
};

export interface PlacedUnit {
  unit: CabinetUnit;
  /** Of its left side, from the run's left end. */
  x: number;
}
export function placedUnits(r: CabinetRun): PlacedUnit[] {
  let x = 0;
  return r.units.map((unit) => {
    const at = x;
    x += unit.width;
    return { unit, x: at };
  });
}
export const unitAt = (r: CabinetRun, p: P2): PlacedUnit | undefined => {
  const [x] = toRun(r, p);
  return placedUnits(r).findLast((u) => u.x <= x) ?? placedUnits(r)[0];
};

/** The room something stands in. */
export function roomUnder(level: Level, p: P2) {
  for (const [id, area] of roomAreas(level)) {
    const room = level.rooms[id];
    if (room && inArea(p, area)) return { id, room };
  }
  return undefined;
}

const STRIP = 3;

/** How much of each end of its front another run stands against. */
export function blocked(items: Record<ItemId, Item>, id: ItemId): { left: number; right: number } {
  const r = items[id];
  const out = { left: 0, right: 0 };
  if (!isRun(r)) return out;
  for (const [other, o] of Object.entries(items)) {
    if (other === id || !isRun(o)) continue;
    if (o.z >= r.z + r.height - 0.1 || o.z + o.height <= r.z + 0.1) continue;
    const c = itemCorners(o).map((p) => toRun(r, p));
    const xs: number[] = [];
    c.forEach((p, i) => {
      const q = c[(i + 1) % 4] as P2;
      // What's in a strip right in front of it.
      const at = (y: number) =>
        Math.abs(q[1] - p[1]) < 1e-9 ? Number.NaN : (y - p[1]) / (q[1] - p[1]);
      for (const t of [0, 1, at(-0.5), at(-STRIP)]) {
        const y = p[1] + (q[1] - p[1]) * t;
        if (t >= 0 && t <= 1 && y <= -0.5 + 1e-6 && y >= -STRIP - 1e-6)
          xs.push(p[0] + (q[0] - p[0]) * t);
      }
    });
    if (xs.length < 2) continue;
    const [lo, hi] = [Math.max(0, Math.min(...xs)), Math.min(r.width, Math.max(...xs))];
    if (hi - lo < 3 || hi - lo > r.width - 6) continue;
    if (lo < 2) out.left = Math.max(out.left, hi);
    else if (hi > r.width - 2) out.right = Math.max(out.right, r.width - lo);
  }
  return out;
}

/** The units with a blind corner wherever another run stands in front, and none elsewhere. */
export function withCorners(
  items: Record<ItemId, Item>,
  id: ItemId,
  newId: () => string,
): CabinetUnit[] | undefined {
  const r = items[id];
  if (!isRun(r)) return undefined;
  const { left, right } = blocked(items, id);
  const [first, last] = [r.units[0], r.units.at(-1)];
  const was = {
    left: first?.content.kind === "corner" ? first.width : 0,
    right: last?.content.kind === "corner" && last !== first ? last.width : 0,
  };
  const need = {
    left: left ? left + CORNER_FILLER : 0,
    right: right ? right + CORNER_FILLER : 0,
  };
  if (Math.abs(was.left - need.left) < 0.01 && Math.abs(was.right - need.right) < 0.01)
    return undefined;
  let units: CabinetUnit[] | undefined = r.units.slice(
    was.left ? 1 : 0,
    was.right ? -1 : undefined,
  );
  const { kind } = r;
  units = refill(units, r.width - need.left - was.right, kind, newId, "left");
  units = units && refill(units, r.width - need.left - need.right, kind, newId, "right");
  if (!units) return undefined;
  const corner = (width: number, old: CabinetUnit | undefined): CabinetUnit => ({
    id: old?.content.kind === "corner" ? old.id : newId(),
    width,
    pinned: true,
    content: { kind: "corner" },
  });
  return [
    ...(need.left ? [corner(need.left, first)] : []),
    ...units,
    ...(need.right ? [corner(need.right, last)] : []),
  ];
}

/** Without its countertop. */
export const boxHeight = (r: CabinetRun) => r.height - (CABINETS[r.kind].counter ? 1.5 : 0);

/** Left and right changed over. */
export const mirroredRun = (r: CabinetRun): CabinetRun => ({
  ...r,
  units: r.units.toReversed().map((u) => ({
    ...u,
    ...(u.content.kind === "cabinet" && u.content.front
      ? { content: { ...u.content, front: mirroredFront(u.content.front) } }
      : {}),
    ...(u.shape ? { shape: mirroredShape(u.shape) } : {}),
  })),
});

function mirroredFront(n: FrontNode): FrontNode {
  if ("split" in n) {
    const parts = n.parts.map(mirroredFront);
    return n.split === "rows"
      ? { ...n, parts }
      : { ...n, parts: parts.toReversed(), sizes: n.sizes.toReversed() };
  }
  if (n.fill !== "door" && n.fill !== "glass") return n;
  return { ...n, hinge: n.hinge === "right" ? "left" : "right" };
}

function mirroredShape(s: CustomShape): CustomShape {
  const { top: t, ends, corner } = s;
  return {
    ...s,
    ...(t ? { top: { left: t.right, right: t.left, back: t.back + t.right - t.left } } : {}),
    ...(ends
      ? {
          ends: {
            ...(ends.right ? { left: ends.right } : {}),
            ...(ends.left ? { right: ends.left } : {}),
          },
        }
      : {}),
    ...(corner ? { corner: { ...corner, side: corner.side === "left" ? "right" : "left" } } : {}),
  };
}
