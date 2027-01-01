import { describe, expect, test } from "bun:test";
import { demoHouse } from "../../src/app/demo.ts";
import { bubbleGraph } from "../../src/derive/bubbles.ts";
import type { Variant } from "../../src/model/types.ts";
import { row } from "../hints/row.ts";

const d = demoHouse();
const v = d.variants[d.variantOrder[0] as string] as Variant;

describe("the room graph [FLOW-05]", () => {
  const g = bubbleGraph(v, v.buildingOrder[0] as string);

  test("tells how deep rooms lie from the front door", () => {
    const depth = Object.fromEntries(g.bubbles.map((b) => [b.room.name, b.depth]));
    expect(depth).toEqual({
      Hall: 1,
      "Living room": 2,
      "Dining room": 2,
      Study: 2,
      Kitchen: 2,
      Landing: 2,
      "Bedroom 2": 3,
      "Bedroom 3": 3,
      "Main bedroom": 3,
      Bath: 3,
    });
    expect(g.rows.map((r) => r.name)).toEqual(["Front door", "1 door in", "2 doors in"]);
  });

  test("bubbles don't overlap, and are in the picture", () => {
    for (const a of g.bubbles) {
      expect(a.x - a.r).toBeGreaterThan(80);
      expect(a.x + a.r).toBeLessThanOrEqual(g.width);
      expect(a.y + a.r).toBeLessThanOrEqual(g.height);
      for (const b of g.bubbles)
        if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(a.r + b.r);
    }
  });

  test("rooms without a way in come last", () => {
    const r = row([
      [5, 0],
      [10, 6],
    ]);
    const made = bubbleGraph(r.variant(), r.at(0).building);
    expect(made.rows.map((x) => x.name)).toEqual(["Front door", "1 door in", "No way in"]);
    expect(made.links).toHaveLength(1);
  });
});
