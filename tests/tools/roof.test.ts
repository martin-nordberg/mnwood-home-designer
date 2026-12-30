/** Roofs on the walls below them [ROOF-01, ROOF-02, ROOF-03]. */

import { describe, expect, test } from "bun:test";
import { planProblems } from "../../src/app/planProblems.ts";
import { addLevel } from "../../src/commands/levels.ts";
import { styleRoof, updateRoof, updateRoofEdge } from "../../src/commands/roofs.ts";
import { deleteLevel } from "../../src/commands/structure.ts";
import { ROOF_STYLES } from "../../src/data/roofs.ts";
import { besideLevel } from "../../src/derive/beside.ts";
import { levelPieces } from "../../src/derive/pieces.ts";
import { roofLines } from "../../src/derive/roofLines.ts";
import { regionsOf, roofPlans } from "../../src/derive/roofs.ts";
import { createManifoldKernel } from "../../src/geometry/kernel/manifold.ts";
import type { RoofStyle } from "../../src/geometry/roofs/roof.ts";
import { buildSolid, type SolidMesh } from "../../src/geometry/solids.ts";
import type { Building, Level, Variant } from "../../src/model/types.ts";
import { levelPrimitives } from "../../src/plan/primitives.ts";
import { drive } from "./drive.ts";

const k = await createManifoldKernel();

function house(...rooms: [[number, number], [number, number]][]) {
  const d = drive();
  d.use("room");
  for (const [a, b] of rooms.length
    ? rooms
    : [
        [
          [0, 0],
          [40, 28],
        ] as const,
      ])
    d.drag([...a], [...b]);
  const { store, place } = d.session;
  const building = place().buildingId as string;
  const variant = () => store.current().variants[store.currentVariant()] as Variant;
  const b = () => variant().buildings[building] as Building;
  const first = b().firstFloor;
  return {
    d,
    b,
    building,
    first,
    store,
    roofs: () => [...roofPlans(b()).values()],
    one: () => {
      const [r] = [...roofPlans(b()).values()];
      if (!r) throw new Error("no roof");
      return r;
    },
    pieces: (id = first) => levelPieces(b().levels[id] as Level, besideLevel(b(), id)),
  };
}

const box = (m: SolidMesh) => {
  const lo = [1e9, 1e9, 1e9];
  const hi = [-1e9, -1e9, -1e9];
  m.positions.forEach((v, i) => {
    lo[i % 3] = Math.min(lo[i % 3] as number, v);
    hi[i % 3] = Math.max(hi[i % 3] as number, v);
  });
  return { lo, hi } as { lo: [number, number, number]; hi: [number, number, number] };
};

describe("an automatic roof [ROOF-01]", () => {
  test("a click puts a gable roof on the whole house, and one undo takes it away", () => {
    const h = house();
    h.d.use("roof");
    h.d.click([20, 14]);
    const r = h.one();
    expect(r.result.ok).toBe(true);
    const kinds = r.edges.map((e) => e.spec.kind).sort();
    expect(kinds).toEqual(["gable", "gable", "slope", "slope"]);
    // The gables are on the short ends.
    for (const e of r.edges)
      if (e.spec.kind === "gable") expect(Math.abs(e.b[1] - e.a[1])).toBeGreaterThan(100);
    expect(h.d.session.selection.one()?.kind).toBe("roof");
    h.store.undo();
    expect(h.roofs()).toEqual([]);
  });

  test("a second click on the same part doesn't add another one", () => {
    const h = house();
    h.d.use("roof");
    h.d.click([20, 14]);
    h.d.click([20, 14]);
    expect(h.roofs()).toHaveLength(1);
  });

  test("all styles work on an L-shaped house", () => {
    const h = house(
      [
        [0, 0],
        [40, 28],
      ],
      [
        [40, 0],
        [60, 14],
      ],
    );
    h.d.use("roof");
    h.d.click([20, 14]);
    for (const style of Object.keys(ROOF_STYLES) as RoofStyle[]) {
      h.store.dispatch(styleRoof, { building: h.building, id: h.one().id, style, pitch: 6 });
      expect([style, h.one().result.ok]).toEqual([style, true]);
    }
  });

  test("the walls of the gables rise into the roof, and the others end at the ceiling", () => {
    const h = house();
    h.d.use("roof");
    h.d.click([20, 14]);
    const r = h.one();
    if (!r.result.ok) throw new Error(r.result.message);
    const tops = h
      .pieces()
      .filter((p) => p.item?.kind === "wall")
      .map((p) => Math.round(box(buildSolid(k, p.spec)).hi[2] + p.at[2]));
    tops.sort((a, b) => a - b);
    expect(tops[0]).toBeLessThan(r.bearing + 1);
    expect(tops.at(-1) as number).toBeGreaterThan(r.result.roof.top - 15);
    expect(tops.at(-1) as number).toBeLessThan(r.result.roof.top);
  });

  test("the roof's mesh reaches from its eaves to its ridge", () => {
    const h = house();
    h.d.use("roof");
    h.d.click([20, 14]);
    const r = h.one();
    const p = h.pieces().find((x) => x.item?.kind === "roof");
    if (!p || !r.result.ok) throw new Error("no roof");
    const { lo, hi } = box(buildSolid(k, p.spec));
    expect(hi[2]).toBeCloseTo(r.result.roof.top - r.floor, 1);
    expect(hi[0] - lo[0]).toBeCloseTo(40 * 12 + 24, 0);
  });
});

