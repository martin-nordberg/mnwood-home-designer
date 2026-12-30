/** Stairs [STAIR-01, STAIR-02, STAIR-06]. */

import { describe, expect, test } from "bun:test";
import { planProblems } from "../../src/app/planProblems.ts";
import { addLevel } from "../../src/commands/levels.ts";
import { updateRoom } from "../../src/commands/roomEdits.ts";
import { deleteStairs, type StairChange, updateStair } from "../../src/commands/stairs.ts";
import { deleteLevel, updateLevel } from "../../src/commands/structure.ts";
import { besideLevel } from "../../src/derive/beside.ts";
import { levelPieces } from "../../src/derive/pieces.ts";
import { inStair, stairPlan } from "../../src/derive/stairs.ts";
import { createManifoldKernel } from "../../src/geometry/kernel/manifold.ts";
import { buildSolid, type SolidMesh } from "../../src/geometry/solids.ts";
import type { Building, Level, Variant } from "../../src/model/types.ts";
import { levelPrimitives } from "../../src/plan/primitives.ts";
import { drive } from "./drive.ts";

const k = await createManifoldKernel();

/** Two stories of 40 × 28 ft, with the lower one being edited. */
function house() {
  const d = drive();
  d.use("room");
  d.drag([0, 0], [40, 28]);
  const { store, place, ui } = d.session;
  const building = place().buildingId as string;
  const variant = () => store.current().variants[store.currentVariant()] as Variant;
  const b = () => variant().buildings[building] as Building;
  const first = b().firstFloor;
  store.dispatch(addLevel, { building, id: "up", name: "Second", at: "top", walls: true });
  const go = (level: string) => {
    ui.choose(building, level);
    d.use("stairs");
  };
  go(first);
  return {
    d,
    b,
    building,
    first,
    store,
    go,
    ids: () => Object.keys(b().stairs),
    plan: (id = Object.keys(b().stairs)[0] as string) => {
      const p = stairPlan(b(), id);
      if (!p) throw new Error("no stair");
      return p;
    },
    pieces: (id: string) => levelPieces(b().levels[id] as Level, besideLevel(b(), id)),
    prims: (id: string) => levelPrimitives(b().levels[id] as Level, besideLevel(b(), id)),
    change: (change: StairChange) =>
      store.dispatch(updateStair, {
        building,
        id: Object.keys(b().stairs)[0] as string,
        change,
      }),
    problems: () => planProblems(variant()).map((p) => p.message),
  };
}

/** Square inches of the faces that look straight up, by surface. */
function tops(m: SolidMesh, slot: number): number {
  let sum = 0;
  const p = m.positions;
  for (let i = 0; i < p.length; i += 9) {
    if (m.slots[i / 3] !== slot || (m.normals[i + 2] as number) < 0.99) continue;
    const at = (j: number) => p[i + j] as number;
    sum += ((at(3) - at(0)) * (at(7) - at(1)) - (at(4) - at(1)) * (at(6) - at(0))) / 2;
  }
  return sum;
}

