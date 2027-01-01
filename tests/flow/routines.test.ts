import { describe, expect, test } from "bun:test";
import { demoHouse } from "../../src/app/demo.ts";
import { walkGrid } from "../../src/flow/grid.ts";
import { findRoute, type Spot, spotNear } from "../../src/flow/route.ts";
import {
  allStops,
  routineWays,
  stopName,
  stopsWay,
  usualRoutines,
} from "../../src/flow/routines.ts";
import { tightSpots } from "../../src/flow/tight.ts";
import { contours, trafficMap } from "../../src/flow/traffic.ts";
import type { Stop, Variant } from "../../src/model/types.ts";
import { drive } from "../tools/drive.ts";

const demo = () => {
  const d = demoHouse();
  return d.variants[d.variantOrder[0] as string] as Variant;
};
const v = demo();
const house = v.buildingOrder[0] as string;
const room = (id: string, level = "first"): Stop => ({ kind: "room", building: house, level, id });

describe("routines [FLOW-03]", () => {
  test("go from stop to stop, and say how far", () => {
    const one = stopsWay(v, [room("r1"), room("r4")]);
    const both = stopsWay(v, [room("r1"), room("r4"), room("r1")]);
    expect(one.length / 12).toBeGreaterThan(22);
    expect(one.length / 12).toBeLessThan(29);
    expect(both.length).toBeCloseTo(2 * one.length, -1);
    expect(one.tight).toEqual([]);
    expect(one.doors.map((d) => d.id)).toEqual(["o10", "o12"]);
  });

  test("go up the stairs", () => {
    const up = stopsWay(v, [room("r5"), room("r4", "second")]);
    expect(up.blocked).toBe(false);
    expect(up.doors.at(-1)?.level).toBe("second");
  });

  test("leave out what's gone", () => {
    const w = stopsWay(v, [room("r1"), room("gone"), room("r4")]);
    expect(w.stops.map((s) => !!s)).toEqual([true, false, true]);
    expect(w.legs).toHaveLength(1);
    expect(stopName(v, room("gone"))).toBeUndefined();
  });

  test("stops have names, and the usual routines fit the home", () => {
    const doors = allStops(v).find((g) => g.group === "Outside doors")?.stops ?? [];
    expect(doors.map((s) => stopName(v, s))).toContain("Outside door of Hall");
    const usual = usualRoutines(v);
    expect(usual.map((r) => r.name)).toEqual(["Getting up", "Groceries", "Guests"]);
    expect(usual[2]?.stops.map((s) => stopName(v, s))).toEqual([
      "Outside door of Hall",
      "Living room",
      "Dining room",
    ]);
    const ways = routineWays({ ...v, routines: Object.fromEntries(usual.map((r, i) => [i, r])) });
    for (const w of ways.values()) expect(w.blocked).toBe(false);
  });
});

test("a passage under 3 ft is a tight spot, and a door isn't [FLOW-02]", () => {
  const d = drive();
  d.use("room");
  d.drag([0, 0], [24, 12]);
  d.use("wall");
  d.click([12, 0]);
  d.click([12, 9]);
  d.key("Escape");
  const g = walkGrid(d.session.place().variant);
  const spot = (x: number, y: number) => spotNear(g, [x * 12, y * 12], 0) as Spot;
  const r = findRoute(g, spot(4, 2), spot(20, 2));
  const tight = r ? tightSpots(g, r) : [];
  expect(tight).toHaveLength(1);
  expect(tight[0]?.width).toBeGreaterThan(26);
  expect(tight[0]?.width).toBeLessThan(34);
});

describe("traffic [FLOW-04]", () => {
  test("is wider and has more bands where more is going on", () => {
    const g = walkGrid(v);
    const route = stopsWay(v, [room("r1"), room("r4")]).legs[0];
    if (!route) throw new Error("no way");
    const size = (times: number) => {
      const bands = trafficMap(g, [{ route, times }]).get(route.points[0]?.sheet as number) ?? [];
      const area = (bands[0]?.loops ?? []).reduce(
        (sum, l) =>
          sum +
          l.reduce((a, p, i) => {
            const q = l[(i + 1) % l.length] as typeof p;
            return a + (p[0] * q[1] - q[0] * p[1]) / 2;
          }, 0),
        0,
      );
      return { n: bands.length, area };
    };
    const [quiet, busy] = [size(1), size(14)];
    expect([quiet.n, busy.n]).toEqual([1, 3]);
    expect(busy.area).toBeGreaterThan(quiet.area * 1.4);
  });

  test("lines around a hill and a hole in it", () => {
    const [cols, rows] = [9, 9];
    const field = new Float32Array(81);
    for (let i = 0; i < 81; i++) {
      const d = Math.max(Math.abs((i % 9) - 4), Math.abs(Math.floor(i / 9) - 4));
      field[i] = d >= 1 && d <= 3 ? 1 : 0;
    }
    const loops = contours({ cols, rows, x: 0, y: 0, cell: 1 }, field, 0.5);
    const areas = loops
      .map((l) =>
        l.reduce((a, p, i) => {
          const q = l[(i + 1) % l.length] as typeof p;
          return a + (p[0] * q[1] - q[0] * p[1]) / 2;
        }, 0),
      )
      .sort((a, b) => a - b);
    expect(areas).toHaveLength(2);
    expect(areas[0]).toBeLessThan(0);
    expect(areas[1]).toBeCloseTo(48.5, 0);
  });
});
