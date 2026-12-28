/** Lengths: always inches inside, shown and typed in feet or inches (design §4) [UNIT-01]. */

/** Comparison tolerance, in inches. */
export const EPS = 0.001;

export const nearlyEqual = (a: number, b: number) => Math.abs(a - b) <= EPS;

/** The unit a field shows, and gives to a plain number [UNIT-06]. */
export type LengthUnit = "feet" | "inches";

export interface FieldKind {
  unit: LengthUnit;
  /** The slider's usual maximum. It grows with larger values. */
  max: number;
  /** Slider stops, and the step of an arrow press [UNIT-03]. */
  stop: number;
  arrow: number;
}

export const FIELD_KINDS = {
  /** Room sizes and wall lengths. */
  room: { unit: "feet", max: 480, stop: 6, arrow: 1 },
  /** Ceilings, sills and eaves. */
  height: { unit: "feet", max: 240, stop: 3, arrow: 1 },
  /** Doors, windows and cabinets. */
  opening: { unit: "inches", max: 96, stop: 1, arrow: 1 / 4 },
  /** Wall and floor thicknesses, and trim. */
  thickness: { unit: "inches", max: 12, stop: 1 / 4, arrow: 1 / 16 },
  site: { unit: "feet", max: 3600, stop: 12, arrow: 1 },
} as const satisfies Record<string, FieldKind>;

export type FieldKindName = keyof typeof FIELD_KINDS;
