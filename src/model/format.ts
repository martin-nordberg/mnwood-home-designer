// Copied from Emmenwood Designer, src/model/format.ts at 9e81b76, and changed for feet.
/** Lengths as text (design §4) [UNIT-02]. */

import type { LengthUnit } from "./units.ts";

/** Fractions are shown to 1/16″. */
const DENOMINATOR = 16;

/** Below this, a value counts as exact (float noise only). */
const EXACT = 1e-9;

/** Mark for a value just above or below the shown one. U+2212 avoids confusion with a sign. */
export const ABOVE_MARK = "+";
export const BELOW_MARK = "\u2212";

/** `12' 6 1/2"` in feet, `150 1/2"` in inches. */
export function formatLength(value: number, unit: LengthUnit): string {
  if (unit === "inches") {
    const { text, mark } = split(formatFraction(value, DENOMINATOR));
    return `${text}"${mark}`;
  }
  // Round first, so that 11 31/32" shows as 1' and not as 0' 12".
  const steps = Math.round(Math.abs(value) * DENOMINATOR);
  const feet = Math.floor(steps / (12 * DENOMINATOR));
  const inches = steps / DENOMINATOR - feet * 12;
  const parts = [];
  if (feet) parts.push(`${feet}'`);
  if (inches || !feet) parts.push(`${formatFraction(inches, DENOMINATOR)}"`);
  const sign = value < 0 && steps ? "-" : "";
  return sign + parts.join(" ") + split(formatFraction(value, DENOMINATOR)).mark;
}

/** The nearest 1/16″ without a mark, for sizes that change as you look. */
export const formatAbout = (value: number, unit: LengthUnit = "feet") =>
  formatLength(Math.round(value * DENOMINATOR) / DENOMINATOR, unit);

/** `120 sq ft` from square inches. */
export function formatArea(value: number): string {
  return `${Math.round(value / 144).toLocaleString("en-US")} sq ft`;
}

function split(text: string): { text: string; mark: string } {
  const last = text.at(-1) as string;
  return last === ABOVE_MARK || last === BELOW_MARK
    ? { text: text.slice(0, -1), mark: last }
    : { text, mark: "" };
}

function gcd(a: number, b: number): number {
  let x = a;
  let y = b;
  while (y) [x, y] = [y, x % y];
  return x;
}

/** Inches as a reduced mixed number at `denominator` precision, e.g. "3 1/2", "15/32", "3 5/16+". */
export function formatFraction(value: number, denominator: number): string {
  const negative = value < 0;
  const abs = Math.abs(value);
  const steps = Math.round(abs * denominator);
  const shown = steps / denominator;
  const whole = Math.floor(steps / denominator);
  let num = steps - whole * denominator;
  let den = denominator;
  if (num !== 0) {
    const g = gcd(num, den);
    num /= g;
    den /= g;
  }

  let text: string;
  if (num === 0) text = String(whole);
  else if (whole === 0) text = `${num}/${den}`;
  else text = `${whole} ${num}/${den}`;

  if (negative && steps !== 0) text = `-${text}`;

  const diff = abs - shown;
  if (Math.abs(diff) > EXACT * Math.max(1, abs)) {
    // Mark direction relative to the signed value.
    const above = negative ? diff < 0 : diff > 0;
    text += above ? ABOVE_MARK : BELOW_MARK;
  }
  return text;
}
