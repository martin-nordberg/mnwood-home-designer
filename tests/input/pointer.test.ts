// Copied from Emmenwood Designer, tests/input/pointer.test.ts at 9e81b76, and changed.
import { describe, expect, test } from "bun:test";
import { createPressTracker } from "../../src/input/pointer.ts";

const ev = (type: string, x: number, y: number) =>
  ({ pointerType: type, clientX: x, clientY: y }) as PointerEvent;

describe("press tracking", () => {
  test("movement within the jitter threshold is still a click", () => {
    const t = createPressTracker({ jitter: (type) => (type === "pen" ? 4 : 2) });
    t.down(ev("pen", 100, 100));
    t.move(ev("pen", 103, 102));
    expect(t.up()?.moved).toBe(false);
    t.down(ev("mouse", 100, 100));
    t.move(ev("mouse", 103, 100));
    expect(t.up()?.moved).toBe(true);
  });
  test("a press keeps its place when the view moves under it", () => {
    const t = createPressTracker({ jitter: () => 4 });
    t.down(ev("pen", 100, 100));
    t.moveOrigin(150, 100);
    expect(t.move(ev("pen", 151, 100))?.moved).toBe(false);
    expect(t.move(ev("pen", 100, 100))?.moved).toBe(true);
  });
});
