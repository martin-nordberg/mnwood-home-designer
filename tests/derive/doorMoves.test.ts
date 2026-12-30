import { describe, expect, test } from "bun:test";
import { type Move, moveOf, posed } from "../../src/derive/doorMoves.ts";
import type { Opening } from "../../src/model/types.ts";

const door = (o: Partial<Opening>): Opening => ({
  host: { wall: "w" },
  at: 0,
  width: 36,
  height: 80,
  sill: 0,
  type: "hinged",
  hinge: "start",
  swing: "left",
  ...o,
});
const at = (m: Move, open: number, x: number) => {
  const p = posed(m, open);
  return [p.x + x * Math.cos(p.turn), p.y + x * Math.sin(p.turn)] as const;
};
const leaves = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    x: [-18 + (36 / n) * i, -18 + (36 / n) * (i + 1)] as const,
  }));

describe("opening doors [VIEW-12]", () => {
  test("a hinged one turns about its hinge, to the side it swings to", () => {
    for (const hinge of ["start", "end"] as const)
      for (const swing of ["left", "right"] as const) {
        const m = moveOf(door({ hinge, swing }), leaves(1), 0, 2.25, false);
        const [edge, free] = hinge === "start" ? [-18, 18] : [18, -18];
        const [x, y] = at(m, 1, free);
        expect(Math.sign(y)).toBe(swing === "left" ? 1 : -1);
        expect(Math.abs(y)).toBeGreaterThan(30);
        expect(Math.abs(x - edge)).toBeLessThan(6);
        expect(at(m, 0, free)).toEqual([free, 0]);
      }
  });

  test("a folding one stays on its track", () => {
    for (const hinge of ["start", "end"] as const) {
      const [a, b] = [0, 1].map((i) =>
        moveOf(door({ type: "bifold", hinge }), leaves(2), i, 2, false),
      ) as [Move, Move];
      for (const open of [0.4, 1]) {
        const [p, q] = [at(a, open, 0), at(b, open, 0)];
        expect(p[0]).toBeCloseTo(q[0], 5);
        expect(p[1]).toBeCloseTo(q[1], 5);
        expect(at(hinge === "start" ? b : a, open, hinge === "start" ? 18 : -18)[1]).toBeCloseTo(0);
      }
    }
  });

  test("others slide or roll up", () => {
    const pocket = moveOf(door({ type: "pocket", hinge: "end" }), leaves(1), 0, 2, false);
    expect(posed(pocket, 1).x).toBeCloseTo(36);
    const p = posed(moveOf(door({ type: "garage" }), leaves(1), 0, 3, false), 1);
    expect(p.z + 80 * p.high).toBeCloseTo(80);
    expect(p.high).toBeLessThan(0.1);
  });
});
