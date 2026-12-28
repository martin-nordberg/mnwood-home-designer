import { describe, expect, test } from "bun:test";
import { demoHouse } from "../../src/app/demo.ts";
import { resizeRoom, setWallLength } from "../../src/commands/moveWall.ts";
import { roomAreas } from "../../src/derive/levelGraph.ts";
import { roomSides } from "../../src/derive/roomSides.ts";
import { drive } from "./drive.ts";

type D = ReturnType<typeof drive>;
const at = (d: D) => {
  const { buildingId, levelId } = d.session.place();
  return { building: buildingId as string, level: levelId as string };
};
/** A wall's ends in feet. */
const ends = (d: D, id: string) => {
  const w = d.level().walls[id];
  const [a, b] = [d.level().nodes[w?.a as string], d.level().nodes[w?.b as string]];
  return [a?.x, a?.y, b?.x, b?.y].map((v) => (v as number) / 12);
};
const size = (d: D, id: string) => {
  const area = roomAreas(d.level()).get(id);
  return area && roomSides(d.graph(), area);
};

describe("moving walls [WALL-04]", () => {
  test("neighbors stretch, tees follow, and the room next door gives up the space", () => {
    const d = drive(demoHouse());
    const names = Object.values(d.level().rooms).map((r) => r.name);
    d.drag([16, 12], [18, 12.5]); // between the dining room and the hall
    expect(ends(d, "w5")).toEqual([18, 0, 18, 28]);
    // The wall between living and dining stands on it, and reaches it still.
    expect(ends(d, "w7")).toEqual([0, 14, 18, 14]);
    expect(Object.values(d.level().rooms).map((r) => r.name)).toEqual(names);
    d.undo();
    expect(ends(d, "w5")).toEqual([16, 0, 16, 28]);
    expect(d.session.store.canUndo()).toBe(false);
  });

  test("an outer wall takes its corners along, and stops at a wall that's in the way", () => {
    const d = drive(demoHouse());
    d.drag([40, 2], [44, 2]);
    expect(ends(d, "w1")).toEqual([0, 0, 44, 0]);
    expect(ends(d, "w8")).toEqual([24, 12, 44, 12]);
    // Pushed far past the partition at 24 ft, which stands on the front wall.
    d.drag([44, 2], [10, 2]);
    expect(ends(d, "w2")[0]).toBeCloseTo(24 + 1 / 12, 6);
    expect(d.areas()).toHaveLength(5);
  });

  test("slanted neighbors keep their angle", () => {
    const d = drive();
    d.use("wall");
    for (const p of [
      [0, 0],
      [20, 0],
      [26, 10],
      [0, 10],
      [0, 0],
    ] as [number, number][])
      d.click(p, { shift: true });
    d.use("select");
    const top = Object.entries(d.level().walls).find(([id]) => {
      const e = ends(d, id);
      return e[1] === 10 && e[3] === 10;
    })?.[0] as string;
    d.drag([10, 9.9], [10, 14.9]);
    const e = ends(d, top);
    expect(e[1]).toBeCloseTo(15, 6);
    expect(Math.max(e[0] as number, e[2] as number)).toBeCloseTo(29, 6);
  });

  test("a straight neighbor comes along, and Ctrl leaves it with a jog (R-2)", () => {
    const build = () => {
      const d = drive();
      d.use("room");
      d.drag([0, 0], [10, 10]);
      d.drag([10, 0], [20, 10]);
      d.use("select");
      return d;
    };
    const together = build();
    together.drag([5, 9.9], [5, 11.9]);
    expect(Math.max(...Object.values(together.level().nodes).map((n) => n.y))).toBe(144);
    expect(together.areas().every((a) => Math.abs(a - (together.areas()[0] ?? 0)) < 8)).toBe(true);
    expect(Object.keys(together.level().walls)).toHaveLength(7);
    const alone = build();
    alone.drag([5, 9.9], [5, 11.9], { ctrl: true });
    expect(Object.keys(alone.level().walls)).toHaveLength(8);
    expect(alone.areas()).toHaveLength(2);
    expect((alone.areas()[1] ?? 0) - (alone.areas()[0] ?? 0)).toBeGreaterThan(10);
  });

  test("Esc puts it back, and the clear space shows while it moves", () => {
    const d = drive(demoHouse());
    const before = d.level();
    const { tools } = d.session;
    const p = (x: number, y: number) => ({
      p: [x * 12, y * 12] as const,
      perPx: 0.5,
      shift: false,
      ctrl: false,
      alt: false,
      fine: false,
      type: "mouse",
      hit: () => ({ kind: "wall" as const, id: "w5" }),
    });
    tools.down(p(16, 5));
    tools.drag(p(18, 5), { x: 0, y: 0 });
    d.hover([18, 5]);
    expect(d.shapes().flatMap((s) => (s.kind === "label" ? [s.text] : []))).toEqual([
      "17' 6 1/4\"",
      "5' 7 1/2\"",
    ]);
    expect(d.key("Escape")).toBe(true);
    expect(d.level()).toBe(before);
    expect(d.shapes()).toEqual([]);
  });

  test("a wall dropped on another becomes part of it", () => {
    const d = drive();
    d.use("wall");
    d.drag([0, 0], [10, 0], { shift: true });
    d.drag([4, 3], [14, 3], { shift: true });
    d.use("select");
    d.drag([8, 3], [8, 0]);
    expect(Object.keys(d.level().walls)).toHaveLength(2);
    expect(Object.keys(d.level().nodes)).toHaveLength(3);
  });
});

describe("typed sizes [WALL-11]", () => {
  test("a room's width moves its right wall, or the left one (R-1)", () => {
    const d = drive(demoHouse());
    const go = (side: "left" | "right" | "front" | "back", feet: number) =>
      d.session.store.dispatch(resizeRoom, { ...at(d), id: "r3", side, size: feet * 12 });
    expect(go("right", 10).ok).toBe(true);
    expect(size(d, "r3")?.width).toBeCloseTo(120, 9);
    expect(ends(d, "w5")[0]).toBe(16);
    expect(go("left", 11).ok).toBe(true);
    expect(size(d, "r3")?.width).toBeCloseTo(132, 9);
    expect(ends(d, "w5")[0]).toBeLessThan(16);
    expect(go("back", 30).ok).toBe(true);
    expect(size(d, "r3")?.depth).toBeCloseTo(360, 9);
    // More than there is.
    const all = d.level();
    expect(go("right", 60)).toMatchObject({ ok: false });
    expect(d.level()).toBe(all);
  });

  test("a wall's length moves the wall it ends at, or its loose end", () => {
    const d = drive(demoHouse());
    const r = d.session.store.dispatch(setWallLength, {
      ...at(d),
      id: "w1",
      length: 504,
      end: "b",
    });
    expect(r.ok).toBe(true);
    expect(ends(d, "w2")).toEqual([42, 0, 42, 28]);
    const loose = drive();
    loose.use("wall");
    loose.drag([0, 0], [10, 0]);
    const [id] = Object.keys(loose.level().walls) as [string];
    loose.session.store.dispatch(setWallLength, { ...at(loose), id, length: 60, end: "a" });
    expect(ends(loose, id)).toEqual([5, 0, 10, 0]);
  });
});
