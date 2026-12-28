import { describe, expect, test } from "bun:test";
import { demoHouse } from "../../src/app/demo.ts";
import { middleOf } from "../../src/commands/rooms.ts";
import { deleteItems } from "../../src/commands/walls.ts";
import { roomAreas } from "../../src/derive/levelGraph.ts";
import type { P2 } from "../../src/derive/wallGraph.ts";
import { drive } from "../tools/drive.ts";

const names = (d: ReturnType<typeof drive>) =>
  Object.values(d.level().rooms)
    .map((r) => r.name)
    .sort();
/** The room at a place, in feet. */
const roomAt = (d: ReturnType<typeof drive>, x: number, y: number) =>
  Object.values(d.level().rooms).find((r) => Math.hypot(r.seed.x - x * 12, r.seed.y - y * 12) < 30);

describe("rooms [WALL-05, WALL-13]", () => {
  test("closed walls become a room with a name, and undo takes it back", () => {
    const d = drive();
    d.use("room");
    d.drag([0, 0], [20, 14]);
    expect(names(d)).toEqual(["Room"]);
    expect(Object.values(d.level().rooms)[0]?.seed).toEqual({ x: 120, y: 84 });
    d.undo();
    expect(names(d)).toEqual([]);
  });

  test("the larger part of a split room keeps its name", () => {
    const d = drive(demoHouse());
    const [kitchen] = Object.values(d.level().rooms).filter((r) => r.name === "Kitchen");
    d.use("wall");
    d.drag([34, 12], [34, 28]);
    expect(names(d)).toContain("Room");
    expect(roomAt(d, 29, 20)).toMatchObject({ name: "Kitchen", use: "kitchen" });
    expect(roomAt(d, 37, 20)).toMatchObject({ name: "Room", use: "other" });
    expect(Object.keys(d.level().rooms)).toHaveLength(6);
    d.undo();
    expect(Object.values(d.level().rooms).find((r) => r.name === "Kitchen")).toEqual(
      kitchen as never,
    );
  });

  test("the largest of merged rooms wins, and others stay as they were", () => {
    const d = drive(demoHouse());
    const hall = d.level().rooms.r3;
    const { buildingId, levelId } = d.session.place();
    const at = { building: buildingId as string, level: levelId as string };
    d.session.store.dispatch(deleteItems, { ...at, walls: ["w8"] }); // study and kitchen
    expect(names(d)).toEqual(["Dining room", "Hall", "Kitchen", "Living room"]);
    expect(d.level().rooms.r3).toBe(hall as never);
    expect(roomAreas(d.level()).size).toBe(4);
  });

  test("a room within a room is a new one, and the outer keeps its name", () => {
    const d = drive(demoHouse());
    d.use("room");
    d.drag([28, 16], [32, 20]);
    expect(names(d)).toContain("Room");
    expect(names(d)).toContain("Kitchen");
    // The kitchen's own middle is taken, so its name moves beside the closet.
    const k = Object.values(d.level().rooms).find((r) => r.name === "Kitchen");
    const area = roomAreas(d.level()).get("r5");
    expect(area?.holes).toHaveLength(1);
    expect(k?.seed).not.toEqual({ x: 384, y: 240 });
  });

  test("opening a room's walls drops it", () => {
    const d = drive(demoHouse());
    const { buildingId, levelId } = d.session.place();
    const at = { building: buildingId as string, level: levelId as string };
    d.session.store.dispatch(deleteItems, { ...at, walls: ["w1"] });
    expect(names(d)).toEqual(["Dining room", "Kitchen"]);
  });
});

test("the middle of an L-shaped room lies inside it", () => {
  const polygon: P2[] = [
    [0, 0],
    [240, 0],
    [240, 60],
    [60, 60],
    [60, 240],
    [0, 240],
  ];
  const [x, y] = middleOf({ polygon, holes: [], area: 25200, sides: [] });
  expect(x < 60 || y < 60).toBe(true);
});
