import { describe, expect, test } from "bun:test";
import type { P2 } from "../../src/derive/wallGraph.ts";
import { newLevel } from "../../src/model/factory.ts";
import { type SnapInput, snapPoint, stepFor } from "../../src/plan/snap.ts";

/** One 20 ft wall along the bottom, and one going up at its right end. */
const level = newLevel("Test", {
  nodes: { a: { x: 0, y: 0 }, b: { x: 243, y: 0 }, c: { x: 243, y: 120 } },
  walls: {
    w: { a: "a", b: "b", kind: "interior", line: "center" },
    v: { a: "b", b: "c", kind: "interior", line: "center" },
  },
});
const snap = (raw: P2, more: Partial<SnapInput> = {}) =>
  snapPoint({ raw, level, tolerance: 5, step: 6, ...more });

describe("snapping [WALL-06]", () => {
  test("ends come first, then walls, and only as far as the tolerance", () => {
    expect(snap([240, 3])).toMatchObject({ point: [243, 0], kind: "node" });
    expect(snap([100, 4])).toMatchObject({ point: [102, 0], kind: "wall", wall: "w" });
    expect(snap([100, 14])).toMatchObject({ point: [102, 12], kind: "grid" });
  });
  test("points line up with other ends, also along a wall", () => {
    const s = snap([160, 118]);
    expect(s).toMatchObject({ point: [162, 120], kind: "line" });
    expect(s.guides).toEqual([{ from: [243, 120], to: [162, 120] }]);
    // Above the wall's end that isn't on the 6″ grid.
    expect(snap([244, 200])).toMatchObject({ point: [243, 198], kind: "line" });
    const on = snap([51, 2], { extra: [[50, 90]] });
    expect(on).toMatchObject({ point: [50, 0], kind: "wall" });
  });
  test("lines go straight or at 45°, with lengths on the step", () => {
    const from: P2 = [400, 300];
    expect(snap([451, 302], { from })).toMatchObject({ point: [450, 300] });
    const s = snap([452, 354], { from });
    expect(s.kind).toBe("angle");
    expect(Math.hypot(s.point[0] - 400, s.point[1] - 300)).toBeCloseTo(72, 9);
    expect(s.point[0] - 400).toBeCloseTo(s.point[1] - 300, 9);
    expect(snap([460, 330], { from }).kind).toBe("grid");
  });
  test("what's being moved doesn't catch itself", () => {
    const skip = { skipWalls: new Set(["w", "v"]) };
    expect(snap([240, 3], skip)).toMatchObject({ point: [240, 6], kind: "grid" });
  });
  test("a light pen takes finer steps [INPUT-03]", () => {
    expect([stepFor(6, false), stepFor(6, true), stepFor(1, true)]).toEqual([6, 1, 0.25]);
  });
});
