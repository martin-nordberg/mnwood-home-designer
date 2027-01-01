// Copied from Emmenwood Designer, src/ui/toolbar/Toolbar.tsx at 9e81b76, and changed.
/** The single compact toolbar [UI-01, UI-05]. Buttons are at least 32 px, for pens. */

import type { JSX } from "@solidjs/web";
import { For, useContext } from "solid-js";
import { ActionsContext } from "../../app/context.ts";
import { SessionContext } from "../../app/session.ts";
import type { ToolId } from "../../app/ui.ts";
import { Icon } from "../icons.tsx";

function ToolButton(props: { action: string; icon: string }) {
  const actions = useContext(ActionsContext);
  const { tools } = useContext(SessionContext);
  const a = () => actions.get(props.action);
  const tip = () => {
    if (props.action.startsWith("tool.") && !tools.has(props.action.slice(5) as ToolId))
      return `${a().label}: not in this version yet`;
    const text = a().hint ?? a().label;
    return a().shortcut ? `${text} (${a().shortcut})` : text;
  };
  return (
    <button
      type="button"
      class={["tb-button", { active: a().checked() }]}
      disabled={!a().enabled()}
      aria-pressed={a().isToggle() ? (a().checked() ? "true" : "false") : undefined}
      aria-label={a().label}
      data-tip={tip()}
      onClick={() => a().run()}
    >
      <Icon name={props.icon} />
    </button>
  );
}

function Group(props: { label: string; children: JSX.Element }) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: role=group on a div is the toolbar pattern
    <div class="tb-group" role="group" aria-label={props.label}>
      {props.children}
    </div>
  );
}

/** Group name, then each button's action and icon. */
const GROUPS: [string, [string, string][]][] = [
  ["File", [["file.save", "save"]]],
  [
    "View",
    [
      ["view.fit", "fit"],
      ["view.layout.single", "single"],
      ["view.layout.side", "side"],
      ["view.layout.quad", "quad"],
    ],
  ],
  ["Select", [["tool.select", "select"]]],
  [
    "Walls and openings",
    [
      ["tool.wall", "wall"],
      ["tool.room", "room"],
      ["tool.door", "door"],
      ["tool.window", "window"],
      ["tool.opening", "opening"],
    ],
  ],
  [
    "Building",
    [
      ["tool.stairs", "stairs"],
      ["tool.cabinet", "cabinet"],
      ["tool.fixture", "fixture"],
      ["tool.furniture", "furniture"],
      ["tool.roof", "roof"],
      ["tool.platform", "porch"],
      ["tool.paint", "paint"],
    ],
  ],
  [
    "Dimension and measure",
    [
      ["tool.dimension", "dimension"],
      ["tool.note", "note"],
      ["tool.measure", "measure"],
    ],
  ],
  [
    "Display",
    [
      ["view.dimensions", "dims"],
      ["view.roofs", "roofOff"],
      ["view.dollhouse", "dollhouse"],
      ["view.look.shaded", "sun"],
      ["tool.section", "section"],
      ["tool.garden", "garden"],
      ["tool.route", "route"],
      ["tool.walk", "walk"],
      ["view.lightTheme", "theme"],
    ],
  ],
];

export function Toolbar() {
  return (
    <div class="toolbar" role="toolbar" aria-label="Tools">
      <For each={GROUPS}>
        {([label, buttons]) => (
          <Group label={label}>
            <For each={buttons}>
              {([action, icon]) => <ToolButton action={action} icon={icon} />}
            </For>
          </Group>
        )}
      </For>
    </div>
  );
}
