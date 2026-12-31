/** Which suite rooms are in [SUITE-02]. */

import { For } from "solid-js";
import type { Suite, SuiteId } from "../../model/types.ts";

export function SuiteChoice(props: {
  label: string;
  suites: readonly [SuiteId, Suite][];
  /** Several rooms may not agree. */
  value: SuiteId | "shared" | "mixed" | undefined;
  onChange: (suite: SuiteId | "shared" | null) => void;
}) {
  return (
    <select
      class="prop-select"
      aria-label={props.label}
      onChange={(e) => props.onChange(e.currentTarget.value || null)}
    >
      <option value="" selected={props.value === undefined}>
        None
      </option>
      {props.value === "mixed" ? (
        <option value="mixed" selected disabled>
          Several
        </option>
      ) : null}
      <For each={props.suites}>
        {([id, s]) => (
          <option value={id} selected={id === props.value}>
            {s.name}
          </option>
        )}
      </For>
      <option value="shared" selected={props.value === "shared"}>
        Shared
      </option>
    </select>
  );
}
