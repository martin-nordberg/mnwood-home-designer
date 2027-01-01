import { describe, expect, test } from "bun:test";
import { flush } from "solid-js";
import { demoHouse } from "../../src/app/demo.ts";
import { goToSite } from "../../src/app/site.ts";
import { deleteFeatures } from "../../src/commands/site.ts";
import { coverOf } from "../../src/derive/features.ts";
import { landPieces } from "../../src/derive/land.ts";
import { polygonArea } from "../../src/derive/wallGraph.ts";
import { createManifoldKernel } from "../../src/geometry/kernel/manifold.ts";
import { buildSolid } from "../../src/geometry/solids.ts";
import type { SiteFeature, Variant } from "../../src/model/types.ts";
import { pickSite, sitePrims } from "../../src/plan/sitePlan.ts";
import { drive } from "./drive.ts";

const start = () => {
  const d = drive(demoHouse());
  goToSite(d.session);
  flush();
  const variant = () =>
    d.session.store.current().variants[d.session.store.currentVariant()] as Variant;
  const features = (): SiteFeature[] => Object.values(variant().site.features);
  const add = (garden: Parameters<typeof d.session.ui.setDrawing>[0]["garden"]) => {
    d.session.ui.setDrawing({ garden });
    flush();
    d.use("garden");
  };
  return { ...d, variant, features, add };
};

/** Square feet of a flat piece's surface, without the earth under it. */
async function surfaceOf(v: Variant, id: string) {
  const k = await createManifoldKernel();
  const p = landPieces(v).find((x) => x.id === id);
  if (!p) throw new Error(`no ${id}`);
  const { positions: q, slots } = buildSolid(k, p.spec);
  let sum = 0;
  for (let i = 0; i < q.length; i += 9) {
    if (slots[i / 3]) continue;
    const at = (j: number) => q[i + j] as number;
    sum += ((at(3) - at(0)) * (at(7) - at(1)) - (at(4) - at(1)) * (at(6) - at(0))) / 2;
  }
  return sum / 144;
}

describe("the outdoors tool [SITE-04 to SITE-06]", () => {
  test("a path goes from click to click until Enter, in one undo step", () => {
    const d = start();
    d.add("strip:gravel");
    d.click([0, -60]);
    d.click([40, -60]);
    d.click([40, -30]);
    d.key("Enter");
    const [f] = d.features();
    expect(f).toMatchObject({
      type: "strip",
      surface: "gravel",
      width: 120,
      name: "Gravel path",
      points: [
        { x: 0, y: -720 },
        { x: 480, y: -720 },
        { x: 480, y: -360 },
      ],
    });
    d.undo();
    expect(d.features()).toEqual([]);
  });

  test("a second click in the same place ends it, and a typed length goes on", () => {
    const d = start();
    d.add("fence:picket");
    d.click([0, -60]);
    d.hover([10, -60]);
    d.key("2");
    d.enter("24'");
    d.hover([24, -50]);
    d.key("1");
    d.enter("12");
    d.click([24, -48]);
    const [f] = d.features();
    expect(f?.type === "fence" && f.points).toEqual([
      { x: 0, y: -720 },
      { x: 288, y: -720 },
      { x: 288, y: -576 },
    ]);
  });

  test("a fence that comes back to its start is closed", () => {
    const d = start();
    d.add("fence:hedge");
    for (const p of [
      [0, -60],
      [20, -60],
      [20, -40],
      [0, -60],
    ] as [number, number][])
      d.click(p);
    expect(d.features()[0]).toMatchObject({ type: "fence", closed: true });
    expect(d.features()[0]).toHaveProperty("points.length", 3);
  });

  test("a bed is dragged as a rectangle, and what's drawn later lies on top", async () => {
    const d = start();
    const before = await surfaceOf(d.variant(), "lawn");
    d.add("area:bed");
    d.drag([0, -60], [20, -40]);
    d.add("area:stone");
    d.drag([10, -60], [30, -40]);
    const [bed, stone] = Object.entries(d.variant().site.features);
    expect(polygonArea(coverOf(bed?.[1] as SiteFeature)[0] ?? []) / 144).toBe(400);
    expect(await surfaceOf(d.variant(), `feature:${bed?.[0]}`)).toBeCloseTo(200, 1);
    expect(await surfaceOf(d.variant(), `feature:${stone?.[0]}`)).toBeCloseTo(400, 1);
    // The yard grows along; the lawn is what's left of it.
    expect(await surfaceOf(d.variant(), "lawn")).not.toBeCloseTo(before, 0);
  });

  test("trees are planted with a click, picked, moved and deleted", () => {
    const d = start();
    d.add("plant:tree");
    d.click([-40, 10]);
    const [id] = Object.keys(d.variant().site.features) as [string];
    expect(pickSite(d.variant(), [-470, 130], 5)).toEqual({ kind: "feature", id });
    d.use("select");
    d.drag([-40, 10], [-50, 10]);
    expect(d.features()[0]).toMatchObject({ x: -600, y: 120 });
    expect(landPieces(d.variant()).some((p) => p.item?.id === id)).toBe(true);
    d.session.store.dispatch(deleteFeatures, { ids: [id] });
    expect(d.features()).toEqual([]);
  });

  test("a corner of an outline is dragged by itself", () => {
    const d = start();
    d.add("lot");
    d.drag([-60, -60], [120, 100]);
    d.use("select");
    d.click([-60, 20]); // its left side
    expect(d.session.selection.one()?.kind).toBe("feature");
    d.drag([120, 100], [140, 110]);
    const [f] = d.features();
    expect(f?.type === "lot" && f.points[2]).toEqual({ x: 1680, y: 1320 });
    expect(sitePrims(d.variant()).some((p) => p.style === "lot")).toBe(true);
    // The houses stand inside it, and are still what one picks there.
    expect(pickSite(d.variant(), [240, 168], 5)?.kind).toBe("building");
  });
});
