/** A run of cabinets from the front, to choose one of them [FIX-12]. */

import { createMemo, For, useContext } from "solid-js";
import { SessionContext } from "../../app/session.ts";
import { contentName } from "../../commands/cabinets.ts";
import { CABINETS, COUNTER } from "../../data/cabinets.ts";
import { unitLook } from "../../derive/cabinetParts.ts";
import { boxHeight, placedUnits } from "../../derive/cabinetRuns.ts";
import { silhouette } from "../../geometry/boards.ts";
import type { CabinetRun, CabinetStyle } from "../../model/types.ts";

const SHADES = ["front-wood", "front-pull", "front-steel", "front-dark"];

export function RunFront(props: { run: CabinetRun; style: CabinetStyle }) {
  const { ui } = useContext(SessionContext);
  const units = createMemo(() => {
    const { run, style } = props;
    return placedUnits(run).map(({ unit, x }) => {
      const look = unitLook(unit, {
        kind: run.kind,
        width: unit.width,
        height: unit.shape?.height ?? boxHeight(run),
        depth: unit.shape?.depth ?? run.depth,
        ...(unit.shape ? { shape: unit.shape } : {}),
        z: run.z,
        style: unit.style ?? style,
        toe: CABINETS[run.kind].toe,
      });
      // From the back to the front.
      const boards = [
        ...look.boards.map((b) => ({ ...silhouette(b), shade: SHADES[b.slot] ?? "" })),
        ...look.glass.map((b) => ({ ...silhouette(b), shade: "front-glass" })),
      ].sort((p, q) => q.y - p.y);
      return { unit, x, boards };
    });
  });
  const top = () =>
    Math.max(
      props.run.height,
      ...units().flatMap((u) => u.boards.flatMap((p) => p.points.map((q) => q[1]))),
    );
  return (
    // biome-ignore lint/a11y/useSemanticElements: a drawing can't be a fieldset
    <svg
      class="run-front"
      viewBox={`-2 ${-top() - 2} ${props.run.width + 4} ${top() + 4}`}
      role="group"
      aria-label="The cabinets from the front"
    >
      <For each={units()} keyed={(u) => u.unit.id}>
        {(u) => (
          // biome-ignore lint/a11y/useSemanticElements: a part of a drawing
          <g
            role="button"
            tabindex="0"
            class={["run-unit", { chosen: ui.unit() === u().unit.id }]}
            aria-label={contentName(u().unit.content)}
            aria-pressed={ui.unit() === u().unit.id ? "true" : "false"}
            transform={`translate(${u().x} 0)`}
            onClick={() => ui.setUnit(u().unit.id)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" && e.key !== " ") return;
              e.preventDefault();
              ui.setUnit(u().unit.id);
            }}
          >
            <rect class="unit-back" x="0" y={-top()} width={u().unit.width} height={top()} />
            <For each={u().boards}>
              {({ points, shade }) => (
                <polygon class={shade} points={points.map(([px, z]) => `${px},${-z}`).join(" ")} />
              )}
            </For>
            <rect class="unit-frame" x="0" y={-top()} width={u().unit.width} height={top()} />
          </g>
        )}
      </For>
      <line x1="-1" x2={props.run.width + 1} y1="0" y2="0" class="front-floor" />
      {CABINETS[props.run.kind].counter && (
        <line
          class="front-counter"
          x1="0"
          x2={props.run.width}
          y1={-props.run.height + COUNTER / 2}
          y2={-props.run.height + COUNTER / 2}
        />
      )}
    </svg>
  );
}
