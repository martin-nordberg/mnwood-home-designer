// Copied from Emmenwood Designer, e2e/files.spec.ts at 9e81b76, and changed.
import { expect, type Page, test } from "@playwright/test";

/** Stands in for the computer's file dialogs: files live in the browser's private storage. */
async function stubPickers(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    const dir = () => navigator.storage.getDirectory();
    w.showOpenFilePicker = async () => [await (await dir()).getFileHandle(w.__pick as string)];
    w.showSaveFilePicker = async (o: { suggestedName: string }) =>
      (await dir()).getFileHandle((w.__saveAs as string) ?? o.suggestedName, { create: true });
  });
}
const choose = (page: Page, what: "__pick" | "__saveAs", name: string) =>
  page.evaluate(
    ([k, n]) => {
      (window as unknown as Record<string, string>)[k as string] = n as string;
    },
    [what, name],
  );
const read = (page: Page, name: string) =>
  page.evaluate(async (n) => {
    const dir = await navigator.storage.getDirectory();
    return (await (await dir.getFileHandle(n)).getFile()).text();
  }, name);
const write = (page: Page, name: string, text: string) =>
  page.evaluate(
    async ([n, s]) => {
      const dir = await navigator.storage.getDirectory();
      const w = await (await dir.getFileHandle(n as string, { create: true })).createWritable();
      await w.write(s as string);
      await w.close();
    },
    [name, text],
  );

const start = async (page: Page, query: string) => {
  await stubPickers(page);
  await page.goto(`/?e2e${query}`);
  await page.waitForFunction(() => "__mnhd" in window);
};
const sample = (page: Page) => start(page, "&demo=house");
const garage = (page: Page) => page.getByRole("button", { name: "Garage", exact: true }).first();
const deleteGarage = async (page: Page) => {
  await garage(page).click();
  await page.keyboard.press("Delete");
};
const saveAs = async (page: Page, name: string) => {
  await choose(page, "__saveAs", name);
  await page.keyboard.press("Control+Shift+S");
  await expect(page.locator(".doc-file")).toHaveText(` — ${name}`);
};

test("Save As, Save and Open keep the design, and the title marks changes [FILE-01]", async ({
  page,
}) => {
  await sample(page);
  await expect(page).toHaveTitle("Sample house — Emmenwood Home Designer");
  await saveAs(page, "lake.mnhd");
  await expect(page).toHaveTitle("lake — Emmenwood Home Designer");
  const first = JSON.parse(await read(page, "lake.mnhd"));
  expect(first).toMatchObject({ format: "mnhd", formatVersion: 5 });
  expect(first.design.meta.title).toBe("Sample house");

  await deleteGarage(page);
  await expect(page).toHaveTitle("• lake — Emmenwood Home Designer");
  // The first button of the toolbar does the same as Ctrl+S.
  const save = page.getByRole("toolbar", { name: "Tools" }).getByRole("button").first();
  await expect(save).toHaveAccessibleName("Save");
  await save.click();
  await expect(page).toHaveTitle("lake — Emmenwood Home Designer");

  // An empty, untouched window opens it in place.
  await page.goto("/?e2e");
  await page.waitForFunction(() => "__mnhd" in window);
  await choose(page, "__pick", "lake.mnhd");
  await page.keyboard.press("Control+o");
  await expect(page).toHaveTitle("lake — Emmenwood Home Designer");
  await expect(page.getByRole("button", { name: "Kitchen" })).toBeVisible();
  await expect(garage(page)).toHaveCount(0);
});

test("a bad file changes nothing and says why [FILE-02]", async ({ page }) => {
  await start(page, "");
  const file = { format: "mnhd", formatVersion: 1, appVersion: "0.1.0", design: { meta: 3 } };
  await write(page, "junk.mnhd", "{ this is not json");
  await write(page, "future.mnhd", JSON.stringify({ ...file, formatVersion: 999 }));
  await write(page, "broken.mnhd", JSON.stringify(file));
  for (const [name, text] of [
    ["junk.mnhd", "not valid JSON"],
    ["future.mnhd", "newer version"],
    ["broken.mnhd", "damaged or incomplete"],
  ] as const) {
    await choose(page, "__pick", name);
    await page.keyboard.press("Control+o");
    const dialog = page.getByRole("dialog", { name: `Couldn't open ${name}` });
    await expect(dialog).toContainText(text);
    await dialog.getByRole("button", { name: "OK" }).click();
    await expect(page).toHaveTitle("Untitled — Emmenwood Home Designer");
  }
});

