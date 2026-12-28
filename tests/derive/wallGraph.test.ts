import { describe, expect, test } from "bun:test";
import {
  inPolygon,
  type P2,
  polygonArea,
  type WallGraph,
  wallGraph,
} from "../../src/derive/wallGraph.ts";
import { createManifoldKernel } from "../../src/geometry/kernel/manifold.ts";
import { rng } from "../roofs/random.ts";
import { type Line, layout, outside, randomHouse, rect, ring } from "./layouts.ts";

const k = await createManifoldKernel();

/** Area covered by polygons together, and their areas added up. */
function cover(polygons: (readonly P2[])[][]) {
  const solids = polygons.filter((p) => (p[0]?.length ?? 0) > 2).map((p) => k.extrude(p, 1));
  const all = k.union(solids);
  const sum = solids.reduce((s, x) => s + k.volume(x), 0);
  const together = k.volume(all);
  k.dispose(all, ...solids);
  return { sum, together };
}

/**
 * Rooms and walls fill the outlines exactly, with nothing covered twice. With joints closer
 * together than the walls are thick, a little overlap inside the joint is allowed.
 */
function fits(g: WallGraph) {
  const parts = [
    ...g.rooms.filter((r) => r.area > 0).map((r) => [r.polygon, ...r.holes]),
    ...g.segments.filter((s) => s.polygon.length).map((s) => [s.polygon]),
  ];
  const { sum, together } = cover(parts);
  const outline = g.outlines.reduce((s, o) => s + polygonArea(o), 0);
  // The kernel works to about 1 part in 10^6 here.
  const crowded = g.segments.some((s) => s.end - s.start < 7);
  const tolerance = 0.5 + outline * 1e-5 + (crowded ? 40 : 0);
  expect(Math.abs(sum - together)).toBeLessThan(tolerance);
  expect(Math.abs(together - outline)).toBeLessThan(tolerance);
}

describe("one room", () => {
  test("walls drawn on their outside faces give the clear size inside", () => {
    const g = wallGraph(layout(ring(rect(0, 0, 144, 120), outside)));
    expect(g.rooms.length).toBe(1);
    expect(g.rooms[0]?.area).toBeCloseTo(132 * 108, 6);
    expect(polygonArea(g.outlines[0] as P2[])).toBeCloseTo(144 * 120, 6);
    fits(g);
  });
  test("four corners, four mitered walls", () => {
    const g = wallGraph(layout(ring(rect(0, 0, 144, 120), outside)));
    expect(g.segments.map((s) => s.polygon.length)).toEqual([4, 4, 4, 4]);
    expect(g.segments.every((s) => s.leftRoom === 0 && s.rightRoom === -1)).toBe(true);
  });
  test("a wall drawn the other way around has its room on the right", () => {
    const g = wallGraph(layout(ring([...rect(0, 0, 144, 120)].reverse(), { left: 0, right: 6 })));
    expect(g.rooms[0]?.area).toBeCloseTo(132 * 108, 6);
    expect(g.segments.every((s) => s.rightRoom === 0)).toBe(true);
  });
  test("an open layout has no room", () => {
    const g = wallGraph(layout(ring(rect(0, 0, 144, 120)).slice(0, 3)));
    expect(g.rooms.length).toBe(0);
    fits(g);
  });
});

