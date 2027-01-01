/** Trim on the outside of a building [TRIM-06]. */

import { Show } from "solid-js";
import { setOutside } from "../../commands/trim.ts";
import {
  OUTSIDE_LIMITS,
  OUTSIDE_START,
  SHUTTER_NAMES,
  SURROUND_NAMES,
} from "../../data/outside.ts";
import { CASINGS, CROWNS, OUTSIDE_CASING, TRIM_LIMITS } from "../../data/profiles.ts";
import type { BuildingId, OutsideTrim, ShutterStyle, SurroundStyle } from "../../model/types.ts";
import { MeasureInput } from "../measure/MeasureInput.tsx";
import { Check, Choice, Row, useEdit } from "./fields.tsx";

const named = <T extends string>(names: Record<T, string>, none: string) => [
  { value: "none" as T | "none", label: none },
  ...(Object.entries(names) as [T, string][]).map(([value, label]) => ({ value, label })),
];
const profiles = (list: Record<string, { name: string }>) =>
  Object.entries(list).map(([value, p]) => ({ value, label: p.name }));

export function OutsideFields(props: { building: BuildingId; own: OutsideTrim | undefined }) {
  const edit = useEdit();
  const own = () => props.own ?? {};
  const casing = () => own().casing ?? OUTSIDE_CASING;
  const args = (change: Parameters<typeof setOutside.apply>[1]["change"]) => ({
    building: props.building,
    change,
  });
  const size = (
    label: string,
    value: number,
    limit: readonly [number, number],
    change: (v: number) => Parameters<typeof args>[0],
  ) => (
    <MeasureInput
      label={`${label} size`}
      kind="thickness"
      value={value}
      limit={{ min: limit[0], max: limit[1] }}
      onPreview={(v) => edit.preview(setOutside, args(change(v)))}
      onCommit={(v) => edit.run(setOutside, args(change(v)))}
      onCancel={edit.cancel}
    />
  );
  const Board = (p: { label: string; hint: string; what: "corners" | "base" | "belt" }) => (
    <>
      <Row label="" hint={p.hint}>
        <Check
          label={p.label}
          checked={!!own()[p.what]}
          onChange={(on) =>
            edit.run(setOutside, args({ [p.what]: on ? OUTSIDE_START[p.what] : null }))
          }
        />
      </Row>
      <Show when={own()[p.what]}>
        {(v) => (
          <Row label="Width">
            {size(p.label, v(), OUTSIDE_LIMITS[p.what], (x) => ({ [p.what]: x }))}
          </Row>
        )}
      </Show>
    </>
  );
  return (
    <>
      <Row label="Casings">
        <Choice
          label="Outside casings"
          value={casing().profile}
          options={profiles(CASINGS)}
          onChange={(profile) => edit.run(setOutside, args({ casing: { ...casing(), profile } }))}
        />
      </Row>
      <Row label="" hint="How wide">
        {size("Outside casings", casing().size, TRIM_LIMITS.casing, (x) => ({
          casing: { ...casing(), size: x },
        }))}
      </Row>
      <Board label="Corner boards" hint="Up the outside corners" what="corners" />
      <Board label="Water table" hint="A board at the foot of the first floor" what="base" />
      <Board label="Belt course" hint="A band between the floors" what="belt" />
      <Row label="" hint="A board under the eaves and along the gables">
        <Check
          label="Frieze"
          checked={!!own().frieze}
          onChange={(on) =>
            edit.run(setOutside, args({ frieze: on ? { ...OUTSIDE_START.frieze } : null }))
          }
        />
      </Row>
      <Show when={own().frieze}>
        {(f) => (
          <>
            <Row label="Height">
              {size("Frieze", f().size, OUTSIDE_LIMITS.frieze, (x) => ({
                frieze: { ...f(), size: x },
              }))}
            </Row>
            <Row label="Molding" hint="Where it meets the eave">
              <Choice
                label="Eave molding"
                value={f().molding}
                options={[{ value: "none", label: "None" }, ...profiles(CROWNS)]}
                onChange={(molding) => edit.run(setOutside, args({ frieze: { ...f(), molding } }))}
              />
            </Row>
            <Row label="">
              <Check
                label="Dentils"
                checked={!!f().dentils}
                onChange={(on) => {
                  const { dentils: _, ...rest } = f();
                  edit.run(setOutside, args({ frieze: on ? { ...rest, dentils: true } : rest }));
                }}
              />
            </Row>
          </>
        )}
      </Show>
      <Row label="Shutters" hint="On windows with room for them. Each window can differ">
        <Choice
          label="Shutters"
          value={own().shutters ?? "none"}
          options={named<ShutterStyle>(SHUTTER_NAMES, "None")}
          onChange={(v) => edit.run(setOutside, args({ shutters: v === "none" ? null : v }))}
        />
      </Row>
      <Row label="Front door" hint="What surrounds it, if it isn't under a porch roof">
        <Choice
          label="Entry surround"
          value={own().entry ?? "none"}
          options={named<SurroundStyle>(SURROUND_NAMES, "Casing only")}
          onChange={(v) => edit.run(setOutside, args({ entry: v === "none" ? null : v }))}
        />
      </Row>
    </>
  );
}
