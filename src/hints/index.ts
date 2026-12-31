/** Every kind of hint. */

import type { Variant } from "../model/types.ts";
import type { Hint, HintRule } from "./hint.ts";
import { suiteHints } from "./suites.ts";

const RULES: readonly HintRule[] = [suiteHints];

export const hintsFor = (v: Variant): Hint[] => RULES.flatMap((rule) => rule(v));
