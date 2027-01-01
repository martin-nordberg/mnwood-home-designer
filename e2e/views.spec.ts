import { expect, type Page, test } from "@playwright/test";
import { openPlan } from "./plan-helpers.ts";

// The app's own objects, for reading camera and selection state. See `?e2e` in Viewports.tsx.
interface Hook {
  renderer: {
    viewState(): {
      shared: { center: number[]; unitsPerPx: number };
      plan: { center: number[]; unitsPerPx: number };
      views: {
        kind: string;
        q: number[];
        unitsPerPx: number;
        perspective: boolean;
        distance: number;
      }[];
    };
  };
  session: {
    selection: { items(): { kind: string; id?: string }[] };
    ui: { tool(): string };
    place(): { levelId?: string };
  };
}
const state = (page: Page) =>
  page.evaluate(() => {
    const w = (window as unknown as { __mnhd: Hook }).__mnhd;
    return {
      ...w.renderer.viewState(),
      selected: w.session.selection.items(),
      tool: w.session.ui.tool(),
      level: w.session.place().levelId,
    };
  });
const kinds = async (page: Page) => (await state(page)).views.map((v) => v.kind);
const canvas = (page: Page) => page.getByLabel("Views", { exact: true });
const settle = (page: Page) => page.waitForTimeout(350); // view changes are animated

/** Drag on the canvas by an offset from its middle. */
async function drag(
  page: Page,
  button: "left" | "middle" | "right",
  by: [number, number],
  keys: string[] = [],
) {
  const box = await canvas(page).boundingBox();
  if (!box) throw new Error("no canvas");
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.move(x, y);
  for (const k of keys) await page.keyboard.down(k);
  await page.mouse.down({ button });
  await page.mouse.move(x + by[0], y + by[1], { steps: 5 });
  await page.mouse.up({ button });
  for (const k of keys) await page.keyboard.up(k);
}

/** The screen point of a place in the plan, in feet. */
async function planPoint(page: Page, x: number, y: number) {
  const s = (await state(page)).plan;
  const box = await canvas(page).boundingBox();
  if (!box) throw new Error("no canvas");
  const [cx = 0, cy = 0] = s.center;
  return {
    x: box.x + box.width / 2 + (x * 12 - cx) / s.unitsPerPx,
    y: box.y + box.height / 2 - (y * 12 - cy) / s.unitsPerPx,
  };
}

test.beforeEach(async ({ page }) => {
  page.on("pageerror", (e) => {
    throw e;
  });
  await page.goto("/?demo=house&e2e");
  await page.waitForFunction(() => "__mnhd" in window);
});

test("starts with one plan, and shows two or four views [UI-08]", async ({ page }) => {
  expect(await kinds(page)).toEqual(["plan"]);
  await page.getByRole("button", { name: "Two views" }).click();
  await expect.poll(() => kinds(page)).toEqual(["plan", "iso"]);
  await page.getByRole("button", { name: "Four views" }).click();
  await expect.poll(() => kinds(page)).toEqual(["plan", "iso", "front", "right"]);
});

test("the middle button pans, zooms and orbits; the wheel zooms at the pointer [INPUT-01]", async ({
  page,
}) => {
  const a = await state(page);
  await drag(page, "middle", [100, 0]);
  const b = await state(page);
  expect(b.plan.center[0]).toBeCloseTo((a.plan.center[0] ?? 0) - 100 * a.plan.unitsPerPx, 3);
  await drag(page, "middle", [0, 100], ["Control"]);
  const c = await state(page);
  expect(c.plan.unitsPerPx).toBeLessThan(b.plan.unitsPerPx);

  const corner = await planPoint(page, 20, 14);
  await page.mouse.move(corner.x, corner.y);
  await page.mouse.wheel(0, 300);
  await expect
    .poll(async () => (await state(page)).plan.unitsPerPx)
    .toBeGreaterThan(c.plan.unitsPerPx);
  const after = await planPoint(page, 20, 14);
  expect(Math.hypot(after.x - corner.x, after.y - corner.y)).toBeLessThan(0.5);

  expect(await kinds(page)).toEqual(["plan"]);
  await drag(page, "middle", [60, -60], ["Alt"]);
  expect(await kinds(page)).toEqual(["free"]);
});

test("single keys choose views [INPUT-04]", async ({ page }) => {
  await canvas(page).hover();
  for (const [key, kind] of [
    ["f", "front"],
    ["b", "back"],
    ["l", "left"],
    ["r", "right"],
    ["i", "iso"],
  ]) {
    await page.keyboard.press(key as string);
    expect(await kinds(page)).toEqual([kind]);
  }
  await settle(page);
  await page.keyboard.press("p");
  await expect.poll(async () => (await state(page)).views[0]?.perspective).toBe(true);
  const far = (await state(page)).views[0]?.distance ?? 0;
  await page.keyboard.press("[");
  expect((await state(page)).views[0]?.distance).toBeLessThan(far);
  await page.keyboard.press("t");
  expect(await kinds(page)).toEqual(["plan"]);
});

