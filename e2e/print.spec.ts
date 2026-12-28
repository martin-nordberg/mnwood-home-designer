import { expect, test } from "@playwright/test";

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
