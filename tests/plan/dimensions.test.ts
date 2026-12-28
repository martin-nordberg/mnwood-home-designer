import { describe, expect, test } from "bun:test";
import { demoHouse } from "../../src/app/demo.ts";
import { changeDim, restoreDims } from "../../src/commands/dims.ts";
import { setDim } from "../../src/commands/setDim.ts";
import { levelArea, levelDims, roomSize } from "../../src/derive/dimensions.ts";
import { roomAreas } from "../../src/derive/levelGraph.ts";
import { labelKey, roomLabel } from "../../src/plan/labels.ts";
import { levelPrimitives } from "../../src/plan/primitives.ts";
import { drive } from "../tools/drive.ts";

type D = ReturnType<typeof drive>;
const at = (d: D) => {
  const { buildingId, levelId } = d.session.place();
  return { building: buildingId as string, level: levelId as string };
};
const texts = (d: D, options = {}) =>
  levelPrimitives(d.level(), options).flatMap((p) => (p.kind === "text" ? [p.text] : []));
const label = (d: D, id: string, text: number, sizes = true) => {
  const l = d.level();
  const area = roomAreas(l).get(id);
  const room = l.rooms[id];
  if (!area || !room) throw new Error("no room");
  return roomLabel(d.graph(), room, area, text, sizes, l.dims.changes[labelKey(id)]);
};

describe("dimensions [DIM-01, DIM-02]", () => {
  test("the overall size is to the outside faces, and rooms show their clear size", () => {
    const d = drive(demoHouse());
    expect(levelDims(d.level(), false).map((x) => [x.key, x.value])).toEqual([
      ["overall:front", 40 * 12 + 7],
      ["overall:left", 28 * 12 + 7],
    ]);
    const all = texts(d);
    expect(all).toContain("40' 7\"");
    expect(all).toContain("15' 6 1/4\" × 13' 6 1/4\"");
    // All off at once.
    const off = texts(d, { dims: false });
    expect(off.some((t) => t.includes("'"))).toBe(false);
    expect(off).toContain("Living room");
  });

  test("full strings go to each opening and partition [DIM-06]", () => {
    const d = drive(demoHouse());
    const full = levelDims(d.level(), true);
    const row = (key: string) => full.filter((x) => x.key.startsWith(key));
    for (const r of ["openings:front", "walls:front", "openings:right", "walls:left"]) {
      const list = row(r);
      expect(list.length).toBeGreaterThan(1);
      // Each string adds up to the overall size.
      const side = r.split(":")[1];
      const total = full.find((x) => x.key === `overall:${side}`)?.value as number;
      expect(list.reduce((s, x) => s + x.value, 0)).toBeCloseTo(total, 6);
    }
    expect(row("walls:front").map((x) => x.value)).toEqual([195.5, 96, 195.5]);
    expect(new Set(full.map((x) => x.key)).size).toBe(full.length);
  });

  test("they move with their row, hide one by one, and come back", () => {
    const d = drive(demoHouse());
    const front = () => levelDims(d.level(), false).find((x) => x.key === "overall:front");
    const y = front()?.a[1] as number;
    d.drag([10, y / 12], [10, y / 12 - 2]);
    expect(front()?.a[1]).toBeCloseTo(y - 24, 6);
    expect(d.session.selection.one()).toMatchObject({ kind: "dim", id: "overall:front" });
    d.session.store.dispatch(changeDim, { ...at(d), keys: ["overall:front"], hidden: true });
    expect(front()).toBeUndefined();
    d.session.store.dispatch(restoreDims, at(d));
    expect(front()?.a[1]).toBe(y);
    expect(d.level().dims.changes).toEqual({});
  });

  test("an L-shaped room shows its largest size", () => {
    const d = drive();
    d.use("wall");
    for (const p of [
      [0, 0],
      [20, 0],
      [20, 8],
      [10, 8],
      [10, 16],
      [0, 16],
      [0, 0],
    ] as const)
      d.click([p[0], p[1]]);
    const [area] = [...roomAreas(d.level()).values()];
    if (!area) throw new Error("no room");
    expect(roomSize(d.graph(), area)).toEqual({ width: 226, depth: 178, max: true });
    expect(texts(d)).toContain("18' 10\" × 14' 10\" max");
  });
});

