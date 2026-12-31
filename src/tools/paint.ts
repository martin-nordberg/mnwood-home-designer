/** Painting [COLOR-08]. It works in 3-D and elevations, so the viewports do the pointing. */

import { targetName } from "../app/painting.ts";
import type { Session } from "../app/session.ts";
import type { Tool } from "./tool.ts";

export function paintTool(session: Session): Tool {
  const { ui, place } = session;
  return {
    id: "paint",
    prompt() {
      if (!ui.brush()) return "Choose a color on the right, then click what to paint";
      const t = ui.paintTarget();
      return t
        ? `Paints ${targetName(t, place().variant)}. Ctrl: only this surface. Shift: ${t.kind === "role" ? "only in this room" : "everywhere"}`
        : "Point at a wall, a ceiling, trim, a door or siding in a 3-D view";
    },
    onUp(_, click) {
      if (click) ui.notify("Paint in a 3-D view or an elevation.");
    },
  };
}
