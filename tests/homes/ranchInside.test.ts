/** The ranch, finished inside: Phase 3's reference home (implementation plan §1.1). */

import { expect, test } from "bun:test";
import { flush } from "solid-js";
import { planProblems } from "../../src/app/planProblems.ts";
import { changeUnit } from "../../src/commands/cabinets.ts";
import { type PaintTarget, paint } from "../../src/commands/finishes.ts";
import { updateOpening } from "../../src/commands/openings.ts";
import { addScheme, renameScheme } from "../../src/commands/schemes.ts";
import type { Choice } from "../../src/derive/cabinetPlaces.ts";
import { colorOf, lookOf } from "../../src/derive/finishes.ts";
import { itemCorners } from "../../src/derive/items.ts";
import { thingsIn } from "../../src/derive/roomContents.ts";
import { kitchenTriangle } from "../../src/derive/triangle.ts";
import { furnished, wallViews } from "../../src/derive/wallViews.ts";
import { hintsFor } from "../../src/hints/index.ts";
import { wrapFile } from "../../src/model/factory.ts";
import type { FixtureKind, Item, Role } from "../../src/model/types.ts";
import { roomList } from "../../src/outputs/roomList.ts";
import { decodeFile, encodeFile } from "../../src/persistence/codec.ts";
import { home, type XY } from "./home.ts";
import { drawRanch } from "./ranch.test.ts";

const SW = (number: string, name: string, hex: string) => ({
  id: number,
  palette: "Sherwin-Williams",
  number: `SW ${number}`,
  name,
  hex,
});

export function finishRanch() {
  const h = home(drawRanch());
  const { d, store, building } = h;
  const { ui, place } = d.session;
  const level = place().levelId as string;
  const at = { building, level };
  // The windows over the counter, and in the baths, are higher.
  const high = Object.entries(d.level().openings)
    .filter(([, o]) => {
      const w = d.level().walls[o.host.wall];
      const [a, b] = [w && d.level().nodes[w.a], w && d.level().nodes[w.b]];
      return o.type === "doubleHung" && !!a && !!b && Math.min(a.y, b.y) > 27 * 12;
    })
    .map(([id]) => id);
  store.dispatch(updateOpening, { ...at, ids: high, change: { sill: 44, height: 36 } });

  const cabinet = (what: Choice, a: XY, b?: XY) => {
    ui.setDrawing({ cabinet: what });
    d.use("cabinet");
    d.hover(a);
    if (b) d.drag(a, b);
    else d.click(a);
  };
  const fixture = (kind: FixtureKind, p: XY) => {
    ui.setDrawing({ fixture: kind });
    d.use("fixture");
    d.hover(p);
    d.click(p);
  };
  // The kitchen: along the back wall, with an island.
  cabinet("base", [1.5, 27], [18, 27]);
  cabinet("appliance:refrigerator", [3, 27]);
  cabinet("sink:farmhouse", [8, 27]);
  cabinet("appliance:dishwasher", [10.8, 27]);
  cabinet("appliance:range", [14, 27]);
  cabinet("wall", [10.5, 27.3], [18, 27.3]);
  cabinet("appliance:hood", [14, 27.3]);
  cabinet("island", [6, 19], [13, 21.5]);
  // The one at the end is cut off, to walk around it.
  const [run, base] = Object.entries(d.level().items).find(
    ([, i]) => i.type === "cabinets" && i.kind === "base",
  ) as [string, Extract<ReturnType<typeof d.level>["items"][string], { type: "cabinets" }>];
  const last = base.units.at(-1);
  store.dispatch(changeUnit, {
    ...at,
    id: run,
    unit: last?.id as string,
    shape: { ends: { right: { along: 8, back: 8 } } },
  });
  // The baths.
  fixture("tub", [33.5, 27]);
  cabinet("vanity", [30.8, 18.5], [30.8, 22]);
  cabinet("sink:basin", [30.8, 20]);
  fixture("toilet", [36, 22]);
  fixture("shower", [40, 27]);
  cabinet("vanity", [37.8, 18], [37.8, 23]);
  cabinet("sink:basin", [37.8, 20.5]);
  fixture("toilet", [41, 17]);
  d.key("Escape");

  // Two color schemes indoors.
  const side = "interior" as const;
  const roles = (set: Partial<Record<Role, ReturnType<typeof SW>>>) => {
    for (const [role, color] of Object.entries(set))
      store.dispatch(paint, {
        targets: [{ kind: "role", role: role as Role } as PaintTarget],
        finish: { kind: "paint", color: color.id },
        color,
      });
  };
  const { active } = h.variant().schemes.interior;
  store.dispatch(renameScheme, { side, id: active, name: "Warm" });
  roles({
    wall: SW("7036", "Accessible Beige", "#d1c7b8"),
    trim: SW("7008", "Alabaster", "#edeae0"),
    cabinet: SW("7008", "Alabaster", "#edeae0"),
    island: SW("6207", "Retreat", "#7a8076"),
  });
  store.dispatch(addScheme, { side, id: "cool", name: "Cool" });
  roles({
    wall: SW("6204", "Sea Salt", "#cdd2ca"),
    cabinet: SW("6244", "Naval", "#2f3d4c"),
    island: SW("7008", "Alabaster", "#edeae0"),
  });
  flush();
  return h;
}

