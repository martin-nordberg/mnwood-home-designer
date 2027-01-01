/** The color schemes, and what the active one gives each role [COLOR-09, COLOR-10]. */

import { For, onCleanup, Show, useContext } from "solid-js";
import { SessionContext } from "../../app/session.ts";
import { paint } from "../../commands/finishes.ts";
import {
  addScheme,
  deleteScheme,
  renameScheme,
  type SchemeSide,
  useScheme as switchScheme,
} from "../../commands/schemes.ts";
import { ROLES } from "../../data/looks.ts";
import { newId } from "../../model/ids.ts";
import { uniqueName } from "../../model/paint.ts";
import { EXTERIOR_ROLES, INTERIOR_ROLES, type Role } from "../../model/types.ts";
import { FinishField } from "./FinishField.tsx";
import { Accordion, Row, TextField, useEdit } from "./fields.tsx";

/** Nothing has these yet. */
const LATER: readonly Role[] = ["siding2", "shutter", "deck"];
const ROLES_OF: Record<SchemeSide, readonly Role[]> = {
  interior: INTERIOR_ROLES,
  exterior: EXTERIOR_ROLES.filter((r) => !LATER.includes(r)),
};

export function SchemePane(props: { side: SchemeSide }) {
  const { place, ui, store } = useContext(SessionContext);
  const edit = useEdit();
  const set = () => place().variant.schemes[props.side];
  const active = () => set().schemes[set().active];
  const at = () => ({ side: props.side, id: set().active });
  const name = (n: string) =>
    uniqueName(
      n,
      Object.values(set().schemes).map((s) => s.name),
    );
  /** The first few colors of a scheme, to know it by. */
  const colors = (id: string) =>
    Object.values(set().schemes[id]?.finishes ?? {})
      .flatMap((f) => (f?.kind === "paint" ? [store.model().colors[f.color]?.hex ?? ""] : []))
      .slice(0, 5);
  onCleanup(() => ui.setSchemeTrial(undefined));
  return (
    <Accordion title={props.side === "interior" ? "Indoor colors" : "Outdoor colors"}>
      <div class="scheme-list">
        <For each={set().order}>
          {(id) => (
            <button
              type="button"
              class={["paint-current", { chosen: set().active === id }]}
              aria-pressed={set().active === id ? "true" : "false"}
              data-tip="Point at it to see the house in it"
              onPointerEnter={() => ui.setSchemeTrial({ side: props.side, id })}
              onPointerLeave={() => ui.setSchemeTrial(undefined)}
              onClick={() =>
                set().active !== id && edit.run(switchScheme, { side: props.side, id })
              }
            >
              <span class="paint-name">{set().schemes[id]?.name}</span>
              <span class="scheme-colors">
                <For each={colors(id)}>{(c) => <i style={{ background: c }} />}</For>
              </span>
            </button>
          )}
        </For>
      </div>
      <div class="scheme-buttons">
        <button
          type="button"
          class="prop-button"
          data-tip="A copy of this scheme, to change"
          onClick={() =>
            edit.run(addScheme, {
              side: props.side,
              id: newId(),
              name: name(`Scheme ${set().order.length + 1}`),
            })
          }
        >
          New scheme
        </button>
        <Show when={set().order.length > 1}>
          <button type="button" class="prop-button" onClick={() => edit.run(deleteScheme, at())}>
            Delete
          </button>
        </Show>
      </div>
      <Row label="Name">
        <TextField
          label={`Name of the ${props.side === "interior" ? "indoor" : "outdoor"} scheme`}
          value={active()?.name ?? ""}
          onCommit={(n) => edit.run(renameScheme, { ...at(), name: n })}
        />
      </Row>
      <For each={ROLES_OF[props.side]}>
        {(role) => (
          <FinishField
            role={role}
            label={ROLES[role].name}
            value={active()?.finishes[role]}
            usual={ROLES[role].base}
            usualName="Usual color"
            onChange={(b) => edit.run(paint, { targets: [{ kind: "role", role }], ...b })}
          />
        )}
      </For>
    </Accordion>
  );
}
