/** A finish to choose or take away: a room's walls, a scheme's trim [COLOR-03, COLOR-04]. */

import { createSignal, For, Show, useContext } from "solid-js";
import { type Brush, finishName, paintBrush } from "../../app/painting.ts";
import { SessionContext } from "../../app/session.ts";
import { paint } from "../../commands/finishes.ts";
import { floorRole, ROLES } from "../../data/looks.ts";
import { groupOf } from "../../data/materials.ts";
import { colorOf, lookOf, surfaceColor } from "../../derive/finishes.ts";
import type { Finish, Role, Room } from "../../model/types.ts";
import { Row, useEdit } from "./fields.tsx";
import { PaintPicker } from "./PaintPicker.tsx";

export function FinishField(props: {
  label: string;
  role?: Role;
  value: Finish | undefined;
  /** What it is without one. */
  usual: string;
  usualName: string;
  hint?: string;
  onChange: (b: Brush) => void;
}) {
  const { store, place, palettes } = useContext(SessionContext);
  const [open, setOpen] = createSignal(false);
  const colors = () => store.model().colors;
  const shown = () => colorOf(props.value, lookOf(place().variant, colors())) ?? props.usual;
  const name = () => (props.value ? finishName(props.value, colors()) : props.usualName);
  const current = () => (props.value?.kind === "paint" ? props.value.color : undefined);
  return (
    <>
      <Row label={props.label} hint={props.hint}>
        <div class="finish-line">
          <button
            type="button"
            class="paint-current"
            aria-expanded={open() ? "true" : "false"}
            aria-label={`${props.label}: ${name()}`}
            onClick={() => setOpen(!open())}
          >
            <span class="swatch" style={{ background: shown() }} />
            <span class="paint-name">{name()}</span>
          </button>
          <Show when={props.value}>
            <button
              type="button"
              class="side-button"
              title="Back to the usual color"
              aria-label={`${props.label}: back to the usual color`}
              onClick={() => props.onChange({})}
            >
              ×
            </button>
          </Show>
        </div>
      </Row>
      <Show when={open()}>
        <PaintPicker
          current={current()}
          onPick={(c) => {
            palettes.used(c);
            props.onChange(paintBrush(c));
          }}
          material={{
            current: props.value?.kind === "material" ? props.value.id : undefined,
            first: groupOf(props.role),
            onPick: (id) => props.onChange({ finish: { kind: "material", id } }),
          }}
        />
      </Show>
    </>
  );
}

/** What a room has instead of the scheme's colors. */
export function RoomColors(props: {
  at: { building: string; level: string; id: string };
  room: Room;
}) {
  const { store, place } = useContext(SessionContext);
  const edit = useEdit();
  const roles = (): Role[] => ["wall", "ceiling", floorRole(props.room.use), "trim", "door"];
  const usual = (role: Role) =>
    surfaceColor({ base: ROLES[role].base, role }, lookOf(place().variant, store.model().colors));
  const names: Partial<Record<Role, string>> = {
    floor: "Floor",
    wetFloor: "Floor",
    workFloor: "Floor",
    ceiling: "Ceiling",
  };
  return (
    <>
      <h3>Colors</h3>
      <For each={roles()}>
        {(role) => (
          <FinishField
            role={role}
            label={names[role] ?? ROLES[role].name}
            value={props.room.finishes?.[role]}
            usual={usual(role)}
            usualName="As the scheme"
            onChange={(b) =>
              edit.run(paint, { targets: [{ kind: "room", ...props.at, role }], ...b })
            }
          />
        )}
      </For>
    </>
  );
}
