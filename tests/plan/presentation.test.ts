import { describe, expect, test } from "bun:test";
import { demoHouse } from "../../src/app/demo.ts";
import type { Building, Variant } from "../../src/model/types.ts";
import { pageFacts } from "../../src/outputs/presentation.ts";
import {
  layoutPresentation,
  type PageDrawing,
  type Presentation,
} from "../../src/plan/presentation.ts";
import { MARGIN } from "../../src/plan/sheet.ts";

const box = (title: string, row: PageDrawing["row"], w: number, h: number): PageDrawing => ({
  title,
  row,
  draw: () => [{ id: title, layer: "walls", style: "line", kind: "path", d: `M 0 0 L ${w} ${-h}` }],
});
const page = (more: Partial<Presentation> = {}): Presentation => ({
  title: "Home",
  notes: "",
  facts: [["First floor", "1,000 sq ft"]],
  drawings: [
    box("First floor", "plan", 480, 336),
    box("Second floor", "plan", 480, 336),
    box("Left", "side", 336, 300),
    box("Front", "front", 480, 300),
    box("Right", "side", 336, 300),
  ],
  picture: { href: "", aspect: 1.6 },
  paper: [24, 18],
  scale: "fill",
  date: "",
  ...more,
});

describe("the presentation page [OUT-05]", () => {
  test("keeps everything on the page and apart, at one scale", () => {
    for (const paper of [
      [11, 8.5],
      [24, 18],
      [36, 24],
    ] as const) {
      const l = layoutPresentation(page({ paper }));
      expect(l.fits).toBe(true);
      const all = [...l.drawings, ...(l.picture ? [l.picture] : []), ...(l.facts ? [l.facts] : [])];
      expect(all).toHaveLength(7);
      for (const r of all) {
        expect(r.x).toBeGreaterThanOrEqual(MARGIN - 0.01);
        expect(r.x + r.width).toBeLessThanOrEqual(l.size[0] - MARGIN + 0.01);
        expect(r.y + r.height).toBeLessThanOrEqual(l.size[1] - MARGIN);
        for (const s of all)
          if (s !== r)
            expect(
              s.x >= r.x + r.width - 0.01 ||
                r.x >= s.x + s.width - 0.01 ||
                s.y >= r.y + r.height - 0.01 ||
                r.y >= s.y + s.height - 0.01,
            ).toBe(true);
      }
    }
  });

  test("the front comes first, then plans, then the other sides", () => {
    const l = layoutPresentation(page());
    expect(l.drawings.map((d) => d.title)).toEqual([
      "Front",
      "First floor",
      "Second floor",
      "Left",
      "Right",
    ]);
  });

  test("a standard scale is the largest that fits, and too large a one is told", () => {
    const l = layoutPresentation(page({ scale: "standard" }));
    expect(l.standard).toBe(l.largest);
    expect(l.scale).toBeLessThanOrEqual(layoutPresentation(page()).scale * 1.001);
    expect(layoutPresentation(page({ scale: 1 })).fits).toBe(false);
  });

  test("facts about the sample house", () => {
    const d = demoHouse();
    const v = d.variants[d.variantOrder[0] as string] as Variant;
    const facts = Object.fromEntries(
      pageFacts(v.buildings[v.buildingOrder[0] as string] as Building),
    );
    expect(facts).toMatchObject({ Bedrooms: "3", Bathrooms: "1", "In all": "2,320 sq ft" });
  });
});
