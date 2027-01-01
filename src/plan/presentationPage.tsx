/** The presentation page as it's printed [OUT-05]. */

import { For, Show } from "solid-js";
import { PlanShapes } from "./PlanDrawing.tsx";
import { FACT_LINE, type Presentation, type PresentationLayout } from "./presentation.ts";
import { MARGIN, scaleName, TEXT } from "./sheet.ts";

export function PresentationPage(props: {
  page: Presentation;
  layout: PresentationLayout;
  preview?: boolean;
}) {
  const w = () => props.layout.size[0];
  const h = () => props.layout.size[1];
  const k = () => props.layout.grown;
  const edge = () => MARGIN * 0.6;
  const size = (v: number) => String(v * k());
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      class="plan paper presentation"
      viewBox={`0 0 ${w()} ${h()}`}
      style={
        props.preview
          ? { width: "100%", height: "auto" }
          : { width: `${w()}in`, height: `${h()}in` }
      }
      role="img"
      aria-label={`${props.page.title}, presentation page`}
      font-size={String(TEXT)}
    >
      <rect
        class="page-frame"
        x={edge()}
        y={edge()}
        width={w() - 2 * edge()}
        height={h() - 2 * edge()}
      />
      <rect
        class="page-frame thin"
        x={edge() + 0.07}
        y={edge() + 0.07}
        width={w() - 2 * edge() - 0.14}
        height={h() - 2 * edge() - 0.14}
      />
      <text class="page-title" x={w() / 2} y={MARGIN + 0.45 * k()} font-size={size(0.42)}>
        {props.page.title}
      </text>
      <text class="page-notes" x={w() / 2} y={MARGIN + 0.74 * k()} font-size={size(0.16)}>
        {props.page.notes}
      </text>
      <Show when={props.layout.picture}>
        {(r) => (
          <image
            href={props.page.picture?.href}
            x={r().x}
            y={r().y}
            width={r().width}
            height={r().height}
          />
        )}
      </Show>
      <Show when={props.layout.facts}>
        {(r) => (
          <For each={props.page.facts}>
            {([what, much], i) => {
              const y = () => r().y + (i() + 0.7) * FACT_LINE * k();
              return (
                <>
                  <text x={r().x} y={y()} font-size={size(0.14)} style={{ "text-anchor": "start" }}>
                    {what}
                  </text>
                  <text
                    x={r().x + r().width}
                    y={y()}
                    font-size={size(0.14)}
                    style={{ "text-anchor": "end" }}
                  >
                    {much}
                  </text>
                </>
              );
            }}
          </For>
        )}
      </Show>
      <For each={props.layout.drawings}>
        {(d) => (
          <>
            <g
              transform={`translate(${d.origin[0]} ${d.origin[1]}) scale(${props.layout.scale})`}
              font-size={String(props.layout.letters / props.layout.scale)}
            >
              <PlanShapes prims={d.prims} />
            </g>
            <text
              class="page-caption"
              x={d.x + d.width / 2}
              y={d.y + d.height - 0.08 * k()}
              font-size={size(0.15)}
            >
              {d.title}
            </text>
          </>
        )}
      </For>
      <text
        x={MARGIN}
        y={h() - MARGIN - 0.05 * k()}
        font-size={size(0.12)}
        style={{ "text-anchor": "start" }}
      >
        {props.layout.standard === undefined
          ? "Fitted to the page"
          : `Scale ${scaleName(props.layout.standard)}`}
      </text>
      <text
        x={w() - MARGIN}
        y={h() - MARGIN - 0.05 * k()}
        font-size={size(0.12)}
        style={{ "text-anchor": "end" }}
      >
        {props.page.date}
      </text>
    </svg>
  );
}
