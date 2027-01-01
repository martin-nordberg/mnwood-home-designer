import { describe, expect, test } from "bun:test";
import { addRoutines } from "../../src/commands/routines.ts";
import { setPrivacy } from "../../src/commands/suites.ts";
import { guestHints, routineHints } from "../../src/hints/flow.ts";
import { row } from "./row.ts";

const guests = (r: ReturnType<typeof row>) => guestHints(r.variant()).map((h) => h.message);

describe("guests [FLOW-06]", () => {
  // The front door is in the left room, and the others are behind it.
  const doors: [number, number][] = [
    [5, 0],
    [10, 6],
    [20, 6],
  ];

  test("shouldn't have to cross a private room", () => {
    const r = row(doors);
    r.use(0, "hall");
    r.use(1, "bedroom");
    r.use(2, "living");
    expect(guests(r)).toEqual(["Living room: guests can only get there through Bedroom"]);
    // It's a guest room that everyone may see.
    r.store.dispatch(setPrivacy, { rooms: [r.at(1)], privacy: "public" });
    expect(guests(r)).toEqual([]);
    r.store.undo();
    expect(guests(r)).toHaveLength(1);
    r.store.dispatch(setPrivacy, { rooms: [r.at(2)], privacy: "private" });
    expect(guests(r)).toEqual([]);
  });

  test("a door to the garden doesn't help", () => {
    const r = row([...doors, [25, 12]]);
    r.use(0, "hall");
    r.use(1, "bedroom");
    r.use(2, "dining");
    expect(guests(r)).toHaveLength(1);
  });

  test("need a bathroom that isn't behind a bedroom", () => {
    const r = row(doors);
    r.use(0, "living");
    r.use(1, "bedroom");
    r.use(2, "bath");
    expect(guests(r)).toEqual(["Guests can only get to a bathroom through a bedroom"]);
    r.use(1, "hall");
    expect(guests(r)).toEqual([]);
  });
});

test("a routine without a way is hinted at [FLOW-03]", () => {
  const r = row([[10, 6]]);
  const stops = [0, 2].map((i) => ({ kind: "room" as const, ...r.at(i) }));
  r.store.dispatch(addRoutines, { routines: { a: { name: "Tea", times: 7, stops } } });
  expect(routineHints(r.variant()).map((h) => h.message)).toEqual([
    "Tea: there's no way to walk between some of its stops",
  ]);
});