describe("typing into a dimension [DIM-03]", () => {
  test("clicking a selected one opens the entry, and the right or back wall moves", () => {
    const d = drive(demoHouse());
    const y = (levelDims(d.level(), false)[0]?.a[1] as number) / 12;
    d.click([20, y]);
    expect(d.session.tools.entry()).toBeUndefined();
    d.click([20, y]);
    expect(d.session.tools.entry()?.texts).toEqual(["40' 7\""]);
    expect(d.enter("44")).toBe(true);
    expect(levelDims(d.level(), false)[0]?.value).toBeCloseTo(44 * 12, 9);
    expect(d.level().nodes["n0,0"]?.x).toBe(0);
    // Typing goes straight to the entry too.
    expect(d.key("4")).toBe(true);
    d.enter("41");
    expect(levelDims(d.level(), false)[0]?.value).toBeCloseTo(41 * 12, 9);
    expect(d.areas()).toHaveLength(5);
  });

  test("in a string, the window or partition at its far end moves, or the near one", () => {
    const d = drive(demoHouse());
    const set = (key: string, value: number, end: "a" | "b" = "b") => {
      const r = d.session.store.dispatch(setDim, { ...at(d), key, value, end, full: true });
      return r.ok && levelDims(d.level(), true).find((x) => x.key === key)?.value;
    };
    const keys = (row: string) =>
      levelDims(d.level(), true).flatMap((x) => (x.key.startsWith(row) ? [x.key] : []));
    const [first, second] = keys("openings:front") as [string, string];
    expect(set(first, 72)).toBe(72);
    expect(d.level().openings.o2?.at).toBe(72 - 3.5);
    expect(set(second, 60, "a")).toBe(60);
    const [, hall] = keys("walls:front") as [string, string];
    expect(set(hall, 120)).toBe(120);
    expect(d.level().nodes["n24,0"]?.x).toBe(26 * 12);
    // More than there is room for.
    expect(set(hall, 900)).toBe(false);
  });
});

describe("room labels", () => {
  test("get smaller, turn, and then leave things out to fit", () => {
    const d = drive(demoHouse());
    expect(label(d, "r1", 13)).toMatchObject({ scale: 1, upright: false });
    expect(label(d, "r1", 13)?.lines).toHaveLength(3);
    // The hall is narrow and long.
    expect(label(d, "r3", 13)?.upright).toBe(true);
    expect(label(d, "r1", 30)?.lines.map(([p]) => p)).toEqual(["name", "area"]);
    expect(label(d, "r1", 200)?.lines.map(([p]) => p)).toEqual(["name"]);
  });

  test("can be dragged, also outside with a line to the room", () => {
    const d = drive(demoHouse());
    d.drag([8, 7], [9, 5]);
    expect(d.level().dims.changes[labelKey("r1")]).toEqual({ dx: 12, dy: -24 });
    expect(label(d, "r1", 13)?.leader).toBeUndefined();
    d.drag([9, 5], [-8, 5]);
    expect(label(d, "r1", 13)?.leader).toEqual([
      [-96, 60],
      [96, 84],
    ]);
    // Clicking a label selects its room.
    d.click([8, 21]);
    expect(d.session.selection.one()).toMatchObject({ kind: "room", id: "r2" });
  });
});

test("floor area, inside the rooms and with the walls [DIM-05]", () => {
  const d = drive(demoHouse());
  const l = d.level();
  const a = levelArea(l, roomAreas(l));
  expect(a.outside).toBeCloseTo(487 * 343, 6);
  expect(a.rooms).toBeLessThan(a.outside);
  expect(a.rooms / 144).toBeCloseTo(
    d.areas().reduce((x, y) => x + y),
    6,
  );
});
