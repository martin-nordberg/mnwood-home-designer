import { describe, expect, test } from "bun:test";
import type { P2 } from "../../src/derive/wallGraph.ts";
import {
  findWall,
  furnished,
  refOf,
  turned,
  wallFor,
  wallViews,
} from "../../src/derive/wallViews.ts";
import { drive } from "../tools/drive.ts";

function room(...corners: P2[]) {
  const d = drive();
  d.session.ui.setDrawing({ line: "inside" });
  if (corners.length === 2) {
    d.use("room");
    d.drag([...(corners[0] as P2)], [...(corners[1] as P2)]);
  } else {
    d.use("wall");
    for (const c of [...corners, corners[0] as P2]) d.click([...c]);
  }
  return d;
}

describe("walls from inside their room [VIEW-03]", () => {
  test("a room has four, clockwise as one turns to the right", () => {
    const d = room([0, 0], [14, 10]);
    const level = d.level();
    const all = wallViews(level);
    expect(all).toHaveLength(4);
    const back = wallFor(level, [84, 100], [0, 1]);
    if (!back) throw new Error();
    expect(back.name).toEndWith(", back wall");
    expect(back.line.length).toBeCloseTo(168);
    expect(back.line.u[0]).toBeCloseTo(1);
    expect(back.x[0]).toBeCloseTo(0);
    expect(back.x[1]).toBeCloseTo(168);
    expect(back.z).toEqual([0, level.ceiling]);
    let v = back;
    const seen = [1, 2, 3, 4].map(() => {
      v = turned(level, v, 1) ?? v;
      return v.name.split(", ")[1];
    });
    expect(seen).toEqual(["right wall", "front wall", "left wall", "back wall"]);
    expect(turned(level, back, -1)?.name).toEndWith("left wall");
  });

  test("it's cut before the cabinets, and never beyond the room", () => {
    const d = room([0, 0], [14, 10]);
    const cut = () => wallFor(d.level(), [84, 100], [0, 1])?.cut as number;
    const bare = cut();
    d.use("cabinet");
    d.session.ui.setDrawing({ cabinet: "base" });
    d.hover([7, 9.5]);
    d.click([7, 9.5]);
    expect(cut()).toBeGreaterThanOrEqual(bare);
    expect(cut()).toBeGreaterThan(24);
    const v = wallFor(d.level(), [84, 100], [0, 1]);
    expect(v && furnished(d.level(), v)).toBe(true);
    const across = turned(d.level(), v as NonNullable<typeof v>, 1);
    expect(across && furnished(d.level(), across)).toBe(false);
    const closet = room([0, 0], [6, 2]);
    expect(wallFor(closet.level(), [36, 12], [0, 1])?.cut).toBeCloseTo(23.5);
  });

  test("in an L, a view is as wide as the room where it's cut", () => {
    // The front part is 20 wide; the back part, on the left, 8.
    const d = room([0, 0], [20, 0], [20, 10], [8, 10], [8, 18], [0, 18]);
    const level = d.level();
    const fronts = wallViews(level).filter((v) => v.name.includes("back wall"));
    expect(fronts.map((v) => Math.round(v.line.length)).sort((a, b) => a - b)).toEqual([96, 144]);
    const [long] = fronts.filter((v) => v.line.length > 100);
    // Facing the 12 ft wall, the opening to the back part is on the left.
    expect(long?.x[0]).toBeCloseTo(-96);
    expect(long?.x[1]).toBeCloseTo(144);
  });

  test("a wall is found again after it moved", () => {
    const d = room([0, 0], [14, 10]);
    const v = wallFor(d.level(), [84, 100], [0, 1]);
    if (!v) throw new Error();
    const ref = refOf("b", "l", v);
    d.use("select");
    d.drag([7, 10.1], [7, 12.1]);
    const now = findWall(d.level(), ref);
    expect(now?.name).toBe(v.name);
    expect((now?.line.at[1] ?? 0) - v.line.at[1]).toBeCloseTo(24, 0);
  });
});
