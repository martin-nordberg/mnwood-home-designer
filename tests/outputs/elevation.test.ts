import { beforeAll, describe, expect, test } from "bun:test";
import { demoHouse } from "../../src/app/demo.ts";
import type { Kernel } from "../../src/geometry/kernel/interface.ts";
import { createManifoldKernel } from "../../src/geometry/kernel/manifold.ts";
import { buildSolid } from "../../src/geometry/solids.ts";
import type { Building } from "../../src/model/types.ts";
import { elevationPrims } from "../../src/outputs/elevation.ts";
import { hiddenLines, type LinePart, type Lines } from "../../src/outputs/hiddenLines.ts";
import { layoutSheet } from "../../src/plan/sheet.ts";
import { FRONT, houseParts } from "./houseParts.ts";

let k: Kernel;
beforeAll(async () => {
  k = await createManifoldKernel();
});

const box = (x: number, y: number, z: number, w: number, d: number, h: number): LinePart => {
  const { positions, edges } = buildSolid(k, {
    prisms: [
      {
        outline: [
          [
            [0, 0],
            [w, 0],
            [w, d],
            [0, d],
          ],
        ],
        z: [0, h],
        slot: 0,
      },
    ],
  });
  return { positions, edges, matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1] };
};
const list = (l: Lines) =>
  Array.from({ length: l.length / 4 }, (_, i) =>
    [...l.subarray(i * 4, i * 4 + 4)].map((v) => Math.round(v * 10) / 10),
  );
const total = (l: Lines) =>
  list(l).reduce((n, [a = 0, b = 0, c = 0, d = 0]) => n + Math.hypot(c - a, d - b), 0);

describe("hidden lines [OUT-01]", () => {
  test("a box is its outline, once", () => {
    const l = hiddenLines([box(0, 0, 0, 40, 30, 20)], FRONT);
    expect(list(l)).toHaveLength(4);
    expect(total(l)).toBeCloseTo(120, 1);
  });

  test("what's behind is hidden just as far as it's covered", () => {
    // The one behind sticks out 10 on the right, and its top is 5 higher.
    const l = hiddenLines([box(0, 0, 0, 40, 10, 20), box(20, 50, 0, 30, 10, 25)], FRONT);
    // The front one's 120; behind it the top 30, the right 25, the foot 10 and 5 on the left.
    expect(total(l)).toBeCloseTo(120 + 30 + 25 + 10 + 5, 1);
    expect(list(l)).toContainEqual([20, 20, 20, 25]);
  });

  test("a cut takes away what's before it, and a frame what's beside it [VIEW-03]", () => {
    // The first box would hide the second one, but it's cut away; the frame ends at 40.
    const parts = [box(0, 0, 0, 100, 10, 100), box(20, 50, 0, 30, 10, 25)];
    const cut = hiddenLines(parts, { ...FRONT, from: 20, frame: { x: [0, 40], y: [0, 90] } });
    expect(total(cut)).toBeCloseTo(20 + 25 + 20, 1);
  });

  test("something all the way behind leaves nothing", () => {
    const front = hiddenLines([box(0, 0, 0, 100, 10, 100)], FRONT);
    const both = hiddenLines(
      [box(0, 0, 0, 100, 10, 100), ...[1, 2, 3].map((i) => box(i * 20, 40, i * 9, 11, 7, 13))],
      FRONT,
    );
    expect(list(both)).toEqual(list(front));
  });

  test("the sample house: nothing indoors shows, and it's quick", () => {
    const b = Object.values(Object.values(demoHouse().variants)[0]?.buildings ?? {})[0] as Building;
    const parts = houseParts(k, b);
    const l = hiddenLines(parts, FRONT);
    // Without everything well inside the outer walls it's the same drawing.
    const shell = parts.filter((p) => {
      for (let i = 0; i < p.positions.length; i += 3) {
        const m = p.matrix as number[];
        const [x, y] = [p.positions[i] as number, p.positions[i + 1] as number];
        if ((m[1] as number) * x + (m[5] as number) * y + (m[13] as number) < 8) return true;
      }
      return false;
    });
    expect(shell.length).toBeLessThan(parts.length);
    // What's higher than the front wall is there too, such as the roof, so look below its top. On
    // the sides, the trim of the windows there sticks out.
    const low = (x: Lines) =>
      list(x).filter(
        ([a = 0, c = 0, e = 0, f = 0]) => Math.max(c, f) < 90 && a > 0 && Math.max(a, e) < 480,
      );
    const known = new Set(low(hiddenLines(shell, FRONT)).map(String));
    const more = low(l).filter((x) => !known.has(String(x)));
    // No more than what's under the front door.
    expect(more.every(([a = 0, c = 0, e = 0, f = 0]) => Math.hypot(e - a, f - c) <= 0.51)).toBe(
      true,
    );
    expect(known.size).toBeGreaterThan(100);
    const prims = elevationPrims(b, "front", l, { text: 5, dims: true });
    const words = prims.flatMap((p) => (p.kind === "text" ? [p.text] : []));
    expect(words).toContain("First floor");
    expect(words.some((w) => w.startsWith("Second floor, +"))).toBe(true);
    expect(elevationPrims(b, "front", l, { text: 5, dims: false })).toHaveLength(2);
    const draw = (text: number) => elevationPrims(b, "front", l, { text, dims: true });
    const page = layoutSheet({
      title: "",
      subtitle: "",
      draw,
      paper: [11, 8.5],
      scale: "standard",
      dims: true,
      full: false,
      furniture: true,
      date: "",
    });
    expect(page).toMatchObject({ fits: true, standard: 1 / 8 });
    expect(page.origin.every(Number.isFinite)).toBe(true);
  });
});
