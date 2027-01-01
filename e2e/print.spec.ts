import { expect, type Page, test } from "@playwright/test";
import { openPlan } from "./plan-helpers.ts";

/** The page sizes in a PDF, in inches. */
const pageSizes = (pdf: Buffer) =>
  [...pdf.toString("latin1").matchAll(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)\s*\]/g)].map((m) =>
    [m[1], m[2]].map((v) => Math.round((Number(v) / 72) * 100) / 100),
  );

test("pages print on paper of their own size [OUT-06]", async ({ page }) => {
  await page.goto("/?trial=print");
  // Chrome makes PDFs from what the page shows when it prints, so only the dialog is left out.
  await page.evaluate(() => {
    window.print = () => {};
  });
  await page.getByRole("button", { name: "Print all four sizes" }).click();
  const all = pageSizes(await page.pdf({ preferCSSPageSize: true }));
  expect(all).toEqual([
    [11, 8.5],
    [17, 11],
    [24, 18],
    [36, 24],
  ]);
  await page.locator("#paper").selectOption("arch-d");
  await page.getByRole("button", { name: "Print this page" }).click();
  expect(pageSizes(await page.pdf({ preferCSSPageSize: true }))).toEqual([[36, 24]]);
});

/** Pictures are saved in the browser's private folder instead of asking where. */
const savesPrivately = () => {
  const w = window as unknown as Record<string, unknown>;
  w.showSaveFilePicker = async (o: { suggestedName: string }) => {
    w.__saved = o.suggestedName;
    return (await navigator.storage.getDirectory()).getFileHandle("out.png", { create: true });
  };
  w.print = () => {};
};
/** Size, how many of 100 × 100 samples aren't white, and the file's name. */
const picture = (page: Page) =>
  page.evaluate(async () => {
    const dir = await navigator.storage.getDirectory();
    const file = await (await dir.getFileHandle("out.png")).getFile();
    const image = await createImageBitmap(file);
    const canvas = new OffscreenCanvas(100, 100);
    const ctx = canvas.getContext("2d") as OffscreenCanvasRenderingContext2D;
    ctx.drawImage(image, 0, 0, 100, 100);
    const { data } = ctx.getImageData(0, 0, 100, 100);
    let ink = 0;
    for (let i = 0; i < data.length; i += 4)
      if ((data[i] as number) + (data[i + 1] as number) + (data[i + 2] as number) < 720) ink++;
    const name = (window as unknown as { __saved: string }).__saved;
    return { size: [image.width, image.height], ink, name };
  });

test("plans print to scale, one level on each page [OUT-01, OUT-06]", async ({ page }) => {
  await page.addInitScript(savesPrivately);
  await openPlan(page, "&demo=house");
  await page.keyboard.press("Control+p");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("checkbox", { name: "House, first floor" })).toBeChecked();
  await expect(dialog.getByRole("status")).toContainText("Page 1 of 2");
  await dialog.getByLabel("Paper").selectOption("tabloid");
  await expect(dialog.getByRole("status")).toContainText(`1/4" = 1'`);
  await dialog.getByLabel("Scale").selectOption("0.5");
  await expect(dialog.getByRole("status")).toContainText(`The largest that fits is 1/4" = 1'`);
  await dialog.getByLabel("Scale").selectOption("0.25");
  await dialog.getByRole("button", { name: "Print…" }).click();
  // On paper the outside width, 40 ft 7 in, is 10.15 in at this scale.
  const wide = await page.evaluate(() => {
    const root = document.getElementById("print-root") as HTMLElement;
    root.style.display = "block";
    const box = root.querySelector('[data-layer="walls"]')?.getBoundingClientRect();
    root.style.display = "";
    return (box?.width ?? 0) / 96;
  });
  expect(wide).toBeGreaterThan(10.1);
  expect(wide).toBeLessThan(10.2);
  expect(pageSizes(await page.pdf({ preferCSSPageSize: true }))).toEqual([
    [17, 11],
    [17, 11],
  ]);
});

