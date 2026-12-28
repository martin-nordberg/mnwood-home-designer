/** What the active tool shows over the plan. Sizes stay the same on screen at every zoom. */

import { For, Match, Switch } from "solid-js";
import { readableAngle } from "../../render/projection.ts";
import type { Shape } from "../../tools/tool.ts";

export function ToolShapes(props: { shapes: readonly Shape[]; scale: number }) {
  const px = (n: number) => n / props.scale;
  return (
    <For each={props.shapes} keyed={false}>
      {(shape) => {
        const is = <K extends Shape["kind"]>(kind: K) => {
          const s = shape();
          return s.kind === kind ? (s as Extract<Shape, { kind: K }>) : undefined;
        };
        return (
          <Switch>
            <Match when={is("path")}>{(s) => <path class={`tool-${s().style}`} d={s().d} />}</Match>
            <Match when={is("mark")}>
              {(s) => (
                <circle
                  class={["tool-mark", s().snap]}
                  cx={s().at[0]}
                  cy={-s().at[1]}
                  r={px(s().snap === "node" ? 6 : 4)}
                />
              )}
            </Match>
            <Match when={is("label")}>
              {(s) => (
                <text
                  class="tool-label"
                  transform={`translate(${s().at[0]} ${-s().at[1]}) rotate(${readableAngle(-(s().angle ?? 0))}) translate(0 ${px(-11)})`}
                >
                  {s().text}
                </text>
              )}
            </Match>
          </Switch>
        );
      }}
    </For>
  );
}
