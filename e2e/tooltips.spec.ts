// Copied from Emmenwood Designer, e2e/tooltips.spec.ts at 3a72f45, and changed.
import { expect, type Page, test } from "@playwright/test";
import { openPlan } from "./plan-helpers.ts";

// The app's own tooltips [UI-07].

const tip = (page: Page) => page.locator(".tooltip");
/** Nothing on the page would make the browser show its own tooltip. */
const native = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("body [title], body svg title")].map((e) => e.outerHTML),
  );

test("a tooltip shows 600 ms after the pointer arrives; leaving or pressing hides it", async ({
  page,
}) => {
  await openPlan(page, "&demo=house");
  expect(await native(page)).toEqual([]);
  const button = page.getByRole("button", { name: "Wall", exact: true });
  const text = (await button.getAttribute("data-tip")) ?? "";
  const b = await button.boundingBox();
  if (!b) throw new Error("no button");
  // Timed in the page, from the pointer's arrival to the popover opening.
  const waited = button.evaluate(
    (el) =>
      new Promise<number>((done) => {
        let start = 0;
        el.addEventListener("pointerover", () => (start ||= performance.now()));
        document
          .querySelector(".tooltip")
          ?.addEventListener("beforetoggle", () => done(performance.now() - start), { once: true });
      }),
  );
  await expect(tip(page)).toBeHidden();
  await button.hover();
  expect(await waited).toBeGreaterThanOrEqual(595);
  await expect(tip(page)).toBeVisible();
  await expect(tip(page)).toHaveText(text);
  const t = await tip(page).boundingBox();
  expect(t?.y).toBeGreaterThanOrEqual(b.y + b.height);
  expect((t?.y ?? 0) - (b.y + b.height)).toBeLessThan(12);
  // Leaving hides it; so does a press, until the pointer has left and come back.
  await page.mouse.move(700, 500);
  await expect(tip(page)).toBeHidden();
  await button.hover();
  await expect(tip(page)).toBeVisible();
  await page.mouse.down();
  await expect(tip(page)).toBeHidden();
  await page.mouse.up();
  await page.waitForTimeout(800);
  await expect(tip(page)).toBeHidden();
});

test("the view cube, disabled buttons, properties and dialogs have them too", async ({ page }) => {
  const plan = await openPlan(page, "&demo=house");
  await page.locator(".view-cube-face").last().hover();
  await expect(tip(page)).toContainText("View cube");
  await expect(tip(page)).toBeVisible();
  // Before a section line is there, for one.
  const off = page.locator(".toolbar button:disabled[data-tip]").first();
  if (await off.count()) {
    const b = await off.boundingBox();
    if (!b) throw new Error("no disabled button");
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await expect(tip(page)).toHaveText((await off.getAttribute("data-tip")) ?? "");
    await expect(tip(page)).toBeVisible();
  }
  // A wall's properties, and a menu.
  await plan.click(40, 10.5);
  await expect(page.getByRole("heading", { name: "Wall", exact: true })).toBeVisible();
  expect(await native(page)).toEqual([]);
  await page.getByRole("menuitem", { name: "View", exact: true }).click();
  expect(await native(page)).toEqual([]);
  // Over a dialog, in the top layer, and inside the window.
  await page.getByRole("menuitem", { name: /Saved views/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  expect(await native(page)).toEqual([]);
  await dialog.evaluate((d) => {
    const s = document.createElement("span");
    s.textContent = "Here";
    s.dataset.tip = "Over the dialog";
    d.append(s);
  });
  await dialog.getByText("Here", { exact: true }).hover();
  await expect(tip(page)).toHaveText("Over the dialog");
  await expect(tip(page)).toBeVisible();
  const at = await tip(page).evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { top: el.matches(":popover-open"), inside: r.left >= 0 && r.right <= innerWidth };
  });
  expect(at).toEqual({ top: true, inside: true });
});
