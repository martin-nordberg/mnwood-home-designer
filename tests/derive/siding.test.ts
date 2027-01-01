import { describe, expect, test } from "bun:test";
import { dropColors } from "../../src/commands/finishes.ts";
import { type Look, over, skinOf } from "../../src/derive/finishes.ts";
import { newDesign } from "../../src/model/factory.ts";
import type { Design, Finish, Variant } from "../../src/model/types.ts";

const blue = { id: "b", palette: "", number: "", name: "Blue", hex: "#204060" };
const look = (finishes: Look["finishes"]): Look => ({ finishes, colors: { b: blue } });
const paint: Finish = { kind: "paint", color: "b" };
const siding = { base: "#d3ccbe", role: "siding" } as const;

describe("siding and roofing [ROOF-06]", () => {
  test("paint changes the color of siding, and not its kind", () => {
    const batten: Finish = { kind: "material", id: "board-batten" };
    expect(over(paint, batten)).toEqual({ ...batten, color: "b" });
    expect(over({ kind: "material", id: "shingles" }, paint)).toEqual({
      kind: "material",
      id: "shingles",
      color: "b",
    });
    // Brick isn't painted until someone does, and wood floors are painted over.
    const brick: Finish = { kind: "material", id: "brick" };
    expect(over(brick, paint)).toEqual(brick);
    expect(over(paint, brick)).toEqual({ ...brick, color: "b" });
    expect(over(paint, { kind: "material", id: "white-oak" })).toEqual(paint);
  });

  test("without a word about it, painted siding is still clapboard", () => {
    expect(skinOf(siding, look({}))).toMatchObject({ color: "#d3ccbe", pattern: "clapboard" });
    expect(skinOf(siding, look({ siding: paint }))).toMatchObject({
      color: "#204060",
      pattern: "clapboard",
    });
  });

  test("one wall can have a color of its own on the same siding", () => {
    const scheme = look({ siding: { kind: "material", id: "board-batten" } });
    expect(skinOf({ ...siding, set: paint, mine: true }, scheme)).toMatchObject({
      color: "#204060",
      pattern: "batten",
    });
  });

  test("the design keeps the color of painted brick", () => {
    const d = newDesign() as Design;
    const v = d.variants[d.variantOrder[0] as string] as Variant;
    const s = v.schemes.exterior.schemes[v.schemes.exterior.active];
    if (s) s.finishes = { siding: { kind: "material", id: "brick", color: "b" } };
    d.colors = { b: blue, c: { ...blue, id: "c" } };
    dropColors(d);
    expect(Object.keys(d.colors)).toEqual(["b"]);
  });
});
