/** Painting: what a click means, and what surfaces look like then [COLOR-01 to COLOR-05, COLOR-08]. */

import { describe, expect, test } from "bun:test";
import { flush } from "solid-js";
import { demoHouse } from "../../src/app/demo.ts";
import {
  type Aim,
  covers,
  paintBrush,
  type Reach,
  targetOf,
  widened,
} from "../../src/app/painting.ts";
import { copyItems, pasteClip, placeClip } from "../../src/commands/clip.ts";
import { paint } from "../../src/commands/finishes.ts";
import { addScheme, deleteScheme, renameScheme, useScheme } from "../../src/commands/schemes.ts";
import { besideLevel } from "../../src/derive/beside.ts";
import { lookOf, type Surface, surfaceColor } from "../../src/derive/finishes.ts";
import { levelPieces } from "../../src/derive/pieces.ts";
import { wrapFile } from "../../src/model/factory.ts";
import {
  BASIC_PALETTE,
  customColor,
  paintColor,
  paletteFile,
  parsePaletteFile,
} from "../../src/model/paint.ts";
import type { Building, Level, PaintColor, Variant } from "../../src/model/types.ts";
import { decodeFile, encodeFile } from "../../src/persistence/codec.ts";
import { drive } from "../tools/drive.ts";

const RED = customColor("#aa2211");
const BLUE = customColor("#2244aa");

function painted() {
  const d = drive(demoHouse());
  const { store, painter, ui } = d.session;
  const variant = () => store.current().variants[store.currentVariant()] as Variant;
  const [building, b0] = Object.entries(variant().buildings)[0] as [string, Building];
  const level = b0.firstFloor;
  const b = () => variant().buildings[building] as Building;
  const surfaces = (on = level) =>
    levelPieces(b().levels[on] as Level, besideLevel(b(), on)).flatMap((p) =>
      p.surfaces.map((s, slot) => ({ s, slot, piece: p })),
    );
  const room = (name: string, on = level) =>
    Object.entries(b().levels[on]?.rooms ?? {}).find(([, r]) => r.name === name)?.[0] as string;
  const look = () => lookOf(variant(), store.current().colors);
  return {
    ...d,
    building,
    level,
    b,
    variant,
    surfaces,
    room,
    find(test: (s: Surface) => boolean): Aim {
      const hit = surfaces().find(({ s }) => test(s));
      if (!hit) throw new Error("no such surface");
      return { surface: hit.s, building, level };
    },
    click(a: Aim, color: PaintColor | undefined, reach: Reach = "auto") {
      ui.setBrush(color ? paintBrush(color) : {});
      flush();
      painter.click(a, reach);
      flush();
    },
    /** How many surfaces have a color. */
    count: (hex: string, test: (s: Surface) => boolean = () => true) =>
      surfaces().filter(({ s }) => test(s) && surfaceColor(s, look()) === hex).length,
    colors: () => Object.keys(store.current().colors),
  };
}

