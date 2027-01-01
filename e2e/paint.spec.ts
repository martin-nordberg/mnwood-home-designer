import { expect, type Page, test } from "@playwright/test";
import { openPlan } from "./plan-helpers.ts";

/** The finishes in the first variant, as text. */
const finishes = (page: Page) =>
  page.evaluate(() => {
    // biome-ignore lint/suspicious/noExplicitAny: test hook
    const d = (window as any).__mnhd.session.store.current();
    const v = Object.values(d.variants)[0] as { schemes: unknown; buildings: unknown };
    return {
      colors: Object.values(d.colors).map((c) => (c as { name: string }).name),
      text: JSON.stringify(v),
    };
  });
const settled = (page: Page) =>
  // biome-ignore lint/suspicious/noExplicitAny: test hook
  page.waitForFunction(() => (window as any).__mnhd.house.settled);

test("paint the siding of the sample house from a palette [COLOR-01, COLOR-08]", async ({
  page,
}) => {
  await openPlan(page, "&demo=house");
  await page.keyboard.press("k");
  await settled(page);
  const pane = page.getByLabel("Properties", { exact: true });
  const picker = pane.getByRole("group", { name: "Paint colors" });
  await picker
    .getByRole("combobox", { name: "Palette" })
    .selectOption({ label: "Sherwin-Williams" });
  await picker.getByRole("searchbox", { name: "Find a color" }).fill("6244");
  await picker.getByRole("button", { name: "SW 6244 Naval" }).click();
  await expect(pane.getByText("SW 6244 Naval").first()).toBeVisible();
  await page.keyboard.press("f");
  const box = await page.locator(".viewport-frame").boundingBox();
  if (!box) throw new Error("no view");
  // The middle of the front, above the door.
  const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.waitForTimeout(600);
  await page.mouse.move(at.x, at.y);
  await expect(page.locator(".shell-status")).toContainText("Paints");
  expect((await finishes(page)).colors).toEqual([]);
  await page.mouse.click(at.x, at.y);
  expect((await finishes(page)).colors).toEqual(["Naval"]);
  await expect(picker.getByText("Recent")).toBeVisible();
  await page.keyboard.press("Control+z");
  expect((await finishes(page)).colors).toEqual([]);
});

test("a room's colors in its properties, and palettes of one's own [COLOR-02, COLOR-03]", async ({
  page,
}) => {
  const plan = await openPlan(page, "&demo=house");
  await plan.click(8, 5);
  const pane = page.getByLabel("Properties", { exact: true });
  await pane.getByRole("button", { name: "Walls: As the scheme" }).click();
  await pane.getByRole("button", { name: "Sage" }).click();
  await expect(pane.getByRole("button", { name: "Walls: Sage" })).toBeVisible();
  expect((await finishes(page)).colors).toEqual(["Sage"]);
  await pane.getByRole("button", { name: "Walls: back to the usual color" }).click();
  expect((await finishes(page)).colors).toEqual([]);

  await page.getByRole("menuitem", { name: "Tools" }).click();
  await page.getByRole("menuitem", { name: "Paint palettes…" }).click();
  const dlg = page.getByRole("dialog", { name: "Paint palettes" });
  await dlg.getByRole("button", { name: "New", exact: true }).click();
  await dlg.getByRole("button", { name: "Add color" }).click();
  await expect(dlg.getByRole("listbox", { name: "Palettes" })).toContainText("New palette");
  await page.waitForTimeout(500);
  await page.reload();
  await page.getByRole("menuitem", { name: "Tools" }).click();
  await page.getByRole("menuitem", { name: "Paint palettes…" }).click();
  await expect(
    page.getByRole("dialog", { name: "Paint palettes" }).getByRole("listbox", { name: "Palettes" }),
  ).toContainText("New palette");
});

test("two schemes to switch between, seen by pointing at them [COLOR-09]", async ({ page }) => {
  await openPlan(page, "&demo=house");
  await page.getByRole("menuitem", { name: "Tools" }).click();
  await page.getByRole("menuitem", { name: "Color schemes…" }).click();
  await settled(page);
  const pane = page.getByLabel("Properties", { exact: true });
  const outside = pane.locator("section", { hasText: "Outdoor colors" });
  await outside.getByRole("button", { name: "New scheme" }).click();
  await outside.getByRole("button", { name: "Siding: Usual color" }).click();
  await outside.getByRole("button", { name: "Barn red" }).click();
  await expect(
    outside.getByRole("button", { name: "Siding: Clapboard, 5 in, Barn red" }),
  ).toBeVisible();
  await outside
    .getByRole("combobox", { name: "Siding: made of" })
    .selectOption({ label: "Board and batten" });
  await expect(
    outside.getByRole("button", { name: "Siding: Board and batten, Barn red" }),
  ).toBeVisible();
  const siding = () =>
    // biome-ignore lint/suspicious/noExplicitAny: test hook
    page.evaluate(() => (window as any).__mnhd.house.look.finishes.siding?.color);
  await expect.poll(siding).toBe("basic-colors-barn-red");
  const first = outside.getByRole("button", { name: "Scheme 1" });
  await first.hover();
  await expect.poll(siding).toBeUndefined();
  await page.mouse.move(5, 300);
  await expect.poll(siding).toBe("basic-colors-barn-red");
  await first.click();
  await page.mouse.move(5, 300);
  await expect(first).toHaveAttribute("aria-pressed", "true");
  await expect.poll(siding).toBeUndefined();
});

test("a room gets a carpet from its properties [COLOR-06]", async ({ page }) => {
  const plan = await openPlan(page, "&demo=house");
  await plan.click(8, 5);
  const pane = page.getByLabel("Properties", { exact: true });
  await pane.getByRole("button", { name: "Floor: As the scheme" }).click();
  // Floors start with woods.
  await expect(pane.getByRole("button", { name: "White oak", exact: true })).toBeVisible();
  await pane.getByRole("combobox", { name: "Palette" }).selectOption({ label: "Carpet" });
  await pane.getByRole("button", { name: "Blue", exact: true }).click();
  await expect(pane.getByRole("button", { name: "Floor: Blue" })).toBeVisible();
  expect((await finishes(page)).text).toContain('"floor":{"kind":"material","id":"carpet-blue"}');
});