test("plans and views are saved as PNG [OUT-01, OUT-02]", async ({ page }) => {
  await page.addInitScript(savesPrivately);
  await openPlan(page, "&demo=house");
  const saved = (name: string) =>
    expect
      .poll(async () => page.evaluate(() => (window as unknown as { __saved?: string }).__saved))
      .toBe(name);
  await page.keyboard.press("Control+p");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("checkbox", { name: "House, second floor" }).uncheck();
  await dialog.getByLabel("PNG detail").selectOption("150");
  await dialog.getByRole("button", { name: "Save as PNG…" }).click();
  await saved("Sample house - House, first floor.png");
  await expect
    .poll(async () => (await picture(page).catch(() => undefined))?.size)
    .toEqual([1650, 1275]);
  const plan = await picture(page);
  expect(plan.ink).toBeGreaterThan(200);
  expect(plan.ink).toBeLessThan(4000);
  // The line above the title is as wide as on paper, 1/96 in: about 1.6 dots of 150 to the inch.
  const line = await page.evaluate(async () => {
    const dir = await navigator.storage.getDirectory();
    const image = await createImageBitmap(await (await dir.getFileHandle("out.png")).getFile());
    const canvas = new OffscreenCanvas(image.width, image.height);
    const ctx = canvas.getContext("2d") as OffscreenCanvasRenderingContext2D;
    ctx.drawImage(image, 0, 0);
    const { data } = ctx.getImageData(100, Math.round(7.2 * 150), 1, 40);
    let dark = 0;
    for (let i = 0; i < data.length; i += 4) dark += (255 - (data[i] as number)) / (255 - 0x22);
    return dark;
  });
  expect(line).toBeGreaterThan(1.3);
  expect(line).toBeLessThan(1.9);
  // The 3-D view, on white.
  await page.keyboard.press("i");
  await page.waitForTimeout(500);
  await page.getByRole("menuitem", { name: "File" }).click();
  await page.getByRole("menuitem", { name: "Save view as PNG…" }).click();
  await saved("Sample house - Iso.png");
  // Until it's all there, it can't be read.
  await expect
    .poll(async () => (await picture(page).catch(() => undefined))?.size[0] ?? 0)
    .toBeGreaterThanOrEqual(2399);
  const iso = await picture(page);
  expect(iso.ink).toBeGreaterThan(800);
  // White stays around the lawn.
  expect(iso.ink).toBeLessThan(12_000);
});

test("an elevation prints as lines, with its floors [OUT-01]", async ({ page }) => {
  await openPlan(page, "&demo=house");
  await page.keyboard.press("Control+p");
  await page.getByRole("checkbox", { name: "House, first floor" }).uncheck();
  await page.getByRole("checkbox", { name: "House, second floor" }).uncheck();
  await page.getByRole("checkbox", { name: "House, front elevation" }).check();
  const drawing = page.getByRole("img", { name: "Sample house, House, front elevation" });
  await expect(drawing).toContainText("Second floor, +9'");
  await expect(page.locator(".print-wait")).toHaveCount(0);
  // Nothing indoors: the lines are few, but the windows are among them.
  const parts = await drawing
    .locator("path")
    .evaluateAll((all) =>
      Math.max(...all.map((p) => (p.getAttribute("d") ?? "").split("M").length)),
    );
  expect(parts).toBeGreaterThan(80);
  expect(parts).toBeLessThan(400);
});

test("everything on one presentation page [OUT-05]", async ({ page }) => {
  await page.addInitScript(savesPrivately);
  await openPlan(page, "&demo=house");
  await page.keyboard.press("Control+p");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Drawings on a page").selectOption("one");
  await dialog.getByLabel("Paper").selectOption("tabloid");
  const sheet = dialog.getByRole("img", { name: "Sample house, presentation page" });
  await expect(sheet.getByText("front elevation")).toBeVisible();
  await expect(sheet.getByText("Second floor", { exact: true }).first()).toBeVisible();
  await expect(sheet.locator("image")).toHaveAttribute("href", /^data:image/, { timeout: 15_000 });
  await dialog.getByRole("button", { name: "Print…" }).click();
  await expect(page.locator("#print-root .presentation")).toHaveCount(1);
  const [size] = pageSizes(await page.pdf({ preferCSSPageSize: true }));
  // The page turns to suit the drawings.
  expect(size?.toSorted((a, b) => a - b)).toEqual([11, 17]);
});
