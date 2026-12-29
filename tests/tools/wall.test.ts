import { describe, expect, test } from "bun:test";
import { flush } from "solid-js";
import { demoHouse } from "../../src/app/demo.ts";
import { deleteItems } from "../../src/commands/walls.ts";
import { roomAreas } from "../../src/derive/levelGraph.ts";
import { drive } from "./drive.ts";

const square = (d: ReturnType<typeof drive>) => {
  d.use("wall");
  for (const p of [
    [0, 0],
    [20, 0],
    [20, 15],
    [0, 15],
    [0, 0],
  ] as [number, number][])
    d.click(p);
};

describe("the wall tool [WALL-01]", () => {
  test("clicks draw walls corner to corner, and closing the line ends it", () => {
    const d = drive();
    square(d);
    const walls = Object.values(d.level().walls);
    expect(walls.map((w) => w.kind)).toEqual(Array(4).fill("exterior"));
    expect(Object.keys(d.level().nodes)).toHaveLength(4);
    // The outside faces are 20 × 15 ft [WALL-11, WALL-14], so the room is smaller.
    const t = 7 / 12;
    expect(d.areas()[0]).toBeCloseTo((20 - 2 * t) * (15 - 2 * t), 3);
    d.hover([10, 5]);
    expect(d.shapes().some((s) => s.kind === "label")).toBe(false);
  });

  test("the outside face stays outside, whichever way it's drawn [WALL-14]", () => {
    const d = drive();
    d.use("wall");
    for (const p of [
      [0, 0],
      [0, 15],
      [20, 15],
      [20, 0],
      [0, 0],
    ] as [number, number][])
      d.click(p);
    const [o] = d.graph().outlines;
    const xs = (o ?? []).map((p) => p[0]);
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([0, 240]);
  });

  test("inside a room walls are interior, and a line ends at the wall it reaches", () => {
    const d = drive();
    square(d);
    d.click([8, 0.2]);
    d.click([8, 14.9]);
    const added = Object.values(d.level().walls)[4];
    expect(added).toMatchObject({ kind: "interior", line: "center" });
    const [a, b] = [d.level().nodes[added?.a as string], d.level().nodes[added?.b as string]];
    expect([a?.y, b?.y]).toEqual([0, 180]);
    expect(a?.on).toBeDefined();
    expect(b?.on).toBeDefined();
    expect(d.areas()).toHaveLength(2);
    d.hover([3, 3]);
    expect(d.shapes().some((s) => s.kind === "label")).toBe(false);
  });

  test("dragging draws one wall, and each wall is one undo step", () => {
    const d = drive();
    d.use("wall");
    d.drag([0, 0], [12, 0.1]);
    d.drag([0, 5], [9, 5]);
    expect(Object.keys(d.level().walls)).toHaveLength(2);
    d.undo();
    expect(Object.keys(d.level().walls)).toHaveLength(1);
  });

  test("lengths and angles can be typed [UNIT-06]", () => {
    const d = drive();
    d.use("wall");
    d.click([0, 0]);
    d.hover([5, 0]);
    expect(d.key("1")).toBe(true);
    expect(d.enter("12' 7 1/2\"", "")).toBe(true);
    d.hover([13, 6]);
    d.key("9");
    expect(d.enter("ten", "")).toBe(false);
    expect(d.enter("10", "60")).toBe(true);
    const nodes = Object.values(d.level().nodes);
    expect(nodes[1]).toMatchObject({ x: 151.5, y: 0 });
    expect(nodes[2]?.x).toBeCloseTo(151.5 + 60, 9);
    expect(nodes[2]?.y).toBeCloseTo(120 * Math.sin(Math.PI / 3), 9);
  });

  test("X changes between the face and the center; Esc ends the line, then the tool's done", () => {
    const d = drive();
    d.use("wall");
    d.key("x");
    d.click([0, 0]);
    d.click([10, 0]);
    expect(Object.values(d.level().walls)[0]?.line).toBe("center");
    expect(d.key("Escape")).toBe(true);
    expect(d.key("Escape")).toBe(false);
  });

  test("a wall over existing ones only fills the gaps", () => {
    const d = drive();
    d.use("wall");
    d.drag([5, 0], [10, 0]);
    d.drag([0, 0], [20, 0], { shift: true });
    const lengths = Object.values(d.level().walls).map((w) => {
      const [a, b] = [d.level().nodes[w.a], d.level().nodes[w.b]];
      return Math.abs((b?.x ?? 0) - (a?.x ?? 0)) / 12;
    });
    expect(lengths).toEqual([5, 5, 10]);
    d.drag([5, 0], [10, 0]);
    expect(d.notices()).toEqual(["There's a wall already."]);
  });
});

test("deleting a wall frees what stood on it", () => {
  const d = drive(demoHouse());
  const { buildingId, levelId } = d.session.place();
  const at = { building: buildingId as string, level: levelId as string };
  d.session.store.dispatch(deleteItems, { ...at, walls: ["w5"] });
  expect(d.level().walls.w5).toBeUndefined();
  for (const n of Object.values(d.level().nodes)) expect(n.on).not.toBe("w5");
  // Three rooms became one.
  expect(d.areas()).toHaveLength(3);
});

test("random walls always leave a tidy level [WALL-02]", () => {
  let seed = 7;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let round = 0; round < 20; round++) {
    const d = drive();
    for (let i = 0; i < 12; i++) {
      d.session.ui.setDrawing({ line: rand() < 0.5 ? "inside" : "auto" });
      flush();
      d.use(rand() < 0.4 ? "room" : "wall");
      const at = (): [number, number] => [Math.round(rand() * 40), Math.round(rand() * 30)];
      d.drag(at(), at(), { shift: rand() < 0.3 });
      const l = d.level();
      const used = new Set(Object.values(l.walls).flatMap((w) => [w.a, w.b]));
      expect(Object.keys(l.nodes).every((n) => used.has(n))).toBe(true);
      expect(Object.values(l.nodes).every((n) => n.on === undefined || l.walls[n.on])).toBe(true);
      // Every room has its area, and every area of any size its room.
      expect(roomAreas(l).size).toBe(Object.keys(l.rooms).length);
      expect(d.graph().rooms.filter((r) => r.area >= 144)).toHaveLength(
        Object.keys(l.rooms).length,
      );
      // Room records can't share a name.
      expect(new Set(Object.values(l.rooms).map((r) => r.name)).size).toBe(
        Object.keys(l.rooms).length,
      );
    }
  }
});
