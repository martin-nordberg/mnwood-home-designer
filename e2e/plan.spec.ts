import { expect, test } from "@playwright/test";

test("the plan draws the level in a blueprint or a white style [VIEW-01, UI-09]", async ({
  page,
}) => {
  await page.goto("/?demo=house&e2e");
  const plan = page.getByRole("img", { name: "Floor plan" });
  await expect(plan.getByText("Living room")).toBeVisible();
  await expect(plan.getByText("210 sq ft").first()).toBeVisible();
  await expect(plan.getByText("Main bedroom")).toHaveCount(0);
  await page.keyboard.press("PageUp");
  await expect(plan.getByText("Main bedroom")).toBeVisible();
  const paper = () =>
    page.locator(".plan-view").evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(await paper()).toBe("rgb(20, 41, 74)");
  await page.getByRole("menuitem", { name: "View", exact: true }).click();
  await page.getByText("Dark lines on white").click();
  await expect.poll(paper).toBe("rgb(255, 255, 255)");
  // A rotated building is edited square, in its own coordinates.
  await page.getByRole("combobox", { name: "Building" }).selectOption({ label: "Garage" });
  const box = await plan.locator(".plan-wall").first().boundingBox();
  expect(Math.max(box?.width ?? 0, box?.height ?? 0)).toBeGreaterThan(200);
  expect(Math.min(box?.width ?? 0, box?.height ?? 0)).toBeLessThan(20);
});
