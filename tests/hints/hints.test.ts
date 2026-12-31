import { describe, expect, test } from "bun:test";
import { flush } from "solid-js";
import { HINT_PAUSE, wantedHints } from "../../src/app/hints.ts";
import { addLevel } from "../../src/commands/levels.ts";
import { updateRoom } from "../../src/commands/roomEdits.ts";
import { changeHints } from "../../src/commands/structure.ts";
import { type HintKind, hintId } from "../../src/hints/hint.ts";
import { hintsFor } from "../../src/hints/index.ts";
import type { Building, Level, RoomUse, Variant } from "../../src/model/types.ts";
import { drive } from "../tools/drive.ts";

type XY = [number, number];

function house(w = 24, h = 16) {
  const d = drive();
  const { store, place, ui, selection } = d.session;
  ui.setDrawing({ line: "center" });
  d.use("room");
  d.drag([0, 0], [w, h]);
  const variant = () => store.current().variants[store.currentVariant()] as Variant;
  const put = (tool: "door" | "window" | "opening" | "fixture" | "cabinet", at: XY) => {
    d.use(tool);
    d.hover(at);
    d.click(at);
  };
  return {
    d,
    store,
    variant,
    put,
    wall(a: XY, b: XY) {
      d.use("wall");
      d.drag(a, b);
    },
    use([x, y]: XY, use: RoomUse) {
      d.use("select");
      d.click([x, y]);
      const item = selection.items()[0];
      if (item?.kind !== "room") throw new Error("no room");
      const { building, level, id } = item;
      store.dispatch(updateRoom, { building, level, id, use });
      flush();
    },
    addUp() {
      const building = place().buildingId as string;
      store.dispatch(addLevel, { building, id: "up", name: "Up", at: "top", walls: true });
      flush();
    },
    /** Changes the plan directly. */
    edit(change: (l: Level, b: Building) => void) {
      const { buildingId, levelId } = place();
      store.dispatch(
        {
          id: "test",
          label: () => "",
          apply(draft) {
            const b = draft.variants[store.currentVariant()]?.buildings[buildingId as string];
            change(b?.levels[levelId as string] as Level, b as Building);
          },
        },
        {},
      );
      flush();
    },
    hints: (kind: HintKind) =>
      hintsFor(variant())
        .filter((h) => h.kind === kind)
        .map((h) => h.message),
  };
}

