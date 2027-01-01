// Copied from Emmenwood Designer, src/ui/status/StatusBar.tsx at 9e81b76, and changed.
/** The status bar: tool and prompt, pointer position, selection. */

import { Show, useContext } from "solid-js";
import { ActionsContext } from "../../app/context.ts";
import { SessionContext } from "../../app/session.ts";
import type { ToolId } from "../../app/ui.ts";
import { formatAbout } from "../../model/format.ts";

/** Tools without a button of their own. */
const TOOL_NAMES: Partial<Record<ToolId, string>> = { place: "Place", scaleImage: "Scale image" };

export function StatusBar() {
  const { store, ui, selection, tools } = useContext(SessionContext);
  const actions = useContext(ActionsContext);
  const coords = () => (ui.cursor() ?? []).map((v, k) => `${"XY"[k]} ${formatAbout(v)}`).join("  ");
  return (
    <div class="status">
      <span class="status-tool">
        {TOOL_NAMES[ui.tool()] ?? actions.get(`tool.${ui.tool()}`).label}
      </span>
      <span class="status-prompt" aria-live="polite">
        {tools.tool().prompt() || ui.prompt()}
      </span>
      <Show when={store.dirty()}>
        <span class="status-flag subtle" data-tip="There are unsaved changes">
          Unsaved
        </span>
      </Show>
      <span class="status-coords">{coords()}</span>
      <span class="status-sel">
        {selection.items().length ? `${selection.items().length} selected` : ""}
      </span>
    </div>
  );
}
