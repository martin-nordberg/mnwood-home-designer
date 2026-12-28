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

test("the house trial joins its roofs and cuts away", async ({ page }) => {
  await page.goto("/?trial=house");
  const message = page.locator("#message");
  await expect(message).toContainText("Joined in");
  await page.locator("#mainStyle").selectOption("hip");
  await page.locator("#cut").fill("50");
  await expect(message).toContainText("Joined in");
  await expect(message).not.toHaveClass(/bad/);
});

test("the plan trial edits a full-size site quickly [NFR-01, NFR-02]", async ({ page }) => {
  await page.goto("/?trial=plan&ms=600");
  await expect(page.locator(".plan path.plan-wall, .plan path.plan-interior")).not.toHaveCount(0);
  await page.getByRole("button", { name: /^Measure/ }).click();
  await expect(page.locator("#report")).not.toBeEmpty();
  const report = JSON.parse((await page.locator("#report").textContent()) ?? "");
  expect(report.drag.redrawn).toBeLessThan(40);
  // About 5 ms on a quiet computer. The requirement is 100 ms, and other tests run alongside.
  expect(report.drag.work).toBeLessThan(50);
});

test("the 3-D scene recolors a full-size site without new geometry (ADR 0004)", async ({
  page,
}) => {
  await page.goto("/?trial=solids&n=2");
  await expect(page.locator("#report")).toContainText("all colors", { timeout: 20_000 });
  const report = JSON.parse((await page.locator("#report").textContent()) ?? "");
  expect(report.pieces).toBeGreaterThan(700);
});