describe("edges [ROOF-02]", () => {
  test("clicking one selects it, and it can have its own pitch", () => {
    const h = house();
    h.d.use("roof");
    h.d.click([20, 14]);
    h.d.click([20, 0]);
    const s = h.d.session.selection.one();
    if (s?.kind !== "roofEdge") throw new Error("no edge");
    const [id, edge] = s.id.split("/") as [string, string];
    const at = { building: h.building, id, edge };
    h.store.dispatch(updateRoofEdge, { ...at, change: { pitch: 12 } });
    expect(h.one().edges.filter((e) => e.spec.pitch === 12)).toHaveLength(1);
    expect(h.one().result.ok).toBe(true);
    h.store.dispatch(updateRoofEdge, at);
    expect(h.one().edges.every((e) => e.spec.pitch === 6)).toBe(true);
  });

  test("a pitch of nothing is refused", () => {
    const h = house();
    h.d.use("roof");
    h.d.click([20, 14]);
    const bad = { building: h.building, id: h.one().id, change: { pitch: 0 } };
    expect(h.store.dispatch(updateRoof, bad).ok).toBe(false);
  });

  test("the plan shows its eaves dashed, and its ridge and pitches while it's worked on", () => {
    const h = house();
    h.d.use("roof");
    h.d.click([20, 14]);
    const level = h.b().levels[h.first] as Level;
    const roofs = h.roofs();
    const of = (roofDetail: boolean) =>
      levelPrimitives(level, { roofs, roofDetail }).filter((p) => p.layer === "roofs");
    expect(of(false).map((p) => p.style)).toEqual(["dashed"]);
    const texts = of(true).flatMap((p) => (p.kind === "text" ? [p.text] : []));
    expect(texts.sort()).toEqual(["6:12", "6:12", "Gable", "Gable"]);
    expect(of(true).some((p) => p.id.endsWith(":ridges"))).toBe(true);
  });
});

describe("under other levels", () => {
  /** A second floor over the left half only. */
  function partly() {
    const h = house([
      [0, 0],
      [40, 28],
    ]);
    h.store.dispatch(addLevel, {
      building: h.building,
      id: "up",
      name: "Second",
      at: "top",
      walls: false,
    });
    h.d.session.ui.choose(h.building, "up");
    h.d.use("room");
    h.d.drag([0, 0], [20, 28]);
    h.d.session.ui.choose(h.building, h.first);
    return h;
  }

  test("only what has nothing above it gets a roof, and the side at the taller wall is flat against it", () => {
    const h = partly();
    const [r, ...more] = regionsOf(h.b(), h.first);
    expect(more).toEqual([]);
    expect((r?.area ?? 0) / 144).toBeCloseTo(20 * 28, -1);
    expect(r?.edges.filter((e) => e.against)).toHaveLength(1);
    h.d.use("roof");
    h.d.click([10, 14]);
    expect(h.roofs()).toEqual([]);
    h.d.click([30, 14]);
    expect(h.one().edges.filter((e) => e.spec.kind === "none")).toHaveLength(1);
    expect(h.one().result.ok).toBe(true);
  });

  test("a level's roofs go with it", () => {
    const h = partly();
    h.d.session.ui.choose(h.building, "up");
    h.d.use("roof");
    h.d.click([10, 14]);
    expect(h.roofs()).toHaveLength(1);
    h.store.dispatch(deleteLevel, { building: h.building, id: "up" });
    expect(h.roofs()).toEqual([]);
    expect(planProblems(h.store.current().variants[h.store.currentVariant()] as Variant)).toEqual(
      [],
    );
  });
});

test("a drag makes a roof of its own, as over a porch", () => {
  const h = house();
  h.d.use("roof");
  h.d.drag([10, -10], [30, -1]);
  const r = h.one();
  expect("points" in r.roof.outline).toBe(true);
  expect(r.covers).toBe(false);
  expect(r.result.ok).toBe(true);
});

