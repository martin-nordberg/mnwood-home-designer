/** The plan in a viewport [VIEW-01]: the drawing, a grid, and what's selected or pointed at. */

import { createMemo, For, Show, useContext } from "solid-js";
import type { SelItem } from "../../app/selection.ts";
import { SessionContext } from "../../app/session.ts";
import { underlayLevel } from "../../app/underlay.ts";
import { wallNow } from "../../app/wallView.ts";
import { headroom } from "../../derive/headroom.ts";
import { platformsOn } from "../../derive/platforms.ts";
import { chimneysOn, roofsAt } from "../../derive/roofs.ts";
import { type Cut, lineFromSite, looking } from "../../derive/section.ts";
import { levelStairs, stairPlan } from "../../derive/stairs.ts";
import { PlanDrawing, type PlanPlace } from "../../plan/PlanDrawing.tsx";
import { itemPath, type PlanItem, stairParts } from "../../plan/pick.ts";
import {
  createKeeper,
  levelPrimitives,
  pathData,
  polygonOps,
  underlayPath,
} from "../../plan/primitives.ts";
import { roofPath } from "../../plan/roofShapes.ts";
import { tracingCorners } from "../../plan/tracing.ts";
import { type Projection, project } from "../../render/projection.ts";
import { visibleDims } from "../../tools/shared.ts";
import { FlowShapes } from "./FlowShapes.tsx";
import { ToolShapes } from "./ToolShapes.tsx";

/** Where the building's zero is in the viewport. */
export function planPlace(proj: Projection): PlanPlace {
  return { ...project(proj, 0, 0, 0), scale: 1 / proj.unitsPerPx };
}

