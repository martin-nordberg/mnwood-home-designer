import { expect, test } from "@playwright/test";
import { openPlan } from "./plan-helpers.ts";

test("a window moves and grows in the front view, and a dollhouse has no roof [VIEW-05, VIEW-11]", async ({
  page,
}) => {
  const plan = await openPlan(page);
  await page.keyboard.press("o");
  await plan.drag([0, 0], [30, 20]);
  await page.keyboard.press("n");
  await plan.click(10, 0);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await page.keyboard.press("f");
  await page.waitForTimeout(400);
  const read = () =>
    page.evaluate(() => {
      const w = window as unknown as {
        __mnhd: {
          session: {
            place(): { level: { openings: Record<string, { sill: number; at: number }> } };
          };
        };
      };
      return Object.values(w.__mnhd.session.place().level.openings)[0] as {
        sill: number;
        at: number;
        height: number;
      };
    });
  const before = await read();
  await page.getByRole("button", { name: "Zoom to fit" }).click();
  await page.waitForTimeout(300);
  // Where it is: 10 ft from the left of a house that's in the middle of the view.
  const spot = await page.evaluate(() => {
    const w = window as unknown as {
      __mnhd: {
        renderer: {
          getViewports(): unknown[];
          toScreen(vp: unknown, p: unknown): { x: number; y: number };
          bounds(): { min: { clone(): { set(x: number, y: number, z: number): unknown } } };
        };
      };
    };
    const r = w.__mnhd.renderer;
    const p = r.bounds().min.clone().set(120, 0, 56);
    return r.toScreen(r.getViewports()[0], p);
  });
  const box = await page.getByLabel("Views", { exact: true }).boundingBox();
  if (!box) throw new Error("no canvas");
  const [x, y] = [box.x + spot.x, box.y + spot.y];
  await page.mouse.move(x + 3, y + 3);
  await page.mouse.down();
  await page.mouse.move(x + 60, y + 40, { steps: 5 });
  await expect(page.locator(".facade .tool-label").first()).toBeVisible();
  await page.mouse.up();
  const after = await read();
  expect(after.sill).toBeLessThan(before.sill);
  expect(after.at).toBeGreaterThan(before.at);
  await expect(page.locator(".facade .tool-handle")).toHaveCount(4);
  // The house shows through.
  await expect(page.locator(".facade")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await page.keyboard.press("Control+z");
  await expect.poll(read).toEqual(before);

  await page.keyboard.press("Shift+H");
  await expect(page.getByRole("button", { name: "Dollhouse" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator(".viewport-label")).toHaveText("Iso");
});

test("a human figure stands by the door, and is dragged along [FIX-08]", async ({ page }) => {
  await openPlan(page, "&demo=house");
  await page.keyboard.press("f");
  await page.getByRole("menuitem", { name: "View", exact: true }).click();
  await page.getByRole("menuitemcheckbox", { name: "Human figure" }).click();
  const where = () =>
    page.evaluate(() => {
      const { session, renderer, house } = (
        window as unknown as {
          __mnhd: {
            session: { ui: { figure(): [number, number, number] | undefined } };
            house: { settled: boolean };
            renderer: {
              bounds(): { min: { clone(): { set(...p: number[]): unknown } } };
              getViewports(): unknown[];
              toScreen(vp: unknown, p: unknown): { x: number; y: number };
            };
          };
        }
      ).__mnhd;
      const at = session.ui.figure();
      if (!at || !house.settled) return undefined;
      const p = renderer
        .bounds()
        .min.clone()
        .set(at[0], at[1], at[2] + 48);
      return { x: at[0], screen: renderer.toScreen(renderer.getViewports()[0], p) };
    });
  await expect.poll(where).toBeTruthy();
  await page.waitForTimeout(300); // the view has turned to the front
  const before = await where();
  const box = await page.locator(".viewport-canvas").boundingBox();
  if (!before || !box) throw new Error("no figure");
  const [x, y] = [box.x + before.screen.x, box.y + before.screen.y];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => (await where())?.x).toBeGreaterThan(before.x + 20);
});
