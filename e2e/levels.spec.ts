import { expect, type Page, test } from "@playwright/test";
import { openPlan } from "./plan-helpers.ts";

const menu = async (page: Page, top: string, item: string) => {
  await page.getByRole("menuitem", { name: top, exact: true }).click();
  await page.getByRole("menu", { name: top }).getByText(item, { exact: true }).click();
};

test("a level starts from the walls below, shows them faintly, and hides in 3-D [LEVEL-02 to LEVEL-04]", async ({
  page,
}) => {
  const plan = await openPlan(page);
  await page.keyboard.press("o");
  await plan.drag([0, 0], [32, 24]);
  await page.keyboard.press("Escape");
  await menu(page, "Insert", "Add level on top");
  await expect(page.locator(".plan-wall")).toHaveCount(4);
  await expect(page.locator(".plan-floor")).toHaveCount(1);
  await menu(page, "View", "Level below, faintly");
  await expect(page.locator(".plan-underlay")).toHaveCount(1);
  // Every level has its own.
  await expect(page.locator(".tree-eye path")).toHaveCount(2);
  const eye = page.getByRole("button", { name: "Show Second floor in 3-D" });
  await eye.click();
  await expect(eye).toHaveAttribute("aria-pressed", "false");
  // Nothing of the hidden level can be clicked, and the one below still can.
  const levels = () =>
    page.evaluate(() => {
      type Shown = { meshes(): { userData: { item?: { level: string } } }[] };
      const { house } = (window as unknown as { __mnhd: { house: Shown } }).__mnhd;
      return new Set(house.meshes().map((m) => m.userData.item?.level)).size;
    });
  await expect.poll(levels).toBe(1);
  await eye.click();
  await expect.poll(levels).toBe(2);
  await menu(page, "Insert", "Duplicate level");
  await expect(page.getByLabel("Level", { exact: true }).locator("option")).toHaveCount(3);
  await page.keyboard.press("Control+z");
  await expect(page.getByLabel("Level", { exact: true }).locator("option")).toHaveCount(2);
});
