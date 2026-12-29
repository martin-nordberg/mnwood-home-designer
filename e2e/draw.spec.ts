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

test("walls move with their neighbors, and rooms take typed sizes [WALL-04, WALL-11]", async ({
  page,
}) => {
  const plan = await openPlan(page, "&demo=house");
  await plan.drag([16, 12], [18, 12]);
  await expect(page.getByLabel("Length", { exact: true })).toHaveValue("28'");
  await plan.click(20, 5);
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("Hall");
  const width = page.getByLabel("Width", { exact: true });
  await expect(width).toHaveValue("5' 7 1/2\"");
  await width.fill("8");
  await width.press("Enter");
  await expect(width).toHaveValue("8'");
  await width.blur(); // in the box, Ctrl+Z undoes typing
  await page.keyboard.press("Control+z");
  await expect(width).toHaveValue("5' 7 1/2\"");
});

test("rooms can be divided without a wall, and walls change kind [WALL-08, WALL-12]", async ({
  page,
}) => {
  const plan = await openPlan(page);
  await page.keyboard.press("o");
  await plan.drag([0, 0], [24, 20]);
  await page.getByLabel("Kind of wall").selectOption({ label: "Divider" });
  await plan.drag([4, 4], [14, 12]);
  await expect(page.locator(".plan-dashed")).toHaveCount(4);
  await expect(page.locator(".plan-floor")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await plan.click(12, 0);
  await page.getByLabel("Kind", { exact: true }).selectOption({ label: "Glazed wall" });
  await expect(page.locator(".plan-low")).toHaveCount(1);
});

test("doors and windows go into walls, slide and flip [OPEN-01 to OPEN-04]", async ({ page }) => {
  const plan = await openPlan(page);
  await page.keyboard.press("o");
  await plan.drag([0, 0], [24, 20]);
  await page.keyboard.press("d");
  await plan.click(6, 0.8);
  await expect(page.getByLabel("Width", { exact: true }).last()).toHaveValue('36"');
  await page.keyboard.press("n");
  await page.getByLabel("Type", { exact: true }).first().selectOption({ label: "Fixed window" });
  await plan.click(16, 0.8);
  await page.keyboard.press("Escape");
  await expect(page.locator(".tool-handle.size")).toHaveCount(2);
  await plan.click(6, 0.3);
  const arc = page.locator('[data-layer="openings"] .plan-thin').first();
  const before = await arc.getAttribute("d");
  await page.getByRole("button", { name: "Hinge side" }).click();
  await expect(arc).not.toHaveAttribute("d", before ?? "");
  await page.keyboard.press("Delete");
  await expect(page.getByRole("button", { name: /^Hinged door/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Fixed window/ })).toHaveCount(1);
});

test("dimensions show, move, hide and come back [DIM-01, DIM-02]", async ({ page }) => {
  await openPlan(page, "&demo=house");
  const overall = page.locator(".plan-dim", { hasText: "40' 7\"" });
  await expect(overall).toHaveCount(1);
  const box = await overall.boundingBox();
  if (!box) throw new Error("no dimension");
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator(".plan-selected")).toHaveCount(1);
  await page.keyboard.type("42");
  await page.keyboard.press("Enter");
  await expect(page.locator(".plan-dim", { hasText: "42'" })).toHaveCount(1);
  await page.locator("body").press("Control+z");
  await expect(overall).toHaveCount(1);
  await page.keyboard.press("Delete");
  await expect(overall).toHaveCount(0);
  await page.getByRole("menuitem", { name: "View" }).click();
  await page.getByRole("menuitem", { name: "Restore dimensions" }).click();
  await expect(overall).toHaveCount(1);
  await page.getByRole("menuitem", { name: "View" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Full dimension strings" }).click();
  await expect(page.locator(".plan-dim")).not.toHaveCount(2);
});

test("measuring, dimensions of your own, and notes [DIM-04]", async ({ page }) => {
  const plan = await openPlan(page, "&demo=house");
  await page.keyboard.press("m");
  await plan.click(0.4, 10);
  await plan.move(15.8, 10);
  await expect(page.locator(".tool-label")).toHaveText("15' 6 1/4\"");
  await page.keyboard.press("e");
  await plan.click(0.4, 10);
  await plan.click(15.8, 10);
  await plan.click(8, 12);
  await expect(page.locator(".plan-dim")).toHaveCount(3);
  await page.keyboard.press("j");
  await plan.click(32, 25);
  await expect(page.getByLabel("Text", { exact: true })).toBeFocused();
  await page.keyboard.type("Big stove");
  await page.locator(".tree-head").click();
  await expect(page.locator(".plan-note")).toHaveText("Big stove");
});

test("copy, paste and mirror with the keyboard [FILE-05, FILE-10]", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const plan = await openPlan(page);
  await page.keyboard.press("o");
  await plan.drag([0, 0], [12, 10]);
  await page.keyboard.press("Escape");
  await plan.click(3, 3);
  await page.keyboard.press("Control+c");
  await page.keyboard.press("Control+v");
  await plan.move(20, 5);
  await plan.click(20, 5);
  await expect(page.locator(".plan-floor")).toHaveCount(2);
  await page.keyboard.press("Control+d");
  await plan.click(20, 18);
  await expect(page.locator(".plan-floor")).toHaveCount(3);
  await page.keyboard.press("Delete");
  await expect(page.locator(".plan-floor")).toHaveCount(2);
  // In a new window of the same browser.
  await plan.click(3, 3);
  await page.keyboard.press("Control+c");
  const other = await context.newPage();
  const there = await openPlan(other);
  await other.keyboard.press("Control+v");
  await there.click(8, 8);
  await expect(other.locator(".plan-floor")).toHaveCount(1);
});

test("a picture under the plan is scaled by a known length [FILE-07]", async ({ page }) => {
  const plan = await openPlan(page);
  const choosing = page.waitForEvent("filechooser");
  await page.getByRole("menuitem", { name: "Insert" }).click();
  await page.getByRole("menuitem", { name: "Tracing image…" }).click();
  await (await choosing).setFiles("public/icons/icon-512.png");
  const image = page.locator(".plan-tracing");
  await expect(image).toHaveAttribute("href", /^data:image\/webp/);
  await expect(page.locator(".status-tool")).toHaveText("Scale image");
  await plan.click(10, 30);
  await plan.click(40, 30);
  await page.getByLabel("Exact real length").fill("60");
  await page.keyboard.press("Enter");
  await expect(page.locator(".status-tool")).toHaveText("Select");
  await expect(page.getByRole("checkbox", { name: "Locked in place" })).toBeChecked();
  // Twice as large as it came in: 60 ft wide became 120.
  await expect(image).toHaveAttribute("transform", /scale\(2\.8/);
});

test("size rectangles come in common sizes [FIX-07]", async ({ page }) => {
  const plan = await openPlan(page);
  await page.keyboard.press("o");
  await plan.drag([0, 0], [20, 15]);
  await page.keyboard.press("u");
  await page.getByLabel("Size of").selectOption({ label: 'Queen bed, 60" × 80"' });
  await plan.click(8, 11);
  await expect(page.locator(".plan-item-blue")).toHaveCount(1);
  await expect(page.locator(".plan-item").first()).toHaveText("Queen bed");
  await page.getByLabel("Common size").selectOption({ label: 'Twin bed, 38" × 75"' });
  await expect(page.locator(".plan-item").first()).toHaveText("Twin bed");
  await page.getByLabel("Color").selectOption("rose");
  await expect(page.locator(".plan-item-rose")).toHaveCount(1);
});

test("a room beside another lines up with it, also by its inside corners [WALL-06, WALL-14]", async ({
  page,
}) => {
  const plan = await openPlan(page);
  await page.keyboard.press("o");
  await plan.drag([0, 0], [14, 12]);
  await page.getByLabel("Drawn by").selectOption("inside");
  // From the first room's outside face, along the insides of its other walls.
  await plan.drag([14, 7 / 12], [22, 12 - 7 / 12]);
  await expect(page.locator(".plan-wall")).toHaveCount(7);
  await expect(page.locator(".plan-view")).toContainText(`8' × 10' 10"`);
});
