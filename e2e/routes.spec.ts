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

test("public and private rooms are tinted [FLOW-06]", async ({ page }) => {
  const plan = await openPlan(page, "&demo=house");
  await page.getByRole("menuitem", { name: "View", exact: true }).click();
  await page.getByText("Public and private", { exact: true }).click();
  await expect(page.locator(".plan-privacy-public")).toHaveCount(4);
  await expect(page.locator(".plan-privacy-private")).toHaveCount(1);
  await plan.click(28, 3);
  await page.getByLabel("Meant for").selectOption("public");
  await expect(page.locator(".plan-privacy-private")).toHaveCount(0);
});

test("sightlines from the front door, and the room graph [FLOW-05, FLOW-07]", async ({ page }) => {
  await openPlan(page, "&demo=house");
  await page.keyboard.press("Shift+L");
  await page.keyboard.press("Enter");
  await expect(
    page.getByText(/In sight, with all doors open: Hall all, Living room/),
  ).toBeVisible();
  await expect(page.locator(".plan-view .tool-ghost")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.getByRole("menuitem", { name: "Tools", exact: true }).click();
  await page.getByText("Room graph…", { exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator(".bubble")).toHaveCount(10);
  // A room on another level.
  await dialog.getByRole("button", { name: "Bath, Second floor" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByLabel("Level", { exact: true })).toHaveValue("second");
  await expect(page.getByLabel("Meant for")).toBeVisible();
});
