/** The styles of houses [TRIM-03]. */

import { describe, expect, test } from "bun:test";
import { demoHouse } from "../../src/app/demo.ts";
import { applyStyle } from "../../src/commands/styles.ts";
import { MATERIALS } from "../../src/data/materials.ts";
import { stylesOf } from "../../src/data/openingStyles.ts";
import { PROFILES, TRIM_LIMITS } from "../../src/data/profiles.ts";
import { STYLES, type StylePart } from "../../src/data/styles.ts";
import { outward } from "../../src/derive/openings.ts";
import { wrapFile } from "../../src/model/factory.ts";
import { validateFile } from "../../src/model/schema.ts";
import {
  type Building,
  type Level,
  STYLE_IDS,
  type StyleId,
  TRIM_PARTS,
  type Variant,
} from "../../src/model/types.ts";
import { drive } from "../tools/drive.ts";

const ALL: StylePart[] = ["trim", "openings", "cabinets", "colors", "roof"];

function house() {
  const d = drive(demoHouse());
  const { store } = d.session;
  const variant = () => Object.values(store.current().variants)[0] as Variant;
  const id = Object.keys(variant().buildings)[0] as string;
  return {
    d,
    store,
    variant,
    building: () => variant().buildings[id] as Building,
    apply: (style: StyleId, parts = ALL) =>
      store.dispatch(applyStyle, { building: id, style, parts }),
  };
}

describe("styles", () => {
  test("each names only what there is", () => {
    const known = new Set(MATERIALS.map((m) => m.id));
    for (const s of Object.values(STYLES)) {
      for (const part of TRIM_PARTS) {
        const t = s.trim[part];
        expect(t && (t.profile === "none" || t.profile in PROFILES[part])).toBeTrue();
        expect(t?.size).toBeGreaterThanOrEqual(TRIM_LIMITS[part][0]);
        expect(t?.size).toBeLessThanOrEqual(TRIM_LIMITS[part][1]);
      }
      for (const c of Object.values(s.colors)) {
        if (c.material) expect(known).toContain(c.material);
        if (c.color) expect(c.color[1]).toMatch(/^#[0-9a-f]{6}$/);
      }
    }
  });

  test("everything changes in one step, and undo takes all of it back", () => {
    const h = house();
    const before = h.store.current();
    for (const style of STYLE_IDS) {
      h.apply(style);
      expect(h.building().style).toBe(style);
      expect(h.building().trim).toEqual(STYLES[style].trim);
      expect(h.building().cabinets).toEqual(STYLES[style].cabinets);
      const roof = Object.values(h.building().roofs)[0];
      expect([roof?.pitch, roof?.overhang]).toEqual([
        STYLES[style].roof.pitch,
        STYLES[style].roof.overhang,
      ]);
      expect(validateFile(JSON.parse(JSON.stringify(wrapFile(h.store.current()))))).toMatchObject({
        ok: true,
      });
      h.store.undo();
      expect(h.store.current()).toEqual(before);
    }
  });

  test("the front door differs from doors indoors", () => {
    const h = house();
    h.apply("farmhouse", ["openings"]);
    const styles = { outer: new Set(), inner: new Set() };
    for (const l of Object.values(h.building().levels) as Level[])
      for (const o of Object.values(l.openings))
        if (stylesOf(o.type) && o.type !== "garage")
          styles[outward(l, o) ? "outer" : "inner"].add(o.style);
    expect([...styles.outer]).toEqual(["halfGlass"]);
    expect([...styles.inner]).toEqual(["panel2"]);
    expect(h.building().trim).toEqual(house().building().trim);
  });

  test("colors come as a scheme of the style's own, and only once", () => {
    const h = house();
    const count = () => h.variant().schemes.exterior.order.length;
    const before = count();
    h.apply("colonial", ["colors"]);
    h.apply("french", ["colors"]);
    h.apply("colonial", ["colors"]);
    expect(count()).toBe(before + 2);
    const { schemes, active } = h.variant().schemes.exterior;
    expect(schemes[active]?.name).toBe("Colonial");
    const door = schemes[active]?.finishes.frontDoor;
    expect(door?.kind === "paint" && h.store.current().colors[door.color]?.name).toBe("Barn red");
  });
});
