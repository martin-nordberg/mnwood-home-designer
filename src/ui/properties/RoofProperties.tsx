/** Properties of roofs and of their edges [ROOF-01, ROOF-02, UI-06]. */

import { Show, useContext } from "solid-js";
import type { SelItem } from "../../app/selection.ts";
import { SessionContext } from "../../app/session.ts";
import {
  type EdgeChange,
  forgetLost,
  type RoofChange,
  styleRoof,
  updateRoof,
  updateRoofEdge,
} from "../../commands/roofs.ts";
import { EDGE_NAMES, ROOF_PITCH, ROOF_STYLES } from "../../data/roofs.ts";
import { roofPlans } from "../../derive/roofs.ts";
import type { RoofStyle } from "../../geometry/roofs/roof.ts";
import { formatLength } from "../../model/format.ts";
import type { RoofEdge } from "../../model/types.ts";
import { pitchText } from "../../plan/roofShapes.ts";
import { MeasureInput } from "../measure/MeasureInput.tsx";
import { Check, Choice, NumberField, Row, Section, TextField, useEdit } from "./fields.tsx";

/** An edge's settings in words. */
const settingText = (e: RoofEdge) =>
  [
    e.type === "gable" ? "gable" : e.type === "none" ? "against a wall" : "",
    e.pitch === undefined ? "" : `pitch ${pitchText(e.pitch)}`,
    e.overhang === undefined ? "" : `overhang ${formatLength(e.overhang, "inches")}`,
    e.raise ? `eave ${formatLength(e.raise, "inches")} higher` : "",
    e.upper ? "two pitches" : "",
  ]
    .filter(Boolean)
    .join(", ") || "a slope";

const STYLES = Object.entries(ROOF_STYLES) as [RoofStyle, string][];

function usePlan(item: () => { building: string; id: string }) {
  const { place } = useContext(SessionContext);
  return () => {
    const b = place().variant.buildings[item().building];
    return b && roofPlans(b).get(item().id);
  };
}

export function RoofProperties(props: { item: Extract<SelItem, { kind: "roof" }> }) {
  const edit = useEdit();
  const plan = usePlan(() => props.item);
  const at = () => ({ building: props.item.building, id: props.item.id });
  const args = (change: RoofChange) => ({ ...at(), change });
  const change = (c: RoofChange) => edit.run(updateRoof, args(c));
  const problem = () => {
    const r = plan()?.result;
    return r && !r.ok ? r.message : undefined;
  };
  return (
    <Show when={plan()}>
      {(p) => {
        const roof = () => p().roof;
        return (
          <Section title="Roof">
            <Show when={problem()}>{(m) => <p class="prop-warning">{m()}</p>}</Show>
            <Show when={roof().lost}>
              {(lost) => (
                <>
                  <p class="prop-warning">
                    Walls under this roof are gone, and with them what was set for their edges:{" "}
                    {Object.values(lost()).map(settingText).join("; ")}.
                  </p>
                  <Row label="">
                    <button
                      type="button"
                      class="prop-button"
                      onClick={() => edit.run(forgetLost, at())}
                    >
                      Fine as it is
                    </button>
                  </Row>
                </>
              )}
            </Show>
            <Row label="Name">
              <TextField
                label="Name"
                value={roof().name}
                onCommit={(name) => name.trim() && change({ name: name.trim() })}
              />
            </Row>
            <Row
              label="Style"
              hint="Starts all its edges over. Click an edge to change just that one"
            >
              <select
                class="prop-select"
                aria-label="Style"
                onChange={(e) => {
                  const style = e.currentTarget.value as RoofStyle;
                  const pitch =
                    roof().pitch < 1 ? ROOF_PITCH : (roof().upper?.pitch ?? roof().pitch);
                  e.currentTarget.value = "";
                  edit.run(styleRoof, { ...at(), style, pitch });
                }}
              >
                <option value="" selected disabled>
                  Change to…
                </option>
                {STYLES.map(([value, name]) => (
                  <option value={value}>{name}</option>
                ))}
              </select>
            </Row>
            <Row label="Pitch" hint="How far it rises in 12 inches">
              <NumberField
                label="Pitch"
                value={roof().pitch}
                min={0.1}
                max={60}
                unit="in 12"
                onCommit={(pitch) => change({ pitch })}
              />
            </Row>
            <Show when={roof().upper}>
              {(u) => (
                <>
                  <Row label="Upper pitch" hint="Of the flatter part on top">
                    <NumberField
                      label="Upper pitch"
                      value={u().pitch}
                      min={0.1}
                      max={60}
                      unit="in 12"
                      onCommit={(pitch) => change({ upper: { ...u(), pitch } })}
                    />
                  </Row>
                  <Row label="Break at" hint="Where the pitch changes, above the walls">
                    <MeasureInput
                      label="Break height"
                      kind="height"
                      value={u().height}
                      onPreview={(height) =>
                        edit.preview(updateRoof, args({ upper: { ...u(), height } }))
                      }
                      onCommit={(height) => change({ upper: { ...u(), height } })}
                      onCancel={edit.cancel}
                    />
                  </Row>
                </>
              )}
            </Show>
            <Row label="Overhang">
              <MeasureInput
                label="Overhang"
                kind="opening"
                value={roof().overhang}
                quickPicks={[0, 6, 12, 18, 24].map((value) => ({ value }))}
                onPreview={(overhang) => edit.preview(updateRoof, args({ overhang }))}
                onCommit={(overhang) => change({ overhang })}
                onCancel={edit.cancel}
              />
            </Row>
            <Row
              label=""
              hint="Steeper sides get less overhang, so that all eaves end at one height"
            >
              <Check
                label="Level eaves"
                checked={roof().levelEaves}
                onChange={(levelEaves) => change({ levelEaves })}
              />
            </Row>
            <Row
              label="Raised by"
              hint="From its usual place on top of the walls. A porch's is lower"
            >
              <MeasureInput
                label="Raised by"
                kind="opening"
                signed
                value={roof().raise}
                onPreview={(raise) => edit.preview(updateRoof, args({ raise }))}
                onCommit={(raise) => change({ raise })}
                onCancel={edit.cancel}
              />
            </Row>
            <Row label="Kind">
              <Choice
                label="Kind"
                value={roof().kind}
                options={[
                  { value: "solid", label: "Solid" },
                  { value: "glass", label: "Glass, as on a conservatory" },
                ]}
                onChange={(kind) => change({ kind })}
              />
            </Row>
            <Show when={roof().kind === "solid"}>
              <Row label="Thickness" hint="Measured straight down">
                <MeasureInput
                  label="Thickness"
                  kind="thickness"
                  value={roof().thickness}
                  onPreview={(thickness) => edit.preview(updateRoof, args({ thickness }))}
                  onCommit={(thickness) => change({ thickness })}
                  onCancel={edit.cancel}
                />
              </Row>
            </Show>
          </Section>
        );
      }}
    </Show>
  );
}

