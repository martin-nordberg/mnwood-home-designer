/** The shape of one cabinet: its own sizes, cut ends, a sloped top, and corners [FIX-13]. */

import { Show, useContext } from "solid-js";
import { SessionContext } from "../../app/session.ts";
import { changeUnit, cornerCabinet } from "../../commands/cabinets.ts";
import { CABINETS } from "../../data/cabinets.ts";
import { boxHeight } from "../../derive/cabinetRuns.ts";
import { topUnder } from "../../derive/ceilingAt.ts";
import type { CabinetRun, CabinetUnit, CustomShape } from "../../model/types.ts";
import { MeasureInput } from "../measure/MeasureInput.tsx";
import type { ItemAt } from "./CabinetProperties.tsx";
import { Check, Row, useEdit } from "./fields.tsx";

export function ShapeFields(props: { at: ItemAt; run: CabinetRun; unit: CabinetUnit }) {
  const edit = useEdit();
  const { ui, place } = useContext(SessionContext);
  const shape = (): CustomShape => props.unit.shape ?? {};
  const set = (c: Partial<CustomShape>) =>
    edit.run(changeUnit, {
      ...props.at,
      unit: props.unit.id,
      shape: { ...shape(), ...c },
      label: "Change cabinet shape",
    });
  const size = (
    label: string,
    value: number,
    onCommit: (v: number) => void,
    limit = { min: 1, max: 240 },
  ) => (
    <Row label={label}>
      <MeasureInput
        label={label}
        kind="opening"
        slider={false}
        limit={limit}
        value={value}
        onCommit={onCommit}
      />
    </Row>
  );
  const free = () => !CABINETS[props.run.kind].counter;
  const height = () => shape().height ?? boxHeight(props.run);
  const depth = () => shape().depth ?? props.run.depth;
  const top = () => shape().top;
  const end = (side: "left" | "right", name: string) => {
    const e = () => shape().ends?.[side];
    const label = `Cut off at the ${side}`;
    const change = (c: { along?: number; back?: number } | undefined) => {
      const { [side]: _, ...others } = shape().ends ?? {};
      const next = c && { along: 12, back: 12, ...e(), ...c };
      set({ ends: next ? { ...others, [side]: next } : others });
    };
    return (
      <>
        <Row label={name}>
          <Check label={label} checked={!!e()} onChange={(on) => change(on ? {} : undefined)} />
        </Row>
        <Show when={e()}>
          {(x) => (
            <>
              {size(`Along the front, ${side}`, x().along, (along) => change({ along }))}
              {size(`Along the side, ${side}`, x().back, (back) => change({ back }))}
            </>
          )}
        </Show>
      </>
    );
  };
  const slope = (key: "left" | "right" | "back", label: string) =>
    size(label, top()?.[key] ?? 0, (v) => {
      const next = { ...(top() as NonNullable<CustomShape["top"]>), [key]: v };
      set({
        top: next,
        height: Math.max(next.left, next.right, next.back, next.back + next.right - next.left),
      });
    });
  const underCeiling = () => {
    const b = place().variant.buildings[props.at.building];
    const fit = b && topUnder(b, props.at.level, props.at.id, props.unit.id);
    if (!fit) return ui.notify("There's no ceiling over it.");
    set({ height: fit.height, top: fit.top });
  };
  const index = () => props.run.units.findIndex((u) => u.id === props.unit.id);
  const corner = (side: "left" | "right") => {
    edit.run(cornerCabinet, { ...props.at, side });
    ui.setUnit(undefined);
  };
  return (
    <>
      <h3>Shape</h3>
      <Show
        when={!shape().corner}
        fallback={size("Along the other wall", shape().corner?.leg ?? 0, (leg) => {
          const c = shape().corner;
          if (c) set({ corner: { ...c, leg } });
        })}
      >
        {size("Its depth", depth(), (d) => set({ depth: d }), { min: 4, max: 60 })}
        {end("left", "Front corners")}
        {end("right", "")}
      </Show>
      <Show when={free()}>
        <Show when={!top()}>
          {size("Its height", height(), (h) => set({ height: h }), { min: 6, max: 240 })}
        </Show>
        <Row label="Sloped top">
          <Check
            label="Sloped top"
            checked={!!top()}
            onChange={(on) =>
              set({ top: on ? { left: height(), right: height(), back: height() } : undefined })
            }
          />
        </Row>
        <Show when={top()}>
          {slope("left", "Top at the left")}
          {slope("right", "Top at the right")}
          {slope("back", "Top at the back")}
        </Show>
      </Show>
      <div class="prop-buttons">
        <Show when={free()}>
          <button
            type="button"
            class="prop-button"
            title="Up to the ceiling, along its slope if it has one"
            onClick={underCeiling}
          >
            Fit under the ceiling
          </button>
        </Show>
        <Show when={!shape().corner && index() === 0}>
          <button type="button" class="prop-button" onClick={() => corner("left")}>
            Corner cabinet at the left
          </button>
        </Show>
        <Show when={!shape().corner && index() === props.run.units.length - 1}>
          <button type="button" class="prop-button" onClick={() => corner("right")}>
            Corner cabinet at the right
          </button>
        </Show>
        <Show when={props.unit.shape}>
          <button
            type="button"
            class="prop-button"
            onClick={() => edit.run(changeUnit, { ...props.at, unit: props.unit.id, shape: null })}
          >
            A plain box again
          </button>
        </Show>
      </div>
    </>
  );
}
