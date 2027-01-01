import { expect, type Page, test } from "@playwright/test";
import { openPlan } from "./plan-helpers.ts";

const menu = async (page: Page, top: string, item: string) => {
  await page.getByRole("menuitem", { name: top, exact: true }).click();
  await page.getByRole("menu", { name: top }).getByText(item, { exact: true }).click();
};
const level = (page: Page) => page.getByLabel("Level", { exact: true });

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (e) => {
    throw e;
  });
  await page.goto("/");
});

test("shows the design and edits it, with undo [UI-01, UI-06]", async ({ page }) => {
  await page.getByLabel("Title", { exact: true }).fill("Lake house");
  await page.keyboard.press("Enter");
  await expect(page).toHaveTitle(/^• Lake house/);
  await menu(page, "Edit", "Undo");
  await expect(page).toHaveTitle(/^Untitled/);
});

test("adds and renames levels, and Page Down moves between them [UI-04, INPUT-04]", async ({
  page,
}) => {
  await menu(page, "Insert", "Add level on top");
  await expect(level(page).locator("option:checked")).toHaveText("Second floor");
  await page.keyboard.press("F2");
  await page.getByLabel("Name of Second floor").fill("Attic");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Attic", exact: true })).toBeVisible();
  await expect(level(page).locator("option:checked")).toHaveText("Attic");
  await page.keyboard.press("PageDown");
  await expect(level(page).locator("option:checked")).toHaveText("First floor");
});

test("the measurement control types, steps, previews and undoes [UNIT-02, UNIT-03]", async ({
  page,
}) => {
  await page.getByRole("button", { name: "First floor", exact: true }).click();
  const ceiling = page.getByRole("textbox", { name: "Ceiling height" });
  await expect(ceiling).toHaveValue("8'");
  const right = await ceiling.evaluate(
    (el) => el.closest(".measure")?.getBoundingClientRect().right,
  );
  expect(right).toBeLessThanOrEqual(await page.evaluate(() => window.innerWidth));
  await ceiling.fill("9' 6 + 6\"");
  await ceiling.press("Enter");
  await expect(ceiling).toHaveValue("10'");
  await ceiling.fill("tall");
  await ceiling.press("Enter");
  await expect(ceiling).toHaveAttribute("aria-invalid", "true");
  await ceiling.press("Escape");
  await expect(ceiling).toHaveValue("10'");
  const slider = page.getByRole("slider", { name: "Ceiling height" });
  await slider.focus();
  await slider.press("ArrowRight");
  await expect(ceiling).toHaveValue(`10' 3"`);
  await page.locator(".tree-head").click();
  await page.locator("body").press("Control+z");
  await expect(ceiling).toHaveValue("10'");
});

test("a variant is a full copy [FILE-08]", async ({ page }) => {
  await menu(page, "Edit", "Duplicate variant");
  await menu(page, "Insert", "Garage");
  await expect(page.getByRole("button", { name: "Garage", exact: true })).toBeVisible();
  await page.getByLabel("Variant", { exact: true }).selectOption({ label: "Variant 1" });
  await expect(page.getByRole("button", { name: "Garage", exact: true })).toHaveCount(0);
});

test("parts of one variant are brought into another [FILE-08]", async ({ page }) => {
  await menu(page, "Edit", "Duplicate variant");
  await menu(page, "Insert", "Garage");
  const variant = page.getByLabel("Variant", { exact: true });
  await page.locator("body").press("Shift+V");
  await expect(variant.locator("option:checked")).toHaveText("Variant 1");
  await menu(page, "Edit", "Variants…");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Garage, besides what’s here").check();
  await dialog.getByRole("button", { name: "Bring in" }).click();
  await dialog.getByLabel("Variant's name").nth(1).fill("With a garage");
  await dialog.getByLabel("Variant's name").nth(1).press("Enter");
  await dialog.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("button", { name: "Garage", exact: true })).toBeVisible();
  await expect(variant.locator("option").nth(1)).toHaveText("With a garage");
});

test("two variants show side by side [FILE-11]", async ({ page }) => {
  await menu(page, "Edit", "Duplicate variant");
  await menu(page, "Edit", "Compare side by side");
  const other = page.getByRole("img", { name: "Plan of Variant 1", exact: true });
  await expect(other).toBeVisible();
  await expect(page.locator(".plan-view")).toHaveCount(2);
  // Flipping changes sides, so the one that's edited is always on the left.
  await page.locator("body").press("Shift+V");
  await expect(page.getByRole("img", { name: "Plan of Variant 1 copy" })).toBeVisible();
  // A click on the other side draws nothing.
  await page.locator("body").press("o");
  const box = await page.locator(".plan-view.compare").boundingBox();
  if (!box) throw new Error("no view");
  await page.mouse.move(box.x + 100, box.y + 100);
  await page.mouse.down();
  await page.mouse.move(box.x + 250, box.y + 250, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator(".plan-view.compare ~ .plan-room, .plan-floor")).toHaveCount(0);
  await menu(page, "Edit", "Compare side by side");
  await expect(page.locator(".plan-view")).toHaveCount(1);
});

