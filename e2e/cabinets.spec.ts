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
  await pane.getByRole("button", { name: "Make two" }).click();
  expect((await runs(page))[0]?.units).toHaveLength(run.units.length + 1);
  await expect(
    page.getByLabel("Design tree").getByText("Base cabinets", { exact: true }),
  ).toBeVisible();
});

test("a custom front and shape, kept for other places [FIX-13]", async ({ page }) => {
  const plan = await openPlan(page, "&demo=house");
  const pane = page.getByLabel("Properties", { exact: true });
  await page.keyboard.press("c");
  const tool = page.getByRole("combobox", { name: "Add" });
  await tool.selectOption({ label: "Tall cabinets" });
  await plan.drag([25, 27.3], [29, 27.3]);
  await pane.getByRole("button", { name: "Cabinet", exact: true }).first().click();
  await pane.getByRole("combobox", { name: "Front" }).selectOption({ label: "Doors" });
  await pane.getByRole("button", { name: "Divide into rows" }).click();
  await pane.getByRole("combobox", { name: "This part" }).selectOption({ label: "Shelves" });
  await pane.getByRole("button", { name: "Divide into columns" }).click();
  const parts = pane.getByRole("group", { name: "Parts of the front" });
  await expect(parts.getByRole("button", { name: "Shelves" })).toHaveCount(2);
  await pane.getByRole("checkbox", { name: "Sloped top" }).check();
  const right = pane.getByRole("textbox", { name: "Top at the right" });
  await right.fill("60");
  await right.press("Enter");
  await pane.getByRole("button", { name: "Save to my cabinets…" }).click();
  await page.getByRole("dialog").getByRole("textbox", { name: "Name" }).fill("Under the stairs");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  // After a reload it's still there, for any design.
  await expect(tool.locator("option", { hasText: "Under the stairs" })).toBeAttached();
  await page.reload();
  await page.waitForFunction(() => "__mnhd" in window);
  await page.keyboard.press("c");
  await tool.selectOption({ label: "Under the stairs" });
  await plan.click(28, 13);
  const run = (await runs(page))[0] as Run & { kind: string; units: { shape?: object }[] };
  expect(run.kind).toBe("tall");
  expect(run.units[0]?.shape).toMatchObject({ top: { right: 60 } });
});

test("a fireplace by its tool, and an island with seats [FIX-09]", async ({ page }) => {
  const plan = await openPlan(page, "&demo=house");
  const pane = page.getByLabel("Properties", { exact: true });
  await page.keyboard.press("v");
  await page.getByRole("combobox", { name: "Fixture" }).selectOption({ label: "Wood stove" });
  await plan.click(14, 12.5);
  await expect(pane.getByRole("heading", { name: "Wood stove" })).toBeVisible();
  const deep = pane.getByRole("textbox", { name: "Depth" });
  await deep.fill("30");
  await deep.press("Enter");
  await page.keyboard.press("c");
  await page.getByRole("combobox", { name: "Add" }).selectOption({ label: "Island" });
  await plan.click(32, 20);
  await pane.getByRole("checkbox", { name: "Seats behind it" }).check();
  const [stove, island] = (await runs(page)) as (Run & { depth: number; seats?: boolean })[];
  expect(stove?.depth).toBe(30);
  expect(island?.seats).toBe(true);
});
