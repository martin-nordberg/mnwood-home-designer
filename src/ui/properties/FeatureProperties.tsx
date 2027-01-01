/** What's selected on the site plan [SITE-04 to SITE-06]. */

import { Match, Show, Switch, useContext } from "solid-js";
import { SessionContext } from "../../app/session.ts";
import { type FeatureChange, updateFeature } from "../../commands/site.ts";
import { FENCES, featureName, PLANTS } from "../../data/garden.ts";
import { GROUND } from "../../data/ground.ts";
import { fenceLine, lineLength, spots } from "../../derive/features.ts";
import { polygonArea } from "../../derive/wallGraph.ts";
import { formatArea, formatLength } from "../../model/format.ts";
import {
  FENCE_STYLES,
  type FeatureId,
  GROUND_SURFACES,
  PLANT_KINDS,
  type SiteFeature,
} from "../../model/types.ts";
import { MeasureInput } from "../measure/MeasureInput.tsx";
import { Choice, Row, Section, TextField, useEdit } from "./fields.tsx";

type Of<T extends SiteFeature["type"]> = Extract<SiteFeature, { type: T }>;

export function FeatureProperties(props: { id: FeatureId }) {
  const { place } = useContext(SessionContext);
  const edit = useEdit();
  const feature = () => place().variant.site.features[props.id];
  const is = <T extends SiteFeature["type"]>(...types: T[]) => {
    const f = feature();
    return f && (types as string[]).includes(f.type) ? (f as Of<T>) : undefined;
  };
  const run = (change: FeatureChange) => {
    // A name that only says what it was goes along.
    const f = feature();
    const next = f && ({ ...f, ...change } as SiteFeature);
    const usual = f && next && f.name === featureName(f) ? { name: featureName(next) } : {};
    edit.run(updateFeature, { id: props.id, change: { ...usual, ...change } });
  };
  const size = (
    label: string,
    key: "width" | "height",
    value: number,
    kind: "height" | "site" = "height",
  ) => (
    <Row label={label}>
      <MeasureInput
        label={label}
        kind={kind}
        value={value}
        onPreview={(v) => edit.preview(updateFeature, { id: props.id, change: { [key]: v } })}
        onCommit={(v) => edit.run(updateFeature, { id: props.id, change: { [key]: v } })}
        onCancel={edit.cancel}
      />
    </Row>
  );
  const fact = (label: string, text: string) => (
    <Row label={label}>
      <span class="prop-readonly">{text}</span>
    </Row>
  );
  const area = (f: Of<"area" | "lot">) => formatArea(Math.abs(polygonArea(spots(f.points))));
  return (
    <Show when={feature()}>
      {(f) => (
        <Section title="Outdoors">
          <Row label="Name">
            <TextField
              label="Name"
              value={f().name}
              onCommit={(name) => name.trim() && run({ name: name.trim() })}
            />
          </Row>
          <Show when={is("strip", "area")}>
            {(s) => (
              <Row label="Surface">
                <Choice
                  label="Surface"
                  value={s().surface}
                  options={GROUND_SURFACES.map((value) => ({ value, label: GROUND[value].name }))}
                  onChange={(surface) => run({ surface })}
                />
              </Row>
            )}
          </Show>
          <Switch>
            <Match when={is("strip")}>
              {(s) => (
                <>
                  {size("Width", "width", s().width)}
                  {fact("Length", formatLength(lineLength(spots(s().points)), "feet"))}
                </>
              )}
            </Match>
            <Match when={is("area", "lot")}>
              {(a) => (
                <>
                  {fact("Area", area(a()))}
                  <Show when={a().type === "lot"}>
                    {fact("Acres", (Math.abs(polygonArea(spots(a().points))) / 6272640).toFixed(2))}
                  </Show>
                </>
              )}
            </Match>
            <Match when={is("fence")}>
              {(s) => (
                <>
                  <Row label="Kind">
                    <Choice
                      label="Kind"
                      value={s().style}
                      options={FENCE_STYLES.map((value) => ({ value, label: FENCES[value].name }))}
                      onChange={(style) => run({ style })}
                    />
                  </Row>
                  {size("Height", "height", s().height)}
                  {fact("Length", formatLength(lineLength(fenceLine(s())), "feet"))}
                </>
              )}
            </Match>
            <Match when={is("plant")}>
              {(s) => (
                <>
                  <Row label="Kind">
                    <Choice
                      label="Kind"
                      value={s().kind}
                      options={PLANT_KINDS.map((value) => ({ value, label: PLANTS[value].name }))}
                      onChange={(kind) =>
                        run({ kind, width: PLANTS[kind].width, height: PLANTS[kind].height })
                      }
                    />
                  </Row>
                  {size("Spread", "width", s().width, "site")}
                  {size("Height", "height", s().height, "site")}
                </>
              )}
            </Match>
          </Switch>
        </Section>
      )}
    </Show>
  );
}
