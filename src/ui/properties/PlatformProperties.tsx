/** A porch, a deck or a balcony [SITE-07]. */

import { Show, useContext } from "solid-js";
import type { SelItem } from "../../app/selection.ts";
import { SessionContext } from "../../app/session.ts";
import { type PlatformChange, updatePlatform } from "../../commands/platforms.ts";
import { addRoof } from "../../commands/roofs.ts";
import { COLUMNS, PLATFORMS } from "../../data/platforms.ts";
import { spots } from "../../derive/features.ts";
import { platformPlans } from "../../derive/platforms.ts";
import { polygonArea } from "../../derive/wallGraph.ts";
import { formatArea } from "../../model/format.ts";
import { newId } from "../../model/ids.ts";
import { COLUMN_STYLES, type ColumnStyle, PLATFORM_KINDS } from "../../model/types.ts";
import { roofOver } from "../../tools/platform.ts";
import { MeasureInput } from "../measure/MeasureInput.tsx";
import { Check, Choice, Row, Section, TextField, useEdit } from "./fields.tsx";

export function PlatformProperties(props: { item: Extract<SelItem, { kind: "platform" }> }) {
  const { place } = useContext(SessionContext);
  const edit = useEdit();
  const building = () => place().variant.buildings[props.item.building];
  const platform = () => building()?.platforms[props.item.id];
  const covered = () => {
    const b = building();
    const plan = b && platformPlans(b).get(props.item.id);
    return !!plan && (plan.ceiling !== undefined || plan.columns.length > 0);
  };
  const args = (change: PlatformChange) => ({
    building: props.item.building,
    id: props.item.id,
    change,
  });
  const run = (change: PlatformChange) => edit.run(updatePlatform, args(change));
  const measure = (value: number, change: (v: number) => PlatformChange) => ({
    value,
    onPreview: (v: number) => edit.preview(updatePlatform, args(change(v))),
    onCommit: (v: number) => run(change(v)),
    onCancel: edit.cancel,
  });
  return (
    <Show when={platform()}>
      {(p) => (
        <>
          <Section title={PLATFORMS[p().kind].name}>
            <Row label="Name">
              <TextField
                label="Name"
                value={p().name}
                onCommit={(name) => name.trim() && run({ name: name.trim() })}
              />
            </Row>
            <Row label="Kind" hint="A porch has a wall down to the ground, and a deck has posts">
              <Choice
                label="Kind"
                value={p().kind}
                options={PLATFORM_KINDS.map((value) => ({ value, label: PLATFORMS[value].name }))}
                onChange={(kind) => run({ kind, thickness: PLATFORMS[kind].thickness })}
              />
            </Row>
            <Row label="Floor" hint="Above the floor indoors. Below it is less than zero">
              <MeasureInput
                label="Floor"
                kind="height"
                signed
                {...measure(p().z, (z) => ({ z }))}
              />
            </Row>
            <Row label="Area">
              <span class="prop-readonly">
                {formatArea(Math.abs(polygonArea(spots(p().points))))}
              </span>
            </Row>
            <Row label="Railing">
              <Check
                label="Railing"
                checked={p().railing}
                onChange={(railing) => run({ railing })}
              />
            </Row>
          </Section>
          <Section title="Columns">
            <Row label="Style" hint="They reach up to the roof or the balcony over them">
              <Choice
                label="Style"
                value={p().columns?.style ?? "none"}
                options={[
                  { value: "none" as const, label: "None" },
                  ...COLUMN_STYLES.map((value) => ({ value, label: COLUMNS[value].name })),
                ]}
                onChange={(style: ColumnStyle | "none") =>
                  run({
                    columns:
                      style === "none"
                        ? null
                        : {
                            style,
                            width: COLUMNS[style].width,
                            spacing: p().columns?.spacing ?? PLATFORMS[p().kind].columns.spacing,
                          },
                  })
                }
              />
            </Row>
            <Show when={p().columns}>
              {(c) => (
                <>
                  <Row label="Width">
                    <MeasureInput
                      label="Column width"
                      kind="thickness"
                      min={3}
                      {...measure(c().width, (width) => ({ columns: { ...c(), width } }))}
                    />
                  </Row>
                  <Row label="Apart" hint="At most this far, from middle to middle">
                    <MeasureInput
                      label="Apart"
                      kind="room"
                      min={24}
                      {...measure(c().spacing, (spacing) => ({ columns: { ...c(), spacing } }))}
                    />
                  </Row>
                </>
              )}
            </Show>
            <Show when={!covered() && p().kind !== "balcony"}>
              <Row label="">
                <button
                  type="button"
                  class="prop-button"
                  onClick={() => {
                    const b = building();
                    if (b)
                      edit.run(addRoof, {
                        building: props.item.building,
                        id: newId(),
                        roof: roofOver(b, p().level, p().points, "shed"),
                      });
                  }}
                >
                  Put a roof over it
                </button>
              </Row>
            </Show>
          </Section>
        </>
      )}
    </Show>
  );
}
