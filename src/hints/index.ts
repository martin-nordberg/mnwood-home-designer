/** Every kind of hint. */

import type { Variant } from "../model/types.ts";
import { guestHints, routineHints } from "./flow.ts";
import { type Hint, type HintRule, type LevelRule, levelViews } from "./hint.ts";
import { mcmansionHints } from "./mcmansion.ts";
import { doorHints, windowHints } from "./openings.ts";
import { passageHints } from "./passages.ts";
import { bathHints, bedroomHints, entryHints } from "./rooms.ts";
import { headroomHints, stairHints } from "./stairs.ts";
import { spanHints, supportHints } from "./structure.ts";
import { suiteHints } from "./suites.ts";

const BY_LEVEL: readonly LevelRule[] = [
  entryHints,
  passageHints,
  stairHints,
  headroomHints,
  doorHints,
  windowHints,
  bedroomHints,
  spanHints,
  supportHints,
  bathHints,
];
const RULES: readonly HintRule[] = [
  (v) => {
    const views = levelViews(v);
    return BY_LEVEL.flatMap((rule) => views.flatMap((l) => rule(l, v)));
  },
  suiteHints,
  guestHints,
  routineHints,
  mcmansionHints,
];

export const hintsFor = (v: Variant): Hint[] => RULES.flatMap((rule) => rule(v));
