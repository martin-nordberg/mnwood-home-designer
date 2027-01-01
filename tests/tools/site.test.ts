import { describe, expect, test } from "bun:test";
import { flush } from "solid-js";
import { demoHouse } from "../../src/app/demo.ts";
import { goToSite } from "../../src/app/site.ts";
import { addBuilding, duplicateBuilding } from "../../src/commands/structure.ts";
import { toSite } from "../../src/derive/section.ts";
import { middleOf, siteBox, siteOutlines } from "../../src/derive/site.ts";
import type { Building, Variant } from "../../src/model/types.ts";
import { sitePrims } from "../../src/plan/sitePlan.ts";
import { drive } from "./drive.ts";

const start = () => {
  const d = drive(demoHouse());
  goToSite(d.session);
  flush();
  const variant = () =>
    d.session.store.current().variants[d.session.store.currentVariant()] as Variant;
  const garage = () => variant().buildings.garage as Building;
  const at = (): [number, number] => {
    const [x, y] = toSite(garage().place, middleOf(garage()));
    return [x / 12, y / 12];
  };
  return { ...d, variant, garage, at };
};

describe("the site plan [SITE-01, SITE-03]", () => {
  test("shows every building, and no level", () => {
    const d = start();
    expect(d.session.place()).toMatchObject({ site: true });
    expect(d.session.place().level).toBeUndefined();
    const names = sitePrims(d.variant()).flatMap((p) => (p.kind === "text" ? [p.text] : []));
    expect(names).toEqual(["House", "Garage"]);
  });

  test("a building is dragged as a whole, in one undo step", () => {
    const d = start();
    const was = d.garage().place;
    const from = d.at();
    d.drag(from, [from[0] + 20, from[1] + 30], { shift: true });
    expect(d.garage().place.x).toBeCloseTo(was.x + 240, 6);
    expect(d.garage().place.y).toBeCloseTo(was.y + 360, 6);
    expect(d.garage().place.angle).toBe(15);
    d.undo();
    expect(d.garage().place).toEqual(was);
  });

  test("it lines up with the sides of another one", () => {
    const d = start();
    d.click(d.at());
    d.key("0");
    d.enter("0");
    expect(d.garage().place.angle).toBe(0);
    const low = (id: string) =>
      Math.min(
        ...siteOutlines(d.variant().buildings[id] as Building).flatMap((o) => o.map((p) => p[1])),
      );
    const house = d.session.store.currentVariant() && (d.variant().buildingOrder[0] as string);
    const from = d.at();
    // Within a few inches of the house's front.
    d.drag(from, [from[0] + 10, from[1] + (low(house) - low("garage")) / 12 + 0.1]);
    expect(low("garage")).toBeCloseTo(low(house), 6);
  });

  test("turning keeps its middle where it is", () => {
    const d = start();
    const middle = d.at();
    d.click(middle);
    d.key("r");
    expect(d.garage().place.angle).toBe(105);
    expect(d.at()[0]).toBeCloseTo(middle[0], 9);
    expect(d.at()[1]).toBeCloseTo(middle[1], 9);
  });

  test("a second click goes inside", () => {
    const d = start();
    d.click(d.at());
    expect(d.session.selection.one()).toEqual({ kind: "building", building: "garage" });
    d.click(d.at());
    expect(d.session.place().buildingId).toBe("garage");
    expect(d.session.place().level?.name).toBe("First floor");
  });

  test("new and copied buildings stand clear of the others", () => {
    const d = start();
    const right = () => siteBox(d.variant())?.[2] as number;
    const before = right();
    const args = { from: "garage", id: "g2", name: "Garage 2" };
    expect(d.session.store.dispatch(duplicateBuilding, args).ok).toBe(true);
    const copy = d.variant().buildings.g2 as Building;
    expect(
      Math.min(
        ...siteOutlines(copy)
          .flat()
          .map((p) => p[0]),
      ),
    ).toBeCloseTo(before + 120, 6);
    expect(Object.keys(copy.levels.first?.walls ?? {})).toHaveLength(4);
    const shed = { id: "shed", name: "Shed", kind: "shed" } as const;
    const end = right();
    d.session.store.dispatch(addBuilding, shed);
    expect(d.variant().buildings.shed?.place.x).toBeCloseTo(end + 240, 6);
  });
});
