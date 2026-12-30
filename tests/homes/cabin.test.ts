/** The one-room cabin, drawn with the tools as a person would (requirements §1.5). */

import { expect, test } from "bun:test";
import { drive } from "../tools/drive.ts";
import { home } from "./home.ts";

export function drawCabin() {
  const h = home(drive());
  const { d } = h;
  const { ui } = d.session;
  d.use("room");
  d.drag([0, 0], [24, 18]);
  h.clicks("door", [[12, 0.3]]);
  h.clicks("window", [
    [5, 0],
    [19, 0],
    [24, 9],
    [6, 18],
    [18, 18],
  ]);
  h.room([12, 12], { name: "Cabin", ceilingShape: "vaulted" });
  d.use("roof");
  d.click([12, 9]);
  ui.setDrawing({ roofPart: "chimney" });
  d.click([1.5, 9]);
  ui.setDrawing({ roofPart: "roof", stair: "outdoor" });
  d.use("stairs");
  d.click([12, -1]);
  return h;
}

test("the cabin: one room under a gabled roof, complete outside and walkable inside", async () => {
  const h = drawCabin();
  const { d } = h;
  expect(d.areas()).toHaveLength(1);
  expect(Object.keys(d.level().openings)).toHaveLength(6);
  expect(h.problems()).toEqual([]);
  expect(h.roof().result.ok).toBe(true);
  expect(Object.keys(h.b().chimneys)).toHaveLength(1);
  const [steps] = Object.values(h.b().stairs);
  expect(steps?.drop).toBeGreaterThan(0);

  const { lo, hi } = h.extent();
  // A 6-in-12 roof over 18 ft: 4 1/2 ft above the walls, and the chimney above that.
  expect(hi[2]).toBeGreaterThan(96 + 54);
  expect((hi[0] as number) - (lo[0] as number)).toBeGreaterThan(24 * 12);

  expect(h.walkTo([20, 14])).toBeLessThan(45);
  expect(await h.saved()).toEqual(h.store.current().variants);

  for (let i = 0; i < 100 && Object.keys(d.level().walls).length; i++) d.undo();
  expect(Object.keys(h.b().roofs)).toEqual([]);
  expect(Object.keys(h.b().stairs)).toEqual([]);
});
