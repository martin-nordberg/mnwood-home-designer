import { describe, expect, test } from "bun:test";
import { flush } from "solid-js";
import { demoHouse } from "../../src/app/demo.ts";
import type { Choice } from "../../src/derive/cabinetPlaces.ts";
import { kitchenTriangle } from "../../src/derive/triangle.ts";
import type { Room, Variant } from "../../src/model/types.ts";
import { listCsv, roomList } from "../../src/outputs/roomList.ts";
import { drive } from "../tools/drive.ts";

describe("the kitchen triangle [FLOW-08]", () => {
  test("from front to front, by the shortest way", () => {
    const d = drive();
    d.use("room");
    d.drag([0, 0], [16, 12]);
    const [id] = Object.keys(d.level().rooms) as [string];
    expect(kitchenTriangle(d.level(), id)).toEqual({
      legs: [],
      missing: ["sink", "range", "refrigerator"],
    });
    const add = (cabinet: Choice, x: number) => {
      d.session.ui.setDrawing({ cabinet });
      d.use("cabinet");
      d.hover([x, 11.4]);
      d.click([x, 11.4]);
    };
    add("appliance:range", 3);
    add("appliance:refrigerator", 13);
    const two = kitchenTriangle(d.level(), id);
    expect(two.legs.map((l) => [l.from, l.to])).toEqual([["range", "refrigerator"]]);
    expect(two.total).toBeUndefined();
    expect(two.missing).toEqual(["sink"]);
    const [leg] = two.legs;
    expect(leg?.length).toBeGreaterThan(108);
    expect(leg?.length).toBeLessThan(132);
    // It shows while the kitchen or something in it is selected.
    const labels = () => d.shapes().flatMap((s) => (s.kind === "label" ? [s.text] : []));
    d.use("select");
    d.click([8, 3]);
    flush();
    expect(labels()).toHaveLength(1);
    d.click([3, 11]);
    flush();
    expect(labels()).toHaveLength(1);
  });
});

describe("the list of rooms and colors [OUT-03]", () => {
  const design = structuredClone(demoHouse());
  const v = Object.values(design.variants)[0] as Variant;
  const house = v.buildings[v.buildingOrder[0] as string];
  const rooms = Object.values(house?.levels ?? {}).flatMap((l) => Object.values(l.rooms));
  const study = rooms.find((r) => r.name === "Study") as Room;
  study.name = 'Study, or "den"';
  study.finishes = { wall: { kind: "paint", color: "c1" } };
  design.colors.c1 = {
    id: "c1",
    palette: "Sherwin-Williams",
    number: "SW 6207",
    name: "Retreat",
    hex: "#7a8076",
  };
  const list = roomList(design, v);

  test("has every room, with its size, area and colors", () => {
    const row = list.rooms.find((r) => r.room === study.name);
    expect(row).toMatchObject({
      building: "House",
      level: "First floor",
      size: `15' 6 1/4" × 11' 6 1/4"`,
      walls: "SW 6207 Retreat",
      floor: "White oak",
      ceiling: "Usual color",
    });
    expect(row?.area).toBeCloseTo(178.8, 0);
    expect(list.rooms.length).toBe(rooms.length + 1);
  });

  test("says where each color is", () => {
    expect(list.colors).toEqual([
      {
        name: "SW 6207 Retreat",
        hex: "#7a8076",
        palette: "Sherwin-Williams",
        where: 'Study, or "den" (walls)',
      },
    ]);
  });

  test("goes into a spreadsheet with its commas and quotes", () => {
    const csv = listCsv(list).split("\r\n");
    expect(csv[0]).toBe("Building,Level,Room,Size,Area (sq ft),Suite,Walls,Ceiling,Trim,Floor");
    expect(csv.find((l) => l.includes("den"))).toContain(
      `House,First floor,"Study, or ""den""","15' 6 1/4"" × 11' 6 1/4""",179,,SW 6207 Retreat,`,
    );
    expect(csv.at(-2)).toBe('SW 6207 Retreat,#7a8076,Sherwin-Williams,"Study, or ""den"" (walls)"');
  });
});
