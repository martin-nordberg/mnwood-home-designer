import { describe, expect, test } from "bun:test";
import { faceArea, type P2, type SolverEdge, solveRoof } from "../../src/geometry/roofs/solve.ts";
import { GABLE, openSides, randomEdges, randomOutline, rng, slope } from "./random.ts";

const rect = (w: number, d: number): P2[] => [
  [0, 0],
  [w, 0],
  [w, d],
  [0, d],
];
const solve = (outline: P2[], edges: SolverEdge[], extra = {}) =>
  solveRoof({ outline, edges, base: 0, ...extra });
const ok = (r: ReturnType<typeof solveRoof>) => {
  if (!r.ok) throw new Error(`${r.reason}: ${r.message}`);
  return r;
};
const L: P2[] = [
  [0, 0],
  [480, 0],
  [480, 240],
  [240, 240],
  [240, 480],
  [0, 480],
];

describe("simple roofs", () => {
  test("hip roof on a rectangle: four faces, one level ridge", () => {
    const r = ok(solve(rect(480, 240), Array(4).fill(slope(6))));
    expect(r.faces.length).toBe(4);
    expect(r.top).toBeCloseTo(60, 6);
    expect(r.faces.map((f) => f.loops[0]?.length).sort()).toEqual([3, 3, 4, 4]);
  });
  test("gable roof: two slopes and two upright triangles", () => {
    const r = ok(solve(rect(480, 240), [slope(6), GABLE, slope(6), GABLE]));
    expect(r.top).toBeCloseTo(60, 6);
    const gables = r.faces.filter((f) => f.speed === 0);
    expect(gables.length).toBe(2);
    for (const g of gables) expect(g.loops[0]?.length).toBe(3);
  });
  test("shed roof: one slope", () => {
    const r = ok(solve(rect(480, 240), [slope(3), GABLE, GABLE, GABLE]));
    expect(r.top).toBeCloseTo(60, 6);
    expect(r.faces.filter((f) => f.speed > 0).length).toBe(1);
  });
  test("saltbox: two pitches put the ridge off center", () => {
    const r = ok(solve(rect(480, 240), [slope(12), GABLE, slope(4), GABLE]));
    expect(r.top).toBeCloseTo(60, 6); // 60 in from one side, 180 from the other
  });
  test("gambrel and mansard: a steep pitch, then a shallow one", () => {
    const two: SolverEdge = {
      steps: [
        { z: 0, speed: 12 / 24 },
        { z: 96, speed: 12 / 6 },
      ],
    };
    const g = ok(solve(rect(480, 240), [two, GABLE, two, GABLE]));
    expect(g.top).toBeCloseTo(96 + (120 - 48) / 2, 6);
    expect(g.faces.filter((f) => f.speed > 0).length).toBe(4);
    const m = ok(solve(rect(480, 240), Array(4).fill(two)));
    expect(m.faces.filter((f) => f.speed > 0).length).toBe(8);
  });
  test("a square hip comes to a point", () => {
    const r = ok(solve(rect(240, 240), Array(4).fill(slope(12))));
    expect(r.faces.every((f) => f.loops[0]?.length === 3)).toBe(true);
  });
  test("a higher eave starts later", () => {
    const r = ok(solve(rect(480, 240), [slope(6), GABLE, slope(6, 24), GABLE]));
    expect(r.top).toBeCloseTo(72, 6);
  });
  test("a flat top stops the sweep", () => {
    const r = ok(solve(rect(480, 240), Array(4).fill(slope(12)), { cap: 48 }));
    const top = r.faces.find((f) => f.edge === -2);
    expect(top && faceArea(top)).toBeCloseTo((480 - 96) * (240 - 96), 3);
  });
});

describe("outlines with inside corners", () => {
  test("L hip: one valley, both wings the same height", () => {
    const r = ok(solve(L, Array(6).fill(slope(6))));
    expect(r.faces.length).toBe(6);
    expect(r.top).toBeCloseTo(60, 6);
  });
  test("L with gable ends", () => {
    const r = ok(solve(L, [slope(6), GABLE, slope(6), slope(6), GABLE, slope(6)]));
    expect(r.faces.filter((f) => f.speed === 0).length).toBe(2);
  });
  test("T, U, Z and plus shapes", () => {
    const shapes: P2[][] = [
      [
        [0, 0],
        [600, 0],
        [600, 200],
        [400, 200],
        [400, 450],
        [200, 450],
        [200, 200],
        [0, 200],
      ],
      [
        [0, 0],
        [600, 0],
        [600, 400],
        [420, 400],
        [420, 180],
        [180, 180],
        [180, 400],
        [0, 400],
      ],
      [
        [0, 0],
        [300, 0],
        [300, 200],
        [500, 200],
        [500, 420],
        [200, 420],
        [200, 220],
        [0, 220],
      ],
      [
        [200, 0],
        [400, 0],
        [400, 200],
        [600, 200],
        [600, 400],
        [400, 400],
        [400, 600],
        [200, 600],
        [200, 400],
        [0, 400],
        [0, 200],
        [200, 200],
      ],
    ];
    for (const s of shapes)
      for (const p of [4, 6, 12]) ok(solve(s, Array(s.length).fill(slope(p))));
  });
  test("neighbors in line with different pitches make an upright step", () => {
    const o: P2[] = [
      [0, 0],
      [240, 0],
      [480, 0],
      [480, 240],
      [0, 240],
    ];
    const r = ok(solve(o, [slope(6), slope(9), GABLE, slope(6), GABLE]));
    expect(r.faces.some((f) => f.edge === -1)).toBe(true);
  });
  test("edges that can't close are named", () => {
    const r = solve(rect(480, 240), Array(4).fill(GABLE));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.reason).toBe("open");
      expect(r.edges).toEqual([0, 1, 2, 3]);
    }
  });
});

describe("random roofs", () => {
  test("convex hips match the lowest of the edges' planes", () => {
    const rand = rng(7);
    for (let k = 0; k < 150; k++) {
      const n = 3 + Math.floor(rand() * 7);
      const o = Array.from({ length: n }, (_, i) => {
        const a = ((i + 0.6 * rand()) / n) * 2 * Math.PI;
        return [Math.cos(a) * 300, Math.sin(a) * 200] as const;
      });
      const edges = randomEdges(rand, n, "pitches");
      const r = ok(solve(o, edges));
      for (const p of r.faces.flatMap((f) => f.loops.flat())) {
        const low = Math.min(
          ...o.map((a, i) => {
            const b = o[(i + 1) % n] as P2;
            const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
            const dist = ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l;
            return dist / (edges[i]?.steps[0]?.speed ?? 1);
          }),
        );
        expect(Math.abs(p[2] - low)).toBeLessThan(0.02);
      }
    }
  });

  for (const kind of ["star", "steps", "grid", "nudged"] as const)
    for (const mix of ["same", "pitches", "gables", "all"] as const)
      test(`${kind} outlines, ${mix}`, () => {
        const rand = rng(100);
        const bad: string[] = [];
        for (let k = 0; k < 400; k++) {
          const o = randomOutline(rand, kind);
          const e = randomEdges(rand, o.length, mix);
          const r = solve(o, e);
          if (!r.ok && r.reason === "open") continue;
          if (!r.ok) bad.push(`#${k} ${r.message} ${JSON.stringify(o)} ${JSON.stringify(e)}`);
          else if (openSides(r, 0)) bad.push(`#${k} open sides: ${openSides(r, 0)}`);
        }
        if (bad.length) console.log(kind, mix, bad.length, bad[0]);
        expect(bad.length).toBe(0);
      });
});
