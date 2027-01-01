// Copied from Emmenwood Designer, tests/ui/tooltip.test.ts at 3a72f45, and changed.
import { describe, expect, test } from "bun:test";
import { placeTip } from "../../src/ui/tooltipPlace.ts";

const win = { width: 1000, height: 800 };
const tip = { width: 100, height: 20 };

describe("tooltip placement [UI-07]", () => {
  test("below the middle of a button", () => {
    const at = placeTip({ left: 400, top: 40, width: 32, height: 32 }, { x: 405, y: 50 }, tip, win);
    expect(at).toEqual({ left: 366, top: 78 });
  });
  test("inside the window at its sides, and above when there's no room below", () => {
    const left = placeTip({ left: 0, top: 40, width: 32, height: 32 }, { x: 5, y: 50 }, tip, win);
    expect(left.left).toBe(4);
    const low = placeTip(
      { left: 980, top: 770, width: 20, height: 24 },
      { x: 990, y: 780 },
      tip,
      win,
    );
    expect(low).toEqual({ left: 896, top: 744 });
  });
  test("at the pointer for something big, such as a splitter", () => {
    const at = placeTip(
      { left: 300, top: 60, width: 6, height: 700 },
      { x: 303, y: 400 },
      tip,
      win,
    );
    expect(at).toEqual({ left: 253, top: 418 });
  });
});