test("the theme switches and is remembered [UI-02]", async ({ page }) => {
  const root = page.locator("html");
  await expect(root).toHaveAttribute("data-theme", "dark");
  await page.getByRole("button", { name: "Light theme" }).click();
  await expect(root).toHaveAttribute("data-theme", "light");
  await page.waitForTimeout(500); // saved shortly after a change
  await page.reload();
  await expect(root).toHaveAttribute("data-theme", "light");
});

test("text is readable in both themes [UI-02]", async ({ page }) => {
  for (const theme of ["dark", "light"]) {
    await page.locator("html").evaluate((el, t) => {
      el.dataset.theme = t;
    }, theme);
    const poor = await page.evaluate(() => {
      const css = getComputedStyle(document.documentElement);
      const lum = (name: string) => {
        const hex = css.getPropertyValue(name).trim().slice(1);
        const [r, g, b] = [0, 2, 4].map((i) => {
          const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
          return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        }) as [number, number, number];
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const ratio = (a: string, b: string) => {
        const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
        return (x + 0.05) / (y + 0.05);
      };
      const pairs: [string, string, number][] = [];
      for (const ground of ["--background", "--pane", "--surface", "--hover", "--field"])
        for (const text of ["--text", "--text-muted"]) pairs.push([text, ground, 4.5]);
      pairs.push(["--text", "--button", 4.5]);
      for (const k of ["accent", "danger", "warning"]) pairs.push([`--on-${k}`, `--${k}`, 4.5]);
      return pairs.filter(([a, b, least]) => ratio(a, b) < least).map(([a, b]) => `${a} on ${b}`);
    });
    expect(poor, theme).toEqual([]);
  }
});

test("menus and help work from the keyboard [UI-07]", async ({ page }) => {
  await page.getByRole("menuitem", { name: "Help", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: /^Shortcuts/ })).toBeFocused();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("PageUp");
  await expect(dialog).toContainText("Size rectangle");
  await expect(dialog).toContainText("Hinge side");
  // It's longer than the window, and opens at its start.
  expect(await dialog.evaluate((d) => [d.scrollTop, d.scrollHeight > d.clientHeight])).toEqual([
    0,
    true,
  ]);
  await expect(dialog).toContainText("Cabinets");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Cabinets", exact: true })).toHaveAttribute(
    "data-tip",
    /along a wall.*\(C\)/,
  );
  await expect(page.getByRole("button", { name: "Wall", exact: true })).toHaveAttribute(
    "data-tip",
    /click each corner.*\(W\)/,
  );
  // Every button on the page says what it does.
  const silent = await page.evaluate(() =>
    [...document.querySelectorAll("button")]
      .filter((b) => !(b.textContent?.trim().length ?? 0) || b.textContent?.trim().length === 1)
      .filter((b) => !b.getAttribute("aria-label"))
      .map((b) => b.outerHTML),
  );
  expect(silent).toEqual([]);
});

test("the tree shows walls with their openings, and what's chosen in the plan [UI-03, UI-06]", async ({
  page,
}) => {
  const plan = await openPlan(page, "&demo=house");
  const tree = page.locator(".parts-tree");
  await expect(tree.getByRole("button", { name: "Exterior wall 1", exact: true })).toHaveCount(0);
  await plan.click(20, 0); // the front door
  const door = tree.getByRole("button", { name: /^Hinged door/ });
  await expect(door).toBeVisible();
  await expect(door).toHaveAttribute("aria-pressed", "true");
  await expect(door).toBeInViewport();
  // Two windows get the same width at once.
  await plan.click(5, 0);
  await page.keyboard.down("Shift");
  await plan.click(11, 0);
  await page.keyboard.up("Shift");
  const props = page.locator(".props");
  await expect(props.getByRole("heading")).toHaveText("2 openings");
  await props.getByLabel("Width", { exact: true }).fill("30");
  await page.keyboard.press("Enter");
  await plan.click(5, 0);
  await expect(props.getByLabel("Width", { exact: true })).toHaveValue('30"');
});
