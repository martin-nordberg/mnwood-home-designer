import { describe, expect, test } from "bun:test";
import { createManifoldKernel } from "../../src/geometry/kernel/manifold.ts";
import { belowRoof } from "../../src/geometry/roofs/mesh.ts";
import {
  buildRoof,
  levelOverhangs,
  type P2,
  type RoofEdgeSpec,
  type RoofStyle,
  styleEdges,
} from "../../src/geometry/roofs/roof.ts";
import { faceArea } from "../../src/geometry/roofs/solve.ts";
import { OUTLINES } from "../../src/trials/outlines.ts";
import { openSides } from "./random.ts";

const k = await createManifoldKernel();
const STYLES: RoofStyle[] = ["gable", "hip", "shed", "flat", "gambrel", "mansard"];
const rect: P2[] = [
  [0, 0],
  [480, 0],
  [480, 312],
  [0, 312],
];
const s = (pitch: number, overhang = 12): RoofEdgeSpec => ({ kind: "slope", pitch, overhang });
const g: RoofEdgeSpec = { kind: "gable", pitch: 6, overhang: 12 };

describe("every style over every drawn outline", () => {
  test("there are at least 20 outlines", () => {
    expect(Object.keys(OUTLINES).length).toBeGreaterThanOrEqual(20);
  });
  for (const [name, outline] of Object.entries(OUTLINES))
    test(name, () => {
      for (const style of STYLES)
        for (const pitch of style === "flat" ? [6] : [3, 6, 9, 12])
          for (const overhang of [0, 12, 18]) {
            const r = buildRoof({
              outline,
              edges: styleEdges(outline, style, { pitch, overhang }),
              bearing: 108,
            });
            const what = `${style} ${pitch}:12, ${overhang}″: ${r.ok ? "" : r.message}`;
            expect(what).toEndWith(": ");
            if (!r.ok) continue;
            expect(openSides(r.roof, r.roof.eave)).toBe(0);
            // The solid under it is closed, and its volume matches the faces'.
            const solid = belowRoof(k, r.roof.faces, 0);
            expect(k.isValid(solid)).toBe(true);
            expect(k.bounds(solid).max[2]).toBeCloseTo(r.roof.top, 2);
            const plan = r.roof.faces
              .filter((f) => f.speed > 0)
              .reduce((a, f) => a + faceArea(f), 0);
            expect(k.volume(solid)).toBeGreaterThan(plan * r.roof.eave * 0.999);
            k.dispose(solid);
          }
    });
});

describe("sheds", () => {
  test("one plane over the whole house, lowest at its sloping edge", () => {
    for (const o of Object.values(OUTLINES)) {
      const edges = styleEdges(o, "shed", { pitch: 3, overhang: 0 });
      const r = buildRoof({ outline: o, edges, bearing: 100 });
      if (!r.ok) throw new Error(r.message);
      expect(r.roof.faces.filter((f) => f.speed > 0).length).toBe(1);
      expect(r.roof.eave).toBeCloseTo(100, 6);
    }
  });
  test("the sweep agrees where it can reach", () => {
    const edges = [s(3), g, g, g];
    const plane = buildRoof({ outline: rect, edges, bearing: 100 });
    const swept = buildRoof({ outline: rect, edges, bearing: 100, flatTop: 1000 });
    if (!plane.ok || !swept.ok) throw new Error("failed");
    expect(swept.roof.top).toBeCloseTo(plane.roof.top, 2);
    expect(swept.roof.eave).toBeCloseTo(plane.roof.eave, 2);
    expect(swept.roof.faces.length).toBe(plane.roof.faces.length);
  });
});

describe("eaves", () => {
  test("the slope crosses the wall's outside face at the bearing height", () => {
    const r = buildRoof({ outline: rect, edges: [s(6), g, s(6), g], bearing: 100 });
    if (!r.ok) throw new Error(r.message);
    expect(r.roof.eave).toBeCloseTo(94, 6);
    expect(r.roof.top).toBeCloseTo(100 + 78, 6);
  });
  test("with two pitches the steeper edge's overhang shrinks", () => {
    const spec = { outline: rect, edges: [s(12), g, s(4), g], bearing: 100 };
    expect(levelOverhangs(spec)).toEqual([4, 12, 12, 12]);
    expect(levelOverhangs({ ...spec, unevenEaves: true })).toEqual([12, 12, 12, 12]);
  });
  test("in-line neighbors with different overhangs get a jog", () => {
    const o: P2[] = [
      [0, 0],
      [240, 0],
      [480, 0],
      [480, 312],
      [0, 312],
    ];
    const r = buildRoof({
      outline: o,
      edges: [s(6), { ...g, kind: "none" }, s(6), s(6), s(6)],
      bearing: 100,
    });
    expect(r.ok).toBe(true);
  });
  test("a raised eave: one side of the roof starts higher", () => {
    const r = buildRoof({
      outline: rect,
      edges: [s(6), g, { ...s(6), raise: 36 }, g],
      bearing: 100,
    });
    expect(r.ok).toBe(true);
  });
});

describe("roofs that can't be", () => {
  test("nothing slopes", () => {
    const r = buildRoof({ outline: rect, edges: [g, g, g, g], bearing: 100 });
    expect(r).toMatchObject({ ok: false, edges: [0, 1, 2, 3], lid: rect });
  });
  test("an outline that crosses itself", () => {
    const o: P2[] = [
      [0, 0],
      [100, 100],
      [100, 0],
      [0, 100],
    ];
    expect(buildRoof({ outline: o, edges: [s(6), s(6), s(6), s(6)], bearing: 0 }).ok).toBe(false);
  });
  test("an overhang that swallows a narrow gap", () => {
    const o = OUTLINES.U as P2[];
    const r = buildRoof({ outline: o, edges: o.map(() => s(6, 200)), bearing: 100 });
    expect(r).toMatchObject({ ok: false, message: "The overhang is too large for this outline." });
  });
});

describe("an octagon", () => {
  /** How far below the peak each roof face ends. */
  const gaps = (outline: P2[]) => {
    const r = buildRoof({ outline, edges: styleEdges(outline, "hip"), bearing: 108 });
    if (!r.ok) throw new Error(r.message);
    const { faces, top } = r.roof;
    expect(faces).toHaveLength(8);
    return faces.map((f) => top - Math.max(...f.loops.flat().map((p) => p[2])));
  };
  test("that's regular comes to one point [ROOF-01]", () => {
    for (const gap of gaps(OUTLINES.octagon as P2[])) expect(gap).toBeLessThan(0.005);
  });
  test("that isn't regular ends some faces below the peak", () => {
    const uneven = gaps(OUTLINES["uneven octagon"] as P2[]);
    expect(uneven.filter((g) => g < 0.005)).toHaveLength(4);
    expect(uneven.filter((g) => g > 2)).toHaveLength(4);
  });
});
