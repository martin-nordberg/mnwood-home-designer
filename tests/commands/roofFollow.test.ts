/** Roofs adapt when the walls below change [ROOF-07]. */

import { describe, expect, test } from "bun:test";
import { planProblems } from "../../src/app/planProblems.ts";
import { addLevel } from "../../src/commands/levels.ts";
import { moveWall } from "../../src/commands/moveWall.ts";
import { forgetLost, updateRoofEdge } from "../../src/commands/roofs.ts";
import { deleteItems } from "../../src/commands/walls.ts";
import { levelGraph } from "../../src/derive/levelGraph.ts";
import { type RoofPlan, roofPlans } from "../../src/derive/roofs.ts";
import type { Building, Level, Variant } from "../../src/model/types.ts";
import { drive } from "../tools/drive.ts";

type Box = [[number, number], [number, number]];

function house(rooms: Box[], roofs: (Box | [number, number])[]) {
  const d = drive();
  d.use("room");
  for (const [a, b] of rooms) d.drag(a, b);
  d.use("roof");
  for (const r of roofs)
    if (typeof r[0] === "number") d.click(r as [number, number]);
    else d.drag(...(r as Box));
  const { store, place } = d.session;
  const building = place().buildingId as string;
  const variant = () => store.current().variants[store.currentVariant()] as Variant;
  const b = () => variant().buildings[building] as Building;
  const first = b().firstFloor;
  const level = () => b().levels[first] as Level;
  const list = () => [...roofPlans(b()).values()];
  return {
    d,
    b,
    building,
    first,
    level,
    list,
    store,
    problems: () => planProblems(variant()).map((p) => p.message),
    /** The wall whose outside is farthest that way. */
    wall(x: number, y: number) {
      const s = [...levelGraph(level()).segments].sort(
        (p, q) =>
          (q.from[0] + q.to[0] - p.from[0] - p.to[0]) * x +
          (q.from[1] + q.to[1] - p.from[1] - p.to[1]) * y,
      )[0];
      return s?.wall as string;
    },
    /** Moves it out by some feet, or in. */
    move(id: string, x: number, y: number) {
      const w = level().walls[id];
      const [a, z] = [level().nodes[w?.a as string], level().nodes[w?.b as string]];
      if (!a || !z) throw new Error("no wall");
      const l = Math.hypot(z.x - a.x, z.y - a.y);
      const by = ((-(z.y - a.y) * x + (z.x - a.x) * y) / l) * 12;
      const r = store.dispatch(moveWall, { building, level: first, id, by });
      if (!r.ok) throw new Error(r.error);
    },
    remove: (ids: string[]) =>
      store.dispatch(deleteItems, { building, level: first, walls: ids, openings: [] } as never),
  };
}

const span = (r: RoofPlan | undefined, axis: 0 | 1) => {
  const v = r?.edges.map((e) => e.a[axis] / 12) ?? [];
  return Math.max(...v) - Math.min(...v);
};
const kinds = (r: RoofPlan | undefined) =>
  r?.edges.map((e) => [e.spec.kind, e.spec.pitch].join(" ")).sort();

