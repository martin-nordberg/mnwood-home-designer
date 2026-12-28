/** Phase 0 trial (task 0.3): any roof over the drawn outlines, edge by edge. `?trial=roofs`. */

import wasmUrl from "manifold-3d/manifold.wasm?url";
import { createManifoldKernel } from "../geometry/kernel/manifold.ts";
import { facesToMesh } from "../geometry/roofs/mesh.ts";
import {
  buildRoof,
  type P2,
  type RoofEdgeKind,
  type RoofEdgeSpec,
  type RoofStyle,
  styleEdges,
} from "../geometry/roofs/roof.ts";
import { OUTLINES } from "./outlines.ts";
import { createView, type Shown } from "./view3d.ts";
import "./trials.css";

const SVG = "http://www.w3.org/2000/svg";
const KIND_COLORS: Record<RoofEdgeKind, string> = {
  slope: "#2f6db3",
  gable: "#c2571a",
  none: "#7d8288",
};

export async function roofTrial(root: HTMLElement) {
  const kernel = await createManifoldKernel({ wasmUrl });
  root.innerHTML = `<div class="trial"><aside>
    <h1>Roof trial</h1>
    <label>Outline <select id="outline"></select><span></span></label>
    <label>Style <select id="style"></select><span></span></label>
    <label>Pitch <input id="pitch" type="range" min="1" max="24" step="0.5" value="6"><output></output></label>
    <label>Overhang <input id="overhang" type="range" min="0" max="36" value="12"><output></output></label>
    <label>Uneven eaves <input id="uneven" type="checkbox"><span></span></label>
    <h2>Click an edge to change it</h2>
    <svg id="plan"></svg>
    <div id="edge"></div>
    <div id="message" class="message"></div>
  </aside><div class="view" id="view"></div></div>`;
  const $ = <T extends Element = HTMLInputElement>(id: string) =>
    root.querySelector(`#${id}`) as unknown as T;
  const view = createView($<HTMLElement>("view"));
  const outlineSelect = $<HTMLSelectElement>("outline");
  const styleSelect = $<HTMLSelectElement>("style");
  for (const name of Object.keys(OUTLINES)) outlineSelect.add(new Option(name));
  for (const s of ["gable", "hip", "shed", "flat", "gambrel", "mansard"])
    styleSelect.add(new Option(s));

  let outline: P2[] = [];
  let edges: RoofEdgeSpec[] = [];
  let selected = 0;

  const restyle = () => {
    outline = OUTLINES[outlineSelect.value] as P2[];
    selected = Math.min(selected, outline.length - 1);
    edges = styleEdges(outline, styleSelect.value as RoofStyle, {
      pitch: Number($("pitch").value),
      overhang: Number($("overhang").value),
    });
    update();
  };

  const slider = (
    name: string,
    value: number,
    [min, max, step]: [number, number, number],
    set: (v: number) => void,
  ) => {
    const label = document.createElement("label");
    const input = Object.assign(document.createElement("input"), { type: "range", min, max, step });
    input.value = String(value);
    const out = document.createElement("output");
    out.textContent = String(value);
    input.oninput = () => {
      out.textContent = input.value;
      set(Number(input.value));
      update(false);
    };
    label.append(name, input, out);
    return label;
  };

  const edgePanel = () => {
    const e = edges[selected] as RoofEdgeSpec;
    const kind = document.createElement("label");
    const select = document.createElement("select");
    for (const k of ["slope", "gable", "none"]) select.add(new Option(k));
    select.value = e.kind;
    select.onchange = () => {
      e.kind = select.value as RoofEdgeKind;
      update();
    };
    kind.append(`Edge ${selected + 1}`, select);
    const panel = $<HTMLElement>("edge");
    panel.replaceChildren(kind);
    if (e.kind === "slope")
      panel.append(
        slider("Pitch", e.pitch, [1, 24, 0.5], (v) => {
          e.pitch = v;
        }),
        slider("Raise", e.raise ?? 0, [0, 96, 6], (v) => {
          e.raise = v;
        }),
        slider("Upper pitch", e.upper?.pitch ?? 0, [0, 12, 0.5], (v) => {
          e.upper = v ? { pitch: v, height: e.upper?.height ?? 84 } : undefined;
        }),
      );
    if (e.kind !== "none")
      panel.append(
        slider("Overhang", e.overhang, [0, 36, 1], (v) => {
          e.overhang = v;
        }),
      );
  };

  const drawPlan = (faces: readonly { loops: readonly (readonly (readonly number[])[])[] }[]) => {
    const svg = $<SVGSVGElement>("plan");
    svg.replaceChildren();
    const xs = outline.map((p) => p[0]);
    const ys = outline.map((p) => -p[1]);
    const [x, y] = [Math.min(...xs) - 50, Math.min(...ys) - 50];
    svg.setAttribute(
      "viewBox",
      `${x} ${y} ${Math.max(...xs) + 50 - x} ${Math.max(...ys) + 50 - y}`,
    );
    for (const f of faces)
      for (const l of f.loops) {
        const p = document.createElementNS(SVG, "polygon");
        p.setAttribute("points", l.map((c) => `${c[0]},${-(c[1] as number)}`).join(" "));
        p.setAttribute("fill", "#eef1f3");
        p.setAttribute("stroke", "#8b9198");
        p.setAttribute("stroke-width", "1.5");
        svg.append(p);
      }
    outline.forEach((a, i) => {
      const b = outline[(i + 1) % outline.length] as P2;
      const l = document.createElementNS(SVG, "line");
      for (const [k, v] of Object.entries({ x1: a[0], y1: -a[1], x2: b[0], y2: -b[1] }))
        l.setAttribute(k, String(v));
      l.setAttribute("stroke", KIND_COLORS[(edges[i] as RoofEdgeSpec).kind]);
      l.setAttribute("stroke-width", i === selected ? "14" : "7");
      l.dataset.edge = String(i);
      l.onclick = () => {
        selected = i;
        update();
      };
      svg.append(l);
    });
  };

  const update = (panel = true) => {
    for (const id of ["pitch", "overhang"])
      ($(id).nextElementSibling as HTMLElement).textContent = $(id).value;
    if (panel) edgePanel();
    const start = performance.now();
    const r = buildRoof({ outline, edges, bearing: 108, unevenEaves: $("uneven").checked });
    const took = performance.now() - start;
    const message = $<HTMLElement>("message");
    message.classList.toggle("bad", !r.ok);
    const walls = kernel.extrude([outline], r.ok ? 100 : 108);
    const items: Shown[] = [{ mesh: kernel.toMesh(walls), color: 0xefe6d2 }];
    kernel.dispose(walls);
    if (r.ok) {
      const { faces } = r.roof;
      items.push({
        mesh: facesToMesh(kernel, faces),
        color: (n) => ((faces[n]?.speed ?? 0) > 0 || faces[n]?.edge === -2 ? 0x8d4f3f : 0xe6dcc6),
      });
      const count = faces.filter((f) => f.speed > 0).length;
      message.textContent = `${count} roof ${count === 1 ? "face" : "faces"}, solved in ${took.toFixed(1)} ms.`;
      drawPlan(faces.filter((f) => f.speed > 0));
    } else {
      message.textContent = `${r.message}${r.edges.length ? ` Edges: ${r.edges.map((e) => e + 1).join(", ")}.` : ""}`;
      drawPlan([]);
    }
    view.show(items);
  };

  outlineSelect.onchange = () => {
    restyle();
    view.frame();
  };
  for (const id of ["style", "pitch", "overhang"]) $(id).oninput = restyle;
  $("uneven").onchange = () => update();
  restyle();
  view.frame();
}
