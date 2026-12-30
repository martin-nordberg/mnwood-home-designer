import { describe, expect, test } from "bun:test";
import { addLevel, duplicateLevel, moveLevel } from "../../src/commands/levels.ts";
import { levelDims } from "../../src/derive/dimensions.ts";
import { levelGraph, roomAreas } from "../../src/derive/levelGraph.ts";
import { floorHeights } from "../../src/model/levels.ts";
import type { Building, Level, Variant } from "../../src/model/types.ts";
import { drive } from "../tools/drive.ts";

function house() {
  const d = drive();
  d.use("room");
  d.drag([0, 0], [40, 28]);
  d.drag([40, 0], [56, 20]);
  d.use("wall");
  d.drag([20, 0], [20, 28]);
  d.use("window");
  d.click([10, 0]);
  const { store, place } = d.session;
  const building = place().buildingId as string;
  const b = () =>
    (store.current().variants[store.currentVariant()] as Variant).buildings[building] as Building;
  return { d, store, building, b };
}

describe("levels [LEVEL-03]", () => {
  test("a new one starts with the outer walls below it, as one empty floor", () => {
    const { store, building, b } = house();
    store.dispatch(addLevel, { building, id: "up", name: "Second", at: "top", walls: true });
    const up = b().levels.up as Level;
    const below = b().levels[b().firstFloor] as Level;
    expect(levelGraph(up).outlines).toEqual(levelGraph(below).outlines);
    // Neither the wall down the middle nor the one between the two parts comes along.
    expect(levelGraph(up).rooms).toHaveLength(1);
    expect(Object.keys(up.rooms)).toHaveLength(1);
    expect(Object.values(up.walls).every((w) => w.kind === "exterior")).toBe(true);
    expect(up.openings).toEqual({});
  });

  test("a copy has everything, with IDs of its own", () => {
    const { store, building, b } = house();
    const first = b().firstFloor;
    const [dim] = levelDims(b().levels[first] as Level, true);

    store.dispatch(duplicateLevel, { building, from: first, id: "copy", name: "Copy" });
    const [a, c] = [b().levels[first], b().levels.copy] as [Level, Level];
    expect(b().levelOrder).toEqual([first, "copy"]);
    expect(roomAreas(c).size).toBe(roomAreas(a).size);
    expect(Object.keys(c.openings)).toHaveLength(1);
    for (const key of ["nodes", "walls", "rooms", "openings"] as const)
      for (const id of Object.keys(c[key])) expect(a[key][id]).toBeUndefined();
    expect(levelDims(c, true)[0]?.value).toBe(dim?.value as number);
  });

  test("two change places, and the first floor stays at zero", () => {
    const { store, building, b } = house();
    const first = b().firstFloor;
    store.dispatch(addLevel, { building, id: "up", name: "Second", at: "top" });
    store.dispatch(moveLevel, { building, id: first, by: 1 });
    expect(b().levelOrder).toEqual(["up", first]);
    expect(b().firstFloor).toBe("up");
    expect(floorHeights(b()).get("up")).toBe(0);
    expect(store.dispatch(moveLevel, { building, id: first, by: 1 }).ok).toBe(false);
    store.undo();
    expect(b().firstFloor).toBe(first);
  });

  test("drawing snaps to the corners of the level underneath [LEVEL-02]", () => {
    const { d, building } = house();
    d.session.store.dispatch(addLevel, { building, id: "up", name: "Second", at: "top" });
    d.session.ui.choose(building, "up");
    d.session.ui.setUnderlay("below");
    d.use("room");
    d.drag([0.3, 0.3], [20.2, 27.8]);
    const xs = Object.values(d.level().nodes).map((n) => n.x / 12);
    expect(new Set(xs)).toEqual(new Set([0, 20]));
  });
});
