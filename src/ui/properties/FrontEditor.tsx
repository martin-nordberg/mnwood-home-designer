/** Dividing the front of one cabinet into doors, drawers and shelves [FIX-13]. */

import { createMemo, createSignal, For, Show } from "solid-js";
import { FILL_NAMES } from "../../data/cabinets.ts";
import { type Leaf, layout } from "../../derive/cabinetParts.ts";
import { partSize, removePart, setPart, sizePart, splitPart } from "../../derive/frontEdit.ts";
import type { FrontFill, FrontNode } from "../../model/types.ts";
import { MeasureInput } from "../measure/MeasureInput.tsx";
import { Choice, Row } from "./fields.tsx";

const key = (path: readonly number[]) => path.join(".");

export function FrontEditor(props: {
  front: FrontNode;
  width: number;
  height: number;
  onChange: (f: FrontNode) => void;
}) {
  const [chosen, setChosen] = createSignal<readonly number[]>([]);
  const leaves = createMemo(() =>
    layout(props.front, { x: [0, props.width], z: [0, props.height] }),
  );
  // After an undo it may be gone.
  const leaf = () =>
    leaves().find((l) => key(l.path) === key(chosen())) ??
    leaves().find((l) => key(l.path).startsWith(key(chosen()))) ??
    (leaves()[0] as Leaf);
  const size = () => partSize(props.front, leaf().path);
  const down = () => size()?.split === "rows";
  const now = () => (down() ? leaf().z[1] - leaf().z[0] : leaf().x[1] - leaf().x[0]);
  const apply = (r: { front: FrontNode; path: readonly number[] }) => {
    setChosen(() => r.path);
    props.onChange(r.front);
  };
  const fill = () => leaf().node;
  return (
    <>
      <Row label="Divided" hint="Click a part, then divide it or choose what it is">
        {/* biome-ignore lint/a11y/useSemanticElements: a drawing can't be a fieldset */}
        <svg
          class="front-editor"
          viewBox={`-1 ${-props.height - 1} ${props.width + 2} ${props.height + 2}`}
          role="group"
          aria-label="Parts of the front"
        >
          <For each={leaves()} keyed={(l) => key(l.path)}>
            {(l) => {
              const [w, h] = [() => l().x[1] - l().x[0], () => l().z[1] - l().z[0]];
              const middle = () => (l().x[0] + l().x[1]) / 2;
              const text = () => Math.min(4, (w() * 1.5) / FILL_NAMES[l().node.fill].length, h());
              return (
                // biome-ignore lint/a11y/useSemanticElements: a part of a drawing
                <g
                  role="button"
                  tabindex="0"
                  class={["front-part", { chosen: key(leaf().path) === key(l().path) }]}
                  aria-label={FILL_NAMES[l().node.fill]}
                  aria-pressed={key(leaf().path) === key(l().path) ? "true" : "false"}
                  onClick={() => setChosen(() => l().path)}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter" && e.key !== " ") return;
                    e.preventDefault();
                    setChosen(() => l().path);
                  }}
                >
                  <rect
                    x={l().x[0] + 0.3}
                    y={-l().z[1] + 0.3}
                    width={Math.max(0.1, w() - 0.6)}
                    height={Math.max(0.1, h() - 0.6)}
                  />
                  <text
                    x={middle()}
                    y={-(l().z[0] + l().z[1]) / 2 + text() * 0.35}
                    font-size={`${text()}`}
                  >
                    {FILL_NAMES[l().node.fill]}
                  </text>
                </g>
              );
            }}
          </For>
        </svg>
      </Row>
      <Row label="This part">
        <Choice
          label="This part"
          value={fill().fill}
          options={Object.entries(FILL_NAMES).map(([value, label]) => ({ value, label }))}
          onChange={(f) =>
            props.onChange(setPart(props.front, leaf().path, { fill: f as FrontFill }))
          }
        />
      </Row>
      <Show
        when={
          (fill().fill === "door" || fill().fill === "glass") && leaf().x[1] - leaf().x[0] <= 24
        }
      >
        <Row label="Hinges">
          <Choice
            label="Hinges"
            value={fill().hinge ?? "left"}
            options={[
              { value: "left", label: "Left" },
              { value: "right", label: "Right" },
            ]}
            onChange={(hinge) =>
              props.onChange(
                setPart(props.front, leaf().path, { ...fill(), hinge: hinge as "left" | "right" }),
              )
            }
          />
        </Row>
      </Show>
      <Show when={size()}>
        <Row label={down() ? "Its height" : "Its width"} hint="The others share what's left">
          <MeasureInput
            label={down() ? "Its height" : "Its width"}
            kind="opening"
            slider={false}
            limit={{ min: 2, max: 120 }}
            value={now()}
            onCommit={(s) => props.onChange(sizePart(props.front, leaf().path, s))}
          />
        </Row>
      </Show>
      <div class="prop-buttons">
        <button
          type="button"
          class="prop-button"
          data-tip="One above the other"
          onClick={() => apply(splitPart(props.front, leaf().path, "rows"))}
        >
          Divide into rows
        </button>
        <button
          type="button"
          class="prop-button"
          data-tip="Side by side"
          onClick={() => apply(splitPart(props.front, leaf().path, "columns"))}
        >
          Divide into columns
        </button>
        <Show when={size()}>
          <button
            type="button"
            class="prop-button"
            onClick={() => apply(removePart(props.front, leaf().path))}
          >
            Remove part
          </button>
        </Show>
      </div>
    </>
  );
}
