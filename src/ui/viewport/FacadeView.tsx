/** What shows over an elevation: the selected door or window with its handles [VIEW-11]. */

import { Show, useContext } from "solid-js";
import { SessionContext } from "../../app/session.ts";
import type { P2 } from "../../derive/wallGraph.ts";
import { type Projection, project } from "../../render/projection.ts";
import { ToolShapes } from "./ToolShapes.tsx";

export function FacadeView(props: { proj: Projection; right: P2 }) {
  const { tools, place, store } = useContext(SessionContext);
  const shapes = () => tools.facade.shapes(props.right);
  const scale = () => 1 / props.proj.unitsPerPx;
  const zero = () => {
    const at = place().building?.place;
    return project(props.proj, at?.x ?? 0, at?.y ?? 0, at?.floorZ ?? 0);
  };
  const text = () => store.model().settings.dimTextSize / scale();
  return (
    <Show when={shapes().length}>
      <svg class="plan viewport-overlay facade" aria-hidden="true">
        <g
          transform={`translate(${zero().x} ${zero().y}) scale(${scale()})`}
          font-size={String(text())}
        >
          <ToolShapes shapes={shapes()} scale={scale()} />
        </g>
      </svg>
    </Show>
  );
}
