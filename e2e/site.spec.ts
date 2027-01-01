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

test("paths, beds and trees on the site plan, which prints [SITE-04 to SITE-06]", async ({
  page,
}) => {
  const plan = await openPlan(page, "&demo=house");
  await page.keyboard.press("y");
  await expect(page.getByRole("img", { name: "Site plan" })).toBeVisible();
  await page.waitForTimeout(100);
  await plan.click(20, 0);
  await plan.click(20, -8);
  await page.keyboard.press("Enter");
  const tree = page.locator(".parts-tree");
  await expect(tree.getByText("Concrete path")).toBeVisible();
  await page.getByRole("combobox", { name: "Add" }).selectOption("plant:shrub");
  await plan.click(5, -4);
  await expect(tree.getByText("Shrub")).toBeVisible();
  await page.keyboard.press("Escape");
  await plan.click(5, -4);
  await expect(page.locator(".props").getByRole("combobox", { name: "Kind" })).toHaveValue("shrub");
  await page.keyboard.press("Delete");
  await expect(tree.getByText("Shrub")).toBeHidden();
  await page.keyboard.press("Control+p");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("checkbox", { name: "Site plan" })).toBeChecked();
  await expect(dialog.getByRole("img", { name: /Site plan/ })).toBeVisible();
});