describe("a roof on the whole house", () => {
  test("gets wider with it, and keeps what was set for its edges", () => {
    const h = house(
      [
        [
          [0, 0],
          [40, 28],
        ],
      ],
      [[20, 14]],
    );
    const front = h.list()[0]?.edges.find((e) => e.spec.kind === "slope");
    const id = h.list()[0]?.id as string;
    const edge = front?.keys[0] as string;
    h.store.dispatch(updateRoofEdge, { building: h.building, id, edge, change: { pitch: 9 } });
    const before = kinds(h.list()[0]);
    h.move(h.wall(1, 0), 6, 0);
    expect(span(h.list()[0], 0)).toBeCloseTo(46, 0);
    expect(kinds(h.list()[0])).toEqual(before);
    expect(h.problems()).toEqual([]);
    h.store.undo();
    expect(span(h.list()[0], 0)).toBeCloseTo(40, 0);
  });

  test("stays when the house is made so small that its mark is outside", () => {
    const h = house(
      [
        [
          [0, 0],
          [40, 28],
        ],
      ],
      [[20, 14]],
    );
    h.move(h.wall(1, 0), -30, 0);
    expect(h.list()[0]?.result.ok).toBe(true);
    expect(span(h.list()[0], 0)).toBeCloseTo(10, 0);
    h.move(h.wall(1, 0), 30, 0);
    expect(kinds(h.list()[0])).toEqual(["gable 6", "gable 6", "slope 6", "slope 6"]);
  });

  test("tells about an edge whose wall is gone, until that's accepted", () => {
    const h = house(
      [
        [
          [0, 0],
          [40, 28],
        ],
        [
          [40, 0],
          [60, 14],
        ],
      ],
      [[20, 14]],
    );
    const right = h.wall(1, 0);
    const r = h.list()[0];
    const e = r?.edges.find((x) => x.keys.includes(right));
    const at = { building: h.building, id: r?.id as string };
    h.store.dispatch(updateRoofEdge, {
      ...at,
      edge: e?.keys[0] as string,
      change: { type: "gable", pitch: 4 },
    });
    h.remove([right]);
    expect(h.list()[0]?.result.ok).toBe(true);
    expect(h.problems()).toEqual(["Roof: an edge lost its settings, as the wall is gone"]);
    h.store.dispatch(forgetLost, at);
    expect(h.problems()).toEqual([]);
  });

  test("moves up when a level is put on top, with its settings", () => {
    const h = house(
      [
        [
          [0, 0],
          [40, 28],
        ],
      ],
      [[20, 14]],
    );
    const id = h.list()[0]?.id as string;
    const e = h.list()[0]?.edges.find((x) => x.spec.kind === "slope");
    const args = { building: h.building, id, edge: e?.keys[0] as string };
    h.store.dispatch(updateRoofEdge, { ...args, change: { pitch: 10 } });
    const before = kinds(h.list()[0]);
    h.store.dispatch(addLevel, {
      building: h.building,
      id: "up",
      name: "Second",
      at: "top",
      walls: true,
    });
    expect(h.list()[0]?.level).toBe("up");
    expect(kinds(h.list()[0])).toEqual(before);
    expect(h.problems()).toEqual([]);
  });
});

describe("roofs drawn for parts of it", () => {
  test("a wing's roof goes along with its walls", () => {
    const h = house(
      [
        [
          [0, 0],
          [40, 24],
        ],
        [
          [12, -16],
          [28, 0],
        ],
      ],
      [
        [
          [0, 0],
          [40, 24],
        ],
        [
          [12, -16],
          [28, 0],
        ],
      ],
    );
    h.move(h.wall(0, -1), 0, -4);
    const [main, wing] = h.list();
    expect(span(wing, 1)).toBeCloseTo(20, 0);
    expect(span(main, 1)).toBeCloseTo(24, 0);
    h.move(h.wall(1, 0), 5, 0);
    expect(span(h.list()[0], 0)).toBeCloseTo(45, 0);
    expect(span(h.list()[1], 0)).toBeCloseTo(16, 0);
  });

  test("a porch keeps its depth when the house comes forward", () => {
    const h = house(
      [
        [
          [0, 0],
          [40, 24],
        ],
      ],
      [
        [20, 12],
        [
          [10, -8],
          [30, 0],
        ],
      ],
    );
    const porch = () => h.list().find((r) => !r.covers);
    const front = () => Math.min(...(porch()?.edges.map((e) => e.a[1] / 12) ?? []));
    const [depth, y] = [span(porch(), 1), front()];
    h.move(h.wall(0, -1), 0, -3);
    expect(span(porch(), 1)).toBeCloseTo(depth, 3);
    expect(front()).toBeCloseTo(y - 3, 3);
    expect(porch()?.edges.filter((e) => e.against)).toHaveLength(1);
  });
});
