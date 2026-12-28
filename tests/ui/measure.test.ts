// Copied from Emmenwood Designer, tests/ui/measure.test.ts at 9e81b76, and changed.
import { describe, expect, test } from "bun:test";
import { FIELD_KINDS } from "../../src/model/units.ts";
import {
  clampValue,
  repeatDelay,
  sliderRange,
  snapToStep,
  stepValue,
} from "../../src/ui/measure/logic.ts";

describe("MeasureInput rules", () => {
  test("the range grows to 1.5× the value and stops at a limit", () => {
    const { room, thickness } = FIELD_KINDS;
    expect(sliderRange(room, 144)).toEqual({ min: 0, max: 480 });
    expect(sliderRange(room, 400)).toEqual({ min: 0, max: 600 });
    expect(sliderRange(room, 144, { max: 200 })).toEqual({ min: 0, max: 200 });
    // A value typed past the limit is kept in range.
    expect(sliderRange(room, 250, { max: 200 })).toEqual({ min: 0, max: 250 });
    expect(sliderRange(thickness, 4.5)).toEqual({ min: 0, max: 12 });
  });
  test("a signed field goes both ways", () => {
    const { height } = FIELD_KINDS;
    expect(sliderRange(height, 0, { signed: true })).toEqual({ min: -120, max: 120 });
    expect(sliderRange(height, 10, { signed: true, min: 4 })).toEqual({ min: 4, max: 130 });
  });
  test("slider stops at 1/8 in or 5 mm", () => {
    expect(snapToStep(3.06, 1 / 8)).toBe(3);
    expect(snapToStep(3.07, 1 / 8)).toBe(3.125);
    expect(snapToStep(27, 5)).toBe(25);
  });
  test("arrows step by 1/16 in, ×10 with Shift, and land on the grid first", () => {
    expect(stepValue(3, 1 / 16, 1, false)).toBe(3.0625);
    expect(stepValue(3, 1 / 16, -1, false)).toBe(2.9375);
    expect(stepValue(3, 1 / 16, 1, true)).toBe(3.625);
    expect(stepValue(0.71875, 1 / 16, 1, false)).toBe(0.75);
    expect(stepValue(0.71875, 1 / 16, -1, false)).toBe(0.6875);
    expect(stepValue(18, 1, 1, false)).toBe(19);
  });
  test("hold repeats start after 400 ms and reach 20 per second", () => {
    expect(repeatDelay(0)).toBe(400);
    expect(repeatDelay(1)).toBeLessThan(400);
    expect(repeatDelay(100)).toBe(50);
    expect(clampValue(5, 0, 4)).toBe(4);
  });
});
