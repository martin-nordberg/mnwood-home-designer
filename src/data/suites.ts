/** What suites are called, and their colors in the plan [SUITE-02]. */

import type { Suite, SuiteTint } from "../model/types.ts";

/** In the order that new ones take them. The colors themselves are in `plan.css`. */
export const TINT_NAMES: Record<SuiteTint, string> = {
  blue: "Blue",
  rose: "Rose",
  green: "Green",
  gold: "Gold",
  violet: "Violet",
};
const NAMES = ["Main", "In-law", "Guest"];

export function nextSuite(all: readonly Suite[]): Suite {
  const names = new Set(all.map((s) => s.name));
  let n = all.length + 1;
  while (names.has(`Suite ${n}`)) n++;
  const tints = Object.keys(TINT_NAMES) as SuiteTint[];
  return {
    name: NAMES.find((x) => !names.has(x)) ?? `Suite ${n}`,
    tint:
      tints.find((t) => !all.some((s) => s.tint === t)) ??
      (tints[all.length % tints.length] as SuiteTint),
  };
}
