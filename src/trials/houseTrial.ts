/** Phase 0 trial (task 0.4): roofs, dormer, porch and walls joined. `?trial=house`. */

import wasmUrl from "manifold-3d/manifold.wasm?url";
import { withArena } from "../geometry/kernel/arena.ts";
import type { Solid } from "../geometry/kernel/interface.ts";
import { createManifoldKernel } from "../geometry/kernel/manifold.ts";
import { joinRoofs, ROOF_UNDER } from "../geometry/roofs/join.ts";
import { DEEP, FARMHOUSE, type FarmhouseOptions, farmhouse, WIDE } from "./farmhouse.ts";
import { createView, type Shown } from "./view3d.ts";
import "./trials.css";

type Key = keyof FarmhouseOptions;

const CHOICES: [Key, string, string[]][] = [
  ["mainStyle", "Main roof", ["gable", "hip", "gambrel", "mansard"]],
  ["wingStyle", "Wing roof", ["gable", "hip"]],
  ["dormerStyle", "Dormer", ["gable", "hip", "shed"]],
];
const SLIDERS: [Key | "cut", string, number, number, number][] = [
  ["mainPitch", "Main pitch", 6, 14, 0.5],
  ["wingPitch", "Wing pitch", 4, 14, 0.5],
  ["wingWidth", "Wing width, ft", 10, 21, 0.5],
  ["dormerAlong", "Dormer along", 6, 38, 0.5],
  ["dormerBack", "Dormer back", 0, 8, 0.5],
  ["cut", "Cut away, %", 0, 100, 1],
];
const VIEWS: [string, [number, number, number]][] = [
  ["Front", [-0.8, -1.3, 0.8]],
  ["Back", [0.9, 1.3, 0.8]],
  ["Above", [0, -0.05, 1]],
  ["Into the cut", [1.4, -0.5, 0.35]],
  ["From below", [0.7, -1, -0.8]],
];

export async function houseTrial(root: HTMLElement) {
  const k = await createManifoldKernel({ wasmUrl });
  const options: FarmhouseOptions = { ...FARMHOUSE };
  root.innerHTML = `<div class="trial"><aside><h1>House trial</h1>
    <div id="controls"></div><h2>Look from</h2><div id="views" class="buttons"></div>
    <div id="message" class="message"></div></aside><div class="view" id="view"></div></div>`;
  const $ = (id: string) => root.querySelector(`#${id}`) as HTMLElement;
  const view = createView($("view"));
  let cut = 0;

  const update = () => {
    const message = $("message");
    try {
      const start = performance.now();
      const input = farmhouse(options);
      const joined = joinRoofs(k, input);
      const took = performance.now() - start;
      withArena(k, (a) => {
        a.own(joined.roof);
        for (const w of joined.walls) a.own(w);
        const keep = WIDE * (1 - cut / 100) + (cut ? 0 : 100);
        const mesh = (s: Solid) => k.toMesh(cut ? a.own(k.trimByPlane(s, [-1, 0, 0], -keep)) : s);
        const items: Shown[] = [
          {
            mesh: mesh(joined.roof),
            color: (t) => (t >= ROOF_UNDER ? 0xd9c49a : t ? 0x6b7580 : 0xb06a50),
          },
          ...joined.walls.map((w): Shown => ({ mesh: mesh(w), color: 0xf0ead9 })),
        ];
        for (const c of input.through ?? []) {
          const flue = a.own(k.extrude([c.outline], c.top - c.base));
          items.push({ mesh: mesh(flue), color: 0x9a4a35 });
        }
        const ground = a.own(
          k.translate(a.own(k.box([WIDE + 300, DEEP + 600, 4])), [-150, -200, -4]),
        );
        items.push({ mesh: k.toMesh(ground), color: 0x8fa878 });
        view.show(items.filter((i) => i.mesh.indices.length));
      });
      message.classList.remove("bad");
      message.textContent = `Joined in ${took.toFixed(0)} ms.`;
    } catch (e) {
      message.classList.add("bad");
      message.textContent = e instanceof Error ? e.message : String(e);
    }
  };

  for (const [key, name, values] of CHOICES) {
    const label = document.createElement("label");
    const select = Object.assign(document.createElement("select"), { id: key });
    for (const v of values) select.add(new Option(v));
    select.value = options[key] as string;
    select.onchange = () => {
      Object.assign(options, { [key]: select.value });
      update();
    };
    label.append(name, select);
    $("controls").append(label);
  }
  for (const [key, name, min, max, step] of SLIDERS) {
    const label = document.createElement("label");
    const value = key === "cut" ? cut : (options[key] as number);
    const attributes = { id: key, type: "range", min, max, step };
    const input = Object.assign(document.createElement("input"), attributes);
    input.value = String(value);
    const out = document.createElement("output");
    out.textContent = input.value;
    input.oninput = () => {
      out.textContent = input.value;
      if (key === "cut") cut = Number(input.value);
      else Object.assign(options, { [key]: Number(input.value) });
      update();
    };
    label.append(name, input, out);
    $("controls").append(label);
  }
  for (const [name, from] of VIEWS) {
    const b = Object.assign(document.createElement("button"), {
      type: "button",
      textContent: name,
    });
    b.onclick = () => view.frame(from);
    $("views").append(b);
  }
  update();
  view.frame();
}