describe("the steps [STAIR-01]", () => {
  test("as many as the height needs, each the same", () => {
    const h = house();
    h.d.click([10, 5]);
    const p = h.plan();
    // 8 ft of room and 1 ft of floor.
    expect(p.top).toBe(108);
    expect(p.steps).toBe(14);
    expect(p.rise * p.steps).toBeCloseTo(108);
    expect(p.treads).toHaveLength(13);
    expect(p.path.at(-1)?.[1]).toBeCloseTo((p.path[0]?.[1] as number) + 130);
    h.store.dispatch(updateLevel, { building: h.building, id: h.first, ceiling: 108 });
    expect(h.plan().steps).toBe(16);
    h.store.undo();
    expect(h.plan().steps).toBe(14);
    h.store.undo();
    expect(h.ids()).toEqual([]);
  });

  test("three shapes, turning either way, all arriving at the floor above", () => {
    const h = house();
    h.d.click([20, 5]);
    for (const shape of ["straight", "L", "U"] as const)
      for (const turn of ["left", "right"] as const) {
        h.change({ shape, turn });
        const p = h.plan();
        expect(p.treads).toHaveLength(13);
        const zs = p.treads.map((t) => t.z);
        zs.forEach((z, i) => {
          expect(z).toBeCloseTo((i + 1) * p.rise);
        });
        const [a, z] = [p.path[0], p.path.at(-1)] as [[number, number], [number, number]];
        const side = Math.sign(Math.round(z[0] - a[0]));
        expect(side).toBe(shape === "straight" ? 0 : turn === "left" ? -1 : 1);
        for (const s of h.pieces(h.first).filter((x) => x.item?.kind === "stair")) {
          const m = buildSolid(k, s.spec);
          expect(m.positions.length).toBeGreaterThan(0);
        }
      }
  });

  test("the landing goes where one says, and never past the ends", () => {
    const h = house();
    h.d.click([20, 5]);
    h.change({ shape: "L", split: 3 });
    expect(h.plan().flights.map((f) => f.risers)).toEqual([3, 11]);
    h.change({ split: 40 });
    expect(h.plan().flights.map((f) => f.risers)).toEqual([13, 1]);
  });

  test("it starts from a sunken floor", () => {
    const h = house();
    h.d.click([20, 5]);
    const id = Object.keys((h.b().levels[h.first] as Level).rooms)[0] as string;
    h.store.dispatch(updateRoom, { building: h.building, level: h.first, id, floorOffset: -18 });
    expect(h.plan()).toMatchObject({ bottom: -18, top: 108, steps: 17 });
  });
});

describe("the opening above [STAIR-02]", () => {
  test("is where there's less than 6′ 8″ of headroom, over the full width", () => {
    const h = house();
    h.d.click([20, 5]);
    for (const shape of ["straight", "L", "U"] as const) {
      h.change({ shape });
      const p = h.plan();
      for (const t of p.treads)
        for (const q of t.corners) {
          const mid = t.corners.reduce((s, c) => [s[0] + c[0] / 4, s[1] + c[1] / 4], [0, 0]);
          const near = [q[0] + (mid[0] - q[0]) * 0.02, q[1] + (mid[1] - q[1]) * 0.02] as const;
          expect(inStair([near[0], near[1]], p.well)).toBe(96 - t.z < 80);
        }
    }
  });

  test("cuts the floor above and the ceiling below", () => {
    const h = house();
    const slab = () => {
      const s = h.pieces("up").find((p) => p.id.startsWith("room:"));
      return tops(buildSolid(k, s?.spec ?? { prisms: [] }), 0);
    };
    const whole = slab();
    h.d.click([20, 5]);
    // Of 13 steps, the first two have headroom.
    expect(whole - slab()).toBeCloseTo(36 * 110, 0);
    const ceiling = h.pieces(h.first).find((p) => p.id.startsWith("ceiling:"));
    expect(ceiling?.spec.ceiling?.less).toHaveLength(1);
    h.change({ shape: "U" });
    expect(whole - slab()).toBeGreaterThan(36 * 110);
  });

  test("both plans show it, with an arrow up and one down", () => {
    const h = house();
    h.d.click([20, 5]);
    const words = (id: string) =>
      h.prims(id).flatMap((p) => (p.id.startsWith("stair:") && p.kind === "text" ? [p.text] : []));
    expect(words(h.first)).toEqual(["Up"]);
    expect(words("up")).toEqual(["Down"]);
    expect(h.prims(h.first).some((p) => p.id.endsWith(":high") && p.style === "dashed")).toBe(true);
  });
});

