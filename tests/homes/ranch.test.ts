/** The ranch's ground floor, drawn with the tools as a person would (implementation plan §1.1). */

import { expect, test } from "bun:test";
import { planProblems } from "../../src/app/planProblems.ts";
import { updateRoom } from "../../src/commands/roomEdits.ts";
import { wrapFile } from "../../src/model/factory.ts";
import type { RoomUse } from "../../src/model/types.ts";
import { decodeFile, encodeFile } from "../../src/persistence/codec.ts";
import { layoutSheet } from "../../src/plan/sheet.ts";
import { drive } from "../tools/drive.ts";

type XY = [number, number];

export function drawRanch() {
  const d = drive();
  const { ui, store, place } = d.session;
  d.use("room");
  d.drag([0, 0], [56, 28]);
  d.use("wall");
  const wall = (a: XY, b: XY) => d.drag(a, b);
  wall([30, 0], [30, 28]);
  wall([30, 12], [56, 12]);
  wall([30, 16], [56, 16]);
  wall([43, 0], [43, 12]);
  wall([37, 16], [37, 28]);
  wall([43, 16], [43, 28]);
  ui.setDrawing({ kind: "divider" });
  wall([0, 14], [30, 14]);
  d.use("door");
  for (const at of [
    [12, 0.4],
    [36, 12],
    [47, 12],
    [33, 16],
    [47, 16],
    [43, 22],
  ] as XY[])
    d.click(at);
  d.use("opening");
  d.click([30, 14]);
  d.use("window");
  for (const at of [
    [5, 0],
    [20, 0],
    [36, 0],
    [49, 0],
    [56, 6],
    [56, 22],
    [49, 28],
    [33, 28],
    [20, 28],
    [8, 28],
    [0, 7],
    [0, 21],
  ] as XY[])
    d.click(at);
  const names: [string, RoomUse, XY][] = [
    ["Living room", "living", [15, 7]],
    ["Kitchen", "kitchen", [15, 21]],
    ["Hall", "hall", [45, 12]],
    ["Bedroom 2", "bedroom", [36, 6]],
    ["Bedroom 3", "bedroom", [49, 6]],
    ["Bath", "bath", [33, 22]],
    ["Main bath", "bath", [40, 22]],
    ["Main bedroom", "bedroom", [49, 22]],
  ];
  for (const [name, use, [x, y]] of names) {
    // Above the point, clear of the room's label.
    d.use("select");
    d.click([x, y + 3]);
    const item = d.session.selection.items()[0];
    if (item?.kind !== "room") throw new Error(`no room at ${x}, ${y}`);
    const { buildingId, levelId } = place();
    store.dispatch(updateRoom, {
      building: buildingId as never,
      level: levelId as never,
      id: item.id,
      name,
      use,
    });
  }
  return d;
}

test("the ranch: three bedrooms, two baths, drawn, saved and laid out to scale", async () => {
  const d = drawRanch();
  const level = d.level();
  expect(d.areas()).toHaveLength(8);
  expect(
    Object.values(level.rooms)
      .map((r) => r.name)
      .sort(),
  ).toEqual([
    "Bath",
    "Bedroom 2",
    "Bedroom 3",
    "Hall",
    "Kitchen",
    "Living room",
    "Main bath",
    "Main bedroom",
  ]);
  expect(Object.values(level.openings)).toHaveLength(6 + 1 + 12);
  // The opening at the hall's end is made to fit, so nothing needs fixing.
  expect(planProblems(d.session.place().variant)).toEqual([]);
  // Everything inside the outer walls: 1,568 sq ft less the walls themselves.
  const total = d.areas().reduce((a, b) => a + b, 0);
  expect(total).toBeGreaterThan(1400);
  expect(total).toBeLessThan(1568);

  const design = d.session.store.current();
  const r = await decodeFile(await encodeFile(wrapFile(design)));
  expect(r.ok && r.file.design.variants).toEqual(design.variants);

  const sheet = {
    title: "Ranch",
    subtitle: "House, first floor",
    level,
    north: 0,
    scale: 1 / 4,
    dims: true,
    furniture: true,
    date: "",
  } as const;
  // On Tabloid at the usual 1/4 in. Three rows of dimensions on every side need a larger sheet.
  expect(layoutSheet({ ...sheet, full: false, paper: [17, 11] }).fits).toBe(true);
  expect(layoutSheet({ ...sheet, full: true, paper: [17, 11] }).largest).toBe(3 / 16);
  expect(layoutSheet({ ...sheet, full: true, paper: [24, 18] }).fits).toBe(true);

  // Every step of it can be taken back.
  for (let i = 0; i < 100 && Object.keys(d.level().walls).length; i++) d.undo();
  expect(Object.keys(d.level().walls)).toEqual([]);
});
