/** `?trial=print`: a plan to scale on several papers, with marks that show any wrong scaling. */

import { render } from "@solidjs/web";
import { createSignal, For } from "solid-js";
import { demoHouse } from "../app/demo.ts";
import type { Building, Level, Variant } from "../model/types.ts";
import { PlanShapes } from "../plan/PlanDrawing.tsx";
import { PAPERS, type PaperId, paper } from "../plan/paper.ts";
import { levelPrimitives, type Prim } from "../plan/primitives.ts";
import { printPages } from "../plan/print.tsx";
import "../plan/plan.css";
import "./trials.css";

/** 1/4″ = 1′. */
const SCALE = 1 / 48;
const TEXT = 0.11;

function samplePlan(): Prim[] {
  const d = demoHouse();
  const v = d.variants[d.variantOrder[0] as string] as Variant;
  const b = v.buildings[v.buildingOrder[0] as string] as Building;
  return levelPrimitives(b.levels[b.firstFloor] as Level);
}

/** A page with the plan in the middle, rulers along two edges and a 1″ square. */
function TestPage(props: { id: PaperId; prims: Prim[] }) {
  const size = () => paper(props.id).size;
  const [w, h] = [() => size()[0], () => size()[1]];
  const ticks = (length: number) => Array.from({ length: Math.floor(length) - 1 }, (_, i) => i + 1);
  // The sample house is 40 × 28 ft.
  const x = () => (w() - 480 * SCALE) / 2;
  const y = () => (h() + 336 * SCALE) / 2;
  return (
    <svg
      class="plan paper"
      viewBox={`0 0 ${w()} ${h()}`}
      style={{ width: `${w()}in`, height: `${h()}in` }}
      role="img"
      aria-label={`${paper(props.id).name} test page`}
      font-size={String(TEXT)}
    >
      <rect
        class="page-frame"
        x="0.5"
        y="0.5"
        width={w() - 1}
        height={h() - 1}
        fill="none"
        stroke="#000"
        stroke-width="0.01"
      />
      <For each={ticks(w())}>
        {(i) => (
          <>
            <path d={`M${i} 0.5v0.15`} stroke="#000" stroke-width="0.01" />
            <text x={i} y="0.78">
              {i}
            </text>
          </>
        )}
      </For>
      <For each={ticks(h())}>
        {(i) => (
          <>
            <path d={`M0.5 ${i}h0.15`} stroke="#000" stroke-width="0.01" />
            <text x="0.75" y={i + 0.04}>
              {i}
            </text>
          </>
        )}
      </For>
      <rect class="check" x="1" y={h() - 2} width="1" height="1" fill="#000" />
      <text x="1.5" y={h() - 2.1}>
        This square is 1″
      </text>
      <text x={w() / 2} y={h() - 0.7}>
        Sample house, first floor · 1/4″ = 1′ · {paper(props.id).name} · print at 100%, without
        margins or scaling
      </text>
      <g transform={`translate(${x()} ${y()}) scale(${SCALE})`} font-size={String(TEXT / SCALE)}>
        <PlanShapes prims={props.prims} />
      </g>
    </svg>
  );
}

function PrintTrial() {
  const prims = samplePlan();
  const [shown, setShown] = createSignal<PaperId>("tabloid");
  const page = (id: PaperId) => ({
    size: paper(id).size,
    body: () => <TestPage id={id} prims={prims} />,
  });
  return (
    <div class="trial">
      <aside>
        <h1>Printing trial</h1>
        <p>
          Choose a paper and print it with each PDF printer. The page is right if the frame is 1/2″
          from every edge and the numbers along it are whole inches.
        </p>
        <label>
          Paper
          <select id="paper" onChange={(e) => setShown(e.currentTarget.value as PaperId)}>
            <For each={PAPERS}>
              {(p) => (
                <option value={p.id} selected={p.id === shown()}>
                  {p.name}
                </option>
              )}
            </For>
          </select>
        </label>
        <div class="buttons">
          <button type="button" onClick={() => printPages([page(shown())])}>
            Print this page…
          </button>
          <button type="button" onClick={() => printPages(PAPERS.map((p) => page(p.id)))}>
            Print all four sizes at once…
          </button>
        </div>
      </aside>
      <div class="view paper-view">
        <TestPage id={shown()} prims={prims} />
      </div>
    </div>
  );
}

export const printTrial = (root: HTMLElement) => render(() => <PrintTrial />, root);
