/** Another variant's plan beside the one that's edited, only to look at [FILE-11]. */

import { createMemo, For, useContext } from "solid-js";
import { SessionContext } from "../../app/session.ts";
import { twinOf } from "../../app/twin.ts";
import { headroom } from "../../derive/headroom.ts";
import { platformsOn } from "../../derive/platforms.ts";
import { chimneysOn, roofsAt } from "../../derive/roofs.ts";
import { levelStairs } from "../../derive/stairs.ts";
import { PlanDrawing } from "../../plan/PlanDrawing.tsx";
import { createKeeper, levelPrimitives } from "../../plan/primitives.ts";
import type { Projection } from "../../render/projection.ts";
import { planGrid, planPlace } from "./PlanView.tsx";

export function ComparePlan(props: { proj: Projection }) {
  const { store, place, ui, prefs } = useContext(SessionContext);
  const keep = createKeeper();
  const at = () => planPlace(props.proj);
  const size = () => store.model().settings.dimTextSize;
  const text = createMemo(() => 2 ** (Math.ceil(Math.log2(size() / at().scale) * 4) / 4));
  const variant = () => store.model().variants[ui.compare() ?? ""];
  const prims = createMemo(() => {
    const v = variant();
    const twin = v && twinOf(place(), v);
    if (!twin) return keep([]);
    const { building: b, levelId, level } = twin;
    return keep(
      levelPrimitives(level, {
        text: text(),
        dims: ui.dimensionsVisible(),
        full: store.model().settings.fullDims,
        ...levelStairs(b, levelId),
        roofs: roofsAt(b, levelId),
        chimneys: chimneysOn(b, levelId),
        platforms: platformsOn(b, levelId),
        headroom: headroom(b, levelId),
        privacy: ui.privacyTints(),
        suites: ui.suiteTints() ? v.suites : undefined,
      }),
    );
  });
  const others = () =>
    store.model().variantOrder.flatMap((id) => {
      const name = store.model().variants[id]?.name;
      return name !== undefined && id !== store.variant() ? [{ id, name }] : [];
    });
  const style = () => prefs.prefs().planStyle;
  return (
    <>
      <div
        class={["plan-view", "compare", { [style()]: style() !== "theme" }]}
        style={planGrid(at())}
      >
        <PlanDrawing
          prims={prims()}
          place={at()}
          textSize={size()}
          label={`Plan of ${variant()?.name ?? "another variant"}`}
        />
      </div>
      <select
        class="prop-select compare-choice"
        aria-label="Compare with"
        data-tip="This side is only to look at"
        onChange={(e) => ui.setCompare(e.currentTarget.value)}
      >
        <For each={others()} keyed={(o) => o.id}>
          {(o) => (
            <option value={o().id} selected={o().id === ui.compare()}>
              {o().name}
            </option>
          )}
        </For>
      </select>
    </>
  );
}
