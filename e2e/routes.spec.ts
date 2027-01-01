import { expect, test } from "@playwright/test";
import { openPlan } from "./plan-helpers.ts";

test("routes, daily routines and the traffic map [FLOW-02, FLOW-03, FLOW-04]", async ({ page }) => {
  const plan = await openPlan(page, "&demo=house");
  await page.keyboard.press("Shift+G");
  await plan.click(8, 10);
  await plan.click(32, 22);
  const status = page.locator(".statusbar, footer").first();
  await expect(status).toContainText("Living room to Kitchen: ");
  await expect(status).toContainText("3 doors");
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Routine's name")).toHaveValue("Living room to Kitchen");

  // Back again by way of the study, which is clicked.
  await page.getByRole("button", { name: "Click stops" }).click();
  await plan.click(28, 3);
  await page.keyboard.press("Escape");
  await expect(page.locator(".routine li")).toHaveCount(3);
  await page
    .getByLabel("Add a stop to Living room to Kitchen")
    .selectOption("Outside door of Hall");
  await expect(page.locator(".routine li")).toHaveCount(4);
  await expect(page.locator(".flow-way")).toHaveCount(1);

  await page.getByLabel("Traffic map").check();
  await expect(page.locator(".flow-traffic.busy-1")).toHaveAttribute("d", /M/);
  // The map stays when one goes on with something else.
  await page.keyboard.press("w");
  await expect(page.locator(".flow-way")).toHaveCount(0);
  await expect(page.locator(".flow-traffic.busy-1")).toHaveAttribute("d", /M/);
});
