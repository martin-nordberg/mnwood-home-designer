/** Which hints to show [HINT-02]. */

import { For, Show } from "solid-js";
import type { Session } from "../../app/session.ts";
import { changeHints } from "../../commands/structure.ts";
import { HINT_KINDS, hintWanted } from "../../hints/hint.ts";

function HintsForm(props: { session: Session }) {
  const { store } = props.session;
  const hints = () => store.model().settings.hints ?? {};
  const gone = () => hints().dismissed?.length ?? 0;
  return (
    <div class="prefs-form">
      <label class="pref-row">
        <span>Show hints</span>
        <input
          type="checkbox"
          checked={!hints().off}
          onChange={(e) => store.dispatch(changeHints, { off: !e.currentTarget.checked })}
        />
      </label>
      <h3>About</h3>
      <For each={Object.entries(HINT_KINDS)}>
        {([id, name]) => (
          <label class="pref-row">
            <span>{name}</span>
            <input
              type="checkbox"
              disabled={hints().off}
              checked={hintWanted(hints(), id)}
              onChange={(e) =>
                store.dispatch(changeHints, { kind: { id, off: !e.currentTarget.checked } })
              }
            />
          </label>
        )}
      </For>
      <Show when={gone()}>
        <button type="button" onClick={() => store.dispatch(changeHints, { restore: true })}>
          Bring back the {gone() === 1 ? "one" : gone()} you dismissed
        </button>
      </Show>
    </div>
  );
}

export const openHints = (session: Session): Promise<string> =>
  session.dialogs.ask({
    title: "Hints",
    message:
      "Rules of thumb for believable houses, not building code. They're saved with the design. What's really broken always shows.",
    body: () => <HintsForm session={session} />,
    buttons: [{ label: "Done", value: "done", primary: true }],
    dismissValue: "done",
  });
