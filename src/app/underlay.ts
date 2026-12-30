import type { Level } from "../model/types.ts";
import type { Place } from "./session.ts";
import type { Underlay } from "./ui.ts";

/** The level that shows faintly under the plan, if there is one [LEVEL-02]. */
export function underlayLevel({ building, levelId }: Place, which: Underlay): Level | undefined {
  if (which === "none" || !building || !levelId) return undefined;
  const at = building.levelOrder.indexOf(levelId) + (which === "above" ? 1 : -1);
  return building.levels[building.levelOrder[at] ?? ""];
}