const TYPES = Object.entries(EDGE_NAMES) as [NonNullable<RoofEdge["type"]>, string][];

export function RoofEdgeProperties(props: { item: Extract<SelItem, { kind: "roofEdge" }> }) {
  const edit = useEdit();
  const parts = () => props.item.id.split("/") as [string, string];
  const plan = usePlan(() => ({ building: props.item.building, id: parts()[0] }));
  const edge = () => plan()?.edges.find((e) => e.keys.includes(parts()[1]));
  const args = (change?: EdgeChange) => ({
    building: props.item.building,
    id: parts()[0],
    edge: parts()[1],
    ...(change ? { change } : {}),
  });
  const change = (c: EdgeChange) => edit.run(updateRoofEdge, args(c));
  return (
    <Show when={edge()}>
      {(e) => (
        <Section title="Roof edge">
          <Row label="Type">
            <Choice
              label="Type"
              value={e().spec.kind}
              options={TYPES.map(([value, label]) => ({ value, label }))}
              onChange={(type) => change({ type })}
            />
          </Row>
          <Show when={e().spec.kind === "slope"}>
            <Row label="Pitch" hint="How far it rises in 12 inches">
              <NumberField
                label="Pitch"
                value={e().spec.pitch}
                min={0.1}
                max={60}
                unit="in 12"
                onCommit={(pitch) => change({ pitch })}
              />
            </Row>
            <Row label="" hint="A flatter part on top, as on gambrel and mansard roofs">
              <Check
                label="Two pitches"
                checked={!!e().spec.upper}
                onChange={(on) =>
                  change({
                    upper: on ? { pitch: 6, height: 84 } : "none",
                    ...(on && e().spec.pitch < 12 ? { pitch: 24 } : {}),
                  })
                }
              />
            </Row>
            <Show when={e().spec.upper}>
              {(u) => (
                <>
                  <Row label="Upper pitch">
                    <NumberField
                      label="Upper pitch"
                      value={u().pitch}
                      min={0.1}
                      max={60}
                      unit="in 12"
                      onCommit={(pitch) => change({ upper: { ...u(), pitch } })}
                    />
                  </Row>
                  <Row label="Break at" hint="Where the pitch changes, above the walls">
                    <MeasureInput
                      label="Break height"
                      kind="height"
                      value={u().height}
                      onCommit={(height) => change({ upper: { ...u(), height } })}
                    />
                  </Row>
                </>
              )}
            </Show>
            <Row label="Eave higher by" hint="Than the roof's other eaves">
              <MeasureInput
                label="Eave higher by"
                kind="opening"
                value={e().spec.raise ?? 0}
                onPreview={(raise) => edit.preview(updateRoofEdge, args({ raise }))}
                onCommit={(raise) => change({ raise: raise || null })}
                onCancel={edit.cancel}
              />
            </Row>
          </Show>
          <Show when={e().spec.kind !== "none"}>
            <Row label="Overhang">
              <MeasureInput
                label="Overhang"
                kind="opening"
                value={e().spec.overhang}
                onPreview={(overhang) => edit.preview(updateRoofEdge, args({ overhang }))}
                onCommit={(overhang) => change({ overhang })}
                onCancel={edit.cancel}
              />
            </Row>
          </Show>
          <Show when={e().own}>
            <Row label="">
              <button
                type="button"
                class="prop-button"
                onClick={() => edit.run(updateRoofEdge, args())}
              >
                Like the rest of the roof
              </button>
            </Row>
          </Show>
        </Section>
      )}
    </Show>
  );
}
