import { describe, expect, test } from "bun:test";
import * as v from "valibot";
import { levelGraph } from "../../src/derive/levelGraph.ts";
import { newBuilding, newDesign, newLevel } from "../../src/model/factory.ts";
import { isId, newId, seededIds } from "../../src/model/ids.ts";
import { floorHeights } from "../../src/model/levels.ts";
import { FORMAT_VERSION, fileSchema } from "../../src/model/schema.ts";
import type { Building, Design, Level, MnhdFile, Variant } from "../../src/model/types.ts";

const file = (design: Design): MnhdFile => ({
  format: "mnhd",
  formatVersion: FORMAT_VERSION,
  appVersion: "0.0.0",
  design,
});
const fresh = () => structuredClone(newDesign("Test", new Date(0), seededIds(1)));
const variantOf = (d: Design) => d.variants[d.variantOrder[0] as string] as Variant;
const houseOf = (d: Design) =>
  variantOf(d).buildings[variantOf(d).buildingOrder[0] as string] as Building;
const valid = (d: Design) => v.safeParse(fileSchema, file(d)).success;

describe("a new design", () => {
  test("is a site with an empty house with one level", () => {
    const d = fresh();
    expect(variantOf(d).buildingOrder.length).toBe(1);
    expect(houseOf(d).kind).toBe("house");
    expect(houseOf(d).levelOrder).toEqual([houseOf(d).firstFloor]);
  });
  test("passes its own schema, unchanged", () => {
    const f = file(fresh());
    expect(v.parse(fileSchema, f)).toEqual(f as never);
  });
});

describe("the schema refuses", () => {
  test("numbers that aren't finite", () => {
    const d = fresh();
    variantOf(d).site.north = Number.NaN;
    expect(valid(d)).toBe(false);
  });
  test("orders that don't match", () => {
    const d = fresh();
    houseOf(d).levelOrder.push("ghost");
    expect(valid(d)).toBe(false);
    const e = fresh();
    e.variantOrder = [];
    expect(valid(e)).toBe(false);
  });
  test("walls without their ends", () => {
    const d = fresh();
    const level = houseOf(d).levels[houseOf(d).firstFloor] as Level;
    level.walls.w = { a: "x", b: "y", kind: "interior", line: "center" };
    expect(valid(d)).toBe(false);
    level.nodes.x = { x: 0, y: 0 };
    level.nodes.y = { x: 100, y: 0 };
    expect(valid(d)).toBe(true);
  });
  test("files of another version", () => {
    expect(v.safeParse(fileSchema, { ...file(fresh()), formatVersion: 99 }).success).toBe(false);
  });
});

test("floor heights add up from the first floor, down as well as up", () => {
  const b = newBuilding("House", "house", seededIds(2));
  b.levels = {
    base: newLevel("Basement", { ceiling: 90, floorThickness: 4 }),
    one: newLevel("First", { ceiling: 108, floorThickness: 12 }),
    two: newLevel("Second", { ceiling: 96, floorThickness: 14 }),
    attic: newLevel("Attic", { floorThickness: 10 }),
  };
  b.levelOrder = ["base", "one", "two", "attic"];
  b.firstFloor = "one";
  expect([...floorHeights(b)].sort()).toEqual([
    ["attic", 108 + 14 + 96 + 10],
    ["base", -(90 + 12)],
    ["one", 0],
    ["two", 122],
  ]);
});

test("a level's graph uses wall thickness and line, and is remembered", () => {
  const level = newLevel("First", {
    nodes: { a: { x: 0, y: 0 }, b: { x: 200, y: 0 }, c: { x: 200, y: 100 }, d: { x: 0, y: 100 } },
    walls: {
      1: { a: "a", b: "b", kind: "exterior", line: "right" },
      2: { a: "b", b: "c", kind: "exterior", line: "right" },
      3: { a: "c", b: "d", kind: "exterior", line: "right" },
      4: { a: "d", b: "a", kind: "exterior", line: "right", thickness: 10 },
    },
  });
  const g = levelGraph(level);
  expect(g.rooms[0]?.area).toBeCloseTo((200 - 16.5) * 87, 6);
  expect(levelGraph({ ...level, name: "Renamed" })).toBe(g);
  expect(levelGraph({ ...level, walls: { ...level.walls } })).not.toBe(g);
});

test("IDs are random, or repeatable for tests", () => {
  expect(isId(newId())).toBe(true);
  expect(newId()).not.toBe(newId());
  expect(seededIds(5)()).toBe(seededIds(5)());
});
