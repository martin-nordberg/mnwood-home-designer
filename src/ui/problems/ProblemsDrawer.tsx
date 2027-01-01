// Copied from Emmenwood Designer, src/ui/problems/ProblemsDrawer.tsx at 9e81b76, and changed.
/** The problems drawer: grouped list, click to select and frame. */

import { createMemo, For, Show, useContext } from "solid-js";
import { PROBLEM_GROUPS, type Problem, type ProblemKind } from "../../app/problems.ts";
import { SessionContext } from "../../app/session.ts";
import { changeHints } from "../../commands/structure.ts";

export function ProblemsTitle() {
  const { problems } = useContext(SessionContext);
  const errors = () => problems.all().filter((p) => p.severity === "error").length;
  const hints = () => problems.all().filter((p) => p.severity === "hint").length;
  const warnings = () => problems.all().length - errors() - hints();
  return (
    <span class="problems-title">
      Problems
      <Show when={problems.all().length} fallback={<span class="badge ok">0</span>}>
        <Show when={errors()}>
          <span class="badge error" data-tip={`${errors()} errors`}>
            {errors()}
          </span>
        </Show>
        <Show when={warnings()}>
          <span class="badge warning" data-tip={`${warnings()} warnings`}>
            {warnings()}
          </span>
        </Show>
        <Show when={hints()}>
          <span class="badge hint" data-tip={`${hints()} hints`}>
            {hints()}
          </span>
        </Show>
      </Show>
    </span>
  );
}

const ICONS = { error: "✖", warning: "▲", hint: "●" };

export function ProblemsDrawer() {
  const session = useContext(SessionContext);
  const { problems, selection, store, ui } = session;
  const groups = createMemo(() => {
    const map = new Map<ProblemKind, Problem[]>();
    for (const p of problems.all()) {
      const list = map.get(p.kind);
      if (list) list.push(p);
      else map.set(p.kind, [p]);
    }
    return [...map.entries()];
  });
  const open = (p: Problem) => {
    selection.set(p.items);
    ui.viewRequests.emit({ kind: "fitSelection" });
  };
  return (
    <Show when={groups().length} fallback={<p class="problems-empty">No problems found.</p>}>
      <div class="problems">
        {/* Keyed by group and by problem: every evaluation makes the problems anew, and the
            rows that are still there stay as they are (hundreds of them). */}
        <For each={groups()} keyed={([kind]) => kind}>
          {(group) => (
            <section>
              <h4>
                {PROBLEM_GROUPS[group()[0]]} <span class="problems-count">{group()[1].length}</span>
                <Show when={group()[0] === "hint"}>
                  <button
                    type="button"
                    class="problems-more"
                    onClick={() =>
                      void import("../dialogs/hints.tsx").then((m) => m.openHints(session))
                    }
                  >
                    Choose hints…
                  </button>
                </Show>
              </h4>
              <ul>
                <For each={group()[1]} keyed={(p) => p.id}>
                  {(p) => (
                    <li>
                      <button
                        type="button"
                        class={["problem", p().severity]}
                        onClick={() => open(p())}
                        data-tip="Select and zoom to it"
                      >
                        <span class="problem-icon" aria-hidden="true">
                          {ICONS[p().severity]}
                        </span>
                        {p().message}
                      </button>
                      <Show when={p().severity === "hint"}>
                        <button
                          type="button"
                          class="problem-dismiss"
                          data-tip="Don't show this one again"
                          aria-label={`Dismiss: ${p().message}`}
                          onClick={() => store.dispatch(changeHints, { dismiss: p().id })}
                        >
                          Dismiss
                        </button>
                      </Show>
                    </li>
                  )}
                </For>
              </ul>
            </section>
          )}
        </For>
      </div>
    </Show>
  );
}
