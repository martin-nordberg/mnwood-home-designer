/** Routes, routines and the traffic map over the plan [FLOW-02, FLOW-03, FLOW-04]. */

import { createMemo, For, Show, useContext } from "solid-js";
import { SessionContext } from "../../app/session.ts";
import { walkGrid } from "../../flow/grid.ts";
import type { RoutineWay } from "../../flow/routines.ts";
import { formatAbout } from "../../model/format.ts";
import type { FlowPlace } from "../../plan/flowShapes.ts";
import { routePath, spotOn, trafficPaths } from "../../plan/flowShapes.ts";
import { routineTint } from "../properties/routineTint.ts";

export function FlowShapes(props: { scale: number }) {
  const { flow, ui, place, store } = useContext(SessionContext);
  const at = (): FlowPlace | undefined => {
    const { variant, buildingId, levelId } = place();
    return buildingId && levelId ? { variant, building: buildingId, level: levelId } : undefined;
  };
  const picking = () => ui.tool() === "route";
  const traffic = createMemo(() => {
    const a = at();
    return a && ui.trafficShown() ? trafficPaths(a, walkGrid(a.variant), flow.traffic()) : [];
  });
  /** The route, or else the routines that aren't hidden. */
  const lines = createMemo(() => {
    const a = at();
    if (!a || !picking()) return [];
    const g = walkGrid(a.variant);
    const draw = (way: RoutineWay, tint: string, strong: boolean) => ({
      tint,
      strong,
      d: way.legs.map((l) => (l ? routePath(a, g, l) : "")).join(""),
      stops: way.stops.flatMap((s, n) => {
        const p = spotOn(a, g, s);
        return p ? [{ p, n }] : [];
      }),
      tight: strong
        ? way.tight.flatMap((t) => {
            const p = spotOn(a, g, t);
            return p ? [{ p, width: t.width }] : [];
          })
        : [],
    });
    const route = flow.route();
    if (route) return [draw(route, "route", true)];
    const adding = flow.adding();
    const ways = flow.ways().get(store.variant());
    return Object.entries(a.variant.routines ?? {}).flatMap(([id, r], n) => {
      const way = ways?.get(id);
      if (!way || (adding ? adding !== id : r.hidden)) return [];
      return [draw(way, routineTint(n), adding === id)];
    });
  });
  const px = (n: number) => n / props.scale;
  return (
    <g class="plan-flow">
      <For each={traffic()} keyed={false}>
        {(d, n) => <path class={`flow-traffic busy-${n}`} d={d()} />}
      </For>
      <For each={lines()} keyed={false}>
        {(l) => (
          <g class={["flow-way", `suite-${l().tint}`, { strong: l().strong }]}>
            <path d={l().d} />
            <For each={l().stops} keyed={false}>
              {(s) => (
                <>
                  <circle cx={s().p[0]} cy={-s().p[1]} r={px(l().strong ? 9 : 4)} />
                  <Show when={l().strong}>
                    <text x={s().p[0]} y={-s().p[1]} dy="0.35em" font-size={String(px(11))}>
                      {s().n + 1}
                    </text>
                  </Show>
                </>
              )}
            </For>
            <For each={l().tight} keyed={false}>
              {(t) => (
                <g class="flow-tight">
                  <circle cx={t().p[0]} cy={-t().p[1]} r={px(7)} />
                  <text x={t().p[0] + px(11)} y={-t().p[1]} dy="0.35em" font-size={String(px(11))}>
                    {formatAbout(t().width)}
                  </text>
                </g>
              )}
            </For>
          </g>
        )}
      </For>
    </g>
  );
}
