import { describe, expect, test } from "bun:test";
import {
  dropIn,
  fillGap,
  refill,
  resizeUnit,
  totalWidth,
  widthsFor,
} from "../../src/derive/cabinetFill.ts";
import { layout } from "../../src/derive/cabinetParts.ts";
import type { CabinetUnit } from "../../src/model/types.ts";

let n = 0;
const id = () => `u${++n}`;
const widths = (us: readonly CabinetUnit[] | undefined) => us?.map((u) => u.width);
const range = (width = 30): CabinetUnit => ({
  id: "range",
  width,
  pinned: true,
  content: { kind: "appliance", type: "range" },
});

describe("filling a run", () => {
  test("few, even widths in steps of 3, and a filler for the rest", () => {
    expect(widthsFor(72, 36)).toEqual({ widths: [36, 36], rest: 0 });
    expect(widthsFor(96, 36)).toEqual({ widths: [33, 33, 30], rest: 0 });
    expect(widthsFor(100, 36)).toEqual({ widths: [33, 33, 33], rest: 1 });
    expect(widthsFor(38, 36)).toEqual({ widths: [36], rest: 2 });
    expect(widthsFor(5, 36)).toEqual({ widths: [], rest: 5 });
  });

  test("always adds up, and never makes a wide or narrow cabinet", () => {
    for (let l = 9; l < 300; l += 0.75) {
      const { widths: w, rest } = widthsFor(l, 36);
      expect(w.reduce((s, v) => s + v, 0) + rest).toBeCloseTo(l, 3);
      expect(rest).toBeLessThan(3.01);
      for (const x of w) {
        expect(x).toBeGreaterThanOrEqual(9);
        expect(x).toBeLessThanOrEqual(36.75);
      }
    }
  });

  test("a range goes in, and both sides fill up again", () => {
    const units = fillGap(120, [], "base", id);
    const next = dropIn(units, 60, range(), "base", id);
    expect(totalWidth(next ?? [])).toBeCloseTo(120);
    const at = next?.findIndex((u) => u.id === "range") ?? -1;
    expect(at).toBeGreaterThan(0);
    const before = totalWidth(next?.slice(0, at) ?? []);
    expect(Math.abs(before + 15 - 60)).toBeLessThanOrEqual(1.5);
    // Another one on top of it takes its place, wider or not.
    const wide = dropIn(next ?? [], before + 15, { ...range(36), id: "wide" }, "base", id);
    expect(wide?.some((u) => u.id === "range")).toBe(false);
    expect(totalWidth(wide ?? [])).toBeCloseTo(120);
  });

  test("near an end it goes right to the end", () => {
    const units = fillGap(96, [], "base", id);
    expect(dropIn(units, 3, range(), "base", id)?.[0]?.id).toBe("range");
    expect(dropIn(units, 95, range(), "base", id)?.at(-1)?.id).toBe("range");
  });

  test("another length changes only the gap at the end that moved", () => {
    const units = dropIn(fillGap(120, [], "base", id), 60, range(), "base", id) ?? [];
    const at = units.findIndex((u) => u.id === "range");
    const longer = refill(units, 144, "base", id) ?? [];
    expect(widths(longer.slice(0, at))).toEqual(widths(units.slice(0, at)));
    expect(totalWidth(longer)).toBeCloseTo(144);
    const left = refill(units, 144, "base", id, "left") ?? [];
    expect(widths(left.slice(left.findIndex((u) => u.id === "range")))).toEqual(
      widths(units.slice(at)),
    );
    // Shorter than what's fixed: no.
    expect(refill(units, 24, "base", id)).toBeUndefined();
  });

  test("a cabinet of another width pushes the ones to its right", () => {
    const units = fillGap(108, [], "base", id);
    const [a, , c] = units;
    const next = resizeUnit(units, a?.id ?? "", 24, "base", id);
    expect(next?.[0]).toMatchObject({ width: 24, pinned: true });
    expect(totalWidth(next ?? [])).toBeCloseTo(108);
    const last = resizeUnit(units, c?.id ?? "", 24, "base", id);
    expect(last?.at(-1)?.width).toBe(24);
    expect(totalWidth(last ?? [])).toBeCloseTo(108);
  });
});

test("a front is divided by its sizes, and the rest is shared", () => {
  const door = { fill: "door" } as const;
  const leaves = layout(
    {
      split: "rows",
      sizes: [6, null],
      parts: [{ fill: "drawer" }, { split: "columns", sizes: [null, null], parts: [door, door] }],
    },
    { x: [0, 30], z: [4, 34] },
  );
  expect(leaves.map((l) => [l.node.fill, l.x, l.z, l.path])).toEqual([
    ["drawer", [0, 30], [28, 34], [0]],
    ["door", [0, 15], [4, 28], [1, 0]],
    ["door", [15, 30], [4, 28], [1, 1]],
  ]);
  // Too much for the space shrinks.
  const tight = layout(
    { split: "rows", sizes: [40, 40], parts: [door, door] },
    { x: [0, 30], z: [0, 30] },
  );
  expect(tight.map((l) => l.z)).toEqual([
    [15, 30],
    [0, 15],
  ]);
});
