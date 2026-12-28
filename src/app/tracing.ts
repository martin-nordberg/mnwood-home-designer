/** Puts a picture under the plan and asks for its scale [FILE-07]. */

import { setTracing } from "../commands/tracing.ts";
import { newId } from "../model/ids.ts";
import { readImage } from "./images.ts";
import type { Session } from "./session.ts";

/** How wide a new picture is until its scale is set: about a house and some yard. */
const FIRST_WIDTH = 60 * 12;

export async function insertTracing(session: Session, file: File): Promise<void> {
  const { ui, store, place } = session;
  const asset = await readImage(file).catch(() => undefined);
  if (!asset) return ui.notify(`${file.name} isn't a picture this browser can read.`, "error");
  const { buildingId: building, levelId: level } = place();
  if (!building || !level) return;
  const scale = FIRST_WIDTH / asset.width;
  const r = store.dispatch(setTracing, {
    building,
    level,
    id: newId(),
    asset,
    tracing: {
      x: FIRST_WIDTH / 2,
      y: (asset.height * scale) / 2,
      scale,
      angle: 0,
      opacity: 0.5,
      locked: false,
      hidden: false,
    },
  });
  if (!r.ok) return ui.notify(r.error, "error");
  ui.viewRequests.emit({ kind: "fit" });
  session.tools.set("scaleImage");
}
