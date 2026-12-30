/** Properties of dormers and chimneys [ROOF-04, ROOF-05, UI-06]. */

import { For, Show, useContext } from "solid-js";
import type { SelItem } from "../../app/selection.ts";
import { SessionContext } from "../../app/session.ts";
import { updateChimney, updateDormer } from "../../commands/roofParts.ts";
import { GRILLE_NAMES } from "../../data/openingStyles.ts";
import { openingKind } from "../../data/openings.ts";
import { chimneysOn, roofPlans } from "../../derive/roofs.ts";
import {
  type Chimney,
  DORMER_TYPES,
  type Dormer,
  type Grille,
  WINDOW_TYPES,
  type WindowType,
} from "../../model/types.ts";
import { MeasureInput } from "../measure/MeasureInput.tsx";
import { Choice, NumberField, Row, Section, useEdit } from "./fields.tsx";

const TYPES: Record<Dormer["type"], string> = { gable: "Gable", shed: "Shed", hip: "Hip" };

type Sizes = "width" | "height";

export function DormerProperties(props: { item: Extract<SelItem, { kind: "dormer" }> }) {
  const { place } = useContext(SessionContext);
  const edit = useEdit();
  const building = () => place().variant.buildings[props.item.building];
  const dormer = () => building()?.dormers[props.item.id];
  const problem = () => {
    const [b, d] = [building(), dormer()];
    const plan = b && d && roofPlans(b).get(d.roof);
    return plan?.dormers.find((x) => x.id === props.item.id)?.problem;
  };
  const args = (change: Partial<Omit<Dormer, "roof">>) => ({
    building: props.item.building,
    id: props.item.id,
    change,
  });
  return (
    <Show when={dormer()}>
      {(d) => {
        const size = (key: "width" | "wallHeight" | "up") => ({
          value: d()[key],
          onPreview: (v: number) => edit.preview(updateDormer, args({ [key]: v })),
          onCommit: (v: number) => edit.run(updateDormer, args({ [key]: v })),
          onCancel: edit.cancel,
        });
        const windows = (change: Partial<Dormer["windows"]>) =>
          args({ windows: { ...d().windows, ...change } });
        const pane = (key: Sizes) => ({
          value: d().windows[key],
          onPreview: (v: number) => edit.preview(updateDormer, windows({ [key]: v })),
          onCommit: (v: number) => edit.run(updateDormer, windows({ [key]: v })),
          onCancel: edit.cancel,
        });
        return (
          <>
            <Section title="Dormer">
              <Show when={problem()}>
                {(m) => <p class="prop-warning">There's a problem: {m()}.</p>}
              </Show>
              <Row label="Type">
                <Choice
                  label="Type"
                  value={d().type}
                  options={DORMER_TYPES.map((value) => ({ value, label: TYPES[value] }))}
                  onChange={(type) => edit.run(updateDormer, args({ type }))}
                />
              </Row>
              <Row label="Width">
                <MeasureInput label="Width" kind="room" min={24} {...size("width")} />
              </Row>
              <Row label="Wall height" hint="Of its front, above the roof it stands on">
                <MeasureInput label="Wall height" kind="opening" min={6} {...size("wallHeight")} />
              </Row>
              <Row label="Up the slope" hint="From the outside of the wall to its front">
                <MeasureInput label="Up the slope" kind="room" {...size("up")} />
              </Row>
              <Row label="Pitch" hint="How far its roof rises in 12 inches">
                <NumberField
                  label="Pitch"
                  value={d().pitch}
                  min={0.1}
                  max={60}
                  unit="in 12"
                  onCommit={(pitch) => edit.run(updateDormer, args({ pitch }))}
                />
              </Row>
            </Section>
            <Section title="Windows">
              <Row label="Number">
                <select
                  class="prop-select"
                  aria-label="Number"
                  onChange={(e) =>
                    edit.run(updateDormer, windows({ count: Number(e.currentTarget.value) }))
                  }
                >
                  <For each={[0, 1, 2, 3, 4, 5, 6]}>
                    {(n) => (
                      <option value={String(n)} selected={n === d().windows.count}>
                        {n || "None"}
                      </option>
                    )}
                  </For>
                </select>
              </Row>
              <Show when={d().windows.count}>
                <Row label="Type">
                  <Choice
                    label="Window type"
                    value={d().windows.type}
                    options={WINDOW_TYPES.map((value) => ({
                      value,
                      label: openingKind(value).name,
                    }))}
                    onChange={(type: WindowType) => edit.run(updateDormer, windows({ type }))}
                  />
                </Row>
                <Row label="Grille">
                  <select
                    class="prop-select"
                    aria-label="Grille"
                    onChange={(e) => {
                      const { grille: _, ...rest } = d().windows;
                      const grille = e.currentTarget.value as Grille | "";
                      edit.run(
                        updateDormer,
                        args({ windows: { ...rest, ...(grille ? { grille } : {}) } }),
                      );
                    }}
                  >
                    <option value="" selected={!d().windows.grille}>
                      None
                    </option>
                    <For each={Object.entries(GRILLE_NAMES)}>
                      {([value, name]) => (
                        <option value={value} selected={value === d().windows.grille}>
                          {name}
                        </option>
                      )}
                    </For>
                  </select>
                </Row>
                <Row label="Width">
                  <MeasureInput label="Window width" kind="opening" min={12} {...pane("width")} />
                </Row>
                <Row label="Height">
                  <MeasureInput label="Window height" kind="opening" min={12} {...pane("height")} />
                </Row>
              </Show>
            </Section>
          </>
        );
      }}
    </Show>
  );
}

export function ChimneyProperties(props: { item: Extract<SelItem, { kind: "chimney" }> }) {
  const { place } = useContext(SessionContext);
  const edit = useEdit();
  const building = () => place().variant.buildings[props.item.building];
  const chimney = () => building()?.chimneys[props.item.id];
  const top = () => {
    const [b, c] = [building(), chimney()];
    const plan = b && c && chimneysOn(b, c.from).find((x) => x.id === props.item.id);
    return plan?.top ?? 0;
  };
  const args = (change: Partial<Omit<Chimney, "top">> & { top?: number | null }) => ({
    building: props.item.building,
    id: props.item.id,
    change,
  });
  return (
    <Show when={chimney()}>
      {(c) => {
        const size = (key: "width" | "depth") => ({
          value: c()[key],
          onPreview: (v: number) => edit.preview(updateChimney, args({ [key]: v })),
          onCommit: (v: number) => edit.run(updateChimney, args({ [key]: v })),
          onCancel: edit.cancel,
        });
        return (
          <Section title="Chimney">
            <Row label="Width">
              <MeasureInput label="Width" kind="opening" min={8} {...size("width")} />
            </Row>
            <Row label="Depth">
              <MeasureInput label="Depth" kind="opening" min={8} {...size("depth")} />
            </Row>
            <Row
              label="Top"
              hint="Above the first floor. By itself it clears everything within 10 ft by 2 ft"
            >
              <MeasureInput
                label="Top"
                kind="room"
                value={top()}
                onPreview={(v) => edit.preview(updateChimney, args({ top: v }))}
                onCommit={(v) => edit.run(updateChimney, args({ top: v }))}
                onCancel={edit.cancel}
              />
            </Row>
            <Show when={c().top !== undefined}>
              <Row label="">
                <button
                  type="button"
                  class="prop-button"
                  onClick={() => edit.run(updateChimney, args({ top: null }))}
                >
                  As high as it has to be
                </button>
              </Row>
            </Show>
          </Section>
        );
      }}
    </Show>
  );
}
