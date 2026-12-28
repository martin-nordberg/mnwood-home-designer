import { describe, expect, test } from "bun:test";
import { demoHouse } from "../../src/app/demo.ts";
import type { SelItem } from "../../src/app/selection.ts";
import { copyItems, parseClip, placeClip } from "../../src/commands/clip.ts";
import { drive } from "./drive.ts";

type D = ReturnType<typeof drive>;
const at = (d: D) => {
  const { buildingId, levelId } = d.session.place();
  return { building: buildingId as string, level: levelId as string };
};
const pick = (d: D, ...items: [string, string][]) => {
  d.session.selection.set(items.map(([kind, id]) => ({ kind, ...at(d), id }) as SelItem));
  d.hover([-90, -90]);
};
const roomNames = (d: D) =>
  Object.values(d.level().rooms)
    .map((r) => r.name)
    .sort();

describe("copying [FILE-05, FILE-10]", () => {
  test("a room brings the walls beside it, only as long as it is, and its openings", () => {
    const d = drive(demoHouse());
    const clip = copyItems(d.level(), { rooms: ["r2"] });
    if (!clip) throw new Error("nothing copied");
    expect(clip.walls).toHaveLength(4);
    // The wall to the hall runs on past the living room.
    const [xs, ys] = [0, 1].map((k) => clip.walls.flatMap((w) => [w.a[k], w.b[k]])) as [
      number[],
      number[],
    ];
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([0, 192]);
    expect([Math.min(...ys), Math.max(...ys)]).toEqual([168, 336]);
    expect(clip.openings.map((o) => o.item.type).sort()).toEqual(["double", "fixed"]);
    // It survives the clipboard, and nothing else does.
    expect(parseClip(JSON.stringify(clip))).toEqual(clip);
    expect(parseClip("hello")).toBeUndefined();
    expect(parseClip('{"mnhd-clipboard": 1, "walls": "all"}')).toBeUndefined();
  });

  test("a duplicate is placed with a click, lines up, and has a life of its own", () => {
    const d = drive(demoHouse());
    pick(d, ["room", "r2"]);
    d.hover([8, 21]);
    expect(d.session.clipboard.duplicate()).toBe(true);
    // Taken hold of in its middle, and put down just past the house's right end.
    // The pen jumps there without moving in between.
    d.click([48.2, 21.1]);
    expect(roomNames(d)).toContain("Dining room 2");
    expect(d.session.selection.one()).toMatchObject({ kind: "room" });
    expect(d.session.ui.tool()).toBe("select");
    // Its left wall is the house's own right one.
    const xs = Object.values(d.level().nodes).map((n) => n.x);
    expect(Math.max(...xs)).toBe(56 * 12);
    expect(d.areas()).toHaveLength(6);
    const copy = Object.values(d.level().rooms).find((r) => r.name === "Dining room 2");
    expect(copy?.use).toBe("dining");
    d.undo();
    expect(roomNames(d)).toHaveLength(5);
  });

  test("a mirrored copy has its doors the other way", () => {
    const d = drive(demoHouse());
    const clip = copyItems(d.level(), { rooms: ["r4"] });
    if (!clip) throw new Error("nothing copied");
    const m = placeClip(clip, { dx: 0, dy: 0, mirror: true });
    const door = (c: typeof clip) => c.openings.find((o) => o.item.type === "hinged");
    expect(door(m)?.item.swing).not.toBe(door(clip)?.item.swing);
    expect(door(m)?.at[0]).toBeCloseTo(24 * 12 + 40 * 12 - (door(clip)?.at[0] ?? 0), 6);
    // Twice is the same as never, and so are four turns.
    expect(placeClip(m, { dx: 0, dy: 0, mirror: true })).toEqual(clip);
    const round = placeClip(clip, { dx: 0, dy: 0, turns: 4 });
    expect(round.walls[0]?.a).toEqual(clip.walls[0]?.a as never);
  });

  test("it can be turned while it's placed, and dropped with Esc", () => {
    const d = drive();
    d.use("room");
    d.drag([0, 0], [20, 10]);
    const [id] = Object.keys(d.level().rooms) as [string];
    pick(d, ["room", id]);
    d.session.clipboard.duplicate();
    d.hover([10, 5]);
    d.key("r");
    d.click([40, 10]);
    const [a, b] = d.areas();
    expect(a).toBeCloseTo(b as number, 6);
    const ys = Object.values(d.level().nodes).map((n) => n.y);
    expect(Math.max(...ys) - Math.min(...ys)).toBe(240);
  });

  test("a window alone goes into the nearest wall, and into another variant's level", () => {
    const d = drive(demoHouse());
    pick(d, ["opening", "o2"]);
    const text = d.session.clipboard.copyText();
    const other = drive();
    other.use("room");
    other.drag([0, 0], [20, 12]);
    expect(other.session.clipboard.paste(text)).toBe(true);
    other.click([10, 12]);
    expect(Object.values(other.level().openings)).toHaveLength(1);
    expect(other.session.selection.one()).toMatchObject({ kind: "opening" });
    // Pasted in the open there's nothing to put it in.
    other.session.clipboard.paste(text);
    other.click([10, 40]);
    expect(Object.values(other.level().openings)).toHaveLength(1);
  });

  test("Enter puts it right where it was: on another level", () => {
    const d = drive(demoHouse());
    pick(d, ["wall", "w5"]);
    const text = d.session.clipboard.copyText();
    const other = drive();
    other.session.clipboard.paste(text);
    other.key("Enter");
    const [w] = Object.values(other.level().walls);
    expect(other.level().nodes[w?.a as string]).toMatchObject({ x: 192, y: 0 });
    expect(Object.values(other.level().openings)).toHaveLength(2);
  });
});