describe("one under the other [STAIR-06]", () => {
  test("a basement stair takes its place from the one above, until it's moved", () => {
    const h = house();
    h.d.click([20, 5]);
    const [main] = h.ids() as [string];
    const { building, store } = h;
    store.dispatch(addLevel, { building, id: "low", name: "Basement", at: "bottom", walls: true });
    h.go("low");
    h.d.click([20, 9]);
    const low = h.ids().find((id) => id !== main) as string;
    expect(h.b().stairs[low]?.under).toBe(main);
    expect(h.plan(low).path).toEqual(h.plan(main).path);
    store.dispatch(updateStair, { building, id: main, change: { x: 300, shape: "U" } });
    expect(h.plan(low).path).toEqual(h.plan(main).path);
    // The first floor shows the way up and the way down.
    const texts = h.prims(h.first).flatMap((p) => (p.kind === "text" ? [p.text] : []));
    expect(texts).toContain("Up");
    expect(texts).toContain("Down");
    store.dispatch(updateStair, { building, id: low, change: { x: 200 } });
    expect(h.b().stairs[low]).toMatchObject({ x: 200, shape: "U" });
    expect(h.b().stairs[low]?.under).toBeUndefined();
    expect(h.plan(main).stair.x).toBe(300);
  });

  test("one put above a basement stair is followed too, and deleting it moves nothing", () => {
    const h = house();
    const { building, store } = h;
    h.d.click([20, 5]);
    const [low] = h.ids() as [string];
    store.dispatch(addLevel, { building, id: "attic", name: "Attic", at: "top", walls: true });
    h.go("up");
    h.d.click([20, 9]);
    const top = h.ids().find((id) => id !== low) as string;
    expect(h.b().stairs[low]?.under).toBe(top);
    const path = h.plan(low).path;
    store.dispatch(deleteStairs, { building, ids: [top] });
    expect(h.ids()).toEqual([low]);
    expect(h.b().stairs[low]?.under).toBeUndefined();
    expect(h.plan(low).path).toEqual(path);
  });
});

describe("railings [STAIR-03]", () => {
  const rails = (h: ReturnType<typeof house>, level: string) =>
    h.pieces(level).filter((p) => p.id.includes(":rail:"));

  test("both free sides have one, and a side against a wall doesn't", () => {
    const h = house();
    h.d.click([20, 5]);
    expect(rails(h, h.first).map((p) => p.id.split(":")[4])).toEqual(["left", "right"]);
    // Against the wall on its left.
    h.d.use("select");
    h.d.drag([20, 8], [2.2, 8]);
    expect(h.plan().stair.x - 18).toBeCloseTo(7);
    expect(rails(h, h.first).map((p) => p.id.split(":")[4])).toEqual(["right"]);
    h.change({ sides: { left: "railing", right: "open" } });
    expect(rails(h, h.first).map((p) => p.id.split(":")[4])).toEqual(["left"]);
  });

  test("they follow the steps, at the same height over each", () => {
    const h = house();
    h.d.click([20, 5]);
    const [rail] = rails(h, h.first);
    const m = buildSolid(k, rail?.spec ?? { prisms: [] });
    const top = (x: number) => {
      let z = 0;
      for (let i = 0; i < m.positions.length; i += 3)
        if (Math.abs((m.positions[i] as number) - x) < 2.4)
          z = Math.max(z, m.positions[i + 2] as number);
      return z;
    };
    const { rise } = h.plan();
    // The newels, at the first step and the last.
    expect(top(1.75)).toBeCloseTo(rise * 1.175 + 39);
    expect(top(130 - 1.75)).toBeCloseTo(rise * 13.825 + 39);
  });

  test("the opening above is guarded, except where one steps off", () => {
    const h = house();
    h.d.click([20, 5]);
    expect(rails(h, "up")).toHaveLength(3);
    expect(rails(h, "up")[0]?.item).toMatchObject({ kind: "stair", level: h.first });
    h.change({ shape: "U" });
    const sides = rails(h, "up").length;
    expect(sides).toBeGreaterThan(3);
    // Nothing stands across the top of the stairs.
    const p = h.plan();
    const end = p.path.at(-1) as [number, number];
    for (const r of rails(h, "up")) {
      const length = Math.max(...r.spec.prisms.flatMap((q) => q.outline[0] ?? []).map((q) => q[0]));
      for (let t = 0; t < length; t += 2) {
        const q = [r.at[0] + Math.cos(r.angle) * t, r.at[1] + Math.sin(r.angle) * t] as const;
        expect(Math.hypot(q[0] - end[0], q[1] - end[1])).toBeGreaterThan(16);
      }
    }
    // A landing has one on its free sides.
    expect(rails(h, h.first).some((r) => r.id.includes("landing"))).toBe(true);
  });
});