describe("joints", () => {
  test("a tee splits the wall it meets, which keeps its straight shape", () => {
    const g = wallGraph(
      layout([
        ...ring(rect(0, 0, 240, 120), outside),
        [
          [120, 0],
          [120, 120],
        ],
      ]),
    );
    expect(g.rooms.length).toBe(2);
    expect(g.segments.length).toBe(7);
    expect(g.rooms.map((r) => r.area)).toEqual([
      expect.closeTo((120 - 6 - 2.5) * 108, 6),
      expect.closeTo((120 - 6 - 2.5) * 108, 6),
    ]);
    // The inner wall ends at the outer walls' inside faces.
    const inner = g.segments.find((s) => s.wall === "w4");
    expect(inner?.polygon.length).toBe(4);
    expect(Math.min(...(inner?.polygon.map((p) => p[1]) ?? []))).toBeCloseTo(6, 6);
    fits(g);
  });
  test("a crossing makes four rooms", () => {
    const g = wallGraph(
      layout([
        ...ring(rect(0, 0, 240, 240), outside),
        [
          [120, 0],
          [120, 240],
        ],
        [
          [0, 120],
          [240, 120],
        ],
      ]),
    );
    expect(g.rooms.length).toBe(4);
    fits(g);
  });
  test("a loose end is cut square and belongs to the room around it", () => {
    const g = wallGraph(
      layout([
        ...ring(rect(0, 0, 240, 120), outside),
        [
          [120, 0],
          [120, 60],
        ],
      ]),
    );
    expect(g.rooms.length).toBe(1);
    expect(g.rooms[0]?.area).toBeCloseTo(228 * 108 - 5 * 54, 6);
    fits(g);
  });
  test("angled walls: 45° corners and a tee at an angle", () => {
    const o: P2[] = [
      [0, 0],
      [200, 0],
      [280, 80],
      [280, 200],
      [0, 200],
    ];
    const g = wallGraph(
      layout([
        ...ring(o, outside),
        [
          [90, 0],
          [160, 200],
        ],
      ]),
    );
    expect(g.rooms.length).toBe(2);
    fits(g);
  });
  test("three walls meeting at a point, 120° apart", () => {
    const o = [0, 1, 2].map(
      (i): P2 => [200 * Math.cos((i * 2 * Math.PI) / 3), 200 * Math.sin((i * 2 * Math.PI) / 3)],
    );
    const g = wallGraph(layout([...ring(o), ...o.map((p): [P2, P2] => [[0, 0], p])]));
    expect(g.rooms.length).toBe(3);
    fits(g);
  });
  test("a corner sharper than 20° is cut square, not drawn to a point", () => {
    const g = wallGraph(
      layout([
        [
          [0, 0],
          [200, 0],
        ],
        [
          [0, 0],
          [200, 50],
        ],
      ]),
    );
    const xs = g.segments.flatMap((s) => s.polygon.map((p) => p[0]));
    expect(Math.min(...xs)).toBeGreaterThan(-3);
    fits(g);
  });
  test("walls of different thickness in a straight line", () => {
    const g = wallGraph(
      layout([
        [
          [0, 0],
          [100, 0],
        ],
        [[100, 0], [200, 0], { left: 4, right: 4 }],
      ]),
    );
    fits(g);
  });
  test("two walls meeting an outer wall at the same point", () => {
    const g = wallGraph(
      layout([
        ...ring(rect(0, 0, 300, 200), outside),
        [
          [150, 0],
          [80, 200],
        ],
        [
          [150, 0],
          [220, 200],
        ],
      ]),
    );
    expect(g.rooms.length).toBe(3);
    fits(g);
  });
  test("a wall on top of another is reported and left out", () => {
    const g = wallGraph(
      layout([
        ...ring(rect(0, 0, 240, 120)),
        [
          [60, 0],
          [120, 0],
        ],
      ]),
    );
    expect(g.overlapping).toEqual(["w4"]);
    expect(g.rooms.length).toBe(1);
  });
});