/** One-foot squares behind a plan when there's room for them, and always ten-foot ones. */
export function planGrid({ x, y, scale }: PlanPlace) {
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
  const building = () => place().variant.buildings[place().buildingId ?? ""];
  const stairs = () => {
    const [b, id] = [building(), place().levelId];
    return b && id ? levelStairs(b, id) : {};
  };
  const roofs = () => {
    const [b, id] = [building(), place().levelId];
    return b && id ? roofsAt(b, id) : [];
  };
  const high = () => {
    const [b, id] = [building(), place().levelId];
    return b && id ? headroom(b, id) : undefined;
  };
  const chimneys = () => {
    const [b, id] = [building(), place().levelId];
    return b && id ? chimneysOn(b, id) : [];
  };
  const platforms = () => {
    const [b, id] = [building(), place().levelId];
    return b && id ? platformsOn(b, id) : [];
  };
  /** Roofs are being worked on. */
  const roofing = () => {
    const kind = selection.one()?.kind;
    return ui.tool() === "roof" || ["roof", "roofEdge", "dormer"].includes(kind ?? "");
  };
  const prims = createMemo(() => {
    const level = place().level;
    const { fullDims } = store.model().settings;
    return keep(
      level
        ? levelPrimitives(level, {
            text: text(),
            dims: ui.dimensionsVisible(),
            full: fullDims,
            ...stairs(),
            roofs: roofs(),
            chimneys: chimneys(),
            platforms: platforms(),
            headroom: high(),
            privacy: ui.privacyTints(),
            suites: ui.suiteTints() ? place().variant.suites : undefined,
            roofDetail: roofing(),
          })
        : [],
    );
  });
  /** The item's outline, if it's on the level shown. */
  const outline = (s: SelItem | undefined) => {
    const { level, levelId, buildingId } = place();
    if (s?.kind === "roof" || s?.kind === "roofEdge") {
      const [id, edge] = s.id.split("/");
      const plan = s.building === buildingId && roofs().find((r) => r.id === id);
      return plan ? roofPath(plan, edge) : "";
    }
    if (s?.kind === "platform") {
      const plan = s.building === buildingId && platforms().find((p) => p.id === s.id);
      return plan ? pathData(polygonOps(plan.outline)) : "";
    }
    if (s?.kind === "dormer" || s?.kind === "chimney") {
      if (s.building !== buildingId) return "";
      const all = s.kind === "dormer" ? roofs().flatMap((r) => r.dormers) : chimneys();
      const plan = all.find((x) => x.id === s.id);
      return plan ? pathData(polygonOps(plan.outline)) : "";
    }
    if (s?.kind === "stair") {
      const b = s.building === buildingId ? building() : undefined;
      const plan = b && stairPlan(b, s.id);
      return plan ? pathData(stairParts(plan, levelId).flatMap(polygonOps)) : "";
    }
    if (!level || !s || !("level" in s) || s.level !== levelId || s.building !== buildingId)
      return "";
    if (s.kind === "tracing") {
      const x = tracing();
      return x ? pathData(polygonOps(tracingCorners(x.t, x.asset))) : "";
    }
    if (!("id" in s)) return "";
    return itemPath(
      level,
      s as PlanItem,
      s.kind === "dim" ? visibleDims(session, level) : [],
      textSize() / at().scale,
    );
  };
  /** The section's line, with arrows the way you look [VIEW-09]. */
  const section = () => {
    const { line, on } = ui.section();
    const b = building();
    if (!line || !b || !(on || ui.tool() === "section")) return undefined;
    return { on, ...cutLine(lineFromSite(b.place, line)) };
  };
  /** The wall that's seen from inside, from where it is [VIEW-03]. */
  const wall = () => {
    const w = wallNow(place().variant, ui.wall());
    if (!w || w.ref.building !== place().buildingId || w.ref.level !== place().levelId)
      return undefined;
    const { line, cut, x } = w.view;
    const at = (v: number): [number, number] => [
      line.at[0] + line.u[0] * v - line.v[0] * cut,
      line.at[1] + line.u[1] * v - line.v[1] * cut,
    ];
    return cutLine({ a: at(x[0]), b: at(x[1]) });
  };
  const cutLine = (s: Cut) => {
    const [nx, ny] = looking(s);
    const u = 14 / at().scale;
    const arrow = ([x, y]: readonly [number, number]) =>
      pathData(
        polygonOps([
          [x + ny * 0.4 * u, y - nx * 0.4 * u],
          [x + nx * u, y + ny * u],
          [x - ny * 0.4 * u, y + nx * 0.4 * u],
        ]),
      );
    return {
      arrows: arrow(s.a) + arrow(s.b),
      line: pathData([
        ["M", ...s.a],
        ["L", ...s.b],
      ]),
    };
  };
  const shapes = () => tools.tool().shapes?.() ?? [];
  /** Sizes are showing, so the names step back. */
  const measuring = () => shapes().some((s) => s.kind === "label");
  const tracing = () => {
    const t = place().level?.tracing;
    const asset = t && !t.hidden ? store.model().assets[t.asset] : undefined;
    return t && asset && { t, asset };
  };
  const Tracing = () => (
    <Show when={tracing()}>
      {(x) => (
        <image
          class="plan-tracing"
          href={x().asset.data}
          width={x().asset.width}
          height={x().asset.height}
          opacity={x().t.opacity}
          transform={`translate(${x().t.x} ${-x().t.y}) rotate(${-x().t.angle}) scale(${x().t.scale}) translate(${-x().asset.width / 2} ${-x().asset.height / 2})`}
        />
      )}
    </Show>
  );
  const underlay = createMemo(() => {
    const level = underlayLevel(place(), ui.underlay());
    return level && underlayPath(level);
  });
  const style = () => prefs.prefs().planStyle;
  return (
    <div
      class={[
        "plan-view",
        { [style()]: style() !== "theme", measuring: measuring(), traced: !!tracing() },
      ]}
      style={planGrid(at())}
    >
      <PlanDrawing
        prims={prims()}
        place={at()}
        textSize={textSize()}
        under={
          <>
            <Tracing />
            <Show when={underlay()}>{(d) => <path class="plan-underlay" d={d()} />}</Show>
          </>
        }
      >
        <Show when={outline(ui.hover())}>{(d) => <path class="plan-hover" d={d()} />}</Show>
        <For each={selection.items()}>{(s) => <path class="plan-selected" d={outline(s)} />}</For>
        <Show when={section()}>
          {(s) => (
            <g class={["plan-section", { off: !s().on }]}>
              <path class="plan-section-line" d={s().line} />
              <path class="plan-section-arrows" d={s().arrows} />
            </g>
          )}
        </Show>
        <Show when={wall()}>
          {(s) => (
            <g class="plan-section">
              <path class="plan-section-line" d={s().line} />
              <path class="plan-section-arrows" d={s().arrows} />
            </g>
          )}
        </Show>
        <FlowShapes scale={at().scale} />
        <ToolShapes shapes={shapes()} scale={at().scale} />
      </PlanDrawing>
    </div>
  );
}
