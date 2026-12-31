import { expect, test } from "@playwright/test";
import { openPlan } from "./plan-helpers.ts";

test("suites: set up, tinted, measured and hinted at [SUITE-01 to SUITE-04]", async ({ page }) => {
  await openPlan(page, "&demo=house");
  await page
    .getByRole("button", { name: "Tools" })
    .or(page.getByRole("menuitem", { name: "Tools" }))
    .first()
    .click();
  await page.getByRole("menuitem", { name: "Suites…" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Add suite" }).click();
  await dialog.getByRole("button", { name: "Add suite" }).click();
  await expect(dialog.getByLabel("Suite's name").nth(1)).toHaveValue("In-law");
  await dialog.getByLabel("Suite of Kitchen").selectOption({ label: "Main" });
  await dialog.getByLabel("Suite of Study").selectOption({ label: "In-law" });
  await dialog.getByLabel("Suite of Hall").selectOption({ label: "Shared" });
  await expect(dialog.getByRole("row").nth(1)).toContainText("179 sq ft");
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(page.locator(".plan-suite-rose")).toHaveCount(1);
  await expect(page.locator(".plan-suite-shared")).toHaveCount(1);
  await expect(page.getByText("In-law: no entrance of its own")).toBeAttached();
});
