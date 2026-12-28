/** `?trial=plan`: the plan drawing at full size, with measured panning, zooming and editing. */

import { render } from "@solidjs/web";
import { createMemo, createSignal, flush, onSettled, Show } from "solid-js";
import { PlanDrawing, type PlanPlace } from "../plan/PlanDrawing.tsx";
import { createKeeper, levelPrimitives, type Prim } from "../plan/primitives.ts";
import "../plan/plan.css";
import { BENCH, benchSite, moveCorner } from "./bench.ts";
import "./trials.css";

export interface FrameReport {
  fps: number;
  /** Frames that took over 1.5 screen refreshes. */
  late: number;
  frames: number;
  worst: number;
}
export interface PlanReport {
  pan: FrameReport;
  zoom: FrameReport;
  drag: FrameReport & { work: number; redrawn: number };
}

/** How long each of the three measurements takes. */
const MS = Number(new URLSearchParams(location.search).get("ms")) || 3000;

const nextFrame = () => new Promise<number>((r) => requestAnimationFrame(r));
const median = (list: number[]) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0;

/** Runs a change every frame and times the frames. */
async function frames(ms: number, change: (t: number) => void): Promise<FrameReport> {
  const gaps: number[] = [];
  await nextFrame();
  let last = await nextFrame();
  const start = last;
  while (last - start < ms) {
    change((last - start) / ms);
    const now = await nextFrame();
    gaps.push(now - last);
    last = now;
  }
  const refresh = median(gaps);
  return {
    fps: Math.round((gaps.length * 1000) / (last - start)),
    late: gaps.filter((g) => g > 1.5 * Math.min(refresh, 1000 / 60)).length,
    frames: gaps.length,
    worst: Math.round(Math.max(...gaps)),
  };
}

function PlanTrial() {
  const original = benchSite();
  const [site, setSite] = createSignal(original);
  const [place, setPlace] = createSignal<PlanPlace>({ x: 40, y: 500, scale: 0.22 });
  const [report, setReport] = createSignal<PlanReport | undefined>(undefined);
  const keep = createKeeper();
  let redrawn = 0;
  let before: Prim[] = [];
  const prims = createMemo(() => {
    const next = keep(
      site().flatMap((b) => [
        ...levelPrimitives(b.level, { prefix: `${b.id}/`, dims: false }),
        ...b.items,
      ]),
    );
    const old = new Set(before);
    redrawn = next.filter((p) => !old.has(p)).length;
    before = next;
    return next;
  });
  let view: HTMLDivElement | undefined;

  const measure = async () => {
    setReport(undefined);
    const home = place();
    const swing = (t: number) => Math.sin(t * Math.PI * 4);
    const pan = await frames(MS, (t) =>
      setPlace({ ...home, x: home.x + 300 * swing(t), y: home.y + 120 * swing(t * 1.3) }),
    );
    const zoom = await frames(MS, (t) => {
      const k = 1.6 ** swing(t);
      setPlace({ x: 500 - (500 - home.x) * k, y: 350 - (350 - home.y) * k, scale: home.scale * k });
    });
    setPlace(home);
    const work: number[] = [];
    const counts: number[] = [];
    const drag = await frames(MS, (t) => {
      const t0 = performance.now();
      setSite(moveCorner(original, 24 * swing(t)));
      flush();
      work.push(performance.now() - t0);
      counts.push(redrawn);
    });
    setSite(original);
    setReport({
      pan,
      zoom,
      drag: { ...drag, work: Math.round(median(work) * 10) / 10, redrawn: median(counts) },
    });
  };

  onSettled(() => {
    if (!view) return;
    const el = view;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const [mx, my] = [e.clientX - r.left, e.clientY - r.top];
      const k = Math.exp(-e.deltaY * 0.0015);
      const p = place();
      setPlace({ x: mx - (mx - p.x) * k, y: my - (my - p.y) * k, scale: p.scale * k });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  });
  const line = (name: string, r: FrameReport) =>
    `${name}: ${r.fps} frames a second, ${r.late} of ${r.frames} late, worst ${r.worst} ms`;
  return (
    <div class="trial">
      <aside>
        <h1>Plan drawing trial</h1>
        <p>
          {BENCH.buildings} buildings, {BENCH.rooms} rooms, {BENCH.walls} walls and {BENCH.items}{" "}
          openings, cabinets and fixtures: {prims().length} drawn parts. Drag to pan, and use the
          wheel to zoom.
        </p>
        <div class="buttons">
          <button type="button" onClick={() => void measure()}>
            Measure ({Math.round((3 * MS) / 1000)} seconds)
          </button>
          <button
            type="button"
            onClick={() => {
              const root = document.documentElement;
              root.dataset.theme = root.dataset.theme === "light" ? "dark" : "light";
            }}
          >
            Theme
          </button>
        </div>
        <div class="message" id="message">
          <Show when={report()}>
            {(r) => (
              <>
                <p>{line("Panning", r().pan)}</p>
                <p>{line("Zooming", r().zoom)}</p>
                <p>
                  {line("Moving a corner", r().drag)}; {r().drag.work} ms of work each,{" "}
                  {r().drag.redrawn} parts redrawn
                </p>
              </>
            )}
          </Show>
        </div>
        <output id="report" hidden>
          {report() ? JSON.stringify(report()) : ""}
        </output>
      </aside>
      <div
        class="view"
        ref={(el) => (view = el)}
        onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={(e) => {
          if (e.buttons) setPlace((p) => ({ ...p, x: p.x + e.movementX, y: p.y + e.movementY }));
        }}
      >
        <PlanDrawing prims={prims()} place={place()} />
      </div>
    </div>
  );
}

export const planTrial = (root: HTMLElement) => render(() => <PlanTrial />, root);
