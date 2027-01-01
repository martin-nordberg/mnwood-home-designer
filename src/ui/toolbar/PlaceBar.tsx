/** What's being edited: the variant, building and level [UI-04]. */

import { For, useContext } from "solid-js";
import { SessionContext } from "../../app/session.ts";
import { goToSite } from "../../app/site.ts";

/** In the list of buildings. Theirs are longer. */
const SITE = "site";

function Pick(props: {
  label: string;
  hint: string;
  value: string | undefined;
  options: { id: string; name: string }[];
  onPick: (id: string) => void;
}) {
  return (
    <label class="place-pick" data-tip={props.hint}>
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
  const session = useContext(SessionContext);
  const { store, ui, place } = session;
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
        hint="Another version of the whole design. The Edit menu makes and removes them"
        value={place().variantId}
        options={named(store.model().variantOrder, store.model().variants)}
        onPick={(id) => store.switchVariant(id)}
      />
      <Pick
        label="Building"
        hint="The building you're drawing, or the site with all of them"
        value={place().site ? SITE : place().buildingId}
        options={[
          ...named(place().variant.buildingOrder, place().variant.buildings),
          { id: SITE, name: "Site plan" },
        ]}
        onPick={(id) => (id === SITE ? goToSite(session) : ui.choose(id))}
      />
      <Pick
        label="Level"
        hint="The level the plan shows (Page Up, Page Down)"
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
