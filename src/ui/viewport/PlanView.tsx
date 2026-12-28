/** The plan in a viewport [VIEW-01]: the drawing, a grid, and what's selected or pointed at. */

import { createMemo, For, Show, useContext } from "solid-js";
import type { SelItem } from "../../app/selection.ts";
import { SessionContext } from "../../app/session.ts";
import { PlanDrawing, type PlanPlace } from "../../plan/PlanDrawing.tsx";
import { itemPath, type PlanItem } from "../../plan/pick.ts";
import { createKeeper, levelPrimitives } from "../../plan/primitives.ts";
import { type Projection, project } from "../../render/projection.ts";
import { visibleDims } from "../../tools/shared.ts";
import { ToolShapes } from "./ToolShapes.tsx";

/** Where the building's zero is in the viewport. */
export function planPlace(proj: Projection): PlanPlace {
  return { ...project(proj, 0, 0, 0), scale: 1 / proj.unitsPerPx };
}

export function PlanView(props: { proj: Projection }) {
  const session = useContext(SessionContext);
  const { store, place, selection, ui, prefs, tools } = session;
  const keep = createKeeper();
  const at = () => planPlace(props.proj);
  const textSize = () => store.model().settings.dimTextSize;
  /** In steps, so that zooming doesn't work out the labels again at every turn of the wheel. */
  const text = createMemo(() => {
    const size = textSize() / at().scale;
    return 2 ** (Math.ceil(Math.log2(size) * 4) / 4);
  });
  const prims = createMemo(() => {
    const level = place().level;
    const { fullDims } = store.model().settings;
    return keep(
      level
        ? levelPrimitives(level, { text: text(), dims: ui.dimensionsVisible(), full: fullDims })
        : [],
    );
  });
  /** The item's outline, if it's on the level shown. */
  const outline = (s: SelItem | undefined) => {
    const { level, levelId, buildingId } = place();
    if (!level || !s || !("id" in s) || s.level !== levelId || s.building !== buildingId) return "";
    return itemPath(
      level,
      s as PlanItem,
      s.kind === "dim" ? visibleDims(session, level) : [],
      textSize() / at().scale,
    );
  };
  const grid = () => {
    const { x, y, scale } = at();
    // One-foot squares when there's room for them, and always ten-foot ones.
    const steps = scale * 12 >= 9 ? [120, 12] : [120];
    const line = (to: string, k: number) =>
      `linear-gradient(to ${to}, var(--plan-grid${k ? "-fine" : ""}) 1px, transparent 1px)`;
    return {
      "background-image": steps.flatMap((_, k) => [line("right", k), line("bottom", k)]).join(", "),
      "background-size": steps
        .flatMap((s) => [`${s * scale}px ${s * scale}px`])
        .flatMap((s) => [s, s])
        .join(", "),
      "background-position": `${x}px ${y}px`,
    };
  };
  const shapes = () => tools.tool().shapes?.() ?? [];
  /** Sizes are showing, so the names step back. */
  const measuring = () => shapes().some((s) => s.kind === "label");
  const style = () => prefs.prefs().planStyle;
  return (
    <div
      class={["plan-view", { [style()]: style() !== "theme", measuring: measuring() }]}
      style={grid()}
    >
      <PlanDrawing prims={prims()} place={at()} textSize={textSize()}>
        <Show when={outline(ui.hover())}>{(d) => <path class="plan-hover" d={d()} />}</Show>
        <For each={selection.items()}>{(s) => <path class="plan-selected" d={outline(s)} />}</For>
        <ToolShapes shapes={shapes()} scale={at().scale} />
      </PlanDrawing>
    </div>
  );
}
