// Copied from Emmenwood Designer, tests/model/units.test.ts at 9e81b76, and changed for feet.
import { describe, expect, test } from "bun:test";
import { BELOW_MARK, formatArea, formatFraction, formatLength } from "../../src/model/format.ts";
import { parseLength } from "../../src/model/parse.ts";
import { nearlyEqual } from "../../src/model/units.ts";

describe("parseLength, inches field", () => {
  const cases: Array<[string, number]> = [
    ["3.5", 3.5],
    [".75", 0.75],
    ["3", 3],
    ["7/8", 0.875],
    ["3 1/2", 3.5],
    ["3-1/2", 3.5],
    ['3 1/2"', 3.5],
    ["3 1/2 in", 3.5],
    ['3-1/2"', 3.5],
    ["  3   1/2  ", 3.5],
    ["1' 2\"", 14],
    ["1'2\"", 14],
    ["1'", 12],
    ["1'-2 1/2\"", 14.5],
    ["1' 2 1/2", 14.5],
    ["24 - 2*3/4", 22.5],
    ["24-2*3/4", 22.5],
    ["3 - 1/2", 2.5],
    ["10-3", 7],
    ["6 / 4", 1.5],
    ["(3 + 1) * 2", 8],
    ["-3 1/2", -3.5],
    ["2 × 3/4", 1.5],
    ["3 5/16+", 3.3125],
    [`3 5/16${BELOW_MARK}`, 3.3125],
    ["1/2 + 1/4", 0.75],
    ["\u2212 1/4", -0.25],
  ];
  for (const [input, expected] of cases) {
    test(JSON.stringify(input), () => {
      const r = parseLength(input, "inches");
      expect(r).toEqual({ ok: true, value: expected });
    });
  }
});

describe("parseLength, feet field", () => {
  const cases: Array<[string, number]> = [
    ["12", 144],
    ["12.5", 150],
    ["12 6", 150],
    ["12 6 1/2", 150.5],
    ['12 6"', 150],
    ["12 1/2", 150],
    ["12'6", 150],
    ["12' 6 1/2\"", 150.5],
    ["12'-6\"", 150],
    ["12ft 6in", 150],
    ['150"', 150],
    ["12.5'", 150],
    // Calculating: a plain number stays one until it needs a unit.
    ["12 / 2", 72],
    ["12' / 2", 72],
    ["2 * 6'", 144],
    ['12 - 4"', 140],
    ['12 6 - 4 1/2"', 145.5],
    ["(12 + 4) / 2", 96],
    ["24' - 2 * 6\"", 276],
    ["-3", -36],
    ["12' 6\"+", 150],
  ];
  for (const [input, expected] of cases)
    test(JSON.stringify(input), () => {
      expect(parseLength(input, "feet")).toEqual({ ok: true, value: expected });
    });
  test("inches marks win in an inches field too", () => {
    expect(parseLength("3'", "inches")).toEqual({ ok: true, value: 36 });
    expect(parseLength("24 + 1'", "inches")).toEqual({ ok: true, value: 36 });
  });
});

describe("mistakes", () => {
  const errors: Array<[string, string]> = [
    ["", "Enter a value"],
    ["3 cm", 'Unknown unit "cm"'],
    ["3 /", "Incomplete value"],
    ["1/0", "Division by zero"],
    ["4 / (2 - 2)", "Division by zero"],
    ["3..5", 'Bad number "3..5"'],
    ["3 # 4", 'Unexpected "#"'],
    ["(3 + 1", "Incomplete value"],
    ["3 4", 'Unexpected "4"'],
    ["3' * 2'", "Two lengths can't be multiplied"],
    ["3' / 2'", "Divide by a plain number"],
  ];
  for (const [input, message] of errors)
    test(JSON.stringify(input), () => {
      expect(parseLength(input, "inches")).toMatchObject({ ok: false, message });
    });
  test("the position points at the problem", () => {
    expect(parseLength("12 + x", "feet")).toMatchObject({ ok: false, position: 5 });
  });
});

describe("formatFraction", () => {
  const cases: Array<[number, number, string]> = [
    [3.5, 16, "3 1/2"],
    [0.875, 16, "7/8"],
    [15 / 32, 64, "15/32"],
    [3, 16, "3"],
    [0, 16, "0"],
    [-3.5, 16, "-3 1/2"],
    [3.3, 16, "3 5/16\u2212"],
    [3.32, 16, "3 5/16+"],
    [0.999, 16, "1\u2212"],
    [23 / 32, 16, "3/4\u2212"],
    [23 / 32, 64, "23/32"],
    [-3.32, 16, "-3 5/16\u2212"],
    [0.1 + 0.2, 16, "5/16\u2212"],
    [0.75 + 1e-12, 16, "3/4"],
  ];
  for (const [value, den, expected] of cases) {
    test(`${value} at 1/${den}`, () => {
      expect(formatFraction(value, den)).toBe(expected);
    });
  }
});

describe("formatLength", () => {
  const cases: Array<[number, string, string]> = [
    [150, "12' 6\"", '150"'],
    [150.5, "12' 6 1/2\"", '150 1/2"'],
    [144, "12'", '144"'],
    [6, '6"', '6"'],
    [0, '0"', '0"'],
    [-18, "-1' 6\"", '-18"'],
    [11 + 31 / 32, `1'${BELOW_MARK}`, `12"${BELOW_MARK}`],
    [150.01, "12' 6\"+", '150"+'],
  ];
  for (const [value, feet, inches] of cases)
    test(String(value), () => {
      expect(formatLength(value, "feet")).toBe(feet);
      expect(formatLength(value, "inches")).toBe(inches);
    });
  test("areas", () => {
    expect(formatArea(144 * 1234.4)).toBe("1,234 sq ft");
  });
});

test("every 1/16 step from -2′ to 40′ parses back exactly, in both styles", () => {
  for (let i = -384; i <= 7680; i++) {
    const value = i / 16;
    for (const unit of ["feet", "inches"] as const)
      expect(parseLength(formatLength(value, unit), unit)).toEqual({ ok: true, value });
  }
});

test("lengths within 0.001″ are equal", () => {
  expect(nearlyEqual(1, 1.0009)).toBe(true);
  expect(nearlyEqual(1, 1.002)).toBe(false);
});
