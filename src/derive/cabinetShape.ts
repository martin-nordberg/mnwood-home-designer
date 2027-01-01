/** The outlines of cabinets that aren't plain boxes (design §9.5) [FIX-13]. */

import type { Cut } from "../geometry/boards.ts";
import type { CabinetUnit, CustomShape, Item } from "../model/types.ts";
import { isRun, onRun, placedUnits } from "./cabinetRuns.ts";
import { itemCorners } from "./items.ts";
import type { P2 } from "./wallGraph.ts";

/** A side one looks at. X goes to the right along it. */
export interface Side {
  a: P2;
  b: P2;
  /** Has the doors; the others are plain. */
  main: boolean;
  /** The end of it in the inside corner of a lazy Susan, and whether its door has the handle. */
  inner?: { at: "a" | "b"; handle: boolean };
}

export const lengthOf = ({ a, b }: Pick<Side, "a" | "b">) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const wayOf = (s: Pick<Side, "a" | "b">): P2 => {
  const l = lengthOf(s) || 1;
  return [(s.b[0] - s.a[0]) / l, (s.b[1] - s.a[1]) / l];
};

/** The front of a cabinet from left to right. X starts at its left side, Y at its front. */
export function sidesOf(shape: CustomShape | undefined, w: number, d: number): Side[] {
  const { corner, ends } = shape ?? {};
  if (corner) {
    // Across the corner, from the front of this leg to the front of the other.
    const y = d - Math.max(d + 1, corner.leg);
    const x = Math.max(1, w - d);
    // The door folds in the middle, and its handle is at the end along the run.
    if (corner.susan)
      return corner.side === "right"
        ? [
            { a: [0, 0], b: [x, 0], main: true, inner: { at: "b", handle: true } },
            { a: [x, 0], b: [x, y], main: true, inner: { at: "a", handle: false } },
          ]
        : [
            { a: [w - x, y], b: [w - x, 0], main: true, inner: { at: "b", handle: false } },
            { a: [w - x, 0], b: [w, 0], main: true, inner: { at: "a", handle: true } },
          ];
    return corner.side === "right"
      ? [{ a: [0, 0], b: [x, y], main: true }]
      : [{ a: [w - x, y], b: [w, 0], main: true }];
  }
  const cut = (e: { along: number; back: number } | undefined, most: number) =>
    e && { along: Math.min(e.along, most), back: Math.min(e.back, d) };
  const left = cut(ends?.left, w);
  const right = cut(ends?.right, w - (left?.along ?? 0));
  const [x0, x1] = [left?.along ?? 0, w - (right?.along ?? 0)];
  const out: Side[] = [];
  if (left) out.push({ a: [0, left.back], b: [x0, 0], main: false });
  if (x1 - x0 > 0.5) out.push({ a: [x0, 0], b: [x1, 0], main: true });
  if (right) out.push({ a: [x1, 0], b: [w, right.back], main: false });
  // With nothing left of its front, the door goes on the slanted one.
  if (!out.some((s) => s.main) && out[0]) out[0] = { ...out[0], main: true };
  return out;
}

/** Its outline on the floor, counter-clockwise from the front. */
export function outlineOf(shape: CustomShape | undefined, w: number, d: number): P2[] {
  const front = sidesOf(shape, w, d);
  const points: P2[] = [];
  const add = (p: P2) => {
    const last = points.at(-1);
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.001) points.push(p);
  };
  const c = shape?.corner;
  if (c?.side === "left") add([0, d - Math.max(d + 1, c.leg)]);
  for (const s of front) {
    add(s.a);
    add(s.b);
  }
  if (c?.side === "right") add([w, d - Math.max(d + 1, c.leg)]);
  add([w, d]);
  add([0, d]);
  return points;
}

/** The round shelves of a lazy Susan: as large as fits between both walls and its inside corner. */
export function susanCircle(shape: CustomShape | undefined, w: number, d: number) {
  const c = shape?.corner;
  if (!c?.susan) return undefined;
  const r = Math.min(d * (2 - Math.SQRT2), w / 2, c.leg / 2);
  return { at: [c.side === "right" ? w - r : r, d - r] as P2, r: r - 1 };
}

/** Everything in front of its slanted sides goes, moved back by some of it. */
export const planCuts = (sides: readonly Side[], by = 0): Cut[] =>
  sides.flatMap((s): Cut[] => {
    const u = wayOf(s);
    if (Math.abs(u[1]) < 1e-9) return [];
    const n: P2 = [u[1], -u[0]];
    return [[n[0], n[1], 0, n[0] * s.a[0] + n[1] * s.a[1] - by]];
  });

/** A sloped top, lowered by some of it. */
export function topCut(
  shape: CustomShape | undefined,
  w: number,
  d: number,
  by = 0,
): Cut | undefined {
  const t = shape?.top;
  if (!t) return undefined;
  return [-(t.right - t.left) / w, -(t.back - t.left) / d, 1, t.left - by];
}
export const topAt = ([nx, ny, nz, d]: Cut, x: number, y: number) => (d - nx * x - ny * y) / nz;

const own = (u: CabinetUnit) => u.shape && (u.shape.corner || u.shape.ends || u.shape.depth);

/** What a run stands on, in one or more outlines. */
export function runAreas(i: Item): P2[][] {
  if (!isRun(i) || !i.units.some(own)) return [itemCorners(i)];
  return placedUnits(i).map(({ unit, x }) => {
    const d = unit.shape?.depth ?? i.depth;
    return outlineOf(unit.shape, unit.width, d).map(([px, py]) =>
      onRun(i, x + px, i.depth - d + py),
    );
  });
}

/** Lines moved out to their right, joined where they meet. Every one has its own distance. */
export function offsetLine(sides: readonly { a: P2; b: P2; by: number }[]): P2[] {
  const moved = sides.flatMap(({ a, b, by }) => {
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.001) return [];
    const u = wayOf({ a, b });
    const n: P2 = [u[1] * by, -u[0] * by];
    return [{ a: [a[0] + n[0], a[1] + n[1]] as P2, b: [b[0] + n[0], b[1] + n[1]] as P2, u }];
  });
  const out: P2[] = [];
  moved.forEach((s, i) => {
    const prev = moved[i - 1];
    if (!prev) out.push(s.a);
    else {
      const cross = prev.u[0] * s.u[1] - prev.u[1] * s.u[0];
      if (Math.abs(cross) < 0.01) out.push(prev.b, s.a);
      else {
        const d: P2 = [s.a[0] - prev.a[0], s.a[1] - prev.a[1]];
        const t = (d[0] * s.u[1] - d[1] * s.u[0]) / cross;
        out.push([prev.a[0] + prev.u[0] * t, prev.a[1] + prev.u[1] * t]);
      }
    }
    if (i === moved.length - 1) out.push(s.b);
  });
  const apart = out.filter(
    (p, i) => !i || Math.hypot(p[0] - (out[i - 1] as P2)[0], p[1] - (out[i - 1] as P2)[1]) > 0.005,
  );
  // Without the points in the middle of straight lines.
  return apart.filter((p, i) => {
    const [a, b] = [apart[i - 1], apart[i + 1]];
    if (!a || !b) return true;
    return Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) > 0.01;
  });
}
