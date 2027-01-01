import { expect, test } from "@playwright/test";

/** What a person waits for at the size of NFR-02, in a test browser that draws in software. */
// The program's own work is most of it with only the plan. In 3-D, nearly all of it is the test
// browser drawing without a graphics card, so that only shows that nothing got far worse.
for (const [views, most, times] of [
  ["One view", 400, 9],
  // A few times are enough there, and slow ones.
  ["Two views", 5000, 3],
] as const)
  test(`trial edits on a full-size site, ${views.toLowerCase()} [NFR-01, NFR-02]`, async ({
    page,
  }) => {
    // GitHub's machine takes 2 s to draw each change, and half a minute in all.
    test.slow();
    await page.goto("/?e2e&demo=large");
    await page.waitForFunction(() => "__mnhd" in window);
    await page.getByRole("button", { name: views }).click();
    await expect(page.locator(".viewport-label")).toHaveCount(views === "One view" ? 1 : 2);
    const report = await page.evaluate(async (times) => {
      // biome-ignore lint/suspicious/noExplicitAny: test hook
      const { session, house } = (window as any).__mnhd;
      const { store } = session;
      const frame = () => new Promise((done) => requestAnimationFrame(() => done(undefined)));
      const shown = async () => {
        await frame();
        while (!house.settled) await new Promise((done) => setTimeout(done, 4));
        await frame();
      };
      await shown();
      const design = store.current();
      const v = design.variants[store.currentVariant()];
      // biome-ignore lint/suspicious/noExplicitAny: test hook
      const levels = Object.values(v.buildings).map((b: any) => b.levels.first);
      const count = (of: string) =>
        levels.reduce((n: number, l) => n + Object.keys(l[of]).length, 0) as number;
      const time = async (times: number, change: (i: number) => void) => {
        const all: number[] = [];
        for (let i = 0; i < times; i++) {
          const t = performance.now();
          change(i);
          await shown();
          all.push(performance.now() - t);
        }
        return Math.round(all.sort((a, b) => a - b)[Math.floor(times / 2)] as number);
      };
      // biome-ignore lint/suspicious/noExplicitAny: test hook
      const edit = (apply: (b: any) => void) =>
        store.dispatch(
          {
            id: "trial",
            label: () => "Trial",
            // biome-ignore lint/suspicious/noExplicitAny: test hook
            apply: (d: any) => apply(d.variants[store.currentVariant()].buildings.b0),
          },
          {},
        );
      const open = performance.now();
      store.reset(structuredClone(design));
      await shown();
      return {
        rooms: count("rooms"),
        walls: count("walls"),
        things: count("openings") + count("items"),
        open: Math.round(performance.now() - open),
        window: await time(times, (i) =>
          edit((b) => {
            b.levels.first.openings.o5.at += i % 2 ? 3 : -3;
          }),
        ),
        wall: await time(times, (i) =>
          edit((b) => {
            b.levels.first.nodes["n2,2"].x += i % 2 ? 6 : -6;
          }),
        ),
        roof: await time(times, (i) =>
          edit((b) => {
            b.roofs.roof.pitch = 6 + (i % 3);
          }),
        ),
        undo: await time(times, () => store.undo()),
      };
    }, times);
    console.log(views, JSON.stringify(report));
    expect(report).toMatchObject({ rooms: 100, walls: 500, things: 1000 });
    // The budget is for a real computer. This leaves room for a slow one without a graphics card.
    expect(report.open).toBeLessThan(6000);
    for (const t of [report.window, report.wall, report.roof, report.undo])
      expect(t).toBeLessThan(most);
  });
