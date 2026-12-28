// Copied from Emmenwood Designer, e2e/pwa.spec.ts at 9e81b76, and changed.
import { expect, test } from "@playwright/test";

test("starts offline once it has loaded [ARCH-06]", async ({ page, context }) => {
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);
  await page.reload();
  await expect(page).toHaveTitle(/Emmenwood Home Designer/);
  await expect(page.locator("#root")).not.toBeEmpty();
});

test("the manifest opens .mnhd files [FILE-04]", async ({ request }) => {
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(JSON.stringify(manifest.file_handlers)).toContain(".mnhd");
  expect(manifest.launch_handler.client_mode).toBe("navigate-new");
});
