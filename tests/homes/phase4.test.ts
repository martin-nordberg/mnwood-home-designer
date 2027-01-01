/** The last three reference homes, from start to finish (implementation plan §6). */

import { describe, expect, test } from "bun:test";
import { onWall, openingAxes, outward } from "../../src/derive/openings.ts";
import { entryDoor } from "../../src/derive/outsideTrim.ts";
import { roofPlans } from "../../src/derive/roofs.ts";
import { suiteAreas } from "../../src/derive/suites.ts";
import { hintsFor } from "../../src/hints/index.ts";
import { mcmansionHints } from "../../src/hints/mcmansion.ts";
import { ATTIC, CELLAR, drawColonial, UP } from "./colonial.ts";
import { drawFarmhouse, UP as GALLERY } from "./farmhouse.ts";
import type { home, XY } from "./home.ts";
import { drawHomestead, WORKSHOP } from "./homestead.ts";

type Home = ReturnType<typeof home>;

/** Nothing's broken, nothing looks odd, everything can be built, and the file keeps all of it. */
async function complete(h: Home) {
  expect(h.problems()).toEqual([]);
  expect(hintsFor(h.variant()).map((x) => x.message)).toEqual([]);
  for (const b of Object.values(h.variant().buildings))
    for (const r of roofPlans(b).values()) expect(r.result.ok).toBe(true);
  h.extent();
  expect(await h.saved()).toEqual(h.store.current().variants);
}

const names = (h: Home, level: string) => Object.values(h.level(level).rooms).map((r) => r.name);

describe("the colonial", () => {
  const h = drawColonial();

  test("is complete, with four levels", async () => {
    await complete(h);
    expect(h.b().levelOrder).toEqual([CELLAR, h.first, UP, ATTIC]);
    expect(names(h, h.first)).toHaveLength(6);
    expect(names(h, UP)).toHaveLength(9);
  });

  test("has a symmetrical front: windows over each other, and the door in the middle", () => {
    const bays = (id: string) => {
      const level = h.level(id);
      return Object.values(level.openings)
        .flatMap((o) => {
          const [w, out] = [openingAxes(level, o), outward(level, o)];
          return w && out && out[1] < -0.9 ? [onWall(w, o.at, 0)[0] / 12] : [];
        })
        .sort((a, b) => a - b);
    };
    const above = bays(UP);
    expect(above).toHaveLength(5);
    above.forEach((x, i) => {
      expect(x + (above[4 - i] as number)).toBeCloseTo(48, 1);
      expect(bays(h.first)[i]).toBeCloseTo(x, 1);
    });
    expect(entryDoor(h.b(), h.first)).toBeDefined();
    expect(mcmansionHints(h.variant())).toEqual([]);
  });

  test("one can walk from the basement to the attic", () => {
    const from: XY = [24, -12];
    for (const [to, z] of [
      [[9, 8], 0],
      [[6, 27], 0],
      [[40, 28.5], 0],
      [[9, 8], 120],
      [[40, 6], 120],
      [[9, 16], -108],
      [[14, 16], 228],
    ] as [XY, number][])
      expect(h.walkTo(to, z, from) ?? Infinity).toBeLessThan(130);
  });
});

describe("the modern farmhouse", () => {
  const h = drawFarmhouse();

  test("is complete, with a great room up to the roof", async () => {
    await complete(h);
    const over = Object.values(h.level(GALLERY).rooms).find((r) => r.openToBelow);
    expect(over?.ceilingShape).toBe("vaulted");
    expect(roofPlans(h.b()).size).toBe(3);
    expect(Object.keys(h.b().dormers)).toHaveLength(2);
    expect(Object.values(h.b().platforms)[0]?.kind).toBe("porch");
  });

  test("every room can be reached from the porch", () => {
    const from: XY = [24.5, -14];
    for (const [to, z] of [
      [[9, 7], 0],
      [[34, 6], 0],
      [[50, 18], 0],
      [[54, 9], 0],
      [[34, 7], 120],
      [[34, 21], 120],
      [[23, 23], 120],
    ] as [XY, number][])
      expect(h.walkTo(to, z, from) ?? Infinity).toBeLessThan(110);
  });
});

describe("the homestead", () => {
  const h = drawHomestead();

  test("is complete, with two households, a workshop and a garden", async () => {
    await complete(h);
    expect(h.variant().buildings[WORKSHOP]?.kind).toBe("workshop");
    const kinds = Object.values(h.variant().site.features).map((f) => f.type);
    expect(new Set(kinds)).toEqual(new Set(["strip", "area", "fence", "plant"]));
    const areas = suiteAreas(h.variant());
    expect([...areas.keys()].sort()).toEqual(expect.arrayContaining(["inlaw", "main"]));
  });

  test("the in-law suite has a door of its own", () => {
    const own = h.walkTo([50, 8], 0, [51, -14]) ?? Infinity;
    const through = h.walkTo([50, 8], 0, [12, -14]) ?? Infinity;
    expect(own).toBeLessThan(30);
    expect(through).toBeLessThan(80);
  });
});
