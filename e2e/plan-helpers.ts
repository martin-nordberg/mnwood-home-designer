import type { Page } from "@playwright/test";

/** Opens the app with its objects within reach, and gives places in the plan as screen points. */
export async function openPlan(page: Page, query = "") {
  page.on("pageerror", (e) => {
    throw e;
  });
  await page.goto(`/?e2e${query}`);
  await page.waitForFunction(() => "__mnhd" in window);
  const at = async (x: number, y: number) => {
    const s = await page.evaluate(
      () =>
        (
          window as unknown as {
            __mnhd: {
              renderer: { viewState(): { plan: { center: number[]; unitsPerPx: number } } };
            };
          }
        ).__mnhd.renderer.viewState().plan,
    );
    const box = await page.locator(".plan-view").boundingBox();
    if (!box) throw new Error("no plan");
    return {
      x: box.x + box.width / 2 + (x * 12 - (s.center[0] ?? 0)) / s.unitsPerPx,
      y: box.y + box.height / 2 - (y * 12 - (s.center[1] ?? 0)) / s.unitsPerPx,
    };
  };
  return {
    at,
    async click(x: number, y: number) {
      const p = await at(x, y);
      await page.mouse.move(p.x, p.y);
      await page.mouse.click(p.x, p.y);
    },
    async move(x: number, y: number) {
      const p = await at(x, y);
      await page.mouse.move(p.x, p.y, { steps: 3 });
    },
    async drag(from: [number, number], to: [number, number]) {
      const [a, b] = [await at(...from), await at(...to)];
      await page.mouse.move(a.x, a.y);
      await page.mouse.down();
      await page.mouse.move(b.x, b.y, { steps: 5 });
      await page.mouse.up();
    },
  };
}
