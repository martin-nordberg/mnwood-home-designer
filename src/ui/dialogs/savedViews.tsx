// Copied from Emmenwood Designer, src/ui/dialogs/savedViews.tsx at 9e81b76, and changed.
/** Saved views [VIEW-09]: save the active view under a name, show one again, or change it. */

import { createSignal, For, Show } from "solid-js";
import { removeView, restoreView, saveCurrentView } from "../../app/savedViews.ts";
import type { Session } from "../../app/session.ts";
import { renameView } from "../../commands/views.ts";
import type { SavedView } from "../../model/types.ts";
import { VIEW_LABELS } from "../../render/views.ts";

const labelOf = (kind: SavedView["camera"]["kind"]) =>
  kind === "walk" ? "Walk" : VIEW_LABELS[kind];

function SavedViewsForm(props: { session: Session }) {
  const { store, ui, place, dialogs } = props.session;
  const views = () => Object.entries(place().variant.savedViews ?? {});
  const nextName = () => {
    const names = new Set(views().map(([, v]) => v.name));
    let n = views().length + 1;
    while (names.has(`View ${n}`)) n++;
    return `View ${n}`;
  };
  const [name, setName] = createSignal(nextName());
  const [error, setError] = createSignal("");
  const save = () => {
    const e = saveCurrentView(props.session, name());
    setError(e ?? "");
    if (e) return;
    ui.notify(`Saved view ${name().trim()}`);
    queueMicrotask(() => setName(nextName()));
  };
  return (
    <div class="saved-views">
      <div class="saved-views-new">
        <input
          type="text"
          class="prop-text"
          aria-label="New view's name"
          value={name()}
          onInput={(e) => setName(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") save();
          }}
        />
        <button type="button" onClick={save}>
          Save current view
        </button>
      </div>
      <Show when={error()}>
        <p class="prop-warning" role="alert">
          {error()}
        </p>
      </Show>
      <Show when={views().length} fallback={<p class="dialog-note">No saved views yet.</p>}>
        <ul class="saved-views-list">
          <For each={views()} keyed={([id]) => id}>
            {(entry) => {
              const id = () => entry()[0];
              const v = () => entry()[1];
              return (
                <li>
                  <input
                    type="text"
                    class="prop-text"
                    aria-label={`Name of ${v().name}`}
                    value={v().name}
                    onChange={(e) => {
                      const r = store.dispatch(renameView, {
                        id: id(),
                        name: e.currentTarget.value,
                      });
                      if (!r.ok) e.currentTarget.value = v().name;
                    }}
                  />
                  <span class="saved-views-tags">
                    {[labelOf(v().camera.kind), v().section ? "section" : ""]
                      .filter(Boolean)
                      .join(", ")}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      restoreView(props.session, id());
                      dialogs.answer("done");
                    }}
                  >
                    Show
                  </button>
                  <button
                    type="button"
                    data-tip="Replace it with the active view as it is now"
                    onClick={() => setError(saveCurrentView(props.session, v().name, id()) ?? "")}
                  >
                    Update
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${v().name}`}
                    onClick={() => removeView(props.session, id())}
                  >
                    Delete
                  </button>
                </li>
              );
            }}
          </For>
        </ul>
      </Show>
    </div>
  );
}

export const openSavedViews = (session: Session): Promise<string> =>
  session.dialogs.ask({
    title: "Saved views",
    message: "A view is saved with its direction and zoom, what it leaves out, and its section.",
    body: () => <SavedViewsForm session={session} />,
    buttons: [{ label: "Done", value: "done", primary: true }],
    dismissValue: "done",
  });
