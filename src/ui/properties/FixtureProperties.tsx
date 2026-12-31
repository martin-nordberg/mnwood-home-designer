/** Properties of a fixture [FIX-05]. */

import { For } from "solid-js";
import { paint } from "../../commands/finishes.ts";
import { updateItem } from "../../commands/items.ts";
import { FIXTURES } from "../../data/fixtures.ts";
import { ROLES } from "../../data/looks.ts";
import { paintable } from "../../derive/fixturePieces.ts";
import { itemAxes } from "../../derive/items.ts";
import type { Fixture, FixtureKind } from "../../model/types.ts";
import { MeasureInput } from "../measure/MeasureInput.tsx";
import type { ItemAt } from "./CabinetProperties.tsx";
import { FinishField } from "./FinishField.tsx";
import { FixtureOptions } from "./FixtureOptions.tsx";
import { NumberField, Row, Section, TextField, useEdit } from "./fields.tsx";

export function FixtureProperties(props: { at: ItemAt; item: Fixture }) {
  const edit = useEdit();
  const f = () => props.item;
  const change = (c: Partial<Fixture>, label = "Change fixture") =>
    edit.run(updateItem, { ...props.at, change: c, label });
  /** Its back stays where it is. */
  const deep = (depth: number) => {
    const { v } = itemAxes(f());
    const by = (f().depth - depth) / 2;
    change({ depth, x: f().x + v[0] * by, y: f().y + v[1] * by });
  };
  const size = (label: string, value: number, onCommit: (v: number) => void, min = 1) => (
    <Row label={label}>
      <MeasureInput
        label={label}
        kind="opening"
        slider={false}
        limit={{ min, max: 240 }}
        value={value}
        onCommit={onCommit}
      />
    </Row>
  );
  return (
    <>
      <Section title={FIXTURES[f().kind].name}>
        <Row label="Name">
          <TextField label="Name" value={f().name} onCommit={(name) => change({ name })} />
        </Row>
        <Row label="What">
          <select
            class="prop-select"
            aria-label="What"
            onChange={(e) => {
              const kind = e.currentTarget.value as FixtureKind;
              const { name, width, depth, height, z = 0 } = FIXTURES[kind];
              const own = f().name !== FIXTURES[f().kind].name;
              change({ kind, width, depth, height, z, ...(own ? {} : { name }) });
            }}
          >
            <FixtureOptions chosen={f().kind} />
          </select>
        </Row>
        {size("Width", f().width, (width) => change({ width }))}
        {size("Depth", f().depth, deep)}
        {size("Height", f().height, (height) => change({ height }))}
        {size("Over the floor", f().z, (z) => change({ z }), 0)}
        <Row label="Turned">
          <NumberField
            label="Turned"
            value={f().angle}
            min={-360}
            max={360}
            unit="°"
            onCommit={(angle) => change({ angle }, "Turn fixture")}
          />
        </Row>
      </Section>
      <Section title="Colors">
        <For each={paintable(f())}>
          {([part, label, role]) => (
            <FinishField
              label={label}
              role={role}
              value={f().finishes?.[part]}
              usual={ROLES[role].base}
              usualName="As the room"
              onChange={(b) => {
                const { id, ...at } = props.at;
                const own = { kind: "item" as const, id, key: part };
                edit.run(paint, { targets: [{ kind: "own", ...at, own }], ...b });
              }}
            />
          )}
        </For>
      </Section>
    </>
  );
}
