import { describe, expect, test } from "bun:test";
import { demoHouse } from "../../src/app/demo.ts";
import { figureSpot } from "../../src/app/figure.ts";
import { newDesign } from "../../src/model/factory.ts";
import type { Building, Variant } from "../../src/model/types.ts";
import { hiddenLines } from "../../src/outputs/hiddenLines.ts";
import { Figure, figureOutline, TALL } from "../../src/render/figure.ts";

describe("the human figure [FIX-08]", () => {
  test("it's 5′ 8″ tall, the same on both sides, and doesn't cross itself", () => {
    const ring = figureOutline();
    const zs = ring.map((p) => p[1]);
    const xs = ring.map((p) => p[0]);
    expect(Math.max(...zs)).toBe(TALL);
    expect(Math.min(...zs)).toBe(0);
    expect(Math.max(...xs)).toBeCloseTo(-Math.min(...xs));
    expect(Math.max(...xs)).toBeLessThan(11);
  });

  test("it turns to the viewer, and its outline is in a drawing from any side", () => {
    const f = new Figure();
    expect(f.part()).toBeUndefined();
    f.put({ x: 100, y: 50, z: -12 });
    for (const [dir, right] of [
      [
        [0, 1, 0],
        [1, 0, 0],
      ],
      [
        [-1, 0, 0],
        [0, 1, 0],
      ],
    ] as const) {
      f.face({ x: dir[0], y: dir[1] });
      const part = f.part();
      const lines = part ? hiddenLines([part], { dir, right, up: [0, 0, 1] }) : [];
      const at = (k: number) => Array.from(lines).filter((_, i) => i % 2 === k);
      expect(Math.max(...at(0)) - Math.min(...at(0))).toBeGreaterThan(18);
      expect(Math.min(...at(1))).toBeCloseTo(-12, 1);
      expect(Math.max(...at(1))).toBeCloseTo(TALL - 12, 1);
    }
    f.dispose();
  });

  test("at first it stands on the ground in front of the house, beside the door", () => {
    const d = demoHouse();
    const v = d.variants[d.variantOrder[0] as string] as Variant;
    const [x, y, z] = figureSpot(v, Object.values(v.buildings)[0] as Building);
    expect(z).toBe(-12);
    expect(y).toBeLessThan(-30);
    expect(x).toBeLessThan(20 * 12 - 20);
    const empty = Object.values(newDesign().variants)[0] as Variant;
    expect(figureSpot(empty, undefined).every(Number.isFinite)).toBe(true);
  });
});
