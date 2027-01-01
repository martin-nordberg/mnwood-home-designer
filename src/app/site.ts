/** Going from a building to the site it stands on, and back [SITE-03]. */

import type { Session } from "./session.ts";
import type { ToolId } from "./ui.ts";

/** These also work on the site. */
export const ON_SITE: readonly ToolId[] = ["select", "walk", "paint", "garden"];

/** Shows the whole site in the plan. */
export function goToSite(session: Session): void {
  const { ui, tools } = session;
  if (!ON_SITE.includes(ui.tool())) tools.set("select");
  ui.chooseSite();
}