test("saving over a file changed elsewhere asks first [FILE-01]", async ({ page }) => {
  await sample(page);
  await saveAs(page, "shared.mnhd");
  await page.waitForTimeout(30); // so the file's time differs
  await write(page, "shared.mnhd", "edited elsewhere");
  await page.keyboard.press("Control+s");
  const dialog = page.getByRole("dialog", { name: "The file changed on disk" });
  await dialog.getByRole("button", { name: "Cancel" }).click();
  expect(await read(page, "shared.mnhd")).toBe("edited elsewhere");
  await page.keyboard.press("Control+s");
  await dialog.getByRole("button", { name: "Replace it" }).click();
  // For a moment while it's replaced, there's no such file.
  await expect.poll(() => read(page, "shared.mnhd").catch(() => "")).toContain("Sample house");
});

test("leaving with unsaved changes asks [FILE-01]", async ({ page }) => {
  await sample(page);
  await deleteGarage(page);
  await expect(page).toHaveTitle(/^•/);
  let asked = "";
  page.on("dialog", async (d) => {
    asked = d.type();
    await d.dismiss();
  });
  await page.close({ runBeforeUnload: true });
  await expect.poll(() => asked).toBe("beforeunload");
});

test("a window in use opens files in a new window [FILE-03]", async ({ page, context }) => {
  await sample(page);
  await saveAs(page, "other.mnhd");
  await choose(page, "__pick", "other.mnhd");
  const [popup] = await Promise.all([
    context.waitForEvent("page"),
    page.keyboard.press("Control+o"),
  ]);
  await expect(popup).toHaveTitle("other — Emmenwood Home Designer");
  await expect(garage(popup)).toBeVisible();
  // The one-time token is gone from the address, so reloading doesn't open it again.
  expect(new URL(popup.url()).searchParams.has("handoff")).toBe(false);
});

test("a file opened from the computer loads into its own window [FILE-04]", async ({ page }) => {
  await sample(page);
  await saveAs(page, "double-click.mnhd");
  // Chrome hands launched files to whatever registers for them. Stand in for it.
  await page.addInitScript(() => {
    Object.defineProperty(window, "launchQueue", {
      value: {
        setConsumer: async (take: (p: { files: FileSystemHandle[] }) => void) => {
          const dir = await navigator.storage.getDirectory();
          take({ files: [await dir.getFileHandle("double-click.mnhd")] });
        },
      },
    });
  });
  await page.goto("/?e2e");
  await expect(page).toHaveTitle("double-click — Emmenwood Home Designer");
});

test("recent files: newest first, without repeats [FILE-03]", async ({ page }) => {
  await sample(page);
  for (const name of ["a.mnhd", "b.mnhd", "a.mnhd"]) await saveAs(page, name);
  const open = () => page.getByRole("menuitem", { name: "File", exact: true }).click();
  const items = page.locator(".recent-item .menu-label");
  // The list is written after the save itself: leave the page only once it's there.
  await open();
  await expect(items).toHaveText(["a.mnhd", "b.mnhd"]);
  await page.goto("/?e2e");
  await open();
  await expect(items).toHaveText(["a.mnhd", "b.mnhd"]);
  await page.locator(".recent-item", { hasText: "b.mnhd" }).click();
  await expect(page).toHaveTitle("b — Emmenwood Home Designer");
  await open();
  await expect(items).toHaveText(["b.mnhd", "a.mnhd"]);
  await page.getByRole("menuitem", { name: "Clear recent files" }).click();
  await open();
  await expect(items).toHaveCount(0);
});

test("the starter house opens here, or beside what's drawn, and offline too [FILE-06]", async ({
  page,
  context,
}) => {
  const starter = async (p: Page) => {
    await p.getByRole("menuitem", { name: "File", exact: true }).click();
    await p.getByRole("menuitem", { name: "New from the starter house" }).click();
  };
  const title = (p: Page) => expect(p).toHaveTitle(/^Starter house/);
  await start(page, "");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}));
  await page.reload();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await context.setOffline(true);
  await starter(page);
  await title(page);
  await expect(page.getByText("Main bedroom").first()).toBeVisible();
  const [other] = await Promise.all([context.waitForEvent("page"), starter(page)]);
  await title(other);
  expect(new URL(other.url()).searchParams.has("template")).toBe(false);
});
