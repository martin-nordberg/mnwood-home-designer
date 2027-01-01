/** What the active tool shows over the plan. Sizes stay the same on screen at every zoom. */

import { For, Match, Show, Switch } from "solid-js";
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
            <Match when={is("handle")}>
              {(s) => (
                <g
                  class={["tool-handle", s().icon]}
                  transform={`translate(${s().at[0] + px(s().offset[0])} ${-s().at[1] - px(s().offset[1])}) scale(${1 / props.scale})`}
                >
                  <Show
                    when={s().icon !== "size"}
                    fallback={<rect x="-5" y="-5" width="10" height="10" />}
                  >
                    <circle r="11" />
                    <path
                      d={
                        s().icon === "hinge"
                          ? "M-6 -2H6M3 -5L6 -2M-6 3H6M-3 6L-6 3"
                          : s().icon === "turn"
                            ? "M5 2A5.5 5.5 0 1 1 4 -4M5 -7.5V-3.5H1"
                            : "M-2 -6V6M-5 3L-2 6M3 -6V6M6 -3L3 -6"
                      }
                    />
                  </Show>
                </g>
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
