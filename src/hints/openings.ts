/** Doors that hit something, and windows that something covers [HINT-01]. */

import { FIXTURES } from "../data/fixtures.ts";
import { isWindow, openingKind } from "../data/openings.ts";
import { onRun, placedUnits } from "../derive/cabinetRuns.ts";
import { runAreas } from "../derive/cabinetShape.ts";
import { itemCorners } from "../derive/items.ts";
import { onWall, openingAxes, outward, toWall } from "../derive/openings.ts";
import { roofHeight } from "../derive/roofLines.ts";
import { roofPlans } from "../derive/roofs.ts";
import { inSwing, swingPoints, swingsOf } from "../derive/swing.ts";
import { inPolygon, type P2 } from "../derive/wallGraph.ts";
import { floorHeights } from "../model/levels.ts";
import type { CabinetRun, Fixture, Item, Level } from "../model/types.ts";
import { boxAround, type Hint, type LevelRule, near } from "./hint.ts";

type Solid = CabinetRun | Fixture;
const solids = (level: Level) =>
  Object.entries(level.items).flatMap(([id, i]: [string, Item]): [string, Solid][] =>
    i.type === "size" ? [] : [[id, i]],
  );
const nameOf = (i: Solid) =>
  i.type === "fixture" ? `the ${FIXTURES[i.kind].name.toLowerCase()}` : "a cabinet";

/** Free on both sides of a doorway. */
const STEP = 18;

export const doorHints: LevelRule = ({ level, item }) => {
  const out: Hint[] = [];
  const things = solids(level).map(([id, i]) => {
    const areas = runAreas(i);
    return { id, i, areas, box: boxAround(areas.flat()) };
  });
  const doors = Object.entries(level.openings).flatMap(([id, o]) =>
    isWindow(o.type) || o.sill > 20 ? [] : [{ id, o, swings: swingsOf(level, o) }],
  );
  const swept = doors.map(({ swings }) => {
    const points = swings.flatMap(swingPoints);
    return { points, box: boxAround(points) };
  });
  doors.forEach(({ id, o }, n) => {
    const name = openingKind(o.type).name;
    const { points, box } = swept[n] as (typeof swept)[number];
    const hits = (areas: P2[][], list: readonly P2[]) =>
      list.some((p) => areas.some((a) => inPolygon(p, a)));
    for (const [k, other] of doors.slice(0, n).entries())
      if (
        near(box, (swept[k] as (typeof swept)[number]).box, 3) &&
        points.some((p) => other.swings.some((s) => inSwing(s, p)))
      )
        out.push({
          kind: "door",
          message: `${name}: opens into another door`,
          items: [item("opening", id), item("opening", other.id)],
        });
    const w = openingAxes(level, o);
    const front: P2[] = [];
    for (let x = 3; w && x < o.width - 2; x += 3)
      for (let d = 2; d <= STEP; d += 4)
        front.push(
          onWall(w, o.at - o.width / 2 + x, w.left + d),
          onWall(w, o.at - o.width / 2 + x, w.right - d),
        );
    const around = boxAround([...points, ...front]);
    for (const { id: other, i, areas, box: its } of things) {
      if (i.z > o.height || !near(around, its)) continue;
      const swung = hits(areas, points);
      if (!swung && !hits(areas, front)) continue;
      out.push({
        kind: "door",
        message: swung ? `${name}: opens into ${nameOf(i)}` : `${name}: ${nameOf(i)} is in the way`,
        items: [item("opening", id), item("item", other)],
      });
    }
  });
  return out;
};

/** What stands against a wall is this near to it. */
const AGAINST = 3;

export const windowHints: LevelRule = ({ level, b, id: levelId, beside, item }) => {
  const things = solids(level).flatMap(([id, i]) =>
    (i.type === "fixture"
      ? [itemCorners(i)]
      : placedUnits(i).map(({ x, unit }) =>
          [x, x + unit.width].flatMap((k) => [onRun(i, k, 0), onRun(i, k, i.depth)]),
        )
    ).map((corners) => ({ id, i, corners })),
  );
  const floor = floorHeights(b).get(levelId) ?? 0;
  const own = new Set((beside.covers ?? []).map((r) => r.id));
  const roofs = [...roofPlans(b).values()];
  return Object.entries(level.openings).flatMap(([id, o]): Hint[] => {
    const w = isWindow(o.type) ? openingAxes(level, o) : undefined;
    if (!w) return [];
    const name = openingKind(o.type).name;
    const [from, to, top] = [o.at - o.width / 2, o.at + o.width / 2, o.sill + o.height];
    const covers = things.find(({ i, corners }) => {
      if (i.z + i.height < o.sill + 1 || i.z > top - 1) return false;
      const at = corners.map((p) => toWall(w, p));
      const [x, y] = [at.map((p) => p[0]), at.map((p) => p[1])];
      if (Math.max(...x) < from + 1 || Math.min(...x) > to - 1) return false;
      const near = (d: number) => d > -1 && d < AGAINST;
      return near(Math.min(...y) - w.left) || near(w.right - Math.max(...y));
    });
    if (covers)
      return [
        {
          kind: "window",
          message: `${name}: ${nameOf(covers.i)} covers part of it`,
          items: [item("opening", id), item("item", covers.id)],
        },
      ];
    const out = outward(level, o);
    if (!out) return [];
    const left = out[0] * -w.u[1] + out[1] * w.u[0] > 0;
    // A roof that comes down in front of the window, or a lower one that rises in front of it.
    const cut = roofs.some((r) =>
      [from + 1, o.at, to - 1].some((x) => {
        const h = roofHeight(r, onWall(w, x, left ? w.left + AGAINST : w.right - AGAINST));
        return (
          h !== undefined &&
          h > floor + o.sill + 1 &&
          (h - (r.body?.thickness ?? 0) < floor + top - 1 ||
            (!own.has(r.id) && r.bearing < floor + top - 1))
        );
      }),
    );
    return cut
      ? [
          {
            kind: "window",
            message: `${name}: a roof cuts across it`,
            items: [item("opening", id)],
          },
        ]
      : [];
  });
};
