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

test("every icon is there, at its stated size, so the app can be installed [ARCH-06]", async ({
  page,
}) => {
  await page.goto("/");
  const icons = await page.evaluate(async () => {
    const manifest = await (await fetch("/manifest.webmanifest")).json();
    const touch = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]')?.href;
    const list: { src: string; sizes: string }[] = [
      ...manifest.icons,
      { src: touch, sizes: "180x180" },
    ];
    return Promise.all(
      list.map(async ({ src, sizes }) => {
        const image = new Image();
        image.src = new URL(src, location.origin).href;
        await image.decode().catch(() => {});
        return { src, sizes, actual: `${image.naturalWidth}x${image.naturalHeight}` };
      }),
    );
  });
  expect(icons).toHaveLength(4);
  for (const i of icons) expect(i.actual, i.src).toBe(i.sizes);
});
