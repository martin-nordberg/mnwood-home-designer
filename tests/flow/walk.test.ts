import { describe, expect, test } from "bun:test";
import { demoHouse } from "../../src/app/demo.ts";
import { placeBuilding, setGround } from "../../src/commands/structure.ts";
import { heightAt, type Sheet, walkGrid } from "../../src/flow/grid.ts";
import { findRoute, type Spot, spotNear, walk } from "../../src/flow/route.ts";
import type { Variant } from "../../src/model/types.ts";
import { drawCabin } from "../homes/cabin.test.ts";
import { drive } from "../tools/drive.ts";

const demo = () => {
  const d = demoHouse();
  return d.variants[d.variantOrder[0] as string] as Variant;
};
const grid = walkGrid(demo());
const UP = 108;
const spot = (x: number, y: number, z = 0, g = grid) => spotNear(g, [x * 12, y * 12], z) as Spot;
const route = (a: Spot, b: Spot, g = grid) => findRoute(g, a, b);
const z = (p: Spot, g = grid) => heightAt(g.sheets[p.sheet] as Sheet, [p.x, p.y]);

describe("the walk grid [FLOW-01]", () => {
  test("rooms are open, walls aren't, and a narrow place has little clearance", () => {
    const s = grid.sheets[0] as Sheet;
    const clear = (x: number, y: number) => {
      const c = Math.floor((x * 12 - s.x) / s.cell) + Math.floor((y * 12 - s.y) / s.cell) * s.cols;
      return Number.isNaN(s.floor[c]) ? -1 : (s.clear[c] as number);
    };
    expect(clear(16, 3)).toBe(-1);
    // The middle of the living room: about 7 ft to the nearest walls.
    expect(clear(8, 7)).toBeGreaterThan(75);
    expect(clear(8, 7)).toBeLessThan(84);
    expect(clear(1.2, 7)).toBeLessThan(13);
  });

  test("a size rectangle is in the way", () => {
    const d = drive();
    d.use("room");
    d.drag([0, 0], [20, 12]);
    const v = () => d.session.place().variant;
    const before = route(
      spot(2, 6, 0, walkGrid(v())),
      spot(18, 6, 0, walkGrid(v())),
      walkGrid(v()),
    );
    d.use("furniture");
    d.click([10, 6]);
    const g = walkGrid(v());
    const after = route(spot(2, 6, 0, g), spot(18, 6, 0, g), g);
    expect(before?.length).toBeCloseTo(16 * 12, -1);
    expect(after?.points.length).toBeGreaterThan(before?.points.length as number);
    expect(after?.length).toBeGreaterThan((before?.length as number) + 8);
  });
});

describe("routes [FLOW-01]", () => {
  test("go through the doors, not the walls", () => {
    const r = route(spot(8, 7), spot(32, 6));
    // The living room's opening to the hall, then the study's door.
    expect(r?.doors.map((d) => d.id)).toEqual(["o10", "o12"]);
    expect(r?.length).toBeGreaterThan(24 * 12);
    expect(r?.length).toBeLessThan(27 * 12);
    expect(r?.points.length).toBeLessThan(12);
  });

  test("climb the stairs", () => {
    const r = route(spot(8, 7), spot(32, 9, UP));
    expect(r?.doors.at(-1)?.level).toBe("second");
    expect(r && z(r.points.at(-1) as Spot)).toBeCloseTo(UP);
    expect(r?.points.some((p) => grid.sheets[p.sheet]?.kind === "stair")).toBe(true);
    const back = route(spot(32, 9, UP), spot(8, 7));
    expect(back?.length).toBeCloseTo(r?.length as number, -1.5);
  });

  test("lead out of the front door and into the garage", () => {
    const garage = spotNear(grid, [54 * 12 + 120, 6 * 12 + 160], -12) as Spot;
    expect(grid.sheets[garage.sheet]?.building).toBe("garage");
    const r = route(spot(8, 7), garage);
    expect(r?.points.some((p) => grid.sheets[p.sheet]?.kind === "outside")).toBe(true);
    expect(r?.doors.at(-1)?.building).toBe("garage");
  });

  test("there's none into a room without a door", () => {
    const d = drive();
    d.use("room");
    d.drag([0, 0], [20, 12]);
    d.use("wall");
    d.drag([10, 0], [10, 12]);
    const g = walkGrid(d.session.place().variant);
    expect(route(spot(5, 6, 0, g), spot(15, 6, 0, g), g)).toBeUndefined();
  });

  test("the sample house takes little time", () => {
    const v = demo();
    let t = performance.now();
    const g = walkGrid(v);
    const built = performance.now() - t;
    t = performance.now();
    for (let i = 0; i < 5; i++) route(spot(8, 7, 0, g), spot(32, 23, UP, g), g);
    console.log(
      `grid ${built.toFixed(0)} ms, route ${((performance.now() - t) / 5).toFixed(0)} ms`,
    );
    expect(built).toBeLessThan(400);
  });
});

describe("walking [VIEW-12]", () => {
  const go = (at: Spot, dx: number, dy: number, steps: number) => {
    let p = at;
    for (let i = 0; i < steps; i++) p = walk(grid, p, dx, dy);
    return p;
  };

  test("walls stop you, and you slide along them", () => {
    const west = go(spot(8, 7), -2, 0, 200);
    expect(west.x).toBeGreaterThan(11.9);
    expect(west.x).toBeLessThan(20);
    const slid = go(west, -2, -1, 60);
    expect(slid.y).toBeLessThan(west.y - 20);
    expect(slid.x).toBeLessThan(20);
  });

  test("you walk through a doorway", () => {
    const at = go(spot(8, 7), 2, 0, 80);
    expect(at.x).toBeGreaterThan(17 * 12);
  });

  test("you walk up the stairs, and down again", () => {
    const foot = spot(22.3, 8.5);
    const up = go(foot, 0, 2, 110);
    expect(z(up)).toBeCloseTo(UP);
    expect(grid.sheets[up.sheet]?.level).toBe("second");
    expect(z(go(up, 0, -2, 140))).toBeCloseTo(0);
  });

  test("you walk out of the front door", () => {
    const at = go(spot(20, 2), 0, -2, 80);
    expect(grid.sheets[at.sheet]?.kind).toBe("outside");
    expect(z(at)).toBe(-12);
  });
});

test("outdoor steps can be climbed wherever they stand", () => {
  const stuck: string[] = [];
  for (const above of [12, 24, 36])
    for (let shift = 0; shift < 6; shift++) {
      const h = drawCabin();
      const { store, building } = h;
      store.dispatch(setGround, { id: building, above });
      const [id] = Object.keys(h.b().stairs) as [string];
      store.dispatch(placeBuilding, { id: building, place: { x: shift, y: shift * 1.7 } });
      if (h.b().stairs[id]?.drop !== above) stuck.push(`drop ${above}`);
      if (!h.walkTo([12, 9], 0, [12, -14])) stuck.push(`${above}″ high, moved ${shift}″`);
    }
  expect(stuck).toEqual([]);
});
