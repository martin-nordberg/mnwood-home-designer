// Copied from Emmenwood Designer, src/ui/measure/logic.ts at 9e81b76, and changed.
/** The measurement control's rules [UNIT-03], kept apart from the DOM for tests. */

import type { FieldKind } from "../../model/units.ts";

/**
 * Slider range: from 0 to the kind's maximum, or 1.5 × the value if that's more. A signed field
 * (a position) goes as far to either side of its value. A value already beyond the limit widens
 * the range to include it.
 */
export function sliderRange(
  kind: FieldKind,
  value: number,
  options: { signed?: boolean; min?: number; max?: number } = {},
): { min: number; max: number } {
  if (options.signed) {
    const span = kind.max / 2;
    return {
      min: Math.max(value - span, Math.min(options.min ?? Number.NEGATIVE_INFINITY, value)),
      max: Math.min(value + span, Math.max(options.max ?? Number.POSITIVE_INFINITY, value)),
    };
  }
  const max = Math.min(Math.max(kind.max, 1.5 * value), options.max ?? Number.POSITIVE_INFINITY);
  return { min: Math.min(options.min ?? 0, value), max: Math.max(max, value) };
}

/** Round to the nearest multiple of `step` (removes float noise at the stops). */
export function snapToStep(value: number, step: number): number {
  if (step <= 0) return value;
  const n = Math.round(value / step);
  return Number((n * step).toFixed(9));
}

/**
 * One arrow press: to the next multiple of the step (an off-grid value lands on
 * the grid first). Shift moves ten steps.
 */
export function stepValue(value: number, step: number, direction: 1 | -1, big: boolean): number {
  const k = value / step;
  const onGrid = Math.abs(k - Math.round(k)) < 1e-6;
  const base = onGrid ? Math.round(k) : direction > 0 ? Math.floor(k) : Math.ceil(k);
  const next = (base + direction * (big ? 10 : 1)) * step;
  return Number(next.toFixed(9));
}

/** Clamp to [min, max], with an optional floor so lengths never reach zero. */
export function clampValue(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Hold-to-repeat timing: first repeat after 400 ms, speeding up to 20 per second. */
export function repeatDelay(count: number): number {
  if (count === 0) return 400;
  return Math.max(50, 200 - count * 15);
}
