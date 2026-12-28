import { expect, test } from "@playwright/test";

test("the roof trial solves, restyles and flags an impossible roof", async ({ page }) => {
  await page.goto("/?trial=roofs");
  const message = page.locator("#message");
  await expect(message).toContainText("2 roof faces");
  await page.locator("#outline").selectOption("T");
  await page.locator("#style").selectOption("hip");
  await expect(message).toContainText("8 roof faces");
  await page.locator("#outline").selectOption("rectangle");
  await page.locator("#style").selectOption("shed");
  await page.locator('line[data-edge="0"]').click({ force: true });
  await page.locator("#edge select").selectOption("gable");
  await expect(message).toContainText("needs a slope");
});
