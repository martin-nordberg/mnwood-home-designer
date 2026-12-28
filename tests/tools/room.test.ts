import { describe, expect, test } from "bun:test";
import { buildRoof, styleEdges } from "../../src/geometry/roofs/roof.ts";
import { drive } from "./drive.ts";

const kinds = (d: ReturnType<typeof drive>) => Object.values(d.level().walls).map((w) => w.kind);
const labels = (d: ReturnType<typeof drive>) =>
  d.shapes().flatMap((s) => (s.kind === "label" ? [s.text] : []));

describe("the room tool [WALL-01]", () => {
  test("a drag makes four walls, outdoors by their outside size", () => {
    const d = drive();
    d.use("room");
    d.drag([20, 15], [0, 0]);
    expect(kinds(d)).toEqual(Array(4).fill("exterior"));
    const xs = (d.graph().outlines[0] ?? []).map((p) => p[0]);
    expect([Math.min(...xs), Math.max(...xs)]).toEqual([0, 240]);
    d.undo();
    expect(kinds(d)).toEqual([]);
  });

  test("two clicks do too, and indoors the sides that have a wall keep it", () => {
    const d = drive();
    d.use("room");
    d.drag([0, 0], [30, 20]);
    d.click([0, 0]);
    d.hover([10, 8]);
    // Clear sizes: less the outer wall on one side and half the new one on the other.
    expect(labels(d)).toEqual(["9' 2 3/4\"", "7' 2 3/4\"", "67 sq ft"]);
    d.click([10, 8]);
    expect(kinds(d).filter((k) => k === "interior")).toHaveLength(2);
    expect(d.areas()).toHaveLength(2);
    expect(d.areas()[0]).toBeCloseTo((110.75 * 86.75) / 144, 6);
    // Next to it, sharing the wall between them.
    d.drag([10, 0], [20, 8]);
    expect(kinds(d)).toHaveLength(8);
    expect(d.areas()).toHaveLength(3);
  });

  test("typed sizes are the clear space inside [WALL-11]", () => {
    const d = drive();
    d.use("room");
    d.drag([0, 0], [30, 20]);
    d.click([0, 20]);
    d.hover([10, 12]);
    d.key("1");
    expect(d.enter("12", "10' 6\"")).toBe(true);
    expect(d.areas()[0]).toBeCloseTo(12 * 10.5, 6);
    d.click([30, 0]);
    d.hover([20, 9]);
    d.key("9");
    d.enter("", "8");
    const added = d.graph().rooms.find((r) => Math.abs(r.area / 144 - 8 * (10 - 9.25 / 12)) < 1e-6);
    expect(added).toBeDefined();
  });

  test("it can draw with dividers instead (R-4)", () => {
    const d = drive();
    d.use("room");
    d.drag([0, 0], [30, 20]);
    d.session.ui.setDrawing({ kind: "divider" });
    d.drag([5, 5], [15, 12]);
    expect(kinds(d).filter((k) => k === "divider")).toHaveLength(4);
    expect(d.areas()[0]).toBeCloseTo(70, 6);
  });

  test("Esc drops the first corner", () => {
    const d = drive();
    d.use("room");
    d.click([0, 0]);
    expect(d.key("Escape")).toBe(true);
    d.hover([10, 10]);
    expect(labels(d)).toEqual([]);
  });
});

describe("regular shapes [WALL-15]", () => {
  for (const sides of [6, 8] as const)
    for (const turned of [false, true])
      test(`a hip roof over ${sides} sides comes to one point${turned ? ", turned" : ""}`, () => {
        const d = drive();
        d.use("room");
        d.session.ui.setDrawing({ sides });
        d.click([20, 20]);
        if (turned) d.key("x");
        d.hover([26.3, 20]);
        expect(labels(d)).toEqual(["13'"]);
        d.key("1");
        expect(d.enter("13' 7\"")).toBe(true);
        const outline = d.graph().outlines[0] ?? [];
        expect(outline).toHaveLength(sides);
        // Its outside width is what was typed: from one side to the opposite one.
        const [a, b] = [outline[0], outline[1]] as [[number, number], [number, number]];
        const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const across = outline.map(
          (p) => ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / l,
        );
        expect(Math.max(...across)).toBeCloseTo(163, 6);
        const edges = styleEdges(outline, "hip", { pitch: 12 });
        const r = buildRoof({ outline, edges, bearing: 96 });
        if (!r.ok) throw new Error(r.message);
        const { faces, top } = r.roof;
        expect(faces).toHaveLength(sides);
        for (const f of faces)
          expect(top - Math.max(...f.loops.flat().map((p) => p[2]))).toBeLessThan(0.005);
      });

  test("indoors the width is the clear space inside", () => {
    const d = drive();
    d.use("room");
    d.drag([0, 0], [40, 40]);
    d.session.ui.setDrawing({ sides: 8 });
    d.drag([20, 20], [25, 20]);
    const area = 8 * 60 * 60 * Math.tan(Math.PI / 8);
    expect(d.areas()[0]).toBeCloseTo(area / 144, 6);
  });
});
