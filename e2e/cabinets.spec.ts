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
/** Of the kitchen, in the north-east, by its insides. */
const CORNER = [39.7, 27.7] as const;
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

test("a kitchen wall from inside: moving, turning and printing [VIEW-03, VIEW-11]", async ({
  page,
}) => {
  const plan = await openPlan(page, "&demo=house");
  await page.keyboard.press("c");
  await page.getByRole("combobox", { name: "Add" }).selectOption({ label: "Wall cabinets" });
  await plan.drag([25, 27.3], [29, 27.3]);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Shift+W");
  const bar = page.getByRole("group", { name: "Wall", exact: true });
  await expect(bar).toContainText("Kitchen, back wall");
  type Placed = Run & { x: number; y: number; z: number; height: number };
  const run = async () => (await runs(page))[0] as Placed;
  const before = await run();
  /** Over the middle of the cabinets, on the page. */
  const spot = async () => {
    const at = await page.evaluate(
      ([x, y, z]) => {
        type Vec = { clone(): Vec; set(x: number, y: number, z: number): Vec };
        type Hook = {
          renderer: {
            bounds(): { min: Vec };
            getViewports(): unknown[];
            toScreen(vp: unknown, p: Vec): { x: number; y: number };
          };
        };
        const { renderer: r } = (window as unknown as { __mnhd: Hook }).__mnhd;
        const p = r.bounds().min.clone().set(x, y, z);
        return r.toScreen(r.getViewports()[0], p);
      },
      [before.x + 6, before.y - 6, before.z + before.height / 2] as const,
    );
    const box = await page.getByLabel("Views", { exact: true }).boundingBox();
    return [(box?.x ?? 0) + at.x, (box?.y ?? 0) + at.y] as const;
  };
  await page.waitForTimeout(600);
  const [x, y] = await spot();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 2, y - 40, { steps: 5 });
  await expect(page.locator(".facade .tool-label").first()).toBeVisible();
  await page.mouse.up();
  const after = await run();
  expect(after.z).toBeGreaterThan(before.z);
  expect(after.x).toBe(before.x);
  await page.keyboard.press("Control+z");
  expect((await run()).z).toBe(before.z);

  await page.keyboard.press("Control+p");
  const sheet = page.getByRole("checkbox", { name: "House, kitchen, back wall" });
  await expect(sheet).toBeChecked();
  for (const name of ["House, first floor", "House, second floor"])
    await page.getByRole("checkbox", { name }).uncheck();
  const drawing = page.getByRole("img", { name: "Sample house, House, kitchen, back wall" });
  await expect(drawing.getByText("8'", { exact: true })).toBeVisible();
  await expect(drawing.locator("path").first()).toBeAttached();
  await page.getByRole("button", { name: "Cancel" }).click();
  await bar.getByRole("button", { name: "Turn right" }).click();
  await expect(bar).toContainText("Kitchen, right wall");
});

test("a lazy Susan goes into a corner where two runs already meet [FIX-13]", async ({ page }) => {
  const plan = await openPlan(page, "&demo=house");
  const pane = page.getByLabel("Properties", { exact: true });
  const corners = async () =>
    (await runs(page)).flatMap((r) =>
      (r.units as (Unit & { shape?: { corner?: { susan?: true } } })[]).flatMap(
        (u) => u.shape?.corner ?? [],
      ),
    );
  await page.keyboard.press("c");
  const tool = page.getByRole("combobox", { name: "Add" });
  await plan.drag([CORNER[0] - 9, CORNER[1] - 0.4], [CORNER[0] - 0.2, CORNER[1] - 0.4]);
  await plan.drag([CORNER[0] - 0.4, CORNER[1] - 2.2], [CORNER[0] - 0.4, CORNER[1] - 8]);
  expect(await runs(page)).toHaveLength(2);
  // By the button on the space in the corner.
  await page.keyboard.press("Escape");
  await plan.click(CORNER[0] - 5, CORNER[1] - 0.8);
  await pane.getByRole("button", { name: "Corner", exact: true }).click();
  await pane.getByRole("button", { name: "Lazy Susan at the right" }).click();
  expect(await corners()).toMatchObject([{ susan: true }]);
  await pane.getByRole("button", { name: "Lazy Susan", exact: true }).click();
  await pane
    .getByRole("combobox", { name: "Around the corner" })
    .selectOption({ label: "Front straight across" });
  expect((await corners())[0]).not.toHaveProperty("susan");
  // And by the tool.
  await page.keyboard.press("c");
  await tool.selectOption({ label: "Lazy Susan" });
  await plan.click(CORNER[0] - 1, CORNER[1] - 1);
  expect(await corners()).toMatchObject([{ susan: true }]);
  expect(await runs(page)).toHaveLength(2);
});
