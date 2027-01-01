/** Wood, tile, carpet, stone and counters [COLOR-06, COLOR-07]. */

import { describe, expect, test } from "bun:test";
import { floorRole, ROLES } from "../../src/data/looks.ts";
import { MATERIAL_GROUPS, MATERIALS, material } from "../../src/data/materials.ts";
import { type Look, type Surface, skinOf } from "../../src/derive/finishes.ts";
import type { Finish, Role } from "../../src/model/types.ts";

const LOOK: Look = { finishes: {}, colors: {} };
const of = (role: Role, set?: Finish, more: Partial<Surface> = {}): Surface => ({
  base: ROLES[role].base,
  role,
  ...(set ? { set } : {}),
  ...more,
});
const made = (id: string): Finish => ({ kind: "material", id });

describe("materials", () => {
  test("each has its own ID, real colors, and a second color if it has a pattern", () => {
    expect(new Set(MATERIALS.map((m) => m.id)).size).toBe(MATERIALS.length);
    for (const m of MATERIALS) {
      expect(m.color).toMatch(/^#[0-9a-f]{6}$/);
      if (m.pattern && !m.paint) expect(m.second).toMatch(/^#[0-9a-f]{6}$/);
    }
    for (const g of MATERIAL_GROUPS)
      expect(MATERIALS.filter((m) => m.group === g).length).toBeGreaterThan(4);
    for (const { material: id } of Object.values(ROLES)) if (id) expect(material(id)).toBeDefined();
  });

  test("floors have boards or tiles until they're given something else", () => {
    expect(skinOf(of(floorRole("bedroom")), LOOK).pattern).toBe("planks");
    expect(skinOf(of(floorRole("bath")), LOOK).pattern).toBe("tile12");
    expect(skinOf(of(floorRole("garage")), LOOK).pattern).toBeUndefined();
    expect(skinOf(of("floor", made("carpet-blue")), LOOK)).toEqual({
      color: "#6d8296",
      second: "#596d81",
      pattern: "pile",
    });
  });

  test("a cabinet of the same wood has no boards, nor has a step", () => {
    expect(skinOf(of("cabinet", made("walnut")), LOOK)).toEqual({ color: "#5c3a21" });
    const own = { kind: "stair", id: "s", key: "tread" } as const;
    expect(skinOf(of("floor", made("walnut"), { own }), LOOK)).toEqual({ color: "#5c3a21" });
  });

  test("the scheme can say what a role is made of, and an unknown one is as usual", () => {
    const look = { ...LOOK, finishes: { floor: made("walnut") } };
    expect(skinOf(of("floor"), look).color).toBe("#5c3a21");
    expect(skinOf(of("floor", made("gone")), LOOK).pattern).toBe("planks");
  });
});
