import { type CDPSession, expect, type Page, test } from "@playwright/test";
import { openPlan } from "./plan-helpers.ts";

interface Hook {
  __mnhd: {
    renderer: {
      viewState(): { plan: { center: number[]; unitsPerPx: number }; views: { kind: string }[] };
    };
    session: {
      place(): { level: { nodes: Record<string, { x: number; y: number }>; walls: object } };
      store: { canUndo(): boolean };
    };
  };
}
const look = (page: Page) =>
  page.evaluate(() => {
    const { renderer, session } = (window as unknown as Hook).__mnhd;
    const { plan, views } = renderer.viewState();
    const { nodes } = session.place().level;
    const xs = Object.values(nodes).map((n) => n.x / 12);
    const ys = Object.values(nodes).map((n) => n.y / 12);
    return {
      scale: plan.unitsPerPx,
      center: plan.center,
      kind: views[0]?.kind,
      // Left, bottom, right and top, in feet.
      box: xs.length ? [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] : [],
      undo: session.store.canUndo(),
    };
  });
const middle = { button: "middle" } as const;

test("zoom out, pan and zoom in while a room is being dragged [INPUT-01]", async ({ page }) => {
  const plan = await openPlan(page);
  await page.keyboard.press("o");
  const a = await plan.at(2, 2);
  await page.mouse.move(a.x, a.y);
  // In close-up at the start.
  await page.mouse.wheel(0, -800);
  const close = (await look(page)).scale;
  await page.mouse.down();
  // The middle button and Ctrl: zoom out.
  await page.mouse.down(middle);
  await page.keyboard.down("Control");
  await page.mouse.move(a.x, a.y - 250, { steps: 5 });
  const wide = await look(page);
  expect(wide.scale).toBeGreaterThan(close * 3);
  // Ctrl up, with both buttons still down: pan. The place under the pointer comes along.
  await page.keyboard.up("Control");
  await page.mouse.move(a.x - 200, a.y - 150, { steps: 5 });
  const panned = await look(page);
  expect(panned.scale).toBe(wide.scale);
  expect(panned.center).not.toEqual(wide.center);
  // Ctrl again: zoom in, about the place where that began.
  await page.keyboard.down("Control");
  await page.mouse.move(a.x - 200, a.y - 50, { steps: 5 });
  await page.keyboard.up("Control");
  expect((await look(page)).scale).toBeLessThan(wide.scale);
  await page.mouse.up(middle);
  // Nothing was finished on the way.
  expect((await look(page)).box).toEqual([]);
  // The far corner, wherever it is on screen now.
  const b = await plan.at(26, 14);
  await page.mouse.move(b.x, b.y, { steps: 3 });
  await expect(page.locator(".tool-label").first()).toHaveText("24'");
  await page.mouse.up();
  expect((await look(page)).box).toEqual([2, 2, 26, 14]);
});

test("the drawing keeps up while the view moves, and the middle button can go last", async ({
  page,
}) => {
  const plan = await openPlan(page);
  await page.keyboard.press("o");
  const [a, b] = [await plan.at(0, 0), await plan.at(10, 10)];
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 3 });
  const label = page.locator(".tool-label").nth(1); // the depth, which a zoom changes
  await expect(label).toHaveText("10'");
  await page.mouse.down(middle);
  await page.mouse.move(b.x - 120, b.y + 60, { steps: 4 });
  await expect(label).toHaveText("10'"); // panned: still at the same corner
  await page.keyboard.down("Control");
  await page.mouse.move(b.x - 120, b.y - 40, { steps: 4 });
  await expect(label).not.toHaveText("10'"); // zoomed: the pointer is elsewhere in the plan
  await page.keyboard.up("Control");
  const size = await label.textContent();
  await page.mouse.up(); // finishes the room where it is
  const { box } = await look(page);
  expect(box[0]).toBe(0);
  expect(box[2]).toBe(10);
  expect(size).toContain(`${Math.floor((box[3] as number) - (box[1] as number))}'`);
  await page.mouse.up(middle);
  await page.mouse.move(b.x, b.y);
  expect((await look(page)).box).toEqual(box);
});

