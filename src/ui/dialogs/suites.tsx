/** Suites: which rooms are whose, and how large each is [SUITE-02, SUITE-03]. */

import { For, Show } from "solid-js";
import type { Session } from "../../app/session.ts";
import { addSuite, assignSuite, changeSuite, deleteSuite } from "../../commands/suites.ts";
import { nextSuite, TINT_NAMES } from "../../data/suites.ts";
import { allRooms, suiteAreas, suiteOf } from "../../derive/suites.ts";
import { formatArea } from "../../model/format.ts";
import { newId } from "../../model/ids.ts";
import type { SuiteTint } from "../../model/types.ts";
import { SuiteChoice } from "../properties/SuiteChoice.tsx";

function SuitesForm(props: { session: Session }) {
  const { place, store } = props.session;
  const variant = () => place().variant;
  const suites = () => Object.entries(variant().suites ?? {});
  const areas = () => suiteAreas(variant());
  const area = (key: string) => formatArea(areas().get(key) ?? 0);
  /** By building and level, the top first, as in the tree. */
  const groups = () => {
    const out = new Map<string, ReturnType<typeof allRooms>>();
    for (const r of allRooms(variant())) {
      const l = r.b.levels[r.level];
      const key = variant().buildingOrder.length > 1 ? `${r.b.name}, ${l?.name}` : (l?.name ?? "");
      out.set(key, [...(out.get(key) ?? []), r]);
    }
    return [...out].reverse();
  };
  return (
    <div class="suites">
      <table class="suites-list">
        <tbody>
          <For each={suites()} keyed={([id]) => id}>
            {(entry) => {
              const id = () => entry()[0];
              const s = () => entry()[1];
              return (
                <tr>
                  <td>
                    <span class={["suite-dot", `suite-${s().tint}`]} aria-hidden="true" />
                  </td>
                  <td>
                    <input
                      type="text"
                      class="prop-text"
                      aria-label="Suite's name"
                      value={s().name}
                      onChange={(e) => {
                        const name = e.currentTarget.value.trim();
                        if (name) store.dispatch(changeSuite, { id: id(), change: { name } });
                        else e.currentTarget.value = s().name;
                      }}
                    />
                  </td>
                  <td>
                    <select
                      class="prop-select"
                      aria-label={`Color of ${s().name}`}
                      onChange={(e) =>
                        store.dispatch(changeSuite, {
                          id: id(),
                          change: { tint: e.currentTarget.value as SuiteTint },
                        })
                      }
                    >
                      <For each={Object.entries(TINT_NAMES)}>
                        {([tint, name]) => (
                          <option value={tint} selected={tint === s().tint}>
                            {name}
                          </option>
                        )}
                      </For>
                    </select>
                  </td>
                  <td class="suites-area">{area(id())}</td>
                  <td>
                    <button
                      type="button"
                      aria-label={`Delete ${s().name}`}
                      onClick={() => store.dispatch(deleteSuite, { id: id() })}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              );
            }}
          </For>
          <Show when={suites().length}>
            <tr>
              <td>
                <span class="suite-dot suite-shared" aria-hidden="true" />
              </td>
              <td colspan="2">Shared</td>
              <td class="suites-area">{area("shared")}</td>
              <td />
            </tr>
            <tr>
              <td />
              <td colspan="2">In none</td>
              <td class="suites-area">{area("")}</td>
              <td />
            </tr>
          </Show>
        </tbody>
      </table>
      <button
        type="button"
        onClick={() =>
          store.dispatch(addSuite, {
            id: newId(),
            suite: nextSuite(suites().map(([, s]) => s)),
          })
        }
      >
        Add suite
      </button>
      <Show when={suites().length}>
        <For each={groups()} keyed={([name]) => name}>
          {(group) => (
            <section>
              <h3>{group()[0]}</h3>
              <For each={group()[1]} keyed={(r) => r.key}>
                {(r) => (
                  <div class="pref-row">
                    <span>{r().room.name}</span>
                    <SuiteChoice
                      label={`Suite of ${r().room.name}`}
                      suites={suites()}
                      value={suiteOf(variant(), r().room)}
                      onChange={(suite) => {
                        const { building, level, id } = r();
                        store.dispatch(assignSuite, { rooms: [{ building, level, id }], suite });
                      }}
                    />
                  </div>
                )}
              </For>
            </section>
          )}
        </For>
      </Show>
    </div>
  );
}

export const openSuites = (session: Session): Promise<string> =>
  session.dialogs.ask({
    title: "Suites",
    message:
      "Parts of the home for different people, such as an in-law suite. Shared rooms belong to all of them. Hints tell what a suite is missing.",
    body: () => <SuitesForm session={session} />,
    buttons: [{ label: "Done", value: "done", primary: true }],
    dismissValue: "done",
  });
