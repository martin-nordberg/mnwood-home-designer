import { describe, expect, test } from "bun:test";
import { demoHouse } from "../../src/app/demo.ts";
import type { Level } from "../../src/model/types.ts";
import { fileName } from "../../src/persistence/savePicture.ts";
import type { Prim } from "../../src/plan/primitives.ts";
import { barFeet, layoutSheet, type PlanSheet, primsBox, scaleName } from "../../src/plan/sheet.ts";

const b = Object.values(Object.values(demoHouse().variants)[0]?.buildings ?? {})[0];
const level = b?.levels[b.firstFloor] as Level;
const sheet = (more: Partial<PlanSheet> = {}): PlanSheet => ({
  title: "Sample house",
  subtitle: "House, first floor",
  level,
  north: 0,
  paper: [11, 8.5],
  scale: "standard",
  dims: true,
  full: false,
  furniture: true,
  date: "",
  ...more,
});
/** The drawing's corners on the page. */
const onPage = (s: PlanSheet) => {
  const l = layoutSheet(s);
  const box = primsBox(l.prims, 0.11 / l.scale);
  if (!box) throw new Error("nothing drawn");
  return {
    ...l,
    left: l.origin[0] + box.min[0] * l.scale,
    right: l.origin[0] + box.max[0] * l.scale,
    top: l.origin[1] - box.max[1] * l.scale,
    bottom: l.origin[1] - box.min[1] * l.scale,
  };
};

describe("plans on paper [OUT-01, OUT-06]", () => {
  test("the largest standard scale that fits: a 40 ft house is 1/8 in on Letter, 1/4 on Tabloid", () => {
    // 40 ft at 1/4 in to the foot is 10 in: too wide for Letter with its dimensions.
    expect(layoutSheet(sheet())).toMatchObject({ standard: 3 / 16, fits: true, size: [11, 8.5] });
    expect(layoutSheet(sheet({ paper: [17, 11] }))).toMatchObject({ standard: 1 / 4, fits: true });
    expect(layoutSheet(sheet({ paper: [36, 24] })).standard).toBe(1 / 2);
  });

  test("it's inside the margins at every size, and fills the page when asked to", () => {
    for (const paper of [
      [11, 8.5],
      [36, 24],
    ] as const)
      for (const scale of ["standard", "fill"] as const) {
        const p = onPage(sheet({ paper, scale }));
        expect(p.left).toBeGreaterThan(0.6);
        expect(p.right).toBeLessThan(p.size[0] - 0.6);
        expect(p.top).toBeGreaterThan(0.6);
        expect(p.bottom).toBeLessThan(p.size[1] - 1.2);
        if (scale === "fill")
          expect(
            Math.min(p.size[0] - 1.3 - (p.right - p.left), p.size[1] - 1.92 - (p.bottom - p.top)),
          ).toBeLessThan(0.05);
      }
  });

  test("a scale that's too large says so, and names one that fits", () => {
    const l = layoutSheet(sheet({ scale: 1 / 2 }));
    expect(l).toMatchObject({ fits: false, standard: 1 / 2, largest: 3 / 16 });
    expect(l.scale).toBeCloseTo(1 / 24, 9);
  });

  test("a deep, narrow house turns the paper upright", () => {
    const turned: Level = {
      ...level,
      nodes: Object.fromEntries(
        Object.entries(level.nodes).map(([id, n]) => [id, { ...n, x: n.y, y: n.x * 1.5 }]),
      ),
      openings: {},
    };
    expect(layoutSheet(sheet({ level: turned })).size).toEqual([8.5, 11]);
  });

  test("dimensions and furniture can be left out", () => {
    const withBed = {
      ...level,
      items: {
        i: {
          type: "size",
          name: "Bed",
          x: 90,
          y: 90,
          angle: 0,
          width: 60,
          depth: 80,
          color: "blue",
        },
      },
    } satisfies Level;
    const ids = (s: Partial<PlanSheet>) =>
      layoutSheet(sheet({ level: withBed, ...s })).prims.map((p: Prim) => p.id.split(":")[0]);
    expect(ids({})).toContain("size");
    expect(ids({})).toContain("dim");
    expect(ids({ furniture: false })).not.toContain("size");
    expect(ids({ dims: false })).not.toContain("dim");
  });

  test("names, scale bars and an empty level", () => {
    expect([1 / 8, 3 / 16, 1 / 4, 1].map(scaleName)).toEqual([
      `1/8" = 1'`,
      `3/16" = 1'`,
      `1/4" = 1'`,
      `1" = 1'`,
    ]);
    expect(barFeet(1 / 48)).toBe(8);
    expect(barFeet(1 / 96)).toBe(16);
    expect(fileName('Farm: "big" / house')).toBe("Farm big house");
    const empty = { ...level, walls: {}, nodes: {}, rooms: {}, openings: {} };
    expect(layoutSheet(sheet({ level: empty })).fits).toBe(true);
  });
});
