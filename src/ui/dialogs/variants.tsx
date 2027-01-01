/** The design's variants, and taking over parts of one into another [FILE-08]. */

import { createSignal, For, Show } from "solid-js";
import { freeName } from "../../app/actions.ts";
import type { Session } from "../../app/session.ts";
import {
  addVariant,
  bringParts,
  deleteVariant,
  duplicateVariant,
  renameVariant,
  type VariantPart,
} from "../../commands/variants.ts";
import { suiteAreas } from "../../derive/suites.ts";
import { formatArea } from "../../model/format.ts";
import { newId } from "../../model/ids.ts";
import type { Variant, VariantId } from "../../model/types.ts";

const PARTS: [VariantPart, string][] = [
  ["site", "The site: its lot, ground and garden"],
  ["interior", "Indoor color schemes"],
  ["exterior", "Outdoor color schemes"],
  ["routines", "Daily routines"],
];

const areaOf = (v: Variant) => [...suiteAreas(v).values()].reduce((sum, a) => sum + a, 0);

function VariantsForm(props: { session: Session }) {
  const { store, ui } = props.session;
  const list = () =>
    store.model().variantOrder.flatMap((id): [VariantId, Variant][] => {
      const v = store.model().variants[id];
      return v ? [[id, v]] : [];
    });
  const names = () => list().map(([, v]) => v.name);
  const others = () => list().filter(([id]) => id !== store.variant());
  const [chosen, setChosen] = createSignal<VariantId | undefined>(undefined);
  const from = () => others().find(([id]) => id === chosen()) ?? others()[0];
  const [buildings, setBuildings] = createSignal<ReadonlySet<string>>(new Set());
  const [parts, setParts] = createSignal<ReadonlySet<VariantPart>>(new Set());
  const toggled = <T,>(set: ReadonlySet<T>, x: T, on: boolean) => {
    const next = new Set(set);
    if (on) next.add(x);
    else next.delete(x);
    return next;
  };
  const report = (r: { ok: boolean; error?: string }) => {
    if (!r.ok && r.error) ui.notify(r.error, "error");
    return r.ok;
  };
  const here = () => store.model().variants[store.variant()];
  const wanted = () => {
    const [id, v] = from() ?? [];
    return id && v
      ? { from: id, buildings: [...buildings()].filter((b) => v.buildings[b]), parts: [...parts()] }
      : undefined;
  };
  return (
    <div class="variants">
      <table class="suites-list">
        <tbody>
          <For each={list()} keyed={([id]) => id}>
            {(entry) => {
              const id = () => entry()[0];
              const v = () => entry()[1];
              return (
                <tr>
                  <td>
                    <input
                      type="radio"
                      name="variant"
                      aria-label={`Show ${v().name}`}
                      checked={id() === store.variant()}
                      onChange={() => store.switchVariant(id())}
                    />
                  </td>
                  <td>
                    <input
                      type="text"
                      class="prop-text"
                      aria-label="Variant's name"
                      value={v().name}
                      onChange={(e) => {
                        const name = e.currentTarget.value.trim();
                        if (name) report(store.dispatch(renameVariant, { id: id(), name }));
                        else e.currentTarget.value = v().name;
                      }}
                    />
                  </td>
                  <td class="suites-area">{formatArea(areaOf(v()))}</td>
                  <td>
                    <button
                      type="button"
                      aria-label={`Duplicate ${v().name}`}
                      onClick={() =>
                        report(
                          store.dispatch(duplicateVariant, {
                            from: id(),
                            id: newId(),
                            name: freeName(`${v().name} copy`, names()),
                          }),
                        )
                      }
                    >
                      Duplicate
                    </button>
                  </td>
                  <td>
                    <button
                      type="button"
                      aria-label={`Delete ${v().name}`}
                      disabled={list().length < 2}
                      onClick={() => report(store.dispatch(deleteVariant, { id: id() }))}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              );
            }}
          </For>
        </tbody>
      </table>
      <button
        type="button"
        onClick={() =>
          report(
            store.dispatch(addVariant, {
              id: newId(),
              name: freeName(`Variant ${list().length + 1}`, names()),
            }),
          )
        }
      >
        Add an empty one
      </button>
      <Show when={from()}>
        {(source) => (
          <section>
            <h3>Bring into {here()?.name}</h3>
            <label class="pref-row">
              <span>From</span>
              <select
                class="prop-select"
                aria-label="From"
                onChange={(e) => setChosen(e.currentTarget.value)}
              >
                <For each={others()} keyed={([id]) => id}>
                  {(o) => (
                    <option value={o()[0]} selected={o()[0] === source()[0]}>
                      {o()[1].name}
                    </option>
                  )}
                </For>
              </select>
            </label>
            <For each={source()[1].buildingOrder}>
              {(id) => (
                <label class="prop-check">
                  <input
                    type="checkbox"
                    checked={buildings().has(id)}
                    onChange={(e) => setBuildings((s) => toggled(s, id, e.currentTarget.checked))}
                  />
                  {source()[1].buildings[id]?.name}
                  {here()?.buildings[id]
                    ? `, in place of ${here()?.buildings[id]?.name}`
                    : ", besides what’s here"}
                </label>
              )}
            </For>
            <For each={PARTS}>
              {([part, name]) => (
                <label class="prop-check">
                  <input
                    type="checkbox"
                    checked={parts().has(part)}
                    onChange={(e) => setParts((s) => toggled(s, part, e.currentTarget.checked))}
                  />
                  {name}
                </label>
              )}
            </For>
            <button
              type="button"
              disabled={!wanted()?.buildings.length && !wanted()?.parts.length}
              onClick={() => {
                const w = wanted();
                if (!w || !report(store.dispatch(bringParts, w))) return;
                setBuildings(new Set<string>());
                setParts(new Set<VariantPart>());
                ui.notify(`Brought in from ${source()[1].name}`);
              }}
            >
              Bring in
            </button>
          </section>
        )}
      </Show>
    </div>
  );
}

export const openVariants = (session: Session): Promise<string> =>
  session.dialogs.ask({
    title: "Variants",
    message:
      "Each variant is a complete design of its own. Rooms, walls and cabinets can be copied in one and pasted in another; Enter puts them right where they were.",
    body: () => <VariantsForm session={session} />,
    buttons: [{ label: "Done", value: "done", primary: true }],
    dismissValue: "done",
  });