test("clicking picks walls of the level shown, and the menu opens on them [INPUT-01]", async ({
  page,
}) => {
  const wall = await planPoint(page, 24, 6); // between the hall and the study
  await page.mouse.click(wall.x, wall.y);
  await expect
    .poll(async () => (await state(page)).selected)
    .toMatchObject([{ kind: "wall", id: "w6" }]);
  const room = await planPoint(page, 32, 6);
  await page.mouse.click(room.x, room.y);
  await expect
    .poll(async () => (await state(page)).selected)
    .toMatchObject([{ kind: "room", id: "r4" }]);
  // This wall stands only on the second floor.
  const upper = await planPoint(page, 32, 18);
  await page.mouse.click(upper.x, upper.y);
  await expect.poll(async () => (await state(page)).selected).toMatchObject([{ kind: "room" }]);
  await page.keyboard.press("PageUp");
  await expect.poll(async () => (await state(page)).level).toBe("second");
  await page.mouse.click(upper.x, upper.y, { button: "right" });
  await expect(page.getByRole("menu", { name: "Context menu" })).toBeVisible();
  expect((await state(page)).selected).toMatchObject([{ kind: "wall", id: "w8" }]);
});

test("the status bar shows the pointer in feet and inches", async ({ page }) => {
  const p = await planPoint(page, 10, 5);
  await page.mouse.move(p.x, p.y);
  await expect(page.locator(".status-coords")).toHaveText(/X (9' 1\d|10').*Y (4' 1\d|5')/);
});

test("the view cube picks views, and has a menu [VIEW-04]", async ({ page }) => {
  await page.keyboard.press("i");
  await settle(page);
  await page.getByRole("button", { name: "Front view" }).click();
  expect(await kinds(page)).toEqual(["front"]);
  await settle(page);
  await page.getByRole("button", { name: "Front view" }).click({ button: "right" });
  await page.getByRole("menu", { name: "Context menu" }).getByText("Perspective").click();
  await expect
    .poll(async () => (await state(page)).views[0])
    .toMatchObject({ kind: "iso", perspective: true });
});

test("a right drag opens the pie; a flick chooses [INPUT-03]", async ({ page }) => {
  await drag(page, "middle", [100, 0]);
  const moved = (await state(page)).plan.center[0] ?? 0;
  const box = await canvas(page).boundingBox();
  if (!box) throw new Error("no canvas");
  const [x, y] = [box.x + 300, box.y + 300];
  await page.mouse.move(x, y);
  await page.mouse.down({ button: "right" });
  await page.mouse.move(x, y + 60, { steps: 4 }); // down: zoom to fit
  const pie = page.getByRole("menu", { name: "Pie menu" });
  await expect(pie.getByText("Zoom to fit")).toHaveAttribute("aria-current", "true");
  await page.mouse.up({ button: "right" });
  await expect(pie).toHaveCount(0);
  await expect(page.getByRole("menu", { name: "Context menu" })).toHaveCount(0);
  expect((await state(page)).plan.center[0]).not.toBeCloseTo(moved, 1);
});

/** Pen events, which Playwright's mouse can't send. */
async function pen(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  return (
    type: "mouseMoved" | "mousePressed" | "mouseReleased",
    x: number,
    y: number,
    more: {
      button?: "none" | "left" | "middle";
      buttons?: number;
      modifiers?: number;
      force?: number;
    } = {},
  ) =>
    cdp.send("Input.dispatchMouseEvent", {
      type,
      x,
      y,
      button: "none",
      clickCount: type === "mouseMoved" ? 0 : 1,
      pointerType: "pen",
      ...more,
    });
}

