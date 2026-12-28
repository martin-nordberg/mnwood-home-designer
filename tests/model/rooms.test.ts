import { describe, expect, test } from "bun:test";
import { demoHouse } from "../../src/app/demo.ts";
import { updateRoom } from "../../src/commands/roomEdits.ts";
import { WALL_DEFAULTS } from "../../src/data/defaults.ts";
import { DOORS, ENTRY_WIDTH, usualSize } from "../../src/data/openings.ts";
import { ROOM_NAMES, SUGGESTED_NAMES, useFromName } from "../../src/data/rooms.ts";
import { newLevel } from "../../src/model/factory.ts";
import type { RoomUse } from "../../src/model/types.ts";
import { drive } from "../tools/drive.ts";

test("the usual sizes are those of requirements §22 [DP-06]", () => {
  expect(newLevel("x")).toMatchObject({ ceiling: 96, floorThickness: 12 });
  expect(WALL_DEFAULTS.interior.thickness).toBe(4.5);
  expect(WALL_DEFAULTS.exterior.thickness).toBe(7);
  expect(DOORS.hinged).toMatchObject({ width: 32, height: 80 });
  expect(ENTRY_WIDTH).toBe(36);
  expect(usualSize("doubleHung", "exterior")).toEqual({ width: 36, height: 48, sill: 32 });
});

describe("room names and uses [DP-05]", () => {
  test("a name says what the room is for", () => {
    const say: [string, RoomUse | undefined][] = [
      ["Bedroom 2", "bedroom"],
      ["Main bath", "bath"],
      ["Bathroom", "bath"],
      ["Walk-in closet", "closet"],
      ["Butler's pantry", "pantry"],
      ["Four-season room", "conservatory"],
      ["Study", "office"],
      ["Upstairs landing", "stairs"],
      ["Grandma's place", undefined],
    ];
    for (const [name, use] of say) expect([name, useFromName(name)]).toEqual([name, use]);
    // Every name the program gives itself is understood, and so is every one it offers.
    for (const [use, name] of Object.entries(ROOM_NAMES))
      expect(useFromName(name)).toBe(use === "other" ? undefined : (use as RoomUse));
    for (const name of SUGGESTED_NAMES) expect(useFromName(name)).toBeDefined();
  });

  test("naming sets the use, and choosing a use names a room without a name", () => {
    const d = drive(demoHouse());
    const { buildingId, levelId } = d.session.place();
    const at = { building: buildingId as string, level: levelId as string };
    const change = (id: string, c: { name?: string; use?: RoomUse }) => {
      d.session.store.dispatch(updateRoom, { ...at, id, ...c });
      const { name, use } = d.level().rooms[id] ?? {};
      return [name, use];
    };
    expect(change("r4", { name: "Library" })).toEqual(["Library", "library"]);
    expect(change("r4", { name: "Martha" })).toEqual(["Martha", "library"]);
    expect(change("r4", { use: "bedroom" })).toEqual(["Martha", "bedroom"]);
    expect(change("r3", { name: "Room 2" })).toEqual(["Room 2", "hall"]);
    expect(change("r3", { use: "kitchen" })).toEqual(["Kitchen 2", "kitchen"]);
    expect(change("r3", { use: "entry" })).toEqual(["Entry", "entry"]);
  });
});