test("panning alone isn't a drag, and Ctrl while zooming isn't the tool's", async ({ page }) => {
  const plan = await openPlan(page);
  await page.keyboard.press("o");
  await plan.drag([0, 0], [20, 14]);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  const w = await plan.at(20, 7);
  // Pressed on a wall, panned and let go there: that's a click on it.
  await page.mouse.move(w.x - 3, w.y);
  await page.mouse.down();
  await page.mouse.down(middle);
  await page.mouse.move(w.x - 103, w.y - 40, { steps: 4 });
  await page.mouse.up(middle);
  await page.mouse.up();
  expect((await look(page)).box).toEqual([0, 0, 20, 14]);
  await expect(page.locator(".pane-properties, .shell-right").first()).toContainText("Wall");
});

test("Alt doesn't orbit while drawing, also between clicks [INPUT-01]", async ({ page }) => {
  const plan = await openPlan(page);
  await page.keyboard.press("w");
  const altDrag = async () => {
    await page.keyboard.down("Alt");
    await page.mouse.down(middle);
    const b = await plan.at(10, 6);
    await page.mouse.move(b.x + 40, b.y + 30, { steps: 4 });
    await page.mouse.up(middle);
    await page.keyboard.up("Alt");
  };
  // With the button down.
  await plan.move(2, 2);
  await page.mouse.down();
  await altDrag();
  expect((await look(page)).kind).toBe("plan");
  await plan.move(12, 2);
  await page.mouse.up();
  expect((await look(page)).box).toEqual([2, 2, 12, 2]);
  // Between the first click and the next.
  await plan.click(2, 8);
  await altDrag();
  expect((await look(page)).kind).toBe("plan");
  await plan.click(12, 8);
  expect((await look(page)).box).toEqual([2, 2, 12, 8]);
  // And once it's done, it orbits again.
  await page.keyboard.press("Escape");
  await altDrag();
  expect((await look(page)).kind).toBe("free");
});

/** Pen and mouse events as a tablet's driver sends them. */
const send = (
  cdp: CDPSession,
  type: "mousePressed" | "mouseMoved" | "mouseReleased",
  pointerType: "pen" | "mouse",
  p: { x: number; y: number },
  button: "none" | "left" | "middle",
  buttons: number,
  modifiers = 0,
) =>
  cdp.send("Input.dispatchMouseEvent", {
    type,
    pointerType,
    x: p.x,
    y: p.y,
    button,
    buttons,
    modifiers,
    clickCount: type === "mouseMoved" ? 0 : 1,
    ...(pointerType === "pen" ? { force: 0.5 } : {}),
  });

for (const driver of ["pen", "mouse"] as const)
  test(`with a pen whose switch is sent as a ${driver} button [INPUT-02]`, async ({ page }) => {
    const plan = await openPlan(page);
    await page.keyboard.press("o");
    const cdp = await page.context().newCDPSession(page);
    const a = await plan.at(2, 2);
    // The switch goes down while the tip is, so the tip's bit stays if it's the same pointer.
    const both = driver === "pen" ? 5 : 4;
    await send(cdp, "mouseMoved", "pen", a, "none", 0);
    await send(cdp, "mousePressed", "pen", a, "left", 1);
    // A pause to think doesn't open the menu.
    await page.waitForTimeout(800);
    await expect(page.locator(".context-menu")).toHaveCount(0);
    const before = await look(page);
    await send(cdp, "mousePressed", driver, a, "middle", both);
    for (const k of [1, 2, 3])
      await send(cdp, "mouseMoved", driver, { x: a.x, y: a.y - 40 * k }, "middle", both, 2);
    const wide = await look(page);
    expect(wide.scale).toBeGreaterThan(before.scale * 1.5);
    for (const k of [1, 2, 3])
      await send(cdp, "mouseMoved", driver, { x: a.x - 30 * k, y: a.y - 120 }, "middle", both);
    const panned = await look(page);
    expect(panned.scale).toBe(wide.scale);
    expect(panned.center).not.toEqual(wide.center);
    await send(
      cdp,
      "mouseReleased",
      driver,
      { x: a.x - 90, y: a.y - 120 },
      "middle",
      driver === "pen" ? 1 : 0,
    );
    expect((await look(page)).box).toEqual([]);
    const b = await plan.at(22, 12);
    await send(cdp, "mouseMoved", "pen", b, "left", 1);
    await send(cdp, "mouseReleased", "pen", b, "left", 0);
    expect((await look(page)).box).toEqual([2, 2, 22, 12]);
  });
