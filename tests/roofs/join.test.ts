import { describe, expect, test } from "bun:test";
import type { Solid } from "../../src/geometry/kernel/interface.ts";
import { createManifoldKernel } from "../../src/geometry/kernel/manifold.ts";
import { joinRoofs, roomUnder } from "../../src/geometry/roofs/join.ts";
import {
  DEEP,
  FARMHOUSE,
  type FarmhouseOptions,
  farmhouse,
  PLATE,
  WIDE,
} from "../../src/trials/farmhouse.ts";

const k = await createManifoldKernel();

const at = (s: Solid, v: [number, number, number]) => k.translate(s, v);
/** Whether a small cube at `p` lies inside `s` (1), outside (0), or partly. */
function filled(s: Solid, [x, y, z]: [number, number, number]): number {
  const c = at(k.box([1, 1, 1]), [x - 0.5, y - 0.5, z - 0.5]);
  const i = k.intersect(s, c);
  const v = k.volume(i);
  k.dispose(c, i);
  return v;
}

function build(options: Partial<FarmhouseOptions> = {}) {
  const input = farmhouse({ ...FARMHOUSE, ...options });
  const { roof, walls } = joinRoofs(k, input);
  return { input, roof, walls };
}

/** The air in and around the closed-up house, as separate pieces, largest first. */
function air({ input, roof, walls }: ReturnType<typeof build>): Solid[] {
  const chimneys = (input.through ?? []).map((c) =>
    at(k.extrude([c.outline], c.top - c.base), [0, 0, c.base]),
  );
  const ground = at(k.box([2000, 2000, 10]), [-700, -700, -10]);
  const house = k.union([roof, ground, ...walls, ...chimneys]);
  const world = at(k.box([2000, 2000, 1000]), [-700, -700, -10]);
  const pieces = k.decompose(k.subtract(world, [house]));
  return pieces.sort((a, b) => k.volume(b) - k.volume(a));
}

const VARIANTS: [string, Partial<FarmhouseOptions>][] = [
  ["gables", {}],
  ["hips", { mainStyle: "hip", wingStyle: "hip", dormerStyle: "hip", dormerAlong: 20 }],
  ["a shed dormer", { dormerStyle: "shed" }],
  ["a wide wing", { wingWidth: 22, wingPitch: 7 }],
  ["a low, narrow wing", { wingWidth: 12, wingPitch: 6 }],
  ["a gambrel", { mainStyle: "gambrel", mainPitch: 6, dormerBack: 1 }],
  ["a dormer near the end", { dormerAlong: 6 }],
  ["a dormer flush with the front wall", { dormerBack: 0 }],
];

describe("a house with a wing, a dormer, a porch and a chimney", () => {
  for (const [name, options] of VARIANTS)
    test(name, () => {
      const b = build(options);
      expect(k.isValid(b.roof)).toBe(true);
      for (const w of b.walls) expect(k.isValid(w)).toBe(true);

      // Nothing of any roof is left inside any of the rooms under them.
      for (const r of b.input.roofs.filter((r) => !r.open)) {
        const left = k.intersect(b.roof, roomUnder(k, r));
        expect(k.volume(left)).toBeLessThan(0.01);
      }

      // No wall shows through the roof: it only reaches into it by a hair.
      for (const w of b.walls) {
        const embedded = k.intersect(b.roof, w);
        const { min, max } = k.bounds(w);
        const plan = (max[0] - min[0]) * (max[1] - min[1]);
        expect(k.volume(embedded)).toBeLessThan(plan * 0.6);
      }

      // The outside air and the inside air don't meet: no gaps anywhere.
      const [outside, inside] = air(b) as [Solid, Solid];
      expect(filled(outside, [-300, -300, 500])).toBeCloseTo(1, 3);
      for (const p of [
        [WIDE / 2, 100, 100],
        [WIDE / 2, DEEP / 2, PLATE + 40],
      ] as [number, number, number][]) {
        expect(filled(inside, p)).toBeCloseTo(1, 3);
        expect(filled(outside, p)).toBeCloseTo(0, 3);
      }
      // The attics of house and wing are one space, with the dormer open to it.
      const d = { ...FARMHOUSE, ...options };
      const y = d.dormerBack * 12 + 12;
      const z = PLATE + d.dormerBack * d.mainPitch + 40;
      expect(filled(inside, [d.dormerAlong * 12, y, z])).toBeCloseTo(1, 3);
      expect(filled(inside, [22 * 12 + d.wingWidth * 6, DEEP + 60, PLATE + 20])).toBeCloseTo(1, 3);
    });

  test("a hole is noticed", () => {
    // The check above must be able to fail: without one of the wing's walls, the outside air
    // reaches the attic, as there are no floors in this trial.
    const b = build();
    b.walls.splice(6, 1);
    const [outside] = air(b) as [Solid];
    expect(filled(outside, [WIDE / 2, DEEP / 2, PLATE + 40])).toBeCloseTo(1, 3);
    expect(filled(outside, [30 * 12, DEEP + 60, 100])).toBeCloseTo(1, 3);
  });

  test("fast enough to redo while dragging", () => {
    const start = performance.now();
    for (let i = 0; i < 5; i++) build({ dormerAlong: 10 + i });
    expect((performance.now() - start) / 5).toBeLessThan(100);
  });
});