describe("reality hints [HINT-01]", () => {
  test("a room without a door", () => {
    const h = house();
    expect(h.hints("entry")).toEqual(["Room: no door or opening leads to it"]);
    h.put("door", [12, 0]);
    expect(h.hints("entry")).toEqual([]);
    h.wall([12, 0], [12, 16]);
    expect(h.hints("entry")).toHaveLength(1);
  });

  test("a narrow hall", () => {
    const h = house();
    h.wall([0, 8], [24, 8]);
    h.wall([0, 11], [24, 11]);
    h.use([18, 9.5], "hall");
    expect(h.hints("passage")).toEqual([`Hall: only 2' 7 1/2" wide`]);
  });

  test("cabinets too near each other", () => {
    const h = house();
    h.d.session.ui.setDrawing({ cabinet: "base" });
    h.d.use("cabinet");
    h.d.drag([4, 15.5], [12, 15.5]);
    expect(h.hints("passage")).toEqual([]);
    h.edit((l) => {
      const [run] = Object.values(l.items);
      if (run?.type !== "cabinets") throw new Error();
      l.items.other = {
        ...(JSON.parse(JSON.stringify(run)) as typeof run),
        kind: "island",
        y: run.y - 24 - 30,
      };
    });
    expect(h.hints("passage")).toEqual([`Cabinets: only 2' 6" of space in front of them`]);
  });

  test("steep stairs and low doors", () => {
    const h = house();
    h.addUp();
    h.d.session.ui.setDrawing({ stair: "straight" });
    h.d.use("stairs");
    h.d.hover([6, 8]);
    h.d.click([6, 8]);
    expect(h.hints("stairs")).toEqual([]);
    expect(h.hints("headroom")).toEqual([]);
    h.edit((_, b) => {
      for (const s of Object.values(b.stairs)) s.tread = 8;
    });
    expect(h.hints("stairs")).toEqual([`Stairs: steep, with treads 8" deep`]);
    h.put("door", [20, 0]);
    h.edit((l) => {
      for (const o of Object.values(l.openings)) o.height = 72;
    });
    expect(h.hints("headroom")).toEqual([`Hinged door: only 6' high`]);
    // The opening above starts where the level's ceiling needs it, but this one's lower.
    h.edit((l) => {
      for (const r of Object.values(l.rooms)) r.ceiling = 84;
    });
    expect(h.hints("headroom").some((m) => /^Stairs: only 5' .* of headroom/.test(m))).toBe(true);
  });

  test("doors that hit a fixture, or each other", () => {
    const h = house();
    h.put("door", [2, 0.4]);
    expect(h.hints("door")).toEqual([]);
    h.d.session.ui.setDrawing({ fixture: "toilet" });
    h.put("fixture", [1, 2]);
    expect(h.hints("door")).toEqual(["Hinged door: opens into the toilet"]);
    h.edit((l) => {
      l.items = {};
    });
    h.put("door", [0.4, 2]);
    h.edit((l) => {
      for (const o of Object.values(l.openings)) o.width = 36;
    });
    expect(h.hints("door")).toEqual(["Hinged door: opens into another door"]);
  });

  test("a tall cabinet in front of a window", () => {
    const h = house();
    h.put("window", [8, 16]);
    h.d.session.ui.setDrawing({ cabinet: "base" });
    h.d.use("cabinet");
    h.d.drag([4, 15.5], [12, 15.5]);
    h.edit((l) => {
      for (const o of Object.values(l.openings)) o.sill = 36;
    });
    expect(h.hints("window")).toEqual([]);
    h.edit((l) => {
      for (const i of Object.values(l.items)) if (i.type !== "size") i.height = 84;
    });
    expect(h.hints("window")).toEqual(["Double-hung window: a cabinet covers part of it"]);
  });

  test("a porch roof across a window upstairs", () => {
    const h = house();
    h.addUp();
    h.d.session.ui.choose(h.d.session.place().buildingId as string, "up");
    h.put("window", [12, 0]);
    expect(h.hints("window")).toEqual([]);
    h.d.session.ui.choose(
      h.d.session.place().buildingId as string,
      Object.values(h.variant().buildings)[0]?.firstFloor as string,
    );
    flush();
    h.d.session.ui.setDrawing({ line: "center" });
    h.d.use("room");
    h.d.drag([6, -10], [18, 0]);
    h.d.use("roof");
    h.d.click([12, -5]);
    h.edit((_, b) => {
      for (const r of Object.values(b.roofs)) r.pitch = 12;
    });
    expect(h.hints("window")).toEqual(["Double-hung window: a roof cuts across it"]);
  });

  test("a bedroom needs a window in an outer wall, and a toilet on its level", () => {
    const h = house();
    h.wall([12, 0], [12, 16]);
    h.use([6, 12], "bedroom");
    h.put("window", [12, 5]);
    expect(h.hints("bedroom")).toEqual(["Bedroom: a bedroom without a window on an outside wall"]);
    h.put("window", [0, 8]);
    expect(h.hints("bedroom")).toEqual([]);
    expect(h.hints("bath")).toEqual(["First floor: bedrooms, but no toilet"]);
    h.d.session.ui.setDrawing({ fixture: "toilet" });
    h.put("fixture", [18, 15]);
    expect(h.hints("bath")).toEqual([]);
  });

  test("a wide room holds up the floor above", () => {
    const h = house(40, 26);
    expect(h.hints("span")).toEqual([]);
    h.addUp();
    expect(h.hints("span")).toHaveLength(1);
    expect(h.hints("span")[0]).toMatch(/^Room: 2[56]' .*across/);
    // A line between two rooms carries nothing, but a wall does.
    h.d.session.ui.setDrawing({ kind: "divider" });
    h.wall([0, 13], [40, 13]);
    expect(h.hints("span")).toHaveLength(1);
    h.edit((l) => {
      for (const w of Object.values(l.walls)) if (w.kind === "divider") w.kind = "interior";
    });
    expect(h.hints("span")).toEqual([]);
  });

  test("outer walls upstairs stand on something", () => {
    const h = house();
    h.addUp();
    expect(h.hints("support")).toEqual([]);
    h.d.session.ui.choose(h.d.session.place().buildingId as string, "up");
    h.d.session.ui.setDrawing({ line: "center" });
    h.d.use("room");
    h.d.drag([24, 0], [32, 16]);
    expect(h.hints("support")).toHaveLength(3);
    expect(h.hints("support").every((m) => m.startsWith("Outer wall: no wall or post"))).toBe(true);
  });
});

describe("which hints show [HINT-02]", () => {
  test("they come a moment later, and one can be dismissed for good, or a kind, or all", async () => {
    const h = house();
    const { problems } = h.d.session;
    const shown = () => {
      flush();
      return problems.all().map((p) => p.message);
    };
    expect(shown()).toEqual([]);
    await new Promise((done) => setTimeout(done, HINT_PAUSE + 100));
    expect(shown()).toEqual(["Room: no door or opening leads to it"]);
    const id = problems.all()[0]?.id as string;
    h.store.dispatch(changeHints, { dismiss: id });
    expect(shown()).toEqual([]);
    h.store.dispatch(changeHints, { restore: true });
    expect(shown()).toHaveLength(1);
    expect(h.store.current().settings.hints).toBeUndefined();
    h.store.dispatch(changeHints, { kind: { id: "entry", off: true } });
    expect(shown()).toEqual([]);
    h.store.dispatch(changeHints, { kind: { id: "entry", off: false } });
    h.store.dispatch(changeHints, { off: true });
    expect(shown()).toEqual([]);
    const all = hintsFor(h.variant());
    expect(wantedHints(all, h.store.current().settings)).toEqual([]);
    expect(all.map(hintId)).toEqual([id]);
  });
});