describe("painting with a click", () => {
  test("a wall paints all walls of its room, and no other side of them", () => {
    const p = painted();
    const kitchen = p.room("Kitchen");
    const wall = (s: Surface) => s.role === "wall" && s.room === kitchen;
    const all = p.surfaces().filter(({ s }) => wall(s)).length;
    expect(all).toBeGreaterThan(3);
    p.click(p.find(wall), RED);
    expect(p.count(RED.hex, wall)).toBe(all);
    expect(p.count(RED.hex)).toBe(all);
    p.undo();
    expect(p.count(RED.hex)).toBe(0);
    expect(p.colors()).toEqual([]);
  });

  test("Ctrl paints one wall, which then keeps its color when the room is painted", () => {
    const p = painted();
    const kitchen = p.room("Kitchen");
    const wall = (s: Surface) => s.role === "wall" && s.room === kitchen;
    const first = p.find(wall);
    p.click(first, RED, "surface");
    const accents = p.count(RED.hex);
    expect(accents).toBeGreaterThan(0);
    p.click(
      p.find((s) => wall(s) && !s.mine),
      BLUE,
    );
    expect(p.count(RED.hex)).toBe(accents);
    expect(p.count(BLUE.hex, wall)).toBeGreaterThan(0);
    // A plain click on an accent wall means that wall.
    p.click(
      p.find((s) => !!s.mine),
      BLUE,
    );
    expect(p.count(RED.hex)).toBe(0);
    // And taking paint off gives it back to the room.
    p.click(
      p.find((s) => !!s.mine),
      undefined,
    );
    expect(p.surfaces().some(({ s }) => s.mine)).toBe(false);
    expect(p.colors()).toEqual([BLUE.id]);
  });

  test("trim is painted in the whole home, or with Shift in one room", () => {
    const p = painted();
    const trim = p.find((s) => s.role === "trim" && s.room === p.room("Kitchen"));
    p.click(trim, RED);
    expect(p.count(RED.hex)).toBe(p.surfaces().filter(({ s }) => s.role === "trim").length);
    expect(widened("auto", trim)).toBe("room");
    p.click(trim, BLUE, "room");
    const blue = p.surfaces().filter(({ s }) => s.role === "trim" && s.room === trim.surface.room);
    expect(p.count(BLUE.hex)).toBe(blue.length);
    expect(p.count(RED.hex)).toBeGreaterThan(0);
    expect(
      widened(
        "auto",
        p.find((s) => s.role === "wall"),
      ),
    ).toBe("home");
  });

  test("an outer wall has siding outside and paint inside, and doors have two sides", () => {
    const p = painted();
    p.click(
      p.find((s) => s.role === "siding"),
      RED,
    );
    expect(p.count(RED.hex, (s) => s.role !== "siding")).toBe(0);
    p.click(
      p.find((s) => s.role === "frontDoor"),
      BLUE,
    );
    expect(p.count(BLUE.hex, (s) => s.role === "door")).toBe(0);
    const door = p.surfaces().filter(({ s }) => s.role === "frontDoor");
    expect(new Set(door.map(({ piece }) => piece.item?.id)).size).toBe(1);
  });

  test("what's shown while pointing is what the click paints", () => {
    const p = painted();
    const { painter, ui } = p.session;
    ui.setBrush(paintBrush(RED));
    flush();
    for (const reach of ["auto", "surface", "room", "home"] as Reach[])
      for (const role of ["wall", "trim", "door", "siding", "floor", "ceiling", "roof"] as const) {
        const hit = p.surfaces().find(({ s }) => s.role === role);
        if (!hit) continue;
        const aim = { surface: hit.s, building: p.building, level: p.level };
        const trial = painter.trial(aim, reach);
        if (!trial) throw new Error("no trial");
        const shown = p.surfaces().filter(({ s }) => trial.covers(s, aim)).length;
        expect(shown).toBeGreaterThan(0);
        painter.click(aim, reach);
        expect([role, reach, p.count(RED.hex)]).toEqual([role, reach, shown]);
        p.undo();
      }
  });

  test("a color can be picked up from the house", () => {
    const p = painted();
    const { ui, painter } = p.session;
    const siding = p.find((s) => s.role === "siding");
    ui.setSampling(true);
    flush();
    painter.click(siding, "auto");
    flush();
    expect(ui.sampling()).toBe(false);
    expect(ui.brush()?.color?.hex).toBe(siding.surface.base);
    p.click(siding, RED);
    ui.setSampling(true);
    flush();
    painter.click(
      p.find((s) => s.role === "siding"),
      "auto",
    );
    flush();
    expect(ui.brush()?.color).toEqual(RED);
    expect(ui.brush()?.finish).toMatchObject({ kind: "material", id: "clapboard" });
  });

  test("glass and the cut tops of walls can't be painted", () => {
    const p = painted();
    const glass = p.surfaces().find(({ piece }) => piece.glass);
    expect(
      glass && targetOf({ surface: glass.s, building: "", level: "" }, "auto"),
    ).toBeUndefined();
    expect(
      covers({ kind: "role", role: "wall" }, { base: "#000000" }, { building: "", level: "" }),
    ).toBe(false);
  });
});

describe("the colors of a design [COLOR-02]", () => {
  test("they're saved with it, and a color it doesn't have is refused", async () => {
    const p = painted();
    p.click(
      p.find((s) => s.role === "wall"),
      RED,
    );
    p.click(
      p.find((s) => s.role === "wall" && !s.set),
      BLUE,
      "surface",
    );
    const design = p.session.store.current();
    const r = await decodeFile(await encodeFile(wrapFile(design)));
    expect(r.ok && r.file.design.variants).toEqual(design.variants);
    expect(r.ok && r.file.design.colors).toEqual(design.colors);
    const bad = p.session.store.dispatch(paint, {
      targets: [{ kind: "role", role: "trim" }],
      finish: { kind: "paint", color: "nope" },
    });
    expect(bad.ok).toBe(false);
  });

  test("a copied room keeps its colors and its accent wall, also mirrored", () => {
    for (const mirror of [false, true]) {
      const d = drive();
      const { store, painter, ui, place } = d.session;
      d.use("room");
      d.drag([0, 0], [12, 10]);
      const { buildingId: building, levelId: level } = place() as {
        buildingId: string;
        levelId: string;
      };
      const accent = (l: Level) =>
        levelPieces(l).flatMap((p) => {
          const i = p.surfaces.findIndex((s) => s.mine);
          return i < 0
            ? []
            : [
                {
                  angle: Math.round((p.angle * 180) / Math.PI),
                  room: p.surfaces[i]?.room,
                  side: i,
                },
              ];
        });
      const right = levelPieces(d.level()).find(
        (p) =>
          p.at[0] > 100 &&
          p.id.startsWith("wall:") &&
          p.surfaces.some((s) => s.role === "wall") &&
          Math.abs(Math.sin(p.angle)) > 0.9,
      );
      const surface = right?.surfaces.find((s) => s.role === "wall") as Surface;
      ui.setBrush(paintBrush(RED));
      flush();
      painter.click({ surface, building, level }, "surface");
      const clip = copyItems(
        d.level(),
        { rooms: Object.keys(d.level().rooms) },
        store.current().colors,
      );
      if (!clip) throw new Error("nothing copied");
      expect(clip.colors).toEqual([RED]);
      store.dispatch(pasteClip, {
        building,
        level,
        clip: placeClip(clip, { dx: 400, dy: 0, mirror }),
      });
      flush();
      const marks = accent(d.level());
      expect(marks).toHaveLength(2);
      expect(new Set(marks.map((m) => m.room)).size).toBe(2);
      // The copy's accent is on its right, or on its left if it's mirrored.
      const walls = levelPieces(d.level()).filter((p) => p.surfaces.some((s) => s.mine));
      const xs = walls.map((p) => p.at[0]).sort((a, b) => a - b);
      expect((xs[1] as number) > 400 + 72).toBe(!mirror);
    }
  });
});

