import { describe, expect, test } from "bun:test";
import { demoHouse } from "../../src/app/demo.ts";
import type { Building, Level, Variant } from "../../src/model/types.ts";
import { createKeeper, levelPrimitives, pathData } from "../../src/plan/primitives.ts";
import { BENCH, benchSite, moveCorner } from "../../src/trials/bench.ts";

const first = (): Level => {
  const d = demoHouse();
  const v = d.variants[d.variantOrder[0] as string] as Variant;
  const b = v.buildings[v.buildingOrder[0] as string] as Building;
  return b.levels[b.firstFloor] as Level;
};

describe("plan primitives [VIEW-01]", () => {
  test("show every wall, and every room with its name and area", () => {
    const level = first();
    const prims = levelPrimitives(level);
    for (const id of Object.keys(level.walls))
      expect(prims.some((p) => p.id.startsWith(`wall:${id}:`))).toBe(true);
    const texts = prims.flatMap((p) => (p.kind === "text" ? [p.text] : []));
    for (const r of Object.values(level.rooms)) expect(texts).toContain(r.name);
    expect(prims.filter((p) => p.style === "floor")).toHaveLength(5);
    expect(new Set(prims.map((p) => p.id)).size).toBe(prims.length);
  });

  test("turn the plan over for SVG, arcs included", () => {
    expect(pathData([["M", 1, 2], ["L", 3, 4.00049], ["A", 5, true, 6, 7], ["Z"]])).toBe(
      "M1 -2L3 -4A5 5 0 0 0 6 -7Z",
    );
  });

  test("an edit redraws only what it touches [NFR-01]", () => {
    const site = benchSite();
    const keep = createKeeper();
    const draw = (s: typeof site) =>
      keep(
        s.flatMap((b) => [
          ...levelPrimitives(b.level, { prefix: `${b.id}/`, dims: false }),
          ...b.items,
        ]),
      );
    const before = draw(site);
    expect(draw(site).every((p, i) => p === before[i])).toBe(true);
    const old = new Set(before);
    const changed = draw(moveCorner(site, 5)).filter((p) => !old.has(p));
    expect(changed.length).toBeGreaterThan(4);
    expect(changed.length).toBeLessThan(40);
    expect(changed.every((p) => p.id.startsWith("b0/"))).toBe(true);
  });

  test("the benchmark is as large as the requirement [NFR-02]", () => {
    const site = benchSite();
    const count = (f: (b: (typeof site)[number]) => number) => site.reduce((n, b) => n + f(b), 0);
    expect({
      buildings: site.length,
      rooms: count((b) => Object.keys(b.level.rooms).length),
      walls: count((b) => Object.keys(b.level.walls).length),
      items: count((b) => b.items.length),
    }).toEqual(BENCH);
    for (const b of site)
      expect(levelPrimitives(b.level).filter((p) => p.style === "name")).toHaveLength(20);
  });
});
