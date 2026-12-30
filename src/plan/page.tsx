/** A floor plan on paper, with its title, scale bar and north [OUT-01]. */

import { For, Show } from "solid-js";
import { PlanShapes } from "./PlanDrawing.tsx";
import { barFeet, type Layout, MARGIN, type PlanSheet, STRIP, scaleName, TEXT } from "./sheet.ts";

export function PlanPage(props: {
  sheet: PlanSheet;
  layout: Layout;
  /** As large as the space it's put in, instead of its size on paper. */
  preview?: boolean;
}) {
  // Several pages can be in the document at once.
  const clip = `page-${Math.random().toString(36).slice(2, 9)}`;
  const w = () => props.layout.size[0];
  const h = () => props.layout.size[1];
  const line = () => h() - MARGIN - STRIP;
  const bar = () => barFeet(props.layout.scale);
  const barAt = () => w() / 2 - (bar() * 12 * props.layout.scale) / 2;
  const parts = () => [0, 1, 2, 3].map((i) => i * bar() * 3 * props.layout.scale);
  const left = { "text-anchor": "start" } as const;
  const right = { "text-anchor": "end" } as const;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      class="plan paper"
      viewBox={`0 0 ${w()} ${h()}`}
      style={
        props.preview
          ? { width: "100%", height: "auto" }
          : { width: `${w()}in`, height: `${h()}in` }
      }
      role="img"
      aria-label={`${props.sheet.title}, ${props.sheet.subtitle}`}
      font-size={String(TEXT)}
    >
      <defs>
        <clipPath id={clip}>
          <rect x={MARGIN} y={MARGIN} width={w() - 2 * MARGIN} height={line() - MARGIN} />
        </clipPath>
      </defs>
      <g clip-path={`url(#${clip})`}>
        <g
          transform={`translate(${props.layout.origin[0]} ${props.layout.origin[1]}) scale(${props.layout.scale})`}
          font-size={String(TEXT / props.layout.scale)}
        >
          <PlanShapes prims={props.layout.prims} />
        </g>
      </g>
      <path class="page-line" d={`M${MARGIN} ${line()}H${w() - MARGIN}`} />
      <text x={MARGIN} y={line() + 0.26} style={left} font-size="0.18" font-weight="600">
        {props.sheet.title}
      </text>
      <text x={MARGIN} y={line() + 0.48} style={left} font-size="0.13">
        {props.sheet.subtitle}
      </text>
      <g transform={`translate(${barAt()} ${line() + 0.2})`}>
        <For each={parts()}>
          {(x, i) => (
            <rect
              class={i() % 2 ? "page-bar" : "page-bar full"}
              x={x}
              y="0"
              width={bar() * 3 * props.layout.scale}
              height="0.07"
            />
          )}
        </For>
        <For each={[0, 0.5, 1]}>
          {(k) => (
            <text x={k * bar() * 12 * props.layout.scale} y="0.21">
              {`${k * bar()}${k === 1 ? " ft" : ""}`}
            </text>
          )}
        </For>
      </g>
      <text x={w() - MARGIN - 0.55} y={line() + 0.26} style={right} font-size="0.13">
        {props.layout.standard === undefined
          ? "Fitted to the page"
          : scaleName(props.layout.standard)}
      </text>
      <text x={w() - MARGIN - 0.55} y={line() + 0.48} style={right}>
        {props.sheet.date}
      </text>
      <Show when={props.sheet.north !== undefined}>
        <g
          class="page-north"
          transform={`translate(${w() - MARGIN - 0.22} ${line() + 0.34}) rotate(${-(props.sheet.north ?? 0)})`}
        >
          <path class="page-line" d="M0 0.2V-0.17M-0.06 -0.05L0 -0.17L0.06 -0.05" />
          <text y="-0.19" transform="translate(0 0)" font-size="0.1">
            N
          </text>
        </g>
      </Show>
      <Show when={!props.layout.fits}>
        <text class="page-warning" x={w() / 2} y={line() - 0.1}>
          Larger than the page
        </text>
      </Show>
    </svg>
  );
}
