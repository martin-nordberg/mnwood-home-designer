/** The select tool: click to select, Shift- or Ctrl-click to add. */

import type { SelItem } from "../app/selection.ts";
import type { Session } from "../app/session.ts";
import { here } from "./shared.ts";
import type { Tool } from "./tool.ts";

export function selectTool(session: Session): Tool {
  const { selection } = session;
  return {
    id: "select",
    prompt: () => "",
    highlights: true,
    onUp(p, click) {
      if (!click) return;
      const [h, hit] = [here(session), p.hit()];
      const item = h && hit ? ({ ...hit, ...h.at } as SelItem) : undefined;
      if (p.shift || p.ctrl) {
        if (item) selection.toggle(item);
      } else selection.set(item ? [item] : []);
    },
  };
}
