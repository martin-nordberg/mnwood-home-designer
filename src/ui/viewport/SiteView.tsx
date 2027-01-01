/** The site plan in a viewport [SITE-03]. */

import { createMemo, For, Show, useContext } from "solid-js";
import type { SelItem } from "../../app/selection.ts";
import { SessionContext } from "../../app/session.ts";
import { PlanDrawing } from "../../plan/PlanDrawing.tsx";
import { createKeeper } from "../../plan/primitives.ts";
import { siteItemPath, sitePrims } from "../../plan/sitePlan.ts";
import type { Projection } from "../../render/projection.ts";
import { planGrid, planPlace } from "./PlanView.tsx";
import { ToolShapes } from "./ToolShapes.tsx";

export function SiteView(props: { proj: Projection }) {
  const { store, place, selection, ui, prefs, tools } = useContext(SessionContext);
  const keep = createKeeper();
  const at = () => planPlace(props.proj);
  const prims = createMemo(() => keep(sitePrims(place().variant)));
  const outline = (s: SelItem | undefined) =>
    s?.kind === "building" || s?.kind === "feature" ? siteItemPath(place().variant, s) : "";
  const style = () => prefs.prefs().planStyle;
  return (
    <div
      class={["plan-view", "site-view", { [style()]: style() !== "theme" }]}
      style={planGrid(at())}
    >
      <PlanDrawing
        label="Site plan"
        prims={prims()}
        place={at()}
        textSize={store.model().settings.dimTextSize}
      >
        <Show when={outline(ui.hover())}>{(d) => <path class="plan-hover" d={d()} />}</Show>
        <For each={selection.items()}>{(s) => <path class="plan-selected" d={outline(s)} />}</For>
        <ToolShapes shapes={tools.tool().shapes?.() ?? []} scale={at().scale} />
      </PlanDrawing>
      <NorthArrow north={place().variant.site.north} />
    </div>
  );
}

/** In the corner, at the same size however far one zooms [SITE-06]. */
function NorthArrow(props: { north: number }) {
  return (
    <svg class="north-arrow" viewBox="-30 -30 60 60" role="img" aria-label="North">
      <g transform={`rotate(${-props.north})`}>
        <circle r="15" />
        <path d="M0 -15L5 9L0 5L-5 9Z" />
        <text y="-18">N</text>
      </g>
    </svg>
  );
}