/** The corners of what it covers, nearest to and farthest from the front left. */
const box = (i: Item): [XY, XY] => {
  const c = itemCorners(i);
  const [x, y] = [c.map((p) => p[0]), c.map((p) => p[1])];
  return [
    [Math.min(...x), Math.min(...y)],
    [Math.max(...x), Math.max(...y)],
  ];
};

test("the ranch inside: a kitchen, two baths and two color schemes", async () => {
  const h = finishRanch();
  const level = h.d.level();
  const id = (name: string) =>
    Object.entries(level.rooms).find(([, r]) => r.name === name)?.[0] as string;
  const inside = (name: string) =>
    thingsIn(level)
      .filter((t) => t.room === id(name))
      .map((t) => t.what)
      .sort();
  expect(inside("Kitchen")).toEqual([
    "dishwasher",
    "hood",
    "range",
    "refrigerator",
    "sink:farmhouse",
  ]);
  expect(inside("Bath")).toEqual(["sink:basin", "toilet", "tub"]);
  expect(inside("Main bath")).toEqual(["shower", "sink:basin", "toilet"]);
  const triangle = kitchenTriangle(level, id("Kitchen"));
  expect(triangle.total).toBeGreaterThan(13 * 12);
  expect(triangle.total).toBeLessThan(26 * 12);

  // Nothing stands in anything else.
  const standing = Object.values(level.items).flatMap((i) =>
    i.type !== "size" && i.z < 36 ? [i] : [],
  );
  standing.forEach((a, n) => {
    for (const b of standing.slice(n + 1)) {
      const [p, q] = [box(a), box(b)];
      const over = [0, 1].every(
        (k) => Math.min(p[1][k as 0], q[1][k as 0]) - Math.max(p[0][k as 0], q[0][k as 0]) > 1,
      );
      expect(over ? `${a.name} in ${b.name}` : "").toBe("");
    }
  });

  // Nothing's broken, and it's a house one could live in.
  expect(planProblems(h.variant())).toEqual([]);
  expect(hintsFor(h.variant()).map((x) => x.message)).toEqual([]);
  h.extent();
  expect(wallViews(level).filter((v) => furnished(level, v)).length).toBeGreaterThanOrEqual(5);

  const design = h.store.current();
  const wall = (scheme: string) => {
    const look = lookOf(h.variant(), design.colors, { side: "interior", id: scheme });
    return colorOf(look.finishes.wall, look);
  };
  expect(h.variant().schemes.interior.order.map(wall)).toEqual(["#d1c7b8", "#cdd2ca"]);
  expect(roomList(design, h.variant()).colors.map((c) => c.name)).toContain("SW 6244 Naval");

  const bytes = await encodeFile(wrapFile(design));
  if (process.env.SAVE_SAMPLE) await Bun.write(process.env.SAVE_SAMPLE, bytes);
  const r = await decodeFile(bytes);
  expect(r.ok && r.file.design.variants).toEqual(design.variants);
});
