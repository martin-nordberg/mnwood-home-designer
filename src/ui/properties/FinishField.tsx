/** A finish to choose or take away: a room's walls, a scheme's trim [COLOR-03, COLOR-04]. */

import { createSignal, For, Show, useContext } from "solid-js";
import { type Brush, finishName, paintBrush } from "../../app/painting.ts";
import { SessionContext } from "../../app/session.ts";
import { paint } from "../../commands/finishes.ts";
import { floorRole, ROLES } from "../../data/looks.ts";
import { groupOf, MATERIALS } from "../../data/materials.ts";
import { colorOf, lookOf, surfaceColor } from "../../derive/finishes.ts";
import { levelGraph } from "../../derive/levelGraph.ts";
import { roomOf } from "../../derive/pieces.ts";
import type { Finish, Level, Role, Room, Wall } from "../../model/types.ts";
import { Choice, Row, useEdit } from "./fields.tsx";
import { PaintPicker } from "./PaintPicker.tsx";
import { TreatmentFields } from "./TreatmentFields.tsx";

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
  const current = () => (props.value && "color" in props.value ? props.value.color : undefined);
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
              data-tip="Back to the usual color"
              aria-label={`${props.label}: back to the usual color`}
              onClick={() => props.onChange({})}
            >
              ×
            </button>
          </Show>
        </div>
      </Row>
      <Show when={open() && coverings(props.role)}>
        {(list) => (
          <Row label="Made of" hint="Another siding keeps the color">
            <Choice
              label={`${props.label}: made of`}
              value={
                (props.value?.kind === "material"
                  ? props.value.id
                  : props.role && ROLES[props.role].material) ?? ""
              }
              options={list()}
              onChange={(id) => props.onChange({ finish: { kind: "material", id } })}
            />
          </Row>
        )}
      </Show>
      <Show when={open()}>
        <PaintPicker
          current={current()}
          onPick={(c) => {
            palettes.used(c);
            props.onChange(paintBrush(c));
          }}
          material={{
            current: props.value?.kind === "material" ? props.value.id : undefined,
            // Siding has a list of its own.
            first: coverings(props.role) ? undefined : groupOf(props.role),
            onPick: (id) => props.onChange({ finish: { kind: "material", id } }),
          }}
        />
      </Show>
    </>
  );
}

/** What siding can be. */
function coverings(role: Role | undefined) {
  if (role !== "siding" && role !== "siding2") return undefined;
  return MATERIALS.filter(
    (m) => m.group === "siding" || (m.group === "stone" && /brick|stone/.test(m.id)),
  ).map((m) => ({ value: m.id, label: m.name }));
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

/** What a wall has of its own on each side: its paint, and what's on it [COLOR-03, TRIM-04]. */
export function WallSides(props: {
  at: { building: string; level: string; id: string };
  level: Level | undefined;
  wall: Wall;
}) {
  const { store, place } = useContext(SessionContext);
  const edit = useEdit();
  /** The rooms beside it. Tees can make it several on one side. */
  const sides = () => {
    const { level } = props;
    if (!level || props.wall.kind === "divider") return [];
    const { segments, rooms } = levelGraph(level);
    const out: { side: "left" | "right"; id?: string; room?: Room }[] = [];
    for (const s of segments.filter((x) => x.wall === props.at.id))
      for (const side of ["left", "right"] as const) {
        const named = roomOf(level, rooms[side === "left" ? s.leftRoom : s.rightRoom]);
        const id = named?.id;
        if (!out.some((o) => o.side === side && o.id === id)) out.push({ side, ...named });
      }
    return out;
  };
  const look = () => lookOf(place().variant, store.model().colors);
  return (
    <For each={sides()}>
      {({ side, id, room }) => {
        const key = id ? `${side}/${id}` : side;
        const role: Role = id ? "wall" : "siding";
        const usual = () =>
          surfaceColor(
            {
              base: ROLES[role].base,
              role,
              ...(room?.finishes?.wall ? { set: room.finishes.wall } : {}),
            },
            look(),
          );
        const name = room ? room.name || "Room" : "Outside";
        return (
          <>
            <h3>{name}</h3>
            <FinishField
              label={id ? "Color" : "Siding"}
              role={role}
              value={props.wall.finishes?.[key]}
              usual={usual()}
              usualName={id ? "As the room" : "As the scheme"}
              onChange={(b) =>
                edit.run(paint, {
                  targets: [
                    {
                      kind: "own",
                      building: props.at.building,
                      level: props.at.level,
                      own: { kind: "wall", id: props.at.id, key },
                    },
                  ],
                  ...b,
                })
              }
            />
            <Show when={id}>
              {(room) => (
                <TreatmentFields
                  label="On the wall"
                  at={{
                    building: props.at.building,
                    level: props.at.level,
                    room: room(),
                    wall: props.at.id,
                  }}
                  own={props.wall.treatments?.[room()]}
                />
              )}
            </Show>
          </>
        );
      }}
    </For>
  );
}
