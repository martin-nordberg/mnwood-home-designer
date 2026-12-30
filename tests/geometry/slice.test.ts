import { describe, expect, test } from "bun:test";
import { BoxGeometry, ExtrudeGeometry, Shape, Vector2 } from "three";
import { type CutFace, sliceSolid } from "../../src/geometry/slice.ts";

const area = (c: CutFace | undefined) => {
  let sum = 0;
  const f = c?.faces ?? [];
  for (let i = 0; i < f.length; i += 9) {
    const v = (k: number) =>
      [0, 1, 2].map((d) => (f[i + k * 3 + d] as number) - (f[i + d] as number));
    const [a = [], b = []] = [v(1), v(2)];
    const [ax = 0, ay = 0, az = 0] = a;
    const [bx = 0, by = 0, bz = 0] = b;
    sum += Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx) / 2;
  }
  return sum;
};

describe("the face of a cut [VIEW-09]", () => {
  const box = new BoxGeometry(20, 10, 8);
  const p = box.getAttribute("position").array;
  const index = box.getIndex()?.array;

  test("a box", () => {
    const across = sliceSolid(p, index, { normal: [1, 0], w: 3 });
    expect(area(across)).toBeCloseTo(80, 3);
    expect(across?.faces[0]).toBeCloseTo(-3, 1);
    expect(across?.edges.length).toBe(4 * 6);
    const s = Math.SQRT1_2;
    expect(area(sliceSolid(p, index, { normal: [s, s], w: 0 }))).toBeCloseTo(80 * Math.SQRT2, 0);
    expect(area(sliceSolid(p, index, { normal: [0, -1], w: 2 }))).toBeCloseTo(160, 3);
  });

  test("beside the solid there's none, and along its side it doesn't fail", () => {
    expect(sliceSolid(p, index, { normal: [1, 0], w: 30 })).toBeUndefined();
    expect(sliceSolid(p, index, { normal: [1, 0], w: -10 })).toBeUndefined();
    expect(area(sliceSolid(p, index, { normal: [1, 0], w: 10 }))).toBeCloseTo(80, 3);
  });

  test("a wall with a window has two parts, and a pipe a hole", () => {
    const ring = new Shape(
      [
        [0, 0],
        [20, 0],
        [20, 10],
        [0, 10],
      ].map(([x, y]) => new Vector2(x, y)),
    );
    ring.holes.push(
      new Shape(
        [
          [5, 3],
          [5, 7],
          [15, 7],
          [15, 3],
        ].map(([x, y]) => new Vector2(x, y)),
      ),
    );
    const g = new ExtrudeGeometry(ring, { depth: 8, bevelEnabled: false });
    const q = g.getAttribute("position").array;
    const i = g.getIndex()?.array;
    expect(area(sliceSolid(q, i, { normal: [1, 0], w: -10 }))).toBeCloseTo(6 * 8, 3);
    // Lying down, so that the hole shows.
    g.rotateX(Math.PI / 2);
    const cut = sliceSolid(g.getAttribute("position").array, i, { normal: [0, 1], w: 4 });
    expect(area(cut)).toBeCloseTo(200 - 40, 2);
    expect(cut?.edges.length).toBe(8 * 6);
  });
});