describe("outdoor steps [STAIR-05]", () => {
  test("go up to a door from outside, down to the ground", () => {
    const h = house();
    h.d.use("door");
    h.d.click([20, 0.2]);
    h.d.session.ui.setDrawing({ stair: "outdoor" });
    h.d.use("stairs");
    h.d.click([20.5, -1.5]);
    const p = h.plan();
    expect(p.stair).toMatchObject({ drop: 12, angle: 90, width: 48 });
    expect(p.to).toBeUndefined();
    expect(p.steps).toBe(2);
    expect(p.treads.map((t) => t.z)).toEqual([-6, 0]);
    // The last one is against the wall's outside.
    expect(p.path.at(-1)?.[1]).toBeCloseTo(0);
    const door = Object.values((h.b().levels[h.first] as Level).openings)[0];
    expect(p.path[0]?.[0]).toBeCloseTo(door?.at as number);
    expect(h.pieces(h.first).some((x) => x.id.includes(":rail:"))).toBe(false);
    h.change({ drop: 40 });
    expect(h.plan().steps).toBe(6);
    // They reach farther out, and still end at the door.
    expect(h.plan().path.at(-1)?.[1]).toBeCloseTo(0);
    expect(h.pieces(h.first).filter((x) => x.id.includes(":rail:"))).toHaveLength(2);
    expect(h.problems()).toEqual([]);
    const words = h.prims(h.first).flatMap((x) => (x.kind === "text" ? [x.text] : []));
    expect(words).toContain("Down");
    // They need no level above.
    h.store.dispatch(deleteLevel, { building: h.building, id: "up" });
    expect(h.ids()).toHaveLength(1);
  });
});

describe("placing and moving", () => {
  test("its side goes against a wall, and dragging gives the way up", () => {
    const h = house();
    // The wall's inside face is 7 in from its outside.
    h.d.drag([2.3, 20], [2.4, 10]);
    const p = h.plan();
    expect(p.stair.angle).toBe(270);
    expect(p.stair.x - 18).toBeCloseTo(7);
    h.d.use("select");
    h.d.drag([p.stair.x / 12, 15], [p.stair.x / 12 + 10, 15], { shift: true });
    expect(h.plan().stair.x).toBeCloseTo(p.stair.x + 120);
    h.d.key("r");
    expect(h.plan().stair.angle).toBe(0);
  });

  test("on the level above it's picked in its opening", () => {
    const h = house();
    h.d.click([20, 5]);
    h.go("up");
    h.d.use("select");
    h.d.click([20, 10]);
    expect(h.d.session.selection.one()).toMatchObject({ kind: "stair", level: h.first });
    h.d.click([20, 5.5]);
    expect(h.d.session.selection.one()?.kind).toBe("room");
  });

  test("the top level has nowhere to go; deleting a level takes its stairs", () => {
    const h = house();
    h.go("up");
    h.d.click([20, 5]);
    expect(h.ids()).toEqual([]);
    expect(h.d.notices().join()).toContain("need a level above");
    h.go(h.first);
    h.d.click([20, 5]);
    expect(h.problems()).toEqual([]);
    h.store.dispatch(deleteLevel, { building: h.building, id: "up" });
    expect(h.ids()).toEqual([]);
    h.store.undo();
    expect(h.ids()).toHaveLength(1);
  });
});