test("a pen tip that trembles still clicks, and held still it does nothing [INPUT-02]", async ({
  page,
}) => {
  const send = await pen(page);
  const { x, y } = await planPoint(page, 24, 6);
  const left = { button: "left", buttons: 1, force: 0.5 } as const;
  await send("mouseMoved", x, y);
  await send("mousePressed", x, y, left);
  await send("mouseMoved", x + 2, y + 2, left);
  await send("mouseReleased", x + 2, y + 2, { button: "left" });
  await expect.poll(async () => (await state(page)).selected).toMatchObject([{ id: "w6" }]);
  const menu = page.getByRole("menu", { name: "Context menu" });
  const cube = await page.locator(".view-cube").boundingBox();
  if (!cube) throw new Error("no cube");
  for (const [px, py] of [
    [x, y],
    [cube.x + 5, cube.y + 5],
  ] as const) {
    await send("mouseMoved", px, py);
    await send("mousePressed", px, py, left);
    await page.waitForTimeout(800);
    // What Windows adds to a held pen.
    await page.evaluate(
      ([cx, cy]) =>
        document.elementFromPoint(cx, cy)?.dispatchEvent(
          new PointerEvent("contextmenu", {
            pointerType: "pen",
            clientX: cx,
            clientY: cy,
            bubbles: true,
            cancelable: true,
          }),
        ),
      [px, py] as const,
    );
    await send("mouseReleased", px, py, { button: "left" });
    await expect(menu).toHaveCount(0);
  }
  // A right click still opens it.
  await page.mouse.click(x, y, { button: "right" });
  await expect(menu).toBeVisible();
});

test("light pen pressure makes zooming finer, once turned on [INPUT-03]", async ({ page }) => {
  const send = await pen(page);
  const box = await canvas(page).boundingBox();
  if (!box) throw new Error("no canvas");
  const [x, y] = [box.x + 200, box.y + 200];
  const zoom = async () => {
    const before = (await state(page)).plan.unitsPerPx;
    const held = { button: "middle", buttons: 4, modifiers: 2, force: 0.1 } as const;
    await send("mouseMoved", x, y);
    await send("mousePressed", x, y, held);
    for (let i = 1; i <= 5; i++) await send("mouseMoved", x, y + i * 10, held);
    await send("mouseReleased", x, y + 50, { button: "middle", modifiers: 2 });
    return Math.log(before / (await state(page)).plan.unitsPerPx);
  };
  const plain = await zoom();
  await page.getByRole("menuitem", { name: "Edit", exact: true }).click();
  await page.getByText("Preferences…").click();
  await page.getByLabel("Pen pressure for fine drags").check();
  await page.getByRole("button", { name: "Done" }).click();
  const fine = await zoom();
  expect(plain).toBeGreaterThan(0);
  expect(fine / plain).toBeCloseTo(0.25, 1);
});

test("the shaded look, with the sun by month and time [VIEW-07, VIEW-08, VIEW-10]", async ({
  page,
}) => {
  await openPlan(page, "&demo=house");
  await page.getByRole("button", { name: "Shaded" }).click();
  await page.getByRole("menuitem", { name: "View", exact: true }).click();
  await page.getByRole("menuitem", { name: "From the street" }).click();
  const [view] = (await state(page)).views;
  expect(view).toMatchObject({ kind: "free", perspective: true });
  const bar = page.getByRole("group", { name: "Sun" });
  await expect(bar.getByText("2:30 pm")).toBeVisible();
  const sky = () =>
    page.evaluate(() => {
      const c = document.querySelector(".viewport-canvas") as HTMLCanvasElement;
      const small = document.createElement("canvas");
      small.width = small.height = 8;
      const g = small.getContext("2d") as CanvasRenderingContext2D;
      g.drawImage(c, 0, 0, 8, 8);
      // The sky, at the top.
      return (g.getImageData(4, 0, 1, 1).data[2] as number) ?? 0;
    });
  await expect.poll(sky).toBeGreaterThan(150);
  await bar.getByRole("slider").fill("22");
  await expect(bar.getByText("Sun is down")).toBeVisible();
  await expect.poll(sky).toBeLessThan(90);
  await page.getByRole("button", { name: "Shaded" }).click();
  await expect(bar).toHaveCount(0);
});

test("the sketch look is on paper [VIEW-08]", async ({ page }) => {
  await openPlan(page, "&demo=house");
  const look = (name: string) =>
    page
      .getByRole("menuitemcheckbox", { name, exact: true })
      .or(page.getByRole("menuitemradio", { name, exact: true }));
  const menu = () => page.getByRole("menuitem", { name: "View", exact: true }).click();
  await page.keyboard.press("i");
  await menu();
  await look("Sketch").click();
  const corner = () =>
    page.evaluate(() => {
      const c = document.querySelector(".viewport-canvas") as HTMLCanvasElement;
      const small = document.createElement("canvas");
      small.width = small.height = 20;
      const g = small.getContext("2d") as CanvasRenderingContext2D;
      g.drawImage(c, 0, 0, 20, 20);
      return [...g.getImageData(0, 0, 1, 1).data.slice(0, 3)];
    });
  const near = ([r = 0, g = 0, b = 0]: number[]) =>
    Math.abs(r - 245) + Math.abs(g - 240) + Math.abs(b - 228);
  await expect.poll(async () => near(await corner())).toBeLessThan(12);
  await menu();
  await look("Clean").click();
  await expect.poll(async () => near(await corner())).toBeGreaterThan(100);
});
