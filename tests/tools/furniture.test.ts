import { describe, expect, test } from "bun:test";
import { copyItems, pasteClip, placeClip } from "../../src/commands/clip.ts";
import { itemCorners } from "../../src/derive/items.ts";
import type { Item } from "../../src/model/types.ts";
import { itemLabel } from "../../src/plan/labels.ts";
import { levelPrimitives } from "../../src/plan/primitives.ts";
import { drive } from "./drive.ts";

/** A room with its walls' inside faces 7 in from the lines. */
const withRoom = () => {
  const d = drive();
  d.use("room");
  d.drag([0, 0], [20, 15]);
  return d;
};
const items = (d: ReturnType<typeof drive>) => Object.values(d.level().items);
const box = (i: Item) => {
  const c = itemCorners(i);
  const xs = c.map((p) => p[0]);
  const ys = c.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(
    (n) => Math.round(n * 100) / 100,
  );
};

describe("size rectangles [FIX-07]", () => {
  test("a click places a common size, with its back to the wall it's near", () => {
    const d = withRoom();
    d.use("furniture");
    // The back wall, inside: 180 - 7.
    d.click([8, 11.2]);
    expect(items(d)[0]).toMatchObject({ name: "King bed", width: 76, depth: 80, angle: 0 });
    expect(box(items(d)[0] as Item)[3]).toBe(173);
    // The left wall: it turns by itself, and is as deep as it is wide from there.
    d.session.ui.setDrawing({ size: "dresser" });
    d.click([1.3, 5]);
    const dresser = items(d)[1] as Item;
    expect(dresser.angle).toBe(90);
    expect(box(dresser)).toEqual([7, 30, 27, 90]);
  });

  test("it goes into corners and beside others", () => {
    const d = withRoom();
    d.use("furniture");
    d.click([4, 11.2]);
    const [x0, , x1, y1] = box(items(d)[0] as Item);
    expect([x0, y1]).toEqual([7, 173]);
    d.session.ui.setDrawing({ size: "nightstand" });
    d.click([((x1 as number) + 15) / 12, 13.6]);
    const table = box(items(d)[1] as Item);
    expect(table[0]).toBe(x1 as number);
    expect(table[3]).toBe(173);
  });

  test("a drag draws one of its own size, and R turns the next one", () => {
    const d = withRoom();
    d.use("furniture");
    d.drag([4, 4], [9, 7]);
    expect(items(d)[0]).toMatchObject({ width: 60, depth: 36, x: 78, y: 66, name: "Furniture" });
    d.hover([14, 7]);
    d.key("r");
    d.click([14, 7]);
    expect(items(d)[1]?.angle).toBe(90);
  });

  test("moving, resizing by a side, and turning", () => {
    const d = withRoom();
    d.use("furniture");
    d.click([10, 7]);
    d.use("select");
    const [id] = Object.keys(d.level().items) as [string];
    const at = d.session.place();
    d.session.selection.set([
      { kind: "item", building: at.buildingId as string, level: at.levelId as string, id },
    ]);
    d.hover([-9, -9]); // the browser takes a turn between events, and so does the selection
    expect(d.shapes().filter((s) => s.kind === "handle")).toHaveLength(4);
    // Its right side, at 10 ft and 38 in.
    d.drag([13.1667, 7], [14.1667, 7]);
    expect(items(d)[0]).toMatchObject({ width: 88, depth: 80, x: 126, y: 84 });
    d.key("r");
    expect(items(d)[0]?.angle).toBe(90);
    d.key("R");
    expect(items(d)[0]?.angle).toBe(0);
    d.drag([10.5, 7], [11.5, 6]);
    expect(items(d)[0]).toMatchObject({ x: 138, y: 72 });
    d.undo();
    d.undo();
    d.undo();
    d.undo();
    expect(items(d)[0]).toMatchObject({ width: 76, x: 120 });
  });

  test("a copied room brings its furniture, mirrored too", () => {
    const d = withRoom();
    d.use("furniture");
    d.session.ui.setDrawing({ size: "dresser" });
    d.click([1.3, 5]);
    const clip = copyItems(d.level(), { rooms: Object.keys(d.level().rooms) });
    if (!clip) throw new Error("nothing copied");
    expect(clip.items).toHaveLength(1);
    const m = placeClip(clip, { dx: 360, dy: 0, mirror: true });
    expect(m.items[0]?.angle).toBe(270);
    const { buildingId, levelId } = d.session.place();
    d.session.store.dispatch(pasteClip, {
      building: buildingId as string,
      level: levelId as string,
      clip: m,
    });
    // Against the right wall of the copy, that's the left one's mirror image.
    expect(box(items(d)[1] as Item)).toEqual([360 + 213, 30, 360 + 233, 90]);
  });

  test("labels show what fits, and turn along a narrow one", () => {
    const item = { type: "size", x: 0, y: 0, angle: 0, color: "blue" } as const;
    const bed: Item = { ...item, name: "King bed", width: 76, depth: 80 };
    expect(itemLabel(bed, 6, true)?.lines).toEqual(["King bed", '76" × 80"']);
    expect(itemLabel(bed, 6, false)?.lines).toEqual(["King bed"]);
    const shelf: Item = { ...item, name: "Bookcase", width: 8, depth: 60 };
    expect(itemLabel(shelf, 6, true)).toMatchObject({ lines: ["Bookcase"], angle: 90 });
    expect(itemLabel(bed, 60, true)).toBeUndefined();
  });

  test("it's drawn below the walls, in its own color", () => {
    const d = withRoom();
    d.use("furniture");
    d.click([10, 7]);
    const prims = levelPrimitives(d.level(), { text: 6 }).filter((p) => p.id.startsWith("item:"));
    expect(prims.map((p) => p.style)).toEqual(["item-blue", "item", "item"]);
    expect(prims.every((p) => p.layer === "items")).toBe(true);
  });
});
