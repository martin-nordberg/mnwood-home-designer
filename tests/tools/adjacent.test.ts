import { describe, expect, test } from "bun:test";
import { flush } from "solid-js";
import type { Wall } from "../../src/model/types.ts";
import { drive } from "./drive.ts";

type D = ReturnType<typeof drive>;
type XY = [number, number];
/** An exterior wall is 7 in thick. */
const T = 7 / 12;
const near = { perPx: 0.1 }; // zoomed in: snapping reaches less than an inch

/** A 20 ft 2 in × 15 ft 2 in house: its walls aren't on the 6 in grid. */
const house = () => {
  const d = drive();
  d.use("room");
  d.drag([0, 0], [20 + 1 / 6, 15 + 1 / 6], { shift: true });
  return d;
};
const outline = (d: D) => {
  expect(d.graph().outlines).toHaveLength(1);
  return (d.graph().outlines[0] ?? []).map((p) => p.map((v) => v / 12));
};
const box = (d: D) => {
  const [xs, ys] = [outline(d).map((p) => p[0] as number), outline(d).map((p) => p[1] as number)];
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};
const walls = (d: D) => Object.values(d.level().walls);
const inside = (d: D) => {
  d.session.ui.setDrawing({ line: "inside" });
  flush();
};
const close = (got: number[], want: number[]) => {
  expect(got).toHaveLength(want.length);
  for (const [i, v] of want.entries()) expect(got[i]).toBeCloseTo(v, 6);
};

describe("a room beside another [WALL-06]", () => {
  // Wherever in the neighbor's wall the pointer is: outside face, middle or inside face.
  for (const [where, off] of [
    ["outside face", 0.02],
    ["middle", T / 2],
    ["inside face", T - 0.02],
    ["room, just past the inside face", T + 0.03],
  ] as const)
    test(`starts at the corner and lines up, aiming at the ${where}`, () => {
      const d = house();
      const [r, top] = [20 + 1 / 6, 15 + 1 / 6];
      d.drag([r - off, off], [32, top - off], near);
      expect(walls(d)).toHaveLength(7); // the wall between them is shared
      const [x0, y0, , y1] = box(d);
      close([x0 as number, y0 as number, y1 as number], [0, 0, top]);
      expect(outline(d)).toHaveLength(4); // no jogs
      expect(d.areas()).toHaveLength(2);
    });

  test("the far side of a wall that's lined up with shows a guide", () => {
    const d = house();
    d.use("wall");
    d.hover([30, 15 + 1 / 6 - T / 2], near);
    expect(d.shapes()).toContainEqual({ kind: "mark", at: [360, 182], snap: "line" });
    expect(d.shapes().some((s) => s.kind === "path" && s.style === "guide")).toBe(true);
  });
});

