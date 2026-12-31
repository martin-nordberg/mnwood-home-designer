import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { openPlan } from "./plan-helpers.ts";

test("rooms and colors, saved and printed [OUT-03]", async ({ page }) => {
  await page.addInitScript(() => {
    // Downloads instead of the system's dialog, which a test can't answer.
    Reflect.deleteProperty(window, "showSaveFilePicker");
    window.print = () => {
      document.title = `printed ${document.querySelectorAll("#print-root .list-page").length}`;
    };
  });
  await openPlan(page, "&demo=house");
  const open = async () => {
    await page.getByText("File", { exact: true }).click();
    await page.getByRole("menuitem", { name: "Rooms and colors…" }).click();
  };
  await open();
  const row = page.getByRole("dialog").getByRole("row", { name: /Kitchen/ });
  await expect(row).toContainText("241");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Save as CSV" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("Sample house rooms.csv");
  expect(await readFile(await file.path(), "utf8")).toContain("House,First floor,Kitchen,");
  await open();
  await page.getByRole("button", { name: "Print…" }).click();
  await expect(page).toHaveTitle(/^printed [1-9]/);
});
