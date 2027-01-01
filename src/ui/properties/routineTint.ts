/** Routines take the colors of suites, in turn. */

import { SUITE_TINTS } from "../../model/types.ts";

export const routineTint = (n: number): string => SUITE_TINTS[n % SUITE_TINTS.length] as string;
