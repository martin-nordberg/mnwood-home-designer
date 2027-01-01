import { describe, expect, test } from "bun:test";
import { demoHouse } from "../../src/app/demo.ts";
import { inPolygon, polygonArea } from "../../src/derive/wallGraph.ts";
import { roomsInSight, sightFrom } from "../../src/flow/sight.ts";
import type { Level, Variant } from "../../src/model/types.ts";
import { drive } from "../tools/drive.ts";

const d = demoHouse();
const v = d.variants[d.variantOrder[0] as string] as Variant;
const first = v.buildings[v.buildingOrder[0] as string]?.levels.first as Level;

describe("sightlines [FLOW-07]", () => {
  test("go through doors and not through walls", () => {
    // From the living room, straight through its opening into the hall.
    const seen = sightFrom(first, [8 * 12, 7 * 12]);
    const sees = (x: number, y: number) => inPolygon([x * 12, y * 12], seen);
    expect(sees(2, 2)).toBe(true);
    expect(sees(20, 7)).toBe(true);
    expect(sees(20, 20)).toBe(false);
    expect(sees(8, 20)).toBe(false);
    const rooms = roomsInSight(first, seen).map(({ room }) => first.rooms[room]?.name);
    expect(rooms[0]).toBe("Living room");
    expect(rooms).not.toContain("Dining room");
  });

  test("a closed room is all that's in sight", () => {
    const t = drive();
    t.use("room");
    t.drag([0, 0], [12, 10]);
    const seen = sightFrom(t.level(), [60, 60]);
    const [area] = t.graph().rooms;
    expect(polygonArea(seen)).toBeCloseTo(area?.area as number, 0);
  });

  test("one looks over a half wall", () => {
    const t = drive();
    t.use("room");
    t.drag([0, 0], [20, 10]);
    const part = (kind: "interior" | "half") => {
      t.session.ui.setDrawing({ kind });
      t.use("wall");
      t.click([10, 0]);
      t.click([10, 10]);
      t.key("Escape");
      const seen = sightFrom(t.level(), [60, 60]);
      t.undo();
      return polygonArea(seen) / 144;
    };
    expect(part("interior")).toBeLessThan(100);
    // All of the room, inside its 7″ walls.
    expect(part("half")).toBeCloseTo((226 * 106) / 144, 1);
  });
});
