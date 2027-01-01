import { expect, type Page, test } from "@playwright/test";
import { openPlan } from "./plan-helpers.ts";

const menu = async (page: Page, top: string, item: string) => {
  await page.getByRole("menuitem", { name: top, exact: true }).click();
  await page.getByRole("menu", { name: top }).getByText(item, { exact: true }).click();
};

test("a level starts from the walls below, shows them faintly, and hides in 3-D [LEVEL-02 to LEVEL-04]", async ({
  page,
}) => {
  const plan = await openPlan(page);
  await page.keyboard.press("o");
  await plan.drag([0, 0], [32, 24]);
  await page.keyboard.press("Escape");
  await menu(page, "Insert", "Add level on top");
  await expect(page.locator(".plan-wall")).toHaveCount(4);
  await expect(page.locator(".plan-floor")).toHaveCount(1);
  await menu(page, "View", "Level below, faintly");
  await expect(page.locator(".plan-underlay")).toHaveCount(1);
  // Every level has its own.
  await expect(page.locator(".tree-eye path")).toHaveCount(2);
  const eye = page.getByRole("button", { name: "Show Second floor in 3-D" });
  await eye.click();
  await expect(eye).toHaveAttribute("aria-pressed", "false");
  // Nothing of the hidden level can be clicked, and the one below still can.
  const levels = () =>
    page.evaluate(() => {
      type Shown = { meshes(): { userData: { item?: { level: string } } }[] };
      const { house } = (window as unknown as { __mnhd: { house: Shown } }).__mnhd;
      return new Set(house.meshes().flatMap((m) => m.userData.item?.level ?? [])).size;
    });
  await expect.poll(levels).toBe(1);
  await eye.click();
  await expect.poll(levels).toBe(2);
  await menu(page, "Insert", "Duplicate level");
  await expect(page.getByLabel("Level", { exact: true }).locator("option")).toHaveCount(3);
  await page.keyboard.press("Control+z");
  await expect(page.getByLabel("Level", { exact: true }).locator("option")).toHaveCount(2);
});

test("a stair drawn in the plan shows on both levels, and its shape changes in the properties [STAIR-01, STAIR-02]", async ({
  page,
}) => {
  await page.goto("/?e2e&demo=house");
  await page.waitForFunction(() => "__mnhd" in window);
  await page.keyboard.press("a");
  await expect(page.getByLabel("Shape", { exact: true })).toBeVisible();
  await page.getByLabel("Shape", { exact: true }).selectOption("L");
  const plan = page.locator(".plan-view");
  const box = await plan.boundingBox();
  if (!box) throw new Error("no plan");
  await page.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.55);
  await expect(page.getByRole("button", { name: "Stairs 2" })).toBeVisible();
  await expect(page.locator('[data-layer="stairs"] text')).toHaveText(["Up", "Up"]);
  await page.locator(".props").getByLabel("Shape", { exact: true }).selectOption("U");
  await expect(page.getByLabel("Steps to the landing")).toHaveValue("7");
  await page.keyboard.press("Escape");
  await page.keyboard.press("PageUp");
  await expect(page.locator('[data-layer="stairs"] text')).toHaveText(["Down", "Down"]);
});

test("a roof goes on with a click, and one of its edges becomes a hip [ROOF-01, ROOF-02]", async ({
  page,
}) => {
  await page.goto("/?e2e&demo=house");
  await page.waitForFunction(() => "__mnhd" in window);
  await page.keyboard.press("PageUp");
  await page.locator(".tree").getByRole("button", { name: "Roof" }).first().click();
  await page.keyboard.press("Delete");
  await page.keyboard.press("q");
  const plan = page.locator(".plan-view");
  const eaves = page.locator('[data-layer="roofs"] .plan-dashed');
  await expect(eaves).toHaveCount(0);
  const box = await plan.boundingBox();
  if (!box) throw new Error("no plan");
  await page.mouse.click(box.x + box.width * 0.45, box.y + box.height * 0.45);
  await expect(eaves).toHaveCount(1);
  const pitches = page.locator('[data-layer="roofs"] text');
  await expect(pitches.filter({ hasText: "Gable" })).toHaveCount(2);
  await pitches.filter({ hasText: "Gable" }).first().waitFor();
  const wall = await page.locator(".plan-wall").first().boundingBox();
  const floor = await page.locator('[data-layer="walls"]').boundingBox();
  if (!wall || !floor) throw new Error("no walls");
  await page.mouse.click(floor.x + 3, floor.y + floor.height * 0.7);
  await page.locator(".props").getByLabel("Type", { exact: true }).selectOption("slope");
  await expect(pitches.filter({ hasText: "Gable" })).toHaveCount(1);
});
