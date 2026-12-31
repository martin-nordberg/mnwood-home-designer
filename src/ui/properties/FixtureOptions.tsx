/** The fixtures by group, for a select box [FIX-03, FIX-06, FIX-09]. */

import { For } from "solid-js";
import { FIXTURE_GROUPS, FIXTURES } from "../../data/fixtures.ts";

export function FixtureOptions(props: { chosen?: string }) {
  return (
    <For each={FIXTURE_GROUPS}>
      {(group) => (
        <optgroup label={group}>
          <For each={Object.entries(FIXTURES).filter(([, f]) => f.group === group)}>
            {([kind, f]) => (
              <option value={kind} selected={kind === props.chosen}>
                {f.name}
              </option>
            )}
          </For>
        </optgroup>
      )}
    </For>
  );
}
