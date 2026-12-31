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
