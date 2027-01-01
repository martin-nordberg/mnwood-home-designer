import { describe, expect, test } from "bun:test";
import { flush } from "solid-js";
import { demoHouse } from "../../src/app/demo.ts";
import { deletePlatform, updatePlatform } from "../../src/commands/platforms.ts";
import { setGround } from "../../src/commands/structure.ts";
import { outdoorPieces } from "../../src/derive/land.ts";
import { platformPlans } from "../../src/derive/platforms.ts";
import { stairPlan } from "../../src/derive/stairs.ts";
import { polygonArea } from "../../src/derive/wallGraph.ts";
import { walkGrid } from "../../src/flow/grid.ts";
import { findRoute, type Route, type Spot, spotNear } from "../../src/flow/route.ts";
import type { Building, Variant } from "../../src/model/types.ts";
import { drive } from "./drive.ts";

/** The sample house is 40 ft by 28, with its front door 20 ft along. */
const start = () => {
  const d = drive(demoHouse());
  const { store, ui } = d.session;
  const variant = () => store.current().variants[store.currentVariant()] as Variant;
  const id = variant().buildingOrder[0] as string;
  const house = () => variant().buildings[id] as Building;
  d.session.store.dispatch(setGround, { id, above: 30 });
  flush();
  const plan = () =>
    [...platformPlans(house()).values()][0] as NonNullable<unknown> as ReturnType<
      typeof platformPlans
    > extends ReadonlyMap<string, infer P>
      ? P
      : never;
  const draw = (what: Parameters<typeof ui.setDrawing>[0]) => {
    ui.setDrawing(what);
    flush();
    d.use("platform");
  };
  return { ...d, variant, house, id, plan, draw };
};

describe("porches, decks and balconies [SITE-07]", () => {
  test("a porch goes against the house, with a roof on columns, in one undo step", () => {
    const d = start();
    d.draw({ platform: "porch", porchRoof: "hip" });
    d.drag([0, -8], [40, 0]);
    const p = d.plan();
    expect(Object.keys(d.house().roofs).length).toBe(Object.keys(demoRoofs()).length + 1);
    expect(p.open.length).toBe(3);
    expect(p.platform.name).toBe("Porch");
    // An odd number of bays along the front, and one column on each side.
    expect(p.columns.filter((c) => c.at[1] < -80).length).toBe(6);
    expect(p.ceiling).toBeDefined();
    expect(p.columns.every((c) => c.top < (p.ceiling as number))).toBe(true);
    d.undo();
    expect(Object.keys(d.house().platforms)).toEqual([]);
    expect(Object.keys(d.house().roofs).length).toBe(Object.keys(demoRoofs()).length);
  });

  test("its roof goes along when it's resized, and with it when it's deleted", () => {
    const d = start();
    const before = Object.keys(d.house().roofs).length;
    d.draw({ platform: "porch", porchRoof: "shed" });
    d.drag([10, -8], [30, 0]);
    const was = polygonArea(d.plan().outline);
    d.use("select");
    d.drag([20, -8], [20, -10]);
    expect(polygonArea(d.plan().outline) - was).toBeCloseTo(20 * 2 * 144, 0);
    const roof = Object.values(d.house().roofs).at(-1);
    expect(roof && "points" in roof.outline && roof.outline.points).toEqual(
      d.plan().platform.points,
    );
    const { dispatch } = d.session.store;
    dispatch(deletePlatform, { building: d.id, id: d.plan().id });
    expect(Object.keys(d.house().roofs).length).toBe(before);
  });

  test("steps end at its edge, in front of the door, and the railing leaves room", () => {
    const d = start();
    d.draw({ platform: "porch", porchRoof: "hip" });
    d.drag([0, -8], [40, 0]);
    const { id, platform } = d.plan();
    d.session.store.dispatch(updatePlatform, { building: d.id, id, change: { railing: true } });
    flush();
    d.session.ui.setDrawing({ stair: "outdoor" });
    flush();
    d.use("stairs");
    d.click([20.5, -10]);
    const [stair] = Object.keys(d.house().stairs).slice(-1) as [string];
    const s = stairPlan(d.house(), stair);
    expect(s?.flush).toBe(true);
    expect(s?.top).toBe(platform.z);
    expect(s?.stair.x).toBeCloseTo(240, 1);
    // No railing across them.
    const across = d.plan().rails.filter(({ a, b }) => a[1] < -80 && a[0] < 240 && b[0] > 240);
    expect(across).toEqual([]);
    // One walks up them to the front door.
    const grid = walkGrid(d.variant());
    const near = (x: number, y: number) => spotNear(grid, [x, y]) as Spot;
    const route = findRoute(grid, near(240, -400), near(240, 120)) as Route;
    expect(route).toBeDefined();
    // Straight up, and not around to another door.
    expect(route.length).toBeLessThan(620);
    // Raising the house keeps them at the porch.
    d.session.store.dispatch(setGround, { id: d.id, above: 48 });
    expect(stairPlan(d.house(), stair)?.flush).toBe(true);
  });

  test("a wraparound porch is drawn corner by corner", () => {
    const d = start();
    d.draw({ platform: "porch", porchRoof: "hip" });
    for (const p of [
      [0, 0],
      [0, -8],
      [48, -8],
      [48, 28],
      [40, 28],
      [40, 0],
      [0, 0],
    ] as [number, number][])
      d.click(p);
    const p = d.plan();
    expect(p.outline.length).toBe(6);
    expect(p.open.length).toBe(4);
    expect(p.columns.length).toBeGreaterThan(8);
    // None stands against the house.
    expect(p.columns.some((c) => c.at[0] > 0 && c.at[0] < 480 && c.at[1] > -60)).toBe(false);
  });

  test("a deck has posts to the ground, and a balcony above holds up no roof", () => {
    const d = start();
    d.draw({ platform: "deck" });
    d.drag([5, 28], [25, 40]);
    const level = d.plan().platform.level;
    const ids = outdoorPieces(d.variant(), d.house(), level).map((p) => p.id);
    expect(ids.filter((i) => i.includes(":support:")).length).toBeGreaterThanOrEqual(4);
    expect(d.plan().platform.railing).toBe(true);
    expect(d.plan().columns).toEqual([]);
    expect(d.plan().newels.length).toBeGreaterThan(2);
  });
});

const demoRoofs = () => {
  const design = demoHouse();
  const v = design.variants[design.variantOrder[0] as string] as Variant;
  return (v.buildings[v.buildingOrder[0] as string] as Building).roofs;
};

describe("the roof over a porch", () => {
  test("a gable looks away from the house, and its end is closed", () => {
    const d = start();
    d.draw({ platform: "porch", porchRoof: "gable" });
    d.drag([14, -7], [26, 0]);
    const p = d.plan();
    expect(p.gables.length).toBe(1);
    const top = Math.max(...(p.gables[0]?.outline.map((q) => q[1]) ?? []));
    expect(top - (p.ceiling as number)).toBeGreaterThan(24);
  });

  test("a balcony over a porch is held up by the porch's columns", () => {
    const d = start();
    d.draw({ platform: "porch", porchRoof: "none" });
    d.drag([14, -7], [26, 0]);
    expect(d.plan().columns).toEqual([]);
    const second = d.house().levelOrder[1] as string;
    d.session.ui.choose(d.id, second);
    flush();
    d.draw({ platform: "balcony" });
    d.drag([14, -7], [26, 0]);
    expect(d.plan().columns.length).toBeGreaterThanOrEqual(4);
  });
});
