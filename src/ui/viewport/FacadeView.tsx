/** What shows over an elevation: what's selected in it, with its handles [VIEW-11]. */

import { Show, useContext } from "solid-js";
import { SessionContext } from "../../app/session.ts";
import { pathData } from "../../plan/primitives.ts";
import { type Projection, project } from "../../render/projection.ts";
import type { FaceView } from "../../tools/facade.ts";
import { ToolShapes } from "./ToolShapes.tsx";

/** How much of the walls and the floor around a room shows, in inches. Over the ceiling, none. */
export const RIM = 5;

export function FacadeView(props: { proj: Projection; view: FaceView }) {
  const { tools, place, store } = useContext(SessionContext);
  const shapes = () => tools.facade.shapes(props.view);
  const scale = () => 1 / props.proj.unitsPerPx;
  const zero = () => {
    const { wall } = props.view;
    const at = (wall ? place().variant.buildings[wall.ref.building] : place().building)?.place;
    return project(props.proj, at?.x ?? 0, at?.y ?? 0, at?.floorZ ?? 0);
  };
  const text = () => store.model().settings.dimTextSize / scale();
  /** Over all that isn't in the room. */
  const mask = () => {
    const { wall } = props.view;
    if (!wall) return undefined;
    const { line, x, z } = wall.view;
    const from = line.at[0] * line.u[0] + line.at[1] * line.u[1];
    const box = (a: number, b: number, c: number, d: number) =>
      pathData([["M", a, c], ["L", b, c], ["L", b, d], ["L", a, d], ["Z"]]);
    const [a, b] = [from + x[0] - RIM, from + x[1] + RIM];
    const [c, d] = [wall.floor + z[0] - RIM, wall.floor + z[1]];
    const far = 20000;
    return { all: box(a - far, b + far, c - far, d + far) + box(a, b, c, d), rim: box(a, b, c, d) };
  };
  return (
    <Show when={shapes().length || mask()}>
      <svg class="plan viewport-overlay facade" aria-hidden="true">
        <g
          transform={`translate(${zero().x} ${zero().y}) scale(${scale()})`}
          font-size={String(text())}
        >
          <Show when={mask()}>
            {(m) => (
              <>
                <path class="facade-mask" fill-rule="evenodd" d={m().all} />
                <path class="facade-rim" d={m().rim} />
              </>
            )}
          </Show>
          <ToolShapes shapes={shapes()} scale={scale()} />
        </g>
      </svg>
    </Show>
  );
}
