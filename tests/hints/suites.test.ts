import { describe, expect, test } from "bun:test";
import { flush } from "solid-js";
import { HINT_PAUSE } from "../../src/app/hints.ts";
import { updateRoom } from "../../src/commands/roomEdits.ts";
import { addSuite, assignSuite, deleteSuite } from "../../src/commands/suites.ts";
import { OUTSIDE, roomGraph } from "../../src/derive/roomGraph.ts";
import { allRooms, suiteAreas } from "../../src/derive/suites.ts";
import { suiteHints } from "../../src/hints/suites.ts";
import type { RoomUse } from "../../src/model/types.ts";
import { drive } from "../tools/drive.ts";

/**
 * Three rooms in a row, each 10 ft wide: left, middle and right, with doors where they're asked
 * for: at these places, in feet.
 */
function row(doors: [number, number][]) {
  const d = drive();
  d.session.ui.setDrawing({ line: "center" });
  d.use("room");
  for (const x of [0, 10, 20]) d.drag([x, 0], [x + 10, 12]);
  d.use("door");
  for (const p of doors) {
    d.hover([...p]);
    d.click([...p]);
  }
  const { store } = d.session;
  const variant = () => {
    const v = store.current().variants[store.currentVariant()];
    if (!v) throw new Error();
    return v;
  };
  const rooms = () => allRooms(variant()).toSorted((a, b) => a.room.seed.x - b.room.seed.x);
  const at = (i: number) => {
    const r = rooms()[i];
    if (!r) throw new Error();
    return { building: r.building, level: r.level, id: r.id };
  };
  const use = (i: number, use: RoomUse) => store.dispatch(updateRoom, { ...at(i), use });
  const suites = (...of: (string | undefined)[]) => {
    store.dispatch(addSuite, { id: "m", suite: { name: "Main", tint: "blue" } });
    store.dispatch(addSuite, { id: "i", suite: { name: "In-law", tint: "rose" } });
    of.forEach((suite, i) => {
      if (suite) store.dispatch(assignSuite, { rooms: [at(i)], suite });
    });
    flush();
  };
  return { d, store, variant, rooms, at, use, suites };
}
const messages = (r: ReturnType<typeof row>) => suiteHints(r.variant()).map((h) => h.message);

describe("rooms and the ways between them [FLOW-05]", () => {
  test("doors join rooms, and a front door leads outside", () => {
    const r = row([
      [10, 6],
      [5, 0],
    ]);
    const { ways } = roomGraph(r.variant());
    const [left, middle] = r.rooms().map((x) => x.key);
    expect(ways).toHaveLength(2);
    expect(ways.find((w) => w.a !== OUTSIDE && w.b !== OUTSIDE)).toMatchObject({ through: "door" });
    const inner = ways.find((w) => ![w.a, w.b].includes(OUTSIDE));
    expect([inner?.a, inner?.b].sort()).toEqual([left, middle].sort() as string[]);
  });
});

describe("suites [SUITE-02 to SUITE-04]", () => {
  test("areas by suite, with what's shared and what's in none", () => {
    const r = row([]);
    r.suites("m", "shared", undefined);
    const areas = suiteAreas(r.variant());
    expect([...areas.keys()].sort()).toEqual(["", "m", "shared"]);
    expect(areas.get("m")).toBeCloseTo(areas.get("") ?? 0, -2);
    r.store.dispatch(deleteSuite, { id: "m" });
    expect(r.rooms()[0]?.room.suite).toBeUndefined();
    expect(suiteAreas(r.variant()).get("m")).toBeUndefined();
  });

  test("one suite is just a house: nothing to say", () => {
    const r = row([]);
    r.suites("m", "m", "m");
    expect(messages(r)).toEqual([]);
  });

  test("each says what it's missing", () => {
    const r = row([
      [5, 0],
      [10, 6],
      [20, 6],
    ]);
    r.suites("m", "shared", "i");
    r.use(0, "kitchen");
    expect(messages(r)).toEqual([
      "Main: no room is a bathroom",
      "Main: no room is a laundry",
      "In-law: no entrance of its own",
      "In-law: no room is a kitchen",
      "In-law: no room is a bathroom",
      "In-law: no room is a laundry",
    ]);
  });

  test("a shared room must be in reach without crossing the other suite", () => {
    // The shared room is on the left, and the in-law suite on the right.
    const r = row([
      [10, 6],
      [20, 6],
    ]);
    r.suites("shared", "m", "i");
    expect(messages(r).filter((m) => m.includes("way"))).toEqual([
      `In-law: no way to ${r.rooms()[0]?.room.name} without crossing another suite`,
    ]);
  });

  test("a range makes a kitchen, and a toilet a bathroom", () => {
    const r = row([]);
    r.suites("m", undefined, "i");
    const before = messages(r).length;
    r.d.session.ui.setDrawing({ fixture: "toilet" });
    r.d.use("fixture");
    r.d.hover([5, 11]);
    r.d.click([5, 11]);
    r.d.session.ui.setDrawing({ cabinet: "appliance:range" });
    r.d.use("cabinet");
    r.d.hover([25, 11]);
    r.d.click([25, 11]);
    expect(messages(r)).toHaveLength(before - 2);
  });

  test("they're in the problems drawer, and select the suite's rooms", async () => {
    const r = row([]);
    r.suites("m", undefined, "i");
    await new Promise((done) => setTimeout(done, HINT_PAUSE + 100));
    flush();
    const found = r.d.session.problems
      .all()
      .filter((p) => p.kind === "hint" && p.id.startsWith("suite"));
    expect(found.length).toBeGreaterThan(4);
    expect(found[0]?.items).toEqual([{ kind: "room", ...r.at(0) }]);
    expect(new Set(found.map((p) => p.id)).size).toBe(found.length);
  });
});