describe("drawing by the inside [WALL-14]", () => {
  test("a room's corners are its inside corners, and typed sizes its clear space", () => {
    const d = drive();
    d.use("room");
    inside(d);
    d.drag([0, 0], [12, 10]);
    expect(d.areas()[0]).toBeCloseTo(120, 6);
    close(box(d), [-T, -T, 12 + T, 10 + T]);
    d.click([20, 0]);
    d.hover([25, 5]);
    d.key("1");
    expect(d.enter("14", "11")).toBe(true);
    expect(d.areas()[1]).toBeCloseTo(154, 6);
  });

  test("beside another room, from its outside face and lined up with its inside", () => {
    const d = house();
    inside(d);
    const [r, top] = [20 + 1 / 6, 15 + 1 / 6];
    d.drag([r + 0.03, T + 0.03], [32, top - T + 0.03], near);
    expect(walls(d)).toHaveLength(7);
    expect(outline(d)).toHaveLength(4);
    close(box(d), [0, 0, 32 + T, top]);
    expect(d.areas()[0]).toBeCloseTo((32 - r) * (top - 2 * T), 6);
  });

  // From close up to so far out that a wall is thinner than the reach, on every side of the house.
  for (const perPx of [0.1, 0.5, 0.94, 1.3])
    test(`on each side of a house, at ${perPx} in for a pixel`, () => {
      const [r, top] = [20 + 1 / 6, 15 + 1 / 6];
      for (const [from, to] of [
        [
          [r, T],
          [32, top - T],
        ],
        [
          [0, T],
          [-12, top - T],
        ],
        [
          [T, top],
          [r - T, 27],
        ],
        [
          [T, 0],
          [r - T, -12],
        ],
      ] as [XY, XY][])
        for (const [a, b] of [
          [from, to],
          [to, from],
        ] as const) {
          const d = house();
          inside(d);
          d.drag(a, b, { perPx });
          expect(walls(d)).toHaveLength(7);
          expect(outline(d)).toHaveLength(4);
          expect(d.areas()).toHaveLength(2);
        }
    });

  test("indoors, it keeps the walls that are there and puts new ones around the space", () => {
    const d = house();
    inside(d);
    d.drag([T + 0.03, T + 0.03], [10, 8], near);
    expect(walls(d)).toHaveLength(6);
    expect(d.areas()).toHaveLength(2);
    expect(d.areas()[0]).toBeCloseTo((10 - T) * (8 - T), 6);
    expect(
      walls(d)
        .slice(4)
        .map((w) => [w.kind, w.line]),
    ).toEqual([
      ["interior", "center"],
      ["interior", "center"],
    ]);
  });

  test("a regular shape's width is its clear width", () => {
    const d = drive();
    d.use("room");
    inside(d);
    d.session.ui.setDrawing({ sides: 8 });
    d.drag([20, 20], [26, 20]);
    expect(d.areas()[0]).toBeCloseTo(8 * 36 * Math.tan(Math.PI / 8), 6);
  });

  const L: XY[] = [
    [0, 0],
    [20, 0],
    [20, 8],
    [12, 8],
    [12, 15],
    [0, 15],
  ];
  for (const [way, points] of [
    ["counter-clockwise", L],
    ["clockwise", [L[0], ...L.slice(1).reverse()] as XY[]],
  ] as const)
    test(`walls drawn ${way} by their inside corners`, () => {
      const d = drive();
      d.use("wall");
      inside(d);
      for (const p of [...points, points[0] as XY]) d.click(p);
      expect(walls(d)).toHaveLength(6);
      expect(d.areas()).toHaveLength(1);
      expect(d.areas()[0]).toBeCloseTo(12 * 15 + 8 * 8, 6);
      close(box(d), [-T, -T, 20 + T, 15 + T]);
      expect(outline(d)).toHaveLength(6);
      // Their line is the outside face, like walls drawn from outside.
      const xs = Object.values(d.level().nodes).map((n) => n.x / 12);
      expect(Math.min(...xs)).toBeCloseTo(-T, 6);
      for (let i = 0; i < 6; i++) d.undo();
      expect(walls(d)).toEqual([]);
    });

  test("each wall lies on the right side as soon as the line has turned", () => {
    const d = drive();
    d.use("wall");
    inside(d);
    for (const p of [
      [0, 0],
      [0, 15],
      [20, 15],
    ] as XY[])
      d.click(p);
    const segs = d.graph().segments;
    const faces = segs
      .flatMap((s) => [...s.leftFace, ...s.rightFace])
      .map((p) => p.map((v) => v / 12));
    expect(Math.min(...faces.map((p) => p[0] as number))).toBeCloseTo(-T, 6);
    expect(Math.max(...faces.map((p) => p[1] as number))).toBeCloseTo(15 + T, 6);
  });

  test("walls between two places on an existing one make an addition with its clear space", () => {
    const d = house();
    d.use("wall");
    inside(d);
    const r = 20 + 1 / 6;
    // From the top down or the bottom up, it's the same addition.
    for (const ys of [
      [3, 11],
      [11, 3],
    ] as const) {
      for (const p of [
        [r, ys[0]],
        [30, ys[0]],
        [30, ys[1]],
        [r, ys[1]],
      ] as XY[])
        d.click(p, near);
      expect(d.areas()).toHaveLength(2);
      expect(d.areas()[0]).toBeCloseTo((30 - r) * 8, 6);
      const on = Object.values(d.level().nodes).filter((n) => n.on !== undefined);
      expect(on).toHaveLength(2);
      for (let i = 0; i < 3; i++) d.undo();
      expect(d.areas()).toHaveLength(1);
      d.use("select");
      d.use("wall");
    }
  });

  test("X goes through the sides, also for rooms", () => {
    const d = drive();
    const seen: string[] = [];
    d.use("room");
    for (let i = 0; i < 3; i++) {
      d.key("x");
      seen.push(d.session.ui.drawing().line);
    }
    expect(seen).toEqual(["center", "inside", "auto"]);
  });
});

test("a wall that's dragged lines up face to face with one of another thickness [WALL-06]", () => {
  const d = house();
  d.use("wall");
  d.session.ui.setDrawing({ kind: "interior", line: "center" });
  d.drag([25, 6], [35, 6]);
  d.use("select");
  // Its upper face with the house's inside face: 14 ft 7 in up, less half its own 4 1/2 in.
  const face = 15 + 1 / 6;
  d.drag([30, 6], [30, face - 4.5 / 24 + 0.03], near);
  const w = walls(d).find((x: Wall) => x.kind === "interior") as Wall;
  expect((d.level().nodes[w.a]?.y ?? 0) / 12).toBeCloseTo(face - 4.5 / 24, 6);
  d.drag([30, face - 4.5 / 24], [30, 9]);
  const s = d.session;
  expect(s.store.canUndo()).toBe(true);
});
