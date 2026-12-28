/** What the active tool draws, beside the selector: the kind of wall and so on [WALL-01]. */

import { For, Show, useContext } from "solid-js";
import { SessionContext } from "../../app/session.ts";
import type { DrawKind } from "../../app/ui.ts";
import { WALL_KINDS } from "../../model/types.ts";
import { WALL_NAMES } from "../properties/labels.ts";

const KINDS: [DrawKind, string][] = [
  ["auto", "Automatic"],
  ...WALL_KINDS.map((k): [DrawKind, string] => [
    k,
    k === "interior" ? "Interior wall" : WALL_NAMES[k],
  ]),
];

export function ToolOptions() {
  const { ui } = useContext(SessionContext);
  return (
    <Show when={ui.tool() === "wall" || ui.tool() === "room"}>
      {/* biome-ignore lint/a11y/useSemanticElements: a group of controls, not a form's fieldset */}
      <div class="tool-options" role="group" aria-label="Tool options">
        <Show when={ui.tool() === "room"}>
          <label class="place-pick" title="A regular shape goes from its middle outward">
            <span>Shape</span>
            <select
              aria-label="Shape"
              onChange={(e) => ui.setDrawing({ sides: Number(e.currentTarget.value) as 4 | 6 | 8 })}
            >
              <For
                each={
                  [
                    [4, "Rectangle"],
                    [6, "6 equal sides"],
                    [8, "8 equal sides"],
                  ] as const
                }
              >
                {([sides, name]) => (
                  <option value={String(sides)} selected={sides === ui.drawing().sides}>
                    {name}
                  </option>
                )}
              </For>
            </select>
          </label>
        </Show>
        <label class="place-pick" title="Automatic: exterior walls outdoors, interior ones inside">
          <span>Draw</span>
          <select
            aria-label="Kind of wall"
            onChange={(e) => ui.setDrawing({ kind: e.currentTarget.value as DrawKind })}
          >
            <For each={KINDS}>
              {([kind, name]) => (
                <option value={kind} selected={kind === ui.drawing().kind}>
                  {name}
                </option>
              )}
            </For>
          </select>
        </label>
        <label class="place-pick" title="Which part of the wall you draw (X)">
          <span>By its</span>
          <select
            aria-label="Drawn by"
            onChange={(e) =>
              ui.setDrawing({ line: e.currentTarget.value as "auto" | "face" | "center" })
            }
          >
            <For
              each={
                [
                  ["auto", "Usual side"],
                  ["face", "Outside face"],
                  ["center", "Center"],
                ] as const
              }
            >
              {([line, name]) => (
                <option value={line} selected={line === ui.drawing().line}>
                  {name}
                </option>
              )}
            </For>
          </select>
        </label>
      </div>
    </Show>
  );
}
