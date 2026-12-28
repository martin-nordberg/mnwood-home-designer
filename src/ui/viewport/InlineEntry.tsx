// Copied from Emmenwood Designer, src/ui/viewport/InlineEntry.tsx at 9e81b76, and changed.
/**
 * Exact entry while a tool is at work [WALL-01]: typing a number opens these boxes beside the
 * pointer. Tab moves between them, Enter applies and Escape closes.
 */

import { For, onSettled, Show, useContext } from "solid-js";
import { SessionContext } from "../../app/session.ts";
import type { EntryState } from "../../tools/host.ts";

export function InlineEntry() {
  const { tools } = useContext(SessionContext);
  // Kept open while an error shows, so that the boxes and what's in them stay.
  return (
    <Show when={!!tools.entry()}>
      <EntryBox state={tools.entry() as EntryState} />
    </Show>
  );
}

function EntryBox(props: { state: EntryState }) {
  const { tools } = useContext(SessionContext);
  const inputs: HTMLInputElement[] = [];
  let box: HTMLDivElement | undefined;
  onSettled(() => {
    const first = inputs[0];
    if (!first) return;
    first.focus();
    if (props.state.replace) first.select();
    else first.setSelectionRange(first.value.length, first.value.length);
  });
  return (
    <div
      class="inline-entry"
      ref={(el) => (box = el)}
      style={{ left: `${props.state.x + 16}px`, top: `${props.state.y + 16}px` }}
    >
      <For each={props.state.fields} keyed={false}>
        {(f, i) => (
          <label>
            <span>{f().label}</span>
            <input
              ref={(el) => {
                inputs[i] = el;
                el.value = props.state.texts[i] ?? "";
              }}
              aria-label={`Exact ${f().label.toLowerCase()}`}
              aria-invalid={props.state.error ? "true" : "false"}
              placeholder={f().unit === "feet" ? "ft" : f().unit === "inches" ? "in" : "°"}
              spellcheck={false}
              autocomplete="off"
              onKeyDown={(e) => {
                if (e.key === "Enter") tools.submitEntry(inputs.map((el) => el.value));
                else if (e.key === "Escape") tools.closeEntry();
                else return;
                e.preventDefault();
                e.stopPropagation();
              }}
              onBlur={(e) => {
                if (!(e.relatedTarget instanceof Node && box?.contains(e.relatedTarget)))
                  tools.closeEntry();
              }}
            />
          </label>
        )}
      </For>
      <Show when={props.state.error}>
        <span class="inline-entry-error" role="alert">
          {props.state.error}
        </span>
      </Show>
    </div>
  );
}