describe("several roofs [ROOF-03, ROOF-05]", () => {
  /** A T: a wide part with a narrower wing to the front, each with its own roof. */
  function tee() {
    const h = house(
      [
        [0, 0],
        [40, 24],
      ],
      [
        [12, -16],
        [28, 0],
      ],
    );
    h.d.use("roof");
    h.d.drag([0, 0], [40, 24]);
    h.d.drag([12, -16], [28, 0]);
    return h;
  }

  test("drawn ones end on the outside of the walls", () => {
    const h = tee();
    const [r] = h.roofs();
    const xs = r?.edges.map((e) => e.a[0]) ?? [];
    const walls = h.d
      .graph()
      .outlines.flat()
      .map((p) => p[0]);
    expect(Math.min(...xs)).toBeCloseTo(Math.min(...walls), 3);
    expect(Math.max(...xs)).toBeCloseTo(Math.max(...walls), 3);
    expect(h.roofs().every((x) => x.covers && x.result.ok)).toBe(true);
  });

  test("they cut each other, with nothing of one in the room of the other", () => {
    const h = tee();
    const [a, b] = h.pieces().filter((p) => p.item?.kind === "roof");
    if (!a?.spec.roof || !b?.spec.roof) throw new Error("no roofs");
    expect(a.spec.roof.rooms).toHaveLength(1);
    expect(b.spec.roof.rooms).toHaveLength(1);
    // Only the second gives up what both would have.
    expect([a.spec.roof.layers.length, b.spec.roof.layers.length]).toEqual([0, 1]);
    expect(buildSolid(k, b.spec).positions.length).toBeGreaterThan(0);
  });

  test("the plan shows a valley where they meet, and no eaves under another roof", () => {
    const h = tee();
    const [main, wing] = h.roofs();
    if (!main || !wing) throw new Error("no roofs");
    const { folds, eaves } = roofLines(main, h.roofs());
    // The ridge, and two valleys at 45 degrees.
    const sloping = folds.filter(
      ([p, q]) => Math.abs(Math.abs(p[0] - q[0]) - Math.abs(p[1] - q[1])) < 0.5,
    );
    expect(sloping).toHaveLength(2);
    const front = Math.min(...eaves.flat().map((p) => p[1]));
    const along = eaves.filter(([p, q]) => p[1] < front + 1 && q[1] < front + 1);
    expect(along).toHaveLength(2);
  });

  test("a wing's ridge runs into the main roof, whichever way it's longer", () => {
    const h = tee();
    const wing = h.roofs()[1];
    if (!wing?.result.ok) throw new Error("no roof");
    const [joined, ...more] = wing.edges.filter((e) => e.joins !== undefined);
    expect(more).toEqual([]);
    expect(joined?.spec.kind).toBe("gable");
    // Halfway into the main part, which is 24 ft deep.
    expect(joined?.spec.overhang).toBeCloseTo(12 * 12, -1);
    expect(h.roofs()[0]?.edges.some((e) => e.joins !== undefined)).toBe(false);
  });

  test("a porch roof lies against the house, lower and flatter", () => {
    const h = house();
    h.d.use("roof");
    h.d.drag([10, -10], [30, 0]);
    const r = h.one();
    expect(r.edges.map((e) => e.spec.kind).filter((x) => x === "none")).toHaveLength(1);
    expect(r.roof).toMatchObject({ pitch: 3, raise: -12 });
    expect(r.result.ok).toBe(true);
  });

  test("a glass roof has panes, bars and no ceiling under it", () => {
    const h = house();
    h.d.use("roof");
    h.d.click([20, 14]);
    const id = h.one().id;
    const ceilings = () => h.pieces().filter((p) => p.spec.ceiling).length;
    expect(ceilings()).toBe(1);
    h.store.dispatch(updateRoof, { building: h.building, id, change: { kind: "glass" } });
    expect(ceilings()).toBe(0);
    const roofs = h.pieces().filter((p) => p.item?.kind === "roof");
    expect(roofs.map((p) => !!p.glass).sort()).toEqual([false, true]);
    for (const p of roofs) expect(buildSolid(k, p.spec).positions.length).toBeGreaterThan(100);
  });

  test("steeper sides get less overhang, unless eaves may end at different heights", () => {
    const h = house();
    h.d.use("roof");
    h.d.click([20, 14]);
    const r = h.one();
    const i = r.edges.findIndex((e) => e.spec.kind === "slope");
    const edge = r.edges[i]?.keys[0] as string;
    const at = { building: h.building, id: r.id };
    h.store.dispatch(updateRoofEdge, { ...at, edge, change: { pitch: 12 } });
    const heights = () => {
      const x = h.one();
      if (!x.result.ok) throw new Error(x.result.message);
      const low = x.result.roof.faces
        .filter((f) => f.speed)
        .map((f) => Math.min(...f.loops.flat().map((p) => p[2])));
      return Math.max(...low) - Math.min(...low);
    };
    expect(heights()).toBeCloseTo(0, 2);
    h.store.dispatch(updateRoof, { ...at, change: { levelEaves: false } });
    expect(heights()).toBeCloseTo(6, 1);
  });
});
