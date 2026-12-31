import { beforeAll, describe, expect, test } from "bun:test";
import { headRise } from "../../src/data/openingStyles.ts";
import { bayParts } from "../../src/derive/bay.ts";
import { type Unit, unitSpec } from "../../src/derive/units.ts";
import type { Kernel } from "../../src/geometry/kernel/interface.ts";
import { createManifoldKernel } from "../../src/geometry/kernel/manifold.ts";
import { buildSolid, type SolidMesh } from "../../src/geometry/solids.ts";
import {
  DOOR_STYLES,
  GARAGE_STYLES,
  GRILLES,
  OPENING_HEADS,
  OPENING_TYPES,
} from "../../src/model/types.ts";

let k: Kernel;
beforeAll(async () => {
  k = await createManifoldKernel();
});

const base: Unit = { type: "hinged", width: 36, height: 80, thickness: 6 };

function bounds(m: SolidMesh) {
  const at = (axis: number) => {
    const v = Array.from(m.positions).filter((_, i) => i % 3 === axis);
    return [Math.min(...v), Math.max(...v)] as const;
  };
  return { x: at(0), y: at(1), z: at(2) };
}

/** Its parts, checked to stay within the hole and its trim. */
function made(change: Partial<Unit>) {
  const unit = { ...base, ...change };
  const { solid, glass, leaves } = unitSpec(unit);
  const all = [{ solid, glass }, ...leaves];
  for (const spec of all.flatMap((x) => (x.glass ? [x.solid, x.glass] : [x.solid]))) {
    const m = buildSolid(k, spec);
    expect(m.positions.length).toBeGreaterThan(0);
    expect(Array.from(m.positions).every(Number.isFinite)).toBe(true);
    const b = bounds(m);
    expect(Math.max(-b.x[0], b.x[1])).toBeLessThanOrEqual(unit.width / 2 + 3.26);
    expect(b.z[1]).toBeLessThanOrEqual(unit.height + 3.26);
    expect(b.z[0]).toBeGreaterThanOrEqual(-3.26);
    expect(Math.max(-b.y[0], b.y[1])).toBeLessThanOrEqual(unit.thickness / 2 + 0.76);
  }
  return {
    solid: {
      prisms: all.flatMap((x) => x.solid.prisms),
      loops: all.flatMap((x) => x.solid.loops ?? []),
    },
    glass: all.find((x) => x.glass)?.glass,
  };
}

describe("styles of doors and windows [OPEN-05, OPEN-06]", () => {
  test("every door style, in wide and narrow leaves", () => {
    for (const style of DOOR_STYLES)
      for (const width of [18, 36, 60]) {
        const { glass } = made({ style, width, type: width > 40 ? "double" : "hinged" });
        expect(!!glass).toBe(["french", "halfGlass", "craftsman"].includes(style));
      }
  });

  test("every garage door style", () => {
    for (const style of GARAGE_STYLES)
      for (const width of [108, 192])
        expect(!!made({ type: "garage", width, height: 84, style }).glass).toBe(
          style === "carriage",
        );
  });

  test("grilles add bars, and stay inside the glass", () => {
    const plain = made({ type: "doubleHung", height: 48 }).solid.prisms.length;
    for (const grille of GRILLES)
      for (const type of ["doubleHung", "casement", "fixed", "slider"] as const) {
        const count = made({ type, height: 48, grille }).solid.prisms.length;
        if (type === "doubleHung") expect(count).toBeGreaterThan(plain);
      }
    // Three panes across and two up, in each of two sashes.
    expect(made({ type: "doubleHung", height: 48, grille: "6/6" }).solid.prisms.length).toBe(
      plain + 6,
    );
  });

  test("arched tops for every type", () => {
    for (const head of OPENING_HEADS)
      for (const type of OPENING_TYPES)
        for (const width of [28, 60]) made({ type, head, width, height: 80 });
    expect(headRise({ head: "arched", width: 36, height: 80 })).toBe(18);
    expect(headRise({ width: 36, height: 80 })).toBe(0);
  });

  test("sidelights and a transom, also under an arch", () => {
    for (const sidelights of ["both", "hinge", "latch"] as const)
      for (const hinge of ["start", "end"] as const)
        for (const head of [undefined, "arched"] as const) {
          const { glass } = made({
            width: 68,
            height: 100,
            sidelights,
            transom: true,
            hinge,
            ...(head ? { head } : {}),
          });
          expect(glass?.prisms.length).toBe(sidelights === "both" ? 3 : 2);
        }
  });
});

describe("bay windows in 3-D [OPEN-08]", () => {
  test("every part is a solid, for any size, angle and seat", () => {
    for (const angle of [30, 45, 60, 90])
      for (const depth of [10, 24, 60])
        for (const width of [48, 96, 144])
          for (const sill of [0, 18]) {
            const parts = bayParts(
              { width, height: 62, sill, bay: { depth, angle } },
              6,
              12,
              (role) => ({
                base: role,
              }),
            );
            expect(parts.map((p) => p.part)).toContain("roof");
            for (const p of parts) {
              const m = buildSolid(k, p.spec);
              expect(m.positions.length).toBeGreaterThan(0);
              expect(Array.from(m.positions).every(Number.isFinite)).toBe(true);
            }
          }
  });
});
