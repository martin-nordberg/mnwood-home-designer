/**
 * Moving and resizing cabinets and fixtures in the elevation of a wall [VIEW-11]. Along the wall
 * it's what the plan's tools do, with the pointer put where it would be in the plan; up and down
 * is done here.
 */

import type { SelItem } from "../app/selection.ts";
import type { Session } from "../app/session.ts";
import { updateItem } from "../commands/items.ts";
import { onLine } from "../derive/cabinetPlaces.ts";
import { isRun, placedUnits, roomUnder, unitAt } from "../derive/cabinetRuns.ts";
import { itemAxes, itemCorners } from "../derive/items.ts";
import type { P2 } from "../derive/wallGraph.ts";
import { facing, type WallRef, type WallView } from "../derive/wallViews.ts";
import type { CabinetRun, Fixture, ItemId, Level } from "../model/types.ts";
import { roundTo, stepFor } from "../plan/snap.ts";
import { dragDivider, resizeRun } from "./cabinet.ts";
import type { FacePointer } from "./facade.ts";
import { moveItem, resizeItem } from "./furniture.ts";
import type { Moving } from "./openingDrag.ts";
import type { ToolPointer } from "./tool.ts";

/** A wall that's being looked at: which, and how it is now. */
export interface FaceWall {
  ref: WallRef;
  view: WallView;
  level: Level;
  /** The level's floor over the building's zero. */
  floor: number;
}

export interface WallItem {
  id: ItemId;
  i: CabinetRun | Fixture;
  /** The floor it stands on. */
  floor: number;
  x: P2;
  z: P2;
}

/** What has its back to the wall and stands beyond the cut, the nearest to the viewer last. */
export function wallItems({ view, level, floor }: FaceWall): WallItem[] {
  const { line, x, cut } = view;
  const zero = line.at[0] * line.u[0] + line.at[1] * line.u[1];
  return Object.entries(level.items)
    .flatMap(([id, i]) => {
      if (i.type === "size" || !facing(i.angle, line)) return [];
      const c = itemCorners(i).map((p) => onLine(line, p));
      const [front, back] = [Math.min(...c.map((p) => p[1])), Math.max(...c.map((p) => p[1]))];
      const xs: P2 = [Math.min(...c.map((p) => p[0])), Math.max(...c.map((p) => p[0]))];
      if (back > 1 || front < -cut - 1 || xs[1] < x[0] || xs[0] > x[1]) return [];
      const foot = floor + (roomUnder(level, [i.x, i.y])?.room.floorOffset ?? 0);
      const z: P2 = [foot + i.z, foot + i.z + i.height];
      return [{ id, i, floor: foot, x: [xs[0] + zero, xs[1] + zero] as P2, z, front }];
    })
    .sort((a, b) => b.front - a.front)
    .map(({ front: _, ...rest }) => rest);
}

export type ItemHandle = { at: P2 } & (
  | { kind: "side"; side: 1 | 3 }
  | { kind: "top" | "foot" }
  | { kind: "divider"; index: number }
);

export function itemHandlesOn(w: WallItem): ItemHandle[] {
  const { i, x, z } = w;
  const [mx, mz] = [(x[0] + x[1]) / 2, (z[0] + z[1]) / 2];
  const dividers = isRun(i) ? placedUnits(i).slice(1) : [];
  return [
    { kind: "side", side: 3, at: [x[0], mz] },
    { kind: "side", side: 1, at: [x[1], mz] },
    { kind: "top", at: [mx, z[1]] },
    ...(i.z > 1 ? [{ kind: "foot", at: [mx, z[0]] } as const] : []),
    // Lower than the middle, away from the others.
    ...dividers.map(
      (d, index): ItemHandle => ({
        kind: "divider",
        index,
        at: [x[0] + d.x, z[0] * 0.7 + z[1] * 0.3],
      }),
    ),
  ];
}

export function dragWallItem(
  session: Session,
  wall: FaceWall,
  w: WallItem,
  start: P2,
  handle: ItemHandle | undefined,
): { move(p: FacePointer): void; vertical(): boolean } | undefined {
  const { building, level: levelId } = wall.ref;
  const at = { building, level: levelId };
  const { i, id } = w;
  const { level } = wall;
  const { u, v } = itemAxes(i);
  /** On its front edge in the plan, right under the pointer. */
  const plan = (p: FacePointer): ToolPointer => {
    const d = p.p[0] - (w.x[0] + w.x[1]) / 2;
    const f = i.depth / 2;
    return {
      ...p,
      p: [i.x + u[0] * d - v[0] * f, i.y + u[1] * d - v[1] * f],
      ctrl: false,
      alt: false,
      hit: () => undefined,
    } as ToolPointer;
  };
  const first = plan({ p: start, perPx: 1, shift: false, fine: false, type: "mouse" }).p;
  const along: Moving | undefined =
    handle?.kind === "side"
      ? isRun(i)
        ? resizeRun(session, at, level, id, handle.side)
        : resizeItem(session, at, level, id, handle.side)
      : handle?.kind === "divider"
        ? dragDivider(session, at, level, id, handle.index)
        : handle
          ? undefined
          : moveItem(session, at, level, id, first);
  let upright = handle?.kind === "top" || handle?.kind === "foot";
  let settled = !!handle;
  const most = wall.view.z[1] - wall.view.z[0];
  const what = i.name.toLowerCase();

  const rise = (p: FacePointer) => {
    const step = stepFor(session.store.current().settings.adjustSnap, p.fine);
    const near = (to: number, others: readonly number[]) => {
      if (p.shift) return to;
      const hit = others.find((o) => Math.abs(o - to) < 6 * p.perPx);
      return hit ?? roundTo(to, step);
    };
    const others = wallItems(wall)
      .filter((o) => o.id !== id)
      .flatMap((o) => o.z.map((z) => z - w.floor));
    const dz = p.p[1] - start[1];
    const top = i.z + i.height;
    let change: { z?: number; height?: number };
    if (handle?.kind === "top")
      change = {
        height: Math.min(most, Math.max(i.z + 6, near(top + dz, [...others, most]))) - i.z,
      };
    else if (handle?.kind === "foot") {
      const z = Math.min(top - 6, Math.max(0, near(i.z + dz, others)));
      change = { z, height: top - z };
    } else {
      // Its top or its foot lines up with another's.
      const foot = near(i.z + dz, [...others, ...others.map((o) => o - i.height)]);
      change = { z: Math.max(0, Math.min(most - i.height, foot)) };
    }
    session.store.preview(updateItem, {
      ...at,
      id,
      change,
      label: `${handle ? "Resize" : "Move"} ${what}`,
    });
  };

  return {
    vertical: () => upright,
    move(p) {
      if (!settled) {
        const [dx, dz] = [Math.abs(p.p[0] - start[0]), Math.abs(p.p[1] - start[1])];
        if (Math.max(dx, dz) < 3 * p.perPx) return;
        // One way at a time. What stands on the floor stays there.
        upright = i.z > 1 && dz > dx;
        settled = true;
      }
      if (upright) rise(p);
      else along?.move(plan(p));
    },
  };
}

/** The cabinet of a run that's under the pointer. */
export function unitOver(wall: FaceWall, item: SelItem, p: P2): string | undefined {
  const w = item.kind === "item" ? wallItems(wall).find((x) => x.id === item.id) : undefined;
  if (!w || !isRun(w.i)) return undefined;
  const { u } = itemAxes(w.i);
  const d = p[0] - (w.x[0] + w.x[1]) / 2;
  return unitAt(w.i, [w.i.x + u[0] * d, w.i.y + u[1] * d])?.unit.id;
}
