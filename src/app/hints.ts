/** Shows hints among the problems, a moment after the design changed [HINT-01, HINT-02]. */

import { type Accessor, createEffect, createSignal } from "solid-js";
import { type Hint, hintId } from "../hints/hint.ts";
import { hintsFor } from "../hints/index.ts";
import type { Design, Variant } from "../model/types.ts";
import type { Problem } from "./problems.ts";
import type { Session } from "./session.ts";

/** Nobody waits for these, so they never hold up drawing. */
export const HINT_PAUSE = 300;

const asProblem = (h: Hint): Problem => ({
  id: hintId(h),
  kind: "hint",
  severity: "hint",
  message: h.message,
  items: h.items,
});

export function wantedHints(all: readonly Hint[], { hints = {} }: Design["settings"]): Hint[] {
  if (hints.off) return [];
  const [kinds, gone] = [new Set<string>(hints.kindsOff), new Set(hints.dismissed)];
  return all.filter((h) => !kinds.has(h.kind) && !gone.has(hintId(h)));
}

export function createHints({
  store,
  place,
}: Pick<Session, "store" | "place">): Accessor<Problem[]> {
  const [found, setFound] = createSignal<readonly Hint[]>([], { ownedWrite: true });
  let timer: ReturnType<typeof setTimeout> | undefined;
  createEffect(
    () => [place().variant, !!store.model().settings.hints?.off] as [Variant, boolean],
    ([variant, off]) => {
      clearTimeout(timer);
      const look = () => {
        // Not in the middle of a drag.
        if (store.inPreview()) timer = setTimeout(look, HINT_PAUSE);
        else setFound(off ? [] : hintsFor(variant));
      };
      timer = setTimeout(look, HINT_PAUSE);
    },
  );
  return () => wantedHints(found(), store.model().settings).map(asProblem);
}
