import { expect, test } from "bun:test";
import { demoHouse } from "../../src/app/demo.ts";
import type { Building, Level, Variant } from "../../src/model/types.ts";
import { itemPath, pickPlan } from "../../src/plan/pick.ts";

const d = demoHouse();
const v = d.variants[d.variantOrder[0] as string] as Variant;
const b = v.buildings[v.buildingOrder[0] as string] as Building;
const level = b.levels.first as Level;

test("a click near a wall takes the wall, and elsewhere the room [INPUT-02]", () => {
  expect(pickPlan(level, [24 * 12 + 5, 72], 4)).toEqual({ kind: "wall", id: "w6" });
  expect(pickPlan(level, [24 * 12 + 9, 72], 4)).toEqual({ kind: "room", id: "r4" });
  expect(pickPlan(level, [-20, 72], 4)).toBeUndefined();
  expect(itemPath(level, { kind: "wall", id: "w6" })).toMatch(/^M.*Z$/);
  expect(itemPath(level, { kind: "room", id: "r4" })).toMatch(/^M.*Z$/);
});
