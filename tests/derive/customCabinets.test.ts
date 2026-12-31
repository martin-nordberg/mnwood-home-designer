import { describe, expect, test } from "bun:test";
import { cabinetLook } from "../../src/derive/cabinetParts.ts";
import { offsetLine, outlineOf } from "../../src/derive/cabinetShape.ts";
import { removePart, sizePart, splitPart } from "../../src/derive/frontEdit.ts";
import { type Board, boardsMesh } from "../../src/geometry/boards.ts";
import type { CustomShape, FrontNode } from "../../src/model/types.ts";

const box: Board = { at: [0, 0], u: [1, 0], x: [0, 10], y: [0, 10], z: [0, 10], slot: 1 };

/** From the mesh's triangles; right only if it's closed and faces outward everywhere. */
function volume(b: Board) {
  const { positions: p, normals: n } = boardsMesh([b]);
  let sum = 0;
  for (let i = 0; i < p.length; i += 9) {
    const [a, c, d] = [0, 3, 6].map((k) => [...p.slice(i + k, i + k + 3)]) as number[][] as [
      number[],
      number[],
      number[],
    ];
    const [e, f] = [c, d].map((q) => q.map((v, k) => v - (a[k] as number))) as [number[], number[]];
    const x = [0, 1, 2].map(
      (k) =>
        (e[(k + 1) % 3] as number) * (f[(k + 2) % 3] as number) -
        (e[(k + 2) % 3] as number) * (f[(k + 1) % 3] as number),
    );
    // The way the corners go agrees with the normal.
    expect(x.reduce((s, v, k) => s + v * (n[i + k] as number), 0)).toBeGreaterThanOrEqual(-1e-3);
    sum += a.reduce((s, v, k) => s + v * (x[k] as number), 0) / 6;
  }
  return sum;
}

describe("boards that planes cut", () => {
  test("stay closed, with the right volume", () => {
    expect(volume(box)).toBeCloseTo(1000, 3);
    // Half of it, across the diagonal.
    expect(volume({ ...box, cuts: [[1, 0, 1, 10]] })).toBeCloseTo(500, 3);
    // A corner off.
    expect(volume({ ...box, cuts: [[1, 1, 1, 27]] })).toBeCloseTo(1000 - 27 / 6, 3);
    // Two cuts, on a turned board that isn't at the origin.
    const turned: Board = { ...box, at: [5, 5], u: [0, 1], cuts: [[0, 0, 1, 4]] };
    expect(volume(turned)).toBeCloseTo(400, 3);
  });

  test("what's all in front of a plane is gone, and what's behind is whole", () => {
    expect(boardsMesh([{ ...box, cuts: [[1, 0, 0, -1]] }]).positions).toHaveLength(0);
    expect(volume({ ...box, cuts: [[1, 0, 0, 11]] })).toBeCloseTo(1000, 3);
  });
});

const area = (p: readonly (readonly [number, number])[]) =>
  p.reduce((s, a, i) => {
    const b = p[(i + 1) % p.length] as readonly [number, number];
    return s + (a[0] * b[1] - a[1] * b[0]) / 2;
  }, 0);

test("outlines of cut ends and corner cabinets", () => {
  expect(area(outlineOf(undefined, 30, 24))).toBeCloseTo(720);
  expect(area(outlineOf({ ends: { left: { along: 12, back: 12 } } }, 30, 24))).toBeCloseTo(648);
  for (const side of ["left", "right"] as const) {
    const corner = outlineOf({ corner: { side, leg: 36 } }, 36, 24);
    expect(corner).toHaveLength(5);
    // A square of 36 without the triangle in front.
    expect(area(corner)).toBeCloseTo(36 * 36 - 72);
  }
});

test("a line moved out keeps its distances, around corners and at jogs", () => {
  const line = offsetLine([
    { a: [0, 0], b: [10, 0], by: 1 },
    { a: [10, 0], b: [20, 0], by: 1 },
    { a: [20, 0], b: [20, -10], by: 0 },
    { a: [20, -10], b: [30, -10], by: 2 },
  ]);
  expect(line).toEqual([
    [0, -1],
    [20, -1],
    [20, -12],
    [30, -12],
  ]);
});

test("a sloped top cuts every board under it, doors and all", () => {
  const shape: CustomShape = { top: { left: 40, right: 80, back: 40 } };
  const { boards } = cabinetLook(
    {
      kind: "tall",
      width: 40,
      height: 80,
      depth: 20,
      z: 0,
      toe: true,
      style: { door: "shaker", front: "overlay" },
      shape,
    },
    { fill: "door" },
  );
  const { positions } = boardsMesh(boards);
  for (let i = 0; i < positions.length; i += 3)
    expect(positions[i + 2] as number).toBeLessThan(40 + (positions[i] as number) + 0.01);
  expect(positions.length).toBeGreaterThan(300);
});

describe("dividing a front", () => {
  const door: FrontNode = { fill: "door" };
  const drawer: FrontNode = { fill: "drawer" };

  test("in rows, then columns in one of them, and back again", () => {
    const rows = splitPart(door, [], "rows");
    expect(rows).toEqual({
      front: { split: "rows", parts: [door, door], sizes: [null, null] },
      path: [0],
    });
    const three = splitPart(rows.front, [0], "rows");
    expect(three.front).toMatchObject({ parts: [door, door, door] });
    const columns = splitPart(three.front, [1], "columns");
    expect(columns.path).toEqual([1, 0]);
    const less = removePart(columns.front, [1, 1]);
    expect(less.front).toEqual(three.front);
    expect(removePart(rows.front, [1])).toEqual({ front: door, path: [] });
  });

  test("a part's own size, while something else gives", () => {
    const two: FrontNode = { split: "rows", parts: [drawer, door], sizes: [6, null] };
    expect(sizePart(two, [1], 20)).toMatchObject({ sizes: [null, 20] });
    expect(sizePart(two, [0], 8)).toMatchObject({ sizes: [8, null] });
    // Half of a part with its own size.
    expect(splitPart(two, [0], "rows").front).toMatchObject({ sizes: [3, 3, null] });
  });
});
