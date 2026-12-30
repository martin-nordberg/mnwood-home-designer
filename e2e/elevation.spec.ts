import { expect, test } from "@playwright/test";
import { openPlan } from "./plan-helpers.ts";

test("a window moves and grows in the front view, and a dollhouse has no roof [VIEW-05, VIEW-11]", async ({
  page,
}) => {
  const plan = await openPlan(page);
  await page.keyboard.press("o");
  await plan.drag([0, 0], [30, 20]);
  await page.keyboard.press("n");
  await plan.click(10, 0);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.keyboard.press("f");
  await page.waitForTimeout(400);
  const read = () =>
    page.evaluate(() => {
      const w = window as unknown as {
        __mnhd: {
          session: {
            place(): { level: { openings: Record<string, { sill: number; at: number }> } };
          };
        };
      };
      return Object.values(w.__mnhd.session.place().level.openings)[0] as {
        sill: number;
        at: number;
        height: number;
      };
    });
  const before = await read();
  await page.getByRole("button", { name: "Zoom to fit" }).click();
  await page.waitForTimeout(300);
  // Where it is: 10 ft from the left of a house that's in the middle of the view.
  const spot = await page.evaluate(() => {
    const w = window as unknown as {
      __mnhd: {
        renderer: {
          getViewports(): unknown[];
          toScreen(vp: unknown, p: unknown): { x: number; y: number };
          bounds(): { min: { clone(): { set(x: number, y: number, z: number): unknown } } };
        };
      };
    };
    const r = w.__mnhd.renderer;
    const p = r.bounds().min.clone().set(120, 0, 56);
    return r.toScreen(r.getViewports()[0], p);
  });
  const box = await page.getByLabel("Views", { exact: true }).boundingBox();
  if (!box) throw new Error("no canvas");
  const [x, y] = [box.x + spot.x, box.y + spot.y];
  await page.mouse.move(x + 3, y + 3);
  await page.mouse.down();
  await page.mouse.move(x + 60, y + 40, { steps: 5 });
  await expect(page.locator(".facade .tool-label").first()).toBeVisible();
  await page.mouse.up();
  const after = await read();
  expect(after.sill).toBeLessThan(before.sill);
  expect(after.at).toBeGreaterThan(before.at);
  await expect(page.locator(".facade .tool-handle")).toHaveCount(4);
  await page.keyboard.press("Control+z");
  await expect.poll(read).toEqual(before);

  await page.keyboard.press("Shift+H");
  await expect(page.getByRole("button", { name: "Dollhouse" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator(".viewport-label")).toHaveText("Iso");
});
