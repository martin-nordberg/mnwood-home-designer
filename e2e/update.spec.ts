import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test } from "@playwright/test";

test("a new version announces itself where it can be seen, and loads with a click [ARCH-06]", async ({
  page,
  baseURL,
}) => {
  // Passes the app through, and can make its service worker look newer. The browser fetches that
  // file by itself, out of reach of Playwright's routes.
  let version = 1;
  const server = createServer(async (req, res) => {
    const r = await fetch(new URL(req.url ?? "/", baseURL));
    const body = Buffer.from(await r.arrayBuffer());
    res.writeHead(r.status, {
      "content-type": r.headers.get("content-type") ?? "text/plain",
      "cache-control": "no-cache",
    });
    res.end(req.url === "/sw.js" ? `${body}\n// ${version}` : body);
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  try {
    await page.goto(`http://localhost:${(server.address() as AddressInfo).port}/`);
    await expect(page.getByText("Ready to work offline.")).toBeInViewport({ ratio: 1 });
    version = 2;
    await page.reload();
    const reload = page.getByRole("button", { name: "Reload to update" });
    await expect(reload).toBeInViewport({ ratio: 1 });
    const loaded = page.waitForEvent("load");
    await reload.click();
    await loaded;
    await expect(page.getByRole("button", { name: "Wall", exact: true })).toBeEnabled();
    await expect(reload).toHaveCount(0);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
