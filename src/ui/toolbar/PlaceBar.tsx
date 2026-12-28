/** What's being edited: the variant, building and level [UI-04]. */

import { For, useContext } from "solid-js";
import { SessionContext } from "../../app/session.ts";

function Pick(props: {
  label: string;
  value: string | undefined;
  options: { id: string; name: string }[];
  onPick: (id: string) => void;
}) {
  return (
    <label class="place-pick">
      <span>{props.label}</span>
      <select
        aria-label={props.label}
        disabled={props.options.length === 0}
        onChange={(e) => props.onPick(e.currentTarget.value)}
      >
        <For each={props.options} keyed={(o) => o.id}>
          {(o) => (
            <option value={o().id} selected={o().id === props.value}>
              {o().name}
            </option>
          )}
        </For>
      </select>
    </label>
  );
}

export function PlaceBar() {
  const { store, ui, place } = useContext(SessionContext);
  const named = <T extends { name: string }>(order: string[], items: Record<string, T>) =>
    order.map((id) => ({ id, name: items[id]?.name ?? "" }));
  const levels = () => {
    const b = place().building;
    return b ? named(b.levelOrder, b.levels).reverse() : [];
  };
  return (
    // biome-ignore lint/a11y/useSemanticElements: a group of controls, not a form's fieldset
    <div class="place-bar" role="group" aria-label="Editing">
      <Pick
        label="Variant"
        value={place().variantId}
        options={named(store.model().variantOrder, store.model().variants)}
        onPick={(id) => store.switchVariant(id)}
      />
      <Pick
        label="Building"
        value={place().buildingId}
        options={named(place().variant.buildingOrder, place().variant.buildings)}
        onPick={(id) => ui.choose(id)}
      />
      <Pick
        label="Level"
        value={place().levelId}
        options={levels()}
        onPick={(id) => {
          const b = place().buildingId;
          if (b) ui.choose(b, id);
        }}
      />
    </div>
  );
}
