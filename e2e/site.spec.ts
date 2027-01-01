import { expect, test } from "@playwright/test";
import { openPlan } from "./plan-helpers.ts";

test("the site plan: move a building, turn it, and go inside [SITE-03]", async ({ page }) => {
  const plan = await openPlan(page, "&demo=house");
  await page.getByRole("combobox", { name: "Building" }).selectOption("site");
  await expect(page.getByRole("img", { name: "Site plan" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Level" })).toBeDisabled();
  await page.waitForTimeout(100);
  const spot = () =>
    page.evaluate(() => {
      const { session } = (window as never as { __mnhd: { session: never } }).__mnhd as never as {
        session: { place(): { variant: { buildings: Record<string, { place: unknown }> } } };
      };
      return session.place().variant.buildings.garage?.place as { x: number; angle: number };
    });
  const before = await spot();
  await plan.drag([62, 19], [75, 40]);
  await expect.poll(async () => (await spot()).x).toBeGreaterThan(before.x + 120);
  await page.keyboard.press("r");
  await expect.poll(async () => (await spot()).angle).toBe(105);
  // Inside, its walls are square to the screen.
  await page.getByRole("combobox", { name: "Building" }).selectOption("garage");
  await expect(page.getByRole("img", { name: "Floor plan" })).toBeVisible();
  await page.keyboard.press("Shift+Y");
  await expect(page.getByRole("img", { name: "Site plan" })).toBeVisible();
  await page.keyboard.press("Shift+Y");
  await expect(page.getByRole("img", { name: "Floor plan" })).toBeVisible();
});
