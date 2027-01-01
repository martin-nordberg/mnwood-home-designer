import { expect, test } from "@playwright/test";
import { openPlan } from "./plan-helpers.ts";

test("a porch with a roof, columns and steps [SITE-07]", async ({ page }) => {
  const plan = await openPlan(page, "&demo=house");
  await page.keyboard.press("Shift+Q");
  await page.getByRole("combobox", { name: "Roof", exact: true }).selectOption("shed");
  await plan.drag([8, -5], [32, 0]);
  const pane = page.locator(".props");
  await expect(pane.getByRole("heading", { name: "Porch" })).toBeVisible();
  await pane.getByRole("combobox", { name: "Style" }).selectOption("round");
  await expect(pane.getByRole("textbox", { name: "Column width" })).toHaveValue('10"');
  const tree = page.locator(".parts-tree");
  await expect(tree.getByText("Porch roof")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await plan.click(12, -2);
  await expect(pane.getByRole("heading", { name: "Porch" })).toBeVisible();
  await page.keyboard.press("Delete");
  await expect(tree.getByText("Porch")).toHaveCount(0);
  await page.keyboard.press("Control+z");
  await expect(tree.getByText("Porch roof")).toBeVisible();
});
