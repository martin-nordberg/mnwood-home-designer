import { describe, expect, test } from "bun:test";
import { flush } from "solid-js";
import { restoreView, saveCurrentView } from "../../src/app/savedViews.ts";
import { deleteView, renameView } from "../../src/commands/views.ts";
import { fromSite, intoSection, lineToSite, looking, toSite } from "../../src/derive/section.ts";
import { wrapFile } from "../../src/model/factory.ts";
import { validateFile } from "../../src/model/schema.ts";
import type { SavedView } from "../../src/model/types.ts";
import { drive } from "./drive.ts";

const house = () => {
  const d = drive();
  d.use("room");
  d.drag([0, 0], [40, 24]);
  d.use("section");
  return d;
};

test("a saved view keeps its look and its sun [VIEW-08, VIEW-10]", () => {
  const d = house();
  const { ui, place } = d.session;
  ui.viewRequests.on((r) => {
    if (r.kind === "camera")
      r.done({
        kind: "iso",
        center: [0, 0, 0],
        unitsPerPx: 1,
        q: [0, 0, 0, 1],
        perspective: false,
        distance: 2,
      });
  });
  ui.setLook("shaded");
  ui.setSun({ day: 172, hour: 9 });
  flush();
  saveCurrentView(d.session, "Morning");
  flush();
  ui.setLook("sketch");
  ui.setSun({ day: 355, hour: 16 });
  flush();
  const [id = ""] = Object.keys(place().variant.savedViews ?? {});
  restoreView(d.session, id);
  flush();
  expect([ui.look(), ui.sun()]).toEqual(["shaded", { day: 172, hour: 9 }]);
});

describe("the section [VIEW-09]", () => {
  test("a click cuts straight through the house, and what's farther back stays", () => {
    const d = house();
    d.click([20, 10.1]);
    const { line, on } = d.session.ui.section();
    expect(on).toBe(true);
    expect(line?.a[1]).toBe(120);
    expect(line?.b[1]).toBe(120);
    expect(line && line.a[0] < 0 && line.b[0] > 480).toBe(true);
    if (!line) return;
    expect(looking(line)).toEqual([0, 1]);
    expect(intoSection(line, [100, 200])).toBe(80);
    expect(intoSection(line, [100, 20])).toBe(-100);
    d.key("x");
    expect(looking(d.session.ui.section().line as typeof line)).toEqual([0, -1]);
    d.key("r");
    expect(looking(d.session.ui.section().line as typeof line)[1]).toBeCloseTo(0);
    d.key("Delete");
    expect(d.session.ui.section()).toEqual({ line: undefined, on: false });
  });

  test("dragging draws one, dragging it moves it, and Escape puts it back", () => {
    const d = house();
    d.drag([10, -2], [10.3, 30]);
    expect(d.session.ui.section().line).toEqual({ a: [120, -24], b: [120, 360] });
    d.drag([10, 12], [15.1, 14]);
    expect(d.session.ui.section().line).toEqual({ a: [180, -24], b: [180, 360] });
    d.drag([0, 0], [20, 20]);
    expect(d.session.ui.section().line).toEqual({ a: [0, 0], b: [240, 240] });
  });

  test("a turned building's section is where it was drawn", () => {
    const place = { x: 100, y: 50, angle: 90, floorZ: 0 };
    const at = toSite(place, [10, 0]);
    expect(at[0]).toBeCloseTo(100);
    expect(at[1]).toBeCloseTo(60);
    expect(fromSite(place, at)[0]).toBeCloseTo(10);
    const l = lineToSite(place, { a: [0, 0], b: [10, 0] });
    expect(looking(l)[0]).toBeCloseTo(-1);
  });
});

describe("saved views [VIEW-09]", () => {
  test("keep what was shown, go into the file, and come back", () => {
    const d = house();
    const { ui, store, place } = d.session;
    const camera: SavedView["camera"] = {
      kind: "free",
      center: [1, 2, 3],
      unitsPerPx: 0.7,
      q: [0, 0, 0, 1],
      perspective: true,
      distance: 2,
    };
    const back: SavedView["camera"][] = [];
    expect(saveCurrentView(d.session, "Kitchen")).toBe("There's no view to save.");
    ui.viewRequests.on((r) => {
      if (r.kind === "camera") r.done(camera);
      if (r.kind === "restoreCamera") back.push(r.camera);
    });
    d.click([20, 10]);
    const { line } = ui.section();
    ui.setRoofsShown(false);
    ui.setDollhouse({ above: true });
    flush();
    expect(saveCurrentView(d.session, "  ")).toBe("A saved view needs a name.");
    expect(saveCurrentView(d.session, "Kitchen")).toBeUndefined();
    flush();
    const [id = ""] = Object.keys(place().variant.savedViews ?? {});
    expect(place().variant.savedViews?.[id]?.look).toBeUndefined();
    const file = JSON.parse(JSON.stringify(wrapFile(store.current())));
    expect(validateFile(file).ok).toBe(true);

    ui.setRoofsShown(true);
    ui.setDollhouse({ above: false });
    ui.setSection({ line: undefined, on: false });
    ui.toggleLevel("a", "b");
    flush();
    expect(restoreView(d.session, id)).toBe(true);
    flush();
    expect(back).toEqual([camera]);
    expect([ui.roofsShown(), ui.dollhouse().above, ui.anyHidden()]).toEqual([false, true, false]);
    expect(ui.section()).toEqual({ line, on: true });

    expect(store.dispatch(renameView, { id, name: "" }).ok).toBe(false);
    store.dispatch(renameView, { id, name: "Sink" });
    store.dispatch(deleteView, { id });
    store.undo();
    flush();
    expect(place().variant.savedViews?.[id]?.name).toBe("Sink");
    expect(restoreView(d.session, "gone")).toBe(false);
  });
});
