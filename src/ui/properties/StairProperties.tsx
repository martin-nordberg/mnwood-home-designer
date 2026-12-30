/** Properties of stairs [STAIR-01, STAIR-06, UI-06]. */

import { createMemo, For, Show, useContext } from "solid-js";
import type { SelItem } from "../../app/selection.ts";
import { SessionContext } from "../../app/session.ts";
import { type StairChange, updateStair } from "../../commands/stairs.ts";
import { SIDE_NAMES, STAIR_NAMES } from "../../data/stairs.ts";
import { inStair, stairPlan } from "../../derive/stairs.ts";
import { formatLength } from "../../model/format.ts";
import { STAIR_SHAPES, STAIR_SIDES } from "../../model/types.ts";
import { MeasureInput } from "../measure/MeasureInput.tsx";
import { Check, Choice, NumberField, Row, Section, useEdit } from "./fields.tsx";

export function StairProperties(props: { item: Extract<SelItem, { kind: "stair" }> }) {
  const { place } = useContext(SessionContext);
  const edit = useEdit();
  const building = () => place().variant.buildings[props.item.building];
  const plan = createMemo(() => {
    const b = building();
    return b && stairPlan(b, props.item.id);
  });
  const args = (change: StairChange) => ({
    building: props.item.building,
    id: props.item.id,
    change,
  });
  const change = (c: StairChange) => edit.run(updateStair, args(c));
  const follows = () => building()?.stairs[props.item.id]?.under;
  /** A stair of the next level that this one could follow. */
  const above = () => {
    const [b, p] = [building(), plan()];
    if (!b || !p || p.to === undefined || p.stair.drop !== undefined) return undefined;
    const list = Object.keys(b.stairs).filter((id) => b.stairs[id]?.from === p.to);
    return (
      follows() ??
      list.find((id) => {
        const o = stairPlan(b, id);
        return o?.path.some((q) => inStair(q, p.outline));
      }) ??
      list[0]
    );
  };
  return (
    <Show when={plan()}>
      {(p) => (
        <Section title={p().stair.drop === undefined ? "Stairs" : "Outdoor steps"}>
          <Show when={p().stair.drop !== undefined}>
            <Row label="Down" hint="From the floor to the ground">
              <MeasureInput
                label="Down to the ground"
                kind="opening"
                value={p().stair.drop ?? 0}
                onPreview={(drop) => edit.preview(updateStair, args({ drop }))}
                onCommit={(drop) => change({ drop })}
                onCancel={edit.cancel}
              />
            </Row>
          </Show>
          <Show when={p().stair.drop === undefined}>
            <Row label="Shape">
              <Choice
                label="Shape"
                value={p().stair.shape}
                options={STAIR_SHAPES.map((value) => ({ value, label: STAIR_NAMES[value] }))}
                onChange={(shape) => change({ shape })}
              />
            </Row>
          </Show>
          <Show when={p().stair.shape !== "straight"}>
            <Row label="Turns" hint="Looking up the stairs">
              <Choice
                label="Turns"
                value={p().stair.turn}
                options={[
                  { value: "left", label: "Left" },
                  { value: "right", label: "Right" },
                ]}
                onChange={(turn) => change({ turn })}
              />
            </Row>
            <Row label="Landing" hint="How many steps up. The rest come after it">
              <NumberField
                label="Steps to the landing"
                value={p().flights[0]?.risers ?? 1}
                min={1}
                max={p().steps - 1}
                unit="steps"
                onCommit={(split) => change({ split: Math.round(split) })}
              />
            </Row>
          </Show>
          <Row label="Width">
            <MeasureInput
              label="Width"
              kind="opening"
              value={p().stair.width}
              quickPicks={[32, 36, 42, 48].map((value) => ({ value }))}
              onPreview={(width) => edit.preview(updateStair, args({ width }))}
              onCommit={(width) => change({ width })}
              onCancel={edit.cancel}
            />
          </Row>
          <Row label="Tread" hint="The depth of each step">
            <MeasureInput
              label="Tread"
              kind="thickness"
              value={p().stair.tread}
              quickPicks={[9, 10, 11].map((value) => ({ value }))}
              onPreview={(tread) => edit.preview(updateStair, args({ tread }))}
              onCommit={(tread) => change({ tread })}
              onCancel={edit.cancel}
            />
          </Row>
          <For each={["left", "right"] as const}>
            {(side) => (
              <Row
                label={side === "left" ? "Left side" : "Right side"}
                hint="Going up. Automatic has a railing where no wall stands beside it"
              >
                <Choice
                  label={side === "left" ? "Left side" : "Right side"}
                  value={p().stair.sides[side]}
                  options={STAIR_SIDES.map((value) => ({ value, label: SIDE_NAMES[value] }))}
                  onChange={(v) => change({ sides: { ...p().stair.sides, [side]: v } })}
                />
              </Row>
            )}
          </For>
          <Row label="Steps" hint="As many as the height between the floors needs">
            <span class="prop-readonly">
              {`${p().steps}, each ${formatLength(Math.round(p().rise * 16) / 16, "inches")}`}
            </span>
          </Row>
          <Show when={above() !== undefined}>
            <Row label="" hint="Takes its place and shape from the stairs on the level above">
              <Check
                label="Under the stairs above"
                checked={follows() !== undefined}
                onChange={(on) => change({ under: on ? above() : undefined })}
              />
            </Row>
          </Show>
        </Section>
      )}
    </Show>
  );
}
