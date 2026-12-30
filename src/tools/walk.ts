/** Walking [VIEW-06]. In a plan that shows beside it, a click puts you there. */

import type { Session } from "../app/session.ts";
import type { Tool } from "./tool.ts";

export function walkTool(session: Session): Tool {
  return {
    id: "walk",
    prompt: () =>
      session.walker.at()
        ? "Click where to go. Drag to look around. W A S D or arrows walk. Esc: stop"
        : "Draw a room first, to walk in",
    onUp(p, click) {
      const { buildingId, levelId } = session.place();
      if (click && buildingId && levelId) session.walker.jump(buildingId, levelId, p.p);
    },
  };
}
