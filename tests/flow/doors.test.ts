/** Every door that looks open can be walked through, and by the door itself [FLOW-01, VIEW-12]. */

import { describe, expect, test } from "bun:test";
import { flush } from "solid-js";
import { demoHouse } from "../../src/app/demo.ts";
import { planProblems } from "../../src/app/planProblems.ts";
import { updateOpening } from "../../src/commands/openings.ts";
import { onWall, openingAxes } from "../../src/derive/openings.ts";
import { toSite } from "../../src/derive/section.ts";
import { walkGrid } from "../../src/flow/grid.ts";
import { findRoute, spotNear } from "../../src/flow/route.ts";
import { floorHeights } from "../../src/model/levels.ts";
import type { Building, Level, Variant } from "../../src/model/types.ts";
import { drawCabin } from "../homes/cabin.test.ts";
import { drawRanch } from "../homes/ranch.test.ts";
import { drawTwoStory } from "../homes/twoStory.test.ts";
import { drive } from "../tools/drive.ts";

/** The doors one can't walk straight through, from one side to the other. */
function shut(v: Variant): string[] {
  const g = walkGrid(v);
  return g.sheets.flatMap((s) => {
    if (s.kind !== "level") return [];
    const b = v.buildings[s.building as string] as Building;
    const level = b.levels[s.level as string] as Level;
    const z = b.place.floorZ + (floorHeights(b).get(s.level as string) as number);
    return s.doors.flatMap(({ id }) => {
      const o = level.openings[id];
      const w = o && openingAxes(level, o);
      if (!w) return [id];
      const [p, q] = [w.left + 28, w.right - 28].map((x) =>
        spotNear(g, toSite(b.place, onWall(w, o.at, x)), z),
      );
      const r = p && q && findRoute(g, p, q);
      return r && r.length < 130 && r.doors.some((d) => d.id === id) ? [] : [`${s.level} ${id}`];
    });
  });
}

describe("doors", () => {
  test("all of them are open in the sample house and the reference homes", () => {
    const [sample] = Object.values(demoHouse().variants);
    const homes = [
      sample as Variant,
      drawRanch().session.place().variant,
      drawCabin().variant(),
      drawTwoStory().variant(),
    ];
    for (const v of homes) {
      expect(shut(v)).toEqual([]);
      expect(planProblems(v).map((p) => p.message)).toEqual([]);
    }
  });

  test("wherever the wall is, however it's turned, and however narrow the door", () => {
    const d = drive();
    d.use("room");
    d.drag([0, 0], [24, 24]);
    d.use("wall");
    d.drag([0, 10], [24, 10]);
    d.use("door");
    d.click([12, 10]);
    const { variant, buildingId, levelId } = d.session.place();
    const blocked: string[] = [];
    for (const angle of [0, 30, 90])
      for (const width of [18, 24, 32])
        for (let k = 0; k < 24; k++) {
          const v = structuredClone(variant) as Variant;
          const b = v.buildings[buildingId as string] as Building;
          const level = b.levels[levelId as string] as Level;
          b.place.angle = angle;
          const [o] = Object.values(level.openings);
          if (!o) throw new Error("no door");
          o.width = width;
          o.at += k * 0.37;
          const wall = level.walls[o.host.wall];
          for (const id of [wall?.a, wall?.b])
            (level.nodes[id as string] as { y: number }).y += k / 4;
          if (shut(v).length) blocked.push(`${angle}° ${width}″ ${k / 4}`);
        }
    expect(blocked).toEqual([]);
  });

  test("one with the stairs across it is pointed out, and isn't walked around", () => {
    const h = drawTwoStory();
    const { d, first, building } = h;
    h.go(first);
    // From the kitchen, onto the side of the stairs.
    h.clicks("door", [[22, 17]]);
    const id = Object.keys(d.level().openings).at(-1) as string;
    expect(h.problems()).toEqual(["Hinged door: the stairs are in the way"]);
    const { walker } = d.session;
    walker.start();
    walker.jump(building, first, [29 * 12, 17 * 12]);
    flush();
    expect(walker.goThrough(building, first, id)).toBe(false);
    for (let i = 0; i < 300; i++) walker.tick(16);
    flush();
    // Up to the door, on this side of it.
    expect(walker.at()?.x).toBeGreaterThan(22 * 12);
    expect(walker.at()?.x).toBeLessThan(25.5 * 12);
    h.store.dispatch(updateOpening, { building, level: first, ids: [id], change: { at: 60 } });
    expect(h.problems().filter((p) => p.includes("stairs"))).toEqual([]);
  });

  test("a click in a shallow closet goes in, not into the next room", () => {
    const d = drive();
    d.use("room");
    d.drag([0, 0], [20, 12]);
    d.use("wall");
    d.drag([0, 9.5], [20, 9.5]);
    d.use("door");
    d.click([10, 9.5]);
    const g = walkGrid(d.session.place().variant);
    // Right at the wall between them, on the closet's side.
    const s = spotNear(g, [36, 9.5 * 12 + 5], 0);
    expect(s?.y).toBeGreaterThan(9.5 * 12 + 5);
    const { walker, place } = d.session;
    walker.start();
    walker.jump(place().buildingId as string, place().levelId as string, [120, 48]);
    const id = Object.keys(d.level().openings)[0] as string;
    expect(walker.goThrough(place().buildingId as string, place().levelId as string, id)).toBe(
      true,
    );
    for (let i = 0; i < 300; i++) walker.tick(16);
    flush();
    expect(walker.at()?.y).toBeGreaterThan(9.5 * 12 + 5);
  });
});
