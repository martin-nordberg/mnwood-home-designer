import { describe, expect, test } from "bun:test";
import { demoHouse } from "../../src/app/demo.ts";
import { addLevel } from "../../src/commands/levels.ts";
import { setGround } from "../../src/commands/structure.ts";
import { groundAt, groundLine, groundOf, landOf, sideHeights } from "../../src/derive/ground.ts";
import { landPieces, outdoorPieces } from "../../src/derive/land.ts";
import { toSite } from "../../src/derive/section.ts";
import { buildingBox } from "../../src/derive/site.ts";
import { walkGrid } from "../../src/flow/grid.ts";
import { createManifoldKernel } from "../../src/geometry/kernel/manifold.ts";
import { buildSolid } from "../../src/geometry/solids.ts";
import type { Building, Variant } from "../../src/model/types.ts";
import { drive } from "../tools/drive.ts";

const BOX = [0, 0, 480, 240] as const;

const walkOut = () => {
  const d = drive(demoHouse());
  const { store } = d.session;
  const variant = () => store.current().variants[store.currentVariant()] as Variant;
  const id = variant().buildingOrder[0] as string;
  const house = () => variant().buildings[id] as Building;
  const low = { building: id, id: "low", name: "Basement", at: "bottom", walls: true } as const;
  expect(store.dispatch(addLevel, low).ok).toBe(true);
  const ground = { front: 0, right: "slope", back: -96, left: "slope" } as const;
  expect(store.dispatch(setGround, { id, ground }).ok).toBe(true);
  return { ...d, variant, house, id };
};

describe("the ground [SITE-08]", () => {
  test("sides that slope join the level ones, also round a corner", () => {
    expect(sideHeights({ front: 0, right: "slope", back: -96, left: "slope" }, BOX)).toEqual([
      [0, 0],
      [0, -96],
      [-96, -96],
      [-96, 0],
    ]);
    // Three in a row, by their lengths.
    const [, right, back, left] = sideHeights(
      { front: 0, right: -96, back: "slope", left: "slope" },
      BOX,
    );
    expect(right).toEqual([-96, -96]);
    expect(back).toEqual([-96, -32]);
    expect(left).toEqual([-32, 0]);
  });

  test("it's flat until told otherwise", () => {
    const d = drive(demoHouse());
    const v = d.session.place().variant;
    expect(landOf(v).parts).toEqual([]);
    expect(groundAt(v, [99, -400])).toBe(groundOf(v));
  });

  test("a walk-out: low behind, high before, and even between", () => {
    const h = walkOut();
    const [x0, y0, x1, y1] = buildingBox(h.house()) as [number, number, number, number];
    const base = groundOf(h.variant());
    const at = (x: number, y: number) =>
      groundAt(h.variant(), toSite(h.house().place, [x, y])) - base;
    const middle = (x0 + x1) / 2;
    expect(at(middle, y0 - 1)).toBeCloseTo(0, 1);
    expect(at(middle, y1 + 1)).toBeCloseTo(-96, 1);
    expect(at(x0 - 1, (y0 + y1) / 2)).toBeCloseTo(-48, 1);
    // The garage stands level on its own ground.
    const garage = h.variant().buildings.garage as Building;
    const own = buildingBox(garage) as [number, number, number, number];
    const near = toSite(garage.place, [(own[0] + own[2]) / 2, own[1]]);
    expect(groundAt(h.variant(), near) - base).toBeCloseTo(0, 1);
    h.undo();
    expect(landOf(h.variant()).parts).toEqual([]);
  });

  test("a step between two level sides is at the corner only, with a wall to hold it", () => {
    const h = walkOut();
    const ground = { front: 0, right: 0, back: -96, left: "slope" } as const;
    h.session.store.dispatch(setGround, { id: h.id, ground });
    const walls = landPieces(h.variant()).filter((p) => p.id.startsWith("retaining:"));
    expect(walls).toHaveLength(1);
  });

  test("raising the first floor leaves the ground, and makes a foundation", () => {
    const h = walkOut();
    const { store } = h.session;
    h.undo();
    h.undo();
    const base = groundOf(h.variant());
    const first = h.house().firstFloor;
    expect(outdoorPieces(h.variant(), h.house(), first)).toHaveLength(0);
    store.dispatch(setGround, { id: h.id, above: 36 });
    expect(groundOf(h.variant())).toBe(base);
    expect(h.house().place.floorZ).toBe(base + 36);
    const pieces = outdoorPieces(h.variant(), h.house(), first);
    expect(pieces.length).toBeGreaterThanOrEqual(4);
  });

  test("the surface in 3-D is the ground, with the houses left out", async () => {
    const h = walkOut();
    const k = await createManifoldKernel();
    const lawn = landPieces(h.variant()).find((p) => p.id === "lawn");
    if (!lawn) throw new Error("no lawn");
    const { positions, slots } = buildSolid(k, lawn.spec);
    expect(positions.length / 9).toBeLessThan(60_000);
    let off = 0;
    for (let i = 0; i < positions.length; i += 3) {
      if (slots[i / 3]) continue; // the earth under it
      const [x, y, z] = positions.subarray(i, i + 3) as unknown as [number, number, number];
      off = Math.max(off, Math.abs(z - groundAt(h.variant(), [x, y])));
    }
    expect(off).toBeLessThan(0.05);
  });

  test("one walks out of a basement where the ground is low", () => {
    const h = walkOut();
    const outside = walkGrid(h.variant()).sheets.find((s) => s.kind === "outside");
    const floors = [...(outside?.floor ?? [])].filter((z) => !Number.isNaN(z));
    expect(Math.min(...floors)).toBeCloseTo(groundOf(h.variant()) - 96, 0);
    const line = groundLine(h.variant(), h.house(), "left");
    // Seen from the left, the back is on the left.
    expect((line.at(-1)?.[1] ?? 0) - (line[0]?.[1] ?? 0)).toBeGreaterThan(80);
  });
});
