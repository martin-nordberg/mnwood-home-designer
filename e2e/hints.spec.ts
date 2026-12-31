import { expect, test } from "@playwright/test";
import { openPlan } from "./plan-helpers.ts";

test("a hint is dismissed, and brought back [HINT-01, HINT-02]", async ({ page }) => {
  await openPlan(page, "&demo=house");
  const hint = page.getByRole("button", {
    name: "Second floor: bedrooms, but no toilet",
    exact: true,
  });
  await page.locator(".problems-title").click();
  await expect(hint).toBeVisible();
  await page.getByRole("button", { name: "Dismiss: Second floor" }).click();
  await expect(hint).toHaveCount(0);
  await page.getByText("Tools", { exact: true }).click();
  await page.getByRole("menuitem", { name: "Hints…" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Bring back the one you dismissed" }).click();
  await dialog.getByLabel("Steep stairs").uncheck();
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(hint).toBeVisible();
});
