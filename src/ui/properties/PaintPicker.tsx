// Copied from Emmenwood Designer, src/ui/properties/FinishField.tsx at 9e81b76, and changed.
/** Choosing a paint: the palettes' colors, the recent ones and a free one [COLOR-01, COLOR-02]. */

import { createMemo, createSignal, For, Show, untrack, useContext } from "solid-js";
import { ActionsContext } from "../../app/context.ts";
import { SessionContext } from "../../app/session.ts";
import {
  GROUP_NAMES,
  MATERIAL_GROUPS,
  MATERIALS,
  type MaterialGroup,
  material,
} from "../../data/materials.ts";
import { colorLabel, customColor, type Palette, paintColor } from "../../model/paint.ts";
import type { PaintColor } from "../../model/types.ts";

function Swatch(props: {
  color: PaintColor;
  second?: string | undefined;
  current?: string;
  onPick: (c: PaintColor) => void;
}) {
  const label = () => colorLabel(props.color);
  return (
    <button
      type="button"
      class={["swatch-cell", { current: props.current === props.color.id }]}
      style={{
        background: props.second
          ? `linear-gradient(135deg, ${props.color.hex} 70%, ${props.second} 70%)`
          : props.color.hex,
      }}
      data-tip={label()}
      aria-label={label()}
      aria-pressed={props.current === props.color.id ? "true" : "false"}
      onClick={() => props.onPick(props.color)}
    />
  );
}

const GROUP = "made-of:";

export function PaintPicker(props: {
  current?: string;
  onPick: (c: PaintColor) => void;
  /** Also what isn't paint: wood, tile, and so on [COLOR-06, COLOR-07]. */
  material?: { current?: string; first?: MaterialGroup | undefined; onPick: (id: string) => void };
}) {
  const { palettes } = useContext(SessionContext);
  const actions = useContext(ActionsContext);
  void palettes.loadBuiltIns();
  const list = () => palettes.all();
  const [paletteId, setPaletteId] = createSignal(
    untrack(() => {
      const { current, first } = props.material ?? {};
      const group = current ? material(current)?.group : props.current ? undefined : first;
      return group ? GROUP + group : (list()[0]?.id ?? "");
    }),
  );
  const group = () =>
    paletteId().startsWith(GROUP) ? (paletteId().slice(GROUP.length) as MaterialGroup) : undefined;
  const materials = () => {
    const q = query().trim().toLowerCase();
    return MATERIALS.filter((m) => m.group === group() && m.name.toLowerCase().includes(q));
  };
  const [query, setQuery] = createSignal("");
  const palette = (): Palette | undefined => list().find((p) => p.id === paletteId()) ?? list()[0];
  const shown = createMemo(() => {
    const p = palette();
    if (!p) return [];
    const q = query().trim().toLowerCase();
    return p.colors
      .filter((c) => !q || `${c.number} ${c.name}`.toLowerCase().includes(q))
      .slice(0, 400)
      .map((c) => paintColor(p.name, c));
  });
  let custom: HTMLInputElement | undefined;
  return (
    <fieldset class="paint-picker" aria-label="Paint colors">
      <div class="paint-picker-head">
        <select
          class="prop-select"
          aria-label="Palette"
          onChange={(e) => setPaletteId(e.currentTarget.value)}
        >
          <For each={list()}>
            {(p) => (
              <option value={p.id} selected={!group() && p.id === palette()?.id}>
                {p.name}
              </option>
            )}
          </For>
          <Show when={props.material}>
            <For each={MATERIAL_GROUPS}>
              {(g) => (
                <option value={GROUP + g} selected={g === group()}>
                  {GROUP_NAMES[g]}
                </option>
              )}
            </For>
          </Show>
        </select>
        <input
          type="search"
          class="prop-text"
          placeholder="Find a color"
          aria-label="Find a color"
          onInput={(e) => setQuery(e.currentTarget.value)}
        />
      </div>
      <Show when={!group() && palette()?.approximate}>
        <p class="paint-note">Colors are approximate.</p>
      </Show>
      <div class="swatch-grid">
        <Show
          when={group()}
          fallback={
            <For each={shown()}>
              {(c) => <Swatch color={c} current={props.current} onPick={props.onPick} />}
            </For>
          }
        >
          <For each={materials()}>
            {(m) => (
              <Swatch
                color={{ id: m.id, palette: "", number: "", name: m.name, hex: m.color }}
                second={m.pattern ? m.second : undefined}
                current={props.material?.current}
                onPick={() => props.material?.onPick(m.id)}
              />
            )}
          </For>
        </Show>
      </div>
      <Show when={palettes.data().recent.length > 0}>
        <div class="paint-picker-label">Recent</div>
        <div class="swatch-grid recent">
          <For each={palettes.data().recent}>
            {(c) => <Swatch color={c} current={props.current} onPick={props.onPick} />}
          </For>
        </div>
      </Show>
      <div class="paint-picker-foot">
        <input type="color" aria-label="Custom color" value="#808080" ref={(el) => (custom = el)} />
        <button
          type="button"
          onClick={() => {
            if (custom) props.onPick(customColor(custom.value));
          }}
        >
          Use this color
        </button>
        <button type="button" class="link" onClick={() => actions.get("tools.palettes").run()}>
          Manage palettes…
        </button>
      </div>
    </fieldset>
  );
}