describe("palettes [COLOR-02]", () => {
  test("they go to a file and back, and a bad file says what's wrong", () => {
    const r = parsePaletteFile(paletteFile([BASIC_PALETTE]));
    expect(r.ok && r.palettes).toEqual([{ name: "Basic colors", colors: BASIC_PALETTE.colors }]);
    const bad = parsePaletteFile("{");
    expect(bad.ok || bad.message).toMatch(/isn't JSON/);
    const c = { number: "SW 7008", name: "Alabaster", hex: "#EDEAE0" };
    expect(paintColor("Sherwin-Williams", c).id).toBe("sherwin-williams-sw-7008");
  });
});

describe("color schemes [COLOR-09, COLOR-10]", () => {
  test("switching changes every surface of a role, and rooms keep their own paint", () => {
    const p = painted();
    const { store } = p.session;
    const side = "interior" as const;
    const kitchen = p.room("Kitchen");
    p.click(
      p.find((s) => s.role === "wall" && s.room === kitchen),
      RED,
    );
    store.dispatch(addScheme, { side, id: "two", name: "Two" });
    store.dispatch(paint, { targets: [{ kind: "role", role: "wall" }], ...paintBrush(BLUE) });
    flush();
    const reds = p.count(RED.hex);
    expect(p.count(BLUE.hex)).toBeGreaterThan(reds);
    const before = p.surfaces().map((x) => x.piece);
    store.dispatch(useScheme, { side, id: "first" });
    flush();
    expect(p.count(BLUE.hex)).toBe(0);
    expect(p.count(RED.hex)).toBe(reds);
    // No piece is made anew for it.
    expect(p.surfaces().every((x, i) => x.piece === before[i])).toBe(true);
    // Pointing at a scheme shows it without a change.
    const tried = lookOf(p.variant(), store.current().colors, { side, id: "two" });
    expect(tried.finishes.wall).toEqual({ kind: "paint", color: BLUE.id });
    expect(p.variant().schemes.interior.active).toBe("first");
  });

  test("an accent wall follows the scheme", () => {
    const p = painted();
    const { store, painter, ui } = p.session;
    ui.setBrush({ finish: { kind: "role", role: "accent" } });
    flush();
    painter.click(
      p.find((s) => s.role === "wall"),
      "surface",
    );
    store.dispatch(paint, { targets: [{ kind: "role", role: "accent" }], ...paintBrush(BLUE) });
    flush();
    expect(p.count(BLUE.hex)).toBe(p.surfaces().filter(({ s }) => s.mine).length);
    expect(p.count(BLUE.hex)).toBeGreaterThan(0);
  });

  test("new walls take the scheme's colors, and the last scheme can't be deleted", () => {
    const d = drive();
    const { store } = d.session;
    store.dispatch(paint, { targets: [{ kind: "role", role: "siding" }], ...paintBrush(RED) });
    d.use("room");
    d.drag([0, 0], [12, 10]);
    const v = Object.values(store.current().variants)[0] as Variant;
    const look = lookOf(v, store.current().colors);
    const siding = levelPieces(d.level()).flatMap((p) =>
      p.surfaces.filter((s) => s.role === "siding"),
    );
    expect(siding.length).toBeGreaterThan(3);
    for (const s of siding) expect(surfaceColor(s, look)).toBe(RED.hex);
    const side = "exterior" as const;
    expect(store.dispatch(deleteScheme, { side, id: "first" }).ok).toBe(false);
    store.dispatch(addScheme, { side, id: "b", name: "B" });
    store.dispatch(renameScheme, { side, id: "b", name: " Dark " });
    expect(store.dispatch(renameScheme, { side, id: "b", name: " " }).ok).toBe(false);
    store.dispatch(deleteScheme, { side, id: "first" });
    const left = (Object.values(store.current().variants)[0] as Variant).schemes.exterior;
    expect(left).toMatchObject({ order: ["b"], active: "b", schemes: { b: { name: "Dark" } } });
    expect(Object.keys(store.current().colors)).toEqual([RED.id]);
  });
});
