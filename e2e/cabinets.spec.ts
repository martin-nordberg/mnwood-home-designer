import { expect, type Page, test } from "@playwright/test";
import { openPlan } from "./plan-helpers.ts";

interface Unit {
  width: number;
  content: { kind: string; type?: string; front?: { parts: unknown[] } };
}
interface Run {
  width: number;
  units: Unit[];
}
const runs = (page: Page) =>
  page.evaluate(() => {
    // biome-ignore lint/suspicious/noExplicitAny: test hook
    const { session } = (window as any).__mnhd;
    const [v] = Object.values(session.store.current().variants) as { buildings: object }[];
    const [b] = Object.values(v?.buildings ?? {}) as { levels: { first: { items: object } } }[];
    return Object.values(b?.levels.first.items ?? {}) as Run[];
  });

test("a run of cabinets, a range in it, and one with another front [FIX-01, FIX-02, FIX-12]", async ({
  page,
}) => {
  const plan = await openPlan(page, "&demo=house");
  const pane = page.getByLabel("Properties", { exact: true });
  await page.keyboard.press("c");
  // Along the kitchen's north wall.
  await plan.drag([25, 27.3], [35, 27.3]);
  expect(await runs(page)).toHaveLength(1);
  await page.getByRole("combobox", { name: "Add" }).selectOption({ label: "Range" });
  await plan.click(30, 26.5);
  const run = (await runs(page))[0] as Run;
  expect(run.units.some((u) => u.content.type === "range")).toBe(true);
  const width = run.units.reduce((s, u) => s + u.width, 0);
  expect(width).toBeCloseTo(run.width);
  // From the front, in the properties.
  await expect(pane.getByRole("button", { name: "Range" })).toBeVisible();
  await pane.getByRole("button", { name: "Cabinet" }).first().click();
  await pane.getByRole("combobox", { name: "Front" }).selectOption({ label: "Three drawers" });
  expect((await runs(page))[0]?.units[0]?.content.front?.parts).toHaveLength(3);
  await pane.getByRole("button", { name: "Divide" }).click();
  expect((await runs(page))[0]?.units).toHaveLength(run.units.length + 1);
  await expect(
    page.getByLabel("Design tree").getByText("Base cabinets", { exact: true }),
  ).toBeVisible();
});
