import { expect, test } from "@playwright/test";
import { openPlan } from "./plan-helpers.ts";

test("the house is cut open, and the view is saved [VIEW-09]", async ({ page }) => {
  const plan = await openPlan(page, "&demo=house");
  await page.keyboard.press("s");
  await plan.click(20, 12);
  await expect(page.locator(".plan-section-line")).toHaveCount(1);
  await page.keyboard.press("i");
  const state = () =>
    page.evaluate(() => {
      const { renderer, session } = (
        window as unknown as {
          __mnhd: {
            renderer: { viewState(): { views: { kind: string }[] } };
            session: { ui: { section(): { on: boolean } } };
          };
        }
      ).__mnhd;
      return [renderer.viewState().views[0]?.kind, session.ui.section().on];
    });
  await expect.poll(state).toEqual(["iso", true]);

  const menu = async (item: string) => {
    await page.getByRole("menuitem", { name: "View", exact: true }).click();
    await page.getByRole("menuitem", { name: item }).click();
  };
  await menu("Saved views…");
  await page.getByLabel("New view's name").fill("Inside");
  await page.getByRole("button", { name: "Save current view" }).click();
  await expect(page.getByLabel("Name of Inside")).toHaveValue("Inside");
  await page.getByRole("button", { name: "Done" }).click();
  await page.keyboard.press("Shift+S");
  await page.keyboard.press("t");
  await expect.poll(state).toEqual(["plan", false]);
  await menu("Saved views…");
  await page.getByRole("button", { name: "Show", exact: true }).click();
  await expect.poll(state).toEqual(["iso", true]);
});
