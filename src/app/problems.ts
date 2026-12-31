// Copied from Emmenwood Designer, src/app/problems.ts at 9e81b76, and changed.
/**
 * Problems: features contribute lists (walls, roofs, geometry), and
 * the drawer shows them grouped, with a count badge, click to select.
 */

import { type Accessor, createMemo, createSignal } from "solid-js";
import type { SelItem } from "./selection.ts";

export type ProblemKind = "wall" | "roof" | "geometry" | "hint" | "other";

export interface Problem {
  /** Stable for the same problem across evaluations. */
  id: string;
  kind: ProblemKind;
  /** A hint is advice, and can be dismissed; the others are broken. */
  severity: "error" | "warning" | "hint";
  message: string;
  /** What to select when the problem is clicked. */
  items: SelItem[];
}

export const PROBLEM_GROUPS: Record<ProblemKind, string> = {
  wall: "Walls and rooms",
  roof: "Roofs",
  geometry: "Geometry",
  hint: "Hints",
  other: "Other",
};

const ORDER: readonly Problem["severity"][] = ["error", "warning", "hint"];

export interface Problems {
  all: Accessor<Problem[]>;
  /** Add a source of problems; returns a function that removes it. */
  register(source: string, problems: Accessor<Problem[]>): () => void;
}

export function createProblems(): Problems {
  const [sources, setSources] = createSignal<ReadonlyMap<string, Accessor<Problem[]>>>(new Map());
  const all = createMemo(() => {
    const out: Problem[] = [];
    for (const get of sources().values()) out.push(...get());
    return out.sort((a, b) => ORDER.indexOf(a.severity) - ORDER.indexOf(b.severity));
  });
  return {
    all,
    register(source, problems) {
      setSources((cur) => new Map(cur).set(source, problems));
      return () =>
        setSources((cur) => {
          const next = new Map(cur);
          next.delete(source);
          return next;
        });
    },
  };
}
