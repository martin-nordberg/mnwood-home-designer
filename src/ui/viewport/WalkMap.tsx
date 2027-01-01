/** The small plan in the corner while walking: where you are; a click puts you there [VIEW-06]. */

import { createMemo, Show, useContext } from "solid-js";
import { SessionContext } from "../../app/session.ts";
import { levelGraph } from "../../derive/levelGraph.ts";
import { fromSite } from "../../derive/section.ts";
import { PlanShapes } from "../../plan/PlanDrawing.tsx";
import { levelPrimitives } from "../../plan/primitives.ts";
import { stairsHere } from "../../tools/shared.ts";

const [WIDTH, HEIGHT] = [230, 170];

export function WalkMap() {
  const session = useContext(SessionContext);
  const { place, walker, tools } = session;
  const box = createMemo(() => {
    const level = place().level;
    const all = level ? levelGraph(level).outlines.flat() : [];
    if (!all.length) return undefined;
    const xs = all.map((p) => p[0]);
    const ys = all.map((p) => p[1]);
    const pad = 24;
    const [x, y] = [Math.min(...xs) - pad, Math.min(...ys) - pad];
    return { x, y, w: Math.max(...xs) + pad - x, h: Math.max(...ys) + pad - y };
  });
  /** Inches of the plan in a px. */
  const scale = () => Math.max((box()?.w ?? 1) / WIDTH, (box()?.h ?? 1) / HEIGHT);
  const prims = createMemo(() => {
    const level = place().level;
    return level
      ? levelPrimitives(level, {
          text: 9 * scale(),
          dims: false,
          full: false,
          ...stairsHere(session),
        })
      : [];
  });
  const me = () => {
    const [at, b] = [walker.at(), place().building];
    if (!at || !b) return undefined;
    const [x, y] = fromSite(b.place, [at.x, at.y]);
    return { x, y, turn: (at.yaw * 180) / Math.PI - b.place.angle };
  };
  let svg: SVGSVGElement | undefined;
  const click = (e: MouseEvent) => {
    const m = svg?.getScreenCTM()?.inverse();
    const { buildingId, levelId } = place();
    if (!m || !buildingId || !levelId) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
    walker.jump(buildingId, levelId, [p.x, -p.y]);
  };
  return (
    <div class="walk-map">
      <div class="walk-map-title">
        <span>{place().level?.name}</span>
        <button type="button" data-tip="Stop walking (Esc)" onClick={() => tools.set("select")}>
          Stop
        </button>
      </div>
      <Show when={box()}>
        {(b) => (
          // biome-ignore lint/a11y/useKeyWithClickEvents: W A S D walk
          <svg
            class="plan"
            role="img"
            aria-label="Where you are. Click to be somewhere else"
            ref={(el) => (svg = el)}
            width={WIDTH}
            height={HEIGHT}
            viewBox={`${b().x} ${-b().y - b().h} ${b().w} ${b().h}`}
            font-size={String(9 * scale())}
            onClick={click}
          >
            <rect
              class="walk-map-ground"
              x={b().x - 1000}
              y={-b().y - b().h - 1000}
              width={b().w + 2000}
              height={b().h + 2000}
            />
            <PlanShapes prims={prims()} />
            <Show when={me()}>
              {(m) => (
                <g
                  class="walk-map-me"
                  transform={`translate(${m().x} ${-m().y}) rotate(${-m().turn}) scale(${scale()})`}
                >
                  <path class="sight" d="M0 0L34 -20A40 40 0 0 1 34 20Z" />
                  <circle r="5" />
                </g>
              )}
            </Show>
          </svg>
        )}
      </Show>
    </div>
  );
}
