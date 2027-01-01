/** What the paint tool paints with [COLOR-08]. It takes the place of the properties. */

import { Show, useContext } from "solid-js";
import { finishName, paintBrush, type Reach } from "../../app/painting.ts";
import { SessionContext } from "../../app/session.ts";
import { ROLES } from "../../data/looks.ts";
import { colorOf, lookOf } from "../../derive/finishes.ts";
import type { Finish } from "../../model/types.ts";
import { Choice, Row, Section } from "./fields.tsx";
import { PaintPicker } from "./PaintPicker.tsx";
import { SchemePane } from "./SchemePane.tsx";

const REACH: { value: Reach; label: string }[] = [
  { value: "auto", label: "The room, or all trim" },
  { value: "surface", label: "Only the surface" },
  { value: "room", label: "Only in the room" },
  { value: "home", label: "Everywhere" },
];

const ACCENT: Finish = { kind: "role", role: "accent" };

export function PaintPane() {
  const { ui, store, place } = useContext(SessionContext);
  const colors = () => {
    const c = ui.brush()?.color;
    return c ? { ...store.model().colors, [c.id]: c } : store.model().colors;
  };
  const look = () => lookOf(place().variant, colors());
  const finish = () => ui.brush()?.finish;
  const current = () => {
    const f = finish();
    return f?.kind === "paint" ? f.color : undefined;
  };
  const madeOf = () => {
    const f = finish();
    return f?.kind === "material" ? f.id : undefined;
  };
  const isAccent = () => {
    const f = finish();
    return f?.kind === "role" && f.role === "accent";
  };
  return (
    <>
      <Section title="Paint">
        <Row label="With">
          <Show when={ui.brush()} fallback={<span class="prop-sub">Choose a color below</span>}>
            <Show when={finish()}>
              {(f) => <span class="swatch" style={{ background: colorOf(f(), look()) ?? "" }} />}
            </Show>
            <span class="paint-name">{finishName(finish(), colors())}</span>
          </Show>
        </Row>
        <Row
          label="Paints"
          hint="Ctrl paints only the surface you click. Shift paints everywhere, or trim only in the room"
        >
          <Choice
            label="Paints"
            value={ui.reach()}
            options={REACH}
            onChange={(r) => ui.setReach(r)}
          />
        </Row>
        <div class="role-list">
          <button
            type="button"
            class={["paint-current", { chosen: isAccent() }]}
            data-tip="The scheme's accent color: it changes with the scheme"
            onClick={() => ui.setBrush({ finish: ACCENT })}
          >
            <span class="swatch" style={{ background: colorOf(ACCENT, look()) ?? "" }} />
            <span class="paint-name">{ROLES.accent.name}</span>
          </button>
          <button
            type="button"
            class={["paint-current", { chosen: !!ui.brush() && !finish() }]}
            data-tip="Takes paint off: back to the room's color, or the scheme's"
            onClick={() => ui.setBrush({})}
          >
            <span class="paint-name">Take paint off</span>
          </button>
          <button
            type="button"
            class={["paint-current", { chosen: ui.sampling() }]}
            data-tip="Click something in the house to paint with its color"
            aria-pressed={ui.sampling() ? "true" : "false"}
            onClick={() => ui.setSampling(!ui.sampling())}
          >
            <span class="paint-name">Pick up a color</span>
          </button>
        </div>
        <PaintPicker
          current={current()}
          onPick={(c) => ui.setBrush(paintBrush(c))}
          material={{
            current: madeOf(),
            onPick: (id) => ui.setBrush({ finish: { kind: "material", id } }),
          }}
        />
      </Section>
      <SchemePane side="interior" />
      <SchemePane side="exterior" />
    </>
  );
}
