/**
 * Measures the 3-D scene at the size of NFR-02 (ADR 0004): how long everything takes to appear,
 * one moved corner, painting one wall, and switching all colors.
 */

import { Color, PerspectiveCamera, Scene, WebGLRenderer } from "three";
import type { Piece } from "../derive/pieces.ts";
import { newDesign } from "../model/factory.ts";
import type { Building, Level, Variant } from "../model/types.ts";
import { House } from "../render/house.ts";
import { workerMaker } from "../render/solidSource.ts";
import { BENCH, type BenchBuilding, benchSite, moveCorner } from "./bench.ts";

/** How often each thing is measured. */
const ROUNDS = Number(new URLSearchParams(location.search).get("n")) || 15;

/** A window in every outside wall, and a door in every other one that's long enough. */
function withOpenings(level: Level): Level {
  const openings: Level["openings"] = {};
  for (const [id, w] of Object.entries(level.walls)) {
    const [a, b] = [level.nodes[w.a], level.nodes[w.b]];
    const length = a && b ? Math.hypot(b.x - a.x, b.y - a.y) : 0;
    if (length < 100) continue;
    const outside = w.kind === "exterior";
    openings[id] = {
      host: { wall: id },
      at: length - 24,
      width: outside ? 36 : 32,
      height: outside ? 48 : 80,
      sill: outside ? 32 : 0,
      type: outside ? "doubleHung" : "hinged",
      hinge: "start",
      swing: "left",
    };
  }
  return { ...level, openings };
}

const known = new WeakMap<Level["walls"], Level["openings"]>();
function variantOf(site: BenchBuilding[]): Variant {
  const base = Object.values(newDesign().variants)[0] as Variant;
  const usual = Object.values(base.buildings)[0] as Building;
  const buildings: Variant["buildings"] = {};
  for (const { id, level } of site) {
    const openings = known.get(level.walls) ?? withOpenings(level).openings;
    known.set(level.walls, openings);
    const at = { x: 0, y: 0, angle: 0, floorZ: 0 };
    buildings[id] = {
      ...usual,
      place: at,
      levels: { l: { ...level, openings } },
      levelOrder: ["l"],
      firstFloor: "l",
    };
  }
  return { ...base, buildings, buildingOrder: Object.keys(buildings) };
}

function graphics(gl: WebGLRenderingContext | WebGL2RenderingContext): string {
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  return info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "unknown";
}

const median = (list: number[]) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0;
const round = (n: number) => Math.round(n * 100) / 100;

export async function solidsTrial(root: HTMLElement): Promise<void> {
  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setSize(1200, 700);
  root.replaceChildren(renderer.domElement);
  const report = Object.assign(document.createElement("pre"), { id: "report" });
  root.append(report);
  const scene = new Scene();
  scene.background = new Color("#0f1a2b");
  const camera = new PerspectiveCamera(35, 1200 / 700, 10, 50000);
  camera.up.set(0, 0, 1);
  camera.position.set(2700, -5200, 4200);
  camera.lookAt(2700, 300, 0);
  let arrived = () => {};
  const house = new House(
    workerMaker((e) => {
      report.textContent = `The worker failed: ${e}`;
    }),
    () => arrived(),
  );
  scene.add(house.group);
  const gl = renderer.getContext();
  const pixel = new Uint8Array(4);
  /** Draws, and waits until the graphics card is done. */
  const draw = () => {
    renderer.render(scene, camera);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  };
  const settled = () =>
    new Promise<void>((resolve) => {
      if (house.settled) return resolve();
      arrived = () => house.settled && resolve();
    });
  const timed = async (work: () => void | Promise<void>) => {
    const t = performance.now();
    await work();
    return performance.now() - t;
  };
  const show = (v: Variant) => async () => {
    house.sync(v);
    await settled();
    draw();
  };

  const site = benchSite();
  const first = await timed(show(variantOf(site)));
  const edits: number[] = [];
  const main: number[] = [];
  for (let i = 1; i <= ROUNDS; i++) {
    const v = variantOf(moveCorner(site, i));
    main.push(await timed(() => house.sync(v)));
    edits.push((main.at(-1) as number) + (await timed(show(v))));
  }
  const all = (color: string) => () => {
    house.recolor((p: Piece) => p.colors.map(() => color));
    draw();
  };
  const frames: number[] = [];
  const calls: number[] = [];
  const paints: number[] = [];
  const schemes: number[] = [];
  const item = house.meshes().find((m) => m.userData.item?.kind === "wall")?.userData.item;
  for (let i = 0; i < ROUNDS; i++) {
    calls.push(await timed(() => renderer.render(scene, camera)));
    draw();
    frames.push(await timed(draw));
    paints.push(
      await timed(() => {
        house.highlight(
          { selected: (x) => i % 2 === 0 && x.id === item?.id, hovered: () => false },
          "#ff8800",
        );
        draw();
      }),
    );
    schemes.push(await timed(all(i % 2 ? "#c9b79a" : "#9fb0a0")));
  }
  house.recolor((p) => p.colors);
  draw();
  report.textContent = JSON.stringify(
    {
      site: BENCH,
      "drawn by": graphics(gl),
      pieces: house.meshes().length,
      triangles: renderer.info.render.triangles,
      calls: renderer.info.render.calls,
      "ms, median": {
        "everything the first time": round(first),
        "one corner moved, until it is drawn": round(median(edits)),
        "of that, on the main thread": round(median(main)),
        "a frame": round(median(frames)),
        "of that, giving the orders": round(median(calls)),
        "one wall's color, with its frame": round(median(paints)),
        "all colors, with its frame": round(median(schemes)),
      },
    },
    null,
    2,
  );
}
