import { expect, test } from "@playwright/test";
import { openPlan } from "./plan-helpers.ts";

test("walking: click to go, look around, the small plan, and back [VIEW-06]", async ({ page }) => {
  await openPlan(page, "&demo=house");
  const at = () =>
    page.evaluate(() => {
      const { session, renderer } = (
        window as unknown as {
          __mnhd: {
            session: { walker: { at(): { x: number; y: number; yaw: number } | undefined } };
            renderer: { viewState(): { views: { kind: string }[] } };
          };
        }
      ).__mnhd;
      const p = session.walker.at();
      return { x: p?.x, y: p?.y, yaw: p?.yaw, kind: renderer.viewState().views[0]?.kind };
    });
  await page.keyboard.press("g");
  await expect.poll(async () => (await at()).kind).toBe("free");
  const start = await at();
  const view = page.locator(".viewport-frame.walking");
  const box = await view.boundingBox();
  if (!box) throw new Error("no view");
  // The floor in front, above the message about working offline.
  await page.waitForFunction(
    () => (window as unknown as { __mnhd: { house: { settled: boolean } } }).__mnhd.house.settled,
  );
  await page.mouse.click(box.x + box.width * 0.45, box.y + box.height * 0.75);
  await expect.poll(async () => (await at()).y).toBeGreaterThan((start.y ?? 0) + 12);
  await page.mouse.move(box.x + 300, box.y + 300);
  await page.mouse.down();
  await page.mouse.move(box.x + 500, box.y + 300, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => (await at()).yaw).toBeGreaterThan((start.yaw ?? 0) + 0.5);

  await page.keyboard.down("s");
  await page.waitForTimeout(300);
  await page.keyboard.up("s");
  // The living room, in the small plan.
  const map = await page.locator(".walk-map svg").boundingBox();
  if (!map) throw new Error("no map");
  await page.mouse.click(map.x + map.width * 0.2, map.y + map.height * 0.7);
  await expect.poll(async () => (await at()).x).toBeLessThan(16 * 12);
  await page.keyboard.press("Escape");
  await expect(page.locator(".walk-map")).toHaveCount(0);
  await expect.poll(async () => (await at()).kind).toBe("plan");
});
