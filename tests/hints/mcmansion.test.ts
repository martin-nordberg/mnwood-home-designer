import { describe, expect, test } from "bun:test";
import { flush } from "solid-js";
import { demoHouse } from "../../src/app/demo.ts";
import { wantedHints } from "../../src/app/hints.ts";
import { updateOpening } from "../../src/commands/openings.ts";
import { updatePlatform } from "../../src/commands/platforms.ts";
import { changeHints } from "../../src/commands/structure.ts";
import { applyStyle } from "../../src/commands/styles.ts";
import { hintsFor } from "../../src/hints/index.ts";
import type { Building, Level, Variant } from "../../src/model/types.ts";
import { drive } from "../tools/drive.ts";

function house() {
  const d = drive(demoHouse());
  const { store, place, ui } = d.session;
  const variant = () => store.current().variants[store.currentVariant()] as Variant;
  const building = place().buildingId as string;
  // With shutters.
  store.dispatch(applyStyle, { building, style: "colonial", parts: ["trim"] });
  const b = () => variant().buildings[building] as Building;
  return {
    d,
    store,
    building,
    b,
    windows: (ids: string[], change: object) =>
      store.dispatch(updateOpening, { building, level: "first", ids, change }),
    porch(x: number, width: number) {
      ui.setDrawing({ platform: "porch", porchRoof: "gable" });
      d.use("platform");
      d.drag([x, -5], [x + width, 0]);
      d.key("Escape");
      flush();
    },
    all: () => hintsFor(variant()),
    teased: () =>
      hintsFor(variant())
        .filter((h) => h.kind === "mcmansion")
        .map((h) => h.message),
  };
}

/** Shutters have a hint of their own in the sample house. */
const about = (list: string[], word: string) => list.filter((m) => m.includes(word));

describe("“McMansion” hints [HINT-03]", () => {
  test("only show once they're asked for", () => {
    const h = house();
    const shown = () =>
      wantedHints(h.all(), h.store.current().settings).filter((x) => x.kind === "mcmansion");
    expect(h.teased()).not.toEqual([]);
    expect(shown()).toEqual([]);
    h.store.dispatch(changeHints, { kind: { id: "mcmansion", off: false } });
    expect(h.store.current().settings.hints).toEqual({ kindsOn: ["mcmansion"] });
    expect(shown()).toHaveLength(h.teased().length);
    // The others are as before.
    h.store.dispatch(changeHints, { kind: { id: "stairs", off: true } });
    h.store.dispatch(changeHints, { kind: { id: "mcmansion", off: true } });
    expect(h.store.current().settings.hints).toEqual({ kindsOff: ["stairs"] });
    h.store.undo();
    h.store.undo();
    expect(shown()).toHaveLength(h.teased().length);
  });

  test("windows without room for shutters", () => {
    const h = house();
    expect(about(h.teased(), "shutters")).toEqual([
      "2 windows on the front have no room for shutters that could cover them, beside others with shutters",
    ]);
    const crowded = Object.entries((h.b().levels.first as Level).openings)
      .filter(([, o]) => o.host.wall === "w1" && o.type === "doubleHung" && o.at < 15 * 12)
      .map(([id]) => id);
    h.windows(crowded, { shutters: "none" });
    expect(about(h.teased(), "shutters")).toEqual([]);
  });

  test("three kinds of windows", () => {
    const h = house();
    const [a, b] = Object.entries((h.b().levels.first as Level).openings)
      .filter(([, o]) => o.host.wall === "w1" && o.type === "doubleHung")
      .map(([id]) => id) as [string, string];
    h.windows([a], { grille: "diamond" });
    expect(about(h.teased(), "kinds of windows")).toEqual([]);
    h.windows([b], { head: "arched" });
    const [hint] = about(h.teased(), "kinds of windows");
    expect(hint).toStartWith("3 kinds of windows on the front: double-hung");
    expect(hint).toContain("diamond");
    expect(hint).toContain("round arch");
  });

  test("gables in a crowd, and columns like sticks", () => {
    const h = house();
    for (const x of [0, 10, 20]) h.porch(x, 7);
    expect(about(h.teased(), "gables")).toEqual([]);
    h.porch(30, 7);
    expect(about(h.teased(), "gables")).toEqual(["4 gables on the front compete"]);
    expect(about(h.teased(), "sticks")).toEqual([]);
    const [id, p] = Object.entries(h.b().platforms)[0] as [string, Building["platforms"][string]];
    const columns = { ...(p.columns as NonNullable<typeof p.columns>), width: 4 };
    h.store.dispatch(updatePlatform, { building: h.building, id, change: { columns } });
    expect(about(h.teased(), "sticks")).toHaveLength(1);
  });
});
