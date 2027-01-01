import { expect, test } from "@playwright/test";
import { openPlan } from "./plan-helpers.ts";

test("trim for the home, and a room that has its own [TRIM-01]", async ({ page }) => {
  const plan = await openPlan(page, "&demo=house");
  const pane = page.getByLabel("Properties", { exact: true });
  await page.getByLabel("Design tree").getByText("House", { exact: true }).click();
  await pane.getByRole("combobox", { name: "Crown" }).selectOption({ label: "Classic" });
  await plan.click(8, 5);
  await expect(pane.getByRole("combobox", { name: "Crown" })).toHaveValue("home");
  await pane
    .getByRole("combobox", { name: "Baseboard" })
    .selectOption({ label: "Craftsman, with a cap" });
  await expect(pane.getByRole("textbox", { name: "Baseboard size" })).toBeVisible();
  const trim = await page.evaluate(() => {
    // biome-ignore lint/suspicious/noExplicitAny: test hook
    const v = Object.values((window as any).__mnhd.session.store.current().variants)[0] as any;
    const b = Object.values(v.buildings)[0] as any;
    return [b.trim, ...Object.values(b.levels.first.rooms).flatMap((r: any) => r.trim ?? [])];
  });
  expect(trim).toEqual([
    { crown: { profile: "classic", size: 4.5 } },
    { base: { profile: "craftsman", size: 5.25 } },
  ]);
});

test("trim on the outside of a house [TRIM-06]", async ({ page }) => {
  await openPlan(page, "&demo=house");
  await page.locator(".parts-tree").getByText("House", { exact: true }).click();
  const pane = page.locator(".props");
  await pane.getByRole("checkbox", { name: "Corner boards" }).check();
  await expect(pane.getByRole("textbox", { name: "Corner boards size" })).toHaveValue('5"');
  await pane.getByRole("checkbox", { name: "Frieze" }).check();
  await pane.getByRole("checkbox", { name: "Dentils" }).check();
  await pane.getByRole("combobox", { name: "Shutters" }).selectOption({ label: "Paneled" });
  await pane.getByRole("combobox", { name: "Entry surround" }).selectOption("pediment");
  const own = () =>
    page.evaluate(() => {
      // biome-ignore lint/suspicious/noExplicitAny: test hook
      const { variant } = (window as any).__mnhd.session.place();
      // biome-ignore lint/suspicious/noExplicitAny: test hook
      return (Object.values(variant.buildings)[0] as any).outside;
    });
  await expect.poll(own).toEqual({
    corners: 5,
    frieze: { size: 9, molding: "classic", dentils: true },
    shutters: "paneled",
    entry: "pediment",
  });
});

test("a style for the whole house [TRIM-03]", async ({ page }) => {
  await openPlan(page, "&demo=house");
  await page.locator(".parts-tree").getByText("House", { exact: true }).click();
  const pane = page.locator(".props");
  await pane.getByRole("combobox", { name: "Style", exact: true }).selectOption("french");
  await pane.getByRole("checkbox", { name: "Shape of the roofs" }).check();
  await pane.getByRole("button", { name: "Apply style" }).click();
  await expect(pane.getByRole("combobox", { name: "Baseboard" })).toHaveValue("french");
  await expect(pane.getByRole("combobox", { name: "Shutters" })).toHaveValue("board");
  await page.keyboard.press("Control+z");
  await expect(pane.getByRole("combobox", { name: "Baseboard" })).toHaveValue("classic");
});
