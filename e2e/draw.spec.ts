import { expect, test } from "@playwright/test";
import { openPlan } from "./plan-helpers.ts";

test("walls are drawn by clicking and typing [WALL-01]", async ({ page }) => {
  const plan = await openPlan(page);
  await page.keyboard.press("w");
  await expect(page.getByLabel("Kind of wall")).toHaveValue("auto");
  await plan.click(2, 2);
  await plan.move(12, 2);
  await expect(page.locator(".tool-label")).toHaveText("10'");
  await page.keyboard.type("18");
  const box = page.getByLabel("Exact length");
  await expect(box).toHaveValue("18");
  await box.press("Enter");
  await plan.click(20, 14);
  await plan.click(2, 14);
  await plan.click(2, 2);
  await expect(page.locator(".plan-wall")).toHaveCount(4);
  // 18 × 12 ft outside, less the walls.
  await expect(page.locator(".plan-floor")).toHaveCount(1);
  await page.keyboard.press("Control+z");
  await expect(page.locator(".plan-wall")).toHaveCount(3);
  await page.keyboard.press("Escape");
  await expect(page.locator(".status-tool")).toHaveText("Select");
});

test("the room tool drags rectangles and regular shapes [WALL-01, WALL-15]", async ({ page }) => {
  const plan = await openPlan(page);
  await page.keyboard.press("o");
  await plan.drag([0, 0], [24, 20]);
  await expect(page.locator(".plan-wall")).toHaveCount(4);
  await page.getByLabel("Shape").selectOption({ label: "8 equal sides" });
  await plan.drag([32, 10], [36, 10]);
  await expect(page.locator(".plan-wall")).toHaveCount(12);
});
