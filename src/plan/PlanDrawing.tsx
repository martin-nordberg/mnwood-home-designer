/**
 * Draws plan primitives as SVG. Panning and zooming change one transform and rebuild nothing.
 * Line widths and text sizes stay the same on screen at every zoom.
 */

import type { JSX } from "@solidjs/web";
import { createMemo, For, Show } from "solid-js";
import { PLAN_LAYERS, type Prim } from "./primitives.ts";

/** Where the drawing's origin is on screen, and how large an inch is. */
export interface PlanPlace {
  x: number;
  y: number;
  /** CSS pixels per inch of the building. */
  scale: number;
}

/** The usual size of its texts. */
export const TEXT_PX = 13;

/** The drawing itself, in inches of the building. Text takes the size set around it. */
export function PlanShapes(props: { prims: readonly Prim[] }) {
  const layers = createMemo(() => {
    const out = new Map(PLAN_LAYERS.map((l) => [l, [] as Prim[]]));
    for (const p of props.prims) out.get(p.layer)?.push(p);
    return out;
  });
  return (
    <For each={PLAN_LAYERS}>
      {(layer) => (
        <g data-layer={layer}>
          <For each={layers().get(layer) ?? []} keyed={(p) => p.id}>
            {(p) => <Shape prim={p()} />}
          </For>
        </g>
      )}
    </For>
  );
}

export function PlanDrawing(props: {
  prims: readonly Prim[];
  place: PlanPlace;
  label?: string;
  /** Drawn first, under everything. */
  under?: JSX.Element;
  /** CSS pixels. */
  textSize?: number;
  /** Drawn on top, in the plan's inches with its Y turned over. */
  children?: JSX.Element;
}) {
  return (
    <svg class="plan" role="img" aria-label={props.label ?? "Floor plan"}>
      <g
        transform={`translate(${props.place.x} ${props.place.y}) scale(${props.place.scale})`}
        font-size={String((props.textSize ?? TEXT_PX) / props.place.scale)}
      >
        {props.under}
        <PlanShapes prims={props.prims} />
        {props.children}
      </g>
    </svg>
  );
}

function Shape(props: { prim: Prim }) {
  const path = () => (props.prim.kind === "path" ? props.prim : undefined);
  const text = () => (props.prim.kind === "text" ? props.prim : undefined);
  return (
    <>
      <Show when={path()}>{(p) => <path class={`plan-${p().style}`} d={p().d} />}</Show>
      <Show when={text()}>
        {(t) => (
          <text
            class={`plan-${t().style}`}
            x={t().x}
            y={-t().y}
            dy={`${(t().line ?? 0) + 0.35}em`}
            style={
              t().scale === undefined || t().scale === 1 ? undefined : `font-size:${t().scale}em`
            }
            transform={t().angle ? `rotate(${-(t().angle ?? 0)} ${t().x} ${-t().y})` : undefined}
          >
            {t().text}
          </text>
        )}
      </Show>
    </>
  );
}
