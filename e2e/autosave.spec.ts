// Copied from Emmenwood Designer, e2e/autosave.spec.ts at 9e81b76, and changed.
import { type BrowserContext, expect, type Page, test } from "@playwright/test";

type Saver = { __autosave: { id: string; now(): Promise<void> } };

const autosaves = (page: Page) =>
  page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle("autosave", { create: true });
    const names: string[] = [];
    for await (const n of (dir as unknown as { keys(): AsyncIterable<string> }).keys())
      names.push(n);
    return names;
  });
const open = async (context: BrowserContext, query = "") => {
  const page = await context.newPage();
  await page.goto(`/?e2e${query}`);
  await page.waitForFunction(() => "__autosave" in window);
  return page;
};
/** A window with an unsaved change, autosaved. */
async function changed(context: BrowserContext) {
  const page = await open(context, "&demo=house");
  await page.getByRole("button", { name: "Garage", exact: true }).first().click();
  await page.keyboard.press("Delete");
  await page.evaluate(() => (window as unknown as Saver).__autosave.now());
  return page;
}
const offer = (page: Page) => page.getByRole("dialog", { name: "Recover unsaved work?" });

test("unsaved work from a window that crashed can be recovered [NFR-03]", async ({ context }) => {
  const page = await changed(context);
  expect(await autosaves(page)).toHaveLength(1);
  // While that window is alive, others leave its autosave alone.
  const second = await open(context);
  await second.waitForTimeout(300);
  await expect(offer(second)).toHaveCount(0);
  await second.close();
  await page.close(); // without the browser's question, as in a crash

  const fresh = await open(context);
  await expect(offer(fresh)).toContainText("Sample house · 1 building, 16 walls");
  await offer(fresh).getByRole("button", { name: "Recover" }).click();
  await expect(fresh).toHaveTitle("• Sample house — Emmenwood Home Designer");
  // It's now this window's own unsaved work.
  const mine = await fresh.evaluate(() => (window as unknown as Saver).__autosave.id);
  await expect.poll(() => autosaves(fresh)).toEqual([`${mine}.json`]);

  // Saving makes the autosave unnecessary.
  await fresh.evaluate(() => {
    (window as unknown as Record<string, unknown>).showSaveFilePicker = async () =>
      (await navigator.storage.getDirectory()).getFileHandle("recovered.mnhd", { create: true });
  });
  await fresh.keyboard.press("Control+Shift+S");
  await expect(fresh).toHaveTitle("recovered — Emmenwood Home Designer");
  await expect.poll(() => autosaves(fresh)).toEqual([]);
});

test("recovery can wait, or be declined [NFR-03]", async ({ context }) => {
  await (await changed(context)).close();
  const a = await open(context);
  await offer(a).getByRole("button", { name: "Not now" }).click();
  expect(await autosaves(a)).toHaveLength(1);
  await a.close();
  const b = await open(context);
  await offer(b).getByRole("button", { name: "Discard" }).click();
  await expect.poll(() => autosaves(b)).toEqual([]);
});
