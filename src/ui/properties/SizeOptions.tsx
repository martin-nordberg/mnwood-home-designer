/** The common furniture sizes, by group, for a select box [FIX-07]. */

import { For } from "solid-js";
import { SIZE_PRESETS } from "../../data/sizes.ts";
import { itemSize } from "../../plan/labels.ts";

const GROUPS = [...new Set(SIZE_PRESETS.map((p) => p.group))];

export function SizeOptions(props: { chosen?: string }) {
  return (
    <For each={GROUPS}>
      {(group) => (
        <optgroup label={group}>
          <For each={SIZE_PRESETS.filter((p) => p.group === group)}>
            {(p) => (
              <option value={p.id} selected={p.id === props.chosen}>
                {`${p.name}, ${itemSize(p)}`}
              </option>
            )}
          </For>
        </optgroup>
      )}
    </For>
  );
}
