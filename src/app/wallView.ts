/** Looking at a wall from inside its room [VIEW-03]. */

import { itemAxes } from "../derive/items.ts";
import { onWall, openingAxes, outward } from "../derive/openings.ts";
import { toSite } from "../derive/section.ts";
import type { P2 } from "../derive/wallGraph.ts";
import {
  findWall,
  refOf,
  turned,
  type WallRef,
  type WallView,
  wallFor,
  wallViews,
} from "../derive/wallViews.ts";
import { floorHeights } from "../model/levels.ts";
import type { Building, SectionLine, Variant } from "../model/types.ts";
import type { FaceWall } from "../tools/wallItems.ts";
import type { Session } from "./session.ts";

/** The wall as it is now; nothing if its room is gone. */
export function wallNow(v: Variant, ref: WallRef | undefined): FaceWall | undefined {
  const b = ref && v.buildings[ref.building];
  const level = ref && b?.levels[ref.level];
  const view = ref && findWall(level, ref);
  if (!b || !level || !view) return undefined;
  return { ref, view, level, floor: floorHeights(b).get(ref.level) ?? 0 };
}

/** Where everything before the wall is cut away, in the site's coordinates. */
export function cutBefore(b: Building, { line, cut }: WallView): SectionLine {
  const at = (x: number): P2 => [
    line.at[0] + line.u[0] * x - line.v[0] * cut,
    line.at[1] + line.u[1] * x - line.v[1] * cut,
  ];
  return { a: toSite(b.place, at(0)), b: toSite(b.place, at(line.length)) };
}

/** The wall that goes with what's selected, or the first one of the kitchen, or of any room. */
export function suggestWall(session: Session): WallRef | undefined {
  const { level, levelId, buildingId } = session.place();
  if (!level || !levelId || !buildingId) return undefined;
  const s = session.selection.one();
  const mine =
    s && "level" in s && s.level === levelId && s.building === buildingId ? s : undefined;
  const ref = (v: WallView | undefined) => v && refOf(buildingId, levelId, v);
  if (mine?.kind === "item") {
    const i = level.items[mine.id];
    if (i) return ref(wallFor(level, [i.x, i.y], itemAxes(i).v));
  }
  if (mine?.kind === "opening") {
    const o = level.openings[mine.id];
    const w = o && openingAxes(level, o);
    if (o && w) {
      const out = outward(level, o) ?? [-w.u[1], w.u[0]];
      const p = onWall(w, o.at, 0);
      const inside: P2 = [p[0] - out[0] * 12, p[1] - out[1] * 12];
      return ref(wallFor(level, inside, [out[0], out[1]]));
    }
  }
  const all = wallViews(level);
  if (mine?.kind === "room") return ref(longest(all.filter((v) => v.room === mine.id)));
  if (mine?.kind === "wall") {
    const w = level.walls[mine.id];
    const [a, b] = [w && level.nodes[w.a], w && level.nodes[w.b]];
    if (a && b) return ref(wallFor(level, [(a.x + b.x) / 2, (a.y + b.y) / 2]));
  }
  const kitchen = all.filter((v) => level.rooms[v.room]?.use === "kitchen");
  return ref(longest(kitchen.length ? kitchen : all));
}
const longest = (all: readonly WallView[]) =>
  all.reduce<WallView | undefined>(
    (a, b) => (a && a.line.length >= b.line.length ? a : b),
    undefined,
  );

export function showWall(session: Session, ref: WallRef | undefined): void {
  const { ui } = session;
  if (!ref) {
    ui.notify("Draw a room first. Its walls can then be seen from inside.");
    return;
  }
  ui.setWall(ref);
  ui.viewRequests.emit({ kind: "wall" });
}

export function turnWall(session: Session, way: 1 | -1): void {
  const now = wallNow(session.place().variant, session.ui.wall());
  const next = now && turned(now.level, now.view, way);
  if (now && next) showWall(session, refOf(now.ref.building, now.ref.level, next));
}