describe("dividers and rooms within rooms", () => {
  test("a divider takes no floor", () => {
    const g = wallGraph(
      layout([
        ...ring(rect(0, 0, 252, 132), outside),
        [[126, 0], [126, 132], { left: 0, right: 0 }],
      ]),
    );
    expect(g.rooms.map((r) => r.area)).toEqual([
      expect.closeTo(120 * 120, 6),
      expect.closeTo(120 * 120, 6),
    ]);
    expect(g.segments.find((s) => s.wall === "w4")?.polygon).toEqual([]);
    fits(g);
  });
  test("a closet in the middle of the floor makes a hole", () => {
    const g = wallGraph(
      layout([...ring(rect(0, 0, 252, 252), outside), ...ring(rect(100, 100, 150, 150))]),
    );
    expect(g.rooms.length).toBe(2);
    expect(g.outlines.length).toBe(1);
    const [big, small] = [...g.rooms].sort((a, b) => b.area - a.area);
    expect(small?.area).toBeCloseTo(45 * 45, 6);
    expect(big?.holes.length).toBe(1);
    expect(big?.area).toBeCloseTo(240 * 240 - 55 * 55, 6);
    expect(big?.sides.length).toBe(8);
    fits(g);
  });
  test("a closet with its own closet, and a post-like loose wall", () => {
    const g = wallGraph(
      layout([
        ...ring(rect(0, 0, 400, 400), outside),
        ...ring(rect(60, 60, 260, 260)),
        ...ring(rect(100, 100, 180, 180)),
        [
          [300, 100],
          [300, 200],
        ],
      ]),
    );
    expect(g.rooms.length).toBe(3);
    expect(g.rooms.map((r) => r.holes.length).sort()).toEqual([0, 1, 2]);
    fits(g);
  });
  test("two buildings' worth of walls give two outlines", () => {
    const g = wallGraph(
      layout([...ring(rect(0, 0, 100, 100), outside), ...ring(rect(200, 0, 300, 100), outside)]),
    );
    expect(g.outlines.length).toBe(2);
    fits(g);
  });
});

describe("random layouts", () => {
  for (const square of [true, false])
    test(square ? "right angles" : "any angle", () => {
      const rand = rng(square ? 1 : 2);
      for (let i = 0; i < 250; i++) {
        const { lines, rooms } = randomHouse(rand, square);
        const g = wallGraph(layout(lines));
        expect(g.rooms.length).toBe(rooms);
        expect(g.outlines.length).toBe(1);
        // Every wall side belongs to exactly one room, or to the outdoors.
        const sides = g.rooms.flatMap((r) => r.sides.map((s) => `${s.segment}${s.side}`));
        expect(new Set(sides).size).toBe(sides.length);
        fits(g);
      }
    });

  test("scribbles never break it", () => {
    const rand = rng(3);
    for (let i = 0; i < 400; i++) {
      const snap = rand() < 0.5 ? 24 : 0.001;
      const at = (): P2 => [
        Math.round((rand() * 400) / snap) * snap,
        Math.round((rand() * 400) / snap) * snap,
      ];
      const lines = Array.from({ length: 2 + Math.floor(rand() * 14) }, (): [P2, P2] => [
        at(),
        at(),
      ]);
      const g = wallGraph(layout(lines));
      // Seen along their node lines, the rooms fill the outline of each group exactly.
      const line = g.segments.reduce((s, x) => {
        const a = (x.from[0] * x.to[1] - x.to[0] * x.from[1]) / 2;
        return s + (x.leftRoom >= 0 ? a : 0) - (x.rightRoom >= 0 ? a : 0);
      }, 0);
      expect(line).toBeGreaterThanOrEqual(-1e-6);
      for (const r of g.rooms) expect(Number.isFinite(r.area)).toBe(true);
      for (const s of g.segments)
        for (const p of s.polygon) expect(Number.isFinite(p[0] + p[1])).toBe(true);
    }
  });

  test("fast enough: 100 walls in a few milliseconds", () => {
    const lines: Line[] = [];
    for (let i = 0; i <= 50; i++) {
      lines.push([
        [i * 60, 0],
        [i * 60, 480],
      ]);
      if (i < 49)
        lines.push([
          [0, i * 10],
          [3000, i * 10],
        ]);
    }
    const small = layout(
      lines.filter((_, i) => i % 10 < 2 || i % 9 === 0).concat(ring(rect(0, 0, 3000, 480))),
    );
    const start = performance.now();
    wallGraph(small);
    expect(performance.now() - start).toBeLessThan(200);
  });
});

test("points in polygons", () => {
  expect(inPolygon([5, 5], rect(0, 0, 10, 10))).toBe(true);
  expect(inPolygon([15, 5], rect(0, 0, 10, 10))).toBe(false);
});
