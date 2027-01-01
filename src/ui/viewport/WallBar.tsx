/** Which wall is seen from inside its room, and turning to the next one [VIEW-03]. */

import { Show, useContext } from "solid-js";
import { SessionContext } from "../../app/session.ts";
import { turnWall, wallNow } from "../../app/wallView.ts";

export function WallBar() {
  const session = useContext(SessionContext);
  const wall = () => wallNow(session.place().variant, session.ui.wall());
  return (
    <Show when={wall()}>
      {(w) => (
        <fieldset class="wall-bar" aria-label="Wall">
          <button
            type="button"
            aria-label="Turn left"
            data-tip="The next wall to the left"
            onClick={() => turnWall(session, -1)}
          >
            ‹
          </button>
          <span>{w().view.name}</span>
          <button
            type="button"
            aria-label="Turn right"
            data-tip="The next wall to the right"
            onClick={() => turnWall(session, 1)}
          >
            ›
          </button>
        </fieldset>
      )}
    </Show>
  );
}
